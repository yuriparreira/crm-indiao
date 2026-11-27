-- CRM v4.1 · linha do tempo da loja, metas por pessoa e follow-up automático do pós-venda
-- Escrito em 27/11/2026. NÃO APLICADO: aguarda o "aprovo" do Yuri.
-- O que muda:
--   1. crm_timeline(p_id): linha do tempo da loja (conversas e eventos, NFs do Tiny, visitas), com a mesma regra de acesso do crm_history.
--   2. crm_metas: metas mensais por pessoa, que o gestor edita no Painel (hoje estão fixas no app.js). RLS: todos leem; só o gestor grava.
--   3. Gatilho pos_venda_fu: o pós-venda nunca fica sem próximo follow-up.
--      - Cliente novo: "Confirmar recebimento" 7 dias úteis depois do pedido.
--      - Nota nova (recompra): "Giro de vendas / reposição" 45 dias depois.
--      - O gatilho não mexe na integração do Tiny (crm_tiny_ingest) nem no crédito de venda (pos_venda_vendido).
-- Reverter: ver o bloco no fim do arquivo.

begin;

-- 1. Linha do tempo -----------------------------------------------------------
create or replace function public.crm_timeline(p_id text)
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare v_me text := meu_nome(); v_admin boolean := meu_papel() = 'gestor'; v_conta uuid; v_resp text;
begin
  if meu_papel() is null then raise exception 'Acesso não liberado.'; end if;
  select conta_id, responsavel into v_conta, v_resp from leads where codigo = p_id;
  if v_conta is null then select conta_id, sdr into v_conta, v_resp from prospeccoes where codigo = p_id; end if;
  if v_conta is null then select conta_id, vendedor into v_conta, v_resp from pos_venda where codigo = p_id; end if;
  if v_conta is null then return '[]'::jsonb; end if;
  if not crm_pode(v_resp, v_me, v_admin) then raise exception 'Esta loja é de outro vendedor.'; end if;
  return coalesce((select jsonb_agg(x order by (x->>'t')::bigint desc) from (
    (select jsonb_build_object('t', (extract(epoch from i.quando) * 1000)::bigint, 'k', coalesce(i.tipo, 'nota'), 'canal', coalesce(i.canal, ''),
            'ev', coalesce(i.evento, i.canal, i.tipo), 'txt', coalesce(left(i.texto, 240), ''), 'por', coalesce(i.por, ''),
            'de', coalesce(i.de, ''), 'para', coalesce(i.para, '')) x
       from interacoes i where i.conta_id = v_conta order by i.quando desc limit 60)
    union all
    (select jsonb_build_object('t', (extract(epoch from (n.data::timestamp + time '12:00') at time zone 'America/Sao_Paulo') * 1000)::bigint, 'k', 'nf',
            'ev', 'NF ' || n.nf || ' · ' || to_char(n.valor, 'FM999G999G990D00'), 'txt', coalesce(n.natureza, ''),
            'por', coalesce(n.vendedor_erp, 'sem vendedor no Tiny'),
            'pecas', (select coalesce(sum(c.qtd), 0) from portal_compras c where c.conta_id = v_conta and c.nf = n.nf)) x
       from crm_nf_vendas n where n.conta_id = v_conta order by n.data desc limit 30)
    union all
    (select jsonb_build_object('t', (extract(epoch from coalesce(v.checkin_em, (coalesce(v.data_visita, v.criado_em::date)::timestamp + time '12:00') at time zone 'America/Sao_Paulo')) * 1000)::bigint,
            'k', 'visita', 'ev', 'Visita · ' || v.situacao, 'txt', concat_ws(' · ', nullif(v.resultado, ''), case when v.valor_pedido is not null then 'pedido R$ ' || to_char(v.valor_pedido, 'FM999G999G990') end, nullif(v.observacoes, '')),
            'por', coalesce(v.agendado_por, '')) x
       from visitas v where v.conta_id = v_conta order by v.criado_em desc limit 20)
  ) s), '[]'::jsonb);
end $$;
revoke all on function public.crm_timeline(text) from public, anon;
grant execute on function public.crm_timeline(text) to authenticated;

-- índices para a linha do tempo (as três consultas filtram por conta)
create index if not exists crm_nf_vendas_conta_data_idx on public.crm_nf_vendas (conta_id, data desc);
create index if not exists interacoes_conta_quando_idx on public.interacoes (conta_id, quando desc);
create index if not exists visitas_conta_idx on public.visitas (conta_id);
create index if not exists portal_compras_conta_nf_idx on public.portal_compras (conta_id, nf);

