/* Points of a trail, in the studio: the page "Punkte" of the trail's settings, with
 * what hints and wrong tries cost, the titles a team can earn, and the list of the
 * teams that got to the end.
 *
 * A classic script, loaded after at-studio-sound.js, whose lists it looks like, and
 * before at-studio-trail.js, which holds the draft. The list of the teams is no part
 * of the draft: whoever is taken off it is off at once. */
'use strict';
const PointsPage = (() => {
  const css = `
.pct{display:grid;grid-template-columns:minmax(0,1fr) 62px 12px;gap:0 8px;align-items:center;min-height:46px}
.pct + .pct{border-top:1px solid var(--line-soft)}
.pct .nm{display:flex;align-items:center;min-width:0;font:500 13px/1.3 var(--body);color:var(--ink)}
.pct .nm label{padding:7px 0;cursor:pointer}
.pct .tipdot{position:relative;flex:0 0 auto;width:16px;height:16px}
.pct .tipdot::after{content:'';position:absolute;inset:-7px}
.pct .inp{padding:8px 6px;text-align:center;font-variant-numeric:tabular-nums}
.pct .u{font:400 13px/1 var(--body);color:var(--ink-2)}
.pct .err{grid-column:1/-1;margin:0 0 10px;color:oklch(0.760 0.140 22)}
.pct .err:empty{display:none}
.pb .pct{min-height:40px;margin-bottom:12px}
#pt-sum{margin:0 0 20px}
#pt-teams .lookpart{margin-top:24px}
.teams{list-style:none;margin:0 0 9px;padding:0}
.teams li{display:grid;grid-template-columns:22px minmax(0,1fr) auto 30px;gap:0 9px;align-items:center;min-height:46px;padding:6px 0}
.teams li + li{border-top:1px solid var(--line-soft)}
.teams .pl,.teams .pt{font:600 12px/1 var(--mono);font-variant-numeric:tabular-nums;color:var(--ink-2)}
.teams .pl{text-align:right}
.teams .pt b{font-weight:600;color:var(--ink)}
.teams .c b{display:block;font:600 13px/1.3 var(--body);color:var(--ink);overflow-wrap:anywhere}
.teams .c b.none{font-weight:400;font-style:italic;color:var(--ink-2)}
.teams .c span{display:block;font:400 11.5px/1.35 var(--body);color:var(--ink-2)}
.teams .x{display:grid;place-items:center;width:30px;height:30px;border-radius:var(--r-sm);color:var(--ink-2)}
.teams .x:hover{color:var(--ink);background:var(--surface)}
.teams .x svg{width:15px;height:15px;stroke:currentColor;stroke-width:1.8;fill:none;stroke-linecap:round;stroke-linejoin:round}
`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));

  const COSTS = [['hint', 'Ein Hinweis'], ['solution', 'Der Hinweis mit der Lösung'], ['wrong', 'Ein falscher Versuch']], STAYS = [['least', 'Gelöst, mindestens'], ['skip', 'Übersprungen oder mit Code']];
  const none = () => ({ on: false, hint: 20, solution: 60, wrong: 10, skip: 0, least: 10, board: true, titles: [] });
  const of = d => d.scoring || none();
  let use = null, openFrom = -1, all = false, there = 0;       // the draft's hands, the title that is open, whether the list shows everybody, and how many are on it
  const change = fn => use.change(d => { const s = of(d); fn(s); d.scoring = s.on || TRAIL.scoring || s.titles.length ? s : null; });
  const word = o => (o || {})[L1()] || '', ink = 'style="color:var(--ink-2)"';
  // A whole number from 0 to 100, or NaN while it is none.
  const percent = v => /^\d{1,3}$/.test(v.trim()) && Number(v) <= 100 ? Number(v) : NaN;

  const row = (id, label, tip) => '<div class="pct"><span class="nm"><label for="' + id + '">' + label + '</label>' + tipdot(tip) + '</span><input class="inp" id="' + id + '" inputmode="numeric" maxlength="3" autocomplete="off" aria-describedby="' + id + '-e"><span class="u" aria-hidden="true">%</span><p class="hint err" id="' + id + '-e" role="alert"></p></div>';
  const part = (id, label, tip, inner) => '<div class="lookpart" role="group" aria-labelledby="' + id + '"><div class="lookhead"><span class="lab" id="' + id + '">' + label + '</span>' + (tip ? tipdot(tip) : '') + '</div>' + inner + '</div>';
  const html = () => '<div class="tickline"><label><input type="checkbox" id="pt-on">Rätsel geben Punkte</label>' + tipdot('pt-on') + '</div><p class="hint" id="pt-sum" role="status" ' + ink + '></p>'
    + '<div id="pt-more">' + part('pt-c', 'Was Punkte kostet', '', COSTS.map(([k, t]) => row('pt-' + k, t, 'pt-' + k)).join('')) + part('pt-s', 'Was bleibt', '', STAYS.map(([k, t]) => row('pt-' + k, t, 'pt-' + k)).join('') + '<p class="hint" id="pt-eg" ' + ink + '></p>')
      + part('pt-t', 'Titel am Ende', 'pt-titles', '<div id="pt-list"></div>')
      + '<div class="tickline"><label><input type="checkbox" id="pt-board">Am Ende die Rangliste zeigen</label>' + tipdot('pt-board') + '</div></div>'
    + '<div id="pt-teams"></div><p class="hint err" id="pt-e" role="alert"></p>';

  // Two hands on one number: what is no number, or not allowed, is said and not
  // taken over, and what was there comes back when the field is left.
  function number(inp, get, set, wrong) {
    const e = $('#' + inp.id + '-e'), err = t => { e.textContent = t || ''; if (t) inp.setAttribute('aria-invalid', 'true'); else inp.removeAttribute('aria-invalid'); };
    inp.value = get();
    inp.oninput = () => { const v = percent(inp.value), why = Number.isNaN(v) ? 'Eine ganze Zahl von 0 bis 100.' : wrong ? wrong(v) : ''; err(why); if (!why) set(v); };
    inp.onblur = () => { if (inp.hasAttribute('aria-invalid')) { err(''); inp.value = get(); } };
  }

  // ── The titles ─────────────────────────────────────────────────────────────
  const chevron = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg>', titleOf = from => of(use.current()).titles.find(t => t.from === from);
  const body = t => '<div class="pb" id="pt-b">' + row('pt-from', 'Ab so viel der Punkte', 'pt-from') + toolField('Titel' + use.lang(), 'pt-title', word(t.title), { max: 80, tip: 'pt-title' }) + toolField('Text' + use.lang(), 'pt-text', word(t.text), { max: 600, tip: 'pt-text', area: true })
    + '<div class="sndbtns"><button type="button" class="btn" data-p="drop">Titel löschen</button></div></div>';
  // Drawn anew when one comes, goes or opens, not while somebody types.
  function draw(focus) {
    const ts = [...of(use.current()).titles].sort((a, b) => a.from - b.from), box = $('#pt-list');
    box.innerHTML = (ts.length ? '<ul class="pieces">' + ts.map(t => '<li class="piece" data-from="' + t.from + '"><div class="head"><button type="button" class="ph" data-p="open" aria-expanded="' + (t.from === openFrom) + '"' + (t.from === openFrom ? ' aria-controls="pt-b"' : '') + '><span class="c"><b></b><span></span></span>' + chevron + '</button></div>' + (t.from === openFrom ? body(t) : '') + '</li>').join('') + '</ul>'
      : '<p class="hint" style="margin:0 0 9px;color:var(--ink-2)">Noch kein Titel. Am Ende steht dann „Geschafft“.</p>')
      + (ts.length < 12 ? '<button type="button" class="btn sndadd" data-p="add"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5.5v13M5.5 12h13"/></svg>Titel hinzufügen</button>' : '') + (ts.length ? use.others() : '');
    box.querySelectorAll('[data-p=open]').forEach(b => { const from = Number(b.closest('.piece').dataset.from); b.onclick = () => { openFrom = openFrom === from ? -1 : from; draw('[data-from="' + from + '"] [data-p=open]'); }; });
    const add = box.querySelector('[data-p=add]'), li = box.querySelector('.piece:has(.pb)');
    if (add) add.onclick = () => {
      const taken = ts.map(t => t.from), from = [0, 50, 80, 95, ...Array.from({ length: 101 }, (_, i) => i)].find(n => !taken.includes(n));
      openFrom = from; change(s => { s.titles.push({ from, title: {}, text: {} }); s.titles.sort((a, b) => a.from - b.from); }); draw('#pt-title');
    };
    if (li) wireTitle(li);
    paint();
    const e = focus && document.querySelector('#panel ' + focus); if (e) e.focus();
  }
  function wireTitle(li) {
    const set = fn => change(s => { const t = s.titles.find(x => x.from === openFrom); if (t) fn(t); });
    number($('#pt-from'), () => openFrom, v => { set(t => { t.from = v; }); openFrom = v; li.dataset.from = v; paint(); }, v => v !== openFrom && titleOf(v) ? 'Ab ' + v + ' Prozent gibt es schon einen Titel.' : '');
    $('#pt-title').oninput = e => set(t => { t.title = setWord(t.title, L1(), e.target.value); });
    $('#pt-text').oninput = e => set(t => { t.text = setWord(t.text, L1(), e.target.value); });
    li.querySelector('[data-p=drop]').onclick = async () => {
      const t = titleOf(openFrom), named = word(t.title); if ((named || word(t.text)) && !await uiConfirm((named ? '„' + named + '“' : 'Diesen Titel') + ' löschen?', { ok: 'Löschen' })) return;
      change(s => { s.titles = s.titles.filter(x => x.from !== openFrom); }); openFrom = -1; draw('[data-p=add]');
    };
  }

  // ── The teams at the end ───────────────────────────────────────────────────
  const SHOWN = 10, when = ms => new Date(ms).toLocaleString('de-CH', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }), nameOf = t => t.name || 'Team ohne Namen';
  const oops = t => { const p = $('#pt-e'); if (p) p.textContent = t || ''; };
  async function teams(focus, said) {
    const id = TRAIL.id, r = await api('GET', '/trails/' + id + '/results').catch(() => null), box = $('#pt-teams'); if (!box || TRAIL.id !== id) return;
    if (!r || !r.results) return oops('Die Rangliste lässt sich gerade nicht laden.');
    oops(''); const list = all ? r.results : r.results.slice(0, SHOWN); there = r.total; paint();
    box.innerHTML = part('pt-r', 'Teams am Ziel', 'pt-results', (list.length ? '<ol class="teams">' + list.map(t => '<li data-team="' + esc(t.id) + '"><span class="pl">' + t.place + '</span><span class="c"><b' + (t.name ? '' : ' class="none"') + '>' + esc(nameOf(t)) + '</b><span>' + esc(when(t.at)) + '</span></span>'
        + '<span class="pt"><b>' + t.points + '</b> / ' + t.max + '</span><button type="button" class="x" aria-label="' + esc(nameOf(t)) + ', Platz ' + t.place + ': von der Liste nehmen" title="Von der Liste nehmen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></li>').join('') + '</ol>'
      : '<p class="hint" style="margin:0;color:var(--ink-2)">Noch keines. Testläufe mit dem Testcode zählen nicht mit.</p>')
      + '<p class="hint" id="pt-said" role="status" ' + ink + '></p>' + (r.results.length ? '<div class="sndbtns">' + (r.results.length > list.length ? '<button type="button" class="btn" data-p="all">Alle ' + r.results.length + ' zeigen</button>' : '') + '<button type="button" class="btn" data-p="empty">Liste leeren</button></div>' : ''));
    const gone = async (path, words) => { const x = await api('DELETE', '/trails/' + id + '/results' + path).catch(() => null); if (!x || !(x.success || x.error)) return oops('Das hat nicht geklappt. Bitte nochmals versuchen.'); await teams('#pt-r', words); };
    box.querySelectorAll('.teams .x').forEach((b, i) => { b.onclick = async () => {
      const t = list[i]; if (!await uiConfirm('„' + nameOf(t) + '“ von der Rangliste nehmen? Andere Teams sehen es dort nicht mehr. Sein eigenes Ergebnis behält es.', { ok: 'Von der Liste nehmen' })) return;
      await gone('/' + encodeURIComponent(t.id), '„' + nameOf(t) + '“ steht nicht mehr auf der Liste.');
    }; });
    const more = box.querySelector('[data-p=all]'), empty = box.querySelector('[data-p=empty]');
    if (more) more.onclick = () => { all = true; teams('.teams li:nth-child(' + (SHOWN + 1) + ') .x'); };
    if (empty) empty.onclick = async () => { if (await uiConfirm((r.total === 1 ? 'Das eine Team' : 'Alle ' + r.total + ' Teams') + ' von der Rangliste nehmen? Sie beginnt danach neu. Ihr eigenes Ergebnis behalten die Teams.', { ok: 'Liste leeren' })) await gone('', 'Die Liste ist leer.'); };
    if (said) $('#pt-said').textContent = said;
    const e = focus && box.querySelector(focus); if (e) { if (e.id === 'pt-r') e.tabIndex = -1; e.focus(); }
  }

  // ── What follows from the draft ────────────────────────────────────────────
  function paint() {
    const s = of(use.current()); if (!$('#pt-on')) return;
    const give = NODES.filter(n => n.points > 0), sum = give.reduce((a, n) => a + n.points, 0);
    $('#pt-on').checked = s.on; $('#pt-more').hidden = !s.on; $('#pt-board').checked = s.board; $('#pt-teams').hidden = !s.on && !there;
    const says = !s.on ? 'Aus: Das Team sieht keine Punkte, und die Hinweise öffnen sich von selbst.' : !give.length ? 'Noch gibt kein Baustein Punkte. Tragt sie beim Baustein unter „Rätsel“ ein.' : plural(give.length, 'Baustein gibt', 'Bausteine geben') + ' Punkte, zusammen ' + sum + '.';
    if ($('#pt-sum').textContent !== says) $('#pt-sum').textContent = says;
    $('#pt-eg').textContent = 'Zum Beispiel: Ein Rätsel mit 100 Punkten gibt nach einem Hinweis und drei falschen Versuchen noch ' + Math.max(s.least, 100 - s.hint - 2 * s.wrong) + '.';
    document.querySelectorAll('#pt-list .piece').forEach(li => { const t = s.titles.find(x => x.from === Number(li.dataset.from)); if (!t) return; li.querySelector('.ph b').textContent = word(t.title) || 'Noch ohne Titel'; li.querySelector('.ph .c span').textContent = 'Ab ' + t.from + ' % der Punkte'; });
  }
  function wire(hands) {
    use = hands; all = false; there = 0; if (!titleOf(openFrom)) openFrom = -1;
    $('#pt-on').onchange = e => change(s => { s.on = e.target.checked; });
    $('#pt-board').onchange = e => change(s => { s.board = e.target.checked; });
    for (const [k] of [...COSTS, ...STAYS]) number($('#pt-' + k), () => of(use.current())[k], v => change(s => { s[k] = v; }));
    draw(); teams();
  }
  return { html, wire, paint };
})();
