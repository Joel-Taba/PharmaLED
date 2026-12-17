"""Écrit bibliographie.tex dans l'ordre de citation (style IEEE) et contrôle les sources LaTeX.

Lancement : python rapport/scripts/verifier.py
Contrôles : références citées et définies, étiquettes, figures présentes, figures et tableaux
annoncés dans le texte, environnements et accolades équilibrés, caractères spéciaux oubliés.
"""
import glob
import os
import re
import sys

R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
C = 'Consulté le 17 décembre 2026'


def web(url):
    return rf'[En ligne]. Disponible : \url{{{url}}}. {C}.'


SOURCES = {
    'cours': r"Dr Ngounou, « Cours de systèmes embarqués et temps réel », notes de cours, 5\textsuperscript{e} année Génie informatique, École nationale supérieure polytechnique de Yaoundé.",
    'icrc': r"A.-H. Mahé, « Quand la croix des pharmacies était rouge », \emph{L'humanitaire dans tous ses états}, Comité international de la Croix-Rouge, 27 janv. 2021. " + web('https://blogs.icrc.org/hdtse/2021/01/27/quand-la-croix-des-pharmacies-etait-rouge/'),
    'stankovic': r"J. A. Stankovic, « Misconceptions about real-time computing: a serious problem for next-generation systems », \emph{Computer}, vol. 21, n\textsuperscript{o} 10, p. 10--19, oct. 1988, doi : 10.1109/2.7053.",
    'ti4040': r"Texas Instruments, « CDx4HC4040, CDx4HCT4040 High-Speed CMOS Logic 12-Stage Binary Counter », fiche technique SCHS203E, rév. juill. 2022. " + web('https://www.ti.com/lit/gpn/CD74HC4040'),
    'tocci': r"R. J. Tocci, N. S. Widmer et G. L. Moss, \emph{Digital Systems}, 12\textsuperscript{e} éd. Pearson, 2017.",
    'ti595': r"Texas Instruments, « SNx4HC595 8-Bit Shift Registers With 3-State Output Registers », fiche technique SCLS041J, rév. oct. 2021. " + web('https://www.ti.com/lit/gpn/sn74hc595'),
    'ti90': r"Texas Instruments, « SN7490A, SN74LS90: Decade, Divide-by-Twelve and Binary Counters », fiche technique SDLS940A, rév. mars 1988. " + web('https://www.ti.com/lit/gpn/sn74ls90'),
    'ti190': r"Texas Instruments, « SN74190, SN74LS190: Synchronous Up/Down Counters With Down/Up Mode Control », fiche technique SDLS072, rév. mars 1988.",
    'ti138': r"Texas Instruments, « CDx4HC138, CDx4HCT138: High-Speed CMOS Logic 3- to 8-Line Decoder/Demultiplexer », fiche technique SCHS147J, rév. nov. 2021. " + web('https://www.ti.com/lit/gpn/CD74HC138'),
    'st27c64': r"STMicroelectronics, « M27C64A: 64 Kbit (8Kb x8) UV EPROM and OTP EPROM », fiche technique, rév. 3, avr. 2006. " + web('https://www.sigmaelectronica.net/manuals/27C64.pdf'),
    'broadcom': r"Broadcom, « Introduction to Driving LED Matrices », note d'application 1216, AV02-3697EN, juill. 2013. " + web('https://docs.broadcom.com/doc/AV02-3697EN'),
    'cff': r"N. D. Mankowska, A. B. Marcinkowska, M. Waskow, R. I. Sharma, J. Kot et P. J. Winklewski, « Critical Flicker Fusion Frequency: A Narrative Review », \emph{Medicina}, vol. 57, n\textsuperscript{o} 10, art. 1096, 2021, doi : 10.3390/medicina57101096.",
    'otsu': r"N. Otsu, « A Threshold Selection Method from Gray-Level Histograms », \emph{IEEE Transactions on Systems, Man, and Cybernetics}, vol. 9, n\textsuperscript{o} 1, p. 62--66, janv. 1979.",
    'floyd': r"R. W. Floyd et L. Steinberg, « An Adaptive Algorithm for Spatial Grey Scale », \emph{Proceedings of the Society for Information Display}, vol. 17, n\textsuperscript{o} 2, p. 75--77, 1976.",
    'hellopro': r"HelloPro, « Enseigne croix de pharmacie LED double face, Pharma LED 1000 », fiche produit. " + web('https://www.hellopro.fr/pharma-led-1000-enseigne-pharmacie-sarl-identy-sign-dimensions-1000-x-1000-mm-1002331-6689044-produit.html'),
    'quotidien': r"« Les croix de pharmacie aussi », \emph{Le Quotidien du Pharmacien}, 2010. " + web('https://www.lequotidiendupharmacien.fr/gestion-de-lofficine/agencement-equipement/les-croix-de-pharmacie-aussi'),
    'max7219': r"Maxim Integrated, « MAX7219/MAX7221: Serially Interfaced, 8-Digit LED Display Drivers », fiche technique 19-4452, rév. 6, août 2021. " + web('https://www.analog.com/en/products/max7219.html'),
    'hub75': r"aslak3, « hub75-controller », dépôt de code source, GitHub. " + web('https://github.com/aslak3/hub75-controller'),
    'surtell': r"T. Surtell, « Moving Message Display System », 1997, mis à jour le 12 févr. 2007. " + web('https://surtell.com/item/moving-message-display-system'),
    'hackaday': r"M. Szczys, « Animating An LED Matrix Without A Microcontroller », \emph{Hackaday}, 9 févr. 2011. " + web('https://hackaday.com/2011/02/09/animating-an-led-matrix-without-a-microcontroller'),
    'ancien': r"S. Atabong Efagon \emph{et al.}, « Rapport du projet des feux de pharmacie », projet de systèmes temps réel et embarqués, École nationale supérieure polytechnique de Yaoundé, s. d.",
    'proteus': r"Labcenter Electronics, \emph{Proteus Design Suite}, versions 8.13 et 8.15, logiciel. " + web('https://www.labcenter.com'),
    'dbs': r"M. Analoui et J. P. Allebach, « Model-based halftoning using direct binary search », dans \emph{Proceedings of SPIE}, vol. 1666, 1992, p. 96--108, doi : 10.1117/12.135959.",
    'fsaccess': r"« The File System Access API: simplifying access to local files », \emph{Chrome for Developers}. " + web('https://developer.chrome.com/docs/capabilities/web-apis/file-system-access'),
    'sha': r"National Institute of Standards and Technology, « Secure Hash Standard (SHS) », FIPS PUB 180-4, août 2015, doi : 10.6028/NIST.FIPS.180-4.",
}

