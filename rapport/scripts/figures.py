"""Dessine les figures du rapport (schémas, chronogrammes, grilles de LED).

Lancement : python rapport/scripts/figures.py [nom ...]   (matplotlib, numpy, Pillow)
Les grilles viennent de figures/donnees.json, extrait de l'application par donnees.js.
"""
import base64
import json
import os
import sys

import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import Circle, FancyBboxPatch, PathPatch, Polygon, Rectangle
from matplotlib.path import Path
from PIL import Image

ICI = os.path.dirname(os.path.abspath(__file__))
FIG = os.path.join(ICI, '..', 'figures')
D = json.load(open(os.path.join(FIG, 'donnees.json'), encoding='utf-8'))
plt.rcParams.update({'font.family': 'sans-serif', 'font.sans-serif': ['Calibri', 'Carlito', 'DejaVu Sans'],
                     'font.size': 10, 'pdf.fonttype': 42, 'axes.linewidth': .8})
# couleur du trait et fond clair : vert, ambre, gris, bleu ; rouge, noir
V, VC, A, AC, G, GC, B, BC, R, N = ('#0e7a3c', '#e3f0e8', '#b8740f', '#fbeedb', '#55605a', '#f3f5f4',
                                    '#2b5fa8', '#e4ecf7', '#b3261e', '#1b211e')
FIGS = {}


def figure(f):
    FIGS[f.__name__] = f
    return f


def page(w, h):
    fig, ax = plt.subplots(figsize=(w, h))
    ax.set_xlim(0, w); ax.set_ylim(0, h); ax.axis('off'); ax.set_aspect('equal')
    fig.subplots_adjust(0, 0, 1, 1)
    return fig, ax


def t(ax, x, y, s, size=8.5, c=N, ha='center', va='center', **k):
    ax.text(x, y, s, size=size, color=c, ha=ha, va=va, **k)


def boite(ax, x, y, w, h, titre='', texte='', c=V, f=VC, ts=10, ss=8.5):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle='round,pad=0,rounding_size=.06', fc=f, ec=c, lw=1.2))
    if texte:
        n = 1 + texte.count('\n')
        haut = y + h / 2 + (.17 + .15 * n) / 2
        t(ax, x + w / 2, haut, titre, ts, N, va='top', weight='bold')
        t(ax, x + w / 2, haut - .2, texte, ss, G, va='top', linespacing=1.15)
    else:
        t(ax, x + w / 2, y + h / 2, titre, ts, N, weight='bold', linespacing=1.15)


def fl(ax, pts, c=N, lw=1.2, tete=True, style='-'):
    p = np.array(pts, float)
    ax.plot(p[:, 0], p[:, 1], color=c, lw=lw, ls=style, solid_joinstyle='miter', solid_capstyle='butt')
    if tete:
        u = (p[-1] - p[-2]) / np.linalg.norm(p[-1] - p[-2])
        ax.annotate('', xy=p[-1], xytext=p[-1] - u * .02,
                    arrowprops=dict(arrowstyle='-|>', color=c, lw=lw, mutation_scale=9, shrinkA=0, shrinkB=0))


