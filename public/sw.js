/* EduView service worker. GENERATED into public/sw.js by build-sw.js on every deploy - edit sw-template.js, not sw.js.
   - Own pages/scripts/styles/images: a full snapshot per deploy (so HTML and JS always match), served from cache first.
   - Firebase SDK + Google Fonts: cached after first use.
   - Database, sign-in and everything else: never touched (always straight to the network). */
var VERSION = '3351bc5ac7';
var CORE = 'ev-core-' + VERSION;
var RUNTIME = 'ev-runtime-v1';
var FILES = [
 "/404.html",
 "/Images/EduView-Logo-192.png",
 "/Images/EduView-Logo-192.webp",
 "/Images/Edu_view_favicon-192.png",
 "/Images/Edu_view_favicon-192.webp",
 "/Images/icon-192.png",
 "/Images/icon-192.webp",
 "/Images/icon-512.png",
 "/Images/icon-512.webp",
 "/Images/school-logo.png",
 "/admin.html",
 "/administration.html",
 "/app.css",
 "/apply-leave.html",
 "/approvals.js",
 "/assignments-view.js",
 "/brand.js",
 "/classes.html",
 "/coordinator.html",
 "/diary-report.js",
 "/diary.html",
 "/homes.js",
 "/index.html",
 "/leave-calc.js",
 "/leave-policy.html",
 "/leave-report.js",
 "/leave-requests.html",
 "/leave-requests.js",
 "/leave-summary.js",
 "/leave.js",
 "/log.html",
 "/log.js",
 "/login.html",
 "/manage.html",
 "/manifest.json",
 "/nav.js",
 "/parents.html",
 "/principal.html",
 "/report.html",
 "/results-admin.html",
 "/results-admin.js",
 "/results-assign.html",
 "/results-assign.js",
 "/results-combos.html",
 "/results-combos.js",
 "/results-components.html",
 "/results-components.js",
 "/results-core.js",
 "/results-exams.html",
 "/results-exams.js",
 "/results-report.html",
 "/results-report.js",
 "/results-rules.html",
 "/results-rules.js",
 "/results-settings.html",
 "/results-settings.js",
 "/results-teacher.html",
 "/results-teacher.js",
 "/roles.js",
 "/school-config.js",
 "/settings.html",
 "/setup.html",
 "/shell.js",
 "/subjects.html",
 "/teacher.html",
 "/teachers.html",
 "/ui.css",
 "/ui.js",
 "/update-btn.js",
 "/vp.html",
 "/wings.html"
];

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
