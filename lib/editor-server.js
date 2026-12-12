'use strict';
// ── The game editor at its own address ──────────────────────────────────────
// missions-editor.mysterygames.ch lets people write MiSSiONS and Rail
// Adventure games with the GM page's mission editors, without any access to
// the app. It is a second, separate web server in this process: its own port,
// reachable only from this machine, with a Cloudflare tunnel of its own.
//
// What it serves, and nothing more:
//   - the PIN page, and the unlock that checks the PIN (or a password the
//     app's settings accept) and hands out a session cookie;
//   - after unlock: the editor page (gm.html with editor/shim.js in front of
//     it), the page's scripts, the editor handbook, and two helpers that touch
//     no app data: machine translation and QR pictures.
// No route reads or changes games, missions, settings or uploads, and there is
// no live connection. The editor keeps its work in the browser tab until it is
// exported as a file, and the page's security policy lets it talk to nothing
// but this server.
const http    = require('http');
const express = require('express');
const crypto  = require('crypto');
const fs      = require('fs');
const path    = require('path');
const QRCode  = require('qrcode');
const { translate } = require('./translate');

const ROOT       = path.join(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const EDITOR_DIR = path.join(ROOT, 'editor');

const COOKIE            = 'mx_editor';
const SESSION_TTL       = 12 * 60 * 60 * 1000;
const MAX_SESSIONS      = 1000;
const FAIL_WINDOW       = 15 * 60 * 1000;
const FAILS_PER_ADDRESS = 10;            // wrong PINs per address in FAIL_WINDOW
const FAILS_PER_HOUR    = 200;           // wrong PINs from everyone in an hour
const TRANSLATIONS_PER_HOUR = 400;       // per session
// PIN checks share the app's password worker (lib/password-check.js, 8 at a
// time). The editor never takes more than this many of its places, so the
// app's own password checks always get through.
const CHECKS_AT_ONCE = 2;
const LANGS = ['de', 'en', 'fr', 'it', 'es', 'zh'];

// The page may load scripts and styles from the two places gm.html names, map
// tiles from Esri and fonts from Google. It may send requests only to this
// server ('self'), so it cannot reach the app at its own address.
const EDITOR_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://unpkg.com",
  "style-src 'self' 'unsafe-inline' https://unpkg.com https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://unpkg.com https://server.arcgisonline.com",
  "media-src 'self' data: blob:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');
const pinCsp = nonce => [
  "default-src 'none'",
  `script-src 'nonce-${nonce}'`,
  `style-src 'self' 'nonce-${nonce}' https://fonts.googleapis.com`,
  "font-src https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

// Behind the tunnel every request comes from this machine and Cloudflare names
// the real address in a header. The editor listens on this machine only, so a
// request from anywhere else never arrives; tests talk to it directly.
function clientAddress(req) {
  const peer = String(req.socket.remoteAddress || '');
  const local = peer === '127.0.0.1' || peer === '::1' || peer === '::ffff:127.0.0.1';
  const cf = req.headers['cf-connecting-ip'];
  return local && typeof cf === 'string' && cf && cf.length <= 64 ? cf : peer;
}
const isHttps = req => req.secure || req.headers['x-forwarded-proto'] === 'https';
function readCookie(req, name) {
  const prefix = name + '=';
  const hit = String(req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : '';
}
// A request that says where it came from must come from this editor's page.
function sameOrigin(req) {
  const o = req.headers.origin;
  if (!o) return true;
  try { return new URL(o).host === req.headers.host; } catch (e) { return false; }
}

function createEditorApp({ verifyPin }) {
  if (typeof verifyPin !== 'function') throw new Error('editor: verifyPin is required');
  const app = express();
  app.disable('x-powered-by');

  // ── Sessions: a random token in a cookie, kept in memory ─────────────────
  // A restart forgets them; the work itself lives in the browser tab and
  // survives that.
  const sessions = new Map();   // token -> expiry time
  const prune = () => { const now = Date.now(); for (const [t, exp] of sessions) if (exp < now) sessions.delete(t); };
  function openSession() {
    prune();
    while (sessions.size >= MAX_SESSIONS) sessions.delete(sessions.keys().next().value);
    const token = crypto.randomBytes(32).toString('base64url');
    sessions.set(token, Date.now() + SESSION_TTL);
    return token;
  }
  function sessionOf(req) {
    const token = readCookie(req, COOKIE);
    if (!token) return null;
    const exp = sessions.get(token);
    if (!exp) return null;
    if (exp < Date.now()) { sessions.delete(token); return null; }
    return token;
  }
  const cookieTail = req => `; Path=/; HttpOnly; SameSite=Strict${isHttps(req) ? '; Secure' : ''}`;

  // ── Wrong PINs: a few per address, a ceiling for everyone ────────────────
  const fails = new Map();      // address -> times of its wrong PINs
  let failsAll = [];            // times of everyone's wrong PINs in the last hour
  let checking = 0;             // PIN checks running now
  function lockedOut(addr) {
    const now = Date.now();
    const mine = (fails.get(addr) || []).filter(t => t > now - FAIL_WINDOW);
    if (mine.length) fails.set(addr, mine); else fails.delete(addr);
    failsAll = failsAll.filter(t => t > now - 60 * 60 * 1000);
    return mine.length >= FAILS_PER_ADDRESS || failsAll.length >= FAILS_PER_HOUR;
  }
  function noteFail(addr) {
    const now = Date.now();
    fails.set(addr, [...(fails.get(addr) || []), now]);
    failsAll.push(now);
    if (fails.size > 5000) for (const [a, ts] of fails) if (!ts.some(t => t > now - FAIL_WINDOW)) fails.delete(a);
  }

  // ── Headers on every answer ──────────────────────────────────────────────
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
      'X-Robots-Tag': 'noindex, nofollow',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Resource-Policy': 'same-origin',
    });
    next();
  });

  app.get('/robots.txt', (req, res) => res.type('text/plain').send('User-agent: *\nDisallow: /\n'));

  // ── The page: PIN page while locked, the editor once unlocked ────────────
  app.get('/', (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!sessionOf(req)) return sendPinPage(res);
    let html;
    try { html = editorPage(); }
    catch (e) { console.error('Editor page:', e.message); return res.status(500).type('text/plain').send('Editor unavailable'); }
    res.set('Content-Security-Policy', EDITOR_CSP).type('html').send(html);
  });

  app.post('/unlock', express.json({ limit: '2kb' }), async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!sameOrigin(req)) return res.status(403).json({ error: 'forbidden' });
    const addr = clientAddress(req);
    if (lockedOut(addr)) return res.status(429).json({ error: 'too_many' });
    if (checking >= CHECKS_AT_ONCE) return res.status(429).json({ error: 'busy' });
    const pin = req.body && typeof req.body.pin === 'string' ? req.body.pin : '';
    let ok = false;
    if (pin && pin.length <= 200) {
      checking++;
      try { ok = (await verifyPin(pin)) === true; } catch (e) { ok = false; } finally { checking--; }
    }
    if (!ok) { noteFail(addr); return res.status(401).json({ error: 'wrong' }); }
    fails.delete(addr);
    res.append('Set-Cookie', `${COOKIE}=${openSession()}${cookieTail(req)}`);
    res.json({ ok: true });
  });

  app.post('/lock', (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!sameOrigin(req)) return res.status(403).json({ error: 'forbidden' });
    const token = readCookie(req, COOKIE);
    if (token) sessions.delete(token);
    res.append('Set-Cookie', `${COOKIE}=; Max-Age=0${cookieTail(req)}`);
    res.json({ ok: true });
  });

  // Styles and pictures: the PIN page needs them before unlock. They are the
  // same public files the app serves.
  const staticOpts = { index: false, dotfiles: 'ignore', fallthrough: false, maxAge: '1h' };
  app.use('/css', express.static(path.join(PUBLIC_DIR, 'css'), staticOpts));
  app.use('/assets', express.static(path.join(PUBLIC_DIR, 'assets'), staticOpts));

  // ── Everything below needs an unlocked session ───────────────────────────
  app.use((req, res, next) => {
    if (sessionOf(req)) return next();
    res.set('Cache-Control', 'no-store').status(401).type('text/plain').send('Locked');
  });

  app.get('/editor-shim.js', (req, res) => {
    res.set('Cache-Control', 'no-cache').type('application/javascript');
    res.sendFile(path.join(EDITOR_DIR, 'shim.js'));
  });
  app.use('/js', express.static(path.join(PUBLIC_DIR, 'js'), staticOpts));
  app.use('/manuals', express.static(path.join(EDITOR_DIR, 'manuals'), staticOpts));

  const translateUse = new Map();   // session token -> times of its requests
  app.post('/translate', express.json({ limit: '64kb' }), async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!sameOrigin(req)) return res.status(403).json({ error: 'forbidden' });
    const token = sessionOf(req), now = Date.now();
    const mine = (translateUse.get(token) || []).filter(t => t > now - 60 * 60 * 1000);
    if (mine.length >= TRANSLATIONS_PER_HOUR) return res.status(429).json({ error: 'too_many' });
    mine.push(now); translateUse.set(token, mine);
    if (translateUse.size > MAX_SESSIONS) for (const t of translateUse.keys()) if (!sessions.has(t)) translateUse.delete(t);
    const { text, fromLang, toLangs } = req.body || {};
    if (typeof text !== 'string' || !text.trim() || text.length > 5000 || !LANGS.includes(fromLang)
        || !Array.isArray(toLangs) || !toLangs.length || toLangs.length > LANGS.length || toLangs.some(l => !LANGS.includes(l))) {
      return res.status(400).json({ error: 'Missing params' });
    }
    const r = await translate({ text, fromLang, toLangs });
    if (r.error) return res.status(502).json({ error: r.error });
    res.json(r.out);
  });

  app.get('/qr.png', (req, res) => {
    const text = String(req.query.text || '').slice(0, 512);
    if (!text) return res.status(400).end();
    const size = Math.min(1200, Math.max(120, parseInt(req.query.size, 10) || 400));
    QRCode.toBuffer(text, { errorCorrectionLevel: 'H', width: size, margin: 2 }, (err, buf) => {
      if (err) return res.status(500).end();
      res.set('Cache-Control', 'private, max-age=3600').type('png').end(buf);
    });
  });

  app.use((req, res) => res.status(404).type('text/plain').send('Not found'));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err && (err.status || err.statusCode) === 404 ? 404 : (err && err.type === 'entity.too.large' ? 413 : 400);
    res.status(status).type('text/plain').send(status === 404 ? 'Not found' : 'Bad request');
  });

  return app;
}

