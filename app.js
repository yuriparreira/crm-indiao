// CRM Indião Store v3 — o painel do Apps Script (crm.html) portado para o Supabase, 16/11/2026.
// As telas, cartões, regras de alerta e roteiros são os do painel antigo; o que mudou é de onde vêm os dados:
// as funções google.script.run (CRM.gs) viraram funções do banco (crm_boot, crm_update_lead etc.).
// Novidades da v3: login por e-mail, aba Visitas (roteiros e prestação de contas) e "Nova loja" para os SDRs.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { initPedidos, abrirPedidos, podePedidos, abrirCatalogos, irPedidos } from './pedidos.js?v=5.46';
var VERSAO = '5.48';
var ICON_PAINEL = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></svg>';
var ICON_PED = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>';

var SUPABASE_URL = 'https://lnihrsdpogrtoqodbmtu.supabase.co';
var SUPABASE_KEY = 'sb_publishable_4IH9InQvatRxrUMX34yrZg_s8bzaEFS';
var sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });

var LOGADO = false;
var PED_OK = false;
// v5.6: títulos em aberto do Tiny por loja (crm_titulos_resumo), para o card de Clientes
var TIT = {};
function carregarTitulos() { return sb.rpc('crm_titulos_resumo').then(function (r) { if (!r.error && r.data) TIT = r.data; }).catch(function () { /* sem títulos */ }); }
function titTag(p) {
  var t = TIT[p.conta]; if (!t || !(Number(t.aberto) > 0)) return '';
  return Number(t.vencido) > 0 ? '<span class="pill" style="background:#9B1C1C;color:#fff">Devedor</span>' : '<span class="pill" style="background:#FBEEDB;color:#8A5200">Título em aberto</span>';
}
function devedor(p) { var t = TIT[p.conta]; return !!(t && Number(t.vencido) > 0); }
function titHtml(p) {
  var t = TIT[p.conta]; if (!t || !(Number(t.aberto) > 0)) return '';
  if (Number(t.vencido) > 0) return '<div class="cn t-red"><b>Devendo ' + money(t.vencido) + '</b> · vencido há ' + t.atraso + (t.atraso === 1 ? ' dia' : ' dias') + (Number(t.aberto) > Number(t.vencido) + 0.5 ? ' · ' + money(t.aberto) + ' em aberto no total' : '') + '</div>';
  return '<div class="cn t-muted">Títulos a vencer: ' + money(t.aberto) + (t.proximo ? ' · próximo em ' + br(t.proximo) : '') + '</div>';
}
// Dados do painel (mesmo formato do bootstrap antigo). Começa vazio até o login.
var ICON_PLUS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
var ICON_REF = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>';
var D = { me: '', admin: false, papel: '', today: new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }), status: [], pvStatus: [], sellers: [], origens: [], temps: [], motivos: [], ufs: [], fuTipos: [], leads: [], pv: [], prosp: null };

// Mesmas chamadas do painel antigo, agora no Supabase
var RPC = {
  crmReload: function () { return ['crm_boot', {}]; },
  crmUpdateLead: function (id, ch) { return ['crm_update_lead', { p_id: id, ch: ch }]; },
  crmUpdateProsp: function (id, ch) { return ['crm_update_prosp', { p_id: id, ch: ch }]; },
  crmUpdatePV: function (id, ch) { return ['crm_update_pv', { p_id: id, ch: ch }]; },
  crmAddLead: function (f) { return ['crm_add_lead', { f: f }]; },
  crmAddProsp: function (f) { return ['crm_add_prosp', { f: f }]; },
  crmHistory: function (id) { return ['crm_history', { p_id: id }]; }
};
function traduzErro(m) {
  m = String(m || '');
  if (/JWT|token/i.test(m)) return 'Sua sessão expirou. Recarregue a página e entre de novo.';
  if (/Failed to fetch|NetworkError|network|Load failed|Sem conexão/i.test(m)) return 'Sem conexão com a internet. Tente de novo.';
  if (/row-level security/i.test(m)) return 'Você não tem permissão para essa alteração.';
  if (/leads_um_aberto_por_conta/.test(m)) return 'Esta loja já tem um lead aberto.';
  return m;
}

/* ===================== painel (crm.html do Apps Script) ===================== */
var PENA = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 19.0 58.0"><path fill="currentColor" d="M16.5 0.4 L14.8 1.2 L12.4 3.0 L10.5 4.9 L8.7 7.2 L8.5 7.6 L9.3 9.0 L10.1 9.9 L9.9 10.1 L9.1 10.0 L7.5 9.3 L7.2 9.6 L5.8 12.4 L5.0 14.5 L6.2 16.2 L7.6 17.5 L7.3 17.6 L6.4 17.3 L4.4 16.1 L2.8 21.3 L4.0 23.0 L6.0 24.9 L6.0 25.1 L5.8 25.2 L4.2 24.8 L2.3 23.9 L1.9 25.6 L1.9 26.3 L1.7 26.7 L1.8 26.9 L1.3 29.6 L1.4 29.9 L2.7 31.8 L5.1 34.2 L4.7 34.3 L3.4 33.6 L1.1 31.7 L0.8 34.9 L5.0 39.0 L4.7 39.1 L0.7 37.2 L0.6 37.8 L4.8 40.7 L4.9 40.9 L4.8 41.0 L0.8 39.8 L0.5 39.9 L0.5 40.4 L5.0 42.9 L4.2 43.0 L3.7 42.8 L3.0 42.8 L0.5 42.3 L0.4 42.6 L0.7 43.0 L4.6 44.9 L5.1 45.3 L4.5 45.4 L0.5 44.8 L0.5 45.5 L4.7 47.4 L5.3 47.8 L4.6 47.9 L3.9 47.7 L3.5 47.8 L1.4 47.5 L0.5 47.5 L0.4 47.8 L0.5 48.1 L3.2 49.4 L4.8 49.9 L6.6 50.2 L6.8 51.7 L6.7 51.9 L7.5 57.5 L9.8 57.1 L9.2 53.4 L9.3 53.3 L9.1 52.7 L9.2 52.5 L9.0 51.8 L9.1 51.4 L8.9 50.3 L9.1 50.1 L10.7 49.9 L12.9 49.2 L14.9 48.2 L15.0 47.7 L12.9 47.7 L10.7 47.9 L10.6 47.7 L11.3 47.3 L15.3 45.8 L15.3 45.2 L14.1 45.2 L13.4 45.4 L13.0 45.3 L12.2 45.5 L11.8 45.4 L11.1 45.6 L10.9 45.4 L11.7 44.9 L15.7 43.2 L15.8 42.6 L14.8 42.6 L12.5 43.0 L12.3 42.9 L11.7 43.1 L11.1 43.0 L13.7 41.6 L16.0 40.6 L16.1 39.9 L14.2 40.3 L11.6 41.1 L11.3 41.0 L16.3 38.2 L16.4 37.5 L11.6 39.4 L11.4 39.2 L16.8 34.7 L17.0 32.7 L14.4 34.0 L11.6 34.8 L11.0 34.8 L10.8 34.6 L11.1 34.3 L14.9 32.4 L17.2 30.9 L17.3 30.6 L17.2 30.5 L17.4 29.7 L17.3 29.5 L17.5 28.7 L17.5 27.5 L17.9 24.4 L16.1 25.0 L13.9 25.5 L11.9 25.7 L11.7 25.5 L11.8 25.3 L15.6 23.2 L18.1 21.4 L18.4 16.6 L16.5 17.4 L14.8 17.9 L13.1 18.2 L12.9 18.0 L13.2 17.7 L14.6 17.1 L16.1 16.2 L17.3 15.3 L18.5 14.1 L18.4 10.6 L18.1 10.8 L18.0 10.7 L16.6 11.1 L14.8 11.1 L14.5 10.9 L14.8 10.5 L16.0 9.9 L17.1 9.1 L18.2 8.0 L18.4 7.6 L18.0 4.5 L18.1 4.4 L17.8 3.2 L17.9 3.1 L17.3 0.7 L14.5 6.2 L12.8 10.5 L11.5 14.6 L11.6 14.7 L11.4 15.4 L11.2 15.7 L11.3 15.8 L10.7 17.7 L10.8 17.8 L10.4 19.0 L10.5 19.1 L9.9 21.5 L10.0 21.6 L9.6 23.3 L9.0 27.8 L9.1 28.0 L8.9 28.7 L9.0 28.9 L8.8 29.8 L8.9 30.1 L8.7 31.1 L8.7 33.1 L8.5 34.4 L8.5 43.6 L8.8 46.9 L8.7 47.4 L8.9 48.4 L8.8 48.8 L9.0 50.1 L8.6 50.3 L6.8 50.3 L6.5 49.9 L6.6 49.2 L6.4 47.4 L6.4 38.9 L6.7 35.2 L6.6 34.8 L6.8 33.7 L6.7 33.4 L6.9 32.5 L6.8 32.2 L7.3 28.7 L7.3 27.7 L7.5 27.2 L7.4 27.0 L8.1 22.9 L8.3 22.4 L8.2 22.3 L9.3 17.6 L10.9 12.4 L12.8 7.5 L15.1 2.7Z"/></svg>';

var S = { tab: 'hoje', vend: 'Todos', q: '', closed: false, sheet: null, pmode: 'hoje', pmore: 0, foco: null, fst: '', reorgN: 6 };
// v4 (27/11/2026, aprovo do Yuri): fila do dia com limite, metas de nov–dez/26 e próximo passo padrão por etapa.
// As metas valem até o Sistema de Metas 2027 ser aprovado (depois vêm da tabela crm_metas, v4.1).
var LIMITE = { vendas: 12, sdr: 15 };
var METAS = { Pedro: { vendaMes: 8800, contatosDia: 12 }, Ian: { toquesDia: 15, qualifMes: 4 }, Lucas: { toquesDia: 15, qualifMes: 4 } };
var ACAO_ETAPA = { 'Novo': 'Fazer 1º contato', 'Em contato': 'Retomar conversa', 'Qualificado': 'Enviar catálogo', 'Catálogo enviado': 'Cobrar retorno do catálogo', 'Negociação': 'Fechar pedido', 'Nutrição': 'Retomar contato' };
var ST = {}, PST = {}, XST = {}, GANHO = 'Pedido fechado', PERDIDO = 'Perdido';
var PSK = {};

/* Cores de status na identidade Indião (a planilha continua com as dela) */
var BRAND_ST = {
  'Novo': ['#F6E3DC', '#A2452A'], 'Em contato': ['#ECE7E6', '#261915'], 'Qualificado': ['#E8DCD5', '#3A2822'],
  'Catálogo enviado': ['#DCCAC0', '#261915'], 'Negociação': ['#BD5535', '#FFFFFF'], 'Pedido fechado': ['#2F5D3A', '#FFFFFF'],
  'Nutrição': ['#E4E8DF', '#3E5530'], 'Perdido': ['#D1C9C9', '#261915'], 'Descartado': ['#F1EEEE', '#7D706B'],
  'Onboarding': ['#F6E3DC', '#A2452A'], 'Ativo': ['#2F5D3A', '#FFFFFF'], 'Recompra próxima': ['#FBEEDB', '#8A5200'],
  'Em risco': ['#F8E1DF', '#9B1C1C'], 'Inativo': ['#D1C9C9', '#261915'], 'Encerrado': ['#F1EEEE', '#7D706B']
};
var BRAND_PS = { ABORDAR: ['#FFFFFF', '#5F524D'], CADENCIA: ['#ECE7E6', '#261915'], RESPONDEU: ['#F6E3DC', '#A2452A'],
  SEM_RETORNO: ['#E9DFD9', '#5A463F'], SEM_INTERESSE: ['#D1C9C9', '#261915'], FORA: ['#F1EEEE', '#7D706B'],
  JA_LEAD: ['#E4E8DF', '#3E5530'], JA_CLIENTE: ['#E4E8DF', '#3E5530'], QUALIFICADO: ['#BD5535', '#FFFFFF'], CLIENTE: ['#2F5D3A', '#FFFFFF'] };

function indexLists() {
  ST = {}; PST = {}; XST = {}; PSK = {};
  D.status.forEach(function (s) { var b = BRAND_ST[s.s]; ST[s.s] = { s: s.s, t: s.t, bg: b ? b[0] : s.bg, fg: b ? b[1] : s.fg }; if (s.t === 'Ganho') GANHO = s.s; if (s.t === 'Perdido') PERDIDO = s.s; });
  D.pvStatus.forEach(function (s) { var b = BRAND_ST[s.s]; PST[s.s] = { s: s.s, bg: b ? b[0] : s.bg, fg: b ? b[1] : s.fg }; });
  if (D.prosp) {
    PSK = D.prosp.PS || {};
    Object.keys(PSK).forEach(function (k) { var b = BRAND_PS[k]; if (b) XST[PSK[k]] = { bg: b[0], fg: b[1] }; });
    D.prosp.status.forEach(function (s) { if (!XST[s.s]) XST[s.s] = { bg: s.bg, fg: s.fg }; XST[s.s].d = s.d; });
  }
}
indexLists();

/* ---------- utilidades ---------- */
var ICON = {
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8.5 8.5 0 0 1-12.6 7.4L3 21l1.6-5.2A8.5 8.5 0 1 1 21 12z"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
  ig: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  cols: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="7" rx="1.5"/></svg>',
  target: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/></svg>'
};
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function dU(iso) { var p = iso.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
function addDays(iso, n) { return new Date(dU(iso) + n * 864e5).toISOString().slice(0, 10); }
// Cadência conta dias úteis (sem sábado, domingo e feriados nacionais); pausas longas contam corrido e caem num dia útil
function diaUtil(iso) { var w = new Date(dU(iso)).getUTCDay(), f = (D.prosp && D.prosp.feriados) || []; return w !== 0 && w !== 6 && f.indexOf(iso) < 0 && f.indexOf(iso.slice(5)) < 0; }
function proxUtil(iso) { while (!diaUtil(iso)) iso = addDays(iso, 1); return iso; }
function addUteis(iso, n) { var k = 0; while (k < n) { iso = addDays(iso, 1); if (diaUtil(iso)) k++; } return iso; }
function dataToque(iso, n) { return n >= 30 ? proxUtil(addDays(iso, n)) : addUteis(iso, n); }
function days(a, b) { return Math.round((dU(b) - dU(a)) / 864e5); }
function br(iso) { if (!iso) return ''; var p = iso.split('-'); return p[2] + '/' + p[1]; }
function msIso(ms) { var d = new Date(ms); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function rel(iso) {
  if (!iso) return '';
  var n = days(D.today, iso);
  if (n === 0) return 'hoje'; if (n === 1) return 'amanhã'; if (n === -1) return 'ontem';
  if (n > 1 && n < 7) return 'em ' + n + ' dias';
  if (n < -1) return 'há ' + (-n) + ' dias';
  return br(iso);
}
function money(v) { return v === '' || v == null ? '' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }); }
function first(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }
function digits(p) { return String(p || '').replace(/\D/g, ''); }
// v5.37: a mensagem sai em nome de quem está logado (o Gestor genérico não assina); no playbook vale o placeholder [seu nome]
function euSou(resp) { var r = String(resp || '').trim(); if (/^\[/.test(r)) return r; var me = D.me && D.me !== 'Gestor' ? D.me : ''; return me || r; }
function waUrl(phone, msg) {
  var d = digits(phone); if (d.length < 10) return '';
  if (d.length <= 11) d = '55' + d;
  return 'https://wa.me/' + d + (msg ? '?text=' + encodeURIComponent(msg) : '');
}
function waLead(phone, nome, resp) {
  var eu = euSou(resp);
  return waUrl(phone, 'Oi' + (first(nome) ? ', ' + first(nome) : '') + '! Tudo bem? ' + (eu ? 'Aqui é ' + eu + ', da Indião Store.' : 'Aqui é da Indião Store.'));
}
function mapUrl(nome, cidade, uf) { var q = [nome, cidade, uf].filter(Boolean).join(' '); return q ? 'https://www.google.com/maps/search/' + encodeURIComponent(q) : ''; }
// Instagram direto no perfil (instagram.com/perfil); sem perfil conhecido, o botão não aparece
function igFind(insta) { return igUrl(insta); }
function quick(wa, ig, map, dataAttr) {
  return '<div class="qa">' + (wa ? '<a class="qb w" href="' + wa + '" target="_blank" rel="noopener" ' + dataAttr + '>' + ICON.chat + '<span>WhatsApp</span></a>' : '') +
    (ig ? '<a class="qb i" href="' + ig + '" target="_blank" rel="noopener">' + ICON.ig + '<span>Instagram</span></a>' : '') +
    (map ? '<a class="qb" href="' + map + '" target="_blank" rel="noopener">' + ICON.pin + '<span>Mapa</span></a>' : '') + '</div>';
}
function igUrl(h) { h = String(h || '').replace(/^@/, '').trim(); return h ? 'https://instagram.com/' + encodeURIComponent(h) : ''; }
function pill(st, map) { var s = (map || ST)[st] || { bg: '#F1EEEE', fg: '#5F524D' }; return st ? '<span class="pill" style="background:' + s.bg + ';color:' + s.fg + (s.bg === '#FFFFFF' ? ';border-color:#D1C9C9' : '') + '">' + esc(st) + '</span>' : ''; }
function sev(a) { return !a ? 9 : a.c === 'red' ? 0 : a.c === 'orange' ? 1 : a.c === 'yellow' ? 2 : 3; }
function penaSvg(cls) { return PENA.replace('<svg ', '<svg class="pena ' + (cls || '') + '" '); }
function toast(msg, err) {
  var t = document.getElementById('toast'); t.textContent = msg; t.className = 'show' + (err ? ' err' : '');
  clearTimeout(toast.h); toast.h = setTimeout(function () { t.className = ''; }, err ? 5000 : 2800);
}
// Antes: google.script.run (CRM.gs). Agora: funções do Supabase com as mesmas regras
function call(fn) {
  var args = [].slice.call(arguments, 1), m = RPC[fn].apply(null, args);
  return sb.rpc(m[0], m[1]).then(function (r) {
    if (r.error) throw new Error(traduzErro(r.error.message));
    return r.data;
  }, function (e) { throw new Error(traduzErro(e && e.message)); });
}

/* ---------- regras de alerta (iguais às da planilha) ---------- */
function leadAlert(l) {
  if (l.tipo !== 'Aberto') return null;
  if (l.status === 'Novo') {
    var h = l.entrada ? (Date.now() - l.entrada) / 36e5 : 0;
    return h > 24 ? { c: 'red', t: 'Sem 1º contato · chegou ' + rel(msIso(l.entrada)) } : { c: 'orange', t: 'Lead novo · responder' };
  }
  if (!l.dataAcao) return { c: 'yellow', t: 'Definir próximo passo' };
  if (l.dataAcao < D.today) return { c: 'red', t: (l.acao || 'Ação') + ' · atrasada (' + rel(l.dataAcao) + ')' };
  if (l.dataAcao === D.today) return { c: 'orange', t: (l.acao || 'Ação') + ' · hoje' };
  return { c: '', t: (l.acao || 'Próximo passo') + ' · ' + rel(l.dataAcao) };
}
function semCompra(p) { return p.ultPed ? days(p.ultPed, D.today) : null; }
// Crédito por vendedor (ERP): o valor do mês só vale se a linha foi atualizada neste mês
function noMes(p, k) { return String(p.atualERP || '').slice(0, 7) === String(D.today).slice(0, 7) ? (Number(p[k]) || 0) : 0; }
function soma(arr, f) { return arr.reduce(function (s, p) { return s + (f(p) || 0); }, 0); }
function pvShareNote(p) {
  if (!p.nPed || !p.total || p.vendTotal === '' || p.vendTotal == null) return '';
  var v = Number(p.vendTotal) || 0, quem = veEquipe() && !mesmoNome(p.vend, D.me) ? esc(p.vend) : 'você', m = noMes(p, 'vendMes');
  var txt = v >= p.total - 0.5 ? 'Todos os pedidos desta loja foram vendidos por ' + quem + ' (' + money(v) + ').'
    : 'Vendido por ' + quem + ': <b>' + money(v) + '</b> de ' + money(p.total) + '. O resto foi vendido por outra pessoa ou está sem vendedor no Tiny.';
  return '<div class="note">' + txt + (m ? ' Este mês: ' + money(m) + '.' : '') + '</div>';
}
function pvShare(p) {
  if (!p.nPed || !p.total || p.vendTotal === '' || p.vendTotal == null) return '';
  var v = Number(p.vendTotal) || 0, q = veEquipe() && !mesmoNome(p.vend, D.me) ? ' por ' + p.vend : ' seu';
  if (v >= p.total - 0.5) return 'tudo' + q;
  return v ? money(v) + q : 'nada' + q;
}
function pvAlert(p) {
  if (p.status === 'Encerrado') return null;
  var ds = semCompra(p);
  if (!p.proxFU) return { c: 'yellow', t: 'Agendar follow-up' };
  if (p.proxFU < D.today) return { c: 'red', t: (p.tipoFU || 'Follow-up') + ' · atrasado (' + rel(p.proxFU) + ')' };
  if (p.proxFU === D.today) return { c: 'orange', t: (p.tipoFU || 'Follow-up') + ' · hoje' };
  if (ds > 90) return { c: 'red', t: 'Sem comprar há ' + ds + ' dias' };
  if (ds > 60) return { c: 'yellow', t: 'Sem comprar há ' + ds + ' dias' };
  return { c: '', t: (p.tipoFU || 'Follow-up') + ' · ' + rel(p.proxFU) };
}
function xAlert(x) {
  var st = x.status;
  if (x.proxPasso === 'Retorno solicitado' && x.prox && st !== PSK.QUALIFICADO && st !== PSK.CLIENTE) {
    if (x.prox < D.today) return { c: 'red', t: 'Retorno combinado · atrasado (' + rel(x.prox) + ')' };
    if (x.prox === D.today) return { c: 'orange', t: 'Retorno combinado · hoje' };
    return { c: '', t: 'Retorno combinado · ' + rel(x.prox) + ' (' + br(x.prox) + ')' };
  }
  if (st === PSK.RESPONDEU) {
    var d = x.ultToque ? days(x.ultToque, D.today) : 0;
    return { c: d > 2 ? 'red' : 'orange', t: 'Qualificar e passar ao ' + (D.prosp.closer || 'closer') + (d > 2 ? ' (respondeu há ' + d + ' dias)' : '') };
  }
  if (st === PSK.CADENCIA || st === PSK.SEM_RETORNO) {
    var passo = x.proxPasso || 'Próximo toque';
    if (!x.prox) return { c: 'yellow', t: 'Agendar próximo toque' };
    if (x.prox < D.today) return { c: 'red', t: passo + ' · atrasado (' + rel(x.prox) + ')' };
    if (x.prox === D.today) return { c: 'orange', t: passo + ' · hoje' };
    return { c: '', t: passo + ' · ' + rel(x.prox) };
  }
  if (st === PSK.ABORDAR || !st) return { c: '', t: 'Nova · começar pelo 1º WhatsApp' };
  if (st === PSK.QUALIFICADO) return { c: '', t: 'Com o ' + (D.prosp.closer || 'closer') + (x.lead ? ' · ' + x.lead : '') };
  return null;
}

/* ---------- playbook e roteiros de mensagem ---------- */
var PB_TXT = [];
function copyTxt(t) {
  var fb = function () {
    var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('Mensagem copiada ✓'); } catch (e) { toast('Não consegui copiar. Selecione o texto e copie.', true); }
    document.body.removeChild(ta);
  };
  try { navigator.clipboard.writeText(t).then(function () { toast('Mensagem copiada ✓'); }, fb); } catch (e) { fb(); }
}
function openPlaybook() {
  F = { id: 'playbook' }; S.sheet = { type: 'pb' };
  var x = { resp: D.admin ? '[seu nome]' : D.me, loja: '[nome da loja]', cidade: '[cidade]' };
  var closer = (D.prosp && D.prosp.closer) || 'closer';
  var et = (D.prosp && D.prosp.etapas) || [];
  var prox = function (e) { var r = et.filter(function (z) { return z.e === e; })[0]; return r && r.prox ? ' · depois: ' + r.prox + ' em ' + r.dias + (r.dias === 1 ? ' dia útil' : r.dias < 30 ? ' dias úteis' : ' dias') : ''; };
  var itens = [
    ['D0 WhatsApp', 'Primeiro toque, para lojas novas da fila.', 'D0 WhatsApp'],
    ['D2 WhatsApp', 'Lembrete curto, se a loja não respondeu ao D0.', 'D2 WhatsApp'],
    ['D4 Instagram', 'Direct no perfil da loja (o botão Instagram abre o perfil).', 'D4 Instagram'],
    ['D7 Ligação', 'Ligação para o telefone da loja. Peça o decisor.', 'D7 Ligação'],
    ['D10 WhatsApp', 'Última tentativa, sem insistir.', 'D10 WhatsApp'],
    ['D14 Encerramento', 'Encerra a cadência com a porta aberta.', 'D14 Encerramento'],
    ['Reativação', 'Para lojas que não responderam, depois da pausa de 60 dias.', 'Reativação'],
    ['Retorno combinado', 'Quando a loja pediu para falar numa data.', 'Retorno solicitado'],
    ['Respondeu → qualificar', 'A loja respondeu com interesse. Colete o que o ' + closer + ' precisa para fechar.', 'qualif'],
    ['Lead do site (cadastro de lojista)', 'Primeiro contato com quem preencheu o formulário de lojistas.', 'site']
  ];
  PB_TXT = itens.map(function (it) { return roteiro(x, it[2]); });
  var url = D.prosp && D.prosp.playbook;
  var h = head('Playbook e roteiros', 'Abertura e qualificação de lojistas') + '<div class="pb">' +
    (url ? '<a class="btn dark" style="display:block;text-align:center;text-decoration:none" href="' + esc(url) + '" target="_blank" rel="noopener">📘 Abrir o playbook completo (PDF)</a>' : '') +
    '<div class="lbl">Regras do jogo</div><ul style="margin:0;padding-left:18px;font-size:14px;color:var(--brown3);line-height:1.5">' +
    '<li>Quem abre o contato desperta interesse, oferece o catálogo e qualifica. <b>Condições comerciais ficam com o ' + esc(closer) + '.</b></li>' +
    '<li>Só diga o que é verdade: a loja foi escolhida numa busca por lojas country da região.</li>' +
    '<li>Um toque por vez, na ordem da cadência. Depois de cada toque, registre no CRM: o próximo passo é agendado sozinho.</li>' +
    '<li>Respondeu? Qualifique (decisor, CNPJ, marcas, época de compra) e use "Passar para o ' + esc(closer) + '".</li>' +
    '<li>Na ficha da loja, o botão WhatsApp já abre com a mensagem da etapa e o nome da loja preenchidos.</li></ul>' +
    '<div class="lbl">Roteiros <small>troque o que está entre colchetes</small></div>' +
    itens.map(function (it, i) {
      return '<div class="rt"><h3>' + esc(it[0]) + '</h3><p class="quando">' + esc(it[1]) + esc(prox(it[2])) + '</p>' +
        '<div class="script">' + esc(PB_TXT[i]) + '</div><button class="cp" data-act="copy" data-i="' + i + '">Copiar texto</button></div>';
    }).join('') +
    '<div class="rt"><h3>Perguntas de qualificação</h3><p class="quando">O que precisa estar preenchido antes de passar ao ' + esc(closer) + '.</p>' +
    '<ul><li><b>Decisor:</b> quem decide as compras (nome) *</li><li><b>CNPJ</b> da loja *</li><li><b>Marcas</b> que trabalha hoje</li><li><b>Público</b> (feminino, masculino, infantil, peão de rodeio…)</li><li><b>Época de compra</b> (quando costuma fazer pedidos)</li></ul></div>' +
    '</div>';
  openSheet(h);
}

/* ---------- painel do gestor (só o link de gestor vê) ---------- */
function pct(a, b) { return b ? Math.round(100 * a / b) + '%' : '—'; }
function nf(v) { return Number(v || 0).toLocaleString('pt-BR'); }
function barRows(rows, opt) {
  opt = opt || {};
  var max = Math.max.apply(null, rows.map(function (r) { return r[1]; }).concat([1]));
  return '<div class="bars">' + rows.map(function (r) {
    return '<div class="br" title="' + esc(r[0] + ': ' + r[1] + (r[2] ? ' · ' + r[2] : '')) + '"><span>' + esc(r[0]) + '</span>' +
      '<div class="pbar' + (opt.ok ? ' ok' : '') + '"><i style="width:' + Math.max(r[1] ? 2 : 0, Math.round(100 * r[1] / max)) + '%"></i></div>' +
      '<em><b style="color:var(--brown)">' + nf(r[1]) + '</b>' + (r[2] ? ' · ' + esc(r[2]) : '') + '</em></div>';
  }).join('') + '</div>';
}
function viewPainel() {
  var hoje = D.today, mes = hoje.slice(0, 7), sem7 = addDays(hoje, -6);
  var L = D.leads, P = D.pv, X = D.prosp ? D.prosp.rows : [];
  var mesDe = function (ms) { return ms ? msIso(ms).slice(0, 7) === mes : false; };
  var pessoas = D.sellers.slice();
  if (L.some(function (l) { return !l.resp && l.tipo === 'Aberto'; })) pessoas.push('');

  // ---- números gerais
  var abertos = L.filter(function (l) { return l.tipo === 'Aberto'; });
  var ganhos = L.filter(function (l) { return l.tipo === 'Ganho'; }), perdidos = L.filter(function (l) { return l.tipo === 'Perdido'; });
  var ganhosMes = ganhos.filter(function (l) { return mesDe(l.mudStatus); });
  var entradasMes = L.filter(function (l) { return mesDe(l.entrada); });
  var rec = soma(P, function (p) { return Number(p.total); }), recMes = soma(P, function (p) { return noMes(p, 'mesTotal'); });
  var sdrs = (D.prosp && D.prosp.sdrs) || [], meta = (D.prosp && D.prosp.meta) || 40;
  var toquesHoje = X.filter(function (x) { return x.ultToque === hoje; }).length;
  var vermelhos = L.filter(function (l) { return (leadAlert(l) || {}).c === 'red'; }).length + P.filter(function (p) { return (pvAlert(p) || {}).c === 'red'; }).length +
    X.filter(function (x) { return (xAlert(x) || {}).c === 'red'; }).length;
  var kpi = function (v, t, i) { return '<div class="kpi"><b>' + v + '</b><span>' + t + '</span>' + (i ? '<i>' + i + '</i>' : '') + '</div>'; };
  var out = '<h1>Painel do gestor</h1><div class="date">Visão geral da equipe · ' + new Date(dU(hoje) + 12 * 36e5).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }) + '</div>' +
    '<div class="kpis">' +
    kpi(rec ? money(rec) : '—', 'Receita dos clientes (ERP)', recMes ? money(recMes) + ' este mês' : 'nada este mês ainda') +
    kpi(nf(abertos.length), 'Leads em aberto', entradasMes.length + ' entraram este mês') +
    kpi(nf(ganhosMes.length), 'Pedidos fechados no mês', 'conversão geral ' + pct(ganhos.length, ganhos.length + perdidos.length)) +
    kpi(nf(toquesHoje), 'Toques de prospecção hoje', 'meta da equipe ' + nf(meta * sdrs.length)) +
    '</div>';

  // ---- v4.2 · alerta: dias sem lead do formulário do site (/b2b → Edge Function lead-b2b). Aprovado pelo Yuri em 27/11.
  var SITE_DIAS = 5;
  var ultSite = L.reduce(function (m, l) { return l.entrada && /^site\b|LP B2B/i.test(l.origem || '') && l.entrada > m ? l.entrada : m; }, 0);
  var diasSite = ultSite ? Math.round((dU(hoje) - dU(msIso(ultSite))) / 864e5) : null;
  if (diasSite === null || diasSite >= SITE_DIAS)
    out += '<section class="pc full" style="border-left:4px solid var(--late)"><div class="lbl" style="color:var(--late)">⚠️ Formulário do site sem leads</div>' +
      '<p style="margin:4px 0 0">' + (diasSite === null ? 'Nenhum lead do formulário /b2b registrado.' : 'Nenhum lead do formulário /b2b há <b>' + diasSite + ' dias</b> (último em ' + msIso(ultSite).split('-').reverse().join('/') + ').') +
      ' Confira se o formulário está funcionando e se há campanha B2B no ar.</p></section>';
  // v5.48 (Yuri, 11/12): aviso quando a sincronização diária Tiny -> CRM falha (crm_sync_status, só gestor)
  out += '<div id="syncAviso"></div>';
  setTimeout(carregarSyncAviso, 0);

  // ---- precisa de atenção
  var att = [];
  L.forEach(function (l) { var a = leadAlert(l); if (a && a.c === 'red') att.push({ o: 0, k: 'Lead', id: 'data-lead="' + esc(l.id) + '"', n: l.loja || l.nome, q: l.resp || 'sem responsável', t: a.t }); });
  X.forEach(function (x) { var a = xAlert(x); if (x.status === PSK.RESPONDEU && a && a.c === 'red') att.push({ o: 1, k: 'Prospecção', id: 'data-x="' + esc(x.id) + '"', n: x.loja, q: x.resp || '—', t: a.t }); });
  P.forEach(function (p) { var a = pvAlert(p); if (a && a.c === 'red') att.push({ o: 2, k: 'Cliente', id: 'data-pv="' + esc(p.id) + '"', n: p.cliente, q: p.vend, t: a.t }); });
  att.sort(function (a, b) { return a.o - b.o; });

  // ---- equipe (vendas)
  var eq = pessoas.map(function (s) {
    var mineL = L.filter(function (l) { return (l.resp || '') === s; }), mineP = P.filter(function (p) { return p.vend === s; });
    var g = mineL.filter(function (l) { return l.tipo === 'Ganho'; }).length, pe = mineL.filter(function (l) { return l.tipo === 'Perdido'; }).length;
    return {
      s: s || 'Sem responsável',
      ab: mineL.filter(function (l) { return l.tipo === 'Aberto'; }).length,
      novo: mineL.filter(function (l) { return (leadAlert(l) || {}).t && l.status === 'Novo' && (leadAlert(l) || {}).c === 'red'; }).length,
      atr: mineL.filter(function (l) { return l.tipo === 'Aberto' && l.dataAcao && l.dataAcao < hoje; }).length,
      pot: soma(mineL.filter(function (l) { return l.tipo === 'Aberto'; }), function (l) { return Number(l.potencial); }),
      gm: mineL.filter(function (l) { return l.tipo === 'Ganho' && mesDe(l.mudStatus); }).length,
      g: g, conv: pct(g, g + pe),
      vend: soma(mineP, function (p) { return Number(p.vendTotal); }), vendMes: soma(mineP, function (p) { return noMes(p, 'vendMes'); }),
      cli: mineP.filter(function (p) { return p.status !== 'Encerrado'; }).length,
      cliA: mineP.filter(function (p) { return (pvAlert(p) || {}).c === 'red'; }).length
    };
  });
  var tot = function (k) { return soma(eq, function (r) { return r[k]; }); };
  var td = function (v, bad) { return '<td' + (bad && v ? ' class="bad"' : !v ? ' class="mu"' : '') + '>' + v + '</td>'; };
  var tEq = '<div class="tw"><table class="pt"><thead><tr><th>Vendedor</th><th>Leads abertos</th><th>Novos parados +24h</th><th>Ações atrasadas</th><th>Potencial aberto</th><th>Fechados no mês</th><th>Conversão</th><th>Vendido (ERP)</th><th>Vendido no mês</th><th>Clientes ativos</th><th>Clientes em alerta</th></tr></thead><tbody>' +
    eq.map(function (r) { return '<tr><td>' + esc(r.s) + '</td>' + td(r.ab) + td(r.novo, 1) + td(r.atr, 1) + td(r.pot ? money(r.pot) : 0) + td(r.gm) + '<td>' + r.conv + '</td>' + td(r.vend ? money(r.vend) : 0) + td(r.vendMes ? money(r.vendMes) : 0) + td(r.cli) + td(r.cliA, 1) + '</tr>'; }).join('') +
    '<tr class="tot"><td>Equipe</td><td>' + tot('ab') + '</td><td>' + tot('novo') + '</td><td>' + tot('atr') + '</td><td>' + (tot('pot') ? money(tot('pot')) : '—') + '</td><td>' + tot('gm') + '</td><td>' + pct(ganhos.length, ganhos.length + perdidos.length) + '</td><td>' + money(tot('vend')) + '</td><td>' + money(tot('vendMes')) + '</td><td>' + tot('cli') + '</td><td>' + tot('cliA') + '</td></tr>' +
    '</tbody></table></div>';

  // ---- placar da prospecção
  var tPl = '';
  if (D.prosp) {
    var pl = sdrs.map(function (s) {
      var m = X.filter(function (x) { return x.resp === s; });
      var c = function (st) { return m.filter(function (x) { return x.status === st; }).length; };
      var ab = m.length - c(PSK.ABORDAR) - c(PSK.FORA) - c(PSK.JA_LEAD) - c(PSK.JA_CLIENTE);
      var resp = c(PSK.RESPONDEU) + c(PSK.QUALIFICADO) + c(PSK.CLIENTE), qual = c(PSK.QUALIFICADO) + c(PSK.CLIENTE);
      return {
        s: s, hoje: m.filter(function (x) { return x.ultToque === hoje; }).length,
        sem: m.filter(function (x) { return x.ultToque && x.ultToque >= sem7; }).length,
        agir: m.filter(function (x) { var a = xAlert(x); return a && (a.c === 'red' || a.c === 'orange'); }).length,
        fila: c(PSK.ABORDAR), ab: ab, resp: resp, qual: qual, cli: c(PSK.CLIENTE)
      };
    });
    var ptot = function (k) { return soma(pl, function (r) { return r[k]; }); };
    var metaCell = function (v, m) { return '<td><span class="mtr"><span class="pbar ok" style="display:block"><i style="width:' + Math.min(100, Math.round(100 * v / (m || 1))) + '%"></i></span>' + v + '/' + m + '</span></td>'; };
    tPl = '<div class="tw"><table class="pt"><thead><tr><th>SDR</th><th>Toques hoje</th><th>Lojas tocadas 7 dias</th><th>Para agir hoje</th><th>Fila nova</th><th>Abordadas</th><th>Responderam</th><th>Qualificadas → ' + esc(D.prosp.closer || 'closer') + '</th><th>Viraram cliente</th><th>Taxa de resposta</th><th>Taxa de qualificação</th></tr></thead><tbody>' +
      pl.map(function (r) { return '<tr><td>' + esc(r.s) + '</td>' + metaCell(r.hoje, meta) + td(r.sem) + td(r.agir, 1) + td(r.fila) + td(r.ab) + td(r.resp) + td(r.qual) + td(r.cli) + '<td>' + pct(r.resp, r.ab) + '</td><td>' + pct(r.qual, r.resp) + '</td></tr>'; }).join('') +
      '<tr class="tot"><td>Equipe</td>' + metaCell(ptot('hoje'), meta * pl.length) + '<td>' + ptot('sem') + '</td><td>' + ptot('agir') + '</td><td>' + ptot('fila') + '</td><td>' + ptot('ab') + '</td><td>' + ptot('resp') + '</td><td>' + ptot('qual') + '</td><td>' + ptot('cli') + '</td><td>' + pct(ptot('resp'), ptot('ab')) + '</td><td>' + pct(ptot('qual'), ptot('resp')) + '</td></tr>' +
      '</tbody></table></div>';
  }

  // ---- funil, origem, perdas, entradas, pós-venda
  var porStatus = D.status.map(function (st) { return [st.s, L.filter(function (l) { return l.status === st.s; }).length, st.t === 'Aberto' ? '' : st.t.toLowerCase()]; }).filter(function (r) { return r[1]; });
  var orig = {};
  L.forEach(function (l) { var o = l.origem || 'Sem origem'; orig[o] = orig[o] || [0, 0, 0]; orig[o][0]++; if (l.tipo === 'Ganho') orig[o][1]++; if (l.tipo === 'Perdido') orig[o][2]++; });
  var porOrig = Object.keys(orig).sort(function (a, b) { return orig[b][0] - orig[a][0]; }).map(function (o) { return [o, orig[o][0], orig[o][1] + ' fechado' + (orig[o][1] === 1 ? '' : 's') + ' (' + pct(orig[o][1], orig[o][1] + orig[o][2]) + ')']; });
  var mot = {};
  perdidos.forEach(function (l) { var m = l.motivo || 'Sem motivo informado'; mot[m] = (mot[m] || 0) + 1; });
  var porMot = Object.keys(mot).sort(function (a, b) { return mot[b] - mot[a]; }).map(function (m) { return [m, mot[m], pct(mot[m], perdidos.length)]; });
  var seg = addDays(hoje, -((new Date(dU(hoje)).getUTCDay() + 6) % 7)), semanas = [];
  for (var i = 7; i >= 0; i--) {
    var ini = addDays(seg, -7 * i), fim = addDays(ini, 7);
    semanas.push([ini, L.filter(function (l) { var d = l.entrada ? msIso(l.entrada) : ''; return d >= ini && d < fim; }).length]);
  }
  var smax = Math.max.apply(null, semanas.map(function (w) { return w[1]; }).concat([1]));
  var vb = '<div class="vbars">' + semanas.map(function (w) { return '<div class="vb" title="' + esc('Semana de ' + br(w[0]) + ': ' + w[1] + ' leads') + '"><b>' + w[1] + '</b><i style="height:' + Math.round(96 * w[1] / smax) + 'px"></i><small>' + br(w[0]) + '</small></div>'; }).join('') + '</div>';
  var porPV = D.pvStatus.map(function (st) { return [st.s, P.filter(function (p) { return p.status === st.s; }).length]; }).filter(function (r) { return r[1]; });
  var nPed = soma(P, function (p) { return Number(p.nPed); });
  var fuAtr = P.filter(function (p) { return p.status !== 'Encerrado' && p.proxFU && p.proxFU < hoje; }).length;
  var sem60 = P.filter(function (p) { var d = semCompra(p); return p.status !== 'Encerrado' && d != null && d > 60; }).length;
  var outros = rec - soma(P, function (p) { return Number(p.vendTotal); });

  out += '<div class="pn" style="margin-bottom:16px">' + placarEquipe() + '</div>';
  out += '<button class="cfg-atalho" data-tab="config">' + ICON_CFG + '<span><b>Configurações</b><small>Acessos da equipe, metas, preços, integrações e exportações</small></span><span class="ch">›</span></button>';
  out += '<div class="pn">' +
    '<section class="pc full"><div class="lbl">Precisa de atenção agora <span class="n" style="color:var(--late)">' + att.length + '</span></div>' +
    '<p class="hint">Leads novos sem resposta há mais de 24h, ações atrasadas, lojas que responderam e ainda não foram qualificadas e clientes com follow-up atrasado. Toque para abrir.</p>' +
    (att.length ? '<div class="att">' + att.slice(0, 12).map(function (a) { return '<a ' + a.id + '><span class="k">' + a.k + '</span><b>' + esc(a.n) + ' · ' + esc(a.q) + '</b><small>' + esc(a.t) + '</small></a>'; }).join('') + '</div>' +
      (att.length > 12 ? '<p class="hint" style="margin:8px 0 0">+ ' + (att.length - 12) + ' itens. Use o filtro de vendedor nas abas para ver todos.</p>' : '') : '<p class="hint" style="margin:0">Nada atrasado. 👏</p>') + '</section>' +
    '<section class="pc full"><div class="lbl">Equipe · vendas e carteira</div><p class="hint">Vendido = pedidos no Olist Tiny com o vendedor no pedido. Conversão = fechados ÷ (fechados + perdidos).</p>' + tEq + '</section>' +
    (tPl ? '<section class="pc full"><div class="lbl">Placar da prospecção</div><p class="hint">Meta de ' + meta + ' toques por dia por pessoa. "Lojas tocadas" conta cada loja uma vez pelo último toque.</p>' + tPl + '</section>' : '') +
    '<section class="pc"><div class="lbl">Funil por status</div><p class="hint">Todos os leads do CRM.</p>' + barRows(porStatus) + '</section>' +
    '<section class="pc"><div class="lbl">Entradas por semana</div><p class="hint">Leads novos nas últimas 8 semanas (semana começa na segunda).</p>' + vb + '</section>' +
    '<section class="pc"><div class="lbl">Origem dos leads</div><p class="hint">Quantos entraram por canal e quantos fecharam.</p>' + barRows(porOrig) + '</section>' +
    '<section class="pc"><div class="lbl">Motivos de perda</div><p class="hint">' + perdidos.length + ' leads perdidos.</p>' + (porMot.length ? barRows(porMot) : '<p class="hint">Nenhum lead perdido.</p>') + '</section>' +
    '<section class="pc full"><div class="lbl">Pós-venda</div>' +
    '<div class="kpis" style="margin:6px 0 14px">' + kpi(nf(P.length), 'Clientes na carteira', P.filter(function (p) { return p.status !== 'Encerrado'; }).length + ' ativos ou em acompanhamento') +
    kpi(nPed ? money(rec / nPed) : '—', 'Ticket médio por pedido', nf(nPed) + ' pedidos no ERP') + kpi(nf(fuAtr), 'Follow-ups atrasados', '') + kpi(nf(sem60), 'Sem comprar há +60 dias', '') + '</div>' +
    barRows(porPV) +
    (outros > 0.5 ? '<p class="hint" style="margin:10px 0 0">' + money(outros) + ' da receita dos clientes foi vendida por outras pessoas ou está sem vendedor no Tiny.</p>' : '') + '</section>' +
    '</div>';
  out += '<div class="pn" style="margin-top:16px"><section class="pc full" id="convVis"><div class="lbl">Visitas de campo · 1º pedido em até 60 dias</div><p class="hint">Carregando…</p></section></div>';
  // v5.47 (etapa 3b do PDV, Yuri 09/12): vendas dos shows e comissão do Lucas e do Ian (só sobre as próprias vendas), lidas do Supabase (pdv_painel, só gestor)
  out += '<div class="pn" style="margin-top:16px"><section class="pc full" id="pdvShows"><div class="lbl">Shows e eventos (PDV)</div><p class="hint">Carregando…</p></section></div>';
  setTimeout(carregarConvVis, 0);
  setTimeout(carregarPdvShows, 0);
  return out;
}

/* ---------- v5.48 · aviso de falha da sincronização Tiny -> CRM ---------- */
async function carregarSyncAviso() {
  var el = document.getElementById('syncAviso'); if (!el) return;
  try {
    var s = q(await sb.rpc('crm_sync_status'));
    if (!s) return;
    var ok = s.ultimo_ok ? new Date(s.ultimo_ok) : null, u = s.ultima || {};
    var falhou = u.inicio && (u.erro || !u.fim) && (!ok || new Date(u.inicio) > ok) && (u.fim || Date.now() - new Date(u.inicio) > 15 * 60000);
    var atrasado = !ok || Date.now() - ok > 26 * 36e5;
    if (!falhou && !atrasado) return;
    var dh = function (d) { return d ? new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'; };
    el.innerHTML = '<section class="pc full" style="border-left:4px solid var(--late)"><div class="lbl" style="color:var(--late)">⚠️ Sincronização com o Tiny com problema</div>' +
      '<p style="margin:4px 0 0">' + (falhou ? '<span title="' + esc(u.erro || '') + '">A última leitura das notas do Tiny (' + dh(u.inicio) + ') falhou: o Tiny não respondeu como deveria.</span> ' : '') +
      'Última leitura certa: <b>' + dh(ok) + '</b>. Notas novas e clientes novos podem não aparecer no CRM. ' +
      'O sistema tenta de novo sozinho às 08:30 e às 11:30; se o aviso continuar, peça ao Comercial para rodar a sincronização.</p></section>';
  } catch (e) { /* sem aviso se a consulta falhar */ }
}

/* ---------- shows (PDV) ---------- */
var PDV_P = { mes: null, dados: null };
function pdvMeses() {
  var d = new Date(dU(D.today) + 12 * 36e5), r = [];
  for (var i = 0; i < 4; i++) { var x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)); r.push(x.toISOString().slice(0, 7)); }
  return r;
}
function pdvNomeMes(m) { if (m === 'tudo') return 'Tudo'; var p = m.split('-'); return ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][Number(p[1]) - 1] + '/' + p[0].slice(2); }
async function carregarPdvShows() {
  var el = document.getElementById('pdvShows'); if (!el) return;
  if (!PDV_P.mes) PDV_P.mes = D.today.slice(0, 7);
  var m = PDV_P.mes, de = null, ate = null;
  if (m !== 'tudo') { de = m + '-01'; var p = m.split('-'); ate = new Date(Date.UTC(Number(p[0]), Number(p[1]), 0)).toISOString().slice(0, 10); }
  try {
    PDV_P.dados = q(await sb.rpc('pdv_painel', { p_de: de, p_ate: ate })) || { shows: [], comissao: [] };
    el.innerHTML = pdvShowsHtml(PDV_P.dados);
  } catch (e) { el.innerHTML = '<div class="lbl">Shows e eventos (PDV)</div><p class="hint">Não consegui carregar as vendas dos shows (' + esc(e.message || '') + ').</p>'; }
}
function pdvShowsHtml(d) {
  var S2 = d.shows || [], C = d.comissao || [];
  var chips = pdvMeses().concat(['tudo']).map(function (m) { return '<button class="chip' + (PDV_P.mes === m ? ' on' : '') + '" data-pdvmes="' + m + '">' + pdvNomeMes(m) + '</button>'; }).join(' ');
  var comVenda = S2.filter(function (s) { return Number(s.vendas) > 0; });
  var tot = soma(S2, function (s) { return Number(s.total); }), nv = soma(S2, function (s) { return Number(s.vendas); });
  var pecas = soma(S2, function (s) { return Number(s.pecas); }), desc = soma(S2, function (s) { return Number(s.desconto); }), bon = soma(S2, function (s) { return Number(s.bonificacoes); });
  var kpi = function (v, t, i) { return '<div class="kpi"><b>' + v + '</b><span>' + t + '</span>' + (i ? '<i>' + i + '</i>' : '') + '</div>'; };
  var FP = { pix: 'Pix', debito: 'Débito', credito: 'Crédito', dinheiro: 'Dinheiro', outro: 'Outro' };
  var h = '<div class="lbl">Shows e eventos (PDV)</div><div style="margin:6px 0 10px;display:flex;gap:6px;flex-wrap:wrap;align-items:center">' + chips +
    '<button class="chip" data-pdvcsv="1" style="margin-left:auto">Exportar CSV</button></div>';
  if (!S2.length) return h + '<p class="hint">Nenhum show neste período.</p>';
  h += '<div class="kpis" style="margin:0 0 14px">' + kpi(nf(comVenda.length), 'Shows com venda', S2.length > comVenda.length ? (S2.length - comVenda.length) + ' sem venda registrada' : '') +
    kpi(money(tot), 'Venda líquida', nf(nv) + ' vendas · ' + nf(pecas) + ' peças') + kpi(nv ? money(tot / nv) : '—', 'Ticket médio', comVenda.length ? money(tot / comVenda.length) + ' por show' : '') +
    kpi(money(desc), 'Descontos', nf(bon) + ' peças bonificadas') + '</div>';
  h += '<div class="tw"><table class="pt left"><thead><tr><th>Comissão</th><th>%</th><th>Shows</th><th>Vendas</th><th>Base (vendas dele)</th><th>A pagar</th></tr></thead><tbody>' +
    C.map(function (c) { return '<tr><td>' + esc(c.crm) + '</td><td>' + nf(c.pct) + '%</td><td>' + nf(c.shows) + '</td><td>' + nf(c.vendas) + '</td><td>' + moneyC(Number(c.base)) + '</td><td><b>' + moneyC(Number(c.valor)) + '</b></td></tr>'; }).join('') +
    '</tbody></table></div><p class="hint" style="margin:6px 0 14px">' + esc(d.regra || '') + ' O Financeiro confere no fechamento do mês.</p>';
  h += '<div class="tw"><table class="pt left"><thead><tr><th>Show</th><th>Tipo</th><th>Vendas</th><th>Peças</th><th>Desconto</th><th>Total</th><th>Ticket</th><th>Pagamentos</th><th>Vendedores</th></tr></thead><tbody>' +
    S2.map(function (s) {
      var pg = Object.keys(s.pagamentos || {}).map(function (k) { return (FP[k] || k) + ' ' + money(Number(s.pagamentos[k])); }).join('<br>');
      var vd = (s.vendedores || []).map(function (v) { return esc(v.nome) + ' ' + money(Number(v.total)); }).join('<br>');
      return '<tr><td>' + dataBR(s.data) + ' · ' + esc(s.cidade || '') + (s.uf ? '/' + esc(s.uf) : '') + '</td><td>' + esc(s.tipo || '—') + '</td><td>' + nf(s.vendas) + '</td><td>' + nf(s.pecas) + '</td><td>' +
        money(Number(s.desconto)) + '</td><td><b>' + money(Number(s.total)) + '</b></td><td>' + (Number(s.vendas) ? money(Number(s.ticket)) : '—') + '</td><td>' + (pg || '—') + '</td><td>' + (vd || '—') + '</td></tr>';
    }).join('') +
    '<tr class="tot"><td>Total</td><td></td><td>' + nf(nv) + '</td><td>' + nf(pecas) + '</td><td>' + money(desc) + '</td><td>' + money(tot) + '</td><td>' + (nv ? money(tot / nv) : '—') + '</td><td></td><td></td></tr>' +
    '</tbody></table></div><p class="hint" style="margin:8px 0 0">Sem as vendas canceladas. Show = data + cidade (junta os caixas do mesmo show). Tipo do evento vazio = lote anterior ao campo.</p>';
  return h;
}
document.addEventListener('click', function (e) {
  var b = e.target.closest && e.target.closest('[data-pdvmes],[data-pdvcsv]'); if (!b) return;
  if (b.dataset.pdvmes) { PDV_P.mes = b.dataset.pdvmes; carregarPdvShows(); return; }
  var d = PDV_P.dados || {}, linhas = (d.shows || []).map(function (s) {
    return { data: s.data, cidade: s.cidade, uf: s.uf, tipo: s.tipo || '', pedidos_tiny: s.pedidos || '', vendas: Number(s.vendas), pecas: Number(s.pecas), bruto: Number(s.bruto), desconto: Number(s.desconto),
      total: Number(s.total), bonificacoes: Number(s.bonificacoes), equipe_lote: s.equipe || '',
      pix: Number((s.pagamentos || {}).pix || 0), debito: Number((s.pagamentos || {}).debito || 0), credito: Number((s.pagamentos || {}).credito || 0),
      dinheiro: Number((s.pagamentos || {}).dinheiro || 0), outro: Number((s.pagamentos || {}).outro || 0) };
  });
  var cab = 'Comissão (' + pdvNomeMes(PDV_P.mes) + '): ' + (d.comissao || []).map(function (c) { return c.crm + ' ' + c.pct + '% sobre ' + c.vendas + ' vendas dele = ' + c.base + ' = ' + c.valor; }).join(' | ');
  baixarCSV('shows-pdv-' + PDV_P.mes + '.csv', linhas, cab);
});

/* ---------- filtros ---------- */
function mesmoNome(a, b) { return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase(); }
function mine(resp) { return S.vend === 'Todos' || !String(resp || '').trim() || mesmoNome(resp, S.vend); }
function leads() { return D.leads.filter(function (l) { return mine(l.resp); }); }
function pvs() { return D.pv.filter(function (p) { return S.vend === 'Todos' || mesmoNome(p.vend, S.vend); }); }
function xs() { return D.prosp ? D.prosp.rows.filter(function (x) { return mine(x.resp); }) : []; }
function hasProsp() { return !!(D.prosp && (D.admin || D.prosp.rows.length)); }
function match(o, fields) {
  if (!S.q) return true;
  var q = S.q.toLowerCase();
  return fields.some(function (k) { return String(o[k] || '').toLowerCase().indexOf(q) >= 0; }) || (digits(S.q).length >= 4 && digits(o.whats).indexOf(digits(S.q)) >= 0);
}

/* ---------- cartões ---------- */
// negócio parado (Pipedrive "rotting"): dias desde o último contato ou a última mudança de etapa
function parado(l) {
  if (l.tipo !== 'Aberto' || l.status === 'Novo') return null;
  var ult = [l.ultContato, l.mudStatus ? msIso(l.mudStatus) : ''].filter(Boolean).sort().pop();
  if (!ult) return null;
  var n = days(ult, D.today);
  return n >= 14 ? { c: 'red', n: n } : n >= 7 ? { c: 'yellow', n: n } : null;
}
function leadCard(l, compact, stale) {
  var a = leadAlert(l), pa = compact || stale ? parado(l) : null;
  var sub = [l.loja, [l.cidade, l.uf].filter(Boolean).join('/')].filter(Boolean).join(' · ');
  var wa = waLead(l.whats, l.nome, l.resp);
  var line = a ? '<div class="cn ' + (a.c ? 't-' + a.c : 't-muted') + '">' + esc(a.t) + '</div>'
    : l.tipo === 'Ganho' ? '<div class="cn t-muted">' + (l.pedido ? '1º pedido ' + money(l.pedido) : 'Cliente') + (l.mudStatus ? ' · ' + br(msIso(l.mudStatus)) : '') + '</div>'
    : l.motivo ? '<div class="cn t-muted">' + esc(l.motivo) + '</div>' : '';
  return '<article class="card ' + (a && a.c ? 'c-' + a.c : '') + '" data-lead="' + esc(l.id) + '"' + (compact ? ' draggable="true"' : '') + '>' +
    '<div class="cm"><div class="ct">' + (l.temp ? '<span class="temp ' + esc(l.temp) + '" title="' + esc(l.temp) + '"></span>' : '') +
    '<b>' + esc(l.nome || l.loja || l.id) + '</b>' + (compact ? '' : pill(l.status)) + '</div>' +
    (sub ? '<div class="cs">' + esc(sub) + (S.vend === 'Todos' && l.resp && !compact ? ' · ' + esc(l.resp) : '') + '</div>' : '') + line +
    (pa ? '<div class="cn stale ' + pa.c + '">Parado há ' + pa.n + ' dias' + (compact && l.potencial ? ' · ' + money(l.potencial) : '') + '</div>' : '') +
    (compact ? '' : quick(wa, igFind(l.insta, l.loja || l.nome, l.cidade), mapUrl(l.loja || l.nome, l.cidade, l.uf), 'data-wa="' + esc(l.id) + '"')) + '</div>' +
    '</article>';
}
// v5.23: supervisor (D.sup) vê a carteira de todos; o dono do cliente aparece quando não é você
function veEquipe() { return !!(D.admin || D.sup); }
function donoTag(p) { return veEquipe() && p.vend && !mesmoNome(p.vend, D.me) ? '<span class="pill dono" title="Carteira de ' + esc(p.vend) + '">' + ICON_DONO + esc(first(p.vend)) + '</span>' : ''; }
var ICON_DONO = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';
// v5.28: gestor troca o dono da carteira (fica fixo) ou volta para a regra automática (cadastro do Tiny, senão a última venda)
function donoSel(p) {
  return '<div class="dono-box">' + ICON_DONO + ' Carteira de <select class="dono-sel" data-donopv="' + esc(p.conta) + '"><option value=""' + (p.vendFixo ? '' : ' selected') + '>' + (p.vendFixo ? 'Voltar para a regra automática' : esc(p.vend || '—') + ' (automático)') + '</option>' +
    D.sellers.map(function (s) { return '<option value="' + esc(s) + '"' + (p.vendFixo && mesmoNome(s, p.vend) ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select>' +
    '<small>' + (p.vendFixo ? 'definido pelo gestor' : 'cadastro do Tiny ou última venda') + '</small></div>';
}
function pvCard(p) {
  var a = pvAlert(p), ds = semCompra(p);
  var wa = waLead(p.whats, p.contato, p.vend);
  var sh = pvShare(p);
  var buy = p.nPed ? p.nPed + (p.nPed > 1 ? ' pedidos' : ' pedido') + ' · ' + money(p.total) + (sh ? ' (' + sh + ')' : '') + (ds != null ? ' · último há ' + ds + 'd' : '') : 'Sem pedido no ERP ainda';
  return '<article class="card ' + (a && a.c ? 'c-' + a.c : '') + '" data-pv="' + esc(p.id) + '">' +
    '<div class="cm"><div class="ct"><b>' + esc(p.cliente || p.contato) + '</b>' + pill(p.status, PST) + donoTag(p) + titTag(p) + '</div>' +
    '<div class="cs">' + esc([p.contato, p.cidade].filter(Boolean).join(' · ')) + '</div>' +
    '<div class="cn t-muted">' + esc(buy) + '</div>' + titHtml(p) +
    (a ? '<div class="cn ' + (a.c ? 't-' + a.c : 't-muted') + '">' + esc(a.t) + '</div>' : '') +
    quick(wa, igFind(p.insta, p.cliente, String(p.cidade || '').split('/')[0]), mapUrl(p.cliente, p.cidade, ''), 'data-wapv="' + esc(p.id) + '"') + '</div>' +
    '</article>';
}
/* canal do próximo toque da cadência */
function canal(passo) { var s = String(passo || ''); return /insta/i.test(s) ? 'ig' : /liga/i.test(s) ? 'tel' : 'wa'; }
function etapaSugerida(x) {
  if (x.status === PSK.ABORDAR || !x.status || !x.etapa) return (D.prosp.etapas[0] || {}).e || 'D0 WhatsApp';
  if (x.proxPasso && D.prosp.etapas.some(function (e) { return e.e === x.proxPasso; })) return x.proxPasso;
  return '';
}
/* ---------- v5.39 · mensagens dos toques: padrão do app ou o texto que o gestor salvou em Configurações (tabela crm_roteiros) ---------- */
// Campos trocados na hora de enviar: [seu nome] (quem está logado), [nome da loja] e [cidade].
// Quem abre o contato desperta interesse, oferece o catálogo e qualifica; condições comerciais ficam com o closer. Só afirmações verdadeiras.
var ROT_PADRAO = [
  ['d0', '1º contato · WhatsApp (D0)', 'Primeiro toque, para lojas novas da fila.', function (e) { return /^D0/.test(e); },
    'Olá, tudo bem? Aqui é [seu nome], da Indião Store, a marca de moda country do Indião, da dupla Us Agroboy.\n\nEstamos escolhendo algumas lojas da região para revender a marca, e a [nome da loja] chamou a nossa atenção: tem o público e o estilo que combinam com a Indião.\n\nTemos camisetas em algodão pima, bonés e acessórios com pronta entrega. Quem revende recebe fotos e conteúdos prontos para as redes sociais e tem atendimento direto com o nosso consultor comercial.\n\nPosso te enviar o catálogo para você conhecer as peças? Se preferir, o nosso consultor comercial passa aí na [nome da loja] para mostrar a coleção pessoalmente.'],
  ['d2', 'Lembrete · WhatsApp (D2)', 'Se a loja não respondeu ao 1º contato.', function (e) { return /^D2/.test(e); },
    'Oi! Passando para saber se você viu minha mensagem. Se fizer sentido, te conto rapidinho como funciona a parceria da Indião para lojistas.'],
  ['insta', 'Direct · Instagram (D4)', 'Mensagem no perfil da loja.', function (e) { return /insta/i.test(e); },
    'Oi! Aqui é [seu nome], da Indião Store, marca de moda country. Estou procurando lojas country em [cidade] para revender a marca e encontrei o perfil de vocês. Acho que a Indião combina com o público da loja. Posso te contar como funciona a parceria?'],
  ['liga', 'Ligação (D7)', 'Roteiro para a ligação. Peça o decisor.', function (e) { return /liga/i.test(e); },
    'Oi, tudo bem? Aqui é [seu nome], da Indião Store, marca de moda country. Falo com quem cuida das compras da [nome da loja]? (Se não for a pessoa: qual o nome de quem decide e o melhor horário para falar?) Estou procurando lojas country em [cidade] para revender a marca e encontrei vocês. Vocês trabalham com marcas country? Posso pedir para o nosso consultor comercial te mandar o catálogo e as condições pelo WhatsApp? Qual o melhor número?'],
  ['qualif', 'Respondeu → qualificar', 'A loja respondeu com interesse: colete o que o Pedro precisa.', function (e) { return /qualif/i.test(e); },
    'Que bom! Para eu já deixar tudo certo com o nosso consultor comercial: quem decide as compras aí na loja? Vocês têm CNPJ? Quais marcas trabalham hoje e em que época costumam fazer os pedidos?'],
  ['site', 'Lead do site (cadastro de lojista)', 'Primeiro contato com quem preencheu o formulário.', function (e) { return /site|inbound/i.test(e); },
    'Oi, tudo bem? Aqui é [seu nome], da Indião Store. Recebi seu cadastro para revender a Indião. Para eu te passar as condições certinhas: qual o nome da loja e a cidade? Vocês já trabalham com moda country?'],
  ['d10', 'Última tentativa · WhatsApp (D10)', 'Sem insistir.', function (e) { return /^D10/.test(e); },
    'Oi! Última mensagem por aqui para não incomodar. Se em algum momento fizer sentido para a [nome da loja] conhecer a Indião para revenda, é só me chamar.'],
  ['d14', 'Encerramento (D14)', 'Encerra a cadência com a porta aberta.', function (e) { return /^D14|encerr/i.test(e); },
    'Oi! Vou encerrar o contato por aqui. Quando quiser conhecer a parceria de lojistas da Indião Store, é só me chamar. Abraço!'],
  ['reativ', 'Reativação', 'Depois da pausa de 60 dias sem resposta.', function (e) { return /reativ/i.test(e); },
    'Oi, tudo bem? Aqui é [seu nome], da Indião Store. Entrei em contato um tempo atrás sobre revender a Indião. Queria saber se agora faz sentido para a [nome da loja] conhecer a marca.'],
  ['retorno', 'Retorno combinado', 'Quando a loja pediu para falar numa data.', function (e) { return /retorno/i.test(e); },
    'Oi, tudo bem? Aqui é [seu nome], da Indião Store. Combinamos de falar hoje. Podemos seguir com a conversa sobre a parceria da Indião para a [nome da loja]?']
];
var LS_ROT = 'crm_rot_v1', ROT_DB = (function () { try { return JSON.parse(localStorage.getItem(LS_ROT) || '{}') || {}; } catch (e) { return {}; } })();
function carregarRoteiros() {
  return sb.from('crm_roteiros').select('chave,texto,atualizado_em,atualizado_por').then(function (r) {
    if (r.error) return;
    var m = {}; (r.data || []).forEach(function (x) { m[x.chave] = x; }); ROT_DB = m;
    try { localStorage.setItem(LS_ROT, JSON.stringify(m)); } catch (e) { /* sem espaço */ }
  }, function () { /* sem internet: fica a cópia */ });
}
function rotTexto(k) { var d = ROT_DB[k]; if (d && d.texto) return d.texto; var p = ROT_PADRAO.filter(function (r) { return r[0] === k; })[0]; return p ? p[4] : ''; }
function preencher(t, x) {
  var nome = euSou(x.resp), loja = x.loja || 'sua loja', cidade = String(x.cidade || '').split('/')[0].trim();
  if (nome) t = t.replace(/\[seu nome\]/gi, nome);
  else t = t.replace(/Aqui é \[seu nome\], da Indião Store/gi, 'Aqui é da Indião Store').replace(/\[seu nome\]/gi, 'Indião Store');
  if (cidade) t = t.replace(/\[cidade\]/gi, cidade);
  else t = t.replace(/ (em|de|da|na) \[cidade\]/gi, '').replace(/\[cidade\]/gi, 'sua cidade');
  return t.replace(/\[nome da loja\]/gi, loja);
}
function roteiro(x, etapa) {
  var e = String(etapa || ''), r = ROT_PADRAO.filter(function (z) { return z[3](e); })[0];
  if (!r) { var nome = euSou(x.resp); return 'Oi! ' + (nome ? 'Aqui é ' + nome + ', da Indião Store' : 'Aqui é da Indião Store') + '.'; }
  return preencher(rotTexto(r[0]), x);
}
function xGo(x) {
  var et = etapaSugerida(x) || x.proxPasso, c = canal(et);
  if (x.status === PSK.RESPONDEU) c = 'wa';
  if (c === 'ig' && x.insta) return '<a class="go ig" href="' + igUrl(x.insta) + '" target="_blank" rel="noopener" data-wax="' + esc(x.id) + '" aria-label="Instagram">' + ICON.ig + '<span>Instagram</span></a>';
  if (c === 'tel' && digits(x.whats).length >= 10) return '<a class="go tel" href="tel:+55' + digits(x.whats) + '" data-wax="' + esc(x.id) + '" aria-label="Ligar">' + ICON.phone + '<span>Ligar</span></a>';
  var wa = waUrl(x.whats, x.status === PSK.RESPONDEU ? '' : roteiro(x, et));
  return wa ? '<a class="go" href="' + wa + '" target="_blank" rel="noopener" data-wax="' + esc(x.id) + '" aria-label="WhatsApp">' + ICON.chat + '<span>WhatsApp</span></a>' : '';
}
function xCard(x) {
  var a = xAlert(x);
  var sub = [[x.cidade, x.uf].filter(Boolean).join('/'), x.segmento].filter(Boolean).join(' · ');
  return '<article class="card ' + (a && a.c ? 'c-' + a.c : '') + '" data-x="' + esc(x.id) + '">' +
    '<div class="cm"><div class="ct">' + (x.tier && x.tier.length <= 2 ? '<span class="tier ' + esc(x.tier) + '">' + esc(x.tier) + '</span>' : '') +
    '<b>' + esc(x.loja) + '</b>' + (x.status !== PSK.ABORDAR && x.status !== PSK.CADENCIA ? pill(x.status, XST) : '') + '</div>' +
    '<div class="cs">' + esc(sub) + (S.vend === 'Todos' && x.resp ? ' · ' + esc(x.resp) : '') + '</div>' +
    (a ? '<div class="cn ' + (a.c ? 't-' + a.c : 't-muted') + '">' + esc(a.t) + '</div>' : '') + '</div>' + xGo(x) + '</article>';
}
function section(title, hint, items, fn, two, limit) {
  if (!items.length) return '';
  var shown = limit ? items.slice(0, limit) : items;
  return '<section class="sec"><h2>' + title + ' <span class="n">' + items.length + '</span></h2>' + (hint ? '<p class="hint">' + hint + '</p>' : '') +
    '<div class="list' + (two ? ' two' : '') + '">' + shown.map(function (x) { return fn(x); }).join('') + '</div>' +
    (limit && items.length > limit ? '<div style="margin-top:8px"><button class="more" data-act="more">Ver mais ' + Math.min(20, items.length - limit) + '</button></div>' : '') + '</section>';
}

/* ---------- telas ---------- */
function todayBuckets() {
  var L = leads().filter(function (l) { return l.tipo === 'Aberto'; });
  var by = function (k) { return function (a, b) { return String(a[k]).localeCompare(String(b[k])); }; };
  var b = {
    novos: L.filter(function (l) { return l.status === 'Novo'; }).sort(function (a, b) { return (a.entrada || 0) - (b.entrada || 0); }),
    atras: L.filter(function (l) { return l.status !== 'Novo' && l.dataAcao && l.dataAcao < D.today; }).sort(by('dataAcao')),
    hoje: L.filter(function (l) { return l.status !== 'Novo' && l.dataAcao === D.today; }),
    semPasso: L.filter(function (l) { return l.status !== 'Novo' && !l.dataAcao; }),
    pv: pvs().filter(function (p) { var a = pvAlert(p); return a && a.c; }).sort(function (a, b) { return sev(pvAlert(a)) - sev(pvAlert(b)) || String(a.proxFU).localeCompare(String(b.proxFU)); }),
    abertos: L
  };
  b.total = b.novos.length + b.atras.length + b.hoje.length + b.pv.filter(function (p) { return sev(pvAlert(p)) < 2; }).length;
  return b;
}
function prospBuckets(rows) {
  var X = rows || xs(), r = { qualif: [], atras: [], hoje: [], reativar: [], semData: [], novas: [], cad: [], ret: [], agenda: [], feitos: 0, resp: 0, quali: 0 };
  X.forEach(function (x) {
    if (x.ultToque === D.today) r.feitos++;
    var fechado = x.status === PSK.QUALIFICADO || x.status === PSK.CLIENTE || x.status === PSK.SEM_INTERESSE || x.status === PSK.FORA || x.status === PSK.JA_LEAD || x.status === PSK.JA_CLIENTE;
    if (x.prox && !fechado) r.agenda.push(x);
    if (x.proxPasso === 'Retorno solicitado' && x.prox && !fechado) {
      if (x.status === PSK.RESPONDEU) r.resp++;
      if (x.prox <= D.today) r.ret.push(x);
      return;
    }
    if (x.status === PSK.RESPONDEU) { r.qualif.push(x); r.resp++; return; }
    if (x.status === PSK.QUALIFICADO) r.quali++;
    if (x.status === PSK.ABORDAR || !x.status) { r.novas.push(x); return; }
    if (x.status === PSK.CADENCIA || x.status === PSK.SEM_RETORNO) {
      if (!x.prox) r.semData.push(x);
      else if (x.prox < D.today) (x.status === PSK.SEM_RETORNO ? r.reativar : r.atras).push(x);
      else if (x.prox === D.today) (x.status === PSK.SEM_RETORNO ? r.reativar : r.hoje).push(x);
      else if (x.status === PSK.CADENCIA) r.cad.push(x);
    }
  });
  var byProx = function (a, b) { return String(a.prox).localeCompare(String(b.prox)); };
  var tierN = function (t) { return { A: 0, B: 1, C: 2 }[t] != null ? { A: 0, B: 1, C: 2 }[t] : 3; };
  r.atras.sort(byProx); r.reativar.sort(byProx); r.cad.sort(byProx); r.ret.sort(byProx); r.agenda.sort(byProx);
  r.novas.sort(function (a, b) { return tierN(a.tier) - tierN(b.tier) || (Number(b.score) || 0) - (Number(a.score) || 0); });
  r.agir = r.qualif.length + r.ret.length + r.atras.length + r.hoje.length + r.reativar.length;
  return r;
}
/* ---------- v4 · fila do dia (aba Hoje) ---------- */
// De quem é a fila: o próprio vendedor; o gestor vê a do vendedor escolhido no topo (em "Todos", a dele mesmo)
function dono() { return D.admin ? (S.vend === 'Todos' ? D.me : S.vend) : D.me; }
function ehSdr(n) { if (!D.admin && mesmoNome(n, D.me)) return D.papel === 'sdr'; return !!METAS[n] && METAS[n].toquesDia != null; }
function limiteDe(n) { return ehSdr(n) ? ((METAS[n] || {}).toquesDia || (D.prosp && D.prosp.meta) || LIMITE.sdr) : ((METAS[n] || {}).contatosDia || LIMITE.vendas); }
function deDono(resp, n) { return mesmoNome(resp, n) || (!D.admin && !String(resp || '').trim()); }
function filaHoje() {
  var n = dono(), hoje = D.today, it = [], feitos = 0, sdr = ehSdr(n);
  var tierN = function (t) { return { A: 0, B: 1, C: 2 }[t] != null ? { A: 0, B: 1, C: 2 }[t] : 3; };
  var pad = function (v, k) { return String(Math.max(0, Math.round(v))).padStart(k, '0'); };
  D.leads.forEach(function (l) {
    if (!deDono(l.resp, n)) return;
    if (l.ultContato === hoje) feitos++;
    if (l.tipo !== 'Aberto') return;
    if (l.status === 'Novo') it.push({ k: 'lead', id: l.id, o: l, pri: 0, ord: pad(l.entrada || 0, 15) });
    else if (!l.dataAcao || l.dataAcao <= hoje) it.push({ k: 'lead', id: l.id, o: l, pri: l.status === 'Negociação' ? 3 : 4, ord: pad(1e9 - (Number(l.potencial) || 0), 10) + (l.dataAcao || '0'), atr: !!(l.dataAcao && l.dataAcao < hoje) });
  });
  D.pv.forEach(function (p) {
    if (!mesmoNome(p.vend, n)) return;
    if (p.ultContato === hoje) feitos++;
    if (p.status === 'Encerrado') return;
    if (!p.proxFU) it.push({ k: 'pv', id: p.id, o: p, pri: 6, ord: '9' + pad(1e9 - (Number(p.total) || 0), 10) });
    else if (p.proxFU <= hoje) it.push({ k: 'pv', id: p.id, o: p, pri: 5, ord: p.proxFU, atr: p.proxFU < hoje });
  });
  var novas = [];
  if (D.prosp) D.prosp.rows.forEach(function (x) {
    var meu = mesmoNome(x.resp, n);
    if (meu && x.ultToque === hoje) feitos++;
    var fech = [PSK.QUALIFICADO, PSK.CLIENTE, PSK.SEM_INTERESSE, PSK.FORA, PSK.JA_LEAD, PSK.JA_CLIENTE].indexOf(x.status) >= 0;
    if (fech) return;
    if (!meu) { if (sdr && !String(x.resp || '').trim() && (x.status === PSK.ABORDAR || !x.status)) novas.push({ k: 'x', id: x.id, o: x, pri: 8, ord: tierN(x.tier) + pad(99 - (Number(x.score) || 0), 2) + '1', nova: true }); return; }
    if (x.proxPasso === 'Retorno solicitado' && x.prox) { if (x.prox <= hoje) it.push({ k: 'x', id: x.id, o: x, pri: 1, ord: x.prox, atr: x.prox < hoje }); return; }
    if (x.status === PSK.RESPONDEU) { it.push({ k: 'x', id: x.id, o: x, pri: 2, ord: x.ultToque || '' }); return; }
    if ((x.status === PSK.CADENCIA || x.status === PSK.SEM_RETORNO) && x.prox && x.prox <= hoje) { it.push({ k: 'x', id: x.id, o: x, pri: 6, ord: tierN(x.tier) + x.prox, atr: x.prox < hoje }); return; }
    if ((x.status === PSK.ABORDAR || !x.status) && sdr) novas.push({ k: 'x', id: x.id, o: x, pri: 7, ord: tierN(x.tier) + pad(99 - (Number(x.score) || 0), 2) + '0', nova: true });
  });
  it.sort(function (a, b) { return a.pri - b.pri || String(a.ord).localeCompare(String(b.ord)); });
  novas.sort(function (a, b) { return String(a.ord).localeCompare(String(b.ord)); });
  var lim = limiteDe(n), vagas = Math.max(0, lim - feitos);
  // leads novos e retornos combinados entram sempre; o resto até completar o limite do dia
  var fixos = it.filter(function (x) { return x.pri <= 1; }), resto = it.filter(function (x) { return x.pri > 1; });
  var cabe = Math.max(0, vagas - fixos.length);
  var fila = fixos.concat(resto.slice(0, cabe));
  if (fila.length < vagas) fila = fila.concat(novas.slice(0, vagas - fila.length));
  var fora = resto.slice(cabe);
  return { dono: n, fila: fila, feitos: feitos, lim: lim, fora: fora, atrasFora: fora.filter(function (x) { return x.atr && x.k !== 'x'; }), novas: novas.length, todos: it };
}
function vendidoMes(n) { return soma(D.pv.filter(function (p) { return mesmoNome(p.vend, n); }), function (p) { return noMes(p, 'vendMes'); }); }
function qualifMes(n) {
  var mes = D.today.slice(0, 7);
  return D.prosp ? D.prosp.rows.filter(function (x) { return mesmoNome(x.resp, n) && (x.status === PSK.QUALIFICADO || x.status === PSK.CLIENTE) && String(x.ultToque || '').slice(0, 7) === mes; }).length : 0;
}
function mesCurto() { return new Date(dU(D.today) + 12 * 36e5).toLocaleDateString('pt-BR', { month: 'long', timeZone: 'UTC' }); }
function meuMes(f) {
  var n = f.dono, m = METAS[n] || {};
  var bar = function (v, meta) { return meta ? '<div class="prog"><i style="width:' + Math.min(100, Math.round(100 * v / meta)) + '%"></i></div>' : ''; };
  var cel = function (v, rot, meta) { return '<div class="mm"><b>' + v + '</b><span>' + rot + '</span>' + meta + '</div>'; };
  var c1, c2;
  if (ehSdr(n)) {
    var q = qualifMes(n);
    c1 = cel(f.feitos + '<small>/' + f.lim + '</small>', 'Toques hoje', bar(f.feitos, f.lim));
    c2 = cel(q + (m.qualifMes ? '<small>/' + m.qualifMes + '</small>' : ''), 'Qualificadas em ' + mesCurto(), bar(q, m.qualifMes));
  } else if (veEquipe() && S.vend === 'Todos') {
    // v5.30: gestor e supervisor em "Todos" veem a venda do mês da equipe (notas + pedidos que já contam como venda)
    var ve = soma(D.pv, function (p) { return noMes(p, 'mesTotal'); });
    c1 = cel(money(ve) || 'R$ 0', 'Vendido em ' + mesCurto() + ' · equipe', '');
    c2 = cel(f.feitos + '<small>/' + f.lim + '</small>', 'Contatos hoje', bar(f.feitos, f.lim));
  } else {
    var v = vendidoMes(n);
    c1 = cel(money(v) || 'R$ 0', 'Vendido em ' + mesCurto() + (m.vendaMes ? ' · meta ' + money(m.vendaMes) : ' (Tiny)'), bar(v, m.vendaMes));
    c2 = cel(f.feitos + '<small>/' + f.lim + '</small>', 'Contatos hoje', bar(f.feitos, f.lim));
  }
  return '<div class="hero mmes">' + penaSvg() + '<div class="mmrow">' + c1 + c2 + '</div></div>';
}
function cardItem(i) { return i.k === 'lead' ? leadCard(i.o) : i.k === 'pv' ? pvCard(i.o) : xCard(i.o); }
function viewHoje() {
  var f = filaHoje();
  var h = new Date().getHours(), oi = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  var dt = new Date(dU(D.today) + 12 * 36e5).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  dt = dt.charAt(0).toUpperCase() + dt.slice(1);
  var out = '<h1>' + oi + ', ' + esc(first(f.dono)) + '</h1><div class="date">' + dt + (D.admin && !mesmoNome(f.dono, D.me) ? ' · fila de ' + esc(f.dono) : '') + '</div>' + meuMes(f);
  var n = f.fila.length;
  out += '<div class="qh"><h2>Fila de hoje <span class="n">' + n + '</span></h2>' + (n ? '<button class="go-btn" data-act="comecar">▶ Começar</button>' : '') + '</div>';
  if (!n) {
    out += '<div class="empty">' + penaSvg() + '<p><b>Fila de hoje concluída.</b><br>' + (f.feitos ? f.feitos + (f.feitos > 1 ? ' contatos registrados hoje.' : ' contato registrado hoje.') : 'Nada pendente para hoje.') + '</p></div>';
  } else {
    out += '<p class="hint">Em ordem: leads novos, retornos combinados, quem respondeu, negociação, atrasados de maior valor, pós-venda e lojas novas. Toque em WhatsApp: quando você voltar, o CRM pergunta como foi.</p>' +
      '<div class="list two">' + f.fila.map(cardItem).join('') + '</div>';
  }
  if (f.fora.length) {
    out += '<div class="fora"><span>' + f.fora.length + ' para depois da fila' + (f.atrasFora.length ? ' · <b>' + f.atrasFora.length + ' atrasados</b>' : '') + '</span>' +
      '<span class="fora-b">' + (f.atrasFora.length ? '<button class="chip on" data-act="reorg">Reorganizar atrasados</button>' : '') +
      '<button class="chip" data-act="verFora">' + (S.verFora ? 'Esconder' : 'Ver') + '</button></span></div>';
    if (S.verFora) out += '<div class="list two" style="margin-top:10px">' + f.fora.slice(0, 60).map(cardItem).join('') + '</div>';
  }
  out += '<div class="hoje-links"><button class="pbk" data-act="playbook">📘 Playbook e roteiros de mensagem</button></div>';
  return out;
}
function viewFunil() {
  var cols = D.status.filter(function (s) { return s.t === 'Aberto'; }).map(function (s) { return s.s; });
  cols.push(GANHO);
  if (S.closed) D.status.forEach(function (s) { if (s.t !== 'Aberto' && s.t !== 'Ganho') cols.push(s.s); });
  var L = leads().filter(function (l) { return match(l, ['nome', 'loja', 'cidade', 'email', 'id']); });
  var out = '<h1>Funil</h1><div class="bar"><input class="search" id="q" placeholder="Buscar nome, loja, cidade ou WhatsApp" value="' + esc(S.q) + '">' +
    '<button class="chip' + (S.closed ? ' on' : '') + '" data-act="closed">Perdidos e descartados</button></div>';
  var ordem = function (a, b) { return sev(leadAlert(a)) - sev(leadAlert(b)) || String(a.dataAcao || '9').localeCompare(String(b.dataAcao || '9')); };
  // celular: uma etapa por vez, escolhida nas abas roláveis (o kanban de 7 colunas não cabe na tela)
  if (window.innerWidth < 760) {
    var conta = function (c) { return L.filter(function (l) { return l.status === c; }).length; };
    if (cols.indexOf(S.fst) < 0) S.fst = cols.filter(function (c) { return conta(c); })[0] || cols[0];
    var its = L.filter(function (l) { return l.status === S.fst; }).sort(ordem);
    var tot = its.reduce(function (s, l) { return s + (Number(S.fst === GANHO ? l.pedido : l.potencial) || 0); }, 0);
    out += '<div class="stg">' + cols.map(function (c) { return '<button class="' + (S.fst === c ? 'on' : '') + '" data-fst="' + esc(c) + '">' + esc(c) + ' <span>' + conta(c) + '</span></button>'; }).join('') + '</div>' +
      (tot ? '<p class="hint">' + its.length + (its.length > 1 ? ' lojas' : ' loja') + ' · ' + money(tot) + (S.fst === GANHO ? ' em 1ºs pedidos' : ' de potencial') + '</p>' : '');
    return out + (its.length ? '<div class="list">' + its.map(function (l) { return leadCard(l, false, true); }).join('') + '</div>' : '<div class="empty">' + penaSvg() + '<p>Nenhum lead nesta etapa.</p></div>');
  }
  out += '<div class="board">';
  cols.forEach(function (c) {
    var items = L.filter(function (l) { return l.status === c; }).sort(function (a, b) { return sev(leadAlert(a)) - sev(leadAlert(b)) || String(a.dataAcao || '9').localeCompare(String(b.dataAcao || '9')); });
    var sum = items.reduce(function (s, l) { return s + (Number(c === GANHO ? l.pedido : l.potencial) || 0); }, 0);
    out += '<section class="col" data-drop="' + esc(c) + '"><header>' + pill(c) + '<span class="cnt">' + items.length + '</span>' +
      (sum ? '<span class="sum">' + money(sum) + '</span>' : '') + '</header><div class="list">' +
      (items.length ? items.map(function (l) { return leadCard(l, true); }).join('') : '<div class="none">Nenhum lead</div>') + '</div></section>';
  });
  return out + '</div><p class="note">Arraste o cartão para mudar de etapa. Amarelo: parado há 7 dias ou mais; vermelho: 14 dias ou mais.</p>';
}
/* ---------- v5.35 · filtros da Prospecção: estado, cidade, raio do CD (Jaguariúna) e segmento ---------- */
// Distância em linha reta pelo centro da cidade (tabela pública dos municípios do IBGE em municipios.json, no próprio site:
// não gasta o tráfego do Supabase). A escolha fica guardada neste aparelho.
var ICON_FILTRO = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>';
var CD = { lat: -22.704, lng: -46.985 }, MUN = null, MUN_P = null, LS_PF = 'crm_pfiltro_v1';
var RAIOS = [[0, 'Qualquer distância'], [50, 'Até 50 km do CD'], [100, 'Até 100 km do CD'], [200, 'Até 200 km do CD'], [500, 'Até 500 km do CD']];
var SEM_SEG = '(sem segmento)';
function pfLer() { var o = {}; try { o = JSON.parse(localStorage.getItem(LS_PF) || '{}') || {}; } catch (e) { o = {}; } return { uf: o.uf || '', cid: o.cid || '', raio: +o.raio || 0, segs: Array.isArray(o.segs) ? o.segs : o.seg ? [o.seg] : [] }; }   // v5.38: vários segmentos
S.pf = pfLer();
function pfSalvar() { try { localStorage.setItem(LS_PF, JSON.stringify(S.pf)); } catch (e) { /* sem espaço */ } }
function pfN() { var f = S.pf; return (f.uf ? 1 : 0) + (f.cid ? 1 : 0) + (f.raio ? 1 : 0) + (f.segs.length ? 1 : 0); }
function chaveMun(t) { return chaveCidade(t).replace(/[^a-z0-9]+/g, ' ').trim(); }
function carregarMun() {
  if (MUN || MUN_P) return MUN_P;
  MUN_P = fetch('municipios.json?v=1').then(function (r) { if (!r.ok) throw new Error('mun'); return r.json(); })
    .then(function (j) { MUN = j; if (S.tab === 'prosp') { if (S.sheet && S.sheet.type === 'pf') renderFiltros(); else render(); } })
    .catch(function () { MUN_P = null; toast('Não consegui carregar as distâncias. Tente de novo com internet.', true); });
  return MUN_P;
}
function kmCD(x) {
  if (!MUN) return null;
  var m = MUN[String(x.uf || '').toUpperCase()], c = m && m[chaveMun(x.cidade)];
  if (!c) return null;
  var R = 6371, r = Math.PI / 180, dLa = (c[0] - CD.lat) * r, dLo = (c[1] - CD.lng) * r;
  var a = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(CD.lat * r) * Math.cos(c[0] * r) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}
function pfAplica(rows, f) {
  f = f || S.pf;
  return rows.filter(function (x) {
    if (f.uf && String(x.uf || '').toUpperCase() !== f.uf) return false;
    if (f.cid && chaveMun(x.cidade) !== f.cid) return false;
    if (f.segs && f.segs.length && f.segs.indexOf(x.segmento || SEM_SEG) < 0) return false;
    if (f.raio && MUN) { var k = kmCD(x); if (k == null || k > f.raio) return false; }
    return true;
  });
}
function pfSemLocal(rows) { return S.pf.raio && MUN ? pfAplica(rows, { uf: S.pf.uf, cid: S.pf.cid, segs: S.pf.segs, raio: 0 }).filter(function (x) { return kmCD(x) == null; }).length : 0; }
function pfResumo() {
  var f = S.pf, t = [];
  if (f.cid) { var c = xs().filter(function (x) { return chaveMun(x.cidade) === f.cid; })[0]; t.push((c ? c.cidade : f.cid) + '/' + f.uf); }
  else if (f.uf) t.push(f.uf);
  if (f.raio) t.push('até ' + f.raio + ' km do CD');
  if (f.segs.length) t.push(f.segs.length > 2 ? f.segs.length + ' segmentos' : f.segs.join(' ou '));
  return t.join(' · ');
}
function opt(v, txt, sel) { return '<option value="' + esc(v) + '"' + (v === sel ? ' selected' : '') + '>' + esc(txt) + '</option>'; }
function openFiltros() { S.sheet = { type: 'pf' }; F = { id: 'pf' }; if (S.pf.raio) carregarMun(); renderFiltros(); }
function renderFiltros() {
  var pbEl = document.querySelector('#panel .pb'), rol = S.sheet && S.sheet.type === 'pf' && pbEl ? pbEl.scrollTop : 0;
  var X = xs(), f = S.pf, cnt = {};
  var ufs = {}; X.forEach(function (x) { var u = String(x.uf || '').toUpperCase(); if (u) ufs[u] = (ufs[u] || 0) + 1; });
  var cids = {}; if (f.uf) X.forEach(function (x) { if (String(x.uf || '').toUpperCase() === f.uf && x.cidade) { var k = chaveMun(x.cidade); if (!cids[k]) cids[k] = { n: 0, t: x.cidade }; cids[k].n++; } });
  X.forEach(function (x) { var s = x.segmento || SEM_SEG; cnt[s] = (cnt[s] || 0) + 1; });
  f.segs.forEach(function (s) { if (!(s in cnt)) cnt[s] = 0; });   // marcado e sem lojas: aparece para desmarcar
  var n = pfAplica(X).length, semLoc = pfSemLocal(X);
  var h = '<div class="ph"><div style="min-width:0"><h2>Filtros</h2><div class="sub">Prospecção · ' + X.length + ' lojas na sua lista</div></div><button class="x" data-act="close" aria-label="Fechar">×</button></div><div class="pb">' +
    '<div class="f"><label>Estado</label><select class="fld" data-pf="uf">' + opt('', 'Todos os estados', f.uf) +
      Object.keys(ufs).sort().map(function (u) { return opt(u, u + ' (' + ufs[u] + ')', f.uf); }).join('') + '</select></div>' +
    '<div class="f" style="margin-top:12px"><label>Cidade</label><select class="fld" data-pf="cid"' + (f.uf ? '' : ' disabled') + '>' + opt('', f.uf ? 'Todas as cidades de ' + f.uf : 'Escolha o estado primeiro', f.cid) +
      Object.keys(cids).sort(function (a, b) { return a.localeCompare(b); }).map(function (k) { return opt(k, cids[k].t + ' (' + cids[k].n + ')', f.cid); }).join('') + '</select></div>' +
    '<div class="f" style="margin-top:12px"><label>Distância do CD (Jaguariúna)</label><select class="fld" data-pf="raio">' +
      RAIOS.map(function (r) { return '<option value="' + r[0] + '"' + (r[0] === f.raio ? ' selected' : '') + '>' + r[1] + '</option>'; }).join('') + '</select>' +
      (f.raio && !MUN ? '<div class="note">Calculando as distâncias…</div>' : semLoc ? '<div class="note">' + semLoc + (semLoc > 1 ? ' lojas sem localização ficam' : ' loja sem localização fica') + ' de fora (cidade não encontrada). Distância em linha reta até o centro da cidade.</div>' : f.raio ? '<div class="note">Distância em linha reta até o centro da cidade.</div>' : '') + '</div>' +
    '<div class="f" style="margin-top:12px"><label>Segmento <small style="font-weight:400">· marque um ou mais; nenhum = todos</small></label><div class="pf-segs">' +
      Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a] || a.localeCompare(b); }).map(function (s) {
        return '<label class="pf-seg' + (f.segs.indexOf(s) >= 0 ? ' on' : '') + '"><input type="checkbox" data-pfseg="' + esc(s) + '"' + (f.segs.indexOf(s) >= 0 ? ' checked' : '') + '><span>' + esc(s) + '</span><small>' + cnt[s] + '</small></label>';
      }).join('') + '</div></div>' +
    '</div><div class="pf"><button class="btn" data-act="pfLimpar"' + (pfN() ? '' : ' disabled') + '>Limpar</button><button class="btn primary" data-act="close">Ver ' + n + (n === 1 ? ' loja' : ' lojas') + '</button></div>';
  paint(h);
  document.getElementById('panel').classList.add('compact');
  var pb2 = document.querySelector('#panel .pb'); if (pb2 && rol) pb2.scrollTop = rol;
}
document.addEventListener('change', function (e) {
  var sg = e.target.dataset && e.target.dataset.pfseg;
  if (sg != null) {
    S.pf.segs = S.pf.segs.filter(function (x) { return x !== sg; }); if (e.target.checked) S.pf.segs.push(sg);
    S.pmore = 0; pfSalvar(); renderFiltros(); render(); return;
  }
  var k = e.target.dataset && e.target.dataset.pf; if (!k) return;
  var v = e.target.value;
  if (k === 'raio') { S.pf.raio = +v || 0; if (S.pf.raio) carregarMun(); }
  else S.pf[k] = v;
  if (k === 'uf') S.pf.cid = '';
  S.pmore = 0; pfSalvar(); renderFiltros(); render();
});
function viewProsp() {
  if (!D.prosp) return '<div class="empty">' + penaSvg() + '<p>A aba Prospecção não foi encontrada na planilha.</p></div>';
  if (S.pf.raio && !MUN) carregarMun();
  var pb0 = prospBuckets(), X = pfAplica(xs()), pb = pfN() ? prospBuckets(X) : pb0;
  var modes = [['hoje', 'Para hoje', pb.agir], ['agenda', 'Agenda', pb.agenda.length], ['novas', 'Lojas novas', pb.novas.length], ['todas', 'Todas', X.length]];
  var out = '<h1>Prospecção</h1><div class="date">Abertura e qualificação de lojistas · fechamento com o ' + esc(D.prosp.closer || 'closer') + '</div>' +
    '<button class="pbk" data-act="playbook">📘 Playbook e roteiros de mensagem</button> <button class="pbk" data-act="newx">＋ Nova loja para prospectar</button>' +
    '<div class="hero">' + penaSvg() + '<div class="row"><div><b>' + pb0.feitos + '<small style="font-size:22px;color:var(--gray)">/' + D.prosp.meta + '</small></b><span>Toques hoje</span></div>' +
    '<div class="mini"><b>' + pb0.agir + '</b><span>Para agir</span></div><div class="mini"><b>' + pb0.resp + '</b><span>Responderam</span></div><div class="mini"><b>' + pb0.quali + '</b><span>Com o ' + esc(D.prosp.closer || 'closer') + '</span></div></div>' +
    '<div class="prog"><i style="width:' + Math.min(100, Math.round(pb0.feitos / (D.prosp.meta || 1) * 100)) + '%"></i></div></div>' +
    '<div class="seg">' + modes.map(function (m) { return '<button data-pmode="' + m[0] + '" class="' + (S.pmode === m[0] ? 'on' : '') + '">' + m[1] + '<span class="c">' + m[2] + '</span></button>'; }).join('') + '</div>';
  var nf = pfN(), semLoc = pfSemLocal(xs());
  out += '<div class="bar"><input class="search" id="q" type="search" enterkeyhint="search" placeholder="🔎 Buscar loja pelo nome, cidade ou telefone" value="' + esc(S.q) + '">' +
    '<button class="btn pf-btn' + (nf ? ' on' : '') + '" data-act="pfiltros">' + ICON_FILTRO + 'Filtros' + (nf ? ' (' + nf + ')' : '') + '</button></div>';
  if (nf) out += '<div class="pf-res"><span>' + esc(pfResumo()) + ' · <b>' + X.length + (X.length === 1 ? ' loja' : ' lojas') + '</b>' + (semLoc ? ' · ' + semLoc + ' sem localização' : '') + '</span><button class="lnk" data-act="pfLimpar">Limpar</button></div>';
  var lim = 15 + S.pmore;
  if (S.q) {
    var achou = X.filter(function (x) { return match(x, ['loja', 'cidade', 'uf', 'id', 'insta', 'segmento']); })
      .sort(function (a, b) { return sev(xAlert(a)) - sev(xAlert(b)) || String(a.loja).localeCompare(String(b.loja)); });
    if (!achou.length) return out + '<div class="empty">' + penaSvg() + '<p>Nenhuma loja encontrada para “' + esc(S.q) + '”.</p></div>';
    return out + '<p class="hint" style="color:var(--muted);font-size:13px;margin:-4px 0 10px">' + achou.length + (achou.length > 1 ? ' lojas encontradas' : ' loja encontrada') + '</p><div class="list two">' + achou.slice(0, lim).map(xCard).join('') + '</div>' +
      (achou.length > lim ? '<div style="margin-top:10px"><button class="more" data-act="more">Ver mais</button></div>' : '');
  }
  if (S.pmode === 'agenda') {
    if (!pb.agenda.length) return out + '<div class="empty">' + penaSvg() + '<p>Nenhum toque ou retorno agendado.</p></div>';
    var grupos = {}, ordem = [];
    pb.agenda.forEach(function (x) { var k = x.prox < D.today ? 'atrasados' : x.prox; if (!grupos[k]) { grupos[k] = []; ordem.push(k); } grupos[k].push(x); });
    ordem.sort(function (a, b) { return a === 'atrasados' ? -1 : b === 'atrasados' ? 1 : a.localeCompare(b); });
    return out + ordem.slice(0, 20 + Math.floor(S.pmore / 20) * 10).map(function (k) {
      var titulo = k === 'atrasados' ? 'Atrasados' : k === D.today ? 'Hoje' : (rel(k) === br(k) ? '' : rel(k).charAt(0).toUpperCase() + rel(k).slice(1) + ' · ') + new Date(dU(k) + 12 * 36e5).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' });
      return section(titulo, '', grupos[k], xCard, true);
    }).join('');
  }
  if (S.pmode === 'hoje') {
    var falta = Math.max(0, D.prosp.meta - pb0.feitos - pb.atras.length - pb.hoje.length - pb.reativar.length);
    var body = section('Retornos combinados', 'A loja pediu para falar nesta data.', pb.ret, xCard, true) +
      section('Qualificar e passar ao ' + esc(D.prosp.closer || 'closer'), 'Responderam. Descubra decisor, CNPJ, marcas e época de compra.', pb.qualif, xCard, true) +
      section('Toques atrasados', '', pb.atras, xCard, true) +
      section('Toques de hoje', '', pb.hoje, xCard, true) +
      section('Reativar', 'Terminaram a cadência há 60 dias sem resposta.', pb.reativar, xCard, true) +
      section('Comece pelas novas', falta ? 'Faltam ' + falta + ' toques para a meta de hoje. A lista está por prioridade (tier e score).' : 'Meta do dia batida. Se sobrar tempo, siga pela lista.', pb.novas, xCard, true, Math.max(5, Math.min(falta || 5, 15)) + S.pmore);
    return out + (body || '<div class="empty">' + penaSvg() + '<p><b>Nada pendente.</b><br>Sem lojas na sua fila hoje.</p></div>');
  }
  var arr = S.pmode === 'novas' ? pb.novas : X.slice().sort(function (a, b) { return sev(xAlert(a)) - sev(xAlert(b)) || String(a.loja).localeCompare(String(b.loja)); });
  arr = arr.filter(function (x) { return match(x, ['loja', 'cidade', 'uf', 'id', 'insta', 'segmento']); });
  if (!arr.length) return out + '<div class="empty">' + penaSvg() + '<p>Nenhuma loja aqui.</p></div>';
  return out + '<div class="list two">' + arr.slice(0, lim).map(xCard).join('') + '</div>' +
    (arr.length > lim ? '<div style="margin-top:10px"><button class="more" data-act="more">Ver mais ' + Math.min(20, arr.length - lim) + ' de ' + (arr.length - lim) + '</button></div>' : '');
}
function viewClientes() {
  var P = pvs().filter(function (p) { return match(p, ['cliente', 'contato', 'cidade', 'id']) && (!S.soDev || devedor(p)); })
    .sort(function (a, b) { return sev(pvAlert(a)) - sev(pvAlert(b)) || String(a.proxFU || '9').localeCompare(String(b.proxFU || '9')); });
  var all = pvs();
  var ativos = all.filter(function (p) { return p.status !== 'Encerrado' && p.status !== 'Inativo'; }).length;
  var risco = all.filter(function (p) { return p.status === 'Em risco' || (pvAlert(p) || {}).c === 'red'; }).length;
  var geral = veEquipe() && S.vend === 'Todos';
  var rec = soma(all, function (p) { return Number(p.total); }), recMes = soma(all, function (p) { return noMes(p, 'mesTotal'); });
  var vend = soma(all, function (p) { return Number(p.vendTotal); }), vendMes = soma(all, function (p) { return noMes(p, 'vendMes'); });
  var mesTxt = function (v) { return v ? money(v) + ' este mês' : 'nada este mês ainda'; };
  var kpiVenda = geral
    ? '<div class="kpi"><b>' + (rec ? money(rec) : '—') + '</b><span>Receita dos clientes (ERP)</span><i>' + mesTxt(recMes) + '</i></div>'
    : '<div class="kpi"><b>' + money(vend) + '</b><span>' + (veEquipe() && !mesmoNome(S.vend, D.me) ? 'Vendido por ' + esc(S.vend) : 'Vendido por você') + '</span><i>' + mesTxt(vendMes) + '</i></div>';
  var out = '<h1>Clientes</h1><div class="date">Pós-venda: cuide de quem já comprou</div>' +
    '<div class="kpis"><div class="kpi"><b>' + all.length + '</b><span>Clientes</span></div>' +
    '<div class="kpi"><b>' + ativos + '</b><span>Ativos</span></div>' +
    '<div class="kpi"><b>' + risco + '</b><span>Precisam de atenção</span></div>' + kpiVenda + '</div>';
  if (geral && rec) {
    // Receita dividida por quem vendeu (vendedor no Tiny); o resto é de outros vendedores ou sem vendedor no ERP
    var linhas = D.sellers.map(function (v) {
      var dele = all.filter(function (p) { return p.vend === v; });
      return [v, soma(dele, function (p) { return Number(p.vendTotal); }), soma(dele, function (p) { return noMes(p, 'vendMes'); })];
    });
    var outros = rec - vend, outrosMes = recMes - vendMes;
    out += '<div class="lbl" style="margin-top:0">Vendas por vendedor (Olist Tiny)</div><div class="vt">' +
      linhas.map(function (l) { return '<div><span>' + esc(l[0]) + '</span><b>' + money(l[1]) + '</b><small>' + (l[2] ? money(l[2]) + ' no mês' : '—') + '</small></div>'; }).join('') +
      (outros > 0.5 ? '<div class="o"><span>Outros ou sem vendedor</span><b>' + money(outros) + '</b><small>' + (outrosMes > 0.5 ? money(outrosMes) + ' no mês' : '—') + '</small></div>' : '') +
      '</div>';
  }
  var nDev = all.filter(devedor).length;
  out += '<div class="bar"><input class="search" id="q" placeholder="Buscar cliente ou cidade" value="' + esc(S.q) + '">' +
    (nDev ? '<button class="btn" data-act="soDev" style="' + (S.soDev ? 'background:#9B1C1C;color:#fff;border-color:#9B1C1C' : '') + '">Devedores (' + nDev + ')</button>' : '') + '</div>';
  if (!all.length) return out + '<div class="empty">' + penaSvg() + '<p>Quando um lead vira <b>' + esc(GANHO) + '</b>, ele aparece aqui para o pós-venda.</p></div>';
  return out + '<div class="list two">' + P.map(pvCard).join('') + '</div>';
}

/* ---------- ficha do lead ---------- */
var F = null;
var QUICK = [
  { k: 'falei', t: '💬 Conversamos', st: function (l) { return l.status === 'Novo' ? 'Em contato' : l.status; }, acao: 'Retomar conversa', d: 2 },
  { k: 'semresp', t: '📵 Não respondeu', st: function (l) { return l.status === 'Novo' ? 'Em contato' : l.status; }, acao: 'Tentar contato de novo', d: 2, nota: 'Sem resposta.' },
  { k: 'catalogo', t: '📘 Enviei catálogo', st: function () { return 'Catálogo enviado'; }, acao: 'Cobrar retorno do catálogo', d: 3 },
  { k: 'negoc', t: '🤝 Negociando', st: function () { return 'Negociação'; }, acao: 'Fechar pedido', d: 2 },
  { k: 'fechou', t: '🎉 Fechou pedido', st: function () { return GANHO; }, acao: '', d: null },
  { k: 'depois', t: '⏳ Agora não', st: function () { return 'Nutrição'; }, acao: 'Retomar contato', d: 30 },
  { k: 'perdeu', t: '✖ Não vai comprar', st: function () { return PERDIDO; }, acao: '', d: null }
];
function getLead(id) { return D.leads.filter(function (l) { return l.id === id; })[0]; }
function getPV(id) { return D.pv.filter(function (p) { return p.id === id; })[0]; }
function getX(id) { return D.prosp ? D.prosp.rows.filter(function (x) { return x.id === id; })[0] : null; }
function openSheet(html) {
  var sh = document.getElementById('sheet'), p = document.getElementById('panel');
  p.innerHTML = html; sh.classList.remove('hidden'); document.body.style.overflow = 'hidden';
}
function closeSheet() { document.getElementById('sheet').classList.add('hidden'); document.getElementById('panel').classList.remove('wide', 'compact'); document.body.style.overflow = ''; F = null; S.sheet = null; }
function paint(h) {
  var pb = document.querySelector('.pb'), top = pb ? pb.scrollTop : 0;
  if (document.querySelector('#panel .ph') && S.sheet && S.sheet.rendered === F.id) {
    var open = [].map.call(document.querySelectorAll('#panel details'), function (d) { return d.open; });
    var guarda = {}; [].forEach.call(document.querySelectorAll('#visBox [id^="vn-"], #visBox [id^="ve-"]'), function (el) { guarda[el.id] = el.value; });
    document.getElementById('panel').innerHTML = h;
    [].forEach.call(document.querySelectorAll('#panel details'), function (d, i) { if (open[i]) d.open = true; });
    Object.keys(guarda).forEach(function (k) { var el = document.getElementById(k); if (el) el.value = guarda[k]; });
    document.querySelector('.pb').scrollTop = top;
  } else { openSheet(h); S.sheet.rendered = F.id; }
}
function head(title, sub) {
  return '<div class="ph"><div style="min-width:0"><h2>' + esc(title) + '</h2><div class="sub">' + esc(sub) + '</div></div><button class="x" data-act="close" aria-label="Fechar">×</button></div>' + focoBar();
}
function contactRow(phone, nome, email, msgUrl, ig, map) {
  var wa = msgUrl || waLead(phone, nome), d = digits(phone);
  return '<div class="acts five">' +
    '<a class="act w' + (wa ? '' : ' off') + '" href="' + (wa || '#') + '" target="_blank" rel="noopener">' + ICON.chat + 'WhatsApp</a>' +
    '<a class="act' + (d.length >= 10 ? '' : ' off') + '" href="tel:+55' + d + '">' + ICON.phone + 'Ligar</a>' +
    '<a class="act i' + (ig ? '' : ' off') + '" href="' + (ig || '#') + '" target="_blank" rel="noopener">' + ICON.ig + 'Instagram</a>' +
    '<a class="act' + (map ? '' : ' off') + '" href="' + (map || '#') + '" target="_blank" rel="noopener">' + ICON.pin + 'Mapa</a>' +
    '<a class="act' + (email ? '' : ' off') + '" href="mailto:' + esc(email) + '">' + ICON.mail + 'E-mail</a></div>';
}
function dateChips(cur, presets, field, obrig) {
  var h = presets.map(function (p) {
    var v = addDays(D.today, p[1]);
    return '<button class="chip' + (cur === v ? ' on' : '') + '" data-date="' + v + '" data-field="' + field + '">' + p[0] + '</button>';
  }).join('');
  var custom = cur && !presets.some(function (p) { return addDays(D.today, p[1]) === cur; });
  // "Outra data" mostra um campo de data visível (o seletor escondido não abre no computador dentro do Apps Script)
  var aberto = custom || (F && F.dtOpen === field);
  return '<div class="chips">' + h +
    '<button class="chip' + (custom ? ' on' : '') + '" data-dtopen="' + field + '">📅 ' + (custom ? br(cur) : 'Outra data') + '</button>' +
    (cur && !obrig ? '<button class="chip" data-date="" data-field="' + field + '">Sem data</button>' : '') + '</div>' +
    (aberto ? '<div class="dtrow"><input type="date" class="fld" data-datein="' + field + '" min="' + D.today + '" value="' + esc(cur || '') + '" aria-label="Escolher data"><span>Toque no calendário ou digite a data</span></div>' : '');
}
function openLead(id, preset) {
  var l = getLead(id); if (!l) return;
  S.sheet = { type: 'lead', id: id };
  F = { id: id, status: l.status, acao: l.acao, dataAcao: l.dataAcao, temp: l.temp, motivo: l.motivo, pedido: '', nota: '', contato: false, quick: null, resp: l.resp, dados: {}, hist: null, conta: l.conta, vis: null, visTopo: tomaFoco() };
  if (preset && preset !== l.status) applyStatus(preset);
  renderLead();
  focoVisita();
}
function applyQuick(k) {
  var l = getLead(F.id), q = QUICK.filter(function (x) { return x.k === k; })[0];
  if (F.quick === k) { F.quick = null; F.status = l.status; F.acao = l.acao; F.dataAcao = l.dataAcao; F.contato = false; return; }
  F.quick = k; F.contato = true;
  var st = q.st(l); if (ST[st]) F.status = st;
  F.acao = q.acao; F.dataAcao = q.d == null ? '' : addDays(D.today, q.d);
  if (q.nota && !F.nota) F.nota = q.nota;
}
function applyStatus(st) {
  F.status = st;
  var t = (ST[st] || {}).t;
  if (t && t !== 'Aberto') { F.acao = ''; F.dataAcao = ''; }
  else if (t === 'Aberto' && ACAO_ETAPA[st] && (!F.acao || Object.keys(ACAO_ETAPA).some(function (k) { return ACAO_ETAPA[k] === F.acao; }))) F.acao = ACAO_ETAPA[st];
}
function renderLead() {
  if (F && F.modo === 'rapido') return renderRapido();
  var l = getLead(F.id);
  var tipo = (ST[F.status] || {}).t || 'Aberto';
  var sub = [l.loja, [l.cidade, l.uf].filter(Boolean).join('/')].filter(Boolean).join(' · ');
  var a = leadAlert(l);
  var meta = '<div class="meta">' + pill(l.status) +
    (l.origem ? '<span class="tag">' + esc(l.origem) + '</span>' : '') +
    (l.entrada ? '<span class="tag">Entrou ' + rel(msIso(l.entrada)) + '</span>' : '') +
    (l.ultContato ? '<span class="tag">Último contato ' + rel(l.ultContato) + '</span>' : '') +
    (a && a.c === 'red' ? '<span class="tag red">' + esc(a.t) + '</span>' : '') + '</div>';
  var proxBox = l.tipo === 'Aberto' ? '<div class="nextbox' + (a && a.c ? ' ' + a.c : '') + '"><small>Próxima ação</small><b>' + esc(l.status === 'Novo' ? 'Fazer o 1º contato' : (l.acao || 'Definir o próximo passo')) + (l.dataAcao ? ' · ' + rel(l.dataAcao) : '') + '</b></div>' : '';
  var h = head(l.nome || l.loja, sub || l.id) + '<div class="pb">' + (F.visTopo ? visBlock() : '') + contactRow(l.whats, l.nome, l.email, waLead(l.whats, l.nome, l.resp), igFind(l.insta, l.loja || l.nome, l.cidade), mapUrl(l.loja || l.nome, l.cidade, l.uf)) + proxBox + meta +
    '<div class="lbl">O que aconteceu?</div><div class="chips">' +
    QUICK.filter(function (q) { return ST[q.st(l)]; }).map(function (q) { return '<button class="chip q' + (F.quick === q.k ? ' on' : '') + '" data-quick="' + q.k + '">' + q.t + '</button>'; }).join('') + '</div>' +
    '<textarea class="fld" id="f-nota" style="margin-top:8px" placeholder="Anote o que conversaram (opcional)">' + esc(F.nota) + '</textarea>';
  if (tipo === 'Aberto') {
    h += '<div class="lbl">Próximo passo <small>obrigatório</small></div><input class="fld" id="f-acao" list="acoes" placeholder="Ex.: Cobrar retorno do catálogo" value="' + esc(F.acao) + '">' +
      '<datalist id="acoes"><option>Fazer 1º contato</option><option>Enviar catálogo</option><option>Cobrar retorno do catálogo</option><option>Enviar proposta</option><option>Fechar pedido</option><option>Ligar</option><option>Retomar contato</option></datalist>' +
      '<div style="margin-top:8px">' + dateChips(F.dataAcao, [['Hoje', 0], ['Amanhã', 1], ['+3 dias', 3], ['+7 dias', 7], ['+15 dias', 15]], 'dataAcao', true) + '</div>';
  }
  h += '<div class="lbl">Etapa</div><div class="chips scroll">' +
    D.status.map(function (s) { return '<button class="chip' + (F.status === s.s ? ' on' : '') + '" data-st="' + esc(s.s) + '">' + esc(s.s) + '</button>'; }).join('') + '</div>';
  if (F.status === PERDIDO) {
    h += '<div class="lbl">Por que não vai comprar?</div><select class="fld" id="f-motivo"><option value="">Escolha o motivo</option>' +
      D.motivos.map(function (m) { return '<option' + (F.motivo === m ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('') + '</select>';
  }
  if (tipo === 'Ganho' && l.status !== F.status) {
    h += '<div class="lbl">Valor do 1º pedido <small>opcional</small></div><input class="fld" id="f-pedido" inputmode="decimal" placeholder="R$ 0,00" value="' + esc(F.pedido) + '">' +
      '<div class="note">O cliente vai para o pós-venda (aba Clientes) com o primeiro follow-up agendado.</div>';
  }
  if (tipo === 'Aberto') {
    h += '<div class="lbl">Temperatura</div><div class="chips">' + D.temps.map(function (t) { return '<button class="chip' + (F.temp === t ? ' on' : '') + '" data-temp="' + esc(t) + '"><span class="temp ' + esc(t) + '" style="display:inline-block;margin-right:6px"></span>' + esc(t) + '</button>'; }).join('') + '</div>';
  }
  if (D.admin) {
    h += '<div class="lbl">Responsável</div><select class="fld" id="f-resp"><option value="">— sem responsável —</option>' +
      D.sellers.map(function (s) { return '<option' + (F.resp === s ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select>';
  }
  if (l.pedERP) {
    h += '<div class="lbl">No ERP (Olist Tiny)</div><div class="mx"><div><b>' + l.pedERP + '</b><span>Pedidos</span></div><div><b>' + money(l.totalERP) + '</b><span>Total comprado</span></div></div>' +
      (l.ultPedERP ? '<div class="note">Último pedido ' + rel(l.ultPedERP) + ' (' + br(l.ultPedERP) + ')</div>' : '');
  }
  var dv = function (k) { return F.dados[k] !== undefined ? F.dados[k] : (l[k] === '' || l[k] == null ? '' : l[k]); };
  h += '<details><summary>Dados do lead</summary>' +
    '<div class="grid2"><div class="f"><label>Nome</label><input class="fld" data-dado="nome" value="' + esc(dv('nome')) + '"></div>' +
    '<div class="f"><label>Loja</label><input class="fld" data-dado="loja" value="' + esc(dv('loja')) + '"></div>' +
    '<div class="f"><label>WhatsApp</label><input class="fld" data-dado="whats" inputmode="tel" value="' + esc(dv('whats')) + '"></div>' +
    '<div class="f"><label>E-mail</label><input class="fld" data-dado="email" inputmode="email" value="' + esc(dv('email')) + '"></div>' +
    '<div class="f"><label>Cidade</label><input class="fld" data-dado="cidade" value="' + esc(dv('cidade')) + '"></div>' +
    '<div class="f"><label>UF</label><select class="fld" data-dado="uf"><option></option>' + D.ufs.map(function (u) { return '<option' + (dv('uf') === u ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select></div>' +
    '<div class="f"><label>CNPJ / CPF</label><input class="fld" data-dado="doc" value="' + esc(dv('doc')) + '"></div>' +
    '<div class="f"><label>Instagram</label><input class="fld" data-dado="insta" autocapitalize="off" value="' + esc(dv('insta')) + '" placeholder="@perfildaloja"></div>' +
    '<div class="f"><label>Potencial (R$)</label><input class="fld" data-dado="potencial" inputmode="decimal" value="' + esc(dv('potencial')) + '"></div></div>' +
    '<div class="note">' + esc(l.id) + (l.resp ? ' · responsável: ' + esc(l.resp) : ' · sem responsável (ao salvar, fica com você)') + '</div></details>' +
    histBlock(l.obs) + (F.visTopo ? '' : visBlock());
  h += '</div><div class="pf"><button class="btn primary" data-act="saveLead" id="btnSave">Salvar</button></div>';
  paint(h);
}
function histBlock(obs) {
  return '<details id="d-hist"><summary>Linha do tempo <small>conversas, notas do Tiny, portal e visitas</small></summary>' +
    '<ul class="hist tl" id="histList">' + histHtml() + '</ul>' + (obs ? '<details class="obsd"><summary>Anotações</summary><div class="obs">' + esc(obs) + '</div></details>' : '') + '</details>';
}
function histHtml() {
  if (!F || F.hist == null) return '<li><small>Toque para carregar…</small></li>';
  if (!F.hist.length) return '<li><small>Sem registros.</small></li>';
  return F.hist.map(function (x) {
    var d = new Date(x.t), k = x.k || '';
    var cls = k === 'nf' ? 'nf' : k === 'visita' ? 'vis' : /portal/i.test(x.canal || '') ? 'pt' : k === 'toque' ? 'tq' : '';
    var tit = esc(x.ev) + (x.valor != null && x.valor !== '' ? ' · ' + moneyC(x.valor) : '') + (x.pecas ? ' · ' + nf(x.pecas) + ' peças' : '');
    var quando = k === 'nf' ? d.toLocaleDateString('pt-BR') : d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return '<li class="' + cls + '">' + tit + (x.para && x.de !== x.para ? ' <small>(' + esc(x.de || '—') + ' → ' + esc(x.para) + ')</small>' : '') +
      (x.txt ? '<div class="tx">' + esc(x.txt) + '</div>' : '') +
      '<small>' + quando + (x.por ? ' · ' + esc(k === 'nf' ? 'vendedor: ' + x.por : x.por) : '') + '</small></li>';
  }).join('');
}
function loadHist() {
  if (!F || F.hist != null || !S.sheet || ['lead', 'x', 'pv'].indexOf(S.sheet.type) < 0) return;
  var id = F.id;
  sb.rpc('crm_timeline', { p_id: id }).then(function (r) { if (r.error) throw new Error(traduzErro(r.error.message)); return r.data || []; }).then(function (h) { if (F && F.id === id) { F.hist = h; var el = document.getElementById('histList'); if (el) el.innerHTML = histHtml(); } })
    .catch(function (e) { toast(e.message, true); });
}
function readLeadInputs() {
  var g = function (id) { var el = document.getElementById(id); return el ? el.value : undefined; };
  if (g('f-nota') !== undefined) F.nota = g('f-nota');
  if (g('f-acao') !== undefined) F.acao = g('f-acao');
  if (g('f-motivo') !== undefined) F.motivo = g('f-motivo');
  if (g('f-pedido') !== undefined) F.pedido = g('f-pedido');
  if (g('f-resp') !== undefined) F.resp = g('f-resp');
  document.querySelectorAll('[data-dado]').forEach(function (el) { F.dados[el.getAttribute('data-dado')] = el.value; });
}
function busy(btn, on, txt) { btn.disabled = on; btn.textContent = on ? 'Salvando…' : txt; }
// pedido de visita preenchido e não registrado: o Salvar da ficha avisa em vez de perder
function visitaPendente() {
  var d = document.getElementById('vn-data'), h = document.getElementById('vn-hora'), o = document.getElementById('vn-obs'), di = document.getElementById('vn-dia');
  return !!((d && d.value) || (h && h.value.trim()) || (o && o.value.trim()) || (di && di.value));
}
function avisaVisita() {
  if (!visitaPendente()) return false;
  toast('Você preencheu um pedido de visita. Toque em “+ Registrar pedido de visita” ou apague os campos antes de salvar.', true);
  var dv = document.getElementById('d-vis'); if (dv) dv.open = true;
  var b = document.querySelector('[data-act="visNew"]'); if (b) b.scrollIntoView({ behavior: 'smooth', block: 'center' });
  return true;
}
function saveLead() {
  if (avisaVisita()) return;
  readLeadInputs();
  var l = getLead(F.id), ch = {};
  var tipo = (ST[F.status] || {}).t;
  if (F.status !== l.status) ch.status = F.status;
  if (F.status === PERDIDO && !F.motivo) { toast('Escolha o motivo de perda.', true); return; }
  if (F.status === PERDIDO && F.motivo !== l.motivo) ch.motivo = F.motivo;
  if ((F.acao || '') !== (l.acao || '')) ch.acao = F.acao || '';
  if ((F.dataAcao || '') !== (l.dataAcao || '')) ch.dataAcao = F.dataAcao || '';
  if ((F.temp || '') !== (l.temp || '')) ch.temp = F.temp || '';
  if (tipo === 'Ganho' && F.pedido) ch.pedido = F.pedido;
  if (F.nota && F.nota.trim()) { ch.nota = F.nota.trim(); ch.contato = true; }
  if (F.contato) ch.contato = true;
  if (D.admin && (F.resp || '') !== (l.resp || '')) ch.resp = F.resp || '';
  Object.keys(F.dados).forEach(function (k) { if (String(F.dados[k]) !== String(l[k] == null ? '' : l[k])) ch[k] = F.dados[k]; });
  if (!Object.keys(ch).length) { fimSalvar(''); return; }
  // v4: lead aberto sempre sai com próximo passo e data (venda por atividade)
  var atividade = ['status', 'contato', 'nota', 'acao', 'dataAcao', 'temp'].some(function (k) { return k in ch; });
  if (tipo === 'Aberto' && atividade) {
    if (!String(F.acao || '').trim()) { F.acao = ACAO_ETAPA[F.status] || 'Retomar contato'; ch.acao = F.acao; }
    if (!F.dataAcao) { toast('Escolha quando é o próximo passo (Hoje, Amanhã, +3 dias…).', true); var dc = document.querySelector('[data-field="dataAcao"]'); if (dc) dc.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (F.dataAcao < D.today) { toast('A data do próximo passo já passou. Escolha hoje ou uma data futura.', true); return; }
  }
  var btn = document.getElementById('btnSave'); busy(btn, true);
  call('crmUpdateLead', F.id, ch).then(function (res) {
    var saiu = replaceLead(res.lead);
    if (res.pv) upsertPV(res.pv);
    syncProspFromLead(res.lead, !!ch.status);
    fimSalvar(res.pv && ch.status ? '🎉 Pedido fechado! O cliente foi para o pós-venda.' : saiu ? 'Salvo ✓ O lead passou para ' + res.lead.resp + '.' : 'Salvo ✓' + (res.lead && res.lead.dataAcao ? ' Próximo: ' + (res.lead.acao || '') + ' ' + rel(res.lead.dataAcao) + '.' : ''));
  }).catch(function (e) { busy(btn, false, 'Salvar'); toast(e.message || 'Não consegui salvar', true); });
}
/* devolve true se o lead saiu da carteira de quem está usando (ex.: passou para o closer) */
function replaceLead(nl) {
  if (!nl) return false;
  var fora = !D.admin && nl.resp && !mesmoNome(nl.resp, D.me);
  for (var i = 0; i < D.leads.length; i++) if (D.leads[i].id === nl.id) { if (fora) D.leads.splice(i, 1); else D.leads[i] = nl; return fora; }
  if (!fora) D.leads.push(nl);
  return fora;
}
function upsertPV(p) { for (var i = 0; i < D.pv.length; i++) if (D.pv[i].id === p.id) { if (!p.insta) p.insta = D.pv[i].insta; D.pv[i] = p; return; } D.pv.push(p); }
function upsertX(x) { if (!D.prosp) return; for (var i = 0; i < D.prosp.rows.length; i++) if (D.prosp.rows[i].id === x.id) { D.prosp.rows[i] = x; return; } D.prosp.rows.push(x); }
function syncProspFromLead(l, mudou) {
  if (!D.prosp || !l || !mudou) return;
  D.prosp.rows.forEach(function (x) {
    if (x.lead !== l.id) return;
    var doSdr = x.status === PSK.RESPONDEU || x.status === PSK.QUALIFICADO;
    var fila = [PSK.ABORDAR, PSK.CADENCIA, PSK.SEM_RETORNO, PSK.JA_LEAD].indexOf(x.status) >= 0;
    if (l.tipo === 'Ganho') { if (doSdr || fila) { x.status = doSdr ? PSK.CLIENTE : PSK.JA_CLIENTE; x.proxPasso = 'Cliente'; x.prox = ''; } }
    else if (x.status === PSK.RESPONDEU && ['Qualificado', 'Catálogo enviado', 'Negociação'].indexOf(l.status) >= 0 && mesmoNome(l.resp, D.prosp.closer)
             && String(x.decisor || '').trim() && String(x.cnpj || '').trim()) { x.status = PSK.QUALIFICADO; x.proxPasso = 'Com o ' + D.prosp.closer; x.prox = ''; }
  });
}

/* ---------- ficha da loja (prospecção) ---------- */
function openX(id, viaContato) {
  var x = getX(id); if (!x) return;
  S.sheet = { type: 'x', id: id };
  F = { id: id, etapa: viaContato ? etapaSugerida(x) : '', res: '', nota: '', q: {}, ret: x.proxPasso === 'Retorno solicitado' ? x.prox : '', xresp: x.resp || '', conta: x.conta, vis: null, visTopo: tomaFoco() };
  renderX();
  focoVisita();
}
function renderX() {
  if (F && F.modo === 'rapido') return renderRapido();
  var x = getX(F.id), sug = etapaSugerida(x), etapaRot = F.etapa || sug || x.proxPasso;
  var a = xAlert(x), closer = D.prosp.closer || 'closer';
  var resp = x.status === PSK.RESPONDEU || F.res === 'resp';
  var jaCli = !!PSK.JA_CLIENTE && x.status === PSK.JA_CLIENTE;
  var jaLead = !!PSK.JA_LEAD && x.status === PSK.JA_LEAD;
  var fech = x.status === PSK.QUALIFICADO || x.status === PSK.CLIENTE || jaCli || jaLead;
  var sub = [[x.cidade, x.uf].filter(Boolean).join('/'), x.tier ? 'Tier ' + x.tier : '', x.score !== '' ? 'score ' + x.score : ''].filter(Boolean).join(' · ');
  var wa = waUrl(x.whats, resp ? '' : roteiro(x, etapaRot));
  var d = digits(x.whats);
  var h = head(x.loja, sub) + '<div class="pb">' + (F.visTopo ? visBlock() : '') +
    '<div class="acts four">' +
    '<a class="act w' + (wa ? '' : ' off') + '" href="' + (wa || '#') + '" target="_blank" rel="noopener" data-xc="wa">' + ICON.chat + 'WhatsApp</a>' +
    '<a class="act i' + (x.insta ? '' : ' off') + '" href="' + (igUrl(x.insta) || '#') + '" target="_blank" rel="noopener" data-xc="ig">' + ICON.ig + 'Instagram</a>' +
    '<a class="act' + (d.length >= 10 ? '' : ' off') + '" href="tel:+55' + d + '" data-xc="tel">' + ICON.phone + 'Ligar</a>' +
    '<a class="act" href="https://www.google.com/maps/search/' + encodeURIComponent([x.loja, x.cidade, x.uf].join(' ')) + '" target="_blank" rel="noopener">' + ICON.pin + 'Mapa</a></div>' +
    '<div class="meta">' + pill(x.status, XST) + (x.segmento ? '<span class="tag">' + esc(x.segmento) + '</span>' : '') +
    (x.ultToque ? '<span class="tag">Último toque ' + rel(x.ultToque) + '</span>' : '') + (x.wa === 'Não' ? '<span class="tag">Telefone fixo</span>' : '') +
    (a && a.c === 'red' ? '<span class="tag red">' + esc(a.t) + '</span>' : '') + '</div>';
  if (!resp && !fech && F.res !== 'cliente') {
    h += '<div class="lbl">Mensagem do toque <small>' + esc(etapaRot || '') + '</small></div><div class="script">' + esc(roteiro(x, etapaRot)) + '</div>' +
      '<div class="note">O botão WhatsApp já abre com essa mensagem. Revise antes de enviar.</div>' +
      '<div class="lbl">Qual toque você fez agora?</div><div class="chips">' +
      D.prosp.etapas.map(function (e) { return '<button class="chip' + (e.e === sug ? ' sug' : '') + (F.etapa === e.e ? ' on' : '') + '" data-etapa="' + esc(e.e) + '">' + esc(e.e) + '</button>'; }).join('') + '</div>' +
      (F.etapa ? '<div class="note">Próximo toque agendado sozinho: ' + esc(((D.prosp.etapas.filter(function (e) { return e.e === F.etapa; })[0]) || {}).prox || '') + ' ' + (function (dt) { return rel(dt) + (/^em /.test(rel(dt)) ? ' (' + ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][new Date(dU(dt)).getUTCDay()] + ', ' + br(dt) + ')' : ''); })(dataToque(D.today, ((D.prosp.etapas.filter(function (e) { return e.e === F.etapa; })[0]) || {}).dias || 0)) + ', contando só dias úteis.</div>' : '');
  }
  if (!fech) {
    h += '<div class="lbl">Resultado</div><div class="chips">' +
      (x.status !== PSK.RESPONDEU ? '<button class="chip q' + (F.res === 'resp' ? ' on' : '') + '" data-res="resp">🎉 Respondeu</button>' : '') +
      '<button class="chip q' + (F.res === 'semint' ? ' on' : '') + '" data-res="semint">✖ Sem interesse</button>' +
      '<button class="chip q' + (F.res === 'fora' ? ' on' : '') + '" data-res="fora">Fora do perfil</button>' +
      (PSK.JA_CLIENTE ? '<button class="chip q' + (F.res === 'cliente' ? ' on' : '') + '" data-res="cliente">⭐ Já é cliente</button>' : '') + '</div>' +
      (F.res === 'cliente' ? '<div class="note">A loja já compra da Indião: sai da cadência e da fila, não conta no Placar como prospecção nova. Se puder, anote com quem ela compra (Pedro, site, representante).</div>' : '');
  }
  if (resp) {
    var q = function (k) { return F.q[k] !== undefined ? F.q[k] : (x[k] || ''); };
    h += '<div class="lbl">Qualificação <small>para passar ao ' + esc(closer) + '</small></div><div class="qbox">' +
      '<div class="f"><label>Quem decide as compras? *</label><input class="fld" data-q="decisor" value="' + esc(q('decisor')) + '" placeholder="Nome do decisor"></div>' +
      '<div class="f"><label>CNPJ *</label><input class="fld" data-q="cnpj" inputmode="numeric" value="' + esc(q('cnpj')) + '" placeholder="00.000.000/0000-00"></div>' +
      '<div class="f"><label>Marcas que trabalha</label><input class="fld" data-q="marcas" value="' + esc(q('marcas')) + '"></div>' +
      '<div class="grid2"><div class="f"><label>Público</label><input class="fld" data-q="publico" value="' + esc(q('publico')) + '"></div>' +
      '<div class="f"><label>Época de compra</label><input class="fld" data-q="epoca" value="' + esc(q('epoca')) + '"></div></div>' +
      '<button class="btn dark" style="width:100%;margin-top:4px" data-act="passar">Passar para o ' + esc(closer) + ' →</button>' +
      '<div class="note">Com decisor e CNPJ, o lead vai para o ' + esc(closer) + ' com tudo anotado. Avise o ' + esc(closer) + ' pelo WhatsApp: o aviso automático ainda não está ligado.</div></div>';
  }
  if (fech) {
    h += '<div class="warn" style="background:var(--wa-soft);color:var(--wa)">' + (jaCli ? '⭐ Já era cliente da Indião. Fora da cadência de prospecção.' : jaLead ? 'A loja já é lead (' + esc(x.proxPasso || 'com outro vendedor') + '). Fora da cadência de prospecção.' : x.status === PSK.CLIENTE ? 'Virou cliente 🎉' : 'Já está com o ' + esc(closer) + ' para fechar.') + (x.lead ? ' Lead ' + esc(x.lead) + '.' : '') + '</div>' +
      (jaCli ? '<div class="note">Marcou por engano? ' + (D.admin ? 'Corrija o status em "Dados da loja", logo abaixo.' : 'Avise o gestor para corrigir.') + '</div>' : '');
  }
  if (!fech && F.res !== 'semint' && F.res !== 'fora' && F.res !== 'cliente') {
    h += '<div class="lbl">Retorno pedido pela loja <small>opcional</small></div>' +
      dateChips(F.ret, [['Amanhã', 1], ['+3 dias', 3], ['+7 dias', 7], ['+15 dias', 15], ['+30 dias', 30]], 'ret') +
      '<div class="note">A loja pediu para falar depois? Marque a data: ela sai da fila de hoje e volta na Agenda no dia certo.</div>';
  }
  h += '<div class="lbl">Anotação <small>opcional</small></div><textarea class="fld" id="f-nota" placeholder="Ex.: falei com a dona, pediu retorno depois do dia 10">' + esc(F.nota) + '</textarea>';
  // Gestor pode trocar quem aborda a loja (a divisão automática não impede ajuste manual)
  if (D.admin) {
    h += '<div class="lbl">Quem aborda esta loja</div><select class="fld" id="f-xresp"><option value="">— sem responsável —</option>' +
      D.sellers.map(function (s) { return '<option' + (F.xresp === s ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select>';
  }
  h += '<details><summary>Dados da loja</summary><div class="grid2">' +
    '<div class="f"><label>Telefone</label><input class="fld" data-q="whats" inputmode="tel" value="' + esc(F.q.whats !== undefined ? F.q.whats : x.whats) + '"></div>' +
    '<div class="f"><label>Instagram</label><input class="fld" data-q="insta" value="' + esc(F.q.insta !== undefined ? F.q.insta : x.insta) + '" placeholder="@loja"></div></div>' +
    (D.admin ? '<div class="f"><label>Status (correção do gestor)</label><select class="fld" id="f-xstatus">' + D.prosp.status.map(function (s) { return '<option' + ((F.xstatus || x.status) === s.s ? ' selected' : '') + '>' + esc(s.s) + '</option>'; }).join('') + '</select></div>' : '') +
    (x.sinais ? '<div class="note"><b>Levantamento:</b> ' + esc(x.sinais) + '</div>' : '') +
    (x.endereco ? '<div class="note"><b>Endereço:</b> ' + esc(x.endereco) + '</div>' : '') +
    (x.nota !== '' && x.nota != null ? '<div class="note"><b>Google:</b> nota ' + esc(x.nota) + (x.aval ? ' · ' + esc(x.aval) + ' avaliações' : '') + '</div>' : '') +
    '<div class="note">' + esc(x.id) + (x.resp ? ' · com ' + esc(x.resp) : '') + (x.lead ? ' · lead ' + esc(x.lead) : '') + '</div></details>' +
    histBlock(x.obs) +
    (F.visTopo ? '' : visBlock()) + '</div><div class="pf"><button class="btn primary" data-act="saveX" id="btnSave">Salvar</button></div>';
  paint(h);
}
function readX() {
  var n = document.getElementById('f-nota'); if (n) F.nota = n.value;
  var xr = document.getElementById('f-xresp'); if (xr) F.xresp = xr.value;
  var xs = document.getElementById('f-xstatus'); if (xs) F.xstatus = xs.value;
  document.querySelectorAll('[data-q]').forEach(function (el) { F.q[el.getAttribute('data-q')] = el.value; });
}
function saveX(passar) {
  if (avisaVisita()) return;
  readX();
  var x = getX(F.id), ch = {};
  Object.keys(F.q).forEach(function (k) { if (String(F.q[k]) !== String(x[k] || '')) ch[k] = F.q[k]; });
  if (F.etapa) ch.etapa = F.etapa;
  if (D.admin && (F.xresp || '') !== (x.resp || '')) ch.resp = F.xresp || '';
  if (D.admin && F.xstatus && F.xstatus !== x.status) ch.status = F.xstatus;
  if (F.nota.trim()) ch.nota = F.nota.trim();
  if (F.res === 'resp') ch.status = PSK.RESPONDEU;
  if (F.res === 'semint') ch.status = PSK.SEM_INTERESSE;
  if (F.res === 'fora') ch.status = PSK.FORA;
  if (F.res === 'cliente' && PSK.JA_CLIENTE) { ch.status = PSK.JA_CLIENTE; delete ch.etapa; }
  var retAntes = x.proxPasso === 'Retorno solicitado' ? x.prox : '';
  if ((F.ret || '') !== (retAntes || '') && F.res !== 'semint' && F.res !== 'fora' && F.res !== 'cliente') {
    if (F.ret) { ch.prox = F.ret; ch.proxPasso = 'Retorno solicitado'; }
    else if (retAntes) { ch.prox = ''; ch.proxPasso = ''; }
  }
  if (passar) {
    var dec = F.q.decisor !== undefined ? F.q.decisor : x.decisor, cnpj = F.q.cnpj !== undefined ? F.q.cnpj : x.cnpj;
    if (!String(dec || '').trim() || !String(cnpj || '').trim()) { toast('Preencha quem decide e o CNPJ para passar ao ' + D.prosp.closer + '.', true); return; }
    if (x.status !== PSK.RESPONDEU && !ch.status) ch.status = PSK.RESPONDEU;
    ch.passar = true;
  }
  if (!Object.keys(ch).length) { fimSalvar(''); return; }
  var btn = document.getElementById('btnSave'); busy(btn, true);
  var id = F.id;
  var go = function (c) { return call('crmUpdateProsp', id, c); };
  var p;
  if (ch.passar) {
    delete ch.passar;
    p = (ch.status === PSK.RESPONDEU || Object.keys(ch).length ? go(ch) : Promise.resolve(null)).then(function () { return go({ status: PSK.QUALIFICADO }); });
  } else p = go(ch);
  p.then(function (res) {
    upsertX(res.prosp);
    if (res.lead) replaceLead(res.lead);
    fimSalvar(res.aviso ? '✓ ' + res.prosp.loja + ' ' + res.aviso + '.' : ch.status && ch.status === PSK.JA_CLIENTE ? '⭐ ' + res.prosp.loja + ' marcada como já cliente ✓' : ch.resp !== undefined && !ch.etapa && !ch.status ? (ch.resp ? 'Loja passada para ' + ch.resp + ' ✓' : 'Loja ficou sem responsável ✓') : ch.proxPasso === 'Retorno solicitado' ? 'Retorno agendado para ' + br(res.prosp.prox) + ' ✓' : ch.etapa ? 'Toque registrado ✓ Próximo: ' + (res.prosp.proxPasso || '—') + ' ' + rel(res.prosp.prox) : 'Salvo ✓');
  }).catch(function (e) { busy(btn, false, 'Salvar'); toast(e.message || 'Não consegui salvar', true); });
}

/* ---------- ficha do cliente (pós-venda) ---------- */
var PQUICK = [
  { k: 'falei', t: '💬 Falei com o cliente', contato: true, d: 30 },
  { k: 'semresp', t: '📵 Não respondeu', contato: false, d: 2, nota: 'Tentativa sem resposta.' },
  { k: 'problema', t: '⚠️ Tem um problema', contato: true, d: 2, tipo: 'Resolver problema' },
  { k: 'repor', t: '📦 Vai repor estoque', contato: true, d: 7, tipo: 'Giro de vendas / reposição' }
];
function openPV(id) {
  var p = getPV(id); if (!p) return;
  S.sheet = { type: 'pv', id: id };
  F = { id: id, status: p.status, proxFU: p.proxFU, tipoFU: p.tipoFU, satisf: p.satisf, nota: '', contato: false, quick: null, conta: p.conta, vis: null, visTopo: tomaFoco() };
  renderPV();
  focoVisita();
}
function renderPV() {
  if (F && F.modo === 'rapido') return renderRapido();
  var p = getPV(F.id);
  var ds = semCompra(p), ticket = p.nPed ? p.total / p.nPed : '';
  var h = head(p.cliente, [p.contato, p.cidade].filter(Boolean).join(' · ')) +
    '<div class="pb">' + (D.admin ? donoSel(p) : veEquipe() ? '<div class="dono-box">' + ICON_DONO + ' Carteira de <b>' + (mesmoNome(p.vend, D.me) ? 'você' : esc(p.vend || 'ninguém')) + '</b></div>' : '') + (F.visTopo ? visBlock() : '') + contactRow(p.whats, p.contato, '', waLead(p.whats, p.contato, p.vend), igFind(p.insta, p.cliente, String(p.cidade || '').split('/')[0]), mapUrl(p.cliente, p.cidade, '')) +
    '<div class="mx"><div><b>' + (p.nPed || 0) + '</b><span>Pedidos</span></div><div><b>' + (p.total ? money(p.total) : '—') + '</b><span>Total comprado</span></div>' +
    '<div><b>' + (ticket ? money(ticket) : '—') + '</b><span>Ticket médio</span></div><div><b>' + (ds != null ? ds + ' dias' : '—') + '</b><span>Sem comprar</span></div></div>' +
    pvShareNote(p) +
    (p.ultContato ? '<div class="note">Último contato ' + rel(p.ultContato) + (p.resultado ? ': ' + esc(p.resultado) : '') + '</div>' : '') +
    '<div class="lbl">Registrar follow-up</div><div class="chips">' +
    PQUICK.map(function (q) { return '<button class="chip q' + (F.quick === q.k ? ' on' : '') + '" data-pquick="' + q.k + '">' + q.t + '</button>'; }).join('') + '</div>' +
    '<textarea class="fld" id="f-nota" style="margin-top:8px" placeholder="Como foi? (vira o resultado do último contato)">' + esc(F.nota) + '</textarea>' +
    '<div class="lbl">Próximo follow-up</div>' + dateChips(F.proxFU, [['Amanhã', 1], ['+7 dias', 7], ['+15 dias', 15], ['+30 dias', 30], ['+60 dias', 60]], 'proxFU', F.status !== 'Encerrado' && F.status !== 'Inativo') +
    '<select class="fld" id="f-tipo" style="margin-top:8px">' + D.fuTipos.map(function (t) { return '<option' + (F.tipoFU === t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select>' +
    '<div class="lbl">Situação</div><div class="chips">' + D.pvStatus.map(function (s) { return '<button class="chip' + (F.status === s.s ? ' on' : '') + '" data-pst="' + esc(s.s) + '">' + esc(s.s) + '</button>'; }).join('') + '</div>' +
    '<div class="lbl">Satisfação</div><div class="chips stars">' + [1, 2, 3, 4, 5].map(function (n) { return '<button class="' + (String(F.satisf) === String(n) ? 'on' : '') + '" data-sat="' + n + '">' + n + '★</button>'; }).join('') + '</div>' +
    histBlock(p.obs) +
    '<div class="note">' + esc(p.id) + ' · carteira de ' + esc(p.vend) + (p.primPed ? ' · cliente desde ' + br(p.primPed) : '') + '</div>' +
    (F.visTopo ? '' : visBlock()) + '</div><div class="pf"><button class="btn primary" data-act="savePV" id="btnSave">Salvar</button></div>';
  paint(h);
}
function readPV() { var n = document.getElementById('f-nota'), t = document.getElementById('f-tipo'); if (n) F.nota = n.value; if (t) F.tipoFU = t.value; }
function savePV() {
  if (avisaVisita()) return;
  var p = getPV(F.id), ch = {};
  readPV();
  if (F.status !== p.status) ch.status = F.status;
  if ((F.proxFU || '') !== (p.proxFU || '')) ch.proxFU = F.proxFU || '';
  if (F.tipoFU !== p.tipoFU) ch.tipoFU = F.tipoFU;
  if (String(F.satisf || '') !== String(p.satisf || '')) ch.satisf = F.satisf || '';
  if (F.nota.trim()) ch.nota = F.nota.trim();
  if (F.contato) ch.contato = true;
  if (!Object.keys(ch).length) { fimSalvar(''); return; }
  // v4: cliente ativo sempre tem o próximo follow-up com data
  if (F.status !== 'Encerrado' && F.status !== 'Inativo' && !F.proxFU) { toast('Escolha a data do próximo follow-up.', true); return; }
  var btn = document.getElementById('btnSave'); busy(btn, true);
  call('crmUpdatePV', F.id, ch).then(function (np) { upsertPV(np); fimSalvar('Salvo ✓' + (np.proxFU ? ' Próximo follow-up ' + rel(np.proxFU) + '.' : '')); })
    .catch(function (e) { busy(btn, false, 'Salvar'); toast(e.message || 'Não consegui salvar', true); });
}

/* ---------- novo lead ---------- */
function openNew() {
  S.sheet = { type: 'new' };
  var opt = function (arr, sel) { return arr.map(function (x) { return '<option' + (x === sel ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join(''); };
  var h = head('Novo lead', 'Lojista que chegou por fora do site') +
    '<form class="pb" id="fNew" autocomplete="off">' +
    '<div class="f"><label>Nome da loja *</label><input class="fld" name="loja" required></div>' +
    '<div class="f"><label>WhatsApp *</label><input class="fld" name="whatsapp" inputmode="tel" placeholder="(11) 99999-9999"></div>' +
    '<div class="grid2"><div class="f"><label>Cidade *</label><input class="fld" name="cidade"></div>' +
    '<div class="f"><label>UF</label><select class="fld" name="uf"><option></option>' + opt(D.ufs) + '</select></div></div>' +
    '<div class="note">Entra na sua fila de hoje com "Fazer 1º contato". O resto é opcional.</div>' +
    '<details style="margin-top:10px"><summary>Mais dados (opcional)</summary>' +
    '<div class="f"><label>Nome do contato</label><input class="fld" name="nome"></div>' +
    '<div class="f"><label>E-mail</label><input class="fld" name="email" inputmode="email"></div>' +
    '<div class="grid2"><div class="f"><label>Origem</label><select class="fld" name="origem">' + opt(D.origens.filter(function (o) { return o.indexOf('RD Station') < 0; }), 'WhatsApp') + '</select></div>' +
    '<div class="f"><label>Temperatura</label><select class="fld" name="temperatura"><option></option>' + opt(D.temps) + '</select></div></div>' +
    (D.admin ? '<div class="f"><label>Responsável</label><select class="fld" name="responsavel">' + opt(D.sellers, D.sellers[0]) + '</select></div>' : '') +
    '<div class="f"><label>CNPJ / CPF</label><input class="fld" name="cnpj" inputmode="numeric"></div>' +
    '<div class="f"><label>Próximo passo</label><input class="fld" name="proxima_acao" value="Fazer 1º contato"></div>' +
    '<div class="f"><label>Quando</label><input class="fld" type="date" name="data_proxima_acao" value="' + D.today + '"></div>' +
    '<div class="f"><label>Observações</label><textarea class="fld" name="obs"></textarea></div></details>' +
    '<div id="dupBox"></div></form>' +
    '<div class="pf"><button class="btn" data-act="close">Cancelar</button><button class="btn primary" data-act="saveNew" id="btnSave">Salvar lead</button></div>';
  openSheet(h);
}
function saveNew(force) {
  var f = {}; new FormData(document.getElementById('fNew')).forEach(function (v, k) { f[k] = String(v).trim(); });
  if (!f.loja) { toast('Informe o nome da loja.', true); return; }
  if (digits(f.whatsapp).length < 10) { toast('Informe o WhatsApp com DDD.', true); return; }
  if (!f.cidade) { toast('Informe a cidade da loja.', true); return; }
  if (force) f.forcar = true;
  var btn = document.getElementById('btnSave'); busy(btn, true);
  call('crmAddLead', f).then(function (res) {
    busy(btn, false, 'Salvar lead');
    if (res.duplicate) {
      document.getElementById('dupBox').innerHTML = '<div class="warn">Esse contato já existe: <b>' + esc(res.id) + ' · ' + esc(res.nome) + '</b>' +
        (res.resp ? ' (com ' + esc(res.resp) + ')' : '') + '.<div class="chips" style="margin-top:8px">' +
        (res.visivel && getLead(res.id) ? '<button class="chip" data-lead-open="' + esc(res.id) + '">Abrir a ficha</button>' : '') +
        '<button class="chip" data-act="forceNew">Salvar mesmo assim</button></div></div>';
      document.getElementById('dupBox').scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (res.lead) replaceLead(res.lead);
    closeSheet(); S.tab = 'hoje'; render(); toast('Lead ' + res.id + ' criado ✓');
  }).catch(function (e) { busy(btn, false, 'Salvar lead'); toast(e.message || 'Não consegui salvar', true); });
}

/* ---------- moldura ---------- */
function nav() {
  // v4: menu de baixo com no máximo 4 itens e o "+", por papel; no computador, todas as abas do papel no topo
  var f = filaHoje(), pb = hasProsp(), sdr = D.papel === 'sdr', rp = D.papel === 'representante';
  var hoje = ['hoje', 'Hoje', ICON.sun, f.fila.length];
  var baixo = sdr ? [hoje, ['prosp', 'Lojas', ICON.target, 0], ['placar', 'Placar', ICON.chart, 0]]
    : [hoje, podePedidos(D.papel) ? ['pedidos', 'Pedidos', ICON_PED, 0] : ['funil', 'Funil', ICON.cols, 0], ['clientes', 'Clientes', ICON.users, 0], ['mais', 'Mais', ICON.menu, 0]];
  var topo = [hoje];
  // v5.42: representante externo só trabalha a carteira dele (Yuri, 09/12/2026): Pedidos (com tabela, loja nova, vendas e títulos) e Mais (catálogos, sair)
  if (rp) { baixo = [['pedidos', 'Pedidos', ICON_PED, 0], ['mais', 'Mais', ICON.menu, 0]]; topo = [['pedidos', 'Pedidos', ICON_PED, 0]]; pb = false; }
  else {
  if (!sdr) topo.push(['funil', 'Funil', ICON.cols, 0]);
  if (pb) topo.push(['prosp', sdr ? 'Lojas' : 'Prospecção', ICON.target, 0]);
  if (!sdr) topo.push(['clientes', 'Clientes', ICON.users, 0]);
  if (podePedidos(D.papel)) topo.push(['pedidos', 'Pedidos', ICON_PED, 0]);
  if (!sdr) topo.push(['visitas', 'Visitas', ICON.pin, 0]); // v5.29: visitas de volta ao menu, simplificadas por dia
  topo.push(['placar', 'Placar', ICON.chart, 0]);
  if (D.admin) topo.push(['painel', 'Painel', ICON_PAINEL, 0]);
  if (D.admin) topo.push(['config', 'Configurações', ICON_CFG, 0]);   // v5.36: acessos, metas, preços, integrações e exportações
  }
  var ok = topo.map(function (t) { return t[0]; }).concat(['mais']);
  if (ok.indexOf(S.tab) < 0) S.tab = rp ? 'pedidos' : 'hoje';
  var naMais = ['visitas', 'painel', 'config', 'placar', 'prosp', 'funil'].indexOf(S.tab) >= 0 && !baixo.some(function (t) { return t[0] === S.tab; });
  // v5.4: no computador o menu é uma faixa lateral com ícone e nome (como o Mercos); no celular continua embaixo
  // v5.9: faixa lateral com as ações no topo (Novo pedido / Novo lead), as abas e, embaixo, quem está logado, Atualizar e Sair
  var ped = podePedidos(D.papel) && !sdr, nomeLead = S.tab === 'prosp' || sdr ? 'Nova loja' : 'Novo lead';
  var PAPEL = { gestor: 'Gestor', vendas: 'Vendas', sdr: 'Pré-vendas', representante: 'Representante', shows: 'Só PDV' };
  document.getElementById('tabsD').innerHTML =
    '<div class="sd-acts">' + (ped ? '<button class="sd-new" data-act="newPed">' + ICON_PLUS + 'Novo pedido</button>' : '') +
      (rp ? '' : '<button class="sd-new' + (ped ? ' sec' : '') + '" data-act="new">' + ICON_PLUS + nomeLead + '</button>') + '</div>' +
    '<div class="sd-lbl">Menu</div>' +
    topo.map(function (t) { return '<button data-tab="' + t[0] + '" class="' + (S.tab === t[0] ? 'on' : '') + '" title="' + t[1] + '">' + t[2] + '<span class="tl">' + t[1] + '</span>' + (t[3] ? '<span class="n">' + t[3] + '</span>' : '') + '</button>'; }).join('') +
    '<div class="sd-foot"><div class="sd-me"><span class="av">' + esc(String(D.me || '?').charAt(0).toUpperCase()) + '</span><span class="nm"><b>' + esc(D.me) + '</b><small>' + esc(PAPEL[D.papel] || D.papel) + '</small></span></div>' +
      (veEquipe() ? '<label class="sd-ver">Ver a carteira de<select id="vend2"><option>Todos</option>' + D.sellers.map(function (x) { return '<option' + (S.vend === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select></label>' : '') +
      '<div class="sd-row"><button class="sd-mini" data-act="refreshD">' + ICON_REF + 'Atualizar</button><button class="sd-mini" data-act="sairApp">Sair</button></div></div>';
  var bt = function (t) { var on = S.tab === t[0] || (t[0] === 'mais' && naMais); return '<button data-tab="' + t[0] + '" class="' + (on ? 'on' : '') + '">' + t[2] + t[1] + (t[3] ? '<span class="badge">' + t[3] + '</span>' : '') + '</button>'; };
  S._baixo = baixo.map(function (t) { return t[0]; });
  var bn = document.getElementById('bnav');
  bn.style.gridTemplateColumns = rp ? '1fr 64px 1fr' : baixo.length === 3 ? '1fr 1fr 64px 1fr' : '1fr 1fr 60px 1fr 1fr';
  bn.classList.remove('six');
  var nd = document.getElementById('newd'); if (nd) { nd.textContent = S.tab === 'prosp' || sdr ? '+ Nova loja' : '+ Novo lead'; nd.style.display = rp ? 'none' : ''; }
  var lupa = document.querySelector('#top [data-act="busca"]'); if (lupa) lupa.style.display = rp ? 'none' : '';   // busca geral (leads e prospecção) fora do representante
  // v5.9: no celular o "+" do meio abre um pedido novo (quem tira pedido); Novo lead fica em Mais
  if (rp) bn.innerHTML = bt(baixo[0]) + '<button class="plus" data-act="newPed" aria-label="Novo pedido"><span>+</span></button>' + bt(baixo[1]);
  else bn.innerHTML = bt(baixo[0]) + bt(baixo[1]) + (ped ? '<button class="plus" data-act="newPed" aria-label="Novo pedido"><span>+</span></button>' : '<button class="plus" data-act="new" aria-label="' + (sdr ? 'Nova loja' : 'Novo lead') + '"><span>+</span></button>') + baixo.slice(2).map(bt).join('');
  document.getElementById('whoBox').innerHTML = veEquipe()
    ? '<select id="vend" aria-label="Vendedor"><option>Todos</option>' + D.sellers.map(function (s) { return '<option' + (S.vend === s ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select>'
    : '<span class="chipme">' + esc(D.me) + '</span>';
  if (veEquipe()) document.getElementById('vend').value = S.vend;
}
function render() {
  nav();
  var v = document.getElementById('view');
  var focus = document.activeElement && document.activeElement.id === 'q';
  v.className = S.tab === 'funil' && window.innerWidth >= 760 ? 'wide' : '';
  v.innerHTML = S.tab === 'pedidos' ? '<div id="pedRoot"></div>' : S.tab === 'funil' ? viewFunil() : S.tab === 'clientes' ? viewClientes() : S.tab === 'prosp' ? viewProsp() : S.tab === 'painel' && D.admin ? viewPainel() : S.tab === 'config' && D.admin ? viewConfig() : S.tab === 'visitas' ? viewVisitas() :
    S.tab === 'placar' ? viewPlacar() : S.tab === 'mais' ? viewMais() : viewHoje();
  // v5.12: no celular, telas abertas pelo menu Mais ganham "‹ Mais" no topo (no iPhone instalado não há o voltar do navegador)
  if (['funil', 'prosp', 'placar', 'painel', 'config', 'visitas'].indexOf(S.tab) >= 0 && (S._baixo || []).indexOf(S.tab) < 0) v.insertAdjacentHTML('afterbegin', '<button class="back-mais" data-tab="mais"><span aria-hidden="true">‹</span> Mais</button>');
  if (S.tab === 'visitas') loadVisitas();
  if (S.tab === 'pedidos') { abrirPedidos(S.pedNovo); S.pedNovo = false; }
  if (S.tab === 'config') { carregarInteg(); carregarEquipe(); }
  try { history.replaceState(null, '', location.search + '#' + S.tab); } catch (e) { /* sem histórico */ }
  if (focus) { var q = document.getElementById('q'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }
}
function refresh(silent) {
  if (!LOGADO) return Promise.resolve();
  var b = document.getElementById('refresh'); b.classList.add('spin');
  var b2 = document.querySelector('[data-act="refreshD"]'); if (b2) b2.classList.add('spin');
  return call('crmReload').then(function (nd) {
    D = nd; indexLists(); b.classList.remove('spin'); carregarMetas(); carregarTitulos().then(function () { if (S.tab === 'clientes' && !S.sheet && !(document.activeElement && document.activeElement.id === 'q')) render(); });
    if (!S.sheet && !(silent && (S.tab === 'visitas' || S.tab === 'pedidos'))) render(); else nav();
    if (!S.sheet && silent && S.tab === 'visitas') {
      var raiz = document.getElementById('visRoot'), foco = document.activeElement;
      if (raiz && !(foco && raiz.contains(foco) && /INPUT|SELECT|TEXTAREA/.test(foco.tagName)) && !raiz.querySelector('details[open]')) loadVisitas();
    }
    if (!silent) toast('Atualizado ✓');
  }).catch(function (e) { b.classList.remove('spin'); if (!silent) toast(e.message, true); });
}

/* ---------- eventos ---------- */
document.addEventListener('click', function (e) {
  if (e.target.matches && e.target.matches('input[type=date]') && e.target.showPicker) { try { e.target.showPicker(); } catch (x) { /* celular abre sozinho */ } }
  var t = e.target.closest('[data-tab],[data-act],[data-lead],[data-pv],[data-x],[data-wa],[data-wapv],[data-wax],[data-quick],[data-st],[data-temp],[data-date],[data-pquick],[data-pst],[data-sat],[data-lead-open],[data-pmode],[data-etapa],[data-res],[data-xc],[data-dtopen]');
  if (!t) return;
  var d = t.dataset;
  if (d.wa) { marcarPend('lead', d.wa); return; }
  if (d.wapv) { marcarPend('pv', d.wapv); return; }
  if (d.wax) { var xw = getX(d.wax); if (xw && xw.status === PSK.RESPONDEU) setTimeout(function () { openX(d.wax, true); }, 400); else marcarPend('x', d.wax); return; }
  if (d.xc) { if (S.sheet && S.sheet.type === 'x' && !F.etapa) { var xx = getX(F.id); var sg = etapaSugerida(xx); if (sg && xx.status !== PSK.RESPONDEU) { readX(); F.etapa = sg; setTimeout(renderX, 300); } } return; }
  if (d.tab) { S.tab = d.tab; S.q = ''; S.pmore = 0; closeSheet(); render(); window.scrollTo(0, 0); return; }
  if (d.pmode) { S.pmode = d.pmode; S.pmore = 0; render(); return; }
  if (d.leadOpen) { openLead(d.leadOpen); return; }
  if (d.lead) { openLead(d.lead); return; }
  if (d.x && !S.sheet) { openX(d.x); return; }
  if (d.pv && !S.sheet) { openPV(d.pv); return; }
  if (d.quick) { readLeadInputs(); applyQuick(d.quick); renderLead(); return; }
  if (d.st) { readLeadInputs(); F.quick = null; applyStatus(d.st); renderLead(); return; }
  if (d.temp) { readLeadInputs(); F.temp = F.temp === d.temp ? '' : d.temp; renderLead(); return; }
  if (d.etapa) { readX(); F.etapa = F.etapa === d.etapa ? '' : d.etapa; renderX(); return; }
  if (d.res) { readX(); F.res = F.res === d.res ? '' : d.res; renderX(); return; }
  if (d.dtopen) {
    if (S.sheet.type === 'lead') { readLeadInputs(); F.dtOpen = d.dtopen; renderLead(); }
    else if (S.sheet.type === 'x') { readX(); F.dtOpen = d.dtopen; renderX(); }
    else { readPV(); F.dtOpen = d.dtopen; renderPV(); }
    var di = document.querySelector('[data-datein="' + d.dtopen + '"]');
    if (di) { di.focus(); try { di.showPicker(); } catch (x) { /* fora do clique direto o navegador não abre: o campo fica visível */ } }
    return;
  }
  if (d.date !== undefined && d.field) {
    if (S.sheet.type === 'lead') { readLeadInputs(); F[d.field] = d.date; renderLead(); }
    else if (S.sheet.type === 'x') { readX(); F[d.field] = d.date; renderX(); }
    else { readPV(); F[d.field] = d.date; renderPV(); }
    return;
  }
  if (d.pquick) {
    readPV();
    var q = PQUICK.filter(function (x) { return x.k === d.pquick; })[0], p = getPV(F.id);
    if (F.quick === q.k) { F.quick = null; F.contato = false; F.proxFU = p.proxFU; F.tipoFU = p.tipoFU; F.status = p.status; }
    else {
      F.quick = q.k; F.contato = q.contato; F.proxFU = addDays(D.today, q.d);
      if (q.tipo) F.tipoFU = q.tipo; else if (q.contato && (!F.tipoFU || F.tipoFU === D.fuTipos[0])) F.tipoFU = D.fuTipos[1] || F.tipoFU;
      if (q.contato && F.status === 'Onboarding') F.status = 'Ativo';
      if (q.k === 'problema') F.status = 'Em risco';
      if (q.nota && !F.nota) F.nota = q.nota;
    }
    renderPV(); return;
  }
  if (d.pst) { readPV(); F.status = d.pst; renderPV(); return; }
  if (d.sat) { readPV(); F.satisf = String(F.satisf) === d.sat ? '' : d.sat; renderPV(); return; }
  switch (d.act) {
    case 'close': closeSheet(); break;
    case 'pfiltros': openFiltros(); break;
    case 'pfLimpar': S.pf = { uf: '', cid: '', raio: 0, segs: [] }; S.pmore = 0; pfSalvar(); if (S.sheet && S.sheet.type === 'pf') renderFiltros(); render(); break;
    case 'new': if (D.papel === 'representante') break; if (S.tab === 'prosp' || D.papel === 'sdr') openNewX(); else openNew(); break;
    case 'newPed': closeSheet(); S.tab = 'pedidos'; S.pedNovo = true; render(); window.scrollTo(0, 0); break;
    case 'refreshD': refresh(false); break;
    case 'saveLead': saveLead(); break;
    case 'savePV': savePV(); break;
    case 'saveX': saveX(false); break;
    case 'passar': saveX(true); break;
    case 'saveNew': saveNew(false); break;
    case 'forceNew': saveNew(true); break;
    case 'closed': S.closed = !S.closed; render(); break;
    case 'soDev': S.soDev = !S.soDev; render(); break;
    case 'more': S.pmore += 20; render(); break;
    case 'playbook': openPlaybook(); break;
    case 'catalogos': abrirCatalogos(); break;
    case 'copy': copyTxt(PB_TXT[+d.i] || ''); break;
  }
});
document.addEventListener('change', function (e) {
  var t = e.target;
  if (t.dataset && t.dataset.vdiasel) { setDia(t.dataset.vdiasel, Number(t.value), t); return; }
  if (!(t.dataset && t.dataset.donopv)) return;
  sb.rpc('crm_carteira_definir', { p_conta: t.dataset.donopv, p_vendedor: t.value }).then(function (r) {
    if (r.error) { toast(traduzErro(r.error.message), true); return; }
    D.pv.forEach(function (x) { if (x.conta === t.dataset.donopv) { x.vend = r.data.vendedor; x.vendFixo = r.data.fixo; } });
    toast(r.data.fixo ? 'Carteira de ' + r.data.vendedor + ' (definido pelo gestor) ✓' : 'Regra automática: carteira de ' + r.data.vendedor + ' ✓');
    if (S.sheet && S.sheet.type === 'pv') renderPV(); else render();
  });
});
document.addEventListener('change', function (e) {
  if (e.target.id === 'vend' || e.target.id === 'vend2') { S.vend = e.target.value; render(); }
  if (e.target.dataset && e.target.dataset.datein) {
    var f = e.target.dataset.datein;
    // enquanto digita o ano (ex.: 0002), espera a data completa para não redesenhar no meio
    if (e.target.value && e.target.value.slice(0, 4) < D.today.slice(0, 4)) return;
    if (S.sheet.type === 'lead') { readLeadInputs(); F[f] = e.target.value; renderLead(); }
    else if (S.sheet.type === 'x') { readX(); F[f] = e.target.value; renderX(); }
    else { readPV(); F[f] = e.target.value; renderPV(); }
  }
});
document.addEventListener('input', function (e) { if (e.target.id === 'q') { S.q = e.target.value; render(); } });
document.addEventListener('toggle', function (e) { if (e.target.id === 'd-hist' && e.target.open) loadHist(); }, true);
document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && S.sheet) { S.foco = null; closeSheet(); } });
document.getElementById('refresh').addEventListener('click', function () { refresh(false); });

// arrastar entre etapas (computador)
var dragId = null;
document.addEventListener('dragstart', function (e) { var c = e.target.closest && e.target.closest('[data-lead]'); if (c) { dragId = c.dataset.lead; e.dataTransfer.setData('text/plain', dragId); } });
document.addEventListener('dragover', function (e) { var c = e.target.closest && e.target.closest('[data-drop]'); if (c && dragId) { e.preventDefault(); c.classList.add('over'); } });
document.addEventListener('dragleave', function (e) { var c = e.target.closest && e.target.closest('[data-drop]'); if (c) c.classList.remove('over'); });
document.addEventListener('drop', function (e) {
  var c = e.target.closest && e.target.closest('[data-drop]'); if (!c || !dragId) return;
  e.preventDefault(); c.classList.remove('over');
  var id = dragId, st = c.dataset.drop, l = getLead(id); dragId = null;
  if (!l || l.status === st) return;
  var t = (ST[st] || {}).t;
  if (st === PERDIDO || t === 'Ganho') { openLead(id, st); return; }
  var old = l.status; l.status = st; l.tipo = t || 'Aberto'; render();
  call('crmUpdateLead', id, { status: st }).then(function (res) { var saiu = replaceLead(res.lead); syncProspFromLead(res.lead, true); render(); toast(l.nome + ' → ' + st + (saiu ? ' (passou para ' + res.lead.resp + ')' : '')); })
    .catch(function (err) { l.status = old; render(); toast(err.message, true); });
});

// atualiza sozinho a cada 5 min e quando volta para a aba
setInterval(function () { if (!S.sheet && document.visibilityState === 'visible') refresh(true); }, 300000);
document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && !S.sheet) refresh(true); });

// a primeira tela é desenhada por iniciar(), depois do login

/* =====================================================================
 * v3 · login, nova loja (prospecção), visitas, prestação de contas e acessos
 * ===================================================================== */
var BASE = { nome: 'Jaguariúna, SP', lat: -22.7056, lng: -46.9858 };
var SEGMENTOS = ['Multimarca country', 'Selaria / agro com vestuário', 'Boutique feminina country', 'Loja de rodeio / eventos', 'Outro'];
var ORIGENS_X = ['Google Maps', 'Instagram', 'Indicação', 'Feira / Evento', 'Show Us Agroboy', 'Visita presencial', 'Outro'];
var CATEGORIAS_DESP = ['Combustível', 'Hotel, pedágio e estacionamento', 'Alimentação', 'Manutenção do veículo'];
var FORMAS_PAG = ['Cartão da empresa', 'Pix da empresa', 'Pago pelo Pedro (reembolso)'];
var PRIMEIRO_PEDIDO_BASE = 3000; // Financeiro, 16/11: base R$ 3,0 mil (R$ 3,9 mil = cenário otimista)
var MER_MIN_B2B = 6.5;           // custo de visita por 1º pedido ≤ 1º pedido ÷ 6,5
var SIT_VISITA = ['a agendar', 'agendada', 'realizada', 'reagendar', 'cancelada'];
var RES_VISITA = ['pedido', 'catálogo / retorno', 'sem interesse', 'reagendar', 'loja fechada'];
/* ---------- v4.3 · conversão das visitas (pedido do Yuri, 28/11): loja visitada que não era cliente faz o 1º pedido (nota do Tiny) em até 60 dias? ---------- */
var CONV_DIAS = 60, CONV_PREMISSA = 0.20; // premissa da modelagem 2027 (Financeiro, aba 17.1)
function convResumo(rows) {
  var novas = rows.filter(function (r) { return !r.cliente_antes; });
  var maduras = novas.filter(function (r) { return !r.aguardando; }), conv = novas.filter(function (r) { return r.convertida; });
  var custos = {}; rows.forEach(function (r) { if (r.roteiro_id) custos[r.roteiro_id] = Number(r.custo_roteiro) || 0; });
  var custo = Object.keys(custos).reduce(function (a, k) { return a + custos[k]; }, 0);
  return { visitas: rows.length, novas: novas.length, maduras: maduras.length, conv: conv.length, aguardando: novas.length - maduras.length,
    recompra: rows.filter(function (r) { return r.cliente_antes && r.primeiro_pedido; }).length,
    taxa: maduras.length ? conv.length / maduras.length : null, custo: custo, cac: conv.length ? custo / conv.length : null,
    valor: conv.reduce(function (a, r) { return a + (Number(r.valor_primeiro) || 0); }, 0) };
}
function convHtml(rows, porRoteiro) {
  if (!rows.length) return '<p class="hint" style="margin:0">Nenhuma visita realizada ainda. Quando o Pedro marcar as visitas como realizadas, aqui aparece quantas lojas novas fizeram o 1º pedido no Tiny em até ' + CONV_DIAS + ' dias (premissa do plano: ' + Math.round(CONV_PREMISSA * 100) + '%).</p>';
  var t = convResumo(rows), pc = function (v) { return v == null ? '—' : Math.round(v * 100) + '%'; };
  var kpi = function (v, l, i) { return '<div class="kpi"><b>' + v + '</b><span>' + l + '</span>' + (i ? '<i>' + i + '</i>' : '') + '</div>'; };
  var h = '<div class="kpis" style="margin:6px 0 10px">' +
    kpi(pc(t.taxa), 'Viraram cliente em ' + CONV_DIAS + ' dias', 'premissa ' + pc(CONV_PREMISSA) + (t.taxa != null ? (t.taxa >= CONV_PREMISSA ? ' · ✅ acima' : ' · ⚠️ abaixo') : '')) +
    kpi(nf(t.conv) + ' de ' + nf(t.maduras), 'Lojas novas com 1º pedido', t.aguardando ? nf(t.aguardando) + ' ainda dentro dos ' + CONV_DIAS + ' dias' : '') +
    kpi(t.cac != null ? moneyC(t.cac) : '—', 'Custo da viagem por loja nova', t.custo ? 'despesas ' + moneyC(t.custo) : 'sem despesas lançadas') +
    kpi(t.valor ? moneyC(t.valor) : '—', '1º pedidos (Tiny)', t.recompra ? (t.recompra === 1 ? '1 cliente visitado recomprou' : nf(t.recompra) + ' clientes visitados recompraram') : '') + '</div>';
  if (porRoteiro) {
    var g = {}; rows.forEach(function (r) { var k = r.roteiro_id || '—'; (g[k] = g[k] || { nome: r.roteiro || r.rota || 'Sem roteiro', rows: [] }).rows.push(r); });
    h += '<div class="tw"><table class="pt left"><thead><tr><th>Viagem</th><th>Lojas novas</th><th>1º pedido</th><th>Aguardando</th><th>Taxa</th><th>Custo / loja nova</th></tr></thead><tbody>' +
      Object.keys(g).map(function (k) { var x = convResumo(g[k].rows); return '<tr><td>' + esc(g[k].nome) + '</td><td>' + nf(x.novas) + '</td><td>' + nf(x.conv) + '</td><td>' + nf(x.aguardando) + '</td><td>' + pc(x.taxa) + '</td><td>' + (x.cac != null ? moneyC(x.cac) : '—') + '</td></tr>'; }).join('') +
      '</tbody></table></div>';
  }
  return h + '<p class="hint" style="margin:8px 0 0">Loja nova = sem nota no Tiny antes da visita. Conta como convertida a 1ª nota em até ' + CONV_DIAS + ' dias da visita; a taxa só considera visitas com a janela de ' + CONV_DIAS + ' dias encerrada ou já convertidas.</p>';
}
async function carregarConvVis(roteiroId) {
  var el = document.getElementById(roteiroId ? 'convVisRot' : 'convVis'); if (!el) return;
  try {
    var rows = q(await sb.rpc('crm_visitas_conversao', { p_dias: CONV_DIAS })) || [];
    if (roteiroId) rows = rows.filter(function (r) { return r.roteiro_id === roteiroId; });
    el.innerHTML = (roteiroId ? '' : '<div class="lbl">Visitas de campo · 1º pedido em até ' + CONV_DIAS + ' dias</div>') + convHtml(rows, !roteiroId);
  } catch (e) { el.innerHTML = '<p class="hint">Não consegui carregar a conversão das visitas.</p>'; }
}

function podeRoteiro() { return D.papel === 'gestor' || D.papel === 'vendas'; }
function optList(arr, sel, vazio) { return (vazio !== undefined ? '<option value="">' + esc(vazio) + '</option>' : '') + arr.map(function (x) { return '<option' + (x === sel ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join(''); }
function dataBR(iso) { if (!iso) return ''; var p = String(iso).slice(0, 10).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
function moneyC(v) { return v == null || v === '' ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
function q(res) { if (res.error) throw new Error(traduzErro(res.error.message)); return res.data; }
function openWide(h) { openSheet(h); document.getElementById('panel').classList.add('wide'); }
function logoSvg() { var l = document.querySelector('.brand svg.logo'); return l ? l.outerHTML : ''; }
function celulaCSV(v) {
  if (v == null) return '""';
  var s = typeof v === 'number' ? String(v).replace('.', ',') : String(v);
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) s = new Date(s).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  if (/^[=+@\t\r]/.test(s) || /^-[^0-9]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
function baixarCSV(nome, linhas, cab) {
  if (!linhas.length) { toast('Nada para exportar.', true); return; }
  var cols = Object.keys(linhas[0]);
  var csv = (cab ? cab + '\n\n' : '') + [cols.join(';')].concat(linhas.map(function (l) { return cols.map(function (c) { return celulaCSV(l[c]); }).join(';'); })).join('\n');
  var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })); a.download = nome; a.click();
}

/* ---------- login ---------- */
function telaLogin(msg) {
  LOGADO = false;
  document.getElementById('top').classList.add('anon');
  document.getElementById('bnav').classList.add('hidden');
  var v = document.getElementById('view'); v.className = '';
  v.innerHTML = '<div class="login-wrap"><div class="lg-box">' + penaSvg() + logoSvg() +
    '<h1>CRM Atacado</h1><p>Digite o seu e-mail de acesso. Você recebe um <b>código de acesso</b> por e-mail para digitar aqui (também funciona tocar no link do e-mail, no mesmo navegador).</p>' +
    '<form id="fLogin" autocomplete="on"><label for="lgEmail">E-mail</label><input class="fld" id="lgEmail" type="email" autocomplete="email" required placeholder="nome@exemplo.com">' +
    '<button class="btn primary" id="lgBtn">Receber código de acesso</button></form>' +
    '<form id="fCod" class="hidden" autocomplete="one-time-code"><label for="lgCod">Código do e-mail</label><input class="fld" id="lgCod" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="8" placeholder="código do e-mail" style="font-size:24px;letter-spacing:4px;text-align:center">' +
    '<button class="btn primary" id="lgEntrar">Entrar</button><button type="button" class="btn" id="lgOutro">Usar outro e-mail</button></form>' +
    '<div class="lg-msg" id="lgMsg">' + esc(msg || '') + '</div></div></div>';
  var emailLg = '';
  document.getElementById('fLogin').addEventListener('submit', function (e) {
    e.preventDefault();
    var email = document.getElementById('lgEmail').value.trim().toLowerCase(), bt = document.getElementById('lgBtn'), m = document.getElementById('lgMsg');
    bt.disabled = true; m.textContent = 'Enviando…';
    sb.auth.signInWithOtp({ email: email, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: true } }).then(function (r) {
      bt.disabled = false;
      if (r.error) { m.textContent = 'Não foi possível enviar: ' + (/rate|seconds/i.test(r.error.message) ? 'muitos pedidos seguidos, espere alguns minutos.' : r.error.message); return; }
      emailLg = email;
      document.getElementById('fLogin').classList.add('hidden'); document.getElementById('fCod').classList.remove('hidden');
      m.innerHTML = '✓ Enviado para <b>' + esc(email) + '</b>. Digite o código do e-mail acima. Não chegou? Veja o spam.';
      var ci = document.getElementById('lgCod'); ci.focus();
    });
  });
  document.getElementById('lgOutro').onclick = function () { document.getElementById('fCod').classList.add('hidden'); document.getElementById('fLogin').classList.remove('hidden'); document.getElementById('lgMsg').textContent = ''; };
  document.getElementById('fCod').addEventListener('submit', function (e) {
    e.preventDefault();
    var cod = document.getElementById('lgCod').value.replace(/\D/g, ''), bt = document.getElementById('lgEntrar'), m = document.getElementById('lgMsg');
    if (cod.length < 6) { m.textContent = 'Digite todos os números do código do e-mail.'; return; }
    bt.disabled = true; m.textContent = 'Conferindo…';
    sb.auth.verifyOtp({ email: emailLg, token: cod, type: 'email' }).then(function (r) {
      bt.disabled = false;
      if (r.error) { m.textContent = /expired|invalid/i.test(r.error.message) ? 'Código errado ou vencido. Confira ou peça outro.' : 'Não foi possível entrar: ' + r.error.message; return; }
      m.textContent = 'Entrando…';   // o onAuthStateChange abre o CRM
    });
  });
}
function semAcesso(msg) {
  var v = document.getElementById('view');
  v.innerHTML = '<div class="login-wrap"><div class="lg-box">' + penaSvg() + logoSvg() + '<h1>Acesso não liberado</h1><p>' + esc(msg) + '</p>' +
    '<button class="btn primary" id="sair2">Sair e entrar com outro e-mail</button></div></div>';
  document.getElementById('sair2').onclick = sair;
}
function falhaCarga(msg) {
  var v = document.getElementById('view');
  v.innerHTML = '<div class="login-wrap"><div class="lg-box">' + penaSvg() + logoSvg() + '<h1>Não consegui carregar o CRM</h1><p>' + esc(msg) + '</p>' +
    '<button class="btn primary" id="tentar">Tentar de novo</button><button class="btn" id="sair2">Sair</button></div></div>';
  document.getElementById('tentar').onclick = iniciar; document.getElementById('sair2').onclick = sair;
}
function sair() { sb.auth.signOut().then(function () { location.hash = ''; location.reload(); }); }
document.getElementById('sair').addEventListener('click', sair);

var OFFLINE = false;
function erroDeRede(e) { return !navigator.onLine || /Sem conexão|Failed to fetch|NetworkError|Load failed|network|timeout/i.test(String((e && e.message) || e || '')); }
function sessaoGuardada() { try { var k = 'sb-' + new URL(SUPABASE_URL).hostname.split('.')[0] + '-auth-token'; var v = JSON.parse(localStorage.getItem(k) || 'null'); return !!(v && (v.refresh_token || (v.currentSession && v.currentSession.refresh_token))); } catch (e) { return false; } }
// v5.20: indicador de conexão no topo. Selo ao lado da marca (Offline / Enviando / Conectado) e linha com a hora dos dados e os pedidos na fila
var ICON_NUVEM_OFF = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 2l20 20"/><path d="M5.8 5.8A7 7 0 0 0 7 19h10.5"/><path d="M21.5 16.6A4.5 4.5 0 0 0 17.5 10h-1.3A7 7 0 0 0 9.3 5.2"/></svg>';
var ICON_SETA_UP = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>';
var ICON_OK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5L20 7"/></svg>';
var NET_VOLTOU = 0;
function nLs(k) { try { return (JSON.parse(localStorage.getItem(k) || '[]') || []).length; } catch (e) { return 0; } }
function nFila() { return nLs('pd_fila_v1') + nLs('pd_lojas_fila_v1'); }
function txtFila() { var p = nLs('pd_fila_v1'), l = nLs('pd_lojas_fila_v1'), a = []; if (p) a.push(p + (p > 1 ? ' pedidos' : ' pedido')); if (l) a.push(l + (l > 1 ? ' lojas novas' : ' loja nova')); return a.join(' e ') + ' na fila'; }
function faixaOffline() {
  var chip = document.getElementById('net'), bar = document.getElementById('netbar'); if (!chip || !bar) return;
  var off = OFFLINE || !navigator.onLine, fila = nFila();
  var em = localStorage.getItem('crm_boot_em'), d = em ? new Date(em) : null;
  var quando = d ? (d.toDateString() === new Date().toDateString() ? 'hoje, ' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ', ') + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
  document.body.classList.toggle('sem-rede', off);
  if (off) {
    chip.className = 'net off'; chip.innerHTML = '<i></i>Offline'; chip.hidden = false;
    bar.className = 'netbar off'; bar.hidden = false;
    bar.innerHTML = '<span class="ic">' + ICON_NUVEM_OFF + '</span><span class="tx"><b>Sem internet</b>' + (quando ? '<span>Dados de ' + quando + '</span>' : '') + '</span>' +
      (fila ? '<span class="fila">' + txtFila() + '</span>' : '<span class="dica">Pedidos ficam no celular</span>');
    return;
  }
  bar.hidden = true;
  var rec = 0; try { rec = (JSON.parse(localStorage.getItem('pd_fila_v1') || '[]') || []).filter(function (x) { return x._erro; }).length; } catch (e) { rec = 0; }
  if (rec) { chip.className = 'net off'; chip.innerHTML = '⚠ ' + rec + (rec > 1 ? ' recusados' : ' recusado'); chip.title = 'Pedido guardado no celular que o sistema não aceitou: abra Pedidos para corrigir ou descartar'; chip.hidden = false; return; }
  if (fila) { chip.className = 'net up'; chip.innerHTML = ICON_SETA_UP + fila + ' na fila'; chip.title = 'Pedidos guardados no celular, saindo para o CRM'; chip.hidden = false; return; }
  if (Date.now() - NET_VOLTOU < 4000) { chip.className = 'net ok'; chip.innerHTML = ICON_OK + 'Conectado'; chip.hidden = false; setTimeout(faixaOffline, 4100); return; }
  chip.hidden = true;
}
window.addEventListener('crm-fila', faixaOffline);
window.addEventListener('offline', faixaOffline);
window.addEventListener('online', function () { if (!LOGADO) { if (sessaoGuardada()) location.reload(); return; } if (OFFLINE) { OFFLINE = false; toast('Internet de volta. Toque em Atualizar para ver os dados novos.'); } NET_VOLTOU = Date.now(); faixaOffline(); });
// sinal fraco que volta sem o evento "online": a cada minuto, tenta renovar o login; deu certo, sai do modo sem internet
setInterval(function () {
  if (!OFFLINE || !navigator.onLine) return;
  sb.auth.getSession().then(function (r) { if (r && r.data && r.data.session) { OFFLINE = false; NET_VOLTOU = Date.now(); faixaOffline(); toast('Internet de volta. Toque em Atualizar para ver os dados novos.'); window.dispatchEvent(new Event('online')); } }).catch(function () {});
}, 60000);
function iniciar() {
  document.getElementById('view').innerHTML = '<div class="boot"><div>' + penaSvg() + '<p>Carregando o CRM…</p></div></div>';
  // v5.0: sem internet, abre com a última cópia guardada neste celular (vendedor em campo)
  // v5.19: sem internet (ou sinal que não carrega), abre com a última cópia guardada; a faixa "Sem internet" fica no topo até a rede voltar
  var boot = call('crmReload').then(function (nd) { try { localStorage.setItem('crm_boot_v1', JSON.stringify(nd)); localStorage.setItem('crm_boot_em', new Date().toISOString()); } catch (e) { /* sem espaço */ } OFFLINE = false; faixaOffline(); return nd; })
    .catch(function (e) { var c = null; try { c = JSON.parse(localStorage.getItem('crm_boot_v1') || 'null'); } catch (x) { c = null; } if (c && erroDeRede(e)) { OFFLINE = true; faixaOffline(); return c; } throw e; });
  Promise.all([boot, carregarRotas().catch(function () { return []; }), carregarMetas().catch(function () { return null; }), carregarTitulos(), carregarRoteiros()]).then(function (res) {
    var nd = res[0];
    D = nd; indexLists(); LOGADO = true;
    S.vend = D.admin ? 'Todos' : D.me;
    document.getElementById('top').classList.remove('anon');
    document.getElementById('bnav').classList.remove('hidden');
    var h = location.hash.slice(1);
    if (['hoje', 'funil', 'prosp', 'clientes', 'painel', 'visitas', 'placar', 'mais', 'pedidos'].indexOf(h) >= 0) S.tab = h;
    if (!PED_OK) { PED_OK = true; initPedidos({ sb: sb, D: function () { return D; }, toast: toast, esc: esc, offline: function () { return OFFLINE; } }); }
    render();
  }).catch(function (e) {
    var m = (e && e.message) || '';
    if (/Acesso não liberado/i.test(m)) semAcesso(m); else falhaCarga(m || 'Não foi possível carregar o CRM.');
  });
}
(function () {
  var hp = new URLSearchParams(location.hash.slice(1)), erro = '';
  if (hp.get('error_description') || hp.get('error')) { erro = 'O link de acesso expirou ou já foi usado. Peça um novo abaixo.'; history.replaceState(null, '', location.pathname); }
  var iniciado = false;
  sb.auth.onAuthStateChange(function (ev, session) {
    if (session && session.user) {
      if (!iniciado) { iniciado = true; if (location.hash.indexOf('access_token') >= 0) history.replaceState(null, '', location.pathname); setTimeout(iniciar, 0); }
    } else if (ev === 'INITIAL_SESSION' && !iniciado && sessaoGuardada() && localStorage.getItem('crm_boot_v1')) {
      // v5.19: login vencido e sem internet para renovar (o Supabase guarda a sessão): abre com a cópia do celular; renova quando a rede voltar
      iniciado = true; OFFLINE = true; setTimeout(iniciar, 0);
    } else if (ev === 'INITIAL_SESSION' || ev === 'SIGNED_OUT') { iniciado = false; telaLogin(erro); }
  });
})();

/* ---------- nova loja para prospectar (SDRs) ---------- */
function openNewX() {
  S.sheet = { type: 'newx' };
  var h = head('Nova loja para prospectar', 'Entra na fila como "1. A abordar"') +
    '<form class="pb" id="fNewX" autocomplete="off">' +
    '<div class="f"><label>Nome da loja *</label><input class="fld" name="loja" required></div>' +
    '<div class="grid2"><div class="f"><label>Cidade</label><input class="fld" name="cidade"></div>' +
    '<div class="f"><label>UF</label><select class="fld" name="uf">' + optList(D.ufs, '', '') + '</select></div></div>' +
    '<div class="f"><label>Telefone / WhatsApp</label><input class="fld" name="whatsapp" inputmode="tel" placeholder="(16) 99999-9999"></div>' +
    '<div class="f"><label>Instagram</label><input class="fld" name="insta" autocapitalize="off" placeholder="@perfildaloja"></div>' +
    '<div class="grid2"><div class="f"><label>Segmento</label><select class="fld" name="segmento">' + optList(SEGMENTOS, '', '') + '</select></div>' +
    '<div class="f"><label>Onde encontrou</label><select class="fld" name="origem">' + optList(ORIGENS_X, 'Google Maps') + '</select></div></div>' +
    '<div class="f"><label>Endereço</label><input class="fld" name="endereco" placeholder="Rua, número, bairro (ajuda a montar as rotas de visita)"></div>' +
    (D.admin ? '<div class="f"><label>Quem aborda</label><select class="fld" name="sdr">' + optList(D.sellers, D.me === 'Gestor' ? '' : D.me, '— sem responsável —') + '</select></div>' : '') +
    '<div class="f"><label>Anotação</label><textarea class="fld" name="obs" placeholder="Ex.: loja grande, trabalha com Ariat e TXC"></textarea></div>' +
    '<div class="note">Informe o telefone ou o Instagram. Se a loja já estiver no CRM, aparece um aviso.</div><div id="dupBox"></div></form>' +
    '<div class="pf"><button class="btn" data-act="close">Cancelar</button><button class="btn primary" data-act="saveNewX" id="btnSave">Salvar loja</button></div>';
  openSheet(h);
}
function saveNewX(force) {
  var f = {}; new FormData(document.getElementById('fNewX')).forEach(function (v, k) { f[k] = String(v).trim(); });
  if (!f.loja) { toast('Informe o nome da loja.', true); return; }
  if (!f.whatsapp && !f.insta) { toast('Informe o telefone ou o Instagram da loja.', true); return; }
  if (force) f.forcar = true;
  var btn = document.getElementById('btnSave'); busy(btn, true);
  call('crmAddProsp', f).then(function (res) {
    busy(btn, false, 'Salvar loja');
    if (res.duplicate) {
      var abre = res.visivel && (res.tipo === 'prosp' ? getX(res.id) : res.tipo === 'cliente' ? getPV(res.id) : getLead(res.id));
      document.getElementById('dupBox').innerHTML = '<div class="warn">Essa loja já está no CRM: <b>' + esc(res.id) + ' · ' + esc(res.loja) + '</b> (' + esc(res.status) + (res.resp ? ', com ' + esc(res.resp) : '') + ').' +
        '<div class="chips" style="margin-top:8px">' + (abre ? '<button class="chip" data-abre="' + esc(res.tipo) + ':' + esc(res.id) + '">Abrir a ficha</button>' : '') +
        (res.tipo === 'cliente' && !D.admin ? '' : '<button class="chip" type="button" data-act="forceNewX">Salvar mesmo assim</button>') + '</div>' +
        (res.tipo === 'cliente' ? '<div class="note">É cliente da carteira de ' + esc(res.resp || '—') + '. ' + (D.admin ? 'Se salvar, entra como "0. Já é cliente", fora da cadência.' : 'Fale com quem cuida da loja em vez de prospectar.') + '</div>' : '') + '</div>';
      document.getElementById('dupBox').scrollIntoView({ behavior: 'smooth' });
      return;
    }
    upsertX(res.prosp); closeSheet(); S.tab = 'prosp'; S.pmode = 'novas'; S.q = ''; render();
    toast('Loja ' + res.id + ' incluída na fila ✓');
  }).catch(function (e) { busy(btn, false, 'Salvar loja'); toast(e.message || 'Não consegui salvar', true); });
}

/* ---------- rotas (tabela rotas + rota_paradas no Supabase) ---------- */
var ROTAS_DB = [];
var UFS_ROTA = ['SP', 'MG', 'PR', 'GO', 'MS', 'MT', 'RO', 'RJ', 'SC', 'RS'];
function carregarRotas() { return sb.from('rotas').select('*').eq('ativa', true).order('ordem').then(function (r) { ROTAS_DB = q(r) || []; return ROTAS_DB; }); }
function rotaInfo(cod) { return ROTAS_DB.filter(function (r) { return r.codigo === cod; })[0]; }
function rotasVisita() { return ROTAS_DB.filter(function (r) { return r.codigo !== 'A planejar'; }); }
function chaveCidade(t) { return String(t || '').replace(/\s*\(.*\)\s*$/, '').trim().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
function rotaOpts(sel, vazio) {
  return (vazio !== undefined ? '<option value="">' + esc(vazio) + '</option>' : '') +
    rotasVisita().map(function (r) { return '<option value="' + esc(r.codigo) + '"' + (r.codigo === sel ? ' selected' : '') + '>' + esc(r.codigo + ' · ' + r.nome) + '</option>'; }).join('') +
    '<option value="A planejar"' + (sel === 'A planejar' ? ' selected' : '') + '>A planejar</option>';
}

/* ---------- visita presencial e rota, dentro da ficha ---------- */
function tomaFoco() { var f = !!S.focoVis; S.focoVis = false; return f; }
function focoVisita() { if (!F || !F.visTopo) return; var d = document.getElementById('d-vis'); if (d) { d.open = true; loadVis(); } }
function diaViagemOpts(sel) { var o = '<option value="">— escolher depois —</option>'; for (var i = 1; i <= 10; i++) o += '<option value="' + i + '"' + (sel === i ? ' selected' : '') + '>Dia ' + i + '</option>'; return o; }
function visBlock() { return '<details id="d-vis"><summary>📍 Visita presencial e rota</summary><div id="visBox">' + visHtml() + '</div></details>'; }
function visHtml() {
  if (!F || !F.conta) return '';
  if (!F.vis) return '<p class="note">Toque para carregar…</p>';
  var c = F.vis.conta || {}, rows = F.vis.rows || [], rr = F.vis.rotas || [];
  var h = (podeRoteiro() ? '<div class="f"><label>Rota de visita</label><select class="fld" id="vis-rota">' + rotaOpts(c.rota || '', '— fora das rotas —') + '</select></div>'
                         : '<div class="f"><label>Rota de visita</label><div class="tag">' + esc(c.rota || 'fora das rotas') + '</div></div>') +
    (rr.length ? '<div class="note">Entra em: ' + rr.map(function (x) {
      return '<b>' + esc(x.rota) + '</b> dia ' + x.dia + (x.via === 'avulsa' ? ' (incluída avulsa)' : '') + (x.sugerida ? ' (cidade sugerida, falta confirmar)' : '');
    }).join(' · ') + '</div>' : (c.rota === 'A planejar' ? '<div class="note">Etiqueta <b>A planejar</b>: ainda não entra em nenhuma rota.' + (c.rota_anterior ? ' Rota antiga: ' + esc(c.rota_anterior) + '.' : '') + '</div>' : '')) +
    (c.endereco ? '<div class="note"><b>Endereço:</b> ' + esc(c.endereco) + '</div>' : '<div class="note">Sem endereço: o roteiro usa o centro da cidade. Anote o endereço para o roteiro ficar certo.</div>');
  h += '<div class="lbl">Visitas</div>' + (rows.length ? rows.map(function (v) {
    var edit = F.visEdit === v.id;
    return '<div class="vrow"><div><b>' + esc(v.situacao) + '</b> ' + (v.data_visita ? dataBR(v.data_visita) : '') + ' ' + esc(v.hora || '') +
      (v.resultado ? ' · ' + esc(v.resultado) : '') + (v.valor_pedido ? ' · ' + moneyC(v.valor_pedido) : '') + (v.roteiro_id ? ' · em roteiro' : '') +
      '<br><small>' + esc(v.observacoes || '') + (v.agendado_por ? ' · pedida por ' + esc(v.agendado_por) : '') + '</small></div>' +
      '<button class="chip" data-visedit="' + esc(v.id) + '">' + (edit ? 'Fechar' : 'Atualizar') + '</button></div>' +
      (edit ? '<div class="qbox"><div class="fgrid">' +
        '<div><label>Situação</label><select class="fld" id="ve-sit">' + optList(SIT_VISITA, v.situacao) + '</select></div>' +
        '<div><label>Dia da viagem</label><select class="fld" id="ve-dia">' + diaViagemOpts(v.dia) + '</select></div>' +
        '<div><label>Resultado</label><select class="fld" id="ve-res">' + optList(RES_VISITA, v.resultado || '', '—') + '</select></div>' +
        '<div><label>Data</label><input class="fld" type="date" id="ve-data" value="' + esc(v.data_visita || '') + '"></div>' +
        '<div><label>Hora</label><input class="fld" id="ve-hora" value="' + esc(v.hora || '') + '" placeholder="10:30"></div>' +
        '<div class="full"><label>Valor do pedido (R$)</label><input class="fld" id="ve-valor" inputmode="decimal" value="' + esc(numTxt(v.valor_pedido)) + '"></div>' +
        '<div class="full"><label>Observações</label><input class="fld" id="ve-obs" value="' + esc(v.observacoes || '') + '"></div></div>' +
        '<button class="btn dark" style="width:100%;margin-top:8px" data-act="visEditSave" data-id="' + esc(v.id) + '">Salvar visita</button></div>' : '');
  }).join('') : '<p class="note">Nenhuma visita ainda.</p>');
  h += '<div class="lbl">Pedir ou agendar visita</div><div class="fgrid">' +
    '<div><label>Situação</label><select class="fld" id="vn-sit">' + optList(['a agendar', 'agendada'], 'a agendar') + '</select></div>' +
    '<div><label>Dia da viagem</label><select class="fld" id="vn-dia">' + diaViagemOpts(null) + '</select></div>' +
    '<div><label>Data</label><input class="fld" type="date" id="vn-data" min="' + D.today + '"></div>' +
    '<div><label>Hora</label><input class="fld" id="vn-hora" placeholder="10:30"></div>' +
    '<div><label>Observação</label><input class="fld" id="vn-obs" placeholder="Ex.: dona atende à tarde"></div></div>' +
    '<button class="btn" style="width:100%;margin-top:8px" data-act="visNew">+ Registrar pedido de visita</button>' +
    '<div class="note">O ' + esc((D.prosp && D.prosp.closer) || 'Pedro') + ' vê o pedido na aba Visitas e encaixa no roteiro da rota.</div>';
  return h;
}
function loadVis(force) {
  if (!F || !F.conta || (F.vis && !force)) return;
  var conta = F.conta, fid = F.id;
  Promise.all([
    sb.from('visitas').select('*').eq('conta_id', conta).order('criado_em', { ascending: false }),
    sb.from('contas').select('id,nome,rota,rota_anterior,endereco,cidade,uf').eq('id', conta).single(),
    sb.rpc('crm_rotas_da_conta', { p_conta: conta }),
    ROTAS_DB.length ? Promise.resolve(null) : carregarRotas()
  ]).then(function (r) {
    if (!F || F.id !== fid) return;
    F.vis = { rows: q(r[0]), conta: q(r[1]), rotas: q(r[2]) || [] };
    var el = document.getElementById('visBox'); if (el) el.innerHTML = visHtml();
  }).catch(function (e) { toast(e.message, true); });
}
function visRefresh() { var el = document.getElementById('visBox'); if (el) el.innerHTML = visHtml(); }
// a etiqueta de rota que aparece nas fichas carregadas (D) acompanha a mudança
function atualizarRotaLocal(conta, rota) {
  D.leads.concat(D.pv, D.prosp ? D.prosp.rows : []).forEach(function (o) { if (o.conta === conta) o.rota = rota; });
}

/* ---------- loja sem ficha na sua carteira (ex.: aba Visitas) ---------- */
function openConta(id) {
  var aberto = D.leads.filter(function (l) { return l.conta === id && l.tipo === 'Aberto'; })[0];
  var lead = aberto || D.leads.filter(function (l) { return l.conta === id; })[0];
  var x = D.prosp ? D.prosp.rows.filter(function (z) { return z.conta === id; })[0] : null;
  var p = D.pv.filter(function (z) { return z.conta === id; })[0];
  closeSheet();
  if (aberto) return openLead(aberto.id);
  if (p) return openPV(p.id);
  if (x) return openX(x.id);
  if (lead) return openLead(lead.id);
  sb.from('contas').select('*').eq('id', id).single().then(function (r) {
    var c = q(r), loja = ((S.vcache || {}).lista || []).filter(function (z) { return z.id === id; })[0] || {}, px = loja.prosp, lx = loja.lead;
    S.sheet = { type: 'conta', id: id };
    F = { id: 'conta:' + id, conta: id, vis: null };
    var h = head(c.nome, [c.cidade, c.uf].filter(Boolean).join('/')) + '<div class="pb">' +
      contactRow(c.whatsapp || c.telefone, '', c.email, waUrl(c.whatsapp || c.telefone, ''), igUrl(c.instagram), mapUrl(c.nome, c.cidade, c.uf)) +
      '<div class="meta">' + (px ? pill(px.status, XST) : '') + (lx ? pill(lx.status) : '') + (c.segmento ? '<span class="tag">' + esc(c.segmento) + '</span>' : '') + '</div>' +
      '<div class="note">' + (px && px.sdr ? 'Prospecção ' + esc(px.codigo) + ' com ' + esc(px.sdr) + '. ' : '') + (lx ? 'Lead ' + esc(lx.codigo) + (lx.resp ? ' com ' + esc(lx.resp) : '') + '. ' : '') +
      (px || lx ? 'A ficha completa fica com quem cuida da loja.' : 'Loja sem prospecção nem lead ativo no CRM.') + '</div>' + visBlock() + '</div>';
    openSheet(h);
    var d = document.getElementById('d-vis'); if (d) { d.open = true; loadVis(); }
  }).catch(function (e) { toast(e.message, true); });
}

/* ---------- aba Visitas: percurso por dia, lojas da rota, roteiro e prestação de contas ---------- */
function viewVisitas() {
  return '<h1>Visitas</h1><div class="date">Escolha a rota e siga o dia: as lojas já estão na ordem do trajeto</div><div id="visRoot"><div class="boot"><div>' + penaSvg() + '<p>Carregando a rota…</p></div></div></div>';
}
// km de cada dia do plano: rotas com base (saída = chegada) voltam para a base todo dia; as outras seguem de onde pararam
function kmDias(rota, paradas) {
  var base = rota.partida_lat ? { lat: rota.partida_lat, lng: rota.partida_lng } : BASE;
  var fim = rota.chegada_lat ? { lat: rota.chegada_lat, lng: rota.chegada_lng } : base;
  var idaVolta = mesmaBase(rota);
  var dias = {}, ult = 0;
  paradas.filter(function (p) { return !p.sugerida && p.lat; }).forEach(function (p) { (dias[p.dia] = dias[p.dia] || []).push(p); ult = Math.max(ult, p.dia); });
  var out = {}, atual = base;
  out.semLocal = {}; paradas.forEach(function (p) { if (!p.sugerida && !p.lat) out.semLocal[p.dia] = (out.semLocal[p.dia] || 0) + 1; });
  Object.keys(dias).map(Number).sort(function (a, b) { return a - b; }).forEach(function (d) {
    var km = 0; if (idaVolta) atual = base;
    dias[d].sort(function (a, b) { return a.ordem - b.ordem; }).forEach(function (p) { km += distKm(atual, p); atual = p; });
    if (idaVolta) km += distKm(atual, base); else if (d === ult) km += distKm(atual, fim);
    out[d] = Math.round(km * 1.25);
  });
  return out;
}
function mesmaBase(r) {
  if (r.partida_lat && r.chegada_lat) return distKm({ lat: r.partida_lat, lng: r.partida_lng }, { lat: r.chegada_lat, lng: r.chegada_lng }) < 5;
  return (r.partida || '') === (r.chegada || '');
}
function cidadesNoDia(paradas, dia) {
  var k = {};
  paradas.filter(function (p) { return !p.sugerida && p.dia === dia; }).forEach(function (p) { k[chaveCidade(p.cidade || (p.contas || {}).cidade)] = 1; });
  return Object.keys(k).length;
}
function statusLoja(c) {
  if (c.cliente) return 'cliente';
  if (c.lead && c.lead.tipo === 'Aberto') return 'lead';
  if (c.prosp && ['8. Qualificado → Pedro', '9. Virou cliente', '0. Já é cliente'].indexOf(c.prosp.status) >= 0) return 'lead';
  if (c.prosp && ['5. Sem interesse', '6. Fora do ICP'].indexOf(c.prosp.status) >= 0) return 'fora';
  if (c.prosp) return 'prosp';
  return 'historico';
}
// dia da visita: o que o vendedor escolheu; senão, o dia do plano da rota (só como sugestão)
function diaEscolhido(c) { var v = (S.vcache && S.vcache.mv || {})[c.id]; return v && v.dia ? v.dia : null; }
async function loadVisitas() {
  try {
    if (!ROTAS_DB.length) await carregarRotas();
    var rota = S.rota && rotaInfo(S.rota) ? S.rota : ((rotasVisita()[0] || {}).codigo || 'A planejar');
    var filtro = S.vfiltro || 'ativas', info = rotaInfo(rota) || { codigo: rota, nome: rota };
    S.rota = rota;
    var r = await Promise.all([
      sb.rpc('crm_rota_lojas', { p_rota: rota }),
      rota === 'A planejar' ? Promise.resolve({ data: [] }) : sb.from('rota_paradas').select('*, contas(nome,cidade,uf)').eq('rota', rota).order('dia').order('ordem'),
      sb.from('visitas').select('*').in('situacao', ['a agendar', 'agendada', 'reagendar'])
    ]);
    var root = document.getElementById('visRoot'); if (!root || S.tab !== 'visitas' || S.rota !== rota) return;
    var lojas = q(r[0]) || [], paradas = q(r[1]) || [], vis = q(r[2]) || [];
    var mv = {}; vis.forEach(function (v) { if (!mv[v.conta_id] || !v.roteiro_id) mv[v.conta_id] = v; });
    var lista = lojas.filter(function (c) { return statusLoja(c) !== 'fora'; });
    if (filtro === 'ativas') lista = lista.filter(function (c) { return statusLoja(c) !== 'historico' || mv[c.id]; });
    if (filtro === 'agendadas') lista = lista.filter(function (c) { return mv[c.id]; });
    if (filtro === 'quentes') lista = lista.filter(function (c) { var s = statusLoja(c); return s === 'lead' || s === 'cliente'; });
    S.vcache = { lista: lista, mv: mv, paradas: paradas, rota: info };
    var pode = podeRoteiro();
    // v5.29: tela simples. Rotas em faixa; um cartão por dia com as lojas na ordem do trajeto; editar fica recolhido
    var h = '<div class="seg vrotas">' + rotasVisita().map(function (x) { return '<button data-vrota="' + esc(x.codigo) + '" class="' + (x.codigo === rota ? 'on' : '') + '" title="' + esc(x.nome) + '">' + esc(x.codigo) + '</button>'; }).join('') +
      '<button data-vrota="A planejar" class="' + (rota === 'A planejar' ? 'on' : '') + '">A planejar</button>' +
      (pode ? '<button data-act="rotaNova">＋ Nova rota</button>' : '') + '</div>';
    if (rota === 'A planejar') {
      h += '<p class="hint" style="color:var(--muted);font-size:13px;margin:0 0 12px">Lojas ativas fora das rotas. ' + (pode ? 'Use “Incluir em” para colocar a loja numa rota.' : 'O gestor e o Pedro incluem essas lojas nas rotas.') + '</p>' + agendaHtml(rota, lista, mv, pode, paradas);
    } else h += diasVisitaHtml(info, lista, mv, pode, paradas);
    h += '<details class="rots"><summary>🗂️ Roteiros salvos e prestação de contas</summary><div id="vRots"><p class="note">Carregando…</p></div></details>';
    root.innerHTML = h;
    loadRoteiros();
  } catch (e) { toast(e.message, true); }
}
// v5.29: dia efetivo da loja = o que o vendedor escolheu; senão o do plano da rota
function diaLoja(c, mv) { var v = mv[c.id]; return (v && v.dia) || c.dia || 0; }
function linhaVisita(c, v, n, pode, nDias) {
  var st = c.lead && c.lead.tipo === 'Aberto' ? pill(c.lead.status) : c.prosp ? pill(c.prosp.status, XST) : c.cliente ? pill('Cliente', PST) : '';
  var wa = waUrl(c.whatsapp || c.telefone, ''), mapa = mapUrl(c.nome + (c.endereco ? ' ' + c.endereco : ''), c.cidade, c.uf);
  var feita = v && v.situacao === 'realizada';
  var sel = '';
  if (pode && S.vedit) {
    sel = '<select class="fld vdsel" data-vdiasel="' + esc(c.id) + '"><option value="0">Sem dia</option>';
    for (var d = 1; d <= nDias; d++) sel += '<option value="' + d + '"' + (diaLoja(c, S.vcache.mv) === d ? ' selected' : '') + '>Dia ' + d + '</option>';
    sel += '</select>';
  }
  return '<div class="vlin' + (feita ? ' feita' : '') + '" data-vconta="' + esc(c.id) + '"><span class="vn">' + (feita ? '✓' : n) + '</span>' +
    '<div class="vlt"><div class="vltn"><b>' + esc(c.nome) + '</b>' + st + '</div><small>' + esc(c.cidade || '') + (c.endereco ? ' · ' + esc(c.endereco) : '') + (v && v.hora ? ' · ' + esc(v.hora) : '') + '</small></div>' +
    '<div class="vacts">' + sel + (wa ? '<a class="vico w" href="' + esc(wa) + '" target="_blank" rel="noopener" aria-label="WhatsApp">' + ICON.chat + '</a>' : '') +
    (mapa ? '<a class="vico" href="' + esc(mapa) + '" target="_blank" rel="noopener" aria-label="Mapa">' + ICON.pin + '</a>' : '') + '</div></div>';
}
function diasVisitaHtml(info, lista, mv, pode, paradas) {
  var km = kmDias(info, paradas), grupos = {}, sem = [];
  lista.forEach(function (c) { var d = diaLoja(c, mv); if (d) (grupos[d] = grupos[d] || []).push(c); else sem.push(c); });
  var dias = Object.keys(grupos).map(Number).sort(function (a, b) { return a - b; });
  var nDias = Math.max(dias.length ? dias[dias.length - 1] : 0, 1) + 1;
  var h = '<div class="vresumo"><b>' + esc(info.codigo + ' · ' + info.nome) + '</b><span>' + dias.length + (dias.length === 1 ? ' dia' : ' dias') + ' · ' + lista.length + (lista.length === 1 ? ' loja' : ' lojas') + ' · saída ' + esc(info.partida || '—') + (mesmaBase(info) ? ' (volta no mesmo dia)' : ' → ' + esc(info.chegada || '—')) + '</span>' +
    (pode ? '<button class="chip" data-act="vEditar">' + (S.vedit ? '✓ Concluir' : '✏️ Mudar lojas de dia') + '</button>' : '') + '</div>';
  if (!dias.length && !sem.length) return h + '<div class="empty">' + penaSvg() + '<p>Rota sem lojas ainda.</p></div>';
  dias.forEach(function (d) {
    var ls = grupos[d].slice().sort(function (a, b) { return (a.pordem || 99) - (b.pordem || 99) || String(a.cidade).localeCompare(String(b.cidade)) || String(a.nome).localeCompare(String(b.nome)); });
    var cids = []; ls.forEach(function (c) { if (c.cidade && cids.indexOf(c.cidade) < 0) cids.push(c.cidade); });
    var feitas = ls.filter(function (c) { return mv[c.id] && mv[c.id].situacao === 'realizada'; }).length;
    var mapa = mapsTrechos(ls, info);
    h += '<div class="vdia"><div class="vdia-h"><div><b>Dia ' + d + '</b><span>' + esc(cids.join(' · ')) + '</span></div><small>' + ls.length + (ls.length === 1 ? ' loja' : ' lojas') + (km[d] ? ' · ~' + km[d] + ' km' : '') + (feitas ? ' · ' + feitas + ' visitadas' : '') + '</small></div>' +
      '<div class="vdia-acts">' + mapa.map(function (u, k) { return '<a class="btn" href="' + esc(u) + '" target="_blank" rel="noopener">🗺️ ' + (mapa.length > 1 ? 'Trecho ' + (k + 1) : 'Rota no Maps') + '</a>'; }).join('') +
      (pode ? '<button class="btn" data-mdia="' + d + '">🧾 Montar roteiro</button>' : '') + '</div>' +
      ls.map(function (c, i) { return linhaVisita(c, mv[c.id], i + 1, pode, nDias); }).join('') + '</div>';
  });
  if (sem.length) h += '<details class="vsem"><summary>Lojas da rota sem dia (' + sem.length + ')</summary>' + sem.map(function (c, i) { return linhaVisita(c, mv[c.id], '·', pode, nDias); }).join('') + '</details>';
  if (pode) h += '<details class="vedit"><summary>⚙️ Editar a rota (cidades, saída e chegada)</summary>' + editarPercursoHtml(info, paradas, lista) + '</details>';
  return h;
}
// plano da rota em poucas linhas; a edição fica recolhida
function resumoRota(info, paradas, lojas, pode) {
  var km = kmDias(info, paradas), maxDia = paradas.reduce(function (m, p) { return Math.max(m, p.dia); }, 0);
  var h = '<div class="rot"><h3>' + esc(info.codigo + ' · ' + info.nome) + '</h3><p class="quando">' + esc(info.partida || '—') + ' → ' + esc(info.chegada || '—') + '</p><div class="plano">';
  for (var d = 1; d <= maxDia; d++) {
    var ps = paradas.filter(function (p) { return p.dia === d; }); if (!ps.length) continue;
    var n = cidadesNoDia(paradas, d);
    h += '<div class="pdia"><b>Dia ' + d + '</b><span>' + ps.map(function (p) {
      var nome = p.conta_id ? '🏬 ' + ((p.contas || {}).nome || 'Loja') : p.cidade + (p.uf && p.uf !== 'SP' ? '/' + p.uf : '');
      return esc(nome) + (p.sugerida ? ' <i class="sug">(sugestão)</i>' : '');
    }).join(' · ') + (n > 3 ? ' <span class="aviso3">⚠️ ' + n + ' cidades</span>' : '') + '</span><small>' + (km[d] ? '~' + km[d] + ' km' : '') + '</small></div>';
  }
  if (!maxDia) h += '<p class="note">Rota sem cidades ainda.</p>';
  h += '</div><p class="note" style="margin-top:4px">Plano sugerido. O dia de cada loja é você que escolhe nos cartões abaixo (dá para juntar mais cidades num dia se a demanda pedir).</p>';
  if (info.observacao) h += '<p class="note">' + esc(info.observacao) + '</p>';
  if (pode) h += '<details><summary>✏️ Editar percurso</summary>' + editarPercursoHtml(info, paradas, lojas) + '</details>';
  return h + '</div>';
}
function editarPercursoHtml(info, paradas, lojas) {
  var porCidade = {};
  lojas.forEach(function (c) { if (statusLoja(c) !== 'fora' && statusLoja(c) !== 'historico') { var k = chaveCidade(c.cidade); porCidade[k] = (porCidade[k] || 0) + 1; } });
  var maxDia = paradas.reduce(function (m, p) { return Math.max(m, p.dia); }, 0);
  var diaOpts = function (sel) { var o = ''; for (var i = 1; i <= maxDia + 1; i++) o += '<option value="' + i + '"' + (i === sel ? ' selected' : '') + '>Dia ' + i + (i > maxDia ? ' (novo)' : '') + '</option>'; return o; };
  var h = '<div class="lbl">Rota</div><div class="fgrid">' +
    '<div class="full"><label>Nome</label><input class="fld" id="re-nome" value="' + esc(info.nome) + '"></div>' +
    '<div><label>Saída</label><input class="fld" id="re-ini" value="' + esc(info.partida || '') + '" placeholder="Cidade, UF"></div>' +
    '<div><label>Chegada</label><input class="fld" id="re-fim" value="' + esc(info.chegada || '') + '" placeholder="Cidade, UF"></div>' +
    '<div class="full"><label>Observação</label><textarea class="fld" id="re-obs">' + esc(info.observacao || '') + '</textarea></div></div>' +
    '<button class="btn dark" style="width:100%;margin-top:8px" data-act="rotaEditar">Salvar a rota</button>';
  h += '<div class="lbl">Cidades e lojas do plano</div>' + paradas.map(function (p) {
    var nome = p.conta_id ? '🏬 ' + ((p.contas || {}).nome || 'Loja') + ' · ' + ((p.contas || {}).cidade || '') : (p.cidade + (p.uf && p.uf !== 'SP' ? '/' + p.uf : ''));
    var nl = p.conta_id ? '' : (porCidade[chaveCidade(p.cidade)] || 0);
    return '<div class="vrow"><div><b>' + esc(nome) + '</b>' + (p.sugerida ? ' <span class="tag red">sugestão</span>' : '') +
      (p.conta_id ? ' <span class="tag">loja avulsa</span>' : ' <small>' + (nl ? nl + (nl > 1 ? ' lojas' : ' loja') : 'sem lojas no CRM') + '</small>') +
      (p.motivo ? '<br><small>' + esc(p.motivo) + '</small>' : '') + '</div>' +
      '<div style="display:flex;gap:6px;align-items:center;flex:none"><select class="fld" style="width:auto;padding:6px 8px;font-size:13px" data-pdia="' + esc(p.id) + '">' + diaOpts(p.dia) + '</select>' +
      (p.sugerida ? '<button class="chip" data-pok="' + esc(p.id) + '" title="Confirmar na rota">✓</button>' : '') +
      '<button class="chip" data-pdel="' + esc(p.id) + '" title="Tirar da rota">×</button></div></div>';
  }).join('');
  var livre = 1; while (livre <= maxDia && cidadesNoDia(paradas, livre) >= 3) livre++;
  h += '<div class="lbl">Incluir cidade</div><div class="fgrid"><div class="full"><label>Cidade</label><input class="fld" id="pc-cidade" placeholder="Ex.: Votuporanga"></div>' +
    '<div><label>UF</label><select class="fld" id="pc-uf">' + optList(UFS_ROTA, 'SP') + '</select></div>' +
    '<div><label>Dia do plano</label><select class="fld" id="pc-dia">' + diaOpts(livre) + '</select></div></div>' +
    '<button class="btn dark" style="width:100%;margin-top:8px" data-act="paradaCidade">Incluir cidade</button>' +
    '<div class="lbl">Incluir loja de outra cidade</div><div class="fgrid"><div class="full"><label>Nome da loja</label><input class="fld" id="pc-busca" placeholder="Digite 3 letras do nome"></div>' +
    '<div><label>Dia do plano</label><select class="fld" id="pc-dia2">' + diaOpts(livre) + '</select></div></div><div id="pc-res"></div>' +
    '<div class="note">O combinado é até 3 cidades por dia; o CRM avisa quando passa, mas não bloqueia.</div>';
  return h;
}
function marcada(id, v) { var m = S.vmarc || {}; return id in m ? m[id] : !!(v && !v.roteiro_id); }
function atualizaConta() {
  var el = document.getElementById('vConta'); if (!el || !S.vcache) return;
  var n = S.vcache.lista.filter(function (c) { return marcada(c.id, S.vcache.mv[c.id]); }).length;
  el.textContent = n ? n + (n > 1 ? ' lojas' : ' loja') + ' no roteiro' : 'Toque em “＋ Roteiro” nas lojas';
}
// lojas agrupadas pelo dia que o vendedor escolheu
function agendaHtml(rota, lista, mv, pode, paradas) {
  if (!lista.length) return '<div class="empty">' + penaSvg() + '<p>Nenhuma loja com esse filtro.' + (rota !== 'A planejar' ? ' Inclua cidades ou lojas em “Editar percurso”.' : '') + '</p></div>';
  var planejar = rota === 'A planejar';
  var maxPlano = (paradas || []).reduce(function (m, p) { return Math.max(m, p.dia); }, 0);
  var maxEsc = lista.reduce(function (m, c) { var v = mv[c.id]; return Math.max(m, v && v.dia || 0); }, 0);
  var nDias = Math.max(maxPlano, maxEsc, 3) + 1;
  var grupos = [], idx = {};
  lista.slice().sort(function (a, b) {
    var da = (mv[a.id] && mv[a.id].dia) || 99, db = (mv[b.id] && mv[b.id].dia) || 99;
    return da - db || (a.dia || 99) - (b.dia || 99) || (a.pordem || 99) - (b.pordem || 99) || String(a.cidade).localeCompare(String(b.cidade)) || String(a.nome).localeCompare(String(b.nome));
  }).forEach(function (c) {
    var v = mv[c.id];
    var g = planejar ? (c.uf || '—') + ' · ' + (c.cidade || 'sem cidade') : (v && v.dia ? 'Dia ' + v.dia : 'Ainda sem dia');
    if (!(g in idx)) { idx[g] = grupos.length; grupos.push([g, []]); }
    grupos[idx[g]][1].push(c);
  });
  return '<section class="sec">' + grupos.map(function (g) {
    var cids = {}; g[1].forEach(function (c) { cids[chaveCidade(c.cidade)] = c.cidade; });
    var nc = Object.keys(cids).length, ehDia = /^Dia /.test(g[0]);
    return '<h2>' + esc(g[0]) + ' <span class="n">' + g[1].length + '</span></h2>' +
      (ehDia ? '<p class="hint">' + esc(Object.keys(cids).map(function (k) { return cids[k]; }).join(' · ')) + (nc > 3 ? ' <span class="aviso3">⚠️ ' + nc + ' cidades no mesmo dia (o combinado é até 3; ok se a demanda pedir)</span>' : '') + '</p>' :
        g[0] === 'Ainda sem dia' ? '<p class="hint">Escolha o dia de cada loja no quadro laranja.</p>' : '') +
      '<div class="list two">' + g[1].map(function (c) { return cartaoVisita(c, mv[c.id], pode, planejar, nDias); }).join('') + '</div>';
  }).join('') + '</section>';
}
function cartaoVisita(c, v, pode, planejar, nDias) {
  var st = c.lead && c.lead.tipo === 'Aberto' ? pill(c.lead.status) : c.prosp ? pill(c.prosp.status, XST) : c.cliente ? pill('Ativo', PST) : '';
  var quem = [c.prosp && c.prosp.sdr ? 'SDR ' + c.prosp.sdr : '', c.lead && c.lead.resp && c.lead.tipo === 'Aberto' ? 'lead com ' + c.lead.resp : '', c.cliente ? 'cliente' : ''].filter(Boolean).join(' · ');
  var wa = waUrl(c.whatsapp || c.telefone, ''), mapa = mapUrl(c.nome + (c.endereco ? ' ' + c.endereco : ''), c.cidade, c.uf);
  var visita = v ? '📍 Visita ' + esc(v.situacao) + (v.dia ? ' · <b>Dia ' + v.dia + '</b>' : '') + (v.data_visita ? ' · ' + br(v.data_visita) : '') + (v.hora ? ' ' + esc(v.hora) : '') + (v.roteiro_id ? ' · em roteiro' : '')
    : '📍 Sem visita marcada' + (c.dia && !planejar ? ' · plano: Dia ' + c.dia : '');
  var dias = '';
  if (pode && !planejar) {
    dias = '<div class="dias"><span>Dia:</span>';
    for (var d = 1; d <= nDias; d++) dias += '<button data-vdia="' + esc(c.id) + '|' + d + '" class="' + (v && v.dia === d ? 'on' : '') + '">' + d + '</button>';
    if (v && v.dia) dias += '<button data-vdia="' + esc(c.id) + '|0" title="Tirar o dia">—</button>';
    dias += '</div>';
  }
  var on = marcada(c.id, v);
  return '<article class="card vcard' + (v && !v.roteiro_id ? ' c-orange' : '') + '" data-vconta="' + esc(c.id) + '"><div class="cm">' +
    '<div class="ct"><b>' + esc(c.nome) + '</b>' + st + '</div>' +
    '<div class="cs">' + esc([c.cidade, c.uf].filter(Boolean).join('/')) + (c.endereco ? ' · ' + esc(c.endereco) : ' · sem endereço') + '</div>' +
    '<div class="cn t-muted">' + esc(quem || (c.prosp ? 'prospecção sem SDR' : c.lead ? 'lead ' + c.lead.status : 'histórico do RD')) + (planejar && c.rota_anterior ? ' · rota antiga ' + esc(c.rota_anterior) : '') + '</div>' +
    '<div class="vbox"><div class="vbox-t' + (v ? '' : ' sem') + '">' + visita + '</div>' + dias + '</div>' +
    '<div class="qa">' + (wa ? '<a class="qb w" href="' + esc(wa) + '" target="_blank" rel="noopener">' + ICON.chat + '<span>WhatsApp</span></a>' : '') +
    (mapa ? '<a class="qb" href="' + esc(mapa) + '" target="_blank" rel="noopener">' + ICON.pin + '<span>Mapa</span></a>' : '') +
    (pode && !planejar ? '<button class="chip marca' + (on ? ' on' : '') + '" data-marca="' + esc(c.id) + '">' + (on ? '✓ No roteiro' : '＋ Roteiro') + '</button>' : '') +
    (pode && planejar ? '<select class="fld" style="width:auto;padding:6px 10px;font-size:13px" data-incluir="' + esc(c.id) + '"><option value="">Incluir em…</option>' +
      rotasVisita().map(function (r) { return '<option value="' + esc(r.codigo) + '">' + esc(r.codigo) + '</option>'; }).join('') + '</select>' : '') +
    '</div></div></article>';
}
async function setDia(conta, n, el) {
  var v = (S.vcache.mv || {})[conta];
  if (el) el.disabled = true;
  try {
    if (v) { var r = q(await sb.from('visitas').update({ dia: n || null }).eq('id', v.id).select('id')); if (!r.length) throw new Error('Sem permissão para alterar esta visita.'); }
    else if (n) { var user = (await sb.auth.getUser()).data.user; q(await sb.from('visitas').insert({ conta_id: conta, situacao: 'a agendar', dia: n, agendado_por: D.me, criado_por: user.email })); }
    S.vmarc = S.vmarc || {}; if (n) S.vmarc[conta] = true;
    toast(n ? 'Loja no Dia ' + n + ' ✓' : 'Dia tirado ✓');
    loadVisitas();
  } catch (e) { if (el) el.disabled = false; toast(e.message, true); }
}
var ROT_SEL = '*, visitas(id,ordem,situacao,resultado,valor_pedido,data_visita,hora,conta_id,contas(nome,cidade,uf,endereco,whatsapp,telefone))';
function loadRoteiros() {
  sb.from('roteiros').select(ROT_SEL).order('criado_em', { ascending: false }).limit(20).then(function (r) {
    var rots = q(r), el = document.getElementById('vRots'); if (!el) return;
    S.vrots = rots;
    el.innerHTML = rots.length ? '<section class="sec"><h2>Roteiros <span class="n">' + rots.length + '</span></h2>' + rots.map(function (rt) {
      var vs = (rt.visitas || []).slice().sort(function (a, b) { return (a.ordem || 99) - (b.ordem || 99); });
      var feitas = vs.filter(function (v) { return v.situacao === 'realizada'; }).length;
      var ped = vs.reduce(function (s, v) { return s + (Number(v.valor_pedido) || 0); }, 0);
      return '<div class="rot"><h3>' + esc(rt.nome) + ' ' + pill(rt.status) + '</h3><p class="quando">' + (rt.data_inicio ? dataBR(rt.data_inicio) + ' a ' + dataBR(rt.data_fim) + ' · ' : '') +
        vs.length + ' paradas · ' + feitas + ' realizadas · pedidos ' + money(ped || 0) + ' · ~' + (rt.km_previsto || '?') + ' km · previsto ' + moneyC(rt.custo_previsto) + (rt.custo_real ? ' · real ' + moneyC(rt.custo_real) : '') + '</p>' +
        '<div class="links"><button data-prest="' + esc(rt.id) + '">🧾 Prestação de contas</button>' + mapsTrechos(vs.map(function (v) { return v.contas || {}; }), rotaInfo(rt.rota)).map(function (u, k) { return '<a target="_blank" rel="noopener" href="' + esc(u) + '">🗺️ Trecho ' + (k + 1) + '</a>'; }).join('') + '</div>' +
        vs.map(function (v) { var c = v.contas || {}; return '<div class="parada clic" data-vconta="' + esc(v.conta_id) + '"><div class="n">' + (v.ordem || '-') + '</div><div><b>' + esc(c.nome) + '</b><small>' + esc(c.cidade || '') + ' · ' + esc(v.situacao) + (v.data_visita ? ' ' + br(v.data_visita) : '') + ' ' + esc(v.hora || '') + (v.resultado ? ' · ' + esc(v.resultado) : '') + '</small></div>' +
          (waUrl(c.whatsapp || c.telefone, '') ? '<a class="go" target="_blank" rel="noopener" href="' + esc(waUrl(c.whatsapp || c.telefone, '')) + '" aria-label="WhatsApp">' + ICON.chat + '</a>' : '<span></span>') + '</div>'; }).join('') + '</div>';
    }).join('') + '</section>' : '';
  }).catch(function (e) { toast(e.message, true); });
}
// links do Google Maps: da saída da rota até a chegada, em trechos de até 10 pontos
function mapsTrechos(contas, rota) {
  var ini = rota && rota.partida ? rota.partida : BASE.nome, fim = rota && rota.chegada ? rota.chegada : ini;
  var pts = contas.map(function (c) { return c.lat && c.lng ? c.lat + ',' + c.lng : ([c.endereco, c.cidade, c.uf].filter(Boolean).join(', ') || c.nome); });   // v5.29: coordenada da loja quando houver
  var todos = [ini].concat(pts, [fim]), out = [];
  for (var k = 0; k < todos.length - 1; k += 9) out.push('https://www.google.com/maps/dir/' + todos.slice(k, k + 10).map(encodeURIComponent).join('/'));
  return out;
}
function distKm(a, b) { var R = 6371, rad = Math.PI / 180, dLa = (b.lat - a.lat) * rad, dLo = (b.lng - a.lng) * rad; var h = Math.pow(Math.sin(dLa / 2), 2) + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.pow(Math.sin(dLo / 2), 2); return 2 * R * Math.asin(Math.sqrt(h)); }
function esperar(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
async function geocodificar(c) {
  if (c.lat && c.lng) return c;
  if (!c.endereco) return c; // sem endereço: usa o centro da cidade da rota
  try {
    await esperar(1100); // limite do OpenStreetMap: 1 consulta por segundo
    var js = await (await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=' + encodeURIComponent([c.endereco, c.cidade, c.uf, 'Brasil'].filter(Boolean).join(', ')))).json();
    if (js.length) { c.lat = +js[0].lat; c.lng = +js[0].lon; await sb.from('contas').update({ lat: c.lat, lng: c.lng }).eq('id', c.id); }
  } catch (e) { console.warn('geocodificação falhou', c.nome, e); }
  return c;
}
async function geoCidade(cidade, uf) {
  try {
    var js = await (await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=' + encodeURIComponent([cidade, uf, 'Brasil'].join(', ')))).json();
    return js.length ? { lat: +js[0].lat, lng: +js[0].lon } : null;
  } catch (e) { return null; }
}
// roteiro na ordem do percurso (dia e ordem das cidades); dentro de cada cidade, da loja mais próxima para a seguinte
async function montarRoteiro() {
  if (!podeRoteiro()) { toast('Só o gestor e vendas montam roteiros.', true); return; }
  var bt = document.getElementById('btnMontar'); if (!bt || bt.disabled) return;
  var ids = S.vcache.lista.filter(function (c) { return marcada(c.id, S.vcache.mv[c.id]); }).map(function (c) { return c.id; });
  if (!ids.length) { toast('Toque em “＋ Roteiro” nas lojas que entram na viagem.', true); return; }
  bt.disabled = true;
  try {
    var vc = S.vcache, info = vc.rota, paradas = vc.paradas || [];
    var coordCidade = {}; paradas.forEach(function (p) { if (p.lat && p.cidade) coordCidade[chaveCidade(p.cidade)] = { lat: p.lat, lng: p.lng }; });
    var contas = vc.lista.filter(function (c) { return ids.indexOf(c.id) >= 0; }).map(function (c) { return Object.assign({}, c); });
    var falta = contas.filter(function (c) { return !c.lat && c.endereco; }).length, i = 0;
    for (var c of contas) { if (!c.lat && c.endereco) { bt.textContent = 'Localizando ' + (++i) + ' de ' + falta + '…'; await geocodificar(c); } }
    for (var c2 of contas) {
      var k2 = chaveCidade(c2.cidade);
      if (!c2.lat && k2 && !coordCidade[k2]) { bt.textContent = 'Localizando ' + c2.cidade + '…'; await esperar(1100); var gc = await geoCidade(c2.cidade, c2.uf); if (gc) coordCidade[k2] = gc; }
    }
    contas.forEach(function (c) { var cc = coordCidade[chaveCidade(c.cidade)]; c._p = c.lat ? { lat: c.lat, lng: c.lng } : cc || null; });
    var base = info.partida_lat ? { lat: info.partida_lat, lng: info.partida_lng } : BASE;
    var fim = info.chegada_lat ? { lat: info.chegada_lat, lng: info.chegada_lng } : base;
    var idaVolta = mesmaBase(info);
    contas.forEach(function (c) { c._dia = diaEscolhido(c) || c.dia || 98; });
    var grupos = {}; contas.forEach(function (c) { var g = c._dia * 1000 + (c.pordem || 0); (grupos[g] = grupos[g] || []).push(c); });
    var ordem = [], atual = base, km = 0, diaAnt = null;
    Object.keys(grupos).map(Number).sort(function (a, b) { return a - b; }).forEach(function (g) {
      var dia = Math.floor(g / 1000);
      if (idaVolta && diaAnt !== null && dia !== diaAnt) { km += distKm(atual, base); atual = base; }
      diaAnt = dia;
      var resto = grupos[g].filter(function (c) { return c._p; }), sem = grupos[g].filter(function (c) { return !c._p; });
      while (resto.length) { resto.sort(function (a, b) { return distKm(atual, a._p) - distKm(atual, b._p); }); var prox = resto.shift(); km += distKm(atual, prox._p); ordem.push(prox); atual = prox._p; }
      ordem = ordem.concat(sem);
    });
    km += distKm(atual, fim);
    var kmR = Math.round(km * 1.25), semLocal = ordem.filter(function (c) { return !c._p; }).length;
    S.rotDraft = { fin: ordem, rota: info.codigo, km: kmR };
    var porDia = {}; ordem.forEach(function (c) { if (c._dia < 98) { porDia[c._dia] = porDia[c._dia] || {}; porDia[c._dia][chaveCidade(c.cidade)] = 1; } });
    var cheios = Object.keys(porDia).filter(function (d) { return Object.keys(porDia[d]).length > 3; });
    S.sheet = { type: 'rot' };
    openWide(head('Roteiro · ' + info.codigo, info.nome) + '<div class="pb">' +
      '<p class="note" style="margin-top:0">' + ordem.length + ' paradas · ~' + kmR + ' km rodoviários estimados (linha reta × 1,25), de ' + esc(info.partida || BASE.nome) + ' a ' + esc(info.chegada || info.partida || BASE.nome) +
      (semLocal ? ' · ' + semLocal + ' sem localização' : '') + '</p>' +
      (cheios.length ? '<p class="note aviso3">⚠️ ' + cheios.map(function (d) { return 'Dia ' + d + ' com ' + Object.keys(porDia[d]).length + ' cidades'; }).join(' · ') + ' (o combinado é até 3; ok se a demanda pedir).</p>' : '') +
      (ordem.some(function (c) { return c._dia === 98; }) ? '<p class="note">Lojas sem dia escolhido vão no fim. Escolha o dia no cartão da loja para encaixá-las.</p>' : '') +
      '<div class="links">' + mapsTrechos(ordem, info).map(function (u, k) { return '<a target="_blank" rel="noopener" href="' + esc(u) + '">🗺️ Trecho ' + (k + 1) + ' no Google Maps</a>'; }).join('') + '</div>' +
      '<div class="pc">' + ordem.map(function (c, k) { return '<div class="parada"><div class="n">' + (k + 1) + '</div><div><b>' + esc(c.nome) + '</b><small>' + (c._dia < 98 ? 'Dia ' + c._dia + ' · ' : 'Sem dia · ') + esc([c.endereco, c.cidade].filter(Boolean).join(' · ')) + '</small></div>' +
        (waUrl(c.whatsapp || c.telefone, '') ? '<a class="go" target="_blank" rel="noopener" href="' + esc(waUrl(c.whatsapp || c.telefone, '')) + '">' + ICON.chat + '</a>' : '<span></span>') + '</div>'; }).join('') + '</div>' +
      '<div class="lbl">Dados do roteiro</div><div class="fgrid"><div class="full"><label>Nome</label><input class="fld" id="rt-nome" value="' + esc(info.codigo + ' · ' + br(D.today)) + '"></div>' +
      '<div><label>Saída</label><input class="fld" type="date" id="rt-ini"></div><div><label>Volta</label><input class="fld" type="date" id="rt-fim"></div>' +
      '<div class="full"><label>Custo previsto (R$)</label><input class="fld" id="rt-custo" inputmode="decimal" value="' + Math.round(kmR * 1.12 + 270) + '"></div></div>' +
      '<div class="note">Custo previsto = km × R$ 1,12 + hotel e diária (R$ 270). Teto por 1º pedido: ' + moneyC(PRIMEIRO_PEDIDO_BASE / MER_MIN_B2B) + ' (1º pedido ÷ ' + String(MER_MIN_B2B).replace('.', ',') + ').</div>' +
      '</div><div class="pf"><button class="btn" data-act="close">Cancelar</button><button class="btn primary" data-act="rotSave" id="btnSave">Salvar roteiro e marcar visitas</button></div>');
  } finally { bt.disabled = false; bt.textContent = 'Montar roteiro'; }
}
async function salvarRoteiro() {
  var dr = S.rotDraft; if (!dr) return;
  var btn = document.getElementById('btnSave'); if (btn.disabled) return; busy(btn, true);
  try {
    if (!dr.id) dr.id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (ch) { var r = crypto.getRandomValues(new Uint8Array(1))[0] & 15; return (ch === 'x' ? r : (r & 3 | 8)).toString(16); });
    q(await sb.rpc('crm_salvar_roteiro', { p_id: dr.id, p_rota: dr.rota, p_nome: document.getElementById('rt-nome').value || dr.rota,
      p_ini: document.getElementById('rt-ini').value || null, p_fim: document.getElementById('rt-fim').value || null,
      p_km: dr.km, p_custo: numBR(document.getElementById('rt-custo').value), p_contas: dr.fin.map(function (c) { return c.id; }),
      p_dias: dr.fin.map(function (c) { return c._dia < 98 ? c._dia : null; }) }));
    S.vmarc = {}; closeSheet(); toast('Roteiro salvo ✓'); if (S.tab === 'visitas') loadVisitas();
  } catch (e) { busy(btn, false, 'Salvar roteiro e marcar visitas'); toast(e.message, true); }
}
// editar e criar rotas (gestor e vendas)
async function ponto(txt) {
  var t = String(txt || '').trim(); if (!t) return { nome: null, lat: null, lng: null };
  var js = null;
  try { var res = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=' + encodeURIComponent(t + ', Brasil')); js = res.ok ? await res.json() : null; } catch (e) { js = null; }
  return { nome: t, lat: js && js.length ? +js[0].lat : null, lng: js && js.length ? +js[0].lon : null };
}
async function salvarRota() {
  var info = S.vcache.rota, g = function (id) { return document.getElementById(id).value.trim(); }, bt = document.querySelector('[data-act="rotaEditar"]');
  var upd = { nome: g('re-nome') || info.nome, observacao: g('re-obs') || null };
  bt.disabled = true;
  try {
    if (g('re-ini') !== (info.partida || '')) { var a = await ponto(g('re-ini')); if (a.nome && a.lat == null) throw new Error('Não achei a saída "' + a.nome + '" no mapa. Escreva como "Cidade, UF".'); upd.partida = a.nome; upd.partida_lat = a.lat; upd.partida_lng = a.lng; await esperar(1100); }
    if (g('re-fim') !== (info.chegada || '')) { var b = await ponto(g('re-fim')); if (b.nome && b.lat == null) throw new Error('Não achei a chegada "' + b.nome + '" no mapa. Escreva como "Cidade, UF".'); upd.chegada = b.nome; upd.chegada_lat = b.lat; upd.chegada_lng = b.lng; }
    var r = q(await sb.from('rotas').update(upd).eq('codigo', info.codigo).select('codigo'));
    if (!r.length) throw new Error('Sem permissão para alterar a rota.');
    await carregarRotas(); toast('Rota ' + info.codigo + ' salva ✓'); loadVisitas();
  } catch (e) { bt.disabled = false; toast(e.message, true); }
}
function abrirNovaRota() {
  S.sheet = { type: 'novarota' };
  openSheet(head('Nova rota', 'Depois inclua as cidades por dia (no máximo 3 por dia)') + '<div class="pb"><div class="fgrid">' +
    '<div><label>Código *</label><input class="fld" id="nr-cod" placeholder="Ex.: R2 ou R1.6"></div>' +
    '<div><label>Nome *</label><input class="fld" id="nr-nome" placeholder="Ex.: Triângulo · Uberaba e Uberlândia"></div>' +
    '<div><label>Saída</label><input class="fld" id="nr-ini" value="Jaguariúna, SP"></div>' +
    '<div><label>Chegada</label><input class="fld" id="nr-fim" value="Jaguariúna, SP"></div>' +
    '<div class="full"><label>Observação</label><textarea class="fld" id="nr-obs"></textarea></div></div>' +
    '<div class="note">Quando a saída é igual à chegada, o CRM conta cada dia saindo e voltando para a base. Se forem diferentes, os dias seguem em sequência.</div></div>' +
    '<div class="pf"><button class="btn" data-act="close">Cancelar</button><button class="btn primary" data-act="rotaCriar" id="btnSave">Criar rota</button></div>');
}
async function criarRota() {
  var g = function (id) { return document.getElementById(id).value.trim(); }, btn = document.getElementById('btnSave');
  var cod = g('nr-cod').toUpperCase(), nome = g('nr-nome');
  if (!/^R\d+(\.\d+)?$/.test(cod)) { toast('Use um código como R2 ou R1.6.', true); return; }
  if (!nome) { toast('Dê um nome para a rota.', true); return; }
  if (rotaInfo(cod)) { toast('Já existe a rota ' + cod + '.', true); return; }
  busy(btn, true);
  try {
    var a = await ponto(g('nr-ini')); await esperar(1100); var b = await ponto(g('nr-fim'));
    if ((a.nome && a.lat == null) || (b.nome && b.lat == null)) throw new Error('Não achei a saída ou a chegada no mapa. Escreva como "Cidade, UF".');
    var ordem = ROTAS_DB.filter(function (r) { return r.codigo !== 'A planejar'; }).reduce(function (m, r) { return Math.max(m, r.ordem || 0); }, 0) + 10;
    q(await sb.from('rotas').insert({ codigo: cod, nome: nome, ordem: ordem, partida: a.nome, partida_lat: a.lat, partida_lng: a.lng,
      chegada: b.nome, chegada_lat: b.lat, chegada_lng: b.lng, observacao: g('nr-obs') || null }));
    await carregarRotas(); S.rota = cod; closeSheet(); toast('Rota ' + cod + ' criada ✓ Agora inclua as cidades.'); if (S.tab === 'visitas') loadVisitas();
  } catch (e) { busy(btn, false, 'Criar rota'); toast(e.message, true); }
}
// incluir cidade no percurso (com coordenada para estimar os km do dia)
async function incluirCidade() {
  var cid = document.getElementById('pc-cidade').value.trim(), uf = document.getElementById('pc-uf').value, dia = Number(document.getElementById('pc-dia').value);
  if (!cid) { toast('Digite a cidade.', true); return; }
  var vc = S.vcache, bt = document.querySelector('[data-act="paradaCidade"]'); bt.disabled = true;
  try {
    var g = await geoCidade(cid, uf), user = (await sb.auth.getUser()).data.user;
    var ordem = (vc.paradas || []).filter(function (p) { return p.dia === dia; }).reduce(function (m, p) { return Math.max(m, p.ordem); }, 0) + 1;
    q(await sb.from('rota_paradas').insert({ rota: vc.rota.codigo, dia: dia, ordem: ordem, cidade: cid, uf: uf, lat: g ? g.lat : null, lng: g ? g.lng : null, criado_por: user.email }));
    toast(cid + ' incluída no dia ' + dia + ' da ' + vc.rota.codigo + ' ✓' + (g ? '' : ' (sem localização no mapa)'));
    loadVisitas();
  } catch (e) { bt.disabled = false; toast(/duplicate|unique/i.test(e.message) ? 'Essa cidade já está na rota.' : e.message, true); }
}
var BUSCA_T = null;
function buscarLoja(t) {
  clearTimeout(BUSCA_T);
  var el = document.getElementById('pc-res'); if (!el) return;
  if (t.trim().length < 3) { el.innerHTML = ''; return; }
  BUSCA_T = setTimeout(function () {
    sb.from('contas').select('id,nome,cidade,uf').ilike('nome', '%' + t.trim().replace(/[%_,()]/g, ' ') + '%').order('nome').limit(8).then(function (r) {
      var rows = q(r) || [];
      el.innerHTML = rows.length ? rows.map(function (c) {
        return '<div class="vrow"><div><b>' + esc(c.nome) + '</b><br><small>' + esc([c.cidade, c.uf].filter(Boolean).join('/')) + '</small></div><button class="chip" data-pconta="' + esc(c.id) + '">Incluir</button></div>';
      }).join('') : '<p class="note">Nenhuma loja com esse nome.</p>';
    }).catch(function (e) { toast(e.message, true); });
  }, 300);
}
async function incluirConta(conta, rota, dia, el) {
  if (el) el.disabled = true;
  try {
    var r = q(await sb.rpc('crm_rota_conta', { p_conta: conta, p_rota: rota, p_dia: dia || null }));
    if (rota && rota !== 'A planejar') {
      var par = q(await sb.from('rota_paradas').select('id,lat,contas(cidade,uf)').eq('rota', rota).eq('conta_id', conta)) || [];
      if (par.length && !par[0].lat && par[0].contas && par[0].contas.cidade) {
        var gc = await geoCidade(par[0].contas.cidade, par[0].contas.uf);
        if (gc) await sb.from('rota_paradas').update({ lat: gc.lat, lng: gc.lng }).eq('id', par[0].id);
      }
    }
    atualizarRotaLocal(conta, r.rota);
    toast(r.msg || 'Feito ✓');
    if (S.tab === 'visitas') loadVisitas();
    return r;
  } catch (e) { if (el) el.disabled = false; toast(e.message, true); }
}
async function alterarParada(id, upd) {
  try {
    var r = q(await sb.from('rota_paradas').update(upd).eq('id', id).select('id'));
    if (!r.length) throw new Error('Sem permissão para alterar a rota.');
    loadVisitas();
  } catch (e) { toast(e.message, true); loadVisitas(); }
}
async function tirarParada(id) {
  var p = (S.vcache.paradas || []).filter(function (x) { return x.id === id; })[0]; if (!p) return;
  var nome = p.conta_id ? (p.contas || {}).nome : p.cidade;
  if (!confirm('Tirar ' + nome + ' da ' + p.rota + '? As lojas dessa cidade saem da rota (as ativas ficam “A planejar” se não estiverem em outra).')) return;
  try { q(await sb.from('rota_paradas').delete().eq('id', id)); toast(nome + ' saiu da ' + p.rota + ' ✓'); loadVisitas(); } catch (e) { toast(e.message, true); }
}

function marcadorViagem(r) { return 'VIAGEM-' + String(r.data_inicio || D.today).replace(/-/g, '') + '-' + (r.rota || 'SEM-ROTA'); }
async function prestacaoContas(id) {
  var r = q(await sb.from('roteiros').select(ROT_SEL).eq('id', id).single());
  var desp = q(await sb.from('despesas_viagem').select('*').eq('roteiro_id', id).order('data'));
  var pode = podeRoteiro();
  var vs = (r.visitas || []).slice().sort(function (a, b) { return (a.ordem || 99) - (b.ordem || 99); });
  var total = desp.reduce(function (s, d) { return s + Number(d.valor); }, 0);
  var reemb = desp.filter(function (d) { return d.forma_pagamento === 'Pago pelo Pedro (reembolso)'; }).reduce(function (s, d) { return s + Number(d.valor); }, 0);
  var pedidos = vs.filter(function (v) { return v.resultado === 'pedido'; });
  var km = r.km_saida != null && r.km_volta != null ? r.km_volta - r.km_saida : null;
  var teto = PRIMEIRO_PEDIDO_BASE / MER_MIN_B2B, cpp = pedidos.length ? total / pedidos.length : null;
  var marcador = r.marcador_tiny || marcadorViagem(r), dis = pode ? '' : ' disabled';
  S.sheet = { type: 'prest', id: id }; S.prest = { r: r, desp: desp, vs: vs, total: total, reemb: reemb, km: km, marcador: marcador };
  var kpi = function (v, t, i) { return '<div class="kpi"><b>' + v + '</b><span>' + t + '</span>' + (i ? '<i>' + i + '</i>' : '') + '</div>'; };
  setTimeout(function () { carregarConvVis(id); }, 0);
  openWide(head('Prestação de contas', r.nome) + '<div class="pb">' +
    '<p class="note" style="margin-top:0">Marcador no Tiny: <b>' + esc(marcador) + '</b> · ' + vs.length + ' paradas · ' + vs.filter(function (v) { return v.situacao === 'realizada'; }).length + ' visitas realizadas · ' + pedidos.length + ' pedido(s) ' + moneyC(pedidos.reduce(function (s, v) { return s + (Number(v.valor_pedido) || 0); }, 0)) + '</p>' +
    '<div class="kpis">' + kpi(moneyC(total), 'Total de despesas') + kpi(km != null ? km.toLocaleString('pt-BR') + ' km' : '—', 'Km rodados') + kpi(moneyC(reemb), 'A reembolsar ao Pedro') +
    kpi(cpp != null ? moneyC(cpp) : '—', 'Custo por pedido', 'teto ' + moneyC(teto)) + '</div>' +
    '<div class="lbl">Lojas novas que compraram (Tiny, até ' + CONV_DIAS + ' dias)</div><div id="convVisRot"><p class="note">Carregando…</p></div>' +
    '<div class="lbl">Viagem</div><div class="fgrid">' +
    '<div><label>Saída</label><input class="fld" type="date" id="pv-ini" value="' + esc(r.data_inicio || '') + '"' + dis + '></div>' +
    '<div><label>Volta</label><input class="fld" type="date" id="pv-fim" value="' + esc(r.data_fim || '') + '"' + dis + '></div>' +
    '<div><label>Odômetro na saída (km)</label><input class="fld" id="pv-kms" inputmode="numeric" value="' + esc(r.km_saida == null ? '' : r.km_saida) + '"' + dis + '></div>' +
    '<div><label>Odômetro na volta (km)</label><input class="fld" id="pv-kmv" inputmode="numeric" value="' + esc(r.km_volta == null ? '' : r.km_volta) + '"' + dis + '></div>' +
    '<div class="full"><label>Situação</label><select class="fld" id="pv-st"' + dis + '>' + optList(['planejado', 'em andamento', 'concluído', 'cancelado'], r.status) + '</select></div></div>' +
    (pode ? '<button class="btn dark" style="width:100%;margin-top:8px" data-act="viagemSave">Salvar dados da viagem</button>' : '') +
    '<div class="lbl">Despesas</div>' + (desp.length ? '<div class="tw"><table class="pt left"><thead><tr><th>Data</th><th>Categoria</th><th>Valor</th><th>Pagamento</th><th>Comprovante</th>' + (pode ? '<th></th>' : '') + '</tr></thead><tbody>' +
      desp.map(function (d) { return '<tr><td>' + dataBR(d.data) + '</td><td>' + esc(d.categoria) + '<br><small class="t-muted">' + esc(d.conta_tiny || '') + (d.fornecedor ? ' · ' + esc(d.fornecedor) : '') + (d.nota_cnpj_indiao ? ' · nota no CNPJ da Indião' : '') + '</small></td><td>' + moneyC(d.valor) + '</td><td>' + esc(d.forma_pagamento) + '</td>' +
        '<td>' + (d.comprovante_path ? '<a href="#" data-comp="' + esc(d.comprovante_path) + '">ver</a>' : '<span class="tag red">falta</span>') + '</td>' + (pode ? '<td><button class="chip" data-apagadesp="' + esc(d.id) + '">apagar</button></td>' : '') + '</tr>'; }).join('') +
      '</tbody></table></div>' : '<p class="note">Nenhuma despesa lançada.</p>') +
    (pode ? '<div class="lbl">+ Lançar despesa</div><div class="qbox"><div class="fgrid">' +
      '<div><label>Data</label><input class="fld" type="date" id="dp-data" value="' + D.today + '"></div>' +
      '<div><label>Categoria</label><select class="fld" id="dp-cat">' + optList(CATEGORIAS_DESP, 'Combustível') + '</select></div>' +
      '<div><label>Valor (R$)</label><input class="fld" id="dp-valor" inputmode="decimal" placeholder="0,00"></div>' +
      '<div><label>Pagamento</label><select class="fld" id="dp-forma">' + optList(FORMAS_PAG, 'Cartão da empresa') + '</select></div>' +
      '<div><label>Fornecedor</label><input class="fld" id="dp-forn"></div><div><label>CNPJ do fornecedor</label><input class="fld" id="dp-cnpj" inputmode="numeric"></div>' +
      '<div class="full"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="dp-nota" style="width:20px;height:20px"> Nota/cupom no CNPJ da Indião (61.168.071/0001-92)</label></div>' +
      '<div class="full"><label>Foto do comprovante</label><input class="fld" type="file" id="dp-foto" accept="image/*,application/pdf" capture="environment"></div>' +
      '<div class="full"><label>Observações</label><input class="fld" id="dp-obs"></div></div>' +
      '<button class="btn primary" style="width:100%;margin-top:8px" data-act="despSave" id="btnDesp">Lançar despesa</button></div>' : '') +
    '<div class="links" style="margin-top:14px"><button data-act="prestCSV">⬇️ Exportar prestação de contas (CSV)</button></div></div>');
}
function numBR(v) {
  var t = String(v == null ? '' : v).replace(/R\$|\s/g, '');
  if (!t) return null;
  if (/,/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  var n = Number(t); return isNaN(n) ? null : n;
}
function intBR(v) { var n = numBR(v); return n == null ? null : Math.round(n); }
function numTxt(v) { return v == null || v === '' ? '' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 }); }
async function salvarViagem() {
  var p = S.prest, g = function (id) { return document.getElementById(id).value; };
  var upd = { data_inicio: g('pv-ini') || null, data_fim: g('pv-fim') || null, km_saida: intBR(g('pv-kms')), km_volta: intBR(g('pv-kmv')), status: g('pv-st') };
  if (upd.km_saida != null && upd.km_volta != null && upd.km_volta < upd.km_saida) { toast('O odômetro da volta está menor que o da saída.', true); return; }
  upd.marcador_tiny = marcadorViagem(Object.assign({}, p.r, upd));
  try { var r = q(await sb.from('roteiros').update(upd).eq('id', p.r.id).select('id')); if (!r.length) throw new Error('Sem permissão para alterar este roteiro.'); toast('Viagem salva ✓'); prestacaoContas(p.r.id); }
  catch (e) { toast(e.message, true); }
}
async function salvarDespesa() {
  var p = S.prest, g = function (id) { return document.getElementById(id); }, btn = g('btnDesp');
  var valor = numBR(g('dp-valor').value);
  if (!valor || valor <= 0) { toast('Informe o valor da despesa.', true); return; }
  if (btn.disabled) return; busy(btn, true);
  try {
    var caminho = null, arq = g('dp-foto').files[0];
    if (arq) {
      var ext = (arq.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
      caminho = p.r.id + '/' + Date.now() + '-' + g('dp-cat').value.slice(0, 4).toLowerCase() + '.' + ext;
      var up = await sb.storage.from('comprovantes').upload(caminho, arq, { contentType: arq.type || undefined });
      if (up.error) throw new Error('Falha ao enviar a foto: ' + up.error.message);
    }
    var user = (await sb.auth.getUser()).data.user;
    q(await sb.from('despesas_viagem').insert({ roteiro_id: p.r.id, data: g('dp-data').value, categoria: g('dp-cat').value, valor: valor, forma_pagamento: g('dp-forma').value,
      fornecedor: g('dp-forn').value || null, cnpj_fornecedor: g('dp-cnpj').value || null, nota_cnpj_indiao: g('dp-nota').checked, comprovante_path: caminho, observacoes: g('dp-obs').value || null, criado_por: user.email }));
    toast('Despesa lançada ✓'); prestacaoContas(p.r.id); // o total da viagem (custo_real) é recalculado pelo banco
  } catch (e) { busy(btn, false, 'Lançar despesa'); toast(e.message, true); }
}
function prestCSV() {
  var p = S.prest, r = p.r;
  var cab = [['Marcador Tiny', p.marcador], ['Roteiro', r.nome], ['Rota', r.rota || ''], ['Saída', dataBR(r.data_inicio)], ['Volta', dataBR(r.data_fim)],
    ['Odômetro saída', r.km_saida == null ? '' : r.km_saida], ['Odômetro volta', r.km_volta == null ? '' : r.km_volta], ['Km rodados', p.km == null ? '' : p.km],
    ['Lojistas visitados', p.vs.filter(function (v) { return v.situacao === 'realizada'; }).map(function (v) { return (v.contas || {}).nome; }).join(' | ')],
    ['Total de despesas', p.total.toFixed(2).replace('.', ',')], ['A reembolsar ao Pedro', p.reemb.toFixed(2).replace('.', ',')]]
    .map(function (x) { return celulaCSV(x[0]) + ';' + celulaCSV(x[1]); }).join('\n');
  baixarCSV(p.marcador + '.csv', p.desp.map(function (d) {
    return { data: dataBR(d.data), categoria: d.categoria, conta_tiny: d.conta_tiny, valor: String(d.valor).replace('.', ','), fornecedor: d.fornecedor || '', cnpj_fornecedor: d.cnpj_fornecedor || '',
      forma_pagamento: d.forma_pagamento, nota_cnpj_indiao: d.nota_cnpj_indiao ? 'sim' : 'não', comprovante: d.comprovante_path ? 'sim' : 'FALTA', observacoes: d.observacoes || '' };
  }), cab);
}

/* ---------- acessos ao CRM (gestor) ---------- */
/* ---------- v5.36 · aba Configurações (gestor): equipe e acessos, metas, pedidos e preços, integrações, exportações ---------- */
var ICON_CFG = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
var PAPEIS = [['gestor', 'Gestor'], ['vendas', 'Vendas'], ['representante', 'Representante'], ['sdr', 'Pré-vendas (SDR)'], ['shows', 'Só PDV (shows)']];
var PAPEL_TXT = { gestor: 'vê e edita tudo, inclusive esta tela', vendas: 'leads, clientes e pedidos dele; supervisor vê os de todos', representante: 'pedidos e clientes da carteira dele', sdr: 'prospecção e leads dele', shows: 'só o PDV Shows (sem acesso ao CRM)' };
var EQUIPE = null;
function erroPerfil(m) {
  if (/perfis_papel_check/.test(m || '')) return 'O papel Representante ainda não foi liberado no banco (aguarda o aprovo do Yuri). Use Vendas por enquanto.';
  if (/duplicate key|perfis_pkey/.test(m || '')) return 'Esse e-mail já tem acesso.';
  return m;
}
function irParaPedidos(onde) { irPedidos(onde); S.tab = 'pedidos'; closeSheet(); render(); window.scrollTo(0, 0); }
function viewConfig() {
  var sec = function (id, ic, tit, sub, corpo, acao) {
    return '<section class="cfg" id="' + id + '"><div class="cfg-hd"><span class="cfg-ic">' + ic + '</span><div class="cfg-tt"><h2>' + tit + '</h2><small>' + sub + '</small></div>' + (acao || '') + '</div>' + corpo + '</section>';
  };
  var at = function (act, tit, sub) { return '<button class="cfg-at" data-act="' + act + '"><span><b>' + tit + '</b><small>' + sub + '</small></span><span class="ch">›</span></button>'; };
  return '<h1>Configurações</h1><div class="date">Só o gestor vê esta aba</div>' +
    '<div class="cfg-idx">' + [['cfg-equipe', 'Equipe'], ['cfg-metas', 'Metas'], ['cfg-msgs', 'Mensagens'], ['cfg-pedidos', 'Pedidos e preços'], ['cfg-integ', 'Integrações'], ['cfg-dados', 'Exportar']].map(function (x) { return '<button type="button" data-ancora="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' +
    sec('cfg-equipe', ICON.users, 'Equipe e acessos', 'Quem entra no CRM, com qual e-mail e papel',
      '<div id="cfgEquipe" class="cfg-list">' + (EQUIPE ? equipeHtml() : '<p class="note">Carregando…</p>') + '</div>' +
      '<p class="note">' + PAPEIS.map(function (p) { return '<b>' + p[1] + '</b>: ' + PAPEL_TXT[p[0]]; }).join(' · ') + '.</p>',
      '<button class="btn primary cfg-add" data-act="userNovo">+ Liberar acesso</button>') +
    '<div id="cfg-metas" class="cfg-metas">' + metasEditor() + '</div>' +
    sec('cfg-msgs', ICON.chat, 'Mensagens dos toques', 'Textos que abrem no WhatsApp dos cards e no playbook',
      '<p class="note" style="margin-top:0">Use <b>[seu nome]</b>, <b>[nome da loja]</b> e <b>[cidade]</b>: o app troca pelos dados de quem envia e da loja. Toque numa mensagem para editar.</p>' +
      '<div class="cfg-rots">' + ROT_PADRAO.map(rotEditorHtml).join('') + '</div>') +
    sec('cfg-pedidos', ICON_PED, 'Pedidos e preços', 'App de pedido (força de vendas)',
      '<div class="cfg-ats">' + at('cfgLiberar', 'Pedidos aguardando liberação', 'Desconto, prazo ou título fora da política') +
      at('cfgPrecos', 'Preços de atacado', 'Lista "TABELA ATACADO - FOB" do Tiny, ao vivo') +
      at('cfgTabela', 'Tabela de preços em PDF', 'Para mandar ao lojista') + '</div>' +
      '<p class="note">Prazo livre e supervisor de cada vendedor ficam em Equipe e acessos (Editar). Condições de uma loja: Pedidos › loja › "Condições desta loja".</p>') +
    sec('cfg-integ', ICON_CFG, 'Integrações', 'Olist Tiny e rotinas automáticas',
      '<div id="integ" class="integ"></div><p class="note">Notas fiscais: todo dia às 06:30. Estoque: a cada 15 min (seg–sáb, 8h–19h). Preços de atacado e pedidos do app: de hora em hora. Títulos em aberto: a cada 2 h.</p>') +
    sec('cfg-dados', ICON.chart, 'Exportar dados', 'Planilha (CSV) para abrir no Excel',
      '<div class="cfg-ats three">' + at('expL', 'Leads', 'Todos os leads') + at('expX', 'Prospecção', 'Lojas em prospecção') + at('expPV', 'Pós-venda', 'Clientes') + '</div>');
}
function rotEditorHtml(r) {
  var d = ROT_DB[r[0]], ed = !!(d && d.texto);
  var quando = ed && d.atualizado_em ? 'editada em ' + new Date(d.atualizado_em).toLocaleDateString('pt-BR') + (d.atualizado_por ? ' por ' + String(d.atualizado_por).split('@')[0] : '') : 'texto padrão';
  return '<details class="cfg-rot" data-rotbox="' + r[0] + '"><summary><span><b>' + esc(r[1]) + '</b><small>' + esc(r[2]) + '</small></span>' + (ed ? '<span class="tag">Editada</span>' : '') + '</summary>' +
    '<textarea class="fld" rows="7" maxlength="2000" data-rot="' + r[0] + '">' + esc(rotTexto(r[0])) + '</textarea>' +
    '<div class="cfg-rot-pv"><small>Exemplo no card:</small><div class="script" data-rotpv="' + r[0] + '">' + esc(preencher(rotTexto(r[0]), { resp: D.me, loja: 'Selaria Exemplo', cidade: 'Mogi Mirim' })) + '</div></div>' +
    '<div class="cfg-rot-ft"><small>' + esc(quando) + '</small>' + (ed ? '<button class="btn" data-act="msgPadrao" data-k="' + r[0] + '">Voltar ao padrão</button>' : '') +
    '<button class="btn primary" data-act="msgSave" data-k="' + r[0] + '">Salvar</button></div></details>';
}
async function salvarMsg(k, padrao) {
  var ta = document.querySelector('[data-rot="' + k + '"]'), box = document.querySelector('[data-rotbox="' + k + '"]');
  try {
    if (padrao) {
      if (!confirm('Voltar esta mensagem para o texto padrão do app?')) return;
      q(await sb.from('crm_roteiros').delete().eq('chave', k).select('chave'));
      delete ROT_DB[k];
    } else {
      var t = String(ta.value || '').replace(/\r/g, '').trim();
      if (!t) { toast('A mensagem não pode ficar vazia. Use "Voltar ao padrão".', true); return; }
      if (t.length > 1500 && !confirm('Mensagem longa (' + t.length + ' caracteres). O WhatsApp pode cortar. Salvar assim mesmo?')) return;
      var r = q(await sb.from('crm_roteiros').upsert({ chave: k, texto: t, atualizado_em: new Date().toISOString() }).select('chave,texto,atualizado_em,atualizado_por'));
      ROT_DB[k] = r && r[0] ? r[0] : { chave: k, texto: t, atualizado_em: new Date().toISOString() };
    }
    try { localStorage.setItem(LS_ROT, JSON.stringify(ROT_DB)); } catch (e) { /* sem espaço */ }
    toast(padrao ? 'Mensagem de volta ao padrão ✓' : 'Mensagem salva ✓ A equipe recebe ao abrir ou atualizar o CRM.');
    var r0 = ROT_PADRAO.filter(function (z) { return z[0] === k; })[0];
    if (box && r0) { var tmp = document.createElement('div'); tmp.innerHTML = rotEditorHtml(r0); var nb = tmp.firstChild; nb.open = true; box.replaceWith(nb); }
  } catch (e) { toast(e.message, true); }
}
document.addEventListener('input', function (e) {
  var k = e.target.dataset && e.target.dataset.rot; if (!k) return;
  var pv = document.querySelector('[data-rotpv="' + k + '"]'); if (pv) pv.textContent = preencher(e.target.value, { resp: D.me, loja: 'Selaria Exemplo', cidade: 'Mogi Mirim' });
});
function equipeHtml() {
  if (!EQUIPE.length) return '<p class="note">Ninguém com acesso ainda.</p>';
  var ord = { gestor: 0, vendas: 1, representante: 2, sdr: 3, shows: 4 };
  return EQUIPE.slice().sort(function (a, b) { return (b.ativo - a.ativo) || (ord[a.papel] - ord[b.papel]) || String(a.nome).localeCompare(String(b.nome)); }).map(function (p) {
    var vend = ['vendas', 'representante'].indexOf(p.papel) >= 0;
    var tags = (p.supervisor && vend ? '<span class="tag">Supervisor</span>' : '') + (!p.ativo ? '<span class="tag off">Sem acesso</span>' : '');
    return '<div class="cfg-p' + (p.ativo ? '' : ' inativo') + '"><div class="cfg-pt"><b>' + esc(p.nome) + '</b>' + tags + '<small>' + esc(p.email) + '</small>' +
      (p.nome_tiny ? '<small>Tiny: ' + esc(p.nome_tiny) + '</small>' : vend ? '<small class="cfg-av">Sem nome no Tiny: as vendas dele não aparecem</small>' : '') +
      (vend ? '<small>Prazo livre: ' + (p.prazo_livre_max_dias ? 'até ' + p.prazo_livre_max_dias + ' dias' : 'não (vai para liberação)') + '</small>' : '') + '</div>' +
      '<div class="cfg-pc"><select class="fld" data-papel="' + esc(p.email) + '" aria-label="Papel de ' + esc(p.nome) + '">' + PAPEIS.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === p.papel ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>' +
      '<button class="btn" data-act="userEdit" data-email="' + esc(p.email) + '">Editar</button></div></div>';
  }).join('');
}
function carregarEquipe() {
  if (!D.admin) return Promise.resolve();
  return sb.from('perfis').select('*').order('nome').then(function (r) {
    if (r.error) { toast(r.error.message, true); return; }
    EQUIPE = r.data || [];
    var el = document.getElementById('cfgEquipe'); if (el) el.innerHTML = equipeHtml();
  });
}
function abrirUsuario(email) {
  var p = email ? (EQUIPE || []).filter(function (x) { return x.email === email; })[0] : null;
  if (email && !p) return;
  S.sheet = { type: 'usuario' }; F = { id: 'usuario', email: email };
  var vend = p && ['vendas', 'representante'].indexOf(p.papel) >= 0;
  var h = head(p ? 'Editar acesso' : 'Liberar acesso', p ? p.nome : 'A pessoa entra em crm.indiaostore.com.br com o e-mail e um código') + '<div class="pb">';
  if (p) {
    h += '<div class="f"><label>Nome no CRM</label><input class="fld" value="' + esc(p.nome) + '" disabled><div class="note">O nome liga a pessoa às lojas, leads e vendas. Para trocar, peça ao Comercial.</div></div>' +
      '<div class="f" style="margin-top:12px"><label>E-mail de acesso</label><input class="fld" id="ue-email" type="email" inputmode="email" autocomplete="off" value="' + esc(p.email) + '"><div class="note">A pessoa passa a entrar com o e-mail novo (o código chega nele).</div></div>' +
      '<div class="f" style="margin-top:12px"><label>Nome no Olist Tiny (vendedor)</label><input class="fld" id="ue-tiny" value="' + esc(p.nome_tiny || '') + '" placeholder="igual ao cadastro de vendedor no Tiny"></div>' +
      (vend ? '<div class="f" style="margin-top:12px"><label>Prazo livre (dias da última parcela sem liberação)</label><input class="fld" id="ue-prazo" type="number" min="1" max="365" inputmode="numeric" placeholder="vazio = todo prazo fora da lista vai para liberação" value="' + (p.prazo_livre_max_dias || '') + '"></div>' +
        '<label class="cfg-chk"><input type="checkbox" id="ue-sup"' + (p.supervisor ? ' checked' : '') + '> <span><b>Supervisor</b><small>Vê as vendas e a carteira de todos e tira pedido em nome dos representantes</small></span></label>' : '') +
      '<label class="cfg-chk"><input type="checkbox" id="ue-ativo"' + (p.ativo ? ' checked' : '') + '> <span><b>Acesso ativo</b><small>Desmarque para bloquear a entrada sem apagar o histórico</small></span></label>';
  } else {
    h += '<div class="f"><label>Nome no CRM (ex.: Lucas)</label><input class="fld" id="us-nome" autocomplete="off"><div class="note">Igual ao usado nas lojas e leads (Pedro, Lucas, Ian, Yuri).</div></div>' +
      '<div class="f" style="margin-top:12px"><label>E-mail</label><input class="fld" id="us-email" type="email" inputmode="email" autocomplete="off"></div>' +
      '<div class="f" style="margin-top:12px"><label>Papel</label><select class="fld" id="us-papel">' + PAPEIS.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === 'sdr' ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></div>' +
      '<div class="f" style="margin-top:12px"><label>Nome no Olist Tiny (vendedor e representante)</label><input class="fld" id="us-tiny" placeholder="igual ao cadastro de vendedor no Tiny"></div>';
  }
  h += '</div><div class="pf"><button class="btn" data-act="close">Cancelar</button><button class="btn primary" data-act="' + (p ? 'userUpd' : 'userSave') + '">' + (p ? 'Salvar' : 'Liberar acesso') + '</button></div>';
  paint(h);
  document.getElementById('panel').classList.add('compact');
}
async function salvarEdicaoUsuario() {
  var p = (EQUIPE || []).filter(function (x) { return x.email === F.email; })[0]; if (!p) return;
  var g = function (id) { var el = document.getElementById(id); return el ? el.value.trim() : null; };
  var ck = function (id) { var el = document.getElementById(id); return el ? el.checked : null; };
  var upd = {}, email = (g('ue-email') || '').toLowerCase(), tiny = g('ue-tiny'), prazo = g('ue-prazo'), sup = ck('ue-sup'), ativo = ck('ue-ativo');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast('Confira o e-mail.', true); return; }
  if (email !== p.email) upd.email = email;
  if ((tiny || null) !== (p.nome_tiny || null)) upd.nome_tiny = tiny || null;
  if (prazo !== null) { var n = parseInt(prazo, 10); n = n >= 1 && n <= 365 ? n : null; if (n !== (p.prazo_livre_max_dias || null)) upd.prazo_livre_max_dias = n; }
  if (sup !== null && sup !== !!p.supervisor) upd.supervisor = sup;
  if (ativo !== null && ativo !== !!p.ativo) upd.ativo = ativo;
  if (!Object.keys(upd).length) { closeSheet(); return; }
  var eu = ((await sb.auth.getUser()).data.user || {}).email || '';
  if (upd.email && p.email.toLowerCase() === eu.toLowerCase() && !confirm('Este é o seu próprio acesso. Depois de salvar, você entra com o e-mail novo. Continuar?')) return;
  try {
    var r = q(await sb.from('perfis').update(upd).eq('email', p.email).select('email'));
    if (!r || !r.length) throw new Error('Sem permissão para alterar este acesso.');
    toast('Acesso de ' + p.nome + ' atualizado ✓'); closeSheet(); carregarEquipe();
  } catch (e) { toast(erroPerfil(e.message), true); }
}
async function salvarUsuario() {
  var g = function (id) { return document.getElementById(id).value.trim(); };
  var d = { nome: g('us-nome'), email: g('us-email').toLowerCase(), papel: g('us-papel'), nome_tiny: g('us-tiny') || null };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) { toast('Confira o e-mail.', true); return; }
  if (!d.nome || !d.email) { toast('Informe o nome e o e-mail.', true); return; }
  var igual = (D.sellers || []).filter(function (s) { return mesmoNome(s, d.nome); })[0];
  if (igual) d.nome = igual;
  else if (!confirm('O nome "' + d.nome + '" ainda não aparece em nenhuma loja ou lead do CRM. Confirma essa grafia?')) return;
  try { q(await sb.from('perfis').insert(d)); toast('Acesso liberado para ' + d.nome + ' ✓'); closeSheet(); carregarEquipe(); } catch (e) { toast(erroPerfil(e.message), true); }
}
async function exportar(qual) {
  try {
    if (qual === 'expL') baixarCSV('leads.csv', q(await sb.from('v_leads').select('*')));
    if (qual === 'expX') baixarCSV('prospeccao.csv', q(await sb.from('v_prospeccoes').select('*')));
    if (qual === 'expPV') baixarCSV('pos-venda.csv', q(await sb.from('pos_venda').select('*')));
  } catch (e) { toast(e.message, true); }
}


/* =====================================================================
 * v4 (27/11/2026) · fila "Começar", registro em 1 toque, reorganizar atrasados,
 * busca única, Placar e Mais. Usa só as funções do banco que já existiam.
 * ===================================================================== */
ICON.menu = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
ICON.search = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';

/* ---------- modo fila ("Começar"): abre uma loja depois da outra ---------- */
function getItem(k, id) { return k === 'lead' ? getLead(id) : k === 'x' ? getX(id) : getPV(id); }
function comecar() {
  var f = filaHoje(); if (!f.fila.length) return;
  S.foco = { lista: f.fila.map(function (i) { return [i.k, i.id]; }), i: 0 };
  abrirFoco();
}
function abrirFoco() {
  var fo = S.foco; if (!fo) return;
  while (fo.i < fo.lista.length) {
    var k = fo.lista[fo.i][0], id = fo.lista[fo.i][1];
    if (getItem(k, id)) { closeSheet(); if (k === 'lead') openLead(id); else if (k === 'x') openX(id); else openPV(id); return; }
    fo.i++;
  }
  S.foco = null; closeSheet(); render(); toast('🎉 Fila de hoje concluída!');
}
function focoBar() {
  if (!S.foco || !S.sheet || ['lead', 'x', 'pv'].indexOf(S.sheet.type) < 0) return '';
  return '<div class="focobar"><span>Fila de hoje · <b>' + (S.foco.i + 1) + ' de ' + S.foco.lista.length + '</b></span><button data-act="pular">Pular ›</button><button data-act="sairFoco">Sair da fila</button></div>';
}
// depois de salvar: na fila, abre a próxima loja; fora dela, fecha e redesenha
function fimSalvar(msg) {
  if (S.foco) {
    S.foco.i++; render();
    if (S.foco.i >= S.foco.lista.length) { S.foco = null; closeSheet(); render(); toast((msg ? msg + ' ' : '') + '🎉 Fila de hoje concluída!'); return; }
    abrirFoco(); if (msg) toast(msg); return;
  }
  closeSheet(); render(); if (msg) toast(msg);
}

/* ---------- registro em 1 toque depois do WhatsApp, Instagram ou ligação ---------- */
var PEND = null;
function marcarPend(k, id) {
  PEND = { k: k, id: id, hid: false };
  clearTimeout(marcarPend.t);
  // no celular a página fica escondida enquanto o WhatsApp está aberto; se não esconder (ex.: ligação no computador), pergunta em 3 s
  marcarPend.t = setTimeout(function () { if (PEND && !PEND.hid && document.visibilityState === 'visible') abrirRapido(); }, 3000);
}
document.addEventListener('visibilitychange', function () {
  if (!PEND) return;
  if (document.visibilityState === 'hidden') PEND.hid = true;
  else if (PEND.hid) setTimeout(abrirRapido, 300);
});
var RQ = {
  lead: [['falei', '💬 Respondeu', 'a conversa andou'], ['semresp', '📵 Sem resposta', 'tenta de novo em 2 dias úteis'], ['ret', '📅 Pediu retorno', 'escolha o dia'], ['fechou', '🎉 Fechou pedido', 'vai para Clientes']],
  x: [['sem', '📵 Sem resposta', 'segue a cadência'], ['resp', '💬 Respondeu', 'qualifique em seguida'], ['ret', '📅 Pediu retorno', 'escolha o dia'], ['semint', '✖ Sem interesse', 'sai da fila']],
  pv: [['falei', '💬 Falei com o cliente', 'próximo em 30 dias'], ['semresp', '📵 Sem resposta', 'tenta em 2 dias'], ['repor', '📦 Vai repor', 'retorno em 7 dias'], ['problema', '⚠️ Tem um problema', 'retorno em 2 dias']]
};
function abrirRapido() {
  var p = PEND; PEND = null; clearTimeout(marcarPend.t);
  if (!p || S.sheet) return;
  if (p.k === 'lead') {
    var l = getLead(p.id); if (!l) return;
    S.sheet = { type: 'lead', id: p.id };
    F = { id: p.id, status: l.status, acao: l.acao, dataAcao: l.dataAcao, temp: l.temp, motivo: l.motivo, pedido: '', nota: '', contato: false, quick: null, resp: l.resp, dados: {}, hist: null, conta: l.conta, vis: null, modo: 'rapido', rq: '' };
  } else if (p.k === 'x') {
    var x = getX(p.id); if (!x) return;
    S.sheet = { type: 'x', id: p.id };
    F = { id: p.id, etapa: '', res: '', nota: '', q: {}, ret: x.proxPasso === 'Retorno solicitado' ? x.prox : '', xresp: x.resp || '', conta: x.conta, vis: null, modo: 'rapido', rq: '' };
  } else {
    var v = getPV(p.id); if (!v) return;
    S.sheet = { type: 'pv', id: p.id };
    F = { id: p.id, status: v.status, proxFU: v.proxFU, tipoFU: v.tipoFU, satisf: v.satisf, nota: '', contato: false, quick: null, conta: v.conta, vis: null, modo: 'rapido', rq: '' };
  }
  renderRapido();
}
function applyPQuick(k) {
  var q = PQUICK.filter(function (x) { return x.k === k; })[0], p = getPV(F.id);
  if (F.quick === q.k) { F.quick = null; F.contato = false; F.proxFU = p.proxFU; F.tipoFU = p.tipoFU; F.status = p.status; return; }
  F.quick = q.k; F.contato = q.contato; F.proxFU = addDays(D.today, q.d);
  if (q.tipo) F.tipoFU = q.tipo; else if (q.contato && (!F.tipoFU || F.tipoFU === D.fuTipos[0])) F.tipoFU = D.fuTipos[1] || F.tipoFU;
  if (q.contato && F.status === 'Onboarding') F.status = 'Ativo';
  if (q.k === 'problema') F.status = 'Em risco';
  if (q.nota && !F.nota) F.nota = q.nota;
}
function applyRq(k) {
  F.rq = k;
  if (S.sheet.type === 'lead') {
    var l = getLead(F.id), aberto = l.status === 'Novo' ? 'Em contato' : l.status;
    F.quick = k; F.contato = true; F.dtOpen = null;
    if (k === 'fechou') { F.status = GANHO; F.acao = ''; F.dataAcao = ''; return; }
    F.status = aberto;
    if (k === 'falei') { F.acao = l.status === 'Novo' ? 'Retomar conversa' : (l.acao || ACAO_ETAPA[aberto] || 'Retomar conversa'); F.dataAcao = addUteis(D.today, 2); }
    if (k === 'semresp') { F.acao = 'Tentar contato de novo'; F.dataAcao = addUteis(D.today, 2); if (!F.nota) F.nota = 'Sem resposta.'; }
    if (k === 'ret') { F.acao = 'Retorno combinado'; F.dataAcao = ''; F.dtOpen = 'dataAcao'; }
  } else if (S.sheet.type === 'x') {
    var x = getX(F.id);
    F.etapa = etapaSugerida(x) || ''; F.res = k === 'resp' ? 'resp' : k === 'semint' ? 'semint' : '';
    if (k === 'ret') { F.ret = ''; F.dtOpen = 'ret'; } else { F.ret = x.proxPasso === 'Retorno solicitado' ? x.prox : ''; F.dtOpen = null; }
  } else {
    F.quick = null; applyPQuick(k);
  }
}
function proxTexto() {
  if (S.sheet.type === 'lead') {
    if (F.status === GANHO) return 'O cliente vai para o pós-venda com o primeiro follow-up agendado.';
    return F.dataAcao ? 'Próximo passo: <b>' + esc(F.acao) + ' · ' + rel(F.dataAcao) + ' (' + br(F.dataAcao) + ')</b>' : 'Escolha o dia do próximo passo:';
  }
  if (S.sheet.type === 'x') {
    if (F.rq === 'ret') return F.ret ? 'Retorno combinado: <b>' + rel(F.ret) + ' (' + br(F.ret) + ')</b>' : 'Escolha o dia que a loja pediu:';
    if (F.rq === 'semint') return 'A loja sai da cadência e da fila.';
    if (F.rq === 'resp') return 'A loja vira "Respondeu". Abra a ficha para qualificar (decisor e CNPJ) e passar ao ' + esc((D.prosp && D.prosp.closer) || 'Pedro') + '.';
    var e = ((D.prosp.etapas.filter(function (z) { return z.e === F.etapa; })[0]) || {});
    return F.etapa ? 'Toque <b>' + esc(F.etapa) + '</b> registrado. Próximo: <b>' + esc(e.prox || '—') + ' ' + rel(dataToque(D.today, e.dias || 0)) + '</b>' : '';
  }
  return F.proxFU ? 'Próximo follow-up: <b>' + esc(F.tipoFU || '') + ' · ' + rel(F.proxFU) + ' (' + br(F.proxFU) + ')</b>' : 'Escolha a data do próximo follow-up:';
}
function renderRapido() {
  var t = S.sheet.type, o = getItem(t, F.id); if (!o) { closeSheet(); return; }
  var nome = t === 'lead' ? (o.loja || o.nome) : t === 'x' ? o.loja : o.cliente;
  var h = head('Como foi?', nome) + '<div class="pb rq">' +
    '<div class="big">' + RQ[t].map(function (r) { return '<button class="' + (F.rq === r[0] ? 'on' : '') + '" data-rq="' + r[0] + '">' + r[1] + '<small>' + r[2] + '</small></button>'; }).join('') + '</div>';
  if (F.rq) {
    h += '<div class="nx">' + proxTexto() + '</div>';
    if (t === 'lead' && F.status !== GANHO) h += dateChips(F.dataAcao, [['Amanhã', 1], ['+3 dias', 3], ['+7 dias', 7], ['+15 dias', 15]], 'dataAcao', true);
    if (t === 'lead' && F.status === GANHO) h += '<input class="fld" id="f-pedido" inputmode="decimal" placeholder="Valor do 1º pedido (opcional)" value="' + esc(F.pedido) + '">';
    if (t === 'x' && F.rq === 'ret') h += dateChips(F.ret, [['Amanhã', 1], ['+3 dias', 3], ['+7 dias', 7], ['+15 dias', 15], ['+30 dias', 30]], 'ret', true);
    if (t === 'pv') h += dateChips(F.proxFU, [['Amanhã', 1], ['+7 dias', 7], ['+15 dias', 15], ['+30 dias', 30], ['+60 dias', 60]], 'proxFU', true);
  }
  h += '<textarea class="fld" id="f-nota" style="margin-top:10px" rows="2" placeholder="Anotação (opcional)">' + esc(F.nota) + '</textarea>' +
    '<button class="lnk" data-act="fichaCompleta">Abrir a ficha completa (etapa, perdido, temperatura, dados)</button></div>' +
    '<div class="pf"><button class="btn primary" data-act="saveRapido" id="btnSave">' + (S.foco ? 'Salvar e ir para a próxima ›' : 'Salvar') + '</button></div>';
  paint(h);
  document.getElementById('panel').classList.add('compact');
}
function saveRapido() {
  if (!F.rq) { toast('Toque em como foi o contato.', true); return; }
  var t = S.sheet.type;
  if (t === 'x') {
    readX();
    if (F.rq === 'ret' && !F.ret) { toast('Escolha o dia do retorno.', true); return; }
    saveX(false);
  } else if (t === 'lead') saveLead(); else savePV();
}
function fichaCompleta() {
  var t = S.sheet.type;
  if (t === 'lead') readLeadInputs(); else if (t === 'x') readX(); else readPV();
  F.modo = null; S.sheet.rendered = null; document.getElementById('panel').classList.remove('compact');
  if (t === 'lead') renderLead(); else if (t === 'x') renderX(); else renderPV();
}

/* ---------- reorganizar atrasados (leads e clientes fora da fila) ---------- */
function planoReorg() {
  var f = filaHoje(), N = S.reorgN;
  var its = f.atrasFora.slice().sort(function (a, b) {
    var pa = a.k === 'lead' ? (a.o.status === 'Negociação' ? 0 : 1) : 2, pb2 = b.k === 'lead' ? (b.o.status === 'Negociação' ? 0 : 1) : 2;
    var va = a.k === 'lead' ? Number(a.o.potencial) || 0 : Number(a.o.total) || 0, vb = b.k === 'lead' ? Number(b.o.potencial) || 0 : Number(b.o.total) || 0;
    return pa - pb2 || vb - va;
  });
  var d = D.today, n = 0;
  return its.map(function (it) { if (n % N === 0) d = addUteis(d, 1); n++; return { it: it, data: d }; });
}
function openReorg() {
  S.sheet = { type: 'reorg' }; F = { id: 'reorg' };
  var pl = planoReorg();
  var h = head('Reorganizar atrasados', pl.length + ' fora da fila de hoje') + '<div class="pb">' +
    '<p>Os atrasados que não cabem na fila de hoje são espalhados pelos próximos dias úteis, começando por negociação e pelos de maior valor. Nada é apagado: só muda a data do próximo passo.</p>' +
    '<div class="lbl">Quantos por dia?</div><div class="chips">' + [3, 4, 6, 8].map(function (n) { return '<button class="chip' + (S.reorgN === n ? ' on' : '') + '" data-reorgn="' + n + '">' + n + ' por dia</button>'; }).join('') + '</div>' +
    (pl.length ? '<div class="note" style="margin-top:10px">De ' + br(pl[0].data) + ' a ' + br(pl[pl.length - 1].data) + '.</div>' +
      '<ul class="rlist">' + pl.slice(0, 40).map(function (r) { var o = r.it.o; return '<li><b>' + esc(r.it.k === 'lead' ? (o.loja || o.nome) : o.cliente) + '</b><span>' + esc(r.it.k === 'lead' ? o.status : 'Cliente') + ' · vai para ' + br(r.data) + '</span></li>'; }).join('') + (pl.length > 40 ? '<li><span>+ ' + (pl.length - 40) + '</span></li>' : '') + '</ul>' : '<p class="note">Nada para reorganizar.</p>') +
    '</div><div class="pf"><button class="btn" data-act="close">Cancelar</button><button class="btn primary" data-act="reorgGo" id="btnSave"' + (pl.length ? '' : ' disabled') + '>Reorganizar ' + pl.length + '</button></div>';
  openSheet(h);
}
async function reorgGo() {
  var pl = planoReorg(), btn = document.getElementById('btnSave'), ok = 0;
  btn.disabled = true;
  for (var i = 0; i < pl.length; i++) {
    var r = pl[i];
    btn.textContent = 'Reorganizando ' + (i + 1) + ' de ' + pl.length + '…';
    try {
      if (r.it.k === 'lead') { var res = await call('crmUpdateLead', r.it.id, { dataAcao: r.data }); replaceLead(res.lead); }
      else upsertPV(await call('crmUpdatePV', r.it.id, { proxFU: r.data }));
      ok++;
    } catch (e) { toast(e.message, true); break; }
  }
  closeSheet(); render(); toast(ok + ' atrasados reorganizados ✓');
}

/* ---------- busca única (lead, prospecção e cliente) ---------- */
function openBusca() {
  S.sheet = { type: 'busca' }; F = { id: 'busca' };
  openSheet(head('Buscar loja', 'Nome, cidade, telefone, Instagram ou CNPJ') + '<div class="pb"><input class="fld" id="gq" type="search" enterkeyhint="search" autocomplete="off" placeholder="🔎 Digite para buscar"><div id="gres" class="gres"></div></div>');
  setTimeout(function () { var i = document.getElementById('gq'); if (i) i.focus(); }, 60);
}
function buscaRes(t) {
  var q = String(t || '').trim().toLowerCase(), dq = digits(t), out = [];
  var el = document.getElementById('gres'); if (!el) return;
  if (q.length < 2) { el.innerHTML = ''; return; }
  var tem = function (o, ks) { return ks.some(function (k) { return String(o[k] || '').toLowerCase().indexOf(q) >= 0; }) || (dq.length >= 4 && ks.some(function (k) { return digits(o[k]).indexOf(dq) >= 0 && /whats|doc|cnpj/.test(k); })); };
  D.leads.forEach(function (l) { if (tem(l, ['loja', 'nome', 'cidade', 'email', 'id', 'insta', 'whats', 'doc'])) out.push({ a: 'lead:' + l.id, k: 'Lead', n: l.loja || l.nome, s: [l.cidade, l.status, l.resp].filter(Boolean).join(' · '), o: l.tipo === 'Aberto' ? 0 : 3 }); });
  D.pv.forEach(function (p) { if (tem(p, ['cliente', 'contato', 'cidade', 'id', 'whats'])) out.push({ a: 'cliente:' + p.id, k: 'Cliente', n: p.cliente, s: [p.cidade, p.status, p.vend].filter(Boolean).join(' · '), o: 1 }); });
  if (D.prosp) D.prosp.rows.forEach(function (x) { if (tem(x, ['loja', 'cidade', 'insta', 'id', 'whats', 'cnpj'])) out.push({ a: 'prosp:' + x.id, k: 'Prospecção', n: x.loja, s: [[x.cidade, x.uf].filter(Boolean).join('/'), x.status, x.resp].filter(Boolean).join(' · '), o: 2 }); });
  out.sort(function (a, b) { return a.o - b.o || String(a.n).localeCompare(String(b.n)); });
  el.innerHTML = out.length ? out.slice(0, 40).map(function (r) { return '<button class="sr" data-abre="' + esc(r.a) + '"><span class="k">' + r.k + '</span><b>' + esc(r.n) + '</b><small>' + esc(r.s) + '</small></button>'; }).join('') + (out.length > 40 ? '<p class="note">+ ' + (out.length - 40) + ' resultados. Digite mais para filtrar.</p>' : '')
    : '<p class="note">Nada encontrado para “' + esc(t) + '”. Use o + para cadastrar.</p>';
}

/* ---------- Placar (metas de cada pessoa) ---------- */
function numerosDe(n) {
  var hoje = D.today, mes = hoje.slice(0, 7), sem7 = addDays(hoje, -6);
  var L = D.leads.filter(function (l) { return mesmoNome(l.resp, n); }), P = D.pv.filter(function (p) { return mesmoNome(p.vend, n); });
  var X = D.prosp ? D.prosp.rows.filter(function (x) { return mesmoNome(x.resp, n); }) : [];
  var feitos = L.filter(function (l) { return l.ultContato === hoje; }).length + P.filter(function (p) { return p.ultContato === hoje; }).length + X.filter(function (x) { return x.ultToque === hoje; }).length;
  return {
    n: n, sdr: ehSdr(n), lim: limiteDe(n), feitos: feitos, m: METAS[n] || {},
    atrL: L.filter(function (l) { return l.tipo === 'Aberto' && l.dataAcao && l.dataAcao < hoje; }).length,
    atrP: P.filter(function (p) { return p.status !== 'Encerrado' && p.proxFU && p.proxFU < hoje; }).length,
    semFU: P.filter(function (p) { return p.status !== 'Encerrado' && p.status !== 'Inativo' && !p.proxFU; }).length,
    atrX: X.filter(function (x) { return (x.status === PSK.CADENCIA || x.status === PSK.SEM_RETORNO) && x.prox && x.prox < hoje; }).length,
    vend: vendidoMes(n), vendTot: soma(P, function (p) { return Number(p.vendTotal); }),
    ganhosMes: L.filter(function (l) { return l.tipo === 'Ganho' && l.mudStatus && msIso(l.mudStatus).slice(0, 7) === mes; }).length,
    qualif: qualifMes(n), toq7: X.filter(function (x) { return x.ultToque && x.ultToque >= sem7; }).length,
    resp: X.filter(function (x) { return [PSK.RESPONDEU, PSK.QUALIFICADO, PSK.CLIENTE].indexOf(x.status) >= 0; }).length,
    abord: X.filter(function (x) { return [PSK.ABORDAR, PSK.FORA, PSK.JA_LEAD, PSK.JA_CLIENTE].indexOf(x.status) < 0 && x.status; }).length,
    fila: X.filter(function (x) { return x.status === PSK.ABORDAR; }).length,
    cli: P.filter(function (p) { return p.status !== 'Encerrado'; }).length,
    emDia: P.filter(function (p) { return p.status !== 'Encerrado' && p.proxFU && p.proxFU >= hoje; }).length
  };
}
function placarEquipe() {
  var pess = D.sellers.slice();
  var linhas = pess.map(numerosDe);
  var bar = function (v, m) { return m ? '<span class="mtr"><span class="pbar ok" style="display:block"><i style="width:' + Math.min(100, Math.round(100 * v / m)) + '%"></i></span>' : '<span class="mtr">'; };
  return '<section class="pc full"><div class="lbl">Placar de hoje e do mês</div><p class="hint">Metas do mês (o gestor edita em Configurações). Atrasados = próximos passos e follow-ups com data vencida (prospecção: toques da cadência).</p>' +
    '<div class="tw"><table class="pt"><thead><tr><th>Pessoa</th><th>Contatos hoje</th><th>Atrasados</th><th>Mês</th><th>Sem follow-up</th></tr></thead><tbody>' +
    linhas.map(function (r) {
      var mesTxt = r.sdr ? bar(r.qualif, r.m.qualifMes) + r.qualif + (r.m.qualifMes ? '/' + r.m.qualifMes : '') + ' qualificadas</span>' : bar(r.vend, r.m.vendaMes) + money(r.vend) + (r.m.vendaMes ? ' / ' + money(r.m.vendaMes) : '') + '</span>';
      var atr = r.sdr ? r.atrX : r.atrL + r.atrP;
      return '<tr><td><button class="lk" data-vervend="' + esc(r.n) + '">' + esc(r.n) + '</button></td><td>' + bar(r.feitos, r.lim) + r.feitos + '/' + r.lim + '</span></td><td' + (atr ? ' class="bad"' : '') + '>' + atr + '</td><td>' + mesTxt + '</td><td' + (r.semFU ? ' class="bad"' : ' class="mu"') + '>' + r.semFU + '</td></tr>';
    }).join('') + '</tbody></table></div></section>';
}
function viewPlacar() {
  if (D.admin && S.vend === 'Todos') return '<h1>Placar</h1><div class="date">Equipe · ' + esc(mesCurto()) + '</div><div class="pn">' + placarEquipe() + '</div>';
  var r = numerosDe(dono());
  var k = function (v, t, i, pc) { return '<div class="kpi"><b>' + v + '</b><span>' + t + '</span>' + (pc != null ? '<div class="prog lt"><i style="width:' + Math.min(100, pc) + '%"></i></div>' : '') + (i ? '<i>' + i + '</i>' : '') + '</div>'; };
  var out = '<h1>Meu placar</h1><div class="date">' + esc(r.n) + ' · ' + esc(mesCurto()) + '</div><div class="kpis">';
  if (r.sdr) {
    out += k(r.feitos + '/' + r.lim, 'Toques hoje', '', Math.round(100 * r.feitos / r.lim)) +
      k(r.qualif + (r.m.qualifMes ? '/' + r.m.qualifMes : ''), 'Qualificadas no mês', 'passadas ao ' + esc((D.prosp && D.prosp.closer) || 'Pedro'), r.m.qualifMes ? Math.round(100 * r.qualif / r.m.qualifMes) : null) +
      k(nf(r.toq7), 'Lojas tocadas em 7 dias', '') + k(pct(r.resp, r.abord), 'Taxa de resposta', r.resp + ' de ' + r.abord + ' abordadas') +
      k(nf(r.atrX), 'Toques atrasados', r.atrX ? 'entram na fila por ordem de tier' : 'em dia 👏') + k(nf(r.fila), 'Lojas novas na fila', '');
  } else {
    out += k(money(r.vend) || 'R$ 0', 'Vendido no mês (Tiny)', r.m.vendaMes ? 'meta ' + money(r.m.vendaMes) : '', r.m.vendaMes ? Math.round(100 * r.vend / r.m.vendaMes) : null) +
      k(r.feitos + '/' + r.lim, 'Contatos hoje', '', Math.round(100 * r.feitos / r.lim)) +
      k(nf(r.ganhosMes), '1ºs pedidos no mês', '') + k(nf(r.atrL), 'Leads atrasados', r.atrL ? 'meta: 0 no fim da semana' : 'em dia 👏') +
      k(pct(r.emDia, r.cli), 'Clientes com follow-up em dia', r.emDia + ' de ' + r.cli) + k(money(r.vendTot) || 'R$ 0', 'Vendido por você (total Tiny)', '');
  }
  return out + '</div>' + (r.sdr ? '' : '<p class="note">Vendido = notas do Olist Tiny em que você é o vendedor da nota. Notas sem vendedor não contam.</p>');
}

/* ---------- Mais ---------- */
function viewMais() {
  var it = [];
  if (D.papel === 'representante') return '<h1>Mais</h1><div class="date">' + esc(D.me) + ' · representante</div><div class="mais">' +
    '<button data-tab="pedidos">' + ICON_PED + '<span><b>Pedidos</b><small>Pedidos e orçamentos das lojas da sua carteira</small></span></button>' +
    '<button data-act="catalogos">' + ICON_LIVRO + '<span><b>Catálogos</b><small>Os mesmos do portal, para mandar no WhatsApp</small></span></button>' +
    '<button data-act="sairApp">' + ICON.users + '<span><b>Sair</b><small>Entrar com outro e-mail</small></span></button></div>' +
    '<p class="hint" style="text-align:center;color:var(--muted);font-size:12px;margin-top:14px">CRM Indião · versão ' + VERSAO + '</p>';
  if (podePedidos(D.papel) && D.papel !== 'sdr') it.push(['data-act="new"', ICON_PLUS, 'Novo lead', 'Lojista que chegou por fora do site']);
  if (podePedidos(D.papel)) it.push(['data-tab="funil"', ICON.cols, 'Funil de leads', 'Leads do site e da prospecção por etapa']);
  if (hasProsp()) it.push(['data-tab="prosp"', ICON.target, 'Prospecção', 'Lojas em cadência e fila de lojas novas']);
  if (D.papel !== 'sdr') it.push(['data-tab="visitas"', ICON.pin, 'Visitas', 'Dias de visita por rota, na ordem do trajeto']);
  it.push(['data-tab="placar"', ICON.chart, D.admin ? 'Placar da equipe' : 'Meu placar', 'Metas do dia e do mês']);
  if (D.admin) it.push(['data-tab="painel"', ICON.users, 'Painel do gestor', 'Equipe, funil, origens e perdas']);
  if (D.admin) it.push(['data-tab="config"', ICON_CFG, 'Configurações', 'Acessos, metas, preços, integrações e exportações']);
  it.push(['data-act="catalogos"', ICON_LIVRO, 'Catálogos', 'Os mesmos do portal, para mandar no WhatsApp']);
  it.push(['data-act="playbook"', ICON.chat, 'Playbook e roteiros', 'Mensagens de cada etapa, prontas para copiar']);
  it.push(['data-act="busca"', ICON.search, 'Buscar loja', 'Em leads, prospecção e clientes']);
  return '<h1>Mais</h1><div class="date">' + esc(D.me) + ' · ' + esc(D.papel) + '</div><div class="mais">' +
    it.map(function (i) { return '<button ' + i[0] + '>' + i[1] + '<span><b>' + i[2] + '</b><small>' + i[3] + '</small></span></button>'; }).join('') +
    '<button data-act="sairApp">' + ICON.users + '<span><b>Sair</b><small>Entrar com outro e-mail</small></span></button></div>' +
    '<p class="hint" style="text-align:center;color:var(--muted);font-size:12px;margin-top:14px">CRM Indião · versão ' + VERSAO + '</p>';
}
var ICON_LIVRO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/><path d="M9 7h7"/><path d="M9 11h5"/></svg>';

/* ---------- v4.1 · metas do mês na tabela crm_metas (o gestor edita no Painel) ---------- */
var IND = { venda_mes: 'vendaMes', contatos_dia: 'contatosDia', toques_dia: 'toquesDia', qualif_mes: 'qualifMes' };
var IND_TXT = { venda_mes: 'Vendido no mês (R$)', contatos_dia: 'Contatos por dia', toques_dia: 'Toques por dia', qualif_mes: 'Qualificadas no mês' };
function mesIni() { return D.today.slice(0, 7) + '-01'; }
function carregarMetas() {
  return sb.from('crm_metas').select('pessoa,indicador,valor').eq('mes', mesIni()).then(function (r) {
    if (r.error || !r.data || !r.data.length) return; // sem tabela ou sem metas no mês: ficam as aprovadas em 27/11
    var m = {};
    r.data.forEach(function (x) { (m[x.pessoa] = m[x.pessoa] || {})[IND[x.indicador]] = Number(x.valor); });
    METAS = m;
    if (LOGADO && !S.sheet) render();
  }, function () { /* segue com as metas padrão */ });
}
function metasEditor() {
  if (!D.admin) return '';
  var linhas = D.sellers.map(function (n) {
    var sdr = ehSdr(n); // SDR = quem tem meta de toques; sem meta, a pessoa aparece com meta de venda
    var inds = sdr ? ['toques_dia', 'qualif_mes'] : ['venda_mes', 'contatos_dia'];
    return '<div class="mtl"><b>' + esc(n) + '</b>' + inds.map(function (k) {
      var v = (METAS[n] || {})[IND[k]];
      return '<label>' + IND_TXT[k] + '<input class="fld" inputmode="numeric" data-meta="' + esc(n) + '|' + k + '" value="' + (v != null ? v : '') + '" placeholder="sem meta"></label>';
    }).join('') + '</div>';
  }).join('');
  return '<section class="pc full"><details' + (S.tab === 'config' ? ' open' : '') + '><summary class="lbl" style="margin:0">Metas de ' + esc(mesCurto()) + '</summary>' +
    '<p class="hint">Valem para o mês inteiro. Deixe em branco para não ter meta. Cada pessoa vê as dela no "Meu mês" e no Placar.</p>' + linhas +
    '<button class="btn primary" data-act="metasSave" id="btnMetas" style="margin-top:10px">Salvar metas</button></details></section>';
}
async function salvarMetas() {
  var b = document.getElementById('btnMetas'), ups = [], dels = [];
  [].forEach.call(document.querySelectorAll('[data-meta]'), function (el) {
    var p = el.dataset.meta.split('|'), v = numBR(el.value);
    if (v == null) dels.push(p); else ups.push({ pessoa: p[0], mes: mesIni(), indicador: p[1], valor: v });
  });
  b.disabled = true; b.textContent = 'Salvando…';
  try {
    if (ups.length) q(await sb.from('crm_metas').upsert(ups, { onConflict: 'pessoa,mes,indicador' }).select('pessoa'));
    for (var i = 0; i < dels.length; i++) q(await sb.from('crm_metas').delete().eq('pessoa', dels[i][0]).eq('mes', mesIni()).eq('indicador', dels[i][1]));
    await carregarMetas(); render(); toast('Metas salvas ✓');
  } catch (e) { b.disabled = false; b.textContent = 'Salvar metas'; toast(e.message, true); }
}

/* ---------- saúde das integrações (gestor) ---------- */
function carregarInteg() {
  var el = document.getElementById('integ'); if (!el || !D.admin) return;
  sb.from('tiny_sync_execucoes').select('inicio,notas_lidas,notas_b2b,erro').order('inicio', { ascending: false }).limit(1).then(function (r) {
    var e = document.getElementById('integ'); if (!e) return;
    if (r.error || !r.data || !r.data.length) { e.innerHTML = ''; return; }
    var x = r.data[0], d = new Date(x.inicio), horas = (Date.now() - d) / 36e5;
    var ok = !x.erro && horas < 30;
    e.innerHTML = '<span class="dot' + (ok ? '' : ' w') + '"></span>Tiny: última sincronização ' + d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) +
      ' · ' + (x.notas_lidas || 0) + ' notas lidas, ' + (x.notas_b2b || 0) + ' de lojista' + (x.erro ? ' · ' + esc(x.erro) : '') + (horas >= 30 ? ' · atrasada' : '');
  });
}

/* ---------- eventos da v4 ---------- */
document.addEventListener('click', function (e) {
  var t = e.target.closest && e.target.closest('[data-act],[data-rq],[data-fst],[data-reorgn],[data-vervend]');
  if (!t) return;
  var d = t.dataset;
  if (d.rq) { if (S.sheet.type === 'lead') readLeadInputs(); else if (S.sheet.type === 'x') readX(); else readPV(); applyRq(d.rq); renderRapido(); return; }
  if (d.fst) { S.fst = d.fst; render(); return; }
  if (d.reorgn) { S.reorgN = Number(d.reorgn); openReorg(); return; }
  if (d.vervend) { S.vend = d.vervend; S.tab = 'hoje'; render(); window.scrollTo(0, 0); return; }
  switch (d.act) {
    case 'close': S.foco = null; break;
    case 'comecar': comecar(); break;
    case 'pular': if (S.foco) { S.foco.i++; if (S.foco.i >= S.foco.lista.length) { S.foco = null; closeSheet(); render(); } else abrirFoco(); } break;
    case 'sairFoco': S.foco = null; closeSheet(); render(); break;
    case 'saveRapido': saveRapido(); break;
    case 'fichaCompleta': fichaCompleta(); break;
    case 'reorg': openReorg(); break;
    case 'reorgGo': reorgGo(); break;
    case 'verFora': S.verFora = !S.verFora; render(); break;
    case 'busca': closeSheet(); if (D.papel !== 'representante') openBusca(); break;
    case 'sairApp': sair(); break;
    case 'metasSave': salvarMetas(); break;
  }
});
document.addEventListener('input', function (e) { if (e.target.id === 'gq') buscaRes(e.target.value); });

/* ---------- eventos da v3 ---------- */
document.addEventListener('submit', function (e) { if (e.target && (e.target.id === 'fNew' || e.target.id === 'fNewX')) e.preventDefault(); });
document.addEventListener('click', function (e) {
  var t = e.target;
  if (t.matches && t.matches('.ck')) return; // marcar loja no roteiro não abre a ficha
  var vc = t.closest && t.closest('[data-vconta]');
  if (vc && !t.closest('a, select, option, input, button, .chip')) { S.focoVis = true; openConta(vc.dataset.vconta); return; }
  var el = t.closest && t.closest('[data-act],[data-abre],[data-visedit],[data-prest],[data-apagadesp],[data-comp],[data-pok],[data-pdel],[data-pconta],[data-vrota],[data-vfiltro],[data-vdia],[data-marca],[data-mdia]');
  if (!el) return;
  var d = el.dataset;
  if (d.abre) { var p = d.abre.split(':'); closeSheet(); if (p[0] === 'prosp') openX(p[1]); else if (p[0] === 'cliente') openPV(p[1]); else openLead(p[1]); return; }
  if (d.vrota) { S.rota = d.vrota; S.vmarc = {}; loadVisitas(); return; }
  if (d.vfiltro) { S.vfiltro = d.vfiltro; loadVisitas(); return; }
  if (d.mdia) {   // v5.29: monta o roteiro (prestação de contas) com as lojas daquele dia
    var dn = Number(d.mdia), vcx = S.vcache; S.vmarc = {};
    vcx.lista.forEach(function (c) { S.vmarc[c.id] = diaLoja(c, vcx.mv) === dn; });
    document.querySelectorAll('#btnMontar').forEach(function (b) { b.removeAttribute('id'); }); el.id = 'btnMontar'; montarRoteiro(); return;
  }
  if (d.vdia) { var pv = d.vdia.split('|'); setDia(pv[0], Number(pv[1]), el); return; }
  if (d.marca) {
    var on = !marcada(d.marca, (S.vcache.mv || {})[d.marca]); S.vmarc = S.vmarc || {}; S.vmarc[d.marca] = on;
    el.classList.toggle('on', on); el.textContent = on ? '✓ No roteiro' : '＋ Roteiro'; atualizaConta(); return;
  }
  if (d.pok) { alterarParada(d.pok, { sugerida: false }); return; }
  if (d.pdel) { tirarParada(d.pdel); return; }
  if (d.pconta) { incluirConta(d.pconta, S.vcache.rota.codigo, Number((document.getElementById('pc-dia2') || {}).value) || null, el); return; }
  if (d.visedit) { F.visEdit = F.visEdit === d.visedit ? null : d.visedit; visRefresh(); return; }
  if (d.prest) { prestacaoContas(d.prest).catch(function (er) { toast(er.message, true); }); return; }
  if (d.comp) { e.preventDefault(); sb.storage.from('comprovantes').createSignedUrl(d.comp, 600).then(function (r) { if (r.error) toast(r.error.message, true); else window.open(r.data.signedUrl, '_blank'); }); return; }
  if (d.apagadesp) {
    var dp = (S.prest.desp || []).filter(function (x) { return x.id === d.apagadesp; })[0]; if (!dp) return;
    if (!confirm('Apagar ' + dp.categoria + ' de ' + dataBR(dp.data) + ' (' + moneyC(dp.valor) + ')? A foto do comprovante também será apagada.')) return;
    el.disabled = true;
    sb.from('despesas_viagem').delete().eq('id', dp.id).then(function (r) {
      if (r.error) { toast(r.error.message, true); return; }
      if (dp.comprovante_path) sb.storage.from('comprovantes').remove([dp.comprovante_path]);
      toast('Despesa apagada.'); prestacaoContas(S.prest.r.id);
    });
    return;
  }
  switch (d.act) {
    case 'newx': openNewX(); break;
    case 'saveNewX': saveNewX(false); break;
    case 'forceNewX': saveNewX(true); break;
    case 'montar': montarRoteiro(); break;
    case 'vEditar': S.vedit = !S.vedit; loadVisitas(); break;
    case 'paradaCidade': incluirCidade(); break;
    case 'rotaEditar': salvarRota(); break;
    case 'rotaNova': abrirNovaRota(); break;
    case 'rotaCriar': criarRota(); break;
    case 'rotSave': salvarRoteiro(); break;
    case 'viagemSave': salvarViagem(); break;
    case 'despSave': salvarDespesa(); break;
    case 'prestCSV': prestCSV(); break;
    case 'acessos': S.tab = 'config'; closeSheet(); render(); window.scrollTo(0, 0); break;
    case 'userNovo': abrirUsuario(null); break;
    case 'msgSave': salvarMsg(d.k, false); break;
    case 'msgPadrao': salvarMsg(d.k, true); break;
    case 'userEdit': abrirUsuario(d.email); break;
    case 'userUpd': salvarEdicaoUsuario(); break;
    case 'cfgPrecos': irParaPedidos('precos'); break;
    case 'cfgLiberar': irParaPedidos('liberar'); break;
    case 'cfgTabela': irParaPedidos('tabelaPdf'); break;
    case 'userSave': salvarUsuario(); break;
    case 'expL': case 'expX': case 'expPV': exportar(d.act); break;
    case 'visNew': (async function () {
      var g = function (id) { return document.getElementById(id).value; };
      el.disabled = true;
      try {
        var user = (await sb.auth.getUser()).data.user;
        q(await sb.from('visitas').insert({ conta_id: F.conta, situacao: g('vn-sit'), dia: Number(g('vn-dia')) || null, data_visita: g('vn-data') || null, hora: g('vn-hora') || null, observacoes: g('vn-obs') || null, agendado_por: D.me, criado_por: user.email }));
        ['vn-data', 'vn-hora', 'vn-obs', 'vn-dia'].forEach(function (id) { var x = document.getElementById(id); if (x) x.value = ''; });
        toast('Pedido de visita registrado ✓'); F.vis = null; loadVis();
      } catch (er) { el.disabled = false; toast(er.message, true); }
    })(); break;
    case 'visEditSave': (async function () {
      var g = function (id) { return document.getElementById(id).value; }, v = ((F.vis && F.vis.rows) || []).filter(function (x) { return x.id === d.id; })[0];
      var upd = { situacao: g('ve-sit'), dia: Number(g('ve-dia')) || null, resultado: g('ve-res') || null, valor_pedido: numBR(g('ve-valor')), observacoes: g('ve-obs') || null, data_visita: g('ve-data') || null, hora: g('ve-hora') || null };
      if (upd.situacao === 'realizada' && v && v.situacao !== 'realizada') upd.checkin_em = new Date().toISOString();
      if (upd.situacao === 'reagendar' && upd.data_visita && v && upd.data_visita !== v.data_visita) upd.situacao = 'agendada'; // nova data volta a ser visita agendada
      el.disabled = true;
      try { var r = q(await sb.from('visitas').update(upd).eq('id', d.id).select('id')); if (!r.length) throw new Error('Sem permissão para alterar esta visita.'); toast('Visita atualizada ✓'); F.visEdit = null; F.vis = null; loadVis(); }
      catch (er) { el.disabled = false; toast(er.message, true); }
    })(); break;
  }
});
document.addEventListener('change', function (e) {
  var t = e.target;
  if (t.classList && t.classList.contains('v-marca')) { S.vmarc = S.vmarc || {}; S.vmarc[t.value] = t.checked; }
  if (t.id === 'vRota') { S.rota = t.value; S.vmarc = {}; loadVisitas(); }
  if (t.id === 'vFiltro') { S.vfiltro = t.value; loadVisitas(); }
  if (t.id === 'vis-rota') {
    var conta = F.conta;
    sb.rpc('crm_rota_conta', { p_conta: conta, p_rota: t.value || null }).then(function (r) {
      if (r.error) { toast(traduzErro(r.error.message), true); if (F && F.conta === conta) loadVis(true); return; }
      atualizarRotaLocal(conta, r.data.rota);
      toast(r.data.msg || (t.value === 'A planejar' ? 'Loja marcada “A planejar” ✓' : t.value ? 'Loja incluída na ' + t.value + ' ✓' : 'Loja tirada das rotas ✓'));
      if (F && F.conta === conta) loadVis(true);
    });
  }
  if (t.dataset && t.dataset.pdia) alterarParada(t.dataset.pdia, { dia: Number(t.value) });
  if (t.dataset && t.dataset.incluir && t.value) incluirConta(t.dataset.incluir, t.value, null, t);
  if (t.dataset && t.dataset.papel) sb.from('perfis').update({ papel: t.value }).eq('email', t.dataset.papel).then(function (r) { toast(r.error ? erroPerfil(r.error.message) : 'Papel atualizado ✓', !!r.error); carregarEquipe(); });
  if (t.dataset && t.dataset.prazolivre) { var vpl = parseInt(t.value, 10); vpl = vpl >= 1 && vpl <= 365 ? vpl : null; sb.from('perfis').update({ prazo_livre_max_dias: vpl }).eq('email', t.dataset.prazolivre).then(function (r) { toast(r.error ? r.error.message : (vpl ? 'Prazo livre até ' + vpl + ' dias ✓' : 'Prazo livre desligado ✓'), !!r.error); }); }
  if (t.dataset && t.dataset.supervisor) sb.from('perfis').update({ supervisor: t.checked }).eq('email', t.dataset.supervisor).then(function (r) { toast(r.error ? r.error.message : (t.checked ? 'Supervisor: vê as vendas de todos ✓' : 'Supervisor desligado ✓'), !!r.error); });
  if (t.dataset && t.dataset.ativo) sb.from('perfis').update({ ativo: t.checked }).eq('email', t.dataset.ativo).then(function (r) { toast(r.error ? r.error.message : (t.checked ? 'Acesso ativado ✓' : 'Acesso desativado ✓'), !!r.error); });
});
document.addEventListener('toggle', function (e) { if (e.target.id === 'd-vis' && e.target.open) loadVis(); }, true);
document.addEventListener('input', function (e) { if (e.target.id === 'pc-busca') buscarLoja(e.target.value); });
// v5.36: índice da aba Configurações (rola até a seção sem mexer no endereço da página)
document.addEventListener('click', function (e) {
  var b = e.target.closest && e.target.closest('[data-ancora]'); if (!b) return;
  var el = document.getElementById(b.dataset.ancora); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
});
