# CRM Indião Store (v4)

Front-end estático (GitHub Pages, `crm.indiaostore.com.br`) sobre o Supabase (projeto `CRM IS`, região sa-east-1).

- **Tela:** é o painel do Apps Script (`crm.html`, "INDIÃO | CRM ATACADO") portado sem mudar o visual nem as regras: abas Hoje, Funil, Prospectar, Clientes (pós-venda) e Painel; playbook e roteiros de mensagem; meta de 15 toques por dia; alertas iguais aos da planilha. Cópia do código antigo em `../codigo-crm-antigo-2026-11-16`.
- **Dados:** as chamadas `google.script.run` (CRM.gs) viraram funções do banco: `crm_boot`, `crm_update_lead`, `crm_update_prosp`, `crm_update_pv`, `crm_add_lead`, `crm_add_prosp`, `crm_history`. SQL em `sql/crm_v3_painel.sql`.
- **Novo na v3:** login por link no e-mail; aba Visitas (gestor e vendas: lojas por rota, roteiro e prestação de contas); "Nova loja para prospectar" (botão na aba Prospectar e o "+" quando ela está aberta); bloco "Visita presencial e rota" em todas as fichas; acessos e exportações no Painel.
- `index.html`, `style.css`, `app.js`: sem build. Biblioteca `@supabase/supabase-js` via CDN.
- Só entra quem está na tabela `perfis` (gestor, vendas, sdr). A chave do Supabase no código é a **publicável**; os dados são protegidos por login, RLS e pelas funções, que conferem o papel.
- Leads do site: Edge Function `lead-b2b` (`https://lnihrsdpogrtoqodbmtu.supabase.co/functions/v1/lead-b2b`).

## v4.0 (27/11/2026)
- **Hoje = fila do dia** com limite (12 vendas, 15 SDR), botão "Começar" (abre uma loja depois da outra) e "Meu mês" (metas em `METAS` no app.js até a tabela `crm_metas` da v4.1).
- **Registro em 1 toque:** ao tocar WhatsApp, Instagram ou Ligar num cartão, o CRM pergunta "Como foi?" quando o vendedor volta. Usa as mesmas funções `crm_update_*`.
- **Próxima ação obrigatória** para lead aberto e cliente ativo. **Reorganizar atrasados** espalha os atrasados fora da fila pelos próximos dias úteis.
- **Menu por papel**, **busca única**, **Placar**, **Mais**, funil em lista no celular, negócio parado colorido.
- **Teste local sem login:** `python -m http.server 8766` nesta pasta → `teste.html?papel=gestor|vendas|sdr&me=Ian`. O mock (`_teste/mock-supabase.js`, fora do git) tem dados fictícios na carga real de 27/11.
## v4.1 (27/11/2026, SQL aplicado com o aprovo do Yuri)
- `sql/crm_v4_1_timeline_metas_followup.sql` (+ ajuste `crm_v4_1b`: valor da NF como número):
  - `crm_timeline(p_id)`: conversas, NFs do Tiny com peças, "Quero/Repor" do portal e visitas, com a mesma regra de acesso do `crm_history`.
  - Tabela `crm_metas` (RLS: todos leem, só o gestor grava), editada no Painel, em "Metas do mês".
  - Gatilho `pos_venda_fu`: o pós-venda nunca fica sem follow-up. Cliente novo do Tiny: "Confirmar recebimento" em 7 dias úteis. Recompra: reposição em 45 dias.
- Tela: "Linha do tempo" nas três fichas (lead, prospecção e cliente). O "Meu mês" e o Placar leem as metas da tabela; as metas do app.js ficam só como reserva.

