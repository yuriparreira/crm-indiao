// CRM Indião · service worker v5.0 (03/12/2026): o app abre sem internet (vendedor em campo).
// Código do app: rede primeiro, cópia guardada se não houver sinal. Bibliotecas e fontes: cópia guardada, atualiza em segundo plano.
// Dados do Supabase não passam por aqui (o app guarda o que precisa no próprio celular).
var CACHE = 'crm-indiao-v5.17';
var BASE = ['./', './index.html', './style.css?v=5.12', './pedidos.css?v=5.17', './app.js?v=5.17', './pedidos.js?v=5.17', './manifest.json', './icone-180.png', './favicon.ico', './favicon-32.png', './img/tabela/capa-fundo.jpg', './img/tabela/pena.png', './img/tabela/logo-branco.png', './img/tabela/logo-escuro.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(BASE).catch(function () { /* primeira visita sem tudo: segue */ }); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== 'GET') return;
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
  e.respondWith(fetch(r).then(function (res) {
    if (res && res.ok) { var cp = res.clone(); caches.open(CACHE).then(function (c) { c.put(r, cp); }); }
    return res;
  }).catch(function () { return caches.match(r, { ignoreSearch: r.mode === 'navigate' }).then(function (hit) { return hit || caches.match('./index.html'); }); }));
});
