/* Riddles that are not answered by typing. Each form draws itself into the
 * part's own body and foot, so it also works inside a designed page:
 *
 *   ATRiddles.match       objects from the team's collection into their places
 *   ATRiddles.questions   a talk with a figure, or a question with choices
 *                         (in at-talk.js)
 *   ATRiddles.vote        a verdict (in at-vote.js)
 *
 * body(n) and foot(n) give the markup, wire(n, solve) brings it to life,
 * stay(n) says whether the foot stays in sight. end(n, then, anew), if there is
 * one, is what every phone sees when the part is done, before the story goes
 * on; anew says that it is on the screen already, in another language.
 * Nothing in here knows a solution: the phone sends what the team did, and the
 * server says how much of it is right.
 *
 * A classic script, loaded after at-words.js and at-ring.js and before the
 * player's own, whose helpers ($, esc, RUN) it uses once something runs. */
'use strict';
const ATRiddles = (() => {
  const css = `
/* What the hands need stays in sight while the rest of the part scrolls. */
#play-foot.stay{--low:max(8px,env(safe-area-inset-bottom));position:sticky;bottom:calc(-1 * max(20px,env(safe-area-inset-bottom)));z-index:2;margin-bottom:calc(-1 * max(20px,env(safe-area-inset-bottom)));padding:20px 0 var(--low);
  background:linear-gradient(transparent,var(--bg) 20px)}
.atd-content #play-foot.stay{position:static;margin-bottom:0;padding-bottom:0;background:none}
/* The ways out, always there and never loud: the next hint, the code from the
   sign, and going on without an answer once that is allowed. */
.quietrow{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:0 20px;margin-top:4px;font:500 13px/1.3 var(--body);color:var(--ink2)}
.quietrow:empty{display:none}
.quiet{min-width:max(44px,var(--tap,44px));min-height:max(44px,var(--tap,44px));padding:8px 4px;font:600 13px/1.3 var(--body);color:var(--ink2);text-decoration:underline;text-underline-offset:4px;text-decoration-color:var(--ink3)}

/* The lock: its picture takes the room that is left, down to a size at which
   the places can still be hit. */
.lockwrap{flex:1 1 auto;display:flex;flex-direction:column;margin:2px 0 10px}
.lockbox{position:relative;flex:1 1 auto;min-height:264px}
.atd-content .lockbox{flex:none;min-height:0}
.lockpic{position:absolute;left:50%;top:50%;width:100%;transform:translate(-50%,-50%)}
.lockpic > img{display:block;width:100%;height:100%;border-radius:10px;-webkit-user-drag:none;user-select:none;-webkit-user-select:none}
.lockpic.no,.locklist.no{animation:atno .42s var(--ease)}
@keyframes atno{20%{translate:-7px 0}45%{translate:6px 0}70%{translate:-3px 0}}
.slot{position:absolute;padding:0;transform:translate(-50%,-50%);touch-action:manipulation;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none}
.slot::before{content:'';position:absolute;left:50%;top:50%;width:max(100%,44px);height:max(100%,44px);transform:translate(-50%,-50%);border-radius:50%;
  box-shadow:0 0 0 2px var(--gold),0 0 22px 2px oklch(0.10 0.02 265 / .7);opacity:0;transition:opacity .2s var(--ease)}
.slot.bare::before{opacity:.55}
.aim .slot:not(.full):not(.free)::before{opacity:.8}
.slot.near::before{opacity:1!important;box-shadow:0 0 0 3px var(--gold-hi),0 0 30px 6px var(--gold)}
.slot.free{cursor:default}
.slot.free::after{content:'';position:absolute;left:50%;top:50%;width:34px;height:34px;margin:-17px;border-radius:50%;
  background:oklch(0.16 0.03 265 / .9) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2378dd97' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 12.5l4 4 8-9'/%3E%3C/svg%3E") center/20px no-repeat}
/* What sticks in a place: of a long thing the end one holds, of anything else
   the whole of it. */
.put{position:absolute;left:50%;top:50%;width:118%;height:118%;transform:translate(-50%,-50%);pointer-events:none;display:grid;place-items:center}
.put img,.put svg{display:block;width:100%;height:100%;min-width:0;min-height:0;object-fit:contain;filter:drop-shadow(0 5px 6px oklch(0.06 0.02 265 / .75))}
.put svg{width:80%;height:80%}
.lockpic .slot.full,.locklist .slot.full .sock{touch-action:none}
.slot.lit .put{animation:atturn .75s cubic-bezier(.3,0,.1,1) both}
.slot.lit::before{opacity:1!important;transition:opacity .4s var(--ease);box-shadow:0 0 0 3px var(--gold-hi),0 0 44px 12px var(--gold)}
@keyframes atturn{to{transform:translate(-50%,-50%) rotate(90deg)}}
/* Its words, on a plate of their own, readable on any picture. */
.tagline{position:absolute;transform:translateX(-50%);width:max-content;padding:5px 9px 6px;border-radius:6px;background:var(--shade,oklch(0.13 0.02 265 / .86));
  color:var(--ink);font:600 13px/1.25 var(--body);text-align:center;text-wrap:balance;pointer-events:none}
.small .tagline{font-size:12px;line-height:1.2;padding:3px 6px 4px}
/* Where the words would lie on top of each other, the places get numbers, and
   the words stand beside the picture. */
.tagline i{display:none;font:700 12px/20px var(--mono)}
.numbered .tagline{width:22px;height:22px;padding:1px 0;border-radius:50%;transform:translate(-50%,-50%);box-shadow:0 0 0 1px var(--gold)}
.numbered .tagline i{display:block}
.numbered .tagline b{display:none}
.tagline b{font-weight:inherit}
.legend{display:none;list-style:none;flex:0 0 auto;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:5px 14px;margin:10px 0 0;font:600 14px/1.35 var(--body);color:var(--ink)}
.legend.on{display:grid}
.lockwrap.told .lockbox{min-height:236px}
.legend li{display:flex;gap:8px;align-items:baseline;min-width:0}
.legend li i{flex:0 0 auto;min-width:12px;font:700 12px/1.35 var(--mono);color:var(--gold)}
/* Without a picture the places are lines, each with its socket. */
.locklist{display:flex;flex-direction:column;margin:2px 0 10px}
.locklist .slot{position:relative;transform:none;display:flex;align-items:center;gap:14px;width:100%;min-height:76px;padding:8px 2px;text-align:left;border-top:1px solid var(--line)}
.locklist .slot:last-child{border-bottom:1px solid var(--line)}
.locklist .slot::before{display:none}
.locklist .slot .w{flex:1;min-width:0;font:600 17px/1.3 var(--body)}
.locklist .slot .w small{display:block;font:500 14px/1.35 var(--body);color:var(--gold);margin-top:2px}
.locklist .sock{position:relative;flex:0 0 auto;width:60px;height:60px;border-radius:50%;background:var(--stg-bg,oklch(0.12 0.02 265));box-shadow:inset 0 3px 9px var(--dent,oklch(0.05 0.02 265 / .9)),0 0 0 1px var(--line);transition:box-shadow .2s var(--ease)}
.locklist .put{width:100%;height:100%}
.locklist .slot.free::after{left:auto;right:15px;margin:-17px 0 0}
.locklist.aim .slot:not(.full):not(.free) .sock{box-shadow:inset 0 3px 9px var(--dent,oklch(0.05 0.02 265 / .9)),0 0 0 2px var(--gold)}
.locklist .slot.near .sock,.locklist .slot.lit .sock{box-shadow:0 0 0 3px var(--gold-hi),0 0 26px 5px var(--gold)!important}

/* The objects hang on the same rail as in the top bar, within reach. */
.trayline{min-height:41px;margin:0 auto 7px;display:grid;align-items:end;text-align:center;text-wrap:balance;font:500 14px/1.45 var(--body);color:var(--ink2)}
.trayline.bad{color:var(--warn)}
.traybox{position:relative;min-height:108px;display:flex;flex-direction:column;justify-content:center}
.tray{position:relative;display:flex;justify-content:center;gap:4px 2px;padding-top:9px}
/* More than six hang in two rows, a size smaller. */
.tray.many{flex-wrap:wrap}
.tray.many button{flex:0 0 calc((100% - (var(--row) - 1) * 2px) / var(--row));height:66px;padding-bottom:4px}
.tray.many .hang img,.tray.many .hang svg{height:48px}
.tray::before{content:'';position:absolute;left:0;right:0;top:4px;height:3px;border-radius:2px;background:var(--gold);opacity:.7}
.tray button{position:relative;flex:0 1 74px;min-width:44px;height:98px;padding:6px 2px 6px;border-radius:0 0 12px 12px;touch-action:none;
  user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;transition:background .2s var(--ease)}
.tray .hang{transition:transform .28s var(--ease)}
.tray .hang::before{top:-7px;width:9px;height:12px;margin-left:-4.5px;border-width:2px}
.tray .hang img,.tray .hang svg{height:78px;max-width:100%;margin:0 auto;pointer-events:none}
.tray button[aria-pressed=true]{background:var(--card2)}
.tray button[aria-pressed=true] .hang{transform:translateY(5px) scale(1.07)}
.tray button.out .hang img,.tray button.out .hang svg{visibility:hidden}
.tray button.out{pointer-events:none}
/* Once everything is in its place the button takes the empty rail's room. Only
   a team with more objects than places sees both at the same time. */
.traybox.ready:not(.over) .tray{position:absolute;left:0;right:0;top:0;visibility:hidden}
.traybox.over .btn{margin-top:8px}
.traybox:not(.ready):not(.over) .btn{display:none}
.traybox .btn{min-height:var(--tap,44px)}
.traybox .btn[aria-disabled=true]{background:var(--card2);color:var(--ink2)}
.drag{position:fixed;z-index:90;left:0;top:0;pointer-events:none;will-change:transform}
.drag img,.drag svg{display:block;width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 14px 14px oklch(0.06 0.02 265 / .7))}
.drag.home{transition:transform .26s var(--ease),opacity .2s linear .1s;opacity:0}
/* A phone held sideways: the riddle on the left, the hands on the right. */
@media (orientation:landscape) and (max-height:520px){
  #v-play.formed.on:not(.designed){display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:auto 1fr;column-gap:30px}
  #v-play.formed.on:not(.designed) .topbar{grid-column:1/-1}
  #v-play.formed:not(.designed) #play-body{justify-content:flex-start}
  #v-play.formed:not(.designed) #play-foot.stay{align-self:start;top:70px;bottom:auto;margin:0;padding:0;background:none}
  #v-play.formed:not(.designed) .lockwrap{flex:none;flex-direction:row;align-items:center;gap:18px;height:calc(100vh - 150px);height:calc(100dvh - 150px);margin-bottom:0}
  #v-play.formed:not(.designed) .lockbox{flex:1 1 0;min-height:0;height:100%}
  #v-play.formed:not(.designed) .legend{flex:0 1 44%;margin:0;grid-template-columns:1fr}
}
@media (prefers-reduced-motion:reduce){.lockpic.no,.locklist.no,.slot.lit .put{animation:none}.tray .hang,.drag.home{transition:none}}
`;
  const style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // The quiet row under every form.
  const ways = n => '<div class="quietrow">'
    + (n.next_hint_in_min != null && !(n.hints || []).length ? '<span>' + esc(T('hint_in', { m: n.next_hint_in_min })) + '</span>' : '')
    + (n.riddle.code ? '<button type="button" class="quiet" id="b-code">' + esc(T('code_btn')) + '</button>' : '')
    + (n.can_skip ? '<button type="button" class="quiet" id="b-skip">' + esc(T('skip')) + '</button>' : '') + '</div>' + (n.can_skip ? ATPoints.skip(n) : '');

  // ══ Objects into their places ══════════════════════════════════════════════
  // What a team has put where is this phone's own business until it is tried.
  // It outlives a redraw, which any other phone of the team can cause.
  const put = new Map();                       // part id -> { slot id: object id }
  let hand = null, home = null;                // the object just picked up, and the place it was in
  let watch = null;
  const mine = n => { if (!put.has(n.id)) put.set(n.id, {}); return put.get(n.id); };
  const ring = () => (RUN && RUN.run && RUN.run.ring) || [];
  const thing = id => ring().find(o => o.id === id);
  const onPicture = r => !!r.image && r.slots.every(s => s.x != null && s.y != null && s.w != null);
  const placeName = (r, s) => s.label || T('lock_place', { n: r.slots.indexOf(s) + 1 });

  const match = {
    body(n) {
      const r = n.riddle;
      if (!onPicture(r)) {
        return (r.image ? '<div class="lockbox" style="margin-bottom:10px"><div class="lockpic"><img alt="" src="/uploads/' + esc(r.image) + '"></div></div>' : '')
          + '<div class="locklist" id="lock">' + r.slots.map(s => '<button type="button" class="slot" data-slot="' + esc(s.id) + '"><span class="w"><b>' + esc(placeName(r, s)) + '</b><small></small></span><span class="sock"></span></button>').join('') + '</div>';
      }
      const said = r.slots.filter(s => s.label), no = s => said.indexOf(s) + 1;
      return '<div class="lockwrap"><div class="lockbox"><div class="lockpic" id="lock"><img alt="" src="/uploads/' + esc(r.image) + '">'
        + r.slots.map(s => '<button type="button" class="slot' + (s.label ? '' : ' bare') + '" data-slot="' + esc(s.id) + '" style="left:' + s.x + '%;top:' + s.y + '%;width:' + s.w + '%"></button>').join('')
        + said.map(s => '<span class="tagline" data-tag="' + esc(s.id) + '" aria-hidden="true"><i>' + no(s) + '</i><b>' + esc(s.label) + '</b></span>').join('') + '</div></div>'
        + '<ol class="legend" aria-hidden="true">' + said.map(s => '<li><i>' + no(s) + '</i>' + esc(s.label) + '</li>').join('') + '</ol></div>';
    },
    foot() {
      return '<p class="trayline" id="lock-say" role="status"></p><div class="traybox" id="traybox"><div class="tray" id="tray" role="group" aria-label="' + esc(T('lock_things')) + '"></div>'
        + '<button class="btn" id="b-solve">' + esc(T('lock_try')) + '</button></div>';
    },
    stay: () => true,

    wire(n, solve) {
      const r = n.riddle, at = mine(n), lock = $('#lock'), tray = $('#tray'), box = $('#traybox');
      const slot = id => lock.querySelector('[data-slot="' + id + '"]');
      const known = r.slots.filter(s => !s.open);
      // Whatever is gone from the ring, or filled by itself by now, is not put.
      for (const [s, o] of Object.entries(at)) if (!thing(o) || !known.some(x => x.id === s)) delete at[s];
      if (hand && !thing(hand)) hand = home = null;
      const where = o => Object.keys(at).find(s => at[s] === o);
      let busy = false, dragged = 0;

      const say = (t, bad) => { const e = $('#lock-say'); if (!e) return; e.classList.toggle('bad', !!bad); if (e.textContent !== t) e.textContent = t; };
      const left = () => known.filter(s => !at[s.id]).length;
      const idle = () => !ring().length ? T('lock_none') : r.missing ? T('lock_missing', { n: r.missing }) : left() ? T('lock_how') : '';

      function paint(first) {
        if (!lock.isConnected) return renderPlay();                                     // drawn anew while a finger was still on it
        const held = hand && thing(hand);
        lock.classList.toggle('aim', !!held);
        for (const s of r.slots) {
          const el = slot(s.id), o = at[s.id] && thing(at[s.id]), sock = el.querySelector('.sock') || el;
          el.classList.toggle('full', !!o); el.classList.toggle('free', !!s.open);
          const name = placeName(r, s), has = sock.querySelector('.put');
          el.setAttribute('aria-label', s.open ? T('lock_is_open', { place: name }) : o ? T('lock_holds', { place: name, thing: o.name }) : T('lock_is_empty', { place: name }));
          if (s.open) el.setAttribute('aria-disabled', 'true');
          const small = el.querySelector('small'); if (small) small.textContent = o ? o.name : '';
          if ((has ? has.dataset.obj : '') !== (o ? o.id : '')) {
            if (has) has.remove();
            if (o) { const p = document.createElement('span'); p.className = 'put'; p.dataset.obj = o.id; p.innerHTML = ATRing.picture(o, 'grip'); sock.appendChild(p); ATRing.fill(p); }
          }
        }
        if (first) {
          const all = ring().length; tray.classList.toggle('many', all > 6); tray.style.setProperty('--row', Math.min(6, Math.ceil(all / 2)));
          tray.innerHTML = ring().map(o => '<button type="button" data-thing="' + esc(o.id) + '" aria-label="' + esc(o.name) + '"><span class="hang">' + ATRing.picture(o) + '</span></button>').join('');
          ATRing.fill(tray);
        }
        const out = o => !!where(o);
        tray.querySelectorAll('[data-thing]').forEach(b => {
          const o = b.dataset.thing;
          b.setAttribute('aria-pressed', String(hand === o)); b.classList.toggle('out', out(o)); b.disabled = out(o);
        });
        box.classList.toggle('ready', !left()); box.classList.toggle('over', ring().length > known.length);
        $('#b-solve').setAttribute('aria-disabled', String(!!left() || ATPause.on()));
      }
      const drop = () => { hand = home = null; paint(); };
      function place(o, s) {
        if (s.open) return;
        const from = where(o) || (hand === o ? home : null), was = at[s.id];
        if (from) delete at[from];
        if (was && was !== o && from && from !== s.id) at[from] = was;                   // two places swap; what comes from the rail sends the old one back there
        at[s.id] = o; hand = home = null; paint();
        say(T('lock_put', { thing: thing(o).name, place: placeName(r, s) }) + (left() ? ' ' + T('lock_left', { n: left() }) : ''));
      }
      function take(o, from) { hand = o; home = from || null; paint(); say(T('lock_in_hand', { thing: thing(o).name })); }

      // ── Tapping, which is also the keyboard's way ──
      const tapped = () => busy || Date.now() - dragged < 350;
      tray.onclick = e => {
        const b = e.target.closest('[data-thing]'); if (!b || tapped()) return;
        if (hand === b.dataset.thing) { drop(); return say(idle()); }
        take(b.dataset.thing);
        // From the keyboard the next stop is a place, and after that the rail.
        if (!e.detail) { const s = known.find(x => !at[x.id]) || known[0]; if (s) slot(s.id).focus({ preventScroll: true }); }
      };
      const onward = e => { if (e.detail) return; const next = left() ? tray.querySelector('[data-thing]:not(:disabled)') : $('#b-solve'); if (next) next.focus({ preventScroll: true }); };
      lock.onclick = e => {
        const b = e.target.closest('[data-slot]'); if (!b || tapped()) return;
        const s = r.slots.find(x => x.id === b.dataset.slot); if (s.open) return;
        if (hand) { place(hand, s); return onward(e); }
        const o = at[s.id];
        if (!o) return say(ring().length ? T('lock_how') : idle());
        delete at[s.id]; take(o, s.id);                                                  // back in the hand, ready for another place
      };
      const root = $('#v-play');
      root.onkeydown = e => { if (e.key === 'Escape' && hand && !$('#sheet').classList.contains('on')) { drop(); say(idle()); } };

      // ── Dragging ──
      // Measured on the screen, so it also holds inside a designed page, which
      // is scaled as a whole.
      const near = (x, y) => {
        let best = null, d = 1e9;
        for (const s of known) {
          const q = (slot(s.id).querySelector('.sock') || slot(s.id)).getBoundingClientRect(), row = slot(s.id).getBoundingClientRect();
          const dx = x - q.left - q.width / 2, dy = y - q.top - q.height / 2, far = Math.hypot(dx, dy);
          const inRow = !onPicture(r) && x >= row.left && x <= row.right && y >= row.top && y <= row.bottom;
          if ((inRow || far < Math.max(q.width * 0.8, 46)) && far < d) { d = far; best = s; }
        }
        return best;
      };
      function grab(e, o, el) {
        if (e.button || busy) return;
        const x0 = e.clientX, y0 = e.clientY, id = e.pointerId, up = e.pointerType === 'mouse' ? 0 : 34;
        const pic = el.querySelector('img,svg'); if (!pic) return;
        const q = pic.getBoundingClientRect(); let g = null, over = null, frame = 0, px = x0, py = y0;
        const at0 = () => 'translate(' + (px - q.width / 2) + 'px,' + (py - up - q.height / 2) + 'px)';
        const step = () => {
          frame = 0; if (!g) return;
          g.style.transform = at0();
          const s = near(px, py - up);
          if (s !== over) { if (over) slot(over.id).classList.remove('near'); if (s) slot(s.id).classList.add('near'); over = s; }
        };
        const move = ev => {
          if (ev.pointerId !== id) return;
          px = ev.clientX; py = ev.clientY;
          if (!g) {
            if (Math.hypot(px - x0, py - y0) < 8) return;
            g = document.createElement('div'); g.className = 'drag'; g.style.width = q.width + 'px'; g.style.height = q.height + 'px';
            g.appendChild(pic.cloneNode(true)); document.body.appendChild(g);
            el.style.opacity = '.25'; lock.classList.add('aim'); say(T('lock_in_hand', { thing: thing(o).name }));
          }
          if (!frame) frame = requestAnimationFrame(step);
        };
        const stop = ev => {
          if (ev.pointerId !== id) return;
          removeEventListener('pointermove', move); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop);
          if (!g) return;
          dragged = Date.now(); cancelAnimationFrame(frame); frame = 0; step(); el.style.opacity = '';
          if (over) slot(over.id).classList.remove('near');
          const ghost = g; g = null;
          if (over && ev.type === 'pointerup') { ghost.remove(); return place(o, over); }
          const from = where(o); if (from) delete at[from];                              // let go beside every place: it hangs on the rail again
          drop(); say(T('lock_back', { thing: thing(o).name }));
          const h = tray.querySelector('[data-thing="' + o + '"]'), t = h ? h.getBoundingClientRect() : q;
          ghost.classList.add('home'); ghost.style.transform = 'translate(' + (t.left + t.width / 2 - q.width / 2) + 'px,' + (t.top + t.height / 2 - q.height / 2) + 'px)';
          setTimeout(() => ghost.remove(), 300);
        };
        addEventListener('pointermove', move); addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
      }
      tray.onpointerdown = e => { const b = e.target.closest('[data-thing]'); if (b && !b.disabled) grab(e, b.dataset.thing, b); };
      lock.onpointerdown = e => { const b = e.target.closest('.slot.full'); if (b && (onPicture(r) || e.target.closest('.sock'))) grab(e, at[b.dataset.slot], b.querySelector('.put')); };

      // ── Trying it ──
      $('#b-solve').onclick = async () => {
        if (busy) return;
        if (left()) return say(r.missing ? T('lock_missing', { n: r.missing }) : T('lock_left', { n: left() }));
        if (ATPause.on()) return ATPause.nudge();
        busy = true; $('#b-solve').disabled = true; say('');
        await solve({ match: { ...at } }, {
          wrong: res => {
            const all = r.slots.length; lock.classList.remove('no'); void lock.offsetWidth; lock.classList.add('no');
            setTimeout(() => lock.classList.remove('no'), 500);
            say(T('lock_wrong', { n: res.right, t: all }), true);
          },
          right: async () => {
            put.delete(n.id); hand = home = null; box.style.visibility = 'hidden'; say(T('lock_opens'));
            const calm = ATRing.calm();
            for (const s of known) { slot(s.id).classList.add('lit'); if (!calm) await wait(170); }
            await wait(calm ? 700 : 1000);
          },
        });
        busy = false; const b = $('#b-solve'); if (b) b.disabled = false;
      };

      paint(true); say(idle()); fit();
      return () => { if (lock.isConnected) paint(); };                                     // a pause begins, or is over
      function fit() {
        if (watch) { watch.disconnect(); watch = null; }
        const wrap = document.querySelector('.lockbox'), pic = wrap && wrap.querySelector('.lockpic'), im = pic && pic.querySelector('img'); if (!im) return;
        const legend = document.querySelector('.legend');
        const draw = () => {
          const k = im.naturalWidth / im.naturalHeight, W = wrap.clientWidth;
          if (wrap.closest('.atd-content')) wrap.style.height = W / k + 'px';               // in a designed page it takes the full width, and the box scrolls
          const w = Math.max(1, Math.min(W, wrap.clientHeight * k));
          pic.style.width = w + 'px'; pic.style.height = w / k + 'px'; pic.classList.toggle('small', w < 270);
          return labels(pic, w, w / k);
        };
        // Always tried with the words first, so the outcome only depends on the room there is.
        const size = () => {
          if (!im.naturalWidth) return;
          const numbers = on => { pic.classList.toggle('numbered', on); if (legend) { legend.classList.toggle('on', on); legend.parentElement.classList.toggle('told', on); } };
          numbers(false);
          if (!draw() && legend) { numbers(true); draw(); }
        };
        if (im.complete) size(); im.addEventListener('load', size);
        // In the next frame, because the legend changes the very height that is watched.
        let soon = 0;
        if (typeof ResizeObserver === 'function') { watch = new ResizeObserver(() => { cancelAnimationFrame(soon); soon = requestAnimationFrame(size); }); watch.observe(wrap); }
      }
      // A label sits under its place, or above it where the picture ends, and
      // never leaves the picture. Says whether they all have room.
      function labels(pic, w, h) {
        const tags = [], numbered = pic.classList.contains('numbered');
        for (const s of r.slots) {
          const el = slot(s.id), d = s.w / 100 * w; el.style.height = d + 'px';
          const tag = pic.querySelector('[data-tag="' + s.id + '"]'); if (!tag) continue;
          if (numbered) {                                                                   // at the lower right of its place
            const o = Math.max(d / 2, 22) * 0.78; tag.style.maxWidth = '';
            tag.style.left = Math.min(w - 13, s.x / 100 * w + o) + 'px'; tag.style.top = Math.min(h - 13, s.y / 100 * h + o) + 'px'; continue;
          }
          // Side by side they keep apart; alone in its row one may be wider.
          const beside = r.slots.filter(o => o !== s && Math.abs(o.y - s.y) < 14).map(o => Math.abs(o.x - s.x) - 1.5);
          tag.style.maxWidth = Math.max(24, Math.min(60, ...beside)) / 100 * w + 'px';
          const half = tag.offsetWidth / 2, x = Math.max(half + 3, Math.min(w - half - 3, s.x / 100 * w)), reach = Math.max(d * 0.59, 22) + 5;
          const y = s.y / 100 * h, below = y + reach + tag.offsetHeight <= h - 3;
          const top = below ? y + reach : Math.max(3, y - reach - tag.offsetHeight);
          tag.style.left = x + 'px'; tag.style.top = top + 'px';
          tags.push({ s, l: x - half, r: x + half, t: top, b: top + tag.offsetHeight, wide: tag.scrollWidth > tag.clientWidth + 1 });
        }
        // The visible part of a place, not the wider ring a finger gets.
        const spot = o => { const q = o.w / 200 * w, X = o.x / 100 * w, Y = o.y / 100 * h; return { l: X - q, r: X + q, t: Y - q, b: Y + q }; };
        const on = (a, b) => a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
        return tags.every((a, i) => !a.wide && tags.every((b, j) => j <= i || !on(a, b)) && r.slots.every(o => !on(a, spot(o))));
      }
    },
  };

  return { match, ways };
})();