-- 2. Metas por pessoa ------------------------------------------------------------
create table if not exists public.crm_metas (
  pessoa text not null,
  mes date not null check (mes = date_trunc('month', mes)::date),
  indicador text not null check (indicador in ('venda_mes', 'contatos_dia', 'toques_dia', 'qualif_mes')),
  valor numeric not null check (valor >= 0),
  atualizado_por text default (auth.jwt() ->> 'email'),
  atualizado_em timestamptz not null default now(),
  primary key (pessoa, mes, indicador)
);
alter table public.crm_metas enable row level security;
drop policy if exists crm_metas_ler on public.crm_metas;
create policy crm_metas_ler on public.crm_metas for select to authenticated using ((select meu_papel()) is not null);
drop policy if exists crm_metas_gestor on public.crm_metas;
create policy crm_metas_gestor on public.crm_metas for all to authenticated
  using ((select meu_papel()) = 'gestor') with check ((select meu_papel()) = 'gestor');
grant select, insert, update, delete on public.crm_metas to authenticated;

-- metas aprovadas pelo Yuri em 27/11/2026 (nov e dez/26, até o Sistema de Metas 2027)
insert into public.crm_metas (pessoa, mes, indicador, valor, atualizado_por) values
  ('Pedro', '2026-11-01', 'venda_mes', 8800, 'aprovo do Yuri 27/11'), ('Pedro', '2026-11-01', 'contatos_dia', 12, 'aprovo do Yuri 27/11'),
  ('Pedro', '2026-12-01', 'venda_mes', 8800, 'aprovo do Yuri 27/11'), ('Pedro', '2026-12-01', 'contatos_dia', 12, 'aprovo do Yuri 27/11'),
  ('Ian', '2026-11-01', 'toques_dia', 15, 'aprovo do Yuri 27/11'), ('Ian', '2026-11-01', 'qualif_mes', 4, 'aprovo do Yuri 27/11'),
  ('Ian', '2026-12-01', 'toques_dia', 15, 'aprovo do Yuri 27/11'), ('Ian', '2026-12-01', 'qualif_mes', 4, 'aprovo do Yuri 27/11'),
  ('Lucas', '2026-11-01', 'toques_dia', 15, 'aprovo do Yuri 27/11'), ('Lucas', '2026-11-01', 'qualif_mes', 4, 'aprovo do Yuri 27/11'),
  ('Lucas', '2026-12-01', 'toques_dia', 15, 'aprovo do Yuri 27/11'), ('Lucas', '2026-12-01', 'qualif_mes', 4, 'aprovo do Yuri 27/11')
on conflict (pessoa, mes, indicador) do nothing;

-- 3. Pós-venda sempre com próximo follow-up ---------------------------------------
create or replace function public.tg_pos_venda_fu()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status in ('Encerrado', 'Inativo') then return new; end if;
  -- nota nova (recompra): reposição 45 dias depois, se o follow-up atual for anterior à nota
  if tg_op = 'UPDATE' and new.ultimo_pedido is distinct from old.ultimo_pedido and new.ultimo_pedido is not null
     and (new.proximo_fu is null or new.proximo_fu <= new.ultimo_pedido) then
    new.proximo_fu := greatest(crm_prox_util(new.ultimo_pedido + 45), hoje_br());
    new.tipo_fu := 'Giro de vendas / reposição';
  end if;
  -- cliente sem follow-up: confirmar recebimento 7 dias úteis depois do pedido (ou amanhã, se já passou)
  if new.proximo_fu is null then
    if new.ultimo_pedido is not null and hoje_br() - new.ultimo_pedido < 30 then
      new.proximo_fu := greatest(crm_mais_uteis(new.ultimo_pedido, 7), crm_mais_uteis(hoje_br(), 1));
      new.tipo_fu := 'Confirmar recebimento';
    else
      new.proximo_fu := crm_mais_uteis(hoje_br(), 1);
      new.tipo_fu := coalesce(nullif(new.tipo_fu, 'Confirmar recebimento'), 'Giro de vendas / reposição');
    end if;
  end if;
  return new;
end $$;
drop trigger if exists pos_venda_fu on public.pos_venda;
create trigger pos_venda_fu before insert or update of ultimo_pedido, proximo_fu, status on public.pos_venda
  for each row execute function public.tg_pos_venda_fu();

commit;

-- Reverter (se precisar):
-- drop trigger if exists pos_venda_fu on public.pos_venda; drop function if exists public.tg_pos_venda_fu();
-- drop function if exists public.crm_timeline(text); drop table if exists public.crm_metas;
