-- CRM v4.3 · 30/11/2026 · aplicado como migração crm_v4_3_visitas_conversao (aprovo do Yuri em 28/11)
-- Conversão das visitas: loja visitada que não era cliente faz o 1º pedido (nota do Tiny) em até 60 dias?
create or replace function public.crm_visitas_conversao(p_dias int default 60)
returns table(visita_id uuid, roteiro_id uuid, roteiro text, rota text, conta_id uuid, loja text, cidade text, data_visita date, resultado text,
  cliente_antes boolean, primeiro_pedido date, valor_primeiro numeric, convertida boolean, aguardando boolean, custo_roteiro numeric)
language sql stable security invoker set search_path = public as $$
  with v as (
    select distinct on (vi.conta_id, vi.roteiro_id) vi.*
    from visitas vi
    where vi.situacao = 'realizada' and vi.data_visita is not null and vi.conta_id is not null
    order by vi.conta_id, vi.roteiro_id, vi.data_visita
  )
  select v.id, v.roteiro_id, r.nome, r.rota, v.conta_id, c.nome, c.cidade, v.data_visita, v.resultado,
    exists (select 1 from crm_nf_vendas n where n.conta_id = v.conta_id and n.data < v.data_visita),
    f.data, f.valor,
    f.data is not null and f.data <= v.data_visita + p_dias,
    f.data is null and (now() at time zone 'America/Sao_Paulo')::date < v.data_visita + p_dias,
    (select coalesce(sum(d.valor), 0) from despesas_viagem d where d.roteiro_id = v.roteiro_id)
  from v
  left join roteiros r on r.id = v.roteiro_id
  left join contas c on c.id = v.conta_id
  left join lateral (select n.data, n.valor from crm_nf_vendas n where n.conta_id = v.conta_id and n.data >= v.data_visita order by n.data, n.nf limit 1) f on true
$$;
revoke execute on function public.crm_visitas_conversao(int) from public, anon;
grant execute on function public.crm_visitas_conversao(int) to authenticated;
