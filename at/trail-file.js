// A whole trail as one file: a ZIP with trail.json and the uploads it uses.
// For keeping a copy, for moving a trail to another server, and for building
// one outside the studio.
//
// In the file nothing carries a database number. Parts and finds go by a "key",
// and every upload by its name in the ZIP, "files/...". An import turns those
// back into rows and stored files with new random names.
//
// An import checks everything before it stores anything, with the same checks
// an upload in the studio goes through, and it reports every problem it finds
// at once, with the part, the find and the file: a trail file is written by
// hand or by a program, and fixing one line per attempt would take all day.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const at = require('./db.js');
const C = require('./clean.js');
const { MATCHES } = require('./answers.js');
const { openZip, ZipError } = require('./zip.js');

const MAX_FILES = 400, MAX_BYTES = 200 * C.MB, MAX_JSON = 8 * C.MB;
const MAX_PARTS = 300, MAX_FINDS = 60, MAX_HINTS = 20, MAX_EDGES = 1500, MAX_TOLD = 40;
const TEXT = 50000;

const PART_KINDS = ['start', 'station', 'riddle', 'story', 'arg', 'gate', 'nav', 'end'];
const TRIGGERS = ['answer', 'gps', 'qr', 'code', 'ar', 'none'];
const FIND_KINDS = ['image', 'audio', 'video', 'doc', 'page', 'file', 'model', 'ar', 'link', 'phone', 'email', 'note', 'window', 'overlay', 'dial'];
const KEY = /^[A-Za-z0-9_-]{1,64}$/;
// What each kind of find keeps beside its file. Sizes are counted, not copied.
const META = { page: ['display_url'], model: ['usdz', 'sample'], email: ['subject'], note: ['look', 'voice'],
  ar: ['pw', 'ph', 'points', 'quality', 'mind', 'hint', 'sample_pattern', 'show', 'src', 'src_name', 'sample', 'place', 'scale', 'rot'], ...C.TOOL_FIELDS };
const SIZES = ['size', 'usdz_size', 'src_size'];

class TrailFileError extends Error {
  constructor(message, problems) { super(message); this.problems = problems || []; }
}

// ── What may stand where ─────────────────────────────────────────────────────
// kinds: what the first bytes may say, and the extension it is stored under.
const PIC = { png: '.png', jpeg: '.jpg', webp: '.webp' };
const VIDEO = { mp4: '.mp4', webm: '.webm' };
const VOICE = { mp3: '.mp3', mp4: '.m4a', aac: '.aac', wav: '.wav' };
const AUDIO = { ...VOICE, ogg: '.ogg' };
const WANT = {
  picture: { kinds: PIC, max: C.PICTURE_MAX, is: 'kein Bild (JPEG, PNG oder WebP)' },
  image: { kinds: { ...PIC, gif: '.gif' }, max: MAX_BYTES, is: 'kein Bild (JPEG, PNG, WebP oder GIF)' },
  layer: { kinds: { ...PIC, gif: '.gif' }, max: C.PICTURE_MAX, is: 'kein Bild (JPEG, PNG, WebP oder GIF)' },
  voice: { kinds: VOICE, max: C.SOUND_MAX, is: 'keine Tonaufnahme, die auf jedem Handy läuft (MP3, M4A, AAC oder WAV)' },
  audio: { kinds: AUDIO, max: MAX_BYTES, is: 'keine Tonaufnahme (MP3, M4A, AAC, OGG oder WAV)' },
  video: { kinds: VIDEO, max: MAX_BYTES, is: 'kein Video (MP4 oder WebM)' },
  media: { kinds: { ...AUDIO, ...VIDEO }, max: MAX_BYTES, is: 'weder eine Tonaufnahme noch ein Video' },
  doc: { kinds: { pdf: '.pdf' }, max: MAX_BYTES, is: 'kein PDF' },
  model: { kinds: { glb: '.glb' }, max: C.MODEL_MAX, is: 'kein 3D-Objekt (.glb)' },
  usdz: { kinds: { zip: '.usdz' }, name: /\.usdz$/i, max: C.MODEL_MAX, is: 'kein iPhone-Objekt (.usdz)' },
  mind: { kinds: { mind: '.mind' }, max: C.MIND_MAX, is: 'kein Erkennungsmuster (.mind)' },
  onpattern: { kinds: { glb: '.glb', ...PIC, ...VIDEO }, max: C.AR_VIDEO_MAX, is: 'weder ein 3D-Objekt noch ein Bild oder ein Video' },
  page: { name: C.PAGE_EXT, text: '.html', max: C.PAGE_MAX, is: 'keine Webseite (.html)' },
  file: { name: C.FILE_EXT, kinds: { ...PIC, ...AUDIO, ...VIDEO, gif: '.gif', pdf: '.pdf' }, max: MAX_BYTES, is: 'kein Download, den ein Handy öffnen kann' },
};
const size = n => n >= 10 * C.MB ? Math.round(n / C.MB) + ' MB' : (n / C.MB).toFixed(1).replace('.', ',') + ' MB';
// The extension a file is stored under in this place, or null when it does not
// belong there.
function fits(f, want) {
  if (want === WANT.file) return C.FILE_EXT.test(f.name) ? path.extname(f.name).toLowerCase() : want.kinds[f.kind] || null;
  if (want.name && !want.name.test(f.name)) return null;
  if (want.text) return f.kind === null && !f.binary ? want.text : null;
  if (want === WANT.media && f.kind === 'mp4') return /\.m4a$/i.test(f.name) ? '.m4a' : '.mp4';
  return want.kinds[f.kind] || null;
}

