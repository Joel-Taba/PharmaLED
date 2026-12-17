/* Extrait de l'application (src/core.js) les images, octets et analyses montrés dans le rapport.
 * Lancement : node rapport/scripts/donnees.js  ->  rapport/figures/donnees.json */
'use strict';
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', '..');
const P = require(path.join(R, 'src', 'core.js')), D = require(path.join(R, 'src', 'defauts.json'));
const S = P.REGLAGES_DEFAUT, hex = g => P.versHex(g);
const pictos = P.pictogrammesDe(D).map(p => ({ nom: p.nom, categorie: p.categorie, hex: hex(p.grille) }));
const croix = P.depuisHex(pictos[0].hex), g = n => P.depuisHex(pictos.find(p => p.nom === n).hex);
const scenarios = {};
for (const sc of P.scenariosExemples(D)) scenarios[sc.nom] = P.deroulerScenario(sc).images.map(hex);
const effets = {};
const E = (cle, motif, effet, n, p) => { effets[cle] = P.imagesEffet(motif, effet, n, p).map(hex); };
E('Apparition', croix, 'apparition', 32); E('Spirale', croix, 'spirale', 64); E('Rideau', croix, 'rideau', 32);
E('Pluie', croix, 'pluie', 64); E('Rotation', croix, 'rotation', 64, { mode: 'continu', tours: 1 });
E('Zoom', croix, 'zoom', 32); E('Dissolution', croix, 'dissolution', 48); E('Rassemblement', croix, 'rassemblement', 48);
E('Retournement', croix, 'retourner', 32, { sens: 'horizontal', verso: { nom: 'Lune', grille: hex(g('Lune')) } });
E('Feu d\'artifice', croix, 'feuArtifice', 64); E('Averse', croix, 'averse', 64); E('ADN', croix, 'adn', 80); E('Cube', croix, 'cube', 64);
effets['Métamorphose'] = P.imagesSortie(croix, 'metamorphose', 48, { verso: { nom: 'Lune', grille: hex(g('Lune')) } }).map(hex);
const volumes = {};
for (const forme of ['cube', 'prisme', 'pave', 'cylindre', 'soi'])
  volumes[forme] = P.deplier(P.etapesTexte('PHARMACIE', 'normal', 'volume', 'normale', null, { forme, sens: 'gauche' }).etapes || P.etapesTexte('PHARMACIE', 'normal', 'volume', 'normale', null, { forme, sens: 'gauche' })).map(hex);
/* image d'essai : gélule de deux couleurs, inclinée, sur fond clair avec ombre */
const w = 240, h = 200, px = new Uint8ClampedArray(w * h * 4);
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  const forme = (cx, cy) => { const a = -0.6, u = (x - cx) * Math.cos(a) + (y - cy) * Math.sin(a), v = -(x - cx) * Math.sin(a) + (y - cy) * Math.cos(a); const m = Math.max(0, Math.abs(u) - 48); return Math.hypot(m, v) < 33 ? u : null; };
  let c = [243, 241, 235]; if (forme(128, 110) !== null) c = [214, 212, 206];
  const u = forme(118, 98); if (u !== null) c = Math.abs(u) < 3 ? [250, 250, 250] : u < 0 ? [24, 140, 72] : [32, 92, 60];
  px.set([...c, 255], (y * w + x) * 4);
}
const image = { w, h, data: px }, analyses = {};
for (const [nom, mode] of [['Automatique', 'auto'], ['Silhouette pleine', 'silhouette'], ['Contours', 'contour'], ['Photo', 'lumiere']]) {
  const r = P.analyserImage(image, { mode }); analyses[nom] = { hex: hex(r.grille), leds: r.leds, fidelite: r.fidelite || null };
  if (mode === 'auto') analyses.masque = Buffer.from(r.masque).toString('base64');
}
const ref = P.deroulerScenario(P.scenariosExemples(D).find(s => s.nom === 'Croix de référence')).images;
const bin = P.construireFichierUnique(ref, S);
const out = { pictos, scenarios, effets, volumes, analyses, image: { w, h, rgba: Buffer.from(px).toString('base64') },
  orientation: hex(P.imageTestOrientation ? P.imageTestOrientation() : P.decoderFichierUnique(P.fichierTestOrientation(S), 0, S)),
  compteur122: hex(P.decoderFichierUnique(P.fichierTestCompteur(S), 122, S)),
  octets14: [0, 1, 2, 3].map(z => Array.from({ length: 8 }, (_, l) => bin[P.adresse(z, 14, l)])),
  longueurs: P.scenariosExemples(D).map(s => [s.nom, P.deroulerScenario(s).longueur, s.scenes.length, s.description]),
  calque: ['Pharmacie de garde', 'Ambulance'].map(n => n) };
fs.writeFileSync(path.join(__dirname, '..', 'figures', 'donnees.json'), JSON.stringify(out));
console.log('images', Object.entries(scenarios).map(([k, v]) => k + ' ' + v.length).join(', '));
console.log('effets', Object.entries(effets).map(([k, v]) => k + ' ' + v.length).join(', '));
console.log('volumes', Object.entries(volumes).map(([k, v]) => k + ' ' + v.length).join(', '));
console.log(Object.entries(analyses).map(([k, v]) => k + ' ' + (v.leds || '')  + ' ' + (v.fidelite || '')).join(', '));
console.log(out.octets14.map(z => z.map(o => o.toString(16)).join(' ')).join(' | '), 'octets allumés 902:', 14 * 64 + 6);
