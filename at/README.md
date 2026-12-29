# AdventureTrail

A self-guided, game-master-less story trail. Teams redeem a key, walk a city,
unlock stations by answering what they found there (or by GPS), and follow a
continuous story with ARG artefacts along the way.

This is an **experiment**. It is built so it can be removed in five minutes
without touching MiSSiONS or Rail Adventure.

---

## How it is isolated

Everything lives behind four hard boundaries.

| Boundary | Rule |
|---|---|
| **Files** | All server code is in `at/`. Three pages, `public/at-studio.html`, `public/at-designer.html` and `public/at-play.html`, and their scripts `public/js/at-*.js`. The only other touch is three marked blocks in `public/gm.html` that hang the studio in the settings sidebar. |
| **Database** | Every table is prefixed `at_`. No AdventureTrail column is ever added to an existing table. |
| **Routes** | Everything is under `/api/at/*`. No existing route is modified. |
| **Uploads** | Everything lands in `uploads/at/`. |

The dependency only ever points one way: `server.js` hands this module what it
needs (`db`, `io`, `upload`, `UPLOAD_DIR`, `isGmAuthed`). This module never
reaches back into server internals, and nothing in MiSSiONS imports from `at/`.

The mount in `server.js` is wrapped in a `try/catch`, so a half-deleted or
broken module logs a line and the rest of the app still boots.

## Turning it off

```
AT_ENABLED=0
```

in the environment. The routes are never mounted and the pages have nothing to talk to. The
tables stay, so nothing is lost.

## Removing it for good

1. Delete the folder `at/`.
2. Delete everything named `at-...` in `public/` and `public/js/`: the pages
   `at-studio.html`, `at-play.html` and `at-designer.html`, and the scripts
   `at-design.js`, `at-theme.js`, `at-ar.js`, `at-studio-tools.js`,
   `at-studio-finds.js`, `at-studio-trail.js`, `at-studio-sound.js`,
   `at-studio-points.js`, `at-studio-ai.js`, `at-words.js`, `at-ring.js`, `at-riddles.js`,
   `at-pause.js`, `at-talk.js`, `at-stage.js`, `at-window.js`, `at-overlay.js`, `at-dial.js`,
   `at-vote.js`, `at-sound.js`, `at-music.js` and `at-points.js`.
3. In `server.js`, delete the block marked `── AdventureTrail ──`. It is six
   lines and touches nothing else.
4. In `public/gm.html`, delete the three blocks marked
   `AdventureTrail · experimental`: the sidebar button, the `stab-advtrail`
   panel, and the lazy-load hook in `switchSettingsTab`. About a dozen lines.
5. Delete `uploads/at/`.
6. Drop the tables, if you want the space back:

```sql
DROP TABLE IF EXISTS at_ai_copies;
DROP TABLE IF EXISTS at_ai_files;
DROP TABLE IF EXISTS at_ai_log;
DROP TABLE IF EXISTS at_ai;
DROP TABLE IF EXISTS at_votes;
DROP TABLE IF EXISTS at_run_progress;
DROP TABLE IF EXISTS at_run_phones;
DROP TABLE IF EXISTS at_runs;
DROP TABLE IF EXISTS at_keys;
DROP TABLE IF EXISTS at_assets;
DROP TABLE IF EXISTS at_hints;
DROP TABLE IF EXISTS at_edges;
DROP TABLE IF EXISTS at_nodes;
DROP TABLE IF EXISTS at_trails;
```

Step 6 is optional. Leaving the tables costs nothing and keeps the door open.

`public/js/dialog.js` stays. It belongs to the main app, which uses it on every
screen; AdventureTrail only borrows it.

## The test key

`1898` always works and never runs out. Every redemption starts a fresh run on
the trail being edited, or else the newest live one, so a trail can be walked
again and again without minting anything. "Spieler-Ansicht" in the studio opens
`/at-play.html?trail=<id>`, and the key then starts that trail, a draft too.
Real keys do not look at it and stay single use: redeeming
one twice returns the same run, which is what lets a team reload mid-trail.

## What is here

