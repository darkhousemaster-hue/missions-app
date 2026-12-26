/* The time window: a wide picture of the past that hangs where the place was.
 * The phone is the frame. Turned by one degree it shows the picture one degree
 * further on; a finger moves the picture itself, and that stays, because a
 * compass is often wrong. Without a sensor the finger does everything.
 *
 *   ATWindow.open(find, { from, onClose })
 *
 * find.path is the picture, find.meta its settings: fov, heading, pitch, now,
 * lights (see at/README.md). */
'use strict';
const ATWindow = (() => {
  const css = `
.tw-pane{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform;transition:opacity .35s}
.tw-pane img{position:absolute;left:0;top:0;width:100%;height:100%;will-change:transform;pointer-events:none;-webkit-user-drag:none}
.tw-pane .now{opacity:0;transition:opacity .22s}
.today .tw-pane .now{opacity:1}
.tw-off .tw-pane{opacity:.34}
.tw-off .stg-say{opacity:0;visibility:hidden}
.tw-veil{position:absolute;inset:0;background:var(--stg-bg,oklch(0.10 0.02 265));transition:opacity .6s;pointer-events:none}
.tw-seen .tw-veil{opacity:0}
.tw-light{position:absolute;aspect-ratio:1;transform:translate(-50%,-50%);border-radius:50%;opacity:0;pointer-events:none;will-change:opacity;
  background:radial-gradient(closest-side,oklch(0.99 0.03 95) 0 15%,oklch(0.93 0.13 88) 27%,oklch(0.82 0.17 68 / .62) 42%,oklch(0.72 0.17 52 / .2) 66%,transparent)}
.today .tw-light{visibility:hidden}
.tw-tape{position:relative;height:38px;max-width:440px;margin:12px auto 0;border-radius:12px;background:var(--bar);box-shadow:inset 0 0 0 1px var(--edge)}
.tw-tape::after{content:'';position:absolute;left:50%;top:-1px;margin-left:-6px;border:6px solid transparent;border-top:8px solid var(--gold,oklch(0.8 0.12 85));border-bottom:0}
.tw-tape div{position:absolute;inset:0 8px;overflow:hidden;-webkit-mask-image:linear-gradient(90deg,transparent,#000 20%,#000 80%,transparent);mask-image:linear-gradient(90deg,transparent,#000 20%,#000 80%,transparent)}
.tw-tape .tw-strip{inset:12px auto auto 50%;height:26px;overflow:visible;-webkit-mask-image:none;mask-image:none;will-change:transform}
.tw-strip i{position:absolute;bottom:9px;width:1px;height:5px;background:currentColor;opacity:.6}
.tw-strip i.big{height:9px;opacity:.95}
.tw-strip b{position:absolute;bottom:9px;transform:translateX(-50%);font:700 13px/1 var(--body,system-ui,sans-serif);letter-spacing:.03em}
.tw-strip u{position:absolute;bottom:4px;height:2px;border-radius:1px;background:var(--gold,oklch(0.8 0.12 85))}
.tw-more{position:absolute;top:50%;z-index:2;display:flex;align-items:center;gap:8px;max-width:min(74vw,320px);margin-top:-26px;padding:14px 18px;border-radius:26px;background:var(--bar);
  font:600 16px/1.25 var(--body,system-ui,sans-serif);opacity:0;visibility:hidden;transition:opacity .3s,visibility .3s;pointer-events:none}
.tw-more.on{opacity:1;visibility:visible}
.tw-more.l{left:max(12px,env(safe-area-inset-left))}.tw-more.r{right:max(12px,env(safe-area-inset-right))}
.tw-more svg{color:var(--gold,oklch(0.8 0.12 85));flex:0 0 auto}
@media (prefers-reduced-motion:no-preference){.tw-more.on svg{animation:twpull 1.1s ease-in-out infinite alternate}@keyframes twpull{from{transform:none}to{transform:translateX(var(--pull))}}}
@media (max-height:460px){.tw-tape{margin-top:2px}}
`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
  const { wrap, icon, calm } = ATStage, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ZOOM = 3, TAPE = 3;                              // px of the compass tape per degree
  const GLOW = 3.4;                                      // how far a light shines, in its own radius

  // A light flashes, rests, and starts again: never faster than about once a
  // second, so it can be counted and harms nobody. It is part of the riddle and
  // stays on for people who asked for less motion.
  const STEP = 900, LIT = 430, RAMP = 90;
  function flash(el, l) {
    const all = l.count * STEP + l.pause * 1000, frames = [], at = (ms, opacity) => frames.push({ offset: ms / all, opacity });
    for (let i = 0; i < l.count; i++) { const s = i * STEP; at(s, 0); at(s + RAMP, 1); at(s + LIT, 1); at(s + LIT + RAMP, 0); }
    at(all, 0);
    return el.animate(frames, { duration: all, iterations: Infinity });
  }
  function light(l) {
    const el = document.createElement('i'); el.className = 'tw-light';
    el.style.left = l.x + '%'; el.style.top = l.y + '%'; el.style.width = l.r * 2 * GLOW + '%';
    return el;
  }

  function open(a, { from, onClose, url = p => '/uploads/' + p } = {}) {
    const m = a.meta || {}, fov = clamp(Number(m.fov) || 90, 20, 360), whole = fov >= 360, aims = m.heading !== null && m.heading !== undefined;
    const mid = aims ? Number(m.heading) || 0 : 180, tilt = Number(m.pitch) || 0;
    // Straight from the tap that opened it: later an iPhone does not ask.
    const sensor = ATStage.motion(), asked = sensor.start();
    let raf = 0, gone = false;
    const s = ATStage.open({ title: a.title, label: T('win_label'), from, onClose: () => { gone = true; cancelAnimationFrame(raf); sensor.stop(); removeEventListener('resize', fit); if (onClose) onClose(); } });
    const view = s.view, sayDir = document.createElement('p'); sayDir.className = 'ear'; sayDir.setAttribute('role', 'status'); s.root.appendChild(sayDir);

    // ── The picture, twice when it goes all the way round ───────────────────
    const panes = Array.from({ length: whole ? 2 : 1 }, () => {
      const p = document.createElement('div'); p.className = 'tw-pane';
      const im = new Image(); im.alt = ''; im.draggable = false; p.appendChild(im);
      if (m.now) p.appendChild(Object.assign(new Image(), { className: 'now', alt: '', draggable: false }));
      (m.lights || []).forEach(l => p.appendChild(light(l)));
      view.appendChild(p); return p;
    });
    const veil = Object.assign(document.createElement('div'), { className: 'tw-veil' }); view.appendChild(veil);
    // The compass tape: which way the picture is, in gold, and which way this is.
    const tape = Object.assign(document.createElement('div'), { className: 'tw-tape' }), strip = Object.assign(document.createElement('div'), { className: 'tw-strip' });
    tape.setAttribute('aria-hidden', 'true');
    const dirs = T('dirs').split(',');
    strip.innerHTML = Array.from({ length: 73 }, (_, i) => { const d = i * 15 - 360, k = ((d % 360) + 360) % 360, x = d * TAPE;
      return aims && k % 45 === 0 ? '<b style="left:' + x + 'px">' + dirs[k / 45] + '</b>' : '<i' + (k % 45 === 0 ? ' class="big"' : '') + ' style="left:' + x + 'px"></i>'; }).join('')
      + [-360, 0, 360].map(o => '<u style="left:' + (o + mid - fov / 2) * TAPE + 'px;width:' + fov * TAPE + 'px"></u>').join('');
    tape.appendChild(document.createElement('div')).appendChild(strip); s.top.appendChild(tape);
    const more = {}; for (const [k, pull] of [['left', '-5px'], ['right', '5px']]) {
      const e = Object.assign(document.createElement('p'), { className: 'tw-more ' + k[0] }); e.style.setProperty('--pull', pull);
      const words = document.createElement('span'); words.textContent = T(k === 'left' ? 'win_left' : 'win_right');
      e.innerHTML = icon(k); if (k === 'left') e.append(words); else e.prepend(words);
      s.root.appendChild(e); more[k] = e;
    }

    // ── The buttons ─────────────────────────────────────────────────────────
    s.bar.innerHTML = '<span><button type="button" class="stg-b" id="tw-turn" aria-label="' + T('win_sensor') + '" aria-pressed="true" hidden>' + icon('turn') + '</button></span>'
      + '<span>' + (m.now ? '<button type="button" class="stg-b word" id="tw-now" aria-pressed="false">' + T('win_today') + '</button>' : '') + '</span>'
      + '<span class="stg-pair" role="group" aria-label="' + T('win_zoom') + '"><button type="button" class="stg-b" id="tw-less" aria-label="' + T('win_further') + '" disabled>' + icon('less') + '</button><button type="button" class="stg-b" id="tw-more" aria-label="' + T('win_closer') + '">' + icon('more') + '</button></span>';
    const bTurn = s.$('#tw-turn'), bLess = s.$('#tw-less'), bMore = s.$('#tw-more');

    // ── Where we look, in degrees from the middle of the picture ────────────
    // What is shown is what the sensor says plus what the finger added.
    const sens = { x: 0, y: 0 }, hand = { x: 0, y: 0 }, cur = { x: 0, y: 0 };
    let W = 0, H = 0, ppd = 1, z = 1, zt = 1, vw = 0, vh = 0, steep = 0;
    let live = false, wanted = true, zero = null, aimed = false, touched = false, dragging = false, spin = null, tx = mid, walked = 0, was = 0, ready = false;
    const limits = () => ({ x: whole ? Infinity : Math.max(0, fov / 2 - vw / (2 * ppd * z)), y: Math.max(0, steep / 2 - vh / (2 * ppd * z)) });
    const raw = () => ({ x: wrap(sens.x + hand.x), y: sens.y + hand.y });
    const goal = () => { const r = raw(), l = limits(); return { x: clamp(r.x, -l.x, l.x), y: clamp(r.y, -l.y, l.y) }; };
    // The finger takes hold of the picture as it is seen, also at its edge.
    const hold = () => { const g = goal(); hand.x = g.x - sens.x; hand.y = g.y - sens.y; };
    const shift = (dx, dy) => { hold(); hand.x -= dx / (ppd * z); hand.y += dy / (ppd * z); hold(); };
    function scale(to, px = vw / 2, py = vh / 2) {
      to = clamp(to, 1, ZOOM); hold();
      // The point under the fingers stays where it is.
      const k = 1 / (ppd * z) - 1 / (ppd * to); hand.x += (px - vw / 2) * k; hand.y -= (py - vh / 2) * k; z = to; hold();
      bLess.disabled = z <= 1.001; bMore.disabled = z >= ZOOM - 0.001;
    }
    function fit() {
      const im = panes[0].firstChild; if (!im.naturalWidth) return;
      vw = view.clientWidth; vh = view.clientHeight;
      // Higher than the screen and wider than the view, with a little to spare
      // for looking up and down.
      const k = Math.max(1.2 * vh / im.naturalHeight, 1.15 * vw / im.naturalWidth);
      W = im.naturalWidth * k; H = im.naturalHeight * k; ppd = W / fov; steep = H / ppd;
      panes.forEach(p => { p.style.width = W + 'px'; p.style.height = H + 'px'; });
    }
    function draw() {
      const w = W * z, top = vh / 2 - (0.5 - cur.y / steep) * H * z; let left = vw / 2 - (0.5 + cur.x / fov) * w;
      if (whole) left = ((left % w) - w) % w;
      panes.forEach((p, i) => { p.style.transform = 'translate3d(' + (left + i * w) + 'px,' + top + 'px,0) scale(' + z + ')'; });
      strip.style.transform = 'translate3d(' + -(((tx % 360) + 360) % 360) * TAPE + 'px,0,0)';
    }
    const toward = (from, to, k) => from + wrap(to - from) * k;
    function frame(t) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(64, t - (was || t)); was = t;
      const p = wanted && sensor.read();
      if (p) {
        if (!live) { live = true; bTurn.hidden = false; bTurn.setAttribute('aria-pressed', 'true'); }
        if (!zero) zero = p.turn;
        const aim = aims && p.north !== null;
        // The first answer of the compass hangs the picture in its place, unless
        // a finger has done so already.
        if (aim && !aimed && touched) hand.x = cur.x - wrap(p.north - mid);
        else if (aim && !aimed) hand.x = 0;
        aimed = aimed || aim;
        sens.x = aim ? wrap(p.north - mid) : wrap(p.turn - zero); sens.y = p.pitch - tilt;
      }
      if (spin && !dragging) {
        shift(spin.x * dt, spin.y * dt); const f = Math.exp(-dt / 240); spin.x *= f; spin.y *= f;
        if (Math.hypot(spin.x, spin.y) < 0.02) spin = null;
      }
      const r = raw(), l = limits(), g = goal(), over = Math.abs(r.x) - l.x, off = live && wanted && !whole && over > (s.root.classList.contains('tw-off') ? 3 : 7);
      const side = r.x > 0 ? 'left' : 'right', flip = Math.abs(g.x - cur.x) > fov / 2 && !whole;
      s.root.classList.toggle('tw-off', off); more.left.classList.toggle('on', off && side === 'left'); more.right.classList.toggle('on', off && side === 'right');
      // A hand trembles, and the closer we are the more it shows.
      const k = !live || dragging || spin ? 1 : 1 - Math.exp(-dt / (55 + 30 * z)), old = cur.x;
      cur.x = whole ? toward(cur.x, g.x, k) : flip ? g.x : cur.x + (g.x - cur.x) * k; cur.y += (g.y - cur.y) * k;
      tx = toward(tx, mid + r.x, live && !dragging ? 1 - Math.exp(-dt / 90) : 1);
      if (ready && live && !flip) { walked += Math.abs(wrap(cur.x - old)); tell(); }
      draw();
    }

    // ── What it says, and when it stops saying it ───────────────────────────
    let step = 0;
    function tell() {
      if (step === 1 && walked > 24) { step = 2; s.say(''); if (aims && aimed && !touched) setTimeout(() => { if (!gone && step === 2 && !touched) s.say(T('win_fit'), 7000); }, 900); }
    }
    const first = how => { if (gone || !ready) return; step = 1; walked = 0; s.say(live ? T(aims && aimed ? 'win_turn' : 'win_lineup') : T(how === 'denied' ? 'win_denied' : 'win_drag'), live ? 0 : 9000); };
    // Which way we look now, for ears: only after the keys, never while turning.
    let earT = 0;
    const ear = () => { clearTimeout(earT); if (aims) earT = setTimeout(() => { sayDir.textContent = T('dir_names').split(',')[Math.round((((mid + cur.x) % 360) + 360) % 360 / 45) % 8]; }, 350); };

    // ── Fingers, keys, buttons ──────────────────────────────────────────────
    let far = 0;
    ATStage.hand(view, {
      start() { dragging = true; spin = null; far = 0; },
      move(dx, dy) { if (!ready) return; far += Math.abs(dx) + Math.abs(dy); if (far > 4) { touched = true; shift(dx, dy); if (far > 70 && step < 3) { step = 3; s.say(''); } } },
      scale(f, x, y) { if (ready) { touched = true; scale(z * f, x, y); zt = z; } },
      end(vx, vy) { dragging = false; if (!live && !calm() && Math.hypot(vx, vy) > 0.25) spin = { x: clamp(vx, -3, 3), y: clamp(vy, -3, 3) }; },
    });
    let zoomRaf = 0;
    const zoomTo = to => {
      zt = clamp(to, 1, ZOOM); cancelAnimationFrame(zoomRaf); if (calm()) return scale(zt);
      const go = () => { scale(Math.abs(zt - z) < 0.008 ? zt : z + (zt - z) * 0.22); if (z !== zt && !gone) zoomRaf = requestAnimationFrame(go); }; go();
    };
    bMore.onclick = () => { zoomTo(zt * 1.45 > ZOOM * 0.93 ? ZOOM : zt * 1.45); if (zt >= ZOOM) bLess.focus({ preventScroll: true }); };
    bLess.onclick = () => { zoomTo(zt / 1.45 < 1.07 ? 1 : zt / 1.45); if (zt <= 1) bMore.focus({ preventScroll: true }); };
    // Wherever the focus is: nothing else in here needs the arrow keys.
    s.root.addEventListener('keydown', e => {
      const px = 46, k = { ArrowLeft: [px, 0], ArrowRight: [-px, 0], ArrowUp: [0, px], ArrowDown: [0, -px] }[e.key];
      if (k && ready) { e.preventDefault(); touched = true; spin = null; shift(k[0], k[1]); ear(); if (step < 3) { step = 3; s.say(''); } }
      else if (e.key === '+' || e.key === '=') { e.preventDefault(); bMore.disabled || zoomTo(zt * 1.45 > ZOOM * 0.93 ? ZOOM : zt * 1.45); }
      else if (e.key === '-') { e.preventDefault(); bLess.disabled || zoomTo(zt / 1.45 < 1.07 ? 1 : zt / 1.45); }
      else if (e.key === 'Home') { e.preventDefault(); hand.x = -sens.x; hand.y = -sens.y; touched = true; ear(); }
    });
    // Off: the picture stays as it is seen and the finger has it. On again: it
    // goes back to its place, which also undoes a drag that went wrong.
    bTurn.onclick = () => {
      if (wanted && live) { const g = goal(); wanted = live = false; sens.x = sens.y = 0; hand.x = g.x; hand.y = g.y; bTurn.setAttribute('aria-pressed', 'false'); return s.say(T('win_drag'), 5000); }
      sensor.start().then(how => {
        if (gone) return;
        if (how !== 'on') return s.say(T(how === 'denied' ? 'win_denied' : 'win_drag'), 7000);
        wanted = true; live = touched = aimed = false; zero = null; hand.x = hand.y = 0; step = 1; walked = 0; s.say(T(aims ? 'win_turn' : 'win_lineup'));
      });
    };
    // Today: as long as it is held, or until the next tap after a short one.
    const bNow = s.$('#tw-now');
    if (bNow) {
      let on = false, before = false, t0 = 0, finger = false;
      const set = v => { on = v; view.classList.toggle('today', v); bNow.setAttribute('aria-pressed', String(v)); };
      const down = () => { before = on; t0 = performance.now(); set(true); }, up = () => { if (!t0) return; const long = performance.now() - t0 > 380; t0 = 0; set(long ? false : !before); };
      bNow.addEventListener('pointerdown', e => { if (e.button > 0) return; finger = true; try { bNow.setPointerCapture(e.pointerId); } catch (x) { /* gone already */ } down(); });
      bNow.addEventListener('pointerup', up); bNow.addEventListener('pointercancel', up); bNow.addEventListener('blur', up);
      bNow.addEventListener('contextmenu', e => e.preventDefault());
      bNow.addEventListener('keydown', e => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); if (!e.repeat) down(); });
      bNow.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); up(); } });
      bNow.addEventListener('click', () => { if (!finger) set(!on); finger = false; });      // a screen reader only clicks
    }

    // ── Now the picture ─────────────────────────────────────────────────────
    const load = () => {
      const slow = setTimeout(() => { if (!gone) s.say(T('pic_loading')); }, 400), ims = panes.map(p => p.firstChild);
      const src = url(a.path);
      ims.forEach(im => { im.removeAttribute('src'); im.src = src; });
      panes.forEach(p => { const n = p.querySelector('.now'); if (n) n.src = url(m.now); });
      // decode() also gives up on pictures that are only very large.
      ims[0].decode().catch(e => { if (!ims[0].naturalWidth) throw e; }).then(() => {
        clearTimeout(slow); if (gone) return;
        s.say(''); fit(); draw(); ready = true; view.classList.add('tw-seen');
        panes.forEach(p => p.querySelectorAll('.tw-light').forEach((el, i) => flash(el, m.lights[i])));
        raf = requestAnimationFrame(frame);
        // The first word waits for the sensor, and a little for its compass.
        asked.then(how => setTimeout(() => { if (step === 0) { if (how === 'denied' && 'requestPermission' in (window.DeviceOrientationEvent || {})) { wanted = false; bTurn.hidden = false; bTurn.setAttribute('aria-pressed', 'false'); } first(how); } }, 700));
      }, () => { clearTimeout(slow); if (gone) return; s.say(''); s.fail(T('pic_failed'), load); });
    };
    addEventListener('resize', fit);
    load();
    // For the studio and the tests: what is seen now.
    return { close: ATStage.close, seen: () => ({ x: cur.x, y: cur.y, z, live, aimed, off: s.root.classList.contains('tw-off'), ppd, vw, vh, W, H }) };
  }

  return { open, light, flash };
})();
