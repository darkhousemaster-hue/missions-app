'use strict';
// ── lib/ranking-pdf.js ─────────────────────────────────────────────────────
// The ranking ("Rangliste") as a PDF in the media ZIP of an ended game. A
// location switches it on in its settings and may give its own design as HTML.
//
// The design is a template:
//   {{name}}                 prints a value
//   {{#teams}} … {{/teams}}  repeats for every team (or shows once for a value
//                            that is set, like {{#selfie}})
//   {{^selfie}} … {{/selfie}} shows when the value is empty or missing
// Every value is HTML-escaped and there is no way to print one unescaped, so a
// team name can never add markup to the page.
//
// The PDF is printed by a headless Chromium (playwright-core) with JavaScript
// off. The page may load files over https from public hosts (web fonts, a logo)
// and the app's own images, fonts and CSS by their path (/assets/logo.png).
// Nothing else: no plain http, no file:, nothing on this machine or the local
// network.

const fs     = require('fs');
const path   = require('path');
const net    = require('net');
const dns    = require('dns').promises;
const crypto = require('crypto');
const { execFile } = require('child_process');

const FFMPEG = (() => { try { return require('ffmpeg-static'); } catch (e) { return null; } })();
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const DEFAULT_TEMPLATE = fs.readFileSync(path.join(__dirname, 'ranking-pdf-default.html'), 'utf8').replace(/\r\n?/g, '\n');

const TEMPLATE_MAX = 600 * 1024;       // a design with a logo inlined as data: fits easily
const OUTPUT_MAX   = 12 * 1024 * 1024; // filled-in page; photos are ~25 KB each
const STEP_MAX     = 200000;           // template pieces visited, against runaway nesting
const TIME_ZONE    = 'Europe/Zurich';

const LANGS   = ['de', 'en', 'fr', 'it', 'es'];
const LOCALES = { de: 'de-CH', en: 'en-GB', fr: 'fr-CH', it: 'it-CH', es: 'es-ES' };
const pickLang = l => { const s = String(l || '').toLowerCase(); return LANGS.includes(s) ? s : 'de'; };

// Words for the page, in the language of the download ({{t.points}} …).
const WORDS = {
  de: { title: 'Rangliste', rank: 'Rang', team: 'Team', points: 'Punkte', missions: 'Missionen', time_left: 'Restzeit',
        thanks: 'Danke fürs Mitspielen!', no_teams: 'In diesem Spiel gab es keine Teams.', team_one: 'Team', team_other: 'Teams', file: 'Rangliste' },
  en: { title: 'Ranking', rank: 'Rank', team: 'Team', points: 'Points', missions: 'Missions', time_left: 'Time left',
        thanks: 'Thanks for playing!', no_teams: 'There were no teams in this game.', team_one: 'team', team_other: 'teams', file: 'Ranking' },
  fr: { title: 'Classement', rank: 'Rang', team: 'Équipe', points: 'Points', missions: 'Missions', time_left: 'Temps restant',
        thanks: 'Merci d’avoir joué !', no_teams: 'Il n’y avait aucune équipe dans cette partie.', team_one: 'équipe', team_other: 'équipes', file: 'Classement' },
  it: { title: 'Classifica', rank: 'Posizione', team: 'Squadra', points: 'Punti', missions: 'Missioni', time_left: 'Tempo residuo',
        thanks: 'Grazie per aver giocato!', no_teams: 'In questa partita non c’erano squadre.', team_one: 'squadra', team_other: 'squadre', file: 'Classifica' },
  es: { title: 'Clasificación', rank: 'Puesto', team: 'Equipo', points: 'Puntos', missions: 'Misiones', time_left: 'Tiempo restante',
        thanks: '¡Gracias por jugar!', no_teams: 'En esta partida no hubo equipos.', team_one: 'equipo', team_other: 'equipos', file: 'Clasificacion' },
};
const fileName = lang => WORDS[pickLang(lang)].file + '.pdf';

