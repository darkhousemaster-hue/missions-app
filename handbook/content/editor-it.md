---
title: "MiSSiONS Editor"
subtitle: "Scrivere giochi su editor.missions.mysterygames.ch"
lang: it
manifest: editor-it
---

# A cosa serve

Nell’editor scrivi giochi per MiSSiONS e Rail Adventure: modalità,
missioni, testi in tutte le lingue, risposte, suggerimenti e obiettivi
GPS. Un gioco è pronto quando lo esporti in un file. Poi una persona con
la password delle impostazioni importa il file nell’app.

L’editor è del tutto separato dall’app. Non vede partite in corso,
squadre o impostazioni e non può modificare nulla nell’app.

> **L’editor non salva nulla.** Tutto ciò che scrivi esiste solo in
> questa scheda del browser. Se chiudi la scheda, ricarichi la pagina o
> blocchi l’editor, tutto sparisce. Esporta quindi il tuo lavoro
> regolarmente. Per continuare più tardi, importa di nuovo il file.

# Aprire

Apri **editor.missions.mysterygames.ch** e inserisci il PIN. Te lo dà
la persona che si occupa dell’app. Anche la password delle impostazioni
dell’app apre l’editor. Sotto il campo scegli la lingua.

Dopo 10 tentativi sbagliati devi aspettare 15 minuti.

::shot:ed-01-pin

Appena aperto, l’editor è vuoto. A sinistra scegli **MiSSiONS** o
**Rail Adventure**. La barra in alto mostra:

- la nota che non viene salvato nulla;
- **Modifiche non esportate** appena hai cambiato qualcosa che non hai
  ancora esportato;
- **Manuale**: questo manuale nella lingua scelta;
- la **lingua** dell’editor;
- **Blocca**: chiude l’editor e cancella tutto nella scheda.

::shot:ed-02-start

# Lavorare con i file

## Continuare: Importa

**Importa** apre un file che hai esportato prima, oppure un file
dell’app. Per MiSSiONS l’editor crea anche le modalità e i luoghi del
file. Per Rail Adventure, **Importa** nell’area vuota crea la modalità
del file. Se una modalità è già aperta, le missioni del file si
aggiungono a quella modalità.

::shot:ed-03-missions

## Conservare il lavoro: Esporta

**Esporta** salva il tuo lavoro in un file sul tuo dispositivo:

- **MiSSiONS:** tutte le MiSSiONS della modalità scelta, come
  `missions-<modalità>-<data>.json`. Se hai più modalità, esportale una
  per una. Con **Seleziona** puoi esportare anche solo alcune MiSSiONS.
- **Rail Adventure:** la modalità scelta con tutte le sue missioni e i
  suggerimenti, come `cityrush-missions-<modalità>-<data>.json`.

Finché qualcosa non è esportato, la barra in alto indica **Modifiche
non esportate**. Se vuoi lasciare la pagina in quel momento, il browser
chiede conferma.

::shot:ed-05-dirty

> Il file è l’unica copia del tuo lavoro. Dagli un nome chiaro e
> conservalo bene.

# Scrivere MiSSiONS

## Modalità

**＋ Modalità** crea una modalità. Nell’editor le serve solo un nome.
La matita su una modalità la rinomina o la elimina insieme alle sue
MiSSiONS. Set di regole, timer, riquadro e immagine finale si impostano
nell’app dopo l’importazione.

::shot:ed-06-mode

## MiSSiONS

**＋ MiSSiON** crea una nuova missione, **Modifica** ne apre una
esistente. Scegli se le squadre inviano una foto o un video, inserisci
nome, punti, storia e compito e decidi se la missione si può fare anche
al chiuso.

- I pulsanti delle lingue (DE, EN, FR, IT, ES, ZH) passano da una
  lingua all’altra in un campo. Una spunta indica dove c’è già testo.
- **Traduzione auto** riempie le lingue vuote partendo dal testo
  tedesco. Rileggi poi la traduzione.
- Per il **Luogo** scegli un luogo esistente, **Pool** per tutti i
  luoghi oppure **＋ Nuovo luogo…**.

Le foto multiple e l’immagine del compito non fanno parte del file. Si
impostano nell’app dopo l’importazione.

::shot:ed-04-mission

# Scrivere Rail Adventure

**＋ Modalità** crea una modalità Rail Adventure, anche qui solo con un
nome. Media consentiti, durata, lingue e aspetto si impostano nell’app.

::shot:ed-07-cr

**＋ Missione** crea una missione, la matita ne apre una esistente.
Come nell’app scegli cosa fanno i giocatori (Quiz, Foto / video,
Puzzle, Disegna, Scansiona), posizioni l’obiettivo GPS con il suo
raggio e scrivi compito, risposte e suggerimenti.

Le immagini non vanno nell’editor: immagini del puzzle, immagine del
compito, immagini bersaglio AR e immagini dei suggerimenti si
aggiungono nell’app dopo l’importazione. L’editor lo segnala dove
andrebbe un’immagine. Se una missione ha già delle immagini perché il
file viene dall’app, restano nell’esportazione.

::shot:ed-08-cr-puzzle

# Nell’app

Lo fa una persona con la password delle impostazioni, nell’app sotto
**Impostazioni**:

1. **MiSSiONS:** Prima creare le modalità e i luoghi con esattamente i
   nomi del file, se non esistono ancora. Poi, sotto **MiSSiONS**,
   cliccare **Importa** e scegliere il file. Le MiSSiONS la cui
   modalità manca finiscono nella modalità scelta, quelle senza un
   luogo corrispondente nel pool.
2. **Rail Adventure:** Creare o scegliere la modalità che deve ricevere
   le missioni, poi **Importa**. Le missioni arrivano con i loro
   suggerimenti dopo quelle esistenti.
3. Poi completare nell’app ciò che l’editor non conosce: immagini, foto
   multiple, set di regole e impostazioni delle modalità.

# Blocco e sessione

**Blocca** termina la sessione e cancella tutto nella scheda. Se
qualcosa non è ancora esportato, l’editor chiede prima.

Una sessione dura al massimo 12 ore e finisce anche quando il server si
riavvia. Il tuo lavoro resta nella scheda: quando l’editor ha di nuovo
bisogno del server, per esempio per tradurre, chiede il PIN e poi
continua.

# Domande frequenti

**Ho chiuso la scheda. Il mio lavoro è perso?**
Sì, se non l’hai esportato. Con il file lo recuperi tramite **Importa**.

**Posso provare o avviare una partita nell’editor?**
No. L’editor scrive solo file. Si gioca nell’app.

**Perché non posso caricare immagini?**
Le immagini sono sul server dell’app, e l’editor non è collegato a quel
server. Si aggiungono nell’app dopo l’importazione.

**Dove si imposta il PIN?**
Nell’app sotto **Impostazioni › Sicurezza › PIN dell’editor**.
