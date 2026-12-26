/* TAMTAM offline support. Bump VERSION on every release so phones pick up the new files.
   Pages and app files come from the internet first (so a phone never gets stuck on an old copy),
   and from the saved copy only when the internet is off or too slow. */
var VERSION = 'tamtam-2026-12-26-light';
var SHELL = ['./', 'index.html', 'styles.css?v=5', 'app.js?v=4', 'manifest.webmanifest', 'fonts/fraunces-latin.woff2', 'fonts/nunito-latin.woff2', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
var WAIT_MS = 5000;

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    // Save each file on its own, so one slow file can't stop the update.
    return Promise.all(SHELL.map(function (u) { return fetch(u, { cache: 'reload' }).then(function (r) { if (r.ok) return c.put(u, r); }).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    var old = keys.filter(function (k) { return k !== VERSION; });
    return Promise.all(old.map(function (k) { return caches.delete(k); })).then(function () { return self.clients.claim(); }).then(function () {
      if (!old.length) return;
      // An older TAMTAM was on this phone: reload open windows so nobody stays on the old (possibly blank) page.
      return self.clients.matchAll({ type: 'window' }).then(function (list) {
        list.forEach(function (w) { if (w.navigate) w.navigate(w.url).catch(function () {}); });
      });
    });
  }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(function (c) {
    var key = req.mode === 'navigate' ? 'index.html' : req;
    var fromNet = fetch(req).then(function (res) { if (res.ok) c.put(key, res.clone()); return res; });
    var fromCache = function () { return c.match(key, { ignoreSearch: req.mode === 'navigate' }).then(function (hit) { return hit || c.match(req, { ignoreSearch: true }); }); };
    return new Promise(function (resolve) {
      var done = false;
      var finish = function (r) { if (!done && r) { done = true; resolve(r); } };
      var timer = setTimeout(function () { fromCache().then(finish); }, WAIT_MS);
      fromNet.then(function (r) { clearTimeout(timer); done ? null : resolve(r); done = true; }).catch(function () {
        clearTimeout(timer);
        fromCache().then(function (hit) { if (!done) { done = true; resolve(hit || Response.error()); } });
      });
    });
  }));
});
