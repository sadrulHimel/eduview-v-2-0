/* results-exams.js - Results module, Step 2: exams (marks setup) + grade scale */

/* Starting values for a new exam. All numbers can be changed per exam in the editor. */
var RS_SUBJECTS = [
  {key:'Bangla',       label:'Bangla 1st Paper',              cq:70, mcq:30, practical:0},
  {key:'English',      label:'English 1st Paper',             cq:70, mcq:30, practical:0},
  {key:'Physics',      label:'Physics 1st Paper',             cq:50, mcq:25, practical:25},
  {key:'Chemistry',    label:'Chemistry 1st Paper',           cq:50, mcq:25, practical:25},
  {key:'ICT',          label:'ICT',                           cq:50, mcq:25, practical:25},
  {key:'Higher Maths', label:'Higher Mathematics 1st Paper',  cq:50, mcq:25, practical:25},
  {key:'Biology',      label:'Biology 1st Paper',             cq:50, mcq:25, practical:25},
  {key:'ED',           label:'Engineering Drawing 1st Paper', cq:50, mcq:0,  practical:50},
  {key:'Psychology',   label:'Psychology 1st Paper',          cq:50, mcq:25, practical:25}
];
var RS_DEF_GRADES = [
  {letter:'A+', min:80, gp:5}, {letter:'A', min:70, gp:4}, {letter:'A-', min:60, gp:3.5},
  {letter:'B', min:50, gp:3}, {letter:'C', min:40, gp:2}, {letter:'F', min:0, gp:0}
];

function initResultsExams(){
  EV.init({page:'results-exams', allowed:['superadmin','vp'], ready: buildResultsExams});
}

