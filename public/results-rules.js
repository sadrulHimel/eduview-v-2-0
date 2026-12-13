/* results-rules.js - editable subject list + pass rules */
function initResultsRules(){
  EV.init({page:'results-rules', allowed:['superadmin','vp'], ready: buildResultsRules});
}

function buildResultsRules(ctx){
  var esc = EV.esc, app = document.getElementById('app');
  if ((ctx.schoolDoc.features || {}).results !== true){
    app.innerHTML = '<div class="card"><div class="card-title">Results is OFF</div>' +
      '<div class="hint-text" style="margin:8px 0 12px">Turn it on from the Results page first.</div>' +
      '<button class="btn-primary full" onclick="location.href=\'results-admin.html\'">Go to Results</button></div>';
    return;
  }
  var TS = firebase.firestore.FieldValue.serverTimestamp;
  var list = [], rules = {};
  var ST = 'width:100%;padding:9px 10px;border-radius:10px;border:1.5px solid var(--border);background:var(--input-bg);font-family:inherit;font-size:13px';

  function num(v, d){ var n = parseFloat(v); return isNaN(n) ? d : n; }
  function log(summary){
    return ctx.school.collection('auditLog').add({
      at: TS(), actorUid: ctx.user.uid, actorName: ctx.staff.name || '', actorRole: ctx.role,
      module: 'results', action: 'update', targetType: 'settings', targetId: 'rules', summary: summary
    }).catch(function(){});
  }
  function load(){
    return Promise.all([
      ctx.school.collection('resultsConfig').doc('subjects').get(),
      ctx.school.collection('resultsConfig').doc('passRules').get()
    ]).then(function(r){
      var l = r[0].exists ? (r[0].data().list || []) : [];
      list = (l.length ? l : RS_SUBJECTS).map(function(s){
        return {key: s.key, label: s.label, cq: s.cq, mcq: s.mcq, practical: s.practical, active: s.active !== false};
      });
      rules = r[1].exists ? r[1].data() : {};
    });
  }
  function sync(){
    Array.prototype.forEach.call(document.querySelectorAll('.rsF'), function(el){
      var s = list[+el.getAttribute('data-i')], f = el.getAttribute('data-f');
      if (!s) return;
      if (f === 'active') s.active = el.checked; else s[f] = el.value;
    });
  }
  function nf(i, f, label, val){
    return '<div class="field" style="margin:0"><label style="font-size:11px">' + label + '</label><input class="rsF" data-i="' + i + '" data-f="' + f +
      '" type="number" inputmode="decimal" value="' + esc(val === undefined ? '' : val) + '" style="' + ST + '"></div>';
  }

  function draw(){
    var h = '<a class="hint-text" href="results-admin.html" style="display:block;margin-bottom:10px">&lsaquo; Results</a>';

    h += '<div class="card"><div class="card-head"><div class="card-title">Subjects</div></div>' +
      '<div class="hint-text" style="margin-bottom:10px">Add subjects, rename them or change the order. A subject cannot be deleted, only made inactive, so marks already entered always stay linked. ' +
      'The CQ / MCQ / Practical numbers are only the starting full marks for new exams.</div>';
    list.forEach(function(s, i){
      h += '<div style="border:1.5px solid var(--border);border-radius:14px;padding:10px;margin-bottom:8px;background:#f7f8fc' + (s.active ? '' : ';opacity:.6') + '">' +
        '<div style="display:flex;gap:6px;align-items:center"><input class="rsF" data-i="' + i + '" data-f="label" value="' + esc(s.label) + '" style="' + ST + ';flex:1">' +
        '<button class="btn-sm" data-up="' + i + '">\u2191</button><button class="btn-sm" data-dn="' + i + '">\u2193</button></div>' +
        '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:6px">' +
        nf(i, 'cq', 'CQ', s.cq) + nf(i, 'mcq', 'MCQ', s.mcq) + nf(i, 'practical', 'Practical', s.practical) + '</div>' +
        '<div class="check-item" style="padding:8px 0 0"><input type="checkbox" class="rsF" data-i="' + i + '" data-f="active" id="rsa' + i + '"' + (s.active ? ' checked' : '') + '>' +
        '<label for="rsa' + i + '">Active (offered in new exams) &middot; <span style="color:var(--muted)">id: ' + esc(s.key) + '</span></label></div></div>';
    });
    h += '<div style="display:flex;gap:8px;margin:10px 0"><input id="rsNewName" placeholder="New subject name" style="' + ST + ';flex:1"><button class="btn-secondary" id="rsAdd">+ Add</button></div>' +
      '<button class="btn-primary full" id="rsSaveSub">Save subject list</button>' +
      '<div class="hint-text" style="margin-top:8px">After saving, open an exam in Exams &amp; grade scale and tick the new subject. Old exams keep their own subject lists.</div></div>';

    h += '<div class="card"><div class="card-head"><div class="card-title">Pass rules</div></div>' +
      '<div class="hint-text" style="margin-bottom:10px">Marks for each part (CQ, MCQ, Practical) are set in Components, and a part below its pass marks fails the subject. These rules are in addition.</div>' +
      '<div class="field"><label>Subject pass marks (out of 100)</label><input id="rsSP" type="number" inputmode="decimal" value="' + esc(rules.subjectPass === null || rules.subjectPass === undefined ? '' : rules.subjectPass) + '" placeholder="Blank = use the F row of the grade scale">' +
      '<div class="hint-text" style="margin-top:4px">A subject total below this fails the subject.</div></div>' +
      '<div class="field"><label>Overall pass (% of all subjects\' total marks)</label><input id="rsOP" type="number" inputmode="decimal" value="' + esc(rules.overallPass === null || rules.overallPass === undefined ? '' : rules.overallPass) + '" placeholder="Blank = off">' +
      '<div class="hint-text" style="margin-top:4px">If the student\'s total is below this percentage, the result is Fail.</div></div>' +
      '<div class="field"><label>Failed subjects allowed</label><input id="rsMF" type="number" inputmode="numeric" value="' + esc(rules.maxFail || 0) + '">' +
      '<div class="hint-text" style="margin-top:4px">0 = failing any main subject fails the student. 1 = the student still passes with one failed subject (its grade point counts as 0). The 4th subject never fails the student.</div></div>' +
      '<div class="field"><label>When a student has more than one 4th subject (e.g. ED 1st and 2nd Paper)</label><select id="rsFM" style="' + ST + '">' +
      '<option value="each"' + (rules.fourthMode === 'avg' ? '' : ' selected') + '>A: each paper counts separately (bonus added for each)</option>' +
      '<option value="avg"' + (rules.fourthMode === 'avg' ? ' selected' : '') + '>B: merge into one 4th subject (average grade point, bonus added once)</option></select></div>' +
      '<div class="field"><label>Failing a 4th subject</label><select id="rsF4" style="' + ST + '">' +
      '<option value="no"' + (rules.fourthFail === 'yes' ? '' : ' selected') + '>Does not fail the student (only no bonus)</option>' +
      '<option value="yes"' + (rules.fourthFail === 'yes' ? ' selected' : '') + '>Fails the student (counts as a failed subject)</option></select>' +
      '<div class="hint-text" style="margin-top:4px">If "Failed subjects allowed" is 1 or more, a failed 4th subject uses up that allowance too. With option B (merged papers) a failed 4th subject counts once.</div></div>' +
      '<div class="field"><label>GPA of a failed student</label><select id="rsGF" style="' + ST + '">' +
      '<option value="zero"' + (rules.gpaOnFail === 'calc' ? '' : ' selected') + '>0.00</option>' +
      '<option value="calc"' + (rules.gpaOnFail === 'calc' ? ' selected' : '') + '>Calculated from grade points</option></select></div>' +
      '<button class="btn-primary full" id="rsSaveRules">Save pass rules</button></div>';

    app.innerHTML = h;

    Array.prototype.forEach.call(document.querySelectorAll('[data-up]'), function(b){
      b.onclick = function(){ sync(); var i = +b.getAttribute('data-up'); if (i > 0){ var t = list[i]; list[i] = list[i - 1]; list[i - 1] = t; } draw(); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-dn]'), function(b){
      b.onclick = function(){ sync(); var i = +b.getAttribute('data-dn'); if (i < list.length - 1){ var t = list[i]; list[i] = list[i + 1]; list[i + 1] = t; } draw(); };
    });
    document.getElementById('rsAdd').onclick = function(){
      sync();
      var name = document.getElementById('rsNewName').value.trim();
      if (!name){ EV.toast('Enter the subject name', 'error'); return; }
      var base = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'subject', key = base, n = 2;
      while (list.some(function(s){ return String(s.key).toLowerCase() === key; })) key = base + '_' + (n++);
      list.push({key: key, label: name, cq: 50, mcq: 25, practical: 25, active: true});
      draw();
    };
    document.getElementById('rsSaveSub').onclick = saveSubjects;
    document.getElementById('rsSaveRules').onclick = saveRules;
  }

  function saveSubjects(){
    sync();
    var out = [], err = '';
    list.forEach(function(s){
      if (err) return;
      var label = String(s.label || '').trim();
      if (!label){ err = 'Every subject needs a name'; return; }
      var cq = num(s.cq, 0), mcq = num(s.mcq, 0), pr = num(s.practical, 0);
      if (cq < 0 || mcq < 0 || pr < 0){ err = label + ': marks cannot be negative'; return; }
      out.push({key: s.key, label: label, cq: cq, mcq: mcq, practical: pr, active: !!s.active});
    });
    if (err){ EV.toast(err, 'error'); return; }
    if (!out.some(function(s){ return s.active; })){ EV.toast('Keep at least one subject active', 'error'); return; }
    ctx.school.collection('resultsConfig').doc('subjects').set({list: out, updatedAt: TS()}).then(function(){
      log('Saved subject list (' + out.length + ' subjects)');
      EV.toast('Subject list saved', 'success');
      return load();
    }).then(draw).catch(function(e){ EV.toast('Failed: ' + (e.code || e.message), 'error'); });
  }

  function saveRules(){
    var sp = document.getElementById('rsSP').value.trim(), op = document.getElementById('rsOP').value.trim();
    var mf = Math.round(num(document.getElementById('rsMF').value, 0));
    sp = sp === '' ? null : num(sp, NaN); op = op === '' ? null : num(op, NaN);
    if (sp !== null && (isNaN(sp) || sp < 0 || sp > 100)){ EV.toast('Subject pass marks must be 0 to 100', 'error'); return; }
    if (op !== null && (isNaN(op) || op < 0 || op > 100)){ EV.toast('Overall pass must be 0 to 100', 'error'); return; }
    if (mf < 0 || mf > 20){ EV.toast('Failed subjects allowed must be 0 to 20', 'error'); return; }
    ctx.school.collection('resultsConfig').doc('passRules').set({
    subjectPass: sp, overallPass: op, maxFail: mf,fourthMode: document.getElementById('rsFM').value, fourthFail: document.getElementById('rsF4').value, gpaOnFail: document.getElementById('rsGF').value, updatedAt: TS()
    }).then(function(){
      log('Saved pass rules');
      EV.toast('Pass rules saved', 'success');
      return load();
    }).then(draw).catch(function(e){ EV.toast('Failed: ' + (e.code || e.message), 'error'); });
  }

  load().then(draw).catch(function(e){
    app.innerHTML = '<div class="card"><div class="card-title">Could not load</div><div class="hint-text">' + esc(e.code || e.message) + '</div></div>';
  });
}