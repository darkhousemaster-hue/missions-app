---
title: "MiSSiONS Editor"
subtitle: "Spiele schreiben unter editor.missions.mysterygames.ch"
lang: de
manifest: editor-de
---

# Worum es geht

Im Editor schreibst du Spiele für MiSSiONS und Rail Adventure: Modi,
Missionen, Texte in allen Sprachen, Antworten, Hinweise und GPS-Ziele.
Fertig ist ein Spiel, wenn du es als Datei exportierst. Diese Datei
spielt danach jemand mit dem Einstellungs-Passwort in die App ein.

Der Editor ist ganz von der App getrennt. Er sieht keine laufenden
Spiele, keine Teams und keine Einstellungen und kann in der App nichts
ändern.

> **Der Editor speichert nichts.** Alles, was du schreibst, gibt es nur
> in diesem Browser-Tab. Schliesst du den Tab, lädst du die Seite neu
> oder sperrst du den Editor, ist alles weg. Exportiere deine Arbeit
> deshalb regelmässig. Um weiterzuarbeiten, importierst du die Datei
> beim nächsten Mal wieder.

# Öffnen

Öffne **editor.missions.mysterygames.ch** und gib den PIN ein. Den PIN
bekommst du von der Person, die die App betreut. Das
Einstellungs-Passwort der App öffnet den Editor ebenfalls. Unter dem
Feld wählst du die Sprache.

Nach 10 falschen Versuchen musst du 15 Minuten warten.

::shot:ed-01-pin

Nach dem Öffnen ist der Editor leer. Links wählst du **MiSSiONS** oder
**Rail Adventure**. Die Leiste oben zeigt:

- den Hinweis, dass nichts gespeichert wird;
- **Nicht exportierte Änderungen**, sobald du etwas geändert und noch
  nicht exportiert hast;
- **Handbuch**: dieses Handbuch in der gewählten Sprache;
- die **Sprache** des Editors;
- **Sperren**: schliesst den Editor und löscht alles im Tab.

::shot:ed-02-start

# Mit Dateien arbeiten

## Weiterarbeiten: Import

**Import** öffnet eine Datei, die du früher exportiert hast, oder eine
Datei aus der App. Bei MiSSiONS legt der Editor die Modi und Standorte
aus der Datei gleich mit an. Bei Rail Adventure legt **Import** im
leeren Bereich den Modus aus der Datei an. Ist schon ein Modus offen,
kommen die Missionen der Datei zu diesem Modus dazu.

::shot:ed-03-missions

## Sichern: Export

**Export** speichert deine Arbeit als Datei auf deinem Gerät:

- **MiSSiONS:** alle MiSSiONS des gewählten Modus, als
  `missions-<modus>-<datum>.json`. Hast du mehrere Modi, exportierst du
  jeden einzeln. Mit **Auswählen** kannst du auch nur einige MiSSiONS
  exportieren.
- **Rail Adventure:** der gewählte Modus mit allen Missionen und
  Hinweisen, als `cityrush-missions-<modus>-<datum>.json`.

Solange etwas nicht exportiert ist, steht oben **Nicht exportierte
Änderungen**. Willst du die Seite dann verlassen, fragt der Browser
nach.

::shot:ed-05-dirty

> Die Datei ist die einzige Kopie deiner Arbeit. Gib ihr einen
> sprechenden Namen und bewahre sie gut auf.

# MiSSiONS schreiben

## Modi

Mit **＋ Modus** legst du einen Modus an. Im Editor braucht er nur einen
Namen. Mit dem Stift am Modus benennst du ihn um oder löschst ihn mit
seinen MiSSiONS. Regelwerk, Timer, Kachel und Endbild stellt man nach
dem Import in der App ein.

::shot:ed-06-mode

## MiSSiONS

**＋ MiSSiON** legt eine neue Mission an, **Bearbeiten** öffnet eine
bestehende. Du wählst, ob die Teams ein Foto oder ein Video einreichen,
gibst Name, Punkte, Story und Aufgabe ein und legst fest, ob die
Mission auch drinnen geht.

- Die Sprach-Knöpfe (DE, EN, FR, IT, ES, ZH) wechseln zwischen den
  Sprachen eines Felds. Ein Haken zeigt, wo schon Text steht.
- **Automatisch übersetzen** füllt leere Sprachen aus dem deutschen
  Text. Lies die Übersetzung danach durch.
- Beim **Standort** wählst du einen bestehenden, **Pool** für alle
  Standorte oder **＋ Neuer Standort…**.

Mehrfach-Fotos und das Aufgabenbild gehören nicht zur Datei. Sie werden
nach dem Import in der App eingestellt.

::shot:ed-04-mission

# Rail Adventure schreiben

Mit **＋ Modus** legst du einen Rail-Adventure-Modus an, auch hier nur
mit einem Namen. Erlaubte Medien, Dauer, Sprachen und das Aussehen
stellt man in der App ein.

::shot:ed-07-cr

**＋ Mission** legt eine Mission an, der Stift öffnet eine bestehende.
Wie in der App wählst du, was die Spieler tun (Quiz, Foto/Video,
Puzzle, Zeichnen, Scannen), setzt das GPS-Ziel mit Radius und schreibst
Aufgabe, Antworten und Hinweise.

Bilder gehören nicht in den Editor: Puzzle-Bilder, das Aufgabenbild,
AR-Zielbilder und Bilder zu Hinweisen fügt man nach dem Import in der
App hinzu. Der Editor sagt an der Stelle, wo ein Bild hingehört,
Bescheid. Hat eine Mission schon Bilder, weil die Datei aus der App
kommt, bleiben sie beim Export erhalten.

::shot:ed-08-cr-puzzle

# In die App bringen

Das macht jemand mit dem Einstellungs-Passwort in der App unter
**Einstellungen**:

1. **MiSSiONS:** Zuerst die Modi und Standorte mit genau den Namen aus
   der Datei anlegen, falls es sie noch nicht gibt. Dann unter
   **MiSSiONS** auf **Import** und die Datei wählen. MiSSiONS, deren
   Modus fehlt, landen im gewählten Modus, solche ohne passenden
   Standort im Pool.
2. **Rail Adventure:** Den Modus anlegen oder wählen, in den die
   Missionen sollen, dann **Import**. Die Missionen kommen mit ihren
   Hinweisen hinter die bestehenden.
3. Danach in der App ergänzen, was der Editor nicht kennt: Bilder,
   Mehrfach-Fotos, Regelwerke und die Einstellungen der Modi.

# Sperren und Sitzung

**Sperren** beendet die Sitzung und löscht alles im Tab. Ist noch etwas
nicht exportiert, fragt der Editor vorher nach.

Eine Sitzung dauert höchstens 12 Stunden und endet auch, wenn der
Server neu startet. Deine Arbeit bleibt dabei im Tab: Braucht der
Editor den Server wieder, zum Beispiel zum Übersetzen, fragt er nach
dem PIN und macht dann weiter.

# Häufige Fragen

**Ich habe den Tab geschlossen. Ist meine Arbeit weg?**
Ja, wenn du sie nicht exportiert hast. Mit der Datei holst du sie über
**Import** zurück.

**Kann ich im Editor ein Spiel testen oder starten?**
Nein. Der Editor schreibt nur Dateien. Gespielt wird in der App.

**Warum kann ich keine Bilder hochladen?**
Bilder liegen auf dem Server der App, und mit dem ist der Editor nicht
verbunden. Sie kommen nach dem Import in der App dazu.

**Wo stellt man den PIN ein?**
In der App unter **Einstellungen › Sicherheit › Editor-PIN**.
