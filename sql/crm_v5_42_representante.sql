-- CRM v5.42 · representante externo (decisão do Yuri, 09/12/2026)
-- O representante só lê e só tira pedido para as lojas da carteira dele: pos_venda.vendedor = meu_nome(), ou loja que ele
-- mesmo cadastrou no app e que ainda não tem pós-venda de ninguém. Sem prospecção, leads, visitas, rotas, metas, roteiros nem
-- edição do pós-venda. Complemento do Yuri (09/12): catálogos, tabela de preços em PDF, cadastro de loja nova, as próprias
-- vendas no Tiny e os títulos da carteira ficam liberados; pedido fora da política vai para a liberação do gestor.
-- Gestor, vendas e sdr não mudam.

-- 1. Funções de apoio
create or replace function public.eh_rep() returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_papel() = 'representante', false)
$$;
create or replace function public.rep_carteira(p_conta uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.pos_venda v
                  where v.conta_id = p_conta and lower(btrim(v.vendedor)) = lower(coalesce(public.meu_nome(), '')))
      or (exists (select 1 from public.contas c
                   where c.id = p_conta and lower(btrim(c.criado_por)) = lower(coalesce(public.meu_nome(), '')))
          and not exists (select 1 from public.pos_venda v where v.conta_id = p_conta))
$$;
revoke all on function public.eh_rep() from public, anon;
revoke all on function public.rep_carteira(uuid) from public, anon;
grant execute on function public.eh_rep() to authenticated;
grant execute on function public.rep_carteira(uuid) to authenticated;

-- 2. Políticas (RLS)
alter policy prosp_ler on public.prospeccoes using (
  not (select public.eh_rep())
  and (
    ((select meu_papel()) = any (array['gestor','vendas']))
    or (
      ((select meu_papel()) is not null)
      and ((coalesce(btrim(sdr), '') = '') or (lower(btrim(sdr)) = lower((select meu_nome()))))
    )
  )
);
alter policy prosp_criar on public.prospeccoes with check (meu_papel() is not null and not public.eh_rep());
alter policy prosp_editar on public.prospeccoes using (
  not public.eh_rep() and ((meu_papel() = any (array['gestor','vendas'])) or (sdr = meu_nome()) or (sdr is null)));

alter policy contas_ler on public.contas using (
  ((select public.eh_rep()) and public.rep_carteira(contas.id))
  or (
    not (select public.eh_rep())
    and (
      ((select meu_papel()) = any (array['gestor','vendas']))
      or (
        ((select meu_papel()) is not null)
        and (
          exists (select 1 from prospeccoes p where p.conta_id = contas.id
                   and ((coalesce(btrim(p.sdr), '') = '') or (lower(btrim(p.sdr)) = lower((select meu_nome())))))
          or exists (select 1 from leads l where l.conta_id = contas.id and lower(btrim(l.responsavel)) = lower((select meu_nome())))
          or exists (select 1 from pos_venda v where v.conta_id = contas.id and lower(btrim(v.vendedor)) = lower((select meu_nome())))
        )
      )
    )
  )
);
alter policy contas_criar on public.contas with check (meu_papel() is not null and not public.eh_rep());
alter policy contas_editar on public.contas using (
  not public.eh_rep() and ((meu_papel() = any (array['gestor','vendas'])) or (exists (select 1 from prospeccoes p
    where p.conta_id = contas.id and ((p.sdr = meu_nome()) or (p.sdr is null))))));

alter policy leads_ler on public.leads using (
  not (select public.eh_rep())
  and (
    ((select meu_papel()) = 'gestor')
    or (
      ((select meu_papel()) is not null)
      and (
        (lower(btrim(responsavel)) = lower((select meu_nome())))
        or (((select meu_papel()) = 'vendas') and (coalesce(btrim(responsavel), '') = ''))
        or exists (select 1 from prospeccoes p where p.id = leads.prospeccao_id and lower(btrim(p.sdr)) = lower((select meu_nome())))
      )
    )
  )
);
alter policy leads_criar on public.leads with check (meu_papel() is not null and not public.eh_rep());
alter policy leads_editar on public.leads
  using (not public.eh_rep() and ((meu_papel() = any (array['gestor','vendas'])) or (responsavel = meu_nome())))
  with check (not public.eh_rep() and ((meu_papel() = any (array['gestor','vendas'])) or (responsavel = meu_nome())
    or ((meu_papel() = 'sdr') and (responsavel = 'Pedro') and (status = 'Qualificado'))));

