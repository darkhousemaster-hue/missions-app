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
