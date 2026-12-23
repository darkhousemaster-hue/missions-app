// Shared in-app dialogs, replacing window.alert / confirm / prompt everywhere.
//
// A browser popup cannot be styled, breaks the fiction mid-game, is suppressed
// outright by some mobile browsers, and on an installed home-screen app shows
// the bare origin. Every page loads this and calls uiConfirm / uiPrompt /
// uiAlert instead. All three return a promise, so a call site that used the
// synchronous built-ins has to await.
//
// Colours come from whatever CSS variables the host page defines, with a dark
// fallback, so one dialog looks native in the control room and in the field app.
(function (w) {
  'use strict';
  if (w.uiConfirm) return;

  const CSS = `
.uidlg-back{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;
  padding:20px;background:rgba(6,6,8,.72);opacity:0;transition:opacity .16s cubic-bezier(.22,1,.36,1)}
.uidlg-back.on{opacity:1}
.uidlg{width:100%;max-width:400px;border-radius:12px;padding:20px;
  background:var(--surface,var(--card,#1A1817));color:var(--text,var(--ink,#F4F2EE));
  border:1px solid var(--border,var(--line,#2A2724));
  box-shadow:0 20px 60px rgba(0,0,0,.6);
  font-family:var(--body,Inter,-apple-system,'Segoe UI',Roboto,sans-serif);
  transform:translateY(8px) scale(.99);transition:transform .18s cubic-bezier(.22,1,.36,1)}
.uidlg-back.on .uidlg{transform:none}
.uidlg h4{margin:0 0 9px;font:700 16px/1.3 inherit;color:inherit}
.uidlg p{margin:0 0 15px;font:400 14px/1.5 inherit;color:var(--text-dim,var(--ink2,#9B9690));white-space:pre-wrap}
.uidlg input{width:100%;box-sizing:border-box;margin:0 0 15px;padding:11px 12px;border-radius:7px;
  background:var(--surface2,var(--raised,#221F1D));color:inherit;
  border:1px solid var(--border,var(--line,#2A2724));font:400 15px/1.4 inherit}
.uidlg input:focus{outline:none;border-color:var(--orange,var(--accent,#E85F1E))}
.uidlg textarea{display:block;width:100%;box-sizing:border-box;margin:0 0 15px;padding:11px 12px;border-radius:7px;
  background:var(--surface2,var(--raised,#221F1D));color:inherit;min-height:7.5em;resize:vertical;
  border:1px solid var(--border,var(--line,#2A2724));font-family:inherit;font-size:15px;line-height:1.45;font-weight:400}
.uidlg textarea:focus{outline:none;border-color:var(--orange,var(--accent,#E85F1E))}
.uidlg p.uidlg-note{margin:-6px 0 15px;font-size:12.5px;line-height:1.45}
.uidlg.uidlg-wide{max-width:480px}
.uidlg.uidlg-large{max-height:100%;overflow:auto;padding:24px}
.uidlg.uidlg-large h4{margin-bottom:14px;font:800 27px/1.1 var(--display,sans-serif);letter-spacing:.04em;text-transform:uppercase}
.uidlg.uidlg-large p{margin-bottom:12px;font-size:17px;line-height:1.45;color:inherit}
.uidlg.uidlg-large p:last-child{margin-bottom:22px}
.uidlg.uidlg-large button{min-height:52px;font:700 19px/1 var(--body,sans-serif);letter-spacing:.05em}
.uidlg button:disabled{opacity:.45;cursor:not-allowed}
.uidlg .uidlg-row{display:flex;gap:9px}
.uidlg button{flex:1;padding:12px;border:0;border-radius:7px;cursor:pointer;
  font:700 11px/1 inherit;letter-spacing:.09em;text-transform:uppercase;
  background:var(--surface2,var(--raised,#221F1D));color:inherit}
.uidlg button.pri{background:var(--orange,var(--accent,#E85F1E));color:#fff}
.uidlg button.danger{background:#23100F;color:var(--red-light,#FF3B3B)}
`;

  function mount() {
    if (document.getElementById('uidlg-css')) return;
    const st = document.createElement('style');
    st.id = 'uidlg-css'; st.textContent = CSS;
    document.head.appendChild(st);
  }

  // title/message/ok/cancel/input/danger; resolves to the value, or null when
  // dismissed. Escape and a click on the backdrop both cancel. A message can be
  // a list of paragraphs.
  // With an input: multiline (a text area; Enter makes a new line, Ctrl+Enter
  // sends), required (OK stays off while it is empty), maxLength, label (what
  // the field is called for a screen reader), note (a small line under the
  // field), wide.
  // For players: large (text and button for a phone outdoors), backdrop: false
  // (a tap beside the dialog does not close it), lang (of the text, when the
  // page's own differs).
  let seq = 0;
  function open(opts) {
    mount();
    // Whatever had the focus (usually the button that opened the dialog) gets
    // it back on close, so a keyboard user carries on where they were.
    const opener = document.activeElement;
    return new Promise(resolve => {
      const back = document.createElement('div');
      back.className = 'uidlg-back';
      const hasInput = opts.input !== undefined;
      const multi = hasInput && !!opts.multiline;
      const paragraphs = opts.message ? [].concat(opts.message) : [];
      const uid = 'uidlg' + (++seq);
      back.innerHTML =
        '<div class="uidlg' + (opts.wide ? ' uidlg-wide' : '') + (opts.large ? ' uidlg-large' : '') + '" role="dialog" aria-modal="true"' +
        (opts.title ? ' aria-labelledby="' + uid + 't"' : '') + (opts.message ? ' aria-describedby="' + uid + 'm"' : '') + '>' +
        (opts.title ? '<h4 id="' + uid + 't"></h4>' : '') +
        (opts.message ? '<div id="' + uid + 'm">' + '<p></p>'.repeat(paragraphs.length) + '</div>' : '') +
        (hasInput ? (multi ? '<textarea rows="5"></textarea>' : '<input type="' + (opts.password ? 'password" autocomplete="current-password' : 'text') + '">') : '') +
        (hasInput && opts.note ? '<p class="uidlg-note" id="' + uid + 'n"></p>' : '') +
        '<div class="uidlg-row">' +
        (opts.cancel === false ? '' : '<button data-x="0"></button>') +
        '<button data-x="1" class="' + (opts.danger ? 'danger' : 'pri') + '"></button>' +
        '</div></div>';
      if (opts.lang) back.firstChild.lang = opts.lang;
      if (opts.title) back.querySelector('h4').textContent = opts.title;
      paragraphs.forEach((text, i) => { back.querySelectorAll('p')[i].textContent = text; });
      const field = back.querySelector('input, textarea');
      if (field) {
        field.value = opts.input || '';
        if (opts.placeholder) field.placeholder = opts.placeholder;
        if (opts.maxLength) field.maxLength = opts.maxLength;
        if (opts.label || opts.title) field.setAttribute('aria-label', opts.label || opts.title);
        // The note under the field is read with it; a required field says so.
        if (opts.note) field.setAttribute('aria-describedby', uid + 'n');
        if (opts.required) field.setAttribute('aria-required', 'true');
      }
      const note = back.querySelector('.uidlg-note');
      if (note) note.textContent = opts.note;
      const no = back.querySelector('[data-x="0"]');
      const yes = back.querySelector('[data-x="1"]');
      if (no) no.textContent = opts.cancel || 'Abbrechen';
      yes.textContent = opts.ok || 'OK';
      const syncYes = () => { if (opts.required && field) yes.disabled = !field.value.trim(); };
      if (field) field.addEventListener('input', syncYes);
      syncYes();

      let closed = false;
      const giveFocusBack = () => {
        // Only while the focus is still in the dialog (or nowhere).
        const now = document.activeElement;
        if (now && now !== document.body && !back.contains(now)) return;
        if (!opener || opener === document.body || !opener.isConnected || opener.disabled || typeof opener.focus !== 'function') return;
        try { opener.focus({ preventScroll: true }); } catch (e) {}
      };
      const done = v => {
        if (closed) return; closed = true;
        back.classList.remove('on');
        document.removeEventListener('keydown', key, true);
        setTimeout(() => back.remove(), 180);
        // Before resolve: code waiting on the answer may still move the focus.
        giveFocusBack();
        resolve(v);
      };
      const key = e => {
        if (e.key === 'Escape') { e.preventDefault(); done(null); }
        else if (e.key === 'Enter' && multi) {
          // A new line in the text; Ctrl+Enter sends. A focused button answers Enter itself.
          if (document.activeElement === field && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (!yes.disabled) yes.click(); }
        }
        else if (e.key === 'Enter' && (hasInput || document.activeElement === yes)) { e.preventDefault(); if (!yes.disabled) yes.click(); }
        else if (e.key === 'Tab') {
          // Tab and Shift+Tab go round the dialog, not on into the page behind it.
          const f = [...back.querySelectorAll('input, textarea, button')].filter(x => !x.disabled);
          const i = f.indexOf(document.activeElement);
          if (f.length && (e.shiftKey ? i <= 0 : (i === -1 || i === f.length - 1))) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
        }
      };
      if (no) no.onclick = () => done(null);
      yes.onclick = () => done(hasInput ? (field.value || '') : true);
      back.onclick = e => {
        if (e.target !== back || opts.backdrop === false) return;
        if (multi && field.value.trim()) { field.focus(); return; }
        done(null);
      };
      document.addEventListener('keydown', key, true);

      document.body.appendChild(back);
      requestAnimationFrame(() => back.classList.add('on'));
      setTimeout(() => {
        if (closed) return;
        (field || yes).focus();
        if (field && multi) field.setSelectionRange(field.value.length, field.value.length);
        else if (field) field.select();
      }, 40);
    });
  }

  w.uiDialog = open;
  w.uiAlert = (message, title) => open({ message, title, cancel: false, ok: 'OK' });
  // Resolves true or false, so `if (!(await uiConfirm(...))) return;` reads the
  // same as the built-in it replaces.
  w.uiConfirm = (message, opts) => open(Object.assign({
    message, ok: 'Ja', cancel: 'Abbrechen', danger: true,
  }, opts || {})).then(v => v === true);
  // Resolves the typed string, or null when dismissed. opts.password hides
  // what is typed.
  w.uiPrompt = (message, opts) => open(Object.assign({
    message, input: '', ok: 'Weiter', cancel: 'Abbrechen',
  }, opts || {}));
})(window);
