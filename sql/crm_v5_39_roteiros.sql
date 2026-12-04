-- v5.39 (04/12/2026, pedido do Yuri): mensagens padrão dos toques editáveis pelo gestor (Configurações).
-- Uma linha por mensagem (chave: d0, d2, insta, liga, d10, d14, reativ, retorno, qualif, site). Sem linha = texto padrão do app.
create table if not exists public.crm_roteiros (
  chave text primary key,
  texto text not null check (length(texto) between 1 and 2000),
  atualizado_em timestamptz not null default now(),
  atualizado_por text default (auth.jwt() ->> 'email')
);
alter table public.crm_roteiros enable row level security;
create policy crm_roteiros_ler on public.crm_roteiros for select to authenticated using ((select meu_papel()) is not null);
create policy crm_roteiros_gestor on public.crm_roteiros for all to authenticated
  using ((select meu_papel()) = 'gestor') with check ((select meu_papel()) = 'gestor');
grant select, insert, update, delete on public.crm_roteiros to authenticated;
