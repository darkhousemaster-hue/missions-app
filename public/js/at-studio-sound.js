/* Music and short sounds of a trail, in the studio: the page "Ton" of the trail's
 * settings, and the choice "Musik" at every part.
 *
 * A classic script, loaded after at-studio-tools.js and before at-studio-trail.js.
 * That one holds the draft: what is changed here is saved with the trail, and only
 * then can a part choose it. */
'use strict';
const SoundPage = (() => {
  const css = `
.pieces{list-style:none;margin:0 0 9px;padding:0}
.piece{padding:7px 0}
.piece + .piece{border-top:1px solid var(--line-soft)}
.piece .head{display:flex;align-items:center;gap:9px}
.piece .ph{flex:1;display:flex;align-items:center;gap:8px;min-width:0;min-height:38px;padding:3px 5px 3px 7px;border-radius:var(--r-sm);text-align:left}
.piece .ph:hover{background:var(--surface)}
.piece .ph .c{flex:1;min-width:0}
.piece .ph b{display:block;overflow:hidden;font:600 13px/1.3 var(--body);color:var(--ink);text-overflow:ellipsis;white-space:nowrap}
.piece .ph .c span{display:block;font:400 11.5px/1.35 var(--body);color:var(--ink-2)}
.piece .ph svg{flex:0 0 auto;width:15px;height:15px;stroke:var(--ink-2);stroke-width:1.9;fill:none;stroke-linecap:round;stroke-linejoin:round;transition:transform .18s var(--ease)}
.piece .ph[aria-expanded=true] svg{transform:rotate(180deg)}
.piece .pb{padding:12px 0 6px}
.piece .pb .fld:last-of-type{margin-bottom:12px}
.vplay.ear{display:flex;align-items:center;gap:7px;flex:0 0 auto;min-width:74px;height:30px;padding:0 9px 0 6px;border-radius:var(--r-sm);background:var(--surface);font:600 11px/1 var(--mono);font-variant-numeric:tabular-nums;color:var(--ink)}
.vplay.ear:hover{background:var(--raised)}
.vplay.ear svg{width:16px;height:16px;fill:var(--accent-hi)}
.loopline{display:flex;align-items:center;gap:7px;font:400 12.5px/1.3 var(--body);color:var(--ink-2)}
.loopline .inp{flex:0 0 74px;text-align:center;font-variant-numeric:tabular-nums}
.sndbtns{display:flex;flex-wrap:wrap;gap:7px;margin-top:9px}
.sndbtns .btn{min-height:32px}
.shorts{list-style:none;margin:0;padding:0}
.shorts li{display:flex;align-items:center;gap:7px;min-height:42px}
.shorts li + li{border-top:1px solid var(--line-soft)}
.shorts .nm{flex:1;min-width:0;font:500 13px/1.3 var(--body);color:var(--ink)}
.shorts .x{flex:0 0 auto;display:grid;place-items:center;width:30px;height:30px;border-radius:var(--r-sm);color:var(--ink-2)}
.shorts .x:hover{color:var(--ink);background:var(--surface)}
.shorts .x svg{width:15px;height:15px;stroke:currentColor;stroke-width:1.8;fill:none;stroke-linecap:round;stroke-linejoin:round}
.sndadd{display:inline-flex;align-items:center;gap:7px;min-height:34px;padding-left:10px}
.sndadd svg{flex:0 0 auto;width:15px;height:15px;stroke:currentColor;stroke-width:2;fill:none;stroke-linecap:round}
@media (prefers-reduced-motion:reduce){.piece .ph svg{transition:none}}
`;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));

  const SHORT = [['solved', 'Rätsel gelöst'], ['wrong', 'Falsche Antwort'], ['gain', 'Gegenstand bekommen'], ['hint', 'Neuer Hinweis']];
  const TIMES = [0, 1, 2, 3, 4, 5, 6, 8, 10], often = n => n ? (n === 1 ? 'einmal' : n + '-mal') : 'ohne Ende', first = t => t.charAt(0).toUpperCase() + t.slice(1);
  const LONGEST = 5;                         // seconds of a short sound
  const comma = (n, places) => String(Math.round(n * 10 ** places) / 10 ** places).replace('.', ',');
  const chevron = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg>';
  const none = () => ({ music: [], start: '', effects: Object.fromEntries(SHORT.map(s => [s[0], ''])) });
  const of = d => d.sound || none();
  let use = null, openId = '';               // the draft's two hands, and the piece whose settings are open
  const change = fn => use.change(d => { const s = of(d); fn(s); d.sound = s.music.length || SHORT.some(([k]) => s.effects[k]) ? s : null; });
  const name = m => m.title || m.id;

  // ── Looking into a file ────────────────────────────────────────────────────
  // How long it is, and from where to where there is something to hear: MP3 and
  // AAC put a little silence at both ends, which would be a gap at every repeat.
  // A browser that can not look inside still says how long it is.
  const DEEP = typeof AudioContext === 'function'; let ac = null; const looked = new Map();
  function look(path) {
    if (!looked.has(path)) {
      if (DEEP) ac = ac || new AudioContext();
      looked.set(path, DEEP ? fetch('/uploads/' + path).then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b)) : lengthOf(path).then(duration => ({ duration })));
      looked.get(path).catch(() => looked.delete(path));
      if (looked.size > 3) looked.delete(looked.keys().next().value);
    }
    return looked.get(path);
  }
  function heardIn(buf) {
    if (!buf.getChannelData) return [0, buf.duration];
    const HUSH = 0.001, sides = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c)), loud = i => sides.some(s => Math.abs(s[i]) > HUSH);
    let a = 0, z = buf.length - 1;
    while (a < z && !loud(a)) a++;
    while (z > a && !loud(z)) z--;
    return z > a ? [Math.round(a / buf.sampleRate * 1000) / 1000, Math.round((z + 1) / buf.sampleRate * 1000) / 1000] : [0, buf.duration];
  }

  // ── The page ───────────────────────────────────────────────────────────────
  const html = () => '<div class="lookpart"><div class="lookhead"><span class="lab" id="sn-m">Musik</span>' + tipdot('sn-music') + '</div><div id="sn-list"></div></div>'
    + '<div class="fld" id="sn-from"><label class="lab" for="sn-start">Am Anfang</label>' + tipdot('sn-start') + '<select class="sel" id="sn-start"></select></div>'
    + '<div class="lookpart"><div class="lookhead"><span class="lab" id="sn-x">Kurze Töne</span>' + tipdot('sn-effects') + '</div><ul class="shorts" id="sn-short" aria-labelledby="sn-x"></ul></div>'
    + '<input type="file" id="sn-file" hidden accept=".mp3,.m4a,.aac,.wav,audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/wav" aria-label="Aufnahme"><p class="hint err" id="sn-e" role="alert"></p>';

  const facts = (m, s) => { const n = NODES.filter(x => x.music === m.id).length; return (n ? plural(n, 'Baustein', 'Bausteine') + (s.start === m.id ? ' und am Anfang' : '') : s.start === m.id ? 'Am Anfang' : 'Noch bei keinem Baustein') + ' · ' + often(m.plays); };
  function body(m) {
    const times = TIMES.includes(m.plays) ? TIMES : [...TIMES, m.plays].sort((a, b) => a - b);
    return '<div class="pb" id="sn-b">' + toolField('Titel', 'sn-t', m.title, { max: 80, tip: 'sn-title' })
      + '<div class="fld"><label class="lab" for="sn-v">Lautstärke</label>' + tipdot('sn-volume') + '<div class="range"><input type="range" id="sn-v" min="5" max="100" step="5" value="' + Math.round(m.volume * 100) + '"><output id="sn-v-o" for="sn-v"></output></div></div>'
      + '<div class="fld"><label class="lab" for="sn-p">Wie oft es spielt</label>' + tipdot('sn-plays') + '<select class="sel" id="sn-p">' + times.map(n => '<option value="' + n + '"' + (n === m.plays ? ' selected' : '') + '>' + first(often(n)) + '</option>').join('') + '</select></div>'
      + '<div class="fld" role="group" aria-labelledby="sn-l"><span class="lab" id="sn-l">Im Kreis</span>' + tipdot('sn-loop') + '<div class="loopline"><label for="sn-a">von</label><input class="inp" id="sn-a" inputmode="decimal" maxlength="9" autocomplete="off" aria-describedby="sn-l-e"><label for="sn-z">bis</label><input class="inp" id="sn-z" inputmode="decimal" maxlength="9" autocomplete="off" aria-describedby="sn-l-e"><span>Sekunden</span></div>'
      + '<p class="hint err" id="sn-l-e"></p>' + (DEEP ? '<div class="sndbtns"><button type="button" class="btn" data-s="join">Übergang anhören</button><button type="button" class="btn" data-s="trim">Stille weglassen</button></div>' : '') + '<p class="hint" id="sn-l-h" role="status" style="color:var(--ink-2)"></p></div>'
      + '<div class="sndbtns"><button type="button" class="btn" data-s="swap">Datei ersetzen</button><button type="button" class="btn" data-s="drop">Stück löschen</button></div></div>';
  }
  const pieceOf = id => of(use.current()).music.find(m => m.id === id);

  // The lists are drawn anew when something comes or goes, not while somebody types.
  function draw(focus) {
    const s = of(use.current()), list = $('#sn-list');
    list.innerHTML = (s.music.length ? '<ul class="pieces">' + s.music.map(m => '<li class="piece" data-piece="' + m.id + '"><div class="head"><button type="button" class="vplay ear" data-s="play"></button>'
        + '<button type="button" class="ph" data-s="open" aria-expanded="' + (m.id === openId) + '"' + (m.id === openId ? ' aria-controls="sn-b"' : '') + '><span class="c"><b></b><span></span></span>' + chevron + '</button></div>' + (m.id === openId ? body(m) : '') + '</li>').join('') + '</ul>'
      : '<p class="hint" style="margin:0 0 9px;color:var(--ink-2)">Noch keine Musik. Ein Stück läuft ohne Lücke im Kreis und geht weich ins nächste über.</p>')
      + '<button type="button" class="btn sndadd" data-s="add"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5.5v13M5.5 12h13"/></svg>Musikstück hinzufügen</button>';
    list.querySelectorAll('.piece').forEach(li => {
      const id = li.dataset.piece, m = pieceOf(id);
      earButton(li.querySelector('[data-s=play]'), m.file, name(m), fault, () => (pieceOf(id) || m).volume);
      li.querySelector('[data-s=open]').onclick = () => { openId = openId === id ? '' : id; quietNow(); draw('[data-piece="' + id + '"] [data-s=open]'); };
      if (id === openId) wirePiece(li, id);
    });
    list.querySelector('[data-s=add]').onclick = e => pick(e.currentTarget, add);
    $('#sn-start').innerHTML = '<option value="">Stille</option>' + s.music.map(m => '<option value="' + m.id + '">' + esc(name(m)) + '</option>').join('');
    $('#sn-from').hidden = !s.music.length;
    $('#sn-short').innerHTML = SHORT.map(([k, label]) => '<li data-short="' + k + '"><span class="nm">' + label + '</span>' + (s.effects[k] ? '<button type="button" class="vplay ear" data-s="play"></button><button type="button" class="btn" data-s="pick" aria-label="' + label + ': ersetzen">Ersetzen</button><button type="button" class="x" data-s="drop" aria-label="' + label + ': löschen" title="Löschen">' + glyph('del') + '</button>'
      : '<button type="button" class="btn" data-s="pick" aria-label="' + label + ': Ton wählen">Ton wählen</button>') + '</li>').join('');
    $('#sn-short').querySelectorAll('li').forEach(li => {
      const k = li.dataset.short, label = SHORT.find(x => x[0] === k)[1], play = li.querySelector('[data-s=play]');
      li.querySelector('[data-s=pick]').onclick = e => pick(e.currentTarget, (path, f, buf) => {
        if (buf.duration > LONGEST) return fault('Das ist kein kurzer Ton: Er dauert ' + clock(buf.duration) + '. Es gehen höchstens ' + LONGEST + ' Sekunden.');
        change(x => { x.effects[k] = path; }); draw('[data-short="' + k + '"] [data-s=play]');
      });
      if (!play) return;
      earButton(play, s.effects[k], label, fault);
      li.querySelector('[data-s=drop]').onclick = async () => {
        if (!await uiConfirm('Den Ton „' + label + '“ löschen?', { ok: 'Löschen' })) return;
        quietNow(); change(x => { x.effects[k] = ''; }); draw('[data-short="' + k + '"] [data-s=pick]');
      };
    });
    paint();
    const e = focus && document.querySelector('#panel ' + focus); if (e) e.focus();
  }
  function wirePiece(li, id) {
    const set = fn => change(s => { const m = s.music.find(x => x.id === id); if (m) fn(m); });
    $('#sn-t').oninput = e => set(m => { m.title = e.target.value; });
    $('#sn-v').oninput = e => { set(m => { m.volume = Number(e.target.value) / 100; }); if (ear.src.endsWith(pieceOf(id).file)) ear.volume = Number(e.target.value) / 100; };
    $('#sn-p').onchange = e => set(m => { m.plays = Number(e.target.value); });
    const a = $('#sn-a'), z = $('#sn-z'), err = t => { $('#sn-l-e').textContent = t || ''; [a, z].forEach(x => { if (t) x.setAttribute('aria-invalid', 'true'); else x.removeAttribute('aria-invalid'); }); }, note = t => { const p = $('#sn-l-h'); if (p) p.textContent = t || ''; };
    const whole = m => m.loop || (long ? [0, long] : null), was = pieceOf(id).loop; let long = 0;
    const show = () => { const m = pieceOf(id), at = m && whole(m); if (at) { a.value = comma(at[0], 3); z.value = comma(at[1], 3); } };
    let touched = false; show();
    look(pieceOf(id).file).then(b => { long = b.duration; if (!a.isConnected) return; if (!a.value) show(); else if (touched) { set(m => { m.loop = was; }); typed(); } }, () => {});      // typed before it was known how long the piece is
    // Two numbers that make no loop are not taken over, and it says why.
    const typed = () => {
      touched = true; const [x, y] = [a, z].map(f => { const t = f.value.trim().replace(',', '.'); return /^\d+(\.\d*)?$/.test(t) ? Number(t) : NaN; }); note('');
      if (Number.isNaN(x) || Number.isNaN(y)) return err('Zwei Zahlen, zum Beispiel 0,5 und 82,8.');
      if (long && y > long + .01) return err('Das Stück ist nur ' + comma(long, 2) + ' Sekunden lang.');
      if (y - x < 1) return err('„bis“ muss mindestens eine Sekunde nach „von“ liegen.');
      err(''); set(m => { m.loop = [x, y]; });
    };
    a.oninput = z.oninput = typed;
    // Left like that, the last two that made one come back, but not on the way from
    // the one field to the other.
    a.onblur = z.onblur = e => { if (e.relatedTarget !== a && e.relatedTarget !== z && a.hasAttribute('aria-invalid')) { err(''); show(); } };
    const file = () => pieceOf(id).file, lost = () => err('Die Datei lässt sich nicht lesen.');
    if (DEEP) li.querySelector('[data-s=trim]').onclick = async e => {
      const b = await busy(e.currentTarget, () => look(file())).catch(lost); if (!b || !a.isConnected) return;
      // Without silence nothing changes: a loop set by hand is better than the whole file.
      const at = heardIn(b), still = at[0] + b.duration - at[1] < .02; if (!still) set(m => { m.loop = at; }); err(''); show();
      note(still ? 'Am Anfang und am Ende ist keine Stille. Die Zahlen bleiben, wie sie sind.' : 'Weggelassen: ' + comma(at[0], 2) + ' Sekunden am Anfang und ' + comma(b.duration - at[1], 2) + ' am Ende.');
    };
    if (DEEP) li.querySelector('[data-s=join]').onclick = e => join(e.currentTarget, id, whole, lost);
    li.querySelector('[data-s=swap]').onclick = e => pick(e.currentTarget, (path, f, b) => { set(m => { m.file = path; m.loop = heardIn(b); }); draw('[data-piece="' + id + '"] [data-s=swap]'); });
    li.querySelector('[data-s=drop]').onclick = async () => {
      const m = pieceOf(id), n = NODES.filter(x => x.music === id).length;
      if (!await uiConfirm('„' + name(m) + '“ löschen?' + (n ? ' ' + (n === 1 ? 'Ein Baustein spielt' : n + ' Bausteine spielen') + ' es. Dort läuft danach weiter, was vorher lief.' : ''), { ok: 'Löschen' })) return;
      quietNow(); openId = ''; change(s => { s.music = s.music.filter(x => x.id !== id); if (s.start === id) s.start = ''; }); draw('[data-s=add]');
    };
  }
  // The place where a piece begins again: three seconds before it, four after.
  async function join(b, id, whole, lost) {
    if (hearing && hearing.at === b) return quietNow();
    quietNow();
    const buf = await busy(b, () => look(pieceOf(id).file)).catch(lost); if (!buf || !b.isConnected) return;
    const m = pieceOf(id), [from, to] = whole(m) || [0, buf.duration], before = Math.min(3, (to - from) / 2), src = ac.createBufferSource(), g = ac.createGain(), word = b.textContent;
    await ac.resume().catch(() => {}); quietNow();
    src.buffer = buf; src.loop = true; src.loopStart = from; src.loopEnd = Math.min(to, buf.duration); src.connect(g); g.connect(ac.destination); g.gain.value = m.volume;
    const end = ac.currentTime + before + 4; g.gain.setValueAtTime(m.volume, end - .8); g.gain.linearRampToValueAtTime(0, end);
    src.start(0, src.loopEnd - before); src.stop(end); b.textContent = 'Anhalten';
    // A button that is gone falls silent.
    const gone = setInterval(() => { if (!b.isConnected) quietNow(); }, 200);
    const mine = hearing = Object.assign(() => { clearInterval(gone); if (hearing === mine) hearing = null; try { src.stop(); } catch (x) { /* it has ended */ } b.textContent = word; }, { at: b });
    src.onended = () => { if (hearing === mine) mine(); };
  }

  // ── Files ──────────────────────────────────────────────────────────────────
  const fault = t => { const p = $('#sn-e'); if (p) p.textContent = t || ''; };
  async function busy(b, fn) { const word = b.innerHTML; b.setAttribute('aria-busy', 'true'); b.textContent = 'Lädt …'; try { return await fn(); } finally { b.removeAttribute('aria-busy'); b.innerHTML = word; } }
  // Uploads a sound for one of the buttons, and looks into it before it is taken:
  // what the browser can not read, a phone will not play either.
  function pick(b, then) {
    const inp = $('#sn-file'); fault(''); inp.value = '';
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f || b.getAttribute('aria-busy')) return;
      if (f.size > 20 * 1048576) return fault(SOUND_ERR.sound_too_large);
      quietNow(); let r, buf = null;
      await busy(b, async () => {
        const go = () => { const fd = new FormData(); fd.append('file', f); return sendWithProgress('/api/at/sound', fd, p => { if (p < 1) b.textContent = 'Lädt … ' + Math.round(p * 100) + ' %'; }); };
        r = await go(); if (r.status === 401) try { await gate(); r = await go(); } catch (e) { /* nobody logged in */ }
        if (r.body.path) buf = await look(r.body.path).catch(() => null);
      });
      if (!b.isConnected) return;
      if (!r.body.path) return fault(SOUND_ERR[r.body.error] || (r.status === 413 ? SOUND_ERR.sound_too_large : 'Der Upload hat nicht geklappt.'));
      if (!buf) return fault('Diese Datei lässt sich nicht abspielen. Am sichersten ist eine MP3-Datei.');
      then(r.body.path, f, buf);
    };
    inp.click();
  }
  function add(path, f, buf) {
    const title = f.name.replace(/\.[^.]*$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80), taken = new Set(['none', ...of(use.current()).music.map(m => m.id), ...NODES.map(n => n.music)]);
    const base = title.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20).replace(/-+$/, '') || 'stueck';
    let id = base; for (let i = 2; taken.has(id); i++) id = base + '-' + i;
    change(s => { s.music.push({ id, title: first(title), file: path, volume: 0.6, loop: heardIn(buf), plays: 3 }); if (s.music.length === 1) s.start = id; });
    openId = id; draw('#sn-t');
  }

  // ── What follows from the draft ────────────────────────────────────────────
  function paint() {
    const s = of(use.current()); if (!$('#sn-list')) return;
    document.querySelectorAll('.piece').forEach(li => {
      const m = s.music.find(x => x.id === li.dataset.piece); if (!m) return;
      li.querySelector('.ph b').textContent = name(m); li.querySelector('.ph .c span').textContent = facts(m, s);
      const o = [...$('#sn-start').options].find(x => x.value === m.id); if (o) o.textContent = name(m);
      if (m.id === openId) $('#sn-v-o').textContent = Math.round(m.volume * 100) + ' %';
    });
    $('#sn-start').value = s.start;
  }
  function wire(hands) {
    use = hands; if (!pieceOf(openId)) openId = '';
    draw(); $('#sn-start').onchange = e => change(s => { s.start = e.target.value; });
  }

  // ── At a part ──────────────────────────────────────────────────────────────
  // Only what is saved with the trail can be chosen, and a trail without music has
  // no such field.
  function choice(n) {
    const all = ((TRAIL && TRAIL.sound) || {}).music || []; if (!all.length) return '';
    const o = (v, t) => '<option value="' + esc(v) + '"' + ((n.music || '') === v ? ' selected' : '') + '>' + esc(t) + '</option>';
    return '<div class="fld"><label class="lab" for="f-music">Musik</label>' + tipdot('music') + '<select class="sel" id="f-music">' + o('', 'Läuft weiter') + o('none', 'Stille') + all.map(m => o(m.id, name(m))).join('') + '</select></div>';
  }
  return { html, wire, paint, choice };
})();
