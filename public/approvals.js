var AP_ROLES = {teacher:'Teacher', coordinator:'Coordinator', vp:'Vice Principal', principal:'Principal'};
var AP_TYPES = {casual:'Casual Leave', medical:'Medical Leave', short:'Short Leave', early:'Early Leave'};

function initApprovals(boxId, user, staff, role){
  var db = firebase.firestore();
  var school = db.collection('schools').doc(SCHOOL_ID);
  var box = document.getElementById(boxId);
  function q(id){ return document.getElementById(id); }
  function msg(t, ok){ var m=q('apMsg'); if(!m) return; m.textContent=t||''; m.style.color = ok ? '#2e7d32' : '#c62828'; }
  function secs(x){ return (x.createdAt && x.createdAt.seconds) || 0; }

  school.get().then(function(sd){
    var f = (sd.data() || {}).features || {};
    if (f.leave === false){
      box.innerHTML = '<div class="card">Leave Management is turned off for this school. Existing records are kept.</div>';
      return;
    }
    box.innerHTML = '<p id="apMsg" style="font-weight:600"></p>' +
      '<div class="card"><h3>Waiting for your decision</h3><div id="apQueue">Loading...</div></div>' +
      '<div class="card"><h3>History</h3><div id="apHist"></div></div>';
    load();
  }).catch(function(){});

  function when(x){
    if (x.type==='casual' || x.type==='medical') return x.startDate + (x.endDate!==x.startDate ? ' to ' + x.endDate : '');
    return x.startDate + ', ' + x.startTime + (x.endTime ? '-' + x.endTime : '');
  }
  function progress(x){
    return x.route.map(function(r, i){
      var s = AP_ROLES[r];
      if (x.status==='approved' || i < x.stage) s += ' \u2713';
      else if (i===x.stage && x.status==='pending') s += ' (waiting)';
      else if (i===x.stage && x.status==='rejected') s += ' \u2717';
      return s;
    }).join(' \u2192 ');
  }
  function fetchLeaves(){
    if (role === 'coordinator'){
      return school.collection('wings').where('coordinatorUids','array-contains',user.uid).get().then(function(ws){
        var qs = [];
        ws.forEach(function(w){ qs.push(school.collection('leaves').where('wingId','==',w.id).get()); });
        return Promise.all(qs);
      }).then(function(snaps){
        var L = [];
        snaps.forEach(function(s){ s.forEach(function(d){ var x=d.data(); x.id=d.id; L.push(x); }); });
        return L;
      });
    }
    return Promise.all([
      school.collection('leaves').where('currentRole','==',role).get(),
      school.collection('leaves').orderBy('createdAt','desc').limit(200).get()
    ]).then(function(r){
      var seen = {}, L = [];
      r.forEach(function(snap){ snap.forEach(function(d){
        if (seen[d.id]) return; seen[d.id] = 1;
        var x = d.data(); x.id = d.id; L.push(x);
      }); });
      return L;
    });
  }
  
  function load(){
    fetchLeaves().then(function(L){
      var isMine = function(x){ return x.status==='pending' && x.currentRole===role; };
      var mine = L.filter(isMine).sort(function(a,b){ return secs(a)-secs(b); });
      var rest = L.filter(function(x){ return !isMine(x); }).sort(function(a,b){ return secs(b)-secs(a); });
      fill(q('apQueue'), mine, true, 'Nothing is waiting for you.');
      fill(q('apHist'), rest, false, 'No history yet.');
    }).catch(function(e){ msg('Error: ' + e.code); });
  }

  function fill(el, arr, actions, emptyText){
    el.textContent = '';
    if (!arr.length){ el.textContent = emptyText; return; }
    arr.forEach(function(x){
      var d = document.createElement('div'); d.className = 'item';
      var t = document.createElement('div'); t.className = 't';
      t.textContent = x.applicantName + ' (' + AP_ROLES[x.actingRole] + ') | ' + AP_TYPES[x.type] + ' | ' + when(x);
      d.appendChild(t);
      var r = document.createElement('div'); r.className = 'd'; r.textContent = x.reason; d.appendChild(r);
      var p = document.createElement('div'); p.style.fontSize='13px'; p.style.color='#555';
      p.textContent = progress(x) + (x.status==='pending' ? '' : '  [' + x.status + ']'); d.appendChild(p);
      var det = document.createElement('div'); det.style.fontSize='13px'; d.appendChild(det);
      if (actions){
        if (x.applicantUid === user.uid){
          var n = document.createElement('div'); n.style.color='#c62828'; n.style.fontSize='13px';
          n.textContent = 'This is your own request. Someone else must decide it.'; d.appendChild(n);
        } else {
          var a = document.createElement('button'); a.className='sm green'; a.textContent='Approve';
          a.onclick = function(){ decide(x, 'approved'); }; d.appendChild(a);
          var b = document.createElement('button'); b.className='sm red'; b.textContent='Reject';
          b.onclick = function(){ decide(x, 'rejected'); }; d.appendChild(b);
        }
      }
      var c = document.createElement('button'); c.className='sm gray'; c.textContent='Details';
      c.onclick = function(){ reviews(x.id, det); }; d.appendChild(c);
      el.appendChild(d);
    });
  }

  function decide(x, decision){
    var comment = prompt(decision==='approved' ? 'Comment (optional):' : 'Reason for rejection (required):');
    if (comment === null) return;
    comment = comment.trim();
    if (decision==='rejected' && !comment) return msg('A reason is required to reject.');
    var ts = firebase.firestore.FieldValue.serverTimestamp();
    var ref = school.collection('leaves').doc(x.id), batch = db.batch();
    batch.set(ref.collection('reviews').doc(role), {
      reviewerUid: user.uid, reviewerName: staff.name, role: role,
      decision: decision, comment: comment, stage: x.stage, at: ts
    });
    var u = {updatedAt: ts};
    if (decision==='rejected'){ u.status = 'rejected'; u.currentRole = ''; }
    else if (x.stage + 1 < x.route.length){ u.stage = x.stage + 1; u.currentRole = x.route[x.stage + 1]; }
    else { u.status = 'approved'; u.currentRole = ''; u.stage = x.stage + 1; }
    batch.update(ref, u);
    batch.commit().then(function(){ msg('Decision saved.', true); load(); })
      .catch(function(e){ msg('Error: ' + e.code); load(); });
  }

  function reviews(id, el){
    el.textContent = 'Loading...';
    school.collection('leaves').doc(id).collection('reviews').get().then(function(snap){
      var R=[]; snap.forEach(function(d){ R.push(d.data()); });
      R.sort(function(a,b){ return a.stage - b.stage; });
      el.textContent = '';
      if (!R.length){ el.textContent = 'No decisions yet.'; return; }
      R.forEach(function(v){
        var p = document.createElement('div');
        p.textContent = AP_ROLES[v.role] + ': ' + v.decision + ' by ' + v.reviewerName +
          (v.at ? ' (' + v.at.toDate().toLocaleString() + ')' : '') + (v.comment ? ' - ' + v.comment : '');
        el.appendChild(p);
      });
    }).catch(function(e){ el.textContent = 'Error: ' + e.code; });
  }
}