/* leave-requests.js - leave request cards for VP, Coordinator and Principal (home page + Leave Requests page) */
var LQ_TYPES = {casual:'Casual Leave', medical:'Medical Leave', short:'Short Leave', early:'Early Leave'};
var LQ_ROLES = {teacher:'Teacher', coordinator:'Coordinator', vp:'Vice Principal', principal:'Principal'};
var LQ_CUR = null;

function lqDate(s){ var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function lqIso(d){ return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function lqSecs(x){ var t = x.updatedAt || x.createdAt; return (t && t.seconds) || 0; }
function lqWhen(x){
  if (x.startTime) return x.startDate + ', ' + x.startTime + (x.endTime ? '-' + x.endTime : '');
  if (x.halfSession) return x.startDate + ' (' + x.halfSession + ')';
  return x.startDate + (x.endDate && x.endDate !== x.startDate ? ' to ' + x.endDate : '');
}
/* did this role already approve the request (and it was not rejected or cancelled)? */
function lqPassedMe(x, role){
  var i = (x.route || []).indexOf(role);
  return i > -1 && (x.status === 'pending' || x.status === 'approved') && x.stage > i;
}
/* is the request still waiting for someone BEFORE this role in the chain? (shown greyed out) */
function lqWaitingEarlier(x, role){
  var i = (x.route || []).indexOf(role);
  return x.status === 'pending' && i > -1 && x.stage < i;
}
/* does the leave cover this date? Fridays and Saturdays do not count for multi-day leave */
function lqCoversToday(x, today){
  if (x.startTime || x.halfSession) return x.startDate === today;
  if (x.startDate > today || x.endDate < today) return false;
  var wd = lqDate(today).getDay();
  return wd !== 5 && wd !== 6;
}
function lqFetch(ctx){
  var col = ctx.school.collection('leaves'), st = ['pending', 'approved'];
  function merge(snaps){
    var out = [], seen = {};
    snaps.forEach(function(s){ s.forEach(function(d){ if (!seen[d.id]){ seen[d.id] = 1; var x = d.data(); x.id = d.id; out.push(x); } }); });
    return out;
  }
  if (ctx.isCoord){
    return Promise.all(ctx.myWings.map(function(w){ return col.where('wingId', '==', w.id).where('status', 'in', st).get(); })).then(merge);
  }
  return col.where('status', 'in', st).get().then(function(s){ return merge([s]); });
}

function initLeaveRequests(boxId, ctx, opts){
  opts = opts || {};
  var role = ctx.role, box = document.getElementById(boxId), esc = EV.esc, all = [], names = {};
  LQ_CUR = {ctx: ctx, reload: load, all: function(){ return all; }};
  load();

  function load(){
    box.innerHTML = '<div class="hint-text" style="padding:8px 2px">Loading...</div>';
    Promise.all([lqFetch(ctx), ctx.get('leaveTypes').catch(function(){ return []; })]).then(function(r){
      all = r[0]; r[1].forEach(function(t){ names[t.id] = t.name; });
      if (opts.onData) opts.onData(all);
      render();
    }).catch(function(e){ box.innerHTML = '<div class="card">Error: ' + esc(e.code || e.message) + '</div>'; });
  }
  function typeName(t){ return names[t] || LQ_TYPES[t] || t; }

  /* kind: 'active' = needs your decision, 'waiting' = waiting for someone earlier (greyed), 'done' = you already approved it */
  function card(x, kind){
    var pill = kind === 'active' ? '<span class="pill pill-amber">Needs your decision</span>'
      : kind === 'waiting' ? '<span class="pill pill-grey">Waiting for ' + esc(LQ_ROLES[x.currentRole] || x.currentRole) + ' approval</span>'
      : x.status === 'approved' ? '<span class="pill pill-green">Approved</span>' : '<span class="pill pill-blue">Approved by you</span>';
    var who = esc(x.applicantName) + (x.actingRole !== 'teacher' ? ' (' + esc(LQ_ROLES[x.actingRole] || x.actingRole) + ')' : '');
    var reason = x.reason || ''; if (reason.length > 90) reason = reason.substring(0, 90) + '...';
    var h = '<div class="card' + (kind === 'waiting' ? ' dim' : '') + '" style="margin-bottom:10px"><div class="list-row" style="padding:0;border:none">' +
      '<div class="avatar">' + esc(EV.initials(x.applicantName)) + '</div>' +
      '<div class="row-info" style="overflow:visible"><div class="row-name">' + who + '</div>' +
      '<div class="row-sub">' + esc(typeName(x.type)) + ' &middot; ' + esc(lqWhen(x)) + '</div></div>' + pill + '</div>' +
      '<div style="font-size:12px;color:var(--muted);margin-top:8px">' + esc(reason) + '</div>';
    if (kind === 'waiting') h += '<div class="hint-text" style="margin-top:6px">It will come to you after ' + esc(LQ_ROLES[x.currentRole] || x.currentRole) + ' approves.</div>';
    if (kind === 'active'){
      if (x.applicantUid === ctx.user.uid) h += '<div class="hint-text" style="margin-top:8px">This is your own request. Someone else must decide it.</div>';
      else h += '<div class="lq-actions"><button class="lq-btn lq-ok" onclick="lqDecide(\'' + x.id + '\',\'approved\')">Approve</button>' +
        '<button class="lq-btn lq-no" onclick="lqDecide(\'' + x.id + '\',\'rejected\')">Reject</button></div>';
    }
    return h + '</div>';
  }
  function render(){
    var mine = all.filter(function(x){ return x.status === 'pending' && x.currentRole === role; }).sort(function(a, b){ return lqSecs(a) - lqSecs(b); });
    var waiting = all.filter(function(x){ return lqWaitingEarlier(x, role); }).sort(function(a, b){ return lqSecs(a) - lqSecs(b); });
    var done = all.filter(function(x){ return !(x.status === 'pending' && x.currentRole === role) && lqPassedMe(x, role); }).sort(function(a, b){ return lqSecs(b) - lqSecs(a); });
    var h = '';
    if (opts.mode === 'page'){
      h += '<div class="sec-title">Waiting for your decision (' + mine.length + ')</div>';
      h += mine.length ? mine.map(function(x){ return card(x, 'active'); }).join('') : '<div class="card hint-text">Nothing is waiting for you.</div>';
      if (waiting.length) h += '<div class="sec-title">On its way to you (' + waiting.length + ')</div>' + waiting.map(function(x){ return card(x, 'waiting'); }).join('');
      if (done.length) h += '<div class="sec-title">Recently approved</div>' + done.slice(0, 20).map(function(x){ return card(x, 'done'); }).join('');
    } else {
      var limit = opts.limit || 3, list = [];
      mine.forEach(function(x){ list.push([x, 'active']); });
      waiting.forEach(function(x){ list.push([x, 'waiting']); });
      done.forEach(function(x){ list.push([x, 'done']); });
      h = list.length ? list.slice(0, limit).map(function(p){ return card(p[0], p[1]); }).join('') : '<div class="card hint-text">No leave requests right now.</div>';
    }
    box.innerHTML = h;
  }
}

function lqDecide(id, decision){
  var cur = LQ_CUR, ctx = cur.ctx, role = ctx.role;
  var x = cur.all().filter(function(k){ return k.id === id; })[0];
  if (!x) return;
  if (x.applicantUid === ctx.user.uid) return EV.toast('You cannot decide your own request', 'error');
  EV.prompt(decision === 'approved' ? 'Approve leave' : 'Reject leave',
    decision === 'approved' ? 'Comment (optional)' : 'Reason for rejection', decision === 'rejected',
    decision === 'approved' ? 'Approve' : 'Reject', function(comment){
      var ts = firebase.firestore.FieldValue.serverTimestamp();
      var ref = ctx.school.collection('leaves').doc(x.id), batch = ctx.db.batch();
      batch.set(ref.collection('reviews').doc(role), {
        reviewerUid: ctx.user.uid, reviewerName: ctx.staff.name, role: role,
        decision: decision, comment: comment, stage: x.stage, at: ts
      });
      var u = {updatedAt: ts};
      if (decision === 'rejected'){ u.status = 'rejected'; u.currentRole = ''; }
      else if (x.stage + 1 < x.route.length){ u.stage = x.stage + 1; u.currentRole = x.route[x.stage + 1]; }
      else { u.status = 'approved'; u.currentRole = ''; u.stage = x.stage + 1; }
      batch.update(ref, u);
      batch.commit().then(function(){ EV.toast('Decision saved', 'success'); cur.reload(); })
        .catch(function(e){ EV.toast('Error: ' + e.code, 'error'); cur.reload(); });
    });
}