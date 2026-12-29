'use strict';
const express    = require('express');
const http       = require('http');
const { Server } = require('socket.io');
const multer     = require('multer');
const QRCode     = require('qrcode');
const path       = require('path');
const fs         = require('fs');
const crypto     = require('crypto');
const { v4: uuidv4 } = require('uuid');
const cron       = require('node-cron');
const db         = require('./db/database');
const collage    = require('./lib/collage');
const rankingPdf = require('./lib/ranking-pdf');
const profanity  = require('./lib/profanity');
const lastUpdate = require('./lib/last-update');
const { translate, askable } = require('./lib/translate');

const app    = express();
const server = http.createServer(app);
const io     = new Server(server, { cors: { origin: '*' } });
const PORT   = process.env.PORT || 3001;
// UPLOAD_DIR is overridable via env so the handbook capture scripts can
// point at a throw-away fixture directory without touching production media.
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
// How long anything a team sent is kept, counted from the creation of its game.
// Players are promised this when they join (public/js/privacy-notice.js), so
// change both together, and give every new copy of player data the same end.
const GAME_KEEP_HOURS = 72;

const storage = multer.diskStorage({
  // A game's files go in a folder named after it. The ID comes from the address,
  // so only a plain name becomes a folder; anything else lands in misc/, where
  // the route then refuses it.
  destination: (req,file,cb) => { const g=String(req.params.gameId||''); const d=path.join(UPLOAD_DIR,/^[A-Za-z0-9_-]+$/.test(g)?g:'misc'); fs.mkdirSync(d,{recursive:true}); cb(null,d); },
  // The extension comes from the uploader's own file name, so only a plain one
  // (.jpg, .heic, .mov…) is kept: a name like "a.jpg'x" would carry a quote into
  // every page that prints the stored path.
  filename: (req,file,cb) => {
    let ext=path.extname(file.originalname).toLowerCase();
    if(!/^\.[a-z0-9]{1,8}$/.test(ext)) ext=file.mimetype.includes('video')?'.mp4':'.jpg';
    cb(null,`${uuidv4()}${ext}`);
  }
});
// Every upload route also checks a password sent as a form field, once multer
// has read the form (see checkBodyPassword).
const _upload      = multer({ storage, limits: { fileSize: 200*1024*1024 } });
const upload = {
  single: (...a) => [_upload.single(...a), checkBodyPassword],
  array:  (...a) => [_upload.array(...a),  checkBodyPassword],
  fields: (...a) => [_upload.fields(...a), checkBodyPassword],
  any:    (...a) => [_upload.any(...a),    checkBodyPassword],
};
const uploadSingle = multer({ dest: path.join(UPLOAD_DIR,'templates'), limits: { fileSize: 20*1024*1024 } });

// ── Stored media paths ──────────────────────────────────────────────────────
// A team's photo or video is stored as "<gameId>/<uuid>.<ext>", the name the
// upload route gives it. Rail Adventure phones send that path back when they
// complete a mission, so it arrives from outside: it is only accepted in exactly
// that form, for that game, for a file that is there. Every place that deletes
// or reads a stored path also makes sure it stays inside the uploads folder.
const MEDIA_FILE_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{1,8}$/;
function isGameMediaPath(gameId, rel){
  if(typeof rel !== 'string') return false;
  const cut = rel.indexOf('/');
  return cut > 0 && rel.slice(0, cut) === String(gameId) && MEDIA_FILE_NAME.test(rel.slice(cut + 1));
}
// The file a stored path names, or null when the path would leave the uploads folder.
function uploadFile(rel){
  if(!rel || typeof rel !== 'string') return null;
  const root = path.resolve(UPLOAD_DIR);
  const abs = path.resolve(root, rel);
  return abs.startsWith(root + path.sep) ? abs : null;
}

app.use(express.json({ limit: '50mb' }));
app.use(checkBodyPassword);

// A refused upload leaves nothing behind. Multer writes a file to disk before
// the route has decided, so whenever the answer is an error, the files still
// where multer put them are removed. A route that keeps a file moves it or
// answers with success.
app.use((req, res, next) => {
  res.on('finish', () => {
    if(res.statusCode < 400) return;
    const files = req.file ? [req.file] : Array.isArray(req.files) ? req.files : Object.values(req.files || {}).flat();
    for(const f of files) if(f && f.path) fs.unlink(f.path, () => {});
  });
  next();
});

// ── Baseline security headers ───────────────────────────────────────────────
// Deliberately conservative: no Content-Security-Policy here. The pages load
// Leaflet from a CDN, Google Fonts, inline <script>/<style>, and data:/blob:
// images — a CSP strict enough to be worth adding would need careful testing
// against all of that, so it's intentionally left out to avoid breaking the
// app. These three headers are safe everywhere and cost nothing at runtime.
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');     // don't MIME-sniff uploads into executable types
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');         // clickjacking guard for the GM dashboard
  res.setHeader('Referrer-Policy', 'no-referrer');        // don't leak the (tunnel) URL to third parties
  next();
});

// ── Pages carry a fingerprint of their own CSS and JS ───────────────────────
// Pages linked their stylesheet as app.css?v=2.4.56, a stamp that only helps
// if someone remembers to change it, and nobody had since 2.4.56. Cloudflare
// tells browsers to keep CSS and JS for four hours, so a release that changed
// markup and styles together put the new markup on the old styles (v2.6.7:
// the settings-menu toggle came out as a bare white box). The stamp is now a
// hash of the file itself, written into each page as it is served, and pages
// are revalidated on every load so a new stamp reaches the browser at once.
const PUBLIC_DIR = path.join(__dirname, 'public');
const assetHashes = new Map();   // '/css/app.css' -> { mtime, hash }
function assetHash(rel) {
  const file = path.join(PUBLIC_DIR, rel);
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return null;
  let st;
  try { st = fs.statSync(file); } catch (e) { return null; }
  const hit = assetHashes.get(rel);
  if (hit && hit.mtime === st.mtimeMs) return hit.hash;
  const hash = crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 10);
  assetHashes.set(rel, { mtime: st.mtimeMs, hash });
  return hash;
}
// Same-origin /css/ and /js/ references only; CDN links are left alone.
const ASSET_REF = /(["'])(\/(?:css|js)\/[\w./-]+?\.(?:css|js))(?:\?v=[^"'#]*)?\1/g;
function sendPage(res, name) {
  fs.readFile(path.join(PUBLIC_DIR, name), 'utf8', (err, html) => {
    if (err) return res.status(404).end();
    html = html.replace(ASSET_REF, (m, q, rel) => {
      const h = assetHash(rel);
      return h ? `${q}${rel}?v=${h}${q}` : m;
    });
    res.setHeader('Cache-Control', 'no-cache');
    res.type('html').send(html);
  });
}
// Any page in public/ by its own name. The pattern admits no slash and no dot
// before .html, so nothing outside public/ can be named.
app.get(/^\/[\w-]+\.html$/, (req, res, next) => {
  const name = req.path.slice(1);
  if (!fs.existsSync(path.join(PUBLIC_DIR, name))) return next();
  sendPage(res, name);
});

app.use(express.static(PUBLIC_DIR));

// Uploaded media is user-supplied. Serve it with nosniff (set above) AND force
// anything that isn't a recognised image/video to download instead of render,
// so a team can't upload an .html/.svg payload and get a same-origin script
// execution via its /uploads URL. Images/videos still display inline as normal.
app.use('/uploads', express.static(UPLOAD_DIR, {
  setHeaders: (res, filePath) => {
    if (!/\.(jpe?g|png|gif|webp|mp4|webm|mov|m4v)$/i.test(filePath)) {
      res.setHeader('Content-Disposition', 'attachment');
    }
    // A .mov is an MP4 in all but name to a browser. Named as QuickTime, Firefox
    // refuses to play it at all. New uploads are stored as .mp4 (see Uploaded
    // videos); this is for the ones from before, or that could not be rewritten.
    if (/\.mov$/i.test(filePath)) res.setHeader('Content-Type', 'video/mp4');
    // Team media is written once under a UUID filename and never rewritten, so
    // it can be cached hard. This is what makes the GM-side prefetch pay off:
    // a clip pulled in when it arrives is served from disk on review instead of
    // being re-fetched (a 200 MB video over a slow uplink took ages otherwise).
    // Rotation is stored as metadata and applied via CSS, so the bytes really
    // are immutable. Deliberately scoped to UUID names — themes/templates and
    // regenerated files keep the default revalidate-every-time behaviour.
    // No longer than the game is kept, so no browser shows a photo for months
    // after it was deleted here.
    if (/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpe?g|png|gif|webp|mp4|webm|mov|m4v)$/i.test(filePath)) {
      res.setHeader('Cache-Control', `private, max-age=${GAME_KEEP_HOURS * 60 * 60}, immutable`);
    }
  },
}));

function getTimerState(game) {
  const now = Date.now();
  const started = !!game.timer_started_at;   // false until the GM starts the timer
  // Ended games show 0
  if (game.status === 'ended') return { remaining: 0, running: false, total: game.timer_duration, started };
  const elapsed = game.timer_running && game.timer_started_at
    ? now - game.timer_started_at : (game.timer_paused_elapsed||0);
  return { remaining: Math.max(0,Math.floor((game.timer_duration*1000 - elapsed)/1000)), running:!!game.timer_running, total:game.timer_duration, started };
}

// Play actions (submissions, completes, captures, scans, answers) are open only
// while the game is actually running. Returns null when play is open, or the
// reason it is not, which doubles as the error code sent to the player.
//
// `timer_started_at` is set on the first start and never cleared, so it only
// answers "has it begun". On its own it let teams keep uploading after the
// clock ran out, which is what this closes.
function playBlocked(gameId) {
  const g = db.getGame(gameId);
  if (!g) return 'no_game';
  if (!g.timer_started_at) return 'not_started';
  if (g.status === 'ended') return 'ended';
  // The sweep that flips status to 'ended' runs on a one-second interval, so
  // the clock can already be at zero a moment before the row says so.
  if (getTimerState(g).remaining <= 0) return 'ended';
  return null;
}

// ── GM authentication ───────────────────────────────────────────────────────
// A request is GM-authenticated if it presents EITHER a valid long-lived token
// (Authorization: Bearer <tok>, or body.token) OR the raw password (body
// .password). Accepting both keeps every existing client working unchanged
// while letting the dashboard stop resending the password on every call.
// Despite the name, this is the Settings login, and that is for managers only:
// nothing a GM does while running a game may require it. Deleting a whole game
// is a manager action and keeps it.
function requestToken(req){
  const hdr = req.headers['authorization'] || '';
  return (hdr.startsWith('Bearer ') ? hdr.slice(7) : null) || (req.body && req.body.token);
}
function isGmAuthed(req){
  if(db.verifyGmToken(requestToken(req))) return true;
  // The password was checked before the route ran (checkBodyPassword).
  return !!(req.body && req.body.password) && req[PW_OK] === true;
}
// ── The password, checked off the main thread ───────────────────────────────
// bcrypt is slow on purpose, about half a second on a Raspberry Pi. Checked
// inline, every request carrying a password held up every other request, so a
// stream of wrong passwords could freeze all live games. It now runs in a
// worker thread (lib/password-check.js) before the route, and isGmAuthed only
// reads the answer. A valid token skips it, as before.
const PW_OK = Symbol('passwordOk');
// A team's own 3-digit password goes to these two routes. It is not the
// manager's, so it is not checked against the manager password.
const TEAM_PASSWORD_ROUTE = /^\/api\/games\/[^/]+\/teams\/[^/]+\/(password|verify-password)$/;
async function checkBodyPassword(req, res, next){
  const pw = req.body && req.body.password;
  if(pw && req[PW_OK] === undefined && !TEAM_PASSWORD_ROUTE.test(req.path) && !db.verifyGmToken(requestToken(req))){
    try { req[PW_OK] = await db.verifyPasswordAsync(pw); } catch(e) { req[PW_OK] = false; }
  }
  next();
}

const TEAM_ACCESS_TTL = 30 * 24 * 60 * 60 * 1000;
function requestCookie(req,name){
  const prefix=encodeURIComponent(name)+'=';
  return String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(prefix))?.slice(prefix.length)||'';
}
function hasTeamPasswordAccess(req,teamId){
  const token=requestCookie(req,`team_access_${teamId}`);
  return !!token && db.hasTeamJoinSession(teamId,token);
}
function grantTeamPasswordAccess(req,res,teamId){
  const token=crypto.randomBytes(32).toString('hex');
  const expiresAt=Date.now()+TEAM_ACCESS_TTL;
  db.createTeamJoinSession(teamId,token,expiresAt);
  const secure=req.secure || req.headers['x-forwarded-proto']==='https' ? '; Secure' : '';
  res.append('Set-Cookie',`team_access_${teamId}=${token}; Path=/; Max-Age=${Math.floor(TEAM_ACCESS_TTL/1000)}; HttpOnly; SameSite=Lax${secure}`);
}

// ── A team belongs to its game ──────────────────────────────────────────────
// A player is known by nothing more than the team ID in their link, and team
// IDs simply count up. Lookups went by team ID alone, so editing the link let
// a player read or act as any team in any game: upload or submit as them,
// delete their drafts, post in their chat. Now, whenever a request names a
// game and a team, the team must be in that game. That covers a team in the
// path (app.param) and in a JSON body or the query (the middleware below);
// multipart routes check once multer has read the form (see /cr/capture).
const TEAM_FIELDS = ['teamId', 'targetTeamId', 'freezerTeamId', 'frozenTeamId'];
function teamInGame(gameId, teamId){
  if(teamId === undefined || teamId === null || teamId === '') return true;   // no team named
  const team = db.getTeam(String(teamId));
  return !!team && team.game_id === gameId;
}
app.param('teamId', (req,res,next,teamId) => {
  if(req.params.gameId === undefined || teamInGame(req.params.gameId, teamId)) return next();
  res.status(404).json({error:'Not found'});
});
app.use('/api/games/:gameId', (req,res,next) => {
  const body = req.body || {};
  if(TEAM_FIELDS.every(f => teamInGame(req.params.gameId, body[f])) && teamInGame(req.params.gameId, req.query.teamId)) return next();
  res.status(404).json({error:'Not found'});
});

// ── Settings ──────────────────────────────────────────────────────────────────
app.get('/api/setup-status', (req,res) => res.json({isSetup:true}));
app.post('/api/setup',       (req,res) => res.json({success:true}));
// On success, also hand back a long-lived token the client can use instead of
// resending the password. Old clients that ignore `token` keep working.
app.post('/api/settings/verify', async (req,res) => {
  // Checked before the route ran, unless the request also held a valid token.
  let valid = req[PW_OK];
  if(valid === undefined){ try { valid = await db.verifyPasswordAsync(req.body.password); } catch(e) { valid = false; } }
  valid = valid === true;
  res.json({valid, token: valid ? db.issueGmToken() : null});
});
app.post('/api/settings/change-password', async (req,res) => {
  let success = false;
  try { success = await db.changePasswordAsync(req.body.oldPassword,req.body.newPassword); } catch(e) {}
  // Keep existing GM sessions valid after a password change (token secret is
  // independent of the password). Return a fresh token for convenience.
  res.json({success, token: success ? db.issueGmToken() : null});
});
app.get('/api/settings',  (req,res) => res.json(db.getSettings()));
// The PIN of the editor at its own address (lib/editor-server.js). It is kept
// as a hash; Settings only learn whether one is set.
app.get('/api/settings/editor-pin', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  res.json({set: db.editorPinSet()});
});
app.post('/api/settings/editor-pin', async (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  const pin = typeof req.body.pin === 'string' ? req.body.pin : '';
  if(pin !== pin.trim() || pin.length < 8 || pin.length > 64) return res.status(400).json({error:'pin_format'});
  await db.setEditorPinAsync(pin);
  res.json({success:true});
});
app.delete('/api/settings/editor-pin', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  db.clearEditorPin();
  res.json({success:true});
});
app.put('/api/settings',  (req,res) => {
  const {password,token,...s} = req.body;  // strip auth fields so they aren't persisted as settings
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  db.updateSettings(s); res.json({success:true});
});

// Tunnel detection - try multiple methods
app.get('/api/detect-tunnel', async (req,res) => {
  // Method 1: read tunnel-url.txt written by the bat file
  try {
    const urlFile = path.join(__dirname,'tunnel-url.txt');
    if (fs.existsSync(urlFile)) {
      const content = fs.readFileSync(urlFile,'utf8');
      const match = content.match(/https:\/\/[a-z0-9\-]+\.trycloudflare\.com/i);
      if (match) return res.json({url: match[0]});
    }
  } catch(e) {}
  // Method 2: cloudflared API
  for (const port of [2999,8081,8080]) {
    try {
      const r = await fetch(`http://localhost:${port}/quicktunnel`, {signal:AbortSignal.timeout(800)});
      const d = await r.json();
      if (d.hostname) return res.json({url:`https://${d.hostname}`});
    } catch(e) {}
  }
  res.json({url:null});
});

// Template upload
app.post('/api/settings/template', uploadSingle.single('template'), (req,res) => {
  if (!req.file) return res.status(400).json({error:'No file'});
  const dest = path.join(UPLOAD_DIR,'templates', req.file.filename + path.extname(req.file.originalname||'.png'));
  fs.renameSync(req.file.path, dest);
  const relPath = `templates/${req.file.filename}${path.extname(req.file.originalname||'.png')}`;
  const size = req.body.size || 'A4';
  const lang = req.body.lang || 'de';
  // Save with lang key (new) and also legacy key (backward compat for de)
  db.setSetting(`qr_template_${lang}_${size}`, relPath);
  if (lang === 'de') db.setSetting(`qr_template_${size}`, relPath); // legacy
  res.json({success:true, path:relPath});
});