alter policy inter_criar on public.interacoes with check (meu_papel() is not null and not public.eh_rep());

alter policy vis_ler on public.visitas using (
  not public.eh_rep() and ((meu_papel() = any (array['gestor','vendas'])) or (agendado_por = meu_nome())
  or (exists (select 1 from prospeccoes p where p.conta_id = visitas.conta_id and ((p.sdr = meu_nome()) or (coalesce(p.sdr, '') = ''))))
  or (exists (select 1 from leads l where l.conta_id = visitas.conta_id and l.responsavel = meu_nome()))));
alter policy vis_criar on public.visitas with check (
  not public.eh_rep() and ((meu_papel() = any (array['gestor','vendas'])) or ((roteiro_id is null) and (agendado_por = meu_nome()) and (
    (exists (select 1 from prospeccoes p where p.conta_id = visitas.conta_id and ((p.sdr = meu_nome()) or (coalesce(p.sdr, '') = ''))))
    or (exists (select 1 from leads l where l.conta_id = visitas.conta_id and l.responsavel = meu_nome()))))));
alter policy vis_editar on public.visitas
  using (not public.eh_rep() and ((meu_papel() = any (array['gestor','vendas'])) or ((agendado_por = meu_nome()) and (roteiro_id is null))))
  with check (not public.eh_rep() and ((meu_papel() = any (array['gestor','vendas'])) or ((agendado_por = meu_nome()) and (roteiro_id is null))));

alter policy rotas_ler on public.rotas using (meu_papel() is not null and not public.eh_rep());
alter policy paradas_ler on public.rota_paradas using (meu_papel() is not null and not public.eh_rep());
alter policy cidades_planejar_ler on public.cidades_planejar using (meu_papel() is not null and not public.eh_rep());
alter policy crm_metas_ler on public.crm_metas using ((select meu_papel()) is not null and not (select public.eh_rep()));
alter policy crm_roteiros_ler on public.crm_roteiros using ((select meu_papel()) is not null and not (select public.eh_rep()));
alter policy pv_editar on public.pos_venda using (
  not public.eh_rep() and ((meu_papel() = 'gestor') or (vendedor = meu_nome()) or meu_supervisor()));

alter policy crm_titulos_ler on public.crm_titulos using (
  ((select meu_papel()) = any (array['gestor','vendas'])) or ((select public.eh_rep()) and public.rep_carteira(conta_id)));
alter policy condicoes_ler on public.crm_condicoes_cliente using (
  ((select meu_papel()) = any (array['gestor','vendas'])) or ((select public.eh_rep()) and public.rep_carteira(conta_id)));

-- 3. Funções security definer: mesma regra por dentro
do $$
declare r record; def text; novo text;
  guarda text := E'\nbegin\n  if public.meu_papel() = ''representante'' then raise exception ''Sem acesso para representante''; end if;\n';
