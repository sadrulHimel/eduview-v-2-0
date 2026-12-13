/* brand.js - EduView favicon, manifest, and a loader colour taken from the logo itself */
(function(){
  var LOGO = 'Images/Edu_view_favicon-192.webp', APPLE = 'Images/Edu_view_favicon-192.png', h = document.head;
  function link(rel, href, type){
    if (h.querySelector('link[rel="' + rel + '"]')) return;
    var l = document.createElement('link'); l.rel = rel; l.href = href; if (type) l.type = type; h.appendChild(l);
  }
  link('icon', LOGO, 'image/webp'); link('apple-touch-icon', APPLE); link('manifest', 'manifest.json');
  window.evTint = function(el){
    if (!el) return;
    var c = null; try { c = localStorage.getItem('ev_logo_tint'); } catch(e){}
    if (c){ el.style.background = c; return; }
    var img = new Image();
    img.onload = function(){
      try {
        var cv = document.createElement('canvas'); cv.width = cv.height = 24;
        var x = cv.getContext('2d'); x.drawImage(img, 0, 0, 24, 24);
        var d = x.getImageData(0, 0, 24, 24).data, bins = {}, best = null;
        for (var i = 0; i < d.length; i += 4){
          var r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3];
          var mx = Math.max(r, g, b), s = mx - Math.min(r, g, b);
          if (a < 200 || s < 50 || mx < 40) continue;
          var k = Math.round(Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b) * 180 / Math.PI / 30);
          var o = bins[k] = bins[k] || {n:0, r:0, g:0, b:0};
          o.n += s; o.r += r * s; o.g += g * s; o.b += b * s;
        }
        Object.keys(bins).forEach(function(k){ if (!best || bins[k].n > best.n) best = bins[k]; });
        if (!best) return;
        function sh(v, f){ return Math.round(v / best.n * f); }
        var bg = 'linear-gradient(160deg,rgb(' + sh(best.r, .8) + ',' + sh(best.g, .8) + ',' + sh(best.b, .8) + '),rgb(' + sh(best.r, .45) + ',' + sh(best.g, .45) + ',' + sh(best.b, .45) + '))';
        el.style.background = bg; try { localStorage.setItem('ev_logo_tint', bg); } catch(e){}
      } catch(e){}
    };
    img.src = LOGO;
  };
})();
/* offline-capable, instant repeat visits: see sw-template.js */
if ('serviceWorker' in navigator && location.protocol !== 'file:'){
  window.addEventListener('load', function(){
    navigator.serviceWorker.register('/sw.js', {updateViaCache: 'none'}).catch(function(){});
  });
}
