-- CRM v5.11 · 03/12/2026 · Comercial · APLICADO com o aprovo do Yuri (migrações crm_v5_11_portal_acesso_auto e crm_v5_11_cliente_novo)
-- 1) Carga: 29 clientes do CRM com e-mail ganharam acesso ao portal (portal_acessos, criado_por 'carga clientes 03/12 (aprovo do Yuri)'). Nenhum e-mail enviado.
--    insert into portal_acessos (email, conta_id, ativo, criado_por, criado_em, loja_nome, cnpj, cidade, uf, whatsapp)
--    select lower(trim(c.email)), c.id, true, 'carga clientes 03/12 (aprovo do Yuri)', now(), c.nome, c.cnpj, c.cidade, c.uf, c.whatsapp
--    from pos_venda v join contas c on c.id = v.conta_id where coalesce(trim(c.email),'') <> '' on conflict (email) do nothing;
--    Desfazer: delete from portal_acessos where criado_por = 'carga clientes 03/12 (aprovo do Yuri)';

-- 2) Acesso automático ao portal: cliente (pos_venda) com e-mail válido ganha acesso; vale para cliente novo e para cliente que ganha e-mail depois
create or replace function public.portal_acesso_auto(p_conta uuid, p_origem text) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into portal_acessos (email, conta_id, ativo, criado_por, criado_em, loja_nome, cnpj, cidade, uf, whatsapp)
  select lower(trim(c.email)), c.id, true, p_origem, now(), c.nome, c.cnpj, c.cidade, c.uf, c.whatsapp
  from contas c
  where c.id = p_conta
    and lower(trim(coalesce(c.email,''))) ~ '^[^@\s;,]+@[^@\s;,]+\.[^@\s;,]+$'
    and exists (select 1 from pos_venda v where v.conta_id = c.id)
  on conflict (email) do nothing;
end $$;
revoke execute on function public.portal_acesso_auto(uuid, text) from public, anon, authenticated;
grant execute on function public.portal_acesso_auto(uuid, text) to service_role;

create or replace function public.tg_portal_acesso_pv() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.conta_id is not null then perform portal_acesso_auto(new.conta_id, 'automático: virou cliente'); end if;
  return new;
end $$;
create or replace function public.tg_portal_acesso_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.email,'') <> coalesce(old.email,'') then perform portal_acesso_auto(new.id, 'automático: e-mail do cliente'); end if;
  return new;
end $$;
revoke execute on function public.tg_portal_acesso_pv() from public, anon, authenticated;
revoke execute on function public.tg_portal_acesso_email() from public, anon, authenticated;
create trigger portal_acesso_pv after insert on public.pos_venda for each row execute function public.tg_portal_acesso_pv();
create trigger portal_acesso_email after update of email on public.contas for each row execute function public.tg_portal_acesso_email();
-- crm_tiny_ingest: conta que já existia sem e-mail recebe o e-mail da nota (linha nova depois do update do CNPJ):
--   if not nova_conta and coalesce(p->'cliente'->>'email','') <> '' then update contas set email = p->'cliente'->>'email' where id = cid and coalesce(email,'') = ''; end if;

-- 3) Cadastro completo para o contato do Tiny (pedido-tiny v1.4) e 4) loja nova no app de pedido
alter table public.contas add column if not exists razao_social text;
alter table public.contas add column if not exists numero text;
alter table public.contas add column if not exists complemento text;
alter table public.contas add column if not exists bairro text;
alter table public.contas add column if not exists ie text;
alter table public.contas add column if not exists tiny_id text;
-- b2b_conta_nova(p jsonb): gestor, vendas e representante; CNPJ com 14 números; se o CNPJ já existe, só completa o que está vazio.
-- (corpo completo na migração crm_v5_11_cliente_novo)
