/* Tests du cœur de PharmaLED Studio, sans dépendance.
 * Lancement : node tests/test_coeur.js
 * Code de retour 0 si tout passe, 1 sinon.
 *
 * Référence de non-régression : tests/feu_pharmacie_8192.bin (la croix), validé dans Proteus
 * (orientation le 13/12/2026, cadence le 14/12/2026). Sa séquence d'images est dans
 * tests/croix_reference.json ; elle passe ici par tout le chemin du scénario.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const P = require('../src/core.js');

const ICI = __dirname;
const lire = nom => new Uint8Array(fs.readFileSync(path.join(ICI, nom)));
const json = chemin => JSON.parse(fs.readFileSync(path.join(ICI, chemin), 'utf8'));
let reussis = 0, echecs = 0;
function test(nom, fn) {
  try { fn(); reussis++; console.log('  ok   ' + nom); }
  catch (e) { echecs++; console.log('  ÉCHEC ' + nom + '\n       ' + String(e.message).split('\n').join('\n       ')); }
}
const memesOctets = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;

/* Orientation validée dans Proteus : aucun miroir, colonnes actives à 1. */
const SANS_MIROIR = {
  miroir: { TL: '', TR: '', BL: '', BR: '' },
  flipX: false, flipY: false, transpose: false, colsActiveBas: false,
};
const NB = 256;
const imagesVides = () => Array.from({ length: NB }, () => P.vide());
function grilleAvec(...leds) {               // leds : [ligne, colonne] de l'écran 16×16
  const g = P.vide();
  for (const [r, c] of leds) g[r * P.N + c] = 1;
  return g;
}
function octetsNonNuls(bin) {
  const out = [];
  bin.forEach((v, a) => { if (v) out.push([a, v]); });
  return out;
}
function alea(graine) {                       // générateur pseudo-aléatoire reproductible
  let s = graine >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
/* Le scénario de référence : la séquence de la croix validée, en images personnalisées, bouclée. */
function scenarioCroixReference() {
  const ref = json('croix_reference.json');
  return { nom: 'Croix', scenes: [P.nouvelleScene(P.visuelImages(P.deplierImages(ref.images)))], fin: 'boucler' };
}
const croix = () => P.deroulerScenario(scenarioCroixReference()).images;
const CROIX = P.depuisHex('07e007e007e007e007e0ffffffffffffffffffffffff07e007e007e007e007e0');
const motif = (g = CROIX) => P.visuelMotif(g, 'Croix');

console.log('Fichier unique (feu_pharmacie_8192.bin)');

test('la croix de référence, déroulée par le scénario puis exportée sans miroir, est identique au fichier validé', () => {
  const bin = P.construireFichierUnique(croix(), SANS_MIROIR);
  const ref = lire('feu_pharmacie_8192.bin');
  assert.strictEqual(bin.length, 8192);
  const diff = [];
  for (let a = 0; a < 8192; a++) if (bin[a] !== ref[a]) diff.push(a);
  assert.deepStrictEqual(diff, [], `${diff.length} octet(s) différent(s), premier à l'adresse ${diff[0]}`);
});

test('les réglages par défaut sont l\'orientation validée : ils reproduisent le fichier de référence', () => {
  assert.deepStrictEqual(P.REGLAGES_DEFAUT.miroir, { TL: '', TR: '', BL: '', BR: '' });
  assert.ok(memesOctets(P.construireFichierUnique(croix(), P.REGLAGES_DEFAUT), lire('feu_pharmacie_8192.bin')));
});

test('exemple de la vision : LED (ligne 3, colonne 10) de l\'image 42 -> adresse 2387, bit D2', () => {
  const images = imagesVides();
  images[42] = grilleAvec([3, 10]);
  const bin = P.construireFichierUnique(images, SANS_MIROIR);
  // matrice haut droite = zone 1 ; colonne 10 de l'écran = colonne C3 de la matrice = bit D2
  assert.strictEqual(1 * 2048 + 42 * 8 + 3, 2387);
  assert.deepStrictEqual(octetsNonNuls(bin), [[2387, 0b00000100]]);
});

test('adresse() et table des matrices conformes au projet Proteus', () => {
  assert.strictEqual(P.adresse(1, 42, 3), 2387);
  assert.strictEqual(P.adresse(3, 255, 7), 8191);
  assert.deepStrictEqual(P.MATRICES.map(m => [m.nom, m.zone, m.eprom, m.colonnes]),
    [['TL', 0, 'U7', 'N'], ['TR', 1, 'U2', 'M'], ['BL', 2, 'U6', 'P'], ['BR', 3, 'U8', 'O']]);
});

test('les 4 coins de l\'écran tombent dans la bonne zone, sur la bonne ligne et le bon bit', () => {
  const cas = [
    [[0, 0], 0 * 2048 + 0, 1 << 0],    // haut gauche (U7), ligne 0, D0
    [[0, 15], 1 * 2048 + 0, 1 << 7],   // haut droite (U2), ligne 0, D7
    [[15, 0], 2 * 2048 + 7, 1 << 0],   // bas gauche (U6), ligne 7, D0
    [[15, 15], 3 * 2048 + 7, 1 << 7],  // bas droite (U8), ligne 7, D7
  ];
  for (const [led, adr, octet] of cas) {
    const images = imagesVides();
    images[0] = grilleAvec(led);
    assert.deepStrictEqual(octetsNonNuls(P.construireFichierUnique(images, SANS_MIROIR)), [[adr, octet]], `LED ${led}`);
  }
});

test('aller-retour : 256 images aléatoires encodées puis relues à l\'identique', () => {
  const r = alea(2026);
  const images = Array.from({ length: NB }, () => Uint8Array.from({ length: 256 }, () => (r() < 0.4 ? 1 : 0)));
  const bin = P.construireFichierUnique(images, SANS_MIROIR);
  assert.strictEqual(P.verifierFichierUnique(bin, images, SANS_MIROIR), 0);
  for (const k of [0, 1, 127, 255]) assert.ok(P.egal(P.decoderFichierUnique(bin, k, SANS_MIROIR), images[k]), `image ${k}`);
});

test('la vérification détecte un octet modifié', () => {
  const images = croix();
  const bin = P.construireFichierUnique(images, SANS_MIROIR);
  bin[2048 + 5 * 8 + 3] ^= 0x10;
  assert.strictEqual(P.verifierFichierUnique(bin, images, SANS_MIROIR), 1);
});

test('cadence : 64 horloges à 1000 Hz = 64 ms par image, 256 images = 16,384 s', () => {
  assert.strictEqual(P.DUREE_IMAGE_MS, 64);
  assert.strictEqual(P.IMAGES_MAX, 256);
  assert.strictEqual(P.BUDGET_MS, 16384);
  assert.strictEqual(P.IMAGES_MAX * P.HORLOGES_PAR_IMAGE, 16384);   // 16384 horloges par cycle complet
});

console.log('Fichiers de test pour Proteus');

for (const [nom, fabrique] of [['test_orientation_8192.bin', P.fichierTestOrientation], ['test_compteur_8192.bin', P.fichierTestCompteur]]) {
  test(`${nom} est régénéré à l'identique`, () => assert.ok(memesOctets(fabrique(SANS_MIROIR), lire(nom))));
}

console.log('Durées et effets');

test('conversions : secondes <-> images de 64 ms', () => {
  assert.strictEqual(P.imagesDepuisSecondes(1.5), 23);        // 1500 / 64 = 23,4
  assert.strictEqual(P.imagesDepuisSecondes(0), 1);           // jamais moins d'une image
  assert.strictEqual(P.formaterSecondes(48), '3,07 s');
  assert.strictEqual(P.formaterSecondes(256), '16,38 s');
});

test('chaque effet produit exactement la durée demandée, à toutes les durées utiles', () => {
  for (const effet of Object.keys(P.EFFETS)) {
    const mini = P.minimumEffet(effet);
    for (const n of [mini, P.defautEffet(effet), 200]) {
      const imgs = P.imagesEffet(CROIX, effet, n);
      assert.strictEqual(imgs.length, n, `${effet} sur ${n} images`);
      assert.ok(imgs.every(g => g instanceof Uint8Array && g.length === 256), `${effet} : grilles invalides`);
    }
  }
});

test('effets : fixe, apparition, tracé finissent sur le motif ; disparition finit éteinte', () => {
  for (const effet of ['fixe', 'apparition', 'trace', 'construction', 'contour', 'balayage', 'eclosion']) {
    const imgs = P.imagesEffet(CROIX, effet, 40);
    assert.ok(P.egal(imgs[imgs.length - 1], CROIX), `${effet} : la dernière image doit être le motif`);
  }
  const app = P.imagesEffet(CROIX, 'apparition', 40);
  assert.ok(P.compte(app[0]) < P.compte(CROIX), 'apparition : commence incomplète');
  const dis = P.imagesEffet(CROIX, 'disparition', 40);
  assert.ok(P.egal(dis[0], CROIX) && P.compte(dis[39]) === 0, 'disparition : du motif à l\'écran éteint');
});

test('clignotement × 3 sur 48 images : 6 demi-périodes de 8, éteint d\'abord, allumé à la fin', () => {
  const imgs = P.imagesEffet(CROIX, 'clignotement', 48, { fois: 3 });
  const etats = imgs.map(g => (P.compte(g) ? 1 : 0)).join('');
  assert.strictEqual(etats, '000000001111111100000000111111110000000011111111');
  assert.strictEqual(P.minimumEffet('clignotement', { fois: 3 }), 6);
  assert.strictEqual(P.formaterSecondes(48), '3,07 s');
});

test('texte : « PHARMACIE » en défilement = 70 positions ; lente / normale / rapide = 3 / 2 / 1 image par colonne', () => {
  const duree = v => P.dureeScene(P.nouvelleScene(P.visuelTexte('PHARMACIE'), 'defilement', { vitesse: v }));
  assert.strictEqual(duree('normale'), 140);
  assert.strictEqual(P.formaterSecondes(140), '8,96 s');      // vision : ≈ 9 s
  assert.strictEqual(duree('lente'), 210);
  assert.strictEqual(duree('rapide'), 70);
});

test('texte lettre par lettre : (images par lettre + 1) par lettre, une demi-durée par espace', () => {
  const s = P.nouvelleScene(P.visuelTexte('AB C'), 'lettres', { vitesse: 'normale' });
  assert.strictEqual(P.dureeScene(s), 3 * (16 + 1) + 8);
  assert.strictEqual(P.imagesDeScene(s).length, P.dureeScene(s));
  const r = P.etapesTexte('A~B', 'normal', 'lettres', 'rapide');
  assert.deepStrictEqual(r.inconnus, ['~']);
});

console.log('Scénario et budget');

const sceneMotif = (images, effet = 'fixe') => P.nouvelleScene(motif(), effet, { images });
const scenario = (scenes, fin = 'boucler') => ({ nom: 'Essai', scenes, fin });

test('déroulé : boucler, garder la dernière image, écran noir ; scénario vide = écran noir', () => {
  const sc = scenario([P.nouvelleScene(motif(), 'apparition', { images: 100 })]);
  const boucle = P.deroulerScenario(sc), tenir = P.deroulerScenario({ ...sc, fin: 'tenir' }), noir = P.deroulerScenario({ ...sc, fin: 'noir' });
  for (const d of [boucle, tenir, noir]) assert.strictEqual(d.images.length, 256);
  assert.ok(P.egal(boucle.images[100], boucle.images[0]) && boucle.bouclageCoupe, 'boucler : reprend au début, coupé à 256');
  assert.ok(P.egal(tenir.images[255], CROIX) && !tenir.bouclageCoupe, 'tenir : dernière image');
  assert.strictEqual(P.compte(noir.images[200]), 0);
  const vide = P.deroulerScenario(scenario([]));
  assert.ok(vide.images.every(g => P.compte(g) === 0) && vide.longueur === 0);
});

test('fin du scénario : phrase exacte pour 161 images (10,30 s), selon les 5 choix', () => {
  const sc = fin => scenario([sceneMotif(161, 'apparition')], fin);
  assert.strictEqual(P.decrireFin(sc('tenir')).texte, '6,08 s restantes : la dernière image reste affichée.');
  assert.strictEqual(P.decrireFin(sc('noir')).texte, '6,08 s restantes : l\'écran reste noir jusqu\'à la reprise.');
  const boucle = P.decrireFin(sc('boucler'));
  assert.ok(boucle.texte.startsWith('Boucler : la 2e lecture sera coupée après 6,08 s.') && boucle.niveau === 'attention' && boucle.proposerAjuster, boucle.texte);
  assert.strictEqual(P.decrireFin(sc('etirer')).texte, 'Étirer : les scènes de motif sont allongées, 10,30 s → 16,38 s, sans image de remplissage.');
  assert.strictEqual(P.decrireFin(sc('ajuster')).texte, 'Ajuster pour boucler : 10,30 s → 8,19 s (128 images), rejoué 2 fois sans coupure.');
  assert.ok(!P.decrireFin(scenario([sceneMotif(128)], 'boucler')).proposerAjuster, '128 divise 256 : pas d\'avertissement');
});

test('fin « Ajuster pour boucler » vers 256 images : « remplit le cycle », jamais « rejoué 1 fois »', () => {
  assert.strictEqual(P.decrireFin(scenario([sceneMotif(192, 'apparition')], 'ajuster')).texte, 'Ajuster pour boucler : 12,29 s → 16,38 s (256 images) : remplit le cycle, sans coupure.');
  assert.strictEqual(P.decrireFin(scenario([sceneMotif(256)], 'ajuster')).texte, 'Le scénario remplit déjà les 16,38 s : rien à ajuster.');
  for (const L of [100, 192, 200, 256, 300]) for (const fin of ['ajuster', 'boucler', 'etirer']) {
    const sc = scenario([sceneMotif(L, 'apparition')], fin);
    assert.ok(!/1 fois/.test(P.decrireFin(sc).texte) && !/1 fois/.test(P.decrireBudget(sc).texte), `${L} ${fin} : ${P.decrireFin(sc).texte} / ${P.decrireBudget(sc).texte}`);
  }
});

test('fin « Étirer » : 256 images d\'animation, sans remplissage ; durées choisies conservées', () => {
  const sc = scenario([sceneMotif(100, 'apparition'), sceneMotif(61)], 'etirer');
  const d = P.deroulerScenario(sc);
  assert.strictEqual(d.longueur, 256);
  assert.ok(!d.bouclageCoupe && !d.finImpossible);
  assert.deepStrictEqual(sc.scenes.map(s => s.images), [100, 61], 'le scénario de l\'utilisateur n\'est pas modifié');
  assert.strictEqual(P.longueurScenario(d.effectif), 256);
});

test('fin « Ajuster pour boucler » : 128 ou 256 images, la plus proche ; impossible -> dernière image tenue', () => {
  const d161 = P.deroulerScenario(scenario([sceneMotif(161)], 'ajuster'));
  assert.ok(d161.longueur === 128 && d161.fin === 'boucler' && P.egal(d161.images[128], d161.images[0]));
  assert.strictEqual(P.deroulerScenario(scenario([sceneMotif(200)], 'ajuster')).longueur, 256);
  assert.strictEqual(P.deroulerScenario(scenario([sceneMotif(192)], 'ajuster')).longueur, 256, 'égalité : la plus longue');
  const fixe = scenario([P.nouvelleScene(P.visuelImages(Array.from({ length: 100 }, () => CROIX)))], 'ajuster');
  const d = P.deroulerScenario(fixe);
  assert.ok(d.finImpossible && d.fin === 'tenir' && d.longueur === 100);
  assert.strictEqual(P.decrireFin(fixe).niveau, 'attention');
});

test('déroulé : un scénario trop long est coupé à 256 images et signalé', () => {
  const d = P.deroulerScenario(scenario([sceneMotif(200), sceneMotif(100)]));
  assert.strictEqual(d.longueur, 300);
  assert.ok(d.depasse && d.images.length === 256);
});

test('description des déroulés pour les messages (« 128 images répétées 2 fois (8,19 s) »…)', () => {
  const decrire = (scenes, fin) => P.decrireDeroule(P.deroulerScenario(scenario(scenes, fin)));
  assert.strictEqual(P.decrireDeroule(P.deroulerScenario(scenarioCroixReference())), '128 images répétées 2 fois (8,19 s)');
  assert.strictEqual(decrire([sceneMotif(256)]), '256 images (16,38 s)');
  assert.strictEqual(decrire([sceneMotif(200)]), '200 images (12,80 s), répétées avec une coupure au bouclage');
  assert.strictEqual(decrire([sceneMotif(200)], 'tenir'), '200 images (12,80 s), puis la dernière image est tenue');
  assert.strictEqual(decrire([sceneMotif(200)], 'noir'), '200 images (12,80 s), puis écran noir');
  assert.strictEqual(decrire([sceneMotif(300)]), '300 images (19,20 s), coupées à 256 (16,38 s)');
  assert.strictEqual(decrire([]), 'aucune image (écran noir)');
});

test('budget : vert jusqu\'à 90 %, orange au-delà, vert « plein » à 256, rouge au-delà', () => {
  assert.strictEqual(P.budget(scenario([sceneMotif(230)])).etat, 'ok');
  assert.strictEqual(P.budget(scenario([sceneMotif(231)])).etat, 'attention');
  assert.strictEqual(P.budget(scenario([sceneMotif(255)])).etat, 'attention');
  assert.strictEqual(P.budget(scenario([sceneMotif(256)])).etat, 'plein');
  assert.strictEqual(P.budget(scenario([sceneMotif(257)])).etat, 'depasse');
  assert.strictEqual(P.budget(scenario([sceneMotif(163)])).texte, '10,43 s / 16,38 s (163 / 256 images)');
});

test('texte du budget selon la fin choisie (161 images) et partie coupée au-delà de 256', () => {
  const sc = fin => scenario([sceneMotif(161, 'apparition')], fin);
  assert.strictEqual(P.decrireBudget(sc('ajuster')).texte, '8,19 s (128 images) jouées 2 fois = 16,38 s');
  assert.strictEqual(P.decrireBudget(sc('boucler')).texte, '10,30 s (161 images), puis rejoué, coupé après 6,08 s');
  assert.strictEqual(P.decrireBudget(sc('tenir')).texte, '10,30 s (161 images), puis 6,08 s de remplissage : dernière image tenue (hachuré)');
  assert.strictEqual(P.decrireBudget(sc('noir')).texte, '10,30 s (161 images), puis 6,08 s de remplissage : écran noir (hachuré)');
  assert.strictEqual(P.decrireBudget(sc('etirer')).texte, '10,30 s (161 images) étirées à 16,38 s (256 images) : plein');
  assert.strictEqual(P.decrireBudget(scenario([sceneMotif(64)])).texte, '4,10 s (64 images) jouées 4 fois = 16,38 s');
  const plein = P.decrireBudget(scenario([sceneMotif(256)]));
  assert.ok(plein.etat === 'plein' && plein.texte === '16,38 s (256 images) : plein', plein.texte);
  const trop = P.decrireBudget(scenario([sceneMotif(200), sceneMotif(300), sceneMotif(236)], 'tenir'));
  assert.ok(trop.etat === 'depasse' && trop.coupees === 480, `${trop.coupees}`);
  assert.deepStrictEqual(trop.scenesCoupees, [2, 3]);
  assert.strictEqual(P.listeScenes(trop.scenesCoupees), 'scènes 2 et 3');
  assert.strictEqual(P.listeScenes([3]), 'scène 3');
  assert.strictEqual(P.listeScenes([2, 3, 4]), 'scènes 2, 3 et 4');
});

test('répartition : somme exacte, minimums respectés, proportions gardées ; null si impossible', () => {
  const r = P.repartir([100, 200, 100], [1, 1, 50], 256);
  assert.strictEqual(r.reduce((a, b) => a + b, 0), 256);
  assert.ok(r[2] >= 50 && Math.abs(r[1] - 2 * r[0]) <= 2, `proportions : ${r}`);
  assert.strictEqual(P.repartir([10, 10], [100, 100], 150), null);
});

test('« Ajuster au budget » : 400 images de motifs ramenées à 256 exactement, minimums respectés', () => {
  const sc = scenario([P.nouvelleScene(motif(), 'clignotement', { images: 96, parametres: { fois: 3 } }), sceneMotif(200), sceneMotif(104, 'apparition')]);
  const r = P.ajusterAuBudget(sc);
  assert.ok(r.ok && r.change, r.message);
  assert.strictEqual(P.longueurScenario(r.scenario), 256);
  assert.ok(r.scenario.scenes.every(s => s.images >= P.minimumScene(s)));
  assert.strictEqual(P.longueurScenario(sc), 400, 'le scénario d\'origine n\'est pas modifié');
});

test('« Ajuster au budget » : un texte garde sa durée ; impossible -> message clair', () => {
  const texte = P.nouvelleScene(P.visuelTexte('PHARMACIE DE GARDE'), 'defilement', { vitesse: 'normale' });   // 240 images
  const r = P.ajusterAuBudget(scenario([texte, sceneMotif(100)]));
  assert.ok(r.ok && P.longueurScenario(r.scenario) === 256);
  assert.strictEqual(r.scenario.scenes[0].images, 240);
  const lent = P.nouvelleScene(P.visuelTexte('PHARMACIE DE GARDE'), 'defilement', { vitesse: 'lente' });       // 360 images
  const imp = P.ajusterAuBudget(scenario([lent, sceneMotif(50)]));
  assert.ok(!imp.ok && /Impossible/.test(imp.message) && /accélérez un texte/.test(imp.message), imp.message);
  const deja = P.ajusterAuBudget(scenario([sceneMotif(100)]));
  assert.ok(deja.ok && !deja.change);
});

test('bouclage : propose la durée la plus proche qui divise 256, avec un message', () => {
  const prop = L => P.proposerBouclage(scenario([sceneMotif(L)]));
  const p200 = prop(200);
  assert.strictEqual(p200.cible, 256);
  assert.strictEqual(P.longueurScenario(p200.scenario), 256);
  assert.ok(/200 images/.test(p200.message) && /256 images/.test(p200.message), p200.message);
  assert.strictEqual(prop(100).cible, 128);
  assert.strictEqual(prop(48).cible, 64);                      // égalité 32 / 64 : la plus longue
  assert.strictEqual(prop(128), null);                         // 128 divise 256 : rien à faire
  assert.strictEqual(P.proposerBouclage(scenario([sceneMotif(200)], 'tenir')), null);
  const fixe = P.proposerBouclage(scenario([P.nouvelleScene(P.visuelImages(Array.from({ length: 100 }, P.vide)))]));
  assert.ok(!fixe.ok && fixe.cible === null && /Garder la dernière image/.test(fixe.message), fixe.message);
});

console.log('Fichiers et projets');

test('ouvrir le fichier de référence : une scène de 128 images en boucle, qui réexporte le même fichier', () => {
  const sc = P.scenarioDepuisFichier(lire('feu_pharmacie_8192.bin'), SANS_MIROIR);
  assert.strictEqual(sc.scenes.length, 1);
  assert.strictEqual(P.dureeScene(sc.scenes[0]), 128);
  assert.ok(memesOctets(P.construireFichierUnique(P.deroulerScenario(sc).images, SANS_MIROIR), lire('feu_pharmacie_8192.bin')));
  assert.strictEqual(P.dureeScene(P.scenarioDepuisFichier(lire('test_compteur_8192.bin'), SANS_MIROIR).scenes[0]), 256);
  assert.throws(() => P.scenarioDepuisFichier(new Uint8Array(100), SANS_MIROIR), /8192/);
});

test('projet : enregistré puis rouvert, le scénario donne exactement les mêmes 256 images', () => {
  const sc = scenario([P.nouvelleScene(motif(), 'clignotement', { images: 30, parametres: { fois: 2 } }),
    P.nouvelleScene(P.visuelTexte('ÉTÉ ♥', 'gras'), 'lettres', { vitesse: 'rapide' }),
    P.nouvelleScene(P.visuelImages(croix().slice(0, 20), 'Retouche'))], 'tenir');
  const obj = JSON.parse(JSON.stringify(P.serialiserProjet(sc, SANS_MIROIR)));
  assert.strictEqual(obj.format, 'pharmaled-3');
  const r = P.chargerProjet(obj);
  assert.ok(!r.orientationIgnoree);
  const a = P.deroulerScenario(sc).images, b = P.deroulerScenario(r.scenario).images;
  assert.ok(a.every((g, i) => P.egal(g, b[i])));
  assert.strictEqual(r.scenario.fin, 'tenir');
});

test('projet de l\'ancien format : première animation reprise, orientation non validée ignorée', () => {
  const ref = json('croix_reference.json');
  const ancien = { format: 'pharmaled-1', reglages: { miroir: { TL: 'xy', TR: 'y', BL: 'x', BR: '' }, remplissage: 'auto' },
    banques: [{ nom: 'Croix', frames: ref.images }, { nom: 'Autre', frames: [] }] };
  const r = P.chargerProjet(ancien);
  assert.ok(r.orientationIgnoree);
  assert.deepStrictEqual(r.reglages.miroir, { TL: '', TR: '', BL: '', BR: '' });
  assert.strictEqual(r.avertissements.length, 1);
  assert.ok(memesOctets(P.construireFichierUnique(P.deroulerScenario(r.scenario).images, r.reglages), lire('feu_pharmacie_8192.bin')));
  const valide = P.chargerProjet({ ...P.serialiserProjet(scenario([]), { ...SANS_MIROIR, miroir: { TL: 'x', TR: '', BL: '', BR: '' } }) });
  assert.strictEqual(valide.reglages.miroir.TL, 'x', 'un projet postérieur à la validation garde ses réglages');
  assert.throws(() => P.chargerProjet({ format: 'autre' }), /non reconnu/);
});

test('scénarios d\'exemple : tous valides, dans le budget, sans coupure au bouclage ; la croix de référence redonne le fichier validé', () => {
  const ex = P.scenariosExemples(JSON.parse(fs.readFileSync(path.join(ICI, '..', 'src', 'defauts.json'), 'utf8')));
  assert.deepStrictEqual(ex.map(e => e.nom), ['Croix de pharmacie', 'Pharmacie de garde', 'Ouvert 24h/24', 'Nuit', 'Démonstration', 'Texte puis croix', 'Serpent et bâton', 'Croix et texte', 'Croix de référence', 'Mire de calibration',
    'La croix voyageuse', 'Ambulance', 'Battement de cœur', 'Recto verso', 'Volume', 'Magie', 'Santé', 'Espace 3D', 'Gélule gloutonne']);
  for (const e of ex) {
    const d = P.deroulerScenario(e);
    assert.ok(!d.depasse && !d.bouclageCoupe, e.nom);
    assert.strictEqual(P.verifierFichierUnique(P.construireFichierUnique(d.images, P.REGLAGES_DEFAUT), d.images, P.REGLAGES_DEFAUT), 0, e.nom);
  }
  const reference = ex.find(e => e.nom === 'Croix de référence');
  assert.ok(memesOctets(P.construireFichierUnique(P.deroulerScenario(reference).images, P.REGLAGES_DEFAUT), lire('feu_pharmacie_8192.bin')));
});

console.log('Rotation, retournement, entrée et sortie (C3b)');

const ASYM = grilleAvec([0, 0], [0, 1], [0, 2], [1, 0], [2, 0], [5, 9], [12, 3]);    // motif sans symétrie
test('rotation : 4 quarts de tour redonnent le motif ; la rotation à 90° est exacte', () => {
  let g = ASYM;
  for (let k = 0; k < 4; k++) g = P.tournerQuart(g);
  assert.ok(P.egal(g, ASYM));
  assert.ok(!P.egal(P.tournerQuart(ASYM), ASYM));
  assert.ok(P.egal(P.tournerGrille(ASYM, 90), P.tournerQuart(ASYM)) && P.egal(P.tournerGrille(ASYM, 360), ASYM));
  const imgs = P.imagesEffet(ASYM, 'rotation', 40, { mode: 'quarts' });
  assert.ok(P.egal(imgs[0], ASYM) && P.egal(imgs[39], ASYM), 'commence et finit sur le motif');
  assert.ok(imgs.some(x => P.egal(x, P.tournerQuart(ASYM))), 'passe par 90°');
});

test('rotation par quarts de la croix : détectée « sans effet visible » ; la rotation continue, elle, se voit', () => {
  assert.ok(P.egal(P.tournerQuart(CROIX), CROIX), 'la croix est symétrique');
  assert.ok(P.sansEffetVisible(CROIX, 'rotation', { mode: 'quarts' }));
  assert.ok(!P.sansEffetVisible(CROIX, 'rotation', { mode: 'continu' }));
  assert.ok(!P.sansEffetVisible(ASYM, 'rotation', { mode: 'quarts' }));
});

test('retournement : 2 retournements redonnent le motif ; l\'effet passe par une colonne et par le motif inversé', () => {
  assert.ok(P.egal(P.retournerGrille(P.retournerGrille(ASYM)), ASYM));
  const n = 49, imgs = P.imagesEffet(ASYM, 'retournement', n);
  assert.ok(P.egal(imgs[0], ASYM) && P.egal(imgs[n - 1], ASYM), 'commence et finit sur le motif');
  assert.ok(P.egal(imgs[24], P.retournerGrille(ASYM)), 'au milieu : le motif inversé gauche-droite, en entier');
  const colonnes = g => new Set([...g.keys()].filter(i => g[i]).map(i => i % P.N)).size;
  assert.ok(imgs.some(g => colonnes(g) === 1), 'à son plus mince : une seule colonne');
});

test('rôles : « Disparition » absente des entrées, « Apparition » absente des sorties ; sortie à l\'envers', () => {
  assert.ok(!P.effetsPourRole('entree').includes('disparition') && P.effetsPourRole('entree').includes('apparition'));
  assert.ok(!P.effetsPourRole('sortie').includes('apparition') && !P.effetsPourRole('sortie').includes('fixe') && P.effetsPourRole('sortie').includes('disparition'));
  const e = P.imagesEffet(CROIX, 'eclosion', 20), s = P.imagesSortie(CROIX, 'eclosion', 20);
  assert.ok(s.every((g, k) => P.egal(g, e[19 - k])), 'éclosion en sortie = éclosion jouée à l\'envers');
  assert.ok(P.imagesSortie(CROIX, 'clignotement', 12).every((g, k) => P.egal(g, P.imagesEffet(CROIX, 'clignotement', 12)[k])), 'clignotement : tel quel');
  assert.throws(() => P.imagesSortie(CROIX, 'apparition', 10));
});

test('défilement en sortie : seule la partie « sort à gauche », de la place du motif jusqu\'au noir', () => {
  const decale = d => { const f = P.vide(); for (let r = 0; r < 16; r++) for (let k = 0; k + d < 16; k++) f[r * 16 + k] = CROIX[r * 16 + k + d]; return f; };
  for (const n of [16, 33, 64]) {
    const s = P.imagesSortie(CROIX, 'defilement', n);
    assert.strictEqual(s.length, n);
    assert.ok(P.egal(s[0], CROIX) && s[n - 1].every(v => !v), `n = ${n} : part de sa place et finit éteint`);
    let prec = 0;                                   // chaque image : le motif décalé vers la gauche, jamais vers la droite
    s.forEach((g, k) => { const d = [...Array(17).keys()].find(x => x >= prec && P.egal(g, decale(x))); assert.ok(d !== undefined, `n = ${n}, image ${k}`); prec = d; });
  }
});

test('noms courts des cartes : un pour chaque effet, sans parenthèse (« Retournement » pour ses deux modes)', () => {
  const attendus = { fixe: 'Image fixe', apparition: 'Apparition', disparition: 'Disparition', clignotement: 'Clignotement', trace: 'Tracé', defilement: 'Défilement',
    construction: 'Construction', contour: 'Contour', balayage: 'Balayage', eclosion: 'Éclosion', battement: 'Battement', rotation: 'Rotation', retournement: 'Retournement',
    quarts: 'Quarts', dissolution: 'Dissolution', pluie: 'Pluie', spirale: 'Spirale', zoom: 'Zoom', rideau: 'Rideau', negatif: 'Négatif',
    saut: 'Saut', rassemblement: 'Rassemblement', retourner: 'Retournement',
    feuArtifice: 'Feu d\'artifice', tourbillon: 'Tourbillon', metamorphose: 'Métamorphose', baguette: 'Baguette magique', averse: 'Averse', explosion: 'Explosion',
    scintillement: 'Scintillement', remplissage: 'Remplissage', electro: 'Tracé du cœur', adn: 'ADN',
    cube: 'Cube', filDeFer: 'Fil de fer', piece: 'Pièce', globe: 'Globe', hyperespace: 'Hyperespace', horizon: 'Horizon', volets: 'Volets', tunnel: 'Tunnel',
    gloutonne: 'Gélule gloutonne', briques: 'Briques', gelule: 'Gélule', comprime: 'Comprimé', goutte: 'Goutte', radar: 'Radar' };   // les deux modes de la carte « Retournement »
  assert.deepStrictEqual(Object.fromEntries(Object.entries(P.EFFETS).map(([k, e]) => [k, e.court])), attendus);
});

test('carte « Retournement vers un autre visuel » : image fixe puis la sortie existante ; une autre carte la remplace en entier', () => {
  const defauts = JSON.parse(fs.readFileSync(path.join(ICI, '..', 'src', 'defauts.json'), 'utf8'));
  const lune = P.versHex(P.pictogrammesDe(defauts).find(x => x.nom === 'Lune').grille);
  const base = { effet: 'apparition', parametres: {}, sortie: { effet: 'eclosion', parametres: {} } };
  const vers = P.avecEffetChoisi(base, 'entree', 'retourner', { verso: { nom: 'Lune', grille: lune } });
  assert.strictEqual(vers.effet, 'fixe');
  assert.strictEqual(vers.sortie.effet, 'retourner');
  assert.strictEqual(vers.sortie.parametres.verso.nom, 'Lune');
  assert.ok(P.versAutreVisuel(vers));
  assert.strictEqual(P.avecEffetChoisi(vers, 'entree', 'dissolution').sortie, null, 'la carte remplacée emporte sa sortie');
  assert.deepStrictEqual(P.avecEffetChoisi(base, 'entree', 'dissolution').sortie, base.sortie, 'une sortie choisie à part reste');
  const sortie = P.avecEffetChoisi(base, 'sortie', 'retourner', { verso: { nom: 'Lune', grille: lune } });
  assert.strictEqual(sortie.effet, 'apparition');
  assert.strictEqual(sortie.sortie.effet, 'retourner');
  assert.strictEqual(P.avecEffetChoisi(base, 'sortie', null).sortie, null);
  assert.ok(/Sur lui-même/.test(P.AIDE_RETOURNEMENT) && /vers un autre visuel/.test(P.AIDE_RETOURNEMENT) && !/\.\s+\S/.test(P.AIDE_RETOURNEMENT), 'une seule phrase pour les deux modes');
});

test('entrée, tenue, sortie : entrée et sortie à leur défaut, la tenue prend le reste ; minimums respectés', () => {
  const s = P.nouvelleScene(motif(), 'apparition', { images: 100, sortie: { effet: 'eclosion' } });
  assert.deepStrictEqual(P.partiesScene(s), { entree: 32, tenue: 36, sortie: 32 });
  const imgs = P.imagesDeScene(s);
  assert.strictEqual(imgs.length, 100);
  assert.ok(imgs.slice(32, 68).every(g => P.egal(g, CROIX)), 'la tenue montre le motif');
  assert.ok(P.compte(imgs[99]) < P.compte(CROIX), 'la sortie (éclosion à l\'envers) se referme');
  const court = P.nouvelleScene(motif(), 'apparition', { images: 10, sortie: { effet: 'eclosion' } });
  const pc = P.partiesScene(court);
  assert.ok(pc.tenue === 0 && pc.entree + pc.sortie === 10 && pc.entree >= 2 && pc.sortie >= 4, JSON.stringify(pc));
  assert.strictEqual(P.minimumScene(court), 6);
  const sans = P.nouvelleScene(motif(), 'apparition', { images: 40 });
  assert.deepStrictEqual(P.partiesScene(sans), { entree: 40, tenue: 0, sortie: 0 });
  assert.ok(P.imagesDeScene(sans).every((g, k) => P.egal(g, P.imagesEffet(CROIX, 'apparition', 40)[k])), 'sans sortie : comme avant');
});

console.log('Calque (C3b)');

const calque = (o = {}) => P.nouvelleScene(motif(), o.effet || 'fixe', { images: o.images || 32, calque: Object.assign({ texte: 'PHARMACIE' }, o.calque) });
test('calque : durée de la scène = durée du texte ; la scène n\'est plus réglable par « Ajuster au budget »', () => {
  const s = calque();
  assert.strictEqual(P.dureeScene(s), 140);                     // « PHARMACIE », vitesse normale
  assert.strictEqual(P.imagesDeScene(s).length, 140);
  assert.ok(!P.ajustable(s) && P.minimumScene(s) === 140);
  assert.strictEqual(P.economieCalque(s), 140);
  const r = P.ajusterAuBudget(scenario([s, sceneMotif(200)]));
  assert.strictEqual(r.scenario.scenes[0].calque.texte, 'PHARMACIE');
  assert.strictEqual(P.longueurScenario(r.scenario), 256);
});

test('calque « Découpe » : le texte inverse les LED du motif ; « OU » : les deux allumés ; hauteur milieu = lignes 5 à 11', () => {
  const texte = P.imagesCalque({ texte: 'PHARMACIE', police: 'petit', hauteur: 'milieu', vitesse: 'normale' });
  const lignes = new Set(); texte.forEach(g => g.forEach((v, i) => { if (v) lignes.add(Math.floor(i / P.N)); }));
  assert.deepStrictEqual([...lignes].sort((a, b) => a - b), [5, 6, 7, 8, 9, 10, 11]);
  const dec = P.imagesDeScene(calque()), ou = P.imagesDeScene(calque({ calque: { mode: 'ou' } }));
  for (const k of [40, 70, 100]) {
    assert.ok(dec[k].every((v, i) => v === (CROIX[i] ^ texte[k][i])), `découpe, image ${k}`);
    assert.ok(ou[k].every((v, i) => v === (CROIX[i] | texte[k][i])), `OU, image ${k}`);
  }
  const bas = P.imagesCalque({ texte: 'PHARMACIE', police: 'petit', hauteur: 'bas', vitesse: 'normale' });
  const lb = new Set(); bas.forEach(g => g.forEach((v, i) => { if (v) lb.add(Math.floor(i / P.N)); }));
  assert.ok(Math.min(...lb) === 9 && Math.max(...lb) === 15);
});

test('calque : effet du motif ramené (apparition) ou bouclé (clignotement) par défaut', () => {
  const ramene = calque({ effet: 'apparition' }), boucle = calque({ effet: 'clignotement', images: 12 });
  assert.strictEqual(ramene.calque.motif, 'etirer');
  assert.strictEqual(boucle.calque.motif, 'boucler');
  const sansTexte = P.imagesDeScene(P.nouvelleScene(motif(), 'clignotement', { images: 12 }));
  const texte = P.imagesCalque(boucle.calque), imgs = P.imagesDeScene(boucle);
  assert.ok(imgs.every((g, k) => g.every((v, i) => v === (sansTexte[k % 12][i] ^ texte[k][i]))), 'clignotement de 12 images bouclé sous le texte');
});

test('texte lettre par lettre : chaque lettre peut avoir un effet d\'entrée', () => {
  const s = P.nouvelleScene(P.visuelTexte('AB'), 'lettres', { vitesse: 'normale', entree: 'eclosion' });
  assert.strictEqual(P.dureeScene(s), 2 * (6 + 16 + 1));
  assert.strictEqual(P.nouvelleScene(P.visuelTexte('AB'), 'lettres', { entree: 'disparition' }).parametres.entree, undefined, 'Disparition refusée en entrée');
});

console.log('Format pharmaled-3 et non-régression (C3b)');

test('projet pharmaled-3 : sortie et calque enregistrés et rouverts à l\'identique', () => {
  const sc = scenario([P.nouvelleScene(motif(ASYM), 'rotation', { images: 90, parametres: { mode: 'continu' }, sortie: { effet: 'retournement' } }), calque({ effet: 'eclosion' })]);
  const obj = JSON.parse(JSON.stringify(P.serialiserProjet(sc, SANS_MIROIR)));
  assert.strictEqual(obj.format, 'pharmaled-3');
  const r = P.chargerProjet(obj);
  assert.ok(P.deroulerScenario(sc).images.every((g, i) => P.egal(g, P.deroulerScenario(r.scenario).images[i])));
  assert.strictEqual(r.scenario.scenes[1].calque.mode, 'decoupe');
});

/* ---------------- Effets C3c ---------------- */
const zonesAllumees = g => [0, 1, 2, 3].filter(z => P.compte(P.quartsDe(g, [z])) > 0);
const nbLed = g => P.compte(g);

test('Quarts, cumulatif : les quarts s\'ajoutent dans le sens horaire, la dernière image est le motif entier', () => {
  for (const n of [4, 32, 64]) {
    const im = P.imagesEffet(CROIX, 'quarts', n, { mode: 'cumulatif' });
    assert.ok(im.length === n && P.egal(im[n - 1], CROIX), `n = ${n}`);
  }
  const im = P.imagesEffet(CROIX, 'quarts', 64, { mode: 'cumulatif' }), ordre = [];
  for (const g of im) { const z = zonesAllumees(g); if (z.join() !== (ordre[ordre.length - 1] || '')) ordre.push(z.join()); }
  assert.deepStrictEqual(ordre, ['0', '0,1', '0,1,3', '0,1,2,3'], 'haut gauche, haut droite, bas droite, bas gauche');
  assert.ok(P.imagesSortie(CROIX, 'quarts', 32, { mode: 'cumulatif' })[31].every(v => !v), 'en sortie, les quarts s\'éteignent');
});

test('Quarts, tourniquet (par défaut) : chaque image n\'allume que des LED d\'une seule matrice, sens horaire, en boucle', () => {
  assert.strictEqual(P.parametresEffet('quarts', {}).mode, 'tourniquet');
  const im = P.imagesEffet(CROIX, 'quarts', 64);
  assert.ok(im.every(g => zonesAllumees(g).length === 1));
  assert.deepStrictEqual([0, 4, 8, 12, 16].map(k => zonesAllumees(im[k])[0]), [0, 1, 3, 2, 0]);
  assert.ok(im.every(g => P.egal(g, P.quartsDe(CROIX, zonesAllumees(g)))), 'chaque quart montré est celui du motif');
  assert.strictEqual(P.modeSortie('quarts', { mode: 'tourniquet' }), 'tel');
});

test('Quarts, moitiés : gauche, droite, haut, bas, en boucle ; réglage invalide -> tourniquet', () => {
  const im = P.imagesEffet(CROIX, 'quarts', 32, { mode: 'moities' });
  assert.deepStrictEqual([0, 4, 8, 12, 16].map(k => zonesAllumees(im[k]).join()), ['0,2', '1,3', '0,1', '2,3', '0,2']);
  assert.strictEqual(P.parametresEffet('quarts', { mode: 'quarts' }).mode, 'tourniquet');
  assert.strictEqual(P.parametresEffet('rotation', { mode: 'tourniquet' }).mode, 'quarts');
});

test('Dissolution : graine fixe (deux appels, même résultat), une LED de plus au moins à chaque image', () => {
  const a = P.imagesEffet(CROIX, 'dissolution', 48), b = P.imagesEffet(CROIX, 'dissolution', 48);
  assert.ok(a.every((g, k) => P.egal(g, b[k])), 'mêmes images à chaque appel');
  const bin = sc => P.construireFichierUnique(P.deroulerScenario(scenario([P.nouvelleScene(P.visuelMotif(CROIX, 'Croix'), 'dissolution', { images: 48 })])).images, P.REGLAGES_DEFAUT);
  assert.ok(Buffer.from(bin()).equals(Buffer.from(bin())), 'même .bin à chaque export');
  a.forEach((g, k) => { assert.ok(k === 0 ? nbLed(g) >= 1 : nbLed(g) > nbLed(a[k - 1])); assert.ok(g.every((v, i) => !v || CROIX[i])); });
  assert.ok(P.egal(a[47], CROIX));
  const s = P.imagesSortie(CROIX, 'dissolution', 48);
  assert.ok(P.egal(s[0], CROIX) && nbLed(s[47]) < nbLed(s[0]));
});

test('Spirale : seules les LED allumées sont parcourues ; chaque image en allume au moins une de plus ; fin = motif', () => {
  assert.strictEqual(nbLed(CROIX), 156);
  for (const sens of ['centre', 'dehors']) for (const n of [2, 64, 156]) {
    const im = P.imagesEffet(CROIX, 'spirale', n, { sens });
    im.forEach((g, k) => assert.ok(k === 0 ? nbLed(g) >= 1 : nbLed(g) > nbLed(im[k - 1]), `${sens}, n = ${n}, image ${k}`));
    assert.ok(P.egal(im[n - 1], CROIX), `${sens}, n = ${n}`);
  }
  const versCentre = P.imagesEffet(CROIX, 'spirale', 156)[0], depuisCentre = P.imagesEffet(CROIX, 'spirale', 156, { sens: 'dehors' })[0];
  assert.ok(versCentre[5] === 1 && nbLed(versCentre) === 1, 'vers le centre : commence au bord (haut, colonne 5)');
  assert.ok([7, 8].includes(depuisCentre.findIndex(v => v) >> 4), 'depuis le centre : commence au milieu');
  const s = P.imagesSortie(CROIX, 'spirale', 64);
  assert.ok(P.egal(s[0], CROIX) && s.every((g, k) => !k || nbLed(g) < nbLed(s[k - 1])), 'en sortie, la spirale se dévide');
});

test('Pluie : la 1re image est noire, chaque LED descend jusqu\'à sa place, la dernière est le motif ; en sortie, elles tombent', () => {
  const im = P.imagesEffet(CROIX, 'pluie', 64);
  assert.ok(nbLed(im[0]) === 0 && P.egal(im[63], CROIX));
  const a = P.imagesEffet(CROIX, 'pluie', 64);
  assert.ok(im.every((g, k) => P.egal(g, a[k])), 'déterministe');
  const s = P.imagesSortie(CROIX, 'pluie', 64);
  assert.ok(P.egal(s[0], CROIX) && nbLed(s[63]) === 0);
  const basse = g => { let r = 0; for (let i = 0; i < 256; i++) if (g[i]) r = Math.max(r, i >> 4); return r; };
  assert.ok(s.slice(1, 60).some(g => basse(g) === 15 && !P.egal(g, CROIX)), 'des LED passent par la ligne du bas');
});

test('Zoom : grandit depuis le centre, reste symétrique, finit sur le motif ; Rideau : depuis les colonnes centrales', () => {
  const z = P.imagesEffet(CROIX, 'zoom', 32), miroir = g => g.every((v, i) => v === g[(i >> 4) * 16 + 15 - (i & 15)]);
  assert.ok(nbLed(z[0]) === 0 && P.egal(z[31], CROIX) && z.every(miroir));
  assert.ok(z.slice(1).every((g, k) => nbLed(g) >= nbLed(z[k])), 'ne rapetisse jamais');
  const rd = P.imagesEffet(CROIX, 'rideau', 32), colonnes = g => [...new Set([...g].map((v, i) => (v ? i & 15 : -1)).filter(c => c >= 0))].sort((a, b) => a - b);
  assert.ok(nbLed(rd[0]) === 0 && P.egal(rd[31], CROIX) && rd.every(miroir));
  const premiere = rd.find(g => nbLed(g));
  assert.deepStrictEqual(colonnes(premiere), [7, 8], 'la révélation part des colonnes centrales');
  assert.ok(P.imagesSortie(CROIX, 'rideau', 32)[31].every(v => !v), 'en sortie, le rideau se referme');
});

test('Négatif : alternance négatif / motif, finit sur le motif ; le négatif allume exactement les LED éteintes', () => {
  const im = P.imagesEffet(CROIX, 'negatif', 48);
  assert.ok(im[0].every((v, i) => v === (CROIX[i] ? 0 : 1)) && P.egal(im[47], CROIX));
  const etats = []; for (const g of im) { const e = P.egal(g, CROIX) ? 'M' : 'N'; if (etats[etats.length - 1] !== e) etats.push(e); }
  assert.strictEqual(etats.join(''), 'NMNMNMNM');
});

test('effets C3c : rôles (tous en entrée ; en sortie, à l\'envers, tels quels ou leur propre sortie) et durée exacte', () => {
  for (const e of ['quarts', 'dissolution', 'pluie', 'spirale', 'zoom', 'rideau', 'negatif']) {
    assert.ok(P.effetsPourRole('entree').includes(e) && P.effetsPourRole('sortie').includes(e), e);
    for (const n of [P.minimumEffet(e, {}), P.EFFETS[e].defaut, 100]) {
      assert.strictEqual(P.imagesEffet(CROIX, e, n).length, n, `${e} ${n}`);
      assert.strictEqual(P.imagesSortie(CROIX, e, n).length, n, `${e} sortie ${n}`);
    }
    assert.ok(P.imagesEffet(P.vide(), e, 16).length === 16, `${e} sur un motif vide`);
  }
});

test('migration : un projet pharmaled-2 s\'ouvre toujours et donne les mêmes images', () => {
  const sc = scenario([P.nouvelleScene(motif(), 'clignotement', { images: 30, parametres: { fois: 2 } }), P.nouvelleScene(P.visuelTexte('ÉTÉ'), 'lettres', { vitesse: 'rapide' })], 'tenir');
  const v2 = JSON.parse(JSON.stringify(P.serialiserProjet(sc, SANS_MIROIR)));
  v2.format = 'pharmaled-2';
  for (const s of v2.scenario.scenes) { delete s.sortie; delete s.calque; }
  const r = P.chargerProjet(v2);
  assert.ok(P.deroulerScenario(sc).images.every((g, i) => P.egal(g, P.deroulerScenario(r.scenario).images[i])));
});

test('bibliothèque C3c : 4 scénarios complets qui remplissent exactement le budget et utilisent les nouveaux effets et le calque', () => {
  const ex = P.scenariosExemples(JSON.parse(fs.readFileSync(path.join(ICI, '..', 'src', 'defauts.json'), 'utf8')));
  const effets = new Set();
  for (const nom of ['Pharmacie de garde', 'Ouvert 24h/24', 'Nuit', 'Démonstration']) {
    const e = ex.find(x => x.nom === nom);
    assert.strictEqual(P.longueurScenario(e), 256, nom);
    e.scenes.forEach(s => { effets.add(s.effet); if (s.sortie) effets.add(s.sortie.effet); });
  }
  for (const k of ['quarts', 'dissolution', 'pluie', 'spirale', 'zoom', 'rideau', 'negatif']) assert.ok(effets.has(k), k);
  assert.ok(['Pharmacie de garde', 'Ouvert 24h/24', 'Nuit'].every(nom => ex.find(x => x.nom === nom).scenes.some(s => s.calque)), 'texte en calque');
});

test('non-régression : le .bin des 9 scénarios d\'exemple d\'avant C4a (hors « Nuit », changé à dessein) est identique, octet pour octet', () => {
  const avant = {   // « Texte puis croix » s'appelait « Pharmacie de garde » jusqu'à C3b (même contenu)
    'Pharmacie de garde': '2f6b73d32735469ca86f320978d6e01eaabea945fbf01d8bb1bca1bac5c8847e',
    'Ouvert 24h/24': '6e535a8b21130babb4663d7fdbc4b8d704bb8a8de776173d35dc0abc08b44c65',
    'Démonstration': 'a843c959d6c2aa16cc8f06bd9c170c12ee47886e3f7f68c4e2f6a29966bf5d28',
    'Croix de pharmacie': '888988d759fbb7dd6805b1fd43087708f5e64f25d74342b35243baff99cc6890',
    'Texte puis croix': 'f80e16f6fdd469aa1d3121c21380b6a8d9a9bbb16dafbaf34b1504b17006bf67',
    'Croix et texte': 'c67efd4c82761853fb31f46eeb65602d97140aed809ad6f98f52157856f38360',
    'Serpent et bâton': 'e3efbd45dc1e2b0fa55d98f89049465481cd4709af9840dbc174f289d516a45e',
    'Croix de référence': '27975fd937c1beef95cd1db57480f5be00a408e9181f50feb273fe6c0db9ed36',
    'Mire de calibration': '9d7fb742715246e01bb1787a06008af55ff96c57e38fa33ee0f748f14f95eee2',
  };
  const ex = P.scenariosExemples(JSON.parse(fs.readFileSync(path.join(ICI, '..', 'src', 'defauts.json'), 'utf8')));
  for (const [nom, h] of Object.entries(avant)) {
    const e = ex.find(x => x.nom === nom);
    const bin = P.construireFichierUnique(P.deroulerScenario(e).images, P.REGLAGES_DEFAUT);
    assert.strictEqual(require('crypto').createHash('sha256').update(bin).digest('hex'), h, nom);
  }
});

console.log('Effets, carte à deux faces, pictogrammes et texte en volume (C4a)');

const DEFAUTS = JSON.parse(fs.readFileSync(path.join(ICI, '..', 'src', 'defauts.json'), 'utf8'));
const PICTOS = P.pictogrammesDe(DEFAUTS);
const picto = nom => PICTOS.find(p => p.nom === nom).grille;
/* Zones (matrices) qui ont au moins une LED allumée. */
const sha = bin => require('crypto').createHash('sha256').update(bin).digest('hex');
const imagesTexte = (t, effet, reglages = {}, police = 'normal', vitesse = 'normale') => P.deplier(P.etapesTexte(t, police, effet, vitesse, null, reglages).etapes);
function colonnesLettre(texte, police) {     // les colonnes d'un texte, de sa 1re à sa dernière colonne allumée
  if (texte.length > 2) {                      // texte long : lu colonne par colonne à droite de l'écran, pendant le défilement rapide
    const imgs = P.deplier(P.etapesTexte(texte, police, 'defilement', 'rapide').etapes), out = [];
    for (let d = 1; d < imgs.length; d++) { const col = new Uint8Array(16); for (let r = 0; r < 16; r++) col[r] = imgs[d][r * 16 + 15]; out.push(col); }
    while (out.length && !out[out.length - 1].some(x => x)) out.pop();
    return out;
  }
  const g = P.etapesTexte(texte, police, 'lettres').etapes[0].grille, cols = [];
  let a = 16, b = -1;
  for (let c = 0; c < 16; c++) for (let r = 0; r < 16; r++) if (g[r * 16 + c]) { a = Math.min(a, c); b = Math.max(b, c); }
  for (let c = a; c <= b; c++) { const col = new Uint8Array(16); for (let r = 0; r < 16; r++) col[r] = g[r * 16 + c]; cols.push(col); }
  return cols;
}

test('pictogrammes : 18 dessins 16×16 en 4 catégories ; la croix pleine est EXACTEMENT la croix de référence ; l\'électrocardiogramme se raccorde', () => {
  assert.deepStrictEqual([...new Set(PICTOS.map(p => p.categorie))], ['Pharmacie', 'Urgences', 'Informations', 'Divers']);
  assert.deepStrictEqual(PICTOS.map(p => p.nom), ['Croix pleine', 'Croix en contour', 'Caducée', 'Gélule', 'Comprimé', 'Flacon', 'Seringue', 'Thermomètre',
    'Étoile à six branches', 'Ambulance', 'Gyrophare', 'Électrocardiogramme', 'Lune', 'Soleil', 'Horloge', '24', 'Cœur', 'Cloche']);
  assert.strictEqual(P.versHex(picto('Croix pleine')), '07e007e007e007e007e0ffffffffffffffffffffffff07e007e007e007e007e0');
  assert.ok(P.egal(picto('Croix pleine'), CROIX));
  for (const p of PICTOS) assert.ok(P.compte(p.grille) > 10 && P.compte(p.grille) < 256, p.nom);
  const ecg = picto('Électrocardiogramme'), lignes = c => [...Array(16).keys()].filter(r => ecg[r * 16 + c]);
  assert.ok(lignes(0).some(r => lignes(15).some(s => Math.abs(r - s) <= 1)), 'la colonne 15 rejoint la colonne 0');
});

test('Saut : 1re image noire ; le motif réduit passe au centre puis dans chaque coin (une seule matrice), et finit en grand ; sortie éteinte', () => {
  const imgs = P.imagesEffet(CROIX, 'saut', 64);
  assert.strictEqual(P.compte(imgs[0]), 0);
  assert.ok(P.egal(imgs[63], CROIX));
  const vus = [];
  for (const g of imgs) { const z = zonesAllumees(g); if (z.length === 1 && vus[vus.length - 1] !== z[0]) vus.push(z[0]); }
  assert.deepStrictEqual(vus, [0, 1, 3, 2], 'coins dans le sens horaire, chacun dans une seule matrice');
  assert.ok(imgs.some(g => P.egal(g, P.placer(CROIX, 0.5, 8, 8))), 'le motif réduit au centre');
  assert.strictEqual(P.compte(P.placer(CROIX, 0.5, 4, 4)), 48, 'croix réduite de moitié : bras de 4 LED sur 8');
  assert.strictEqual(P.compte(P.imagesSortie(CROIX, 'saut', 64).pop()), 0);
});

test('Rassemblement : quatre copies réduites, une par matrice, qui se rejoignent ; la dernière image est le motif entier', () => {
  const imgs = P.imagesEffet(CROIX, 'rassemblement', 48);
  assert.ok(P.egal(imgs[47], CROIX));
  const quatre = vide4 => { const f = P.vide(); for (const [cy, cx] of [[4, 4], [4, 12], [12, 4], [12, 12]]) { const c = P.placer(CROIX, 0.5, cy, cx); for (let i = 0; i < 256; i++) f[i] |= c[i]; } return f; };
  assert.ok(imgs.some(g => P.egal(g, quatre())), 'les quatre copies, une au centre de chaque matrice');
  assert.strictEqual(P.compte(P.imagesSortie(CROIX, 'rassemblement', 48).pop()), 0);
  for (const nom of ['Croix pleine', 'Cœur', 'Ambulance']) assert.ok(P.egal(P.imagesEffet(picto(nom), 'rassemblement', 20).pop(), picto(nom)), nom);
});

test('Défilement en boucle : une colonne toutes les 2 images, 32 images = un tour ; le défilement par défaut est inchangé', () => {
  const ecg = picto('Électrocardiogramme'), imgs = P.imagesEffet(ecg, 'defilement', 128, { mode: 'boucle' });
  assert.ok(P.egal(imgs[0], ecg) && P.egal(imgs[32], ecg) && P.egal(imgs[127], P.imagesEffet(ecg, 'defilement', 32, { mode: 'boucle' })[31]));
  assert.ok(imgs.every(g => P.compte(g) === P.compte(ecg)), 'rien ne se perd : ce qui sort à gauche rentre à droite');
  assert.ok(P.imagesEffet(CROIX, 'defilement', 64).every((g, i) => P.egal(g, P.imagesEffet(CROIX, 'defilement', 64, { mode: 'traverse' })[i])));
  assert.strictEqual(P.modeSortie('defilement', { mode: 'boucle' }), 'tel');
  assert.strictEqual(P.modeSortie('defilement'), 'propre');
});

test('Retourner vers… : 1re image = recto, dernière = verso entier ; la croix symétrique change bien ; horizontal et vertical diffèrent', () => {
  const verso = { nom: 'Caducée', grille: P.versHex(picto('Caducée')) };
  for (const sens of ['horizontal', 'vertical']) for (const v of [verso, { nom: 'Croix', grille: P.versHex(CROIX) }]) {
    const imgs = P.imagesSortie(CROIX, 'retourner', 32, { sens, verso: v });
    assert.strictEqual(imgs.length, 32);
    assert.ok(P.egal(imgs[0], CROIX), 'recto');
    assert.ok(P.egal(imgs[31], P.depuisHex(v.grille)), 'verso entier');
    assert.ok(imgs.slice(1, 31).every(g => !P.egal(g, CROIX)), `${sens} : les images intermédiaires diffèrent du recto (pas « sans effet visible »)`);
  }
  const h = P.imagesSortie(CROIX, 'retourner', 32, { verso }), v = P.imagesSortie(CROIX, 'retourner', 32, { sens: 'vertical', verso });
  assert.ok(h.some((g, i) => !P.egal(g, v[i])));
  assert.deepStrictEqual(P.effetsPourRole('sortie').includes('retourner') && !P.effetsPourRole('entree').includes('retourner'), true);
});

test('Retourner vers un texte : refusé s\'il dépasse 16 colonnes sans « puis défiler » ; avec, le défilement a la durée du texte et Ajuster ne le réduit pas', () => {
  assert.strictEqual(P.refusVerso(P.parametresEffet('retourner', { verso: { texte: '24' } })), null);
  assert.match(P.refusVerso(P.parametresEffet('retourner', { verso: { texte: 'PHARMACIE' } })), /53 colonnes.*puis défiler/);
  const p = P.parametresEffet('retourner', { verso: { texte: 'PHARMACIE', police: 'normal' }, defiler: true });
  assert.strictEqual(P.refusVerso(p), null);
  assert.strictEqual(P.imagesDefilementVerso(p).length, 53 * 2, '53 colonnes × 2 images (vitesse normale)');
  assert.strictEqual(P.minimumEffet('retourner', p), 8 + 106);
  const s = P.nouvelleScene(motif(), 'fixe', { images: 300, sortie: { effet: 'retourner', parametres: p } });
  const imgs = P.imagesDeScene(s), debut = 300 - 106;
  assert.ok(P.egal(imgs[debut - 1], P.grilleVerso(p)), 'la carte se retourne sur le début du texte');
  assert.strictEqual(P.compte(imgs[299]), 0, 'le texte sort de l\'écran');
  const r = P.ajusterAuBudget({ nom: 'x', fin: 'boucler', scenes: [s, P.nouvelleScene(motif(), 'fixe', { images: 100 })] });
  assert.ok(r.ok);
  assert.ok(P.partiesScene(r.scenario.scenes[0]).sortie >= 114, 'le défilement garde sa durée');
});

test('Continuer sur le verso : la scène suivante commence exactement sur l\'image où la carte s\'est arrêtée', () => {
  const p = P.parametresEffet('retourner', { verso: { nom: 'Lune', grille: P.versHex(picto('Lune')) } });
  const s1 = P.nouvelleScene(motif(), 'apparition', { images: 80, sortie: { effet: 'retourner', parametres: p } });
  const s2 = P.nouvelleScene(P.visuelVerso(p), 'fixe', { images: 40 });
  assert.strictEqual(s2.visuel.nom, 'Lune');
  assert.ok(P.egal(P.imagesDeScene(s1).pop(), P.imagesDeScene(s2)[0]));
});

test('volume : à la fin de chaque rotation, la face affichée est exactement la lettre suivante (cube, prisme, pavé)', () => {
  const v = P.VITESSES_TEXTE.normale, lettres = [...'PHARMACIE'].map(c => P.grilleCentree(colonnesLettre(c, 'normal')));
  for (const forme of ['cube', 'prisme']) for (const sens of ['gauche', 'droite', 'haut', 'bas']) {
    const tenues = P.etapesTexte('PHARMACIE', 'normal', 'volume', 'normale', null, { forme, sens }).etapes.filter(e => e.images === v.parLettre).map(e => e.grille);
    assert.strictEqual(tenues.length, 9, `${forme} ${sens}`);
    tenues.forEach((g, k) => assert.ok(P.egal(g, lettres[k]), `${forme} ${sens} : face ${k + 1}`));
  }
  const pave = P.etapesTexte('PHARMACIE', 'normal', 'volume', 'normale', null, { forme: 'pave' }).etapes.filter(e => e.images === v.parLettre).map(e => e.grille);
  assert.strictEqual(pave.length, 17, '9 faces larges et 8 faces étroites');
  pave.forEach((g, k) => { if (k % 2 === 0) assert.ok(P.egal(g, lettres[k / 2]), `pavé : face large ${k / 2 + 1}`); });
  const plus = pave[1];
  assert.ok(pave.filter((g, k) => k % 2).every(g => P.egal(g, plus)) && P.compte(plus) === 9, 'face étroite : le repère « + »');
  const rep = P.etapesTexte('AB', 'normal', 'volume', 'normale', null, { forme: 'pave', repere: '24' }).etapes.filter(e => e.images === v.parLettre);
  assert.strictEqual(rep.length, 3);
});

test('volume par mot : un mot de plus de 16 colonnes est refusé avec une explication ; « DE 24 » donne 2 faces', () => {
  const r = P.etapesTexte('PHARMACIE', 'normal', 'volume', 'normale', null, { forme: 'cube', faces: 'mot' });
  assert.deepStrictEqual(r.etapes, []);
  assert.match(r.erreur, /PHARMACIE.*53 colonnes.*par lettre/);
  const ok = P.etapesTexte('DE 24', 'normal', 'volume', 'normale', null, { forme: 'cube', faces: 'mot' });
  assert.strictEqual(ok.erreur, undefined);
  assert.strictEqual(ok.etapes.filter(e => e.images === 16).length, 2);
});

test('volume « sur soi-même » : un tour complet revient à l\'image de départ ; dos en miroir ou lisible ; phrase entière', () => {
  const etapes = P.etapesTexte('24', 'normal', 'volume', 'normale', null, { forme: 'soi', faces: 'mot' }).etapes;
  assert.ok(P.egal(etapes[0].grille, etapes[etapes.length - 1].grille), 'retour à l\'image de départ');
  assert.strictEqual(etapes.length, 2 + 4 * 8 - 1);
  const miroir = P.deplier(etapes), lisible = imagesTexte('24', 'volume', { forme: 'soi', faces: 'mot', dos: 'lisible' });
  const demiTour = 8 + 16;            // demi-tenue de 8 images, puis 16 images de rotation (un demi-tour)
  assert.ok(P.egal(miroir[demiTour], P.retournerGrille(miroir[0])), 'de dos, en miroir');
  assert.ok(P.egal(lisible[demiTour], lisible[0]), 'de dos, lisible');
  const phrase = imagesTexte('PHARMACIE', 'volume', { forme: 'soi', faces: 'phrase' }), defil = imagesTexte('PHARMACIE', 'defilement');
  assert.strictEqual(phrase.length, defil.length, 'la phrase défile à la vitesse du défilement');
  assert.ok(phrase.some((g, i) => !P.egal(g, defil[i])) && phrase.some((g, i) => i && P.egal(g, defil[i]) && P.compte(g)), 'elle tourne pendant qu\'elle défile');
});

test('volume : les 4 sens donnent des images différentes, pour chaque forme', () => {
  for (const forme of ['cube', 'prisme', 'pave', 'cylindre', 'soi']) {
    const suites = ['gauche', 'droite', 'haut', 'bas'].map(sens => imagesTexte('PHARMACIE', 'volume', { forme, sens }));
    for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) {
      const diff = suites[a].length !== suites[b].length || suites[a].some((g, i) => !P.egal(g, suites[b][i]));
      assert.ok(diff, `${forme} : sens ${a} et ${b}`);
    }
  }
});

