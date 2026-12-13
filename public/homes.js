/* homes.js - the home page of every management role, in the v1 look */
var HOME_CFG = {
  superadmin: {actions:[['\uD83D\uDEE1\uFE0F','Admin Management','administration.html'],['\uD83D\uDCCB','Activity Log','log.html'],['\uD83D\uDCCA','Report','report.html',1],['\u2699\uFE0F','Settings','settings.html']], approvals:false, apply:false, modules:true},
  coordinator:{actions:[['\uD83D\uDC69\u200D\uD83C\uDFEB','Add Teacher','teachers.html'],['\uD83C\uDFEB','Add Class','classes.html'],['\uD83D\uDCDA','Assign Subjects','subjects.html',1],['\uD83D\uDC65','Teachers','teachers.html']], approvals:true, apply:true},
  principal:  {actions:[['\uD83D\uDC65','Teachers','teachers.html'],['\uD83C\uDFEB','Classes','classes.html'],['\uD83D\uDCCA','Report','report.html',1],['\uD83D\uDCDA','Subjects','subjects.html']], approvals:true, apply:false}
};

function initHome(role){
  EV.init({page:'home', allowed:[role], ready:function(c){
    if (role === 'vp' || role === 'coordinator' || role === 'principal') buildHomeVC(c); else buildHome(c, HOME_CFG[role]);
  }});
}

