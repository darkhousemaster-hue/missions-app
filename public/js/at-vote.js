/* A verdict: a question without a right answer. The team has one vote, and
 * once it is cast every phone sees how the other teams decided.
 *
 * What the others said reaches the phone only after the team's own vote. With
 * fewer than five votes there are no numbers, only that they are among the first.
 *
 * A classic script, loaded after at-riddles.js. It adds one form to ATRiddles
 * and uses the player's helpers ($, esc, RUN ...) once something runs. */
'use strict';
ATRiddles.vote = (() => {
  const css = `
.voteq{margin:22px 0 14px;font:800 30px/1.06 var(--display);letter-spacing:.02em;text-transform:var(--caps,uppercase);text-wrap:balance}
.talkbody > .voteq:first-child{margin-top:4px}
.opts{display:grid;gap:10px;margin-bottom:6px}
.opt{position:relative;display:grid;grid-template-columns:auto minmax(0,1fr);gap:3px 14px;align-items:center;min-height:var(--tap,44px);padding:14px 16px 15px;border-radius:13px;background:var(--card);box-shadow:inset 0 0 0 1px var(--line);cursor:pointer;transition:background .2s var(--ease),box-shadow .2s var(--ease)}
.opt input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.opt .dot{width:24px;height:24px;border-radius:50%;box-shadow:inset 0 0 0 2px var(--ink2);transition:box-shadow .2s var(--ease)}
.opt b{min-width:0;font:700 20px/1.25 var(--body);overflow-wrap:anywhere}
.opt .t{grid-column:2;font:400 16px/1.45 var(--body);color:var(--ink2);text-wrap:pretty}
.opt.on{background:var(--card2);box-shadow:inset 0 0 0 2px var(--gold)}
.opt.on .dot{box-shadow:inset 0 0 0 7.5px var(--gold)}
.opt:focus-within:has(input:focus-visible){outline:2px solid var(--gold-hi);outline-offset:3px}
.votesay{margin:0 auto 9px;text-align:center;text-wrap:balance;font:500 14px/1.45 var(--body);color:var(--ink2)}
.votesay.bad{color:var(--warn)}
#b-vote[aria-disabled=true]{background:var(--card2);color:var(--ink2)}

/* What came of it: their own word large, the others as bars. */
.tally{margin:2px 0 26px}
.tally:focus{outline:none}
.tally .own{margin:0 0 4px;font:600 14px/1.4 var(--body);color:var(--ink2)}
.tally .word{margin:0 0 18px;font:800 40px/1 var(--display);letter-spacing:.02em;text-transform:var(--caps,uppercase);color:var(--gold);overflow-wrap:anywhere}
.tally .many{margin:0 0 14px;font:600 16px/1.45 var(--body);color:var(--ink)}
.tally ul{display:grid;gap:15px;list-style:none;margin:0;padding:0}
.tally li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:7px 14px;align-items:baseline;font:600 17px/1.3 var(--body);color:var(--ink)}
.tally li .p{font-variant-numeric:tabular-nums}
.tally .bar{grid-column:1/-1;height:14px;border-radius:7px;background:var(--card2);overflow:hidden}
.tally .bar i{display:block;height:100%;width:calc(var(--v) * 1%);min-width:4px;border-radius:7px;background:var(--ink2);transform-origin:0 50%;animation:attally .9s .15s var(--ease) both}
.tally li.me .bar i{background:var(--gold)}
@keyframes attally{from{transform:scaleX(0)}}
@media (max-height:600px){.voteq{font-size:25px;margin-top:16px}.tally .word{font-size:33px;margin-bottom:13px}}
@media (prefers-reduced-motion:reduce){.tally .bar i{animation:none}}
`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
  const chosen = new Map();                    // part id -> what this phone has picked, until it is cast
  let shown = 0;                               // the part whose result had a screen of its own
  const percent = v => { try { return new Intl.NumberFormat(RUN.run.lang, { style: 'percent' }).format(v / 100); } catch (e) { return v + ' %'; } };

  function tally(d) {
    const r = d.riddle, { mine, total, shares } = r.result, own = r.options.find(o => o.id === mine);
    return '<div class="tally" id="tally" tabindex="-1"><p class="own">' + esc(T('vote_yours')) + '</p><p class="word">' + esc(own ? own.label : '') + '</p>'
      + (shares ? '<p class="many" id="tally-h">' + esc(T('vote_teams', { n: total })) + '</p><ul aria-labelledby="tally-h">' + r.options.map(o => '<li' + (o.id === mine ? ' class="me"' : '') + ' style="--v:' + shares[o.id] + '"><span>' + esc(o.label)
          + (o.id === mine ? '<span class="sronly">, ' + esc(T('vote_yours')) + '</span>' : '') + '</span><span class="p">' + esc(percent(shares[o.id])) + '</span><span class="bar" aria-hidden="true"><i></i></span></li>').join('') + '</ul>'
        : '<p class="many">' + esc(T('vote_first')) + '</p>') + '</div>';
  }

  return {
    stay: () => true,
    body(n) {
      const r = n.riddle, at = chosen.get(n.id);
      return '<div class="talkbody">' + (r.question ? '<h3 class="voteq" id="vote-q">' + esc(r.question) + '</h3>' : '') + '<div class="opts" id="opts" role="radiogroup" ' + (r.question ? 'aria-labelledby="vote-q"' : 'aria-label="' + esc(T('vote_label')) + '"') + '>'
        + r.options.map(o => '<label class="opt' + (o.id === at ? ' on' : '') + '"><input type="radio" name="vote" data-vote="' + esc(o.id) + '" value="' + esc(o.id) + '"' + (o.id === at ? ' checked' : '') + '><span class="dot"></span><b>' + esc(o.label || String(r.options.indexOf(o) + 1)) + '</b>'
          + (o.text ? '<span class="t">' + esc(o.text) + '</span>' : '') + '</label>').join('') + '</div></div>';
    },
    foot: () => '<p class="votesay" id="vote-say" role="status"></p><button type="button" class="btn tap" id="b-vote">' + esc(T('vote_do')) + '</button>',

    wire(n, solve) {
      const box = $('#opts'), go = $('#b-vote'), say = $('#vote-say'); let busy = false;
      const tell = (t, bad) => { say.classList.toggle('bad', !!bad); if (say.textContent !== t) say.textContent = t; };
      const paint = () => { box.querySelectorAll('.opt').forEach(o => o.classList.toggle('on', o.firstElementChild.checked)); go.setAttribute('aria-disabled', String(!chosen.get(n.id))); };
      if (!n.riddle.options.some(o => o.id === chosen.get(n.id))) chosen.delete(n.id);
      box.onchange = e => { chosen.set(n.id, e.target.value); tell(T('vote_once')); paint(); };
      go.onclick = async () => {
        if (busy) return; const v = chosen.get(n.id);
        if (!v) { tell(T('vote_pick'), true); return box.querySelector('input').focus(); }
        busy = true; go.disabled = true;
        // Unknown there: the question was changed while it was open here.
        await solve({ vote: v }, { wrong: async () => { chosen.delete(n.id); await load().catch(() => {}); renderPlay(); }, right: async () => { chosen.delete(n.id); } });
        busy = false; if (go.isConnected) go.disabled = false;
      };
      paint(); tell(T('vote_once'));
    },

    // The result stands above the arrival text. Only when the part also hands
    // over an object, which has a screen of its own, it comes first and alone.
    above: d => d.riddle && d.riddle.result && shown !== d.id ? tally(d) : '',
    end(d, then) {
      if (!ATRing.fresh().length) return then();
      $('#play-body').innerHTML = '<div class="talkbody">' + tally(d) + '</div>'; $('#play-foot').innerHTML = '<button type="button" class="btn tap" id="b-go">' + esc(T('go_on')) + '</button>';
      shown = d.id; $('#b-go').onclick = then; $('#tally').focus({ preventScroll: true });
    },
  };
})();
