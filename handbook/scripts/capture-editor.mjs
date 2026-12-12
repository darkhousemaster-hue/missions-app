#!/usr/bin/env node
// ── handbook/scripts/capture-editor.mjs ─────────────────────────────────────
// Screenshots for the editor handbook (missions-editor.mysterygames.ch, see
// lib/editor-server.js). Boots the app in a sandbox with the editor on a port
// of its own, imports two demo games into the editor and walks it in every
// language. The pictures are small on purpose (1x, JPEG, cropped): the
// handbook is downloaded through the editor.
//
//   node handbook/scripts/capture-editor.mjs            # all five languages
//   node handbook/scripts/capture-editor.mjs --lang=de

import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import net from 'node:net';
import { boot, PROJECT_ROOT, PASSWORD } from './_fixture.mjs';

const require = createRequire(import.meta.url);
process.env.NODE_PATH = [process.env.NODE_PATH, 'C:/Users/darkh/AppData/Roaming/npm/node_modules'].filter(Boolean).join(';');
require('node:module').Module._initPaths();
const { chromium } = require('playwright');

const OUT_ROOT = join(PROJECT_ROOT, 'handbook', 'screenshots');
const args  = Object.fromEntries(process.argv.slice(2).map(a => a.startsWith('--') ? a.slice(2).split('=') : [a, true]));
const LANGS = args.lang ? [args.lang] : ['de', 'en', 'fr', 'it', 'es'];

const freePort = () => new Promise(res => { const s = net.createServer(); s.unref(); s.listen(0, () => { const { port } = s.address(); s.close(() => res(port)); }); });
const t5 = (de, en, fr, it, es) => ({ de, en, fr, it, es });
const nameFields = (p, o) => Object.fromEntries(Object.entries(o).map(([l, v]) => [`${p}_${l}`, v]));

// ── Two demo games, in the app's export formats ─────────────────────────────
const MS_DEMO = {
  format: 'missions-app-export', version: '1.0', exported: '2026-12-01T09:00:00.000Z',
  missions: [
    { ...nameFields('name', t5('Brunnen-Selfie', 'Fountain selfie', 'Selfie à la fontaine', 'Selfie alla fontana', 'Selfie en la fuente')), mode: 'Altstadt-Rallye', location: 'Baden', media_type: 'photo', points: 10, is_indoor: false,
      ...nameFields('task', t5('Macht ein Selfie mit dem ganzen Team vor dem Brunnen.', 'Take a selfie with the whole team in front of the fountain.', 'Prenez un selfie avec toute l’équipe devant la fontaine.', 'Fate un selfie con tutta la squadra davanti alla fontana.', 'Haced un selfie con todo el equipo delante de la fuente.')) },
    { ...nameFields('name', t5('Stadtturm-Lied', 'Town tower song', 'Chanson de la tour', 'Canzone della torre', 'Canción de la torre')), mode: 'Altstadt-Rallye', location: 'Baden', media_type: 'video', points: 20, is_indoor: false,
      ...nameFields('task', t5('Singt unter dem Stadtturm eine Strophe eines Lieds.', 'Sing a verse of a song under the town tower.', 'Chantez un couplet sous la tour.', 'Cantate una strofa sotto la torre.', 'Cantad una estrofa bajo la torre.')) },
    { ...nameFields('name', t5('Menschenpyramide', 'Human pyramid', 'Pyramide humaine', 'Piramide umana', 'Pirámide humana')), mode: 'Altstadt-Rallye', location: null, media_type: 'photo', points: 15, is_indoor: true,
      ...nameFields('task', t5('Baut eine Menschenpyramide (sicher!) und fotografiert sie.', 'Build a (safe!) human pyramid and take a photo.', 'Construisez une pyramide humaine (en sécurité !) et photographiez-la.', 'Costruite una piramide umana (in sicurezza!) e fotografatela.', 'Construid una pirámide humana (¡con cuidado!) y fotografiadla.')) },
  ],
};
const CR_DEMO = {
  format: 'cityrush-missions-export', version: '1.1', mode_name: 'Bahnhof bis Stadtturm',
  missions: [
    { ...nameFields('name', t5('Bahnhofuhr', 'Station clock', 'Horloge de la gare', 'Orologio della stazione', 'Reloj de la estación')), points: 10, lat: 47.4764, lng: 8.3075, radius_meters: 40, use_map: true, use_gps: true, is_rush: true, has_answer: true, answer_de: '1847',
      ...nameFields('task', t5('In welchem Jahr fuhr hier der erste Zug?', 'In which year did the first train run here?', 'En quelle année le premier train est-il passé ici ?', 'In che anno è passato qui il primo treno?', '¿En qué año pasó aquí el primer tren?')),
      hints: [{ hint_type: 'answer', ...nameFields('text', t5('Schaut auf die Tafel beim Eingang.', 'Look at the sign by the entrance.', 'Regardez le panneau à l’entrée.', 'Guardate il cartello all’ingresso.', 'Mirad el cartel de la entrada.')) }] },
    { ...nameFields('name', t5('Stadtturm-Puzzle', 'Town tower puzzle', 'Puzzle de la tour', 'Puzzle della torre', 'Puzle de la torre')), points: 15, lat: 47.4726, lng: 8.3071, radius_meters: 30, use_map: true, use_gps: true, is_rush: true, use_puzzle: true, puzzle_grid: 3,
      ...nameFields('task', t5('Setzt das Bild des Turms zusammen.', 'Put the picture of the tower together.', 'Reconstituez l’image de la tour.', 'Ricomponete l’immagine della torre.', 'Recomponed la imagen de la torre.')), hints: [] },
    { ...nameFields('name', t5('Code am Brunnen', 'Code at the fountain', 'Code à la fontaine', 'Codice alla fontana', 'Código en la fuente')), points: 20, lat: 47.4731, lng: 8.3066, radius_meters: 30, use_map: true, use_gps: true, use_scan: true, scan_type: 'qr', scan_mode: 'solve', scan_code: 'BRUNNEN-42',
      ...nameFields('task', t5('Findet den QR-Code am Brunnen und scannt ihn.', 'Find the QR code at the fountain and scan it.', 'Trouvez le code QR à la fontaine et scannez-le.', 'Trovate il codice QR alla fontana e scansionatelo.', 'Encontrad el código QR en la fuente y escaneadlo.')), hints: [] },
  ],
};

