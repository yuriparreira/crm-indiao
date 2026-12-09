// CRM v5.0 · Pedido no CRM (substitui o Mercos) · 03/12/2026 · Comercial
// Plano: 7.CRM/Plano Pedido no CRM v2 - substituir Mercos.md · UX: 7.CRM/pedido-no-crm/Guia-UX-App-Pedido-v1.md
// Fluxo: Loja → Produtos (matriz tamanho × cor com grade sugerida) → Revisar → Enviar. A política é conferida no banco (pedido_salvar).
var CTX = null;   // { sb, D(), toast(msg, erro), esc }
var P = { tela: 'lista', filtro: 'abertos' };
var ORDEM_TAM = ['PP', 'P', 'M', 'G', 'GG', 'G1', 'G2', 'G3', 'XG', 'Único'];
var GRADE_PADRAO = { P: 1, M: 2, G: 2, GG: 1, G1: 1 };
var PORTAL = 'https://lojistas.indiaostore.com.br/';
var ST = { rascunho: 'Rascunho', orcamento: 'Orçamento', pendente: 'Aguardando internet', aguardando_liberacao: 'Aguardando liberação', aprovado: 'Aprovado', no_tiny: 'No Tiny', faturado: 'Faturado', cancelado: 'Cancelado', erro: 'Precisa de atenção' };
var ICO_AT = {
  loja: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l1.5-5h15L21 9"/><path d="M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z"/><path d="M5 13v8h14v-8"/><path d="M10 21v-4h4v4"/></svg>',
  pdf: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M12 12v6"/><path d="M9 15l3 3 3-3"/></svg>',
  livro: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/><path d="M9 7h7"/><path d="M9 11h5"/></svg>',
  preco: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/></svg>'
};
// v5.19: "sem internet" = celular sem rede ou o CRM aberto com a cópia guardada (login vencido sem sinal)
function online() { return navigator.onLine && !(CTX && CTX.offline && CTX.offline()); }
function erroRede(e) { return /Load failed|Failed to fetch|NetworkError|network|Sem conexão|timeout/i.test(String((e && e.message) || e || '')); }
var LS_CAT = 'pd_cat_v1', LS_RASC = 'pd_rascunho_v1', LS_REC = 'pd_recentes_v1';

function esc(s) { return CTX.esc(s); }
function D() { return CTX.D(); }
function brl(v) { return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
function br(iso) { if (!iso) return ''; var p = String(iso).slice(0, 10).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
function hora(iso) { if (!iso) return ''; var d = new Date(iso); return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); }
function lsGet(k, def) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sem espaço ou modo privado */ } }
function q(r) { if (r.error) throw new Error(r.error.message); return r.data; }
// v5.21: loja nova sem internet fica no celular (fila própria) e entra no CRM/Tiny antes dos pedidos dela
var LS_LOJAS_FILA = 'pd_lojas_fila_v1';
function uuid4() { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (ch) { var r = Math.random() * 16 | 0; return (ch === 'x' ? r : (r & 3 | 8)).toString(16); }); }
function contaLocal(x) { return { id: x.id, nome: x.nome, cidade: x.cidade || '', uf: x.uf || '', cnpj: x.cnpj || '', whatsapp: x.whatsapp || '', segmento: null, cliente: null, pendente: true }; }
async function carregarVendedores() {   // v5.21: guardada no celular para o gestor tirar pedido sem internet
  if (online()) { try { P.vendedores = q(await CTX.sb.rpc('pedido_vendedores')) || []; lsSet('pd_vendedores_v1', P.vendedores); return; } catch (x) { /* usa a cópia */ } }
  P.vendedores = lsGet('pd_vendedores_v1', []) || [];
}
function lojaPendente(id) { return lsGet(LS_LOJAS_FILA, []).some(function (x) { return x.id === id; }); }
function uid() { return 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function root() { return document.getElementById('pedRoot'); }
function papel() { return D().papel; }
function cod(p) { return p.codigo || ('Nº ' + p.numero); }
// preço de atacado: lista do Tiny "Tabela Atacado - FOB" (b2b_config.fonte_preco = 'tiny') ou tabela do CRM, uma de reserva da outra
function precoSku(sku) {
  var l = linhaSku(sku); if (!l) return null;
  var crm = P.cat.precos[l.sku_base] ? Number(P.cat.precos[l.sku_base].preco) : null, tiny = l.preco != null ? Number(l.preco) : null;
  return P.cat.cfg.fonte_preco === 'crm' ? (crm != null ? crm : tiny) : (tiny != null ? tiny : crm);
}
function precoBase(base) {
  var vs = (P.cat.est[base] || []).map(function (x) { return precoSku(x.sku); }).filter(function (v) { return v != null; });
  if (!vs.length) return null;
  var mi = Math.min.apply(null, vs), ma = Math.max.apply(null, vs);
  return { preco: ma, min: mi, txt: mi === ma ? brl(ma) : brl(mi) + ' a ' + brl(ma) };
}
function gestor() { return papel() === 'gestor'; }
// v5.42: representante externo (Yuri, 09/12/2026): só a carteira dele; pedido fora da política sai e vai para a liberação do gestor
function rep() { return papel() === 'representante'; }
// v5.22: supervisor (perfis.supervisor, hoje o Pedro) vê as vendas de todos, como o gestor; o banco é quem garante
function veTodas() { return gestor() || !!P.sup; }
// v5.23: gestor e supervisor escolhem em nome de quem sai o pedido (supervisor: ele ou um representante; o banco confere)
function escolheVend() { return gestor() || (!!P.sup && (P.vendedores || []).length > 1); }
function podeMexer(p) { return gestor() || p.vendedor === D().me || (!!P.sup && (P.vendedores || []).some(function (v) { return v.nome === p.vendedor; })); }

/* ---------- dados ---------- */
async function carregarCatalogo(forcar) {
  var c = lsGet(LS_CAT, null);
  if (c && !forcar && P.cat) return P.cat;
  if (!online() && c) { P.cat = c; return c; }
  var sb = CTX.sb;
  try { return await baixarCatalogo(sb); } catch (e) { if (c) { P.cat = c; return c; } throw e; }
}
async function baixarCatalogo(sb) {
  var r = await Promise.all([
    sb.from('portal_produtos').select('sku_base,nome,categoria,colecao,cores,tamanhos,grade,foto,ordem').eq('vender', true).eq('ativo', true).order('ordem'),
    sb.from('b2b_precos').select('sku_base,preco,vigente_desde'),
    sb.from('b2b_estoque').select('sku,sku_base,cor,tamanho,nome,disponivel,atualizado_em,preco').eq('ativo', true),
    sb.from('b2b_config').select('*').eq('id', 1).maybeSingle()
  ]);
  var prods = q(r[0]) || [], precos = {}, est = {};
  (q(r[1]) || []).forEach(function (x) { precos[x.sku_base] = x; });
  (q(r[2]) || []).forEach(function (x) { (est[x.sku_base] = est[x.sku_base] || []).push(x); });
  var fotos = prods.filter(function (p) { return p.foto && p.foto.indexOf('img/') !== 0; }).map(function (p) { return p.foto; });
  var urls = {};
  // v5.34: usa a versão pequena da capa (mini/<caminho>.jpg) quando existir; senão, a original
  var mini = function (f) { return 'mini/' + f.replace(/\.[^./]+$/, '') + '.jpg'; };
  if (fotos.length) {
    try { var s = await sb.storage.from('portal').createSignedUrls(fotos.concat(fotos.map(mini)), 3600 * 24 * 6); (s.data || []).forEach(function (x) { if (x.signedUrl && x.path) urls[x.path] = x.signedUrl; }); } catch (e) { /* sem foto */ }
  }
  prods.forEach(function (p) { p.img = !p.foto ? '' : p.foto.indexOf('img/') === 0 ? PORTAL + p.foto : (urls[mini(p.foto)] || urls[p.foto] || ''); });
  // v5.31: descrição do produto = a do Tiny (cadastro do SKU); a do portal fica para a tabela de preços em PDF
  prods.forEach(function (p) { var e = (est[p.sku_base] || []).filter(function (x) { return x.nome; })[0]; p.nome_portal = p.nome; if (e) p.nome = e.nome; });
  var maisNovo = null;
  Object.keys(est).forEach(function (k) { est[k].forEach(function (x) { if (x.atualizado_em && (!maisNovo || x.atualizado_em > maisNovo)) maisNovo = x.atualizado_em; }); });
  P.cat = { prods: prods, precos: precos, est: est, cfg: q(r[3]) || {}, em: new Date().toISOString(), estoqueEm: maisNovo };
  lsSet(LS_CAT, P.cat);
  guardarFotos(prods);
  return P.cat;
}
// v5.25: com internet, baixa as fotos de todos os produtos para o celular (o service worker guarda) e assim elas aparecem sem internet
var FOTOS_EM = 0;
function guardarFotos(prods) {
  if (!online() || !('serviceWorker' in navigator) || Date.now() - FOTOS_EM < 30 * 60000) return;
  FOTOS_EM = Date.now();
  var urls = prods.map(function (p) { return p.img; }).filter(Boolean), i = 0;
  var proxima = function () { if (i >= urls.length || !online()) return; var u = urls[i++]; fetch(u, { mode: 'cors', credentials: 'omit' }).catch(function () {}).then(function () { setTimeout(proxima, 150); }); };
  setTimeout(proxima, 1500);
}
async function carregarContas() {
  if (P.contas) return P.contas;
  var sb = CTX.sb;
  if (!online()) { P.contas = lsGet('pd_contas_v1', null); if (P.contas) return P.contas; throw new Error('Sem internet e sem a lista de lojas neste celular. Abra Pedidos uma vez com internet.'); }
  var r = await Promise.all([
    sb.from('contas').select('id,nome,cidade,uf,cnpj,whatsapp,segmento').order('nome').limit(3000),
    sb.from('pos_venda').select('conta_id,ultimo_pedido,vendedor'),
    sb.rpc('crm_titulos_resumo')
  ]);
  P.tit = (r[2] && !r[2].error && r[2].data) || {};
  var cli = {};
  (q(r[1]) || []).forEach(function (p) { if (p.conta_id) cli[p.conta_id] = p; });
  P.contas = (q(r[0]) || []).map(function (c) { c.cliente = cli[c.id] || null; return c; });
  var ids = {}; P.contas.forEach(function (c) { ids[c.id] = 1; });
  lsGet(LS_LOJAS_FILA, []).forEach(function (x) { if (!ids[x.id]) P.contas.push(contaLocal(x)); });   // v5.21: lojas cadastradas sem internet
  lsSet('pd_contas_v1', P.contas);
  return P.contas;
}
async function carregarLista() { P.lista = q(await CTX.sb.rpc('pedidos_lista', { p_limite: 200 })) || []; guardarOrcamentos(); }
// v5.32: detalhe dos pedidos abertos neste celular (pd_det_v1); os orçamentos em aberto são baixados com a lista, para virar pedido sem internet
var LS_DET = 'pd_det_v1';
function guardarDet(p) { if (!p || !p.id) return; var m = lsGet(LS_DET, {}); m[p.id] = p; var ks = Object.keys(m); if (ks.length > 60) delete m[ks[0]]; lsSet(LS_DET, m); }
async function guardarOrcamentos() {
  try {
    var m = lsGet(LS_DET, {}), alvo = (P.lista || []).filter(function (p) { return p.status === 'orcamento' && (!m[p.id] || m[p.id].total !== p.total || m[p.id].status !== p.status); }).slice(0, 15);
    for (var i = 0; i < alvo.length; i++) guardarDet(q(await CTX.sb.rpc('pedido_json', { p_id: alvo[i].id })));
  } catch (e) { /* tenta na próxima lista */ }
}

/* ---------- carrinho ---------- */
function novoCarrinho(loja) {
  P.ped = { origem_local: uid(), conta_id: loja.conta.id, itens: {}, forma: '', prazo: '', vendedor: '', entrega: 'FOB', valor_frete: 0, desconto_pct: 0, obs: '', obs_interna: '' };
  salvarLocal();
}
function salvarLocal() { if (P.ped) lsSet(LS_RASC, { ped: P.ped, loja: P.loja }); else localStorage.removeItem(LS_RASC); }
function estoqueDe(sku) {
  var c = P.cat, base = sku.split('-')[0];
  var l = (c.est[base] || []).filter(function (x) { return x.sku === sku; })[0];
  if (!l) { for (var k in c.est) { l = c.est[k].filter(function (x) { return x.sku === sku; })[0]; if (l) break; } }
  return l;
}
function linhaSku(sku) { for (var k in P.cat.est) { var l = P.cat.est[k].filter(function (x) { return x.sku === sku; })[0]; if (l) return l; } return null; }
function totais() {
  var pecas = 0, sub = 0, porBase = {};
  Object.keys(P.ped.itens).forEach(function (sku) {
    var n = P.ped.itens[sku]; if (!n) return;
    var l = linhaSku(sku); if (!l) return;
    var v = precoSku(sku) || 0;
    pecas += n; sub += n * v; porBase[l.sku_base] = (porBase[l.sku_base] || 0) + n;
  });
  var desc = Math.round(sub * (Number(P.ped.desconto_pct) || 0)) / 100;
  var frete = P.ped.entrega === 'Entrega Indião' ? Number(P.ped.valor_frete) || 0 : 0;
  return { pecas: pecas, sub: sub, desc: desc, frete: frete, total: sub - desc + frete, porBase: porBase };
}
function ordTam(a, b) { var i = ORDEM_TAM.indexOf(a), j = ORDEM_TAM.indexOf(b); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j); }
function gradeDe(prod) {
  var g = {}, m, re = /(\d+)\s*(PP|GG|G1|G2|G3|P|M|G)(?![A-Z0-9])/g, s = String(prod.grade || '');
  while ((m = re.exec(s))) { if (!(m[2] in g)) g[m[2]] = +m[1]; }
  return Object.keys(g).length ? g : GRADE_PADRAO;
}
function coresDe(base) {
  var por = {};
  (P.cat.est[base] || []).forEach(function (x) { var c = x.cor || 'Única'; (por[c] = por[c] || []).push(x); });
  Object.keys(por).forEach(function (c) { por[c].sort(function (a, b) { return ordTam(a.tamanho, b.tamanho); }); });
  return por;
}

/* ---------- moldura ---------- */
function passos(n) {
  var t = ['Loja', 'Produtos', 'Revisar', 'Enviar'];
  return '<div class="pd-steps">' + t.map(function (x, i) { return '<span class="' + (i + 1 === n ? 'on' : i + 1 < n ? 'ok' : '') + '">' + (i + 1) + '. ' + x + '</span>'; }).join('') + '</div>';
}
function faixaRede() {
  if (online()) return '';
  return '<div class="pd-net">Sem internet. Você pode montar o pedido; ele fica salvo neste celular e é enviado quando a internet voltar.</div>';
}
// v5.12: botão "‹ Voltar" no topo de cada tela (no iPhone instalado não há o voltar do navegador)
function voltarDe(t) {
  var V = { vendas: ['voltarLista', 'Pedidos'], venda: ['vendas', 'Vendas'], loja: ['voltarLista', 'Pedidos'], lojaNova: P.novaDe === 'lista' ? ['voltarLista', 'Pedidos'] : ['voltarLoja', 'Lojas'],
    ficha: ['trocarLoja', 'Lojas'], produtos: ['voltarFicha', 'Loja'], revisar: ['voltarProdutos', 'Produtos'], fim: ['voltarLista', 'Pedidos'], ver: ['voltarLista', 'Pedidos'],
    precos: ['voltarLista', 'Pedidos'], condicoes: ['voltarFicha', 'Loja'] };
  var v = V[t]; return v ? '<button class="pd-back" data-pd="' + v[0] + '" aria-label="Voltar para ' + v[1] + '"><span aria-hidden="true">‹</span> ' + v[1] + '</button>' : '';
}
function pintar(h) { var r = root(); if (!r) return; var nova = P._ultima !== P.tela; P._ultima = P.tela; r.innerHTML = '<div class="pd">' + voltarDe(P.tela) + faixaRede() + h + '</div>'; if (nova) window.scrollTo(0, 0); }
function rodape(h, cls) { return '<div class="pd-foot"><div class="in' + (cls ? ' ' + cls : '') + '">' + h + '</div></div>'; }

