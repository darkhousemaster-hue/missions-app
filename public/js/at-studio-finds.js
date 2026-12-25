/* The studio's forms for finds that are a small tool: the time window, then and
 * now, the cipher disk. Like at-studio-tools.js they use
 * the studio's helpers ($, esc, api, tipdot, field ...), which exist by the time
 * a form opens.
 *
 * Each kind has: lead and pick for a new one, begin(size) for its first
 * settings (bare: it needs no picture), html(d, find) and wire(d, find, o) for
 * the form, bad(d) for what can not be stored. d is the draft of
 * find.meta; nothing is stored before "Speichern", or before a picture changes. */
'use strict';
document.head.appendChild(Object.assign(document.createElement('style'), { textContent: `
.stg{z-index:95}
.twp{position:relative;border-radius:var(--r-md);overflow:hidden;border:1px solid var(--line);background:var(--bg);touch-action:none;cursor:crosshair;margin-bottom:6px;-webkit-user-select:none;user-select:none}
.twp img{display:block;width:100%;pointer-events:none}
.twp .hor{position:absolute;left:0;right:0;height:25px;margin-top:-12px;cursor:ns-resize;touch-action:none;border-radius:4px}
.twp .hor::before{content:'';position:absolute;left:0;right:0;top:11px;border-top:2px dashed oklch(0.98 0.01 85);filter:drop-shadow(0 0 2px oklch(0.1 0 0)) drop-shadow(0 0 1px oklch(0.1 0 0))}
.twp .hor span{position:absolute;right:6px;top:3px;padding:3px 7px;border-radius:9px;background:oklch(0.15 0.01 60 / .88);color:oklch(0.98 0.01 85);font:600 11px/1.2 var(--body)}
.twp .hor:focus-visible,.twp .spotl:focus-visible{outline:2px solid var(--accent-hi);outline-offset:1px}
.twp .spotl{position:absolute;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;border:2.5px solid var(--accent);background:none;box-shadow:0 0 0 1.5px oklch(0.12 0 0 / .8),inset 0 0 0 1.5px oklch(0.12 0 0 / .8);cursor:grab;touch-action:none;padding:0}
.twp .spotl b{position:absolute;left:21px;top:-9px;min-width:17px;height:17px;border-radius:9px;background:var(--accent-deep);color:oklch(0.99 0.01 85);font:700 11px/17px var(--body);text-align:center}
.twp .tw-light{pointer-events:none}
.loupe{position:fixed;z-index:60;width:124px;height:124px;margin:-150px 0 0 -62px;border-radius:50%;border:3px solid oklch(0.98 0.01 85);box-shadow:0 8px 30px oklch(0.05 0 0 / .6);background-repeat:no-repeat;background-color:oklch(0.12 0 0);pointer-events:none}
.loupe::after{content:'';position:absolute;left:50%;top:50%;width:9px;height:9px;margin:-6px 0 0 -6px;border-radius:50%;border:1.5px solid var(--accent)}
.lights{display:flex;flex-direction:column;gap:6px;margin:14px 0 10px}
.lights:empty{margin:0}
.lightrow .x{display:grid;place-items:center;width:28px;height:34px;border-radius:var(--r-sm);color:var(--ink-2)}
.lightrow .x:hover{color:var(--ink);background:var(--line)}
.lightrow .x svg{width:16px;height:16px;stroke:currentColor;stroke-width:1.8;fill:none;stroke-linecap:round}
.lightrow{display:grid;grid-template-columns:minmax(0,1fr) repeat(3,62px) 28px;gap:6px;align-items:end}
.lightrow > b{font:600 12.5px/1.2 var(--body);padding-bottom:9px}
.lightrow label{display:block;font:500 11px/1.2 var(--body);color:var(--ink-2)}
.lightrow label span{display:block;margin-bottom:4px}
.lightrow + .lightrow label span{position:absolute;width:1px;height:1px;margin:0;overflow:hidden;clip-path:inset(50%)}
.lightrow .inp{padding:7px 8px;width:100%}
.conemap{position:relative;height:212px;border-radius:var(--r-md);overflow:hidden;border:1px solid var(--line);touch-action:none;cursor:grab;margin-bottom:8px;background:var(--surface);isolation:isolate}
.conemap:active{cursor:grabbing}
.conemap .m{position:absolute;inset:0}
.conemap .leaflet-container{width:100%;height:100%}
.conemap .leaflet-tile-pane{filter:saturate(.35) brightness(.62) contrast(1.05)}
.conemap .leaflet-tooltip{background:oklch(0.15 0.01 60 / .9);color:oklch(0.98 0.01 85);border:0;box-shadow:none;font:600 11px/1.2 var(--body);padding:3px 7px}
.conemap .leaflet-tooltip::before{display:none}
.conemap svg.cone{position:absolute;inset:0;width:100%;height:100%;z-index:500;pointer-events:none}
.conemap .cone path{fill:var(--accent);fill-opacity:.34;stroke:var(--accent-hi);stroke-width:2}
.conemap .cone circle{fill:var(--accent);stroke:oklch(0.12 0 0);stroke-width:3}
.conemap .cone text{fill:oklch(0.98 0.01 85);font:700 12px var(--body);text-anchor:middle;dominant-baseline:central;paint-order:stroke;stroke:oklch(0.12 0 0 / .8);stroke-width:3px}
.ovp{display:grid;place-items:center;margin-bottom:6px;border-radius:var(--r-md);overflow:hidden;border:1px solid var(--line);background:var(--bg)}
.ovp > div{position:relative;display:grid;min-width:130px}
.ovp img{display:block;max-width:100%;max-height:320px}
.ovp .n{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.ovp .cam{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:6px;background:linear-gradient(oklch(0.62 0.03 235),oklch(0.45 0.02 235) 55%,oklch(0.36 0.02 80) 56%,oklch(0.42 0.02 80));color:oklch(0.98 0.01 85);font:600 12px/1.2 var(--body);text-shadow:0 1px 4px oklch(0.1 0 0)}
.ovp .cam svg{width:26px;height:26px;stroke:currentColor;stroke-width:1.8;fill:none;stroke-linecap:round;stroke-linejoin:round}
.ovp .o{position:relative}
.dlp{display:grid;place-items:center;margin-bottom:8px;padding:14px;border-radius:var(--r-md);border:1px solid var(--line);background:radial-gradient(circle at 50% 45%,oklch(1 0 0 / .08),transparent 65%),var(--bg)}
.dlp .dl-disk{position:relative;left:auto;top:auto;transform:none;opacity:1;width:min(100%,230px);aspect-ratio:1}
.findform.tool .tight{margin-top:-4px}
.findform.tool .btn.primary{background:var(--accent-deep)}
.findform.tool .btn[hidden]{display:none}
.findform.tool .tog::before,.findform.tool .sw .tipdot::after{content:'';position:absolute;inset:-7px}
.findform.tool .sw .tipdot{position:relative;width:16px;height:16px}
` }));

