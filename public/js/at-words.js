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
};
let AT_LANG = 'de';
function setWords(lang) { AT_LANG = ['de', 'en', 'fr', 'it', 'es'].includes(lang) ? lang : 'de'; }
function T(key, vars) {
  const n = vars && vars.n, row = (n !== undefined && AT_WORDS[key + '_' + n]) || AT_WORDS[key];
  if (!row) return key;
  return (row[AT_LANG] || row.de).replace(/\{(\w+)\}/g, (all, k) => vars && vars[k] !== undefined ? vars[k] : all);
}
