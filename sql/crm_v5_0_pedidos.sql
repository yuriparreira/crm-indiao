-- CRM v5.0 · Pedido no CRM (substitui o Mercos) · 03/12/2026 · Comercial
-- Plano: 7.CRM/Plano Pedido no CRM v2 - substituir Mercos.md (aprovado pelo Yuri em 02/12; "siga para a construção" em 03/12)
-- Só cria tabelas e funções novas. Não altera dados existentes.

-- 1) Tabela de preço B2B (preço por referência, com vigência) ------------------------------
create table if not exists public.b2b_precos (
  sku_base text primary key,
  preco numeric(10,2) not null check (preco > 0),
  vigente_desde date not null default current_date,
  atualizado_por text,
  atualizado_em timestamptz not null default now()
);
create table if not exists public.b2b_precos_hist (
  id bigint generated always as identity primary key,
  sku_base text not null,
  preco_antigo numeric(10,2),
  preco_novo numeric(10,2),
  vigente_desde date,
  por text,
  em timestamptz not null default now()
);
create or replace function public.tg_b2b_precos_hist() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.preco is distinct from old.preco then
    insert into b2b_precos_hist (sku_base, preco_antigo, preco_novo, vigente_desde, por)
    values (new.sku_base, case when tg_op = 'UPDATE' then old.preco end, new.preco, new.vigente_desde, coalesce(meu_nome(), new.atualizado_por, 'sistema'));
  end if;
  return new;
end $$;
drop trigger if exists b2b_precos_hist on public.b2b_precos;
create trigger b2b_precos_hist after insert or update on public.b2b_precos for each row execute function public.tg_b2b_precos_hist();

-- 2) Estoque por variação (gravado pela Edge Function tiny-estoque) ------------------------
create table if not exists public.b2b_estoque (
  sku text primary key,
  sku_base text not null,
  cor text,
  tamanho text,
  nome text,
  id_tiny bigint,
  saldo numeric not null default 0,
  reservado numeric not null default 0,
  disponivel numeric generated always as (greatest(saldo - reservado, 0)) stored,
  ativo boolean not null default true,
  atualizado_em timestamptz
);
create index if not exists b2b_estoque_base on public.b2b_estoque (sku_base);
create index if not exists b2b_estoque_atual on public.b2b_estoque (atualizado_em nulls first);

-- 3) Configuração da política (uma linha) ----------------------------------------------------
create table if not exists public.b2b_config (
  id int primary key default 1 check (id = 1),
  teto_desconto numeric not null default 5,
  meta_desconto numeric not null default 4,
  pedido_minimo numeric,                         -- vazio = sem mínimo (Yuri, 02/12)
  validade_dias int not null default 7,
  condicoes text[] not null default array['PIX','Transferência','Cartão de crédito','15','15/30','15/30/45','15/30/45/60','30/60','30/60/90'],
  a_vista text[] not null default array['PIX','Transferência','Cartão de crédito'],
  envio_tiny_ativo boolean not null default false, -- liga o envio automático ao Tiny (só com o aprovo do Yuri)
  atualizado_por text,
  atualizado_em timestamptz not null default now()
);
insert into public.b2b_config (id) values (1) on conflict do nothing;

-- 4) Condições liberadas por cliente (só o gestor edita) ------------------------------------
create table if not exists public.crm_condicoes_cliente (
  conta_id uuid primary key references public.contas(id) on delete cascade,
  condicoes text[],                 -- vazio = todas as da configuração
  prazo_1o_pedido boolean not null default false,
  limite_credito numeric,
  desconto_max numeric,             -- vazio = teto da configuração
  pedido_minimo numeric,            -- vazio = o da configuração
  bloqueado boolean not null default false,  -- só à vista (ex.: título vencido, PDD)
  validade date,
  motivo text,
  liberado_por text,
  atualizado_em timestamptz not null default now()
);

