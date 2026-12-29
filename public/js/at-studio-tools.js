/* The studio's side of the newer AdventureTrail tools: trails as files, the key
 * ring, riddles without typing, pictures of the past, the cipher disk.
 *
 * A classic script, loaded before the studio's own. It only defines functions;
 * they use the studio's helpers ($, esc, api, tipdot, field ...), which exist by
 * the time anything here runs. */
'use strict';

// ── A dialog with everything it needs ────────────────────────────────────────
// Named for screen readers, the keyboard stays inside, Escape closes it, and
// afterwards the focus is back where it was.
function toolDialog(title, html, opts) {
  opts = opts || {};
  // Safari does not focus a button that is clicked, so the opener can be named.
  const m = $('#modal'), box = $('#modal-in'), back = opts.from || document.activeElement;
  const old = m._td; if (old) old.done();
  box.innerHTML = '<h3 id="td-h" tabindex="-1">' + esc(title) + '</h3>' + html;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'td-h');
  box.style.maxWidth = opts.width ? opts.width + 'px' : '';
  m.classList.add('on');
  const list = () => [...box.querySelectorAll('button,a[href],input,select,textarea,[tabindex="0"]')].filter(e => !e.disabled && e.offsetParent);
  const key = e => {
    if (document.querySelector('.uidlg-back')) return;      // the app's own question lies on top and minds its keys itself
    if (e.key === 'Escape') { e.stopPropagation(); if (!opts.busy || !opts.busy()) close(); return; }
    if (e.key !== 'Tab') return;
    const l = list(); if (!l.length) return;
    const first = l[0], last = l[l.length - 1], on = document.activeElement;
    if (e.shiftKey && (on === first || !box.contains(on))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (on === last || !box.contains(on))) { e.preventDefault(); first.focus(); }
  };
  box.onkeydown = null;
  document.addEventListener('keydown', key, true);
  const done = () => {
    document.removeEventListener('keydown', key, true);
    ['role', 'aria-modal', 'aria-labelledby'].forEach(a => box.removeAttribute(a));
    box.style.maxWidth = ''; m._td = null;
    if (opts.onClose) opts.onClose();
  };
  const close = () => { done(); m.classList.remove('on'); if (back && back.isConnected) back.focus(); };
  m._td = { done };
  const first = box.querySelector('[data-first]') || list()[0]; if (first) first.focus();
  return { box, close };
}
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
const megabytes = n => n >= 10485760 ? Math.round(n / 1048576) + ' MB' : (n / 1048576).toFixed(1).replace('.', ',') + ' MB';

// ── A trail as a file ────────────────────────────────────────────────────────
const problemList = (list, level) => '<ul class="problems">' + list.map(p => '<li class="' + level + '">' + esc(p) + '</li>').join('') + '</ul>';

// Sends a form and tells how much of it is on its way, which fetch can not.
function sendWithProgress(url, fd, onPart) {
  return new Promise(resolve => {
    const x = new XMLHttpRequest();
    x.open('POST', url);
    if (TOKEN) x.setRequestHeader('Authorization', 'Bearer ' + TOKEN);
    x.upload.onprogress = e => { if (e.lengthComputable) onPart(e.loaded / e.total); };
    x.onload = () => { let j = null; try { j = JSON.parse(x.responseText); } catch (e) {} resolve({ status: x.status, body: j || {} }); };
    x.onerror = () => resolve({ status: 0, body: {} });
    x.send(fd);
  });
}

function openTrailImport(from) {
  let busy = false;
  // A file let go beside the box still counts, and never opens in place of the
  // studio.
  const m = $('#modal'), files = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  const drag = e => {
    if (!files(e)) return;
    e.preventDefault();
    const drop = $('#ti-drop'); if (!drop) { e.dataTransfer.dropEffect = 'none'; return; }
    drop.classList.toggle('over', e.type === 'dragover');
    if (e.type === 'drop' && e.dataTransfer.files[0]) send(e.dataTransfer.files[0]);
  };
  const watch = on => ['dragover', 'dragleave', 'drop'].forEach(t => m[on ? 'addEventListener' : 'removeEventListener'](t, drag));
  watch(true);
  const d = toolDialog('Trail importieren',
    '<div id="ti-body"></div><input type="file" id="ti-file" accept=".zip,application/zip" hidden aria-label="Trail-Datei">',
    { width: 520, from, busy: () => busy, onClose: () => watch(false) });
  const body = $('#ti-body'), input = $('#ti-file');
  const choose = () => { input.value = ''; input.click(); };
  input.onchange = () => { if (input.files[0]) send(input.files[0]); };

  const start = () => {
    body.innerHTML = '<button type="button" class="zipdrop" id="ti-drop" data-first>'
      + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4"/><path d="M8 8l4-4 4 4"/><path d="M4 14v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5"/></svg>'
      + '<b>ZIP-Datei wählen</b><span>oder hierher ziehen, höchstens 200 MB</span></button>'
      + '<p class="hint">Legt einen neuen Trail an, immer als Entwurf. Die Trails, die schon da sind, bleiben wie sie sind.</p>'
      + '<div class="dlgfoot"><button type="button" class="btn" id="ti-close">Abbrechen</button></div>';
    $('#ti-drop').onclick = choose; $('#ti-close').onclick = d.close;
    $('#ti-drop').focus();
  };
  const failed = (message, problems) => {
    busy = false;
    body.innerHTML = '<div role="alert"><p class="dlgtext">' + esc(message) + ' Es wurde nichts gespeichert.</p>'
      + (problems && problems.length ? problemList(problems, 'error') : '') + '</div>'
      + '<div class="dlgfoot"><button type="button" class="btn" id="ti-close">Schliessen</button>'
      + '<button type="button" class="btn primary" id="ti-again" data-first>Andere Datei wählen</button></div>';
    $('#ti-close').onclick = d.close; $('#ti-again').onclick = choose; $('#ti-again').focus();
  };

  async function send(file) {
    if (file.size > 200 * 1048576) return failed('Die Datei ist zu gross: ' + megabytes(file.size) + ', es gehen höchstens 200 MB.');
    busy = true;
    body.innerHTML = '<p class="dlgtext"><b>' + esc(file.name) + '</b> · ' + megabytes(file.size) + '</p>'
      + '<div class="prog"><i id="ti-bar"></i></div><p class="hint" id="ti-state" role="status">Wird hochgeladen …</p>';
    // Asks for the password first if the login has run out, not after the upload.
    try { await api('GET', '/trails'); } catch (e) { return failed('Du bist nicht angemeldet.'); }
    const fd = new FormData(); fd.append('file', file);
    const r = await sendWithProgress('/api/at/trails/import', fd, p => {
      const bar = $('#ti-bar'); if (!bar) return;
      bar.style.width = Math.round(p * 100) + '%';
      const text = p >= 1 ? 'Wird geprüft und eingerichtet …' : 'Wird hochgeladen …', state = $('#ti-state');
      if (state.textContent !== text) state.textContent = text;
    });
    if (!r.body.success) {
      return failed(r.body.message || (r.status === 413 ? 'Die Datei ist zu gross für den Server.' : r.status ? 'Der Import hat nicht geklappt.' : 'Die Verbindung ist abgebrochen.'), r.body.problems);
    }
    busy = false;
    const j = r.body;
    localStorage.setItem('at_trail', j.id);
    await loadTrails(j.id);
    body.innerHTML = '<div role="status"><p class="dlgtext"><b>' + esc(j.name) + '</b> ist da: ' + plural(j.parts, 'Baustein', 'Bausteine')
      + (j.files ? ' und ' + plural(j.files, 'Datei', 'Dateien') : '') + '. Der Trail ist ein Entwurf. Live geht er erst, wenn du es unter „Schlüssel“ einschaltest.</p>'
      + (j.notes && j.notes.length ? '<p class="dlgtext">Dabei fiel auf:</p>' + problemList(j.notes, 'warn') : '') + '</div>'
      + '<div class="dlgfoot"><button type="button" class="btn primary" id="ti-done" data-first>Zum Trail</button></div>';
    $('#ti-done').onclick = d.close; $('#ti-done').focus();
  }
  start();
}

