/* The cipher disk: two rings of letters, the inner one turns. The finger turns
 * it around the middle, it clicks from letter to letter, and it stays where the
 * team left it. It never says which position is right.
 *
 *   ATDial.open(find, { from, onClose })
 *   ATDial.disk(find)                      the disk alone, for the studio's form
 *
 * find.path is the outer ring, find.meta its settings: letters, inner (the part
 * that turns), message (at/README.md). A ring without a picture is drawn. */
'use strict';
const ATDial = (() => {
  const css = `
.dl{background:var(--bg,oklch(0.17 0.02 265))}
.dl .stg-view{background:radial-gradient(circle at 50% 44%,oklch(1 0 0 / .11),transparent 62%);cursor:grab}
.dl .stg-view:focus-visible::after{display:none}
.dl .stg-top{background:none;padding-bottom:4px}
.dl .stg-low{background:none;padding-top:6px}
.dl .stg-say:empty{display:none}
.dl-disk{position:absolute;left:50%;top:50%;border-radius:50%;transform:translate(-50%,-50%);opacity:0;transition:opacity .4s}
.dl-in .dl-disk{opacity:1}
.dl-disk::before{content:'';position:absolute;inset:2%;border-radius:50%;box-shadow:0 18px 44px var(--drop,oklch(0.05 0.02 265 / .6)),0 3px 8px var(--drop,oklch(0.05 0.02 265 / .5))}
.dl-disk::after{content:'';position:absolute;inset:-5px;border-radius:50%;border:3px solid var(--gold,oklch(0.8 0.12 85));opacity:0;pointer-events:none}
.stg-view:focus-visible .dl-disk::after{opacity:1}
.dl-disk > div{position:absolute;inset:0;border-radius:50%}
.dl-disk img,.dl-disk svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;-webkit-user-drag:none}
.stg .dl-disk svg{width:100%;height:100%;stroke:none;fill:currentColor}
.dl-turn{will-change:transform}
.dl-brass{position:absolute;inset:0;border-radius:50%;background:repeating-radial-gradient(circle,oklch(1 0 0 / .05) 0 1px,transparent 1px 3px),
  conic-gradient(from 25deg,oklch(1 0 0 / .34),oklch(0 0 0 / .2) 11%,oklch(1 0 0 / .1) 21%,oklch(0 0 0 / .16) 33%,oklch(1 0 0 / .3) 47%,oklch(0 0 0 / .22) 60%,oklch(1 0 0 / .12) 73%,oklch(0 0 0 / .14) 86%,oklch(1 0 0 / .34)),var(--gold,oklch(0.8 0.12 85))}
.dl-plate{position:absolute;border-radius:50%;background:radial-gradient(circle at 36% 28%,oklch(1 0 0 / .13),transparent 58%),var(--bg2,oklch(0.2 0.02 265))}
.dl-disk text{font-family:var(--letters,var(--display,system-ui,sans-serif));font-weight:800;text-anchor:middle}
.dl-msg{max-width:42ch;margin:0 auto 12px;text-align:center;text-wrap:balance;font:500 15.5px/1.42 var(--body,system-ui,sans-serif);color:var(--ink2,inherit)}
.dl-now{font:700 17px/1.2 var(--body,system-ui,sans-serif);text-align:center;white-space:nowrap}
.dl-now b{display:inline-block;min-width:1.15em;font:800 25px/1 var(--letters,var(--display,inherit));color:var(--gold,oklch(0.8 0.12 85));vertical-align:-2px}
.dl.side .stg-top,.dl.side .stg-low{right:auto;width:var(--col)}
.dl.side .dl-disk{left:auto;right:max(12px,env(safe-area-inset-right));transform:translateY(-50%)}
.dl.side .stg-view{background:radial-gradient(circle at 74% 50%,oklch(1 0 0 / .11),transparent 55%)}
`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
  const { icon, calm } = ATStage, ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const esc = c => c.replace(/[&<>"]/g, x => '&#' + x.charCodeAt(0) + ';');
  const left = new Map();                                // where each disk was left, as long as the page lives

  // ── A disk of our own ─────────────────────────────────────────────────────
  // Letters around the middle (100, 100), the first one at 12 o'clock.
  const round = (n, f) => Array.from({ length: n }, (_, i) => f(i * 360 / n, i)).join('');
  const ringOf = (letters, r, tall, [a, b]) => {
    const n = letters.length, size = Math.min(tall, 0.8 * 2 * Math.PI * r / n);
    return '<g fill="none" stroke="currentColor" stroke-width=".6"><circle cx="100" cy="100" r="' + a + '"/><circle cx="100" cy="100" r="' + b + '"/>'
      + round(n, d => '<path transform="rotate(' + (d + 180 / n) + ' 100 100)" d="M100 ' + (100 - a) + 'V' + (100 - b) + '"/>') + '</g>'
      + round(n, (d, i) => '<text transform="rotate(' + d + ' 100 100)" x="100" y="' + (100 - r + size * 0.355) + '" font-size="' + size + '">' + esc(letters[i]) + '</text>');
  };
  const layer = (inner, color) => '<svg viewBox="0 0 200 200" aria-hidden="true" style="color:' + color + '">' + inner + '</svg>';
  const DARK = 'var(--gold-ink,oklch(0.17 0.02 265))', GOLD = 'var(--gold,oklch(0.8 0.12 85))';
  const outer = L => '<div class="dl-brass"></div>' + layer(round(72, d => '<circle transform="rotate(' + d + ' 100 100)" cx="100" cy="3.1" r="1.15" opacity=".5"/>') + ringOf(L, 80.5, 17, [93.5, 67.5]), DARK)
    + '<div class="dl-plate" style="inset:18%"></div>';
  // A star with eight points, light on one side and dark on the other.
  const star = (far, near, turn) => round(4, d => { const p = (r, a) => [100 + r * Math.sin(a), 100 - r * Math.cos(a)].map(v => v.toFixed(2)).join(' '), q = Math.PI / 4;
    return '<g transform="rotate(' + (d + turn) + ' 100 100)"><path d="M100 100L' + p(far, 0) + 'L' + p(near, q) + 'z" opacity=".62"/><path d="M100 100L' + p(far, 0) + 'L' + p(near, -q) + 'z"/></g>'; });
  const inner = L => '<div class="dl-brass" style="inset:19.4%"></div><div class="dl-plate" style="inset:20.4%"></div>'
    + layer(ringOf(L, 50, 13.5, [57.5, 41.5]) + '<path d="M100 60.5l3.4 6h-6.8z"/>' + star(21, 7.5, 45) + star(30, 8.5, 0)
      + '<circle cx="100" cy="100" r="6.4" style="fill:var(--bg2,oklch(0.2 0.02 265))"/><circle cx="100" cy="100" r="4.9"/><path d="M96.9 101.8l6.2-3.6" style="stroke:' + DARK + ';stroke-width:1.3"/>', GOLD);

  // Both rings, one on the other. pics: what still has to be fetched.
  function rings(a, L) {
    const disk = document.createElement('div'), pics = []; disk.className = 'dl-disk'; disk.innerHTML = '<div class="dl-still"></div><div class="dl-turn"></div>';
    const ring = (box, path, draw) => { if (path) { const i = Object.assign(new Image(), { alt: '', draggable: false }); box.appendChild(i); pics.push([i, path]); } else box.innerHTML = draw(L); };
    ring(disk.children[0], a.path, outer); ring(disk.children[1], (a.meta || {}).inner, inner);
    return { disk, wheel: disk.children[1], pics };
  }
  function disk(a, url = p => '/uploads/' + p) { const r = rings(a, Array.from((a.meta || {}).letters || ABC)); r.pics.forEach(([i, p]) => { i.src = url(p); }); return r.disk; }

  function open(a, { from, onClose, url = p => '/uploads/' + p } = {}) {
    const m = a.meta || {}, L = Array.from(m.letters || ABC), n = L.length, step = 360 / n, mod = k => ((k % n) + n) % n;
    let gone = false, ready = false, turn = (left.get(a.id) || 0) * step, raf = 0, k = null, hold = 0;
    const s = ATStage.open({ title: a.title, label: T('dial_label'), from, onClose: () => { gone = true; free(); cancelAnimationFrame(raf); removeEventListener('resize', fit); if (onClose) onClose(); } });
    const view = s.view; s.root.classList.add('dl');

    const { disk, wheel, pics } = rings(a, L); view.appendChild(disk);
    if (m.message) { const p = Object.assign(document.createElement('p'), { className: 'dl-msg', id: 'dl-msg', textContent: m.message }); s.bar.before(p); view.setAttribute('aria-describedby', 'dl-msg'); }
    s.bar.innerHTML = '<span><button type="button" class="stg-b" id="dl-less" aria-label="' + T('dial_back') + '">' + icon('back') + '</button></span><span class="dl-now" aria-hidden="true"></span>'
      + '<span><button type="button" class="stg-b" id="dl-more" aria-label="' + T('dial_on') + '">' + icon('on') + '</button></span>';
    const ear = Object.assign(document.createElement('p'), { className: 'ear' }); ear.setAttribute('role', 'status'); s.bar.after(ear);
    const now = s.$('.dl-now'); view.setAttribute('role', 'slider'); view.setAttribute('aria-valuemin', 0); view.setAttribute('aria-valuemax', n - 1);

    // ── Where it stands ─────────────────────────────────────────────────────
    const words = (x, y) => T('dial_under', { a: x, b: y });
    function show(deg) {
      wheel.style.transform = 'rotate(' + deg + 'deg)';
      const at = mod(Math.round(turn / step)); if (at === k) return;
      if (k !== null && navigator.vibrate) navigator.vibrate(7);
      k = at; if (a.id !== undefined) left.set(a.id, k);
      view.setAttribute('aria-valuenow', k); view.setAttribute('aria-valuetext', words(L[0], L[k]));
      now.innerHTML = words('\u0001', '\u0002').replace('\u0001', '<b>' + esc(L[0]) + '</b>').replace('\u0002', '<b>' + esc(L[k]) + '</b>');
    }
    // Under the finger it holds a little at every letter, so one feels them.
    const held = () => { const r = Math.round(turn / step), f = (turn / step - r) * 2; return (r + Math.sign(f) * Math.abs(f) ** 1.7 / 2) * step; };
    function settle(to = Math.round(turn / step) * step, from = held()) {
      cancelAnimationFrame(raf); turn = to; const t0 = performance.now(), ms = calm() ? 0 : 60 + Math.min(260, Math.abs(to - from) * 14);
      const go = t => { if (gone) return; const x = ms ? Math.min(1, Math.max(0, (t - t0) / ms)) : 1; show(from + (to - from) * (1 - (1 - x) ** 4)); if (x < 1) raf = requestAnimationFrame(go); };
      go(t0);
    }
    const by = d => { if (!ready) return; const was = Math.round(turn / step); settle((was + d) * step, was * step); if (document.activeElement !== view) ear.textContent = words(L[0], L[k]); };

    // ── The finger, around the middle ───────────────────────────────────────
    let finger = null, was = 0;
    const angle = e => { const r = disk.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2; return { far: Math.hypot(x, y) > r.width * 0.07, deg: Math.atan2(x, -y) * 180 / Math.PI }; };
    view.addEventListener('pointerdown', e => {
      if (e.button > 0 || finger !== null || !ready) return;
      finger = e.pointerId; try { view.setPointerCapture(finger); } catch (x) { /* a finger that is gone already */ }
      cancelAnimationFrame(raf); was = angle(e).deg; show(held());
    });
    view.addEventListener('pointermove', e => {
      if (e.pointerId !== finger) return; const p = angle(e);
      // Right in the middle a hair's breadth would be half a turn. (Where the angle
      // jumps from 180 to -180 it is a whole turn more or less: the same place.)
      if (p.far) turn += p.deg - was; was = p.deg; show(held());
    });
    const up = e => { if (e.pointerId !== finger) return; finger = null; settle(); ear.textContent = words(L[0], L[k]); };
    view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
    view.addEventListener('wheel', e => { e.preventDefault(); const t = performance.now(); if (t - hold < 90) return; hold = t; by(e.deltaY > 0 ? 1 : -1); }, { passive: false });

    // ── Keys and buttons. A button that is held goes on turning. ────────────
    s.root.addEventListener('keydown', e => {
      const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, '+': 1, '=': 1, '-': -1 }[e.key];
      if (d) { e.preventDefault(); by(d); } else if (e.key === 'Home') { e.preventDefault(); by(-(k > n / 2 ? k - n : k)); }
    });
    let wait = 0, run = 0, ran = false;
    const free = () => { clearTimeout(wait); clearInterval(run); };
    for (const [id, d] of [['#dl-less', -1], ['#dl-more', 1]]) {
      const b = s.$(id);
      b.addEventListener('pointerdown', e => { if (e.button > 0) return; ran = false; free(); wait = setTimeout(() => { ran = true; run = setInterval(() => by(d), 150); }, 420); });
      for (const t of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(t, free);
      b.addEventListener('contextmenu', e => e.preventDefault());
      b.onclick = () => { if (ran) { ran = false; return; } by(d); };
    }

    // ── As large as the screen lets it ──────────────────────────────────────
    function fit() {
      const w = view.clientWidth, h = view.clientHeight, side = w > h * 1.25; s.root.classList.toggle('side', side);
      const size = side ? Math.min(h - 20, w * 0.6) : 0;
      if (side) { s.root.style.setProperty('--col', w - size - 34 + 'px'); disk.style.top = '50%'; disk.style.width = disk.style.height = size + 'px'; return; }
      const top = s.top.offsetHeight, low = s.bar.parentNode.offsetHeight, room = h - top - low, d = Math.max(180, Math.min(w - 20, room - 16));
      disk.style.width = disk.style.height = d + 'px'; disk.style.top = top + room / 2 + 'px';
    }
    const load = () => {
      const slow = setTimeout(() => { if (!gone) { s.say(T('pic_loading')); fit(); } }, 400);
      Promise.all(pics.map(([i, p]) => { i.removeAttribute('src'); i.src = url(p); return i.decode().catch(e => { if (!i.naturalWidth) throw e; }); })).then(() => {
        clearTimeout(slow); if (gone) return; s.say(''); fit(); ready = true; view.classList.add('dl-in');
        // A first small swing shows what turns.
        if (turn || calm()) show(turn); else { show(0); settle(0, -step * 1.6); }
      }, () => { clearTimeout(slow); if (gone) return; s.say(''); s.fail(T('pic_failed'), load); });
    };
    addEventListener('resize', fit); show(turn); fit(); load();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!gone) fit(); });
    return { close: ATStage.close };
  }
  return { open, disk };
})();