const FIND_PIC = 'image/png,image/jpeg,image/webp';
const DIR_NAME = d => T('dir_names').split(',')[Math.round((((d % 360) + 360) % 360) / 45) % 8];
const near = (v, a, b) => Math.min(b, Math.max(a, v));
const sizeOf = src => new Promise(yes => { const i = new Image(); i.onload = () => yes({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => yes(null); i.src = src; });
// Sends a file with its fields. A login that ran out asks for the password and goes on.
async function sendFile(url, file, fields) {
  const send = () => { const fd = new FormData(); if (file) fd.append('file', file); for (const [k, v] of Object.entries(fields || {})) fd.append(k, typeof v === 'string' ? v : JSON.stringify(v));
    return fetch('/api/at' + url, { method: 'POST', headers: TOKEN ? { Authorization: 'Bearer ' + TOKEN } : {}, body: fd }); };
  try { let r = await send(); if (r.status === 401) { await gate(); r = await send(); } return await r.json(); } catch (e) { return {}; }
}
const findErr = j => PIC_ERR[j && j.error] || 'Das hat nicht geklappt. Bitte nochmals versuchen.';
const rangeField = (label, id, value, min, max, tip, hint) => '<div class="fld"><label class="lab" for="' + id + '">' + esc(label) + '</label>' + (tip ? tipdot(tip) : '')
  + '<div class="range"><input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="1" value="' + value + '"><output id="' + id + '-o" for="' + id + '"></output></div>' + (hint ? '<p class="hint" id="' + id + '-h">' + esc(hint) + '</p>' : '') + '</div>';

// ── A new one, and one that is there ─────────────────────────────────────────
function toolFindForm(k, cur, n) {
  const F = TOOL_FORMS[k], ff = $('#find-form'), name = FIND_LABEL[k];
  const end = '<p class="hint err" id="ff-err" role="alert"></p></div>', err = t => { const e = $('#ff-err'); if (e) e.textContent = t || ''; };
  const title = () => $('#ff-title').value.trim();
  const choose = then => { const inp = $('#f-asset'); inp.value = ''; inp.accept = FIND_PIC; inp.onchange = () => { const f = inp.files[0]; if (!f) return; err(''); if (f.size > 15 * 1048576) return err(PIC_ERR.picture_too_large); then(f); }; inp.click(); };
  const during = async (b, work) => { const was = b.textContent; b.disabled = true; b.setAttribute('aria-busy', 'true'); b.textContent = 'Lädt …'; try { return await work(); } finally { if (b.isConnected) { b.disabled = false; b.removeAttribute('aria-busy'); b.textContent = was; } } };
  if (!cur) {
    ff.innerHTML = '<div class="findform tool" role="group" aria-label="' + name + '"><b>' + name + '</b>' + toolField('Titel, so sieht das Team den Fund', 'ff-title', '', { max: 120 })
      + '<p class="hint tight">' + esc(F.lead) + '</p>' + seenField(null)
      + '<div class="row2"><button type="button" class="btn primary" id="ff-file">' + F.pick + '</button><button type="button" class="btn" id="ff-cancel">Abbrechen</button></div>' + end;
    wireSeen(ff); $('#ff-cancel').onclick = () => { ff.innerHTML = ''; };
    const make = f => during($('#ff-file'), async () => {
      let size = null;
      if (f) { const u = URL.createObjectURL(f); size = await sizeOf(u); URL.revokeObjectURL(u); if (!size) return err(PIC_ERR.not_a_picture); }
      const j = await sendFile('/nodes/' + n.id + '/assets/tool', f, { kind: k, title: title(), meta: F.begin(size), appear_when: readSeen(ff) });
      if (!j.success) return err(findErr(j));
      reopenFind = j.id; await openTrail(TRAIL.id);
    });
    $('#ff-file').onclick = () => F.bare ? make(null) : choose(make);
    ff.scrollIntoView({ block: 'nearest' }); $('#ff-title').focus({ preventScroll: true });
    return;
  }
  const d = JSON.parse(JSON.stringify(cur.meta || {}));
  ff.innerHTML = '<div class="findform tool" role="group" aria-label="' + name + ' bearbeiten"><b>Bearbeiten: ' + name + '</b>' + toolField('Titel, so sieht das Team den Fund', 'ff-title', cur.title, { max: 120 })
    + F.html(d, cur) + seenField(cur) + '<div class="row2"><button type="button" class="btn primary" id="ff-save">Speichern</button><button type="button" class="btn" id="ff-cancel">Abbrechen</button></div>' + end;
  wireSeen(ff);
  const keep = async () => { const bad = F.bad && F.bad(d); if (bad) { err(bad); return false; } err(''); return await api('PUT', '/assets/' + cur.id, { title: title(), appear_when: readSeen(ff), meta: d }) || {}; };
  const again = async () => { reopenFind = cur.id; await openTrail(TRAIL.id); };
  // A picture changes at once. What else was typed is stored with it, not lost.
  const o = { n, err, keep, ff,
    swap: (b, which) => choose(f => during(b, async () => { if (!await keep()) return; const j = await sendFile('/assets/' + cur.id + '/picture/' + which, f); if (!j.success) return err(findErr(j)); await again(); })),
    drop: async which => { if (!await keep()) return; await api('DELETE', '/assets/' + cur.id + '/picture/' + which); await again(); } };
  F.wire(d, cur, o);
  $('#ff-save').onclick = async () => { const r = await keep(); if (!r) return; if (r.error) return err(findErr(r)); await openTrail(TRAIL.id); };
  $('#ff-cancel').onclick = () => { ff.innerHTML = ''; };
  ff.scrollIntoView({ block: 'nearest' });
}
// The second picture beside the first: chosen, swapped, removed.
const secondPicture = (id, label, tip, path) => pictureField(id, label, tip, path);
function wireSecond(id, which, o) {
  const box = document.getElementById(id), pick = box.querySelector('[data-pic=pick]'), drop = box.querySelector('[data-pic=drop]');
  pick.onclick = () => o.swap(pick, which); if (drop) drop.onclick = () => o.drop(which);
}

// ── Time window ──────────────────────────────────────────────────────────────
const TOOL_FORMS = {};
// Where a part is, or the last place before it: a riddle often has none.
function placeOf(n) {
  const seen = new Set([n.id]), todo = [n.id];
  while (todo.length) {
    const x = NODES.find(y => y.id === todo[0]); todo.shift();
    if (x && x.lat != null && x.lng != null) return { at: [x.lat, x.lng], from: x.id === n.id ? null : x };
    for (const e of EDGES) if (x && e.to_node === x.id && !seen.has(e.from_node)) { seen.add(e.from_node); todo.push(e.from_node); }
  }
  if (TRAIL.start_lat != null && TRAIL.start_lng != null) return { at: [TRAIL.start_lat, TRAIL.start_lng], start: true };
  return null;
}
// Which way and how far from one place to another: degrees from north, metres.
function bearing([a, b], [c, d]) {
  const r = Math.PI / 180, y = Math.sin((d - b) * r) * Math.cos(c * r), x = Math.cos(a * r) * Math.sin(c * r) - Math.sin(a * r) * Math.cos(c * r) * Math.cos((d - b) * r);
  const h = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
  return { deg: (Math.atan2(y, x) / r + 360) % 360, m: 12742000 * Math.asin(Math.sqrt(h)) };
}
TOOL_FORMS.window = {
  lead: 'Ein breites Bild von früher. Das Team hält das Handy hoch und dreht sich, und das Bild dreht mit. JPEG, PNG oder WebP bis 15 MB, am besten 4000 bis 6000 Pixel breit.',
  pick: 'Breites Bild wählen',
  begin: s => ({ fov: near(Math.round(s.w / s.h * 10) * 5, 20, 360) }),
  sub: m => [m.fov + ' Grad', m.heading == null ? 'ohne Kompass' : 'nach ' + DIR_NAME(m.heading), (m.lights || []).length ? plural(m.lights.length, 'Licht', 'Lichter') : ''].filter(Boolean).join(', '),
  show: (a, from) => ATWindow.open(a, { from }),
  html: (d, a) => '<div class="fld" role="group" aria-label="Bild, Horizont und Lichter"><span class="lab">Bild, Horizont und Lichter</span>' + tipdot('win-pic')
    + '<div class="twp" id="tw-pic"><img alt="" src="/uploads/' + esc(a.path) + '"><div class="hor" id="tw-hor" role="slider" tabindex="0" aria-label="Horizont" aria-orientation="vertical" aria-valuemin="-60" aria-valuemax="60"><span>Horizont</span></div></div>'
    + '<div class="row2" style="margin:0 0 8px"><button type="button" class="btn sm" id="tw-swap" style="flex:1">Bild ersetzen</button><button type="button" class="btn sm" id="tw-try" style="flex:1">Ausprobieren</button></div>'
    + '<div class="lights" id="tw-lights"></div><button type="button" class="btn wide" id="tw-add">Licht setzen</button><p class="hint" id="tw-lh"></p><p class="hint warn" id="tw-warn"></p></div>'
    + rangeField('Wie viel zeigt das Bild', 'tw-fov', d.fov, 20, 360, 'win-fov', 'Ein normales Foto zeigt etwa 60 Grad, ein halbes Rundum 180, ein ganzes 360.')
    + '<div class="fld"><div class="sw" style="margin:0"><span class="txt"><b>Hängt in seiner Himmelsrichtung</b><span id="tw-aim-h"></span></span>' + tipdot('win-heading')
    + '<button type="button" class="tog" id="tw-aim" role="switch" aria-label="Hängt in seiner Himmelsrichtung"></button></div><div id="tw-dir" style="margin-top:10px"></div></div>'
    + secondPicture('tw-now-pic', 'Dieselbe Sicht heute', 'win-now', d.now),
  wire(d, a, o) {
    d.lights = d.lights || []; let ratio = 0.5, line = 50, map = null, picked = -1;
    const pic = $('#tw-pic'), im = pic.querySelector('img'), hor = $('#tw-hor'), rows = $('#tw-lights');
    // The line stays on its place in the picture when the degrees change; what
    // is stored is how far the middle of the picture lies above the horizon.
    const steep = () => d.fov * ratio, pitch = () => near(Math.round((line - 50) / 100 * steep() * 10) / 10, -60, 60);
    const lineAt = y => { line = near(y, 50 - 6000 / steep(), 50 + 6000 / steep()); line = near(line, 0, 100); showLine(); };
    function showLine() { hor.style.top = line + '%'; d.pitch = pitch(); hor.setAttribute('aria-valuenow', String(d.pitch)); hor.setAttribute('aria-valuetext', d.pitch === 0 ? 'in der Mitte des Bildes' : Math.abs(d.pitch) + ' Grad ' + (d.pitch > 0 ? 'unter' : 'über') + ' der Mitte des Bildes'); }
    const at = e => { const r = pic.getBoundingClientRect(); return { x: near((e.clientX - r.left) / r.width * 100, 0, 100), y: near((e.clientY - r.top) / r.height * 100, 0, 100) }; };
    const drag = (el, move, done) => el.addEventListener('pointerdown', e => {
      if (e.button > 0) return; e.preventDefault(); e.stopPropagation(); el.focus({ preventScroll: true }); try { el.setPointerCapture(e.pointerId); } catch (x) { /* gone already */ }
      const go = ev => move(ev), stop = ev => { el.removeEventListener('pointermove', go); el.removeEventListener('pointerup', stop); el.removeEventListener('pointercancel', stop); if (done) done(ev); };
      el.addEventListener('pointermove', go); el.addEventListener('pointerup', stop); el.addEventListener('pointercancel', stop);
    });
    // The line lies across the whole picture: moved it is the horizon, only
    // touched it is a tap on the picture like any other.
    let from = null;
    hor.addEventListener('pointerdown', e => { from = { x: e.clientX, y: e.clientY, line, far: false }; }, true);
    drag(hor, e => { if (from.far || Math.abs(e.clientY - from.y) > 3) { from.far = true; lineAt(from.line + (e.clientY - from.y) / pic.clientHeight * 100); } },
      e => { if (!from.far && e.type === 'pointerup') { const p = at(e); more(p.x, p.y); } });
    hor.onkeydown = e => { const s = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 }[e.key]; if (!s) return; e.preventDefault(); lineAt(line + s * 100 / steep()); };

    // ── The lights ──
    // The glass shows the spot six times as large while one is being moved.
    let glass = null;
    const look = l => {
      if (!l) { if (glass) glass.remove(); glass = null; return; }
      if (!glass) { glass = Object.assign(document.createElement('div'), { className: 'loupe' }); glass.style.backgroundImage = 'url("' + im.src + '")'; document.body.appendChild(glass); }
      const r = pic.getBoundingClientRect(), z = 6, x = r.left + l.x / 100 * r.width, y = r.top + l.y / 100 * r.height;
      glass.style.left = near(x, 70, innerWidth - 70) + 'px'; glass.style.top = (y < 160 ? y + 190 : y) + 'px'; glass.style.backgroundSize = r.width * z + 'px ' + r.height * z + 'px';
      glass.style.backgroundPosition = 59 - l.x / 100 * r.width * z + 'px ' + (59 - l.y / 100 * r.height * z) + 'px';
    };
    const put = (l, x, y) => { l.x = Math.round(near(x, 0, 100) * 100) / 100; l.y = Math.round(near(y, 0, 100) * 100) / 100; };
    let glows = [];
    const shine = i => { const l = d.lights[i], g = ATWindow.light(l); if (glows[i]) glows[i].remove(); glows[i] = g; hor.before(g); ATWindow.flash(g, l); };
    function lights(focus) {
      pic.querySelectorAll('.spotl,.tw-light').forEach(x => x.remove()); glows = [];
      d.lights.forEach((l, i) => {
        shine(i);
        const b = Object.assign(document.createElement('button'), { type: 'button', className: 'spotl', innerHTML: '<b>' + (i + 1) + '</b>' });
        const show = () => { b.style.left = glows[i].style.left = l.x + '%'; b.style.top = glows[i].style.top = l.y + '%'; };
        b.setAttribute('aria-label', 'Licht ' + (i + 1) + ', mit den Pfeiltasten verschieben'); show(); pic.appendChild(b);
        drag(b, e => { const p = at(e); put(l, p.x, p.y); show(); look(l); }, () => look(null));
        b.onkeydown = e => { const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!k) { if (e.key === 'Delete') { e.preventDefault(); away(i); } return; }
          e.preventDefault(); const s = e.shiftKey ? 2 : 0.2; put(l, l.x + k[0] * s, l.y + k[1] * s / ratio); show(); look(l); };
        b.onblur = () => look(null);
        if (focus === i) b.focus({ preventScroll: true });
      });
      rows.innerHTML = d.lights.map((l, i) => '<div class="lightrow" role="group" aria-label="Licht ' + (i + 1) + '"><b>Licht ' + (i + 1) + '</b>'
        + [['count', 'Blitze', 1, 20, 1], ['pause', 'Pause, s', 1, 60, 0.5], ['r', 'Grösse, %', 0.2, 50, 0.1]].map(([k, t, min, max, step]) => '<label><span>' + t + '</span><input class="inp" type="number" data-l="' + i + '" data-k="' + k + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + l[k] + '"></label>').join('')
        + '<button type="button" class="x" data-ldel="' + i + '" aria-label="Licht ' + (i + 1) + ' löschen" title="Löschen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>').join('');
      rows.querySelectorAll('[data-k]').forEach(e => { e.onchange = () => {
        const v = Number(String(e.value).replace(',', '.')), i = Number(e.dataset.l), k = e.dataset.k;
        if (e.value.trim() && Number.isFinite(v)) d.lights[i][k] = near(k === 'count' ? Math.round(v) : v, Number(e.min), Number(e.max));
        e.value = d.lights[i][k]; shine(i);
      }; });
      rows.querySelectorAll('[data-ldel]').forEach(b => { b.onclick = () => away(Number(b.dataset.ldel)); });
      $('#tw-add').hidden = d.lights.length >= 6;
      $('#tw-lh').textContent = d.lights.length ? 'Ein Licht blitzt so oft, ruht und beginnt von vorn. Den Ring im Bild ziehen, um es zu verschieben.' : 'Oder ins Bild tippen, wo eines blinken soll. Zum Beispiel ein Signal, das das Team suchen und zählen muss.';
    }
    const away = i => { d.lights.splice(i, 1); lights(); const b = rows.querySelector('[data-ldel="' + Math.min(i, d.lights.length - 1) + '"]') || $('#tw-add'); b.focus({ preventScroll: true }); };
    const more = (x, y) => { if (d.lights.length >= 6) return; const l = { x: 50, y: 50, r: 1, count: 3, pause: 4 }; put(l, x, y); d.lights.push(l); lights(d.lights.length - 1); };
    pic.addEventListener('click', e => { if (e.target.closest('.spotl,.hor')) return; const p = at(e); more(p.x, p.y); });
    $('#tw-add').onclick = () => { let x = 50; while (x < 90 && d.lights.some(l => Math.abs(l.x - x) < 5 && Math.abs(l.y - 50) < 5)) x += 8; more(x, 50); };

    // ── How much it shows, and which way ──
    const fov = $('#tw-fov'), out = $('#tw-fov-o');
    const warn = () => { const w = im.naturalWidth, h = im.naturalHeight, need = Math.round(d.fov * 25 / 100) * 100;
      $('#tw-warn').textContent = !w ? '' : w / d.fov < 15 ? 'Das Bild ist ' + w + ' Pixel breit. Für ' + d.fov + ' Grad wirkt das unscharf, gut wären ab ' + need + ' Pixel.' : w * h > 40e6 ? 'Das Bild hat ' + w + ' × ' + h + ' Pixel. Ältere Handys können das vielleicht nicht zeigen, ' + Math.max(4000, need) + ' Pixel Breite genügen.' : ''; };
    fov.oninput = () => { d.fov = Number(fov.value); out.textContent = d.fov + '°'; d.pitch = pitch(); showLine(); warn(); if (d.heading != null) turned(); };
    out.textContent = d.fov + '°';

    const place = placeOf(o.n), dir = $('#tw-dir'), aim = $('#tw-aim');
    function turned() {
      const h = ((Math.round(d.heading) % 360) + 360) % 360; d.heading = h;
      const c = dir.querySelector('.cone path'); if (!c) return;
      const R = 420, half = d.fov / 2 * Math.PI / 180, x = Math.sin(half) * R, y = Math.cos(half) * R;
      c.setAttribute('d', d.fov >= 360 ? 'M0 ' + -R + 'A' + R + ' ' + R + ' 0 1 1 -0.1 ' + -R + 'z' : 'M0 0L' + -x + ' ' + -y + 'A' + R + ' ' + R + ' 0 ' + (d.fov > 180 ? 1 : 0) + ' 1 ' + x + ' ' + -y + 'z');
      c.parentNode.setAttribute('transform', 'rotate(' + h + ')');
      $('#tw-head').value = h; $('#tw-head-o').textContent = h + '°'; $('#tw-head').setAttribute('aria-valuetext', h + ' Grad, ' + DIR_NAME(h));
      // The other places of the trail say whether the cone is right.
      const inside = place ? NODES.filter(x => x.lat != null && x.id !== o.n.id && x !== place.from).map(x => ({ x, ...bearing(place.at, [x.lat, x.lng]) })).filter(p => p.m > 15 && p.m < 3000 && Math.abs(ATStage.wrap(p.deg - h)) < d.fov / 2).sort((p, q) => p.m - q.m).slice(0, 3).map(p => '„' + (tx(p.x.title) || 'Ohne Titel') + '“') : [];
      $('#tw-head-h').textContent = 'Die Mitte des Bildes schaut nach ' + DIR_NAME(h) + '.' + (inside.length ? ' Im Bild liegen: ' + inside.join(', ') + '.' : '');
    }
    function direction() {
      const on = d.heading !== null && d.heading !== undefined;
      aim.classList.toggle('on', on); aim.setAttribute('aria-checked', String(on));
      $('#tw-aim-h').textContent = on ? 'Der Kompass zeigt dem Team, wo das Bild hängt.' : 'Das Team zieht das Bild selbst zurecht.';
      if (map) { map.remove(); map = null; }
      if (!on) { dir.innerHTML = ''; return; }
      const names = T('dirs').split(',');
      dir.innerHTML = '<div class="conemap" id="tw-map"><div class="m"></div><svg class="cone" aria-hidden="true"><svg x="50%" y="50%" overflow="visible"><g><path/></g><circle r="8"/></svg>'
        + [['50%', 14, 0], [null, '50%', 2], ['50%', null, 4], [14, '50%', 6]].map(([x, y, i]) => '<text x="' + (x === null ? '96%' : x) + '" y="' + (y === null ? '93%' : y) + '">' + names[i] + '</text>').join('') + '</svg></div>'
        + rangeField('Wohin schaut die Mitte', 'tw-head', 0, 0, 359, 'win-cone', ' ')
        + '<p class="hint">' + (place ? place.from ? 'Dieser Baustein hat keinen eigenen Ort. Die Karte zeigt den von „' + esc(tx(place.from.title) || 'Ohne Titel') + '“.' : place.start ? 'Dieser Baustein hat keinen eigenen Ort. Die Karte zeigt den Start des Trails.' : '' : 'Dieser Baustein hat noch keinen Ort, darum fehlt hier die Karte.') + '</p>';
      const box = $('#tw-map');
      if (place && window.L) {
        map = L.map(box.querySelector('.m'), { zoomControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, touchZoom: false }).setView(place.at, 16);
        L.tileLayer(MAP_TILE_URL, { maxZoom: 19, attribution: MAP_TILE_ATTRIB }).addTo(map);
        for (const x of NODES) if (x.lat != null && x.id !== o.n.id && x !== place.from) L.circleMarker([x.lat, x.lng], { radius: 5, color: '#1b1108', weight: 2, fillColor: '#f5efe2', fillOpacity: 1, interactive: false }).bindTooltip(esc(tx(x.title) || 'Ohne Titel'), { permanent: true, direction: 'right', offset: [6, 0] }).addTo(map);
      }
      const aimAt = e => { const r = box.getBoundingClientRect(); d.heading = Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY) * 180 / Math.PI; turned(); };
      box.addEventListener('pointerdown', e => { if (e.button > 0) return; e.preventDefault(); try { box.setPointerCapture(e.pointerId); } catch (x) { /* gone already */ } aimAt(e); box.onpointermove = aimAt; box.onpointerup = box.onpointercancel = () => { box.onpointermove = null; }; });
      $('#tw-head').oninput = e => { d.heading = Number(e.target.value); turned(); };
      turned();
    }
    aim.onclick = () => { d.heading = d.heading === null || d.heading === undefined ? (d._was || 0) : (d._was = d.heading, null); direction(); aim.focus({ preventScroll: true }); };

    $('#tw-swap').onclick = e => o.swap(e.currentTarget, 'path');
    $('#tw-try').onclick = e => ATWindow.open({ title: $('#ff-title').value, path: a.path, meta: d }, { from: e.currentTarget });
    wireSecond('tw-now-pic', 'now', o);
    const ready = () => { ratio = im.naturalHeight / im.naturalWidth; line = near(50 + (d.pitch || 0) / steep() * 100, 0, 100); const was = d.pitch || 0; showLine(); d.pitch = was; warn(); lights(); };
    if (im.complete && im.naturalWidth) ready(); else im.onload = ready;
    im.onerror = () => o.err('Das Bild fehlt auf dem Server. Bitte neu hochladen.');
    lights(); direction();
  },
};

