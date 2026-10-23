var LEAVE_ROUTES = {teacher:['coordinator','vp','principal'], coordinator:['vp','principal'], vp:['principal']};
var LEAVE_TYPES = {casual:'Casual Leave', medical:'Medical Leave', short:'Short Leave', early:'Early Leave'};
var LEAVE_ROLES = {teacher:'Teacher', coordinator:'Coordinator', vp:'Vice Principal', principal:'Principal'};

function initLeaveApply(boxId, user, staff, actingRole){
  var school = firebase.firestore().collection('schools').doc(SCHOOL_ID);
  var box = document.getElementById(boxId);
  if (!box || !LEAVE_ROUTES[actingRole] || staff.roles.indexOf(actingRole) < 0) return;
  function q(id){ return document.getElementById(id); }
  function msg(t, ok){ var m=q('lvMsg'); m.textContent=t||''; m.style.color = ok ? '#2e7d32' : '#c62828'; }

  school.get().then(function(sd){
    var f = (sd.data() || {}).features || {};
    if (f.leave === false) return;
    build();
  }).catch(function(){});

  function build(){
    var routeText = LEAVE_ROUTES[actingRole].map(function(r){ return LEAVE_ROLES[r]; }).join(' \u2192 ');
    box.innerHTML =
      '<div class="card"><h3>Apply for Leave' + (actingRole==='teacher' ? '' : ' (as ' + LEAVE_ROLES[actingRole] + ')') + '</h3>' +
      '<label>Leave type</label><select id="lvType"><option value="">Select</option>' +
      Object.keys(LEAVE_TYPES).map(function(k){ return '<option value="'+k+'">'+LEAVE_TYPES[k]+'</option>'; }).join('') + '</select>' +
      '<div id="lvDays"><label>From date</label><input type="date" id="lvStart"><label>To date</label><input type="date" id="lvEnd"></div>' +
      '<div id="lvOne" style="display:none"><label>Date</label><input type="date" id="lvDate"></div>' +
      '<div id="lvT1" style="display:none"><label id="lvT1L">From time</label><input type="time" id="lvFrom"></div>' +
      '<div id="lvT2" style="display:none"><label>To time</label><input type="time" id="lvTo"></div>' +
      '<label>Reason</label><textarea id="lvReason" placeholder="Reason for leave"></textarea>' +
      '<p style="font-size:13px;color:#777">Approval: ' + routeText + '</p>' +
      '<button id="lvSubmit">Submit</button><p id="lvMsg" style="font-weight:600"></p></div>' +
      '<div class="card"><h3>My leave requests</h3><div id="lvList">Loading...</div></div>';
    q('lvType').onchange = typeChanged;
    q('lvSubmit').onclick = submit;
    loadList();
  }

  function typeChanged(){
    var t = q('lvType').value, full = (t==='casual' || t==='medical'), timed = (t==='short' || t==='early');
    q('lvDays').style.display = full || !t ? 'block' : 'none';
    q('lvOne').style.display = timed ? 'block' : 'none';
    q('lvT1').style.display = timed ? 'block' : 'none';
    q('lvT2').style.display = t==='short' ? 'block' : 'none';
    q('lvT1L').textContent = t==='early' ? 'Leaving time' : 'From time';
  }

  function submit(){
    var t = q('lvType').value, reason = q('lvReason').value.trim(), sd='', ed='', st='', et='';
    if (!t) return msg('Choose a leave type.');
    if (t==='casual' || t==='medical'){
      sd = q('lvStart').value; ed = q('lvEnd').value;
      if (!sd || !ed) return msg('Choose both dates.');
      if (ed < sd) return msg('The end date cannot be before the start date.');
    } else {
      sd = ed = q('lvDate').value; st = q('lvFrom').value;
      if (!sd) return msg('Choose the date.');
      if (!st) return msg('Choose the time.');
      if (t==='short'){
        et = q('lvTo').value;
        if (!et) return msg('Choose the end time.');
        if (et <= st) return msg('The end time must be after the start time.');
      }
    }
    if (!reason) return msg('Please write a reason.');
    var route = LEAVE_ROUTES[actingRole].slice(), ts = firebase.firestore.FieldValue.serverTimestamp();
    q('lvSubmit').disabled = true;
    school.collection('leaves').add({
      applicantUid: user.uid, applicantName: staff.name, actingRole: actingRole,
      route: route, stage: 0, currentRole: route[0], status: 'pending',
      type: t, reason: reason, startDate: sd, endDate: ed, startTime: st, endTime: et,
      createdAt: ts, updatedAt: ts
    }).then(function(){
      msg('Leave request submitted.', true);
      q('lvReason').value = ''; q('lvType').value = ''; typeChanged();
      ['lvStart','lvEnd','lvDate','lvFrom','lvTo'].forEach(function(i){ q(i).value=''; });
      loadList();
    }).catch(function(e){ msg('Error: ' + e.code); })
      .then(function(){ q('lvSubmit').disabled = false; });
  }

  function statusText(x){
    if (x.status==='pending') return 'Waiting for ' + LEAVE_ROLES[x.currentRole];
    return x.status.charAt(0).toUpperCase() + x.status.slice(1);
  }
  function when(x){
    if (x.type==='casual' || x.type==='medical') return x.startDate + (x.endDate!==x.startDate ? ' to ' + x.endDate : '');
    return x.startDate + ', ' + x.startTime + (x.endTime ? '-' + x.endTime : '');
  }

  function loadList(){
    school.collection('leaves').where('applicantUid','==',user.uid).get().then(function(snap){
      var L=[]; snap.forEach(function(d){ var x=d.data(); x.id=d.id; L.push(x); });
      L.sort(function(a,b){ return ((b.createdAt&&b.createdAt.seconds)||0) - ((a.createdAt&&a.createdAt.seconds)||0); });
      var list = q('lvList'); list.textContent='';
      if (!L.length){ list.textContent='No leave requests yet.'; return; }
      L.forEach(function(x){
        var d = document.createElement('div'); d.className='item';
        var t = document.createElement('div'); t.className='t';
        t.textContent = LEAVE_TYPES[x.type] + (x.actingRole!=='teacher' ? ' (as ' + LEAVE_ROLES[x.actingRole] + ')' : '') + ' | ' + when(x);
        d.appendChild(t);
        var s = document.createElement('div'); s.textContent = 'Status: ' + statusText(x); s.style.fontWeight='600'; d.appendChild(s);
        var r = document.createElement('div'); r.className='d'; r.textContent = x.reason; d.appendChild(r);
        var det = document.createElement('div'); det.style.fontSize='13px'; d.appendChild(det);
        var b1 = document.createElement('button'); b1.className='sm gray'; b1.textContent='Details';
        b1.onclick = function(){ showReviews(x.id, det); }; d.appendChild(b1);
        if (x.status==='pending'){
          var b2 = document.createElement('button'); b2.className='sm red'; b2.textContent='Cancel request';
          b2.onclick = function(){
            if (!confirm('Cancel this leave request?')) return;
            school.collection('leaves').doc(x.id).update({
              status:'cancelled', currentRole:'', updatedAt: firebase.firestore.FieldValue.serverTimestamp()
            }).then(loadList).catch(function(e){ msg('Error: ' + e.code); });
          };
          d.appendChild(b2);
        }
        list.appendChild(d);
      });
    }).catch(function(e){ q('lvList').textContent = 'Error: ' + e.code; });
  }

  function showReviews(id, el){
    el.textContent = 'Loading...';
    school.collection('leaves').doc(id).collection('reviews').get().then(function(snap){
      var R=[]; snap.forEach(function(d){ R.push(d.data()); });
      R.sort(function(a,b){ return a.stage - b.stage; });
      el.textContent = '';
      if (!R.length){ el.textContent = 'No decisions yet.'; return; }
      R.forEach(function(v){
        var p = document.createElement('div');
        p.textContent = LEAVE_ROLES[v.role] + ': ' + v.decision + ' by ' + v.reviewerName +
          (v.at ? ' (' + v.at.toDate().toLocaleString() + ')' : '') + (v.comment ? ' - ' + v.comment : '');
        el.appendChild(p);
      });
    }).catch(function(e){ el.textContent = 'Error: ' + e.code; });
  }
}