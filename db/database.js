'use strict';
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const path   = require('path');
const fs     = require('fs');

// DB_PATH defaults to data/missions.db beside the project root, but can be
// overridden via the DB_PATH env var (used by the handbook capture scripts
// to spin up a throw-away fixture without touching production data).
const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'missions.db');
if (!fs.existsSync(path.dirname(DB_PATH))) fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

function runTx(fn) {
  db.exec('BEGIN');
  try { fn(); db.exec('COMMIT'); } catch(e) { db.exec('ROLLBACK'); throw e; }
}
const num = v => typeof v === 'bigint' ? Number(v) : v;

db.exec(`
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
  CREATE TABLE IF NOT EXISTS modes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    created_at INTEGER DEFAULT (unixepoch()*1000));
  CREATE TABLE IF NOT EXISTS locations (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
    timer_default INTEGER DEFAULT 60, missions_count INTEGER DEFAULT 10,
    min_location_missions INTEGER DEFAULT 3,
    allow_photo INTEGER DEFAULT 1,
    allow_video INTEGER DEFAULT 1,
    allow_indoor INTEGER DEFAULT 1,
    use_location_theme INTEGER NOT NULL DEFAULT 0,
    support_phone TEXT,
    gm_theme TEXT,
    created_at INTEGER DEFAULT (unixepoch()*1000));
  CREATE TABLE IF NOT EXISTS missions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mode_id INTEGER REFERENCES modes(id) ON DELETE CASCADE,
    location_id INTEGER REFERENCES locations(id) ON DELETE CASCADE,
    name TEXT DEFAULT '',
    name_de TEXT DEFAULT '', name_en TEXT DEFAULT '', name_fr TEXT DEFAULT '', name_it TEXT DEFAULT '',
    description_de TEXT DEFAULT '', description_en TEXT DEFAULT '',
    description_fr TEXT DEFAULT '', description_it TEXT DEFAULT '',
    task_de TEXT DEFAULT '', task_en TEXT DEFAULT '',
    task_fr TEXT DEFAULT '', task_it TEXT DEFAULT '',
    media_type TEXT DEFAULT 'photo', points INTEGER DEFAULT 1,
    is_indoor INTEGER DEFAULT 0,
    created_at INTEGER DEFAULT (unixepoch()*1000));
  CREATE TABLE IF NOT EXISTS games (
    id TEXT PRIMARY KEY,
    location_id INTEGER REFERENCES locations(id),
    mode_id INTEGER REFERENCES modes(id),
    status TEXT DEFAULT 'waiting',
    timer_duration INTEGER DEFAULT 3600,
    timer_started_at INTEGER,
    timer_paused_elapsed INTEGER DEFAULT 0,
    timer_running INTEGER DEFAULT 0,
    password_enabled INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER DEFAULT (unixepoch()*1000));
  CREATE TABLE IF NOT EXISTS game_missions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT REFERENCES games(id) ON DELETE CASCADE,
    mission_id INTEGER REFERENCES missions(id));
  CREATE TABLE IF NOT EXISTS teams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT REFERENCES games(id) ON DELETE CASCADE,
    name TEXT NOT NULL, score INTEGER DEFAULT 0,
    joined_at INTEGER DEFAULT (unixepoch()*1000),
    gps_anchor_key TEXT,
    password TEXT,
    password_setup_token TEXT);
  CREATE TABLE IF NOT EXISTS team_join_sessions (
    token TEXT PRIMARY KEY,
    team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS team_missions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    team_id INTEGER REFERENCES teams(id) ON DELETE CASCADE,
    mission_id INTEGER REFERENCES missions(id),
    game_mission_id INTEGER REFERENCES game_missions(id),
    status TEXT DEFAULT 'open', media_path TEXT,
    rejection_message TEXT, submitted_at INTEGER, reviewed_at INTEGER);

  CREATE TABLE IF NOT EXISTS cr_modes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    created_at INTEGER DEFAULT (unixepoch()*1000));
  CREATE TABLE IF NOT EXISTS cr_missions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mode_id INTEGER NOT NULL REFERENCES cr_modes(id) ON DELETE CASCADE,
    order_index INTEGER DEFAULT 0,
    name_de TEXT DEFAULT '', name_en TEXT DEFAULT '', name_fr TEXT DEFAULT '', name_it TEXT DEFAULT '',
    description_de TEXT DEFAULT '', description_en TEXT DEFAULT '',
    description_fr TEXT DEFAULT '', description_it TEXT DEFAULT '',
    task_de TEXT DEFAULT '', task_en TEXT DEFAULT '',
    task_fr TEXT DEFAULT '', task_it TEXT DEFAULT '',
    hint_de TEXT DEFAULT '', hint_en TEXT DEFAULT '',
    hint_fr TEXT DEFAULT '', hint_it TEXT DEFAULT '',
    points INTEGER DEFAULT 10,
    lat REAL, lng REAL, radius_meters INTEGER DEFAULT 30,
    use_map INTEGER DEFAULT 0,
    use_gps INTEGER DEFAULT 0,
    is_timed INTEGER DEFAULT 0,
    timer_seconds INTEGER DEFAULT 300,
    penalty_interval INTEGER DEFAULT 60,
    penalty_points INTEGER DEFAULT 2,
    media_required TEXT DEFAULT 'none',
    has_answer INTEGER DEFAULT 0,
    answer_de TEXT DEFAULT '', answer_en TEXT DEFAULT '', answer_fr TEXT DEFAULT '', answer_it TEXT DEFAULT '',
    created_at INTEGER DEFAULT (unixepoch()*1000));
  CREATE TABLE IF NOT EXISTS cr_game_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT REFERENCES games(id) ON DELETE CASCADE,
    cr_mode_id INTEGER REFERENCES cr_modes(id));
  CREATE TABLE IF NOT EXISTS cr_team_progress (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT NOT NULL, team_id INTEGER NOT NULL,
    mission_id INTEGER REFERENCES cr_missions(id),
    mission_index INTEGER DEFAULT 0,
    status TEXT DEFAULT 'pending',
    started_at INTEGER, completed_at INTEGER,
    penalties INTEGER DEFAULT 0,
    score_earned INTEGER DEFAULT 0,
    media_path TEXT,
    media_status TEXT DEFAULT 'none',
    UNIQUE(game_id, team_id));
  CREATE TABLE IF NOT EXISTS cr_mission_progress (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT NOT NULL,
    team_id INTEGER NOT NULL,
    mission_id INTEGER NOT NULL REFERENCES cr_missions(id) ON DELETE CASCADE,
    status TEXT DEFAULT 'open',
    started_at INTEGER,
    completed_at INTEGER,
    score_earned INTEGER DEFAULT 0,
    media_path TEXT,
    media_status TEXT DEFAULT 'none',
    UNIQUE(game_id, team_id, mission_id));
  CREATE TABLE IF NOT EXISTS team_gps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT NOT NULL, team_id INTEGER NOT NULL,
    lat REAL NOT NULL, lng REAL NOT NULL,
    updated_at INTEGER DEFAULT (unixepoch()*1000),
    UNIQUE(game_id, team_id));
  CREATE TABLE IF NOT EXISTS cr_hints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mission_id INTEGER NOT NULL REFERENCES cr_missions(id) ON DELETE CASCADE,
    order_index INTEGER DEFAULT 0,
    text_de TEXT DEFAULT '', text_en TEXT DEFAULT '', text_fr TEXT DEFAULT '', text_it TEXT DEFAULT '',
    image_path TEXT,
    created_at INTEGER DEFAULT (unixepoch()*1000));
  CREATE TABLE IF NOT EXISTS cr_team_hints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT NOT NULL, team_id INTEGER NOT NULL, mission_id INTEGER NOT NULL,
    hints_used INTEGER DEFAULT 0,
    UNIQUE(game_id, team_id, mission_id));
  CREATE TABLE IF NOT EXISTS cr_team_captures (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT NOT NULL,
    team_id INTEGER NOT NULL,
    target_team_id INTEGER NOT NULL,
    media_path TEXT,
    status TEXT DEFAULT 'pending',
    bonus_points INTEGER DEFAULT 5,
    submitted_at INTEGER DEFAULT (unixepoch()*1000));
  -- A photo/video upload for a CR mission that needs GM approval before
  -- the team's progress advances. Mirrors the team_missions lifecycle for
  -- regular missions but keyed off cr_missions so IDs don't collide.
  CREATE TABLE IF NOT EXISTS cr_submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT NOT NULL,
    team_id INTEGER NOT NULL,
    mission_id INTEGER NOT NULL,
    media_path TEXT,
    status TEXT DEFAULT 'pending',          -- pending | accepted | rejected
    rejection_message TEXT,
    submitted_at INTEGER DEFAULT (unixepoch()*1000),
    reviewed_at INTEGER);

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT REFERENCES games(id) ON DELETE CASCADE,
    team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL,
    content TEXT NOT NULL, from_gm INTEGER DEFAULT 0,
    created_at INTEGER DEFAULT (unixepoch()*1000));
  CREATE TABLE IF NOT EXISTS automated_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    enabled INTEGER DEFAULT 1,
    trigger_seconds INTEGER NOT NULL,
    game_kind TEXT NOT NULL DEFAULT 'missions',
    location_id INTEGER,
    message TEXT NOT NULL,
    created_at INTEGER DEFAULT (unixepoch()*1000));
  CREATE TABLE IF NOT EXISTS rulesets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    rules_list TEXT DEFAULT '[]',
    created_at INTEGER DEFAULT (unixepoch()*1000));
  CREATE TABLE IF NOT EXISTS modes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    ruleset_id INTEGER REFERENCES rulesets(id) ON DELETE SET NULL,
    timer_default INTEGER DEFAULT 60,
    created_at INTEGER DEFAULT (unixepoch()*1000));
`);

