/* A talk with a figure: the team may ask a few questions and then has to
 * decide. Without questions it is a plain question with choices.
 *
 * What was said belongs to the team and comes from the server, so every phone
 * shows the same talk. Which choice is right, who lies, and the answers to
 * questions nobody has asked never reach the phone.
 *
 * A classic script, loaded after at-riddles.js. It adds one form to ATRiddles
 * and uses the player's helpers ($, esc, api, RUN ...) once something runs. */
'use strict';
ATRiddles.questions = (() => {
  const css = `
.talk{margin:22px 0 6px}
.talk:first-child{margin-top:4px}
.figure{display:flex;align-items:center;gap:16px;margin:0 0 14px}
.figure .face{flex:0 0 auto;width:92px;height:92px;border-radius:50%;overflow:hidden;background:var(--card2);box-shadow:0 0 0 1px var(--bg),0 0 0 2px var(--gold),0 14px 30px var(--drop,oklch(0.06 0.02 265 / .6))}
.figure .face img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 22%}
.figure b{font:800 30px/var(--lead,1.02) var(--display);letter-spacing:var(--track,.03em);text-transform:var(--caps,uppercase);min-width:0;overflow-wrap:anywhere}
.finds:has(~ .talkbody) .find{min-height:var(--tap,44px)}
.atd-content .figure .face{width:64px;height:64px}
.atd-content .figure b{font-size:25px}
/* In a designed page the words go in and out softly, not cut off by the box. */
.atd-content.soft{--m:linear-gradient(transparent,#000 var(--up,0px),#000 calc(100% - var(--dn,0px)),transparent);-webkit-mask-image:var(--m);mask-image:var(--m)}
/* What was said: the figure on the left, the team on the right. */
.said{list-style:none;display:flex;flex-direction:column;gap:10px}
.said li{max-width:min(89%,34em);padding:12px 15px 13px;font:400 17px/1.5 var(--body);white-space:pre-line;overflow-wrap:anywhere;color:var(--ink)}
.said li:focus{outline:none}
.said .them{align-self:flex-start;border-radius:4px 17px 17px 17px;background:var(--card);box-shadow:inset 0 0 0 1px var(--line)}
.said .us{align-self:flex-end;margin-top:8px;border-radius:17px 17px 4px 17px;background:var(--gold);color:var(--gold-ink,oklch(0.17 0.02 265));font-weight:600;font-size:16px;line-height:1.4}
.said .us img{display:block;width:96px;height:auto;max-height:120px;object-fit:contain;border-radius:8px;margin:0 0 6px}
.said .us img:last-child{margin:0}
.said .note{align-self:center;max-width:100%;padding:2px 0;color:var(--ink2);font-size:14px;text-align:center}
/* The reply that carries the story on. */
.said .last{box-shadow:inset 0 0 0 1.5px var(--gold),0 10px 34px var(--drop,oklch(0.06 0.02 265 / .5))}
.said .new{animation:atsaid .5s var(--ease) both}
.said .new + .new{animation-delay:.12s}
@keyframes atsaid{from{opacity:0;transform:translateY(12px)}}
.said .dots3{display:inline-flex;gap:5px;padding:7px 1px}
.said .dots3 i{width:7px;height:7px;border-radius:50%;background:var(--ink2);animation:atdots 1.1s infinite both}
.said .dots3 i:nth-child(2){animation-delay:.16s}.said .dots3 i:nth-child(3){animation-delay:.32s}
@keyframes atdots{0%,70%,100%{opacity:.25;transform:none}30%{opacity:1;transform:translateY(-3px)}}
.sronly{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}

.talk .hints{margin-top:20px}

/* What the team could say: the same words, not yet spoken. */
.btn.tap{min-height:max(46px,var(--tap,44px))}
.asks{display:flex;flex-direction:column;align-items:flex-end;gap:8px;margin-top:24px}
.askline{align-self:stretch;display:flex;align-items:center;justify-content:flex-end;gap:10px;margin:0 0 3px;font:500 14px/1.4 var(--body);color:var(--ink2);text-align:right}
.pips{display:inline-flex;gap:5px;flex:0 0 auto}
.pips i{width:8px;height:8px;border-radius:50%;box-shadow:inset 0 0 0 1.5px var(--gold);opacity:.6}
.pips i.on{background:var(--gold);opacity:1}
.say{max-width:94%;min-height:max(46px,var(--tap,44px));padding:11px 15px 12px;border-radius:17px 17px 4px 17px;text-align:left;font:600 16px/1.35 var(--body);color:var(--ink);
  box-shadow:inset 0 0 0 1.5px var(--line);box-shadow:inset 0 0 0 1.5px color-mix(in oklab,var(--gold) 55%,var(--bg));transition:background .2s var(--ease)}
.say:active{background:var(--card2)}
.asks.off .say{opacity:.45}

/* The decision. Every choice looks the same: nothing hints at the right one. */
.picks{display:grid;gap:9px}
.picks.row{grid-template-columns:repeat(var(--n),minmax(0,1fr))}
.picklbl{grid-column:1/-1;margin:0;max-width:none;font:600 13px/1.4 var(--body);color:var(--ink2);text-align:center}
.picklbl.now{font-size:15px;color:var(--ink)}
.picks.col .picklbl,.picks.pics .picklbl{text-align:left}
.pick{min-height:max(54px,var(--tap,44px));padding:11px 13px;border-radius:11px;font:700 17px/1.25 var(--body);text-align:center;overflow-wrap:anywhere;background:var(--gold);color:var(--gold-ink,oklch(0.17 0.02 265));transition:background .18s var(--ease),opacity .18s var(--ease)}
.pick:active{background:var(--gold-hi)}
/* While there is still something to ask, the decision is there but waits. */
.picks.wait .pick{background:var(--card2);color:var(--ink);box-shadow:inset 0 0 0 1px var(--line)}
.picks.wait .pick:active{background:var(--card)}
.picks.grid{grid-template-columns:repeat(6,minmax(0,1fr))}
.picks.grid .pick{grid-column:span 2}
.picks.grid.four .pick{grid-column:span 3}
.picks.grid.five .pick:nth-of-type(n+4),.picks.grid.eight .pick:nth-of-type(n+7){grid-column:span 3}
.picks.grid.seven .pick:last-of-type{grid-column:1/-1}
.picks.col .pick,.picks.pics .pick{background:var(--card);color:var(--ink);box-shadow:inset 0 0 0 1px var(--line);text-align:left;font-weight:600;font-size:16px;line-height:1.4;padding:13px 15px}
.picks.col .pick:active,.picks.pics .pick:active{background:var(--card2)}
.picks.pics{grid-template-columns:repeat(2,minmax(0,1fr));margin:18px 0 6px}
.picks.pics .pick{display:flex;flex-direction:column;justify-content:center;align-items:stretch;gap:10px;padding:10px;text-align:center}
.picks.pics .pick img{display:block;width:100%;height:auto;max-height:34vh;object-fit:contain;border-radius:7px}
.picks .pick:disabled{opacity:.5}
.picks .pick.going{opacity:1;box-shadow:inset 0 0 0 2px var(--gold-hi)}
.picks .pick.tried{opacity:1;background:transparent;box-shadow:inset 0 0 0 1px var(--line);color:var(--ink2);text-decoration:line-through;text-decoration-thickness:1.5px}
.picks .pick.tried img{opacity:.35;filter:grayscale(1)}
.talkbody .picks.col{margin:20px 0 6px}
.outcome{font-size:18px;line-height:1.55;color:var(--ink);white-space:pre-line}
.picks .outcome{grid-column:1/-1;margin:0 0 6px;max-width:none;color:var(--warn);font:500 16px/1.45 var(--body);text-align:center;text-wrap:balance}
.picks .outcome.at{margin:-1px 0 7px;padding:0 15px;color:var(--ink);font-size:15px;text-align:left;text-wrap:pretty}
.outcome:focus{outline:none}
.tick{display:block;width:46px;height:46px;margin:0 0 14px;stroke:var(--gold);stroke-width:2;fill:none;stroke-linecap:round;stroke-linejoin:round}
@media (max-height:600px){.figure .face{width:64px;height:64px}.figure b{font-size:25px}.figure{margin-bottom:11px}}
@media (prefers-reduced-motion:reduce){.said .new,.said .dots3 i{animation:none}}
`;
  const style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);
  const wait = ms => new Promise(r => setTimeout(r, ms));

  const seen = new Map(), tries = new Map();   // part id -> how much of the talk, and how many tries, this phone has shown
  let busy = false, changed = 0;   // one thing at a time, and no second tap on what has just moved
  let mine = '', near = true;      // what this phone just asked or chose; the reader was at the newest words

  const pic = f => '<img alt="" src="/uploads/' + esc(f) + '">';
  const line = (cls, who, html, i) => '<li class="' + cls + '" tabindex="-1"' + (i === undefined ? '' : ' data-i="' + i + '"') + '>' + (who ? '<span class="sronly">' + esc(who) + ': </span>' : '') + html + '</li>';
  const them = (r, text, i, cls, voice, old) => line('them' + (cls || ''), r.who, ATSound.button(voice, old) + esc(text), i);
  const us = (c, i) => line('us', T('talk_you'), (c.image && !c.label ? pic(c.image) : '') + esc(c.label || ''), i);
  function lines(r) {
    // Only the newest words are read out by themselves.
    let out = r.opening ? them(r, r.opening, undefined, '', r.opening_voice, r.said.length) : '';
    r.said.forEach((s, i) => {
      const old = i < r.said.length - 1;
      const q = s.q && r.items.find(x => x.id === s.q), c = s.c && r.choices.find(x => x.id === s.c);
      if (q && q.a !== undefined) out += us({ label: q.q }, i) + them(r, q.a, i, '', q.a_voice, old);
      if (c) out += us(c, i) + (c.reply ? them(r, c.reply, i, '', c.reply_voice, old) : line('note', '', esc(T('wrong')), i));
    });
    return out;
  }
  const speaks = r => !!(r.who || r.portrait || r.opening || r.items.length);
  const figure = r => r.who || r.portrait ? '<div class="figure">' + (r.portrait ? '<span class="face">' + pic(r.portrait) + '</span>' : '') + (r.who ? '<b>' + esc(r.who) + '</b>' : '') + '</div>' : '';
  const label = r => r.who ? T('talk_with', { who: r.who }) : T('talk');

  // ── The choices ────────────────────────────────────────────────────────────
  // Short ones stand side by side under the thumb, pictures in a grid, anything
  // longer in a list.
  const shape = r => {
    const all = r.choices.length, most = Math.max(...r.choices.map(c => c.label.length));
    if (r.choices.some(c => c.image)) return 'pics';
    return all <= 2 ? (most <= 18 ? 'row' : 'col') : most > 11 ? 'col' : all === 3 ? 'row' : 'grid';
  };
  const low = r => shape(r) === 'row' || shape(r) === 'grid' || (shape(r) === 'col' && r.choices.length <= (r.items.length ? 2 : 4));
  const leftOf = r => Math.max(0, Math.min(r.limit, r.items.length) - r.items.filter(q => q.a !== undefined).length);
  const nameOf = (r, c) => c.label || T('pick_nr', { n: r.choices.indexOf(c) + 1 });
  function picks(r) {
    if (!r.choices.length) return '<button class="btn tap" id="b-next">' + esc(T('go_on')) + '</button>';
    const talk = r.items.length, left = leftOf(r), head = T(!talk ? 'pick_answer' : left ? 'pick' : 'talk_left_0');
    const many = { 4: ' four', 5: ' five', 7: ' seven', 8: ' eight' }[r.choices.length] || '';
    return '<div class="picks ' + shape(r) + many + (left ? ' wait' : '') + '" id="picks" role="group" style="--n:' + r.choices.length + '" aria-label="' + esc(head) + '">' + (talk ? '<p class="picklbl' + (left ? '' : ' now') + '">' + esc(head) + '</p>' : '')
      + (speaks(r) || !r.tried.length || shape(r) === 'col' ? '' : said1(r, r.choices.find(c => c.id === r.tried[r.tried.length - 1])))
      + r.choices.map(c => { const off = r.tried.includes(c.id), name = nameOf(r, c);
        return '<button type="button" class="pick' + (off ? ' tried' : '') + '" data-pick="' + esc(c.id) + '"' + (off ? ' disabled aria-label="' + esc(T('pick_tried', { name })) + '"' : c.label ? '' : ' aria-label="' + esc(name) + '"') + '>'
          + (c.image ? pic(c.image) : '') + (c.label ? '<span>' + esc(c.label) + '</span>' : '') + '</button>'
          + (off && !speaks(r) && shape(r) === 'col' ? said1(r, c, ' at') : ''); }).join('') + '</div>';
  }
  // Without a figure nobody speaks: what came of a wrong choice stands with it.
  const said1 = (r, c, cls) => '<p class="outcome' + (cls || '') + '" data-of="' + esc(c.id) + '" tabindex="-1">' + ATSound.button(c.reply_voice, c.id !== r.tried[r.tried.length - 1]) + esc(c.reply || T('wrong')) + '</p>';

  // ── The questions still open ───────────────────────────────────────────────
  function asks(r) {
    const left = leftOf(r), rest = r.items.filter(q => q.a === undefined), most = Math.min(r.limit, r.items.length), scarce = r.limit < r.items.length;
    if (!r.items.length || (!left && r.choices.length)) return '';                                       // the decision says it then
    const say = !left ? T('talk_over') : scarce ? T('talk_left', { n: left }) : T('talk_free');
    return '<div class="asks" id="asks" role="group" aria-labelledby="asks-h"><p class="askline"><span id="asks-h">' + esc(say) + '</span>'
      + (scarce && left ? '<span class="pips" aria-hidden="true">' + Array.from({ length: most }, (_, i) => '<i' + (i < left ? ' class="on"' : '') + '></i>').join('') + '</span>' : '') + '</p>'
      + (left ? rest.map(q => '<button type="button" class="say" data-ask="' + esc(q.id) + '">' + esc(q.q) + '</button>').join('') : '') + '</div>';
  }

  // ── Where the words are on the screen ──────────────────────────────────────
  // In a designed page the content box scrolls, otherwise the whole view.
  const scroller = el => el.closest('.atd-content') || $('#v-play');
  function place(el) {
    const sc = scroller(el), a = sc.getBoundingClientRect(), b = el.getBoundingClientRect(), k = a.width / sc.offsetWidth || 1;
    // Below the bar at the top, which keeps clear of a notch, and what fades out under it.
    const bar = sc.id === 'v-play' ? (sc.querySelector('.topbar').getBoundingClientRect().bottom - a.top) / k + 10 : 20, foot = $('#play-foot'), low = foot.classList.contains('stay') && sc.id === 'v-play' ? foot.offsetHeight - 20 : 0;
    return { sc, top: (b.top - a.top) / k, bottom: (b.bottom - a.top) / k, from: bar, to: sc.clientHeight - low };
  }
  const inSight = el => { const p = place(el); return p.bottom > p.from && p.top < p.to; };
  function glide(el, still) { const p = place(el); p.sc.scrollTo({ top: Math.max(0, p.sc.scrollTop + p.top - p.from), behavior: still || ATRing.calm() ? 'auto' : 'smooth' }); }
  // From the top of the first to the end of the last in sight, with as little movement
  // as it takes. Where the screen is too small for both, the first one counts.
  function reveal(first, last) {
    if (first.closest('#play-foot.stay') && !first.closest('.atd-content')) return;                   // there it is always in sight
    const a = place(first), up = a.top - a.from, by = up < 0 ? up : Math.min(up, place(last).bottom + 20 - a.to);      // 20: the soft edge of a designed box
    if (up < 0 || by > 0) a.sc.scrollTo({ top: a.sc.scrollTop + by, behavior: ATRing.calm() ? 'auto' : 'smooth' });
  }

  return {
    stay: n => low(n.riddle),
    findsFirst: true,
    body(n, hints) {
      const r = n.riddle, was = document.querySelector('#said li:last-of-type');
      near = !was || inSight(was);
      const own = low(r) ? '' : picks(r);
      if (!speaks(r)) return '<div class="talkbody">' + hints + own + '</div>';
      return '<div class="talk talkbody">' + figure(r) + '<ol class="said" id="said" aria-label="' + esc(label(r)) + '">' + lines(r) + '</ol>' + hints + asks(r) + own + '</div>';
    },
    foot: n => low(n.riddle) ? picks(n.riddle) : '',

    wire(n, solve) {
      const r = n.riddle, log = $('#said'), was = seen.get(n.id), now = r.said.length, me = mine; mine = '';
      seen.set(n.id, now);
      if (log && now) {
        const at = i => [...log.children].filter(li => li.dataset.i === String(i));
        const own = me ? at(r.said.findIndex(s => s.q === me || s.c === me)) : [];
        if (was === undefined) requestAnimationFrame(() => at(now - 1)[0] && glide(at(now - 1)[0], true));  // back in the middle of a talk
        else {
          for (let i = was; i < now; i++) at(i).forEach(li => li.classList.add('new'));
          // Its own question was on the screen already, only the answer is new.
          if (own.length) { own[0].classList.remove('new'); own[own.length - 1].focus({ preventScroll: true }); glide(own[0]); }
          else if (now > was) { if (near) glide(at(now - 1)[0]); else toast(T('talk_new')); announce(at(now - 1).map(li => li.textContent).join(' ')); }
        }
      } else if (!log) {
        const o = r.tried.length && document.querySelector('#picks [data-of="' + CSS.escape(me || r.tried[r.tried.length - 1]) + '"]');
        // What came of the choice, and the countdown below it, which is there in a moment.
        if (o && me) { o.focus({ preventScroll: true }); Promise.resolve().then(() => { if (o.isConnected) reveal(o.matches('.at') ? o.previousElementSibling : o, $('#pause-line') || o); }); }
        else if (o && was !== undefined && r.tried.length > (tries.get(n.id) || 0)) announce(o.textContent);
        tries.set(n.id, r.tried.length);
      }

      const ready = () => !busy && Date.now() - changed > 380;
      const box = $('#asks');
      if (box) box.onclick = async e => {
        const b = e.target.closest('[data-ask]'); if (!b || !ready()) return;
        busy = true;
        // Said at once, and the figure thinks until the answer is here.
        const q = r.items.find(x => x.id === b.dataset.ask); b.remove(); box.classList.add('off');
        log.insertAdjacentHTML('beforeend', us({ label: q.q }).replace('class="us"', 'class="us new"') + '<li class="them new"><span class="dots3" aria-hidden="true"><i></i><i></i><i></i></span></li>');
        log.lastElementChild.previousElementSibling.focus({ preventScroll: true }); glide(log.lastElementChild.previousElementSibling);
        const t0 = Date.now(), res = await api('/run/' + runId + '/node/' + n.id + '/ask', { item: q.id }).catch(() => ({ error: 'offline' }));
        if (!ATRing.calm()) await wait(Math.max(0, 620 - (Date.now() - t0)));
        busy = false; changed = Date.now();
        if (inStory || currentView() !== 'v-play') return;                                                  // the team has moved on in the meantime
        if (res.nodes) { RUN = res; mine = q.id; return renderPlay(); }
        if (res.status) await load().catch(() => {});
        if (res.error === 'not_open') { const d = nodeById(n.id); return d && d.riddle ? goOn(d) : renderPlay(); }
        renderPlay(); toast(T(res.error === 'limit' ? 'talk_full' : 'offline'), res.error !== 'limit');
      };
      const p = $('#picks');
      if (p) p.onclick = async e => {
        const b = e.target.closest('[data-pick]'); if (!b || b.disabled || !ready()) return;
        if (ATPause.on()) return ATPause.nudge();
        busy = true; p.querySelectorAll('.pick').forEach(x => { x.disabled = true; }); b.classList.add('going');
        await solve({ choice: b.dataset.pick }, { wrong: res => { if (res.state) RUN = res.state; mine = b.dataset.pick; changed = Date.now(); renderPlay(); } });
        busy = false;
        if (b.isConnected) p.querySelectorAll('.pick').forEach(x => { x.disabled = x.classList.contains('tried'); x.classList.remove('going'); });
      };
    },

    // The last word, on every phone of the team: what was decided and what came
    // of it. The story goes on with a tap.
    end(d, then, anew) {
      const r = d.riddle; let log = $('#said'), last;
      // In another language only the last word is known. What was said before it
      // would stay in the old one, so it goes.
      if (log && anew) { log.closest('.talk').innerHTML = figure(r) + '<ol class="said" id="said" aria-label="' + esc(label(r)) + '"></ol>'; log = $('#said'); }
      if (log) {
        document.querySelectorAll('.talk .asks,.talk .hints,.talk .picks').forEach(e => e.remove());
        log.querySelectorAll('.dots3').forEach(e => e.closest('li').remove());
        log.insertAdjacentHTML('beforeend', us(r.choice).replace('class="us"', 'class="us new"') + them(r, r.reply, undefined, ' new last', r.reply_voice)); last = log.lastElementChild;
      } else {
        $('#play-body').innerHTML = '<div class="talkbody"><svg class="tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.8l5 5L20 6.5"/></svg><p class="outcome" tabindex="-1">' + ATSound.button(r.reply_voice) + esc(r.reply) + '</p></div>'; last = $('.outcome');
      }
      $('#play-foot').innerHTML = '<button class="btn tap" id="b-go">' + esc(T('go_on')) + '</button>';
      $('#b-go').onclick = then;
      last.focus({ preventScroll: true }); glide(log ? last.previousElementSibling : last);
    },
  };
})();
