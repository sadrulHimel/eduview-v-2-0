var EV_PAGES = {superadmin:'admin.html', principal:'principal.html', vp:'vp.html', coordinator:'coordinator.html', teacher:'teacher.html'};
var EV_LABELS = {superadmin:'Super Admin', principal:'Principal', vp:'Vice Principal', coordinator:'Coordinator', teacher:'Teacher'};

function initRoleTabs(roles, current){
  try { localStorage.setItem('ev_lastRole', current); } catch(e){}
  var sw = document.getElementById('switchLink');
  if (sw) sw.style.display = 'none';
  var list = roles.filter(function(r){ return EV_PAGES[r]; });
  if (list.length < 2) return;
  if (!document.getElementById('evTabsCss')){
    var st = document.createElement('style'); st.id = 'evTabsCss';
    st.textContent = '.evtabs{display:flex;gap:6px;overflow-x:auto;margin:0 0 14px}' +
      '.evtabs a{flex:0 0 auto;padding:8px 14px;border-radius:20px;background:#e8eaf6;color:#1a237e;text-decoration:none;font-size:14px;font-weight:600}' +
      '.evtabs a.on{background:#1a237e;color:#fff}';
    document.head.appendChild(st);
  }
  var bar = document.createElement('div'); bar.className = 'evtabs';
  list.forEach(function(r){
    var a = document.createElement('a');
    a.textContent = EV_LABELS[r]; a.href = EV_PAGES[r];
    if (r === current) a.className = 'on';
    bar.appendChild(a);
  });
  var w = document.querySelector('.wrap');
  w.insertBefore(bar, w.children[1] || null);
}