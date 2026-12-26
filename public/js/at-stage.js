/* What a find needs that takes the whole phone: the time window, then and now,
 * the cipher disk. The screen itself (a dialog with a title and a way out), the
 * finger on it, and the motion sensor with its compass. It knows nothing of the
 * game, so the studio can show the same thing while a part is being built. */
'use strict';
const ATStage = (() => {
  const css = `
.stg{--bar:var(--stg-bar,oklch(0.17 0.02 265 / .86));--edge:var(--stg-edge,oklch(1 0 0 / .13));position:fixed;inset:0;z-index:45;overflow:hidden;background:var(--stg-bg,oklch(0.10 0.02 265));
  color:var(--ink,oklch(0.96 0.01 85));font:400 15px/1.5 var(--body,system-ui,sans-serif);
  -webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.stg-view{position:absolute;inset:0;overflow:hidden;touch-action:none;outline:none;cursor:grab}
.stg-view:active{cursor:grabbing}
.stg-view:focus-visible::after{content:'';position:absolute;inset:3px;z-index:9;border:2px solid var(--gold,oklch(0.8 0.12 85));border-radius:6px;pointer-events:none}
.stg-top,.stg-low{position:absolute;left:0;right:0;pointer-events:none}
.stg-top{top:0;padding:max(14px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) 38px max(18px,env(safe-area-inset-left));
  background:linear-gradient(var(--stg-a,oklch(0.10 0.02 265 / .92)),var(--stg-b,oklch(0.10 0.02 265 / .82)) calc(100% - 40px),transparent)}
.stg-low{bottom:0;padding:44px max(16px,env(safe-area-inset-right)) max(18px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));
  background:linear-gradient(transparent,var(--stg-c,oklch(0.10 0.02 265 / .72)))}
.stg-head{display:flex;align-items:flex-start;gap:12px}
.stg-head h2{flex:1;min-width:0;margin:9px 0 0;font:800 21px/1.12 var(--display,inherit);letter-spacing:var(--track,.02em);text-transform:var(--caps,uppercase);text-wrap:balance}
.stg button{pointer-events:auto;border:0;cursor:pointer;color:inherit;-webkit-tap-highlight-color:transparent}
.stg button:focus-visible{outline:2px solid var(--gold,oklch(0.8 0.12 85));outline-offset:2px}
.stg svg{display:block;width:21px;height:21px;stroke:currentColor;stroke-width:1.9;fill:none;stroke-linecap:round;stroke-linejoin:round}
.stg-x,.stg-b{flex:0 0 auto;min-width:48px;height:48px;border-radius:24px;background:var(--bar);display:grid;place-items:center;box-shadow:inset 0 0 0 1px var(--edge)}
.stg-x{min-width:44px;width:44px;height:44px;border-radius:22px}
.stg-b.word{padding:0 22px;font:700 14px/1 var(--body,system-ui,sans-serif)}
.stg-b[aria-pressed=true]{background:var(--gold,oklch(0.8 0.12 85));color:var(--gold-ink,oklch(0.17 0.02 265));box-shadow:none}
.stg-b[hidden]{display:none}
.stg-pair{display:flex;border-radius:24px;background:var(--bar);box-shadow:inset 0 0 0 1px var(--edge)}
.stg-pair .stg-b{background:none;box-shadow:none}
.stg-pair .stg-b:disabled{opacity:.38;cursor:default}
.stg-bar{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:10px;min-height:48px}
.stg-bar > span{display:flex;gap:10px}
.stg-bar > :last-child{justify-self:end}
.stg-say{max-width:34ch;margin:0 auto 14px;padding:10px 16px;border-radius:14px;background:var(--bar);color:inherit;text-align:center;text-wrap:balance;
  font:500 15px/1.4 var(--body,system-ui,sans-serif);transition:opacity .35s,visibility .35s}
.stg-say:empty,.stg-say.gone{opacity:0;visibility:hidden}
.stg .ear{position:absolute;width:1px;height:1px;margin:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.stg-fail{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:16px;padding:32px;text-align:center}
.stg-fail p{margin:0;max-width:32ch;color:inherit}
@media (max-height:460px){.stg-head h2{margin-top:11px;font-size:18px}.stg-say{margin-bottom:8px}}
@media (prefers-reduced-motion:no-preference){.stg.in .stg-top,.stg.in .stg-low{animation:stgin .5s .12s var(--ease,ease-out) both}@keyframes stgin{from{opacity:0}}}
`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
  const text = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  const ICON = {
    close: '<path d="M6 6l12 12M18 6L6 18"/>', more: '<path d="M12 5.5v13M5.5 12h13"/>', less: '<path d="M5.5 12h13"/>',
    turn: '<circle cx="12" cy="12" r="9.2"/><path d="M16.2 7.8l-2.7 5.7-5.7 2.7 2.7-5.7z"/>',
    place: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    camera: '<path d="M4 8h3l1.6-2.4h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.6"/>',
    back: '<path d="M5.2 8.4A8 8 0 1 1 4 12.6"/><path d="M4.6 3.6v5.2h5.2"/>', on: '<path d="M18.8 8.4A8 8 0 1 0 20 12.6"/><path d="M19.4 3.6v5.2h-5.2"/>',
    left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>' };
  const icon = k => '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[k] + '</svg>';

  // ── The screen ─────────────────────────────────────────────────────────────
  // One at a time. The focus goes in, stays in, and goes back to where it came
  // from: an element, or how to find it again once the part was drawn anew.
  let last = null;
  function open({ title, label, from, onClose }) {
    close();
    const root = document.createElement('div'), back = document.activeElement;
    if (api.wear) api.wear(root);
    root.className = 'stg in' + (root.className ? ' ' + root.className : ''); root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'stg-h');
    root.innerHTML = '<div class="stg-view" tabindex="0" role="application"></div>'
      + '<div class="stg-top"><div class="stg-head"><h2 id="stg-h">' + text(title) + '</h2><button type="button" class="stg-x" aria-label="' + text(T('close')) + '">' + icon('close') + '</button></div></div>'
      + '<div class="stg-low"><p class="stg-say gone" role="status"></p><div class="stg-bar"></div></div>';
    const $ = s => root.querySelector(s), view = $('.stg-view'), say = $('.stg-say');
    view.setAttribute('aria-label', [title, label].filter(Boolean).join('. '));
    let sayT = 0;
    const me = {
      root, view, top: $('.stg-top'), bar: $('.stg-bar'), $,
      // One line above the buttons. It goes by itself, or with an empty text.
      say(t, ms) { clearTimeout(sayT); say.classList.toggle('gone', !t); if (t && say.textContent !== t) say.textContent = t; if (t && ms) sayT = setTimeout(() => say.classList.add('gone'), ms); },
      // The picture did not come: say so, and let them try once more.
      fail(t, again) {
        const box = Object.assign(document.createElement('div'), { className: 'stg-fail', innerHTML: '<p role="alert">' + text(t) + '</p><button type="button" class="stg-b word">' + text(T('retry')) + '</button>' });
        view.after(box); box.querySelector('button').onclick = () => { box.remove(); view.focus({ preventScroll: true }); again(); };
      },
    };
    root.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return close(); }
      if (e.key !== 'Tab') return;
      const all = [...root.querySelectorAll('button:not(:disabled),input,[tabindex="0"]')].filter(x => x.getClientRects().length), at = all.indexOf(document.activeElement), end = e.shiftKey ? 0 : all.length - 1;
      if (at === -1 || at === end) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); }
    });
    // Safari does not focus a button that is clicked, and a click beside one takes
    // the focus away everywhere. The keys belong to this screen as long as it is open.
    root.addEventListener('click', () => { if (root.isConnected && !root.contains(document.activeElement)) view.focus({ preventScroll: true }); });
    $('.stg-x').onclick = close;
    document.body.appendChild(root);
    last = () => {
      last = null; clearTimeout(sayT); root.remove();
      if (onClose) onClose();
      const to = typeof from === 'string' ? document.querySelector(from) : from, el = back && back.isConnected && back !== document.body ? back : to;
      if (el && el.isConnected) el.focus({ preventScroll: true });
    };
    view.focus({ preventScroll: true });
    return me;
  }
  function close() { if (last) last(); }

  // ── The finger ─────────────────────────────────────────────────────────────
  // One moves, two move and scale around the point between them (move is told how
  // many there are). A wheel scales too. At the end it tells how fast the finger
  // was, in px per millisecond.
  function hand(el, { start, move, scale, end }) {
    const pts = new Map(); let was = null, path = [];
    const mid = () => { const [a, b = a] = [...pts.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; };
    el.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      try { el.setPointerCapture(e.pointerId); } catch (x) { /* a finger that is gone already */ }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); was = mid(); path = [];
      if (pts.size === 1 && start) start();
    });
    el.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId); if (!p) return;
      p.x = e.clientX; p.y = e.clientY;
      const m = mid(), t = performance.now();
      move(m.x - was.x, m.y - was.y, pts.size);
      if (pts.size > 1 && was.d > 8) scale(m.d / was.d, m.x, m.y);
      path.push([t, m.x, m.y]); while (path.length && t - path[0][0] > 90) path.shift();
      was = m;
    });
    const up = e => {
      if (!pts.delete(e.pointerId)) return;
      if (pts.size) { was = mid(); path = []; return; }
      const a = path[0], b = path[path.length - 1], ms = a ? performance.now() - a[0] : 0;
      if (end) end(ms > 15 ? (b[1] - a[1]) / ms : 0, ms > 15 ? (b[2] - a[2]) / ms : 0);
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => { e.preventDefault(); scale(Math.exp(-e.deltaY / 420), e.clientX, e.clientY); }, { passive: false });
  }

  // ── The motion sensor ──────────────────────────────────────────────────────
  // Where the back of the phone looks: how far around, and how far above the
  // horizon. Worked out from all three angles, so it holds upright, tilted and
  // sideways, where a single angle would jump.
  const R = Math.PI / 180, wrap = d => ((d + 180) % 360 + 360) % 360 - 180;
  function look(alpha, beta, gamma) {
    const ca = Math.cos(alpha * R), sa = Math.sin(alpha * R), cb = Math.cos(beta * R), sb = Math.sin(beta * R), cg = Math.cos(gamma * R), sg = Math.sin(gamma * R);
    const x = -ca * sg - sa * sb * cg, y = -sa * sg + ca * sb * cg, z = -cb * cg;
    return { turn: Math.atan2(x, y) / R, pitch: Math.asin(Math.max(-1, Math.min(1, z))) / R, down: Math.abs(z),
      top: Math.atan2(-sa * cb, ca * cb) / R, topUp: Math.abs(sb) };
  }
  // The compass only says which way the phone looks at first. After that the
  // sensor alone carries the movement: iron and old walls bend a compass.
  const AIM = 1500;
  function motion() {
    const D = window.DeviceOrientationEvent;
    let on = false, now = null, seen = 0, real = null, off = null, sum = null, since = 0, first = null;
    const sample = d => {
      const t = performance.now(); if (!sum) { sum = [0, 0]; since = t; } else if (t - since > AIM) return;
      sum[0] += Math.cos(d * R); sum[1] += Math.sin(d * R); off = Math.atan2(sum[1], sum[0]) / R;
    };
    const hear = e => {
      if (e.beta == null || e.gamma == null) return;         // a computer sends one empty event
      const p = look(e.alpha || 0, e.beta, e.gamma), t = performance.now();
      const aimed = e.type === 'deviceorientationabsolute' || e.absolute === true;
      const was = aimed ? real : now;
      if (p.down > 0.985 && was) p.turn = was.turn;          // straight up or down there is no direction
      if (aimed) { real = p; if (now && t - seen < 400) sample(p.turn - now.turn); }
      else {
        now = p; seen = t;
        // An iPhone tells where its top edge points; held upright, its back.
        const c = e.webkitCompassHeading;
        if (typeof c === 'number' && !(e.webkitCompassAccuracy < 0)) {
          if (p.topUp < 0.62) sample(c - p.top); else if (p.topUp > 0.78 && p.down < 0.85) sample(c - p.turn);
        }
      }
      if (first) { first('on'); first = null; }
    };
    const stop = () => { on = false; removeEventListener('deviceorientation', hear); removeEventListener('deviceorientationabsolute', hear); now = real = off = sum = null; };
    return {
      // Straight from a tap, or an iPhone does not ask. Tells 'on', 'denied' or
      // 'none' (no sensor, or none that answers).
      start() {
        if (!D) return Promise.resolve('none');
        let ask; try { ask = typeof D.requestPermission === 'function' ? D.requestPermission() : Promise.resolve('granted'); } catch (e) { ask = Promise.resolve('denied'); }
        return Promise.resolve(ask).then(r => {
          if (r !== 'granted') return 'denied';
          if (!on) { on = true; addEventListener('deviceorientation', hear); addEventListener('deviceorientationabsolute', hear); }
          return now || real ? 'on' : new Promise(yes => { first = yes; setTimeout(() => yes('none'), 1200); });
        }, () => 'denied');
      },
      stop,
      // turn: from wherever the sensor began. north: the true direction, or null
      // as long as no compass has answered.
      read() {
        if (now) return { turn: now.turn, pitch: now.pitch, north: off === null ? null : wrap(now.turn + off) };
        return real && { turn: real.turn, pitch: real.pitch, north: real.turn };
      },
    };
  }

  // wear: how to put a trail's own look on the screen, where the page does not
  // have it anyway (the studio).
  const api = { open, close, hand, motion, look, wrap, icon, calm, isOpen: () => !!last, wear: null };
  return api;
})();
