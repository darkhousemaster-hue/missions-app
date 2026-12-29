// How an AI talks to us: the Model Context Protocol over plain HTTP, written by
// hand so that no package is needed. What it may do is in ai.js, what it reads
// first in ai-guide.md.
//
// One address for everybody, without a sign-in. The code of a trail is told to the
// AI in the chat and goes along with every call. On a team plan only an owner can
// add an address to Claude, so one for each trail would be a wall; and an answer
// of 401 would make Claude look for a sign-in that does not exist.
//
// Nothing is remembered between two calls. Since July 2026 the protocol is made
// that way (every request says its version itself); older programs begin with
// "initialize", and are answered in their own words.
const fs = require('fs');
const path = require('path');
const C = require('./clean.js');
const { AiError } = require('./ai.js');

const MODERN = ['2026-07-28'], OLDER = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'], META = 'io.modelcontextprotocol/';
const PARSE = -32600, NO_METHOD = -32601, BAD_PARAMS = -32602, HEADERS = -32020, VERSION = -32022;

let version = '1'; try { version = require('../package.json').version; } catch (e) {}
const SERVER = { name: 'adventuretrail', title: 'AdventureTrail', version };

// ── The guide ────────────────────────────────────────────────────────────────
// Each "# topic: title" in the file begins a new one.
let guide = null;
function guideOf(topic, upload) {
  if (!guide) {
    guide = new Map();
    for (const part of fs.readFileSync(path.join(__dirname, 'ai-guide.md'), 'utf8').replace(/\r\n/g, '\n').split(/^# (?=[a-z]+: )/m).slice(1)) { const cut = part.indexOf(': '); guide.set(part.slice(0, cut), '# ' + part.slice(cut + 2).trim()); }
  }
  const t = guide.get(topic || 'start');
  if (!t) throw new AiError(`There is no topic "${String(topic).slice(0, 40)}". There are: ${[...guide.keys()].join(', ')}.`);
  return t.replace(/UPLOAD_ADDRESS/g, upload);
}

const INSTRUCTIONS = `AdventureTrail: story trails that teams walk through a town with their phones, without a game master. With these tools you build one together with the person, in their studio.
Begin with read_guide: it says how a trail works, how to go about it and what every field means. The person gives you the code of their trail (four groups of four characters); without it you can only read the guide. If they have none: it is made in the AdventureTrail studio, in the settings of the trail, on the page "KI".
You work on this one trail, and only while it is a draft. Others may be working on it at the same time. Never invent what is on site: ask, or put it on a list for them to check.`;

// ── The tools ────────────────────────────────────────────────────────────────
const code = { type: 'string', description: 'The code of the trail, from the person. Four groups of four characters.' };
const key = { type: 'string', description: 'The key of a part, for example "town-gate".' };
const versioned = { type: 'string', description: 'The version you read last. Not for something new.' };
const words = { type: 'object', description: 'By language: {"de": "...", "en": "..."}' };
const tool = (name, title, hints, description, properties, required, run) => ({ name, title, description, inputSchema: { type: 'object', properties, required, additionalProperties: false },
  annotations: { title, readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false, ...hints }, run });
const READ = { readOnlyHint: true, idempotentHint: true }, AWAY = { destructiveHint: true };

const makeTools = ai => [
  tool('read_guide', 'Anleitung lesen', READ, 'How a trail works, how to build a good one with the person, and every field with examples. Read it before anything else. Without a topic: the overview. Needs no code.',
    { topic: { type: 'string', enum: ['start', 'parts', 'riddles', 'finds', 'pages', 'trail', 'files'], description: 'start (the overview), parts (every field of a part), riddles (choices, talks, locks, votes), finds (letters, pictures, disks), pages (a page of its own), trail (welcome, look, sound, points, languages), files.' } }, [], (a, x) => ({ text: guideOf(a.topic, x.upload) })),
  tool('open_trail', 'Trail öffnen', READ, 'The trail the code belongs to: its settings, all parts in short with their keys, versions and what they lead to, files nothing uses yet, and what the check says.',
    { code }, ['code'], (a, x) => ai.openTrail(a.code, x.base)),
  tool('read_parts', 'Bausteine lesen', READ, 'Whole parts with every text, hint, find and riddle. Read a part before you change it. Without keys: all of them, as many as fit into one answer.',
    { code, keys: { type: 'array', items: key, description: 'Which parts.' } }, ['code'], a => ai.readParts(a.code, a.keys)),
  tool('save_parts', 'Bausteine speichern', {}, 'Adds parts to the trail and changes parts. A key that is not there yet makes a new part. For one that exists send its version and only the fields that change. All parts of a call are saved, or none, and every problem is named. At most 40 at once, better 3 to 8.',
    { code, parts: { type: 'array', minItems: 1, maxItems: 40, description: 'The parts. All fields are in the guide under "parts", "riddles", "finds" and "pages".', items: { type: 'object', required: ['key'], additionalProperties: true,
      properties: { key, version: versioned, kind: { type: 'string', enum: ['start', 'station', 'riddle', 'story', 'arg', 'nav', 'gate', 'end'] }, title: words, task: words, leads_to: { type: 'array', description: 'What comes next: keys, or {"to", "label", "branch_key"} at a fork.' } } } } }, ['code', 'parts'], a => ai.saveParts(a.code, a.parts)),
  tool('remove_parts', 'Bausteine entfernen', AWAY, 'Takes parts out of the trail, with their hints and finds. Ask the person first if you did not make them. The studio can bring back an earlier state.',
    { code, parts: { type: 'array', minItems: 1, items: { type: 'object', required: ['key', 'version'], additionalProperties: false, properties: { key, version: versioned } } } }, ['code', 'parts'], a => ai.removeParts(a.code, a.parts)),
  tool('save_trail', 'Trail-Einstellungen speichern', {}, 'Changes the settings of the trail: name, city, langs, intro, theme, sound, scoring, video, start_lat, start_lng. Only what you send changes. The guide has them under "trail".',
    { code, version: { type: 'string', description: 'The version of the trail, from open_trail.' }, trail: { type: 'object', additionalProperties: true, description: 'The settings to change.' } }, ['code', 'version', 'trail'], a => ai.saveTrail(a.code, a.version, a.trail)),
  tool('list_files', 'Dateien auflisten', READ, 'Every file of the trail and what uses it, also those the person has put there for you.', { code }, ['code'], a => ai.listFiles(a.code)),
  tool('look_at_file', 'Datei ansehen', READ, 'Shows you a picture of the trail, or the text of a web page. Photos of the place tell you what is on site.',
    { code, name: { type: 'string', description: 'For example "files/town-gate.jpg".' } }, ['code', 'name'], a => ai.lookAt(a.code, a.name)),
  tool('add_file', 'Datei hinzufügen', { openWorldHint: true }, 'Adds one file: "text" for a web page (.html) or a text you write, "from_url" for a file on the web that may be used (https), or "base64" for a very small one. The guide says under "files" how to send files straight from a computer.',
    { code, name: { type: 'string', description: 'What it is called in the trail, with its ending: "town-gate.jpg".' }, from_url: { type: 'string' }, text: { type: 'string' }, base64: { type: 'string' } }, ['code', 'name'], a => ai.addFile(a.code, a)),
  tool('remove_file', 'Datei entfernen', AWAY, 'Removes a file that nothing in the trail uses.', { code, name: { type: 'string' } }, ['code', 'name'], a => ai.removeFile(a.code, a.name)),
  tool('check_trail', 'Trail prüfen', READ, 'The check before a trail goes live: everything that would leave a team stranded or confused, part by part.', { code }, ['code'], a => ai.checkTrail(a.code)),
  tool('try_answer', 'Antwort ausprobieren', READ, 'Would this answer open the part? By the same rules as in the game.', { code, key, answer: { type: 'string' } }, ['code', 'key', 'answer'], a => ai.tryAnswer(a.code, a.key, a.answer)),
];

module.exports = function createMcp({ ai, homeOf }) {
  const TOOLS = makeTools(ai), SHOWN = TOOLS.map(({ run, ...t }) => t);
  const fail = (id, code, message, data) => ({ jsonrpc: '2.0', id: id === undefined ? null : id, error: { code, message, ...(data ? { data } : {}) } });
  const isId = v => typeof v === 'string' || typeof v === 'number';

  // What a tool has to say. A mistake of the AI is an answer it can read and act
  // on; only a tool that does not exist is an error of the protocol.
  async function call(params, where) {
    const t = TOOLS.find(x => x.name === params.name), args = params.arguments === undefined || params.arguments === null ? {} : params.arguments;
    if (!t) return { error: [BAD_PARAMS, `Unknown tool: ${String(params.name).slice(0, 60)}`] };
    if (!C.isObj(args)) return { error: [BAD_PARAMS, '"arguments" has to be an object'] };
    const say = (o, isError) => ({ result: { content: [{ type: 'text', text: typeof o === 'string' ? o : JSON.stringify(o) }], isError } });
    try {
      const out = await t.run(args, where);
      if (out && out.picture) return { result: { content: [{ type: 'image', data: out.picture.toString('base64'), mimeType: out.mime }, { type: 'text', text: out.says }], isError: false } };
      return say(out && typeof out.text === 'string' ? out.text : out && typeof out.says === 'string' ? out.says : out, false);
    } catch (e) {
      if (e instanceof AiError) return say({ error: e.message, ...e.more }, true);
      console.error('[at] ai:', e);
      return say({ error: 'Something went wrong on the server. Nothing was saved. Try it once more, and tell the person if it stays that way.' }, true);
    }
  }

  // ── Since July 2026 ──
  // Each request brings its version, and names what it wants in the headers too,
  // so that they and the body must agree.
  const inHeader = v => { const m = /^=\?base64\?([A-Za-z0-9+/=]*)\?=$/.exec(v || ''); return m ? Buffer.from(m[1], 'base64').toString('utf8') : v; };
  async function modern(req, b, where) {
    const meta = C.isObj(b.params) && C.isObj(b.params._meta) ? b.params._meta : {}, said = meta[META + 'protocolVersion'], head = req.get('mcp-protocol-version');
    const no = (status, ...e) => ({ status, body: fail(b.id, ...e) });
    if (typeof said !== 'string' || !C.isObj(meta[META + 'clientCapabilities'])) return no(400, BAD_PARAMS, `Every request needs "${META}protocolVersion" and "${META}clientCapabilities" in params._meta.`);
    if (head !== said) return no(400, HEADERS, `Header mismatch: MCP-Protocol-Version ${head === undefined ? 'is missing' : `'${String(head).slice(0, 40)}' does not match body value '${said.slice(0, 40)}'`}`);
    if (!MODERN.includes(said)) return no(400, VERSION, 'Unsupported protocol version', { supported: [...MODERN, ...OLDER], requested: said.slice(0, 40) });
    if (req.get('mcp-method') !== b.method) return no(400, HEADERS, `Header mismatch: Mcp-Method ${req.get('mcp-method') === undefined ? 'is missing' : 'does not match the body'}`);
    const done = result => ({ status: 200, body: { jsonrpc: '2.0', id: b.id, result: { resultType: 'complete', ...result, _meta: { [META + 'serverInfo']: SERVER } } } });
    if (b.method === 'server/discover') return done({ supportedVersions: [...MODERN, ...OLDER], capabilities: { tools: {} }, instructions: INSTRUCTIONS, ttlMs: 3600000, cacheScope: 'public' });
    if (b.method === 'tools/list') return done({ tools: SHOWN, ttlMs: 3600000, cacheScope: 'public' });
    if (b.method === 'tools/call') {
      if (inHeader(req.get('mcp-name')) !== b.params.name) return no(400, HEADERS, `Header mismatch: Mcp-Name ${req.get('mcp-name') === undefined ? 'is missing' : 'does not match the body'}`);
      const r = await call(b.params, where);
      return r.error ? no(200, ...r.error) : done(r.result);
    }
    return no(404, NO_METHOD, `Method not found: ${b.method.slice(0, 60)}`);
  }

  // ── Before that ──
  async function older(b, where) {
    const params = C.isObj(b.params) ? b.params : {}, done = result => ({ jsonrpc: '2.0', id: b.id, result });
    if (b.method === 'initialize') return done({ protocolVersion: OLDER.includes(params.protocolVersion) ? params.protocolVersion : OLDER[0], capabilities: { tools: {} }, serverInfo: SERVER, instructions: INSTRUCTIONS });
    if (b.method === 'ping') return done({});
    if (b.method === 'tools/list') return done({ tools: SHOWN });
    if (b.method === 'tools/call') { const r = await call(params, where); return r.error ? fail(b.id, ...r.error) : done(r.result); }
    return fail(b.id, NO_METHOD, `Method not found: ${b.method.slice(0, 60)}`);
  }

  // A page in somebody's browser has no business here.
  const stranger = req => { const o = req.get('origin'); if (!o) return false; try { return new URL(o).host !== req.get('host'); } catch (e) { return true; } };

  async function answer(req, res, where) {
    res.setHeader('Cache-Control', 'no-store');
    if (stranger(req)) return res.status(403).json({ jsonrpc: '2.0', error: { code: PARSE, message: 'Origin not allowed' } });
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).type('text/plain; charset=utf-8').send('AdventureTrail\n\nDiese Adresse ist für eine KI, nicht für den Browser. Wie man sie verbindet, steht im Studio in den Trail-Einstellungen auf der Seite "KI".\n\nThis address is for an AI, not for a browser. How to connect it is in the studio, in the settings of a trail, on the page "KI".\n');
    }
    const b = req.body, fits = m => C.isObj(m) && m.jsonrpc === '2.0' && typeof m.method === 'string' && (m.id === undefined || isId(m.id));
    if (Array.isArray(b)) {                              // several at once, as in the spring of 2025
      if (!b.length || b.length > 20 || !b.every(fits)) return res.status(400).json(fail(null, PARSE, 'Invalid request'));
      const out = []; for (const m of b) if (m.id !== undefined) out.push(await older(m, where));
      return out.length ? res.json(out) : res.status(202).end();
    }
    if (!fits(b)) return res.status(400).json(fail(C.isObj(b) && isId(b.id) ? b.id : null, PARSE, 'Invalid request'));
    if (b.id === undefined) return res.status(202).end();  // it only tells us something
    const head = req.get('mcp-protocol-version'), meta = C.isObj(b.params) && C.isObj(b.params._meta) ? b.params._meta : {};
    if (meta[META + 'protocolVersion'] !== undefined || MODERN.includes(head) || b.method === 'server/discover') { const r = await modern(req, b, where); return res.status(r.status).json(r.body); }
    if (head !== undefined && !OLDER.includes(head)) return res.status(400).json(fail(b.id, VERSION, 'Unsupported protocol version', { supported: [...MODERN, ...OLDER], requested: String(head).slice(0, 40) }));
    return res.json(await older(b, where));
  }
  return (req, res) => {
    const base = homeOf(req);
    answer(req, res, { base, upload: base + '/api/at/ai/files' }).catch(e => { console.error('[at] mcp:', e); if (!res.headersSent) res.status(500).json(fail(null, -32603, 'Internal error')); });
  };
};
