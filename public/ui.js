/* ui.js - shared EduView v2 shell: top bar, bottom nav, toast, modals, helpers */
(function(){
  function bar(msg){
    var n = document.querySelectorAll('.evbar').length;
    var d = document.createElement('div'); d.className = 'evbar';
    d.style.cssText = 'position:fixed;left:0;right:0;top:' + (n * 46) + 'px;z-index:99999;background:#b71c1c;color:#fff;padding:10px 14px;font:13px/1.4 sans-serif';
    d.textContent = msg; document.documentElement.appendChild(d);
  }
  window.addEventListener('error', function(e){ bar('Page error: ' + e.message + ' (' + String(e.filename || '').split('/').pop() + ':' + e.lineno + ')'); });
  window.addEventListener('unhandledrejection', function(e){ bar('Page error: ' + ((e.reason && e.reason.message) || e.reason)); });
  var s = document.createElement('script'); s.src = 'brand.js';
  s.onload = function(){ var l = document.getElementById('pageLoader'); if (l && window.evTint) window.evTint(l); };
  document.head.appendChild(s);
})();

var EV = (function(){
  var PAGES = {superadmin:'admin.html', principal:'principal.html', vp:'vp.html', coordinator:'coordinator.html', teacher:'teacher.html'};
  var LABELS = {superadmin:'Super Admin', principal:'Principal', vp:'Vice Principal', coordinator:'Coordinator', teacher:'Teacher'};
  var ORDER = ['superadmin','vp','principal','coordinator','teacher'];
  var NAV = {
    superadmin: ['home','academics','administration','log','settings'],
    vp: ['home','teachers','classes','subjects','report'],
    principal: ['home','teachers','classes','subjects','report'],
    coordinator: ['home','teachers','classes','subjects','report'],
    teacher: ['home']
  };
  var NAVDEF = {
    home: ['\uD83C\uDFE0','Home'], teachers: ['\uD83D\uDC65','Teachers'], classes: ['\uD83C\uDFEB','Classes'],
    subjects: ['\uD83D\uDCDA','Subjects'], diary: ['\uD83D\uDCD3','Diary'], report: ['\uD83D\uDCCA','Report'],
    academics: ['\uD83C\uDF93','Academics'], administration: ['\uD83D\uDEE1\uFE0F','Administration'],
    log: ['\uD83D\uDCCB','Log'], settings: ['\u2699\uFE0F','Settings']
  };
  var ctx = null;

  function $(id){ return document.getElementById(id); }
  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  }
  function initials(n){ return (n || ' ').split(' ').map(function(w){ return w[0] || ''; }).join('').substring(0,2).toUpperCase(); }
  function toast(msg, type){
    var t = $('toast'); t.textContent = msg; t.className = type || ''; t.classList.add('show');
    setTimeout(function(){ t.classList.remove('show'); }, 3000);
  }
  function openModal(id){ $(id).classList.add('open'); }
  function closeModal(id){ $(id).classList.remove('open'); }
  function confirmBox(title, text, okLabel, fn){
    $('evConfirmTitle').textContent = title;
    $('evConfirmText').textContent = text;
    $('evConfirmOk').textContent = okLabel || 'Confirm';
    $('evConfirmOk').onclick = function(){ closeModal('evConfirm'); fn(); };
    openModal('evConfirm');
  }
  function promptBox(title, label, required, okLabel, fn){
    $('evPromptTitle').textContent = title; $('evPromptLabel').textContent = label; $('evPromptText').value = '';
    $('evPromptOk').textContent = okLabel || 'Confirm';
    $('evPromptOk').onclick = function(){
      var v = $('evPromptText').value.trim();
      if (required && !v){ toast('Please write a reason', 'error'); return; }
      closeModal('evPrompt'); fn(v);
    };
    openModal('evPrompt');
  }
  function runBatches(fns){
    var i = 0;
    function next(){
      if (i >= fns.length) return Promise.resolve();
      var b = ctx.db.batch();
      fns.slice(i, i + 400).forEach(function(f){ f(b); });
      i += 400;
      return b.commit().then(next);
    }
    return next();
  }
  function createUser(email, pass){
    var sec = firebase.apps.filter(function(a){ return a.name === 'sec'; })[0] || firebase.initializeApp(FIREBASE_CONFIG, 'sec');
    return sec.auth().createUserWithEmailAndPassword(email, pass).then(function(c){
      var uid = c.user.uid;
      return sec.auth().signOut().then(function(){ return uid; });
    });
  }
  function applyBrand(color){
    if (!color || color.charAt(0) !== '#') return;
    document.documentElement.style.setProperty('--navy', color);
    document.documentElement.style.setProperty('--navy-mid', color);
  }
    function acadTabs(role, page){
    if (role !== 'superadmin' || !/^(teachers|classes|subjects)$/.test(page)) return;
    var tabs = [['teachers','\uD83D\uDC65','Teachers'],['classes','\uD83C\uDFEB','Classes'],['subjects','\uD83D\uDCDA','Subjects']];
    var h = '<div style="max-width:480px;margin:0 auto;padding:12px 16px 0"><div class="seg" style="position:static;margin-bottom:0">' +
      tabs.map(function(t){ return '<button class="' + (t[0] === page ? 'on' : '') + '" onclick="location.href=\'' + t[0] + '.html\'"><span>' + t[1] + '</span> ' + t[2] + '</button>'; }).join('') + '</div></div>';
    document.querySelector('.topbar').insertAdjacentHTML('afterend', h);
  }
  function adminTabs(role){
    if (role !== 'superadmin') return;
    var f = location.pathname.split('/').pop().replace('.html', '');
    if (f !== 'administration' && f !== 'wings' && f !== 'leave-policy') return;
    var tabs = [['administration','\uD83D\uDD11','Admins'],['wings','\uD83C\uDFE2','Wings'],['leave-policy','\uD83C\uDFD6\uFE0F','Leave']];
    var h = '<div style="max-width:480px;margin:0 auto;padding:12px 16px 0"><div class="seg" style="position:static;margin-bottom:0">' +
      tabs.map(function(t){ return '<button class="' + (t[0] === f ? 'on' : '') + '" onclick="location.href=\'' + t[0] + '.html\'"><span>' + t[1] + '</span> ' + t[2] + '</button>'; }).join('') + '</div></div>';
    document.querySelector('.topbar').insertAdjacentHTML('afterend', h);
    setNav('administration');
  }
  function setNav(k){
    Array.prototype.forEach.call(document.querySelectorAll('#bottomNav .bnav-item'), function(b){ b.classList.toggle('active', b.getAttribute('data-k') === k); });
  }

  function skeleton(){
    document.body.insertAdjacentHTML('afterbegin',
      '<div id="pageLoader"><div class="loader-logo"><img src="Images/Edu_view_favicon-192.webp" alt=""></div>' +
      '<div class="loader-title">EduView</div><div class="loader-sub">Smart Diary System</div>' +
      '<div class="loader-bar"><div class="loader-fill"></div></div></div>' +
      '<div class="topbar"><div class="topbar-center"><div class="school-logo" id="topLogo">E</div>' +
      '<div class="school-name-text" id="topSchoolName">Loading...</div><div class="admin-badge" id="topAdminName"></div></div>' +
      '<div class="topbar-actions" id="topActions"></div></div>');
    if (window.evTint) window.evTint($('pageLoader'));
    window.__ldTimer = setTimeout(function(){ var l = $('pageLoader'); if (l) l.classList.add('show'); }, 300);
    document.body.insertAdjacentHTML('beforeend',
      '<nav class="bottom-nav" id="bottomNav"></nav><div id="toast"></div>' +
      '<div class="modal-overlay" id="evConfirm"><div class="modal"><div class="modal-handle"></div>' +
      '<div class="modal-title" id="evConfirmTitle"></div><div id="evConfirmText" style="font-size:13px;color:var(--muted)"></div>' +
      '<div class="modal-footer"><button class="btn-secondary" onclick="EV.closeModal(\'evConfirm\')">Cancel</button>' +
      '<button class="btn-primary" id="evConfirmOk">Confirm</button></div></div></div>' +
      '<div class="modal-overlay" id="evPrompt"><div class="modal"><div class="modal-handle"></div>' +
      '<div class="modal-title" id="evPromptTitle"></div><div class="field"><label id="evPromptLabel"></label><textarea id="evPromptText"></textarea></div>' +
      '<div class="modal-footer"><button class="btn-secondary" onclick="EV.closeModal(\'evPrompt\')">Cancel</button>' +
      '<button class="btn-primary" id="evPromptOk">Confirm</button></div></div></div>');
    Array.prototype.forEach.call(document.querySelectorAll('.modal-overlay'), function(o){
      o.addEventListener('click', function(e){ if (e.target === o) o.classList.remove('open'); });
    });
  }

  function renderBars(c, page, sd, custom){
    $('topSchoolName').textContent = sd.shortName || sd.name || 'My School';
    $('topAdminName').textContent = c.staff.name;
    var init = (sd.name || 'E').charAt(0).toUpperCase();
    $('topLogo').textContent = init;
    if (sd.logoUrl){
      var img = document.createElement('img'); img.alt = 'logo'; img.src = sd.logoUrl;
      img.onerror = function(){ $('topLogo').textContent = init; };
      $('topLogo').textContent = ''; $('topLogo').appendChild(img);
    }
    var act = $('topActions');
    c.roles.filter(function(r){ return r !== c.role && PAGES[r]; }).forEach(function(r){
      var b = document.createElement('button'); b.className = 'switch-teacher-btn show';
      b.textContent = r === 'teacher' ? '\uD83D\uDC69\u200D\uD83C\uDFEB Teacher View' : '\uD83D\uDEE1\uFE0F ' + LABELS[r];
      b.onclick = function(){ try { localStorage.setItem('ev_lastRole', r); } catch(e){} location.href = PAGES[r]; };
      act.appendChild(b);
    });
    var home = document.createElement('button'); home.className = 'icon-btn'; home.title = 'Home';
    home.textContent = '\uD83C\uDFE0'; home.onclick = function(){ location.href = PAGES[c.role]; };
    act.appendChild(home);
    if (c.role === 'superadmin'){
      var st = document.createElement('button'); st.className = 'icon-btn'; st.title = 'Settings';
      st.textContent = '\u2699\uFE0F'; st.onclick = function(){ location.href = 'settings.html'; };
      act.appendChild(st);
    }
    var out = document.createElement('button'); out.className = 'icon-btn'; out.title = 'Sign out';
    out.textContent = '\uD83D\uDEAA'; out.onclick = function(){ firebase.auth().signOut().then(function(){ location.href = 'login.html'; }); };
    act.appendChild(out);

    var nav = $('bottomNav'); nav.textContent = '';
    var items = custom || (NAV[c.role] || ['home']).map(function(k){
      return {k: k, icon: NAVDEF[k][0], label: NAVDEF[k][1], fn: function(){ location.href = k === 'home' ? PAGES[c.role] : (k === 'academics' ? 'teachers.html' : k + '.html'); }};
    });
    if (c.role === 'teacher' && (sd.features || {}).results === true && !items.some(function(it){ return it.k === 'results-teacher'; })){
      items = items.slice();
      items.push({k: 'results-teacher', icon: '\u270D\uFE0F', label: 'Marks', fn: function(){ location.href = 'results-teacher.html'; }});
    }
    if (c.role === 'teacher' && (sd.features || {}).results === true && !items.some(function(it){ return it.k === 'results-teacher'; })){
      items = items.slice();
      items.push({k: 'results-teacher', icon: '\u270D\uFE0F', label: 'Marks', fn: function(){ location.href = 'results-teacher.html'; }});
    }
    items.forEach(function(it, i){
      var b = document.createElement('button'); b.className = 'bnav-item' + ((custom ? i === 0 : (it.k === page || (it.k === 'academics' && /^(teachers|classes|subjects)$/.test(page)))) ? ' active' : '');
      b.setAttribute('data-k', it.k);
      b.innerHTML = '<span class="nav-icon">' + it.icon + '</span><span class="nav-lbl">' + it.label + '</span><div class="nav-dot"></div>';
      b.onclick = it.fn;
      nav.appendChild(b);
    });
  }

  function init(opts){
    firebase.initializeApp(FIREBASE_CONFIG);
    skeleton();
    var auth = firebase.auth(), db = firebase.firestore(), school = db.collection('schools').doc(SCHOOL_ID);
    var CK = 'ev_shell_' + SCHOOL_ID, cached = null;
    try { cached = JSON.parse(localStorage.getItem(CK) || 'null'); } catch(e){}
    function list(snap){ var a = []; snap.forEach(function(d){ var w = d.data(); w.id = d.id; a.push(w); }); return a; }
    function fetchShell(user){
      return Promise.all([school.collection('staff').doc(user.uid).get(), school.get(), school.collection('wings').get()]).then(function(r){
        var data = {uid: user.uid, t: Date.now(), staff: r[0].exists ? r[0].data() : null, school: r[1].data() || {}, wings: list(r[2])};
        try { localStorage.setItem(CK, JSON.stringify(data)); } catch(e){}
        return data;
      });
    }
    function build(user, d){
      var s = d.staff;
      var mine = (s && s.active === true) ? opts.allowed.filter(function(x){ return s.roles.indexOf(x) > -1; }) : [];
      if (!mine.length){ try { localStorage.removeItem(CK); } catch(e){} location.href = 'login.html'; return false; }
      var last = ''; try { last = localStorage.getItem('ev_lastRole') || ''; } catch(e){}
      var role = mine.indexOf(last) > -1 ? last : ORDER.filter(function(x){ return mine.indexOf(x) > -1; })[0];
      var sd = d.school || {};
      applyBrand(sd.brandColor || '#004d65');
      var wings = (d.wings || []).slice().sort(function(a, b){ return (a.name || '').localeCompare(b.name || ''); });
      ctx = {
        db: db, school: school, user: user, staff: s, roles: s.roles, role: role, schoolDoc: sd, wings: wings,
        myWings: wings.filter(function(w){ return (w.coordinatorUids || []).indexOf(user.uid) > -1; }),
        isSA: role === 'superadmin', isVP: role === 'vp', isCoord: role === 'coordinator', isPrincipal: role === 'principal',
        canManage: role === 'superadmin' || role === 'vp' || role === 'coordinator',
        get: function(col){ return school.collection(col).get().then(list); }
      };
      renderBars(ctx, opts.page, sd, opts.nav);
      acadTabs(role, opts.page);
      adminTabs(role);
      try { opts.ready(ctx); } catch(e){ toast('Error: ' + e.message, 'error'); }
      clearTimeout(window.__ldTimer); $('pageLoader').classList.remove('show'); $('pageLoader').classList.add('hide');
      return true;
    }
    auth.onAuthStateChanged(function(user){
      if (!user){ try { localStorage.removeItem(CK); } catch(e){} location.href = 'login.html'; return; }
      if (cached && cached.uid === user.uid && Date.now() - cached.t < 600000){
        if (!build(user, cached)) return;
        fetchShell(user).catch(function(){});
      } else {
        fetchShell(user).then(function(d){ build(user, d); }).catch(function(e){
          clearTimeout(window.__ldTimer); var l = $('pageLoader'); if (l){ l.classList.remove('show'); l.classList.add('hide'); }
          $('topSchoolName').textContent = 'Could not load: ' + (e.code || e.message);
        });
      }
    });
  }

  return {setNav: setNav, init: init, toast: toast, openModal: openModal, closeModal: closeModal, confirm: confirmBox, prompt: promptBox,
          esc: esc, initials: initials, runBatches: runBatches, createUser: createUser, applyBrand: applyBrand, LABELS: LABELS};
})();