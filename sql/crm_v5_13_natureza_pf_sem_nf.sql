-- CRM v5.13 · 03/12/2026 · Comercial · APLICADO (migrações crm_v5_13_natureza_pf_pedido_sem_nf e crm_v5_13_natureza_sem_ie), com o aprovo do Yuri
-- Natureza (Yuri, 03/12; decisoes.md): com IE = 339314093 "Venda de mercadorias de terceiros" (atacado);
--   sem IE, ISENTO ou CPF = 339314035 "Venda de mercadorias de terceiros para consumidor final". O pedido-tiny v1.6 escolhe pela IE do cadastro no Tiny.
-- Conta bancária dos pedidos e das parcelas: "IS - Sicoob" (b2b_config.conta_bancaria_tiny); sempre manda parcela (à vista = 0 dia).
alter table public.b2b_config add column if not exists conta_bancaria_tiny text;
alter table public.b2b_config add column if not exists vendedores_atacado_tiny text[];
alter table public.b2b_config add column if not exists natureza_sem_ie_tiny_id text;
update public.b2b_config set natureza_tiny_id = '339314093', natureza_sem_ie_tiny_id = '339314035', conta_bancaria_tiny = 'IS - Sicoob',
  vendedores_atacado_tiny = array['Pedro Henrique Campos Rodrigues','Franklin Luiz Campos Bortolini','Claudio Henrique da Silva Amoroso'] where id = 1;
-- Lojista pessoa física (Yuri, 03/12): CPF vira cliente quando o vendedor é do atacado (vendedores_atacado_tiny) e o pedido tem 5 peças ou mais.
--   crm_tiny_ingest: a linha "if length(doc) <> 14 ..." ganhou "and not (length(doc) = 11 and vendedor da nota em vendedores_atacado_tiny)".
--   b2b_conta_nova: aceita CPF (11 números).
-- Pedido do Tiny sem NF (Yuri, 03/12): crm_tiny_pedidos.cliente_dados (jsonb) e função crm_tiny_pedidos_clientes(), chamada pelo tiny-consulta v1.5
--   a cada hora: cria loja + pós-venda (CNPJ, ou CPF com vendedor do atacado; 5 peças ou mais; não cancelado). 1ª rodada: Flavio Alberto Lozano Ltda (T-0039).
-- pedido_json devolve razao_social (PDF do pedido).
