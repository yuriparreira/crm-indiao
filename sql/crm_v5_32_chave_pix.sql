-- CRM v5.32 · chave Pix da empresa (CNPJ) no PDF do pedido/orçamento (Yuri, 03/12/2026)
alter table b2b_config add column if not exists chave_pix text;
update b2b_config set chave_pix = '61168071000192' where id = 1;
