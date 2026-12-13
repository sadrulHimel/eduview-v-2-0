function initAssignmentsView(boxId){
  var school = firebase.firestore().collection('schools').doc(SCHOOL_ID);
  var box = document.getElementById(boxId);
  school.get().then(function(sd){
    var f = (sd.data() || {}).features || {};
    if (f.diary === false){
      box.innerHTML = '<div class="card">The Digital Diary module is turned off, so class assignments are hidden.</div>';
      return;
    }
    return school.collection('assignments').get().then(function(snap){
      var by = {};
      snap.forEach(function(d){
        var x = d.data();
        (by[x.teacherName] = by[x.teacherName] || []).push(x.className + ' ' + x.sectionName + ' - ' + x.subjectName);
      });
      var names = Object.keys(by).sort();
      var card = document.createElement('div'); card.className = 'card';
      var h = document.createElement('h3'); h.textContent = 'Who teaches which class'; card.appendChild(h);
      if (!names.length) card.appendChild(document.createTextNode('No assignments yet.'));
      names.forEach(function(n){
        var item = document.createElement('div'); item.className = 'item';
        var t = document.createElement('div'); t.className = 't'; t.textContent = n; item.appendChild(t);
        by[n].sort(function(a,b){ return a.localeCompare(b, undefined, {numeric:true}); }).forEach(function(s){
          var p = document.createElement('div'); p.className = 'd'; p.textContent = s; item.appendChild(p);
        });
        card.appendChild(item);
      });
      box.textContent = ''; box.appendChild(card);
    });
  }).catch(function(e){ box.textContent = 'Error: ' + (e.code || e.message); });
}