-- 5) Pedidos e itens -------------------------------------------------------------------------
create table if not exists public.pedidos (
  id uuid primary key default gen_random_uuid(),
  numero int generated always as identity unique,
  conta_id uuid not null references public.contas(id),
  vendedor text not null,
  status text not null default 'rascunho'
    check (status in ('rascunho','aguardando_liberacao','aprovado','no_tiny','faturado','cancelado','erro')),
  pagamento text,
  entrega text not null default 'FOB' check (entrega in ('FOB','Entrega Indião')),
  valor_frete numeric(10,2) not null default 0,
  desconto_pct numeric(5,2) not null default 0 check (desconto_pct >= 0 and desconto_pct < 100),
  pecas int not null default 0,
  subtotal numeric(12,2) not null default 0,
  desconto_valor numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  obs text,
  obs_interna text,
  validade date,
  motivos text[],
  liberado_por text,
  tiny_id text,
  tiny_numero text,
  tiny_erro text,
  nf text,
  origem_local text unique,         -- id gerado no celular: o mesmo pedido offline não entra duas vezes
  criado_por text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  enviado_em timestamptz
);
create index if not exists pedidos_conta on public.pedidos (conta_id);
create index if not exists pedidos_status on public.pedidos (status);
create index if not exists pedidos_vendedor on public.pedidos (vendedor);

create table if not exists public.pedido_itens (
  pedido_id uuid not null references public.pedidos(id) on delete cascade,
  sku text not null,
  sku_base text not null,
  cor text,
  tamanho text,
  qtd int not null check (qtd > 0),
  preco numeric(10,2) not null,
  primary key (pedido_id, sku)
);

-- 6) RLS ---------------------------------------------------------------------------------------
alter table public.b2b_precos enable row level security;
alter table public.b2b_precos_hist enable row level security;
alter table public.b2b_estoque enable row level security;
alter table public.b2b_config enable row level security;
alter table public.crm_condicoes_cliente enable row level security;
alter table public.pedidos enable row level security;
alter table public.pedido_itens enable row level security;

create policy b2b_precos_ler on public.b2b_precos for select to authenticated using ((select meu_papel()) in ('gestor','vendas','representante'));
create policy b2b_precos_gestor on public.b2b_precos for all to authenticated using ((select meu_papel()) = 'gestor') with check ((select meu_papel()) = 'gestor');
create policy b2b_precos_hist_ler on public.b2b_precos_hist for select to authenticated using ((select meu_papel()) = 'gestor');
create policy b2b_estoque_ler on public.b2b_estoque for select to authenticated using ((select meu_papel()) in ('gestor','vendas','representante'));
create policy b2b_config_ler on public.b2b_config for select to authenticated using ((select meu_papel()) in ('gestor','vendas','representante'));
create policy b2b_config_gestor on public.b2b_config for update to authenticated using ((select meu_papel()) = 'gestor') with check ((select meu_papel()) = 'gestor');
create policy condicoes_ler on public.crm_condicoes_cliente for select to authenticated using ((select meu_papel()) in ('gestor','vendas','representante'));
create policy condicoes_gestor on public.crm_condicoes_cliente for all to authenticated using ((select meu_papel()) = 'gestor') with check ((select meu_papel()) = 'gestor');
-- pedidos: gestor e vendas veem todos; representante só os dele. Gravação só pelas funções abaixo.
create policy pedidos_ler on public.pedidos for select to authenticated using (
  (select meu_papel()) in ('gestor','vendas') or ((select meu_papel()) = 'representante' and vendedor = (select meu_nome())));
create policy pedido_itens_ler on public.pedido_itens for select to authenticated using (
  exists (select 1 from public.pedidos p where p.id = pedido_id));

-- 7) Regras do pedido ---------------------------------------------------------------------------
-- Cliente novo = sem pedido anterior (pós-venda do Tiny ou pedido aprovado no CRM)
create or replace function public.b2b_cliente_novo(p_conta uuid, p_exceto uuid default null) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from pos_venda where conta_id = p_conta and coalesce(n_pedidos, 0) > 0)
     and not exists (select 1 from pedidos where conta_id = p_conta and status in ('aprovado','no_tiny','faturado')
                     and id is distinct from p_exceto)
