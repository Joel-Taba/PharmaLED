# PharmaLED Studio — consignes pour Claude Code

## Le projet
Projet de groupe « Systèmes temps réel et embarqués » (ENSPY, 5GI, Dr Ngounou) : un feu de pharmacie 16×16 en logique câblée, simulé sous Proteus. Cette application web génère le fichier binaire chargé dans les EPROM du montage.

Exigences du sujet : dessiner un symbole, définir une séquence de trames (animation), visualiser l'animation, générer le fichier binaire pour la mémoire, et rester simple à installer sur la machine de l'enseignant.

## Règle n°1 : le circuit est figé
L'équipe montage ne modifie pas le circuit. **C'est l'application qui s'adapte au circuit**, jamais l'inverse. En cas de doute sur le câblage, demander à l'utilisateur plutôt que supposer.

## Contrat matériel (montage actuel de l'équipe)
- Horloge unique : composant CLOCK à 1000 Hz (générateur DCLOCK avant le 17/12/2026).
- 4 EPROM 27C64 (M1 à M4). **Elles chargent toutes le MÊME fichier de 8192 octets.**
- A12 et A11, câblés en dur, choisissent la zone de 2 Ko de chaque matrice :

| Matrice | Position | A12 A11 | Octets |
|---|---|---|---|
| M1 | haut gauche | 0 0 | 0 – 2047 |
| M2 | haut droite | 0 1 | 2048 – 4095 |
| M3 | bas gauche | 1 0 | 4096 – 6143 |
| M4 | bas droite | 1 1 | 6144 – 8191 |

- Dans une zone : **adresse = (image << 3) | ligne**, avec ligne 0–7 (A0–A2) et image 0–255 (A3–A10).
- Octet = les 8 colonnes de la ligne : D0..D7 → colonnes C1..C8 de la matrice. Bit à 1 = LED allumée (colonnes actives à 1).
- Lignes : 74HC138, une seule ligne active à la fois, **active à 0** (Y0..Y7 → L0..L7, partagées par les 4 matrices).
- Cadence (décision de l'équipe du 17/12/2026, lue dans `circuit/compat/pharmacieV2_compat813-final.pdsprj`, qui fait foi) : U1 Q0..Q2 → AD0..AD2 ; U1 Q5 (broche 2) → étiquette CLK2 → horloge de U4 ; U4 Q0..Q7 → AD3..AD10. Une image dure donc 64 horloges (8 balayages), soit **64 ms à 1 kHz** ; 256 images = **16,38 s**. Avant cette date, CLK2 était sur Q4 (32 ms, 8,19 s) ; l'original `pharmacieV2___.pdsprj` l'est encore.
- Une seule animation (pas de banques dans ce montage) : 256 images max. **L'horloge reste à 1000 Hz** (décision de l'équipe : on ne touche pas au circuit). Le budget est donc fixe : 256 images = 16,38 s, puis l'animation recommence. Le compteur ne fait qu'avancer : tenir une image ou clignoter coûte des images.
- Vision de l'application (parcours, vocabulaire, budget) : `docs/vision_appli.md`.
- Matrices : propriété `INVERT=A..H` (lignes actives à 0), cohérente avec le 74HC138.
- Correspondance EPROM ↔ matrice : U7 (colonnes N) haut gauche, U2 (M) haut droite, U6 (P) bas gauche, U8 (O) bas droite.
- **Orientation VALIDÉE dans Proteus 8.13 le 13/12/2026** avec `test_orientation_8192.bin` : L0 = ligne du haut, D0 / colonne 1 = colonne de gauche, pour les 4 matrices. **Aucun miroir** : réglages `miroir = { TL: '', TR: '', BL: '', BR: '' }`, colonnes actives à 1. Les 4 matrices sont à la bonne place (1, 2, 3, 4 LED de repère conformes).
- **Cadence VALIDÉE** dans Proteus 8.13 le 17/12/2026, CLK2 sur Q5 : simulation en pause, U1 contient 2169 et U4 contient 353, soit 22 649 impulsions = 353 × 64 + 57 ; U4 avance donc d'un pas toutes les 64 impulsions, sans en perdre. Méthode : lire les carrés rouges (1) et bleus (0) des sorties de U1 et U4 en pause. Les LED ne conviennent pas : en pause, Proteus ne dessine que la ligne active ; en marche, elles ont environ 50 ms de retard sur le temps affiché. Avant, sur Q4 : image 147 à 62,05 s (14/12/2026).
- **Validés dans Proteus** : format du fichier (zones, adresses, D0..D7), orientation et polarité (bit à 1 = LED allumée, lignes actives à 0). Le passage de Q4 à Q5 n'y change rien. Le fichier `tests/feu_pharmacie_8192.bin` (la croix, SHA-256 27975fd9…) est la référence de non-régression.