test('volume « cylindre » : un tour montre toutes les colonnes du texte ; larges au centre, comprimées aux bords', () => {
  const imgs = imagesTexte('PHARMACIE', 'volume', { forme: 'cylindre' });
  const cols = colonnesLettre('PHARMACIE', 'normal');         // les 53 colonnes du texte
  assert.strictEqual(cols.length, 53);
  const colonneDe = (g, c) => [...Array(16).keys()].map(r => g[r * 16 + c]).join('');
  const vues = new Set(); for (const g of imgs) for (let c = 0; c < 16; c++) vues.add(colonneDe(g, c));
  for (const [j, col] of cols.entries()) assert.ok(vues.has([...col].join('')), `colonne ${j} jamais montrée`);
  assert.strictEqual(imgs.length, (53 + 6) * 2, 'un tour : 59 colonnes × 2 images');
});

test('autres animations : défilement vertical, vague, machine à écrire, chute, deux lignes', () => {
  const vert = imagesTexte('AB', 'vertical');
  assert.strictEqual(P.compte(vert[0]), 0);
  const k = vert.findIndex(g => P.compte(g)), monte = (a, b) => { for (let r = 0; r < 15; r++) for (let c = 0; c < 16; c++) if (a[(r + 1) * 16 + c] !== b[r * 16 + c]) return false; return true; };
  assert.ok(monte(vert[k], vert[k + 2]), 'les lettres montent d\'une ligne');
  const vague = imagesTexte('PHARMACIE', 'vague'), defil = imagesTexte('PHARMACIE', 'defilement');
  assert.strictEqual(vague.length, defil.length);
  assert.ok(vague.some((g, i) => !P.egal(g, defil[i])) && vague.every((g, i) => P.compte(g) <= P.compte(defil[i])));
  const machine = imagesTexte('PHARMACIE', 'machine'), chute = imagesTexte('PHARMACIE', 'chute');
  assert.ok(P.egal(machine[machine.length - 1], chute[chute.length - 1]), 'même image finale');
  assert.strictEqual(P.compte(machine[0]) > 0 && P.compte(machine[0]) < P.compte(machine[machine.length - 1]), true, 'une lettre d\'abord');
  assert.ok(chute.length > machine.length, 'la chute prend des images de plus');
  const deux = P.etapesTexte('DE GARDE', 'normal', 'deuxLignes').etapes;
  assert.strictEqual(deux.length, 29 + 16 + 1, 'GARDE (29 colonnes) défile, DE reste fixe');
  const haut = g => [...g.slice(0, 8 * 16)].join('');
  assert.ok(deux.every(e => haut(e.grille) === haut(deux[0].grille)) && P.compte(P.depuisHex(P.versHex(deux[0].grille))) > 0, '« DE » reste fixe en haut');
  assert.strictEqual(P.etapesTexte('DE 24', 'normal', 'deuxLignes').etapes.length, 1, 'deux lignes qui tiennent : une seule image tenue');
});

