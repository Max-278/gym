/* Training — dashboard build.
   Sessions can be done on any day; the site follows what you actually did.
   Plan and diet: data.js. 3D: player.js (TalktoFit 3D Exercises, MIT).
   Everything logged stays on this device, in localStorage. */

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
  var ROT = (PLAN && PLAN.rotation) || [1, 2, 3, 4, 5];
  var player = null, calMonth = null, heroView = 'session', addPanel = false, clock = null, showRemoved = false;

  /* ---------- storage ---------- */
  function readDb() {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) { d = null; }
    if (!d || typeof d !== 'object') d = {};
    if (!d.logs) d.logs = {};
    if (!d.photos) d.photos = {};
    if (!d.sessions) d.sessions = {};
    if (!d.pick) d.pick = {};
    if (!('active' in d)) d.active = null;
    if (!d.ui || typeof d.ui !== 'object') d.ui = {};
    if (!d.settings || typeof d.settings !== 'object') d.settings = {};
    return d;
  }
  var db = readDb();
  var _by = null;
  function save() {
    _by = null;
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* full or private mode */ }
  }
  function cfg() {
    var s = db.settings;
    return {
      weekly: s.weekly || 4,
      runMin: s.runMin || (PLAN.run ? PLAN.run.min : 15),
      runSpeed: s.runSpeed || (PLAN.run ? PLAN.run.speed : 4),
      runIncline: s.runIncline || (PLAN.run ? PLAN.run.incline : 15),
      runBlocks: (s.runBlocks && s.runBlocks.length) ? s.runBlocks : [{
        min: s.runMin || (PLAN.run ? PLAN.run.min : 15),
        speed: s.runSpeed || (PLAN.run ? PLAN.run.speed : 4),
        incline: s.runIncline || (PLAN.run ? PLAN.run.incline : 15)
      }],
      warmup: s.warmup !== false,
      armsNudge: s.armsNudge !== false,
      rest: typeof s.rest === 'number' ? s.rest : 0
    };
  }
  function setCfg(k, v) { db.settings[k] = v; save(); }

  /* ---------- dates ---------- */
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function keyOf(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  /* The day rolls over at 4am, so a session that starts at 11pm and finishes
     after midnight still belongs to the evening it started. */
  function todayKey() { return keyOf(new Date(Date.now() - 4 * 3600 * 1000)); }
  function dateOfKey(k) { return new Date(k + 'T12:00:00'); }
  function dayDiff(a, b) { return Math.round((dateOfKey(a) - dateOfKey(b)) / 86400000); }

  /* A started session stays active until it is finished, whatever the clock does. */
  function activeRec() {
    var a = db.active;
    if (!a || !a.key || !a.day) return null;
    var rec = db.sessions[a.key];
    if (!rec || rec.done) return null;
    return { key: a.key, day: a.day, rec: rec };
  }
  function activeKey() { var a = activeRec(); return a ? a.key : todayKey(); }
  function lastDoneDayId() {
    var keys = Object.keys(db.sessions).sort();
    for (var i = keys.length - 1; i >= 0; i--) {
      var s = db.sessions[keys[i]];
      if (s && s.done && s.day) return s.day;
    }
    var k = lastTrainedKey();
    return k ? loggedDayOn(k) : null;
  }
  function cycleDayId() {
    var last = lastDoneDayId();
    if (!last) return ROT[0];
    var i = ROT.indexOf(last);
    if (i < 0) return ROT[0];
    return ROT[(i + 1) % ROT.length];
  }
  function startActive(dayId) {
    var a = activeRec();
    if (a) return a;
    var key = todayKey();
    var rec = ensureSession(key);
    rec.day = dayId || cycleDayId();
    rec.started = Date.now();
    db.active = { key: key, day: rec.day };
    save();
    return { key: key, day: rec.day, rec: rec };
  }
  function finishSession() {
    var a = activeRec();
    if (!a) return;
    if (a.rec.startedAt && !a.rec.endedAt) a.rec.endedAt = Date.now();
    if (a.rec.startedAt && a.rec.endedAt) a.rec.minutes = Math.max(1, Math.round((a.rec.endedAt - a.rec.startedAt) / 60000));
    a.rec.done = true;
    a.rec.finished = Date.now();
    db.active = null;
    save();
    render();
  }
  function startClock(rec) {
    if (!rec.startedAt) rec.startedAt = Date.now();
    if (rec.endedAt) rec.endedAt = 0;
    save();
  }
  function elapsedText(rec) {
    if (!rec || !rec.startedAt) return '';
    var end = rec.endedAt || Date.now();
    var mins = Math.floor((end - rec.startedAt) / 60000);
    var hrs = Math.floor(mins / 60);
    return (hrs ? hrs + 'h ' : '') + (mins % 60) + ' min';
  }
  function tickClock() {
    var el = document.getElementById('sessClock');
    if (!el) return;
    var a = activeRec();
    if (!a || !a.rec.startedAt) { el.textContent = ''; return; }
    var end = a.rec.endedAt || Date.now();
    var secs = Math.floor((end - a.rec.startedAt) / 1000);
    var h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60), sec = secs % 60;
    el.textContent = (h ? h + ':' + pad(m) : m) + ':' + pad(sec);
  }

  /* ---------- plan lookups ---------- */
  function exById(id) {
    for (var i = 0; i < PLAN.exercises.length; i++) if (PLAN.exercises[i].id === id) return PLAN.exercises[i];
    return null;
  }
  function dayById(id) {
    for (var i = 0; i < PLAN.days.length; i++) if (PLAN.days[i].id === id) return PLAN.days[i];
    return null;
  }
  function setsOf(ex) { return parseInt(ex.sets, 10) || 4; }
  function restSeconds(ex) {
    var c = cfg().rest;
    if (c) return c;
    var m = String(ex.rest).match(/(\d+)/);
    return m ? parseInt(m[1], 10) : 60;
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
  function bydate() { if (!_by) _by = logsByDate(); return _by; }
  function sessionRec(key) { return db.sessions[key] || null; }
  function ensureSession(key) {
    if (!db.sessions[key]) db.sessions[key] = {};
    return db.sessions[key];
  }
  function runOn(key) {
    var s = sessionRec(key);
    return (s && s.run && s.run.done) ? s.run : null;
  }
  function trainedOn(key) { return Boolean(bydate()[key]) || Boolean(runOn(key)); }
  /* Two records can exist for one visit: a session started at 00:30 was keyed by the
     calendar date before the 4am rule, and its logs may sit on the key either side.
     Normalise every key to the visit it belongs to so nothing is counted twice. */
  function visitKeyFor(key) {
    var s = db.sessions[key];
    var t = s && (s.startedAt || s.started);
    if (!t) return key;
    return keyOf(new Date(t - 4 * 3600 * 1000));
  }
  function trainedVisits() {
    var out = {}, keys = Object.keys(db.sessions).concat(Object.keys(bydate()));
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (!trainedOn(k)) continue;
      out[visitKeyFor(k)] = true;
    }
    return out;
  }
  function loggedDayOn(key) {
    var s = sessionRec(key);
    if (s && s.day) return s.day;
    var logs = bydate()[key];
    if (!logs || !logs.length) return null;
    for (var i = 0; i < logs.length; i++) {
      var ex = exById(logs[i].ex);
      if (ex && ex.day) return ex.day;
    }
    return null;
  }
  function lastTrainedKey() {
    var visits = trainedVisits();
    var keys = Object.keys(visits).sort();
    for (var i = keys.length - 1; i >= 0; i--) {
      var vk = keys[i];
      // prefer the record that actually carries the visit's data
      if (trainedOn(vk)) return vk;
      for (var rk in db.sessions) {
        if (visitKeyFor(rk) === vk && (trainedOn(rk) || db.sessions[rk].done)) return rk;
      }
      return vk;
    }
    return null;
  }
  function nextSessionId() {
    var k = lastTrainedKey();
    if (!k) return ROT[0];
    var d = loggedDayOn(k);
    if (!d) return ROT[0];
    var i = ROT.indexOf(d);
    return ROT[(i + 1) % ROT.length];
  }
  function todaySessionId() {
    var a = activeRec();
    if (a) return a.day;
    var p = db.pick[todayKey()];
    if (p === 0) return 0;                       // he chose rest for this evening
    if (typeof p === 'number' && isFinite(p) && dayById(p)) return p;
    return cycleDayId();
  }
  function todayDay() { var id = todaySessionId(); return id ? dayById(id) : null; }
  function extrasToday() {
    var s = sessionRec(activeKey());
    return (s && s.extras) ? s.extras : [];
  }
  function dayOptions(day) {
    if (!day) return [];
    return (day.options && day.options.length) ? day.options : day.exercises;
  }
  function chosenIds(day) {
    if (!day) return [];
    var opts = dayOptions(day);
    var s = sessionRec(activeKey());
    var ch = (s && s.chosen && s.chosen.length) ? s.chosen : null;
    if (!ch) return day.exercises.slice(0, 4);
    var picked = opts.filter(function (id) { return ch.indexOf(id) >= 0; });
    return picked.length ? picked : day.exercises.slice(0, 4);
  }
  var pickNote = '';
  function toggleChoose(id) {
    var day = todayDay();
    if (!day) return;
    var cur = chosenIds(day).slice();
    var i = cur.indexOf(id);
    if (i >= 0) {
      if (cur.length <= 1) { pickNote = 'Keep at least one exercise.'; render(); return; }
      cur.splice(i, 1);
      pickNote = '';
    } else {
      if (cur.length >= 5) { pickNote = 'Five is the most for one session. Untick one first.'; render(); return; }
      cur.push(id);
      pickNote = '';
    }
    var s = ensureSession(activeKey());
    if (!s.day) s.day = todaySessionId();
    var opts = dayOptions(day);
    s.chosen = opts.filter(function (x) { return cur.indexOf(x) >= 0; });
    save();
    render();
  }
  function removedIds() {
    var s = sessionRec(activeKey());
    return (s && s.removed) ? s.removed : [];
  }
  function hideEx(id) {
    var s = ensureSession(activeKey());
    if (!s.removed) s.removed = [];
    if (s.removed.indexOf(id) < 0) s.removed.push(id);
    save();
    render();
  }
  function restoreEx(id) {
    var s = sessionRec(activeKey());
    if (!s || !s.removed) return;
    var i = s.removed.indexOf(id);
    if (i >= 0) s.removed.splice(i, 1);
    save();
    render();
  }
  function sessionExIds(day) {
    if (!day) return [];
    var gone = removedIds();
    return dayOptions(day).concat(extrasToday()).filter(function (id) { return gone.indexOf(id) < 0; });
  }
  function exFullyDone(ex) {
    return doneSets(ex.id) >= setsOf(ex);
  }
  function markDone(exId) {
    var ex = exById(exId);
    if (!ex) return;
    startActive(todaySessionId());
    var log = getLog(exId);
    if (!log) {
      log = { date: activeKey(), ex: exId, sets: [] };
      var reps = String(ex.reps).split('-');
      var r = reps[reps.length - 1];
      for (var i = 0; i < setsOf(ex); i++) log.sets.push({ w: startWeight(ex), r: r, done: true });
      db.logs[logKey(exId)] = log;
    } else {
      for (var j = 0; j < log.sets.length; j++) log.sets[j].done = true;
    }
    save();
    render();
  }
  function pickSession(id) {
    pickNote = '';
    db.pick[todayKey()] = id;
    var a = activeRec();
    if (a && id) {
      a.rec.day = id;
      db.active.day = id;
    } else if (id) {
      startActive(id);
    }
    save();
    addPanel = false;
    render();
  }
  function toggleExtra(id) {
    var s = ensureSession(activeKey());
    if (!s.day) s.day = todaySessionId();
    if (!s.extras) s.extras = [];
    var i = s.extras.indexOf(id);
    if (i >= 0) s.extras.splice(i, 1); else s.extras.push(id);
    save();
    render();
  }
  function tickWarmup() {
    startActive(todaySessionId());
    var s = ensureSession(activeKey());
    if (!s.day) s.day = todaySessionId();
    s.warmup = !s.warmup;
    save();
    render();
  }
  function tickRun() {
    startActive(todaySessionId());
    var s = ensureSession(activeKey());
    if (!s.day) s.day = todaySessionId();
    if (!s.run) s.run = { done: false };
    if (!s.run.blocks || !s.run.blocks.length) {
      s.run.blocks = cfg().runBlocks.map(function (b) { return { min: b.min, speed: b.speed, incline: b.incline }; });
    }
    s.run.min = runTotal(s.run.blocks);
    s.run.done = !s.run.done;
    save();
    render();
  }
  function setRunMin(v) {
    startActive(todaySessionId());
    var s = ensureSession(activeKey());
    if (!s.run) s.run = { done: false };
    s.run.min = Math.max(0, parseInt(v, 10) || 0);
    save();
  }
  function deleteEntry(key) {
    if (!key) return;
    if (!confirm('Delete this session from your history? The sets logged that day go too.')) return;
    delete db.sessions[key];
    for (var lk in db.logs) {
      if (db.logs[lk] && db.logs[lk].date === key) delete db.logs[lk];
    }
    if (db.active && db.active.key === key) db.active = null;
    save();
    render();
  }
  /* The run is intervals: a list of blocks, each with its own minutes, speed and
     incline. Total time is the sum, and the blocks live on the session so a reload
     keeps them. */
  function runBlocks() {
    var s = sessionRec(activeKey());
    if (s && s.run && s.run.blocks && s.run.blocks.length) return s.run.blocks;
    return cfg().runBlocks;
  }
  function runTotal(blocks) {
    var t = 0;
    for (var i = 0; i < blocks.length; i++) t += parseInt(blocks[i].min, 10) || 0;
    return t;
  }
  function ensureRunBlocks() {
    startActive(todaySessionId());
    var s = ensureSession(activeKey());
    if (!s.run) s.run = { done: false };
    if (!s.run.blocks || !s.run.blocks.length) {
      s.run.blocks = cfg().runBlocks.map(function (b) { return { min: b.min, speed: b.speed, incline: b.incline }; });
    }
    s.run.min = runTotal(s.run.blocks);
    return s.run;
  }
  function setBlockVal(i, key, v) {
    var run = ensureRunBlocks();
    var b = run.blocks[i];
    if (!b) return;
    var n = parseFloat(v);
    if (isNaN(n) || n < 0) return;
    b[key] = n;
    run.min = runTotal(run.blocks);
    save();
  }
  function addRunBlock() {
    var run = ensureRunBlocks();
    var last = run.blocks[run.blocks.length - 1] || { min: 5, speed: 4, incline: 15 };
    run.blocks.push({ min: last.min, speed: last.speed, incline: last.incline });
    run.min = runTotal(run.blocks);
    save();
    render();
  }
  function removeRunBlock(i) {
    var run = ensureRunBlocks();
    if (run.blocks.length <= 1) return;
    run.blocks.splice(i, 1);
    run.min = runTotal(run.blocks);
    save();
    render();
  }
  function setRunVal(key, v) {
    var n = parseFloat(v);
    if (isNaN(n) || n < 0) return;
    db.settings[key] = n;
    startActive(todaySessionId());
    var s = ensureSession(activeKey());
    if (!s.run) s.run = { done: false };
    if (key === 'runSpeed') s.run.speed = n;
    if (key === 'runIncline') s.run.incline = n;
    save();
  }

  /* ---------- logging ---------- */
  function logKey(exId) { return activeKey() + '|' + exId; }
  function getLog(exId) { return db.logs[logKey(exId)] || null; }
  function logFor(exId, key) { return db.logs[key + '|' + exId] || null; }
  function doneSets(exId) {
    var l = getLog(exId);
    if (!l) return 0;
    var n = 0;
    for (var i = 0; i < l.sets.length; i++) if (l.sets[i].done) n++;
    return n;
  }
  function lastLog(exId) {
    var best = null;
    for (var k in db.logs) {
      if (k.split('|')[1] !== exId) continue;
      var l = db.logs[k];
      if (!best || l.date > best.date) best = l;
    }
    return best;
  }
  function historyFor(exId, limit) {
    var rows = [];
    for (var k in db.logs) {
      if (k.split('|')[1] !== exId) continue;
      var l = db.logs[k];
      var top = 0, sets = 0, reps = 0;
      for (var i = 0; i < l.sets.length; i++) {
        var s = l.sets[i];
        if (!s.done) continue;
        sets++;
        reps += parseFloat(s.r) || 0;
        if (kg(s.w) > top) top = kg(s.w);
      }
      if (!sets) continue;
      rows.push({ date: l.date, top: top, sets: sets, reps: reps });
    }
    rows.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    return limit ? rows.slice(Math.max(0, rows.length - limit)) : rows;
  }

  /* ---------- progress maths ---------- */
  /* Five exercises is the session. The rest of the list is there to swap in,
     so the target counts the first five (or fewer, if he removes some). */
  var TARGET_EX = 5;
  function sessionTarget(day) {
    var ids = sessionExIds(day);
    var targetEx = Math.min(TARGET_EX, ids.length);
    var sets = 0;
    for (var i = 0; i < targetEx; i++) {
      var ex = exById(ids[i]);
      if (ex) sets += setsOf(ex);
    }
    return { ids: ids, targetEx: targetEx, targetSets: sets };
  }
  function sessionProgress(day) {
    var t = sessionTarget(day);
    var ids = t.ids, done = 0, exDone = 0;
    for (var i = 0; i < ids.length; i++) {
      var ex = exById(ids[i]);
      if (!ex) continue;
      var tt = setsOf(ex), d = doneSets(ex.id);
      done += d;
      if (d >= tt) exDone++;
    }
    var total = t.targetSets;
    return {
      total: total, done: done, left: Math.max(0, total - done),
      exDone: exDone, exCount: t.targetEx, listed: ids.length,
      complete: total > 0 && (exDone >= t.targetEx || done >= total),
      pct: total ? Math.min(100, Math.round((done / total) * 100)) : 0
    };
  }
  function volumeOn(key) {
    var logs = bydate()[key] || [], v = 0;
    for (var i = 0; i < logs.length; i++) {
      for (var j = 0; j < logs[i].sets.length; j++) {
        var s = logs[i].sets[j];
        if (s.done) v += kg(s.w) * (parseFloat(s.r) || 0);
      }
    }
    return Math.round(v);
  }
  function setsDoneOn(key) {
    var logs = bydate()[key] || [], n = 0;
    for (var i = 0; i < logs.length; i++) {
      for (var j = 0; j < logs[i].sets.length; j++) if (logs[i].sets[j].done) n++;
    }
    return n;
  }
  function sessionsThisWeek() {
    var now = new Date();
    var dow = (now.getDay() + 6) % 7;
    var monday = new Date(now.getTime());
    monday.setDate(monday.getDate() - dow);
    var visits = trainedVisits(), n = 0;
    for (var i = 0; i < 7; i++) {
      var d = new Date(monday.getTime());
      d.setDate(d.getDate() + i);
      if (visits[keyOf(d)]) n++;
    }
    return n;
  }
  function sessionsThisMonth(y, m) {
    var n = 0;
    var visits = trainedVisits();
    var keys = Object.keys(visits);
    for (var i = 0; i < keys.length; i++) {
      var p = keys[i].split('-');
      if (parseInt(p[0], 10) === y && parseInt(p[1], 10) === m + 1 && trainedOn(keys[i])) n++;
    }
    for (var k in db.sessions) {
      if (bydate()[k]) continue;
      if (!runOn(k)) continue;
      var q = k.split('-');
      if (parseInt(q[0], 10) === y && parseInt(q[1], 10) === m + 1) n++;
    }
    return n;
  }
  function fmtVol(n) { return n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 't' : n + ' kg'; }
  function pl(n, one, many) { return n === 1 ? one : many; }
  function sessionNameOn(key) {
    var d = loggedDayOn(key);
    var day = d ? dayById(d) : null;
    return day ? day.name : 'Session';
  }
  function lastSessionText() {
    var k = lastTrainedKey();
    if (!k) return null;
    var diff = dayDiff(todayKey(), k);
    // A record written just after midnight can sit on a key one day ahead of the
    // 4am-adjusted today key. Never show a negative relative day for that.
    if (diff < 0) diff = 0;
    return {
      name: sessionNameOn(k),
      detail: setsDoneOn(k) + ' sets · ' + fmtVol(volumeOn(k)) + (runOn(k) ? ' · ' + runOn(k).min + ' min run' : ''),
      when: diff === 0 ? 'today' : diff === 1 ? 'yesterday' : diff + ' days ago'
    };
  }

  /* ---------- theme ---------- */
  function setTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    var nm = document.getElementById('themeName');
    if (nm) nm.textContent = t === 'dark' ? 'Dark' : 'Light';
    var ic = document.getElementById('themeIcon');
    if (ic) ic.innerHTML = t === 'dark'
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
  function toggleTheme() {
    setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    if (route().view === 'settings') render();
  }
  document.getElementById('themeBtn').addEventListener('click', toggleTheme);

  /* ---------- icons ---------- */
  function icon(name) {
    var p = {
      today: '<circle cx="12" cy="12" r="8.2"/><path d="M12 7.5V12l3 1.8"/>',
      plan: '<path d="M4 7h16M4 12h16M4 17h10"/>',
      calendar: '<rect x="3.5" y="5.5" width="17" height="15" rx="2.5"/><path d="M8 3.5v4M16 3.5v4M3.5 10.5h17"/>',
      diet: '<path d="M4 12h16a8 8 0 0 1-16 0z"/><path d="M9 8.5c0-1.5 1.3-1.8 1.3-3M14 8.5c0-1.5 1.3-1.8 1.3-3"/>',
      settings: '<path d="M4 7h8M17 7h3M4 12h3M12 12h8M4 17h11M20 17h0"/><circle cx="14.5" cy="7" r="2.2"/><circle cx="9.5" cy="12" r="2.2"/><circle cx="17.5" cy="17" r="2.2"/>',
      dumbbell: '<path d="M6.5 8v8M17.5 8v8M3.5 10v4M20.5 10v4M6.5 12h11"/>',
      flame: '<path d="M12 3.5c3 3.2 5 5.6 5 8.6a5 5 0 0 1-10 0c0-3 2-5.4 5-8.6z"/>',
      run: '<circle cx="14.5" cy="4.6" r="1.7"/><path d="M8 21l2.6-5.2 2.4-2.3-1-4.6-3.2 1.6L7 13"/><path d="M12.5 9.2l3.6 2 .9 4M15.6 11.2l2.9-1"/>',
      warm: '<path d="M4 16.5h16M4 12h16M4 7.5h16"/>',
      trend: '<path d="M4 16.5 9 11l3.5 3.5L20 7"/><path d="M15.5 7H20v4.5"/>',
      layers: '<path d="M12 4 4 8l8 4 8-4-8-4z"/><path d="M4 12.5l8 4 8-4"/>',
      check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
      chevron: '<path d="M9 5l7 7-7 7"/>',
      back: '<path d="M15 5l-7 7 7 7"/>',
      plus: '<path d="M12 5v14M5 12h14"/>',
      x: '<path d="M6 6l12 12M18 6L6 18"/>',
      swap: '<path d="M4 8h12l-3-3M20 16H8l3 3"/>',
      clock: '<circle cx="12" cy="12" r="8.2"/><path d="M12 7.5V12l3 1.8"/>',
      target: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3"/>',
      trash: '<path d="M5 7h14M9.5 7V5h5v2M7 7l1 13h8l1-13"/>',
      download: '<path d="M12 4v11M8 11l4 4 4-4M5 19h14"/>',
      upload: '<path d="M12 20V9M8 12l4-4 4 4M5 5h14"/>',
      info: '<circle cx="12" cy="12" r="8.2"/><path d="M12 11v5.5M12 7.8v.6"/>'
    };
    return '<svg viewBox="0 0 24 24">' + (p[name] || p.info) + '</svg>';
  }

  /* ---------- rest timer ---------- */
  var restEl = document.getElementById('rest');
  var restT = document.getElementById('restT');
  var restLeft = 0, restTimer = null;
  function paintRest() {
    var m = Math.floor(restLeft / 60), s = restLeft % 60;
    restT.textContent = m + ':' + pad(s);
  }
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
    if (h === '/settings') return { view: 'settings' };
    return { view: 'today' };
  }
  function teardown() {
    if (player) { try { player.dispose(); } catch (e) {} player = null; }
    if (clock) { clearInterval(clock); clock = null; }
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
  function exerciseRow(ex, rightBadge, removable) {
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
      else if (done) badge = '<span class="badge b-amber">' + done + '/' + total + '</span>';
      else badge = '';
    }
    var tags = '';
    if (ex.easy) tags += '<i class="tag">EASY</i>';
    if (ex.clip) tags += '<i class="tag t-3d">3D demo</i>';
    if (badge) tags += badge;
    return '<li><div class="li"><a class="li-main" href="#/ex/' + ex.id + '" style="display:flex;align-items:center;gap:var(--s3);min-width:0;flex:1">' +
      '<span class="chip">' + icon('dumbbell') + '</span>' +
      '<span class="li-tx"><b>' + ex.name + '</b><small>' + sub + '</small>' + (tags ? '<span class="li-tags">' + tags + '</span>' : '') + '</span></a>' +
      '<span class="li-right">' +
      '<button class="tick' + (done >= total ? ' on' : '') + '" data-done="' + ex.id + '" aria-label="Mark ' + ex.name + ' done">' + icon('check') + '</button>' +
      (removable ? '<button class="rm" data-rm="' + ex.id + '" aria-label="Remove from today">' + icon('x') + '</button>' : '') +
      '</span></div></li>';
  }
  function activityCard(limit) {
    var keys = Object.keys(bydate()).sort().reverse().slice(0, limit || 4);
    var html = '<div class="card"><div class="card-head"><h3>Recent activity</h3>' +
      '<span class="live"><i></i>saved</span></div><ul class="act">';
    if (!keys.length) {
      html += '<li><span class="dot b"></span><span class="tx"><b>Nothing logged yet</b><small>Open an exercise and tick your sets</small></span></li>';
    }
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i], d = dateOfKey(k);
      var sets = setsDoneOn(k), vol = volumeOn(k), run = runOn(k);
      html += '<li><span class="dot ' + (i === 0 ? 'g' : 'a') + '"></span><span class="tx">' +
        '<b>' + sessionNameOn(k) + '</b>' +
        '<small>' + WD[d.getDay()].slice(0, 3) + ' ' + d.getDate() + ' ' + MON[d.getMonth()] + ' · ' + sets + ' sets · ' + fmtVol(vol) +
        (run ? ' · ' + run.min + ' min run' : '') + '</small></span></li>';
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
    var now = new Date();
    var c = cfg();
    var s = '';
    if (view === 'today') {
      var p = sessionProgress(day);
      var run = runOn(todayKey());
      var last = lastSessionText();
      s += statCard('This week', sessionsThisWeek() + '<small>/' + c.weekly + '</small>', 'sessions logged', sessionsThisWeek() >= c.weekly ? 'good' : '', 'layers');
      s += statCard('Session sets', Math.min(p.done, p.total) + '<small>/' + p.total + '</small>', p.complete ? 'session complete' : (p.total ? p.left + ' left to log' : 'rest day'), '', 'check');
      s += statCard('Run', run ? run.min + ' <small>min</small>' : '—', run ? 'done today' : runTotal(runBlocks()) + ' min after the session', run ? 'good' : '', 'run');
      s += statCard('Last session', last ? last.when : 'none', last ? last.name : 'nothing logged yet', '', 'clock');
    } else if (view === 'settings') {
      s += statCard('Sessions', sessionsThisMonth(now.getFullYear(), now.getMonth()), 'in ' + MONF[now.getMonth()], '', 'layers');
      s += statCard('This week', sessionsThisWeek() + '<small>/' + cfg().weekly + '</small>', 'of target', '', 'check');
      s += statCard('Streak', streakWeeks() + '<small> wks</small>', 'weeks with a session', '', 'flame');
      s += statCard('Volume', fmtVol(volumeOn(todayKey())), 'today', '', 'trend');
    } else {
      s += statCard('Sessions', sessionsThisMonth(now.getFullYear(), now.getMonth()), 'in ' + MONF[now.getMonth()], '', 'layers');
      s += statCard('This week', sessionsThisWeek() + '<small>/' + cfg().weekly + '</small>', 'of target', '', 'check');
      var last2 = lastSessionText();
      s += statCard('Last session', last2 ? last2.when : 'none', last2 ? last2.name : 'nothing logged', '', 'clock');
      s += statCard('Next up', nextDayName(), 'in the rotation', '', 'target');
    }
    return s;
  }
  function streakWeeks() {
    var n = 0;
    var d = new Date();
    for (var w = 0; w < 52; w++) {
      var hit = 0;
      for (var i = 0; i < 7; i++) {
        var x = new Date(d.getTime());
        x.setDate(x.getDate() - i);
        if (trainedOn(keyOf(x))) hit++;
      }
      if (hit) n++; else break;
      d.setDate(d.getDate() - 7);
    }
    return n;
  }
  function nextDayName() {
    var id = todayDay() ? todaySessionId() : nextSessionId();
    var day = dayById(id);
    return day ? day.name : '—';
  }

  /* ---------- nav ---------- */
  function paintNav(view, day) {
    var p = sessionProgress(day);
    var items = [
      { id: 'today', label: 'Today', href: '#/', icon: 'today', count: p.left ? p.left : '' },
      { id: 'plan', label: 'Plan', href: '#/plan', icon: 'plan', count: PLAN.days.length },
      { id: 'calendar', label: 'Calendar', href: '#/calendar', icon: 'calendar', count: sessionsThisMonth(new Date().getFullYear(), new Date().getMonth()) },
      { id: 'diet', label: 'Diet', href: '#/diet', icon: 'diet', count: '' },
      { id: 'settings', label: 'Settings', href: '#/settings', icon: 'settings', count: '' }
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
      title.textContent = day.name;
      note.textContent = p.done ? p.done + ' of ' + p.total + ' sets logged, ' + p.left + ' to go.' : p.exCount + ' exercises, warm-up first, run last.';
      startBtn.textContent = p.done ? 'Continue session' : 'Start session';
      startBtn.onclick = function () { openNextExercise(day); };
    } else {
      title.textContent = 'Rest day';
      note.textContent = 'Next in the rotation: ' + nextDayName() + '. You can train anyway, just pick a session.';
      startBtn.textContent = 'Pick a session';
      startBtn.onclick = function () { location.hash = '#/'; pickSession(nextSessionId()); };
    }
  }
  function openNextExercise(day) {
    var ids = sessionExIds(day);
    for (var i = 0; i < ids.length; i++) {
      var ex = exById(ids[i]);
      if (ex && doneSets(ex.id) < setsOf(ex)) { location.hash = '#/ex/' + ex.id; return; }
    }
    if (ids.length) location.hash = '#/ex/' + ids[0];
  }
  function render() {
    teardown();
    var r = route();
    db.ui.view = r.view;
    if (r.view === 'ex') db.ui.ex = r.id;
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {}
    var day = todayDay();
    paintNav(r.view, day);
    window.scrollTo(0, 0);
    if (r.view === 'ex') return renderExercise(r.id);
    if (r.view === 'plan') return renderPlan(day);
    if (r.view === 'calendar') return renderCalendar();
    if (r.view === 'diet') return renderDiet();
    if (r.view === 'settings') return renderSettings(day);
    return renderToday(day);
  }

  /* ---------- today ---------- */
  function heroChart(day) {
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
        var done = trainedOn(k);
        bars += '<div class="bar' + (k === todayKey() ? ' today' : '') + '"><div class="track">' +
          '<i class="ghost" style="height:100%"></i>' +
          (done ? '<i class="fill" style="height:100%"></i>' : '') +
          '</div><span class="bl">' + WDS[i] + '</span></div>';
      }
      return bars;
    }
    if (heroView === 'month') {
      var y = now.getFullYear(), m = now.getMonth();
      var daysIn = new Date(y, m + 1, 0).getDate();
      var buckets = Math.ceil(daysIn / 7), bars2 = '';
      var target = cfg().weekly;
      for (var b = 0; b < buckets; b++) {
        var trained = 0;
        for (var dd = b * 7 + 1; dd <= Math.min(daysIn, (b + 1) * 7); dd++) {
          if (trainedOn(keyOf(new Date(y, m, dd)))) trained++;
        }
        var hgt2 = Math.min(100, Math.round((trained / target) * 100));
        bars2 += '<div class="bar"><div class="track">' +
          '<i class="ghost" style="height:100%"></i>' +
          (hgt2 ? '<i class="fill" style="height:' + hgt2 + '%"></i>' : '') +
          '</div><span class="bl">' + (b * 7 + 1) + '–' + Math.min(daysIn, (b + 1) * 7) + '</span></div>';
      }
      return bars2;
    }
    if (!day) {
      var out0 = '';
      var rot = ROT;
      for (var r = 0; r < rot.length; r++) {
        var dy = dayById(rot[r]);
        out0 += '<div class="bar"><div class="track"><i class="ghost" style="height:100%"></i></div>' +
          '<span class="bl">' + dy.name.split(' ')[0] + '</span></div>';
      }
      return out0;
    }
    var ids = sessionExIds(day);
    var out = '';
    for (var e = 0; e < ids.length; e++) {
      var ex = exById(ids[e]);
      if (!ex) continue;
      var total = setsOf(ex), dn = doneSets(ex.id);
      var hgt3 = total ? Math.round((dn / total) * 100) : 0;
      out += '<div class="bar"><div class="track"><i class="ghost" style="height:100%"></i>' +
        (hgt3 ? '<i class="fill" style="height:' + hgt3 + '%"></i>' : '') +
        '</div><span class="bl">' + ex.name.split(' ')[0] + '</span></div>';
    }
    var run = runOn(todayKey());
    out += '<div class="bar"><div class="track"><i class="ghost" style="height:100%"></i>' +
      (run ? '<i class="fill" style="height:100%"></i>' : '') +
      '</div><span class="bl">Run</span></div>';
    return out;
  }

  function heroBlock(day) {
    var now = new Date();
    var c = cfg();
    var big, sub, label;
    if (heroView === 'week') {
      var n = sessionsThisWeek();
      label = 'Sessions this week';
      big = n + '<small>/' + c.weekly + '</small>';
      sub = 'Monday to today · ' + fmtVol(volumeOn(todayKey())) + ' moved today';
    } else if (heroView === 'month') {
      label = 'Sessions in ' + MONF[now.getMonth()];
      big = String(sessionsThisMonth(now.getFullYear(), now.getMonth()));
      sub = 'Target ' + c.weekly + ' a week · ' + streakWeeks() + ' weeks with a session';
    } else if (day) {
      var p = sessionProgress(day);
      label = 'Session progress';
      big = Math.min(p.done, p.total) + '<small>/' + p.total + ' sets</small>';
      sub = day.name + ' · ' + Math.min(p.exDone, p.exCount) + ' of ' + p.exCount + ' exercises done · ' +
        (p.complete ? 'done, ' + runTotal(runBlocks()) + ' min run to finish' : runTotal(runBlocks()) + ' min run to finish');
    } else {
      label = 'Rest day';
      big = '—';
      sub = 'Next in the rotation: ' + nextDayName();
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
      '<div class="hero-foot"><span><i class="d1"></i>Logged</span><span><i class="d2"></i>' + (heroView === 'month' ? 'Target' : 'Planned') + '</span></div>' +
      '</section>';
  }

  function pickRow(day) {
    var cur = todaySessionId();
    var html = '<div class="pickrow">';
    for (var i = 0; i < PLAN.days.length; i++) {
      var d = PLAN.days[i];
      html += '<button data-pick="' + d.id + '"' + (cur === d.id ? ' aria-pressed="true"' : '') + '>' + d.name +
        '<em>' + dayOptions(d).length + '</em></button>';
    }
    html += '<button data-pick="0"' + (cur === 0 ? ' aria-pressed="true"' : '') + '>Rest</button>';
    return html + '</div>';
  }

  function addOnButton(id) {
    var ex = exById(id);
    if (!ex) return '';
    var on = extrasToday().indexOf(id) >= 0;
    return '<button data-add="' + id + '"' + (on ? ' class="added"' : '') + '>' + ex.name +
      '<span>' + ex.sets + '×' + ex.reps + '</span></button>';
  }
  function addOnsBlock(day) {
    var ex = extrasToday();
    var c = cfg();
    var html = '<div style="padding:0 var(--s4) var(--s4)">';
    if (!addPanel) {
      html += '<button class="btn ghost" id="addToggle" style="width:100%;justify-content:center">' +
        icon('plus') + ' Add arms + abs to this session</button>';
      if (c.armsNudge && !ex.length && day && day.id !== 5) {
        html += '<div class="nudge">' + icon('target') +
          '<span><b>Arms are the priority.</b> Two arm moves after the last exercise is about 10 minutes, and it is what makes them grow.</span></div>';
      }
    } else {
      html += '<div class="optlabel" style="padding-top:var(--s3)">Arms · priority</div><div class="addgrid">';
      for (var i = 0; i < PLAN.addons.arms.length; i++) html += addOnButton(PLAN.addons.arms[i]);
      html += '</div><div class="optlabel">Abs</div><div class="addgrid">';
      for (var j = 0; j < PLAN.addons.abs.length; j++) html += addOnButton(PLAN.addons.abs[j]);
      html += '</div><div class="optlabel">Also in the plan</div><div class="addgrid">';
      for (var k = 0; k < PLAN.addons.extra.length; k++) html += addOnButton(PLAN.addons.extra[k]);
      html += '</div><button class="btn" id="addToggle" style="width:100%;justify-content:center;margin-top:var(--s3)">Done</button>';
    }
    return html + '</div>';
  }
  function pickerBlock(day) {
    var opts = dayOptions(day);
    var chosen = chosenIds(day);
    var html = '<div class="picker">' +
      '<div class="pick-head"><b>Pick your four or five today</b>' +
      '<small>' + chosen.length + ' chosen · tap to change</small></div>' +
      '<div class="pick-list">';
    for (var i = 0; i < opts.length; i++) {
      var ex = exById(opts[i]);
      if (!ex) continue;
      var n = chosen.indexOf(opts[i]);
      var on = n >= 0;
      html += '<button class="pick' + (on ? ' on' : '') + '" data-choose="' + ex.id + '">' +
        '<span class="pick-n">' + (on ? (n + 1) : '+') + '</span>' +
        '<span class="pick-tx"><b>' + ex.name + '</b><small>' + ex.sets + ' × ' + ex.reps + ' · start ' + ex.start + '</small></span>' +
        '</button>';
    }
    html += '</div>';
    if (pickNote) html += '<div class="pick-note">' + pickNote + '</div>';
    return html + '</div>';
  }

  function warmInner(withTick) {
    var s = sessionRec(activeKey());
    var on = Boolean(s && s.warmup);
    var w = PLAN.warmup || { minutes: 5, title: 'Warm-up', items: [] };
    var items = w.items || [];
    var html = '<div class="warm' + (on ? ' on' : '') + '">' +
      '<div class="warm-head">' +
      '<span class="warm-ic">' + icon('flame') + '</span>' +
      '<div class="warm-tx"><b>' + w.title + ' · ' + w.minutes + ' min, before any weights</b>' +
      '<small>' + (w.lead || 'First thing when you walk in.') + '</small></div>' +
      (withTick ? '<button class="tick" id="warmTick" aria-label="Mark warm-up done">' + icon('check') + '</button>' : '') +
      '</div><ol class="warm-list">';
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var text = typeof it === 'string' ? it : it.text;
      html += '<li><span class="warm-n">' + (i + 1) + '</span><div class="warm-body">' +
        '<span class="warm-text">' + text + '</span></div></li>';
    }
    return html + '</ol></div>';
  }
  function warmRow() { return warmInner(true); }
  function runRow() {
    var s = sessionRec(activeKey());
    var run = (s && s.run) || null;
    var c = cfg();
    var blocks = runBlocks();
    var total = runTotal(blocks);
    var done = Boolean(run && run.done);
    var r = PLAN.run || { min: 15, max: 20, speed: 4, incline: 15 };
    var rows = '';
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      rows += '<div class="blk">' +
        '<span class="bn">' + (i + 1) + '</span>' +
        '<label>min <input class="min" type="number" inputmode="numeric" min="0" step="1" data-blk="' + i + '" data-fld="min" value="' + b.min + '"></label>' +
        '<label>speed <input class="min" type="number" inputmode="decimal" min="0" step="0.5" data-blk="' + i + '" data-fld="speed" value="' + b.speed + '"></label>' +
        '<label>incline <input class="min" type="number" inputmode="numeric" min="0" step="1" data-blk="' + i + '" data-fld="incline" value="' + b.incline + '"></label>' +
        (blocks.length > 1 ? '<button class="blkx" data-rmblk="' + i + '" aria-label="Remove block ' + (i + 1) + '">' + icon('x') + '</button>' : '') +
        '</div>';
    }
    return '<div class="step' + (done ? ' on' : '') + '">' +
      '<span class="ic">' + icon('run') + '</span>' +
      '<div class="tx"><b>' + r.title + ' · ' + total + ' min</b>' +
      '<small>Intervals: set minutes, speed and incline per block. Walk 2 minutes at the end.</small>' +
      '<div class="runblocks">' + rows +
      '<button class="blkadd" id="runAddBlock">+ Add a block</button></div></div>' +
      '<button class="tick" id="runTick" aria-label="Mark run done">' + icon('check') + '</button></div>';
  }

  function renderToday(day) {
    var now = new Date();
    var c = cfg();
    var dateLine = WD[now.getDay()] + ' ' + now.getDate() + ' ' + MON[now.getMonth()];
    var ids = sessionExIds(day);
    var p = sessionProgress(day);
    var running = activeRec();
    var title = day ? day.name : 'Rest day';
    var sessNo = day ? (ROT.indexOf(day.id) + 1) : 0;
    var sub = day
      ? 'Session ' + sessNo + ' of ' + ROT.length + ' · ' + ids.length + ' exercises · warm-up first, ' + c.runMin + ' min run last' +
        (running ? '' : ' · next in the cycle')
      : dateLine + ' · no session running. Pick one below if you feel good.';
    var acts = running && running.rec.startedAt
      ? '<span class="clockpill" id="sessClock">' + elapsedText(running.rec) + '</span>'
      : '';
    acts += '<button class="btn ghost" id="headSwap">Swap' + icon('swap') + '</button>';
    if (day) acts += '<button class="btn" id="headStart">' + (running && running.rec.startedAt ? 'Running' : (p.done ? 'Continue' : 'Start')) + icon('plus') + '</button>';
    if (running) acts += '<button class="btn ghost" id="headFinish">Stop</button>';
    var html = phead(title, sub, acts);
    html += mobileStats('today', day);
    html += heroBlock(day);

    html += '<div class="card" style="margin-top:var(--s4)">' +
      cardHead('Which session today?', null, null, '<span class="li-date">tap to change</span>') +
      '<div style="padding:2px var(--s4) 0"><div class="hint">The cycle runs legs, chest, back, shoulders and arms, abs. Every session lists eight options: five is the session, the other three are there to swap in. Tick what you actually did. A session stays open until you stop it, so it never flips at midnight.</div></div>' +
      pickRow(day) + '</div>';

    if (day) {
      html += '<div class="card">' +
        cardHead('Today\'s session', null, null, p.complete
          ? '<span class="badge b-green">Session complete</span>'
          : '<span class="li-date">' + Math.min(p.done, p.total) + ' of ' + p.total + ' sets</span>') +
        '<div class="prog"><div class="bar2"><i style="width:' + p.pct + '%"></i></div>' +
        '<div class="lab"><span>' + Math.min(p.exDone, p.exCount) + ' of ' + p.exCount + ' exercises done</span><span>' +
        (p.complete ? 'run to finish' : p.left + ' sets left') + '</span></div></div>';
      if (c.warmup) html += warmRow();
      html += '<ul class="list" style="margin-top:var(--s3)">';
      for (var i = 0; i < ids.length; i++) {
        var ex = exById(ids[i]);
        if (!ex) continue;
        html += exerciseRow(ex, null, true);
      }
      var goneIds = removedIds();
      if (goneIds.length) {
        html += '<li class="removed-li"><button class="removed-toggle" id="showRemoved">' +
          (showRemoved ? 'Hide removed' : 'Show ' + goneIds.length + ' removed') + '</button></li>';
        if (showRemoved) {
          for (var g = 0; g < goneIds.length; g++) {
            var gex = exById(goneIds[g]);
            if (!gex) continue;
            html += '<li class="is-removed"><div class="li"><span class="li-main" style="display:flex;align-items:center;gap:var(--s3);min-width:0;flex:1;opacity:.55">' +
              '<span class="chip">' + icon('dumbbell') + '</span>' +
              '<span style="min-width:0"><b>' + gex.name + '</b><small>removed from this session</small></span></span>' +
              '<span class="li-right"><button class="tick" data-restore="' + gex.id + '" aria-label="Put ' + gex.name + ' back">' + icon('plus') + '</button></span></div></li>';
          }
        }
      }
      html += '</ul>';
      html += addOnsBlock(day);
      html += runRow();
      html += '</div>';
      html += '<p class="credit">Order: warm-up, the exercises in the order listed, any arm or ab moves you added, then the run. The first set of every exercise is an easy one.</p>';
    } else {
      var nx = nextSessionId();
      var nd = dayById(nx);
      html += '<div class="card">' + cardHead('Next in the rotation', 'View plan', '#/plan',
        '<span class="badge b-blue">' + nd.name + '</span>') + '<ul class="list">';
      for (var j = 0; j < nd.exercises.length; j++) {
        var ex2 = exById(nd.exercises[j]);
        html += '<li><a class="li" href="#/ex/' + ex2.id + '"><span class="chip">' + icon('dumbbell') + '</span>' +
          '<span class="li-main"><b>' + ex2.name + '</b><small>' + ex2.sets + ' × ' + ex2.reps + ' · start ' + ex2.start + '</small></span></a></li>';
      }
      html += '</ul></div>';
      var last = lastSessionText();
      if (last) {
        html += '<div class="card">' + cardHead('Last session') +
          '<div class="card-body"><div style="display:flex;justify-content:space-between;gap:var(--s3);align-items:baseline">' +
          '<b style="font-size:14px">' + last.name + '</b><span class="li-date">' + last.when + '</span></div>' +
          '<div class="hint" style="margin-top:4px">' + last.detail + '</div></div></div>';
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
      if (!day) return;
      var a = startActive(day.id);
      startClock(a.rec);
      render();
    });
    var fin = document.getElementById('headFinish');
    if (fin) fin.addEventListener('click', finishSession);
    tickClock();
    if (running && running.rec.startedAt && !clock) clock = setInterval(tickClock, 1000);
    var sw = document.getElementById('headSwap');
    if (sw) sw.addEventListener('click', function () {
      var card = app.querySelector('.pickrow');
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    var picks = app.querySelectorAll('[data-pick]');
    for (var q = 0; q < picks.length; q++) {
      picks[q].addEventListener('click', function () { pickSession(parseInt(this.getAttribute('data-pick'), 10)); });
    }
    var rms = app.querySelectorAll('[data-rm]');
    for (var r = 0; r < rms.length; r++) {
      rms[r].addEventListener('click', function (ev) {
        ev.preventDefault();
        hideEx(this.getAttribute('data-rm'));
      });
    }
    var rests = app.querySelectorAll('[data-restore]');
    for (var rr = 0; rr < rests.length; rr++) {
      rests[rr].addEventListener('click', function (ev) {
        ev.preventDefault();
        restoreEx(this.getAttribute('data-restore'));
      });
    }
    var sr = document.getElementById('showRemoved');
    if (sr) sr.addEventListener('click', function () { showRemoved = !showRemoved; render(); });
    var at = document.getElementById('addToggle');
    if (at) at.addEventListener('click', function () { addPanel = !addPanel; render(); });
    var adds = app.querySelectorAll('[data-add]');
    for (var a = 0; a < adds.length; a++) {
      adds[a].addEventListener('click', function () { toggleExtra(this.getAttribute('data-add')); });
    }
    var wt = document.getElementById('warmTick');
    if (wt) wt.addEventListener('click', tickWarmup);
    var rt = document.getElementById('runTick');
    if (rt) rt.addEventListener('click', tickRun);
    var dones = document.querySelectorAll('[data-done]');
    for (var di = 0; di < dones.length; di++) {
      dones[di].addEventListener('click', function () { markDone(this.getAttribute('data-done')); });
    }
    var blkInputs = app.querySelectorAll('[data-blk]');
    for (var bi = 0; bi < blkInputs.length; bi++) {
      blkInputs[bi].addEventListener('input', function () {
        setBlockVal(parseInt(this.getAttribute('data-blk'), 10), this.getAttribute('data-fld'), this.value);
        // keep the total honest while he is still typing
        var mins = app.querySelectorAll('[data-fld="min"]'), t = 0;
        for (var m2 = 0; m2 < mins.length; m2++) t += parseInt(mins[m2].value, 10) || 0;
        var head = app.querySelector('.step .tx b');
        if (head) head.textContent = 'Run to finish · ' + t + ' min';
      });
      blkInputs[bi].addEventListener('blur', function () { render(); });
    }
    var blkAdd = document.getElementById('runAddBlock');
    if (blkAdd) blkAdd.addEventListener('click', addRunBlock);
    var blkRm = app.querySelectorAll('[data-rmblk]');
    for (var bj = 0; bj < blkRm.length; bj++) {
      blkRm[bj].addEventListener('click', function (ev) {
        ev.preventDefault();
        removeRunBlock(parseInt(this.getAttribute('data-rmblk'), 10));
      });
    }
    side.innerHTML = sideStats('today', day) + activityCard(5);
  }

  /* ---------- plan ---------- */
  function renderPlan(day) {
    var c = cfg();
    var cur = todaySessionId();
    var html = phead('Plan', 'Four main days of four exercises each, plus an abs and arms day. Any session, any day.',
      '<button class="btn ghost" id="planToday">Today</button>');
    html += '<div class="card">' + cardHead('Warm-up, every session', null, null,
      '<span class="li-date">' + PLAN.warmup.minutes + ' min</span>') + warmInner(false) + '</div>';
    for (var i = 0; i < PLAN.days.length; i++) {
      var d = PLAN.days[i];
      var badge = cur === d.id ? '<span class="badge b-blue">Today</span>'
        : d.id === 5 ? '<span class="badge b-amber">Arms priority</span>'
        : '<span class="badge b-grey">' + d.exercises.length + ' exercises</span>';
      html += '<div class="card">' + cardHead(d.name, null, null, badge) +
        '<div style="padding:2px var(--s4) 0"><div class="hint">' + d.note + '</div></div>' +
        '<ul class="list" style="margin-top:var(--s3)">';
      var dayOpts = dayOptions(d);
      for (var j = 0; j < dayOpts.length; j++) {
        var ex = exById(dayOpts[j]);
        if (!ex) continue;
        html += '<li><a class="li" href="#/ex/' + ex.id + '"><span class="chip">' + icon('dumbbell') + '</span>' +
          '<span class="li-main"><b>' + ex.name + '</b><small>' + (ex.feel || []).join(', ') + '</small></span>' +
          '<span class="li-right"><span class="li-date">' + ex.sets + ' × ' + ex.reps + '</span></span></a></li>';
      }
      html += '</ul><div style="padding:0 var(--s4) var(--s4)"><div class="hint">' + dayOpts.length +
        ' options here: pick four or five in Today. Warm-up ' + PLAN.warmup.minutes +
        ' min first, then ' + c.runMin + ' min on the treadmill at the end.</div>' +
        '<button class="btn ghost" data-do="' + d.id + '" style="width:100%;justify-content:center;margin-top:var(--s3)">' +
        (cur === d.id ? 'This is today' : 'Do this today') + '</button></div></div>';
    }
    html += '<div class="card">' + cardHead('Add-on exercises', null, null, '<span class="li-date">optional</span>') +
      '<div style="padding:2px var(--s4) 0"><div class="hint">Add any of these to a main day when you have extra time. Arms first.</div></div>' +
      '<ul class="list" style="margin-top:var(--s3)">';
    var all = PLAN.addons.arms.concat(PLAN.addons.abs, PLAN.addons.extra);
    for (var k = 0; k < all.length; k++) {
      var ex2 = exById(all[k]);
      html += '<li><a class="li" href="#/ex/' + ex2.id + '"><span class="chip">' + icon('dumbbell') + '</span>' +
        '<span class="li-main"><b>' + ex2.name + '</b><small>' + (ex2.tag === 'arms' ? 'Arms · ' : ex2.tag === 'abs' ? 'Abs · ' : 'Extra · ') + (ex2.feel || []).join(', ') + '</small></span>' +
        '<span class="li-right"><span class="li-date">' + ex2.sets + ' × ' + ex2.reps + '</span></span></a></li>';
    }
    html += '</ul></div>';
    html += '<p class="credit">Exercises are grouped by what they train, not by weekday. Do legs on a Saturday if you want, the site only cares what you actually logged.</p>';
    app.innerHTML = html;
    document.getElementById('planToday').addEventListener('click', function () { location.hash = '#/'; });
    var dos = app.querySelectorAll('[data-do]');
    for (var q = 0; q < dos.length; q++) {
      dos[q].addEventListener('click', function () {
        pickSession(parseInt(this.getAttribute('data-do'), 10));
        location.hash = '#/';
      });
    }
    side.innerHTML = sideStats('plan', day) + activityCard(4);
  }

  /* ---------- calendar ---------- */
  function wireHistoryDelete() {
    var xs = app.querySelectorAll('[data-del]');
    for (var i = 0; i < xs.length; i++) {
      xs[i].addEventListener('click', function (ev) {
        ev.preventDefault();
        deleteEntry(this.getAttribute('data-del'));
      });
    }
  }
  function renderCalendar() {
    var now = new Date();
    if (!calMonth) calMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    var y = calMonth.getFullYear(), m = calMonth.getMonth();
    var first = new Date(y, m, 1);
    var lead = (first.getDay() + 6) % 7;
    var daysInMonth = new Date(y, m + 1, 0).getDate();
    var isThisMonth = (y === now.getFullYear() && m === now.getMonth());
    var monthSessions = sessionsThisMonth(y, m);

    var html = phead('Calendar', 'What you actually did, day by day',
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
      if (trainedOn(k)) cls += ' done';
      if (k === todayKey()) cls += ' today';
      html += '<div class="' + cls + '"><span class="d">' + dd + '</span></div>';
    }
    html += '</div><div class="calleg"><span><i class="a"></i>Trained</span><span><i class="b"></i>Today</span></div></div>';

    var keys = Object.keys(bydate()).sort().reverse();
    var runOnly = [];
    for (var rk in db.sessions) { if (runOn(rk) && !bydate()[rk]) runOnly.push(rk); }
    keys = keys.concat(runOnly.sort().reverse()).sort().reverse();
    html += '<div class="card">' + cardHead('History', null, null, '<span class="li-date">' + keys.length + ' logged</span>');
    if (!keys.length) {
      html += '<div class="card-body"><p class="hint">Nothing logged yet. Open an exercise, put your weight in and tick each set.</p></div>';
    } else {
      for (var i = 0; i < keys.length; i++) {
        var dk = keys[i], logs = bydate()[dk] || [];
        var dObj = dateOfKey(dk);
        var run = runOn(dk);
        var setCount = setsDoneOn(dk);
        var srec = db.sessions[dk];
        var lenTxt = (srec && srec.minutes) ? ' · ' + (srec.minutes >= 60 ? Math.floor(srec.minutes / 60) + 'h ' + (srec.minutes % 60) + 'm' : srec.minutes + ' min') : '';
        html += '<div class="sess"><button class="s1"><b>' + sessionNameOn(dk) + '</b>' +
          '<span class="d">' + WD[dObj.getDay()].slice(0, 3) + ' ' + dObj.getDate() + ' ' + MON[dObj.getMonth()] + ' · ' + setCount + ' sets · ' + fmtVol(volumeOn(dk)) + lenTxt + '</span></button>' +
          '<button class="hx" data-del="' + dk + '" aria-label="Delete this entry">' + icon('x') + '</button>' +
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
        if (run) html += '<div><span>Run</span><span>' + run.min + ' min</span></div>';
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
    wireHistoryDelete();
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
      var m2 = DIET.chicken.meals[i];
      html += '<div class="meal"><div class="top"><b>' + m2.name + '</b><span class="t">' + m2.time + '</span></div><ul>';
      for (var j = 0; j < m2.items.length; j++) html += '<li>' + m2.items[j] + '</li>';
      html += '</ul>' + (m2.macro ? '<div class="macro">' + m2.macro + '</div>' : '') + '</div>';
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
    for (var p2 = 0; p2 < DIET.shop.rows.length; p2++) {
      var row = DIET.shop.rows[p2];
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
    var tagBadge = ex.tag === 'arms' ? '<span class="badge b-amber">Arms priority</span>'
      : ex.tag === 'abs' ? '<span class="badge b-grey">Abs</span>'
      : ex.tag === 'extra' ? '<span class="badge b-grey">Add-on</span>' : '';
    var html = '<a class="link" href="#/" style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:var(--ink-3);font-weight:500;margin-bottom:var(--s3)">' +
      '<svg viewBox="0 0 24 24" style="width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M15 5l-7 7 7 7"/></svg>Today</a>' +
      phead(ex.name, (day ? day.name + ' · ' : '') + ex.sets + ' × ' + ex.reps + ' · rest ' + ex.rest,
        tagBadge + '<span class="badge ' + (done >= total ? 'b-green' : done ? 'b-amber' : 'b-grey') + '">' + done + ' of ' + total + ' sets</span>');

    html += '<div class="exgrid">';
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
      '<div style="padding:2px var(--s4) 0"><div class="hint" style="font-variant-numeric:tabular-nums">Target: ' +
      (startWeight(ex) ? startWeight(ex) + ' kg' : 'bodyweight') + ' for ' + targetReps(ex) + ' reps a set, ' + total + ' sets. ' +
      'The first set is an easy one.</div></div>' +
      '<div id="logBox"></div></div>';
    html += '</div>';

    html += '<div class="stack">';
    html += '<div class="kv">' +
      '<div class="k"><span>Sets</span><b>' + ex.sets + '</b></div>' +
      '<div class="k"><span>Reps</span><b>' + ex.reps + '</b></div>' +
      '<div class="k"><span>Rest</span><b>' + ex.rest + '</b></div>' +
      '<div class="k"><span>Start</span><b style="font-size:13px">' + ex.start + '</b></div>' +
      '</div>';
    html += progressCard(ex);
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

    side.innerHTML = '<div class="card">' + cardHead('Where you should feel it') +
      '<div class="card-body" style="display:flex;flex-wrap:wrap;gap:6px">' +
      (ex.feel || []).map(function (m3) { return '<span class="badge b-blue">' + m3 + '</span>'; }).join('') +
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

  function progressCard(ex) {
    var rows = historyFor(ex.id, 8);
    if (rows.length < 2) return '';
    var max = 0;
    for (var i = 0; i < rows.length; i++) if (rows[i].top > max) max = rows[i].top;
    if (!max) return '';
    var bars = '';
    for (var j = 0; j < rows.length; j++) {
      var r = rows[j];
      var h = Math.max(6, Math.round((r.top / max) * 100));
      var d = dateOfKey(r.date);
      bars += '<div class="b"><i style="height:' + h + '%"></i><span>' + d.getDate() + '/' + (d.getMonth() + 1) + '</span></div>';
    }
    var first = rows[0].top, last = rows[rows.length - 1].top;
    var delta = Math.round((last - first) * 10) / 10;
    return '<div class="card">' + cardHead('Your top set over time', null, null,
      '<span class="li-date">' + (delta >= 0 ? '+' : '') + delta + ' kg</span>') +
      '<div class="spark">' + bars + '</div>' +
      '<div style="padding:0 var(--s4) var(--s4)"><div class="hint">Heaviest set each session, last ' + rows.length + '. Now ' + last + ' kg, first was ' + first + ' kg.</div></div></div>';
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
    if (!ex.clip) {
      msg.textContent = 'No 3D guide for this one yet. The written form points beside it are what to follow.';
      return;
    }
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
      log = { date: activeKey(), ex: ex.id, sets: [] };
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
      startActive(todaySessionId());
      db.logs[logKey(ex.id)] = log;
      var s0 = ensureSession(activeKey());
      if (!s0.day) s0.day = todaySessionId();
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

  /* ---------- settings ---------- */
  function chips(key, opts, cur) {
    var html = '<div class="chips" data-chips="' + key + '">';
    for (var i = 0; i < opts.length; i++) {
      var v = opts[i][0], lab = opts[i][1];
      html += '<button data-key="' + key + '" data-val="' + v + '"' + (String(cur) === String(v) ? ' aria-pressed="true"' : '') + '>' + lab + '</button>';
    }
    return html + '</div>';
  }
  function sw(key, on) {
    return '<button class="sw" data-sw="' + key + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="Toggle"><i></i></button>';
  }
  function setRow(title, sub, right) {
    return '<div class="setrow"><div class="tx"><b>' + title + '</b><small>' + sub + '</small></div>' + right + '</div>';
  }
  function renderSettings(day) {
    var c = cfg();
    var theme = document.documentElement.getAttribute('data-theme');
    var html = phead('Settings', 'How the site behaves. Everything you log stays on this phone.');
    html += mobileStats('settings', day);

    html += '<div class="card">' + cardHead('Sessions') +
      setRow('Sessions a week', 'The target the week counter aims at', chips('weekly', [[3, '3'], [4, '4'], [5, '5']], c.weekly)) +
      setRow('Run after every session', 'Minutes on the treadmill at the end', chips('runMin', [[10, '10'], [15, '15'], [20, '20'], [25, '25']], c.runMin)) +
      setRow('Treadmill speed', 'The pace the run card starts at', chips('runSpeed', [[3, '3'], [3.5, '3.5'], [4, '4'], [4.5, '4.5'], [5, '5']], c.runSpeed)) +
      setRow('Treadmill incline', 'The gradient the run card starts at', chips('runIncline', [[5, '5'], [10, '10'], [12, '12'], [15, '15'], [18, '18']], c.runIncline)) +
      setRow('Warm-up at the start', 'Show the ' + PLAN.warmup.minutes + ' minute warm-up on Today', sw('warmup', c.warmup)) +
      setRow('Arms nudge', 'Remind me to add arm moves to a main day', sw('armsNudge', c.armsNudge)) +
      setRow('Rest timer', 'Between sets, when you tick one off', chips('rest', [[0, 'Auto'], [60, '60s'], [90, '90s'], [120, '2m']], c.rest)) +
      '</div>';

    html += '<div class="card">' + cardHead('Appearance') +
      setRow('Theme', 'Dark, light, or follow the phone', chips('theme', [['light', 'Light'], ['dark', 'Dark']], theme)) +
      '</div>';

    html += '<div class="card">' + cardHead('Your data', null, null, '<span class="li-date">on this device</span>') +
      setRow('Export', 'Download everything as a file you can keep', '<button class="btn ghost" id="expBtn">Export' + icon('download') + '</button>') +
      setRow('Import', 'Load a file you exported before', '<button class="btn ghost" id="impBtn">Import' + icon('upload') + '</button>') +
      setRow('Start again', 'Delete every logged set, photo and setting on this device', '<button class="btn ghost" id="resetBtn" style="color:var(--red)">Reset</button>') +
      '<div style="padding:0 var(--s4) var(--s4)"><div class="hint" id="impNote"></div></div>' +
      '<input id="impFile" type="file" accept="application/json,.json" style="display:none">' +
      '</div>';

    html += '<div class="card">' + cardHead('The plan') +
      setRow('Structure', PLAN.days.length + ' sessions: four main days of four exercises, plus abs and arms', '<span class="badge b-grey">v' + (PLAN.version || 1) + '</span>') +
      setRow('Every session', 'Warm-up first, exercises, then ' + PLAN.run.min + '–' + PLAN.run.max + ' min on the treadmill', '') +
      setRow('Days', 'Any session on any day. Today follows what you last did', '') +
      '</div>';

    html += '<p class="credit">3D movement: <a href="https://github.com/cihataykas/talktofit-3d-exercises">TalktoFit 3D Exercises</a> (MIT). Diet and plan from your 28 December PDFs, updated ' + (PLAN.built || 'today') + '.</p>';
    app.innerHTML = html;
    side.innerHTML = sideStats('settings', day) + activityCard(4);

    var btns = app.querySelectorAll('[data-key]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function () {
        var k = this.getAttribute('data-key'), v = this.getAttribute('data-val');
        if (k === 'theme') { setTheme(v); render(); return; }
        setCfg(k, parseInt(v, 10));
        render();
      });
    }
    var sws = app.querySelectorAll('[data-sw]');
    for (var j = 0; j < sws.length; j++) {
      sws[j].addEventListener('click', function () {
        var k = this.getAttribute('data-sw');
        setCfg(k, !cfg()[k]);
        render();
      });
    }
    document.getElementById('expBtn').addEventListener('click', exportData);
    document.getElementById('impBtn').addEventListener('click', function () { document.getElementById('impFile').click(); });
    document.getElementById('impFile').addEventListener('change', importData);
    document.getElementById('resetBtn').addEventListener('click', function () {
      if (!window.confirm('Delete every logged set, photo and setting on this device? This cannot be undone.')) return;
      try { localStorage.removeItem(KEY); } catch (e) {}
      db = readDb();
      save();
      render();
    });
  }
  function exportData() {
    var blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'training-' + todayKey() + '.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { a.remove(); }, 0);
    var n = document.getElementById('impNote');
    if (n) n.textContent = 'Exported. The file is in your downloads.';
  }
  function importData() {
    var input = document.getElementById('impFile');
    var note = document.getElementById('impNote');
    var f = input.files && input.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var d = JSON.parse(reader.result);
        if (!d || typeof d !== 'object') throw new Error('bad');
        var merge = function (a, b) { for (var k in b) if (Object.prototype.hasOwnProperty.call(b, k)) a[k] = b[k]; };
        merge(db.logs, d.logs || {});
        merge(db.photos, d.photos || {});
        merge(db.sessions, d.sessions || {});
        merge(db.pick, d.pick || {});
        merge(db.settings, d.settings || {});
        save();
        render();
        var n2 = document.getElementById('impNote');
        if (n2) n2.textContent = 'Imported. Your logged sets are back.';
      } catch (e) {
        if (note) note.textContent = 'That file did not read as an export from this site.';
      }
    };
    reader.readAsText(f);
  }

  /* ---------- history import ----------
     His old sessions never live in this file: the public bundle carries only this
     reader. Open the site with #import=<encoded json> once and the sessions are
     written into this device's storage, then the hash is stripped. */
  function b64decodeJson(str) {
    var b = str.replace(/-/g, '+').replace(/_/g, '/');
    while (b.length % 4) b += '=';
    return JSON.parse(decodeURIComponent(escape(atob(b))));
  }
  function importFromHash() {
    var h = location.hash.replace(/^#/, '');
    if (h.indexOf('import=') !== 0) return false;
    var payload;
    try {
      payload = b64decodeJson(h.slice(7));
    } catch (e) {
      try { payload = JSON.parse(decodeURIComponent(h.slice(7))); } catch (e2) { payload = null; }
    }
    if (!payload || !payload.sessions) return false;
    var added = 0;
    for (var i = 0; i < payload.sessions.length; i++) {
      var sd = payload.sessions[i];
      if (!sd || !sd.key) continue;
      var rec = db.sessions[sd.key];
      if (!rec) { rec = db.sessions[sd.key] = { day: sd.day, done: true, imported: true }; added++; }
      if (sd.run && !rec.run) rec.run = sd.run;
      if (sd.logs) {
        for (var exId in sd.logs) {
          var lk = sd.key + '|' + exId;
          if (db.logs[lk]) continue;
          db.logs[lk] = { date: sd.key, ex: exId, imported: true, sets: sd.logs[exId].map(function (x) {
            return { w: String(x.w), r: String(x.r), done: true };
          }) };
        }
      }
    }
    save();
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
    if (added) setTimeout(function () { alert(added + ' past ' + (added === 1 ? 'session' : 'sessions') + ' added to your history.'); }, 300);
    return true;
  }

  /* ---------- boot ---------- */
  initTheme();
  // Coming back to the site mid-session must land on the session, not on the last
  // tab he happened to be looking at. iOS restores the old #/plan URL, so fix it here.
  importFromHash();
  (function () {
    if (!activeRec()) return;
    var h = location.hash.replace(/^#/, '');
    if (h !== '' && h.indexOf('/ex/') !== 0) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
    }
  })();
  // Elapsed time is always recomputed from the stored start timestamp, so time spent
  // with Safari in the background (timers throttled) is not lost when he comes back.
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible' || !activeRec()) return;
    tickClock();
    if (!clock) clock = setInterval(tickClock, 1000);
  });
  window.addEventListener('pageshow', function () { if (activeRec()) tickClock(); });

  render();
})();