- `db.js` schema and data layer. Creates its own tables on first require.
- `routes.js` the Express router, mounted once.
- `clean.js` what may be stored, and in which shape: page designs, objects,
  riddles, colours, finds, and what a file really is by its first bytes. The
  studio's routes and the trail file use the same checks.
- `answers.js` whether a typed answer passes, for the game and for the studio's
  field to try one out.
- `trail-file.js` a trail as a file: export and import. `zip.js` reads and
  writes the ZIP underneath.
- `ai.js` what an AI may do to a trail, `mcp.js` the protocol it speaks,
  `ai-guide.md` what it reads before it begins, and `fetch-file.js`, which gets a
  file from a public address and from nowhere else.
- `fonts/` two typefaces a trail can bring along, Grenze Gotisch and Alegreya
  Sans, under the SIL Open Font License 1.1 (the licences are beside them).
- `samples/` two 3D objects (a chest, a key) a manager can pick to try AR,
  and the script that builds them (`node at/samples/build-samples.js`); and a
  test pattern for pattern AR, an old town map (`marker.jpg`, its compiled
  target `marker.mind`, `marker.json`), built by `build-marker.cjs`, which
  needs Playwright: `NODE_PATH="$(npm root -g)" node at/samples/build-marker.cjs`.
- `public/at-studio.html` the trail editor (GM-gated). Of the newer tools,
  `public/js/at-studio-tools.js` has the dialogs and riddles,
  `public/js/at-studio-finds.js` the forms for finds that are a small tool,
  `public/js/at-studio-trail.js` the settings of the whole trail,
  `public/js/at-studio-sound.js` their page about music and short sounds,
  `public/js/at-studio-points.js` the one about points, and
  `public/js/at-studio-ai.js` the one about the AI, which also makes the canvas
  follow while one is at work.
- `public/at-play.html` the player app. Its parts: `public/js/at-words.js` the
  player's own words in five languages, `public/js/at-ring.js` what a team
  carries, `public/js/at-sound.js` the voices, what music plays and on which phone,
  `public/js/at-music.js` the engine that plays it,
  `public/js/at-points.js` what is seen of the points,
  `public/js/at-riddles.js` the riddles that are not typed,
  `public/js/at-pause.js` the pause after a wrong answer,
  `public/js/at-talk.js` one of them, the talk with a figure,
  `public/js/at-vote.js` another, the verdict,
  `public/js/at-window.js` the time window, `public/js/at-overlay.js` then and
  now and `public/js/at-dial.js` the cipher disk. `public/js/at-stage.js` is
  what a find needs that takes the whole phone: the screen, the finger, the
  sensor.
- `public/at-designer.html` the page designer, opened from a part's Seite tab.
- `public/js/at-design.js` the one renderer for designed pages, shared by the
  player, the designer and the studio's thumbnail.
- `public/js/at-theme.js` a trail's own colours and fonts, for the player, the
  designer and the studio's previews.
- `public/js/at-ar.js` pattern AR: compiling a pattern, the camera view, and
  the studio's placement preview. An ES module; MindAR 1.2.5 and three.js
  0.160.0 come from the app itself (`public/js/vendor/`) through the import map
  in the studio and player.

## A trail as a file

"Exportieren" and "Importieren" in the studio, or
`GET /api/at/trails/:id/export` and `POST /api/at/trails/import` (field
`file`), both behind the GM login. The file is a ZIP with `trail.json` and the
trail's files under `files/`. It holds everything that makes the trail, and no
keys and no runs. In it parts and finds go by a `key`, never by a number from
the database, and a value that starts with `files/` is a file from the ZIP.

- An import always makes a new trail, and always a draft. It never changes one
  that is there.
- Everything is checked before anything is stored, with the same rules as an
  upload in the studio. If something is wrong, nothing is left behind, and the
  answer lists every mistake with the part and the file it belongs to.
- Limits: 400 files, 200 MB unpacked, names only `trail.json` and
  `files/` with letters, digits, dot, dash and underscore. On the public
  address Cloudflare stops a single upload at 100 MB.
