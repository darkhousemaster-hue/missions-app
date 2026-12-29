// What an AI may do on a trail. How it talks to us is in mcp.js.
//
// It is let in by the code of one trail and works on that trail alone, and only
// while the trail is a draft. It never sees another trail, a team, a key or a
// result, and it can not start, sell or delete a trail.
//
// Parts come and go in the words of a trail file and through the checks of an
// import, so what the studio would not take is not taken here either, and every
// problem is named. A call saves all it was given or nothing.
//
// Several people may use one code at the same time, and somebody may sit in the
// studio. So every part has a version. Who changes one names the version they
// read, and is told when somebody was faster. How the trail was before an AI
// began is kept, and can be put back in the studio.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const at = require('./db.js');
const C = require('./clean.js');
const TF = require('./trail-file.js');
const { fetchFile, FetchError } = require('./fetch-file.js');

const MAX_AT_ONCE = 40, MAX_TOLD = 40, MAX_TEXT = 60000, MAX_UPLOAD = 100 * C.MB, MAX_LOOK = 1 * C.MB;
const PAUSE = 30 * 60000, COPY_AGE = 3600000, COPY_DAYS = 14 * 86400000;
const NEW = 900000000;                                  // the place of a part that has no row yet
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const BY_LANG = ['title', 'task', 'arrive', 'depart', 'answers'];   // a language that is given is added to the others
const STUDIO = ['x', 'y', 'style', 'order_index'];      // where a card lies on the canvas is not the AI's matter

class AiError extends Error {
  constructor(message, more) { super(message); this.more = more || {}; }
}

