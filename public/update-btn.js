/* update-btn.js - "Update" button: clears old cached files and loads the latest deployment */
(function(){
  function mount(){
    try {
      if (document.getElementById('evUpdate')) return;
      var b = document.createElement('button');
      b.id = 'evUpdate'; b.type = 'button';
      b.innerHTML = '\u21BB Update<span id="evUpdDot" style="display:none;width:8px;height:8px;border-radius:50%;background:#ff5252;margin-left:6px;vertical-align:middle"></span>';
      b.style.cssText = 'position:fixed;top:calc(env(safe-area-inset-top,0px) + 8px);right:10px;z-index:9000;padding:7px 12px;border:none;border-radius:20px;background:#1a237e;color:#fff;font:600 12px "Plus Jakarta Sans",sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.25);cursor:pointer';
      b.onclick = function(){
        b.textContent = 'Updating...'; b.disabled = true;
        var jobs = [];
        if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations)
          jobs.push(navigator.serviceWorker.getRegistrations().then(function(rs){ return Promise.all(rs.map(function(r){ return r.unregister(); })); }));
        if (window.caches && caches.keys)
          jobs.push(caches.keys().then(function(ks){ return Promise.all(ks.map(function(k){ return caches.delete(k); })); }));
        Promise.all(jobs).catch(function(){}).then(function(){ location.reload(); });
      };
      var slot = document.getElementById('evUpdSlot');
      if (slot){
        b.style.position = 'static'; b.style.boxShadow = 'none';
        b.style.background = 'rgba(255,255,255,.18)'; b.style.border = '1px solid rgba(255,255,255,.3)';
        slot.appendChild(b);
      } else document.body.appendChild(b);

      if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistration){
        navigator.serviceWorker.getRegistration().then(function(reg){
          if (!reg) return;
          function mark(){ var d = document.getElementById('evUpdDot'); if (d) d.style.display = 'inline-block'; }
          if (reg.waiting) mark();
          reg.addEventListener('updatefound', function(){
            var w = reg.installing;
            if (w) w.addEventListener('statechange', function(){
              if (w.state === 'installed' && navigator.serviceWorker.controller) mark();
            });
          });
          reg.update().catch(function(){});
        }).catch(function(){});
      }
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();