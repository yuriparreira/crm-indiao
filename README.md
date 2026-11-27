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