// Auto-translate via MyMemory (free, no API key required). All its buttons are in
// the settings, so it asks for the Settings login: the free texts of a day are
// counted for this server as a whole and are kept for them. Should a GM ever need it
// while a game runs, it needs another way in than that login.
app.post('/api/translate', async (req,res) => {
  if (!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  if (!askable(req.body)) return res.status(400).json({error:'Missing params'});
  const {text, fromLang, toLangs} = req.body;
  const r = await translate({text, fromLang, toLangs});
  if (r.error) return res.status(502).json({error: r.error});
  res.json(r.out);
});

// ── Update from GitHub ────────────────────────────────────────────────────────
app.post('/api/update', async (req,res) => {
  const { password } = req.body;
  if (!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  const { execFile } = require('child_process');
  const appDir = __dirname;
  const log = [];

  const quoteArg = v => /\s/.test(String(v)) ? JSON.stringify(String(v)) : String(v);
  const run = (cmd, args = [], opts = {}) => new Promise((resolve) => {
    log.push(`$ ${[cmd, ...args].map(quoteArg).join(' ')}`);
    execFile(cmd, args, {
      cwd: appDir,
      timeout: opts.timeout || 10 * 60 * 1000,
      maxBuffer: 10 * 1024 * 1024
    }, (err, stdout, stderr) => {
      if (stdout && stdout.trim()) log.push(stdout.trim());
      if (stderr && stderr.trim()) log.push(stderr.trim());
      resolve({ ok: !err, stdout: stdout || '', stderr: stderr || '', err });
    });
  });

  const fail = (msg) => {
    log.push(msg);
    return res.json({success:false, log:log.join('\n')});
  };

  const normalizeRepoUrl = (url) => {
    const value = String(url || '').trim();
    if (!value) return null;
    if (/^git@github\.com:[^/\s]+\/[^/\s]+(?:\.git)?$/i.test(value)) return value;
    const match = value.match(/^https:\/\/github\.com\/([^/\s]+)\/([^/\s#?]+?)(?:\.git)?\/?$/i);
    if (!match) return false;
    return `https://github.com/${match[1]}/${match[2].replace(/\.git$/i, '')}.git`;
  };

  log.push('Starting update...');

  const insideRepo = await run('git', ['rev-parse', '--is-inside-work-tree']);
  if (!insideRepo.ok || insideRepo.stdout.trim() !== 'true') {
    return fail('Update failed: this installation is not a Git checkout. Install with git clone or set up a Git remote first.');
  }

  const settings = db.getSettings();
  const configuredRepo = normalizeRepoUrl(settings.github_url);
  if (configuredRepo === false) {
    return fail('Update failed: the configured GitHub repository URL is invalid. Use https://github.com/user/repo.git');
  }
  if (configuredRepo) {
    const remotes = await run('git', ['remote']);
    if (!remotes.ok) return fail('Update failed: could not read Git remotes.');
    const remoteArgs = remotes.stdout.split(/\r?\n/).includes('origin')
      ? ['remote', 'set-url', 'origin', configuredRepo]
      : ['remote', 'add', 'origin', configuredRepo];
    const remoteOk = await run('git', remoteArgs);
    if (!remoteOk.ok) return fail('Update failed: could not configure the GitHub remote.');
  }

  // Short-circuit when already on the latest commit. ls-remote queries the
  // remote tip directly and touches no local refs, so this works even when
  // the app directory is also the machine you push from — where a normal
  // fetch can hit a benign "cannot lock ref 'refs/remotes/origin/main'".
  const remoteRef = await run('git', ['ls-remote', 'origin', 'refs/heads/main']);
  if (remoteRef.ok && remoteRef.stdout.trim()) {
    const remoteSha = remoteRef.stdout.trim().split(/\s+/)[0];
    const headSha = (await run('git', ['rev-parse', 'HEAD'])).stdout.trim();
    if (remoteSha && headSha && remoteSha === headSha) {
      log.push(`Already up to date — running the latest version (${remoteSha.slice(0, 7)}). No restart needed.`);
      return res.json({ success: true, upToDate: true, log: log.join('\n') });
    }
  }

  // Refuse to update while any game is still live (waiting or running). The app
  // may only update once every game is ended — pulling new code + restarting
  // mid-game would disrupt players.
  const activeGames = db.getActiveGames();
  if (activeGames.length) {
    log.push(`Update blocked: ${activeGames.length} game(s) still running or waiting. Finish all games first.`);
    return res.json({ success:false, blocked:'games_active', activeCount: activeGames.length, log: log.join('\n') });
  }

  const dirty = await run('git', ['status', '--porcelain', '--untracked-files=no']);
  if (!dirty.ok) return fail('Update failed: could not inspect the local Git status.');
  if (dirty.stdout.trim()) {
    log.push('Local tracked changes detected. Saving them to git stash before updating.');
    const stash = await run('git', ['stash', 'push', '-m', `missions-app auto-update ${new Date().toISOString()}`]);
    if (!stash.ok) return fail('Update failed: could not stash local tracked changes.');
  }

  const fetch = await run('git', ['fetch', '--prune', 'origin', 'main'], {timeout: 15 * 60 * 1000});
  if (!fetch.ok) return fail('Update failed: could not fetch origin/main from GitHub.');

  const hasMain = await run('git', ['rev-parse', '--verify', 'main']);
  const checkoutArgs = hasMain.ok ? ['checkout', 'main'] : ['checkout', '-B', 'main', 'origin/main'];
  const checkout = await run('git', checkoutArgs);
  if (!checkout.ok) return fail('Update failed: could not switch to the main branch.');

  const merge = await run('git', ['merge', '--ff-only', 'origin/main']);
  if (!merge.ok) return fail('Update failed: local main has diverged from origin/main. Resolve the Git history manually, then try again.');

  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const npmArgs = fs.existsSync(path.join(appDir, 'package-lock.json'))
    ? ['ci', '--omit=dev']
    : ['install', '--omit=dev'];
  let npm = await run(npmCmd, npmArgs, {timeout: 20 * 60 * 1000});
  // npm ci pre-wipes node_modules. On Linux the running server holds
  // binaries from packages like ffmpeg-static open via require(), which can
  // leave one file behind and trigger ENOTEMPTY / EBUSY / ETXTBSY when npm
  // tries to rmdir. Recover by force-wiping node_modules and falling back
  // to a plain `npm install` (which doesn't pre-wipe and is more tolerant
  // of busy files on a re-create).
  if (!npm.ok && /ENOTEMPTY|EBUSY|ETXTBSY/.test(npm.stderr + npm.stdout)) {
    log.push('npm ci could not clear node_modules. Wiping and retrying with npm install.');
    const wipe = process.platform === 'win32'
      ? await run('cmd', ['/c', 'rmdir', '/s', '/q', 'node_modules'], {timeout: 5 * 60 * 1000})
      : await run('sh',  ['-c', 'rm -rf node_modules'],                {timeout: 5 * 60 * 1000});
    if (!wipe.ok) return fail('Update failed: could not clear node_modules before retry.');
    npm = await run(npmCmd, ['install', '--omit=dev', '--no-audit', '--no-fund'], {timeout: 20 * 60 * 1000});
  }
  if (!npm.ok) return fail('Update failed: dependencies could not be installed.');

  log.push('Update complete. Restarting...');
  res.json({success:true, log:log.join('\n')});
  // Restart gracefully after response sent
  setTimeout(() => process.exit(0), 1000);
});

app.get('/api/version', (req,res) => {
  const { execSync } = require('child_process');
  let version = 'v1.0.0';
  let commit = '';
  try { commit = execSync('git rev-parse --short HEAD', {cwd:__dirname}).toString().trim(); } catch(e) {}
  try {
    const pkg = require('./package.json');
    version = 'v' + (pkg.version || '1.0.0');
  } catch(e) {}
  res.json({ version, commit, full: commit ? `${version} (${commit})` : version });
});

// Lightweight, non-mutating "is there an update?" probe used by the GM page on
// load. Compares the deployed commit to origin/main via ls-remote (no fetch, no
// working-tree changes). Cached 60s so repeated page loads don't hammer GitHub.
// Public on purpose — it only reveals version/commit info — while the actual
// /api/update stays password- and game-gated.
let _updCheckCache = { t: 0, data: null };
// What the last update brought (lib/last-update.js). Recorded once per start; the
// check below waits for it, so the page never reads the state from before.
const _lastUpdateReady = lastUpdate.recordInstalled(__dirname, db).catch(e => console.warn('[update] could not record the installed version:', e.message));
app.get('/api/update/check', async (req, res) => {
  await _lastUpdateReady;
  const activeGames = db.getActiveGames().length;
  const live = () => ({ activeGames, lastUpdate: lastUpdate.readLastUpdate(db) });
  if (_updCheckCache.data && (Date.now() - _updCheckCache.t) < 60000) {
    return res.json({ ..._updCheckCache.data, ...live() });
  }
  const { execFile } = require('child_process');
  const run = (cmd, args) => new Promise(r => execFile(cmd, args,
    { cwd: __dirname, timeout: 15000, maxBuffer: 1024 * 1024 },
    (e, out) => r({ ok: !e, out: (out || '').trim() })));

  let version = '';
  try { version = 'v' + (JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')).version || ''); } catch(e) {}
  const inRepo = await run('git', ['rev-parse', '--is-inside-work-tree']);
  if (!inRepo.ok || inRepo.out !== 'true') {
    return res.json({ updateAvailable: false, error: 'not_a_git_checkout', currentVersion: version, ...live() });
  }
  const head = (await run('git', ['rev-parse', 'HEAD'])).out;
  const remote = await run('git', ['ls-remote', 'origin', 'refs/heads/main']);
  if (!remote.ok || !remote.out) {
    return res.json({ updateAvailable: false, error: 'check_failed', currentVersion: version, currentCommit: head.slice(0,7), ...live() });
  }
  const remoteSha = remote.out.split(/\s+/)[0] || '';
  const updateAvailable = !!(remoteSha && head && remoteSha !== head);
  // Changelog: the commit subjects between what's installed and what's on the
  // remote — i.e. exactly what this update would bring. Needs a fetch first;
  // ls-remote above only hands back the SHA. Cached with the rest of the
  // response (60 s), so this runs at most once a minute.
  let changes = [], newVersion = '';
  if (updateAvailable) {
    const fetched = await run('git', ['fetch', '--quiet', 'origin', 'main']);
    if (fetched.ok) {
      const log = await run('git', ['log', 'HEAD..FETCH_HEAD', '--no-merges', '--format=%s']);
      if (log.ok && log.out) {
        changes = log.out.split(/\r?\n/).map(s => s.trim()).filter(Boolean).slice(0, 60);
      }
      // The version the update would land on, read straight from the incoming
      // package.json rather than guessed from the commit subjects.
      const pkg = await run('git', ['show', 'FETCH_HEAD:package.json']);
      if (pkg.ok && pkg.out) {
        try { newVersion = 'v' + (JSON.parse(pkg.out).version || ''); } catch(e) {}
      }
    }
  }
  const data = {
    updateAvailable,
    currentVersion: version,
    newVersion,
    changes,
    currentCommit: head.slice(0,7),
    remoteCommit: remoteSha.slice(0,7),
  };
  _updCheckCache = { t: Date.now(), data };
  res.json({ ...data, ...live() });
});

// ── Modes ─────────────────────────────────────────────────────────────────────
app.get('/api/modes', (req,res) => res.json(db.getModes()));
app.post('/api/modes', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  const id = db.createMode(req.body.name, req.body.ruleset_id||1, req.body.timer_default||60, req.body.location_id, {tile_show_title: req.body.tile_show_title, tile_title_color: req.body.tile_title_color});
  if(req.body.no_randomize !== undefined) db.setModeNoRandomize(id, req.body.no_randomize);
  db.setModeLook(id, req.body);
  res.json({id,success:true});
});
// NOTE: must be declared before '/api/modes/:id' or Express treats "reorder"
// as the :id param. Body: { order: [modeId, ...] } in the desired display order.
app.put('/api/modes/reorder', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  db.reorderModes(Array.isArray(req.body.order) ? req.body.order : []);
  res.json({success:true});
});
// Mode artwork: the tile for the new-game mode picker and the Christmas look's
// end screen picture. Stored under uploads/modes/ and recorded on the mode itself.
// Replacing or clearing removes the old file so swapped-out artwork doesn't pile
// up in the uploads folder.
function _dropModeFile(old){
  if(!old || String(old).includes('..')) return;
  try { fs.unlinkSync(path.join(UPLOAD_DIR, old)); } catch(e) {}
}
// Raster images only. An uploaded file is served back from this origin, and
// an SVG opened directly would run its own script there; artwork never needs
// one, so the whole class is refused rather than sanitised.
const TILE_TYPES = new Set(['image/png','image/jpeg','image/webp','image/gif']);
function modeImageRoutes(route, field, save){
  app.post(`/api/modes/:id/${route}`, upload.single('image'), (req,res) => {
    const refuse = (code, error) => { if(req.file){ try{ fs.unlinkSync(req.file.path); }catch(e){} } return res.status(code).json({error}); };
    if(!isGmAuthed(req)) return refuse(401,'Unauthorized');
    if(!req.file) return refuse(400,'No file');
    if(!TILE_TYPES.has(String(req.file.mimetype||'').toLowerCase())) return refuse(400,'Unsupported image type');
    const mode = db.getMode(Number(req.params.id));
    if(!mode) return refuse(404,'Mode not found');
    const destDir = path.join(UPLOAD_DIR,'modes');
    if(!fs.existsSync(destDir)) fs.mkdirSync(destDir,{recursive:true});
    const dest = path.join(destDir, req.file.filename);
    try { fs.renameSync(req.file.path, dest); }
    catch(e){ fs.copyFileSync(req.file.path,dest); fs.unlinkSync(req.file.path); }
    _dropModeFile(mode[field]);
    const rel = `modes/${req.file.filename}`;
    save(mode.id, rel);
    if(field === 'end_image') io.emit('settings_updated', {type:'modes'});
    res.json({success:true, [field]: rel});
  });
  app.delete(`/api/modes/:id/${route}`, (req,res) => {
    if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
    const mode = db.getMode(Number(req.params.id));
    if(!mode) return res.status(404).json({error:'Mode not found'});
    _dropModeFile(mode[field]);
    save(mode.id, null);
    if(field === 'end_image') io.emit('settings_updated', {type:'modes'});
    res.json({success:true});
  });
}
modeImageRoutes('tile-image', 'tile_image', db.setModeTileImage);
modeImageRoutes('end-image', 'end_image', db.setModeEndImage);
app.put('/api/modes/:id', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  try {
    // Only run the full update when core fields are present; a no_randomize-only
    // PUT must not require name/ruleset (updateMode rejects an undefined name).
    if(req.body.name !== undefined) db.updateMode(req.params.id, req.body);
    if(req.body.no_randomize !== undefined) db.setModeNoRandomize(Number(req.params.id), req.body.no_randomize);
    db.setModeLook(req.params.id, req.body);
    // A game already running picks up the new end screen text.
    if(req.body.end_screen !== undefined) io.emit('settings_updated', {type:'modes'});
    res.json({success:true});
  }
  catch(e) { res.status(400).json({error:e.message}); }
});
// The database refuses to delete a location, mode or mission a game still uses.
// Say how many games, so the GM page can explain it instead of getting a bare 500.
const refuseIfInUse = (res, games) => { if(!games) return false; res.status(409).json({error:'in_use_by_games', games}); return true; };
app.delete('/api/modes/:id', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  try {
    if(refuseIfInUse(res, db.countGamesUsingMode(req.params.id))) return;
    const mode = db.getMode(Number(req.params.id));
    db.deleteMode(req.params.id);
    if(mode){ _dropModeFile(mode.tile_image); _dropModeFile(mode.end_image); }
    res.json({success:true});
  }
  catch(e) { res.status(400).json({error:e.message}); }
});

// ── Rulesets ─────────────────────────────────────────────────────────────────
app.get('/api/rulesets', (req,res) => res.json(db.getRulesets()));
app.post('/api/rulesets', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  const id = db.createRuleset(req.body.name, req.body.rules_list||'[]');
  res.json({id,success:true});
});
app.put('/api/rulesets/:id', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  db.updateRuleset(req.params.id, {name:req.body.name, rules_list:req.body.rules_list||'[]'});
  res.json({success:true});
});
app.delete('/api/rulesets/:id', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  try { db.deleteRuleset(req.params.id); res.json({success:true}); }
  catch(e) { res.status(400).json({error:e.message}); }
});

// ── Locations ─────────────────────────────────────────────────────────────────
app.get('/api/locations', (req,res) => res.json(db.getLocations()));
// The ranking design: a string (cleaned: empty or the built-in one → null),
// null to go back to the built-in design, anything else is left as it is.
function rankingDesignFromBody(d, res){
  if(d.ranking_pdf_html === undefined || d.ranking_pdf_html === null) return true;
  if(typeof d.ranking_pdf_html !== 'string'){ delete d.ranking_pdf_html; return true; }
  if(d.ranking_pdf_html.length > rankingPdf.TEMPLATE_MAX){ res.status(413).json({error:'design-too-large'}); return false; }
  d.ranking_pdf_html = rankingPdf.cleanTemplate(d.ranking_pdf_html);
  return true;
}
app.post('/api/locations', (req,res) => {
  const {password,...d}=req.body;
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  if(!rankingDesignFromBody(d, res)) return;
  const {timer_default:_ctd, ...locCreateData} = d; locCreateData.allow_photo=d.allow_photo!==undefined?d.allow_photo:1; locCreateData.allow_video=d.allow_video!==undefined?d.allow_video:1; locCreateData.allow_indoor=d.allow_indoor!==undefined?d.allow_indoor:1; res.json({id:db.createLocation(locCreateData),success:true});
});
app.put('/api/locations/:id', (req,res) => {
  const {password,...d}=req.body;
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  if(!rankingDesignFromBody(d, res)) return;
  const {timer_default:_td, ...locData} = d; locData.allow_photo=d.allow_photo!==undefined?d.allow_photo:1; locData.allow_video=d.allow_video!==undefined?d.allow_video:1; locData.allow_indoor=d.allow_indoor!==undefined?d.allow_indoor:1; db.updateLocation(req.params.id,locData); res.json({success:true});
});
app.delete('/api/locations/:id', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  if(refuseIfInUse(res, db.countGamesUsingLocation(req.params.id))) return;
  db.deleteLocation(req.params.id); res.json({success:true});
});

// ── Ranking PDF: design + preview (manager settings) ─────────────────────────
// The built-in design is in the public repo anyway, so reading it needs no login.
app.get('/api/ranking-pdf/default', (req,res) => {
  res.setHeader('Cache-Control','no-store');
  res.json({ html: rankingPdf.DEFAULT_TEMPLATE });
});
app.get('/api/locations/:id/ranking-pdf', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  res.setHeader('Cache-Control','no-store');
  const cfg = db.getLocationRankingPdf(Number(req.params.id));
  if(!cfg) return res.status(404).json({error:'Not found'});
  res.json(cfg);
});
// The preview fills the design with the location's latest ended game, or with
// made-up teams when there is none. Photos take a moment, so one game's view is
// kept for a few minutes while the manager types.
const rankingPreviewViews = new Map();
async function rankingPreviewView(locationId, lang){
  const game = locationId ? db.getLatestEndedGameAt(locationId) : null;
  if(!game){
    const loc = locationId ? db.getLocation(locationId) : null;
    return { view: rankingPdf.sampleView(lang, loc && loc.name), source: 'sample' };
  }
  const key = game.id + '|' + lang;
  const hit = rankingPreviewViews.get(key);
  if(hit && Date.now() - hit.at < 5*60*1000) return hit.value;
  const full = db.getGameFull(game.id);
  const selfies = await rankingPdf.selfieMap(full.teams, p => collage.gameFile(UPLOAD_DIR, game.id, p));
  const view = rankingPdf.buildView({
    lang, location: full.location && full.location.name, mode: full.mode && full.mode.name,
    startedAt: game.timer_started_at || game.created_at, rankings: db.getRankings(game.id), selfies,
  });
  const value = { view, source: 'game', date: view.date };
  rankingPreviewViews.set(key, { at: Date.now(), value });
  while(rankingPreviewViews.size > 8) rankingPreviewViews.delete(rankingPreviewViews.keys().next().value);
  return value;
}
app.post('/api/ranking-pdf/preview', async (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  res.setHeader('Cache-Control','no-store');
  const html = req.body.html;
  if(html != null && typeof html !== 'string') return res.status(400).json({error:'bad-design'});
  if(typeof html === 'string' && html.length > rankingPdf.TEMPLATE_MAX) return res.status(413).json({error:'design-too-large'});
  const lang = rankingPdf.pickLang(req.body.lang);
  try {
    const { view, source, date } = await rankingPreviewView(Number(req.body.location_id) || null, lang);
    const page = rankingPdf.render(rankingPdf.cleanTemplate(html) || rankingPdf.DEFAULT_TEMPLATE, view);
    if(req.body.format !== 'pdf') return res.json({ html: page, source, date: date || null });
    const pdf = await rankingPdf.htmlToPdf(page);
    res.setHeader('Content-Type','application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${rankingPdf.fileName(lang)}"`);
    res.end(pdf);
  } catch(e) {
    if(e.code === 'NO_BROWSER') return res.status(503).json({error:'pdf-engine-missing'});
    if(e.code === 'BUSY') return res.status(503).json({error:'pdf-busy'});
    if(e.code === 'TOO_BIG') return res.status(413).json({error:'design-too-large'});
    console.error('[ranking-pdf] preview:', e.message);
    res.status(500).json({error:'pdf-failed'});
  }
});

// ── Player colour schemes (per location / per RA mode) ──────────────────────
// Public: players resolve their game's theme on join/play load. NULL theme =
// the built-in default look. The GM dashboard never consumes this.
app.get('/api/games/:id/theme', (req,res) => {
  const game = db.getGame(req.params.id);
  if(!game) return res.status(404).json({error:'Not found'});
  res.setHeader('Cache-Control', 'no-store');
  let raw = null, useLocationTheme = false;
  if (game.location_id) {
    const loc = db.getLocation(game.location_id);
    useLocationTheme = !!(loc && Number(loc.use_location_theme) === 1);
    // An enabled location scheme fully replaces the global player scheme.
    raw = useLocationTheme ? (loc && loc.theme) : null;
  } else { const cm = db.getGameCrMode(game.id); raw = cm && cm.theme; }
  const parseTheme = value => { try { return value ? JSON.parse(value) : null; } catch(e) { return null; } };
  const base = useLocationTheme ? {} : (parseTheme(db.getGlobalPlayerTheme()) || {});
  const scoped = parseTheme(raw) || {};
  const pages = { ...(base.pages||{}), ...(scoped.pages||{}) };
  for(const key of Object.keys(pages)) pages[key] = { vars:{ ...((base.pages||{})[key]?.vars||{}), ...((scoped.pages||{})[key]?.vars||{}) } };
  const theme = Object.keys(base).length || Object.keys(scoped).length
    ? { ...base, ...scoped, vars: { ...(base.vars||{}), ...(scoped.vars||{}) }, pages }
    : null;
  res.json({ theme });
});
// Theme save (GM-gated). Dedicated routes so the designer can write ONLY the
// theme; the generic PUTs rewrite every column and would blank the rest.
app.put('/api/locations/:id/theme', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  db.setLocationTheme(Number(req.params.id), req.body.theme ?? null);
  res.json({success:true});
});
app.get('/api/locations/:id/gm-theme', (req,res) => {
  res.setHeader('Cache-Control','no-store');
  const location=db.getLocation(Number(req.params.id));
  const raw=location&&location.gm_theme;
  let theme=null; if(raw){ try{ theme=JSON.parse(raw); }catch(e){} }
  res.json({theme,enabled:!!(location&&Number(location.use_location_theme)===1)});
});
app.put('/api/locations/:id/gm-theme', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  db.setLocationGmTheme(Number(req.params.id), req.body.theme ?? null);
  res.json({success:true});
});
app.get('/api/global-player-theme', (req,res) => {
  const t = db.getGlobalPlayerTheme();
  let theme = null; if(t){ try{ theme = JSON.parse(t); }catch{ theme = null; } }
  res.json({ theme });
});
app.put('/api/global-player-theme', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  db.setGlobalPlayerTheme(req.body.theme ?? null);
  res.json({success:true});
});
// Global GM dashboard theme (app-wide). Read is public (gm.html applies it on
// load); write requires GM auth.
app.get('/api/gm-theme', (req,res) => {
  res.setHeader('Cache-Control', 'no-store');
  const t = db.getGmTheme();
  let theme = null; if(t){ try{ theme = JSON.parse(t); }catch{ theme = null; } }
  res.json({ theme });
});
app.put('/api/gm-theme', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  db.setGmTheme(req.body.theme ?? null);
  res.json({success:true});
});
app.put('/api/cr/modes/:id/theme', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  db.setCrModeTheme(Number(req.params.id), req.body.theme ?? null);
  res.json({success:true});
});
// Theme logo upload (GM-gated). Multer drops the file in misc/; move it into
// themes/ so the stored path matches normTheme's whitelist. No SVG — an SVG
// served from /uploads could carry scripts on the app origin.
app.post('/api/theme-logo', upload.single('image'), (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  if(!req.file) return res.status(400).json({error:'No file'});
  const ext = path.extname(req.file.filename).toLowerCase();
  if(!['.png','.jpg','.jpeg','.webp','.gif'].includes(ext)){
    try{ fs.unlinkSync(req.file.path); }catch(e){}
    return res.status(400).json({error:'Images only (png/jpg/webp/gif)'});
  }
  const destDir = path.join(UPLOAD_DIR,'themes');
  fs.mkdirSync(destDir,{recursive:true});
  const dest = path.join(destDir, req.file.filename);
  try { fs.renameSync(req.file.path, dest); }
  catch(e) { fs.copyFileSync(req.file.path, dest); fs.unlinkSync(req.file.path); }
  res.json({ success:true, path: `themes/${req.file.filename}` });
});

// ── Automated (scheduled) broadcast messages ────────────────────────────────
// GM config; the timer loop fires them when a game's remaining time reaches the
// trigger and the game matches game_kind (+ location for missions).
app.get('/api/automated-messages', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  res.json(db.getAutoMessages());
});
app.post('/api/automated-messages', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  // Allow creating an empty row (the GM fills it in after adding); the timer
  // skips messages whose text is still blank.
  res.json({id: db.createAutoMessage(req.body||{}), success:true});
});
// Before '/:id', or Express would read "reorder" as an id. Body: { order: [id, ...] }.
app.put('/api/automated-messages/reorder', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  db.reorderAutoMessages(Array.isArray(req.body.order) ? req.body.order : []);
  res.json({success:true});
});
app.put('/api/automated-messages/:id', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  db.updateAutoMessage(Number(req.params.id), req.body); res.json({success:true});
});
app.delete('/api/automated-messages/:id', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  db.deleteAutoMessage(Number(req.params.id)); res.json({success:true});
});

// ── Play statistics (GM-gated) ───────────────────────────────────────────────
app.get('/api/stats', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  res.json(db.getStatsSummary(req.query.from, req.query.to));
});

// ── Missions ──────────────────────────────────────────────────────────────────
app.get('/api/missions', (req,res) => {
  const {mode_id, location_id} = req.query;
  const mId = mode_id ? Number(mode_id) : undefined;
  const lId = location_id === 'null' ? null : location_id ? Number(location_id) : undefined;
  const list = db.getMissions(mId, lId);
  // Christmas modes: the standard tile picture a mission without its own shows,
  // so the mission editor can show it too.
  for(const mode of db.getModes().filter(x => x.look === 'christmas')){
    const std = xmasStdTiles(mode.id);
    list.forEach(m => { if(m.mode_id === mode.id && std.has(m.id)) m.std_tile = xmasTileUrl(std.get(m.id)); });
  }
  res.json(list);
});
app.post('/api/missions', (req,res) => {
  const {password,...d}=req.body;
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  const newId=db.createMission(d); io.emit('settings_updated',{type:'missions'}); res.json({id:newId,success:true});
});
// Drag-reorder MiSSiONS missions in the settings list. Body: { order:[id,...] }.
app.post('/api/missions/reorder', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  db.reorderMissions(Array.isArray(req.body.order) ? req.body.order : []);
  res.json({success:true});
});
app.put('/api/missions/:id', (req,res) => {
  const {password,...d}=req.body;
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  db.updateMission(req.params.id,d); io.emit('settings_updated',{type:'missions'}); res.json({success:true});
});
app.delete('/api/missions/:id', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  if(refuseIfInUse(res, db.countGamesUsingMission(req.params.id))) return;
  db.deleteMission(req.params.id);
  io.emit('settings_updated', {type:'missions'});
  res.json({success:true});
});