$$;

-- Salva o pedido (rascunho ou envio). Preço vem sempre da tabela; a política é conferida aqui, no banco.
-- p = {id?, origem_local?, conta_id, pagamento, entrega, valor_frete, desconto_pct, obs, obs_interna, acao: 'rascunho'|'enviar', itens:[{sku,qtd}]}
create or replace function public.pedido_salvar(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_papel text := meu_papel(); v_nome text := meu_nome();
  v_cfg b2b_config; v_cond crm_condicoes_cliente; v_ped pedidos;
  v_id uuid := nullif(p->>'id','')::uuid; v_conta uuid := (p->>'conta_id')::uuid;
  v_acao text := coalesce(p->>'acao','rascunho');
  v_pag text := nullif(p->>'pagamento',''); v_ent text := coalesce(nullif(p->>'entrega',''),'FOB');
  v_frete numeric := coalesce(nullif(p->>'valor_frete','')::numeric, 0);
  v_desc numeric := coalesce(nullif(p->>'desconto_pct','')::numeric, 0);
  v_pecas int; v_sub numeric; v_desc_val numeric; v_total numeric;
  v_motivos text[] := '{}'; v_teto numeric; v_min numeric; v_novo boolean; v_conds text[];
  v_sem_preco text; v_falta text; v_inval text;
begin
  if v_papel is null or v_papel not in ('gestor','vendas','representante') then raise exception 'Acesso não liberado para pedidos'; end if;
  if v_conta is null or not exists (select 1 from contas where id = v_conta) then raise exception 'Escolha a loja do pedido'; end if;
  if jsonb_array_length(coalesce(p->'itens','[]'::jsonb)) = 0 and v_acao = 'enviar' then raise exception 'O pedido está sem itens'; end if;

  -- pedido existente (por id ou pelo id do celular)
  select * into v_ped from pedidos where id = v_id or (v_id is null and origem_local is not null and origem_local = p->>'origem_local') limit 1;
  if found then
    if v_ped.status not in ('rascunho','aguardando_liberacao','erro') then raise exception 'Este pedido já foi enviado e não pode ser alterado (status: %)', v_ped.status; end if;
    if v_papel <> 'gestor' and v_ped.vendedor <> v_nome then raise exception 'Só o vendedor do pedido ou o gestor podem alterar'; end if;
  end if;

  select * into v_cfg from b2b_config where id = 1;
  select * into v_cond from crm_condicoes_cliente where conta_id = v_conta and (validade is null or validade >= current_date);

  -- itens: SKU precisa existir no estoque e ter preço na tabela
  drop table if exists _it;
  create temp table _it on commit drop as
    select i.sku, sum(i.qtd)::int qtd from jsonb_to_recordset(coalesce(p->'itens','[]'::jsonb)) as i(sku text, qtd int)
    where coalesce(i.qtd,0) > 0 group by i.sku;
  select string_agg(_it.sku, ', ') into v_inval from _it left join b2b_estoque e on e.sku = _it.sku where e.sku is null;
  if v_inval is not null then raise exception 'Produto não encontrado no estoque: %', v_inval; end if;
  select string_agg(distinct e.sku_base, ', ') into v_sem_preco from _it join b2b_estoque e using (sku) left join b2b_precos pr on pr.sku_base = e.sku_base where pr.sku_base is null;
  if v_sem_preco is not null then raise exception 'Sem preço na Tabela B2B: %. O gestor precisa cadastrar o preço.', v_sem_preco; end if;

  select coalesce(sum(_it.qtd),0), coalesce(sum(_it.qtd * pr.preco),0) into v_pecas, v_sub
  from _it join b2b_estoque e using (sku) join b2b_precos pr on pr.sku_base = e.sku_base;
  v_desc_val := round(v_sub * v_desc / 100, 2);
  v_total := v_sub - v_desc_val + v_frete;

  -- política (só no envio)
  if v_acao = 'enviar' then
    if v_pag is null then raise exception 'Escolha a forma de pagamento'; end if;
    v_novo := b2b_cliente_novo(v_conta, v_ped.id);
    v_teto := coalesce(v_cond.desconto_max, v_cfg.teto_desconto);
    if v_desc > v_teto then v_motivos := v_motivos || format('Desconto de %s%% acima do teto de %s%%', v_desc, v_teto); end if;
    v_conds := coalesce(v_cond.condicoes, v_cfg.condicoes);
    if not (v_pag = any (v_conds)) then v_motivos := v_motivos || format('Condição "%s" não liberada para esta loja', v_pag); end if;
    if not (v_pag = any (v_cfg.a_vista)) then
      if coalesce(v_cond.bloqueado, false) then v_motivos := v_motivos || 'Loja bloqueada para prazo: só à vista'::text; end if;
      if v_novo and not coalesce(v_cond.prazo_1o_pedido, false) then v_motivos := v_motivos || '1º pedido é à vista (Pix, transferência ou cartão)'::text; end if;
      if v_cond.limite_credito is not null and v_total > v_cond.limite_credito then v_motivos := v_motivos || format('Total acima do limite de crédito (R$ %s)', v_cond.limite_credito); end if;
    end if;
    v_min := coalesce(v_cond.pedido_minimo, v_cfg.pedido_minimo);
    if v_min is not null and v_total < v_min then v_motivos := v_motivos || format('Abaixo do pedido mínimo de R$ %s', v_min); end if;
    select string_agg(format('%s (pediu %s, tem %s)', e.sku, _it.qtd, e.disponivel::int), '; ') into v_falta
      from _it join b2b_estoque e using (sku) where _it.qtd > e.disponivel;
    if v_falta is not null then v_motivos := v_motivos || ('Estoque insuficiente: ' || v_falta); end if;
  end if;

  if v_ped.id is null then
    insert into pedidos (conta_id, vendedor, origem_local, criado_por) values (v_conta, coalesce(nullif(p->>'vendedor',''), v_nome), nullif(p->>'origem_local',''), v_nome)
    returning * into v_ped;
  end if;
  update pedidos set
    conta_id = v_conta,
    vendedor = case when v_papel = 'gestor' then coalesce(nullif(p->>'vendedor',''), vendedor) else vendedor end,
    pagamento = v_pag, entrega = v_ent, valor_frete = v_frete, desconto_pct = v_desc,
    pecas = v_pecas, subtotal = v_sub, desconto_valor = v_desc_val, total = v_total,
    obs = nullif(p->>'obs',''), obs_interna = nullif(p->>'obs_interna',''),
    validade = current_date + v_cfg.validade_dias,
    status = case when v_acao <> 'enviar' then 'rascunho' when cardinality(v_motivos) = 0 then 'aprovado' else 'aguardando_liberacao' end,
    motivos = case when v_acao = 'enviar' then v_motivos else null end,
    enviado_em = case when v_acao = 'enviar' then now() else enviado_em end,
    tiny_erro = null,
    atualizado_em = now()
  where id = v_ped.id returning * into v_ped;

  delete from pedido_itens where pedido_id = v_ped.id;
  insert into pedido_itens (pedido_id, sku, sku_base, cor, tamanho, qtd, preco)
    select v_ped.id, _it.sku, e.sku_base, e.cor, e.tamanho, _it.qtd, pr.preco
    from _it join b2b_estoque e using (sku) join b2b_precos pr on pr.sku_base = e.sku_base;

  return pedido_json(v_ped.id);
end $$;

create or replace function public.pedido_json(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(pd) || jsonb_build_object(
    'loja', c.nome, 'cidade', c.cidade, 'uf', c.uf, 'cnpj', c.cnpj, 'whatsapp', c.whatsapp,
    'itens', coalesce((select jsonb_agg(to_jsonb(i) order by i.sku_base, i.cor, i.sku) from pedido_itens i where i.pedido_id = pd.id), '[]'::jsonb))
  from pedidos pd join contas c on c.id = pd.conta_id where pd.id = p_id
$$;

-- Lista de pedidos para a tela (gestor/vendas: todos; representante: os dele)
create or replace function public.pedidos_lista(p_limite int default 100) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x->>'criado_em' desc), '[]'::jsonb) from (
    select to_jsonb(pd) || jsonb_build_object('loja', c.nome, 'cidade', c.cidade, 'uf', c.uf) x
    from pedidos pd join contas c on c.id = pd.conta_id
    where meu_papel() in ('gestor','vendas') or (meu_papel() = 'representante' and pd.vendedor = meu_nome())
    order by pd.criado_em desc limit p_limite) s
