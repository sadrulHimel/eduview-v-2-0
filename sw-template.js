/* EduView service worker. GENERATED into public/sw.js by build-sw.js on every deploy - edit sw-template.js, not sw.js.
   - Own pages/scripts/styles/images: a full snapshot per deploy (so HTML and JS always match), served from cache first.
   - Firebase SDK + Google Fonts: cached after first use.
   - Database, sign-in and everything else: never touched (always straight to the network). */
var VERSION = '__VERSION__';
var CORE = 'ev-core-' + VERSION;
var RUNTIME = 'ev-runtime-v1';
var FILES = __FILES__;

self.addEventListener('install', function(e){
  e.waitUntil(caches.open(CORE).then(function(c){
    return Promise.all(FILES.map(function(f){
      return fetch(new Request(f, {cache: 'reload'})).then(function(r){
        if (!r.ok) throw new Error(f + ' ' + r.status);          // any failure aborts: the old version keeps running
        return c.put(new Request(f), r);
      });
    }));
  }).then(function(){ return self.skipWaiting(); }));
});

self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){ return k.indexOf('ev-core-') === 0 && k !== CORE; })
      .map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});

function ownFile(req, url){
  var path = url.pathname;
  if (path === '/' || path === '') path = '/index.html';
  return caches.open(CORE).then(function(c){
    return c.match(new Request(url.origin + path), {ignoreSearch: true}).then(function(hit){
      if (hit) return hit;
      return fetch(req).catch(function(){
        if (req.mode === 'navigate') return c.match(new Request(url.origin + '/index.html'));   // offline and unknown page
        return Response.error();
      });
    });
  });
}
function cacheFirst(req){
  return caches.open(RUNTIME).then(function(c){
    return c.match(req).then(function(hit){
      return hit || fetch(req).then(function(r){ if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()); return r; });
    });
  });
}
function staleWhileRevalidate(req){
  return caches.open(RUNTIME).then(function(c){
    return c.match(req).then(function(hit){
      var net = fetch(req).then(function(r){ if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()); return r; }).catch(function(){ return hit; });
      return hit || net;
    });
  });
}

self.addEventListener('fetch', function(e){
  var req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  var url = new URL(req.url);
  if (url.origin === self.location.origin){
    if (url.pathname.indexOf('/__/') === 0 || url.pathname === '/sw.js') return;   // Firebase auth helper pages and the worker itself
    e.respondWith(ownFile(req, url));
    return;
  }
  if (url.hostname === 'www.gstatic.com' && url.pathname.indexOf('/firebasejs/') === 0){ e.respondWith(cacheFirst(req)); return; }
  if (url.hostname === 'fonts.gstatic.com'){ e.respondWith(cacheFirst(req)); return; }
  if (url.hostname === 'fonts.googleapis.com'){ e.respondWith(staleWhileRevalidate(req)); return; }
  /* anything else (Firestore, Auth, other CDNs): not handled, goes to the network as normal */
});