function buildResultsExams(ctx){
  var esc = EV.esc, app = document.getElementById('app');
  var on = (ctx.schoolDoc.features || {}).results === true;
  if (!on){
    app.innerHTML = '<div class="card"><div class="card-title">Results is OFF</div>' +
      '<div class="hint-text" style="margin:8px 0 12px">Turn it on from the Results page first.</div>' +
      '<button class="btn-primary full" onclick="location.href=\'results-admin.html\'">Go to Results</button></div>';
    return;
  }

  var exams = [], gradeDraft = [], gradesSaved = false, archivedList = [];
  var TS = firebase.firestore.FieldValue.serverTimestamp;

  function log(action, targetId, summary){
    return ctx.school.collection('auditLog').add({
      at: TS(), actorUid: ctx.user.uid, actorName: ctx.staff.name || '', actorRole: ctx.role,
      module: 'results', action: action, targetType: 'exam', targetId: targetId, summary: summary
    }).catch(function(){});
  }
  function num(v, d){ var n = parseFloat(v); return isNaN(n) ? d : n; }

  function load(){
    return Promise.all([
      ctx.school.collection('exams').get(),
      ctx.school.collection('resultsConfig').doc('grades').get(),
      ctx.school.collection('resultsConfig').doc('subjects').get()
    ]).then(function(r){
      var sd = r[2].exists ? (r[2].data().list || []) : [];
      if (sd.length){
        RS_SUBJECTS.length = 0;
        sd.forEach(function(s){ RS_SUBJECTS.push({key: s.key, label: s.label, cq: s.cq, mcq: s.mcq, practical: s.practical, active: s.active !== false}); });
      }
      exams = [];
      r[0].forEach(function(d){ var x = d.data(); x.id = d.id; exams.push(x); });
      exams.sort(function(a, b){ return (a.name || '').localeCompare(b.name || ''); });
      archivedList = exams.filter(function(x){ return x.archived; });
      exams = exams.filter(function(x){ return !x.archived; });
      var g = r[1].exists ? (r[1].data().scale || []) : [];
      gradesSaved = g.length > 0;
      gradeDraft = (g.length ? g : RS_DEF_GRADES).map(function(x){ return {letter: x.letter, min: x.min, gp: x.gp}; });
    });
  }

  /* ---------------- main screen ---------------- */
  function syncGrades(){
    Array.prototype.forEach.call(document.querySelectorAll('.rsG'), function(el){
      var i = +el.getAttribute('data-i'), f = el.getAttribute('data-f');
      if (!gradeDraft[i]) return;
      gradeDraft[i][f] = (f === 'letter') ? el.value : el.value;
    });
  }

  function draw(){
    var h = '<a class="hint-text" href="results-admin.html" style="display:block;margin-bottom:10px">&lsaquo; Results</a>';

    h += '<div class="card"><div class="card-head"><div class="card-title">Exams</div><button class="btn-sm" id="rsNew">+ New exam</button></div>';
    if (!exams.length) h += '<div class="empty"><div class="empty-icon">\uD83D\uDCDD</div><div class="empty-text">No exams yet</div></div>';
    exams.forEach(function(x){
        var sub = [x.batch ? 'Batch ' + x.batch : '', 'Exam ' + x.examWeight + '% + Quiz ' + x.quizWeight + '%',
                 'Final ' + (x.finalCarry === undefined ? 100 : x.finalCarry) + '%', x.attWeight ? 'Attendance ' + x.attWeight + '%' : '', (x.subjects || []).length + ' subjects']
          .filter(Boolean).join(' \u00B7 ');
      h += '<div class="list-row"><div class="row-info"><div class="row-name">' + esc(x.name) + '</div><div class="row-sub">' + esc(sub) + '</div></div>' +
        (x.active === false ? '<span class="pill pill-grey">Inactive</span> ' : '') +
        '<span class="pill ' + (x.open ? 'pill-green' : 'pill-grey') + '">' + (x.open ? 'Open' : 'Locked') + '</span>' +
      '<div class="row-actions">' +
        '<button class="act-btn btn-edit" data-a="edit" data-id="' + x.id + '">\u270F\uFE0F</button>' +
        '<button class="act-btn btn-dup" data-a="lock" data-id="' + x.id + '">' + (x.open ? '\uD83D\uDD12' : '\uD83D\uDD13') + '</button>' +
        '<button class="act-btn btn-dup" data-a="dup" data-id="' + x.id + '">\uD83D\uDCCB</button>' +
        '<button class="act-btn btn-edit" data-a="comp" data-id="' + x.id + '">\u2699\uFE0F</button>' +
        '<button class="act-btn btn-del" data-a="del" data-id="' + x.id + '">\uD83D\uDDC4\uFE0F</button></div></div>';
      });
    h += '<div class="hint-text" style="margin-top:10px">Teachers can enter marks only while an exam is <b>Open</b>. Lock it when entry is finished.</div>';
    var tot = {};
    exams.forEach(function(x){ var k = x.batch || '-'; tot[k] = (tot[k] || 0) + (x.finalCarry === undefined ? 100 : x.finalCarry); });
    Object.keys(tot).forEach(function(k){
      h += '<div class="hint-text" style="margin-top:6px;color:' + (tot[k] === 100 ? '#2e7d32' : 'var(--warning)') + '">Final result total' +
        (k === '-' ? '' : ' (batch ' + esc(k) + ')') + ': ' + tot[k] + '% ' + (tot[k] === 100 ? '\u2713' : '(should be 100 if you build a combined final result)') + '</div>';
    });
    h += '</div>';
    if (archivedList.length){
      h += '<div class="card"><div class="card-head"><div class="card-title">Archived exams</div></div>' +
        archivedList.map(function(x){
          return '<div class="list-row"><div class="row-info"><div class="row-name">' + esc(x.name) + '</div></div><button class="btn-sm" data-restore="' + x.id + '">Restore</button></div>';
        }).join('') + '<div class="hint-text" style="margin-top:8px">Marks of archived exams are kept.</div></div>';
    }
    h += '<div class="card"><div class="card-head"><div class="card-title">Grade scale</div></div>' +
    '<div class="hint-text" style="margin-bottom:10px">' + (gradesSaved ? '' : 'Default scale, not saved yet. ') +
      'A student gets the grade of the highest row whose "From" marks they reach.</div>' +
      '<div class="list-row" style="gap:6px;font-size:11px;color:var(--muted)"><div style="width:64px">Grade</div><div style="flex:1">From marks</div><div style="flex:1">Grade point</div><div style="width:28px"></div></div>';
    var cs = 'padding:9px 8px;text-align:center;border-radius:8px;border:1.5px solid var(--border);background:var(--input-bg);font-family:inherit;font-size:14px;width:100%';
    gradeDraft.forEach(function(g, i){
      h += '<div class="list-row" style="gap:6px"><div style="width:64px"><input class="rsG" data-i="' + i + '" data-f="letter" value="' + esc(g.letter) + '" style="' + cs + '"></div>' +
        '<div style="flex:1"><input class="rsG" type="number" inputmode="decimal" data-i="' + i + '" data-f="min" value="' + esc(g.min) + '" style="' + cs + '"></div>' +
        '<div style="flex:1"><input class="rsG" type="number" inputmode="decimal" data-i="' + i + '" data-f="gp" value="' + esc(g.gp) + '" style="' + cs + '"></div>' +
        '<button class="act-btn btn-del" data-gdel="' + i + '">\u2715</button></div>';
    });
    h += '<div style="display:flex;gap:8px;margin-top:12px"><button class="btn-secondary" id="rsGAdd" style="flex:1">+ Row</button>' +
      '<button class="btn-primary" id="rsGSave" style="flex:1">Save grade scale</button></div></div>';

    h += '<div class="modal-overlay" id="rsModal"><div class="modal" id="rsModalBody"></div></div>';
    app.innerHTML = h;

    document.getElementById('rsModal').addEventListener('click', function(e){ if (e.target.id === 'rsModal') EV.closeModal('rsModal'); });
    document.getElementById('rsNew').onclick = function(){ openEditor(null); };
    Array.prototype.forEach.call(document.querySelectorAll('[data-restore]'), function(b){
      b.onclick = function(){ restoreExam(b.getAttribute('data-restore')); };
    });

    Array.prototype.forEach.call(document.querySelectorAll('.act-btn[data-a]'), function(b){
      b.onclick = function(){
        var x = exams.filter(function(e){ return e.id === b.getAttribute('data-id'); })[0];
        var a = b.getAttribute('data-a');
        if (a === 'edit') openEditor(x);
        else if (a === 'lock') toggleOpen(x);
        else if (a === 'del') archiveExam(x);
        else if (a === 'dup') dupExam(x);
        else if (a === 'comp') location.href = 'results-components.html?exam=' + x.id;
      };
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-gdel]'), function(b){
      b.onclick = function(){ syncGrades(); gradeDraft.splice(+b.getAttribute('data-gdel'), 1); draw(); };
    });
    document.getElementById('rsGAdd').onclick = function(){ syncGrades(); gradeDraft.push({letter: '', min: '', gp: ''}); draw(); };
    document.getElementById('rsGSave').onclick = saveGrades;
  }

  /* ---------------- actions ---------------- */
  function toggleOpen(x){
    var next = !x.open;
    ctx.school.collection('exams').doc(x.id).update({open: next, updatedAt: TS()}).then(function(){
      log('update', x.id, (next ? 'Opened' : 'Locked') + ' exam "' + x.name + '"');
      EV.toast(x.name + (next ? ' is open for marks entry' : ' is locked'), 'success');
      return load();
    }).then(draw).catch(function(e){ EV.toast('Failed: ' + (e.code || e.message), 'error'); });
  }

  function removeExam(x){
    EV.confirm('Delete "' + x.name + '"?', 'Marks already entered for this exam will no longer be reachable. This cannot be undone.', 'Delete', function(){
      ctx.school.collection('exams').doc(x.id).delete().then(function(){
        log('remove', x.id, 'Deleted exam "' + x.name + '"');
        EV.toast('Exam deleted', 'success');
        return load();
      }).then(draw).catch(function(e){ EV.toast('Failed: ' + (e.code || e.message), 'error'); });
    });
  }

  function archiveExam(x){
    EV.confirm('Archive "' + x.name + '"?', 'The exam is hidden. All marks entered by teachers are kept, and you can restore it any time.', 'Archive', function(){
      ctx.school.collection('exams').doc(x.id).update({archived: true, open: false, updatedAt: TS()}).then(function(){
        log('update', x.id, 'Archived exam "' + x.name + '"');
        EV.toast('Exam archived. Marks are kept.', 'success');
        return load();
      }).then(draw).catch(function(e){ EV.toast('Failed: ' + (e.code || e.message), 'error'); });
    });
  }

  function restoreExam(id){
    ctx.school.collection('exams').doc(id).update({archived: false, updatedAt: TS()}).then(function(){
      log('update', id, 'Restored exam');
      EV.toast('Exam restored', 'success');
      return load();
    }).then(draw).catch(function(e){ EV.toast('Failed: ' + (e.code || e.message), 'error'); });
  }

  function dupExam(x){
    var d = {}, k, ref = ctx.school.collection('exams').doc();
    for (k in x) if (k !== 'id') d[k] = x[k];
    d.name = x.name + ' (copy)'; d.open = false; d.archived = false; d.createdAt = TS(); d.updatedAt = TS();
    ref.set(d).then(function(){
      log('create', ref.id, 'Duplicated exam "' + x.name + '" (setup only, no marks)');
      EV.toast('Duplicated (locked). Marks are not copied.', 'success');
      return load();
    }).then(draw).catch(function(e){ EV.toast('Failed: ' + (e.code || e.message), 'error'); });
  }

  function saveGrades(){
  syncGrades();
    var out = [], hasZero = false, seen = {}, ok = true;
    gradeDraft.forEach(function(g){
      var letter = String(g.letter || '').trim(), min = parseFloat(g.min), gp = parseFloat(g.gp);
      if (!letter || isNaN(min) || isNaN(gp) || min < 0 || min > 100 || gp < 0){ ok = false; return; }
      if (seen[min]){ ok = false; return; }
      seen[min] = 1; if (min === 0) hasZero = true;
      out.push({letter: letter, min: min, gp: gp});
    });
    if (!ok || out.length < 2){ EV.toast('Check the rows: grade, From marks (0-100, no repeats) and grade point are needed', 'error'); return; }
    if (!hasZero){ EV.toast('One row must start from 0 (the fail grade)', 'error'); return; }
    out.sort(function(a, b){ return b.min - a.min; });
    ctx.school.collection('resultsConfig').doc('grades').set({scale: out, updatedAt: TS()}).then(function(){
      log('update', 'grades', 'Saved grade scale (' + out.length + ' rows)');
      EV.toast('Grade scale saved', 'success');
      return load();
    }).then(draw).catch(function(e){ EV.toast('Failed: ' + (e.code || e.message), 'error'); });
  }

  /* ---------------- exam editor ---------------- */
  function openEditor(x){
    var isNew = !x;
    x = x || {name: '', title: '', batch: '', examWeight: 80, finalCarry: 100, open: true, subjects: null};
    if (x.finalCarry === undefined) x.finalCarry = 100;
    var have = {}; (x.subjects || []).forEach(function(s){ have[s.key] = s; });
    var SUBS = RS_SUBJECTS.filter(function(s){ return s.active !== false || have[s.key]; });
    var ns = 'width:100%;padding:8px 2px;text-align:center;border-radius:8px;border:1.5px solid var(--border);background:var(--input-bg);font-family:inherit;font-size:13px';

    var b = '<div class="modal-handle"></div><div class="modal-title">' + (isNew ? 'New exam' : 'Edit exam') + '</div>' +
      '<div class="field"><label>Exam name</label><input id="rsName" value="' + esc(x.name) + '" placeholder="e.g. Pre Test"></div>' +
      '<div class="field"><label>Title printed on the report card</label><input id="rsTitle" value="' + esc(x.title) + '" placeholder="e.g. Pre - Test Examination - 2026"></div>' +
      '<div class="field"><label>Batch</label><input id="rsBatchE" value="' + esc(x.batch) + '" placeholder="e.g. 2028"></div>' +
       '<div class="field"><label>Written exam share (%) of the total marks</label><input id="rsWeight" type="number" inputmode="decimal" value="' + esc(x.examWeight) + '">' +
      '<div class="hint-text" style="margin-top:6px" id="rsQuizHint"></div></div>' +
      '<div class="field"><label>This exam carries (%) in the final result</label><input id="rsCarry" type="number" inputmode="decimal" value="' + esc(x.finalCarry) + '">' +
           '<div class="hint-text" style="margin-top:6px">Example: Half Yearly 40 + Year Final 60 = 100. Use 100 if this exam is reported alone.</div></div>' +
      '<div class="field"><label>Attendance marks (%) of each subject total</label><input id="rsAtt" type="number" inputmode="decimal" value="' + esc(x.attWeight || 0) + '">' +
      '<div class="hint-text" style="margin-top:6px">0 = no attendance marks. Example: 5 means attendance is worth 5 marks and the other parts share the remaining 95.</div></div>' +
      '<div class="check-item"><input type="checkbox" id="rsActive"' + (x.active === false ? '' : ' checked') + '><label for="rsActive">Active (teachers can see this exam)</label></div>' +
      '<div class="sec-title" style="margin:6px 0 8px">Subjects and full marks</div>' +
      '<div class="list-row" style="gap:4px;font-size:11px;color:var(--muted)"><div style="width:22px"></div><div style="flex:1">Subject</div>' +
      '<div style="width:46px;text-align:center">CQ</div><div style="width:46px;text-align:center">MCQ</div><div style="width:46px;text-align:center">Prac.</div><div style="width:38px;text-align:center">Total</div></div>';

     SUBS.forEach(function(s){
      var cur = x.subjects ? have[s.key] : s, inc = !!cur; cur = cur || s;
      b += '<div class="list-row" style="gap:4px"><input type="checkbox" class="rsInc" data-k="' + esc(s.key) + '"' + (inc ? ' checked' : '') + ' style="width:18px;height:18px;accent-color:var(--navy)">' +
        '<div class="row-info"><div class="row-name" style="white-space:normal;font-size:12px">' + esc(s.label) + '</div></div>' +
        ['cq', 'mcq', 'practical'].map(function(f){
          return '<div style="width:46px"><input class="rsN" type="number" inputmode="decimal" data-k="' + esc(s.key) + '" data-f="' + f + '" value="' + esc(cur[f]) + '" style="' + ns + '"></div>';
        }).join('') +
        '<div style="width:38px;text-align:center;font-size:12px;font-weight:700" class="rsT" data-k="' + esc(s.key) + '"></div></div>';
    });
    b += '<div class="hint-text" style="margin-top:8px">Each subject should total 100. Untick a subject that this exam does not include.</div>' +
      '<div class="modal-footer"><button class="btn-secondary" onclick="EV.closeModal(\'rsModal\')">Cancel</button>' +
      '<button class="btn-primary" id="rsSave">Save exam</button></div>';
    document.getElementById('rsModalBody').innerHTML = b;

    function field(k, f){ return document.querySelector('.rsN[data-k="' + k + '"][data-f="' + f + '"]'); }
     function recalc(){
      SUBS.forEach(function(s){
        var t = num(field(s.key, 'cq').value, 0) + num(field(s.key, 'mcq').value, 0) + num(field(s.key, 'practical').value, 0);
        var el = document.querySelector('.rsT[data-k="' + s.key + '"]');
        el.textContent = t; el.style.color = (t === 100) ? '#2e7d32' : 'var(--error)';
      });
      var w = num(document.getElementById('rsWeight').value, 0);
      document.getElementById('rsQuizHint').textContent = 'Quiz carries ' + (100 - w) + '% (average of the quizzes).';
    }
    Array.prototype.forEach.call(document.querySelectorAll('.rsN'), function(el){ el.oninput = recalc; });
    document.getElementById('rsWeight').oninput = recalc;
    recalc();

    document.getElementById('rsSave').onclick = function(){
      var name = document.getElementById('rsName').value.trim();
      var w = num(document.getElementById('rsWeight').value, NaN);
      if (!name){ EV.toast('Please enter the exam name', 'error'); return; }
      if (isNaN(w) || w < 1 || w > 100){ EV.toast('Written exam share must be between 1 and 100', 'error'); return; }
      var carry = num(document.getElementById('rsCarry').value, NaN);
      if (isNaN(carry) || carry < 0 || carry > 100){ EV.toast('Final result percentage must be between 0 and 100', 'error'); return; }
      var att = num(document.getElementById('rsAtt').value, 0);
      if (att < 0 || att > 50){ EV.toast('Attendance marks must be between 0 and 50', 'error'); return; }
           var subs = [], mismatch = false;
      SUBS.forEach(function(s){

        if (!document.querySelector('.rsInc[data-k="' + s.key + '"]').checked) return;
        var v = {key: s.key, label: s.label};
        ['cq', 'mcq', 'practical'].forEach(function(f){ var n = num(field(s.key, f).value, 0); v[f] = n < 0 ? 0 : n; });
        if (v.cq + v.mcq + v.practical !== 100) mismatch = true;
        subs.push(v);
      });
      if (!subs.length){ EV.toast('Select at least one subject', 'error'); return; }

      function proceed(){
        var data = {name: name, title: document.getElementById('rsTitle').value.trim(), batch: document.getElementById('rsBatchE').value.trim(),
examWeight: w, quizWeight: 100 - w, finalCarry: carry, attWeight: att, active: document.getElementById('rsActive').checked, subjects: subs, updatedAt: TS()};
          var ref, p;
        if (isNew){ data.open = true; data.createdAt = TS(); ref = ctx.school.collection('exams').doc(); p = ref.set(data); }
        else { ref = ctx.school.collection('exams').doc(x.id); p = ref.update(data); }
        p.then(function(){
          log(isNew ? 'create' : 'update', ref.id, (isNew ? 'Created' : 'Updated') + ' exam "' + name + '"');
          EV.closeModal('rsModal');
          EV.toast('Exam saved', 'success');
          return load();
        }).then(draw).catch(function(e){ EV.toast('Failed: ' + (e.code || e.message), 'error'); });
      }
      if (mismatch) EV.confirm('Some subjects do not total 100', 'Save anyway?', 'Save', proceed); else proceed();
    };
    EV.openModal('rsModal');
  }

  load().then(draw).catch(function(e){
    app.innerHTML = '<div class="card"><div class="card-title">Could not load</div><div class="hint-text">' + esc(e.code || e.message) + '</div></div>';
  });
}