# Reconstruire le montage dans Proteus 8.13

Cette fiche sert à reconstruire **à l'identique** le montage de l'équipe dans Proteus 8.13. Le projet d'origine, `circuit/pharmacieV2___.pdsprj`, a été enregistré par Proteus 8.15 (`RELEASE="815"`, `FILEVER="844"`) et ne s'ouvre pas en 8.13.

**Sources.** Tout ce qui suit est tiré du fichier `ROOT.DSN` du projet d'origine : composants, positions, propriétés, fils, étiquettes et symboles d'alimentation, décodés un par un. Chaque point a été recoupé avec la photo du schéma du 11/12/2026. Ce qui n'a pas pu être établi avec certitude figure dans la section « À vérifier ».

**Conventions de la fiche.**
- Une *étiquette* est un « Wire Label » de Proteus (outil *Wire Label Mode*, touche `LBL`). Deux fils qui portent la même étiquette sont reliés, même s'ils ne se touchent pas.
- « GND » désigne le symbole *GROUND*, « +5V » le symbole *POWER* dont l'étiquette est `+5V`.
- Les coordonnées sont celles du fichier d'origine, en pas de grille (1 pas = 100 th = 2,54 mm, Y vers le haut). Elles servent seulement à retrouver la disposition : la connectivité est la seule chose qui compte.

---

## 1. Liste des composants

| Réf. | Composant (bibliothèque) | Rôle | Origine (pas) |
|---|---|---|---|
| — | Générateur **DCLOCK** | Horloge 1000 Hz | (−48, 32) |
| U1 | 74HC4040 | Compteur bas : numéro de ligne, puis horloge de U4 | (−39, 33) |
| U4 | 74HC4040 | Compteur haut : numéro d'image | (−34, 18) |
| U5 | 74HC138 | Décodeur de lignes (sorties actives à 0) | (−22, 33) |
| U7 | 27C64 | EPROM de la matrice **haut gauche** (colonnes N) | (5, 33) |
| U2 | 27C64 | EPROM de la matrice **haut droite** (colonnes M) | (32, 33) |
| U6 | 27C64 | EPROM de la matrice **bas gauche** (colonnes P) | (2, 4) |
| U8 | 27C64 | EPROM de la matrice **bas droite** (colonnes O) | (31, 4) |
| — | MATRIX-8X8-GREEN | Matrice haut gauche | (−41, −5) |
| — | MATRIX-8X8-GREEN | Matrice haut droite | (−33, −5) |
| — | MATRIX-8X8-GREEN | Matrice bas gauche | (−41, −19) |
| — | MATRIX-8X8-GREEN | Matrice bas droite | (−33, −19) |

Les EPROM portent des références **non consécutives** (U7, U2, U6, U8). Il faut les renommer à l'identique : Proteus les numérote automatiquement.

Aucun composant n'est tourné ni retourné : le champ d'orientation est nul pour tous.

## 2. Propriétés à reproduire

| Composant | Propriété | Valeur d'origine |
|---|---|---|
| DCLOCK | Frequency (Hz) | **1000** |
| DCLOCK | Initial state | LOW (`INIT=LOW`) |
| DCLOCK | Premier front / départ | `START=0` |
| DCLOCK | Autres champs bruts du fichier | `COUNT=-1`, `MANUALEDITS=FALSE`, `HIDDENPROPS=TRUE` |
| DCLOCK | Nom affiché | `U1(CLK)` (nom automatique quand le générateur est sur la broche CLK de U1) |
| U7, U2, U6, U8 | **Image File** | **`..\0\feu_pharmacie_8192.bin`** (identique pour les 4) |
| U7, U2, U6, U8 | File Base Address / Shift | `0x0000` / `0` |
| U7, U2, U6, U8 | Temps d'accès | `TACC=150ns`, `TCE=150ns`, `TOE=50ns`, `TDF=45ns` (valeurs par défaut du modèle 2764) |
| 4 matrices | INVERT | **`A,B,C,D,E,F,G,H`** |
| 4 matrices | Minimum Trigger Time | `1ms` |
| U1, U4 | Modèle | `4040.MDF`, `VOLTAGE=4.5V` (valeurs par défaut) |
| U5 | Modèle | `74XX138.MDF`, `PINSWAP=E2,E3` (valeur par défaut de la bibliothèque) |

## 3. Branchements, broche par broche

Les broches d'alimentation des circuits (VDD/VSS, VCC/GND) sont **cachées** dans les symboles Proteus et reliées automatiquement aux réseaux d'alimentation. Il n'y a rien à câbler pour elles ; c'est aussi le cas dans le projet d'origine.

### Générateur d'horloge

| Élément | Branchement |
|---|---|
| Sortie du DCLOCK | fil direct vers **U1 CLK** (sans étiquette) |

### U1 — 74HC4040 (compteur bas)

