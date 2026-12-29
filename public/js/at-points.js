/* Points: what the riddles give, what hints and wrong tries take, and what a team
 * has come to in the end. The server counts. Here is only what is seen of it.
 *
 * A classic script, loaded before the player's own. It uses the player's helpers
 * ($, esc, api, toast, announce, RUN, runId, renderPlay, renderEnd), which exist
 * by the time anything here runs. A trail that counts no points never shows any
 * of it. */
'use strict';
const ATPoints = (() => {
  const css = `
/* The team's points stand at the end of the progress line, so they cost the title
   no room. The line itself moves under the title, as it does with a key ring. */
.topbar.scored{padding-bottom:19px}
.topbar.scored .prog{position:absolute;left:0;right:0;bottom:7px;gap:4px}
.topbar.scored .prog i{flex:1;width:auto}
#v-play.designed .topbar.scored .prog,.after .topbar.scored .prog{left:18px;right:18px;bottom:auto}
#v-play.designed .topbar.scored:not(.ringed) .prog{top:calc(max(14px,env(safe-area-inset-top)) + 41px)}
.after .topbar.scored:not(.ringed) .prog{top:41px}
/* On a picture the ground under the number has to reach as far as the number. */
#v-play.designed .topbar.scored{padding-bottom:28px;background:linear-gradient(var(--shade,oklch(0.16 0.03 262 / .82)) calc(100% - 17px),var(--shade0,oklch(0.16 0.03 262 / 0)))}
.after .topbar.scored::before{background:linear-gradient(var(--shade,oklch(0.16 0.03 262 / .82)) calc(100% - 17px),var(--shade0,oklch(0.16 0.03 262 / 0)))}
.score{flex:0 0 auto;margin-left:6px;font:700 12px/3px var(--mono);letter-spacing:0;color:var(--gold);white-space:nowrap;font-variant-numeric:tabular-nums}
.score small{margin-left:4px;font:600 10px/3px var(--body);color:var(--ink2)}

/* What a riddle has just given. */
.gained{position:fixed;z-index:50;right:16px;top:calc(max(14px,env(safe-area-inset-top)) + 62px);padding:9px 15px 10px;border-radius:12px;pointer-events:none;
  background:var(--shade,oklch(0.14 0.02 265 / .9));color:var(--ink);font:600 13px/1 var(--body);animation:atgained 2.3s var(--ease) both}
.gained b{margin-right:1px;font:800 30px/1 var(--display);letter-spacing:.01em;color:var(--gold);font-variant-numeric:tabular-nums}
@keyframes atgained{0%{opacity:0;transform:translateY(16px)}14%{opacity:1;transform:none}80%{opacity:1;transform:none}100%{opacity:0;transform:translateY(-22px)}}

/* What the open riddle gives, above the way to answer it. */
.stake{margin:0 0 11px;font:400 13px/1.45 var(--body);color:var(--ink2);max-width:none}
.stake b{font-weight:600;color:var(--gold)}
.stake.hit b{animation:athit .9s var(--ease)}
.skipnote{margin:8px 0 0;font:400 13px/1.45 var(--body);color:var(--ink2);text-align:center;max-width:none}
@keyframes athit{0%,30%{color:var(--stop)}}

/* A hint nobody has opened: its price, and a tap away. */
.hint.shut{width:100%;align-items:center;margin-top:9px;padding:10px 12px;min-height:54px;border:1px solid var(--line);border-radius:10px;background:var(--card);text-align:left}
.hint.shut .c{flex:1;min-width:0}
.hint.shut b{display:block;font:600 14px/1.3 var(--body);color:var(--ink)}
.hint.shut .c span{display:block;margin-top:1px;font:400 13px/1.35 var(--body);color:var(--ink2)}
.hint.shut.res .n{background:var(--chip-stop,oklch(0.280 0.055 25))}
.hint.shut[aria-busy=true]{opacity:.55}
.hint.shut + .hint:not(.shut){margin-top:9px}

/* The end: what they are called now, what they have, where they stand. */
.sum{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 10px;margin:20px 0 12px;font-size:16px;color:var(--ink2)}
.sum b{font:800 clamp(46px,15vw,64px)/.9 var(--display);letter-spacing:.01em;color:var(--gold);font-variant-numeric:tabular-nums}
.earned{display:flex;gap:3px;height:9px;margin-bottom:30px}
.earned i{flex:var(--w) 1 0;min-width:4px;border-radius:2px;background:var(--line);overflow:hidden}
.earned i::before{content:'';display:block;height:100%;background:var(--gold);transform:scaleX(var(--f));transform-origin:0 50%}
.endpart{margin:0 0 28px}
.endpart h2{margin-bottom:12px}
.best{list-style:none}
.best li{display:grid;grid-template-columns:26px minmax(0,1fr) auto;gap:11px;align-items:center;min-height:42px;padding:8px 11px 8px 6px;border-top:1px solid var(--line);font:400 15px/1.3 var(--body);color:var(--ink2)}
.best li:first-child,.best li.me,.best li.me + li{border-top-color:transparent}
.best li.me{border-radius:9px;background:var(--card2);color:var(--ink);font-weight:600}
.best li.me:focus{outline:none}
.best .pl,.best .pt{font:600 13px/1 var(--mono);font-variant-numeric:tabular-nums}
.best .pl{text-align:right}
.best .me .pl,.best .me .pt{color:var(--gold)}
.best .nm{overflow-wrap:anywhere}
.best .none .nm{font-style:italic}
.best li.gap{min-height:20px;padding-top:0;padding-bottom:0}
.best li.gap .pl{letter-spacing:.1em}
.teamname{margin-top:14px}
.teamname label{display:block;margin-bottom:8px;font:600 14px/1.3 var(--body);color:var(--ink)}
.teamname .row{display:flex;gap:9px}
.teamname .inp{flex:1;min-width:0;text-align:left}
.teamname .btn{width:auto;flex:0 0 auto;padding-left:18px;padding-right:18px}
.teamname p{margin:9px 0 0}
.teamname p.bad{color:var(--stop)}
.stops{list-style:none}
.stops li{display:flex;gap:14px;align-items:baseline;justify-content:space-between;padding:9px 0;border-top:1px solid var(--line);font:400 14px/1.35 var(--body);color:var(--ink2)}
.stops li:first-child{border-top:0}
.stops small{display:block;margin-top:1px;font:400 13px/1.35 var(--body);color:var(--ink2)}
.stops .pt{flex:0 0 auto;font:400 13px/1 var(--mono);font-variant-numeric:tabular-nums}
.stops .pt b{font-weight:700;color:var(--ink)}
.stops .full .pt b{color:var(--gold)}
@media (prefers-reduced-motion:no-preference){
.earned.grow i::before{animation:atgrow .7s var(--ease) both;animation-delay:calc(var(--i) * 45ms + .15s)}
@keyframes atgrow{from{transform:scaleX(0)}}}
@media (prefers-reduced-motion:reduce){.gained{animation-name:atgainedcalm}@keyframes atgainedcalm{0%,100%{opacity:0}14%,80%{opacity:1}}.stake.hit b{animation:none}}
`;
  const style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);
  const on = () => !!(RUN && RUN.run && RUN.run.points !== undefined);

  // ── What this phone has shown ──────────────────────────────────────────────
  // Every phone tells of new points once, whichever phone earned them. One that
  // joins later finds the total, not everything that was before it.
  let last = null;
  const key = () => 'at_points_' + runId;
  function known() {
    if (last && last.run === runId) return last.n;
    try { const v = localStorage.getItem(key()); if (v !== null && /^\d+$/.test(v)) return Number(v); } catch (e) { /* then nothing is known */ }
    return null;
  }
  function keep(n) {
    last = { run: runId, n };
    try { for (const k of Object.keys(localStorage)) if (k.startsWith('at_points_') && k !== key()) localStorage.removeItem(k); localStorage.setItem(key(), String(n)); } catch (e) { /* a private window */ }
  }

  // ── In the bar ─────────────────────────────────────────────────────────────
  let shown = 0, counting = 0;
  function put(n) {
    shown = n; const b = $('#p-prog .score'); if (!b) return;
    b.innerHTML = '<span aria-hidden="true">' + n + '<small>' + esc(T('points_unit')) + '</small></span><span class="sronly">' + esc(T('points_n', { n: RUN.run.points })) + '</span>';
  }
  // From the old number to the new one, after a moment for the eye to get there.
  function count(from, to) {
    cancelAnimationFrame(counting); put(from);
    const t0 = performance.now() + 450, sec = 850;
    const step = t => { const k = Math.min(1, Math.max(0, (t - t0) / sec)); put(Math.round(from + (to - from) * (1 - (1 - k) ** 3))); if (k < 1) counting = requestAnimationFrame(step); };
    counting = requestAnimationFrame(step);
  }
  function bar() {
    const line = $('#p-prog'), b = line.querySelector('.score');
    $('#v-play .topbar').classList.toggle('scored', on());
    if (!on()) { if (b) b.remove(); return; }
    if (!b) line.appendChild(Object.assign(document.createElement('b'), { className: 'score' }));
    if (!news()) put(shown);
  }
  // Tells of points that this phone has not shown yet. Says whether there were any.
  function news() {
    if (!on()) return false;
    const now = RUN.run.points, was = known(); keep(now);
    if (was === null || now <= was) { if (was === null || now < was) shown = now; else if (!counting) shown = now; return false; }
    const more = now - was, old = $('#gained'); if (old) old.remove();
    const g = Object.assign(document.createElement('div'), { id: 'gained', className: 'gained', innerHTML: '<b>+' + more + '</b> ' + esc(T('points_word', { n: more })) });
    g.setAttribute('aria-hidden', 'true'); $('#app').appendChild(g); setTimeout(() => g.remove(), 2350);
    // Below the bar as this page has it, so that the number can be seen counting.
    requestAnimationFrame(() => { const b = $('#v-play.on .topbar'), at = b && b.getBoundingClientRect(); if (at && at.height) g.style.top = at.bottom + 4 + 'px'; });
    // After what the page itself has to say.
    setTimeout(() => { if (on()) announce('+' + T('points_n', { n: more }) + ', ' + T('points_sum', { t: now })); }, 1300);
    if (ATRing.calm()) put(now); else count(was, now);
    return true;
  }

  // ── The open riddle ────────────────────────────────────────────────────────
  let hitAt = -9999;
  const says = n => '<b>' + esc(n.left < n.worth ? T('stake_left', { n: n.left, t: n.worth }) : T('points_n', { n: n.worth })) + '</b>' + (n.next_wrong ? '. ' + esc(T('try_next', { n: n.next_wrong })) : '');
  const stake = n => on() && n.worth > 0 && n.trigger_kind !== 'none' ? '<p class="stake' + (performance.now() - hitAt < 600 ? ' hit' : '') + '" id="stake">' + says(n) + '</p>' : '';
  const price = h => h.cost ? T('hint_cost', { n: h.cost }) : T('hint_free');
  const hint = h => '<button type="button" class="hint shut' + (h.resolves ? ' res' : '') + '" data-hint="' + h.n + '"><span class="n" aria-hidden="true">' + h.n + '</span><span class="c"><b>' + esc(h.resolves ? T('hint_solution') : T('hint_open', { n: h.n })) + '</b><span>' + esc(price(h)) + '</span></span></button>';
  // A wrong try, here or on another phone: the page stays as it is, only the
  // numbers on it are new.
  function prices(n) {
    const s = $('#stake'); if (!on() || !s || s.innerHTML === says(n)) return;
    s.innerHTML = says(n); s.classList.remove('hit'); void s.offsetWidth; s.classList.add('hit'); hitAt = performance.now();
    for (const h of n.hints) { const b = h.cost !== undefined && $('[data-hint="' + h.n + '"] .c span'); if (b) b.textContent = price(h); }
    announce(s.textContent);
  }
  function missed(res, id) { if (on() && res.state) { RUN = res.state; prices(nodeById(id)); } }
  // Two ways round a riddle, and what is left of its points then: said before
  // anybody takes one, not only at the end.
  const skip = n => on() && n.worth > 0 ? '<p class="skipnote" id="skip-why">' + esc(n.by_skip ? T('skip_gives', { n: n.by_skip }) : T('skip_none')) + '</p>' : '';
  const code = n => on() && n && n.worth > 0 ? ' ' + (n.by_skip ? T('code_gives', { n: n.by_skip }) : T('code_none')) : '';
  function wire(n) {
    if ($('#skip-why') && $('#b-skip')) $('#b-skip').setAttribute('aria-describedby', 'skip-why');
    document.querySelectorAll('#v-play [data-hint]').forEach(b => { b.onclick = async () => {
      if (b.getAttribute('aria-busy')) return; b.setAttribute('aria-busy', 'true');
      const k = Number(b.dataset.hint), res = await api('/run/' + runId + '/node/' + n.id + '/hint', { n: k }).catch(() => ({}));
      if (res.error === 'not_open') { await load(); return renderPlay(); }
      if (!res.nodes) { b.removeAttribute('aria-busy'); return toast(T('offline'), true); }
      RUN = res; renderPlay();
      const h = $('#v-play [data-told="' + k + '"]'); if (h) { h.focus({ preventScroll: true }); h.scrollIntoView({ block: 'nearest' }); }
    }; });
  }

  // ── The rules ──────────────────────────────────────────────────────────────
  const rules = () => { const c = RUN.trail.costs || {}, more = c.hints ? (c.wrong ? 'score_both' : 'score_hint') : c.wrong ? 'score_wrong' : ''; return T('score_rule') + (more ? ' ' + T(more) : ''); };
  function start() {
    let p = $('#start-rule'); if (!on()) { if (p) p.remove(); return; }
    if (!p) { p = Object.assign(document.createElement('p'), { id: 'start-rule', className: 'sm' }); $('#start-sub').after(p); }
    p.textContent = rules();
  }

  // ── The end ────────────────────────────────────────────────────────────────
  // A trail with points ends as soon as its end is reached. What lies beside the
  // way and is still open stands there and can be done, and counts as well.
  const over = () => !!(on() && RUN.run.result);
  let typed = null, naming = false, drawn = null;
  const title = () => over() ? RUN.run.result.title : '';
  function end(box, said) {
    const { points, points_max: max, result: r, team_name: name } = RUN.run, parts = RUN.nodes.filter(n => n.status !== 'open' && n.worth > 0);
    keep(points); shown = points; const first = drawn !== runId; drawn = runId;
    const row = x => '<li' + (x.me ? ' class="me" tabindex="-1"' : x.name ? '' : ' class="none"') + '><span class="pl">' + x.place + '</span><span class="nm">' + esc(x.name || T(x.me ? 'team_h' : 'end_noname')) + (x.me && x.name ? '<span class="sronly">, ' + esc(T('team_h')) + '</span>' : '')
      + '</span><span class="pt">' + x.points + '<span class="sronly"> ' + esc(T('points_word', { n: x.points })) + '</span></span></li>';
    const below = r.best && !r.best.some(x => x.me);
    box.innerHTML = (r.text ? '<p class="story">' + esc(r.text) + '</p>' : '') + said
      + '<p class="sum"><b>' + points + '</b> <span>' + esc(T('end_sum', { t: max })) + '</span></p>'
      + '<div class="earned' + (first ? ' grow' : '') + '" aria-hidden="true">' + parts.map((n, i) => '<i style="--w:' + n.worth + ';--f:' + (n.earned / n.worth).toFixed(3) + ';--i:' + i + '"></i>').join('') + '</div>'
      + (!r.best ? '' : '<section class="endpart" aria-labelledby="end-place"><div class="lbl">' + esc(T('end_board')) + '</div><h2 id="end-place">' + esc(r.of > 1 ? T('end_place', { p: r.place, t: r.of }) : T('end_first')) + '</h2>'
        + '<ol class="best">' + r.best.map(row).join('') + (below ? (r.place > r.best[r.best.length - 1].place + 1 ? '<li class="gap" aria-hidden="true"><span class="pl">···</span></li>' : '') + row({ place: r.place, name, points, me: true }) : '') + '</ol>'
        + (name && !naming ? '<button type="button" class="quiet" id="b-rename">' + esc(T('end_rename')) + '</button>'
          : '<form class="teamname" id="team-form" novalidate><label for="f-team">' + esc(T('end_name')) + '</label><div class="row"><input class="inp" id="f-team" maxlength="30" autocomplete="off" spellcheck="false" aria-describedby="team-why"><button class="btn" type="submit">' + esc(T('save')) + '</button></div><p class="sm" id="team-why" role="status">' + esc(T(r.trial ? 'end_trial' : 'end_name_why')) + '</p></form>')
        + (r.trial && name && !naming ? '<p class="sm">' + esc(T('end_trial')) + '</p>' : '') + '</section>')
      + '<section class="endpart" aria-labelledby="end-stops"><div class="lbl" id="end-stops" role="heading" aria-level="2">' + esc(T('end_stops')) + '</div><ul class="stops">'
        + parts.map(n => '<li' + (n.earned === n.worth ? ' class="full"' : '') + '><span>' + esc(n.title) + (n.status === 'skipped' || n.by_code ? '<small>' + esc(T(n.by_code ? 'end_code' : 'end_skipped')) + '</small>' : '') + '</span><span class="pt">' + T('n_of', { n: '<b>' + n.earned + '</b>', t: n.worth }) + '</span></li>').join('') + '</ul></section>';
    const left = openNodes();
    if (left.length) {
      box.insertAdjacentHTML('beforeend', '<section class="endpart" aria-labelledby="end-open"><div class="lbl" id="end-open" role="heading" aria-level="2">' + esc(T('end_open')) + '</div><div class="finds">' + left.map(n => '<button type="button" class="find" data-beside="' + n.id + '"><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span><span class="c"><b>' + esc(n.title) + '</b><span>' + esc(n.worth ? T('points_n', { n: n.worth }) : kindWord(n)) + '</span></span></button>').join('') + '</div></section>');
      box.querySelectorAll('[data-beside]').forEach(b => { b.onclick = () => { sideId = Number(b.dataset.beside); renderPlay(); }; });
    }
    const f = $('#team-form'), b = $('#b-rename');
    if (b) b.onclick = () => { naming = true; typed = name; renderEnd(); const i = $('#f-team'); i.focus(); i.select(); };
    if (f) {
      const i = $('#f-team'), why = $('#team-why'); i.value = typed === null ? '' : typed; i.oninput = () => { typed = i.value; };
      f.onsubmit = async e => {
        e.preventDefault(); if (f.getAttribute('aria-busy')) return;
        if (!i.value.trim()) { why.textContent = T('end_name_none'); why.classList.add('bad'); i.setAttribute('aria-invalid', 'true'); return i.focus(); }
        f.setAttribute('aria-busy', 'true');
        const res = await api('/run/' + runId + '/team', { name: i.value }).catch(() => ({ error: 'offline' })); f.removeAttribute('aria-busy');
        if (res.error === 'no_name') { why.textContent = T('end_name_none'); why.classList.add('bad'); return i.focus(); }
        if (!res.nodes) return toast(T('offline'), true);
        RUN = res; naming = false; typed = null; renderEnd(); const me = $('.best .me'); if (me) { me.focus({ preventScroll: true }); me.scrollIntoView({ block: 'center' }); } announce(T('saved'));
      };
    }
  }
  // Another phone has done something while this one shows the end.
  function again() {
    const i = $('#f-team'), at = i && document.activeElement === i ? [i.selectionStart, i.selectionEnd] : null, v = $('#v-end'), y = v.scrollTop;
    renderEnd(); v.scrollTop = y; const n = $('#f-team'); if (at && n) { n.focus({ preventScroll: true }); n.setSelectionRange(...at); }
  }
  return { on, bar, stake, hint, prices, missed, skip, code, wire, rules, start, over, title, end, again };
})();
