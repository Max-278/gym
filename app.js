/* Gym - phone-first tracker for Varun's plan.
   Data: data.js (his plan, his diet, the TalktoFit 3D clip for each exercise).
   3D: player.js (TalktoFit 3D Exercises, MIT, by Cihat @cihataykas).
   Everything he logs stays on the phone, in localStorage. */

(function () {
  'use strict';

  var PLAN = window.PLAN;
  var DIET = window.DIET || null;
  var CDN = 'https://cdn.jsdelivr.net/gh/cihataykas/talktofit-3d-exercises@81c9cb34836166ff67e7ca2572e487a788b3975a/data';
  var ACCENT = 0xe8500f;          // the muscle highlight on the 3D body
  var KEY = 'gym.v1';
  var app = document.getElementById('app');
  var nav = document.getElementById('nav');
  var WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var WDS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONF = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var player = null;
  var calMonth = null;            // first of the month shown on the calendar

  /* ---------- storage ---------- */
  function readDb() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY));
      if (!d || typeof d !== 'object') d = {};
      d.logs = d.logs || {};
      d.photos = d.photos || {};
      return d;
    } catch (e) {
      return { logs: {}, photos: {} };
    }
  }
  var db = readDb();
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* full or private mode */ }
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function keyOf(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function todayKey() { return keyOf(new Date()); }
  function todayLabel() {
    var d = new Date();
    return WD[d.getDay()].slice(0, 3) + ' ' + d.getDate() + ' ' + MON[d.getMonth()];
  }
  function exById(id) {
    for (var i = 0; i < PLAN.exercises.length; i++) if (PLAN.exercises[i].id === id) return PLAN.exercises[i];
    return null;
  }
  function dayById(id) {
    for (var i = 0; i < PLAN.days.length; i++) if (PLAN.days[i].id === id) return PLAN.days[i];
    return null;
  }
  function dayFor(d) {
    var wd = WD[d.getDay()];
    for (var i = 0; i < PLAN.days.length; i++) if (PLAN.days[i].wd === wd) return PLAN.days[i];
    return null;
  }
  function todayDay() { return dayFor(new Date()); }
  function nextDay() {
    var now = new Date();
    for (var step = 1; step <= 7; step++) {
      var d = new Date(now.getTime());
      d.setDate(d.getDate() + step);
      var day = dayFor(d);
      if (day) return { day: day, at: d, inDays: step };
    }
    return null;
  }
  function logKey(exId) { return todayKey() + '|' + exId; }
  function getLog(exId) { return db.logs[logKey(exId)] || null; }
  function lastLog(exId) {
    var best = null;
    for (var k in db.logs) {
      if (k.split('|')[1] !== exId) continue;
      var l = db.logs[k];
      if (!best || l.date > best.date) best = l;
    }
    return best;
  }
  function doneSets(exId) {
    var l = getLog(exId);
    if (!l) return 0;
    var n = 0;
    for (var i = 0; i < l.sets.length; i++) if (l.sets[i].done) n++;
    return n;
  }
  function startWeight(ex) {
    var m = String(ex.start).match(/(\d+(?:\.\d+)?)\s*kg/g);
    if (!m) return '';
    var pick = m[m.length - 1];
    var multi = String(ex.start).match(/(\d+)\s*x\s*(\d+(?:\.\d+)?)\s*kg/);
    if (multi) pick = multi[2] + ' kg';
    return String(parseFloat(pick));
  }
  function targetReps(ex) {
    var m = String(ex.reps).match(/(\d+)\s*-\s*(\d+)/);
    if (m) return m[2];
    var s = String(ex.reps).match(/(\d+)/);
    return s ? s[1] : '';
  }
  function restSeconds(ex) {
    var m = String(ex.rest).match(/(\d+)/);
    return m ? parseInt(m[1], 10) : 60;
  }
  function setsOf(ex) { return parseInt(ex.sets, 10) || 4; }

  /* ---------- what has been trained ---------- */
  function logsByDate() {
    var out = {};
    for (var k in db.logs) {
      var l = db.logs[k];
      if (!l || !l.date) continue;
      var done = 0;
      for (var i = 0; i < l.sets.length; i++) if (l.sets[i].done) done++;
      if (!done) continue;
      if (!out[l.date]) out[l.date] = [];
      out[l.date].push(l);
    }
    return out;
  }
  var BYDATE = logsByDate();
  function trainedOn(key) { return Boolean(BYDATE[key]); }
  function plannedOn(d) { return Boolean(dayFor(d)); }

  function sessionsThisMonth(y, m) {
    var n = 0;
    for (var k in BYDATE) {
      var p = k.split('-');
      if (parseInt(p[0], 10) === y && parseInt(p[1], 10) === m + 1) n++;
    }
    return n;
  }
  function sessionsThisWeek() {
    var now = new Date();
    var dow = (now.getDay() + 6) % 7;             // Monday = 0
    var monday = new Date(now.getTime());
    monday.setDate(monday.getDate() - dow);
    var n = 0;
    for (var i = 0; i < 7; i++) {
      var d = new Date(monday.getTime());
      d.setDate(d.getDate() + i);
      if (trainedOn(keyOf(d))) n++;
    }
    return n;
  }
  /* Consecutive planned sessions you actually did, walking back from today.
     Rest days and a not-yet-done today are skipped, a missed planned day ends it. */
  function streak() {
    var d = new Date();
    var n = 0;
    for (var guard = 0; guard < 120; guard++) {
      if (plannedOn(d)) {
        if (trainedOn(keyOf(d))) n++;
        else if (keyOf(d) !== todayKey()) break;
      }
      d.setDate(d.getDate() - 1);
    }
    return n;
  }

  /* ---------- rest timer ---------- */
  var restEl = document.getElementById('rest');
  var restT = document.getElementById('restT');
  var restLeft = 0, restTimer = null;
  function startRest(sec) {
    restLeft = sec;
    paintRest();
    restEl.classList.add('on');
    clearInterval(restTimer);
    restTimer = setInterval(function () {
      restLeft--;
      if (restLeft <= 0) { stopRest(); return; }
      paintRest();
    }, 1000);
  }
  function paintRest() {
    var m = Math.floor(restLeft / 60), s = restLeft % 60;
    restT.textContent = m + ':' + pad(s);
  }
  function stopRest() {
    clearInterval(restTimer);
    restEl.classList.remove('on');
  }
  document.getElementById('restSkip').addEventListener('click', stopRest);

  /* ---------- routing ---------- */
  window.addEventListener('hashchange', render);
  function route() {
    var h = location.hash.replace(/^#/, '');
    if (h.indexOf('/ex/') === 0) return { view: 'ex', id: h.slice(4) };
    if (h === '/plan') return { view: 'plan' };
    if (h === '/calendar') return { view: 'calendar' };
    if (h === '/diet') return { view: 'diet' };
    return { view: 'today' };
  }
  function teardown() {
    if (player) { try { player.dispose(); } catch (e) {} player = null; }
  }
  function render() {
    teardown();
    var r = route();
    nav.hidden = false;
    var tabs = nav.querySelectorAll('a');
    for (var i = 0; i < tabs.length; i++) {
      if (tabs[i].getAttribute('data-tab') === r.view) tabs[i].setAttribute('aria-current', 'page');
      else tabs[i].removeAttribute('aria-current');
    }
    window.scrollTo(0, 0);
    if (r.view === 'ex') return renderExercise(r.id);
    if (r.view === 'plan') return renderPlan();
    if (r.view === 'calendar') return renderCalendar();
    if (r.view === 'diet') return renderDiet();
    return renderToday();
  }

  /* ---------- shared bits ---------- */
  function exRow(ex, index) {
    var done = doneSets(ex.id), total = setsOf(ex);
    var last = lastLog(ex.id);
    var sub = total + ' × ' + ex.reps + ' · start ' + ex.start;
    if (last && last.date < todayKey()) {
      var top = 0;
      for (var i = 0; i < last.sets.length; i++) if (last.sets[i].done && parseFloat(last.sets[i].w) > top) top = parseFloat(last.sets[i].w);
      if (top) sub = total + ' × ' + ex.reps + ' · last ' + top + ' kg';
    }
    return '<li><a class="row" href="#/ex/' + ex.id + '">' +
      '<span class="main"><b>' + ex.name + '</b><small>' + sub + (done ? ' · ' + done + ' of ' + total + ' logged' : '') + '</small></span>' +
      '<span class="tick' + (done >= total ? ' on' : '') + '">✓</span>' +
      '</a></li>';
  }
  function stat(n, l) { return '<div><div class="n num">' + n + '</div><div class="l">' + l + '</div></div>'; }
  function pl(n, one, many) { return n === 1 ? one : many; }

  /* ---------- today ---------- */
  function renderToday() {
    var day = todayDay();
    var now = new Date();
    var html = '';
    if (!day) {
      var nx = nextDay();
      var last = lastSessionText();
      html += '<div class="wrap"><div class="head"><h1>Rest day</h1>' +
        '<div class="sub">' + WD[now.getDay()] + ' ' + now.getDate() + ' ' + MON[now.getMonth()] + '</div></div>';
      html += '<div class="stats">' + stat(streak(), pl(streak(), 'session', 'sessions') + ' in a row') + stat(sessionsThisWeek(), 'this week') + '</div>';
      if (nx) {
        html += '<div class="group"><h2>Next session</h2><div class="rows"><a class="row" href="#/plan">' +
          '<span class="main"><b>' + nx.day.name + '</b><small>' + nx.day.wd + ' · ' + nx.day.time + ' · ' + nx.day.exercises.length + ' exercises</small></span>' +
          '<span class="val">' + (nx.inDays === 1 ? 'tomorrow' : 'in ' + nx.inDays + ' days') + '</span></a></div></div>';
      }
      if (last) html += '<div class="group"><h2>Last session</h2><div class="rows"><div class="row"><span class="main"><b>' + last.name + '</b><small>' + last.detail + '</small></span><span class="val">' + last.when + '</span></div></div></div>';
      html += '<p class="note">Two rest days a week are part of the plan. Walk, eat, sleep. The clips are on the Plan tab if you want a head start.</p></div>';
      app.innerHTML = html;
      return;
    }
    var totalSets = 0, done = 0;
    for (var i = 0; i < day.exercises.length; i++) {
      var ex = exById(day.exercises[i]);
      totalSets += setsOf(ex);
      done += doneSets(ex.id);
    }
    var pct = totalSets ? Math.round((done / totalSets) * 100) : 0;
    html += '<div class="wrap">' +
      '<div class="head"><h1>' + day.name + '</h1>' +
      '<div class="sub">' + WD[now.getDay()] + ' ' + now.getDate() + ' ' + MON[now.getMonth()] + ' · ' + day.time + ' · ' + day.exercises.length + ' exercises</div></div>' +
      '<div class="stats">' + stat(done + '/' + totalSets, 'sets logged') + stat(streak(), pl(streak(), 'session', 'sessions') + ' in a row') + '</div>' +
      '<div class="prog"><i style="width:' + pct + '%"></i></div>' +
      '<div class="prognote num">' + done + ' of ' + totalSets + ' sets</div>' +
      '<div class="group"><div class="rows">';
    for (var j = 0; j < day.exercises.length; j++) html += exRow(exById(day.exercises[j]), j);
    html += '</div></div>' +
      '<p class="note">10 minutes of warm-up before the first lift, and the first set of every exercise is an easy one. Finish with 15 minutes on the treadmill, speed 4.0, incline 15.</p>' +
      '<p class="credit">3D form guides: <a href="https://github.com/cihataykas/talktofit-3d-exercises">TalktoFit 3D Exercises</a> (MIT). Machine models from gym3d (MIT).</p>' +
      '</div>';
    app.innerHTML = html;
  }

  function lastSessionText() {
    var keys = Object.keys(BYDATE).sort();
    if (!keys.length) return null;
    var k = keys[keys.length - 1];
    var logs = BYDATE[k];
    var day = dayFor(new Date(k + 'T12:00:00'));
    var n = 0;
    for (var i = 0; i < logs.length; i++) n += logs[i].sets.filter(function (s) { return s.done; }).length;
    var d = new Date(k + 'T12:00:00');
    var days = Math.round((new Date(todayKey() + 'T12:00:00') - d) / 86400000);
    return {
      name: day ? day.name : 'Session',
      detail: logs.length + ' exercises · ' + n + ' sets',
      when: days === 0 ? 'today' : days === 1 ? 'yesterday' : days + ' days ago'
    };
  }

  /* ---------- plan ---------- */
  function renderPlan() {
    var today = todayDay();
    var html = '<div class="wrap"><div class="head"><h1>Plan</h1>' +
      '<div class="sub">Legs Mon · chest Tue · back Thu · shoulders and arms Fri · core and run Sat</div></div>';
    for (var i = 0; i < PLAN.days.length; i++) {
      var d = PLAN.days[i];
      var isToday = today && today.id === d.id;
      html += '<div class="group"><h2>' + d.name + (isToday ? ' · today' : '') + '</h2>' +
        '<div class="hint">' + d.wd + ' · ' + d.time + ' · ' + d.exercises.length + ' exercises' + (d.id === 5 ? ' · optional' : '') + '</div><div class="rows">';
      for (var j = 0; j < d.exercises.length; j++) {
        var ex = exById(d.exercises[j]);
        html += '<a class="row" href="#/ex/' + ex.id + '"><span class="main"><b>' + ex.name + '</b></span>' +
          '<span class="val mono">' + ex.sets + ' × ' + ex.reps + '</span></a>';
      }
      html += '</div></div>';
    }
    html += '<p class="note">Days are fixed. Saturday core and the easy run is the optional one.</p></div>';
    app.innerHTML = html;
  }

  /* ---------- calendar ---------- */
  function renderCalendar() {
    var now = new Date();
    if (!calMonth) calMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    var y = calMonth.getFullYear(), m = calMonth.getMonth();
    var first = new Date(y, m, 1);
    var lead = (first.getDay() + 6) % 7;                 // Monday-first grid
    var daysInMonth = new Date(y, m + 1, 0).getDate();
    var isThisMonth = (y === now.getFullYear() && m === now.getMonth());

    var html = '<div class="wrap"><div class="head"><h1>Calendar</h1>' +
      '<div class="sub">Sessions you have logged, and what is still ahead.</div></div>' +
      '<div class="stats">' + stat(sessionsThisMonth(y, m), pl(sessionsThisMonth(y, m), 'session', 'sessions') + ' in ' + MONF[m]) +
      stat(sessionsThisWeek(), 'this week') + stat(streak(), 'in a row') + '</div>';

    html += '<div class="calhead"><div class="m">' + MONF[m] + ' ' + y + '</div><div class="navs">' +
      '<button id="calPrev" aria-label="Previous month"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 5l-7 7 7 7"/></svg></button>' +
      '<button id="calNext" aria-label="Next month"' + (isThisMonth ? ' disabled' : '') + '><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 5l7 7-7 7"/></svg></button>' +
      '</div></div>';

    html += '<div class="caldow">';
    for (var w = 0; w < 7; w++) html += '<div>' + WDS[(w + 1) % 7] + '</div>';
    html += '</div><div class="calgrid">';
    for (var b = 0; b < lead; b++) html += '<div class="calcell blank"><span class="d">0</span></div>';
    for (var day = 1; day <= daysInMonth; day++) {
      var dt = new Date(y, m, day);
      var k = keyOf(dt);
      var cls = 'calcell';
      if (plannedOn(dt)) cls += ' planned';
      if (trainedOn(k)) cls += ' done';
      if (k === todayKey()) cls += ' today';
      html += '<div class="' + cls + '"><span class="d">' + day + '</span></div>';
    }
    html += '</div>' +
      '<div class="calleg"><span><i class="a"></i>Trained</span><span><i class="b"></i>Planned</span></div>';

    /* history */
    var keys = Object.keys(BYDATE).sort().reverse();
    html += '<div class="group"><h2>History</h2><div class="hint">' +
      (keys.length ? 'Tap a session to see every set.' : 'Nothing logged yet. Open an exercise, put your weight in and tick each set.') +
      '</div><div class="list">';
    for (var i = 0; i < keys.length; i++) {
      var dk = keys[i];
      var logs = BYDATE[dk];
      var dObj = new Date(dk + 'T12:00:00');
      var dayPlan = dayFor(dObj);
      var setCount = 0;
      for (var s = 0; s < logs.length; s++) setCount += logs[s].sets.filter(function (x) { return x.done; }).length;
      html += '<div class="sess"><button class="s1"><b>' + (dayPlan ? dayPlan.name : 'Session') + '</b>' +
        '<span class="d">' + WD[dObj.getDay()].slice(0, 3) + ' ' + dObj.getDate() + ' ' + MON[dObj.getMonth()] + ' · ' + setCount + ' sets</span></button>' +
        '<div class="body">';
      for (var t = 0; t < logs.length; t++) {
        var l = logs[t], ex = exById(l.ex), parts = [];
        for (var u = 0; u < l.sets.length; u++) {
          var st = l.sets[u];
          if (!st.done) continue;
          parts.push((st.w ? st.w + ' kg' : 'bodyweight') + ' × ' + (st.r || '?'));
        }
        html += '<div><span>' + (ex ? ex.name : l.ex) + '</span><span>' + parts.join(' · ') + '</span></div>';
      }
      html += '</div></div>';
    }
    html += '</div></div></div>';
    app.innerHTML = html;

    document.getElementById('calPrev').addEventListener('click', function () {
      calMonth = new Date(y, m - 1, 1); render();
    });
    var next = document.getElementById('calNext');
    if (next && !isThisMonth) next.addEventListener('click', function () {
      calMonth = new Date(y, m + 1, 1); render();
    });
    var sess = app.querySelectorAll('.sess .s1');
    for (var q = 0; q < sess.length; q++) {
      sess[q].addEventListener('click', function () {
        this.parentNode.classList.toggle('open');
      });
    }
  }

  /* ---------- diet ---------- */
  function renderDiet() {
    if (!DIET) { app.innerHTML = '<div class="wrap"><div class="head"><h1>Diet</h1></div><p class="note">The diet data did not load.</p></div>'; return; }
    var h = DIET.headline;
    var html = '<div class="wrap"><div class="head"><h1>Diet</h1>' +
      '<div class="sub">Two meals a day, built around your chicken and rice prep.</div></div>' +
      '<div class="stats">' + stat(h.meals, 'meals a day') + stat(h.protein, 'protein') + stat(h.cost, 'a week') + '</div>';

    /* chicken day */
    html += '<div class="group"><h2>' + DIET.chicken.title + '</h2><div class="hint">' + DIET.chicken.hint + '</div>';
    for (var i = 0; i < DIET.chicken.meals.length; i++) {
      var m = DIET.chicken.meals[i];
      html += '<div class="meal"><div class="top"><b>' + m.name + '</b><span class="t">' + m.time + '</span></div><ul>';
      for (var j = 0; j < m.items.length; j++) html += '<li>' + m.items[j] + '</li>';
      html += '</ul>' + (m.macro ? '<div class="macro">' + m.macro + '</div>' : '') + '</div>';
    }
    html += '</div>';

    /* veg day */
    html += '<div class="group"><h2>' + DIET.veg.title + '</h2><div class="hint">' + DIET.veg.hint + '</div>' +
      '<table class="table"><tr><th>Food</th><th>Protein</th><th>kcal</th></tr>';
    for (var v = 0; v < DIET.veg.rows.length; v++) {
      var r = DIET.veg.rows[v];
      html += '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td><td>' + r[2] + '</td></tr>';
    }
    html += '<tr class="tot"><td>' + DIET.veg.total[0] + '</td><td>' + DIET.veg.total[1] + '</td><td>' + DIET.veg.total[2] + '</td></tr></table>' +
      '<p class="note">' + DIET.veg.note + '</p></div>';

    /* batch */
    html += '<div class="group"><h2>' + DIET.batch.title + '</h2><div class="hint">' + DIET.batch.hint + '</div><ol class="steps">';
    for (var b = 0; b < DIET.batch.steps.length; b++) html += '<li><span class="n">' + (b + 1) + '</span>' + DIET.batch.steps[b] + '</li>';
    html += '</ol></div>';

    /* supplements */
    html += '<div class="group"><h2>Supplements</h2><div class="rows">';
    for (var s = 0; s < DIET.supps.length; s++) {
      var sp = DIET.supps[s];
      html += '<div class="row"><span class="main"><b>' + sp.name + '</b><small>' + sp.note + '</small></span><span class="val">' + sp.dose + '</span></div>';
    }
    html += '</div></div>';

    /* shop */
    html += '<div class="group"><h2>Weekly shop</h2><div class="hint">' + DIET.shop.hint + '</div>' +
      '<table class="table"><tr><th>Item</th><th>Week</th><th>Tight</th></tr>';
    for (var p = 0; p < DIET.shop.rows.length; p++) {
      var row = DIET.shop.rows[p];
      html += '<tr><td>' + row[0] + '</td><td>' + row[1] + '</td><td>' + row[2] + '</td></tr>';
    }
    html += '<tr class="tot"><td>Total</td><td>' + DIET.shop.total[0] + '</td><td>' + DIET.shop.total[1] + '</td></tr></table>' +
      '<p class="note">' + DIET.shop.note + '</p></div>';

    html += '<p class="credit">From your diet plan of 28 December. Prices are what the shops charge for those packs, checked that week. Not medical advice: tell the GP about the creatine when you get your bloods redone.</p></div>';
    app.innerHTML = html;
  }

  /* ---------- exercise ---------- */
  function renderExercise(id) {
    var ex = exById(id);
    if (!ex) { location.hash = '#/'; return; }
    var day = dayById(ex.day);
    var html = '<div class="subbar"><div class="in">' +
      '<a class="bk" href="#/" aria-label="Back"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 5l-7 7 7 7"/></svg></a>' +
      '<span class="ttl">' + ex.name + '</span></div></div>' +
      '<div class="wrap">' +
      '<div class="stage"><canvas id="c"></canvas><div class="loading" id="stageMsg">Loading the 3D model</div><div class="hint">Drag to spin · pinch to zoom</div></div>' +
      '<div class="optlabel">Form</div>' +
      '<div class="optrow" id="formSeg"></div>' +
      '<div class="optlabel">Speed</div>' +
      '<div class="optrow" id="speedRow"><button data-speed="0.5">0.5×</button><button data-speed="1" aria-pressed="true">1×</button></div>' +
      '<div class="optlabel">Highlight a muscle</div>' +
      '<div class="optrow" id="muscleBtns"></div>' +
      '<div class="exhead"><h1>' + ex.name + '</h1>' +
      '<div class="sub" style="font-size:13px;color:var(--ink-3);margin-top:4px">' + (day ? day.name + ' · ' + day.wd : '') + '</div></div>' +
      '<div class="group"><div class="rows">' +
      '<div class="row"><span class="main">Sets</span><span class="val mono">' + ex.sets + '</span></div>' +
      '<div class="row"><span class="main">Reps</span><span class="val mono">' + ex.reps + '</span></div>' +
      '<div class="row"><span class="main">Rest</span><span class="val mono">' + ex.rest + '</span></div>' +
      '<div class="row"><span class="main">Start</span><span class="val mono">' + ex.start + '</span></div>' +
      '</div></div>' +
      '<div class="group"><h2>Where you should feel it</h2><div class="rows">' +
      ex.feel.map(function (m) { return '<div class="row"><span class="main">' + m + '</span></div>'; }).join('') + '</div></div>' +
      '<div class="group"><h2>Do this</h2><ul class="marks good">' +
      ex.good.map(function (g) { return '<li><span class="m">✓</span>' + g + '</li>'; }).join('') + '</ul></div>' +
      '<div class="group"><h2>Not this</h2><ul class="marks bad">' +
      ex.bad.map(function (b) { return '<li><span class="m">✕</span>' + b + '</li>'; }).join('') + '</ul></div>' +
      '<div class="group"><h2>On the machine</h2><p class="note" style="color:#26282b;font-size:15px">' + ex.machine + '</p></div>' +
      '<div class="group"><h2>Loading it</h2><p class="note" style="color:#26282b;font-size:15px">' + ex.load + '</p></div>' +
      '<div class="group"><h2>How to progress</h2><p class="note" style="color:#26282b;font-size:15px">' + ex.progress + '</p></div>' +
      '<div class="group"><h2>Your gym\'s machine</h2><div class="surface photo" id="photoSlot"></div></div>' +
      '<div class="group"><h2>Log this session</h2><div class="surface" id="logBox"></div></div>' +
      '<p class="credit">3D movement: <a href="https://github.com/cihataykas/talktofit-3d-exercises">TalktoFit 3D Exercises</a> (MIT), gym machines from gym3d (MIT). A general guide, not your machine: if the angle differs, trust the machine.</p>' +
      '</div>';
    app.innerHTML = html;

    paintFormSeg(ex);
    paintMuscles(ex);
    paintLog(ex);
    paintPhoto(ex);
    loadModel(ex);

    var speedBtns = app.querySelectorAll('#speedRow button');
    for (var i = 0; i < speedBtns.length; i++) {
      speedBtns[i].addEventListener('click', function () {
        var v = parseFloat(this.getAttribute('data-speed'));
        for (var k = 0; k < speedBtns.length; k++) speedBtns[k].removeAttribute('aria-pressed');
        this.setAttribute('aria-pressed', 'true');
        if (player) player.speed = v;
      });
    }

    var bar = app.querySelector('.subbar');
    window.addEventListener('scroll', function onScroll() {
      if (!bar || !bar.isConnected) { window.removeEventListener('scroll', onScroll); return; }
      bar.style.borderBottomColor = window.scrollY > 8 ? 'var(--line)' : 'transparent';
      bar.classList.toggle('stuck', window.scrollY > 56);
    });
  }

  function paintFormSeg(ex) {
    var seg = document.getElementById('formSeg');
    var html = '<button data-m="good" aria-pressed="true">Correct form</button>';
    for (var i = 0; i < ex.mistakes.length; i++) {
      html += '<button class="wrong" data-m="' + i + '">' + ex.mistakes[i].label + '</button>';
    }
    seg.innerHTML = html;
    var btns = seg.querySelectorAll('button');
    for (var j = 0; j < btns.length; j++) {
      btns[j].addEventListener('click', function () {
        for (var k = 0; k < btns.length; k++) btns[k].removeAttribute('aria-pressed');
        this.setAttribute('aria-pressed', 'true');
        if (!player) return;
        var m = this.getAttribute('data-m');
        if (m === 'good') player.compare(null);
        else {
          var mis = ex.mistakes[parseInt(m, 10)];
          player.compare({ id: mis.id, region: mis.region });
        }
      });
    }
  }

  function paintMuscles(ex) {
    var host = document.getElementById('muscleBtns');
    var html = '<button data-mus="0" aria-pressed="true">All</button>';
    for (var i = 0; i < ex.muscles.length; i++) html += '<button data-mus="' + (i + 1) + '">' + ex.muscles[i] + '</button>';
    host.innerHTML = html;
    var btns = host.querySelectorAll('button');
    for (var j = 0; j < btns.length; j++) {
      btns[j].addEventListener('click', function () {
        for (var k = 0; k < btns.length; k++) btns[k].removeAttribute('aria-pressed');
        this.setAttribute('aria-pressed', 'true');
        if (player) player.select(parseInt(this.getAttribute('data-mus'), 10));
      });
    }
  }

  function loadModel(ex) {
    var canvas = document.getElementById('c');
    var msg = document.getElementById('stageMsg');
    if (!window.ExercisePlayer) { msg.textContent = 'The 3D player did not load. Check your connection and reload.'; return; }
    try {
      player = new ExercisePlayer(canvas, { data: CDN, accent: ACCENT, background: null });
    } catch (e) {
      msg.textContent = 'This browser cannot show the 3D model. The written form points below still apply.';
      return;
    }
    player.load(ex.clip, 'male', ex.shares).then(function (ok) {
      if (ok) {
        msg.style.display = 'none';
        /* The machines are wider than the body the clip frames for, so pull the
           camera back a little or the sled and the plate trees get cut off. */
        try { player.camera.fov = 7.2; player.camera.updateProjectionMatrix(); } catch (e) {}
      }
      else { msg.textContent = 'Could not load the 3D clip.'; }
    }).catch(function () {
      msg.innerHTML = 'Could not load the 3D clip. <a style="color:var(--accent)" href="https://cihataykas.github.io/talktofit-3d-exercises/">Open it on the TalktoFit site</a>.';
    });
  }

  function paintPhoto(ex) {
    var slot = document.getElementById('photoSlot');
    var src = db.photos[ex.id];
    slot.innerHTML = (src ? '<img alt="" src="' + src + '">' : '<div class="ph">No photo</div>') +
      '<div class="txt">A photo of your gym\'s machine, so the page matches what you stand in front of.' +
      '<br><label for="photoIn">' + (src ? 'Replace photo' : 'Take or choose photo') + '</label>' +
      '<input id="photoIn" type="file" accept="image/*"></div>';
    var input = document.getElementById('photoIn');
    input.addEventListener('change', function () {
      var f = input.files && input.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        var img = new Image();
        img.onload = function () {
          var max = 900, w = img.width, h = img.height;
          if (w > h && w > max) { h = Math.round(h * max / w); w = max; }
          else if (h >= w && h > max) { w = Math.round(w * max / h); h = max; }
          var c = document.createElement('canvas');
          c.width = w; c.height = h;
          c.getContext('2d').drawImage(img, 0, 0, w, h);
          try {
            db.photos[ex.id] = c.toDataURL('image/jpeg', 0.72);
            save();
            paintPhoto(ex);
          } catch (e) {
            alert('That photo is too big to save on the phone. Try a smaller one.');
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(f);
    });
  }

  function paintLog(ex) {
    var box = document.getElementById('logBox');
    var total = setsOf(ex);
    var log = getLog(ex.id);
    var last = lastLog(ex.id);
    var html = '<div class="loghead"><span>Set</span><span>kg</span><span>reps</span><span></span></div>';
    if (!log) {
      log = { date: todayKey(), ex: ex.id, sets: [] };
      for (var i = 0; i < total; i++) {
        var w = '', r = targetReps(ex);
        if (last && last.sets[i] && last.sets[i].w) w = last.sets[i].w;
        else if (last && last.sets[0] && last.sets[0].w) w = last.sets[0].w;
        else if (i === 0) {
          var half = parseFloat(startWeight(ex));
          w = isNaN(half) ? '' : String(Math.max(2.5, Math.round(half / 2 / 2.5) * 2.5));
        } else w = startWeight(ex);
        log.sets.push({ w: w, r: r, done: false });
      }
      db.logs[logKey(ex.id)] = log;
      save();
    }
    for (var j = 0; j < log.sets.length; j++) {
      var s = log.sets[j];
      html += '<div class="logrow' + (s.done ? ' done' : '') + '" data-set="' + j + '">' +
        '<span class="setn">' + (j === 0 ? 'warm-up' : j + 1) + '</span>' +
        '<input type="number" inputmode="decimal" step="0.5" min="0" placeholder="kg" value="' + (s.w || '') + '" data-f="w">' +
        '<input type="number" inputmode="numeric" step="1" min="0" placeholder="' + targetReps(ex) + '" value="' + (s.r || '') + '" data-f="r">' +
        '<button data-tick="' + j + '" aria-label="Mark set done">✓</button>' +
        '</div>';
    }
    if (last && last.date < todayKey()) {
      var parts = [];
      for (var k = 0; k < last.sets.length; k++) if (last.sets[k].done) parts.push((last.sets[k].w || 'bw') + ' kg × ' + last.sets[k].r);
      if (parts.length) html += '<div class="lastline">Last time (' + last.date + '): ' + parts.join(' · ') + '</div>';
    }
    box.innerHTML = html;

    var rows = box.querySelectorAll('.logrow');
    for (var a = 0; a < rows.length; a++) {
      (function (row, idx) {
        var inputs = row.querySelectorAll('input');
        for (var b = 0; b < inputs.length; b++) {
          inputs[b].addEventListener('input', function () {
            var f = this.getAttribute('data-f');
            log.sets[idx][f] = this.value;
            save();
          });
        }
        row.querySelector('button').addEventListener('click', function () {
          var s = log.sets[idx];
          s.done = !s.done;
          save();
          row.classList.toggle('done', s.done);
          if (s.done) startRest(restSeconds(ex));
        });
      })(rows[a], a);
    }
  }

  render();
})();
