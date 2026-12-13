/* results-assign.js - Results module: which teacher enters marks for which subject, per batch + section */
function initResultsAssign(){
  EV.init({page:'results-assign', allowed:['superadmin','vp'], ready: buildResultsAssign});
}

function buildResultsAssign(ctx){
  var esc = EV.esc, app = document.getElementById('app');
  if ((ctx.schoolDoc.features || {}).results !== true){
    app.innerHTML = '<div class="card"><div class="card-title">Results is OFF</div>' +
      '<div class="hint-text" style="margin:8px 0 12px">Turn it on from the Results page first.</div>' +
      '<button class="btn-primary full" onclick="location.href=\'results-admin.html\'">Go to Results</button></div>';
    return;
  }

  var TS = firebase.firestore.FieldValue.serverTimestamp;
  var students = [], teachers = [], assigns = {}, S = {batch: '', section: ''};

  function aid(batch, sub, sec){ return batch + '__' + sub + '__' + sec; }
  function ref(id){ return ctx.school.collection('resultsAssign').doc(id); }
  function log(summary){
    return ctx.school.collection('auditLog').add({
      at: TS(), actorUid: ctx.user.uid, actorName: ctx.staff.name || '', actorRole: ctx.role,
      module: 'results', action: 'update', targetType: 'assignment', targetId: 'assign', summary: summary
    }).catch(function(){});
  }
  function teacherOf(uid){ return teachers.filter(function(t){ return t.id === uid; })[0]; }
  function data(sub, sec, t){
    return {batch: S.batch, sectionName: sec, subjectKey: sub, teacherUid: t.id, teacherName: t.name || '', updatedAt: TS()};
  }

  function load(){
    return Promise.all([ctx.school.collection('students').get(), ctx.get('staff'), ctx.school.collection('resultsAssign').get()]).then(function(r){
      students = []; r[0].forEach(function(d){ students.push(d.data()); });
      teachers = r[1].filter(function(s){ return s.active && (s.roles || []).indexOf('teacher') > -1; })
        .sort(function(a, b){ return (a.name || '').localeCompare(b.name || ''); });
      assigns = {}; r[2].forEach(function(d){ assigns[d.id] = d.data(); });
    });
  }

  function uniq(list){ var o = {}; list.forEach(function(x){ if (x) o[x] = 1; }); return Object.keys(o).sort(); }
  function batches(){ return uniq(students.map(function(s){ return s.batch; })); }
  function sections(){ return uniq(students.filter(function(s){ return s.batch === S.batch; }).map(function(s){ return s.sectionName; })); }

  function draw(){
    var bs = batches();
    if (bs.indexOf(S.batch) < 0) S.batch = bs[bs.length - 1] || '';
    var secs = sections();
    if (secs.indexOf(S.section) < 0) S.section = secs[0] || '';

    var h = '<a class="hint-text" href="results-admin.html" style="display:block;margin-bottom:10px">&lsaquo; Results</a>';
    if (!students.length){
      app.innerHTML = h + '<div class="card"><div class="hint-text">Import students first.</div></div>'; return;
    }
    if (!teachers.length) h += '<div class="warn" style="cursor:default"><div style="font-size:22px">\u26A0\uFE0F</div><div><div class="warn-t">No active teachers found</div></div></div>';

    h += '<div class="card"><div class="field"><label>Batch</label><select id="raBatch">' +
      bs.map(function(b){ return '<option' + (b === S.batch ? ' selected' : '') + '>' + esc(b) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>Section</label><select id="raSec">' +
      secs.map(function(s){ return '<option' + (s === S.section ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select></div></div>';

    h += '<div class="card"><div class="card-title" style="margin-bottom:4px">Marks entry teacher &middot; ' + esc(S.section) + '</div>' +
      '<div class="hint-text" style="margin-bottom:10px">Choose who enters marks for each subject. Tap \u2913 to give the same teacher this subject in <b>all sections</b> of the batch.</div>';
    RS_SUBJECTS.forEach(function(s){
      var a = assigns[aid(S.batch, s.key, S.section)], cur = a ? a.teacherUid : '';
      h += '<div class="list-row" style="gap:6px"><div class="row-info"><div class="row-name" style="white-space:normal;font-size:12px">' + esc(s.label) + '</div></div>' +
        '<select class="raT" data-k="' + esc(s.key) + '" style="width:150px;padding:9px 8px;border-radius:10px;border:1.5px solid var(--border);background:var(--input-bg);font-family:inherit;font-size:13px">' +
        '<option value="">- none -</option>' +
        teachers.map(function(t){ return '<option value="' + esc(t.id) + '"' + (t.id === cur ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') +
        '</select><button class="act-btn btn-dup raAll" data-k="' + esc(s.key) + '" title="Same teacher in all sections">\u2913</button></div>';
    });
    h += '</div>';
    app.innerHTML = h;

    document.getElementById('raBatch').onchange = function(){ S.batch = this.value; S.section = ''; draw(); };
    document.getElementById('raSec').onchange = function(){ S.section = this.value; draw(); };

    Array.prototype.forEach.call(document.querySelectorAll('.raT'), function(sel){
      sel.onchange = function(){
        var key = sel.getAttribute('data-k'), id = aid(S.batch, key, S.section), t = teacherOf(sel.value), p;
        if (t) p = ref(id).set(data(key, S.section, t)); else p = ref(id).delete();
        p.then(function(){
          if (t) assigns[id] = {teacherUid: t.id, teacherName: t.name, batch: S.batch, sectionName: S.section, subjectKey: key};
          else delete assigns[id];
          log((t ? 'Assigned ' + t.name : 'Removed teacher') + ' for ' + key + ' (' + S.batch + ' ' + S.section + ')');
          EV.toast(t ? 'Assigned to ' + t.name : 'Assignment removed', 'success');
        }).catch(function(e){ EV.toast('Failed: ' + (e.code || e.message), 'error'); draw(); });
      };
    });

    Array.prototype.forEach.call(document.querySelectorAll('.raAll'), function(b){
      b.onclick = function(){
        var key = b.getAttribute('data-k');
        var sel = document.querySelector('.raT[data-k="' + key + '"]'), t = teacherOf(sel.value);
        if (!t){ EV.toast('Choose a teacher in that row first', 'error'); return; }
        EV.confirm('Assign ' + t.name + ' to all sections?', key + ' in every section of batch ' + S.batch + '. Existing teachers for this subject will be replaced.', 'Assign', function(){
          var list = sections().slice(), i = 0;
          function next(){
            if (i >= list.length) return Promise.resolve();
            var bt = ctx.db.batch();
            list.slice(i, i + 3).forEach(function(sec){
              var id = aid(S.batch, key, sec);
              bt.set(ref(id), data(key, sec, t));
              assigns[id] = {teacherUid: t.id, teacherName: t.name, batch: S.batch, sectionName: sec, subjectKey: key};
            });
            i += 3;
            return bt.commit().then(next);
          }
          next().then(function(){
            log('Assigned ' + t.name + ' for ' + key + ' in all sections (' + S.batch + ')');
            EV.toast('Assigned in ' + list.length + ' sections', 'success'); draw();
          }).catch(function(e){ EV.toast('Failed: ' + (e.code || e.message), 'error'); });
        });
      };
    });
  }

  load().then(draw).catch(function(e){
    app.innerHTML = '<div class="card"><div class="card-title">Could not load</div><div class="hint-text">' + esc(e.code || e.message) + '</div></div>';
  });
}