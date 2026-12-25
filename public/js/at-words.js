/* The player's own words, in every language a trail can have. The story itself
 * is not here: that comes from the studio, already in the team's language.
 *
 * T('key', { n: 2 }) gives the text in the team's language, with {n} filled in.
 * Where one and many differ, 'key_1' is used when n is 1. The team is spoken to
 * as a group: ihr, vous, voi, vosotros. */
'use strict';
const AT_WORDS = {
  close: { de: 'Schliessen', en: 'Close', fr: 'Fermer', it: 'Chiudi', es: 'Cerrar' },
  go_back: { de: 'Zurück', en: 'Back', fr: 'Retour', it: 'Indietro', es: 'Atrás' },
  skip: { de: 'Überspringen', en: 'Skip', fr: 'Passer', it: 'Saltare', es: 'Saltar' },
  hint_in: { de: 'Hinweis in {m} Min.', en: 'Hint in {m} min', fr: 'Indice dans {m} min', it: 'Indizio tra {m} min', es: 'Pista en {m} min' },

  offline: { de: 'Gerade keine Verbindung. Bitte gleich nochmals versuchen.', en: 'No connection right now. Please try again in a moment.', fr: 'Pas de connexion pour l’instant. Réessayez dans un moment.', it: 'Nessuna connessione al momento. Riprovate tra poco.', es: 'Ahora no hay conexión. Volved a intentarlo en un momento.' },

  // the code on the sign, for every riddle that is not typed
  code_btn: { de: 'Code vom Schild eintippen', en: 'Type the code from the sign', fr: 'Saisir le code du panneau', it: 'Inserire il codice del cartello', es: 'Escribir el código del cartel' },
  code_title: { de: 'Code vom Schild', en: 'Code from the sign', fr: 'Code du panneau', it: 'Codice del cartello', es: 'Código del cartel' },
  code_note: { de: 'Steht am Posten. Er funktioniert immer.', en: 'It is at the spot, and it always works.', fr: 'Il est affiché sur place et fonctionne toujours.', it: 'Si trova sul posto e funziona sempre.', es: 'Está en el lugar y funciona siempre.' },
  code_eg: { de: 'z. B. PFALZ-74', en: 'e.g. PFALZ-74', fr: 'p. ex. PFALZ-74', it: 'ad es. PFALZ-74', es: 'p. ej. PFALZ-74' },

  // what a team carries
  ring: { de: 'Eure Sammlung', en: 'Your collection', fr: 'Votre collection', it: 'La vostra collezione', es: 'Vuestra colección' },
  ring_count: { de: '{n} von {t} Gegenständen', en: '{n} of {t} objects', fr: '{n} objets sur {t}', it: '{n} oggetti su {t}', es: '{n} de {t} objetos' },
  ring_empty: { de: 'Noch hängt hier nichts. Was ihr unterwegs bekommt, findet ihr an diesem Platz wieder.', en: 'Nothing here yet. Whatever you are given along the way will be waiting in this place.', fr: 'Rien pour l’instant. Tout ce que vous recevrez en chemin se retrouvera ici.', it: 'Qui non c’è ancora nulla. Quello che riceverete lungo la strada lo ritroverete qui.', es: 'Todavía no hay nada. Lo que recibáis por el camino os esperará aquí.' },
  gain: { de: 'Neu in eurer Sammlung', en: 'New in your collection', fr: 'Nouveau dans votre collection', it: 'Nuovo nella vostra collezione', es: 'Nuevo en vuestra colección' },
  gain_take: { de: 'Mitnehmen', en: 'Take it with you', fr: 'Emporter', it: 'Portare con voi', es: 'Llevároslo' },

  // the lock: objects and the places they belong
  lock_how: { de: 'Tippt einen Gegenstand an und dann die Stelle, an die er gehört.', en: 'Tap an object, then the place where it belongs.', fr: 'Touchez un objet, puis l’endroit où il va.', it: 'Toccate un oggetto e poi il posto a cui appartiene.', es: 'Tocad un objeto y después el lugar al que pertenece.' },
  lock_things: { de: 'Eure Gegenstände', en: 'Your objects', fr: 'Vos objets', it: 'I vostri oggetti', es: 'Vuestros objetos' },
  lock_none: { de: 'Ihr habt noch nichts, das hierher passt.', en: 'You have nothing yet that fits here.', fr: 'Vous n’avez encore rien qui aille ici.', it: 'Non avete ancora nulla che vada bene qui.', es: 'Todavía no tenéis nada que encaje aquí.' },
  lock_in_hand: { de: '{thing} in der Hand. Jetzt die Stelle antippen.', en: '{thing} in your hand. Now tap the place.', fr: '{thing} en main. Touchez maintenant l’endroit.', it: '{thing} in mano. Ora toccate il posto.', es: '{thing} en la mano. Ahora tocad el lugar.' },
  lock_put: { de: '{thing} steckt jetzt bei „{place}“.', en: '{thing} is now at “{place}”.', fr: '{thing} est maintenant à « {place} ».', it: '{thing} ora è su «{place}».', es: '{thing} está ahora en «{place}».' },
  lock_back: { de: '{thing} liegt wieder bei euren Gegenständen.', en: '{thing} is back with your objects.', fr: '{thing} est de retour parmi vos objets.', it: '{thing} è di nuovo tra i vostri oggetti.', es: '{thing} vuelve a estar entre vuestros objetos.' },
  lock_place: { de: 'Stelle {n}', en: 'Place {n}', fr: 'Endroit {n}', it: 'Posto {n}', es: 'Lugar {n}' },
  lock_is_empty: { de: '{place}: leer', en: '{place}: empty', fr: '{place} : vide', it: '{place}: vuoto', es: '{place}: vacío' },
  lock_is_open: { de: '{place}: ist schon offen', en: '{place}: already open', fr: '{place} : déjà ouvert', it: '{place}: già aperto', es: '{place}: ya está abierto' },
  lock_holds: { de: '{place}: {thing}', en: '{place}: {thing}', fr: '{place} : {thing}', it: '{place}: {thing}', es: '{place}: {thing}' },
  lock_left: { de: 'Noch {n} Stellen leer', en: '{n} places still empty', fr: 'Encore {n} endroits vides', it: 'Ancora {n} posti vuoti', es: 'Faltan {n} lugares' },
  lock_left_1: { de: 'Noch eine Stelle leer', en: 'One place still empty', fr: 'Encore un endroit vide', it: 'Ancora un posto vuoto', es: 'Falta un lugar' },
  lock_try: { de: 'Ausprobieren', en: 'Try it', fr: 'Essayer', it: 'Provare', es: 'Probar' },
  lock_wrong: { de: '{n} von {t} stimmen. Welche, müsst ihr selbst herausfinden.', en: '{n} of {t} are right. Which ones is for you to find out.', fr: '{n} sur {t} sont justes. À vous de trouver lesquels.', it: '{n} su {t} sono giusti. Quali, dovete scoprirlo voi.', es: '{n} de {t} son correctos. Cuáles, os toca descubrirlo.' },
  lock_wrong_1: { de: 'Eins von {t} stimmt. Welches, müsst ihr selbst herausfinden.', en: 'One of {t} is right. Which one is for you to find out.', fr: 'Un sur {t} est juste. À vous de trouver lequel.', it: 'Uno su {t} è giusto. Quale, dovete scoprirlo voi.', es: 'Uno de {t} es correcto. Cuál, os toca descubrirlo.' },
  lock_wrong_0: { de: 'Noch stimmt nichts davon.', en: 'None of it is right yet.', fr: 'Rien n’est encore juste.', it: 'Ancora nulla è giusto.', es: 'Todavía no hay nada correcto.' },
  lock_missing: { de: 'Euch fehlen noch {n} Gegenstände. Sie liegen bei etwas, das ihr noch nicht gelöst habt.', en: 'You are still missing {n} objects. They are with something you have not solved yet.', fr: 'Il vous manque encore {n} objets. Ils se trouvent là où vous n’avez pas encore résolu l’énigme.', it: 'Vi mancano ancora {n} oggetti. Sono legati a qualcosa che non avete ancora risolto.', es: 'Todavía os faltan {n} objetos. Están en algo que aún no habéis resuelto.' },
  lock_missing_1: { de: 'Euch fehlt noch ein Gegenstand. Er liegt bei etwas, das ihr noch nicht gelöst habt.', en: 'You are still missing one object. It is with something you have not solved yet.', fr: 'Il vous manque encore un objet. Il se trouve là où vous n’avez pas encore résolu l’énigme.', it: 'Vi manca ancora un oggetto. È legato a qualcosa che non avete ancora risolto.', es: 'Todavía os falta un objeto. Está en algo que aún no habéis resuelto.' },
  lock_opens: { de: 'Es öffnet sich.', en: 'It opens.', fr: 'Ça s’ouvre.', it: 'Si apre.', es: 'Se abre.' },
};
let AT_LANG = 'de';
function setWords(lang) { AT_LANG = ['de', 'en', 'fr', 'it', 'es'].includes(lang) ? lang : 'de'; }
function T(key, vars) {
  const n = vars && vars.n, row = (n !== undefined && AT_WORDS[key + '_' + n]) || AT_WORDS[key];
  if (!row) return key;
  return (row[AT_LANG] || row.de).replace(/\{(\w+)\}/g, (all, k) => vars && vars[k] !== undefined ? vars[k] : all);
}
