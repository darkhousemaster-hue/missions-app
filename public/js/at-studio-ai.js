/* An AI that builds on a trail, in the studio: the page "KI" of the trail's
 * settings, with the code that lets one in, the files somebody puts there for it,
 * what it did, and how the trail was before. And the canvas follows while it works.
 *
 * A classic script, loaded before at-studio-trail.js, which shows the page. Nothing
 * on it is part of the draft there: whatever is tapped happens at once. */
'use strict';
const AiPage = (() => {
  const css = `
.trailfoot[hidden]{display:none}
.aipage .hint{color:var(--ink-2)}
.aipage .btn.primary{background:var(--accent-deep)}
.aipage .btn.primary:hover{background:oklch(0.520 0.162 41)}
.aipage .wide{display:block;width:100%;min-height:40px}
.aibox{display:flex;align-items:center;gap:6px;min-height:52px;margin:0 0 9px;padding:0 6px 0 14px;border-radius:var(--r-md);background:var(--surface)}
.aibox code{flex:1;min-width:0;padding:11px 0;font:600 12px/1.5 var(--mono);color:var(--ink);overflow-wrap:anywhere;user-select:all;-webkit-user-select:all}
.aibox.key code{font-size:17px;letter-spacing:.03em;white-space:nowrap}
.aibox button{flex:0 0 auto;display:grid;place-items:center;width:40px;height:40px;border-radius:var(--r-sm);color:var(--ink-2)}
.aibox button:hover{color:var(--ink);background:var(--raised)}
.aibox svg,.aidrop svg,.aifiles svg{width:18px;height:18px;stroke:currentColor;stroke-width:1.7;fill:none;stroke-linecap:round;stroke-linejoin:round}
.aibox .yes{display:none;color:var(--go)}
.aibox .did .no{display:none}.aibox .did .yes{display:block}
.aishut{margin:0 0 18px;padding:11px 13px;border-radius:var(--r-md);background:oklch(0.270 0.045 85);font:500 12.5px/1.5 var(--body);color:var(--ink)}
.aihow{margin:0 0 22px;border-top:1px solid var(--line-soft);border-bottom:1px solid var(--line-soft)}
.aihow summary{display:flex;align-items:center;justify-content:space-between;min-height:46px;cursor:pointer;font:600 13px/1.3 var(--body);color:var(--ink);list-style:none}
.aihow summary::-webkit-details-marker{display:none}
.aihow summary svg{width:15px;height:15px;stroke:var(--ink-2);stroke-width:1.9;fill:none;stroke-linecap:round;stroke-linejoin:round;transition:transform .18s var(--ease)}
.aihow[open] summary svg{transform:rotate(180deg)}
.aihow:has(+ .aihow){margin-bottom:0;border-bottom:0}
.aihow q{display:block;margin:7px 0 0;padding:10px 12px;border-radius:var(--r-md);background:var(--surface);color:var(--ink);quotes:'„' '“'}
.aihow ol{list-style:none;margin:0;padding:0;counter-reset:s}
.aihow li{position:relative;margin:0 0 13px;padding-left:27px;font:400 13px/1.5 var(--body);color:var(--ink-2);counter-increment:s}
.aihow li::before{content:counter(s);position:absolute;left:0;top:1px;width:18px;font:700 12px/1.5 var(--mono);color:var(--accent-hi)}
.aihow b{font-weight:600;color:var(--ink)}
.aihow a{color:var(--ink);text-underline-offset:3px}
.aihow .aibox{min-height:44px;margin:7px 0 0;padding-left:11px}
.aihow > .aibox{margin:-6px 0 16px}
.aihow .far{display:block;margin-top:7px;color:var(--ink)}
.aihow p{margin:0 0 13px;font:400 12.5px/1.5 var(--body);color:var(--ink-2)}
.aidrop{position:relative;display:flex;align-items:center;gap:12px;min-height:62px;padding:10px 14px;border:1px dashed var(--ink-3);border-radius:var(--r-md);cursor:pointer;color:var(--ink-2)}
.aidrop:hover,.aidrop.over{border-color:var(--accent-hi);background:var(--surface)}
.aidrop input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
.aidrop:focus-within:has(input:focus-visible){outline:2px solid var(--accent-hi);outline-offset:3px}
.aidrop b{display:block;font:600 13px/1.35 var(--body);color:var(--ink)}
.aidrop span span{display:block;font:400 12px/1.35 var(--body)}
.aifiles,.ailog,.aiback{list-style:none;margin:0;padding:0}
.aifiles{margin-top:6px}
.aifiles li,.aiback li{display:flex;align-items:center;gap:11px;min-height:54px;padding:6px 0}
.aifiles li + li,.ailog li:not(.same) + li:not(.same),.ailog .same + li:not(.same),.aiback li + li{border-top:1px solid var(--line-soft)}
.aifiles .pic{flex:0 0 40px;height:40px;display:grid;place-items:center;border-radius:var(--r-sm);background:var(--surface) center/cover;color:var(--ink-2)}
.aifiles .c,.aiback .c{flex:1;min-width:0}
.aifiles b,.aiback b{display:block;font:600 13px/1.35 var(--body);color:var(--ink);overflow-wrap:anywhere}
.aifiles .c span,.aiback .c span{display:block;font:400 12px/1.4 var(--body);color:var(--ink-2)}
.aifiles .x{flex:0 0 auto;display:grid;place-items:center;width:32px;height:32px;border-radius:var(--r-sm);color:var(--ink-2)}
.aifiles .x:hover{color:var(--ink);background:var(--surface)}
.aifiles .x svg{width:15px;height:15px}
.ailog li{padding:9px 0 0;font:400 13px/1.45 var(--body);color:var(--ink);overflow-wrap:anywhere}
.ailog .same{padding-top:4px}
.ailog li:has(+ li:not(.same)){padding-bottom:9px}
.ailog time{display:block;margin-bottom:1px;font:500 11.5px/1.4 var(--body);color:var(--ink-2)}
.aiback .btn{flex:0 0 auto;min-height:32px}
#ai-said{min-height:18px;margin:8px 0 0}
#ai-said.bad{color:oklch(0.760 0.140 22)}

/* An AI at work: a word in the top bar, and what it touched lights up. */
#ai-chip::before{content:'';width:7px;height:7px;border-radius:50%;background:var(--accent-hi);animation:aiwork 1.8s ease-in-out infinite}
#ai-chip:hover{background:var(--raised)}
#ai-chip[hidden],#ai-note[hidden]{display:none}
@keyframes aiwork{50%{opacity:.3}}
#ai-note{position:absolute;z-index:6;left:50%;top:12px;transform:translateX(-50%);display:flex;align-items:center;gap:12px;max-width:calc(100% - 24px);padding:8px 8px 8px 15px;border-radius:var(--r-md);background:var(--raised);box-shadow:0 6px 22px oklch(0.08 0.004 60 / .55);font:500 13px/1.4 var(--body);color:var(--ink)}
#ai-note .btn{flex:0 0 auto;background:var(--line)}
.node.ai-new{outline:2px solid var(--accent-hi);outline-offset:3px}
@media (prefers-reduced-motion:reduce){#ai-chip::before{animation:none}.aihow summary svg{transition:none}}
`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));

  const svg = (d, c) => '<svg viewBox="0 0 24 24" aria-hidden="true"' + (c ? ' class="' + c + '"' : '') + '>' + d + '</svg>';
  const COPY = svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5.5 15H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v.5"/>', 'no') + svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 'yes'), CROSS = svg('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'), DOWN = svg('<path d="M6 9.5l6 6 6-6"/>');
  const PIC = svg('<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.6"/><path d="M4 17l5-4 3.5 2.5L16 12l4.5 4"/>'), SOUND = svg('<path d="M4 9.5v5h3.5L12 18V6L7.500 9.500z"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11"/>'), SHEET = svg('<path d="M6 3.500h8l4 4v13H6z"/><path d="M14 3.500v4h4"/>');
  const box = (text, what, label, key) => '<div class="aibox' + (key ? ' key' : '') + '"><code>' + esc(text) + '</code><button type="button" data-copy="' + what + '" aria-label="' + label + '" title="' + label + '">' + COPY + '</button></div>';
  const part = (id, label, tip, inner) => '<section class="lookpart" aria-labelledby="' + id + '"><div class="lookhead"><h3 class="lab" id="' + id + '">' + label + '</h3>' + (tip ? tipdot(tip) : '') + '</div>' + inner + '</section>';
  const size = n => n > 1048576 ? String(Math.round(n / 104857.6) / 10).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  const day = ms => new Date(ms).toLocaleString('de-CH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const ago = ms => { const m = Math.floor((Date.now() - ms) / 60000); return m < 1 ? 'gerade eben' : m < 60 ? 'vor ' + m + ' Min.' : day(ms); };

  let data = null, whose = 0, long = false, opens = false;               // what the page shows, of which trail, whether the whole list is open, and whether the way to connect is about to
  let hand = {};                                                         // which of the instructions somebody opened (true) or closed (false) there
  const url = () => '/trails/' + TRAIL.id + '/ai', here = () => !!$('#ai-page');
  const sentence = () => 'Baue mit mir am AdventureTrail „' + (TRAIL.name || 'Ohne Namen') + '“. Nimm dafür den Connector AdventureTrail und lies zuerst seine Anleitung. Der Code des Trails ist ' + data.code + '.';
  const command = () => 'claude mcp add --transport http adventuretrail ' + data.address;
  const say = (t, bad) => { const p = $('#ai-said'); if (p) { p.classList.toggle('bad', !!bad); p.textContent = t || ''; } };
  const OOPS = 'Das hat nicht geklappt. Bitte nochmals versuchen.';

  // ── The page ───────────────────────────────────────────────────────────────
  const html = () => '<div class="aipage" id="ai-page"><p class="hint">Lädt …</p></div>';
  const codePart = d => part('ai-c', 'Code für diesen Trail', 'ai-code', (d.code
      ? box(d.code, 'code', 'Code kopieren', true) + '<button type="button" class="btn primary wide" data-copy="sentence">Satz für den Chat kopieren</button><p class="hint" id="ai-used">' + (d.used_at ? 'Zuletzt gebraucht: ' + ago(d.used_at) + '.' : 'Noch nie gebraucht. Den Satz im Chat einfügen, dann geht es los.') + '</p>'
        + '<div class="sndbtns"><button type="button" class="btn" data-ai="new">Neuer Code</button><button type="button" class="btn" data-ai="off">Ausschalten</button></div>'
      : '<p class="hint" style="margin:0 0 12px">Eine KI wie Claude baut an diesem Trail mit: Stationen, Rätsel, Texte, Übersetzungen. Im Chat sagt ihr, was ihr wollt, und auf der Fläche seht ihr zu.</p><button type="button" class="btn primary wide" data-ai="new">Code erstellen</button>')
    + '<p class="hint" id="ai-said" role="status"></p>');
  const fold = (id, title, open, inner) => '<details class="aihow" data-fold="' + id + '"' + (open ? ' open' : '') + '><summary id="ai-' + id + '"><span>' + title + '</span>' + DOWN + '</summary>' + inner + '</details>';
  const howPart = d => fold('con', 'Claude verbinden, nur beim ersten Mal', d.code && !d.used_at, '<ol>'
    + '<li>In Claude die Seite <a href="https://claude.ai/customize/connectors" target="_blank" rel="noopener">Connectors</a> öffnen, <b lang="en">Add</b> und <b lang="en">Add custom connector</b> wählen.</li>'
    + '<li>Als Name <b>AdventureTrail</b> eintragen und diese Adresse:' + box(d.address, 'address', 'Adresse kopieren') + (/^https:/.test(d.address) ? '' : '<span class="far">Claude erreicht nur eine Adresse, die mit https beginnt. Dafür das Studio so öffnen, wie es im Internet heisst.</span>') + '</li>'
    + '<li>Bei der Anmeldung <b lang="en">No sign-in</b> wählen und hinzufügen.</li>'
    + '<li>Im Chat unter <b>+</b> bei <b lang="en">Connectors</b> den AdventureTrail einschalten und den Satz mit dem Code einfügen.</li></ol>'
    + '<p>Bei einem Team-Abo trägt ihn einmal ein <span lang="en">Owner</span> ein, unter <span lang="en">Organization settings</span> und <span lang="en">Connectors</span>. Alle anderen klicken danach nur auf <span lang="en">Connect</span>.</p>'
    + '<p>In Claude Code:</p>' + box(command(), 'command', 'Befehl kopieren'));
  const usePart = () => fold('use', 'So baut ihr mit der KI', false, '<ol>'
    + '<li><b>Fotos hinlegen.</b> Vom Ort, von Tafeln, Zahlen und Karten, unten bei „Dateien für die KI“. Sie war nie dort: Was sie nicht sieht oder von euch erfährt, kann sie nur vermuten.</li>'
    + '<li><b>Sagen, was es werden soll.</b> Im Chat den Satz mit dem Code einfügen und dazuschreiben, worum es geht, wo, wie lange, für wen und in welchen Sprachen. Zum Beispiel:<q>Zwei Stunden durch die Altstadt von Baden, acht Stationen, für Familien, auf Deutsch und Englisch. Ein Nachtwächter ist verschwunden. Mach zuerst einen Plan und frag mich, was du vom Ort wissen musst.</q></li>'
    + '<li><b>Zusehen und nachbessern.</b> Was neu ist, leuchtet auf der Fläche kurz auf. Was nicht passt, sagt ihr im Chat, etwa „Das Rätsel am Brunnen ist zu leicht“, oder ihr ändert es hier von Hand. Beides geht nebeneinander.</li>'
    + '<li><b>Prüfen.</b> Oben neben „Schlüssel“ steht, wie viele Fehler und Hinweise es noch gibt. Die KI behebt sie, wenn ihr sie darum bittet.</li>'
    + '<li><b>Selbst spielen.</b> „Spieler-Ansicht“ öffnen und den Testschlüssel 1898 eingeben. Für draussen die Adresse der Spieler-Ansicht aufs Handy schicken: Ob vor Ort alles stimmt, sieht nur, wer hingeht.</li>'
    + '<li><b>Live stellen.</b> Unter „Schlüssel“ den Status auf „live“ setzen. Ab dann kommt keine KI mehr hinein.</li></ol>'
    + '<p>Ging etwas daneben, liegt der Trail von vorher unten bei „Frühere Stände“.</p>');
  const filePart = d => part('ai-f', 'Dateien für die KI', 'ai-files', '<label class="aidrop">' + PIC + '<span><b>Dateien wählen</b><span>oder hierher ziehen: Fotos vom Ort, Töne, Karten</span></span><input type="file" id="ai-file" multiple accept="image/jpeg,image/png,image/webp,image/gif,audio/*,video/mp4,.pdf,.glb,.usdz,.html" aria-describedby="ai-fs"></label><p class="hint" id="ai-fs" role="status"></p>'
    + (d.files.length ? '<ul class="aifiles">' + d.files.map(f => '<li><span class="pic"' + (f.picture ? ' style="background-image:url(' + encodeURI(f.picture) + ')"' : '') + '>' + (f.picture ? '' : f.kind === 'sound' ? SOUND : SHEET) + '</span><span class="c"><b>' + esc(f.name) + '</b><span>' + size(f.bytes) + (f.used ? ' · im Trail gebraucht' : '') + '</span></span>'
      + (f.used ? '' : '<button type="button" class="x" data-file="' + esc(f.name) + '" aria-label="' + esc(f.name) + ' entfernen" title="Entfernen">' + CROSS + '</button>') + '</li>').join('') + '</ul>' : ''));
  const FEW = 6;
  const logPart = d => !d.log.length ? '' : part('ai-l', 'Was die KI gemacht hat', '', '<ol class="ailog">' + (long ? d.log : d.log.slice(0, FEW)).map((l, i, all) => '<li' + (i && ago(all[i - 1].at) === ago(l.at) ? ' class="same">' : '><time datetime="' + new Date(l.at).toISOString() + '">' + ago(l.at) + '</time>') + esc(l.what) + '</li>').join('') + '</ol>'
    + (d.log.length > FEW && !long ? '<div class="sndbtns"><button type="button" class="btn" data-ai="more">Alle zeigen</button></div>' : ''));
  const backPart = d => !d.copies.length ? '' : part('ai-b', 'Frühere Stände', 'ai-back', '<ul class="aiback">' + d.copies.map(c => '<li><span class="c"><b>' + day(c.at) + '</b><span>' + (c.why === 'back' ? 'Vor dem Zurückholen' : c.why === 'mid' ? 'Zwischenstand' : 'Bevor die KI anfing') + ' · ' + plural(c.parts, 'Baustein', 'Bausteine') + '</span></span><button type="button" class="btn" data-back="' + c.id + '" aria-label="Stand vom ' + day(c.at) + ' zurückholen">Zurückholen</button></li>').join('') + '</ul>');

  function draw(focus) {
    const p = $('#ai-page'), d = data; if (!p || !d || whose !== TRAIL.id) return;
    // Whoever is on something here is on the same thing afterwards.
    const on0 = document.activeElement, mark = ['copy', 'ai', 'file', 'back'].find(k => on0.dataset && on0.dataset[k]);
    if (!focus && p.contains(on0)) focus = on0.id ? '#' + on0.id : mark ? '[data-' + mark + '="' + CSS.escape(on0.dataset[mark]) + '"]' : '';
    const folds = () => [...p.querySelectorAll('[data-fold]')], were = Object.fromEntries(folds().map(e => [e.dataset.fold, e.open])), had = $('#ai-said') && [$('#ai-said').textContent, $('#ai-said').classList.contains('bad')];
    p.innerHTML = (d.draft ? '' : '<p class="aishut">Dieser Trail ist kein Entwurf mehr. Eine KI kommt erst wieder hinein, wenn er unter „Schlüssel“ auf „draft“ steht.</p>') + codePart(d) + howPart(d) + usePart() + filePart(d) + logPart(d) + backPart(d);
    // What is open stays open, also when an AI has changed something and the whole panel is new.
    folds().forEach(e => { const k = e.dataset.fold, was = were[k] !== undefined ? were[k] : hand[k]; if (opens && k === 'con') e.open = true; else if (was !== undefined) e.open = was; e.querySelector('summary').onclick = () => { hand[k] = !e.open; }; }); opens = false;
    if (had) say(...had);
    p.querySelectorAll('[data-copy]').forEach(b => { b.onclick = () => copy(b, { code: () => d.code, sentence, address: () => d.address, command }[b.dataset.copy]()); });
    p.querySelectorAll('[data-file]').forEach(b => { b.onclick = () => drop(b.dataset.file); });
    p.querySelectorAll('[data-back]').forEach(b => { b.onclick = () => goBack(d.copies.find(c => c.id === Number(b.dataset.back))); });
    const on = (k, f) => { const b = p.querySelector('[data-ai=' + k + ']'); if (b) b.onclick = f; };
    on('new', makeCode); on('off', turnOff); on('more', () => { long = true; draw('.ailog li:nth-child(' + (FEW + 1) + ')'); });
    wireDrop(p.querySelector('.aidrop'), $('#ai-file'));
    const e = focus && p.querySelector(focus); if (e) { if (!e.matches('button,input,summary')) e.tabIndex = -1; e.focus({ preventScroll: focus === '#' + on0.id }); }
  }
  async function load(method, path, body) {
    const id = TRAIL.id, r = await api(method || 'GET', url() + (path || ''), body).catch(() => null);
    if (!r || !r.address) return r || {};
    if (!TRAIL || TRAIL.id !== id) return r;
    data = r; whose = id; pulse.on(!!r.code); return r;
  }
  async function wire() {
    if (whose === TRAIL.id && data) draw(); else { long = false; hand = {}; }
    const was = JSON.stringify(whose === TRAIL.id && data), r = await load(); if (!here()) return;
    if (r.address) { if (JSON.stringify(data) !== was) draw(); } else $('#ai-page').innerHTML = '<p class="hint">Das lässt sich gerade nicht laden. Bitte nochmals versuchen.</p>';
  }

  // The new way needs https; the old one works everywhere else.
  async function copy(b, text) {
    let ok = false; try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
      const t = Object.assign(document.createElement('textarea'), { value: text }); t.style.cssText = 'position:fixed;top:0;opacity:0'; document.body.append(t); t.select(); try { ok = document.execCommand('copy'); } catch (x) {} t.remove(); b.focus(); }
    if (!ok) { const c = b.parentNode.querySelector('code'); if (c) getSelection().selectAllChildren(c); return say('Kopieren geht hier nicht von selbst. Bitte markieren und mit Ctrl + C kopieren.', true); }
    b.classList.add('did'); setTimeout(() => b.classList.remove('did'), 1800); say({ code: 'Code kopiert.', sentence: 'Satz kopiert. Jetzt im Chat einfügen.', address: 'Adresse kopiert.', command: 'Befehl kopiert.' }[b.dataset.copy]);
  }
  async function makeCode() {
    const had = !!data.code; if (had && !await uiConfirm('Einen neuen Code machen? Der alte gilt dann nicht mehr, auch nicht in Chats, die ihn schon haben.', { ok: 'Neuer Code' })) return;
    const r = await load('POST', '/code'); if (!r.code) return say(OOPS, true);
    opens = !had; draw('[data-copy=sentence]'); say(had ? 'Der neue Code gilt ab jetzt.' : '');
  }
  async function turnOff() {
    if (!await uiConfirm('Die KI für diesen Trail ausschalten? Der Code gilt dann nicht mehr. Was sie gebaut hat, bleibt.', { ok: 'Ausschalten' })) return;
    const r = await load('DELETE', '/code'); if (!r.address) return say(OOPS, true);
    draw('[data-ai=new]'); say('Ausgeschaltet. Keine KI kommt mehr in diesen Trail.');
  }
  async function goBack(c) {
    if (!c || !await uiConfirm('Den Trail so zurückholen, wie er am ' + day(c.at) + ' war? Was seither geändert wurde, auch von Hand, ist dann weg. Der Stand von jetzt bleibt hier in der Liste.', { ok: 'Zurückholen' })) return;
    const r = await load('POST', '/back/' + c.id); if (!r.address) return say(OOPS, true);
    await follow(true); draw('#ai-b'); say('Zurückgeholt: der Stand vom ' + day(c.at) + '.');
  }

  // ── Files ──────────────────────────────────────────────────────────────────
  // A picture as a JPEG of at most this size, or nothing if this browser can not
  // open it.
  async function asJpeg(file, most) {
    const u = URL.createObjectURL(file), img = new Image(), c = document.createElement('canvas');
    try {
      img.src = u; await img.decode(); const f = Math.min(1, most / Math.max(img.naturalWidth, img.naturalHeight));
      c.width = Math.round(img.naturalWidth * f); c.height = Math.round(img.naturalHeight * f);
      const g = c.getContext('2d'); g.fillStyle = 'oklch(0.99 0 0)'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      return await new Promise(yes => c.toBlob(yes, 'image/jpeg', 0.82));
    } catch (e) { return null; } finally { URL.revokeObjectURL(u); }
  }
  async function send(files) {
    const list = [...files], id = TRAIL.id, bad = [], note = t => { const p = $('#ai-fs'); if (p) p.textContent = t; }; if (!list.length) return;
    for (const [i, f] of list.entries()) {
      note('Lädt hoch: ' + f.name + (list.length > 1 ? ' (' + (i + 1) + ' von ' + list.length + ')' : ''));
      // Photos of an iPhone (HEIC) are no use in a trail; Safari can turn them into one
      // that is. And an AI looks at a small copy: it is there sooner and shows the same.
      const heic = /\.hei[cf]$/i.test(f.name) && await asJpeg(f, 2400), fd = new FormData(), what = heic || f, small = /^image\/(jpeg|png|webp)$/.test(what.type) && what.size > 250000 && await asJpeg(what, 1200);
      fd.append('name', heic ? f.name.replace(/\.\w+$/, '.jpg') : f.name); fd.append('file', what, 'file'); if (small) fd.append('small', small, 'small.jpg');
      const r = await fetch('/api/at/trails/' + id + '/ai/files', { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN }, body: fd }).then(x => x.json()).catch(() => null);
      if (r && r.address) { if (TRAIL.id === id) { data = r; whose = id; } } else bad.push((r && r.message) || '„' + f.name + '“ kam nicht an.');
    }
    if (!here() || TRAIL.id !== id) return;
    const done = list.length - bad.length; draw('#ai-file'); note((done ? plural(done, 'Datei liegt', 'Dateien liegen') + ' bereit. ' : '') + bad.join(' '));
  }
  function wireDrop(zone, input) {
    input.onchange = () => { const f = [...input.files]; input.value = ''; send(f); };
    zone.ondragover = e => { e.preventDefault(); zone.classList.add('over'); };
    zone.ondragleave = () => zone.classList.remove('over');
    zone.ondrop = e => { e.preventDefault(); zone.classList.remove('over'); send(e.dataTransfer.files); };
  }
  async function drop(name) {
    if (!await uiConfirm('„' + name + '“ entfernen?', { ok: 'Entfernen' })) return;
    const r = await load('DELETE', '/files/' + encodeURIComponent(name)); draw('#ai-file'); const p = $('#ai-fs'); if (p) p.textContent = r.address ? '„' + name + '“ ist entfernt.' : r.message || OOPS;
  }

  // ── Following an AI at work ────────────────────────────────────────────────
  // While a trail has a code, the page asks every few seconds whether something
  // has changed. If nobody is typing, the canvas is drawn anew; otherwise a line
  // says that there is something, and nothing is taken out of anybody's hands.
  let seen = 0, used = 0, touched = false, timer = 0;
  const pulse = { on(yes) { clearInterval(timer); timer = yes ? setInterval(tick, 5000) : 0; if (!yes) { used = 0; show(false); } } };
  const typing = () => { const e = document.activeElement; return !!(e && e.closest('#inspector') && e.matches('textarea,select,input:not([type=checkbox]):not([type=radio]):not([type=file])')); };
  const free = () => !touched && !typing() && !drag && !link && !document.querySelector('#modal.on,.uidlg,[role=dialog]');
  function show(waits) {
    const n = $('#ai-note'), c = $('#ai-chip'); if (!n || !c) return;
    c.hidden = !(used && Date.now() - used < 120000);
    if (n.hidden === waits) { n.hidden = !waits; n.querySelector('span').textContent = waits ? 'Eine KI hat an diesem Trail etwas geändert.' : ''; }
  }
  async function tick() {
    if (document.hidden || !TRAIL) return;
    const id = TRAIL.id, p = await api('GET', url() + '/pulse').catch(() => null);
    if (!p || !TRAIL || TRAIL.id !== id) return;
    if (!p.on) return pulse.on(false);
    const news = p.changed_at > seen; used = p.used_at; show(news && !free());
    if (news && free()) await follow(); else if (here() && data && p.used_at !== data.used_at) { await load(); const u = $('#ai-used'); if (u && data.used_at) u.textContent = 'Zuletzt gebraucht: ' + ago(data.used_at) + '.'; }
  }
  // The trail as it is now, with everything else on the page where it was.
  async function follow(now) {
    const id = TRAIL.id, d = await api('GET', '/trails/' + id).catch(() => null); if (!d || !d.trail || !TRAIL || TRAIL.id !== id) return;
    if (!now && !free()) return show(true);
    const before = seen, y = $('#panel') ? $('#panel').scrollTop : 0, at = document.activeElement && document.activeElement.id;
    TRAIL = d.trail; NODES = d.nodes || []; EDGES = d.edges || []; if (!NODES.some(n => n.id === selId)) selId = null;
    TrailPanel.merge(); render(); loaded(d); TrailPanel.paint(); runCheck();
    if ($('#panel')) $('#panel').scrollTop = y; const e = at && document.getElementById(at); if (e && document.activeElement !== e) e.focus({ preventScroll: true });
    const fresh = NODES.filter(n => n.ai_at > before).map(n => document.querySelector('.node[data-id="' + n.id + '"]')).filter(Boolean);
    fresh.forEach(x => x.classList.add('ai-new')); setTimeout(() => fresh.forEach(x => x.classList.remove('ai-new')), 4000);
  }
  // Called whenever the studio has read a trail.
  let wired = false, last = 0;
  function loaded(d) {
    const ai = (d && d.ai) || {}; if (d && d.trail.id !== last) { last = d.trail.id; used = 0; } seen = ai.changed_at || 0; touched = false; show(false);
    if (!wired && $('#ai-note')) {
      wired = true;
      $('#ai-note button').onclick = async () => { if (touched && !await uiConfirm('Neu laden? Was rechts geändert und noch nicht gespeichert ist, geht verloren.', { ok: 'Neu laden' })) return; await follow(true); };
      $('#ai-chip').onclick = $('#b-blank').onclick = () => TrailPanel.open('ai');
      $('#inspector').addEventListener('input', e => { if (selId != null && !e.target.closest('#ai-page')) touched = true; });
      document.addEventListener('visibilitychange', () => { if (timer && !document.hidden) tick(); });
    }
    if (!!timer !== !!ai.on) pulse.on(!!ai.on);
  }

  // ── Two at one part ────────────────────────────────────────────────────────
  // Saves, unless an AI has changed the same thing since it was read here. Then the
  // person decides. What comes back with error 'ai_changed' was not saved; otherwise
  // `ai_at` is the last change of an AI that whoever sits here knows of.
  async function put(path, body, since, what = '') {
    for (let seen = since || 0; ;) {
      const r = await api('PUT', path, { ...body, ai_seen: seen });
      if (!r || r.error !== 'ai_changed') return r && { ...r, ai_at: seen };
      if (!await uiConfirm(what + ' hat eine KI geändert, seit das hier offen ist. Trotzdem speichern, was hier steht?', { ok: 'Trotzdem speichern' })) return r;
      seen = r.ai_at;
    }
  }
  return { html, wire, loaded, put, follow };
})();
