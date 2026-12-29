/* Music and short sounds, for at-sound.js, which says what plays and when.
 *
 * MP3 and AAC add a little silence at both ends of a file, so <audio loop> leaves
 * a hole in the music. Here a piece is decoded and goes round between two points
 * of it. One piece fades into the next, and one that has been played as often as
 * it should fades out and stays quiet. This file knows nothing of the trail.
 *
 * A phone lets a page make sounds only after a tap: open() has to run in one. An
 * iPhone can lose the whole engine behind the lock screen. Then the next tap
 * makes a new one, and the music goes on where it was. */
'use strict';
const ATMusic = (() => {
  const OVER = 2, LAST = 5, REST = 20000;     // seconds from one piece to the next, seconds out at the end, ms until an engine without work stops
  const DECODED = 2, HELD = 12;               // two minutes of music are 45 MB when decoded
  let ctx = null, level = null, all = null, stuck = false, resting = false;
  let on = false, want = null, deck = null, busy = '', failed = 0, loud = 1, rest = 0;
  let onEnd = () => {};

  // ── Files ──────────────────────────────────────────────────────────────────
  const files = new Map(), decoded = new Map(), shorts = new Map();
  function fetched(path) {
    const has = files.get(path); if (has) { files.delete(path); files.set(path, has); return has; }
    const p = fetch('/uploads/' + path).then(r => { if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); });
    files.set(path, p); p.catch(() => files.delete(path));
    for (const k of files.keys()) { if (files.size <= HELD) break; if (k !== path && !(want && want.file === k)) files.delete(k); }
    return p;
  }
  // The engine takes the file's bytes away while it decodes them, so it gets a copy.
  const decode = async path => ctx.decodeAudioData((await fetched(path)).slice(0));
  const keep = paths => { for (const p of paths) fetched(p).catch(() => { /* it is asked for once more when it is needed */ }); };

  // ── The engine ─────────────────────────────────────────────────────────────
  // A volume that can be sent somewhere else while it is still on its way.
  function volume(v, to) {
    const g = ctx.createGain(), c = ctx; let a = v, b = v, t0 = 0, t1 = 0;
    g.gain.value = v; g.connect(to);
    const now = () => c.currentTime >= t1 ? b : a + (b - a) * (c.currentTime - t0) / (t1 - t0);
    return { node: g, now, go(x, sec) {
      if (x === b) return;
      a = now(); b = x; t0 = c.currentTime; t1 = t0 + sec;
      g.gain.cancelScheduledValues(0); g.gain.setValueAtTime(a, t0); g.gain.linearRampToValueAtTime(b, t1);
    } };
  }
  function build() {
    // Nothing here has to answer at once, and a longer buffer does not stutter.
    try { ctx = new AudioContext({ latencyHint: 'playback' }); } catch (e) { ctx = null; return; }      // a browser without it plays no music
    all = volume(1, ctx.destination); level = volume(loud, all.node); stuck = false; ready(short);
    ctx.onstatechange = () => { if (ctx && ctx.state === 'running') run(); };
  }
  function lose() {
    const was = ctx, at = heard(); if (deck) want = { ...want, from: at };
    ctx = null; deck = null; busy = ''; decoded.clear(); shorts.clear();
    try { was.close(); } catch (e) { /* it is gone already */ }
  }
  // Inside a tap: from here on there may be sound.
  function open() {
    on = true;
    // An iPhone on silent plays a film but not this, unless the page says what it is.
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* only Safari has it */ }
    if (ctx && stuck) lose();
    if (!ctx) build();
    wake();
  }
  function wake() {
    if (!ctx || !on || document.hidden) return;
    all.go(1, .4); clearTimeout(rest); resting = false;
    if (ctx.state === 'running') return run();
    const c = ctx; c.resume().then(run, () => {});
    setTimeout(() => { if (ctx === c && on && !document.hidden && c.state !== 'running') stuck = true; }, 1200);
  }
  // `now`: the page is on its way out, there is no time left to fade.
  function hush(now) {
    on = false; if (!ctx) return;
    const c = ctx; clearTimeout(rest);
    if (now) return void c.suspend().catch(() => {});
    all.go(0, .25); rest = setTimeout(() => { if (ctx === c && !on) c.suspend().catch(() => {}); }, 300);
  }
  // Without anything to play it stops after a while, which saves the battery.
  function idle() {
    clearTimeout(rest); const c = ctx;
    rest = setTimeout(() => { if (ctx === c && on && !deck && !busy) { resting = true; c.suspend().catch(() => {}); } }, REST);
  }
  document.addEventListener('visibilitychange', () => {
    if (!ctx || !on) return;
    if (document.hidden) ctx.suspend().catch(() => {}); else { wake(); setTimeout(wake, 350); }
  });

  // ── Pieces ─────────────────────────────────────────────────────────────────
  // How much of the piece was heard, in seconds, all rounds together.
  const heard = () => deck ? deck.from + Math.max(0, ctx.currentTime - deck.t0) : want ? want.from : 0;
  const ends = (p, len) => { const a = p.loop ? Math.min(p.loop[0], len) : 0, b = p.loop ? Math.min(p.loop[1], len) : len; return { a, b, round: b - a, last: p.plays > 0 ? b + (p.plays - 1) * (b - a) : Infinity }; };
  function run() {
    if (deck && !on && (!want || deck.id !== want.id)) { const d = deck; deck = null; d.v.node.disconnect(); try { d.src.stop(); } catch (e) { /* it has ended */ } }
    if (!ctx || !on || ctx.state !== 'running' || document.hidden) return;
    if (deck && (!want || deck.id !== want.id)) { if (!want || want.over || decoded.has(want.file)) leave(); }
    if (!want || want.over) { if (!deck) idle(); return; }
    if ((deck && deck.id === want.id) || busy === want.file || Date.now() - failed < 8000) return;
    const buf = decoded.get(want.file);
    if (buf) return begin(buf);
    const path = busy = want.file, c = ctx;
    decode(path).then(b => {
      if (ctx !== c) return;
      busy = ''; decoded.set(path, b);
      for (const k of decoded.keys()) { if (decoded.size <= DECODED) break; if (k !== path) decoded.delete(k); }
      run(); }, () => {
      if (ctx !== c) return;
      // Without a signal, or a file that is no sound: what belonged to the scene
      // before does not go on for that.
      busy = ''; failed = Date.now(); if (want && want.file === path && deck && deck.id !== want.id) leave();
      setTimeout(run, 8100);
    });
  }
  function begin(buf) {
    const p = want, e = ends(p, buf.duration); if (e.round < .5) { p.over = true; return; }
    if (p.from > e.last - 1) { p.over = true; return onEnd(p.id); }
    const src = ctx.createBufferSource(), tail = ctx.createGain(), t = ctx.currentTime + .02;
    const v = volume(0, level.node); src.buffer = buf; src.loop = true; src.loopStart = e.a; src.loopEnd = e.b; src.connect(tail); tail.connect(v.node);
    src.start(t, p.from < e.b ? p.from : e.a + (p.from - e.a) % e.round);
    if (e.last < Infinity) {
      const end = t + e.last - p.from, out = Math.min(LAST, (e.last - p.from) / 2);
      tail.gain.setValueAtTime(1, end - out); tail.gain.linearRampToValueAtTime(0, end); src.stop(end);
    }
    v.go(p.volume, fading ? OVER : p.from ? 1 : .3);
    const me = deck = { id: p.id, src, v, from: p.from, t0: t };
    src.onended = () => { v.node.disconnect(); if (deck !== me) return; deck = null; if (want && want.id === me.id) want.over = true; onEnd(me.id); idle(); };
  }
  let fading = 0;
  function leave() {
    const d = deck; deck = null; if (!d) return;
    d.v.go(0, OVER); try { d.src.stop(ctx.currentTime + OVER + .05); } catch (e) { /* it has ended */ }
    clearTimeout(fading); fading = setTimeout(() => { fading = 0; }, OVER * 1000);
  }
  // What shall play: a piece, or nothing. The one that plays goes on. `from` is
  // how much of it was heard before the page was opened again, -1 for all of it.
  function play(piece, from) {
    if ((piece ? piece.id : '') === (want ? want.id : '')) return run();
    want = piece && piece.file ? { ...piece, from: Math.max(0, from || 0), over: from < 0 } : null; failed = 0;
    if (ctx && on && ctx.state !== 'running') wake(); else run();
  }
  // 1 is as loud as the piece should be. Down quickly, up slowly.
  function quiet(x) { if (x === loud) return; const down = x < loud; loud = x; if (level) level.go(x, down ? .35 : 1.4); }

  // ── Short sounds ───────────────────────────────────────────────────────────
  // Decoded beforehand: one that comes late is worse than none. Every new engine
  // needs them again.
  let short = [];
  function ready(paths) {
    short = paths; if (!ctx) return;
    for (const p of paths) if (!shorts.has(p)) { const c = ctx; shorts.set(p, null); decode(p).then(b => { if (ctx === c) shorts.set(p, b); }, () => { if (ctx === c) shorts.delete(p); }); }
  }
  // Says how many seconds it takes.
  function hit(path) {
    const b = ctx && on && !document.hidden && shorts.get(path); if (!b) return 0;
    const src = ctx.createBufferSource(); src.buffer = b; src.connect(all.node); src.start();
    if (ctx.state !== 'running') wake(); else if (!deck) idle();
    return b.duration;
  }

  return { open, wake, hush, play, quiet, keep, ready, hit,
    get piece() { return want ? want.id : ''; }, get heard() { return !want ? 0 : want.over ? -1 : heard(); }, get playing() { return deck ? deck.id : ''; },
    // Whether a tap would help: there is no engine yet, or it does not run although it should.
    get asleep() { return !on || !ctx || (ctx.state !== 'running' && !resting); }, set onEnd(f) { onEnd = f; } };
})();
