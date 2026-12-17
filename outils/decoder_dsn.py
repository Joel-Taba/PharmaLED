#!/usr/bin/env python3
"""Décodeur du schéma d'un projet Proteus (ROOT.DSN), en lecture seule.

Usage :
    python outils/decoder_dsn.py PROJET                  rapport lisible
    python outils/decoder_dsn.py PROJET --json SORTIE    rapport + données au format JSON
    python outils/decoder_dsn.py --comparer REF COMPAT   tableau de comparaison de deux projets

PROJET est un fichier .pdsprj (archive zip), un dossier qui contient ROOT.DSN, ou le fichier ROOT.DSN.
Le script n'écrit jamais dans le projet. Il n'utilise que la bibliothèque standard de Python.

Ce que le rapport contient :
  - la version enregistrée (PROJECT.XML et en-tête du DSN) ;
  - les composants : type, référence, origine, orientation, propriétés ({FILE=...}, {INVERT=...}, ...) ;
  - les générateurs (DCLOCK...) avec leurs propriétés et le réseau sur lequel ils sont branchés ;
  - les symboles d'alimentation et de masse, et les étiquettes de fils ;
  - la table broche -> réseau de chaque composant (réseau = étiquettes et alimentations qu'il porte).

Limites, à garder en tête :
  - Le format DSN n'est pas documenté par Labcenter. Ce décodeur a été écrit par rétro-lecture du projet
    de l'équipe (Proteus 8.15). Il couvre les objets de ce montage : composants non tournés, fils,
    étiquettes, POWER/GROUND, générateurs. Un autre schéma ou une autre version peut demander des ajustements.
  - Une broche est reliée au fil dont une extrémité se trouve dans son prolongement, à 3 pas de grille
    au plus. Les broches d'alimentation cachées (VCC, VDD, VSS, GND) ne sont pas câblées sur le schéma :
    elles sont signalées « cachée » et rejoignent implicitement les réseaux d'alimentation.
  - Unités : 1 pas de grille = 100 th = 2,54 mm = 254000 unités internes ; l'axe Y est orienté vers le haut.
"""
import argparse
import json
import os
import re
import struct
import sys
import zipfile

PAS = 254000                       # unités internes par pas de grille (100 th)
ALIMENTATIONS = {'VCC', 'VDD', 'VSS', 'GND', 'VEE'}


# ---------------------------------------------------------------- lecture du projet
def lire_projet(chemin):
    """Rend (octets de ROOT.DSN, texte de PROJECT.XML ou None)."""
    if os.path.isdir(chemin):
        dsn = open(os.path.join(chemin, 'ROOT.DSN'), 'rb').read()
        xml = os.path.join(chemin, 'PROJECT.XML')
        return dsn, (open(xml, encoding='latin1').read() if os.path.exists(xml) else None)
    if zipfile.is_zipfile(chemin):
        z = zipfile.ZipFile(chemin)
        noms = {n.upper(): n for n in z.namelist()}
        xml = z.read(noms['PROJECT.XML']).decode('latin1') if 'PROJECT.XML' in noms else None
        return z.read(noms['ROOT.DSN']), xml
    return open(chemin, 'rb').read(), None


