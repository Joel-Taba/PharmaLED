# PharmaLED Studio

Application web qui prépare l'animation d'un **feu de pharmacie 16×16** en logique câblée. Le feu est simulé sous Proteus : 4 matrices 8×8, 2 compteurs 74HC4040, un décodeur 74HC138 et 4 EPROM 27C64. L'application produit le fichier binaire chargé dans les EPROM : `feu_pharmacie_8192.bin`.

Projet de groupe « Systèmes temps réel et embarqués », ENSPY, 5GI.

## Installation
Il n'y a rien à installer. Ouvrez `PharmaLED_Studio.html` (double-clic) dans Edge, Chrome ou Firefox.

L'application tient dans ce seul fichier. Elle fonctionne hors ligne, sans serveur ni dépendance, et garde votre travail dans le navigateur.

## Utilisation en 3 étapes

### 1. Créer
Choisissez une source :
- **Image** : l'objet est détecté et cadré sur 16×16. Trois réglages suffisent (Rendu, Épaisseur, Marge) ; les autres sont dans « Réglages avancés ».
- **Dessin** : dessin à main levée, pixelisé automatiquement.
- **Texte** : défilement, lettres tracées, texte en volume, etc.
- **Émojis** : visages 16×16.
- **Pictogrammes** : 18 dessins faits LED par LED (croix, caducée, ambulance, lune…).

Choisissez ensuite l'effet d'entrée, et si besoin de sortie, dans la galerie. Elle range les 47 effets en six familles repliées (Magie, 3D, Jeux, Santé, Mouvement, Simples) : un clic sur « > » déroule une famille et referme l'autre. Chaque carte joue son effet sur votre visuel. Pour la « Métamorphose » et le « Cube », le bouton « Autre dessin… » choisit le second dessin. Puis cliquez sur « Ajouter au scénario ».

### 2. Scénario
Le scénario est une liste de scènes. Pour chaque scène, vous réglez l'effet et la durée, et vous pouvez changer l'ordre des scènes. La barre de **budget**, en haut, montre les 256 images disponibles. Choisissez enfin ce qui se passe quand le scénario est plus court : boucler, garder la dernière image ou écran noir.

L'aperçu joue l'animation à la vitesse réelle du montage. Les exemples se chargent en un clic.

### 3. Exporter
1. Cliquez sur « Télécharger feu_pharmacie_8192.bin ».
2. Enregistrez le fichier dans le dossier `0` du projet Proteus, en remplaçant l'ancien.
3. Lancez la simulation.

Avant l'export, l'application relit le fichier et bloque le téléchargement s'il ne redonne pas les 256 images. Avec Edge ou Chrome, « Envoyer vers Proteus » écrit le fichier directement dans le dossier choisi.

Le panneau **« Comment ça marche »** de cette page sert à l'oral. Il montre la chaîne du montage et, pour une LED cliquée, la zone, la ligne, l'image, l'adresse, l'octet et le bit d'où elle sort.

## Lien avec le montage Proteus

| Élément | Rôle |
|---|---|
| Horloge CLOCK, **1000 Hz** | un pas par milliseconde |
| Compteur U1, 74HC4040 | Q0–Q2 donnent la **ligne** 0 à 7 : vers A0–A2 des EPROM et vers le 74HC138. Q5 sert d'horloge à U4 |
| Compteur U4, 74HC4040 | Q0–Q7 donnent le numéro d'**image** 0 à 255, vers A3–A10 |
| Décodeur 74HC138 | met à 0 la ligne choisie (L0–L7), commune aux 4 matrices |
| 4 EPROM 27C64 | lisent **le même fichier** de 8192 octets. A12 et A11, câblées en dur, choisissent la **zone** de 2 Ko de chaque matrice |
| 4 matrices 8×8 | D0–D7 de l'EPROM vont aux colonnes C1–C8. **Bit à 1 = LED allumée** |

Les zones des 4 matrices :

| Matrice | EPROM | A12 A11 | Zone | Octets |
|---|---|---|---|---|
| haut gauche | U7 | 0 0 | 0 | 0 – 2047 |
| haut droite | U2 | 0 1 | 1 | 2048 – 4095 |
| bas gauche | U6 | 1 0 | 2 | 4096 – 6143 |
| bas droite | U8 | 1 1 | 3 | 6144 – 8191 |

Chaque octet du fichier est donc à l'adresse :

**adresse = zone × 2048 + image × 8 + ligne**

Exemple : la LED de la ligne 3, colonne 10 de l'écran est dans la matrice haut droite (zone 1), ligne L3, colonne C3. Pour l'image 42, son octet est à l'adresse 1 × 2048 + 42 × 8 + 3 = 2387 (0x0953), et elle correspond au bit D2.

**Cadence.** U4 avance toutes les 64 horloges : les 8 lignes sont balayées 8 fois par image. Une image dure 64 ms, et 256 images × 64 ms = **16,38 s**. Ensuite le compteur repart à 0 et l'animation recommence.

L'orientation, la polarité et la cadence ont été validées dans Proteus 8.13. Le fichier `tests/feu_pharmacie_8192.bin` (la croix de référence) sert de test de non-régression.

## Nom du fichier : obligatoire
Le fichier doit s'appeler exactement **`feu_pharmacie_8192.bin`**.