test('scène de texte en volume : réglages enregistrés et rouverts à l\'identique (pharmaled-3)', () => {
  const s = P.nouvelleScene(P.visuelTexte('DE GARDE'), 'volume', { vitesse: 'rapide', forme: 'pave', sens: 'bas', faces: 'lettre', repere: '24' });
  assert.deepStrictEqual(s.parametres, { vitesse: 'rapide', forme: 'pave', sens: 'bas', faces: 'lettre', dos: 'miroir', repere: '24' });
  const sc = scenario([s, P.nouvelleScene(P.visuelTexte('X'), 'defilement')]);
  const r = P.chargerProjet(JSON.parse(JSON.stringify(P.serialiserProjet(sc, SANS_MIROIR))));
  assert.deepStrictEqual(r.scenario.scenes[0].parametres, s.parametres);
  assert.deepStrictEqual(r.scenario.scenes[1].parametres, { vitesse: 'normale' }, 'les autres animations ne prennent pas de réglage en plus');
  assert.ok(P.deroulerScenario(sc).images.every((g, i) => P.egal(g, P.deroulerScenario(r.scenario).images[i])));
});

test('bibliothèque C4a : 5 nouveaux scénarios de 256 images, sans coupure ; « Nuit » montre la lune ; aucun numéro de téléphone', () => {
  const ex = P.scenariosExemples(DEFAUTS), effets = new Set();
  for (const nom of ['La croix voyageuse', 'Ambulance', 'Battement de cœur', 'Recto verso', 'Volume', 'Magie', 'Santé', 'Espace 3D', 'Gélule gloutonne']) {
    const e = ex.find(x => x.nom === nom), d = P.deroulerScenario(e);
    assert.strictEqual(P.longueurScenario(e), 256, nom);
    assert.ok(!d.bouclageCoupe && !d.depasse, nom);
    e.scenes.forEach(s => { effets.add(s.effet); if (s.sortie) effets.add(s.sortie.effet); if (s.parametres.forme) effets.add(s.parametres.forme); });
  }
  for (const k of ['saut', 'rassemblement', 'retourner', 'cube', 'cylindre', 'battement', 'quarts', 'defilement']) assert.ok(effets.has(k), k);
  const nuit = ex.find(x => x.nom === 'Nuit');
  assert.ok(nuit.scenes.some(s => s.visuel.nom === 'Lune' && P.egal(s.visuel.grille, picto('Lune'))) && !nuit.scenes.some(s => /endormi/i.test(s.visuel.nom)));
  const textes = JSON.stringify(DEFAUTS.exemples.map(e => [e.description, e.scenes.map(s => [s.visuel.texte, s.calque && s.calque.texte, s.sortie && s.sortie.parametres.verso && s.sortie.parametres.verso.texte])]));
  assert.ok(!/\b(15|17|18|112|114|115|119|196|3237)\b/.test(textes), 'pas de numéro d\'urgence');
  const recto = ex.find(x => x.nom === 'Recto verso'), imgs = P.deroulerScenario(recto).images, fin1 = P.dureeScene(recto.scenes[0]);
  assert.ok(P.egal(imgs[fin1 - 1], picto('Caducée')) && P.egal(imgs[fin1], picto('Caducée')), 'la 2e scène continue sur le verso');
});

