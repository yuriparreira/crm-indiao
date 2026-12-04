-- v5.36 (04/12/2026): papel "representante" aceito em perfis (Franklin e Claudio).
-- O app já trata o papel (pedido, carteira, vendas), mas a regra da tabela só aceitava gestor, vendas e sdr.
-- Aplicada em 04/12/2026 com o aprovo do Yuri.
alter table public.perfis drop constraint perfis_papel_check;
alter table public.perfis add constraint perfis_papel_check check (papel = any (array['gestor','vendas','sdr','representante']));
