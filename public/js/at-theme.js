/* A trail's own look: eight colours, two fonts, headings in capitals or not.
 *
 * ATTheme.apply(theme, element) puts them on an element as CSS variables, the
 * same ones the player's page is written with, and works out what follows from
 * them: quieter text, fields, shades, and the colours for right and wrong, each
 * so that it can still be read. Without a theme nothing is set, and everything
 * looks the way the page says by itself.
 *
 * The player, the page designer and the preview in the studio use it, so all
 * three show the same. What can be read is decided by the server (at/clean.js);
 * `problems` works it out here too, so the studio can say it at once. */
'use strict';
const ATTheme = (() => {
  // The colours of the player without a theme. What a theme leaves out counts
  // with these.
  const BASE = { bg: '#060c19', bg2: '#162e50', card: '#131c2c', line: '#313b4d', ink: '#f5f1ea', ink2: '#bfbab0', accent: '#e1b75c', accent_ink: '#0b0f18' };
  const VAR = { bg: '--bg', bg2: '--bg2', card: '--card', line: '--line', ink: '--ink', ink2: '--ink2', accent: '--gold', accent_ink: '--gold-ink' };
  const PAIRS = [['ink', 'bg'], ['ink', 'bg2'], ['ink', 'card'], ['ink2', 'bg'], ['ink2', 'bg2'], ['ink2', 'card'],
    ['accent', 'bg'], ['accent', 'bg2'], ['accent', 'card'], ['accent_ink', 'accent']];

  // Our own fonts come from the app (at/fonts), one file per weight. Alegreya
  // Sans is drawn small, so it is enlarged to stand beside the others. In a
  // blackletter one letter by itself is hard to tell from the next (I, J, L).
  const FONTS = {
    'big-shoulders': { name: 'Big Shoulders', css: "'Big Shoulders Display','Bebas Neue',Impact,sans-serif" },
    'inter': { name: 'Inter', css: "'Inter',-apple-system,'Segoe UI',Roboto,sans-serif" },
    'grenze-gotisch': { name: 'Grenze Gotisch', css: "'AT Grenze Gotisch','Big Shoulders Display',Impact,serif", family: 'AT Grenze Gotisch', hard: true, files: [['400 900', 'grenze-gotisch-400-900']] },
    'alegreya-sans': { name: 'Alegreya Sans', css: "'AT Alegreya Sans','Inter',-apple-system,'Segoe UI',sans-serif", family: 'AT Alegreya Sans', adjust: 113,
      files: [['400', 'alegreya-sans-400'], ['500 600', 'alegreya-sans-500'], ['700', 'alegreya-sans-700'], ['800 900', 'alegreya-sans-800']] },
  };

  // ── Colours ────────────────────────────────────────────────────────────────
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  const luminance = hex => { const [r, g, b] = rgb(hex).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const lab = hex => {
    const [r, g, b] = rgb(hex).map(lin);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  };
  const hex = ([L, a, b]) => {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return '#' + [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
      .map(v => { v = Math.min(1, Math.max(0, v)); v = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; return Math.round(v * 255).toString(16).padStart(2, '0'); }).join('');
  };
  const mix = (a, b, t) => { const x = lab(a), y = lab(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
  const clear = (c, a) => 'rgba(' + rgb(c).map(v => Math.round(v * 255)).join(',') + ',' + a + ')';
  const read = (c, on) => Math.min(...on.map(g => contrast(c, g)));
  // As quiet as asked for, and no quieter than can be read.
  const quiet = (ink, ground, amount, on) => { for (let t = amount; t > 0; t -= 0.04) { const c = mix(ink, ground, t); if (read(c, on) >= 4.5) return c; } return ink; };
  // A colour of its own hue, moved up or down until it can be read.
  const signal = (hue, chroma, light, on) => {
    const at = L => hex([L, chroma * Math.cos(hue * Math.PI / 180), chroma * Math.sin(hue * Math.PI / 180)]);
    for (let k = 0; k <= 30; k++) { const c = at(light ? 0.56 - k * 0.015 : 0.72 + k * 0.009); if (read(c, on) >= 4.5) return c; }
    return light ? '#000000' : '#ffffff';
  };
  // A ground tinted with a colour, as far as the words on it stand it.
  const tint = (ground, colour, amount, words) => { for (let t = amount; t > 0; t -= 0.02) { const c = mix(ground, colour, t); if (words.every(w => contrast(w, c) >= 4.5)) return c; } return ground; };

  const isLight = c => luminance(c.bg) > 0.25;
  function problems(theme) {
    const c = { ...BASE, ...theme };
    return PAIRS.map(([text, on]) => ({ text, on, ratio: Math.floor(contrast(c[text], c[on]) * 100) / 100 })).filter(p => p.ratio < 4.5);
  }

  // Can everything that is written be read on this ground too?
  const carries = (theme, ground) => { const c = { ...BASE, ...theme }; return /^#[0-9a-f]{6}$/i.test(ground || '') && [c.ink, c.ink2, c.accent].every(x => contrast(x, ground) >= 4.5); };
  // A box on a designed page can have a ground or words of its own, chosen
  // before the trail had its colours. What stands in it then goes by those, so
  // that text, cards and buttons can be read there too. `under` is the page's own
  // colour, for a box one can see through. Null: nothing to do.
  function within(theme, ground, words, under) {
    const long = h => typeof h === 'string' && /^#[0-9a-f]+$/i.test(h) ? (h.length < 6 ? '#' + [...h.slice(1)].map(x => x + x).join('') : h).toLowerCase() : '';
    const thin = x => !x || (x.length > 7 && parseInt(x.slice(7), 16) < 128), c = { ...BASE, ...theme }, g = thin(long(ground)) ? long(under) : long(ground), own = long(words).slice(0, 7);
    if (!Object.keys(VAR).some(k => (theme || {})[k])) return null;
    // Nothing known about what is behind it but a picture: then the words count.
    if (thin(g)) return own && contrast(own, c.card) >= 4.5 ? { ...c, ink: own, ink2: own } : null;
    const on = g.slice(0, 7); if (!own && carries(theme, on)) return null;
    const ink = own || [c.ink, BASE.ink, BASE.bg].find(x => contrast(x, on) >= 7) || (luminance(on) < 0.18 ? '#ffffff' : '#000000'), card = tint(on, ink, 0.08, [ink]);
    const accent = [c.accent, BASE.accent, ink, '#ffffff', '#000000'].find(x => read(x, [on, card]) >= 4.5) || ink;
    return { bg: on, bg2: on, card, line: mix(on, ink, 0.28), ink, ink2: quiet(ink, on, 0.22, [on, card]), accent, accent_ink: [c.accent_ink, BASE.accent_ink, '#000000', '#ffffff'].find(x => contrast(x, accent) >= 4.5) };
  }

  // Everything that follows from a theme, as CSS variables. `full` also sets the
  // colours it leaves out, for places that are not the player's own page.
  function vars(theme, full) {
    const t = theme || {}, out = {}, set = Object.keys(VAR).filter(k => /^#[0-9a-f]{6}$/i.test(t[k] || ''));
    if (set.length) {
      const c = { ...BASE }; set.forEach(k => { c[k] = t[k].toLowerCase(); });
      (full ? Object.keys(VAR) : set).forEach(k => { out[VAR[k]] = c[k]; });
      const light = isLight(c), ground = [c.bg, c.bg2, c.card], black = '#000000', white = '#ffffff';
      out['--card2'] = tint(c.card, c.ink, 0.07, [c.ink, c.ink2, c.accent]);
      out['--ink3'] = quiet(c.ink2, c.bg, 0.4, ground);
      out['--gold-hi'] = mix(c.accent, luminance(c.accent_ink) > 0.25 ? black : white, 0.2);
      out['--field'] = mix(c.bg, c.card, 0.6);
      const all = [...ground, out['--card2'], out['--field']];
      const go = signal(150, 0.15, light, all), warn = signal(70, 0.13, light, all), stop = signal(24, 0.16, light, all);
      Object.assign(out, { '--go': go, '--warn': warn, '--stop': stop });
      out['--warn-bg'] = tint(c.card, warn, 0.14, [warn, c.ink2]); out['--warn-line'] = mix(c.card, warn, 0.42);
      out['--stop-bg'] = tint(c.card, stop, 0.14, [stop, c.ink2]); out['--stop-line'] = mix(c.card, stop, 0.5);
      out['--chip'] = tint(c.card, c.accent, 0.2, [c.accent]); out['--chip-stop'] = tint(c.card, stop, 0.2, [stop]);
      out['--scrim'] = light ? clear(mix(c.ink, black, 0.2), 0.55) : clear(mix(c.bg, black, 0.35), 0.92);
      out['--shade'] = clear(c.bg, 0.86); out['--shade0'] = clear(c.bg, 0);
      out['--spin'] = clear(c.accent_ink, 0.32);
      // Shadows are softer on light ground.
      if (light) { const dusk = mix(c.ink, black, 0.2); out['--drop'] = clear(dusk, 0.18); out['--dent'] = clear(dusk, 0.26); out['--atd-shadow'] = '0 1px 3px ' + clear(c.bg, 0.9) + ',0 0 14px ' + clear(c.bg, 0.7); }
      // The screen of the tools that take the whole phone.
      const deep = light ? c.bg : mix(c.bg, black, 0.4), bar = light ? c.card : mix(c.bg, black, 0.12);
      Object.assign(out, { '--stg-bg': deep, '--stg-a': clear(deep, 0.92), '--stg-b': clear(deep, 0.84), '--stg-c': clear(deep, 0.74), '--stg-bar': clear(bar, 0.9), '--stg-edge': clear(c.ink, 0.16), '--stg-track': clear(c.ink, 0.42), '--stg-knob': c.ink });
      // What a designed page takes when nothing else was chosen for it.
      Object.assign(out, { '--atd-button': c.accent, '--atd-button-ink': c.accent_ink, '--atd-box': clear(c.card, 0.9), '--atd-ink': c.ink });
    }
    for (const [k, page] of [['display', '--atd-display'], ['body', '--atd-body']]) if (FONTS[t[k]]) { out['--' + k] = FONTS[t[k]].css; out[page] = FONTS[t[k]].css; }
    // Letters that are read one by one, as on the cipher disk.
    if ((FONTS[t.display] || {}).hard) out['--letters'] = FONTS[(FONTS[t.body] || {}).hard || !FONTS[t.body] ? 'inter' : t.body].css;
    // Not in capitals: then the small capitals of buttons and labels go as well,
    // and their size makes up for it.
    if (t.upper === false) {
      Object.assign(out, { '--caps': 'none', '--track': '0', '--lead': '1.08', '--atd-caps': 'none', '--atd-track': '0', '--atd-lead': '1.08',
        '--btn': '700 17px/1.2 var(--body)', '--btn-caps': 'none', '--btn-track': '0', '--btn-pad': '15px 16px 16px',
        '--lbl': '700 15px/1.2 var(--body)', '--lbl-caps': 'none', '--lbl-track': '.01em', '--lbl-s': '700 13px/1.15 var(--body)' });
    }
    return out;
  }

  // ── Fonts ──────────────────────────────────────────────────────────────────
  const known = new Set();
  // The font's own files, and a promise for when they are there.
  function font(key) {
    const f = FONTS[key]; if (!f || !f.files) return Promise.resolve();
    if (!known.has(key)) {
      known.add(key);
      document.head.appendChild(Object.assign(document.createElement('style'), { textContent: f.files.map(([w, file]) => "@font-face{font-family:'" + f.family + "';font-weight:" + w + ";font-display:swap;" + (f.adjust ? 'size-adjust:' + f.adjust + '%;' : '')
        + "src:url(/api/at/font/" + file + ".woff2) format('woff2')}").join('') }));
    }
    return document.fonts ? Promise.all(f.files.map(([w]) => document.fonts.load(w.split(' ')[0] + " 20px '" + f.family + "'").catch(() => {}))) : Promise.resolve();
  }

  // Puts a theme on an element; an empty one takes the last one off again.
  function apply(theme, el, full) {
    el = el || document.documentElement; const t = theme || {}, v = vars(t, full), root = el === document.documentElement;
    (el._theme || []).forEach(k => el.style.removeProperty(k));
    el._theme = Object.keys(v); el._theme.forEach(k => el.style.setProperty(k, v[k]));
    const c = { ...BASE, ...t }, coloured = Object.keys(VAR).some(k => t[k]);
    el.classList.toggle('themed', el._theme.length > 0); el.classList.toggle('coloured', coloured); el.classList.toggle('lightly', coloured && isLight(c));
    if (root) {
      const m = document.querySelector('meta[name=theme-color]');
      if (m) { if (!m._was) m._was = m.content; m.content = t.bg || m._was; }
      el.style.colorScheme = coloured && isLight(c) ? 'light' : '';
    }
    return Promise.all([font(t.display), font(t.body)]);
  }

  return { BASE, PAIRS, FONTS, vars, apply, font, problems, contrast, mix, carries, within, isLight: t => isLight({ ...BASE, ...t }) };
})();