async function exportTrail(btn) {
  if (!TRAIL || btn.getAttribute('aria-busy') === 'true') return;
  const word = btn.querySelector('span'), label = word.textContent, name = btn.getAttribute('aria-label');
  btn.setAttribute('aria-busy', 'true'); word.textContent = 'Wird gepackt …'; btn.setAttribute('aria-label', 'Trail wird gepackt');
  const over = () => { btn.removeAttribute('aria-busy'); word.textContent = label; btn.setAttribute('aria-label', name); };
  try {
    const get = () => fetch('/api/at/trails/' + TRAIL.id + '/export', { headers: TOKEN ? { Authorization: 'Bearer ' + TOKEN } : {} });
    let r = await get();
    if (r.status === 401) { await gate(); r = await get(); }
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      const d = toolDialog('Export', '<div role="alert"><p class="dlgtext">' + esc(j.message || 'Der Export hat nicht geklappt.') + '</p>'
        + (j.problems && j.problems.length ? problemList(j.problems, 'error') : '') + '</div>'
        + '<div class="dlgfoot"><button type="button" class="btn" id="te-close">Schliessen</button></div>', { width: 520, from: btn });
      $('#te-close').onclick = d.close;
      return;
    }
    const url = URL.createObjectURL(await r.blob());
    const name = (/filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') || '') || [])[1] || 'trail.zip';
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) {
    await uiAlert('Der Export hat nicht geklappt. Bitte nochmals versuchen.');
  } finally { over(); }
}

// ── Fields ───────────────────────────────────────────────────────────────────
// Like the studio's own field(), with the label tied to its control.
function toolField(label, id, value, opts) {
  const o = opts || {}, max = (o.max ? ' maxlength="' + o.max + '"' : '') + (o.hint ? ' aria-describedby="' + id + '-h"' : '');
  value = value == null ? '' : value;
  return '<div class="fld"><label class="lab" for="' + id + '">' + esc(label) + '</label>' + (o.tip ? tipdot(o.tip) : '')
    + (o.area ? '<textarea class="ta" id="' + id + '"' + max + '>' + esc(value) + '</textarea>' : '<input class="inp" id="' + id + '" value="' + esc(value) + '"' + max + '>')
    + (o.hint ? '<p class="hint" id="' + id + '-h">' + esc(o.hint) + '</p>' : '') + '</div>';
}
const setWord = (o, l, v) => { const n = Object.assign({}, o || {}); if (String(v).trim()) n[l] = v; else delete n[l]; return n; };
const PIC_ERR = { not_a_picture: 'Das ist kein Bild, das hier geht. JPEG, PNG oder WebP nehmen.', picture_too_large: 'Das Bild ist zu gross. Es gehen höchstens 15 MB.', no_file: 'Es kam keine Datei an. Bitte nochmals versuchen.' };

// A picture of an object or in a riddle: seen small, chosen, swapped, removed.
function pictureField(id, label, tip, path, opts) {
  const o = opts || {};
  return '<div class="fld" id="' + id + '" role="group" aria-label="' + esc(label) + '"><span class="lab">' + esc(label) + '</span>' + (tip ? tipdot(tip) : '')
    + '<div class="picrow">' + (o.bare ? '' : '<span class="th"' + (path ? '' : ' data-empty') + '>' + (path ? '<img alt="" src="/uploads/' + esc(path) + '">' : '') + '</span>')
    + '<span class="picbtns"><button type="button" class="btn" data-pic="pick">' + (path ? 'Ersetzen' : 'Bild wählen') + '</button>'
    + (path ? '<button type="button" class="btn" data-pic="drop">Entfernen</button>' : '') + '</span></div>'
    + '<input type="file" hidden accept="image/png,image/jpeg,image/webp"><p class="hint err" role="alert"></p></div>';
}
function wirePicture(id, onChange) {
  const box = document.getElementById(id), inp = box.querySelector('input[type=file]'), pick = box.querySelector('[data-pic=pick]'), drop = box.querySelector('[data-pic=drop]');
  const err = t => { box.querySelector('.err').textContent = t || ''; };
  pick.onclick = () => { inp.value = ''; inp.click(); };
  if (drop) drop.onclick = () => onChange('');
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    err('');
    if (f.size > 15 * 1048576) return err(PIC_ERR.picture_too_large);
    const word = pick.textContent; pick.setAttribute('aria-busy', 'true'); pick.textContent = 'Lädt …';
    const send = () => { const fd = new FormData(); fd.append('file', f); return fetch('/api/at/picture', { method: 'POST', headers: TOKEN ? { Authorization: 'Bearer ' + TOKEN } : {}, body: fd }); };
    let j = {};
    try { let r = await send(); if (r.status === 401) { await gate(); r = await send(); } j = await r.json(); } catch (e) { j = {}; }
    if (!pick.isConnected) return;
    pick.removeAttribute('aria-busy'); pick.textContent = word;
    if (!j.path) return err(PIC_ERR[j.error] || 'Der Upload hat nicht geklappt.');
    onChange(j.path);
  };
}

