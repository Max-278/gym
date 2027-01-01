/* Training — dashboard build.
   Data: data.js (plan, diet, 3D clip for each exercise). 3D: player.js (TalktoFit, MIT).
   Everything logged stays on the device, in localStorage. */

(function () {
  'use strict';

  var PLAN = window.PLAN;
  var DIET = window.DIET || null;
  var CDN = 'https://cdn.jsdelivr.net/gh/cihataykas/talktofit-3d-exercises@81c9cb34836166ff67e7ca2572e487a788b3975a/data';
  var ACCENT = 0x1f47b8;
  var KEY = 'gym.v1';
  var THEME_KEY = 'gym.theme';
  var app = document.getElementById('main');
  var side = document.getElementById('side');
  var navEl = document.getElementById('nav');
  var WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var WDS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONF = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var player = null;
  var calMonth = null;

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
  function kg(v) { var n = parseFloat(v); return isNaN(n) ? 0 : n; }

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
    var dow = (now.getDay() + 6) % 7;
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
  /* kg moved today across every logged set */
  function volumeOn(key) {
    var logs = BYDATE[key] || [], v = 0;
    for (var i = 0; i < logs.length; i++) {
      for (var j = 0; j < logs[i].sets.length; j++) {
        var s = logs[i].sets[j];
        if (s.done) v += kg(s.w) * (parseFloat(s.r) || 0);
      }
    }
    return Math.round(v);
  }
  function setsDoneOn(key) {
    var logs = BYDATE[key] || [], n = 0;
    for (var i = 0; i < logs.length; i++) {
      for (var j = 0; j < logs[i].sets.length; j++) if (logs[i].sets[j].done) n++;
    }
    return n;
  }
  function dayProgress(day) {
    var total = 0, done = 0;
    for (var i = 0; i < day.exercises.length; i++) {
      var ex = exById(day.exercises[i]);
      total += setsOf(ex);
      done += doneSets(ex.id);
    }
    return { total: total, done: done, pct: total ? Math.round((done / total) * 100) : 0 };
  }
  function fmtVol(n) { return n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 't' : n + ' kg'; }
  function pl(n, one, many) { return n === 1 ? one : many; }

  /* ---------- theme ---------- */
  function setTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    document.getElementById('themeName').textContent = t === 'dark' ? 'Dark' : 'Light';
    var ic = document.getElementById('themeIcon');
    ic.innerHTML = t === 'dark'
      ? '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>'
      : '<circle cx="12" cy="12" r="4.2"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>';
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#0a0b0d' : '#f4f5f7');
    try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
  }
  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
    if (!saved) saved = (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
    var q = (location.search.match(/theme=(light|dark)/) || [])[1];
    if (q) saved = q;
    setTheme(saved);
  }
  document.getElementById('themeBtn').addEventListener('click', function () {
    setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });

  /* ---------- icons ---------- */
  function icon(name) {
    var p = {
      today: '<circle cx="12" cy="12" r="8.2"/><path d="M12 7.5V12l3 1.8"/>',
      plan: '<path d="M4 7h16M4 12h16M4 17h10"/>',
      calendar: '<rect x="3.5" y="5.5" width="17" height="15" rx="2.5"/><path d="M8 3.5v4M16 3.5v4M3.5 10.5h17"/>',
      diet: '<path d="M4 12h16a8 8 0 0 1-16 0z"/><path d="M9 8.5c0-1.5 1.3-1.8 1.3-3M14 8.5c0-1.5 1.3-1.8 1.3-3"/>',
      dumbbell: '<path d="M6.5 8v8M17.5 8v8M3.5 10v4M20.5 10v4M6.5 12h11"/>',
      flame: '<path d="M12 3.5c3 3.2 5 5.6 5 8.6a5 5 0 0 1-10 0c0-3 2-5.4 5-8.6z"/>',
      trend: '<path d="M4 16.5 9 11l3.5 3.5L20 7"/><path d="M15.5 7H20v4.5"/>',
      layers: '<path d="M12 4 4 8l8 4 8-4-8-4z"/><path d="M4 12.5l8 4 8-4"/>',
      check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
      chevron: '<path d="M9 5l7 7-7 7"/>',
      back: '<path d="M15 5l-7 7 7 7"/>',
      plus: '<path d="M12 5v14M5 12h14"/>',
      clock: '<circle cx="12" cy="12" r="8.2"/><path d="M12 7.5V12l3 1.8"/>',
      target: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3"/>',
      info: '<circle cx="12" cy="12" r="8.2"/><path d="M12 11v5.5M12 7.8v.6"/>'
    };
    return '<svg viewBox="0 0 24 24">' + (p[name] || p.info) + '</svg>';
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

  /* ---------- shared markup ---------- */
  function phead(title, sub, acts) {
    return '<div class="phead"><div><h1>' + title + '</h1>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div>' +
      '<div class="acts">' + (acts || '') + '</div></div>';
  }
  function cardHead(title, linkText, href, right) {
    return '<div class="card-head"><h3>' + title + '</h3>' +
      (right || (linkText ? '<a class="link" href="' + href + '">' + linkText + '</a>' : '')) + '</div>';
  }
  function statCard(label, value, note, cls, ic) {
    return '<div class="stat"><div class="t"><span>' + label + '</span>' + icon(ic || 'info') + '</div>' +
      '<div class="n">' + value + '</div>' +
      (note ? '<div class="note ' + (cls || '') + '">' + note + '</div>' : '') + '</div>';
  }
  function exerciseRow(ex, rightBadge) {
    var done = doneSets(ex.id), total = setsOf(ex);
    var last = lastLog(ex.id);
    var sub = total + ' × ' + ex.reps + ' · start ' + ex.start;
    if (last && last.date < todayKey()) {
      var top = 0;
      for (var i = 0; i < last.sets.length; i++) if (last.sets[i].done && kg(last.sets[i].w) > top) top = kg(last.sets[i].w);
      if (top) sub = total + ' × ' + ex.reps + ' · last ' + top + ' kg';
    }
    if (done) sub += ' · ' + done + ' of ' + total + ' logged';
    var badge = rightBadge;
    if (!badge) {
      if (done >= total) badge = '<span class="badge b-green">Done</span>';
      else if (done) badge = '<span class="badge b-amber">' + done + ' of ' + total + '</span>';
      else badge = '<span class="badge b-grey">' + total + ' sets</span>';
    }
    return '<li><a class="li" href="#/ex/' + ex.id + '">' +
      '<span class="chip">' + icon('dumbbell') + '</span>' +
      '<span class="li-main"><b>' + ex.name + '</b><small>' + sub + '</small></span>' +
      '<span class="li-right">' + badge + '</span>' +
      '</a></li>';
  }
  function activityCard(limit) {
    var keys = Object.keys(BYDATE).sort().reverse().slice(0, limit || 4);
    var html = '<div class="card"><div class="card-head"><h3>Recent activity</h3>' +
      '<span class="live"><i></i>saved</span></div><ul class="act">';
    if (!keys.length) {
      html += '<li><span class="dot b"></span><span class="tx"><b>Nothing logged yet</b><small>Open an exercise and tick your sets</small></span></li>';
    }
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i], logs = BYDATE[k];
      var d = new Date(k + 'T12:00:00');
      var day = dayFor(d);
      var sets = setsDoneOn(k), vol = volumeOn(k);
      html += '<li><span class="dot ' + (i === 0 ? 'g' : 'a') + '"></span><span class="tx">' +
        '<b>' + (day ? day.name : 'Session') + '</b>' +
        '<small>' + WD[d.getDay()].slice(0, 3) + ' ' + d.getDate() + ' ' + MON[d.getMonth()] + ' · ' + sets + ' sets · ' + fmtVol(vol) + '</small></span></li>';
    }
    html += '</ul></div>';
    return html;
  }
  function sideStats(view, day) {
    if (view === 'ex') return '';
    return '<div class="stats">' + statsInner(view, day) + '</div>';
  }
  function mobileStats(view, day) {
    if (view === 'ex') return '';
    return '<div class="stats mobile-stats">' + statsInner(view, day) + '</div>';
  }
  function statsInner(view, day) {
    var today = new Date();
    var s = '';
    if (view === 'today' && day) {
      var p = dayProgress(day);
      s += statCard('Streak', streak(), pl(streak(), 'session', 'sessions') + ' in a row', streak() ? 'good' : '', 'flame');
      s += statCard('This week', sessionsThisWeek(), 'of 4 planned', '', 'layers');
      var setsToday = setsDoneOn(todayKey());
      s += statCard('Sets today', setsToday + '<small>/' + p.total + '</small>', p.total ? Math.round((setsToday / p.total) * 100) + '% of the session' : 'rest day', '', 'check');
      s += statCard('Volume', fmtVol(volumeOn(todayKey())), 'moved today', '', 'trend');
    } else if (view === 'today' && !day) {
      var nx = nextDay();
      s += statCard('Streak', streak(), pl(streak(), 'session', 'sessions') + ' in a row', streak() ? 'good' : '', 'flame');
      s += statCard('This week', sessionsThisWeek(), 'of 4 planned', '', 'layers');
      s += statCard('Last session', lastSessionText() ? lastSessionText().when : 'none', lastSessionText() ? lastSessionText().name : 'nothing logged', '', 'clock');
      s += statCard('Next up', nx ? (nx.inDays === 1 ? 'Tomorrow' : nx.inDays + 'd') : '—', nx ? nx.day.name : '', '', 'target');
    } else {
      s += statCard('Sessions', sessionsThisMonth(today.getFullYear(), today.getMonth()), 'in ' + MONF[today.getMonth()], '', 'layers');
      s += statCard('This week', sessionsThisWeek(), 'of 4 planned', '', 'check');
      s += statCard('Streak', streak(), pl(streak(), 'session', 'sessions') + ' in a row', streak() ? 'good' : '', 'flame');
      s += statCard('Volume', fmtVol(volumeOn(todayKey())), 'today', '', 'trend');
    }
    return s;
  }
  function lastSessionText() {
    var keys = Object.keys(BYDATE).sort();
    if (!keys.length) return null;
    var k = keys[keys.length - 1];
    var logs = BYDATE[k];
    var day = dayFor(new Date(k + 'T12:00:00'));
    var n = setsDoneOn(k);
    var d = new Date(k + 'T12:00:00');
    var days = Math.round((new Date(todayKey() + 'T12:00:00') - d) / 86400000);
    return {
      name: day ? day.name : 'Session',
      detail: logs.length + ' exercises · ' + n + ' sets',
      when: days === 0 ? 'today' : days === 1 ? 'yesterday' : days + ' days ago'
    };
  }

  /* ---------- nav ---------- */
  function paintNav(view, day) {
    var items = [
      { id: 'today', label: 'Today', href: '#/', icon: 'today', count: day ? (dayProgress(day).total - dayProgress(day).done) : '' },
      { id: 'plan', label: 'Plan', href: '#/plan', icon: 'plan', count: PLAN.days.length },
      { id: 'calendar', label: 'Calendar', href: '#/calendar', icon: 'calendar', count: sessionsThisMonth(new Date().getFullYear(), new Date().getMonth()) },
      { id: 'diet', label: 'Diet', href: '#/diet', icon: 'diet', count: '' }
    ];
    var html = '<div class="navsec">Train</div>';
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      html += '<a class="navitem" href="' + it.href + '"' + (view === it.id || (view === 'ex' && it.id === 'today') ? ' aria-current="page"' : '') + '>' +
        icon(it.icon) + '<span>' + it.label + '</span>' + (it.count !== '' && it.count ? '<em>' + it.count + '</em>' : '') + '</a>';
    }
    navEl.innerHTML = html;

    var startBtn = document.getElementById('startBtn');
    var title = document.getElementById('startTitle');
    var note = document.getElementById('startNote');
    if (day) {
      var p = dayProgress(day);
      title.textContent = day.name;
      note.textContent = p.done ? p.done + ' of ' + p.total + ' sets logged.' : 'Today at ' + day.time + ' · ' + day.exercises.length + ' exercises.';
      startBtn.textContent = p.done ? 'Continue session' : 'Start session';
      startBtn.onclick = function () { openNextExercise(day); };
    } else {
      var nx = nextDay();
      title.textContent = 'Rest day';
      note.textContent = nx ? nx.day.name + ' ' + (nx.inDays === 1 ? 'tomorrow' : 'in ' + nx.inDays + ' days') + ' · ' + nx.day.time : 'Two rest days a week are part of the plan.';
      startBtn.textContent = nx ? 'Preview next' : 'Open plan';
      startBtn.onclick = function () { location.hash = nx ? '#/ex/' + nx.day.exercises[0] : '#/plan'; };
    }
  }
  function openNextExercise(day) {
    for (var i = 0; i < day.exercises.length; i++) {
      var ex = exById(day.exercises[i]);
      if (doneSets(ex.id) < setsOf(ex)) { location.hash = '#/ex/' + ex.id; return; }
    }
    location.hash = '#/ex/' + day.exercises[0];
  }

  function render() {
    teardown();
    var r = route();
    var day = todayDay();
    paintNav(r.view, day);
    window.scrollTo(0, 0);
    if (r.view === 'ex') return renderExercise(r.id);
    if (r.view === 'plan') return renderPlan(day);
    if (r.view === 'calendar') return renderCalendar();
    if (r.view === 'diet') return renderDiet();
    return renderToday(day);
  }

  /* ---------- today ---------- */
  function heroChart(day) {
    /* three views of the same data: the session itself, the week, the month */
    var now = new Date();
    if (heroView === 'week') {
      var dow = (now.getDay() + 6) % 7;
      var monday = new Date(now.getTime());
      monday.setDate(monday.getDate() - dow);
      var bars = '';
      for (var i = 0; i < 7; i++) {
        var d = new Date(monday.getTime());
        d.setDate(d.getDate() + i);
        var k = keyOf(d);
        var plan = plannedOn(d);
        var done = trainedOn(k);
        var ghost = plan ? 100 : 6;
        var hgt = done ? 100 : 0;
        bars += '<div class="bar' + (k === todayKey() ? ' today' : '') + '"><div class="track">' +
          '<i class="ghost" style="height:' + ghost + '%"></i>' +
          (hgt ? '<i class="fill" style="height:' + hgt + '%"></i>' : '') +
          '</div><span class="bl">' + WDS[i] + '</span></div>';
      }
      return bars;
    }
    if (heroView === 'month') {
      var y = now.getFullYear(), m = now.getMonth();
      var daysIn = new Date(y, m + 1, 0).getDate();
      var buckets = Math.ceil(daysIn / 7), bars2 = '';
      for (var b = 0; b < buckets; b++) {
        var trained = 0, planned = 0;
        for (var dd = b * 7 + 1; dd <= Math.min(daysIn, (b + 1) * 7); dd++) {
          var dt = new Date(y, m, dd);
          if (plannedOn(dt)) planned++;
          if (trainedOn(keyOf(dt))) trained++;
        }
        var hgt2 = planned ? Math.round((trained / planned) * 100) : 0;
        bars2 += '<div class="bar"><div class="track">' +
          '<i class="ghost" style="height:' + (planned ? 100 : 6) + '%"></i>' +
          (hgt2 ? '<i class="fill" style="height:' + hgt2 + '%"></i>' : '') +
          '</div><span class="bl">' + (b * 7 + 1) + '–' + Math.min(daysIn, (b + 1) * 7) + '</span></div>';
      }
      return bars2;
    }
    if (!day) {
      /* rest day: show the week so the panel is never empty */
      var dow2 = (now.getDay() + 6) % 7;
      var mon2 = new Date(now.getTime());
      mon2.setDate(mon2.getDate() - dow2);
      var bars3 = '';
      for (var j = 0; j < 7; j++) {
        var d2 = new Date(mon2.getTime());
        d2.setDate(d2.getDate() + j);
        var k2 = keyOf(d2), plan2 = plannedOn(d2), done2 = trainedOn(k2);
        bars3 += '<div class="bar' + (k2 === todayKey() ? ' today' : '') + '"><div class="track">' +
          '<i class="ghost" style="height:' + (plan2 ? 100 : 6) + '%"></i>' +
          (done2 ? '<i class="fill" style="height:100%"></i>' : '') +
          '</div><span class="bl">' + WDS[j] + '</span></div>';
      }
      return bars3;
    }
    var out = '';
    for (var e = 0; e < day.exercises.length; e++) {
      var ex = exById(day.exercises[e]);
      var total = setsOf(ex), dn = doneSets(ex.id);
      var hgt3 = total ? Math.round((dn / total) * 100) : 0;
      var label = ex.name.split(' ')[0];
      out += '<div class="bar"><div class="track"><i class="ghost" style="height:100%"></i>' +
        (hgt3 ? '<i class="fill" style="height:' + hgt3 + '%"></i>' : '') +
        '</div><span class="bl">' + label + '</span></div>';
    }
    return out;
  }
  var heroView = 'session';

  function heroBlock(day) {
    var now = new Date();
    var big, sub, label;
    if (heroView === 'week') {
      var n = sessionsThisWeek();
      label = 'Sessions this week';
      big = n + '<small>/4</small>';
      sub = 'Monday to today · ' + fmtVol(volumeOn(todayKey())) + ' moved today';
    } else if (heroView === 'month') {
      label = 'Sessions in ' + MONF[now.getMonth()];
      big = String(sessionsThisMonth(now.getFullYear(), now.getMonth()));
      sub = 'Planned four a week · ' + streak() + ' in a row';
    } else if (day) {
      var p = dayProgress(day);
      label = 'Session progress';
      big = p.done + '<small>/' + p.total + ' sets</small>';
      sub = day.name + ' · ' + day.time + ' · ' + day.exercises.length + ' exercises';
    } else {
      label = 'Rest day';
      big = '0<small> sets</small>';
      sub = 'Two rest days a week are part of the plan';
    }
    return '<section class="hero">' +
      '<div class="hero-top"><div><div class="hero-label">' + label + '</div>' +
      '<div class="hero-num num">' + big + '</div><div class="hero-sub">' + sub + '</div></div>' +
      '<div class="seg" id="heroSeg">' +
      '<button data-v="session"' + (heroView === 'session' ? ' aria-pressed="true"' : '') + '>Session</button>' +
      '<button data-v="week"' + (heroView === 'week' ? ' aria-pressed="true"' : '') + '>Week</button>' +
      '<button data-v="month"' + (heroView === 'month' ? ' aria-pressed="true"' : '') + '>Month</button>' +
      '</div></div>' +
      '<div class="hero-chart">' + heroChart(day) + '</div>' +
      '<div class="hero-foot"><span><i class="d1"></i>Logged</span><span><i class="d2"></i>Planned</span></div>' +
      '</section>';
  }

  function renderToday(day) {
    var now = new Date();
    var dateLine = WD[now.getDay()] + ' ' + now.getDate() + ' ' + MON[now.getMonth()];
    var html = phead(day ? day.name : 'Rest day', dateLine + (day ? ' · ' + day.time + ' · ' + day.exercises.length + ' exercises' : ' · next session ' + (nextDay() ? nextDay().day.wd : '—')),
      '<button class="btn" id="headStart">' + (day ? (dayProgress(day).done ? 'Continue' : 'Start session') : 'Open plan') + icon('plus') + '</button>');
    html += mobileStats('today', day);
    html += heroBlock(day);

    if (day) {
      html += '<div class="card" style="margin-top:var(--s4)">' + cardHead('Exercises', 'Full plan', '#/plan') +
        '<ul class="list">';
      for (var i = 0; i < day.exercises.length; i++) html += exerciseRow(exById(day.exercises[i]));
      html += '</ul></div>';
      html += '<p class="credit">10 minutes of warm-up before the first lift, and the first set of every exercise is an easy one. Finish with 15 minutes on the treadmill, speed 4.0, incline 15.</p>';
    } else {
      var nx = nextDay();
      var last = lastSessionText();
      if (nx) {
        html += '<div class="card" style="margin-top:var(--s4)">' + cardHead('Next session', 'View plan', '#/plan',
          '<span class="badge b-blue">' + nx.day.wd + ' · ' + nx.day.time + '</span>') +
          '<ul class="list">';
        for (var j = 0; j < nx.day.exercises.length; j++) {
          var ex = exById(nx.day.exercises[j]);
          html += '<li><a class="li" href="#/ex/' + ex.id + '"><span class="chip">' + icon('dumbbell') + '</span>' +
            '<span class="li-main"><b>' + ex.name + '</b><small>' + ex.sets + ' × ' + ex.reps + ' · start ' + ex.start + '</small></span></a></li>';
        }
        html += '</ul></div>';
      }
      if (last) {
        html += '<div class="card">' + cardHead('Last session') +
          '<div class="card-body"><div style="display:flex;justify-content:space-between;gap:var(--s3);align-items:baseline">' +
          '<b style="font-size:14px">' + last.name + '</b><span class="li-date">' + last.when + '</span></div>' +
          '<div class="hint" style="margin-top:4px">' + last.detail + ' · ' + fmtVol(volumeOn(Object.keys(BYDATE).sort().pop())) + '</div></div></div>';
      }
      html += '<p class="credit">Two rest days a week are part of the plan. Walk, eat, sleep. The form guides are on the Plan tab if you want a head start.</p>';
    }
    app.innerHTML = html;

    var seg = document.getElementById('heroSeg');
    var btns = seg.querySelectorAll('button');
    for (var b = 0; b < btns.length; b++) {
      btns[b].addEventListener('click', function () {
        heroView = this.getAttribute('data-v');
        render();
      });
    }
    var hs = document.getElementById('headStart');
    if (hs) hs.addEventListener('click', function () {
      if (day) openNextExercise(day);
      else location.hash = '#/plan';
    });

    side.innerHTML = sideStats('today', day) + activityCard(5);
  }

  /* ---------- plan ---------- */
  function renderPlan(day) {
    var html = phead('Plan', 'Legs Mon · chest Tue · back Thu · shoulders and arms Fri · core and run Sat',
      '<button class="btn ghost" id="planToday">Today</button>');
    for (var i = 0; i < PLAN.days.length; i++) {
      var d = PLAN.days[i];
      var isToday = day && day.id === d.id;
      var right = isToday ? '<span class="badge b-blue">Today</span>' : (d.id === 5 ? '<span class="badge b-grey">Optional</span>' : '');
      html += '<div class="card">' + cardHead(d.name, null, null, right) +
        '<div style="padding:2px var(--s4) 0"><div class="hint">' + d.wd + ' · ' + d.time + ' · ' + d.exercises.length + ' exercises</div></div>' +
        '<ul class="list" style="margin-top:var(--s3)">';
      for (var j = 0; j < d.exercises.length; j++) {
        var ex = exById(d.exercises[j]);
        html += '<li><a class="li" href="#/ex/' + ex.id + '"><span class="chip">' + icon('dumbbell') + '</span>' +
          '<span class="li-main"><b>' + ex.name + '</b><small>' + (ex.feel || []).join(', ') + '</small></span>' +
          '<span class="li-right"><span class="li-date">' + ex.sets + ' × ' + ex.reps + '</span></span></a></li>';
      }
      html += '</ul></div>';
    }
    html += '<p class="credit">Days are fixed. Saturday core and the easy run is the optional one.</p>';
    app.innerHTML = html;
    document.getElementById('planToday').addEventListener('click', function () { location.hash = '#/'; });
    side.innerHTML = sideStats('plan', day) + activityCard(4);
  }

  /* ---------- calendar ---------- */
  function renderCalendar() {
    var now = new Date();
    if (!calMonth) calMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    var y = calMonth.getFullYear(), m = calMonth.getMonth();
    var first = new Date(y, m, 1);
    var lead = (first.getDay() + 6) % 7;
    var daysInMonth = new Date(y, m + 1, 0).getDate();
    var isThisMonth = (y === now.getFullYear() && m === now.getMonth());
    var monthSessions = sessionsThisMonth(y, m);

    var html = phead('Calendar', 'Sessions you have logged, and what is still ahead',
      '<span class="badge b-blue">' + monthSessions + ' ' + pl(monthSessions, 'session', 'sessions') + ' in ' + MONF[m] + '</span>');

    html += mobileStats('calendar', todayDay());
    html += '<div class="card">' +
      '<div class="calhead"><div class="m">' + MONF[m] + ' ' + y + '</div><div class="calnavs">' +
      '<button id="calPrev" aria-label="Previous month">' + icon('back') + '</button>' +
      '<button id="calNext" aria-label="Next month"' + (isThisMonth ? ' disabled' : '') + '>' + icon('chevron') + '</button>' +
      '</div></div>';
    html += '<div class="caldow">';
    for (var w = 0; w < 7; w++) html += '<div>' + WDS[w] + '</div>';
    html += '</div><div class="calgrid">';
    for (var b = 0; b < lead; b++) html += '<div class="calcell blank"><span class="d">0</span></div>';
    for (var dd = 1; dd <= daysInMonth; dd++) {
      var dt = new Date(y, m, dd);
      var k = keyOf(dt);
      var cls = 'calcell';
      if (plannedOn(dt)) cls += ' planned';
      if (trainedOn(k)) cls += ' done';
      if (k === todayKey()) cls += ' today';
      html += '<div class="' + cls + '"><span class="d">' + dd + '</span></div>';
    }
    html += '</div><div class="calleg"><span><i class="a"></i>Trained</span><span><i class="b"></i>Planned</span></div></div>';

    var keys = Object.keys(BYDATE).sort().reverse();
    html += '<div class="card">' + cardHead('History', null, null, '<span class="li-date">' + keys.length + ' logged</span>');
    if (!keys.length) {
      html += '<div class="card-body"><p class="hint">Nothing logged yet. Open an exercise, put your weight in and tick each set.</p></div>';
    } else {
      for (var i = 0; i < keys.length; i++) {
        var dk = keys[i], logs = BYDATE[dk];
        var dObj = new Date(dk + 'T12:00:00');
        var dayPlan = dayFor(dObj);
        var setCount = setsDoneOn(dk);
        html += '<div class="sess"><button class="s1"><b>' + (dayPlan ? dayPlan.name : 'Session') + '</b>' +
          '<span class="d">' + WD[dObj.getDay()].slice(0, 3) + ' ' + dObj.getDate() + ' ' + MON[dObj.getMonth()] + ' · ' + setCount + ' sets · ' + fmtVol(volumeOn(dk)) + '</span></button>' +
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
    }
    html += '</div>';
    app.innerHTML = html;

    document.getElementById('calPrev').addEventListener('click', function () { calMonth = new Date(y, m - 1, 1); render(); });
    var next = document.getElementById('calNext');
    if (next && !isThisMonth) next.addEventListener('click', function () { calMonth = new Date(y, m + 1, 1); render(); });
    var sess = app.querySelectorAll('.sess .s1');
    for (var q = 0; q < sess.length; q++) {
      sess[q].addEventListener('click', function () { this.parentNode.classList.toggle('open'); });
    }
    side.innerHTML = sideStats('calendar', todayDay()) + activityCard(4);
  }

  /* ---------- diet ---------- */
  function renderDiet() {
    if (!DIET) {
      app.innerHTML = phead('Diet', 'The diet data did not load') + '<div class="card pad"><p class="hint">data.js did not load. Check your connection and reload.</p></div>';
      side.innerHTML = activityCard(5);
      return;
    }
    var h = DIET.headline;
    var html = phead('Diet', 'Two meals a day, built around your chicken and rice prep');

    html += '<div class="stats" style="grid-template-columns:repeat(3,1fr)">' +
      statCard('Meals a day', h.meals, 'batch cooked', '', 'diet') +
      statCard('Protein', h.protein, 'a day', 'good', 'target') +
      statCard('Cost', h.cost, 'a week', '', 'trend') + '</div>';

    html += '<div class="card" style="margin-top:var(--s4)">' + cardHead(DIET.chicken.title, null, null, '<span class="badge b-grey">Chicken</span>') +
      '<div style="padding:2px var(--s4) 0"><div class="hint">' + DIET.chicken.hint + '</div></div><div class="card-body">';
    for (var i = 0; i < DIET.chicken.meals.length; i++) {
      var m = DIET.chicken.meals[i];
      html += '<div class="meal"><div class="top"><b>' + m.name + '</b><span class="t">' + m.time + '</span></div><ul>';
      for (var j = 0; j < m.items.length; j++) html += '<li>' + m.items[j] + '</li>';
      html += '</ul>' + (m.macro ? '<div class="macro">' + m.macro + '</div>' : '') + '</div>';
    }
    html += '</div></div>';

    html += '<div class="card">' + cardHead(DIET.veg.title, null, null, '<span class="badge b-grey">Veg</span>') +
      '<div style="padding:2px var(--s4) 0"><div class="hint">' + DIET.veg.hint + '</div></div>' +
      '<div class="card-body"><table class="table"><tr><th>Food</th><th>Protein</th><th>kcal</th></tr>';
    for (var v = 0; v < DIET.veg.rows.length; v++) {
      var r = DIET.veg.rows[v];
      html += '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td><td>' + r[2] + '</td></tr>';
    }
    html += '<tr class="tot"><td>' + DIET.veg.total[0] + '</td><td>' + DIET.veg.total[1] + '</td><td>' + DIET.veg.total[2] + '</td></tr></table>' +
      '<p class="note" style="margin-top:var(--s3)">' + DIET.veg.note + '</p></div></div>';

    html += '<div class="card">' + cardHead(DIET.batch.title) +
      '<div style="padding:2px var(--s4) 0"><div class="hint">' + DIET.batch.hint + '</div></div>' +
      '<div class="card-body"><ol class="steps">';
    for (var b = 0; b < DIET.batch.steps.length; b++) html += '<li><span class="n">' + (b + 1) + '</span>' + DIET.batch.steps[b] + '</li>';
    html += '</ol></div></div>';

    html += '<div class="card">' + cardHead('Supplements') + '<ul class="list">';
    for (var s = 0; s < DIET.supps.length; s++) {
      var sp = DIET.supps[s];
      html += '<li><div class="li"><span class="chip">' + icon('target') + '</span>' +
        '<span class="li-main"><b>' + sp.name + '</b><small>' + sp.note + '</small></span>' +
        '<span class="li-right"><span class="badge b-blue">' + sp.dose + '</span></span></div></li>';
    }
    html += '</ul></div>';

    html += '<div class="card">' + cardHead('Weekly shop') +
      '<div style="padding:2px var(--s4) 0"><div class="hint">' + DIET.shop.hint + '</div></div>' +
      '<div class="card-body"><table class="table"><tr><th>Item</th><th>Week</th><th>Tight</th></tr>';
    for (var p = 0; p < DIET.shop.rows.length; p++) {
      var row = DIET.shop.rows[p];
      html += '<tr><td>' + row[0] + '</td><td>' + row[1] + '</td><td>' + row[2] + '</td></tr>';
    }
    html += '<tr class="tot"><td>Total</td><td>' + DIET.shop.total[0] + '</td><td>' + DIET.shop.total[1] + '</td></tr></table>' +
      '<p class="note" style="margin-top:var(--s3)">' + DIET.shop.note + '</p></div></div>';

    html += '<p class="credit">From your diet plan of 28 December. Prices are what the shops charge for those packs, checked that week. Not medical advice: tell the GP about the creatine when you get your bloods redone.</p>';
    app.innerHTML = html;
    side.innerHTML = activityCard(5);
  }

  /* ---------- exercise ---------- */
  function renderExercise(id) {
    var ex = exById(id);
    if (!ex) { location.hash = '#/'; return; }
    var day = dayById(ex.day);
    var total = setsOf(ex), done = doneSets(ex.id);
    var html = '<a class="link" href="#/" style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:var(--ink-3);font-weight:500;margin-bottom:var(--s3)">' +
      '<svg viewBox="0 0 24 24" style="width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M15 5l-7 7 7 7"/></svg>Today</a>' +
      phead(ex.name, (day ? day.name + ' · ' + day.wd + ' · ' : '') + ex.sets + ' × ' + ex.reps + ' · rest ' + ex.rest,
        '<span class="badge ' + (done >= total ? 'b-green' : done ? 'b-amber' : 'b-grey') + '">' + done + ' of ' + total + ' sets</span>');

    html += '<div class="exgrid">';

    /* left column: the 3D stage and the log */
    html += '<div class="stack">';
    html += '<div class="card"><div class="stage"><canvas id="c"></canvas>' +
      '<div class="loading" id="stageMsg">Loading the 3D model</div>' +
      '<div class="hint2">Drag to spin · pinch to zoom</div></div>' +
      '<div class="card-body opts">' +
      '<div><div class="optlabel">Form</div><div class="optrow" id="formSeg"></div></div>' +
      '<div><div class="optlabel">Speed</div><div class="optrow" id="speedRow"><button data-speed="0.5">0.5×</button><button data-speed="1" aria-pressed="true">1×</button></div></div>' +
      '<div><div class="optlabel">Highlight a muscle</div><div class="optrow" id="muscleBtns"></div></div>' +
      '</div></div>';

    html += '<div class="card">' + cardHead('Log this session', null, null, '<span class="li-date" id="logVol"></span>') +
      '<div id="logBox"></div></div>';
    html += '</div>';

    /* right column: the numbers and the coaching */
    html += '<div class="stack">';
    html += '<div class="kv">' +
      '<div class="k"><span>Sets</span><b>' + ex.sets + '</b></div>' +
      '<div class="k"><span>Reps</span><b>' + ex.reps + '</b></div>' +
      '<div class="k"><span>Rest</span><b>' + ex.rest + '</b></div>' +
      '<div class="k"><span>Start</span><b style="font-size:13px">' + ex.start + '</b></div>' +
      '</div>';

    html += '<div class="card">' + cardHead('Do this') +
      '<div class="card-body"><ul class="marks good">' +
      ex.good.map(function (g) { return '<li><span class="m">✓</span>' + g + '</li>'; }).join('') + '</ul></div></div>';

    html += '<div class="card">' + cardHead('Not this') +
      '<div class="card-body"><ul class="marks bad">' +
      ex.bad.map(function (b) { return '<li><span class="m">✕</span>' + b + '</li>'; }).join('') + '</ul></div></div>';

    html += '<div class="card">' + cardHead('On the machine') + '<div class="card-body">' +
      '<p class="bodytext">' + ex.machine + '</p>' +
      '<div class="divider"></div>' +
      '<div class="optlabel">Loading it</div><p class="bodytext">' + ex.load + '</p>' +
      '<div class="divider"></div>' +
      '<div class="optlabel">How to progress</div><p class="bodytext">' + ex.progress + '</p>' +
      '</div></div>';
    html += '</div></div>';

    html += '<p class="credit">3D movement: <a href="https://github.com/cihataykas/talktofit-3d-exercises">TalktoFit 3D Exercises</a> (MIT), gym machines from gym3d (MIT). A general guide, not your machine: if the angle differs, trust the machine.</p>';
    app.innerHTML = html;

    /* side rail */
    side.innerHTML = '<div class="card">' + cardHead('Where you should feel it') +
      '<div class="card-body" style="display:flex;flex-wrap:wrap;gap:6px">' +
      (ex.feel || []).map(function (m) { return '<span class="badge b-blue">' + m + '</span>'; }).join('') +
      '</div></div>' +
      '<div class="card">' + cardHead('Your gym\'s machine') + '<div class="photo" id="photoSlot"></div></div>' +
      lastTimeCard(ex);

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
  }

  function lastTimeCard(ex) {
    var last = lastLog(ex.id);
    if (!last) return '';
    var parts = [];
    for (var i = 0; i < last.sets.length; i++) {
      var s = last.sets[i];
      if (s.done) parts.push((s.w || 'bw') + ' kg × ' + s.r);
    }
    if (!parts.length) return '';
    return '<div class="card">' + cardHead('Last time', null, null, '<span class="li-date">' + last.date + '</span>') +
      '<div class="card-body"><p class="hint" style="font-variant-numeric:tabular-nums">' + parts.join(' · ') + '</p></div></div>';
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
        else player.compare({ id: ex.mistakes[parseInt(m, 10)].id, region: ex.mistakes[parseInt(m, 10)].region });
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
      msg.textContent = 'This browser cannot show the 3D model. The written form points beside it still apply.';
      return;
    }
    player.load(ex.clip, 'male', ex.shares).then(function (ok) {
      if (ok) {
        msg.style.display = 'none';
        try { player.camera.fov = 7.2; player.camera.updateProjectionMatrix(); } catch (e) {}
      } else { msg.textContent = 'Could not load the 3D clip.'; }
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
        '<button data-tick="' + j + '" aria-label="Mark set done">' + icon('check') + '</button>' +
        '</div>';
    }
    if (last && last.date < todayKey()) {
      var parts = [];
      for (var k = 0; k < last.sets.length; k++) if (last.sets[k].done) parts.push((last.sets[k].w || 'bw') + ' kg × ' + last.sets[k].r);
      if (parts.length) html += '<div class="lastline">Last time (' + last.date + '): ' + parts.join(' · ') + '</div>';
    }
    box.innerHTML = html;
    paintLogVol(ex, log);

    var rows = box.querySelectorAll('.logrow');
    for (var a = 0; a < rows.length; a++) {
      (function (row, idx) {
        var inputs = row.querySelectorAll('input');
        for (var b = 0; b < inputs.length; b++) {
          inputs[b].addEventListener('input', function () {
            log.sets[idx][this.getAttribute('data-f')] = this.value;
            save();
            paintLogVol(ex, log);
          });
        }
        row.querySelector('button').addEventListener('click', function () {
          var st = log.sets[idx];
          st.done = !st.done;
          save();
          row.classList.toggle('done', st.done);
          if (st.done) startRest(restSeconds(ex));
          paintLogVol(ex, log);
        });
      })(rows[a], a);
    }
  }

  function paintLogVol(ex, log) {
    var v = 0, n = 0;
    for (var i = 0; i < log.sets.length; i++) {
      if (log.sets[i].done) { v += kg(log.sets[i].w) * (parseFloat(log.sets[i].r) || 0); n++; }
    }
    var el = document.getElementById('logVol');
    if (el) el.textContent = n ? fmtVol(Math.round(v)) + ' moved' : '';
  }

  /* ---------- boot ---------- */
  initTheme();
  render();
})();
