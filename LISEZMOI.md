# PharmaLED Studio

PharmaLED Studio prépare les animations du feu de pharmacie 16×16 (montage v2, en logique câblée). Il produit les fichiers à charger dans les 5 EPROM 27C64 du montage Proteus.

**Installation** : aucune. Ouvrez `PharmaLED_Studio.html` dans un navigateur (Chrome, Firefox ou Edge). Il fonctionne hors ligne.

## Utilisation en 3 étapes

### 1. Analyser une image
- **Charger l'image** : déposez-la, cliquez dans la zone de dépôt ou collez-la (`Ctrl+V`). Les boutons *Exemples* proposent des images de démonstration.
- **Fond** : l'application lit la couleur du fond sur le bord de l'image. Les ombres portées sont ignorées, et la transparence des PNG est utilisée si elle existe.
- **Silhouette** : la forme de l'objet est isolée, nettoyée (petites taches, petits trous), puis cadrée sur l'écran 16×16. Un **calage automatique** décale et ajuste légèrement l'échelle pour que chaque LED soit franchement allumée ou éteinte, et non à moitié couverte.
- **Détails importants** : ce sont les zones intérieures d'une autre couleur que l'objet, comme des yeux, une bouche ou une ligne de séparation. Elles sont gravées en LED éteintes. Les liserés et les reliefs du bord ne sont pas pris pour des détails.
- **Traits fins** : un trait plus fin qu'une LED est conservé s'il traverse la case.
- **Photos** : une scène sans fond uni est cadrée en entier et ses zones claires sont allumées.
- **Pixelisation fidèle** (rendu par défaut) : l'application cherche les 256 LED qui ressemblent le plus à l'image vue de loin. Elle simule le léger flou de l'œil sur les LED, compare au flou de l'image et allume ou éteint chaque LED tant que la ressemblance s'améliore. Les contours comptent davantage que les aplats, pour que les bords restent nets. Plusieurs cadrages (décalages et échelles) sont essayés et le meilleur est gardé. Le score de **fidélité** affiché mesure cette ressemblance.

La vue de gauche montre ce que l'application a compris :
- l'objet en vert ;
- les détails en orange ;
- le cadrage 16×16 en bleu.

La vue du milieu montre le rendu sur les 4 matrices, avec le score de fidélité. La vue de droite montre l'image pixelisée en 16×16 couleurs, comme référence.

#### Réglages
| Réglage | Effet |
|---|---|
| Rendu | Pixelisation fidèle (par défaut), silhouette + détails, silhouette pleine, contours, zones claires, tramage |
| Cadrage | Sur l'objet, ou image entière (pixelisation fidèle) |
| LED allumées pour | L'objet, les zones claires ou les zones sombres (pixelisation fidèle) |
| Netteté des contours | Plus haut : les bords de l'objet sont privilégiés sur les aplats |
| Nuances (tramage) | Bas : rendu net en tout ou rien. Haut : les gris sont rendus par des points espacés |
| Objet à isoler | Automatique, différent du fond, objet sombre, objet clair |
| Sensibilité | Plus haut : les parties pâles de l'objet sont mieux détectées |
| Seuil d'allumage / densité | Part de la case qui doit être couverte pour allumer la LED. En pixelisation fidèle : plus haut, moins de LED allumées |
| Niveau de détails | Quantité de détails intérieurs gravés |
| Marge | Nombre de LED laissées libres autour de l'objet |

Ensuite :
- **Placer dans la frame** remplace l'image en cours d'édition ;
- **+ Nouvelle frame** l'ajoute à la suite ;
- **Animation de construction** : dès que l'image est analysée, une animation qui construit progressivement l'image finale est définie automatiquement et jouée en boucle sur la vue LED, à la vitesse réelle du montage. Décochez *Aperçu animé* pour voir l'image fixe.
  - *Construction progressive (comme la croix)*, par défaut, reprend le scénario de la croix de la banque 0 :
    1. l'image pousse depuis son centre en suivant ses propres traits ;
    2. elle reste affichée, puis clignote 3 fois ;
    3. il ne reste que le contour, puis l'image se remplit de bas en haut ;
    4. elle reste affichée.

    Durée : 128 images, soit 16,4 s.
  - *Dessin point par point (comme le serpent)* trace l'image LED par LED, comme l'enroulement du serpent, puis clignote. Durée : 256 images, soit 32,8 s.
  - Autres effets : tracé du contour puis remplissage, balayage, éclosion, clignotement, défilement, battement, image fixe.
- **Placer l'animation dans la banque** copie l'animation dans la banque sélectionnée (pastilles du haut), ou l'ajoute à la suite si la case est cochée. Elle est alors éditable dans la frise et incluse dans les EPROM exportées.

### 1 bis. Dessiner, écrire, choisir un émoji
La colonne 1 a quatre onglets : **Image**, **Dessin**, **Texte** et **Émojis**.