// ── Texts read aloud ─────────────────────────────────────────────────────────
// Below a text: its voice, one recording for each language of the trail. The
// field draws itself, so what is being typed around it stays. `get` and `set`
// reach the voices where they live: with the part, in its riddle, in a letter.
const SOUND_ERR = { not_a_sound: 'Das ist keine Aufnahme, die auf jedem Handy läuft. MP3, M4A, AAC oder WAV nehmen.', sound_too_large: 'Die Aufnahme ist zu gross. Es gehen höchstens 20 MB.', no_file: PIC_ERR.no_file };
const VOICE_ICON = { play: 'M8 5.5v13L18.5 12z', stop: 'M7.5 6h3v12h-3zM13.5 6h3v12h-3z', add: 'M12 5.5v13M5.5 12h13' };
const clock = s => Math.floor(Math.round(s) / 60) + ':' + String(Math.round(s) % 60).padStart(2, '0');
const voiceField = (id, label) => '<div class="fld voicefld" id="' + id + '" role="group" aria-label="' + esc(label) + '"></div>';
const ear = new Audio(); let hearing = null;       // one recording at a time, whichever field it belongs to
// The word that the last one stopped can arrive when the next one already plays,
// here or through another engine (`at` is its button then).
for (const e of ['timeupdate', 'pause', 'ended']) ear.addEventListener(e, () => { if (hearing && !hearing.at && (e === 'timeupdate' || ear.paused)) hearing(e); });
function quietNow() { if (hearing) { ear.pause(); hearing('pause'); } }
const earIcon = k => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + VOICE_ICON[k] + '"/></svg>';
// How long a recording is. Asked once, and then the browser may let go of it.
const lasts = new Map();
function lengthOf(path) {
  if (!lasts.has(path)) {
    const p = new Promise((yes, no) => {
      const a = document.createElement('audio'), end = f => { const s = a.duration; a.onloadedmetadata = a.onerror = null; a.remove(); a.removeAttribute('src'); a.load(); f(s); };
      a.preload = 'metadata'; a.onloadedmetadata = () => end(yes); a.onerror = () => end(no); a.src = '/uploads/' + path; document.body.append(a);
    });
    lasts.set(path, p); p.catch(() => lasts.delete(path));
  }
  return lasts.get(path);
}
// A button that plays a recording. It says how long that is, and while it plays,
// how far it is. `volume` is asked when it starts.
function earButton(play, path, name, err, volume) {
  play.innerHTML = earIcon('play') + '<span class="vt"></span>'; play.setAttribute('aria-label', name + ' anhören');
  const t = play.querySelector('.vt'), src = '/uploads/' + path; let all = '';
  lengthOf(path).then(s => { all = clock(s); if (!t.textContent) t.textContent = all; }, () => {});
  const show = on => { play.querySelector('svg').outerHTML = earIcon(on ? 'stop' : 'play'); play.setAttribute('aria-label', play.getAttribute('aria-label').replace(/ (anhören|anhalten)$/, on ? ' anhalten' : ' anhören')); if (!on) t.textContent = all; };
  // A button that is gone falls silent.
  const mine = e => { if (e !== 'timeupdate') { hearing = null; show(false); } else if (!play.isConnected) quietNow(); else if (!ear.paused) t.textContent = clock(Math.floor(ear.currentTime)); };
  play.onclick = () => {
    if (hearing === mine) return ear.pause();
    quietNow();
    ear.src = src; ear.volume = volume ? volume() : 1; hearing = mine; show(true);
    ear.play().catch(e => { if (hearing !== mine || e.name === 'AbortError') return; mine('pause'); err('Die Aufnahme lässt sich nicht abspielen.'); });
  };
}
function wireVoice(id, get, set) {
  const box = document.getElementById(id); let wide = false;
  const draw = focus => {
    const v = get() || {}, all = [...new Set([...langsOf(), ...Object.keys(v)])], one = all.length < 2, open = wide || Object.keys(v).length;
    box.innerHTML = (open ? '<span class="lab">Stimme</span>' + tipdot('voice') + '<ul class="voices">' + all.map(l => '<li data-voice="' + l + '">' + (one ? '' : '<span class="vl">' + LANG_NAME[l] + '</span>')
        + (v[l] ? '<button type="button" class="vplay" data-v="play"></button><button type="button" class="btn" data-v="pick" aria-label="' + LANG_NAME[l] + ' ersetzen">Ersetzen</button>'
            + '<button type="button" class="x" data-v="drop" aria-label="' + LANG_NAME[l] + ' löschen" title="Löschen">' + glyph('del') + '</button>'
          : '<button type="button" class="btn" data-v="pick" aria-label="Aufnahme wählen, ' + LANG_NAME[l] + '">Aufnahme wählen</button>') + '</li>').join('') + '</ul>'
      : '<button type="button" class="addvoice" data-v="add">' + earIcon('add') + 'Stimme hinzufügen</button>' + tipdot('voice'))
      + '<input type="file" hidden accept=".mp3,.m4a,.aac,.wav,audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/wav" aria-label="Aufnahme"><p class="hint err" role="alert"></p>';
    const inp = box.querySelector('input'), err = t => { box.querySelector('.err').textContent = t || ''; }; let to = '';
    const pick = l => { to = l; inp.value = ''; inp.click(); };
    const add = box.querySelector('[data-v=add]');
    if (add) add.onclick = () => { if (one) return pick(all[0]); wide = true; draw('[data-v=pick]'); };
    inp.onchange = () => { if (inp.files[0]) send(to, inp.files[0]); };
    const send = async (l, f) => {
      err(''); if (f.size > 20 * 1048576) return err(SOUND_ERR.sound_too_large);
      const b = add || box.querySelector('[data-voice="' + l + '"] [data-v=pick]'), word = b.innerHTML; quietNow();
      b.setAttribute('aria-busy', 'true'); b.textContent = 'Lädt …';
      const go = () => { const fd = new FormData(); fd.append('file', f); return sendWithProgress('/api/at/sound', fd, p => { if (p < 1) b.textContent = 'Lädt … ' + Math.round(p * 100) + ' %'; }); };
      let r = await go(); if (r.status === 401) try { await gate(); r = await go(); } catch (e) { /* nobody logged in */ }
      if (!b.isConnected) return;
      b.removeAttribute('aria-busy'); b.innerHTML = word;
      if (!r.body.path) return err(SOUND_ERR[r.body.error] || (r.status === 413 ? SOUND_ERR.sound_too_large : 'Der Upload hat nicht geklappt.'));
      await put({ ...(get() || {}), [l]: r.body.path }, '[data-voice="' + l + '"] [data-v=play]');
    };
    const put = async (next, then) => { const ok = await set(next); if (!box.isConnected) return; draw(then); if (ok === false) box.querySelector('.err').textContent = 'Das liess sich nicht speichern.'; };
    box.querySelectorAll('li').forEach(li => {
      const l = li.dataset.voice, play = li.querySelector('[data-v=play]'), drop = li.querySelector('[data-v=drop]');
      li.querySelector('[data-v=pick]').onclick = () => pick(l);
      if (!play) return;
      earButton(play, v[l], LANG_NAME[l], err);
      drop.onclick = async () => {
        if (!await uiConfirm('Die Stimme auf ' + LANG_NAME[l] + ' löschen?', { ok: 'Löschen' })) return;
        quietNow(); const next = { ...get() }; delete next[l]; if (!Object.keys(next).length) wide = false;
        put(next, Object.keys(next).length ? '[data-voice="' + l + '"] [data-v=pick]' : '[data-v=add]');
      };
    });
    const e = focus && box.querySelector(focus); if (e) e.focus();
  };
  draw();
}
// The voices of a part are saved at once, by themselves.
const partVoice = (n, k) => [() => (n.voice || {})[k], async v => {
  const all = { ...(n.voice || {}) }; if (Object.keys(v).length) all[k] = v; else delete all[k];
  n.voice = Object.keys(all).length ? all : null;
  const r = await api('PUT', '/nodes/' + n.id, { voice: n.voice }); runCheck();
  return !!(r && r.success);
}];
// The ones in a riddle go with the riddle.
const riddleVoice = (n, o, k) => [() => o[k], v => { if (Object.keys(v).length) o[k] = v; else delete o[k]; keepRiddle(n); }];

// ── Who sees a find ──────────────────────────────────────────────────────────
// Every phone, or one half of the team's phones. Every kind of find has it.
const SEEN = [['', 'Alle', 'Jedes Handy des Teams.'],
  ['1', '1. Handy', 'Das erste Handy des Teams, bei mehreren auch das dritte und fünfte.'],
  ['2', '2. Handy', 'Das zweite Handy des Teams, bei mehreren auch das vierte und sechste.']];
const seenOf = x => String(((x && x.appear_when) || {}).phone || '');
const seenHint = v => SEEN.find(s => s[0] === v)[2];
// And in a trail with more than one language: every phone, or those that read
// this one. The first language stands in where another has no find of its own.
const LANG_NAME = { de: 'Deutsch', en: 'Englisch', fr: 'Französisch', it: 'Italienisch', es: 'Spanisch' };
const langsOf = () => (TRAIL && TRAIL.langs) || [];
const tongueOf = x => ((x && x.appear_when) || {}).lang || '';
const tongueHint = v => !v ? 'Jedes Handy, egal in welcher Sprache.' : v === L1() ? 'Handys auf ' + LANG_NAME[v] + '. Und jedes andere, für dessen Sprache dieser Baustein kein eigenes Fundstück hat.' : 'Nur Handys auf ' + LANG_NAME[v] + '.';
const tongueField = cur => { const v = tongueOf(cur), list = langsOf(); if (list.length < 2 && !v) return '';
  return '<div class="fld" role="group" aria-label="In welcher Sprache"><span class="lab">In welcher Sprache</span>' + tipdot('find-lang') + '<div class="seg wide tongues">'
    + ['', ...new Set([...list, v].filter(Boolean))].map(l => '<button type="button" data-tongue="' + l + '" aria-pressed="' + (l === v) + '">' + (l ? LANG_NAME[l] : 'Alle') + '</button>').join('') + '</div><p class="hint" id="ff-tongue-h">' + esc(tongueHint(v)) + '</p></div>'; };