def grille(h):
    return np.array([[int(h[r * 4 + c // 4], 16) >> (3 - c % 4) & 1 for c in range(16)] for r in range(16)])


def ecran(ax, h, x=0., y=0., cote=1., sombre=True, croix=True):
    """Écran 16×16 ; (x, y) est le coin bas gauche."""
    g = grille(h) if isinstance(h, str) else h
    p = cote / 16
    ax.add_patch(Rectangle((x, y), cote, cote, fc='#0b1410' if sombre else 'white', ec=N, lw=.6))
    for r in range(16):
        for c in range(16):
            coul = ('#35d673' if g[r][c] else '#1c3024') if sombre else (V if g[r][c] else '#e6eae8')
            ax.add_patch(Circle((x + (c + .5) * p, y + cote - (r + .5) * p), p * .40, fc=coul, ec='none'))
    if croix:
        k = '#8fa69a' if sombre else '#9aa8a0'
        ax.plot([x + cote / 2] * 2, [y, y + cote], color=k, lw=.7)
        ax.plot([x, x + cote], [y + cote / 2] * 2, color=k, lw=.7)


def signal(ax, x0, y0, pas, valeurs, h=.5, c=V, lw=1.3):
    xs, ys = [], []
    for i, v in enumerate(valeurs):
        xs += [x0 + i * pas, x0 + (i + 1) * pas]; ys += [y0 + v * h] * 2
    ax.plot(xs, ys, color=c, lw=lw, solid_joinstyle='miter')


# ------------------------------------------------------------------ chapitre 1
@figure
def niveaux():
    fig, ax = plt.subplots(figsize=(5.8, 2.7))
    for i, (bas, haut) in enumerate(((.8, 2.0), (1.5, 3.5))):
        ax.bar(i, bas, .5, color=BC, ec=B)
        ax.bar(i, haut - bas, .5, bottom=bas, color=GC, ec=G, hatch='///', lw=.6)
        ax.bar(i, 5 - haut, .5, bottom=haut, color=VC, ec=V)
        t(ax, i, bas / 2, 'lu 0', 10, B, weight='bold')
        t(ax, i, (5 + haut) / 2, 'lu 1', 10, V, weight='bold')
        t(ax, i, (bas + haut) / 2, 'indéterminé', 8.5, N, bbox=dict(fc='white', ec='none', pad=1))
        for v in (bas, haut):
            t(ax, i + .28, v, f'{v:.1f} V'.replace('.', ','), 9, ha='left')
    ax.set_xticks([0, 1], ['Seuils TTL\n(entrées HCT)', 'CMOS sous 5 V\n(entrées HC)'])
    ax.set_ylabel('Tension d\'entrée (V)'); ax.set_xlim(-.5, 1.6); ax.set_ylim(0, 5)
    for s in ('top', 'right'):
        ax.spines[s].set_visible(False)
    fig.tight_layout()
    return fig


def porte_nor(ax, x, y, s):
    """Porte NOR ; rend l'abscisse de sa sortie."""
    p = Path([(x, y + s), (x + .95 * s, y + s), (x + 1.6 * s, y), (x + .95 * s, y - s), (x, y - s), (x + .5 * s, y), (x, y + s)],
             [1, 3, 3, 3, 2, 3, 3])
    p = Path([(x, y + s), (x + 1.0 * s, y + s), (x + 1.7 * s, y), (x + 1.0 * s, y - s), (x, y - s), (x + .5 * s, y), (x, y + s)],
             [1, 3, 3, 3, 3, 3, 3])
    ax.add_patch(PathPatch(p, fc=VC, ec=V, lw=1.2))
    ax.add_patch(Circle((x + 1.7 * s + .07, y), .06, fc='white', ec=V, lw=1.2))
    return x + 1.7 * s + .13


@figure
def latch_sr():
    fig, ax = page(2.9, 2.1); ax.set_ylim(.45, 2.55)
    xs = .95
    s1 = porte_nor(ax, xs, 2.1, .36); s2 = porte_nor(ax, xs, .85, .36)
    for y, n in ((2.28, 'R'), (.67, 'S')):
        fl(ax, [(.35, y), (xs + .13, y)], tete=False); t(ax, .22, y, n, 10, weight='bold')
    for s, y, n in ((s1, 2.1, 'Q'), (s2, .85, r'$\overline{Q}$')):
        fl(ax, [(s, y), (2.45, y)], tete=False); t(ax, 2.6, y, n, 10.5, weight='bold')
    fl(ax, [(1.95, 2.1), (1.95, 1.62), (.7, 1.3), (.7, 1.03), (xs + .13, 1.03)], V, tete=False)
    fl(ax, [(2.12, .85), (2.12, 1.3), (.7, 1.62), (.7, 1.92), (xs + .13, 1.92)], B, tete=False)
    for x, y, c in ((1.95, 2.1, V), (2.12, .85, B)):
        ax.add_patch(Circle((x, y), .035, fc=c, ec=c))
    return fig


@figure
def symboles_d():
    fig, ax = page(3.4, 2.2); ax.set_ylim(.4, 2.6)
    for x, nom, front in ((.42, 'Latch D', False), (2.12, 'Bascule D', True)):
        ax.add_patch(Rectangle((x, .95), .95, 1.35, fc=VC, ec=V, lw=1.2))
        t(ax, x + .14, 1.95, 'D', 10, weight='bold'); t(ax, x + .81, 1.95, 'Q', 10, weight='bold')
        t(ax, x + .81, 1.3, r'$\overline{Q}$', 11)
        for a, y in ((x - .22, 1.95), (x - .22, 1.3), (x + .95, 1.95), (x + .95, 1.3)):
            fl(ax, [(a, y), (a + .22, y)], tete=False)
        if front:
            ax.add_patch(Polygon([(x, 1.42), (x + .17, 1.3), (x, 1.18)], fc='none', ec=V, lw=1.2))
            t(ax, x - .2, 1.1, 'CLK', 8.5)
        else:
            t(ax, x + .14, 1.3, 'E', 10, weight='bold')
        t(ax, x + .48, 2.47, nom, 10, weight='bold')
    t(ax, .89, .62, 'Q suit D\ntant que E = 1', 8.5, G); t(ax, 2.59, .62, 'Q recopie D au\nseul front de CLK', 8.5, G)
    return fig


@figure
def chrono_bascule():
    fig, ax = page(6.4, 2.35)
    x0, e, n = 1.05, .255, 20
    clk = [0, 0, 1, 1] * 5
    d = [0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0]
    q1, q2, a, b = [], [], 0, 0
    for i in range(n):
        if clk[i]:
            a = d[i]
        if clk[i] and not clk[i - 1]:
            b = d[i]
        q1.append(a); q2.append(b)
    for k, (nom, v, c) in enumerate((('CLK (ou E)', clk, G), ('D', d, B), ('Q du latch D', q1, A), ('Q de la bascule D', q2, V))):
        y = 1.8 - k * .52
        signal(ax, x0, y, e, v, .33, c, 1.5); t(ax, x0 - .08, y + .16, nom, 9, N, 'right')
    for i in range(n):
        if clk[i] and not clk[i - 1]:
            ax.plot([x0 + i * e] * 2, [.15, 2.25], color='#b9c4be', lw=.8, ls='--', zorder=0)
    return fig


@figure
def registres():
    fig, ax = page(6.4, 3.0)
    for k, (y, nom) in enumerate(((1.75, '(a) registre\nparallèle'), (.35, '(b) registre\nà décalage'))):
        for i in range(4):
            x = 1.1 + i * 1.15
            ax.add_patch(Rectangle((x, y), .6, .65, fc=VC, ec=V, lw=1.2))
            t(ax, x + .12, y + .46, 'D', 8.5, weight='bold'); t(ax, x + .48, y + .46, 'Q', 8.5, weight='bold')
            ax.add_patch(Polygon([(x, y + .24), (x + .1, y + .17), (x, y + .1)], fc='none', ec=V))
            if k == 0:
                fl(ax, [(x - .2, y + .95), (x - .2, y + .46), (x, y + .46)]); t(ax, x - .2, y + 1.04, f'D{i}', 8.5, B)
                fl(ax, [(x + .6, y + .46), (x + .75, y + .46), (x + .75, y + .95)]); t(ax, x + .75, y + 1.04, f'Q{i}', 8.5, V)
            else:
                fl(ax, [(x - .55 if i else .65, y + .46), (x, y + .46)])
                fl(ax, [(x + .75, y + .46), (x + .75, y + .85)]); t(ax, x + .75, y + .94, f'Q{i}', 8.5, V)
                ax.add_patch(Circle((x + .75, y + .46), .025, fc=N))
                if i == 3:
                    fl(ax, [(x + .6, y + .46), (x + .75, y + .46)], tete=False)
            fl(ax, [(x - .08, y - .13), (x - .08, y + .17), (x, y + .17)], G, 1, False)
            ax.add_patch(Circle((x - .08, y - .13), .022, fc=G, ec=G))
        fl(ax, [(.65, y - .13), (4.47, y - .13)], G, 1, False); t(ax, .6, y - .13, 'CLK', 8.5, G, 'right')
        if k:
            t(ax, .6, y + .46, 'entrée série', 8.5, B, 'right')
        t(ax, 5.95, y + .3, nom, 9.5, N)
    return fig


@figure
def compteur_bascules():
    fig, ax = page(6.4, 1.75)
    for i in range(4):
        x = .95 + i * 1.35
        ax.add_patch(Rectangle((x, .45), .7, .75, fc=VC, ec=V, lw=1.2)); t(ax, x + .35, 1.05, f'bascule {i}', 8, weight='bold')
        t(ax, x + .57, .75, 'Q', 9, weight='bold')
        fl(ax, [(x - .65 if i else .45, .75), (x - .09, .75)], tete=False)
        ax.add_patch(Circle((x - .045, .75), .045, fc='white', ec=V, lw=1.1))
        ax.add_patch(Polygon([(x, .84), (x + .12, .75), (x, .66)], fc='none', ec=V))
        xx = x + .9
        if i == 3:
            fl(ax, [(x + .7, .75), (xx, .75)], tete=False)
        fl(ax, [(xx, .75), (xx, 1.4)]); ax.add_patch(Circle((xx, .75), .028, fc=N))
        t(ax, xx, 1.53, f'Q{i}', 9.5, V, weight='bold'); t(ax, xx, .25, f'f / {2 ** (i + 1)}', 9, G)
    t(ax, .25, .75, 'CLK', 9, weight='bold'); t(ax, .25, .25, 'f', 9, G)
    return fig


@figure
def chrono_compteur():
    fig, ax = page(6.5, 3.6)
    x0, e, n = .65, 5.6 / 80, 80
    for k in range(0, n + 1, 8):
        ax.plot([x0 + k * e] * 2, [.42, 3.4], color='#c4cec8', lw=.7, ls='--', zorder=0); t(ax, x0 + k * e, .3, str(k), 8.5)
    xs, ys = [], []
    for i in range(n):
        xs += [x0 + i * e, x0 + (i + .5) * e, x0 + (i + .5) * e, x0 + (i + 1) * e]; ys += [3.08, 3.08, 3.33, 3.33]
    ax.plot(xs, ys, color=G, lw=.6); t(ax, x0 - .1, 3.2, 'CLK', 9, N, 'right')
    for b in range(6):
        y, c = 2.68 - b * .42, A if b == 5 else V
        signal(ax, x0, y, e, [(i >> b) & 1 for i in range(n)], .26, c, 1.2)
        t(ax, x0 - .1, y + .13, f'Q{b}', 9, c, 'right', weight='bold')
    ax.annotate('Q5 descend :\nU4 avance', xy=(x0 + 64.1 * e, .72), xytext=(x0 + 67 * e, .77), size=8.5, color=A, va='center',
                arrowprops=dict(arrowstyle='->', color=A, lw=1.1))
    t(ax, x0 + n / 2 * e, .09, 'nombre d\'impulsions reçues (une toutes les millisecondes)', 8.5, G)
    return fig


@figure
def memoire():
    fig, ax = page(6.3, 2.2)
    ax.add_patch(Rectangle((2.65, .2), 1.3, 1.85, fc=VC, ec=V, lw=1.3)); t(ax, 3.3, 1.35, 'Mémoire', 11, weight='bold')
    t(ax, 3.3, 1.0, '$2^n$ cases\nde 8 bits', 9, G)
    grosse = dict(arrowstyle='simple,head_width=.9,head_length=.6,tail_width=.4')
    ax.annotate('', xy=(2.63, 1.7), xytext=(1.45, 1.7), arrowprops=dict(fc=BC, ec=B, **grosse))
    t(ax, 1.38, 1.7, 'bus d\'adresses\n$A_0$ à $A_{n-1}$', 9, N, 'right')
    ax.annotate('', xy=(5.1, 1.15), xytext=(3.97, 1.15), arrowprops=dict(fc=AC, ec=A, **grosse))
    t(ax, 5.17, 1.15, 'bus de données\n$D_0$ à $D_7$', 9, N, 'left')
    for y, s in ((1.1, r'sélection de la puce  $\overline{CE}$'), (.75, r'validation des sorties  $\overline{OE}$'), (.4, r'programmation  $\overline{PGM}$, VPP')):
        fl(ax, [(2.25, y), (2.58, y)], G, 1.1, False); ax.add_patch(Circle((2.615, y), .035, fc='white', ec=V)); t(ax, 2.18, y, s, 8.5, N, 'right')
    return fig


@figure
def matrice():
    fig, ax = page(6.3, 3.4)
    actives = (2, 3, 4, 5)
    for r in range(8):
        for c in range(8):
            on = r == 2 and c in actives
            ax.add_patch(Circle((1.25 + c * .34, 2.75 - r * .34), .125, fc='#35c873' if on else '#e6eae8', ec=V if on else '#a9b4ae', lw=.9))
        t(ax, .86, 2.75 - r * .34, 'ABCDEFGH'[r], 9.5, weight='bold'); t(ax, .5, 2.75 - r * .34, '0' if r == 2 else '1', 9.5, R if r == 2 else B)
    ax.add_patch(Rectangle((1.05, 2.75 - .68 - .165), 2.78, .33, fc='none', ec=V, lw=1.5))
    for c in range(8):
        t(ax, 1.25 + c * .34, 3.02, str(c + 1), 9.5, weight='bold')
        t(ax, 1.25 + c * .34, .13, '1' if c in actives else '0', 9.5, R if c in actives else B)
    t(ax, .5, 3.02, 'niveau', 8, G); t(ax, 2.45, 3.25, 'colonnes (anodes)', 8.5, G); t(ax, 4.0, .13, 'D0 à D7, lus dans la mémoire', 8.5, G, 'left')
    t(ax, 4.0, 2.07, 'ligne C à 0 : seule ligne active', 9.5, V, 'left', weight='bold')
    t(ax, 4.0, 1.85, 'ses LED s\'allument là où\nla colonne est à 1', 9, N, 'left', 'top')
    t(ax, 4.0, 1.3, '1 ms plus tard, c\'est au tour\nde la ligne D, puis de E...', 9, G, 'left', 'top')
    return fig


def image_essai():
    w, h = D['image']['w'], D['image']['h']
    return np.frombuffer(base64.b64decode(D['image']['rgba']), np.uint8).reshape(h, w, 4)[:, :, :3]


@figure
def pixelisation():
    im = image_essai()
    fig, axs = plt.subplots(1, 3, figsize=(6.3, 2.2))
    h, w = im.shape[:2]
    axs[0].imshow(im); axs[0].set_title(f'(a) image de {w} × {h} pixels', size=9)
    c = im[:, (w - h) // 2:(w + h) // 2]
    pas = [int(k * h / 16) for k in range(17)]
    m = np.array([[c[pas[r]:pas[r + 1], pas[k]:pas[k + 1]].mean((0, 1)) for k in range(16)] for r in range(16)]) / 255
    axs[1].imshow(m); axs[1].set_title('(b) moyenne sur 16 × 16 cases', size=9)
    axs[1].set_xticks(np.arange(-.5, 16), []); axs[1].set_yticks(np.arange(-.5, 16), []); axs[1].grid(color='white', lw=.4); axs[1].tick_params(length=0)
    axs[2].set_xlim(0, 1); axs[2].set_ylim(0, 1); axs[2].set_aspect('equal')
    ecran(axs[2], D['analyses']['Automatique']['hex'], croix=False); axs[2].set_title('(c) 256 LED, 1 bit chacune', size=9)
    axs[0].axis('off'); axs[2].axis('off'); fig.tight_layout(pad=.4)
    return fig


# ------------------------------------------------------------------ chapitre 2
@figure
def architectures():
    fig, ax = page(6.5, 4.0)

    def ligne(y, titre, blocs):
        t(ax, .05, y + .73, titre, 9.5, N, 'left', weight='bold'); x = .05
        for i, (w, a, b, c, f) in enumerate(blocs):
            boite(ax, x, y, w, .55, a, b, c, f, 9, 8)
            if i < len(blocs) - 1:
                fl(ax, [(x + w, y + .27), (x + w + .33, y + .27)])
            x += w + .33
    ligne(3.1, '(a) Microcontrôleur et registres à décalage', [(1.6, 'Microcontrôleur', 'programme et images', B, BC), (1.5, '74HC595', 'colonnes en série', A, AC), (1.0, 'Transistors', 'lignes', G, GC), (1.0, 'Matrice', '', V, VC)])
    ligne(2.1, '(b) Microcontrôleur et pilote spécialisé', [(1.6, 'Microcontrôleur', 'programme et images', B, BC), (2.83, 'MAX7219', 'mémoire, balayage et courant intégrés', A, AC), (1.0, 'Matrice', '', V, VC)])
    ligne(1.1, '(c) FPGA', [(2.5, 'FPGA', 'mémoire, balayage, modulation', B, BC), (1.5, 'Étages de puissance', '', G, GC), (1.43, 'Panneau de LED', '', V, VC)])
    ligne(.1, '(d) Compteurs et mémoire (notre solution)', [(.85, 'Horloge', '', G, GC), (1.05, 'Compteurs', '', B, BC), (2.2, 'EPROM et décodeur', 'images écrites à l\'avance', A, AC), (1.0, 'Matrices', '', V, VC)])
    return fig


# ------------------------------------------------------------------ chapitre 4
@figure
def principe():
    fig, ax = page(6.5, 3.85)
    boite(ax, .05, 3.0, 1.2, .7, 'Horloge', 'CLOCK, 1 kHz', G, GC)
    boite(ax, 1.8, 3.0, 1.6, .7, 'U1 : 74HC4040', 'ligne et base de temps'); boite(ax, 4.7, 3.0, 1.6, .7, 'U4 : 74HC4040', 'numéro d\'image')
    boite(ax, 1.0, 1.65, 1.5, .7, 'U5 : 74HC138', 'une seule ligne à 0')
    boite(ax, 3.2, 1.5, 3.1, .88, 'U7, U2, U6, U8 : 4 × 27C64', 'même fichier de 8192 octets\nA12 A11 câblées : zone de 2 Ko', A, AC)
    boite(ax, 1.0, .1, 5.3, .7, '4 matrices à LED 8 × 8', 'écran de 16 × 16, une ligne allumée à la fois, 1 ms chacune')
    fl(ax, [(1.25, 3.35), (1.8, 3.35)]); t(ax, 1.52, 3.47, '1 ms', 8, G)
    fl(ax, [(3.4, 3.45), (4.7, 3.45)]); t(ax, 4.05, 3.57, 'Q5 (CLK2) : 64 ms', 8, G)
    fl(ax, [(2.1, 3.0), (2.1, 2.35)]); t(ax, 2.03, 2.68, 'Q0 à Q2', 8, G, 'right')
    fl(ax, [(3.4, 3.15), (3.8, 3.15), (3.8, 2.38)]); t(ax, 3.87, 2.68, 'A0 à A2\n(ligne)', 8, G, 'left')
    fl(ax, [(5.4, 3.0), (5.4, 2.38)]); t(ax, 5.47, 2.68, 'A3 à A10\n(image)', 8, G, 'left')
    fl(ax, [(1.75, 1.65), (1.75, .8)]); t(ax, 1.82, 1.2, 'L0 à L7 : lignes,\nactives à 0', 8, G, 'left')
    fl(ax, [(4.75, 1.5), (4.75, .8)]); t(ax, 4.82, 1.14, '4 × (D0 à D7) :\ncolonnes, actives à 1', 8, G, 'left')
    return fig


@figure
def bcd():
    fig, ax = page(6.4, 1.8)
    for k, (nom, ok, txt) in enumerate((('Compteur binaire', lambda q, l: True, '256 images lues\nsur 256'),
                                        ('Compteur BCD', lambda q, l: q < 10 and l < 10, '100 images lues,\n156 jamais atteintes'))):
        x0, e = .1 + k * 3.2, .1
        for q in range(16):
            for l in range(16):
                ax.add_patch(Rectangle((x0 + l * e, 1.6 - q * e), e * .88, e * .88, fc=V if ok(q, l) else '#eec7c3', ec='none'))
        t(ax, x0 + 1.75, 1.45, nom, 10, N, 'left', weight='bold'); t(ax, x0 + 1.75, 1.05, txt, 9, G, 'left')
    for y, c, s in ((.45, V, 'image lue'), (.22, '#eec7c3', 'image sautée')):
        ax.add_patch(Rectangle((1.85, y), .11, .11, fc=c)); t(ax, 2.03, y + .055, s, 8.5, N, 'left')
    return fig


@figure
def impulsion():
    fig, ax = page(6.4, 5.35)

    def b(x, y, w, h, n, titre, lignes, c=V, f=VC):
        ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle='round,pad=0,rounding_size=.06', fc=f, ec=c, lw=1.2))
        t(ax, x + .12, y + h - .17, titre, 9.5, N, 'left', weight='bold')
        for i, l in enumerate(lignes):
            t(ax, x + .12, y + h - .38 - i * .185, l, 8.5, G, 'left')
        ax.add_patch(Circle((x + w - .2, y + h - .2), .13, fc=c, ec='none')); t(ax, x + w - .2, y + h - .205, str(n), 9, 'white', weight='bold')
    b(.6, 4.75, 5.7, .52, 1, 'Horloge : impulsion n° 902', ['à 1 kHz, t = 902 ms ; front descendant sur l\'entrée CLK de U1'], G, GC)
    b(.6, 3.72, 5.7, .75, 2, 'U1 passe de 901 à 902', ['902 = 14 × 64 + 6, soit 11 1000 0110 en binaire', 'Q2 Q1 Q0 = 110 : ligne 6. Q5 ne descend pas : U4 ne bouge pas.'])
    b(.6, 2.62, 2.7, .78, 3, 'U5 (74HC138)', ['C B A = 110, donc Y6 = 0', 'ligne L6 active, les 7 autres à 1'])
    b(3.6, 2.62, 2.7, .78, 4, 'U4 (74HC4040)', ['vaut 14 depuis l\'impulsion 896', 'AD10 à AD3 = 0000 1110'])
    b(.6, 1.2, 5.7, 1.1, 5, 'Les 4 EPROM lisent la case 14 × 8 + 6 = 118 de leur zone', [], A, AC)
    for x, y, s in ((.72, 1.92, 'U7 : adresse 118 (0x0076), octet 0xFF'), (3.35, 1.92, 'U2 : adresse 2166 (0x0876), octet 0xFF'),
                    (.72, 1.72, 'U6 : adresse 4214 (0x1076), octet 0xE0'), (3.35, 1.72, 'U8 : adresse 6262 (0x1876), octet 0x07'),
                    (.72, 1.42, 'octets stables en moins d\'une microseconde')):
        t(ax, x, y, s, 8.5, G, 'left')
    b(.6, .08, 5.7, .8, 6, 'Les matrices allument la ligne L6', ['en haut : ligne 6 de l\'écran, 16 LED allumées (barre horizontale de la croix)', 'en bas : ligne 14 de l\'écran, colonnes 5 à 10 (barre verticale)'])
    for p in ([(2.0, 4.75), (2.0, 4.47)], [(1.9, 3.72), (1.9, 3.4)], [(4.9, 3.72), (4.9, 3.4)], [(4.9, 2.62), (4.9, 2.3)], [(3.4, 1.2), (3.4, .88)], [(.6, 3.0), (.3, 3.0), (.3, .45), (.6, .45)]):
        fl(ax, p)
    for x, y, s in ((2.0, 3.56, 'AD0 à AD2'), (5.0, 3.56, 'Q5 : pas de front descendant'), (5.0, 2.46, 'AD3 à AD10'), (3.5, 1.04, 'D0 à D7')):
        t(ax, x, y, s, 8, N, 'left')
    t(ax, .2, 1.8, 'L6 = 0', 8, N, rotation=90)
    return fig


@figure
def balayage():
    g = grille(D['pictos'][0]['hex'])
    fig, ax = page(6.4, 1.2)
    for l in range(8):
        h = np.zeros_like(g); h[l] = g[l]; h[l + 8] = g[l + 8]
        x = .03 + l * .67
        ecran(ax, h, x, .55, .62); t(ax, x + .31, .43, f'ligne {l}', 8.5); t(ax, x + .31, .27, f'{l} à {l + 1} ms', 8, G)
    ax.annotate('', xy=(5.72, .86), xytext=(5.42, .86), arrowprops=dict(arrowstyle='-|>', color=V, lw=1.6))
    ecran(ax, g, 5.76, .55, .62); t(ax, 6.07, .43, 'vu par l\'œil', 8.5, V, weight='bold')
    fl(ax, [(.03, .15), (5.34, .15)], G, 1)
    return fig


@figure
def delais():
    fig, ax = plt.subplots(figsize=(6, 2.3))
    etapes = ['CLK vers Q0 de U1', 'Q0 vers Q5 de U1', 'CLK vers Q0 de U4', 'Q0 vers Q7 de U4', 'accès EPROM']
    d = [28, 75, 28, 105, 150]
    s = np.cumsum([0] + d)
    for i, v in enumerate(d):
        ax.barh(i, v, left=s[i], color=VC if i < 4 else AC, ec=V if i < 4 else A); t(ax, s[i + 1] + 6, i, f'{s[i + 1]} ns', 9, ha='left')
    ax.set_yticks(range(5), etapes); ax.invert_yaxis(); ax.set_xlim(0, 430); ax.set_xlabel('temps écoulé après l\'impulsion, dans le pire cas (ns)')
    for k in ('top', 'right'):
        ax.spines[k].set_visible(False)
    fig.tight_layout()
    return fig


# ------------------------------------------------------------------ chapitre 5
@figure
def fichier():
    fig, ax = page(6.4, 3.0)
    for z, (n, c, f) in enumerate((('Zone 0 : haut gauche (U7)', V, VC), ('Zone 1 : haut droite (U2)', B, BC), ('Zone 2 : bas gauche (U6)', A, AC), ('Zone 3 : bas droite (U8)', G, GC))):
        y = 2.2 - z * .6
        ax.add_patch(Rectangle((.45, y), 1.85, .55, fc=f, ec=c, lw=1.2)); t(ax, 1.37, y + .27, n, 8.8, weight='bold')
        t(ax, .4, y + .46, str(z * 2048), 8, G, 'right'); t(ax, .4, y + .08, str(z * 2048 + 2047), 8, G, 'right')
    for x, s in ((1.37, 'le fichier : 8192 octets'), (3.55, 'une zone : 2048 octets'), (5.6, 'une image : 8 octets')):
        t(ax, x, 2.88, s, 9.5)
    for y, n in ((2.4, 'image 0'), (2.02, 'image 1'), (1.64, 'image 2'), (.4, 'image 255')):
        ax.add_patch(Rectangle((3.0, y), 1.1, .33, fc=BC, ec=B)); t(ax, 3.55, y + .165, n, 8.8)
    for y in (1.4, 1.18, .96):
        ax.add_patch(Circle((3.55, y), .025, fc=B, ec=B))
    for l in range(8):
        y = 2.48 - l * .27
        ax.add_patch(Rectangle((4.9, y), 1.4, .25, fc='white', ec=B, lw=.9)); t(ax, 5.6, y + .125, f'ligne {l} : 1 octet', 8.5)
    for p in (((2.3, 2.15), (3.0, 2.73)), ((2.3, 1.6), (3.0, .4)), ((4.1, 2.35), (4.9, 2.73)), ((4.1, 2.02), (4.9, .59))):
        ax.plot(*zip(*p), color=G, lw=.8, ls='--')
    return fig


@figure
def adresse():
    fig, ax = page(6.4, 1.55)
    for i, b_ in enumerate('0100001110110'):
        c, f = (A, AC) if i < 2 else (B, BC) if i < 10 else (V, VC)
        x = .2 + i * .46
        ax.add_patch(Rectangle((x, .62), .46, .42, fc=f, ec=c, lw=1.1)); t(ax, x + .23, .83, b_, 12, weight='bold'); t(ax, x + .23, 1.16, f'A{12 - i}', 8.5, G)
    for a, z, c, s in ((0, 2, A, 'zone 1\n(fils fixes)'), (2, 10, B, 'image 14\n(compteur U4)'), (10, 13, V, 'ligne 6\n(compteur U1)')):
        ax.plot([.23 + a * .46, .17 + z * .46], [.52] * 2, color=c, lw=2); t(ax, .2 + (a + z) * .23, .26, s, 8.8, c)
    t(ax, 3.2, 1.42, 'adresse 2166 = 1 × 2048 + 14 × 8 + 6', 9.8, weight='bold')
    return fig


@figure
def octet():
    fig, ax = page(6.4, 2.75)
    cote, y0 = 2.3, .3
    p = cote / 16
    ecran(ax, D['pictos'][0]['hex'], .05, y0, cote, sombre=False)
    for x, c in ((.05, B), (.05 + cote / 2, A)):
        ax.add_patch(Rectangle((x, y0 + cote - p), cote / 2, p, fc='none', ec=c, lw=2))
    t(ax, .05 + cote / 2, .14, 'ligne 0 de l\'écran : un octet par matrice', 8.8, G)
    for y, c, f, nom, bits, hexa in ((1.65, B, BC, 'U7, zone 0', '00000111', '0xE0'), (.45, A, AC, 'U2, zone 1', '11100000', '0x07')):
        t(ax, 2.6, y + .72, nom, 9.8, c, 'left', weight='bold')
        for i, b_ in enumerate(bits):
            x = 2.6 + i * .3
            ax.add_patch(Rectangle((x, y + .12), .3, .32, fc=f, ec=c)); t(ax, x + .15, y + .28, b_, 11, weight='bold')
            t(ax, x + .15, y, f'D{i}', 8, G); t(ax, x + .15, y + .53, f'C{i + 1}', 8, G)
        inv = bits[::-1]
        t(ax, 5.12, y + .28, f'lu de D7 à D0 :\n{inv[:4]} {inv[4:]} = {hexa}', 9, N, 'left')
    return fig


# ------------------------------------------------------------------ chapitre 6
@figure
def architecture_appli():
    fig, ax = page(6.4, 3.0)
    ax.add_patch(FancyBboxPatch((1.9, .1), 4.4, 2.8, boxstyle='round,pad=0,rounding_size=.08', fc='white', ec=G, lw=1.2, ls='--'))
    t(ax, 4.1, 2.72, 'PharmaLED_Studio.html : un seul fichier, hors ligne', 9.8, weight='bold')
    boite(ax, 2.1, 1.65, 1.85, .85, 'app.js', 'interface : pages, aperçus,\ngaleries, export', B, BC)
    boite(ax, 4.25, 1.65, 1.85, .85, 'index.html, style.css', 'structure et présentation', G, GC)
    boite(ax, 2.1, .3, 1.85, .95, 'core.js', 'calculs, sans interface :\nimage, effets, fichier')
    boite(ax, 4.25, .3, 1.85, .95, 'defauts.json', '15 exemples,\n18 pictogrammes', A, AC)
    boite(ax, .05, 1.65, 1.4, .85, 'construire.py', 'assemble les\nfichiers sources', G, GC)
    boite(ax, .05, .3, 1.4, .95, 'Tests Node', '81 sur le cœur,\n156 sur l\'interface')
    for p in ([(3.0, 1.65), (3.0, 1.25)], [(4.25, .77), (3.95, .77)], [(4.25, 2.07), (3.95, 2.07)], [(1.45, 2.07), (1.9, 2.07)], [(1.45, .77), (2.1, .77)]):
        fl(ax, p)
    return fig


@figure
def demarche():
    fig, ax = page(6.4, 2.35)
    L, H = 1.72, .72
    haut = [('1. Exigences', 'sujet traduit en\ncritères vérifiables', G, GC), ('2. Composants', 'choix d\'après les\nfiches techniques', G, GC), ('3. Montage', 'schéma simulé,\npuis figé', V, VC)]
    bas = [('6. Essais', 'fichiers d\'essai dans\nProteus', V, VC), ('5. Application', 'itérations, tests\nautomatiques', B, BC), ('4. Convention', 'règle d\'adresse déduite\ndu câblage', A, AC)]
    for i, (a, b, c, f) in enumerate(haut):
        boite(ax, .05 + i * 2.29, 1.58, L, H, a, b, c, f)
    for i, (a, b, c, f) in enumerate(bas):
        boite(ax, .05 + i * 2.29, .42, L, H, a, b, c, f)
    for i in range(2):
        fl(ax, [(.05 + i * 2.29 + L, 1.94), (.05 + (i + 1) * 2.29, 1.94)])
        fl(ax, [(.05 + (i + 1) * 2.29, .78), (.05 + i * 2.29 + L, .78)])
    fl(ax, [(.05 + 2 * 2.29 + L / 2, 1.58), (.05 + 2 * 2.29 + L / 2, 1.14)])
    fl(ax, [(.05 + L / 2, .42), (.05 + L / 2, .18), (.05 + 2.29 + L / 2, .18), (.05 + 2.29 + L / 2, .42)], R, style='--')
    t(ax, 2.05, .07, 'un écart constaté se corrige dans l\'application', 8.5, R)
    return fig


def acteur(ax, x, y, nom):
    ax.add_patch(Circle((x, y + .42), .1, fc='white', ec=N, lw=1.2))
    for p in ([(x, y + .32), (x, y + .05)], [(x - .16, y + .22), (x + .16, y + .22)], [(x - .13, y - .17), (x, y + .05), (x + .13, y - .17)]):
        fl(ax, p, tete=False)
    t(ax, x, y - .34, nom, 9, N, weight='bold', linespacing=1.1)


def cas(ax, x, y, nom, l=1.75, h=.46, c=V, f=VC):
    from matplotlib.patches import Ellipse
    ax.add_patch(Ellipse((x, y), l, h, fc=f, ec=c, lw=1.1))
    t(ax, x, y, nom, 8.5, N, linespacing=1.05)


@figure
def cas_utilisation():
    fig, ax = page(6.4, 3.75)
    ax.add_patch(Rectangle((1.1, .08), 4.3, 3.55, fc='white', ec=G, lw=1.2))
    t(ax, 3.25, 3.47, 'PharmaLED Studio', 10.5, weight='bold')
    acteur(ax, .5, 1.75, 'Utilisateur')
    acteur(ax, 5.92, 1.2, 'Montage\nProteus')
    g = [(3.08, 'Créer un visuel'), (2.5, 'Composer un scénario'), (1.92, 'Visualiser l\'animation'), (1.24, 'Exporter le fichier'), (.42, 'Enregistrer ou\nreprendre un projet')]
    for y, nom in g:
        fl(ax, [(.72, 1.9), (2.15 - .87 * (1 if abs(y - 1.9) < .4 else .97), y)], G, 1, tete=False)
        cas(ax, 2.15, y, nom)
    cas(ax, 4.42, 2.5, 'Ajuster au budget', 1.65, .46, A, AC)
    cas(ax, 4.42, 1.75, 'Relire et contrôler\nle fichier', 1.65, .5, A, AC)
    cas(ax, 4.42, .5, 'Suivre le chemin\nd\'une LED', 1.65, .5, A, AC)
    for a, b, m, (x, y) in (((3.6, 2.5), (3.02, 2.5), '«extend»', (3.31, 2.6)), ((2.97, 1.34), (3.65, 1.65), '«include»', (3.2, 1.62)), ((3.65, .6), (2.95, 1.12), '«extend»', (3.2, .74))):
        fl(ax, [a, b], A, 1, style='--'); t(ax, x, y, m, 8, A)
    fl(ax, [(3.02, 1.22), (5.72, 1.22)], G, 1, tete=False)
    return fig


@figure
def sequence_export():
    fig, ax = page(6.4, 4.15)
    xs = [.6, 1.95, 3.35, 4.65, 5.8]
    for x, (a, b), (c, f) in zip(xs, (('Utilisateur', ''), ('Interface', 'app.js'), ('Cœur', 'core.js'), ('Dossier 0', ''), ('Proteus', '4 EPROM')), ((G, GC), (B, BC), (V, VC), (A, AC), (G, GC))):
        boite(ax, x - .52, 3.6, 1.04, .48, a, b, c, f, 9.5, 8)
        fl(ax, [(x, 3.6), (x, .08)], G, .9, tete=False, style='--')
    def m(i, j, y, s, retour=False):
        fl(ax, [(xs[i], y), (xs[j], y)], G if retour else N, 1, style='--' if retour else '-')
        t(ax, (xs[i] + xs[j]) / 2, y + .1, s, 8.2, G if retour else N, bbox=dict(fc='white', ec='none', pad=.6))
    m(0, 1, 3.3, '1. Télécharger')
    m(1, 2, 3.02, '2. construire')
    m(2, 1, 2.74, '8192 octets', True)
    m(1, 2, 2.46, '3. vérifier')
    m(2, 1, 2.18, 'nombre d\'erreurs', True)
    ax.add_patch(Rectangle((.08, 1.0), 4.85, .98, fc='none', ec=A, lw=1))
    t(ax, .14, 1.88, 'alt', 8, A, 'left', weight='bold')
    t(ax, .68, 1.86, '[aucune erreur]', 8, A, 'left')
    m(1, 3, 1.58, '4. feu_pharmacie_8192.bin')
    fl(ax, [(.08, 1.4), (4.93, 1.4)], A, .8, tete=False, style='--')
    t(ax, .68, 1.31, '[au moins une erreur]', 8, A, 'left')
    m(1, 0, 1.06, 'export bloqué', True)
    m(0, 4, .68, '5. lancer la simulation')
    m(4, 3, .32, '6. lire le fichier')
    return fig


@figure
def parcours():
    fig, ax = page(6.4, 1.1)
    for i, (a, b, c, f) in enumerate((('1. Créer', 'image, dessin, texte,\némoji, pictogramme', B, BC), ('2. Scénario', 'scènes, effets,\nbudget de 256 images', A, AC),
                                      ('3. Exporter', 'fichier vérifié\nde 8192 octets', V, VC), ('Proteus', 'les 4 EPROM lisent\nle fichier', G, GC))):
        x = .03 + i * 1.65
        boite(ax, x, .08, 1.38, .95, a, b, c, f, 10.5, 8.5)
        if i < 3:
            fl(ax, [(x + 1.38, .55), (x + 1.65, .55)])
    return fig


def bande(ax, y, nom, images, indices, cote=.68, x0=1.3, pas=.73):
    t(ax, x0 - .1, y + cote / 2, nom, 9.5, N, 'right', weight='bold', linespacing=1.1)
    for k, i in enumerate(indices):
        ecran(ax, images[i], x0 + k * pas, y, cote); t(ax, x0 + k * pas + cote / 2, y - .085, str(i), 8, G)


@figure
def pictogrammes():
    fig, ax = page(6.4, 3.75)
    noms = {'Étoile à six branches': 'Étoile', 'Électrocardiogramme': 'Électrocardio.', 'Croix en contour': 'Croix (contour)'}
    for i, p in enumerate(D['pictos']):
        r, c = divmod(i, 6)
        x, y = .05 + c * 1.07, 2.78 - r * 1.24
        ecran(ax, p['hex'], x, y, .94); t(ax, x + .47, y - .11, noms.get(p['nom'], p['nom']), 9)
    return fig


@figure
def rendus():
    im = image_essai()
    m = np.frombuffer(base64.b64decode(D['analyses']['masque']), np.uint8).reshape(im.shape[:2])
    fig, axs = plt.subplots(1, 6, figsize=(7.2, 1.65))
    axs = axs.ravel()
    axs[0].imshow(im); axs[0].set_title('image\nde départ', size=9)
    o = np.where(m[..., None] > 0, np.array([53, 170, 100]), im // 2 + 110).astype(np.uint8)
    axs[1].imshow(o); axs[1].set_title('objet isolé\n(en vert)', size=9)
    for a, n in zip(axs[2:], ('Automatique', 'Silhouette pleine', 'Contours', 'Photo')):
        a.set_xlim(0, 1); a.set_ylim(0, 1); a.set_aspect('equal')
        ecran(a, D['analyses'][n]['hex'], croix=False); a.set_title(f'{n}\n{D["analyses"][n]["leds"]} LED', size=9)
    for a in axs:
        a.axis('off')
    fig.tight_layout(pad=.4)
    return fig


@figure
def effets():
    E = D['effets']
    fig, ax = page(6.4, 4.31)
    for k, n in enumerate(('Apparition', 'Spirale', 'Pluie', 'Rotation', 'Retournement')):
        L = E[n]
        bande(ax, 3.59 - k * .87, n + ('\nvers la lune' if n == 'Retournement' else ''), L, [round(f * (len(L) - 1)) for f in (.04, .18, .32, .46, .6, .78, 1)])
    return fig


@figure
def volumes():
    E = D['volumes']
    fig, ax = page(6.4, 2.63)
    for k, (c, n, deb, fin) in enumerate((('cube', 'Cube', 14, 26), ('cylindre', 'Cylindre', 30, 48), ('soi', 'Sur\nsoi-même', 6, 42))):
        bande(ax, 1.91 - k * .87, n, E[c], [round(deb + (fin - deb) * f / 6) for f in range(7)])
    return fig


@figure
def calque():
    g = grille(D['pictos'][0]['hex'])
    d = grille(D['scenarios']['Pharmacie de garde'][150])
    tx = d ^ g
    fig, ax = page(6.4, 1.65)
    for x, h, n in ((.05, g, 'motif M'), (1.7, tx, 'texte T'), (3.35, g | tx, 'OU'), (5.0, d, 'découpe (OU exclusif)')):
        ecran(ax, h, x, .3, 1.3); t(ax, x + .65, .14, n, 9.5)
    return fig


# ------------------------------------------------------------------ chapitre 7
@figure
def tests_proteus():
    fig, ax = page(6.3, 2.4)
    for x, h, n in ((.05, D['orientation'], '(a) orientation'), (2.15, D['compteur147'], '(b) compteur, image 147'), (4.25, D['pictos'][0]['hex'], '(c) croix, image 14')):
        ecran(ax, h, x, .32, 2.0); t(ax, x + 1.0, .15, n, 9.8)
    return fig


@figure
def scenarios():
    S = D['scenarios']
    fig, ax = page(6.4, 5.2)
    for k, (n, l) in enumerate((('Croix de référence', 'Croix de\nréférence'), ('La croix voyageuse', 'La croix\nvoyageuse'), ('Ambulance', 'Ambulance'), ('Battement de cœur', 'Battement\nde cœur'), ('Recto verso', 'Recto\nverso'), ('Volume', 'Volume'))):
        bande(ax, 4.47 - k * .87, l, S[n], [8, 45, 82, 119, 156, 193, 230])
    return fig


def schema_proteus():
    """Capture du schéma de l'équipe (lue dans circuit/, jamais modifiée), sans la barre d'état."""
    im = Image.open(os.path.join(ICI, '..', '..', 'circuit', 'WhatsApp Image 2026-12-11 at 18.10.19.jpeg')).convert('RGB')
    w, h = im.size
    im.crop((0, int(h * .005), int(w * .99), int(h * .965))).save(os.path.join(FIG, 'proteus_schema.png'))
    return im.size


if __name__ == '__main__':
    choix = sys.argv[1:] or list(FIGS)
    apercus = os.environ.get('APERCUS')          # dossier facultatif : une copie PNG de chaque figure
    for n in choix:
        f = FIGS[n]()
        f.savefig(os.path.join(FIG, n + '.pdf'), bbox_inches='tight', pad_inches=.03)
        if apercus:
            f.savefig(os.path.join(apercus, n + '.png'), dpi=110, bbox_inches='tight', pad_inches=.03)
        plt.close(f)
    if not sys.argv[1:]:
        print('schéma Proteus', schema_proteus())
    print(len(choix), 'figures')
