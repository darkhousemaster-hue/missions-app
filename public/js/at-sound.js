/* Sound: the texts of a part read aloud, the music, the short sounds, and which
 * phone of a team plays them.
 *
 * Two phones side by side would echo, so only one plays. Which one is kept on
 * the server, and RUN.run.sound tells each phone: 'ask' (this one began the trail
 * and has not decided yet), 'here', 'elsewhere' or 'off'. A trail without any
 * sound has no such field, and then nothing of this shows.
 *
 * All voices run through one <audio> element. A phone lets a page make a sound
 * only after a tap; an element that has played in one may go on by itself with
 * other files, a second element may not. And an iPhone on silent plays it, which
 * it would not do for Web Audio. Music has to go round without a gap and to fade,
 * which an element can not do: that is at-music.js, and here stands what it plays.
 *
 * A classic script, loaded before the player's own. It uses the player's helpers
 * ($, esc, api, show, toast, RUN, runId ...), which exist by the time anything
 * here runs. */
'use strict';
const ATSound = (() => {
  const css = `
/* The button a text begins with. It stands in the text like an initial, and the
   ring around it fills while the voice goes on. */
.told{display:flow-root}
.told.one{display:flex;align-items:center;margin-bottom:13px}
.told.one .voice{margin:0 13px 0 0}
.told.one .story{margin:0}
.voice{flex:0 0 auto;position:relative;float:left;width:var(--tap,44px);height:var(--tap,44px);margin:4px 13px 2px 0;padding:0;border-radius:50%;color:inherit}
.voice svg{display:block;width:100%;height:100%}
.voice .bed{fill:currentColor;fill-opacity:.1;stroke:currentColor;stroke-opacity:.38;stroke-width:1.5;transition:fill-opacity .18s var(--ease)}
.voice .far{fill:none;stroke:var(--gold);stroke-width:3;stroke-dasharray:0 200;transform:rotate(-90deg);transform-origin:50% 50%}
.voice .go,.voice .hold{fill:currentColor}
.voice .hold,.voice.on .go{display:none}
.voice.on .hold{display:block}
.voice.on .bed,.voice:active .bed{fill-opacity:.18}
.voice:focus-visible{outline:2px solid var(--gold);outline-offset:3px}
/* Until the first sound is there, a short piece of the ring goes round. */
.voice.slow .far{stroke-dasharray:22 200 !important;animation:atvoice 1s linear infinite}
@keyframes atvoice{to{transform:rotate(270deg)}}
/* On paper it is drawn with the paper's own ink. */
.paper .voice .far{stroke:currentColor}
.paper .voice:focus-visible{outline-color:currentColor}
/* In a talk it is smaller than the finger that hits it. */
.said .voice{--v:calc(var(--tap,44px) * .78);width:var(--v);height:var(--v);margin:1px 11px 0 -3px}
.said .voice::after{content:'';position:absolute;inset:calc((var(--v) - var(--tap,44px)) / 2)}
.outcome:has(.voice){display:flow-root}
.picks .outcome:not(.at) .voice{float:none;display:block;margin:0 auto 7px}

/* The speaker in the bar. With it the progress moves under the title, as it does
   with a key ring, and on a page without a bar it floats. */
.icobtn[hidden]{display:none}
.icobtn .w,.icobtn[aria-pressed=true] .x{display:none}
.icobtn[aria-pressed=true] .w{display:block}
.icobtn[aria-pressed=true] svg{stroke:var(--gold)}
.topbar.sounds{padding-bottom:19px}
.topbar.sounds .prog{position:absolute;left:0;right:0;bottom:7px;gap:4px}
.topbar.sounds .prog i{flex:1;width:auto}
#v-play.designed .topbar.sounds .prog,.after .topbar.sounds .prog{left:18px;right:18px;bottom:auto}
#v-play.designed .topbar.sounds:not(.ringed) .prog{top:calc(max(14px,env(safe-area-inset-top)) + 41px)}
.after .topbar.sounds:not(.ringed) .prog{top:41px}
#sound-float{position:absolute;z-index:4;right:20px;top:max(26px,env(safe-area-inset-top))}
#sound-float.over{right:12px;top:max(12px,env(safe-area-inset-top));width:44px;height:44px;background:var(--shade,oklch(0.14 0.02 265 / .8))}
#sound-float.aside{right:auto;left:12px}
#app.floats > .view:not(#v-play):not(.after){padding-top:calc(max(26px,env(safe-area-inset-top)) + 46px)}
#v-sound h1:focus{outline:none}
@media (prefers-reduced-motion:reduce){.voice.slow .far{animation:none}}
`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));

  // ── What stands on the page ────────────────────────────────────────────────
  const ICON = '<svg viewBox="0 0 44 44" aria-hidden="true"><circle class="bed" cx="22" cy="22" r="20.5"/><circle class="far" cx="22" cy="22" r="20.5" pathLength="100"/>'
    + '<path class="go" d="M17.8 13.9v16.2L31 22z"/><path class="hold" d="M16.6 14.4h3.9v15.2h-3.9zM23.5 14.4h3.9v15.2h-3.9z"/></svg>';
  const SPEAKER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.6 9.4v5.2h3.5l4.6 3.9v-13l-4.6 3.9z"/><path class="w" d="M15.2 9.3a3.9 3.9 0 0 1 0 5.4M17.9 6.6a7.7 7.7 0 0 1 0 10.8"/><path class="x" d="M15.6 9.7l4.6 4.6M20.2 9.7l-4.6 4.6"/></svg>';
  // `old` is for what was said earlier in a talk: it can be heard again, but does
  // not start by itself.
  const button = (path, old) => !path ? '' : '<button type="button" class="voice" data-voice="' + esc(path) + '"' + (old ? ' data-old' : '') + ' aria-label="' + esc(T('voice_play')) + '">' + ICON + '</button>';
  // A text of a part, with its voice if it has one. The button stands beside the
  // text, not in it: a design that hides the text leaves the voice.
  const told = (text, path) => {
    const p = text ? '<p class="story">' + esc(text) + '</p>' : '';
    return !path ? p : '<div class="told' + (text && text.length < 42 && !text.includes('\n') ? ' one' : '') + '">' + button(path) + p + '</div>';
  };

  // ── One voice at a time ────────────────────────────────────────────────────
  const el = new Audio(); el.preload = 'auto';
  const kept = new Map(), coming = new Set();   // files held on the phone, for places without a signal
  const left = new Map();                       // where a voice was stopped: [seconds, how much of it]
  let now = '', queue = [], wait = 0;           // the voice on the element, and what follows it by itself
  let byHand = false, open = false, shut = false, slept = false, cut = '';
  const speaking = () => !!now && !el.paused;
  const share = () => el.duration > 0 && el.duration < Infinity ? Math.min(1, el.currentTime / el.duration) : 0;

  // A tap: from here on this page may make sounds. It has to run inside the tap.
  const HUSH = 'data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACA' + 'gICA'.repeat(266) + 'gA==';
  function unlock() {
    if (has() && RUN.run.music) ATMusic.open();
    shut = false;
    if (open || now) return;
    open = true; el.src = HUSH;
    el.play().catch(e => { if (e.name === 'NotAllowedError') open = false; });
  }
  function play(path) {
    clearTimeout(wait);
    if (now !== path) { stop(); now = path; el.src = kept.get(path) || '/uploads/' + path; }
    queue = queue.filter(p => p !== path); cut = '';
    remember(path); holdWake();
    el.play().then(() => { open = true; }, e => {
      if (now !== path || e.name !== 'NotAllowedError') return;
      // The browser wants a tap first. The next one will do, wherever it is.
      heard.delete(path); shut = true; open = false; stop();
    });
    paint();
  }
  // Ends the voice and keeps its place, so that its button can take it up again.
  function stop() {
    if (!now) return;
    if (el.currentTime > .3 && !el.ended) left.set(now, [el.currentTime, share()]); else left.delete(now);
    now = ''; el.pause(); paint(); settle();
  }
  function next() {
    clearTimeout(wait);
    if (!queue.length || !here()) return;
    if (others()) wait = setTimeout(next, 500);      // a recording or a video that is running goes first
    else if (rings > Date.now()) wait = setTimeout(next, rings - Date.now());      // and so does the sound of something solved
    else { byHand = false; play(queue[0]); }
  }
  // A silent film in the background of a page and the camera's picture do not count.
  const heardOf = m => !m.muted && !m.loop && !m.srcObject;
  const others = () => [...document.querySelectorAll('audio,video')].some(m => !m.paused && !m.ended && heardOf(m));
  // Nobody touches the phone while listening, so it stays awake that long.
  const settle = () => { if (!speaking() && !ATStage.isOpen() && !staysOn(RUN && currentNode())) dropWake(); };

  el.addEventListener('loadedmetadata', () => { const at = left.get(now); left.delete(now); if (at && at[0] < el.duration - .4) el.currentTime = at[0]; });
  el.addEventListener('ended', () => { if (!now) return; now = ''; paint(); settle(); level(); wait = setTimeout(next, 450); });
  el.addEventListener('error', () => {
    const p = now; if (!p) return;
    if (kept.has(p)) { drop(p); el.src = '/uploads/' + p; el.play().catch(() => {}); return; }
    now = ''; paint(); settle(); if (byHand) toast(T('voice_none'), true);
  });
  for (const e of ['play', 'playing', 'waiting', 'pause']) el.addEventListener(e, () => { if (!now) return; paint(); level(); if (e === 'pause') settle(); });

  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-voice]');
    if (!e.target.closest || !e.target.closest('#b-sound,#sound-float')) rouse();
    if (!b) { if (shut) { unlock(); later(); } return; }
    byHand = true;
    if (b.dataset.voice === now && !el.paused) el.pause();
    else { shut = false; play(b.dataset.voice); }
  }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') return; rouse(); if (shut) { unlock(); later(); } }, true);
  // Somebody plays a recording or a video: the voice makes room.
  document.addEventListener('play', e => { if (speaking() && heardOf(e.target)) el.pause(); level(); }, true);
  for (const e of ['pause', 'ended', 'volumechange']) document.addEventListener(e, level, true);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { stale = true; mark(); slept = speaking(); if (slept) el.pause(); }
    else if (slept) { slept = false; if (now) play(now); }
  });

  // ── Music ──────────────────────────────────────────────────────────────────
  // It goes by the part on the screen. What follows a part, its last words or the
  // object it hands over, still belongs to it, and so does the end of the trail.
  const known = new Map(), LOW = .2, WALK = .5;     // the pieces this phone was told of; how loud under a voice, and on a way
  let piece = '', way = false, low = false, still = 0;
  function scene() {
    const m = RUN.run.music; if (!m) return;
    for (const p of m.pieces) known.set(p.id, p);
    const at = currentView(), n = at === 'v-play' && !inStory ? currentNode() : null, was = piece;
    if (n) piece = n.music || (n === mainNode() ? m.before : piece || m.before);
    else if (at === 'v-intro' || at === 'v-start') piece = m.start || 'none';
    way = !!n && n.kind === 'nav';
    if (!here()) return ATMusic.hush();
    // Opened again, it goes on where it was, and one that is over stays over.
    ATMusic.play(known.get(piece) || null, was ? 0 : spot(piece));
    ATMusic.ready(Object.values(m.effects).filter(Boolean)); level();
  }
  // A browser that was opened again plays from the next tap on, and an iPhone may
  // want one after the lock screen.
  function rouse() { if (here() && RUN.run.music && ATMusic.asleep) ATMusic.open(); }
  // Down while somebody speaks or a film runs, and up again a moment after, not
  // in the breath between two sentences.
  function level() {
    if (!has() || !RUN.run.music) return;
    clearTimeout(still);
    if (speaking() || others()) low = true;
    else if (low) still = setTimeout(() => { low = speaking() || others(); level(); }, 800);
    ATMusic.quiet((low ? LOW : 1) * (way ? WALK : 1));
  }
  const place = () => 'at_music_' + runId;
  function spot(id) { try { const [p, sec] = JSON.parse(localStorage.getItem(place()) || '[]'); return p === id ? sec : 0; } catch (e) { return 0; } }
  function mark() {
    if (!ATMusic.piece) return;
    try { for (const k of Object.keys(localStorage)) if (k.startsWith('at_music_') && k !== place()) localStorage.removeItem(k); localStorage.setItem(place(), JSON.stringify([ATMusic.piece, Math.round(ATMusic.heard * 10) / 10])); } catch (e) { /* a private window */ }
  }
  ATMusic.onEnd = mark; addEventListener('pagehide', mark);

  // ── Short sounds ───────────────────────────────────────────────────────────
  // What has happened since the page was last looked at, on whichever phone: a
  // part was solved, a hint has come. After a while in the background that is old
  // news and makes no sound.
  let seen = null, stale = false, rings = 0;
  const RIDDLE = ['answer', 'code', 'qr', 'ar'];
  function news() {
    const was = seen; let what = '';
    seen = new Map((RUN.nodes || []).map(n => [n.id, { open: n.status === 'open', hints: n.hints.length }]));
    if (was) for (const n of RUN.nodes || []) {
      const w = was.get(n.id); if (!w || !w.open) continue;
      if (n.status === 'done' && RIDDLE.includes(n.trigger_kind)) what = 'solved';
      else if (n.status === 'open' && n.hints.length > w.hints) what = what || 'hint';
    }
    if (what) effect(what);
  }
  function effect(name) {
    const path = here() && RUN.run.music && RUN.run.music.effects[name], sec = path ? ATMusic.hit(path) : 0;
    if (sec) rings = Date.now() + Math.min(2, sec * .7) * 1000;      // whoever speaks next lets it ring out
  }

  // ── What was heard already ─────────────────────────────────────────────────
  // A voice starts by itself once, on this phone and in this run.
  let heard = new Set(), of = null;
  const key = () => 'at_heard_' + runId;
  function recall() {
    if (of === runId) return;
    of = runId; heard = new Set(); wish = null; last = ''; left.clear(); queue = []; piece = ''; seen = null; stale = false;
    try { heard = new Set(JSON.parse(localStorage.getItem(key()) || '[]')); } catch (e) { /* then all of it is new */ }
  }
  function remember(path) {
    if (heard.has(path)) return;
    heard.add(path);
    try { for (const k of Object.keys(localStorage)) if (k.startsWith('at_heard_') && k !== key()) localStorage.removeItem(k); localStorage.setItem(key(), JSON.stringify([...heard])); } catch (e) { /* a private window */ }
  }

  // ── Following the page ─────────────────────────────────────────────────────
  // Whatever changes on it: a voice whose text is gone ends, and one that is new
  // begins, if the sound comes from here. Drawing the same part again changes
  // nothing.
  let soon = 0, eye = null;
  const later = () => { if (!soon) soon = requestAnimationFrame(look); };
  function look() {
    soon = 0; bar();
    if (!has()) { stop(); queue = []; ATMusic.hush(); return; }
    recall(); news(); scene();
    const view = document.querySelector('.view.on'), sheet = $('#sheet').classList.contains('on') ? $('#sheet-in') : null;
    const all = [...document.querySelectorAll('[data-voice]')].filter(b => (view && view.contains(b)) || (sheet && sheet.contains(b)));
    if (now && !all.some(b => b.dataset.voice === now)) stop();
    // A letter that is open is read before what lies behind it.
    const top = sheet ? all.filter(b => sheet.contains(b)) : [];
    const fresh = (top.length ? top : all).filter(b => !('old' in b.dataset)).map(b => b.dataset.voice).filter(p => !heard.has(p));
    queue = queue.filter(p => fresh.includes(p));
    if (here() && !shut && fresh.some(p => !queue.includes(p))) { queue = fresh; next(); }
    paint();
  }
  let frame = 0;
  function paint() {
    const going = speaking();
    for (const b of document.querySelectorAll('[data-voice]')) {
      const mine = b.dataset.voice === now, on = mine && going, label = T(on ? 'voice_pause' : 'voice_play'), far = mine ? share() : (left.get(b.dataset.voice) || [0, 0])[1];
      b.classList.toggle('on', on); b.classList.toggle('slow', on && el.readyState < 3);
      if (b.getAttribute('aria-label') !== label) b.setAttribute('aria-label', label);
      b.querySelector('.far').style.strokeDasharray = 100 * far + ' 200';
    }
    if (going && !frame) frame = requestAnimationFrame(() => { frame = 0; paint(); });
  }

  // ── Held on the phone ──────────────────────────────────────────────────────
  const HELD = 12;
  const drop = p => { URL.revokeObjectURL(kept.get(p)); kept.delete(p); };
  async function keep(p) {
    if (kept.has(p) || coming.has(p)) return;
    coming.add(p);
    try {
      const r = await fetch('/uploads/' + p);
      if (r.ok) { kept.set(p, URL.createObjectURL(await r.blob())); for (const k of [...kept.keys()]) if (kept.size > HELD && k !== now && k !== p) drop(k); }
    } catch (e) { /* it is asked for once more when it is needed */ }
    coming.delete(p);
  }
  // The voices of what is open. A phone that stays quiet does not fetch them. It
  // is called with every new part, a good moment to say what could not be said.
  function ahead() {
    if (has() && wish !== null) tell();
    if (!here()) return;
    if (RUN.run.music) ATMusic.keep([...RUN.run.music.pieces.map(p => p.file), ...Object.values(RUN.run.music.effects).filter(Boolean)]);
    for (const n of RUN.nodes || []) {
      if (n.status !== 'open') continue;
      const r = n.riddle || {};
      [...Object.values(n.voice || {}), r.opening_voice, ...(r.items || []).map(q => q.a_voice), ...(r.choices || []).map(c => c.reply_voice), ...(n.assets || []).map(a => a.voice)].filter(Boolean).forEach(keep);
    }
  }

  // ── Which phone plays ──────────────────────────────────────────────────────
  // What is decided here counts at once. Without a signal the server hears of it
  // later, with the next thing that is read from it.
  let wish = null, last = '', sure = 0, mine = '';
  const has = () => !!(runId && RUN && RUN.run.sound);
  const mode = () => wish === null ? RUN.run.sound : wish ? 'here' : 'off';
  const here = () => has() && mode() === 'here';
  async function tell() {
    const on = wish, id = runId, res = await api('/run/' + id + '/sound', { on }).catch(() => ({}));
    if (!res.run || runId !== id || wish !== on) return;
    wish = null; sure = Date.now(); last = mine = RUN.run.sound = res.run.sound; later();
  }
  function decide(on) { wish = on; last = mode(); bar(); ahead(); }
  function flip() {
    const on = !here();
    if (on) unlock();
    const was = cut;
    decide(on);
    if (!on) { queue = []; if (speaking()) { el.pause(); cut = now; } }
    else if (was && was === now) play(now);
    look();
  }
  // The page has read where the team is (`asked` is when it began to). Another
  // phone may have taken the sound over: then this one goes quiet.
  function sync(asked) {
    recall(); if (!has()) return bar();
    if (stale && !document.hidden) { stale = false; seen = null; }
    if (asked < sure) RUN.run.sound = mine;         // it was asked before the server knew
    const was = last; last = mode();
    if (was === 'here' && last !== 'here') { stop(); queue = []; if (last === 'elsewhere') toast(T('sound_moved')); }
    if (wish !== null) tell();
    if (!eye) { eye = new MutationObserver(later); eye.observe(document.body, { childList: true, subtree: true }); }
    later();
  }
  // Asked once, on one of the first screens, of the phone that began the trail.
  function ask(then) {
    if (!has() || mode() !== 'ask') return then();
    const go = on => { if (on) unlock(); decide(on); then(); };
    $('#b-sound-on').onclick = () => go(true); $('#b-sound-off').onclick = () => go(false);
    show('v-sound'); $('#v-sound h1').focus({ preventScroll: true });
  }
  function bar() {
    const on = has(), v = $('#v-play'), top = v.querySelector('.topbar'), team = $('#b-team');
    let b = $('#b-sound');
    if (!b) {
      if (!on) return;
      const make = id => Object.assign(document.createElement('button'), { id, type: 'button', className: 'icobtn', innerHTML: SPEAKER, onclick: flip });
      b = make('b-sound'); $('#app').prepend(make('sound-float'));
    }
    if (team.previousElementSibling !== b) top.insertBefore(b, team);
    const f = $('#sound-float'), at = currentView(), ring = $('#ring-float');
    b.hidden = !on; f.hidden = !on || !(at === 'v-play' ? v.classList.contains('nochrome') : ['v-intro', 'v-start', 'v-gain', 'v-end'].includes(at));
    f.classList.toggle('over', at === 'v-play'); f.classList.toggle('aside', at === 'v-play' && !!ring && !ring.hidden);
    top.classList.toggle('sounds', on); $('#app').classList.toggle('floats', !f.hidden);
    for (const x of [b, f]) { x.setAttribute('aria-label', T('sound')); x.setAttribute('aria-pressed', String(here())); }
  }

  // A letter is read each time it is opened.
  const again = path => { if (path) heard.delete(path); };
  return { button, told, ask, sync, look: later, ahead, again, speaking, effect, get now() { return now; } };
})();