## v5.0 (03/12/2026) · Pedido no CRM (substitui o Mercos)
Plano aprovado: `../Plano Pedido no CRM v2 - substituir Mercos.md`. Guia de UX: `../pedido-no-crm/Guia-UX-App-Pedido-v1.md`.
- **Aba Pedidos** (gestor, vendas e representante): Loja → Produtos → Revisar → Enviar. No celular, fica no menu de baixo no lugar do Funil (o Funil vai para Mais).
  - Loja: busca por nome, cidade ou CNPJ; recentes; carteira. A ficha mostra a regra (1º pedido à vista, desconto até 5%), a última NF e o botão "Repetir último".
  - Produtos: matriz tamanho × cor com "Grade sugerida", estoque disponível em cada tamanho (saldo − reservado do Tiny) e trava no estoque.
  - Revisar: pagamento (só as condições liberadas), entrega FOB ou Entrega Indião, desconto com o teto, observações.
  - Enviar: a política é conferida no banco (`pedido_salvar`). Dentro da política = aprovado sozinho; fora = "aguardando liberação" com os motivos, e o gestor libera.
  - PDF do pedido (html2pdf, cdnjs) com fotos e o resumo da política; "Mandar PDF no WhatsApp" pelo compartilhar do celular.
  - Sem internet: o app abre pelo service worker (`sw.js`), com cópias no celular (CRM, lojas, catálogo e estoque). O pedido feito sem sinal entra numa fila e é enviado quando a internet volta com o app aberto.
  - Gestor: Tabela de preços B2B (com histórico) e "Condições desta loja" (prazo no 1º pedido, condições, limite, desconto máximo, pedido mínimo, validade e motivo).
- **Banco** (`sql/crm_v5_0_pedidos.sql`): `b2b_precos` (+ histórico), `b2b_estoque`, `b2b_config` (teto 5%, meta 4%, sem pedido mínimo, validade 7 dias, `envio_tiny_ativo`), `crm_condicoes_cliente`, `pedidos`, `pedido_itens`; funções `pedido_salvar`, `pedido_json`, `pedidos_lista`, `b2b_loja`, `pedido_liberar`, `pedido_cancelar`.
- **Edge Functions** (código em `../integracao-tiny/`): `tiny-estoque` (só leitura no Tiny: mapa das variações e estoque; rotina `tiny-estoque-rodizio`) e `pedido-tiny` (cria o pedido no Tiny com vendedor e OC "CRM-nº"; **desligado** até o aprovo do Yuri; com `simular` só monta o pedido).
- Teste local: `teste.html?papel=vendas&me=Pedro#pedidos` (o mock tem pedidos fictícios).

## v5.1 (03/12/2026) · login por código e app no iPhone
- **Login por código de 6 dígitos** (`verifyOtp`, tipo `email`), além do link. Resolve o iPhone: o app instalado na tela de início tem armazenamento separado do Safari, e o link do e-mail abria no Safari.
  - **Depende do modelo de e-mail do Supabase** (Authentication › Emails › Magic Link) trazer o código `{{ .Token }}`. Sem isso, o e-mail só tem o link.
- `manifest.json` volta a `standalone`, com ícone (`icone-180.png`, `icone-512.png`) e metas do iPhone: "Compartilhar › Adicionar à Tela de Início" instala como app.
- Pedido de teste real enviado ao Tiny em 03/12 (autorizado pelo Yuri): CRM nº 1 → Tiny nº 1354, cliente de teste CRM-TESTE-01, OC "CRM-1", em aberto.

## v5.2 (03/12/2026) · preço ao vivo do Tiny, natureza, prefixo FV e marcador (Yuri)
- **Preço de atacado ao vivo** da lista "Tabela Atacado - FOB" do Tiny (`b2b_config.fonte_preco = 'tiny'`), por variação, lido de hora em hora (`tiny-estoque` ação `precos`, rotina `tiny-precos-atacado`). A tabela do CRM fica de reserva. Voltar para a tabela do CRM: `update b2b_config set fonte_preco = 'crm'`.
- **Pedido no Tiny** (`pedido-tiny` v1.2): OC com o prefixo do força de vendas (`FV-0001`, `pedidos.codigo`), natureza da operação `339314035` (a mesma dos pedidos do Mercos), lista de preço do Tiny e marcador "Força de Vendas". O vendedor é sempre quem tirou o pedido (`perfis.nome_tiny`).
- App: número do pedido como `FV-0001` na lista, no PDF e no WhatsApp; tela "Preços de atacado" só mostra (o preço muda no Tiny).

