/* leave-calc.js - the ONE place where leave days and leave balances are calculated.
   It has no database code. Every page uses it, so every page shows the same numbers. */
var LC = (function(){
  var DEFAULT_TYPES = {
    casual: {name:'Casual Leave', kind:'days'},
    medical: {name:'Medical Leave', kind:'days'},
    early: {name:'Early Leave', kind:'early', drawsFrom:'casual', convertEvery:3},
    short: {name:'Short Leave', kind:'short'}
  };
  var DAY = 86400000;

  /* A date like "2026-10-29" becomes a number with no time zone, so no date can shift by one day. */
  function parse(s){ var p = String(s).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function yearOf(s){ return +String(s).slice(0, 4); }

  /* Inclusive count of working days. Friday and Saturday are not counted.
     If "year" is given, only the days that fall in that calendar year are counted. */
  function workingDays(start, end, year){
    var a = parse(start), b = parse(end), n = 0;
    if (isNaN(a) || isNaN(b) || b < a) return 0;
    for (var t = a; t <= b; t += DAY){
      var d = new Date(t), wd = d.getUTCDay();
      if (wd === 5 || wd === 6) continue;
      if (year && d.getUTCFullYear() !== year) continue;
      n++;
    }
    return n;
  }

  function typeMap(list){
    var m = {};
    Object.keys(DEFAULT_TYPES).forEach(function(k){ m[k] = Object.assign({id: k}, DEFAULT_TYPES[k]); });
    (list || []).forEach(function(t){ m[t.id] = Object.assign({}, m[t.id] || {}, t, {id: t.id}); });
    return m;
  }

  /* How much of the year does one leave record use? Day-type leave uses working days.
     Early and short leave each count as one occurrence, in the year they start. */
  function amount(x, kind, year){
    if (kind === 'days') return workingDays(x.startDate, x.endDate || x.startDate, year);
    if (kind === 'half') return workingDays(x.startDate, x.startDate, year) ? 0.5 : 0;   /* half a working day */
    return yearOf(x.startDate) === year ? 1 : 0;
  }

  /* The balance is always worked out again from the saved records. No balance number is stored,
     so it can never drift. Only approved records are used. Pending ones are shown separately. */
  function summarize(leaves, typeList, year, opts){
    opts = opts || {};
    var types = typeMap(typeList), per = {}, early = null;
    Object.keys(types).forEach(function(id){
      var t = types[id];
      var ent = (opts.override && typeof opts.override[id] === 'number') ? opts.override[id] : (+t.entitlement || 0);
      per[id] = {id:id, name:t.name, kind:t.kind, active:t.active !== false, entitlement:ent, used:0, pending:0, adjust:0, deducted:0, remaining:0, shortage:false};
    });
    (leaves || []).forEach(function(x){
      var t = types[x.type]; if (!t) return;
      var a = amount(x, t.kind, year); if (!a) return;
      if (x.status === 'approved') per[x.type].used += a;
      else if (x.status === 'pending') per[x.type].pending += a;
    });
    (opts.adjustments || []).forEach(function(j){ if (j.year === year && per[j.typeId]) per[j.typeId].adjust += (+j.days || 0); });
    Object.keys(types).forEach(function(id){
      var t = types[id]; if (t.kind !== 'early') return;
      var every = +t.convertEvery || 3, n = per[id].used, groups = Math.floor(n / every);
      early = {typeId:id, name:t.name, approved:n, every:every, groups:groups, toward:n % every,
               drawsFrom:t.drawsFrom || 'casual', deducted:groups, pending:per[id].pending};
      if (per[early.drawsFrom]) per[early.drawsFrom].deducted += groups;
    });
    Object.keys(per).forEach(function(id){
      var p = per[id];
      if (p.kind === 'days' || p.kind === 'half'){
        p.remaining = p.entitlement + p.adjust - p.used - p.deducted;
        p.shortage = p.entitlement > 0 && p.remaining < 0;   /* flagged for review, never hidden or reset */
      }
    });
    return {year: year, perType: per, early: early};
  }

  /* Do the new dates touch a leave that is pending or approved? */
  function overlaps(start, end, leaves){
    var a = parse(start), b = parse(end || start);
    return (leaves || []).some(function(x){
      if (x.status !== 'pending' && x.status !== 'approved') return false;
      return a <= parse(x.endDate || x.startDate) && b >= parse(x.startDate);
    });
  }

  return {parse: parse, yearOf: yearOf, workingDays: workingDays, typeMap: typeMap, summarize: summarize, overlaps: overlaps};
})();