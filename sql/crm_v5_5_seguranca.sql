-- CRM v5.5 · correções de segurança no Supabase CRM IS · 03/12/2026 · Comercial
-- APLICADO em 03/12/2026 com o aprovo do Yuri na sessão do Comercial (migração crm_v5_5_seguranca). Pedido original da Diretoria.
-- Testado: pedido_json por papel (gestor/vendas veem, sdr/desconhecido não), pedido_salvar ok, pedido-tiny simular ok. FALTA o Yuri ligar o hook no painel (parte 2).

-- =====================================================================================================
-- 1) Funções SECURITY DEFINER que qualquer usuário logado podia chamar sem conferir o papel
-- =====================================================================================================
-- Quem usa (conferido em 03/12: código do CRM, do portal, das 6 Edge Functions e das funções do banco):
--   pedido_json          -> app de pedido (pedidos.js) e as funções pedido_salvar, pedido_liberar, pedido_cancelar, b2b_loja
--   b2b_preco_sku        -> só a função pedido_salvar (o app calcula o preço pelas tabelas)
--   lead_aberto_da_conta -> ninguém (nem app, nem portal, nem Edge Function, nem outra função)
-- Chamada de dentro de outra função SECURITY DEFINER roda com o dono da função, então tirar o EXECUTE do usuário não quebra
-- pedido_salvar e b2b_loja.

-- 1a) pedido_json: mesmo filtro da tabela pedidos (gestor e vendas veem todos; representante só os dele; resto não vê nada)
create or replace function public.pedido_json(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(pd) || jsonb_build_object(
    'loja', c.nome, 'cidade', c.cidade, 'uf', c.uf, 'cnpj', c.cnpj, 'whatsapp', c.whatsapp,
    'itens', coalesce((select jsonb_agg(to_jsonb(i) order by i.sku_base, i.cor, i.sku) from pedido_itens i where i.pedido_id = pd.id), '[]'::jsonb))
  from pedidos pd join contas c on c.id = pd.conta_id
  where pd.id = p_id
    and ((select meu_papel()) in ('gestor','vendas')
         or ((select meu_papel()) = 'representante' and pd.vendedor = (select meu_nome())))
$$;

-- 1b) b2b_preco_sku: só as funções do banco e o service_role usam
revoke execute on function public.b2b_preco_sku(text) from public, anon, authenticated;
grant execute on function public.b2b_preco_sku(text) to service_role;

-- 1c) lead_aberto_da_conta: ninguém usa; fica só para o service_role (se aparecer uso, volta com conferência de papel)
revoke execute on function public.lead_aberto_da_conta(uuid) from public, anon, authenticated;
grant execute on function public.lead_aberto_da_conta(uuid) to service_role;

-- 1d) De carona (advisor): função de gatilho não precisa de EXECUTE para usuário; o gatilho continua disparando
revoke execute on function public.pos_venda_vendido_trg() from public, anon, authenticated;
-- 1e) fmt_codigo com search_path fixo (só usa funções do sistema)
alter function public.fmt_codigo(text, bigint) set search_path = pg_catalog, public;

-- =====================================================================================================
-- 2) Cadastro aberto: só cria login quem estiver liberado (Auth Hook "Before User Created")
-- =====================================================================================================
-- Liberado = e-mail ativo em perfis (CRM), portal_equipe ou portal_acessos (portal dos lojistas).
-- Não mexe em quem já tem login (o hook só roda na criação). Não desliga "Allow new users to sign up".
-- O lojista continua entrando no portal como hoje: a equipe cadastra o e-mail em Lojistas (portal_acessos) e ele pede o código.
create or replace function public.auth_antes_criar_usuario(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_email text := lower(nullif(trim(event->'user'->>'email'), ''));
begin
  if v_email is not null and (
       exists (select 1 from perfis where lower(email::text) = v_email and ativo)
    or exists (select 1 from portal_equipe where lower(email) = v_email and ativo)
    or exists (select 1 from portal_acessos where lower(email) = v_email and ativo)) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403,
    'message', 'Este e-mail ainda não tem acesso liberado. Fale com a Indião Store.'));
end $$;
revoke execute on function public.auth_antes_criar_usuario(jsonb) from public, anon, authenticated;
grant execute on function public.auth_antes_criar_usuario(jsonb) to supabase_auth_admin;
-- LIGAR (painel do Supabase, só o Yuri): Authentication › Hooks › "Before User Created" › Postgres › public.auth_antes_criar_usuario

-- =====================================================================================================
-- COMO DESFAZER
-- =====================================================================================================
-- 2) Desligar o hook no painel (Authentication › Hooks) e:  drop function public.auth_antes_criar_usuario(jsonb);
-- 1a) Voltar a pedido_json sem o "and (...)" do where (versão em crm_v5_0_pedidos.sql).
-- 1b/1c) grant execute on function public.b2b_preco_sku(text), public.lead_aberto_da_conta(uuid) to authenticated;
-- 1d) grant execute on function public.pos_venda_vendido_trg() to authenticated;
-- 1e) alter function public.fmt_codigo(text, bigint) reset search_path;