// ── The editor page: gm.html with the shim in front ─────────────────────────
// The shim (editor/shim.js) runs before anything else on the page. It answers
// the page's data requests from the browser's memory instead of a server and
// keeps nothing once the tab is gone. The live connection and the PDF library
// are left out; the editor uses neither.
let pageCache = null;           // { mtimeMs, html }
function editorPage() {
  const file = path.join(PUBLIC_DIR, 'gm.html');
  const { mtimeMs } = fs.statSync(file);
  if (pageCache && pageCache.mtimeMs === mtimeMs) return pageCache.html;
  let html = fs.readFileSync(file, 'utf8');
  const head = /<meta charset="UTF-8">/i;
  if (!head.test(html)) throw new Error('gm.html has no <meta charset="UTF-8"> to put the shim after');
  html = html.replace(head, m => `${m}\n<script src="/editor-shim.js"></script>\n<meta name="robots" content="noindex, nofollow">`);
  html = html.replace(/<script src="\/socket\.io\/socket\.io\.js"><\/script>\r?\n?/, '');
  html = html.replace(/<script src="https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/jspdf\/[^"]+"><\/script>\r?\n?/, '');
  html = html.replace(/<title>[^<]*<\/title>/, '<title>MiSSiONS Editor</title>');
  pageCache = { mtimeMs, html };
  return html;
}

let pinCache = null;            // { mtimeMs, html }
function sendPinPage(res) {
  const file = path.join(EDITOR_DIR, 'pin.html');
  const { mtimeMs } = fs.statSync(file);
  if (!pinCache || pinCache.mtimeMs !== mtimeMs) pinCache = { mtimeMs, html: fs.readFileSync(file, 'utf8') };
  const nonce = crypto.randomBytes(16).toString('base64');
  res.set('Content-Security-Policy', pinCsp(nonce)).type('html').send(pinCache.html.replace(/\{\{NONCE\}\}/g, nonce));
}

// Starts the editor's own server. A port that is taken costs the editor only:
// the app keeps running. The server never holds the process open by itself.
function startEditorServer({ port, host = '127.0.0.1', verifyPin }) {
  const server = http.createServer(createEditorApp({ verifyPin }));
  server.on('error', e => console.warn(`Editor not started on ${host}:${port}: ${e.code || e.message}`));
  server.listen(port, host, () => console.log(`✏️   Editor: http://${host === '127.0.0.1' ? 'localhost' : host}:${port}/`));
  server.unref();
  return server;
}

module.exports = { createEditorApp, startEditorServer };
