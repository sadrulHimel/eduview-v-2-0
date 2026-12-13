function initBottomNav(role, current){
  if (!document.getElementById('evNavCss')){
    var st = document.createElement('style'); st.id = 'evNavCss';
    st.textContent = '.evnav{position:fixed;left:0;right:0;bottom:0;background:#fff;border-top:1px solid #e0e3f0;display:flex;justify-content:center;z-index:50}' +
      '.evnav a{flex:1;max-width:160px;text-align:center;padding:8px 0;text-decoration:none;color:#777;font-size:12px;font-weight:600}' +
      '.evnav a.on{color:#1a237e}.evnav span{display:block;font-size:20px}';
    document.head.appendChild(st);
  }
    var items = [
    {k:'home', label:'Home', icon:'\uD83C\uDFE0', href: EV_PAGES[role]},
    {k:'teachers', label:'Teachers', icon:'\uD83D\uDC65', href:'teachers.html'},
    {k:'classes', label:'Classes', icon:'\uD83C\uDFEB', href:'classes.html'},
    {k:'subjects', label:'Subjects', icon:'\uD83D\uDCDA', href:'subjects.html'}
  ];
  if (role === 'vp' || role === 'principal') items.push({k:'report', label:'Report', icon:'\uD83D\uDCCA', href:'report.html'});
  var bar = document.createElement('div'); bar.className = 'evnav';
  items.forEach(function(i){
    var a = document.createElement('a'); a.href = i.href;
    if (i.k === current) a.className = 'on';
    var s = document.createElement('span'); s.textContent = i.icon; a.appendChild(s);
    a.appendChild(document.createTextNode(i.label));
    bar.appendChild(a);
  });
  document.body.appendChild(bar);
  document.body.style.paddingBottom = '70px';
}