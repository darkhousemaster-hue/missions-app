---
title: "MiSSiONS Editor"
subtitle: "Writing games at missions-editor.mysterygames.ch"
lang: en
manifest: editor-en
---

# What it is for

In the editor you write games for MiSSiONS and Rail Adventure: modes,
missions, texts in every language, answers, hints and GPS targets. A
game is done when you export it as a file. Someone with the settings
password then imports that file into the app.

The editor is completely separate from the app. It sees no running
games, no teams and no settings, and it cannot change anything in the
app.

> **The editor saves nothing.** Everything you write exists only in
> this browser tab. If you close the tab, reload the page or lock the
> editor, it is all gone. So export your work regularly. To carry on
> later, import the file again next time.

# Opening

Open **missions-editor.mysterygames.ch** and enter the PIN. You get the
PIN from the person who looks after the app. The app's settings
password opens the editor too. Below the field you choose the language.

After 10 wrong tries you have to wait 15 minutes.

::shot:ed-01-pin

After opening, the editor is empty. On the left you choose
**MiSSiONS** or **Rail Adventure**. The bar at the top shows:

- the note that nothing is saved;
- **Changes not exported** as soon as you have changed something that
  you have not exported yet;
- **Handbook**: this handbook in the chosen language;
- the editor's **language**;
- **Lock**: closes the editor and deletes everything in the tab.

::shot:ed-02-start

# Working with files

## Carrying on: Import

**Import** opens a file you exported earlier, or a file from the app.
For MiSSiONS the editor also creates the modes and locations named in
the file. For Rail Adventure, **Import** in the empty area creates the
mode from the file. If a mode is already open, the file's missions are
added to that mode.

::shot:ed-03-missions

## Keeping your work: Export

**Export** saves your work as a file on your device:

- **MiSSiONS:** all MiSSiONS of the selected mode, as
  `missions-<mode>-<date>.json`. If you have several modes, export each
  one. With **Select** you can also export just some MiSSiONS.
- **Rail Adventure:** the selected mode with all its missions and
  hints, as `cityrush-missions-<mode>-<date>.json`.

As long as something is not exported, the top bar says **Changes not
exported**. If you then try to leave the page, the browser asks first.

::shot:ed-05-dirty

> The file is the only copy of your work. Give it a clear name and keep
> it safe.

# Writing MiSSiONS

## Modes

**＋ Mode** creates a mode. In the editor it needs only a name. The
pencil on a mode renames it or deletes it together with its MiSSiONS.
Ruleset, timer, tile and end picture are set in the app after the
import.

::shot:ed-06-mode

## MiSSiONS

**＋ MiSSiON** creates a new mission, **Edit** opens an existing one.
You choose whether teams hand in a photo or a video, enter the name,
points, story and task, and decide whether the mission also works
indoors.

- The language buttons (DE, EN, FR, IT, ES, ZH) switch between the
  languages of a field. A tick shows where there is text already.
- **Auto-translate** fills empty languages from the German text. Read
  the translation afterwards.
- For the **Location** you pick an existing one, **Pool** for all
  locations, or **＋ New location…**.

Multiple photos and the task picture are not part of the file. They
are set in the app after the import.

::shot:ed-04-mission

# Writing Rail Adventure

**＋ Mode** creates a Rail Adventure mode, here too with just a name.
Allowed media, duration, languages and the look are set in the app.

::shot:ed-07-cr

**＋ Mission** creates a mission, the pencil opens an existing one. As
in the app you choose what players do (Quiz, Photo / video, Puzzle,
Draw, Scan), set the GPS target with its radius, and write the task,
answers and hints.

Pictures do not belong in the editor: puzzle pictures, the task
picture, AR target pictures and hint pictures are added in the app
after the import. The editor says so where a picture would go. If a
mission already has pictures because the file comes from the app, they
stay in the export.

::shot:ed-08-cr-puzzle

# Into the app

Someone with the settings password does this in the app under
**Settings**:

1. **MiSSiONS:** First create the modes and locations with exactly the
   names in the file, if they do not exist yet. Then click **Import**
   under **MiSSiONS** and choose the file. MiSSiONS whose mode is
   missing go into the selected mode; those without a matching location
   go into the pool.
2. **Rail Adventure:** Create or select the mode the missions should go
   into, then **Import**. The missions arrive with their hints after
   the existing ones.
3. Then add in the app what the editor does not know: pictures,
   multiple photos, rulesets and the settings of the modes.

# Locking and sessions

**Lock** ends the session and deletes everything in the tab. If
something is not exported yet, the editor asks first.

A session lasts at most 12 hours and also ends when the server
restarts. Your work stays in the tab: when the editor needs the server
again, for example to translate, it asks for the PIN and carries on.

# Questions

**I closed the tab. Is my work gone?**
Yes, unless you exported it. With the file you get it back through
**Import**.

**Can I test or start a game in the editor?**
No. The editor only writes files. Games are played in the app.

**Why can I not upload pictures?**
Pictures live on the app's server, and the editor is not connected to
it. They are added in the app after the import.

**Where is the PIN set?**
In the app under **Settings › Security › Editor PIN**.
