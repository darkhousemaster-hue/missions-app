// AdventureTrail HTTP surface. Everything lives under /api/at.
//
// Exported as a factory so the module receives what it needs from server.js
// instead of reaching into it. The dependency points one way only: nothing in
// MiSSiONS imports from here.
const express = require('express');
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');
const at = require('./db.js');
const C = require('./clean.js');
const { MATCHES, checkAnswer, sense } = require('./answers.js');
const { writeZip } = require('./zip.js');
const createTrailFile = require('./trail-file.js');
const createAi = require('./ai.js');
const createMcp = require('./mcp.js');
const QRCode = require('qrcode');

const { dNum, dPick, cleanDesign, cleanName, cleanShown, entryFields, arPlacement, AR_SHOW, AR_PLACE,
  FILE_EXT, PAGE_EXT, MEDIA_EXT, PAGE_MAX, MODEL_MAX } = C;

module.exports = function createAtRouter({ upload, UPLOAD_DIR, isGmAuthed }) {
  const r = express.Router();
  const AT_UPLOAD_DIR = path.join(UPLOAD_DIR, 'at');

  const gm = (req, res, next) => isGmAuthed(req) ? next()
    : res.status(401).json({ error: 'Unauthorized' });

  // ── Geometry ───────────────────────────────────────────────────────────────
  function metresBetween(aLat, aLng, bLat, bLng) {
    const R = 6371000, rad = d => d * Math.PI / 180;
    const dLat = rad(bLat - aLat), dLng = rad(bLng - aLng);
    const s = Math.sin(dLat / 2) ** 2 +
      Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
  }

  // ── Graph ──────────────────────────────────────────────────────────────────
  // A node opens when ANY incoming edge comes from a finished node, which is
  // what a converging ending needs. A node with no incoming edges is a root.
  // Edges tagged with a branch_key only count for a run on that branch.
  function computeOpen(nodes, edges, progress, branchKey) {
    const byId = new Map(nodes.map(n => [n.id, n]));
    const doneIds = new Set(progress.filter(p => p.status !== 'open').map(p => p.node_id));
    const incoming = new Map(nodes.map(n => [n.id, []]));
    for (const e of edges) {
      if (!incoming.has(e.to_node)) continue;
      if (e.branch_key && e.branch_key !== branchKey) continue;
      incoming.get(e.to_node).push(e);
    }
    const open = [];
    for (const n of nodes) {
      if (doneIds.has(n.id)) continue;
      const inc = incoming.get(n.id) || [];
      if (!inc.length) { if (!edges.some(e => e.to_node === n.id)) open.push(n.id); continue; }
      if (inc.some(e => doneIds.has(e.from_node))) open.push(n.id);
    }
    return { open: new Set(open), done: doneIds, byId };
  }

  // A Peilung owns no coordinates. It aims at the first node downstream that
  // has some, so moving a station automatically moves every bearing leading to
  // it and there is nothing to keep in sync by hand.
  function navTarget(node, nodes, edges, branchKey) {
    const byId = new Map(nodes.map(n => [n.id, n]));
    const seen = new Set([node.id]);
    let frontier = [node.id];
    for (let depth = 0; depth < 12 && frontier.length; depth++) {
      const next = [];
      for (const id of frontier) {
        for (const e of edges) {
          if (e.from_node !== id || seen.has(e.to_node)) continue;
          if (e.branch_key && branchKey && e.branch_key !== branchKey) continue;
          seen.add(e.to_node);
          const t = byId.get(e.to_node);
          if (t && t.lat != null && t.lng != null) return t;
          next.push(e.to_node);
        }
      }
      frontier = next;
    }
    return null;
  }

  // The same rule as the renderer's: a design counts once anything about it
  // differs from a plain page, a colour or a hidden top bar included.
  const hasDesign = d => !!(d && typeof d === 'object' && ((Array.isArray(d.layers) && d.layers.length)
    || (d.page && (d.page.image || d.page.chrome === false || (d.page.bg && d.page.bg !== '#0B0F1A')))));

  // ── What a team carries, and the locks it opens ────────────────────────────
  // A part with "gives" hands over its object the moment it is done or skipped.
  // Nothing else is stored: the ring is read from the progress, oldest first.
  function ringOf(nodes, progress) {
    const byId = new Map(nodes.map(n => [n.id, n])), have = new Map();
    progress.filter(p => p.status !== 'open').sort((a, b) => (a.done_at || 0) - (b.done_at || 0) || a.id - b.id)
      .forEach(p => { const g = (byId.get(p.node_id) || {}).gives; if (g && !have.has(g.id)) have.set(g.id, g); });
    return have;
  }
  // The parts a team can still get to without passing the given one: those open
  // now, and whatever lies behind them. A fork that is still ahead may be taken
  // either way, and parts behind it that ask which way it was follow.
  function ahead(nodes, edges, open, done, branchKey, not) {
    const byId = new Map(nodes.map(n => [n.id, n]));
    const seen = new Set([...open].filter(id => id !== not)), keys = new Set([branchKey]);
    for (let more = true; more;) {
      more = false;
      for (const e of edges) {
        const key = e.branch_key;
        if (!seen.has(e.from_node)) continue;
        if (key && !keys.has(key)) {
          if ((byId.get(e.from_node) || {}).kind !== 'gate') continue;
          keys.add(key); more = true;
        }
        if (e.to_node === not || seen.has(e.to_node) || done.has(e.to_node)) continue;
        seen.add(e.to_node); more = true;
      }
    }
    return seen;
  }
  // The objects a team can still get on its way there.
  function stillToCome(nodes, edges, open, done, branchKey, not) {
    const there = ahead(nodes, edges, open, done, branchKey, not);
    return new Set(nodes.filter(n => n.gives && there.has(n.id)).map(n => n.gives.id));
  }
  // An object out of reach, because the team took another way, must never keep
  // a lock shut: its slot counts as filled.
  const slotState = (s, have, coming) => have.has(s.item) ? 'have' : coming.has(s.item) ? 'coming' : 'open';

  // What the teams said in a verdict, in whole percent that add up to 100. Below
  // a handful of votes a number would only tell what the last team said.
  const HANDFUL = 5;
  function tally(node, mine) {
    const counts = at.countVotes(node.id), all = node.riddle.options.map(o => ({ id: o.id, n: counts[o.id] || 0 })), total = all.reduce((s, o) => s + o.n, 0);
    if (total < HANDFUL) return { mine, total, shares: null };
    for (const o of all) { o.p = Math.floor(o.n * 100 / total); o.rest = o.n * 100 / total - o.p; }
    let left = 100 - all.reduce((s, o) => s + o.p, 0);
    for (const o of [...all].sort((a, b) => b.rest - a.rest)) if (left-- > 0) o.p++;
    return { mine, total, shares: Object.fromEntries(all.map(o => [o.id, o.p])) };
  }

  // ── Points ─────────────────────────────────────────────────────────────────
  // A part gives its points, less something for every hint that was opened and for
  // every wrong try after the first. Time never counts: it is a walk through
  // streets, and nobody should run. What a part gave is written down when it is
  // finished, so a later change to the trail leaves old results alone.
  const counts = trail => !!(trail && trail.scoring && trail.scoring.on);
  // What a part gives if it is solved now, by what the team has opened and tried.
  function valueNow(node, s, hints, d) {
    const open = d.hints || [], less = hints.reduce((sum, h, i) => sum + (!open.includes(i + 1) ? 0 : h.resolves ? s.solution : s.hint), 0) + s.wrong * Math.max(0, (d.wrong || []).length - 1);
    return Math.round((node.points || 0) * Math.max(s.least, 100 - less) / 100);
  }
  // What is left of it for a team that skips it or uses the code from the sign.
  const unsolved = (node, s) => Math.round((node.points || 0) * s.skip / 100);
  // ── A pause after a wrong answer ───────────────────────────────────────────
  // Whoever only tries gets through any small number and any question with choices.
  // So the whole team waits before its next answer is looked at, longer from try to
  // try. A team that looks again before it answers has used that time already and
  // notices nothing. The first typed one is free: mostly it was a slip. Hints, the
  // code from the sign, questions to a figure and skipping go on meanwhile.
  const PAUSES = [20, 40, 60];                          // seconds, and from then on the last (at-pause.js takes none over 60 for true)
  const pauseAfter = (node, n) => { const k = n - (node.riddle && node.riddle.form === 'questions' ? 0 : 1); return k < 1 ? 0 : PAUSES[Math.min(k, PAUSES.length) - 1]; };
  // More than the longest one means that the clock was set back: then it is over.
  const pauseLeft = d => { const s = Math.ceil(((d.until || 0) - Date.now()) / 1000); return s > 0 && s <= PAUSES[PAUSES.length - 1] ? s : 0; };
  // A wrong try. The same one twice, from two phones or sent again after a hole in
  // the signal, is one. Says whether anything is different for the phones now.
  function wrongTry(run, node, what) {
    if (!what) return false;
    const d = at.remember(run.id, node.id, d => {
      const all = d.wrong || []; if (all.includes(what)) return d;
      const wrong = [...all, what].slice(0, 100), s = pauseAfter(node, wrong.length);
      return { ...d, wrong, until: s ? Date.now() + s * 1000 : undefined };
    });
    return pauseLeft(d) > 0 || (counts(at.getTrail(run.trail_id)) && node.points > 0);
  }
  // Every way on from here, as the parts on it: at a fork that is still ahead,
  // each branch is one. A trail without a fork has a single way.
  function waysOn(nodes, edges, open, done, branchKey) {
    const out = [];
    const go = (ids, key, passed, name) => {
      const shut = id => { const n = nodes.find(x => x.id === id); return n.kind === 'gate' && !passed.has(id); };
      for (let more = true; more;) {
        more = false;
        for (const e of edges) {
          if (!ids.has(e.from_node) || ids.has(e.to_node) || done.has(e.to_node) || (e.branch_key && e.branch_key !== key) || shut(e.from_node)) continue;
          ids.add(e.to_node); more = true;
        }
      }
      const gate = nodes.find(n => ids.has(n.id) && shut(n.id));
      if (!gate) return out.push({ ids, name });
      const ways = new Map([]);
      for (const e of edges) if (e.from_node === gate.id && !ways.has(e.branch_key || key)) ways.set(e.branch_key || key, e.label);
      if (!ways.size) ways.set(key, null);
      for (const [k, label] of ways) if (out.length < 64) go(new Set(ids), k, new Set([...passed, gate.id]), ways.size > 1 ? [...name, label] : name);
    };
    go(new Set(open), branchKey || '', new Set(), []);
    return out;
  }
  const worthOf = (nodes, ids) => nodes.reduce((sum, n) => sum + (ids.has(n.id) ? n.points || 0 : 0), 0);
  // What a team has, and what there is on its way: the parts behind it by what
  // they were worth then, those ahead by what they are worth now.
  function totals(nodes, edges, progress, run, open, done) {
    let points = 0, max = 0;
    for (const p of progress) if (p.worth !== null) { points += p.earned; max += p.worth; }
    if (run.ended_at) return { points, max: run.points_max };
    return { points, max: max + Math.max(0, ...waysOn(nodes, edges, open, done, run.branch_key).map(w => worthOf(nodes, w.ids))) };
  }
  // The one way a part is finished. `how` is "done", "skipped" or "code": opened
  // with the post code, although the part asks for something else.
  function finishPart(run, node, how = 'done') {
    const trail = at.getTrail(run.trail_id), s = trail.scoring, worth = node.points || 0;
    if (!counts(trail)) return at.completeNode(run.id, node.id, how === 'skipped' ? how : 'done');
    const { data } = how === 'code' ? { data: at.remember(run.id, node.id, d => ({ ...d, code: true })) } : at.openNode(run.id, node.id);
    at.completeNode(run.id, node.id, how === 'skipped' ? how : 'done', { worth, earned: how === 'done' ? valueNow(node, s, at.listHints(node.id), data) : unsolved(node, s) });
    // The end is reached with the last part, or with the end itself if something
    // beside the way is still open. That may be solved later, and counts as well.
    const now = { ...at.getRun(run.id), ended_at: null }, nodes = at.listNodes(trail.id), edges = at.listEdges(trail.id), progress = at.listProgress(run.id), { open, done } = computeOpen(nodes, edges, progress, now.branch_key);
    const sum = totals(nodes, edges, progress, now, open, done);
    at.setResult(run.id, sum.points, sum.max, !open.size || nodes.some(n => n.kind === 'end' && done.has(n.id)));
  }
  // Same points, same place.
  const placed = list => { let place = 0; return list.map((r, i) => ({ ...r, place: place = i && r.points === list[i - 1].points ? place : i + 1 })); };
  // What a team reads at the end: the title it has earned, its place and the ten
  // best. Nothing but names and points of others: the id of a run is a key to it.
  const BEST = 10;
  function resultOf(trail, run, sum, say) {
    const { titles, board } = trail.scoring, t = [...titles].reverse().find(x => sum.max && sum.points * 100 >= x.from * sum.max), out = { title: t ? say(t.title) : '', text: t ? say(t.text) : '' };
    if (!board) return out;
    // Whoever tries the trail out with the test key, or was taken off the list,
    // sees where they would be. Nobody else sees them.
    const all = at.listResults(trail.id);
    if (!all.some(r => r.id === run.id)) { const k = all.findIndex(r => r.points < sum.points); all.splice(k < 0 ? all.length : k, 0, { id: run.id, name: run.team_name || '', points: sum.points }); if (!run.key_id) out.trial = true; }
    const list = placed(all), me = list.find(r => r.id === run.id);
    return { ...out, place: me.place, of: list.length, best: list.slice(0, BEST).map(r => ({ place: r.place, name: r.name, points: r.points, me: r === me || undefined })) };
  }

  // What a part says aloud: where that stands in the studio, its recordings, and
  // the text they belong to.
  function voicesOf(n, finds) {
    const v = n.voice || {}, q = (n.riddle && n.riddle.form === 'questions' && n.riddle) || { items: [], choices: [] };
    return [['Aufgabe', v.task, n.task], ['Beim Ankommen', v.arrive, n.arrive], ['Beim Weitergehen', v.depart, n.depart], ['Erster Satz', q.opening_voice, q.opening],
      ...q.items.map((x, i) => [`Antwort ${i + 1}`, x.a_voice, x.a]), ...q.choices.map((x, i) => [`Reaktion ${i + 1}`, x.reply_voice, x.reply]),
      ...finds.filter(a => a.kind === 'note').map(a => [`„${a.title}“`, (a.meta || {}).voice, a.body])].filter(x => x[1]);
  }
  // What plays where. A part without a piece of its own goes on with what plays
  // already: "before" is what that is by the team's way, for a phone that has not
  // heard it. A piece the trail does not have any more counts as none. The phone
  // gets the pieces of the parts it is at and of those right behind them, so that
  // they are there in time, and no others.
  function musicOf(trail, run, nodes, edges, open, progress) {
    const s = trail.sound, has = new Map(((s || {}).music || []).map(m => [m.id, m])), own = n => n && (n.music === 'none' || has.has(n.music)) ? n.music : '';
    if (!s || !(s.start || nodes.some(n => has.has(n.music)) || Object.values(s.effects).some(Boolean))) return null;
    const byId = new Map(nodes.map(n => [n.id, n]));
    const before = progress.filter(p => p.done_at).sort((a, b) => a.done_at - b.done_at || a.id - b.id).reduce((m, p) => own(byId.get(p.node_id)) || m, s.start || 'none');
    const here = [...open].map(id => own(byId.get(id)) || before), soon = edges.filter(e => open.has(e.from_node)).map(e => own(byId.get(e.to_node)));
    const pieces = [...new Set([...(run.started_at ? [] : [s.start]), ...here, ...soon])].filter(id => has.has(id)).map(id => { const { title, ...m } = has.get(id); return m; });
    return { own, view: { start: s.start, before, pieces, effects: s.effects } };
  }
  const sounds = (trail, k) => !!(trail.sound && trail.sound.effects[k]);
  // Where the sound comes from, as this phone sees it: from here, from another
  // phone of the team, or from none. The phone that began the trail is asked.
  const soundOf = (run, device) => run.sound_on === null ? (device && device === (at.listPhones(run.id)[0] || {}).device ? 'ask' : 'off')
    : !run.sound_on ? 'off' : run.sound_on === device ? 'here' : 'elsewhere';

  // A part's riddle as a phone may see it. Which object belongs where, which
  // choice is right, who lies and what nobody has asked yet stays here, and so
  // does the voice that says it.
  function riddleView(n, say, aloud, have, reach, p, isDone) {
    const r = n.riddle, data = (p && p.data) || {};
    if (!r || n.trigger_kind !== 'answer') return null;
    if (r.form === 'questions') {
      const who = { form: 'questions', who: say(r.who), portrait: r.portrait };
      // Behind them it is only the last word: what the team chose, and the reply.
      if (isDone) {
        const c = r.choices.find(x => x.id === data.chosen), reply = c ? say(c.reply) : '';
        return reply ? { ...who, choice: { label: say(c.label), image: c.image }, reply, reply_voice: aloud(c.reply_voice) } : null;
      }
      const asked = data.asked || [], tried = data.tried || [];
      return { ...who, code: !!n.post_code, opening: say(r.opening), opening_voice: aloud(r.opening_voice), limit: r.limit,
        items: r.items.map(q => ({ id: q.id, q: say(q.q), ...(asked.includes(q.id) ? { a: say(q.a), a_voice: aloud(q.a_voice) } : {}) })),
        choices: r.choices.map(c => ({ id: c.id, label: say(c.label), image: c.image, ...(tried.includes(c.id) ? { reply: say(c.reply), reply_voice: aloud(c.reply_voice) } : {}) })),
        tried, said: data.said || [] };
    }
    if (r.form === 'vote') {
      const it = { form: 'vote', question: say(r.question), options: r.options.map(o => ({ id: o.id, label: say(o.label), text: isDone ? undefined : say(o.text) })) };
      // What the others said is only for a team that has said something itself.
      return !isDone ? { ...it, code: !!n.post_code } : data.vote ? { ...it, result: tally(n, data.vote) } : null;
    }
    if (isDone) return null;
    if (r.form === 'match') {
      const coming = reach(n.id);
      return { form: 'match', image: r.image, code: !!n.post_code,
        missing: r.slots.filter(s => slotState(s, have, coming) === 'coming').length,
        slots: r.slots.map(s => ({ id: s.id, label: say(s.label), x: s.x, y: s.y, w: s.w,
          open: slotState(s, have, coming) === 'open' || undefined })) };
    }
    return null;
  }

  // ── Two halves ─────────────────────────────────────────────────────────────
  // A find can be for the first or for the second half of a team's phones. A
  // phone counts while it listens, and for two minutes after it was last heard.
  // One that sleeps in a pocket gets the same two minutes from the moment the
  // part opens: otherwise the first phone at the post would have both at once,
  // nearly every time. Whoever is alone after that gets both halves, and a part
  // that has shown both to one phone shows them to all, so nothing disappears.
  const AWAKE = 2 * 60000;
  const phoneOf = a => (a.appear_when || {}).phone;
  function share(run, node, p, device, now) {
    if (!device || (p && p.data.both)) return { both: true };
    const on = new Set([...(live.get(run.id) || [])].map(c => c.device)), opened = (p && p.opened_at) || now;
    const all = at.listPhones(run.id).map(x => {
      const sure = x.device === device || on.has(x.device) ? Infinity : x.seen_at + AWAKE;
      return { ...x, sure, until: x.gone ? sure : Math.max(sure, opened + AWAKE) };
    });
    const here = all.filter(x => x.until > now), me = here.find(x => x.device === device);
    if (!me || here.length < 2) { showBoth(run, node); return { both: true }; }
    // Everyone keeps the half they have. A new phone takes the rarer one, and if
    // nobody is left for a half, the phone that joined last takes it over.
    const holders = h => here.filter(x => x.half === h).length;
    const take = (x, h) => { x.half = h; at.setPhoneHalf(run.id, x.device, h); };
    for (const x of here) if (!x.half) take(x, holders(1) <= holders(2) ? 1 : 2);
    for (const h of [1, 2]) if (!holders(h)) take(here[here.length - 1], h);
    const others = here.filter(x => x !== me);
    return { half: me.half, asleep: others.every(x => x.sure <= now), next: Math.min(...others.map(x => x.until)) - now };
  }
  // Both halves for the whole team, in this part. Nobody waits a second time for
  // the phones that did not turn up, until they are seen again. Says whether
  // that is news.
  function showBoth(run, node) {
    let news = false;
    at.remember(run.id, node.id, d => { news = !d.both; return news ? { ...d, both: true } : d; });
    const on = new Set([...(live.get(run.id) || [])].map(c => c.device));
    if (news) at.listPhones(run.id).filter(x => !on.has(x.device) && x.seen_at + AWAKE <= Date.now()).forEach(x => at.setPhoneGone(run.id, x.device));
    return news;
  }

  // ── Languages ──────────────────────────────────────────────────────────────
  // Every phone reads the trail in its own language and says which with every
  // request. One that says none, or one this trail does not have, gets the
  // team's, and failing that the trail's first.
  const langOf = (req, run, trail) => [req.get('X-AT-Lang'), run.lang].find(l => trail.langs.includes(l)) || trail.langs[0] || 'de';
  // A find can belong to one language: a picture or a recording with words in
  // it. A phone shows those of its own. Where a part has none, it shows the ones
  // of the trail's first language, so nobody misses a clue, and that holds for
  // each half of a shared part by itself.
  const tongueOf = a => (a.appear_when || {}).lang;
  const TONGUE = { de: 'Deutsch', en: 'Englisch', fr: 'Französisch', it: 'Italienisch', es: 'Spanisch' };
  function readable(finds, lang, first) {
    const has = (half, l) => finds.some(a => phoneOf(a) === half && tongueOf(a) === l);
    const shown = new Map([undefined, 1, 2].map(half => [half, [lang, first].find(l => has(half, l))]));
    return a => !tongueOf(a) || tongueOf(a) === shown.get(phoneOf(a));
  }
  // Whether a trail ever asks a phone where it is.
  const asksWhere = nodes => nodes.some(n => n.kind === 'nav' ? (n.nav_mode || 'none') !== 'none' : n.trigger_kind === 'gps');
  // The line at the top of the player has room for this many parts, one piece
  // each. A longer trail fills it by how much of the team's own way is done.
  const LINE = 12;

  // ── Player payload ─────────────────────────────────────────────────────────
  // Everything the player app is allowed to know. Answers, post codes and
  // unreleased hints never leave the server: the quiz leak we fixed in Rail
  // Adventure came from exactly this kind of payload. It is made for the phone
  // that asks: another one of the same team may be shown other finds, and read
  // another language.
  function playerView(run, req) {
    const trail = at.getTrail(run.trail_id), device = deviceOf(req);
    if (!trail) return null;
    const nodes = at.listNodes(trail.id);
    const edges = at.listEdges(trail.id);
    const progress = at.listProgress(run.id);
    const progByNode = new Map(progress.map(p => [p.node_id, p]));
    const { open, done } = computeOpen(nodes, edges, progress, run.branch_key);
    // A part's clock starts the first time it is in play. The hint ladder and
    // the skip offer both run on it. It used to wait for the player app to call
    // /open, which it never did, so only the first part ever had a clock: later
    // hints never released and "skip after N minutes" never came.
    for (const id of open) {
      const p = progByNode.get(id);
      if (!p || !p.opened_at) progByNode.set(id, at.openNode(run.id, id));
    }
    const lang = langOf(req, run, trail), first = trail.langs[0] || 'de', say = words => at.pick(words, lang, first);
    // A voice speaks the phone's language or not at all, and only what stands on
    // the screen already.
    const aloud = v => (v && v[lang]) || undefined;
    const voiceOf = (v, isDone) => { const o = !v ? {} : isDone ? { arrive: aloud(v.arrive), depart: aloud(v.depart) } : { task: aloud(v.task) }; return Object.values(o).some(Boolean) ? o : undefined; };
    const loud = nodes.some(n => voicesOf(n, []).some(x => aloud(x[1]))) || at.listSpokenNotes(trail.id).some(aloud);
    const music = musicOf(trail, run, nodes, edges, open, progress);
    const scoring = counts(trail) ? trail.scoring : null, all = scoring && totals(nodes, edges, progress, run, open, done), sum = all && all.max ? all : null;
    const now = Date.now();
    const have = ringOf(nodes, progress);
    const coming = not => stillToCome(nodes, edges, open, done, run.branch_key, not);
    // The first words of a trail are one text, or one for each language.
    const intro = Object.fromEntries(Object.entries(trail.intro).map(([k, v]) => [k, typeof v === 'string' ? v : say(v)]));

    const visible = nodes.filter(n => open.has(n.id) || done.has(n.id));
    const coordsFor = n => {
      if (n.kind === 'nav') {
        const t = navTarget(n, nodes, edges, run.branch_key);
        return t ? { lat: t.lat, lng: t.lng } : null;
      }
      if (n.trigger_kind === 'gps' && n.lat != null) return { lat: n.lat, lng: n.lng };
      return null;
    };
    return {
      run: {
        id: run.id, team_name: run.team_name, join_code: run.join_code,
        lang, branch_key: run.branch_key,
        started_at: run.started_at, finished_at: run.finished_at,
        ring: [...have.values()].map(g => ({ id: g.id, name: say(g.name), text: say(g.text), image: g.image })),
        ring_total: new Set([...have.keys(), ...coming(null)]).size,
        sound: loud || music ? soundOf(run, device) : undefined,
        music: music ? music.view : undefined,
        points: sum ? sum.points : undefined, points_max: sum ? sum.max : undefined,
        result: sum && (run.ended_at || !open.size) ? resultOf(trail, run, sum, say) : undefined,
      },
      trail: {
        id: trail.id, name: intro.title || trail.name, city: trail.city,
        langs: trail.langs, intro, theme: trail.theme,
        video_path: trail.video_path, halves: at.sharesOut(trail.id) || undefined, locates: asksWhere(nodes),
        // What costs points in this trail, for the rules on the first page.
        costs: sum ? { hints: scoring.hint + scoring.solution > 0, wrong: scoring.wrong > 0 } : undefined,
      },
      total: nodes.length,
      done: done.size,
      way: nodes.length > LINE ? { total: done.size + ahead(nodes, edges, open, done, run.branch_key, null).size, done: done.size } : undefined,
      nodes: visible.map(n => {
        const p = progByNode.get(n.id);
        const isDone = done.has(n.id);
        const openedAt = p && p.opened_at;
        const minutesHere = openedAt ? (now - openedAt) / 60000 : 0;
        // Only hints whose clock has run are sent at all. Where they cost points,
        // one is its price and nothing else until somebody opens it.
        const rungs = at.listHints(n.id), priced = scoring && n.points > 0, data = (p && p.data) || {}, opened = data.hints || [], value = d => valueNow(n, scoring, rungs, d);
        const hints = rungs.map((h, i) => ({ h, k: i + 1 }))
          .filter(({ h, k }) => priced && (isDone || opened.includes(k)) ? opened.includes(k) : minutesHere >= (h.after_minutes || 0))
          .map(({ h, k }) => !priced ? { text: say(h.text), resolves: !!h.resolves } : opened.includes(k) ? { n: k, text: say(h.text), resolves: !!h.resolves }
            : { n: k, cost: value(data) - value({ ...data, hints: [...opened, k] }), resolves: !!h.resolves });
        const nextHintIn = rungs
          .map(h => (h.after_minutes || 0) - minutesHere)
          .filter(m => m > 0).sort((a, b) => a - b)[0];
        // The next thing the clock brings: a hint, the way past, a late find.
        // The phone comes back for it then, without anyone touching it.
        const finds = at.listAssets(n.id), half = finds.some(phoneOf) ? share(run, n, p, device, now) : null;
        const reads = readable(finds, lang, first), forMe = a => reads(a) && (!half || half.both || !phoneOf(a) || phoneOf(a) === half.half);
        const due = isDone ? [] : [nextHintIn, (n.skip_after_min || 0) - minutesHere, half && half.next < Infinity ? half.next / 60000 : 0,
          ...finds.map(a => forMe(a) && (a.appear_when || {}).on === 'delay' ? (Number(a.appear_when.minutes) || 0) - minutesHere : 0)].filter(m => m > 0);
        const assets = finds.filter(forMe).filter(a => {
          const w = a.appear_when || {};
          if (w.on === 'solve') return isDone;
          if (w.on === 'delay') return minutesHere >= (Number(w.minutes) || 0);
          return true;
        }).map(a => ({
          id: a.id, kind: a.kind, path: ['page', 'model', 'ar'].includes(a.kind) ? '' : a.path, preload: !!a.preload,
          title: say((a.meta || {}).title) || a.title,
          meta: C.TOOL_META[a.kind] ? toolView(a, say) : undefined,
          ios: a.kind === 'model' ? !!(a.meta && a.meta.usdz) : undefined,
          ref: ['link', 'phone', 'email'].includes(a.kind) ? a.ref : undefined,
          body: a.kind === 'note' ? say(a.body) : undefined,
          look: a.kind === 'note' ? (a.meta && a.meta.look) || 'letter' : undefined,
          voice: a.kind === 'note' ? aloud((a.meta || {}).voice) : undefined,
          subject: a.kind === 'email' ? (a.meta && a.meta.subject) || '' : undefined,
          shown: a.kind === 'page' ? (a.meta && a.meta.display_url) || '' : undefined,
          name: a.kind === 'file' ? (a.meta && a.meta.name) || '' : undefined,
          size: a.kind === 'file' ? (a.meta && a.meta.size) || 0 : undefined,
          ar: a.kind === 'ar' ? arView(a) : undefined,
          half: (half && !half.both && !!phoneOf(a)) || undefined,
        }));
        const elsewhere = finds.filter(a => !forMe(a)).map(a => a.id);

        return {
          id: n.id, kind: n.kind, status: isDone ? (p && p.status) || 'done' : 'open',
          title: say(n.title),
          task: say(n.task),
          arrive: isDone ? say(n.arrive) : '',
          depart: isDone ? say(n.depart) : '',
          voice: voiceOf(n.voice, isDone),
          music: (music && !isDone && music.own(n)) || undefined,
          trigger_kind: n.trigger_kind,
          story_media: n.story_media || 'text',
          design: hasDesign(n.design) ? n.design : null,
          riddle: riddleView(n, say, aloud, have, coming, p, isDone),
          story_media_path: n.story_media_path || null,
          nav_mode: n.nav_mode,
          // Coordinates only go out when the node actually uses them, and only
          // for a node already in play. Otherwise the whole route leaks.
          lat: coordsFor(n) ? coordsFor(n).lat : null,
          lng: coordsFor(n) ? coordsFor(n).lng : null,
          radius_m: n.radius_m,
          style: n.style,
          points: n.points,
          ...(!sum ? {} : isDone ? { worth: p.worth || 0, earned: p.earned || 0, by_code: data.code }
            : { worth: n.points || 0, left: value(data), next_wrong: (data.wrong || []).length ? value(data) - value({ ...data, wrong: [...data.wrong, ''] }) : undefined, by_skip: n.points > 0 ? unsolved(n, scoring) : undefined }),
          hints,
          hints_total: rungs.length,
          next_hint_in_min: nextHintIn === undefined ? null : Math.ceil(nextHintIn),
          can_skip: !!(n.skip_after_min && minutesHere >= n.skip_after_min),
          wait_s: (!isDone && pauseLeft(data)) || undefined,
          due_in_s: due.length ? Math.ceil(Math.min(...due) * 60) : null,
          assets,
          // Only where a part shares its finds out: which half this phone has.
          // And the finds that only another one shows, for its half or its language.
          halves: !half ? undefined : half.both ? { both: true } : { half: half.half, asleep: half.asleep || undefined },
          elsewhere: elsewhere.length ? elsewhere : undefined,
          choices: n.kind === 'gate'
            ? edges.filter(e => e.from_node === n.id)
                   .map(e => ({ to: e.to_node, label: say(e.label), branch_key: e.branch_key }))
            : [],
        };
      }),
    };
  }

  function requireRun(req, res) {
    const run = at.getRun(req.params.runId);
    if (!run) { res.status(404).json({ error: 'unknown_run' }); return null; }
    if (deviceOf(req)) at.phoneSeen(run.id, deviceOf(req));
    return run;
  }

  // The part a phone means, which has to be one the team is at right now: what
  // is behind it is done, what is ahead may not be passed from here.
  function requireOpen(req, res, run) {
    const node = at.getNode(req.params.nodeId);
    if (!node || node.trail_id !== run.trail_id) { res.status(404).json({ error: 'unknown_node' }); return null; }
    const edges = at.listEdges(run.trail_id);
    if (!computeOpen(at.listNodes(run.trail_id), edges, at.listProgress(run.id), run.branch_key).open.has(node.id)) { res.status(409).json({ error: 'not_open' }); return null; }
    return { node, edges };
  }

  // ════════════════════════════ PLAYER ══════════════════════════════════════
  // What a phone is told is for this phone alone, its half and its language: no
  // cache on the way may hand it to another one.
  r.use('/api/at/run', (req, res, next) => { res.setHeader('Cache-Control', 'private, no-cache'); next(); });

  r.post('/api/at/redeem', (req, res) => {
    const out = at.redeemKey(req.body.code, {
      teamName: req.body.teamName, lang: req.body.lang || req.get('X-AT-Lang'), trailId: req.body.trailId,
    });
    if (out.error) return res.status(out.error === 'unknown_code' ? 404 : 409).json(out);
    if (req.body.teamName) at.setRunTeam(out.run.id, req.body.teamName);
    if (req.body.lang && at.getTrail(out.run.trail_id).langs.includes(req.body.lang)) at.setRunLang(out.run.id, req.body.lang);
    const run = at.getRun(out.run.id);
    res.json({ runId: run.id, joinCode: run.join_code, reused: !!out.reused });
  });

  // ── Several phones, one team ───────────────────────────────────────────────
  // Every phone of a team listens on one stream per run. When one phone moves
  // the run on, the others hear about it within a moment and fetch the new
  // state themselves: the stream only says what changed and which phone did
  // it. A locked screen closes its stream, so the number of phones listening
  // is told to everyone as phones come and go.
  const live = new Map();                 // runId -> Set<{ res, device }>
  const LIVE_MAX = 12;
  const deviceOf = req => String(req.get('X-AT-Device') || req.query.device || '')
    .replace(/[^A-Za-z0-9]/g, '').slice(0, 24);
  function broadcast(runId, ev) {
    const set = live.get(runId); if (!set) return;
    const line = 'data: ' + JSON.stringify(ev) + '\n\n';
    for (const c of set) { try { c.res.write(line); } catch (e) {} }
  }
  function presence(runId) {
    const set = live.get(runId);
    broadcast(runId, { type: 'presence', phones: new Set([...(set || [])].map(c => c.device)).size });
  }
  const told = (req, run, ev) => broadcast(run.id, Object.assign({ by: deviceOf(req) }, ev));
  r.get('/api/at/run/:runId/live', (req, res) => {
    const run = requireRun(req, res); if (!run) return;
    let set = live.get(run.id);
    if (!set) { set = new Set(); live.set(run.id, set); }
    if (set.size >= LIVE_MAX) return res.status(429).json({ error: 'too_many_phones' });
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 3000\n\n');
    const c = { res, device: deviceOf(req) || ('anon' + crypto.randomBytes(4).toString('hex')) };
    set.add(c);
    presence(run.id);
    // Proxies close a stream that stays silent; a comment every 20 s keeps it open.
    // Every third time it is noted that the phone is still there.
    let n = 0;
    const beat = setInterval(() => { try { res.write(': ping\n\n'); if (++n % 3 === 0) at.phoneStill(run.id, c.device); } catch (e) {} }, 20000);
    req.on('close', () => {
      clearInterval(beat); set.delete(c);
      try { at.phoneStill(run.id, c.device); } catch (e) {}
      if (!set.size) live.delete(run.id); else presence(run.id);
    });
  });
  // The address of this app, as whoever asks sees it.
  const homeOf = req => {
    const proto = String(req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
    return `${proto === 'http' ? 'http' : 'https'}://${String(req.get('host') || '').replace(/[^A-Za-z0-9.:\-\[\]]/g, '')}`;
  };
  // The way in for another phone: a QR code that opens the trail straight
  // into this run. Drawn here, so it works with the team's own address.
  r.get('/api/at/run/:runId/join-qr', async (req, res) => {
    const run = requireRun(req, res); if (!run) return;
    if (!run.join_code) return res.status(404).end();
    const url = `${homeOf(req)}/at-play.html?join=${encodeURIComponent(run.join_code)}`;
    try {
      const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#14110F', light: '#F4F1EA' } });
      res.setHeader('Content-Type', 'image/svg+xml');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.send(svg);
    } catch (e) { res.status(500).end(); }
  });

  // A second phone in the same team. Keeps a trail alive when a battery dies,
  // and gives a team more eyes.
  r.post('/api/at/join', (req, res) => {
    const run = at.findRunByJoinCode(req.body.code);
    if (!run) return res.status(404).json({ error: 'unknown_code' });
    res.json({ runId: run.id });
  });

  r.get('/api/at/run/:runId', (req, res) => {
    const run = requireRun(req, res); if (!run) return;
    const view = playerView(run, req);
    if (!view) return res.status(404).json({ error: 'unknown_trail' });
    res.json(view);
  });

  r.post('/api/at/run/:runId/start', (req, res) => {
    const run = requireRun(req, res); if (!run) return;
    at.startRun(run.id);
    // Open every root node so its hint clock begins.
    const nodes = at.listNodes(run.trail_id), edges = at.listEdges(run.trail_id);
    for (const n of nodes) if (!edges.some(e => e.to_node === n.id)) at.openNode(run.id, n.id);
    told(req, run, { type: 'start' });
    res.json(playerView(at.getRun(run.id), req));
  });

  r.post('/api/at/run/:runId/node/:nodeId/open', (req, res) => {
    const run = requireRun(req, res); if (!run) return;
    const it = requireOpen(req, res, run); if (!it) return;
    at.openNode(run.id, it.node.id);
    res.json(playerView(run, req));
  });

  const bare = s => String(s).toUpperCase().replace(/\s|-/g, '');
  const isPostCode = (node, typed) => !!(node.post_code && typed && bare(typed) === bare(node.post_code));
  // What a team types, against the answers of every language.
  const accepted = node => Object.values(node.answers || {}).flatMap(list => Array.isArray(list) ? list : typeof list === 'string' ? list.split(',').map(s => s.trim()) : []);
  const judge = (node, typed) => checkAnswer(accepted(node), typed, { match: node.answer_match, caps: !!node.answer_case_sensitive });

  // The one endpoint that decides whether a team gets through a station.
  r.post('/api/at/run/:runId/node/:nodeId/solve', (req, res) => {
    const run = requireRun(req, res); if (!run) return;
    const node = at.getNode(req.params.nodeId);
    if (!node || node.trail_id !== run.trail_id) return res.status(404).json({ error: 'unknown_node' });

    const nodes = at.listNodes(run.trail_id), edges = at.listEdges(run.trail_id);
    const { open } = computeOpen(nodes, edges, at.listProgress(run.id), run.branch_key);
    if (!open.has(node.id)) return res.status(409).json({ error: 'not_open' });

    at.bumpAttempts(run.id, node.id);
    // A Peilung is a signpost, not a lock. It has no answer and no radius of
    // its own, so walking past it is always allowed.
    const kind = node.kind === 'nav' ? 'none' : (node.trigger_kind || 'answer');

    // The post code always works, whatever the node's own trigger is. It is the
    // way through when the camera, the GPS or the puzzle has defeated a team.
    // Where a code is what the part asks for, it is the solution, and in a pause it
    // waits like any other answer.
    const typed = String(req.body.answer || req.body.code || '').trim();
    const sought = ['qr', 'code'].includes(kind), rest = pauseLeft(at.openNode(run.id, node.id).data);
    if (isPostCode(node, typed) && !(sought && rest)) {
      finishPart(run, node, sought ? 'done' : 'code');
      told(req, run, { type: 'solve', node: node.id });
      return res.json({ ok: true, via: 'post_code', state: playerView(run, req) });
    }

    // A code that is not the one from the sign is no try at a riddle with a form of
    // its own.
    if (kind === 'answer' && node.riddle && req.body.code !== undefined) return res.json({ ok: false, reason: 'wrong' });

    // While the team has to wait nothing is looked at, and nothing says whether it
    // would have been right.
    if (rest) return res.json({ ok: false, reason: 'wait', state: playerView(run, req) });

    // A wrong try. The phone with the sound says it too, whichever phone tried,
    // and every phone knows how long the pause is and what the hints cost now.
    const missed = what => {
      const state = wrongTry(run, node, what) ? playerView(run, req) : undefined;
      if (state || sounds(at.getTrail(run.trail_id), 'wrong')) told(req, run, { type: 'try', node: node.id });
      return { state };
    };

    // A riddle of its own form takes only what that form asks for.
    if (kind === 'answer' && node.riddle) {
      const via = node.riddle.form, no = more => res.json({ ok: false, reason: 'wrong', ...more });
      if (via === 'questions') {
        const list = node.riddle.choices, c = list.find(x => x.id === req.body.choice), more = {};
        // A talk without a decision is passed by going on. And if nobody marked
        // a right choice, any of them opens: that is our mistake, not the team's.
        if (list.length) {
          if (!c) return no();
          const trail = at.getTrail(run.trail_id);
          more.reply = at.pick(c.reply, langOf(req, run, trail), trail.langs[0]);
          if (!c.right && list.some(x => x.right)) {
            at.remember(run.id, node.id, d => (d.tried || []).includes(c.id) ? d : { ...d, tried: [...(d.tried || []), c.id], said: [...(d.said || []), { c: c.id }] });
            wrongTry(run, node, c.id);
            told(req, run, { type: 'try', node: node.id });
            return no({ ...more, state: playerView(run, req) });
          }
          at.remember(run.id, node.id, d => ({ ...d, chosen: c.id }));
        }
        finishPart(run, node);
        told(req, run, { type: 'solve', node: node.id });
        return res.json({ ok: true, via: 'choice', ...more, state: playerView(run, req) });
      } else if (via === 'match') {
        const progress = at.listProgress(run.id), have = ringOf(nodes, progress), { open: now, done } = computeOpen(nodes, edges, progress, run.branch_key);
        const coming = stillToCome(nodes, edges, now, done, run.branch_key, node.id), put = C.isObj(req.body.match) ? req.body.match : {};
        const right = node.riddle.slots.filter(s => { const st = slotState(s, have, coming); return st === 'open' || (st === 'have' && put[s.id] === s.item); }).length;
        if (right < node.riddle.slots.length) return no({ right, ...missed(node.riddle.slots.map(s => String(put[s.id] || '')).join('|').slice(0, 400)) });
      } else if (via === 'vote') {
        const o = node.riddle.options.find(x => x.id === req.body.vote);
        if (!o) return no();
        at.remember(run.id, node.id, d => ({ ...d, vote: o.id }));
        // Somebody trying the trail out with the test key does not count.
        if (run.key_id) at.castVote(node.id, run.id, o.id);
      } else return no();
      finishPart(run, node);
      told(req, run, { type: 'solve', node: node.id });
      return res.json({ ok: true, via, state: playerView(run, req) });
    }

    if (kind === 'answer' || kind === 'code' || kind === 'qr') {
      const { result } = judge(node, typed);
      if (result !== 'right') return res.json({ ok: false, reason: result, ...(result === 'wrong' ? missed(sense(typed)) : {}) });
      finishPart(run, node);
      told(req, run, { type: 'solve', node: node.id });
      return res.json({ ok: true, via: 'answer', state: playerView(run, req) });
    }

    if (kind === 'gps') {
      const { lat, lng, accuracy } = req.body;
      if (typeof lat !== 'number' || typeof lng !== 'number') {
        return res.json({ ok: false, reason: 'no_fix' });
      }
      if (node.lat == null || node.lng == null) {
        return res.json({ ok: false, reason: 'node_has_no_location' });
      }
      const acc = Number(accuracy) || 0;
      const dist = Math.round(metresBetween(lat, lng, node.lat, node.lng));
      // A fix worse than the node's tolerance is not a failure, it is "we do
      // not know". Saying "you are 90 m away" off a +/-120 m reading is a lie.
      if (acc && acc > (node.accuracy_max || 80)) {
        return res.json({ ok: false, reason: 'weak_signal', accuracy: acc, distance: dist });
      }
      if (dist > (node.radius_m || 45)) {
        return res.json({ ok: false, reason: 'too_far', distance: dist });
      }
      finishPart(run, node);
      told(req, run, { type: 'solve', node: node.id });
      return res.json({ ok: true, via: 'gps', distance: dist, state: playerView(run, req) });
    }

    if (kind === 'ar') {
      // The camera found one of this part's patterns. Like a GPS fix, that is
      // the phone's word; what is checked here is that the pattern belongs to
      // this part and was out for the team to find.
      const a = at.getAsset(Number(req.body.ar));
      if (!a || a.kind !== 'ar' || a.node_id !== node.id || (a.appear_when || {}).on === 'solve') {
        return res.json({ ok: false, reason: 'wrong' });
      }
      finishPart(run, node);
      told(req, run, { type: 'solve', node: node.id });
      return res.json({ ok: true, via: 'ar', state: playerView(run, req) });
    }

    finishPart(run, node);
    told(req, run, { type: 'solve', node: node.id });
    res.json({ ok: true, via: 'none', state: playerView(run, req) });
  });

  // A question to the figure. It counts once, whichever phone asks it and
  // however often it is tapped, and every phone gets the answer.
  r.post('/api/at/run/:runId/node/:nodeId/ask', (req, res) => {
    const run = requireRun(req, res); if (!run) return;
    const it = requireOpen(req, res, run); if (!it) return;
    const rd = it.node.trigger_kind === 'answer' && it.node.riddle, q = rd && rd.form === 'questions' && rd.items.find(x => x.id === req.body.item);
    if (!q) return res.status(400).json({ error: 'no_question' });
    let full = false, asked = false;
    at.remember(run.id, it.node.id, d => {
      const was = d.asked || [];
      if (was.includes(q.id)) return d;
      if (was.length >= rd.limit) { full = true; return d; }
      asked = true; return { ...d, asked: [...was, q.id], said: [...(d.said || []), { q: q.id }] };
    });
    if (full) return res.status(409).json({ error: 'limit' });
    if (asked) told(req, run, { type: 'ask', node: it.node.id });
    res.json(playerView(run, req));
  });

  // Only one phone at hand after all: both halves, on every phone of the team.
  r.post('/api/at/run/:runId/node/:nodeId/both', (req, res) => {
    const run = requireRun(req, res); if (!run) return;
    const it = requireOpen(req, res, run); if (!it) return;
    if (!at.listAssets(it.node.id).some(phoneOf)) return res.status(400).json({ error: 'no_halves' });
    if (showBoth(run, it.node)) told(req, run, { type: 'both', node: it.node.id });
    res.json(playerView(run, req));
  });

  // Distance readout for a Peilung, without giving away whether you may pass.
  r.post('/api/at/run/:runId/node/:nodeId/distance', (req, res) => {
    const run = requireRun(req, res); if (!run) return;
    const node = at.getNode(req.params.nodeId);
    if (!node || node.trail_id !== run.trail_id) return res.status(404).json({ error: 'unknown_node' });
    const { lat, lng, accuracy } = req.body;
    let target = node;
    if (node.kind === 'nav') {
      target = navTarget(node, at.listNodes(run.trail_id), at.listEdges(run.trail_id), run.branch_key);
    }
    if (!target || target.lat == null || target.lng == null) return res.json({ distance: null });
    if (typeof lat !== 'number' || typeof lng !== 'number') return res.json({ distance: null });
    res.json({
      distance: Math.round(metresBetween(lat, lng, target.lat, target.lng)),
      accuracy: Number(accuracy) || null,
    });
  });

  r.post('/api/at/run/:runId/node/:nodeId/hint', (req, res) => {
    const run = requireRun(req, res); if (!run) return;
    const it = requireOpen(req, res, run); if (!it) return;
    const n = Number(req.body.n) || 1;
    // Where points are counted a hint is opened with a tap, because it costs some.
    // Opened on one phone, it is open on all.
    if (counts(at.getTrail(run.trail_id)) && it.node.points > 0) {
      const h = at.listHints(it.node.id)[n - 1];
      if (!h) return res.status(400).json({ error: 'no_hint' });
      if ((Date.now() - at.openNode(run.id, it.node.id).opened_at) / 60000 < (h.after_minutes || 0)) return res.status(409).json({ error: 'too_early' });
      at.remember(run.id, it.node.id, d => (d.hints || []).includes(n) ? d : { ...d, hints: [...(d.hints || []), n] });
    }
    at.useHint(run.id, it.node.id, n);
    told(req, run, { type: 'hint', node: it.node.id });
    res.json(playerView(run, req));
  });

  r.post('/api/at/run/:runId/node/:nodeId/skip', (req, res) => {
    const run = requireRun(req, res); if (!run) return;
    const it = requireOpen(req, res, run); if (!it) return;
    const { node } = it;
    const p = at.listProgress(run.id).find(x => x.node_id === node.id);
    const mins = p && p.opened_at ? (Date.now() - p.opened_at) / 60000 : 0;
    if (!node.skip_after_min || mins < node.skip_after_min) {
      return res.status(409).json({ error: 'too_early' });
    }
    finishPart(run, node, 'skipped');
    told(req, run, { type: 'skip', node: node.id });
    res.json(playerView(run, req));
  });

  // A gate: the team picks a branch, and everything tagged with the other key
  // stops existing for this run.
  r.post('/api/at/run/:runId/node/:nodeId/choose', (req, res) => {
    const run = requireRun(req, res); if (!run) return;
    const it = requireOpen(req, res, run); if (!it) return;
    // The way taken is one that leaves this fork, named by where it leads or by
    // its key. One without a key is a way too: it opens, and nothing closes.
    const ways = it.node.kind === 'gate' ? it.edges.filter(e => e.from_node === it.node.id) : [];
    const branch = String(req.body.branch_key || '');
    const way = ways.find(e => e.to_node === Number(req.body.to)) || ways.find(e => branch && e.branch_key === branch);
    if (!way) return res.status(400).json({ error: 'no_branch' });
    if (way.branch_key) at.setRunBranch(run.id, way.branch_key);
    finishPart(run, it.node);
    told(req, run, { type: 'choose', node: it.node.id });
    res.json(playerView(at.getRun(run.id), req));
  });

  r.post('/api/at/run/:runId/finish', (req, res) => {
    const run = requireRun(req, res); if (!run) return;
    at.finishRun(run.id);
    told(req, run, { type: 'finish' });
    res.json(playerView(at.getRun(run.id), req));
  });

  // The team's own language, for the phones that have not chosen one.
  r.post('/api/at/run/:runId/lang', (req, res) => {
    const run = requireRun(req, res); if (!run) return;
    if (!at.getTrail(run.trail_id).langs.includes(req.body.lang)) return res.status(400).json({ error: 'no_language' });
    at.setRunLang(run.id, req.body.lang);
    told(req, run, { type: 'lang' });
    res.json(playerView(at.getRun(run.id), req));
  });

  // The name a team goes by on the list of the best. It is asked for on the last
  // screen, when there is something to put it on.
  r.post('/api/at/run/:runId/team', (req, res) => {
    const run = requireRun(req, res); if (!run) return;
    const trail = at.getTrail(run.trail_id);
    if (!counts(trail) || !trail.scoring.board) return res.status(409).json({ error: 'no_board' });
    const name = Array.from((typeof req.body.name === 'string' ? req.body.name : '').replace(/[\p{C}\p{Z}]+/gu, ' ').replace(/(\p{M}{2})\p{M}+/gu, '$1').trim()).slice(0, 30).join('').trim();
    if (!name) return res.status(400).json({ error: 'no_name' });
    at.setRunTeam(run.id, name); told(req, run, { type: 'team' });
    res.json(playerView(at.getRun(run.id), req));
  });

  // The sound comes from one phone of a team, or from none. Turned on at another
  // one it moves there; only the phone it comes from can turn it off.
  r.post('/api/at/run/:runId/sound', (req, res) => {
    const run = requireRun(req, res); if (!run) return;
    const device = deviceOf(req);
    if (!device) return res.status(400).json({ error: 'no_device' });
    const to = req.body.on ? device : run.sound_on === device || run.sound_on === null ? '' : run.sound_on;
    if (to !== run.sound_on) { at.setRunSound(run.id, to); told(req, run, { type: 'sound' }); }
    res.json(playerView(at.getRun(run.id), req));
  });

  // ════════════════════════════ STUDIO ══════════════════════════════════════
  // ── Files ──────────────────────────────────────────────────────────────────
  // Every file a find owns: its own, plus what some kinds keep beside it (the
  // iPhone copy of a 3D object, a pattern's target and what appears on it, the
  // view of today behind a picture of the past, the turning ring of a disk).
  const assetFiles = a => { const m = (a && a.meta) || {}; return [a && a.path, m.usdz, m.mind, m.src, m.now, m.inner].filter(Boolean); };
  // What a part leaves behind: the files of its finds and its own recording.
  // The pictures of its page, its object and its riddle and its voices are not
  // here; several parts can share those, so they go through dropUnused.
  const nodeFiles = n => n ? [...at.listAssets(n.id).flatMap(assetFiles), n.story_media_path].filter(Boolean) : [];
  // A file that an earlier state of a trail still names stays (see ai.js).
  function unlinkRel(rel) {
    if (rel && !String(rel).includes('..') && !at.listAiKept().includes(rel)) { try { fs.unlinkSync(path.join(UPLOAD_DIR, rel)); } catch (e) {} }
  }

  r.get('/api/at/trails', gm, (req, res) => res.json(at.listTrails()));

  r.post('/api/at/trails', gm, (req, res) => {
    const b = req.body || {}, langs = C.cleanLangs(b.langs);
    const id = at.createTrail({ ...b, langs: langs.length ? langs : undefined });
    res.json({ id, success: true });
  });

  r.get('/api/at/trails/:id', gm, (req, res) => {
    const trail = at.getTrail(req.params.id);
    if (!trail) return res.status(404).json({ error: 'not_found' });
    const nodes = at.listNodes(trail.id).map(n => ({
      ...n, hints: at.listHints(n.id), assets: at.listAssets(n.id),
    }));
    const a = at.getAi(trail.id);
    res.json({ trail, nodes, edges: at.listEdges(trail.id), ai: { on: !!a, changed_at: a ? Number(a.changed_at) || 0 : 0 } });
  });

  // Somebody saves what an AI has changed since they opened it: they are told
  // first, and can save all the same. Only a page that says when it last looked
  // is asked.
  const aiWasFaster = (seen, row) => seen !== undefined && !!row && Number(row.ai_at || 0) > (Number(seen) || 0);
  const tellFaster = (res, row) => res.status(409).json({ error: 'ai_changed', ai_at: Number(row.ai_at) });
  r.put('/api/at/trails/:id', gm, (req, res) => {
    const b = { ...(req.body || {}) };
    if (aiWasFaster(b.ai_seen, at.getTrail(req.params.id))) return tellFaster(res, at.getTrail(req.params.id));
    if (b.langs !== undefined && !(b.langs = C.cleanLangs(b.langs)).length) return res.status(400).json({ error: 'no_language' });
    if (b.intro !== undefined) b.intro = C.cleanIntro(b.intro);
    if (b.theme !== undefined) {
      b.theme = C.cleanTheme(b.theme);
      const pairs = C.themeProblems(b.theme);
      if (pairs.length) return res.status(400).json({ error: 'low_contrast', pairs });
    }
    if (b.scoring !== undefined) b.scoring = C.cleanScoring(b.scoring);
    const before = soundFiles((at.getTrail(req.params.id) || {}).sound);
    if (b.sound !== undefined) {
      b.sound = C.cleanSound(b.sound);
      const all = b.sound ? [...b.sound.music.map(m => [m.file, m.title || m.id]), ...Object.values(b.sound.effects).filter(Boolean).map(f => [f, 'Kurzer Ton'])] : [];
      const lost = all.find(([f]) => !fs.existsSync(path.join(UPLOAD_DIR, f)));
      if (lost) return res.status(409).json({ error: 'sound_gone', name: lost[1] });
    }
    const ok = at.updateTrail(req.params.id, b);
    if (ok && b.sound !== undefined) { const after = soundFiles(b.sound), gone = before.filter(f => !after.includes(f)); if (gone.length) dropUnused(gone); at.forgetMusic(req.params.id, b.sound ? b.sound.music.map(m => m.id) : []); }
    res.json({ success: ok });
  });

  // ── What the teams came to ─────────────────────────────────────────────────
  // One can be taken off the list, for its name for example, or all of them. The
  // teams keep what they have, only nobody else sees it any more.
  r.get('/api/at/trails/:id/results', gm, (req, res) => {
    const all = placed(at.listResults(req.params.id));
    res.json({ results: all.slice(0, 500), total: all.length });
  });
  r.delete('/api/at/trails/:id/results', gm, (req, res) => res.json({ success: true, gone: at.hideResults(req.params.id) }));
  r.delete('/api/at/trails/:id/results/:runId', gm, (req, res) => {
    if (!at.hideResults(req.params.id, req.params.runId)) return res.status(404).json({ error: 'not_found' });
    res.json({ success: true });
  });

  // ── A trail as a file ──────────────────────────────────────────────────────
  // See trail-file.js. The login is checked before the upload is even read.
  const trailFile = createTrailFile({ UPLOAD_DIR });
  const { TrailFileError } = createTrailFile;
  r.get('/api/at/trails/:id/export', gm, async (req, res) => {
    let out;
    try { out = trailFile.exportTrail(req.params.id); }
    catch (e) {
      if (!(e instanceof TrailFileError)) console.error('[at] export:', e);
      return res.status(e instanceof TrailFileError ? 409 : 500).json({ error: 'not_exportable',
        message: e instanceof TrailFileError ? e.message : 'Der Export ist fehlgeschlagen.', problems: e.problems || [] });
    }
    if (!out) return res.status(404).json({ error: 'not_found' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${out.name}.zip"`);
    res.setHeader('Cache-Control', 'no-store');
    try { await writeZip(res, out.json, out.files); }
    catch (e) { console.error('[at] export:', e.message); res.destroy(); }
  });
  r.post('/api/at/trails/import', gm, upload.single('file'), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'no_file', message: 'Es ist keine Datei angekommen.', problems: [] });
    try { res.json({ success: true, ...await trailFile.importTrail(req.file.path) }); }
    catch (e) {
      const known = e instanceof TrailFileError;
      if (!known) console.error('[at] import:', e);
      res.status(known ? 400 : 500).json({ error: known ? 'bad_trail_file' : 'import_failed',
        message: known ? e.message : 'Der Import ist fehlgeschlagen.', problems: known ? e.problems : [] });
    } finally { fs.unlink(req.file.path, () => {}); }
  });

  // Deleting a trail or a part used to delete only rows: every upload stayed on
  // the disk for good. Now the files go with them, once the rows are gone.
  r.delete('/api/at/trails/:id', gm, (req, res) => {
    const nodes = at.listNodes(req.params.id);
    const files = [...nodes.flatMap(nodeFiles), (at.getTrail(req.params.id) || {}).video_path];
    const shared = [...nodes.flatMap(n => [...sharedFiles(n)]), ...at.listSpokenNotes(Number(req.params.id)).flatMap(voiceFiles), ...soundFiles((at.getTrail(req.params.id) || {}).sound)];
    const kept = ai.allOf(req.params.id);
    at.deleteTrail(req.params.id);
    files.forEach(unlinkRel);
    dropUnused(shared);
    ai.clear(kept);
    res.json({ success: true });
  });

  const wholePoints = v => Math.round(C.numIn(v, 0, 1000000, 0, C.quiet));
  r.post('/api/at/trails/:id/nodes', gm, (req, res) => {
    const b = req.body || {};
    const id = at.createNode(req.params.id, { ...b, points: wholePoints(b.points), answer_match: C.pickIn(b.answer_match, MATCHES, 'typos', C.quiet) });
    res.json({ id, success: true });
  });

  r.put('/api/at/nodes/:id', gm, (req, res) => {
    const b = { ...(req.body || {}) }, before = sharedFiles(at.getNode(req.params.id));
    if (aiWasFaster(b.ai_seen, at.getNode(req.params.id))) return tellFaster(res, at.getNode(req.params.id));
    if (b.gives !== undefined) b.gives = C.cleanGives(b.gives);
    if (b.riddle !== undefined) b.riddle = C.cleanRiddle(b.riddle);
    if (b.voice !== undefined) b.voice = C.cleanVoice(b.voice);
    if (b.music !== undefined) {
      b.music = C.cleanMusic(b.music);
      const n = at.getNode(req.params.id), all = ((n && at.getTrail(n.trail_id) || {}).sound || {}).music || [];
      if (b.music !== 'none' && !all.some(m => m.id === b.music)) b.music = '';
    }
    if (b.points !== undefined) b.points = wholePoints(b.points);
    if (b.answer_match !== undefined) b.answer_match = C.pickIn(b.answer_match, MATCHES, 'exact', C.quiet);
    if (b.design !== undefined) b.design = C.isObj(b.design) && Object.keys(b.design).length ? cleanDesign(b.design) : {};
    const ok = at.updateNode(req.params.id, b);
    if (ok && Array.isArray(b.hints)) at.setHints(req.params.id, b.hints);
    if (ok) {
      const after = sharedFiles(at.getNode(req.params.id));
      const gone = [...before].filter(f => !after.has(f));
      if (gone.length) dropUnused(gone);
    }
    res.json({ success: ok });
  });

  r.delete('/api/at/nodes/:id', gm, (req, res) => {
    const node = at.getNode(req.params.id);
    const files = nodeFiles(node);
    const gone = [...sharedFiles(node), ...(node ? at.listAssets(node.id) : []).flatMap(a => voiceFiles((a.meta || {}).voice))];
    at.deleteNode(req.params.id);
    files.forEach(unlinkRel);
    dropUnused(gone);
    res.json({ success: true });
  });

  // ── Page designs ───────────────────────────────────────────────────────────
  // The files a part uses besides its finds: the pictures on its page, of the
  // object it hands over and in its riddle, and its voices. They are named
  // at/d-…, and so are the voices of letters and the music of a trail; story
  // media and finds are never touched here.
  const voiceFiles = v => Object.values(v || {});
  const soundFiles = s => s ? [...s.music.map(m => m.file), ...Object.values(s.effects)].filter(f => /^at\/d-/.test(f)) : [];
  function sharedFiles(n) {
    const out = new Set();
    const add = v => { if (typeof v === 'string' && /^at\/d-[A-Za-z0-9._-]+$/.test(v)) out.add(v); };
    const { design: d, gives: g, riddle: q } = n || {};
    if (d && typeof d === 'object') {
      add(d.page && d.page.image);
      for (const l of d.layers || []) add(l && l.src);
    }
    if (g) add(g.image);
    if (q) { add(q.image); add(q.portrait); for (const c of q.choices || []) add(c && c.image); }
    if (n) voicesOf(n, []).forEach(x => voiceFiles(x[1]).forEach(add));
    return out;
  }
  // Drop files nothing uses any more. A copied design shares files, so every
  // part is asked; and a file uploaded within the last day is spared: it is saved
  // into its part a moment later, but music can wait in the trail's draft.
  function dropUnused(candidates) {
    const used = new Set();
    for (const n of at.listAllLooks()) for (const f of sharedFiles(n)) used.add(f);
    for (const v of at.listSpokenNotes()) for (const f of voiceFiles(v)) used.add(f);
    for (const s of at.listAllSounds()) for (const f of soundFiles(s)) used.add(f);
    for (const f of at.listAiKept()) used.add(f);
    const now = Date.now();
    let names = [];
    try { names = fs.readdirSync(AT_UPLOAD_DIR).filter(n => n.startsWith('d-')); } catch (e) { return; }
    const want = new Set([...(candidates || [])].map(f => f.slice(3)));
    for (const n of names) {
      const rel = 'at/' + n;
      if (used.has(rel)) continue;
      const file = path.join(AT_UPLOAD_DIR, n);
      let age = 0; try { age = now - fs.statSync(file).mtimeMs; } catch (e) { continue; }
      if (want.has(n) || age > 24 * 3600 * 1000) { try { fs.unlinkSync(file); } catch (e) {} }
    }
  }
  // Would this answer pass? By the same rules as in the game, with what stands in
  // the form, saved or not.
  r.post('/api/at/nodes/:id/try', gm, (req, res) => {
    const node = at.getNode(req.params.id), b = req.body || {}, typed = String(b.answer || '').trim();
    if (!node) return res.status(404).json({ error: 'unknown_node' });
    if (isPostCode(node, typed)) return res.json({ result: 'post_code' });
    for (const k of ['answers', 'answer_match', 'answer_case_sensitive']) if (b[k] !== undefined) node[k] = b[k];
    res.json(judge(node, typed));
  });
  r.put('/api/at/nodes/:id/design', gm, (req, res) => {
    const node = at.getNode(req.params.id);
    if (!node) return res.status(404).json({ error: 'unknown_node' });
    if (aiWasFaster((req.body || {}).ai_seen, node)) return tellFaster(res, node);
    const clean = cleanDesign((req.body || {}).design);
    const before = sharedFiles({ design: node.design });
    at.updateNode(node.id, { design: clean });
    const after = sharedFiles({ design: clean });
    dropUnused([...before].filter(f => !after.has(f)));
    res.json({ success: true, design: clean });
  });
  r.delete('/api/at/nodes/:id/design', gm, (req, res) => {
    const node = at.getNode(req.params.id);
    if (!node) return res.status(404).json({ error: 'unknown_node' });
    at.updateNode(node.id, { design: {} });
    dropUnused(sharedFiles({ design: node.design }));
    res.json({ success: true });
  });
  // Pictures and videos for a design: transparent PNG and WebP keep their
  // transparency, nothing is re-encoded.
  const D_IMG = /\.(png|jpe?g|webp|gif)$/i, D_VID = /\.(mp4|webm|m4v)$/i;
  r.post('/api/at/design-asset', upload.single('file'), (req, res) => {
    const drop = () => { if (req.file) { try { fs.unlinkSync(req.file.path); } catch (e) {} } };
    if (!isGmAuthed(req)) { drop(); return res.status(401).json({ error: 'Unauthorized' }); }
    if (!req.file) return res.status(400).json({ error: 'no_file' });
    const name = String(req.file.originalname || ''), mime = String(req.file.mimetype || '').toLowerCase();
    const isImg = D_IMG.test(name) && /^image\/(png|jpeg|webp|gif)$/.test(mime);
    const isVid = D_VID.test(name) && /^video\/(mp4|webm|x-m4v)$/.test(mime);
    if (!isImg && !isVid) { drop(); return res.status(400).json({ error: 'unsupported_type' }); }
    if (isImg && req.file.size > 15 * 1024 * 1024) { drop(); return res.status(400).json({ error: 'too_large' }); }
    if (!fs.existsSync(AT_UPLOAD_DIR)) fs.mkdirSync(AT_UPLOAD_DIR, { recursive: true });
    const stored = 'd-' + req.file.filename;
    const dest = path.join(AT_UPLOAD_DIR, stored);
    try { fs.renameSync(req.file.path, dest); }
    catch (e) { fs.copyFileSync(req.file.path, dest); fs.unlinkSync(req.file.path); }
    res.json({ success: true, path: 'at/' + stored, kind: isImg ? 'image' : 'video' });
  });

  // A picture of an object or in a riddle. Stored like the designer's, so it
  // goes when its last use goes; judged by its first bytes, not by its name.
  r.post('/api/at/picture', gm, upload.single('file'), (req, res) => {
    const f = keepPicture(req, 'd-');
    if (f.error) return res.status(400).json({ error: f.error });
    res.json({ success: true, path: f.path });
  });
  // A voice. Only what every phone can play: Ogg would stay silent on an iPhone.
  r.post('/api/at/sound', gm, upload.single('file'), (req, res) => {
    const f = keepFile(req, 'd-', { mp3: '.mp3', mp4: '.m4a', aac: '.aac', wav: '.wav' }, C.SOUND_MAX, 'not_a_sound', 'sound_too_large');
    if (f.error) return res.status(400).json({ error: f.error });
    res.json({ success: true, path: f.path });
  });
  const keepPicture = (req, mark = '') => keepFile(req, mark, { png: '.png', jpeg: '.jpg', webp: '.webp' }, C.PICTURE_MAX, 'not_a_picture', 'picture_too_large');
  // The uploaded file gets a name of its own, or nothing of it stays.
  function keepFile(req, mark, kinds, max, wrong, big) {
    if (!req.file) return { error: 'no_file' };
    const ext = kinds[sniff(req.file.path)];
    const error = !ext ? wrong : req.file.size > max ? big : '';
    if (error) { dropUploads(req); return { error }; }
    if (!fs.existsSync(AT_UPLOAD_DIR)) fs.mkdirSync(AT_UPLOAD_DIR, { recursive: true });
    const rel = 'at/' + mark + crypto.randomUUID() + ext, dest = path.join(UPLOAD_DIR, rel);
    try { fs.renameSync(req.file.path, dest); }
    catch (e) { fs.copyFileSync(req.file.path, dest); fs.unlinkSync(req.file.path); }
    return { path: rel };
  }

  r.post('/api/at/trails/:id/edges', gm, (req, res) => {
    const b = req.body || {};
    // A way that is there already keeps its place and takes the new name and
    // branch. Drawing it once more, without either, changes nothing.
    const id = at.addEdge(req.params.id, b.from, b.to, b.label || {}, b.branch_key || null) || at.updateEdge(req.params.id, b.from, b.to, b);
    res.json({ id, success: id !== null });
  });

  r.delete('/api/at/trails/:id/edges', gm, (req, res) => {
    at.removeEdge(req.body.from, req.body.to); res.json({ success: true });
  });

  // Images, audio, documents for the ARG layer. SVG is refused for the same
  // reason as the mode tiles: it runs script when opened from our own origin.
  const ASSET_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif',
    'audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/wav',
    'video/mp4', 'video/webm', 'application/pdf']);
  r.post('/api/at/nodes/:id/assets', upload.single('file'), (req, res) => {
    if (!isGmAuthed(req)) {
      if (req.file) { try { fs.unlinkSync(req.file.path); } catch (e) {} }
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!req.file) return res.status(400).json({ error: 'no_file' });
    // A website is one self-contained HTML file; a download is any document,
    // archive or card a phone can open. Everything else must be real media.
    const want = String(req.body.kind || '');
    const name = String(req.file.originalname || '');
    // The browser's claimed type alone is not enough: the name has to agree,
    // or a page named .html could ride in as an "image".
    const media = ASSET_TYPES.has(String(req.file.mimetype || '').toLowerCase()) && MEDIA_EXT.test(name);
    const ok = want === 'page' ? PAGE_EXT.test(name) && req.file.size <= PAGE_MAX
      : want === 'model' ? MODEL_EXT.test(name) && req.file.size <= MODEL_MAX && magic(req.file.path, 'glTF')
      : want === 'file' ? FILE_EXT.test(name) || media
      : media;
    if (!ok) {
      try { fs.unlinkSync(req.file.path); } catch (e) {}
      const tooBig = (want === 'page' && PAGE_EXT.test(name) && req.file.size > PAGE_MAX)
                  || (want === 'model' && MODEL_EXT.test(name) && req.file.size > MODEL_MAX);
      return res.status(400).json({ error: tooBig ? 'too_large' : want === 'model' && MODEL_EXT.test(name) ? 'not_glb' : 'unsupported_type' });
    }
    const node = at.getNode(req.params.id);
    if (!node) { try { fs.unlinkSync(req.file.path); } catch (e) {} return res.status(404).json({ error: 'unknown_node' }); }
    if (!fs.existsSync(AT_UPLOAD_DIR)) fs.mkdirSync(AT_UPLOAD_DIR, { recursive: true });
    const dest = path.join(AT_UPLOAD_DIR, req.file.filename);
    try { fs.renameSync(req.file.path, dest); }
    catch (e) { fs.copyFileSync(req.file.path, dest); fs.unlinkSync(req.file.path); }
    const rel = `at/${req.file.filename}`;
    const kind = ['page', 'file', 'model'].includes(want) ? want : guessKind(req.file.mimetype);
    const meta = { name: cleanName(name), size: req.file.size };
    if (kind === 'page') meta.display_url = cleanShown(req.body.display_url);
    let appear = {};
    try { appear = C.cleanAppear(req.body.appear_when ? JSON.parse(req.body.appear_when) : {}); } catch (e) {}
    const id = at.addAsset(node.id, {
      kind, path: rel, title: String(req.body.title || name).slice(0, 120), appear_when: appear, meta,
      // A download can be big and is opened on purpose, so it is not fetched ahead.
      preload: kind === 'file' ? 0 : 1,
    });
    res.json({ id, path: rel, success: true });
  });
  // 3D: one self-contained .glb (the format Android and the viewer read), and
  // optionally a .usdz beside it, which iPhones place in the room most faithfully.
  // Without one, the viewer builds it on the phone.
  const MODEL_EXT = /\.glb$/i;
  const USDZ_EXT = /\.usdz$/i;
  // A file is what its first bytes say, not what its name claims.
  const magic = (file, sig) => {
    try {
      const fd = fs.openSync(file, 'r'); const b = Buffer.alloc(sig.length);
      fs.readSync(fd, b, 0, sig.length, 0); fs.closeSync(fd);
      return b.toString('latin1') === sig;
    } catch (e) { return false; }
  };
  r.post('/api/at/nodes/:id/assets/entry', gm, (req, res) => {
    const node = at.getNode(req.params.id);
    if (!node) return res.status(404).json({ error: 'unknown_node' });
    const kind = String((req.body || {}).kind || '');
    const f = entryFields(kind, req.body || {});
    if (f.error) return res.status(400).json({ error: f.error });
    const id = at.addAsset(node.id, { kind, path: '', preload: 0, ...f, appear_when: C.cleanAppear((req.body || {}).appear_when) });
    res.json({ success: true, id });
  });
  r.put('/api/at/assets/:id', gm, (req, res) => {
    const a = at.getAsset(req.params.id);
    if (!a) return res.status(404).json({ error: 'unknown_asset' });
    const b = req.body || {};
    let patch;
    if (['link', 'phone', 'email', 'note'].includes(a.kind)) {
      patch = entryFields(a.kind, { ...a, ...b, meta: { ...a.meta, ...(b.meta || {}) } });
      if (patch.error) return res.status(400).json({ error: patch.error });
    } else {
      patch = { title: String(b.title == null ? a.title : b.title).slice(0, 120) };
      if (a.kind === 'page' && b.meta && b.meta.display_url !== undefined) {
        patch.meta = { ...a.meta, display_url: cleanShown(b.meta.display_url) };
      }
      if (a.kind === 'ar' && b.meta && typeof b.meta === 'object') patch.meta = arPlacement(a.meta || {}, b.meta);
      // Its pictures come and go by their own routes, never by a name sent here.
      if (C.TOOL_META[a.kind] && b.meta && typeof b.meta === 'object') patch.meta = toolMeta(a.kind, a.meta || {}, b.meta);
    }
    // Where a find has its title in several languages, the team reads those:
    // the one that was changed here changes there too.
    const words = (a.meta || {}).title;
    if (words) {
      const lang = at.getTrail(at.getNode(a.node_id).trail_id).langs[0];
      patch.meta = { ...a.meta, ...patch.meta, title: b.title === undefined || patch.title === a.title ? words : { ...words, [lang]: patch.title } };
    }
    // Who sees it, and when. What is not named stays as it is.
    if (b.appear_when && typeof b.appear_when === 'object') patch.appear_when = C.cleanAppear({ ...a.appear_when, ...b.appear_when });
    at.updateAsset(a.id, patch);
    const said = voiceFiles((a.meta || {}).voice);
    if (said.length) dropUnused(said);
    res.json({ success: true });
  });

  // An uploaded website, served so it cannot reach the game: the sandbox gives
  // it an origin of its own, so it sees none of our storage and cannot act as
  // us, even when opened in a tab of its own. A team only gets it once the part
  // holding it is in play; the studio previews it with the GM login.
  function canSeeAsset(req, a) {
    if (isGmAuthed(req)) return true;
    if (!req.query.run) return false;
    const run = at.getRun(String(req.query.run));
    if (!run) return false;
    const node = at.getNode(a.node_id);
    if (!node || node.trail_id !== run.trail_id) return false;
    const { open, done } = computeOpen(at.listNodes(run.trail_id), at.listEdges(run.trail_id),
      at.listProgress(run.id), run.branch_key);
    return open.has(node.id) || done.has(node.id);
  }
  // The fonts a trail can bring with it (at/fonts). They come from here and not
  // from anybody else's server, and a file never changes under the same name.
  const FONT_DIR = path.join(__dirname, 'fonts');
  r.get('/api/at/font/:file', (req, res) => {
    if (!/^[a-z0-9-]+\.woff2$/.test(req.params.file)) return res.status(404).end();
    res.sendFile(req.params.file, { root: FONT_DIR, maxAge: '365d', immutable: true }, e => { if (e && !res.headersSent) res.status(404).end(); });
  });

  r.get('/api/at/page/:id', (req, res) => {
    const a = at.getAsset(req.params.id);
    if (!a || a.kind !== 'page' || !a.path || String(a.path).includes('..')) return res.status(404).end();
    if (!canSeeAsset(req, a)) return res.status(404).end();
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Security-Policy', 'sandbox allow-scripts allow-forms allow-popups allow-modals');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.sendFile(path.join(UPLOAD_DIR, a.path), err => { if (err && !res.headersSent) res.status(404).end(); });
  });

  // A 3D object, under the content type each AR viewer insists on. The address
  // is handed to the phone's own AR app as well, so it carries the run.
  r.get('/api/at/model/:id/:file', (req, res) => {
    const a = at.getAsset(req.params.id);
    if (!a || a.kind !== 'model' || !canSeeAsset(req, a)) return res.status(404).end();
    const usdz = req.params.file === 'model.usdz';
    if (!usdz && req.params.file !== 'model.glb') return res.status(404).end();
    const rel = usdz ? a.meta && a.meta.usdz : a.path;
    if (!rel || String(rel).includes('..')) return res.status(404).end();
    res.setHeader('Content-Type', usdz ? 'model/vnd.usdz+zip' : 'model/gltf-binary');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(path.join(UPLOAD_DIR, rel), err => { if (err && !res.headersSent) res.status(404).end(); });
  });
  // Built-in 3D objects, so a manager can try AR before having a model of their
  // own. Each pick is a copy, so it is deleted like any upload and never
  // touches the sample itself. Made by at/samples/build-samples.js.
  const SAMPLES = { chest: 'Schatztruhe (Beispiel)', key: 'Alter Schlüssel (Beispiel)' };
  r.post('/api/at/nodes/:id/assets/sample', gm, (req, res) => {
    const node = at.getNode(req.params.id);
    if (!node) return res.status(404).json({ error: 'unknown_node' });
    const which = String((req.body || {}).sample || '');
    if (!Object.prototype.hasOwnProperty.call(SAMPLES, which)) return res.status(400).json({ error: 'unknown_sample' });
    const src = path.join(__dirname, 'samples', which + '.glb');
    if (!fs.existsSync(src)) return res.status(404).json({ error: 'unknown_sample' });
    if (!fs.existsSync(AT_UPLOAD_DIR)) fs.mkdirSync(AT_UPLOAD_DIR, { recursive: true });
    const name = crypto.randomUUID() + '.glb';
    fs.copyFileSync(src, path.join(AT_UPLOAD_DIR, name));
    const id = at.addAsset(node.id, { kind: 'model', path: `at/${name}`, title: SAMPLES[which],
      meta: { name: which + '.glb', size: fs.statSync(src).size, sample: which } });
    res.json({ success: true, id });
  });

  // The iPhone companion of a 3D object. Replacing it drops the old file.
  r.post('/api/at/assets/:id/usdz', upload.single('file'), (req, res) => {
    const drop = () => { if (req.file) { try { fs.unlinkSync(req.file.path); } catch (e) {} } };
    if (!isGmAuthed(req)) { drop(); return res.status(401).json({ error: 'Unauthorized' }); }
    if (!req.file) return res.status(400).json({ error: 'no_file' });
    const a = at.getAsset(req.params.id);
    if (!a || a.kind !== 'model') { drop(); return res.status(404).json({ error: 'unknown_asset' }); }
    if (!USDZ_EXT.test(String(req.file.originalname || '')) || !magic(req.file.path, 'PK')) { drop(); return res.status(400).json({ error: 'not_usdz' }); }
    if (req.file.size > MODEL_MAX) { drop(); return res.status(400).json({ error: 'too_large' }); }
    if (!fs.existsSync(AT_UPLOAD_DIR)) fs.mkdirSync(AT_UPLOAD_DIR, { recursive: true });
    const dest = path.join(AT_UPLOAD_DIR, req.file.filename);
    try { fs.renameSync(req.file.path, dest); }
    catch (e) { fs.copyFileSync(req.file.path, dest); fs.unlinkSync(req.file.path); }
    if (a.meta && a.meta.usdz && !String(a.meta.usdz).includes('..')) {
      try { fs.unlinkSync(path.join(UPLOAD_DIR, a.meta.usdz)); } catch (e) {}
    }
    const rel = `at/${req.file.filename}`;
    at.updateAsset(a.id, { meta: { ...a.meta, usdz: rel, usdz_size: req.file.size } });
    res.json({ success: true });
  });

  // ── Pattern AR ─────────────────────────────────────────────────────────────
  // A pattern is a picture the camera looks for, stored with the target the
  // studio compiled from it (MindAR's .mind), and optionally something to show
  // on it: a 3D object, a picture or a video. Every file has to be what its
  // first bytes say, since all of them are served from our own origin.
  const AR_IMAGE_MAX = C.PICTURE_MAX, AR_MIND_MAX = C.MIND_MAX, AR_VIDEO_MAX = C.AR_VIDEO_MAX;
  const AR_TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
    '.mind': 'application/octet-stream', '.glb': 'model/gltf-binary', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm' };
  const AR_EXT = { png: /\.png$/i, jpeg: /\.jpe?g$/i, webp: /\.webp$/i, glb: /\.glb$/i,
    mp4: /\.(mp4|m4v)$/i, webm: /\.webm$/i, mind: /\.mind$/i };
  // An MP3 can begin with some padding, so more than the very first are read.
  function sniff(file) {
    const b = Buffer.alloc(65600); let n = 0;
    try { const fd = fs.openSync(file, 'r'); n = fs.readSync(fd, b, 0, b.length, 0); fs.closeSync(fd); } catch (e) { return null; }
    return C.sniffMore(b.subarray(0, n));
  }
  // One of the wanted kinds, when the bytes and the name agree.
  const arKind = (f, kinds) => {
    const k = sniff(f.path);
    return k && kinds.includes(k) && AR_EXT[k].test(String(f.originalname || '')) ? k : null;
  };
  const keepUpload = f => {
    if (!fs.existsSync(AT_UPLOAD_DIR)) fs.mkdirSync(AT_UPLOAD_DIR, { recursive: true });
    const dest = path.join(AT_UPLOAD_DIR, f.filename);
    try { fs.renameSync(f.path, dest); }
    catch (e) { fs.copyFileSync(f.path, dest); fs.unlinkSync(f.path); }
    return `at/${f.filename}`;
  };
  const dropUploads = req => {
    const all = [].concat(req.file || [], ...Object.values(req.files || {}));
    for (const f of all) { try { fs.unlinkSync(f.path); } catch (e) {} }
  };
  // What a phone needs to find the pattern and show what sits on it. Files go
  // by their stored names, so a replaced file is a new address and no phone
  // keeps looking for yesterday's pattern out of its cache.
  function arView(a) {
    const m = a.meta || {};
    const base = f => f ? path.basename(String(f)) : '';
    return {
      pattern: base(a.path), mind: base(m.mind), src: m.src ? base(m.src) : '',
      show: m.src && AR_SHOW.includes(m.show) ? m.show : 'none',
      place: AR_PLACE.includes(m.place) ? m.place : '',
      scale: dNum(m.scale, 0.1, 10, 1), rot: dNum(m.rot, -180, 180, 0),
      aspect: m.pw > 0 && m.ph > 0 ? m.ph / m.pw : 1,
      hint: m.hint !== false,
    };
  }
  // The picture and its compiled target arrive together, so they always match.
  const arFields = upload.fields([{ name: 'image', maxCount: 1 }, { name: 'mind', maxCount: 1 }]);
  function patternUpload(req) {
    const img = req.files && req.files.image && req.files.image[0];
    const mind = req.files && req.files.mind && req.files.mind[0];
    if (!img || !mind) return { error: 'no_file' };
    if (!arKind(img, ['png', 'jpeg', 'webp']) || img.size > AR_IMAGE_MAX) return { error: 'bad_pattern' };
    if (!arKind(mind, ['mind']) || mind.size > AR_MIND_MAX) return { error: 'bad_target' };
    const b = req.body || {};
    return { img, mind, meta: {
      pw: dNum(b.pw, 1, 20000, 1) | 0, ph: dNum(b.ph, 1, 20000, 1) | 0,
      points: dNum(b.points, 0, 100000, 0) | 0, quality: dPick(b.quality, ['good', 'ok', 'poor'], 'ok'),
      name: cleanName(img.originalname),
    } };
  }
  r.post('/api/at/nodes/:id/assets/ar', arFields, (req, res) => {
    if (!isGmAuthed(req)) { dropUploads(req); return res.status(401).json({ error: 'Unauthorized' }); }
    const node = at.getNode(req.params.id);
    if (!node) { dropUploads(req); return res.status(404).json({ error: 'unknown_node' }); }
    const f = patternUpload(req);
    if (f.error) { dropUploads(req); return res.status(400).json({ error: f.error }); }
    const id = at.addAsset(node.id, { kind: 'ar', path: keepUpload(f.img),
      title: String((req.body && req.body.title) || 'AR-Muster').slice(0, 120),
      meta: { ...f.meta, mind: keepUpload(f.mind), hint: true } });
    res.json({ success: true, id });
  });
  r.post('/api/at/assets/:id/ar-pattern', arFields, (req, res) => {
    if (!isGmAuthed(req)) { dropUploads(req); return res.status(401).json({ error: 'Unauthorized' }); }
    const a = at.getAsset(req.params.id);
    if (!a || a.kind !== 'ar') { dropUploads(req); return res.status(404).json({ error: 'unknown_asset' }); }
    const f = patternUpload(req);
    if (f.error) { dropUploads(req); return res.status(400).json({ error: f.error }); }
    const old = [a.path, a.meta && a.meta.mind];
    at.updateAsset(a.id, { path: keepUpload(f.img), meta: { ...a.meta, ...f.meta, mind: keepUpload(f.mind) } });
    old.forEach(unlinkRel);
    res.json({ success: true });
  });
  // The built-in test pattern, an old town map, made by at/samples/build-marker.cjs
  // and compiled the way the studio compiles an upload. Each pick is a copy.
  r.post('/api/at/nodes/:id/assets/ar-sample', gm, (req, res) => {
    const node = at.getNode(req.params.id);
    if (!node) return res.status(404).json({ error: 'unknown_node' });
    const dir = path.join(__dirname, 'samples');
    let meta;
    try { meta = JSON.parse(fs.readFileSync(path.join(dir, 'marker.json'), 'utf8')); }
    catch (e) { return res.status(404).json({ error: 'unknown_sample' }); }
    if (!fs.existsSync(AT_UPLOAD_DIR)) fs.mkdirSync(AT_UPLOAD_DIR, { recursive: true });
    const copy = ext => {
      const name = crypto.randomUUID() + ext;
      fs.copyFileSync(path.join(dir, 'marker' + ext), path.join(AT_UPLOAD_DIR, name));
      return `at/${name}`;
    };
    const id = at.addAsset(node.id, { kind: 'ar', path: copy('.jpg'), title: 'Testmuster (Beispiel)',
      meta: { pw: meta.pw | 0, ph: meta.ph | 0, points: meta.points | 0, quality: dPick(meta.quality, ['good', 'ok', 'poor'], 'ok'),
              name: 'testmuster.jpg', mind: copy('.mind'), hint: true, sample_pattern: true } });
    res.json({ success: true, id });
  });
  // What appears on the pattern: a 3D object, a picture or a video, or one of
  // the built-in 3D samples. Replacing it drops the old file.
  r.post('/api/at/assets/:id/ar-content', upload.single('file'), (req, res) => {
    if (!isGmAuthed(req)) { dropUploads(req); return res.status(401).json({ error: 'Unauthorized' }); }
    const a = at.getAsset(req.params.id);
    if (!a || a.kind !== 'ar') { dropUploads(req); return res.status(404).json({ error: 'unknown_asset' }); }
    let next;
    if (req.file) {
      const k = arKind(req.file, ['glb', 'png', 'jpeg', 'webp', 'mp4', 'webm']);
      if (!k) {
        dropUploads(req);
        return res.status(400).json({ error: /\.glb$/i.test(String(req.file.originalname || '')) ? 'not_glb' : 'unsupported_type' });
      }
      const show = k === 'glb' ? 'model' : k === 'mp4' || k === 'webm' ? 'video' : 'image';
      if (req.file.size > (show === 'model' ? MODEL_MAX : show === 'video' ? AR_VIDEO_MAX : AR_IMAGE_MAX)) {
        dropUploads(req); return res.status(400).json({ error: 'too_large' });
      }
      next = { show, src_name: cleanName(req.file.originalname), src_size: req.file.size, sample: null, src: keepUpload(req.file) };
    } else {
      const which = String((req.body || {}).sample || '');
      if (!Object.prototype.hasOwnProperty.call(SAMPLES, which)) return res.status(400).json({ error: 'unknown_sample' });
      const from = path.join(__dirname, 'samples', which + '.glb');
      if (!fs.existsSync(from)) return res.status(404).json({ error: 'unknown_sample' });
      if (!fs.existsSync(AT_UPLOAD_DIR)) fs.mkdirSync(AT_UPLOAD_DIR, { recursive: true });
      const name = crypto.randomUUID() + '.glb';
      fs.copyFileSync(from, path.join(AT_UPLOAD_DIR, name));
      next = { show: 'model', src_name: which + '.glb', src_size: fs.statSync(from).size, sample: which, src: `at/${name}` };
    }
    unlinkRel(a.meta && a.meta.src);
    at.updateAsset(a.id, { meta: { ...a.meta, ...next } });
    res.json({ success: true, show: next.show });
  });
  r.delete('/api/at/assets/:id/ar-content', gm, (req, res) => {
    const a = at.getAsset(req.params.id);
    if (!a || a.kind !== 'ar') return res.status(404).json({ error: 'unknown_asset' });
    unlinkRel(a.meta && a.meta.src);
    const meta = { ...a.meta };
    for (const k of ['src', 'show', 'src_name', 'src_size', 'sample']) delete meta[k];
    at.updateAsset(a.id, { meta });
    res.json({ success: true });
  });
  // A team gets a pattern's files once the part holding it is in play, the
  // studio with the GM login.
  r.get('/api/at/ar/:id/:file', (req, res) => {
    const a = at.getAsset(req.params.id);
    if (!a || a.kind !== 'ar' || !canSeeAsset(req, a)) return res.status(404).end();
    const m = a.meta || {};
    const rel = [a.path, m.mind, m.src].find(f => f && path.basename(String(f)) === req.params.file);
    if (!rel || String(rel).includes('..')) return res.status(404).end();
    res.setHeader('Content-Type', AR_TYPES[path.extname(String(rel)).toLowerCase()] || 'application/octet-stream');
    // A replaced file has a new name, so a copy here never goes stale.
    res.setHeader('Cache-Control', 'private, max-age=604800, immutable');
    res.sendFile(path.join(UPLOAD_DIR, rel), err => { if (err && !res.headersSent) res.status(404).end(); });
  });

  // How the teams have voted so far, and starting the count again.
  r.get('/api/at/nodes/:id/votes', gm, (req, res) => {
    const n = at.getNode(req.params.id);
    if (!n) return res.status(404).json({ error: 'unknown_node' });
    res.json({ votes: at.countVotes(n.id) });
  });
  r.delete('/api/at/nodes/:id/votes', gm, (req, res) => {
    const n = at.getNode(req.params.id);
    if (!n) return res.status(404).json({ error: 'unknown_node' });
    at.clearVotes(n.id); res.json({ success: true });
  });

  // ── Time window, then and now, cipher disk ─────────────────────────────────
  // Finds that are a small tool: one picture, a second one beside it, and
  // settings that clean.js knows. Both pictures belong to the find alone.
  const SECOND = { window: 'now', overlay: 'now', dial: 'inner' };
  const toolMeta = (kind, had, m) => ({ ...had, ...C.TOOL_META[kind]({ ...had, ...m, [SECOND[kind]]: had[SECOND[kind]] }) });
  const toolView = (a, say) => {
    const m = C.TOOL_META[a.kind](a.meta || {});
    for (const k of ['stand', 'message']) if (m[k]) m[k] = say(m[k]);
    return m;
  };
  const jsonOf = v => { if (v && typeof v === 'object') return v; try { const o = JSON.parse(v); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
  r.post('/api/at/nodes/:id/assets/tool', gm, upload.single('file'), (req, res) => {
    const node = at.getNode(req.params.id), b = req.body || {}, kind = String(b.kind || '');
    const no = (status, error) => { dropUploads(req); return res.status(status).json({ error }); };
    if (!node) return no(404, 'unknown_node');
    if (!Object.prototype.hasOwnProperty.call(SECOND, kind)) return no(400, 'bad_kind');
    // Only the disk can do without a picture: then the app draws it.
    const f = kind === 'dial' && !req.file ? { path: '' } : keepPicture(req);
    if (f.error) return res.status(400).json({ error: f.error });
    const id = at.addAsset(node.id, { kind, path: f.path, title: String(b.title || '').trim().slice(0, 120) || TOOL_NAME[kind],
      appear_when: C.cleanAppear(jsonOf(b.appear_when)), meta: toolMeta(kind, {}, jsonOf(b.meta)) });
    res.json({ success: true, id });
  });
  const TOOL_NAME = { window: 'Zeitfenster', overlay: 'Damals und heute', dial: 'Geheimscheibe' };
  // One of its two pictures: a new one takes the old one's place.
  const toolSlot = req => {
    const a = at.getAsset(req.params.id), which = req.params.which;
    return a && Object.prototype.hasOwnProperty.call(SECOND, a.kind) && ['path', SECOND[a.kind]].includes(which) ? { a, which } : null;
  };
  const toolPicture = ({ a, which }, rel) => {
    const old = which === 'path' ? a.path : (a.meta || {})[which];
    at.updateAsset(a.id, which === 'path' ? { path: rel } : { meta: { ...a.meta, [which]: rel } });
    unlinkRel(old);
  };
  r.post('/api/at/assets/:id/picture/:which', gm, upload.single('file'), (req, res) => {
    const slot = toolSlot(req);
    if (!slot) { dropUploads(req); return res.status(404).json({ error: 'unknown_asset' }); }
    const f = keepPicture(req);
    if (f.error) return res.status(400).json({ error: f.error });
    toolPicture(slot, f.path);
    res.json({ success: true, path: f.path });
  });
  r.delete('/api/at/assets/:id/picture/:which', gm, (req, res) => {
    const slot = toolSlot(req);
    if (!slot) return res.status(404).json({ error: 'unknown_asset' });
    if (slot.which === 'path' && slot.a.kind !== 'dial') return res.status(400).json({ error: 'needs_picture' });
    toolPicture(slot, '');
    res.json({ success: true });
  });

  function guessKind(mime) {
    if (/^audio\//.test(mime)) return 'audio';
    if (/^video\//.test(mime)) return 'video';
    if (/pdf$/.test(mime)) return 'doc';
    return 'image';
  }

  // The story's own recording, stored on the node rather than in its find list:
  // it is how this beat is told, not something the team discovers.
  r.post('/api/at/nodes/:id/story-media', upload.single('file'), (req, res) => {
    if (!isGmAuthed(req)) {
      if (req.file) { try { fs.unlinkSync(req.file.path); } catch (e) {} }
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!req.file) return res.status(400).json({ error: 'no_file' });
    const mime = String(req.file.mimetype || '').toLowerCase();
    if (!/^audio\/|^video\//.test(mime)) {
      try { fs.unlinkSync(req.file.path); } catch (e) {}
      return res.status(400).json({ error: 'unsupported_type' });
    }
    const node = at.getNode(req.params.id);
    if (!node) { try { fs.unlinkSync(req.file.path); } catch (e) {} return res.status(404).json({ error: 'unknown_node' }); }
    if (!fs.existsSync(AT_UPLOAD_DIR)) fs.mkdirSync(AT_UPLOAD_DIR, { recursive: true });
    const dest = path.join(AT_UPLOAD_DIR, req.file.filename);
    try { fs.renameSync(req.file.path, dest); }
    catch (e) { fs.copyFileSync(req.file.path, dest); fs.unlinkSync(req.file.path); }
    // Replacing one drops the old file rather than leaving it behind.
    if (node.story_media_path && !String(node.story_media_path).includes('..')) {
      try { fs.unlinkSync(path.join(UPLOAD_DIR, node.story_media_path)); } catch (e) {}
    }
    const rel = `at/${req.file.filename}`;
    at.updateNode(node.id, { story_media_path: rel, story_media: /^video\//.test(mime) ? 'video' : 'voice' });
    res.json({ success: true, path: rel, kind: /^video\//.test(mime) ? 'video' : 'voice' });
  });

  r.delete('/api/at/assets/:id', gm, (req, res) => {
    const a = at.getAsset(req.params.id);
    at.deleteAsset(req.params.id);
    assetFiles(a).forEach(unlinkRel);
    const said = voiceFiles(((a || {}).meta || {}).voice);
    if (said.length) dropUnused(said);
    res.json({ success: true });
  });

  r.get('/api/at/trails/:id/keys', gm, (req, res) => res.json(at.listKeys(req.params.id)));
  r.post('/api/at/trails/:id/keys', gm, (req, res) => {
    res.json({ codes: at.mintKeys(req.params.id, Number(req.body.count) || 1, req.body.note || '') });
  });

  // Everything that would strand or confuse a paying team, found before publish
  // rather than by a customer standing in the rain.
  function checkOf(trail) {
    const nodes = at.listNodes(trail.id), edges = at.listEdges(trail.id);
    const out = [];
    const reachable = new Set();
    const roots = nodes.filter(n => !edges.some(e => e.to_node === n.id));
    const walk = id => {
      if (reachable.has(id)) return;
      reachable.add(id);
      edges.filter(e => e.from_node === id).forEach(e => walk(e.to_node));
    };
    roots.forEach(n => walk(n.id));

    // Every part a team can have passed before it reaches this one.
    const before = id => {
      const seen = new Set(), todo = [id];
      while (todo.length) { const t = todo.pop(); for (const e of edges) if (e.to_node === t && !seen.has(e.from_node)) { seen.add(e.from_node); todo.push(e.from_node); } }
      seen.delete(id);
      return seen;
    };
    const L0 = trail.langs[0] || 'de';
    const thing = g => at.pick(g.name, L0) || g.id;

    if (!nodes.length) out.push({ level: 'error', msg: 'Der Trail hat keine Bausteine.' });
    if (roots.length > 1) out.push({ level: 'warn', msg: `${roots.length} Startpunkte. Normal ist einer.` });

    for (const n of nodes) {
      const name = at.pick(n.title, trail.langs[0] || 'de') || `#${n.id}`;
      if (!reachable.has(n.id)) out.push({ level: 'error', node: n.id, msg: `„${name}“ ist von keinem Weg aus erreichbar.` });
      if (n.kind !== 'end' && !edges.some(e => e.from_node === n.id)) {
        out.push({ level: 'error', node: n.id, msg: `„${name}“ führt nirgendwohin.` });
      }
      if (n.kind === 'nav') {
        // One that shows no distance is only a text on the way.
        if (n.nav_mode !== 'none' && !navTarget(n, nodes, edges, null)) out.push({ level: 'error', node: n.id, msg: `Die Peilung „${name}“ zeigt auf nichts: kein verbundener Baustein dahinter hat einen Ort.` });
        continue;
      }
      if (n.trigger_kind === 'gps' && (n.lat == null || n.lng == null)) {
        out.push({ level: 'error', node: n.id, msg: `„${name}“ wird per GPS geöffnet, hat aber keinen Ort.` });
      }
      const patterns = at.listAssets(n.id).filter(a => a.kind === 'ar');
      if (n.trigger_kind === 'ar' && !patterns.some(a => (a.appear_when || {}).on !== 'solve')) {
        out.push({ level: 'error', node: n.id, msg: `„${name}“ wird mit einem AR-Muster geöffnet, hat aber keins. Unter Fundstücke ein AR-Muster anlegen.` });
      }
      for (const a of patterns) {
        if ((a.meta || {}).quality === 'poor') {
          out.push({ level: 'warn', node: n.id, msg: `Das AR-Muster „${a.title}“ bei „${name}“ hat wenig Details. Die Kamera verliert es leicht.` });
        }
        if (n.trigger_kind !== 'ar' && !(a.meta || {}).src) {
          out.push({ level: 'warn', node: n.id, msg: `Das AR-Muster „${a.title}“ bei „${name}“ zeigt nichts und öffnet nichts.` });
        }
      }
      for (const a of at.listAssets(n.id)) if (a.kind === 'overlay' && !(a.meta || {}).now) {
        out.push({ level: 'warn', node: n.id, msg: `„${a.title}“ bei „${name}“ hat kein Bild von heute. Auf einem Handy ohne Kamera sieht das Team nur das alte.` });
      }
      for (const a of at.listAssets(n.id)) if (a.kind === 'dial' && !a.path !== !(a.meta || {}).inner) {
        out.push({ level: 'warn', node: n.id, msg: `„${a.title}“ bei „${name}“ hat nur für den ${a.path ? 'äusseren' : 'inneren'} Ring ein Bild. Den anderen zeichnet die App, und das passt selten zusammen.` });
      }
      const halves = new Set(at.listAssets(n.id).map(phoneOf).filter(Boolean));
      if (halves.size === 1) {
        const [has, lacks] = halves.has(1) ? ['erste', 'zweite'] : ['zweite', 'erste'];
        out.push({ level: 'warn', node: n.id, msg: `„${name}“: nur das ${has} Handy hat hier ein eigenes Fundstück, das ${lacks} nicht.` });
      }
      if (n.trigger_kind === 'answer' && n.riddle && n.riddle.form === 'vote') {
        const { question, options } = n.riddle, say = (level, msg) => out.push({ level, node: n.id, msg: `„${name}“${msg}` });
        if (options.length < 2) say('error', ` hat ${options.length ? 'nur eine Antwort' : 'keine Antworten'} zum Abstimmen. Es braucht mindestens zwei.`);
        options.forEach((o, i) => { if (!at.pick(o.label, L0)) say('error', `: Antwort ${i + 1} hat keinen Titel.`); });
        if (!at.pick(question, L0) && !at.pick(n.task, L0)) say('warn', ' hat weder eine Frage noch einen Text. Das Team weiss nicht, worüber es abstimmt.');
      }
      if (n.kind === 'gate') {
        const ways = edges.filter(e => e.from_node === n.id);
        if (ways.length > 1 && ways.some(e => !e.branch_key)) out.push({ level: 'warn', node: n.id, msg: `„${name}“: nicht jeder Zweig hat ein Kürzel. Was dahinter liegt, öffnet sich dann, egal welchen Weg das Team wählt.` });
        if (ways.some(e => !at.pick(e.label, L0))) out.push({ level: 'warn', node: n.id, msg: `„${name}“: nicht jeder Zweig hat eine Beschriftung. Auf dem Knopf steht dann nur „Weiter“.` });
      }
      if (n.gives) {
        if (!at.pick(n.gives.name, L0)) out.push({ level: 'error', node: n.id, msg: `Der Gegenstand von „${name}“ hat keinen Namen.` });
        if (!n.gives.image) out.push({ level: 'warn', node: n.id, msg: `Der Gegenstand „${thing(n.gives)}“ bei „${name}“ hat kein Bild. Das Team sieht nur ein Zeichen dafür.` });
        const again = [...before(n.id)].map(id => nodes.find(x => x.id === id)).find(x => x && x.gives && x.gives.id === n.gives.id);
        if (again) out.push({ level: 'warn', node: n.id, msg: `„${name}“ gibt denselben Gegenstand wie „${at.pick(again.title, L0)}“ davor. Das Team bekommt ihn nur einmal.` });
      }
      if (n.riddle && n.trigger_kind !== 'answer') {
        out.push({ level: 'error', node: n.id, msg: `„${name}“ hat ein eigenes Rätsel, wird aber nicht mit einer Antwort geöffnet. So erscheint das Rätsel nie. Unter Auslöser „Antwort“ wählen.` });
      }
      if (n.riddle && n.riddle.form === 'questions') {
        const { items, choices, portrait } = n.riddle, say = (level, msg) => out.push({ level, node: n.id, msg: `„${name}“${msg}` });
        if (!items.length && !choices.length) say('error', ' hat weder Fragen noch eine Auswahl.');
        else if (!choices.length) say('warn', ' hat Fragen, aber keine Entscheidung. Das Team kann jederzeit einfach weitergehen.');
        else if (!choices.some(c => c.right)) say('error', ': keine Auswahl ist als richtig markiert.');
        else if (choices.length === 1) say('warn', ' hat nur eine Auswahl. Zu entscheiden gibt es da nichts.');
        else if (choices.every(c => c.right)) say('warn', ': jede Auswahl ist richtig.');
        items.forEach((q, i) => {
          const no = at.pick(q.q, L0) ? `„${at.pick(q.q, L0)}“` : `Frage ${i + 1}`;
          if (!at.pick(q.q, L0)) say('error', `: Frage ${i + 1} ist leer.`);
          if (!at.pick(q.a, L0)) say('error', `: auf ${no} gibt es keine Antwort.`);
        });
        choices.forEach((c, i) => {
          if (!at.pick(c.label, L0) && !c.image) say('error', `: Auswahl ${i + 1} ist leer.`);
          else if (!at.pick(c.label, L0)) say('warn', `: Auswahl ${i + 1} ist nur ein Bild. Wer es nicht sieht, weiss nicht, was er wählt. Eine Beschriftung hilft.`);
          if (!c.right && !at.pick(c.reply, L0) && items.length) say('warn', `: auf „${at.pick(c.label, L0) || `Auswahl ${i + 1}`}“ kommt keine Reaktion. Das Team liest nur, dass es falsch ist.`);
        });
        if (portrait && !at.pick(n.riddle.who, L0)) say('warn', ': die Figur hat ein Bild, aber keinen Namen.');
      }
      if (n.riddle && n.riddle.form === 'match') {
        const slots = n.riddle.slots, earlier = before(n.id), said = new Set();
        if (slots.length < 2) out.push({ level: 'error', node: n.id, msg: `„${name}“ hat ${slots.length ? 'nur einen Platz' : 'keine Plätze'} für Gegenstände. Es braucht mindestens zwei.` });
        slots.forEach((s, i) => {
          const slot = at.pick(s.label, L0) || `Platz ${i + 1}`;
          if (!s.item) return out.push({ level: 'error', node: n.id, msg: `„${name}“: bei „${slot}“ ist kein Gegenstand gewählt.` });
          const from = nodes.filter(x => x.gives && x.gives.id === s.item), what = from.length ? thing(from[0].gives) : s.item;
          if (!from.some(x => earlier.has(x.id))) out.push({ level: 'error', node: n.id, msg: `„${name}“: für „${slot}“ braucht es „${what}“, aber kein früherer Baustein gibt ihn her.` });
          if (said.has(s.item)) out.push({ level: 'error', node: n.id, msg: `„${name}“: „${what}“ gehört an zwei Plätze zugleich. Das Team hat ihn nur einmal.` });
          said.add(s.item);
          if (s.id === s.item) out.push({ level: 'warn', node: n.id, msg: `„${name}“: der Platz „${slot}“ trägt dieselbe id wie sein Gegenstand. Das verrät die Lösung.` });
          if (!n.riddle.image && !at.pick(s.label, L0)) out.push({ level: 'warn', node: n.id, msg: `„${name}“: Platz ${i + 1} hat keine Beschriftung, und ein Bild gibt es auch nicht.` });
        });
        if (n.riddle.image && slots.some(s => s.x === undefined || s.y === undefined || s.w === undefined)) {
          out.push({ level: 'warn', node: n.id, msg: `„${name}“: nicht jeder Platz ist auf dem Bild gesetzt. Das Team sieht deshalb eine Liste.` });
        }
      }
      if (n.trigger_kind === 'answer' && !n.riddle) {
        const any = Object.values(n.answers || {}).some(v => (Array.isArray(v) ? v.length : String(v || '').trim()));
        if (!any) out.push({ level: 'error', node: n.id, msg: `„${name}“ erwartet eine Antwort, hat aber keine hinterlegt.` });
      }
      // A part that opens by itself has nothing to be stuck on, and neither has a
      // verdict, where every answer goes on.
      const locked = ['station', 'riddle'].includes(n.kind) && n.trigger_kind !== 'none' && !(n.trigger_kind === 'answer' && n.riddle && n.riddle.form === 'vote');
      if (locked && !at.listHints(n.id).length) {
        out.push({ level: 'warn', node: n.id, msg: `„${name}“ hat keine Hinweise. Ohne Spielleiter kann niemand helfen.` });
      }
      if (n.kind === 'story' && n.trigger_kind === 'gps' && !n.post_code && !n.skip_after_min) {
        out.push({ level: 'warn', node: n.id, msg: `Der Story-Beat „${name}“ wartet auf GPS, hat aber weder Posten-Code noch Überspringen. Bei schlechtem Empfang kommt das Team dort nicht weiter.` });
      }
      if (locked && !n.post_code) {
        out.push({ level: 'warn', node: n.id, msg: `„${name}“ hat keinen Posten-Code als Rückfall.` });
      }
      const hints = at.listHints(n.id);
      if (hints.length && !hints.some(h => h.resolves)) {
        out.push({ level: 'warn', node: n.id, msg: `Die Hinweise bei „${name}“ lösen nie auf.` });
      }
    }

    // One digit is found by trying, pause or not.
    const digit = nodes.filter(n => ['answer', 'qr', 'code'].includes(n.trigger_kind) && !n.riddle && [...accepted(n), n.trigger_kind === 'answer' ? '' : n.post_code].some(a => /^\s*\d\s*$/.test(a)));
    if (digit.length) out.push({ level: 'warn', node: digit[0].id, msg: `${[...new Set(digit.map(n => `„${at.pick(n.title, L0) || `#${n.id}`}“`))].join(', ')}: die Antwort ist eine einzelne Ziffer. Die findet ein Team auch durch Probieren. Besser ist ein Wort, ein Name oder eine grössere Zahl.` });

    // ── Languages ──
    // Finds for one language only: whoever reads another one must not miss a
    // clue without the studio knowing.
    const called = n => at.pick(n.title, L0) || `#${n.id}`;
    for (const n of nodes) {
      const own = at.listAssets(n.id).filter(tongueOf);
      for (const a of own) if (!trail.langs.includes(tongueOf(a))) {
        out.push({ level: 'error', node: n.id, msg: `„${a.title}“ bei „${called(n)}“ ist für ${TONGUE[tongueOf(a)]}, aber diese Sprache hat der Trail nicht. Niemand sieht es.` });
      }
      for (const half of [undefined, 1, 2]) {
        const count = l => own.filter(a => phoneOf(a) === half && tongueOf(a) === l).length, best = trail.langs.reduce((b, l) => count(l) > count(b) ? l : b, L0);
        for (const l of trail.langs) if (count(l) < count(best)) {
          out.push({ level: 'warn', node: n.id, msg: `„${called(n)}“${half ? `, ${half}. Handy` : ''}: für ${TONGUE[l]} gibt es hier ` + (count(l) ? `weniger eigene Fundstücke als für ${TONGUE[best]}. Was fehlt, zeigen Handys auf ${TONGUE[l]} nicht.`
            : `kein eigenes Fundstück. Handys auf ${TONGUE[l]} zeigen ${l !== L0 && count(L0) ? `das für ${TONGUE[L0]}` : 'keines'}.`) });
        }
      }
    }
    // The designer used to give a new text a placeholder in every language. Where
    // the first one has been written, the others still say "Heading".
    const STUB = { de: 'Überschrift', en: 'Heading', fr: 'Titre', it: 'Titolo', es: 'Título' };
    const written = o => C.isObj(o) && Object.keys(STUB).some(l => o[l] && o[l] !== STUB[l]) ? Object.fromEntries(Object.entries(o).filter(([l, v]) => v !== STUB[l])) : o;
    // A text that one language lacks is read in the first one there, and a text
    // that the first one lacks in any that has it. The names are the ones on the
    // studio's fields.
    const words = n => {
      const g = n.gives || {}, q = (n.trigger_kind === 'answer' && n.riddle) || {}, list = [['Titel', n.title], ['Aufgabe', n.task], ['Beim Ankommen', n.arrive], ['Beim Weitergehen', n.depart]], each = (l, f) => (l || []).forEach((x, i) => list.push(...f(x, i + 1)));
      each(at.listHints(n.id), (h, i) => [[`Hinweis ${i}`, h.text]]);
      if (n.kind === 'gate') each(edges.filter(e => e.from_node === n.id), (e, i) => [[`Zweig ${i}`, e.label]]);
      list.push(['Gegenstand', g.name], ['Text zum Gegenstand', g.text], ['Name der Figur', q.who], ['Erster Satz', q.opening], ['Frage', q.question]);
      each(q.items, (x, i) => [[`Frage ${i}`, x.q], [`Antwort ${i}`, x.a]]);
      each(q.choices, (x, i) => [[`Auswahl ${i}`, x.label], [`Reaktion ${i}`, x.reply]]);
      each(q.options, (x, i) => [[`Antwort ${i}`, x.label], [`Satz zu Antwort ${i}`, x.text]]);
      each(q.slots, (x, i) => [[`Platz ${i}`, x.label]]);
      each((n.design || {}).layers, l => l.type === 'button' ? [['Knopf auf der Seite', l.label]] : l.type === 'text' ? [['Text auf der Seite', written(l.text)]] : []);
      for (const a of at.listAssets(n.id).filter(x => !tongueOf(x))) {
        const m = a.meta || {}; if (a.title) list.push([`Titel von „${a.title}“`, m.title || { [L0]: a.title }]);
        if (a.kind === 'note') list.push([`Text von „${a.title}“`, a.body]);
        if (C.TOOL_META[a.kind]) list.push([`Text bei „${a.title}“`, m.stand], [`Text bei „${a.title}“`, m.message]);
      }
      return list;
    };
    const lacks = (list, l) => [...new Set(list.filter(([, v]) => C.isObj(v) && !v[l] && Object.values(v).some(Boolean)).map(x => x[0]))];
    const few = list => list.length > 4 ? list.slice(0, 3).join(', ') + ` und ${list.length - 3} weitere Texte` : list.join(', ').replace(/, ([^,]*)$/, ' und $1');
    const MANY = 8;
    if (trail.langs.length > 1) for (const l of trail.langs) {
      const there = `Dort liest das Team ${l === L0 ? 'eine andere Sprache' : TONGUE[L0]}.`;
      const begin = lacks([['Titel für das Team', 'title'], ['Zeile darüber', 'hook_label'], ['Überschrift', 'hook_title'], ['Text', 'hook']].map(([k, f]) => { const v = trail.intro[f]; return [k, typeof v === 'string' && v ? { [L0]: v } : v]; }), l);
      if (begin.length) out.push({ level: 'warn', msg: `Der Einstieg ist nicht ganz auf ${TONGUE[l]}. Es fehlt: ${few(begin)}. ${there}` });
      const last = !counts(trail) ? [] : lacks(trail.scoring.titles.flatMap(t => [[`Titel ab ${t.from} %`, t.title], [`Satz zum Titel ab ${t.from} %`, t.text]]), l);
      if (last.length) out.push({ level: 'warn', msg: `Die Titel am Ende sind nicht ganz auf ${TONGUE[l]}. Es fehlt: ${few(last)}. ${there}` });
      const gaps = nodes.map(n => [n, lacks(words(n), l)]).filter(x => x[1].length);
      if (gaps.length > MANY) out.push({ level: 'warn', node: gaps[0][0].id, msg: `Auf ${TONGUE[l]} fehlen Texte bei ${gaps.length} von ${nodes.length} Bausteinen, zuerst bei „${called(gaps[0][0])}“. ${there}` });
      else for (const [n, list] of gaps) out.push({ level: 'warn', node: n.id, msg: `„${called(n)}“ ist nicht ganz auf ${TONGUE[l]}. Es fehlt: ${few(list)}. ${there}` });
    }

    // ── Voices ──
    // No other language steps in for a voice that is missing, so a team would
    // hear one part and only read the next.
    for (const n of nodes) {
      const all = voicesOf(n, at.listAssets(n.id)), say = msg => out.push({ level: 'warn', node: n.id, msg });
      for (const l of trail.langs) {
        const none = all.filter(([, v]) => !v[l] && trail.langs.some(x => v[x])).map(x => x[0]);
        if (none.length) say(`„${called(n)}“: auf ${TONGUE[l]} fehlt die Stimme zu ${few(none)}. Dort hört das Team nichts, es liest nur.`);
      }
      const mute = all.filter(([, , text]) => !at.pick(text, L0)).map(x => x[0]);
      if (mute.length) say(`„${called(n)}“: zu ${few(mute)} gibt es eine Stimme, aber keinen Text. Wer nichts hört, erfährt nicht, was gesagt wird.`);
    }

    // ── Points ──
    if (counts(trail)) {
      const ways = waysOn(nodes, edges, new Set(roots.map(n => n.id)), new Set(), null).map(w => ({ sum: worthOf(nodes, w.ids), name: w.name.map(x => at.pick(x, L0)).filter(Boolean).join(', ') }));
      const sums = ways.map(w => w.sum), low = Math.min(...sums), high = Math.max(...sums), named = ways.length < 5 && ways.every(w => w.name);
      if (!nodes.some(n => n.points > 0)) out.push({ level: 'warn', msg: 'Punkte sind eingeschaltet, aber kein Baustein gibt welche. Beim Baustein unter „Rätsel“ eintragen, wie viele es sind.' });
      else if (low < high) out.push({ level: 'warn', msg: `Nicht jeder Weg gibt gleich viele Punkte: ${named ? ways.map(w => `„${w.name}“ ${w.sum}`).join(', ') : `${low} bis ${high}`}. Auf der Rangliste ist das nicht gerecht.` });
    }

    // ── Music ──
    const score = trail.sound ? trail.sound.music : [], played = new Set(nodes.map(n => n.music));
    const idle = score.filter(m => !played.has(m.id) && trail.sound.start !== m.id).map(m => `„${m.title || m.id}“`);
    if (idle.length) out.push({ level: 'warn', msg: idle.length > 1 ? `Diese Musikstücke spielt kein Baustein: ${idle.slice(0, 5).join(', ')}${idle.length > 5 ? ' und weitere' : ''}.` : `Das Musikstück ${idle[0]} spielt kein Baustein.` });

    // Two GPS posts closer together than this cannot be told apart in an old
    // town, where the median error is around 28 m.
    const geo = nodes.filter(n => n.trigger_kind === 'gps' && n.lat != null);
    for (let i = 0; i < geo.length; i++) {
      for (let j = i + 1; j < geo.length; j++) {
        const d = Math.round(metresBetween(geo[i].lat, geo[i].lng, geo[j].lat, geo[j].lng));
        if (d < 120) {
          out.push({
            level: 'warn', node: geo[i].id,
            msg: `„${at.pick(geo[i].title, 'de')}“ und „${at.pick(geo[j].title, 'de')}“ liegen nur ${d} m auseinander. Unter 120 m sind sie per GPS nicht zu unterscheiden.`,
          });
        }
      }
    }
    return { issues: out, errors: out.filter(i => i.level === 'error').length };
  }
  r.get('/api/at/trails/:id/check', gm, (req, res) => {
    const trail = at.getTrail(req.params.id);
    if (!trail) return res.status(404).json({ error: 'not_found' });
    res.json(checkOf(trail));
  });

  // ════════════════════════════ AN AI ON A TRAIL ════════════════════════════
  // What it may do is in ai.js, how it talks to us in mcp.js. It has no login:
  // the code of a trail lets it in, to that trail and nothing else.
  const ai = createAi({ UPLOAD_DIR, trailFile, check: checkOf, judge, dropUnused, unlinkRel });
  r.all('/api/at/mcp', createMcp({ ai, homeOf }));
  r.put('/api/at/ai/files/:name', async (req, res) => {
    try { res.json(await ai.takeUpload(req.get('x-trail-code'), req.params.name, req)); }
    catch (e) {
      if (!(e instanceof ai.AiError)) console.error('[at] ai:', e);
      if (!res.headersSent) res.status(e instanceof ai.AiError ? 400 : 500).json({ error: e instanceof ai.AiError ? e.message : 'The file could not be stored.' });
    }
  });

  // The page "KI" in the settings of a trail.
  const aiPage = (req, res) => {
    const o = ai.overview(req.params.id);
    if (!o) return res.status(404).json({ error: 'not_found' });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ...o, address: homeOf(req) + '/api/at/mcp' });
  };
  const aTrail = (req, res, next) => at.getTrail(req.params.id) ? next() : res.status(404).json({ error: 'not_found' });
  r.get('/api/at/trails/:id/ai', gm, aiPage);
  // Asked every few seconds while the studio is open, so it is a small thing.
  r.get('/api/at/trails/:id/ai/pulse', gm, (req, res) => {
    const a = at.getAi(req.params.id);
    res.json(a ? { on: true, used_at: Number(a.used_at) || 0, changed_at: Number(a.changed_at) || 0 } : { on: false });
  });
  r.post('/api/at/trails/:id/ai/code', gm, aTrail, (req, res) => { at.mintAi(req.params.id); aiPage(req, res); });
  r.delete('/api/at/trails/:id/ai/code', gm, aTrail, (req, res) => { at.dropAi(req.params.id); aiPage(req, res); });
  r.post('/api/at/trails/:id/ai/back/:copy', gm, aTrail, (req, res) => {
    if (!ai.goBack(req.params.id, req.params.copy)) return res.status(404).json({ error: 'no_such_state' });
    aiPage(req, res);
  });
  r.post('/api/at/trails/:id/ai/files', gm, aTrail, upload.fields([{ name: 'file', maxCount: 1 }, { name: 'small', maxCount: 1 }]), (req, res) => {
    const [f] = (req.files || {}).file || [], [small] = (req.files || {}).small || [];
    if (!f) { dropUploads(req); return res.status(400).json({ error: 'no_file', message: 'Es ist keine Datei angekommen.' }); }
    try { ai.putFile(req.params.id, (req.body || {}).name || f.originalname, f.path, small && small.path); aiPage(req, res); }
    catch (e) {
      if (!(e instanceof ai.AiError)) console.error('[at] ai:', e);
      res.status(e instanceof ai.AiError ? 400 : 500).json({ error: 'not_kept', message: (e instanceof ai.AiError && e.more.de) || 'Die Datei konnte nicht gespeichert werden.' });
    } finally { dropUploads(req); }
  });
  r.delete('/api/at/trails/:id/ai/files/:name', gm, aTrail, (req, res) => {
    try { ai.dropFile(at.getTrail(req.params.id), req.params.name); aiPage(req, res); }
    catch (e) { res.status(e instanceof ai.AiError ? 409 : 500).json({ error: 'not_removed', message: (e instanceof ai.AiError && e.more.de) || 'Die Datei konnte nicht entfernt werden.' }); }
  });

  return r;
};
