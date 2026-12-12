---
title: "MiSSiONS Éditeur"
subtitle: "Écrire des jeux sur editor.missions.mysterygames.ch"
lang: fr
manifest: editor-fr
---

# À quoi il sert

Dans l’éditeur, tu écris des jeux pour MiSSiONS et Rail Adventure :
modes, missions, textes dans toutes les langues, réponses, indices et
cibles GPS. Un jeu est prêt quand tu l’exportes dans un fichier. Une
personne qui a le mot de passe des paramètres importe ensuite ce fichier
dans l’app.

L’éditeur est entièrement séparé de l’app. Il ne voit ni les parties en
cours, ni les équipes, ni les paramètres, et il ne peut rien modifier
dans l’app.

> **L’éditeur n’enregistre rien.** Tout ce que tu écris n’existe que
> dans cet onglet du navigateur. Si tu fermes l’onglet, recharges la
> page ou verrouilles l’éditeur, tout disparaît. Exporte donc ton
> travail régulièrement. Pour continuer plus tard, importe à nouveau le
> fichier.

# Ouvrir

Ouvre **editor.missions.mysterygames.ch** et saisis le PIN. La personne
qui s’occupe de l’app te le donne. Le mot de passe des paramètres de
l’app ouvre aussi l’éditeur. Sous le champ, tu choisis la langue.

Après 10 essais faux, il faut attendre 15 minutes.

::shot:ed-01-pin

À l’ouverture, l’éditeur est vide. À gauche, tu choisis **MiSSiONS**
ou **Rail Adventure**. La barre du haut montre :

- la note indiquant que rien n’est enregistré ;
- **Modifications non exportées** dès que tu as changé quelque chose
  sans l’exporter ;
- **Manuel** : ce manuel dans la langue choisie ;
- la **langue** de l’éditeur ;
- **Verrouiller** : ferme l’éditeur et efface tout dans l’onglet.

::shot:ed-02-start

# Travailler avec des fichiers

## Continuer : Importer

**Importer** ouvre un fichier que tu as exporté avant, ou un fichier de
l’app. Pour MiSSiONS, l’éditeur crée aussi les modes et les lieux du
fichier. Pour Rail Adventure, **Importer** dans la zone vide crée le
mode du fichier. Si un mode est déjà ouvert, les missions du fichier
s’ajoutent à ce mode.

::shot:ed-03-missions

## Garder ton travail : Exporter

**Exporter** enregistre ton travail dans un fichier sur ton appareil :

- **MiSSiONS :** toutes les MiSSiONS du mode choisi, sous
  `missions-<mode>-<date>.json`. Si tu as plusieurs modes, exporte-les
  un par un. Avec **Sélectionner**, tu peux aussi n’exporter que
  quelques MiSSiONS.
- **Rail Adventure :** le mode choisi avec toutes ses missions et ses
  indices, sous `cityrush-missions-<mode>-<date>.json`.

Tant que quelque chose n’est pas exporté, la barre du haut affiche
**Modifications non exportées**. Si tu veux quitter la page à ce
moment-là, le navigateur te demande confirmation.

::shot:ed-05-dirty

> Le fichier est la seule copie de ton travail. Donne-lui un nom clair
> et garde-le bien.

# Écrire des MiSSiONS

## Modes

**＋ Mode** crée un mode. Dans l’éditeur, il n’a besoin que d’un nom.
Le crayon sur un mode permet de le renommer ou de le supprimer avec ses
MiSSiONS. Le jeu de règles, le minuteur, la tuile et l’image de fin se
règlent dans l’app après l’import.

::shot:ed-06-mode

## MiSSiONS

**＋ MiSSiON** crée une nouvelle mission, **Modifier** en ouvre une
existante. Tu choisis si les équipes envoient une photo ou une vidéo,
tu saisis le nom, les points, l’histoire et la tâche, et tu indiques si
la mission se fait aussi à l’intérieur.

- Les boutons de langue (DE, EN, FR, IT, ES, ZH) passent d’une langue
  à l’autre dans un champ. Une coche montre où il y a déjà du texte.
- **Traduction auto** remplit les langues vides à partir du texte
  allemand. Relis la traduction ensuite.
- Pour le **Lieu**, tu choisis un lieu existant, **Pool** pour tous les
  lieux, ou **＋ Nouveau lieu…**.

Les photos multiples et l’image de la tâche ne font pas partie du
fichier. On les règle dans l’app après l’import.

::shot:ed-04-mission

# Écrire Rail Adventure

**＋ Mode** crée un mode Rail Adventure, là aussi avec un nom seulement.
Les médias autorisés, la durée, les langues et l’apparence se règlent
dans l’app.

::shot:ed-07-cr

**＋ Mission** crée une mission, le crayon en ouvre une existante. Comme
dans l’app, tu choisis ce que font les joueurs (Quiz, Photo / vidéo,
Puzzle, Dessiner, Scanner), tu places la cible GPS avec son rayon et tu
écris la tâche, les réponses et les indices.

Les images n’ont pas leur place dans l’éditeur : les images de puzzle,
l’image de la tâche, les images cibles AR et les images d’indice
s’ajoutent dans l’app après l’import. L’éditeur le signale à l’endroit
où une image est prévue. Si une mission a déjà des images parce que le
fichier vient de l’app, elles restent dans l’export.

::shot:ed-08-cr-puzzle

# Dans l’app

C’est une personne avec le mot de passe des paramètres qui le fait,
dans l’app sous **Paramètres** :

1. **MiSSiONS :** D’abord créer les modes et les lieux avec exactement
   les noms du fichier, s’ils n’existent pas encore. Puis, sous
   **MiSSiONS**, cliquer sur **Importer** et choisir le fichier. Les
   MiSSiONS dont le mode manque vont dans le mode choisi, celles sans
   lieu correspondant vont dans le pool.
2. **Rail Adventure :** Créer ou choisir le mode qui doit recevoir les
   missions, puis **Importer**. Les missions arrivent avec leurs
   indices après celles qui existent déjà.
3. Ensuite, compléter dans l’app ce que l’éditeur ne connaît pas :
   images, photos multiples, jeux de règles et réglages des modes.

# Verrouillage et session

**Verrouiller** termine la session et efface tout dans l’onglet. Si
quelque chose n’est pas encore exporté, l’éditeur demande d’abord.

Une session dure au plus 12 heures et se termine aussi quand le serveur
redémarre. Ton travail reste dans l’onglet : quand l’éditeur a de
nouveau besoin du serveur, par exemple pour traduire, il demande le PIN
puis continue.

# Questions fréquentes

**J’ai fermé l’onglet. Mon travail est-il perdu ?**
Oui, si tu ne l’as pas exporté. Avec le fichier, tu le récupères par
**Importer**.

**Puis-je tester ou lancer une partie dans l’éditeur ?**
Non. L’éditeur écrit seulement des fichiers. On joue dans l’app.

**Pourquoi je ne peux pas téléverser d’images ?**
Les images sont sur le serveur de l’app, et l’éditeur n’y est pas
connecté. Elles s’ajoutent dans l’app après l’import.

**Où se règle le PIN ?**
Dans l’app sous **Paramètres › Sécurité › PIN de l’éditeur**.
