# PLAN — Sunny Engine ☀️

> Plan destiné à Claude Code. Lis-le en entier avant d'écrire la moindre ligne.
> Travaille **phase par phase**, et à la fin de chaque phase : le site doit marcher, être testé dans le navigateur, et être commité.

---

## 0. Résumé du projet

**Sunny Engine** est un moteur de jeu **2D** (la 3D arrivera plus tard) qui tourne **entièrement dans le navigateur**, hébergé sur **GitHub Pages** (`https://snnagy.github.io/sunny-engine/`).

- On crée un **projet**, puis un **jeu 2D**, **sans écrire de code**.
- La logique se fait avec des **blocs qui s'emboîtent comme Scratch** (pas des nœuds reliés par des fils comme Unreal).
- On doit pouvoir faire facilement : un **Hollow Knight**, un **Mario**, un **Tetris**, un **jeu de mots**, avec menus, interface (UI), niveaux et tutoriels dans le jeu.
- **Minimum de boutons visibles**, mais **personnalisation totale** cachée derrière (clic droit, panneau « réglages » de chaque objet).
- **Pas de tutoriel dans le logiciel**, mais un **enfant de 6-7 ans** doit comprendre seul : icônes claires, glisser-déposer, aperçu en direct, rien de destructif sans annulation.
- **Pas de multijoueur** pour l'instant.

---

## 1. Contraintes techniques (non négociables)

| Règle | Détail |
|---|---|
| Hébergement | GitHub Pages, site **100 % statique** |
| Pas de build | **Pas de npm, pas de bundler, pas de serveur.** JavaScript vanilla en **modules ES** (`<script type="module">`) |
| Librairies | Uniquement via **CDN** (jsDelivr / cdnjs), versions **figées** |
| Sauvegarde | **IndexedDB** dans le navigateur + export/import de fichier `.sunny` (zip) |
| Export du jeu | Bouton « Exporter » → **un seul fichier `.html` autonome** qui contient le jeu (runtime + données + images en base64) |
| Langue du code | Code et commentaires en anglais, **interface 100 % traduite** (voir §8) |
| Compatibilité | Chrome, Edge, Firefox, Safari récents. Tablette tactile = bonus, pas obligatoire au début |

### Librairies CDN conseillées
- **Blockly** (renderer `zelos`, qui ressemble à Scratch) → éditeur de blocs.
- **Paper.js** → éditeur de dessin vectoriel + **opérations booléennes** (union, soustraction) pour l'outil « Négatif ».
- **JSZip** → export/import `.sunny`.
- **OpenDyslexic** (police) → mode dyslexique.
- Pas de moteur physique externe au début : écrire un petit moteur **maison** (collisions SAT sur polygones) pour garder un contrôle total sur le « feeling » des plateformes.

---

## 2. Architecture des fichiers

```
sunny-engine/
├── index.html              ← accueil : liste des projets + bouton « Nouveau »
├── editor.html             ← l'éditeur
├── play.html               ← lecteur plein écran (?project=id)
├── css/
│   ├── base.css
│   ├── themes.css          ← clair / sombre / variables CSS
│   └── a11y.css            ← daltonien, dyslexique
├── js/
│   ├── core/
│   │   ├── project.js      ← modèle de données du projet
│   │   ├── storage.js      ← IndexedDB + export/import .sunny
│   │   ├── history.js      ← annuler / rétablir (Ctrl+Z / Ctrl+Y), illimité
│   │   └── i18n.js         ← traductions
│   ├── runtime/            ← LE MOTEUR (partagé éditeur + jeu exporté)
│   │   ├── engine.js       ← boucle de jeu (pas fixe 60 Hz + rendu)
│   │   ├── renderer2d.js   ← rendu Canvas 2D (interface Renderer, voir §9)
│   │   ├── physics.js      ← gravité, vitesse, collisions SAT
│   │   ├── hitbox.js       ← formes de hitbox
│   │   ├── input.js        ← clavier, souris, tactile, manette
│   │   ├── audio.js
│   │   ├── camera.js
│   │   ├── tilemap.js      ← grilles de tuiles (Mario, Tetris…)
│   │   ├── ui.js           ← boutons, textes, barres de vie, menus en jeu
│   │   └── interpreter.js  ← exécute les blocs
│   ├── editor/
│   │   ├── scene-view.js   ← la scène où on place les objets
│   │   ├── blocks/         ← définitions des blocs (une catégorie = un fichier)
│   │   ├── paint/          ← éditeur de textures (style Scratch)
│   │   ├── hitbox-editor.js
│   │   ├── level-editor.js ← peinture de tuiles
│   │   └── inspector.js    ← panneau de réglages d'un objet
│   └── export/
│       └── export-html.js  ← génère le jeu autonome
├── lang/                   ← fr.json, en.json, zh.json…
├── templates/              ← projets modèles (voir §7)
└── assets/                 ← icônes SVG, sons de base
```

