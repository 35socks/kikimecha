/* LiveControl demo
   A small working model of the app's phone view: setlist, sections, +LOOP,
   a looping note between songs, [STOP], Stop after song, the in-ear mixer,
   the Performance view and Comms. Nothing here talks to a server.
   Runs at 120 BPM in 4/4: one bar lasts two seconds. */
(function () {
  'use strict';

  var root = document.getElementById('demo');
  if (!root) return;

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var BPM = 120, BAR_MS = 4 * 60000 / BPM;

  var SONGS = [
    { name: 'Opening', color: '#3b82f6',
      sections: [{ n: 'Intro', len: 2 }, { n: 'Build', len: 4 }, { n: 'Drop', len: 4 }] },
    { name: 'Midnight Drive', color: '#22c55e',
      sections: [{ n: 'Intro', len: 2 }, { n: 'Verse 1', len: 4 }, { n: 'Chorus', len: 4 }, { n: 'Outro', len: 2 }],
      note: { text: 'TUNE DOWN', len: 2, loop: true } },
    { name: 'Afterglow', color: '#f97316', stop: true,
      sections: [{ n: 'Intro', len: 2 }, { n: 'Verse', len: 4 }, { n: 'Chorus', len: 4 }] },
    { name: 'Static', color: '#eab308',
      sections: [{ n: 'Intro', len: 2 }, { n: 'Verse', len: 4 }, { n: 'Outro', len: 4, auto: true }] }
  ];

  var MIXES = ['Drums IEM', 'Vox IEM'];
  var CHANNELS = [
    { n: 'Click', c: '#d4d4d8' }, { n: 'Guide', c: '#d4d4d8', guide: true },
    { n: 'Drums', c: '#3b82f6' }, { n: 'Bass', c: '#ef4444' }, { n: 'Keys', c: '#a855f7' }, { n: 'Vocals', c: '#14b8a6' }
  ];
  var QUICK = ['More click in my ears', 'Less guitar in my ears', 'Monitors dead', 'Signal dropping'];

  var S = {
    song: 1, sec: 1, bar: 1.2, inNote: false,
    playing: !reduceMotion,
    loop: null,              // 'sec:<song>:<sec>' | 'note:<song>'
    suppressed: null,        // a +LOOP switched off stays off until it's left
    open: 1,
    view: 'set',             // set | mixer | perf
    panel: null,             // settings | comms
    sas: false,
    mix: 0,
    levels: [[0.78, 0.62, 0.7, 0.5, 0.35, 0.4], [0.55, 0.62, 0.35, 0.3, 0.45, 0.82]],
    toast: null
  };

  function I(name) { return '<svg class="ic" aria-hidden="true" focusable="false"><use href="#i-' + name + '"/></svg>'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function mmss(bars) { var s = Math.round(bars * BAR_MS / 1000); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function songBars(song) { return song.sections.reduce(function (a, s) { return a + s.len; }, 0); }
  function sectionStart(song, ci) { var b = 0; for (var i = 0; i < ci; i++) b += song.sections[i].len; return b; }
  function db(v) { return v <= 0.001 ? '-inf' : (40 * Math.log10(v)).toFixed(1); }

  /* ---------- Model ---------- */

  function setLoopFor(k, auto) {
    if (auto && S.suppressed !== k) S.loop = k;
    else if (S.loop !== k) S.loop = null;
  }
  function enter(si, ci) {
    S.song = si; S.sec = ci; S.bar = 0; S.inNote = false; S.suppressed = null;
    setLoopFor('sec:' + si + ':' + ci, !!SONGS[si].sections[ci].auto);
  }
  function enterNote(si) {
    S.song = si; S.inNote = true; S.bar = 0; S.suppressed = null;
    setLoopFor('note:' + si, !!SONGS[si].note.loop);
  }
  function cueNext(si) {
    S.playing = false;
    enter(Math.min(si + 1, SONGS.length - 1), 0);
    S.open = S.song;
  }
  function songEnded(si) {
    var song = SONGS[si];
    if (S.sas) { S.sas = false; cueNext(si); say('Stopped after ' + song.name); return true; }
    if (song.stop) { cueNext(si); say('Stopped at [STOP]. Next song cued.'); return true; }
    if (si + 1 >= SONGS.length) { S.playing = false; enter(0, 0); S.open = 0; return true; }
    if (song.note) { enterNote(si); return false; }   // SONG END plays into the note
    enter(si + 1, 0); S.open = si + 1;
    return false;
  }
  function advance(bars) {
    S.bar += bars;
    for (var guard = 0; guard < 8; guard++) {
      var song = SONGS[S.song];
      if (S.inNote) {
        if (S.bar < song.note.len) return;
        if (S.loop === 'note:' + S.song) { S.bar -= song.note.len; continue; }
        var carry0 = S.bar - song.note.len;
        enter(S.song + 1, 0); S.open = S.song; S.bar = carry0;
        continue;
      }
      var sec = song.sections[S.sec];
      if (S.bar < sec.len) return;
      var carry = S.bar - sec.len;
      if (S.loop === 'sec:' + S.song + ':' + S.sec) { S.bar = carry; continue; }
      if (S.sec + 1 < song.sections.length) { enter(S.song, S.sec + 1); S.bar = carry; continue; }
      if (songEnded(S.song)) return;
      S.bar = carry;
    }
  }

  function currentLoopKey() { return S.inNote ? 'note:' + S.song : 'sec:' + S.song + ':' + S.sec; }
  function toggleLoop() {
    var k = currentLoopKey();
    if (S.loop === k) { S.loop = null; S.suppressed = k; }
    else { S.loop = k; S.suppressed = null; }
  }
  function prev() {
    if (S.inNote) { enter(S.song, 0); }
    else if (S.sec > 0 || S.bar >= 1 || S.song === 0) enter(S.song, 0);
    else enter(S.song - 1, 0);
    S.open = S.song;
  }
  function next() {
    if (S.song < SONGS.length - 1) { enter(S.song + 1, 0); S.open = S.song; }
  }

  /* ---------- Toasts (Comms) ---------- */

  var toastTimer = null;
  function toast(from, text, tone) {
    S.toast = { from: from, text: text, tone: tone || '' };
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { S.toast = null; paint(true); }, 3200);
  }

  /* ---------- DOM ---------- */

  root.textContent = '';
  root.innerHTML =
    '<div class="d-header">' +
      '<div class="d-brand"><span class="d-logo">LC</span><span class="d-title">Setlist</span></div>' +
      '<button class="d-sas" type="button" data-act="sas-off" title="Cancel Stop after song" hidden>' + I('stop') + '<span>Stopping after song</span></button>' +
      '<nav class="d-menu" aria-label="Demo menu">' +
        '<button class="d-mb" type="button" data-panel="comms" aria-label="Comms" title="Comms">' + I('comms') + '</button>' +
        '<button class="d-mb" type="button" data-panel="settings" aria-label="Settings" title="Settings">' + I('settings') + '</button>' +
        '<button class="d-mb" type="button" data-view="mixer" aria-label="Mixer" title="Mixer">' + I('mixer') + '</button>' +
        '<button class="d-mb" type="button" data-view="perf" aria-label="Performance view" title="Performance">' + I('perform') + '</button>' +
      '</nav>' +
      '<span class="d-dot" title="Connected"></span>' +
    '</div>' +
    '<div class="d-progress"><i></i></div>' +
    '<div class="d-banner" hidden>' + I('note') + '<span class="d-banner-label">Note</span><span class="d-banner-text"></span><span class="d-banner-when"></span></div>' +
    '<div class="d-body"><div class="d-view" data-v="set"></div><div class="d-view" data-v="mixer" hidden></div><div class="d-view d-perf" data-v="perf" hidden></div></div>' +
    '<div class="d-panel" data-p="settings" hidden></div>' +
    '<div class="d-panel" data-p="comms" hidden></div>' +
    '<div class="d-toast" hidden></div>' +
    '<div class="d-bottom">' +
      '<div class="d-info"><div class="d-pos"><b class="d-bars"></b><span class="d-time"></span></div>' +
        '<div class="d-bpm"><b>' + BPM + '</b> BPM <span>/</span> 4/4</div>' +
        '<div class="d-pips"><i>1</i><i>2</i><i>3</i><i>4</i></div></div>' +
      '<div class="d-tb">' +
        '<button type="button" data-act="prev" aria-label="Previous">' + I('prev') + '</button>' +
        '<button type="button" class="d-play" data-act="play" aria-label="Play">' + I('play') + '</button>' +
        '<button type="button" class="d-loop" data-act="loop" aria-label="Loop" aria-pressed="false">' + I('loop') + '</button>' +
        '<button type="button" data-act="next" aria-label="Next">' + I('next') + '</button>' +
      '</div>' +
    '</div>' +
    '<div class="sr-only" aria-live="polite"></div>';

  function $(sel) { return root.querySelector(sel); }
  var el = {
    progress: $('.d-progress i'), banner: $('.d-banner'), bText: $('.d-banner-text'), bWhen: $('.d-banner-when'), bLabel: $('.d-banner-label'),
    set: $('[data-v="set"]'), mixer: $('[data-v="mixer"]'), perf: $('[data-v="perf"]'),
    settings: $('[data-p="settings"]'), comms: $('[data-p="comms"]'), toast: $('.d-toast'), sas: $('.d-sas'),
    bars: $('.d-bars'), time: $('.d-time'), pips: root.querySelectorAll('.d-pips i'),
    play: $('.d-play'), loop: $('.d-loop'), live: $('.sr-only'), body: $('.d-body')
  };

  function say(text) { el.live.textContent = text; }

  /* ---------- Views ---------- */

  function setlistHtml() {
    var total = SONGS.reduce(function (a, s) { return a + songBars(s) + (s.note ? s.note.len : 0); }, 0);
    var h = '<div class="d-sl-head"><span>SETLIST</span><span>' + mmss(total) + '</span></div>';
    SONGS.forEach(function (song, i) {
      var active = i === S.song && !S.inNote, open = i === S.open;
      var cls = 'd-song' + (active ? ' is-active' : '') + (open ? ' is-open' : '');
      var hint = active && !open ? '<span class="d-hint">› ' + esc(song.sections[S.sec].n) + '</span>' : '';
      h += '<div class="' + cls + '" style="--c:' + song.color + '">' +
        '<button type="button" class="d-row" data-song="' + i + '" aria-expanded="' + open + '">' +
          (active && !open ? '<span class="d-fill" data-fill="song"></span>' : '') +
          '<span class="d-grip">' + I('grip') + '</span>' +
          '<span class="d-chev">' + I('chev') + '</span>' +
          '<span class="d-cdot"></span><span class="d-num">' + (i + 1) + '</span>' +
          '<span class="d-name">' + esc(song.name) + '</span>' + hint +
          (song.stop ? '<span class="d-flag">STOP</span>' : '') +
          '<span class="d-dur">' + mmss(songBars(song)) + '</span>' +
        '</button>';
      if (open) {
        h += '<div class="d-secs">';
        song.sections.forEach(function (sec, c) {
          var cur = active && c === S.sec, played = active && c < S.sec;
          var looping = S.loop === 'sec:' + i + ':' + c;
          h += '<button type="button" class="d-sec' + (cur ? ' is-cur' : '') + (played ? ' is-played' : '') + (looping ? ' is-looping' : '') + '" data-song="' + i + '" data-sec="' + c + '">' +
            (cur ? '<span class="d-fill" data-fill="sec"></span>' : '') +
            '<span class="d-sdot"></span><span class="d-sname">' + esc(sec.n) + (sec.auto ? I('loop') : '') + '</span>' +
            (looping ? '<span class="d-badge">LOOP</span>' : '') +
            '<span class="d-stime">' + mmss(sec.len) + '</span></button>';
        });
        h += '</div>';
      }
      h += '</div>';
      if (song.note) {
        var on = S.inNote && S.song === i, nl = S.loop === 'note:' + i;
        h += '<button type="button" class="d-note' + (on ? ' is-cur' : '') + (nl ? ' is-looping' : '') + '" data-note="' + i + '">' +
          (on ? '<span class="d-fill" data-fill="note"></span>' : '') +
          I('note') + '<span class="d-note-label">NOTE</span><span class="d-note-text">' + esc(song.note.text) + (song.note.loop ? I('loop') : '') + '</span>' +
          (nl ? '<span class="d-badge">LOOP</span>' : '') +
          '<span class="d-stime">' + mmss(song.note.len) + '</span></button>';
      }
    });
    return h;
  }

  function mixerHtml() {
    var h = '<div class="d-mx-head"><span class="d-eyebrow">MIX</span><div class="d-seg" role="tablist" aria-label="In-ear mix">';
    MIXES.forEach(function (m, i) { h += '<button type="button" role="tab" data-mix="' + i + '" aria-selected="' + (S.mix === i) + '">' + m + '</button>'; });
    h += '</div></div><p class="d-mx-note">In-ear sends only. FOH is untouched.</p>';
    CHANNELS.forEach(function (ch, i) {
      var v = S.levels[S.mix][i];
      h += '<div class="d-ch" style="--c:' + ch.c + '"><div class="d-ch-top"><span class="d-ch-name">' + (ch.guide ? I('headset') : '') + esc(ch.n) + '</span>' +
        '<span class="d-ch-db" data-db="' + i + '">' + db(v) + ' dB</span></div>' +
        '<div class="d-fader" role="slider" tabindex="0" data-ch="' + i + '" aria-label="' + esc(ch.n) + ' in ' + MIXES[S.mix] + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(v * 100) + '">' +
        '<span class="d-ftrack"><span class="d-ffill" style="width:' + v * 100 + '%"></span></span><span class="d-thumb" style="left:' + v * 100 + '%"></span></div></div>';
    });
    return h;
  }

  function settingsHtml() {
    return '<p class="d-p-head">PLAYBACK</p>' +
      '<label class="d-p-row"><span>Stop after song<small>Stops at the end of this song</small></span>' +
      '<span class="d-switch"><input type="checkbox" data-act="sas"' + (S.sas ? ' checked' : '') + '><i></i></span></label>' +
      '<div class="d-p-row"><span>Jump mode<small>When a tap takes effect</small></span><span class="d-p-val">Quantized</span></div>';
  }

  function commsHtml() {
    var h = '<p class="d-p-head">QUICK · TO FOH</p><div class="d-quick">';
    QUICK.forEach(function (q, i) { h += '<button type="button" data-quick="' + i + '"' + (i === 2 ? ' class="is-urgent"' : '') + '>' + esc(q) + '</button>'; });
    return h + '</div>';
  }

  /* ---------- Paint ---------- */

  var lastStruct = '', lastPanel = '';
  var FOCUS_ATTRS = ['data-song', 'data-sec', 'data-note', 'data-mix', 'data-ch'];
  function focusKeyOf(n) { return FOCUS_ATTRS.map(function (a) { return n.getAttribute(a); }).join(','); }

  function frac() {
    var song = SONGS[S.song];
    if (S.inNote) return { sec: Math.min(1, S.bar / song.note.len), song: 1 };
    var sec = song.sections[S.sec];
    return { sec: Math.min(1, S.bar / sec.len), song: Math.min(1, (sectionStart(song, S.sec) + S.bar) / songBars(song)) };
  }

  function paint(force) {
    var song = SONGS[S.song], f = frac();
    var struct = [S.song, S.sec, S.inNote, S.open, S.loop, S.view, S.mix].join('|');
    var ae = document.activeElement;
    var focusKey = ae && root.contains(ae) ? focusKeyOf(ae) : null;

    if (force || struct !== lastStruct) {
      lastStruct = struct;
      if (S.view === 'set') el.set.innerHTML = setlistHtml();
      if (S.view === 'mixer') el.mixer.innerHTML = mixerHtml();
      ['set', 'mixer', 'perf'].forEach(function (v) { el[v].hidden = S.view !== v; });
      root.querySelectorAll('[data-view]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === S.view)); });
      root.querySelector('.d-title').textContent = S.view === 'mixer' ? 'Monitor mix' : S.view === 'perf' ? 'Performance' : 'Setlist';
      if (focusKey && focusKey !== ',,,,' && !root.contains(ae)) {
        var match = Array.prototype.filter.call(root.querySelectorAll('button,[role="slider"]'), function (n) { return focusKeyOf(n) === focusKey; })[0];
        if (match) match.focus({ preventScroll: true });
      }
    }
    var panelKey = S.panel + '|' + S.sas;
    if (force || panelKey !== lastPanel) {
      lastPanel = panelKey;
      el.settings.hidden = S.panel !== 'settings';
      el.comms.hidden = S.panel !== 'comms';
      if (S.panel === 'settings') el.settings.innerHTML = settingsHtml();
      if (S.panel === 'comms') el.comms.innerHTML = commsHtml();
      root.querySelectorAll('[data-panel]').forEach(function (b) { b.setAttribute('aria-expanded', String(b.getAttribute('data-panel') === S.panel)); });
      el.sas.hidden = !S.sas;
    }

    // Live bits
    root.querySelectorAll('[data-fill]').forEach(function (n) {
      n.style.width = ((n.getAttribute('data-fill') === 'song' ? f.song : f.sec) * 100) + '%';
    });
    el.progress.style.width = (f.song * 100) + '%';

    var absBar = S.inNote ? songBars(song) + S.bar : sectionStart(song, S.sec) + S.bar;
    el.bars.textContent = (Math.floor(absBar) + 1) + '.' + (Math.floor((absBar % 1) * 4) + 1);
    el.time.textContent = mmss(absBar);
    var beat = Math.floor((S.bar % 1) * 4);
    for (var p = 0; p < 4; p++) el.pips[p].className = S.playing && p === beat ? (p === 0 ? 'on down' : 'on') : '';

    var playIcon = S.playing ? 'stop' : 'play';
    if (el.play.getAttribute('data-icon') !== playIcon) {
      el.play.setAttribute('data-icon', playIcon);
      el.play.innerHTML = I(playIcon);
      el.play.setAttribute('aria-label', S.playing ? 'Stop' : 'Play');
    }
    el.play.classList.toggle('is-on', S.playing);
    var looping = S.loop === currentLoopKey();
    el.loop.classList.toggle('is-on', looping);
    el.loop.setAttribute('aria-pressed', String(looping));

    // Note banner: announced in the last bars before it, then shown while on it
    var note = song.note, showBanner = false;
    if (S.inNote) {
      showBanner = true; el.banner.classList.remove('is-upcoming');
      el.bLabel.textContent = 'Note'; el.bText.textContent = note.text; el.bWhen.textContent = looping ? 'looping' : '';
    } else if (note) {
      var left = songBars(song) - (sectionStart(song, S.sec) + S.bar);
      if (left <= 4 && !(S.sas || song.stop)) {
        showBanner = true; el.banner.classList.add('is-upcoming');
        var n = Math.max(1, Math.ceil(left));
        el.bLabel.textContent = 'Up next'; el.bText.textContent = note.text;
        el.bWhen.textContent = 'in ' + n + (n === 1 ? ' bar' : ' bars');
      }
    }
    el.banner.hidden = !showBanner || S.view === 'perf';

    // Performance view
    if (S.view === 'perf') {
      var nextSong = SONGS[S.song + 1];
      var nextText = S.inNote ? (nextSong || {}).name : (note && !song.stop && !S.sas ? note.text : nextSong ? nextSong.name : 'End of set');
      el.perf.innerHTML =
        '<p class="d-eyebrow">' + (S.inNote ? 'BETWEEN SONGS' : 'NOW PLAYING') + '</p>' +
        '<h3 class="d-perf-song">' + esc(S.inNote ? note.text : song.name) + '</h3>' +
        '<p class="d-perf-sec">' + esc(S.inNote ? 'Note' : song.sections[S.sec].n) + (looping ? ' <span class="d-badge">LOOP</span>' : '') + '</p>' +
        '<div class="d-perf-bar"><i style="width:' + (f.sec * 100) + '%"></i></div>' +
        '<p class="d-eyebrow">UP NEXT</p><p class="d-perf-next">' + esc(nextText || 'End of set') + '</p>';
    }

    // Toast
    if (S.toast) {
      el.toast.hidden = false;
      el.toast.className = 'd-toast' + (S.toast.tone ? ' is-' + S.toast.tone : '');
      el.toast.innerHTML = '<span class="d-toast-label">COMMS · ' + esc(S.toast.from) + '</span><span>' + esc(S.toast.text) + '</span>';
    } else el.toast.hidden = true;
  }

  /* ---------- Input ---------- */

  function act(fn) { fn(); paint(true); }

  root.addEventListener('click', function (e) {
    var t = e.target.closest('button, input');
    if (!t || !root.contains(t)) return;
    var a = t.getAttribute('data-act');

    if (t.hasAttribute('data-panel')) { var p = t.getAttribute('data-panel'); act(function () { S.panel = S.panel === p ? null : p; S.toast = null; }); return; }
    if (t.hasAttribute('data-view')) { var v = t.getAttribute('data-view'); act(function () { S.view = S.view === v ? 'set' : v; S.panel = null; }); return; }
    if (t.hasAttribute('data-mix')) { act(function () { S.mix = +t.getAttribute('data-mix'); }); return; }
    if (t.hasAttribute('data-quick')) {
      var q = QUICK[+t.getAttribute('data-quick')], urgent = t.classList.contains('is-urgent');
      act(function () { S.panel = null; toast('You → FOH', q, urgent ? 'urgent' : ''); });
      window.setTimeout(function () { toast('FOH', 'Got it', 'ok'); paint(true); }, 1600);
      return;
    }
    if (t.hasAttribute('data-sec')) { act(function () { enter(+t.getAttribute('data-song'), +t.getAttribute('data-sec')); S.open = S.song; }); return; }
    if (t.hasAttribute('data-note')) { act(function () { enterNote(+t.getAttribute('data-note')); }); return; }
    if (t.hasAttribute('data-song')) {
      var i = +t.getAttribute('data-song');
      act(function () {
        if (i === S.song && !S.inNote) S.open = S.open === i ? -1 : i;
        else { enter(i, 0); S.open = i; }
      });
      return;
    }
    switch (a) {
      case 'play': act(function () { S.playing = !S.playing; }); break;
      case 'loop': act(toggleLoop); break;
      case 'prev': act(prev); break;
      case 'next': act(next); break;
      case 'sas': act(function () { S.sas = t.checked; }); break;
      case 'sas-off': act(function () { S.sas = false; }); break;
    }
  });

  // Mixer faders: relative drag, like the app (a tap never jumps the level)
  var drag = null;
  root.addEventListener('pointerdown', function (e) {
    if (S.panel && !e.target.closest('.d-panel') && !e.target.closest('[data-panel]')) { S.panel = null; paint(true); }
    var f = e.target.closest('.d-fader');
    if (!f) return;
    e.preventDefault();
    f.focus({ preventScroll: true });
    var ch = +f.getAttribute('data-ch');
    drag = { f: f, ch: ch, x: e.clientX, w: f.getBoundingClientRect().width, v: S.levels[S.mix][ch], id: e.pointerId };
    f.setPointerCapture(e.pointerId);
  });
  root.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    setLevel(drag.f, drag.ch, drag.v + (e.clientX - drag.x) / Math.max(60, drag.w));
  });
  function endDrag(e) { if (drag && e.pointerId === drag.id) drag = null; }
  root.addEventListener('pointerup', endDrag);
  root.addEventListener('pointercancel', endDrag);
  root.addEventListener('keydown', function (e) {
    var f = e.target.closest && e.target.closest('.d-fader');
    if (!f) return;
    var step = { ArrowRight: 0.03, ArrowUp: 0.03, ArrowLeft: -0.03, ArrowDown: -0.03 }[e.key];
    if (step == null) return;
    e.preventDefault();
    var ch = +f.getAttribute('data-ch');
    setLevel(f, ch, S.levels[S.mix][ch] + step);
  });
  function setLevel(f, ch, v) {
    v = Math.min(1, Math.max(0, v));
    S.levels[S.mix][ch] = v;
    f.querySelector('.d-ffill').style.width = v * 100 + '%';
    f.querySelector('.d-thumb').style.left = v * 100 + '%';
    f.setAttribute('aria-valuenow', String(Math.round(v * 100)));
    root.querySelector('[data-db="' + ch + '"]').textContent = db(v) + ' dB';
  }

  /* ---------- Clock ---------- */

  var timer = null, last = 0, lastKey = '';
  function tick() {
    var t = performance.now(), dt = Math.min(t - last, 300);
    last = t;
    if (S.playing && !document.hidden) advance(dt / BAR_MS);
    paint(false);
    var k = S.song + ':' + S.sec + ':' + S.inNote;
    if (k !== lastKey) { lastKey = k; scrollToCurrent(); }
  }
  function scrollToCurrent() {
    if (S.view !== 'set') return;
    var cur = el.set.querySelector('.d-note.is-cur, .d-sec.is-cur, .d-song.is-active .d-row');
    if (!cur) return;
    var vr = el.body.getBoundingClientRect(), r = cur.getBoundingClientRect();
    if (r.top < vr.top) el.body.scrollTop -= vr.top - r.top + 8;
    else if (r.bottom > vr.bottom) el.body.scrollTop += r.bottom - vr.bottom + 8;
  }
  function start() { if (timer) return; last = performance.now(); timer = window.setInterval(tick, 80); }
  function stop() { if (!timer) return; window.clearInterval(timer); timer = null; }

  paint(true);

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) start(); else stop(); });
    }, { threshold: 0.05 }).observe(root);
  } else {
    start();
  }
})();
