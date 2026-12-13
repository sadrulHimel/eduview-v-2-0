/* results-settings.js - report card details: school header, principal, class teachers */
function initResultsSettings(){
  EV.init({page:'results-settings', allowed:['superadmin','vp'], ready: buildResultsSettings});
}

function buildResultsSettings(ctx){
  var esc = EV.esc, app = document.getElementById('app');
  if ((ctx.schoolDoc.features || {}).results !== true){
    app.innerHTML = '<div class="card"><div class="card-title">Results is OFF</div>' +
      '<div class="hint-text" style="margin:8px 0 12px">Turn it on from the Results page first.</div>' +
      '<button class="btn-primary full" onclick="location.href=\'results-admin.html\'">Go to Results</button></div>';
    return;
  }

  var TS = firebase.firestore.FieldValue.serverTimestamp, DEL = firebase.firestore.FieldValue.delete;
  var DEF = {
    SCHOOL: 'NAVY ANCHORAGE SCHOOL AND COLLEGE DHAKA',
    ADDRESS: 'Khilkhet Naval Area, Namapara, Khilkhet, Dhaka-1229',
    CONTACT: 'Email: anchoragedhaka@gmail.com | Web: www.nascd.edu.bd',
    CODES: 'EIIN: 135574, School Code: 1415, College Code: 1360',
    SESSION: '2026-2027', SHIFT: 'Morning', VERSION: 'English',
    principalName: 'CAPTAIN ZAHID HOSSAIN, (Edn), PhD, BN', principalRole: 'Principal'
  };
  var report = {}, ct = {}, students = [], teachers = [], assigns = [], S = {batch: ''};

  function val(k){ return (report[k] !== undefined && report[k] !== '') ? report[k] : DEF[k]; }
  function log(summary){
    return ctx.school.collection('auditLog').add({
      at: TS(), actorUid: ctx.user.uid, actorName: ctx.staff.name || '', actorRole: ctx.role,
      module: 'results', action: 'update', targetType: 'settings', targetId: 'report', summary: summary
    }).catch(function(){});
  }
  function load(){
    return Promise.all([
      ctx.school.collection('resultsConfig').doc('report').get(),
      ctx.school.collection('resultsConfig').doc('classTeachers').get(),
      ctx.school.collection('students').get(),
      ctx.get('staff'),
      ctx.school.collection('resultsAssign').get()
    ]).then(function(r){
      report = r[0].exists ? r[0].data() : {};
      ct = r[1].exists ? (r[1].data().map || {}) : {};
      students = []; r[2].forEach(function(d){ students.push(d.data()); });
      teachers = r[3].filter(function(s){ return s.active && (s.roles || []).indexOf('teacher') > -1; })
        .sort(function(a, b){ return (a.name || '').localeCompare(b.name || ''); });
      assigns = []; r[4].forEach(function(d){ assigns.push(d.data()); });
    });
  }
  function uniq(a){ var o = {}; a.forEach(function(x){ if (x) o[x] = 1; }); return Object.keys(o).sort(); }
  function sections(){ return uniq(students.filter(function(s){ return s.batch === S.batch; }).map(function(s){ return s.sectionName; })); }
  function teacherOf(uid){ return teachers.filter(function(t){ return t.id === uid; })[0]; }
  function fld(id, label, v){ return '<div class="field"><label>' + label + '</label><input id="' + id + '" value="' + esc(v) + '"></div>'; }
  function v(id){ return document.getElementById(id).value.trim(); }

  function warnHtml(sec, uid){
    if (!uid) return '';
    var ok = assigns.some(function(a){ return a.batch === S.batch && a.sectionName === sec && a.teacherUid === uid; });
    return ok ? '' : '<div class="hint-text" style="color:var(--warning);margin-bottom:8px">This teacher has no marks-entry subject in this section yet. Assign one under Assign teachers, so they can enter attendance.</div>';
  }

  function draw(){
    var batches = uniq(students.map(function(s){ return s.batch; }));
    if (batches.indexOf(S.batch) < 0) S.batch = batches[batches.length - 1] || '';
    var h = '<a class="hint-text" href="results-admin.html" style="display:block;margin-bottom:10px">&lsaquo; Results</a>';

    h += '<div class="card"><div class="card-title" style="margin-bottom:12px">School details on the report card</div>' +
      fld('rsSchool', 'School name', val('SCHOOL')) + fld('rsAddr', 'Address', val('ADDRESS')) +
      fld('rsContact', 'Contact line (email, website)', val('CONTACT')) + fld('rsCodes', 'Codes line (EIIN, school code, college code)', val('CODES')) +
      '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">' + fld('rsSession', 'Session', val('SESSION')) +
      fld('rsShift', 'Shift', val('SHIFT')) + fld('rsVersion', 'Version', val('VERSION')) + '</div></div>';

    h += '<div class="card"><div class="card-title" style="margin-bottom:12px">Principal</div>' +
      fld('rsPName', 'Name (as printed above the signature line)', val('principalName')) +
      '<div class="field"><label>Designation / details (each line is printed on a new line)</label><textarea id="rsPRole">' + esc(val('principalRole')) + '</textarea></div></div>' +
      '<button class="btn-primary full" id="rsSaveReport">Save school and principal details</button>';

    h += '<div class="sec-title" style="margin-top:22px">Class teachers</div>';
    if (!students.length){
      h += '<div class="card"><div class="hint-text">Import students first.</div></div>';
    } else {
      h += '<div class="card"><div class="field" style="margin:0"><label>Batch</label><select id="rsBatch">' +
        batches.map(function(b){ return '<option' + (b === S.batch ? ' selected' : '') + '>' + esc(b) + '</option>'; }).join('') + '</select></div>' +
        '<div class="hint-text" style="margin-top:8px">The class teacher is printed on the report card, and enters the attendance marks for the section. They must also have a marks-entry subject in that section.</div></div>';
      sections().forEach(function(sec, i){
        var c = ct[S.batch + '__' + sec] || {};
        h += '<div class="card"><div class="card-title" style="margin-bottom:10px">' + esc(sec) + '</div>' +
          '<div class="field"><label>Teacher</label><select class="ctSel" data-i="' + i + '"><option value="">Other (type the name)</option>' +
          teachers.map(function(t){ return '<option value="' + esc(t.id) + '"' + (t.id === c.uid ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</select></div>' +
          '<div class="field"><label>Name on the report card</label><input class="ctName" data-i="' + i + '" value="' + esc(c.name || '') + '"></div>' +
          '<div class="field"><label>Designation</label><input class="ctDes" data-i="' + i + '" value="' + esc(c.designation || 'Class Teacher') + '"></div>' +
          '<div class="ctWarn" data-i="' + i + '">' + warnHtml(sec, c.uid) + '</div>' +
          '<button class="btn-primary full ctSave" data-i="' + i + '">Save ' + esc(sec) + '</button></div>';
      });
    }
    app.innerHTML = h;

    document.getElementById('rsSaveReport').onclick = function(){
      var d = {SCHOOL: v('rsSchool'), ADDRESS: v('rsAddr'), CONTACT: v('rsContact'), CODES: v('rsCodes'),
               SESSION: v('rsSession'), SHIFT: v('rsShift'), VERSION: v('rsVersion'),
               principalName: v('rsPName'), principalRole: v('rsPRole'), updatedAt: TS()};
      if (!d.SCHOOL){ EV.toast('School name is needed', 'error'); return; }
      ctx.school.collection('resultsConfig').doc('report').set(d, {merge: true}).then(function(){
        report = d;
        log('Updated report card school and principal details');
        EV.toast('Saved', 'success');
      }).catch(function(e){ EV.toast('Failed: ' + (e.code || e.message), 'error'); });
    };

    var bs = document.getElementById('rsBatch');
    if (bs) bs.onchange = function(){ S.batch = this.value; draw(); };
    var secs = sections();

    Array.prototype.forEach.call(document.querySelectorAll('.ctSel'), function(sel){
      sel.onchange = function(){
        var i = sel.getAttribute('data-i'), t = teacherOf(sel.value);
        var nm = document.querySelector('.ctName[data-i="' + i + '"]'), ds = document.querySelector('.ctDes[data-i="' + i + '"]');
        if (t){
          nm.value = t.name || '';
          ds.value = (t.profile && t.profile.designation) ? t.profile.designation : 'Class Teacher';
        }
        document.querySelector('.ctWarn[data-i="' + i + '"]').innerHTML = warnHtml(secs[+i], sel.value);
      };
    });

    Array.prototype.forEach.call(document.querySelectorAll('.ctSave'), function(b){
      b.onclick = function(){
        var i = b.getAttribute('data-i'), sec = secs[+i], key = S.batch + '__' + sec;
        var uid = document.querySelector('.ctSel[data-i="' + i + '"]').value;
        var name = document.querySelector('.ctName[data-i="' + i + '"]').value.trim();
        var des = document.querySelector('.ctDes[data-i="' + i + '"]').value.trim() || 'Class Teacher';
        var entry = {}; entry[key] = name ? {uid: uid, name: name, designation: des} : DEL();
        ctx.school.collection('resultsConfig').doc('classTeachers').set({map: entry, updatedAt: TS()}, {merge: true}).then(function(){
          if (name) ct[key] = {uid: uid, name: name, designation: des}; else delete ct[key];
          log((name ? 'Set class teacher of ' : 'Removed class teacher of ') + sec + ' (' + S.batch + ')' + (name ? ': ' + name : ''));
          EV.toast(name ? 'Saved' : 'Removed', 'success');
        }).catch(function(e){ EV.toast('Failed: ' + (e.code || e.message), 'error'); });
      };
    });
  }

  load().then(draw).catch(function(e){
    app.innerHTML = '<div class="card"><div class="card-title">Could not load</div><div class="hint-text">' + esc(e.code || e.message) + '</div></div>';
  });
}