**Règle d'or :** le dossier `runtime/` ne doit **jamais** dépendre de `editor/`. C'est lui qui est copié dans le jeu exporté.

---

## 3. Modèle de données (project.js)

```js
Project {
  id, name, version, createdAt, updatedAt,
  settings: { width, height, pixelArt: bool, backgroundColor, startScene, dimension: "2d" },
  assets: { images: [], sounds: [], fonts: [] },
  scenes: [ Scene ],          // une scène = un niveau, un menu, un écran de tuto…
  globals: { variables: [], lists: [] }
}

Scene {
  id, name, type: "level" | "menu" | "ui",
  camera: { follow: objectId|null, bounds, zoom },
  layers: [ { id, name, parallax: {x,y}, visible } ],
  tilemaps: [ Tilemap ],
  objects: [ GameObject ]
}

GameObject {
  id, name, layer,
  transform: { x, y, z: 0, rotation, scaleX, scaleY },   // z gardé pour la future 3D
  costumes: [ assetId ], currentCostume,
  animations: [ { name, frames: [assetId], fps, loop } ],
  hitboxes: [ Hitbox ],
  physics: { type: "none"|"static"|"dynamic"|"kinematic", gravity, friction, bounce, mass },
  variables: [],
  scripts: [ BlocklyXML/JSON ],
  isTemplate: bool            // pour les clones (ennemis, pièces, blocs Tetris)
}

Hitbox {
  id, name, kind: "solid" | "trigger" | "hurt" | "attack",
  shape: { type: "rect"|"circle"|"capsule"|"polygon", ...points },
  offset: {x,y}, enabled: bool
}
```

Plusieurs hitbox par objet (corps, épée, zone de détection), chacune avec un **nom** utilisable dans les blocs : *« si hitbox [épée] touche [ennemi] »*.

---

## 4. L'interface de l'éditeur

### Principe : 5 boutons visibles maximum
En haut : **▶ Jouer** · **⏹ Stop** · **↶ Annuler** · **💾 (sauvegarde auto, juste un indicateur)** · **⚙ Réglages**

Tout le reste apparaît **quand on en a besoin** :
- On clique un objet → son panneau s'ouvre (onglets icônes : 🧩 Blocs · 🎨 Costumes · 🔲 Hitbox · 🔊 Sons · ⚙ Réglages).
- **Clic droit** partout = menu complet (dupliquer, renommer, supprimer, transformer en modèle, etc.).
- Les options avancées sont dans des sections **« Plus… »** repliées.

### Disposition
```
┌──────────────────────────────────────────────┐
│  ▶ ⏹ ↶                 Mon jeu         ⚙    │
├────────────┬─────────────────────────────────┤
│ Scènes     │                                 │
│ (vignettes)│        SCÈNE / APERÇU           │
│            │                                 │
├────────────┴─────────────────────────────────┤
│ Objets de la scène (vignettes + bouton ＋)   │
└──────────────────────────────────────────────┘
```
Le panneau de l'objet sélectionné glisse depuis la droite.

### Règles « un enfant comprend tout seul »
- **Chaque bouton a une icône + une infobulle** (traduite).
- **Glisser-déposer** partout : une image sur la scène = nouvel objet ; un son sur un objet = son ajouté.
- **Aperçu en direct** : modifier un réglage pendant le jeu le change tout de suite.
- **Annuler illimité**, et la suppression va dans une **corbeille** récupérable.
- **États vides parlants** : une scène vide affiche un gros « ＋ » animé avec une image, pas un texte.
- Les **erreurs** ne sont jamais des messages techniques : un bloc cassé devient orange avec une petite icône ⚠ et une phrase simple.
- Pas de fenêtre de tutoriel, pas de pop-up « bienvenue ».

