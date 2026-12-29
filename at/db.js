// AdventureTrail data layer.
//
// Every table is prefixed at_ and created here on first require, so the module
// owns its own schema and dropping those tables removes it completely. It
// borrows the open DatabaseSync handle from the main db module rather than
// opening a second connection to the same file, which SQLite would serialise
// badly.
//
// Translatable fields are stored as a JSON object keyed by language
// ({"de":"...","en":"..."}) instead of one column per language. A trail has far
// more text than a mission does, and five columns per field would have put this
// table past sixty columns before the first feature.
const main = require('../db/database.js');
const db = main._db;

const crypto = require('node:crypto');

// ── Schema ───────────────────────────────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS at_trails (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    city TEXT DEFAULT '',
    status TEXT DEFAULT 'draft',          -- draft | live | retired
    langs TEXT DEFAULT '["de"]',          -- which languages this trail ships
    intro TEXT DEFAULT '{}',              -- hook + how-to pages, i18n
    theme TEXT DEFAULT '{}',              -- trail-wide look, nodes override
    video_path TEXT,                      -- optional opener, played on Start
    start_lat REAL, start_lng REAL,
    created_at INTEGER DEFAULT (unixepoch()*1000),
    updated_at INTEGER DEFAULT (unixepoch()*1000));

  CREATE TABLE IF NOT EXISTS at_nodes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    trail_id INTEGER NOT NULL REFERENCES at_trails(id) ON DELETE CASCADE,
    kind TEXT NOT NULL DEFAULT 'station', -- start|station|riddle|story|arg|gate|nav|end
    title TEXT DEFAULT '{}',              -- i18n
    arrive TEXT DEFAULT '{}',             -- i18n, shown on unlocking
    depart TEXT DEFAULT '{}',             -- i18n, shown on leaving: carries the story
    task TEXT DEFAULT '{}',               -- i18n, what to do here

    -- how the node opens. 'answer' is the default and needs no permissions.
    trigger_kind TEXT DEFAULT 'answer',   -- answer|gps|qr|code|ar|none
    answers TEXT DEFAULT '{}',            -- i18n -> array of accepted spellings
    answer_case_sensitive INTEGER DEFAULT 0,
    post_code TEXT,                       -- printed on the post, always a way through
    lat REAL, lng REAL,
    radius_m INTEGER DEFAULT 45,
    accuracy_max INTEGER DEFAULT 80,      -- refuse a fix worse than this

    nav_mode TEXT DEFAULT 'none',         -- none|distance|arrow
    story_media TEXT DEFAULT 'text',      -- text|video|voice
    story_media_path TEXT,                -- the uploaded file, when not text
    x INTEGER DEFAULT 0, y INTEGER DEFAULT 0,   -- canvas position
    style TEXT DEFAULT '{}',              -- per-node look, within the theme
    points INTEGER DEFAULT 0,
    skip_after_min INTEGER DEFAULT 0,     -- 0 = never offer a skip
    order_index INTEGER DEFAULT 0,
    created_at INTEGER DEFAULT (unixepoch()*1000));

  CREATE TABLE IF NOT EXISTS at_edges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    trail_id INTEGER NOT NULL REFERENCES at_trails(id) ON DELETE CASCADE,
    from_node INTEGER NOT NULL REFERENCES at_nodes(id) ON DELETE CASCADE,
    to_node INTEGER NOT NULL REFERENCES at_nodes(id) ON DELETE CASCADE,
    label TEXT DEFAULT '{}',              -- i18n, shown on a branch choice
    branch_key TEXT,                      -- tags everything downstream of a gate
    UNIQUE(from_node, to_node));

  CREATE TABLE IF NOT EXISTS at_hints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    node_id INTEGER NOT NULL REFERENCES at_nodes(id) ON DELETE CASCADE,
    order_index INTEGER DEFAULT 0,
    text TEXT DEFAULT '{}',               -- i18n
    after_minutes INTEGER DEFAULT 3,      -- time at the post before it opens
    resolves INTEGER DEFAULT 0);          -- the last rung gives the answer away

  CREATE TABLE IF NOT EXISTS at_assets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    node_id INTEGER NOT NULL REFERENCES at_nodes(id) ON DELETE CASCADE,
    kind TEXT DEFAULT 'image',            -- image|audio|video|doc|page|file|model|ar|link|phone|email|note
    path TEXT NOT NULL,
    title TEXT DEFAULT '',
    appear_when TEXT DEFAULT '{}',        -- {on:'arrive'|'solve'|'delay', minutes:n, phone:1|2, lang:'de'}
    preload INTEGER DEFAULT 1,
    order_index INTEGER DEFAULT 0);

  CREATE TABLE IF NOT EXISTS at_keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    trail_id INTEGER NOT NULL REFERENCES at_trails(id) ON DELETE CASCADE,
    code TEXT NOT NULL UNIQUE,
    note TEXT DEFAULT '',
    run_id TEXT,                          -- set once redeemed
    created_at INTEGER DEFAULT (unixepoch()*1000),
    redeemed_at INTEGER);

  CREATE TABLE IF NOT EXISTS at_runs (
    id TEXT PRIMARY KEY,
    trail_id INTEGER NOT NULL REFERENCES at_trails(id) ON DELETE CASCADE,
    key_id INTEGER,
    team_name TEXT DEFAULT '',
    join_code TEXT,                       -- other phones in the team join with this
    lang TEXT DEFAULT 'de',
    branch_key TEXT,
    started_at INTEGER,
    finished_at INTEGER,
    created_at INTEGER DEFAULT (unixepoch()*1000));

  CREATE TABLE IF NOT EXISTS at_run_progress (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id TEXT NOT NULL REFERENCES at_runs(id) ON DELETE CASCADE,
    node_id INTEGER NOT NULL REFERENCES at_nodes(id) ON DELETE CASCADE,
    status TEXT DEFAULT 'open',           -- open | done | skipped
    opened_at INTEGER,                    -- first seen: the clock hints run on
    done_at INTEGER,
    hints_used INTEGER DEFAULT 0,
    attempts INTEGER DEFAULT 0,
    UNIQUE(run_id, node_id));

  CREATE TABLE IF NOT EXISTS at_run_phones (
    run_id TEXT NOT NULL REFERENCES at_runs(id) ON DELETE CASCADE,
    device TEXT NOT NULL,                 -- the name a phone gave itself
    seat INTEGER NOT NULL,                -- the order they joined in
    seen_at INTEGER NOT NULL,
    half INTEGER,                         -- 1 | 2: which finds it shows where a part shares them out
    gone INTEGER DEFAULT 0,               -- waited for once in vain, until it is seen again
    PRIMARY KEY (run_id, device));

  -- What the teams said in a verdict. It has no tie to the run on purpose: the
  -- count stays when a team's game is gone, and holds nothing about anybody.
  CREATE TABLE IF NOT EXISTS at_votes (
    node_id INTEGER NOT NULL REFERENCES at_nodes(id) ON DELETE CASCADE,
    run_id TEXT NOT NULL,
    option_id TEXT NOT NULL,
    at INTEGER NOT NULL,
    PRIMARY KEY (node_id, run_id));

  -- An AI that builds on a trail (see ai.js). One code for each trail, for
  -- everybody who works on it. What it did, the names it knows files by, and how
  -- the trail was before it began.
  CREATE TABLE IF NOT EXISTS at_ai (
    trail_id INTEGER PRIMARY KEY REFERENCES at_trails(id) ON DELETE CASCADE,
    code TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL,
    used_at INTEGER,                      -- the last time it was let in
    changed_at INTEGER);                  -- the last time it changed something

  CREATE TABLE IF NOT EXISTS at_ai_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    trail_id INTEGER NOT NULL REFERENCES at_trails(id) ON DELETE CASCADE,
    at INTEGER NOT NULL,
    what TEXT NOT NULL);

  CREATE TABLE IF NOT EXISTS at_ai_files (
    trail_id INTEGER NOT NULL REFERENCES at_trails(id) ON DELETE CASCADE,
    path TEXT NOT NULL,                   -- at/..., where it is stored
    name TEXT NOT NULL,                   -- files/..., what an AI calls it
    small TEXT,                           -- a small copy of a picture, for looking at
    given INTEGER DEFAULT 0,              -- 1: put there for the AI, or by it
    at INTEGER NOT NULL,
    PRIMARY KEY (trail_id, path));

  CREATE TABLE IF NOT EXISTS at_ai_copies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    trail_id INTEGER NOT NULL REFERENCES at_trails(id) ON DELETE CASCADE,
    at INTEGER NOT NULL,
    why TEXT NOT NULL,                    -- ai: before an AI began | mid: while it worked | back: before somebody went back
    parts INTEGER NOT NULL,
    data TEXT NOT NULL,                   -- the rows, as they were
    files TEXT NOT NULL);                 -- the stored files they name

  CREATE INDEX IF NOT EXISTS at_nodes_trail ON at_nodes(trail_id);
  CREATE INDEX IF NOT EXISTS at_edges_trail ON at_edges(trail_id);
  CREATE INDEX IF NOT EXISTS at_prog_run    ON at_run_progress(run_id);