principal = open(os.path.join(R, 'rapport.tex'), encoding='utf-8').read()
ordre = [m for m in re.findall(r'\\input\{(chapitres/[^}]+)\}', principal)]
textes = {f: open(os.path.join(R, f + '.tex'), encoding='utf-8').read() for f in ordre}
tout = '\n'.join(textes.values())
defauts = []

# ---- bibliographie, dans l'ordre de première citation
cites = []
for m in re.findall(r'\\cite\{([^}]+)\}', tout):
    for k in m.split(','):
        if k.strip() not in cites:
            cites.append(k.strip())
defauts += [f'référence inconnue : {k}' for k in cites if k not in SOURCES]
defauts += [f'source jamais citée : {k}' for k in SOURCES if k not in cites]
with open(os.path.join(R, 'bibliographie.tex'), 'w', encoding='utf-8', newline='\n') as f:
    f.write('% Fichier produit par scripts/verifier.py : modifier SOURCES dans ce script, pas ici.\n')
    f.write('\\renewcommand{\\bibname}{Bibliographie}\n\\begin{thebibliography}{99}\n\\addcontentsline{toc}{chapter}{Bibliographie}\n\\setlength{\\itemsep}{0.15em}\\raggedright\\small\\setstretch{1.05}\n')
    for k in cites:
        f.write(f'\\bibitem{{{k}}} {SOURCES.get(k, "??")}\n')
    f.write('\\end{thebibliography}\n')

