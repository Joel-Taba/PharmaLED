# PharmaLED Studio : vision de l'application

Principes : **simplicité, efficacité, excellence**. Le circuit est figé (horloge 1000 Hz, 32 ms par image) : l'application s'y adapte entièrement.

## Les contraintes à rendre visibles
- 256 images au total = **8,19 s**, puis l'animation recommence.
- Le compteur ne fait qu'avancer : tout ce qu'on voit doit être stocké. Rester sur une image ou clignoter **coûte des images**.
- C'est donc un **budget**, que l'utilisateur doit voir en permanence.

## Vocabulaire (le même partout : interface, code, documentation)
| Mot | Sens |
|---|---|
| **Image** | un état des 256 LED pendant 32 ms (une case du compteur, 32 octets dans le fichier) |
| **Visuel** | un motif 16×16 créé par l'utilisateur (image, dessin, texte, émoji) |
| **Scène** | un visuel + un effet + une durée en secondes |
| **Entrée, tenue, sortie** | les trois temps d'une scène de motif : l'effet d'entrée, le motif tenu, puis l'effet de sortie (facultatif). Sans sortie, l'entrée occupe toute la scène |
| **Calque** | un texte qui défile par-dessus le motif pendant que celui-ci joue son effet, en « Découpe » (les lettres éteignent le motif) ou en « OU » (les lettres s'ajoutent). La scène dure alors le temps du texte |
| **Scénario** | la suite des scènes = l'animation complète |
| **Budget** | les 256 images / 8,19 s disponibles |

Les mots « frame », « rep », « banque », « BANK », « ROW » disparaissent. Le mot « miroir » reste réservé à l'orientation des matrices (voir plus bas) : l'effet qui retourne le motif s'appelle « Retournement ».

## Le parcours : 3 étapes
### ① Créer un visuel
- Sources : Image, Dessin, Texte, Émojis (le travail d'analyse d'image est conservé).
- **3 réglages visibles au maximum** par source, avec de bonnes valeurs par défaut. Le reste dans un panneau « Réglages avancés », replié.
- Le visuel s'ajoute au scénario en un clic : « Ajouter au scénario ».

### ② Composer le scénario
- Une liste de scènes, réordonnables par glisser-déposer.
- Pour chaque scène : le visuel, un **effet** (apparition progressive, fixe, clignotement × N, défilement, tracé point par point, disparition, construction, contour, balayage, éclosion, battement, rotation, retournement) et une **durée en secondes**, convertie en images (multiple de 32 ms)
- **Entrée et sortie** : une scène de motif a un effet d'entrée et, si on veut, un effet de sortie, avec une tenue entre les deux. Les deux effets gardent leur durée par défaut et la tenue prend le reste ; si la scène est trop courte, ils rétrécissent ensemble jusqu'à leur minimum (tenue à 0). En sortie, les effets d'apparition sont joués à l'envers (l'éclosion se referme) et le défilement ne fait que sortir à gauche ; un changement d'effet qui ferait dépasser le budget est signalé sur la carte (« dépasse de … ») et demande confirmation (Ajuster / Annuler), comme un ajout ; un effet sans sens dans un rôle n'est pas proposé (pas de « Disparition » en entrée ; ni « Apparition » ni « Image fixe » en sortie, qui reviendrait à prolonger la tenue).
- **Rotation** : par quarts de tour (exacts) ou en continu (au plus proche, sans flou). Sur un motif symétrique comme la croix, les quarts de tour ne se voient pas : la galerie le signale. **Retournement** : le motif se retourne comme une carte (il s'amincit, se retourne, revient).
- **Texte en calque** : sur une scène de motif, un texte défile par-dessus le motif (hauteur haut / milieu / bas, police petite de 7 lignes). L'effet du motif est ramené à la durée du texte (effets d'apparition) ou bouclé (effets répétés). Atout : le motif et le texte se jouent **en même temps**, ce qui économise le budget ; l'appli affiche la durée économisée..
- **Barre de budget** toujours visible : « 5,2 s / 8,19 s (163 / 256 images) ». Orange au-delà de 90 %, rouge en cas de dépassement, avec un bouton « Ajuster au budget » qui réduit les durées proportionnellement.
- Fin du scénario s'il reste de la place : boucler, garder la dernière image, ou écran noir.
- **Scénarios d'exemple** prêts à l'emploi, par exemple « Croix de pharmacie » (apparition → 3 clignotements → fixe), « Pharmacie de garde » (texte défilant), « Serpent et bâton ».
- L'éditeur LED image par image reste disponible pour retoucher une scène.

### Animations : bibliothèque avec aperçu avant de choisir
- **Scénarios d'exemple** (galerie avec miniature animée) : un clic les charge, puis on les modifie ou on les complète.
- **Effets** (galerie) : chaque effet est joué en aperçu **sur le visuel de l'utilisateur** au survol ou au clic, avec sa durée et son coût en images affichés, avant de l'ajouter. Ex. : « Clignotement × 3 — 1,5 s — 48 images ».
- **Créer sa propre animation** : à partir d'un effet, ou image par image dans l'éditeur LED.
- **Texte** : défilement ou lettre par lettre (chaque lettre peut avoir un effet d'entrée), avec une vitesse au choix (lente / normale / rapide = 3 / 2 / 1 image par décalage de colonne) et le coût affiché. Ex. : « PHARMACIE » en défilement normal ≈ 4,5 s.

### Deux sortes de « miroir » à ne pas confondre
| | Outils de dessin (éditeur) | Orientation des matrices (câblage) |
|---|---|---|
| Rôle | transformer un visuel : miroir horizontal / vertical, rotation, décalages, inversion (les effets animés s'appellent « Rotation » et « Retournement ») | compenser une matrice montée à l'envers |
| Visible | oui, dans l'éditeur | non : dans « Réglages avancés » de l'export |
| Valeur | au choix de l'utilisateur | **aucun miroir** (validé dans Proteus le 13/12/2026) |

### ③ Exporter
- Un bouton principal : **« Télécharger feu_pharmacie_8192.bin »**.
- Un bouton secondaire : « Fichiers de test » (orientation, compteur).
- « Ouvrir un .bin » pour relire un fichier existant.
- 3 lignes pour le charger dans Proteus.
- Un statut honnête : cohérence du fichier vérifiée ; orientation validée dans Proteus le 13/12/2026.

## Aperçu
- La vue LED actuelle (4 matrices, réaliste), à la **vitesse réelle** du circuit.
- Lecture, pause, image par image, avec une barre de temps graduée en secondes.

## Le « plus » pour la soutenance : le mode « Comment ça marche »
Un clic sur une LED de l'aperçu affiche son chemin dans le circuit :
> LED (ligne 3, colonne 10) → matrice haut droite (U2, zone 1) → ligne 3 de la matrice, colonne 3 → image n° 42 → adresse = 1 × 2048 + 42 × 8 + 3 = **2387** → octet 0x.. → bit D2 → broche M3.

Il montre aussi, en direct pendant la lecture, la valeur du compteur (AD0..AD10) et la ligne active du 74HC138.

## Qualité
- Le cœur (visuel → octets → fichier) est court, commenté, et couvert par des tests Node sans dépendance.
- Le fichier de référence validé dans Proteus sert de test de non-régression.
- Un seul fichier HTML, hors ligne, aucune dépendance.
- Projet enregistrable et rouvrable (.json, format `pharmaled-3` ; les projets `pharmaled-2` s'ouvrent toujours), sauvegarde automatique dans le navigateur.