// ── Then and now ─────────────────────────────────────────────────────────────
TOOL_FORMS.overlay = {
  lead: 'Eine alte Aufnahme, die das Team über das Kamerabild legt, bis sich damals und heute decken. JPEG, PNG oder WebP bis 15 MB. Ab etwa 1500 Pixel Breite lässt sich auch ein Schild darauf lesen.',
  pick: 'Altes Bild wählen',
  begin: () => ({ opacity: 55 }),
  sub: m => [m.year, m.now ? '' : 'ohne Bild von heute'].filter(Boolean).join(', '),
  show: (a, from) => ATOverlay.open(a, { from, camera: false }),
  html: (d, a) => '<div class="fld" role="group" aria-label="Damals über heute"><span class="lab">Damals über heute</span>' + tipdot('ov-pics')
    + '<div class="ovp" id="ov-pics"><div>' + (d.now ? '<img class="n" alt="" src="/uploads/' + esc(d.now) + '">' : '<span class="cam" aria-hidden="true">' + ATStage.icon('camera') + 'Kamerabild</span>') + '<img class="o" alt="" src="/uploads/' + esc(a.path) + '"></div></div>'
    + '<div class="row2" style="margin:0 0 4px"><button type="button" class="btn sm" id="ov-swap" style="flex:1">Altes Bild ersetzen</button><button type="button" class="btn sm" id="ov-try" style="flex:1">Ausprobieren</button></div><p class="hint warn" id="ov-warn"></p></div>'
    + rangeField('So deckend beginnt das alte Bild', 'ov-op', d.opacity, 0, 100, 'ov-opacity')
    + secondPicture('ov-now-pic', 'Dieselbe Sicht heute', 'ov-now', d.now)
    + toolField('Jahr des alten Bildes', 'ov-year', d.year, { max: 20, tip: 'ov-year', hint: 'Zum Beispiel 1901 oder „um 1850“.' })
    + toolField('Wo das Team stehen soll · ' + L1(), 'ov-stand', tx(d.stand, L1()), { max: 400, tip: 'ov-stand', hint: 'Zum Beispiel: Mitten auf dem Platz, mit Blick auf den Turm.' }),
  wire(d, a, o) {
    const box = $('#ov-pics'), old = box.querySelector('.o'), now = box.querySelector('.n'), op = $('#ov-op');
    const mix = () => { d.opacity = Number(op.value); $('#ov-op-o').textContent = d.opacity + ' %'; old.style.opacity = d.opacity / 100; };
    op.oninput = mix; mix();
    $('#ov-year').oninput = e => { d.year = e.target.value; }; $('#ov-stand').oninput = e => { d.stand = setWord(d.stand, L1(), e.target.value); };
    // Laid right means the same edges: only two pictures of one shape can do that.
    const warn = () => { const w = old.naturalWidth, h = old.naturalHeight; if (!w || (now && !now.naturalWidth)) return;
      $('#ov-warn').textContent = now && Math.abs(now.naturalWidth / now.naturalHeight / (w / h) - 1) > 0.03 ? 'Die beiden Bilder haben nicht dasselbe Format. Damit sie sich decken, das von heute gleich zuschneiden wie das alte.'
        : w < 900 ? 'Das alte Bild ist nur ' + w + ' Pixel breit. Kleine Schrift darauf lässt sich kaum lesen.' : ''; };
    [old, now].forEach(i => { if (i) { i.onload = warn; i.onerror = () => o.err('Ein Bild fehlt auf dem Server. Bitte neu hochladen.'); } }); warn();
    $('#ov-swap').onclick = e => o.swap(e.currentTarget, 'path');
    $('#ov-try').onclick = e => ATOverlay.open({ title: $('#ff-title').value, path: a.path, meta: { ...d, stand: tx(d.stand, L1()) } }, { from: e.currentTarget, camera: false });
    wireSecond('ov-now-pic', 'now', o);
  },
};

