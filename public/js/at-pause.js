/* The pause after a wrong answer, as a phone shows it. How long it is the server
 * says (wait_s of a part), and meanwhile it looks at nothing but the code from the
 * sign. The button that checks an answer counts down, or a line at the choices does,
 * on every phone of the team.
 *
 *   ATPause.set(n, then)   a part was drawn; then() runs when a pause begins or ends
 *   ATPause.set(n)         only its numbers are new
 *   ATPause.on()           whether the team has to wait right now
 *   ATPause.nudge()        somebody tried all the same
 *
 * A classic script, loaded before the player's own, whose helpers ($, esc, T,
 * announce, toast, currentView, RUN) it uses once something runs. */
'use strict';
const ATPause = (() => {
  const css = `
.btn.pausing,.btn.pausing:active,.traybox .btn.pausing[aria-disabled=true]{position:relative;overflow:hidden;background:var(--card2);color:var(--ink);font-variant-numeric:tabular-nums}
.btn.pausing > span:not(.sronly){position:relative}
.pauseline{position:relative;grid-column:1/-1;max-width:none;margin:0 0 5px;padding:5px 0 13px;font:600 15px/1.35 var(--body);color:var(--ink);text-align:center;font-variant-numeric:tabular-nums}
.pauseline::after{content:'';position:absolute;left:0;right:0;bottom:0;height:3px;border-radius:2px;background:var(--line)}
/* It fills up while the time runs, so one sees at a glance that it ends. */
.btn.pausing::before,.pauseline::before{content:'';position:absolute;z-index:1;left:0;right:0;bottom:0;height:3px;border-radius:2px;background:var(--gold);transform-origin:0 50%;animation:atpause var(--rest) linear both}
.btn.pausing::before{z-index:0;top:0;height:auto;border-radius:0;opacity:.2}
.pauseline.over::before,.pauseline.over::after{display:none}
@keyframes atpause{from{transform:scaleX(var(--from))}to{transform:none}}
.btn.pausing.no,.pauseline.no{animation:atno .42s var(--ease)}
.picks.hold .pick:not(.tried),.picks.hold .pick:not(.tried):active{background:var(--card2);color:var(--ink2);box-shadow:inset 0 0 0 1px var(--line);cursor:default}
@media (prefers-reduced-motion:reduce){.btn.pausing::before,.pauseline::before{animation:none;transform:scaleX(var(--from))}.btn.pausing.no,.pauseline.no{animation:none}}
`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));

  let part = 0, began = 0, until = 0, clock = 0, voice = 0, changed = null;
  // No pause is longer than a minute. If it seems so, this phone's clock was set back.
  const left = () => { const s = Math.ceil((until - Date.now()) / 1000); return s > 0 && s <= 60 ? s : 0; }, on = () => left() > 0;
  const button = () => $('#b-solve'), choices = () => $('#picks'), line = () => $('#pause-line');
  const share = e => e.style.setProperty('--from', ((Date.now() - began) / (until - began)).toFixed(3));
  // Whether the page in front shows a pause. A team that has moved on hears no more of it.
  const shown = () => currentView() === 'v-play' && !!document.querySelector('#b-solve.pausing,#picks.hold');
  const say = () => { clearTimeout(voice); if (on() && shown()) announce(T('pause_say', { n: left() })); };

  function set(n, then) {
    clearInterval(clock); if (then !== undefined) changed = then;
    // Heard of again in the middle of it, it is the same pause, a breath longer or shorter.
    const end = n && n.wait_s ? (RUN.at || Date.now()) + n.wait_s * 1000 : 0, same = on() && !!n && n.id === part && Math.abs(end - until) < 2000;
    if (!same) { until = end; began = Date.now(); }
    part = n ? n.id : 0;
    if (!on()) return over();
    const b = button(), p = choices(), look = e => { e.style.setProperty('--rest', until - Date.now() + 'ms'); share(e); };
    if (b && !b.classList.contains('pausing')) {
      b.dataset.word = b.textContent; b.classList.add('pausing'); look(b);
      // Read aloud it keeps one name: one that counts would be read every second.
      b.innerHTML = '<span aria-hidden="true"></span><span class="sronly">' + esc(b.dataset.word + '. ' + T('pause_name')) + '</span>';
    }
    if (p && !p.classList.contains('hold')) {
      p.classList.add('hold'); p.querySelectorAll('.pick:not(.tried)').forEach(x => x.setAttribute('aria-disabled', 'true'));
      if (line()) line().remove();
      const l = Object.assign(document.createElement('p'), { id: 'pause-line', className: 'pauseline', innerHTML: '<span></span>' }); look(l);
      // In a list the words about a choice stand right below it, and the countdown below
      // those. Otherwise it stands above all choices.
      const tried = (n.riddle && n.riddle.tried) || [], words = tried.length && p.querySelector('.outcome.at[data-of="' + CSS.escape(tried[tried.length - 1]) + '"]');
      if (words) words.after(l); else p.insertBefore(l, p.querySelector('.pick'));
    }
    if (changed) changed();
    if (!same) voice = setTimeout(say, 900);                                                // after what the wrong answer itself has to say
    tick(); clock = setInterval(tick, 200);
  }
  function tick() {
    if (!on()) return over();
    const s = left(), t = T('pause_in', { t: Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') });
    for (const e of [button(), line()]) {
      const w = e && e.querySelector('span'); if (!w || w.textContent === t) continue;
      w.textContent = t; if (ATRing.calm()) share(e);                                       // without movement the bar goes in steps
    }
  }
  function over() {
    clearInterval(clock); clearTimeout(voice); until = 0;
    const b = button(), p = choices(), l = line(); if (shown()) announce(T('pause_over'));
    if (b && b.classList.contains('pausing')) { b.classList.remove('pausing'); b.textContent = b.dataset.word; if (changed) changed(); }
    if (p && p.classList.contains('hold')) {
      p.classList.remove('hold'); p.querySelectorAll('.pick').forEach(x => x.removeAttribute('aria-disabled'));
      // The line keeps its place, or the choices would jump under a finger just now.
      if (l) { l.classList.add('over'); l.firstChild.textContent = T('pause_over'); }
    }
  }
  function nudge() {
    const e = line() || button(); if (!e || !on()) return;
    // Further down a long list, or on a page with a button of its own, the countdown may
    // be out of sight. Then a short message says how long.
    const r = e.getBoundingClientRect(), there = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!there || !e.contains(there)) { clearTimeout(voice); return toast(T('pause_say', { n: left() })); }
    e.classList.remove('no'); void e.offsetWidth; e.classList.add('no'); setTimeout(() => e.classList.remove('no'), 450);
    say();
  }
  return { set, on, nudge };
})();