La propriété *Image File* des 4 EPROM vaut `..\0\feu_pharmacie_8192.bin`. Ce chemin est relatif au dossier du projet : `..\0\` désigne le dossier `0` placé à côté de ce dossier. Dans ce dépôt, le projet `circuit/compat/pharmacieV2_compat813.pdsprj` lit `circuit/0/feu_pharmacie_8192.bin`.

Un fichier renommé, par exemple « feu_pharmacie_8192 (1).bin », n'est pas lu. Pour l'éviter, activez dans le navigateur « Toujours demander où enregistrer ».

## Limites
- **1 bit par LED** : chaque LED est allumée ou éteinte, sans niveaux de gris. Les nuances d'une photo sont rendues par des points espacés.
- **16×16 LED** : 4 matrices de 8×8.
- **Tout est précalculé** : les EPROM ne contiennent que des images. Le montage ne calcule rien pendant l'affichage et ne réagit à rien.
- **16,38 s au plus** : une seule animation de 256 images de 64 ms, qui recommence ensuite. L'horloge reste à 1000 Hz. Tenir une image ou la faire clignoter consomme aussi des images.

## Les 19 exemples

| Exemple | Durée | Ce qu'il montre |
|---|---|---|
| Croix de pharmacie | 16,38 s (256 images) | apparition, 3 clignotements, puis la croix fixe |
| Pharmacie de garde | 16,38 s (256 images) | la croix se monte quart par quart, puis « PHARMACIE DE GARDE » défile en découpe |
| Ouvert 24h/24 | 16,38 s (256 images) | rideau sur la croix, « OUVERT 24H/24 » en découpe, puis le négatif clignote |
| Nuit | 16,38 s (256 images) | la croix s'allume en spirale, « DE NUIT » défile, puis la lune apparaît et s'efface |
| Démonstration | 16,38 s (256 images) | quarts, tourniquet, négatif, rotation, retournement, rideau, zoom, pluie, dissolution, spirale |
| Texte puis croix | 16,38 s (256 images) | le texte défile, puis la croix s'allume |
| Serpent et bâton | 16,38 s (256 images) | le serpent s'enroule autour du bâton, puis clignote |
| Croix et texte | 16,38 s (256 images) | le texte défile en découpe sur la croix qui éclot |
| Croix de référence | 8,19 s (128 images), jouée 2 fois | la croix validée dans Proteus, image par image |
| Mire de calibration | 4,10 s (64 images), jouée 4 fois | écran plein, quarts et moitiés, pour vérifier les matrices |
| La croix voyageuse | 16,38 s (256 images) | la croix apparaît puis s'efface, saute d'un coin à l'autre, puis quatre petites croix se rejoignent |
| Ambulance | 16,38 s (256 images) | l'ambulance traverse, le gyrophare clignote par moitiés, puis « URGENCES » défile sur l'étoile |
| Battement de cœur | 16,38 s (256 images) | l'électrocardiogramme défile en boucle, puis le cœur bat |
| Recto verso | 16,38 s (256 images) | la croix se retourne sur le caducée, qui se retourne sur « PHARMACIE », qui défile |
| Volume | 16,38 s (256 images) | « PHARMACIE » sur un cube qui tourne, « DE GARDE » sur un cylindre, puis la croix |
| Magie | 16,38 s (256 images) | un feu d'artifice dessine la croix, qui se change en cœur ; le cœur scintille et explose, puis une averse fait apparaître le caducée |
| Santé | 16,38 s (256 images) | le tracé du cœur laisse place à la croix, qui se change en flacon ; le flacon se vide, puis une hélice d'ADN reforme la croix |
| Espace 3D | 16,38 s (256 images) | un cube en fil de fer éclate sur la croix, qui tourne sur un cube avec le cœur ; puis le caducée surgit d'entre les étoiles et s'éloigne vers l'horizon |
| Gélule gloutonne | 16,38 s (256 images) | une gélule mange trois microbes et laisse la croix derrière elle ; la croix s'écroule brique par brique, puis un comprimé se dissout et le caducée remonte avec les bulles |

## Vérifier le montage dans Proteus
La page Exporter produit deux fichiers de test, `test_orientation_8192.bin` et `test_compteur_8192.bin` (copies dans `tests/`). Pour qu'une simulation en lise un, enregistrez-le sous le nom `feu_pharmacie_8192.bin` dans le dossier `0`.
- **Orientation** : chaque matrice montre une barre verticale dans son coin haut gauche, et 1, 2, 3 ou 4 LED (son numéro) sur la ligne du haut.
- **Compteur** : chaque image affiche son numéro en binaire en haut à gauche. La ligne du bas est entièrement allumée en repère.

## Pour les développeurs

| Fichier | Rôle |
|---|---|
| `src/core.js` | calculs, sans interface : grille 16×16 → octets → fichier (partie « CŒUR », commentée), effets, texte, analyse d'image, scénario |
| `src/app.js` | interface |
| `src/index.html`, `src/style.css` | page et thème |
| `src/defauts.json` | les 19 exemples et les 18 pictogrammes |
| `construire.py` | assemble `src/` en un seul fichier, `PharmaLED_Studio.html` |
| `tests/` | tests Node du cœur et de l'interface, fichiers de test pour Proteus |
| `outils/` | décodeur du schéma Proteus (lecture seule), mesure de la mise en page |

Après une modification de `src/`, reconstruisez puis lancez les tests :
```bash
python construire.py          # sous Linux ou macOS : python3 construire.py
node tests/test_coeur.js
node tests/test_interface.js
```
