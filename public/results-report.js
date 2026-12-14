/* results-report.js - Results module, Step 4: calculation + report card (print / save as PDF) */

/* ---- Things to correct later ---- */
var RC = {
  SCHOOL: 'NAVY ANCHORAGE SCHOOL AND COLLEGE DHAKA',
  ADDRESS: 'Khilkhet Naval Area, Namapara, Khilkhet, Dhaka-1229',
  CONTACT: 'Email: anchoragedhaka@gmail.com | Web: www.nascd.edu.bd',
  CODES: 'EIIN: 135574, School Code: 1415, College Code: 1360',
  SESSION: '2026-2027',
  SHIFT: 'Morning',
  VERSION: 'English',
  CLASS_TEACHER: 'SADRUL ALAM HIMEL',            // used for every section
  CLASS_TEACHERS: {},                            // per section, e.g. {'Halda': 'NAME'}
  PRINCIPAL: ['CAPTAIN ZAHID HOSSAIN, (Edn),', 'PhD, BN'],
  FOURTH: ['ED'],                                // 4th subject keys (only grade point above 2 is counted)
  FOURTH_BASE: 2,
  QUIZ_MAX: 20                                   // each quiz is out of this
};

function n_(v){
  if (v === undefined || v === null || v === '') return null;
  var x = Number(v);
  return isNaN(x) ? null : x;
}
function f2_(v){ return (Math.round(v * 100) / 100).toFixed(2); }
function t2_(v){ return String(Math.round(v * 100) / 100); }

/* ---------------- calculation ---------------- */
function calcAll(exam, students, marks, scale){
  var byRoll = {};
  marks.forEach(function(m){ (byRoll[m.roll] = byRoll[m.roll] || {})[m.subjectKey] = m.scores || {}; });
  var sc = scale.slice().sort(function(a, b){ return b.min - a.min; });
  function gradeOf(t){
    for (var i = 0; i < sc.length; i++) if (t >= sc[i].min) return sc[i];
    return sc[sc.length - 1];
  }
  function gpaLetter(g){
    for (var i = 0; i < sc.length; i++) if (g >= sc[i].gp) return sc[i].letter;
    return sc[sc.length - 1].letter;
  }
  var ew = exam.examWeight, qw = exam.quizWeight, out = [], highest = {};

  students.forEach(function(st){
    if (exam.batch && st.batch !== exam.batch) return;
    var sm = byRoll[st.roll];
    if (!sm) return;
    var subs = [];
    (exam.subjects || []).forEach(function(es){
      var s = sm[es.key];
      if (!s) return;
      var qs = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6'].map(function(k){ return n_(s[k]); }).filter(function(v){ return v !== null; });
      var mcq = n_(s.mcq), cq = n_(s.cq), pr = n_(s.practical);
      var parts = [cq, mcq, pr].filter(function(v){ return v !== null; });
      if (!qs.length && !parts.length) return;
      var full = (es.cq || 0) + (es.mcq || 0) + (es.practical || 0) || 100;
      var examTotal = parts.length ? parts.reduce(function(a, b){ return a + b; }, 0) : null;
      var quizAvg = qs.length ? qs.reduce(function(a, b){ return a + b; }, 0) / qs.length : null;
      var con = examTotal === null ? 0 : examTotal / full * ew;
      var quizPart = quizAvg === null ? 0 : quizAvg / RC.QUIZ_MAX * qw;
      var raw = con + quizPart, total = Math.round(raw), g = gradeOf(total);
      subs.push({key: es.key, label: es.label, quiz: quizAvg === null ? null : quizPart, mcq: mcq, cq: cq, prac: pr,
                 examTotal: examTotal, con: con, raw: raw, total: total, letter: g.letter, gp: g.gp,
                 fourth: RC.FOURTH.indexOf(es.key) > -1, full: 100});
      if (!(es.key in highest) || raw > highest[es.key]) highest[es.key] = raw;
    });
    if (!subs.length) return;

    var sumGP = 0, count = 0, bonus = 0, fail = false, totR = 0, totF = 0;
    subs.forEach(function(s){
      totR += s.total; totF += s.raw;
      if (s.fourth) bonus += Math.max(0, s.gp - RC.FOURTH_BASE);
      else { if (s.gp === 0) fail = true; sumGP += s.gp; count++; }
    });
    var passed = !fail && count > 0;
    var gpa = passed ? Math.min(5, (sumGP + bonus) / count) : 0;
    out.push({st: st, subs: subs, totalRounded: totR, totalFrac: Math.round(totF * 100) / 100,
              totalGP: sumGP + bonus, passed: passed, gpa: gpa, gpaLetter: passed ? gpaLetter(gpa) : sc[sc.length - 1].letter});
  });

  out.forEach(function(r){ r.subs.forEach(function(s){ s.highest = highest[s.key]; }); });

  function rank(field, key){
    var g = {};
    out.filter(function(r){ return r.passed; }).forEach(function(r){ var k = r.st[field] || '-'; (g[k] = g[k] || []).push(r); });
    Object.keys(g).forEach(function(k){
      var a = g[k].sort(function(x, y){ return y.totalFrac - x.totalFrac; });
      a.forEach(function(r, i){ r[key] = (i > 0 && r.totalFrac === a[i - 1].totalFrac) ? a[i - 1][key] : i + 1; });
    });
  }
  rank('sectionName', 'rankSection');
  rank('groupName', 'rankGroup');
  out.sort(function(a, b){ return a.st.roll.localeCompare(b.st.roll, undefined, {numeric: true}); });
  return out;
}

/* ---------------- styles (screen preview + print) ---------------- */
function injectReportStyle_(){
  if (document.getElementById('tcStyle')) return;
  var css =
    '#tcView{position:fixed;inset:0;z-index:5000;background:#6b7280;display:none;flex-direction:column}' +
    '.tc-bar{background:#1a237e;color:#fff;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;font:600 13px DM Sans,sans-serif}' +
    '.tc-bar button{background:#fff;color:#1a237e;border:none;border-radius:10px;padding:9px 14px;font:600 13px DM Sans,sans-serif;cursor:pointer}' +
    '.tc-scroll{flex:1;overflow:auto;padding:10px}' +
    '#tcPrint{display:none}' +
    '.tc-page{width:194mm;min-height:268mm;margin:0 auto 14px;background:#fff;color:#000;font-family:Arial,Helvetica,sans-serif;font-size:11px;display:flex;flex-direction:column;padding:3mm;box-sizing:border-box}' +
    '.tc-head{display:flex;align-items:center;gap:10px}' +
    '.tc-logo{width:64px;height:64px;object-fit:contain;flex-shrink:0}' +
    '.tc-hc{flex:1;text-align:center;line-height:1.4}' +
    '.tc-school{font-size:19px;font-weight:700;color:#1f2a8c;letter-spacing:.2px}' +
    '.tc-title{font-family:Georgia,serif;font-style:italic;text-align:center;font-size:22px;margin-top:8px}' +
    '.tc-sub{font-family:Georgia,serif;font-style:italic;text-align:center;font-size:17px;margin:2px 0 10px}' +
    '.tc-top{display:flex;gap:10px;align-items:flex-start;margin-bottom:8px}' +
    '.tc-info{flex:1.75}.tc-gt{flex:1}' +
    'table.tc{border-collapse:collapse;width:100%}' +
    'table.tc td,table.tc th{border:1px solid #444;padding:3px 5px;vertical-align:middle}' +
    'table.tc th{background:#e7e6e6;font-weight:700}' +
    'table.tc .l{text-align:right;white-space:nowrap}' +
    'table.tc .c{text-align:center}' +
    'table.tc .b{font-weight:700}' +
    '.tc-photo{width:23mm;height:26mm;padding:0!important;text-align:center}' +
    '.tc-photo img{width:100%;height:100%;object-fit:cover;display:block}' +
    '.tc-gt td{text-align:center;font-size:10.5px;padding:2px 3px}' +
    '.tc-m{margin-bottom:8px}.tc-m th,.tc-m td{text-align:center;font-size:10.5px}' +
    '.tc-m td.s{text-align:left}' +
    '.tc-rem{border:1px solid #444;border-radius:8px;padding:8px 12px;margin-top:8px;min-height:20mm;font-size:12px}' +
    '.tc-sign{margin-top:auto;display:flex;justify-content:space-between;padding:0 8mm 3mm}' +
    '.tc-sign div{width:62mm;text-align:center;font-size:12px;line-height:1.5}' +
    '.tc-sign .ln{border-top:1px solid #000;padding-top:3px;font-weight:700}' +
    '@media print{' +
    '@page{size:A4;margin:8mm}' +
    'body>*:not(#tcPrint){display:none!important}' +
    '#tcPrint{display:block!important}' +
    '#tcPrint .tc-page{margin:0;width:194mm;page-break-after:always;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
    '#tcPrint .tc-page:last-child{page-break-after:auto}' +
    '}';
  var st = document.createElement('style'); st.id = 'tcStyle'; st.textContent = css;
  document.head.appendChild(st);
}

function injectReportStyle3_(){
  if (document.getElementById('rrStyle')) return;
  var css =
    '.rr-back{display:inline-flex;align-items:center;gap:4px;padding:8px 14px;border-radius:12px;background:var(--card);border:1px solid var(--border);color:var(--navy);font-size:13px;font-weight:700;text-decoration:none;box-shadow:var(--shadow);margin-bottom:12px}' +
    '.rr-sec{font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin:16px 4px 8px}' +
    '.rr-search{position:relative;margin-bottom:12px}' +
    '.rr-search span{position:absolute;left:13px;top:50%;transform:translateY(-50%);font-size:14px;opacity:.6}' +
    '.rr-search input{width:100%;padding:12px 14px 12px 38px;border-radius:14px;border:1.5px solid var(--border);background:var(--input-bg);font-family:inherit;font-size:14px;outline:none}' +
    '.rr-search input:focus{border-color:var(--navy);background:#fff}' +
    '.rr-chips{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}' +
    '.rr-chips.scroll{flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px;margin-right:-4px;scrollbar-width:none}.rr-chips.scroll::-webkit-scrollbar{display:none}' +
    '.rr-chip{flex:0 0 auto;display:inline-flex;align-items:center;gap:7px;padding:8px 13px;border-radius:99px;border:1.5px solid var(--border);background:var(--card);color:var(--text);font:600 13px "Plus Jakarta Sans",sans-serif;cursor:pointer;transition:all .15s}' +
    '.rr-chip b{font-weight:700;font-size:11px;min-width:20px;text-align:center;padding:2px 6px;border-radius:99px;background:var(--input-bg);color:var(--muted)}' +
    '.rr-chip.on{background:var(--navy);border-color:var(--navy);color:#fff}.rr-chip.on b{background:rgba(255,255,255,.22);color:#fff}' +
    '.rr-chip.zero{opacity:.45}.rr-chip.good.on{background:#2e7d32;border-color:#2e7d32}.rr-chip.bad.on{background:#c62828;border-color:#c62828}' +
    '.rr-more{border-top:1px solid var(--border);margin-top:4px}' +
    '.rr-more summary{list-style:none;cursor:pointer;padding:13px 2px;font-size:13px;font-weight:700;color:var(--navy);display:flex;align-items:center;justify-content:space-between}' +
    '.rr-more summary::-webkit-details-marker{display:none}.rr-more summary:after{content:"\\203A";font-size:20px;color:var(--muted);transition:transform .2s}' +
    '.rr-more[open] summary:after{transform:rotate(90deg)}' +
    '.rr-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding-bottom:6px}' +
    '.rr-grid label{font-size:11px;font-weight:600;color:var(--muted);display:block;margin-bottom:4px}' +
    '.rr-acts{display:flex;gap:8px;margin-top:10px}' +
    '.rr-acts button{flex:1;padding:11px;border-radius:12px;border:1.5px solid var(--border);background:var(--card);color:var(--navy);font:700 13px "Plus Jakarta Sans",sans-serif;cursor:pointer}' +
    '.rr-bar{display:flex;align-items:center;gap:10px;margin:9px 0;font-size:13px}' +
    '.rr-bar .l{width:82px;flex:0 0 82px;font-weight:600;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:var(--text)}' +
    '.rr-bar .t{flex:1;height:9px;background:#eceef6;border-radius:99px;overflow:hidden}.rr-bar .t i{display:block;height:100%;border-radius:99px}' +
    '.rr-bar .n{width:40px;text-align:right;font-weight:700;color:var(--text)}' +
    '.rr-chart summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;font-size:14px;font-weight:700}' +
    '.rr-chart summary::-webkit-details-marker{display:none}.rr-chart summary:after{content:"\\203A";font-size:20px;color:var(--muted);transition:transform .2s}' +
    '.rr-chart[open] summary:after{transform:rotate(90deg)}.rr-chart .h{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:16px 0 4px}' +
    '.rr-count{display:flex;align-items:center;gap:8px;margin:2px 4px 10px;font-size:13px;color:var(--muted);flex-wrap:wrap}' +
    '.rr-count b{color:var(--text)}.rr-count .g{color:#2e7d32;font-weight:700}.rr-count .r{color:#c62828;font-weight:700}' +
    '.rr-list{padding:4px 14px}' +
    '.rr-row{display:flex;align-items:center;gap:12px;padding:13px 0;border-bottom:1px solid var(--border)}.rr-row:last-child{border-bottom:none}' +
    '.rr-av{flex:0 0 42px;height:42px;border-radius:13px;background:#e8eaf6;color:var(--navy);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px}' +
    '.rr-row.fail .rr-av{background:#fdecea;color:#c62828}.rr-row.pass .rr-av{background:#e8f5e9;color:#2e7d32}' +
    '.rr-mid{flex:1;min-width:0}.rr-name{font-size:14px;font-weight:700;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.rr-meta{font-size:12px;color:var(--muted);margin-top:2px}.rr-meta b{color:var(--text);font-weight:700}' +
    '.rr-fails{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}.rr-fails span{font-size:11px;font-weight:700;background:#fdecea;color:#c62828;padding:2px 9px;border-radius:99px}' +
    '.rr-right{display:flex;flex-direction:column;align-items:flex-end;gap:7px}' +
    '.rr-view{border:none;background:var(--input-bg);color:var(--navy);font:700 12px "Plus Jakarta Sans",sans-serif;padding:7px 12px;border-radius:10px;cursor:pointer}.rr-view:active{background:#e3e7f6}';
  var st = document.createElement('style'); st.id = 'rrStyle'; st.textContent = css;
  document.head.appendChild(st);
}

