/* The trail as a whole in the studio: what it is called, how it begins, what it
 * looks like, what it sounds like (at-studio-sound.js), what its riddles give
 * (at-studio-points.js) and the AI that builds on it (at-studio-ai.js). It stands in
 * the inspector whenever no part is selected.
 *
 * A classic script, loaded after at-studio-tools.js and at-theme.js. It uses the
 * studio's helpers ($, esc, api, tipdot, toolField, setWord, TRAIL ...) once
 * something runs.
 *
 * What is changed here is a draft until it is saved. It waits while a part is
 * being edited, and a dot on the button in the top bar says that it is there. */
'use strict';
const TrailPanel = (() => {
  const css = `
.btn.gear{position:relative}
.btn.gear[data-draft]::after{content:'';position:absolute;right:-3px;top:-3px;width:9px;height:9px;border-radius:50%;background:var(--accent-hi);box-shadow:0 0 0 2px var(--bg-sunk)}
.trailfoot{flex-wrap:wrap}
.trailfoot .btn{min-height:36px}
.trailfoot .btn.primary{background:var(--accent-deep)}
.trailfoot .btn.primary:hover:not([aria-disabled=true]){background:oklch(0.520 0.162 41)}
.trailfoot .btn[aria-disabled=true]{opacity:.5;cursor:default}
.trailfoot p{flex:1 0 100%;margin:0 0 2px;font:500 12px/1.4 var(--body);color:var(--ink-2)}
.trailfoot p.bad{color:oklch(0.760 0.140 22)}
.trailfoot p:empty{display:none}

/* What the team will see, always in sight while something is being changed. */
.pvbox{position:sticky;top:-15px;z-index:3;margin:-15px -14px 16px;padding:15px 14px 13px;background:var(--bg-sunk);border-bottom:1px solid var(--line-soft)}
.pvbox.calm{position:static;margin:4px 0 0;padding:0;border:0;background:none}
.dthumb.coloured{background:radial-gradient(125% 62% at 50% -5%,var(--bg2) 0%,var(--bg) 64%) var(--bg)}
.pvring{border-radius:15px;overflow:hidden;box-shadow:0 0 0 1px var(--line)}
/* What the keyboard reaches stops below it, not behind it. */
@media (min-height:741px){.panel:has(.pvbox:not(.calm)){scroll-padding:var(--pv-h,280px) 0 20px}}
@media (max-height:740px){.pvbox{position:static}}

.lookhead{display:flex;align-items:center;margin-bottom:9px}
.lookhead .lab{font:600 11px/1.2 var(--body);letter-spacing:.06em;text-transform:uppercase;color:var(--ink-2)}
.lookhead .tipdot{position:relative;width:16px;height:16px}
.lookhead .tipdot::after{content:'';position:absolute;inset:-7px}
.lookpart{margin:0 0 20px}
.looks{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px 9px}
.look{position:relative;display:block;cursor:pointer}
.look input,.fontpick input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.look .face{display:flex;align-items:flex-end;justify-content:space-between;height:58px;padding:0 11px 9px;border-radius:10px;background:radial-gradient(130% 120% at 50% -24%,var(--lk-b),var(--lk-a) 80%);
  color:var(--lk-i);box-shadow:inset 0 0 0 1px oklch(1 0 0 / .09);transition:box-shadow .16s var(--ease)}
.look .face b{font:800 28px/.8 var(--lk-f);font-weight:800}
.look .face i{width:24px;height:9px;border-radius:5px;background:var(--lk-c)}
.look .nm{display:block;margin-top:7px;font:500 12px/1.25 var(--body);color:var(--ink-2)}
.look:hover .nm{color:var(--ink)}
.look.on .face{box-shadow:0 0 0 2px var(--bg-sunk),0 0 0 4px var(--accent-hi)}
.look.on .nm{color:var(--ink);font-weight:600}
.look:focus-within:has(input:focus-visible) .face{outline:2px solid var(--ink);outline-offset:5px}

.cr{display:grid;grid-template-columns:36px minmax(0,1fr) 86px 30px;gap:0 10px;align-items:center;min-height:46px}
.cr + .cr{border-top:1px solid var(--line-soft)}
.cr input[type=color]{-webkit-appearance:none;appearance:none;width:36px;height:32px;padding:0;border:0;border-radius:8px;color:transparent;cursor:pointer;box-shadow:0 0 0 1px var(--ink-3)}
.cr input[type=color]::-webkit-color-swatch-wrapper{padding:0}
.cr input[type=color]::-webkit-color-swatch{border:0;border-radius:8px}
.cr input[type=color]::-moz-color-swatch{border:0;border-radius:8px}
.cr input[type=color]:focus-visible{outline:2px solid var(--accent-hi);outline-offset:3px}
.cr .nm{display:flex;align-items:center;min-width:0;font:500 13px/1.3 var(--body);color:var(--ink)}
.cr .nm label{cursor:pointer;padding:7px 0}
.cr .tipdot{position:relative;flex:0 0 auto;width:16px;height:16px}
.cr .tipdot::after{content:'';position:absolute;inset:-7px}
.cr .inp{padding:8px 8px;font:500 12px/1.2 var(--mono);text-align:center}
.cr:not(.own) .inp{color:var(--ink-2)}
.cr .x{display:grid;place-items:center;width:30px;height:30px;border-radius:var(--r-sm);color:var(--ink-2)}
.cr .x:hover{color:var(--ink);background:var(--surface)}
.cr .x svg{width:16px;height:16px;stroke:currentColor;stroke-width:1.8;fill:none;stroke-linecap:round;stroke-linejoin:round}
.cr:not(.own) .x{visibility:hidden}
.cr .err{grid-column:1/-1;margin:0 0 10px;color:oklch(0.760 0.140 22)}
.cr .err .btn{margin:7px 0 0;min-height:30px;color:var(--ink)}
.cr .err .btn{display:block}

.fontpicks{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.fontpick{position:relative;display:flex;align-items:center;min-height:46px;padding:4px 12px;border-radius:var(--r-md);background:var(--surface);box-shadow:inset 0 0 0 1px var(--line);color:var(--ink-2);cursor:pointer}
.fontpick span{font:700 18px/1.15 var(--f);overflow-wrap:anywhere}
.fontpick:hover{color:var(--ink)}
.fontpick.on{color:var(--ink);background:var(--accent-sunk);box-shadow:inset 0 0 0 2px var(--accent-hi)}
.fontpick:focus-within:has(input:focus-visible){outline:2px solid var(--ink);outline-offset:2px}
.langpicks{display:flex;flex-wrap:wrap;gap:8px}
.langpick{position:relative;display:flex;align-items:center;gap:8px;min-height:36px;padding:0 13px 0 10px;border-radius:18px;background:var(--surface);box-shadow:inset 0 0 0 1px var(--line);font:500 13px/1 var(--body);color:var(--ink-2);cursor:pointer}
.langpick input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.langpick svg{flex:0 0 auto;width:14px;height:14px;stroke:currentColor;stroke-width:2.2;fill:none;stroke-linecap:round;stroke-linejoin:round}
.langpick .no{display:block}.langpick .yes{display:none}
.langpick:hover{color:var(--ink)}
.langpick.on{color:var(--ink);background:var(--accent-sunk);box-shadow:inset 0 0 0 1.5px var(--accent-hi)}
.langpick.on .no{display:none}.langpick.on .yes{display:block}
.langpick.main,.langpick.main input{cursor:default}
.langpick i{margin-left:3px;font-style:normal;font-weight:400;color:var(--ink-2)}
.langpick:focus-within:has(input:focus-visible){outline:2px solid var(--ink);outline-offset:2px}
@media (prefers-reduced-motion:reduce){.look .face{transition:none}}
`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));

  // ── What there is to choose ────────────────────────────────────────────────
  const LOOKS = [
    ['Wie bisher', {}],
    ['Petrol', { bg: '#062c31', bg2: '#0a454b', card: '#0b4249', line: '#2b686d', ink: '#f6f0e0', ink2: '#c3d4cd', accent: '#f3cf3f', accent_ink: '#0e282a', display: 'grenze-gotisch', body: 'alegreya-sans', upper: false }],
    ['Wald', { bg: '#0f2118', bg2: '#21452f', card: '#193323', line: '#3f6850', ink: '#f4efe0', ink2: '#c6d1bf', accent: '#f0a868', accent_ink: '#25140a', body: 'alegreya-sans' }],
    ['Krimi', { bg: '#151112', bg2: '#33262a', card: '#241c1e', line: '#51424a', ink: '#f6f0ee', ink2: '#cdbfc0', accent: '#ff8375', accent_ink: '#2b0b08' }],
    ['Pergament', { bg: '#f2e8d2', bg2: '#fbf5e6', card: '#fcf8ee', line: '#c9b78f', ink: '#2c2016', ink2: '#5b4a35', accent: '#8f2d17', accent_ink: '#fff7ea', display: 'grenze-gotisch', body: 'alegreya-sans', upper: false }],
    ['Nebel', { bg: '#dfe7ea', bg2: '#f2f6f7', card: '#f7fafa', line: '#a3b7be', ink: '#13262d', ink2: '#3d545d', accent: '#0b5872', accent_ink: '#f1fafd' }],
  ];
  const COLOURS = [
    ['Flächen', [['bg', 'Hintergrund'], ['bg2', 'Schein von oben'], ['card', 'Karten'], ['line', 'Linien']]],
    ['Text', [['ink', 'Titel'], ['ink2', 'Lauftext']]],
    ['Knöpfe und Akzente', [['accent', 'Akzent'], ['accent_ink', 'Schrift auf Knöpfen']]],
  ];
  const NAME = Object.fromEntries(COLOURS.flatMap(g => g[1]));
  const tipOf = k => 'th-' + k.replace('_', '-');
  // A display face is no good for reading, so it is only offered for headings.
  const FACES = { display: ['big-shoulders', 'grenze-gotisch', 'inter', 'alegreya-sans'], body: ['inter', 'alegreya-sans'] }, USUAL = { display: 'big-shoulders', body: 'inter' };

  // ── The draft ──────────────────────────────────────────────────────────────
  const KEYS = ['name', 'city', 'langs', 'intro', 'theme', 'sound', 'scoring'], drafts = new Map(), begun = new Map();       // trail id -> what is changed and not saved, and the trail as it was when that began
  const copy = o => JSON.parse(JSON.stringify(o));
  const flat = v => v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => k + ':' + flat(v[k])).join() + '}' : JSON.stringify(v);
  const same = (a, b) => flat(a) === flat(b);
  const stored = () => copy({ name: TRAIL.name || '', city: TRAIL.city || '', langs: TRAIL.langs && TRAIL.langs.length ? TRAIL.langs : ['de'], intro: TRAIL.intro || {}, theme: TRAIL.theme || {}, sound: TRAIL.sound || null, scoring: TRAIL.scoring || null });
  const current = () => copy(drafts.get(TRAIL.id) || stored());
  function change(fn) {
    const d = current(); fn(d);
    if (!drafts.has(TRAIL.id)) begun.set(TRAIL.id, { was: stored(), ai_at: TRAIL.ai_at || 0 });
    if (same(d, stored())) drafts.delete(TRAIL.id); else drafts.set(TRAIL.id, d);
    paint();
  }
  // The trail was read again while something waits here to be saved. What nobody has
  // changed by hand is as it is now, or saving would bring back how it was. Only if an
  // AI has changed the very same thing does saving ask.
  function merge() {
    const d = drafts.get(TRAIL.id), b = begun.get(TRAIL.id), now = stored(); if (!d) return;
    for (const k of KEYS) if (same(d[k], b.was[k])) d[k] = copy(now[k]); else if (!same(b.was[k], now[k])) b.clash = true;
    b.was = now; if (!b.clash) b.ai_at = TRAIL.ai_at || 0;
    if (same(d, now)) drafts.delete(TRAIL.id);
  }
  addEventListener('beforeunload', e => { if (drafts.size) { e.preventDefault(); e.returnValue = ''; } });

  // A text of the welcome: one string, or one for each language.
  const word = v => typeof v === 'string' ? v : (v || {})[L1()] || '';
  const many = () => (TRAIL.langs || []).length > 1;
  const putWord = (old, v) => old && typeof old === 'object' ? setWord(old, L1(), v) : many() ? setWord({}, L1(), v) : v;

  // ── What can not be read, and a way out ────────────────────────────────────
  const troubles = d => { const by = {}; for (const p of ATTheme.problems(d.theme)) (by[p.text] = by[p.text] || []).push(p); return by; };
  // The nearest colour of the same kind that can be read on all it stands on.
  function legible(theme, key) {
    const c = Object.assign({}, ATTheme.BASE, theme), on = ATTheme.PAIRS.filter(p => p[0] === key).map(p => c[p[1]]);
    for (let s = 0.02; s <= 1.001; s += 0.02) for (const to of ['#ffffff', '#000000']) { const x = ATTheme.mix(c[key], to, Math.min(1, s)); if (on.every(g => ATTheme.contrast(x, g) >= 4.5)) return x; }
    return null;
  }

  // ── The phone, drawn with the player's own styles ──────────────────────────
  let sheet = null;
  const playerCss = () => sheet || (sheet = fetch('/at-play.html').then(r => r.text()).then(t => (/<style>([\s\S]*?)<\/style>/.exec(t) || ['', ''])[1]
    .replace(':root{', ':host{').replace(/html,body\{[^}]*\}/, '').replace(/(^|\n)body\{/, '$1.pv{')).catch(() => { sheet = null; return ''; }));
  const PV = `
:host{display:block;position:relative;overflow:hidden}
.pv{position:absolute;left:0;top:0;width:390px;transform-origin:0 0}
.pv .sky{position:absolute;height:520px}
.pv .view{display:flex;padding:18px 20px 19px;overflow:visible}
.pv .topbar{padding-bottom:13px}
.pv h1{font-size:31px}
.pv .story{margin-bottom:12px}
.pv .cut{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.pv .foot{padding-top:15px;margin-top:0}
.pv .mid{flex:none}
`;
  const lines = t => t.replace(/\s+/g, ' ').trim();
  function page(kind, d) {
    if (kind === 'intro') {
      return '<div class="view"><div class="mid">' + (word(d.intro.hook_label) ? '<div class="lbl">' + esc(word(d.intro.hook_label)) + '</div>' : '') + '<h1>' + esc(word(d.intro.hook_title)) + '</h1><p class="story">' + esc(word(d.intro.hook)) + '</p></div>'
        + '<div class="foot"><div class="btn">Weiter</div><div class="dots"><i class="on"></i><i></i><i></i></div></div></div>';
    }
    const n = NODES.find(x => tx(x.task)), icon = p => '<svg viewBox="0 0 24 24">' + p + '</svg>';
    return '<div class="view"><div class="topbar"><div class="t"><b>Rätsel</b><span>' + esc((n && tx(n.title)) || 'Das alte Tor') + '</span></div><div class="prog"><i class="on"></i><i class="on"></i><i></i><i></i><i></i></div>'
      + '<span class="icobtn">' + icon('<circle cx="12" cy="12" r="9"/><path d="M9.3 9.3a2.8 2.8 0 1 1 3.7 2.6c-.6.2-1 .8-1 1.5v.3"/><path d="M12 17.2v.2"/>') + '</span></div>'
      + '<h1>' + esc(word(d.intro.title) || d.name || 'Euer Trail') + '</h1><p class="story cut">' + esc(lines((n && tx(n.task)) || 'Ihr steht vor einem alten Tor. Jemand hat hier etwas für euch zurückgelassen.')) + '</p>'
      + '<div class="finds"><div class="find"><span class="ic">' + icon('<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h5"/>') + '</span><span class="c"><b>Ein alter Brief</b><span>Brief</span></span></div></div>'
      + '<div class="foot"><div class="btn">Weiter</div></div></div>';
  }
  function draw(kind) {
    const host = $('#tr-pv'); if (!host) return;
    playerCss().then(css => {
      if (!host.isConnected) return;
      const root = host.shadowRoot || host.attachShadow({ mode: 'open' }), d = current();
      root.innerHTML = '<style>' + css + PV + '</style><div class="pv"><span class="sky"></span>' + page(kind, d) + '</div>';
      const fit = () => { const pv = root.querySelector('.pv'); if (!pv || !host.clientWidth) return; const s = host.clientWidth / 390; pv.style.transform = 'scale(' + s + ')'; host.style.height = Math.round(pv.offsetHeight * s) + 'px'; $('#panel').style.setProperty('--pv-h', host.closest('.pvbox').offsetHeight + 12 + 'px'); };
      ATTheme.apply(d.theme, host).then(fit); fit();
    });
  }
  const pvBox = (label, calm) => '<div class="pvbox' + (calm ? ' calm' : '') + '" role="img" aria-label="' + label + '"><div class="pvring"><div id="tr-pv"></div></div></div>';

  // ── The pages ──────────────────────────────────────────────────────────────
  const TABS = [['general', 'Allgemein'], ['intro', 'Einstieg'], ['look', 'Aussehen'], ['sound', 'Ton'], ['points', 'Punkte'], ['ai', 'KI']];
  let tab = 'general';
  const lang = () => many() ? ' · ' + L1().toUpperCase() : '';
  const others = () => many() ? '<p class="hint" style="color:var(--ink-2)">Die anderen Sprachen (' + TRAIL.langs.slice(1).map(l => l.toUpperCase()).join(', ') + ') kommen mit der Trail-Datei und bleiben, wie sie sind.</p>' : '';
  const PAGES = {
    sound: SoundPage.html, points: PointsPage.html, ai: AiPage.html,
    general(d) {
      return toolField('Name', 'tr-name', d.name, { max: 120, tip: 'tr-name' }) + '<p class="hint err" id="tr-name-e" style="margin:-8px 0 14px"></p>'
        + '<div class="fld"><label class="lab" for="tr-city">Stadt</label>' + tipdot('tr-city') + '<input class="inp" id="tr-city" list="tr-cities" maxlength="80" value="' + esc(d.city) + '"><datalist id="tr-cities">'
        + Object.keys(CITIES).map(c => '<option value="' + esc(c) + '">').join('') + '</datalist></div>'
        + '<div class="lookpart"><div class="lookhead"><span class="lab" id="tr-langs-l">Sprachen</span>' + tipdot('tr-langs') + '</div><div class="langpicks" role="group" aria-labelledby="tr-langs-l" aria-describedby="tr-langs-h">'
        + Object.keys(LANG_NAME).map(l => '<label class="langpick"><input type="checkbox" data-lang="' + l + '"><svg class="no" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><svg class="yes" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.6 4.6L19 7.4"/></svg><span>' + LANG_NAME[l] + (l === d.langs[0] ? ' <i>Hauptsprache</i>' : '') + '</span></label>').join('')
        + '</div><p class="hint" id="tr-langs-h" role="status" style="color:var(--ink-2);margin-top:9px"></p></div>';
    },
    intro(d) {
      const i = d.intro;
      return toolField('Titel für das Team' + lang(), 'tr-title', word(i.title), { max: 120, tip: 'tr-title', hint: 'Leer heisst: „' + (d.name || TRAIL.name) + '“.' })
        + toolField('Zeile darüber' + lang(), 'tr-hook-label', word(i.hook_label), { max: 60, tip: 'tr-hook-label' })
        + toolField('Überschrift' + lang(), 'tr-hook-title', word(i.hook_title), { max: 160, tip: 'tr-hook-title' })
        + toolField('Text' + lang(), 'tr-hook', word(i.hook), { max: 6000, tip: 'tr-hook', area: true }) + others()
        + '<div id="tr-first"></div>';
    },
    look(d) {
      const c = Object.assign({}, ATTheme.BASE, d.theme);
      const tile = ([name, t], i) => { const x = Object.assign({}, ATTheme.BASE, t); return '<label class="look" style="--lk-a:' + x.bg + ';--lk-b:' + x.bg2 + ';--lk-c:' + x.accent + ';--lk-i:' + x.ink + ';--lk-f:' + ATTheme.FONTS[x.display || USUAL.display].css.replace(/"/g, "'") + '">'
        + '<input type="radio" name="tr-look" value="' + i + '"><span class="face" aria-hidden="true"><b>Aa</b><i></i></span><span class="nm">' + name + '</span></label>'; };
      const row = ([k, label]) => '<div class="cr" data-colour="' + k + '"><input type="color" id="th-' + k + '" value="' + c[k] + '" aria-describedby="th-' + k + '-e"><span class="nm"><label for="th-' + k + '">' + label + '</label>' + tipdot(tipOf(k)) + '</span>'
        + '<input class="inp" id="th-' + k + '-x" value="' + c[k] + '" maxlength="7" spellcheck="false" autocomplete="off" aria-label="' + label + ', Farbwert" aria-describedby="th-' + k + '-e">'
        + '<button type="button" class="x" data-reset="' + k + '" aria-label="' + label + ' zurücksetzen" title="Zurücksetzen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5v5h5"/><path d="M5.6 10A7.5 7.5 0 1 1 5 14.5"/></svg></button>'
        + '<p class="hint err" id="th-' + k + '-e"></p></div>';
      const face = (which, f) => '<label class="fontpick" style="--f:' + ATTheme.FONTS[f].css.replace(/"/g, "'") + '"><input type="radio" name="th-' + which + '" value="' + f + '"><span>' + ATTheme.FONTS[f].name + '</span></label>';
      const faces = (which, label) => { const list = FACES[which].concat(d.theme[which] && !FACES[which].includes(d.theme[which]) ? [d.theme[which]] : []); return '<div class="lookpart"><div class="lookhead"><span class="lab" id="th-' + which + '-l">' + label + '</span>' + tipdot('th-' + which) + '</div><div class="fontpicks" role="radiogroup" aria-labelledby="th-' + which + '-l">' + list.map(f => face(which, f)).join('') + '</div></div>'; };
      return pvBox('So sieht ein Baustein aus')
        + '<div class="lookpart"><div class="lookhead"><span class="lab" id="tr-looks-l">Vorlagen</span>' + tipdot('th-looks') + '</div><div class="looks" role="radiogroup" aria-labelledby="tr-looks-l">' + LOOKS.map(tile).join('') + '</div></div>'
        + COLOURS.map(([name, list], i) => '<div class="lookpart" role="group" aria-labelledby="tr-c' + i + '"><div class="lookhead" style="margin-bottom:3px"><span class="lab" id="tr-c' + i + '">' + name + '</span></div>' + list.map(row).join('') + '</div>').join('')
        + faces('display', 'Schrift der Überschriften') + faces('body', 'Schrift der Texte')
        + '<div class="tickline"><label><input type="checkbox" id="th-upper">Überschriften in Grossbuchstaben</label>' + tipdot('th-upper') + '</div><p class="hint" id="th-upper-h" role="status" style="color:var(--ink-2)"></p>';
    },
  };
  const WIRE = {
    sound() { SoundPage.wire({ current, change }); },
    points() { PointsPage.wire({ current, change, lang, others }); },
    ai() { AiPage.wire(); },
    general() {
      $('#tr-name').oninput = e => change(d => { d.name = e.target.value; });
      $('#tr-city').oninput = e => change(d => { d.city = e.target.value; });
      document.querySelectorAll('.langpick input').forEach(b => { b.onchange = () => change(d => {
        const l = b.dataset.lang; if (l === d.langs[0]) return;       // the one the studio writes in stays
        const now = d.langs.filter(x => x !== l).concat(b.checked ? [l] : []), was = stored().langs;
        d.langs = same([...now].sort(), [...was].sort()) ? was : now;
      }); });
    },
    intro() {
      for (const [id, k] of [['#tr-title', 'title'], ['#tr-hook-label', 'hook_label'], ['#tr-hook-title', 'hook_title'], ['#tr-hook', 'hook']]) {
        // An emptied field is as if it had never been there.
        $(id).oninput = e => change(d => { const v = putWord((TRAIL.intro || {})[k] || d.intro[k], e.target.value); if (typeof v === 'string' ? v.trim() : Object.keys(v).length) d.intro[k] = v; else delete d.intro[k]; });
      }
    },
    look() {
      ATTheme.font('grenze-gotisch'); ATTheme.font('alegreya-sans');
      const colour = (k, v) => change(d => { d.theme[k] = v.toLowerCase(); });
      document.querySelectorAll('.look input').forEach(r => { r.onchange = () => change(d => { d.theme = copy(LOOKS[r.value][1]); }); });
      document.querySelectorAll('.cr').forEach(row => {
        const k = row.dataset.colour, hex = $('#th-' + k + '-x');
        $('#th-' + k).oninput = e => colour(k, e.target.value);
        hex.oninput = () => { const v = hex.value.trim(); if (/^#?[0-9a-f]{6}$/i.test(v)) colour(k, v[0] === '#' ? v : '#' + v); };
        hex.onblur = () => paint();                       // half a value goes back to the last whole one
        row.querySelector('[data-reset]').onclick = () => { change(d => { delete d.theme[k]; }); $('#th-' + k).focus(); };
        row.querySelector('.err').onclick = e => { if (!e.target.closest('[data-fix]')) return; const x = legible(current().theme, k); if (x) { colour(k, x); $('#th-' + k).focus(); } };
      });
      for (const which of ['display', 'body']) document.querySelectorAll('[name=th-' + which + ']').forEach(r => { r.onchange = () => change(d => { if (r.value === USUAL[which] && !(TRAIL.theme || {})[which]) delete d.theme[which]; else d.theme[which] = r.value; }); });
      $('#th-upper').onchange = e => change(d => { if (e.target.checked) delete d.theme.upper; else d.theme.upper = false; });
    },
  };

  // ── Drawing what follows from the draft, without touching what is typed ────
  const dec = n => String(n).replace('.', ',');
  const names = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' und ' + l[l.length - 1];
  let said = '';
  function paint() {
    const b = $('#b-trail');
    if (b) { const waits = !!TRAIL && drafts.has(TRAIL.id); b.toggleAttribute('data-draft', waits); b.setAttribute('aria-label', 'Trail-Einstellungen' + (waits ? ', noch nicht gespeichert' : '')); b.disabled = !TRAIL; }
    if (!$('#tr-save')) return;
    const d = current(), bad = troubles(d), n = Object.keys(bad).length, dirty = drafts.has(TRAIL.id);
    if (tab === 'sound') SoundPage.paint();
    if (tab === 'points') PointsPage.paint();
    if (tab === 'look') {
      const t = d.theme, c = Object.assign({}, ATTheme.BASE, t);
      document.querySelectorAll('.look').forEach((l, i) => { const on = same(LOOKS[i][1], t); l.classList.toggle('on', on); l.firstElementChild.checked = on; });
      document.querySelectorAll('.cr').forEach(row => {
        const k = row.dataset.colour, e = row.querySelector('.err'), pick = $('#th-' + k), hex = $('#th-' + k + '-x'), l = bad[k];
        row.classList.toggle('own', !!t[k]); if (pick.value !== c[k]) pick.value = c[k]; pick.style.backgroundColor = c[k]; if (document.activeElement !== hex) hex.value = c[k];
        const words = !l ? '' : 'Zu schwach auf „' + names(l.map(p => NAME[p.on])).replace(/, /g, '“, „').replace(' und ', '“ und „') + '“: ' + dec(Math.min(...l.map(p => p.ratio))) + ' zu 1, nötig sind 4,5.';
        [pick, hex].forEach(x => x.toggleAttribute('aria-invalid', !!l)); if (l) [pick, hex].forEach(x => x.setAttribute('aria-invalid', 'true'));
        const way = l && legible(t, k), html = !l ? '' : esc(words) + (way ? '<button type="button" class="btn sm" data-fix>Lesbar machen</button>' : ' Die Flächen sind zu verschieden, keine Farbe ist auf allen lesbar.');
        if (e._was !== html) { e.innerHTML = html; e._was = html; }
      });
      for (const which of ['display', 'body']) document.querySelectorAll('[name=th-' + which + ']').forEach(r => { r.checked = r.value === (t[which] || USUAL[which]); r.parentNode.classList.toggle('on', r.checked); });
      $('#th-upper').checked = t.upper !== false;
      const hard = t.upper !== false && (ATTheme.FONTS[t.display] || {}).hard, note = hard ? 'Grenze Gotisch ist in Grossbuchstaben schwer zu lesen. Ohne Haken liest es sich besser.' : ''; if ($('#th-upper-h').textContent !== note) $('#th-upper-h').textContent = note;
      draw('part');
    }
    if (tab === 'intro') {
      const box = $('#tr-first'), hook = word(d.intro.hook);
      if (!hook) box.innerHTML = '<p class="hint" style="color:var(--ink-2)">Ohne Text gibt es diese Seite nicht. Der Trail beginnt dann mit „So läuft es“.</p>';
      else { if (!$('#tr-pv')) box.innerHTML = '<div class="lookhead" style="margin-top:18px"><span class="lab">So sieht sie aus</span></div>' + pvBox('Die erste Seite des Trails', true); draw('intro'); }
    }
    if (tab === 'general') {
      const main = d.langs[0], more = d.langs.slice(1), fresh = more.filter(l => !stored().langs.includes(l));
      document.querySelectorAll('.langpick').forEach(p => { const b = p.firstElementChild, l = b.dataset.lang; b.checked = d.langs.includes(l); p.classList.toggle('on', b.checked); p.classList.toggle('main', l === main); if (l === main) b.setAttribute('aria-disabled', 'true'); });
      const note = more.length ? 'Jedes Handy wählt am Anfang selbst. Fehlt ein Text in seiner Sprache, steht er auf ' + LANG_NAME[main] + ' da.' + (fresh.length ? ' Die Texte auf ' + names(fresh.map(l => LANG_NAME[l])) + ' kommen mit der Trail-Datei: exportieren, übersetzen, importieren.' : '')
        : 'Der Trail ist auf ' + LANG_NAME[main] + '. Mit einer zweiten Sprache wählt jedes Handy am Anfang, in welcher es spielt.';
      if ($('#tr-langs-h').textContent !== note) $('#tr-langs-h').textContent = note;
    }
    if (tab === 'general') { const none = !d.name.trim(); $('#tr-name-e').textContent = none ? 'Der Trail braucht einen Namen.' : ''; $('#tr-name').toggleAttribute('aria-invalid', none); if (none) $('#tr-name').setAttribute('aria-invalid', 'true'); }
    const stop = n ? (n === 1 ? 'Eine Farbe ist noch nicht lesbar.' : n + ' Farben sind noch nicht lesbar.') : !d.name.trim() ? 'Der Trail braucht einen Namen.' : '';
    document.querySelector('.trailfoot').hidden = tab === 'ai' && !dirty;      // nothing there waits to be saved
    $('#tr-undo').setAttribute('aria-disabled', String(!dirty)); $('#tr-save').setAttribute('aria-disabled', String(!dirty || !!stop));
    if (dirty) said = '';
    say(stop || said, !!stop);
  }
  function say(t, bad) { const p = $('#tr-say'); if (!p) return; p.classList.toggle('bad', !!bad); if (p.textContent !== t) p.textContent = t; }

  async function save() {
    const b = $('#tr-save'); if (b.getAttribute('aria-disabled') === 'true' || b.getAttribute('aria-busy')) return;
    const d = current(), was = stored(), body = {}, id = TRAIL.id;
    d.name = d.name.trim(); d.city = d.city.trim();
    KEYS.forEach(k => { if (!same(d[k], was[k])) body[k] = d[k]; });
    b.setAttribute('aria-busy', 'true'); say('Speichert …');
    const r = Object.keys(body).length ? await AiPage.put('/trails/' + id, body, begun.get(id).ai_at, 'Die Einstellungen dieses Trails').catch(() => null) : { success: true };
    if (b.isConnected) b.removeAttribute('aria-busy');
    if (r && r.error === 'ai_changed') return say('Nicht gespeichert. „Verwerfen“ zeigt, was die KI geändert hat.', true);
    if (!r || !r.success) return say(r && r.error === 'low_contrast' ? 'Nicht gespeichert: Eine Farbe ist noch nicht lesbar.' : r && r.error === 'sound_gone' ? 'Nicht gespeichert: „' + r.name + '“ ist auf dem Server nicht mehr da. Bitte nochmals hochladen.' : 'Das hat nicht geklappt. Bitte nochmals versuchen.', true);
    drafts.delete(id); said = 'Gespeichert.';
    const o = $('#trail-pick option[value="' + id + '"]'); if (o) o.textContent = d.name + (d.city ? ' · ' + d.city : '') + (/ \(#\d+\)$/.exec(o.textContent) || [''])[0];
    // What is stored now, in the shape the server gave it.
    const now = await api('GET', '/trails/' + id).catch(() => null);
    if (TRAIL.id !== id) return;
    if (now && now.trail) TRAIL = now.trail; else Object.assign(TRAIL, d);
    // A part that played a piece which is gone goes on with what played before.
    for (const n of (now && now.nodes) || []) { const mine = NODES.find(x => x.id === n.id); if (mine) mine.music = n.music; }
    if (body.city !== undefined) _recentre = true;
    const here = document.activeElement === b;
    render(); paint(); runCheck();
    if (here && $('#tr-save')) $('#tr-save').focus();
  }

  // ── In the inspector ───────────────────────────────────────────────────────
  function show(ins) {
    ins.innerHTML = '<div class="insp-head"><div class="insp-kind" style="color:var(--ink-2)"><i></i>Trail</div><h2>' + esc(TRAIL.name || 'Ohne Namen') + '</h2><p class="sub" style="color:var(--ink-2)">' + plural(NODES.length, 'Baustein', 'Bausteine') + (TRAIL.city ? ' · ' + esc(TRAIL.city) : '') + '</p></div>'
      + '<div class="tabs" role="tablist" aria-label="Der ganze Trail">' + TABS.map(([k, t]) => '<button type="button" role="tab" id="tr-t-' + k + '" data-trail-tab="' + k + '" data-tip="tr-' + k + '" aria-controls="panel" aria-selected="' + (k === tab) + '" tabindex="' + (k === tab ? 0 : -1) + '">' + t + '</button>').join('') + '</div>'
      + '<div class="panel" id="panel" role="tabpanel" aria-labelledby="tr-t-' + tab + '">' + PAGES[tab](current()) + '</div>'
      + '<div class="foot trailfoot"><p id="tr-say" role="status"></p><button type="button" class="btn" id="tr-undo">Verwerfen</button><button type="button" class="btn primary" id="tr-save">Speichern</button></div>';
    const list = [...ins.querySelectorAll('[data-trail-tab]')], go = k => { tab = k; said = ''; show(ins); $('#tr-t-' + k).focus(); };
    list.forEach((b, i) => {
      b.onclick = () => go(b.dataset.trailTab);
      b.onkeydown = e => { const to = { ArrowRight: (i + 1) % list.length, ArrowLeft: (i + list.length - 1) % list.length, Home: 0, End: list.length - 1 }[e.key]; if (to === undefined) return; e.preventDefault(); go(list[to].dataset.trailTab); };
    });
    WIRE[tab](); paint();
    $('#tr-save').onclick = save;
    $('#tr-undo').onclick = async () => {
      if ($('#tr-undo').getAttribute('aria-disabled') === 'true' || !await uiConfirm('Verwerfen, was an diesem Trail geändert und noch nicht gespeichert ist?', { ok: 'Verwerfen' })) return;
      drafts.delete(TRAIL.id); said = ''; show(ins); $('#tr-t-' + tab).focus();
    };
  }
  // From the button in the top bar: whatever was selected is let go.
  async function open(page) { if (!TRAIL) return; await saveRiddle(); if (page) tab = page; selectNode(null); $('#tr-t-' + tab).focus(); }

  // The tools' trial run in the studio wears the trail's colours as well.
  if (typeof ATStage === 'object') ATStage.wear = root => { if (TRAIL) ATTheme.apply(TRAIL.theme, root, true); };
  return { show, open, paint, merge };
})();
