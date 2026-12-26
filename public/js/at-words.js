/* The player's own words, in every language a trail can have. The story itself
 * is not here: that comes from the studio, already in this phone's language.
 *
 * T('key', { n: 2 }) gives the text in this phone's language, with {n} filled
 * in, and T('key', null, 'fr') in another one. Where one and many differ,
 * 'key_1' is used when n is 1. The team is spoken to as a group: ihr, vous, voi,
 * vosotros. */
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

  go_on: { de: 'Weiter', en: 'Continue', fr: 'Continuer', it: 'Avanti', es: 'Continuar' },
  wrong: { de: 'Das ist es nicht. Schaut nochmals genau hin.', en: 'That is not it. Take another close look.', fr: 'Ce n’est pas ça. Regardez encore une fois de près.', it: 'Non è questo. Guardate ancora una volta con attenzione.', es: 'No es eso. Volved a mirar con atención.' },

  // a talk with a figure, and a question with choices
  talk: { de: 'Gespräch', en: 'Conversation', fr: 'Conversation', it: 'Conversazione', es: 'Conversación' },
  talk_with: { de: 'Gespräch mit {who}', en: 'Conversation with {who}', fr: 'Conversation avec {who}', it: 'Conversazione con {who}', es: 'Conversación con {who}' },
  talk_you: { de: 'Ihr', en: 'You', fr: 'Vous', it: 'Voi', es: 'Vosotros' },
  talk_left: { de: 'Ihr könnt noch {n} Fragen stellen', en: 'You can ask {n} more questions', fr: 'Vous pouvez encore poser {n} questions', it: 'Potete fare ancora {n} domande', es: 'Podéis hacer {n} preguntas más' },
  talk_left_1: { de: 'Ihr könnt noch eine Frage stellen', en: 'You can ask one more question', fr: 'Vous pouvez encore poser une question', it: 'Potete fare ancora una domanda', es: 'Podéis hacer una pregunta más' },
  talk_left_0: { de: 'Keine Fragen mehr. Jetzt entscheidet ihr.', en: 'No more questions. Now you decide.', fr: 'Plus de questions. À vous de décider.', it: 'Niente più domande. Ora decidete voi.', es: 'No quedan preguntas. Ahora decidís vosotros.' },
  talk_free: { de: 'Was wollt ihr fragen?', en: 'What do you want to ask?', fr: 'Que voulez-vous demander ?', it: 'Che cosa volete chiedere?', es: '¿Qué queréis preguntar?' },
  talk_over: { de: 'Keine Fragen mehr', en: 'No more questions', fr: 'Plus de questions', it: 'Niente più domande', es: 'No quedan preguntas' },
  talk_full: { de: 'Die letzte Frage hat gerade ein anderes Handy gestellt.', en: 'Another phone has just asked the last question.', fr: 'Un autre téléphone vient de poser la dernière question.', it: 'Un altro telefono ha appena fatto l’ultima domanda.', es: 'Otro móvil acaba de hacer la última pregunta.' },
  talk_new: { de: 'Das Gespräch geht auf einem anderen Handy weiter.', en: 'Another phone has carried on the conversation.', fr: 'La conversation continue sur un autre téléphone.', it: 'La conversazione continua su un altro telefono.', es: 'La conversación sigue en otro móvil.' },
  pick: { de: 'Eure Entscheidung', en: 'Your decision', fr: 'Votre décision', it: 'La vostra decisione', es: 'Vuestra decisión' },
  pick_answer: { de: 'Eure Antwort', en: 'Your answer', fr: 'Votre réponse', it: 'La vostra risposta', es: 'Vuestra respuesta' },
  pick_nr: { de: 'Bild {n}', en: 'Picture {n}', fr: 'Image {n}', it: 'Immagine {n}', es: 'Imagen {n}' },
  pick_tried: { de: '{name}, schon versucht', en: '{name}, already tried', fr: '{name}, déjà essayé', it: '{name}, già provato', es: '{name}, ya probado' },

  // finds shared out between a team's phones
  half_only: { de: 'Nur auf diesem Handy', en: 'Only on this phone', fr: 'Seulement sur ce téléphone', it: 'Solo su questo telefono', es: 'Solo en este móvil' },
  half_where: { de: 'Die andere Hälfte ist auf einem anderen Handy eures Teams.', en: 'The other half is on another phone in your team.', fr: 'L’autre moitié se trouve sur un autre téléphone de votre équipe.', it: 'L’altra metà è su un altro telefono della vostra squadra.', es: 'La otra mitad está en otro móvil de vuestro equipo.' },
  half_wake: { de: 'Die andere Hälfte kommt auf euer zweites Handy. Holt es hervor.', en: 'The other half will appear on your second phone. Get it out.', fr: 'L’autre moitié apparaîtra sur votre deuxième téléphone. Sortez-le.', it: 'L’altra metà comparirà sul vostro secondo telefono. Tiratelo fuori.', es: 'La otra mitad aparecerá en vuestro segundo móvil. Sacadlo.' },
  half_both: { de: 'Nur ein Handy zur Hand? Beide Hälften zeigen', en: 'Only one phone at hand? Show both halves', fr: 'Un seul téléphone sous la main ? Afficher les deux moitiés', it: 'Avete a portata di mano un solo telefono? Mostrare entrambe le metà', es: '¿Solo tenéis un móvil a mano? Mostrar las dos mitades' },
  half_alone: { de: 'Das andere Handy meldet sich nicht. Hier sind beide Hälften.', en: 'The other phone is not responding. Here are both halves.', fr: 'L’autre téléphone ne répond pas. Voici les deux moitiés.', it: 'L’altro telefono non risponde. Ecco entrambe le metà.', es: 'El otro móvil no responde. Aquí están las dos mitades.' },
  half_shared: { de: 'Beide Hälften sind jetzt auf jedem Handy.', en: 'Both halves are now on every phone.', fr: 'Les deux moitiés sont maintenant sur chaque téléphone.', it: 'Entrambe le metà sono ora su ogni telefono.', es: 'Las dos mitades están ahora en todos los móviles.' },
  half_swap: { de: 'Dieses Handy zeigt jetzt die andere Hälfte.', en: 'This phone now shows the other half.', fr: 'Ce téléphone affiche maintenant l’autre moitié.', it: 'Questo telefono mostra ora l’altra metà.', es: 'Este móvil muestra ahora la otra mitad.' },
  team_halves: { de: 'Mehr Handys, mehr Augen. An manchen Orten zeigt jedes Handy etwas anderes. Was eines löst, ist für alle gelöst.', en: 'More phones, more eyes. In some places each phone shows something different. What one of them solves is solved for everyone.', fr: 'Plus de téléphones, plus d’yeux. À certains endroits, chaque téléphone montre autre chose. Ce que l’un résout est résolu pour tous.', it: 'Più telefoni, più occhi. In alcuni luoghi ogni telefono mostra qualcosa di diverso. Quello che uno risolve è risolto per tutti.', es: 'Más móviles, más ojos. En algunos lugares cada móvil muestra algo distinto. Lo que uno resuelve queda resuelto para todos.' },

  // finds that take the whole phone
  retry: { de: 'Nochmals versuchen', en: 'Try again', fr: 'Réessayer', it: 'Riprovare', es: 'Volver a intentarlo' },
  pic_loading: { de: 'Das Bild wird geladen.', en: 'Loading the picture.', fr: 'L’image se charge.', it: 'L’immagine si sta caricando.', es: 'Cargando la imagen.' },
  pic_failed: { de: 'Für dieses Bild braucht es kurz Empfang. Sobald ihr Netz habt, nochmals versuchen.', en: 'This picture needs a signal for a moment. Try again as soon as you have one.', fr: 'Cette image a besoin d’un peu de réseau. Réessayez dès que vous en avez.', it: 'Per questa immagine serve un attimo di rete. Riprovate appena ce l’avete.', es: 'Esta imagen necesita un momento de cobertura. Volved a intentarlo en cuanto la tengáis.' },

  // the time window
  win_sub: { de: 'Handy hochhalten und umschauen', en: 'Hold up the phone and look around', fr: 'Levez le téléphone et regardez autour de vous', it: 'Alzate il telefono e guardatevi intorno', es: 'Levantad el móvil y mirad alrededor' },
  win_label: { de: 'Ziehen oder Pfeiltasten: umschauen. Plus und Minus: näher und weiter weg.', en: 'Drag or use the arrow keys to look around. Plus and minus: closer and further away.', fr: 'Glissez ou utilisez les flèches pour regarder autour. Plus et moins : plus près, plus loin.', it: 'Trascinate o usate le frecce per guardarvi intorno. Più e meno: più vicino, più lontano.', es: 'Arrastrad o usad las flechas para mirar alrededor. Más y menos: más cerca, más lejos.' },
  win_turn: { de: 'Dreht euch langsam. Das Bild dreht mit.', en: 'Turn around slowly. The picture turns with you.', fr: 'Tournez-vous lentement. L’image vous suit.', it: 'Giratevi lentamente. L’immagine vi segue.', es: 'Girad despacio. La imagen gira con vosotros.' },
  win_lineup: { de: 'Zieht das Bild, bis es zum Ort passt. Dann dreht euch.', en: 'Drag the picture until it matches the place. Then turn around.', fr: 'Glissez l’image jusqu’à ce qu’elle corresponde au lieu. Puis tournez-vous.', it: 'Trascinate l’immagine finché corrisponde al luogo. Poi giratevi.', es: 'Arrastrad la imagen hasta que encaje con el lugar. Después girad.' },
  win_drag: { de: 'Zieht das Bild mit dem Finger.', en: 'Drag the picture with your finger.', fr: 'Glissez l’image avec le doigt.', it: 'Trascinate l’immagine con il dito.', es: 'Arrastrad la imagen con el dedo.' },
  win_denied: { de: 'Der Bewegungssensor ist gesperrt. Zieht das Bild mit dem Finger.', en: 'The motion sensor is blocked. Drag the picture with your finger.', fr: 'Le capteur de mouvement est bloqué. Glissez l’image avec le doigt.', it: 'Il sensore di movimento è bloccato. Trascinate l’immagine con il dito.', es: 'El sensor de movimiento está bloqueado. Arrastrad la imagen con el dedo.' },
  win_fit: { de: 'Passt es nicht zum Ort? Rückt es mit dem Finger zurecht.', en: 'Does it not match the place? Nudge it with your finger.', fr: 'Elle ne correspond pas au lieu ? Ajustez-la avec le doigt.', it: 'Non corrisponde al luogo? Aggiustatela con il dito.', es: '¿No encaja con el lugar? Ajustadla con el dedo.' },
  win_left: { de: 'Weiter nach links drehen', en: 'Turn further to the left', fr: 'Tournez-vous plus à gauche', it: 'Giratevi più a sinistra', es: 'Girad más a la izquierda' },
  win_right: { de: 'Weiter nach rechts drehen', en: 'Turn further to the right', fr: 'Tournez-vous plus à droite', it: 'Giratevi più a destra', es: 'Girad más a la derecha' },
  win_sensor: { de: 'Mit dem Handy drehen', en: 'Turn with the phone', fr: 'Tourner avec le téléphone', it: 'Girare con il telefono', es: 'Girar con el móvil' },
  win_today: { de: 'Heute', en: 'Today', fr: 'Aujourd’hui', it: 'Oggi', es: 'Hoy' },
  win_zoom: { de: 'Vergrössern', en: 'Zoom', fr: 'Agrandir', it: 'Ingrandire', es: 'Ampliar' },
  win_closer: { de: 'Näher', en: 'Closer', fr: 'Plus près', it: 'Più vicino', es: 'Más cerca' },
  win_further: { de: 'Weiter weg', en: 'Further away', fr: 'Plus loin', it: 'Più lontano', es: 'Más lejos' },
  // then and now
  over_sub: { de: 'Altes Bild über die Kamera legen', en: 'Lay the old picture over your camera', fr: 'Superposer l’ancienne image à la caméra', it: 'Sovrapporre la vecchia immagine alla fotocamera', es: 'Poner la imagen antigua sobre la cámara' },
  over_label: { de: 'Ziehen oder Pfeiltasten: altes Bild verschieben. Plus und Minus: Grösse.', en: 'Drag or use the arrow keys to move the old picture. Plus and minus: size.', fr: 'Glissez ou utilisez les flèches pour déplacer l’ancienne image. Plus et moins : taille.', it: 'Trascinate o usate le frecce per spostare la vecchia immagine. Più e meno: dimensione.', es: 'Arrastrad o usad las flechas para mover la imagen antigua. Más y menos: tamaño.' },
  over_lay: { de: 'Legt das alte Bild auf das, was ihr seht. Zwei Finger machen es grösser oder kleiner.', en: 'Lay the old picture over what you see. Two fingers make it larger or smaller.', fr: 'Posez l’ancienne image sur ce que vous voyez. Deux doigts l’agrandissent ou la réduisent.', it: 'Mettete la vecchia immagine su ciò che vedete. Con due dita si ingrandisce o si riduce.', es: 'Poned la imagen antigua sobre lo que veis. Con dos dedos se agranda o se reduce.' },
  over_lay_now: { de: 'Schiebt das alte Bild, bis es auf dem von heute liegt.', en: 'Move the old picture until it sits on the one of today.', fr: 'Déplacez l’ancienne image jusqu’à ce qu’elle recouvre celle d’aujourd’hui.', it: 'Spostate la vecchia immagine finché copre quella di oggi.', es: 'Moved la imagen antigua hasta que quede sobre la de hoy.' },
  over_fits: { de: 'Es passt. Mit dem Regler geht es zwischen damals und heute hin und her.', en: 'It fits. Slide to and fro between then and now.', fr: 'C’est ça. Le curseur vous fait passer d’hier à aujourd’hui.', it: 'Combacia. Con il cursore passate da ieri a oggi.', es: 'Encaja. Con el control pasáis de ayer a hoy.' },
  over_near: { de: 'Zwei Finger oder das Plus holen das Bild näher.', en: 'Two fingers or the plus bring the picture closer.', fr: 'Deux doigts ou le plus rapprochent l’image.', it: 'Con due dita o con il più l’immagine si avvicina.', es: 'Con dos dedos o con el más se acerca la imagen.' },
  over_denied: { de: 'Die Kamera ist gesperrt.', en: 'The camera is blocked.', fr: 'La caméra est bloquée.', it: 'La fotocamera è bloccata.', es: 'La cámara está bloqueada.' },
  over_nocam: { de: 'Die Kamera geht hier gerade nicht.', en: 'The camera does not work here right now.', fr: 'La caméra ne marche pas ici pour le moment.', it: 'La fotocamera qui ora non funziona.', es: 'La cámara no funciona aquí en este momento.' },
  over_then: { de: 'Damals', en: 'Then', fr: 'Autrefois', it: 'Allora', es: 'Entonces' },
  over_mix: { de: 'Von heute bis {year}', en: 'From today to {year}', fr: 'D’aujourd’hui à {year}', it: 'Da oggi a {year}', es: 'De hoy a {year}' },
  over_camera: { de: 'Kamera', en: 'Camera', fr: 'Caméra', it: 'Fotocamera', es: 'Cámara' },
  over_align: { de: 'Ausrichten', en: 'Line it up', fr: 'Aligner', it: 'Allineare', es: 'Alinear' },
  over_bigger: { de: 'Altes Bild grösser', en: 'Old picture larger', fr: 'Agrandir l’ancienne image', it: 'Ingrandire la vecchia immagine', es: 'Agrandar la imagen antigua' },
  over_smaller: { de: 'Altes Bild kleiner', en: 'Old picture smaller', fr: 'Réduire l’ancienne image', it: 'Ridurre la vecchia immagine', es: 'Reducir la imagen antigua' },

  // cipher disk
  dial_sub: { de: 'Den inneren Ring drehen', en: 'Turn the inner ring', fr: 'Tourner l’anneau intérieur', it: 'Girare l’anello interno', es: 'Girar el anillo interior' },
  dial_label: { de: 'Innerer Ring. Mit dem Finger, den Pfeiltasten oder den Knöpfen drehen.', en: 'Inner ring. Turn it with your finger, the arrow keys or the buttons.', fr: 'Anneau intérieur. À tourner du doigt, avec les flèches ou les boutons.', it: 'Anello interno. Si gira con il dito, con le frecce o con i pulsanti.', es: 'Anillo interior. Se gira con el dedo, con las flechas o con los botones.' },
  dial_back: { de: 'Einen Buchstaben zurück', en: 'One letter back', fr: 'Une lettre en arrière', it: 'Una lettera indietro', es: 'Una letra atrás' },
  dial_on: { de: 'Einen Buchstaben weiter', en: 'One letter on', fr: 'Une lettre plus loin', it: 'Una lettera avanti', es: 'Una letra adelante' },
  dial_under: { de: '{a} unter {b}', en: '{a} under {b}', fr: '{a} sous {b}', it: '{a} sotto {b}', es: '{a} bajo {b}' },

  // verdict
  vote_label: { de: 'Abstimmung', en: 'Vote', fr: 'Vote', it: 'Votazione', es: 'Votación' },
  vote_once: { de: 'Ihr habt eine Stimme für das ganze Team.', en: 'You have one vote for the whole team.', fr: 'Vous avez une seule voix pour toute l’équipe.', it: 'Avete un solo voto per tutta la squadra.', es: 'Tenéis un solo voto para todo el equipo.' },
  vote_pick: { de: 'Wählt zuerst eine Antwort.', en: 'Choose an answer first.', fr: 'Choisissez d’abord une réponse.', it: 'Scegliete prima una risposta.', es: 'Elegid primero una respuesta.' },
  vote_do: { de: 'Abstimmen', en: 'Cast your vote', fr: 'Voter', it: 'Votare', es: 'Votar' },
  vote_yours: { de: 'Eure Stimme', en: 'Your vote', fr: 'Votre voix', it: 'Il vostro voto', es: 'Vuestro voto' },
  vote_teams: { de: 'So haben {n} Teams entschieden:', en: 'This is how {n} teams decided:', fr: 'Voici ce que {n} équipes ont décidé :', it: 'Così hanno deciso {n} squadre:', es: 'Así han decidido {n} equipos:' },
  vote_first: { de: 'Ihr gehört zu den ersten Teams, die hier abstimmen.', en: 'You are among the first teams to vote here.', fr: 'Vous faites partie des premières équipes à voter ici.', it: 'Siete tra le prime squadre a votare qui.', es: 'Sois de los primeros equipos en votar aquí.' },

  // clockwise from north, eight of each
  dirs: { de: 'N,NO,O,SO,S,SW,W,NW', en: 'N,NE,E,SE,S,SW,W,NW', fr: 'N,NE,E,SE,S,SO,O,NO', it: 'N,NE,E,SE,S,SO,O,NO', es: 'N,NE,E,SE,S,SO,O,NO' },
  dir_names: { de: 'Norden,Nordosten,Osten,Südosten,Süden,Südwesten,Westen,Nordwesten', en: 'north,north-east,east,south-east,south,south-west,west,north-west', fr: 'nord,nord-est,est,sud-est,sud,sud-ouest,ouest,nord-ouest', it: 'nord,nord-est,est,sud-est,sud,sud-ovest,ovest,nord-ovest', es: 'norte,noreste,este,sureste,sur,suroeste,oeste,noroeste' },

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

  // ── the page itself, from the code to the end ──
  // the code
  key_h: { de: 'Euer\nSchlüssel', en: 'Your\nkey', fr: 'Votre\nclé', it: 'La vostra\nchiave', es: 'Vuestra\nllave' },
  key_p: { de: 'Der Code steht auf der Karte, die ihr bekommen habt.', en: 'The code is on the card you were given.', fr: 'Le code est sur la carte que vous avez reçue.', it: 'Il codice è sulla carta che avete ricevuto.', es: 'El código está en la tarjeta que os han dado.' },
  key_note: { de: 'Gross oder klein ist egal, Striche und Leerzeichen auch.', en: 'Capitals, dashes and spaces make no difference.', fr: 'Majuscules, tirets et espaces n’ont pas d’importance.', it: 'Maiuscole, trattini e spazi non contano.', es: 'Da igual si son mayúsculas o si hay guiones y espacios.' },
  key_join: { de: 'Ich bin im Team, Beitritts-Code', en: 'I am in a team, join code', fr: 'Je suis dans l’équipe, code d’accès', it: 'Sono nella squadra, codice di accesso', es: 'Estoy en el equipo, código de acceso' },
  err_h: { de: 'Moment', en: 'One moment', fr: 'Un instant', it: 'Un momento', es: 'Un momento' },
  err_unknown: { de: 'Diesen Code kennen wir nicht. Bitte nochmals prüfen.', en: 'We do not know this code. Please check it again.', fr: 'Nous ne connaissons pas ce code. Vérifiez-le encore une fois.', it: 'Non conosciamo questo codice. Controllatelo ancora una volta.', es: 'No conocemos este código. Comprobadlo otra vez.' },
  err_closed: { de: 'Dieser Trail ist zurzeit nicht spielbar.', en: 'This trail cannot be played at the moment.', fr: 'Ce parcours n’est pas jouable pour l’instant.', it: 'Al momento questo percorso non è giocabile.', es: 'Este recorrido no se puede jugar en este momento.' },
  err_else: { de: 'Das hat nicht geklappt. Bitte nochmals versuchen.', en: 'That did not work. Please try again.', fr: 'Cela n’a pas marché. Réessayez.', it: 'Non ha funzionato. Riprovate.', es: 'No ha funcionado. Probad otra vez.' },
  join_h: { de: 'Beitreten', en: 'Join', fr: 'Rejoindre', it: 'Unirsi', es: 'Unirse' },
  join_p: { de: 'Der Beitritts-Code steht auf dem Handy, das schon dabei ist.', en: 'The join code is on the phone that is already in.', fr: 'Le code d’accès est sur le téléphone qui participe déjà.', it: 'Il codice di accesso è sul telefono che partecipa già.', es: 'El código de acceso está en el móvil que ya participa.' },
  join_bad: { de: 'Diesen Beitritts-Code kennen wir nicht. Bitte auf dem anderen Handy unter dem Team-Symbol nachsehen.', en: 'We do not know this join code. Please look on the other phone, under the team symbol.', fr: 'Nous ne connaissons pas ce code d’accès. Regardez sur l’autre téléphone, sous le symbole de l’équipe.', it: 'Non conosciamo questo codice di accesso. Guardate sull’altro telefono, sotto il simbolo della squadra.', es: 'No conocemos este código de acceso. Miradlo en el otro móvil, en el símbolo del equipo.' },
  joined: { de: 'Ihr seid im Team.', en: 'You are in the team.', fr: 'Vous êtes dans l’équipe.', it: 'Siete nella squadra.', es: 'Estáis en el equipo.' },
  joined_name: { de: 'Ihr seid im Team „{name}“.', en: 'You are in the team “{name}”.', fr: 'Vous êtes dans l’équipe « {name} ».', it: 'Siete nella squadra «{name}».', es: 'Estáis en el equipo «{name}».' },

  // the first pages
  how_lbl: { de: 'So läuft es', en: 'How it works', fr: 'Comment ça marche', it: 'Come funziona', es: 'Cómo funciona' },
  how_h: { de: 'Drei Sätze', en: 'Three sentences', fr: 'Trois phrases', it: 'Tre frasi', es: 'Tres frases' },
  how_1: { de: 'Jede Station ist ein echter Ort. Was ihr dort findet, bringt euch zur nächsten.', en: 'Every stop is a real place. What you find there takes you to the next one.', fr: 'Chaque étape est un lieu réel. Ce que vous y trouvez vous mène à la suivante.', it: 'Ogni tappa è un luogo vero. Quello che ci trovate vi porta alla prossima.', es: 'Cada parada es un lugar real. Lo que encontréis allí os lleva a la siguiente.' },
  how_2: { de: 'Kein Zeitlimit. Pausiert, esst etwas, geht weiter.', en: 'No time limit. Take a break, eat something, carry on.', fr: 'Pas de limite de temps. Faites une pause, mangez quelque chose, continuez.', it: 'Nessun limite di tempo. Fate una pausa, mangiate qualcosa, proseguite.', es: 'Sin límite de tiempo. Haced una pausa, comed algo, seguid.' },
  how_3: { de: 'Festgefahren? Die Hinweise öffnen sich von selbst, der letzte verrät die Lösung.', en: 'Stuck? The hints open by themselves, and the last one gives the answer away.', fr: 'Bloqués ? Les indices s’ouvrent tout seuls, et le dernier donne la solution.', it: 'Bloccati? Gli indizi si aprono da soli, e l’ultimo svela la soluzione.', es: '¿Atascados? Las pistas se abren solas, y la última revela la solución.' },
  loc_lbl: { de: 'Standort', en: 'Location', fr: 'Position', it: 'Posizione', es: 'Ubicación' },
  loc_h: { de: 'Einmal erlauben', en: 'Allow it once', fr: 'À autoriser une fois', it: 'Da consentire una volta', es: 'Permitirla una vez' },
  loc_p: { de: 'Wir prüfen damit nur, ob ihr an einer Station angekommen seid. Wir verfolgen euch nicht und sehen nichts, solange die App zu ist.', en: 'We only use it to check whether you have arrived at a stop. We do not track you, and see nothing while the app is closed.', fr: 'Elle nous sert seulement à vérifier que vous êtes arrivés à une étape. Nous ne vous suivons pas et ne voyons rien quand l’application est fermée.', it: 'Ci serve solo per verificare se siete arrivati a una tappa. Non vi seguiamo e non vediamo nulla quando l’app è chiusa.', es: 'Solo la usamos para comprobar si habéis llegado a una parada. No os seguimos y no vemos nada mientras la app está cerrada.' },
  loc_do: { de: 'Standort erlauben', en: 'Allow location', fr: 'Autoriser la position', it: 'Consentire la posizione', es: 'Permitir la ubicación' },
  wait: { de: 'Einen Moment', en: 'One moment', fr: 'Un instant', it: 'Un momento', es: 'Un momento' },
  den_lbl: { de: 'Kein Standort', en: 'No location', fr: 'Pas de position', it: 'Nessuna posizione', es: 'Sin ubicación' },
  den_h: { de: 'Geht auch\nohne', en: 'It works\nwithout', fr: 'Ça marche\naussi sans', it: 'Va anche\nsenza', es: 'También funciona\nsin ella' },
  den_box_h: { de: 'Abgelehnt', en: 'Refused', fr: 'Refusée', it: 'Negata', es: 'Rechazada' },
  den_box: { de: 'Safari gibt den Standort nicht frei. Ihr könnt den Trail trotzdem komplett spielen.', en: 'Safari does not share the location. You can still play the whole trail.', fr: 'Safari ne transmet pas la position. Vous pouvez quand même jouer tout le parcours.', it: 'Safari non trasmette la posizione. Potete comunque giocare tutto il percorso.', es: 'Safari no comparte la ubicación. Aun así podéis jugar todo el recorrido.' },
  den_1: { de: 'Freischalten: in der Adressleiste auf aA tippen, dann Einstellungen für diese Website, Standort auf „Fragen“.', en: 'To allow it: tap aA in the address bar, then Website Settings, and set Location to “Ask”.', fr: 'Pour l’autoriser : touchez aA dans la barre d’adresse, puis Réglages pour ce site, et mettez Position sur « Demander ».', it: 'Per consentirla: toccate aA nella barra degli indirizzi, poi Impostazioni per questo sito, e mettete Posizione su «Chiedi».', es: 'Para permitirla: tocad aA en la barra de direcciones, luego Ajustes para este sitio web, y poned Ubicación en «Preguntar».' },
  den_2: { de: 'Oder ihr tippt an jeder Station den Code vom Schild ein. Das dauert fünf Sekunden länger und funktioniert immer.', en: 'Or type the code from the sign at each stop. It takes five seconds longer and always works.', fr: 'Ou saisissez à chaque étape le code du panneau. Cela prend cinq secondes de plus et fonctionne toujours.', it: 'Oppure inserite a ogni tappa il codice del cartello. Ci vogliono cinque secondi in più e funziona sempre.', es: 'O escribid en cada parada el código del cartel. Se tarda cinco segundos más y siempre funciona.' },
  den_go: { de: 'Weiter ohne Standort', en: 'Go on without location', fr: 'Continuer sans position', it: 'Avanti senza posizione', es: 'Seguir sin ubicación' },
  start_lbl: { de: 'Alles bereit', en: 'All set', fr: 'Tout est prêt', it: 'Tutto pronto', es: 'Todo listo' },
  start_do: { de: 'Jetzt starten', en: 'Start now', fr: 'Commencer', it: 'Iniziare ora', es: 'Empezar ahora' },
  start_more: { de: 'Weitere Handys verbinden', en: 'Connect more phones', fr: 'Connecter d’autres téléphones', it: 'Collegare altri telefoni', es: 'Conectar más móviles' },

  // what a part is
  kind_start: { de: 'Auftakt', en: 'Opening', fr: 'Ouverture', it: 'Inizio', es: 'Comienzo' },
  kind_station: { de: 'Station', en: 'Stop', fr: 'Étape', it: 'Tappa', es: 'Parada' },
  kind_riddle: { de: 'Rätsel', en: 'Riddle', fr: 'Énigme', it: 'Enigma', es: 'Enigma' },
  kind_story: { de: 'Geschichte', en: 'Story', fr: 'Histoire', it: 'Storia', es: 'Historia' },
  kind_gate: { de: 'Entscheidung', en: 'Decision', fr: 'Décision', it: 'Decisione', es: 'Decisión' },
  kind_nav: { de: 'Peilung', en: 'Bearing', fr: 'Repérage', it: 'Rilevamento', es: 'Rumbo' },
  kind_way: { de: 'Unterwegs', en: 'On the way', fr: 'En route', it: 'In cammino', es: 'En camino' },
  kind_end: { de: 'Ende', en: 'End', fr: 'Fin', it: 'Fine', es: 'Final' },

  // answering, arriving, passing by
  answer_label: { de: 'Antwort', en: 'Answer', fr: 'Réponse', it: 'Risposta', es: 'Respuesta' },
  answer_ph: { de: 'Antwort eintippen', en: 'Type your answer', fr: 'Saisir la réponse', it: 'Scrivere la risposta', es: 'Escribir la respuesta' },
  answer_do: { de: 'Prüfen', en: 'Check', fr: 'Vérifier', it: 'Controllare', es: 'Comprobar' },
  here_do: { de: 'Ich bin da', en: 'I am here', fr: 'J’y suis', it: 'Sono qui', es: 'Ya estoy aquí' },
  here_wait: { de: 'Wird geprüft', en: 'Checking', fr: 'Vérification', it: 'Verifica in corso', es: 'Comprobando' },
  here_no: { de: 'Ohne Standort geht es über den Code vom Schild.', en: 'Without location, use the code from the sign.', fr: 'Sans position, utilisez le code du panneau.', it: 'Senza posizione, usate il codice del cartello.', es: 'Sin ubicación, usad el código del cartel.' },
  here_none: { de: 'Wir bekommen gerade keine Ortung. Nochmals versuchen, oder den Code eintippen.', en: 'We cannot get a position right now. Try again, or type the code.', fr: 'Pas de position pour l’instant. Réessayez, ou saisissez le code.', it: 'Al momento nessuna posizione. Riprovate, o inserite il codice.', es: 'Ahora no hay posición. Probad otra vez, o escribid el código.' },
  code_no_loc: { de: 'Steht am Posten. Er funktioniert immer, auch ohne Standort.', en: 'It is at the spot, and it always works, also without location.', fr: 'Il est affiché sur place et fonctionne toujours, même sans position.', it: 'Si trova sul posto e funziona sempre, anche senza posizione.', es: 'Está en el lugar y funciona siempre, también sin ubicación.' },
  code_no_cam: { de: 'Steht am Posten. Er funktioniert immer, auch ohne Kamera.', en: 'It is at the spot, and it always works, also without a camera.', fr: 'Il est affiché sur place et fonctionne toujours, même sans caméra.', it: 'Si trova sul posto e funziona sempre, anche senza fotocamera.', es: 'Está en el lugar y funciona siempre, también sin cámara.' },
  hint_first: { de: 'Erster Hinweis in {m} Min.', en: 'First hint in {m} min', fr: 'Premier indice dans {m} min', it: 'Primo indizio tra {m} min', es: 'Primera pista en {m} min' },
  skip_place: { de: 'Diesen Ort überspringen', en: 'Skip this place', fr: 'Passer ce lieu', it: 'Saltare questo luogo', es: 'Saltar este lugar' },
  skip_station: { de: 'Diese Station überspringen', en: 'Skip this stop', fr: 'Passer cette étape', it: 'Saltare questa tappa', es: 'Saltar esta parada' },
  skip_early: { de: 'Noch nicht.', en: 'Not yet.', fr: 'Pas encore.', it: 'Non ancora.', es: 'Todavía no.' },
  not_yet: { de: 'Noch nicht', en: 'Not yet', fr: 'Pas encore', it: 'Non ancora', es: 'Todavía no' },
  why_far: { de: 'Noch nicht nah genug.', en: 'Not close enough yet.', fr: 'Pas encore assez près.', it: 'Non ancora abbastanza vicino.', es: 'Todavía no estáis lo bastante cerca.' },
  why_far_m: { de: 'Noch nicht nah genug ({m} m).', en: 'Not close enough yet ({m} m).', fr: 'Pas encore assez près ({m} m).', it: 'Non ancora abbastanza vicino ({m} m).', es: 'Todavía no estáis lo bastante cerca ({m} m).' },
  why_weak: { de: 'Das Signal ist hier zu schwach, um das sicher zu sagen. Nochmals versuchen, oder den Code vom Schild eintippen.', en: 'The signal is too weak here to be sure. Try again, or type the code from the sign.', fr: 'Le signal est trop faible ici pour en être sûr. Réessayez, ou saisissez le code du panneau.', it: 'Qui il segnale è troppo debole per esserne sicuri. Riprovate, o inserite il codice del cartello.', es: 'Aquí la señal es demasiado débil para estar seguros. Probad otra vez, o escribid el código del cartel.' },
  why_none: { de: 'Wir bekommen gerade keine Ortung. Nochmals versuchen, oder den Code vom Schild eintippen.', en: 'We cannot get a position right now. Try again, or type the code from the sign.', fr: 'Pas de position pour l’instant. Réessayez, ou saisissez le code du panneau.', it: 'Al momento nessuna posizione. Riprovate, o inserite il codice del cartello.', es: 'Ahora no hay posición. Probad otra vez, o escribid el código del cartel.' },
  why_noplace: { de: 'Für diese Station ist kein Ort hinterlegt.', en: 'No place is set for this stop.', fr: 'Aucun lieu n’est enregistré pour cette étape.', it: 'Per questa tappa non è indicato alcun luogo.', es: 'Esta parada no tiene ningún lugar asignado.' },
  why_closed: { de: 'Diese Station ist gerade nicht an der Reihe.', en: 'It is not this stop’s turn right now.', fr: 'Ce n’est pas le tour de cette étape.', it: 'Non è il turno di questa tappa.', es: 'Ahora no le toca a esta parada.' },
  why_else: { de: 'Das hat nicht geklappt.', en: 'That did not work.', fr: 'Cela n’a pas marché.', it: 'Non ha funzionato.', es: 'No ha funcionado.' },
  dist_wait: { de: 'Peilung wird geholt', en: 'Getting your bearing', fr: 'Recherche de la position', it: 'Ricerca della posizione', es: 'Buscando la posición' },
  dist_no: { de: 'kein Standort', en: 'no location', fr: 'pas de position', it: 'nessuna posizione', es: 'sin ubicación' },
  dist_none: { de: 'kein Signal', en: 'no signal', fr: 'pas de signal', it: 'nessun segnale', es: 'sin señal' },
  dist_about: { de: 'ungefähr', en: 'roughly', fr: 'environ', it: 'circa', es: 'aproximadamente' },
  dist_weak: { de: 'ungefähr · Signal schwach', en: 'roughly · weak signal', fr: 'environ · signal faible', it: 'circa · segnale debole', es: 'aproximadamente · señal débil' },

  // small windows
  cancel: { de: 'Abbrechen', en: 'Cancel', fr: 'Annuler', it: 'Annullare', es: 'Cancelar' },
  button: { de: 'Knopf', en: 'Button', fr: 'Bouton', it: 'Pulsante', es: 'Botón' },
  ask_bad_h: { de: 'Nicht erkannt', en: 'Not recognised', fr: 'Non reconnu', it: 'Non riconosciuto', es: 'No reconocido' },
  ask_bad: { de: 'Bitte nochmals prüfen.', en: 'Please check it again.', fr: 'Vérifiez encore une fois.', it: 'Controllate ancora una volta.', es: 'Comprobadlo otra vez.' },

  // finds
  find_any: { de: 'Fundstück', en: 'Find', fr: 'Trouvaille', it: 'Ritrovamento', es: 'Hallazgo' },
  find_image: { de: 'Bild', en: 'Picture', fr: 'Image', it: 'Immagine', es: 'Imagen' },
  find_audio: { de: 'Sprachaufnahme', en: 'Voice recording', fr: 'Enregistrement', it: 'Registrazione vocale', es: 'Grabación de voz' },
  find_video: { de: 'Video', en: 'Video', fr: 'Vidéo', it: 'Video', es: 'Vídeo' },
  find_doc: { de: 'Dokument', en: 'Document', fr: 'Document', it: 'Documento', es: 'Documento' },
  find_page: { de: 'Webseite', en: 'Website', fr: 'Page web', it: 'Pagina web', es: 'Página web' },
  find_file: { de: 'Download', en: 'Download', fr: 'Téléchargement', it: 'Download', es: 'Descarga' },
  find_link: { de: 'Link', en: 'Link', fr: 'Lien', it: 'Link', es: 'Enlace' },
  find_phone: { de: 'Telefonnummer', en: 'Phone number', fr: 'Numéro de téléphone', it: 'Numero di telefono', es: 'Número de teléfono' },
  find_email: { de: 'E-Mail-Adresse', en: 'Email address', fr: 'Adresse e-mail', it: 'Indirizzo e-mail', es: 'Correo electrónico' },
  find_note: { de: 'Brief', en: 'Letter', fr: 'Lettre', it: 'Lettera', es: 'Carta' },
  find_model: { de: '3D-Objekt', en: '3D object', fr: 'Objet 3D', it: 'Oggetto 3D', es: 'Objeto 3D' },
  find_ar: { de: 'AR-Muster', en: 'AR pattern', fr: 'Motif AR', it: 'Motivo AR', es: 'Patrón de RA' },
  find_model_sub: { de: '3D · in den Raum stellen', en: '3D · place it in the room', fr: '3D · à poser dans la pièce', it: '3D · da mettere nella stanza', es: '3D · colocarlo en el espacio' },
  find_ar_sub: { de: 'Kamera auf das Muster richten', en: 'Point the camera at the pattern', fr: 'Pointer la caméra sur le motif', it: 'Puntare la fotocamera sul motivo', es: 'Apuntar la cámara al patrón' },
  open: { de: 'Öffnen', en: 'Open', fr: 'Ouvrir', it: 'Aprire', es: 'Abrir' },
  call: { de: 'Anrufen', en: 'Call', fr: 'Appeler', it: 'Chiamare', es: 'Llamar' },
  mail: { de: 'E-Mail schreiben', en: 'Write an email', fr: 'Écrire un e-mail', it: 'Scrivere un’e-mail', es: 'Escribir un correo' },
  download: { de: 'Herunterladen', en: 'Download', fr: 'Télécharger', it: 'Scaricare', es: 'Descargar' },
  model_wait: { de: '3D-Objekt wird geladen…', en: 'Loading the 3D object…', fr: 'Chargement de l’objet 3D…', it: 'Caricamento dell’oggetto 3D…', es: 'Cargando el objeto 3D…' },
  model_help: { de: 'Mit dem Finger drehen, mit zwei Fingern zoomen. „In den Raum stellen“ öffnet die Kamera: langsam umherschwenken, bis der Boden erkannt ist.', en: 'Turn it with your finger, zoom with two. “Place it in the room” opens the camera: move it around slowly until the floor is recognised.', fr: 'Tournez-le du doigt, zoomez avec deux doigts. « Poser dans la pièce » ouvre la caméra : balayez lentement jusqu’à ce que le sol soit reconnu.', it: 'Giratelo con il dito, zoomate con due dita. «Mettere nella stanza» apre la fotocamera: muovetela lentamente finché il pavimento viene riconosciuto.', es: 'Giradlo con el dedo, ampliad con dos. «Colocar en el espacio» abre la cámara: movedla despacio hasta que se reconozca el suelo.' },
  model_do: { de: 'In den Raum stellen', en: 'Place it in the room', fr: 'Poser dans la pièce', it: 'Mettere nella stanza', es: 'Colocar en el espacio' },
  model_off: { de: 'Für das 3D-Objekt braucht es kurz Empfang. Bitte nochmals öffnen, sobald ihr Netz habt.', en: 'The 3D object needs a connection for a moment. Please open it again once you have one.', fr: 'L’objet 3D a brièvement besoin de réseau. Rouvrez-le dès que vous en avez.', it: 'L’oggetto 3D ha bisogno di rete per un momento. Riapritelo appena c’è campo.', es: 'El objeto 3D necesita cobertura un momento. Abridlo otra vez cuando la tengáis.' },

  // the camera and its pattern
  ar_wait: { de: 'Kamera startet …', en: 'Starting the camera …', fr: 'La caméra démarre …', it: 'La fotocamera si avvia …', es: 'Iniciando la cámara …' },
  ar_look: { de: 'Richtet die Kamera auf das Muster.', en: 'Point the camera at the pattern.', fr: 'Pointez la caméra sur le motif.', it: 'Puntate la fotocamera sul motivo.', es: 'Apuntad la cámara al patrón.' },
  ar_look_pic: { de: 'Richtet die Kamera auf dieses Bild.', en: 'Point the camera at this picture.', fr: 'Pointez la caméra sur cette image.', it: 'Puntate la fotocamera su questa immagine.', es: 'Apuntad la cámara a esta imagen.' },
  ar_still: { de: 'Das ganze Muster ins Bild nehmen und das Handy einen Moment ruhig halten.', en: 'Get the whole pattern into view and hold the phone still for a moment.', fr: 'Cadrez tout le motif et tenez le téléphone immobile un instant.', it: 'Inquadrate tutto il motivo e tenete fermo il telefono per un momento.', es: 'Encuadrad todo el patrón y mantened el móvil quieto un momento.' },
  ar_pic: { de: 'Das gesuchte Muster', en: 'The pattern to look for', fr: 'Le motif à trouver', it: 'Il motivo da cercare', es: 'El patrón que buscáis' },
  ar_found: { de: 'Gefunden!', en: 'Found it!', fr: 'Trouvé !', it: 'Trovato!', es: '¡Encontrado!' },
  ar_found_calm: { de: 'Gefunden.', en: 'Found it.', fr: 'Trouvé.', it: 'Trovato.', es: 'Encontrado.' },
  ar_found_is: { de: 'Gefunden. Das ist das gesuchte Muster.', en: 'Found it. This is the pattern you were looking for.', fr: 'Trouvé. C’est bien le motif recherché.', it: 'Trovato. È proprio il motivo cercato.', es: 'Encontrado. Este es el patrón que buscabais.' },
  ar_solved: { de: 'Gefunden! Damit ist die Station gelöst.', en: 'Found it! That solves this stop.', fr: 'Trouvé ! L’étape est résolue.', it: 'Trovato! Con questo la tappa è risolta.', es: '¡Encontrado! Con esto la parada está resuelta.' },
  ar_other: { de: 'Gefunden. Ein anderes Handy im Team war schneller.', en: 'Found it. Another phone in the team was faster.', fr: 'Trouvé. Un autre téléphone de l’équipe a été plus rapide.', it: 'Trovato. Un altro telefono della squadra è stato più veloce.', es: 'Encontrado. Otro móvil del equipo ha sido más rápido.' },
  ar_retry: { de: 'Gefunden, aber gerade ohne Verbindung. Es wird gleich nochmals versucht.', en: 'Found it, but there is no connection right now. It will be tried again in a moment.', fr: 'Trouvé, mais sans connexion pour l’instant. Un nouvel essai suit dans un moment.', it: 'Trovato, ma al momento senza connessione. Tra poco si riprova.', es: 'Encontrado, pero ahora no hay conexión. Se intentará de nuevo en un momento.' },
  ar_lost: { de: 'Wieder auf das Muster richten.', en: 'Point it at the pattern again.', fr: 'Pointez de nouveau sur le motif.', it: 'Puntate di nuovo sul motivo.', es: 'Apuntad de nuevo al patrón.' },
  ar_paused: { de: 'Die Kamera ist pausiert.', en: 'The camera is paused.', fr: 'La caméra est en pause.', it: 'La fotocamera è in pausa.', es: 'La cámara está en pausa.' },
  ar_open: { de: 'Kamera öffnen', en: 'Open the camera', fr: 'Ouvrir la caméra', it: 'Aprire la fotocamera', es: 'Abrir la cámara' },
  ar_again: { de: 'Kamera wieder starten', en: 'Start the camera again', fr: 'Relancer la caméra', it: 'Riavviare la fotocamera', es: 'Volver a iniciar la cámara' },
  ar_sound_on: { de: 'Ton an', en: 'Sound on', fr: 'Activer le son', it: 'Attivare l’audio', es: 'Activar el sonido' },
  ar_sound_off: { de: 'Ton aus', en: 'Sound off', fr: 'Couper le son', it: 'Disattivare l’audio', es: 'Quitar el sonido' },
  ar_denied: { de: 'Ohne Kamera geht es hier nicht. Erlaubt sie in den Einstellungen des Browsers und versucht es nochmals.', en: 'This needs the camera. Allow it in the browser’s settings and try again.', fr: 'Ici, il faut la caméra. Autorisez-la dans les réglages du navigateur et réessayez.', it: 'Qui serve la fotocamera. Consentitela nelle impostazioni del browser e riprovate.', es: 'Aquí hace falta la cámara. Permitidla en los ajustes del navegador y probad otra vez.' },
  ar_nocamera: { de: 'Dieses Handy hat keine Kamera, die wir nutzen können. Ein anderes Handy im Team versuchen.', en: 'This phone has no camera we can use. Try another phone in the team.', fr: 'Ce téléphone n’a pas de caméra utilisable. Essayez avec un autre téléphone de l’équipe.', it: 'Questo telefono non ha una fotocamera utilizzabile. Provate con un altro telefono della squadra.', es: 'Este móvil no tiene una cámara que podamos usar. Probad con otro móvil del equipo.' },
  ar_busy: { de: 'Die Kamera wird gerade von einer anderen App benutzt. Diese schliessen und nochmals versuchen.', en: 'Another app is using the camera. Close it and try again.', fr: 'Une autre application utilise la caméra. Fermez-la et réessayez.', it: 'Un’altra app sta usando la fotocamera. Chiudetela e riprovate.', es: 'Otra app está usando la cámara. Cerradla y probad otra vez.' },
  ar_unsupported: { de: 'Dieses Handy kann keine Muster erkennen. Ein anderes Handy im Team versuchen.', en: 'This phone cannot recognise patterns. Try another phone in the team.', fr: 'Ce téléphone ne reconnaît pas les motifs. Essayez avec un autre téléphone de l’équipe.', it: 'Questo telefono non riconosce i motivi. Provate con un altro telefono della squadra.', es: 'Este móvil no puede reconocer patrones. Probad con otro móvil del equipo.' },
  ar_offline: { de: 'Für die Kamera braucht es kurz Empfang. Sobald ihr Netz habt, nochmals versuchen.', en: 'The camera needs a connection for a moment. Try again once you have one.', fr: 'La caméra a brièvement besoin de réseau. Réessayez dès que vous en avez.', it: 'La fotocamera ha bisogno di rete per un momento. Riprovate appena c’è campo.', es: 'La cámara necesita cobertura un momento. Probad otra vez cuando la tengáis.' },
  ar_content: { de: 'Was hier erscheinen soll, konnte nicht geladen werden. Sobald ihr Netz habt, nochmals versuchen.', en: 'What should appear here could not be loaded. Try again once you have a connection.', fr: 'Ce qui doit apparaître ici n’a pas pu être chargé. Réessayez dès que vous avez du réseau.', it: 'Quello che deve apparire qui non è stato caricato. Riprovate appena c’è campo.', es: 'Lo que debe aparecer aquí no se ha podido cargar. Probad otra vez cuando tengáis cobertura.' },
  ar_camera: { de: 'Die Kamera konnte nicht starten. Nochmals versuchen.', en: 'The camera could not start. Try again.', fr: 'La caméra n’a pas pu démarrer. Réessayez.', it: 'La fotocamera non si è avviata. Riprovate.', es: 'La cámara no se ha podido iniciar. Probad otra vez.' },

  // the end
  end_h: { de: 'Geschafft', en: 'You did it', fr: 'C’est fait', it: 'Ce l’avete fatta', es: 'Lo habéis logrado' },
  end_p: { de: 'Ihr habt {d} von {t} Stationen hinter euch.', en: 'You have {d} of {t} stops behind you.', fr: 'Vous avez franchi {d} étapes sur {t}.', it: 'Avete superato {d} tappe su {t}.', es: 'Habéis superado {d} de {t} paradas.' },
  end_way: { de: 'Euer Weg: {way}', en: 'Your way: {way}', fr: 'Votre chemin : {way}', it: 'La vostra strada: {way}', es: 'Vuestro camino: {way}' },
  end_again: { de: 'Zum Anfang', en: 'Back to the start', fr: 'Retour au début', it: 'Torna all’inizio', es: 'Volver al principio' },

  // help
  help_h: { de: 'Hilfe', en: 'Help', fr: 'Aide', it: 'Aiuto', es: 'Ayuda' },
  help_loc_h: { de: 'Die Ortung findet uns nicht', en: 'It cannot find our position', fr: 'Notre position n’est pas trouvée', it: 'La nostra posizione non viene trovata', es: 'No encuentra nuestra posición' },
  help_loc: { de: 'Zwischen hohen Häusern liegt der Fehler oft bei 30 m. Geht ein paar Schritte auf den offenen Platz, wartet fünf Sekunden und tippt nochmals. Oder nehmt den Code vom Schild am Posten, der funktioniert immer.', en: 'Between tall houses it is often 30 m off. Walk a few steps into the open, wait five seconds and tap again. Or use the code from the sign at the spot, that always works.', fr: 'Entre de hautes maisons, l’erreur est souvent de 30 m. Faites quelques pas vers un endroit dégagé, attendez cinq secondes et touchez de nouveau. Ou prenez le code du panneau sur place, il fonctionne toujours.', it: 'Tra case alte l’errore è spesso di 30 m. Fate qualche passo verso uno spazio aperto, aspettate cinque secondi e toccate di nuovo. Oppure usate il codice del cartello sul posto, quello funziona sempre.', es: 'Entre casas altas el error suele ser de 30 m. Dad unos pasos hacia un espacio abierto, esperad cinco segundos y tocad otra vez. O usad el código del cartel que hay en el lugar, ese funciona siempre.' },
  help_stuck_h: { de: 'Wir stecken fest', en: 'We are stuck', fr: 'Nous sommes bloqués', it: 'Siamo bloccati', es: 'Estamos atascados' },
  help_stuck: { de: 'Die Hinweise öffnen sich von selbst, je länger ihr am Posten seid. Der letzte verrät die Lösung.', en: 'The hints open by themselves, the longer you are at the spot. The last one gives the answer away.', fr: 'Les indices s’ouvrent tout seuls à mesure que vous restez sur place. Le dernier donne la solution.', it: 'Gli indizi si aprono da soli, più a lungo restate sul posto. L’ultimo svela la soluzione.', es: 'Las pistas se abren solas cuanto más tiempo estéis en el lugar. La última revela la solución.' },
  help_ar_h: { de: 'Die Kamera erkennt das Muster nicht', en: 'The camera does not recognise the pattern', fr: 'La caméra ne reconnaît pas le motif', it: 'La fotocamera non riconosce il motivo', es: 'La cámara no reconoce el patrón' },
  help_ar: { de: 'Das ganze Muster ins Bild nehmen, das Handy einen Moment ruhig halten und nicht zu schräg darauf schauen. Gegen Spiegelungen hilft ein Schritt zur Seite, bei Dämmerung mehr Licht. Und wenn gar nichts geht: der Code vom Schild.', en: 'Get the whole pattern into view, hold the phone still for a moment and do not look at it from too steep an angle. A step to the side helps against reflections, more light at dusk. And if nothing works: the code from the sign.', fr: 'Cadrez tout le motif, tenez le téléphone immobile un instant et ne le regardez pas trop de biais. Contre les reflets, un pas de côté aide ; au crépuscule, plus de lumière. Et si rien ne marche : le code du panneau.', it: 'Inquadrate tutto il motivo, tenete fermo il telefono per un momento e non guardatelo troppo di lato. Contro i riflessi aiuta un passo di lato, al crepuscolo più luce. E se non funziona nulla: il codice del cartello.', es: 'Encuadrad todo el patrón, mantened el móvil quieto un momento y no lo miréis demasiado de lado. Contra los reflejos ayuda dar un paso al lado, y al anochecer, más luz. Y si nada funciona: el código del cartel.' },
  help_bat_h: { de: 'Das Handy ist fast leer', en: 'The phone is nearly empty', fr: 'Le téléphone est presque déchargé', it: 'Il telefono è quasi scarico', es: 'El móvil está casi sin batería' },
  help_bat: { de: 'Oben auf das Team-Symbol tippen: mit dem QR-Code oder dem Beitritts-Code {code} steigt ein zweites Handy in denselben Trail ein, genau dort, wo ihr seid.', en: 'Tap the team symbol at the top: with the QR code or the join code {code}, a second phone joins the same trail, exactly where you are.', fr: 'Touchez le symbole de l’équipe en haut : avec le QR code ou le code d’accès {code}, un deuxième téléphone rejoint le même parcours, exactement là où vous êtes.', it: 'Toccate in alto il simbolo della squadra: con il codice QR o il codice di accesso {code} un secondo telefono entra nello stesso percorso, esattamente dove siete.', es: 'Tocad arriba el símbolo del equipo: con el código QR o el código de acceso {code}, un segundo móvil entra en el mismo recorrido, justo donde estáis.' },

  // the team
  team_open: { de: 'Team: weitere Handys verbinden', en: 'Team: connect more phones', fr: 'Équipe : connecter d’autres téléphones', it: 'Squadra: collegare altri telefoni', es: 'Equipo: conectar más móviles' },
  team_h: { de: 'Euer Team', en: 'Your team', fr: 'Votre équipe', it: 'La vostra squadra', es: 'Vuestro equipo' },
  team_p: { de: 'Mehr Handys, mehr Augen. Alle sehen dasselbe, und was ein Handy löst, ist für alle gelöst.', en: 'More phones, more eyes. All of them see the same, and what one phone solves is solved for everybody.', fr: 'Plus de téléphones, plus d’yeux. Tous voient la même chose, et ce qu’un téléphone résout est résolu pour tous.', it: 'Più telefoni, più occhi. Tutti vedono la stessa cosa, e quello che risolve un telefono è risolto per tutti.', es: 'Más móviles, más ojos. Todos ven lo mismo, y lo que resuelve un móvil queda resuelto para todos.' },
  team_qr: { de: 'QR-Code zum Beitreten', en: 'QR code for joining', fr: 'QR code pour rejoindre l’équipe', it: 'Codice QR per unirsi', es: 'Código QR para unirse' },
  team_code: { de: 'Beitritts-Code {code}', en: 'Join code {code}', fr: 'Code d’accès {code}', it: 'Codice di accesso {code}', es: 'Código de acceso {code}' },
  team_how: { de: 'Mit dem zweiten Handy den QR-Code scannen. Oder dort den Trail öffnen, „Ich bin im Team“ wählen und den Code eintippen.', en: 'Scan the QR code with the second phone. Or open the trail there, choose “I am in a team” and type the code.', fr: 'Scannez le QR code avec le deuxième téléphone. Ou ouvrez-y le parcours, choisissez « Je suis dans l’équipe » et saisissez le code.', it: 'Scansionate il codice QR con il secondo telefono. Oppure aprite lì il percorso, scegliete «Sono nella squadra» e inserite il codice.', es: 'Escanead el código QR con el segundo móvil. O abrid allí el recorrido, elegid «Estoy en el equipo» y escribid el código.' },
  phones: { de: 'Gerade sind {n} Handys verbunden.', en: '{n} phones are connected right now.', fr: '{n} téléphones sont connectés en ce moment.', it: 'Al momento sono collegati {n} telefoni.', es: 'Ahora hay {n} móviles conectados.' },
  phones_1: { de: 'Gerade ist nur dieses Handy verbunden.', en: 'Only this phone is connected right now.', fr: 'Seul ce téléphone est connecté en ce moment.', it: 'Al momento è collegato solo questo telefono.', es: 'Ahora solo está conectado este móvil.' },
  live_start: { de: 'Euer Team hat gestartet.', en: 'Your team has started.', fr: 'Votre équipe a commencé.', it: 'La vostra squadra ha iniziato.', es: 'Vuestro equipo ha empezado.' },
  live_solved: { de: 'Auf einem anderen Handy gelöst.', en: 'Solved on another phone.', fr: 'Résolu sur un autre téléphone.', it: 'Risolto su un altro telefono.', es: 'Resuelto en otro móvil.' },
  live_skipped: { de: 'Auf einem anderen Handy übersprungen.', en: 'Skipped on another phone.', fr: 'Passé sur un autre téléphone.', it: 'Saltato su un altro telefono.', es: 'Saltado en otro móvil.' },
  live_already: { de: 'Schon gelöst, auf einem anderen Handy.', en: 'Already solved, on another phone.', fr: 'Déjà résolu, sur un autre téléphone.', it: 'Già risolto, su un altro telefono.', es: 'Ya resuelto, en otro móvil.' },

  // the language, always read in the one it stands for
  lang_name: { de: 'Deutsch', en: 'English', fr: 'Français', it: 'Italiano', es: 'Español' },
  lang_play: { de: 'Auf Deutsch spielen', en: 'Play in English', fr: 'Jouer en français', it: 'Giocare in italiano', es: 'Jugar en español' },
  lang_h: { de: 'Sprache', en: 'Language', fr: 'Langue', it: 'Lingua', es: 'Idioma' },
  lang_note: { de: 'Jedes Handy kann seine eigene haben.', en: 'Every phone can have its own.', fr: 'Chaque téléphone peut avoir la sienne.', it: 'Ogni telefono può avere la sua.', es: 'Cada móvil puede tener el suyo.' },
  lang_now: { de: 'Weiter auf Deutsch.', en: 'Now in English.', fr: 'Et maintenant en français.', it: 'Ora in italiano.', es: 'Ahora en español.' },
};
const AT_LANGS = ['de', 'en', 'fr', 'it', 'es'];
let AT_LANG = 'de';
function setWords(lang) { AT_LANG = AT_LANGS.includes(lang) ? lang : 'de'; }
function T(key, vars, lang) {
  const n = vars && vars.n, row = (n !== undefined && AT_WORDS[key + '_' + n]) || AT_WORDS[key];
  if (!row) return key;
  return (row[lang || AT_LANG] || row.de).replace(/\{(\w+)\}/g, (all, k) => vars && vars[k] !== undefined ? vars[k] : all);
}