// ── Cipher disk ──────────────────────────────────────────────────────────────
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
// What is wrong with the letters of a disk, in words, or nothing.
function lettersErr(v) {
  const all = Array.from(String(v || '').replace(/\s+/g, '')), twice = all.find((c, i) => all.indexOf(c) !== i);
  return twice ? '„' + twice + '“ steht doppelt. Jedes Zeichen nur einmal.' : all.length && (all.length < 4 || all.length > 40) ? 'Es braucht 4 bis 40 Zeichen, das sind ' + all.length + '.' : '';
}
TOOL_FORMS.dial = {
  bare: true,
  lead: 'Zwei Ringe mit Buchstaben, der innere dreht sich. Die App zeichnet die Scheibe, eigene Bilder gehen auch.',
  pick: 'Scheibe anlegen',
  begin: () => ({}),
  sub: m => [m.letters === ABC ? 'A bis Z' : Array.from(m.letters || ABC).length + ' Zeichen', 'mit eigenem Bild'].slice(0, m.inner ? 2 : 1).join(', '),
  show: (a, from) => ATDial.open(a, { from }),
  bad: d => lettersErr(d.letters),
  html: (d, a) => '<div class="fld" role="group" aria-label="So sieht die Scheibe aus"><span class="lab">So sieht die Scheibe aus</span><div class="dlp" id="dl-pic"></div><button type="button" class="btn sm wide" id="dl-try">Ausprobieren</button><p class="hint warn" id="dl-warn"></p></div>'
    + toolField('Zeichen auf den Ringen', 'dl-letters', d.letters, { max: 80, tip: 'dl-letters', hint: ' ' })
    + toolField('Text unter der Scheibe · ' + L1(), 'dl-message', tx(d.message, L1()), { max: 800, tip: 'dl-message', area: true })
    + secondPicture('dl-outer', 'Bild für den äusseren Ring', 'dl-pics', a.path) + secondPicture('dl-inner', 'Bild für den inneren Ring', '', d.inner),
  wire(d, a, o) {
    const box = $('#dl-pic'), say = $('#dl-letters-h');
    const draw = () => {
      const bad = lettersErr(d.letters); say.textContent = bad || Array.from(d.letters.replace(/\s+/g, '') || ABC).length + ' Zeichen, das erste steht oben.'; say.classList.toggle('warn', !!bad); $('#dl-letters').setAttribute('aria-invalid', String(!!bad)); $('#dl-try').disabled = !!bad;
      if (!bad) box.replaceChildren(ATDial.disk({ path: a.path, meta: { ...d, letters: d.letters.replace(/\s+/g, '') } }));
    };
    $('#dl-letters').oninput = e => { d.letters = e.target.value; draw(); }; $('#dl-message').oninput = e => { d.message = setWord(d.message, L1(), e.target.value); };
    $('#dl-try').onclick = e => ATDial.open({ title: $('#ff-title').value, path: a.path, meta: { ...d, letters: d.letters.replace(/\s+/g, ''), message: tx(d.message, L1()) } }, { from: e.currentTarget });
    wireSecond('dl-outer', 'path', o); wireSecond('dl-inner', 'inner', o); draw();
    // Two pictures turn on one middle only when both are square and equally large.
    Promise.all([a.path, d.inner].map(f => f ? sizeOf('/uploads/' + f) : null)).then(([p, q]) => {
      const w = $('#dl-warn'); if (!w) return; const askew = [p, q].find(s => s && Math.abs(s.w / s.h - 1) > 0.01);
      w.textContent = askew ? 'Ein Bild ist nicht quadratisch (' + askew.w + ' × ' + askew.h + '). Der innere Ring dreht sich dann neben der Mitte.' : p && q && p.w !== q.w ? 'Die beiden Bilder sind verschieden gross (' + p.w + ' und ' + q.w + ' Pixel). Beide auf dieselbe Grösse bringen, damit die Ringe zusammenpassen.'
        : !p !== !q ? 'Nur ein Ring hat ein Bild. Den anderen zeichnet die App, und das passt selten zusammen.' : ''; });
  },
};