begin
  -- funções de leads, prospecção, histórico, rotas e pós-venda: bloqueadas para o representante
  for r in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_language l on l.oid = p.prolang
            where n.nspname = 'public' and l.lanname = 'plpgsql'
              and p.proname in ('crm_add_lead','crm_add_prosp','crm_history','crm_timeline','crm_update_lead','crm_update_prosp','crm_update_pv','crm_rota_conta','crm_rota_lojas','crm_carteira_definir')
  loop
    def := pg_get_functiondef(r.oid);
    if position('representante' in def) = 0 then
      novo := regexp_replace(def, E'\nbegin\n', guarda);
      if novo = def then raise exception 'sem "begin" em %', r.oid::regprocedure; end if;
      execute novo;
    end if;
  end loop;

  -- crm_rotas_da_conta (sql): sem rotas para o representante
  select pg_get_functiondef('public.crm_rotas_da_conta(uuid)'::regprocedure) into def;
  novo := replace(def, 'where c.id = p_conta and meu_papel() is not null', 'where c.id = p_conta and meu_papel() is not null and not eh_rep()');
  if novo = def then raise exception 'crm_rotas_da_conta: âncora não encontrada'; end if;
  execute novo;

  -- b2b_loja: só lojas da carteira
  select pg_get_functiondef('public.b2b_loja(uuid)'::regprocedure) into def;
  novo := replace(def, $a$then raise exception 'Acesso não liberado'; end if;$a$,
    $a$then raise exception 'Acesso não liberado'; end if;
  if meu_papel() = 'representante' and not rep_carteira(p_conta) then raise exception 'Esta loja não é da sua carteira'; end if;$a$);
  if novo = def then raise exception 'b2b_loja: âncora não encontrada'; end if;
  execute novo;

  -- pedido_salvar: só lojas da carteira
  select pg_get_functiondef('public.pedido_salvar(jsonb)'::regprocedure) into def;
  novo := replace(def, $a$then raise exception 'Escolha a loja do pedido'; end if;$a$,
    $a$then raise exception 'Escolha a loja do pedido'; end if;
  if v_papel = 'representante' and not rep_carteira(v_conta) then raise exception 'Esta loja não é da sua carteira'; end if;$a$);
  if novo = def then raise exception 'pedido_salvar: âncora não encontrada'; end if;
  execute novo;

  -- b2b_conta_nova: representante cadastra loja nova (fica na carteira dele por contas.criado_por);
  -- se o CNPJ já existe e a loja não é da carteira dele, não mexe nem mostra os dados
  select pg_get_functiondef('public.b2b_conta_nova(jsonb)'::regprocedure) into def;
  novo := replace(def, E'  if cid is not null then
    update contas set',
    E'  if cid is not null and v_papel = ''representante'' and not rep_carteira(cid) then
    raise exception ''Esta loja já está cadastrada com outro vendedor. Fale com o Pedro.''; end if;
  if cid is not null then
    update contas set');
  if novo = def then raise exception 'b2b_conta_nova: âncora não encontrada'; end if;
  execute novo;

  -- crm_titulos_resumo: representante só vê os títulos da carteira
  select pg_get_functiondef('public.crm_titulos_resumo()'::regprocedure) into def;
  novo := replace(def, 'where ativo and conta_id is not null and saldo > 0 group by conta_id',
    $a$where ativo and conta_id is not null and saldo > 0 and (meu_papel() <> 'representante' or rep_carteira(conta_id)) group by conta_id$a$);
  if novo = def then raise exception 'crm_titulos_resumo: âncora não encontrada'; end if;
  execute novo;

  -- crm_boot: representante não recebe leads nem prospecção
  select pg_get_functiondef('public.crm_boot()'::regprocedure) into def;
  novo := replace(replace(def,
    'from leads l where crm_pode(l.responsavel, v_me, v_admin)', $a$from leads l where v_papel <> 'representante' and crm_pode(l.responsavel, v_me, v_admin)$a$),
    'from prospeccoes p where crm_pode(p.sdr, v_me, v_admin)', $a$from prospeccoes p where v_papel <> 'representante' and crm_pode(p.sdr, v_me, v_admin)$a$);
  if novo = def or position($a$v_papel <> 'representante' and crm_pode(p.sdr$a$ in novo) = 0 then raise exception 'crm_boot: âncora não encontrada'; end if;
  execute novo;
end $$;


-- v5.42c (09/12/2026, aplicada como crm_v5_42c_representante_produtos): o representante lê os produtos à venda
-- e as fotos deles (o app de pedido monta a lista por portal_produtos). Não mexe na portal_papel().
create policy produtos_ler_rep on public.portal_produtos for select to authenticated
  using ((select public.eh_rep()) and ativo and vender);
create policy crm_produtos_obj_ler_rep on storage.objects for select to authenticated
  using (bucket_id = 'portal' and (name like 'produtos/%' or name like 'mini/produtos/%') and (select public.eh_rep()));