function injectReportStyle2_(){
  if (document.getElementById('tcStyle2')) return;
  var css =
    '#tcView{position:fixed;inset:0;z-index:5000;background:#4b5563;display:none;flex-direction:column;-webkit-text-size-adjust:100%;text-size-adjust:100%}' +
  '.tc-bar{background:#1a237e;color:#fff;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;font:600 13px "DM Sans",sans-serif}' +
    '.tc-bar button{background:#fff;color:#1a237e;border:none;border-radius:10px;padding:9px 14px;font:600 13px "DM Sans",sans-serif;cursor:pointer}' +
    '.tc-scroll{flex:1;overflow:auto;padding:10px}' +
    '#tcPrint{display:none}' +
    '.tc-page{--tc:#004d65;width:285mm;height:197mm;margin:0 auto 14px;background:#fff;color:#1b2430;font-family:"DM Sans",Arial,sans-serif;font-size:10px;display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
    '.tc-hd{display:flex;align-items:center;gap:4mm;padding:3.5mm 6mm;color:#fff;background:linear-gradient(135deg,rgba(255,255,255,.10),rgba(0,0,0,.24)),var(--tc)}' +
    '.tc-logo{width:17mm;height:17mm;border-radius:50%;background:#fff;object-fit:contain;padding:1mm;box-sizing:border-box;flex-shrink:0}' +
    '.tc-hm{flex:1;line-height:1.35}' +
    '.tc-school{font-size:17px;font-weight:700;letter-spacing:.3px}' +
    '.tc-addr{font-size:9px;opacity:.88}' +
    '.tc-ht{text-align:right;border-left:.3mm solid rgba(255,255,255,.35);padding-left:5mm;line-height:1.3}' +
    '.tc-ht .k{font-size:8.5px;letter-spacing:2px;text-transform:uppercase;opacity:.85}' +
    '.tc-ht .t{font-size:16px;font-weight:700}' +
    '.tc-ht .s{font-size:9px;opacity:.9}' +
    '.tc-body{flex:1;min-height:0;display:grid;grid-template-columns:68mm 1fr;gap:4mm;padding:4mm 5mm 1mm}' +
    '.tc-left{display:flex;flex-direction:column;gap:3mm;min-height:0}' +
    '.tc-card{border:.25mm solid #e1e6ee;border-radius:3mm;padding:3mm;background:#fff}' +
    '.tc-stu{display:flex;gap:3mm;align-items:center;margin-bottom:2.5mm}' +
    '.tc-av{width:19mm;height:21mm;border-radius:2.5mm;background:var(--tc);color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px;font-weight:700;overflow:hidden;flex-shrink:0}' +
    '.tc-av img{width:100%;height:100%;object-fit:cover}' +
    '.tc-nm{font-size:13px;font-weight:700;line-height:1.2}' +
    '.tc-rl{display:inline-block;margin-top:1mm;background:#eef2f7;border-radius:5mm;padding:.6mm 2.5mm;font-size:9px;font-weight:600}' +
    '.tc-kv{display:grid;grid-template-columns:1fr 1fr;gap:1.4mm 3mm}' +
    '.tc-kv div{font-size:8.5px;line-height:1.25}' +
    '.tc-kv span{display:block;color:#7a8594;font-size:7.5px;text-transform:uppercase;letter-spacing:.4px}' +
    '.tc-kv b{font-weight:600}' +
    '.tc-tiles{display:grid;grid-template-columns:1fr 1fr;gap:2mm}' +
    '.tc-tile{border-radius:2.5mm;padding:2.2mm 2.5mm;background:#f3f6fa}' +
    '.tc-tile span{display:block;font-size:7.5px;text-transform:uppercase;letter-spacing:.4px;color:#6b7686}' +
    '.tc-tile b{display:block;font-size:17px;line-height:1.2}' +
    '.tc-tile small{font-size:9px;font-weight:500;color:#6b7686}' +
    '.tc-tile.big{grid-column:span 2;background:var(--tc);color:#fff}' +
    '.tc-tile.big span{color:rgba(255,255,255,.8)}' +
    '.tc-tile.big b{font-size:26px}' +
    '.tc-right{display:flex;flex-direction:column;min-width:0;min-height:0}' +
    'table.tm{border-collapse:separate;border-spacing:0;width:100%}' +
    'table.tm th{background:#eef2f7;color:#2b3645;font-size:8.5px;font-weight:700;padding:1.6mm 1mm;text-align:center;border-bottom:.4mm solid var(--tc)}' +
    'table.tm th small{display:block;font-weight:500;color:#6b7686;font-size:7.5px}' +
    'table.tm td{padding:1.6mm 1mm;text-align:center;border-bottom:.2mm solid #e6eaf0;font-size:9.5px}' +
    'table.tm tbody tr:nth-child(even) td{background:#fafbfd}' +
    'table.tm td.s{text-align:left;font-weight:600;padding-left:2mm}' +
    'table.tm td.na{color:#c1c8d2}' +
    'table.tm td.hl{background:#eef6f9!important}' +
    'table.tm tr.tt td{font-weight:700;background:#eef2f7!important;border-bottom:none;font-size:10px}' +
    '.ob{font-weight:700}.ob.e{color:#c1c8d2}.fm{font-size:7.5px;color:#8a94a3;font-weight:500}' +
    '.bar{height:1.1mm;border-radius:1mm;background:#e0e5ec;margin-top:.8mm;overflow:hidden}.bar i{display:block;height:100%}' +
    '.chip{display:inline-block;min-width:7mm;padding:.5mm 1.5mm;border-radius:5mm;font-weight:700;font-size:9px}' +
    '.g-a{background:#e3f4e8;color:#1e7e34}.g-b{background:#e5eefc;color:#1a56c4}.g-c{background:#fff1d6;color:#a35f00}.g-f{background:#fde6e6;color:#c62828}' +
    '.tc-note{font-size:7.8px;color:#6b7686;margin:1.6mm 0 2mm}' +
    '.tc-gs{display:flex;gap:1.6mm;flex-wrap:wrap;margin-bottom:2.4mm}' +
    '.tc-gs span{background:#f3f6fa;border-radius:5mm;padding:.8mm 2.6mm;font-size:8px;color:#3b4656}' +
    '.tc-gs b{font-weight:700;margin-right:1mm}' +
    '.tc-rem{border-left:1mm solid var(--tc);background:#f6f8fb;border-radius:0 2.5mm 2.5mm 0;padding:2.5mm 3.5mm;font-size:10px;line-height:1.5}' +
    '.tc-rem b{display:block;font-size:8px;text-transform:uppercase;letter-spacing:.5px;color:#6b7686;margin-bottom:.8mm}' +
    '.tc-sign{margin-top:auto;display:grid;grid-template-columns:repeat(3,1fr);gap:12mm;padding-top:5mm}' +
    '.tc-sign div{border-top:.3mm solid #1b2430;text-align:center;padding-top:1mm;font-size:9.5px;font-weight:700;line-height:1.35}' +
    '.tc-sign span{display:block;font-weight:400;color:#6b7686;font-size:8.5px}' +
    '.tc-ft{text-align:center;font-size:7.5px;color:#8a94a3;padding:1mm 0 2mm}' +
    '@media print{' +
    '@page{size:A4 landscape;margin:6mm}' +
    'body>*:not(#tcPrint){display:none!important}' +
    '#tcPrint{display:block!important}' +
    '#tcPrint .tc-page{margin:0;page-break-after:always;break-after:page}' +
    '#tcPrint .tc-page:last-child{page-break-after:auto;break-after:auto}' +
    '}';
  var st = document.createElement('style'); st.id = 'tcStyle2'; st.textContent = css;
  document.head.appendChild(st);
}

/* ---------------- calculation from components (Phase 2a) ---------------- */
function calcAll3(exam, students, data, scale, prevOf, rules, combo){
  rules = rules || {}; combo = combo || {};
  var cbList = combo.list || {}, cbMap = combo.map || {};
  var byRoll = {}, attBy = data.att || {}, secOf = {}, started = {}, out = [], highest = {};
  data.marks.forEach(function(m){ (byRoll[m.roll] = byRoll[m.roll] || {})[m.subjectKey] = m.scores || {}; });
  students.forEach(function(s){ secOf[s.roll] = s.sectionName; });
  data.marks.forEach(function(m){ started[(secOf[m.roll] || '') + '|' + m.subjectKey] = 1; });
  var sc = scale.slice().sort(function(a, b){ return b.min - a.min; });
  function gradeOf(t){
    for (var i = 0; i < sc.length; i++) if (t >= sc[i].min) return sc[i];
    return sc[sc.length - 1];
  }
  function gpaLetter(g){
    for (var i = 0; i < sc.length; i++) if (g >= sc[i].gp) return sc[i].letter;
    return sc[sc.length - 1].letter;
  }

  students.forEach(function(st){
    if (exam.batch && st.batch !== exam.batch) return;
    var sm = byRoll[st.roll] || {}, subs = [];
    (exam.subjects || []).forEach(function(es){
      /* a subject counts for a section once its teacher has saved any marks; blank = absent = 0 */
      if (!started[(st.sectionName || '') + '|' + es.key]) return;
      var prev = function(id){
        var p = prevOf[id];
        if (!p) return null;
        return {exam: p.exam, scores: (p.byRoll[st.roll] || {})[es.key] || {}, attDefault: p.att[st.roll]};
      };
      var c = rsCalcSubject(exam, es, sm[es.key] || {}, {attDefault: attBy[st.roll], prev: prev});
        var cb = cbList[cbMap[st.roll]];
      if (cb && cb.subjects.indexOf(es.key) < 0) return;
      var isFourth = cb ? (cb.fourths || (cb.fourth ? [cb.fourth] : [])).indexOf(es.key) > -1 : c.fourth;
      var sp = parseFloat(rules.subjectPass);
      var low = !isNaN(sp) && sp > 0 && c.totalRounded < sp;
      var g = (c.failedPart || low) ? sc[sc.length - 1] : gradeOf(c.totalRounded);
      subs.push({key: es.key, label: es.label, calc: c, raw: c.total, total: c.totalRounded,
                 letter: g.letter, gp: g.gp, fourth: isFourth, full: 100});
      if (!(es.key in highest) || c.total > highest[es.key]) highest[es.key] = c.total;
    });
    if (!subs.length) return;

    var sumGP = 0, count = 0, bonus = 0, failN = 0, totR = 0, totF = 0, ov = parseFloat(rules.overallPass), fgp = [], f4 = 0;
    subs.forEach(function(s){
      totR += s.total; totF += s.raw;
      if (s.fourth){
        fgp.push(s.gp);
        if (s.gp === 0) f4++;
        if (rules.fourthMode !== 'avg') bonus += Math.max(0, s.gp - RC.FOURTH_BASE);
      }
      else { if (s.gp === 0) failN++; sumGP += s.gp; count++; }
    });
    if (rules.fourthMode === 'avg' && fgp.length){
      bonus = Math.max(0, fgp.reduce(function(a, b){ return a + b; }, 0) / fgp.length - RC.FOURTH_BASE);
    }
    if (rules.fourthFail === 'yes') failN += (rules.fourthMode === 'avg' ? Math.min(1, f4) : f4);
    var mf = parseInt(rules.maxFail, 10) || 0;
    var overallOk = isNaN(ov) || ov <= 0 || (totR / (subs.length * 100) * 100) >= ov;
    var passed = failN <= mf && count > 0 && overallOk;
    var gpa = ((passed || rules.gpaOnFail === 'calc') && count > 0) ? Math.min(5, (sumGP + bonus) / count) : 0;
    out.push({st: st, subs: subs, totalRounded: totR, totalFrac: Math.round(totF * 100) / 100,
              totalGP: sumGP + bonus, passed: passed, gpa: gpa, gpaLetter: passed ? gpaLetter(gpa) : sc[sc.length - 1].letter});
  });

  out.forEach(function(r){ r.subs.forEach(function(s){ s.highest = highest[s.key]; }); });

  function rank(field, key){
    var g = {};
    out.filter(function(r){ return r.passed; }).forEach(function(r){ var k = r.st[field] || '-'; (g[k] = g[k] || []).push(r); });
    Object.keys(g).forEach(function(k){
      var a = g[k].sort(function(x, y){ return y.totalFrac - x.totalFrac; });
      a.forEach(function(r, i){ r[key] = (i > 0 && r.totalFrac === a[i - 1].totalFrac) ? a[i - 1][key] : i + 1; });
    });
  }
  rank('sectionName', 'rankSection');
  rank('groupName', 'rankGroup');
  out.sort(function(a, b){ return a.st.roll.localeCompare(b.st.roll, undefined, {numeric: true}); });
  return out;
}