// ── Games ─────────────────────────────────────────────────────────────────────
const creatingLocks = new Set();
app.get('/api/games', (req,res) => {
  if(req.query.is_cityrush==='1'){
    // Return games that have a cr_mode linked
    const all = db.getGames(null);
    const crGames = all.filter(g => db.isCrGame(g.id));
    return res.json(crGames);
  }
  res.json(db.getGames(req.query.location_id));
});
// A game with its teams. Players' pages learn only whether a team has set its
// password; the password itself goes to the GM. The setup token, which lets
// whoever holds it choose the password, never leaves the server.
function sendGame(req, res, withPasswords){
  const g=db.getGameFull(req.params.id);
  if(!g) return res.status(404).json({error:'Not found'});
  if(!withPasswords) g.teams = g.teams.map(({password, password_setup_token, ...team}) => ({...team, password_set:!!password, password_pending:!!password_setup_token}));
  else g.teams = g.teams.map(({password_setup_token, ...team}) => team);
  res.json(g);
}
app.get('/api/games/:id', (req,res) => sendGame(req, res, isGmAuthed(req)));
// The GM dashboard reads the game here, so it shows each team's password and
// a GM can help a team that forgot it. Like all GM work this needs no Settings
// login (that is for managers only); it showed the passwords only to a GM who
// had unlocked Settings in that tab.
app.get('/api/gm/games/:id', (req,res) => {
  res.setHeader('Cache-Control','no-store');
  sendGame(req, res, true);
});

app.post('/api/games', (req,res) => {
  const {location_id, mode_id} = req.body;
  const isCrGame = !!(req.body.is_cityrush || !location_id);
  const lockKey  = isCrGame ? `cr_${req.body.cr_mode_id||0}` : `${location_id}_${mode_id||1}`;
  if(creatingLocks.has(lockKey)) return res.status(429).json({error:'Already creating'});
  creatingLocks.add(lockKey); setTimeout(()=>creatingLocks.delete(lockKey),3000);
  const location = location_id ? db.getLocation(location_id) : null;
  if(!isCrGame && !location){ creatingLocks.delete(lockKey); return res.status(404).json({error:'Location not found'}); }
  const mode       = db.getMode(mode_id||1);
  const missionIds = isCrGame ? [] : db.selectMissions(location, mode_id||1);
  // CityRush games now have their own default duration on the cr_mode. Falls
  // back to 60 minutes if the mode doesn't have one set yet (older rows).
  let timerSecs;
  if(isCrGame){
    const crModeRow = req.body.cr_mode_id ? db.getCrMode(req.body.cr_mode_id) : null;
    timerSecs = ((crModeRow && crModeRow.timer_default) || 60) * 60;
  } else {
    timerSecs = ((mode && mode.timer_default) || (location && location.timer_default) || 60) * 60;
  }
  const gameId     = uuidv4().slice(0,8).toUpperCase();
  const passwordEnabled = !(req.body.password_enabled === false || req.body.password_enabled === 0 || req.body.password_enabled === '0');
  db.createGame({id:gameId, location_id:location_id||null, mode_id:mode_id||1, timer_duration:timerSecs, password_enabled:passwordEnabled?1:0, missions:missionIds});
  if(req.body.cr_mode_id) db.linkCrMode(gameId, req.body.cr_mode_id);
  // Play statistics: one denormalized row per game, written at creation so it
  // survives the game cleanup.
  try {
    const cmRow = req.body.cr_mode_id ? db.getCrMode(req.body.cr_mode_id) : null;
    db.recordGameStat({
      game_id: gameId,
      kind: isCrGame ? 'cityrush' : 'missions',
      location_id: location ? location.id : null,
      location_name: location ? location.name : null,
      cr_mode_id: cmRow ? cmRow.id : null,
      cr_mode_name: cmRow ? cmRow.name : null,
      mode_id: isCrGame ? null : (mode_id||1),
      mode_name: (!isCrGame && mode) ? mode.name : null,
    });
  } catch(e){ console.warn('game stat record failed', e); }
  creatingLocks.delete(lockKey);
  const publicUrl = db.getSetting('public_url')||`http://localhost:${PORT}`;
  const joinUrl   = `${publicUrl}/join.html?game=${gameId}`;
  QRCode.toDataURL(joinUrl,{errorCorrectionLevel:'H',width:400,margin:2},(err,qr)=>{
    if(err) return res.status(500).json({error:'QR failed'});
    res.json({id:gameId, joinUrl, qrCode:qr, timerDuration:timerSecs, missionCount:missionIds.length});
  });
});

app.delete('/api/games/:id', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  try {
    // Statistics: a manually deleted game leaves the stats UNLESS it was
    // completed (timer ran out) — completed games count even after the GM
    // cleans up the list. The automatic cleanup never touches game_stats.
    const g = db.getGame(req.params.id);
    try {
      if (g && g.status === 'ended') db.markGameStatEnded(req.params.id);
      else db.dropGameStat(req.params.id);
    } catch(e){}
    // Only the game's own folder directly inside uploads/, whatever the ID spells.
    const dir=uploadFile(String(req.params.id));
    if(dir && path.dirname(dir)===path.resolve(UPLOAD_DIR) && fs.existsSync(dir)) fs.rmSync(dir,{recursive:true,force:true});
    db.deleteGame(req.params.id);
    res.json({success:true});
  } catch(e) {
    res.status(500).json({error:'Delete failed: '+e.message});
  }
});

app.get('/api/games/:id/qr', (req,res) => {
  const publicUrl=db.getSetting('public_url')||`http://localhost:${PORT}`;
  const joinUrl=`${publicUrl}/join.html?game=${req.params.id}`;
  QRCode.toDataURL(joinUrl,{errorCorrectionLevel:'H',width:400,margin:2},(err,qr)=>{
    if(err) return res.status(500).json({error:'QR failed'});
    res.json({qrCode:qr,joinUrl});
  });
});

// ── Game-media exports ────────────────────────────────────────────────────────
// Two endpoints + a couple of poll/serve helpers, all gated on the game
// having ended (so the deliverable is final). The zip streams directly to
// the client; the collage is a background job we track in-memory.
const collageJobs = new Map();  // jobId → { gameId, step, total, phase, path?, error? }

function endedGameOr404(id, res) {
  const g = db.getGame(id);
  if(!g) { res.status(404).json({ error: 'Game not found' }); return null; }
  if(g.status !== 'ended') { res.status(409).json({ error: 'Game not ended yet' }); return null; }
  return g;
}

// The ranking PDF for the ZIP, when the game's location has it switched on.
// Resolves to { name, data } or null and never rejects: a PDF that can't be
// made must not cost the GM the photos (it is logged instead).
function rankingPdfForZip(game, lang) {
  const cfg = game.location_id ? db.getLocationRankingPdf(game.location_id) : null;
  if(!cfg || !cfg.enabled) return Promise.resolve(null);
  return Promise.resolve().then(() => {
    const full = db.getGameFull(game.id);
    return rankingPdf.fileForGame({
      template: cfg.html, lang, game,
      location: full.location && full.location.name,
      mode: full.mode && full.mode.name,
      rankings: db.getRankings(game.id),
      teams: full.teams,
      toFile: p => collage.gameFile(UPLOAD_DIR, game.id, p),
    });
  }).catch(e => { console.warn('[ranking-pdf] left out of the ZIP of game', game.id + ':', e.message); return null; });
}

// 1) Zip download — streams every accepted submission + team selfies. Names
//    inside the zip are `<team-slug>/<NN>-<mission-slug>.<ext>`.
app.get('/api/games/:id/media.zip', async (req,res) => {
  const game = endedGameOr404(req.params.id, res);
  if(!game) return;
  try { await collage.streamZip(db._db, req.params.id, UPLOAD_DIR, res, { extra: rankingPdfForZip(game, req.query.lang) }); }
  catch(e) { console.error('zip error:', e); if(!res.headersSent) res.status(500).json({ error: e.message }); }
});

// 2) Collage POST — kick off the render, return a job id immediately. We
//    don't queue or rate-limit; assumption is the GM dashboard only fires
//    one of these at a time per game.
app.post('/api/games/:id/collage', (req,res) => {
  const g = endedGameOr404(req.params.id, res);
  if(!g) return;
  const jobId = uuidv4().slice(0,8);
  // total:0 + phase:'collecting' so the client shows "preparing" rather than a
  // misleading "0/1" until generateCollage reports the real step count.
  const job   = { gameId: g.id, step: 0, total: 0, phase: 'collecting', started_at: Date.now() };
  collageJobs.set(jobId, job);
  collage.generateCollage(db._db, g.id, UPLOAD_DIR, (p) => {
    job.step  = p.step; job.total = p.total; job.phase = p.phase; job.skipped = p.skipped || 0;
  })
  .then(relPath => { job.phase = 'done'; job.path = relPath; })
  .catch(err   => { console.error('collage failed:', err);
                    job.phase = 'error'; job.error = err.message || 'render failed'; });
  res.json({ job_id: jobId });
});

// 3) Status poll — the GM dashboard hits this every 1–2s for progress
app.get('/api/games/:id/collage/status/:jobId', (req,res) => {
  const job = collageJobs.get(req.params.jobId);
  if(!job || job.gameId !== req.params.id) return res.status(404).json({ error: 'No such job' });
  res.json({
    phase: job.phase, step: job.step, total: job.total,
    error: job.error || null, skipped: job.skipped || 0,
    url: job.path ? `/api/games/${job.gameId}/collage/file` : null,
  });
});

// 4) Final file — served as an attachment so the browser downloads instead
//    of trying to stream it inline.
app.get('/api/games/:id/collage/file', (req,res) => {
  const g = db.getGame(req.params.id);
  if(!g || !g.collage_path) return res.status(404).json({ error: 'No collage' });
  const abs = path.join(UPLOAD_DIR, g.collage_path);
  if(!fs.existsSync(abs)) return res.status(404).json({ error: 'File missing' });
  res.setHeader('Content-Disposition', `attachment; filename="missions-${g.id}-collage.mp4"`);
  res.setHeader('Content-Type', 'video/mp4');
  fs.createReadStream(abs).pipe(res);
});

// ── Teams ─────────────────────────────────────────────────────────────────────
app.post('/api/games/:gameId/teams', (req,res) => {
  const game=db.getGame(req.params.gameId);
  if(!game) return res.status(404).json({error:'Game not found'});
  if(game.status==='ended') return res.status(400).json({error:'Game has ended'});
  // Validate the name itself (also guards against a missing/blank body.name,
  // which previously threw on .toLowerCase()).
  const rawName = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  if(rawName.length < 2) return res.status(400).json({error:'Team name too short.', error_code:'too_short'});
  if(rawName.length > 30) return res.status(400).json({error:'Team name too long.', error_code:'too_long'});
  // Profanity / hate-speech filter (server-side, authoritative). GM-configurable
  // in Settings → Profanity: an enable toggle (default ON) plus a custom word
  // list merged with the built-in multi-language list.
  const settings = db.getSettings();
  const filterOn = settings.profanity_enabled !== '0'; // default enabled
  if(filterOn) {
    const customWords = profanity.parseWordList(settings.profanity_custom_words);
    if(!profanity.isClean(rawName, customWords)) {
      return res.status(400).json({error:'That team name isn\'t allowed. Please choose another.', error_code:'profanity'});
    }
  }
  // Check for duplicate team name
  const existingTeams=db.getTeams(req.params.gameId);
  const nameTaken=existingTeams.some(t=>t.name.toLowerCase()===rawName.toLowerCase());
  if(nameTaken) return res.status(400).json({error:'Team name already taken. Please choose a different name.', error_code:'taken'});
  const setupToken = game.password_enabled ? uuidv4() : null;
  const teamId=db.createTeam({
    game_id:req.params.gameId,
    name:rawName,
    gps_anchor_key: req.body.gps_anchor_key || req.body.gpsAnchorKey || null,
    password_setup_token: setupToken,
  });
  const team=db.getTeam(teamId);
  try { db.bumpGameStatTeams(req.params.gameId); } catch(e){}
  io.to(`gm_${req.params.gameId}`).emit('team_joined',{...team,password_setup_token:undefined});
  // Refresh the GM rankings so a newly-joined team appears immediately — joins
  // alone don't change scores, so without this the list stayed at whoever was
  // present on the last score event.
  io.to(`gm_${req.params.gameId}`).emit('rankings_update', db.getRankings(req.params.gameId));
  res.json({...team,password_setup_token:setupToken});
});
app.post('/api/games/:gameId/teams/:teamId/password', (req,res) => {
  const game=db.getGame(req.params.gameId), team=db.getTeam(req.params.teamId);
  if(!game || !team || team.game_id!==game.id) return res.status(404).json({error:'Team not found'});
  if(!game.password_enabled) return res.json({success:true,required:false});
  const password=String(req.body.password||'');
  if(!/^\d{3}$/.test(password)) return res.status(400).json({error:'Enter exactly 3 digits.'});
  if(!team.password_setup_token || req.body.setup_token!==team.password_setup_token) return res.status(403).json({error:'Team setup expired. Please create the team again.'});
  db.updateTeamPassword(team.id,password);
  grantTeamPasswordAccess(req,res,team.id);
  io.to(`gm_${game.id}`).emit('team_password_updated',{teamId:team.id});
  res.json({success:true});
});
app.post('/api/games/:gameId/teams/:teamId/verify-password', (req,res) => {
  const game=db.getGame(req.params.gameId), team=db.getTeam(req.params.teamId);
  if(!game || !team || team.game_id!==game.id) return res.status(404).json({error:'Team not found'});
  if(!game.password_enabled) return res.json({success:true});
  const password=String(req.body.password||'');
  if(!/^\d{3}$/.test(password) || !team.password || team.password!==password) return res.status(401).json({error:'Incorrect password.'});
  grantTeamPasswordAccess(req,res,team.id);
  res.json({success:true});
});
app.get('/api/games/:gameId/teams/:teamId', (req,res) => {
  const team=db.getTeam(req.params.teamId);
  if(!team) return res.status(404).json({error:'Not found'});
  // Include the current freeze (if any) so the player UI can decide whether
  // to show the frozen overlay on reload.
  const freeze = db.activeFreezeFor(req.params.gameId, Number(req.params.teamId));
  // Surface the allowed-languages list so the player's cycler can hide
  // options that aren't permitted. MiSSiONS games read from the game's
  // location; CityRush games (no location_id) read from the CR mode.
  // Either way, fall back to all five supported languages if unset.
  const game = db.getGame(req.params.gameId);
  if(game && game.password_enabled && (team.password || team.password_setup_token) && !isGmAuthed(req) && !hasTeamPasswordAccess(req,team.id)){
    return res.status(403).json({error:'Team password required.',password_required:true});
  }
  let allowed_langs = 'de,en,fr,it,es,zh';
  // Custom (GM-defined) languages live on the MiSSiONS location. Surface them
  // so the player's language cycler can offer them and fall content back to
  // each one's chosen base language for the app's fixed labels.
  let custom_langs = [];
  if (game && game.location_id) {
    const loc = db.getLocation(game.location_id);
    if (loc && loc.allowed_langs) allowed_langs = loc.allowed_langs;
    if (loc && loc.custom_langs) { try { custom_langs = JSON.parse(loc.custom_langs) || []; } catch { custom_langs = []; } }
  } else if (game) {
    const crMode = db.getGameCrMode(game.id);
    if (crMode && crMode.allowed_langs) allowed_langs = crMode.allowed_langs;
  }
  // Max video length, so the player app can refuse an over-long clip BEFORE
  // uploading it. 0 = no limit. Unset falls back to 25s, which is what the
  // house rules already told players.
  const rawMaxVid = db.getSetting('max_video_seconds');
  const max_video_seconds = rawMaxVid === null || rawMaxVid === undefined || rawMaxVid === ''
    ? 25 : Math.max(0, parseInt(rawMaxVid, 10) || 0);
  // Effective upload ceiling. Not the same as multer's hard cap: when the app
  // is reached through a Cloudflare tunnel, Cloudflare cuts the request body
  // first (100 MB on Free, 200 MB on Business). Advertising 200 while the path
  // allows 100 is what made an over-size upload die with a generic network
  // error instead of a size message.
  const rawMaxMb = db.getSetting('max_upload_mb');
  const max_upload_mb = rawMaxMb === null || rawMaxMb === undefined || rawMaxMb === ''
    ? 100 : Math.max(1, Math.min(MAX_UPLOAD_MB, parseInt(rawMaxMb, 10) || 100));
  const {password, password_setup_token, ...publicTeam}=team;
  // The mode's player look (null = the regular one) and the meeting point the
  // GM typed in, which the end screen shows.
  const mode = game ? db.getMode(game.mode_id) : null;
  const look = mode && mode.look === 'christmas' ? 'christmas' : null;
  let missions = db.getTeamMissions(req.params.teamId);
  // Christmas look: a mission without its own tile picture shows a standard
  // one (see xmasStdTiles), so no tile is empty.
  if(look){
    const std = xmasStdTiles(game.mode_id);
    missions = missions.map(m => (m.tile_image || !std.has(m.mission_id)) ? m : {...m, std_tile: xmasTileUrl(std.get(m.mission_id))});
  }
  const timer = game ? getTimerState(game) : null;
  // Messages set to Restzeit 0, for an end screen that comes back after a reload.
  const end_messages = timer && timer.started && timer.remaining<=0
    ? _amRulesFor(game, _amEndRules(db.getAutoMessages())).map(r => r.langMsgs) : [];
  // The Christmas look's end screen picture, if the mode has one. Sent from the
  // start so the phone can have it loaded before the time runs out.
  const end_screen = look && mode.end_image
    ? {image: '/uploads/' + mode.end_image, ...db.normEndScreen(mode.end_screen)} : null;
  res.json({...publicTeam, missions, freeze, allowed_langs, custom_langs, max_video_seconds, max_upload_mb, timer,
    look, meeting_point: (game && game.meeting_point) || null, meeting: resolveMeeting(game && game.meeting_point), end_messages, end_screen});
});
// GM dashboard detail is intentionally separate from the player team endpoint:
// a GM who has not unlocked manager Settings must still be able to review
// submissions. Keep this response game-scoped and omit team password fields.
app.get('/api/gm/games/:gameId/teams/:teamId', (req,res) => {
  const game=db.getGame(req.params.gameId), team=db.getTeam(req.params.teamId);
  if(!game || !team || String(team.game_id)!==String(game.id)) return res.status(404).json({error:'Team not found'});
  const {password,password_setup_token,...publicTeam}=team;
  res.json({...publicTeam,missions:db.getTeamMissions(team.id),freeze:db.activeFreezeFor(game.id,team.id),timer:getTimerState(game)});
});
// Deleting a team is GM work, and GM work never needs the Settings login,
// which is for managers only. It answered 401 to a GM who had not unlocked
// Settings in that tab. The dashboard asks for confirmation instead, and the
// team must belong to the game in the path (see teamInGame).
app.delete('/api/games/:gameId/teams/:teamId', (req,res) => {
  const team = db.getTeam(req.params.teamId);
  if(!team) return res.status(404).json({error:'Not found'});
  db.deleteTeam(req.params.teamId);
  const teamId = Number(req.params.teamId);
  io.to(`gm_${req.params.gameId}`).emit('team_deleted', { teamId });
  io.to(`gm_${req.params.gameId}`).emit('rankings_update', db.getRankings(req.params.gameId));
  res.json({success:true});
});
app.get('/api/games/:gameId/rankings', (req,res) => res.json(db.getRankings(req.params.gameId)));