# ---- étiquettes, figures, tableaux
etiquettes = re.findall(r'\\label\{([^}]+)\}', tout)
figs = re.findall(r'\\fig(?:\[[^\]]*\])?\{([^}]+)\}\{((?:[^{}]|\{[^{}]*\})*)\}\{([^}]+)\}', tout)
etiquettes += ['fig:' + e for _, _, e in figs]
refs = set(re.findall(r'\\(?:eq)?ref\{([^}]+)\}', tout))
defauts += [f'étiquette absente : {r}' for r in refs if r not in etiquettes]
defauts += [f'étiquette en double : {e}' for e in set(etiquettes) if etiquettes.count(e) > 1]
defauts += [f'jamais annoncé dans le texte : {e}' for e in etiquettes if e.split(':')[0] in ('fig', 'tab') and e not in refs]
for f, _, _ in figs:
    noms = [f] if '.' in f else [f + '.pdf', f + '.png']
    if not any(os.path.exists(os.path.join(R, 'figures', n)) for n in noms):
        defauts.append(f'figure manquante : {f}')
for f in re.findall(r'\\imageouvide\{[^}]*\}\{([^}]+)\}', tout):
    if not os.path.exists(os.path.join(R, 'figures', f)):
        print('  capture Proteus attendue : figures/' + f)

# ---- syntaxe, fichier par fichier
for nom, s in list(textes.items()) + [('preambule', open(os.path.join(R, 'preambule.tex'), encoding='utf-8').read()), ('bibliographie', open(os.path.join(R, 'bibliographie.tex'), encoding='utf-8').read())]:
    s = re.sub(r'\\begin\{code(?:annexe)?\}.*?\\end\{code(?:annexe)?\}', '', s, flags=re.S)
    s = re.sub(r'(?<!\\)%.*', '', s)
    brut = re.sub(r'\\[{}]', '', s)
    if brut.count('{') != brut.count('}'):
        defauts.append(f'{nom} : accolades {brut.count("{")} / {brut.count("}")}')
    if nom == 'preambule':
        continue
    pile = []
    for a, e in re.findall(r'\\(begin|end)\{([^}]+)\}', s):
        if a == 'begin':
            pile.append(e)
        elif not pile or pile.pop() != e:
            defauts.append(f'{nom} : environnement {e} mal fermé')
    defauts += [f'{nom} : environnement {e} jamais fermé' for e in pile]
    for n, l in enumerate(s.split('\n'), 1):
        l2 = re.sub(r'\\(?:label|ref|eqref|cite|fig|includegraphics|input|url|imageouvide)(?:\[[^\]]*\])?\{[^}]*\}(?:\{[^}]*\})?', '', l)
        l2 = re.sub(r'\$[^$]*\$', '', l2)
        if re.search(r'(?<!\\)#', l2) or (re.search(r'(?<!\\)_', l2) and not re.search(r'\\(?:underbrace|sum|text)|\{[a-z_]+\}|^\s*[\w\\\\]*\s*=|_i|Q_n|\)_2', l2)):
            defauts.append(f'{nom} : caractère à protéger, « {l.strip()[:70]} »')
    for env in re.findall(r'\\begin\{tabular(?:x)?\}(?:\{\\linewidth\})?\{(.*?)\}\n(.*?)\\end\{tabular', s, re.S):
        col = len(re.sub(r'[PC]\{[^}]*\}', 'c', re.sub(r'@\{[^{}]*(?:\{[^}]*\})?[^{}]*\}', '', env[0])).strip())
        for l in re.split(r'\\\\(?:\[[^\]]*\])?', env[1]):
            l = re.sub(r'\\(?:toprule|midrule|bottomrule)', '', l).strip()
            if l and len(re.findall(r'(?<!\\)&', l)) + 1 != col:
                defauts.append(f'{nom} : {len(re.findall(r"(?<!\\)&", l)) + 1} cellules pour {col} colonnes, « {l[:60]} »')

mots = len(re.findall(r"[A-Za-zÀ-ÿ']{2,}", re.sub(r'\\[a-zA-Z]+', ' ', tout)))
print(f'{len(cites)} sources citées, {len(figs)} figures, {len(re.findall(r"tab:", " ".join(etiquettes)))} tableaux, environ {mots} mots')
print('\n'.join('- ' + d for d in defauts) if defauts else 'Aucun défaut.')
sys.exit(1 if defauts else 0)
