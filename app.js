/* Gym - phone-first tracker for Varun's 4-day plan.
   Data: data.js (his plan + the TalktoFit 3D clip for each exercise).
   3D: vendor/player.js (TalktoFit 3D Exercises, MIT, by Cihat @cihataykas).
   Everything he logs stays on the phone, in localStorage. */

(function () {
  'use strict';

  var PLAN = window.PLAN;
  var CDN = 'https://cdn.jsdelivr.net/gh/cihataykas/talktofit-3d-exercises@81c9cb34836166ff67e7ca2572e487a788b3975a/data';
  var KEY = 'gym.v1';
  var app = document.getElementById('app');
  var nav = document.getElementById('nav');
  var WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var player = null;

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
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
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
  function todayDay() {
    var wd = WD[new Date().getDay()];
    for (var i = 0; i < PLAN.days.length; i++) if (PLAN.days[i].wd === wd) return PLAN.days[i];
    return null;
  }
  function nextDay() {
    var now = new Date().getDay();
    for (var step = 1; step <= 7; step++) {
      var wd = WD[(now + step) % 7];
      for (var i = 0; i < PLAN.days.length; i++) if (PLAN.days[i].wd === wd) return { day: PLAN.days[i], inDays: step };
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
    if (h === '/log') return { view: 'log' };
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
      var t = tabs[i].getAttribute('data-tab');
      if ((r.view === 'today' && t === 'today') || (r.view === 'plan' && t === 'plan') || (r.view === 'log' && t === 'log')) {
        tabs[i].setAttribute('aria-current', 'page');
      } else {
        tabs[i].removeAttribute('aria-current');
      }
    }
    window.scrollTo(0, 0);
    if (r.view === 'ex') return renderExercise(r.id);
    if (r.view === 'plan') return renderPlan();
    if (r.view === 'log') return renderLog();
    return renderToday();
  }

  /* ---------- shared bits ---------- */
  function topBar(right) {
    return '<div class="top"><div class="wrap"><div class="brand">Gym<span>.</span></div><div class="topdate">' + (right || todayLabel()) + '</div></div></div>';
  }
  function exRow(ex, index) {
    var done = doneSets(ex.id), total = setsOf(ex);
    var last = lastLog(ex.id);
    var sub = total + ' × ' + ex.reps + ' · start ' + ex.start;
    if (last && last.date < todayKey()) {
      var top = 0;
      for (var i = 0; i < last.sets.length; i++) if (last.sets[i].done && parseFloat(last.sets[i].w) > top) top = parseFloat(last.sets[i].w);
      if (top) sub = total + ' × ' + ex.reps + ' · last ' + top + ' kg';
    }
    return '<li><a href="#/ex/' + ex.id + '">' +
      '<span class="n num">' + pad(index + 1) + '</span>' +
      '<span class="b"><b>' + ex.name + '</b><small>' + sub + (done ? ' · ' + done + '/' + total + ' logged' : '') + '</small></span>' +
      '<span class="tick' + (done >= total ? ' on' : '') + '">✓</span>' +
      '</a></li>';
  }

  /* ---------- today ---------- */
  function renderToday() {
    var day = todayDay();
    var html = topBar();
    if (!day) {
      var nx = nextDay();
      html += '<div class="wrap"><div class="dayhead"><div class="kicker">Rest day</div><h1>No session today</h1>' +
        (nx ? '<div class="meta">Next: <b>' + nx.day.name + '</b> · ' + nx.day.wd + ' ' + nx.day.time + '</div>' : '') +
        '</div><p class="note">Two rest days a week are part of the plan. Walk, eat, sleep. The 3D clips are on the Plan tab if you want a head start on the next one.</p>' +
        '<p class="note"><a href="#/plan" style="color:var(--accent);font-weight:600">Open the plan →</a></p></div>';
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
      '<div class="dayhead">' +
      '<div class="kicker">Today · ' + day.wd + ' ' + day.time + '</div>' +
      '<h1>' + day.name + '</h1>' +
      '<div class="meta"><span><b>' + day.exercises.length + '</b> exercises</span><span><b>4</b> sets each</span><span>warm-up first</span></div>' +
      '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
      '<div class="barnote num">' + done + ' of ' + totalSets + ' sets logged</div>' +
      '</div>' +
      '<ol class="exlist">';
    for (var j = 0; j < day.exercises.length; j++) html += exRow(exById(day.exercises[j]), j);
    html += '</ol>' +
      '<p class="note">10 min warm-up before the first lift. First set of every exercise is an easy one. Finish with 15 min on the treadmill, speed 4.0, incline 15.</p>' +
      '<p class="credit">3D form guides: <a href="https://github.com/cihataykas/talktofit-3d-exercises">TalktoFit 3D Exercises</a> (MIT). Machine models from gym3d (MIT).</p>' +
      '</div>';
    app.innerHTML = html;
  }

  /* ---------- plan ---------- */
  function renderPlan() {
    var today = todayDay();
    var html = topBar('Plan');
    html += '<div class="wrap"><div class="dayhead"><div class="kicker">Week</div><h1>The plan</h1>' +
      '<div class="meta"><span>4 sessions</span><span>+ optional core</span><span>21:00</span></div></div>';
    for (var i = 0; i < PLAN.days.length; i++) {
      var d = PLAN.days[i];
      var isToday = today && today.id === d.id;
      html += '<div class="daycard"><h3>' + d.name + (isToday ? '<span class="today-flag">Today</span>' : '') + '</h3>' +
        '<div class="sub">' + d.wd + ' · ' + d.time + ' · ' + d.exercises.length + ' exercises' + (d.id === 5 ? ' · optional' : '') + '</div><ul>';
      for (var j = 0; j < d.exercises.length; j++) {
        var ex = exById(d.exercises[j]);
        html += '<li><a href="#/ex/' + ex.id + '" style="display:flex;justify-content:space-between;width:100%;gap:10px">' +
          '<span>' + ex.name + '</span><span>' + ex.sets + ' × ' + ex.reps + '</span></a></li>';
      }
      html += '</ul></div>';
    }
    html += '<p class="note">Days are fixed: legs Monday, chest Tuesday, back Thursday, shoulders and arms Friday. Saturday core and easy run is the optional one.</p></div>';
    app.innerHTML = html;
  }

  /* ---------- log ---------- */
  function renderLog() {
    var rows = [];
    for (var k in db.logs) rows.push(db.logs[k]);
    rows.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    var html = topBar('Log');
    html += '<div class="wrap"><div class="dayhead"><div class="kicker">History</div><h1>What you lifted</h1>' +
      '<div class="meta"><span><b>' + rows.length + '</b> sessions logged</span></div></div>';
    if (!rows.length) {
      html += '<p class="empty">Nothing logged yet. Open an exercise, put your weight in, and tap the tick after each set. It saves on the phone as you go.</p>';
    } else {
      for (var i = 0; i < rows.length; i++) {
        var l = rows[i];
        var ex = exById(l.ex);
        var parts = [];
        for (var j = 0; j < l.sets.length; j++) {
          var s = l.sets[j];
          if (!s.done) continue;
          parts.push(s.w ? s.w + ' kg × ' + (s.r || '?') : (s.r || '?') + ' reps');
        }
        html += '<div class="sess"><div class="s1"><span>' + (ex ? ex.name : l.ex) + '</span><span style="color:var(--mut);font-weight:500">' + l.date + '</span></div>' +
          '<div class="s2">' + (parts.length ? parts.join(' · ') : 'no sets marked') + '</div></div>';
      }
    }
    html += '</div>';
    app.innerHTML = html;
  }

  /* ---------- exercise ---------- */
  function renderExercise(id) {
    var ex = exById(id);
    if (!ex) { location.hash = '#/'; return; }
    var day = dayById(ex.day);
    var html = topBar('Day ' + ex.day + (day ? ' · ' + day.name : ''));
    html += '<div class="wrap">' +
      '<a class="back" href="#/"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 5l-7 7 7 7"/></svg>Back</a>' +
      '<div class="stage"><canvas id="c"></canvas><div class="loading" id="stageMsg">Loading the 3D model…</div><div class="hint">Drag to spin · pinch to zoom</div></div>' +
      '<div class="seg" id="formSeg"></div>' +
      '<div class="toolrow"><span class="lbl">Speed</span><button data-speed="0.5">0.5×</button><button data-speed="1" aria-pressed="true">1×</button></div>' +
      '<div class="toolrow" id="muscleBtns"><span class="lbl">Highlight a muscle</span></div>' +
      '<div class="exhead"><h1>' + ex.name + '</h1>' +
      '<div class="chips"><span class="chip"><b>' + ex.sets + '</b> sets</span><span class="chip"><b>' + ex.reps + '</b> reps</span>' +
      '<span class="chip">rest <b>' + ex.rest + '</b></span><span class="chip">start <b>' + ex.start + '</b></span></div></div>' +
      '<section><h2>Where you should feel it</h2><div class="pills">' +
      ex.feel.map(function (m) { return '<span class="pill">' + m + '</span>'; }).join('') + '</div></section>' +
      '<section class="do"><h2>Do this</h2><ul class="points">' + ex.good.map(function (g) { return '<li>' + g + '</li>'; }).join('') + '</ul></section>' +
      '<section class="dont"><h2>Not this</h2><ul class="points">' + ex.bad.map(function (b) { return '<li>' + b + '</li>'; }).join('') + '</ul></section>' +
      '<section><h2>On the machine</h2><p class="prose">' + ex.machine + '</p></section>' +
      '<section><h2>Loading it</h2><p class="prose">' + ex.load + '</p></section>' +
      '<section><h2>How to progress</h2><p class="prose">' + ex.progress + '</p></section>' +
      '<section class="photo" id="photoSlot"></section>' +
      '<section><h2>Log this session</h2><div class="logbox" id="logBox"></div></section>' +
      '<p class="credit">3D movement: <a href="https://github.com/cihataykas/talktofit-3d-exercises">TalktoFit 3D Exercises</a> (MIT), gym machines from gym3d (MIT). It is a general guide, not your machine: if the angle differs, trust the machine.</p>' +
      '</div>';
    app.innerHTML = html;

    paintFormSeg(ex);
    paintMuscles(ex);
    paintLog(ex);
    paintPhoto(ex);
    loadModel(ex);

    var speedBtns = app.querySelectorAll('.toolrow [data-speed]');
    for (var i = 0; i < speedBtns.length; i++) {
      speedBtns[i].addEventListener('click', function () {
        var v = parseFloat(this.getAttribute('data-speed'));
        for (var k = 0; k < speedBtns.length; k++) speedBtns[k].removeAttribute('aria-pressed');
        this.setAttribute('aria-pressed', 'true');
        if (player) player.speed = v;
      });
    }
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
    var html = '<span class="lbl">Highlight a muscle</span><button data-mus="0" aria-pressed="true">All</button>';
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
      player = new ExercisePlayer(canvas, { data: CDN, accent: 0x3f5d43, background: null });
    } catch (e) {
      msg.textContent = 'This browser cannot show the 3D model. The written form points below still apply.';
      return;
    }
    player.load(ex.clip, 'male', ex.shares).then(function (ok) {
      if (ok) { msg.style.display = 'none'; }
      else { msg.textContent = 'Could not load the 3D clip.'; }
    }).catch(function () {
      msg.innerHTML = 'Could not load the 3D clip. <a style="color:var(--accent)" href="https://cihataykas.github.io/talktofit-3d-exercises/">Open it on the TalktoFit site</a>.';
    });
  }

  function paintPhoto(ex) {
    var slot = document.getElementById('photoSlot');
    var src = db.photos[ex.id];
    slot.innerHTML = (src ? '<img alt="" src="' + src + '">' : '<div class="ph">No photo</div>') +
      '<div class="txt">Add a photo of your gym\'s machine, so the page matches what you actually stand in front of.' +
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
    var html = '<div class="loghead"><span>Set</span><span style="text-align:center">kg</span><span style="text-align:center">reps</span><span></span></div>';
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