### Sources de vérité
1. Le projet Proteus final `circuit/compat/pharmacieV2_compat813-final.pdsprj` (Proteus 8.13, 17/12/2026). Il diffère de l'original `circuit/pharmacieV2___.pdsprj` (Proteus 8.15) par CLK2 sur Q5, par l'horloge CLOCK et par le chemin des EPROM (vérifié avec `outils/decoder_dsn.py --comparer`). Ne jamais modifier l'original. Les EPROM de l'original lisent `..\0\feu_pharmacie_8192.bin`, soit `circuit/0/feu_pharmacie_8192.bin` pour le projet de compat.
2. Les résultats des tests dans Proteus, rapportés par l'utilisateur.
3. `docs/description_montage.txt` décrit une AUTRE version du câblage (Q11 de U1 → U4, AD3..AD6 sur U1 Q7..Q10, 128 ms par image). Elle ne fait pas foi tant que l'équipe n'a pas confirmé le contraire.

### Vérification : ce qu'elle prouve et ne prouve pas
`verifierEprom` et `verifierFichierUnique` encodent et décodent avec la même fonction `orienter` : elles prouvent la cohérence interne du fichier, PAS sa conformité au câblage. Ne jamais les présenter comme une preuve que l'image s'affichera correctement. La validation réelle se fait dans Proteus avec les fichiers de `tests/` :
- `test_orientation_8192.bin` : dans chaque matrice, barre verticale dans le coin haut-gauche et 1, 2, 3 ou 4 LED sur la ligne du haut (n° de matrice) ;
- `test_compteur_8192.bin` : chaque image affiche son numéro en binaire (lignes 0-1 de la matrice haut gauche, bit 7 à gauche) ; la ligne 15 (ligne 7 des deux matrices du bas) est entièrement allumée en repère ;
- `feu_pharmacie_8192.bin` : l'animation de la croix.

