# PharmaLED Studio

Application web hors ligne qui prépare les animations d'un **feu de pharmacie 16×16** réalisé en logique câblée : 4 matrices MATRIX-8X8-GREEN, compteurs 74HC4040 et EPROM 27C64, simulé sous Proteus. Elle produit directement les fichiers binaires à charger dans les 5 EPROM du montage.

## Utilisation rapide
Téléchargez `PharmaLED_Studio.html` et ouvrez-le dans Chrome, Firefox ou Edge. Il n'y a rien à installer et l'application fonctionne sans connexion.

## Fonctionnalités
- **Image** : analyse d'une image (fond, silhouette, détails, contours), puis pixelisation fidèle en 16×16 avec un score de ressemblance.
- **Dessin** : dessin libre à main levée, pixelisé automatiquement.
- **Texte** : alphabet complet, chiffres, accents, symboles et émojis, en défilement ou lettre par lettre.
- **Émojis** : 16 expressions faciales en 16×16, que l'on peut enchaîner.
- **Animations** : construction progressive (comme la croix), dessin point par point (comme le serpent), balayage, éclosion, clignotement, etc. Aperçu à la vitesse réelle du montage (128 ms par image).
- **EPROM** : export de `TL/TR/BL/BR/ROW.BIN` et `.HEX` en .zip, avec une auto-vérification qui rejoue le montage. Les 4 banques sont sélectionnées par les interrupteurs BANK1/BANK0.

Le mode d'emploi détaillé est dans [LISEZMOI.md](LISEZMOI.md).

## Structure du code
| Fichier | Rôle |
|---|---|
| `src/core.js` | Calculs, testables sous Node : analyse d'image, pixelisation, police, émojis, animations, EPROM, ZIP |
| `src/app.js` | Interface |
| `src/index.html`, `src/style.css` | Page et thème |
| `src/defauts.json` | Les 4 animations d'origine (croix, serpent, texte, mire) |
| `construire.py` | Assemble `src/` en un seul fichier `PharmaLED_Studio.html` |

## Reconstruire après une modification
```bash
python3 construire.py
```