## v5.3 (03/12/2026) · ajustes pedidos pelo Yuri no primeiro uso
- **Pagamento pelas formas de recebimento do Tiny** (lidas todo dia, `tiny-formas-pagamento`) + **prazo** (só no Boleto: 15, 15/30, 15/30/45, 15/30/45/60, 30/60, 30/60/90). Vale-troca e Consignado ficam escondidos (`b2b_config.formas_ocultas`). No Tiny: `forma_pagamento`, `meio_pagamento` e parcelas.
- **Gestor escolhe o vendedor** do pedido (só quem tem vendedor no Tiny). Pedido sem vendedor do Tiny não é enviado.
- **Envio ao Tiny na hora** em que o pedido é aprovado; a rotina de 10 min é só a reserva. Trava contra envio duplicado (`pedidos.enviando_em`).
- Pedido aprovado e ainda fora do Tiny pode ser editado e cancelado.
- **PDF** gerado com html2canvas + jsPDF (o html2pdf deslocava o conteúdo em telas largas).
- **Aba Visitas fora do menu** (não usada). A atualização automática não redesenha mais a aba Pedidos.

## v5.4 (03/12/2026) · menu lateral no computador
- No computador (a partir de 960 px), o menu vira uma faixa lateral com ícone e nome, como no Mercos. No celular, o menu de baixo continua igual.

## v5.6 (03/12/2026) · títulos em aberto do Tiny
- Card de Clientes mostra "Devendo R$ X · vencido há N dias" (vermelho) ou "Títulos a vencer". Ficha da loja no pedido mostra os títulos; com título vencido, prazo só com liberação do gestor.
- Dados: crm_titulos, lido do contas a receber do Tiny a cada 2 h (seg–sáb).

## v5.7 (03/12/2026) · Minhas vendas no Tiny e etiqueta Devedor
- Aba Pedidos: "Pedidos do app" | "Minhas vendas no Tiny" (vendido no mês, em aberto, filtros, detalhe com itens, pagamento, parcelas, nota e rastreio). O vendedor só vê os pedidos dele; o gestor vê todos e filtra por vendedor. Leitura a cada hora.
- Etiqueta "Devedor" (título vencido) ou "Título em aberto" no card de Clientes, na escolha da loja do pedido e nas vendas; filtro "Devedores" em Clientes.

## v5.8 (03/12/2026) · Tabela de preços em PDF (Yuri)
- Botão "Tabela de preços em PDF (para o lojista)" na aba Pedidos e "Exportar tabela em PDF" em Preços de atacado. Gera no celular, no layout da tabela de 23/09/2026 (capa de couro, Condições Comerciais, Vestuário, Bonés e Fivela), com os preços ao vivo da lista "TABELA ATACADO - FOB" do Tiny e a data do dia ("vigente em").
- Entram os produtos com "Vende" no portal, com preço e estoque disponível. Fotos do portal. Se quem exporta é vendedor, a capa traz "Seu vendedor: nome".
- Textos das condições em `TAB_COND` (pedidos.js), alinhados à política v2 e às regras de 02/12 (grade sugerida, sem mínimo, FOB, 7 dias). Imagens da marca em `img/tabela/` (tiradas do .pptx original).
- Por enquanto só o gestor exporta (`TAB_VENDEDORES = false`), até o Yuri aprovar o texto das condições.

## v5.9 (03/12/2026) · faixa lateral do computador e "+" do celular (Yuri)
- Computador: a faixa lateral ganhou os botões "+ Novo pedido" (principal) e "+ Novo lead" no topo, o rótulo "Menu" sobre as abas e, embaixo, quem está logado (nome e papel), "Ver a carteira de" (gestor), Atualizar e Sair. O topo ficou só com a marca e a busca ("Buscar loja, lead ou cliente").
- Celular: o "+" do meio abre um pedido novo (quem tira pedido: gestor, vendas, representante). "Novo lead" foi para o menu Mais. Para o SDR o "+" continua "Nova loja".

