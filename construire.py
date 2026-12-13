#!/usr/bin/env python3
"""Assemble PharmaLED Studio en un seul fichier HTML autonome (hors ligne)."""
import json, os
ici = os.path.dirname(os.path.abspath(__file__))
src = lambda n: open(os.path.join(ici, 'src', n), encoding='utf-8').read()
page = src('index.html')
defauts = json.dumps(json.loads(src('defauts.json')), separators=(',', ':'))
for cle, val in (('/*STYLE*/', src('style.css')), ('/*CORE*/', src('core.js')),
                 ('/*DEFAUTS*/', defauts), ('/*APP*/', src('app.js'))):
    assert page.count(cle) == 1, cle
    page = page.replace(cle, lambda _m=None, v=val: v) if False else page.replace(cle, val)
assert '</script' not in src('core.js') + src('app.js')
sortie = os.path.join(ici, 'PharmaLED_Studio.html')
open(sortie, 'w', encoding='utf-8').write(page)
print(sortie, len(page.encode()), 'octets')