$$;

-- Ficha da loja antes do pedido: condições, se é 1º pedido, último pedido (CRM ou Tiny)
create or replace function public.b2b_loja(p_conta uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if meu_papel() is null or meu_papel() not in ('gestor','vendas','representante') then raise exception 'Acesso não liberado'; end if;
  select jsonb_build_object(
    'conta', jsonb_build_object('id', c.id, 'nome', c.nome, 'cidade', c.cidade, 'uf', c.uf, 'cnpj', c.cnpj, 'whatsapp', c.whatsapp, 'segmento', c.segmento),
    'novo', b2b_cliente_novo(c.id),
    'condicoes', (select to_jsonb(cc) from crm_condicoes_cliente cc where cc.conta_id = c.id and (cc.validade is null or cc.validade >= current_date)),
    'pos_venda', (select jsonb_build_object('n_pedidos', pv.n_pedidos, 'ultimo_pedido', pv.ultimo_pedido, 'total', pv.total, 'vendedor', pv.vendedor)
                  from pos_venda pv where pv.conta_id = c.id order by pv.ultimo_pedido desc nulls last limit 1),
    'ultima_nf', (select jsonb_build_object('nf', n.nf, 'data', n.data, 'valor', n.valor) from crm_nf_vendas n where n.conta_id = c.id order by n.data desc limit 1),
    'ultimo_pedido', (select pedido_json(pd.id) from pedidos pd where pd.conta_id = c.id and pd.status in ('aprovado','no_tiny','faturado') order by pd.criado_em desc limit 1)
  ) into v from contas c where c.id = p_conta;
  return v;
end $$;

-- Gestor libera um pedido que ficou fora da política
create or replace function public.pedido_liberar(p_id uuid, p_obs text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if meu_papel() is distinct from 'gestor' then raise exception 'Só o gestor libera pedido'; end if;
  update pedidos set status = 'aprovado', liberado_por = meu_nome() || coalesce(' · ' || nullif(p_obs,''), ''), atualizado_em = now()
  where id = p_id and status = 'aguardando_liberacao';
  if not found then raise exception 'Pedido não está aguardando liberação'; end if;
  return pedido_json(p_id);
end $$;

create or replace function public.pedido_cancelar(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v pedidos;
begin
  select * into v from pedidos where id = p_id;
  if not found then raise exception 'Pedido não encontrado'; end if;
  if v.status in ('no_tiny','faturado') then raise exception 'O pedido já está no Tiny: cancele no Tiny (gestor)'; end if;
  if meu_papel() is distinct from 'gestor' and v.vendedor is distinct from meu_nome() then raise exception 'Só o vendedor do pedido ou o gestor podem cancelar'; end if;
  update pedidos set status = 'cancelado', atualizado_em = now() where id = p_id;
  return pedido_json(p_id);
end $$;

revoke all on function public.pedido_salvar(jsonb), public.pedido_json(uuid), public.pedidos_lista(int), public.b2b_loja(uuid),
  public.pedido_liberar(uuid, text), public.pedido_cancelar(uuid), public.b2b_cliente_novo(uuid, uuid), public.tg_b2b_precos_hist() from public, anon;
grant execute on function public.pedido_salvar(jsonb), public.pedido_json(uuid), public.pedidos_lista(int), public.b2b_loja(uuid),
  public.pedido_liberar(uuid, text), public.pedido_cancelar(uuid) to authenticated;

-- 8) Carga inicial da Tabela B2B vigente desde 23/09/2026 (Tabela_Precos_Atacado_Indiao.pdf) -----
insert into public.b2b_precos (sku_base, preco, vigente_desde, atualizado_por) values
  ('CIXW15', 59, '2026-09-23', 'Tabela B2B 23/09/2026'), ('CIXW14', 59, '2026-09-23', 'Tabela B2B 23/09/2026'),
  ('CIXW13', 59, '2026-09-23', 'Tabela B2B 23/09/2026'), ('CIXW12', 59, '2026-09-23', 'Tabela B2B 23/09/2026'),
  ('CIXW11', 59, '2026-09-23', 'Tabela B2B 23/09/2026'), ('CIXW5', 59, '2026-09-23', 'Tabela B2B 23/09/2026'),
  ('CIXWR1', 55, '2026-09-23', 'Tabela B2B 23/09/2026'), ('CSRIXW', 169, '2026-09-23', 'Tabela B2B 23/09/2026'),
  ('CIFW1', 59, '2026-09-23', 'Tabela B2B 23/09/2026'), ('CIFW2', 59, '2026-09-23', 'Tabela B2B 23/09/2026'),
  ('BSAXI6', 69, '2026-09-23', 'Tabela B2B 23/09/2026'), ('BSAXI7', 69, '2026-09-23', 'Tabela B2B 23/09/2026'),
  ('BSAXI9', 69, '2026-09-23', 'Tabela B2B 23/09/2026'), ('BWXI1', 69, '2026-09-23', 'Tabela B2B 23/09/2026'),
  ('FIXP004', 129, '2026-09-23', 'Tabela B2B 23/09/2026')
on conflict (sku_base) do nothing;

-- 9) Permissões (v5.0b): o projeto não dá permissão automática às tabelas novas ------------------
grant select on public.b2b_precos, public.b2b_precos_hist, public.b2b_estoque, public.b2b_config, public.crm_condicoes_cliente, public.pedidos, public.pedido_itens to authenticated;
grant insert, update on public.b2b_precos to authenticated;
grant update on public.b2b_config to authenticated;
grant insert, update, delete on public.crm_condicoes_cliente to authenticated;
grant select on public.portal_produtos to service_role;
grant select, insert, update on public.b2b_estoque to service_role;
grant select on public.b2b_precos, public.b2b_config, public.pedidos, public.pedido_itens to service_role;
grant update (status, tiny_id, tiny_numero, tiny_erro, nf, atualizado_em) on public.pedidos to service_role;

-- 10) Rotina do estoque: tiny_estoque_chamar() chama a Edge Function tiny-estoque com a chave do cofre
create or replace function public.tiny_estoque_chamar(p_corpo jsonb default '{"acao":"estoque","limite":45}'::jsonb) returns bigint
language sql security definer set search_path to 'public' as $$
  select net.http_post(
    url := 'https://lnihrsdpogrtoqodbmtu.supabase.co/functions/v1/tiny-estoque',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-chave', (select decrypted_secret from vault.decrypted_secrets where name = 'tiny_sync_chave')),
    body := p_corpo,
    timeout_milliseconds := 300000)