---

## 5. Les blocs (style Scratch)

Utiliser **Blockly + renderer `zelos`**. Blocs qui **s'emboîtent verticalement**, chapeaux pour les événements, blocs en C pour les boucles, blocs ronds/hexagonaux pour valeurs/conditions — exactement la logique Scratch.

**Chaque catégorie a une couleur ET une icône** (important pour le mode daltonien).

| Catégorie | Exemples de blocs |
|---|---|
| ⚡ Événements | quand le jeu démarre · quand [touche] pressée · quand cet objet est cliqué · quand je reçois [message] · quand la scène commence · quand je suis cloné |
| 🏃 Mouvement | avancer de (n) · aller à x,y · glisser vers · s'orienter vers · **sauter (force)** · **dash (direction, distance)** |
| 🧲 Physique | gravité (n) · vitesse x/y · ajouter une force · est au sol ? · touche un mur ? · rebond |
| 🔲 Collisions | si hitbox [nom] touche [objet/groupe] · activer/désactiver hitbox [nom] · quand je touche [objet] |
| 🎨 Apparence | costume suivant · jouer l'animation [nom] · taille · couleur/effet · cacher/montrer · couche avant/arrière · retourner horizontalement |
| 🔊 Son | jouer · arrêter · volume · musique de fond |
| 🧭 Contrôle | attendre · répéter · pour toujours · si/sinon · attendre jusqu'à · stopper · créer un clone · supprimer ce clone |
| 🎥 Caméra | suivre [objet] · secouer (force, durée) · zoom · limites |
| 🗺 Niveaux | aller à la scène [nom] · recommencer la scène · placer une tuile · lire la tuile à x,y · ligne pleine ? (Tetris) · supprimer la ligne |
| 🖥 Interface | afficher texte · barre de vie · bouton · boîte de dialogue · menu pause · afficher/cacher [élément UI] |
| 🔤 Texte & mots | lettre (n) de · mot (n) de · longueur · contient ? · mélanger les lettres · demander et attendre · mot au hasard dans la liste |
| 🔢 Opérateurs | + − × ÷ · nombre au hasard · et/ou/non · arrondi · comparaisons |
| 📦 Variables & listes | créer · mettre · ajouter · élément (n) de · pour l'objet / pour tout le jeu · **sauvegarder dans le navigateur** (high score, progression) |
| 📣 Messages | envoyer [message] · envoyer et attendre |
| ⏱ Temps | chronomètre · minuteur · temps écoulé |
| 🧩 Mes blocs | créer ses propres blocs (comme Scratch) |