const vis = (page, sel) => page.evaluate(s => { const el = document.querySelector(s); return !!el && !!el.offsetParent; }, sel);
async function until(f, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await f()) return true; } catch (e) {} await new Promise(r => setTimeout(r, 100)); } return false; }
async function boxOf(page, sel, pad = 0) {
  return page.evaluate(([s, p]) => {
    const el = document.querySelector(s); if (!el) return null;
    const r = el.getBoundingClientRect();
    const x = Math.max(0, r.x - p), y = Math.max(0, r.y - p);
    return { x, y, width: Math.min(innerWidth - x, r.width + 2 * p), height: Math.min(innerHeight - y, r.height + 2 * p) };
  }, [sel, pad]);
}

async function captureLang(ebase, lang, files) {
  const outDir = join(OUT_ROOT, `editor-${lang}`);
  mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome' });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, locale: lang });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.error('  [page]', e.message));
  const manifest = [];
  const shot = async (name, desc, clip) => {
    const file = join(outDir, name + '.jpg');
    await page.screenshot({ path: file, type: 'jpeg', quality: 82, ...(clip ? { clip } : {}) });
    manifest.push({ name, file: `editor-${lang}/${name}.jpg`, desc: desc[lang] });
  };
  try {
    // PIN page
    await page.goto(ebase + '/');
    await page.click(`.pin-langs button[data-lang="${lang}"]`);
    await page.waitForTimeout(200);
    await shot('ed-01-pin', t5('Der PIN-Bildschirm mit der Sprachwahl darunter.', 'The PIN screen with the language choice below.', 'L’écran du PIN avec le choix de la langue en dessous.', 'La schermata del PIN con la scelta della lingua sotto.', 'La pantalla del PIN con la elección de idioma debajo.'), await boxOf(page, '.pin-wrap', 0));
    await page.fill('#pin', PASSWORD);
    await page.click('#t-go');
    await until(() => vis(page, '#s-export-btn'));
    await page.waitForTimeout(400);
    await shot('ed-02-start', t5('Der Editor nach dem Öffnen: noch leer.', 'The editor after opening: still empty.', 'L’éditeur à l’ouverture : encore vide.', 'L’editor appena aperto: ancora vuoto.', 'El editor al abrirlo: todavía vacío.'));

    // MiSSiONS
    await page.setInputFiles('#import-file-input', files.ms);
    await until(() => page.evaluate(() => document.querySelectorAll('#missions-list [id^="mcard-s-"]').length === 3));
    await page.evaluate(() => document.querySelectorAll('.toast').forEach(x => x.remove()));
    await page.waitForTimeout(300);
    await shot('ed-03-missions', t5('MiSSiONS nach dem Import: Modus, Standortfilter, Import und Export.', 'MiSSiONS after the import: mode, location filter, import and export.', 'MiSSiONS après l’import : mode, filtre de lieu, import et export.', 'MiSSiONS dopo l’importazione: modalità, filtro luogo, importa ed esporta.', 'MiSSiONS tras importar: modo, filtro de lugar, importar y exportar.'));
    const firstId = await page.evaluate(() => Number(document.querySelector('#missions-list [id^="mcard-s-"]').id.replace('mcard-s-', '')));
    await page.evaluate(id => editMission(id), firstId);
    await page.waitForSelector('#m-name-de');
    await page.waitForTimeout(400);
    await shot('ed-04-mission', t5('Eine MiSSiON bearbeiten. Oben steht, was erst in der App dazukommt.', 'Editing a MiSSiON. The note at the top says what is added in the app.', 'Modifier une MiSSiON. La note en haut dit ce qui s’ajoute dans l’app.', 'Modificare una MiSSiON. La nota in alto dice cosa si aggiunge nell’app.', 'Editar una MiSSiON. La nota de arriba dice qué se añade en la app.'), await boxOf(page, '#modal-overlay .modal', 0));
    await page.fill('#m-name-de', await page.inputValue('#m-name-de') + ' ');
    await page.evaluate(id => saveEditMission(id), firstId);
    await until(() => page.evaluate(() => !document.getElementById('ed-dirty').hidden));
    await page.evaluate(() => document.querySelectorAll('.toast').forEach(x => x.remove()));
    await page.waitForTimeout(200);
    await shot('ed-05-dirty', t5('Nach einer Änderung: «Nicht exportierte Änderungen» bis zum nächsten Export.', 'After a change: “Changes not exported” until the next export.', 'Après une modification : « Modifications non exportées » jusqu’au prochain export.', 'Dopo una modifica: «Modifiche non esportate» fino alla prossima esportazione.', 'Tras un cambio: «Cambios sin exportar» hasta la próxima exportación.'), { x: 0, y: 0, width: 1280, height: 200 });
    await page.evaluate(() => showAddMode());
    await page.waitForSelector('#ed-name-in');
    await page.fill('#ed-name-in', ({ de: 'Weihnachtsmarkt', en: 'Christmas market', fr: 'Marché de Noël', it: 'Mercatino di Natale', es: 'Mercado navideño' })[lang]);
    await shot('ed-06-mode', t5('Ein neuer Modus braucht im Editor nur einen Namen.', 'In the editor a new mode needs only a name.', 'Dans l’éditeur, un nouveau mode n’a besoin que d’un nom.', 'Nell’editor una nuova modalità ha bisogno solo di un nome.', 'En el editor un modo nuevo solo necesita un nombre.'), await boxOf(page, '#modal-overlay .modal', 0));
    await page.evaluate(() => closeModal());

    // Rail Adventure
    await page.click('#st-cityrush');
    await until(() => vis(page, '#s-cr-empty-import'));
    await page.setInputFiles('#cr-import-file-input', files.cr);
    await until(() => page.evaluate(() => document.querySelectorAll('#cr-missions-list .crms-checkbox').length === 3));
    await page.evaluate(() => document.querySelectorAll('.toast').forEach(x => x.remove()));
    await page.waitForTimeout(500);
    await shot('ed-07-cr', t5('Rail Adventure nach dem Import: der Modus aus der Datei mit seinen Missionen.', 'Rail Adventure after the import: the mode from the file with its missions.', 'Rail Adventure après l’import : le mode du fichier avec ses missions.', 'Rail Adventure dopo l’importazione: la modalità del file con le sue missioni.', 'Rail Adventure tras importar: el modo del archivo con sus misiones.'));
    const puzzleId = await page.evaluate(() => fetch('/api/cr/missions?mode_id=' + currentCrModeId).then(r => r.json()).then(l => l.find(m => m.use_puzzle).id));
    await page.evaluate(id => editCrMission(id), puzzleId);
    await page.waitForSelector('#cr-name-de');
    await page.waitForTimeout(600);
    await page.evaluate(() => { const n = [...document.querySelectorAll('#modal-content .ed-note')].find(x => x.offsetParent); if (n) n.scrollIntoView({ block: 'center' }); });
    await page.waitForTimeout(300);
    await shot('ed-08-cr-puzzle', t5('Bei Bildern sagt der Editor, dass sie in der App dazukommen.', 'Where a picture belongs, the editor says it is added in the app.', 'Là où une image est prévue, l’éditeur indique qu’elle s’ajoute dans l’app.', 'Dove serve un’immagine, l’editor dice che si aggiunge nell’app.', 'Donde va una imagen, el editor indica que se añade en la app.'), await boxOf(page, '#modal-overlay .modal', 0));
    await page.evaluate(() => closeModal());
  } finally {
    await browser.close();
  }
  writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`[editor/${lang}] ${manifest.length} shots → ${outDir}`);
}

(async () => {
  process.env.EDITOR_PORT = String(await freePort());
  const tmp = mkdtempSync(join(tmpdir(), 'editor-demo-'));
  const files = { ms: join(tmp, 'altstadt-rallye.json'), cr: join(tmp, 'bahnhof-bis-stadtturm.json') };
  writeFileSync(files.ms, JSON.stringify(MS_DEMO, null, 2));
  writeFileSync(files.cr, JSON.stringify(CR_DEMO, null, 2));
  const f = await boot({ seedData: false });
  try {
    const ebase = `http://127.0.0.1:${process.env.EDITOR_PORT}`;
    await until(async () => (await fetch(ebase + '/robots.txt').catch(() => null))?.ok, 10000);
    for (const lang of LANGS) await captureLang(ebase, lang, files);
  } finally {
    f.cleanup();
  }
})().catch(e => { console.error(e); process.exit(1); });