// A stored design: null when empty or identical to the built-in one, so a
// location on the default keeps getting its improvements.
function cleanTemplate(html) {
  if (html == null) return null;
  const s = String(html).replace(/\r\n?/g, '\n');
  if (!s.trim() || s.trim() === DEFAULT_TEMPLATE.trim()) return null;
  return s;
}

// ── Template ────────────────────────────────────────────────────────────────
const TAG = /\{\{\s*([#^/]?)\s*([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*|\.)\s*\}\}/g;

function parse(tpl) {
  const root = { children: [] };
  const stack = [root];
  let last = 0, m;
  TAG.lastIndex = 0;
  while ((m = TAG.exec(tpl))) {
    const top = stack[stack.length - 1];
    if (m.index > last) top.children.push(tpl.slice(last, m.index));
    last = TAG.lastIndex;
    const sigil = m[1], name = m[2];
    if (sigil === '#' || sigil === '^') {
      const node = { section: name, inverted: sigil === '^', children: [] };
      top.children.push(node);
      stack.push(node);
    } else if (sigil === '/') {
      // Closes the nearest open section of that name; a stray closing tag is dropped.
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].section === name) { stack.length = i; break; }
      }
    } else {
      top.children.push({ name });
    }
  }
  if (last < tpl.length) stack[stack.length - 1].children.push(tpl.slice(last));
  return root.children;
}

const own = (o, k) => o !== null && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
function lookup(ctx, name) {
  if (name === '.') return ctx[ctx.length - 1];
  const parts = name.split('.');
  for (let i = ctx.length - 1; i >= 0; i--) {
    if (!own(ctx[i], parts[0])) continue;
    let v = ctx[i][parts[0]];
    for (let j = 1; j < parts.length; j++) v = own(v, parts[j]) ? v[parts[j]] : undefined;
    return v;
  }
  return undefined;
}
const printable = v => typeof v === 'string' ? v : (typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };
const escapeHtml = s => s.replace(/[&<>"'`]/g, c => ESC[c]);

function tooBig() { const e = new Error('The filled-in design is too large'); e.code = 'TOO_BIG'; return e; }

function render(tpl, view) {
  const out = [];
  let size = 0, steps = 0;
  const emit = s => { size += s.length; if (size > OUTPUT_MAX) throw tooBig(); out.push(s); };
  const walk = (nodes, ctx) => {
    for (const n of nodes) {
      if (++steps > STEP_MAX) throw tooBig();
      if (typeof n === 'string') { emit(n); continue; }
      if (n.name) { emit(escapeHtml(printable(lookup(ctx, n.name)))); continue; }
      const v = lookup(ctx, n.section);
      const empty = Array.isArray(v) ? v.length === 0 : !v;
      if (n.inverted) { if (empty) walk(n.children, ctx); continue; }
      if (empty) continue;
      if (Array.isArray(v)) for (const item of v) walk(n.children, ctx.concat([item]));
      else if (typeof v === 'object') walk(n.children, ctx.concat([v]));
      else walk(n.children, ctx);
    }
  };
  walk(parse(String(tpl)), [view]);
  return out.join('');
}

// ── Values ──────────────────────────────────────────────────────────────────
// Same as the GM's ranking: minutes:seconds left on the game clock when the
// team had done every mission.
function fmtLeft(ms) {
  const s = Math.max(0, Math.round(Number(ms) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
function fmtDate(ts, lang, short) {
  if (!ts) return '';
  try {
    return new Intl.DateTimeFormat(LOCALES[lang], short
      ? { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: TIME_ZONE }
      : { day: 'numeric', month: 'long', year: 'numeric', timeZone: TIME_ZONE }).format(new Date(ts));
  } catch (e) { return ''; }
}

// rankings: rows of db.getRankings (best first). selfies: Map team id → data: URI.
function buildView({ lang, location, mode, startedAt, rankings, selfies }) {
  lang = pickLang(lang);
  const t = WORDS[lang];
  const teams = (rankings || []).map((r, i) => {
    const name = String(r.name || '');
    return {
      rank: i + 1,
      name,
      initial: (Array.from(name.trim())[0] || '?').toUpperCase(),
      points: Number(r.score) || 0,
      missions_done: Number(r.completed) || 0,
      missions_total: Number(r.assigned) || 0,
      time_left: r.time_left_ms != null ? fmtLeft(r.time_left_ms) : '',
      selfie: (selfies && selfies.get(r.id)) || '',
      is_first: i === 0,
      is_podium: i < 3,
    };
  });
  const one = new Intl.PluralRules(LOCALES[lang]).select(teams.length) === 'one';
  return {
    lang, t,
    title: t.title,
    location: String(location || ''),
    mode: String(mode || ''),
    date: fmtDate(startedAt, lang, false),
    date_short: fmtDate(startedAt, lang, true),
    team_count: teams.length,
    team_count_text: `${teams.length} ${one ? t.team_one : t.team_other}`,
    has_time_left: teams.some(x => x.time_left),
    has_selfies: teams.some(x => x.selfie),
    teams,
    winner: teams[0] || null,
    others: teams.slice(1),
    has_others: teams.length > 1,
    podium: teams.slice(0, 3),
    rest: teams.slice(3),
  };
}

// Made-up teams for the settings preview of a location without a past game.
// One very long name and one with an emoji, so a design gets to see both.
const SAMPLE = [
  { id: 1, name: 'Die Stadtfüchse', score: 1240, completed: 14, assigned: 14, time_left_ms: 754000 },
  { id: 2, name: 'Team Rakete 🚀', score: 1105, completed: 14, assigned: 14, time_left_ms: 185000 },
  { id: 3, name: 'Les Aventuriers', score: 980, completed: 12, assigned: 14 },
  { id: 4, name: 'Die unglaublich schnellen Schnitzeljäger vom Gundeli', score: 875, completed: 11, assigned: 14 },
  { id: 5, name: 'Kaffeeklatsch', score: 640, completed: 9, assigned: 14 },
  { id: 6, name: 'Mission Possible', score: 410, completed: 6, assigned: 14 },
];
const sampleView = (lang, location) => buildView({
  lang, location: location || 'Basel', mode: 'Classic', startedAt: Date.now(), rankings: SAMPLE, selfies: null,
});

// ── Team photos ─────────────────────────────────────────────────────────────
// Phone photos are several MB; twenty of them would make a PDF too heavy to
// mail. Each is scaled so its short side is 360 px (sharp at the sizes the
// design prints) and turned the way the GM turned it.
function transpose(deg) {
  const d = ((Math.round(Number(deg) / 90) % 4) + 4) % 4;
  return d === 1 ? 'transpose=1' : d === 2 ? 'transpose=1,transpose=1' : d === 3 ? 'transpose=2' : null;
}
function photoThumb(abs, rotation) {
  if (!FFMPEG) return Promise.resolve('');
  const vf = [transpose(rotation), 'scale=360:360:force_original_aspect_ratio=increase'].filter(Boolean).join(',');
  return new Promise(resolve => {
    execFile(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-i', abs, '-frames:v', '1', '-vf', vf,
      '-pix_fmt', 'yuvj420p', '-q:v', '5', '-f', 'image2pipe', '-c:v', 'mjpeg', 'pipe:1'],
      { encoding: 'buffer', timeout: 20000, maxBuffer: 8 * 1024 * 1024, windowsHide: true },
      (err, out) => resolve(!err && out && out.length > 200 ? 'data:image/jpeg;base64,' + out.toString('base64') : ''));
  });
}
// teams: rows with id, selfie_path, selfie_rotation. toFile maps a stored path
// to a file inside the game's upload folder (or null). Unreadable photos (an
// HEIC the bundled ffmpeg can't open) simply leave the team on its initial,
// and so do photos not reached within 30 seconds (the job holds a PDF slot).
async function selfieMap(teams, toFile) {
  const out = new Map();
  const jobs = (teams || []).filter(t => t && t.selfie_path);
  const until = Date.now() + 30000;
  let next = 0;
  const worker = async () => {
    while (next < jobs.length && Date.now() < until) {
      const t = jobs[next++];
      const abs = toFile(t.selfie_path);
      if (!abs || !fs.existsSync(abs)) continue;
      const uri = await photoThumb(abs, t.selfie_rotation);
      if (uri) out.set(t.id, uri);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return out;
}

// ── HTML → PDF ──────────────────────────────────────────────────────────────
const DOC_ORIGIN = 'https://ranking-pdf.invalid';   // .invalid never resolves; the page is answered here
const REMOTE_MAX = 60;
const RENDER_TIMEOUT = 30000;
// The page's own rules. Chromium follows a redirect without asking the route
// handler below again (it only sees the first address), but it applies these
// rules to every step: pictures, fonts and styles only over https or inline,
// no frames, objects, scripts or forms. With https only and Chromium's
// certificate check, a redirect can't reach a plain-http or self-signed
// service on this machine or the local network either.
const DOC_CSP = "default-src 'none'; img-src https: data:; font-src https: data:; style-src https: 'unsafe-inline'; base-uri 'none'; form-action 'none'";
const STATIC_TYPES = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.css': 'text/css',
};

// The app's own images, fonts and CSS, so a design can say src="/assets/logo.png"
// in the PDF just as in the preview. Nothing outside public/, no pages, no scripts.
function publicFile(urlPath) {
  let rel; try { rel = decodeURIComponent(urlPath); } catch (e) { return null; }
  if (rel.includes('\0')) return null;
  const abs = path.resolve(PUBLIC_DIR, '.' + rel);
  if (!abs.startsWith(PUBLIC_DIR + path.sep)) return null;
  const type = STATIC_TYPES[path.extname(abs).toLowerCase()];
  if (!type) return null;
  try { if (!fs.statSync(abs).isFile()) return null; } catch (e) { return null; }
  return { abs, type };
}

function publicIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 198 && (b === 18 || b === 19)) return false;
    return true;
  }
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return publicIp(mapped[1]);
    if (v === '::' || v === '::1' || /^f[cd]/.test(v) || /^fe[89ab]/.test(v) || v.startsWith('ff')) return false;
    return true;
  }
  return false;
}
async function allowedRemote(u) {
  if (u.protocol !== 'https:') return false;
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || host === 'localhost' || /\.(localhost|local|internal|invalid|lan|home)$/.test(host)) return false;
  if (net.isIP(host)) return publicIp(host);
  try {
    const addrs = await dns.lookup(host, { all: true });
    return addrs.length > 0 && addrs.every(a => publicIp(a.address));
  } catch (e) { return false; }
}

let chromium = null;
async function launchBrowser() {
  if (process.env.RANKING_PDF_BROWSER === 'none') { const e = new Error('PDF browser switched off'); e.code = 'NO_BROWSER'; throw e; }
  if (!chromium) chromium = require('playwright-core').chromium;
  const base = { headless: true, timeout: 20000, args: ['--disable-gpu', '--disable-extensions', '--no-first-run', '--mute-audio'] };
  // The browser playwright-core installs (chromium-headless-shell), then an
  // installed Chrome or Edge, so a dev machine works without an extra download.
  const tries = [{}, { channel: 'chrome' }, { channel: 'msedge' }];
  if (process.env.RANKING_PDF_CHROME) tries.unshift({ executablePath: process.env.RANKING_PDF_CHROME });
  let last = null;
  for (const t of tries) {
    try { return await chromium.launch({ ...base, ...t }); } catch (e) { last = e; }
  }
  const e = new Error('No browser for PDFs: ' + (last && last.message ? last.message.split('\n')[0] : 'unknown'));
  e.code = 'NO_BROWSER';
  throw e;
}

// At most two PDFs at once (each is a Chromium); a few more may wait.
const SLOTS = 2, QUEUE_MAX = 8;
let running = 0;
const waiting = [];
function inSlot(fn) {
  return new Promise((resolve, reject) => {
    const go = () => {
      running++;
      Promise.resolve().then(fn).then(resolve, reject).finally(() => {
        running--;
        const nxt = waiting.shift();
        if (nxt) nxt();
      });
    };
    if (running < SLOTS) go();
    else if (waiting.length < QUEUE_MAX) waiting.push(go);
    else { const e = new Error('Too many PDFs at once'); e.code = 'BUSY'; reject(e); }
  });
}

function htmlToPdf(html) { return inSlot(() => printPdf(html)); }
// The print itself; callers hold a slot.
async function printPdf(html) {
  const browser = await launchBrowser();
  const killer = setTimeout(() => { browser.close().catch(() => {}); }, RENDER_TIMEOUT);
  try {
    const context = await browser.newContext({ javaScriptEnabled: false, acceptDownloads: false, serviceWorkers: 'block' });
    const page = await context.newPage();
    let served = false, remote = 0;
    await page.route('**/*', async route => {
      const req = route.request();
      let u; try { u = new URL(req.url()); } catch (e) { return route.abort(); }
      let mainNav = true;
      try { mainNav = req.isNavigationRequest() && req.frame() === page.mainFrame(); } catch (e) {}
      if (mainNav && u.origin === DOC_ORIGIN && u.pathname === '/' && !served) {
        served = true;
        return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', headers: { 'Content-Security-Policy': DOC_CSP }, body: html });
      }
      // The page stays the page: a later navigation (a meta refresh) gets
      // "204 No Content", which leaves the document as it is. An abort
      // would print Chromium's error page instead.
      if (mainNav) return route.fulfill({ status: 204, body: '' });
      if (u.origin === DOC_ORIGIN) {
        const f = !req.isNavigationRequest() && publicFile(u.pathname);
        return f ? route.fulfill({ status: 200, contentType: f.type, path: f.abs }) : route.abort();
      }
      if (++remote > REMOTE_MAX) return route.abort();
      return (await allowedRemote(u)) ? route.continue() : route.abort();
    });
    await page.goto(DOC_ORIGIN + '/', { waitUntil: 'domcontentloaded', timeout: 15000 });
    // Web fonts and remote images. A host that is slow or never answers only
    // costs these seconds; the page is then printed with what it has.
    try { await page.waitForLoadState('load', { timeout: 10000 }); } catch (e) {}
    try { await page.waitForLoadState('networkidle', { timeout: 4000 }); } catch (e) {}
    return await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true, tagged: true });
  } finally {
    clearTimeout(killer);
    await browser.close().catch(() => {});
  }
}