test('non-régression C4a : Nuit change (la lune remplace le visage endormi), son nouveau .bin est figé', () => {
  const nuit = P.scenariosExemples(DEFAUTS).find(x => x.nom === 'Nuit');
  assert.strictEqual(sha(P.construireFichierUnique(P.deroulerScenario(nuit).images, P.REGLAGES_DEFAUT)), '6acdd2f3af6778b07dca9c03131fb9dc35a323e87c67d602c4d8a93d87ada9f6');
});

test('C4c : 4 pictogrammes redessinés (grilles fournies), l\'ambulance retournée pour avancer vers la gauche', () => {
  const donnees = {
    Ambulance: '0000000000300030ff8080f088989c8c888680ffffffffff381c7c3e381c0000',
    Seringue: '0000000200040028005000f001f003e007c00f801f003e003c00580080000000',
    Flacon: '000007e007e003c002400ff018181188118817e817e81188118818180ff00000',
    'Caducée': '03c0018001800f80118011800f4001b00188018803b005e00980058003800180',
  };
  for (const [nom, hex] of Object.entries(donnees)) {
    const attendu = nom === 'Ambulance' ? P.retournerGrille(P.depuisHex(hex)) : P.depuisHex(hex);
    assert.ok(P.egal(picto(nom), attendu), nom);
  }
  const cabine = g => { let gauche = 0, droite = 0; for (let l = 0; l < 10; l++) for (let k = 0; k < 16; k++) if (g[l * 16 + k]) (k < 8 ? gauche++ : droite++); return gauche > droite; };
  assert.ok(cabine(picto('Ambulance')), 'la cabine (le haut le plus rempli) est à gauche');
});

