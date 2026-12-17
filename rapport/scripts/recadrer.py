"""Recadre deux captures de l'application sur la partie commentée dans le rapport.

Lancement, après scripts/captures.js : python rapport/scripts/recadrer.py
"""
import os
from PIL import Image

F = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'figures')
# fichier lu, fichier écrit, cadre (gauche, haut, droite, bas) en fraction de la capture
CADRES = [('app_creer_image.png', 'app_creer_vues.png', (.033, .303, .980, .717)),
          ('app_comment.png', 'app_comment_vues.png', (.033, .405, .745, .955))]
for lu, ecrit, (g, h, d, b) in CADRES:
    im = Image.open(os.path.join(F, lu))
    l, t = im.size
    im.crop((round(g * l), round(h * t), round(d * l), round(b * t))).save(os.path.join(F, ecrit))