module.exports = function createAi({ UPLOAD_DIR, trailFile, check, judge, dropUnused, unlinkRel, fetcher = fetchFile }) {
  const AT_DIR = path.join(UPLOAD_DIR, 'at');
  const stamp = o => crypto.createHash('sha1').update(JSON.stringify(o)).digest('hex').slice(0, 8);
  const shared = rel => /^at\/d-/.test(rel);
  const pathsIn = o => new Set((JSON.stringify(o) || '').match(/at\/[A-Za-z0-9._-]+/g) || []);
  const namesIn = o => new Set((JSON.stringify(o) || '').match(/files\/[A-Za-z0-9._-]+/g) || []);
  const some = (list, n = 8) => list.slice(0, n).join(', ') + (list.length > n ? ` und ${list.length - n} weitere` : '');

  // ── The door ───────────────────────────────────────────────────────────────
  function door(code) {
    const trail = at.trailOfAi(code);
    if (!trail) throw new AiError('This code opens no trail. Ask the person for the code of the trail: it stands in the AdventureTrail studio, in the settings of the trail, on the page "KI". When a new code is made there, the old one stops working.');
    if (trail.status !== 'draft') throw new AiError(`The trail "${trail.name}" is not a draft any more, its status is "${trail.status}". An AI can only work on a draft, because teams may be playing the others. Tell the person. They can set it back to "draft" in the studio, under "Schlüssel".`);
    at.touchAi(trail.id);
    return trail;
  }

  // ── The trail as an AI reads it ────────────────────────────────────────────
  // Keys and file names stay from the first time on, so that a part is found
  // again although its title has changed.
  function now(trail) {
    const known = new Map(at.listAiFiles(trail.id).map(f => [f.path, f.name]));
    const t = trailFile.tellTrail(trail.id, known);
    at.inTx(() => {
      for (const n of t.nodes) if (n.file_key !== t.keyOf.get(n.id)) at.nameNode(n.id, t.keyOf.get(n.id));
      for (const list of t.finds.values()) for (const a of list) if (a.file_key !== t.findKeys.get(a.id)) at.nameAsset(a.id, t.findKeys.get(a.id));
      for (const [rel, f] of t.files) if (!known.has(rel)) at.nameAiFile(trail.id, rel, f.name);
    });
    const ways = new Map(t.nodes.map(n => [n.id, []]));
    for (const e of t.edges) if (ways.has(e.from_node) && t.keyOf.has(e.to_node)) ways.get(e.from_node).push({ to: t.keyOf.get(e.to_node), label: e.label, branch_key: e.branch_key || null });
    const parts = t.out.nodes.map((n, i) => {
      const part = { ...n, leads_to: ways.get(t.nodes[i].id) };
      for (const k of STUDIO) delete part[k];
      return { id: t.nodes[i].id, key: n.key, part, version: stamp(part) };
    });
    return { own: t.out.trail, version: stamp(t.out.trail), parts, byKey: new Map(parts.map(p => [p.key, p])), byId: new Map(parts.map(p => [p.id, p])), files: t.files, bytes: t.bytes, lost: t.lost };
  }

  // Only what is set: that is quicker to read, and what is not there has its
  // usual value. In a page and in the look of a trail "nothing" and "no" say
  // something, so those stay whole.
  const none = v => v === undefined || v === null || v === '' || v === false || (Array.isArray(v) ? !v.length : C.isObj(v) && !Object.keys(v).length);
  const lean = v => Array.isArray(v) ? v.map(lean) : C.isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'design' || k === 'theme' ? x : lean(x)]).filter(([, x]) => !none(x))) : v;
  const USUAL = { radius_m: 45, accuracy_max: 80, nav_mode: 'none', story_media: 'text', points: 0, skip_after_min: 0 };
  function show(p) {
    const out = lean(p.part);
    for (const [k, v] of Object.entries(USUAL)) if (out[k] === v) delete out[k];
    if (out.trigger_kind !== 'answer' || out.riddle) delete out.answer_match;
    for (const a of out.assets || []) if (a.preload === (['link', 'phone', 'email', 'note', 'file'].includes(a.kind) ? undefined : 1)) delete a.preload;
    if (out.leads_to) out.leads_to = out.leads_to.map(w => Object.keys(w).length === 1 ? w.to : w);
    return { version: p.version, ...out };
  }
  const words = (o, trail) => { const t = at.pick(o, trail.langs[0]); return typeof t === 'string' ? t : ''; };
  const brief = (p, trail) => {
    const n = p.part, form = n.riddle ? n.riddle.form : '';
    return lean({ key: p.key, kind: n.kind, title: words(n.title, trail), opens: form || (n.trigger_kind === 'none' ? '' : n.trigger_kind), gives: (n.gives || {}).id, points: n.points || '', hints: n.hints.length || '', finds: n.assets.length || '',
      page: !!(n.design && n.design.page), leads_to: n.leads_to.map(w => w.to), version: p.version });
  };
  // The check before going live, with the names an AI knows the parts by.
  function checked(trail, s, only) {
    const list = check(trail).issues.map(i => lean({ level: i.level === 'error' ? 'error' : 'warning', part: i.node ? (s.byId.get(i.node) || {}).key : '', says: i.msg }));
    for (const w of new Set(s.lost)) list.push({ level: 'error', says: `Auf dem Server fehlt ${w}.` });
    const mine = only ? list.filter(i => only.has(i.part)) : list;
    const out = { errors: list.filter(i => i.level === 'error').length, warnings: list.filter(i => i.level !== 'error').length };
    if (mine.length) out[only ? 'about_these_parts' : 'issues'] = mine.slice(0, MAX_TOLD);
    if (mine.length > MAX_TOLD) out.more = mine.length - MAX_TOLD;
    return out;
  }

  function openTrail(code, base) {
    const trail = door(code), s = now(trail), used = new Set([...s.files.values()].map(f => f.name));
    const waiting = at.listAiFiles(trail.id).filter(f => f.given && !used.has(f.name)).map(f => f.name);
    return { trail: { version: s.version, ...lean(s.own) }, parts: s.parts.map(p => brief(p, trail)), ...(waiting.length ? { files_nothing_uses_yet: waiting } : {}), check: checked(trail, s), studio: `${base}/at-studio.html?trail=${trail.id}` };
  }

  function readParts(code, keys) {
    const trail = door(code), s = now(trail), want = Array.isArray(keys) && keys.length ? [...new Set(keys.map(String))] : s.parts.map(p => p.key);
    const out = { parts: [] }, missing = want.filter(k => !s.byKey.has(k)), later = [];
    let size = 0;
    for (const k of want) {
      const p = s.byKey.get(k); if (!p) continue;
      const one = show(p), n = JSON.stringify(one).length;
      if (out.parts.length && size + n > MAX_TEXT) { later.push(k); continue; }
      size += n; out.parts.push(one);
    }
    if (missing.length) out.unknown_keys = missing.slice(0, 50);
    if (later.length) out.too_much_for_one_answer = later;
    return out;
  }

  // ── Files ──────────────────────────────────────────────────────────────────
  // What a stored file is, by its first bytes, as the import looks at it.
  function look(rel, name) {
    const file = path.join(UPLOAD_DIR, rel), b = Buffer.alloc(65600);
    let n = 0, size = 0;
    try { const fd = fs.openSync(file, 'r'); try { n = fs.readSync(fd, b, 0, b.length, 0); size = fs.fstatSync(fd).size; } finally { fs.closeSync(fd); } } catch (e) { return null; }
    const head = b.subarray(0, n);
    return { name, size, kind: C.sniffMore(head), binary: head.subarray(0, 4096).includes(0) };
  }
  // The files of a trail by name. One name can stand for several stored files,
  // each with the same content: a find keeps a file of its own.
  function shelf(trail) {
    const paths = new Map(), seen = new Map();
    for (const f of at.listAiFiles(trail.id)) if (C.dFile(f.path)) paths.set(f.name, [...(paths.get(f.name) || []), f.path]);
    return { get(name) {
      if (!seen.has(name)) {
        const list = (paths.get(name) || []).filter(p => fs.existsSync(path.join(UPLOAD_DIR, p))), f = list.length ? look(list[0], name) : null;
        seen.set(name, f && { ...f, paths: list });
      }
      return seen.get(name) || undefined;
    } };
  }
  // Turns the name of a file into the path it is stored under in its place. What
  // stood in the part already stays where it is; anything else is looked at and
  // gets a file of its own where a find or a recording needs one.
  function taker(files, had, jobs) {
    const kept = new Set(), made = new Map();
    return (v, want, say, what, forAll) => {
      if (v === undefined || v === null || v === '') return '';
      if (typeof v !== 'string' || !v.startsWith('files/')) { say(`${what} muss eine Datei dieses Trails sein, zum Beispiel "files/bild.jpg"`); return ''; }
      const f = files.get(v), w = TF.WANT[want];
      if (!f) { say(`die Datei „${v.slice(0, 130)}“ (${what}) gibt es in diesem Trail nicht. Zuerst hinzufügen`); return ''; }
      const mine = f.paths.find(p => had.has(p) && shared(p) === !!forAll && !kept.has(p));
      if (mine) { if (!forAll) kept.add(mine); return mine; }
      const ext = TF.fits(f, w);
      if (!ext) { say(`„${v}“ (${what}) ist ${w.is}`); return ''; }
      if (f.size > w.max) { say(`„${v}“ (${what}) hat ${TF.size(f.size)}, erlaubt sind ${TF.size(w.max)}`); return ''; }
      if (forAll) {
        const there = f.paths.find(p => shared(p) && path.extname(p) === ext) || made.get(v + ext);
        if (there) return there;
      }
      const rel = `at/${forAll ? 'd-' : ''}${crypto.randomUUID()}${ext}`;
      if (forAll) made.set(v + ext, rel);
      jobs.push({ from: path.join(UPLOAD_DIR, f.paths[0]), to: rel, name: v, size: f.size });
      return rel;
    };
  }
  // Inside a transaction: the copies are made, or nothing is saved.
  function doJobs(trail, jobs, moved) {
    if (jobs.length) fs.mkdirSync(AT_DIR, { recursive: true });
    for (const j of jobs) {
      const to = path.join(UPLOAD_DIR, j.to);
      moved.push(to); fs.copyFileSync(j.from, to);
      at.nameAiFile(trail.id, j.to, j.name);
    }
  }
  function roomFor(s, jobs, say) {
    const bytes = s.bytes + jobs.reduce((n, j) => n + j.size, 0), count = s.files.size + jobs.length;
    if (count > TF.MAX_FILES || bytes > TF.MAX_BYTES) say(`der Trail hätte damit ${count} Dateien mit ${TF.size(bytes)}. Erlaubt sind ${TF.MAX_FILES} und ${TF.size(TF.MAX_BYTES)}`);
  }
  // Files a change has left behind. unlinkRel and dropUnused spare what an
  // earlier state of the trail still names.
  function clear(paths) {
    const list = [...paths].filter(C.dFile);
    if (!list.length) return;
    for (const p of list) if (!shared(p) && !at.usesFile(p)) unlinkRel(p);
    dropUnused(list.filter(shared));
  }

  // ── Changing ───────────────────────────────────────────────────────────────
  // The languages that are given take their place among the others. One that is null
  // goes: what is empty is not kept.
  const byLang = (old, given) => ({ ...(C.isObj(old) ? old : {}), ...given });
  function sayer(problems, notes) {
    const told = (where, list) => m => { if (list.length < MAX_TOLD) list.push(where ? `${where}: ${m}` : m); };
    const make = where => Object.assign(told(where, problems), { note: told(where, notes), at: more => make(where + ', ' + more) });
    return make;
  }
  // How the trail was before an AI began, which is when none has changed anything for
  // a while, and once an hour while it works.
  function keepCopy(trail, s) {
    const ai = at.getAi(trail.id) || {}, last = at.listAiCopies(trail.id)[0], t = Date.now();
    const working = !!ai.changed_at && t - ai.changed_at < PAUSE;
    if (!s.parts.length || (working && last && t - last.at < COPY_AGE)) return;
    at.keepAiCopy(trail.id, working ? 'mid' : 'ai');
    clear(at.oldAiCopies(trail.id, t - COPY_DAYS));
  }
  // The version is asked for, so nobody writes over what they have not read.
  function stale(s, given, what) {
    const list = [], state = [];
    for (const { key, version } of given) {
      const cur = s.byKey.get(key);
      if (!cur) { if (version) list.push(`${what} "${key}": there is no part with this key any more, somebody has removed it.`); continue; }
      if (version === cur.version) continue;
      list.push(version ? `${what} "${key}": somebody else has changed it since you read it.` : `${what} "${key}" exists already. Send its "version" with the change, so that nobody's work is written over.`);
      state.push(show(cur));
    }
    if (list.length) throw new AiError('Nothing was saved.', { problems: list, ...(state.length ? { as_it_is_now: state.slice(0, 10), what_to_do: 'Look at how these parts are now, bring your change into that, and send it again with the new version.' } : {}) });
  }

  // A row for every find: one that keeps its key and kind stays the same row,
  // since runs and buttons of the page go by its number.
  function writeFinds(nodeId, wanted) {
    const old = new Map(at.listAssets(nodeId).map(a => [a.file_key, a])), ids = [];
    wanted.forEach((a, i) => {
      const was = old.get(a.file_key);
      if (was && was.kind === a.kind) {
        old.delete(a.file_key);
        at.updateAsset(was.id, { title: a.title, path: a.path || '', ref: a.ref === undefined ? null : a.ref, body: a.body || {}, meta: a.meta || {}, appear_when: a.appear_when || {}, preload: a.preload });
        ids.push(was.id);
      } else { const id = at.addAsset(nodeId, a); at.nameAsset(id, a.file_key); ids.push(id); }
      at.orderAsset(ids[i], i);
    });
    for (const a of old.values()) at.deleteAsset(a.id);
    return ids;
  }
  // Where new cards lie on the canvas: below the part that leads to them, beside
  // what is there already.
  function place(trail, fresh) {
    const nodes = at.listNodes(trail.id), edges = at.listEdges(trail.id), isNew = new Set(fresh), W = 206, H = 158;
    if (nodes.every(n => isNew.has(n.id))) {
      const no = new Map(nodes.map((n, i) => [n.id, i + 1]));
      trailFile.layOut(nodes, edges.map(e => ({ from: no.get(e.from_node), to: no.get(e.to_node) })));
      nodes.forEach(n => at.updateNode(n.id, { x: n.x, y: n.y }));
      return;
    }
    const done = nodes.filter(n => !isNew.has(n.id)), at0 = id => done.find(n => n.id === id);
    for (const n of nodes.filter(x => isNew.has(x.id)).sort((a, b) => fresh.indexOf(a.id) - fresh.indexOf(b.id))) {
      const above = edges.filter(e => e.to_node === n.id).map(e => at0(e.from_node)).find(Boolean), below = edges.filter(e => e.from_node === n.id).map(e => at0(e.to_node)).find(Boolean);
      n.x = above ? above.x : below ? below.x + W : 40;
      n.y = above ? above.y + H : below ? below.y : Math.max(...done.map(d => d.y)) + H;
      while (done.some(d => Math.abs(d.x - n.x) < W - 16 && Math.abs(d.y - n.y) < H - 18)) n.x += W;
      done.push(n); at.updateNode(n.id, { x: n.x, y: n.y });
    }
  }

  function saveParts(code, given) {
    const trail = door(code), s = now(trail);
    if (!Array.isArray(given) || !given.length) throw new AiError('"parts" has to be a list with at least one part.');
    if (given.length > MAX_AT_ONCE) throw new AiError(`At most ${MAX_AT_ONCE} parts at once. Send the others in a second call.`);
    const problems = [], notes = [], make = sayer(problems, notes), top = make('');

    const keys = new Set(), plan = [];
    given.forEach((g, i) => {
      if (!C.isObj(g)) return top(`Baustein ${i + 1} ist leer`);
      const { version, leads_to, ...fields } = g;
      if (typeof g.key !== 'string' || !TF.KEY.test(g.key)) return top(`Baustein ${i + 1} braucht einen „key“ aus Buchstaben, Ziffern, - und _`);
      if (keys.has(g.key)) return top(`Baustein ${i + 1}: „${g.key}“ steht zweimal in dieser Liste`);
      keys.add(g.key);
      for (const k of STUDIO) delete fields[k];
      plan.push({ key: g.key, version, ways: leads_to, fields, cur: s.byKey.get(g.key) || null });
    });
    if (problems.length) throw new AiError('Nothing was saved.', { problems });
    stale(s, plan, 'Part');
    if (s.parts.length + plan.filter(p => !p.cur).length > TF.MAX_PARTS) throw new AiError(`A trail has at most ${TF.MAX_PARTS} parts.`);

    // Every key a button or a way may name: parts that exist by their number, new
    // ones by a place that is filled in as soon as they have one.
    const partNo = new Map(s.parts.map(p => [p.key, p.id])), files = shelf(trail), jobs = [];
    plan.forEach((p, i) => { if (!p.cur) partNo.set(p.key, NEW + i); });
    for (const p of plan) {
      const row = p.cur && at.getNode(p.cur.id);
      p.had = row ? pathsIn([row, at.listAssets(row.id)]) : new Set();
      // A new part begins as one made in the studio does.
      const { leads_to, ...before } = p.cur ? p.cur.part : { answer_match: 'typos', ...(p.fields.kind === 'nav' ? { nav_mode: 'distance' } : {}) }, full = { ...before, ...p.fields };
      for (const k of BY_LANG) if (C.isObj(full[k])) full[k] = byLang(before[k], full[k]);
      const say = make(trailFile.labelOf(full, trail.langs));
      p.out = trailFile.readPart(full, { trail, files, take: taker(files, p.had, jobs), partNo }, say);
      // The word an AI guesses before it has read the guide.
      const guess = p.ways === undefined && ['to', 'next', 'ways', 'edges', 'links'].find(k => k in p.fields);
      if (guess) say.note(`the keys of the parts that come next belong in "leads_to", not in "${guess}"`);
      for (const k of STUDIO) delete p.out[k];
      if (p.ways !== undefined) {
        const pairs = new Set();
        p.ways = C.listIn(p.ways, 40, say, '„leads_to“').map(w => trailFile.readWay({ from: p.key, ...(C.isObj(w) ? { to: w.to, label: w.label, branch_key: w.branch_key } : { to: w }) }, partNo, pairs, say)).filter(Boolean);
      }
    }
    roomFor(s, jobs, top);
    if (problems.length) throw new AiError('Nothing was saved. Correct this and send the call again.', { problems, ...(notes.length ? { notes } : {}) });

    keepCopy(trail, s);
    const moved = [], fresh = [];
    try {
      at.inTx(() => {
        plan.forEach(p => {
          p.id = p.cur ? p.cur.id : at.createNode(trail.id, { kind: p.out.kind, title: p.out.title, x: 40, y: 30 });
          if (!p.cur) { fresh.push(p.id); at.nameNode(p.id, p.key); }
        });
        const real = no => no >= NEW ? plan[no - NEW].id : no;
        for (const p of plan) {
          const { assets, hints, file_key, ...fields } = p.out, finds = writeFinds(p.id, assets);
          for (const l of (fields.design && fields.design.layers) || []) {
            if (l.action && l.action.do === 'asset') l.action.asset = finds[l.action.asset - 1] || 0;
            if (l.action && l.action.do === 'branch') l.action.to = real(l.action.to);
          }
          at.updateNode(p.id, fields); at.setHints(p.id, hints);
          if (p.ways) {
            for (const e of at.listEdges(trail.id)) if (e.from_node === p.id) at.removeEdge(e.from_node, e.to_node);
            for (const w of p.ways) at.addEdge(trail.id, p.id, real(w.to), w.label, w.branch_key);
          }
        }
        if (fresh.length) place(trail, fresh);
        at.markAi(trail.id, plan.map(p => p.id));
        doJobs(trail, jobs, moved);
        const say = list => some(list.map(p => `„${words(p.out.title, trail) || p.key}“`));
        const a = plan.filter(p => !p.cur), b = plan.filter(p => p.cur);
        at.logAi(trail.id, [a.length && `${a.length === 1 ? 'Neuer Baustein' : a.length + ' neue Bausteine'}: ${say(a)}`, b.length && `${b.length === 1 ? 'Geändert' : b.length + ' Bausteine geändert'}: ${say(b)}`].filter(Boolean).join('. '));
      });
    } catch (e) { for (const f of moved) { try { fs.unlinkSync(f); } catch (x) {} } throw e; }

    const left = new Set();
    for (const p of plan) { const has = pathsIn([at.getNode(p.id), at.listAssets(p.id)]); for (const f of p.had) if (!has.has(f)) left.add(f); }
    clear(left);
    const after = now(trail);
    return { saved: plan.map(p => lean({ key: p.key, version: after.byKey.get(p.key).version, new: !p.cur })), ...(notes.length ? { notes } : {}), check: checked(trail, after, keys) };
  }

  function removeParts(code, given) {
    const trail = door(code), s = now(trail);
    if (!Array.isArray(given) || !given.length) throw new AiError('"parts" has to be a list, each with the "key" and the "version" of a part.');
    const list = [...new Map(given.filter(C.isObj).map(g => [String(g.key), { key: String(g.key), version: g.version }])).values()], gone = list.filter(g => !s.byKey.has(g.key));
    if (gone.length) throw new AiError('Nothing was removed.', { problems: gone.map(g => `There is no part with the key "${g.key.slice(0, 64)}".`) });
    stale(s, list, 'Part');
    keepCopy(trail, s);
    const ids = list.map(g => s.byKey.get(g.key).id), left = new Set(ids.flatMap(id => [...pathsIn([at.getNode(id), at.listAssets(id)])]));
    at.inTx(() => {
      ids.forEach(at.deleteNode); at.markAi(trail.id, []);
      at.logAi(trail.id, `${ids.length === 1 ? 'Entfernt' : ids.length + ' Bausteine entfernt'}: ${some(list.map(g => `„${words(s.byKey.get(g.key).part.title, trail) || g.key}“`))}`);
    });
    clear(left);
    const after = now(trail);
    return { removed: list.map(g => g.key), check: checked(trail, after) };
  }

  const OF_TRAIL = { name: 'Name', city: 'Stadt', langs: 'Sprachen', intro: 'Einstieg', theme: 'Aussehen', sound: 'Ton', scoring: 'Punkte', video: 'Video zum Start', start_lat: 'Startpunkt', start_lng: 'Startpunkt' };
  function saveTrail(code, version, given) {
    const trail = door(code), s = now(trail);
    if (!C.isObj(given) || !Object.keys(given).some(k => OF_TRAIL[k])) throw new AiError(`Nothing was saved. "trail" has to hold fields that can be changed here: ${Object.keys(OF_TRAIL).join(', ')}.`);
    if (version !== s.version) throw new AiError('Nothing was saved.', { problems: [version ? 'Somebody else has changed the settings of the trail since you read them.' : 'Send the "version" of the trail with the change. open_trail gives it.'], as_it_is_now: { version: s.version, ...lean(s.own) } });
    const { version: v, ...fields } = given, full = { ...s.own };
    for (const [k, x] of Object.entries(fields)) full[k] = C.isObj(x) && C.isObj(full[k]) ? { ...full[k], ...x } : x;
    // The welcome can be one text for all languages. The first translation makes
    // it one for each.
    if (C.isObj(fields.intro)) for (const [k, x] of Object.entries(fields.intro)) {
      const old = (s.own.intro || {})[k];
      if (C.isObj(x)) full.intro[k] = byLang(typeof old === 'string' && old ? { [trail.langs[0]]: old } : old, x);
    }
    const problems = [], notes = [], make = sayer(problems, notes), jobs = [], had = pathsIn(trail);
    const out = trailFile.readTrail(full, taker(shelf(trail), had, jobs), make('Trail'));
    roomFor(s, jobs, make(''));
    if (problems.length) throw new AiError('Nothing was saved. Correct this and send the call again.', { problems, ...(notes.length ? { notes } : {}) });
    keepCopy(trail, s);
    const moved = [];
    try {
      at.inTx(() => {
        at.updateTrail(trail.id, out);
        at.forgetMusic(trail.id, out.sound ? out.sound.music.map(m => m.id) : []);
        at.markAi(trail.id, [], true); doJobs(trail, jobs, moved);
        at.logAi(trail.id, `Trail-Einstellungen geändert: ${[...new Set(Object.keys(fields).map(k => OF_TRAIL[k]).filter(Boolean))].join(', ')}`);
      });
    } catch (e) { for (const f of moved) { try { fs.unlinkSync(f); } catch (x) {} } throw e; }
    const has = pathsIn(at.getTrail(trail.id));
    clear([...had].filter(f => !has.has(f)));
    const fresh = at.getTrail(trail.id), after = now(fresh);
    return { saved: { version: after.version }, ...(notes.length ? { notes } : {}), check: checked(fresh, after) };
  }

  // ── Files, from outside ────────────────────────────────────────────────────
  const EXT = { png: ['.png'], jpeg: ['.jpg', '.jpeg'], webp: ['.webp'], gif: ['.gif'], mp4: ['.mp4', '.m4a', '.m4v'], webm: ['.webm'], mp3: ['.mp3'], aac: ['.aac'], wav: ['.wav'], ogg: ['.ogg', '.oga'], pdf: ['.pdf'], glb: ['.glb'], mind: ['.mind'] };
  const IS = { png: 'a PNG picture', jpeg: 'a JPEG picture', webp: 'a WebP picture', gif: 'a GIF picture', mp4: 'an MP4 file', webm: 'a WebM video', mp3: 'an MP3 recording', aac: 'an AAC recording', wav: 'a WAV recording', ogg: 'an OGG recording', pdf: 'a PDF', glb: 'a 3D object (.glb)', mind: 'a pattern (.mind)', zip: 'a ZIP file' };
  const KINDS = { '.png': 'picture', '.jpg': 'picture', '.webp': 'picture', '.gif': 'picture', '.mp4': 'video', '.m4v': 'video', '.webm': 'video', '.mp3': 'sound', '.m4a': 'sound', '.aac': 'sound', '.wav': 'sound', '.ogg': 'sound', '.oga': 'sound', '.pdf': 'PDF', '.glb': '3D object', '.usdz': '3D object', '.html': 'web page', '.mind': 'pattern' };
  const plain = name => String(name === undefined || name === null ? '' : name).trim().replace(/^files\//, '');
  const nameTaken = (trail, name) => at.listAiFiles(trail.id).some(f => f.name.toLowerCase() === name.toLowerCase() && fs.existsSync(path.join(UPLOAD_DIR, f.path)));
  // A file that lies in `tmp` becomes one of the trail's, under this name.
  function keepFile(trail, given, tmp, small) {
    const name = plain(given), f = NAME.test(name) ? look(path.relative(UPLOAD_DIR, tmp), name) : null, ext = path.extname(name).toLowerCase();
    if (!NAME.test(name)) throw new AiError('A file needs a name like "town-gate.jpg": letters, digits, dot, hyphen and underscore, at most 100 of them.');
    if (!f || !f.size) throw new AiError('The file is empty.', { de: `„${name}“ ist leer.` });
    if (/^\.hei[cf]$/.test(ext)) throw new AiError('A trail can not use HEIC, the format of iPhone photos. It has to be a JPEG.', { de: `„${name}“ ist ein iPhone-Foto im Format HEIC. Das können nicht alle Handys zeigen. Bitte als JPEG sichern und nochmals wählen.` });
    const list = f.kind === 'zip' ? ['.zip', '.usdz', '.docx', '.xlsx', '.pptx', '.odt', '.ods', '.odp', '.epub', '.kmz'] : f.kind ? EXT[f.kind] : null;
    if (list && !list.includes(ext)) throw new AiError(`This is ${IS[f.kind]}, so its name has to end with ${list.slice(0, 2).join(' or ')}.`, { de: `Was in „${name}“ steckt, passt nicht zur Endung. Es müsste ${list.slice(0, 2).join(' oder ')} heissen.` });
    if (!list && ['.zip', '.usdz', ...Object.values(EXT).flat()].includes(ext)) throw new AiError(`The name says ${ext}, but that is not what is in this file. It may be broken, or a page with an error message instead of the file.`, { de: `„${name}“ ist keine richtige ${ext.slice(1).toUpperCase()}-Datei. Vielleicht ist sie beschädigt.` });
    if (!list && !(C.PAGE_EXT.test(name) || C.FILE_EXT.test(name)) || (!list && f.binary && C.PAGE_EXT.test(name))) throw new AiError('A trail can not use this kind of file. Pictures (JPEG, PNG, WebP, GIF), sound (MP3, M4A, AAC, WAV), videos (MP4, WebM), PDF, 3D objects (.glb, .usdz), web pages (.html) and downloads like .txt or .csv are fine. SVG is not: draw it as PNG, or put it into an .html page.', { de: `„${name}“ kann ein Trail nicht brauchen. Es gehen Bilder (JPEG, PNG, WebP), Töne (MP3, M4A, WAV), Videos (MP4), PDF, 3D-Objekte (.glb) und Webseiten (.html).` });
    if (nameTaken(trail, 'files/' + name)) throw new AiError(`There is a file "${name}" in this trail already. Choose another name.`);
    const files = at.listAiFiles(trail.id), s = now(trail), waiting = files.filter(x => x.given && !s.files.has(x.path));
    const bytes = s.bytes + f.size + waiting.reduce((n, x) => { try { return n + fs.statSync(path.join(UPLOAD_DIR, x.path)).size; } catch (e) { return n; } }, 0);
    if (s.files.size + waiting.length >= TF.MAX_FILES || bytes > TF.MAX_BYTES) throw new AiError(`A trail has at most ${TF.MAX_FILES} files with ${TF.size(TF.MAX_BYTES)} together. Remove some that nothing uses first.`, { de: `Der Trail ist voll: höchstens ${TF.MAX_FILES} Dateien mit zusammen ${TF.size(TF.MAX_BYTES)}. Zuerst welche entfernen, die niemand braucht.` });
    fs.mkdirSync(AT_DIR, { recursive: true });
    const stored = ext === '.jpeg' ? '.jpg' : ext === '.htm' ? '.html' : ext, rel = `at/d-${crypto.randomUUID()}${stored}`;
    let little = null;
    if (small) { const l = look(path.relative(UPLOAD_DIR, small), 'x'); if (l && l.kind === 'jpeg' && l.size < f.size && l.size <= MAX_LOOK) { little = `at/d-${crypto.randomUUID()}.jpg`; fs.renameSync(small, path.join(UPLOAD_DIR, little)); } }
    fs.renameSync(tmp, path.join(UPLOAD_DIR, rel));
    at.nameAiFile(trail.id, rel, 'files/' + name, { given: 1, small: little });
    return { name: 'files/' + name, kind: KINDS[stored] || 'download', size: TF.size(f.size) };
  }
  // A file somebody gives the AI in the studio. Its name comes from a computer or
  // a phone, so it is made into one that works: "Grosses Tor (2).JPG" is
  // "grosses-tor-2.jpg".
  function putFile(trailId, original, tmp, small) {
    const trail = at.getTrail(trailId), ext = path.extname(String(original)).toLowerCase().replace(/[^a-z0-9.]/g, ''), FOLD = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };
    const base = path.basename(String(original), path.extname(String(original))).normalize('NFC').toLowerCase().replace(/[äöüß]/g, c => FOLD[c]).normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'datei';
    let name = base + ext;
    for (let i = 2; nameTaken(trail, 'files/' + name); i++) name = `${base}-${i}${ext}`;
    return keepFile(trail, name, tmp, small);
  }
  const scratch = () => { fs.mkdirSync(AT_DIR, { recursive: true }); return path.join(AT_DIR, 'in-' + crypto.randomUUID() + '.tmp'); };
  const away = f => { try { fs.unlinkSync(f); } catch (e) {} };
  // What was on its way when the server stopped.
  try { for (const f of fs.readdirSync(AT_DIR)) if (/^in-[0-9a-f-]+\.tmp$/.test(f)) away(path.join(AT_DIR, f)); } catch (e) {}

  async function addFile(code, b) {
    const trail = door(code), ways = ['from_url', 'text', 'base64'].filter(k => typeof b[k] === 'string' && b[k]);
    if (ways.length !== 1) throw new AiError('Give exactly one of "from_url", "text" and "base64".');
    if (!NAME.test(plain(b.name))) throw new AiError('A file needs a name like "town-gate.jpg": letters, digits, dot, hyphen and underscore, at most 100 of them.');
    const tmp = scratch();
    try {
      if (ways[0] === 'from_url') {
        try { await fetcher(b.from_url, tmp, MAX_UPLOAD); }
        catch (e) { if (e instanceof FetchError) throw new AiError(e.message); throw e; }
        door(code);                                        // it may have been closed while the file was on its way
      } else {
        const data = ways[0] === 'text' ? Buffer.from(b.text, 'utf8') : Buffer.from(b.base64, 'base64');
        if (data.length > MAX_UPLOAD) throw new AiError(`A file has at most ${TF.size(MAX_UPLOAD)}.`);
        fs.writeFileSync(tmp, data);
      }
      const out = keepFile(trail, b.name, tmp);
      at.touchAi(trail.id); at.logAi(trail.id, `Datei hinzugefügt: ${out.name.slice(6)}`);
      return { added: out };
    } finally { away(tmp); }
  }
  // A file that comes as the body of a request, from an AI that can run commands.
  async function takeUpload(code, name, req) {
    const trail = door(code);
    if (!NAME.test(plain(name))) throw new AiError('A file needs a name like "town-gate.jpg": letters, digits, dot, hyphen and underscore, at most 100 of them.');
    if (Number(req.headers['content-length']) > MAX_UPLOAD) throw new AiError(`A file has at most ${TF.size(MAX_UPLOAD)}.`);
    if (req._body || req.readableEnded) throw new AiError('Send the file without the content type "application/json".');
    const tmp = scratch();
    try {
      await new Promise((yes, no) => {
        const out = fs.createWriteStream(tmp); let n = 0;
        req.on('data', d => { n += d.length; if (n > MAX_UPLOAD) { req.unpipe(out); out.destroy(); no(new AiError(`A file has at most ${TF.size(MAX_UPLOAD)}.`)); } });
        req.on('error', no); req.on('aborted', () => no(new AiError('The upload broke off.')));
        out.on('error', no); out.on('finish', yes); req.pipe(out);
      });
      door(code);
      const kept = keepFile(trail, name, tmp);
      at.logAi(trail.id, `Datei hinzugefügt: ${kept.name.slice(6)}`);
      return { added: kept };
    } finally { away(tmp); }
  }
  function usedIn(s) {
    const by = new Map(), note = (names, who) => { for (const n of names) by.set(n, [...(by.get(n) || []), who]); };
    note(namesIn(s.own), 'trail'); for (const p of s.parts) note(namesIn(p.part), p.key);
    return by;
  }
  const kindOf = name => KINDS[path.extname(name).toLowerCase()] || 'download';
  function allFiles(trail, s) {
    const used = usedIn(s), out = new Map();
    for (const f of at.listAiFiles(trail.id)) {
      let size = 0; try { size = fs.statSync(path.join(UPLOAD_DIR, f.path)).size; } catch (e) { if (!f.given || !used.has(f.name)) at.forgetAiFile(trail.id, f.path); continue; }
      if (!f.given && !used.has(f.name)) continue;
      const was = out.get(f.name);
      out.set(f.name, { name: f.name, kind: kindOf(f.name), bytes: size, used_in: used.get(f.name) || [], path: f.small || (was && was.small) || f.path, small: f.small || (was && was.small), given: f.given || !!(was && was.given), at: was ? Math.min(was.at, f.at) : f.at });
    }
    return [...out.values()];
  }
  function listFiles(code) {
    const trail = door(code), s = now(trail);
    return { files: allFiles(trail, s).map(f => lean({ name: f.name, kind: f.kind, size: TF.size(f.bytes), used_in: f.used_in })) };
  }
  // What a file shows: a picture as a picture, a page as its text.
  function lookAt(code, given) {
    const trail = door(code), name = 'files/' + plain(given);
    now(trail);
    const rows = at.listAiFiles(trail.id).filter(f => f.name === name && fs.existsSync(path.join(UPLOAD_DIR, f.path)));
    if (!rows.length) throw new AiError(`There is no file "${plain(given).slice(0, 100)}" in this trail. list_files shows all of them.`);
    const f = look(rows[0].path, name), MIME = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
    if (MIME[f.kind]) {
      const little = (rows.find(r => r.small && fs.existsSync(path.join(UPLOAD_DIR, r.small))) || {}).small;
      if (f.size <= MAX_LOOK / 4 || (f.size <= MAX_LOOK && !little)) return { picture: fs.readFileSync(path.join(UPLOAD_DIR, rows[0].path)), mime: MIME[f.kind], says: name };
      if (little) return { picture: fs.readFileSync(path.join(UPLOAD_DIR, little)), mime: 'image/jpeg', says: `${name}, a smaller copy of it` };
      return { says: `${name} is a picture with ${TF.size(f.size)}, too large to be shown here. Ask the person what it shows, or ask them to put it into the studio once more on the page "KI": from there you get a small copy to look at.` };
    }
    if (!f.kind && !f.binary && f.size <= 60000) return { says: fs.readFileSync(path.join(UPLOAD_DIR, rows[0].path), 'utf8') };
    return { says: `${name}: ${kindOf(name)}, ${TF.size(f.size)}. This can not be shown here.` };
  }
  function dropFile(trail, given) {
    const name = 'files/' + plain(given), s = now(trail), f = allFiles(trail, s).find(x => x.name === name);
    if (!f) throw new AiError(`There is no file "${plain(given).slice(0, 100)}" in this trail.`, { de: 'Diese Datei gibt es nicht mehr.' });
    if (f.used_in.length) throw new AiError(`"${name}" is used in ${f.used_in.slice(0, 5).join(', ')}. Take it out there first.`, { used_in: f.used_in, de: `„${name.slice(6)}“ wird im Trail schon gebraucht und bleibt.` });
    for (const r of at.listAiFiles(trail.id).filter(x => x.name === name)) {
      at.forgetAiFile(trail.id, r.path);
      clear([r.path, r.small].filter(Boolean));
    }
    return { removed: name };
  }
  function removeFile(code, name) {
    const trail = door(code), out = dropFile(trail, name);
    at.logAi(trail.id, `Datei entfernt: ${out.removed.slice(6)}`);
    return out;
  }

  // ── Asking ─────────────────────────────────────────────────────────────────
  const checkTrail = code => { const trail = door(code); return checked(trail, now(trail)); };
  function tryAnswer(code, key, answer) {
    const trail = door(code), p = now(trail).byKey.get(String(key));
    if (!p) throw new AiError(`There is no part with the key "${String(key).slice(0, 64)}".`);
    const n = at.getNode(p.id);
    if (n.trigger_kind !== 'answer' || n.riddle) throw new AiError(`"${p.key}" is not opened with a typed answer.`);
    return judge(n, String(answer === undefined || answer === null ? '' : answer).trim());
  }

  // ── For the studio ─────────────────────────────────────────────────────────
  function overview(trailId) {
    const trail = at.getTrail(trailId); if (!trail) return null;
    const ai = at.getAi(trail.id);
    return { code: ai ? ai.code : null, created_at: ai ? Number(ai.created_at) : null, used_at: ai && ai.used_at ? Number(ai.used_at) : null, changed_at: ai && ai.changed_at ? Number(ai.changed_at) : null, draft: trail.status === 'draft',
      log: at.listAiLog(trail.id), copies: at.listAiCopies(trail.id), files: at.listAiFiles(trail.id).some(f => f.given) ? allFiles(trail, now(trail)).filter(f => f.given).map(f => lean({ name: f.name.slice(6), kind: f.kind, bytes: f.bytes, used: f.used_in.length > 0, picture: f.kind === 'picture' ? '/uploads/' + f.path : '' })) : [] };
  }
  function goBack(trailId, copyId) {
    const trail = at.getTrail(trailId);
    if (!trail || !at.listAiCopies(trail.id).some(c => c.id === Number(copyId))) return false;
    at.keepAiCopy(trail.id, 'back');
    const ok = at.goBackAi(trail.id, copyId);
    if (ok) { at.logAi(trail.id, 'Früherer Stand zurückgeholt'); clear(at.oldAiCopies(trail.id, Date.now() - COPY_DAYS)); }
    return ok;
  }

  // Every file that is only there for the AI or for going back. Whoever deletes the
  // trail deletes these too.
  const allOf = trailId => new Set([...at.listAiFiles(trailId).flatMap(f => [f.path, f.small]), ...at.oldAiCopies(trailId, Date.now() + 1000)].filter(Boolean));
  // Earlier states nobody will want any more, also of trails no AI comes back to.
  function sweep() { for (const t of at.listTrails()) clear(at.oldAiCopies(t.id, Date.now() - COPY_DAYS)); }
  try { sweep(); } catch (e) { console.error('[at] ai:', e.message); }

  return { AiError, openTrail, readParts, saveParts, removeParts, saveTrail, listFiles, lookAt, addFile, removeFile, checkTrail, tryAnswer, takeUpload,
    overview, goBack, putFile, dropFile, allOf, clear };
};
module.exports.AiError = AiError;