test('non-régression C4c : les 5 scénarios C4a figés (Ambulance et Recto verso changent avec leurs pictogrammes)', () => {
  const attendus = {
    'La croix voyageuse': 'a2e151fcdc2291f17d32ce317a4e06dd43e9fc30f5393c410c31ce60849ede8c',
    Ambulance: 'cad45b0e4edf453f22cacbcc0a6eb779d4a28a311d24fcc06559d77a51ab677a',
    'Battement de cœur': 'd853fa8a355419d333e59bbef6733f9acab6590bc3786ebe6dd4bf3ff6945143',
    'Recto verso': 'b63817e620a7c23af29c31bc26285481afcdca506866c1f9a97265f9d0e2f5d9',
    Volume: '2654e2f638eb00ec06c76989caabd3324ea2d617298d19b5ee6958f3b371e059',
  };
  for (const [nom, empreinte] of Object.entries(attendus)) {
    const sc = P.scenariosExemples(DEFAUTS).find(x => x.nom === nom);
    assert.strictEqual(sha(P.construireFichierUnique(P.deroulerScenario(sc).images, P.REGLAGES_DEFAUT)), empreinte, nom);
  }
});

test('cheminLED : la LED (3, 10) de l\'image 42 vient de l\'adresse 2387 = 1 × 2048 + 42 × 8 + 3, bit D2', () => {
  const bin = fs.readFileSync(path.join(__dirname, 'feu_pharmacie_8192.bin'));
  const c = P.cheminLED(bin, 42, 3, 10, P.REGLAGES_DEFAUT);
  assert.deepStrictEqual([c.matrice.eprom, c.zone, c.a12, c.a11, c.ligne, c.bit, c.colonne, c.adresse], ['U2', 1, 0, 1, 3, 2, 3, 2387]);
  assert.strictEqual(c.octet, bin[2387]);
  // sur les 256 images de la croix de référence, chaque LED dit exactement ce que montre le décodage
  let ecarts = 0;
  for (let n = 0; n < 256; n++) {
    const g = P.decoderFichierUnique(bin, n, P.REGLAGES_DEFAUT);
    for (let i = 0; i < 256; i++) if (P.cheminLED(bin, n, i >> 4, i & 15, P.REGLAGES_DEFAUT).allumee !== !!g[i]) ecarts++;
  }
  assert.strictEqual(ecarts, 0);
  // avec un miroir, le chemin suit l'orientation : la LED de gauche vient du bit D7
  const s = JSON.parse(JSON.stringify(P.REGLAGES_DEFAUT)); s.miroir.TL = 'x';
  assert.strictEqual(P.cheminLED(bin, 0, 0, 0, s).bit, 7);
});