**Interpréteur** (`interpreter.js`) : compile les blocs en fonctions JS au lancement (pas d'`eval` de texte libre), exécution **coopérative** type Scratch (chaque script = une coroutine via générateurs, `attendre` rend la main à la frame suivante).

---

## 6. Éditeurs graphiques

### 6.1 Éditeur de textures (comme Scratch + l'outil Négatif)
Base **Paper.js**, interface calquée sur l'éditeur de costumes Scratch :
- Mode **Vectoriel** et mode **Pixel** (bascule en un clic ; mode pixel = grille, pour du pixel art).
- Outils : sélection, pinceau, gomme, rectangle, cercle, ligne, polygone, texte, pot de peinture, pipette, remodeler (points), dégradés, contour/remplissage.
- Grouper / dégrouper, avant / arrière, miroir, rotation, alignement.
- **Outil Négatif ⊖ (nouveau)** :
  - On sélectionne une forme et on clique ⊖ → elle s'affiche **en pointillés / damier** (elle est « négative »).
  - Quand on **groupe** une forme négative avec d'autres formes, elle **creuse** les formes en dessous (opération `subtract` de Paper.js).
  - Tant que c'est groupé, ça reste **modifiable** (non destructif) : on peut bouger le trou. Un clic droit → « Appliquer » rend le trou définitif.
  - Re-cliquer ⊖ sur une forme négative la rend positive.
- Calques simples, zoom, grille magnétique, annuler.
- **Plusieurs costumes** + **onglet Animation** : bande d'images, vitesse (images/s), pelure d'oignon.
- Import PNG/SVG/GIF, export PNG.

### 6.2 Éditeur de hitbox
- Ouvert depuis l'onglet 🔲 d'un objet, le costume affiché en transparence dessous.
- Formes : **rectangle, cercle, capsule, polygone libre (n'importe quelle forme)**, et bouton **« ✨ Auto »** qui calcule le contour à partir des pixels non transparents (marching squares + simplification Douglas-Peucker + découpe en polygones convexes pour la SAT).
- Chaque hitbox : nom, type (solide / déclencheur / dégâts / attaque), couleur d'affichage.
- Option « hitbox différente par costume / par animation » (utile pour une attaque à l'épée).
- Pendant le jeu : touche **H** pour afficher/masquer les hitbox.

### 6.3 Éditeur de niveaux (tuiles)
- Créer un **tileset** depuis une image ou depuis l'éditeur de textures.
- Pinceau, rectangle, remplissage, gomme, **tuiles automatiques** (les bords se raccordent tout seuls).
- Chaque tuile peut avoir une hitbox (pleine, pente, plateforme traversable par le dessous, piques).
- Calques avec **parallaxe** (fonds Hollow Knight).

---

## 7. Modèles de départ (ce qui remplace le tutoriel)

Écran « Nouveau projet » = grosses vignettes illustrées, pas de texte long :

- **Vide**
- **Plateforme** (style Mario) — joueur, saut, ennemis, pièces, drapeau de fin
- **Metroidvania** (style Hollow Knight) — dash, double saut, attaque, barre de vie, caméra qui suit, salles reliées
- **Blocs qui tombent** (style Tetris) — grille, pièces, lignes, score
- **Jeu de mots** — liste de mots, lettres mélangées, saisie, score
- **Vue du dessus** (style Zelda)

Chaque modèle est un vrai projet ouvert et lisible : l'enfant apprend en **regardant les blocs** et en les modifiant. Les modèles contiennent aussi des exemples de **menu principal, écran de pause, écran de fin, tutoriel en jeu** (texte qui apparaît quand on approche d'un panneau).

---

## 8. Langues et accessibilité

### 8.1 Langues (i18n.js)
- Toutes les chaînes dans `lang/xx.json` (aucun texte en dur dans le code), y compris **les blocs**.
- Langues : **français (par défaut)** + les 10 langues les plus parlées :
  `fr` Français · `en` English · `zh` 中文 · `hi` हिन्दी · `es` Español · `ar` العربية · `bn` বাংলা · `pt` Português · `ru` Русский · `ur` اردو · `id` Bahasa Indonesia
- **Arabe et ourdou = écriture de droite à gauche** : gérer `dir="rtl"` et le miroir de l'interface (CSS avec propriétés logiques `margin-inline-start`, etc.).
- Détection automatique de la langue du navigateur, sélecteur dans ⚙ (avec le nom de chaque langue écrit dans sa propre langue).
- Écrire `fr.json` et `en.json` à la main, puis générer les autres en gardant les clés identiques ; prévoir une clé de secours (si une traduction manque → anglais).

### 8.2 Thèmes
- **Clair** et **sombre** (et « automatique » selon le système), via variables CSS dans `themes.css`.

### 8.3 Mode daltonien
- 3 réglages : **protanopie**, **deutéranopie**, **tritanopie** + **contraste élevé**.
- Change la palette de l'**interface** et des **catégories de blocs** (palettes testées, par ex. inspirées de Okabe-Ito).
- Règle générale : **jamais d'information portée seulement par la couleur** → chaque catégorie de blocs a son icône, chaque type de hitbox a un motif (plein, rayé, pointillé).
- Option bonus : filtre daltonien appliqué **au jeu créé** pour que le créateur teste son jeu.

### 8.4 Mode dyslexique
- Police **OpenDyslexic** (CDN) sur toute l'interface et les blocs.
- Interlignage et espacement des lettres augmentés, pas d'italique, pas de texte justifié.
- Fond légèrement crème au lieu de blanc pur (en thème clair).
- Icônes plus grandes à côté des textes.

Tous ces réglages sont dans ⚙ et **mémorisés** (localStorage).

---

## 9. Préparer la 3D (sans la faire)

- `renderer2d.js` implémente une **interface `Renderer`** (`init`, `drawSprite`, `drawTilemap`, `drawUI`, `resize`). Plus tard : `renderer3d.js` (Three.js) implémente la même interface.
- `transform` contient déjà `z` ; `settings.dimension` vaut `"2d"`.
- La physique passe par une interface `PhysicsWorld` pour pouvoir brancher un moteur 3D plus tard.
- Les blocs de mouvement ont déjà une version interne avec `z` (cachée en 2D).
- **Ne rien coder de 3D maintenant**, juste ne pas fermer la porte.

---

## 10. Phases de développement

Chaque phase se termine par : test manuel dans le navigateur, correction des bugs, commit, push (GitHub Pages se met à jour).

**Phase 1 — Squelette**
Repo, `index.html` / `editor.html` / `play.html`, i18n (fr + en), thèmes clair/sombre, IndexedDB, création / ouverture / suppression de projets, sauvegarde auto, annuler/rétablir.

**Phase 2 — Scène et objets**
Vue de la scène (déplacer, redimensionner, tourner les objets à la souris), import d'images, panneau de l'objet, scènes multiples, calques.

**Phase 3 — Moteur**
Boucle de jeu, rendu Canvas, entrées, caméra, physique simple, hitbox rect/cercle, bouton ▶ / ⏹ avec retour à l'état initial.

**Phase 4 — Blocs**
Blockly zelos, catégories Événements / Mouvement / Apparence / Contrôle / Opérateurs / Variables, interpréteur à coroutines, clones.

**Phase 5 — Hitbox de toutes formes**
Polygones, capsule, auto-contour, types de hitbox, blocs Collisions, affichage debug.

**Phase 6 — Éditeur de textures**
Paper.js, outils Scratch, mode pixel, **outil Négatif** avec groupes, costumes, animations.

**Phase 7 — Niveaux et interface en jeu**
Tilemaps, tuiles automatiques, parallaxe, blocs Niveaux, éléments d'UI (textes, barres, boutons, dialogues, menus), sons.

**Phase 8 — Modèles**
Les 6 modèles du §7, chacun testé et vraiment jouable (le Mario doit être agréable à jouer, le Tetris doit marcher entièrement).

**Phase 9 — Accessibilité et langues**
Les 11 langues, RTL, modes daltoniens, mode dyslexique, vérification au clavier.

**Phase 10 — Export et finitions**
Export `.sunny`, export jeu en **un seul `.html`**, lecteur plein écran, manette, performance (objectif 60 i/s avec 300 objets), page d'accueil soignée.

---

## 11. Identité visuelle

- Nom : **Sunny Engine** (logo : un soleil simple et géométrique).
- Style **pensé et original**, pas un look « généré par IA » générique : pas de dégradés violets partout, pas d'emojis comme icônes finales (les emojis de ce plan sont juste des repères → faire de vraies icônes SVG cohérentes).
- Couleurs chaudes (jaune soleil / orange) en accent, coins arrondis généreux, gros éléments cliquables (pensé pour les enfants), animations courtes et douces.

---

## 12. Définition de « terminé »

- [ ] Un enfant peut ouvrir le site, choisir « Plateforme », changer le personnage et lancer le jeu **sans aide**.
- [ ] On peut refaire un **Mario**, un **Hollow Knight simple**, un **Tetris** et un **jeu de mots** uniquement avec les blocs.
- [ ] Hitbox de n'importe quelle forme, plusieurs par objet.
- [ ] Éditeur de textures avec outil Négatif fonctionnel.
- [ ] 11 langues, RTL OK, thèmes clair/sombre, modes daltonien et dyslexique.
- [ ] Export d'un jeu en un seul fichier HTML qui marche hors ligne.
- [ ] Tout tourne sur `snnagy.github.io/sunny-engine` sans installation.
- [ ] Aucun multijoueur (prévu plus tard).
