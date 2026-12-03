-- CRM v5.17 · 03/12/2026 · Comercial · aprovado pelo Yuri (revisão do Mercos, plano v2 seção 10)
-- 1) Orçamento: status 'orcamento' (salva, gera PDF e vai por WhatsApp; não vai ao Tiny). Vira pedido pelo "Enviar pedido".
--    As regras da política rodam também no orçamento e ficam em "motivos" como aviso do que vai para liberação.
-- 2) Prazo negociado ("Outro"): dias separados por barra, em ordem crescente (ex.: 15/30/45/60/75/90/105).
--    Cada vendedor tem um limite próprio (perfis.prazo_livre_max_dias = dias da última parcela; vazio = sem prazo livre).
--    Dentro do limite: aprovação automática. Acima, ou vendedor sem prazo livre: liberação do gestor. Gestor: sem limite.
--    Loja com lista de prazos própria (crm_condicoes_cliente.condicoes): prazo fora dela continua indo para liberação.

alter table public.perfis add column if not exists prazo_livre_max_dias int check (prazo_livre_max_dias is null or prazo_livre_max_dias between 1 and 365);

alter table public.pedidos drop constraint if exists pedidos_status_check;
alter table public.pedidos add constraint pedidos_status_check
  check (status in ('rascunho','orcamento','aguardando_liberacao','aprovado','no_tiny','faturado','cancelado','erro'));

