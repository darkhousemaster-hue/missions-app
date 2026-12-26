/* Then and now: an old picture over what the camera sees. The finger moves it,
 * two fingers scale it, and a slider goes from today to the year of the picture.
 * At the old end the same fingers look closer, down to a sign on a house, and
 * sliding back finds the old picture where it was laid.
 *
 *   ATOverlay.open(find, { from, onClose, camera })
 *
 * find.path is the old picture, find.meta its settings: now (the same view
 * today, for phones without a camera), opacity, year, stand (at/README.md). */
'use strict';
const ATOverlay = (() => {
  const css = `
.ov-scene,.ov-back{position:absolute;inset:0}
.ov-scene{will-change:transform;opacity:0;transition:opacity .45s}
.ov-in .ov-scene{opacity:1}
.ov-back video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.ov-back video,.ov-back img{transition:opacity .4s}
.ov-back [data-off]{opacity:0}
.ov-scene img{position:absolute;left:50%;top:50%;max-width:none;pointer-events:none;-webkit-user-drag:none;will-change:transform,opacity}
.ov-stand{display:flex;align-items:flex-start;gap:7px;margin:8px 0 0;max-width:46ch;font:500 14px/1.4 var(--body,system-ui,sans-serif)}
.stg .ov-stand svg{flex:0 0 auto;width:17px;height:17px;margin-top:1px;color:var(--gold,oklch(0.8 0.12 85))}
.ov-mix{margin:0 0 12px;padding:10px 16px 0;border-radius:16px;background:var(--bar);box-shadow:inset 0 0 0 1px var(--edge);--rest:var(--stg-track,oklch(0.98 0.01 85 / .42));--knob:var(--stg-knob,oklch(0.98 0.01 85));pointer-events:auto}
.ov-ends{display:flex;justify-content:space-between;gap:16px;font:700 14px/1.2 var(--body,system-ui,sans-serif)}
.ov-mix input{-webkit-appearance:none;appearance:none;display:block;width:100%;height:44px;margin:0;background:none;cursor:pointer;touch-action:none;outline:none}
.ov-mix input::-webkit-slider-runnable-track{height:8px;border-radius:4px;background:linear-gradient(90deg,var(--gold,oklch(0.8 0.12 85)) var(--v),var(--rest) var(--v))}
.ov-mix input::-moz-range-track{height:8px;border-radius:4px;background:linear-gradient(90deg,var(--gold,oklch(0.8 0.12 85)) var(--v),var(--rest) var(--v))}
.ov-mix input::-webkit-slider-thumb{-webkit-appearance:none;width:30px;height:30px;margin-top:-11px;border-radius:50%;background:var(--knob);border:4px solid var(--gold,oklch(0.8 0.12 85));box-shadow:0 2px 12px oklch(0.05 0 0 / .55)}
.ov-mix input::-moz-range-thumb{width:22px;height:22px;border-radius:50%;background:var(--knob);border:4px solid var(--gold,oklch(0.8 0.12 85));box-shadow:0 2px 12px oklch(0.05 0 0 / .55)}
.ov-mix input:focus-visible::-webkit-slider-thumb{outline:2px solid var(--knob);outline-offset:3px}
.ov-mix input:focus-visible::-moz-range-thumb{outline:2px solid var(--knob);outline-offset:3px}
.ov-mix[hidden]{display:none}
/* Held sideways everything stands in one row, and the picture keeps the rest. */
@media (max-height:460px) and (min-width:560px){
  .ov .stg-low{display:grid;grid-template-columns:minmax(0,1fr) auto auto auto;align-items:center;column-gap:10px}
  .ov .stg-say{grid-column:1/-1}
  .ov .stg-bar{display:contents}
  .ov-mix{display:flex;align-items:center;gap:14px;margin:0;padding:0 18px;border-radius:24px}
  .ov-mix[hidden] + .stg-bar > :first-child{grid-column:2}
  .ov-ends{display:contents}.ov-ends span{white-space:nowrap}.ov-ends span:last-child{order:2}
  .ov-mix input{flex:1;min-width:0;height:48px}
}
@media (max-height:460px){.ov-stand{font-size:13px;margin-top:3px}}
`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
  const { icon, calm } = ATStage, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const PLACE = [0.3, 4], LOOK = 5;                      // how small and large it can be laid, and how close one can look

  // The camera at the back. Straight from a tap; tells why it does not work.
  function camera() {
    const md = navigator.mediaDevices;
    if (!md || !md.getUserMedia) return Promise.resolve({ why: 'none' });
    let ask; try { ask = md.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } }); } catch (e) { return Promise.resolve({ why: 'none' }); }
    return ask.then(stream => ({ stream }), e => ({ why: e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'denied' : 'none' }));
  }

  function open(a, { from, onClose, url = p => '/uploads/' + p, camera: wants = true } = {}) {
    const m = a.meta || {}, year = String(m.year || '').trim() || T('over_then');
    const asked = wants ? camera() : Promise.resolve({});
    let gone = false, stream = null, ready = false;
    const s = ATStage.open({ title: a.title, label: T('over_label'), from, onClose: () => { gone = true; quiet(); removeEventListener('resize', fit); document.removeEventListener('visibilitychange', woke); if (onClose) onClose(); } });
    const view = s.view; s.root.classList.add('ov');

    // ── The scene: today behind, the past in front ──────────────────────────
    const scene = document.createElement('div'); scene.className = 'ov-scene';
    scene.innerHTML = '<div class="ov-back"><video playsinline muted autoplay data-off></video></div>';
    const back = scene.firstChild, video = back.firstChild; video.muted = true;
    const today = m.now ? Object.assign(new Image(), { alt: '', draggable: false }) : null; if (today) { today.dataset.off = ''; back.appendChild(today); }
    const old = Object.assign(new Image(), { alt: '', draggable: false }); scene.appendChild(old); view.appendChild(scene);
    if (m.stand) {
      const p = document.createElement('p'); p.className = 'ov-stand'; p.innerHTML = icon('place');
      p.appendChild(Object.assign(document.createElement('span'), { textContent: m.stand })); s.top.appendChild(p);
    }
    const mix = document.createElement('div'); mix.className = 'ov-mix'; mix.hidden = true;
    mix.innerHTML = '<div class="ov-ends" aria-hidden="true"><span>' + T('win_today') + '</span><span></span></div><input type="range" min="0" max="100" step="1">';
    mix.querySelector('span:last-child').textContent = year; const slide = mix.querySelector('input');
    slide.setAttribute('aria-label', T('over_mix', { year })); slide.value = m.opacity === undefined ? 55 : m.opacity; s.bar.before(mix);
    s.bar.innerHTML = '<span><button type="button" class="stg-b" id="ov-cam" aria-label="' + T('over_camera') + '" aria-pressed="false">' + icon('camera') + '</button></span>'
      + '<span><button type="button" class="stg-b word" id="ov-fit" hidden>' + T('over_align') + '</button></span>'
      + '<span class="stg-pair" role="group"><button type="button" class="stg-b" id="ov-less">' + icon('less') + '</button><button type="button" class="stg-b" id="ov-more">' + icon('more') + '</button></span>';
    const bCam = s.$('#ov-cam'), bFit = s.$('#ov-fit'), bLess = s.$('#ov-less'), bMore = s.$('#ov-more');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) bCam.hidden = true;

    // ── Two ways to move ────────────────────────────────────────────────────
    // place: how the past lies over today. look: how close we are to both.
    const place = { x: 0, y: 0, s: 1 }, look = { x: 0, y: 0, s: 1 };
    let mode = '', vw = 0, vh = 0, w = 0, h = 0, fits = false, raf = 0, told = false, moved = 0;
    const alone = () => mode === 'alone', near = () => alone() || Number(slide.value) >= 100;
    function fit() {
      vw = view.clientWidth; vh = view.clientHeight; if (!old.naturalWidth) return;
      // Over the camera all of it is seen. Over a picture of today both fill the
      // screen, if that does not cut away too much.
      const all = Math.min(vw / old.naturalWidth, vh / old.naturalHeight), full = Math.max(vw / old.naturalWidth, vh / old.naturalHeight), k = mode === 'today' && full / all < 1.7 ? full : all;
      w = old.naturalWidth * k; h = old.naturalHeight * k; old.style.width = w + 'px'; old.style.height = h + 'px';
      if (today && today.naturalWidth) { const q = Math.max(w / today.naturalWidth, h / today.naturalHeight); today.style.width = today.naturalWidth * q + 'px'; today.style.height = today.naturalHeight * q + 'px'; }
      bound(); draw();
    }
    function bound(free) {
      place.s = clamp(place.s, PLACE[0], PLACE[1]); look.s = clamp(look.s, 1, LOOK);
      // A good part of it always stays in sight, so it can not get lost.
      const mx = vw / 2 + w * place.s / 2 - Math.min(90, w * place.s * 0.6), my = vh / 2 + h * place.s / 2 - Math.min(90, h * place.s * 0.6);
      place.x = clamp(place.x, -mx, mx); place.y = clamp(place.y, -my, my);
      // Looking closer, the middle of the screen stays on the old picture.
      const X = v => clamp(v, place.x - w * place.s / 2, place.x + w * place.s / 2), Y = v => clamp(v, place.y - h * place.s / 2, place.y + h * place.s / 2);
      if (look.s > 1) { look.x = -X(-look.x / look.s) * look.s; look.y = -Y(-look.y / look.s) * look.s; }
      // As a whole it stands still, except between two fingers that begin to part.
      else if (!free) look.x = look.y = 0;
    }
    function draw() {
      scene.style.transform = 'translate3d(' + look.x + 'px,' + look.y + 'px,0) scale(' + look.s + ')';
      old.style.transform = 'translate(-50%,-50%) translate3d(' + place.x + 'px,' + place.y + 'px,0) scale(' + place.s + ')';
      if (today) today.style.transform = 'translate(-50%,-50%)';
      const v = alone() ? 100 : Number(slide.value); old.style.opacity = v / 100; back.style.opacity = v > 70 ? 1 - (v - 70) / 30 * 0.85 : 1;
      const [lo, hi] = near() ? [look.s <= 1.001, look.s >= LOOK - 0.001] : [place.s <= PLACE[0] + 0.001, place.s >= PLACE[1] - 0.001];
      bLess.disabled = lo; bMore.disabled = hi;
    }
    const glide = (to, done) => {
      cancelAnimationFrame(raf); const o = { place: { ...place }, look: { ...look } }, t0 = performance.now(), ms = calm() ? 0 : 420;
      const go = t => { if (gone) return; const k = ms ? clamp((t - t0) / ms, 0, 1) : 1, e = 1 - (1 - k) ** 4;
        for (const [n, box] of [['place', place], ['look', look]]) if (to[n]) for (const c of ['x', 'y', 's']) box[c] = o[n][c] + (to[n][c] - o[n][c]) * e;
        draw(); if (k < 1) raf = requestAnimationFrame(go); else if (done) done(); };
      go(t0);
    };
    const HOME = { x: 0, y: 0, s: 1 };
    // Over a picture of today there is a right place, and close enough is right.
    const lined = v => { fits = v; bFit.hidden = mode !== 'today' || v; };
    const snap = () => { if (mode !== 'today' || fits || near()) return; if (Math.hypot(place.x, place.y) < Math.max(14, vw * 0.045) && Math.abs(place.s - 1) < 0.07) align(); };
    const align = () => glide({ place: HOME }, () => { const had = document.activeElement === bFit; lined(true); if (had) slide.focus({ preventScroll: true }); s.say(T('over_fits', { year }), 7000); });

    // ── The slider ──────────────────────────────────────────────────────────
    let last = near();
    function mixed() {
      const v = Number(slide.value); slide.style.setProperty('--v', v + '%'); slide.setAttribute('aria-valuetext', v + ' % ' + year);
      const n = near();
      for (const [b, k] of [[bLess, n ? 'win_further' : 'over_smaller'], [bMore, n ? 'win_closer' : 'over_bigger']]) b.setAttribute('aria-label', T(k));
      // Back from the old end: both come back as they were laid.
      if (last && !n && (look.s > 1 || look.x || look.y)) glide({ look: HOME });
      if (n && !last && !told) { told = true; s.say(T('over_near'), 6000); }
      last = n; draw();
    }
    slide.oninput = mixed;

    // ── Fingers, keys, buttons ──────────────────────────────────────────────
    const shift = (dx, dy, two) => { if (near()) { look.x += dx; look.y += dy; } else { place.x += dx / look.s; place.y += dy / look.s; lined(false); } bound(two); draw(); };
    function size(f, px = vw / 2, py = vh / 2) {
      const o = near() ? look : place, [lo, hi] = near() ? [1, LOOK] : PLACE, to = clamp(o.s * f, lo, hi), k = to / o.s, cx = px - vw / 2, cy = py - vh / 2;
      o.x = cx + (o.x - cx) * k; o.y = cy + (o.y - cy) * k; o.s = to; if (o === place) lined(false); bound(); draw();
    }
    ATStage.hand(view, {
      start() { cancelAnimationFrame(raf); moved = 0; },
      move(dx, dy, n) { if (!ready) return; moved += Math.abs(dx) + Math.abs(dy); shift(dx, dy, n > 1); if (moved > 60) s.say(''); },
      scale(f, x, y) { if (ready) { size(f, x, y); s.say(''); } },
      end() { if (ready) { bound(); draw(); snap(); } },
    });
    const step = up => { const n = near(), f = n ? 1.6 : 1.05, o = n ? look : place, hi = n ? LOOK : PLACE[1], lo = n ? 1 : PLACE[0];
      let to = up ? o.s * f : o.s / f; if (n) to = up && to > hi * 0.9 ? hi : !up && to < 1.12 ? lo : to; to = clamp(to, lo, hi); const k = to / o.s;
      if (!n) lined(false); if (up && to >= hi) bLess.focus({ preventScroll: true }); if (!up && to <= lo) bMore.focus({ preventScroll: true });
      const aim = { x: o.x * k, y: o.y * k, s: to }; if (n) { const was = { ...look }; Object.assign(look, aim); bound(); Object.assign(aim, look); Object.assign(look, was); } glide(n ? { look: aim } : { place: aim }, snap); };
    bMore.onclick = () => ready && step(true); bLess.onclick = () => ready && step(false); bFit.onclick = align;
    s.root.addEventListener('keydown', e => {
      if (!ready || e.target === slide) return;
      const px = e.shiftKey ? 2 : 14, k = { ArrowLeft: [-px, 0], ArrowRight: [px, 0], ArrowUp: [0, -px], ArrowDown: [0, px] }[e.key];
      // Close up the arrows look around, otherwise they push the old picture.
      if (k) { e.preventDefault(); near() ? shift(-k[0] * 3, -k[1] * 3) : shift(k[0], k[1]); s.say(''); snap(); }
      else if (e.key === '+' || e.key === '=') { e.preventDefault(); bMore.disabled || step(true); }
      else if (e.key === '-') { e.preventDefault(); bLess.disabled || step(false); }
      else if (e.key === 'Home') { e.preventDefault(); near() ? glide({ look: HOME }) : mode === 'today' ? align() : glide({ place: HOME }); }
    });

    // ── Today: the camera, or a picture, or nothing ─────────────────────────
    const quiet = () => { if (stream) stream.getTracks().forEach(t => { t.onended = null; t.stop(); }); stream = null; video.srcObject = null; };
    // An iPhone stops the picture when the page was away.
    const woke = () => { if (!document.hidden && stream) video.play().catch(() => {}); };
    document.addEventListener('visibilitychange', woke);
    function show(next, why) {
      mode = next; video.toggleAttribute('data-off', mode !== 'camera'); if (today) today.toggleAttribute('data-off', mode !== 'today');
      bCam.setAttribute('aria-pressed', String(mode === 'camera')); mix.hidden = alone(); last = near();
      cancelAnimationFrame(raf); Object.assign(look, HOME); Object.assign(place, HOME); fit();
      // Laid a little beside its place, because laying it there is the point.
      if (mode === 'today') { Object.assign(place, { x: -vw * 0.13, y: vh * 0.07, s: 1 }); lined(false); } else lined(true);
      mixed(); told = alone();
      const how = T(mode === 'camera' ? 'over_lay' : mode === 'today' ? 'over_lay_now' : 'over_near');
      s.say(why ? T(why === 'denied' ? 'over_denied' : 'over_nocam') + ' ' + how : how, why || mode !== 'camera' ? 9000 : 0);
    }
    const without = why => { quiet(); show(today ? 'today' : 'alone', why); };
    async function start(asking) {
      const r = await asking; if (gone) { if (r.stream) r.stream.getTracks().forEach(t => t.stop()); return; }
      if (!r.stream) return without(r.why);
      stream = r.stream; video.srcObject = stream; stream.getTracks().forEach(t => { t.onended = () => { if (!gone) without('none'); }; });
      video.play().catch(() => {}); show('camera');
    }
    bCam.onclick = () => { if (!ready) return; if (mode === 'camera') return without(); start(camera()); };

    const load = () => {
      const slow = setTimeout(() => { if (!gone) s.say(T('pic_loading')); }, 400); old.removeAttribute('src'); old.src = url(a.path);
      if (today) { today.src = url(m.now); today.onload = fit; }
      old.decode().catch(e => { if (!old.naturalWidth) throw e; }).then(() => {
        clearTimeout(slow); if (gone) return; s.say('');
        // The camera's question may stay open for a while: the picture is there already.
        ready = true; mode = 'camera'; mix.hidden = false; fit(); mixed(); lined(true); view.classList.add('ov-in'); start(asked);
      }, () => { clearTimeout(slow); if (gone) return; s.say(''); s.fail(T('pic_failed'), load); });
    };
    addEventListener('resize', fit);
    load();
    return { close: ATStage.close };
  }
  return { open };
})();
