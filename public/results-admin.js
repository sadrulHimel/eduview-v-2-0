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

  var CSS = '<style id="rhCss">' +
    '.rh-bar{display:flex;align-items:center;gap:10px;background:var(--card);border-radius:var(--radius);box-shadow:var(--shadow);padding:12px 14px;margin-bottom:14px}' +
    '.rh-bar .rh-t{flex:1;min-width:0}.rh-bar b{font-size:15px;display:block}.rh-bar small{font-size:12px;color:var(--muted)}' +
    '.rh-off{border:1.5px solid var(--border);background:transparent;color:var(--error);border-radius:10px;padding:7px 12px;font:600 12px "Plus Jakarta Sans",sans-serif;cursor:pointer}' +
    '.rh-quick{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:18px}' +
    '.rh-big{border:none;border-radius:16px;padding:16px 12px;text-align:left;color:#fff;cursor:pointer;font-family:"Plus Jakarta Sans",sans-serif;background:linear-gradient(135deg,var(--navy),var(--accent));box-shadow:var(--shadow)}' +
    '.rh-big:active{transform:scale(.98)}.rh-big .ic{font-size:26px;display:block;margin-bottom:8px}.rh-big b{font-size:15px;display:block}.rh-big small{font-size:12px;opacity:.8}' +
    '.rh-h{font-size:11px;font-weight:700;letter-spacing:.08em;color:var(--muted);margin:4px 4px 8px;text-transform:uppercase}' +
    '.rh-list{background:var(--card);border-radius:var(--radius);box-shadow:var(--shadow);margin-bottom:18px;overflow:hidden}' +
    '.rh-row{display:flex;align-items:center;gap:12px;width:100%;border:none;background:transparent;padding:13px 14px;text-align:left;cursor:pointer;font-family:"Plus Jakarta Sans",sans-serif;color:var(--text);border-bottom:1px solid var(--border)}' +
    '.rh-row:last-child{border-bottom:none}.rh-row:active{background:var(--input-bg)}' +
    '.rh-n{flex:0 0 26px;height:26px;border-radius:50%;background:var(--input-bg);color:var(--navy);font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center}' +
    '.rh-tx{flex:1;min-width:0}.rh-tx b{display:block;font-size:14px;font-weight:600}.rh-tx small{display:block;font-size:12px;color:var(--muted);margin-top:1px}' +
    '.rh-go{color:var(--muted);font-size:20px;line-height:1}' +
    '.rh-det{background:var(--card);border-radius:var(--radius);box-shadow:var(--shadow);margin-bottom:12px;padding:0 14px}' +
    '.rh-det summary{list-style:none;cursor:pointer;padding:14px 0;font-size:14px;font-weight:600;display:flex;align-items:center;justify-content:space-between}' +
    '.rh-det summary::-webkit-details-marker{display:none}.rh-det summary:after{content:"\\203A";font-size:20px;color:var(--muted);transition:transform .2s}' +
    '.rh-det[open] summary:after{transform:rotate(90deg)}.rh-det .in{padding-bottom:14px}' +
    '</style>';

  function row(n, icon, title, sub, href){
    return '<button class="rh-row" onclick="' + href + '"><span class="rh-n">' + n + '</span><span style="font-size:20px">' + icon + '</span>' +
      '<span class="rh-tx"><b>' + title + '</b><small>' + sub + '</small></span><span class="rh-go">›</span></button>';
  }
  function go(f){ return "location.href='" + f + "'"; }

  function draw(){
    var h = CSS + '<div class="rh-bar"><div class="rh-t"><b>📝 Results</b><small>' +
      (on ? 'Module is on' : 'Module is off. Nothing changes in the app until you turn it on.') + '</small></div>' +
      '<span class="mod-pill ' + (on ? 'mod-on' : 'mod-off') + '" style="margin:0">' + (on ? 'ON' : 'OFF') + '</span>';
    if (isSA) h += '<button class="' + (on ? 'rh-off' : 'btn-sm') + '" id="rsToggle">' + (on ? 'Turn off' : 'Turn ON') + '</button>';
    h += '</div>';
    if (!on && !isSA) h += '<div class="hint-text" style="margin:0 4px">Ask the Super Admin to turn Results on.</div>';
    if (on){
      h += '<div class="rh-quick">' +
        '<button class="rh-big" onclick="' + go('results-teacher.html') + '"><span class="ic">✍️</span><b>Enter marks</b><small>Type marks for a subject</small></button>' +
        '<button class="rh-big" onclick="' + go('results-report.html') + '"><span class="ic">📊</span><b>Report cards</b><small>Summary, ranks &amp; PDFs</small></button></div>';
      h += '<div class="rh-h">Set up &middot; in this order</div><div class="rh-list">' +
        row(1, '🧑‍🎓', 'Students', 'Import from a CSV file, view saved students', "var d=document.getElementById('rsStudents');d.open=true;d.scrollIntoView({behavior:'smooth'})") +
        row(2, '📝', 'Exams &amp; grade scale', 'Create exams, open or lock marks entry, set grades', go('results-exams.html')) +
        row(3, '🧩', 'Exam structure', 'Written, quizzes and attendance weights', go('results-components.html')) +
        row(4, '📐', 'Subjects &amp; pass rules', 'Subject list, order and pass marks', go('results-rules.html')) +
        row(5, '📚', 'Student subjects', 'Subject groups and 4th subject per student', go('results-combos.html')) +
        row(6, '👩‍🏫', 'Assign teachers', 'Who enters marks for each subject and section', go('results-assign.html')) +
        '</div>';
      h += '<div class="rh-h">Students</div><div id="rsStudents-wrap">' +
        '<details class="rh-det" id="rsStudents"><summary>Import students (CSV)</summary><div class="in">' +
        '<div class="hint-text" style="margin-bottom:12px">In Google Sheets: File &rarr; Download &rarr; Comma-separated values (.csv). The file needs the columns <b>Roll</b> and <b>Name</b>. ProgramName, GroupName, SectionName, StudentCatName and HouseName are used if present.</div>' +
        '<div class="field"><label>Batch</label><input id="rsBatch" placeholder="e.g. 2028"></div>' +
        '<div class="field"><label>CSV file</label><input type="file" id="rsFile" accept=".csv,text/csv"></div>' +
        '<div id="rsPreview"></div></div></details>' +
        '<details class="rh-det"><summary><span>Saved students <span class="hint-text" id="rsCount" style="font-weight:400;margin-left:6px"></span></span></summary><div class="in">' +
        '<div class="field"><input id="rsSearch" placeholder="Search name or roll"></div>' +
        '<div class="field"><select id="rsSec"><option value="">All sections</option></select></div>' +
        '<div id="rsList"><div class="hint-text">Loading...</div></div></div></details></div>';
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