const seenField = cur => '<div class="fld" role="group" aria-label="Wer sieht es"><span class="lab">Wer sieht es</span>' + tipdot('who-sees') + '<div class="seg wide">'
  + SEEN.map(([v, t]) => '<button type="button" data-seen="' + v + '" aria-pressed="' + (seenOf(cur) === v) + '">' + t + '</button>').join('') + '</div><p class="hint" id="ff-seen-h">' + esc(seenHint(seenOf(cur))) + '</p></div>' + tongueField(cur);
const wireSeen = box => [['seen', seenHint], ['tongue', tongueHint]].forEach(([k, hint]) => { const all = box.querySelectorAll('[data-' + k + ']'); all.forEach(b => { b.onclick = () => {
  all.forEach(x => x.setAttribute('aria-pressed', String(x === b))); $('#ff-' + k + '-h').textContent = hint(b.dataset[k]); }; }); });
const readSeen = box => { const on = k => box.querySelector('[data-' + k + '][aria-pressed=true]'), b = on('seen'), t = on('tongue');
  return { phone: (b && Number(b.dataset.seen)) || null, ...(t ? { lang: t.dataset.tongue || null } : {}) }; };
// What the list of finds says about it.
const seenLine = x => { const p = seenOf(x), l = tongueOf(x); return p && l ? 'Nur auf dem ' + p + '. Handy, auf ' + LANG_NAME[l] : p ? 'Nur auf dem ' + p + '. Handy' : l ? 'Nur auf ' + LANG_NAME[l] : ''; };

// ── What a team keeps ────────────────────────────────────────────────────────
// Every object of the trail, once, with the part it comes from.
const trailThings = () => { const seen = new Map(); for (const n of NODES) if (n.gives && !seen.has(n.gives.id)) seen.set(n.gives.id, { gives: n.gives, node: n }); return [...seen.values()]; };
// Names become ids nobody has to see. "s1" and the like belong to places.
function thingId(name) {
  const ids = new Set(NODES.map(n => n.gives && n.gives.id));
  let base = String(name || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20).replace(/-+$/, '');
  if (!base || /^s\d*$/.test(base)) base = 'ding' + (base ? '-' + base : '');
  let id = base, i = 2; while (ids.has(id)) id = base + '-' + i++;
  return id;
}
function keepBox(box, n, l) {
  const others = trailThings().filter(t => t.node !== n);
  const save = async gives => { await api('PUT', '/nodes/' + n.id, { gives }); await openTrail(TRAIL.id); };
  const g = n.gives;
  const row = () => {
    box._save = null;
    box.innerHTML = '<div class="fld" role="group" aria-label="Nimmt das Team mit"><span class="lab">Nimmt das Team mit</span>' + tipdot('gives')
      + (g ? '<div class="keeprow"><span class="th">' + (g.image ? '<img alt="" src="/uploads/' + esc(g.image) + '">' : KEY_SVG) + '</span><span class="c"><b>' + esc(tx(g.name, l) || 'Ohne Namen') + '</b><span class="hint">' + esc(tx(g.text, l) || 'Kein Text') + '</span></span>'
          + '<button type="button" class="x" id="gv-edit" aria-label="Gegenstand bearbeiten" title="Bearbeiten"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg></button>'
          + '<button type="button" class="x" id="gv-del" aria-label="Gegenstand löschen" title="Löschen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>'
        : '<button type="button" class="btn wide" id="gv-new">Gegenstand anlegen</button><p class="hint">Zum Beispiel ein Schlüssel für ein späteres Schloss. Das Team trägt ihn von hier an bei sich.</p>') + '</div>';
    if ($('#gv-new')) $('#gv-new').onclick = () => form({ name: {}, text: {}, image: '' });
    if ($('#gv-edit')) $('#gv-edit').onclick = () => form(JSON.parse(JSON.stringify(g)));
    if ($('#gv-del')) $('#gv-del').onclick = async () => {
      const used = NODES.filter(x => x.riddle && x.riddle.form === 'match' && x.riddle.slots.some(s => s.item === g.id)).map(x => '„' + (tx(x.title) || 'Ohne Titel') + '“');
      if (await uiConfirm(used.length ? 'Diesen Gegenstand löschen? Er wird noch gebraucht: ' + used.join(', ') + '.' : 'Diesen Gegenstand löschen?', { ok: 'Löschen' })) save(null);
    };
  };
  // Typed words live in the draft, so choosing a picture does not lose them.
  const form = d => {
    d.name = d.name || {}; d.text = d.text || {};
    const keep = () => { d.name = setWord(d.name, l, $('#gv-name').value); d.text = setWord(d.text, l, $('#gv-text').value); };
    box.innerHTML = '<div class="findform" role="group" aria-label="Gegenstand"><b>' + (g ? 'Bearbeiten: ' : '') + 'Gegenstand</b>'
      + (!g && others.length ? '<div class="fld"><label class="lab" for="gv-same">Woher</label>' + tipdot('gives-same') + '<select class="sel" id="gv-same"><option value="">Neuer Gegenstand</option>'
          + others.map(t => '<option value="' + esc(t.gives.id) + '"' + (d.id === t.gives.id ? ' selected' : '') + '>Derselbe wie bei „' + esc(tx(t.node.title) || 'Ohne Titel') + '“: ' + esc(tx(t.gives.name, l) || t.gives.id) + '</option>').join('') + '</select></div>' : '')
      + toolField('Name · ' + l, 'gv-name', d.name[l], { tip: 'gives-name', max: 60 })
      + toolField('Text · ' + l, 'gv-text', d.text[l], { tip: 'gives-text', max: 800, area: true })
      + pictureField('gv-pic', 'Bild', 'gives-image', d.image)
      + '<div class="row2"><button type="button" class="btn primary" id="gv-save">Speichern</button><button type="button" class="btn" id="gv-cancel">Abbrechen</button></div><p class="hint err" id="gv-err" role="alert"></p></div>';
    wirePicture('gv-pic', p => { keep(); d.image = p; form(d); $('#gv-pic [data-pic=pick]').focus(); });
    if ($('#gv-same')) $('#gv-same').onchange = e => {
      const t = others.find(x => x.gives.id === e.target.value);
      form(t ? JSON.parse(JSON.stringify(t.gives)) : { name: {}, text: {}, image: '' }); $('#gv-same').focus();
    };
    $('#gv-cancel').onclick = () => { row(); const b = $('#gv-new') || $('#gv-edit'); if (b) b.focus(); };
    // The object as it stands, or false after saying what is missing.
    const ready = () => {
      keep();
      if (!Object.keys(d.name).length) { $('#gv-err').textContent = 'Der Gegenstand braucht einen Namen.'; $('#gv-name').focus(); return false; }
      if (!d.id) d.id = thingId(d.name[l] || Object.values(d.name)[0]);
      return d;
    };
    $('#gv-save').onclick = () => { const o = ready(); if (o) save(o); };
    // The inspector's own button saves it too. A form nobody wrote in is no object.
    box._save = () => { keep(); return g || Object.keys(d.name).length || Object.keys(d.text).length || d.image ? ready() : undefined; };
    $('#gv-name').focus();
  };
  row();
}
const KEY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="4"/><path d="M12 11v10M12 17h4M12 20.5h3"/></svg>';