function buildHome(ctx, cfg){
  var esc = EV.esc, app = document.getElementById('app');
  var f = (ctx.schoolDoc.features || {}), diaryOn = f.diary !== false, leaveOn = f.leave !== false, resultsOn = f.results === true;
  var now = new Date(), hr = now.getHours();
  var greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  var first = (ctx.staff.name || '').split(' ')[0] || 'there';
  var today = now.getFullYear() + '-' + ('0' + (now.getMonth() + 1)).slice(-2) + '-' + ('0' + now.getDate()).slice(-2);
  var dateStr = now.toLocaleDateString('en-US', {weekday:'long', month:'long', day:'numeric', year:'numeric'});

  var h = '<div class="welcome-strip" style="background:linear-gradient(135deg,var(--navy),var(--accent))">' +
    '<div class="welcome-greeting">' + greet + ', ' + esc(first) + ' \uD83D\uDC4B</div>' +
    '<div class="welcome-date">' + esc(dateStr) + ' &middot; ' + esc(EV.LABELS[ctx.role]) + '</div></div>';
  h += '<div class="qa-grid">' + cfg.actions.map(function(a){
    return '<button class="qa' + (a[3] ? ' primary' : '') + '" onclick="location.href=\'' + a[2] + '\'">' + a[0] + ' ' + a[1] + '</button>';
  }).join('') + '</div>';
  if (cfg.modules) h += '<div class="card" style="cursor:pointer" onclick="location.href=\'settings.html\'"><div class="card-title" style="margin-bottom:8px">Modules</div>' +
    '<span class="mod-pill ' + (diaryOn ? 'mod-on' : 'mod-off') + '">Digital Diary ' + (diaryOn ? 'ON' : 'OFF') + '</span>' +
    '<span class="mod-pill ' + (leaveOn ? 'mod-on' : 'mod-off') + '">Leave ' + (leaveOn ? 'ON' : 'OFF') + '</span>' +
    '<span class="mod-pill ' + (resultsOn ? 'mod-on' : 'mod-off') + '">Results ' + (resultsOn ? 'ON' : 'OFF') + '</span></div>' +
    '<button class="wide-btn" onclick="location.href=\'results-admin.html\'">\uD83D\uDCDD Results</button>';
  h += '<div class="sec-title" style="margin-top:4px">Summary</div><div class="metrics">' +
    '<div class="metric" onclick="location.href=\'classes.html\'"><div class="metric-icon">\uD83C\uDFEB</div><div class="metric-val" id="mClasses">&mdash;</div><div class="metric-lbl">Classes &rsaquo;</div></div>' +
    '<div class="metric" onclick="location.href=\'teachers.html\'"><div class="metric-icon">\uD83D\uDC69\u200D\uD83C\uDFEB</div><div class="metric-val" id="mTeachers">&mdash;</div><div class="metric-lbl">Teachers &rsaquo;</div></div>' +
    '<div class="metric" onclick="location.href=\'subjects.html\'"><div class="metric-icon">\uD83D\uDCDA</div><div class="metric-val" id="mSubjects">&mdash;</div><div class="metric-lbl">Subjects &rsaquo;</div></div>' +
    '<div class="metric"><div class="metric-icon">\uD83D\uDCD3</div><div class="metric-val" id="mDiary">&mdash;</div><div class="metric-lbl">Diary Today</div></div></div>';
  if (diaryOn) h += '<div id="diaryBlocks"></div>';
  if (cfg.approvals && leaveOn) h += '<div class="sec-title">Leave approvals</div><div class="legacy" id="approvalBox"></div>';
  if (cfg.apply && leaveOn) h += '<div class="sec-title">My leave</div><div class="legacy" id="leaveBox"></div>';
  app.innerHTML = h;

  if (cfg.approvals && leaveOn) initApprovals('approvalBox', ctx.user, ctx.staff, ctx.role);
  if (cfg.apply && leaveOn) initLeaveApply('leaveBox', ctx.user, ctx.staff, ctx.role);

  function safe(p){ return p.catch(function(){ return null; }); }
  var wingClassIds = [];
  if (ctx.isCoord) ctx.myWings.forEach(function(w){ wingClassIds = wingClassIds.concat(w.classIds || []); });
  var myWingIds = ctx.myWings.map(function(w){ return w.id; });
  Promise.all([
    safe(ctx.get('classes')), safe(ctx.get('subjects')), safe(ctx.get('staff')),
    diaryOn ? safe(ctx.get('assignments')) : Promise.resolve(null),
    diaryOn ? safe(ctx.get('offerings')) : Promise.resolve(null),
    diaryOn ? safe(ctx.school.collection('diary').where('date', '==', today).get()) : Promise.resolve(null)
  ]).then(function(r){
    var classes = r[0], subjects = r[1], staff = r[2], assigns = r[3], offers = r[4], snap = r[5];
    function inScope(cid){ return !ctx.isCoord || wingClassIds.indexOf(cid) > -1; }
    if (classes) document.getElementById('mClasses').textContent = classes.filter(function(c){ return inScope(c.id); }).length;
    if (subjects) document.getElementById('mSubjects').textContent = subjects.length;
    if (staff){
      document.getElementById('mTeachers').textContent = staff.filter(function(s){
        return s.active && (s.roles || []).indexOf('teacher') > -1 && (!ctx.isCoord || myWingIds.indexOf(s.wingId) > -1);
      }).length;
    }
    if (!diaryOn || !assigns) return;
    var entries = []; if (snap) snap.forEach(function(d){ entries.push(d.data()); });
    document.getElementById('mDiary').textContent = snap ? entries.length : '\u2014';
    var scoped = assigns.filter(function(a){ return inScope(a.classId); });
    var done = {}; entries.forEach(function(e){ done[e.assignmentId] = 1; });
    var submitted = scoped.filter(function(a){ return done[a.id]; }).length, pending = scoped.length - submitted;
    var b = '<div class="sec-title">Today\'s Submissions</div><div class="card"><div class="subm" onclick="location.href=\'report.html\'">' +
      '<div><div class="subm-n" style="color:#43a047">' + submitted + '</div><div class="subm-l">Submitted</div></div>' +
      '<div><div class="subm-n" style="color:var(--warning)">' + pending + '</div><div class="subm-l">Pending</div></div></div></div>';
    var cover = {}; (offers || []).forEach(function(o){
      if (!inScope(o.classId)) return;
      if (!assigns.some(function(a){ return a.sectionId === o.sectionId && a.subjectId === o.subjectId; })) cover[o.id] = 1;
    });
    var unassigned = Object.keys(cover).length;
    if (offers && unassigned) b += '<div class="warn" onclick="location.href=\'teachers.html\'"><div style="font-size:22px">\u26A0\uFE0F</div><div>' +
      '<div class="warn-t">' + unassigned + ' subject(s) have no teacher assigned</div><div class="warn-s">Tap to assign teachers &rarr;</div></div></div>';
    var perClass = {};
    scoped.forEach(function(a){
      var k = perClass[a.classId] = perClass[a.classId] || {name: a.className, total: 0, done: 0};
      k.total++; if (done[a.id]) k.done++;
    });
    var rows = Object.keys(perClass).map(function(k){ return perClass[k]; }).sort(function(a,b){ return a.name.localeCompare(b.name, undefined, {numeric:true}); });
    if (rows.length){
      b += '<div class="sec-title">Class coverage today</div>' + rows.map(function(k){
        return '<div class="cov"><div class="cov-top"><span>' + esc(k.name) + '</span><span>' + k.done + '/' + k.total + '</span></div>' +
          '<div class="cov-bar"><div class="cov-fill" style="width:' + (k.total ? Math.round(k.done / k.total * 100) : 0) + '%"></div></div></div>';
      }).join('');
    }
    document.getElementById('diaryBlocks').innerHTML = b;
  });
}


