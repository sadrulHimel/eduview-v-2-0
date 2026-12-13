/* diary-report.js - Report > Diary: filters, Search (summary + teacher ranking + first 10 rows), Download CSV (all rows) */
function initDiaryReport(boxId, opts){
  var wingIds = opts && opts.wingIds, esc = EV.esc, box = document.getElementById(boxId);
  var school = firebase.firestore().collection('schools').doc(SCHOOL_ID);
  var C = [], S = [], U = [], T = [], A = [], rows = [];
  function q(id){ return document.getElementById(id); }
  function iso(d){ return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function byName(a, b){ return (a.name || '').localeCompare(b.name || '', undefined, {numeric: true}); }
  function list(snap){ var a = []; snap.forEach(function(d){ var x = d.data(); x.id = d.id; a.push(x); }); return a; }

  school.get().then(function(sd){
    if (((sd.data() || {}).features || {}).diary === false){ box.innerHTML = '<div class="card">The Digital Diary module is turned off.</div>'; return; }
    box.innerHTML = '<div class="card hint-text">Loading filters...</div>';
    return Promise.all(['classes', 'sections', 'subjects', 'staff', 'assignments', 'wings'].map(function(c){ return school.collection(c).get().then(list); })).then(function(r){
      var cids = null;
      if (wingIds){ cids = []; r[5].forEach(function(w){ if (wingIds.indexOf(w.id) > -1) cids = cids.concat(w.classIds || []); }); }
      C = r[0].filter(function(c){ return !cids || cids.indexOf(c.id) > -1; }).sort(byName);
      var ok = {}; C.forEach(function(c){ ok[c.id] = 1; });
      S = r[1].filter(function(s){ return ok[s.classId]; }).sort(byName);
      U = r[2].sort(byName);
      T = r[3].filter(function(x){ return x.active && (x.roles || []).indexOf('teacher') > -1 && (!wingIds || wingIds.indexOf(x.wingId) > -1); }).sort(byName);
      var tids = {}; T.forEach(function(t){ tids[t.id] = 1; });
      A = r[4].filter(function(a){ return ok[a.classId] && (!wingIds || tids[a.teacherUid]); });
      build();
    });
  }).catch(function(e){ box.innerHTML = '<div class="card">Error: ' + esc(e.code || e.message) + '</div>'; });

  function opt(arr, label){ return '<option value="">' + label + '</option>' + arr.map(function(x){ return '<option value="' + x.id + '">' + esc(x.name) + '</option>'; }).join(''); }
  function build(){
    var to = new Date(), from = new Date(); from.setDate(from.getDate() - 6);
    box.innerHTML = '<div class="card">' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px"><div><div class="flabel">From Date</div><input type="date" id="drFrom" class="filter-date" value="' + iso(from) + '"></div>' +
      '<div><div class="flabel">To Date</div><input type="date" id="drTo" class="filter-date" value="' + iso(to) + '"></div></div>' +
      '<div style="margin-bottom:10px"><div class="flabel">Class</div><select id="drClass" class="filter-select">' + opt(C, 'All Classes') + '</select></div>' +
      '<div style="margin-bottom:10px"><div class="flabel">Section</div><select id="drSection" class="filter-select"><option value="">All Sections</option></select></div>' +
      '<div style="margin-bottom:10px"><div class="flabel">Subject</div><select id="drSubject" class="filter-select">' + opt(U, 'All Subjects') + '</select></div>' +
      '<div style="margin-bottom:12px"><div class="flabel">Teacher</div><select id="drTeacher" class="filter-select">' + opt(T, 'All Teachers') + '</select></div>' +
      '<button class="btn-primary full" id="drGo">\uD83D\uDD0D Search</button>' +
      '<button class="btn-csv" id="drCsv">\u2B07\uFE0F Download CSV</button></div><div id="drOut"></div>';
    q('drClass').onchange = function(){
      var c = q('drClass').value;
      q('drSection').innerHTML = opt(S.filter(function(s){ return !c || s.classId === c; }), 'All Sections');
    };
    q('drGo').onclick = function(){ run(false); };
    q('drCsv').onclick = function(){ run(true); };
  }

  function run(download){
    var f = q('drFrom').value, t = q('drTo').value;
    if (!f || !t) return EV.toast('Select the date range', 'error');
    if (f > t) return EV.toast('From must be before To', 'error');
    var cls = q('drClass').value, sec = q('drSection').value, sub = q('drSubject').value, tea = q('drTeacher').value;
    q('drOut').innerHTML = '<div class="empty"><div class="empty-icon">\u23F3</div><div class="empty-text">Searching...</div></div>';
    var ok = {}; C.forEach(function(c){ ok[c.id] = 1; }); var tids = {}; T.forEach(function(x){ tids[x.id] = 1; });
    school.collection('diary').where('date', '>=', f).where('date', '<=', t).get().then(function(snap){
      rows = [];
      snap.forEach(function(d){
        var x = d.data();
        if (!ok[x.classId]) return;
        if (wingIds && !tids[x.teacherUid]) return;
        if (cls && x.classId !== cls) return; if (sec && x.sectionId !== sec) return;
        if (sub && x.subjectId !== sub) return; if (tea && x.teacherUid !== tea) return;
        rows.push(x);
      });
      rows.sort(function(a, b){ return (b.date || '').localeCompare(a.date || '') || (a.className || '').localeCompare(b.className || '', undefined, {numeric: true}); });
      render(f, t, {cls: cls, sec: sec, sub: sub, tea: tea});
      if (download) downloadCsv(f, t);
    }).catch(function(e){ q('drOut').innerHTML = '<div class="card">Search failed: ' + esc(e.code || e.message) + '</div>'; });
  }

  function render(f, t, flt){
    var today = iso(new Date()), last = t < today ? t : today, days = 0, d = new Date(f + 'T00:00:00'), end = new Date(last + 'T00:00:00');
    while (d <= end){ var wd = d.getDay(); if (wd !== 5 && wd !== 6) days++; d.setDate(d.getDate() + 1); }
    var mine = A.filter(function(a){ return (!flt.cls || a.classId === flt.cls) && (!flt.sec || a.sectionId === flt.sec) && (!flt.sub || a.subjectId === flt.sub) && (!flt.tea || a.teacherUid === flt.tea); });
    var sub = rows.filter(function(x){ return !x.noClass; }), nc = rows.length - sub.length;
    var pending = Math.max(0, mine.length * days - rows.length);
    var h = '<div class="metrics">' +
      tile('\u2705', sub.length, 'Submitted') + tile('\u23F3', pending, 'Pending') + tile('\uD83D\uDEAB', nc, 'No Class') + tile('\uD83D\uDCC5', days, 'Working days') + '</div>';
    var stats = {};
    T.forEach(function(x){ if (!flt.tea || x.id === flt.tea) stats[x.id] = {name: x.name, email: x.email, n: 0, nc: 0}; });
    rows.forEach(function(x){ var s = stats[x.teacherUid] = stats[x.teacherUid] || {name: x.teacherName || 'Unknown', email: '', n: 0, nc: 0}; if (x.noClass) s.nc++; else s.n++; });
    var rank = Object.keys(stats).map(function(k){ return stats[k]; }).sort(function(a, b){ return b.n - a.n; });
    h += '<div class="sec-title">\uD83C\uDFC6 Teacher Submission Ranking</div>';
    var medal = ['\uD83E\uDD47', '\uD83E\uDD48', '\uD83E\uDD49'], bg = ['#ffd54f', '#e0e0e0', '#ffccbc'], top = rank.length ? rank[0].n : 0;
    h += rank.slice(0, 10).map(function(s, i){
      var pct = top ? Math.round(s.n / top * 100) : 0;
      return '<div class="card" style="margin-bottom:8px;padding:10px 14px"><div style="display:flex;align-items:center;gap:10px">' +
        '<div style="width:26px;height:26px;border-radius:50%;background:' + (i < 3 ? bg[i] : 'var(--input-bg)') + ';display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;flex-shrink:0">' + (i < 3 ? medal[i] : i + 1) + '</div>' +
        '<div style="flex:1;min-width:0"><div style="font-size:14px;font-weight:600">' + esc(s.name) + '</div></div>' +
        '<div style="text-align:right"><b style="font-size:17px;color:var(--navy)">' + s.n + '</b><div style="font-size:10px;color:var(--muted)">entries</div></div>' +
        (s.nc ? '<div style="text-align:right;margin-left:6px"><b style="color:var(--error)">' + s.nc + '</b><div style="font-size:10px;color:var(--muted)">no class</div></div>' : '') + '</div>' +
        '<div style="margin-top:6px;background:var(--border);border-radius:99px;height:4px;overflow:hidden"><div style="height:100%;background:var(--navy);width:' + pct + '%"></div></div></div>';
    }).join('') || '<div class="card hint-text">No teachers found.</div>';
    if (rank.length > 10) h += '<div class="hint-text" style="text-align:center;margin-bottom:6px">Top 10 of ' + rank.length + ' teachers</div>';
    h += '<div class="sec-title">Entries</div>';
    if (!rows.length) h += '<div class="empty"><div class="empty-icon">\uD83D\uDCD3</div><div class="empty-text">No entries found</div></div>';
    else {
      h += '<div class="hint-text" style="margin-bottom:8px">Showing ' + Math.min(10, rows.length) + ' of ' + rows.length + (rows.length > 10 ? ' entries. Press Download CSV for all.' : ' entries.') + '</div>';
      h += rows.slice(0, 10).map(function(e){
        return '<div class="entry-item"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px"><div>' +
          '<div style="font-size:15px;font-weight:700;color:var(--navy)">' + esc(e.className) + (e.sectionName ? ' \u2014 ' + esc(e.sectionName) : '') + '</div>' +
          '<div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.04em">' + esc(e.subjectName) + ' \u00B7 ' + esc(e.teacherName) + '</div></div>' +
          '<div style="text-align:right"><span class="pill pill-blue">' + esc(e.date) + '</span>' + (e.noClass ? '<br/><span class="pill pill-red" style="margin-top:3px;display:inline-block">No Class</span>' : '') + '</div></div>' +
          (e.noClass ? '<div style="font-size:12px;color:var(--error)">\uD83D\uDCCC ' + esc(e.noClassReason || '') + '</div>' :
            '<div style="margin-top:6px"><div class="diary-label cw">\uD83D\uDCD6 Classwork</div><div class="entry-content">' + esc(e.classwork || '\u2014') + '</div></div>' +
            '<div style="margin-top:6px"><div class="diary-label hw">\uD83D\uDCDD Homework</div><div class="entry-content">' + esc(e.homework || '\u2014') + '</div></div>') + '</div>';
      }).join('');
    }
    q('drOut').innerHTML = h;
  }
  function tile(icon, val, label){ return '<div class="metric"><div class="metric-icon">' + icon + '</div><div class="metric-val">' + val + '</div><div class="metric-lbl">' + label + '</div></div>'; }
  function csvCell(v){ v = (v === undefined || v === null) ? '' : String(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }
  function downloadCsv(f, t){
    if (!rows.length){ EV.toast('No data for this filter', 'error'); return; }
    var head = ['Date', 'Class', 'Section', 'Subject', 'Teacher', 'Classwork', 'Homework', 'No Class', 'Reason', 'Time'];
    var body = rows.map(function(e){
      return [e.date, e.className, e.sectionName, e.subjectName, e.teacherName, (e.classwork || '').replace(/\n/g, ' '), (e.homework || '').replace(/\n/g, ' '),
        e.noClass ? 'Yes' : 'No', e.noClassReason || '', (e.timestamp && e.timestamp.toDate) ? e.timestamp.toDate().toLocaleString() : ''];
    });
    var csv = [head].concat(body).map(function(r){ return r.map(csvCell).join(','); }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], {type: 'text/csv;charset=utf-8'}));
    a.download = 'diary_' + f + '_to_' + t + '.csv'; document.body.appendChild(a); a.click(); document.body.removeChild(a);
    EV.toast('CSV downloaded (' + rows.length + ' entries)', 'success');
  }
}