/* ---------- 0. lista ---------- */
async function telaLista() {
  P.tela = 'lista';
  pintar('<h2>Pedidos</h2><p class="sub">Carregando…</p>');
  if (online()) { try { await carregarLista(); lsSet('pd_lista_v1', P.lista); } catch (e) { P.lista = P.lista || lsGet('pd_lista_v1', []); CTX.toast(e.message, true); } }
  else P.lista = P.lista || lsGet('pd_lista_v1', []);
  var r = lsGet(LS_RASC, null);
  var fil = P.filtro, lst = (P.lista || []).filter(function (p) {
    if (fil === 'abertos') return ['rascunho', 'orcamento', 'aguardando_liberacao', 'aprovado', 'erro'].indexOf(p.status) >= 0;
    if (fil === 'liberar') return p.status === 'aguardando_liberacao';
    return true;
  });
  var nLib = (P.lista || []).filter(function (p) { return p.status === 'aguardando_liberacao'; }).length;
  var h = '<h2>Pedidos</h2>' + abasPedidos('app');
  var fila = lsGet('pd_fila_v1', []);
  if (fila.length) {
    h += '<div class="pd-lbl">No celular · ' + (fila.some(function (x) { return x._erro; }) ? 'aguardando internet ou correção' : 'aguardando internet') + ' (' + fila.length + ')</div>';
    h += fila.map(function (x) { var L = x._local || {}; var nome = L.loja || ((P.contas || lsGet('pd_contas_v1', []) || []).filter(function (c) { return c.id === x.conta_id; })[0] || {}).nome || 'Loja';
      return '<button class="pd-card" data-pdq="' + esc(x.origem_local) + '"><div class="l1"><b>' + (x.acao === 'orcamento' ? 'Orçamento' : x.acao === 'rascunho' ? 'Rascunho' : 'Pedido') + ' · ' + esc(nome) + '</b>' + (x._erro ? '<span class="pd-st erro">Recusado</span>' : '<span class="pd-st pendente">Aguardando internet</span>') + '</div>' +
        '<div class="l2">' + (L.pecas ? L.pecas + ' peças · <b>' + brl(L.total) + '</b>' : '') + (L.pagamento && L.pagamento !== '—' ? ' · ' + esc(L.pagamento) : '') + (L.criado_em ? ' · ' + br(L.criado_em) : '') + '</div>' + (x._erro ? '<div class="l2" style="color:var(--late)">' + esc(x._erro) + '</div>' : '') + '</button>'; }).join('');
  }
  if (r && r.ped && r.loja) h += '<div class="pd-warn">Você tem um pedido não enviado para <b>' + esc(r.loja.conta.nome) + '</b>. <button class="pd-btn sec" data-pd="continuar" style="margin-top:8px;width:100%">Continuar esse pedido</button></div>';
  h += '<div class="pd-chips">' +
    [['abertos', 'Em aberto'], ['liberar', 'Aguardando liberação' + (nLib ? ' (' + nLib + ')' : '')], ['todos', 'Todos']].map(function (f) { return '<button class="pd-chip' + (fil === f[0] ? ' on' : '') + '" data-pdf="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>';
  if (!lst.length) h += '<div class="pd-empty">Nenhum pedido aqui ainda.<br>Toque em <b>Novo pedido</b> para começar.</div>';
  h += lst.map(function (p) {
    return '<button class="pd-card" data-pdo="' + p.id + '"><div class="l1"><b>' + esc(cod(p)) + ' · ' + esc(p.loja) + '</b><span class="pd-st ' + p.status + '">' + (ST[p.status] || p.status) + '</span></div>' +
      '<div class="l2">' + esc([p.cidade, p.uf].filter(Boolean).join(' · ')) + ' · ' + p.pecas + ' peças · <b>' + brl(p.total) + '</b> · ' + esc(p.vendedor) + ' · ' + br(p.criado_em) + '</div></button>';
  }).join('');
  // v5.10: texto das condições aprovado pelo Yuri (03/12); todos que tiram pedido exportam a tabela
  // v5.18: atalhos em cartões com ícone (grade de 3 no computador, lista no celular)
  var at = [['lojaNovaLista', 'loja', 'Cadastrar loja nova', 'Com ou sem internet · Receita opcional']];
  if (gestor() || TAB_VENDEDORES) at.push(['tabelaPdf', 'pdf', 'Tabela de preços', 'PDF para mandar ao lojista']);
  at.push(['catalogos', 'livro', 'Catálogos', 'Os mesmos do portal, para o WhatsApp']);
  if (gestor()) at.push(['precos', 'preco', 'Preços de atacado', 'Lista do Tiny, ao vivo']);
  h += '<div class="pd-lbl" style="margin-top:22px">Atalhos</div><div class="pd-atalhos">' + at.map(function (a) {
    return '<button class="pd-at" data-pd="' + a[0] + '"><span class="ic">' + ICO_AT[a[1]] + '</span><span class="tx"><b>' + a[2] + '</b><small>' + a[3] + '</small></span><span class="ch">›</span></button>';
  }).join('') + '</div>';
  h += rodape('<div class="tt"><b>Novo pedido</b><small>Loja → produtos → revisar → enviar</small></div><button class="pd-btn" data-pd="novo">+ Novo pedido</button>');
  pintar(h);
  tabelaDeFundo();
}

/* ---------- Minhas vendas: pedidos do Tiny em que a pessoa é o vendedor (v5.7) ---------- */
var ST_TINY_ABERTO = ['Em aberto', 'Aprovado', 'Preparando envio', 'Pronto para envio', 'Dados incompletos'];
var ST_TINY_FAT = ['Faturado', 'Enviado', 'Entregue'];
function abasPedidos(on) {
  return '<div class="pd-chips"><button class="pd-chip' + (on === 'app' ? ' on' : '') + '" data-pd="voltarLista">Pedidos do app</button><button class="pd-chip' + (on === 'vendas' ? ' on' : '') + '" data-pd="vendas">' + (gestor() ? 'Vendas no Tiny' : 'Minhas vendas no Tiny') + '</button></div>';
}
function cancTiny(st) { return st === 'Cancelado' || st === 'Excluído'; }   // v5.27: excluído no Tiny conta como cancelado
function corTiny(st) { return cancTiny(st) ? 'cancelado' : ST_TINY_FAT.indexOf(st) >= 0 ? 'no_tiny' : ST_TINY_ABERTO.indexOf(st) >= 0 ? 'aguardando_liberacao' : 'rascunho'; }
async function telaVendas() {
  P.tela = 'vendas';
  pintar('<h2>Pedidos</h2>' + abasPedidos('vendas') + '<p class="sub">Carregando do Tiny…</p>');
  if (online()) {
    try {
      var r = await Promise.all([CTX.sb.from('crm_tiny_pedidos').select('*').order('data', { ascending: false }).order('numero', { ascending: false }).limit(400), CTX.sb.rpc('crm_titulos_resumo')]);
      P.vendas = q(r[0]) || []; P.tit = (r[1] && r[1].data) || P.tit || {}; lsSet('pd_vendas_v1', P.vendas);
    } catch (e) { P.vendas = P.vendas || lsGet('pd_vendas_v1', []); CTX.toast(e.message, true); }
  } else P.vendas = P.vendas || lsGet('pd_vendas_v1', []);
  pintarVendas();
}
// v5.14: pedido com o marcador "Devolvido" no Tiny é venda anulada: sai do vendido e do em aberto e ganha a etiqueta
function devolvido(v) { return /devolvid/i.test(JSON.stringify(v.marcadores || '')); }
function pintarVendas() {
  var todos = P.vendas || [], vends = [];
  todos.forEach(function (v) { if (vends.indexOf(v.vendedor_tiny) < 0) vends.push(v.vendedor_tiny); });
  var lst = todos.filter(function (v) { return !P.fVend || v.vendedor_tiny === P.fVend; });
  var mes = new Date().toISOString().slice(0, 7), doMes = lst.filter(function (v) { return String(v.data || '').slice(0, 7) === mes && !cancTiny(v.situacao) && !devolvido(v); });
  var soma = function (a) { return a.reduce(function (s, v) { return s + Number(v.valor || 0); }, 0); };
  var abertos = lst.filter(function (v) { return ST_TINY_ABERTO.indexOf(v.situacao) >= 0 && !devolvido(v); });
  var f = P.fSit || 'todos';
  var vis = lst.filter(function (v) { return f === 'todos' ? true : f === 'aberto' ? ST_TINY_ABERTO.indexOf(v.situacao) >= 0 : f === 'fat' ? ST_TINY_FAT.indexOf(v.situacao) >= 0 : cancTiny(v.situacao); });
  var em = todos.reduce(function (m, v) { return v.atualizado_em > m ? v.atualizado_em : m; }, '');
  var h = '<h2>Pedidos</h2>' + abasPedidos('vendas') +
    '<p class="sub">Pedidos de venda do Tiny ' + (veTodas() ? 'de toda a equipe' + (P.sup && !gestor() ? ' (você é supervisor)' : '') : 'em que você é o vendedor') + ' · últimos 120 dias' + (em ? ' · atualizado ' + hora(em) : '') + '</p>';
  if (veTodas() && vends.length > 1) h += '<div class="pd-chips"><button class="pd-chip' + (!P.fVend ? ' on' : '') + '" data-pdfv="">Todos</button>' + vends.map(function (v) { return '<button class="pd-chip' + (P.fVend === v ? ' on' : '') + '" data-pdfv="' + esc(v) + '">' + esc(String(v).split(' ')[0]) + '</button>'; }).join('') + '</div>';
  h += '<div class="pd-tot"><div class="row"><span>Vendido no mês</span><b>' + brl(soma(doMes)) + ' · ' + doMes.length + ' pedido(s)</b></div><div class="row"><span>Em aberto no Tiny</span><b>' + brl(soma(abertos)) + ' · ' + abertos.length + '</b></div></div>';
  h += '<div class="pd-chips">' + [['todos', 'Todos'], ['aberto', 'Em aberto'], ['fat', 'Faturados'], ['canc', 'Cancelados']].map(function (x) { return '<button class="pd-chip' + (f === x[0] ? ' on' : '') + '" data-pdfs="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
  if (!vis.length) h += '<div class="pd-empty">Nenhum pedido aqui.</div>';
  h += vis.slice(0, 150).map(function (v) {
    return '<button class="pd-card" data-pdtv="' + v.id_tiny + '"><div class="l1"><b>Nº ' + esc(v.numero) + ' · ' + esc(v.cliente || '') + '</b><span>' + tagTit(P.tit && P.tit[v.conta_id]) + (devolvido(v) ? '<span class="pd-st cancelado" style="text-decoration:none;background:#9B1C1C;color:#fff">Devolvido</span> ' : '') + '<span class="pd-st ' + corTiny(v.situacao) + '">' + esc(v.situacao || '') + '</span></span></div>' +
      '<div class="l2">' + br(v.data) + ' · <b>' + brl(v.valor) + '</b>' + (v.oc ? ' · OC ' + esc(v.oc) : '') + (v.forma_pagamento ? ' · ' + esc(v.forma_pagamento) : '') + (veTodas() ? ' · ' + esc(String(v.vendedor_tiny || '').split(' ')[0]) : '') + (v.rastreio ? ' · rastreio ' + esc(v.rastreio) : '') + '</div></button>';
  }).join('');
  P.tela = 'vendas'; pintar(h);
}
function verVenda(id) {
  var v = (P.vendas || []).filter(function (x) { return String(x.id_tiny) === String(id); })[0]; if (!v) return;
  var it = v.itens || [], pc = v.parcelas || [];
  var h = '<h2>Pedido Tiny Nº ' + esc(v.numero) + '</h2><p class="sub">' + esc(v.cliente || '') + ' ' + tagTit(P.tit && P.tit[v.conta_id]) + ' · <span class="pd-st ' + corTiny(v.situacao) + '">' + esc(v.situacao || '') + '</span></p>' +
    '<div class="pd-info"><div class="row"><span>Data</span><b>' + br(v.data) + '</b></div><div class="row"><span>Vendedor</span><b>' + esc(v.vendedor_tiny || '') + '</b></div>' +
    (v.oc ? '<div class="row"><span>Ordem de compra</span><b>' + esc(v.oc) + '</b></div>' : '') +
    '<div class="row"><span>Pagamento</span><b>' + esc([v.forma_pagamento, v.condicao].filter(Boolean).join(' · ') || '—') + '</b></div>' +
    '<div class="row"><span>Nota fiscal</span><b>' + (v.id_nota ? 'emitida' : 'ainda não') + '</b></div>' +
    (v.rastreio ? '<div class="row"><span>Rastreio</span><b>' + (v.url_rastreio ? '<a href="' + esc(v.url_rastreio) + '" target="_blank" rel="noopener">' + esc(v.rastreio) + '</a>' : esc(v.rastreio)) + '</b></div>' : '') +
    ((v.marcadores || []).length ? '<div class="row"><span>Marcadores</span><b>' + v.marcadores.map(esc).join(', ') + '</b></div>' : '') + '</div>';
  if (it.length) h += '<div class="pd-lbl">Itens</div>' + it.map(function (i) { return '<div class="pd-rev"><div class="t"><b>' + esc(i.codigo || '') + '</b><b>' + brl(i.qtd * i.preco) + '</b></div><div class="q">' + esc(i.descricao || '') + ' · ' + i.qtd + ' × ' + brl(i.preco) + '</div></div>'; }).join('');
  else h += '<p class="pd-mini">Itens ainda não lidos do Tiny (a rotina busca o detalhe a cada hora).</p>';
  if (pc.length) h += '<div class="pd-lbl">Parcelas</div><div class="pd-info">' + pc.map(function (x) { return '<div class="row"><span>' + esc(x.data || '') + (x.dias ? ' (' + esc(x.dias) + ' dias)' : '') + '</span><b>' + brl(x.valor) + '</b></div>'; }).join('') + '</div>';
  h += '<div class="pd-tot"><div class="row big"><span>TOTAL</span><span>' + brl(v.valor) + '</span></div></div><button class="pd-btn sec full" data-pd="vendas">Voltar</button>';
  P.tela = 'venda'; pintar(h);
}

/* ---------- 1. loja ---------- */
async function telaLoja() {
  P.tela = 'loja';
  pintar(passos(1) + '<h2>Para qual loja?</h2><p class="sub">Carregando lojas…</p>');
  try { await carregarContas(); } catch (e) { CTX.toast(e.message, true); return; }
  pintar(passos(1) + '<h2>Para qual loja?</h2><input class="pd-search" id="pdBusca" placeholder="Nome da loja, cidade ou CNPJ" autocomplete="off" value="' + esc(P.busca || '') + '">' +
    '<button class="pd-btn sec full" data-pd="lojaNova" style="margin:0 0 12px">+ Cadastrar loja nova</button><div id="pdLojas"></div>' +
    '<button class="pd-btn sec full" data-pd="voltarLista">Voltar</button>');
  listaLojas();
  var b = document.getElementById('pdBusca'); b.addEventListener('input', function () { P.busca = b.value; listaLojas(); });
}
function listaLojas() {
  var t = String(P.busca || '').trim().toLowerCase(), dg = t.replace(/\D/g, '');
  var rec = lsGet(LS_REC, []);
  var cards = function (arr) { return arr.map(function (c) {
    return '<button class="pd-card" data-pdl="' + c.id + '"><div class="l1"><b>' + esc(c.nome) + '</b><span>' + tagTit(P.tit && P.tit[c.id]) + (c.cliente ? '<span class="pd-tag g">Cliente</span>' : '') + (c.pendente || lojaPendente(c.id) ? '<span class="pd-tag" style="background:#F3E7D3;color:#7A5418">No celular</span>' : '') + '</span></div><div class="l2">' +
      esc([c.cidade, c.uf].filter(Boolean).join(' · ')) + (c.cliente && c.cliente.ultimo_pedido ? ' · último pedido ' + br(c.cliente.ultimo_pedido) : '') + '</div></button>'; }).join(''); };
  var h = '';
  if (!t) {
    var r = rec.map(function (id) { return P.contas.filter(function (c) { return c.id === id; })[0]; }).filter(Boolean);
    if (r.length) h += '<div class="pd-lbl">Recentes</div>' + cards(r);
    var cli = P.contas.filter(function (c) { return c.cliente; }).sort(function (a, b) { return String(b.cliente.ultimo_pedido || '').localeCompare(String(a.cliente.ultimo_pedido || '')); });
    h += '<div class="pd-lbl">Minha carteira (' + cli.length + ')</div>' + cards(cli);
  } else {
    var res = P.contas.filter(function (c) {
      return String(c.nome || '').toLowerCase().indexOf(t) >= 0 || String(c.cidade || '').toLowerCase().indexOf(t) >= 0 || (dg.length >= 4 && String(c.cnpj || '').replace(/\D/g, '').indexOf(dg) >= 0);
    }).slice(0, 40);
    h += res.length ? cards(res) : '<div class="pd-empty">Nenhuma loja com esse nome ou CNPJ.<br>Confira a grafia ou toque em <b>Cadastrar loja nova</b>.</div>';
  }
  document.getElementById('pdLojas').innerHTML = h;
}
async function escolherLoja(id) {
  pintar(passos(1) + '<p class="sub">Abrindo a loja…</p>');
  var guard = lsGet('pd_lojas_v1', {});
  try {
    if (online() && !lojaPendente(id)) { P.loja = q(await CTX.sb.rpc('b2b_loja', { p_conta: id })); guard[id] = P.loja; var ks = Object.keys(guard); if (ks.length > 40) delete guard[ks[0]]; lsSet('pd_lojas_v1', guard); }
    else {
      var c = (P.contas || []).filter(function (x) { return x.id === id; })[0];
      P.loja = guard[id] || { conta: c, novo: !(c && c.cliente), condicoes: null, pos_venda: c && c.cliente ? { n_pedidos: null, ultimo_pedido: c.cliente.ultimo_pedido } : null, ultima_nf: null, ultimo_pedido: null };
    }
    await carregarCatalogo(online());
    if ((gestor() || P.sup) && !(P.vendedores && P.vendedores.length)) await carregarVendedores();
  } catch (e) { CTX.toast(e.message, true); return telaLoja(); }
  var rec = lsGet(LS_REC, []).filter(function (x) { return x !== id; }); rec.unshift(id); lsSet(LS_REC, rec.slice(0, 6));
  telaFicha();
}
/* ---------- 1b. loja nova: CNPJ na Receita (BrasilAPI) → CRM → Tiny (v5.11, aprovo do Yuri 03/12) ---------- */
var NOVA_CAMPOS = [['nome', 'Nome da loja (fantasia)', ''], ['razao_social', 'Razão social', ''], ['ie', 'Inscrição estadual', 'Número ou ISENTO'], ['cep', 'CEP', ''], ['endereco', 'Endereço', 'Rua, avenida…'],
  ['numero', 'Número', ''], ['complemento', 'Complemento', ''], ['bairro', 'Bairro', ''], ['cidade', 'Cidade', ''], ['uf', 'UF', 'SP'], ['whatsapp', 'WhatsApp da loja', '(DDD) 9…'], ['email', 'E-mail da loja', 'Dá acesso ao portal'], ['telefone', 'Telefone', '']];
function telaLojaNova(reset) {
  if (reset || !P.nova) { var dg0 = String(P.busca || '').replace(/\D/g, ''); P.nova = { cnpj: dg0.length === 14 || dg0.length === 11 ? dg0 : '', dados: {}, receita: null, msg: '' }; if (!/^\d+$/.test(String(P.busca || '').replace(/[\s.\/-]/g, '')) && P.busca) P.nova.dados.nome = P.busca; }
  P.tela = 'lojaNova';
  var N = P.nova, d = N.dados, r = N.receita, on = online(), dg = String(N.cnpj || '').replace(/\D/g, ''), pf = dg.length === 11;
  var h = passos(1) + '<h2>Loja nova</h2><p class="sub">Preencha os dados da loja. ' + (on ? 'Se quiser, toque em <b>Consultar na Receita</b> para preencher sozinho (opcional).' : 'A loja fica salva neste celular e entra no CRM e no Tiny quando a rede voltar. Você já pode montar o pedido dela.') + '</p>';
  h += '<div class="pd-lbl">CNPJ ou CPF *</div><input class="pd-in" id="nvCnpj" inputmode="numeric" placeholder="Só números" value="' + esc(N.cnpj) + '" style="max-width:none;width:100%">' +
    (on ? '<button class="pd-btn sec full" data-pd="buscarCnpj" style="margin-top:8px;min-height:44px;padding:10px 14px;font-size:15px">Consultar na Receita <span style="font-weight:500;color:var(--muted)">(opcional)</span></button>' : '') +
    '<p class="pd-mini" style="margin:6px 0 0">' + (on ? 'Confere a situação do CNPJ e preenche nome e endereço. CPF não tem consulta.' : 'Sem internet não dá para consultar a Receita. Confira o CNPJ depois, em Clientes.') + '</p>';
  if (N.msg) h += '<div class="pd-warn">' + N.msg + '</div>';
  if (N.parecidas && N.parecidas.length) h += '<div class="pd-warn"><b>Já existe?</b> Lojas com nome parecido no CRM. Se for a mesma, abra a que já existe:</div>' +
    N.parecidas.map(function (c) { return '<button class="pd-card" data-pdl="' + c.id + '"><div class="l1"><b>' + esc(c.nome) + '</b>' + (c.cliente ? '<span class="pd-tag g">Cliente</span>' : '') + '</div><div class="l2">' + esc([c.cidade, c.uf].filter(Boolean).join(' · ')) + (c.cnpj ? ' · CNPJ ' + esc(c.cnpj) : ' · sem CNPJ no cadastro') + '</div></button>'; }).join('');
  if (r) {
    h += '<div class="pd-info" style="margin-top:12px"><div class="row"><span>Situação na Receita</span><b style="color:' + (/ATIVA/i.test(r.situacao) ? 'var(--wa)' : 'var(--late)') + '">' + esc(r.situacao || '—') + '</b></div>' +
      (r.atividade ? '<div class="row"><span>Atividade</span><span style="text-align:right">' + esc(r.atividade) + '</span></div>' : '') +
      (r.abertura ? '<div class="row"><span>Aberta em</span><span>' + br(r.abertura) + '</span></div>' : '') + '</div>';
  }
  if (pf) h += '<div class="pd-net">Pessoa física entra como cliente com vendedor do atacado e 5 peças ou mais. Na nota sai como consumidor final se não tiver IE.</div>';
  h += NOVA_CAMPOS.map(function (f) {
    return '<div class="pd-lbl">' + f[1] + (f[0] === 'nome' ? ' *' : '') + '</div><input class="pd-in" data-nv="' + f[0] + '" value="' + esc(d[f[0]] || '') + '" placeholder="' + esc(f[2]) + '"' + (f[0] === 'email' ? ' type="email" inputmode="email"' : f[0] === 'cep' || f[0] === 'whatsapp' || f[0] === 'telefone' ? ' inputmode="tel"' : '') + '>' +
      (f[0] === 'email' && r && r.email ? '<p class="pd-mini" style="margin:4px 0 0">Na Receita: ' + esc(r.email) + ' (às vezes é o e-mail do contador; confirme com a loja)</p>' : '');
  }).join('');
  h += '<button class="pd-btn full" data-pd="salvarLojaNova">' + (on ? 'Salvar loja e continuar o pedido' : 'Salvar no celular e continuar o pedido') + '</button>';
  h += '<button class="pd-btn sec full" data-pd="voltarLoja">Voltar</button>';
  pintar(h);
  var ic = document.getElementById('nvCnpj'); ic.addEventListener('input', function () { N.cnpj = ic.value; });
  if (!N.cnpj) ic.focus();
}
function lerNova() { document.querySelectorAll('[data-nv]').forEach(function (i) { P.nova.dados[i.dataset.nv] = i.value.trim(); }); }
function validoCpf(c) {
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  var dv = function (n) { var s = 0; for (var i = 0; i < n; i++) s += +c[i] * (n + 1 - i); var r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === +c[9] && dv(10) === +c[10];
}
function validoCnpj(c) {
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  var calc = function (n) { var s = 0, p = n - 7; for (var i = 0; i < n; i++) { s += +c[i] * p--; if (p < 2) p = 9; } var r = s % 11; return r < 2 ? 0 : 11 - r; };
  return calc(12) === +c[12] && calc(13) === +c[13];
}
async function buscarCnpj() {
  var N = P.nova, c = String(document.getElementById('nvCnpj').value || '').replace(/\D/g, ''); N.cnpj = c; N.msg = '';
  var pf = c.length === 11;
  if (pf ? !validoCpf(c) : !validoCnpj(c)) { N.msg = pf ? 'CPF inválido. Confira os 11 números.' : 'CNPJ inválido. Confira os 14 números (ou 11, se for CPF).'; return telaLojaNova(); }
  if (!P.contas) { try { await carregarContas(); } catch (x) { /* o banco confere o CNPJ de novo ao salvar */ } }
  var ja = (P.contas || []).filter(function (x) { return String(x.cnpj || '').replace(/\D/g, '') === c; })[0];
  if (ja) { N.msg = 'Essa loja já está no CRM: <b>' + esc(ja.nome) + '</b>. <button class="pd-btn sec full" data-pdl="' + ja.id + '" style="margin-top:8px">Abrir ' + esc(ja.nome) + '</button>'; return telaLojaNova(); }
  if (pf) { N.msg = 'CPF não tem consulta na Receita: preencha os dados à mão.'; N.parecidas = []; return telaLojaNova(); }
  if (!online()) { N.msg = 'Sem internet: preencha à mão. A consulta é opcional.'; return telaLojaNova(); }
  CTX.toast('Buscando na Receita…');
  try {
    var res = await fetch('https://brasilapi.com.br/api/cnpj/v1/' + c);
    if (res.status === 404) { N.msg = 'CNPJ não encontrado na Receita. Confira o número.'; return telaLojaNova(); }
    if (!res.ok) throw new Error('A Receita não respondeu agora (' + res.status + '). Tente de novo em instantes ou preencha à mão.');
    var j = await res.json(), tel = String(j.ddd_telefone_1 || '').replace(/\D/g, '');
    var lg = [j.descricao_tipo_de_logradouro, j.logradouro].filter(Boolean).join(' ');
    N.receita = { situacao: j.descricao_situacao_cadastral || '', atividade: j.cnae_fiscal_descricao || '', abertura: j.data_inicio_atividade || '', email: String(j.email || '').toLowerCase() };
    var dv = N.dados || {};   // o que o vendedor já digitou (WhatsApp, e-mail, IE) continua
    N.dados = { nome: titulo(j.nome_fantasia || j.razao_social || '') || dv.nome || '', razao_social: j.razao_social || dv.razao_social || '', ie: dv.ie || '', cep: String(j.cep || '').replace(/\D/g, '') || dv.cep || '', endereco: titulo(lg) || dv.endereco || '', numero: j.numero || dv.numero || '',
      complemento: titulo(j.complemento || '') || dv.complemento || '', bairro: titulo(j.bairro || '') || dv.bairro || '', cidade: titulo(j.municipio || '') || dv.cidade || '', uf: j.uf || dv.uf || '', whatsapp: dv.whatsapp || '', email: dv.email || '', telefone: dv.telefone || tel };
    // lojas com nome parecido já no CRM (pode ser a mesma loja com outro CNPJ ou sem CNPJ no cadastro)
    var alvo = [nrmNome(j.nome_fantasia), nrmNome(j.razao_social)].filter(function (x) { return x.length >= 4; });
    N.parecidas = (P.contas || []).filter(function (x) { var n = nrmNome(x.nome); return n.length >= 4 && alvo.some(function (a) { return n.indexOf(a) >= 0 || a.indexOf(n) >= 0; }); }).slice(0, 5);
    if (!/ATIVA/i.test(N.receita.situacao)) N.msg = 'Atenção: o CNPJ está <b>' + esc(N.receita.situacao || 'sem situação') + '</b> na Receita. Fale com o gestor antes de vender.';
  } catch (e) {
    N.msg = erroRede(e) ? 'A Receita não respondeu (sem internet ou sinal fraco). Pode preencher à mão: a consulta é opcional.' : esc(e.message || 'Não consegui consultar a Receita.') + ' Pode preencher à mão.';
  }
  telaLojaNova();
}
function nrmNome(t) { return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\b(ltda|me|eireli|epp|s\/?a)\b/g, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }
function titulo(t) { return String(t || '').toLowerCase().replace(/(^|\s|\/|-)(\S)/g, function (m, a, b) { return a + b.toUpperCase(); }).replace(/\b(De|Da|Do|Das|Dos|E)\b/g, function (m) { return m.toLowerCase(); }); }
async function salvarLojaNova() {
  lerNova();
  var N = P.nova, d = N.dados, c = String(document.getElementById('nvCnpj') ? document.getElementById('nvCnpj').value : N.cnpj || '').replace(/\D/g, ''); N.cnpj = c;
  var pf = c.length === 11;
  if (pf ? !validoCpf(c) : !validoCnpj(c)) { CTX.toast(c ? (pf ? 'CPF inválido: confira os 11 números' : 'CNPJ inválido: confira os 14 números (ou 11, se for CPF)') : 'Informe o CNPJ ou o CPF da loja', true); return; }
  if (!d.nome) { CTX.toast('Informe o nome da loja', true); return; }
  if (d.email && !/^[^@\s;,]+@[^@\s;,]+\.[^@\s;,]+$/.test(d.email)) { CTX.toast('E-mail inválido', true); return; }
  if (!P.contas) { try { await carregarContas(); } catch (x) { /* o banco confere o CNPJ de novo ao salvar */ } }
  var ja = (P.contas || []).filter(function (x) { return String(x.cnpj || '').replace(/\D/g, '') === c; })[0];
  if (ja) { N.msg = 'Essa loja já está no CRM: <b>' + esc(ja.nome) + '</b>. <button class="pd-btn sec full" data-pdl="' + ja.id + '" style="margin-top:8px">Abrir ' + esc(ja.nome) + '</button>'; return telaLojaNova(); }
  var consultada = !!(N.receita && N.receita.situacao);
  var corpo = Object.assign({ cnpj: c, receita: consultada ? 'sim' : 'nao' }, d);
  if (!online()) return lojaNoCelular(corpo);
  try {
    CTX.toast('Salvando a loja…');
    var r = q(await CTX.sb.rpc('b2b_conta_nova', { p: corpo }));
    var aviso = (r.ja_existia ? 'A loja já existia no CRM; completei o cadastro.' : 'Loja cadastrada no CRM ✓') + await contatoTiny(r.id);
    CTX.toast(aviso);
    var nova = { id: r.id, nome: r.nome, cidade: r.cidade, uf: r.uf, cnpj: r.cnpj, whatsapp: r.whatsapp, segmento: r.segmento, cliente: null };
    P.contas = (P.contas || []).filter(function (x) { return x.id !== r.id; }).concat([nova]); lsSet('pd_contas_v1', P.contas);
    P.nova = null;
    escolherLoja(r.id);
  } catch (e) { if (erroRede(e)) return lojaNoCelular(corpo); CTX.toast(e.message, true); }
}
async function contatoTiny(id) {
  try {
    var t = await CTX.sb.functions.invoke('pedido-tiny', { body: { acao: 'contato', conta_id: id } }), tr = t && t.data;
    if (tr && tr.ok) return tr.simular ? ' (Tiny: envio desligado, cadastra no 1º pedido)' : tr.ja_no_tiny ? ' Já estava no Tiny ✓' : ' Cadastrada no Tiny ✓';
    return ' Tiny: vai no 1º pedido' + (tr && tr.erro ? ' (' + tr.erro + ')' : '');
  } catch (x) { return ' Tiny: vai no 1º pedido.'; }
}
function lojaNoCelular(corpo) {
  corpo.id = uuid4();
  var fila = lsGet(LS_LOJAS_FILA, []); fila.push(corpo); lsSet(LS_LOJAS_FILA, fila);
  P.contas = (P.contas || lsGet('pd_contas_v1', []) || []).concat([contaLocal(corpo)]); lsSet('pd_contas_v1', P.contas);
  window.dispatchEvent(new Event('crm-fila'));
  CTX.toast('Loja salva no celular. Ela entra no CRM e no Tiny quando a internet voltar.');
  P.nova = null;
  escolherLoja(corpo.id);
}
function tagTit(t) {
  if (!t || !(Number(t.aberto) > 0)) return '';
  return Number(t.vencido) > 0 ? '<span class="pd-tag" style="background:#9B1C1C;color:#fff">Devedor</span>' : '<span class="pd-tag" style="background:#FBEEDB;color:#8A5200">Título em aberto</span>';
}
function titLoja(t) {
  if (!t || !(Number(t.aberto) > 0)) return 'nenhum';
  if (Number(t.vencido) > 0) return '<span style="color:var(--late)">Devendo ' + brl(t.vencido) + ' (vencido há ' + t.atraso + ' dias)</span>';
  return brl(t.aberto) + ' a vencer' + (t.proximo ? ' · próximo ' + br(t.proximo) : '');
}
function regraTxt() {
  var L = P.loja, c = L.condicoes || {}, cfg = P.cat.cfg;
  var t = [];
  if (L.titulos && Number(L.titulos.vencido) > 0) t.push('<span class="pd-tag t">Título vencido: prazo só com liberação</span>');
  if (c.bloqueado) t.push('<span class="pd-tag t">Só à vista</span>');
  else if (L.novo && !c.prazo_1o_pedido) t.push('<span class="pd-tag t">1º pedido: à vista</span>');
  else if (c.condicoes && c.condicoes.length) t.push('<span class="pd-tag g">Liberado: ' + esc(c.condicoes.join(', ')) + '</span>');
  t.push('<span class="pd-tag">Desconto até ' + (c.desconto_max != null ? c.desconto_max : cfg.teto_desconto) + '%</span>');
  if (c.limite_credito != null) t.push('<span class="pd-tag">Limite ' + brl(c.limite_credito) + '</span>');
  var min = c.pedido_minimo != null ? c.pedido_minimo : cfg.pedido_minimo;
  if (min != null) t.push('<span class="pd-tag">Mínimo ' + brl(min) + '</span>');
  return t.join('');
}
function telaFicha() {
  P.tela = 'ficha';
  var L = P.loja, c = L.conta, pv = L.pos_venda, nf = L.ultima_nf, up = L.ultimo_pedido;
  var h = passos(1) + '<h2>' + esc(c.nome) + ' ' + tagTit(L.titulos) + '</h2><p class="sub">' + esc([c.cidade, c.uf].filter(Boolean).join(' · ')) + (c.segmento ? ' · ' + esc(c.segmento) : '') + '</p>' +
    '<div>' + regraTxt() + '</div><div class="pd-info">' +
    '<div class="row"><span>Situação</span><b>' + (L.novo ? 'Loja nova (1º pedido)' : 'Cliente · ' + ((pv && pv.n_pedidos) || 1) + ' pedido(s)') + '</b></div>' +
    (nf ? '<div class="row"><span>Última nota</span><b>NF ' + esc(nf.nf) + ' · ' + br(nf.data) + ' · ' + brl(nf.valor) + '</b></div>' : '') +
    (up ? '<div class="row"><span>Último pedido no app</span><b>' + esc(cod(up)) + ' · ' + up.pecas + ' pç · ' + brl(up.total) + '</b></div>' : '') +
    '<div class="row"><span>Títulos em aberto</span><b>' + titLoja(L.titulos) + '</b></div>' +
    (L.condicoes && L.condicoes.motivo ? '<div class="row"><span>Condição especial</span><b>' + esc(L.condicoes.motivo) + '</b></div>' : '') +
    '</div>';
  if (gestor() && online() && !lojaPendente(P.loja.conta.id)) h += '<button class="pd-btn sec full" data-pd="condicoes">Condições desta loja (gestor)</button>';
  h += '<button class="pd-btn sec full" data-pd="trocarLoja">Trocar de loja</button>';
  h += rodape((up ? '<button class="pd-btn sec" data-pd="repetir">↻ Repetir último</button>' : '<div class="tt"><b>Tudo certo?</b><small>Agora escolha os produtos</small></div>') + '<button class="pd-btn" data-pd="comecar">Começar pedido ›</button>', up ? 'duo' : '');
  pintar(h);
}

/* ---------- 2. produtos ---------- */
function telaProdutos() {
  P.tela = 'produtos';
  var cat = P.cat, t = totais(), grupos = {};
  cat.prods.forEach(function (p) { (grupos[p.categoria || 'Outros'] = grupos[p.categoria || 'Outros'] || []).push(p); });
  var h = passos(2) + '<h2>Produtos</h2><p class="sub">' + esc(P.loja.conta.nome) + ' · estoque de ' + (cat.estoqueEm ? hora(cat.estoqueEm) : '—') + '</p>';
  h += '<div class="pd-busca"><input class="pd-in" id="pdBusca" type="search" enterkeyhint="search" autocomplete="off" placeholder="Buscar produto, SKU ou cor" value="' + esc(P.busca || '') + '"></div><p class="pd-mini" id="pdBuscaNada" hidden>Nenhum produto encontrado.</p>';
  Object.keys(grupos).forEach(function (g) {
    h += '<div class="pd-grp"><div class="pd-lbl">' + esc(g) + '</div><div class="pd-prods">' + grupos[g].map(function (p) {
      var pr = precoBase(p.sku_base), n = t.porBase[p.sku_base] || 0, temEst = (cat.est[p.sku_base] || []).some(function (x) { return x.disponivel > 0; });
      var chave = nBusca([p.nome, p.nome_portal, p.sku_base, p.categoria].concat((cat.est[p.sku_base] || []).map(function (x) { return x.sku + ' ' + (x.cor || ''); })).join(' '));
      return '<button class="pd-prod' + (n ? ' tem' : '') + (!pr || !temEst ? ' sem' : '') + '" data-pdp="' + esc(p.sku_base) + '" data-busca="' + esc(chave) + '">' +
        (p.img ? '<img loading="lazy" src="' + esc(p.img) + '" alt="">' : '<div class="ph"></div>') + (n ? '<span class="qt">' + n + '</span>' : '') +
        '<div class="tx"><b>' + esc(p.nome) + '</b><small>' + esc(p.sku_base) + ' · ' + (pr ? pr.txt : 'sem preço') + (temEst ? '' : ' · sem estoque') + '</small></div></button>';
    }).join('') + '</div></div>';
  });
  h += '<button class="pd-btn sec full" data-pd="voltarFicha">Voltar para a loja</button>';
  h += rodape('<div class="tt"><b>' + t.pecas + ' peças · ' + brl(t.sub) + '</b><small>' + Object.keys(t.porBase).length + ' modelo(s)</small></div><button class="pd-btn" data-pd="revisar"' + (t.pecas ? '' : ' disabled') + '>Revisar ›</button>');
  pintar(h);
  var bx = document.getElementById('pdBusca');
  if (bx) { bx.addEventListener('input', function () { P.busca = bx.value; filtrarProds(); }); filtrarProds(); }
}
// v5.31: busca na etapa Produtos (nome do Tiny, nome do portal, SKU, SKU da variação e cor), sem acento
function nBusca(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
function filtrarProds() {
  var termos = nBusca(P.busca).split(/\s+/).filter(Boolean), algum = false;
  document.querySelectorAll('.pd-grp').forEach(function (g) {
    var vis = 0;
    g.querySelectorAll('.pd-prod').forEach(function (b) { var ok = termos.every(function (t) { return b.dataset.busca.indexOf(t) >= 0; }); b.hidden = !ok; if (ok) vis++; });
    g.hidden = !vis; if (vis) algum = true;
  });
  var nd = document.getElementById('pdBuscaNada'); if (nd) nd.hidden = algum;
}
function abrirMatriz(base) {
  var prod = P.cat.prods.filter(function (p) { return p.sku_base === base; })[0];
  var pr = precoBase(base);
  if (!pr) { CTX.toast('Este produto ainda não tem preço de atacado. Cadastre na lista "Tabela Atacado - FOB" do Tiny.', true); return; }
  if (!(P.cat.est[base] || []).length) { CTX.toast('Ainda não li as variações deste produto no Tiny.', true); return; }
  P.matriz = base;
  var ov = document.createElement('div'); ov.className = 'pd-ov'; ov.id = 'pdOv';
  ov.innerHTML = '<div class="pd-sh" id="pdSh"></div>';
  document.body.appendChild(ov); document.body.style.overflow = 'hidden';
  ov.addEventListener('click', function (e) { if (e.target === ov) fecharMatriz(); });
  pintarMatriz(prod, pr);
}
function pintarMatriz(prod, pr) {
  prod = prod || P.cat.prods.filter(function (p) { return p.sku_base === P.matriz; })[0]; pr = pr || precoBase(P.matriz);
  var cores = coresDe(P.matriz), t = totais(), unico = Object.keys(cores).every(function (c) { return cores[c].length === 1 && cores[c][0].tamanho === 'Único'; });
  var h = '<div class="hd">' + (prod.img ? '<img src="' + esc(prod.img) + '" alt="">' : '') + '<div><b>' + esc(prod.nome) + '</b><small>' + esc(prod.sku_base) + ' · ' + pr.txt + ' a peça · ' + (t.porBase[prod.sku_base] || 0) + ' no pedido</small></div><button class="x" data-pd="fecharMatriz" aria-label="Fechar">×</button></div>';
  Object.keys(cores).sort().forEach(function (cor) {
    var linhas = cores[cor], soma = linhas.reduce(function (s, x) { return s + (P.ped.itens[x.sku] || 0); }, 0);
    h += '<div class="pd-cor"><div class="ct"><b>' + esc(cor) + (soma ? ' · ' + soma + ' pç' : '') + '</b>' +
      (unico ? '' : '<button class="pd-grade" data-pdg="' + esc(cor) + '">Grade sugerida</button>') + '</div><div class="pd-tams">' +
      linhas.map(function (x) {
        var n = P.ped.itens[x.sku] || 0, disp = Math.max(0, Math.floor(x.disponivel || 0));
        return '<div class="pd-tam' + (n ? ' on' : '') + (disp === 0 && !n ? ' zero' : '') + (n >= disp && disp > 0 ? ' max' : '') + '"><div class="tn">' + esc(x.tamanho) + '</div>' +
          '<div class="st"><button data-pdm="-" data-sku="' + esc(x.sku) + '" aria-label="Menos">−</button><input inputmode="numeric" data-pdi="' + esc(x.sku) + '" value="' + n + '"><button data-pdm="+" data-sku="' + esc(x.sku) + '" aria-label="Mais"' + (n >= disp ? ' disabled' : '') + '>+</button></div>' +
          '<small>' + (disp ? 'tem ' + disp : 'sem estoque') + '</small></div>';
      }).join('') + '</div></div>';
  });
  h += '<div style="padding:0 16px"><button class="pd-btn full" data-pd="fecharMatriz">Pronto</button></div>';
  document.getElementById('pdSh').innerHTML = h;
}
function fecharMatriz() { var o = document.getElementById('pdOv'); if (o) o.remove(); document.body.style.overflow = ''; P.matriz = null; salvarLocal(); telaProdutos(); }
function setQtd(sku, n) {
  var l = linhaSku(sku); if (!l) return;
  var disp = Math.max(0, Math.floor(l.disponivel || 0));
  n = Math.max(0, Math.min(Math.floor(n) || 0, disp));
  if (n) P.ped.itens[sku] = n; else delete P.ped.itens[sku];
}
function aplicarGrade(cor) {
  var prod = P.cat.prods.filter(function (p) { return p.sku_base === P.matriz; })[0], g = gradeDe(prod), linhas = coresDe(P.matriz)[cor] || [], curto = [];
  linhas.forEach(function (x) {
    var quer = (P.ped.itens[x.sku] || 0) + (g[x.tamanho] || 0);
    if (g[x.tamanho] && quer > Math.floor(x.disponivel || 0)) curto.push(x.tamanho);
    setQtd(x.sku, quer);
  });
  if (curto.length) CTX.toast('Grade incompleta: falta estoque em ' + curto.join(', '));
}

/* ---------- 3. revisar ---------- */
// v5.3: forma = forma de recebimento habilitada no Tiny; prazo só nas formas a prazo (Boleto)
// v5.31: supervisor e gestor sem restrição comercial no pagamento (todas as formas do Tiny, qualquer prazo); desconto, mínimo e estoque seguem
function pagLivre() { return gestor() || !!P.sup; }
function formasApp() { var cfg = P.cat.cfg; return (cfg.formas_tiny || ['Pix', 'Boleto', 'Cartão de crédito', 'Depósito']).filter(function (f) { return pagLivre() || (cfg.formas_ocultas || []).indexOf(f) < 0; }); }
function soAVista() { if (pagLivre()) return false; var L = P.loja, c = L.condicoes || {}; return !!(c.bloqueado || (L.novo && !c.prazo_1o_pedido) || (L.titulos && Number(L.titulos.vencido) > 0)); }
function prazosLoja() { var c = P.loja.condicoes || {}; return (c.condicoes && c.condicoes.length ? c.condicoes : P.cat.cfg.prazos) || []; }
function aPrazo(forma) { return (P.cat.cfg.formas_prazo || ['Boleto']).indexOf(forma) >= 0; }
function textoPag(ped) { return ped.forma ? ped.forma + (ped.prazo ? ' ' + ped.prazo : '') : ''; }
// v5.17: prazo negociado ("Outro"): limite por vendedor (perfis.prazo_livre_max_dias); o banco confere de novo
function normPrazo(s) { return String(s || '').replace(/dias?/ig, '').trim().replace(/[\s,;\-]+/g, '/').replace(/^\/+|\/+$/g, ''); }
function diasPrazo(s) { if (!/^\d{1,3}(\/\d{1,3})*$/.test(s || '')) return null; return s.split('/').map(Number); }
function limitePrazo() { if (pagLivre()) return 'gestor'; var n = (P.ped && P.ped.vendedor) || D().me; var v = (P.vendedores || []).filter(function (x) { return x.nome === n; })[0]; if (v) return v.prazo_livre_max_dias || null; var m = P.lims || {}; return m[n] || null; }
async function carregarLims() { try { var r = q(await CTX.sb.from('perfis').select('nome,prazo_livre_max_dias')); var m = {}; (r || []).forEach(function (x) { m[x.nome] = x.prazo_livre_max_dias; }); P.lims = m; } catch (e) { P.lims = {}; } }
function tetoDesc() { var c = P.loja.condicoes || {}; return c.desconto_max != null ? Number(c.desconto_max) : Number(P.cat.cfg.teto_desconto || 0); }
function telaRevisar() {
  P.tela = 'revisar';
  if (!P.lims) { P.lims = {}; carregarLims().then(function () { if (P.tela === 'revisar') telaRevisar(); }); }
  var t = totais(), ped = P.ped, porBase = {};
  Object.keys(ped.itens).forEach(function (sku) { var l = linhaSku(sku); if (!l) return; var k = l.sku_base + '|' + (l.cor || ''); (porBase[k] = porBase[k] || []).push(l); });
  var h = passos(3) + '<h2>Revisar pedido</h2><p class="sub">' + esc(P.loja.conta.nome) + '</p>';
  if (ped.eraOrcamento) h += '<div class="pd-net"><b>Orçamento.</b> Confira e toque em <b>Enviar pedido</b> quando o lojista confirmar. Preço e estoque são os de hoje.</div>';
  Object.keys(porBase).sort().forEach(function (k) {
    var ls = porBase[k].sort(function (a, b) { return ordTam(a.tamanho, b.tamanho); }), base = ls[0].sku_base;
    var prod = P.cat.prods.filter(function (p) { return p.sku_base === base; })[0] || { nome: base };
    var n = ls.reduce(function (s, x) { return s + ped.itens[x.sku]; }, 0), vt = ls.reduce(function (s, x) { return s + ped.itens[x.sku] * (precoSku(x.sku) || 0); }, 0);
    h += '<div class="pd-rev"><div class="t"><b>' + esc(prod.nome) + (ls[0].cor ? ' · ' + esc(ls[0].cor) : '') + '</b><b>' + brl(vt) + '</b></div>' +
      '<div class="q">' + ls.map(function (x) { return esc(x.tamanho) + ' ×' + ped.itens[x.sku]; }).join(' · ') + ' = ' + n + ' pç a ' + brl(n ? vt / n : 0) + '</div>' +
      '<button data-pdp="' + esc(base) + '">Editar</button></div>';
  });
  var teto = tetoDesc(), formas = formasApp(), sv = soAVista(), trava = sv && !rep();
  if (ped.forma && formas.indexOf(ped.forma) < 0) ped.forma = '';
  if (!aPrazo(ped.forma) || trava) ped.prazo = '';
  if (escolheVend()) {
    var vs = P.vendedores || [];
    if ((!gestor() || !vs.length) && !ped.vendedor) ped.vendedor = D().me;
    h += '<div class="pd-lbl">' + (gestor() ? 'Vendedor do pedido' : 'Pedido em nome de') + '</div><div class="pd-chips">' + vs.map(function (v) { return '<button class="pd-chip' + (ped.vendedor === v.nome ? ' on' : '') + '" data-pdven="' + esc(v.nome) + '">' + esc(v.nome === D().me ? v.nome + ' (você)' : v.nome) + (v.papel === 'representante' ? ' · rep.' : '') + '</button>'; }).join('') + '</div>';
    if (!ped.vendedor) h += '<p class="pd-mini">Escolha quem tirou o pedido: é o vendedor que vai para o Tiny (comissão).</p>';
  }
  h += '<div class="pd-lbl">Forma de pagamento</div><div class="pd-chips">' + formas.map(function (f) { return '<button class="pd-chip' + (ped.forma === f ? ' on' : '') + '" data-pdpag="' + esc(f) + '">' + esc(f) + '</button>'; }).join('') + '</div>';
  if (aPrazo(ped.forma)) {
    var lista = prazosLoja(), livre = ped.prazoLivre || (ped.prazo && lista.indexOf(ped.prazo) < 0);
    h += '<div class="pd-lbl">Prazo</div><div class="pd-chips"><button class="pd-chip' + (!ped.prazo && !livre ? ' on' : '') + '" data-pdpz="">À vista</button>' +
      lista.map(function (z) { return '<button class="pd-chip' + (!livre && ped.prazo === z ? ' on' : '') + '" data-pdpz="' + esc(z) + '"' + (trava ? ' disabled' : '') + '>' + esc(z) + ' dias</button>'; }).join('') +
      '<button class="pd-chip' + (livre ? ' on' : '') + '" data-pdpz="__outro"' + (trava ? ' disabled' : '') + '>Outro</button></div>';
    if (livre && !trava) {
      var lim = limitePrazo();
      h += '<div class="pd-row2"><input class="pd-in" id="pdPrazo" inputmode="numeric" style="flex:1;min-width:0;max-width:none" value="' + esc(ped.prazo || '') + '" placeholder="ex.: 15/30/45/60/75/90"><span>dias</span></div>' +
        '<p class="pd-mini">Dias de cada parcela, separados por barra. ' + (lim === 'gestor' ? (gestor() ? 'Gestor' : 'Supervisor') + ': sem limite.' : lim ? ((ped.vendedor && ped.vendedor !== D().me) ? 'Limite de ' + esc(ped.vendedor) : 'Seu limite') + ': até <b>' + lim + ' dias</b> na última parcela, sem liberação.' : 'Prazo negociado vai para liberação do gestor.') + '</p>';
      var dd = diasPrazo(ped.prazo);
      if (dd && lim !== 'gestor' && (!lim || dd[dd.length - 1] > lim)) h += '<div class="pd-warn">Este prazo vai para liberação do gestor antes de seguir.</div>';
    }
    if (trava) h += '<p class="pd-mini">' + (P.loja.novo ? '1º pedido é à vista. Prazo só com liberação do gestor.' : 'Esta loja está só à vista.') + '</p>';
    else if (sv && ped.prazo) h += '<div class="pd-warn">' + (P.loja.novo ? 'Pela política o 1º pedido é à vista' : 'Pela política esta loja está só à vista') + ': com prazo, o pedido vai para liberação do gestor antes de seguir.</div>';
    else if (sv) h += '<p class="pd-mini">' + (P.loja.novo ? '1º pedido é à vista pela política.' : 'Esta loja está só à vista pela política.') + ' Se escolher prazo, o pedido vai para liberação do gestor.</p>';
  }
  h += '<div class="pd-lbl">Entrega</div><div class="pd-chips">' + ['FOB', 'Entrega Indião'].map(function (e) { return '<button class="pd-chip' + (ped.entrega === e ? ' on' : '') + '" data-pdent="' + e + '">' + (e === 'FOB' ? 'FOB (lojista contrata)' : 'Entrega Indião (perto)') + '</button>'; }).join('') + '</div>';
  if (ped.entrega === 'Entrega Indião') h += '<div class="pd-row2"><span>Valor da entrega (R$)</span><input class="pd-in" id="pdFrete" inputmode="decimal" value="' + (ped.valor_frete || '') + '" placeholder="0 = sem custo"></div>';
  h += '<div class="pd-lbl">Desconto</div><div class="pd-row2"><input class="pd-in" id="pdDesc" inputmode="decimal" value="' + (ped.desconto_pct || '') + '" placeholder="0"><span>% · até <b>' + teto + '%</b> sem liberação</span></div>';
  if (Number(ped.desconto_pct) > teto) h += '<div class="pd-warn">Acima de ' + teto + '% o pedido vai para liberação do gestor antes de seguir.</div>';
  h += '<div class="pd-lbl">Observação para o lojista</div><textarea class="pd-in" id="pdObs" rows="2" placeholder="Ex.: separar a fivela em embalagem individual">' + esc(ped.obs || '') + '</textarea>';
  h += '<div class="pd-lbl">Observação interna</div><textarea class="pd-in" id="pdObsI" rows="2" placeholder="Só a equipe vê">' + esc(ped.obs_interna || '') + '</textarea>';
  var cfg = P.cat.cfg, c = P.loja.condicoes || {}, min = c.pedido_minimo != null ? c.pedido_minimo : cfg.pedido_minimo;
  if (min != null && t.total < min) h += '<div class="pd-warn">Abaixo do pedido mínimo de ' + brl(min) + '.</div>';
  h += '<div class="pd-tot"><div class="row"><span>Peças</span><b>' + t.pecas + '</b></div><div class="row"><span>Subtotal</span><b>' + brl(t.sub) + '</b></div>' +
    (t.desc ? '<div class="row"><span>Desconto (' + ped.desconto_pct + '%)</span><b>− ' + brl(t.desc) + '</b></div>' : '') +
    '<div class="row"><span>Entrega</span><b>' + (ped.entrega === 'FOB' ? 'FOB' : t.frete ? brl(t.frete) : 'sem custo') + '</b></div>' +
    '<div class="row big"><span>TOTAL</span><span>' + brl(t.total) + '</span></div></div>';
  h += '<div class="pd-bar"><button class="pd-btn sec" data-pd="voltarProdutos">‹ Produtos</button><button class="pd-btn sec" data-pd="rascunho">Rascunho</button></div>';
  // v5.33: Orçamento fica na barra fixa, ao lado de Enviar pedido
  h += rodape('<div class="tt"><b>' + brl(t.total) + '</b><small>' + t.pecas + ' peças' + (ped.forma ? ' · ' + esc(textoPag(ped)) : ' · escolha o pagamento') + '</small></div>' +
    '<button class="pd-btn sec" data-pd="orcamento"' + (t.pecas ? '' : ' disabled') + '>Orçamento</button>' +
    '<button class="pd-btn" data-pd="enviar"' + (ped.forma && t.pecas && (!escolheVend() || ped.vendedor || !online()) ? '' : ' disabled') + '>Enviar pedido</button>', 'tres');
  pintar(h);
  ['pdFrete', 'pdDesc', 'pdObs', 'pdObsI', 'pdPrazo'].forEach(function (id) {
    var el = document.getElementById(id); if (!el) return;
    el.addEventListener('change', function () { lerRevisar(); telaRevisar(); });
  });
}
function lerRevisar() {
  var g = function (id) { var el = document.getElementById(id); return el ? el.value : null; };
  var num = function (s) { return Number(String(s || '').replace(/\./g, '').replace(',', '.')) || 0; };
  if (g('pdFrete') !== null) P.ped.valor_frete = num(g('pdFrete'));
  if (g('pdDesc') !== null) P.ped.desconto_pct = Math.max(0, Math.min(99, num(g('pdDesc'))));
  if (g('pdObs') !== null) P.ped.obs = g('pdObs');
  if (g('pdObsI') !== null) P.ped.obs_interna = g('pdObsI');
  if (g('pdPrazo') !== null) P.ped.prazo = normPrazo(g('pdPrazo'));
  salvarLocal();
}

/* ---------- 4. enviar ---------- */
function corpo(acao) {
  var ped = P.ped;
  return { id: ped.id || null, origem_local: ped.origem_local, conta_id: ped.conta_id, forma: ped.forma || '', prazo: ped.prazo || '', pagamento: textoPag(ped), vendedor: escolheVend() ? (ped.vendedor || '') : '', entrega: ped.entrega,
    valor_frete: ped.entrega === 'Entrega Indião' ? ped.valor_frete : 0, desconto_pct: ped.desconto_pct, obs: ped.obs, obs_interna: ped.obs_interna, acao: acao,
    itens: Object.keys(ped.itens).map(function (s) { return { sku: s, qtd: ped.itens[s] }; }) };
}
// v5.24: pedido/orçamento montado no celular (sem internet): os mesmos dados do PDF, com número provisório
function pedidoLocal(acao) {
  var ped = P.ped, t = totais(), cfg = (P.cat && P.cat.cfg) || {}, c = (P.loja && P.loja.conta) || {};
  var itens = Object.keys(ped.itens).filter(function (k) { return ped.itens[k] > 0; }).map(function (k) {
    var l = linhaSku(k) || {}; return { sku: k, sku_base: l.sku_base || k.split('-')[0], cor: l.cor || '', tamanho: l.tamanho || '', qtd: ped.itens[k], preco: precoSku(k) || 0 };
  });
  var hoje = new Date(), val = new Date(hoje.getTime() + (Number(cfg.validade_dias) || 7) * 864e5);
  return { id: null, origem_local: ped.origem_local, codigo: 'Nº provisório', pendente: true, acao: acao, status: acao === 'orcamento' ? 'orcamento' : 'pendente',
    criado_em: hoje.toISOString(), validade: val.toLocaleDateString('sv-SE'), conta_id: ped.conta_id, loja: c.nome || '', razao_social: c.razao_social || '', cnpj: c.cnpj || '', whatsapp: c.whatsapp || '',
    cidade: c.cidade || '', uf: c.uf || '', forma: ped.forma, prazo: ped.prazo, pagamento: textoPag(ped) || '—', entrega: ped.entrega, valor_frete: t.frete,
    desconto_pct: ped.desconto_pct || 0, desconto_valor: t.desc, subtotal: t.sub, total: t.total, pecas: t.pecas, vendedor: ped.vendedor || D().me, obs: ped.obs || '', itens: itens };
}
function tirarDaFila(oid) { lsSet('pd_fila_v1', lsGet('pd_fila_v1', []).filter(function (x) { return x.origem_local !== oid; })); window.dispatchEvent(new Event('crm-fila')); }
async function corrigirDaFila(it) {
  if (!it) return;
  await escolherLoja(it.conta_id);
  if (!P.loja || !P.loja.conta) return;
  // pedido novo (novo número local), com os mesmos itens e condições; sai da fila e volta para a revisão
  P.ped = { id: null, origem_local: uid(), conta_id: it.conta_id, itens: {}, forma: it.forma || '', prazo: it.prazo || '', vendedor: it.vendedor || '', entrega: it.entrega || 'FOB',
    valor_frete: Number(it.valor_frete) || 0, desconto_pct: Number(it.desconto_pct) || 0, obs: it.obs || '', obs_interna: it.obs_interna || '' };
  (it.itens || []).forEach(function (x) { if (x.qtd > 0) P.ped.itens[x.sku] = x.qtd; });
  tirarDaFila(it.origem_local); salvarLocal(); telaRevisar();
}
function resumoFila(it) {   // item antigo da fila, sem o retrato do pedido
  var c = ((P.contas || lsGet('pd_contas_v1', []) || []).filter(function (x) { return x.id === it.conta_id; })[0]) || {};
  var pecas = (it.itens || []).reduce(function (a, x) { return a + (Number(x.qtd) || 0); }, 0);
  return { pendente: true, codigo: 'Nº provisório', status: it.acao === 'orcamento' ? 'orcamento' : 'pendente', loja: c.nome || 'Loja', pecas: pecas, total: 0, pagamento: it.pagamento || '—', validade: '', itens: [], semPdf: true };
}
function telaPendente(loc, primeira, item) {
  P.res = loc; P.tela = primeira ? 'fim' : 'ver'; P.filaItem = item || null;
  var orc = loc.status === 'orcamento', err = item && item._erro;
  var h = (primeira ? passos(4) : '') + '<h2>' + (orc ? 'Orçamento' : 'Pedido') + (err ? ' recusado' : ' salvo no celular') + '</h2>' +
    (err ? '<div class="pd-warn"><b>O sistema não aceitou este ' + (orc ? 'orçamento' : 'pedido') + ':</b><br>' + esc(err) + '<br>Corrija e envie de novo, ou descarte.</div>' +
      '<button class="pd-btn full" data-pd="filaCorrigir">Corrigir e enviar de novo</button><button class="pd-btn sec full" data-pd="filaDescartar">Descartar</button>' : '') +
    (err ? '' : '<div class="pd-net"><b>Pendente de sincronização.</b> ' + esc(loc.loja) + ' · ' + loc.pecas + ' peças' + (loc.total ? ' · ' + brl(loc.total) : '') + '. ' +
    'Ele sobe sozinho quando a internet voltar (com o app aberto) e aí ganha o número FV.' + (loc.semPdf ? '' : ' Você já pode mandar o PDF ao lojista.') + '</div>') +
    (loc.semPdf ? '' : '<div class="pd-tot"><div class="row"><span>Pagamento</span><b>' + esc(loc.pagamento) + '</b></div><div class="row"><span>Válido até</span><b>' + br(loc.validade) + '</b></div><div class="row big"><span>TOTAL</span><span>' + brl(loc.total) + '</span></div></div>' +
    '<button class="pd-btn wa full" data-pd="compartilhar">Mandar PDF no WhatsApp</button>' +
    '<button class="pd-btn sec full" data-pd="whatsTexto">Mandar só a mensagem</button>' +
    '<button class="pd-btn sec full" data-pd="baixarPdf">Baixar o PDF</button>') +
    '<button class="pd-btn sec full" data-pd="voltarLista">Ver pedidos</button>';
  if (orc && !err && !loc.semPdf) h += rodape('<div class="tt"><b>' + brl(loc.total) + '</b><small>Lojista confirmou?</small></div><button class="pd-btn" data-pd="converterFila">Transformar em pedido ›</button>');
  pintar(h);
}
// v5.32: orçamento que ainda está no celular vira pedido (mesmo número local: substitui o orçamento na fila)
async function converterDaFila() {
  var oid = P.filaItem ? P.filaItem.origem_local : (P.res && P.res.origem_local);
  var it = lsGet('pd_fila_v1', []).filter(function (x) { return x.origem_local === oid; })[0];
  if (!it) { CTX.toast('Este orçamento já subiu para o sistema. Abra em Pedidos.', true); return telaLista(); }
  await escolherLoja(it.conta_id);
  if (!P.loja || !P.loja.conta) return;
  P.ped = { id: null, origem_local: it.origem_local, conta_id: it.conta_id, itens: {}, forma: it.forma || '', prazo: it.prazo || '', vendedor: it.vendedor || '', entrega: it.entrega || 'FOB',
    valor_frete: Number(it.valor_frete) || 0, desconto_pct: Number(it.desconto_pct) || 0, obs: it.obs || '', obs_interna: it.obs_interna || '', eraOrcamento: true };
  (it.itens || []).forEach(function (x) { if (x.qtd > 0) P.ped.itens[x.sku] = x.qtd; });
  salvarLocal(); telaRevisar();
}
function naFila(acao, comRede) {
    var loc = acao !== 'rascunho' ? pedidoLocal(acao) : null, item = corpo(acao); if (loc) item._local = loc;
    var fila = lsGet('pd_fila_v1', []); fila = fila.filter(function (x) { return x.origem_local !== P.ped.origem_local; }); fila.push(item); lsSet('pd_fila_v1', fila); window.dispatchEvent(new Event('crm-fila'));
    if (loc && !comRede) { localStorage.removeItem(LS_RASC); P.ped = null; return telaPendente(loc, true); }
    if (acao === 'enviar') {
      localStorage.removeItem(LS_RASC); P.tela = 'fim';
      pintar(passos(4) + '<h2>' + (comRede ? 'Pedido enviado com a loja nova' : 'Pedido salvo no celular') + '</h2><div class="pd-net">' + (comRede ? 'A loja nova e o pedido foram enviados juntos. Confira em Pedidos.</div>' : '<b>Sem internet agora.</b> O pedido de ' + esc(P.loja.conta.nome) + ' (' + totais().pecas + ' peças, ' + brl(totais().total) + ') está guardado neste celular e é enviado sozinho quando a internet voltar com o app aberto. O PDF fica disponível depois do envio, em Pedidos.</div>') +
        '<button class="pd-btn full" data-pd="voltarLista">Ver pedidos</button>');
      P.ped = null;
    } else CTX.toast(comRede ? 'Loja nova e ' + (acao === 'orcamento' ? 'orçamento' : 'rascunho') + ' enviados. Confira em Pedidos.' : acao === 'orcamento' ? 'Sem internet: orçamento salvo no celular. O PDF sai quando a internet voltar, em Pedidos.' : 'Sem internet: rascunho salvo no celular.');
}
async function salvar(acao) {
  lerRevisar();
  if (acao !== 'rascunho' && P.ped.prazoLivre && aPrazo(P.ped.forma) && !diasPrazo(P.ped.prazo)) { CTX.toast('Digite o prazo negociado: dias separados por barra, ex.: 30/60/90.', true); return; }
  if (!online()) return naFila(acao);
  if (lojaPendente(P.ped.conta_id)) {   // loja cadastrada sem internet que ainda não subiu: sobe a loja e o pedido juntos
    naFila(acao, true); await enviarFila(); P.lista = null; return;
  }
  var ROT = { enviar: 'Enviar pedido', rascunho: 'Rascunho', orcamento: 'Orçamento' };
  var bt = document.querySelector('[data-pd="' + acao + '"]'); if (bt) { bt.disabled = true; bt.textContent = acao === 'enviar' ? 'Enviando…' : 'Salvando…'; }
  try {
    var r = q(await CTX.sb.rpc('pedido_salvar', { p: corpo(acao) }));
    P.ped.id = r.id; P.res = r; guardarDet(r);
    if (lsGet('pd_fila_v1', []).some(function (x) { return x.origem_local === P.ped.origem_local; })) tirarDaFila(P.ped.origem_local);
    if (acao === 'enviar') {
      localStorage.removeItem(LS_RASC);
      // pedido dentro da política: segue sozinho para o Tiny quando o envio automático estiver ligado (b2b_config.envio_tiny_ativo)
      if (r.status === 'aprovado' && CTX.sb.functions) {
        try { await CTX.sb.functions.invoke('pedido-tiny', { body: { pedido_id: r.id } }); r = q(await CTX.sb.rpc('pedido_json', { p_id: r.id })); P.res = r; } catch (e) { /* a rotina tenta de novo */ }
      }
      telaFim(r);
    }
    else if (acao === 'orcamento') { localStorage.removeItem(LS_RASC); telaFim(r); }
    else { salvarLocal(); CTX.toast('Rascunho ' + cod(r) + ' salvo ✓'); if (bt) { bt.disabled = false; bt.textContent = ROT[acao]; } }
  } catch (e) {
    if (bt) { bt.disabled = false; bt.textContent = ROT[acao]; }
    if (erroRede(e)) return naFila(acao);   // sinal caiu no envio: guarda e manda depois
    CTX.toast(e.message, true);
  }
}
async function enviarFila() {
  if (!online()) return;
  // 1) lojas cadastradas sem internet (os pedidos delas dependem do cadastro)
  var lojas = lsGet(LS_LOJAS_FILA, []), restoL = [], troca = {}, okL = 0, travadas = {};
  for (var k = 0; k < lojas.length; k++) {
    try { var r = q(await CTX.sb.rpc('b2b_conta_nova', { p: lojas[k] })); troca[lojas[k].id] = r.id; okL++; await contatoTiny(r.id); }
    catch (e) { restoL.push(lojas[k]); travadas[lojas[k].id] = 1; if (!erroRede(e)) CTX.toast('Loja ' + lojas[k].nome + ' não entrou no CRM: ' + e.message, true); }
  }
  if (lojas.length) {
    lsSet(LS_LOJAS_FILA, restoL);
    var cs = P.contas || lsGet('pd_contas_v1', null);
    if (cs) { cs = cs.map(function (c) { if (troca[c.id]) { c = Object.assign({}, c, { id: troca[c.id] }); delete c.pendente; } else if (c.pendente && !travadas[c.id]) delete c.pendente; return c; }); lsSet('pd_contas_v1', cs); if (P.contas) P.contas = cs; }
    var rec = lsGet(LS_REC, []); if (rec.some(function (x) { return troca[x]; })) lsSet(LS_REC, rec.map(function (x) { return troca[x] || x; }));
    if (okL) CTX.toast(okL + (okL > 1 ? ' lojas salvas no celular entraram' : ' loja salva no celular entrou') + ' no CRM ✓');
  }
  // 2) pedidos
  var fila = lsGet('pd_fila_v1', []); if (!fila.length) { window.dispatchEvent(new Event('crm-fila')); return; }
  var resto = [], ok = 0, jaFoi = 0, recusados = [];
  for (var i = 0; i < fila.length; i++) {
    if (troca[fila[i].conta_id]) fila[i].conta_id = troca[fila[i].conta_id];
    if (travadas[fila[i].conta_id]) { resto.push(fila[i]); continue; }   // a loja ainda não entrou: o pedido espera
    if (fila[i]._erro) { resto.push(fila[i]); continue; }                  // recusado: espera o vendedor corrigir ou descartar
    try { var cp = Object.assign({}, fila[i]); delete cp._local; delete cp._erro; delete cp._erro_em; await CTX.sb.rpc('pedido_salvar', { p: cp }).then(q); ok++; }
    catch (e) {
      var m = String((e && e.message) || e || '');
      // v5.26: o pedido já tinha subido antes (o celular não recebeu a confirmação) e depois mudou no sistema: sai da fila
      if (/já está no Tiny e não pode ser alterado/i.test(m)) { jaFoi++; continue; }
      if (erroRede(e)) { resto.push(fila[i]); continue; }
      fila[i]._erro = m; fila[i]._erro_em = new Date().toISOString(); resto.push(fila[i]); recusados.push(m);
    }
  }
  lsSet('pd_fila_v1', resto); window.dispatchEvent(new Event('crm-fila'));
  if (ok) CTX.toast(ok + ' pedido(s) salvos no celular foram enviados ✓');
  if (jaFoi) CTX.toast(jaFoi + (jaFoi > 1 ? ' pedidos já tinham sido enviados antes e saíram' : ' pedido já tinha sido enviado antes e saiu') + ' da fila do celular.');
  if ((ok || okL || jaFoi) && P.tela === 'lista') { P.lista = null; telaLista(); }   // a lista já aberta mostra o que acabou de subir
  if (recusados.length) CTX.toast(recusados.length + ' pedido(s) recusado(s): ' + recusados[0] + '. Abra Pedidos para corrigir ou descartar.', true);
}
// v5.43 (Yuri, 09/12): enquanto não for liberado, o PDF e a mensagem saem "sujeito à aprovação" (todos os perfis)
function sujeitoAprov(p) { return !!p && (p.status === 'aguardando_liberacao' || p.status === 'rascunho' || !!p.pendente || (p.status === 'orcamento' && !!(p.motivos && p.motivos.length))); }
function textoWhats(p) {
  return 'Olá! Aqui é da Indião Store. Segue o ' + (p.status === 'orcamento' ? 'orçamento ' : 'pedido ') + (p.pendente ? '' : cod(p) + ' ') + 'da ' + p.loja + ': ' + p.pecas + ' peças, total ' + brl(p.total) +
    '. Pagamento: ' + (p.pagamento || '—') + '. Entrega: ' + (p.entrega === 'FOB' ? 'FOB (frete por conta da loja)' : 'entrega Indião') +
    '. Válido até ' + br(p.validade) + (p.status === 'orcamento' ? '. Para fechar o pedido, é só responder OK.' : '. Para confirmar, é só responder OK.') +
    (sujeitoAprov(p) ? ' Atenção: ' + (p.status === 'orcamento' ? 'as condições deste orçamento estão sujeitas' : 'este pedido está sujeito') + ' à aprovação da Indião Store; avisamos assim que for aprovado.' : '');
}
function telaFim(p) {
  P.tela = 'fim';
  var h = passos(4) + '<h2>' + (p.status === 'orcamento' ? 'Orçamento ' : 'Pedido ') + esc(cod(p)) + '</h2>';
  if (p.status === 'orcamento') h += '<div class="pd-ok"><b>Orçamento salvo</b>, válido até ' + br(p.validade) + '. Ele não vai para o Tiny. Quando o lojista confirmar, toque em <b>Transformar em pedido</b> (aqui embaixo ou depois, em Pedidos).</div>' + (p.motivos && p.motivos.length ? '<div class="pd-warn"><b>Ao virar pedido, vai para liberação do gestor:</b><br>' + p.motivos.map(esc).join('<br>') + '</div>' : '');
  else if (p.status === 'aprovado') h += '<div class="pd-ok"><b>Aprovado automaticamente.</b> Está dentro da política. ' + 'Ele segue para o Tiny em instantes; se a internet falhar, o sistema tenta de novo a cada 10 minutos.' + '</div>';
  else if (p.status === 'no_tiny') h += '<div class="pd-ok"><b>Aprovado e já no Tiny</b>' + (p.tiny_numero ? ' (pedido ' + esc(p.tiny_numero) + ')' : '') + '.</div>';
  else if (p.status === 'erro') h += '<div class="pd-warn"><b>Não entrou no Tiny.</b> ' + esc(p.tiny_erro || '') + '</div>';
  else if (p.status === 'aguardando_liberacao') h += '<div class="pd-warn"><b>Aguardando liberação do gestor.</b><br>' + (p.motivos || []).map(esc).join('<br>') + '</div>';
  h += '<div class="pd-tot"><div class="row"><span>Loja</span><b>' + esc(p.loja) + '</b></div><div class="row"><span>Peças</span><b>' + p.pecas + '</b></div><div class="row"><span>Pagamento</span><b>' + esc(p.pagamento || '—') + '</b></div><div class="row big"><span>TOTAL</span><span>' + brl(p.total) + '</span></div></div>';
  h += '<button class="pd-btn wa full" data-pd="compartilhar">Mandar PDF no WhatsApp</button>';
  h += '<button class="pd-btn sec full" data-pd="whatsTexto">Mandar só a mensagem</button>';
  h += '<button class="pd-btn sec full" data-pd="baixarPdf">Baixar o PDF</button>';
  h += '<button class="pd-btn sec full" data-pd="voltarLista">Ver pedidos</button>';
  if (p.status === 'orcamento' && !p.pendente && podeMexer(p)) h += rodape('<div class="tt"><b>' + brl(p.total) + '</b><small>Lojista confirmou?</small></div><button class="pd-btn" data-pd="converter">Transformar em pedido ›</button>');
  pintar(h);
}
async function abrirPedido(id) {
  try {
    var p = null;
    if (online()) { try { p = q(await CTX.sb.rpc('pedido_json', { p_id: id })); guardarDet(p); } catch (x) { if (!erroRede(x)) throw x; } }
    if (!p) p = lsGet(LS_DET, {})[id];
    if (!p) throw new Error('Sem internet: este pedido ainda não foi aberto neste celular. Abra uma vez com internet.');
    P.res = p; await carregarCatalogo();
    var h = '<h2>' + (p.status === 'orcamento' ? 'Orçamento ' : 'Pedido ') + esc(cod(p)) + '</h2><p class="sub">' + esc(p.loja) + ' · <span class="pd-st ' + p.status + '">' + (ST[p.status] || p.status) + '</span></p>';
    if (!online()) h += '<div class="pd-net">Sem internet: cópia guardada no celular.' + (p.status === 'orcamento' ? ' Dá para transformar em pedido; ele sobe quando a internet voltar.' : '') + '</div>';
    if (p.motivos && p.motivos.length && p.status === 'aguardando_liberacao') h += '<div class="pd-warn">' + p.motivos.map(esc).join('<br>') + '</div>';
    if (p.status === 'orcamento') h += '<div class="pd-net">Válido até <b>' + br(p.validade) + '</b>.' + (p.motivos && p.motivos.length ? ' Ao virar pedido, vai para liberação: ' + p.motivos.map(esc).join('; ') + '.' : '') + '</div>';
    if (p.tiny_erro) h += '<div class="pd-warn">' + esc(p.tiny_erro) + '</div>';
    var grupos = {};
    (p.itens || []).forEach(function (i) { var k = i.sku_base + '|' + (i.cor || ''); (grupos[k] = grupos[k] || []).push(i); });
    Object.keys(grupos).sort().forEach(function (k) {
      var ls = grupos[k].sort(function (a, b) { return ordTam(a.tamanho, b.tamanho); }), n = ls.reduce(function (s, x) { return s + x.qtd; }, 0);
      var prod = P.cat.prods.filter(function (x) { return x.sku_base === ls[0].sku_base; })[0] || { nome: ls[0].sku_base };
      h += '<div class="pd-rev"><div class="t"><b>' + esc(prod.nome) + (ls[0].cor ? ' · ' + esc(ls[0].cor) : '') + '</b><b>' + brl(n * ls[0].preco) + '</b></div><div class="q">' + ls.map(function (x) { return esc(x.tamanho) + ' ×' + x.qtd; }).join(' · ') + '</div></div>';
    });
    h += '<div class="pd-tot"><div class="row"><span>Pagamento</span><b>' + esc(p.pagamento || '—') + '</b></div><div class="row"><span>Entrega</span><b>' + esc(p.entrega) + '</b></div>' +
      (Number(p.desconto_valor) ? '<div class="row"><span>Desconto (' + p.desconto_pct + '%)</span><b>− ' + brl(p.desconto_valor) + '</b></div>' : '') +
      '<div class="row big"><span>TOTAL</span><span>' + brl(p.total) + '</span></div></div>';
    if (gestor() && p.status === 'aguardando_liberacao') h += '<button class="pd-btn full" data-pd="liberar">Liberar este pedido</button>';
    if ((['rascunho', 'orcamento', 'aguardando_liberacao', 'erro'].indexOf(p.status) >= 0 || (p.status === 'aprovado' && !p.tiny_id)) && podeMexer(p)) h += '<button class="pd-btn sec full" data-pd="editar">Editar</button>';
    if (p.status !== 'rascunho' && p.status !== 'cancelado') h += '<button class="pd-btn wa full" data-pd="compartilhar">Mandar PDF no WhatsApp</button><button class="pd-btn sec full" data-pd="baixarPdf">Baixar o PDF</button>';
    if (['rascunho', 'orcamento', 'aguardando_liberacao', 'aprovado', 'erro'].indexOf(p.status) >= 0 && podeMexer(p)) h += '<button class="pd-btn sec full" data-pd="cancelar">' + (p.status === 'orcamento' ? 'Cancelar orçamento' : 'Cancelar pedido') + '</button>';
    h += '<button class="pd-btn sec full" data-pd="voltarLista">Voltar</button>';
    if (p.status === 'orcamento' && podeMexer(p)) h += rodape('<div class="tt"><b>' + brl(p.total) + '</b><small>Lojista confirmou?</small></div><button class="pd-btn" data-pd="converter">Transformar em pedido ›</button>');
    P.tela = 'ver'; pintar(h);
  } catch (e) { CTX.toast(e.message, true); }
}
// v5.32: loja sem internet = a cópia do celular (pd_lojas_v1) ou o resumo da carteira
function lojaGuardada(id, p) {
  var g = lsGet('pd_lojas_v1', {})[id]; if (g) return g;
  var c = (P.contas || lsGet('pd_contas_v1', []) || []).filter(function (x) { return x.id === id; })[0] || { id: id, nome: (p && p.loja) || 'Loja', cidade: p && p.cidade, uf: p && p.uf, cnpj: p && p.cnpj };
  return { conta: c, novo: !(c && c.cliente), condicoes: null, pos_venda: c && c.cliente ? { n_pedidos: null, ultimo_pedido: c.cliente.ultimo_pedido } : null, ultima_nf: null, ultimo_pedido: null };
}
async function editarPedido() {
  var p = P.res;
  try {
    P.loja = null;
    if (online()) { try { P.loja = q(await CTX.sb.rpc('b2b_loja', { p_conta: p.conta_id })); } catch (x) { if (!erroRede(x)) throw x; } }
    if (!P.loja) P.loja = lojaGuardada(p.conta_id, p);
    await carregarCatalogo(online());
    if ((gestor() || P.sup) && !(P.vendedores && P.vendedores.length)) await carregarVendedores();
  } catch (e) { CTX.toast(e.message, true); return; }
  P.ped = { id: p.id, origem_local: p.origem_local || uid(), conta_id: p.conta_id, itens: {}, forma: p.forma || '', prazo: p.prazo || '', vendedor: p.vendedor || '', entrega: p.entrega, valor_frete: Number(p.valor_frete) || 0, desconto_pct: Number(p.desconto_pct) || 0, obs: p.obs || '', obs_interna: p.obs_interna || '', eraOrcamento: p.status === 'orcamento' };
  (p.itens || []).forEach(function (i) { P.ped.itens[i.sku] = i.qtd; });
  salvarLocal(); telaRevisar();
}

/* ---------- PDF (layout v1, com fotos) ---------- */
// PDF: html2canvas + jsPDF direto (o html2pdf deslocava o conteúdo em telas largas)
var LIBS_PDF = ['https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'];
function carregarScript(src) {
  return new Promise(function (ok, erro) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { erro(new Error('Não consegui carregar o gerador de PDF (precisa de internet)')); }; document.head.appendChild(s); });
}
async function carregarH2P() {
  if (!window.html2canvas) await carregarScript(LIBS_PDF[0]);
  if (!(window.jspdf && window.jspdf.jsPDF)) await carregarScript(LIBS_PDF[1]);
}
function chavePix() { return ((P.cat && P.cat.cfg) || {}).chave_pix || '61168071000192'; }
function htmlPdf(p) {
  var grupos = {};
  (p.itens || []).forEach(function (i) { var k = i.sku_base + '|' + (i.cor || ''); (grupos[k] = grupos[k] || []).push(i); });
  var tams = ['P', 'M', 'G', 'GG', 'G1'];
  var linhas = Object.keys(grupos).sort().map(function (k) {
    var ls = grupos[k], base = ls[0].sku_base, prod = P.cat.prods.filter(function (x) { return x.sku_base === base; })[0] || { nome: base };
    var n = ls.reduce(function (s, x) { return s + x.qtd; }, 0), q2 = {}; ls.forEach(function (x) { q2[x.tamanho] = x.qtd; });
    var unico = ls.every(function (x) { return x.tamanho === 'Único'; });
    var cel = unico ? '<td colspan="5" style="text-align:center;color:#6b5a54">único · ' + n + '</td>' : tams.map(function (t) { return '<td style="text-align:center;' + (q2[t] ? '' : 'color:#D1C9C9') + '">' + (q2[t] || '–') + '</td>'; }).join('');
    return '<tr><td style="width:13mm">' + (prod.img ? '<img src="' + prod.img + '" crossorigin="anonymous" style="width:11mm;height:11mm;object-fit:cover;border-radius:1.5mm">' : '') + '</td><td><b>' + esc(base) + '</b> ' + esc(prod.nome) + '<br><span style="color:#6b5a54;font-size:8pt">' + esc(ls[0].cor || '') + '</span></td>' + cel +
      '<td style="text-align:right">' + n + '</td><td style="text-align:right">' + Number(ls[0].preco).toFixed(2).replace('.', ',') + '</td><td style="text-align:right">' + (n * ls[0].preco).toFixed(2).replace('.', ',') + '</td></tr>';
  }).join('');
  var th = 'background:#261915;color:#F8F4F3;padding:2mm 1.5mm;font-weight:700;font-size:8.5pt;text-align:left';
  return '<div style="width:190mm;font-family:Familjen Grotesk,Arial,sans-serif;font-size:9pt;color:#261915">' +
    '<div style="background:#261915;color:#F8F4F3;padding:6mm 8mm;display:flex;justify-content:space-between;align-items:flex-end"><div style="font-family:Jockey One,Arial;font-size:22pt;letter-spacing:1px">INDIÃO<span style="font-size:9pt;margin-left:2mm">STORE</span></div>' +
    '<div style="text-align:right"><div style="font-family:Jockey One,Arial;font-size:16pt">' + (p.status === 'orcamento' ? 'ORÇAMENTO DE ATACADO' : 'PEDIDO DE ATACADO') + '</div><div>' + esc(cod(p)) + ' · ' + br(p.criado_em) + ' · válido até ' + br(p.validade) + '</div>' +
      (sujeitoAprov(p) ? '<div style="display:inline-block;margin-top:2mm;background:#BD5535;color:#FFFFFF;font-weight:700;font-size:10pt;letter-spacing:.6px;padding:1.2mm 3.5mm;border-radius:1.2mm">SUJEITO À APROVAÇÃO</div>' : '') + '</div></div>' +
    '<div style="height:2mm;background:#BD5535"></div>' +
    '<div style="display:flex;gap:4mm;margin:4mm 0"><div style="flex:1.2;background:#F8F4F3;border-radius:2mm;padding:3mm 4mm"><div style="color:#BD5535;font-weight:700">LOJISTA</div><b>' + esc(p.loja) + '</b><br>' + (p.razao_social && p.razao_social.toLowerCase() !== String(p.loja || '').toLowerCase() ? esc(p.razao_social) + '<br>' : '') + (p.cnpj ? (String(p.cnpj).replace(/\D/g, '').length === 11 ? 'CPF ' : 'CNPJ ') + esc(p.cnpj) + '<br>' : '') + esc([p.cidade, p.uf].filter(Boolean).join(' · ')) + '</div>' +
    '<div style="flex:1;background:#F8F4F3;border-radius:2mm;padding:3mm 4mm"><div style="color:#BD5535;font-weight:700">CONDIÇÕES</div>Pagamento: <b>' + esc(p.pagamento || '—') + '</b><br>Entrega: ' + (p.entrega === 'FOB' ? 'FOB · por conta do lojista' : 'Entrega Indião') + '<br>Vendedor: ' + esc(p.vendedor) +
      '<br>Chave Pix (CNPJ): <b>' + esc(chavePix()) + '</b> · Indião Store Ltda' +
      (sujeitoAprov(p) ? '<br><b style="color:#BD5535">Condições sujeitas à aprovação da Indião Store</b>' : '') + '</div></div>' +
    '<table style="width:100%;border-collapse:collapse"><tr><th style="' + th + '"></th><th style="' + th + '">Produto</th>' + tams.map(function (t) { return '<th style="' + th + ';text-align:center">' + t + '</th>'; }).join('') + '<th style="' + th + ';text-align:right">Pç</th><th style="' + th + ';text-align:right">Preço</th><th style="' + th + ';text-align:right">Subtotal</th></tr>' + linhas + '</table>' +
    '<div style="display:flex;justify-content:space-between;gap:6mm;margin-top:4mm"><div style="flex:1;color:#6b5a54;font-size:8pt">' + (p.pendente ? '<b>Emitido sem internet:</b> o número do pedido sai quando o vendedor sincronizar.<br>' : '') + (p.obs ? '<b>Observação:</b> ' + esc(p.obs) + '<br>' : '') + 'Grade sugerida: 1P · 2M · 2G · 1GG · 1G1 (7 peças).</div>' +
    '<div style="width:65mm"><div style="display:flex;justify-content:space-between">Peças<b>' + p.pecas + '</b></div><div style="display:flex;justify-content:space-between">Subtotal<b>' + brl(p.subtotal) + '</b></div>' +
    (Number(p.desconto_valor) ? '<div style="display:flex;justify-content:space-between">Desconto negociado (' + p.desconto_pct + '%)<b>− ' + brl(p.desconto_valor) + '</b></div>' : '') +
    (Number(p.valor_frete) ? '<div style="display:flex;justify-content:space-between">Entrega<b>' + brl(p.valor_frete) + '</b></div>' : '') +
    '<div style="display:flex;justify-content:space-between;border-top:2px solid #261915;margin-top:2mm;padding-top:2mm;font-family:Jockey One,Arial;font-size:14pt">TOTAL<span style="color:#BD5535">' + brl(p.total) + '</span></div></div></div>' +
    '<div style="margin-top:3mm;background:#261915;color:#F8F4F3;border-radius:2mm;padding:3mm 4mm;font-weight:700">' + (p.status === 'orcamento' ? 'PARA FECHAR O PEDIDO, RESPONDA "OK" AO SEU VENDEDOR NO WHATSAPP · PREÇO E ESTOQUE CONFIRMADOS NO FECHAMENTO' : 'CONFIRME RESPONDENDO "OK" AO SEU VENDEDOR NO WHATSAPP') + '</div>' +
    '<div style="margin-top:3mm;color:#6b5a54;font-size:7.5pt;display:flex;justify-content:space-between"><span>Indião Store Ltda · CNPJ 61.168.071/0001-92 · Jaguariúna-SP</span><span>Comercial (19) 93619-7085 · contato@indiaostore.com.br</span></div></div>';
}
// v5.12 · PDF no iPhone: (1) foto já mostrada no app sem CORS "suja" o canvas no Safari e o PDF falha -> cada foto vira blob local antes de desenhar;
// (2) o iPhone só deixa compartilhar logo depois de um toque, e o PDF leva segundos -> aviso "PDF pronto" com o botão Compartilhar; (3) escala menor no iPhone (memória).
var IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
var CELULAR = IOS || /Android/i.test(navigator.userAgent);
var ESCALA_PDF = IOS ? 1.5 : 2;
var IMG_LOCAL = {};
async function fotosLocais(box) {
  await Promise.all(Array.prototype.map.call(box.querySelectorAll('img'), async function (im) {
    var src = im.getAttribute('src'); if (!src) return;
    if (!/^(blob:|data:)/.test(src)) {
      var abs = new URL(src, location.href);
      if (abs.origin !== location.origin) {
        try {
          if (!IMG_LOCAL[abs.href]) { var r = await fetch(abs.href, { mode: 'cors', cache: 'no-store' }); if (!r.ok) throw new Error('foto'); IMG_LOCAL[abs.href] = URL.createObjectURL(await r.blob()); }
          im.removeAttribute('crossorigin'); im.src = IMG_LOCAL[abs.href];
        } catch (e) { im.removeAttribute('src'); im.style.visibility = 'hidden'; return; }
      }
    }
    if (!im.complete) await new Promise(function (ok) { im.onload = im.onerror = ok; setTimeout(ok, 6000); });
  }));
}
function baixarBlob(blob, nome) {
  var u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
}
function fecharPronto() { ['pdPronto', 'pdEspera'].forEach(function (id) { var o = document.getElementById(id); if (o) o.remove(); }); document.body.style.overflow = ''; }
// v5.13: tela de espera que cobre o app inteiro enquanto o PDF é montado (o vendedor não mexe em nada no meio), com barra de progresso
function abrirEspera(titulo) {
  fecharPronto();
  var ov = document.createElement('div'); ov.className = 'pd-ov pd-espera'; ov.id = 'pdEspera';
  ov.innerHTML = '<div class="pd-esp"><div class="t">' + esc(titulo) + '</div><div class="pd-barp"><span id="pdBarra" style="width:4%"></span></div>' +
    '<p class="pd-mini" id="pdEtapa" style="margin:8px 0 0">Preparando…</p><p class="pd-mini" style="margin:4px 0 0">Aguarde alguns segundos, sem fechar o app.</p></div>';
  document.body.appendChild(ov); document.body.style.overflow = 'hidden';
}
function progresso(i, n, txt) {
  var b = document.getElementById('pdBarra'), e = document.getElementById('pdEtapa');
  if (b) b.style.width = Math.max(4, Math.min(100, Math.round(i / Math.max(n, 1) * 100))) + '%';
  if (e) e.textContent = txt || ('Página ' + i + ' de ' + n);
}
function podeCompartilhar(file) { return CELULAR && !!(navigator.canShare && navigator.canShare({ files: [file] })); }
function compartilharArquivo(file, titulo, texto, depois) {
  var dados = { files: [file], title: titulo }; if (texto) dados.text = texto;
  return navigator.share(dados).then(function () { fecharPronto(); if (depois) depois(); })
    .catch(function (e) { if (e && e.name === 'AbortError') return; CTX.toast('Não deu para compartilhar: ' + (e && e.message || e) + '. Use "Abrir o PDF".', true); });
}
function entregarPdf(blob, nome, titulo, texto, depois) {
  if (!CELULAR) { fecharPronto(); baixarBlob(blob, nome); if (depois) depois(); return; }
  var file = blob instanceof File ? blob : new File([blob], nome, { type: 'application/pdf' });
  var podeShare = podeCompartilhar(file), url = URL.createObjectURL(file);
  fecharPronto();
  var ov = document.createElement('div'); ov.className = 'pd-ov'; ov.id = 'pdPronto';
  ov.innerHTML = '<div class="pd-sh" style="padding:18px 16px calc(18px + env(safe-area-inset-bottom))"><div style="font-family:var(--head);font-size:20px;text-transform:uppercase;letter-spacing:.06em">PDF pronto ✓</div>' +
    '<p class="pd-mini" style="margin:4px 0 12px">' + esc(nome) + ' · ' + Math.max(1, Math.round(file.size / 1024)) + ' KB</p>' +
    (podeShare ? '<button class="pd-btn full" id="pdShare">Compartilhar (WhatsApp, e-mail…)</button>' : '') +
    '<a class="pd-btn ' + (podeShare ? 'sec ' : '') + 'full" style="display:block;text-align:center;text-decoration:none;line-height:22px" href="' + url + '" target="_blank" rel="noopener">Abrir o PDF</a>' +
    '<button class="pd-btn sec full" id="pdFechaPronto">Fechar</button></div>';
  document.body.appendChild(ov); document.body.style.overflow = 'hidden';
  ov.addEventListener('click', function (e) { if (e.target === ov) fecharPronto(); });
  document.getElementById('pdFechaPronto').addEventListener('click', fecharPronto);
  var b = document.getElementById('pdShare');
  if (b) b.addEventListener('click', function () { compartilharArquivo(file, titulo, texto, depois); });
}
// v5.13: a página do PDF é montada dentro de uma caixa de 1 px (não aparece por trás do app); só a cópia usada pelo html2canvas fica aberta
function caixaRender(larg) {
  var velho = document.getElementById('pdRender'); if (velho) velho.remove();
  var wrap = document.createElement('div'); wrap.id = 'pdRender';
  wrap.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden;pointer-events:none;z-index:-1';
  var box = document.createElement('div'); box.style.cssText = 'width:' + larg + 'px;background:#fff';
  wrap.appendChild(box); document.body.appendChild(wrap);
  return { wrap: wrap, box: box };
}
function abreClone(doc) { var w = doc.getElementById('pdRender'); if (w) { w.style.width = 'auto'; w.style.height = 'auto'; w.style.overflow = 'visible'; } }
// fins dos blocos que não podem ser cortados (em px do box): cada filho do documento e cada linha da tabela de itens
function mapaQuebras(box) {
  var raiz = box.firstElementChild, top0 = box.getBoundingClientRect().top, fins = [], linhas = [], cab = { t: 0, b: 0 }, tabFim = 0;
  var rel = function (el) { var r = el.getBoundingClientRect(); return { t: r.top - top0, b: r.bottom - top0 }; };
  Array.prototype.forEach.call(raiz ? raiz.children : [], function (el) {
    if (el.tagName === 'TABLE' && el.rows.length) {
      cab = rel(el.rows[0]); fins.push(cab.b);
      for (var i = 1; i < el.rows.length; i++) { var b = rel(el.rows[i]).b; fins.push(b); linhas.push(b); }
      tabFim = rel(el).b; fins.push(tabFim);
    } else fins.push(rel(el).b);
  });
  return { largura: box.getBoundingClientRect().width || 720, fins: fins.sort(function (a, b) { return a - b; }), linhas: linhas, cab: cab, tabFim: tabFim };
}
async function gerarPdf(p) {
  await carregarH2P();
  var r = caixaRender(720), box = r.box;
  box.innerHTML = htmlPdf(p);
  try {
    await fotosLocais(box);
    // v5.46 (Yuri, 09/12): a página quebra entre blocos (nunca no meio de uma linha de item); da 2ª página em diante repete o
    // cabeçalho da tabela; o total não fica sozinho no topo de uma página; rodapé "FV-xxxx · página n de N".
    var mapa = mapaQuebras(box);
    var cv = await window.html2canvas(box, { scale: ESCALA_PDF, useCORS: true, backgroundColor: '#ffffff', x: 0, y: 0, scrollX: 0, scrollY: 0, width: 720, windowWidth: 720, onclone: abreClone });
    var pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    var larg = 190, alt = 272, pxPorMm = cv.width / larg, fatia = Math.floor(alt * pxPorMm), esc = cv.width / mapa.largura;
    var px = function (v) { return Math.round(v * esc); };
    var ys = mapa.fins.map(px), cabT = px(mapa.cab.t), cabB = px(mapa.cab.b), cabH = cabB - cabT, tabFim = px(mapa.tabFim), linhas = mapa.linhas.map(px), H = cv.height;
    var pags = [], y = 0;
    while (y < H - 2) {
      var comCab = mapa.cab.b > 0 && y >= cabB && y < tabFim - 2, disp = fatia - (comCab ? cabH : 0), lim = y + disp;
      if (lim >= H) { pags.push({ y: y, fim: H, cab: comCab }); break; }
      var cand = ys.filter(function (v) { return v > y + 2 && v <= lim; });
      var fim = cand.length ? cand[cand.length - 1] : lim;   // bloco maior que a página: aí sim fatia
      // o total não vai sozinho para a página seguinte: se o corte cai no fim da tabela, a última linha de item desce junto
      if (linhas.length > 1 && Math.abs(fim - tabFim) <= 2 && H - fim > 2) {
        var ant = linhas.filter(function (v) { return v < fim - 2 && v > y + 2; });   // fica pelo menos uma linha nesta página
        if (ant.length) fim = ant[ant.length - 1];
      }
      pags.push({ y: y, fim: fim, cab: comCab }); y = fim;
    }
    pags.forEach(function (pg, i) {
      var h = pg.fim - pg.y, hc = pg.cab ? cabH : 0, c2 = document.createElement('canvas'); c2.width = cv.width; c2.height = h + hc;
      var g = c2.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, c2.width, c2.height);
      if (hc) g.drawImage(cv, 0, cabT, cv.width, cabH, 0, 0, cv.width, cabH);
      g.drawImage(cv, 0, pg.y, cv.width, h, 0, hc, cv.width, h);
      if (i) pdf.addPage();
      pdf.addImage(c2.toDataURL('image/jpeg', 0.92), 'JPEG', 10, 10, larg, (h + hc) / pxPorMm);
      if (pags.length > 1) { pdf.setFontSize(7); pdf.setTextColor(120, 110, 105); pdf.text(cod(p) + ' · página ' + (i + 1) + ' de ' + pags.length, 200, 290, { align: 'right' }); }
    });
    return pdf.output('blob');
  } finally { r.wrap.remove(); }
}
async function compartilhar(soBaixar) {
  var p = P.res; if (!p || P.gerando) return;
  P.gerando = true;
  abrirEspera('Gerando o PDF do pedido'); progresso(1, 3, 'Montando o pedido…');
  try {
    var blob = await gerarPdf(p), nome = (p.status === 'orcamento' ? 'Orcamento' : 'Pedido') + '-Indiao-' + (p.pendente ? String(p.loja || 'loja').normalize('NFD').replace(/[^A-Za-z0-9]+/g, '') + '-' + new Date(p.criado_em).toLocaleDateString('sv-SE') : cod(p).replace(/\W+/g, '')) + '.pdf';
    progresso(3, 3, 'Pronto');
    entregarPdf(blob, nome, (p.status === 'orcamento' ? 'Orçamento ' : 'Pedido ') + cod(p), soBaixar ? '' : textoWhats(p), !soBaixar && !CELULAR ? whatsTexto : null);
  } catch (e) { fecharPronto(); CTX.toast(e.message || 'Não consegui gerar o PDF', true); } finally { P.gerando = false; }
}
function whatsTexto() {
  var p = P.res; if (!p) return;
  var tel = String(p.whatsapp || '').replace(/\D/g, ''); if (tel && tel.length <= 11) tel = '55' + tel;
  window.open('https://wa.me/' + tel + '?text=' + encodeURIComponent(textoWhats(p)), '_blank');
}

/* ---------- Tabela de preços em PDF, no layout da tabela de 23/09/2026, com os preços ao vivo da lista do Tiny (v5.8) ---------- */
// Produtos: os com "Vende" no portal e estoque disponível. Preço: precoBase (lista "Tabela Atacado - FOB" do Tiny; a do CRM só de reserva).
// Textos da política: os mesmos do resumo no PDF do pedido e da política comercial v2 (rascunho). Mudou a política, muda aqui.
var TAB_COND = [
  ['Pagamento', ['1º pedido: pagamento antecipado (Pix ou transferência), salvo condição liberada pela Indião.', 'A partir do 2º pedido: boleto com prazo de 15 a 90 dias, com cadastro completo e análise de crédito.', 'Prazos e limite definidos caso a caso e revisados periodicamente.', 'Cartão de crédito: condições com o seu vendedor.']],
  ['Pedido e reposição', ['Grade sugerida de 7 peças por modelo e cor.', 'Você pode montar o pedido livre com o vendedor, dentro do estoque disponível.', 'Sem pedido mínimo.', 'Bonés e fivelas: tamanho único.']],
  ['Frete e entrega', ['Preços FOB: frete por conta do lojista, na transportadora que ele escolher.', 'Cidades próximas: entrega pela Indião, a combinar com o vendedor.', 'Prazo de expedição informado no fechamento do pedido.', 'Pedidos pagos à vista têm prioridade de expedição.']],
  ['Trocas e devoluções', ['Divergências em até 7 dias corridos do recebimento, com foto e nº da NF.', 'Defeito de fabricação: troca ou crédito integral, sem custo.', 'Erro de expedição: troca com frete de devolução por nossa conta.', 'Não aceitamos peças usadas, lavadas ou sem etiqueta.']],
  ['Cadastro do lojista', ['CNPJ ativo e contrato social (ou requerimento de empresário).', 'Comprovante de endereço comercial e inscrição estadual (quando houver).', 'Para liberar prazo: referências de 2 fornecedores e dados bancários.']],
  ['Preços, cancelamento e atrasos', ['Tabela válida até nova publicação. Reajustes avisados com 15 dias de antecedência, sem afetar pedidos já confirmados.', 'Cancelamento sem custo em até 7 dias da confirmação, se o pedido ainda não foi expedido.', 'Título vencido suspende novas compras a prazo até a regularização.']]
];
var TAB_IMG = 'img/tabela/';
var TAB_VENDEDORES = true;   // liberado pelo Yuri em 03/12/2026 (texto das condições aprovado): gestor, vendedores e representantes exportam
function tabProdutos() {
  var c = P.cat;
  return c.prods.map(function (p) {
    var est = c.est[p.sku_base] || [], disp = est.reduce(function (s, x) { return s + Math.max(Number(x.disponivel) || 0, 0); }, 0);
    return { p: p, pr: precoBase(p.sku_base), disp: disp, bone: /bon|fivel/i.test(p.categoria || '') };
  }).filter(function (x) { return x.pr && x.disp > 0; });
}
function tabCard(x) {
  var p = x.p, novo = /nova cole/i.test(p.colecao || '');
  return '<div style="background:#fff;border-radius:6px;overflow:hidden;box-shadow:0 1px 3px rgba(38,25,21,.12);display:flex;flex-direction:column">' +
    '<div style="position:relative;width:100%;height:168px;background:#EFE9E7">' + (p.img ? '<img src="' + p.img + '" crossorigin="anonymous" style="width:100%;height:168px;object-fit:cover;display:block">' : '') +
    (novo ? '<span style="position:absolute;top:6px;left:6px;background:#BD5535;color:#fff;font-size:8px;font-weight:700;letter-spacing:.5px;padding:2px 6px;border-radius:2px">NOVO</span>' : '') + '</div>' +
    '<div style="padding:7px 8px 8px;flex:1;display:flex;flex-direction:column">' +
    '<div style="font-family:Jockey One,Arial;font-size:13px;line-height:1.1;color:#261915">' + esc(String(p.nome_portal || p.nome).replace(/^(Camiseta|Boné) /, '')) + '</div>' +
    '<div style="font-size:8px;color:#6b5a54;line-height:1.35;margin-top:2px">' + esc(p.cores || '') + '<br>Tam. ' + esc(p.tamanhos || '') + '<br>Ref. ' + esc(p.sku_base) + '</div>' +
    '<div style="margin-top:auto;padding-top:4px;font-family:Jockey One,Arial;font-size:17px;color:#BD5535">' + x.pr.txt + '</div></div></div>';
}
function tabCab(titulo, sub, hoje) {
  return '<div style="display:flex;justify-content:space-between;align-items:flex-start"><img src="' + TAB_IMG + 'logo-escuro.png" style="height:34px">' +
    '<div style="font-size:8px;letter-spacing:2px;color:#6b5a54;font-weight:700;margin-top:6px">TABELA ATACADO · VIGENTE EM ' + hoje + '</div></div>' +
    '<div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:14px"><div style="font-family:Jockey One,Arial;font-size:26px;color:#261915">' + titulo + '</div>' +
    (sub ? '<div style="font-size:8px;color:#6b5a54">' + sub + '</div>' : '') + '</div>';
}
function tabRod(n, tot) {
  return '<div style="position:absolute;left:48px;right:48px;bottom:26px;display:flex;justify-content:space-between;font-size:7.5px;color:#9a8a84"><span>Preços por peça · FOB · Condições na Política Comercial · Comercial (19) 93619-7085</span><span>' + n + ' / ' + tot + '</span></div>';
}
var PG = 'position:relative;width:794px;height:1123px;overflow:hidden;box-sizing:border-box;font-family:Familjen Grotesk,Arial,sans-serif;color:#261915;';
function htmlTabela() {
  var hoje = br(new Date().toISOString()), itens = tabProdutos();
  var vest = itens.filter(function (x) { return !x.bone; }), bon = itens.filter(function (x) { return x.bone; });
  var por = 12, blocos = [];
  for (var i = 0; i < vest.length; i += por) blocos.push({ t: 'Vestuário', s: 'Camisetas em algodão pima, regatas e croppeds', l: vest.slice(i, i + por) });
  for (var j = 0; j < bon.length; j += por) blocos.push({ t: bon.some(function (x) { return /fivel/i.test(x.p.categoria); }) ? 'Bonés e Fivela' : 'Bonés', s: 'Bonés: tamanho único, regulável · Fivela: metal 11,8 x 9,5 cm', l: bon.slice(j, j + por) });
  var tot = blocos.length + 2, cats = [];
  itens.forEach(function (x) { var k = String(x.p.categoria || '').toLowerCase(); if (k && cats.indexOf(k) < 0) cats.push(k); });
  var ven = (P.tabVend || '').trim();
  var caixa = function (t, l1, l2) { return '<div style="flex:1;border:1px solid rgba(248,244,243,.25);background:rgba(248,244,243,.06);border-radius:4px;padding:12px 12px 14px"><div style="font-family:Jockey One,Arial;font-size:15px;color:#E07A50">' + t + '</div><div style="font-size:9px;color:#F8F4F3;margin-top:4px;line-height:1.4">' + l1 + '<br>' + l2 + '</div></div>'; };
  var capa = '<div style="' + PG + 'background:#261915 url(' + TAB_IMG + 'capa-fundo.jpg) center/cover;color:#F8F4F3;padding:70px 48px">' +
    '<img src="' + TAB_IMG + 'pena.png" style="position:absolute;right:-30px;top:110px;height:820px;opacity:.28">' +
    '<img src="' + TAB_IMG + 'logo-branco.png" style="height:120px;position:relative">' +
    '<div style="position:relative;margin-top:110px;font-family:Jockey One,Arial;font-size:52px;line-height:1">TABELA DE PREÇOS</div>' +
    '<div style="position:relative;margin-top:14px;font-size:14px;letter-spacing:5px;font-weight:700;color:#E07A50">ATACADO · CANAL LOJISTA</div>' +
    '<div style="position:relative;margin-top:30px;font-size:11px;max-width:420px;line-height:1.5">' + esc(cats.map(function (c, k) { return k ? c : c.charAt(0).toUpperCase() + c.slice(1); }).join(', ').replace(/, ([^,]*)$/, ' e $1')) + ' · ' + itens.length + ' modelos em pronta-entrega</div>' +
    '<div style="position:absolute;left:48px;right:48px;bottom:150px;display:flex;gap:14px">' + caixa('GRADE SUGERIDA', '7 peças por modelo e cor', '1P · 2M · 2G · 1GG · 1G1') + caixa('1º PEDIDO', 'Pagamento antecipado', 'prazo a partir do 2º pedido') + caixa('FRETE FOB', 'Preços por peça', 'frete por conta do lojista') + '</div>' +
    '<div style="position:absolute;left:48px;right:48px;bottom:60px;display:flex;justify-content:space-between;font-size:10px"><span>Vigente em ' + hoje + ' · preços atualizados pela tabela de atacado</span><span>' + (ven ? 'Seu vendedor: <b>' + esc(ven) + '</b> · ' : '') + 'Comercial (19) 93619-7085</span></div></div>';
  var g = { P: 1, M: 2, G: 2, GG: 1, G1: 1 };
  var cond = '<div style="' + PG + 'background:#F8F4F3;padding:48px">' + tabCab('Condições Comerciais', '', hoje) +
    '<div style="font-size:10px;color:#6b5a54;margin-top:4px">Resumo da Política Comercial Indião Store para lojistas parceiros.</div>' +
    '<div style="margin-top:18px;background:#261915;color:#F8F4F3;border-radius:4px;padding:18px 20px;display:flex;align-items:center;gap:18px"><div style="flex:1"><div style="font-family:Jockey One,Arial;font-size:20px;color:#E07A50">GRADE SUGERIDA</div><div style="font-size:9.5px;line-height:1.45;margin-top:4px">7 peças por modelo e cor. É uma sugestão: o pedido pode ser montado livre com o vendedor, dentro do estoque. Sem pedido mínimo.</div></div>' +
    Object.keys(g).map(function (t) { return '<div style="width:44px;background:#3a2a25;border-radius:3px;text-align:center;padding:6px 0"><div style="font-size:8px">' + t + '</div><div style="font-family:Jockey One,Arial;font-size:26px">' + g[t] + '</div></div>'; }).join('') +
    '<div style="width:50px;background:#BD5535;border-radius:3px;text-align:center;padding:6px 0"><div style="font-size:8px">TOTAL</div><div style="font-family:Jockey One,Arial;font-size:26px">7</div></div></div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:16px">' + TAB_COND.map(function (b) {
      return '<div style="background:#fff;border-radius:4px;padding:14px 16px;min-height:150px;box-shadow:0 1px 3px rgba(38,25,21,.08)"><div style="font-family:Jockey One,Arial;font-size:16px;color:#BD5535;margin-bottom:6px">' + b[0] + '</div>' +
        b[1].map(function (l) { return '<div style="font-size:9px;line-height:1.45;padding-left:10px;position:relative;margin-bottom:4px"><span style="position:absolute;left:0">•</span>' + esc(l) + '</div>'; }).join('') + '</div>';
    }).join('') + '</div>' + tabRod(2, tot) + '</div>';
  var pags = blocos.map(function (b, k) {
    return '<div style="' + PG + 'background:#F8F4F3;padding:48px">' + tabCab(b.t, b.s, hoje) +
      '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:14px">' + b.l.map(tabCard).join('') + '</div>' + tabRod(k + 3, tot) + '</div>';
  });
  return [capa, cond].concat(pags);
}
// v5.13 · tabela pronta antes do toque: o iPhone só abre o "Compartilhar" logo depois de um toque, e a tabela leva uns 8 s.
// Por isso o app prepara a tabela do dia em segundo plano (ao abrir a aba Pedidos no celular) e guarda no aparelho (IndexedDB);
// aí o botão abre o Compartilhar na hora. Se ainda não estiver pronta, mostra a tela de espera com a barra e depois o "PDF pronto".
var TAB = { key: null, file: null, prom: null, onProg: null, timer: null };
function hashTxt(t) { var h = 5381; for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
function tabNome() { return 'Tabela-Atacado-Indiao-' + new Date().toLocaleDateString('sv-SE') + '.pdf'; }
function tabChave() {
  if (!P.cat) return '';
  return new Date().toLocaleDateString('sv-SE') + '|' + (gestor() ? '' : (D().me || '')) + '|' + hashTxt(tabProdutos().map(function (x) { return x.p.sku_base + ':' + x.pr.txt + ':' + (x.p.foto || ''); }).join('|'));
}
function idb() { return new Promise(function (ok, erro) { try { var r = indexedDB.open('crm-indiao', 1); r.onupgradeneeded = function () { r.result.createObjectStore('arq'); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { erro(r.error); }; } catch (e) { erro(e); } }); }
async function idbGet(k) { try { var db = await idb(); return await new Promise(function (ok) { var q2 = db.transaction('arq').objectStore('arq').get(k); q2.onsuccess = function () { ok(q2.result || null); }; q2.onerror = function () { ok(null); }; }); } catch (e) { return null; } }
async function idbSet(k, v) { try { var db = await idb(); db.transaction('arq', 'readwrite').objectStore('arq').put(v, k); } catch (e) { /* sem espaço ou modo privado */ } }
async function gerarTabelaPdf(onProg) {
  await carregarH2P();
  if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch (e) { /* segue com a fonte padrão */ } }
  var pags = htmlTabela(), pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  var r = caixaRender(794), box = r.box;
  try {
    for (var i = 0; i < pags.length; i++) {
      if (onProg) onProg(i + 0.3, pags.length, 'Página ' + (i + 1) + ' de ' + pags.length);
      box.innerHTML = pags[i];
      await fotosLocais(box);
      var cv = await window.html2canvas(box.firstChild, { scale: ESCALA_PDF, useCORS: true, backgroundColor: '#ffffff', x: 0, y: 0, scrollX: 0, scrollY: 0, width: 794, height: 1123, windowWidth: 794, windowHeight: 1123, onclone: abreClone });
      if (i) pdf.addPage();
      pdf.addImage(cv.toDataURL('image/jpeg', 0.86), 'JPEG', 0, 0, 210, 297);
      cv.width = cv.height = 0;   // libera a memória (iPhone)
      if (onProg) onProg(i + 1, pags.length, 'Página ' + (i + 1) + ' de ' + pags.length);
      await new Promise(function (ok) { setTimeout(ok, 30); });   // deixa a tela respirar entre as páginas
    }
    return pdf.output('blob');
  } finally { r.wrap.remove(); }
}
function prepararTabela(onProg) {
  TAB.onProg = onProg || TAB.onProg;
  if (TAB.prom) return TAB.prom;
  var key = tabChave();
  P.tabVend = gestor() ? '' : (D().me || '');
  TAB.prom = gerarTabelaPdf(function (i, n, t) { if (TAB.onProg) TAB.onProg(i, n, t); }).then(function (blob) {
    TAB.key = key; TAB.file = new File([blob], tabNome(), { type: 'application/pdf' });
    idbSet('tabela', { key: key, blob: blob });
    return TAB.file;
  }).finally(function () { TAB.prom = null; TAB.onProg = null; });
  return TAB.prom;
}
function exportarTabela() {
  if ((!gestor() && !TAB_VENDEDORES) || P.gerando) return;
  var key = tabChave();
  if (key && TAB.file && TAB.key === key) {   // já pronta: abre o Compartilhar no mesmo toque
    if (podeCompartilhar(TAB.file)) { compartilharArquivo(TAB.file, 'Tabela de preços Indião Store'); return; }
    entregarPdf(TAB.file, TAB.file.name, 'Tabela de preços Indião Store', '', null); return;
  }
  P.gerando = true;
  abrirEspera('Gerando a tabela de preços');
  (async function () {
    try {
      progresso(0.2, 7, 'Atualizando os preços do Tiny…');
      if (online() && !TAB.prom) await carregarCatalogo(true); else await carregarCatalogo();
      if (!tabProdutos().length) throw new Error('Nenhum produto com preço e estoque para a tabela');
      var f = await prepararTabela(function (i, n, t) { progresso(i, n, t); });
      entregarPdf(f, f.name, 'Tabela de preços Indião Store', '', null);
    } catch (e) { fecharPronto(); CTX.toast((e && e.message) || 'Não consegui gerar a tabela', true); } finally { P.gerando = false; }
  })();
}
function tabelaDeFundo() {
  if (!CELULAR || (!gestor() && !TAB_VENDEDORES) || !online()) return;
  clearTimeout(TAB.timer);
  TAB.timer = setTimeout(async function () {
    try {
      if (P.tela !== 'lista' || TAB.prom || P.gerando) return;
      await carregarCatalogo();
      var key = tabChave(); if (!key || TAB.key === key) return;
      var g = await idbGet('tabela');
      if (g && g.key === key && g.blob) { TAB.key = key; TAB.file = new File([g.blob], tabNome(), { type: 'application/pdf' }); return; }
      if (P.tela !== 'lista' || P.gerando) return;
      await prepararTabela(null);
    } catch (e) { /* tenta de novo na próxima vez que abrir a aba */ }
  }, 2500);
}

/* ---------- gestor: preços e condições ---------- */
async function telaPrecos() {
  await carregarCatalogo(true);
  var c = P.cat;
  if (c.cfg.fonte_preco !== 'crm') {
    var hh = '<h2>Preços de atacado</h2><p class="sub">Vêm ao vivo da lista <b>' + esc(c.cfg.lista_preco_nome || 'Tabela Atacado - FOB') + '</b> do Tiny (atualizada a cada hora). Para mudar um preço, altere a lista no Tiny.</p><table class="pd-pre">' +
      c.prods.map(function (p) { var pr = precoBase(p.sku_base), sem = (c.est[p.sku_base] || []).filter(function (x) { return precoSku(x.sku) == null; }).length;
        return '<tr><td><b>' + esc(p.sku_base) + '</b><br><span class="pd-mini">' + esc(p.nome) + '</span></td><td style="text-align:right">' + (pr ? '<b>' + pr.txt + '</b>' : '<span class="pd-tag t">sem preço</span>') + (pr && sem ? '<br><span class="pd-tag t">' + sem + ' variação(ões) sem preço</span>' : '') + '</td></tr>'; }).join('') +
      '</table><button class="pd-btn full" data-pd="tabelaPdf">Exportar tabela em PDF</button><button class="pd-btn sec full" data-pd="voltarLista">Voltar</button>';
    P.tela = 'precos'; pintar(hh); return;
  }
  var h = '<h2>Tabela de preços B2B</h2><p class="sub">Só produtos com "Vende" no portal. Mudança de preço só com o aprovo do Yuri; fica registrada no histórico.</p><table class="pd-pre">' +
    c.prods.map(function (p) { var pr = c.precos[p.sku_base]; return '<tr><td><b>' + esc(p.sku_base) + '</b><br><span class="pd-mini">' + esc(p.nome) + '</span></td><td>' + (pr ? '<span class="pd-mini">desde ' + br(pr.vigente_desde) + '</span>' : '<span class="pd-tag t">sem preço</span>') + '</td><td><input inputmode="decimal" data-pdpr="' + esc(p.sku_base) + '" value="' + (pr ? String(pr.preco).replace('.', ',') : '') + '"></td></tr>'; }).join('') +
    '</table><button class="pd-btn full" data-pd="salvarPrecos">Salvar preços alterados</button><button class="pd-btn sec full" data-pd="voltarLista">Voltar</button>';
  P.tela = 'precos'; pintar(h);
}
async function salvarPrecos() {
  var mud = [];
  document.querySelectorAll('[data-pdpr]').forEach(function (i) {
    var b = i.dataset.pdpr, v = Number(String(i.value).replace(/\./g, '').replace(',', '.')), at = P.cat.precos[b];
    if (v > 0 && (!at || Number(at.preco) !== v)) mud.push({ sku_base: b, preco: v, vigente_desde: new Date().toISOString().slice(0, 10), atualizado_por: D().me, atualizado_em: new Date().toISOString() });
  });
  if (!mud.length) { CTX.toast('Nada mudou'); return; }
  if (!confirm('Salvar ' + mud.length + ' preço(s)? Vale a partir de hoje para os novos pedidos.')) return;
  try { q(await CTX.sb.from('b2b_precos').upsert(mud)); CTX.toast(mud.length + ' preço(s) salvos ✓'); telaPrecos(); } catch (e) { CTX.toast(e.message, true); }
}
function telaCondicoes() {
  var L = P.loja, c = L.condicoes || {}, cfg = P.cat.cfg;
  var h = '<h2>Condições · ' + esc(L.conta.nome) + '</h2><p class="sub">Só o gestor altera. Fica registrado com o motivo.</p>' +
    '<div class="pd-lbl">Prazos liberados (boleto)</div><div class="pd-chips">' + (cfg.prazos || []).map(function (x) { var on = !c.condicoes || c.condicoes.indexOf(x) >= 0; return '<button class="pd-chip' + (on ? ' on' : '') + '" data-pdcc="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>' +
    '<label class="pd-chip' + (c.prazo_1o_pedido ? ' on' : '') + '" style="display:block"><input type="checkbox" id="cP1" ' + (c.prazo_1o_pedido ? 'checked' : '') + '> Prazo já no 1º pedido</label><br>' +
    '<label class="pd-chip' + (c.bloqueado ? ' on' : '') + '" style="display:block"><input type="checkbox" id="cBl" ' + (c.bloqueado ? 'checked' : '') + '> Só à vista (bloqueada para prazo)</label>' +
    '<div class="pd-lbl">Limite de crédito (R$)</div><input class="pd-in" id="cLim" inputmode="decimal" value="' + (c.limite_credito != null ? c.limite_credito : '') + '" placeholder="vazio = sem limite">' +
    '<div class="pd-lbl">Desconto máximo (%)</div><input class="pd-in" id="cDes" inputmode="decimal" value="' + (c.desconto_max != null ? c.desconto_max : '') + '" placeholder="vazio = ' + cfg.teto_desconto + '%">' +
    '<div class="pd-lbl">Pedido mínimo (R$)</div><input class="pd-in" id="cMin" inputmode="decimal" value="' + (c.pedido_minimo != null ? c.pedido_minimo : '') + '" placeholder="vazio = sem mínimo">' +
    '<div class="pd-lbl">Vale até</div><input class="pd-in" id="cVal" type="date" value="' + (c.validade || '') + '">' +
    '<div class="pd-lbl">Motivo</div><input class="pd-in" id="cMot" value="' + esc(c.motivo || '') + '" placeholder="Ex.: loja indicada pelo Indião">' +
    '<button class="pd-btn full" data-pd="salvarCond">Salvar condições</button><button class="pd-btn sec full" data-pd="voltarFicha">Voltar</button>';
  P.condSel = c.condicoes ? c.condicoes.slice() : null;
  P.tela = 'condicoes'; pintar(h);
}
async function salvarCond() {
  var n = function (id) { var v = document.getElementById(id).value; return v === '' ? null : Number(String(v).replace(/\./g, '').replace(',', '.')); };
  var todas = P.cat.cfg.prazos || [], sel = P.condSel;
  var row = { conta_id: P.loja.conta.id, condicoes: sel && sel.length !== todas.length ? sel : null, prazo_1o_pedido: document.getElementById('cP1').checked, bloqueado: document.getElementById('cBl').checked,
    limite_credito: n('cLim'), desconto_max: n('cDes'), pedido_minimo: n('cMin'), validade: document.getElementById('cVal').value || null, motivo: document.getElementById('cMot').value || null, liberado_por: D().me, atualizado_em: new Date().toISOString() };
  try { q(await CTX.sb.from('crm_condicoes_cliente').upsert(row)); P.loja = q(await CTX.sb.rpc('b2b_loja', { p_conta: row.conta_id })); CTX.toast('Condições salvas ✓'); telaFicha(); } catch (e) { CTX.toast(e.message, true); }
}

/* ---------- eventos ---------- */
function onClick(e) {
  var t = e.target.closest('[data-pdtv],[data-pdq],[data-pdfv],[data-pdfs],[data-pd],[data-pdf],[data-pdl],[data-pdp],[data-pdm],[data-pdg],[data-pdpag],[data-pdpz],[data-pdven],[data-pdent],[data-pdo],[data-pdcc]');
  if (!t || !(root() && (root().contains(t) || (document.getElementById('pdOv') || { contains: function () { return false; } }).contains(t)))) return;
  var d = t.dataset;
  if (d.pdf) { P.filtro = d.pdf; telaLista(); return; }
  if (d.pdtv) { verVenda(d.pdtv); return; }
  if (d.pdfv !== undefined) { P.fVend = d.pdfv; pintarVendas(); return; }
  if (d.pdfs) { P.fSit = d.pdfs; pintarVendas(); return; }
  if (d.pdl) { escolherLoja(d.pdl); return; }
  if (d.pdo) { abrirPedido(d.pdo); return; }
  if (d.pdq) { var it = lsGet('pd_fila_v1', []).filter(function (x) { return x.origem_local === d.pdq; })[0]; if (it) telaPendente(it._local || resumoFila(it), false, it); else telaLista(); return; }
  if (d.pdp) { if (P.tela === 'revisar') lerRevisar(); abrirMatriz(d.pdp); return; }
  if (d.pdm) { setQtd(d.sku, (P.ped.itens[d.sku] || 0) + (d.pdm === '+' ? 1 : -1)); pintarMatriz(); return; }
  if (d.pdg) { aplicarGrade(d.pdg); pintarMatriz(); return; }
  if (d.pdpag) { lerRevisar(); P.ped.forma = d.pdpag; if (!aPrazo(d.pdpag)) P.ped.prazo = ''; salvarLocal(); telaRevisar(); return; }
  if (d.pdpz !== undefined) { lerRevisar(); if (d.pdpz === '__outro') { P.ped.prazoLivre = true; if (prazosLoja().indexOf(P.ped.prazo) >= 0) P.ped.prazo = ''; } else { P.ped.prazoLivre = false; P.ped.prazo = d.pdpz; } salvarLocal(); telaRevisar(); setTimeout(function () { var el = document.getElementById('pdPrazo'); if (el && !el.value) el.focus(); }, 50); return; }
  if (d.pdven) { lerRevisar(); P.ped.vendedor = d.pdven; salvarLocal(); telaRevisar(); return; }
  if (d.pdent) { lerRevisar(); P.ped.entrega = d.pdent; salvarLocal(); telaRevisar(); return; }
  if (d.pdcc) { var todas = P.cat.cfg.prazos || []; var s = P.condSel || todas.slice(); var i = s.indexOf(d.pdcc); if (i >= 0) s.splice(i, 1); else s.push(d.pdcc); P.condSel = s; t.classList.toggle('on'); return; }
  switch (d.pd) {
    case 'novo': P.ped = null; P.loja = null; P.busca = ''; telaLoja(); break;
    case 'continuar': var r = lsGet(LS_RASC, null); if (r) { P.ped = r.ped; P.loja = r.loja; carregarCatalogo().then(telaProdutos); } break;
    case 'voltarLista': P.nova = null; fecharMatriz0(); telaLista(); break;
    case 'trocarLoja': telaLoja(); break;
    case 'lojaNova': P.novaDe = 'loja'; telaLojaNova(true); break;
    case 'lojaNovaLista': P.novaDe = 'lista'; P.busca = ''; telaLojaNova(true); break;
    case 'buscarCnpj': lerNova(); buscarCnpj(); break;
    case 'salvarLojaNova': salvarLojaNova(); break;
    case 'voltarLoja': P.nova = null; telaLoja(); break;
    case 'comecar': if (!P.ped || P.ped.conta_id !== P.loja.conta.id) novoCarrinho(P.loja); telaProdutos(); break;
    case 'repetir':
      novoCarrinho(P.loja);
      (P.loja.ultimo_pedido.itens || []).forEach(function (i) { setQtd(i.sku, i.qtd); });
      salvarLocal(); CTX.toast('Último pedido copiado, ajustado ao estoque de hoje'); telaProdutos(); break;
    case 'voltarFicha': telaFicha(); break;
    case 'voltarProdutos': lerRevisar(); telaProdutos(); break;
    case 'revisar': telaRevisar(); break;
    case 'fecharMatriz': fecharMatriz(); break;
    case 'rascunho': salvar('rascunho'); break;
    case 'orcamento': salvar('orcamento'); break;
    case 'enviar': salvar('enviar'); break;
    case 'compartilhar': compartilhar(false); break;
    case 'baixarPdf': compartilhar(true); break;
    case 'whatsTexto': whatsTexto(); break;
    case 'liberar': CTX.sb.rpc('pedido_liberar', { p_id: P.res.id }).then(q).then(function () { CTX.toast('Pedido liberado ✓ Indo para o Tiny…'); return CTX.sb.functions ? CTX.sb.functions.invoke('pedido-tiny', { body: { pedido_id: P.res.id } }).catch(function () { return null; }) : null; }).then(function () { abrirPedido(P.res.id); }).catch(function (x) { CTX.toast(x.message, true); }); break;
    case 'cancelar': if (confirm('Cancelar o pedido ' + cod(P.res) + '?')) CTX.sb.rpc('pedido_cancelar', { p_id: P.res.id }).then(q).then(function () { CTX.toast('Pedido cancelado'); telaLista(); }).catch(function (x) { CTX.toast(x.message, true); }); break;
    case 'filaDescartar': if (P.filaItem && confirm('Descartar este pedido guardado no celular? Ele não vai para o sistema.')) { tirarDaFila(P.filaItem.origem_local); CTX.toast('Descartado'); telaLista(); } break;
    case 'filaCorrigir': corrigirDaFila(P.filaItem); break;
    case 'editar': editarPedido(); break;
    case 'converter': editarPedido(); break;
    case 'converterFila': converterDaFila(); break;
    case 'catalogos': abrirCatalogos(); break;
    case 'precos': telaPrecos(); break;
    case 'tabelaPdf': exportarTabela(); break;
    case 'vendas': if (P.vendas && P.tela === 'venda') pintarVendas(); else telaVendas(); break;
    case 'salvarPrecos': salvarPrecos(); break;
    case 'condicoes': telaCondicoes(); break;
    case 'salvarCond': salvarCond(); break;
  }
}
function fecharMatriz0() { var o = document.getElementById('pdOv'); if (o) o.remove(); document.body.style.overflow = ''; }
function onInput(e) {
  var i = e.target;
  if (i.dataset && i.dataset.nv && P.nova) { P.nova.dados[i.dataset.nv] = i.value; return; }   // loja nova: guarda o que foi digitado
  if (!i.dataset || !i.dataset.pdi) return;
  setQtd(i.dataset.pdi, Number(i.value)); salvarLocal();
}
function onBlur(e) { if (e.target.dataset && e.target.dataset.pdi) pintarMatriz(); }

/* ---------- entrada ---------- */
/* ---------- v5.33 · catálogos (os mesmos do portal dos lojistas: portal_materiais) ---------- */
// Mandar no WhatsApp: o PDF vai pelo Compartilhar do celular; no computador, baixa. O que foi aberto uma vez fica no celular
// (o service worker guarda os arquivos do Storage pelo caminho) e funciona sem internet.
var SB_URL = 'https://lnihrsdpogrtoqodbmtu.supabase.co', LS_MAT = 'pd_materiais_v1';
function linkCelular(path) { return SB_URL + '/storage/v1/object/sign/portal/' + path + '?token=celular'; }
function chaveCelular(path) { return SB_URL + '/storage/v1/object/portal/' + path; }
function nomeCatalogo(x) { return String(x.path.split('/').pop() || 'catalogo.pdf').replace(/^\d+-/, ''); }
async function noCelular(lista) {
  var m = {}; try { var c = await caches.open('crm-indiao-fotos'); for (var i = 0; i < lista.length; i++) m[lista[i].id] = !!(await c.match(chaveCelular(lista[i].path))); } catch (e) { /* sem cache */ }
  return m;
}
async function arquivoCatalogo(x) {
  var url = null;
  if (online()) { try { url = q(await CTX.sb.storage.from('portal').createSignedUrl(x.path, 900)).signedUrl; } catch (e) { if (!erroRede(e)) throw e; } }
  var res = null;
  try { res = await fetch(url || linkCelular(x.path)); } catch (e) { res = null; }
  if (!res || !res.ok) throw new Error(url ? 'Não consegui baixar o catálogo. Tente de novo.' : 'Sem internet: este catálogo ainda não está guardado no celular. Abra uma vez com internet.');
  var b = await res.blob();
  return new File([b], nomeCatalogo(x), { type: 'application/pdf' });
}
function fecharCatalogos() { var o = document.getElementById('pdCat'); if (o) o.remove(); document.body.style.overflow = ''; }
export async function abrirCatalogos() {
  var lista = lsGet(LS_MAT, []);
  if (online()) { try { lista = q(await CTX.sb.from('portal_materiais').select('id,titulo,descricao,path,bytes').eq('ativo', true).order('ordem')) || []; lsSet(LS_MAT, lista); } catch (e) { if (!erroRede(e)) CTX.toast(e.message, true); } }
  var cel = await noCelular(lista), faltam = lista.filter(function (x) { return !cel[x.id]; }).length;
  fecharCatalogos();
  var ov = document.createElement('div'); ov.className = 'pd-ov'; ov.id = 'pdCat';
  ov.innerHTML = '<div class="pd-sh"><div class="hd"><div><b>Catálogos</b><small>Os mesmos da Área do Lojista · ' + lista.length + ' arquivo(s)</small></div><button class="x" data-cx aria-label="Fechar">×</button></div>' +
    '<div style="padding:0 16px 16px">' + (!lista.length ? '<div class="pd-empty">' + (online() ? 'Nenhum catálogo ativo no portal.' : 'Sem internet e sem cópia no celular. Abra com internet uma vez.') + '</div>' :
    lista.map(function (x) {
      return '<div class="pd-mat"><div class="t"><b>' + esc(x.titulo) + '</b><small>' + esc(x.descricao || '') + (x.bytes ? ' · ' + (x.bytes / 1048576).toFixed(1).replace('.', ',') + ' MB' : '') + (cel[x.id] ? ' · <span class="ok">no celular</span>' : '') + '</small></div>' +
        '<div class="a"><button class="pd-btn wa" data-cw="' + x.id + '">Mandar no WhatsApp</button><button class="pd-btn sec" data-cb="' + x.id + '">Baixar</button></div></div>';
    }).join('')) +
    (online() && faltam ? '<button class="pd-btn sec full" data-cg>Guardar os ' + faltam + ' no celular (para usar sem internet)</button>' : '') +
    '<p class="pd-mini">Catálogo novo entra pelo portal (Materiais). O que você mandar ou baixar uma vez fica guardado no celular.</p></div></div>';
  document.body.appendChild(ov); document.body.style.overflow = 'hidden';
  ov.addEventListener('click', async function (e) {
    if (e.target === ov || e.target.closest('[data-cx]')) return fecharCatalogos();
    var b = e.target.closest('[data-cw],[data-cb],[data-cg]'); if (!b || b.disabled) return;
    if (b.hasAttribute('data-cg')) {
      b.disabled = true; var n = 0;
      for (var i = 0; i < lista.length; i++) { if (cel[lista[i].id]) continue; b.textContent = 'Guardando ' + (++n) + ' de ' + faltam + '…'; try { await arquivoCatalogo(lista[i]); } catch (x) { /* segue */ } }
      CTX.toast('Catálogos guardados no celular ✓'); return abrirCatalogos();
    }
    var x = lista.filter(function (m) { return m.id === (b.dataset.cw || b.dataset.cb); })[0]; if (!x) return;
    var txt = b.textContent; b.disabled = true; b.textContent = 'Preparando…';
    try {
      var file = await arquivoCatalogo(x);
      var msg = 'Olá! Segue o ' + x.titulo + ' da Indião Store. Na Área do Lojista você vê a coleção, as fotos e os catálogos: ' + PORTAL;
      if (b.dataset.cb) { fecharPronto(); baixarBlob(file, file.name); }
      else entregarPdf(file, file.name, x.titulo, msg);
    } catch (err) { CTX.toast(err.message, true); }
    finally { b.disabled = false; b.textContent = txt; }
  });
}

export function initPedidos(ctx) {
  CTX = ctx;
  try { CTX.sb.from('perfis').select('nome,supervisor').then(function (r) { var eu = ((r && r.data) || []).filter(function (x) { return x.nome === (CTX.D() || {}).me; })[0]; P.sup = !!(eu && eu.supervisor); lsSet('pd_sup_v1', P.sup); if (P.sup) carregarVendedores(); }, function () { P.sup = lsGet('pd_sup_v1', false); }); } catch (e) { P.sup = lsGet('pd_sup_v1', false); }
  // v5.19: erro de rede vira aviso simples (o iPhone diz "Load failed")
  var t0 = ctx.toast; ctx.toast = function (m, err) { if (err && erroRede(m)) m = 'Sem internet agora. O que está guardado no celular continua funcionando.'; t0(m, err); };
  document.addEventListener('click', onClick);
  document.addEventListener('input', onInput);
  document.addEventListener('focusout', onBlur);
  window.addEventListener('online', function () { enviarFila(); if (P.tela) reabrir(); });
  window.addEventListener('offline', function () { if (P.tela && root()) reabrir(); });
  enviarFila();
  window.pdPrevia = function () { return P.res ? htmlPdf(P.res) : ''; };
  window.pdTabela = function () { return P.cat ? htmlTabela().join('') : ''; };   // conferência visual da tabela (teste)
}
function reabrir() {
  if (!root()) return;
  if (P.tela === 'produtos') telaProdutos(); else if (P.tela === 'revisar') telaRevisar(); else if (P.tela === 'lista') telaLista();
}
// v5.36: atalhos da aba Configurações do CRM (gestor): abre Preços de atacado, a lista "Aguardando liberação" ou a tabela em PDF
var IR = null;
export function irPedidos(onde) { IR = onde; }
export function abrirPedidos(novo) {
  if (!root()) return;
  if (IR) { var o = IR; IR = null; if (o === 'precos') return telaPrecos(); if (o === 'liberar') { P.filtro = 'liberar'; return telaLista(); } if (o === 'tabelaPdf') { telaLista(); return exportarTabela(); } }
  if (novo) { fecharMatriz0(); P.ped = null; P.loja = null; P.busca = ''; return telaLoja(); }   // v5.9: "+" do celular / Novo pedido da faixa lateral
  if (P.tela === 'produtos' && P.ped) return telaProdutos();
  if (P.tela === 'revisar' && P.ped) return telaRevisar();
  if (P.tela === 'loja') return telaLoja();
  if (P.tela === 'lojaNova') return telaLojaNova();   // re-render do app não derruba a escolha da loja
  telaLista();
}
export function podePedidos(papel) { return ['gestor', 'vendas', 'representante'].indexOf(papel) >= 0; }