/* ---- VP, Coordinator and Principal home (v1 admin look) ---- */
function buildHomeVC(ctx){
  var esc = EV.esc, app = document.getElementById('app');
  var f = ctx.schoolDoc.features || {}, diaryOn = f.diary !== false, leaveOn = f.leave !== false;
  var now = new Date(), hr = now.getHours();
  var greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  var first = (ctx.staff.name || '').split(' ')[0] || 'there';
  var today = lqIso(now);
  var dateStr = now.toLocaleDateString('en-US', {weekday:'long', month:'long', day:'numeric', year:'numeric'});
  var isTeacher = ctx.roles.indexOf('teacher') > -1;
  var wingClassIds = [];
  if (ctx.isCoord) ctx.myWings.forEach(function(w){ wingClassIds = wingClassIds.concat(w.classIds || []); });
  function inScope(cid){ return !ctx.isCoord || wingClassIds.indexOf(cid) > -1; }

  var h = '<div class="welcome-strip" style="background:linear-gradient(135deg,var(--navy),var(--accent))">' +
    '<div class="welcome-greeting">' + greet + ', ' + esc(first) + ' \uD83D\uDC4B</div>' +
    '<div class="welcome-date">' + esc(dateStr) + ' &middot; ' + esc(EV.LABELS[ctx.role]) + (ctx.isCoord && ctx.myWings.length ? ' &middot; ' + esc(ctx.myWings.map(function(w){ return w.name; }).join(', ')) : '') + '</div></div>';
  var isPrincipal = ctx.role === 'principal';
  var firstBtn = isPrincipal
    ? '<button class="qa" onclick="location.href=\'teachers.html\'">\uD83D\uDC65 Teachers</button>'
    : '<button class="qa" onclick="location.href=\'teachers.html\'">\uD83D\uDC69\u200D\uD83C\uDFEB Add Teacher</button>';
  var lastBtn = isPrincipal
    ? '<button class="qa" onclick="location.href=\'report.html#diary\'">\uD83D\uDCD3 Diary</button>'
  : '<button class="qa" onclick="location.href=\'apply-leave.html\'">\uD83D\uDCDD Apply Leave</button>';
  h += '<div class="qa-grid">' + firstBtn +
    '<button class="qa primary" onclick="location.href=\'report.html\'">\uD83D\uDCCA Report</button>' +
    '<button class="qa" style="position:relative" onclick="location.href=\'leave-requests.html\'">\uD83D\uDCE5 Leave Requests<span class="badge" id="lrBadge" style="display:none"></span></button>' +
    lastBtn + '</div>';
  if (isTeacher) h += '<button class="wide-btn" onclick="location.href=\'teacher.html\'">\uD83D\uDCD3 Input Diary</button>';
  if (ctx.isCoord && !ctx.myWings.length) h += '<div class="card hint-text">You are not assigned to a wing yet. Ask the Vice Principal or Super Admin to add you as a coordinator.</div>';
  if (leaveOn) h += '<div class="sec-title">Leave Requests</div><div id="lrBox"></div>' +
    '<div class="see-more"><button onclick="location.href=\'leave-requests.html\'">See more &rsaquo;</button></div>';

  h += '<div class="sec-title">Summary</div><div class="metrics">' +
    '<div class="metric" onclick="location.href=\'report.html#diary\'"><div class="metric-icon">\uD83D\uDCD3</div><div class="metric-val" id="mDiary">&mdash;</div><div class="metric-lbl">Diary Today &rsaquo;</div></div>' +
    '<div class="metric" onclick="location.href=\'report.html#leave\'"><div class="metric-icon">\uD83C\uDFD6\uFE0F</div><div class="metric-val" id="mLeave">&mdash;</div><div class="metric-lbl">Teachers on Leave &rsaquo;</div></div>' +
    '<div class="metric" onclick="location.href=\'subjects.html\'"><div class="metric-icon">\uD83D\uDCDA</div><div class="metric-val" id="mSubjects">&mdash;</div><div class="metric-lbl">Subjects &rsaquo;</div></div>' +
    '<div class="metric" onclick="location.href=\'classes.html\'"><div class="metric-icon">\uD83C\uDFEB</div><div class="metric-val" id="mClasses">&mdash;</div><div class="metric-lbl">Classes &rsaquo;</div></div></div>';
  if (diaryOn) h += '<div id="diaryBlocks"></div>';
  app.innerHTML = h;

  if (leaveOn){
    initLeaveRequests('lrBox', ctx, {mode:'home', limit:3, onData:function(all){
      var who = {};
      all.forEach(function(x){ if (lqPassedMe(x, ctx.role) && lqCoversToday(x, today)) who[x.applicantUid] = 1; });
      document.getElementById('mLeave').textContent = Object.keys(who).length;
      var waiting = all.filter(function(x){ return x.status === 'pending' && x.currentRole === ctx.role && x.applicantUid !== ctx.user.uid; }).length;
      var bd = document.getElementById('lrBadge');
      if (bd){ bd.textContent = waiting > 99 ? '99+' : waiting; bd.style.display = waiting ? 'flex' : 'none'; }
    }});
  }

  function safe(p){ return p.catch(function(){ return null; }); }
  Promise.all([
    safe(ctx.get('classes')), safe(ctx.get('subjects')),
    diaryOn ? safe(ctx.get('assignments')) : Promise.resolve(null),
    diaryOn ? safe(ctx.get('offerings')) : Promise.resolve(null),
    diaryOn ? safe(ctx.school.collection('diary').where('date', '==', today).get()) : Promise.resolve(null)
  ]).then(function(r){
    var classes = r[0], subjects = r[1], assigns = r[2], offers = r[3], snap = r[4];
    if (classes) document.getElementById('mClasses').textContent = classes.filter(function(c){ return inScope(c.id); }).length;
    if (subjects) document.getElementById('mSubjects').textContent = subjects.length;
    if (!diaryOn || !assigns) return;
    var entries = []; if (snap) snap.forEach(function(d){ var e = d.data(); if (inScope(e.classId)) entries.push(e); });
    document.getElementById('mDiary').textContent = snap ? entries.length : '\u2014';
    var scoped = assigns.filter(function(a){ return inScope(a.classId); });
    var done = {}; entries.forEach(function(e){ done[e.assignmentId] = 1; });
    var submitted = scoped.filter(function(a){ return done[a.id]; }).length, pending = scoped.length - submitted;
    var b = '<div class="sec-title">Today\'s Submissions</div><div class="card"><div class="subm" onclick="location.href=\'report.html#diary\'">' +
      '<div><div class="subm-n" style="color:#43a047">' + submitted + '</div><div class="subm-l">Submitted</div></div>' +
      '<div><div class="subm-n" style="color:var(--warning)">' + pending + '</div><div class="subm-l">Pending</div></div></div></div>';
    var unassigned = (offers || []).filter(function(o){
      return inScope(o.classId) && !assigns.some(function(a){ return a.sectionId === o.sectionId && a.subjectId === o.subjectId; });
    }).length;
    if (unassigned) b += '<div class="warn" onclick="location.href=\'teachers.html\'"><div style="font-size:22px">\u26A0\uFE0F</div><div>' +
      '<div class="warn-t">' + unassigned + ' subject(s) have no teacher assigned</div><div class="warn-s">Tap to assign teachers &rarr;</div></div></div>';
    var perClass = {};
    scoped.forEach(function(a){
      var k = perClass[a.classId] = perClass[a.classId] || {name: a.className, total: 0, done: 0};
      k.total++; if (done[a.id]) k.done++;
    });
    var rows = Object.keys(perClass).map(function(k){ return perClass[k]; }).sort(function(a, c){ return a.name.localeCompare(c.name, undefined, {numeric:true}); });
    if (rows.length) b += '<div class="sec-title">Class coverage today</div>' + rows.map(function(k){
      return '<div class="cov"><div class="cov-top"><span>' + esc(k.name) + '</span><span>' + k.done + '/' + k.total + '</span></div>' +
        '<div class="cov-bar"><div class="cov-fill" style="width:' + (k.total ? Math.round(k.done / k.total * 100) : 0) + '%"></div></div></div>';
    }).join('');
    document.getElementById('diaryBlocks').innerHTML = b;
  });
}