create or replace function public.pedido_salvar(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare
  v_papel text := meu_papel(); v_nome text := meu_nome();
  v_cfg b2b_config; v_cond crm_condicoes_cliente; v_ped pedidos;
  v_id uuid := nullif(p->>'id','')::uuid; v_conta uuid := (p->>'conta_id')::uuid;
  v_acao text := coalesce(p->>'acao','rascunho');
  v_forma text := nullif(p->>'forma',''); v_prazo text := nullif(nullif(trim(p->>'prazo'),''),'À vista');
  v_legado text := nullif(p->>'pagamento',''); v_pag text;
  v_ent text := coalesce(nullif(p->>'entrega',''),'FOB');
  v_frete numeric := coalesce(nullif(p->>'valor_frete','')::numeric, 0);
  v_desc numeric := coalesce(nullif(p->>'desconto_pct','')::numeric, 0);
  v_vend text; v_checar boolean;
  v_pecas int; v_sub numeric; v_desc_val numeric; v_total numeric;
  v_motivos text[] := '{}'; v_teto numeric; v_min numeric; v_novo boolean; v_prazos text[];
  v_sem_preco text; v_falta text; v_inval text;
  v_dias int[]; v_lim int;
begin
  if v_papel is null or v_papel not in ('gestor','vendas','representante') then raise exception 'Acesso não liberado para pedidos'; end if;
  if v_acao not in ('rascunho','orcamento','enviar') then raise exception 'Ação inválida: %', v_acao; end if;
  v_checar := v_acao in ('enviar','orcamento');
  if v_conta is null or not exists (select 1 from contas where id = v_conta) then raise exception 'Escolha a loja do pedido'; end if;
  if jsonb_array_length(coalesce(p->'itens','[]'::jsonb)) = 0 and v_checar then raise exception 'O pedido está sem itens'; end if;

  select * into v_ped from pedidos where id = v_id or (v_id is null and origem_local is not null and origem_local = p->>'origem_local') limit 1;
  if found then
    if v_ped.status not in ('rascunho','orcamento','aguardando_liberacao','erro','aprovado') or v_ped.tiny_id is not null then raise exception 'Este pedido já está no Tiny e não pode ser alterado (status: %)', v_ped.status; end if;
    if v_papel <> 'gestor' and v_ped.vendedor <> v_nome then raise exception 'Só o vendedor do pedido ou o gestor podem alterar'; end if;
  end if;

  select * into v_cfg from b2b_config where id = 1;
  select * into v_cond from crm_condicoes_cliente where conta_id = v_conta and (validade is null or validade >= current_date);

  -- forma + prazo (o app manda "forma" e "prazo"; pedidos antigos guardados no celular mandam só "pagamento")
  if v_forma is null and v_legado is not null then
    if v_legado ~* '^pix$' then v_forma := 'Pix';
    elsif v_legado ~* 'transfer' then v_forma := 'Depósito';
    elsif v_legado ~* 'cart' then v_forma := 'Cartão de crédito';
    else v_forma := 'Boleto'; v_prazo := v_legado; end if;
  end if;
  if v_prazo is not null and not (v_forma = any (v_cfg.formas_prazo)) then v_prazo := null; end if;
  if v_prazo is not null then
    v_prazo := regexp_replace(regexp_replace(v_prazo, '\s*dias?\s*$', '', 'i'), '[\s,;\-]+', '/', 'g');
    if v_prazo !~ '^\d{1,3}(/\d{1,3})*$' then raise exception 'Prazo "%" inválido: use os dias separados por barra, ex.: 30/60/90', v_prazo; end if;
    v_dias := string_to_array(v_prazo, '/')::int[];
    if exists (select 1 from generate_subscripts(v_dias, 1) i where i > 1 and v_dias[i] <= v_dias[i-1]) or v_dias[array_upper(v_dias,1)] > 365 then
      raise exception 'Prazo "%" inválido: os dias têm de crescer e ir até 365', v_prazo; end if;
  end if;
  v_pag := v_forma || coalesce(' ' || v_prazo, '');

  -- vendedor: quem tira o pedido; o gestor pode escolher
  v_vend := case when v_papel = 'gestor' then coalesce(nullif(p->>'vendedor',''), v_ped.vendedor, v_nome) else coalesce(v_ped.vendedor, v_nome) end;

  drop table if exists _it;
  create temp table _it on commit drop as
    select i.sku, sum(i.qtd)::int qtd from jsonb_to_recordset(coalesce(p->'itens','[]'::jsonb)) as i(sku text, qtd int)
    where coalesce(i.qtd,0) > 0 group by i.sku;
  select string_agg(_it.sku, ', ') into v_inval from _it left join b2b_estoque e on e.sku = _it.sku where e.sku is null;
  if v_inval is not null then raise exception 'Produto não encontrado no estoque: %', v_inval; end if;
  select string_agg(distinct e.sku_base, ', ') into v_sem_preco from _it join b2b_estoque e using (sku) where b2b_preco_sku(e.sku) is null;
  if v_sem_preco is not null then raise exception 'Sem preço de atacado: %. Cadastre o preço na lista do Tiny (Tabela Atacado - FOB).', v_sem_preco; end if;

  select coalesce(sum(_it.qtd),0), coalesce(sum(_it.qtd * b2b_preco_sku(_it.sku)),0) into v_pecas, v_sub from _it;
  v_desc_val := round(v_sub * v_desc / 100, 2);
  v_total := v_sub - v_desc_val + v_frete;

  if v_acao = 'enviar' then
    if v_forma is null then raise exception 'Escolha a forma de pagamento'; end if;
    if not exists (select 1 from perfis where nome = v_vend and ativo and nome_tiny is not null) then
      raise exception 'Escolha o vendedor do pedido: "%" não tem vendedor cadastrado no Tiny', v_vend; end if;
  end if;
  if v_checar then
    if v_forma is not null and (not (v_forma = any (v_cfg.formas_tiny)) or v_forma = any (v_cfg.formas_ocultas)) then v_motivos := v_motivos || format('Forma "%s" não está liberada no app', v_forma); end if;
    v_novo := b2b_cliente_novo(v_conta, v_ped.id);
    v_teto := coalesce(v_cond.desconto_max, v_cfg.teto_desconto);
    if v_desc > v_teto then v_motivos := v_motivos || format('Desconto de %s%% acima do teto de %s%%', v_desc, v_teto); end if;
    if v_prazo is not null then
      if v_cond.condicoes is not null and not (v_prazo = any (v_cond.condicoes)) and v_papel <> 'gestor' then
        v_motivos := v_motivos || format('Prazo "%s" não liberado para esta loja', v_prazo);
      elsif not (v_prazo = any (coalesce(v_cond.condicoes, v_cfg.prazos))) and v_papel <> 'gestor' then
        select prazo_livre_max_dias into v_lim from perfis where nome = v_vend;
        if v_lim is null then v_motivos := v_motivos || format('Prazo negociado "%s": vendedor sem prazo livre liberado', v_prazo);
        elsif v_dias[array_upper(v_dias,1)] > v_lim then v_motivos := v_motivos || format('Prazo negociado "%s" passa do limite do vendedor (até %s dias)', v_prazo, v_lim);
        end if;
      end if;
      if coalesce(v_cond.bloqueado, false) then v_motivos := v_motivos || 'Loja bloqueada para prazo: só à vista'::text; end if;
      if v_novo and not coalesce(v_cond.prazo_1o_pedido, false) then v_motivos := v_motivos || '1º pedido é à vista'::text; end if;
      if exists (select 1 from crm_titulos t where t.conta_id = v_conta and t.ativo and t.saldo > 0 and t.vencimento < current_date) then
        v_motivos := v_motivos || 'Loja com título vencido no Tiny: prazo só com liberação do gestor'::text; end if;
      if v_cond.limite_credito is not null and v_total > v_cond.limite_credito then v_motivos := v_motivos || format('Total acima do limite de crédito (R$ %s)', v_cond.limite_credito); end if;
    end if;
    v_min := coalesce(v_cond.pedido_minimo, v_cfg.pedido_minimo);
    if v_min is not null and v_total < v_min then v_motivos := v_motivos || format('Abaixo do pedido mínimo de R$ %s', v_min); end if;
    select string_agg(format('%s (pediu %s, tem %s)', e.sku, _it.qtd, e.disponivel::int), '; ') into v_falta
      from _it join b2b_estoque e using (sku) where _it.qtd > e.disponivel;
    if v_falta is not null then v_motivos := v_motivos || ('Estoque insuficiente: ' || v_falta); end if;
  end if;

  if v_ped.id is null then
    insert into pedidos (conta_id, vendedor, origem_local, criado_por) values (v_conta, v_vend, nullif(p->>'origem_local',''), v_nome)
    returning * into v_ped;
  end if;
  update pedidos set
    conta_id = v_conta, vendedor = v_vend,
    forma = v_forma, prazo = v_prazo, pagamento = v_pag, entrega = v_ent, valor_frete = v_frete, desconto_pct = v_desc,
    pecas = v_pecas, subtotal = v_sub, desconto_valor = v_desc_val, total = v_total,
    obs = nullif(p->>'obs',''), obs_interna = nullif(p->>'obs_interna',''),
    validade = current_date + v_cfg.validade_dias,
    status = case when v_acao = 'rascunho' then 'rascunho' when v_acao = 'orcamento' then 'orcamento'
                  when cardinality(v_motivos) = 0 then 'aprovado' else 'aguardando_liberacao' end,
    motivos = case when v_checar then v_motivos else null end,
    enviado_em = case when v_acao = 'enviar' then now() else enviado_em end,
    tiny_erro = null,
    atualizado_em = now()
  where id = v_ped.id returning * into v_ped;

  delete from pedido_itens where pedido_id = v_ped.id;
  insert into pedido_itens (pedido_id, sku, sku_base, cor, tamanho, qtd, preco)
    select v_ped.id, _it.sku, e.sku_base, e.cor, e.tamanho, _it.qtd, b2b_preco_sku(_it.sku)
    from _it join b2b_estoque e using (sku);

  return pedido_json(v_ped.id);
end $function$;