// ── Uploaded videos ─────────────────────────────────────────────────────────
// A GM watches a team's video in whatever browser their computer has, and not
// every browser plays what a phone sends:
// - An iPhone records its videos as WebM without writing the video's length
//   into the file. Chrome plays such a file to the end anyway, but Safari stops
//   it right after it starts.
// - Phones film in HEVC (H.265), often 10-bit HDR. Chrome and Edge show it only
//   where the computer's graphics chip decodes it, Firefox hardly at all: the GM
//   hears the sound over a black picture, or the video stops right after Play.
// - Firefox refuses a .mov file outright.
// - Android phones, and iPhones some of the time, mark the colours of the VP9
//   picture in their WebM as full range. Chrome and Edge stop such a video with
//   an error after two pictures when the computer's graphics chip decodes VP9
//   (seen with Intel graphics, versions 158 and 159).
// So every video upload is written once more before anyone learns of it:
// - A WebM keeps its picture and sound, copied unchanged into a new WebM file
//   that has the length and an index for jumping around in it.
// - A full range VP9 WebM, and anything else, becomes an MP4 with H.264 picture
//   and AAC sound, which every browser plays, with its index at the front so it
//   starts at once. An H.264 picture is copied unchanged; any other (HEVC,
//   10-bit, full range VP9) is encoded again, at most 1920 pixels on its long
//   side and 30 frames a second.
// If that fails, or would take too long for the answer to reach the phone, the
// file stays as uploaded. A full range VP9 WebM is then still copied like the
// other WebMs, but marked as normal range: its contrast comes out a little too
// strong, but it plays.
const FFMPEG_PATH = (() => { try { return require('ffmpeg-static'); } catch(e) { return null; } })();
const VIDEO_FIX_AT_ONCE = 2;
// Cloudflare gives up on an answer that takes more than 100 seconds, and the
// phone then reports a failed upload although the video arrived. Waiting in
// line included, a video is only rewritten within this time.
const VIDEO_FIX_BUDGET_MS = 80000;
// Decoding a picture takes memory by its size, and a file can claim any size.
// Phones film at most 4K; anything larger is not encoded again.
const VIDEO_MAX_PIXELS = 4096 * 2304;
const videoFixWaiting = [];
let videoFixRunning = 0;
// Runs job() once fewer than VIDEO_FIX_AT_ONCE jobs run; resolves with its result.
function videoFixSlot(job){
  return new Promise(resolve => {
    const run = () => {
      videoFixRunning++;
      Promise.resolve().then(job).catch(() => null).then(out => {
        videoFixRunning--;
        const next = videoFixWaiting.shift();
        if(next) next();
        resolve(out);
      });
    };
    if(videoFixRunning < VIDEO_FIX_AT_ONCE) run(); else videoFixWaiting.push(run);
  });
}
function runFfmpeg(args, timeout){
  return new Promise(resolve => {
    const child = require('child_process').execFile(FFMPEG_PATH, args,
      { timeout: Math.max(1000, timeout), killSignal: 'SIGKILL', maxBuffer: 4*1024*1024, windowsHide: true },
      (err, stdout, stderr) => resolve({ ok: !err, log: String(stderr || '') }));
    // Below the server itself, so a long encode never slows a game down.
    if(child.pid) try{ require('os').setPriority(child.pid, 10); }catch(e){}
  });
}
const fileSize = f => { try{ return fs.statSync(f).size; }catch(e){ return 0; } };
// What a file really is, from its first bytes rather than from the name the
// phone gave it, so ffmpeg is always told which reader to use instead of
// guessing one from the contents. A HEIC photo is built like an MP4: its marks
// are left out.
function videoContainer(file){
  let fd = null;
  try{
    fd = fs.openSync(file, 'r');
    const b = Buffer.alloc(12);
    const n = fs.readSync(fd, b, 0, 12, 0);
    if(n >= 4 && b.readUInt32BE(0) === 0x1A45DFA3) return 'matroska';
    const box = n >= 12 ? b.toString('latin1', 4, 8) : '';
    if(box === 'ftyp') return /^(hei[cmsx]|hev[cmsx]|mif1|msf1|avi[fs])$/.test(b.toString('latin1', 8, 12)) ? null : 'mov';
    if(/^(moov|mdat|wide|free|skip)$/.test(box)) return 'mov';
  }catch(e){}
  finally{ if(fd !== null) try{ fs.closeSync(fd); }catch(e){} }
  return null;
}
// What ffmpeg finds in a file: its length in seconds (null when the file has
// none) and the first picture and sound it can read.
async function probeVideo(file, kind){
  const { log } = await runFfmpeg(['-hide_banner','-nostdin','-f',kind,'-i',file], 20000);
  const d = /Duration: (\d+):(\d\d):(\d\d(?:\.\d+)?)/.exec(log);
  const out = { duration: d ? (+d[1])*3600 + (+d[2])*60 + parseFloat(d[3]) : null, video: null, audio: null };
  const sounds = [];
  for(const line of log.split(/\r?\n/)){
    const m = /^\s*Stream #0:(\d+)[^:]*: (Video|Audio): (\w+)(.*)$/.exec(line);
    if(!m || m[3] === 'none') continue;
    if(m[2] === 'Video' && !out.video && !m[4].includes('(attached pic)')){
      const px = /^[^,]*,\s*(\w+)/.exec(m[4]), fps = /([\d.]+) fps/.exec(m[4]), wh = /, (\d+)x(\d+)/.exec(m[4]);
      out.video = { index: +m[1], codec: m[3], pix: px ? px[1] : '', fps: fps ? parseFloat(fps[1]) : 0,
        pixels: wh ? (+wh[1]) * (+wh[2]) : Infinity, fullRange: /^[^,]*,\s*\w+\(pc\b/.test(m[4]) };
    }
    if(m[2] === 'Audio') sounds.push({ index: +m[1], codec: m[3] });
  }
  // Some phones add a second sound track (spatial audio): the plain AAC one wins.
  out.audio = sounds.find(a => a.codec === 'aac') || sounds[0] || null;
  return out;
}
// The new file of an upload: same name, the given ending.
const renamedTo = (file, ext) => path.join(path.dirname(file), path.basename(file, path.extname(file)) + ext);
async function rewrapWebm(file, deadline, markNormalRange){
  const out = renamedTo(file, '.webm'), tmp = out + '.part';
  const r = await runFfmpeg(['-hide_banner','-loglevel','error','-nostdin','-y','-f','matroska','-i',file,'-map','0','-c','copy',
    ...(markNormalRange ? ['-bsf:v','vp9_metadata=color_range=tv'] : []), '-f','webm',tmp],
    Math.min(60000, deadline - Date.now()));
  // The copy is about as big as the upload. Much smaller means ffmpeg stopped
  // early: the upload is kept rather than a cut-off video.
  if(!r.ok || fileSize(tmp) < fileSize(file) * 0.9){ fs.unlink(tmp, () => {}); return { why: r.ok ? 'copy came out short' : 'ffmpeg failed' }; }
  try{ fs.renameSync(tmp, out); }
  catch(e){ fs.unlink(tmp, () => {}); return { why: 'could not store it' }; }
  if(out !== file) fs.unlink(file, () => {});
  return { file: out };
}
async function makeMp4(file, kind, info, deadline, webm){
  const v = info.video, a = info.audio;
  const copy = v.codec === 'h264' && /^yuvj?420p$/.test(v.pix);
  // Copying takes a second or two, encoding again a good while longer.
  if(!copy && v.pixels > VIDEO_MAX_PIXELS) return { why: 'picture too big to encode' };
  const left = deadline - Date.now();
  if(left < (copy ? 5000 : 20000)) return { why: 'no time left' };
  const out = renamedTo(file, '.mp4'), tmp = out + '.part';
  const args = ['-hide_banner','-loglevel','error','-nostdin','-y','-f',kind,'-i',file,'-map',`0:${v.index}`];
  if(a) args.push('-map', `0:${a.index}`);
  if(copy) args.push('-c:v','copy');
  else {
    // ffmpeg turns a clip filmed upright the right way round while decoding,
    // so the new file needs no turning.
    const vf = ["scale=w='min(iw,1920)':h='min(ih,1920)':force_original_aspect_ratio=decrease:force_divisible_by=2"
      + (v.fullRange ? ':out_range=tv' : '')];
    // A WebM does not say its frame rate. ffmpeg guesses one from the first
    // pictures (47 for a video filmed at 30), so nothing is left out there.
    if(v.fps > 31 && !webm) vf.push('fps=30');
    vf.push('format=yuv420p');
    // A phone films at a varying frame rate. Kept as it is, rather than filled
    // up to a fixed one with repeated frames that would all be encoded.
    args.push('-vf', vf.join(','), '-fps_mode','vfr', '-c:v','libx264','-preset','veryfast','-crf','22','-profile:v','high');
  }
  // Chrome on Android writes the times of its sound packets up to 20 ms too
  // early or too late, which Safari plays as stutter. Encoding lays them end to
  // end again; only a real gap is filled with silence.
  if(a) args.push(...(a.codec === 'aac' ? ['-c:a','copy'] : ['-af','aresample=async=1:first_pts=0','-c:a','aac','-b:a','160k']));
  args.push('-movflags','+faststart','-f','mp4',tmp);
  const r = await runFfmpeg(args, left);
  if(!r.ok){ fs.unlink(tmp, () => {}); return { why: 'ffmpeg failed' }; }
  // The new file must be H.264 and about as long as the upload.
  const got = await probeVideo(tmp, 'mov');
  if(!got.video || got.video.codec !== 'h264' || !got.duration || (info.duration > 1 && got.duration < info.duration * 0.9)){
    fs.unlink(tmp, () => {});
    return { why: 'new file failed the check' };
  }
  try{ fs.renameSync(tmp, out); }
  catch(e){ fs.unlink(tmp, () => {}); return { why: 'could not store it' }; }
  if(out !== file) fs.unlink(file, () => {});
  return { file: out, encoded: !copy, from: `${v.codec} ${v.pix}` };
}
// Rewrites one uploaded video as described above. Resolves with the file the
// upload is now stored in (the same one, or the new .mp4), or null when it
// stays as it came.
function fixVideoFile(file){
  const deadline = Date.now() + VIDEO_FIX_BUDGET_MS;
  const kind = videoContainer(file);
  if(!kind) return Promise.resolve(null);
  const name = path.basename(file);
  return videoFixSlot(async () => {
    const t0 = Date.now();
    if(deadline - t0 < 5000){ console.warn('[video] kept as uploaded:', name, '(no time left)'); return null; }
    const info = await probeVideo(file, kind);
    if(!info.video) return null;
    const webm = kind === 'matroska' && /^vp[89]$/.test(info.video.codec) && (!info.audio || /^(opus|vorbis)$/.test(info.audio.codec));
    const fullRange = webm && info.video.codec === 'vp9' && info.video.fullRange;
    let r = null;
    // Five seconds are kept back for the copy, should encoding not work out.
    if(!webm || fullRange) r = await makeMp4(file, kind, info, fullRange ? deadline - 5000 : deadline, webm);
    if(webm && !(r && r.file)){
      if(r) console.warn('[video] full range VP9 only marked as normal range:', name, `(${r.why})`);
      r = await rewrapWebm(file, deadline, fullRange);
    }
    if(!r.file){ console.warn('[video] kept as uploaded:', name, `(${r.why})`); return null; }
    if(r.encoded) console.log('[video] encoded as H.264:', name, `(${r.from}, ${((Date.now() - t0)/1000).toFixed(1)} s)`);
    return r.file;
  });
}
// Runs after multer, before the route answers or tells the GM: a GM's browser
// keeps a video it has fetched, so it must only ever see the finished file.
const VIDEO_FILE_NAME = /\.(mp4|m4v|mov|qt|webm|mkv|3gp|3g2)$/;
function fixRecordedVideo(req, res, next){
  const f = req.file;
  if(!f || !FFMPEG_PATH || !(/^video\//.test(f.mimetype || '') || VIDEO_FILE_NAME.test(f.filename || ''))) return next();
  fixVideoFile(f.path).then(out => {
    if(out){
      f.path = out;
      f.filename = path.basename(out);
      if(out.endsWith('.mp4')) f.mimetype = 'video/mp4';
      f.size = fileSize(out) || f.size;
    }
    next();
  }, () => next());
}

// ── Upload ────────────────────────────────────────────────────────────────────
app.post('/api/games/:gameId/media/upload',
  upload.single('media'), fixRecordedVideo, (req,res) => {
    const _blk = playBlocked(req.params.gameId);
    if(_blk){ if(req.file){ try{ fs.unlinkSync(req.file.path); }catch(e){} } return res.status(403).json({error:_blk}); }
    if(!req.file) return res.status(400).json({error:'No file'});
    res.json({success:true, mediaPath:`${req.params.gameId}/${req.file.filename}`});
  }
);

// ── Draw sessions (collaborative drawing) ──────────────────────────────────────
// Ephemeral in-memory sessions for the Draw mission type. The starting device
// ("master") creates a session and shows a QR; teammates scan it to join a
// shared canvas. Strokes are relayed over socket.io and retained here so late
// joiners can replay them. Sessions die on submit/cancel/master-disconnect and
// in the hourly cron sweep. Solo draws use a single-participant session too, so
// draw.html has one way to load its mission context.
const drawSessions = new Map(); // token -> {gameId,teamId,missionId,strokes:[],masterId,createdAt}
function makeDrawToken(){ return uuidv4().slice(0,8).toUpperCase(); }
// What a drawing keeps for teammates who join later, and all drawings together.
// A stroke is a few kilobytes; past these limits strokes are still passed on
// live but no longer kept, so memory stays bounded however much is sent.
const DRAW_SESSIONS_MAX = 300;
const DRAW_SESSION_BYTES = 8 * 1024 * 1024;
const DRAW_TOTAL_BYTES = 128 * 1024 * 1024;
let drawBytes = 0;
const strokeBytes = new WeakMap();   // stroke -> bytes counted for it
function forgetDrawSession(token){
  const s = drawSessions.get(token);
  if(!s) return;
  drawBytes = Math.max(0, drawBytes - (s.bytes||0));
  drawSessions.delete(token);
}
function drawPromptFor(m){
  if(!m) return {de:'',en:'',fr:'',it:'',es:'',zh:''};
  return {
    de: m.task_de||m.description_de||'', en: m.task_en||m.description_en||'',
    fr: m.task_fr||m.description_fr||'', it: m.task_it||m.description_it||'',
    es: m.task_es||m.description_es||'',
    zh: m.task_zh||m.description_zh||m.task_en||m.description_en||'',
  };
}
app.post('/api/games/:gameId/draw/session', (req,res) => {
  const { teamId, missionId } = req.body;
  const gameId = req.params.gameId;
  const crMode = db.getGameCrMode(gameId);
  if(!crMode) return res.status(400).json({error:'No Rail Adventure mode'});
  const mission = db.getCrMission(Number(missionId));
  if(!mission || !mission.use_draw) return res.status(400).json({error:'Not a draw mission'});
  // With this many drawings open, the oldest is long abandoned: it gives way.
  while(drawSessions.size >= DRAW_SESSIONS_MAX){
    const oldest = drawSessions.keys().next().value;
    io.to(`draw_${oldest}`).emit('draw_closed', {reason:'gone'});
    forgetDrawSession(oldest);
  }
  const token = makeDrawToken();
  drawSessions.set(token, {
    gameId, teamId:Number(teamId), missionId:Number(missionId),
    collaborative: !!mission.draw_collaborative, strokes:[], bytes:0, masterId:null, createdAt:Date.now(),
  });
  const publicUrl = db.getSetting('public_url')||`http://localhost:${PORT}`;
  const url = `${publicUrl}/draw.html?session=${token}`;
  QRCode.toDataURL(url,{errorCorrectionLevel:'H',width:400,margin:2},(err,qr)=>{
    res.json({ token, url, qrCode: err?null:qr });
  });
});
app.get('/api/draw/session/:token', (req,res) => {
  const s = drawSessions.get(req.params.token);
  if(!s) return res.json({exists:false});
  const mission = db.getCrMission(s.missionId);
  const publicUrl = db.getSetting('public_url')||`http://localhost:${PORT}`;
  const url = `${publicUrl}/draw.html?session=${req.params.token}`;
  QRCode.toDataURL(url,{errorCorrectionLevel:'H',width:360,margin:2},(err,qr)=>{
    res.json({
      exists:true, gameId:s.gameId, teamId:s.teamId, missionId:s.missionId,
      collaborative: !!s.collaborative, prompt: drawPromptFor(mission),
      url, qrCode: err?null:qr,
    });
  });
});

// ── Team selfie (snapped at the start of the game) ────────────────────────────
// One-shot upload — POST overwrites any previous selfie for the team.
// The GM sees the latest selfie permanently in the dashboard.
app.post('/api/games/:gameId/teams/:teamId/selfie',
  upload.single('media'), (req,res) => {
    const {gameId, teamId} = req.params;
    if(!req.file) return res.status(400).json({error:'No file'});
    const path = `${gameId}/${req.file.filename}`;
    db.setTeamSelfie(Number(teamId), path);
    io.to(`gm_${gameId}`).emit('team_selfie_updated', {teamId: Number(teamId), selfiePath: path});
    res.json({success:true, selfiePath: path});
  }
);

// ── Freeze ────────────────────────────────────────────────────────────────────
// Initiated by the GM from a team's dashboard panel. The team whose panel is
// open is the *freezer*; the GM picks the *frozen* target from the list.
// Recording (freezer, frozen) lets the dashboard show which team froze whom
// and enforces "each team can freeze each rival only once" via the UNIQUE
// constraint on team_freezes(game_id, freezer_team_id, frozen_team_id).
app.post('/api/games/:gameId/freeze', (req,res) => {
  const {gameId} = req.params;
  const {freezerTeamId, frozenTeamId, durationSeconds} = req.body;
  if(!freezerTeamId || !frozenTeamId) return res.status(400).json({error:'Missing teams'});
  if(Number(freezerTeamId) === Number(frozenTeamId)) return res.status(400).json({error:'self-freeze'});
  const dur = Math.max(30, Math.min(60*60, Number(durationSeconds)||0)); // clamp 30s–60min
  try {
    const until = db.createTeamFreeze(gameId, Number(freezerTeamId), Number(frozenTeamId), dur);
    io.to(`team_${Number(frozenTeamId)}`).emit('team_frozen', {until, freezerTeamId: Number(freezerTeamId)});
    io.to(`gm_${gameId}`).emit('freezes_updated');
    res.json({success:true, until});
  } catch(e) {
    // UNIQUE conflict → this freezer has already used their one-shot on the target.
    if(String(e.message||'').includes('UNIQUE')) return res.status(409).json({error:'already-frozen'});
    res.status(500).json({error: e.message || 'freeze-failed'});
  }
});
// GM thaw — end the active freeze on this team early (regardless of freezer).
app.post('/api/games/:gameId/thaw', (req,res) => {
  const {frozenTeamId} = req.body;
  if(!frozenTeamId) return res.status(400).json({error:'Missing team'});
  db.expireActiveFreezesForTeam(req.params.gameId, Number(frozenTeamId));
  io.to(`team_${Number(frozenTeamId)}`).emit('team_thawed');
  io.to(`gm_${req.params.gameId}`).emit('freezes_updated');
  res.json({success:true});
});
app.get('/api/games/:gameId/freezes', (req,res) => {
  // Full log for the GM dashboard (incl. expired rows).
  res.json(db.listFreezesForGame(req.params.gameId));
});

// ── Multi-image drafts ───────────────────────────────────────────────────────
// Remove one shot from a draft. A player can leave and re-enter the gallery at
// will; a picture only disappears when they delete it here.
app.delete('/api/games/:gameId/teams/:teamId/missions/:missionId/media', (req,res) => {
  const {gameId,teamId,missionId}=req.params;
  const mediaPath = String((req.query && req.query.path) || (req.body && req.body.path) || '');
  if(!isGameMediaPath(gameId, mediaPath)) return res.status(400).json({error:'bad path'});
  // Only a picture that is in this team's draft for this mission loses its file.
  const inDraft = db.mediaListOf(db.getSubmission(Number(teamId), Number(missionId))).includes(mediaPath);
  const r = db.removeMissionDraftMedia({teamId:Number(teamId),missionId:Number(missionId),mediaPath});
  if(r && r.alreadyAccepted) return res.status(409).json({error:'Already completed'});
  const file = inDraft ? uploadFile(mediaPath) : null;
  if(file){ try{ fs.unlinkSync(file); }catch(e){} }
  res.json({success:true, media:r.list});
});
// Finalise a draft. The rule is enforced here too, so a stale page cannot
// bypass the required count.
app.post('/api/games/:gameId/teams/:teamId/missions/:missionId/submit', (req,res) => {
  const {gameId,teamId,missionId}=req.params;
  const _blk = playBlocked(gameId);
  if(_blk) return res.status(403).json({error:_blk});
  if(db.isTeamFrozen(gameId, Number(teamId))) return res.status(423).json({error:'frozen'});
  const m = db.getMission(Number(missionId));
  const sub = db.getSubmission(Number(teamId), Number(missionId));
  const have = db.mediaListOf(sub).length;
  const need = Math.max(1, parseInt(m && m.multi_count,10)||2);
  const exact = !!(m && m.multi_mode === 'exact');
  if(m && m.multi_enabled){
    if(have < need || (exact && have > need)){
      return res.status(400).json({error:'count', code:'count_not_met', have, need, mode: exact?'exact':'min'});
    }
  }
  const r = db.submitMissionDraft({teamId:Number(teamId),missionId:Number(missionId)});
  if(r && r.alreadyAccepted) return res.status(409).json({error:'Already completed', code:'already_completed'});
  if(r && r.empty) return res.status(400).json({error:'empty', code:'count_not_met', have:0, need, mode: exact?'exact':'min'});
  io.to(`gm_${gameId}`).emit('submission_new',{teamId:Number(teamId),missionId:Number(missionId),mediaPath:r.list[0]});
  res.json({success:true, media:r.list});
});
app.post('/api/games/:gameId/teams/:teamId/missions/:missionId/upload',
  upload.single('media'), fixRecordedVideo, (req,res) => {
    const {gameId,teamId,missionId}=req.params;
    // Nothing can be submitted before the GM starts the timer.
    const _blk = playBlocked(gameId);
    if(_blk){ if(req.file){ try{ fs.unlinkSync(req.file.path); }catch(e){} } return res.status(403).json({error:_blk}); }
    // Server-side anti-cheat: a frozen team cannot submit anything.
    if(db.isTeamFrozen(gameId, Number(teamId))){
      return res.status(423).json({error:'frozen'});
    }
    if(!req.file) return res.status(400).json({error:'No file'});
    // A mission this team does not have keeps nothing: the file goes with the refusal.
    if(!db.getSubmission(Number(teamId), Number(missionId))) return res.status(400).json({error:'Mission is not assigned to this team'});
    const mediaPath=`${gameId}/${req.file.filename}`;
    // Multi-image missions collect their shots as a DRAFT first: each upload is
    // stored but the mission stays 'open', so the GM is alerted once, when the
    // player finally submits. Uploading straight away (rather than holding the
    // blobs in the browser) is what lets a shot survive leaving the screen, a
    // reload, or a teammate picking up on another phone.
    const _mm = db.getMission(Number(missionId));
    if(_mm && _mm.multi_enabled){
      const r = db.addMissionDraftMedia({teamId:Number(teamId),missionId:Number(missionId),mediaPath});
      if(r && r.alreadyAccepted){
        try{ fs.unlinkSync(path.join(UPLOAD_DIR, mediaPath)); }catch(e){}
        return res.status(409).json({error:'Already completed', code:'already_completed'});
      }
      return res.json({success:true, draft:true, mediaPath, media:r.list});
    }
    const result=db.submitMission({teamId:Number(teamId),missionId:Number(missionId),mediaPath});
    if(result && result.alreadyAccepted){
      // A teammate already got this mission accepted — discard this duplicate
      // upload so it can't be scored twice, and tell the player it's done.
      try{ fs.unlinkSync(path.join(UPLOAD_DIR, mediaPath)); }catch(e){}
      return res.status(409).json({error:'Already completed', code:'already_completed'});
    }
    const sub=db.getSubmission(Number(teamId),Number(missionId));
    if(!sub) return res.status(400).json({error:'Mission is not assigned to this team'});
    io.to(`gm_${gameId}`).emit('submission_new',{submissionId:sub.id,teamId:Number(teamId),missionId:Number(missionId),mediaPath});
    res.json({success:true,mediaPath});
  }
);

// ── Review ────────────────────────────────────────────────────────────────────
app.post('/api/submissions/:id/review', (req,res) => {
  const {action,message,gameId}=req.body;
  const sub=db.getSubmissionById(Number(req.params.id));
  if(!sub) return res.status(404).json({error:'Not found'});
  if(action==='accept') {
    db.acceptSubmission(sub.id);
    io.to(`team_${sub.team_id}`).emit('mission_accepted',{missionId:sub.mission_id});
  } else {
    db.rejectSubmission(sub.id,message);
    const fp=uploadFile(sub.media_path);
    if(fp && fs.existsSync(fp)) fs.unlinkSync(fp);
    io.to(`team_${sub.team_id}`).emit('mission_rejected',{missionId:sub.mission_id,message});
    postRejectionToChat(gameId, sub.team_id, db.getMission(sub.mission_id), message);
  }
  io.to(`gm_${gameId}`).emit('submission_reviewed',{submissionId:sub.id,action,teamId:sub.team_id,missionId:sub.mission_id});
  io.to(`gm_${gameId}`).emit('rankings_update',db.getRankings(gameId));
  res.json({success:true});
});

// ── Media rotation ──────────────────────────────────────────────────────────
// The GM can rotate a sideways photo/selfie from the lightbox. We persist the
// chosen rotation (degrees clockwise, 0/90/180/270) rather than re-encoding the
// file, so it's lossless + reversible and applied consistently in the
// dashboard, the ZIP export and the collage. It is GM work, so it takes no
// Settings login: these routes used to, and a GM who had not unlocked Settings
// in that tab rotated for nothing, since the rotation was silently not saved.
app.post('/api/submissions/:id/rotate', (req,res) => {
  const sub = db.getSubmissionById(Number(req.params.id));
  if(!sub) return res.status(404).json({error:'Not found'});
  const deg = Number(req.body.rotation);
  db.setSubmissionRotation(sub.id, deg);
  const updated = db.getSubmissionById(sub.id);
  res.json({success:true, rotation: updated.media_rotation});
});
app.post('/api/cr/submissions/:id/rotate', (req,res) => {
  const sub = db.getCrSubmission(Number(req.params.id));
  if(!sub) return res.status(404).json({error:'Not found'});
  db.setCrSubmissionRotation(sub.id, Number(req.body.rotation));
  const updated = db.getCrSubmission(sub.id);
  res.json({success:true, rotation: updated.media_rotation});
});
app.post('/api/games/:gameId/teams/:teamId/selfie/rotate', (req,res) => {
  const team = db.getTeam(Number(req.params.teamId));
  if(!team) return res.status(404).json({error:'Not found'});
  db.setTeamSelfieRotation(team.id, Number(req.body.rotation));
  const updated = db.getTeam(team.id);
  io.to(`gm_${req.params.gameId}`).emit('team_selfie_updated', {teamId: team.id, selfiePath: updated.selfie_path, rotation: updated.selfie_rotation});
  res.json({success:true, rotation: updated.selfie_rotation});
});

// ── Game rules (for player) ────────────────────────────────────────────────────
app.get('/api/games/:id/rules', (req,res) => {
  const rules = db.getGameRules(req.params.id);
  res.json(rules);
});

// A rejection also lands in the team's chat, tagged with the mission it was
// about. The popup is easy to dismiss and then the reason is gone; in chat it
// stays readable next to everything else the GM said. Stored with a per-language
// copy so each device renders the label and mission name in its own language
// (the GM's typed reason is passed through as written).
const REJECT_LABEL = {de:'Abgelehnt', en:'Rejected', fr:'Refusé', it:'Rifiutato', es:'Rechazado', zh:'未通过'};
function postRejectionToChat(gameId, teamId, mission, message){
  if(!gameId || !teamId) return;
  const reason = String(message||'').trim();
  const nameIn = l => String((mission && (mission['name_'+l] || mission.name_de || mission.name_en || mission.name)) || '').trim();
  const langMsgs = {};
  ['de','en','fr','it','es','zh'].forEach(l => {
    const name = nameIn(l);
    langMsgs[l] = `❌ ${REJECT_LABEL[l]}${name ? ': ' + name : ''}` + (reason ? `\n${reason}` : '');
  });
  const content = langMsgs.de;
  const msgId = db.saveMessage({gameId, teamId, content, fromGm:1, contentLangs:langMsgs});
  const msg = {id:msgId, content, messages:langMsgs, fromGm:1, teamId, gameId, timestamp:Date.now(), rejection:true};
  io.to(`team_${teamId}`).emit('chat_message', msg);
  io.to(`gm_${gameId}`).emit('chat_message', msg);
}

// ── Chat ──────────────────────────────────────────────────────────────────────
app.post('/api/games/:gameId/chat', (req,res) => {
  const {teamId,content,fromGm}=req.body;
  const msgId=db.saveMessage({gameId:req.params.gameId,teamId:teamId||null,content,fromGm});
  const msg={id:msgId,content,fromGm,teamId:teamId||null,gameId:req.params.gameId,timestamp:Date.now()};
  if(teamId){
    // Direct message to one team. The GM isn't in that team room, so send a
    // separate copy to the GM dashboard.
    io.to(`team_${teamId}`).emit('chat_message',msg);
    io.to(`gm_${req.params.gameId}`).emit('chat_message',msg);
  } else {
    // Broadcast to everyone. The GM also joins game_<id> (see join_gm), so a
    // single emit to game_ reaches players AND the GM — emitting to gm_ as well
    // would double the message on the GM dashboard.
    io.to(`game_${req.params.gameId}`).emit('chat_message',msg);
  }
  res.json({success:true,msg});
});
app.get('/api/games/:gameId/chat', (req,res) =>
  res.json(db.getMessages(req.params.gameId, req.query.teamId ? Number(req.query.teamId) : null)));

// ── Timer ─────────────────────────────────────────────────────────────────────
app.post('/api/games/:gameId/timer', (req,res) => {
  const {action, seconds}=req.body;
  const game=db.getGame(req.params.gameId);
  if(!game) return res.status(404).json({error:'Not found'});
  const now=Date.now();
  if(action==='start' && !game.timer_running) {
    // A Christmas game at a location that asks for a meeting point doesn't
    // start without one (db.gameNeedsMeeting; Rail Adventure never waits).
    if(!game.meeting_point && db.gameNeedsMeeting(game))
      return res.status(409).json({error:'meeting_point_required'});
    db.updateGame(req.params.gameId,{timer_started_at: now-(game.timer_paused_elapsed||0), timer_running:1, status:'active', paused_at:null});
    try { db.markGameStatStarted(req.params.gameId); } catch(e){}
  } else if(action==='pause' && game.timer_running && game.timer_started_at) {
    // status:'paused' is its own state — it used to stay 'active', so the game
    // list showed a paused game as "waiting", indistinguishable from one that
    // was never started. paused_at drives the idle sweep below.
    db.updateGame(req.params.gameId,{timer_paused_elapsed: now-game.timer_started_at, timer_running:0, status:'paused', paused_at: now});
  } else if(action==='adjust' && typeof seconds==='number') {
    // Add or subtract seconds from the total duration. getTimerState derives
    // `remaining` live as (timer_duration - elapsed), so changing the duration
    // alone shifts the remaining time immediately — whether the clock is
    // running or paused. Do NOT also move timer_started_at: that changes
    // `elapsed` by the same amount and exactly cancels the duration change
    // (net zero while running), and because timer_duration is floored at 10s
    // but the started_at shift isn't, a large subtract could even invert into
    // an increase. One line, both bugs gone.
    const newDuration = Math.max(10, (game.timer_duration||3600) + seconds);
    db.updateGame(req.params.gameId,{timer_duration: newDuration});
  }
  const updated=db.getGame(req.params.gameId);
  const state=getTimerState(updated);
  io.to(`game_${req.params.gameId}`).emit('timer_state',state);
  io.to(`gm_${req.params.gameId}`).emit('timer_state',state);
  res.json({success:true,state});
});



// ── CR Hints ──────────────────────────────────────────────────────────────────
// Optional ?type=gps|answer to scope the result to one hint group. Without
// the query param we still return every hint for backward compatibility.
app.get('/api/cr/hints/:missionId', (req,res) => {
  const type = req.query.type === 'gps' || req.query.type === 'answer' ? req.query.type : null;
  res.json(db.getCrHints(req.params.missionId, type));
});

// Multer was writing to UPLOAD_DIR/<gameId|misc>/<filename>, but the DB stores
// `cr_hints/<filename>`. So `/uploads/cr_hints/<filename>` 404'd and the player
// saw a broken-image icon. Move the file into cr_hints/ after upload.
function _moveHintFileIntoPlace(req){
  if(!req.file) return null;
  const destDir = path.join(UPLOAD_DIR,'cr_hints');
  if(!fs.existsSync(destDir)) fs.mkdirSync(destDir,{recursive:true});
  const dest = path.join(destDir, req.file.filename);
  try { fs.renameSync(req.file.path, dest); }
  catch(e) { fs.copyFileSync(req.file.path, dest); fs.unlinkSync(req.file.path); }
  return `cr_hints/${req.file.filename}`;
}

app.post('/api/cr/hints/:missionId', upload.single('image'), (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  const imagePath = _moveHintFileIntoPlace(req);
  const id = db.createCrHint({
    mission_id: req.params.missionId,
    order_index: req.body.order_index||0,
    text_de: req.body.text_de||'', text_en: req.body.text_en||'',
    text_fr: req.body.text_fr||'', text_it: req.body.text_it||'',
    text_es: req.body.text_es||'',
    text_zh: req.body.text_zh,
    image_path: imagePath,
    hint_type: req.body.hint_type === 'gps' ? 'gps' : 'answer',
  });
  res.json({id, success:true});
});

app.put('/api/cr/hints/:id', upload.single('image'), (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  const existing = db.getCrHint(req.params.id);
  if(!existing) return res.status(404).json({error:'Not found'});
  const newPath  = _moveHintFileIntoPlace(req);
  const imagePath = newPath || (req.body.clear_image==='1' ? null : existing.image_path);
  db.updateCrHint(req.params.id, {
    order_index: req.body.order_index||0,
    text_de: req.body.text_de||'', text_en: req.body.text_en||'',
    text_fr: req.body.text_fr||'', text_it: req.body.text_it||'',
    text_es: req.body.text_es||'',
    text_zh: req.body.text_zh,
    image_path: imagePath,
    hint_type: req.body.hint_type === 'gps' ? 'gps' : 'answer',
  });
  res.json({success:true});
});

app.delete('/api/cr/hints/:id', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  db.deleteCrHint(req.params.id);
  res.json({success:true});
});

app.post('/api/cr/hints/reorder/:missionId', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  db.reorderCrHints(req.params.missionId, req.body.order);
  res.json({success:true});
});

// Request next hint. `type` is 'gps' or 'answer' (default) so the GPS hint
// stream and the answer hint stream advance independently per team.
app.post('/api/games/:gameId/cr/hint', (req,res) => {
  const {teamId, missionId} = req.body;
  const type = req.body.type === 'gps' ? 'gps' : 'answer';
  const hints = db.getCrHints(missionId, type);
  if(!hints.length) return res.json({hint:null, index:-1, total:0, type});
  const used = db.incrementTeamHints(req.params.gameId, teamId, missionId, type);
  const idx = Math.min(used-1, hints.length-1);
  res.json({hint: hints[idx], index: idx, total: hints.length, type, allUsed: used >= hints.length});
});

// Answer submission for question missions
app.post('/api/games/:gameId/cr/answer', (req,res) => {
  const _blk = playBlocked(req.params.gameId);
  if(_blk) return res.status(403).json({error:_blk});
  const {teamId, missionId, answer} = req.body;
  const mission = db.getCrMission(missionId);
  if(!mission) return res.status(404).json({error:'Not found'});
  // Whitespace-tolerant FULL match against every accepted spelling the GM
  // listed, in any language. Never a substring: the old test accepted any
  // fragment (a single correct letter passed, "eiter" matched "Heitere Fahne").
  // Case is ignored unless the mission opts into answer_case_sensitive.
  const caseSensitive = !!mission.answer_case_sensitive;
  const norm = s => {
    const t = String(s == null ? '' : s).trim().replace(/\s+/g, ' ');
    return caseSensitive ? t : t.toLowerCase();
  };
  const correctAnswers = ['answer_de','answer_en','answer_fr','answer_it','answer_es','answer_zh']
    .flatMap(f => db.parseAnswerList(mission[f]))
    .map(norm)
    .filter(Boolean);
  const userAnswer = norm(answer);
  const correct = !!userAnswer && correctAnswers.some(a => a === userAnswer);
  res.json({correct, message: correct ? 'Richtig!' : 'Leider falsch. Versuche es erneut!'});
});

// In-app scan puzzle (QR / AR image). One endpoint for all three modes.
//   qr    → payload = decoded text, compared case-insensitively to scan_code / a fragment.
//   image → detected:true from the client's MindAR (recognition is client-trusted; the
//           .mind target is downloaded to the client anyway, so there's no secret to hide).
// solve → award; reveal → unlock the task via the arrival flag; fragment → collect, award on last.
app.post('/api/games/:gameId/cr/scan', (req,res) => {
  const gameId = req.params.gameId;
  const { teamId, missionId, payload, detected } = req.body;
  const _blk = playBlocked(gameId);
  if(_blk) return res.status(403).json({error:_blk});
  if(db.isTeamFrozen(gameId, Number(teamId))) return res.status(423).json({error:'frozen'});
  const mission = db.getCrMission(missionId);
  if(!mission || !mission.use_scan) return res.status(400).json({error:'Not a scan mission'});
  const norm = s => String(s||'').trim().toLowerCase();
  const isImage = mission.scan_type === 'image';
  const got = norm(payload);
  const crMode = db.getGameCrMode(gameId);
  const missions = crMode ? db.getLinearCrMissions(crMode.id) : [];

  // ── fragment mode (QR only — image can't distinguish which fragment) ──
  if(mission.scan_mode === 'fragment'){
    if(isImage) return res.json({correct:false, message:'Fragments require QR'});
    let fragments = [];
    try { fragments = JSON.parse(mission.scan_fragments||'[]'); } catch {}
    fragments = fragments.map(norm).filter(Boolean);
    if(!fragments.length) return res.json({correct:false, message:'No fragments configured'});
    if(!fragments.includes(got)) return res.json({correct:false});
    const prog = db.getCrMissionProgress(gameId, teamId, mission.id) || {};
    let collected = []; try { collected = JSON.parse(prog.scan_collected||'[]'); } catch {}
    if(!collected.includes(got)) collected.push(got);
    db.upsertCrMissionProgress(gameId, teamId, mission.id, { scan_collected: JSON.stringify(collected) });
    const total = fragments.length, have = collected.filter(c=>fragments.includes(c)).length;
    if(have >= total){
      const score = scoreForCrMission(mission, prog);
      const result = completeCrTeamMission(gameId, teamId, mission, score, {status:'completed'}) || {};
      return res.json({correct:true, complete:true, collected:have, total, ...crProgressPayload(gameId, teamId, missions, result.state || crMissionState(gameId, teamId, missions))});
    }
    return res.json({correct:true, complete:false, collected:have, total});
  }

  // ── solve / reveal: match the single code (or trust image detection) ──
  const matched = isImage ? !!detected : (norm(mission.scan_code) && got === norm(mission.scan_code));
  if(!matched) return res.json({correct:false});

  if(mission.scan_mode === 'reveal'){
    // Unlock the task: reuse the arrival flag so the player's popup reveals the
    // task (the player render treats a reveal-scan mission like a GPS lock).
    db.recordCrArrival(gameId, teamId, mission.id);
    io.to(`team_${teamId}`).emit('cr_arrived', {missionId: mission.id, distance:0, sticky:true, viaScan:true});
    return res.json({correct:true, revealed:true});
  }

  // solve → award. Mirror the one-shot / cooldown guards from
  // /cr/special/complete so re-scanning the same code can't farm points.
  if(mission.is_special){
    const sp = db.getCrSpecialProgress(gameId, teamId, mission.id) || {};
    const now = Date.now();
    const alreadyOneShot = !mission.is_repeatable && (sp.completed_count||0) > 0;
    let onCooldown = false;
    if(mission.is_repeatable && sp.last_attempt && mission.repeat_minutes > 0){
      onCooldown = (now - sp.last_attempt) < mission.repeat_minutes*60*1000;
    }
    // The scan matched, but the team isn't eligible to score again — acknowledge
    // completion (so the client stops the camera) without awarding a second time.
    if(alreadyOneShot || onCooldown){
      return res.json({correct:true, complete:true, score:0, alreadyCompleted:true});
    }
    const score = mission.points || 0;
    if(score > 0) db.addTeamScore(teamId, score);
    db.upsertCrSpecialProgress(gameId, teamId, mission.id, { completed_count:(sp.completed_count||0)+1, last_attempt:now });
    io.to(`gm_${gameId}`).emit('rankings_update', db.getRankings(gameId));
    return res.json({correct:true, complete:true, score});
  }
  const prog = db.getCrMissionProgress(gameId, teamId, mission.id) || db.getCrProgress(gameId, teamId) || {};
  const score = scoreForCrMission(mission, prog);
  const result = completeCrTeamMission(gameId, teamId, mission, score, {status:'completed'}) || {};
  res.json({correct:true, complete:true, score, ...crProgressPayload(gameId, teamId, missions, result.state || crMissionState(gameId, teamId, missions))});
});


// ════════════════════════════════════════════════════════════
//   CITYRUSH ROUTES
// ════════════════════════════════════════════════════════════

function crMediaMatchesMission(mission, mediaPath) {
  const req = mission.media_required || 'none';
  if (!mediaPath || req === 'none') return true;
  const p = String(mediaPath).toLowerCase();
  const looksVideo = /\.(mp4|webm|mov|m4v|mkv)$/i.test(p);
  if (req === 'photo' && looksVideo) return false;
  if (req === 'video' && !looksVideo) return false;
  return true;
}

// ── CR Modes ──────────────────────────────────────────────────────────────────
app.get('/api/cr/modes', (req,res) => res.json(db.getCrModes()));
app.post('/api/cr/modes', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  const {name, allow_photo, allow_video, ruleset_id, timer_default, allowed_langs, rush_mode} = req.body;
  const id = db.createCrMode({name, allow_photo, allow_video, ruleset_id, timer_default, allowed_langs, rush_mode});
  res.json({id, success:true});
});
// Declared before '/api/cr/modes/:id'. Body: { order: [crModeId, ...] }.
app.put('/api/cr/modes/reorder', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  db.reorderCrModes(Array.isArray(req.body.order) ? req.body.order : []);
  res.json({success:true});
});
app.put('/api/cr/modes/:id', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  const {name, allow_photo, allow_video, ruleset_id, timer_default, allowed_langs, rush_mode} = req.body;
  db.updateCrMode(req.params.id, {name, allow_photo, allow_video, ruleset_id, timer_default, allowed_langs, rush_mode});
  res.json({success:true});
});
app.delete('/api/cr/modes/:id', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  try {
    db.deleteCrMode(req.params.id);
    io.emit('settings_updated', {type:'cr_modes'});
    res.json({success:true});
  } catch(e) {
    res.status(500).json({error:'Delete failed: '+e.message});
  }
});