$$;
revoke all on function public.tiny_estoque_chamar(jsonb) from public, anon, authenticated;

-- 11) Rotina: estoque a cada 15 min, seg–sáb, 8h–19h (Brasília) · 45 SKUs por vez (cada SKU ~1x por hora)
select cron.schedule('tiny-estoque-rodizio', '*/15 11-22 * * 1-6', $$select public.tiny_estoque_chamar('{"acao":"estoque","limite":45}'::jsonb)$$);
-- Envio automático ao Tiny: desligado (b2b_config.envio_tiny_ativo = false). Ligar só com o aprovo do Yuri:
--   update b2b_config set envio_tiny_ativo = true where id = 1;
--   e criar a rotina que reenvia aprovados que falharam: select cron.schedule('pedido-tiny-reenvio', '*/10 11-22 * * 1-6', $$select net.http_post(...pedido-tiny...)$$);

-- ===== v5.2 (03/12/2026): preço ao vivo da lista do Tiny, natureza, prefixo FV e marcador =====
alter table public.b2b_estoque add column if not exists preco numeric(10,2), add column if not exists preco_em timestamptz;
alter table public.b2b_config
  add column if not exists fonte_preco text not null default 'tiny' check (fonte_preco in ('tiny','crm')),
  add column if not exists lista_preco_tiny_id bigint default 679150059,          -- "Tabela Atacado - FOB" no Tiny
  add column if not exists lista_preco_nome text default 'Tabela Atacado - FOB',
  add column if not exists natureza_tiny_id text default '339314035',            -- a mesma dos pedidos do Mercos
  add column if not exists prefixo_oc text not null default 'FV-',               -- força de vendas Indião
  add column if not exists marcador_tiny text default 'Força de Vendas';
