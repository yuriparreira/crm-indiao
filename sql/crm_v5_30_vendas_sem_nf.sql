-- CRM v5.30 · 03/12/2026 · Comercial · aprovo do Yuri
-- Venda sem nota fiscal: pedido de venda do Tiny, sem NF, que já conta como venda.
-- Regra (Yuri, 03/12): pedido não cancelado nem excluído, sem NF, ligado a uma loja do CRM, e
--   (a) com contas a receber lançadas a partir dele (título "Ref. ao pedido de venda nº X", em aberto ou pago), ou
--   (b) situação Entregue ou Enviado.
-- O marcador "Sem NF" NÃO é usado, e a tela não destaca "sem NF" (Yuri): a venda aparece como "Pedido X".
-- Entra em crm_nf_vendas (nf = 'PED-<número>', origem = 'pedido') pelo crm_tiny_ingest, com as mesmas regras das notas
-- (5 peças, CNPJ/CPF do atacado). Quando a NF do pedido chega, a linha do pedido sai (sem contar duas vezes).
-- "Vendido no mês", carteira (última venda), pós-venda e histórico passam a contar esses pedidos.

alter table crm_nf_vendas add column if not exists origem text not null default 'nf';
alter table crm_nf_vendas add column if not exists pedido_numero text;
alter table crm_tiny_pedidos add column if not exists contas_lancadas boolean not null default false;

-- números de pedido citados no histórico dos títulos (aberto, parcial e pago); p_completo = leitura completa (pode desmarcar)
create or replace function crm_pedidos_contas_marcar(p_numeros text[], p_completo boolean)
returns int language sql security definer set search_path = public as $$
  with u as (
    update crm_tiny_pedidos set contas_lancadas = (numero = any(p_numeros))
     where (numero = any(p_numeros) and not contas_lancadas) or (p_completo and contas_lancadas and not (numero = any(p_numeros)))
    returning 1)
  select count(*)::int from u
$$;

-- pedidos que contam como venda sem NF (a regra fica só aqui)
create or replace function crm_pedidos_venda_sem_nf()
returns setof crm_tiny_pedidos language sql stable security definer set search_path = public as $$
  select t.* from crm_tiny_pedidos t
   where t.conta_id is not null and t.id_nota is null and t.detalhe_em is not null
     and coalesce(t.situacao, '') not in ('Cancelado', 'Excluído', 'Faturado', 'Pronto para envio', 'Não entregue', 'Dados incompletos')
     and coalesce(t.marcadores::text, '') not ilike '%devolvid%'
     and (t.contas_lancadas or t.situacao in ('Entregue', 'Enviado'))
     -- se a NF já entrou no CRM por outro caminho (mesma loja, mesmo valor, até 45 dias depois), não conta o pedido
     and not exists (select 1 from crm_nf_vendas n where n.origem = 'nf' and n.conta_id = t.conta_id
                       and abs(n.valor - t.valor) < 0.05 and n.data between t.data - 3 and t.data + 45)
$$;

