/* leave-summary.js - a compact leave balance for the logged-in person and a chosen calendar year */
function initLeaveSummary(boxId, ctx){
  var box = document.getElementById(boxId), esc = EV.esc, leaves = [], types = [];
  if ((ctx.schoolDoc.features || {}).leave === false){ box.innerHTML = ''; return; }
  box.innerHTML = '<div class="ls-card hint-text">Loading your leave summary...</div>';
  Promise.all([
    ctx.school.collection('leaves').where('applicantUid', '==', ctx.user.uid).get(),
    ctx.get('leaveTypes').catch(function(){ return []; })
  ]).then(function(r){
    r[0].forEach(function(d){ var x = d.data(); x.id = d.id; leaves.push(x); });
    types = r[1]; draw(new Date().getFullYear());
  }).catch(function(e){ box.innerHTML = '<div class="ls-card">Could not load your leave summary: ' + esc(e.code || e.message) + '</div>'; });

  function num(n){ return Math.round(n * 100) / 100; }
  function draw(year){
    var yrs = {}; yrs[new Date().getFullYear()] = 1;
    leaves.forEach(function(x){ yrs[LC.yearOf(x.startDate)] = 1; yrs[LC.yearOf(x.endDate || x.startDate)] = 1; });
    var s = LC.summarize(leaves, types, year, {override: ctx.staff.leaveAllowance});
    var tiles = '', pend = [], shortage = false;
    Object.keys(s.perType).forEach(function(id){
      var p = s.perType[id];
      if ((p.kind !== 'days' && p.kind !== 'half') || !p.active) return;
      if (p.pending > 0) pend.push(esc(p.name.replace(' Leave', '')) + ' ' + num(p.pending));
      if (!(p.entitlement > 0 || p.used > 0 || p.deducted > 0)) return;
      var spent = p.used + p.deducted, pct = p.entitlement > 0 ? Math.min(100, Math.round(spent / p.entitlement * 100)) : 0;
      if (p.shortage) shortage = true;
      tiles += '<div class="ls-tile' + (p.shortage ? ' bad' : '') + '"><div class="ls-name">' + esc(p.name) + '</div><div class="ls-big">' + num(p.entitlement > 0 ? p.remaining : spent) + '</div>' +
        '<div class="ls-sub">' + (p.entitlement > 0 ? 'left &middot; used ' + num(spent) + ' of ' + num(p.entitlement) : 'used &middot; no yearly allowance set') + '</div>' +
        '<div class="ls-bar"><i style="width:' + pct + '%;background:' + (p.shortage ? 'var(--error)' : 'var(--navy)') + '"></i></div></div>';
    });
    var e = s.early, lines = '';
    if (e && (e.approved > 0 || e.pending > 0))
      lines += '<div class="ls-line">\u23F0 <b>' + esc(e.name) + ':</b> ' + e.approved + ' approved &middot; ' + e.groups + ' group' + (e.groups === 1 ? '' : 's') + ' &middot; ' + e.toward + ' of ' + e.every + ' toward the next &middot; <b>' + num(e.deducted) + ' day(s)</b> taken off Casual' + (e.pending ? ' &middot; ' + e.pending + ' waiting' : '') + '</div>';
    if (pend.length) lines += '<div class="ls-line">\u23F3 Pending (not counted yet): <b>' + pend.join(', ') + '</b></div>';
    if (shortage) lines += '<div class="ls-line" style="color:var(--error)">\u26A0\uFE0F One balance is below zero and needs review by the school office.</div>';
    box.innerHTML = '<div class="ls-card"><div class="ls-head"><span>\uD83D\uDDD3\uFE0F My leave balance</span>' +
      '<select class="filter-select" id="lsYear" style="width:92px;padding:6px 26px 6px 10px;font-size:12px">' + Object.keys(yrs).sort().reverse().map(function(y){
        return '<option value="' + y + '"' + (+y === year ? ' selected' : '') + '>' + y + '</option>'; }).join('') + '</select></div>' +
      (tiles ? '<div class="ls-grid">' + tiles + '</div>' : '<div class="hint-text">No yearly allowance has been set for ' + year + ' yet.</div>') + lines + '</div>';
    document.getElementById('lsYear').onchange = function(){ draw(+this.value); };
  }
}