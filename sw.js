// CRM Indião · service worker v5.0 (03/12/2026): o app abre sem internet (vendedor em campo).
// v5.44: fotos do portal dos lojistas revalidam em segundo plano (troca de foto com o mesmo nome aparecia velha para sempre).
// v5.19: sinal fraco (rede que não responde) cai na cópia em 4 s; fotos dos produtos (Storage do Supabase) guardadas; gerador de PDF guardado na instalação.
// Código do app: rede primeiro, cópia guardada se não houver sinal. Bibliotecas e fontes: cópia guardada, atualiza em segundo plano.
// Dados do Supabase não passam por aqui (o app guarda o que precisa no próprio celular).
var CACHE = 'crm-indiao-v5.48';
var FOTOS = 'crm-indiao-fotos';   // não muda com a versão: as fotos sobrevivem às atualizações do app
var BASE = ['./', './index.html', './style.css?v=5.48', './pedidos.css?v=5.48', './app.js?v=5.48', './pedidos.js?v=5.48', './manifest.json', './icone-180.png', './favicon.ico', './favicon-32.png', './img/tabela/capa-fundo.jpg', './img/tabela/pena.png', './img/tabela/logo-branco.png', './img/tabela/logo-escuro.png'];
var LIBS = ['https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm',
  'https://cdn.jsdelivr.net/npm/@supabase/auth-js@2.65.0/+esm', 'https://cdn.jsdelivr.net/npm/@supabase/functions-js@2.4.1/+esm', 'https://cdn.jsdelivr.net/npm/@supabase/postgrest-js@1.16.1/+esm',
  'https://cdn.jsdelivr.net/npm/@supabase/realtime-js@2.10.2/+esm', 'https://cdn.jsdelivr.net/npm/@supabase/storage-js@2.7.0/+esm', 'https://cdn.jsdelivr.net/npm/@supabase/node-fetch@2.6.15/+esm'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(BASE).catch(function () { /* primeira visita sem tudo: segue */ })
      .then(function () { return Promise.all(LIBS.map(function (u) { return c.add(u).catch(function () {}); })); });
  }).then(function () { return self.skipWaiting(); }));
});
// rede com prazo: sem resposta em ms, usa a cópia guardada (se houver)
function comPrazo(p, ms) { return new Promise(function (ok, erro) { var t = setTimeout(function () { erro(new Error('timeout')); }, ms); p.then(function (r) { clearTimeout(t); ok(r); }, function (x) { clearTimeout(t); erro(x); }); }); }
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== CACHE && k !== FOTOS; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== 'GET') return;
  // v5.25: fotos dos produtos (Storage do Supabase e portal dos lojistas) ficam no celular.
  // A chave é o caminho da foto sem o token (o link assinado muda a cada catálogo); busca em modo CORS para a cópia não ser "opaca".
  var foto = (/supabase\.co$/.test(u.hostname) && u.pathname.indexOf('/storage/v1/object/') === 0) || (u.hostname === 'lojistas.indiaostore.com.br' && /\.(jpe?g|png|webp)$/i.test(u.pathname));
  if (foto) {
    var chave = u.origin + u.pathname.replace('/object/sign/', '/object/');
    e.respondWith(caches.open(FOTOS).then(function (c) {
      return c.match(chave).then(function (hit) {
        var baixar = function (modo) { return fetch(r.url, { mode: 'cors', credentials: 'omit', cache: modo }).then(function (res) { if (res && res.ok) c.put(chave, res.clone()); return res; }); };
        // v5.44: foto do portal (GitHub Pages, sem custo de tráfego) usa sempre o mesmo nome (img/produtos/SKU.jpg): mostra a
        // guardada e confere a nova em segundo plano (pedido condicional, 304 quando não mudou). Foto trocada aparece na abertura seguinte.
        if (hit && u.hostname === 'lojistas.indiaostore.com.br') { e.waitUntil(baixar('no-cache').catch(function () {})); return hit; }
        // v5.34: arquivo do Storage não muda (foto ou catálogo novo = caminho novo). Com cópia guardada, não baixa de novo
        // (antes atualizava em segundo plano a cada exibição e gastava o limite de tráfego do Supabase).
        if (hit) return hit;
        return baixar('default').catch(function () { return fetch(r); });
      });
    }));
    return;
  }
  if (/supabase\.co$/.test(u.hostname)) return;                       // dados e login: sempre na rede
  var externo = u.origin !== self.location.origin;
  if (externo && !/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(u.hostname)) return;
  if (externo) {
    e.respondWith(caches.open(CACHE).then(function (c) {
      return c.match(r).then(function (hit) {
        var rede = fetch(r).then(function (res) { if (res && (res.ok || res.type === 'opaque')) c.put(r, res.clone()); return res; }).catch(function () { return hit; });
        return hit || rede;
      });
    }));
    return;
  }
  var rede = fetch(r).then(function (res) {
    if (res && res.ok) { var cp = res.clone(); caches.open(CACHE).then(function (c) { c.put(r, cp); }); }
    return res;
  });
  var guardada = function () { return caches.match(r, { ignoreSearch: r.mode === 'navigate' }).then(function (hit) { return hit || (r.mode === 'navigate' ? caches.match('./index.html') : undefined); }); };
  e.respondWith(comPrazo(rede, 4000).catch(function () {
    return guardada().then(function (hit) { return hit || rede; });   // sem cópia: espera a rede mesmo
  }));
});