// ── Riddles that are not typed ───────────────────────────────────────────────
// What is changed here is saved by itself a moment later: these riddles are
// built up over many small moves, and none of them should get lost.
const RIDDLE_KINDS = [['text', 'Antwort'], ['questions', 'Fragen'], ['match', 'Zuordnen'], ['vote', 'Abstimmung']];
const RIDDLE_TAG = { match: 'Zuordnen', questions: 'Fragen', vote: 'Abstimmung' };
let riddleT = 0, riddleN = null;
async function saveRiddle() {
  clearTimeout(riddleT); const n = riddleN; if (!n) return;
  riddleN = null;
  const r = await AiPage.put('/nodes/' + n.id, { riddle: n.riddle }, n.ai_at, '„' + (tx(n.title) || 'Ohne Titel') + '“'), note = $('#rd-note');
  if (r && r.success) n.ai_at = r.ai_at;
  if (note) note.textContent = r && r.success ? 'Gespeichert' : r && r.error === 'ai_changed' ? 'Nicht gespeichert' : 'Das liess sich nicht speichern.';
  runCheck();
}
function keepRiddle(n) { if (riddleN && riddleN !== n) saveRiddle(); riddleN = n; clearTimeout(riddleT); riddleT = setTimeout(saveRiddle, 600); const note = $('#rd-note'); if (note) note.textContent = ''; }

// ── An answer that is typed ──────────────────────────────────────────────────
// What counts, how strictly it is compared, and a field that tells at once
// whether an answer would pass, before a team finds out at the spot.
const MATCH_KINDS = [['exact', 'Genau so', 'Buchstabe für Buchstabe. Richtig, wenn die Schreibweise selbst zum Rätsel gehört.'],
  ['spelling', 'Schreibweise egal', 'Akzente, Umlaute, Leerzeichen, Satzzeichen und ein Artikel am Anfang spielen keine Rolle.'],
  ['typos', 'Auch kleine Tippfehler', 'Die Schreibweise ist egal, und ab 5 Buchstaben geht ein Tippfehler durch, ab 9 zwei. Zahlen müssen immer genau stimmen.']];
