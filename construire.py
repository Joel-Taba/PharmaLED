#!/usr/bin/env python3
"""Assemble PharmaLED Studio en un seul fichier HTML autonome (hors ligne).

Usage : python construire.py   (python3 sous Linux / macOS)
Les emplacements /*STYLE*/, /*CORE*/, /*DEFAUTS*/ et /*APP*/ de src/index.html sont remplacés
par le contenu des fichiers correspondants. Le fichier produit est en fins de ligne CRLF,
comme le reste du dépôt, quelle que soit la plateforme.
"""
import json
import os

ici = os.path.dirname(os.path.abspath(__file__))


def src(nom):
    with open(os.path.join(ici, 'src', nom), encoding='utf-8') as f:   # lecture : CRLF -> \n
        return f.read()


page = src('index.html')
defauts = json.dumps(json.loads(src('defauts.json')), separators=(',', ':'))
for cle, val in (('/*STYLE*/', src('style.css')), ('/*CORE*/', src('core.js')),
                 ('/*DEFAUTS*/', defauts), ('/*APP*/', src('app.js'))):
    assert page.count(cle) == 1, cle
    page = page.replace(cle, val)
assert '</script' not in src('core.js') + src('app.js'), 'un script ne doit pas contenir </script'
sortie = os.path.join(ici, 'PharmaLED_Studio.html')
with open(sortie, 'w', encoding='utf-8', newline='\r\n') as f:   # écriture : \n -> CRLF
    f.write(page)
print(sortie, len(page.encode()), 'octets')