// ── CR Missions ────────────────────────────────────────────────────────────────
app.get('/api/cr/missions', (req,res) => res.json(db.getCrMissions(req.query.mode_id)));
app.post('/api/cr/missions', (req,res) => {
  const {password,...data} = req.body;
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  const id = db.createCrMission(data);
  io.emit('settings_updated', {type:'cr_missions'});
  res.json({id, success:true});
});
app.put('/api/cr/missions/:id', (req,res) => {
  const {password,...data} = req.body;
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  db.updateCrMission(req.params.id, data);
  io.emit('settings_updated', {type:'cr_missions'});
  res.json({success:true});
});
app.delete('/api/cr/missions/:id', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  try {
    db.deleteCrMission(req.params.id);
    io.emit('settings_updated', {type:'cr_missions'});
    res.json({success:true});
  } catch(e) {
    res.status(500).json({error:'Delete failed: '+e.message});
  }
});
app.post('/api/cr/missions/reorder', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  db.reorderCrMissions(req.body.mode_id, req.body.order);
  res.json({success:true});
});

// Puzzle image upload for a CR mission. Multer drops the file under
// UPLOAD_DIR/<gameId|misc>/, so move it into cr_puzzles/ (matching the stored
// path) like the hint uploader does, then persist puzzle_image on the mission.
function _movePuzzleFileIntoPlace(req){
  if(!req.file) return null;
  const destDir = path.join(UPLOAD_DIR,'cr_puzzles');
  if(!fs.existsSync(destDir)) fs.mkdirSync(destDir,{recursive:true});
  const dest = path.join(destDir, req.file.filename);
  try { fs.renameSync(req.file.path, dest); }
  catch(e) { fs.copyFileSync(req.file.path, dest); fs.unlinkSync(req.file.path); }
  return `cr_puzzles/${req.file.filename}`;
}
app.post('/api/cr/missions/:id/puzzle-image', upload.single('image'), (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  if(!req.file) return res.status(400).json({error:'No file'});
  const mission = db.getCrMission(req.params.id);
  if(!mission) return res.status(404).json({error:'Not found'});
  const rel = _movePuzzleFileIntoPlace(req);
  db.updateCrMission(req.params.id, { puzzle_image: rel });
  io.emit('settings_updated', {type:'cr_missions'});
  res.json({success:true, puzzle_image: rel});
});