const ENTRY_ERR = { bad_url: 'die Webadresse muss mit https:// oder http:// beginnen', bad_phone: 'die Telefonnummer ist nicht wählbar',
  bad_email: 'die E-Mail-Adresse stimmt nicht', empty_note: 'der Brief hat keinen Text' };
const ZIP_ERR = {
  not_zip: 'Das ist keine ZIP-Datei.', broken: 'Die ZIP-Datei ist beschädigt', zip64: 'Diese ZIP-Datei ist in einem Format für sehr grosse Archive gepackt, das hier nicht geht.',
  too_many: `In der ZIP sind zu viele Dateien. Erlaubt sind ${MAX_FILES}.`, too_big: `Ausgepackt ist die ZIP grösser als ${size(MAX_BYTES)}.`,
  bad_name: 'In der ZIP dürfen nur trail.json und Dateien wie files/bild.jpg liegen, ohne Unterordner, Umlaute oder Leerzeichen. Nicht erlaubt ist',
  twice: 'Diese Datei ist doppelt in der ZIP', encrypted: 'Die ZIP-Datei ist mit einem Passwort geschützt', method: 'Diese Datei ist auf eine Art gepackt, die hier nicht geht',
  missing: 'In der ZIP fehlt',
};
const zipMessage = e => {
  const m = ZIP_ERR[e.code] || ZIP_ERR.broken, d = String(e.detail || '').replace(/[\u0000-\u001f]/g, '?').slice(0, 120);
  return d ? `${m.replace(/\.$/, '')}: „${d}“.` : /[.]$/.test(m) ? m : m + '.';
};