function initResultsReport(){
EV.init({page:'results-report', allowed:['superadmin','vp'], ready: buildResultsReport});
}

function buildResultsReport(ctx){
  var esc = EV.esc, app = document.getElementById('app');
  if ((ctx.schoolDoc.features || {}).results !== true){
    app.innerHTML = '<div class="card"><div class="card-title">Results is OFF</div>' +
      '<div class="hint-text" style="margin:8px 0 12px">Turn it on from the Results page first.</div>' +
      '<button class="btn-primary full" onclick="location.href=\'results-admin.html\'">Go to Results</button></div>';
    return;
  }
  injectReportStyle2_(); injectReportStyle3_();
  document.body.insertAdjacentHTML('beforeend',
    '<div id="tcView"><div class="tc-bar"><button id="tcClose">\u2715 Close</button><span id="tcCount"></span>' +
    '<button id="tcPrintBtn">\u2B07\uFE0F Download PDF</button></div>' +
    '<div class="tc-scroll"><div id="tcInner"></div></div></div><div id="tcPrint"></div>');

  var exams = [], students = [], scale = [], results = [], S = {examId: '', section: '', q: ''};

  function examOf(){ return exams.filter(function(e){ return e.id === S.examId; })[0]; }

  /* ---------- report card HTML ---------- */
  function cardHtml(r){
    var e = examOf(), st = r.st, E = esc;
    var sc = scale.slice().sort(function(a, b){ return b.min - a.min; });
    var logo = ctx.schoolDoc.logoUrl ? '<img class="tc-logo" src="' + E(ctx.schoolDoc.logoUrl) + '" alt="">' : '<div class="tc-logo"></div>';
    var teacher = RC.CLASS_TEACHERS[st.sectionName] || RC.CLASS_TEACHER;

    var h = '<div class="tc-page">' +
      '<div class="tc-head">' + logo + '<div class="tc-hc"><div class="tc-school">' + E(RC.SCHOOL) + '</div>' +
      '<div style="font-size:13px">' + E(RC.ADDRESS) + '</div><div>' + E(RC.CONTACT) + '</div><div>' + E(RC.CODES) + '</div></div></div>' +
      '<div class="tc-title">Academic Transcript</div><div class="tc-sub">' + E(e.title || e.name) + '</div>';

    h += '<div class="tc-top"><div class="tc-info"><table class="tc">' +
      '<tr><td class="l">Student ID</td><td colspan="2" class="b">' + E(st.roll) + '</td><td rowspan="3" class="tc-photo">' + (st.photoUrl ? '<img src="' + E(st.photoUrl) + '" alt="">' : '') + '</td></tr>' +
      '<tr><td class="l">Class Roll</td><td colspan="2">' + E(st.roll) + '</td></tr>' +
      '<tr><td class="l">Name</td><td colspan="2">' + E(st.name) + '</td></tr>' +
      '<tr><td class="l">Class/ Program</td><td>' + E(st.program) + '</td><td class="l">Group</td><td>' + E(st.groupName) + '</td></tr>' +
      '<tr><td class="l">Section</td><td>' + E(st.sectionName) + '</td><td class="l">Shift</td><td>' + E(RC.SHIFT) + '</td></tr>' +
      '<tr><td class="l">Session</td><td>' + E(RC.SESSION) + '</td><td class="l">Version</td><td>' + E(RC.VERSION) + '</td></tr>' +
      '<tr><td class="l">Category</td><td>' + E(st.category) + '</td><td class="l">House</td><td>' + E(st.house) + '</td></tr>' +
      '</table></div><div class="tc-gt"><table class="tc"><tr><th>Letter Grade</th><th>Marks Interval</th><th>Grade Point</th></tr>' +
      sc.map(function(g, i){
        var hi = i === 0 ? 100 : sc[i - 1].min - 1;
        return '<tr><td>' + E(g.letter) + '</td><td>' + g.min + ' - ' + hi + '</td><td>' + E(g.gp) + '</td></tr>';
      }).join('') + '</table></div></div>';

    h += '<table class="tc tc-m"><tr><th rowspan="2" style="width:6%">Srl.</th><th rowspan="2" style="width:26%">Subjects</th>' +
      '<th rowspan="2">Full Marks</th><th rowspan="2">Quiz</th><th colspan="5">Examination</th>' +
      '<th rowspan="2">Total Marks</th><th rowspan="2">Highest Marks</th><th rowspan="2">Letter Grade</th><th rowspan="2">Grade Point</th></tr>' +
      '<tr><th>MCQ</th><th>CQ</th><th>Practical</th><th>Total</th><th>Con. Marks</th></tr>';
    r.subs.forEach(function(s, i){
      h += '<tr><td>' + (i + 1) + '</td><td class="s">' + E(s.label) + '</td><td>' + s.full + '</td>' +
        '<td>' + (s.quiz === null ? '' : t2_(s.quiz)) + '</td>' +
        '<td>' + (s.mcq === null ? '' : s.mcq) + '</td><td>' + (s.cq === null ? '' : s.cq) + '</td><td>' + (s.prac === null ? '' : s.prac) + '</td>' +
        '<td>' + (s.examTotal === null ? '' : s.examTotal) + '</td><td>' + f2_(s.con) + '</td>' +
        '<td class="b">' + f2_(s.total) + '</td><td>' + f2_(s.highest) + '</td><td>' + E(s.letter) + '</td>' +
        '<td>' + (s.gp > 0 ? f2_(s.gp) : '') + '</td></tr>';
    });
    h += '<tr><td colspan="9" class="s b" style="text-align:left;padding:6px 8px">Total Marks &amp; Total GP</td>' +
      '<td class="b">' + f2_(r.totalRounded) + '</td><td colspan="2"></td><td class="b">' + f2_(r.totalGP) + '</td></tr></table>';

    h += '<table class="tc"><colgroup><col style="width:28%"><col style="width:22%"><col style="width:25%"><col style="width:25%"></colgroup>' +
      '<tr><td class="b">Grade Point Average</td><td class="b">' + f2_(r.gpa) + '</td><td colspan="2" class="b c">Position in Merit List</td></tr>' +
      '<tr><td>Letter Grade</td><td class="b">' + E(r.gpaLetter) + '</td><td>Section</td><td class="b">' + (r.rankSection || 'N/A') + '</td></tr>' +
      '<tr><td>Total Marks with Fraction</td><td class="b">' + f2_(r.totalFrac) + '</td><td>Class/ Group</td><td class="b">' + (r.rankGroup || 'N/A') + '</td></tr></table>';

    h += '<div class="tc-rem"><b>Remarks :</b> &nbsp; ' + (r.passed ? 'Pass' : 'Fail') + '</div>';
    h += '<div class="tc-sign"><div><div class="ln">' + E(teacher) + '</div>Class Teacher</div>' +
      '<div><div class="ln">' + E(RC.PRINCIPAL[0]) + '<br>' + E(RC.PRINCIPAL[1]) + '</div></div></div></div>';
    return h;
  }

  /* ---------- landscape card (v2) ---------- */
  function subjAvg_(){
    if (results._avg) return results._avg;
    var t = {};
    results.forEach(function(r){ r.subs.forEach(function(s){ var o = t[s.key] = t[s.key] || {sum: 0, n: 0}; o.sum += s.raw; o.n++; }); });
    var out = {}; Object.keys(t).forEach(function(k){ out[k] = t[k].sum / t[k].n; });
    results._avg = out; return out;
  }
  function counts_(){
    if (results._cnt) return results._cnt;
    var c = {sec: {}, grp: {}};
    results.forEach(function(r){
      c.sec[r.st.sectionName] = (c.sec[r.st.sectionName] || 0) + 1;
      c.grp[r.st.groupName] = (c.grp[r.st.groupName] || 0) + 1;
    });
    results._cnt = c; return c;
  }
  function gCls_(gp){ return gp >= 4 ? 'g-a' : gp >= 3 ? 'g-b' : gp >= 2 ? 'g-c' : 'g-f'; }
  function gCol_(gp){ return gp >= 4 ? '#2e9e58' : gp >= 3 ? '#2f6fe4' : gp >= 2 ? '#e09a1a' : '#d33a3a'; }
  function remark_(r){
    var failed = r.subs.filter(function(s){ return s.gp === 0 && (!s.fourth || PR.fourthFail === 'yes'); }).map(function(s){ return s.label; });
    if (!r.passed){
      return failed.length ? 'Needs improvement in ' + failed.join(', ') + '. Regular practice and extra guidance from the subject teachers are advised.'
                           : 'Marks of some subjects are not yet complete.';
    }
    var best = r.subs.slice().sort(function(a, b){ return b.raw - a.raw; })[0];
    var m = r.gpa >= 5 ? 'Outstanding performance. Keep it up!' : r.gpa >= 4 ? 'Very good performance.' :
            r.gpa >= 3 ? 'Good performance, with room to improve.' : 'Satisfactory result. More effort is needed.';
    return m + (best ? ' Strongest subject: ' + best.label + '.' : '');
  }

  function cardHtml2(r){
    var e = examOf(), st = r.st, E = esc, qw = e.quizWeight || 0, ew = e.examWeight || 0;
    var esOf = {}; (e.subjects || []).forEach(function(x){ esOf[x.key] = x; });
    var avg = subjAvg_(), cnt = counts_();
    var sc = scale.slice().sort(function(a, b){ return b.min - a.min; });
      var ct = CT[(st.batch || '') + '__' + st.sectionName] || {};
    var teacher = ct.name || RC.CLASS_TEACHERS[st.sectionName] || RC.CLASS_TEACHER;
    var teacherRole = ct.designation || 'Class Teacher';
    var bc = ctx.schoolDoc.brandColor || '';
    var brand = /^#[0-9a-fA-F]{3,8}$/.test(bc) ? bc : '#004d65';
    var logo = ctx.schoolDoc.logoUrl ? '<img class="tc-logo" src="' + E(ctx.schoolDoc.logoUrl) + '" alt="">' : '<div class="tc-logo"></div>';

    function fr(v, full){
      if (!full) return '<td class="na">\u2013</td>';
      return '<td>' + (v === null ? '<span class="ob e">\u2013</span>' : '<span class="ob">' + t2_(v) + '</span>') + '<span class="fm">/' + full + '</span></td>';
    }
    function pos(rank, n){ return rank ? rank + ' <small>of ' + n + '</small>' : 'N/A'; }

    var rows = r.subs.map(function(s, i){
      var es = esOf[s.key] || {}, fullExam = (es.cq || 0) + (es.mcq || 0) + (es.practical || 0) || 100, a = avg[s.key];
      return '<tr><td>' + (i + 1) + '</td><td class="s">' + E(s.label) + (s.fourth ? ' <span class="fm">(4th)</span>' : '') + '</td>' +
        fr(s.quiz, qw) + fr(s.mcq, es.mcq) + fr(s.cq, es.cq) + fr(s.prac, es.practical) + fr(s.examTotal, fullExam) +
        '<td><span class="ob">' + f2_(s.con) + '</span><span class="fm">/' + ew + '</span></td>' +
        '<td class="hl"><span class="ob">' + f2_(s.total) + '</span><span class="fm">/100</span>' +
          '<div class="bar"><i style="width:' + Math.min(100, s.total) + '%;background:' + gCol_(s.gp) + '"></i></div></td>' +
        '<td>' + f2_(s.highest) + '</td><td>' + (a === undefined ? '' : f2_(a)) + '</td>' +
        '<td><span class="chip ' + gCls_(s.gp) + '">' + E(s.letter) + '</span></td><td>' + f2_(s.gp) + '</td></tr>';
    }).join('');

    var kv = [['Class / Program', st.program], ['Group', st.groupName], ['Section', st.sectionName], ['Shift', RC.SHIFT],
              ['Session', RC.SESSION], ['Version', RC.VERSION], ['Category', st.category], ['House', st.house]]
      .map(function(p){ return '<div><span>' + p[0] + '</span><b>' + E(p[1] || '-') + '</b></div>'; }).join('');

    var h = '<div class="tc-page" style="--tc:' + brand + '">' +
      '<div class="tc-hd">' + logo + '<div class="tc-hm"><div class="tc-school">' + E(RC.SCHOOL) + '</div>' +
      '<div class="tc-addr">' + E(RC.ADDRESS) + '</div><div class="tc-addr">' + E(RC.CONTACT) + ' &nbsp;|&nbsp; ' + E(RC.CODES) + '</div></div>' +
      '<div class="tc-ht"><div class="k">Academic Transcript</div><div class="t">' + E(e.title || e.name) + '</div><div class="s">Session ' + E(RC.SESSION) + '</div></div></div>' +

      '<div class="tc-body"><div class="tc-left">' +
      '<div class="tc-card"><div class="tc-stu"><div class="tc-av">' + (st.photoUrl ? '<img src="' + E(st.photoUrl) + '" alt="">' : E(EV.initials(st.name))) + '</div>' +
      '<div><div class="tc-nm">' + E(st.name) + '</div><span class="tc-rl">ID ' + E(st.roll) + '</span></div></div><div class="tc-kv">' + kv + '</div></div>' +
      '<div class="tc-tiles">' +
      '<div class="tc-tile big"><span>Grade point average</span><b>' + f2_(r.gpa) + ' <small style="color:#fff;font-size:12px;font-weight:600">Grade ' + E(r.gpaLetter) + '</small></b></div>' +
      '<div class="tc-tile"><span>Result</span><b style="color:' + (r.passed ? '#1e7e34' : '#c62828') + '">' + (r.passed ? 'Pass' : 'Fail') + '</b></div>' +
      '<div class="tc-tile"><span>Total marks</span><b>' + f2_(r.totalRounded) + '</b></div>' +
      '<div class="tc-tile"><span>With fraction</span><b style="font-size:14px">' + f2_(r.totalFrac) + '</b></div>' +
      '<div class="tc-tile"><span>Total GP</span><b style="font-size:14px">' + f2_(r.totalGP) + '</b></div>' +
      '<div class="tc-tile"><span>Position in section</span><b>' + pos(r.rankSection, cnt.sec[st.sectionName]) + '</b></div>' +
      '<div class="tc-tile"><span>Position in group</span><b>' + pos(r.rankGroup, cnt.grp[st.groupName]) + '</b></div>' +
      '</div></div>' +

      '<div class="tc-right"><table class="tm"><thead><tr><th style="width:4%">Srl</th><th style="width:22%;text-align:left;padding-left:2mm">Subject</th>' +
      '<th>Quiz<small>of ' + qw + '</small></th><th>MCQ</th><th>CQ</th><th>Practical</th><th>Exam Total</th>' +
      '<th>Con. Marks<small>of ' + ew + '</small></th><th>Total Marks<small>of 100</small></th><th>Highest</th><th>Class Avg.</th><th>Grade</th><th>GP</th></tr></thead><tbody>' + rows +
      '<tr class="tt"><td colspan="8" style="text-align:left;padding-left:2mm">Total Marks &amp; Total Grade Point</td>' +
      '<td>' + f2_(r.totalRounded) + '<span class="fm">/' + (r.subs.length * 100) + '</span></td><td colspan="3"></td><td>' + f2_(r.totalGP) + '</td></tr></tbody></table>' +
      '<div class="tc-note">Marks are shown as <b>obtained / full marks</b>. Quiz = average of the quizzes converted to ' + qw + '. Con. Marks = written exam converted to ' + ew + '. Total = Quiz + Con. Marks.</div>' +
      '<div class="tc-gs">' + sc.map(function(g, i){
        var hi = i === 0 ? 100 : sc[i - 1].min - 1;
        return '<span><b>' + E(g.letter) + '</b>' + g.min + '-' + hi + ' &middot; GP ' + E(g.gp) + '</span>';
      }).join('') + '</div>' +
      '<div class="tc-rem"><b>Remarks</b>' + E(remark_(r)) + '</div>' +
      '<div class="tc-sign"><div>' + E(teacher) + '<span>' + E(teacherRole) + '</span></div><div>&nbsp;<span>Guardian\'s Signature</span></div>' +
      '<div>' + E(RC.PRINCIPAL_NAME) + '<span>' + E(RC.PRINCIPAL_ROLE).replace(/\n/g, '<br>') + '</span></div></div>' +
      '</div></div>' +
      '<div class="tc-ft">Computer-generated transcript &middot; EduView &middot; ' + new Date().toLocaleDateString('en-GB') + '</div></div>';
    return h;
  }

  /* ---------- landscape card v3: one column per component ---------- */
  function cardHtml3(r){
    var e = examOf(), st = r.st, E = esc, avg = subjAvg_(), cnt = counts_(), aw = rsAttWeight(e);
    var sc = scale.slice().sort(function(a, b){ return b.min - a.min; });
    var ct = CT[(st.batch || '') + '__' + st.sectionName] || {};
    var teacher = ct.name || RC.CLASS_TEACHERS[st.sectionName] || RC.CLASS_TEACHER;
    var teacherRole = ct.designation || 'Class Teacher';
    var bc = ctx.schoolDoc.brandColor || '';
    var brand = /^#[0-9a-fA-F]{3,8}$/.test(bc) ? bc : '#004d65';
    var logo = ctx.schoolDoc.logoUrl ? '<img class="tc-logo" src="' + E(ctx.schoolDoc.logoUrl) + '" alt="">' : '<div class="tc-logo"></div>';

    var cols = [], seen = {};
    (e.subjects || []).forEach(function(es){
      rsPartsForExam(e, es).parts.forEach(function(p){
        if (!seen[p.id]){ seen[p.id] = 1; cols.push({id: p.id, label: p.label}); }
      });
    });

    function pcell(p){
      if (!p) return '<td class="na">\u2013</td>';
      var red = p.failed ? 'color:#c62828;' : '';
      var raw = p.absent ? 'AB' : t2_(p.shownRaw) + '/' + p.shownFull;
      return '<td style="' + red + '"><span class="ob" style="' + red + '">' + t2_(p.conv) + '</span><span class="fm">/' + p.weight + '</span>' +
        '<div class="fm" style="' + red + '">' + raw + (p.failed ? ' \u00B7 Fail' : '') + '</div></td>';
    }
    function pos(rank, n){ return rank ? rank + ' <small>of ' + n + '</small>' : 'N/A'; }

    var rows = r.subs.map(function(s, i){
      var byId = {}; s.calc.parts.forEach(function(p){ byId[p.id] = p; });
      var a = avg[s.key];
      return '<tr><td>' + (i + 1) + '</td><td class="s">' + E(s.label) + (s.fourth ? ' <span class="fm">(4th)</span>' : '') + '</td>' +
        cols.map(function(c){ return pcell(byId[c.id]); }).join('') +
        (aw > 0 ? '<td><span class="ob">' + t2_(s.calc.att.conv) + '</span><span class="fm">/' + aw + '</span><div class="fm">' + Math.round(s.calc.att.pct || 0) + '%</div></td>' : '') +
        '<td class="hl"><span class="ob">' + f2_(s.total) + '</span><span class="fm">/100</span>' +
          '<div class="bar"><i style="width:' + Math.min(100, s.total) + '%;background:' + gCol_(s.gp) + '"></i></div></td>' +
        '<td>' + f2_(s.highest) + '</td><td>' + (a === undefined ? '' : f2_(a)) + '</td>' +
        '<td><span class="chip ' + gCls_(s.gp) + '">' + E(s.letter) + '</span></td><td>' + f2_(s.gp) + '</td></tr>';
    }).join('');

    var kv = [['Class / Program', st.program], ['Group', st.groupName], ['Section', st.sectionName], ['Shift', RC.SHIFT],
              ['Session', RC.SESSION], ['Version', RC.VERSION], ['Category', st.category], ['House', st.house]]
      .map(function(p){ return '<div><span>' + p[0] + '</span><b>' + E(p[1] || '-') + '</b></div>'; }).join('');

    return '<div class="tc-page" style="--tc:' + brand + '">' +
      '<div class="tc-hd">' + logo + '<div class="tc-hm"><div class="tc-school">' + E(RC.SCHOOL) + '</div>' +
      '<div class="tc-addr">' + E(RC.ADDRESS) + '</div><div class="tc-addr">' + E(RC.CONTACT) + ' &nbsp;|&nbsp; ' + E(RC.CODES) + '</div></div>' +
      '<div class="tc-ht"><div class="k">Academic Transcript</div><div class="t">' + E(e.title || e.name) + '</div><div class="s">Session ' + E(RC.SESSION) + '</div></div></div>' +

      '<div class="tc-body"><div class="tc-left">' +
      '<div class="tc-card"><div class="tc-stu"><div class="tc-av">' + (st.photoUrl ? '<img src="' + E(st.photoUrl) + '" alt="">' : E(EV.initials(st.name))) + '</div>' +
      '<div><div class="tc-nm">' + E(st.name) + '</div><span class="tc-rl">ID ' + E(st.roll) + '</span></div></div><div class="tc-kv">' + kv + '</div></div>' +
      '<div class="tc-tiles">' +
      '<div class="tc-tile big"><span>Grade point average</span><b>' + f2_(r.gpa) + ' <small style="color:#fff;font-size:12px;font-weight:600">Grade ' + E(r.gpaLetter) + '</small></b></div>' +
      '<div class="tc-tile"><span>Result</span><b style="color:' + (r.passed ? '#1e7e34' : '#c62828') + '">' + (r.passed ? 'Pass' : 'Fail') + '</b></div>' +
      '<div class="tc-tile"><span>Total marks</span><b>' + f2_(r.totalRounded) + '</b></div>' +
      '<div class="tc-tile"><span>With fraction</span><b style="font-size:14px">' + f2_(r.totalFrac) + '</b></div>' +
      '<div class="tc-tile"><span>Total GP</span><b style="font-size:14px">' + f2_(r.totalGP) + '</b></div>' +
      '<div class="tc-tile"><span>Position in section</span><b>' + pos(r.rankSection, cnt.sec[st.sectionName]) + '</b></div>' +
      '<div class="tc-tile"><span>Position in group</span><b>' + pos(r.rankGroup, cnt.grp[st.groupName]) + '</b></div>' +
      '</div></div>' +

      '<div class="tc-right"><table class="tm"><thead><tr><th style="width:4%">Srl</th><th style="width:20%;text-align:left;padding-left:2mm">Subject</th>' +
      cols.map(function(c){ return '<th>' + E(c.label) + '</th>'; }).join('') +
      (aw > 0 ? '<th>Attendance</th>' : '') +
      '<th>Total Marks<small>of 100</small></th><th>Highest</th><th>Class Avg.</th><th>Grade</th><th>GP</th></tr></thead><tbody>' + rows +
      '<tr class="tt"><td colspan="' + (2 + cols.length + (aw > 0 ? 1 : 0)) + '" style="text-align:left;padding-left:2mm">Total Marks &amp; Total Grade Point</td>' +
      '<td>' + f2_(r.totalRounded) + '<span class="fm">/' + (r.subs.length * 100) + '</span></td><td colspan="3"></td><td>' + f2_(r.totalGP) + '</td></tr></tbody></table>' +
      '<div class="tc-note">Each part shows <b>converted marks / weight</b>, with the <b>marks obtained / full marks</b> below it. AB = absent. Red = below the pass marks (Fail). Total = sum of all parts' + (aw > 0 ? ' and attendance' : '') + '.</div>' +
      '<div class="tc-gs">' + sc.map(function(g, i){
        var hi = i === 0 ? 100 : sc[i - 1].min - 1;
        return '<span><b>' + E(g.letter) + '</b>' + g.min + '-' + hi + ' &middot; GP ' + E(g.gp) + '</span>';
      }).join('') + '</div>' +
      '<div class="tc-rem"><b>Remarks</b>' + E(remark_(r)) + '</div>' +
      '<div class="tc-sign"><div>' + E(teacher) + '<span>' + E(teacherRole) + '</span></div><div>&nbsp;<span>Guardian\'s Signature</span></div>' +
      '<div>' + E(RC.PRINCIPAL_NAME) + '<span>' + E(RC.PRINCIPAL_ROLE).replace(/\n/g, '<br>') + '</span></div></div>' +
      '</div></div>' +
      '<div class="tc-ft">Computer-generated transcript &middot; EduView &middot; ' + new Date().toLocaleDateString('en-GB') + '</div></div>';
  }

  /* ---------- vector PDF (real text and lines, not a picture) ---------- */
  function loadImg_(url, png){
    return new Promise(function(res){
      if (!url) return res(null);
      var im = new Image(); im.crossOrigin = 'anonymous';
      im.onload = function(){
        try {
          var c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
          c.getContext('2d').drawImage(im, 0, 0);
          res({data: c.toDataURL(png ? 'image/png' : 'image/jpeg', 0.92), w: im.naturalWidth, h: im.naturalHeight, type: png ? 'PNG' : 'JPEG'});
        } catch (x) { res(null); }
      };
      im.onerror = function(){ res(null); };
      im.src = url;
    });
  }

  /* The school's own website does not allow other sites to read its images, so the PDF cannot copy the logo from there.
     A copy hosted with the app is used instead (same site, always allowed). Other logo URLs are tried directly. */
  var LOGO_LOCAL = {'https://nascd.edu.bd/assets/img/NASCD_Logo.png': 'Images/school-logo.png'};
  function loadLogo_(){
    var u = ctx.schoolDoc.logoUrl, local = LOGO_LOCAL[u];
    return (local ? loadImg_(local, true) : Promise.resolve(null)).then(function(l){ return l || loadImg_(u, true); });
  }

  /* font files live in the "fonts" folder next to the pages. Change the names here if yours differ. */
  var PDF_FONT = {regular: 'fonts/DMSans-Regular.ttf', bold: 'fonts/DMSans-Bold.ttf'};
  function loadFonts_(pdf){
    function get(url){
      return fetch(url).then(function(r){ if (!r.ok) throw new Error(url); return r.arrayBuffer(); }).then(function(buf){
        var b = new Uint8Array(buf), s = '', i, CH = 0x8000;
        for (i = 0; i < b.length; i += CH) s += String.fromCharCode.apply(null, b.subarray(i, i + CH));
        return btoa(s);
      });
    }
    return Promise.all([get(PDF_FONT.regular), get(PDF_FONT.bold)]).then(function(r){
      pdf.addFileToVFS('DMSans-Regular.ttf', r[0]); pdf.addFont('DMSans-Regular.ttf', 'DMSans', 'normal');
      pdf.addFileToVFS('DMSans-Bold.ttf', r[1]); pdf.addFont('DMSans-Bold.ttf', 'DMSans', 'bold');
      return 'DMSans';
    }).catch(function(){
      EV.toast('Font files not found in the fonts folder. Using a plain font.', 'error');
      return 'helvetica';
    });
  }

  function vectorPdf(list){
  var btn = document.getElementById('tcPrintBtn'), e = examOf();
    if (!window.jspdf){ EV.toast('PDF tools did not load. Check the internet connection and reload.', 'error'); return; }
    var ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
    btn.disabled = true; btn.textContent = 'Preparing...';

    var aw = rsAttWeight(e), avg = subjAvg_(), cnt = counts_();
    var sc = scale.slice().sort(function(a, b){ return b.min - a.min; });
    var bcol = ctx.schoolDoc.brandColor || '';
    var B = (function(h){
      h = /^#[0-9a-fA-F]{3}$/.test(h) || /^#[0-9a-fA-F]{6}$/.test(h) ? h.replace('#', '') : '004d65';
      if (h.length === 3) h = h.replace(/(.)/g, '$1$1');
      return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
    })(bcol);
    var W = [255, 255, 255], DK = [27, 36, 48], GR = [107, 118, 134], LN = [225, 230, 238], RD = [198, 40, 40];
    var cols = [], seen = {};
    (e.subjects || []).forEach(function(es){
      rsPartsForExam(e, es).parts.forEach(function(p){ if (!seen[p.id]){ seen[p.id] = 1; cols.push({id: p.id, label: p.label}); } });
    });

       var pdf = new window.jspdf.jsPDF({orientation: 'landscape', unit: 'mm', format: 'a4', compress: true});
    var FN = 'helvetica';
    var _sf = pdf.setFont;
    pdf.setFont = function(n){
      var a = Array.prototype.slice.call(arguments); if (a[0] === 'helvetica') a[0] = FN;
      return _sf.apply(pdf, a);
    };
    var name = ('ReportCards_' + e.name + (S.section ? '_' + S.section : '') + '.pdf').replace(/[^\w.-]+/g, '_');

    function T(s){
      return String(s === undefined || s === null ? '' : s).replace(/[\u2013\u2014]/g, '-').replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"').replace(/[^\x20-\xFF]/g, '?');
    }
    function fill(c){ pdf.setFillColor(c[0], c[1], c[2]); }
    function ink(c){ pdf.setTextColor(c[0], c[1], c[2]); }
    function strk(c){ pdf.setDrawColor(c[0], c[1], c[2]); }
    function tx(s, x, y, size, bold, color, align){
      pdf.setFont('helvetica', bold ? 'bold' : 'normal'); pdf.setFontSize(size); ink(color || DK);
      pdf.text(T(s), x, y, {align: align || 'left', baseline: 'middle'});
    }
    function fit(s, w, size, bold){
      pdf.setFont('helvetica', bold ? 'bold' : 'normal'); pdf.setFontSize(size); s = T(s);
      if (pdf.getTextWidth(s) <= w) return s;
      while (s.length > 1 && pdf.getTextWidth(s + '..') > w) s = s.slice(0, -1);
      return s + '..';
    }
    function shrink(s, w, size, min, bold){          // keep the whole text: lower the size first, cut only as a last resort
      pdf.setFont('helvetica', bold ? 'bold' : 'normal'); s = T(s);
      var z = size; pdf.setFontSize(z);
      while (z > min && pdf.getTextWidth(s) > w){ z = Math.round((z - 0.25) * 100) / 100; pdf.setFontSize(z); }
      return {s: pdf.getTextWidth(s) <= w ? s : fit(s, w, z, bold), size: z};
    }
    function dual(cx, y, a, b, sa, sb, ca, cb){
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(sa); var wa = pdf.getTextWidth(T(a));
      pdf.setFont('helvetica', 'normal'); pdf.setFontSize(sb); var wb = pdf.getTextWidth(T(b));
      var x = cx - (wa + wb) / 2;
      tx(a, x, y, sa, true, ca); tx(b, x + wa, y, sb, false, cb || GR);
    }
    function gtint(gp){
      return gp >= 4 ? [[227, 244, 232], [30, 126, 52], [46, 158, 88]] : gp >= 3 ? [[229, 238, 252], [26, 86, 196], [47, 111, 228]] :
             gp >= 2 ? [[255, 241, 214], [163, 95, 0], [224, 154, 26]] : [[253, 230, 230], [198, 40, 40], [211, 58, 58]];
    }
    function pos(rank, n){ return rank ? rank + ' of ' + n : 'N/A'; }

    function drawCard(r, logo, photo){
      var st = r.st, ct = CT[(st.batch || '') + '__' + st.sectionName] || {};
      var teacher = ct.name || RC.CLASS_TEACHERS[st.sectionName] || RC.CLASS_TEACHER, teacherRole = ct.designation || 'Class Teacher';

      /* header */
      fill(B); pdf.rect(0, 0, 297, 26, 'F');
      if (logo){
        fill(W); pdf.circle(17, 13, 8.5, 'F');
        var lw = 13, lh = 13 * logo.h / logo.w; if (lh > 13){ lh = 13; lw = 13 * logo.w / logo.h; }
        pdf.addImage(logo.data, logo.type, 17 - lw / 2, 13 - lh / 2, lw, lh);
      }
      tx(RC.SCHOOL, 30, 9.5, 14, true, W);
      tx(RC.ADDRESS, 30, 15.5, 7.5, false, W);
      tx(RC.CONTACT + '  |  ' + RC.CODES, 30, 20.5, 6.8, false, W);
      tx('ACADEMIC TRANSCRIPT', 289, 8, 6.5, false, W, 'right');
      tx(e.title || e.name, 289, 14, 12.5, true, W, 'right');
      tx('Session ' + RC.SESSION, 289, 20, 7.5, false, W, 'right');

      /* left: student card */
      strk(LN); pdf.setLineWidth(0.25); pdf.roundedRect(8, 31, 68, 62, 2.5, 2.5, 'S');
      fill(B); pdf.roundedRect(11, 34, 18, 21, 2, 2, 'F');
      if (photo){
        var pw2 = 18, ph2 = 21, ar = photo.w / photo.h;
        pdf.addImage(photo.data, photo.type, 11, 34, pw2, ph2);
      } else tx(EV.initials(st.name), 20, 44.5, 14, true, W, 'center');
      /* student name: one line if it fits (shrunk a little if needed), otherwise wrapped onto up to 3 lines. Never cut short. */
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9);
      var nmFull = T(st.name), idY = 46;
      if (pdf.getTextWidth(nmFull) <= 42){
        var nm = shrink(st.name, 42, 10.5, 9, true);
        tx(nm.s, 32, 39, nm.size, true, DK);
      } else {
        pdf.setFontSize(8.5);
        var nl = pdf.splitTextToSize(nmFull, 42);
        if (nl.length > 3){ nl = nl.slice(0, 3); nl[2] = fit(nl[2] + '...', 42, 8.5, true); }
        var y0 = nl.length === 2 ? 37.5 : 36;
        nl.forEach(function(line, k){ tx(line, 32, y0 + k * 4, 8.5, true, DK); });
        idY = y0 + nl.length * 4 + 2.5;
      }
      tx('ID ' + st.roll, 32, idY, 7, true, DK);
      var kv = [['CLASS / PROGRAM', st.program], ['GROUP', st.groupName], ['SECTION', st.sectionName], ['SHIFT', RC.SHIFT],
                ['SESSION', RC.SESSION], ['VERSION', RC.VERSION], ['CATEGORY', st.category], ['HOUSE', st.house]];
      kv.forEach(function(p, i){
        var x = 11 + (i % 2) * 33, y = 61 + Math.floor(i / 2) * 8;
        tx(p[0], x, y, 5, false, GR);
        tx(fit(p[1] || '-', 30, 7.5, true), x, y + 3.6, 7.5, true, DK);
      });

      /* left: tiles */
      fill(B); pdf.roundedRect(8, 97, 68, 16, 2.5, 2.5, 'F');
      tx('GRADE POINT AVERAGE', 11, 101, 5.5, false, W);
      tx(f2_(r.gpa), 11, 108, 17, true, W);
      tx('Grade ' + r.gpaLetter, 73, 108, 10, true, W, 'right');
      function tile(x, y, label, val, color){
        fill([243, 246, 250]); pdf.roundedRect(x, y, 33, 13, 2, 2, 'F');
        tx(label, x + 2.5, y + 3.6, 5, false, GR);
        tx(val, x + 2.5, y + 9, 10, true, color || DK);
      }
      tile(8, 116, 'RESULT', r.passed ? 'Pass' : 'Fail', r.passed ? [30, 126, 52] : RD);
      tile(43, 116, 'TOTAL MARKS', f2_(r.totalRounded));
      tile(8, 131, 'WITH FRACTION', f2_(r.totalFrac));
      tile(43, 131, 'TOTAL GP', f2_(r.totalGP));
      tile(8, 146, 'POSITION IN SECTION', pos(r.rankSection, cnt.sec[st.sectionName]));
      tile(43, 146, 'POSITION IN GROUP', pos(r.rankGroup, cnt.grp[st.groupName]));

      /* left: grade scale */
      tx('GRADE SCALE', 8, 163, 5.5, true, GR);
      sc.forEach(function(g, i){
        var hi = i === 0 ? 100 : sc[i - 1].min - 1;
        tx(g.letter, 9, 168 + i * 4.3, 7, true, DK);
        tx(g.min + ' - ' + hi + '   GP ' + g.gp, 20, 168 + i * 4.3, 7, false, DK);
      });

      /* right: table */
      var X0 = 80, TW = 209, y0 = 31, hdrH = 8, nP = cols.length + (aw > 0 ? 1 : 0);
      var pw = nP ? Math.max(12, Math.min(24, (TW - 67 - 34) / nP)) : 0, sw = TW - 67 - nP * pw;
      if (sw < 28 && nP){ pw = (TW - 67 - 28) / nP; sw = 28; }
      var xs = {}, cx = X0;
      xs.srl = [cx, 7]; cx += 7;
      xs.sub = [cx, sw]; cx += sw;
      var pcx = []; cols.forEach(function(c){ pcx.push([cx, pw]); cx += pw; });
      var acx = null; if (aw > 0){ acx = [cx, pw]; cx += pw; }
      xs.tot = [cx, 15]; cx += 15; xs.hi = [cx, 12]; cx += 12; xs.av = [cx, 12]; cx += 12; xs.gr = [cx, 11]; cx += 11; xs.gp = [cx, 10];

      fill([238, 242, 247]); pdf.rect(X0, y0, TW, hdrH, 'F');
      function hd(x, w, label){
        pdf.setFont('helvetica', 'bold'); pdf.setFontSize(6);
        var ls = pdf.splitTextToSize(T(label), w - 1.5).slice(0, 2);
        ls.forEach(function(l, i){ tx(l, x + w / 2, y0 + hdrH / 2 + (i - (ls.length - 1) / 2) * 2.8, 6, true, [43, 54, 69], 'center'); });
      }
      hd(xs.srl[0], xs.srl[1], 'Srl'); tx('Subject', xs.sub[0] + 2, y0 + hdrH / 2, 6.5, true, [43, 54, 69]);
      cols.forEach(function(c, i){ hd(pcx[i][0], pcx[i][1], c.label); });
      if (acx) hd(acx[0], acx[1], 'Attendance');
      hd(xs.tot[0], xs.tot[1], 'Total of 100'); hd(xs.hi[0], xs.hi[1], 'Highest'); hd(xs.av[0], xs.av[1], 'Class Avg');
      hd(xs.gr[0], xs.gr[1], 'Grade'); hd(xs.gp[0], xs.gp[1], 'GP');
      strk(B); pdf.setLineWidth(0.4); pdf.line(X0, y0 + hdrH, X0 + TW, y0 + hdrH);

      var n = r.subs.length, rowH = Math.max(5.5, Math.min(10, (150 - (y0 + hdrH) - 7) / n)), two = rowH >= 7, y = y0 + hdrH;
      function pcell(x, w, p){
        var mid = x + w / 2;
        if (!p){ tx('-', mid, y + rowH / 2, 7, false, [193, 200, 210], 'center'); return; }
        var col = p.failed ? RD : DK, rawS = p.absent ? 'AB' : t2_(p.shownRaw) + '/' + p.shownFull;
        if (two){
          dual(mid, y + rowH * 0.38, t2_(p.conv), '/' + p.weight, 7.5, 5.5, col);
          tx(rawS + (p.failed ? ' - Fail' : ''), mid, y + rowH * 0.78, 5.5, false, p.failed ? RD : GR, 'center');
        } else tx(t2_(p.conv) + ' (' + rawS + ')' + (p.failed ? ' F' : ''), mid, y + rowH / 2, 5.8, p.failed, col, 'center');
      }
      r.subs.forEach(function(s, i){
        if (i % 2 === 1){ fill([250, 251, 253]); pdf.rect(X0, y, TW, rowH, 'F'); }
        var byId = {}; s.calc.parts.forEach(function(p){ byId[p.id] = p; });
        tx(String(i + 1), xs.srl[0] + xs.srl[1] / 2, y + rowH / 2, 7, false, DK, 'center');
        tx(fit(s.label + (s.fourth ? ' (4th)' : ''), sw - 3, 7.5, true), xs.sub[0] + 2, y + rowH / 2, 7.5, true, DK);
        cols.forEach(function(c, k){ pcell(pcx[k][0], pcx[k][1], byId[c.id]); });
        if (acx){
          var a = s.calc.att, m = acx[0] + acx[1] / 2;
          if (two){ dual(m, y + rowH * 0.38, t2_(a.conv), '/' + aw, 7.5, 5.5, DK); tx(Math.round(a.pct || 0) + '%', m, y + rowH * 0.78, 5.5, false, GR, 'center'); }
          else tx(t2_(a.conv) + ' (' + Math.round(a.pct || 0) + '%)', m, y + rowH / 2, 5.8, false, DK, 'center');
        }
        var tm = xs.tot[0] + xs.tot[1] / 2;
        fill([238, 246, 249]); pdf.rect(xs.tot[0], y, xs.tot[1], rowH, 'F');
        dual(tm, y + rowH * (two ? 0.38 : 0.5), f2_(s.total), '/100', 7.5, 5.5, DK);
        if (two){
          fill([224, 229, 236]); pdf.roundedRect(xs.tot[0] + 2, y + rowH - 2.4, xs.tot[1] - 4, 1, 0.5, 0.5, 'F');
          fill(gtint(s.gp)[2]); pdf.roundedRect(xs.tot[0] + 2, y + rowH - 2.4, Math.max(0.6, (xs.tot[1] - 4) * Math.min(100, s.total) / 100), 1, 0.5, 0.5, 'F');
        }
        tx(f2_(s.highest), xs.hi[0] + xs.hi[1] / 2, y + rowH / 2, 7, false, DK, 'center');
        tx(avg[s.key] === undefined ? '' : f2_(avg[s.key]), xs.av[0] + xs.av[1] / 2, y + rowH / 2, 7, false, DK, 'center');
        var t = gtint(s.gp), gm = xs.gr[0] + xs.gr[1] / 2;
        fill(t[0]); pdf.roundedRect(gm - 4, y + rowH / 2 - 2, 8, 4, 2, 2, 'F');
        tx(s.letter, gm, y + rowH / 2, 7, true, t[1], 'center');
        tx(f2_(s.gp), xs.gp[0] + xs.gp[1] / 2, y + rowH / 2, 7, false, DK, 'center');
        strk(LN); pdf.setLineWidth(0.15); pdf.line(X0, y + rowH, X0 + TW, y + rowH);
        y += rowH;
      });
      fill([238, 242, 247]); pdf.rect(X0, y, TW, 7, 'F');
      tx('Total Marks & Total Grade Point', X0 + 2, y + 3.5, 7.5, true, DK);
      tx(f2_(r.totalRounded) + '/' + (n * 100), xs.tot[0] + xs.tot[1] / 2, y + 3.5, 6.5, true, DK, 'center');
      tx(f2_(r.totalGP), xs.gp[0] + xs.gp[1] / 2, y + 3.5, 7, true, DK, 'center');
      y += 7;

      /* notes + remarks */
      pdf.setFont('helvetica', 'normal'); pdf.setFontSize(5.8);
      var note = pdf.splitTextToSize(T('Each part shows converted marks / weight, with marks obtained / full marks below. AB = absent. Red = below the pass marks (Fail). Total = sum of all parts' + (aw > 0 ? ' and attendance' : '') + '.'), TW);
      note.forEach(function(l, i){ tx(l, X0, y + 3 + i * 2.6, 5.8, false, GR); });
      y += 3 + note.length * 2.6 + 3;
      pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8);
      var rem = pdf.splitTextToSize(T(remark_(r)), TW - 8).slice(0, 3), rh = 7 + rem.length * 3.8;
      fill([246, 248, 251]); pdf.rect(X0, y, TW, rh, 'F'); fill(B); pdf.rect(X0, y, 1, rh, 'F');
      tx('REMARKS', X0 + 4, y + 3, 5.5, true, GR);
      rem.forEach(function(l, i){ tx(l, X0 + 4, y + 7 + i * 3.8, 8, false, DK); });

      /* signatures */
      var sg = [[teacher, teacherRole], ['', "Guardian's Signature"], [RC.PRINCIPAL_NAME, String(RC.PRINCIPAL_ROLE || '').replace(/\n/g, ' ')]];
      sg.forEach(function(g, i){
        var x = X0 + i * (60 + 14.5);
        strk(DK); pdf.setLineWidth(0.3); pdf.line(x, 192, x + 60, 192);
        tx(fit(g[0], 60, 8, true), x + 30, 195.5, 8, true, DK, 'center');
        tx(fit(g[1], 60, 7, false), x + 30, 199.5, 7, false, GR, 'center');
      });
      tx('Computer-generated transcript  -  EduView  -  ' + new Date().toLocaleDateString('en-GB'), 148.5, 206, 6, false, GR, 'center');
    }

    function save(blob){
      var file = null;
      try { file = new File([blob], name, {type: 'application/pdf'}); } catch (x) {}
      if (ios && file && navigator.canShare && navigator.canShare({files: [file]})) return navigator.share({files: [file]}).catch(function(){});
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function(){ URL.revokeObjectURL(a.href); }, 60000);
    }

    loadFonts_(pdf).then(function(fn){ FN = fn; return loadLogo_(); }).then(function(logo){
    var i = 0;
      function step(){
        if (i >= list.length) return Promise.resolve();
        btn.textContent = 'Creating ' + (i + 1) + ' / ' + list.length + '...';
        return loadImg_(list[i].st.photoUrl, false).then(function(photo){
          if (i > 0) pdf.addPage('a4', 'landscape');
          drawCard(list[i], logo, photo);
          i++;
          return new Promise(function(r){ setTimeout(r, 0); }).then(step);
        });
      }
      return step();
    }).then(function(){
      var blob = pdf.output('blob');
      btn.disabled = false;
      btn.textContent = ios ? '\u2B07\uFE0F Save PDF' : '\u2B07\uFE0F Download again';
      btn.onclick = function(){ save(blob); };
      if (ios) EV.toast('PDF is ready. Tap Save PDF.', 'success'); else save(blob);
    }).catch(function(err){
      btn.disabled = false; btn.textContent = '\u2B07\uFE0F Download PDF';
      EV.toast('PDF failed: ' + ((err && err.message) || err), 'error');
    });
  }

  /* ---------- viewer ---------- */
  function downloadPdf(list){
    var btn = document.getElementById('tcPrintBtn'), e = examOf();
    if (!window.html2canvas || !window.jspdf){ EV.toast('PDF tools did not load. Check the internet connection and reload.', 'error'); return; }
    var ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
    btn.disabled = true;
    var host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:0;top:0;z-index:-1;width:285mm;pointer-events:none;background:#fff';
    document.body.appendChild(host);
    var pdf = new window.jspdf.jsPDF({orientation: 'landscape', unit: 'mm', format: 'a4', compress: true});
    var i = 0;
    var name = ('ReportCards_' + e.name + (S.section ? '_' + S.section : '') + '.pdf').replace(/[^\w.-]+/g, '_');

    function step(){
      if (i >= list.length) return Promise.resolve();
      btn.textContent = 'Creating ' + (i + 1) + ' / ' + list.length + '...';
      host.innerHTML = cardHtml3(list[i]);
            return new Promise(function(res){ setTimeout(res, 40); }).then(function(){
        return window.html2canvas(host.firstChild, {scale: 1.6, useCORS: true, backgroundColor: '#ffffff', logging: false, scrollX: 0, scrollY: 0, windowWidth: 1120});
      }).then(function(canvas){
        if (i > 0) pdf.addPage('a4', 'landscape');
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.88), 'JPEG', 6, 6.5, 285, 197, undefined, 'FAST');
        i++;
        return step();
      });
    }

    function save(blob){
      var file = null;
      try { file = new File([blob], name, {type: 'application/pdf'}); } catch(x){}
      if (ios && file && navigator.canShare && navigator.canShare({files: [file]})){
        return navigator.share({files: [file]}).catch(function(){});
      }
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function(){ URL.revokeObjectURL(a.href); }, 60000);
    }

    step().then(function(){
      document.body.removeChild(host);
      var blob = pdf.output('blob');
      btn.disabled = false;
      btn.textContent = ios ? '\u2B07\uFE0F Save PDF' : '\u2B07\uFE0F Download again';
      btn.onclick = function(){ save(blob); };
      if (ios) EV.toast('PDF is ready. Tap Save PDF.', 'success'); else save(blob);
    }).catch(function(err){
      if (host.parentNode) document.body.removeChild(host);
      btn.disabled = false; btn.textContent = '\u2B07\uFE0F Download PDF';
      EV.toast('PDF failed: ' + ((err && err.message) || err), 'error');
    });
  }

  function openViewer(list){
  if (!list.length){ EV.toast('Nothing to show', 'error'); return; }
    var html = list.map(cardHtml3).join('');
        var inner = document.getElementById('tcInner'), v = document.getElementById('tcView');
    inner.innerHTML = html;
    inner.style.zoom = Math.min(1, (window.innerWidth - 20) / 1100);
    document.getElementById('tcCount').textContent = list.length + (list.length === 1 ? ' report card' : ' report cards');
    v.style.display = 'flex';
    document.getElementById('tcClose').onclick = function(){ v.style.display = 'none'; inner.innerHTML = ''; };
     var pb = document.getElementById('tcPrintBtn');
    pb.disabled = false; pb.textContent = '\u2B07\uFE0F Download PDF';
    pb.onclick = function(){ vectorPdf(list); };
  }

  /* ---------- Result summary: filters, charts, list ---------- */
  var RF = 'width:100%;padding:9px 10px;border-radius:10px;border:1.5px solid var(--border);background:var(--input-bg);font-family:inherit;font-size:13px';

  /* failed MAIN subjects of one student (the 4th subject never counts) */
  function fi_(r){
    if (r._fi) return r._fi;
    var f = r.subs.filter(function(s){ return s.gp === 0 && (!s.fourth || PR.fourthFail === 'yes'); });
    r._fi = {n: f.length, keys: f.map(function(s){ return s.key; }), names: f.map(function(s){ return s.label; })};
    return r._fi;
  }

  function filtered(ignoreQ, baseOnly){
    var q = (S.q || '').toLowerCase(), gmin = parseFloat(S.gmin), gmax = parseFloat(S.gmax);
    var out = results.filter(function(r){
      if (S.section && r.st.sectionName !== S.section) return false;
      if (S.group && r.st.groupName !== S.group) return false;
      if (baseOnly) return true;
      if (S.res === 'pass' && !r.passed) return false;
      if (S.res === 'fail' && r.passed) return false;
      if (S.grade && r.gpaLetter !== S.grade) return false;
      var f = fi_(r);
      if (S.fc !== undefined && S.fc !== ''){
        var n = +S.fc;
        if (S.fcm === 'ge' ? f.n < n : f.n !== n) return false;
      }
      if (S.subj && f.keys.indexOf(S.subj) < 0) return false;
      if (!isNaN(gmin) && r.gpa < gmin) return false;
      if (!isNaN(gmax) && r.gpa > gmax) return false;
      if (!ignoreQ && q && r.st.name.toLowerCase().indexOf(q) < 0 && r.st.roll.indexOf(q) < 0) return false;
      return true;
    });
    var so = S.sort || 'roll';
    if (so === 'gpa_d') out.sort(function(a, b){ return (b.gpa - a.gpa) || (b.totalFrac - a.totalFrac); });
    else if (so === 'gpa_a') out.sort(function(a, b){ return (a.gpa - b.gpa) || (a.totalFrac - b.totalFrac); });
    else if (so === 'tot_d') out.sort(function(a, b){ return b.totalFrac - a.totalFrac; });
    else if (so === 'fail_d') out.sort(function(a, b){ return fi_(b).n - fi_(a).n || a.st.roll.localeCompare(b.st.roll, undefined, {numeric: true}); });
    return out;
  }

  function opt_(v, l, cur){ return '<option value="' + esc(v) + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + esc(l) + '</option>'; }
  function sel_(f, label, cur, opts){
    return '<div class="field" style="margin:0"><label style="font-size:11px">' + label + '</label><select class="rfIn" data-f="' + f + '" style="' + RF + '">' +
      opts.map(function(o){ return opt_(o[0], o[1], cur); }).join('') + '</select></div>';
  }
  function inp_(f, label, cur){
    return '<div class="field" style="margin:0"><label style="font-size:11px">' + label + '</label><input class="rfIn" data-f="' + f + '" type="number" inputmode="decimal" step="any" value="' + esc(cur === undefined ? '' : cur) + '" style="' + RF + '"></div>';
  }

  function drawFilters(){
    var box = document.getElementById('rpFilters'); if (!box) return;
    if (!S.examId){ box.innerHTML = ''; return; }
    var e = examOf(), secs = {}, grps = {}, i;
    results.forEach(function(r){ if (r.st.sectionName) secs[r.st.sectionName] = 1; if (r.st.groupName) grps[r.st.groupName] = 1; });
    var sk = Object.keys(secs).sort(), gk = Object.keys(grps).sort();
    if (sk.indexOf(S.section) < 0) S.section = '';
    if (gk.indexOf(S.group) < 0) S.group = '';
    var subjOpts = [['', 'Any subject']].concat((e.subjects || []).map(function(s){ return [s.key, s.label]; }));
    if (!subjOpts.some(function(o){ return o[0] === S.subj; })) S.subj = '';
    var gradeOpts = [['', 'Any grade']].concat(scale.slice().sort(function(a, b){ return b.min - a.min; }).map(function(g){ return [g.letter, g.letter]; }));

    var base = filtered(true, true), cnt = {}, maxN = 0;
    base.forEach(function(r){ var n = fi_(r).n; cnt[n] = (cnt[n] || 0) + 1; if (n > maxN) maxN = n; });
    var top = Math.min(13, Math.max(7, maxN)), nPass = base.filter(function(r){ return r.passed; }).length;
    var chipList = [['all', 'All', base.length], ['pass', 'Pass', nPass], ['fail', 'Fail', base.length - nPass]];
    for (i = 1; i <= top; i++) chipList.push(['f' + i, 'Failed ' + i, cnt[i] || 0]);
    var fcSet = (S.fc !== undefined && S.fc !== '');
    function chipHtml(c){
      var on = c[0] === 'all' ? (!S.res && !fcSet) : c[0] === 'pass' ? S.res === 'pass' && !fcSet :
               c[0] === 'fail' ? S.res === 'fail' && !fcSet : (fcSet && S.fcm !== 'ge' && 'f' + S.fc === c[0] && !S.res);
      var cls = 'rr-chip' + (on ? ' on' : '') + (c[2] === 0 && c[0] !== 'all' ? ' zero' : '') + (c[0] === 'pass' ? ' good' : c[0] === 'fail' ? ' bad' : '');
      return '<button class="' + cls + '" data-chip="' + c[0] + '">' + c[1] + ' <b>' + c[2] + '</b></button>';
    }
    var mainChips = chipList.slice(0, 3).map(chipHtml).join('');
    var failChips = chipList.slice(3).map(chipHtml).join('');
    var advOpen = !!(S.section || S.group || S.grade || S.subj || S.gmin || S.gmax || (S.sort && S.sort !== 'roll') || S.fcm === 'ge');
    function fld_(inner, label){ return '<div><label>' + label + '</label>' + inner + '</div>'; }
    function selx_(f, label, cur, opts){ return fld_('<select class="rfIn" data-f="' + f + '" style="' + RF + '">' + opts.map(function(o){ return opt_(o[0], o[1], cur); }).join('') + '</select>', label); }
    function numx_(f, label, cur){ return fld_('<input class="rfIn" data-f="' + f + '" type="number" inputmode="decimal" step="any" value="' + esc(cur === undefined ? '' : cur) + '" style="' + RF + '">', label); }

    var nums = [['', 'Any']]; for (i = 0; i <= top; i++) nums.push([String(i), String(i)]);
    box.innerHTML = '<div class="card">' +
      '<div class="rr-search"><span>🔍</span><input class="rfIn" data-f="q" placeholder="Search name or roll" value="' + esc(S.q || '') + '"></div>' +
      '<div class="rr-chips">' + mainChips + '</div>' +
      '<div class="rr-chips scroll">' + failChips + '</div>' +
      '<details class="rr-more"' + (advOpen ? ' open' : '') + '><summary>More filters &amp; sorting</summary><div class="rr-grid">' +
      selx_('section', 'Section', S.section, [['', 'All sections']].concat(sk.map(function(k){ return [k, k]; }))) +
      selx_('group', 'Group', S.group, [['', 'All groups']].concat(gk.map(function(k){ return [k, k]; }))) +
      selx_('grade', 'Overall grade', S.grade || '', gradeOpts) +
      selx_('subj', 'Failed in subject', S.subj || '', subjOpts) +
      selx_('fcm', 'Failed subjects', S.fcm || 'eq', [['eq', 'Exactly'], ['ge', 'At least']]) +
      selx_('fc', 'How many', fcSet ? S.fc : '', nums) +
      numx_('gmin', 'GPA from', S.gmin) + numx_('gmax', 'GPA to', S.gmax) +
      '<div style="grid-column:1/-1">' + selx_('sort', 'Sort by', S.sort || 'roll', [['roll', 'Roll'], ['gpa_d', 'GPA high to low'], ['gpa_a', 'GPA low to high'], ['tot_d', 'Total marks high to low'], ['fail_d', 'Most failed subjects first']]) + '</div>' +
      '</div></details>' +
      '<div class="rr-acts"><button id="rfReset">Reset</button><button id="rfCsv">⬇️ CSV list</button></div>' +
      '<button class="btn-primary full" id="rfPrint" style="margin-top:10px">⬇️ Preview &amp; PDF of these students</button></div>';

    Array.prototype.forEach.call(box.querySelectorAll('.rfIn'), function(el){
      var f = el.getAttribute('data-f'), isSel = el.tagName === 'SELECT';
      el[isSel ? 'onchange' : 'oninput'] = function(){
        S[f] = el.value;
        if (isSel) drawFilters();
        drawList();
      };
    });
    Array.prototype.forEach.call(box.querySelectorAll('[data-chip]'), function(b){
      b.onclick = function(){
        var c = b.getAttribute('data-chip');
        S.res = ''; S.fc = ''; S.fcm = 'eq';
        if (c === 'pass') S.res = 'pass'; else if (c === 'fail') S.res = 'fail';
        else if (c !== 'all') S.fc = c.slice(1);
        drawFilters(); drawList();
      };
    });
    document.getElementById('rfReset').onclick = function(){
      S.res = ''; S.grade = ''; S.fc = ''; S.fcm = 'eq'; S.subj = ''; S.gmin = ''; S.gmax = ''; S.q = ''; S.section = ''; S.group = ''; S.sort = 'roll';
      drawFilters(); drawList();
    };
    document.getElementById('rfCsv').onclick = function(){ csvList_(filtered(false)); };
    document.getElementById('rfPrint').onclick = function(){
      var rows = filtered(false);
      if (!rows.length){ EV.toast('No students match the filters', 'error'); return; }
      if (rows.length > 100){ EV.toast(rows.length + ' students is too many for one PDF. Narrow the filters (max 100).', 'error'); return; }
      openViewer(rows);
    };
  }
  function fillSections(){ drawFilters(); }

  function csvList_(rows){
    if (!rows.length){ EV.toast('Nothing to download', 'error'); return; }
    function c(v){ v = (v === undefined || v === null) ? '' : String(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    var head = ['Roll', 'Name', 'Section', 'Group', 'Result', 'GPA', 'Grade', 'Total marks', 'Total with fraction', 'Failed subjects (count)', 'Failed subjects', 'Position in section', 'Position in group'];
    var lines = rows.map(function(r){
      var f = fi_(r);
      return [r.st.roll, r.st.name, r.st.sectionName, r.st.groupName, r.passed ? 'Pass' : 'Fail', f2_(r.gpa), r.gpaLetter, r.totalRounded, r.totalFrac, f.n, f.names.join('; '), r.rankSection || '', r.rankGroup || ''].map(c).join(',');
    });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + [head.join(',')].concat(lines).join('\r\n')], {type: 'text/csv;charset=utf-8'}));
    a.download = ('Result_summary_' + examOf().name + '.csv').replace(/[^\w.-]+/g, '_');
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  }

  function bars_(items){
    var max = 0; items.forEach(function(it){ if (it.v > max) max = it.v; });
    return items.map(function(it){
      var w = max ? Math.round(it.v / max * 100) : 0;
      return '<div class="rr-bar"><div class="l">' + esc(it.l) + '</div><div class="t"><i style="width:' + w + '%;background:' + (it.c || 'var(--navy)') + '"></i></div><div class="n">' + esc(it.t) + '</div></div>';
    }).join('');
  }

  function chartsHtml_(base){
    if (!base.length) return '';
    var e = examOf(), pass = base.filter(function(r){ return r.passed; }).length, fail = base.length - pass;
    var pct = Math.round(pass / base.length * 100);
    var gp = base.filter(function(r){ return r.passed; }).map(function(r){ return r.gpa; });
    var avg = gp.length ? gp.reduce(function(a, b){ return a + b; }, 0) / gp.length : 0;
    var scope = S.section || 'all sections';
    var top = '<div class="rr-sec">Result overview &middot; ' + esc(scope) + (S.group ? ', ' + esc(S.group) : '') + '</div>' +
      '<div class="card tdy" style="cursor:default"><div class="ring" style="--p:' + pct + '"><span>' + pct + '%</span></div>' +
      '<div class="tdy-tx"><div class="tdy-row"><i style="background:#43a047"></i><b>' + pass + '</b> passed</div>' +
      '<div class="tdy-row"><i style="background:#ef5350"></i><b>' + fail + '</b> failed</div>' +
      '<div class="tdy-sub">' + base.length + ' students &middot; average GPA of passed ' + f2_(avg) + '</div></div></div>';

    var fcnt = {}, maxN = 0;
    base.forEach(function(r){ var n = fi_(r).n; fcnt[n] = (fcnt[n] || 0) + 1; if (n > maxN) maxN = n; });
    var fitems = [], i;
    for (i = 0; i <= Math.max(3, maxN); i++) fitems.push({l: i === 0 ? 'None failed' : i + ' failed', v: fcnt[i] || 0, t: String(fcnt[i] || 0), c: i === 0 ? '#43a047' : '#ef5350'});

    var sc = scale.slice().sort(function(a, b){ return b.min - a.min; }), gc = {}, pal = ['#2e9e58', '#4caf50', '#2f6fe4', '#e09a1a', '#f08a24', '#ef5350', '#8e24aa', '#546e7a'];
    base.forEach(function(r){ gc[r.gpaLetter] = (gc[r.gpaLetter] || 0) + 1; });
    var gitems = sc.map(function(g, k){ return {l: g.letter, v: gc[g.letter] || 0, t: String(gc[g.letter] || 0), c: pal[k % pal.length]}; });

    var sitems = (e.subjects || []).map(function(es){
      var n = 0, p = 0;
      base.forEach(function(r){ r.subs.forEach(function(s){ if (s.key === es.key){ n++; if (s.gp > 0) p++; } }); });
      var pc = n ? Math.round(p / n * 100) : 0;
      return {l: es.label, v: pc, t: n ? pc + '%' : '-', c: pc >= 80 ? '#43a047' : pc >= 60 ? '#2f6fe4' : '#e09a1a'};
    });

    return top + '<div class="card" style="margin-top:12px"><details class="rr-chart"><summary>Breakdown</summary>' +
      '<div class="h">Students by failed subjects</div>' + bars_(fitems) +
      '<div class="h">Overall grade</div>' + bars_(gitems) +
      '<div class="h">Subject pass rate</div>' + bars_(sitems) + '</details></div>';
  }

  function drawList(){
    var box = document.getElementById('rpList'); if (!box) return;
    if (!S.examId){ box.innerHTML = '<div class="hint-text" style="padding:6px 4px">Choose an exam to see its results.</div>'; return; }
    var base = filtered(true, true), rows = filtered(false), pass = rows.filter(function(r){ return r.passed; }).length;
    var h = chartsHtml_(base);
    h += '<div class="rr-sec">Students</div><div class="rr-count"><b>' + rows.length + '</b> shown <span>&middot;</span> <span class="g">' + pass + ' pass</span> <span>&middot;</span> <span class="r">' + (rows.length - pass) + ' fail</span></div>';
    if (!rows.length) h += '<div class="card"><div class="hint-text">' + (results.length ? 'No students match these filters.' : 'No marks have been entered for this exam yet.') + '</div></div>';
    else {
      h += '<div class="card rr-list">';
      rows.slice(0, 100).forEach(function(r){
        var f = fi_(r);
        h += '<div class="rr-row ' + (r.passed ? 'pass' : 'fail') + '"><div class="rr-av">' + esc(EV.initials(r.st.name)) + '</div>' +
          '<div class="rr-mid"><div class="rr-name">' + esc(r.st.name) + '</div>' +
          '<div class="rr-meta">' + esc(r.st.roll) + ' &middot; <b>GPA ' + f2_(r.gpa) + '</b> &middot; Total ' + f2_(r.totalRounded) + '</div>' +
          (f.n ? '<div class="rr-fails">' + f.names.map(function(n){ return '<span>' + esc(n) + '</span>'; }).join('') + '</div>' : '') + '</div>' +
          '<div class="rr-right"><span class="pill ' + (r.passed ? 'pill-green' : 'pill-red') + '">' + (r.passed ? 'Pass' : 'Fail') + '</span>' +
          '<button class="rr-view rpView" data-roll="' + esc(r.st.roll) + '">View &rsaquo;</button></div></div>';
      });
      if (rows.length > 100) h += '<div class="hint-text" style="padding:10px 0">Showing the first 100. Narrow the filters to see the rest.</div>';
      h += '</div>';
    }
    box.innerHTML = h;
    Array.prototype.forEach.call(box.querySelectorAll('.rpView'), function(b){
      b.onclick = function(){ openViewer(results.filter(function(r){ return r.st.roll === b.getAttribute('data-roll'); })); };
    });
  }

  function setTab(t){
    document.getElementById('rpTabRes').style.display = t === 'res' ? '' : 'none';
    var st = document.getElementById('rpTabSet');
    st.style.display = t === 'set' ? '' : 'none';
    if (t === 'set' && !st.firstChild){
      var ph = document.createElement('div');
      ph.className = 'card'; ph.innerHTML = '<div class="hint-text" style="padding:18px 4px;text-align:center">Loading report settings&hellip;</div>';
      st.appendChild(ph);
      var fr = document.createElement('iframe');
      fr.src = 'results-settings.html'; fr.setAttribute('title', 'Report settings');
      fr.style.cssText = 'width:100%;height:0;border:0;display:block;background:transparent;visibility:hidden';
      fr.onload = function(){
        try {
          var d = fr.contentDocument, tries = 0;
          var fit = function(){ fr.style.height = Math.max(300, d.documentElement.scrollHeight) + 'px'; };
          new fr.contentWindow.ResizeObserver(fit).observe(d.body);
          (function waitReady(){                       // show the frame only once the settings form has drawn
            if (d.querySelector('#app .card, #app .field') || ++tries > 100){ fit(); fr.style.visibility = 'visible'; ph.remove(); }
            else setTimeout(waitReady, 150);
          })();
        } catch(e){ fr.style.height = '82vh'; fr.style.visibility = 'visible'; ph.remove(); }
      };
      st.appendChild(fr);
    }
    Array.prototype.forEach.call(document.querySelectorAll('.rpTab'), function(b){
      b.className = 'rpTab' + (b.getAttribute('data-t') === t ? ' on' : '');
    });
  }

  function drawShell(){
    app.innerHTML = '<a class="rr-back" href="results-admin.html">&lsaquo; Results</a>' +
      '<div class="seg"><button class="rpTab" data-t="res"><span>📊</span> Summary</button><button class="rpTab" data-t="set"><span>⚙️</span> Report settings</button></div>' +
      '<div id="rpTabSet" style="display:none"></div>' +
      '<div id="rpTabRes"><div class="card"><div class="field" style="margin:0"><label>Exam</label><select id="rpExam"><option value="">Select exam</option>' +
      exams.map(function(e){ return '<option value="' + esc(e.id) + '">' + esc(e.name) + (e.batch ? ' (batch ' + esc(e.batch) + ')' : '') + '</option>'; }).join('') + '</select></div></div>' +
      '<div id="rpFilters"></div><div id="rpList"><div class="hint-text" style="padding:6px 4px">Choose an exam to see its results.</div></div></div>';
    document.getElementById('rpExam').onchange = function(){ selectExam(this.value); };
    Array.prototype.forEach.call(document.querySelectorAll('.rpTab'), function(b){ b.onclick = function(){ setTab(b.getAttribute('data-t')); }; });
    setTab('res');
  }

  /* ---------- screen ---------- */
  function filteredOld(ignoreQ){
  var q = S.q.toLowerCase();
    return results.filter(function(r){
      return (!S.section || r.st.sectionName === S.section) &&
        (ignoreQ || !q || r.st.name.toLowerCase().indexOf(q) > -1 || r.st.roll.indexOf(q) > -1);
    });
  }

  function fillSectionsOld(){
  var o = {}; results.forEach(function(r){ if (r.st.sectionName) o[r.st.sectionName] = 1; });
    var keys = Object.keys(o).sort();
    if (keys.indexOf(S.section) < 0) S.section = '';
    document.getElementById('rpSec').innerHTML = '<option value="">All sections</option>' +
      keys.map(function(k){ return '<option' + (k === S.section ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join('');
  }

  function drawListOld(){
  var box = document.getElementById('rpList');
    if (!S.examId){ box.innerHTML = '<div class="hint-text">Choose an exam.</div>'; return; }
    var rows = filtered(false), pass = rows.filter(function(r){ return r.passed; }).length;
    var h = '<div class="hint-text" style="margin:4px 0 10px"><b>' + rows.length + '</b> students &middot; ' +
      '<span style="color:#2e7d32">' + pass + ' pass</span> &middot; <span style="color:var(--error)">' + (rows.length - pass) + ' fail</span></div>';
    if (!rows.length) h += '<div class="card"><div class="hint-text">No marks have been entered for this exam yet.</div></div>';
    else {
      h += '<div class="card">';
      rows.slice(0, 100).forEach(function(r){
        h += '<div class="list-row"><div class="row-info"><div class="row-name">' + esc(r.st.name) + '</div>' +
          '<div class="row-sub">' + esc(r.st.roll) + ' &middot; GPA ' + f2_(r.gpa) + ' &middot; Total ' + f2_(r.totalRounded) + ' &middot; ' + r.subs.length + ' subjects</div></div>' +
          '<span class="pill ' + (r.passed ? 'pill-green' : 'pill-red') + '">' + (r.passed ? 'Pass' : 'Fail') + '</span>' +
          '<button class="btn-sm rpView" data-roll="' + esc(r.st.roll) + '">View</button></div>';
      });
      if (rows.length > 100) h += '<div class="hint-text" style="margin-top:8px">Showing the first 100. Use the section filter or search.</div>';
      h += '</div>';
    }
    box.innerHTML = h;
    Array.prototype.forEach.call(box.querySelectorAll('.rpView'), function(b){
      b.onclick = function(){
        openViewer(results.filter(function(r){ return r.st.roll === b.getAttribute('data-roll'); }));
      };
    });
  }

  function selectExam(id){
    S.examId = id; S.section = ''; results = [];
    if (!id){ fillSections(); drawList(); return; }
    document.getElementById('rpList').innerHTML = '<div class="hint-text">Calculating...</div>';
    function loadData(xid){
      return Promise.all([
        ctx.school.collection('marks').where('examId', '==', xid).get(),
        ctx.school.collection('attendance').where('examId', '==', xid).get()
      ]).then(function(r){
        var marks = [], att = {};
        r[0].forEach(function(d){ marks.push(d.data()); });
        r[1].forEach(function(d){ var a = d.data(); att[a.roll] = a.pct; });
        return {marks: marks, att: att};
      });
    }
    function carryIds(x, acc){
      var parts = (x.components || []).slice();
      Object.keys(x.scheme || {}).forEach(function(k){ parts = parts.concat(x.scheme[k].parts || []); });
      parts.forEach(function(p){
        if (p.type === 'carry' && p.from && !acc[p.from]){
          acc[p.from] = 1;
          var y = exams.filter(function(z){ return z.id === p.from; })[0];
          if (y) carryIds(y, acc);
        }
      });
      return acc;
    }
    var ids = Object.keys(carryIds(examOf(), {})), prevOf = {}, main;
    loadData(id).then(function(d){
      main = d;
      return Promise.all(ids.map(function(pid){
        return loadData(pid).then(function(pd){
          var by = {};
          pd.marks.forEach(function(m){ (by[m.roll] = by[m.roll] || {})[m.subjectKey] = m.scores || {}; });
          prevOf[pid] = {exam: exams.filter(function(z){ return z.id === pid; })[0], byRoll: by, att: pd.att};
        });
      }));
    }).then(function(){
      results = calcAll3(examOf(), students, main, scale, prevOf, PR, FM);
      fillSections(); drawList();
    }).catch(function(e){
      document.getElementById('rpList').innerHTML = '<div class="card"><div class="hint-text">Could not load marks: ' + esc(e.code || e.message) + '</div></div>';
    });
  }

  function drawShellOld(){
  app.innerHTML = '<a class="hint-text" href="results-admin.html" style="display:block;margin-bottom:10px">&lsaquo; Results</a>' +
      '<div class="card"><div class="field"><label>Exam</label><select id="rpExam"><option value="">Select exam</option>' +
      exams.map(function(e){ return '<option value="' + esc(e.id) + '">' + esc(e.name) + (e.batch ? ' (batch ' + esc(e.batch) + ')' : '') + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>Section</label><select id="rpSec"><option value="">All sections</option></select></div>' +
      '<div class="field"><input id="rpQ" placeholder="Search name or roll"></div>' +
      '<button class="btn-primary full" id="rpPrint">\u2B07\uFE0F Preview &amp; PDF for the selected section</button></div>' +
      '<div id="rpList"><div class="hint-text">Choose an exam.</div></div>';

    document.getElementById('rpExam').onchange = function(){ selectExam(this.value); };
    document.getElementById('rpSec').onchange = function(){ S.section = this.value; drawList(); };
    document.getElementById('rpQ').oninput = function(){ S.q = this.value.trim(); drawList(); };
    document.getElementById('rpPrint').onclick = function(){
      if (!S.examId){ EV.toast('Choose an exam first', 'error'); return; }
      if (!S.section){ EV.toast('Choose a section first', 'error'); return; }
      openViewer(filtered(true));
    };
  }

var CT = {}, PR = {}, FM = {};
  function applyReportConfig(c){
    c = c || {};
    ['SCHOOL', 'ADDRESS', 'CONTACT', 'CODES', 'SESSION', 'SHIFT', 'VERSION'].forEach(function(k){ if (c[k]) RC[k] = c[k]; });
    RC.PRINCIPAL_NAME = c.principalName || RC.PRINCIPAL.join(' ');
    RC.PRINCIPAL_ROLE = c.principalRole || 'Principal';
  }

  Promise.all([
    ctx.school.collection('exams').get(),
    ctx.school.collection('students').get(),
    ctx.school.collection('resultsConfig').doc('grades').get(),
    ctx.school.collection('resultsConfig').doc('report').get(),
      ctx.school.collection('resultsConfig').doc('classTeachers').get(),
    ctx.school.collection('resultsConfig').doc('passRules').get(),
    ctx.school.collection('resultsConfig').doc('studentCombo').get(),
    ctx.school.collection('resultsConfig').doc('combos').get()
  ]).then(function(r){

    r[0].forEach(function(d){ var x = d.data(); x.id = d.id; if (!x.archived) exams.push(x); });
    exams.sort(function(a, b){ return (a.name || '').localeCompare(b.name || ''); });
    r[1].forEach(function(d){ students.push(d.data()); });
    var g = r[2].exists ? (r[2].data().scale || []) : [];
    scale = (g.length ? g : RS_DEF_GRADES).slice();
    applyReportConfig(r[3].exists ? r[3].data() : {});
    CT = r[4].exists ? (r[4].data().map || {}) : {};
    PR = r[5].exists ? r[5].data() : {};
    FM = {map: r[6].exists ? (r[6].data().map || {}) : {}, list: {}};
    (r[7].exists ? (r[7].data().list || []) : []).forEach(function(c){ FM.list[c.id] = c; });
    drawShell();
  }).catch(function(e){
    app.innerHTML = '<div class="card"><div class="card-title">Could not load</div><div class="hint-text">' + esc(e.code || e.message) + '</div></div>';
  });
}