alter table public.pedidos add column if not exists codigo text unique;          -- FV-0001 (trigger tg_pedidos_codigo)
-- b2b_preco_sku(sku): lista do Tiny com a tabela do CRM de reserva (ou o contrário, com fonte_preco = 'crm')
-- pedido_salvar passa a usar b2b_preco_sku (aplicado como crm_v5_2b_pedido_salvar_preco_sku)
select cron.schedule('tiny-precos-atacado', '5 11-22 * * 1-6', $$select public.tiny_estoque_chamar('{"acao":"precos"}'::jsonb)$$);

-- ===== v5.2c (03/12/2026): envio automático ao Tiny LIGADO com o aprovo do Yuri =====
-- pedido_tiny_chamar(): chama a Edge Function pedido-tiny com a chave do cofre
-- update b2b_config set envio_tiny_ativo = true where id = 1;
-- select cron.schedule('pedido-tiny-reenvio', '*/10 11-22 * * 1-6', $$select public.pedido_tiny_chamar('{}'::jsonb) where exists (select 1 from public.pedidos where status = 'aprovado' and tiny_id is null)$$);
-- Desligar: update b2b_config set envio_tiny_ativo = false where id = 1;

-- ===== v5.6 (03/12/2026): títulos em aberto do Tiny (contas a receber) =====
-- Tabela crm_titulos (id_tiny, conta_id, cpf_cnpj, numero_doc, emissao, vencimento, valor, saldo, situacao, ativo), RLS leitura gestor/vendas/representante.
-- crm_titulos_ligar() liga pelo CPF/CNPJ (contas.cnpj ou crm_nf_vendas.cliente_doc); crm_titulos_resumo() devolve por loja: aberto, vencido, atraso, próximo.
-- Edge Function tiny-consulta ação sync_titulos (contas.receber.pesquisa aberto+parcial; conta.receber.obter só uma vez por título para o CPF/CNPJ).
-- Rotina: select cron.schedule('tiny-titulos-abertos', '20 11-21/2 * * 1-6', $$select public.tiny_consulta_chamar('{"acao":"sync_titulos"}'::jsonb)$$);
-- pedido_salvar: título vencido -> prazo vai para liberação do gestor; b2b_loja traz "titulos".

-- ===== v5.7 (03/12/2026): "Minhas vendas" (pedidos do Tiny por vendedor) e etiqueta Devedor =====
-- Tabela crm_tiny_pedidos (id_tiny, numero, data, cliente, cpf_cnpj, conta_id, valor, situacao, vendedor_tiny, oc, forma_pagamento, condicao, parcelas, itens, id_nota, rastreio, marcadores).
-- RLS: gestor vê tudo; vendas/representante só os pedidos em que perfis.nome_tiny = vendedor do pedido no Tiny.
-- tiny-consulta ação sync_vendas (pedidos.pesquisa por vendedor, últimos 120 dias; pedido.obter só dos novos e recentes).
-- select cron.schedule('tiny-vendas-vendedores', '40 11-22 * * 1-6', $$select public.tiny_consulta_chamar('{"acao":"sync_vendas","dias":120}'::jsonb)$$);