-- sincroniza as linhas 'PED-' com a regra; recalcula pós-venda e carteira das lojas mexidas
create or replace function crm_vendas_sem_nf_sync()
returns jsonb language plpgsql security definer set search_path = public as $$
declare r record; n_in int := 0; n_out int := 0; cids uuid[] := '{}'; c uuid; res jsonb;
begin
  for r in select * from crm_pedidos_venda_sem_nf() loop
    if exists (select 1 from crm_nf_vendas where nf = 'PED-' || r.numero and conta_id = r.conta_id and valor = r.valor and data = r.data
                and lower(coalesce(vendedor_erp, '')) = lower(coalesce(r.vendedor_tiny, ''))) then continue; end if;
    res := crm_tiny_ingest(jsonb_build_object(
      'numero', 'PED-' || r.numero, 'id_tiny', 'ped:' || r.id_tiny, 'conta_id', r.conta_id, 'data', r.data,
      'natureza', 'Pedido de venda', 'valor', r.valor, 'vendedor', r.vendedor_tiny,
      'cliente', jsonb_build_object('nome', coalesce(r.cliente_dados->>'nome', r.cliente), 'fantasia', r.cliente_dados->>'fantasia',
                                    'doc', r.cpf_cnpj, 'cidade', r.cliente_dados->>'cidade', 'uf', r.cliente_dados->>'uf'),
      'itens', coalesce((select jsonb_agg(jsonb_build_object('sku', i->>'codigo', 'qtd', i->'qtd')) from jsonb_array_elements(coalesce(r.itens, '[]'::jsonb)) i), '[]'::jsonb)));
    if res ? 'ignorada' then continue; end if;
    update crm_nf_vendas set origem = 'pedido', pedido_numero = r.numero, data = r.data where nf = 'PED-' || r.numero;
    n_in := n_in + 1;
  end loop;
  -- saem: pedidos que deixaram de valer (NF emitida e já no CRM, cancelado, excluído, devolvido)
  for r in select n.nf, n.conta_id from crm_nf_vendas n
            where n.origem = 'pedido' and not exists (select 1 from crm_pedidos_venda_sem_nf() p where 'PED-' || p.numero = n.nf)
              -- NF emitida mas ainda não lida pelo CRM: o pedido segue contando até a nota chegar
              and not exists (select 1 from crm_tiny_pedidos t where 'PED-' || t.numero = n.nf and t.id_nota is not null
                                and coalesce(t.situacao, '') not in ('Cancelado', 'Excluído')
                                and not exists (select 1 from crm_nf_vendas x where x.origem = 'nf' and (x.id_tiny = t.id_nota
                                   or (x.conta_id = t.conta_id and abs(x.valor - t.valor) < 0.05 and x.data between t.data - 3 and t.data + 45))))
  loop
    delete from portal_compras where nf = r.nf;
    delete from crm_nf_vendas where nf = r.nf;
    if r.conta_id is not null then cids := cids || r.conta_id; end if;
    n_out := n_out + 1;
  end loop;
  foreach c in array cids loop perform crm_conta_recalc(c); perform crm_carteira_recalc(c); end loop;
  return jsonb_build_object('entraram', n_in, 'sairam', n_out);
end $$;

-- quando a NF de um pedido entra pelo tiny-sync, a linha do pedido sai na hora (não conta duas vezes)
create or replace function crm_venda_pedido_trocar_por_nf()
returns trigger language plpgsql security definer set search_path = public as $$
declare k record;
begin
  if new.origem <> 'nf' or new.nf like 'PED-%' or new.conta_id is null then return new; end if;
  for k in select n.nf from crm_nf_vendas n left join crm_tiny_pedidos t on 'PED-' || t.numero = n.nf
            where n.origem = 'pedido' and n.conta_id = new.conta_id
              and ((t.id_nota is not null and t.id_nota = new.id_tiny) or (abs(n.valor - new.valor) < 0.05 and new.data between n.data - 3 and n.data + 45))
  loop
    delete from portal_compras where nf = k.nf;
    delete from crm_nf_vendas where nf = k.nf;
  end loop;
  return new;
end $$;
drop trigger if exists tg_venda_pedido_trocar on crm_nf_vendas;
create trigger tg_venda_pedido_trocar after insert on crm_nf_vendas for each row execute function crm_venda_pedido_trocar_por_nf();

-- textos: o pedido aparece como "Pedido X" (sem destacar "sem NF"); "Última nota" do app de pedido só com NF de verdade
do $m$
declare s text;
begin
  select pg_get_functiondef('crm_timeline(text)'::regprocedure) into s;
  s := replace(s, $a$'ev', 'NF ' || n.nf,$a$, $a$'ev', case when n.origem = 'pedido' then 'Pedido ' || coalesce(n.pedido_numero, n.nf) else 'NF ' || n.nf end,$a$);
  execute s;
  select pg_get_functiondef('crm_carteira_dono(uuid)'::regprocedure) into s;
  s := replace(s, $a$'última venda (NF ' || n.nf || ')'$a$, $a$'última venda (' || case when n.origem = 'pedido' then 'pedido ' || coalesce(n.pedido_numero, n.nf) else 'NF ' || n.nf end || ')'$a$);
  execute s;
  select pg_get_functiondef('b2b_loja(uuid)'::regprocedure) into s;
  s := replace(s, $a$from crm_nf_vendas n where n.conta_id = c.id and not n.anulada order by n.data desc limit 1$a$,
                  $a$from crm_nf_vendas n where n.conta_id = c.id and not n.anulada and n.origem = 'nf' order by n.data desc limit 1$a$);
  execute s;
end $m$;

revoke all on function crm_pedidos_contas_marcar(text[], boolean), crm_pedidos_venda_sem_nf(), crm_vendas_sem_nf_sync() from public, anon, authenticated;
grant execute on function crm_pedidos_contas_marcar(text[], boolean), crm_pedidos_venda_sem_nf(), crm_vendas_sem_nf_sync() to service_role;