`);

// Added after the first build, so existing trails get them here.
try { db.exec("ALTER TABLE at_nodes ADD COLUMN story_media TEXT DEFAULT 'text'"); } catch (e) {}
try { db.exec("ALTER TABLE at_nodes ADD COLUMN story_media_path TEXT"); } catch (e) {}
// Finds that are not files: a link, a number, an address, a letter. ref holds
// the target, body the text (per language), meta the rest (file name, size,
// the address a fake website shows, an email subject).
// A page's own look, from the page designer: background, placed pictures,
// buttons, video areas, text, and where the part's own content sits.
try { db.exec("ALTER TABLE at_nodes ADD COLUMN design TEXT"); } catch (e) {}
try { db.exec("ALTER TABLE at_assets ADD COLUMN ref TEXT"); } catch (e) {}
try { db.exec("ALTER TABLE at_assets ADD COLUMN body TEXT"); } catch (e) {}
try { db.exec("ALTER TABLE at_assets ADD COLUMN meta TEXT"); } catch (e) {}
// The object a team keeps from a part (its key ring), and how a part is
// answered when it is not by typing: { form: 'match' | 'questions' | 'vote', ... }.
try { db.exec("ALTER TABLE at_nodes ADD COLUMN gives TEXT"); } catch (e) {}
try { db.exec("ALTER TABLE at_nodes ADD COLUMN riddle TEXT"); } catch (e) {}
// What a part remembers about a team while it plays it: the questions it has
// asked, the choices it has tried. It belongs to the team, not to one phone.
try { db.exec("ALTER TABLE at_run_progress ADD COLUMN data TEXT"); } catch (e) {}
// How strictly a typed answer is compared: exact | spelling | typos. What was
// there before stays exact; a part made in the studio starts with typos.
try { db.exec("ALTER TABLE at_nodes ADD COLUMN answer_match TEXT DEFAULT 'exact'"); } catch (e) {}
// The texts of a part, spoken: { task, arrive, depart }, one file per language.
try { db.exec("ALTER TABLE at_nodes ADD COLUMN voice TEXT"); } catch (e) {}
// Which phone of a team the sound comes from: the name of a phone, '' for none
// of them, and nothing as long as nobody has decided.
try { db.exec("ALTER TABLE at_runs ADD COLUMN sound_on TEXT"); } catch (e) {}
// The music and the short sounds of a trail, and the piece a part plays: its id,
// "none" for silence, or nothing at all, then what plays goes on.
try { db.exec("ALTER TABLE at_trails ADD COLUMN sound TEXT"); } catch (e) {}
try { db.exec("ALTER TABLE at_nodes ADD COLUMN music TEXT"); } catch (e) {}
// Points: how a trail counts them; what a part was worth and what it gave, kept
// when it is finished, so that a later change to the trail leaves it alone; and
// what a team came to when it reached the end. `off_board`: not on the list.
try { db.exec("ALTER TABLE at_trails ADD COLUMN scoring TEXT"); } catch (e) {}
try { db.exec("ALTER TABLE at_run_progress ADD COLUMN worth INTEGER"); } catch (e) {}
try { db.exec("ALTER TABLE at_run_progress ADD COLUMN earned INTEGER"); } catch (e) {}
try { db.exec("ALTER TABLE at_runs ADD COLUMN points INTEGER"); } catch (e) {}
try { db.exec("ALTER TABLE at_runs ADD COLUMN points_max INTEGER"); } catch (e) {}
try { db.exec("ALTER TABLE at_runs ADD COLUMN ended_at INTEGER"); } catch (e) {}
try { db.exec("ALTER TABLE at_runs ADD COLUMN off_board INTEGER DEFAULT 0"); } catch (e) {}
// What a part and a find are called in a trail file: the key they came with, or
// the one an AI knows them by. Without one a file makes it from the title.
try { db.exec("ALTER TABLE at_nodes ADD COLUMN file_key TEXT"); } catch (e) {}
try { db.exec("ALTER TABLE at_assets ADD COLUMN file_key TEXT"); } catch (e) {}
// When an AI last changed a part, or the trail's own settings: whoever has an
// older one open in the studio is told before it is written over.
try { db.exec("ALTER TABLE at_nodes ADD COLUMN ai_at INTEGER"); } catch (e) {}
try { db.exec("ALTER TABLE at_trails ADD COLUMN ai_at INTEGER"); } catch (e) {}

// ── Helpers ──────────────────────────────────────────────────────────────────
const J = (v, fallback) => {
  if (v === null || v === undefined || v === '') return fallback;
  try { const p = JSON.parse(v); return p === null ? fallback : p; } catch (e) { return fallback; }
};
const S = v => JSON.stringify(v === undefined ? null : v);
const num = v => (typeof v === 'bigint' ? Number(v) : v);
// Everything in fn, or nothing of it.
const inTx = fn => { db.exec('BEGIN'); try { fn(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } };

// Pick a language out of an i18n object, falling back to the trail's first
// language and then to anything present, so a half-translated trail still reads.
const pick = (obj, lang, first) => {
  const o = typeof obj === 'string' ? J(obj, {}) : (obj || {});
  for (const k of [lang, first, 'de', 'en', 'fr', 'it', 'es']) if (o[k]) return o[k];
  return Object.values(o).find(v => v) || '';
};

// Codes are typed off a printed card, outdoors, on a phone. No character that
// can be read as another one, and no vowels, so a code can never spell a word.
const CODE_ALPHABET = '23456789CDFGHJKMNPQRTVWXY';
const makeCode = (len = 8) => {
  let out = '';
  const bytes = crypto.randomBytes(len);
  for (let i = 0; i < len; i++) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
};
// Accept what a human typed: strip everything that is not in the alphabet,
// upper-case it, and map the characters people habitually substitute.
const normCode = s => String(s || '').toUpperCase()
  .replace(/[O]/g, '0').replace(/[IL]/g, '1')   // then drop them, 0/1 are not in the set
  .replace(/[^0-9A-Z]/g, '')
  .replace(/[^23456789CDFGHJKMNPQRTVWXY]/g, '');

const shortId = () => makeCode(8);

// ── Trails ───────────────────────────────────────────────────────────────────
const listTrails = () => db.prepare(
  `SELECT t.*, (SELECT COUNT(*) FROM at_nodes n WHERE n.trail_id=t.id) AS node_count,
               (SELECT COUNT(*) FROM at_runs r WHERE r.trail_id=t.id) AS run_count
     FROM at_trails t ORDER BY t.updated_at DESC`).all().map(hydrateTrail);

const getTrail = id => {
  const t = db.prepare('SELECT * FROM at_trails WHERE id=?').get(Number(id));
  return t ? hydrateTrail(t) : null;
};
function hydrateTrail(t) {
  return { ...t, id: num(t.id), langs: J(t.langs, ['de']), intro: J(t.intro, {}), theme: J(t.theme, {}), sound: J(t.sound, null), scoring: J(t.scoring, null) };
}

const createTrail = ({ name, city = '', langs = ['de'] }) => num(db.prepare(
  'INSERT INTO at_trails(name,city,langs) VALUES(?,?,?)')
  .run(String(name || 'Neuer Trail'), String(city), S(langs)).lastInsertRowid);

const updateTrail = (id, p) => {
  const cur = db.prepare('SELECT * FROM at_trails WHERE id=?').get(Number(id));
  if (!cur) return false;
  const v = (k, enc) => p[k] === undefined ? cur[k] : (enc ? S(p[k]) : p[k]), or = k => p[k] === null ? null : v(k, 1);
  db.prepare(`UPDATE at_trails SET name=?,city=?,status=?,langs=?,intro=?,theme=?,sound=?,scoring=?,
              video_path=?,start_lat=?,start_lng=?,updated_at=? WHERE id=?`)
    .run(v('name'), v('city'), v('status'), v('langs', 1), v('intro', 1), v('theme', 1), or('sound'), or('scoring'),
         v('video_path'), v('start_lat'), v('start_lng'), Date.now(), Number(id));
  return true;
};
const deleteTrail = id => { db.prepare('DELETE FROM at_trails WHERE id=?').run(Number(id)); };
// A piece the trail no longer has: the parts that played it go on with what plays.
const forgetMusic = (id, left) => { db.prepare(`UPDATE at_nodes SET music=NULL WHERE trail_id=? AND music IS NOT NULL AND music NOT IN ('none'${left.map(() => ',?').join('')})`).run(Number(id), ...left); };
// The music of every trail, for telling which uploaded files are still used.
const listAllSounds = () => db.prepare('SELECT sound FROM at_trails WHERE sound IS NOT NULL').all().map(t => J(t.sound, null)).filter(Boolean);

// ── Nodes ────────────────────────────────────────────────────────────────────
const NODE_JSON = ['title', 'arrive', 'depart', 'task', 'answers', 'style', 'design', 'gives', 'riddle', 'voice'];
const NONE = new Set(['gives', 'riddle', 'voice']);   // these are there or not
function hydrateNode(n) {
  const out = { ...n, id: num(n.id), trail_id: num(n.trail_id) };
  for (const k of NODE_JSON) out[k] = J(n[k], NONE.has(k) ? null : {});
  return out;
}
const listNodes = trailId => db.prepare(
  'SELECT * FROM at_nodes WHERE trail_id=? ORDER BY order_index, id').all(Number(trailId)).map(hydrateNode);
const getNode = id => {
  const n = db.prepare('SELECT * FROM at_nodes WHERE id=?').get(Number(id));
  return n ? hydrateNode(n) : null;
};
const SOLVABLE = new Set(['station', 'riddle']);
const createNode = (trailId, p = {}) => {
  const kind = String(p.kind || 'station');
  // Without a position, land below whatever sits lowest. The corner is where
  // the first card already is, so defaulting to it hides one behind another.
  let x = Number(p.x), y = Number(p.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    const low = db.prepare('SELECT MAX(y) AS y FROM at_nodes WHERE trail_id=?').get(Number(trailId));
    x = Number.isFinite(x) ? x : 40;
    y = Number.isFinite(y) ? y : (low && low.y != null ? Number(low.y) + 155 : 30);
  }
  // A new bearing says how far it is, until somebody chooses otherwise.
  return num(db.prepare(
    'INSERT INTO at_nodes(trail_id,kind,title,x,y,order_index,trigger_kind,nav_mode,answer_match) VALUES(?,?,?,?,?,?,?,?,?)')
    .run(Number(trailId), kind, S(p.title || {}),
         Math.max(0, Math.round(x)), Math.max(0, Math.round(y)), Number(p.order_index) || 0,
         p.trigger_kind || (SOLVABLE.has(kind) ? 'answer' : 'none'), kind === 'nav' ? 'distance' : 'none', p.answer_match || 'exact').lastInsertRowid);
};

const NODE_FIELDS = ['kind', 'title', 'arrive', 'depart', 'task', 'trigger_kind', 'answers',
  'story_media', 'story_media_path',
  'answer_case_sensitive', 'answer_match', 'post_code', 'lat', 'lng', 'radius_m', 'accuracy_max',
  'nav_mode', 'x', 'y', 'style', 'points', 'skip_after_min', 'order_index', 'design', 'gives', 'riddle', 'voice', 'music'];
const updateNode = (id, p) => {
  const cur = db.prepare('SELECT * FROM at_nodes WHERE id=?').get(Number(id));
  if (!cur) return false;
  const vals = NODE_FIELDS.map(k => {
    if (p[k] === undefined) return cur[k];
    if (p[k] === null && NONE.has(k)) return null;
    return NODE_JSON.includes(k) ? S(p[k]) : p[k];
  });
  db.prepare(`UPDATE at_nodes SET ${NODE_FIELDS.map(k => k + '=?').join(',')} WHERE id=?`)
    .run(...vals, Number(id));
  return true;
};
const deleteNode = id => { db.prepare('DELETE FROM at_nodes WHERE id=?').run(Number(id)); };
// What every part shows and says besides its finds: its page, its object, its
// riddle, its voices. For telling which uploaded files are still used.
const listAllLooks = () => db.prepare('SELECT design, gives, riddle, voice FROM at_nodes WHERE design IS NOT NULL OR gives IS NOT NULL OR riddle IS NOT NULL OR voice IS NOT NULL')
  .all().map(r => ({ design: J(r.design, null), gives: J(r.gives, null), riddle: J(r.riddle, null), voice: J(r.voice, null) }));
// The letters that are read aloud, of one trail or of all.
const listSpokenNotes = trailId => db.prepare(`SELECT a.meta FROM at_assets a JOIN at_nodes n ON n.id=a.node_id
  WHERE a.kind='note' AND a.meta LIKE '%"voice"%' AND (? IS NULL OR n.trail_id=?)`).all(trailId || null, trailId || null).map(a => J(a.meta, {}).voice).filter(Boolean);

// ── Edges ────────────────────────────────────────────────────────────────────
const listEdges = trailId => db.prepare('SELECT * FROM at_edges WHERE trail_id=?')
  .all(Number(trailId)).map(e => ({ ...e, id: num(e.id), label: J(e.label, {}) }));
const addEdge = (trailId, from, to, label = {}, branchKey = null) => {
  if (Number(from) === Number(to)) return null;
  try {
    return num(db.prepare('INSERT INTO at_edges(trail_id,from_node,to_node,label,branch_key) VALUES(?,?,?,?,?)')
      .run(Number(trailId), Number(from), Number(to), S(label), branchKey).lastInsertRowid);
  } catch (e) { return null; }   // UNIQUE: the edge already exists
};
// A way that is there already takes a new name or branch; what is not given
// stays as it is.
const updateEdge = (trailId, from, to, { label, branch_key } = {}) => {
  const e = db.prepare('SELECT id FROM at_edges WHERE trail_id=? AND from_node=? AND to_node=?').get(Number(trailId), Number(from), Number(to));
  if (!e) return null;
  if (label !== undefined) db.prepare('UPDATE at_edges SET label=? WHERE id=?').run(S(label), num(e.id));
  if (branch_key !== undefined) db.prepare('UPDATE at_edges SET branch_key=? WHERE id=?').run(branch_key || null, num(e.id));
  return num(e.id);
};
const removeEdge = (from, to) => {
  db.prepare('DELETE FROM at_edges WHERE from_node=? AND to_node=?').run(Number(from), Number(to));
};

// ── Hints ────────────────────────────────────────────────────────────────────
const listHints = nodeId => db.prepare('SELECT * FROM at_hints WHERE node_id=? ORDER BY order_index, id')
  .all(Number(nodeId)).map(h => ({ ...h, id: num(h.id), text: J(h.text, {}) }));
const setHints = (nodeId, hints = []) => {
  db.prepare('DELETE FROM at_hints WHERE node_id=?').run(Number(nodeId));
  const ins = db.prepare('INSERT INTO at_hints(node_id,order_index,text,after_minutes,resolves) VALUES(?,?,?,?,?)');
  hints.forEach((h, i) => ins.run(Number(nodeId), i, S(h.text || {}),
    Number(h.after_minutes) || 0, h.resolves ? 1 : 0));
};

// ── Assets ───────────────────────────────────────────────────────────────────
const hydrateAsset = a => ({ ...a, id: num(a.id), node_id: num(a.node_id),
  appear_when: J(a.appear_when, {}), body: J(a.body, {}), meta: J(a.meta, {}) });
const listAssets = nodeId => db.prepare('SELECT * FROM at_assets WHERE node_id=? ORDER BY order_index, id')
  .all(Number(nodeId)).map(hydrateAsset);
const addAsset = (nodeId, p) => num(db.prepare(
  'INSERT INTO at_assets(node_id,kind,path,title,appear_when,preload,order_index,ref,body,meta) VALUES(?,?,?,?,?,?,?,?,?,?)')
  .run(Number(nodeId), String(p.kind || 'image'), String(p.path || ''), String(p.title || ''),
       S(p.appear_when || {}), p.preload === 0 ? 0 : 1, Number(p.order_index) || 0,
       p.ref == null ? null : String(p.ref), S(p.body || {}), S(p.meta || {})).lastInsertRowid);
const getAsset = id => { const a = db.prepare('SELECT * FROM at_assets WHERE id=?').get(Number(id)); return a ? hydrateAsset(a) : null; };
const ASSET_FIELDS = ['title', 'path', 'ref', 'body', 'meta', 'appear_when', 'preload'];
const updateAsset = (id, p) => {
  const cur = db.prepare('SELECT * FROM at_assets WHERE id=?').get(Number(id));
  if (!cur) return false;
  const vals = ASSET_FIELDS.map(k => {
    if (p[k] === undefined) return cur[k];
    return ['body', 'meta', 'appear_when'].includes(k) ? S(p[k]) : (k === 'preload' ? (p[k] ? 1 : 0) : p[k]);
  });
  db.prepare(`UPDATE at_assets SET ${ASSET_FIELDS.map(k => k + '=?').join(',')} WHERE id=?`).run(...vals, Number(id));
  return true;
};
const deleteAsset = id => { db.prepare('DELETE FROM at_assets WHERE id=?').run(Number(id)); };
const orderAsset = (id, i) => { db.prepare('UPDATE at_assets SET order_index=? WHERE id=?').run(i, Number(id)); };
const nameNode = (id, key) => { db.prepare('UPDATE at_nodes SET file_key=? WHERE id=?').run(key || null, Number(id)); };
const nameAsset = (id, key) => { db.prepare('UPDATE at_assets SET file_key=? WHERE id=?').run(key || null, Number(id)); };

// ── A whole trail at once ────────────────────────────────────────────────────
// From a trail file: every row and every file, or nothing. Ways, and buttons
// that lead to a find or a part, come in as places in the lists (1 is the
// first), since the numbers of the rows only exist now. files() puts the
// uploads in their place; if it fails, no row stays behind either.
const addWholeTrail = ({ trail, nodes, edges }, files) => {
  let id = 0;
  inTx(() => {
    id = createTrail(trail);
    updateTrail(id, { intro: trail.intro, theme: trail.theme, sound: trail.sound, scoring: trail.scoring, video_path: trail.video_path, start_lat: trail.start_lat, start_lng: trail.start_lng });
    const ids = nodes.map(n => createNode(id, n));
    nodes.forEach((n, i) => {
      const { assets, hints, ...fields } = n;
      const finds = assets.map(a => { const f = addAsset(ids[i], a); nameAsset(f, a.file_key); return f; });
      nameNode(ids[i], n.file_key);
      for (const l of (fields.design && fields.design.layers) || []) {
        if (l.action && l.action.do === 'asset') l.action.asset = finds[l.action.asset - 1] || 0;
        if (l.action && l.action.do === 'branch') l.action.to = ids[l.action.to - 1] || 0;
      }
      updateNode(ids[i], fields);
      setHints(ids[i], hints);
    });
    for (const e of edges) addEdge(id, ids[e.from - 1], ids[e.to - 1], e.label, e.branch_key);
    files();
  });
  return id;
};

// ── An AI on a trail ─────────────────────────────────────────────────────────
const AI_CODE = 16, AI_LOG = 200, AI_COPIES = 10;
const spaced = c => c.match(/.{1,4}/g).join('-');
// A new code takes the place of the old one, which is worth nothing from then on.
const mintAi = trailId => {
  const code = spaced(makeCode(AI_CODE));
  db.prepare(`INSERT INTO at_ai(trail_id,code,created_at) VALUES(?,?,?)
    ON CONFLICT(trail_id) DO UPDATE SET code=excluded.code, created_at=excluded.created_at, used_at=NULL`).run(Number(trailId), code, Date.now());
  return code;
};
const dropAi = trailId => { db.prepare('DELETE FROM at_ai WHERE trail_id=?').run(Number(trailId)); };
const getAi = trailId => db.prepare('SELECT * FROM at_ai WHERE trail_id=?').get(Number(trailId)) || null;
// The trail a code opens, however it was typed. Nothing shorter than a whole code.
const trailOfAi = typed => {
  const c = normCode(String(typed === undefined || typed === null ? '' : typed).slice(0, 80));
  const row = c.length === AI_CODE && db.prepare('SELECT trail_id FROM at_ai WHERE code=?').get(spaced(c));
  return row ? getTrail(row.trail_id) : null;
};
const touchAi = (trailId, changed) => { db.prepare(`UPDATE at_ai SET used_at=?${changed ? ', changed_at=?' : ''} WHERE trail_id=?`).run(...(changed ? [Date.now(), Date.now()] : [Date.now()]), Number(trailId)); };
const logAi = (trailId, what) => {
  db.prepare('INSERT INTO at_ai_log(trail_id,at,what) VALUES(?,?,?)').run(Number(trailId), Date.now(), String(what).slice(0, 600));
  db.prepare('DELETE FROM at_ai_log WHERE trail_id=? AND id NOT IN (SELECT id FROM at_ai_log WHERE trail_id=? ORDER BY id DESC LIMIT ?)').run(Number(trailId), Number(trailId), AI_LOG);
};
const listAiLog = (trailId, n = 30) => db.prepare('SELECT at, what FROM at_ai_log WHERE trail_id=? ORDER BY id DESC LIMIT ?').all(Number(trailId), n).map(r => ({ at: num(r.at), what: r.what }));
const markAi = (trailId, nodeIds, trailToo) => {
  const now = Date.now(), up = db.prepare('UPDATE at_nodes SET ai_at=? WHERE id=? AND trail_id=?');
  for (const id of nodeIds) up.run(now, Number(id), Number(trailId));
  if (trailToo) db.prepare('UPDATE at_trails SET ai_at=? WHERE id=?').run(now, Number(trailId));
  db.prepare('UPDATE at_trails SET updated_at=? WHERE id=?').run(now, Number(trailId));
  touchAi(trailId, true);
};

// The names files go by. Several stored files can carry one name: a find keeps a
// file of its own, so one that is used twice is there twice.
const listAiFiles = trailId => db.prepare('SELECT * FROM at_ai_files WHERE trail_id=? ORDER BY at, name').all(Number(trailId)).map(f => ({ ...f, at: num(f.at), given: !!f.given }));
const nameAiFile = (trailId, path, name, { small = null, given = 0, at: when = Date.now() } = {}) => {
  db.prepare('INSERT INTO at_ai_files(trail_id,path,name,small,given,at) VALUES(?,?,?,?,?,?) ON CONFLICT(trail_id,path) DO NOTHING').run(Number(trailId), path, name, small, given ? 1 : 0, when);
};
const forgetAiFile = (trailId, path) => { db.prepare('DELETE FROM at_ai_files WHERE trail_id=? AND path=?').run(Number(trailId), path); };
// Files that stay although no part uses them: put there for the AI, and what the
// trail looked like before.
const listAiKept = () => [...db.prepare('SELECT path, small FROM at_ai_files WHERE given=1 OR small IS NOT NULL').all().flatMap(f => [f.path, f.small]),
  ...db.prepare('SELECT files FROM at_ai_copies').all().flatMap(c => J(c.files, []))].filter(Boolean);

// How a trail is right now, row by row, so that it can be put back exactly: with
// the same numbers, which runs and buttons of a page go by.
const TRAIL_OWN = ['name', 'city', 'langs', 'intro', 'theme', 'sound', 'scoring', 'video_path', 'start_lat', 'start_lng'];
const rowsOf = trailId => ({
  trail: db.prepare('SELECT * FROM at_trails WHERE id=?').get(Number(trailId)),
  nodes: db.prepare('SELECT * FROM at_nodes WHERE trail_id=? ORDER BY id').all(Number(trailId)),
  edges: db.prepare('SELECT * FROM at_edges WHERE trail_id=? ORDER BY id').all(Number(trailId)),
  hints: db.prepare('SELECT h.* FROM at_hints h JOIN at_nodes n ON n.id=h.node_id WHERE n.trail_id=? ORDER BY h.id').all(Number(trailId)),
  assets: db.prepare('SELECT a.* FROM at_assets a JOIN at_nodes n ON n.id=a.node_id WHERE n.trail_id=? ORDER BY a.id').all(Number(trailId)),
});
const keepAiCopy = (trailId, why) => {
  const rows = rowsOf(trailId); if (!rows.trail) return 0;
  const data = JSON.stringify(rows), files = [...new Set(data.match(/at\/[A-Za-z0-9._-]+/g) || [])];
  const id = num(db.prepare('INSERT INTO at_ai_copies(trail_id,at,why,parts,data,files) VALUES(?,?,?,?,?,?)').run(Number(trailId), Date.now(), why, rows.nodes.length, data, S(files)).lastInsertRowid);
  return id;
};
const listAiCopies = trailId => db.prepare('SELECT id, at, why, parts FROM at_ai_copies WHERE trail_id=? ORDER BY id DESC').all(Number(trailId)).map(c => ({ id: num(c.id), at: num(c.at), why: c.why, parts: num(c.parts) }));
// Copies nobody will want any more go, and so do the files only they still name.
const oldAiCopies = (trailId, before) => {
  const gone = db.prepare('SELECT id, files FROM at_ai_copies WHERE trail_id=? AND (at < ? OR id NOT IN (SELECT id FROM at_ai_copies WHERE trail_id=? ORDER BY id DESC LIMIT ?))').all(Number(trailId), before, Number(trailId), AI_COPIES);
  for (const c of gone) db.prepare('DELETE FROM at_ai_copies WHERE id=?').run(num(c.id));
  return gone.flatMap(c => J(c.files, []));
};
const putBack = (table, row) => {
  const has = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name), keys = Object.keys(row).filter(k => has.includes(k));
  db.prepare(`INSERT INTO ${table}(${keys.join(',')}) VALUES(${keys.map(() => '?').join(',')}) ON CONFLICT(id) DO UPDATE SET ${keys.filter(k => k !== 'id').map(k => k + '=excluded.' + k).join(',')}`).run(...keys.map(k => row[k]));
};
const goBackAi = (trailId, copyId) => {
  const c = db.prepare('SELECT data FROM at_ai_copies WHERE id=? AND trail_id=?').get(Number(copyId), Number(trailId)), old = c && J(c.data, null);
  if (!old) return false;
  inTx(() => {
    const now = rowsOf(trailId), gone = (a, b) => a.filter(x => !b.some(y => num(y.id) === num(x.id)));
    db.prepare(`UPDATE at_trails SET ${TRAIL_OWN.map(k => k + '=?').join(',')}, updated_at=?, ai_at=? WHERE id=?`).run(...TRAIL_OWN.map(k => old.trail[k] === undefined ? null : old.trail[k]), Date.now(), Date.now(), Number(trailId));
    db.prepare('DELETE FROM at_edges WHERE trail_id=?').run(Number(trailId));
    for (const h of now.hints) db.prepare('DELETE FROM at_hints WHERE id=?').run(num(h.id));
    for (const a of gone(now.assets, old.assets)) deleteAsset(a.id);
    for (const n of gone(now.nodes, old.nodes)) deleteNode(n.id);
    for (const n of old.nodes) putBack('at_nodes', { ...n, trail_id: Number(trailId), ai_at: Date.now() });
    for (const e of old.edges) putBack('at_edges', { ...e, trail_id: Number(trailId) });
    for (const h of old.hints) putBack('at_hints', h);
    for (const a of old.assets) putBack('at_assets', a);
  });
  return true;
};
// Is this stored file still named by any trail, part or find?
const usesFile = rel => !!(db.prepare('SELECT 1 FROM at_assets WHERE path=? OR instr(meta, ?) > 0 LIMIT 1').get(rel, rel)
  || db.prepare('SELECT 1 FROM at_nodes WHERE story_media_path=? OR instr(design, ?) > 0 OR instr(gives, ?) > 0 OR instr(riddle, ?) > 0 OR instr(voice, ?) > 0 LIMIT 1').get(rel, rel, rel, rel, rel)
  || db.prepare('SELECT 1 FROM at_trails WHERE video_path=? OR instr(sound, ?) > 0 LIMIT 1').get(rel, rel));

// ── Keys ─────────────────────────────────────────────────────────────────────
const mintKeys = (trailId, count = 1, note = '') => {
  const ins = db.prepare('INSERT INTO at_keys(trail_id,code,note) VALUES(?,?,?)');
  const out = [];
  for (let i = 0; i < Math.min(500, Math.max(1, count)); i++) {
    for (let tries = 0; tries < 8; tries++) {
      const code = makeCode(8);
      try { ins.run(Number(trailId), code, String(note)); out.push(code); break; }
      catch (e) { /* collision, try again */ }
    }
  }
  return out;
};
const listKeys = trailId => db.prepare('SELECT * FROM at_keys WHERE trail_id=? ORDER BY created_at DESC')
  .all(Number(trailId)).map(k => ({ ...k, id: num(k.id) }));
// A fixed key for testing, which never runs out: every redemption of it starts
// a fresh run rather than handing back the last one, so the trail can be walked
// again and again without minting anything. Live keys stay single use.
const TEST_CODE = '1898';
const isTestCode = code => String(code || '').replace(/[^0-9A-Za-z]/g, '') === TEST_CODE;

const findKey = code => {
  if (isTestCode(code)) return null;      // handled separately, it has no row
  const c = normCode(code);
  if (!c) return null;
  const k = db.prepare('SELECT * FROM at_keys WHERE code=?').get(c);
  return k ? { ...k, id: num(k.id) } : null;
};

// ── Runs ─────────────────────────────────────────────────────────────────────
const getRun = id => {
  const r = db.prepare('SELECT * FROM at_runs WHERE id=?').get(String(id || ''));
  return r ? { ...r, trail_id: num(r.trail_id), key_id: num(r.key_id) } : null;
};
const findRunByJoinCode = code => {
  const c = normCode(code);
  if (!c) return null;
  const r = db.prepare('SELECT * FROM at_runs WHERE join_code=?').get(c);
  return r ? { ...r, trail_id: num(r.trail_id) } : null;
};

// A team starts in the language of the phone that redeemed the key, if the
// trail speaks it, and otherwise in the trail's first.
const spoken = (trail, lang) => trail.langs.includes(lang) ? lang : trail.langs[0] || 'de';

// Redeeming is one transaction: a key can only ever produce one run, so two
// phones racing on the same code cannot create two runs.
const redeemKey = (code, { teamName = '', lang = '', trailId = null } = {}) => {
  if (isTestCode(code)) {
    // Pick the trail being worked on, else the newest live one, else any trail
    // at all, so the test key works before anything has been published.
    const t = (trailId && getTrail(trailId))
      || db.prepare("SELECT * FROM at_trails WHERE status='live' ORDER BY updated_at DESC").get()
      || db.prepare('SELECT * FROM at_trails ORDER BY updated_at DESC').get();
    if (!t) return { error: 'unknown_code' };
    const runId = shortId();
    db.prepare('INSERT INTO at_runs(id,trail_id,key_id,team_name,join_code,lang) VALUES(?,?,?,?,?,?)')
      .run(runId, num(t.id), null, String(teamName || 'Test'), makeCode(6), spoken(getTrail(t.id), lang));
    return { run: getRun(runId), test: true };
  }
  const key = findKey(code);
  if (!key) return { error: 'unknown_code' };
  if (key.run_id) {
    const existing = getRun(key.run_id);
    if (existing) return { run: existing, reused: true };
    // The key points at a run that is gone: a crash between claiming the key
    // and writing the run, or a deleted trail. Release it rather than leaving
    // a paid-for code permanently dead.
    db.prepare('UPDATE at_keys SET run_id=NULL, redeemed_at=NULL WHERE id=?').run(key.id);
    key.run_id = null;
  }
  const trail = getTrail(key.trail_id);
  if (!trail) return { error: 'unknown_code' };
  if (trail.status !== 'live') return { error: 'trail_not_live' };

  const runId = shortId();
  const joinCode = makeCode(6);
  let ok = false;
  inTx(doIt);
  function doIt() {
    const claimed = db.prepare('UPDATE at_keys SET run_id=?, redeemed_at=? WHERE id=? AND run_id IS NULL')
      .run(runId, Date.now(), key.id);
    if (!num(claimed.changes)) return;
    db.prepare('INSERT INTO at_runs(id,trail_id,key_id,team_name,join_code,lang) VALUES(?,?,?,?,?,?)')
      .run(runId, key.trail_id, key.id, String(teamName || ''), joinCode, spoken(trail, lang));
    ok = true;
  }
  if (!ok) {
    const again = findKey(code);
    const existing = again && again.run_id ? getRun(again.run_id) : null;
    return existing ? { run: existing, reused: true } : { error: 'redeem_failed' };
  }
  return { run: getRun(runId) };
};

const startRun = id => { db.prepare('UPDATE at_runs SET started_at=COALESCE(started_at,?) WHERE id=?').run(Date.now(), String(id)); };
const finishRun = id => { db.prepare('UPDATE at_runs SET finished_at=? WHERE id=?').run(Date.now(), String(id)); };
const setRunLang = (id, lang) => { db.prepare('UPDATE at_runs SET lang=? WHERE id=?').run(String(lang), String(id)); };
const setRunBranch = (id, branch) => { db.prepare('UPDATE at_runs SET branch_key=? WHERE id=?').run(branch || null, String(id)); };
const setRunSound = (id, device) => { db.prepare('UPDATE at_runs SET sound_on=? WHERE id=?').run(String(device), String(id)); };
const setRunTeam = (id, name) => { db.prepare('UPDATE at_runs SET team_name=? WHERE id=?').run(String(name || ''), String(id)); };

// ── Progress ─────────────────────────────────────────────────────────────────
const hydrateProgress = p => ({ ...p, id: num(p.id), node_id: num(p.node_id), data: J(p.data, {}) });
const listProgress = runId => db.prepare('SELECT * FROM at_run_progress WHERE run_id=?')
  .all(String(runId)).map(hydrateProgress);

// Called the first time a node is shown. opened_at is the clock the hint ladder
// runs on, so it must be set once and never moved.
const openNode = (runId, nodeId) => {
  db.prepare(`INSERT INTO at_run_progress(run_id,node_id,status,opened_at) VALUES(?,?,'open',?)
              ON CONFLICT(run_id,node_id) DO UPDATE SET opened_at=COALESCE(opened_at,excluded.opened_at)`)
    .run(String(runId), Number(nodeId), Date.now());
  return hydrateProgress(db.prepare('SELECT * FROM at_run_progress WHERE run_id=? AND node_id=?').get(String(runId), Number(nodeId)));
};
// change() gets what the part remembers and gives back what it shall remember.
// Read and written in one go, so two phones at the same moment lose nothing.
const remember = (runId, nodeId, change) => {
  const data = change(openNode(runId, nodeId).data);
  db.prepare('UPDATE at_run_progress SET data=? WHERE run_id=? AND node_id=?').run(S(data), String(runId), Number(nodeId));
  return data;
};
// `score`: what the part is worth and what it gives, where points are counted.
const completeNode = (runId, nodeId, status = 'done', score = null) => {
  openNode(runId, nodeId);
  db.prepare('UPDATE at_run_progress SET status=?, done_at=?, worth=?, earned=? WHERE run_id=? AND node_id=? AND status=\'open\'')
    .run(status, Date.now(), score ? score.worth : null, score ? score.earned : null, String(runId), Number(nodeId));
};
const bumpAttempts = (runId, nodeId) => {
  openNode(runId, nodeId);
  db.prepare('UPDATE at_run_progress SET attempts=attempts+1 WHERE run_id=? AND node_id=?')
    .run(String(runId), Number(nodeId));
};
const useHint = (runId, nodeId, n) => {
  openNode(runId, nodeId);
  db.prepare('UPDATE at_run_progress SET hints_used=MAX(hints_used,?) WHERE run_id=? AND node_id=?')
    .run(Number(n), String(runId), Number(nodeId));
};

// ── Results ──────────────────────────────────────────────────────────────────
// What a team has come to. The moment it first got to the end stays.
const setResult = (runId, points, max, ended) => {
  db.prepare('UPDATE at_runs SET points=?, points_max=?, ended_at=COALESCE(ended_at,?) WHERE id=?').run(points, max, ended ? Date.now() : null, String(runId));
};
// Every team that got to the end, the best first. The test key plays outside of it.
const listResults = trailId => db.prepare(`SELECT id, team_name, points, points_max, ended_at FROM at_runs
  WHERE trail_id=? AND key_id IS NOT NULL AND ended_at IS NOT NULL AND COALESCE(off_board,0)=0 ORDER BY points DESC, ended_at, id`).all(Number(trailId))
  .map(r => ({ id: r.id, name: r.team_name || '', points: num(r.points) || 0, max: num(r.points_max) || 0, at: num(r.ended_at) }));
// Off the list: one team, or all that are on it now. Their own game keeps what it has.
const hideResults = (trailId, runId) => num(db.prepare('UPDATE at_runs SET off_board=1 WHERE trail_id=? AND key_id IS NOT NULL AND ended_at IS NOT NULL AND COALESCE(off_board,0)=0 AND (? IS NULL OR id=?)')
  .run(Number(trailId), runId || null, runId || null).changes);

// ── Votes ────────────────────────────────────────────────────────────────────
// One per team and part, and the first one stays.
const castVote = (nodeId, runId, option) => { db.prepare('INSERT OR IGNORE INTO at_votes(node_id,run_id,option_id,at) VALUES(?,?,?,?)').run(Number(nodeId), String(runId), String(option), Date.now()); };
const countVotes = nodeId => Object.fromEntries(db.prepare('SELECT option_id, COUNT(*) AS n FROM at_votes WHERE node_id=? GROUP BY option_id').all(Number(nodeId)).map(r => [r.option_id, num(r.n)]));
const clearVotes = nodeId => { db.prepare('DELETE FROM at_votes WHERE node_id=?').run(Number(nodeId)); };

// ── A team's phones ──────────────────────────────────────────────────────────
// Names cost nothing, so a run keeps no more than this many. The one that has
// been silent the longest makes room.
const PHONES_MAX = 24;
const phoneSeen = (runId, device) => {
  const now = Date.now(), p = db.prepare('SELECT seen_at, gone FROM at_run_phones WHERE run_id=? AND device=?').get(String(runId), device);
  if (p) { if (num(p.gone) || now - num(p.seen_at) > 10000) phoneStill(runId, device); return; }
  db.prepare(`DELETE FROM at_run_phones WHERE run_id=? AND device IN (
              SELECT device FROM at_run_phones WHERE run_id=? ORDER BY seen_at DESC LIMIT -1 OFFSET ?)`).run(String(runId), String(runId), PHONES_MAX - 1);
  db.prepare(`INSERT OR IGNORE INTO at_run_phones(run_id,device,seat,seen_at)
              SELECT ?,?,COALESCE(MAX(seat),0)+1,? FROM at_run_phones WHERE run_id=?`).run(String(runId), device, now, String(runId));
};
// One that is known already, and still there. A run that was deleted meanwhile
// is no error.
const phoneStill = (runId, device) => {
  db.prepare('UPDATE at_run_phones SET seen_at=?, gone=0 WHERE run_id=? AND device=?').run(Date.now(), String(runId), device);
};
const listPhones = runId => db.prepare('SELECT * FROM at_run_phones WHERE run_id=? ORDER BY seat').all(String(runId))
  .map(p => ({ device: p.device, seen_at: num(p.seen_at), half: num(p.half), gone: !!num(p.gone) }));
const setPhoneHalf = (runId, device, half) => { db.prepare('UPDATE at_run_phones SET half=? WHERE run_id=? AND device=?').run(half, String(runId), device); };
const setPhoneGone = (runId, device) => { db.prepare('UPDATE at_run_phones SET gone=1 WHERE run_id=? AND device=?').run(String(runId), device); };
// Does this trail share finds out between phones anywhere?
const sharesOut = trailId => !!db.prepare(`SELECT 1 FROM at_assets a JOIN at_nodes n ON n.id=a.node_id
  WHERE n.trail_id=? AND a.appear_when LIKE '%"phone"%' LIMIT 1`).get(Number(trailId));

module.exports = {
  pick, makeCode, normCode, J, TEST_CODE, isTestCode,
  listTrails, getTrail, createTrail, updateTrail, deleteTrail, listAllSounds, forgetMusic,
  listNodes, getNode, createNode, updateNode, deleteNode, listAllLooks, listSpokenNotes, addWholeTrail,
  listEdges, addEdge, updateEdge, removeEdge,
  listHints, setHints,
  listAssets, addAsset, getAsset, updateAsset, deleteAsset, orderAsset, nameNode, nameAsset,
  mintKeys, listKeys, findKey,
  inTx, mintAi, dropAi, getAi, trailOfAi, touchAi, logAi, listAiLog, markAi, listAiFiles, nameAiFile, forgetAiFile, listAiKept,
  keepAiCopy, listAiCopies, oldAiCopies, goBackAi, usesFile,
  getRun, findRunByJoinCode, redeemKey, startRun, finishRun, setRunLang, setRunBranch, setRunSound, setRunTeam,
  listProgress, openNode, completeNode, bumpAttempts, useHint, remember, setResult, listResults, hideResults, castVote, countVotes, clearVotes,
  phoneSeen, phoneStill, listPhones, setPhoneHalf, setPhoneGone, sharesOut,
};
