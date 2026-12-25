/* =========================================================================
   حصّالة · Hassala — app engine
   Fully offline. No network calls. Data lives in localStorage.
   ========================================================================= */
(function () {
  'use strict';

  var LS_KEY = 'hassala.state.v1';

  /* ------------------------------------------------------------------ misc */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function ymd(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function todayStr() { return ymd(new Date()); }
  function parseDay(s) { var p = String(s).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function daysBetween(a, b) { return Math.round((parseDay(b) - parseDay(a)) / 864e5); }

  /* ------------------------------------------------------------- defaults */
  var DEFAULT = {
    v: 1,
    lang: 'ar',
    theme: 'aurora',
    currency: 'DZD',
    pro: false,
    pin: '',
    sound: true,
    haptics: true,
    welcomed: false,
    active: null,
    goals: [],
    deposits: [],
    streak: { count: 0, best: 0, last: null },
    ch: {
      w52: { joined: false, base: 100, marks: [] },
      ns: { joined: false, marks: [] },
      d100: { joined: false, marks: [] }
    }
  };

  var S = JSON.parse(JSON.stringify(DEFAULT));
  var current = 'home';
  var lastShown = {};

  function L() { return window.T[S.lang] || window.T.ar; }
  function t(k) { var v = L()[k]; return v === undefined ? k : v; }

  function load() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        S = Object.assign(JSON.parse(JSON.stringify(DEFAULT)), parsed);
        S.streak = Object.assign({ count: 0, best: 0, last: null }, parsed.streak || {});
        S.ch = Object.assign(JSON.parse(JSON.stringify(DEFAULT.ch)), parsed.ch || {});
      }
    } catch (e) { }
  }
  function save() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(S)); } catch (e) { }
  }

  /* ------------------------------------------------------------- currency */
  function curObj() {
    for (var i = 0; i < window.currencies.length; i++) if (window.currencies[i].code === S.currency) return window.currencies[i];
    return window.currencies[0];
  }
  function fmtNum(n) {
    var c = curObj();
    try {
      return new Intl.NumberFormat(L().locale, { maximumFractionDigits: c.dec, minimumFractionDigits: 0 }).format(n);
    } catch (e) { return Math.round(n).toLocaleString(); }
  }
  function fmt(n) { return fmtNum(n) + ' ' + curObj().symbol; }
  function fmtShort(n) {
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M';
    if (n >= 1e4) return Math.round(n / 1e3) + 'K';
    return fmtNum(n);
  }

  /* -------------------------------------------------------------- native */
  var N = {
    isNative: function () { return !!(window.Android && window.Android.isNative && window.Android.isNative()); },
    haptic: function (ms) {
      if (!S.haptics) return;
      try {
        if (window.Android && window.Android.haptic) window.Android.haptic(ms || 12);
        else if (navigator.vibrate) navigator.vibrate(ms || 12);
      } catch (e) { }
    },
    toast: function (m) { toast(m); },
    share: function (dataUrl, name) {
      try {
        if (window.Android && window.Android.shareImage) { window.Android.shareImage(dataUrl, name); return true; }
      } catch (e) { }
      var a = document.createElement('a');
      a.href = dataUrl; a.download = name || 'hassala.png'; a.click();
      return false;
    },
    saveFile: function (dataUrl, name, mime) {
      try {
        if (window.Android && window.Android.saveFile) { window.Android.saveFile(dataUrl, name, mime); return true; }
      } catch (e) { }
      var a = document.createElement('a');
      a.href = dataUrl; a.download = name; a.click();
      return false;
    }
  };

  /* --------------------------------------------------------------- sound */
  var actx = null;
  function tone(freq, dur, type, gain, delay) {
    if (!S.sound) return;
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      var o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      var st = actx.currentTime + (delay || 0);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(gain || 0.12, st + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
      o.connect(g); g.connect(actx.destination);
      o.start(st); o.stop(st + dur + 0.02);
    } catch (e) { }
  }
  function sfx(kind) {
    if (kind === 'coin') { tone(1180, 0.10, 'triangle', 0.10); tone(1580, 0.16, 'triangle', 0.075, 0.055); }
    else if (kind === 'tap') { tone(420, 0.05, 'sine', 0.05); }
    else if (kind === 'win') { [660, 880, 1100, 1320].forEach(function (f, i) { tone(f, 0.22, 'triangle', 0.085, i * 0.075); }); }
    else if (kind === 'err') { tone(200, 0.16, 'sawtooth', 0.05); }
  }

  /* ---------------------------------------------------------------- toast */
  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2100);
  }

  /* ------------------------------------------------------------- confetti */
  var cvs = null, ctx2 = null, parts = [], rafId = null;
  function initConfetti() {
    cvs = $('#confetti');
    ctx2 = cvs.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
  }
  function resize() {
    if (!cvs) return;
    cvs.width = window.innerWidth * (window.devicePixelRatio || 1);
    cvs.height = window.innerHeight * (window.devicePixelRatio || 1);
    cvs.style.width = window.innerWidth + 'px';
    cvs.style.height = window.innerHeight + 'px';
  }
  function confetti(opts) {
    opts = opts || {};
    var colors = opts.colors || ['#37e6a8', '#f5c86b', '#8b7cff', '#ffffff', '#6cf5c4'];
    var n = opts.count || 90;
    var cx = window.innerWidth / 2, cy = window.innerHeight * (opts.y || 0.42);
    for (var i = 0; i < n; i++) {
      var ang = Math.random() * Math.PI * 2, sp = 3 + Math.random() * 9;
      parts.push({
        x: cx, y: cy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 4,
        g: 0.16 + Math.random() * 0.1, r: 2 + Math.random() * 5,
        c: colors[(Math.random() * colors.length) | 0],
        a: 1, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.4,
        square: Math.random() > 0.45
      });
    }
    if (!rafId) loop();
  }
  function loop() {
    rafId = requestAnimationFrame(loop);
    var dpr = window.devicePixelRatio || 1;
    ctx2.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.vy += p.g; p.vx *= 0.995; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      p.a -= 0.006;
      if (p.a <= 0 || p.y > window.innerHeight + 40) { parts.splice(i, 1); continue; }
      ctx2.save();
      ctx2.globalAlpha = Math.max(0, p.a);
      ctx2.translate(p.x, p.y); ctx2.rotate(p.rot);
      ctx2.fillStyle = p.c;
      if (p.square) ctx2.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * 1.6);
      else { ctx2.beginPath(); ctx2.arc(0, 0, p.r / 1.5, 0, 6.29); ctx2.fill(); }
      ctx2.restore();
    }
    if (!parts.length) { cancelAnimationFrame(rafId); rafId = null; ctx2.clearRect(0, 0, window.innerWidth, window.innerHeight); }
  }

  /* ------------------------------------------------------------ aggregate */
  function activeGoal() {
    if (!S.goals.length) return null;
    for (var i = 0; i < S.goals.length; i++) if (S.goals[i].id === S.active) return S.goals[i];
    return S.goals[0];
  }
  function totalSaved() {
    return S.goals.reduce(function (a, g) { return a + (g.saved || 0); }, 0);
  }
  function weekSum() {
    var today = todayStr();
    return S.deposits.filter(function (d) { return daysBetween(d.d, today) < 7; })
      .reduce(function (a, d) { return a + d.a; }, 0);
  }
  function goalDaysLeft(g) { return g.deadline ? daysBetween(todayStr(), g.deadline) : null; }
  function dailyNeeded(g) {
    var left = Math.max(0, (g.target || 0) - (g.saved || 0));
    var d = goalDaysLeft(g);
    if (d === null || d <= 0) return left;
    return Math.ceil(left / d);
  }
  function pct(g) { return g && g.target ? clamp((g.saved || 0) / g.target, 0, 1) : 0; }

  /* -------------------------------------------------------------- streaks */
  function touchStreak() {
    var today = todayStr();
    if (S.streak.last === today) return;
    var diff = S.streak.last ? daysBetween(S.streak.last, today) : 999;
    S.streak.count = diff === 1 ? S.streak.count + 1 : 1;
    S.streak.last = today;
    S.streak.best = Math.max(S.streak.best || 0, S.streak.count);
  }

  /* ---------------------------------------------------------------- add $ */
  function addDeposit(goalId, amount, note, silent) {
    amount = Math.round(Number(amount));
    if (!amount || amount <= 0) return false;
    var g = null;
    for (var i = 0; i < S.goals.length; i++) if (S.goals[i].id === goalId) g = S.goals[i];
    if (!g) return false;
    var dep = { id: uid(), g: g.id, a: amount, d: todayStr(), t: Date.now(), note: note || '' };
    S.deposits.push(dep);
    g.saved = (g.saved || 0) + amount;
    touchStreak();
    save();
    if (!silent) {
      hapticAndSound();
      var wrap = $('.jar-wrap');
      if (wrap) dropCoin(wrap);
      confetti({ count: amount >= 1000 ? 120 : 70 });
      if (pct(g) >= 1) { sfx('win'); setTimeout(function () { confetti({ count: 160, y: 0.3 }); }, 240); toast(t('goal_reached')); }
      else toast(t('deposited'));
    }
    return dep;
  }
  function hapticAndSound() { N.haptic(16); sfx('coin'); }

  function dropCoin(wrap) {
    var c = document.createElement('div');
    c.className = 'coin-fly';
    wrap.appendChild(c);
    for (var i = 0; i < 6; i++) {
      var s = document.createElement('i');
      s.className = 'splash-coin';
      s.style.insetInlineStart = '50%';
      s.style.bottom = '34px';
      s.style.setProperty('--dx', (Math.random() * 90 - 45) + 'px');
      s.style.setProperty('--dy', (-Math.random() * 60 - 10) + 'px');
      wrap.appendChild(s);
      (function (node, delay) {
        setTimeout(function () { node.classList.add('go'); }, delay);
        setTimeout(function () { node.remove(); }, delay + 900);
      })(s, 620 + i * 40);
    }
    setTimeout(function () { c.remove(); }, 1100);
  }

  /* ---------------------------------------------------------------- jar */
  function jarSVG(p) {
    var y = 226 - 172 * p;
    var showCoins = p > 0.12;
    return '' +
      '<svg viewBox="0 0 196 244" fill="none">' +
      '<defs>' +
      '<linearGradient id="gGold" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#fff1cd"/><stop offset=".45" stop-color="#f5c86b"/><stop offset="1" stop-color="#c9922c"/></linearGradient>' +
      '<linearGradient id="gLiq" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#7bf8cd"/><stop offset=".55" stop-color="#37e6a8"/><stop offset="1" stop-color="#0d9a72"/></linearGradient>' +
      '<linearGradient id="gGlass" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#ffffff" stop-opacity=".16"/><stop offset=".5" stop-color="#ffffff" stop-opacity=".04"/><stop offset="1" stop-color="#ffffff" stop-opacity=".12"/></linearGradient>' +
      '<clipPath id="cJar"><rect x="30" y="52" width="136" height="176" rx="36"/></clipPath>' +
      '</defs>' +
      /* glow base */
      '<ellipse cx="98" cy="236" rx="62" ry="9" fill="#37e6a8" opacity=".2"/>' +
      /* lid */
      '<rect x="64" y="22" width="68" height="26" rx="13" fill="url(#gGold)"/>' +
      '<rect x="70" y="27" width="56" height="7" rx="3.5" fill="#fff6dd" opacity=".7"/>' +
      '<rect x="74" y="46" width="48" height="12" rx="6" fill="url(#gGlass)" stroke="#9ff5da" stroke-opacity=".45" stroke-width="1.6"/>' +
      /* body */
      '<g clip-path="url(#cJar)">' +
      '<rect x="30" y="52" width="136" height="176" fill="url(#gGlass)"/>' +
      '<g style="transform:translateY(' + y + 'px);transition:transform 1.25s cubic-bezier(.22,1,.36,1)">' +
      '<path class="liquid-wave" d="M-60 0 q28 -12 56 0 t56 0 t56 0 t56 0 t56 0 t56 0 t56 0 t56 0 V248 H-60 Z" fill="url(#gLiq)"/>' +
      '</g>' +
      (showCoins ?
        '<ellipse cx="78" cy="205" rx="15" ry="9" fill="url(#gGold)" opacity=".95"/>' +
        '<ellipse cx="113" cy="209" rx="15" ry="9" fill="url(#gGold)" opacity=".95"/>' +
        '<ellipse cx="95" cy="190" rx="15" ry="9" fill="url(#gGold)" opacity=".95"/>' +
        '<ellipse cx="95" cy="187" rx="6" ry="3" fill="#fff8e2" opacity=".8"/>' : '') +
      '<circle class="bubble" cx="68" cy="212" r="3.4" fill="#ffffff" opacity=".55"/>' +
      '<circle class="bubble b2" cx="120" cy="216" r="2.6" fill="#ffffff" opacity=".5"/>' +
      '<circle class="bubble b3" cx="96" cy="214" r="2" fill="#ffffff" opacity=".45"/>' +
      '<rect x="40" y="78" width="11" height="70" rx="5.5" fill="#ffffff" opacity=".1"/>' +
      '</g>' +
      '<rect x="30" y="52" width="136" height="176" rx="36" stroke="#a8ffe4" stroke-opacity=".55" stroke-width="2.4"/>' +
      '<path d="M46 66c8-6 20-9 30-9" stroke="#ffffff" stroke-opacity=".5" stroke-width="3" stroke-linecap="round"/>' +
      '</svg>';
  }

  /* -------------------------------------------------------------- helpers */
  function animateNumber(node, to, dec) {
    if (!node) return;
    var key = node.dataset.nk || 'x';
    var from = lastShown[key] || 0;
    lastShown[key] = to;
    var start = performance.now(), dur = 900;
    function step(now) {
      var k = clamp((now - start) / dur, 0, 1);
      var e = 1 - Math.pow(1 - k, 3);
      var val = from + (to - from) * e;
      node.textContent = fmtNum(Math.round(val));
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  function ringHTML(p, size, color, label) {
    size = size || 46;
    var r = size / 2 - 4, c = 2 * Math.PI * r, off = c * (1 - p);
    return '<div class="ring" style="width:' + size + 'px;height:' + size + 'px">' +
      '<svg width="' + size + '" height="' + size + '">' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" stroke="var(--stroke)" stroke-width="4" fill="none"/>' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" stroke="' + (color || 'var(--mint)') + '" stroke-width="4" fill="none" stroke-linecap="round" stroke-dasharray="' + c + '"  stroke-dashoffset="' + off + '" style="transition:stroke-dashoffset 1.2s cubic-bezier(.22,1,.36,1)"/>' +
      '</svg><div class="pct">' + (label !== undefined ? label : Math.round(p * 100) + '%') + '</div></div>';
  }

  /* -------------------------------------------------------------- screens */
  function renderHome() {
    var g = activeGoal();
    var total = totalSaved();
    var p = pct(g);
    var streak = S.streak.count || 0;
    $('#brandName').textContent = t('app');
    $('#brandSub').textContent = t('tagline');
    $('#streakTxt').textContent = streak + ' ' + t('streak');
    $('#streakPill').style.display = streak ? 'flex' : 'none';

    var html = '<div class="stag">';
    /* hero card */
    html += '<div class="hero">' +
      '<div class="hero-label">' + (g ? t('total_saved') : t('app')) + '</div>' +
      '<div class="hero-amount"><span class="hero-num" id="heroAmt" data-nk="total">0</span><span class="hero-cur">' + curObj().symbol + '</span></div>' +
      '<div class="hero-goal">' + (g ? ('<b>' + escapeHTML(g.name) + '</b> · ' + t('of_goal') + ' ' + fmt(g.target)) : t('no_goals_hint')) + '</div>' +
      '</div>';

    /* jar */
    html += '<div class="jar-wrap"><div class="jar-glow"></div>' + jarSVG(p) + '</div>';

    /* cta */
    html += '<button class="btn" data-action="openDeposit"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>' + t('add_money') + '</button>';
    html += '<div class="chips">' +
      [100, 500, 1000].map(function (v) { return '<div class="chip" data-action="quick" data-amount="' + v + '">+ ' + fmtShort(v) + '</div>'; }).join('') +
      '<div class="chip add" data-action="openDeposit">' + t('custom') + '</div>' +
      '</div>';

    /* today target */
    if (g) {
      var need = dailyNeeded(g), dl = goalDaysLeft(g);
      html += '<div class="card sheen mt14" style="display:flex;align-items:center;gap:14px">' +
        '<div style="flex:1">' +
        '<div class="muted">' + t('today_target') + '</div>' +
        '<div class="mono" style="font-size:22px;font-weight:800;letter-spacing:-.5px;margin-top:2px">' + fmt(need) + '</div>' +
        '<div class="muted" style="margin-top:3px">' + (dl !== null && dl > 0 ? dl + ' ' + t('days_left') : t('remaining') + ' ' + fmt(Math.max(0, g.target - g.saved))) + '</div>' +
        '</div>' + ringHTML(p, 60) + '</div>';
    }

    /* tiles */
    html += '<div class="stats-row">' +
      '<div class="tile"><div class="ic">📈</div><div class="v mono">' + fmtShort(weekSum()) + '</div><div class="k">' + t('week') + '</div></div>' +
      '<div class="tile"><div class="ic">🎯</div><div class="v mono">' + S.goals.length + '</div><div class="k">' + t('goals') + '</div></div>' +
      '<div class="tile"><div class="ic">🔥</div><div class="v mono">' + (S.streak.best || 0) + '</div><div class="k">' + t('best_streak') + '</div></div>' +
      '</div>';

    /* goals preview */
    html += '<div class="sec-title"><h2>' + t('my_goals') + '</h2><span class="more" data-action="go" data-screen="goals">' + t('nav_goals') + ' →</span></div>';
    if (!S.goals.length) {
      html += '<div class="card empty" data-action="openGoalNew"><div class="big">🏺</div><div>' + t('no_goals') + '</div><div class="muted mt8">' + t('no_goals_hint') + '</div></div>';
    } else {
      html += '<div class="card">' + S.goals.slice(0, 3).map(goalRow).join('') + '</div>';
    }

    /* premium teaser */
    if (!S.pro) {
      html += '<div class="card mt14" data-action="premium" style="display:flex;align-items:center;gap:12px;background:linear-gradient(150deg,rgba(245,200,107,.16),rgba(139,124,255,.1))">' +
        '<div style="font-size:24px">👑</div>' +
        '<div style="flex:1"><div style="font-weight:800;font-size:13.5px">' + t('premium_p') + '</div><div class="muted">' + t('free_note') + '</div></div>' +
        '<div class="badge-pro">PRO</div></div>';
    }
    html += '</div>';

    $('#s-home').innerHTML = html;
    animateNumber($('#heroAmt'), Math.round(g ? g.saved || 0 : 0));
    lastShown.total = Math.round(g ? g.saved || 0 : 0);
    if (!g && total) { }
  }

  function goalRow(g) {
    var p = pct(g);
    var dl = goalDaysLeft(g);
    return '<div class="goal-card" data-action="openGoal" data-id="' + g.id + '">' +
      '<div class="goal-emoji">' + (g.emoji || '🏺') + '</div>' +
      '<div class="goal-main">' +
      '<div class="goal-name">' + escapeHTML(g.name) + (p >= 1 ? ' <span style="color:var(--mint);font-size:11px">✓ ' + t('completed') + '</span>' : '') + '</div>' +
      '<div class="goal-meta">' + fmt(g.saved || 0) + ' / ' + fmt(g.target) + (dl !== null && dl > 0 ? ' · ' + dl + ' ' + t('days_left') : '') + '</div>' +
      '<div class="bar"><i style="width:' + (p * 100) + '%"></i></div>' +
      '</div>' + ringHTML(p, 44) + '</div>';
  }

  function renderGoals() {
    var html = '<div class="stag">';
    html += '<div class="sec-title"><h2 style="font-size:19px">' + t('my_goals') + '</h2>' +
      (S.goals.length ? '<span class="more" data-action="openGoalNew">+ ' + t('new_goal') + '</span>' : '') + '</div>';
    if (!S.goals.length) {
      html += '<div class="card empty"><div class="big">🎯</div><div>' + t('no_goals') + '</div><div class="muted mt8">' + t('no_goals_hint') + '</div>' +
        '<button class="btn mt18" data-action="openGoalNew">' + t('new_goal') + '</button></div>';
    } else {
      html += S.goals.map(function (g) {
        var p = pct(g), dl = goalDaysLeft(g);
        return '<div class="card mt14" data-action="openGoal" data-id="' + g.id + '">' +
          '<div style="display:flex;align-items:center;gap:13px">' +
          '<div class="goal-emoji" style="width:52px;height:52px;font-size:24px">' + (g.emoji || '🏺') + '</div>' +
          '<div style="flex:1;min-width:0">' +
          '<div class="goal-name" style="font-size:15px">' + escapeHTML(g.name) + '</div>' +
          '<div class="goal-meta">' + (dl !== null ? (dl > 0 ? dl + ' ' + t('days_left') : t('completed')) : '') + '</div></div>' +
          ringHTML(p, 52) + '</div>' +
          '<div class="bar mt14"><i style="width:' + (p * 100) + '%"></i></div>' +
          '<div style="display:flex;justify-content:space-between;margin-top:9px;font-size:12px">' +
          '<span class="mono" style="font-weight:800;color:var(--mint)">' + fmt(g.saved || 0) + '</span>' +
          '<span class="muted">' + t('target') + ': ' + fmt(g.target) + '</span></div>' +
          '<div style="display:flex;gap:8px;margin-top:12px">' +
          '<button class="btn sm" data-action="depositTo" data-id="' + g.id + '">' + t('deposit') + '</button>' +
          '<button class="btn ghost sm" data-action="openGoal" data-id="' + g.id + '">' + t('daily_needed') + ' ' + fmt(dailyNeeded(g)) + '</button>' +
          '</div></div>';
      }).join('');
      html += '<button class="btn ghost mt14" data-action="openGoalNew">+ ' + t('new_goal') + '</button>';
      if (!S.pro && S.goals.length >= 3) html += '<div class="muted center mt14">' + t('free_note') + ' · <span style="color:var(--gold)" data-action="premium">PRO</span></div>';
    }
    html += '</div>';
    $('#s-goals').innerHTML = html;
  }

  function cellGrid(chKey, total, cols) {
    var st = S.ch[chKey];
    var marks = st.marks || [];
    var next = -1;
    for (var i = 0; i < total; i++) { if (!marks[i]) { next = i; break; } }
    var out = '<div class="cells" style="grid-template-columns:repeat(' + cols + ',1fr)">';
    for (var j = 0; j < total; j++) {
      out += '<div class="cell' + (marks[j] ? ' on' : '') + (j === next ? ' next' : '') + '" data-action="cell" data-ch="' + chKey + '" data-i="' + j + '" title="' + (j + 1) + '"></div>';
    }
    return out + '</div>';
  }

  function chCard(key, title, desc, total, cols, extra) {
    var st = S.ch[key];
    var marks = (st.marks || []).filter(Boolean).length;
    var p = marks / total;
    var body = '';
    if (!st.joined) {
      body = '<button class="btn mt14" data-action="join" data-ch="' + key + '">' + t('join') + '</button>';
    } else {
      body = '<div class="bar mt14"><i style="width:' + (p * 100) + '%"></i></div>' +
        '<div style="display:flex;justify-content:space-between;margin-top:7px;font-size:11.5px" class="muted"><span dir="ltr">' + marks + ' / ' + total + '</span><span dir="ltr">' + Math.round(p * 100) + '%</span></div>' +
        cellGrid(key, total, cols) +
        '<div class="muted mt8" style="font-size:11px">' + t('tap_mark') + '</div>' + (extra || '');
    }
    return '<div class="card mt14">' +
      '<div style="display:flex;align-items:center;gap:12px">' +
      '<div class="goal-emoji" style="font-size:22px">' + (key === 'w52' ? '📅' : key === 'ns' ? '🚫' : '💯') + '</div>' +
      '<div style="flex:1"><div style="font-weight:800;font-size:14.5px">' + title + '</div>' +
      '<div class="muted" style="margin-top:2px;line-height:1.55">' + desc + '</div></div>' +
      (st.joined ? ringHTML(p, 46) : '') +
      '</div>' + body + '</div>';
  }

  function renderChallenges() {
    var html = '<div class="stag">';
    html += '<div class="sec-title"><h2 style="font-size:19px">' + t('challenges') + '</h2></div>';
    html += chCard('w52', t('ch52'), t('ch52d'), 52, 13,
      '<div class="field mt14" style="margin-bottom:0"><label>' + t('amount') + ' / ' + t('week') + '</label>' +
      '<input class="input" id="w52base" type="number" inputmode="numeric" value="' + (S.ch.w52.base || 100) + '" data-action="w52base"></div>');
    html += chCard('ns', t('ch_ns'), t('ch_nsd'), 30, 10);
    html += chCard('d100', t('ch100'), t('ch100d'), 100, 10);
    html += '</div>';
    $('#s-ch').innerHTML = html;
    var inp = $('#w52base');
    if (inp) inp.addEventListener('change', function () {
      S.ch.w52.base = Math.max(1, Number(inp.value) || 100); save();
    });
  }

  function weekBuckets(n) {
    var out = [], today = parseDay(todayStr());
    for (var i = n - 1; i >= 0; i--) {
      var end = new Date(today.getTime() - i * 7 * 864e5);
      var start = new Date(end.getTime() - 6 * 864e5);
      var sum = S.deposits.filter(function (d) {
        var dd = parseDay(d.d);
        return dd >= start && dd <= end;
      }).reduce(function (a, d) { return a + d.a; }, 0);
      out.push({ sum: sum, label: i === 0 ? L().week_short : String(n - i) });
    }
    return out;
  }

  function renderStats() {
    var buckets = weekBuckets(8);
    var max = Math.max.apply(null, buckets.map(function (b) { return b.sum; }).concat([1]));
    var total = totalSaved();
    var avg = Math.round(buckets.reduce(function (a, b) { return a + b.sum; }, 0) / 8);
    var html = '<div class="stag">';
    html += '<div class="sec-title"><h2 style="font-size:19px">' + t('stats') + '</h2></div>';

    html += '<div class="card"><div class="muted">' + t('last8') + '</div>' +
      '<div class="bars">' + buckets.map(function (b) {
        return '<div class="bar-col"><i data-h="' + Math.round((b.sum / max) * 100) + '"></i><span>' + b.label + '</span></div>';
      }).join('') + '</div></div>';

    html += '<div class="stats-row">' +
      '<div class="tile"><div class="v mono">' + fmtShort(total) + '</div><div class="k">' + t('total') + '</div></div>' +
      '<div class="tile"><div class="v mono">' + fmtShort(avg) + '</div><div class="k">' + t('avg_week') + '</div></div>' +
      '<div class="tile"><div class="v mono">' + (S.streak.best || 0) + '</div><div class="k">' + t('best_streak') + '</div></div>' +
      '</div>';

    /* donut */
    var colors = ['#37e6a8', '#f5c86b', '#8b7cff', '#ff7a90', '#6cf5c4', '#7fb2ff'];
    var gs = S.goals.filter(function (g) { return (g.saved || 0) > 0; }).sort(function (a, b) { return b.saved - a.saved; }).slice(0, 5);
    var gsTotal = gs.reduce(function (a, g) { return a + g.saved; }, 0) || 1;
    var R = 44, C = 2 * Math.PI * R, acc = 0;
    var donut = gs.length ? '<svg width="108" height="108" viewBox="0 0 108 108">' +
      '<circle cx="54" cy="54" r="' + R + '" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="13"/>' +
      gs.map(function (g, i) {
        var frac = g.saved / gsTotal, dash = C * frac, off = C * acc; acc += frac;
        return '<circle cx="54" cy="54" r="' + R + '" fill="none" stroke="' + colors[i % colors.length] + '" stroke-width="13" stroke-linecap="round" stroke-dasharray="' + Math.max(0, dash - 3) + ' ' + C + '" stroke-dashoffset="' + (-off) + '"/>';
      }).join('') + '</svg>' : '<div class="empty" style="padding:0;font-size:11px">' + t('no_data_yet') + '</div>';

    html += '<div class="card mt14"><div class="muted">' + t('distribution') + '</div>' +
      '<div class="donut-wrap mt14"><div class="donut">' + donut + '<div class="center"><div class="mono" style="font-size:13px;font-weight:800">' + fmtShort(gs.length ? gsTotal : 0) + '</div></div></div>' +
      '<div class="legend">' + (gs.length ? gs.map(function (g, i) {
        return '<div class="legend-item"><span class="dot" style="background:' + colors[i % colors.length] + '"></span>' + escapeHTML(g.name) + '<span style="margin-inline-start:auto" class="mono muted">' + Math.round(g.saved / gsTotal * 100) + '%</span></div>';
      }).join('') : '<div class="muted">—</div>') + '</div></div></div>';

    /* advanced (pro) */
    var proj = Math.round(avg * 52);
    html += '<div class="card mt14' + (S.pro ? '' : ' locked') + '">' +
      '<div style="font-weight:800;font-size:14px;margin-bottom:6px">' + t('advanced') + '</div>' +
      '<div class="list-row" style="border:0"><div class="ic">📅</div><div class="lbl">' + t('avg_week') + ' × 52</div><div class="val mono">' + fmt(proj) + '</div></div>' +
      '<div class="list-row" style="border:0"><div class="ic">🧮</div><div class="lbl">' + t('total') + ' / ' + t('goal') + '</div><div class="val mono">' + S.deposits.length + '</div></div>' +
      '<div class="list-row" style="border:0"><div class="ic">🔥</div><div class="lbl">' + t('best_streak') + '</div><div class="val mono">' + (S.streak.best || 0) + ' ' + t('day') + '</div></div>' +
      (S.pro ? '' : '<div class="lock-veil" data-action="premium">🔒 ' + t('unlocked_pro') + '</div>') +
      '</div>';

    html += '</div>';
    $('#s-stats').innerHTML = html;

    requestAnimationFrame(function () {
      $$('#s-stats .bars i').forEach(function (b) {
        b.style.height = Math.max(4, Number(b.dataset.h)) + '%';
      });
    });
  }

  function renderSettings() {
    var themes = [['aurora', '🌌 Aurora'], ['gold', '👑 Gold'], ['day', '☀️ Daylight']];
    var html = '<div class="stag">';
    html += '<div class="sec-title"><h2 style="font-size:19px">' + t('settings') + '</h2></div>';

    if (!S.pro) {
      html += '<div class="card" style="background:linear-gradient(150deg,rgba(245,200,107,.2),rgba(139,124,255,.12));cursor:pointer" data-action="premium">' +
        '<div style="display:flex;align-items:center;gap:12px"><div style="font-size:26px">👑</div>' +
        '<div style="flex:1"><div style="font-weight:800;font-size:15px">' + t('premium_p') + '</div><div class="muted">' + t('premium_sub') + '</div></div></div>' +
        '<button class="btn gold mt14">' + t('upgrade') + '</button></div>';
    } else {
      html += '<div class="card"><div style="display:flex;align-items:center;gap:10px"><div style="font-size:22px">👑</div><div style="font-weight:800">' + t('premium_p') + '</div><span class="badge-pro">PRO</span></div></div>';
    }

    html += '<div class="card mt14"><div class="list-row" style="cursor:default"><div class="ic">🌐</div><div class="lbl">' + t('language') + '</div></div>' +
      '<div class="seg" style="margin-top:6px">' +
      [['ar', 'العربية'], ['en', 'English'], ['fr', 'Français']].map(function (l) {
        return '<button class="' + (S.lang === l[0] ? 'on' : '') + '" data-action="lang" data-v="' + l[0] + '">' + l[1] + '</button>';
      }).join('') + '</div></div>';

    html += '<div class="card mt14"><div class="list-row" style="cursor:default"><div class="ic">💱</div><div class="lbl">' + t('currency') + '</div></div>' +
      '<select class="input mt8" data-action="currency">' +
      window.currencies.map(function (c) {
        return '<option value="' + c.code + '"' + (S.currency === c.code ? ' selected' : '') + '>' + c.code + ' — ' + c.symbol + '</option>';
      }).join('') + '</select></div>';

    html += '<div class="card mt14"><div class="list-row" style="cursor:default"><div class="ic">🎨</div><div class="lbl">' + t('theme') + '</div></div>' +
      '<div class="seg" style="margin-top:6px">' + themes.map(function (th) {
        return '<button class="' + (S.theme === th[0] ? 'on' : '') + '" data-action="theme" data-v="' + th[0] + '">' + th[1] + '</button>';
      }).join('') + '</div></div>';

    html += '<div class="card mt14' + (S.pro ? '' : ' locked') + '">' +
      '<div class="list-row" data-action="togglePin"><div class="ic">🔐</div><div class="lbl">' + (S.pin ? t('change_pin') : t('set_pin')) + '</div><div class="chev">›</div></div>' +
      (S.pin ? '<div class="list-row" data-action="removePin"><div class="ic">🗑️</div><div class="lbl">' + t('remove_pin') + '</div><div class="chev">›</div></div>' : '') +
      '<div class="list-row" data-action="toggleSound"><div class="ic">🔊</div><div class="lbl">' + t('sound') + '</div><div class="val">' + (S.sound ? 'ON' : 'OFF') + '</div></div>' +
      '<div class="list-row" data-action="toggleHaptics"><div class="ic">📳</div><div class="lbl">' + t('haptics') + '</div><div class="val">' + (S.haptics ? 'ON' : 'OFF') + '</div></div>' +
      (S.pro ? '' : '<div class="lock-veil" data-action="premium">🔒 ' + t('unlocked_pro') + '</div>') +
      '</div>';

    html += '<div class="card mt14">' +
      '<div class="list-row" data-action="export"><div class="ic">📤</div><div class="lbl">' + t('export_data') + '</div><div class="chev">›</div></div>' +
      '<div class="list-row" data-action="import"><div class="ic">📥</div><div class="lbl">' + t('import_data') + '</div><div class="chev">›</div></div>' +
      '<div class="list-row" data-action="share"><div class="ic">🖼️</div><div class="lbl">' + t('share_card') + '</div><div class="chev">›</div></div>' +
      '</div>';

    html += '<div class="card mt14"><div class="list-row" data-action="about"><div class="ic">ℹ️</div><div class="lbl">' + t('about') + '</div><div class="val">v' + (window.APP_VERSION || '1.0.0') + '</div></div></div>';
    html += '<div class="center muted mt18" style="padding-bottom:8px">' + t('app') + ' · ' + t('tagline') + '</div>';
    html += '</div>';
    $('#s-set').innerHTML = html;

    var sel = $('[data-action="currency"]', $('#s-set'));
    if (sel) sel.addEventListener('change', function () {
      S.currency = sel.value; save(); renderSettings(); renderHome(); toast(t('saved_ok'));
    });
  }

  function escapeHTML(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function renderAll() {
    renderHome(); renderGoals(); renderChallenges(); renderStats(); renderSettings();
  }

  /* ---------------------------------------------------------------- router */
  function go(screen) {
    if (screen === current) {
      var sc = $('#s-' + screen);
      if (sc) sc.scrollTop = 0;
      return;
    }
    current = screen;
    $$('.screen').forEach(function (s) { s.classList.remove('active'); });
    var el = $('#s-' + screen);
    if (el) { el.classList.add('active'); el.scrollTop = 0; }
    $$('.nav-item').forEach(function (n) {
      n.classList.toggle('active', n.dataset.screen === screen);
    });
    N.haptic(8); sfx('tap');
    if (screen === 'stats') renderStats();
  }

  /* ---------------------------------------------------------------- sheets */
  function openSheet(html) {
    var sheet = $('#sheet');
    sheet.innerHTML = '<div class="grabber"></div><button class="sheet-close" data-action="closeSheet" aria-label="close">✕</button>' + html;
    $('#sheetBack').classList.add('show');
    sheet.classList.add('show');
    N.haptic(8);
    setTimeout(function () {
      var f = sheet.querySelector('input, select');
      if (f && f.type !== 'date' && f.tagName === 'INPUT') { }
    }, 60);
  }
  function closeSheet() {
    $('#sheet').classList.remove('show');
    $('#sheetBack').classList.remove('show');
  }

  function openDeposit(goalId) {
    var g = goalId ? S.goals.filter(function (x) { return x.id === goalId; })[0] : activeGoal();
    if (!S.goals.length) { openGoalNew(); return; }
    var opts = S.goals.map(function (x) {
      return '<option value="' + x.id + '"' + ((g && x.id === g.id) ? ' selected' : '') + '>' + escapeHTML(x.name) + '</option>';
    }).join('');
    openSheet(
      '<h3>' + t('deposit') + '</h3>' +
      '<p class="sub">' + t('add_money') + '</p>' +
      '<div class="field"><label>' + t('amount') + '</label>' +
      '<input class="input big" id="depAmt" type="number" inputmode="numeric" placeholder="0" autofocus></div>' +
      '<div class="chips" style="margin-bottom:14px">' +
      [100, 500, 1000, 2000].map(function (v) { return '<div class="chip" data-action="fill" data-amount="' + v + '">' + fmtShort(v) + '</div>'; }).join('') + '</div>' +
      '<div class="field"><label>' + t('goals') + '</label><select class="input" id="depGoal">' + opts + '</select></div>' +
      '<div class="field"><label>' + t('note') + '</label><input class="input" id="depNote" type="text" maxlength="60"></div>' +
      '<button class="btn" data-action="doDeposit">' + t('save') + '</button>' +
      '<button class="btn ghost sm mt8" data-action="closeSheet">' + t('cancel') + '</button>'
    );
    setTimeout(function () { var i = $('#depAmt'); if (i) i.focus(); }, 260);
  }

  function doDeposit() {
    var amt = Number($('#depAmt').value);
    var gid = $('#depGoal').value;
    var note = $('#depNote') ? $('#depNote').value : '';
    if (!amt || amt <= 0) { sfx('err'); toast(t('amount_req')); return; }
    closeSheet();
    setTimeout(function () {
      addDeposit(gid, amt, note);
      S.active = gid;
      save();
      renderAll();
    }, 180);
  }

  var EMOJIS = ['🏺', '🚗', '✈️', '🏠', '📱', '💍', '🕋', '🎓', '💻', '🚑', '🎁', '🏝️', '👶', '📷', '⌚', '🛟'];

  function openGoalNew() {
    if (!S.pro && S.goals.length >= 3) { openPremium(); return; }
    var em = EMOJIS.map(function (e, i) {
      return '<button data-action="pickEmoji" data-v="' + e + '" class="' + (i === 0 ? 'sel' : '') + '">' + e + '</button>';
    }).join('');
    openSheet(
      '<h3>' + t('new_goal') + '</h3><p class="sub">' + t('no_goals_hint') + '</p>' +
      '<div class="field"><label>' + t('goal_name') + '</label><input class="input" id="gName" type="text" maxlength="28" placeholder="' + t('goal_name') + '"></div>' +
      '<div class="row2"><div class="field"><label>' + t('target') + '</label><input class="input" id="gTarget" type="number" inputmode="numeric" placeholder="100000"></div>' +
      '<div class="field"><label>' + t('deadline') + '</label><input class="input" id="gDate" type="date" value="' + ymd(new Date(Date.now() + 90 * 864e5)) + '"></div></div>' +
      '<div class="field"><label>' + t('icon') + '</label><div class="emoji-pick" id="emojiPick">' + em + '</div></div>' +
      '<button class="btn" data-action="saveGoal">' + t('create') + '</button>' +
      '<button class="btn ghost sm mt8" data-action="closeSheet">' + t('cancel') + '</button>'
    );
    window.__pickedEmoji = EMOJIS[0];
  }

  function saveGoal() {
    var name = ($('#gName').value || '').trim();
    var target = Number($('#gTarget').value);
    var date = $('#gDate').value || ymd(new Date(Date.now() + 90 * 864e5));
    if (!name) { sfx('err'); toast(t('name_req')); return; }
    if (!target || target <= 0) { sfx('err'); toast(t('amount_req')); return; }
    var g = { id: uid(), name: name, emoji: window.__pickedEmoji || '🏺', target: target, saved: 0, deadline: date, created: Date.now() };
    S.goals.push(g);
    S.active = g.id;
    save(); closeSheet(); sfx('win'); N.haptic(20);
    confetti({ count: 60 });
    toast(t('goal_created'));
    renderAll();
  }

  function openGoal(id) {
    var g = S.goals.filter(function (x) { return x.id === id; })[0];
    if (!g) return;
    var p = pct(g), dl = goalDaysLeft(g);
    openSheet(
      '<h3>' + (g.emoji || '🏺') + ' ' + escapeHTML(g.name) + '</h3>' +
      '<p class="sub">' + fmt(g.saved || 0) + ' / ' + fmt(g.target) + '</p>' +
      '<div class="bar" style="height:10px"><i style="width:' + (p * 100) + '%"></i></div>' +
      '<div class="stats-row">' +
      '<div class="tile"><div class="v mono">' + Math.round(p * 100) + '%</div><div class="k">' + t('progress') + '</div></div>' +
      '<div class="tile"><div class="v mono">' + fmtShort(Math.max(0, g.target - g.saved)) + '</div><div class="k">' + t('remaining') + '</div></div>' +
      '<div class="tile"><div class="v mono">' + (dl === null ? '—' : dl) + '</div><div class="k">' + t('days_left') + '</div></div>' +
      '</div>' +
      '<div class="card tight mt14"><div class="muted">' + t('daily_needed') + '</div><div class="mono" style="font-size:20px;font-weight:800">' + fmt(dailyNeeded(g)) + ' / ' + t('day') + '</div></div>' +
      '<button class="btn mt14" data-action="depositTo" data-id="' + g.id + '">' + t('deposit') + '</button>' +
      '<button class="btn ghost sm mt8" data-action="makeActive" data-id="' + g.id + '">' + t('total_saved') + ' ↑</button>' +
      '<button class="btn ghost sm mt8" style="color:var(--rose)" data-action="deleteGoal" data-id="' + g.id + '">' + t('delete') + '</button>'
    );
  }

  function deleteGoal(id) {
    if (!confirm(t('confirm_delete'))) return;
    S.goals = S.goals.filter(function (g) { return g.id !== id; });
    if (S.active === id) S.active = S.goals.length ? S.goals[0].id : null;
    save(); closeSheet(); toast(t('goal_deleted')); sfx('err'); renderAll();
  }

  /* ---------------------------------------------------------------- premium */
  var CODES = ['HASSALA-PRO-2026', 'NABD-PRO-1111', 'HASL-PRO-7777'];
  function openPremium() {
    openSheet(
      '<div style="text-align:center;font-size:34px">👑</div>' +
      '<h3 class="center">' + t('premium_p') + '</h3>' +
      '<p class="sub center">' + t('premium_sub') + '</p>' +
      '<div class="card tight" style="margin-bottom:14px">' +
      [t('f_unlimited'), t('f_themes'), t('f_stats'), t('f_noads'), t('f_hd')].map(function (f) {
        return '<div class="list-row" style="border:0;padding:9px 2px"><div style="color:var(--mint)">✓</div><div class="lbl">' + f + '</div></div>';
      }).join('') + '</div>' +
      (S.pro
        ? '<div class="card tight center" style="color:var(--mint);font-weight:800">' + t('thanks_pro') + '</div>'
        : '<div class="field"><label>' + t('act_code') + '</label><input class="input" id="proCode" type="text" placeholder="HASSALA-PRO-2026" autocapitalize="characters"></div>' +
        '<button class="btn gold" data-action="activate">' + t('upgrade') + '</button>' +
        '<button class="btn ghost sm mt8" data-action="restore">' + t('restore') + '</button>') +
      '<button class="btn ghost sm mt8" data-action="closeSheet">' + t('cancel') + '</button>'
    );
  }
  function activate() {
    var code = ($('#proCode').value || '').trim().toUpperCase();
    if (CODES.indexOf(code) >= 0) {
      S.pro = true; save(); closeSheet(); sfx('win'); confetti({ count: 120 }); toast(t('thanks_pro')); renderAll();
    } else { sfx('err'); toast('✕'); }
  }

  /* -------------------------------------------------------------- backup */
  function exportBackup() {
    var data = JSON.stringify({ app: 'hassala', v: 1, exported: new Date().toISOString(), state: S }, null, 2);
    var b64 = btoa(unescape(encodeURIComponent(data)));
    var dataUrl = 'data:application/json;base64,' + b64;
    var name = 'hassala-backup-' + todayStr() + '.json';
    if (N.saveFile(dataUrl, name, 'application/json')) toast(t('exported'));
    else {
      openSheet('<h3>' + t('export_data') + '</h3><p class="sub">' + t('exported') + '</p>' +
        '<textarea class="input" style="height:180px;font-size:11px;direction:ltr" readonly>' + escapeHTML(data) + '</textarea>' +
        '<button class="btn mt14" data-action="closeSheet">' + t('save') + '</button>');
    }
  }
  function openImport() {
    openSheet('<h3>' + t('import_data') + '</h3><p class="sub">JSON</p>' +
      '<textarea class="input" id="impBox" style="height:190px;font-size:11px;direction:ltr" placeholder=\'{"app":"hassala",...}\'></textarea>' +
      '<button class="btn mt14" data-action="doImport">' + t('import_data') + '</button>' +
      '<button class="btn ghost sm mt8" data-action="closeSheet">' + t('cancel') + '</button>');
  }
  function doImport() {
    try {
      var raw = $('#impBox').value;
      var obj = JSON.parse(raw);
      var st = obj.state || obj;
      if (!st || (!st.goals && !st.deposits)) throw new Error('bad');
      S = Object.assign(JSON.parse(JSON.stringify(DEFAULT)), st);
      save(); closeSheet(); applyLang(); renderAll(); toast(t('imported')); sfx('win');
    } catch (e) { sfx('err'); toast(t('import_fail')); }
  }

  /* ---------------------------------------------------------- share card */
  function buildShareCard() {
    return new Promise(function (resolve) {
      var W = 1080, H = 1350;
      var c = document.createElement('canvas');
      c.width = W; c.height = H;
      var x = c.getContext('2d');
      var g = activeGoal();
      var total = totalSaved();
      var p = pct(g);

      var bg = x.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#071410'); bg.addColorStop(.5, '#070b14'); bg.addColorStop(1, '#14102a');
      x.fillStyle = bg; x.fillRect(0, 0, W, H);

      var blobs = [[520, 320, '#12c99a', .55], [900, 1080, '#6e5cff', .38], [180, 1150, '#f5c86b', .28]];
      blobs.forEach(function (b) {
        var rg = x.createRadialGradient(b[0], b[1], 0, b[0], b[1], 560);
        rg.addColorStop(0, b[2]); rg.addColorStop(1, 'rgba(0,0,0,0)');
        x.globalAlpha = b[3]; x.fillStyle = rg; x.fillRect(0, 0, W, H); x.globalAlpha = 1;
      });

      /* glass card */
      x.fillStyle = 'rgba(255,255,255,.06)';
      x.strokeStyle = 'rgba(255,255,255,.14)';
      x.lineWidth = 2;
      roundRect(x, 70, 90, W - 140, H - 240, 54);
      x.fill(); x.stroke();

      /* brand */
      x.fillStyle = '#eef3fb';
      x.font = '800 46px Cairo, Outfit, sans-serif';
      x.textAlign = 'center'; x.direction = 'rtl';
      x.fillText('حصّالة', W / 2, 200);

      /* ring */
      var cx = W / 2, cy = 560, R = 170;
      x.lineWidth = 34; x.lineCap = 'round';
      x.strokeStyle = 'rgba(255,255,255,.09)';
      x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.stroke();
      var grd = x.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
      grd.addColorStop(0, '#6cf5c4'); grd.addColorStop(1, '#17b98a');
      x.strokeStyle = grd;
      x.beginPath(); x.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(p, 0.02)); x.stroke();

      /* amounts */
      x.fillStyle = '#7ff0cd';
      x.font = '800 96px Outfit, Cairo, sans-serif';
      x.fillText(fmtNum(Math.round(g ? g.saved : total)), cx, cy + 24);
      x.fillStyle = 'rgba(238,243,251,.62)';
      x.font = '700 34px Cairo, Outfit, sans-serif';
      x.fillText('/ ' + fmtNum(g ? g.target : total), cx, cy + 84);

      /* goal name */
      x.fillStyle = '#eef3fb';
      x.font = '800 52px Cairo, Outfit, sans-serif';
      x.fillText((g ? (g.emoji || '') + ' ' + g.name : 'حصّالة'), cx, 830);

      /* streak */
      x.fillStyle = 'rgba(238,243,251,.72)';
      x.font = '700 36px Cairo, Outfit, sans-serif';
      x.fillText('🔥 ' + (S.streak.best || 0) + ' · ' + Math.round(p * 100) + '%', cx, 900);

      /* footer */
      x.fillStyle = 'rgba(238,243,251,.4)';
      x.font = '600 28px Outfit, Cairo, sans-serif';
      x.fillText('HASSALA · ' + todayStr(), cx, H - 110);

      setTimeout(function () { resolve(c.toDataURL('image/png')); }, 60);
    });
  }
  function roundRect(x, a, b, w, h, r) {
    x.beginPath();
    x.moveTo(a + r, b);
    x.arcTo(a + w, b, a + w, b + h, r);
    x.arcTo(a + w, b + h, a, b + h, r);
    x.arcTo(a, b + h, a, b, r);
    x.arcTo(a, b, a + w, b, r);
    x.closePath();
  }
  function shareCard() {
    buildShareCard().then(function (dataUrl) {
      N.share(dataUrl, 'hassala-' + todayStr() + '.png');
      toast(t('shared'));
    });
  }

  /* ------------------------------------------------------------------ pin */
  var pinMode = null, pinBuf = '', pinFirst = '';
  function openPinSetup() {
    pinMode = S.pin ? 'verify' : 'set';
    pinBuf = ''; pinFirst = '';
    $('#lockTitle').textContent = S.pin ? t('enter_pin') : t('set_pin_t');
    $('#lockScreen').classList.remove('hidden', 'gone');
    $('#lockScreen').dataset.mode = 'setup';
    drawPinDots();
  }
  function drawPinDots() {
    $$('#pinDots i').forEach(function (d, i) { d.classList.toggle('f', i < pinBuf.length); });
  }
  function keypadBuild() {
    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
    $('#keypad').innerHTML = keys.map(function (k) {
      if (k === '') return '<button style="visibility:hidden"></button>';
      return '<button data-k="' + k + '">' + k + '</button>';
    }).join('');
  }
  function pinInput(k) {
    N.haptic(8);
    if (k === '⌫') { pinBuf = pinBuf.slice(0, -1); drawPinDots(); return; }
    if (pinBuf.length >= 4) return;
    pinBuf += k; drawPinDots(); sfx('tap');
    if (pinBuf.length === 4) setTimeout(pinComplete, 180);
  }
  function pinComplete() {
    var mode = $('#lockScreen').dataset.mode;
    if (mode === 'unlock') {
      if (pinBuf === S.pin) { $('#lockScreen').classList.add('gone'); pinBuf = ''; }
      else { fail(); }
      return;
    }
    /* setup flow */
    if (pinMode === 'verify') {
      if (pinBuf === S.pin) { pinMode = 'set'; pinBuf = ''; pinFirst = ''; $('#lockTitle').textContent = t('set_pin_t'); drawPinDots(); }
      else fail();
      return;
    }
    if (!pinFirst) { pinFirst = pinBuf; pinBuf = ''; $('#lockTitle').textContent = t('set_pin_t'); drawPinDots(); return; }
    if (pinBuf === pinFirst) {
      S.pin = pinBuf; save();
      $('#lockScreen').classList.add('gone');
      toast(t('pin_saved')); sfx('win'); renderSettings();
    } else fail();
  }
  function fail() {
    sfx('err'); N.haptic(60);
    $('#lockScreen').classList.add('shake');
    var dots = $('#pinDots');
    dots.classList.add('shake');
    setTimeout(function () { dots.classList.remove('shake'); }, 450);
    pinBuf = ''; pinFirst = ''; drawPinDots();
    toast(t('wrong_pin'));
  }

  /* -------------------------------------------------------------- welcome */
  var wStep = 0;
  function welcomeArt(i) {
    if (i === 0) return jarSVG(0.62);
    if (i === 1) return '<svg viewBox="0 0 200 200" fill="none"><circle cx="100" cy="100" r="78" stroke="rgba(55,230,168,.35)" stroke-width="3" stroke-dasharray="10 12"/><circle cx="100" cy="100" r="54" stroke="rgba(245,200,107,.5)" stroke-width="3"/><circle cx="100" cy="100" r="18" fill="#37e6a8"/><circle cx="100" cy="22" r="9" fill="#f5c86b"/><circle cx="178" cy="100" r="7" fill="#8b7cff"/><circle cx="100" cy="178" r="7" fill="#6cf5c4"/></svg>';
    return '<svg viewBox="0 0 200 200" fill="none"><path d="M100 30l16 40 42 4-32 28 10 42-36-24-36 24 10-42-32-28 42-4z" fill="url(#gGold)" opacity=".92"/><defs><linearGradient id="gGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1cd"/><stop offset="1" stop-color="#c9922c"/></linearGradient></defs><circle cx="100" cy="104" r="90" stroke="rgba(55,230,168,.25)" stroke-width="2"/></svg>';
  }
  function renderWelcome() {
    var keys = [['w1t', 'w1b'], ['w2t', 'w2b'], ['w3t', 'w3b']];
    $('#welcomeArt').innerHTML = welcomeArt(wStep);
    $('#wTitle').textContent = t(keys[wStep][0]);
    $('#wBody').textContent = t(keys[wStep][1]);
    $('#wNext').textContent = wStep === 2 ? t('start') : t('next');
    $('#wSkip').textContent = wStep === 2 ? '' : t('skip');
    $$('#welcomeDots i').forEach(function (d, i) { d.classList.toggle('on', i === wStep); });
  }
  function finishWelcome() {
    S.welcomed = true; save();
    $('#welcome').classList.add('gone');
    setTimeout(function () { $('#welcome').classList.add('hidden'); }, 550);
    if (!S.goals.length) setTimeout(function () { openGoalNew(); }, 620);
  }

  /* ---------------------------------------------------------------- boot */
  function applyLang() {
    document.documentElement.lang = S.lang;
    document.documentElement.dir = L().dir;
    $$('[data-t]').forEach(function (n) { n.textContent = t(n.dataset.t); });
  }
  function applyTheme() {
    document.documentElement.setAttribute('data-theme', S.theme === 'aurora' ? 'aurora' : S.theme);
  }

  function bindGlobal() {
    document.addEventListener('click', function (ev) {
      var el = ev.target.closest('[data-action]');
      if (!el) return;
      var a = el.dataset.action;

      /* ripple for primary buttons */
      if (el.classList.contains('btn')) {
        var r = el.getBoundingClientRect();
        el.style.setProperty('--rx', ((ev.clientX - r.left) / r.width * 100) + '%');
        el.style.setProperty('--ry', ((ev.clientY - r.top) / r.height * 100) + '%');
        el.classList.add('pressed');
        setTimeout(function () { el.classList.remove('pressed'); }, 420);
      }

      switch (a) {
        case 'go': go(el.dataset.screen); break;
        case 'openDeposit': openDeposit(); break;
        case 'quick': {
          var g = activeGoal();
          if (!g) { openGoalNew(); break; }
          addDeposit(g.id, Number(el.dataset.amount), '');
          renderAll();
          break;
        }
        case 'fill': {
          var inp = $('#depAmt');
          if (inp) { inp.value = el.dataset.amount; N.haptic(8); }
          break;
        }
        case 'doDeposit': doDeposit(); break;
        case 'openGoalNew': openGoalNew(); break;
        case 'saveGoal': saveGoal(); break;
        case 'openGoal': openGoal(el.dataset.id); break;
        case 'depositTo': openDeposit(el.dataset.id); break;
        case 'deleteGoal': deleteGoal(el.dataset.id); break;
        case 'makeActive': S.active = el.dataset.id; save(); closeSheet(); renderAll(); toast(t('saved_ok')); break;
        case 'pickEmoji': {
          window.__pickedEmoji = el.dataset.v;
          $$('#emojiPick button').forEach(function (b) { b.classList.remove('sel'); });
          el.classList.add('sel'); N.haptic(8);
          break;
        }
        case 'closeSheet': closeSheet(); break;
        case 'join': {
          S.ch[el.dataset.ch].joined = true;
          if (!S.ch[el.dataset.ch].marks.length) S.ch[el.dataset.ch].marks = [];
          save(); sfx('win'); N.haptic(18);
          confetti({ count: 70 }); renderChallenges();
          break;
        }
        case 'cell': {
          var key = el.dataset.ch, idx = Number(el.dataset.i);
          var st = S.ch[key];
          if (!st.marks) st.marks = [];
          if (st.marks[idx]) { st.marks[idx] = false; save(); sfx('tap'); }
          else {
            st.marks[idx] = true;
            /* 52-week challenge logs a real deposit */
            if (key === 'w52') {
              var g2 = activeGoal();
              if (g2) addDeposit(g2.id, (idx + 1) * (S.ch.w52.base || 100), t('ch52') + ' #' + (idx + 1));
            } else { sfx('coin'); N.haptic(14); confetti({ count: 40 }); }
            save();
          }
          renderChallenges(); renderHome(); renderStats();
          break;
        }
        case 'lang': S.lang = el.dataset.v; save(); applyLang(); renderAll(); renderWelcome(); N.haptic(10); break;
        case 'theme': S.theme = el.dataset.v; save(); applyTheme(); renderSettings(); N.haptic(10); break;
        case 'togglePin': openPinSetup(); break;
        case 'removePin': S.pin = ''; save(); renderSettings(); toast(t('pin_removed')); break;
        case 'toggleSound': S.sound = !S.sound; save(); renderSettings(); if (S.sound) sfx('coin'); break;
        case 'toggleHaptics': S.haptics = !S.haptics; save(); renderSettings(); N.haptic(20); break;
        case 'premium': openPremium(); break;
        case 'activate': activate(); break;
        case 'restore': toast(S.pro ? t('thanks_pro') : t('pro_only')); break;
        case 'export': exportBackup(); break;
        case 'import': openImport(); break;
        case 'doImport': doImport(); break;
        case 'share': shareCard(); break;
        case 'about':
          openSheet('<h3>' + t('about') + '</h3><p class="sub">' + t('app') + ' v' + (window.APP_VERSION || '1.0.0') + '</p>' +
            '<div class="card tight" style="line-height:1.9;font-size:12.5px;color:var(--txt-2)">' + t('about_text') + '</div>' +
            '<button class="btn mt14" data-action="closeSheet">OK</button>');
          break;
      }
    });

    /* keypad */
    document.addEventListener('click', function (ev) {
      var k = ev.target.closest('#keypad button');
      if (k && k.dataset.k) pinInput(k.dataset.k);
    });

    /* welcome */
    $('#wNext').addEventListener('click', function () {
      if (wStep < 2) { wStep++; renderWelcome(); N.haptic(10); sfx('tap'); }
      else finishWelcome();
    });
    $('#wSkip').addEventListener('click', finishWelcome);

    /* double-tap on hero jar → celebrate */
    document.addEventListener('dblclick', function (ev) {
      if (ev.target.closest('.jar-wrap')) { confetti({ count: 80 }); sfx('coin'); }
    });
  }

  function boot() {
    load();
    applyLang();
    applyTheme();
    initConfetti();
    keypadBuild();
    bindGlobal();

    if (!S.welcomed) {
      $('#welcome').classList.remove('hidden');
      renderWelcome();
    }
    renderAll();

    if (S.pin) {
      $('#lockScreen').classList.remove('hidden');
      $('#lockScreen').dataset.mode = 'unlock';
      $('#lockTitle').textContent = t('enter_pin');
    }

    /* version from native */
    try {
      if (window.Android && window.Android.version) window.APP_VERSION = window.Android.version();
    } catch (e) { }

    /* first-run demo content so the UI never looks empty */
    if (!S.goals.length && S.welcomed === false) { }
  }

  /* native back */
  window.HS = {
    onBack: function () {
      if ($('#sheet').classList.contains('show')) { closeSheet(); return true; }
      if (!$('#welcome').classList.contains('hidden') && !$('#welcome').classList.contains('gone')) { return true; }
      if (current !== 'home') { go('home'); return true; }
      return false;
    },
    toast: function (m) { toast(m); }
  };

  var booted = false;
  function start() { if (booted) return; booted = true; boot(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

})();
