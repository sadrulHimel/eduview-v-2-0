/* results-teacher.js - marks entry built from exam components + attendance */
function initResultsTeacher(){
  EV.init({page:'results-teacher', allowed:['teacher','superadmin','vp'], ready: buildResultsTeacher});
}

function buildResultsTeacher(ctx){
  var esc = EV.esc, app = document.getElementById('app');
  if ((ctx.schoolDoc.features || {}).results !== true){
    app.innerHTML = '<div class="card"><div class="card-title">Results is OFF</div>' +
      '<div class="hint-text" style="margin-top:8px">Ask the Super Admin to turn it on.</div></div>';
    return;
  }

  var isAdmin = ctx.roles.indexOf('superadmin') > -1 || ctx.roles.indexOf('vp') > -1;
  if (isAdmin) rsAddBack();
  var TS = firebase.firestore.FieldValue.serverTimestamp, DEL = firebase.firestore.FieldValue.delete;
  var exams = [], students = [], cache = {}, attCache = {}, dirty = {}, curList = [], mine = [], CT = {}, CB = {list: {}, map: {}};
  function takes(roll){
    var cb = CB.list[CB.map[roll]];
    return !cb || cb.subjects.indexOf(S.subKey) > -1;
  }
  var S = {examId: '', subKey: '', section: '', col: ''};

  function examOf(){ return exams.filter(function(e){ return e.id === S.examId; })[0]; }
  function subOf(){
    var e = examOf();
    return e ? (e.subjects || []).filter(function(s){ return s.key === S.subKey; })[0] : null;
  }
  /* Class attendance: ONLY the class teacher of this section can enter it.
     VP, coordinators and admins cannot enter or change it. */
  function isClassTeacher(){
    var e = examOf();
    if (!e || !S.section) return false;
    var c = CT[(e.batch || '') + '__' + S.section];
    return !!c && c.uid === ctx.user.uid;
  }
  function attLocked(){
    var e = examOf();
    return !isAdmin && !!e && (e.components || []).some(function(c){ return c.type === 'attendance' && c.locked; });
  }

  /* tabs: one per entry box of each active component, then attendance, then total */
  function colsOf(){
    var e = examOf(), s = subOf(), c = [];
    if (!e || !s) return c;
    rsPartsForExam(e, s).parts.forEach(function(p){
      if (p.type === 'carry') return;
      var pm = parseFloat(p.pass);
      rsItems(p).forEach(function(it){
        c.push({k: it.key, label: it.label, max: it.full, kind: 'mark',
                pass: (p.type === 'single' && pm > 0) ? pm : null, locked: !!p.locked && !isAdmin});
      });
    });
    if (rsAttWeight(e) > 0){
      c.push({k: '__att', label: 'Attendance', max: 100, kind: 'att', locked: attLocked()});
      if (isClassTeacher()) c.push({k: '__cls', label: 'Class attendance', max: 100, kind: 'cls', locked: attLocked()});
    }
    c.push({k: '__tot', label: 'Total', kind: 'tot'});
    return c;
  }

  function docId(roll){ return S.examId + '_' + S.subKey + '_' + roll; }
  function dk(cur, roll){
    return cur.kind === 'cls' ? 'cls|' + S.examId + '|' + roll : cur.kind + '|' + S.examId + '|' + S.subKey + '|' + cur.k + '|' + roll;
  }
  function saved(cur, roll){
    if (cur.kind === 'cls'){ var a = attCache[roll]; return a === undefined ? null : a; }
    var m = cache[docId(roll)], key = cur.kind === 'att' ? 'att' : cur.k;
    return (m && m.scores && m.scores[key] !== undefined) ? m.scores[key] : null;
  }
  function failText(cur, raw){
    if (cur.pass === null || cur.pass === undefined) return '';
    var p = rsParseEntry(raw, cur.max);
    if (!p.ok) return '';
    return (p.value === '' ? 0 : p.value) < cur.pass ? 'Fail' : '';
  }

  /* marks of one student as the teacher sees them now (saved + unsaved) */
  function effScores(roll){
    var m = cache[docId(roll)], o = {}, k;
    if (m && m.scores) for (k in m.scores) o[k] = m.scores[k];
    Object.keys(dirty).forEach(function(key){
      var d = dirty[key];
      if (d.roll !== roll || d.kind === 'cls' || d.subKey !== S.subKey || d.bad) return;
      var f = d.kind === 'att' ? 'att' : d.col;
      if (d.val === null) delete o[f]; else o[f] = d.val;
    });
    return o;
  }
  function effAtt(roll){
    var d = dirty['cls|' + S.examId + '|' + roll];
    if (d && !d.bad && d.val !== null) return d.val;
    return attCache[roll];
  }

  /* ---------- screen ---------- */
  function drawShell(){
    var open = exams.filter(function(e){ return !e.archived && e.active !== false && (isAdmin || e.open); });
    var h = '<div class="card">';
    if (!open.length) h += '<div class="hint-text" style="margin-bottom:10px">No exam is open for marks entry right now.</div>';
    if (!isAdmin && !mine.length) h += '<div class="hint-text" style="margin-bottom:10px;color:var(--warning)">No subject has been assigned to you for marks entry yet. Please ask the admin.</div>';
    h += '<div class="field"><label>Exam</label><select id="rtExam"><option value="">Select exam</option>' +
      open.map(function(e){
        return '<option value="' + esc(e.id) + '"' + (e.id === S.examId ? ' selected' : '') + '>' + esc(e.name) + (e.open ? '' : ' (locked)') + '</option>';
      }).join('') + '</select></div>' +
      '<div class="field"><label>Subject</label><select id="rtSub"></select></div>' +
      '<div class="field"><label>Section</label><select id="rtSec"></select></div>' +
      '<button class="btn-csv" id="rtCsv">\u2B07\uFE0F Download marks (CSV)</button></div>' +
      '<div id="rtBody"><div class="hint-text">Choose exam, subject and section.</div></div>';
    app.innerHTML = h;
    fillSubjects(); fillSections();

    document.getElementById('rtExam').onchange = function(){
      S.examId = this.value; S.subKey = ''; S.col = '';
      fillSubjects(); fillSections(); refresh();
    };
    document.getElementById('rtSub').onchange = function(){ S.subKey = this.value; S.col = ''; fillSections(); refresh(); };
    document.getElementById('rtSec').onchange = function(){ S.section = this.value; refresh(); };
    document.getElementById('rtCsv').onclick = downloadCsv;
  }

  function myCovers(subKey, section){
    var e = examOf();
    return mine.some(function(a){
      return (!subKey || a.subjectKey === subKey) && (!section || a.sectionName === section) && (!e || !e.batch || a.batch === e.batch);
    });
  }

  function fillSubjects(){
    var e = examOf();
    var subs = e ? (e.subjects || []).filter(function(s){ return isAdmin || myCovers(s.key, ''); }) : [];
    document.getElementById('rtSub').innerHTML = '<option value="">Select subject</option>' +
      subs.map(function(s){
        return '<option value="' + esc(s.key) + '"' + (s.key === S.subKey ? ' selected' : '') + '>' + esc(s.label) + '</option>';
      }).join('');
  }

  function fillSections(){
    var e = examOf(), secs = {};
    students.forEach(function(s){
      if (s.sectionName && (!e || !e.batch || s.batch === e.batch) && (isAdmin || myCovers(S.subKey, s.sectionName))) secs[s.sectionName] = 1;
    });
    var keys = Object.keys(secs).sort();
    if (keys.indexOf(S.section) < 0) S.section = '';
    document.getElementById('rtSec').innerHTML = '<option value="">Select section</option>' +
      keys.map(function(k){ return '<option' + (k === S.section ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join('');
  }

  function refresh(){
    var body = document.getElementById('rtBody');
    if (!S.examId || !S.subKey || !S.section){
      body.innerHTML = '<div class="hint-text">Choose exam, subject and section.</div>';
      return;
    }
    body.innerHTML = '<div class="hint-text">Loading...</div>';
    loadMarks().then(drawList).catch(function(e){
      body.innerHTML = '<div class="card"><div class="hint-text">Could not load: ' + esc(e.code || e.message) + '</div></div>';
    });
  }

  function loadMarks(){
    var q = ctx.school.collection('marks').where('examId', '==', S.examId).where('subjectKey', '==', S.subKey);
    if (!isAdmin) q = q.where('teacherUid', '==', ctx.user.uid);
    return Promise.all([q.get(), ctx.school.collection('attendance').where('examId', '==', S.examId).get()]).then(function(r){
      r[0].forEach(function(d){ cache[d.id] = d.data(); });
      r[1].forEach(function(d){ var a = d.data(); attCache[a.roll] = a.pct; });
    });
  }

  function drawList(){
    var body = document.getElementById('rtBody'), e = examOf(), cols = colsOf();
    if (!cols.length) return;
    var cur = cols.filter(function(c){ return c.k === S.col; })[0];
    if (!cur){ cur = cols[0]; S.col = cur.k; }
     curList = students.filter(function(s){
      return s.sectionName === S.section && (!e.batch || s.batch === e.batch) && takes(s.roll);
    }).sort(function(a, b){ return a.roll.localeCompare(b.roll, undefined, {numeric: true}); });
    var tabs = '<div class="rtabs">' + cols.map(function(c){
      return '<button data-col="' + c.k + '" class="' + (c.k === S.col ? 'on' : '') + '">' + esc(c.label) + '</button>';
    }).join('') + '</div>';

    if (cur.kind === 'tot'){
      body.innerHTML = tabs + totalHtml();
      bindTabs(body);
      return;
    }

    var note = '';
    if (cur.locked) note = 'This part is locked. Ask the admin to unlock it.';
    else if (cur.kind === 'att') note = 'Attendance for your subject. Leave blank to use the class attendance (grey). Class attendance itself is entered only by the class teacher.';
    else if (cur.kind === 'cls') note = 'CLASS TEACHER ONLY. Only the class teacher of this section can enter or change this. VP, coordinators and admins cannot. It is used for all subjects unless a subject teacher changes it.';
    else note = 'Leave blank for absent (counts 0). Type 0 for zero marks.';

    var h = tabs + '<div class="card"><div class="card-head"><div class="card-title">' + esc(cur.label) + ' &middot; ' +
      (cur.kind === 'mark' ? 'full marks ' + cur.max : 'percent') + (cur.pass ? ' &middot; pass ' + cur.pass : '') + '</div>' +
      '<span class="hint-text" id="rtInfo"></span></div><div class="hint-text" style="margin-bottom:8px">' + esc(note) + '</div>';
    if (!curList.length) h += '<div class="hint-text">No students in this section.</div>';
    curList.forEach(function(s){
      var d = dirty[dk(cur, s.roll)], sv = saved(cur, s.roll);
      var val = d ? d.raw : (sv === null ? '' : sv);
      var ph = cur.kind === 'att' ? (attCache[s.roll] !== undefined ? attCache[s.roll] : '') : (cur.kind === 'mark' ? 'AB' : '');
      h += '<div class="list-row"><div class="row-info"><div class="row-name">' + esc(s.name) + '</div>' +
        '<div class="row-sub">' + esc(s.roll) + ' <span class="rtFail" data-roll="' + esc(s.roll) + '" style="color:var(--error);font-weight:700">' + failText(cur, val) + '</span></div></div>' +
        '<input class="rtIn" type="text" inputmode="decimal" data-roll="' + esc(s.roll) + '" value="' + esc(val) + '" placeholder="' + esc(ph) + '"' + (cur.locked ? ' disabled' : '') + ' ' +
        'style="width:84px;padding:9px 8px;text-align:center;border-radius:10px;border:1.5px solid ' + (d && d.bad ? 'var(--error)' : 'var(--border)') + ';background:var(--input-bg);font-family:inherit;font-size:15px;font-weight:600"></div>';
    });
    h += '</div><div style="position:sticky;bottom:calc(var(--bottom-nav-h) + 8px);z-index:50">' +
      '<button class="btn-primary full" id="rtSave">Save marks</button></div>';
    body.innerHTML = h;
    bindTabs(body);

    body.oninput = function(ev){
      var el = ev.target;
      if (!el.classList.contains('rtIn')) return;
      var roll = el.getAttribute('data-roll'), raw = el.value.trim(), key = dk(cur, roll), sv = saved(cur, roll);
      var p = rsParseEntry(raw, cur.max), bad = !p.ok, val = (!p.ok || p.value === '') ? null : p.value;
      el.style.borderColor = bad ? 'var(--error)' : 'var(--border)';
      var f = body.querySelector('.rtFail[data-roll="' + roll + '"]');
      if (f) f.textContent = failText(cur, raw);
      if (cur.kind === 'cls' && raw === '') delete dirty[key];
      else if (!bad && val === sv) delete dirty[key];
      else dirty[key] = {kind: cur.kind, examId: S.examId, subKey: S.subKey, col: cur.k, roll: roll, val: val, raw: raw, bad: bad};
      updateBar();
    };
    document.getElementById('rtSave').onclick = save;
    updateBar();
  }

  function bindTabs(body){
    Array.prototype.forEach.call(body.querySelectorAll('.rtabs button'), function(b){
      b.onclick = function(){ S.col = b.getAttribute('data-col'); drawList(); };
    });
  }

  function totalHtml(){
    var e = examOf(), s = subOf(), st = rsPartsForExam(e, s);
    var carry = st.parts.some(function(p){ return p.type === 'carry'; });
    var h = '<div class="card"><div class="card-head"><div class="card-title">Subject total (out of 100)</div></div>' +
      '<div class="hint-text" style="margin-bottom:8px">Calculated from the marks above' + (carry ? '. Marks carried from another exam are added on the report card, not here' : '') + '.</div>';
    curList.forEach(function(stu){
      var r = rsCalcSubject(e, s, effScores(stu.roll), {attDefault: effAtt(stu.roll)});
      h += '<div class="list-row"><div class="row-info"><div class="row-name">' + esc(stu.name) + '</div><div class="row-sub">' + esc(stu.roll) + '</div></div>' +
        (r.failedPart ? '<span class="pill pill-red">Fail</span> ' : '') + '<b style="min-width:36px;text-align:right">' + r.totalRounded + '</b></div>';
    });
    return h + '</div>';
  }

  function updateBar(){
    var n = Object.keys(dirty).length, filled = 0, cols = colsOf();
    var cur = cols.filter(function(c){ return c.k === S.col; })[0];
    if (cur) curList.forEach(function(s){
      var d = dirty[dk(cur, s.roll)];
      if (d ? d.val !== null : saved(cur, s.roll) !== null) filled++;
    });
    var info = document.getElementById('rtInfo'); if (info) info.textContent = filled + ' / ' + curList.length + ' entered';
    var b = document.getElementById('rtSave');
    if (b){ b.textContent = n ? 'Save marks (' + n + ' changed)' : 'Save marks'; b.disabled = !n; b.style.opacity = n ? 1 : .5; }
  }

  /* ---------- save ---------- */
  function save(){
    var keys = Object.keys(dirty);
    if (!keys.length) return;
    if (keys.some(function(k){ return dirty[k].bad; })){ EV.toast('Some entries are invalid or above the maximum', 'error'); return; }

    var byDoc = {}, jobs = [];
    keys.forEach(function(k){
      var d = dirty[k];
      if (d.kind === 'cls'){
        if (d.val !== null) jobs.push({col: 'attendance', id: d.examId + '_' + d.roll,
          data: {examId: d.examId, roll: d.roll, pct: d.val, teacherUid: ctx.user.uid, updatedAt: TS()}, merge: false});
        return;
      }
      var id = d.examId + '_' + d.subKey + '_' + d.roll;
      var o = byDoc[id] = byDoc[id] || {examId: d.examId, subKey: d.subKey, roll: d.roll, scores: {}};
      o.scores[d.kind === 'att' ? 'att' : d.col] = d.val;
    });
    Object.keys(byDoc).forEach(function(id){
      var o = byDoc[id], ex = cache[id], sc = {}, any = false;
      Object.keys(o.scores).forEach(function(c){
        var v = o.scores[c];
        if (v === null){ if (ex){ sc[c] = DEL(); any = true; } }
        else { sc[c] = v; any = true; }
      });
      if (!any) return;
      jobs.push({col: 'marks', id: id, merge: true, data: {examId: o.examId, subjectKey: o.subKey, roll: o.roll,
        teacherUid: isAdmin ? (ex ? ex.teacherUid : ctx.user.uid) : ctx.user.uid, scores: sc, updatedAt: TS()}});
    });
    if (!jobs.length){ dirty = {}; drawList(); return; }

    var i = 0, btn = document.getElementById('rtSave');
    btn.disabled = true;
    function next(){
      if (i >= jobs.length) return Promise.resolve();
      var b = ctx.db.batch();
      jobs.slice(i, i + 2).forEach(function(j){
        var ref = ctx.school.collection(j.col).doc(j.id);
        if (j.merge) b.set(ref, j.data, {merge: true}); else b.set(ref, j.data);
      });
      i += 2;
      btn.textContent = 'Saving ' + Math.min(i, jobs.length) + ' / ' + jobs.length + '...';
      return b.commit().then(next);
    }
    next().then(function(){
      dirty = {};
      EV.toast('Saved', 'success');
      return loadMarks();
    }).then(drawList).catch(function(e){
      btn.disabled = false; btn.textContent = 'Save marks';
      EV.toast('Save failed: ' + (e.code || e.message), 'error');
    });
  }

  /* ---------- CSV download ---------- */
  function cell(v){
    v = (v === undefined || v === null) ? '' : String(v);
    return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  function downloadCsv(){
    var e = examOf();
    if (!e){ EV.toast('Select an exam first', 'error'); return; }
    var cols = [], seen = {};
    (e.subjects || []).forEach(function(es){
      rsPartsForExam(e, es).parts.forEach(function(p){
        if (p.type === 'carry') return;
        rsItems(p).forEach(function(it){ if (!seen[it.key]){ seen[it.key] = 1; cols.push(it); } });
      });
    });
    var q = ctx.school.collection('marks').where('examId', '==', S.examId);
    if (!isAdmin) q = q.where('teacherUid', '==', ctx.user.uid);
    q.get().then(function(snap){
      var byRoll = {}, label = {}, rows = [];
      students.forEach(function(s){ byRoll[s.roll] = s; });
      (e.subjects || []).forEach(function(s){ label[s.key] = s.label; });
      snap.forEach(function(d){
        var m = d.data(), st = byRoll[m.roll] || {}, sc = m.scores || {};
        rows.push([m.roll, st.name || '', st.sectionName || '', label[m.subjectKey] || m.subjectKey]
          .concat(cols.map(function(c){ return sc[c.key]; })).concat([sc.att]));
      });
      if (!rows.length){ EV.toast('No marks entered yet', 'error'); return; }
      rows.sort(function(a, b){ return a[3].localeCompare(b[3]) || a[0].localeCompare(b[0], undefined, {numeric: true}); });
      var head = ['Roll', 'Name', 'Section', 'Subject'].concat(cols.map(function(c){ return c.label; })).concat(['Attendance']);
      var csv = '\uFEFF' + [head].concat(rows).map(function(r){ return r.map(cell).join(','); }).join('\r\n');
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
      a.download = 'marks_' + e.name.replace(/[^\w-]+/g, '_') + '_' + new Date().toISOString().slice(0, 10) + '.csv';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
    }).catch(function(err){ EV.toast('Download failed: ' + (err.code || err.message), 'error'); });
  }

  /* ---------- start ---------- */
  Promise.all([ctx.school.collection('exams').get(), ctx.school.collection('students').get(),
    ctx.school.collection('resultsAssign').where('teacherUid', '==', ctx.user.uid).get(),
    ctx.school.collection('resultsConfig').doc('classTeachers').get(),
    ctx.school.collection('resultsConfig').doc('combos').get(),
    ctx.school.collection('resultsConfig').doc('studentCombo').get()]).then(function(r){
    r[2].forEach(function(d){ mine.push(d.data()); });
    r[0].forEach(function(d){ var x = d.data(); x.id = d.id; exams.push(x); });
    exams.sort(function(a, b){ return (a.name || '').localeCompare(b.name || ''); });
    r[1].forEach(function(d){ students.push(d.data()); });
    CT = r[3].exists ? (r[3].data().map || {}) : {};
    (r[4].exists ? (r[4].data().list || []) : []).forEach(function(c){ CB.list[c.id] = c; });
    CB.map = r[5].exists ? (r[5].data().map || {}) : {};
    drawShell();
  }).catch(function(e){
    app.innerHTML = '<div class="card"><div class="card-title">Could not load</div><div class="hint-text">' + esc(e.code || e.message) + '</div></div>';
  });
}