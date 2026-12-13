/* results-combos.js - subject combinations + assigning them to students */
function initResultsCombos(){
  EV.init({page:'results-combos', allowed:['superadmin','vp'], ready: buildResultsCombos});
}

function buildResultsCombos(ctx){
  var esc = EV.esc, app = document.getElementById('app');
  if ((ctx.schoolDoc.features || {}).results !== true){
    app.innerHTML = '<div class="card"><div class="card-title">Results is OFF</div>' +
      '<div class="hint-text" style="margin:8px 0 12px">Turn it on from the Results page first.</div>' +
      '<button class="btn-primary full" onclick="location.href=\'results-admin.html\'">Go to Results</button></div>';
    return;
  }
  var TS = firebase.firestore.FieldValue.serverTimestamp, DEL = firebase.firestore.FieldValue.delete;
  var subs = [], combos = [], map = {}, students = [], sel = {}, edit = null, S = {batch: '', section: ''};
  var ST = 'width:100%;padding:9px 10px;border-radius:10px;border:1.5px solid var(--border);background:var(--input-bg);font-family:inherit;font-size:13px';

  function log(summary){
    return ctx.school.collection('auditLog').add({
      at: TS(), actorUid: ctx.user.uid, actorName: ctx.staff.name || '', actorRole: ctx.role,
      module: 'results', action: 'update', targetType: 'settings', targetId: 'combos', summary: summary
    }).catch(function(){});
  }
  function load(){
    return Promise.all([
      ctx.school.collection('resultsConfig').doc('subjects').get(),
      ctx.school.collection('resultsConfig').doc('combos').get(),
      ctx.school.collection('resultsConfig').doc('studentCombo').get(),
      ctx.school.collection('students').get()
    ]).then(function(r){
      var l = r[0].exists ? (r[0].data().list || []) : [];
      subs = (l.length ? l : RS_SUBJECTS).map(function(s){ return {key: s.key, label: s.label, active: s.active !== false}; });
      combos = r[1].exists ? (r[1].data().list || []) : [];
      map = r[2].exists ? (r[2].data().map || {}) : {};
      students = []; r[3].forEach(function(d){ students.push(d.data()); });
    });
  }
  function labelOf(k){ var f = subs.filter(function(s){ return s.key === k; })[0]; return f ? f.label : k; }
  function comboOf(id){ return combos.filter(function(c){ return c.id === id; })[0]; }
  function fours(c){ return c.fourths || (c.fourth ? [c.fourth] : []); }
  function usedBy(id){ return Object.keys(map).filter(function(r){ return map[r] === id; }).length; }

  function syncEdit(){
    var n = document.getElementById('cbName'); if (!n) return;
    edit.name = n.value;
    edit.subjects = [];
    Array.prototype.forEach.call(document.querySelectorAll('.cbSub'), function(el){ if (el.checked) edit.subjects.push(el.getAttribute('data-k')); });
    edit.fourths = [];
    Array.prototype.forEach.call(document.querySelectorAll('.cbFour'), function(el){
      if (el.checked && edit.subjects.indexOf(el.getAttribute('data-k')) > -1) edit.fourths.push(el.getAttribute('data-k'));
    });
}

  function draw(){
    var h = '<a class="hint-text" href="results-admin.html" style="display:block;margin-bottom:10px">&lsaquo; Results</a>';

    h += '<div class="card"><div class="card-head"><div class="card-title">Subject combinations</div><button class="btn-sm" id="cbNew">+ New</button></div>' +
      '<div class="hint-text" style="margin-bottom:10px">Make one combination for each group of students that take the same subjects. A student with no combination takes every subject of the exam.</div>';
    if (!combos.length) h += '<div class="hint-text">No combinations yet.</div>';
    combos.forEach(function(c){
      h += '<div class="list-row"><div class="row-info"><div class="row-name">' + esc(c.name) + ' <span class="pill pill-grey">' + usedBy(c.id) + ' students</span></div>' +
        '<div class="row-sub" style="white-space:normal">' + c.subjects.map(function(k){ return esc(labelOf(k)) + (fours(c).indexOf(k) > -1 ? ' (4th)' : ''); }).join(', ') + '</div></div>' +
      '<button class="btn-sm" data-edit="' + esc(c.id) + '">Edit</button> <button class="btn-sm" data-del="' + esc(c.id) + '">Delete</button></div>';
    });
    h += '</div>';

    if (edit){
      h += '<div class="card"><div class="card-title" style="margin-bottom:10px">' + (edit.isNew ? 'New' : 'Edit') + ' combination</div>' +
        '<div class="field"><label>Name</label><input id="cbName" value="' + esc(edit.name) + '" placeholder="e.g. Higher Maths + ED"></div>' +
        '<div class="sec-title" style="margin:6px 0">Subjects this group takes</div>' +
        subs.map(function(s){
          return '<div class="check-item"><input type="checkbox" class="cbSub" data-k="' + esc(s.key) + '" id="cb_' + esc(s.key) + '"' + (edit.subjects.indexOf(s.key) > -1 ? ' checked' : '') + '>' +
            '<label for="cb_' + esc(s.key) + '">' + esc(s.label) + (s.active ? '' : ' (inactive)') + '</label></div>';
        }).join('') +
         '<div class="sec-title" style="margin:10px 0 6px">4th subject (tick the ones that count as 4th, optional)</div>' +
        (edit.subjects.length ? edit.subjects.map(function(k){
          return '<div class="check-item"><input type="checkbox" class="cbFour" data-k="' + esc(k) + '" id="cf_' + esc(k) + '"' + (edit.fourths.indexOf(k) > -1 ? ' checked' : '') + '>' +
            '<label for="cf_' + esc(k) + '">' + esc(labelOf(k)) + '</label></div>';
        }).join('') : '<div class="hint-text">Tick the subjects above first.</div>') +
        '<div class="hint-text" style="margin:4px 0 8px">Only the grade point above 2 of a 4th subject is added, and it never fails the student. If you tick two papers of one subject, how they are combined is set in Subjects &amp; pass rules.</div>' +
        '<div class="hint-text" style="margin-bottom:10px;font-weight:700">' + edit.subjects.length + ' subjects selected (' + (edit.subjects.length - edit.fourths.length) + ' main + ' + edit.fourths.length + ' fourth)</div>' +
        '<div style="display:flex;gap:8px"><button class="btn-secondary" id="cbCancel" style="flex:1">Cancel</button><button class="btn-primary" id="cbSave" style="flex:1">Save</button></div></div>';
    }

    var batches = {}, secs = {};
    students.forEach(function(s){ if (s.batch) batches[s.batch] = 1; });
    var bk = Object.keys(batches).sort();
    if (bk.indexOf(S.batch) < 0) S.batch = bk[0] || '';
    students.forEach(function(s){ if (s.batch === S.batch && s.sectionName) secs[s.sectionName] = 1; });
    var sk = Object.keys(secs).sort();
    if (sk.indexOf(S.section) < 0) S.section = '';

    h += '<div class="card"><div class="card-title" style="margin-bottom:10px">Assign to students</div>' +
      '<div class="field"><label>Batch</label><select id="asB" style="' + ST + '">' + bk.map(function(b){ return '<option' + (b === S.batch ? ' selected' : '') + '>' + esc(b) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>Section</label><select id="asS" style="' + ST + '"><option value="">Select section</option>' +
      sk.map(function(k){ return '<option' + (k === S.section ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join('') + '</select></div>';
    var list = S.section ? students.filter(function(s){ return s.batch === S.batch && s.sectionName === S.section; })
      .sort(function(a, b){ return a.roll.localeCompare(b.roll, undefined, {numeric: true}); }) : [];
    if (!S.section) h += '<div class="hint-text">Choose a section.</div>';
    else {
      h += '<div style="display:flex;gap:8px;margin-bottom:8px"><select id="asC" style="' + ST + ';flex:1"><option value="">No combination (all subjects)</option>' +
        combos.map(function(c){ return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>'; }).join('') + '</select>' +
        '<button class="btn-primary" id="asApply">Apply</button></div>' +
        '<div style="display:flex;gap:8px;margin-bottom:6px"><button class="btn-sm" id="asAll">Select all</button><button class="btn-sm" id="asNone">Clear selection</button></div>';
      list.forEach(function(s){
        var c = comboOf(map[s.roll]);
        h += '<div class="list-row"><input type="checkbox" class="asChk" data-roll="' + esc(s.roll) + '"' + (sel[s.roll] ? ' checked' : '') + ' style="width:18px;height:18px">' +
          '<div class="row-info"><div class="row-name">' + esc(s.name) + '</div><div class="row-sub">' + esc(s.roll) + '</div></div>' +
          '<span class="pill ' + (c ? 'pill-blue' : 'pill-grey') + '">' + (c ? esc(c.name) : 'All subjects') + '</span></div>';
      });
    }
    h += '</div>';
    app.innerHTML = h;

    document.getElementById('cbNew').onclick = function(){ edit = {id: 'c' + Date.now().toString(36), isNew: true, name: '', subjects: [], fourths: []}; draw(); window.scrollTo(0, 0); };
    Array.prototype.forEach.call(document.querySelectorAll('[data-edit]'), function(b){
      b.onclick = function(){ var c = comboOf(b.getAttribute('data-edit')); edit = {id: c.id, isNew: false, name: c.name, subjects: c.subjects.slice(), fourths: fours(c).slice()}; draw(); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-del]'), function(b){
      b.onclick = function(){
        var id = b.getAttribute('data-del');
        if (usedBy(id)){ EV.toast('Some students still use this combination. Change them first.', 'error'); return; }
        saveCombos(combos.filter(function(c){ return c.id !== id; }), 'Deleted a subject combination');
      };
    });
    if (edit){
      Array.prototype.forEach.call(document.querySelectorAll('.cbSub'), function(el){ el.onchange = function(){ syncEdit(); draw(); }; });
      Array.prototype.forEach.call(document.querySelectorAll('.cbFour'), function(el){ el.onchange = function(){ syncEdit(); draw(); }; });
      document.getElementById('cbCancel').onclick = function(){ edit = null; draw(); };
      document.getElementById('cbSave').onclick = function(){
        syncEdit();
        var name = edit.name.trim();
        if (!name){ EV.toast('Enter a name', 'error'); return; }
        if (!edit.subjects.length){ EV.toast('Tick at least one subject', 'error'); return; }
        var item = {id: edit.id, name: name, subjects: edit.subjects, fourths: edit.fourths};
        var next = combos.filter(function(c){ return c.id !== item.id; });
        var old = comboOf(item.id);
        if (old) next.splice(combos.indexOf(old), 0, item); else next.push(item);
        saveCombos(next, 'Saved subject combination "' + name + '"');
      };
    }
    document.getElementById('asB').onchange = function(){ S.batch = this.value; S.section = ''; sel = {}; draw(); };
    document.getElementById('asS').onchange = function(){ S.section = this.value; sel = {}; draw(); };
    if (!S.section) return;
    Array.prototype.forEach.call(document.querySelectorAll('.asChk'), function(el){
      el.onchange = function(){ if (el.checked) sel[el.getAttribute('data-roll')] = 1; else delete sel[el.getAttribute('data-roll')]; };
    });
    document.getElementById('asAll').onclick = function(){ list.forEach(function(s){ sel[s.roll] = 1; }); draw(); };
    document.getElementById('asNone').onclick = function(){ sel = {}; draw(); };
    document.getElementById('asApply').onclick = function(){
      var rolls = Object.keys(sel);
      if (!rolls.length){ EV.toast('Tick the students first', 'error'); return; }
      applyTo(rolls, document.getElementById('asC').value);
    };
  }

  function saveCombos(list, msg){
    ctx.school.collection('resultsConfig').doc('combos').set({list: list, updatedAt: TS()}).then(function(){
      combos = list; edit = null; log(msg); EV.toast('Saved', 'success'); draw();
    }).catch(function(e){ EV.toast('Failed: ' + (e.code || e.message), 'error'); });
  }

  function applyTo(rolls, id){
    var obj = {};
    rolls.forEach(function(r){ obj[r] = id ? id : DEL(); });
    ctx.school.collection('resultsConfig').doc('studentCombo').set({map: obj, updatedAt: TS()}, {merge: true}).then(function(){
      rolls.forEach(function(r){ if (id) map[r] = id; else delete map[r]; });
      sel = {};
      log('Set subject combination for ' + rolls.length + ' students');
      EV.toast('Applied to ' + rolls.length + ' students', 'success');
      draw();
    }).catch(function(e){ EV.toast('Failed: ' + (e.code || e.message), 'error'); });
  }

  load().then(draw).catch(function(e){
    app.innerHTML = '<div class="card"><div class="card-title">Could not load</div><div class="hint-text">' + esc(e.code || e.message) + '</div></div>';
  });
}