## v5.10 (03/12/2026) · tabela de preços liberada para a equipe (Yuri)
- Texto das Condições Comerciais da tabela aprovado pelo Yuri. Vendedores e representantes agora também exportam a "Tabela de preços em PDF" na aba Pedidos (`TAB_VENDEDORES = true`); a capa sai com "Seu vendedor: nome".

## v5.11 (03/12/2026) · loja nova no app, portal para clientes e contato completo no Tiny (Yuri)
- App de pedido: "+ Cadastrar loja nova" na escolha da loja. O vendedor digita o CNPJ, o app confere os dígitos, busca na Receita (BrasilAPI: razão social, fantasia, endereço, CEP, situação), o vendedor completa IE, WhatsApp e e-mail e salva. A loja entra no CRM (`b2b_conta_nova`, sem duplicar CNPJ) e no Tiny na hora (`pedido-tiny` ação `contato`, com o cadastro completo). CNPJ que não está ATIVO na Receita aparece em vermelho.
- Portal: os 29 clientes com e-mail ganharam acesso (sem convite). Daqui em diante, todo cliente (pós-venda) com e-mail ganha acesso automático, e o cliente que ganhar e-mail depois também.
- Tiny: contato novo vai com razão social, fantasia, IE, endereço, número, bairro, CEP, e-mail, telefone e vendedor (pedido-tiny v1.4).
- SQL: `sql/crm_v5_11_clientes_portal.sql`.

## v5.12 (03/12/2026) · PDF no iPhone, botões de voltar e loja nova na aba Pedidos (Yuri)
- PDF (tabela e pedido) no iPhone: as fotos viram arquivo local antes de desenhar (o Safari bloqueava o PDF quando a foto já tinha aparecido no app), escala menor no iPhone e, quando o PDF fica pronto, abre o aviso "PDF pronto" com "Compartilhar" e "Abrir o PDF" (o iPhone só deixa compartilhar logo depois de um toque). Trava contra dois toques seguidos.
- "‹ Voltar" no topo de cada tela do app de pedido (Pedidos, Lojas, Loja, Produtos, Vendas…) e "‹ Mais" nas telas abertas pelo menu Mais no celular.
- "+ Cadastrar loja nova" também na lista da aba Pedidos. Confere se já existe: pelo CNPJ (no app e no banco) e por nome parecido ("Já existe?" com as lojas parecidas para abrir).

## v5.13 (03/12/2026) · PDF no iPhone sem travar, natureza pela IE, parcelas, pessoa física e pedido sem NF (Yuri)
- Tabela em PDF: o app prepara a tabela do dia em segundo plano ao abrir a aba Pedidos no celular (guarda no aparelho); o botão abre o Compartilhar do iPhone na hora. Se ainda não estiver pronta, aparece uma tela de espera que cobre o app, com barra de progresso, e depois "PDF pronto" com Compartilhar. As páginas são montadas numa caixa de 1 px (não aparecem mais por trás do app). PDF do pedido com a mesma tela de espera.
- Tiny (pedido-tiny v1.6): natureza pela IE do cliente no Tiny (com IE 339314093; sem IE/ISENTO/CPF 339314035); conta "IS - Sicoob" no pedido e nas parcelas; parcela sempre (à vista = 0 dia).
- PDF do pedido mostra a razão social e CPF/CNPJ.
- Loja nova aceita CPF (lojista pessoa física, sem consulta à Receita).
- Pedido do Tiny sem NF cria a loja e o pós-venda (tiny-consulta v1.5 + crm_tiny_pedidos_clientes). SQL: `sql/crm_v5_13_natureza_pf_sem_nf.sql`.

## v5.14 (03/12/2026) · devoluções (Yuri)
- Devolução total anula a venda; parcial abate o valor (NFs de devolução do Tiny + marcador "Devolvido" no pedido). Vendido, pós-venda, recompra, 1º pedido, conversão das visitas e linha do tempo usam o valor líquido. Loja sem venda válida fica Encerrado, com 0 pedidos, e sai do portal.
- "Minhas vendas no Tiny": pedido com o marcador "Devolvido" ganha a etiqueta e sai do vendido do mês e do em aberto.
- SQL e como desfazer: `sql/crm_v5_14_devolucoes.sql`.