console.log('Non-régression hors cœur');

function imageSynthetique() {                 // croix verte sur fond clair, détail jaune au centre
  const w = 120, h = 100, d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    let rgb = [245, 245, 240];
    if ((Math.abs(x - 60) < 12 && y > 15 && y < 85) || (Math.abs(y - 50) < 12 && x > 25 && x < 95)) rgb = [20, 150, 60];
    if (Math.hypot(x - 60, y - 50) < 5) rgb = [250, 200, 40];
    d.set([...rgb, 255], i);
  }
  return { w, h, data: d };
}
const EFFETS_C6 = ['feuArtifice', 'tourbillon', 'metamorphose', 'baguette', 'averse', 'explosion', 'scintillement', 'remplissage', 'electro', 'adn'];
const EFFETS_3D = ['cube', 'filDeFer', 'piece', 'globe', 'hyperespace', 'horizon', 'volets', 'tunnel'];
const HISTOIRES = ['gloutonne', 'briques', 'gelule', 'comprime', 'goutte', 'radar'], EFFETS_DESSINES = [...EFFETS_C6, ...EFFETS_3D, ...HISTOIRES];
test('effets dessinés : durée exacte à toutes les durées utiles, dans les deux rôles, même sur un motif vide ou plein', () => {
  const plein = P.vide().fill(1);
  for (const e of EFFETS_DESSINES) for (const g of [CROIX, ASYM, P.vide(), plein]) for (const n of [P.minimumEffet(e), P.defautEffet(e), 100, 256]) {
    if (P.effetsPourRole('entree').includes(e)) assert.strictEqual(P.imagesEffet(g, e, n).length, n, `${e} ${n}`);
    if (P.effetsPourRole('sortie').includes(e)) assert.strictEqual(P.imagesSortie(g, e, n).length, n, `${e} sortie ${n}`);
  }
});
test('effets dessinés : une entrée finit exactement sur le motif ; une sortie part du motif et finit éteinte', () => {
  for (const e of EFFETS_DESSINES) for (const g of [CROIX, ASYM]) for (const n of [P.minimumEffet(e), P.defautEffet(e)]) {
    if (P.effetsPourRole('entree').includes(e)) assert.ok(P.egal(P.imagesEffet(g, e, n)[n - 1], g), `${e} ${n} : entrée`);
    if (!P.effetsPourRole('sortie').includes(e)) continue;
    const s = P.imagesSortie(g, e, n);
    assert.ok(P.egal(s[0], g), `${e} ${n} : la sortie part du motif`);
    if (!['metamorphose', 'cube', 'scintillement'].includes(e)) assert.strictEqual(P.compte(s[n - 1]), 0, `${e} ${n} : la sortie finit éteinte`);
  }
  assert.ok(!P.effetsPourRole('entree').includes('explosion') && !P.effetsPourRole('sortie').includes('feuArtifice'));
});
test('effets dessinés : aucun hasard réel (deux calculs donnent les mêmes images) et le motif n\'est jamais modifié', () => {
  for (const e of EFFETS_DESSINES) {
    const g = P.copie(ASYM), a = P.imagesEffet(g, e, 50), b = P.imagesEffet(g, e, 50);
    assert.ok(a.every((x, k) => P.egal(x, b[k])) && P.egal(g, ASYM), e);
  }
});
test('Averse : il pleut aussi à côté du motif, une LED accrochée le reste, et la sortie tombe vers le bas', () => {
  const im = P.imagesEffet(ASYM, 'averse', 64), horsMotif = g => g.some((v, i) => v && !ASYM[i]);
  assert.ok(im.slice(5, 45).every(horsMotif), 'des gouttes en dehors du motif');
  const allumees = im.map(g => g.reduce((s, v, i) => s + (v && ASYM[i] ? 1 : 0), 0));
  assert.ok(allumees[60] > allumees[30] && allumees[30] > allumees[8], 'le motif se forme peu à peu');
  const hauteur = g => { const l = [...g.keys()].filter(i => g[i]).map(i => i / 16 | 0); return l.reduce((s, r) => s + r, 0) / l.length; };
  const s = P.imagesSortie(CROIX, 'averse', 64).filter(g => P.compte(g));
  assert.ok(hauteur(s[s.length - 1]) > 12, 'les dernières gouttes sont en bas');
});
test('Métamorphose : part de l\'autre dessin choisi (le cœur par défaut), finit sur le motif ; en sortie, l\'inverse ; la scène suivante peut s\'enchaîner', () => {
  const lune = { nom: 'Lune', grille: P.versHex(picto('Lune')) }, p = { verso: lune };
  const e = P.imagesEffet(CROIX, 'metamorphose', 48, p), s = P.imagesSortie(CROIX, 'metamorphose', 48, p);
  assert.ok(P.egal(e[0], picto('Lune')) && P.egal(e[47], CROIX) && P.egal(s[0], CROIX) && P.egal(s[47], picto('Lune')));
  assert.ok(P.egal(P.imagesEffet(CROIX, 'metamorphose', 48)[0], picto('Cœur')));
  assert.strictEqual(P.autreDessin({}, picto('Cœur')).nom, 'Croix pleine', 'un motif ne se change pas en lui-même');
  const communes = [...CROIX.keys()].filter(i => CROIX[i] && picto('Cœur')[i]);
  assert.ok(P.imagesEffet(CROIX, 'metamorphose', 48).every(g => communes.every(i => g[i])), 'une LED commune aux deux dessins ne s\'éteint pas');
  const sc = P.nouvelleScene(motif(), 'fixe', { sortie: { effet: 'metamorphose', parametres: p } });
  assert.strictEqual(P.dessinFinal(sc).nom, 'Lune');
  assert.strictEqual(P.dessinFinal(P.nouvelleScene(motif(), 'fixe')), null);
  const r = P.chargerProjet(JSON.parse(JSON.stringify(P.serialiserProjet(scenario([sc]), SANS_MIROIR))));
  assert.deepStrictEqual(r.scenario.scenes[0].sortie.parametres.verso, sc.sortie.parametres.verso, 'le dessin choisi est enregistré dans le projet');
});
test('familles de la galerie : chaque effet est rangé une fois et une seule', () => {
  const ranges = Object.values(P.FAMILLES_EFFETS).flat();
  assert.deepStrictEqual(ranges.slice().sort(), Object.keys(P.EFFETS).sort());
  for (const role of ['entree', 'sortie']) assert.deepStrictEqual(P.effetsParFamille(role).flatMap(([, l]) => l).sort(), P.effetsPourRole(role).slice().sort());
});
test('exemples « Magie », « Santé », « Espace 3D » et « Gélule gloutonne » : 256 images exactement, fichier relu sans erreur, empreinte figée', () => {
  const attendus = { Magie: '65385deddf96aad344b43d132e85aa133aa83b9d9db228358de4984ff89884b0', 'Santé': '82fbe36a406e3aee2435897c0b1e1b25113bee71d212191f656f0dfeac7fe8bd',
    'Espace 3D': 'db868b12b4c0535cfbeca480ab08ab6fe72dac19aeb936dfa17a83598b048707', 'Gélule gloutonne': '90f97df6b2a123a5eccacaf3b2327750cce1dc6138951d624a96b6ff3475b5f9' };
  for (const [nom, empreinte] of Object.entries(attendus)) {
    const sc = P.scenariosExemples(DEFAUTS).find(x => x.nom === nom), images = P.deroulerScenario(sc).images, bin = P.construireFichierUnique(images, P.REGLAGES_DEFAUT);
    assert.strictEqual(P.longueurScenario(sc), 256, nom);
    assert.strictEqual(P.verifierFichierUnique(bin, images, P.REGLAGES_DEFAUT), 0, nom);
    assert.strictEqual(sha(bin), empreinte, nom);
  }
});
test('Cube : part de l\'autre dessin choisi et finit sur le motif ; en sortie, la scène suivante peut s\'enchaîner', () => {
  const p = { verso: { nom: 'Lune', grille: P.versHex(picto('Lune')) } }, e = P.imagesEffet(CROIX, 'cube', 64, p), s = P.imagesSortie(CROIX, 'cube', 64, p);
  assert.ok(P.egal(e[0], picto('Lune')) && P.egal(e[63], CROIX) && P.egal(s[0], CROIX) && P.egal(s[63], picto('Lune')));
  assert.ok(P.egal(P.imagesEffet(CROIX, 'cube', 64)[0], picto('Cœur')), 'le cœur par défaut');
  assert.strictEqual(P.dessinFinal(P.nouvelleScene(motif(), 'fixe', { sortie: { effet: 'cube', parametres: p } })).nom, 'Lune');
  const deux = e.filter(g => Array.from({ length: 16 }, (_, c) => Array.from({ length: 16 }, (_, r) => g[r * 16 + c]).some(x => x)).map(Number).join('').match(/10+1/)).length;
  assert.ok(deux > 20, `deux faces séparées par une arête éteinte (${deux} images)`);
});
test('Briques : le motif entier, une seule fois, en pièces de 4 LED au plus ; aucune ne traverse une pièce déjà posée', () => {
  const plein = P.vide().fill(1);
  for (const g of [CROIX, ASYM, plein, P.vide(), ...P.pictogrammesDe(DEFAUTS).map(p => p.grille)]) {
    const pieces = P.piecesDe(g), posees = P.vide();
    for (const piece of pieces) {
      assert.ok(piece.length >= 1 && piece.length <= 4);
      for (const [r, c] of piece) { assert.ok(g[r * 16 + c]); for (let q = 0; q <= r; q++) if (posees[q * 16 + c]) assert.fail(`LED (${r}, ${c}) : une pièce posée est au-dessus`); }
      for (const [r, c] of piece) { assert.ok(!posees[r * 16 + c]); posees[r * 16 + c] = 1; }
    }
    assert.ok(P.egal(posees, g));
  }
  const im = P.imagesEffet(CROIX, 'briques', 80), poids = k => P.compte(im[k]);
  assert.ok(poids(20) < poids(45) && poids(45) < poids(79), 'le motif se construit peu à peu');
});
test('Gélule gloutonne : en sortie, elle mange le motif de gauche à droite, il ne reste rien derrière elle', () => {
  const plein = P.vide().fill(1), s = P.imagesSortie(plein, 'gloutonne', 72), colonne = (g, c) => Array.from({ length: 16 }, (_, r) => g[r * 16 + c]).reduce((a, b) => a + b, 0);
  for (let c = 0; c < 16; c++) { const vides = s.map(g => colonne(g, c) === 0), k = vides.lastIndexOf(false); assert.ok(k > 0 && k < 71, `colonne ${c}`); }
  const fini = c => s.map(g => colonne(g, c) > 0).lastIndexOf(true);
  assert.ok(fini(0) < fini(8) && fini(8) < fini(15), 'de gauche à droite');
});
test('Effets 3D : la perspective réduit ce qui est loin, et un trait fin ne disparaît pas de biais', () => {
  const trait = P.vide(); for (let r = 0; r < 16; r++) trait[r * 16 + 5] = 1;
  const piece = P.imagesEffet(trait, 'piece', 64);
  assert.ok(piece.slice(12).filter(g => P.compte(g) >= 6).length >= 46, `${piece.slice(12).filter(g => P.compte(g) >= 6).length} images sur 52`);
  const large = g => { const l = [...g.keys()].filter(i => g[i]).map(i => i % 16); return l.length ? Math.max(...l) - Math.min(...l) + 1 : 0; };
  const h = P.imagesEffet(CROIX, 'horizon', 48);
  assert.ok(large(h[4]) < large(h[20]) && large(h[20]) < large(h[47]), 'le motif grandit en s\'approchant');
});

