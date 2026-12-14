/* results-core.js - shared helpers for the flexible exam structure */

/* key under which one entered mark is stored in a marks document */
function rsItemKey(p, i){ return p.legacy ? p.id + i : p.id + '_' + i; }

/* the boxes a teacher fills for one part */
function rsItems(p){
  var a = [], i;
  if (p.type === 'single') a.push({key: p.id, label: p.label, full: p.full});
  else if (p.type === 'repeat') for (i = 1; i <= p.count; i++) a.push({key: rsItemKey(p, i), label: p.label + ' ' + i, full: p.full});
  return a;
}

/* full marks of the combined part */
function rsPartFull(p){
  if (p.type === 'carry') return 100;
  return (p.type === 'repeat' && p.rule === 'sum') ? p.count * p.full : p.full;
}

function rsPartsTotal(parts){
  return Math.round(parts.reduce(function(a, p){ return a + (parseFloat(p.weight) || 0); }, 0) * 100) / 100;
}

/* structure of exams made before this feature: 6 quizzes (average) + CQ / MCQ / Practical */
function rsLegacyParts(exam, es){
  var ew = exam.examWeight === undefined ? 80 : exam.examWeight;
  var qw = exam.quizWeight === undefined ? 20 : exam.quizWeight;
  var full = (es.cq || 0) + (es.mcq || 0) + (es.practical || 0) || 100, parts = [];
  if (qw > 0) parts.push({id: 'q', label: 'Quiz', type: 'repeat', count: 6, full: 20, rule: 'avg', weight: qw, legacy: true});
  [['cq', 'CQ'], ['mcq', 'MCQ'], ['practical', 'Practical']].forEach(function(c){
    if (es[c[0]] > 0) parts.push({id: c[0], label: c[1], type: 'single', full: es[c[0]], weight: Math.round(es[c[0]] / full * ew * 100) / 100});
  });
  return parts;
}

/* the structure of one subject in one exam: {fourth, parts, derived} */
function rsSchemeOf(exam, es){
  var sc = exam.scheme && exam.scheme[es.key];
  if (sc && sc.parts) return {fourth: !!sc.fourth, parts: sc.parts, derived: false};
  return {fourth: false, parts: rsLegacyParts(exam, es), derived: true};
}

/* ================= Phase 2a engine: absent, attendance, structure-driven calculation ================= */

/* blank (or the text AB) = absent. A typed 0 = zero. */
function rsIsAbsent(v){
  if (v === undefined || v === null) return true;
  var t = String(v).trim();
  return t === '' || /^a(b)?$/i.test(t);
}
/* number used in totals: absent counts as 0 */
function rsMarkNum(v){
  if (rsIsAbsent(v)) return 0;
  var n = parseFloat(v);
  return isNaN(n) ? 0 : n;
}

/* validate what a teacher typed: {ok, value, error}. value is '' (absent) or a number */
function rsParseEntry(text, full){
  var t = String(text === undefined || text === null ? '' : text).trim();
  if (t === '' || /^a(b)?$/i.test(t)) return {ok: true, value: ''};
  var n = Number(t);
  if (isNaN(n)) return {ok: false, error: 'Enter a number, or leave blank for absent'};
  if (n < 0) return {ok: false, error: 'Cannot be negative'};
  if (full && n > full) return {ok: false, error: 'Maximum is ' + full};
  return {ok: true, value: n};
}

/* ---- attendance ---- */
function rsAttWeight(exam){
  if (exam && exam.components){
    var ac = exam.components.filter(function(x){ return x.type === 'attendance' && x.active !== false; })[0];
    var cw = ac ? parseFloat(ac.weight) : 0;
    return isNaN(cw) || cw < 0 ? 0 : cw;
  }
  var w = parseFloat(exam && exam.attWeight);
  return isNaN(w) || w < 0 ? 0 : w;
}
/* what the parts in the structure editor must add up to */
function rsPartsTarget(exam){ return Math.round((100 - rsAttWeight(exam)) * 100) / 100; }