| Broche | N° | Branchement |
|---|---|---|
| CLK | 10 | générateur DCLOCK |
| MR | 11 | GND |
| Q0 | 9 | étiquette **AD0** |
| Q1 | 7 | étiquette **AD1** |
| Q2 | 6 | étiquette **AD2** |
| Q3 | 5 | non relié |
| Q4 | 3 | étiquette **CLK2** |
| Q5 à Q11 | 2, 4, 13, 12, 14, 15, 1 | non reliés |

### U4 — 74HC4040 (compteur haut)

| Broche | N° | Branchement |
|---|---|---|
| CLK | 10 | étiquette **CLK2** |
| MR | 11 | GND |
| Q0 | 9 | étiquette **AD3** |
| Q1 | 7 | étiquette **AD4** |
| Q2 | 6 | étiquette **AD5** |
| Q3 | 5 | étiquette **AD6** |
| Q4 | 3 | étiquette **AD7** |
| Q5 | 2 | étiquette **AD8** |
| Q6 | 4 | étiquette **AD9** |
| Q7 | 13 | étiquette **AD10** |
| Q8 à Q11 | 12, 14, 15, 1 | non reliés |

Conséquence : U4 avance d'un pas toutes les 32 périodes d'horloge (front descendant de Q4). Une image dure donc 32 ms et 256 images durent 8,19 s.

### U5 — 74HC138 (lignes)

| Broche | N° | Branchement |
|---|---|---|
| A | 1 | étiquette **AD0** |
| B | 2 | étiquette **AD1** |
| C | 3 | étiquette **AD2** |
| E1 | 6 | +5V |
| E2 | 4 | GND |
| E3 | 5 | GND |
| Y0 | 15 | étiquette **L0** |
| Y1 | 14 | étiquette **L1** |
| Y2 | 13 | étiquette **L2** |
| Y3 | 12 | étiquette **L3** |
| Y4 | 11 | étiquette **L4** |
| Y5 | 10 | étiquette **L5** |
| Y6 | 9 | étiquette **L6** |
| Y7 | 7 | étiquette **L7** |

### EPROM 27C64 — broches communes aux quatre

| Broche | N° | Branchement |
|---|---|---|
| A0 | 10 | **AD0** |
| A1 | 9 | **AD1** |
| A2 | 8 | **AD2** |
| A3 | 7 | **AD3** |
| A4 | 6 | **AD4** |
| A5 | 5 | **AD5** |
| A6 | 4 | **AD6** |
| A7 | 3 | **AD7** |
| A8 | 25 | **AD8** |
| A9 | 24 | **AD9** |
| A10 | 21 | **AD10** |
| CE (barre) | 20 | GND |
| OE (barre) | 22 | GND |
| PGM (barre) | 27 | +5V |
| VPP | 1 | +5V |

### EPROM 27C64 — broches propres à chacune

| EPROM | A11 (broche 23) | A12 (broche 2) | Zone du fichier | D0..D7 (broches 11, 12, 13, 15, 16, 17, 18, 19) | Matrice |
|---|---|---|---|---|---|
| **U7** | GND | GND | octets 0 – 2047 | **N1..N8** | haut gauche |
| **U2** | **+5V** | GND | octets 2048 – 4095 | **M1..M8** | haut droite |
| **U6** | GND | **+5V** | octets 4096 – 6143 | **P1..P8** | bas gauche |
| **U8** | **+5V** | **+5V** | octets 6144 – 8191 | **O1..O8** | bas droite |

Dans chaque cas, D0 → étiquette n° 1 (N1, M1, P1, O1), D1 → n° 2, …, D7 → n° 8.

### Matrices MATRIX-8X8-GREEN

Chaque matrice a les broches **A..H sur le bord du haut** et **1..8 sur le bord du bas**, de gauche à droite (symbole non tourné).

| Matrice | A | B | C | D | E | F | G | H | 1..8 |
|---|---|---|---|---|---|---|---|---|---|
| Haut gauche (−41, −5) | L0 | L1 | L2 | L3 | L4 | L5 | L6 | L7 | **N1..N8** |
| Haut droite (−33, −5) | L0 | L1 | L2 | L3 | L4 | L5 | L6 | L7 | **M1..M8** |
| Bas gauche (−41, −19) | L0 | L1 | L2 | L3 | L4 | L5 | L6 | L7 | **P1..P8** |
| Bas droite (−33, −19) | L0 | L1 | L2 | L3 | L4 | L5 | L6 | L7 | **O1..O8** |

Pour les colonnes : broche 1 → étiquette n° 1, …, broche 8 → étiquette n° 8. Les lignes L0..L7 sont donc partagées par les quatre matrices.

### Symboles d'alimentation (13 dans le projet d'origine)

- 7 symboles GND : un sur MR de U1, un sur MR de U4, un sur E2/E3 de U5, un par EPROM (A11/A12 éventuels, CE, OE).
- 5 symboles +5V : un sur E1 de U5, un par EPROM (PGM, VPP, A11/A12 éventuels).
- **1 GND isolé**, relié à rien, en (−49, 1) à gauche de la feuille. Il est sans effet électrique ; on peut le poser pour une copie strictement identique.