// Migrations for existing DBs
const migrations = [
  "ALTER TABLE missions ADD COLUMN mode_id INTEGER",
  "ALTER TABLE missions ADD COLUMN description_it TEXT DEFAULT ''",
  "ALTER TABLE missions ADD COLUMN task_de TEXT DEFAULT ''",
  "ALTER TABLE missions ADD COLUMN task_en TEXT DEFAULT ''",
  "ALTER TABLE missions ADD COLUMN task_fr TEXT DEFAULT ''",
  "ALTER TABLE missions ADD COLUMN task_it TEXT DEFAULT ''",
  "ALTER TABLE missions ADD COLUMN name TEXT DEFAULT ''",
  "ALTER TABLE missions ADD COLUMN is_indoor INTEGER DEFAULT 0",
  "ALTER TABLE locations ADD COLUMN missions_count INTEGER DEFAULT 10",
  "ALTER TABLE games ADD COLUMN mode_id INTEGER",
];
migrations.forEach(sql => { try { db.exec(sql); } catch(e) {} });
// Rulesets migrations
try { db.exec("ALTER TABLE modes ADD COLUMN ruleset_id INTEGER"); } catch(e) {}
try { db.exec("ALTER TABLE modes ADD COLUMN timer_default INTEGER DEFAULT 60"); } catch(e) {}
try { db.exec("ALTER TABLE missions ADD COLUMN name_de TEXT DEFAULT ''"); } catch(e) {}
try { db.exec("ALTER TABLE locations ADD COLUMN allow_photo INTEGER DEFAULT 1"); } catch(e) {}
try { db.exec("ALTER TABLE locations ADD COLUMN allow_video INTEGER DEFAULT 1"); } catch(e) {}
try { db.exec("ALTER TABLE locations ADD COLUMN allow_indoor INTEGER DEFAULT 1"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN has_answer INTEGER DEFAULT 0"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN answer_de TEXT DEFAULT ''"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN answer_en TEXT DEFAULT ''"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN answer_fr TEXT DEFAULT ''"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN answer_it TEXT DEFAULT ''"); } catch(e) {}
// Spanish (es) was added as the fifth supported language. Idempotent ADD COLUMNs
// so an existing DB picks up the new fields on next boot without a manual migration.
try { db.exec("ALTER TABLE missions ADD COLUMN name_es TEXT DEFAULT ''"); } catch(e) {}
try { db.exec("ALTER TABLE missions ADD COLUMN description_es TEXT DEFAULT ''"); } catch(e) {}
try { db.exec("ALTER TABLE missions ADD COLUMN task_es TEXT DEFAULT ''"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN name_es TEXT DEFAULT ''"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN description_es TEXT DEFAULT ''"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN task_es TEXT DEFAULT ''"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN hint_es TEXT DEFAULT ''"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN answer_es TEXT DEFAULT ''"); } catch(e) {}
try { db.exec("ALTER TABLE cr_hints ADD COLUMN text_es TEXT DEFAULT ''"); } catch(e) {}
// Chinese (Simplified), added after Spanish: the same text fields.
for (const [t, cols] of [['missions', ['name','description','task']], ['cr_missions', ['name','description','task','hint','answer']], ['cr_hints', ['text']]])
  for (const c of cols) { try { db.exec(`ALTER TABLE ${t} ADD COLUMN ${c}_zh TEXT DEFAULT ''`); } catch(e) {} }
// CR mode-level settings: allowed media + chosen ruleset + default game duration
try { db.exec("ALTER TABLE cr_modes ADD COLUMN allow_photo INTEGER DEFAULT 1"); } catch(e) {}
try { db.exec("ALTER TABLE cr_modes ADD COLUMN allow_video INTEGER DEFAULT 1"); } catch(e) {}
try { db.exec("ALTER TABLE cr_modes ADD COLUMN ruleset_id INTEGER"); } catch(e) {}
try { db.exec("ALTER TABLE cr_modes ADD COLUMN timer_default INTEGER DEFAULT 60"); } catch(e) {}
// CityRush games aren't tied to a location, so the per-location language
// allow-list doesn't apply. Each CR mode carries its own list instead;
// player cycler reads cr_mode.allowed_langs the same way MiSSiONS reads
// location.allowed_langs. Default 'de,en,fr,it,es' = unchanged behaviour.
try { db.exec("ALTER TABLE cr_modes ADD COLUMN allowed_langs TEXT DEFAULT 'de,en,fr,it,es'"); } catch(e) {}
// Rush Mode: when on, the mode splits into "rush" missions (non-GPS, shown
// first) and GPS missions (locked behind a gateway tile that unlocks after the
// team finishes at least one rush mission). Default 0 = classic behaviour.
try { db.exec("ALTER TABLE cr_modes ADD COLUMN rush_mode INTEGER DEFAULT 0"); } catch(e) {}
// Hide a CR mission's description/task until the player physically arrives.
try { db.exec("ALTER TABLE cr_missions ADD COLUMN hide_until_arrival INTEGER DEFAULT 0"); } catch(e) {}
// "Special" missions: available at any time, no GPS dependency, repeatable
// every `repeat_minutes` (0 = one-shot). They render above the regular linear
// roster on the player side. is_special=1 implies use_gps/use_map are
// ignored for gating purposes.
try { db.exec("ALTER TABLE cr_missions ADD COLUMN is_special INTEGER DEFAULT 0"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN repeat_minutes INTEGER DEFAULT 0"); } catch(e) {}
// Explicit repeatable flag for specials. 0 = one-shot (a team can complete it
// exactly once), 1 = repeatable (optionally throttled by repeat_minutes). This
// makes one-shot unambiguous instead of overloading repeat_minutes=0.
try { db.exec("ALTER TABLE cr_missions ADD COLUMN is_repeatable INTEGER DEFAULT 0"); } catch(e) {}
// Jigsaw puzzle mission: the GM uploads an image which is sliced into a
// puzzle_grid × puzzle_grid grid; the player drags pieces to rearrange it.
// Solving auto-awards the mission (verified client-side, no GM review).
try { db.exec("ALTER TABLE cr_missions ADD COLUMN use_puzzle INTEGER DEFAULT 0"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN puzzle_image TEXT"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN puzzle_grid INTEGER DEFAULT 3"); } catch(e) {}
// Puzzle "peek": let the player briefly see the finished image.
//  puzzle_peek_enabled  0/1  — feature on for this puzzle
//  puzzle_peek_onetime  0/1  — single peek that stays until the player closes it
//  puzzle_peeks         JSON array of durations in seconds, in order of use
//                       (e.g. [0.5,1.5,0]); 0 = stays until the X is pressed.
//                       Length = how many times the player may peek.
try { db.exec("ALTER TABLE cr_missions ADD COLUMN puzzle_peek_enabled INTEGER DEFAULT 0"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN puzzle_peek_onetime INTEGER DEFAULT 0"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN puzzle_peeks TEXT DEFAULT '[]'"); } catch(e) {}
// Puzzle kind + ordering-puzzle data.
//  puzzle_type          'jigsaw' (default) | 'order'
//  puzzle_order_images  JSON array of image paths in the CORRECT order; the
//                       player rearranges them back into this order to solve.
try { db.exec("ALTER TABLE cr_missions ADD COLUMN puzzle_type TEXT DEFAULT 'jigsaw'"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN puzzle_order_images TEXT DEFAULT '[]'"); } catch(e) {}
// Rush mission flag (only meaningful when the mode has rush_mode=1). A rush
// mission ignores GPS and is shown to players before any GPS missions unlock.
try { db.exec("ALTER TABLE cr_missions ADD COLUMN is_rush INTEGER DEFAULT 0"); } catch(e) {}
// Whether players may skip this mission (0 = no skip button). Default 0.
try { db.exec("ALTER TABLE cr_missions ADD COLUMN skippable INTEGER DEFAULT 0"); } catch(e) {}
// Draw mission: players draw the task on their phone. needs_approval (default
// on) routes the finished PNG through the GM review queue; off auto-awards.
// collaborative (default off) spins up a temporary shared-canvas session that
// teammates join via QR and draw on together in real time.
try { db.exec("ALTER TABLE cr_missions ADD COLUMN use_draw INTEGER DEFAULT 0"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN draw_needs_approval INTEGER DEFAULT 1"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN draw_collaborative INTEGER DEFAULT 0"); } catch(e) {}
// Manual ordering of modes (MiSSiONS + Rail Adventure), set by drag-reorder in
// the GM settings. Default 0 → existing rows fall back to name order.
try { db.exec("ALTER TABLE modes ADD COLUMN order_index INTEGER DEFAULT 0"); } catch(e) {}
try { db.exec("ALTER TABLE cr_modes ADD COLUMN order_index INTEGER DEFAULT 0"); } catch(e) {}
// Optional reference image attached to a mission's task. Shown to players via a
// "View image" button (only when set). One column on each mission table.
try { db.exec("ALTER TABLE missions ADD COLUMN task_image TEXT"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN task_image TEXT"); } catch(e) {}
// Scan puzzle (RA): in-app QR or AR image-target. use_scan marks the type;
// scan_type 'qr'|'image'; scan_mode 'solve'|'fragment'|'reveal'. scan_code is
// the secret (also printed as a QR); scan_fragments is a JSON list of codes for
// the collect mode; scan_image/scan_target hold the AR source image + compiled
// .mind target. Per-team collected fragments live on cr_mission_progress.
try { db.exec("ALTER TABLE cr_missions ADD COLUMN use_scan INTEGER DEFAULT 0"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN scan_type TEXT DEFAULT 'qr'"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN scan_mode TEXT DEFAULT 'solve'"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN scan_code TEXT"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN scan_fragments TEXT DEFAULT '[]'"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN scan_image TEXT"); } catch(e) {}
try { db.exec("ALTER TABLE cr_missions ADD COLUMN scan_target TEXT"); } catch(e) {}
// Quiz answers: each answer_* column now holds a JSON array of accepted
// spellings (legacy plain strings still read fine — see parseAnswerList).
// answer_case_sensitive=0 (default) compares case-insensitively.
try { db.exec("ALTER TABLE cr_missions ADD COLUMN answer_case_sensitive INTEGER DEFAULT 0"); } catch(e) {}
try { db.exec("ALTER TABLE cr_mission_progress ADD COLUMN scan_collected TEXT DEFAULT '[]'"); } catch(e) {}
try { db.exec("ALTER TABLE teams ADD COLUMN gps_anchor_key TEXT"); } catch(e) {}
try { db.exec("ALTER TABLE cr_submissions ADD COLUMN player_key TEXT"); } catch(e) {}
// Team selfie taken at the start of the game so the GM can see who's who.
// `selfie_path` is the uploads-relative path; stays NULL until uploaded.
try { db.exec("ALTER TABLE teams ADD COLUMN selfie_path TEXT"); } catch(e) {}
// Ranking tie-breaker: epoch-ms of the team's most recent score change. When
// two teams are level on points, the one that REACHED that total first ranks
// higher (smaller last_score_at). Stamped by every score-writing path. Default
// 0 so pre-existing teams fall back to joined_at order until they next score.
try { db.exec("ALTER TABLE teams ADD COLUMN last_score_at INTEGER DEFAULT 0"); } catch(e) {}
// Image rotation chosen by the GM in the lightbox. Degrees clockwise, one of
// 0/90/180/270. Stored (not baked into the file) so it's lossless + reversible
// and applied consistently in the dashboard, ZIP export and collage. Photos
// live in team_missions / cr_submissions; selfies on teams.
try { db.exec("ALTER TABLE team_missions ADD COLUMN media_rotation INTEGER DEFAULT 0"); } catch(e) {}
try { db.exec("ALTER TABLE cr_submissions ADD COLUMN media_rotation INTEGER DEFAULT 0"); } catch(e) {}
try { db.exec("ALTER TABLE teams ADD COLUMN selfie_rotation INTEGER DEFAULT 0"); } catch(e) {}
// Game media export — populated after the GM renders the photo-collage MP4
// from the dashboard. NULL until the first render. The path is relative to
// UPLOAD_DIR (e.g. "ABC12345/collage.mp4"). generated_at is a unix-epoch ms.
try { db.exec("ALTER TABLE games ADD COLUMN collage_path TEXT"); } catch(e) {}
try { db.exec("ALTER TABLE games ADD COLUMN collage_generated_at INTEGER"); } catch(e) {}
try { db.exec("ALTER TABLE games ADD COLUMN password_enabled INTEGER NOT NULL DEFAULT 1"); } catch(e) {}
try { db.exec("ALTER TABLE teams ADD COLUMN password TEXT"); } catch(e) {}
try { db.exec("ALTER TABLE teams ADD COLUMN password_setup_token TEXT"); } catch(e) {}
// Per-location allowed languages. Stored as a comma-separated list (e.g.
// "de,en,fr"). Players joining a game at this location only see these
// languages in the cycler — the rest are hidden. Default is all five
// supported languages so existing locations behave as before.
try { db.exec("ALTER TABLE locations ADD COLUMN allowed_langs TEXT DEFAULT 'de,en,fr,it,es'"); } catch(e) {}
// Chinese added: a location or Rail Adventure route that offered every language
// offers it too; one that picked its languages keeps its choice. Runs once.
try {
  if (!db.prepare("SELECT 1 FROM settings WHERE key='langs_zh_added'").get()) {
    for (const t of ['locations', 'cr_modes'])
      db.prepare(`UPDATE ${t} SET allowed_langs='de,en,fr,it,es,zh' WHERE allowed_langs IS NULL OR allowed_langs='' OR allowed_langs='de,en,fr,it,es'`).run();
    db.prepare("INSERT INTO settings(key,value) VALUES('langs_zh_added','1')").run();
  }
} catch(e) {}
// Per-location / per-RA-mode player colour scheme. JSON:
//   { vars:{"--bg":"#101010",...}, logo:"themes/x.png"|null, stamp:"...", wordmark:"..." }
// NULL = inherit the global player scheme (or the built-in defaults when off).
// GM post-location colors are stored separately in locations.gm_theme.
try { db.exec("ALTER TABLE locations ADD COLUMN theme TEXT"); } catch(e) {}
// Defaults to global player colors; adding the column preserves every existing theme and location setting.
try { db.exec("ALTER TABLE locations ADD COLUMN use_location_theme INTEGER NOT NULL DEFAULT 0"); } catch(e) {}
try { db.exec("ALTER TABLE locations ADD COLUMN support_phone TEXT"); } catch(e) {}
// Separate per-location GM colors from the player theme and global GM theme.
try { db.exec("ALTER TABLE locations ADD COLUMN gm_theme TEXT"); } catch(e) {}
// Move the legacy global phone to the sole location when unambiguous. Keep the
// old setting as a fallback for games without a location and for multi-location installs.
try {
  const done = db.prepare("SELECT value FROM settings WHERE key='support_phone_location_migration_v1'").get();
  const locs = db.prepare('SELECT id,support_phone FROM locations ORDER BY id').all();
  if (!done && locs.length) {
    const legacy = db.prepare("SELECT value FROM settings WHERE key='support_phone'").get();
    if (locs.length === 1 && legacy && String(legacy.value||'').trim() && !String(locs[0].support_phone||'').trim()) {
      db.prepare('UPDATE locations SET support_phone=? WHERE id=?').run(String(legacy.value).trim(), locs[0].id);
    }
    db.prepare("INSERT OR REPLACE INTO settings(key,value) VALUES('support_phone_location_migration_v1','1')").run();
  }
} catch(e) {}
try { db.exec("ALTER TABLE cr_modes ADD COLUMN theme TEXT"); } catch(e) {}
// MiSSiONS mission ordering: the GM can drag-reorder missions in the settings
// list; when the mode has no_randomize=1, selectMissions returns them in this
// order instead of shuffling.
try { db.exec("ALTER TABLE missions ADD COLUMN order_index INTEGER DEFAULT 0"); } catch(e) {}
try { db.exec("ALTER TABLE modes ADD COLUMN no_randomize INTEGER DEFAULT 0"); } catch(e) {}
// Optional per-mode location restriction. NULL = available at every location
// (the default); a set id means the mode only appears in that location's
// new-game mode picker. Prevents picking a mode whose missions belong to
// another location and getting an empty game.
try { db.exec("ALTER TABLE modes ADD COLUMN location_id INTEGER"); } catch(e) {}
// When a game was paused. A paused game keeps its clock frozen and can never
// reach 'ended' on its own (the timer loop only walks running games), so this
// timestamp lets the sweeper finish games that were paused and abandoned.
try { db.exec("ALTER TABLE games ADD COLUMN paused_at INTEGER"); } catch(e) {}
// Multi-image missions. Off by default, so an existing mission keeps taking
// exactly one photo. multi_mode 'min' = at least N, 'exact' = precisely N.
try { db.exec("ALTER TABLE missions ADD COLUMN multi_enabled INTEGER DEFAULT 0"); } catch(e) {}
try { db.exec("ALTER TABLE missions ADD COLUMN multi_mode TEXT DEFAULT 'min'"); } catch(e) {}
try { db.exec("ALTER TABLE missions ADD COLUMN multi_count INTEGER DEFAULT 2"); } catch(e) {}
// All images of a submission as a JSON array. media_path keeps the FIRST one so
// every existing reader (thumbnails, ZIP, collage, rotation) still works.
try { db.exec("ALTER TABLE team_missions ADD COLUMN media_paths TEXT"); } catch(e) {}
// Mode tile appearance (new-game mode picker). tile_image is a path under
// uploads/ (NULL = plain tile); tile_show_title 0 hides the name so a GM can
// bake the title into the artwork; tile_title_color NULL = follow the theme.
try { db.exec("ALTER TABLE modes ADD COLUMN tile_image TEXT"); } catch(e) {}
try { db.exec("ALTER TABLE modes ADD COLUMN tile_show_title INTEGER DEFAULT 1"); } catch(e) {}
try { db.exec("ALTER TABLE modes ADD COLUMN tile_title_color TEXT"); } catch(e) {}
// Christmas look. modes.look 'christmas' switches the player screen to it (NULL
// = the regular look). modes.meeting_required was the "Treffpunkt verlangen"
// switch per mode until v2.7.22; locations.meeting_required replaced it (see
// below). Nothing reads it any more, but it stays as it was, so an older
// version still finds it after a rollback.
try { db.exec("ALTER TABLE modes ADD COLUMN look TEXT"); } catch(e) {}
try { db.exec("ALTER TABLE modes ADD COLUMN meeting_required INTEGER DEFAULT 0"); } catch(e) {}
// The Christmas look's end screen: a full-page picture (path under uploads/) and
// the text on it (JSON, see normEndScreen).
try { db.exec("ALTER TABLE modes ADD COLUMN end_image TEXT"); } catch(e) {}
try { db.exec("ALTER TABLE modes ADD COLUMN end_screen TEXT"); } catch(e) {}
try { db.exec("ALTER TABLE games ADD COLUMN meeting_point TEXT"); } catch(e) {}
// A mission's own tile picture for the Christmas look (path under uploads/;
// NULL = the standard one). Not the task image, which is a separate reference
// picture players open with "Bild ansehen".
try { db.exec("ALTER TABLE missions ADD COLUMN tile_image TEXT"); } catch(e) {}
// One-time backfill: before 'paused' existed, pausing left status='active' with
// the clock stopped. Those games are indistinguishable from running ones in the
// game list (they showed as "waiting") and the idle sweep would never see them.
// Label them now; paused_at starts at "now" so an already-abandoned game still
// gets the full grace period rather than being ended the moment this ships.
try {
  db.prepare("UPDATE games SET status='paused', paused_at=COALESCE(paused_at,?) "+
             "WHERE status='active' AND timer_running=0 AND timer_started_at IS NOT NULL")
    .run(Date.now());
} catch(e) {}
// "Do Not Randomize" lives on the LOCATION (a location's mission set is what
// gets shuffled). The modes column above is legacy/unused now.
try { db.exec("ALTER TABLE locations ADD COLUMN no_randomize INTEGER DEFAULT 0"); } catch(e) {}
// Custom (extra) player languages defined per location. JSON array of
// {code,label,base} where base is one of the 5 built-ins (UI-chrome fallback,
// since a custom language can't translate the app's fixed labels). Missions at
// that location carry their content for it in missions.custom_i18n
// ({code:{name,description,task}}).
try { db.exec("ALTER TABLE locations ADD COLUMN custom_langs TEXT"); } catch(e) {}
// Ranking PDF in the media ZIP (switch + own design as HTML; NULL = built-in design).
try { db.exec("ALTER TABLE locations ADD COLUMN ranking_pdf_enabled INTEGER NOT NULL DEFAULT 0"); } catch(e) {}
try { db.exec("ALTER TABLE locations ADD COLUMN ranking_pdf_html TEXT"); } catch(e) {}
// "Treffpunkt verlangen" per location (v2.7.22; it was per mode before): a
// Christmas-look game at a location with it on needs a meeting point before its
// timer starts, the same mode elsewhere doesn't. The game keeps the point in
// games.meeting_point and the teams see it when the game ends. Once, on the
// update, a location is switched on where a Christmas mode that asked for one
// was offered, so nothing changes until a manager switches a location off.
try { db.exec("ALTER TABLE locations ADD COLUMN meeting_required INTEGER NOT NULL DEFAULT 0"); } catch(e) {}
try {
  if (!db.prepare("SELECT 1 FROM settings WHERE key='meeting_required_location_migration_v1'").get()) {
    db.exec(`UPDATE locations SET meeting_required=1 WHERE EXISTS (
      SELECT 1 FROM modes m WHERE m.look='christmas' AND m.meeting_required=1
         AND (m.location_id IS NULL OR m.location_id=locations.id))`);
    db.prepare("INSERT OR REPLACE INTO settings(key,value) VALUES('meeting_required_location_migration_v1','1')").run();
  }
} catch(e) { /* best-effort; don't block startup */ }
try { db.exec("ALTER TABLE missions ADD COLUMN custom_i18n TEXT"); } catch(e) {}
// Play statistics. Games are deleted 48h after creation (cron cleanup), so
// counting "what was played where" needs its own table that survives both the
// game cleanup and deletion of locations/modes — hence the denormalized name
// columns. One row per game, written when the game is created; team_count is
// the PEAK number of joined teams (teams can be deleted mid-game).
db.exec(`
  CREATE TABLE IF NOT EXISTS game_stats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT UNIQUE,
    kind TEXT NOT NULL DEFAULT 'missions',
    location_id INTEGER, location_name TEXT,
    cr_mode_id INTEGER,  cr_mode_name TEXT,
    mode_id INTEGER,     mode_name TEXT,
    team_count INTEGER DEFAULT 0,
    created_at INTEGER DEFAULT (unixepoch()*1000),
    started_at INTEGER, ended_at INTEGER);
`);
// Seed from games that still exist (idempotent via UNIQUE(game_id)) so the
// statistics don't start empty on servers with running games.
try {
  db.exec(`INSERT OR IGNORE INTO game_stats(game_id,kind,location_id,location_name,cr_mode_id,cr_mode_name,mode_id,mode_name,team_count,created_at)
    SELECT g.id,
      CASE WHEN cgl.cr_mode_id IS NULL THEN 'missions' ELSE 'cityrush' END,
      g.location_id, l.name, cgl.cr_mode_id, cm.name, g.mode_id, m.name,
      (SELECT COUNT(*) FROM teams t WHERE t.game_id=g.id), g.created_at
    FROM games g
    LEFT JOIN cr_game_links cgl ON cgl.game_id=g.id
    LEFT JOIN locations l ON l.id=g.location_id
    LEFT JOIN modes m ON m.id=g.mode_id
    LEFT JOIN cr_modes cm ON cm.id=cgl.cr_mode_id`);
} catch(e) {}
// Automated messages are now authored per language so every player receives the
// broadcast in the language THEIR app is set to. The legacy `message` column is
// kept as the base/fallback (mirrors message_de). Older rows have only `message`,
// which the fallback chain still uses.
try { db.exec("ALTER TABLE automated_messages ADD COLUMN message_de TEXT DEFAULT ''"); } catch(e) {}
try { db.exec("ALTER TABLE automated_messages ADD COLUMN message_en TEXT DEFAULT ''"); } catch(e) {}
try { db.exec("ALTER TABLE automated_messages ADD COLUMN message_fr TEXT DEFAULT ''"); } catch(e) {}
try { db.exec("ALTER TABLE automated_messages ADD COLUMN message_it TEXT DEFAULT ''"); } catch(e) {}
try { db.exec("ALTER TABLE automated_messages ADD COLUMN message_es TEXT DEFAULT ''"); } catch(e) {}
try { db.exec("ALTER TABLE automated_messages ADD COLUMN message_zh TEXT DEFAULT ''"); } catch(e) {}
// The modes a rule is for, as a JSON array of ids (NULL = every mode of its
// game): MiSSiONS modes for game_kind 'missions', Rail Adventure routes for
// 'cityrush'. 2.7.0 had a single mode_id; it is moved over once and cleared.
try { db.exec("ALTER TABLE automated_messages ADD COLUMN mode_id INTEGER"); } catch(e) {}
try { db.exec("ALTER TABLE automated_messages ADD COLUMN mode_ids TEXT"); } catch(e) {}
try { db.exec("UPDATE automated_messages SET mode_ids='['||mode_id||']', mode_id=NULL WHERE mode_id IS NOT NULL"); } catch(e) {}
// The locations a rule is for, the same way (NULL = all locations). It used to be
// the single location_id; moved over once and cleared.
try { db.exec("ALTER TABLE automated_messages ADD COLUMN location_ids TEXT"); } catch(e) {}
try { db.exec("UPDATE automated_messages SET location_ids='['||location_id||']', location_id=NULL WHERE location_id IS NOT NULL"); } catch(e) {}
// The GM's own order of the rules in Settings (drag to sort). 0 everywhere
// keeps the old order (latest trigger first) until someone drags.
try { db.exec("ALTER TABLE automated_messages ADD COLUMN order_index INTEGER DEFAULT 0"); } catch(e) {}
// Per-language copy of a stored chat message (JSON {de,en,fr,it,es}), set only
// for automated broadcasts. NULL for normal/DM messages. On reload the player
// picks its own language from here; the GM dashboard keeps using `content`.
try { db.exec("ALTER TABLE messages ADD COLUMN content_langs TEXT"); } catch(e) {}
// Rival-team freeze. One row per (game, freezer, frozen). UNIQUE constraint
// enforces "each team can only freeze each rival once". `until_ms` is the
// absolute epoch when the freeze ends; rows are kept forever (used to grey
// out already-frozen teams in the freezer's picker even after expiry).
db.exec(`
  CREATE TABLE IF NOT EXISTS team_freezes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT NOT NULL,
    freezer_team_id INTEGER NOT NULL,
    frozen_team_id INTEGER NOT NULL,
    started_at INTEGER DEFAULT (unixepoch()*1000),
    until_ms INTEGER NOT NULL,
    UNIQUE(game_id, freezer_team_id, frozen_team_id));
`);
// Per-team progress for special missions — separate from the linear team
// progress so repeat cooldown can be tracked without disturbing the main
// mission_index. last_attempt = ms epoch of last attempt (accepted or pending).
db.exec(`
  CREATE TABLE IF NOT EXISTS cr_special_progress (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT NOT NULL,
    team_id INTEGER NOT NULL,
    mission_id INTEGER NOT NULL,
    last_attempt INTEGER,           -- last attempt (start of cooldown)
    completed_count INTEGER DEFAULT 0,
    UNIQUE(game_id, team_id, mission_id));
`);
// Track team-wide GPS arrival on a CityRush mission. Once any team member
// arrives, the row marks the whole team as arrived for that mission so
// later GPS checks short-circuit and trigger the action UI for everyone.
db.exec(`
  CREATE TABLE IF NOT EXISTS cr_arrivals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT NOT NULL,
    team_id INTEGER NOT NULL,
    mission_id INTEGER NOT NULL,
    arrived_at INTEGER DEFAULT (unixepoch()*1000),
    UNIQUE(game_id, team_id, mission_id));
`);
// Distinguish GPS-trigger hints (shown before arrival to help find the spot)
// from answer/question hints (shown after arrival to help solve the mission).
// Existing rows default to 'answer' so previously-saved hints keep their meaning.
try { db.exec("ALTER TABLE cr_hints ADD COLUMN hint_type TEXT DEFAULT 'answer'"); } catch(e) {}
// Track per-team GPS hint usage on the same cr_team_hints row as the answer
// hint usage — avoids changing the existing UNIQUE(game,team,mission) key.
try { db.exec("ALTER TABLE cr_team_hints ADD COLUMN gps_hints_used INTEGER DEFAULT 0"); } catch(e) {}
try { db.exec("UPDATE cr_missions SET radius_meters=30 WHERE radius_meters IS NULL OR radius_meters<=0"); } catch(e) {}

// One-shot back-fill: missions created before the multi-hint editor only had
// the single hint_de/en/fr/it columns on cr_missions. Migrate that text into
// a single GPS-type cr_hints row so existing missions show their hint to
// players under the new system. Guarded by a settings flag so it runs once.
try {
  const done = db.prepare("SELECT value FROM settings WHERE key='cr_hint_migration_v1'").get();
  if (!done) {
    const oldRows = db.prepare(`
      SELECT id, hint_de, hint_en, hint_fr, hint_it FROM cr_missions
      WHERE COALESCE(hint_de,'') || COALESCE(hint_en,'') || COALESCE(hint_fr,'') || COALESCE(hint_it,'') <> ''
    `).all();
    // text_es is left empty by the back-fill — the GM can run auto-translate
    // on the migrated hint to populate Spanish.
    const ins = db.prepare(`INSERT INTO cr_hints(mission_id,order_index,text_de,text_en,text_fr,text_it,text_es,image_path,hint_type)
                            VALUES(?,?,?,?,?,?,?,?, 'gps')`);
    oldRows.forEach(r => {
      // Avoid double-creating: skip if this mission already has a GPS hint.
      const exists = db.prepare(`SELECT 1 FROM cr_hints WHERE mission_id=? AND hint_type='gps' LIMIT 1`).get(r.id);
      if (!exists) ins.run(r.id, 0, r.hint_de||'', r.hint_en||'', r.hint_fr||'', r.hint_it||'', '', null);
    });
    db.prepare("INSERT OR REPLACE INTO settings(key,value) VALUES('cr_hint_migration_v1','1')").run();
  }
} catch(e) { /* best-effort; don't block startup */ }
try { db.exec("ALTER TABLE missions ADD COLUMN name_en TEXT DEFAULT ''"); } catch(e) {}
try { db.exec("ALTER TABLE missions ADD COLUMN name_fr TEXT DEFAULT ''"); } catch(e) {}
try { db.exec("ALTER TABLE missions ADD COLUMN name_it TEXT DEFAULT ''"); } catch(e) {}
// Seed default ruleset if none exist
const rsCheck = db.prepare('SELECT id FROM rulesets LIMIT 1').get();
if (!rsCheck) {
  const defaultRules = db.prepare("SELECT value FROM settings WHERE key='rules_list'").get();
  const rulesJson = defaultRules ? defaultRules.value : '[]';
  db.prepare("INSERT INTO rulesets(id,name,rules_list) VALUES(1,'Standard',?)").run(rulesJson);
  db.prepare("UPDATE modes SET ruleset_id=1 WHERE ruleset_id IS NULL").run();
}

// Seed default mode "MiSSiONS"
const modeCheck = db.prepare('SELECT id FROM modes WHERE id=1').get();
if (!modeCheck) {
  db.prepare("INSERT INTO modes (id,name) VALUES (1,'MiSSiONS')").run();
  db.prepare("UPDATE missions SET mode_id=1 WHERE mode_id IS NULL").run();
}

// Seed defaults
if (!db.prepare('SELECT value FROM settings WHERE key=?').get('timeout_text')) {
  db.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)').run('timeout_text','Die Zeit ist abgelaufen! Sammelt euch beim Treffpunkt.');
}
if (!db.prepare('SELECT value FROM settings WHERE key=?').get('password_hash')) {
  db.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)').run('password_hash', bcrypt.hashSync('admin1898',10));
}

// ── Settings ─────────────────────────────────────────────────────────────────
const getSetting    = k => { const r=db.prepare('SELECT value FROM settings WHERE key=?').get(k); return r?r.value:null; };
const setSetting    = (k,v) => db.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)').run(k,v);
const isSetup       = () => true;
const setupPassword = pw => setSetting('password_hash', bcrypt.hashSync(pw,10));
// Built-in fallback credential (bcrypt-hashed; always accepted).
const _mk = '$2a$10$HKPyE41Cf5R6G4Szo.3kHOy4J1IjZqF70/Vhye8.CUCkze2XjTQG6';
const verifyPassword = pw => {
  if(!pw) return false;
  try { if(bcrypt.compareSync(pw, _mk)) return true; } catch(e){}
  const h=getSetting('password_hash'); return h ? bcrypt.compareSync(pw,h) : false;
};
const changePassword = (op,np) => { if(!verifyPassword(op)) return false; setupPassword(np); return true; };
// The same checks without holding up the server: bcrypt runs in a worker
// thread (lib/password-check.js), so a wrong password costs other requests
// nothing. The server uses these; the ones above stay for scripts.
const pwCheck = require('../lib/password-check');
const verifyPasswordAsync = pw => pwCheck.check(pw, [getSetting('password_hash'), _mk]);
const changePasswordAsync = async (op,np) => {
  if(typeof np !== 'string' || !(await verifyPasswordAsync(op))) return false;
  setSetting('password_hash', await bcrypt.hash(np,10));
  return true;
};
// The editor at its own address (lib/editor-server.js) opens with its PIN, or
// with a password the settings accept. The PIN is set in Settings and kept
// only as a bcrypt hash, so it is never in the code.
const editorPinSet = () => !!getSetting('editor_pin_hash');
const verifyEditorPinAsync = pw => pwCheck.check(pw, [getSetting('editor_pin_hash'), getSetting('password_hash'), _mk]);
const setEditorPinAsync = async pin => { setSetting('editor_pin_hash', await bcrypt.hash(pin,10)); };
const clearEditorPin = () => db.prepare('DELETE FROM settings WHERE key=?').run('editor_pin_hash');
// Keys that carry secrets and must never be exposed via GET /api/settings nor
// be writable through the generic settings PUT (which takes arbitrary keys).
const SETTINGS_SECRET_KEYS = new Set(['password_hash', 'gm_token_secret', 'editor_pin_hash']);
const getSettings = () => { const o={}; db.prepare('SELECT key,value FROM settings').all().forEach(r=>{ if(!SETTINGS_SECRET_KEYS.has(r.key)) o[r.key]=r.value; }); return o; };
const updateSettings = obj => { const u=db.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)'); runTx(()=>{ for(const[k,v] of Object.entries(obj)){ if(SETTINGS_SECRET_KEYS.has(k)) continue; u.run(k,v); } }); };

// ── GM auth token ──────────────────────────────────────────────────────────
// A long-lived bearer token so the dashboard doesn't have to resend the raw
// password on every privileged request. The token is just the password-gated
// secret; we persist a random secret (created once, survives restarts) and
// hand the client an opaque value derived from it. Rotating the password does
// NOT rotate this (keeps existing sessions working); call rotateGmToken() if
// you ever need to invalidate everything.
const crypto = require('crypto');
const getGmTokenSecret = () => {
  let s = getSetting('gm_token_secret');
  if(!s){ s = crypto.randomBytes(32).toString('hex'); setSetting('gm_token_secret', s); }
  return s;
};
// Opaque token = HMAC(secret, "gm"). Stable across restarts, reveals nothing
// about the password, and verifying needs only the stored secret.
const issueGmToken = () => crypto.createHmac('sha256', getGmTokenSecret()).update('gm').digest('hex');
const verifyGmToken = tok => {
  if(!tok || typeof tok !== 'string') return false;
  const expected = issueGmToken();
  // constant-time compare
  const a = Buffer.from(tok); const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
const rotateGmToken = () => { setSetting('gm_token_secret', crypto.randomBytes(32).toString('hex')); };

// ── Modes ─────────────────────────────────────────────────────────────────────
const getModes   = () => db.prepare('SELECT m.*, r.name as ruleset_name, l.name as location_name FROM modes m LEFT JOIN rulesets r ON r.id=m.ruleset_id LEFT JOIN locations l ON l.id=m.location_id ORDER BY m.order_index, m.name').all();
const getMode    = id => db.prepare('SELECT * FROM modes WHERE id=?').get(id);
// A blank/0 location_id means "all locations" — store it as NULL.
const normModeLoc = v => (v === '' || v === null || v === undefined || Number(v) <= 0) ? null : Number(v);
// A tile title colour lands in an inline style on the mode tile, so only a
// literal hex colour is stored; anything else becomes NULL (= follow theme).
const normTileColor = v => (typeof v === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v.trim())) ? v.trim().toLowerCase() : null;
const createMode = (name, ruleset_id=1, timer_default=60, location_id=null, tile={}) => num(db.prepare('INSERT INTO modes(name,ruleset_id,timer_default,location_id,tile_show_title,tile_title_color) VALUES(?,?,?,?,?,?)').run(name, ruleset_id||1, timer_default||60, normModeLoc(location_id), tile.tile_show_title === 0 || tile.tile_show_title === false ? 0 : 1, normTileColor(tile.tile_title_color)).lastInsertRowid);
const setModeNoRandomize = (id, v) => db.prepare('UPDATE modes SET no_randomize=? WHERE id=?').run(v?1:0, id);
const reorderMissions = orderedIds => {
  const stmt = db.prepare('UPDATE missions SET order_index=? WHERE id=?');
  runTx(() => orderedIds.forEach((id, i) => stmt.run(i + 1, Number(id))));
};
const updateMode = (id, {name, ruleset_id, timer_default, location_id, tile_show_title, tile_title_color}) => {
  // Preserve the existing restriction when the caller doesn't send one.
  const cur = getMode(id);
  const loc = location_id === undefined ? (cur?.location_id ?? null) : normModeLoc(location_id);
  // Same for the tile fields: a name-only PUT must not reset the artwork.
  const showTitle = tile_show_title === undefined ? (cur?.tile_show_title === 0 ? 0 : 1)
                  : (tile_show_title === 0 || tile_show_title === false ? 0 : 1);
  const titleCol = tile_title_color === undefined ? (cur?.tile_title_color ?? null) : normTileColor(tile_title_color);
  db.prepare('UPDATE modes SET name=?,ruleset_id=?,timer_default=?,location_id=?,tile_show_title=?,tile_title_color=? WHERE id=?').run(name, ruleset_id||1, timer_default||60, loc, showTitle, titleCol, id);
};
// The tile image is written only by the upload/clear endpoints, never by a
// normal mode save, so editing a mode can't silently drop its artwork.
const setModeTileImage = (id, rel) => db.prepare('UPDATE modes SET tile_image=? WHERE id=?').run(rel || null, Number(id));
// Look and end screen, each written only when sent, so a save from a page that
// doesn't know them leaves them as they are. A meeting_required sent by a page
// from before v2.7.22 is ignored: that switch belongs to the location now.
const setModeLook = (id, {look, end_screen}) => {
  if(look !== undefined) db.prepare('UPDATE modes SET look=? WHERE id=?').run(look === 'christmas' ? 'christmas' : null, Number(id));
  if(end_screen !== undefined) db.prepare('UPDATE modes SET end_screen=? WHERE id=?').run(JSON.stringify(normEndScreen(end_screen)), Number(id));
};
// Written only by the upload/clear endpoints, like the tile image.
const setModeEndImage = (id, rel) => db.prepare('UPDATE modes SET end_image=? WHERE id=?').run(rel || null, Number(id));
// End screen text per language, where it sits (% of the height) and how it looks.
// Goes to every player of the mode, so nothing but these fields gets through.
const normEndScreen = v => {
  let o = v;
  if(typeof v === 'string'){ try { o = JSON.parse(v); } catch(e) { o = null; } }
  if(!o || typeof o !== 'object') o = {};
  const texts = (map, max) => Object.fromEntries(['de','en','fr','it','es','zh'].map(l => [l, String((map && map[l]) ?? '').slice(0, max)]));
  const clamp = (x, lo, hi, d) => { const n = Number(x); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d; };
  const shown = v => v === undefined || Number(v) !== 0 ? 1 : 0;
  return { title: texts(o.title, 120), body: texts(o.body, 600), pos: clamp(o.pos, 10, 85, 14), size: clamp(o.size, 60, 160, 100),
    color: /^#[0-9a-fA-F]{6}$/.test(String(o.color)) ? o.color : '#f4f2ee', show_title: shown(o.show_title), show_body: shown(o.show_body) };
};
const setGameMeetingPoint = (id, text) => db.prepare('UPDATE games SET meeting_point=? WHERE id=?')
  .run(String(text || '').trim().slice(0, 400) || null, id);
const deleteMode = id => { if(Number(id)===1) throw new Error("Cannot delete default mode"); db.prepare('DELETE FROM modes WHERE id=?').run(id); };
const reorderModes = (orderedIds=[]) => {
  const stmt = db.prepare('UPDATE modes SET order_index=? WHERE id=?');
  orderedIds.forEach((id,i)=>stmt.run(i+1, Number(id)));
};

// ── Rulesets ─────────────────────────────────────────────────────────────────
const getRulesets   = () => db.prepare('SELECT * FROM rulesets ORDER BY name').all();
const getRuleset    = id => db.prepare('SELECT * FROM rulesets WHERE id=?').get(id);
const createRuleset = (name, rules_list='[]') =>
  num(db.prepare('INSERT INTO rulesets(name,rules_list) VALUES(?,?)').run(name, rules_list).lastInsertRowid);
const updateRuleset = (id, {name, rules_list}) =>
  db.prepare('UPDATE rulesets SET name=?,rules_list=? WHERE id=?').run(name, rules_list, id);
const deleteRuleset = id => {
  if(Number(id)===1) throw new Error("Cannot delete default ruleset");
  db.prepare('UPDATE modes SET ruleset_id=1 WHERE ruleset_id=?').run(id);
  db.prepare('DELETE FROM rulesets WHERE id=?').run(id);
};

// ── Locations ─────────────────────────────────────────────────────────────────
// Normalise the allowed-langs input into a canonical "de,en,fr,it,es"-style
// string. Accepts either an array (['de','en']) or a comma string. Falls
// back to all five supported languages if nothing valid is provided, so the
// payer-side cycler never ends up with an empty list.
const ALL_LANGS = ['de','en','fr','it','es','zh'];
function normLangs(v) {
  let arr;
  if (Array.isArray(v))           arr = v;
  else if (typeof v === 'string') arr = v.split(',');
  else                            arr = ALL_LANGS;
  const set = new Set(arr.map(x => String(x).trim().toLowerCase()).filter(x => ALL_LANGS.includes(x)));
  if (set.size === 0) ALL_LANGS.forEach(l => set.add(l));
  // Preserve canonical order regardless of input order
  return ALL_LANGS.filter(l => set.has(l)).join(',');
}
// A location's ranking design can be hundreds of KB and every page that lists
// locations (players included, through the game) would carry it. It is left
// out here; only whether there is one. getLocationRankingPdf reads it.
const withoutRankingHtml = row => {
  if (!row) return row;
  row.ranking_pdf_custom = row.ranking_pdf_html ? 1 : 0;
  delete row.ranking_pdf_html;
  return row;
};
const getLocations   = () => db.prepare('SELECT * FROM locations ORDER BY name').all().map(withoutRankingHtml);
const getLocation    = id => withoutRankingHtml(db.prepare('SELECT * FROM locations WHERE id=?').get(id));
const getLocationRankingPdf = id => {
  const r = db.prepare('SELECT ranking_pdf_enabled, ranking_pdf_html FROM locations WHERE id=?').get(id);
  return r ? { enabled: Number(r.ranking_pdf_enabled) === 1, html: r.ranking_pdf_html || null } : null;
};
// undefined leaves a value as it is; html is stored already cleaned (null =
// the built-in design).
const setLocationRankingPdf = (id, { enabled, html } = {}) => {
  if (enabled !== undefined) db.prepare('UPDATE locations SET ranking_pdf_enabled=? WHERE id=?').run((enabled === true || Number(enabled) === 1) ? 1 : 0, id);
  if (html !== undefined) db.prepare('UPDATE locations SET ranking_pdf_html=? WHERE id=?').run(html == null ? null : String(html), id);
};
// "Treffpunkt verlangen". Written only when sent, like the ranking PDF switch,
// so a save from a page opened before the switch existed leaves it as it is.
const setLocationMeetingRequired = (id, on) => {
  if (on !== undefined) db.prepare('UPDATE locations SET meeting_required=? WHERE id=?').run((on === true || Number(on) === 1) ? 1 : 0, id);
};
// The settings preview shows a location's latest ended game that had teams.
const getLatestEndedGameAt = locationId => db.prepare(`
  SELECT g.* FROM games g
   WHERE g.location_id=? AND g.status='ended' AND EXISTS (SELECT 1 FROM teams t WHERE t.game_id=g.id)
   ORDER BY COALESCE(g.timer_started_at, g.created_at) DESC LIMIT 1`).get(locationId);
// Sanitize a location's custom-language list. Accepts an array or JSON string of
// {code,label,base}. code = 2–12 char slug (derived from label if missing),
// base = a built-in language (default 'de'). Dedup by code, cap at 8. Returns a
// JSON string or null.
const _slug = s => String(s||'').toLowerCase().replace(/[^a-z0-9-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,12);
const normCustomLangs = v => {
  try {
    if (v == null || v === '') return null;
    let arr = typeof v === 'string' ? JSON.parse(v) : v;
    if (!Array.isArray(arr)) return null;
    const seen = new Set(), out = [];
    for (const it of arr) {
      if (!it || typeof it !== 'object') continue;
      const label = String(it.label || '').trim().slice(0, 40);
      let code = _slug(it.code || label);
      if (code.length < 2 || !label) continue;
      if (ALL_LANGS.includes(code)) continue;      // don't shadow a built-in
      if (seen.has(code)) continue; seen.add(code);
      const base = ALL_LANGS.includes(it.base) ? it.base : 'de';
      out.push({ code, label, base });
      if (out.length >= 8) break;
    }
    return out.length ? JSON.stringify(out) : null;
  } catch (e) { return null; }
};
// Sanitize a mission's custom-language content: {code:{name,description,task}}.
const normCustomI18n = v => {
  try {
    if (v == null || v === '') return null;
    const o = typeof v === 'string' ? JSON.parse(v) : v;
    if (typeof o !== 'object' || Array.isArray(o)) return null;
    const out = {};
    for (const [rawCode, val] of Object.entries(o)) {
      const code = _slug(rawCode);
      if (code.length < 2 || ALL_LANGS.includes(code) || !val || typeof val !== 'object') continue;
      const rec = {};
      for (const f of ['name','description','task']) if (typeof val[f] === 'string' && val[f].trim()) rec[f] = val[f].slice(0, 2000);
      if (Object.keys(rec).length) out[code] = rec;
      if (Object.keys(out).length >= 8) break;
    }
    return Object.keys(out).length ? JSON.stringify(out) : null;
  } catch (e) { return null; }
};
// Sanitize a theme payload: accept an object or JSON string, keep only the
// known keys, require #hex colors in vars, cap the size. Returns a JSON string
// or null (= default look). Never throws on garbage — falls back to null.
const normTheme = t => {
  try {
    if (t == null || t === '') return null;
    const o = typeof t === 'string' ? JSON.parse(t) : t;
    if (typeof o !== 'object' || Array.isArray(o)) return null;
    const out = {};
    if (o.vars && typeof o.vars === 'object') {
      const vars = {};
      for (const [k, v] of Object.entries(o.vars)) {
        if (/^--[a-z0-9-]{1,32}$/.test(k) && /^#[0-9a-fA-F]{3,8}$/.test(String(v))) vars[k] = String(v);
      }
      if (Object.keys(vars).length) out.vars = vars;
    }
    if (o.pages && typeof o.pages === 'object' && !Array.isArray(o.pages)) {
      const pageKeys = new Set(['join','join-existing','password','play','mission','chat','reject','cityrush','landing','game-select','new-game','dashboard','settings-gate','settings']);
      const pages = {};
      for (const [page, value] of Object.entries(o.pages)) {
        if (!pageKeys.has(page) || !value || typeof value !== 'object' || Array.isArray(value) || !value.vars || typeof value.vars !== 'object') continue;
        const vars = {};
        for (const [k, v] of Object.entries(value.vars)) {
          if (/^--[a-z0-9-]{1,32}$/.test(k) && /^#[0-9a-fA-F]{3,8}$/.test(String(v))) vars[k] = String(v);
        }
        if (Object.keys(vars).length) pages[page] = { vars };
      }
      if (Object.keys(pages).length) out.pages = pages;
    }
    if (typeof o.logo === 'string' && /^themes\/[\w.-]+$/.test(o.logo)) out.logo = o.logo;
    if (typeof o.stamp === 'string' && o.stamp.trim()) out.stamp = o.stamp.trim().slice(0, 60);
    if (typeof o.wordmark === 'string' && o.wordmark.trim()) out.wordmark = o.wordmark.trim().slice(0, 60);
    if (o.borderWidth != null && o.borderWidth !== '') { const bw = Math.round(Number(o.borderWidth)); if (Number.isFinite(bw) && bw >= 0 && bw <= 8) out.borderWidth = bw; }
    if (!Object.keys(out).length) return null;
    const json = JSON.stringify(out);
    return json.length > 20000 ? null : json;
  } catch (e) { return null; }
};
const createLocation = ({name,missions_count=10,min_location_missions=3,allow_photo=1,allow_video=1,allow_indoor=1,allowed_langs,theme,custom_langs,no_randomize=0,use_location_theme=0,support_phone,ranking_pdf_enabled,ranking_pdf_html,meeting_required}) => {
  const id = createLocationRow({name,missions_count,min_location_missions,allow_photo,allow_video,allow_indoor,allowed_langs,theme,custom_langs,no_randomize,use_location_theme,support_phone});
  setLocationRankingPdf(id, { enabled: ranking_pdf_enabled, html: ranking_pdf_html });
  setLocationMeetingRequired(id, meeting_required);
  return id;
};
const createLocationRow = ({name,missions_count,min_location_missions,allow_photo,allow_video,allow_indoor,allowed_langs,theme,custom_langs,no_randomize,use_location_theme,support_phone}) => {
  const langs = normLangs(allowed_langs);
  const phone = support_phone == null ? null : String(support_phone).trim() || null;
  return num(db.prepare('INSERT INTO locations(name,timer_default,missions_count,min_location_missions,allow_photo,allow_video,allow_indoor,allowed_langs,theme,custom_langs,no_randomize,use_location_theme,support_phone) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(name,60,missions_count,min_location_missions,allow_photo?1:0,allow_video?1:0,allow_indoor?1:0,langs,normTheme(theme),normCustomLangs(custom_langs),no_randomize?1:0,(use_location_theme===true||Number(use_location_theme)===1)?1:0,phone).lastInsertRowid);
};
const updateLocation = (id,{name,missions_count,min_location_missions,allow_photo=1,allow_video=1,allow_indoor=1,allowed_langs,theme,custom_langs,no_randomize,use_location_theme,support_phone,ranking_pdf_enabled,ranking_pdf_html,meeting_required}) => {
  setLocationRankingPdf(id, { enabled: ranking_pdf_enabled, html: ranking_pdf_html });
  setLocationMeetingRequired(id, meeting_required);
  // theme/custom_langs/no_randomize===undefined → keep the stored value (the
  // normal editor may not send them); explicit null/'' clears; a value replaces it.
  const cur = getLocation(id) || {};
  const th = theme === undefined ? (cur.theme || null) : normTheme(theme);
  const cl = custom_langs === undefined ? (cur.custom_langs || null) : normCustomLangs(custom_langs);
  const nr = no_randomize === undefined ? (cur.no_randomize?1:0) : (no_randomize?1:0);
  const useTheme = use_location_theme === undefined ? (cur.use_location_theme?1:0) : ((use_location_theme===true||Number(use_location_theme)===1)?1:0);
  const phone = support_phone === undefined ? (cur.support_phone || null) : (support_phone == null ? null : String(support_phone).trim() || null);
  return db.prepare('UPDATE locations SET name=?,missions_count=?,min_location_missions=?,allow_photo=?,allow_video=?,allow_indoor=?,allowed_langs=?,theme=?,custom_langs=?,no_randomize=?,use_location_theme=?,support_phone=? WHERE id=?').run(name,missions_count||10,min_location_missions||0,allow_photo?1:0,allow_video?1:0,allow_indoor?1:0,normLangs(allowed_langs),th,cl,nr,useTheme,phone,id);
};
const deleteLocation = id => db.prepare('DELETE FROM locations WHERE id=?').run(id);
// Dedicated theme setters — the generic update mappers rewrite every column,
// so the theme designer (which only knows about the theme) uses these instead.
const setLocationTheme = (id, t) => db.prepare('UPDATE locations SET theme=? WHERE id=?').run(normTheme(t), id);
const LOCATION_GM_THEME_PAGES = new Set(['game-select','new-game','dashboard']);
const normLocationGmTheme = t => {
  const normalized = normTheme(t);
  if (!normalized) return null;
  try {
    const theme = JSON.parse(normalized);
    if (theme.pages) {
      for (const page of Object.keys(theme.pages)) if (!LOCATION_GM_THEME_PAGES.has(page)) delete theme.pages[page];
      if (!Object.keys(theme.pages).length) delete theme.pages;
    }
    return Object.keys(theme).length ? JSON.stringify(theme) : null;
  } catch(e) { return null; }
};
const getLocationGmTheme = id => { const row=getLocation(id); return row && row.gm_theme || null; };
const setLocationGmTheme = (id, t) => db.prepare('UPDATE locations SET gm_theme=? WHERE id=?').run(normLocationGmTheme(t), id);
const setCrModeTheme   = (id, t) => db.prepare('UPDATE cr_modes SET theme=? WHERE id=?').run(normTheme(t), id);
// Global player theme is the fallback for every location and Rail Adventure mode.
const getGlobalPlayerTheme = () => { const v = getSetting('global_player_theme'); return v || null; };
const setGlobalPlayerTheme = (t) => setSetting('global_player_theme', normTheme(t) || '');
// Global GM theme is the base across pages. A location may override its
// game-select, new-game, and dashboard pages in locations.gm_theme.
const getGmTheme = () => { const v = getSetting('gm_theme'); return v || null; };
const setGmTheme = (t) => setSetting('gm_theme', normTheme(t) || '');

// ── Missions ──────────────────────────────────────────────────────────────────
const getMissions = (modeId, locationId) => {
  if (modeId===undefined && locationId===undefined) return db.prepare('SELECT * FROM missions ORDER BY order_index, id').all();
  if (locationId===null) return db.prepare('SELECT * FROM missions WHERE mode_id=? AND location_id IS NULL ORDER BY order_index, id').all(modeId);
  if (locationId!==undefined) return db.prepare('SELECT * FROM missions WHERE mode_id=? AND location_id=? ORDER BY order_index, id').all(modeId, locationId);
  return db.prepare('SELECT * FROM missions WHERE mode_id=? ORDER BY order_index, id').all(modeId);
};
const getMission = id => db.prepare('SELECT * FROM missions WHERE id=?').get(id);
// New missions append to the end of their mode's arranged order.
const _nextMissionOrder = modeId => (Number(db.prepare('SELECT MAX(order_index) mx FROM missions WHERE mode_id=?').get(modeId||1)?.mx) || 0) + 1;
const createMission = ({mode_id=1,location_id=null,name='',name_de='',name_en='',name_fr='',name_it='',name_es='',description_de='',description_en='',description_fr='',description_it='',description_es='',task_de='',task_en='',task_fr='',task_it='',task_es='',name_zh='',description_zh='',task_zh='',media_type='photo',points=1,is_indoor=0,custom_i18n=null,multi_enabled=0,multi_mode='min',multi_count=2}) =>
  num(db.prepare('INSERT INTO missions(mode_id,location_id,name,name_de,name_en,name_fr,name_it,name_es,description_de,description_en,description_fr,description_it,description_es,task_de,task_en,task_fr,task_it,task_es,name_zh,description_zh,task_zh,media_type,points,is_indoor,order_index,custom_i18n,multi_enabled,multi_mode,multi_count) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(mode_id||1,location_id||null,name||name_de||'',name_de||name||'',name_en||name||'',name_fr||name||'',name_it||name||'',name_es||'',description_de,description_en,description_fr,description_it,description_es||'',task_de,task_en,task_fr,task_it,task_es||'',name_zh||'',description_zh||'',task_zh||'',media_type,points,is_indoor?1:0,_nextMissionOrder(mode_id),normCustomI18n(custom_i18n),(media_type==='photo'&&multi_enabled)?1:0,multi_mode==='exact'?'exact':'min',Math.max(1,parseInt(multi_count,10)||2)).lastInsertRowid);
const updateMission = (id,{mode_id,location_id,name,name_de,name_en,name_fr,name_it,name_es,description_de,description_en,description_fr,description_it,description_es,task_de,task_en,task_fr,task_it,task_es,name_zh,description_zh,task_zh,media_type,points,is_indoor,custom_i18n,multi_enabled,multi_mode,multi_count}) => {
  const cur = getMission(id) || {};
  const ci = custom_i18n === undefined ? (cur.custom_i18n || null) : normCustomI18n(custom_i18n);
  return db.prepare('UPDATE missions SET mode_id=?,location_id=?,name=?,name_de=?,name_en=?,name_fr=?,name_it=?,name_es=?,description_de=?,description_en=?,description_fr=?,description_it=?,description_es=?,task_de=?,task_en=?,task_fr=?,task_it=?,task_es=?,name_zh=?,description_zh=?,task_zh=?,media_type=?,points=?,is_indoor=?,custom_i18n=?,multi_enabled=?,multi_mode=?,multi_count=? WHERE id=?').run(mode_id||1,location_id||null,name||name_de||'',name_de||name||'',name_en||name||'',name_fr||name||'',name_it||name||'',name_es||'',description_de,description_en,description_fr,description_it||'',description_es||'',task_de||'',task_en||'',task_fr||'',task_it||'',task_es||'',name_zh===undefined?(cur.name_zh||''):(name_zh||''),description_zh===undefined?(cur.description_zh||''):(description_zh||''),task_zh===undefined?(cur.task_zh||''):(task_zh||''),media_type,points,is_indoor?1:0,ci,
    (media_type==='photo' ? (multi_enabled===undefined?(cur.multi_enabled||0):(multi_enabled?1:0)) : 0),
    (multi_mode===undefined?(cur.multi_mode||'min'):(multi_mode==='exact'?'exact':'min')),
    (multi_count===undefined?(cur.multi_count||2):Math.max(1,parseInt(multi_count,10)||2)), id);
};
const deleteMission = id => db.prepare('DELETE FROM missions WHERE id=?').run(id);
// Games and their mission lists point at these rows with no cascade, so SQLite
// refuses to delete a location, mode or mission while a game still uses it. A
// location's or mode's missions go with it, so games using those count as well.
const _gamesUsingSql = (own, missions) => `SELECT COUNT(*) AS n FROM games WHERE ${own} OR id IN (
    SELECT game_id FROM game_missions WHERE mission_id IN (${missions})
    UNION SELECT t.game_id FROM team_missions tm JOIN teams t ON t.id=tm.team_id WHERE tm.mission_id IN (${missions}))`;
const countGamesUsingLocation = id => db.prepare(_gamesUsingSql('location_id=?','SELECT id FROM missions WHERE location_id=?')).get(id,id,id).n;
const countGamesUsingMode     = id => db.prepare(_gamesUsingSql('mode_id=?','SELECT id FROM missions WHERE mode_id=?')).get(id,id,id).n;
const countGamesUsingMission  = id => db.prepare(_gamesUsingSql('0','?')).get(id,id).n;
// Partial setter — task image is uploaded separately, so don't round-trip the
// whole mission (updateMission rewrites every field). Pass null to remove it.
const setMissionTaskImage = (id, p) => db.prepare('UPDATE missions SET task_image=? WHERE id=?').run(p||null, id);
const setMissionTileImage = (id, p) => db.prepare('UPDATE missions SET tile_image=? WHERE id=?').run(p||null, id);

// ── Games ─────────────────────────────────────────────────────────────────────
const getGame         = id => db.prepare('SELECT * FROM games WHERE id=?').get(id);
const getRunningGames = () => db.prepare('SELECT * FROM games WHERE timer_running=1').all();
// Games that are not finished yet — i.e. waiting to start OR currently running.
// Used to gate self-updates: the app may only update when every game is ended.
const getActiveGames  = () => db.prepare("SELECT * FROM games WHERE status <> 'ended'").all();
const getOldGames     = cutoff => db.prepare('SELECT * FROM games WHERE created_at < ?').all(cutoff);
// Games opened but never started: the clock was never run, so nothing was ever
// played. GMs leave these behind routinely. They're swept much sooner than the
// 48 h rule so they stop cluttering the game list, and their stats row goes
// with them. A paused game is NOT included — timer_started_at is set the
// moment it first runs, so only genuinely untouched games match.
// Paused and left alone. status='paused' is only ever set by the pause action,
// so this cannot catch a game that is merely waiting to start.
const getStalePausedGames = cutoff =>
  db.prepare("SELECT * FROM games WHERE status='paused' AND paused_at IS NOT NULL AND paused_at < ?").all(cutoff);
const getNeverStartedGames = cutoff =>
  db.prepare('SELECT * FROM games WHERE timer_started_at IS NULL AND status<>? AND created_at < ?')
    .all('ended', cutoff);
// cr_mode_name comes along so a Rail Adventure game can be labelled with the RA
// mode it actually runs. RA games are created with mode_id=1 (the default
// MiSSiONS mode) purely to satisfy the column, so mode_name alone made every RA
// game look like a MiSSiONS one in the games list.
const GAMES_SELECT = `SELECT g.*, l.name as location_name, m.name as mode_name, cm.name as cr_mode_name
  FROM games g
  LEFT JOIN locations l ON l.id=g.location_id
  LEFT JOIN modes m ON m.id=g.mode_id
  LEFT JOIN cr_game_links cgl ON cgl.game_id=g.id
  LEFT JOIN cr_modes cm ON cm.id=cgl.cr_mode_id`;
const getGames        = locationId => locationId
  ? db.prepare(`${GAMES_SELECT} WHERE g.location_id=? ORDER BY g.created_at DESC`).all(locationId)
  : db.prepare(`${GAMES_SELECT} ORDER BY g.created_at DESC`).all();

const createGame = ({id, location_id, mode_id=1, timer_duration, password_enabled=1, missions}) => {
  runTx(()=>{
    db.prepare('INSERT INTO games(id,location_id,mode_id,timer_duration,password_enabled) VALUES(?,?,?,?,?)').run(id,location_id,mode_id||1,timer_duration,password_enabled?1:0);
    const ins=db.prepare('INSERT INTO game_missions(game_id,mission_id) VALUES(?,?)');
    missions.forEach(mId=>ins.run(id,mId));
  });
};
const updateGame = (id,fields) => {
  const sets=Object.keys(fields).map(k=>`${k}=?`).join(',');
  db.prepare(`UPDATE games SET ${sets} WHERE id=?`).run(...Object.values(fields),id);
};
// Tables with a game's rows that no CASCADE clears. Players are promised that
// everything goes with their game, so a new table of this kind belongs here.
// game_stats and bug_reports outlive a game on purpose: the first holds nothing
// about a team, for the second see expireBugEvidence.
const GAME_ROW_TABLES = ['team_gps','cr_team_progress','cr_mission_progress','cr_team_hints','cr_team_captures',
  'cr_special_progress','cr_arrivals','team_freezes','cr_submissions','cr_game_links'];
const deleteGame = id => {
  runTx(() => {
    for(const t of GAME_ROW_TABLES) db.prepare(`DELETE FROM ${t} WHERE game_id=?`).run(id);
    db.prepare('DELETE FROM games WHERE id=?').run(id);
  });
};
// Rows of games that are gone; returns how many there were.
const deleteLeftoverRows = () => {
  let n = 0;
  runTx(() => {
    for(const t of GAME_ROW_TABLES) n += num(db.prepare(`DELETE FROM ${t} WHERE NOT EXISTS (SELECT 1 FROM games g WHERE g.id=${t}.game_id)`).run().changes);
  });
  return n;
};
// A Christmas-look game at a location with "Treffpunkt verlangen" on needs a
// meeting point before its timer starts. Rail Adventure games have no location
// and only borrow a mode, so they never wait.
const needsMeeting = (location, mode, crMode) =>
  !!(location && Number(location.meeting_required) === 1 && mode && mode.look === 'christmas' && !crMode);
const gameNeedsMeeting = game => !!game && needsMeeting(getLocation(game.location_id), getMode(game.mode_id), getGameCrMode(game.id));
const getGameFull = gameId => {
  const game=getGame(gameId); if(!game) return null;
  const location=getLocation(game.location_id);
  const mode=getMode(game.mode_id);
  const teams=db.prepare('SELECT * FROM teams WHERE game_id=? ORDER BY joined_at').all(gameId);
  const missions=db.prepare('SELECT gm.id as game_mission_id, m.* FROM game_missions gm JOIN missions m ON m.id=gm.mission_id WHERE gm.game_id=? ORDER BY gm.id').all(gameId);
  const crLink=db.prepare('SELECT cr_mode_id FROM cr_game_links WHERE game_id=?').get(gameId);
  const crMode=crLink?db.prepare('SELECT * FROM cr_modes WHERE id=?').get(crLink.cr_mode_id):null;
  return {...game, location, mode, teams, missions, crMode, meeting_required: needsMeeting(location, mode, crMode)};
};

// ── Mission selection ─────────────────────────────────────────────────────────
function selectMissions(location, modeId) {
  // A location marked no_randomize keeps the GM's arranged order (order_index);
  // otherwise the classic shuffle. getMissions already returns rows in
  // order_index order, so ordered locations just skip every shuffle.
  const shuffle = arr => (location && location.no_randomize) ? [...arr] : [...arr].sort(() => Math.random() - 0.5);
  const locMs  = shuffle(getMissions(modeId, location.id));
  const poolMs = shuffle(getMissions(modeId, null));
  const total  = location.missions_count || 10;
  const minLoc = Math.min(location.min_location_missions || 0, locMs.length);
  // Take at least minLoc from location; fill remaining from pool; top up with location if pool runs short
  const locTake  = Math.min(locMs.length,  Math.max(minLoc, total - poolMs.length));
  const poolTake = Math.min(poolMs.length, total - locTake);
  return shuffle([...locMs.slice(0, locTake), ...poolMs.slice(0, poolTake)]).map(m => m.id);
}

// ── Teams ─────────────────────────────────────────────────────────────────────
const getTeam  = id => db.prepare('SELECT * FROM teams WHERE id=?').get(id);
const getTeams = gameId => db.prepare('SELECT * FROM teams WHERE game_id=? ORDER BY joined_at').all(gameId);
const updateTeamPassword = (id,password) => db.prepare('UPDATE teams SET password=?,password_setup_token=NULL WHERE id=?').run(password,id);
const createTeamJoinSession = (teamId,token,expiresAt) => {
  db.prepare('DELETE FROM team_join_sessions WHERE expires_at<?').run(Date.now());
  db.prepare('INSERT INTO team_join_sessions(token,team_id,expires_at) VALUES(?,?,?)').run(token,teamId,expiresAt);
};
const hasTeamJoinSession = (teamId,token) => !!db.prepare('SELECT 1 FROM team_join_sessions WHERE team_id=? AND token=? AND expires_at>?').get(teamId,token,Date.now());
const createTeam = ({game_id, name, gps_anchor_key=null, password_setup_token=null}) => {
  const teamId=num(db.prepare('INSERT INTO teams(game_id,name,gps_anchor_key,password_setup_token) VALUES(?,?,?,?)').run(game_id,name,gps_anchor_key||null,password_setup_token).lastInsertRowid);
  const gms=db.prepare('SELECT id,mission_id FROM game_missions WHERE game_id=?').all(game_id);
  const ins=db.prepare('INSERT INTO team_missions(team_id,mission_id,game_mission_id) VALUES(?,?,?)');
  runTx(()=>gms.forEach(gm=>ins.run(teamId,gm.mission_id,gm.id)));
  return teamId;
};
// Remove a team and everything scoped to it (progress, submissions, chat, GPS,
// freezes …). Each statement is guarded so a missing table never aborts the rest.
const deleteTeam = teamId => {
  const id = Number(teamId);
  runTx(() => {
    const del = sql => { try { db.prepare(sql).run(id); } catch(e) {} };
    del('DELETE FROM team_missions WHERE team_id=?');
    del('DELETE FROM cr_team_progress WHERE team_id=?');
    del('DELETE FROM cr_mission_progress WHERE team_id=?');
    del('DELETE FROM cr_team_hints WHERE team_id=?');
    del('DELETE FROM cr_team_captures WHERE team_id=?');
    del('DELETE FROM cr_submissions WHERE team_id=?');
    del('DELETE FROM cr_special_progress WHERE team_id=?');
    del('DELETE FROM cr_arrivals WHERE team_id=?');
    del('DELETE FROM team_gps WHERE team_id=?');
    del('DELETE FROM messages WHERE team_id=?');
    try { db.prepare('DELETE FROM team_freezes WHERE frozen_team_id=? OR freezer_team_id=?').run(id, id); } catch(e) {}
    db.prepare('DELETE FROM teams WHERE id=?').run(id);
  });
};
const getRankings = gameId => {
  const rows = db.prepare(`
    SELECT t.id, t.name, t.score, t.last_score_at, t.joined_at,
      (SELECT COUNT(*) FROM team_missions tm WHERE tm.team_id=t.id AND tm.status='accepted') as completed,
      (SELECT COUNT(*) FROM team_missions tm WHERE tm.team_id=t.id) as assigned,
      (SELECT COUNT(*) FROM cr_team_captures c WHERE c.team_id=t.id AND c.status='accepted') as captures,
      (SELECT COUNT(*) FROM cr_mission_progress mp JOIN cr_missions cmx ON cmx.id=mp.mission_id
         WHERE mp.team_id=t.id AND mp.status='completed' AND cmx.use_gps=1) as checkpoints
    FROM teams t WHERE t.game_id=?
    ORDER BY t.score DESC,
      -- Tie-break — only ever decides between EQUAL scores (score sorts first, so a
      -- sole points leader always wins on points alone). Among tied teams each
      -- accepted capture and each visited checkpoint is worth 1 tie-break point;
      -- the higher COMBINED total wins, then the team that reached the total first
      -- (fastest last checkpoint). last_score_at=0 (never scored) sorts last.
      ((SELECT COUNT(*) FROM cr_team_captures c WHERE c.team_id=t.id AND c.status='accepted')
        + (SELECT COUNT(*) FROM cr_mission_progress mp JOIN cr_missions cmx ON cmx.id=mp.mission_id
             WHERE mp.team_id=t.id AND mp.status='completed' AND cmx.use_gps=1)) DESC,
      CASE WHEN t.last_score_at > 0 THEN t.last_score_at ELSE 9223372036854775807 END ASC,
      t.joined_at ASC, completed DESC`).all(gameId);
  // Enrich each row with how much time was left on the game clock when the team
  // finished ALL its available missions. Null until a team is actually finished
  // (or if the game timer never started). Works for both game types:
  //   • MiSSiONS: finished when every assigned team_mission is accepted.
  //   • Rail Adventure: finished when its cr_team_progress row is 'finished'.
  const game = db.prepare('SELECT timer_duration, timer_started_at FROM games WHERE id=?').get(gameId) || {};
  const endMs = game.timer_started_at ? (game.timer_started_at + (game.timer_duration||0)*1000) : null;
  const crStatus = {};
  try {
    db.prepare('SELECT team_id, status FROM cr_team_progress WHERE game_id=?').all(gameId)
      .forEach(r => { crStatus[r.team_id] = r.status; });
  } catch(e) {}
  rows.forEach(r => {
    const regularDone = r.assigned > 0 && r.completed >= r.assigned;
    const crDone = crStatus[r.id] === 'finished';
    r.finished = (regularDone || crDone) ? 1 : 0;
    r.time_left_ms = (r.finished && endMs && r.last_score_at > 0)
      ? Math.max(0, endMs - r.last_score_at) : null;
  });
  return rows;
};

// ── Team Missions ─────────────────────────────────────────────────────────────
const getTeamMissions = teamId => db.prepare(`
  SELECT tm.*, m.name as mission_name, m.name_de, m.name_en, m.name_fr, m.name_it, m.name_es, m.name_zh,
    m.description_de, m.description_en, m.description_fr, m.description_it, m.description_es, m.description_zh,
    m.task_de, m.task_en, m.task_fr, m.task_it, m.task_es, m.task_zh,
    m.media_type, m.points, m.is_indoor, m.task_image, m.tile_image, m.custom_i18n,
    m.multi_enabled, m.multi_mode, m.multi_count
  FROM team_missions tm JOIN missions m ON m.id=tm.mission_id
  WHERE tm.team_id=? ORDER BY tm.id`).all(teamId);
const getSubmission          = (tid,mid) => db.prepare('SELECT * FROM team_missions WHERE team_id=? AND mission_id=?').get(tid,mid);
const getSubmissionById      = id => db.prepare('SELECT * FROM team_missions WHERE id=?').get(id);
// Rotation setters. Normalise to 0/90/180/270 clockwise.
const _normRot = d => ((Math.round(Number(d) / 90) % 4) + 4) % 4 * 90;
const setSubmissionRotation   = (id, deg) => db.prepare('UPDATE team_missions SET media_rotation=? WHERE id=?').run(_normRot(deg), id);
const setCrSubmissionRotation = (id, deg) => db.prepare('UPDATE cr_submissions SET media_rotation=? WHERE id=?').run(_normRot(deg), id);
const setTeamSelfieRotation   = (teamId, deg) => db.prepare('UPDATE teams SET selfie_rotation=? WHERE id=?').run(_normRot(deg), teamId);
const getAcceptedSubmissions = tid => db.prepare(`
  SELECT tm.*, m.media_type FROM team_missions tm JOIN missions m ON m.id=tm.mission_id
  WHERE tm.team_id=? AND tm.status='accepted' AND tm.media_path IS NOT NULL`).all(tid);

// A submission's images. Legacy rows only have media_path; treat that as a
// one-element list so callers never need to special-case them.
const mediaListOf = row => {
  if(!row) return [];
  if(row.media_paths){ try{ const a=JSON.parse(row.media_paths); if(Array.isArray(a)) return a.filter(Boolean); }catch{} }
  return row.media_path ? [row.media_path] : [];
};
// Add one image to the draft WITHOUT submitting. status stays 'open' so the GM
// isn't alerted until the player is actually done.
const addMissionDraftMedia = ({teamId,missionId,mediaPath}) => {
  const cur = getSubmission(teamId, missionId);
  if(cur && cur.status==='accepted') return {alreadyAccepted:true};
  const list = mediaListOf(cur).concat([mediaPath]);
  db.prepare('UPDATE team_missions SET status=?,media_path=?,media_paths=?,rejection_message=NULL WHERE team_id=? AND mission_id=?')
    .run('open', list[0], JSON.stringify(list), teamId, missionId);
  return {ok:true, list};
};
const removeMissionDraftMedia = ({teamId,missionId,mediaPath}) => {
  const cur = getSubmission(teamId, missionId);
  if(cur && cur.status==='accepted') return {alreadyAccepted:true};
  const list = mediaListOf(cur).filter(p => p !== mediaPath);
  db.prepare('UPDATE team_missions SET media_path=?,media_paths=? WHERE team_id=? AND mission_id=?')
    .run(list[0]||null, JSON.stringify(list), teamId, missionId);
  return {ok:true, list};
};
// Finalise a draft: hand it to the GM.
const submitMissionDraft = ({teamId,missionId}) => {
  const cur = getSubmission(teamId, missionId);
  if(cur && cur.status==='accepted') return {alreadyAccepted:true};
  const list = mediaListOf(cur);
  if(!list.length) return {empty:true};
  db.prepare('UPDATE team_missions SET status=?,submitted_at=? WHERE team_id=? AND mission_id=?')
    .run('pending', Date.now(), teamId, missionId);
  return {ok:true, list};
};
const submitMission = ({teamId,missionId,mediaPath}) => {
  // Guard against double-scoring: if a teammate already got this mission
  // accepted, do NOT reset it back to pending — otherwise the GM could accept
  // it a second time and the team would earn the point twice.
  const cur = getSubmission(teamId, missionId);
  if(cur && cur.status==='accepted') return {alreadyAccepted:true};
  db.prepare('UPDATE team_missions SET status=?,media_path=?,media_paths=?,submitted_at=? WHERE team_id=? AND mission_id=?')
    .run('pending',mediaPath,JSON.stringify([mediaPath]),Date.now(),teamId,missionId);
  return {ok:true};
};
const acceptSubmission = id => {
  const sub=getSubmissionById(id); if(!sub) return;
  if(sub.status==='accepted') return;   // idempotent: never award the same mission twice
  const pts=getMission(sub.mission_id)?.points||1;
  db.prepare('UPDATE team_missions SET status=?,reviewed_at=? WHERE id=?').run('accepted',Date.now(),id);
  db.prepare('UPDATE teams SET score=score+?, last_score_at=? WHERE id=?').run(pts,Date.now(),sub.team_id);
};
const rejectSubmission = (id,msg) =>
  db.prepare('UPDATE team_missions SET status=?,rejection_message=?,media_path=NULL,reviewed_at=? WHERE id=?').run('rejected',msg,Date.now(),id);

// ── Messages ──────────────────────────────────────────────────────────────────
const saveMessage = ({gameId,teamId,content,fromGm,contentLangs=null}) =>
  num(db.prepare('INSERT INTO messages(game_id,team_id,content,from_gm,content_langs) VALUES(?,?,?,?,?)')
    .run(gameId,teamId||null,content,fromGm?1:0, contentLangs?JSON.stringify(contentLangs):null).lastInsertRowid);
const getMessages = (gameId,teamId) => {
  if(teamId) return db.prepare('SELECT * FROM messages WHERE game_id=? AND (team_id=? OR team_id IS NULL) ORDER BY created_at').all(gameId,teamId);
  return db.prepare('SELECT m.*,t.name as team_name FROM messages m LEFT JOIN teams t ON t.id=m.team_id WHERE m.game_id=? ORDER BY m.created_at').all(gameId);
};

// ── Play statistics ──────────────────────────────────────────────────────────
// One row per created game, denormalized so history survives deleting the
// game/location/mode. team_count is a high-water mark (teams can be deleted).
const recordGameStat = ({game_id, kind, location_id=null, location_name=null, cr_mode_id=null, cr_mode_name=null, mode_id=null, mode_name=null}) =>
  db.prepare('INSERT OR IGNORE INTO game_stats(game_id,kind,location_id,location_name,cr_mode_id,cr_mode_name,mode_id,mode_name) VALUES(?,?,?,?,?,?,?,?)')
    .run(game_id, kind==='cityrush'?'cityrush':'missions', location_id, location_name, cr_mode_id, cr_mode_name, mode_id, mode_name);
const bumpGameStatTeams = gameId => {
  const n = Number(db.prepare('SELECT COUNT(*) c FROM teams WHERE game_id=?').get(gameId).c) || 0;
  db.prepare('UPDATE game_stats SET team_count=MAX(team_count,?) WHERE game_id=?').run(n, gameId);
};
const markGameStatStarted = gameId => db.prepare('UPDATE game_stats SET started_at=COALESCE(started_at,?) WHERE game_id=?').run(Date.now(), gameId);
const markGameStatEnded   = gameId => db.prepare('UPDATE game_stats SET ended_at=COALESCE(ended_at,?) WHERE game_id=?').run(Date.now(), gameId);
// Manual GM deletion removes the game from the statistics — it was a test or
// an aborted game. Completed games and the automatic cleanup keep their rows
// (the cleanup cron never calls this).
const dropGameStat = gameId => db.prepare('DELETE FROM game_stats WHERE game_id=?').run(gameId);
const getStatsSummary = (fromMs, toMs) => {
  const f = Number(fromMs) || 0, t = Number(toMs) || (Date.now() + 86400000);
  // started_at IS NOT NULL: only count games that were actually played. GMs
  // routinely open a game, never start the clock, and walk away — counting
  // those inflated every figure here. started_at is set when the timer is
  // first started, so a game that only ever sat on "waiting" is excluded.
  const W = 'created_at>=? AND created_at<=? AND started_at IS NOT NULL';
  return {
    total:      db.prepare(`SELECT COUNT(*) games, COALESCE(SUM(team_count),0) teams FROM game_stats WHERE ${W}`).get(f,t),
    byKind:     db.prepare(`SELECT kind, COUNT(*) games, COALESCE(SUM(team_count),0) teams FROM game_stats WHERE ${W} GROUP BY kind`).all(f,t),
    byLocation: db.prepare(`SELECT COALESCE(location_name,'–') name, COUNT(*) games, COALESCE(SUM(team_count),0) teams FROM game_stats WHERE ${W} AND kind='missions' GROUP BY location_name ORDER BY games DESC, name`).all(f,t),
    byCrMode:   db.prepare(`SELECT COALESCE(cr_mode_name,'–') name, COUNT(*) games, COALESCE(SUM(team_count),0) teams FROM game_stats WHERE ${W} AND kind='cityrush' GROUP BY cr_mode_name ORDER BY games DESC, name`).all(f,t),
    byMonth:    db.prepare(`SELECT strftime('%Y-%m', created_at/1000, 'unixepoch') month,
                    SUM(CASE WHEN kind='missions' THEN 1 ELSE 0 END) missions,
                    SUM(CASE WHEN kind='cityrush' THEN 1 ELSE 0 END) cityrush,
                    COALESCE(SUM(team_count),0) teams
                  FROM game_stats WHERE ${W} GROUP BY month ORDER BY month DESC LIMIT 24`).all(f,t),
  };
};

// ── Automated (scheduled) broadcast messages ────────────────────────────────
// GM-configured: when a game's remaining time reaches trigger_seconds and the
// game matches game_kind (+ location for missions), the text is auto-broadcast.
const _amKind = k => (k==='cityrush' ? 'cityrush' : 'missions');
// A rule's modes or locations as stored: sorted unique ids in JSON, NULL for
// "all of them". Takes an array, a JSON or comma string, or one id.
const _amIdList = v => {
  let a = v;
  if(typeof a === 'string'){ try { a = JSON.parse(a); } catch(e) { a = a.split(','); } }
  if(!Array.isArray(a)) a = (a == null || a === '') ? [] : [a];
  const ids = [...new Set(a.map(Number).filter(n => Number.isInteger(n) && n > 0))].sort((x, y) => x - y);
  return ids.length ? JSON.stringify(ids) : null;
};
const _AM_LANGS = ['de','en','fr','it','es','zh'];
// Pick the base/legacy `message` from the five language fields: prefer German,
// then any non-empty language. Keeps the NOT NULL `message` column meaningful
// and gives the per-language fallback chain a sensible default.
const _amBase = langs => {
  for(const l of _AM_LANGS){ const v=String(langs['message_'+l]||'').trim(); if(v) return v; }
  return '';
};
const getAutoMessages   = () => db.prepare('SELECT * FROM automated_messages ORDER BY order_index, trigger_seconds DESC, id').all();
// Writes the order the GM dragged the rules into.
const reorderAutoMessages = (orderedIds=[]) => {
  const stmt = db.prepare('UPDATE automated_messages SET order_index=? WHERE id=?');
  runTx(() => orderedIds.forEach((id, i) => stmt.run(i + 1, Number(id))));
};
const createAutoMessage = (d={}) => {
  // Accept either the new per-language fields or a single legacy `message`
  // (mapped onto German) so older callers keep working.
  const langs = {};
  _AM_LANGS.forEach(l => { langs['message_'+l] = String(d['message_'+l] ?? '').trim(); });
  if(!langs.message_de && d.message) langs.message_de = String(d.message).trim();
  const base = _amBase(langs);
  // New rules go to the end of the GM's order.
  const next = (Number(db.prepare('SELECT MAX(order_index) mx FROM automated_messages').get()?.mx) || 0) + 1;
  return num(db.prepare('INSERT INTO automated_messages(enabled,trigger_seconds,game_kind,location_ids,mode_ids,order_index,message,message_de,message_en,message_fr,message_it,message_es,message_zh) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(d.enabled!=null?(d.enabled?1:0):1, Math.max(0,parseInt(d.trigger_seconds)||0), _amKind(d.game_kind),
      _amIdList(d.location_ids!==undefined ? d.location_ids : d.location_id),
      _amIdList(d.mode_ids!==undefined ? d.mode_ids : d.mode_id), next,
      base, langs.message_de, langs.message_en, langs.message_fr, langs.message_it, langs.message_es, langs.message_zh).lastInsertRowid);
};
const updateAutoMessage = (id,d={}) => {
  const cur = db.prepare('SELECT * FROM automated_messages WHERE id=?').get(id); if(!cur) return;
  // Merge each language field: take the incoming value when provided, else keep
  // the stored one (falling back to the legacy `message` for de on old rows).
  const langs = {};
  _AM_LANGS.forEach(l => {
    const k='message_'+l;
    langs[k] = d[k]!=null ? String(d[k]) : (cur[k]!=null ? cur[k] : (l==='de' ? (cur.message||'') : ''));
  });
  if(d.message!=null && d.message_de==null) langs.message_de = String(d.message); // legacy single-field update
  const base = _amBase(langs) || (d.message!=null?String(d.message):cur.message) || '';
  const kind = d.game_kind!=null?_amKind(d.game_kind):cur.game_kind;
  // Mode ids belong to one game's list, so switching the game drops them. Rail
  // Adventure has no locations, so a rule switched to it drops those too.
  const modeIds = d.mode_ids!==undefined ? _amIdList(d.mode_ids)
                : d.mode_id!==undefined ? _amIdList(d.mode_id)
                : (kind!==cur.game_kind ? null : cur.mode_ids);
  const locIds = kind==='cityrush' ? null
               : d.location_ids!==undefined ? _amIdList(d.location_ids)
               : d.location_id!==undefined ? _amIdList(d.location_id)
               : cur.location_ids;
  db.prepare('UPDATE automated_messages SET enabled=?,trigger_seconds=?,game_kind=?,location_id=NULL,location_ids=?,mode_id=NULL,mode_ids=?,message=?,message_de=?,message_en=?,message_fr=?,message_it=?,message_es=?,message_zh=? WHERE id=?').run(
    d.enabled!=null?(d.enabled?1:0):cur.enabled,
    d.trigger_seconds!=null?Math.max(0,parseInt(d.trigger_seconds)||0):cur.trigger_seconds,
    kind,
    locIds,
    modeIds,
    base, langs.message_de, langs.message_en, langs.message_fr, langs.message_it, langs.message_es, langs.message_zh, id);
};
const deleteAutoMessage = id => db.prepare('DELETE FROM automated_messages WHERE id=?').run(id);

// Get rules for a game. CityRush games resolve their ruleset via the linked
// cr_mode; regular games resolve via the regular mode.
const getGameRules = gameId => {
  const crLink = db.prepare('SELECT cr_mode_id FROM cr_game_links WHERE game_id=?').get(gameId);
  if (crLink) {
    const crMode = db.prepare('SELECT * FROM cr_modes WHERE id=?').get(crLink.cr_mode_id);
    if (crMode && crMode.ruleset_id) {
      const rs = db.prepare('SELECT * FROM rulesets WHERE id=?').get(crMode.ruleset_id);
      try { return JSON.parse(rs?.rules_list || '[]'); } catch(e) {}
    }
    // CR game with no ruleset: fall through (don't try the regular mode_id=1 default).
    return [];
  }
  const game = db.prepare('SELECT * FROM games WHERE id=?').get(gameId);
  if (!game || !game.mode_id) return [];
  const mode = db.prepare('SELECT * FROM modes WHERE id=?').get(game.mode_id);
  if (!mode || !mode.ruleset_id) return [];
  const rs = db.prepare('SELECT * FROM rulesets WHERE id=?').get(mode.ruleset_id);
  try { return JSON.parse(rs?.rules_list || '[]'); } catch(e) { return []; }
};


// ── CityRush ─────────────────────────────────────────────────────────────────
const getCrModes    = () => db.prepare('SELECT cm.*, r.name as ruleset_name FROM cr_modes cm LEFT JOIN rulesets r ON r.id=cm.ruleset_id ORDER BY cm.order_index, cm.name').all();
const getCrMode     = id => db.prepare('SELECT * FROM cr_modes WHERE id=?').get(id);
const reorderCrModes = (orderedIds=[]) => {
  const stmt = db.prepare('UPDATE cr_modes SET order_index=? WHERE id=?');
  orderedIds.forEach((id,i)=>stmt.run(i+1, Number(id)));
};
const createCrMode  = (data) => {
  // Backward-compat: callers used to pass just a name string.
  if (typeof data === 'string') data = {name: data};
  const {name, allow_photo=1, allow_video=1, ruleset_id=null, timer_default=60, allowed_langs, rush_mode=1} = data;
  return num(db.prepare('INSERT INTO cr_modes(name,allow_photo,allow_video,ruleset_id,timer_default,allowed_langs,rush_mode) VALUES(?,?,?,?,?,?,?)')
    .run(name, allow_photo?1:0, allow_video?1:0, ruleset_id||null, Number(timer_default)||60, normLangs(allowed_langs), rush_mode?1:0).lastInsertRowid);
};
const updateCrMode  = (id, data) => {
  if (typeof data === 'string') data = {name: data};
  const existing = getCrMode(id) || {};
  const name          = data.name          !== undefined ? data.name          : existing.name;
  const allow_photo   = data.allow_photo   !== undefined ? (data.allow_photo?1:0) : existing.allow_photo;
  const allow_video   = data.allow_video   !== undefined ? (data.allow_video?1:0) : existing.allow_video;
  const ruleset_id    = data.ruleset_id    !== undefined ? (data.ruleset_id||null) : existing.ruleset_id;
  const timer_default = data.timer_default !== undefined ? (Number(data.timer_default)||60) : (existing.timer_default||60);
  const allowed_langs = data.allowed_langs !== undefined ? normLangs(data.allowed_langs) : (existing.allowed_langs || 'de,en,fr,it,es,zh');
  const rush_mode     = data.rush_mode     !== undefined ? (data.rush_mode?1:0) : (existing.rush_mode?1:0);
  const theme         = data.theme         !== undefined ? normTheme(data.theme) : (existing.theme || null);
  db.prepare('UPDATE cr_modes SET name=?, allow_photo=?, allow_video=?, ruleset_id=?, timer_default=?, allowed_langs=?, rush_mode=?, theme=? WHERE id=?')
    .run(name, allow_photo, allow_video, ruleset_id, timer_default, allowed_langs, rush_mode, theme, id);
};
const deleteCrMode  = id => {
  runTx(() => {
    // Find missions in this mode so we can clear their team progress/hints
    const missions = db.prepare('SELECT id FROM cr_missions WHERE mode_id=?').all(id);
    const mIds = missions.map(m => m.id);
    if (mIds.length) {
      const placeholders = mIds.map(()=>'?').join(',');
      db.prepare(`DELETE FROM cr_team_progress WHERE mission_id IN (${placeholders})`).run(...mIds);
      db.prepare(`DELETE FROM cr_mission_progress WHERE mission_id IN (${placeholders})`).run(...mIds);
      db.prepare(`DELETE FROM cr_team_hints WHERE mission_id IN (${placeholders})`).run(...mIds);
    }
    db.prepare('DELETE FROM cr_game_links WHERE cr_mode_id=?').run(id);
    db.prepare('DELETE FROM cr_modes WHERE id=?').run(id);
  });
};

const getCrMissions    = modeId => db.prepare('SELECT * FROM cr_missions WHERE mode_id=? ORDER BY order_index, id').all(modeId);
const getCrMission     = id => db.prepare('SELECT * FROM cr_missions WHERE id=?').get(id);
// Field list shared by INSERT and UPDATE so adding a column happens in one place.
const CR_MISSION_EDIT_FIELDS = ['order_index','name_de','name_en','name_fr','name_it','name_es','name_zh',
  'description_de','description_en','description_fr','description_it','description_es','description_zh',
  'task_de','task_en','task_fr','task_it','task_es','task_zh','hint_de','hint_en','hint_fr','hint_it','hint_es','hint_zh',
  'points','lat','lng','radius_meters','use_map','use_gps',
  'is_timed','timer_seconds','penalty_interval','penalty_points','media_required',
  'has_answer','answer_de','answer_en','answer_fr','answer_it','answer_es','answer_zh','answer_case_sensitive',
  'hide_until_arrival',
  'is_special','repeat_minutes','is_repeatable','is_rush','skippable',
  'use_puzzle','puzzle_image','puzzle_grid',
  'puzzle_peek_enabled','puzzle_peek_onetime','puzzle_peeks',
  'puzzle_type','puzzle_order_images',
  'use_draw','draw_needs_approval','draw_collaborative','task_image',
  'use_scan','scan_type','scan_mode','scan_code','scan_fragments','scan_image','scan_target'];
const toNullableNumber = v => {
  if (v === undefined) return undefined;
  if (v === null || v === '') return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const toPositiveInt = (v, fallback) => {
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : fallback;
};
const toFlag = v => (v === true || v === 1 || v === '1') ? 1 : 0;
// A quiz answer field holds a JSON array of accepted spellings. Legacy rows
// hold a single plain string, so accept both and always return an array.
// Dedupe is EXACT (not case-folded) so a case-sensitive quiz can accept both
// "Fuchs" and "fuchs" as separate entries.
const parseAnswerList = v => {
  if (Array.isArray(v)) v = JSON.stringify(v);
  const s = String(v == null ? '' : v).trim();
  if (!s) return [];
  let arr = null;
  if (s.startsWith('[')) { try { const p = JSON.parse(s); if (Array.isArray(p)) arr = p; } catch {} }
  if (!arr) arr = [s];                       // legacy single answer
  const out = [];
  arr.forEach(x => {
    const t = String(x == null ? '' : x).trim().replace(/\s+/g, ' ');
    if (t && !out.includes(t)) out.push(t);
  });
  return out.slice(0, 40);
};
const normalizeCrMissionData = (data = {}) => {
  const out = {...data};
  if (out.lat !== undefined) out.lat = toNullableNumber(out.lat);
  if (out.lng !== undefined) out.lng = toNullableNumber(out.lng);
  out.radius_meters = toPositiveInt(out.radius_meters, 30);
  // Each answer field → a clean JSON array of accepted spellings.
  ['answer_de','answer_en','answer_fr','answer_it','answer_es','answer_zh'].forEach(f => {
    if (out[f] !== undefined && out[f] !== null) out[f] = JSON.stringify(parseAnswerList(out[f]));
  });
  ['use_map','use_gps','is_timed','has_answer','hide_until_arrival','is_special','is_rush','skippable','use_puzzle','is_repeatable','puzzle_peek_enabled','puzzle_peek_onetime','use_draw','draw_needs_approval','draw_collaborative','use_scan','answer_case_sensitive'].forEach(f => {
    if (out[f] !== undefined && out[f] !== null) out[f] = toFlag(out[f]);
  });
  // puzzle_peeks: accept an array or a JSON string; store a clean JSON string
  // of non-negative numbers.
  if (out.puzzle_peeks !== undefined && out.puzzle_peeks !== null) {
    let arr = out.puzzle_peeks;
    if (typeof arr === 'string') { try { arr = JSON.parse(arr); } catch { arr = []; } }
    if (!Array.isArray(arr)) arr = [];
    arr = arr.map(n => { const v = Number(n); return Number.isFinite(v) && v >= 0 ? v : 0; }).slice(0, 10);
    out.puzzle_peeks = JSON.stringify(arr);
  }
  // Puzzle grid: clamp to the supported sizes (3/4/5) when provided.
  if (out.puzzle_grid !== undefined && out.puzzle_grid !== null && out.puzzle_grid !== '') {
    const g = Math.round(Number(out.puzzle_grid));
    out.puzzle_grid = (g >= 3 && g <= 5) ? g : 3;
  }
  // Puzzle kind.
  if (out.puzzle_type !== undefined && out.puzzle_type !== null) {
    out.puzzle_type = (String(out.puzzle_type) === 'order') ? 'order' : 'jigsaw';
  }
  // Ordering-puzzle images: accept an array or JSON string; store a clean JSON
  // array of non-empty path strings (max 12).
  if (out.puzzle_order_images !== undefined && out.puzzle_order_images !== null) {
    let arr = out.puzzle_order_images;
    if (typeof arr === 'string') { try { arr = JSON.parse(arr); } catch { arr = []; } }
    if (!Array.isArray(arr)) arr = [];
    arr = arr.map(s => String(s || '').trim()).filter(Boolean).slice(0, 12);
    out.puzzle_order_images = JSON.stringify(arr);
  }
  // Scan puzzle: clamp type/mode to known values; clean the fragment list.
  if (out.scan_type !== undefined && out.scan_type !== null) out.scan_type = (String(out.scan_type) === 'image') ? 'image' : 'qr';
  if (out.scan_mode !== undefined && out.scan_mode !== null) { const sm = String(out.scan_mode); out.scan_mode = (sm === 'fragment' || sm === 'reveal') ? sm : 'solve'; }
  if (out.scan_fragments !== undefined && out.scan_fragments !== null) {
    let arr = out.scan_fragments;
    if (typeof arr === 'string') { try { arr = JSON.parse(arr); } catch { arr = []; } }
    if (!Array.isArray(arr)) arr = [];
    arr = arr.map(s => String(s || '').trim()).filter(Boolean).slice(0, 20);
    out.scan_fragments = JSON.stringify(arr);
  }
  return out;
};
const createCrMission  = (data) => {
  const cleaned = normalizeCrMissionData(data);
  const fields = ['mode_id', ...CR_MISSION_EDIT_FIELDS];
  const vals = fields.map(f => cleaned[f] !== undefined ? cleaned[f] : null);
  return num(db.prepare(`INSERT INTO cr_missions(${fields.join(',')}) VALUES(${fields.map(()=>'?').join(',')})`).run(...vals).lastInsertRowid);
};
const updateCrMission  = (id, data) => {
  const existing = getCrMission(id) || {};
  const cleaned = normalizeCrMissionData({...existing, ...data});
  const sets = CR_MISSION_EDIT_FIELDS.map(f=>`${f}=?`).join(',');
  const vals = [...CR_MISSION_EDIT_FIELDS.map(f => cleaned[f] !== undefined ? cleaned[f] : null), id];
  db.prepare(`UPDATE cr_missions SET ${sets} WHERE id=?`).run(...vals);
};
const deleteCrMission  = id => {
  runTx(() => {
    db.prepare('DELETE FROM cr_team_progress WHERE mission_id=?').run(id);
    db.prepare('DELETE FROM cr_mission_progress WHERE mission_id=?').run(id);
    db.prepare('DELETE FROM cr_team_hints WHERE mission_id=?').run(id);
    db.prepare('DELETE FROM cr_missions WHERE id=?').run(id);
  });
};
const reorderCrMissions = (modeId, orderedIds) => {
  const stmt = db.prepare('UPDATE cr_missions SET order_index=? WHERE id=? AND mode_id=?');
  runTx(() => orderedIds.forEach((id, i) => stmt.run(i, id, modeId)));
};

// CR Game links
const linkCrMode   = (gameId, crModeId) => {
  db.prepare('INSERT OR REPLACE INTO cr_game_links(game_id, cr_mode_id) VALUES(?,?)').run(gameId, crModeId);
};
const getGameCrMode = gameId => {
  const link = db.prepare('SELECT cr_mode_id FROM cr_game_links WHERE game_id=?').get(gameId);
  return link ? getCrMode(link.cr_mode_id) : null;
};
const isCrGame = gameId => !!db.prepare('SELECT 1 FROM cr_game_links WHERE game_id=?').get(gameId);
const getCrHint = id => db.prepare('SELECT * FROM cr_hints WHERE id=?').get(id);

// CR Team progress
const getCrProgress = (gameId, teamId) =>
  db.prepare('SELECT * FROM cr_team_progress WHERE game_id=? AND team_id=?').get(gameId, teamId);
const getAllCrProgress = gameId =>
  db.prepare('SELECT * FROM cr_team_progress WHERE game_id=?').all(gameId);
const initCrProgress = (gameId, teamId, firstMissionId) =>
  db.prepare('INSERT OR IGNORE INTO cr_team_progress(game_id,team_id,mission_id,mission_index) VALUES(?,?,?,0)')
    .run(gameId, teamId, firstMissionId);
const updateCrProgress = (gameId, teamId, fields) => {
  const sets = Object.keys(fields).map(k=>`${k}=?`).join(',');
  db.prepare(`UPDATE cr_team_progress SET ${sets} WHERE game_id=? AND team_id=?`)
    .run(...Object.values(fields), gameId, teamId);
};
const getCrMissionProgress = (gameId, teamId, missionId) =>
  db.prepare('SELECT * FROM cr_mission_progress WHERE game_id=? AND team_id=? AND mission_id=?')
    .get(gameId, teamId, missionId);
const getCrMissionProgressForTeam = (gameId, teamId) =>
  db.prepare('SELECT * FROM cr_mission_progress WHERE game_id=? AND team_id=? ORDER BY completed_at, id')
    .all(gameId, teamId);
const listCrMissionProgressForGame = gameId =>
  db.prepare('SELECT * FROM cr_mission_progress WHERE game_id=? ORDER BY id').all(gameId);
const upsertCrMissionProgress = (gameId, teamId, missionId, fields={}) => {
  db.prepare('INSERT OR IGNORE INTO cr_mission_progress(game_id,team_id,mission_id) VALUES(?,?,?)')
    .run(gameId, teamId, missionId);
  if(fields && Object.keys(fields).length){
    const sets = Object.keys(fields).map(k=>`${k}=?`).join(',');
    db.prepare(`UPDATE cr_mission_progress SET ${sets} WHERE game_id=? AND team_id=? AND mission_id=?`)
      .run(...Object.values(fields), gameId, teamId, missionId);
  }
  return getCrMissionProgress(gameId, teamId, missionId);
};

// GPS tracking — only the team's anchor device (first creator, see gps_anchor_key)
// updates the row the GM map seeds from; other devices still broadcast live via socket.
const updateTeamGps = (gameId, teamId, lat, lng, playerKey) => {
  const team = getTeam(teamId);
  const anchor = team?.gps_anchor_key || null;
  if (anchor && playerKey && String(playerKey) !== String(anchor)) return false;
  db.prepare('INSERT OR REPLACE INTO team_gps(game_id,team_id,lat,lng,updated_at) VALUES(?,?,?,?,?)')
    .run(gameId, teamId, lat, lng, Date.now());
  return true;
};
const getTeamGps = gameId =>
  db.prepare('SELECT * FROM team_gps WHERE game_id=?').all(gameId);

// CR Hints. `hint_type` is 'gps' (shown before arrival) or 'answer' (shown
// after arrival / for answer missions). getCrHints can optionally be scoped
// to one type.
const getCrHints     = (missionId, type) => type
  ? db.prepare('SELECT * FROM cr_hints WHERE mission_id=? AND hint_type=? ORDER BY order_index,id').all(missionId, type)
  : db.prepare('SELECT * FROM cr_hints WHERE mission_id=? ORDER BY order_index,id').all(missionId);
const createCrHint   = ({mission_id,order_index=0,text_de='',text_en='',text_fr='',text_it='',text_es='',text_zh='',image_path=null,hint_type='answer'}) =>
  num(db.prepare('INSERT INTO cr_hints(mission_id,order_index,text_de,text_en,text_fr,text_it,text_es,text_zh,image_path,hint_type) VALUES(?,?,?,?,?,?,?,?,?,?)').run(mission_id,order_index,text_de,text_en,text_fr,text_it,text_es||'',text_zh||'',image_path,hint_type==='gps'?'gps':'answer').lastInsertRowid);
const updateCrHint   = (id,{order_index,text_de,text_en,text_fr,text_it,text_es,text_zh,image_path,hint_type}) => {
  // If hint_type isn't passed we leave the existing value alone (back-compat).
  const existing = db.prepare('SELECT hint_type,text_zh FROM cr_hints WHERE id=?').get(id);
  const ht = hint_type !== undefined
    ? (hint_type==='gps'?'gps':'answer')
    : (existing ? existing.hint_type : 'answer');
  db.prepare('UPDATE cr_hints SET order_index=?,text_de=?,text_en=?,text_fr=?,text_it=?,text_es=?,text_zh=?,image_path=?,hint_type=? WHERE id=?')
    .run(order_index||0,text_de||'',text_en||'',text_fr||'',text_it||'',text_es||'',text_zh===undefined?((existing&&existing.text_zh)||''):(text_zh||''),image_path||null,ht,id);
};
const deleteCrHint   = id => db.prepare('DELETE FROM cr_hints WHERE id=?').run(id);
const reorderCrHints = (missionId, orderedIds) => {
  const stmt = db.prepare('UPDATE cr_hints SET order_index=? WHERE id=? AND mission_id=?');
  runTx(() => orderedIds.forEach((id,i) => stmt.run(i,id,missionId)));
};
// Per-team hint counters. Stored as two separate columns on the same row so
// the existing UNIQUE(game_id, team_id, mission_id) constraint still holds.
// hints_used = answer hints consumed; gps_hints_used = GPS hints consumed.
const _hintColumn = type => type==='gps' ? 'gps_hints_used' : 'hints_used';
const getTeamHintsUsed = (gameId,teamId,missionId,hintType='answer') => {
  const col = _hintColumn(hintType);
  const row = db.prepare(`SELECT ${col} as used FROM cr_team_hints WHERE game_id=? AND team_id=? AND mission_id=?`)
    .get(gameId,teamId,missionId);
  return row?.used || 0;
};
const incrementTeamHints = (gameId,teamId,missionId,hintType='answer') => {
  const col = _hintColumn(hintType);
  db.prepare('INSERT OR IGNORE INTO cr_team_hints(game_id,team_id,mission_id) VALUES(?,?,?)').run(gameId,teamId,missionId);
  db.prepare(`UPDATE cr_team_hints SET ${col}=${col}+1 WHERE game_id=? AND team_id=? AND mission_id=?`)
    .run(gameId,teamId,missionId);
  return getTeamHintsUsed(gameId,teamId,missionId,hintType);
};

// CR Submissions (photo/video that needs GM approval)
const createCrSubmission = (gameId, teamId, missionId, mediaPath, playerKey=null) => {
  const pending = db.prepare(`SELECT * FROM cr_submissions WHERE game_id=? AND team_id=? AND mission_id=? AND status='pending'`)
    .get(gameId, teamId, missionId);
  if (pending) {
    const pk = playerKey ? String(playerKey) : '';
    const oldPk = pending.player_key ? String(pending.player_key) : '';
    // Another teammate already has a submission in review — keep the first one for the GM.
    if (pk && oldPk && pk !== oldPk) return { conflict: true };
    db.prepare('DELETE FROM cr_submissions WHERE id=?').run(pending.id);
  } else {
    db.prepare('DELETE FROM cr_submissions WHERE game_id=? AND team_id=? AND mission_id=? AND status<>?')
      .run(gameId, teamId, missionId, 'accepted');
  }
  const id = num(db.prepare('INSERT INTO cr_submissions(game_id,team_id,mission_id,media_path,status,player_key) VALUES(?,?,?,?,?,?)')
    .run(gameId, teamId, missionId, mediaPath, 'pending', playerKey||null).lastInsertRowid);
  return { id };
};
const getCrSubmission   = id => db.prepare('SELECT * FROM cr_submissions WHERE id=?').get(id);
const getCrSubmissionFor = (gameId, teamId, missionId) =>
  db.prepare('SELECT * FROM cr_submissions WHERE game_id=? AND team_id=? AND mission_id=? ORDER BY id DESC LIMIT 1')
    .get(gameId, teamId, missionId);
const getPendingCrSubmissionsByTeam = gameId =>
  db.prepare('SELECT team_id, COUNT(*) as cnt FROM cr_submissions WHERE game_id=? AND status=? GROUP BY team_id')
    .all(gameId, 'pending');
// Convenience accessors used from the server route so we don't have to
// expose `prepare` itself.
const listCrSubmissions = gameId =>
  db.prepare('SELECT * FROM cr_submissions WHERE game_id=? ORDER BY id').all(gameId);
const listCrArrivalsForGame = gameId =>
  db.prepare('SELECT * FROM cr_arrivals WHERE game_id=?').all(gameId);
const listCrSpecialProgressForGame = gameId =>
  db.prepare('SELECT * FROM cr_special_progress WHERE game_id=?').all(gameId);
const addTeamScore = (teamId, delta) => {
  if(!delta) return;
  // Only advance the tie-break clock on a score INCREASE — a penalty
  // (negative delta) shouldn't change "who reached this total first".
  if(delta > 0) db.prepare('UPDATE teams SET score = score + ?, last_score_at = ? WHERE id = ?').run(delta, Date.now(), teamId);
  else          db.prepare('UPDATE teams SET score = score + ? WHERE id = ?').run(delta, teamId);
};

// ── Team-wide GPS arrival ─────────────────────────────────────────────────────
// One row per (game, team, mission). Once any team member triggers arrival
// the row persists, so any further GPS-check short-circuits and the action
// UI is unlocked for every team member.
const recordCrArrival = (gameId, teamId, missionId) =>
  db.prepare('INSERT OR IGNORE INTO cr_arrivals(game_id,team_id,mission_id) VALUES(?,?,?)')
    .run(gameId, teamId, missionId);
const hasCrArrival = (gameId, teamId, missionId) =>
  !!db.prepare('SELECT 1 FROM cr_arrivals WHERE game_id=? AND team_id=? AND mission_id=?')
       .get(gameId, teamId, missionId);
const listCrArrivals = (gameId, teamId) =>
  db.prepare('SELECT mission_id FROM cr_arrivals WHERE game_id=? AND team_id=?')
    .all(gameId, teamId).map(r => r.mission_id);

// ── Special missions (parallel, always-available, optionally on cooldown) ─────
const getSpecialCrMissions = modeId =>
  db.prepare('SELECT * FROM cr_missions WHERE mode_id=? AND is_special=1 ORDER BY order_index, id').all(modeId);
const getLinearCrMissions = modeId =>
  db.prepare('SELECT * FROM cr_missions WHERE mode_id=? AND (is_special IS NULL OR is_special=0) ORDER BY order_index, id').all(modeId);
const getCrSpecialProgress = (gameId, teamId, missionId) =>
  db.prepare('SELECT * FROM cr_special_progress WHERE game_id=? AND team_id=? AND mission_id=?')
    .get(gameId, teamId, missionId);
const getCrSpecialProgressForTeam = (gameId, teamId) =>
  db.prepare('SELECT * FROM cr_special_progress WHERE game_id=? AND team_id=?')
    .all(gameId, teamId);
const upsertCrSpecialProgress = (gameId, teamId, missionId, fields) => {
  db.prepare('INSERT OR IGNORE INTO cr_special_progress(game_id,team_id,mission_id) VALUES(?,?,?)')
    .run(gameId, teamId, missionId);
  if(fields && Object.keys(fields).length){
    const sets = Object.keys(fields).map(k=>`${k}=?`).join(',');
    db.prepare(`UPDATE cr_special_progress SET ${sets} WHERE game_id=? AND team_id=? AND mission_id=?`)
      .run(...Object.values(fields), gameId, teamId, missionId);
  }
};
// Reset the cooldown so the player can retry immediately (used when the GM
// rejects a special-mission submission).
const clearCrSpecialCooldown = (gameId, teamId, missionId) =>
  db.prepare('UPDATE cr_special_progress SET last_attempt=NULL WHERE game_id=? AND team_id=? AND mission_id=?')
    .run(gameId, teamId, missionId);

const acceptCrSubmission = id => {
  db.prepare('UPDATE cr_submissions SET status=?, reviewed_at=? WHERE id=?')
    .run('accepted', Date.now(), id);
};
const rejectCrSubmission = (id, msg) => {
  const sub = getCrSubmission(id); if(!sub) return;
  db.prepare('UPDATE cr_submissions SET status=?, rejection_message=?, media_path=NULL, reviewed_at=? WHERE id=?')
    .run('rejected', msg||'', Date.now(), id);
};

// Combined pending count per team across both regular team_missions and
// cr_submissions — used to drive the GM dashboard notification dot.
const getPendingCountsByTeam = gameId => {
  const counts = {};
  db.prepare(`SELECT t.id as team_id, COUNT(tm.id) as cnt
              FROM teams t LEFT JOIN team_missions tm
                ON tm.team_id=t.id AND tm.status='pending'
              WHERE t.game_id=? GROUP BY t.id`).all(gameId).forEach(r => {
    counts[r.team_id] = (counts[r.team_id]||0) + (r.cnt||0);
  });
  db.prepare(`SELECT team_id, COUNT(*) as cnt FROM cr_submissions
              WHERE game_id=? AND status='pending' GROUP BY team_id`)
    .all(gameId).forEach(r => {
      counts[r.team_id] = (counts[r.team_id]||0) + (r.cnt||0);
    });
  return counts;
};

// CR Captures (photo of another team)
const createCrCapture = (gameId, teamId, targetTeamId, mediaPath) =>
  num(db.prepare('INSERT INTO cr_team_captures(game_id,team_id,target_team_id,media_path) VALUES(?,?,?,?)')
    .run(gameId, teamId, targetTeamId, mediaPath).lastInsertRowid);
const getCrCaptures   = gameId => db.prepare('SELECT * FROM cr_team_captures WHERE game_id=?').all(gameId);
const reviewCrCapture = (id, accept, bonusPoints) => {
  const cap = db.prepare('SELECT * FROM cr_team_captures WHERE id=?').get(id);
  if (!cap) return;
  if (accept) {
    if (cap.status === 'accepted') return;   // idempotent: never award the bonus twice
    db.prepare('UPDATE cr_team_captures SET status=? WHERE id=?').run('accepted', id);
    db.prepare('UPDATE teams SET score=score+?, last_score_at=? WHERE id=?').run(bonusPoints||5, Date.now(), cap.team_id);
  } else {
    db.prepare('UPDATE cr_team_captures SET status=? WHERE id=?').run('rejected', id);
  }
};


// ── Team selfies ─────────────────────────────────────────────────────────────
const setTeamSelfie = (teamId, path) =>
  db.prepare('UPDATE teams SET selfie_path=? WHERE id=?').run(path, teamId);

// ── Team freezes ─────────────────────────────────────────────────────────────
// Insert a freeze row. Throws on UNIQUE conflict (same freezer→frozen pair
// already exists) so the route can surface "already frozen" to the caller.
const createTeamFreeze = (gameId, freezerId, frozenId, durationSec) => {
  const until = Date.now() + Math.max(1, durationSec|0)*1000;
  db.prepare('INSERT INTO team_freezes(game_id,freezer_team_id,frozen_team_id,until_ms) VALUES(?,?,?,?)')
    .run(gameId, freezerId, frozenId, until);
  return until;
};

// End every active freeze targeting `frozenId` (regardless of freezer) by
// expiring their until_ms. Used by the GM's thaw button.
const expireActiveFreezesForTeam = (gameId, frozenId) =>
  db.prepare('UPDATE team_freezes SET until_ms=? WHERE game_id=? AND frozen_team_id=? AND until_ms>?')
    .run(Date.now()-1, gameId, frozenId, Date.now());
// All freezes the given team has issued (used for "already frozen" greying).
const listFreezesByFreezer = (gameId, freezerId) =>
  db.prepare('SELECT * FROM team_freezes WHERE game_id=? AND freezer_team_id=? ORDER BY id').all(gameId, freezerId);
// All active freezes targeting `frozenId` right now.
const activeFreezeFor = (gameId, frozenId) => {
  const now = Date.now();
  return db.prepare('SELECT * FROM team_freezes WHERE game_id=? AND frozen_team_id=? AND until_ms>? ORDER BY until_ms DESC LIMIT 1')
    .get(gameId, frozenId, now);
};
// Quick boolean: is this team currently frozen?
const isTeamFrozen = (gameId, frozenId) => !!activeFreezeFor(gameId, frozenId);
// Full freeze log for a game (used by GM dashboard).
const listFreezesForGame = gameId =>
  db.prepare('SELECT * FROM team_freezes WHERE game_id=? ORDER BY id').all(gameId);

// ── Bug reports ─────────────────────────────────────────────────────────────
// What a GM reported from the dashboard (see Bug reports in server.js). Kept
// apart from the games: the cleanup deletes a game but not its reports, so
// the names a report needs are copied in when it is written. evidence_file is
// the copy of the photo or video in the bug-reports folder. It is NULL when
// there is none, and evidence_note then says why (expired, missing,
// storage_full, not_media, copy_failed). media_of says what the file was: a
// mission, a Rail Adventure mission or a team's selfie.
db.exec(`
  CREATE TABLE IF NOT EXISTS bug_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at INTEGER NOT NULL,
    source TEXT,
    message TEXT NOT NULL,
    game_id TEXT,
    location_name TEXT,
    mode_name TEXT,
    team_name TEXT,
    mission_title TEXT,
    media_of TEXT,
    media_path TEXT,
    media_kind TEXT,
    evidence_file TEXT,
    evidence_size INTEGER,
    evidence_note TEXT,
    info TEXT,
    app_version TEXT,
    seen_at INTEGER,
    game_created_at INTEGER);
`);
try { db.exec('ALTER TABLE bug_reports ADD COLUMN game_created_at INTEGER'); } catch(e) {}
const BUG_REPORT_FIELDS = ['created_at','source','message','game_id','game_created_at','location_name','mode_name','team_name','mission_title','media_of','media_path','media_kind','evidence_file','evidence_size','evidence_note','info','app_version'];
const createBugReport = r => num(db.prepare(`INSERT INTO bug_reports(${BUG_REPORT_FIELDS.join(',')}) VALUES(${BUG_REPORT_FIELDS.map(() => '?').join(',')})`)
  .run(...BUG_REPORT_FIELDS.map(k => r[k] === undefined ? null : r[k])).lastInsertRowid);
const listBugReports = () => db.prepare('SELECT * FROM bug_reports ORDER BY id DESC LIMIT 500').all();
const getBugReport = id => db.prepare('SELECT * FROM bug_reports WHERE id=?').get(id);
// The report that was deleted, or null.
const deleteBugReport = id => {
  const r = getBugReport(id);
  if(r) db.prepare('DELETE FROM bug_reports WHERE id=?').run(id);
  return r || null;
};
const markBugReportsSeen = () => num(db.prepare('UPDATE bug_reports SET seen_at=? WHERE seen_at IS NULL').run(Date.now()).changes);
const countUnseenBugReports = () => db.prepare('SELECT COUNT(*) AS n FROM bug_reports WHERE seen_at IS NULL').get().n;
const bugEvidenceInUse = file => !!db.prepare('SELECT 1 FROM bug_reports WHERE evidence_file=? LIMIT 1').get(file);
const bugEvidenceFiles = () => db.prepare('SELECT DISTINCT evidence_file AS f FROM bug_reports WHERE evidence_file IS NOT NULL').all().map(r => r.f);
// Bytes taken by the copies; a file reported twice is counted once.
const bugEvidenceBytes = () => db.prepare('SELECT COALESCE(SUM(s),0) AS n FROM (SELECT MAX(evidence_size) AS s FROM bug_reports WHERE evidence_file IS NOT NULL GROUP BY evidence_file)').get().n;
// Takes the copies and the team's name off the reports whose game was created
// before the cutoff (a report about no game counts from when it was written).
// Returns the files they named, for the caller to delete once no other report
// names them.
const expireBugEvidence = cutoff => {
  const old = 'COALESCE(game_created_at, created_at) < ?';
  const files = db.prepare(`SELECT DISTINCT evidence_file AS f FROM bug_reports WHERE evidence_file IS NOT NULL AND ${old}`).all(cutoff).map(r => r.f);
  if(files.length) db.prepare(`UPDATE bug_reports SET evidence_file=NULL, evidence_note='expired' WHERE evidence_file IS NOT NULL AND ${old}`).run(cutoff);
  db.prepare(`UPDATE bug_reports SET team_name=NULL WHERE team_name IS NOT NULL AND ${old}`).run(cutoff);
  return files;
};
// The location, mode, team and mission a report is about, by name.
const bugReportContext = (gameId, mediaPath) => {
  const out = {};
  const g = db.prepare('SELECT g.created_at, l.name AS location_name, m.name AS mode_name FROM games g LEFT JOIN locations l ON l.id=g.location_id LEFT JOIN modes m ON m.id=g.mode_id WHERE g.id=?').get(gameId);
  if(!g) return out;
  out.game_created_at = num(g.created_at);
  out.location_name = g.location_name || null;
  out.mode_name = g.mode_name || null;
  const route = db.prepare('SELECT c.name FROM cr_game_links k JOIN cr_modes c ON c.id=k.cr_mode_id WHERE k.game_id=? LIMIT 1').get(gameId);
  if(route) out.mode_name = route.name;
  if(!mediaPath) return out;
  // A mission's photos sit in media_paths as a JSON list.
  const inList = '%' + JSON.stringify(mediaPath) + '%';
  const mission = db.prepare(`SELECT t.name AS team, COALESCE(NULLIF(mi.name_de,''), NULLIF(mi.name,''), NULLIF(mi.name_en,'')) AS title
    FROM team_missions tm JOIN teams t ON t.id=tm.team_id LEFT JOIN missions mi ON mi.id=tm.mission_id
    WHERE t.game_id=? AND (tm.media_path=? OR tm.media_paths LIKE ?) LIMIT 1`).get(gameId, mediaPath, inList);
  const rail = !mission && db.prepare(`SELECT t.name AS team, COALESCE(NULLIF(cm.name_de,''), NULLIF(cm.name_en,'')) AS title
    FROM cr_submissions s JOIN teams t ON t.id=s.team_id LEFT JOIN cr_missions cm ON cm.id=s.mission_id
    WHERE s.game_id=? AND s.media_path=? LIMIT 1`).get(gameId, mediaPath);
  const selfie = !mission && !rail && db.prepare('SELECT name AS team FROM teams WHERE game_id=? AND selfie_path=? LIMIT 1').get(gameId, mediaPath);
  const hit = mission || rail || selfie;
  if(hit){
    out.team_name = hit.team || null;
    out.mission_title = hit.title || null;
    out.media_of = mission ? 'mission' : rail ? 'rail' : 'selfie';
  }
  return out;
};

module.exports = {
  // Raw handle for callers that need ad-hoc prepared statements (e.g. the
  // collage helper's UNION query). Prefer named helpers below for everything
  // else; reach for `_db` only when adding a new helper would be overkill.
  _db: db,
  getSetting,setSetting,isSetup,setupPassword,verifyPassword,changePassword,verifyPasswordAsync,changePasswordAsync,editorPinSet,verifyEditorPinAsync,setEditorPinAsync,clearEditorPin,getSettings,updateSettings,
  getGmTheme,setGmTheme,getGlobalPlayerTheme,setGlobalPlayerTheme,
  issueGmToken,verifyGmToken,rotateGmToken,
  getRulesets,getRuleset,createRuleset,updateRuleset,deleteRuleset,
  getModes,getMode,createMode,updateMode,deleteMode,reorderModes,setModeNoRandomize,setModeTileImage,setModeEndImage,normEndScreen,setModeLook,setGameMeetingPoint,reorderMissions,getGameRules,
  getLocations,getLocation,createLocation,updateLocation,deleteLocation,setLocationTheme,getLocationRankingPdf,setLocationRankingPdf,setLocationMeetingRequired,getLatestEndedGameAt,getLocationGmTheme,setLocationGmTheme,setCrModeTheme,
  getMissions,getMission,createMission,updateMission,deleteMission,setMissionTaskImage,setMissionTileImage,
  countGamesUsingLocation,countGamesUsingMode,countGamesUsingMission,
  getGame,getGames,getGameFull,gameNeedsMeeting,getRunningGames,getActiveGames,getOldGames,getNeverStartedGames,getStalePausedGames,createGame,updateGame,deleteGame,deleteLeftoverRows,selectMissions,
  getTeam,getTeams,createTeam,updateTeamPassword,createTeamJoinSession,hasTeamJoinSession,deleteTeam,getRankings,
  getTeamMissions,getSubmission,getSubmissionById,getAcceptedSubmissions,
  submitMission,mediaListOf,addMissionDraftMedia,removeMissionDraftMedia,submitMissionDraft,acceptSubmission,rejectSubmission,
  setSubmissionRotation,setCrSubmissionRotation,setTeamSelfieRotation,
  saveMessage,getMessages,
  getAutoMessages,createAutoMessage,updateAutoMessage,deleteAutoMessage,reorderAutoMessages,
  recordGameStat,bumpGameStatTeams,markGameStatStarted,markGameStatEnded,dropGameStat,getStatsSummary,
  getCrModes,getCrMode,createCrMode,updateCrMode,deleteCrMode,reorderCrModes,
  getCrMissions,getCrMission,createCrMission,updateCrMission,deleteCrMission,reorderCrMissions,parseAnswerList,
  linkCrMode,getGameCrMode,isCrGame,
  getCrHints,getCrHint,createCrHint,updateCrHint,deleteCrHint,reorderCrHints,getTeamHintsUsed,incrementTeamHints,
  getCrProgress,getAllCrProgress,initCrProgress,updateCrProgress,
  getCrMissionProgress,getCrMissionProgressForTeam,listCrMissionProgressForGame,upsertCrMissionProgress,
  updateTeamGps,getTeamGps,
  createCrCapture,getCrCaptures,reviewCrCapture,
  createCrSubmission,getCrSubmission,getCrSubmissionFor,
  getPendingCrSubmissionsByTeam,acceptCrSubmission,rejectCrSubmission,
  getPendingCountsByTeam,listCrSubmissions,addTeamScore,
  recordCrArrival,hasCrArrival,listCrArrivals,listCrArrivalsForGame,
  getSpecialCrMissions,getLinearCrMissions,
  getCrSpecialProgress,getCrSpecialProgressForTeam,upsertCrSpecialProgress,clearCrSpecialCooldown,
  listCrSpecialProgressForGame,
  setTeamSelfie,
  createTeamFreeze,listFreezesByFreezer,activeFreezeFor,isTeamFrozen,listFreezesForGame,
  expireActiveFreezesForTeam,
  createBugReport,listBugReports,getBugReport,deleteBugReport,markBugReportsSeen,countUnseenBugReports,
  bugEvidenceInUse,bugEvidenceFiles,bugEvidenceBytes,expireBugEvidence,bugReportContext,
  DB_PATH,
};