/* parts of one subject. Default (derived) structures are scaled to 100 - attWeight */
function rsPartsForExam(exam, es){
  if (exam && exam.components) return rsPartsFromComponents(exam, es);
  var sc = rsSchemeOf(exam, es), aw = rsAttWeight(exam), parts = sc.parts;
  if (sc.derived && aw > 0){
    var k = (100 - aw) / 100;
    parts = parts.map(function(p){
      var q = {}, x;
      for (x in p) q[x] = p[x];
      q.weight = Math.round((parseFloat(p.weight) || 0) * k * 100) / 100;
      return q;
    });
  }
  return {fourth: sc.fourth, parts: parts, derived: sc.derived};
}

/* raw value of a repeated part. Blank items count as 0 (absent). allAbsent = every item blank */
function rsRepeatRaw(p, scores){
  var items = rsItems(p), vals = [], allAbsent = true;
  items.forEach(function(it){
    var v = scores[it.key];
    if (!rsIsAbsent(v)) allAbsent = false;
    vals.push(rsMarkNum(v));
  });
  var sum = function(a){ return a.reduce(function(s, x){ return s + x; }, 0); };
  if (!vals.length) return {raw: 0, allAbsent: true};
  if (p.rule === 'sum') return {raw: sum(vals), allAbsent: allAbsent};
  if (p.rule === 'best'){
    var b = parseInt(p.best, 10) || vals.length;
    vals.sort(function(a, c){ return c - a; });
    vals = vals.slice(0, b);
  }
  return {raw: sum(vals) / vals.length, allAbsent: allAbsent};
}

/* raw value of a carry part: the same subject's total (out of 100) in exam p.from */
function rsCarryRaw(p, es, ctx){
  var depth = ctx.depth || 0;
  if (!p.from || !ctx.prev || depth > 5) return null;
  var pv = ctx.prev(p.from);
  if (!pv || !pv.exam) return null;
  var pes = (pv.exam.subjects || []).filter(function(s){ return s.key === es.key; })[0];
  if (!pes) return null;
  return rsCalcSubject(pv.exam, pes, pv.scores, {attDefault: pv.attDefault, prev: ctx.prev, depth: depth + 1}).totalRounded;
}

/*
  Main engine: one student, one subject, one exam.
    exam   : the exam doc
    es     : the entry from exam.subjects (needs .key)
    scores : marks.scores of this student and subject ({} if none); may include att
    ctx    : { attDefault: class-teacher attendance % or null,
               prev: function(examId) -> {exam, scores, attDefault} or null  (only for carry parts) }
  Returns {
    parts: [{id, label, type, raw, full, weight, conv, absent, pass, failed}],
    att: {weight, pct, conv},
    total (unrounded), totalRounded,
    failedPart  (a part is below its pass mark: caller gives the failing grade),
    fourth, anyAbsent
  }
*/
function rsCalcSubject(exam, es, scores, ctx){
  scores = scores || {};
  ctx = ctx || {};
  var st = rsPartsForExam(exam, es);
  var out = {parts: [], att: {weight: 0, pct: null, conv: 0}, total: 0, totalRounded: 0,
             failedPart: false, fourth: st.fourth, anyAbsent: false};

  st.parts.forEach(function(p){
    var full = rsPartFull(p), w = parseFloat(p.weight) || 0, raw = 0, absent = false, r, cr;
    if (p.type === 'single'){
      absent = rsIsAbsent(scores[p.id]);
      raw = rsMarkNum(scores[p.id]);
    } else if (p.type === 'repeat'){
      r = rsRepeatRaw(p, scores); raw = r.raw; absent = r.allAbsent;
    } else if (p.type === 'carry'){
      cr = rsCarryRaw(p, es, ctx); raw = cr === null ? 0 : cr;
    }
    /* what the report card prints under the converted marks: for several quizzes/tests counted by average or best-of,
       show the SUM of the counted ones out of (how many) x (full marks each), e.g. 2 quizzes of 20 -> x/40 */
    var sRaw = raw, sFull = full;
    if (p.type === 'repeat' && (p.rule === 'avg' || p.rule === 'best')){
      var nc = p.rule === 'best' ? Math.min(parseInt(p.best, 10) || p.count, p.count) : p.count;
      sRaw = Math.round(raw * nc * 100) / 100; sFull = nc * (parseFloat(p.full) || 0);
    }
    var conv = full ? raw / full * w : 0;
    var pm = parseFloat(p.pass);
    var failed = !isNaN(pm) && pm > 0 && raw < pm;

    if (absent) out.anyAbsent = true;
    if (failed) out.failedPart = true;
    out.parts.push({id: p.id, label: p.label, type: p.type, raw: raw, full: full, shownRaw: sRaw, shownFull: sFull, weight: w,
                    conv: conv, absent: absent, pass: (!isNaN(pm) && pm > 0) ? pm : null, failed: failed});
    out.total += conv;
  });

  var aw = rsAttWeight(exam);
  if (aw > 0){
    var ap = rsMarkNum(scores.att !== undefined && scores.att !== '' ? scores.att : ctx.attDefault);
    out.att = {weight: aw, pct: ap, conv: Math.min(100, ap) / 100 * aw};
    out.total += out.att.conv;
  }
  out.totalRounded = Math.round(out.total);
  return out;
}