// ── For a game ──────────────────────────────────────────────────────────────
// The same game, design and language give the same PDF, so repeated ZIP
// downloads reuse it instead of starting Chromium each time.
const cache = new Map();
const CACHE_MAX = 16;
function cached(key, make) {
  if (cache.has(key)) { const v = cache.get(key); cache.delete(key); cache.set(key, v); return v; }
  const p = make();
  cache.set(key, p);
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
  p.catch(() => cache.delete(key));
  return p;
}
const hashOf = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');

// game: the games row. teams: rows with id, selfie_path, selfie_rotation.
// toFile: stored path → absolute file in the game's folder, or null.
async function fileForGame({ template, lang, location, mode, game, rankings, teams, toFile }) {
  lang = pickLang(lang);
  const tpl = cleanTemplate(template) || DEFAULT_TEMPLATE;
  const startedAt = game.timer_started_at || game.created_at;
  const key = hashOf([tpl, lang, location, mode, startedAt,
    (rankings || []).map(r => [r.id, r.name, r.score, r.completed, r.assigned, r.time_left_ms]),
    (teams || []).map(t => [t.id, t.selfie_path || '', t.selfie_rotation || 0])]);
  // One slot covers the photos (ffmpeg) and the print (Chromium): the ZIP
  // download needs no login, so many at once must queue, not pile up.
  const data = await cached(key, () => inSlot(async () => {
    const selfies = await selfieMap(teams, toFile);
    return printPdf(render(tpl, buildView({ lang, location, mode, startedAt, rankings, selfies })));
  }));
  return { name: fileName(lang), data };
}

module.exports = {
  DEFAULT_TEMPLATE, TEMPLATE_MAX, LANGS, WORDS,
  pickLang, fileName, cleanTemplate, render, buildView, sampleView, selfieMap, htmlToPdf, fileForGame,
};