- Export, import and export again gives the same `trail.json`.
- A picture used by a design, an object or a riddle is stored once (`at/d-...`)
  and goes when its last use goes. So is a voice. The files of a find belong to that find
  alone, because deleting the find deletes them.

## Objects, and riddles without typing

- `at_nodes.gives` is an object the team keeps: `{id, name, text, image}`. It
  has it as soon as the part is done or skipped. The phones get
  `run.ring` (what they have, in the order they got it) and `run.ring_total`
  (how many this team can get on the way it chose). Two parts in two branches
  can give the same `id`.
- `at_nodes.riddle` is a riddle that is not typed. `riddle.form` says which kind;
  no riddle, or `text`, is the typed answer. The trigger stays `answer`, so
  hints, the code on the sign and skipping work with every kind.
- `match` puts objects into places. The phone gets the places and never what
  belongs there. A wrong try is told how many are right, not which. A place whose
  object the team can not have, because it took another branch, is open already.
- `questions` is a talk with a figure and a decision at its end; without
  questions it is a plain question with choices. An answer reaches a phone only
  after somebody asked (`POST /api/at/run/:runId/node/:nodeId/ask`), and which
  choice is right, and who lied, never do. What the team said belongs to the
  team: it is kept in `at_run_progress.data`, so every phone, and a phone that
  comes back, shows the same talk.
- `vote` is a verdict, a question without a right answer. A team has one vote,
  and any answer takes it on. The votes are in `at_votes`, without a tie to the
  run, so the count stays when old games are gone, and nothing in it says who
  played. What the others said reaches a phone only after its own team has
  voted, and in percent only from five votes on. Games with the test key see the
  result and are not counted. Votes are not part of the trail file.
- What a phone gets is put together in `playerView` and `riddleView`, field by
  field. A new field of a riddle reaches no phone until it is named there.
- `POST /api/at/picture` (GM login) stores a picture for an object or a riddle.
  One that no part uses goes away with the next clean-up.
- A new kind of riddle needs: its shape in `clean.js`, its view and its answer in
  `routes.js`, a form in `at-riddles.js` (`body`, `foot`, `wire`) and an editor in
  `at-studio-tools.js` (`empty`, `edit`), and its rules in `/check`.

## Typed answers

`at_nodes.answer_match` says how strictly an answer is compared. The rules are in
`answers.js` and nowhere else.

- `exact` is letter by letter, only capitals do not matter; `answer_case_sensitive`
  means exact with capitals, whatever else is chosen. Parts from before have it,
  and so has a part in a trail file that says nothing. A part made in the studio
  begins with `typos`.
- `spelling` folds both sides first: only letters and digits are left, small,
  without accents; ä, ae and a are the same, and so are ö, ü and ß and their
  other spellings. An article at the front may be there or not, in all five
  languages.
- `typos` lets small slips pass as well: one for an answer of five to eight
  letters, two from nine on, the article not counted. A slip is a letter too
  many, too few, wrong, or two swapped.
