/* leave-report.js - Report > Leave: date range + teacher filters, Search (summary + first 10 rows + leaderboard), Download CSV (all rows) */
function lrWhen(x){
  if (x.startTime) return x.startDate + ', ' + x.startTime + (x.endTime ? '-' + x.endTime : '');
  if (x.halfSession) return x.startDate + ' (' + x.halfSession + ')';
  return x.startDate + (x.endDate && x.endDate !== x.startDate ? ' to ' + x.endDate : '');
}
/* how many days of this leave fall inside the chosen date range (Friday and Saturday never count) */
function lrDaysIn(x, kind, from, to){
  if (kind === 'early' || kind === 'short') return (x.startDate >= from && x.startDate <= to) ? 1 : 0;
  if (kind === 'half') return (x.startDate >= from && x.startDate <= to && LC.workingDays(x.startDate, x.startDate)) ? 0.5 : 0;
  var end = x.endDate || x.startDate, s = x.startDate > from ? x.startDate : from, e = end < to ? end : to;
  return e < s ? 0 : LC.workingDays(s, e);
}

function initLeaveReport(boxId, opts){
  var wingIds = opts && opts.wingIds, esc = EV.esc, box = document.getElementById(boxId);
  var school = firebase.firestore().collection('schools').doc(SCHOOL_ID);
  var L = [], staff = [], wings = {}, types = [], people = {}, recs = [], board = [], totals = null;
  function q(id){ return document.getElementById(id); }
  function iso(d){ return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function round(n){ return Math.round(n * 100) / 100; }

  school.get().then(function(sd){
    if (((sd.data() || {}).features || {}).leave === false){ box.innerHTML = '<div class="card">Leave Management is turned off.</div>'; return; }
    box.innerHTML = '<div class="card hint-text">Loading...</div>';
    var col = school.collection('leaves');
    var leavesP = wingIds ? Promise.all(wingIds.map(function(w){ return col.where('wingId', '==', w).where('status', '==', 'approved').get(); }))
      : col.where('status', '==', 'approved').get().then(function(s){ return [s]; });
    return Promise.all([leavesP, school.collection('staff').get(), school.collection('wings').get(), school.collection('leaveTypes').get().catch(function(){ return null; })]).then(function(r){
      r[0].forEach(function(snap){ snap.forEach(function(d){ L.push(d.data()); }); });
      r[1].forEach(function(d){ var x = d.data(); x.id = d.id; staff.push(x); });
      r[2].forEach(function(d){ wings[d.id] = d.data().name; });
      if (r[3]) r[3].forEach(function(d){ var x = d.data(); x.id = d.id; types.push(x); });
      build();
    });
  }).catch(function(e){ box.innerHTML = '<div class="card">Error: ' + esc(e.code || e.message) + '</div>'; });

  function build(){
    staff.forEach(function(s){
      if (!s.active || (s.roles || []).indexOf('teacher') < 0) return;
      if (wingIds && wingIds.indexOf(s.wingId) < 0) return;
      people[s.id] = {name: s.name, wing: wings[s.wingId] || ''};
    });
    L.forEach(function(x){
      if (!people[x.applicantUid] && !wingIds){
        var s = staff.filter(function(z){ return z.id === x.applicantUid; })[0];
        people[x.applicantUid] = {name: x.applicantName, wing: s ? (wings[s.wingId] || '') : ''};
      }
    });
    var now = new Date(), start = new Date(now.getFullYear(), 0, 1);
    box.innerHTML = '<div class="card">' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px"><div><div class="flabel">From Date</div><input type="date" id="lrFrom" class="filter-date" value="' + iso(start) + '"></div>' +
      '<div><div class="flabel">To Date</div><input type="date" id="lrTo" class="filter-date" value="' + iso(now) + '"></div></div>' +
      '<div style="margin-bottom:12px"><div class="flabel">Teacher</div><select id="lrTeacher" class="filter-select"><option value="">All Teachers</option>' +
      Object.keys(people).sort(function(a, b){ return people[a].name.localeCompare(people[b].name); }).map(function(u){ return '<option value="' + u + '">' + esc(people[u].name) + '</option>'; }).join('') + '</select></div>' +
      '<button class="btn-primary full" id="lrGo">\uD83D\uDD0D Search</button><button class="btn-csv" id="lrCsv">\u2B07\uFE0F Download CSV</button></div><div id="lrOut"></div>';
    q('lrGo').onclick = function(){ run(false); };
    q('lrCsv').onclick = function(){ run(true); };
  }

  function run(download){
    var from = q('lrFrom').value, to = q('lrTo').value, tea = q('lrTeacher').value;
    if (!from || !to) return EV.toast('Select the date range', 'error');
    if (from > to) return EV.toast('From must be before To', 'error');
    var tm = LC.typeMap(types), every = 3;
    Object.keys(tm).forEach(function(k){ if (tm[k].kind === 'early') every = +tm[k].convertEvery || 3; });
    recs = []; var per = {};
    L.forEach(function(x){
      if (tea && x.applicantUid !== tea) return;
      var t = tm[x.type], kind = t ? t.kind : 'days', d = lrDaysIn(x, kind, from, to);
      if (!d) return;
      recs.push({x: x, name: t ? t.name : x.type, kind: kind, days: d});
      var p = per[x.applicantUid] = per[x.applicantUid] || {name: (people[x.applicantUid] || {}).name || x.applicantName, wing: (people[x.applicantUid] || {}).wing || '', days: 0, early: 0};
      if (kind === 'early') p.early += 1; else p.days += d;
    });
    board = Object.keys(per).map(function(k){ var p = per[k]; p.groups = Math.floor(p.early / every); p.total = round(p.days + p.groups); return p; })
      .sort(function(a, b){ return b.total - a.total || a.name.localeCompare(b.name); });
    recs.sort(function(a, b){ return b.x.startDate.localeCompare(a.x.startDate); });
    totals = {apps: recs.length, days: round(board.reduce(function(s, p){ return s + p.total; }, 0)), teachers: board.length, early: board.reduce(function(s, p){ return s + p.early; }, 0), every: every, from: from, to: to};
    render();
    if (download) downloadCsv();
  }

  function tile(icon, val, label){ return '<div class="metric"><div class="metric-icon">' + icon + '</div><div class="metric-val">' + val + '</div><div class="metric-lbl">' + label + '</div></div>'; }
  function render(){
    var h = '<div class="metrics">' + tile('\uD83D\uDCC4', totals.apps, 'Approved leaves') + tile('\uD83D\uDCC5', totals.days, 'Total leave days') +
      tile('\uD83D\uDC69\u200D\uD83C\uDFEB', totals.teachers, 'Teachers on leave') + tile('\u23F0', totals.early, 'Early leaves') + '</div>';
    h += '<div class="sec-title">Approved leaves</div>';
    if (!recs.length) h += '<div class="empty"><div class="empty-icon">\uD83C\uDFD6\uFE0F</div><div class="empty-text">No approved leave in this range</div></div>';
    else {
      h += '<div class="hint-text" style="margin-bottom:8px">Showing ' + Math.min(10, recs.length) + ' of ' + recs.length + (recs.length > 10 ? '. Press Download CSV for all.' : '.') + '</div>';
      h += recs.slice(0, 10).map(function(r){
        var x = r.x, reason = x.reason || '';
        return '<div class="card" style="margin-bottom:8px;padding:12px 14px"><div class="list-row" style="padding:0;border:none"><div class="row-info" style="overflow:visible">' +
          '<div class="row-name">' + esc(x.applicantName) + '</div><div class="row-sub">' + esc(r.name) + ' &middot; ' + esc(lrWhen(x)) + '</div></div>' +
          '<span class="pill pill-green">' + ((r.kind === 'early' || r.kind === 'short') ? '1 time' : r.days + ' day' + (r.days === 1 ? '' : 's')) + '</span></div>' +
          (reason ? '<div style="font-size:12px;color:var(--muted);margin-top:6px">' + esc(reason.length > 90 ? reason.substring(0, 90) + '...' : reason) + '</div>' : '') + '</div>';
      }).join('');
    }
    h += '<div class="sec-title">\uD83C\uDFC6 Teacher Leave Leaderboard</div><div class="hint-text" style="margin-bottom:8px">Most leave taken in this range. Every ' + totals.every + ' Early Leaves count as 1 day.</div>';
    var medal = ['\uD83E\uDD47', '\uD83E\uDD48', '\uD83E\uDD49'], bg = ['#ffd54f', '#e0e0e0', '#ffccbc'], top = board.length ? board[0].total : 0;
    h += board.slice(0, 10).map(function(p, i){
      var pct = top ? Math.round(p.total / top * 100) : 0;
      return '<div class="card" style="margin-bottom:8px;padding:10px 14px"><div style="display:flex;align-items:center;gap:10px">' +
        '<div style="width:26px;height:26px;border-radius:50%;background:' + (i < 3 ? bg[i] : 'var(--input-bg)') + ';display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;flex-shrink:0">' + (i < 3 ? medal[i] : i + 1) + '</div>' +
        '<div style="flex:1;min-width:0"><div style="font-size:14px;font-weight:600">' + esc(p.name) + '</div><div style="font-size:11px;color:var(--muted)">' + esc(p.wing) + '</div></div>' +
        '<div style="text-align:right"><b style="font-size:17px;color:var(--navy)">' + p.total + '</b><div style="font-size:10px;color:var(--muted)">days</div></div></div>' +
        '<div style="margin-top:6px;background:var(--border);border-radius:99px;height:4px;overflow:hidden"><div style="height:100%;background:var(--navy);width:' + pct + '%"></div></div></div>';
    }).join('') || '<div class="card hint-text">No leave to rank.</div>';
    if (board.length > 10) h += '<div class="hint-text" style="text-align:center">Top 10 of ' + board.length + ' teachers. The CSV has everyone.</div>';
    q('lrOut').innerHTML = h;
  }

  function csvCell(v){ v = (v === undefined || v === null) ? '' : String(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }
  function downloadCsv(){
    if (!recs.length){ EV.toast('No leave in this range', 'error'); return; }
    var rows = [['Approved leave report ' + totals.from + ' to ' + totals.to], [], ['Leaderboard'], ['Rank', 'Teacher', 'Wing', 'Leave days (not early)', 'Early leaves', 'Early groups of ' + totals.every, 'Total days']];
    board.forEach(function(p, i){ rows.push([i + 1, p.name, p.wing, p.days, p.early, p.groups, p.total]); });
    rows.push([], ['Details'], ['Teacher', 'Leave type', 'From', 'To', 'Days in range', 'Session / time', 'Reason']);
    recs.forEach(function(r){ var x = r.x; rows.push([x.applicantName, r.name, x.startDate, x.endDate || x.startDate, r.days, x.halfSession || (x.startTime ? x.startTime + (x.endTime ? '-' + x.endTime : '') : ''), x.reason || '']); });
    var csv = rows.map(function(r){ return r.map(csvCell).join(','); }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], {type: 'text/csv;charset=utf-8'}));
    a.download = 'leave_' + totals.from + '_to_' + totals.to + '.csv'; document.body.appendChild(a); a.click(); document.body.removeChild(a);
    EV.toast('CSV downloaded (' + recs.length + ' leaves)', 'success');
  }
}