**✏ Dessin**
- Dessinez votre motif en noir sur blanc : crayon, gomme (ou clic droit), trait droit, rectangle, cercle.
- Options : épaisseur (indiquée en LED), formes pleines, grille 16×16 en guide.
- Dès que vous levez le crayon, le dessin est pixelisé comme une image : vues d'analyse, rendu LED avec fidélité, mosaïque 16×16. Son animation de construction est créée et jouée automatiquement.
- **Placer l'animation dans la banque** l'envoie vers la banque choisie.

**🔤 Texte**
- Tapez n'importe quel mot ou phrase. Sont affichés :
  - les 26 lettres, en majuscules (les minuscules sont converties) ;
  - les chiffres ;
  - les accents français (À Â Ä Ç É È Ê Ë Î Ï Ô Ö Ù Û Ü Ÿ Œ Æ) ;
  - la ponctuation et les symboles `. , ! ? ' " - + : ; / ( ) & @ # % = * _ < > € ° ♥` ;
  - les 16 émojis, à insérer avec la palette.
- Les boutons *Alphabet A→Z*, *Chiffres*, *Accents* et *Symboles* remplissent le texte pour passer tout le jeu de caractères en revue.
- **Polices** : haute 5×14 (comme la banque 2), grasse 10×14, petite 5×7.
- **Animations** :
  - défilement de droite à gauche ;
  - lettre par lettre ;
  - lettre par lettre construite point par point.
- En mode *Automatique*, la vitesse ou la durée par lettre est choisie pour que le texte tienne dans une banque (32,8 s). Si le texte est trop long, un avertissement le signale.

**🙂 Émojis**
- 16 expressions en 16×16 : content, grand sourire, mort de rire, clin d'œil, triste, pleure, en colère, surpris, amoureux, bisou, tire la langue, cool, neutre, endormi, confus, masque.
- Cliquez sur une ou plusieurs expressions : elles s'enchaînent dans l'ordre choisi.
- Pour chacune, vous choisissez l'animation (construction progressive par défaut) et la durée de maintien.

Le texte et les émojis ont leur propre aperçu animé, et un bouton pour les placer dans la banque.

### 2. Éditer l'animation
- **Dessin** : un clic allume ou éteint une LED, on peut glisser pour peindre, et le clic droit efface. Outils disponibles :
  - décalages ;
  - miroirs ;
  - rotation ;
  - inversion ;
  - pelure d'oignon ;
  - annulation (`Ctrl+Z`).
- **Frise** : chaque frame a une durée en images de 128 ms, la vitesse réelle du montage à 1 kHz. On peut la dupliquer, la supprimer ou la déplacer.
- **Lecture** (`▶` ou la barre d'espace) : l'animation est jouée à la vitesse réelle du montage, comme dans Proteus.
- **Banques** : les 4 pastilles du haut correspondent aux 4 banques, sélectionnées par les interrupteurs BANK1 et BANK0. Chaque banque contient au maximum 256 images, soit 32,8 s.

### 3. Générer les EPROM
- **Télécharger les 5 EPROM (.zip)** produit une archive avec :
  - `TL.BIN`, `TR.BIN`, `BL.BIN`, `BR.BIN` (U1 à U4) et `ROW.BIN` (U5) ;
  - les mêmes fichiers au format `.HEX` ;
  - le fichier du projet ;
  - un `LISEZMOI.txt`.
- **Auto-vérification** : avant chaque export, l'application rejoue le montage (compteur → EPROM → matrices). Elle contrôle que les 4 × 256 images s'affichent exactement comme prévu.
- **Câblage** : les réglages sont ceux de notre schéma (TL rotation 180°, TR miroir Y, BL miroir X, BR normale) et se modifient dans *Câblage du montage*.
- **Importer des .BIN** décode des EPROM existantes pour les modifier.
- **Projet** : *Enregistrer* et *Ouvrir un projet* gèrent un fichier `.json`. Le travail est aussi conservé automatiquement dans le navigateur.

**Charger les EPROM dans Proteus**
1. Décompressez le .zip dans `feu_pharmacie_v2/eproms/` en remplaçant les fichiers.
2. Ouvrez `feu_pharmacie_v2/proteus/Matrice LED.pdsprj` et lancez la simulation.
3. Choisissez l'animation avec BANK1 et BANK0.
4. Pour repartir du début, mettez RST à 1 puis à 0.

## Pour les développeurs
| Fichier | Rôle |
|---|---|
| `src/core.js` | Calculs : analyse d'image, animations, EPROM, ZIP. Testable sous Node. |
| `src/app.js`, `src/index.html`, `src/style.css` | Interface |
| `src/defauts.json` | Les 4 animations d'origine (croix, serpent, texte, mire) |
| `construire.py` | Assemble `PharmaLED_Studio.html` à partir de `src/` |

Les EPROM produites sont identiques, octet pour octet, à celles de `generer_eproms.py` pour les mêmes animations.
