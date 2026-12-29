/* What a team carries. A part can hand over an object; from then on it hangs on
 * a small rail in the top bar of every phone, opens large at a tap, and is
 * introduced once on a screen of its own.
 *
 * A classic script, loaded before the player's own. It uses the player's
 * helpers ($, esc, show, RUN, runId, openSheet), which exist by the time
 * anything here runs. A trail that hands over nothing never shows any of it. */
'use strict';
const ATRing = (() => {
  const css = `
.ringbtn{flex:0 0 auto;position:relative;min-width:44px;height:44px;padding:0 5px;border-radius:9px;display:flex;align-items:center;gap:6px}
.ringbtn[hidden]{display:none}
.ringbtn b{font:700 11px/1 var(--mono);color:var(--ink2);font-variant-numeric:tabular-nums}
.rail{position:relative;display:flex;align-items:flex-start;justify-content:center;gap:5px;min-width:26px;height:40px;padding:3px 4px 0}
.rail::before{content:'';position:absolute;left:0;right:0;top:1px;height:2px;border-radius:1px;background:var(--gold);opacity:.75}
.hang{position:relative;display:block;flex:0 0 auto;padding-top:4px;transform-origin:50% 0}
.hang::before{content:'';position:absolute;left:50%;top:-1px;width:5px;height:7px;margin-left:-2.5px;border:1.5px solid var(--gold);border-top:0;border-radius:0 0 4px 4px;opacity:.75}
.hang img,.hang svg{position:relative;display:block;width:auto;height:30px;max-width:30px;object-fit:contain;object-position:50% 0;filter:drop-shadow(0 1px 2px oklch(0.08 0.02 265 / .7))}
.hang.none{width:7px;height:16px}
.hang.none::before{opacity:.45}
.hang.swing{animation:atswing 1.5s var(--ease) both}
@keyframes atswing{0%{transform:rotate(15deg)}22%{transform:rotate(-11deg)}44%{transform:rotate(7deg)}66%{transform:rotate(-4deg)}84%{transform:rotate(2deg)}100%{transform:none}}
/* With a ring in the bar the progress moves under it, as one thin line. */
.topbar.ringed{padding-bottom:19px}
.topbar.ringed .prog{position:absolute;left:0;right:0;bottom:7px;gap:4px}
.topbar.ringed .prog i{flex:1;width:auto}
/* A designed page keeps 58 px free for the bar, with a ring in it as well. */
#v-play.designed .topbar.ringed{padding-top:max(8px,env(safe-area-inset-top))}
#v-play.designed .topbar.ringed .prog{left:18px;right:18px;bottom:auto;top:calc(max(8px,env(safe-area-inset-top)) + 47px)}
#ring-float{position:absolute;z-index:4;right:12px;top:max(12px,env(safe-area-inset-top));background:var(--shade,oklch(0.14 0.02 265 / .8));padding:2px 7px 0}
.v-ringed:not(.nochrome) #ring-float{display:none}

/* One object, large, on a pool of light. */
.obj-stage{position:relative;display:grid;place-items:center;min-height:180px}
.obj-stage::before{content:'';position:absolute;inset:-6% -20px;pointer-events:none;
  background:radial-gradient(closest-side,var(--gold),transparent 72%);opacity:.15}
.obj-stage img,.obj-stage svg{position:relative;display:block;max-width:min(78%,340px);max-height:min(46vh,430px);width:auto;height:auto;object-fit:contain;
  filter:drop-shadow(0 18px 26px oklch(0.06 0.02 265 / .75))}
.obj-stage svg{width:120px;height:120px}
.sheet .obj-stage{min-height:0}
.sheet .obj-stage img{width:auto;border-radius:0;margin:0;max-height:min(36vh,360px)}
.obj-text{white-space:pre-line}

#v-gain .mid{text-align:center}
#v-gain .mid p{margin-left:auto;margin-right:auto}
#v-gain h1{margin-bottom:10px}
#v-gain .obj-stage{margin:6px 0 26px;flex:0 1 auto}
#v-gain .obj-stage img{animation:atgain .9s var(--ease) both}
#v-gain .obj-stage::before{animation:atglow 1.6s var(--ease) both}
@keyframes atgain{from{opacity:0;transform:translateY(18px) scale(.93)}}
@keyframes atglow{from{opacity:0}}
.fly{position:fixed;z-index:80;pointer-events:none;margin:0;object-fit:contain;transition:transform .62s cubic-bezier(.5,0,.2,1),opacity .2s linear .5s;transform-origin:0 0}

.ring-row{display:flex;justify-content:center;flex-wrap:wrap;gap:6px 4px;position:relative;margin:18px 0 4px;padding-top:9px}
.ring-row::before{content:'';position:absolute;left:0;right:0;top:4px;height:3px;border-radius:2px;background:var(--gold);opacity:.7}
.ring-row button{position:relative;flex:0 0 auto;min-width:56px;height:98px;padding:6px 8px 10px;border-radius:0 0 10px 10px;transition:background .2s var(--ease)}
.ring-row button[aria-pressed=true]{background:var(--card2)}
.ring-row button .hang img,.ring-row button .hang svg{height:74px;max-width:74px;margin:0 auto}
.ring-row .hang::before{top:-7px;width:9px;height:12px;margin-left:-4.5px;border-width:2px}
.ring-row > .hang{width:34px;height:40px;margin-top:6px}
.end-ring{margin-top:22px}
@media (prefers-reduced-motion:reduce){.hang.swing,#v-gain .obj-stage img,#v-gain .obj-stage::before{animation:none}.fly{display:none}}
`;
  const style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  // For an object without a picture: a plain old key.
  const GLYPH = '<svg viewBox="0 0 24 24" fill="none" stroke="var(--gold)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="7" r="4"/><path d="M12 11v10M12 17h4M12 20.5h3"/></svg>';

  // ── Pictures of objects ────────────────────────────────────────────────────
  // They are cut out of wide transparent margins, or a key would be a speck in
  // the bar. Done once per picture and phone; a photograph stays as it is. Of a
  // long thing there is also the end one holds: that is what still shows when a
  // key sticks in its lock.
  const cuts = new Map();
  function cut(path) {
    if (!cuts.has(path)) cuts.set(path, new Promise(done => {
      const src = '/uploads/' + path, im = new Image();
      im.onerror = () => { cuts.delete(path); done(null); };
      im.onload = () => {
        const W = im.naturalWidth, H = im.naturalHeight, whole = { url: src, w: W, h: H };
        try {
          const k = Math.min(1, 200 / Math.max(W, H)), w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
          const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d', { willReadFrequently: true });
          x.drawImage(im, 0, 0, w, h);
          const d = x.getImageData(0, 0, w, h).data;
          let l = w, t = h, r = -1, b = -1;
          for (let i = 3, n = 0; i < d.length; i += 4, n++) if (d[i] > 10) { const px = n % w, py = (n / w) | 0; if (px < l) l = px; if (px > r) r = px; if (py < t) t = py; if (py > b) b = py; }
          if (r < 0 || (l <= 1 && t <= 1 && r >= w - 2 && b >= h - 2)) return done(whole);
          const X = Math.max(0, (l - 1) / k), Y = Math.max(0, (t - 1) / k), CW = Math.min(W, (r + 2) / k) - X, CH = Math.min(H, (b + 2) / k) - Y;
          const part = (x, y, w, h, fade) => new Promise(ready => {
            const s = Math.min(1, 1100 / Math.max(w, h)), o = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) }), g = o.getContext('2d');
            g.drawImage(im, x, y, w, h, 0, 0, o.width, o.height);
            if (fade) { const f = g.createLinearGradient(0, o.height * (1 - fade), 0, o.height); f.addColorStop(0, '#000'); f.addColorStop(1, 'transparent'); g.globalCompositeOperation = 'destination-in'; g.fillStyle = f; g.fillRect(0, 0, o.width, o.height); }
            o.toBlob(f => ready(f ? { url: URL.createObjectURL(f), w: o.width, h: o.height } : null), 'image/png');
          });
          const all = part(X, Y, CW, CH).then(c => c || whole);
          if (b - t < 1.7 * (r - l)) return done(all);
          // The head of a long thing ends where it first gets narrow again.
          const span = y => { let a = w, z = -1; for (let q = 0; q < w; q++) if (d[(y * w + q) * 4 + 3] > 10) { if (q < a) a = q; z = q; } return [a, z]; };
          let wide = 0, L = w, R = 0, neck = 0;
          for (let y = t; y <= t + (b - t) * 0.6; y++) {
            const [a, z] = span(y), n = z - a + 1;
            if (z >= 0 && n > wide * 0.45) { if (n > wide) wide = n; L = Math.min(L, a); R = Math.max(R, z); } else if (y - t > wide * 0.6) { neck = y; break; }
          }
          if (!neck) return done(all);
          const gh = neck - t + wide * 0.14;
          Promise.all([all, part((L - 1) / k, Y, (R - L + 3) / k, gh / k, 0.13)]).then(([c, grip]) => done(grip ? Object.assign(c, { grip }) : c));
        } catch (e) { done(whole); }
      };
      im.src = src;
    }));
    return cuts.get(path);
  }
  const picture = (o, grip) => o.image ? '<img alt="" data-cut="' + esc(o.image) + '"' + (grip ? ' data-grip' : '') + '>' : GLYPH;
  // Puts the cut pictures in once they are ready. Resolves when all are in.
  const fill = root => Promise.all([...root.querySelectorAll('img[data-cut]')].map(async im => {
    const all = await cut(im.dataset.cut), c = all && 'grip' in im.dataset && all.grip || all; if (!c) return;
    im.width = c.w; im.height = c.h; im.src = c.url; im.removeAttribute('data-cut');
    await im.decode().catch(() => {});
  }));
  const hang = (o, cls) => '<span class="hang' + (cls || '') + '" data-obj="' + esc(o.id) + '">' + picture(o) + '</span>';
  const HOOK = '<span class="hang none"></span>';

  const ring = () => (RUN && RUN.run && RUN.run.ring) || [];
  const total = () => (RUN && RUN.run && RUN.run.ring_total) || 0;
  const label = () => T('ring') + ': ' + T('ring_count', { n: ring().length, t: total() });

  // ── The rail in the top bar, or floating on a page without one ─────────────
  function paint(box) {
    const have = ring(), all = total(), many = all > 5, sig = have.map(o => o.id).join() + '/' + all;
    box.hidden = !all; if (!all) return;
    box.setAttribute('aria-label', label());
    if (box.dataset.sig === sig) return;
    box.dataset.sig = sig;
    box.innerHTML = '<span class="rail">' + (many ? have.slice(-3) : have).map(o => hang(o)).join('')
      + (many ? (have.length ? '' : HOOK) : HOOK.repeat(all - have.length)) + '</span>' + (many ? '<b>' + have.length + '/' + all + '</b>' : '');
    fill(box);
  }
  function bar() {
    const v = $('#v-play'), top = v.querySelector('.topbar'), on = !!total();
    let btn = $('#b-ring'), fl = $('#ring-float');
    if (on && !btn) {
      const open = e => sheet(null, e.currentTarget);
      btn = Object.assign(document.createElement('button'), { id: 'b-ring', className: 'ringbtn', type: 'button', onclick: open });
      top.insertBefore(btn, $('#b-team'));
      fl = Object.assign(document.createElement('button'), { id: 'ring-float', className: 'ringbtn', type: 'button', onclick: open });
      v.appendChild(fl);
    }
    top.classList.toggle('ringed', on); v.classList.toggle('v-ringed', on);
    if (btn) { paint(btn); paint(fl); }
  }

  // ── All of them, large ─────────────────────────────────────────────────────
  function sheet(first, from) {
    const have = ring(), all = total();
    let on = have.find(o => o.id === first) || have[have.length - 1];
    openSheet('<div id="ring-one" aria-live="polite"></div>'
      + (have.length ? '<div class="ring-row" role="group" aria-label="' + esc(label()) + '">'
          + have.map(o => '<button type="button" data-one="' + esc(o.id) + '" aria-label="' + esc(o.name) + '">' + hang(o) + '</button>').join('') + HOOK.repeat(Math.min(8, all - have.length)) + '</div>' : '')
      + '<button class="btn ghost" id="b-sheet-close" style="margin-top:12px">' + esc(T('close')) + '</button>', { label: label(), from });
    const box = $('#sheet-in');
    const one = () => {
      $('#ring-one').innerHTML = on
        ? '<div class="obj-stage">' + picture(on) + '</div><div class="lbl" style="margin-top:14px">' + esc(T('ring_count', { n: have.length, t: all })) + '</div><h2>' + esc(on.name) + '</h2>' + (on.text ? '<p class="obj-text">' + esc(on.text) + '</p>' : '')
        : '<h2>' + esc(T('ring')) + '</h2><p>' + esc(T('ring_empty')) + '</p>';
      box.querySelectorAll('[data-one]').forEach(b => b.setAttribute('aria-pressed', String(!!on && b.dataset.one === on.id)));
      fill($('#ring-one'));
    };
    box.querySelectorAll('[data-one]').forEach(b => { b.onclick = () => { on = have.find(o => o.id === b.dataset.one); one(); }; });
    one(); fill(box);
  }

  // ── What is new, once per phone ────────────────────────────────────────────
  // Each phone remembers what it has shown. One that was not there when an
  // object was handed over finds it on the rail, not as five screens in a row.
  let mem = null;
  const key = () => 'at_have_' + runId;
  const read = () => { try { const s = JSON.parse(localStorage.getItem(key()) || 'null'); if (Array.isArray(s)) return s; } catch (e) {} return mem && mem.run === runId ? mem.ids : null; };
  function write(ids) {
    mem = { run: runId, ids };
    try { for (const k of Object.keys(localStorage)) if (k.startsWith('at_have_') && k !== key()) localStorage.removeItem(k); localStorage.setItem(key(), JSON.stringify(ids)); } catch (e) {}
  }
  function fresh() {
    if (!total()) return [];
    const known = read();
    if (!known) { write(ring().map(o => o.id)); return []; }
    return ring().filter(o => !known.includes(o.id));
  }
  // Shows every new object, one after the other, and then goes on.
  let showing = null;
  function news(then) {
    const o = fresh()[0];
    if (!o) { showing = null; return then(); }
    if (showing === o.id && $('#v-gain').classList.contains('on')) return;
    showing = o.id;
    let v = $('#v-gain');
    if (!v) { v = Object.assign(document.createElement('section'), { id: 'v-gain', className: 'view' }); $('#app').appendChild(v); }
    v.innerHTML = '<div class="mid"><div class="obj-stage">' + picture(o) + '</div><div class="lbl">' + esc(T('gain')) + '</div><h1 tabindex="-1">' + esc(o.name) + '</h1>'
      + (o.text ? '<p class="story obj-text">' + esc(o.text) + '</p>' : '') + '</div><div class="foot"><button class="btn" id="b-take">' + esc(T('gain_take')) + '</button></div>';
    show('v-gain'); fill(v);
    v.querySelector('h1').focus({ preventScroll: true });
    $('#b-take').onclick = () => {
      const im = v.querySelector('.obj-stage img'), from = im && im.src && !calm() ? im.getBoundingClientRect() : null, src = im && im.src;
      write([...(read() || []), o.id]); showing = null; ATSound.effect('gain');
      news(() => { then(); if (from && !$('#v-gain').classList.contains('on')) fly(src, from, o.id); });
    };
  }
  // From the middle of the screen up to its hook.
  function fly(src, from, id) {
    const hook = document.querySelector('.view.on .ringbtn:not([hidden]) [data-obj="' + CSS.escape(id) + '"]');
    if (!hook) return;
    const to = hook.getBoundingClientRect(); if (!to.width && !to.height) return;
    const im = Object.assign(new Image(), { src, className: 'fly', alt: '' });
    im.style.cssText = 'left:' + from.left + 'px;top:' + from.top + 'px;width:' + from.width + 'px;height:' + from.height + 'px';
    document.body.appendChild(im); hook.style.visibility = 'hidden';
    const land = () => { if (!im.isConnected) return; im.remove(); hook.style.visibility = ''; hook.classList.add('swing'); setTimeout(() => hook.classList.remove('swing'), 1600); };
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const k = Math.max(0.03, 30 / from.height);
      im.style.transform = 'translate(' + (to.left + to.width / 2 - from.left - from.width * k / 2) + 'px,' + (to.top + 4 - from.top) + 'px) scale(' + k + ')'; im.style.opacity = '.2';
    }));
    setTimeout(land, 700);
  }

  // The whole collection once more, on the last screen.
  function end(box) {
    if (!total()) return;
    const d = document.createElement('div'); d.className = 'end-ring';
    d.innerHTML = '<div class="lbl">' + esc(T('ring')) + '</div><div class="ring-row" role="group" aria-label="' + esc(label()) + '">'
      + ring().map(o => '<button type="button" data-one="' + esc(o.id) + '" aria-label="' + esc(o.name) + '">' + hang(o) + '</button>').join('') + HOOK.repeat(Math.min(8, total() - ring().length)) + '</div>';
    box.appendChild(d);
    d.querySelectorAll('[data-one]').forEach(b => { b.onclick = () => sheet(b.dataset.one, b); });
    fill(d);
  }
  return { bar, sheet, news, fresh, end, cut, fill, picture, calm };
})();