module.exports = function createTrailFile({ UPLOAD_DIR }) {
  const AT_DIR = path.join(UPLOAD_DIR, 'at');

  // ── Import ─────────────────────────────────────────────────────────────────
  async function importTrail(zipFile) {
    const problems = [], notes = [];
    const told = (where, list) => m => { if (list.length < MAX_TOLD) list.push(where ? `${where}: ${m}` : m); };
    const sayer = where => Object.assign(told(where, problems), { note: told(where, notes), at: more => sayer(where + ', ' + more) });
    const top = sayer('');
    const staged = [];                       // unpacked, still beside the upload
    let zip = null;
    const give = () => { if (problems.length) throw new TrailFileError('Der Trail wurde nicht importiert.', problems); };
    try {
      try {
        zip = await openZip(zipFile, { maxFiles: MAX_FILES, maxBytes: MAX_BYTES,
          nameOk: n => n === 'trail.json' || (/^files\/[A-Za-z0-9._-]{1,120}$/.test(n) && !/^files\/\.+$/.test(n)) });
      } catch (e) { if (e instanceof ZipError) throw new TrailFileError(zipMessage(e)); throw e; }
      const unzip = async name => { try { return await zip.read(name); } catch (e) { if (e instanceof ZipError) throw new TrailFileError(zipMessage(e)); throw e; } };

      // The plan itself.
      if (!zip.entries.has('trail.json')) throw new TrailFileError('In der ZIP fehlt trail.json.');
      if (zip.entries.get('trail.json').size > MAX_JSON) throw new TrailFileError(`trail.json ist grösser als ${size(MAX_JSON)}.`);
      let raw;
      try { raw = JSON.parse((await unzip('trail.json')).toString('utf8').replace(/^\uFEFF/, '')); }
      catch (e) { if (e instanceof TrailFileError) throw e; throw new TrailFileError('trail.json ist kein gültiges JSON: ' + String(e.message).slice(0, 160)); }
      if (!C.isObj(raw) || raw.format !== 'at-trail') throw new TrailFileError('Das ist keine Trail-Datei: in trail.json fehlt "format": "at-trail".');
      if (raw.version !== 1) throw new TrailFileError(`Diese Trail-Datei hat die Version ${String(raw.version).slice(0, 20)}. Dieses Studio liest Version 1.`);
      if (!C.isObj(raw.trail)) top('„trail“ fehlt');
      if (!Array.isArray(raw.nodes)) top('„nodes“ fehlt');
      give();

      // Unpack every file the plan names, and look at what it really is.
      const files = new Map();
      for (const name of namesIn(raw, top)) {
        if (!zip.entries.has(name)) continue;          // reported where it is used
        const b = await unzip(name);
        const f = { name, size: b.length, kind: C.sniffMore(b), binary: b.subarray(0, 4096).includes(0), tmp: path.join(path.dirname(zipFile), crypto.randomUUID() + '.tmp'), uses: 0, shared: '' };
        await fs.promises.writeFile(f.tmp, b); staged.push(f.tmp);
        files.set(name, f);
      }

      // A value that names a file of the ZIP, turned into the path it will be
      // stored under. Shared files (page pictures, objects, riddle pictures)
      // are kept once; a find owns its files alone, because deleting the find
      // deletes them.
      const jobs = [];
      let bytes = 0;
      const take = (v, want, say, what, shared) => {
        if (v === undefined || v === null || v === '') return '';
        if (typeof v !== 'string' || !v.startsWith('files/')) { say(`${what} muss eine Datei aus der ZIP sein, zum Beispiel "files/bild.jpg"`); return ''; }
        const f = files.get(v), w = WANT[want];
        if (!f) { say(`die Datei „${v.slice(0, 130)}“ (${what}) fehlt in der ZIP`); return ''; }
        f.uses++;
        const ext = fits(f, w);
        if (!ext) { say(`„${v}“ (${what}) ist ${w.is}`); return ''; }
        if (f.size > w.max) { say(`„${v}“ (${what}) hat ${size(f.size)}, erlaubt sind ${size(w.max)}`); return ''; }
        if (shared && f.shared) return f.shared;
        const rel = `at/${shared ? 'd-' : ''}${crypto.randomUUID()}${ext}`;
        if (shared) f.shared = rel;
        jobs.push({ from: f.tmp, to: rel }); bytes += f.size;
        return rel;
      };

      const trail = readTrail(raw.trail, take, sayer('Trail'));
      const { nodes, edges } = readParts(raw, trail, files, take, top, sayer);
      C.unknown(raw, ['format', 'version', 'trail', 'nodes', 'edges'], top, 'trail.json');
      if (jobs.length > MAX_FILES || bytes > MAX_BYTES) top(`Zusammen sind die Dateien zu viel: ${jobs.length} mit ${size(bytes)}. Erlaubt sind ${MAX_FILES} und ${size(MAX_BYTES)}, jede Verwendung zählt`);
      const idle = [...zip.entries.keys()].filter(n => n !== 'trail.json' && !(files.get(n) || {}).uses);
      if (idle.length && !problems.length) top.note(`${idle.length === 1 ? 'Eine Datei' : idle.length + ' Dateien'} in der ZIP ${idle.length === 1 ? 'wird' : 'werden'} nirgends gebraucht: ${idle.slice(0, 6).join(', ')}${idle.length > 6 ? ' ...' : ''}`);
      give();

      // Everything fits. Rows and files now go in together or not at all.
      const moved = [], last = new Map(jobs.map((j, i) => [j.from, i]));
      let id;
      try {
        fs.mkdirSync(AT_DIR, { recursive: true });
        id = at.addWholeTrail({ trail, nodes, edges }, () => jobs.forEach((j, i) => {
          const to = path.join(UPLOAD_DIR, j.to);
          moved.push(to);
          if (last.get(j.from) === i) fs.renameSync(j.from, to); else fs.copyFileSync(j.from, to);
        }));
      } catch (e) { for (const f of moved) { try { fs.unlinkSync(f); } catch (x) {} } throw e; }
      return { id, name: trail.name, parts: nodes.length, files: jobs.length, notes };
    } finally {
      if (zip) await zip.close();
      for (const f of staged) { try { fs.unlinkSync(f); } catch (e) {} }     // gone already, unless something failed
    }
  }

  // Every name of a file in the plan, wherever it stands.
  function namesIn(raw, say) {
    const out = new Set();
    let deep = false;
    const walk = (v, depth) => {
      if (typeof v === 'string') { if (v.startsWith('files/')) out.add(v); return; }
      if (!v || typeof v !== 'object') return;
      if (depth > 30) { deep = true; return; }
      for (const x of Object.values(v)) walk(x, depth + 1);
    };
    walk(raw, 0);
    if (deep) say('trail.json ist zu tief verschachtelt');
    return out;
  }

  function readTrail(t, take, say) {
    C.unknown(t, ['name', 'city', 'langs', 'intro', 'theme', 'sound', 'scoring', 'video', 'start_lat', 'start_lng'], say, 'der Trail');
    const name = C.textIn(t.name, 120, say, '„name“').trim();
    if (!name) say('„name“ fehlt');
    const langs = [...new Set(C.listIn(t.langs === undefined ? ['de'] : t.langs, 5, say, '„langs“'))].filter(l => {
      if (C.LANGS.includes(l)) return true;
      say(`die Sprache „${String(l).slice(0, 20)}“ gibt es hier nicht. Möglich sind: ${C.LANGS.join(', ')}`); return false;
    });
    if (!langs.length) say('„langs“ braucht mindestens eine Sprache');
    const theme = C.cleanTheme(t.theme, say);
    for (const p of C.themeProblems(theme)) say(`in „theme“ ist „${p.text}“ auf „${p.on}“ zu schwach: ${String(p.ratio).replace('.', ',')} zu 1, nötig sind 4,5 zu 1`);
    const [start_lat, start_lng] = placeIn(t.start_lat, t.start_lng, say, 'der Startpunkt');
    return { name, city: C.textIn(t.city, 80, say, '„city“').trim(), langs: langs.length ? langs : ['de'],
      intro: C.cleanIntro(t.intro, say), theme, sound: soundIn(t.sound, take, say), scoring: C.cleanScoring(t.scoring, say), video_path: take(t.video, 'video', say, 'das Video zum Start') || null, start_lat, start_lng };
  }

  // The music and the short sounds, with the paths they get.
  function soundIn(v, take, say) {
    if (!C.isObj(v)) return C.cleanSound(v, say);
    const s = { ...v };
    if (Array.isArray(s.music)) s.music = s.music.map((m, i) => {
      if (!C.isObj(m)) return m;
      const what = `Musikstück „${String(m.id === undefined ? i + 1 : m.id).slice(0, 24)}“`;
      if (!m.file) say(`${what} braucht eine „file“`);
      return { ...m, file: take(m.file, 'voice', say, what, true) };
    });
    if (C.isObj(s.effects)) s.effects = Object.fromEntries(Object.entries(s.effects).map(([k, f]) => [k, C.EFFECTS.includes(k) ? take(f, 'voice', say, `der kurze Ton „${k}“`, true) : f]));
    return C.cleanSound(s, say);
  }
  function musicIn(v, trail, say) {
    const m = C.cleanMusic(v, say);
    if (m && m !== 'none' && !((trail.sound || {}).music || []).some(x => x.id === m)) say(`„music“ nennt „${m}“, dieses Musikstück hat der Trail nicht`);
    return m;
  }

  // Two numbers or nothing. 0 and 0 is open sea off Africa: whoever writes that
  // means "no place".
  function placeIn(lat, lng, say, what) {
    const none = v => v === undefined || v === null || v === '';
    if (none(lat) && none(lng)) return [null, null];
    if (none(lat) || none(lng)) { say(`${what} braucht „lat“ und „lng“`); return [null, null]; }
    const a = C.numIn(lat, -90, 90, null, say, `${what}: „lat“`), b = C.numIn(lng, -180, 180, null, say, `${what}: „lng“`);
    return a === null || b === null || (a === 0 && b === 0) ? [null, null] : [a, b];
  }

  const labelOf = (n, langs) => { const t = C.isObj(n.title) ? at.pick(n.title, langs[0]) : ''; return `Baustein „${n.key}“${t && typeof t === 'string' ? ` (${t.slice(0, 60)})` : ''}`; };
  function readParts(raw, trail, files, take, top, sayer) {
    const rows = C.listIn(raw.nodes, MAX_PARTS, top, '„nodes“'), partNo = new Map();
    if (!rows.length && Array.isArray(raw.nodes)) top('der Trail hat keine Bausteine');
    rows.forEach((n, i) => {
      if (!C.isObj(n)) return top(`Baustein ${i + 1} ist leer`);
      if (typeof n.key !== 'string' || !KEY.test(n.key)) return top(`Baustein ${i + 1} braucht einen „key“ aus Buchstaben, Ziffern, - und _`);
      if (partNo.has(n.key)) return top(`Baustein ${i + 1}: den „key“ „${n.key}“ gibt es schon`);
      partNo.set(n.key, i + 1);
    });
    if (partNo.size !== rows.length) return { nodes: [], edges: [] };

    const nodes = rows.map(n => readPart(n, { trail, files, take, partNo }, sayer(labelOf(n, trail.langs))));
    // A plan written by hand rarely says where the parts sit on the canvas. All
    // in one spot they would hide each other, so they are laid out by their ways.
    const pairs = new Set();
    const edges = C.listIn(raw.edges, MAX_EDGES, top, '„edges“').map((e, i) => readWay(e, partNo, pairs, sayer(`Verbindung ${i + 1}`))).filter(Boolean);
    if (nodes.length > 1 && nodes.every(n => n.x === nodes[0].x && n.y === nodes[0].y)) layOut(nodes, edges);
    return { nodes, edges };
  }

  // One part, checked, in the shape its row gets. `partNo` knows the number of
  // every part a button of its page may lead to, by key.
  function readPart(n, { trail, files, take, partNo }, say) {
    C.unknown(n, ['key', 'kind', 'title', 'task', 'arrive', 'depart', 'trigger_kind', 'answers', 'answer_case_sensitive', 'answer_match', 'post_code',
      'lat', 'lng', 'radius_m', 'accuracy_max', 'nav_mode', 'story_media', 'story_file', 'x', 'y', 'style', 'points', 'skip_after_min',
      'order_index', 'design', 'gives', 'riddle', 'voice', 'music', 'hints', 'assets'], say, 'der Baustein');
    const kind = C.pickIn(n.kind, PART_KINDS, 'station', say, '„kind“');
    const [lat, lng] = placeIn(n.lat, n.lng, say, 'der Ort');
    const media = C.pickIn(n.story_media, ['text', 'video', 'voice'], 'text', say, '„story_media“');
    const out = {
      file_key: n.key, kind, title: C.i18nIn(n.title, 300, say, '„title“'), task: C.i18nIn(n.task, TEXT, say, '„task“'),
      arrive: C.i18nIn(n.arrive, TEXT, say, '„arrive“'), depart: C.i18nIn(n.depart, TEXT, say, '„depart“'),
      trigger_kind: C.pickIn(n.trigger_kind, TRIGGERS, ['station', 'riddle'].includes(kind) ? 'answer' : 'none', say, '„trigger_kind“'),
      answers: answersIn(n.answers, say), answer_case_sensitive: n.answer_case_sensitive ? 1 : 0,
      answer_match: C.pickIn(n.answer_match, MATCHES, 'exact', say, '„answer_match“'),
      post_code: C.textIn(n.post_code, 40, say, '„post_code“').trim() || null, lat, lng,
      radius_m: Math.round(C.numIn(n.radius_m, 1, 100000, 45, say, '„radius_m“')),
      accuracy_max: Math.round(C.numIn(n.accuracy_max, 1, 100000, 80, say, '„accuracy_max“')),
      nav_mode: C.pickIn(n.nav_mode, ['none', 'distance', 'arrow'], 'none', say, '„nav_mode“'),
      story_media: media, story_media_path: take(n.story_file, media === 'video' ? 'video' : media === 'voice' ? 'audio' : 'media', say, '„story_file“') || null,
      x: Math.round(C.numIn(n.x, 0, 100000, 0, say, '„x“')), y: Math.round(C.numIn(n.y, 0, 100000, 0, say, '„y“')),
      style: styleIn(n.style, say), points: Math.round(C.numIn(n.points, 0, 1000000, 0, say, '„points“')),
      skip_after_min: Math.round(C.numIn(n.skip_after_min, 0, 100000, 0, say, '„skip_after_min“')),
      order_index: Math.round(C.numIn(n.order_index, 0, 1000000, 0, say, '„order_index“')),
      gives: C.isObj(n.gives) ? C.cleanGives({ ...n.gives, image: take(n.gives.image, 'picture', say, 'das Bild in „gives“', true) }, say) : C.cleanGives(n.gives, say),
      riddle: riddleIn(n.riddle, take, say),
      voice: C.cleanVoice(C.isObj(n.voice) ? Object.fromEntries(Object.entries(n.voice).map(([k, v]) => [k, C.VOICES[k] ? spokenIn(v, take, say, C.VOICES[k]) : v])) : n.voice, say),
      music: musicIn(n.music, trail, say),
      hints: C.listIn(n.hints, MAX_HINTS, say, '„hints“').map((h, i) => {
        const s = say.at(`Hinweis ${i + 1}`);
        if (!C.isObj(h)) { s('ist leer'); return { text: {} }; }
        C.unknown(h, ['text', 'after_minutes', 'resolves'], s, 'der Hinweis');
        return { text: C.i18nIn(h.text, TEXT, s, '„text“'), after_minutes: Math.round(C.numIn(h.after_minutes, 0, 100000, 0, s, '„after_minutes“')), resolves: !!h.resolves };
      }),
    };
    const findNo = new Map();
    out.assets = C.listIn(n.assets, MAX_FINDS, say, '„assets“').map((a, i) => {
      if (!C.isObj(a)) { say(`Fund ${i + 1} ist leer`); return null; }
      if (typeof a.key !== 'string' || !KEY.test(a.key)) say(`Fund ${i + 1} braucht einen „key“ aus Buchstaben, Ziffern, - und _`);
      else if (findNo.has(a.key)) say(`Fund ${i + 1}: den „key“ „${a.key}“ gibt es in diesem Baustein schon`);
      else findNo.set(a.key, i + 1);
      return findIn(a, files, take, say.at(`Fund „${String(a.key || i + 1).slice(0, 64)}“`));
    }).filter(Boolean);
    out.design = designIn(n.design, take, say, findNo, partNo);
    return out;
  }

  // One way from a part to another one. `pairs` holds the ways there are.
  function readWay(e, partNo, pairs, say) {
    if (!C.isObj(e)) { say('ist leer'); return null; }
    C.unknown(e, ['from', 'to', 'label', 'branch_key'], say, 'die Verbindung');
    const from = partNo.get(e.from), to = partNo.get(e.to);
    for (const [k, v] of [['from', from], ['to', to]]) if (!v) say(`„${k}“ nennt „${String(e[k]).slice(0, 64)}“, diesen Baustein gibt es nicht`);
    if (!from || !to) return null;
    if (from === to) { say(`„${e.from}“ führt zu sich selbst`); return null; }
    if (pairs.has(from + '>' + to)) { say(`„${e.from}“ nach „${e.to}“ steht schon da`); return null; }
    pairs.add(from + '>' + to);
    return { from, to, label: C.i18nIn(e.label, 300, say, '„label“'), branch_key: C.textIn(e.branch_key, 40, say, '„branch_key“').trim() || null };
  }

  function layOut(nodes, edges) {
    const seen = new Set(), levels = [];
    let level = nodes.map((n, i) => i + 1).filter(i => !edges.some(e => e.to === i));
    if (!level.length) level = [1];
    level.forEach(i => seen.add(i));
    while (level.length) {
      levels.push(level);
      const next = [];
      for (const i of level) for (const e of edges) if (e.from === i && !seen.has(e.to)) { seen.add(e.to); next.push(e.to); }
      level = next;
    }
    nodes.forEach((n, i) => { if (!seen.has(i + 1)) levels.push([i + 1]); });
    levels.forEach((l, y) => l.forEach((i, x) => { nodes[i - 1].x = 40 + x * 206; nodes[i - 1].y = 30 + y * 158; }));
  }

  function answersIn(v, say) {
    if (v === undefined || v === null) return {};
    if (!C.isObj(v)) { say('„answers“ muss nach Sprachen getrennt sein, zum Beispiel {"de": ["6"]}'); return {}; }
    const out = {};
    for (const [k, list] of Object.entries(v)) {
      if (!C.LANGS.includes(k)) { say(`„answers“ hat eine Sprache „${k}“, die es hier nicht gibt`); continue; }
      const all = Array.isArray(list) ? list : typeof list === 'string' || typeof list === 'number' ? String(list).split(',') : null;
      if (!all) { say(`„answers“ (${k}) muss eine Liste sein`); continue; }
      const clean = C.listIn(all, 200, say, `„answers“ (${k})`).map(a => C.textIn(a, 200, say, `„answers“ (${k})`).trim()).filter(Boolean);
      if (clean.length) out[k] = clean;
    }
    return out;
  }

  // Nothing reads a part's style today. It travels along as it is, as long as
  // it is small and plain.
  function styleIn(v, say) {
    if (v === undefined || v === null) return {};
    if (!C.isObj(v)) { say('„style“ muss ein Objekt sein'); return {}; }
    const s = JSON.stringify(v);
    if (s.length > 20000) { say('„style“ ist zu gross'); return {}; }
    if (s.includes('"files/')) say('in „style“ können keine Dateien stehen');
    return v;
  }

  // The recordings of a text, one for each language, as the paths they get.
  const spokenIn = (v, take, say, what) => C.isObj(v) ? Object.fromEntries(Object.entries(v).map(([l, f]) => [l, C.LANGS.includes(l) ? take(f, 'voice', say, `${what} (${l})`, true) : f])) : v;

  function riddleIn(r, take, say) {
    if (!C.isObj(r)) return C.cleanRiddle(r, say);
    const q = { ...r };
    if (q.form === 'match') q.image = take(q.image, 'picture', say, 'das Bild mit den Plätzen', true);
    if (q.form === 'questions') {
      q.portrait = take(q.portrait, 'picture', say, 'das Bild der Figur', true);
      const said = (v, what) => spokenIn(v, take, say, what);
      q.opening_voice = said(q.opening_voice, 'die Stimme zum ersten Satz');
      if (Array.isArray(q.items)) q.items = q.items.map((x, i) => C.isObj(x) ? { ...x, a_voice: said(x.a_voice, `die Stimme zur Antwort ${i + 1}`) } : x);
      if (Array.isArray(q.choices)) q.choices = q.choices.map((c, i) => C.isObj(c) ? { ...c, image: take(c.image, 'picture', say, `das Bild von Auswahl ${i + 1}`, true), reply_voice: said(c.reply_voice, `die Stimme zur Reaktion ${i + 1}`) } : c);
    }
    return C.cleanRiddle(q, say);
  }

  // A page of its own. Its buttons lead to finds of the same part and to other
  // parts; those have no number yet, so they carry their place in the list
  // until the rows exist (see addWholeTrail).
  function designIn(v, take, say, findNo, partNo) {
    if (v === undefined || v === null) return {};
    if (!C.isObj(v)) { say('„design“ muss ein Objekt sein'); return {}; }
    if (!Object.keys(v).length) return {};
    const d = structuredClone(v);
    if (C.isObj(d.page)) d.page.image = take(d.page.image, 'layer', say, 'das Hintergrundbild der Seite', true) || null;
    const layers = Array.isArray(d.layers) ? d.layers : [];
    layers.forEach((l, i) => {
      if (!C.isObj(l)) return;
      const name = `Ebene ${i + 1}${typeof l.name === 'string' && l.name ? ` „${l.name.slice(0, 40)}“` : ''} der Seite`;
      if (l.src !== 'story') l.src = take(l.src, l.type === 'video' ? 'video' : 'layer', say, name, true) || null;
      const a = C.isObj(l.action) ? l.action : null;
      for (const [act, field, known, what] of [['asset', 'asset', findNo, 'den Fund'], ['branch', 'to', partNo, 'den Baustein']]) {
        if (!a || a.do !== act) continue;
        const key = a[field];
        a[field] = known.get(key) || 0;
        if (!a[field] && key !== undefined && key !== null && key !== '' && key !== 0) say(`${name} führt auf ${what} „${String(key).slice(0, 64)}“, den es hier nicht gibt`);
      }
    });
    const clean = C.cleanDesign(d);
    if (clean.layers.length !== layers.length) say(`${layers.length - clean.layers.length} von ${layers.length} Ebenen der Seite stimmen nicht. Jede braucht einen „type“ und eine eigene „id“ aus Buchstaben und Ziffern, und mehr als 60 gehen nicht`);
    return clean;
  }

  function findIn(a, files, take, say) {
    C.unknown(a, ['key', 'kind', 'title', 'file', 'appear_when', 'preload', 'ref', 'body', 'meta'], say, 'der Fund');
    if (!a.kind) { say('„kind“ fehlt'); return null; }
    const kind = C.pickIn(a.kind, FIND_KINDS, null, say, '„kind“');
    if (!kind) return null;
    if (a.meta !== undefined && a.meta !== null && !C.isObj(a.meta)) say('„meta“ muss ein Objekt sein');
    const m = C.isObj(a.meta) ? a.meta : {}, entry = ['link', 'phone', 'email', 'note'].includes(kind);
    const out = { file_key: a.key, kind, title: C.textIn(a.title, 120, say, '„title“'), path: '', appear_when: C.cleanAppear(a.appear_when, say),
      preload: a.preload === undefined || a.preload === null ? (entry || kind === 'file' ? 0 : 1) : a.preload ? 1 : 0 };
    const title = C.i18nIn(m.title, 120, say, '„meta.title“');
    C.unknown(m, ['title', 'name', ...SIZES, ...(META[kind] || [])], say, '„meta“');
    const sized = v => (files.get(v) || {}).size || 0;

    if (entry) {
      if (a.file) say('dieser Fund hat keine Datei');
      const f = C.entryFields(kind, { ...a, meta: kind === 'note' ? { ...m, voice: spokenIn(m.voice, take, say, '„meta.voice“') } : m }, say);
      if (f.error) { say(ENTRY_ERR[f.error] || f.error); return null; }
      Object.assign(out, f);
    } else {
      if (!a.file && kind !== 'dial') say('„file“ fehlt');
      const as = { image: 'image', audio: 'audio', video: 'video', doc: 'doc', page: 'page', file: 'file', model: 'model' }[kind] || 'picture';
      out.path = take(a.file, as, say, '„file“');
      const meta = {};
      if (m.name) meta.name = C.cleanName(m.name); else if (kind === 'file' && out.path) meta.name = path.basename(String(a.file));
      if (out.path) meta.size = sized(a.file);
      if (kind === 'page') meta.display_url = C.cleanShown(m.display_url);
      else if (kind === 'model') {
        if (m.usdz) { meta.usdz = take(m.usdz, 'usdz', say, '„meta.usdz“'); meta.usdz_size = sized(m.usdz); }
        if (m.sample) meta.sample = C.textIn(m.sample, 40, say, '„meta.sample“');
      } else if (kind === 'ar') {
        if (!m.mind) say('„meta.mind“ fehlt: das gelernte Muster zum Bild');
        Object.assign(meta, { pw: C.dNum(m.pw, 1, 20000, 1) | 0, ph: C.dNum(m.ph, 1, 20000, 1) | 0, points: C.dNum(m.points, 0, 100000, 0) | 0,
          quality: C.dPick(m.quality, ['good', 'ok', 'poor'], 'ok'), mind: take(m.mind, 'mind', say, '„meta.mind“') });
        if (m.sample_pattern) meta.sample_pattern = true;
        if (m.src) {
          meta.src = take(m.src, 'onpattern', say, '„meta.src“');
          const k = (files.get(m.src) || {}).kind;
          meta.show = k === 'glb' ? 'model' : k === 'mp4' || k === 'webm' ? 'video' : 'image';
          const max = { model: C.MODEL_MAX, video: C.AR_VIDEO_MAX, image: C.PICTURE_MAX }[meta.show];
          if (sized(m.src) > max) say(`„${m.src}“ („meta.src“) hat ${size(sized(m.src))}, erlaubt sind ${size(max)}`);
          Object.assign(meta, { src_size: sized(m.src), src_name: C.cleanName(m.src_name || path.basename(String(m.src))), sample: m.sample ? C.textIn(m.sample, 40, say, '„meta.sample“') : null });
        }
        const place = C.arPlacement({}, m);
        for (const k of Object.keys(place)) if (place[k] !== undefined) meta[k] = place[k];
        if (meta.hint === undefined) meta.hint = true;
      } else if (C.TOOL_META[kind]) {
        const pic = kind === 'dial' ? 'inner' : 'now';
        Object.assign(meta, C.TOOL_META[kind]({ ...m, [pic]: take(m[pic], 'picture', say, `„meta.${pic}“`) }, say));
      }
      out.meta = meta;
    }
    if (Object.keys(title).length) out.meta = { ...out.meta, title };
    return out;
  }

  // ── Export ─────────────────────────────────────────────────────────────────
  // The names in the ZIP come from the titles, so whoever opens it finds their
  // way around. A part or a find that came with a key of its own keeps it.
  const slug = s => String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').slice(0, 24).replace(/^-+|-+$/g, '');
  const whole = (n, d) => Math.round(Number(n) || d);
  const free = (taken, want) => { let k = want, n = 2; while (taken.has(k)) k = `${want}-${n++}`; taken.add(k); return k; };

  function keysFor(rows, from) {
    const taken = new Set(), out = new Map();
    for (const r of rows) if (r.file_key && KEY.test(r.file_key) && !taken.has(r.file_key)) { taken.add(r.file_key); out.set(r.id, r.file_key); }
    for (const r of rows) if (!out.has(r.id)) out.set(r.id, free(taken, from(r)));
    return out;
  }

  // The whole trail in the words of a trail file, and the files it uses. `known`:
  // names some of them have already, by their stored path. What is missing on the
  // disk is told in `lost`.
  function tellTrail(id, known = new Map()) {
    const trail = at.getTrail(id);
    if (!trail) return null;
    const lang = trail.langs[0] || 'de';
    const nodes = at.listNodes(trail.id), edges = at.listEdges(trail.id).sort((a, b) => a.id - b.id);
    const files = new Map(), names = new Set([...known.values()].map(n => n.replace(/^files\//, '').replace(/\.[^.]*$/, ''))), lost = [];
    let bytes = 0;
    const put = (rel, base, where) => {
      if (!rel) return '';
      if (files.has(rel)) return files.get(rel).name;
      let st = null;
      if (C.dFile(rel)) { try { st = fs.statSync(path.join(UPLOAD_DIR, rel)); } catch (e) {} }
      if (!st || !st.isFile()) { lost.push(where); return ''; }
      const name = known.get(rel) || 'files/' + free(names, base.slice(0, 80)) + path.extname(rel).toLowerCase();
      files.set(rel, { name, path: path.join(UPLOAD_DIR, rel) });
      bytes += st.size;
      return name;
    };
    const text = (v, max) => C.i18nIn(v, max || Infinity, C.quiet, '');

    const sound = C.cleanSound(trail.sound);
    if (sound) {
      for (const m of sound.music) m.file = put(m.file, 'musik-' + m.id, `das Musikstück „${m.title || m.id}“`);
      for (const k of C.EFFECTS) sound.effects[k] = put(sound.effects[k], 'ton-' + k, `der kurze Ton „${k}“`);
    }
    const keyOf = keysFor(nodes, n => slug(at.pick(n.title, lang)) || n.kind);
    const finds = new Map(nodes.map(n => [n.id, at.listAssets(n.id)])), findKeys = new Map();
    const out = {
      format: 'at-trail', version: 1,
      trail: { name: trail.name, city: trail.city || '', langs: trail.langs, intro: C.cleanIntro(trail.intro), theme: C.cleanTheme(trail.theme), sound, scoring: C.cleanScoring(trail.scoring),
        video: put(trail.video_path, 'start', 'das Video zum Start'), start_lat: trail.start_lat, start_lng: trail.start_lng },
      nodes: nodes.map(n => {
        const key = keyOf.get(n.id), title = at.pick(n.title, lang) || key;
        const findKey = keysFor(finds.get(n.id), a => slug(a.title || at.pick((a.meta || {}).title, lang)) || a.kind);
        for (const [a, k] of findKey) findKeys.set(a, k);
        const design = C.isObj(n.design) && Object.keys(n.design).length ? C.cleanDesign(n.design) : {};
        if (design.page) {
          design.page.image = put(design.page.image, key + '-seite', `das Hintergrundbild der Seite von „${title}“`) || null;
          for (const l of design.layers) {
            if (l.src && l.src !== 'story') l.src = put(l.src, `${key}-${slug(l.name) || l.type}`, `ein Bild auf der Seite von „${title}“`) || null;
            if (l.action && l.action.do === 'asset') l.action.asset = findKey.get(l.action.asset) || '';
            if (l.action && l.action.do === 'branch') l.action.to = keyOf.get(l.action.to) || '';
          }
        }
        const gives = C.cleanGives(n.gives), riddle = C.cleanRiddle(n.riddle), voice = C.cleanVoice(n.voice);
        const said = (v, base) => v && Object.fromEntries(Object.entries(v).map(([l, f]) => [l, put(f, `${key}-stimme-${base}-${l}`, `eine Stimme bei „${title}“`)]));
        for (const k of Object.keys(voice || {})) voice[k] = said(voice[k], k);
        if (gives) gives.image = put(gives.image, `${key}-${gives.id}`, `das Bild des Gegenstands von „${title}“`);
        if (riddle && riddle.image) riddle.image = put(riddle.image, key + '-schloss', `das Bild mit den Plätzen bei „${title}“`);
        if (riddle && riddle.portrait) riddle.portrait = put(riddle.portrait, key + '-figur', `das Bild der Figur bei „${title}“`);
        for (const c of (riddle && riddle.choices) || []) c.image = put(c.image, `${key}-${c.id}`, `das Bild einer Auswahl bei „${title}“`);
        for (const [o, k] of [[riddle, 'opening_voice'], ...((riddle && riddle.items) || []).map(q => [q, 'a_voice']), ...((riddle && riddle.choices) || []).map(c => [c, 'reply_voice'])]) if (o && o[k]) o[k] = said(o[k], o.id || 'beginn');
        return {
          key, kind: n.kind, title: text(n.title), task: text(n.task), arrive: text(n.arrive), depart: text(n.depart),
          trigger_kind: n.trigger_kind, answers: answersIn(n.answers, C.quiet), answer_case_sensitive: !!n.answer_case_sensitive, answer_match: n.answer_match || 'exact', post_code: n.post_code || '',
          lat: n.lat, lng: n.lng, radius_m: whole(n.radius_m, 45), accuracy_max: whole(n.accuracy_max, 80), nav_mode: n.nav_mode || 'none',
          story_media: n.story_media || 'text', story_file: put(n.story_media_path, key + '-story', `die Aufnahme von „${title}“`),
          x: whole(n.x, 0), y: whole(n.y, 0), style: n.style, points: whole(n.points, 0), skip_after_min: whole(n.skip_after_min, 0), order_index: whole(n.order_index, 0),
          design, gives, riddle, voice, music: n.music || '',
          hints: at.listHints(n.id).map(h => ({ text: text(h.text), after_minutes: whole(h.after_minutes, 0), resolves: !!h.resolves })),
          assets: finds.get(n.id).map(a => {
            const k = findKey.get(a.id), base = `${key}-${k}`, where = `„${a.title || k}“ bei „${title}“`;
            const file = put(a.path, base, where);
            const meta = {};
            for (const f of ['title', 'name', ...(META[a.kind] || [])]) {
              const v = (a.meta || {})[f];
              if (v !== undefined) meta[f] = f === 'voice' ? said(v, k) : ['usdz', 'mind', 'src', 'now', 'inner'].includes(f) ? put(v, `${base}-${f}`, where) : v;
            }
            if (a.kind === 'file' && !meta.name && file) meta.name = path.basename(file);
            return { key: k, kind: a.kind, title: a.title || '', file, appear_when: C.cleanAppear(a.appear_when), preload: a.preload ? 1 : 0,
              ref: a.ref || null, body: a.body && Object.keys(a.body).length ? a.body : null, meta };
          }),
        };
      }),
      edges: edges.filter(e => keyOf.has(e.from_node) && keyOf.has(e.to_node))
        .map(e => ({ from: keyOf.get(e.from_node), to: keyOf.get(e.to_node), label: text(e.label), branch_key: e.branch_key || null })),
    };
    return { out, trail, nodes, edges, finds, keyOf, findKeys, files, bytes, lost };
  }

  // Returns { json, files: [{ name, path }], name }.
  function exportTrail(id) {
    const told = tellTrail(id);
    if (!told) return null;
    const { out, trail, files, bytes, lost } = told;
    if (lost.length) {
      throw new TrailFileError('Der Export klappt noch nicht: auf dem Server fehlen Dateien.',
        [...new Set(lost)].map(w => `Es fehlt ${w}. Dort neu hochladen oder löschen, dann geht es.`));
    }
    if (files.size > MAX_FILES || bytes > MAX_BYTES) {
      throw new TrailFileError(`Der Trail ist zu gross für eine Trail-Datei: ${files.size} Dateien mit ${size(bytes)}. Es gehen höchstens ${MAX_FILES} und ${size(MAX_BYTES)}.`);
    }
    return { json: JSON.stringify(out, null, 2) + '\n', files: [...files.values()], name: slug(trail.name) || 'trail' };
  }

  return { importTrail, exportTrail, tellTrail, readTrail, readPart, readWay, labelOf, layOut };
};
Object.assign(module.exports, { TrailFileError, fits, WANT, KEY, size, MAX_FILES, MAX_BYTES, MAX_PARTS });