test('analyse d\'image : résultat inchangé (empreinte)', () => {
  const attendu = '07e007e007e007e007e0fffffffffe7ffe7fffffffff07e007e007e007e007e0';
  const auto = P.analyserImage(imageSynthetique(), { mode: 'auto' });
  assert.strictEqual(P.versHex(auto.grille), attendu);
  assert.strictEqual(auto.fidelite.toFixed(6), '0.961937');
  assert.strictEqual(P.versHex(P.analyserImage(imageSynthetique(), { mode: 'details' }).grille), attendu);
});

test('analyse d\'image : réglages simplifiés (C4c), défauts inchangés, « plus épais » allume plus de LED', () => {
  // Rendu, Épaisseur, Marge : les valeurs par défaut sont exactement les anciennes options par défaut
  assert.strictEqual(P.renduDeMode(P.OPTIONS_ANALYSE.mode), 'auto');
  assert.strictEqual(P.epaisseurDeRemplissage(P.OPTIONS_ANALYSE.remplissage), 50);
  assert.strictEqual(P.remplissageDEpaisseur(50), P.OPTIONS_ANALYSE.remplissage);
  assert.strictEqual(P.RENDUS_IMAGE.photo, 'lumiere');
  assert.deepStrictEqual([P.renduDeMode('trame'), P.renduDeMode('details'), P.renduDeMode('fidele')], ['points', 'details', 'auto']);
  assert.ok(P.optionsParDefaut(Object.assign({}, P.OPTIONS_ANALYSE)) && !P.optionsParDefaut(Object.assign({}, P.OPTIONS_ANALYSE, { marge: 1 })));
  // résultat de chaque mode avec les réglages par défaut : identique à C4b (calculé avec le core.js de 138d4cc)
  const avant = {
    auto: '07e007e007e007e007e0fffffffffe7ffe7fffffffff07e007e007e007e007e0', fidele: '07e007e007e007e007e0fffffffffe7ffe7fffffffff07e007e007e007e007e0',
    details: '07e007e007e007e007e0fffffffffe7ffe7fffffffff07e007e007e007e007e0', silhouette: '07e007e007e007e007e0ffffffffffffffffffffffff07e007e007e007e007e0',
    contour: '07e00420042004200420f81f8001818181818001f81f042004200420042007e0', lumiere: 'fffffffffffffe7ffe3ffe3ffc3fe007e007f00ffe3ffe3ffe7fffffffffffff',
    trame: 'fffffffffffffebffc7ffe3ff42fe007f08ff017fe7ffc3ffeffffffffffffff',
  };
  for (const mode in avant) assert.strictEqual(P.versHex(P.analyserImage(imageSynthetique(), Object.assign({}, P.OPTIONS_ANALYSE, { mode })).grille), avant[mode], mode);
  // Épaisseur : plus épais = plus de LED, plus fin = moins, dans chacun des 4 rendus visibles (disque sombre sur fond clair)
  const w = 97, d = new Uint8ClampedArray(w * w * 4);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const v = Math.hypot(x - 48, y - 48) < 40 ? 30 : 240; d.set([v, v, v, 255], (y * w + x) * 4); }
  const leds = (rendu, e) => P.analyserImage({ w, h: w, data: d }, Object.assign({}, P.OPTIONS_ANALYSE, { mode: P.RENDUS_IMAGE[rendu], remplissage: P.remplissageDEpaisseur(e) })).leds;
  for (const rendu of ['auto', 'silhouette', 'contour', 'photo']) {
    const fin = leds(rendu, 15), normal = leds(rendu, 50), epais = leds(rendu, 85);
    assert.ok(fin < normal && normal < epais, `${rendu} : ${fin} < ${normal} < ${epais}`);
  }
});

test('texte : découpage inchangé (accents, émoji cœur, espace insécable, ß, guillemets, tiret)', () => {
  const r = P.elementsTexte('É❤️ ß…«a»—️é');
  assert.deepStrictEqual(r.elements.map(e => e.car), ['É', '♥', ' ', 'S', 'S', '.', '.', '.', '"', 'A', '"', '-', 'É']);
  assert.deepStrictEqual(r.inconnus, []);
});

test('vocabulaire : plus de « frame », « rep », « banque », « BANK », « ROW » dans le cœur (hors migration de l\'ancien format)', () => {
  const interdit = /(?<![\p{L}\d_])(frames?|rep|banques?|bank[01]?|row)(?![\p{L}\d_])/iu;
  const lignes = fs.readFileSync(path.join(ICI, '..', 'src', 'core.js'), 'utf8').split(/\r?\n/)
    .map((l, i) => [i + 1, l]).filter(([, l]) => interdit.test(l) && !/ancien format|pharmaled-1|obj\.banques|anc\.frames/.test(l));
  assert.deepStrictEqual(lignes, []);
});

console.log(`\n${reussis} réussi(s), ${echecs} échec(s)`);
process.exit(echecs ? 1 : 0);
