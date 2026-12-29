// What may be stored for a trail, and in which shape.
//
// Everything the studio, the page designer or a trail file sends goes through
// here before it reaches the database, and from there every player's phone:
// numbers are clamped, choices come from fixed lists, colours are colours,
// files are only the paths we issued ourselves, links only lead to the web.
// Anything else is left out rather than stored.
//
// The studio saves quietly. A trail file is written by hand or by a program,
// so there every value that does not fit has to be said out loud: the cleaners
// for the newer fields take a "say" function for that. say(text) is something
// wrong, say.note(text) something that was merely left out.
const LANGS = ['de', 'en', 'fr', 'it', 'es'];
// The languages of a trail, each once, the main one first.
const cleanLangs = v => Array.isArray(v) ? [...new Set(v)].filter(l => LANGS.includes(l)) : [];
const quiet = Object.assign(() => {}, { note() {} });
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);

// ── Single values ────────────────────────────────────────────────────────────
const dNum = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const dPick = (v, list, d) => list.includes(v) ? v : d;
const dColor = (v, d) => typeof v === 'string' && /^(#[0-9a-fA-F]{3,8}|transparent)$/.test(v) ? v : d;
const dFile = v => typeof v === 'string' && /^at\/[A-Za-z0-9._-]+$/.test(v) ? v : null;
const dPicture = v => dFile(v) && /\.(jpe?g|png|webp)$/i.test(v) ? v : '';
const dSound = v => dFile(v) && /\.(mp3|m4a|aac|wav)$/i.test(v) ? v : '';
const dText = (v, max) => {
  const o = {};
  if (v && typeof v === 'object') for (const k of LANGS) if (typeof v[k] === 'string') o[k] = v[k].slice(0, max);
  return o;
};
const dUrl = v => { try { const u = new URL(String(v || '')); return /^https?:$/.test(u.protocol) ? u.href.slice(0, 2000) : ''; } catch (e) { return ''; } };
const cleanName = n => String(n || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 120);
// What a fake website shows in its address bar. Display only, never followed.
const cleanShown = u => String(u || '').replace(/[\u0000-\u001f<>"]/g, '').trim().slice(0, 120);

// The same, but saying what did not fit.
function numIn(v, lo, hi, d, say, what) {
  if (v === undefined || v === null || v === '') return d;
  const n = typeof v === 'number' || typeof v === 'string' ? Number(v) : NaN;
  if (!Number.isFinite(n)) { say(`${what} muss eine Zahl sein`); return d; }
  if (n < lo || n > hi) say(`${what} muss zwischen ${lo} und ${hi} liegen, nicht ${n}`);
  return Math.min(hi, Math.max(lo, n));
}
function textIn(v, max, say, what) {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string' && typeof v !== 'number') { say(`${what} muss ein Text sein`); return ''; }
  const t = String(v);
  if (t.length > max) say(`${what} ist länger als ${max} Zeichen`);
  return t.slice(0, max);
}
function i18nIn(v, max, say, what) {
  if (v === undefined || v === null || v === '') return {};
  if (!isObj(v)) { say(`${what} muss nach Sprachen getrennt sein, zum Beispiel {"de": "..."}`); return {}; }
  const o = {};
  for (const k of LANGS) { const t = textIn(v[k], max, say, `${what} (${k})`); if (t) o[k] = t; }
  for (const k of Object.keys(v)) if (!LANGS.includes(k)) say(`${what} hat eine Sprache „${k}“, die es hier nicht gibt`);
  return o;
}
function listIn(v, max, say, what) {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) { say(`${what} muss eine Liste sein`); return []; }
  if (v.length > max) say(`${what}: höchstens ${max}, nicht ${v.length}`);
  return v.slice(0, max);
}
function pickIn(v, list, d, say, what) {
  if (v === undefined || v === null || v === '') return d;
  if (!list.includes(v)) { say(`${what} „${String(v).slice(0, 40)}“ gibt es nicht. Möglich sind: ${list.join(', ')}`); return d; }
  return v;
}
// A picture that belongs to a part or a find: its stored path, or "".
function pictureIn(v, say, what) {
  if (v === undefined || v === null || v === '') return '';
  const p = dPicture(v);
  if (!p) say(`${what} ist kein Bild (JPEG, PNG oder WebP)`);
  return p;
}
// A text that is spoken: one recording for each language, or none.
function voiceIn(v, say, what) {
  if (v === undefined || v === null || v === '') return {};
  if (!isObj(v)) { say(`${what} muss nach Sprachen getrennt sein, zum Beispiel {"de": "files/stimme.mp3"}`); return {}; }
  const o = {};
  for (const [k, f] of Object.entries(v)) {
    if (!LANGS.includes(k)) say(`${what} hat eine Sprache „${k.slice(0, 20)}“, die es hier nicht gibt`);
    else if (dSound(f)) o[k] = f;
    else if (f) say(`${what} (${k}) ist keine Tonaufnahme (MP3, M4A, AAC oder WAV)`);
  }
  return o;
}
const spoken = (key, v, say, what) => { const o = voiceIn(v, say, what); return Object.keys(o).length ? { [key]: o } : {}; };   // no recording, no field
// The voices of a part: its text, and what is said behind it.
const VOICES = { task: 'die Stimme zu „task“', arrive: 'die Stimme zu „arrive“', depart: 'die Stimme zu „depart“' };
function cleanVoice(v, say = quiet) {
  if (v === undefined || v === null) return null;
  if (!isObj(v)) { say('„voice“ muss ein Objekt sein oder null'); return null; }
  unknown(v, Object.keys(VOICES), say, '„voice“');
  const out = Object.assign({}, ...Object.keys(VOICES).map(k => spoken(k, v[k], say, VOICES[k])));
  return Object.keys(out).length ? out : null;
}
const ID = /^[a-z0-9-]{1,24}$/;
const ID_RULE = 'aus a bis z, 0 bis 9 und Bindestrich, höchstens 24 Zeichen';
// Rows of a list that each carry an id of their own: rows without a proper one,
// or with one that is taken, are left out.
function rowsIn(v, max, say, what, one) {
  const seen = new Set(), out = [];
  listIn(v, max, say, what).forEach((row, i) => {
    const at = `${what} ${i + 1}`;
    if (!isObj(row)) return say(`${at} ist leer`);
    if (typeof row.id !== 'string' || !ID.test(row.id)) return say(`${at} braucht eine „id“ ${ID_RULE}`);
    if (seen.has(row.id)) return say(`${at}: die „id“ ${row.id} kommt schon vor`);
    seen.add(row.id);
    out.push(one(row, `${what} „${row.id}“`));
  });
  return out;
}
const unknown = (o, known, say, what) => {
  const extra = Object.keys(o).filter(k => !known.includes(k));
  if (extra.length) say.note(`${what} kennt ${extra.map(k => `„${k.slice(0, 40)}“`).join(', ')} nicht, das wurde weggelassen`);
};
const round = (n, places) => { const f = 10 ** places; return Math.round(n * f) / f; };

// ── Music and short sounds ───────────────────────────────────────────────────
// The pieces of a trail, the one it begins with, and what sounds when something
// happens. One file for every language. "loop" is where a piece goes round, in
// seconds, and "plays" how often it is heard before it stays quiet (0: always).
const EFFECTS = ['solved', 'wrong', 'gain', 'hint'];
function soundIn(v, say, what) {
  if (v === undefined || v === null || v === '') return '';
  const p = dSound(v);
  if (!p) say(`${what} ist keine Tonaufnahme (MP3, M4A, AAC oder WAV)`);
  return p;
}
function loopIn(v, say, what) {
  if (v === undefined || v === null) return null;
  const at = Array.isArray(v) && v.length === 2 ? v.map(x => numIn(x, 0, 3600, null, say, what)) : [];
  if (at.length !== 2 || at.includes(null)) { say(`${what} besteht aus zwei Zahlen: von und bis, in Sekunden`); return null; }
  if (at[1] - at[0] < 1) { say(`${what}: „bis“ muss mindestens eine Sekunde nach „von“ liegen`); return null; }
  return at.map(x => round(x, 4));
}
function cleanSound(v, say = quiet) {
  if (v === undefined || v === null) return null;
  if (!isObj(v)) { say('„sound“ muss ein Objekt sein oder null'); return null; }
  unknown(v, ['music', 'start', 'effects'], say, '„sound“');
  const music = rowsIn(v.music, 24, say, 'Musikstück', (m, name) => {
    unknown(m, ['id', 'title', 'file', 'volume', 'loop', 'plays'], say, name);
    if (m.id === 'none') say(`${name}: „none“ heisst Stille und kann keine „id“ sein`);
    const loop = loopIn(m.loop, say, `${name}: „loop“`);
    return { id: m.id, title: textIn(m.title, 80, say, `${name}: „title“`).trim(), file: soundIn(m.file, say, name),
      volume: round(numIn(m.volume, 0, 1, 0.6, say, `${name}: „volume“`), 2), ...(loop ? { loop } : {}), plays: Math.round(numIn(m.plays, 0, 99, 0, say, `${name}: „plays“`)) };
  }).filter(m => m.file && m.id !== 'none');
  const fx = isObj(v.effects) ? v.effects : {}, start = v.start === undefined || v.start === null ? '' : v.start;
  if (v.effects !== undefined && v.effects !== null && !isObj(v.effects)) say('„effects“ muss ein Objekt sein');
  unknown(fx, EFFECTS, say, '„effects“');
  if (start !== '' && !music.some(m => m.id === start)) say(`„start“ nennt „${String(start).slice(0, 40)}“, dieses Musikstück gibt es nicht`);
  const effects = Object.fromEntries(EFFECTS.map(k => [k, soundIn(fx[k], say, `der kurze Ton „${k}“`)]));
  return music.length || EFFECTS.some(k => effects[k]) ? { music, start: music.some(m => m.id === start) ? start : '', effects } : null;
}
// What a part plays: a piece, "none" for silence, or "" when it says nothing.
function cleanMusic(v, say = quiet) {
  if (v === undefined || v === null || v === '') return '';
  if (typeof v === 'string' && ID.test(v)) return v;
  say('„music“ ist die „id“ eines Musikstücks, "none" für Stille oder leer');
  return '';
}

// ── Page designs ─────────────────────────────────────────────────────────────
// A design arrives from the designer and leaves for every player's phone, so
// it is rebuilt here field by field.
//
// No colour at all (null) for a button, a text or the content box means "from
// the trail": it goes by the trail's own look, also when that changes later.
const own = (v, d) => v === null ? null : dColor(v, d);
function cleanDesign(d) {
  d = d && typeof d === 'object' ? d : {};
  const pg = d.page && typeof d.page === 'object' ? d.page : {};
  const out = {
    v: 1,
    page: { bg: dColor(pg.bg, '#0B0F1A'), image: dFile(pg.image), fit: dPick(pg.fit, ['cover', 'contain'], 'cover'),
            chrome: pg.chrome !== false },
    layers: [],
  };
  const seen = new Set();
  for (const l of (Array.isArray(d.layers) ? d.layers : []).slice(0, 60)) {
    if (!l || typeof l !== 'object') continue;
    const type = dPick(l.type, ['image', 'button', 'video', 'text', 'content'], null);
    const id = typeof l.id === 'string' && /^[A-Za-z0-9]{1,16}$/.test(l.id) && !seen.has(l.id) ? l.id : null;
    if (!type || !id) continue;
    seen.add(id);
    const o = { id, type, name: String(l.name || '').slice(0, 40),
      x: dNum(l.x, -100, 200, 0), y: dNum(l.y, -100, 200, 0), w: dNum(l.w, 0.5, 300, 30), h: dNum(l.h, 0.3, 300, 10),
      rot: dNum(l.rot, -360, 360, 0), opacity: dNum(l.opacity, 0, 1, 1), hidden: !!l.hidden, locked: !!l.locked };
    if (type === 'image') { o.src = dFile(l.src); o.fit = dPick(l.fit, ['fill', 'contain', 'cover'], 'fill'); }
    if (type === 'button') {
      o.label = dText(l.label, 80); o.src = dFile(l.src); o.fit = dPick(l.fit, ['fill', 'contain', 'cover'], 'contain');
      o.bg = own(l.bg, '#E8B23A'); o.fg = own(l.fg, '#16120C'); o.border = dColor(l.border, null);
      o.radius = dNum(l.radius, 0, 200, 12); o.size = dNum(l.size, 8, 72, 16);
      const a = l.action && typeof l.action === 'object' ? l.action : {};
      const act = dPick(a.do, ['primary', 'asset', 'url', 'video', 'branch', 'none'], 'primary');
      o.action = { do: act };
      if (act === 'asset') o.action.asset = dNum(a.asset, 0, 1e9, 0) | 0;
      if (act === 'url') o.action.url = dUrl(a.url);
      if (act === 'video') o.action.video = typeof a.video === 'string' && /^[A-Za-z0-9]{1,16}$/.test(a.video) ? a.video : '';
      if (act === 'branch') o.action.to = dNum(a.to, 0, 1e9, 0) | 0;
    }
    if (type === 'video') {
      o.src = l.src === 'story' ? 'story' : dFile(l.src);
      o.fit = dPick(l.fit, ['cover', 'contain', 'fill'], 'cover'); o.radius = dNum(l.radius, 0, 200, 0);
      o.controls = l.controls !== false; o.autoplay = !!l.autoplay; o.loop = !!l.loop;
    }
    if (type === 'text') {
      o.text = dText(l.text, 2000); o.font = dPick(l.font, ['display', 'body', 'mono'], 'body');
      o.size = dNum(l.size, 6, 160, 18); o.weight = dPick(Number(l.weight), [400, 600, 800], 600);
      o.color = own(l.color, '#F4F1EA'); o.align = dPick(l.align, ['left', 'center', 'right'], 'left');
      o.bg = dColor(l.bg, null); o.pad = dNum(l.pad, 0, 80, 0); o.radius = dNum(l.radius, 0, 200, 0); o.shadow = !!l.shadow;
    }
    if (type === 'content') {
      const sh = l.show && typeof l.show === 'object' ? l.show : {};
      o.show = { text: sh.text !== false, hints: sh.hints !== false, finds: sh.finds !== false, actions: sh.actions !== false };
      o.bg = own(l.bg, '#141828DB'); o.fg = dColor(l.fg, null);
      o.radius = dNum(l.radius, 0, 200, 16); o.pad = dNum(l.pad, 0, 80, 16);
    }
    out.layers.push(o);
  }
  return out;
}

// ── What a part hands over, and its riddle ───────────────────────────────────
const RIDDLE_FORMS = ['text', 'match', 'questions', 'vote'];

// The object a team keeps from this part.
function cleanGives(g, say = quiet) {
  if (g === undefined || g === null) return null;
  if (!isObj(g)) { say('„gives“ muss ein Gegenstand sein oder null'); return null; }
  if (typeof g.id !== 'string' || !ID.test(g.id)) { say(`der Gegenstand in „gives“ braucht eine „id“ ${ID_RULE}`); return null; }
  unknown(g, ['id', 'name', 'text', 'image'], say, '„gives“');
  return { id: g.id, name: i18nIn(g.name, 60, say, 'der Name des Gegenstands'),
    text: i18nIn(g.text, 800, say, 'der Text des Gegenstands'), image: pictureIn(g.image, say, 'das Bild des Gegenstands') };
}

// How a part is answered when it is not by typing. null is the typed answer.
function cleanRiddle(r, say = quiet) {
  if (r === undefined || r === null) return null;
  if (!isObj(r)) { say('„riddle“ muss ein Rätsel sein oder null'); return null; }
  const form = pickIn(r.form, RIDDLE_FORMS, 'text', say, 'Rätselform');
  if (form === 'text') return null;
  const at = `das Rätsel „${form}“`;
  if (form === 'match') {
    unknown(r, ['form', 'image', 'slots'], say, at);
    const image = pictureIn(r.image, say, 'das Bild mit den Plätzen');
    return { form, image, slots: rowsIn(r.slots, 8, say, 'Platz', (s, name) => {
      unknown(s, ['id', 'label', 'x', 'y', 'w', 'item'], say, name);
      const o = { id: s.id, label: i18nIn(s.label, 60, say, `${name}: die Beschriftung`), item: '' };
      if (s.item) { if (typeof s.item === 'string' && ID.test(s.item)) o.item = s.item; else say(`${name}: „item“ muss die „id“ eines Gegenstands sein`); }
      for (const [k, lo] of [['x', 0], ['y', 0], ['w', 2]]) {
        const n = numIn(s[k], lo, 100, null, say, `${name}: „${k}“`);
        if (n !== null) o[k] = round(n, 2);
      }
      return o;
    }) };
  }
  if (form === 'questions') {
    unknown(r, ['form', 'who', 'portrait', 'opening', 'opening_voice', 'limit', 'items', 'choices'], say, at);
    return { form,
      who: i18nIn(r.who, 60, say, 'der Name der Figur'), portrait: pictureIn(r.portrait, say, 'das Bild der Figur'),
      opening: i18nIn(r.opening, 1500, say, 'der erste Satz'), ...spoken('opening_voice', r.opening_voice, say, 'die Stimme zum ersten Satz'), limit: Math.round(numIn(r.limit, 1, 12, 3, say, '„limit“')),
      items: rowsIn(r.items, 12, say, 'Frage', (q, name) => {
        unknown(q, ['id', 'q', 'a', 'a_voice', 'lie'], say, name);
        return { id: q.id, q: i18nIn(q.q, 240, say, `${name}: die Frage`), a: i18nIn(q.a, 1500, say, `${name}: die Antwort`), ...spoken('a_voice', q.a_voice, say, `${name}: die Stimme zur Antwort`), lie: q.lie === true };
      }),
      choices: rowsIn(r.choices, 8, say, 'Auswahl', (c, name) => {
        unknown(c, ['id', 'label', 'image', 'right', 'reply', 'reply_voice'], say, name);
        return { id: c.id, label: i18nIn(c.label, 200, say, `${name}: der Text`), image: pictureIn(c.image, say, `${name}: das Bild`),
          right: c.right === true, reply: i18nIn(c.reply, 1500, say, `${name}: die Reaktion`), ...spoken('reply_voice', c.reply_voice, say, `${name}: die Stimme zur Reaktion`) };
      }) };
  }
  unknown(r, ['form', 'question', 'options'], say, at);
  return { form, question: i18nIn(r.question, 400, say, 'die Frage der Abstimmung'),
    options: rowsIn(r.options, 4, say, 'Möglichkeit', (o, name) => {
      unknown(o, ['id', 'label', 'text'], say, name);
      return { id: o.id, label: i18nIn(o.label, 80, say, `${name}: der Titel`), text: i18nIn(o.text, 600, say, `${name}: der Text`) };
    }) };
}

// ── The trail as a whole ─────────────────────────────────────────────────────
// Its colours and fonts. Text has to stay readable on a phone in the sun, so a
// theme is only accepted with 4.5:1 for everything that is read; a colour that
// is not set counts with the value the player has without a theme.
const THEME_BASE = { bg: '#060c19', bg2: '#162e50', card: '#131c2c', line: '#313b4d',
  ink: '#f5f1ea', ink2: '#bfbab0', accent: '#e1b75c', accent_ink: '#0b0f18' };
const THEME_FONTS = ['big-shoulders', 'inter', 'grenze-gotisch', 'alegreya-sans'];
const THEME_PAIRS = [['ink', 'bg'], ['ink', 'bg2'], ['ink', 'card'], ['ink2', 'bg'], ['ink2', 'bg2'], ['ink2', 'card'],
  ['accent', 'bg'], ['accent', 'bg2'], ['accent', 'card'], ['accent_ink', 'accent']];
const luminance = hex => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
function cleanTheme(t, say = quiet) {
  if (t === undefined || t === null) return {};
  if (!isObj(t)) { say('„theme“ muss aus Farben und Schriften bestehen'); return {}; }
  const out = {};
  for (const k of Object.keys(THEME_BASE)) {
    if (t[k] === undefined || t[k] === null || t[k] === '') continue;
    if (typeof t[k] === 'string' && /^#[0-9a-fA-F]{6}$/.test(t[k])) out[k] = t[k].toLowerCase();
    else say(`die Farbe „${k}“ muss wie #1a2b3c aussehen`);
  }
  for (const k of ['display', 'body']) { const f = pickIn(t[k], THEME_FONTS, '', say, `die Schrift „${k}“`); if (f) out[k] = f; }
  if (t.upper === false) out.upper = false;
  unknown(t, [...Object.keys(THEME_BASE), 'display', 'body', 'upper'], say, '„theme“');
  return out;
}
// The pairs of a clean theme that can not be read: [{ text, on, ratio }].
function themeProblems(theme) {
  const c = { ...THEME_BASE, ...theme };
  return THEME_PAIRS.map(([text, on]) => ({ text, on, ratio: Math.floor(contrast(c[text], c[on]) * 100) / 100 })).filter(p => p.ratio < 4.5);
}

// The welcome. Each field is one text for every language, or one per language.
function cleanIntro(v, say = quiet) {
  if (v === undefined || v === null) return {};
  if (!isObj(v)) { say('„intro“ muss aus Texten bestehen'); return {}; }
  const out = {};
  for (const [k, max] of [['title', 120], ['hook', 6000], ['hook_label', 60], ['hook_title', 160]]) {
    const t = typeof v[k] === 'string' ? textIn(v[k], max, say, `„intro.${k}“`) : i18nIn(v[k], max, say, `„intro.${k}“`);
    if (typeof t === 'string' ? t : Object.keys(t).length) out[k] = t;
  }
  unknown(v, ['title', 'hook', 'hook_label', 'hook_title'], say, '„intro“');
  return out;
}

// ── Points ───────────────────────────────────────────────────────────────────
// What a part gives less, in percent of its points: for a hint that was opened,
// for the one that gives the answer away, for every wrong try after the first.
// "skip" is what it gives when nobody solved it, "least" what always stays.
// "titles" are what a team may call itself in the end, from so many percent on.
const SCORE = { hint: 20, solution: 60, wrong: 10, skip: 0, least: 10 };
function cleanScoring(v, say = quiet) {
  if (v === undefined || v === null) return null;
  if (!isObj(v)) { say('„scoring“ muss ein Objekt sein oder null'); return null; }
  unknown(v, ['on', ...Object.keys(SCORE), 'board', 'titles'], say, '„scoring“');
  for (const k of ['on', 'board']) if (v[k] !== undefined && v[k] !== null && typeof v[k] !== 'boolean') say(`„scoring.${k}“ ist true oder false`);
  const out = { on: v.on === true };
  for (const k of Object.keys(SCORE)) out[k] = Math.round(numIn(v[k], 0, 100, SCORE[k], say, `„scoring.${k}“`));
  out.board = v.board === true;
  const taken = new Set();
  out.titles = listIn(v.titles, 12, say, '„scoring.titles“').map((t, i) => {
    const what = `Titel ${i + 1} in „scoring“`;
    if (!isObj(t)) { say(`${what} ist leer`); return null; }
    unknown(t, ['from', 'title', 'text'], say, what);
    const from = Math.round(numIn(t.from, 0, 100, 0, say, `${what}: „from“`)), title = i18nIn(t.title, 80, say, `${what}: „title“`), text = i18nIn(t.text, 600, say, `${what}: „text“`);
    if (!Object.keys(title).length) { say(`${what} braucht einen „title“`); return null; }
    if (taken.has(from)) { say(`${what}: ab ${from} Prozent gibt es schon einen`); return null; }
    taken.add(from); return { from, title, text };
  }).filter(Boolean).sort((a, b) => a.from - b.from);
  return out;
}

// ── Finds ────────────────────────────────────────────────────────────────────
// When a find is there: at once, once the part is solved, or after some
// minutes; for which phone of a team, when it is only half of something; and
// for which language, when it holds words that can not be translated.
function cleanAppear(w, say = quiet) {
  if (w === undefined || w === null) return {};
  if (!isObj(w)) { say('„appear_when“ muss ein Objekt sein'); return {}; }
  const out = {}, on = pickIn(w.on, ['arrive', 'solve', 'delay'], 'arrive', say, '„appear_when.on“');
  if (on !== 'arrive') out.on = on;
  if (on === 'delay') out.minutes = numIn(w.minutes, 0, 10000, 0, say, '„appear_when.minutes“');
  if (w.phone !== undefined && w.phone !== null && w.phone !== 0) {
    if (w.phone === 1 || w.phone === 2) out.phone = w.phone; else say('„appear_when.phone“ ist 1, 2 oder fehlt');
  }
  const lang = pickIn(w.lang, LANGS, '', say, '„appear_when.lang“');
  if (lang) out.lang = lang;
  unknown(w, ['on', 'minutes', 'phone', 'lang'], say, '„appear_when“');
  return out;
}

// A wide picture of the past that turns with the phone.
function windowMeta(m, say = quiet) {
  const heading = numIn(m.heading, 0, 360, null, say, '„heading“');
  return {
    fov: round(numIn(m.fov, 20, 360, 90, say, '„fov“'), 1),
    heading: heading === null ? null : Math.round(heading) % 360,
    pitch: round(numIn(m.pitch, -60, 60, 0, say, '„pitch“'), 1),
    now: pictureIn(m.now, say, '„now“'),
    lights: listIn(m.lights, 6, say, 'die Lichter').filter(isObj).map((l, i) => {
      const n = `Licht ${i + 1}`;
      unknown(l, ['x', 'y', 'r', 'count', 'pause'], say, n);
      return { x: round(numIn(l.x, 0, 100, 50, say, `${n}: „x“`), 2), y: round(numIn(l.y, 0, 100, 50, say, `${n}: „y“`), 2),
        r: round(numIn(l.r, 0.2, 50, 2, say, `${n}: „r“`), 2), count: Math.round(numIn(l.count, 1, 20, 1, say, `${n}: „count“`)),
        pause: round(numIn(l.pause, 1, 60, 4, say, `${n}: „pause“`), 1) };
    }),
  };
}
// An old photograph over the camera picture.
const overlayMeta = (m, say = quiet) => ({
  now: pictureIn(m.now, say, '„now“'), opacity: Math.round(numIn(m.opacity, 0, 100, 55, say, '„opacity“')),
  year: textIn(m.year, 20, say, '„year“').trim(), stand: i18nIn(m.stand, 400, say, '„stand“'),
});
// Two rings of letters, the inner one turns.
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
function dialMeta(m, say = quiet) {
  let letters = [...new Set(Array.from(textIn(m.letters, 200, say, '„letters“').replace(/\s+/g, '')))];
  if (letters.length !== Array.from(String(m.letters || '').replace(/\s+/g, '')).length) say('„letters“ hat ein Zeichen doppelt');
  if (letters.length && (letters.length < 4 || letters.length > 40)) { say('„letters“ braucht 4 bis 40 Zeichen'); letters = []; }
  return { letters: letters.join('') || ALPHABET, inner: pictureIn(m.inner, say, '„inner“'),
    message: i18nIn(m.message, 800, say, '„message“') };
}
const TOOL_META = { window: windowMeta, overlay: overlayMeta, dial: dialMeta };
const TOOL_FIELDS = { window: ['fov', 'heading', 'pitch', 'now', 'lights'], overlay: ['now', 'opacity', 'year', 'stand'],
  dial: ['letters', 'inner', 'message'] };

// A find that is not a file. Each kind is checked for what it is: a link has
// to be a web address (a "javascript:" link would run in the player), a
// number has to be dialable, an address has to look like one.
function entryFields(kind, b, say = quiet) {
  const out = { title: String(b.title || '').slice(0, 120) };
  if (kind === 'link') {
    let u; try { u = new URL(String(b.ref || '').trim()); } catch (e) { return { error: 'bad_url' }; }
    if (!/^https?:$/.test(u.protocol)) return { error: 'bad_url' };
    out.ref = u.href.slice(0, 2000);
  } else if (kind === 'phone') {
    const t = String(b.ref || '').trim();
    if (!/^\+?[0-9][0-9 ()\/.\-]{2,28}$/.test(t)) return { error: 'bad_phone' };
    out.ref = t;
  } else if (kind === 'email') {
    const t = String(b.ref || '').trim();
    if (!/^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[A-Za-z]{2,24}$/.test(t)) return { error: 'bad_email' };
    out.ref = t;
    out.meta = { subject: String((b.meta && b.meta.subject) || '').slice(0, 200) };
  } else if (kind === 'note') {
    const body = {};
    for (const [k, v] of Object.entries(b.body || {})) {
      if (/^(de|en|fr|it|es)$/.test(k)) body[k] = String(v || '').slice(0, 10000);
    }
    if (!Object.values(body).some(v => v.trim())) return { error: 'empty_note' };
    out.body = body;
    // Without a recording the field is there but empty, so it takes an old one's place.
    out.meta = { look: ['letter', 'message', 'note'].includes(b.meta && b.meta.look) ? b.meta.look : 'letter',
      voice: spoken('v', b.meta && b.meta.voice, say, 'die Stimme').v };
  } else return { error: 'bad_kind' };
  if (!out.title) out.title = kind === 'note' ? 'Brief' : String(out.ref || '').slice(0, 120);
  return out;
}

// Pattern AR: where the thing on the pattern stands, how big and turned.
const AR_SHOW = ['model', 'image', 'video'];
const AR_PLACE = ['stand', 'front', 'flat'];
const arPlacement = (cur, m) => ({ ...cur,
  place: AR_PLACE.includes(m.place) ? m.place : cur.place,
  scale: m.scale !== undefined ? Math.round(dNum(m.scale, 0.1, 10, 1) * 100) / 100 : cur.scale,
  rot: m.rot !== undefined ? Math.round(dNum(m.rot, -180, 180, 0)) : cur.rot,
  hint: m.hint !== undefined ? m.hint !== false : cur.hint,
});

// ── Files ────────────────────────────────────────────────────────────────────
const MB = 1024 * 1024;
const PAGE_MAX = 5 * MB, MODEL_MAX = 60 * MB, PICTURE_MAX = 15 * MB, SOUND_MAX = 20 * MB, MIND_MAX = 20 * MB, AR_VIDEO_MAX = 100 * MB;
// Downloads: archives, office files, notes, and the cards a phone knows what
// to do with (a contact, a calendar invite, a GPS track). HTML, SVG and
// scripts never go here: from our own origin they would run.
const FILE_EXT = /\.(zip|7z|rar|txt|md|csv|rtf|doc|docx|xls|xlsx|ppt|pptx|odt|ods|odp|epub|json|gpx|kml|kmz|vcf|ics|eml|pdf)$/i;
const PAGE_EXT = /\.html?$/i;
const MEDIA_EXT = /\.(png|jpe?g|webp|gif|mp3|m4a|aac|ogg|oga|wav|mp4|m4v|webm|pdf)$/i;

// A file is what its first bytes say, not what its name claims.
function sniffBytes(b) {
  const s = b.toString('latin1', 0, 16);
  if (s.startsWith('\x89PNG\r\n\x1a\n')) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP') return 'webp';
  if (s.startsWith('glTF')) return 'glb';
  if (s.slice(4, 8) === 'ftyp') return 'mp4';
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'webm';
  // MindAR writes a msgpack map whose first key is "v", its format version.
  if (b[0] === 0x82 && b[1] === 0xa1 && b[2] === 0x76) return 'mind';
  return null;
}
// The kinds only a find can have, on top of those.
function sniffMore(b) {
  const k = sniffBytes(b);
  if (k) return k;
  const s = b.toString('latin1', 0, 16);
  if (/^GIF8[79]a/.test(s)) return 'gif';
  if (s.startsWith('OggS')) return 'ogg';
  if (s.startsWith('RIFF') && s.slice(8, 12) === 'WAVE') return 'wav';
  if (b.subarray(0, 1024).toString('latin1').includes('%PDF-')) return 'pdf';
  if (s.startsWith('PK\x03\x04')) return 'zip';
  // MP3 and AAC start with a tag or straight with a frame, some after padding.
  let i = 0; while (i < b.length && i < 65536 && b[i] === 0) i++;
  if (b.toString('latin1', i, i + 3) === 'ID3') return 'mp3';
  if (b[i] === 0xff && (b[i + 1] & 0xf6) === 0xf0) return 'aac';
  if (b[i] === 0xff && (b[i + 1] & 0xe0) === 0xe0 && (b[i + 1] & 0x06) !== 0) return 'mp3';
  return null;
}

module.exports = {
  LANGS, cleanLangs, quiet, isObj, dNum, dPick, dColor, dFile, dPicture, dText, dUrl, cleanName, cleanShown,
  numIn, textIn, i18nIn, listIn, pickIn, unknown, round,
  cleanDesign, cleanGives, cleanRiddle, cleanVoice, VOICES, cleanSound, cleanMusic, EFFECTS, RIDDLE_FORMS, cleanTheme, themeProblems, cleanIntro, cleanScoring,
  THEME_BASE, THEME_FONTS, contrast,
  cleanAppear, TOOL_META, TOOL_FIELDS, ALPHABET, entryFields, AR_SHOW, AR_PLACE, arPlacement,
  MB, PAGE_MAX, MODEL_MAX, PICTURE_MAX, SOUND_MAX, MIND_MAX, AR_VIDEO_MAX, FILE_EXT, PAGE_EXT, MEDIA_EXT, sniffBytes, sniffMore,
};
