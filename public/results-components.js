/* results-components.js - exam components (CQ, MCQ, Quiz, Practical, Attendance...) + per-subject overrides */
function initResultsComponents(){
  EV.init({page:'results-components', allowed:['superadmin','vp'], ready: buildResultsComponents});
}

function buildResultsComponents(ctx){
  var esc = EV.esc, app = document.getElementById('app');
  if ((ctx.schoolDoc.features || {}).results !== true){
    app.innerHTML = '<div class="card"><div class="card-title">Results is OFF</div>' +
      '<div class="hint-text" style="margin:8px 0 12px">Turn it on from the Results page first.</div>' +
      '<button class="btn-primary full" onclick="location.href=\'results-admin.html\'">Go to Results</button></div>';
    return;
  }
  var TS = firebase.firestore.FieldValue.serverTimestamp;
  var exams = [], S = {examId: new URLSearchParams(location.search).get('exam') || ''}, C = null, O = null;
  var ST = 'width:100%;padding:9px 10px;border-radius:10px;border:1.5px solid var(--border);background:var(--input-bg);font-family:inherit;font-size:13px';

  function examOf(){ return exams.filter(function(e){ return e.id === S.examId; })[0]; }
  function num(v, d){ var n = parseFloat(v); return isNaN(n) ? d : n; }
  function copy(o){ return JSON.parse(JSON.stringify(o)); }
  function nameOfExam(id){ var f = exams.filter(function(e){ return e.id === id; })[0]; return f ? f.name : '?'; }
  function log(id, summary){
    return ctx.school.collection('auditLog').add({
      at: TS(), actorUid: ctx.user.uid, actorName: ctx.staff.name || '', actorRole: ctx.role,
      module: 'results', action: 'update', targetType: 'exam', targetId: id, summary: summary
    }).catch(function(){});
  }
  function load(){
    return ctx.school.collection('exams').get().then(function(s){
      exams = [];
      s.forEach(function(d){ var x = d.data(); x.id = d.id; if (!x.archived) exams.push(x); });
      exams.sort(function(a, b){ return (a.name || '').localeCompare(b.name || ''); });
    });
  }
  function save(patch, msg){
    var e = examOf(); patch.updatedAt = TS();
    return ctx.school.collection('exams').doc(e.id).update(patch).then(function(){
      log(e.id, msg + ' in "' + e.name + '"');
      EV.toast('Saved', 'success');
      return load();
    }).then(draw).catch(function(er){ EV.toast('Failed: ' + (er.code || er.message), 'error'); });
  }
  function describe(c){
    var w = (parseFloat(c.weight) || 0) + '%';
    if (c.type === 'attendance') return 'Attendance \u2192 ' + w;
    if (c.type === 'carry') return nameOfExam(c.from) + ' total \u2192 ' + w;
    if (c.type === 'repeat') return c.count + '\u00D7' + c.full + ' (' + (c.rule === 'sum' ? 'sum' : c.rule === 'best' ? 'best ' + c.best : 'average') + ') \u2192 ' + w;
    return 'Full ' + c.full + ' \u2192 ' + w;
  }
  function modalShell(){
    return '<div class="modal-overlay" id="cmModal"><div class="modal" id="cmBody"></div></div>' +
           '<div class="modal-overlay" id="sbModal"><div class="modal" id="sbBody"></div></div>';
  }

  /* ---------------- main screen ---------------- */
  function draw(){
    var h = '<div style="display:flex;gap:16px;margin-bottom:10px"><a class="hint-text" href="results-admin.html">&lsaquo; Results</a>' +
      '<a class="hint-text" href="results-exams.html">&lsaquo; Exams</a></div>';
    if (!exams.length){ app.innerHTML = h + '<div class="card"><div class="hint-text">Create an exam first.</div></div>'; return; }
    if (!examOf()) S.examId = exams[0].id;
    var e = examOf();

    h += '<div class="card"><div class="field"><label>Exam</label><select id="cmExam">' +
      exams.map(function(x){ return '<option value="' + esc(x.id) + '"' + (x.id === S.examId ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') +
      '</select></div></div>';

    if (!e.components){
      h += '<div class="card"><div class="card-title">Components</div><div class="hint-text" style="margin:8px 0 12px">This exam still uses the old setup. Convert it once: every part (quiz, CQ, MCQ, practical, attendance) becomes a component. All marks already entered stay exactly as they are.</div>' +
        '<button class="btn-primary full" id="cmConv">Convert to components</button></div>';
      app.innerHTML = h;
      bindExam();
      document.getElementById('cmConv').onclick = function(){
        var r = rsConvertToComponents(e);
        save({components: r.components, compOver: r.compOver}, 'Converted to components');
      };
      return;
    }

    h += '<div class="card"><div class="card-head"><div class="card-title">Components</div></div>' +
      '<div class="hint-text" style="margin-bottom:10px">These are shared by all subjects. Inactive = ignored in totals. Locked = teachers cannot change it. Marks are never deleted.</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:6px">' +
      [['quiz', '+ Quiz'], ['ct', '+ Class test'], ['cq', '+ CQ'], ['mcq', '+ MCQ'], ['prac', '+ Practical'], ['att', '+ Attendance'], ['carry', '+ From exam'], ['custom', '+ Custom']]
        .map(function(b){ return '<button class="btn-sm-outline" data-add="' + b[0] + '">' + b[1] + '</button>'; }).join('') + '</div></div>';

    e.components.forEach(function(c, i){
      h += '<div class="card"><div class="card-head"><div class="card-title">' + esc(c.label) + ' ' +
        (c.active === false ? '<span class="pill pill-grey">Inactive</span> ' : '') +
        (c.locked ? '<span class="pill pill-blue">Locked</span>' : '') + '</div></div>' +
        '<div class="hint-text" style="margin-bottom:10px">' + esc(describe(c)) + '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:6px">' +
        '<button class="btn-sm" data-a="edit" data-i="' + i + '">Edit</button>' +
        (c.type === 'attendance' ? '' : '<button class="btn-sm" data-a="dup" data-i="' + i + '">Duplicate</button>') +
        '<button class="btn-sm" data-a="act" data-i="' + i + '">' + (c.active === false ? 'Make active' : 'Make inactive') + '</button>' +
        '<button class="btn-sm" data-a="lock" data-i="' + i + '">' + (c.locked ? 'Unlock' : 'Lock') + '</button></div></div>';
    });

    h += '<div class="card"><div class="card-head"><div class="card-title">Subjects</div></div>' +
      '<div class="hint-text" style="margin-bottom:10px">Each subject can switch components on or off and use its own full marks, weight and pass marks. Total must be 100.</div>';
    (e.subjects || []).forEach(function(es){
      var st = rsPartsForExam(e, es), tot = Math.round((rsPartsTotal(st.parts) + rsAttWeight(e)) * 100) / 100;
      h += '<div class="list-row"><div class="row-info"><div class="row-name">' + esc(es.label) + (st.fourth ? ' <span class="pill pill-blue">4th</span>' : '') + '</div>' +
        '<div class="row-sub" style="color:' + (tot === 100 ? '#2e7d32' : 'var(--warning)') + '">Parts ' + Math.round((tot - rsAttWeight(e)) * 100) / 100 + '%' + (rsAttWeight(e) > 0 ? ' + Attendance ' + rsAttWeight(e) + '%' : '') + ' = ' + tot + '% ' + (tot === 100 ? '\u2713' : '(should be 100)') + '</div></div>' +
      '<button class="btn-sm" data-sub="' + esc(es.key) + '">Edit</button></div>';
    });
    h += '</div>' + modalShell();
    app.innerHTML = h;
    bindExam();

    document.getElementById('cmModal').addEventListener('click', function(ev){ if (ev.target.id === 'cmModal') EV.closeModal('cmModal'); });
    document.getElementById('sbModal').addEventListener('click', function(ev){ if (ev.target.id === 'sbModal') EV.closeModal('sbModal'); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-add]'), function(b){ b.onclick = function(){ openCm(-1, b.getAttribute('data-add')); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-sub]'), function(b){ b.onclick = function(){ openSb(b.getAttribute('data-sub')); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-a]'), function(b){
      b.onclick = function(){
        var i = +b.getAttribute('data-i'), a = b.getAttribute('data-a'), comps = copy(e.components), c = comps[i];
        if (a === 'edit') return openCm(i);
        if (a === 'act'){ c.active = c.active === false; save({components: comps}, (c.active ? 'Activated' : 'Deactivated') + ' component ' + c.label); }
        else if (a === 'lock'){ c.locked = !c.locked; save({components: comps}, (c.locked ? 'Locked' : 'Unlocked') + ' component ' + c.label); }
        else if (a === 'dup'){
          var d = copy(c); d.id = uidc(c.id.replace(/\d+$/, '') || 'part'); d.label = c.label + ' (copy)'; d.locked = false; delete d.legacy;
          comps.splice(i + 1, 0, d);
          save({components: comps}, 'Duplicated component ' + c.label);
        }
      };
    });
  }
  function bindExam(){
    document.getElementById('cmExam').onchange = function(){ S.examId = this.value; draw(); };
  }
  function uidc(base){
    var used = {}; examOf().components.forEach(function(p){ used[p.id] = 1; });
    if (C && C.c && C.c.id) used[C.c.id] = 1;
    var id = base, n = 2;
    while (used[id]) id = base + (n++);
    return id;
  }

  /* ---------------- component editor ---------------- */
  function preset(k){
    if (k === 'quiz') return {id: uidc('q'), label: 'Quiz', type: 'repeat', count: 6, full: 20, rule: 'avg', best: 3, weight: 20};
    if (k === 'ct') return {id: uidc('ct'), label: 'Class Test', type: 'repeat', count: 2, full: 20, rule: 'avg', best: 1, weight: 10};
    if (k === 'cq') return {id: uidc('cq'), label: 'CQ', type: 'single', full: 50, weight: 40};
    if (k === 'mcq') return {id: uidc('mcq'), label: 'MCQ', type: 'single', full: 25, weight: 20};
    if (k === 'prac') return {id: uidc('practical'), label: 'Practical', type: 'single', full: 25, weight: 20};
    if (k === 'att') return {id: uidc('att'), label: 'Attendance', type: 'attendance', weight: 5};
    if (k === 'carry') return {id: uidc('carry'), label: 'Carry', type: 'carry', from: '', weight: 20};
    return {id: uidc('part'), label: 'New part', type: 'single', full: 100, weight: 0};
  }
  function typeDefaults(p){
    if (p.type === 'repeat'){ p.count = p.count || 6; p.full = p.full || 20; p.rule = p.rule || 'avg'; p.best = p.best || 3; delete p.from; }
    else if (p.type === 'single'){ p.full = p.full || 100; delete p.count; delete p.rule; delete p.best; delete p.from; }
    else if (p.type === 'carry'){ p.from = p.from || ''; delete p.full; delete p.count; delete p.rule; delete p.best; delete p.pass; }
    else { delete p.full; delete p.count; delete p.rule; delete p.best; delete p.pass; delete p.from; }
  }
  function openCm(i, k){
    var e = examOf();
    if (i < 0 && k === 'att' && e.components.some(function(c){ return c.type === 'attendance'; })){ EV.toast('Attendance already exists', 'error'); return; }
    C = {i: i, c: i >= 0 ? copy(e.components[i]) : preset(k)};
    drawCm();
    EV.openModal('cmModal');
  }
  function fld(f, label, val, extra){
    return '<div class="field" style="margin:0"><label style="font-size:11px">' + label + '</label><input class="cmIn" data-f="' + f + '" ' +
      (extra || 'type="number" inputmode="decimal"') + ' value="' + esc(val === undefined ? '' : val) + '" style="' + ST + '"></div>';
  }
  function sel(f, label, val, opts, dis){
    return '<div class="field" style="margin:0"><label style="font-size:11px">' + label + '</label><select class="cmSel" data-f="' + f + '"' + (dis ? ' disabled' : '') + ' style="' + ST + '">' +
      opts.map(function(o){ return '<option value="' + esc(o[0]) + '"' + (String(val) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></div>';
  }
  function cmSync(){
    var body = document.getElementById('cmBody');
    Array.prototype.forEach.call(body.querySelectorAll('.cmIn,.cmSel'), function(el){ C.c[el.getAttribute('data-f')] = el.value; });
  }
  function drawCm(){
    var e = examOf(), p = C.c, body = document.getElementById('cmBody');
    var others = exams.filter(function(x){ return x.id !== e.id; }).map(function(x){ return [x.id, x.name]; });
    var h = '<div class="modal-handle"></div><div class="modal-title">' + (C.i >= 0 ? 'Edit component' : 'New component') + '</div>' +
      '<div style="display:flex;gap:8px;margin-bottom:8px"><div style="flex:1">' + fld('label', 'Name', p.label, 'type="text"') + '</div><div style="width:140px">' +
      sel('type', 'Type', p.type, [['single', 'Single mark'], ['repeat', 'Repeated'], ['carry', 'From another exam'], ['attendance', 'Attendance']], C.i >= 0) + '</div></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">';
    if (p.type === 'single') h += fld('full', 'Full marks', p.full) + fld('weight', 'Weight (%)', p.weight) + fld('pass', 'Pass marks (optional)', p.pass);
    else if (p.type === 'repeat') h += fld('count', 'How many', p.count) + fld('full', 'Full marks each', p.full) +
      sel('rule', 'Combine as', p.rule || 'avg', [['avg', 'Average'], ['best', 'Average of best N'], ['sum', 'Sum of all']]) +
      (p.rule === 'best' ? fld('best', 'Best how many', p.best) : '') + fld('weight', 'Weight (%)', p.weight) + fld('pass', 'Pass marks (optional)', p.pass);
    else if (p.type === 'carry') h += sel('from', 'Carry from exam', p.from || '', [['', 'Choose exam']].concat(others)) + fld('weight', 'Weight (%)', p.weight);
    else h += fld('weight', 'Attendance marks (%)', p.weight);
    h += '</div>' + (C.i >= 0 ? '<div class="hint-text" style="margin-top:8px">Type cannot change after saving, so entered marks always stay linked. To change it, add a new component.</div>' : '') +
      '<div class="modal-footer"><button class="btn-secondary" onclick="EV.closeModal(\'cmModal\')">Cancel</button><button class="btn-primary" id="cmSave">Save</button></div>';
    body.innerHTML = h;
    body.onchange = function(ev){
      var el = ev.target; if (!el.classList.contains('cmSel')) return;
      cmSync();
      if (el.getAttribute('data-f') === 'type') typeDefaults(C.c);
      if (el.getAttribute('data-f') === 'from' && C.c.from && (!C.c.label || C.c.label === 'Carry')) C.c.label = nameOfExam(C.c.from);
      drawCm();
    };
    document.getElementById('cmSave').onclick = saveCm;
  }
  function saveCm(){
    cmSync();
    var e = examOf(), p = C.c, q = {id: p.id, label: String(p.label || '').trim(), type: p.type, weight: num(p.weight, NaN),
                                     active: p.active !== false, locked: !!p.locked}, pass, full;
    if (p.legacy) q.legacy = true;
    if (!q.label) return EV.toast('Every component needs a name', 'error');
    if (isNaN(q.weight) || q.weight < 0 || q.weight > 100) return EV.toast('Weight must be between 0 and 100', 'error');
    if (p.type === 'carry'){
      if (!p.from) return EV.toast('Choose the exam to carry marks from', 'error');
      q.from = p.from;
    } else if (p.type !== 'attendance'){
      q.full = num(p.full, NaN);
      if (isNaN(q.full) || q.full <= 0) return EV.toast('Full marks must be above 0', 'error');
      if (p.type === 'repeat'){
        q.count = Math.round(num(p.count, NaN));
        if (isNaN(q.count) || q.count < 1 || q.count > 20) return EV.toast('"How many" must be 1 to 20', 'error');
        q.rule = p.rule || 'avg';
        if (q.rule === 'best'){
          q.best = Math.round(num(p.best, NaN));
          if (isNaN(q.best) || q.best < 1 || q.best > q.count) return EV.toast('"Best how many" must be 1 to ' + q.count, 'error');
        }
      }
      full = rsPartFull(q); pass = num(p.pass, NaN);
      if (!isNaN(pass) && pass > 0){
        if (pass > full) return EV.toast('Pass marks cannot be above ' + full, 'error');
        q.pass = pass;
      }
    }
    var comps = copy(e.components);
    if (C.i >= 0) comps[C.i] = q; else comps.push(q);
    EV.closeModal('cmModal');
    save({components: comps}, (C.i >= 0 ? 'Updated' : 'Added') + ' component ' + q.label);
  }

  /* ---------------- per-subject overrides ---------------- */
  var SB_FIELDS = {single: ['full', 'weight', 'pass'], repeat: ['count', 'full', 'weight', 'pass'], carry: ['weight']};
  var SB_LABEL = {full: 'Full marks', weight: 'Weight (%)', count: 'How many', pass: 'Pass marks'};

  function openSb(key){
    var e = examOf(), es = (e.subjects || []).filter(function(s){ return s.key === key; })[0];
    var ov = (e.compOver || {})[key] || {}, co = ov.c || {};
    O = {key: key, label: es.label, fourth: !!ov.fourth, c: {}};
    e.components.forEach(function(c){
      if (c.type === 'attendance') return;
      var m = {}, k, o = co[c.id] || {};
      for (k in c) m[k] = c[k];
      for (k in o) m[k] = o[k];
      m.active = o.active !== false;
      O.c[c.id] = m;
    });
    drawSb();
    EV.openModal('sbModal');
  }
  function sbSync(){
    var body = document.getElementById('sbBody'), fo = document.getElementById('sbFourth');
    if (fo) O.fourth = fo.checked;
    Array.prototype.forEach.call(body.querySelectorAll('.sbIn'), function(el){
      var m = O.c[el.getAttribute('data-id')], f = el.getAttribute('data-f');
      if (!m) return;
      if (f === 'active') m.active = el.checked; else m[f] = el.value;
    });
  }
  function sbTotal(){
    var e = examOf(), t = rsAttWeight(e);
    e.components.forEach(function(c){
      var m = O.c[c.id];
      if (m && c.active !== false && m.active) t += parseFloat(m.weight) || 0;
    });
    return Math.round(t * 100) / 100;
  }
  function updSb(){
    var el = document.getElementById('sbTot'), t = sbTotal();
    if (!el) return;
    var aw = rsAttWeight(examOf()), pt = Math.round((t - aw) * 100) / 100;
    el.textContent = 'Parts ' + pt + '%' + (aw > 0 ? ' + Attendance ' + aw + '%' : '') + ' = ' + t + '% ' + (t === 100 ? '\u2713' : '(should be 100)');
    el.style.color = t === 100 ? '#2e7d32' : 'var(--warning)';
  }
  function drawSb(){
    var e = examOf(), body = document.getElementById('sbBody');
    var h = '<div class="modal-handle"></div><div class="modal-title">' + esc(O.label) + ' &middot; ' + esc(e.name) + '</div>' +
      '<div class="check-item" style="padding-top:0"><input type="checkbox" id="sbFourth"' + (O.fourth ? ' checked' : '') + '><label for="sbFourth">4th subject</label></div>';
    e.components.forEach(function(c){
      if (c.type === 'attendance') return;
      var m = O.c[c.id], off = c.active === false;
      h += '<div style="border:1.5px solid var(--border);border-radius:14px;padding:10px;margin-bottom:10px;background:#f7f8fc' + (off ? ';opacity:.55' : '') + '">' +
        '<div class="check-item" style="padding:0 0 8px"><input type="checkbox" class="sbIn" data-id="' + esc(c.id) + '" data-f="active" id="sb_' + esc(c.id) + '"' + (m.active ? ' checked' : '') + (off ? ' disabled' : '') + '>' +
        '<label for="sb_' + esc(c.id) + '">' + esc(c.label) + (off ? ' (inactive for all subjects)' : '') + '</label></div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">' +
        SB_FIELDS[c.type].map(function(f){
          return '<div class="field" style="margin:0"><label style="font-size:11px">' + SB_LABEL[f] + '</label><input class="sbIn" data-id="' + esc(c.id) + '" data-f="' + f + '" type="number" inputmode="decimal" value="' + esc(m[f] === undefined ? '' : m[f]) + '" style="' + ST + '"></div>';
        }).join('') + '</div></div>';
    });
    if (rsAttWeight(e) > 0){
      h += '<div style="border:1.5px dashed var(--border);border-radius:14px;padding:10px;margin-bottom:10px;background:#f7f8fc">' +
        '<div style="font-size:13px;font-weight:700">Attendance &middot; ' + rsAttWeight(e) + '%</div>' +
        '<div class="hint-text" style="margin-top:4px">Fixed for every subject. The parts above should add up to ' + rsPartsTarget(e) + '%.</div></div>';
    }
    h += '<div id="sbTot" style="font-size:13px;font-weight:700;margin:6px 0 10px"></div>' +
    '<div class="modal-footer"><button class="btn-secondary" onclick="EV.closeModal(\'sbModal\')">Cancel</button><button class="btn-primary" id="sbSave">Save</button></div>';
    body.innerHTML = h;
    updSb();
    body.oninput = function(){ sbSync(); updSb(); };
    body.onchange = function(){ sbSync(); updSb(); };
    document.getElementById('sbSave').onclick = saveSb;
  }
  function saveSb(){
    sbSync();
    var e = examOf(), prev = ((e.compOver || {})[O.key] || {}).c || {}, ov = {}, err = '';
    e.components.forEach(function(c){
      if (err || c.type === 'attendance') return;
      var m = O.c[c.id], o = copy(prev[c.id] || {}), nv, full, cnt;
      ['active', 'full', 'weight', 'count', 'pass'].forEach(function(f){ delete o[f]; });
      if (!m.active) o.active = false;
      SB_FIELDS[c.type].forEach(function(f){
        var raw = m[f];
        if (f === 'pass') nv = (raw === '' || raw === undefined || isNaN(parseFloat(raw))) ? '' : parseFloat(raw);
        else nv = num(raw, NaN);
        if (f !== 'pass' && isNaN(nv)){ err = c.label + ': ' + SB_LABEL[f] + ' is needed'; return; }
        if (f === 'weight' && (nv < 0 || nv > 100)) err = c.label + ': weight must be between 0 and 100';
        if (f === 'full' && nv <= 0) err = c.label + ': full marks must be above 0';
        if (f === 'count' && (nv < 1 || nv > 20)) err = c.label + ': "How many" must be 1 to 20';
        var dv = c[f] === undefined ? '' : c[f];
        if (String(nv) !== String(dv)) o[f] = nv;
      });
      if (!err && c.type !== 'carry'){
        full = rsPartFull({type: c.type, rule: o.rule || c.rule, count: o.count !== undefined ? o.count : c.count, full: o.full !== undefined ? o.full : c.full});
        var pv = o.pass !== undefined ? o.pass : c.pass;
        if (pv !== '' && pv !== undefined && parseFloat(pv) > full) err = c.label + ': pass marks cannot be above ' + full;
      }
      if (Object.keys(o).length) ov[c.id] = o;
    });
    if (err) return EV.toast(err, 'error');
    var all = copy(e.compOver || {});
    all[O.key] = {fourth: !!O.fourth, c: ov};
    EV.closeModal('sbModal');
    save({compOver: all}, 'Updated ' + O.label + ' components');
  }

  load().then(draw).catch(function(er){
    app.innerHTML = '<div class="card"><div class="card-title">Could not load</div><div class="hint-text">' + esc(er.code || er.message) + '</div></div>';
  });
}