/* ================= Components (one list per exam, per-subject overrides) =================
   exam.components = [{id, label, type: single|repeat|carry|attendance, full, count, rule, best, weight, pass, from, active, locked, legacy}]
   exam.compOver   = {subjectKey: {fourth, c: {compId: {active, full, weight, count, pass, rule, best}}}}   */

function rsPartsFromComponents(exam, es){
  var ov = (exam.compOver || {})[es.key] || {}, co = ov.c || {}, parts = [];
  exam.components.forEach(function(c){
    if (c.type === 'attendance') return;
    var o = co[c.id] || {};
    if (c.active === false || o.active === false) return;
    var p = {}, k;
    for (k in c) p[k] = c[k];
    for (k in o) if (k !== 'active') p[k] = o[k];
    parts.push(p);
  });
  return {fourth: !!ov.fourth, parts: parts, derived: false};
}

/* turns the current setup (default or structure builder) into components, keeping all ids so entered marks still match */
function rsConvertToComponents(exam){
  var comps = [], idx = {}, over = {}, aw = parseFloat(exam.attWeight) || 0;
  var clone = function(o){ return JSON.parse(JSON.stringify(o)); };
  var per = (exam.subjects || []).map(function(es){ return {es: es, st: rsPartsForExam(exam, es)}; });
  per.forEach(function(s){
    s.st.parts.forEach(function(p){
      if (idx[p.id]) return;
      var c = clone(p); c.active = true; c.locked = false;
      idx[p.id] = c; comps.push(c);
    });
  });
  per.forEach(function(s){
    var o = {fourth: !!s.st.fourth, c: {}}, seen = {};
    s.st.parts.forEach(function(p){
      seen[p.id] = 1;
      var d = idx[p.id], diff = {};
      ['full', 'weight', 'count', 'pass', 'rule', 'best'].forEach(function(f){
        var a = p[f] === undefined ? '' : p[f], b = d[f] === undefined ? '' : d[f];
        if (String(a) !== String(b)) diff[f] = a;
      });
      if (Object.keys(diff).length) o.c[p.id] = diff;
    });
    comps.forEach(function(c){ if (!seen[c.id]) o.c[c.id] = {active: false}; });
    over[s.es.key] = o;
  });
  if (aw > 0) comps.push({id: 'att', label: 'Attendance', type: 'attendance', weight: aw, active: true, locked: false});
  return {components: comps, compOver: over};
}

/* Back button to the Results page. Sits outside #app so redraws never remove it. */
function rsAddBack(){
  var app = document.getElementById('app');
  if (!app || document.getElementById('rsBack') || window.self !== window.top) return;
  var a = document.createElement('a');
  a.id = 'rsBack'; a.href = 'results-admin.html';
  a.textContent = '\u2039 Results';
  a.style.cssText = 'display:block;padding:12px 16px 0;font-size:13px;font-weight:600;color:var(--navy,#1a237e);text-decoration:none';
  app.parentNode.insertBefore(a, app);
}
(function(){
  var f = (location.pathname.split('/').pop() || '').replace('.html', '');
  if (f === 'results-assign' || f === 'results-settings'){
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', rsAddBack); else rsAddBack();
  }
})();