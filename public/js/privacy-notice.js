// The privacy notice: the first thing a player sees after joining, once per
// game on each phone (play.html and cityrush.html).
//
// The 48 hours are a promise the server keeps: GAME_KEEP_HOURS in server.js
// deletes the game after that time. Change both together. The app itself sends
// no email; the staff download the photos and send them.
(function (w) {
  'use strict';

  const KEY = 'm_privacy';   // the game this phone has confirmed the notice for
  const TEXT = {
    de: { title: 'Datenschutz', ok: 'Verstanden',
      photos: 'Nach dem Spiel bekommt eure Gruppe ihre Fotos per E-Mail.',
      deleted: 'Nach 48 Stunden wird alles automatisch gelöscht.' },
    en: { title: 'Privacy Policy', ok: 'Got it',
      photos: 'After the game, your group will receive its photos by email.',
      deleted: 'After 48 hours, everything is deleted automatically.' },
    fr: { title: 'Protection des données', ok: 'Compris',
      photos: 'Après la partie, votre groupe recevra ses photos par e-mail.',
      deleted: 'Après 48 heures, tout est supprimé automatiquement.' },
    it: { title: 'Protezione dei dati', ok: 'Ho capito',
      photos: 'Dopo la partita il vostro gruppo riceverà le sue foto via e-mail.',
      deleted: 'Dopo 48 ore tutto viene eliminato automaticamente.' },
    es: { title: 'Protección de datos', ok: 'Entendido',
      photos: 'Después de la partida, vuestro grupo recibirá sus fotos por correo electrónico.',
      deleted: 'Después de 48 horas, todo se elimina automáticamente.' },
    zh: { title: '隐私政策', ok: '知道了',
      photos: '游戏结束后，你们的小组会通过电子邮件收到照片。',
      deleted: '48 小时后，所有内容都会自动删除。' },
  };

  // Resolves once the player has confirmed the notice, or straight away when
  // this phone already has for this game. lang is a built-in language; a
  // location's own language passes the one it is based on.
  w.privacyNotice = async function (gameId, lang) {
    try { if (localStorage.getItem(KEY) === String(gameId)) return; } catch (e) {}
    const code = TEXT[lang] ? lang : 'de', t = TEXT[code];
    await w.uiDialog({
      title: t.title, message: [t.photos, t.deleted], ok: t.ok, lang: code,
      cancel: false, large: true, backdrop: false,
    });
    try { localStorage.setItem(KEY, String(gameId)); } catch (e) {}
  };
})(window);
