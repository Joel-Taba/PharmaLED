# PharmaLED Studio : vision de l'application

Principes : **simplicité, efficacité, excellence**. Le circuit est figé (horloge 1000 Hz, 64 ms par image) : l'application s'y adapte entièrement.

## Les contraintes à rendre visibles
- 256 images au total = **16,38 s**, puis l'animation recommence.
- Le compteur ne fait qu'avancer : tout ce qu'on voit doit être stocké. Rester sur une image ou clignoter **coûte des images**.
- C'est donc un **budget**, que l'utilisateur doit voir en permanence.

## Vocabulaire (le même partout : interface, code, documentation)
| Mot | Sens |
|---|---|
| **Image** | un état des 256 LED pendant 64 ms (une case du compteur, 32 octets dans le fichier) |
| **Visuel** | un motif 16×16 créé par l'utilisateur (image, dessin, texte, émoji) ou pris parmi les pictogrammes |
| **Verso** | l'autre face de la « carte à deux faces » : le visuel vers lequel une scène se retourne en sortie (« Retourner vers… ») |
| **Scène** | un visuel + un effet + une durée en secondes |
| **Entrée, tenue, sortie** | les trois temps d'une scène de motif : l'effet d'entrée, le motif tenu, puis l'effet de sortie (facultatif). Sans sortie, l'entrée occupe toute la scène |
| **Calque** | un texte qui défile par-dessus le motif pendant que celui-ci joue son effet, en « Découpe » (les lettres éteignent le motif) ou en « OU » (les lettres s'ajoutent). La scène dure alors le temps du texte |
| **Scénario** | la suite des scènes = l'animation complète |
| **Budget** | les 256 images / 16,38 s disponibles |

Les mots « frame », « rep », « banque », « BANK », « ROW » disparaissent. Le mot « miroir » reste réservé à l'orientation des matrices (voir plus bas) : l'effet qui retourne le motif s'appelle « Retournement ».

## Le parcours : 3 étapes
### ① Créer un visuel
- Sources : Image, Dessin, Texte, Émojis, Pictogrammes (le travail d'analyse d'image est conservé).
- La galerie « Effet de la scène » choisit l'**entrée** ou la **sortie** de la scène à ajouter (sélecteur « Entrée : … / Sortie : … ») ; sans sortie, l'entrée occupe toute la scène.
- **Pictogrammes** : 18 dessins faits LED par LED (`src/defauts.json`, clé `pictogrammes`), en 4 catégories : Pharmacie (croix pleine, croix en contour, caducée, gélule, comprimé, flacon, seringue, thermomètre), Urgences (étoile à six branches, notre propre dessin simplifié ; ambulance tournée vers la gauche, pour avancer en défilant de droite à gauche, gyrophare, électrocardiogramme raccordable bord à bord), Informations (lune, soleil, horloge, 24), Divers (cœur, cloche). Un clic en fait le visuel ; ils servent aussi de verso.
- **3 réglages visibles au maximum** par source, avec de bonnes valeurs par défaut. Le reste dans un panneau « Réglages avancés », replié.
- **Onglet Image** (C4c) : « Rendu » (Automatique, Silhouette pleine, Silhouette et détails, Contours, Photo = zones claires, Photo en points = tramage), « Épaisseur » (le seuil d'allumage à l'envers, « plus fin ↔ plus épais » : plus épais allume plus de LED ; il épaissit aussi la forme d'au plus une demi-LED, sinon un dessin net ne changerait pas) et « Marge ». Huit autres réglages (objet à isoler, cadrage, sensibilité, niveau de détails, traits fins, ombres, proportions, inverser) sont dans « Réglages avancés ». Chaque réglage a une bulle « ? » qui dit quand s'en servir ; « Revenir aux réglages automatiques » remet tout par défaut (désactivé quand c'est déjà le cas). Avec les réglages par défaut, le résultat d'une image est identique à celui d'avant C4c.
- Le visuel s'ajoute au scénario en un clic : « Ajouter au scénario ».

### ② Composer le scénario
- Une liste de scènes, réordonnables par glisser-déposer.
- Pour chaque scène : le visuel, un **effet** (apparition progressive, fixe, clignotement × N, défilement, tracé point par point, disparition, construction, contour, balayage, éclosion, battement, rotation, retournement, quarts, dissolution, pluie, spirale, zoom, rideau, négatif, saut, rassemblement, retourner vers…) et une **durée en secondes**, convertie en images (multiple de 64 ms)
- **Quarts** : un quart de l'écran = une matrice = une EPROM. Trois modes sur la carte : « Cumulatif » (les quarts s'ajoutent dans le sens horaire, puis le motif est tenu), « Tourniquet » (un seul quart à la fois, en boucle, par défaut), « Moitiés » (gauche, droite, haut, bas).
- **Dissolution** (ordre pseudo-aléatoire à graine fixe : le même .bin à chaque export), **Pluie** (chaque LED tombe jusqu'à sa place ; en sortie, elles tombent vers le bas), **Spirale** (« Vers le centre » ou « Depuis le centre » ; seules les LED allumées sont parcourues, donc chaque image en allume une de plus), **Zoom** (le motif grandit depuis le centre), **Rideau** (révélation depuis la colonne centrale), **Négatif** (motif et négatif en alternance).
- **Entrée et sortie** : une scène de motif a un effet d'entrée et, si on veut, un effet de sortie, avec une tenue entre les deux. Les deux effets gardent leur durée par défaut et la tenue prend le reste ; si la scène est trop courte, ils rétrécissent ensemble jusqu'à leur minimum (tenue à 0). En sortie, les effets d'apparition sont joués à l'envers (l'éclosion se referme) et le défilement ne fait que sortir à gauche ; un changement d'effet qui ferait dépasser le budget est signalé sur la carte (« dépasse de … ») et demande confirmation (Ajuster / Annuler), comme un ajout ; un effet sans sens dans un rôle n'est pas proposé (pas de « Disparition » en entrée ; ni « Apparition » ni « Image fixe » en sortie, qui reviendrait à prolonger la tenue).
- **Rotation** : par quarts de tour (exacts) ou en continu (au plus proche, sans flou). Sur un motif symétrique comme la croix, les quarts de tour ne se voient pas : la galerie le signale. **Retournement** : une seule carte, deux modes. « Sur lui-même » : le motif se retourne comme une carte et revient (rien ne se voit sur la croix, symétrique). « Vers un autre visuel » : la carte à deux faces (ci-dessous).
- **Saut** : le motif, réduit de moitié, saute d'une matrice à l'autre (centre, puis les 4 coins) avant d'apparaître en entier ; en sortie, à l'envers. **Rassemblement** : 4 copies réduites, une au centre de chaque matrice, glissent vers le centre en grandissant ; la dernière image est le motif entier.
- **Défilement « En boucle »** : réglage de la carte Défilement ; le motif fait le tour de l'écran sans fin (bord droit raccordé au bord gauche), par exemple l'électrocardiogramme.
- **Carte à deux faces** (carte « Retournement », mode « Vers un autre visuel », dans toutes les galeries : Créer, entrée et sortie d'une scène) : le motif se retourne comme une carte, horizontalement (par défaut) ou verticalement, et le verso apparaît. Verso : un pictogramme, un de Mes visuels, un émoji, ou un texte court qui tient dans les 16 colonnes (2 lettres au plus). Un texte plus large demande « puis défiler » : il défile après le retournement, et sa durée, fixée par sa longueur, ne peut pas être réduite par « Ajuster ». Le bouton « Continuer sur le verso » ajoute à la suite une scène fixe du verso. En interne, ce n'est pas un effet de plus : c'est la sortie « retourner » ; choisi comme effet de la scène, il donne l'image fixe (le recto tenu) puis cette sortie, et une autre carte choisie ensuite le remplace en entier. Noms : « Retournement sur lui-même », « Retournement vers « Lune » ».
- **Garder ce visuel** : sur chaque scène de motif, range son visuel dans Mes visuels.
- **Texte en calque** : sur une scène de motif, un texte défile par-dessus le motif (hauteur haut / milieu / bas, police petite de 7 lignes). L'effet du motif est ramené à la durée du texte (effets d'apparition) ou bouclé (effets répétés). Atout : le motif et le texte se jouent **en même temps**, ce qui économise le budget ; l'appli affiche la durée économisée..
- **Budget dans les galeries** : les cartes ne montrent que leur durée, en gris. Si un effet ne tient pas, un seul bandeau au-dessus de la galerie le dit (« Le scénario est plein (16,38 s). … »), avec ce qui se passera à l'ajout (« Ajuster au budget »).
- **Barre de budget** toujours visible : « 10,43 s / 16,38 s (163 / 256 images) ». Orange au-delà de 90 %, rouge en cas de dépassement, avec un bouton « Ajuster au budget » qui réduit les durées proportionnellement.
- Fin du scénario s'il reste de la place : boucler, garder la dernière image, ou écran noir.
- **Scénarios d'exemple** prêts à l'emploi, par exemple « Croix de pharmacie » (apparition → 3 clignotements → fixe), « Pharmacie de garde » (croix montée quart par quart, texte en calque), « Ouvert 24h/24 », « Nuit », « Démonstration » (les effets enchaînés en 16,38 s, pour la soutenance), « Serpent et bâton », « La croix voyageuse », « Ambulance », « Battement de cœur », « Recto verso », « Volume ». Chacun remplit le budget sans coupure. « Nuit » montre un visage endormi, puis la lune. Aucun numéro de téléphone d'urgence dans les exemples.
- L'éditeur LED image par image reste disponible pour retoucher une scène.
- **Mes scénarios** (étape Scénario) : « Enregistrer dans Mes scénarios » sous un nom ; un clic recharge ; renommer, supprimer (avec confirmation). **Mes visuels** (étape Créer) : chaque visuel ajouté au scénario y est gardé et se reprend en un clic. Les deux restent dans le navigateur (localStorage, clés `pharmaled.mesScenarios.v1` et `pharmaled.mesVisuels.v1`) ; la sauvegarde sûre reste « Enregistrer le projet » (.json), ce que l'appli rappelle.

### Animations : bibliothèque avec aperçu avant de choisir
- **Scénarios d'exemple** (galerie avec miniature animée) : un clic les charge, puis on les modifie ou on les complète.
- **Effets** (galerie) : chaque effet est joué en aperçu **sur le visuel de l'utilisateur** au survol ou au clic, avec sa durée et son coût en images affichés, avant de l'ajouter. Ex. : « Clignotement × 3 — 3,07 s — 48 images ».
- **Créer sa propre animation** : à partir d'un effet, ou image par image dans l'éditeur LED.
- **Texte** : défilement ou lettre par lettre (chaque lettre peut avoir un effet d'entrée), avec une vitesse au choix (lente / normale / rapide = 3 / 2 / 1 image par décalage de colonne) et le coût affiché. Ex. : « PHARMACIE » en défilement normal ≈ 9 s.
- **Texte en volume** : les lettres sont posées sur les faces d'un volume qui tourne. Formes : Cube, Prisme (3 faces), Pavé (faces larges et étroites, l'étroite porte un repère, « + » par défaut), Cylindre (le texte fait le tour), Sur soi-même (chaque lettre, ou la phrase entière qui défile, fait un tour complet ; dos en miroir ou lisible). Sens : vers la gauche, la droite (axe vertical de l'objet) ou vers le haut, le bas (axe horizontal). Faces par lettre ou par mot (un mot de plus de 16 colonnes est refusé, avec l'explication). Pendant une rotation, chaque colonne d'une face est posée sur la colonne de LED où tombe son milieu : aucun trait n'est perdu.
- **Autres animations de texte** : Défilement vertical (de bas en haut), Vague, Machine à écrire, Chute des lettres, Deux lignes (premier mot en haut, la suite en bas, petite police ; une ligne trop large défile).

### Deux sortes de « miroir » à ne pas confondre
| | Outils de dessin (éditeur) | Orientation des matrices (câblage) |
|---|---|---|
| Rôle | transformer un visuel : miroir horizontal / vertical, rotation, décalages, inversion (les effets animés s'appellent « Rotation » et « Retournement ») | compenser une matrice montée à l'envers |
| Visible | oui, dans l'éditeur | non : dans « Réglages avancés » de l'export |
| Valeur | au choix de l'utilisateur | **aucun miroir** (validé dans Proteus le 13/12/2026) |

### ③ Exporter
- Un bouton principal : **« Télécharger feu_pharmacie_8192.bin »**, avec dessous : « Le nom doit rester exactement feu_pharmacie_8192.bin : c'est celui que lisent les 4 EPROM dans Proteus. Pour éviter les copies « (1) », activez dans le navigateur « Toujours demander où enregistrer », puis enregistrez directement dans le dossier 0 en remplaçant l'ancien fichier. »
- En dessous, discret : « Envoyer vers Proteus ». Le dossier « 0 » du projet Proteus est choisi une fois (API File System Access d'Edge et de Chrome, poignée gardée dans IndexedDB) ; chaque envoi y remplace `feu_pharmacie_8192.bin`, sans « (1) ». Le dossier choisi est affiché, avec « Changer de dossier ». Sans cette API : un message renvoie vers « Télécharger ».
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

**Réalisé en C5** : panneau replié « Comment ça marche : du fichier aux LED », page Exporter. Il contient :
- la chaîne en 5 maillons (horloge 1000 Hz → compteur U1 → compteur U4 → 4 EPROM 27C64 → 4 matrices), en ligne sur grand écran, en colonne sur téléphone ;
- la formule de l'adresse ;
- l'image affichée à l'étape Scénario, relue DANS le fichier exporté, avec ◀ ▶ et un curseur pour changer d'image.

Survoler ou cliquer une LED (au clavier : les flèches) donne son chemin : LED de l'écran (0 à 15), matrice, EPROM, zone (A12 A11), ligne L0..L7 (A2 A1 A0), image (A10 à A3), adresse en décimal et en hexadécimal, octet lu, bit Dk et colonne Ck. Les 8 LED de l'octet sont encadrées et le bit choisi est mis en évidence. Le compteur en direct pendant la lecture n'est pas fait.

## Qualité
- Le cœur (visuel → octets → fichier) est court, commenté, et couvert par des tests Node sans dépendance.
- Le fichier de référence validé dans Proteus sert de test de non-régression.
- Un seul fichier HTML, hors ligne, aucune dépendance.
- Projet enregistrable et rouvrable (.json, format `pharmaled-3` ; les projets `pharmaled-2` s'ouvrent toujours), sauvegarde automatique dans le navigateur.