const TRY_ICON = { right: 'M5 12.5l4.5 4.5L19 7.5', close: 'M4 14c2.5-4 5.5-4 8-2s5.5 2 8-2', wrong: 'M6 6l12 12M18 6L6 18' };
let tried = { node: 0, text: '' };        // stays when the panel is drawn anew after saving
// What the fields say, saved or not.
function readAnswer(n, l) {
  const match = $('#f-match [aria-pressed=true]').dataset.match;
  return { answers: Object.assign({}, n.answers || {}, { [l]: $('#f-answers').value.split(',').map(s => s.trim()).filter(Boolean) }),
    answer_match: match, answer_case_sensitive: match === 'exact' && $('#f-case').classList.contains('on') ? 1 : 0 };
}
function answerFields(p, n, l) {
  const list = (n.answers && n.answers[l]) || [], caps = !!n.answer_case_sensitive, match = caps ? 'exact' : n.answer_match || 'exact';
  if (tried.node !== n.id) tried = { node: n.id, text: '' };
  p.innerHTML = toolField('Akzeptierte Antworten · ' + l, 'f-answers', Array.isArray(list) ? list.join(', ') : String(list || ''), { tip: 'answers', hint: 'Mehrere mit Komma trennen. Es zählt immer die ganze Antwort, nie ein Teil davon.' })
    + '<div class="fld" role="group" aria-label="Wie genau es stimmen muss"><span class="lab">Wie genau es stimmen muss</span>' + tipdot('match')
    + '<div class="seg wide three" id="f-match">' + MATCH_KINDS.map(([k, t]) => '<button type="button" data-match="' + k + '" aria-pressed="' + (k === match) + '">' + t + '</button>').join('') + '</div><p class="hint" id="f-match-h"></p></div>'
    + '<div class="sw" style="margin-bottom:8px"><span class="txt"><b>Gross- und Kleinschreibung beachten</b><span class="hint seen">Aus lassen, ausser sie ist Teil des Rätsels</span></span>'
    + '<button type="button" class="tog' + (caps ? ' on' : '') + '" id="f-case" role="switch" aria-checked="' + caps + '" aria-label="Gross- und Kleinschreibung beachten"></button></div>'
    + toolField('Eine Antwort ausprobieren', 'f-try', tried.text, { tip: 'try' }).replace('</div>', '<p class="tryout" id="f-try-out" role="status"></p></div>')
    + toolField('Punkte', 'f-points', n.points || 0, { tip: 'points' });
  const out = $('#f-try-out'), inp = $('#f-try'), sw = $('#f-case'); let turn = 0, soon = 0;
  const say = (r, t) => { if (r) out.dataset.r = r; else delete out.dataset.r; out.innerHTML = r ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + TRY_ICON[r] + '"/></svg><span>' + esc(t) + '</span>' : ''; };
  const look = async () => {
    const text = inp.value.trim(), mine = ++turn; if (!text) return say('');
    const now = readAnswer(n, l), r = await api('POST', '/nodes/' + n.id + '/try', Object.assign({ answer: text }, now)).catch(() => ({}));
    if (mine !== turn || !out.isConnected) return;
    const as = r.as && r.as !== text ? ' Gilt als „' + r.as + '“.' : '';
    if (r.result === 'right') return say('right', 'Geht durch' + (r.slips ? ', mit ' + (r.slips > 1 ? 'zwei Tippfehlern' : 'einem Tippfehler') : '') + '.' + as);
    if (r.result === 'post_code') return say('right', 'Geht durch. Das ist der Posten-Code.');
    if (r.result === 'close') return say('close', 'Geht nicht durch, liegt aber nah bei „' + r.as + '“. Das Team liest: „Fast. Schaut nochmals auf die Schreibweise.“');
    if (r.result === 'wrong') return say('wrong', 'Geht nicht durch.' + (Object.values(now.answers).some(a => a.length) ? '' : ' Es ist noch keine Antwort hinterlegt.'));
    say('');
  };
  const later = () => { clearTimeout(soon); soon = setTimeout(look, 250); };
  const strict = () => { const k = $('#f-match [aria-pressed=true]').dataset.match; $('#f-match-h').textContent = MATCH_KINDS.find(m => m[0] === k)[2]; sw.closest('.sw').hidden = k !== 'exact'; };
  p.querySelectorAll('[data-match]').forEach(b => b.onclick = () => { p.querySelectorAll('[data-match]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); strict(); look(); });
  sw.onclick = () => { sw.setAttribute('aria-checked', String(sw.classList.toggle('on'))); look(); };
  inp.autocomplete = 'off'; inp.spellcheck = false; inp.placeholder = 'So, wie ein Team sie eintippen könnte';
  inp.oninput = () => { tried.text = inp.value; later(); }; $('#f-answers').oninput = later;
  strict(); look();
}

// The tab: which kind, and below it that kind's own fields.
function riddleTab(p, n, l, typed) {
  const form = n.riddle ? n.riddle.form : 'text';
  p.innerHTML = '<div class="fld" role="group" aria-label="Art des Rätsels"><span class="lab">Art des Rätsels</span>' + tipdot('riddle-form')
    + '<div class="seg wide two">' + RIDDLE_KINDS.map(([k, t]) => '<button type="button" data-form="' + k + '" aria-pressed="' + (k === form) + '">' + t + '</button>').join('') + '</div></div><div id="rd"></div>';
  p.querySelectorAll('[data-form]').forEach(b => b.onclick = async () => {
    const to = b.dataset.form; if (to === form) return;
    const filled = n.riddle && Object.values(n.riddle).some(v => Array.isArray(v) && v.length);
    if (filled && !await uiConfirm('Die Art des Rätsels ändern? Was hier eingerichtet ist, geht dabei verloren.', { ok: 'Ändern' })) return;
    clearTimeout(riddleT); riddleN = null;
    n.riddle = to === 'text' ? null : riddleForms[to].empty();
    // A riddle of its own shows up only where the team has to answer.
    const patch = Object.assign({ riddle: n.riddle }, to === 'text' ? {} : { trigger_kind: 'answer' });
    await api('PUT', '/nodes/' + n.id, patch); Object.assign(n, patch);
    render(); runCheck();
    const on = $('#panel [data-form="' + to + '"]'); if (on) on.focus();
  });
  if (form === 'text') return typed($('#rd'));
  if (!riddleForms[form]) { $('#rd').innerHTML = '<p class="hint">Dieses Rätsel kam mit einer Trail-Datei. Bearbeiten lässt es sich hier noch nicht.</p>'; return; }
  $('#rd').innerHTML = '<div id="rd-in"></div>' + toolField('Punkte', 'f-points', n.points || 0, { tip: 'points' }) + '<p class="hint" id="rd-note" role="status"></p>';
  riddleForms[form].edit($('#rd-in'), n, l);
}

const ARROW = { up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', del: 'M6 6l12 12M18 6L6 18', ok: 'M6 12.5l4 4 8-9' };
const glyph = k => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ARROW[k] + '"/></svg>';

const riddleForms = {
  // A verdict: a question without a right answer, and two to four ways to see it.
  vote: {
    empty: () => ({ form: 'vote', question: {}, options: [{ id: 'a1', label: {}, text: {} }, { id: 'a2', label: {}, text: {} }] }),
    edit(box, n, l) {
      const r = n.riddle, again = focus => { this.edit(box, n, l); const e = focus && box.querySelector(focus); if (e) e.focus(); };
      const nameOf = (o, i) => tx(o.label, l) || 'Antwort ' + (i + 1);
      box.innerHTML = toolField('Frage · ' + l, 'vt-q', (r.question || {})[l], { max: 400, tip: 'vote-q' })
        + '<div class="fld" role="group" aria-label="Antworten"><span class="lab">Antworten</span>' + tipdot('vote-options')
        + r.options.map((o, i) => '<div class="rung slotrow" role="group" aria-label="Antwort ' + (i + 1) + '"><span class="n" aria-hidden="true">' + (i + 1) + '</span><span class="c">'
            + toolField('Titel · ' + l, 'vt-l' + i, (o.label || {})[l], { max: 80 }) + toolField('Ein Satz dazu · ' + l, 'vt-t' + i, (o.text || {})[l], { max: 600, area: true }) + '</span>'
            + (r.options.length > 2 ? '<button type="button" class="x" data-drop="' + i + '" aria-label="Antwort ' + (i + 1) + ' löschen" title="Löschen">' + glyph('del') + '</button>' : '') + '</div>').join('')
        + (r.options.length < 4 ? '<button type="button" class="btn wide" id="vt-add">Antwort hinzufügen</button>' : '<p class="hint">Mehr als vier gehen nicht.</p>') + '</div>'
        + '<div class="fld" role="group" aria-label="Bisherige Stimmen"><span class="lab">Bisherige Stimmen</span>' + tipdot('vote-count') + '<div id="vt-votes" aria-live="polite" tabindex="-1"></div></div>';

      $('#vt-q').oninput = e => { r.question = setWord(r.question, l, e.target.value); keepRiddle(n); };
      r.options.forEach((o, i) => {
        $('#vt-l' + i).oninput = e => { o.label = setWord(o.label, l, e.target.value); keepRiddle(n); };
        $('#vt-t' + i).oninput = e => { o.text = setWord(o.text, l, e.target.value); keepRiddle(n); };
      });
      if ($('#vt-add')) $('#vt-add').onclick = () => { let i = 1; while (r.options.some(o => o.id === 'a' + i)) i++; r.options.push({ id: 'a' + i, label: {}, text: {} }); keepRiddle(n); again('#vt-l' + (r.options.length - 1)); };
      box.querySelectorAll('[data-drop]').forEach(b => b.onclick = async () => {
        const i = Number(b.dataset.drop), o = r.options[i];
        if ((Object.keys(o.label || {}).length || Object.keys(o.text || {}).length) && !await uiConfirm('„' + nameOf(o, i) + '“ löschen? Stimmen dafür zählen dann nicht mehr.', { ok: 'Löschen' })) return;
        r.options.splice(i, 1); keepRiddle(n); again('#vt-add');
      });

      // How the teams have voted so far.
      const count = v => {
        const at = $('#vt-votes'); if (!at) return;
        const all = r.options.map((o, i) => ({ name: nameOf(o, i), n: v[o.id] || 0 })), sum = all.reduce((s, o) => s + o.n, 0);
        at.innerHTML = !sum ? '<p class="hint" style="margin:0">Noch hat kein Team abgestimmt.</p>'
          : '<ul class="votes">' + all.map(o => '<li style="--v:' + Math.round(o.n * 100 / sum) + '"><span>' + esc(o.name) + '</span><b>' + o.n + '</b><i aria-hidden="true"></i></li>').join('') + '</ul><button type="button" class="btn wide" id="vt-zero">Von vorn zählen</button>';
        if (sum) $('#vt-zero').onclick = async () => {
          if (!await uiConfirm(plural(sum, 'Stimme', 'Stimmen') + ' löschen und von vorn zählen?', { ok: 'Löschen' })) return;
          await api('DELETE', '/nodes/' + n.id + '/votes'); count({}); $('#vt-votes').focus();
        };
      };
      api('GET', '/nodes/' + n.id + '/votes').then(j => count((j && j.votes) || {}));
    },
  },

  // A talk with a figure, or a plain question with choices. Both lists are there
  // to be read; one row at a time opens to be written in.
  questions: {
    empty: () => ({ form: 'questions', who: {}, portrait: '', opening: {}, limit: 3, items: [], choices: [] }),
    open: '',
    edit(box, n, l) {
      const r = n.riddle, me = this;
      const again = focus => { me.edit(box, n, l); const e = focus && box.querySelector(focus); if (e) e.focus(); };
      const LISTS = {
        items: { one: 'Frage', add: 'Frage hinzufügen', max: 12, id: 'f', make: id => ({ id, q: {}, a: {}, lie: false }), head: x => x.q, sub: x => x.a, none: 'Noch keine Antwort', mark: 'lie' },
        choices: { one: 'Auswahl', add: 'Auswahl hinzufügen', max: 8, id: 'w', make: id => ({ id, label: {}, image: '', right: false, reply: {} }), head: x => x.label, sub: x => x.reply, none: 'Keine Reaktion', mark: 'right' },
      };
      const key = (list, i) => n.id + ':' + list + ':' + i;
      const nameOf = (list, x, i) => tx(LISTS[list].head(x), l) || LISTS[list].one + ' ' + (i + 1);
      const shut = (list, x, i) => '<div class="trow">'
        + (list === 'choices' ? '<button type="button" class="okdot" data-right="' + i + '" aria-pressed="' + !!x.right + '" aria-label="' + esc('Richtig: ' + nameOf(list, x, i)) + '" title="' + (x.right ? 'Ist richtig' : 'Als richtig markieren') + '">' + glyph('ok') + '</button>' : '<span class="n" aria-hidden="true">' + (i + 1) + '</span>')
        + '<button type="button" class="trowin" data-open="' + list + ':' + i + '" aria-expanded="false">' + (x.image ? '<img alt="" src="/uploads/' + esc(x.image) + '">' : '')
        + '<span class="c"><b' + (tx(LISTS[list].head(x), l) ? '' : ' class="mut"') + '>' + esc(nameOf(list, x, i)) + '</b><span>' + esc(tx(LISTS[list].sub(x), l) || LISTS[list].none) + '</span></span>' + (x.lie ? '<i class="mark">Lüge</i>' : '') + '</button></div>';
      const wide = (list, x, i) => '<div class="trow open" role="group" aria-label="' + LISTS[list].one + ' ' + (i + 1) + '">'
        + (list === 'items'
          ? toolField('Frage ' + (i + 1) + ' · ' + l, 'tk-head', (x.q || {})[l], { max: 240, tip: 'talk-q' }) + toolField('Antwort · ' + l, 'tk-sub', (x.a || {})[l], { max: 1500, area: true, tip: 'talk-a' }) + voiceField('tk-voice', 'Stimme zur Antwort')
          : toolField('Auswahl ' + (i + 1) + ' · ' + l, 'tk-head', (x.label || {})[l], { max: 200, tip: 'talk-label' }) + pictureField('tk-pic', 'Bild', 'talk-image', x.image) + toolField('Reaktion · ' + l, 'tk-sub', (x.reply || {})[l], { max: 1500, area: true, tip: 'talk-reply' }) + voiceField('tk-voice', 'Stimme zur Reaktion'))
        + '<div class="tickline"><label><input type="checkbox" id="tk-mark"' + (x[LISTS[list].mark] ? ' checked' : '') + '>' + (list === 'items' ? 'Hier lügt die Figur' : 'Das ist richtig') + '</label>' + tipdot(list === 'items' ? 'talk-lie' : 'talk-right') + '</div>'
        + '<div class="trowtools"><button type="button" class="x" data-move="-1" aria-label="Nach oben" title="Nach oben"' + (i ? '' : ' disabled') + '>' + glyph('up') + '</button>'
        + '<button type="button" class="x" data-move="1" aria-label="Nach unten" title="Nach unten"' + (i < r[list].length - 1 ? '' : ' disabled') + '>' + glyph('down') + '</button>'
        + '<button type="button" class="x" data-del aria-label="' + LISTS[list].one + ' löschen" title="Löschen">' + glyph('del') + '</button><button type="button" class="btn" data-shut>Fertig</button></div></div>';
      const rows = list => r[list].map((x, i) => (me.open === key(list, i) ? wide : shut)(list, x, i)).join('')
        + (r[list].length < LISTS[list].max ? '<button type="button" class="btn wide" data-add="' + list + '">' + LISTS[list].add + '</button>' : '<p class="hint">Mehr als ' + LISTS[list].max + ' gehen nicht.</p>');
      const room = () => r.limit >= r.items.length ? 'Es gibt ' + r.items.length + '. Das Team darf alle stellen.' : 'von ' + r.items.length + '. Das Team muss wählen.';

      box.innerHTML = '<div class="fld" role="group" aria-label="Wer spricht"><span class="lab">Wer spricht</span>' + tipdot('talk-who')
        + '<div class="whorow">' + pictureField('tk-face', 'Bild der Figur', '', r.portrait) + toolField('Name · ' + l, 'tk-who', (r.who || {})[l], { max: 60 }) + '</div></div>'
        + toolField('Erster Satz · ' + l, 'tk-opening', (r.opening || {})[l], { max: 1500, area: true, tip: 'talk-opening' }) + voiceField('tk-first', 'Stimme zum ersten Satz')
        + '<div class="fld" role="group" aria-label="Fragen an die Figur"><span class="lab">Fragen an die Figur</span>' + tipdot('talk-items') + rows('items') + '</div>'
        + (r.items.length ? '<div class="fld"><label class="lab" for="tk-limit">So viele darf das Team stellen</label>' + tipdot('talk-limit') + '<div class="numrow"><input class="inp" type="number" id="tk-limit" min="1" max="12" inputmode="numeric" value="' + r.limit + '" aria-describedby="tk-room"><span class="hint" id="tk-room">' + room() + '</span></div></div>' : '')
        + '<div class="fld" role="group" aria-label="Entscheidung"><span class="lab">Entscheidung</span>' + tipdot('talk-choices')
        + (r.choices.length && !r.choices.some(c => c.right) ? '<p class="hint warn">Noch ist nichts als richtig markiert.</p>' : '') + rows('choices') + '</div>';

      wirePicture('tk-face', p => { r.portrait = p; keepRiddle(n); again('#tk-face [data-pic=pick]'); });
      $('#tk-who').oninput = e => { r.who = setWord(r.who, l, e.target.value); keepRiddle(n); };
      $('#tk-opening').oninput = e => { r.opening = setWord(r.opening, l, e.target.value); keepRiddle(n); };
      wireVoice('tk-first', ...riddleVoice(n, r, 'opening_voice'));
      const lim = $('#tk-limit'); if (lim) lim.oninput = () => { const v = Math.round(Number(lim.value)); if (!(v >= 1 && v <= 12)) return; r.limit = v; $('#tk-room').textContent = room(); keepRiddle(n); };
      if (lim) lim.onchange = () => { lim.value = r.limit; };
      box.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { const [list, i] = b.dataset.open.split(':'); me.open = key(list, i); again('#tk-head'); });
      box.querySelectorAll('[data-right]').forEach(b => b.onclick = () => { const c = r.choices[Number(b.dataset.right)]; c.right = !c.right; keepRiddle(n); again('[data-right="' + b.dataset.right + '"]'); });
      box.querySelectorAll('[data-add]').forEach(b => b.onclick = () => {
        const list = b.dataset.add, L = LISTS[list]; let i = 1; while (r[list].some(x => x.id === L.id + i)) i++;
        r[list].push(L.make(L.id + i)); me.open = key(list, r[list].length - 1); keepRiddle(n); again('#tk-head');
      });

      // The row that is open.
      const row = box.querySelector('.trow.open'); if (!row) return;
      const [, list, at] = me.open.split(':'), i = Number(at), x = r[list][i], L = LISTS[list], put = (o, v) => setWord(o, l, v);
      $('#tk-head').oninput = e => { if (list === 'items') x.q = put(x.q, e.target.value); else x.label = put(x.label, e.target.value); keepRiddle(n); };
      $('#tk-sub').oninput = e => { if (list === 'items') x.a = put(x.a, e.target.value); else x.reply = put(x.reply, e.target.value); keepRiddle(n); };
      $('#tk-mark').onchange = e => { x[L.mark] = e.target.checked; keepRiddle(n); again('#tk-mark'); };
      wireVoice('tk-voice', ...riddleVoice(n, x, list === 'items' ? 'a_voice' : 'reply_voice'));
      if ($('#tk-pic')) wirePicture('tk-pic', p => { x.image = p; keepRiddle(n); again('#tk-pic [data-pic=pick]'); });
      const close = () => { me.open = ''; again('[data-open="' + list + ':' + i + '"]'); };
      row.querySelector('[data-shut]').onclick = close;
      row.onkeydown = e => { if (e.defaultPrevented) return; if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === 'Enter' && e.target.id === 'tk-head') { e.preventDefault(); $('#tk-sub').focus(); } };
      row.querySelectorAll('[data-move]').forEach(b => b.onclick = () => {
        const d = Number(b.dataset.move), to = i + d; r[list].splice(to, 0, r[list].splice(i, 1)[0]); me.open = key(list, to); keepRiddle(n);
        again('.trow.open [data-move="' + d + '"]:not(:disabled)'); if (document.activeElement === document.body) box.querySelector('.trow.open [data-move]:not(:disabled)').focus();
      });
      row.querySelector('[data-del]').onclick = async () => {
        const full = Object.keys(L.head(x) || {}).length || Object.keys(L.sub(x) || {}).length || x.image;
        if (full && !await uiConfirm('„' + nameOf(list, x, i) + '“ löschen?', { ok: 'Löschen' })) return;
        r[list].splice(i, 1); me.open = ''; keepRiddle(n); again('[data-add="' + list + '"]');
      };
    },
  },

  match: {
    empty: () => ({ form: 'match', image: '', slots: [] }),
    edit(box, n, l) {
      const r = n.riddle, things = trailThings();
      const again = focus => { this.edit(box, n, l); const e = focus && box.querySelector(focus); if (e) e.focus(); };
      const num = i => 'Platz ' + (i + 1);
      const free = () => { let i = 1; while (r.slots.some(s => s.id === 's' + i)) i++; return 's' + i; };
      const add = (x, y) => {
        if (r.slots.length >= 8) return;
        const last = r.slots[r.slots.length - 1], s = { id: free(), label: {}, item: '' };
        if (r.image) Object.assign(s, { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, w: last && last.w ? last.w : 16 });
        r.slots.push(s); keepRiddle(n); again('#sl-' + (r.slots.length - 1));
      };
      box.innerHTML = (r.image
          ? '<div class="spotpic" id="spots"><img alt="Das Bild mit den Plätzen" src="/uploads/' + esc(r.image) + '" draggable="false">'
            + r.slots.map((s, i) => s.x == null || s.y == null ? '' : '<button type="button" class="spot" data-i="' + i + '" style="left:' + s.x + '%;top:' + s.y + '%;width:' + (s.w || 16) + '%" aria-label="' + num(i) + ', mit den Pfeiltasten verschieben"><span>' + (i + 1) + '</span></button>').join('') + '</div>'
            + '<p class="hint" style="margin:0 0 10px">Ins Bild klicken setzt einen Platz. Ziehen verschiebt ihn.</p>' : '')
        + pictureField('rd-pic', 'Bild mit den Plätzen', 'match-image', r.image, { bare: true })
        + '<div class="fld" role="group" aria-label="Plätze"><span class="lab">Plätze</span>' + tipdot('match-slots')
        + (things.length ? '' : '<p class="hint warn">Noch gibt kein Baustein einen Gegenstand her. Unter Fundstücke bei „Nimmt das Team mit“ anlegen.</p>')
        + r.slots.map((s, i) => '<div class="rung slotrow"><span class="n" aria-hidden="true">' + (i + 1) + '</span><span class="c">'
            + toolField('Beschriftung · ' + l, 'sl-' + i, (s.label || {})[l], { tip: i ? '' : 'match-label', max: 60 })
            + '<div class="fld"><label class="lab" for="si-' + i + '">Hierher gehört</label>' + (i ? '' : tipdot('match-item')) + '<select class="sel" id="si-' + i + '"><option value="">Bitte wählen</option>'
            + things.map(t => '<option value="' + esc(t.gives.id) + '"' + (t.gives.id === s.item ? ' selected' : '') + '>' + esc(tx(t.gives.name, l) || t.gives.id) + ' (' + esc(tx(t.node.title) || 'Ohne Titel') + ')</option>').join('')
            + (s.item && !things.some(t => t.gives.id === s.item) ? '<option value="' + esc(s.item) + '" selected>Fehlt: ' + esc(s.item) + '</option>' : '') + '</select></div>'
            + (r.image ? '<div class="fld"><label class="lab" for="sw-' + i + '">Grösse</label>' + (i ? '' : tipdot('match-size')) + '<div class="range"><input type="range" id="sw-' + i + '" min="4" max="60" step="1" value="' + (s.w || 16) + '"><output for="sw-' + i + '">' + (s.w || 16) + ' %</output></div></div>' : '')
            + '</span><button type="button" class="x" data-drop="' + i + '" aria-label="' + num(i) + ' löschen" title="Löschen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>').join('')
        + (r.slots.length < 8 ? '<button type="button" class="btn wide" id="rd-add">Platz hinzufügen</button>' : '<p class="hint">Mehr als acht Plätze gehen nicht.</p>') + '</div>';

      wirePicture('rd-pic', path => {
        r.image = path;
        // Places that so far were only lines get a spot, spread over the picture.
        if (path) r.slots.forEach((s, i) => { if (s.x == null) { s.x = 20 + (i % 4) * 20; s.y = i < 4 ? 35 : 65; s.w = 16; } });
        else r.slots.forEach(s => { delete s.x; delete s.y; delete s.w; });
        keepRiddle(n); again('[data-pic=pick]');
      });
      r.slots.forEach((s, i) => {
        $('#sl-' + i).oninput = e => { s.label = setWord(s.label, l, e.target.value); keepRiddle(n); };
        $('#si-' + i).onchange = e => { s.item = e.target.value; keepRiddle(n); };
        const w = $('#sw-' + i); if (w) w.oninput = () => { s.w = Number(w.value); w.parentNode.querySelector('output').textContent = s.w + ' %'; box.querySelector('.spot[data-i="' + i + '"]').style.width = s.w + '%'; keepRiddle(n); };
      });
      box.querySelectorAll('[data-drop]').forEach(b => b.onclick = () => { r.slots.splice(Number(b.dataset.drop), 1); keepRiddle(n); again('#rd-add'); });
      if ($('#rd-add')) $('#rd-add').onclick = () => { const k = r.slots.length; add(20 + (k % 4) * 20, k < 4 ? 35 : 65); };

      const pic = $('#spots'); if (!pic) return;
      const at = e => { const q = pic.getBoundingClientRect(); return [(e.clientX - q.left) / q.width * 100, (e.clientY - q.top) / q.height * 100].map(v => Math.max(0, Math.min(100, v))); };
      const move = (i, x, y) => { const s = r.slots[i], b = pic.querySelector('.spot[data-i="' + i + '"]'); s.x = Math.round(x * 10) / 10; s.y = Math.round(y * 10) / 10; b.style.left = s.x + '%'; b.style.top = s.y + '%'; keepRiddle(n); };
      pic.querySelector('img').onclick = e => add(...at(e));
      pic.querySelectorAll('.spot').forEach(b => {
        const i = Number(b.dataset.i);
        b.onpointerdown = e => {
          e.preventDefault(); b.focus(); b.setPointerCapture(e.pointerId);
          const [x0, y0] = at(e), s = r.slots[i], dx = s.x - x0, dy = s.y - y0;
          b.onpointermove = ev => { const [x, y] = at(ev); move(i, Math.max(0, Math.min(100, x + dx)), Math.max(0, Math.min(100, y + dy))); };
          b.onpointerup = b.onpointercancel = () => { b.onpointermove = b.onpointerup = b.onpointercancel = null; };
        };
        b.onkeydown = e => {
          const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return;
          e.preventDefault(); const k = e.shiftKey ? 5 : 1, s = r.slots[i];
          move(i, Math.max(0, Math.min(100, s.x + d[0] * k)), Math.max(0, Math.min(100, s.y + d[1] * k)));
        };
      });
    },
  },
};