- Numbers have no slips. With a digit in it an answer is folded, but no more. A
  number in words never passes for another one, though it may be a slip away
  ("zweiunddreissig" and "dreiunddreissig", "fifteenth" and "sixteenth
  century"), and that also holds inside a sentence. A slip in the number word
  itself passes. Roman figures and a letter at the end, both in capitals, have
  to be right ("Karl V", "XVIe siècle", "Haus B").
- One slip more than allowed is `reason: "close"`, from four letters on and never
  for a number. It says nothing about which answer it was close to.
- It is always the whole answer. The answers of all languages count, whichever
  language the team plays in. The code on the sign is asked for before and has
  its own rule.
- `POST /api/at/nodes/:id/try` (GM login) is the studio's field: the same check,
  with what stands in the form, saved or not.

## The pause after a wrong answer

Whoever only tries gets through any small number and any question with choices. So the
whole team waits before its next answer is looked at: 20 seconds, then 40, then always
60 (`PAUSES` in `routes.js`). The first wrong answer that is typed and the first wrong
try at a lock are free, the first wrong choice is not.

- Only a new wrong answer starts one. The same one again, a near miss, an empty field and
  a wrong code at a riddle with a form of its own do not. A place and a verdict have none.
- While it runs, `POST .../solve` looks at nothing but the code from the sign and says
  `reason: "wait"`, the same for right and wrong. Hints, questions to a figure and
  skipping go on. Where that code is what the part asks for, it waits as well.
- It belongs to one part of one run (`at_run_progress.data`: `wrong`, what was tried, and
  `until`). Every phone reads `wait_s` at the part, and `try` on the live line says that a
  pause began. Points do not come into it: waiting costs none.
- The button that checks an answer counts down. At choices a line does: above them, or in
  a list right below the words about the last one. The page moves just far enough to show
  it, and where it is out of sight a tap says how long in a short message.
- There is no setting for it. A better question helps more, so the check before going live
  names the parts whose answer is a single digit.

## Finds that take the whole phone

`window` is a wide picture of the past that turns with the phone. `overlay` is
an old picture over what the camera sees, or over a picture of today where there
is no camera. `dial` is a cipher disk, two rings of letters of which the inner
one turns; it is the only one that needs no picture, because the app draws one.

- Their settings are in `at_assets.meta`, in the shape `clean.js` gives them
  (`TOOL_META`), and a phone gets exactly that shape, with its words in the
  team's language. Both pictures belong to the find and go with it.
- A new one comes through `POST /api/at/nodes/:id/assets/tool` (`file`, `kind`,
  `title`, `meta`), the second picture through
  `POST /api/at/assets/:id/picture/:which` (`now` or `inner`; `path` replaces
  the first one). A file name inside `meta` is ignored.
- `ATStage.motion().start()` has to be called straight from the tap, before
  anything that waits, or an iPhone never asks for the sensor.
- Which way the phone looks is worked out from all three angles
  (`ATStage.look`), so it holds upright, tilted and sideways. The compass is
  listened to for the first second and a half only and gives the direction to
  start from; after that the motion sensor alone moves the picture, because
  iron and old walls bend a compass while people walk.
- What is on the screen is the sensor plus what the finger added. That is why a
  drag stays when they turn on, and why no sensor at all works too.
- The studio's "Ausprobieren" opens the same screen the team gets.
- Pictures for these finds are held by the page as `Image` objects, not only
  fetched: an iPhone lets go of a fetched copy sooner than one thinks.

## A trail's own look

`at_trails.theme` holds up to eight colours (`bg`, `bg2`, `card`, `line`, `ink`,
`ink2`, `accent`, `accent_ink`), two fonts (`display`, `body`) and `upper: false`
for headings that are not in capitals. All of it is optional, and an empty theme
is the look the player always had: then nothing at all is set.

- The pages are written with CSS variables. `ATTheme.apply(theme, element)` sets
  them, and works out what follows from the eight: quieter text, fields, shades,
  the colours for right and wrong. A new style in the player names a variable
  with today's value behind it, `var(--shade,oklch(...))`, or it will look wrong
  in a light trail.
- The server stores only what can be read, 4.5:1 for each of the pairs in
  `THEME_PAIRS` (`clean.js`). `at-theme.js` counts the same way, so the studio
  can say it while somebody chooses, and offer the nearest colour that works.
- On a designed page a button, a text or the content box without a colour
  (`null`) goes by the trail's. A content box that has a ground of its own gets
  words that can be read on it (`ATTheme.within`).
- In a trail with a look of its own the words after a designed page stand on that
  page's picture, and the last page on the picture of the end.
- The phone keeps the look beside the run (`at_theme` in its local storage), so a
  page that is opened again starts in it, before the trail has arrived.
- Fonts come from `/api/at/font/<file>.woff2` and are only asked for by a trail
  that uses them. The page waits for them 1.2 seconds at most, and once. Single
  letters, as on the cipher disk, are never set in a blackletter.

## Languages

`at_trails.langs` says which languages a trail has, the first one is its main
language. With more than one the player asks after the code, and under help it
can be changed.

- The choice belongs to a phone, not to the team: it stands in its local storage
  (`at_lang`) and goes along with every request (`X-AT-Lang`), so two phones of
  one team can read the same part in two languages. `at_runs.lang` is what counts
  for a request that says nothing. The answer has only words in that language
  in it, and a text it lacks comes in the main one.
- A find can be for one language (`appear_when.lang`), a map with street names
  for example. If a part has such finds but none in the phone's language, those
  in the main language are shown, so nobody misses a clue. With halves this is
  decided for each half (`readable` in `routes.js`).
- The player's own words are in `public/js/at-words.js`, `T('key')`, and nowhere
  else. A fixed text in `at-play.html` names its word with `data-w` (its label
  with `data-w-label`), and the German in the page is what stands there until
  the script runs. A new word needs all five languages.
- Before a run is there, the page speaks the phone's language, or English when
  that is none of the five.
- Everything on a screen comes from the state, so a change of language draws the
  same screen again (`again` in `at-play.html`). A form of a riddle that has an
  end of its own gets `anew` for that (`end(d, then, anew)`).
- The studio writes the main language. The texts in the others come with the
  trail file or from the page designer, and `/check` lists what is missing.

What else the phones are told about a trail: `trail.locates`, whether any part
needs the location, or else they do not ask for it; and in a trail of more than
twelve parts `way`, how many this team has behind it and how many there are on
the way it chose.

## Texts read aloud

Every text can have a voice, one recording per language: `at_nodes.voice`
(`task`, `arrive`, `depart`), in a talk `opening_voice`, `items[].a_voice` and
`choices[].reply_voice`, in a letter `meta.voice`. The text always stays on the
screen. A trail without voices gets nothing of all this: no question, no
speaker, no new field in what the phones are told.

- One phone of a team plays, two side by side would echo. `at_runs.sound_on`
  says which: NULL while nobody has decided, empty for off, otherwise the
  device. The first phone is asked ("Mit Ton", "Ohne Ton"), because a phone may
  only play after a tap; that tap opens the player for everything that follows.
  Turning it on elsewhere moves it (`POST /run/:id/sound`), and only the phone
  that has it can turn it off. A tap on the button beside a text plays it on any
  phone.
- A phone gets the file names in its own language and nothing in place of one
  that is missing. A voice says what its text says, so it leaves the server with
  the text and not earlier: an answer once it was asked for, a reaction once the
  choice was tried, the words after a part once it is solved (`voicesOf` and
  `riddleView` in `routes.js`). A new text with a voice belongs in `voicesOf`,
  or its file is not cleaned up and `/check` does not see it.
- A text says that it can be heard with `ATSound.told(text, path)` or
  `ATSound.button(path)`, nothing more. `at-sound.js` looks at the screen after
  every change: a new button starts by itself, once for each run and text; one
  whose text is gone falls silent. A letter is read each time it is opened.
- It is one `<audio>` for all voices, not Web Audio: an iPhone that is switched
  to silent plays the one and not the other. A voice waits for a recording or a
  film that is running, and a film that starts ends it.
- Uploads: MP3, M4A, AAC and WAV up to 20 MB (`POST /api/at/sound`). No Ogg, not
  every iPhone plays it.

## Music and short sounds

`at_trails.sound` holds the pieces (`music`: `id`, `title`, `file`, `volume`,
`loop`, `plays`), the one the trail begins with (`start`) and four short sounds
(`effects`: `solved`, `wrong`, `gain`, `hint`). `at_nodes.music` is the piece of a
part, `none` for silence, or nothing: then what plays goes on. Voices and music
share the question at the start, the speaker and the one phone that plays.

- `musicOf` in `routes.js` tells a phone the pieces of the parts that are open
  and of those right behind them, so that they are there without a signal, and
  `before`: what plays by the way the team took, for a phone that did not hear it.
- Two files on the phone. `at-sound.js` knows the game: which piece belongs to
  the screen, a fifth of the volume while somebody speaks or a film runs, half of
  it on a way, a sound when something was solved. `at-music.js` knows only sound:
  it decodes a piece and lets it go round between two points (`<audio loop>`
  leaves a gap, because MP3 and AAC files begin and end with silence), fades from
  one piece into the next within two seconds, and fades one out after `plays`
  rounds. At most two are decoded at a time: two minutes of music are 45 MB.
- Web Audio needs a tap. An iPhone on silent plays it only because the page says
  `navigator.audioSession.type = 'playback'`. Behind the lock screen an iPhone can
  lose the engine for good; then the next tap makes a new one, and the music goes
  on where it was. That place is kept in the browser (`at_music_<run>`), so a page
  that is loaded again goes on there too.
- A short sound is not sent: the phone that plays sees that a part went from open
  to solved, whichever phone solved it. Only a wrong try needs a line of its own
  (`try`), and the server sends it only in a trail that has that sound or counts
  points.
- In the studio the pieces belong to the draft of the trail's settings
  (`at-studio-sound.js`). An upload can wait there until somebody saves, so
  `dropUnused` leaves a file nothing uses alone for a day.

## Points

`at_trails.scoring` says how a trail counts: `on`, then in percent of a part's
`points` what a hint costs (`hint`), the one with the answer (`solution`) and a
wrong try after the first (`wrong`), what a solved part always gives (`least`) and
a skipped one (`skip`), whether the teams are ranked (`board`), and the `titles` a
team can earn. Without it, or with `on` false, no phone hears a word of it.

- The server counts. `finishPart` in `routes.js` is the one way a part is finished.
  It writes down what the part was worth and what it gave (`at_run_progress.worth`
  and `earned`), so a later change to the trail leaves old results alone. The
  formula is `valueNow`. Time is in none of it, on purpose: nobody should run.
- The same wrong answer counts once, also when it is written a little differently or
  comes from two phones (`sense` in `answers.js`). A near miss is no wrong try.
- A hint that is due goes out as a number and a price. Its text stays here until
  `POST .../hint` opens it, and then it is open on every phone. What is left for a
  team that skips or uses the code from the sign (`by_skip`) is said beforehand too.
- `points_max` is the most the team can reach on its way. At a fork that is still
  ahead, `waysOn` walks every branch and the best one counts.
- A run is on the list once nothing is open any more or an `end` part is done
  (`at_runs.ended_at`; `finished_at` stays empty, the player would show its last page
  for good). What is still open beside the way can be solved from the last page, and
  counts too.
- The list has teams with a sold key only. A run with the test key sees where it
  would be, and nobody else sees it. A team types its name on the last page. In the
  studio a manager can take one off the list (`off_board`); its own result stays.
- On the phone (`at-points.js`) the total stands at the end of the progress line.
  What a riddle gave is shown once on every phone; the last total a phone has shown
  is kept in the browser (`at_points_<run>`).

## Two halves

A find can be for one half of the team's phones: `appear_when.phone` is 1 or 2.
A part with such finds is split, and the team has to tell each other what it
sees.

- The server decides who gets what (`share` in `routes.js`), and a phone never
  receives the finds of the other half, only their ids (`elsewhere`), so that a
  button of a designed page that would open one can be hidden. Reads have to
  say which phone they come from (`X-AT-Device`); one that does not say gets
  everything.
- `at_run_phones` keeps which phones a team has, in the order they came, and
  which half each got. A phone keeps its half when another one leaves. Three
  or more take turns.
- Nobody is left with half a riddle. A single phone sees both. If the others
  have not been heard of for two minutes, the one that is left sees both. The
  button "Beide Hälften zeigen" shows them on every phone. What was once shown
  together stays together for that part.
- A phone asleep in a pocket is waited for two minutes, counted from the moment
  the part opened, and after that not again until it is back.

## An AI that builds along

An AI such as Claude can work on a trail through a connector (MCP, Streamable HTTP).
There is one address for everybody, `/api/at/mcp`, set up once in the AI's own
settings, without a sign-in. What lets it in is the code of a trail, given in the
chat: every tool takes it as `code`. The studio makes it on the page "KI" of a
trail's settings. It belongs to the trail and not to a person, because the whole
team uses the same login; a new one makes the old one worthless. The same page says
how an AI is connected and, below that, how one works with it (`howPart` and
`usePart` in `at-studio-ai.js`). They name buttons of the studio: whoever renames
one changes it there too.

- Only a draft can be changed. An AI never sees teams, runs, keys, results or another
  trail, and can not start, sell or delete one. What it can do is in the twelve tools
  of `mcp.js`; everything it sends goes through the same checks as a trail file
  (`trail-file.js` and `clean.js`), and what is left out is reported as `notes`.
- A part has a key that stays (`at_nodes.file_key`, finds `at_assets.file_key`),
  and each reading says which `version` it was, a fingerprint of the part. Changing it
  needs that version, so nobody writes over what somebody else did in between. The other
  way round the studio sends `ai_seen`, the moment it last read the trail, and
  gets `409 ai_changed` where an AI has been since (`at_nodes.ai_at`,
  `at_trails.ai_at`). It then asks before it saves.
- Before the first change after a pause of 30 minutes the trail is kept as it is
  (`at_ai_copies`), and again once an hour while the work goes on: ten of them, for
  14 days. Files in a copy stay on the disk that long, so `unlinkRel` and
  `dropUnused` ask `listAiKept()` first.
- One answer holds at most 60,000 characters of parts. Claude Code takes 25,000 tokens
  from a tool and no more; what did not fit is named, and the AI reads on.
- The guide (`ai-guide.md`) is served by the tool `read_guide`, one topic at a time;
  a topic begins with a line `# topic: Title`. Whoever adds a field to a trail adds it
  there too, otherwise no AI will ever use it.
- A file comes in by one of three ways: a public https address (`fetch-file.js`:
  no ports, no numbers instead of a name, every address behind the name has to be a
  public one, at most three redirects), a `PUT` to `/api/at/ai/files/<name>` with the
  code in the header `X-Trail-Code`, or by hand on the page "KI". Whatever way it
  took, its first bytes have to fit its name.
- `mcp.js` speaks the version of 28 July 2026, which knows no sessions, and the older
  ones that begin with `initialize`. Nothing is kept between two calls in either, so
  a restart of the server interrupts nobody. A `GET` is answered with 405 and a
  sentence for people who open the address in a browser.

## Design decisions worth knowing before changing anything

- **Pattern AR runs in the browser, on the camera feed.** MindAR tracks the
  picture in plain JavaScript, so it works in Safari on the iPhone too, where
  WebXR does not exist; no app, no GPS. The studio compiles the pattern in the
  browser and stores the picture and its target together, so they always
  match; its tracking points give the "gut / mittel / schwer erkennbar"
  rating. The three.js version is pinned: this MindAR build imports
  `sRGBEncoding`, which three.js dropped in 0.162. Pattern files are served by
  their stored names (`/api/at/ar/:id/:file`), so a replaced file is a new
  address and no phone tracks a stale pattern out of its cache.

- **Several phones, one run.** Each run has one live stream
  (`/api/at/run/:id/live`, server-sent events). It only says what changed and on
  which phone; every phone then fetches the state itself, so nothing a team must
  not see travels on it. Up to twelve phones per run; a locked screen reconnects.

- **The answer is the primary key to a station**, not a QR code. A team can
  only know what is carved on the facade by standing in front of it, so the
  answer proves arrival with no permission, no battery and nothing on the wall
  to sticker over. GPS and QR are alternatives per station, not the default.
- **GPS is pulled, never watched.** iOS suspends JavaScript and closes the
  socket when the screen locks, so a background watch is impossible. Position
  is read when the team taps, with the screen on, and several samples are taken
  before judging.
- **Nothing a human must review can block progress.** There is no game master.
  Photos are collected for the ending, never gating.
- **Hints release themselves** on time at the post, and the last one resolves.
- **A Peilung owns no place.** No trigger, no answer, no radius, no coordinates.
  It reads the location of the next connected node, so moving a station moves
  every bearing that leads to it and there is nothing to keep in sync by hand.
  What it has is what every way has: a text, finds such as a map, and a page.
  With "Keine, nur der Text" (`nav_mode: 'none'`) it shows no distance and needs
  no place at its end.
- **Only a station or a riddle is solvable.** Every other kind is created with
  no trigger, because a start, a story beat or an ending is walked past rather
  than answered.

See `C:\projects\story-trail\research\FINDINGS.md` for the research these came
from.