# ---------------------------------------------------------------- décodage
class Schema:
    def __init__(self, d, xml=None):
        self.d, self.xml = d, xml
        self.debut = d.find(b'OBJECT DATA')          # début des objets posés sur la feuille
        if self.debut < 0:
            raise ValueError('ROOT.DSN non reconnu (section OBJECT DATA absente)')
        self.version = self._version()
        self.fils = self._fils()
        self._unir_fils()
        self.terminaux = self._terminaux()
        self.composants = self._composants()
        self.generateurs = self._generateurs()

    # -- version
    def _version(self):
        v = {'dsn_release_filever': list(struct.unpack_from('<HH', self.d, 167))}
        if self.xml:
            m = re.search(r'RELEASE="(\d+)" FILEVER="(\d+)"', self.xml)
            if m:
                v['xml_release_filever'] = [int(m[1]), int(m[2])]
        return v

    # -- fils : "\x7fWIRE\0", nombre d'étiquettes, [étiquette], liste de points
    def _points(self, a):
        n = struct.unpack_from('<H', self.d, a)[0]
        if not 1 <= n <= 200 or a + 2 + 8 * n > len(self.d):
            return None
        p = [tuple(v / PAS for v in struct.unpack_from('<ii', self.d, a + 2 + 8 * i)) for i in range(n)]
        return p if all(abs(x) < 1000 and abs(y) < 1000 for x, y in p) else None

    def _fils(self):
        fils, d = [], self.d
        for m in re.finditer(rb'\x7fWIRE\x00', d[self.debut:]):
            a = self.debut + m.end()
            n_etiq = struct.unpack_from('<H', d, a)[0]
            etiquette = None
            if n_etiq == 0:
                pts = self._points(a + 2)
            else:
                lg = d[a + 3]
                etiquette = d[a + 4:a + 4 + lg].decode('latin1')
                k = d.find(b'WIRE LABEL\x00', a)
                pts = self._points(k + 15) if k > 0 else None   # "WIRE LABEL\0" + 4 octets nuls
            if pts is None:
                raise ValueError(f'fil illisible à l\'octet {a}')
            fils.append({'etiquette': etiquette, 'points': pts})
        return fils

    # -- connectivité : deux fils sont reliés si l'extrémité de l'un touche un segment de l'autre
    @staticmethod
    def _sur(pt, a, b, e=1e-6):
        (x, y), (x1, y1), (x2, y2) = pt, a, b
        return (min(x1, x2) - e <= x <= max(x1, x2) + e and min(y1, y2) - e <= y <= max(y1, y2) + e
                and abs((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)) < e)

    def _unir_fils(self):
        self.segments = [(i, f['points'][j], f['points'][j + 1])
                         for i, f in enumerate(self.fils) for j in range(len(f['points']) - 1)]
        self.parent = list(range(len(self.fils)))
        for i, f in enumerate(self.fils):
            for pt in (f['points'][0], f['points'][-1]):
                for k, a, b in self.segments:
                    if k != i and self._sur(pt, a, b):
                        self.parent[self.racine(i)] = self.racine(k)

    def racine(self, i):
        while self.parent[i] != i:
            self.parent[i] = self.parent[self.parent[i]]
            i = self.parent[i]
        return i

    def reseaux_au_point(self, pt):
        return {self.racine(k) for k, a, b in self.segments if self._sur(pt, a, b)}

    # -- symboles POWER / GROUND : "\x10" x y orientation, puis "$TERPOWER" / "$TERGROUND"
    def _terminaux(self):
        out = []
        for m in re.finditer(rb'\x10(.{8})(.{4})[\x09\x0a]\$TER(GROUND|POWER)\r\x00{5}\xff(.)', self.d[self.debut:], re.S):
            x, y = (v / PAS for v in struct.unpack('<ii', m.group(1)))
            masse = m.group(3) == b'GROUND'
            lg = m.group(4)[0]
            a = self.debut + m.end()
            texte = self.d[a:a + lg].decode('latin1')
            dy = 1 if masse else -1                    # point de connexion : 1 pas sous/sur l'origine
            if m.group(2) != b'\x00' * 4:              # symbole retourné
                dy = -dy
            out.append({'type': 'GND' if masse else (texte or 'POWER'), 'origine': [x, y],
                        'connexion': [x, y + dy], 'orientation': m.group(2).hex()})
        self.res_terminaux = {}
        for t in out:
            for r in self.reseaux_au_point(tuple(t['connexion'])):
                self.res_terminaux.setdefault(r, set()).add(t['type'])
        return out

    def nom_reseau(self, r):
        etiq = sorted({f['etiquette'] for i, f in enumerate(self.fils) if f['etiquette'] and self.racine(i) == r})
        return ' / '.join(etiq + sorted(self.res_terminaux.get(r, ()))) or '(sans nom)'

    # -- bibliothèque : broches d'un modèle (nom, x, y relatifs à l'origine du symbole)
    def broches_modele(self, nom):
        lib = self.d[:self.debut]
        a = lib.find(bytes([len(nom)]) + nom.encode())
        if a < 0:
            return []
        fin = lib.find(b'{', a)
        seg = lib[a:fin if fin > 0 else len(lib)]
        out = []
        for m in re.finditer(rb'\$PIN[A-Z]+\x00', seg):
            x, y = struct.unpack_from('<ii', seg, m.start() - 12)
            nm = re.match(rb'[\x20-\x7e]*', seg[m.end():]).group().decode('latin1')
            out.append((nm, x / PAS, y / PAS))
        return out

    # -- composants posés : nom du modèle + origine (alignée sur la grille) + orientation
    def _composants(self):
        d, deb = self.d, self.debut
        ids = []                                         # (offset, texte) des « COMPONENT ID »
        for m in re.finditer(rb'Default Font\x00COMPONENT ID\x00', d[deb:]):
            zone = d[deb + m.start() - 80:deb + m.start()]
            texte = None
            for mm in re.finditer(rb'\xff([\x00-\x20])', zone):
                lg = mm.group(1)[0]
                t = zone[mm.end():mm.end() + lg]
                if len(t) == lg and all(32 <= c < 127 for c in t):
                    texte = t.decode()
            ids.append((deb + m.start(), texte))
        noms_modeles = self._noms_modeles()
        motif = b'|'.join(re.escape(bytes([len(n)]) + n.encode()) for n in noms_modeles)
        bruts = []
        for m in re.finditer(motif, d[deb:]):
            a = deb + m.end()
            x, y = struct.unpack_from('<ii', d, a)
            if x % PAS or y % PAS:                       # doublon (position de texte) : ignoré
                continue
            bruts.append((deb + m.start(), m.group()[1:].decode('latin1'), x / PAS, y / PAS, d[a + 8:a + 12].hex()))
        out, prec = [], deb
        for off, modele, x, y, orient in bruts:
            props = [p.decode('latin1') for p in re.findall(rb'\{([A-Z][A-Z0-9_]*=[^}]*)\}', d[prec:off])]
            ref = [t for (o, t) in ids if prec <= o < off and t]
            out.append({'modele': modele, 'reference': ref[-1] if ref else None,
                        'origine': [x, y], 'orientation': orient,
                        'proprietes': dict(p.split('=', 1) for p in props)})
            prec = off
        for c in out:
            c['cle'] = c['reference'] or f"{c['modele']}@({c['origine'][0]:g},{c['origine'][1]:g})"
            c['broches'] = self._relier(c)
        return out

    def _noms_modeles(self):
        """Noms des modèles déclarés dans la bibliothèque embarquée et effectivement posés."""
        lib = self.d[:self.debut]
        noms = set()
        # un modèle posé apparaît dans la section objets sous la forme <longueur><nom><x><y>
        for m in re.finditer(rb'([\x03-\x20])([A-Z0-9][A-Z0-9_\-]{2,31})', self.d[self.debut:]):
            n = m.group(2)
            if len(n) == m.group(1)[0] and lib.find(bytes([len(n)]) + n) >= 0 and self.broches_modele(n.decode()):
                noms.add(n.decode())
        return sorted(noms, key=len, reverse=True)

    def _relier(self, comp):
        broches = self.broches_modele(comp['modele'])
        if not broches:
            return {}
        ox, oy = comp['origine']
        xs = [b[1] for b in broches if b[0] not in ALIMENTATIONS]
        ys = [b[2] for b in broches if b[0] not in ALIMENTATIONS]
        extremites = [((f['points'][0]), i) for i, f in enumerate(self.fils)] + \
                     [((f['points'][-1]), i) for i, f in enumerate(self.fils)]
        out = {}
        for nom, px, py in broches:
            if nom in ALIMENTATIONS:
                out[nom] = 'cachée (alimentation implicite)'
                continue
            meme_x = sum(1 for x in xs if x == px)
            meme_y = sum(1 for y in ys if y == py)
            if len(xs) == 1 and px:              # une seule broche (CLOCK) : côté donné par son décalage
                cote = 'd' if px > 0 else 'g'
            elif meme_x >= meme_y:
                cote = 'g' if px == min(xs) else 'd'
            else:
                cote = 'h' if py == max(ys) else 'b'
            ax, ay = ox + px, oy + py
            meilleur = None
            for (ex, ey), i in extremites:
                dx, dy = ex - ax, ey - ay
                ok = {'g': abs(dy) < 1e-6 and -3.01 <= dx <= 0, 'd': abs(dy) < 1e-6 and 0 <= dx <= 3.01,
                      'h': abs(dx) < 1e-6 and 0 <= dy <= 3.01, 'b': abs(dx) < 1e-6 and -3.01 <= dy <= 0}[cote]
                if ok and (meilleur is None or abs(dx) + abs(dy) < meilleur[0]):
                    meilleur = (abs(dx) + abs(dy), i)
            out[nom] = self.nom_reseau(self.racine(meilleur[1])) if meilleur else 'non relié'
        return out

    # -- générateurs (DCLOCK, DPULSE...) : "$D<TYPE>0", propriétés juste après
    def _generateurs(self):
        out, d = [], self.d
        for m in re.finditer(rb'\$(D[A-Z]+)0', d[self.debut:]):
            a = self.debut + m.start()
            fin = d.find(b'\x7fWIRE', a)
            fin = min(fin if fin > 0 else len(d), a + 600)
            props = dict(p.decode('latin1').split('=', 1) for p in re.findall(rb'\{([A-Z][A-Z0-9_]*=[^}]*)\}', d[a:fin]))
            nom = re.search(rb'\xff([\x01-\x20])', d[a:a + 40])
            nom = d[a + nom.end():a + nom.end() + nom.group(1)[0]].decode('latin1') if nom else None
            reseau = None
            pre = d[a - 40:a]
            for o in range(len(pre) - 7):
                x, y = struct.unpack_from('<ii', pre, o)
                if x % (PAS // 2) == 0 and y % (PAS // 2) == 0 and (x, y) != (0, 0) and abs(x) < 1000 * PAS and abs(y) < 1000 * PAS:
                    r = self.reseaux_au_point((x / PAS, y / PAS))
                    if r:
                        reseau = {'point': [x / PAS, y / PAS], 'reseau': self.nom_reseau(r.pop())}
            out.append({'type': m.group(1).decode(), 'nom': nom, 'proprietes': props, 'branchement': reseau})
        return out

    # -- export
    def donnees(self):
        etiquettes = {}
        for f in self.fils:
            if f['etiquette']:
                etiquettes[f['etiquette']] = etiquettes.get(f['etiquette'], 0) + 1
        return {
            'version': self.version,
            'composants': [{k: c[k] for k in ('cle', 'modele', 'reference', 'origine', 'orientation', 'proprietes', 'broches')}
                           for c in self.composants],
            'generateurs': self.generateurs,
            'terminaux': self.terminaux,
            'etiquettes': dict(sorted(etiquettes.items())),
            'nb_fils': len(self.fils),
        }


# ---------------------------------------------------------------- affichage
def rapport(donnees):
    v = donnees['version']
    print(f"Version : DSN {v['dsn_release_filever']}" + (f", PROJECT.XML {v['xml_release_filever']}" if 'xml_release_filever' in v else ''))
    print(f"{donnees['nb_fils']} fils, {sum(donnees['etiquettes'].values())} étiquettes, {len(donnees['terminaux'])} symboles d'alimentation")
    for g in donnees['generateurs']:
        print(f"Générateur {g['type']} « {g['nom']} » : {g['proprietes']} -> {g['branchement']}")
    t = {}
    for x in donnees['terminaux']:
        t[x['type']] = t.get(x['type'], 0) + 1
    print('Symboles :', t)
    print('Étiquettes :', ', '.join(f'{k}×{n}' for k, n in donnees['etiquettes'].items()))
    for c in donnees['composants']:
        print(f"\n== {c['cle']}  ({c['modele']}, origine {c['origine']}, orientation {c['orientation']})")
        print('   propriétés :', c['proprietes'])
        print('   broches    :', ' ; '.join(f'{b}={r}' for b, r in c['broches'].items()))


def comparer(a, b):
    """Rend une liste de lignes (élément, valeur A, valeur B, identique ?)."""
    lignes = []

    def ajoute(elem, va, vb):
        lignes.append((elem, va, vb, va == vb))
    ca = {c['cle']: c for c in a['composants']}
    cb = {c['cle']: c for c in b['composants']}
    ajoute('Liste des composants', sorted(ca), sorted(cb))
    for k in sorted(set(ca) | set(cb)):
        x, y = ca.get(k, {}), cb.get(k, {})
        ajoute(f'{k} : modèle', x.get('modele'), y.get('modele'))
        ajoute(f'{k} : origine / orientation', (x.get('origine'), x.get('orientation')), (y.get('origine'), y.get('orientation')))
        for p in sorted(set(x.get('proprietes', {})) | set(y.get('proprietes', {}))):
            ajoute(f'{k} : propriété {p}', x.get('proprietes', {}).get(p), y.get('proprietes', {}).get(p))
        for p in sorted(set(x.get('broches', {})) | set(y.get('broches', {}))):
            ajoute(f'{k} : broche {p}', x.get('broches', {}).get(p), y.get('broches', {}).get(p))
    ga = {g['type']: g for g in a['generateurs']}
    gb = {g['type']: g for g in b['generateurs']}
    for k in sorted(set(ga) | set(gb)):
        ajoute(f'Générateur {k} : propriétés', ga.get(k, {}).get('proprietes'), gb.get(k, {}).get('proprietes'))
        ajoute(f'Générateur {k} : branchement', (ga.get(k) or {}).get('branchement'), (gb.get(k) or {}).get('branchement'))
    ajoute('Étiquettes (nom × nombre)', a['etiquettes'], b['etiquettes'])
    compte = lambda d: sorted((t['type'], tuple(t['connexion'])) for t in d['terminaux'])
    ajoute('Symboles d\'alimentation (type, point)', compte(a), compte(b))
    ajoute('Nombre de fils', a['nb_fils'], b['nb_fils'])
    return lignes


def principal():
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    ap = argparse.ArgumentParser(description='Décodeur du schéma Proteus ROOT.DSN (lecture seule).')
    ap.add_argument('projet', nargs='?', help='.pdsprj, dossier contenant ROOT.DSN, ou ROOT.DSN')
    ap.add_argument('--json', metavar='SORTIE', help='enregistre aussi les données décodées en JSON')
    ap.add_argument('--comparer', nargs=2, metavar=('REF', 'AUTRE'), help='compare deux projets')
    args = ap.parse_args()
    if args.comparer:
        a, b = (Schema(*lire_projet(p)).donnees() for p in args.comparer)
        lignes = comparer(a, b)
        ecarts = [l for l in lignes if not l[3]]
        print(f'{len(lignes)} éléments comparés, {len(ecarts)} écart(s).')
        print('| Élément | Référence | Autre | Statut |\n|---|---|---|---|')
        for elem, va, vb, ok in lignes:
            print(f"| {elem} | {va} | {vb} | {'identique' if ok else '**ÉCART**'} |")
        if args.json:
            with open(args.json, 'w', encoding='utf-8') as f:
                json.dump([{'element': l[0], 'reference': l[1], 'autre': l[2], 'identique': l[3]} for l in lignes],
                          f, ensure_ascii=False, indent=1, default=str)
        return 1 if ecarts else 0
    if not args.projet:
        ap.error('indiquer un projet, ou --comparer REF AUTRE')
    don = Schema(*lire_projet(args.projet)).donnees()
    rapport(don)
    if args.json:
        with open(args.json, 'w', encoding='utf-8') as f:
            json.dump(don, f, ensure_ascii=False, indent=1)
    return 0


if __name__ == '__main__':
    sys.exit(principal())
