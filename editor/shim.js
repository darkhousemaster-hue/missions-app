// ── The editor's stand-in for the app's server ──────────────────────────────
// Runs first on the editor page (editor.missions.mysterygames.ch, see
// lib/editor-server.js), before anything of gm.html. The GM page's mission
// editors then work as usual, except that:
//   - every /api request is answered here, from this tab's memory. Nothing is
//     sent to a server and nothing outlives the tab: work is kept by exporting
//     it as a file (the app's own export formats) and opened again by
//     importing that file;
//   - localStorage and sessionStorage live in memory too;
//   - any other request is refused. Only the editor server's own helpers
//     (/translate, /unlock) go over the network.
// The answers follow the app's server (server.js, db/database.js) closely
// enough for the editors, the import and the export; rules that only matter
// to running games are left out.
(function () {
  'use strict';
  window.MISSIONS_EDITOR = true;

  // ── Storage that forgets ──────────────────────────────────────────────────
  function memStorage() {
    const m = new Map();
    return {
      get length() { return m.size; },
      key(i) { const k = Array.from(m.keys())[i]; return k === undefined ? null : k; },
      getItem(k) { k = String(k); return m.has(k) ? m.get(k) : null; },
      setItem(k, v) { m.set(String(k), String(v)); },
      removeItem(k) { m.delete(String(k)); },
      clear() { m.clear(); },
    };
  }
  ['localStorage', 'sessionStorage'].forEach(name => {
    try { window[name].clear(); } catch (e) {}
    try { Object.defineProperty(window, name, { value: memStorage(), configurable: true }); } catch (e) {}
  });

  // The language: from the PIN page (?lang=xx), else the browser's.
  const LANGS = ['de', 'en', 'fr', 'it', 'es'];
  const asked = new URLSearchParams(location.search).get('lang');
  const browser = (navigator.languages || [navigator.language || '']).map(l => String(l).slice(0, 2).toLowerCase()).find(l => LANGS.includes(l));
  localStorage.setItem('gm_lang', LANGS.includes(asked) ? asked : (browser || 'de'));
  if (location.search) history.replaceState(null, '', location.pathname);

  // ── The data, in memory ───────────────────────────────────────────────────
  // Mode 1 "MiSSiONS" always exists, as in the app.
  const S = {
    modes: [{ id: 1, name: 'MiSSiONS', order_index: 0, ruleset_id: null, timer_default: 60, location_id: null, no_randomize: 0, look: null, tile_image: null, tile_show_title: 1, tile_title_color: null, end_screen: null, end_image: null }],
    missions: [], locations: [], crModes: [], crMissions: [], crHints: [],
  };
  const seq = { modes: 1, missions: 0, locations: 0, crModes: 0, crMissions: 0, crHints: 0 };
  const nextId = t => ++seq[t];
  const num = v => (v === '' || v === null || v === undefined || !Number.isFinite(Number(v))) ? null : Number(v);
  const byOrder = (a, b) => (Number(a.order_index) || 0) - (Number(b.order_index) || 0) || a.id - b.id;
  const copy = o => JSON.parse(JSON.stringify(o));

  // ── What is not exported yet ──────────────────────────────────────────────
  // One mark per MiSSiONS mode ('m:<id>') and Rail Adventure route ('cr:<id>')
  // changed since it was last exported (or imported). Leaving the page asks
  // first while any mark is set.
  const dirty = new Set();
  let quiet = 0;
  const listeners = [];
  function mark(key) { if (quiet || dirty.has(key)) return; dirty.add(key); listeners.forEach(f => f()); }
  function unmark(key) { if (!dirty.delete(key)) return; listeners.forEach(f => f()); }
  window.addEventListener('beforeunload', e => { if (dirty.size) { e.preventDefault(); e.returnValue = ''; } });

  window.MissionsEditor = {
    isDirty: () => dirty.size > 0,
    onDirtyChange: f => listeners.push(f),
    exported(kind, id) { unmark(kind + ':' + id); },
    // Imports fill the editor from a file: what came from a file is not new.
    quietStart() { quiet++; },
    quietEnd() { quiet = Math.max(0, quiet - 1); },
    forget() { dirty.clear(); listeners.forEach(f => f()); },
    snapshot: () => copy(S),
  };

  // ── Answers ───────────────────────────────────────────────────────────────
  const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  const notHere = () => json({ error: 'not_in_editor' }, 400);

  // Rail Adventure rows, cleaned like db/database.js normalizeCrMissionData.
  const CR_FLAGS = ['use_map', 'use_gps', 'is_timed', 'has_answer', 'hide_until_arrival', 'is_special', 'is_rush', 'skippable', 'use_puzzle', 'is_repeatable', 'puzzle_peek_enabled', 'puzzle_peek_onetime', 'use_draw', 'draw_needs_approval', 'draw_collaborative', 'use_scan', 'answer_case_sensitive'];
  const ANSWERS = ['answer_de', 'answer_en', 'answer_fr', 'answer_it', 'answer_es', 'answer_zh'];
  const jsonList = v => { if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } return Array.isArray(v) ? v : []; };
  function answerList(v) {
    if (Array.isArray(v)) v = JSON.stringify(v);
    const s = String(v == null ? '' : v).trim();
    if (!s) return [];
    let arr = null;
    if (s.startsWith('[')) { try { const p = JSON.parse(s); if (Array.isArray(p)) arr = p; } catch (e) {} }
    if (!arr) arr = [s];
    const out = [];
    arr.forEach(x => { const t = String(x == null ? '' : x).trim().replace(/\s+/g, ' '); if (t && !out.includes(t)) out.push(t); });
    return out.slice(0, 40);
  }
  function cleanCr(d) {
    const o = { ...d };
    delete o.password; delete o.id;
    if (o.lat !== undefined) o.lat = num(String(o.lat).replace(',', '.'));
    if (o.lng !== undefined) o.lng = num(String(o.lng).replace(',', '.'));
    const r = Number(String(o.radius_meters).replace(',', '.'));
    o.radius_meters = Number.isFinite(r) && r > 0 ? Math.round(r) : 30;
    ANSWERS.forEach(f => { if (o[f] !== undefined && o[f] !== null) o[f] = JSON.stringify(answerList(o[f])); });
    CR_FLAGS.forEach(f => { if (o[f] !== undefined && o[f] !== null) o[f] = (o[f] === true || o[f] === 1 || o[f] === '1') ? 1 : 0; });
    if (o.puzzle_peeks !== undefined && o.puzzle_peeks !== null) o.puzzle_peeks = JSON.stringify(jsonList(o.puzzle_peeks).map(n => { const v = Number(n); return Number.isFinite(v) && v >= 0 ? v : 0; }).slice(0, 10));
    if (o.puzzle_grid !== undefined && o.puzzle_grid !== null && o.puzzle_grid !== '') { const g = Math.round(Number(o.puzzle_grid)); o.puzzle_grid = g >= 3 && g <= 5 ? g : 3; }
    if (o.puzzle_type !== undefined && o.puzzle_type !== null) o.puzzle_type = String(o.puzzle_type) === 'order' ? 'order' : 'jigsaw';
    if (o.puzzle_order_images !== undefined && o.puzzle_order_images !== null) o.puzzle_order_images = JSON.stringify(jsonList(o.puzzle_order_images).map(s => String(s || '').trim()).filter(Boolean).slice(0, 12));
    if (o.scan_type !== undefined && o.scan_type !== null) o.scan_type = String(o.scan_type) === 'image' ? 'image' : 'qr';
    if (o.scan_mode !== undefined && o.scan_mode !== null) { const sm = String(o.scan_mode); o.scan_mode = (sm === 'fragment' || sm === 'reveal') ? sm : 'solve'; }
    if (o.scan_fragments !== undefined && o.scan_fragments !== null) o.scan_fragments = JSON.stringify(jsonList(o.scan_fragments).map(s => String(s || '').trim()).filter(Boolean).slice(0, 20));
    ['points', 'timer_seconds', 'penalty_interval', 'penalty_points', 'repeat_minutes', 'order_index'].forEach(f => { if (o[f] !== undefined && o[f] !== null && o[f] !== '') o[f] = Number(o[f]) || 0; });
    return o;
  }
  // A new row's values where the request leaves a field out (the app's
  // column defaults).
  function crBlank() {
    const o = {
      mode_id: null, order_index: 0, points: 10, lat: null, lng: null, radius_meters: 30, use_map: 0, use_gps: 0,
      is_timed: 0, timer_seconds: 300, penalty_interval: 60, penalty_points: 2, media_required: 'none',
      has_answer: 0, answer_case_sensitive: 0, hide_until_arrival: 0, is_special: 0, repeat_minutes: 0, is_repeatable: 0, is_rush: 0, skippable: 0,
      use_puzzle: 0, puzzle_image: null, puzzle_grid: 3, puzzle_peek_enabled: 0, puzzle_peek_onetime: 0, puzzle_peeks: '[]', puzzle_type: 'jigsaw', puzzle_order_images: '[]',
      use_draw: 0, draw_needs_approval: 1, draw_collaborative: 0, task_image: null,
      use_scan: 0, scan_type: 'qr', scan_mode: 'solve', scan_code: '', scan_fragments: '[]', scan_image: null, scan_target: null,
    };
    ['de', 'en', 'fr', 'it', 'es', 'zh'].forEach(l => ['name', 'description', 'task', 'hint', 'answer'].forEach(f => { o[f + '_' + l] = ''; }));
    return o;
  }

  // A MiSSiONS mission row, as the app stores it.
  const MS_TEXT = [];
  ['de', 'en', 'fr', 'it', 'es', 'zh'].forEach(l => ['name', 'description', 'task'].forEach(f => MS_TEXT.push(f + '_' + l)));
  function cleanMs(d, cur) {
    const o = { ...(cur || {}) };
    MS_TEXT.forEach(f => { if (d[f] !== undefined) o[f] = d[f] == null ? '' : String(d[f]); else if (o[f] === undefined) o[f] = ''; });
    if (d.mode_id !== undefined) o.mode_id = num(d.mode_id) || 1;
    if (d.location_id !== undefined) o.location_id = num(d.location_id);
    o.name = String(d.name || d.name_de || o.name_de || '');
    if (d.media_type !== undefined) o.media_type = d.media_type === 'video' ? 'video' : 'photo';
    if (d.points !== undefined) o.points = Number(d.points) || 1;
    if (d.is_indoor !== undefined) o.is_indoor = d.is_indoor ? 1 : 0;
    if (d.multi_enabled !== undefined) o.multi_enabled = o.media_type === 'photo' && d.multi_enabled ? 1 : 0;
    if (d.multi_mode !== undefined) o.multi_mode = d.multi_mode === 'exact' ? 'exact' : 'min';
    if (d.multi_count !== undefined) o.multi_count = Math.max(1, parseInt(d.multi_count, 10) || 2);
    if (d.custom_i18n !== undefined) o.custom_i18n = d.custom_i18n || null;
    return o;
  }
  const msBlank = () => ({ mode_id: 1, location_id: null, media_type: 'photo', points: 1, is_indoor: 0, order_index: 0, custom_i18n: null, multi_enabled: 0, multi_mode: 'min', multi_count: 2, task_image: null, tile_image: null });

  const modeById = id => S.modes.find(m => m.id === Number(id));
  const crModeById = id => S.crModes.find(m => m.id === Number(id));
  const crMissionById = id => S.crMissions.find(m => m.id === Number(id));
  const markMode = id => { if (S.missions.some(m => m.mode_id === Number(id))) mark('m:' + Number(id)); };

  // [method, path pattern, handler(match, body, url)]
  const routes = [
    // ── MiSSiONS modes ──
    ['GET', /^\/api\/modes$/, () => json(S.modes.slice().sort((a, b) => byOrder(a, b) || a.name.localeCompare(b.name)).map(m => ({ ...m, ruleset_name: null, location_name: null })))],
    ['POST', /^\/api\/modes$/, (p, b) => {
      const name = String(b.name || '').trim();
      if (!name) return json({ error: 'Name required' }, 400);
      const id = nextId('modes');
      S.modes.push({ ...copy(S.modes[0]), id, name, order_index: Math.max(0, ...S.modes.map(m => m.order_index || 0)) + 1 });
      return json({ id, success: true });
    }],
    ['PUT', /^\/api\/modes\/reorder$/, (p, b) => { (Array.isArray(b.order) ? b.order : []).forEach((id, i) => { const m = modeById(id); if (m) m.order_index = i + 1; }); return json({ success: true }); }],
    ['PUT', /^\/api\/modes\/(\d+)$/, (p, b) => {
      const m = modeById(p[1]); if (!m) return json({ error: 'Not found' }, 404);
      const name = String(b.name || '').trim();
      if (name && name !== m.name) { m.name = name; markMode(m.id); }
      return json({ success: true });
    }],
    ['DELETE', /^\/api\/modes\/(\d+)$/, p => {
      const id = Number(p[1]);
      if (id === 1) return json({ error: 'Cannot delete default mode' }, 400);
      S.modes = S.modes.filter(m => m.id !== id);
      S.missions = S.missions.filter(m => m.mode_id !== id);
      unmark('m:' + id);
      return json({ success: true });
    }],
    ['*', /^\/api\/modes\/\d+\/(tile-image|end-image|christmas-set|look|end-screen)/, notHere],

    // ── MiSSiONS missions ──
    ['GET', /^\/api\/missions$/, (p, b, url) => {
      const q = url.searchParams, mode = q.get('mode_id'), loc = q.get('location_id');
      let list = S.missions.slice();
      if (mode) list = list.filter(m => m.mode_id === Number(mode));
      if (loc === 'null') list = list.filter(m => m.location_id === null);
      else if (loc) list = list.filter(m => m.location_id === Number(loc));
      return json(copy(list.sort(byOrder)));
    }],
    ['POST', /^\/api\/missions\/reorder$/, (p, b) => {
      (Array.isArray(b.order) ? b.order : []).forEach((id, i) => { const m = S.missions.find(x => x.id === Number(id)); if (m) { m.order_index = i; mark('m:' + m.mode_id); } });
      return json({ success: true });
    }],
    ['POST', /^\/api\/missions$/, (p, b) => {
      const m = cleanMs({ mode_id: 1, location_id: null, ...b }, msBlank());
      m.id = nextId('missions');
      m.order_index = Math.max(0, ...S.missions.filter(x => x.mode_id === m.mode_id).map(x => x.order_index || 0)) + 1;
      S.missions.push(m); mark('m:' + m.mode_id);
      return json({ id: m.id, success: true });
    }],
    ['PUT', /^\/api\/missions\/(\d+)$/, (p, b) => {
      const i = S.missions.findIndex(m => m.id === Number(p[1])); if (i < 0) return json({ error: 'Not found' }, 404);
      const before = S.missions[i].mode_id;
      S.missions[i] = cleanMs(b, S.missions[i]);
      mark('m:' + before); mark('m:' + S.missions[i].mode_id);
      return json({ success: true });
    }],
    ['DELETE', /^\/api\/missions\/(\d+)$/, p => {
      const m = S.missions.find(x => x.id === Number(p[1])); if (!m) return json({ error: 'Not found' }, 404);
      S.missions = S.missions.filter(x => x !== m); mark('m:' + m.mode_id);
      return json({ success: true });
    }],
    ['*', /^\/api\/missions\/\d+\/(task-image|tile-image)/, notHere],

    // ── Locations: only names, for the MiSSiONS missions ──
    ['GET', /^\/api\/locations$/, () => json(copy(S.locations.slice().sort((a, b) => a.name.localeCompare(b.name))))],
    ['POST', /^\/api\/locations$/, (p, b) => {
      const name = String(b.name || '').trim();
      if (!name) return json({ error: 'Name required' }, 400);
      const hit = S.locations.find(l => l.name.toLowerCase() === name.toLowerCase());
      if (hit) return json({ id: hit.id, success: true });
      const id = nextId('locations');
      S.locations.push({ id, name, missions_count: 10, min_location_missions: 3, allow_photo: 1, allow_video: 1, custom_langs: null, default_lang: null });
      return json({ id, success: true });
    }],

    // ── Rail Adventure routes ──
    ['GET', /^\/api\/cr\/modes$/, () => json(copy(S.crModes.slice().sort((a, b) => byOrder(a, b) || a.name.localeCompare(b.name))).map(m => ({ ...m, ruleset_name: null })))],
    ['POST', /^\/api\/cr\/modes$/, (p, b) => {
      const name = String(b.name || '').trim();
      if (!name) return json({ error: 'Name required' }, 400);
      const id = nextId('crModes');
      S.crModes.push({ id, name, order_index: Math.max(0, ...S.crModes.map(m => m.order_index || 0)) + 1,
        allow_photo: b.allow_photo === 0 ? 0 : 1, allow_video: b.allow_video === 0 ? 0 : 1, ruleset_id: null,
        timer_default: Number(b.timer_default) || 60, allowed_langs: 'de,en,fr,it,es,zh', rush_mode: b.rush_mode === 0 ? 0 : 1, theme: null });
      return json({ id, success: true });
    }],
    ['PUT', /^\/api\/cr\/modes\/reorder$/, (p, b) => { (Array.isArray(b.order) ? b.order : []).forEach((id, i) => { const m = crModeById(id); if (m) m.order_index = i + 1; }); return json({ success: true }); }],
    ['PUT', /^\/api\/cr\/modes\/(\d+)$/, (p, b) => {
      const m = crModeById(p[1]); if (!m) return json({ error: 'Not found' }, 404);
      const name = String(b.name || '').trim();
      if (name && name !== m.name) { m.name = name; if (S.crMissions.some(x => x.mode_id === m.id)) mark('cr:' + m.id); }
      return json({ success: true });
    }],
    ['DELETE', /^\/api\/cr\/modes\/(\d+)$/, p => {
      const id = Number(p[1]);
      const gone = new Set(S.crMissions.filter(m => m.mode_id === id).map(m => m.id));
      S.crModes = S.crModes.filter(m => m.id !== id);
      S.crMissions = S.crMissions.filter(m => m.mode_id !== id);
      S.crHints = S.crHints.filter(h => !gone.has(h.mission_id));
      unmark('cr:' + id);
      return json({ success: true });
    }],

    // ── Rail Adventure missions ──
    ['GET', /^\/api\/cr\/missions$/, (p, b, url) => json(copy(S.crMissions.filter(m => m.mode_id === Number(url.searchParams.get('mode_id'))).sort(byOrder)))],
    ['POST', /^\/api\/cr\/missions\/reorder$/, (p, b) => {
      const mode = Number(b.mode_id);
      (Array.isArray(b.order) ? b.order : []).forEach((id, i) => { const m = crMissionById(id); if (m && m.mode_id === mode) m.order_index = i; });
      mark('cr:' + mode);
      return json({ success: true });
    }],
    ['POST', /^\/api\/cr\/missions$/, (p, b) => {
      const mode = crModeById(b.mode_id); if (!mode) return json({ error: 'Unknown route' }, 400);
      const m = { ...crBlank(), ...cleanCr(b), mode_id: mode.id, id: nextId('crMissions') };
      if (b.order_index === undefined) m.order_index = Math.max(0, ...S.crMissions.filter(x => x.mode_id === mode.id).map(x => x.order_index || 0)) + 1;
      S.crMissions.push(m); mark('cr:' + mode.id);
      return json({ id: m.id, success: true });
    }],
    ['PUT', /^\/api\/cr\/missions\/(\d+)$/, (p, b) => {
      const i = S.crMissions.findIndex(m => m.id === Number(p[1])); if (i < 0) return json({ error: 'Not found' }, 404);
      const cur = S.crMissions[i];
      S.crMissions[i] = { ...cur, ...cleanCr({ ...cur, ...b }), mode_id: cur.mode_id, id: cur.id };
      mark('cr:' + cur.mode_id);
      return json({ success: true });
    }],
    ['DELETE', /^\/api\/cr\/missions\/(\d+)$/, p => {
      const m = crMissionById(p[1]); if (!m) return json({ error: 'Not found' }, 404);
      S.crMissions = S.crMissions.filter(x => x !== m);
      S.crHints = S.crHints.filter(h => h.mission_id !== m.id);
      mark('cr:' + m.mode_id);
      return json({ success: true });
    }],
    ['*', /^\/api\/cr\/(missions\/\d+\/(puzzle-image|task-image|scan-target|order-image)|puzzle-order-image)/, notHere],

    // ── Rail Adventure hints ──
    ['GET', /^\/api\/cr\/hints\/(\d+)$/, (p, b, url) => {
      const t = url.searchParams.get('type');
      return json(copy(S.crHints.filter(h => h.mission_id === Number(p[1]) && (t !== 'gps' && t !== 'answer' || h.hint_type === t)).sort(byOrder)));
    }],
    ['POST', /^\/api\/cr\/hints\/reorder\/(\d+)$/, (p, b) => {
      const mid = Number(p[1]);
      (Array.isArray(b.order) ? b.order : []).forEach((id, i) => { const h = S.crHints.find(x => x.id === Number(id) && x.mission_id === mid); if (h) h.order_index = i; });
      const m = crMissionById(mid); if (m) mark('cr:' + m.mode_id);
      return json({ success: true });
    }],
    ['POST', /^\/api\/cr\/hints\/(\d+)$/, (p, b) => {
      const m = crMissionById(p[1]); if (!m) return json({ error: 'Not found' }, 404);
      const h = { id: nextId('crHints'), mission_id: m.id, order_index: Number(b.order_index) || 0, image_path: null, hint_type: b.hint_type === 'gps' ? 'gps' : 'answer' };
      ['de', 'en', 'fr', 'it', 'es', 'zh'].forEach(l => { h['text_' + l] = String(b['text_' + l] || ''); });
      S.crHints.push(h); mark('cr:' + m.mode_id);
      return json({ id: h.id, success: true });
    }],
    ['PUT', /^\/api\/cr\/hints\/(\d+)$/, (p, b) => {
      const h = S.crHints.find(x => x.id === Number(p[1])); if (!h) return json({ error: 'Not found' }, 404);
      h.order_index = Number(b.order_index) || 0;
      ['de', 'en', 'fr', 'it', 'es'].forEach(l => { h['text_' + l] = String(b['text_' + l] || ''); });
      if (b.text_zh !== undefined) h.text_zh = String(b.text_zh || '');
      if (b.clear_image === '1') h.image_path = null;
      if (b.hint_type !== undefined) h.hint_type = b.hint_type === 'gps' ? 'gps' : 'answer';
      const m = crMissionById(h.mission_id); if (m) mark('cr:' + m.mode_id);
      return json({ success: true });
    }],
    ['DELETE', /^\/api\/cr\/hints\/(\d+)$/, p => {
      const h = S.crHints.find(x => x.id === Number(p[1])); if (!h) return json({ success: true });
      S.crHints = S.crHints.filter(x => x !== h);
      const m = crMissionById(h.mission_id); if (m) mark('cr:' + m.mode_id);
      return json({ success: true });
    }],

    // ── What the editors read along the way ──
    ['GET', /^\/api\/rulesets$/, () => json([])],
    ['GET', /^\/api\/settings$/, () => json({})],
    ['GET', /^\/api\/automated-messages/, () => json([])],
    ['GET', /^\/api\/version$/, () => json({ version: '', full: '' })],

    // Machine translation: the editor server's own helper.
    ['POST', /^\/api\/translate$/, (p, b) => translate(b)],
  ];

  // The editor server forgets sessions when it restarts. Ask for the PIN
  // again instead of sending people to the PIN page: the work is in this tab.
  async function translate(body) {
    const send = () => realFetch('/translate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' });
    let r = await send();
    if (r.status === 401 && typeof window.uiPrompt === 'function') {
      const t = k => (typeof window.gmt === 'function' && window.gmt(k)) || k;
      const pin = await window.uiPrompt(t('ed-relock'), { title: t('ed-pin'), password: true, ok: t('ed-unlock'), cancel: t('cancel') }).catch(() => null);
      if (pin) {
        const u = await realFetch('/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: String(pin).trim() }), credentials: 'same-origin' });
        if (u.ok) r = await send();
      }
    }
    return r;
  }

  function bodyOf(init) {
    const b = init && init.body;
    if (!b) return {};
    if (typeof FormData !== 'undefined' && b instanceof FormData) {
      const o = {};
      b.forEach((v, k) => { if (typeof v === 'string') o[k] = v; });
      return o;
    }
    if (typeof b === 'string') { try { return JSON.parse(b) || {}; } catch (e) { return {}; } }
    return {};
  }

  const realFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const raw = typeof input === 'string' ? input : (input && input.url) || String(input);
    const url = new URL(raw, location.href);
    const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    if (url.origin !== location.origin) return Promise.reject(new TypeError('The editor talks to no other server'));
    if (url.pathname === '/unlock' || url.pathname === '/lock' || url.pathname === '/translate') return realFetch(input, init);
    if (!url.pathname.startsWith('/api/')) return Promise.reject(new TypeError('Not available in the editor'));
    const body = bodyOf(init);
    for (const [m, re, fn] of routes) {
      if (m !== '*' && m !== method) continue;
      const hit = url.pathname.match(re);
      if (hit) {
        try { return await fn(hit, body, url); }
        catch (e) { console.error('Editor:', e); return json({ error: 'Editor error' }, 500); }
      }
    }
    return json({ error: 'not_in_editor' }, 404);
  };
})();
