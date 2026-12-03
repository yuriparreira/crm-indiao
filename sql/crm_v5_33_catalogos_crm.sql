-- CRM v5.33 · quem tem perfil ativo no CRM lê os catálogos ativos do portal (para mandar ao lojista)
create policy crm_materiais_ler on public.portal_materiais for select to authenticated
  using (ativo and exists (select 1 from public.perfis p where lower(p.email::text) = lower(auth.jwt()->>'email') and p.ativo));
create policy crm_materiais_obj_ler on storage.objects for select to authenticated
  using (bucket_id = 'portal' and name like 'materiais/%'
         and exists (select 1 from public.perfis p where lower(p.email::text) = lower(auth.jwt()->>'email') and p.ativo));
