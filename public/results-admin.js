/* results-admin.js - Results module, Step 1: on/off switch + student CSV import */
function initResultsAdmin(){
  EV.init({page:'results-admin', allowed:['superadmin','vp'], ready: buildResultsAdmin});
}

function buildResultsAdmin(ctx){
  var esc = EV.esc, app = document.getElementById('app');
  var on = (ctx.schoolDoc.features || {}).results === true;
  var isSA = ctx.role === 'superadmin';
  var students = [];

  function log(mod, action, targetId, summary){
    return ctx.school.collection('auditLog').add({
      at: firebase.firestore.FieldValue.serverTimestamp(),
      actorUid: ctx.user.uid, actorName: ctx.staff.name || '', actorRole: ctx.role,
      module: mod, action: action, targetType: 'results', targetId: targetId, summary: summary
    }).catch(function(){});
  }

  /* ---------- CSV reading ---------- */
  function parseCSV(text){
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    var rows = [], row = [], cell = '', q = false, i, c;
    for (i = 0; i < text.length; i++){
      c = text[i];
      if (q){
        if (c === '"'){ if (text[i + 1] === '"'){ cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ','){ row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r'){
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    if (cell !== '' || row.length){ row.push(cell); rows.push(row); }
    return rows;
  }

  function readStudents(text){
    var rows = parseCSV(text), hi = -1, r;
    for (r = 0; r < Math.min(rows.length, 6); r++){
      var low = rows[r].map(function(x){ return x.trim().toLowerCase(); });
      if (low.indexOf('roll') > -1 && low.indexOf('name') > -1){ hi = r; break; }
    }
    if (hi < 0) return {error: 'Could not find a header row with "Roll" and "Name".'};
    var head = rows[hi].map(function(x){ return x.trim().toLowerCase(); });
    function col(){
      for (var k = 0; k < arguments.length; k++){ var i = head.indexOf(arguments[k]); if (i > -1) return i; }
      return -1;
    }
    var C = {roll: col('roll'), name: col('name'), program: col('programname', 'program'),
             group: col('groupname', 'group'), section: col('sectionname', 'section'),
             cat: col('studentcatname', 'category'), house: col('housename', 'house')};
    function get(row, i){ return i < 0 || row[i] === undefined ? '' : String(row[i]).trim(); }

    var out = [], seen = {}, skipped = 0, dup = 0;
    for (r = hi + 1; r < rows.length; r++){
      var row = rows[r];
      var roll = get(row, C.roll).replace(/\.0+$/, '');
      var name = get(row, C.name);
      if (!roll && !name) continue;                       // empty line
      if (!roll || !name || /\//.test(roll)){ skipped++; continue; }
      if (seen[roll]){ dup++; continue; }
      seen[roll] = 1;
      out.push({roll: roll, name: name, program: get(row, C.program), groupName: get(row, C.group),
                sectionName: get(row, C.section), category: get(row, C.cat), house: get(row, C.house), active: true});
    }
    if (!out.length) return {error: 'No students found in this file.'};
    return {students: out, skipped: skipped, dup: dup};
  }

  /* ---------- screen ---------- */
  function showPreview(res){
    var box = document.getElementById('rsPreview');
    students = [];
    if (res.error){
      box.innerHTML = '<div class="warn" style="cursor:default"><div style="font-size:22px">\u26A0\uFE0F</div><div><div class="warn-t">' + esc(res.error) + '</div></div></div>';
      return;
    }
    students = res.students;
    var by = {};
    students.forEach(function(s){ var k = s.sectionName || '-'; by[k] = (by[k] || 0) + 1; });
    var h = '<div class="hint-text" style="margin:6px 0 10px"><b>' + students.length + '</b> students found &middot; ' +
      Object.keys(by).map(function(k){ return esc(k) + ': ' + by[k]; }).join(' &middot; ') + '</div>';
    students.slice(0, 5).forEach(function(s){
      h += '<div class="list-row"><div class="avatar">' + esc(EV.initials(s.name)) + '</div><div class="row-info">' +
        '<div class="row-name">' + esc(s.name) + '</div><div class="row-sub">' +
        esc([s.roll, s.program, s.groupName, s.sectionName].filter(Boolean).join(' \u00B7 ')) + '</div></div></div>';
    });
    if (students.length > 5) h += '<div class="hint-text" style="margin-top:8px">...and ' + (students.length - 5) + ' more</div>';
    if (res.skipped || res.dup) h += '<div class="hint-text" style="margin-top:8px;color:var(--warning)">Skipped: ' +
      res.skipped + ' row(s) missing roll or name, ' + res.dup + ' duplicate roll(s).</div>';
    h += '<button class="btn-primary full" id="rsImport" style="margin-top:14px">Import ' + students.length + ' students</button>';
    box.innerHTML = h;
    var b = document.getElementById('rsBatch');
    if (!b.value) b.value = students[0].roll.slice(0, 4);
    document.getElementById('rsImport').onclick = doImport;
  }

  function commitSmall(fns){
    var size = 3, i = 0, total = fns.length;
    var btn = document.getElementById('rsImport');
    function next(){
      if (i >= total) return Promise.resolve();
      var b = ctx.db.batch();
      fns.slice(i, i + size).forEach(function(f){ f(b); });
      i += size;
      if (btn) btn.textContent = 'Importing ' + Math.min(i, total) + ' / ' + total + '...';
      return b.commit().then(next);
    }
    return next();
  }

  function doImport(){
    var batch = document.getElementById('rsBatch').value.trim();
    if (!batch){ EV.toast('Please enter the batch', 'error'); return; }
    EV.confirm('Import ' + students.length + ' students?', 'Students with the same roll will be updated.', 'Import', function(){
      var btn = document.getElementById('rsImport'); btn.disabled = true; btn.textContent = 'Importing...';
      var ts = firebase.firestore.FieldValue.serverTimestamp();
      var fns = students.map(function(s){
        return function(b){
          var d = {}; for (var k in s) d[k] = s[k];
          d.batch = batch; d.importedAt = ts;
          b.set(ctx.school.collection('students').doc(s.roll), d);
        };
      });
        commitSmall(fns).then(function(){
        log('results', 'import', 'students', 'Imported ' + students.length + ' students (batch ' + batch + ')');
        EV.toast(students.length + ' students imported', 'success');
        students = []; draw();
      }).catch(function(e){
        btn.disabled = false; btn.textContent = 'Import ' + students.length + ' students';
        EV.toast('Import failed: ' + (e.code || e.message), 'error');
      });
    });
  }

  function draw(){
    var h = '<div class="card"><div class="card-head"><div class="card-title">\uD83D\uDCDD Results module</div>' +
      '<span class="mod-pill ' + (on ? 'mod-on' : 'mod-off') + '" style="margin:0">' + (on ? 'ON' : 'OFF') + '</span></div>' +
      '<div class="hint-text">' + (on ? 'Results is on. You can import students below.' : 'Results is off. Nothing changes in the app until you turn it on.') + '</div>';
    if (isSA) h += '<button class="btn-primary full" id="rsToggle" style="margin-top:12px">' + (on ? 'Turn OFF' : 'Turn ON') + '</button>';
    else if (!on) h += '<div class="hint-text" style="margin-top:8px">Ask the Super Admin to turn Results on.</div>';
    h += '</div>';
      if (on){
      h += '<button class="wide-btn" onclick="location.href=\'results-exams.html\'">\uD83D\uDCDD Exams &amp; grade scale</button>';
      h += '<button class="wide-btn" onclick="location.href=\'results-components.html\'">\uD83E\uDDE9 Exam structure</button>';
      h += '<button class="wide-btn" onclick="location.href=\'results-rules.html\'">\uD83D\uDCD0 Subjects &amp; pass rules</button>';
      h += '<button class="wide-btn" onclick="location.href=\'results-combos.html\'">\uD83E\uDDD1\u200D\uD83C\uDF93 Student subjects</button>';
      h += '<button class="wide-btn" onclick="location.href=\'results-assign.html\'">\uD83D\uDC69\u200D\uD83C\uDFEB Assign teachers</button>';
      h += '<button class="wide-btn" onclick="location.href=\'results-teacher.html\'">\u270D\uFE0F Enter marks</button>';
      h += '<button class="wide-btn" onclick="location.href=\'results-report.html\'">\uD83D\uDCCA Result summary &amp; report cards</button>';
      h += '<div class="card"><div class="card-head"><div class="card-title">Import students (CSV)</div><span class="hint-text" id="rsCount"></span></div>' +

    '<div class="hint-text" style="margin-bottom:12px">In Google Sheets: File &rarr; Download &rarr; Comma-separated values (.csv). The file needs the columns <b>Roll</b> and <b>Name</b>. ProgramName, GroupName, SectionName, StudentCatName and HouseName are used if present.</div>' +
        '<div class="field"><label>Batch</label><input id="rsBatch" placeholder="e.g. 2028"></div>' +
        '<div class="field"><label>CSV file</label><input type="file" id="rsFile" accept=".csv,text/csv"></div>' +
        '<div id="rsPreview"></div></div>' +
        '<div class="card"><div class="card-head"><div class="card-title">Saved students</div></div>' +
        '<div class="field"><input id="rsSearch" placeholder="Search name or roll"></div>' +
        '<div class="field"><select id="rsSec"><option value="">All sections</option></select></div>' +
        '<div id="rsList"><div class="hint-text">Loading...</div></div></div>';
    }
    app.innerHTML = h;

    var t = document.getElementById('rsToggle');
    if (t) t.onclick = function(){
      var next = !on;
      EV.confirm(next ? 'Turn Results ON?' : 'Turn Results OFF?',
        next ? 'Admins and teachers will be able to use the Results module.' : 'Results pages will stop working. Saved data is kept.',
        next ? 'Turn ON' : 'Turn OFF', function(){
          ctx.school.update({'features.results': next}).then(function(){
            on = next;
            try { localStorage.removeItem('ev_shell_' + SCHOOL_ID); } catch(e){}
            log('settings', 'update', 'results', 'Results module turned ' + (next ? 'ON' : 'OFF'));
            EV.toast('Results is now ' + (next ? 'ON' : 'OFF'), 'success');
            draw();
          }).catch(function(e){ EV.toast('Failed: ' + (e.code || e.message), 'error'); });
        });
    };

    if (on){
      ctx.school.collection('students').get().then(function(s){
        var el = document.getElementById('rsCount'); if (el) el.textContent = s.size + ' saved';
        var all = []; s.forEach(function(d){ all.push(d.data()); });
        all.sort(function(a, b){ return a.roll.localeCompare(b.roll, undefined, {numeric: true}); });
        var secs = {}; all.forEach(function(x){ if (x.sectionName) secs[x.sectionName] = 1; });
        var sel = document.getElementById('rsSec');
        Object.keys(secs).sort().forEach(function(k){ sel.insertAdjacentHTML('beforeend', '<option>' + esc(k) + '</option>'); });
        function show(){
          var q = document.getElementById('rsSearch').value.trim().toLowerCase(), sc = sel.value;
          var rows = all.filter(function(x){
            return (!sc || x.sectionName === sc) && (!q || x.name.toLowerCase().indexOf(q) > -1 || x.roll.indexOf(q) > -1);
          });
          var h2 = '<div class="hint-text" style="margin-bottom:8px">' + rows.length + ' students' + (rows.length > 50 ? ' (showing first 50)' : '') + '</div>';
          rows.slice(0, 50).forEach(function(x){
            h2 += '<div class="list-row"><div class="avatar">' + esc(EV.initials(x.name)) + '</div><div class="row-info">' +
              '<div class="row-name">' + esc(x.name) + '</div><div class="row-sub">' +
              esc([x.roll, x.program, x.groupName, x.sectionName].filter(Boolean).join(' \u00B7 ')) + '</div></div></div>';
          });
          document.getElementById('rsList').innerHTML = h2;
        }
        document.getElementById('rsSearch').oninput = show; sel.onchange = show; show();
      }).catch(function(e){
        var l = document.getElementById('rsList'); if (l) l.innerHTML = '<div class="hint-text">Could not load: ' + esc(e.code || e.message) + '</div>';
      });
      document.getElementById('rsFile').onchange = function(e){
        var f = e.target.files[0]; if (!f) return;
        var rd = new FileReader();
        rd.onload = function(){ showPreview(readStudents(String(rd.result))); };
        rd.readAsText(f, 'utf-8');
      };
    }
  }

  draw();
}