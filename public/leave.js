/* leave.js - the leave application form (same fields as the school's existing form) and "My leave requests" */
var LEAVE_ROUTES = {teacher:['coordinator','vp','principal'], coordinator:['vp','principal'], vp:['principal']};
var LEAVE_TYPES = {casual:'Casual Leave', medical:'Medical Leave', short:'Short Leave', early:'Early Leave'};
var LEAVE_ROLES = {teacher:'Teacher', coordinator:'Coordinator', vp:'Vice Principal', principal:'Principal'};
var LV_FALLBACK = [{id:'casual', name:'Casual Leave', kind:'days'}, {id:'early', name:'Early Leave', kind:'early'}, {id:'medical', name:'Medical Leave', kind:'days'}];

function lvIso(ms){ var d = new Date(ms); return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2); }
/* the first working day after a date (Friday and Saturday are skipped) */
function lvNextWorking(dateStr){
  var t = LC.parse(dateStr), wd;
  do { t += 86400000; wd = new Date(t).getUTCDay(); } while (wd === 5 || wd === 6);
  return lvIso(t);
}
/* "Total Day" shown in the form: working days, 0.5 for a half day, 1 occurrence for early leave */
function lvTotal(kind, from, to){
  if (!from) return 0;
  if (kind === 'early' || kind === 'short') return 1;
  if (kind === 'half') return LC.workingDays(from, from) ? 0.5 : 0;
  return LC.workingDays(from, to || from);
}
function lvWhen(x){
  if (x.startTime) return x.startDate + ', ' + x.startTime + (x.endTime ? '-' + x.endTime : '');
  if (x.halfSession) return x.startDate + ' (' + x.halfSession + ')';
  return x.startDate + (x.endDate && x.endDate !== x.startDate ? ' to ' + x.endDate : '');
}