## 4. Ordre de construction, avec une vérification après chaque étape

> Astuce pour les étiquettes : pour chaque broche, tirer un court fil (2 à 3 pas), puis poser l'étiquette sur ce fil. Le nom doit être exact, majuscules comprises : `AD10` et non `AD 10`.

**Étape 0 — Projet.** Créer un nouveau projet 8.13, schéma seul : pas de PCB, pas de firmware.
*Vérification :* le projet s'ouvre et s'enregistre.

**Étape 1 — Placer les composants.** Placer 2 × 74HC4040, 1 × 74HC138, 4 × 27C64 et 4 × MATRIX-8X8-GREEN, puis renommer les références : U1, U4, U5, **U7, U2, U6, U8**.
*Vérification :* la nomenclature (*Bill of Materials*) liste exactement ces 11 composants.

**Étape 2 — Horloge.** Mode *Generator* → **DCLOCK**. Le poser à gauche de U1 et le relier par un fil à **U1 CLK**. Régler Frequency = **1000 Hz** et l'état initial à **Low**.
*Vérification :* le générateur s'appelle `U1(CLK)` et affiche 1000 Hz dans ses propriétés.

**Étape 3 — U1.** Relier MR à GND. Poser les étiquettes AD0, AD1, AD2 sur Q0, Q1, Q2, et l'étiquette **CLK2 sur Q4** (broche 3, **pas** Q3).
*Vérification :* Q3 et Q5..Q11 restent libres.

**Étape 4 — U4.** Poser l'étiquette **CLK2** sur CLK et relier MR à GND. Poser AD3..AD10 sur Q0..Q7.
*Vérification :* en lançant la simulation quelques secondes, les sondes logiques montrent que AD3 change toutes les 32 ms et AD0 toutes les 1 ms.

**Étape 5 — U5.** Étiquettes AD0..AD2 sur A, B, C. E1 → +5V, E2 et E3 → GND. Étiquettes L0..L7 sur Y0..Y7.
*Vérification :* une seule sortie Y est à 0 à la fois, et elle tourne de Y0 à Y7.

**Étape 6 — Les quatre EPROM.** Pour chacune : étiquettes AD0..AD10 sur A0..A10 ; CE et OE à GND ; PGM et VPP à +5V. Câbler A11 et A12 **selon le tableau de la section 3**. Poser les étiquettes de colonnes sur D0..D7 et régler **Image File = `..\0\feu_pharmacie_8192.bin`**.
*Vérification :* relire le tableau A11/A12 EPROM par EPROM (U7 = 00, U2 = 01, U6 = 10, U8 = 11, notation A12 A11).

**Étape 7 — Les quatre matrices.** Placer les matrices en 2 × 2. Sur chacune : L0..L7 sur A..H, et les étiquettes de colonnes de la bonne EPROM sur 1..8.
*Vérification :* la propriété INVERT de chaque matrice vaut `A,B,C,D,E,F,G,H`.

**Étape 8 — Contrôle global.**
1. *Tools → Netlist Compiler* (format SDF), puis enregistrer le fichier dans `circuit/compat/`. Il sera comparé automatiquement à la netlist de référence tirée du projet d'origine.
2. Simuler avec `tests/test_orientation_8192.bin` puis `tests/test_compteur_8192.bin`, copiés sous le nom attendu par la propriété Image File.

## 5. À vérifier

- **Chemin `..\0\feu_pharmacie_8192.bin`.** Il est relatif. Je ne sais pas avec certitude par rapport à quoi Proteus le résout (le dossier du `.pdsprj` est le plus probable). Il faut donc créer un dossier `0` au bon endroit, ou tester d'abord avec un chemin absolu, puis remettre la valeur d'origine.
- **Champ `COUNT=-1` du DCLOCK.** Sa correspondance exacte dans la boîte de dialogue de la 8.13 n'est pas établie. A priori, il signifie « nombre de cycles illimité ». À comparer avec les valeurs par défaut du DCLOCK de la 8.13.
- **Références des matrices.** Le fichier ne m'a pas livré de référence lisible pour les 4 matrices ; elles sont probablement masquées. Cela n'a pas d'effet électrique.
- **Correspondance physique des broches de matrice.** On sait que A..H reçoivent L0..L7 et que 1..8 reçoivent les colonnes. On **ne sait pas** quelle rangée de LED est pilotée par A, ni quelle colonne par 1, dans le modèle LEDMPX. C'est exactement ce que `test_orientation_8192.bin` doit établir.
- **Méthode de lecture.** Le décodage de `ROOT.DSN` est une rétro-lecture du format binaire, non documentée par Labcenter. Les 209 fils, les 161 étiquettes et les 13 symboles ont été lus sans erreur et recoupés avec la photo. Une erreur de lecture sur un détail non visible sur la photo reste possible ; la comparaison des netlists de l'étape 8 la détecterait.
