-- CRM v5.48 (11/12/2026): aviso e nova tentativa quando a sincronização diária Tiny -> CRM falha.
-- Motivo: em 10/12 o Tiny devolveu uma página de erro às 06:30 e ninguém soube; notas do dia não entraram.

-- 1) Nova tentativa automática: se ainda não houve execução ok no dia (UTC), roda de novo.
create or replace function public.tiny_sync_retentar() returns text
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from tiny_sync_execucoes where inicio::date = (now() at time zone 'utc')::date and fim is not null and erro is null) then
    return 'ok hoje, nada a fazer';
  end if;
  if exists (select 1 from tiny_sync_execucoes where fim is null and inicio > now() - interval '15 minutes') then
    return 'execução em andamento';
  end if;
  perform public.tiny_sync_chamar('{}'::jsonb);
  return 'nova tentativa disparada';
end $$;
revoke all on function public.tiny_sync_retentar() from public, anon, authenticated;

-- 08:30 e 11:30 de Brasília (11:30 e 14:30 UTC); o sync normal é às 06:30 (09:30 UTC)
select cron.schedule('tiny-sync-retentativa', '30 11,14 * * *', $c$select public.tiny_sync_retentar()$c$);

-- 2) Situação do sync para o aviso no Painel (só o gestor enxerga)
create or replace function public.crm_sync_status() returns json
language sql stable security definer set search_path = public as $$
  select case when public.meu_papel() = 'gestor' then json_build_object(
    'ultimo_ok', (select max(fim) from tiny_sync_execucoes where fim is not null and erro is null),
    'ultima', (select json_build_object('inicio', inicio, 'fim', fim, 'erro', left(erro, 160)) from tiny_sync_execucoes order by id desc limit 1)
  ) end
$$;
revoke all on function public.crm_sync_status() from public, anon;
grant execute on function public.crm_sync_status() to authenticated;