// Task reference image — optional image attached to a mission's task. Shown to
// players via a "View image" button (only when set). Lands the file under
// task_images/. POST with clear=1 and no file removes it. One uploader serves
// both MiSSiONS missions and Rail Adventure cr_missions.
function _moveTaskFileIntoPlace(req){
  if(!req.file) return null;
  const destDir = path.join(UPLOAD_DIR,'task_images');
  if(!fs.existsSync(destDir)) fs.mkdirSync(destDir,{recursive:true});
  const dest = path.join(destDir, req.file.filename);
  try { fs.renameSync(req.file.path, dest); }
  catch(e) { fs.copyFileSync(req.file.path, dest); fs.unlinkSync(req.file.path); }
  return `task_images/${req.file.filename}`;
}
app.post('/api/missions/:id/task-image', upload.single('image'), (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  if(!db.getMission(req.params.id)) return res.status(404).json({error:'Not found'});
  if(req.body.clear==='1' && !req.file){ db.setMissionTaskImage(req.params.id, null); io.emit('settings_updated',{type:'missions'}); return res.json({success:true, task_image:null}); }
  if(!req.file) return res.status(400).json({error:'No file'});
  const rel = _moveTaskFileIntoPlace(req);
  db.setMissionTaskImage(req.params.id, rel);
  io.emit('settings_updated', {type:'missions'});
  res.json({success:true, task_image: rel});
});
// ── The 16 standard Christmas missions (the mission poster) ─────────────────
// public/assets/christmas/missions/: one picture per mission plus missions.json.
// A mission counts as one of them when its title matches, ignoring case,
// punctuation, umlaut spelling and a number in front ("1. KI Weihnachtswitz"
// is "KI-Weihnachtswitz"), in any of its languages.
const XMAS_DIR = path.join(PUBLIC_DIR, 'assets', 'christmas', 'missions');
let _xmasSet = null;
function xmasSet(){
  if(!_xmasSet){ try { _xmasSet = JSON.parse(fs.readFileSync(path.join(XMAS_DIR, 'missions.json'), 'utf8')); } catch(e) { _xmasSet = []; } }
  return _xmasSet;
}
const xmasKey = s => String(s || '').toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss')
  .replace(/^[\s#]*\d+[\s.):-]*/, '').replace(/[^a-z0-9]/g, '');
function xmasMatch(m){
  const keys = [m.name_de, m.mission_name, m.name, m.name_en, m.name_fr, m.name_it, m.name_es, m.name_zh].map(xmasKey).filter(Boolean);
  return xmasSet().find(s => keys.includes(xmasKey(s.title))) || null;
}
const xmasTileUrl = f => `/assets/christmas/missions/${encodeURIComponent(path.basename(f))}`;
// Standard tile pictures for a mode's missions without one of their own: the
// poster picture of the same title first, then, so no tile is empty, the
// poster pictures nobody uses yet in the missions' order (round again when
// there are more missions than pictures). Per mode, so a mission shows the
// same picture in every game. Map: mission id -> picture file.
function xmasStdTiles(modeId){
  const set = xmasSet(), out = new Map();
  if(!set.length) return out;
  const used = new Set(), rest = [];
  for(const m of db.getMissions(modeId)){            // in the mode's order
    const s = xmasMatch(m);
    if(s) used.add(s.image);
    if(m.tile_image) continue;
    if(s) out.set(m.id, s.image); else rest.push(m);
  }
  const free = set.map(s => s.image).filter(f => !used.has(f));
  const pool = free.length ? free : set.map(s => s.image);
  rest.forEach((m, i) => out.set(m.id, pool[i % pool.length]));
  return out;
}
// Gives a mission its own copy of the standard picture as its tile picture,
// like an upload, so replacing it in the mission editor works as usual and
// never touches the originals.
function giveXmasPicture(s, missionId){
  const destDir = path.join(UPLOAD_DIR, 'tile_images');
  const file = `${uuidv4()}${path.extname(s.image) || '.webp'}`;
  try {
    if(!fs.existsSync(destDir)) fs.mkdirSync(destDir, {recursive:true});
    fs.copyFileSync(path.join(XMAS_DIR, path.basename(s.image)), path.join(destDir, file));
    db.setMissionTileImage(missionId, `tile_images/${file}`);
    return true;
  } catch(e) { console.warn('[christmas-set] picture not copied:', s.image, e.message); return false; }
}
// 2.6.38 and 2.7.0 put the standard pictures into the task image, which is a
// different thing (the reference picture behind "Bild ansehen"). Moved once to
// the tile picture: a task image that is byte for byte one of the standard
// pictures can only have been put there by the Christmas set.
(function moveXmasTaskImages(){
  if(db.getSetting('xmas_tiles_moved') === '1') return;
  try {
    const std = new Map();                           // file size -> hashes
    for(const s of xmasSet()){
      const b = fs.readFileSync(path.join(XMAS_DIR, path.basename(s.image)));
      if(!std.has(b.length)) std.set(b.length, new Set());
      std.get(b.length).add(crypto.createHash('sha256').update(b).digest('hex'));
    }
    let moved = 0;
    for(const m of db.getMissions()){
      if(!m.task_image || m.tile_image || String(m.task_image).includes('..')) continue;
      const f = path.join(UPLOAD_DIR, m.task_image);
      let size; try { size = fs.statSync(f).size; } catch(e) { continue; }
      const hashes = std.get(size); if(!hashes) continue;
      if(hashes.has(crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'))){
        db.setMissionTileImage(m.id, m.task_image); db.setMissionTaskImage(m.id, null); moved++;
      }
    }
    db.setSetting('xmas_tiles_moved', '1');
    if(moved) console.log(`[christmas] moved ${moved} standard pictures from task image to tile picture`);
  } catch(e) { console.warn('[christmas] moving tile pictures failed:', e.message); }
})();
// A mission's own tile picture, separate from its task image. POST with
// clear=1 and no file goes back to the standard picture.
app.post('/api/missions/:id/tile-image', upload.single('image'), (req,res) => {
  const drop = () => { if(req.file) { try { fs.unlinkSync(req.file.path); } catch(e) {} } };
  if(!isGmAuthed(req)){ drop(); return res.status(401).json({error:'Unauthorized'}); }
  const m = db.getMission(req.params.id);
  if(!m){ drop(); return res.status(404).json({error:'Not found'}); }
  let rel = null;
  if(req.file){
    if(!TILE_TYPES.has(String(req.file.mimetype||'').toLowerCase())){ drop(); return res.status(400).json({error:'Unsupported image type'}); }
    const destDir = path.join(UPLOAD_DIR, 'tile_images');
    if(!fs.existsSync(destDir)) fs.mkdirSync(destDir, {recursive:true});
    const dest = path.join(destDir, req.file.filename);
    try { fs.renameSync(req.file.path, dest); } catch(e) { fs.copyFileSync(req.file.path, dest); fs.unlinkSync(req.file.path); }
    rel = `tile_images/${req.file.filename}`;
  } else if(req.body.clear !== '1') return res.status(400).json({error:'No file'});
  // Remove the old picture unless another mission still shows it (a copied mission).
  const old = m.tile_image;
  if(old && !String(old).includes('..') && !db.getMissions().some(x => x.id !== m.id && (x.tile_image === old || x.task_image === old))){
    try { fs.unlinkSync(path.join(UPLOAD_DIR, old)); } catch(e) {}
  }
  db.setMissionTileImage(m.id, rel);
  io.emit('settings_updated', {type:'missions'});
  res.json({success:true, tile_image: rel});
});
// Adds the missing standard missions to a mode and gives the ones it already
// has their picture when they have none yet, so a second press changes nothing.
app.post('/api/modes/:id/christmas-set', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  const mode = db.getMode(Number(req.params.id));
  if(!mode) return res.status(404).json({error:'Mode not found'});
  const set = xmasSet();
  if(!set.length) return res.status(500).json({error:'Christmas set missing'});
  const existing = db.getMissions(mode.id);
  let added = 0, pictured = 0;
  for(const s of set){
    const same = existing.find(m => xmasMatch(m) === s);
    if(same){ if(!same.tile_image && giveXmasPicture(s, same.id)) pictured++; continue; }
    const id = db.createMission({mode_id: mode.id, name: s.title, name_de: s.title, task_de: s.text,
      media_type: s.media_type === 'video' ? 'video' : 'photo', points: s.points || 1});
    giveXmasPicture(s, id);
    added++;
  }
  if(added || pictured) io.emit('settings_updated', {type:'missions'});
  res.json({success:true, added, pictured});
});
// Meeting point of a game: typed in by the GM on the dashboard (no manager
// login, like every GM action) and shown to the teams when the game ends. Sent
// live, so a change after the end still reaches the end screen.
app.put('/api/games/:gameId/meeting-point', (req,res) => {
  const game = db.getGame(req.params.gameId);
  if(!game) return res.status(404).json({error:'Not found'});
  db.setGameMeetingPoint(game.id, req.body && req.body.text);
  const text = db.getGame(game.id).meeting_point || null;
  const meeting = resolveMeeting(text);
  io.to(`game_${game.id}`).emit('meeting_point', {text, meeting});
  io.to(`gm_${game.id}`).emit('meeting_point', {text, meeting});
  res.json({success:true, meeting_point: text, meeting});
});
// ── Saved meeting points ────────────────────────────────────────────────────
// Places with GPS and a prepared text, saved by a manager in Settings. The GM
// taps one in the meeting point window, which puts the text and the name in
// curly braces into the field: "Wir treffen uns beim Kiosk. {Bahnhof Baden}".
// Players never see the braces; the map buttons on their end screen lead to the
// point's coordinates; and while the prepared text is left as it is, each
// player reads it in their own language. A tag may also hold coordinates
// ("{47.4762, 8.3075}") or an address for the maps to search.
const MEET_LANGS = ['de','en','fr','it','es','zh'];
const MEET_TEXT_MAX = 280;
const meetSquash = s => String(s || '').split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
function meetTexts(t){
  const out = {};
  if(t && typeof t === 'object') MEET_LANGS.forEach(l => { const v = String(t[l] == null ? '' : t[l]).trim().slice(0, MEET_TEXT_MAX); if(v) out[l] = v; });
  return out;
}
function meetingPoints(){
  let list = [];
  try { list = JSON.parse(db.getSetting('meeting_points') || '[]'); } catch(e) {}
  return (Array.isArray(list) ? list : [])
    .filter(p => p && typeof p.name === 'string' && p.name.trim() && Number.isFinite(p.lat) && Number.isFinite(p.lng))
    .map(p => ({name: p.name, lat: p.lat, lng: p.lng, text: meetTexts(p.text)}));
}
function parseCoords(s){
  const m = String(s || '').trim().match(/^(-?\d{1,2}(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:[.,]\d+)?)$/);
  if(!m) return null;
  const lat = Number(m[1].replace(',', '.')), lng = Number(m[2].replace(',', '.'));
  return (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) ? {lat, lng} : null;
}
// What players get from a meeting point text: the words to show (texts: one
// per language, when they are a point's prepared text), and where the map
// buttons lead (coordinates, or a text to search for). null for no text.
function resolveMeeting(raw){
  const s = String(raw || '');
  if(!s.trim()) return null;
  const tags = [...s.matchAll(/\{([^{}]*)\}/g)].map(m => m[1].trim()).filter(Boolean);
  const text = meetSquash(s.replace(/\{[^{}]*\}/g, ' '));
  const tag = tags[0] || '';
  let geo = null, place = '', texts = null;
  if(tag){
    const p = meetingPoints().find(x => x.name.trim().toLowerCase() === tag.toLowerCase());
    if(p){
      geo = {lat:p.lat, lng:p.lng}; place = p.name.trim();
      const langs = MEET_LANGS.filter(l => p.text[l]);
      if(langs.length && (!text || langs.some(l => meetSquash(p.text[l]) === text))) texts = Object.fromEntries(langs.map(l => [l, p.text[l]]));
    }
    else geo = parseCoords(tag);
  }
  return {
    text: text || (texts && (texts.de || texts[Object.keys(texts)[0]])) || place || (geo ? '' : tag),
    texts,
    lat: geo ? geo.lat : null,
    lng: geo ? geo.lng : null,
    q: geo ? '' : (tag || text),
    place,
  };
}
// The list itself: read by the GM page (no login, like all GM work), written
// from Settings with the manager login. Names are what the tags refer to, so
// each is unique and free of braces.
app.get('/api/meeting-points', (req,res) => res.json(meetingPoints()));
app.put('/api/meeting-points', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  const list = req.body && Array.isArray(req.body.points) ? req.body.points : null;
  if(!list || list.length > 200) return res.status(400).json({error:'invalid'});
  const seen = new Set(), out = [];
  for(let i = 0; i < list.length; i++){
    const p = list[i] || {};
    const name = String(p.name || '').trim().slice(0, 80);
    const lat = Number(p.lat), lng = Number(p.lng);
    if(!name || /[{}]/.test(name) || seen.has(name.toLowerCase())) return res.status(400).json({error:'bad_name', index:i});
    if(!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return res.status(400).json({error:'bad_coords', index:i});
    seen.add(name.toLowerCase());
    out.push({name, lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6, text: meetTexts(p.text)});
  }
  db.setSetting('meeting_points', JSON.stringify(out));
  res.json({success:true, points: out});
});
app.post('/api/cr/missions/:id/task-image', upload.single('image'), (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  if(!db.getCrMission(req.params.id)) return res.status(404).json({error:'Not found'});
  if(req.body.clear==='1' && !req.file){ db.updateCrMission(req.params.id, { task_image: null }); io.emit('settings_updated',{type:'cr_missions'}); return res.json({success:true, task_image:null}); }
  if(!req.file) return res.status(400).json({error:'No file'});
  const rel = _moveTaskFileIntoPlace(req);
  db.updateCrMission(req.params.id, { task_image: rel });
  io.emit('settings_updated', {type:'cr_missions'});
  res.json({success:true, task_image: rel});
});

// AR scan target upload — the source image a player points the camera at plus
// the compiled MindAR `.mind` target (compiled client-side in the GM editor).
// Both land under uploads/ar_targets/. POST with clear=1 and no files removes
// them. Uses upload.fields because two files arrive together.
function _moveScanFileIntoPlace(file){
  if(!file) return null;
  const destDir = path.join(UPLOAD_DIR,'ar_targets');
  if(!fs.existsSync(destDir)) fs.mkdirSync(destDir,{recursive:true});
  const dest = path.join(destDir, file.filename);
  try { fs.renameSync(file.path, dest); }
  catch(e) { fs.copyFileSync(file.path, dest); fs.unlinkSync(file.path); }
  return `ar_targets/${file.filename}`;
}
app.post('/api/cr/missions/:id/scan-target', upload.fields([{name:'image',maxCount:1},{name:'mind',maxCount:1}]), (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  if(!db.getCrMission(req.params.id)) return res.status(404).json({error:'Not found'});
  const img  = req.files && req.files.image && req.files.image[0];
  const mind = req.files && req.files.mind  && req.files.mind[0];
  if(req.body.clear==='1' && !img && !mind){
    db.updateCrMission(req.params.id, { scan_image:null, scan_target:null });
    io.emit('settings_updated', {type:'cr_missions'});
    return res.json({success:true, scan_image:null, scan_target:null});
  }
  if(!img || !mind) return res.status(400).json({error:'Need both image and compiled target'});
  const updates = { scan_image:_moveScanFileIntoPlace(img), scan_target:_moveScanFileIntoPlace(mind) };
  db.updateCrMission(req.params.id, updates);
  io.emit('settings_updated', {type:'cr_missions'});
  res.json({success:true, ...updates});
});

// Ordering-puzzle image upload. Not tied to a mission id (the GM builds the
// ordered list before the mission even exists), so it just stores one file and
// returns its path; the ordered list is persisted via puzzle_order_images.
app.post('/api/cr/puzzle-order-image', upload.single('image'), (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  if(!req.file) return res.status(400).json({error:'No file'});
  const rel = _movePuzzleFileIntoPlace(req);
  res.json({success:true, file: rel});
});

// Brand logo image upload (Settings → Logo). Stores the file under
// uploads/branding/ and records its path in the logo_image setting.
app.post('/api/settings/logo-image', upload.single('image'), (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  if(!req.file) return res.status(400).json({error:'No file'});
  const destDir = path.join(UPLOAD_DIR,'branding');
  if(!fs.existsSync(destDir)) fs.mkdirSync(destDir,{recursive:true});
  const dest = path.join(destDir, req.file.filename);
  try { fs.renameSync(req.file.path, dest); }
  catch(e){ fs.copyFileSync(req.file.path,dest); fs.unlinkSync(req.file.path); }
  const rel = `branding/${req.file.filename}`;
  db.setSetting('logo_image', rel);
  io.emit('settings_updated', {type:'logo'});
  res.json({success:true, logo_image: rel});
});

// QR image for the GM to print (Scan puzzle). Encodes the raw code string
// (NOT a URL), so a player scanning it in-app just decodes the code — it never
// opens a website. Public + cached; length-capped to avoid abuse. Used for the
// live preview in the mission editor and the printable QR sheet.
app.get('/api/qr.png', (req,res) => {
  const text = String(req.query.text||'').slice(0,512);
  if(!text) return res.status(400).end();
  const size = Math.min(1200, Math.max(120, parseInt(req.query.size)||400));
  QRCode.toBuffer(text, {errorCorrectionLevel:'H', width:size, margin:2}, (err,buf)=>{
    if(err) return res.status(500).end();
    res.setHeader('Content-Type','image/png');
    res.setHeader('Cache-Control','public, max-age=86400');
    res.end(buf);
  });
});

// ── CR Game info ──────────────────────────────────────────────────────────────
app.get('/api/games/:id/cr', (req,res) => {
  const crMode = db.getGameCrMode(req.params.id);
  if(!crMode) return res.json({active:false});
  const missions = db.getCrMissions(crMode.id);
  const missionsWithHints = missions.map(m => ({
    ...m,
    hints: db.getCrHints(m.id),                       // back-compat: full list
    gps_hints: db.getCrHints(m.id, 'gps'),            // pre-arrival reveals
    answer_hints: db.getCrHints(m.id, 'answer'),      // post-arrival reveals
  }));
  const progress = db.getAllCrProgress(req.params.id);
  const gps      = db.getTeamGps(req.params.id);
  const captures = db.getCrCaptures(req.params.id);
  const submissions = db.listCrSubmissions(req.params.id);
  const arrivals = db.listCrArrivalsForGame(req.params.id);
  const missionProgress = db.listCrMissionProgressForGame(req.params.id);
  const specialProgress = db.listCrSpecialProgressForGame(req.params.id);
  const freezes  = db.listFreezesForGame(req.params.id);
  res.json({active:true, crMode, missions: missionsWithHints.map(sanitizeCrMissionForPlayer), progress, missionProgress, gps, captures, submissions, arrivals, specialProgress, freezes});
});

// Pending review counts per team (regular + CR), so the dashboard's
// notification dot can show a number that only zeroes out when the queue
// is fully cleared.
app.get('/api/games/:id/pending-counts', (req,res) => {
  res.json(db.getPendingCountsByTeam(req.params.id));
});

// ── GPS updates ───────────────────────────────────────────────────────────────
app.post('/api/games/:gameId/gps', (req,res) => {
  const {teamId, lat, lng, playerKey} = req.body;
  if(!teamId||lat===undefined||lng===undefined) return res.status(400).json({error:'Missing params'});
  const updatedDb = db.updateTeamGps(req.params.gameId, teamId, lat, lng, playerKey||null);
  const payload = {teamId, lat, lng, playerKey: playerKey||null, ts: Date.now()};
  // Broadcast to GM and all players in the game (playerKey lets teammates see each other on the map)
  io.to(`game_${req.params.gameId}`).emit('gps_update', payload);
  io.to(`gm_${req.params.gameId}`).emit('gps_update', payload);
  res.json({success:true, persisted: updatedDb !== false});
});

// ── CR Team progress ──────────────────────────────────────────────────────────
app.get('/api/games/:gameId/cr/progress/:teamId', (req,res) => {
  let prog = db.getCrProgress(req.params.gameId, req.params.teamId);
  const crMode = db.getGameCrMode(req.params.gameId);
  if(!crMode) return res.json({active:false});
  // mission_index tracks the linear sequence only — special missions are
  // parallel and don't move the counter.
  const linear  = db.getLinearCrMissions(crMode.id);
  const special = db.getSpecialCrMissions(crMode.id);
  if(!prog && linear.length > 0) {
    db.initCrProgress(req.params.gameId, req.params.teamId, linear[0].id);
    prog = db.getCrProgress(req.params.gameId, req.params.teamId);
  }
  let state = crMissionState(req.params.gameId, req.params.teamId, linear);
  const progress = syncCrAggregateProgress(req.params.gameId, req.params.teamId, linear, state)
    || prog
    || {mission_index:state.nextIndex,status:state.finished?'finished':'active',score_earned:state.scoreEarned};
  state = crMissionState(req.params.gameId, req.params.teamId, linear);
  res.json({
    active:true, progress, currentMission: sanitizeCrMissionForPlayer(state.nextMission),
    totalMissions: linear.length,
    missionProgress: state.rows,
    completedMissionIds: state.completedMissionIds,
    pendingMissionIds: state.pendingMissionIds,
    skippedMissionIds: state.skippedMissionIds,
    specialMissions: special.map(sanitizeCrMissionForPlayer),
    arrivedMissionIds: db.listCrArrivals(req.params.gameId, Number(req.params.teamId)),
    specialProgress:  db.getCrSpecialProgressForTeam(req.params.gameId, Number(req.params.teamId)),
  });
});

// Compute the score a team would receive for completing the given CR mission
// right now (after applying time-based penalties).
function scoreForCrMission(mission, prog) {
  const elapsed = prog.started_at ? Math.floor((Date.now() - prog.started_at) / 1000) : 0;
  let score = mission.points;
  if(mission.is_timed && prog.started_at) {
    const overtime = Math.max(0, elapsed - mission.timer_seconds);
    const extraPenalties = Math.floor(overtime / (mission.penalty_interval||60));
    const totalPenalties = (prog.penalties||0) + extraPenalties;
    score = Math.max(0, mission.points - totalPenalties * (mission.penalty_points||2));
  }
  return score;
}

function crMissionState(gameId, teamId, missions) {
  const rows = db.getCrMissionProgressForTeam(gameId, teamId);
  const cleared = new Set();
  const pending = new Set();
  const skipped = new Set();
  rows.forEach(r => {
    if(r.status === 'completed' || r.status === 'skipped') cleared.add(r.mission_id);
    if(r.status === 'pending') pending.add(r.mission_id);
    if(r.status === 'skipped') skipped.add(r.mission_id);
  });
  const nextIndex = missions.findIndex(m => !cleared.has(m.id) && !pending.has(m.id));
  const finished = missions.length > 0 && missions.every(m => cleared.has(m.id));
  return {
    rows,
    completedMissionIds: missions.filter(m => cleared.has(m.id)).map(m => m.id),
    pendingMissionIds: missions.filter(m => pending.has(m.id)).map(m => m.id),
    skippedMissionIds: missions.filter(m => skipped.has(m.id)).map(m => m.id),
    nextIndex: nextIndex < 0 ? missions.length : nextIndex,
    nextMission: nextIndex < 0 ? null : missions[nextIndex],
    finished,
    scoreEarned: rows
      .filter(r => r.status === 'completed' || r.status === 'skipped')
      .reduce((sum, r) => sum + (Number(r.score_earned) || 0), 0),
  };
}

function syncCrAggregateProgress(gameId, teamId, missions, state) {
  if(!db.getCrProgress(gameId, teamId) && missions.length > 0) {
    db.initCrProgress(gameId, teamId, state.nextMission ? state.nextMission.id : null);
  }
  const prog = db.getCrProgress(gameId, teamId);
  if(!prog) return null;
  db.updateCrProgress(gameId, teamId, {
    mission_index: state.nextIndex,
    mission_id: state.nextMission ? state.nextMission.id : null,
    status: state.finished ? 'finished' : 'active',
    completed_at: state.finished ? Date.now() : null,
    score_earned: state.scoreEarned,
    media_path: null,
    media_status: 'none',
  });
  return db.getCrProgress(gameId, teamId);
}

// Strip solution secrets before a mission object is sent to players — they can
// read the raw network payload, so the QR/fragment codes must never travel to
// the client. Keeps a fragment COUNT so the player UI can still show "x / N".
// (scan_image / scan_target stay: AR needs the compiled target at runtime, and
// it reveals no answer.) The GM editor uses the authed /api/cr/missions route,
// which is left untouched.
function sanitizeCrMissionForPlayer(m){
  if(!m || typeof m !== 'object') return m;
  const out = {...m};
  let fragCount = 0;
  try { const a = JSON.parse(out.scan_fragments||'[]'); if(Array.isArray(a)) fragCount = a.filter(x=>String(x||'').trim()).length; } catch {}
  out.scan_fragment_count = fragCount;
  delete out.scan_code;
  delete out.scan_fragments;
  // Quiz solutions must never reach the player device — answers are checked
  // server-side (/cr/answer), so the client has no use for them. has_answer
  // stays so the UI still renders the answer input.
  ['answer_de','answer_en','answer_fr','answer_it','answer_es','answer_zh'].forEach(f => delete out[f]);
  return out;
}

function crProgressPayload(gameId, teamId, missions, state) {
  return {
    teamId: Number(teamId),
    missionProgress: state.rows,
    completedMissionIds: state.completedMissionIds,
    pendingMissionIds: state.pendingMissionIds,
    skippedMissionIds: state.skippedMissionIds,
    currentMission: sanitizeCrMissionForPlayer(state.nextMission),
    missionIndex: state.nextIndex,
    totalMissions: missions.length,
    finished: state.finished,
    score_earned: state.scoreEarned,
  };
}

function completeCrTeamMission(gameId, teamId, mission, score, opts={}) {
  const crMode = db.getGameCrMode(gameId);
  const missions = crMode ? db.getLinearCrMissions(crMode.id) : [];
  const existing = db.getCrMissionProgress(gameId, teamId, mission.id);
  if(existing && (existing.status === 'completed' || existing.status === 'skipped')) {
    const state = crMissionState(gameId, teamId, missions);
    syncCrAggregateProgress(gameId, teamId, missions, state);
    return {alreadyCompleted:true, state};
  }
  const status = opts.status || 'completed';
  db.upsertCrMissionProgress(gameId, teamId, mission.id, {
    status,
    completed_at: Date.now(),
    score_earned: score || 0,
    media_path: opts.mediaPath || null,
    media_status: opts.mediaStatus || 'none',
  });
  if(score > 0) db.addTeamScore(teamId, score);
  const state = crMissionState(gameId, teamId, missions);
  syncCrAggregateProgress(gameId, teamId, missions, state);
  const missionIndex = missions.findIndex(m => m.id === mission.id);
  io.to(`gm_${gameId}`).emit('cr_mission_completed', {
    teamId: Number(teamId),
    missionId: mission.id,
    missionIndex,
    score,
    finished: state.finished,
    completedMissionIds: state.completedMissionIds,
    pendingMissionIds: state.pendingMissionIds,
  });
  io.to(`gm_${gameId}`).emit('rankings_update', db.getRankings(gameId));
  io.to(`team_${teamId}`).emit('cr_progress_updated', crProgressPayload(gameId, teamId, missions, state));
  if(state.finished) {
    io.to(`team_${teamId}`).emit('cr_finished', {score_earned: state.scoreEarned});
  }
  return {state};
}

// Accept a CR media submission and award its points. Shared by the GM review
// "accept" action and by Draw missions whose approval is turned off (which
// auto-award on submit). Mirrors the special-vs-linear award split.
function acceptCrSubmissionAndAward(sub, mission) {
  // Idempotent: never award the same submission twice (GM double-click / retry).
  if (sub.status === 'accepted') return { score: 0, alreadyAccepted: true };
  db.acceptCrSubmission(sub.id);
  if (mission.is_special) {
    const prog = db.getCrSpecialProgress(sub.game_id, sub.team_id, mission.id) || {};
    // One-shot specials award only once, even across multiple accepted submissions.
    if (!mission.is_repeatable && (prog.completed_count || 0) > 0) {
      return { score: 0, alreadyCompleted: true };
    }
    const score = mission.points || 0;
    if (score > 0) db.addTeamScore(sub.team_id, score);
    db.upsertCrSpecialProgress(sub.game_id, sub.team_id, mission.id, {
      completed_count: (prog.completed_count || 0) + 1,
    });
    io.to(`gm_${sub.game_id}`).emit('rankings_update', db.getRankings(sub.game_id));
    return { score };
  }
  const prog = db.getCrMissionProgress(sub.game_id, sub.team_id, mission.id)
    || db.getCrProgress(sub.game_id, sub.team_id) || {};
  const score = scoreForCrMission(mission, prog);
  completeCrTeamMission(sub.game_id, sub.team_id, mission, score, {
    status: 'completed', mediaPath: sub.media_path, mediaStatus: 'accepted',
  });
  return { score };
}

// Move a team to the next CR mission after a successful completion. Awards
// points to the team and emits the appropriate sockets to player + GM.
function advanceCrTeam(gameId, teamId, mission, missionIndex, score) {
  const crMode = db.getGameCrMode(gameId);
  // Linear sequence only — special missions live in parallel and don't move
  // the mission_index counter.
  const missions = crMode ? db.getLinearCrMissions(crMode.id) : [];
  const prog = db.getCrProgress(gameId, teamId);
  if(!prog) return null;
  const nextIndex = missionIndex + 1;
  const nextMission = missions[nextIndex] || null;
  db.updateCrProgress(gameId, teamId, {
    mission_index: nextIndex,
    mission_id: nextMission ? nextMission.id : null,
    status: nextMission ? 'active' : 'finished',
    completed_at: Date.now(),
    score_earned: (prog.score_earned||0) + score,
  });
  if(score > 0) db.addTeamScore(teamId, score);
  io.to(`gm_${gameId}`).emit('cr_mission_completed', {teamId, missionIndex, score, nextMission});
  io.to(`gm_${gameId}`).emit('rankings_update', db.getRankings(gameId));
  if(nextMission) {
    io.to(`team_${teamId}`).emit('cr_next_mission', {mission: nextMission, missionIndex: nextIndex});
  } else {
    io.to(`team_${teamId}`).emit('cr_finished', {score_earned: (prog.score_earned||0)+score});
  }
  return {nextMission, nextIndex};
}

app.post('/api/games/:gameId/cr/complete', (req,res) => {
  const {teamId, missionId, mediaPath, playerKey} = req.body;
  const gameId = req.params.gameId;
  const _blk = playBlocked(gameId);
  if(_blk) return res.status(403).json({error:_blk});
  // Frozen teams cannot complete anything until their freeze expires.
  if(db.isTeamFrozen(gameId, Number(teamId))) return res.status(423).json({error:'frozen'});
  const crMode = db.getGameCrMode(gameId);
  if(!crMode) return res.status(400).json({error:'No CityRush mode'});
  // Linear sequence only — special missions are completed via their own route.
  const missions = db.getLinearCrMissions(crMode.id);
  let prog = db.getCrProgress(gameId, teamId);
  if(!prog && missions.length > 0) {
    db.initCrProgress(gameId, teamId, missions[0].id);
    prog = db.getCrProgress(gameId, teamId);
  }
  const requestedMissionId = Number(missionId);
  const missionIndex = missions.findIndex(m => m.id === requestedMissionId);
  const mission = missions[missionIndex];
  if(!mission) return res.status(400).json({error:'Mission is not available in this CityRush game'});
  const existing = db.getCrMissionProgress(gameId, teamId, mission.id);
  if(existing && (existing.status === 'completed' || existing.status === 'skipped')) {
    const state = crMissionState(gameId, teamId, missions);
    return res.json({success:true, alreadyCompleted:true, ...crProgressPayload(gameId, teamId, missions, state)});
  }

  // Branch: media-bearing missions need GM approval. Don't advance yet.
  if(mediaPath) {
    // The path the upload route handed this phone: this game, a stored file.
    if (!isGameMediaPath(gameId, mediaPath) || !fs.existsSync(uploadFile(mediaPath))) {
      return res.status(400).json({error:'bad_media'});
    }
    if (!mission.use_draw && !crMediaMatchesMission(mission, mediaPath)) {
      return res.status(400).json({error:'Media type does not match mission (photo vs video)'});
    }
    const sub = db.createCrSubmission(gameId, teamId, mission.id, mediaPath, playerKey||null);
    if (sub.conflict) {
      return res.status(409).json({error:'Teammate submission pending', code:'submission_conflict'});
    }
    const subId = sub.id;
    // Draw mission with approval off: accept immediately (no GM review) but keep
    // the drawing as an accepted submission so it still lands in the gallery/collage.
    if (mission.use_draw && !mission.draw_needs_approval) {
      const fullSub = db.getCrSubmission(subId);
      const { score } = acceptCrSubmissionAndAward(fullSub, mission);
      const stNow = crMissionState(gameId, teamId, missions);
      return res.json({success:true, autoAwarded:true, score, ...crProgressPayload(gameId, teamId, missions, stNow)});
    }
    db.upsertCrMissionProgress(gameId, teamId, mission.id, {
      status: 'pending',
      media_path: mediaPath,
      media_status: 'pending',
    });
    const state = crMissionState(gameId, teamId, missions);
    syncCrAggregateProgress(gameId, teamId, missions, state);
    io.to(`gm_${gameId}`).emit('cr_submission_new', {
      submissionId: subId, teamId, missionId: mission.id, missionIndex, mediaPath,
    });
    io.to(`team_${teamId}`).emit('cr_progress_updated', crProgressPayload(gameId, teamId, missions, state));
    return res.json({success:true, pending:true, ...crProgressPayload(gameId, teamId, missions, state)});
  }

  // Otherwise (answer or no-media completion): award immediately. Mission
  // order no longer matters; completion is tracked per mission.
  const score = scoreForCrMission(mission, existing || prog || {});
  const result = completeCrTeamMission(gameId, teamId, mission, score, {status:'completed'}) || {};
  res.json({success:true, score, ...crProgressPayload(gameId, teamId, missions, result.state)});
});

// GM review of a CR media submission. accept → award points and advance the
// team; reject → wipe the media and let the player retry the same mission.
app.post('/api/cr/submissions/:id/review', (req,res) => {
  const {action, message, gameId} = req.body;
  const sub = db.getCrSubmission(Number(req.params.id));
  if(!sub) return res.status(404).json({error:'Not found'});
  const crMode = db.getGameCrMode(sub.game_id);
  if(!crMode) return res.status(400).json({error:'No CityRush mode'});
  const missions = db.getCrMissions(crMode.id);
  // Resolve the index of the mission the submission was for so we award the
  // right amount even if the team has somehow already moved on.
  const idx = missions.findIndex(m => m.id === sub.mission_id);
  if(idx < 0) return res.status(400).json({error:'Mission no longer exists'});
  const mission = missions[idx];

  if(action === 'accept') {
    // Already reviewed — don't re-award or re-notify (GM double-click / retry).
    if(sub.status === 'accepted') return res.json({success:true, alreadyAccepted:true});
    acceptCrSubmissionAndAward(sub, mission);
    io.to(`team_${sub.team_id}`).emit('cr_submission_reviewed', {missionId: mission.id, accepted:true});
  } else {
    db.rejectCrSubmission(sub.id, message);
    const fp = uploadFile(sub.media_path);
    if(fp && fs.existsSync(fp)) { try { fs.unlinkSync(fp); } catch(e){} }
    if(mission.is_special){
      // Per spec: rejected special-mission media skips the cooldown so the
      // player can retake immediately.
      db.clearCrSpecialCooldown(sub.game_id, sub.team_id, mission.id);
    } else {
      db.upsertCrMissionProgress(sub.game_id, sub.team_id, mission.id, {
        status: 'open',
        media_path: null,
        media_status: 'rejected',
      });
      const linear = db.getLinearCrMissions(crMode.id);
      const state = crMissionState(sub.game_id, sub.team_id, linear);
      syncCrAggregateProgress(sub.game_id, sub.team_id, linear, state);
      io.to(`team_${sub.team_id}`).emit('cr_progress_updated', crProgressPayload(sub.game_id, sub.team_id, linear, state));
    }
    io.to(`team_${sub.team_id}`).emit('cr_submission_reviewed', {missionId: mission.id, accepted:false, message});
    postRejectionToChat(sub.game_id, sub.team_id, mission, message);
  }
  io.to(`gm_${sub.game_id}`).emit('cr_submission_reviewed', {submissionId: sub.id, teamId: sub.team_id, action});
  res.json({success:true});
});

// ── CR GPS arrival check ──────────────────────────────────────────────────────
// Once any team member triggers arrival, it sticks for the whole team
// (recorded in cr_arrivals). Later GPS pings from any team member
// short-circuit immediately and re-emit the cr_arrived event so the action UI
// unlocks across every device.
app.post('/api/games/:gameId/cr/arrival', (req,res) => {
  const {teamId, missionId, lat, lng, accuracy} = req.body;
  const latN = Number(lat);
  const lngN = Number(lng);
  if(!Number.isFinite(latN) || !Number.isFinite(lngN)) return res.json({arrived:false});
  let prog = db.getCrProgress(req.params.gameId, teamId);
  const crMode = db.getGameCrMode(req.params.gameId);
  if(!crMode) return res.json({arrived:false});
  const linear = db.getLinearCrMissions(crMode.id);
  if(!prog && linear.length > 0) {
    db.initCrProgress(req.params.gameId, teamId, linear[0].id);
    prog = db.getCrProgress(req.params.gameId, teamId);
  }
  const requestedMissionId = Number(missionId);
  const mission = Number.isFinite(requestedMissionId) && requestedMissionId > 0
    ? linear.find(m => m.id === requestedMissionId)
    : linear[prog?.mission_index || 0];
  const missionLat = Number(mission?.lat);
  const missionLng = Number(mission?.lng);
  if(!mission || !mission.use_gps || !Number.isFinite(missionLat) || !Number.isFinite(missionLng)) return res.json({arrived:false});

  // Sticky: if any team member already arrived, report arrived without
  // re-running the geofence.
  if(db.hasCrArrival(req.params.gameId, teamId, mission.id)){
    io.to(`team_${teamId}`).emit('cr_arrived', {missionId: mission.id, distance: 0, sticky:true});
    return res.json({arrived:true, distance:0, sticky:true});
  }

  // Haversine distance, with a GPS-accuracy slack (15-30m phone error is
  // typical and would otherwise reject a player visibly on the target).
  const R = 6371000;
  const dLat = (missionLat - latN) * Math.PI / 180;
  const dLng = (missionLng - lngN) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 + Math.cos(latN*Math.PI/180)*Math.cos(missionLat*Math.PI/180)*Math.sin(dLng/2)**2;
  const dist = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  const slack  = Math.min(Math.max(Number(accuracy)||10, 10), 75) + 5;
  const configuredRadius = Number(mission.radius_meters);
  const radius = Number.isFinite(configuredRadius) && configuredRadius > 0 ? configuredRadius : 30;
  const arrived = dist <= radius + slack;
  if(arrived) {
    db.recordCrArrival(req.params.gameId, teamId, mission.id);
    io.to(`team_${teamId}`).emit('cr_arrived', {missionId: mission.id, distance: Math.round(dist)});
  }
  res.json({arrived, distance: Math.round(dist)});
});

// Skip current CR mission — forfeits its points, advances the team.
app.post('/api/games/:gameId/cr/skip', (req,res) => {
  const {teamId, missionId} = req.body;
  if(db.isTeamFrozen(req.params.gameId, Number(teamId))) return res.status(423).json({error:'frozen'});
  const crMode = db.getGameCrMode(req.params.gameId);
  if(!crMode) return res.status(400).json({error:'No CityRush mode'});
  const linear = db.getLinearCrMissions(crMode.id);
  let prog = db.getCrProgress(req.params.gameId, teamId);
  if(!prog && linear.length > 0) {
    db.initCrProgress(req.params.gameId, teamId, linear[0].id);
    prog = db.getCrProgress(req.params.gameId, teamId);
  }
  const requestedMissionId = Number(missionId);
  const mission = Number.isFinite(requestedMissionId) && requestedMissionId > 0
    ? linear.find(m => m.id === requestedMissionId)
    : linear[prog?.mission_index || 0];
  if(!mission) return res.status(400).json({error:'Mission is not available in this CityRush game'});
  const result = completeCrTeamMission(req.params.gameId, teamId, mission, 0, {status:'skipped'}) || {};
  res.json({success:true, score:0, ...crProgressPayload(req.params.gameId, teamId, linear, result.state)});
});

// Special-mission completion. Independent of the linear progress; obeys its
// own cooldown. Photo/video specials still go through GM review.
app.post('/api/games/:gameId/cr/special/complete', (req,res) => {
  const {teamId, missionId, mediaPath, playerKey} = req.body;
  const gameId = req.params.gameId;
  const _blk = playBlocked(gameId);
  if(_blk) return res.status(403).json({error:_blk});
  if(db.isTeamFrozen(gameId, Number(teamId))) return res.status(423).json({error:'frozen'});
  const mission = db.getCrMission(missionId);
  if(!mission || !mission.is_special) return res.status(400).json({error:'Not a special mission'});
  const prog = db.getCrSpecialProgress(gameId, teamId, missionId);
  const now = Date.now();
  // One-shot enforcement: a non-repeatable special can be completed once.
  if(!mission.is_repeatable && (prog?.completed_count||0) > 0){
    return res.status(409).json({error:'Already completed', code:'already_completed'});
  }
  // Repeatable specials may still be throttled by a per-attempt cooldown.
  if(mission.is_repeatable && prog && prog.last_attempt && mission.repeat_minutes > 0){
    const elapsedMs = now - prog.last_attempt;
    const cooldownMs = mission.repeat_minutes * 60 * 1000;
    if(elapsedMs < cooldownMs){
      const wait = Math.ceil((cooldownMs - elapsedMs)/1000);
      return res.status(429).json({error:'Cooldown', waitSeconds: wait});
    }
  }
  // Media branch → pending GM review (no instant award).
  if(mediaPath){
    // The path the upload route handed this phone: this game, a stored file.
    if (!isGameMediaPath(gameId, mediaPath) || !fs.existsSync(uploadFile(mediaPath))) {
      return res.status(400).json({error:'bad_media'});
    }
    if (!crMediaMatchesMission(mission, mediaPath)) {
      return res.status(400).json({error:'Media type does not match mission (photo vs video)'});
    }
    const sub = db.createCrSubmission(gameId, teamId, mission.id, mediaPath, playerKey||null);
    if (sub.conflict) {
      return res.status(409).json({error:'Teammate submission pending', code:'submission_conflict'});
    }
    const subId = sub.id;
    db.upsertCrSpecialProgress(gameId, teamId, mission.id, {last_attempt: now});
    io.to(`gm_${gameId}`).emit('cr_submission_new', {
      submissionId: subId, teamId, missionId: mission.id, missionIndex: -1, mediaPath, isSpecial: true,
    });
    return res.json({success:true, pending:true});
  }
  // No-media special (answer or plain complete) — instant award.
  const score = mission.points || 0;
  db.addTeamScore(teamId, score);
  db.upsertCrSpecialProgress(gameId, teamId, mission.id, {last_attempt: now, completed_count: (prog?.completed_count||0)+1});
  io.to(`gm_${gameId}`).emit('rankings_update', db.getRankings(gameId));
  io.to(`gm_${gameId}`).emit('cr_special_completed', {teamId, missionId: mission.id, score});
  res.json({success:true, score});
});

// ── CR Team capture (photo of another team) ───────────────────────────────────
app.post('/api/games/:gameId/cr/capture',
  upload.single('media'), fixRecordedVideo, (req,res) => {
    const _blk = playBlocked(req.params.gameId);
    if(_blk){ if(req.file){ try{ fs.unlinkSync(req.file.path); }catch(e){} } return res.status(403).json({error:_blk}); }
    const {teamId, targetTeamId} = req.body;
    // Multipart, so the shared team check ran before this form was read. Both
    // the capturing team and the captured one must be in this game.
    if(!teamId || !teamInGame(req.params.gameId, teamId) || !teamInGame(req.params.gameId, targetTeamId)){
      if(req.file){ try{ fs.unlinkSync(req.file.path); }catch(e){} }
      return res.status(404).json({error:'Not found'});
    }
    const mediaPath = req.file ? `${req.params.gameId}/${req.file.filename}` : null;
    if(!mediaPath) return res.status(400).json({error:'No media'});
    const id = db.createCrCapture(req.params.gameId, teamId, targetTeamId, mediaPath);
    io.to(`gm_${req.params.gameId}`).emit('cr_capture_new', {id, teamId, targetTeamId, mediaPath});
    res.json({success:true, id});
  }
);
app.post('/api/cr/captures/:id/review', (req,res) => {
  const {accept, bonusPoints, gameId} = req.body;
  db.reviewCrCapture(req.params.id, accept, bonusPoints||5);
  if(gameId) io.to(`gm_${gameId}`).emit('cr_capture_reviewed', {id:Number(req.params.id), accept});
  res.json({success:true});
});


// ── Bug reports ─────────────────────────────────────────────────────────────
// A GM reports a fault from the dashboard: from the top bar, or from the
// lightbox with a photo or video in view. A report keeps what the GM wrote, what
// their browser says about itself (bugDiagnostics in gm.html) and where it
// happened, by name. With a photo or video it also keeps a copy as evidence,
// outside the game's folder, so it is still there when a manager deletes the
// game early. The copy and the team's name go with the report, or at the time
// the game itself goes (GAME_KEEP_HOURS); the text stays until a manager
// deletes the report. Managers read the reports in Settings, under Updates.
// Sending needs no login, like all GM work. So reports are limited per address
// and overall, only a game's own team media can be copied, and the copies have
// a size cap and leave free disk space alone.
const BUG_DIR = process.env.BUG_DIR || path.join(path.dirname(db.DB_PATH), 'bug-reports');
fs.mkdirSync(BUG_DIR, { recursive: true });
const BUG_EVIDENCE_MAX_BYTES = 3 * 1024 ** 3;   // all copies together
const BUG_MIN_FREE_BYTES = 5 * 1024 ** 3;       // what the copies must leave free on the disk
const BUG_MESSAGE_MAX = 2000;
const BUG_INFO_MAX = 48 * 1024;                 // what the browser reports, as JSON
const BUG_PER_ADDRESS = 10;                     // reports from one address in 10 minutes
const BUG_PER_HOUR = 60;                        // reports from everyone in an hour
const BUG_FILE_NAME = /^[A-Za-z0-9_-]+-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{1,8}$/;
// Only photos and videos are kept, and served back as what they are. A .mov is
// an MP4 to a browser (see the /uploads headers).
const BUG_MEDIA_TYPES = {
  '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.png':'image/png', '.gif':'image/gif', '.webp':'image/webp',
  '.heic':'image/heic', '.heif':'image/heif', '.avif':'image/avif',
  '.mp4':'video/mp4', '.m4v':'video/mp4', '.mov':'video/mp4', '.qt':'video/mp4', '.webm':'video/webm',
  '.mkv':'video/x-matroska', '.3gp':'video/3gpp', '.3g2':'video/3gpp2',
};
const bugMediaType = file => BUG_MEDIA_TYPES[path.extname(String(file)).toLowerCase()] || null;
const bugMediaKind = file => { const t = bugMediaType(file); return !t ? null : t.startsWith('video/') ? 'video' : 'photo'; };

// The address a request came from. Behind the Cloudflare tunnel every request
// arrives from this machine and Cloudflare names the real address in a header;
// a request from anywhere else can't be trusted to say who sent it.
function clientAddress(req){
  const peer = String(req.socket.remoteAddress || '');
  const viaTunnel = peer === '127.0.0.1' || peer === '::1' || peer === '::ffff:127.0.0.1';
  const cf = req.headers['cf-connecting-ip'];
  return viaTunnel && typeof cf === 'string' && cf && cf.length <= 64 ? cf : peer;
}
const bugSent = new Map();   // address -> times of its reports in the last 10 minutes
let bugSentAll = [];         // times of every report in the last hour
function bugReportAllowed(addr){
  const now = Date.now();
  bugSentAll = bugSentAll.filter(t => t > now - 60 * 60 * 1000);
  const mine = (bugSent.get(addr) || []).filter(t => t > now - 10 * 60 * 1000);
  if(mine.length >= BUG_PER_ADDRESS || bugSentAll.length >= BUG_PER_HOUR){ bugSent.set(addr, mine); return false; }
  mine.push(now); bugSent.set(addr, mine); bugSentAll.push(now);
  if(bugSent.size > 1000) for(const [a, ts] of bugSent) if(!ts.some(t => t > now - 10 * 60 * 1000)) bugSent.delete(a);
  return true;
}
// The version that was running, as the Updates page names it.
let _bugAppVersion = null;
function bugAppVersion(){
  if(_bugAppVersion !== null) return _bugAppVersion;
  let v = '';
  try { v = 'v' + require('./package.json').version; } catch(e) {}
  try { v += ' (' + require('child_process').execSync('git rev-parse --short HEAD', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() + ')'; } catch(e) {}
  return (_bugAppVersion = v);
}
// "/uploads/<game>/<file>?t=…" as the page has it, down to "<game>/<file>":
// a game's own team media and nothing else.
function bugMediaRel(v){
  if(typeof v !== 'string' || v.length > 300) return null;
  let rel = v.trim().replace(/^https?:\/\/[^/]+/i, '').replace(/[?#].*$/, '').replace(/^\/?uploads\//, '');
  try { rel = decodeURIComponent(rel); } catch(e) { return null; }
  return isGameMediaPath(rel.split('/')[0], rel) ? rel : null;
}
// Copies the file into BUG_DIR: {file, size}, or {note} saying why not.
async function keepBugEvidence(rel){
  const abs = uploadFile(rel);
  let st = null;
  try { st = abs && fs.statSync(abs); } catch(e) {}
  if(!st || !st.isFile()) return { note: 'missing' };
  if(!bugMediaKind(rel)) return { note: 'not_media' };
  const name = rel.replace('/', '-');
  const dest = path.join(BUG_DIR, name);
  if(fs.existsSync(dest)) return { file: name, size: st.size };   // reported before: one copy serves both
  let free = Infinity;
  try { const d = fs.statfsSync(BUG_DIR); free = Number(d.bavail) * Number(d.bsize); } catch(e) {}
  if(db.bugEvidenceBytes() + st.size > BUG_EVIDENCE_MAX_BYTES || free - st.size < BUG_MIN_FREE_BYTES) return { note: 'storage_full' };
  const part = `${dest}.${crypto.randomBytes(4).toString('hex')}.part`;
  try {
    await fs.promises.copyFile(abs, part);
    await fs.promises.rename(part, dest);
    return { file: name, size: st.size };
  } catch(e) {
    fs.unlink(part, () => {});
    console.warn(`[bug report] could not keep ${rel}: ${e.message}`);
    return { note: 'copy_failed' };
  }
}
// A copy goes once no report names it any more.
function dropBugFile(file){
  if(!file || !BUG_FILE_NAME.test(file) || db.bugEvidenceInUse(file)) return;
  fs.unlink(path.join(BUG_DIR, file), () => {});
}
function expireBugEvidence(){
  for(const f of db.expireBugEvidence(Date.now() - GAME_KEEP_HOURS * 60 * 60 * 1000)) dropBugFile(f);
}
// Leftovers from before a restart: a copy that was cut off, or a copy no report
// names. Only files named like copies: whatever else is in the folder stays.
const BUG_PART_NAME = /^(.+)\.[0-9a-f]{8}\.part$/;
try {
  const named = new Set(db.bugEvidenceFiles());
  for(const f of fs.readdirSync(BUG_DIR)){
    const part = f.match(BUG_PART_NAME);
    if(BUG_FILE_NAME.test(part ? part[1] : f) && (part || !named.has(f))) fs.unlink(path.join(BUG_DIR, f), () => {});
  }
} catch(e) { console.warn('[bug report] could not tidy the folder:', e.message); }

app.post('/api/bug-reports', async (req,res) => {
  const b = req.body || {};
  const message = typeof b.message === 'string' ? b.message.trim().slice(0, BUG_MESSAGE_MAX) : '';
  if(!message) return res.status(400).json({error:'message'});
  let info = null;
  if(b.info && typeof b.info === 'object' && !Array.isArray(b.info)){
    info = JSON.stringify(b.info);
    if(info.length > BUG_INFO_MAX) return res.status(413).json({error:'too_large'});
  }
  if(!bugReportAllowed(clientAddress(req))) return res.status(429).json({error:'too_many'});
  let gameId = typeof b.game_id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(b.game_id) ? b.game_id : null;
  // The photo or video in view: only from the game the report is about.
  let media = bugMediaRel(b.media), evidence = {};
  if(media){
    const folder = media.split('/')[0];
    if((gameId && gameId !== folder) || !db.getGame(folder)) media = null;
    else { gameId = folder; evidence = await keepBugEvidence(media); }
  }
  const ctx = gameId ? db.bugReportContext(gameId, media) : {};
  const id = db.createBugReport({
    created_at: Date.now(),
    source: ['lightbox', 'topbar'].includes(b.source) ? b.source : null,
    message, game_id: gameId, game_created_at: ctx.game_created_at,
    location_name: ctx.location_name, mode_name: ctx.mode_name,
    team_name: ctx.team_name, mission_title: ctx.mission_title, media_of: ctx.media_of,
    media_path: media, media_kind: media ? bugMediaKind(media) : null,
    evidence_file: evidence.file || null, evidence_size: evidence.file ? evidence.size : null,
    evidence_note: media && !evidence.file ? (evidence.note || null) : null,
    info, app_version: bugAppVersion(),
  });
  console.log(`[bug report] #${id}${gameId ? ' in game ' + gameId : ''}${evidence.file ? ', with ' + evidence.file : ''}${evidence.note ? ', no copy (' + evidence.note + ')' : ''}`);
  res.json({success:true, id});
});

// Settings, with the manager login.
app.get('/api/bug-reports', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  res.json({
    evidence_hours: GAME_KEEP_HOURS,
    reports: db.listBugReports().map(r => {
      let info = null;
      try { info = r.info ? JSON.parse(r.info) : null; } catch(e) {}
      return {
        id: r.id, created_at: r.created_at, source: r.source, message: r.message,
        game_id: r.game_id, location_name: r.location_name, mode_name: r.mode_name,
        team_name: r.team_name, mission_title: r.mission_title, media_of: r.media_of,
        media_kind: r.media_kind, evidence: !!r.evidence_file, evidence_size: r.evidence_size,
        evidence_until: r.evidence_file ? (r.game_created_at || r.created_at) + GAME_KEEP_HOURS * 60 * 60 * 1000 : null,
        evidence_note: r.evidence_note, info, app_version: r.app_version, seen: !!r.seen_at,
      };
    }),
  });
});
app.get('/api/bug-reports/unseen', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  res.json({count: db.countUnseenBugReports()});
});
app.post('/api/bug-reports/seen', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  db.markBugReportsSeen();
  res.json({success:true});
});
app.get('/api/bug-reports/:id/evidence', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  const r = db.getBugReport(Number(req.params.id));
  const type = r && r.evidence_file && BUG_FILE_NAME.test(r.evidence_file) ? bugMediaType(r.evidence_file) : null;
  if(!type) return res.status(404).json({error:'not_found'});
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Disposition', `inline; filename="bug-report-${r.id}${path.extname(r.evidence_file).toLowerCase()}"`);
  res.sendFile(path.join(BUG_DIR, r.evidence_file), err => {
    if(err && !res.headersSent) res.status(404).json({error:'not_found'});
  });
});
app.delete('/api/bug-reports/:id', (req,res) => {
  if(!isGmAuthed(req)) return res.status(401).json({error:'Unauthorized'});
  const r = db.deleteBugReport(Number(req.params.id));
  if(!r) return res.status(404).json({error:'not_found'});
  dropBugFile(r.evidence_file);
  res.json({success:true});
});

// ── Socket ────────────────────────────────────────────────────────────────────
io.on('connection', socket => {
  // Every event below takes one object. Sent nothing, null or a bare value,
  // the handlers' destructuring threw, and an exception in a socket handler
  // takes the whole server down, every live game with it. Such packets are
  // dropped. gameId is made a string before it reaches the database, since
  // SQLite refuses to bind an object or a boolean and would throw the same way.
  socket.use(([event, payload], next) => {
    if(payload !== null && typeof payload === 'object') next();
  });
  socket.on('join_game', ({gameId,teamId}) => {
    gameId = String(gameId);
    socket.join(`game_${gameId}`);
    // The team room carries that team's chat and verdicts, so only a team of
    // this game gets in (see teamInGame).
    if(teamId && teamInGame(gameId, teamId)) socket.join(`team_${teamId}`);
    const game=db.getGame(gameId);
    if(game) socket.emit('timer_state',getTimerState(game));
  });
  socket.on('join_gm', ({gameId}) => {
    gameId = String(gameId);
    socket.join(`gm_${gameId}`);
    socket.join(`game_${gameId}`);
    const game=db.getGame(gameId);
    if(game) socket.emit('timer_state',getTimerState(game));
  });

  // ── Collaborative Draw relay ──
  socket.on('draw_join', ({token, role}) => {
    const s = drawSessions.get(token);
    if(!s){ socket.emit('draw_closed', {reason:'gone'}); return; }
    socket.join(`draw_${token}`);
    socket.data.drawToken = token;
    if(role === 'master' || role === 'solo'){ s.masterId = socket.id; s.masterGone = null; }
    socket.emit('draw_init', { strokes: s.strokes });
    socket.to(`draw_${token}`).emit('draw_peer', { count: io.sockets.adapter.rooms.get(`draw_${token}`)?.size || 1 });
  });
  socket.on('draw_stroke', ({token, stroke}) => {
    const s = drawSessions.get(token); if(!s || !stroke || typeof stroke !== 'object') return;
    let n; try { n = JSON.stringify(stroke).length; } catch(e) { return; }
    // Kept for teammates who join later, within the budget of this drawing and
    // of all drawings together; past it the stroke is still passed on live.
    if(s.strokes.length < 5000 && (s.bytes||0) + n <= DRAW_SESSION_BYTES && drawBytes + n <= DRAW_TOTAL_BYTES){
      s.strokes.push(stroke); strokeBytes.set(stroke, n);
      s.bytes = (s.bytes||0) + n; drawBytes += n;
    }
    socket.to(`draw_${token}`).emit('draw_stroke', { stroke });
  });
  socket.on('draw_live', ({token, seg}) => {
    if(!drawSessions.has(token)) return;
    socket.to(`draw_${token}`).emit('draw_live', { seg });
  });
  socket.on('draw_remove', ({token, id}) => {
    const s = drawSessions.get(token); if(!s) return;
    s.strokes = s.strokes.filter(st => {
      if(st.id !== id) return true;
      const n = strokeBytes.get(st) || 0;
      s.bytes = Math.max(0, (s.bytes||0) - n); drawBytes = Math.max(0, drawBytes - n);
      return false;
    });
    socket.to(`draw_${token}`).emit('draw_remove', { id });
  });
  socket.on('draw_clear', ({token}) => {
    const s = drawSessions.get(token); if(!s) return;
    drawBytes = Math.max(0, drawBytes - (s.bytes||0)); s.bytes = 0;
    s.strokes = [];
    io.to(`draw_${token}`).emit('draw_clear', {});
  });
  socket.on('draw_close', ({token, reason}) => {
    if(!drawSessions.has(token)) return;
    io.to(`draw_${token}`).emit('draw_closed', { reason: reason||'closed' });
    forgetDrawSession(token);
  });
  socket.on('disconnect', () => {
    const token = socket.data && socket.data.drawToken;
    if(!token) return;
    const s = drawSessions.get(token);
    if(s && s.masterId === socket.id){
      // Grace period: a mobile master often reconnects within seconds (transport
      // hiccup, screen lock). Only end the session if they don't come back.
      s.masterGone = Date.now();
      setTimeout(() => {
        const cur = drawSessions.get(token);
        if(cur && cur.masterId === socket.id && cur.masterGone){
          io.to(`draw_${token}`).emit('draw_closed', {reason:'master_left'});
          forgetDrawSession(token);
        }
      }, 25000);
    }
  });
});

// Automated (scheduled) broadcasts. Fired from the per-second timer loop when a
// game's remaining time first reaches a rule's trigger. _autoSent guards against
// re-sending every tick (per game+rule); cleared when the game ends.
const _autoSent = {};
const _AM_LANGS = ['de','en','fr','it','es','zh'];
// Build the {de,en,fr,it,es} map for an automated-message rule. Each language
// the GM left blank falls back to the base text (German, else the first
// non-empty language) so a player never gets an empty bubble.
function _amLangMap(m){
  const base = _AM_LANGS.map(l => String(m['message_'+l]||'').trim()).find(Boolean)
            || String(m.message||'').trim();
  const out = {};
  for(const l of _AM_LANGS){
    const v = String(m['message_'+l]||'').trim();
    // Chinese falls back to English first: more visitors from China read it than German.
    out[l] = v || (l === 'zh' && String(m.message_en||'').trim()) || base;
  }
  return out;
}
function _sendAutoBroadcast(gameId, langMsgs){
  try{
    const base = langMsgs.de || _AM_LANGS.map(l=>langMsgs[l]).find(Boolean) || '';
    // Persist the base text for the GM dashboard + the per-language map so a
    // player reloading mid-game still sees the broadcast in its own language.
    const msgId = db.saveMessage({gameId, teamId:null, content:base, fromGm:1, contentLangs:langMsgs});
    // Mirror a GM broadcast: a no-team chat_message to game_<id> reaches every
    // player and the GM dashboard (the GM also joins game_<id>). `messages`
    // carries all five languages; each player renders the one its app is set to.
    io.to(`game_${gameId}`).emit('chat_message', {id:msgId, content:base, messages:langMsgs, fromGm:1, teamId:null, gameId, timestamp:Date.now(), auto:true});
  }catch(e){ console.warn('auto-broadcast failed', e); }
}
// The rules that apply to this game, with their text per language.
function _amRulesFor(game, rules){
  // RA games are identified by a cr_game_links row (there is no is_cityrush column).
  const kind = db.isCrGame(game.id) ? 'cityrush' : 'missions';
  const out = [];
  let modeId;   // looked up only when a rule names a mode
  for(const m of rules){
    const langMsgs = _amLangMap(m);
    if(!_AM_LANGS.some(l => langMsgs[l])) continue;   // skip blank (unfinished) rows
    if(m.game_kind !== kind) continue;
    // A rule names its locations and modes as JSON id lists; no list = all.
    const idsOf = s => { if(!s) return []; try { const a = JSON.parse(s); return Array.isArray(a) ? a.map(Number) : []; } catch(e) { return []; } };
    const locs = idsOf(m.location_ids);
    if(kind==='missions' && locs.length && !locs.includes(Number(game.location_id))) continue;
    const ids = idsOf(m.mode_ids);
    if(ids.length){
      if(modeId===undefined) modeId = kind==='cityrush' ? ((db.getGameCrMode(game.id)||{}).id ?? null) : game.mode_id;
      if(!ids.includes(Number(modeId))) continue;
    }
    out.push({rule:m, langMsgs});
  }
  return out;
}
function _fireAutoMessages(game, remaining, autoMsgs){
  let sent = _autoSent[game.id]; if(!sent){ sent = _autoSent[game.id] = new Set(); }
  for(const {rule, langMsgs} of _amRulesFor(game, autoMsgs.filter(m => !sent.has(m.id)))){
    if(remaining <= rule.trigger_seconds){ sent.add(rule.id); _sendAutoBroadcast(game.id, langMsgs); }
  }
}
// Restzeit 0 means "when the time runs out".
const _amEndRules = rules => rules.filter(m => m.enabled && !m.trigger_seconds);
// The timeout message can be turned off in Settings. The game still ends, but
// the player page brings up no end screen for it ("silent").
const _timeoutMsgOff = () => db.getSetting('timeout_enabled') === '0';

// Timer broadcast
setInterval(() => {
  const autoMsgs = db.getAutoMessages().filter(m=>m.enabled);
  db.getRunningGames().forEach(game => {
    const state=getTimerState(game);
    io.to(`game_${game.id}`).emit('timer_update',state);
    io.to(`gm_${game.id}`).emit('timer_update',state);
    if(autoMsgs.length && state.running && state.remaining>0) _fireAutoMessages(game, state.remaining, autoMsgs);
    if(state.remaining<=0) {
      db.updateGame(game.id,{timer_running:0,status:'ended'});
      try { db.markGameStatEnded(game.id); } catch(e){}
      // Pick timeout message for the game's language (fallback chain)
      const lang_key = 'timeout_text'; // base key
      const msg = db.getSetting('timeout_text_de') || db.getSetting('timeout_text') || 'Die Zeit ist abgelaufen!';
      // Per-language broadcast so each player sees the message in their selected UI language.
      // Falls back to the German text (or the hardcoded default) when an es/fr/it/en
      // setting was never customised by the GM.
      const langMsgs = {
        de: db.getSetting('timeout_text_de')||db.getSetting('timeout_text')||'Die Zeit ist abgelaufen!',
        en: db.getSetting('timeout_text_en')||'Time is up!',
        fr: db.getSetting('timeout_text_fr')||'Temps écoulé!',
        it: db.getSetting('timeout_text_it')||'Il tempo è scaduto!',
        es: db.getSetting('timeout_text_es')||'¡Se acabó el tiempo!',
        zh: db.getSetting('timeout_text_zh')||db.getSetting('timeout_text_en')||'时间到！'
      };
      io.to(`game_${game.id}`).emit('game_ended', _timeoutMsgOff() ? {silent:true} : {messages:langMsgs, message:msg});
      io.to(`gm_${game.id}`).emit('game_ended',{});
      // After game_ended on purpose: with the end screen already up, the player
      // page shows these on it, because a popup would open behind it.
      _fireAutoMessages(game, 0, _amEndRules(autoMsgs));
      delete _autoSent[game.id];
    }
  });
},1000);

// ── Clean-up ────────────────────────────────────────────────────────────────
// Everything the teams of a game left, as files and as rows. A game that cannot
// be removed is tried again next time and does not hold up the others.
function removeGame(id){
  try {
    fs.rmSync(path.join(UPLOAD_DIR,id),{recursive:true,force:true});
    db.deleteGame(id);
  } catch(e) { console.warn('[clean-up] could not delete game', id + ':', e.message); }
}
// Games past GAME_KEEP_HOURS, and what bug reports hold of them.
function sweepOldGames(){
  db.getOldGames(Date.now() - GAME_KEEP_HOURS*60*60*1000).forEach(game => removeGame(game.id));
  try { expireBugEvidence(); } catch(e) { console.warn('[bug report] expiry failed:', e.message); }
}
// What is still there of games that are gone: rows, and folders named like a
// game that nothing was saved to for as long as a game is kept.
function sweepLeftovers(){
  const cutoff = Date.now() - GAME_KEEP_HOURS*60*60*1000;
  try {
    const rows = db.deleteLeftoverRows();
    if(rows) console.log('[clean-up] rows of deleted games removed:', rows);
  } catch(e) { console.warn('[clean-up] leftover rows:', e.message); }
  for(const name of fs.readdirSync(UPLOAD_DIR)){
    if(!/^[0-9A-F]{8}$/.test(name) || db.getGame(name)) continue;
    try {
      const dir = path.join(UPLOAD_DIR, name), st = fs.statSync(dir);
      if(!st.isDirectory() || st.mtimeMs >= cutoff) continue;
      fs.rmSync(dir,{recursive:true,force:true});
      console.log('[clean-up] folder of a deleted game removed:', name);
    } catch(e) { console.warn('[clean-up] could not remove folder', name + ':', e.message); }
  }
}
// Also run once at start, for whatever came due while the server was off.
sweepOldGames();
sweepLeftovers();

// A paused game can never end by itself: the timer loop only walks games with
// timer_running=1, so pausing takes a game out of it permanently. Games paused
// and then abandoned used to sit unfinished forever. Finish them after
// IDLE_PAUSE_HOURS so they close cleanly and count as ended.
cron.schedule('*/5 * * * *', () => {
  const cutoff = Date.now() - IDLE_PAUSE_HOURS*60*60*1000;
  db.getStalePausedGames(cutoff).forEach(game => {
    db.updateGame(game.id, { timer_running:0, status:'ended' });
    try { db.markGameStatEnded(game.id); } catch(e){}
    io.to(`game_${game.id}`).emit('game_ended', _timeoutMsgOff() ? {silent:true} : {});
    io.to(`gm_${game.id}`).emit('game_ended', {});
  });
  sweepOldGames();
});

cron.schedule('0 * * * *', () => {
  // Games opened but never started, after 5 h. GMs create these and walk away;
  // they pile up in the game list and used to be counted as played. The stats
  // row is dropped too — unlike sweepOldGames above, which keeps stats
  // because those games really were played.
  const staleCutoff = Date.now() - STALE_WAITING_HOURS*60*60*1000;
  db.getNeverStartedGames(staleCutoff).forEach(game => {
    try { db.dropGameStat(game.id); } catch(e){}
    removeGame(game.id);
  });
  sweepLeftovers();
  // Sweep abandoned draw sessions (master never closed) older than 6h.
  const drawCutoff = Date.now()-6*60*60*1000;
  for(const [token,s] of drawSessions){ if(s.createdAt < drawCutoff) forgetDrawSession(token); }
  sweepMiscUploads();
});
// Files multer left in misc/ by a request that never finished. Routes move the
// files they keep, so anything there for an hour is a leftover. Also run once
// at start, for leftovers from before.
function sweepMiscUploads(){
  const dir = path.join(UPLOAD_DIR, 'misc');
  let names = [];
  try { names = fs.readdirSync(dir); } catch(e) { return; }
  const cutoff = Date.now() - 60*60*1000;
  for(const n of names){
    const f = path.join(dir, n);
    try { const st = fs.statSync(f); if(st.isFile() && st.mtimeMs < cutoff) fs.unlinkSync(f); } catch(e) {}
  }
}
sweepMiscUploads();

// The bare address answered 404. People land there when they type only the
// domain, and player pages before 2.6.9 sent a player who had lost their
// session there too. Send them to the join page, which asks for a game ID when
// none is given; the query rides along, so /?game=ID still opens that game.
app.get('/', (req,res) => {
  const q = req.originalUrl.indexOf('?');
  res.redirect(302, '/join.html' + (q === -1 ? '' : req.originalUrl.slice(q)));
});
app.get('/gm*',        (req,res)=>sendPage(res,'gm.html'));
app.get('/join*',      (req,res)=>sendPage(res,'join.html'));
app.get('/play*',      (req,res)=>sendPage(res,'play.html'));
app.get('/cityrush*',  (req,res)=>sendPage(res,'cityrush.html'));
app.get('/draw*',      (req,res)=>sendPage(res,'draw.html'));

// Turn Multer's file-size limit (200 MB, see `upload` above) into a clean 413
// the player app can explain ("video too large"), instead of a generic 500 that
// surfaces as an unhelpful "upload failed". A 45s 4K clip commonly exceeds it.
const MAX_UPLOAD_MB = 200;
// How long a game may sit on "waiting" (clock never started) before the hourly
// sweep removes it. Deliberately far shorter than GAME_KEEP_HOURS for played
// games: nothing of value is lost, since the game was never run.
const STALE_WAITING_HOURS = 5;
// How long a game may stay paused before it is finished automatically.
const IDLE_PAUSE_HOURS = 2;
// ── AdventureTrail ───────────────────────────────────────────────────────────
// Experimental self-guided trail module. Entirely contained in at/ plus two
// pages in public/. Delete this block and the at/ folder to remove it; see
// at/README.md. Wrapped so a broken or half-deleted module cannot stop the
// rest of the app from booting.
if (process.env.AT_ENABLED !== '0') {
  try { app.use(require('./at/routes.js')({ upload, UPLOAD_DIR, isGmAuthed })); }
  catch (e) { console.error('AdventureTrail disabled:', e.message); }
}

app.use((err, req, res, next) => {
  if(err && err.code === 'LIMIT_FILE_SIZE'){
    return res.status(413).json({ error:'File too large', code:'file_too_large', maxMb: MAX_UPLOAD_MB });
  }
  if(err && err.name === 'MulterError'){
    return res.status(400).json({ error: err.message, code:'upload_error' });
  }
  if(err){ console.error('Unhandled error:', err); return res.status(500).json({ error:'Server error' }); }
  next();
});

server.listen(PORT,'0.0.0.0',()=>{
  console.log(`\n🎮  MiSSiONS running on port ${PORT}`);
  console.log(`🖥️   Gamemaster: http://localhost:${PORT}/gm.html\n`);
});

// The game editor at its own address: a separate small server that listens on
// this machine only and serves no app data (lib/editor-server.js). Its own
// Cloudflare tunnel brings missions-editor.mysterygames.ch to it.
// EDITOR_PORT=0 leaves it off.
const EDITOR_PORT = process.env.EDITOR_PORT ? Number(process.env.EDITOR_PORT) : 3002;
if (Number.isInteger(EDITOR_PORT) && EDITOR_PORT > 0) {
  require('./lib/editor-server').startEditorServer({ port: EDITOR_PORT, verifyPin: db.verifyEditorPinAsync });
}