function initLeaveApply(boxId, user, staff, actingRole){
  var school = firebase.firestore().collection('schools').doc(SCHOOL_ID);
  var box = document.getElementById(boxId), esc = EV.esc;
  if (!box || !LEAVE_ROUTES[actingRole] || staff.roles.indexOf(actingRole) < 0) return;
  if (typeof LC === 'undefined'){ box.innerHTML = '<div class="card">The file leave-calc.js is missing from this page.</div>'; return; }
  var wingHasCoord = false, allTypes = [], types = [], myLeaves = [], submitting = false;
  function q(id){ return document.getElementById(id); }
  function msg(t, ok){ var m = q('lvMsg'); if (m){ m.textContent = t || ''; m.style.color = ok ? '#2e7d32' : '#c62828'; } }

  school.get().then(function(sd){
    if (((sd.data() || {}).features || {}).leave === false) return;
    var wingP = staff.wingId ? school.collection('wings').doc(staff.wingId).get().then(function(w){
      wingHasCoord = w.exists && (w.data().coordinatorUids || []).length > 0;
    }).catch(function(){}) : Promise.resolve();
    return Promise.all([wingP, school.collection('leaveTypes').get().catch(function(){ return null; })]).then(function(r){
      var list = []; if (r[1]) r[1].forEach(function(d){ var x = d.data(); x.id = d.id; list.push(x); });
      allTypes = list;
      types = (list.length ? list : LV_FALLBACK).filter(function(t){ return t.active !== false; })
        .sort(function(a, b){ return (a.order || 99) - (b.order || 99); });
      build();
    });
  }).catch(function(){});

  function myRoute(){
    var has = function(r){ return staff.roles.indexOf(r) > -1; };
    if (actingRole === 'teacher'){
      var r = [];
      if (!has('coordinator') && wingHasCoord) r.push('coordinator');
      if (!has('vp')) r.push('vp');
      if (!has('principal')) r.push('principal');
      return r;
    }
    return LEAVE_ROUTES[actingRole].filter(function(x){ return !has(x); });
  }
  function typeOf(id){ return types.filter(function(t){ return t.id === id; })[0] || allTypes.filter(function(t){ return t.id === id; })[0]; }
  function kindOf(){ var t = typeOf(q('lvType').value); return t ? t.kind : ''; }
  function nameOf(id){ var t = typeOf(id); return t ? t.name : (LEAVE_TYPES[id] || id); }
  function field(label, inner){ return '<div class="field"><label>' + label + '</label>' + inner + '</div>'; }
  function appDate(){
    var d = new Date(), p = function(n){ return ('0' + n).slice(-2); };
    return p(d.getDate()) + '-' + p(d.getMonth() + 1) + '-' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }

  function build(){
    var routeText = myRoute().map(function(r){ return LEAVE_ROLES[r]; }).join(' \u2192 ') || 'No approver available';
    box.innerHTML =
      '<div class="settings-section"><div class="settings-section-title">\uD83D\uDCDD Apply for Leave' + (actingRole === 'teacher' ? '' : ' (as ' + LEAVE_ROLES[actingRole] + ')') + '</div>' +
      field('Application Date', '<input type="text" id="lvApp" disabled>') +
      field('Leave Type <span style="color:#e53935">*</span>', '<select id="lvType"><option value="">--</option>' +
        types.map(function(t){ return '<option value="' + esc(t.id) + '">' + esc(t.name) + '</option>'; }).join('') + '</select>') +
      '<div id="lvDur"></div>' +
      '<div id="lvNextBox">' + field('Next Joining (after leave)', '<input type="date" id="lvNext">') + '</div>' +
      field('Reason', '<textarea id="lvReason" rows="2"></textarea>') +
      field('Address (during the holidays)', '<textarea id="lvAddr" rows="2"></textarea>') +
      field('Alternative Contact No.', '<div style="display:flex;gap:8px"><input type="text" value="88" disabled style="width:64px;text-align:center"><input type="tel" id="lvAlt" placeholder="Alternative Contact No."></div>') +
      field('Relation With Contact Person', '<input type="text" id="lvRel" placeholder="Relation With Contact Person">') +
      field('Remarks', '<textarea id="lvRem" rows="2" placeholder="Remarks"></textarea>') +
      '<div style="display:flex;align-items:center;gap:10px;margin:6px 0 10px"><b>Total Day</b><span id="lvTotal" style="color:#e53935;font-size:22px;font-weight:700">0</span></div>' +
      '<div id="lvWarn"></div><div id="lvMsg" style="font-weight:600;font-size:13px;margin-bottom:8px"></div>' +
      '<div style="display:flex;gap:10px"><button class="btn-primary" id="lvSubmit" style="background:#43a047;flex:1">\u2714 Submit</button>' +
      '<button class="btn-secondary" id="lvRefresh" style="background:#f9a825;color:#fff;flex:1">\u27F3 Refresh</button></div>' +
      '<div class="hint-text" style="margin-top:10px">Approval: ' + esc(routeText) + '. Friday and Saturday are weekly holidays and are not counted.</div></div>' +
      '<div class="sec-title">My leave requests</div><div id="lvList"><div class="hint-text">Loading...</div></div>';
    q('lvType').onchange = renderDuration;
    q('lvSubmit').onclick = submit;
    q('lvRefresh').onclick = resetForm;
    q('lvNext').oninput = function(){ this.setAttribute('data-manual', '1'); };
    resetForm(); loadList();
  }

  function resetForm(){
    ['lvReason', 'lvAddr', 'lvAlt', 'lvRel', 'lvRem', 'lvNext'].forEach(function(i){ q(i).value = ''; });
    q('lvNext').removeAttribute('data-manual'); q('lvType').value = ''; q('lvApp').value = appDate(); msg('');
    renderDuration();
  }
  function renderDuration(){
    var k = kindOf(), h = '';
    if (!k) h = '<div class="hint-text" style="margin-bottom:10px">Choose a leave type to see the date fields.</div>';
    else if (k === 'days') h = field('Duration: From date <span style="color:#e53935">*</span>', '<input type="date" id="lvFrom">') + field('To date <span style="color:#e53935">*</span>', '<input type="date" id="lvTo">');
    else if (k === 'early') h = field('Date <span style="color:#e53935">*</span>', '<input type="date" id="lvFrom">') + field('Leaving time <span style="color:#e53935">*</span>', '<input type="time" id="lvTime">');
    else if (k === 'half') h = field('Date <span style="color:#e53935">*</span>', '<input type="date" id="lvFrom">') +
      field('Session', '<select id="lvSession"><option value="First half">First half</option><option value="Second half">Second half</option></select>');
    else h = field('Date <span style="color:#e53935">*</span>', '<input type="date" id="lvFrom">') + field('From time', '<input type="time" id="lvTime">') + field('To time', '<input type="time" id="lvTime2">');
    q('lvDur').innerHTML = h;
    q('lvNextBox').style.display = (k === 'days' || k === 'half') ? 'block' : 'none';
    q('lvNext').value = ''; q('lvNext').removeAttribute('data-manual');
    ['lvFrom', 'lvTo', 'lvTime', 'lvTime2', 'lvSession'].forEach(function(id){ var e = q(id); if (e){ e.onchange = recalc; e.oninput = recalc; } });
    recalc();
  }
  function recalc(){
    var k = kindOf(), from = (q('lvFrom') || {}).value || '', to = (q('lvTo') || {}).value || from, id = q('lvType').value, w = [];
    var total = lvTotal(k, from, to); q('lvTotal').textContent = total;
    if ((k === 'days' || k === 'half') && from && !q('lvNext').getAttribute('data-manual')) q('lvNext').value = lvNextWorking(k === 'days' ? to : from);
    var end = k === 'days' ? to : from;
    if (from && end >= from && LC.overlaps(from, end, myLeaves)) w.push('These dates overlap another leave you already have (pending or approved).');
    if (from && id && total > 0){
      var yr = LC.yearOf(from), p = LC.summarize(myLeaves, allTypes, yr, {override: staff.leaveAllowance}).perType[id];
      if (p && (p.kind === 'days' || p.kind === 'half') && p.entitlement > 0 && p.remaining - total < 0)
        w.push('Only ' + p.remaining + ' day(s) are left in ' + esc(p.name) + ' for ' + yr + '. You can still apply, and the approvers will see this.');
    }
    q('lvWarn').innerHTML = w.map(function(t){ return '<div class="hint-text" style="color:#e65100;margin-bottom:6px">\u26A0\uFE0F ' + t + '</div>'; }).join('');
  }

  function submit(){
    if (submitting) return;
    var id = q('lvType').value, k = kindOf(); msg('');
    if (!id) return msg('Choose a leave type.');
    var from = (q('lvFrom') || {}).value || '', to = (q('lvTo') || {}).value || '', tm = (q('lvTime') || {}).value || '', tm2 = (q('lvTime2') || {}).value || '';
    var session = (q('lvSession') || {}).value || '', end = from, st = '', et = '', hs = '';
    if (!from) return msg('Choose the date.');
    if (k === 'days'){
      if (!to) return msg('Choose the end date.');
      if (to < from) return msg('The end date cannot be before the start date.');
      end = to;
      if (!lvTotal(k, from, to)) return msg('These dates are only Friday and Saturday (weekly holidays). Choose working days.');
    } else {
      if (!LC.workingDays(from, from)) return msg('That date is a weekly holiday (Friday or Saturday).');
      if (k === 'early'){ if (!tm) return msg('Choose the leaving time.'); st = tm; }
      else if (k === 'half') hs = session;
      else { if (!tm || !tm2) return msg('Choose both times.'); if (tm2 <= tm) return msg('The end time must be after the start time.'); st = tm; et = tm2; }
    }
    var alt = q('lvAlt').value.trim();
    if (alt && !/^[0-9]{6,15}$/.test(alt)) return msg('The contact number must be digits only.');
    if (LC.overlaps(from, end, myLeaves)) return msg('These dates overlap another leave you already have (pending or approved).');
    var route = myRoute();
    if (!route.length) return msg('No approver is available for your roles. Please contact the Super Admin.');
    submitting = true; q('lvSubmit').disabled = true;
    var ts = firebase.firestore.FieldValue.serverTimestamp();
    school.collection('leaves').add({
      applicantUid: user.uid, applicantName: staff.name, actingRole: actingRole, wingId: staff.wingId || '',
      route: route, stage: 0, currentRole: route[0], status: 'pending',
      type: id, reason: q('lvReason').value.trim(), startDate: from, endDate: end, startTime: st, endTime: et, halfSession: hs,
      nextJoining: (k === 'days' || k === 'half') ? q('lvNext').value : '', address: q('lvAddr').value.trim(),
      altContact: alt ? '88' + alt : '', altRelation: q('lvRel').value.trim(), remarks: q('lvRem').value.trim(),
      createdAt: ts, updatedAt: ts
    }).then(function(){ resetForm(); msg('Leave application submitted.', true); loadList(); })
      .catch(function(e){ msg('Error: ' + e.code); })
      .then(function(){ submitting = false; q('lvSubmit').disabled = false; });
  }

  function statusText(x){ return x.status === 'pending' ? 'Waiting for ' + LEAVE_ROLES[x.currentRole] : x.status.charAt(0).toUpperCase() + x.status.slice(1); }
  function pillOf(x){ return x.status === 'approved' ? 'pill-green' : x.status === 'rejected' ? 'pill-red' : x.status === 'cancelled' ? 'pill-grey' : 'pill-amber'; }
  function loadList(){
    school.collection('leaves').where('applicantUid', '==', user.uid).get().then(function(snap){
      var L = []; snap.forEach(function(d){ var x = d.data(); x.id = d.id; L.push(x); });
      L.sort(function(a, b){ return ((b.createdAt && b.createdAt.seconds) || 0) - ((a.createdAt && a.createdAt.seconds) || 0); });
      myLeaves = L; recalc();
      var list = q('lvList');
      if (!L.length){ list.innerHTML = '<div class="card hint-text">No leave requests yet.</div>'; return; }
      list.innerHTML = '';
      L.forEach(function(x){
        var t = typeOf(x.type), days = lvTotal(t ? t.kind : 'days', x.startDate, x.endDate);
        var d = document.createElement('div'); d.className = 'card'; d.style.marginBottom = '10px';
        d.innerHTML = '<div class="list-row" style="padding:0;border:none"><div class="row-info" style="overflow:visible"><div class="row-name">' + esc(nameOf(x.type)) +
          (x.actingRole !== 'teacher' ? ' (as ' + esc(LEAVE_ROLES[x.actingRole]) + ')' : '') + '</div><div class="row-sub">' + esc(lvWhen(x)) + ' &middot; ' + ((t && (t.kind === 'early' || t.kind === 'short')) ? '1 time' : days + ' day' + (days === 1 ? '' : 's')) + '</div></div>' +
          '<span class="pill ' + pillOf(x) + '">' + esc(statusText(x)) + '</span></div>' +
          (x.reason ? '<div style="font-size:12px;color:var(--muted);margin-top:8px">' + esc(x.reason) + '</div>' : '') +
          '<div class="lv-det hint-text" style="margin-top:6px"></div><div class="lq-actions"></div>';
        var acts = d.querySelector('.lq-actions'), det = d.querySelector('.lv-det');
        var b1 = document.createElement('button'); b1.className = 'lq-btn'; b1.style.background = '#eceff1'; b1.style.color = '#546e7a'; b1.textContent = 'Details';
        b1.onclick = function(){ showReviews(x.id, det); }; acts.appendChild(b1);
        if (x.status === 'pending'){
          var b2 = document.createElement('button'); b2.className = 'lq-btn lq-no'; b2.textContent = 'Cancel request';
          b2.onclick = function(){
            EV.confirm('Cancel this leave request?', 'It will no longer be sent for approval.', 'Cancel request', function(){
              school.collection('leaves').doc(x.id).update({status: 'cancelled', currentRole: '', updatedAt: firebase.firestore.FieldValue.serverTimestamp()})
                .then(loadList).catch(function(e){ msg('Error: ' + e.code); });
            });
          };
          acts.appendChild(b2);
        }
        list.appendChild(d);
      });
    }).catch(function(e){ q('lvList').textContent = 'Error: ' + e.code; });
  }
  function showReviews(id, el){
    el.textContent = 'Loading...';
    school.collection('leaves').doc(id).collection('reviews').get().then(function(snap){
      var R = []; snap.forEach(function(d){ R.push(d.data()); });
      R.sort(function(a, b){ return a.stage - b.stage; });
      el.textContent = '';
      if (!R.length){ el.textContent = 'No decisions yet.'; return; }
      R.forEach(function(v){
        var p = document.createElement('div');
        p.textContent = LEAVE_ROLES[v.role] + ': ' + v.decision + ' by ' + v.reviewerName + (v.at ? ' (' + v.at.toDate().toLocaleString() + ')' : '') + (v.comment ? ' - ' + v.comment : '');
        el.appendChild(p);
      });
    }).catch(function(e){ el.textContent = 'Error: ' + e.code; });
  }
}