## Code
| Fichier | Rôle |
|---|---|
| `src/core.js` | calculs purs, sans DOM, testable sous Node (`module.exports`) |
| `src/app.js` | interface |
| `src/index.html`, `src/style.css` | page et thème |
| `src/defauts.json` | scénarios d'exemple (`{ exemples: [...] }`) : croix de pharmacie, pharmacie de garde, ouvert 24h/24, nuit, démonstration, texte puis croix (ex-« Pharmacie de garde » jusqu'à C3b), serpent, croix et texte, croix de référence, mire, puis (C4a) la croix voyageuse, ambulance, battement de cœur, recto verso, volume, puis (C6) magie, santé, espace 3D et gélule gloutonne ; et `pictogrammes` (18 dessins 16×16 en hexadécimal, par catégorie ; ambulance, seringue, flacon et caducée redessinés en C4c, l'ambulance tournée vers la gauche) |
| `construire.py` | assemble `PharmaLED_Studio.html` (fichier unique, hors ligne) |
| `tests/` | fichiers de test pour Proteus (`*_8192.bin`), séquence de la croix de référence (`croix_reference.json`), tests Node du cœur (`node tests/test_coeur.js`) et de l'interface assemblée (`node tests/test_interface.js`, après `construire.py`) |
| `docs/` | sujet, vision de l'appli, description du montage, fiche de reconstruction Proteus |
| `outils/decoder_dsn.py` | décodeur en lecture seule du schéma Proteus (`ROOT.DSN`) : rapport, JSON, comparaison de deux projets |
| `outils/mesurer_mise_en_page.js` | mesure de la mise en page dans Edge ou Chrome déjà installé (`node outils/mesurer_mise_en_page.js`, après `construire.py`) : tableau à 390 / 768 / 1024 / 1280 px, à joindre à chaque rapport de lot ; ne modifie ni l'appli ni `circuit/` |

Organisation de `core.js` :
- **CŒUR** (en tête, commenté pour la soutenance) : `MATRICES`, `adresse(zone, image, ligne)`, `orienter`, `octetDeLigne`, `construireFichierUnique(images, reglages)`, `decoderFichierUnique(bin, image, reglages)`, `verifierFichierUnique(bin, images, reglages)`, fichiers de test (`fichierTestOrientation`, `fichierTestCompteur`).
- **Effets** : `EFFETS` (catalogue : nom, nom court, aide, minimum et durée par défaut en images, réglages permis `choix`, rôle en sortie), `imagesEffet(motif, effet, n, parametres)`, `imagesSortie` / `modeSortie` (à l'envers, tel quel, ou sortie propre : défilement à gauche, pluie vers le bas), `effetsPourRole`, `sansEffetVisible`, rotation (`tournerGrille`, quarts exacts ou continu au plus proche), retournement, et les effets C3c : quarts (`quartsDe`, une matrice = une EPROM), dissolution (graine FIXE, même .bin à chaque export), pluie, spirale (LED allumées seulement), zoom, rideau, négatif ; et C4a : saut, rassemblement, défilement « En boucle », « Retourner vers… » (carte à deux faces : `normaliserVerso`, `refusVerso`, `grilleVerso`, `imagesDefilementVerso` ; durée par défaut et minimum fonction des réglages, voir `defautEffet`).
- **Effets C6** (17/12/2026) : feu d'artifice (entrée seulement), tourbillon, métamorphose, baguette magique, averse, explosion (sortie seulement), scintillement, remplissage, `electro` (« Tracé du cœur »), ADN. Dessinés image par image avec `imagesDessinees` (la dernière image est toujours exactement le motif, ou le noir), tirages à graine fixe. `EFFETS_DESSINES` (effets sans réglage) et `SORTIES_PROPRES` remplacent les cas particuliers. Métamorphose : réglage `verso` (même forme que « retourner »), `autreDessin(p, g)` donne le dessin par défaut (cœur, ou croix si le motif est le cœur), `trajets` associe les LED ; `dessinFinal(scene)` sert à « Continuer sur … ». `FAMILLES_EFFETS` / `effetsParFamille(role)` rangent les galeries : tout nouvel effet doit y figurer (un test le vérifie).
- **Effets 3D** (17/12/2026, famille « 3D ») : cube (réglage `verso`, comme la métamorphose : propriété `autreDessin` du catalogue), filDeFer, piece, globe, hyperespace, horizon, volets, tunnel. Perspective commune : œil à `OEIL` colonnes devant l'écran, `projeterPlan` (motif sur un plan incliné, 9 rayons par LED pour ne pas perdre les traits fins), `recul(echelle)`, `ouvrirSur` (disque qui s'ouvre sur le motif), `relier` (trait).
- **Petites histoires** (17/12/2026) : gloutonne et briques (famille « Jeux »), gelule, comprime, goutte (« Santé »), radar (« Magie »). `piecesDe(g)` découpe le motif en pièces de 4 LED au plus, dans un ordre où aucune ne traverse une pièce posée. Sorties propres : `sortieGloutonne` (elle mange le motif), `sortieBriques` ; les autres se jouent à l'envers.
- **Comment ça marche** (C5) : `cheminLED(bin, image, r, c, reglages)` (dans le CŒUR) donne, pour une LED de l'écran, matrice, zone, A12 A11, ligne, bit, colonne, adresse, octet et allumée (suit l'orientation).
- **Analyse d'image** : `OPTIONS_ANALYSE`, `analyserImage` ; réglages simplifiés C4c : `RENDUS_IMAGE` (Rendu → mode, Photo = `lumiere`, Photo en points = `trame`), `renduDeMode`, `epaisseurDeRemplissage` / `remplissageDEpaisseur` (Épaisseur = 100 − remplissage ; à 50, rien ne change ; sinon la forme est aussi épaissie ou amincie d'au plus une demi-LED), `optionsParDefaut`.
- **Galeries** (C4b) : `avecEffetChoisi(scene, role, effet, parametres)` dit ce que devient une scène quand on choisit une carte ; la carte « Retournement » « vers un autre visuel » = image fixe + sortie `retourner` existante (`versAutreVisuel`), sans nouvel effet ni changement de format ; `AIDE_RETOURNEMENT` décrit les deux modes.
- **Texte** : `etapesTexte(texte, police, effet, vitesse, entree, reglages)` ; animations `EFFETS_TEXTE` dont le volume (`FORMES_VOLUME` cube / prisme / pavé / cylindre / sur soi-même, `SENS_VOLUME`, `projeterVolume` : chaque colonne d'une face tombe sur la colonne de LED de son milieu, aucun trait perdu ; `projeterCylindre`), défilement vertical, vague, machine à écrire, chute, deux lignes. `pictogrammesDe(defauts)` lit les pictogrammes.
- **Scénario** (vocabulaire de `docs/vision_appli.md`) : visuels `motif` / `texte` / `images`, `nouvelleScene` (scène de motif : entrée, `sortie` facultative, `calque` facultatif), `partiesScene` (entrée / tenue / sortie), calque (`imagesCalque`, `combinerCalque` en découpe ou OU, `economieCalque`), `deroulerScenario` (256 images + fin `boucler` / `tenir` / `noir`), `budget`, `ajusterAuBudget`, `proposerBouclage` (durée la plus proche qui divise 256).
- **Fichiers et projets** : `scenarioDepuisFichier` (ouvrir un .bin), `serialiserProjet` / `chargerProjet` (format `pharmaled-3` ; `pharmaled-2` se lit tel quel, l'ancien `pharmaled-1` est repris par sa première animation).
- **Non-régression** : une scène sans sortie ni calque donne exactement les mêmes images qu'avant C3b ; `tests/test_coeur.js` vérifie les empreintes SHA-256 des scénarios d'exemple (celle de « Nuit » a changé en C4a, volontairement : la lune remplace le dernier visuel ; celles d'« Ambulance » et de « Recto verso » en C4c, avec les pictogrammes redessinés).

Côté interface (`app.js`) : « Mes scénarios » et « Mes visuels » dans le localStorage (clés `pharmaled.mesScenarios.v1`, `pharmaled.mesVisuels.v1`) ; « Envoyer vers Proteus » écrit le .bin dans le dossier choisi (File System Access, poignée dans IndexedDB, base `pharmaled`), avec repli sur le téléchargement. Depuis C4a, l'export met « Télécharger feu_pharmacie_8192.bin » en premier (avec la consigne « Toujours demander où enregistrer ») et « Envoyer vers Proteus » en dessous, discret ; onglet « Pictogrammes » dans Créer ; fenêtre `dialogueVerso` (choix du verso) ; boutons « Continuer sur le verso » et « Garder ce visuel » sur les scènes. Depuis C5 : panneau `<details id="commentCaMarche">` en page Exporter (chaîne du montage, formule, écran `#ccmEcran` relu dans le fichier, `#ccmChemin`, `#ccmOctet`, état `etat.ccm`, calculé seulement panneau ouvert : `rafraichirCcm`, `choisirLEDCcm`). Depuis C4c : onglet Image à 3 réglages visibles (`#reglagesImage` : Rendu, Épaisseur, Marge), le reste dans `<details id="avancesImage">`, bulles « ? » (`.bulle` → `.aide-reglage`), bouton `#reglagesAuto`. Depuis le 17/12/2026, « Réglages avancés » n'a plus que 8 réglages (objet à isoler, cadrage, sensibilité, détails, traits fins, ombres, proportions, inverser) ; `allumer`, `contours`, `lissage`, `alignement` et `nettoyer` restent des options du cœur, à leur valeur automatique. Depuis C4b : la galerie de Créer choisit l'entrée ou la sortie (`etat.roleCreer`, `etat.sortieCreer`) ; la fenêtre du verso sert Créer ou une scène (`etat.versoCible`) ; un seul bandeau de budget au-dessus des galeries (`#pleinCreer`, `#pleinScene`), plus de « dépasse de … » rouge sur les cartes.
Depuis C6 : galeries par famille repliable (une seule ouverte à la fois, toutes repliées au départ : `g.ouverte`, `montrerFamilles`, `basculerFamille`, `galerieDe(id)` ; l'en-tête montre un aperçu, les noms et l'effet choisi ; les cartes d'une famille ne sont construites qu'à son ouverture), bouton « Autre dessin… » des cartes Métamorphose et Cube, qui ouvre la fenêtre du verso à leur nom (`ouvrirVerso(p, effet)`, `etat.versoEffet`, `TEXTES_VERSO`).
L'ancien montage « v2 » (5 EPROM, ROW.BIN, banques, ZIP) a été retiré du cœur en phase B. Depuis C2, l'interface manipule un seul scénario (plus de banques) ; seul le bloc « APERÇUS DE L'ÉTAPE CRÉER » d'`app.js` fabrique encore des suites `{px, rep}`, jusqu'à sa réécriture en C4.

## Conventions
- Aucune dépendance externe, aucun build npm : le livrable reste un seul fichier HTML qui marche hors ligne.
- `core.js` ne touche jamais au DOM.
- Code, commentaires et interface en français.
- Les fichiers du dépôt sont en fins de ligne CRLF : les conserver.
- Après chaque modification de `src/` : `python3 construire.py` (sous Windows : `python construire.py`, car `python3` y est le raccourci du Microsoft Store), puis vérifier que l'export du fichier unique repasse `verifierFichierUnique` sans erreur.
- Ne pas pousser sur GitHub sans l'accord de l'utilisateur (le dépôt appartient à un camarade).

## Soutenance
L'utilisateur doit pouvoir expliquer le cœur : grille 16×16 → découpage en 4 matrices → octet par ligne (D0..D7) → zone de 2 Ko → adresse (image × 8 + ligne). Privilégier un code lisible et commenté sur ces parties.
