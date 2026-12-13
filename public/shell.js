firebase.initializeApp(FIREBASE_CONFIG);
(function(){
  var auth = firebase.auth(), school = firebase.firestore().collection('schools').doc(SCHOOL_ID);
  var NAMES = {coordinator:'Coordinator', vp:'Vice Principal', principal:'Principal'};
  document.getElementById('outBtn').onclick = function(){ auth.signOut(); };
  auth.onAuthStateChanged(function(user){
    if (!user){ location.href = 'login.html'; return; }
    school.collection('staff').doc(user.uid).get().then(function(d){
      var s = d.exists ? d.data() : null;
      if (!s || s.active !== true || s.roles.indexOf(ROLE) < 0){ location.href = 'login.html'; return; }
      document.getElementById('hi').textContent = s.name + ' (' + NAMES[ROLE] + ')';
      if (s.roles.length > 1) document.getElementById('switchLink').style.display = 'inline';
          initRoleTabs(s.roles, ROLE);  
      initApprovals('approvalBox', user, s, ROLE);
      initBottomNav(ROLE, 'home');
      if (LEAVE_ROUTES[ROLE]) initLeaveApply('leaveBox', user, s, ROLE);
            if (ROLE === 'principal') initAssignmentsView('assignBox');
    }).catch(function(){ location.href = 'login.html'; });
  });
})();