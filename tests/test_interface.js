/* Tests de l'interface de PharmaLED_Studio.html, sans navigateur ni dépendance.
 * Lancement (après python construire.py) : node tests/test_interface.js
 *
 * Le HTML assemblé est exécuté dans Node avec un document factice « universel » : il accepte
 * toute lecture, écriture ou appel, et retient les éléments obtenus par leur identifiant.
 * Ce test vérifie le comportement (états, messages, fichiers produits), pas le rendu visuel.
 */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const RACINE = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(RACINE, 'PharmaLED_Studio.html'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
let reussis = 0, echecs = 0;
const verifie = (nom, ok, detail = '') => {
  if (ok) reussis++; else echecs++;
  console.log(`${ok ? '  ok   ' : '  ÉCHEC '}${nom}${detail && !ok ? '\n       ' + detail : ''}`);
};

/* --- document factice --- */
function universel(nom) {
  const f = function () {};
  return new Proxy(f, {
    get(t, p) {
      if (p === Symbol.toPrimitive) return () => 0;
      if (p === Symbol.iterator) return function* () { for (let k = 0; k < 4; k++) yield universel(nom + '[' + k + ']'); };
      if (p === 'length' || p === 'width' || p === 'height' || p === 'naturalWidth') return 0;
      if (p === 'value') return t.__valeur !== undefined ? t.__valeur : '';
      if (p === 'style') return (t.__style = t.__style || { setProperty() {} });
      if (p === 'checked' || p === 'hidden' || p === 'disabled' || p === 'open') return t['__' + p] || false;
      if (p in t) return t[p];
      return universel(nom + '.' + String(p));
    },
    set(t, p, v) {
      if (['value', 'checked', 'hidden', 'disabled', 'open'].includes(p)) t['__' + (p === 'value' ? 'valeur' : p)] = v;
      else t[p] = v;
      return true;
    },
    apply() { return universel(nom + '()'); },
  });
}
const elements = {};
const VALEURS = { texteVitesse: 'normale', texteEffet: 'defilement', texteStyle: 'normal', typeAnim: 'construction', emojiEffet: 'construction', emojiMaintien: '16', texteSaisie: 'Pharmacie de garde' };
const documentFactice = {
  getElementById: id => { if (!elements[id]) { elements[id] = universel('#' + id); if (id in VALEURS) elements[id].value = VALEURS[id]; } return elements[id]; },
  querySelector: s => universel(s), querySelectorAll: () => [], createElement: t => universel('<' + t + '>'),
  addEventListener: () => {}, documentElement: universel('html'), body: universel('body'), title: '',
};
const differes = [], produits = [];
let confirmations = 0;
const location = { hash: '', search: '' };
const contexte = {
  document: documentFactice, window: {}, localStorage: { donnees: {}, getItem(k) { return k in this.donnees ? this.donnees[k] : null; }, setItem(k, v) { this.donnees[k] = String(v); } }, location,
  scrollBy: () => {}, requestAnimationFrame: () => 0, cancelAnimationFrame: () => {}, matchMedia: () => ({ matches: false }), getComputedStyle: () => ({ position: 'static' }), innerHeight: 800,
  addEventListener: () => {}, URLSearchParams, performance: { now: () => 0 }, setInterval: () => 7, clearInterval: () => {},
  setTimeout: f => { differes.push(f); return 1; }, clearTimeout: () => {}, confirm: () => { confirmations++; return true; },
  console, Image: function () {}, TextEncoder, Blob: function (parts) { produits.push(Buffer.from(parts[0])); },
  URL: { createObjectURL: () => '', revokeObjectURL: () => {} }, Option: function (t, v) { this.text = t; this.value = v; },
};
contexte.window = contexte;
vm.createContext(contexte);
scripts.forEach((s, i) => vm.runInContext(s, contexte, { filename: `PharmaLED_Studio.html, script ${i + 1}` }));
for (let k = 0; k < 20 && differes.length; k++) differes.shift()();

const app = contexte.window.PharmaLEDApp, etat = app.etat;
const P = vm.runInContext('PharmaLED', contexte);
const exemples = P.scenariosExemples(vm.runInContext('DEFAUTS', contexte));
const message = () => String(elements.toast.textContent);
const ref = n => fs.readFileSync(path.join(RACINE, 'tests', n));
const exporter = () => { elements.telechargerUnique.onclick(); return produits.pop(); };
const fichier = (nom, octets) => ({ target: { files: [{ name: nom, arrayBuffer: async () => octets.buffer.slice(octets.byteOffset, octets.byteOffset + octets.length), text: async () => octets.toString('utf8') }], value: '' } });
const longueur = () => P.longueurScenario(etat.scenario);
const motif = (images, effet = 'fixe') => P.nouvelleScene(P.visuelMotif(exemples[0].scenes[0].visuel.grille, 'Croix'), effet, { images });

(async () => {
  console.log('Démarrage');
  verifie('le scénario « Croix de pharmacie » est chargé (3 scènes, 256 images)', etat.scenario.nom === 'Croix de pharmacie' && etat.scenario.scenes.length === 3 && longueur() === 256, `${etat.scenario.nom}, ${longueur()} images`);
  verifie('le logotype est dessiné en LED', /<svg[\s\S]*circle/.test(String(elements.logo.innerHTML)));

  console.log('Barre de budget');
  verifie('budget exactement plein (256 / 256) : vert, « plein »', elements.budget.className === 'budget plein' && String(elements.budgetTexte.textContent) === '16,38 s (256 images) : plein', `${elements.budget.className} / ${elements.budgetTexte.textContent}`);
  verifie('survol de l\'image 0 : numéro, temps et scène', app.infoBudget(0) === 'Image 0 à 0,00 s : scène 1, Croix (Apparition progressive)', app.infoBudget(0));
  verifie('survol de l\'image 100 : scène 3 (fixe)', /^Image 100 à 6,40 s : scène 3, Croix \(Image fixe\)$/.test(app.infoBudget(100)), app.infoBudget(100));

  console.log('Ajout qui ne tient pas : avertir avant');
  const dialogue = () => String(elements.dialogueAjoutTexte.textContent);
  app.ajouterScenes([motif(100)], 'essai');
  verifie('l\'ajout est suspendu et la fenêtre explique le temps restant', !!etat.ajoutEnAttente && longueur() === 256
    && dialogue().startsWith('Le budget est déjà plein ; l\'ajout (essai) dure 6,40 s (100 images), soit 6,40 s (100 images) de trop.'), dialogue());
  elements.ajoutAnnuler.onclick();
  verifie('« Annuler » : rien n\'est ajouté, message', !etat.ajoutEnAttente && longueur() === 256 && /Ajout annulé/.test(message()), message());
  app.ajouterScenes([motif(100)], 'essai');
  elements.ajoutAjuster.onclick();
  verifie('« Ajuster au budget » : ajouté puis tout tient dans 256 images', longueur() === 256 && etat.scenario.scenes.length === 4 && /Ajouté au scénario : essai\. Durées réduites/.test(message()), message());
  app.annuler();
  verifie('Ctrl+Z annule l\'ajout ajusté', longueur() === 256 && etat.scenario.scenes.length === 3);
  app.ajouterScenes([motif(300)], 'long');
  elements.ajoutRemplacer.onclick();
  verifie('« Remplacer le scénario » : seul l\'ajout reste', etat.scenario.scenes.length === 1 && longueur() === 300);
  verifie('dépassement : rouge, bloc « +44 images coupées : scène 1 », bouton « Ajuster au budget »', elements.budget.className === 'budget depasse'
    && elements.budgetCoupe.hidden === false && String(elements.budgetCoupe.textContent) === '+44 images coupées : scène 1' && elements.ajusterBudget.hidden === false, String(elements.budgetCoupe.textContent));
  elements.ajusterBudget.onclick();
  verifie('« Ajuster au budget » : 256 images, plus rien de coupé', longueur() === 256 && elements.budgetCoupe.hidden === true);

  console.log('Scénarios d\'exemple et bouclage');
  confirmations = 0;
  app.chargerExemple(exemples.find(e => e.nom === 'Mire de calibration'));
  verifie('remplacer un scénario modifié demande confirmation', confirmations === 1, `${confirmations}`);
  verifie('message de chargement', message() === 'Scénario chargé : Mire de calibration — 64 images répétées 4 fois (4,10 s)', message());
  verifie('passage à l\'aperçu et lecture lancée', location.hash === 'animation' && !!etat.lecture);
  verifie('budget de la mire : état « ok »', elements.budget.className === 'budget ok', elements.budget.className);
  verifie('boucle de la mire : « jouées 4 fois », reprise marquée (pas du remplissage)', String(elements.budgetTexte.textContent) === '4,10 s (64 images) jouées 4 fois = 16,38 s'
    && elements.budgetRemplissage.className === 'reprise' && elements.budgetRemplissage.style.left === '25%', String(elements.budgetTexte.textContent));
  verifie('survol d\'une reprise : numéro de lecture', app.infoBudget(200) === 'Image 200 à 12,80 s : 4e lecture, scène 1 (Mire)', app.infoBudget(200));
  confirmations = 0;
  app.chargerExemple(exemples[0]);
  verifie('remplacer un exemple non modifié ne demande pas de confirmation', confirmations === 0, `${confirmations}`);

  console.log('Fin du scénario (161 images = 10,30 s)');
  etat.scenario.scenes = [motif(161, 'apparition')]; etat.scenario.fin = 'noir'; app.choisirFin('tenir');
  const phrase = () => String(elements.finExplication.textContent);
  verifie('« Garder la dernière image » : phrase avec les vrais chiffres', phrase() === '6,08 s restantes : la dernière image reste affichée.', phrase());
  verifie('aperçu et export sur 256 images ; remplissage hachuré', P.deroulerScenario(etat.scenario).images.length === 256 && elements.budgetRemplissage.className === 'remplissage'
    && String(elements.budgetTexte.textContent) === '10,30 s (161 images), puis 6,08 s de remplissage : dernière image tenue (hachuré)', String(elements.budgetTexte.textContent));
  app.choisirFin('boucler');
  verifie('« Boucler » sans diviser 256 : avertissement et proposition d\'ajuster', /^Boucler : la 2e lecture sera coupée après 6,08 s\./.test(phrase()) && /attention/.test(elements.finExplication.className) && elements.passerAjuster.hidden === false, phrase());
  verifie('budget avec « Boucler » : « puis rejoué, coupé après 6,08 s »', String(elements.budgetTexte.textContent) === '10,30 s (161 images), puis rejoué, coupé après 6,08 s', String(elements.budgetTexte.textContent));
  elements.passerAjuster.onclick();
  verifie('« Passer à Ajuster pour boucler » : 128 images rejouées 2 fois, sans coupure', etat.scenario.fin === 'ajuster' && P.deroulerScenario(etat.scenario).longueur === 128 && /128 images\), rejoué 2 fois/.test(phrase()) && elements.passerAjuster.hidden === true, phrase());
  verifie('budget avec « Ajuster » : « 8,19 s (128 images) jouées 2 fois = 16,38 s »', String(elements.budgetTexte.textContent) === '8,19 s (128 images) jouées 2 fois = 16,38 s', String(elements.budgetTexte.textContent));
  verifie('la durée choisie de la scène n\'est pas modifiée', etat.scenario.scenes[0].images === 161);
  app.choisirFin('etirer');
  verifie('« Étirer pour remplir » : 256 images d\'animation, aucun remplissage', P.deroulerScenario(etat.scenario).longueur === 256 && elements.budgetRemplissage.hidden === true, phrase());
  app.choisirFin('noir');
  verifie('« Écran noir » : phrase et remplissage noir', phrase() === '6,08 s restantes : l\'écran reste noir jusqu\'à la reprise.' && app.infoBudget(200) === 'Image 200 à 12,80 s : remplissage, écran noir', app.infoBudget(200));
  app.annuler();
  verifie('Ctrl+Z annule le changement de fin', etat.scenario.fin === 'etirer', etat.scenario.fin);

  console.log('Fichiers');
  confirmations = 0;
  await elements.fichierBin.onchange(fichier('feu_pharmacie_8192.bin', ref('feu_pharmacie_8192.bin')));
  verifie('« Ouvrir un .bin » : message exact', message() === 'feu_pharmacie_8192.bin ouvert : 128 images répétées 2 fois (8,19 s)', message());
  verifie('« Ouvrir un .bin » : scène « images importées », aperçu lancé', etat.scenario.scenes[0].visuel.nom === 'Images importées' && location.hash === 'animation' && !!etat.lecture);
  verifie('« Ouvrir un .bin » puis exporter : fichier identique', Buffer.compare(exporter(), ref('feu_pharmacie_8192.bin')) === 0);
  elements.sauverProjet.onclick();
  const projet = produits.pop();
  verifie('« Enregistrer le projet » : format pharmaled-3', JSON.parse(projet.toString('utf8')).format === 'pharmaled-3');
  app.chargerExemple(exemples[1]);
  await elements.fichierProjet.onchange(fichier('projet_pharmaled.json', projet));
  verifie('« Ouvrir un projet » puis exporter : fichier identique', Buffer.compare(exporter(), ref('feu_pharmacie_8192.bin')) === 0, message());

  console.log('Galerie d\'effets (C3)');
  const cout = app.texteCout(64, 26);
  verifie('coût d\'un effet : « 4,10 s · 64 images », « dépasse de 2,43 s » si le budget restant ne suffit pas', cout.cout === '4,10 s · 64 images' && cout.depasse === 'dépasse de 2,43 s', JSON.stringify(cout));
  verifie('coût qui tient : pas de mention de dépassement', app.texteCout(32, 100).depasse === '');
  etat.resultat = { grille: exemples[0].scenes[0].visuel.grille, leds: 52, fidelite: null }; etat.image = { nom: 'Croix.png' };
  app.choisirEffetCreer('apparition');
  verifie('Créer : un clic choisit l\'effet, l\'aperçu et son résumé le suivent', etat.effetCreer === 'apparition' && /^Apparition progressive : 32 images de 64 ms = 2,05 s/.test(String(elements.resumeAnim.textContent)), String(elements.resumeAnim.textContent));
  const avantAjout = etat.scenario.scenes.length;
  elements.genererAnim.onclick();
  const ajoutee = etat.scenario.scenes[etat.scenario.scenes.length - 1];
  verifie('« Ajouter au scénario » ajoute la scène avec l\'effet choisi', etat.scenario.scenes.length === avantAjout + 1 && ajoutee.effet === 'apparition' && /Ajouté au scénario : Croix, Apparition progressive, 2,05 s/.test(message()), message());
  app.choisirEffetCreer('clignotement', { fois: 5 });
  elements.genererAnim.onclick();
  const cligne = etat.scenario.scenes[etat.scenario.scenes.length - 1];
  verifie('clignotement : le nombre de fois choisi sur la carte est repris (× 5)', cligne.effet === 'clignotement' && cligne.parametres.fois === 5 && cligne.images === 48, JSON.stringify(cligne.parametres));
  const derniere = etat.scenario.scenes.length - 1;
  app.ouvrirEffetsScene(derniere);
  verifie('liste des scènes : la galerie s\'ouvre pour la scène choisie', String(elements.dialogueEffetsTitre.textContent) === `Entrée de la scène ${derniere + 1} : Croix`, String(elements.dialogueEffetsTitre.textContent));
  app.choisirEffetScene('trace');
  verifie('changer l\'effet d\'une scène garde sa durée', etat.scenario.scenes[derniere].effet === 'trace' && etat.scenario.scenes[derniere].images === 48 && /Scène \d+ : entrée Tracé point par point, 3,07 s/.test(message()), message());
  const sourceApp = fs.readFileSync(path.join(RACINE, 'src', 'app.js'), 'utf8'), sourceHtml = fs.readFileSync(path.join(RACINE, 'src', 'index.html'), 'utf8');
  const affiches = [...sourceApp.matchAll(/[`'"][^`'"\n]*(?<![A-Za-z.])frames?(?![A-Za-z])[^`'"\n]*[`'"]/g)].map(m => m[0]).concat((sourceHtml.match(/>[^<]*\bframes?\b[^<]*</g) || []));
  verifie('vocabulaire : plus de « frames » dans les textes affichés', affiches.length === 0, affiches.join(' | '));

  console.log('Entrée, sortie, calque, rotation (C3b)');
  const croix = exemples[0].scenes[0].visuel.grille;
  etat.scenario.scenes = []; app.rafraichir();
  app.choisirEffetCreer('rotation', { mode: 'continu' });
  verifie('Créer : rotation « En continu » reprise dans le nom de l\'effet', etat.effetCreer === 'rotation' && /^Rotation/.test(String(elements.resumeAnim.textContent)) && /continu/.test(String(elements.resumeAnim.textContent)), String(elements.resumeAnim.textContent));
  elements.genererAnim.onclick();
  const tourne = etat.scenario.scenes[etat.scenario.scenes.length - 1];
  verifie('« Ajouter au scénario » : rotation continue, 64 images', tourne.effet === 'rotation' && tourne.parametres.mode === 'continu' && tourne.images === 64, JSON.stringify(tourne.parametres));
  verifie('rotation par quarts de tour sur la croix : « sans effet visible sur ce motif »', P.sansEffetVisible(croix, 'rotation', { mode: 'quarts', tours: 1 }, 64) === true && P.sansEffetVisible(croix, 'rotation', { mode: 'continu', tours: 1 }, 64) === false);
  verifie('galerie « Sortie » : sans Apparition ni Image fixe, avec « Aucune sortie » ; galerie « Entrée » : sans Disparition',
    !P.effetsPourRole('sortie').includes('apparition') && !P.effetsPourRole('sortie').includes('fixe') && !P.effetsPourRole('entree').includes('disparition') && P.effetsPourRole('entree').includes('rotation') && P.effetsPourRole('entree').includes('retournement'));
  etat.scenario.scenes = [motif(100, 'apparition')]; etat.scenario.fin = 'noir'; app.rafraichir();
  app.ouvrirEffetsScene(0, 'sortie');
  verifie('la galerie de sortie s\'ouvre pour la scène choisie', String(elements.dialogueEffetsTitre.textContent) === 'Sortie de la scène 1 : Croix', String(elements.dialogueEffetsTitre.textContent));
  app.choisirEffetScene('eclosion');
  const sortie = etat.scenario.scenes[0];
  verifie('sortie « Éclosion » : durée conservée, entrée 2,05 s, tenue 2,30 s, sortie 2,05 s', sortie.images === 100 && sortie.sortie && sortie.sortie.effet === 'eclosion'
    && JSON.stringify(P.partiesScene(sortie)) === JSON.stringify({ entree: 32, tenue: 36, sortie: 32 }) && /Scène 1 : sortie Éclosion/.test(message()), message());
  const imgsSortie = P.imagesDeScene(sortie);
  verifie('la sortie joue l\'éclosion à l\'envers : la scène finit éteinte', imgsSortie[99].every(v => !v) && imgsSortie[50].some(v => v));
  app.ouvrirEffetsScene(0, 'sortie'); app.choisirEffetScene(null);
  verifie('« Aucune sortie » : la scène redevient celle d\'avant (même fichier)', etat.scenario.scenes[0].sortie === null
    && JSON.stringify(P.imagesDeScene(etat.scenario.scenes[0])) === JSON.stringify(P.imagesDeScene(motif(100, 'apparition'))));
  app.basculerCalque(0);
  verifie('« + Texte en calque » ouvre le panneau du calque', etat.calqueOuvert === 0);
  app.definirCalque(0, { texte: 'PHARMACIE', mode: 'decoupe', hauteur: 'milieu', vitesse: 'normale', motif: 'etirer' });
  const avecCalque = etat.scenario.scenes[0];
  verifie('calque : la durée de la scène est celle du texte (140 images)', P.dureeScene(avecCalque) === 140 && P.imagesDeScene(avecCalque).length === 140, `${P.dureeScene(avecCalque)}`);
  verifie('calque : le message annonce la durée et l\'économie', /^Scène 1 : texte en calque « PHARMACIE », 8,96 s\. Le calque économise /.test(message()), message());
  verifie('« Ajuster au budget » ne raccourcit pas une scène à calque', P.ajustable(avecCalque) === false);
  app.definirCalque(0, null);
  verifie('« Retirer le calque » : la scène reprend sa durée', etat.scenario.scenes[0].calque === null && P.dureeScene(etat.scenario.scenes[0]) === 100 && message() === 'Scène 1 : calque retiré', message());
  const croixTexte = exemples.find(e => e.nom === 'Croix et texte');
  app.chargerExemple(croixTexte);
  verifie('exemple « Croix et texte » : 256 images, texte en découpe au milieu', P.deroulerScenario(etat.scenario).longueur === 256 && etat.scenario.scenes[0].calque.mode === 'decoupe' && etat.scenario.scenes[0].calque.hauteur === 'milieu');
  verifie('exemple « Croix et texte » : export vérifié sans erreur', P.verifierFichierUnique(exporter(), P.deroulerScenario(etat.scenario).images, etat.reglages) === 0);

  console.log('Budget de la fenêtre Entrée / Sortie');
  const texteDialogue = () => String(elements.dialogueAjoutTexte.textContent);
  verifie('« Croix et texte » : budget plein (256 images)', longueur() === 256);
  app.ouvrirEffetsScene(1, 'sortie');
  const avecConstruction = Object.assign({}, etat.scenario.scenes[1], { sortie: { effet: 'construction', parametres: {} }, images: 33 });
  verifie('carte « Construction » : 17 images de trop (« dépasse de 1,09 s »)', app.tropScene(1, avecConstruction) === 17, `${app.tropScene(1, avecConstruction)}`);
  app.choisirEffetScene('construction');
  verifie('sortie « Construction » sur budget plein : rien ne change sans avertissement', etat.scenario.scenes[1].sortie === null && etat.scenario.scenes[1].images === 16 && longueur() === 256
    && String(elements.dialogueAjoutTitre.textContent) === 'Ce changement ne tient pas dans le budget'
    && /la scène 2 passerait de 1,02 s \(16 images\) à 2,11 s \(33 images\), soit 1,09 s \(17 images\) de trop/.test(texteDialogue()), texteDialogue());
  verifie('impossible même en ajustant (texte à durée fixe) : « Ajuster » désactivé et expliqué, « Remplacer » caché', elements.ajoutAjuster.disabled === true && elements.ajoutRemplacer.hidden === true && /choisissez un effet plus court/.test(texteDialogue()));
  elements.ajoutAnnuler.onclick();
  verifie('« Annuler » : scénario inchangé, message', etat.scenario.scenes[1].sortie === null && longueur() === 256 && message() === 'Changement annulé : le scénario n\'a pas changé', message());
  etat.scenario.scenes = [motif(240), motif(16)]; app.rafraichir();
  app.ouvrirEffetsScene(1, 'sortie'); app.choisirEffetScene('construction');
  verifie('ajustement possible : « Ajuster au budget » actif', elements.ajoutAjuster.disabled === false && /« Ajuster au budget » raccourcit/.test(texteDialogue()), texteDialogue());
  elements.ajoutAjuster.onclick();
  verifie('« Ajuster au budget » : sortie appliquée, 256 images', etat.scenario.scenes[1].sortie.effet === 'construction' && etat.scenario.scenes[1].images >= 33 && longueur() === 256
    && /Scène 2 : sortie Construction progressive \(comme la croix\), .* Durées réduites proportionnellement/.test(message()), message());
  app.annuler();
  verifie('Ctrl+Z annule le changement et l\'ajustement d\'un coup', etat.scenario.scenes[1].sortie === null && etat.scenario.scenes[0].images === 240 && longueur() === 256);
  app.ouvrirEffetsScene(1, 'entree'); app.choisirEffetScene('eclosion');
  verifie('changement qui ne rallonge pas : appliqué sans fenêtre', etat.scenario.scenes[1].effet === 'eclosion' && etat.scenario.scenes[1].images === 16, message());
  elements.genererAnim.onclick();
  verifie('un ajout qui dépasse reprend le titre et les boutons de l\'ajout', String(elements.dialogueAjoutTitre.textContent) === 'Cet ajout ne tient pas dans le budget' && elements.ajoutRemplacer.hidden === false && elements.ajoutAjuster.disabled === false);
  elements.ajoutAnnuler.onclick();

  console.log('Effets C3c sur les cartes (Créer)');
  etat.scenario.scenes = []; app.rafraichir();
  etat.resultat = { grille: exemples[0].scenes[0].visuel.grille, leds: 156, fidelite: null }; etat.image = { nom: 'Croix.png' };
  app.choisirEffetCreer('quarts', { mode: 'cumulatif' });
  verifie('Quarts : réglage « Cumulatif » repris dans le résumé', /^Quarts \(cumulatif\) : 64 images/.test(String(elements.resumeAnim.textContent)), String(elements.resumeAnim.textContent));
  elements.genererAnim.onclick();
  const q = etat.scenario.scenes[0];
  verifie('« Ajouter au scénario » : scène Quarts cumulatif', q.effet === 'quarts' && q.parametres.mode === 'cumulatif' && q.images === 64, JSON.stringify(q.parametres));
  app.choisirEffetCreer('spirale', { sens: 'dehors' }); app.choisirEffetCreer('quarts');
  verifie('le réglage de chaque effet est gardé quand on change d\'effet', /^Quarts \(cumulatif\)/.test(String(elements.resumeAnim.textContent)));
  app.choisirEffetCreer('spirale'); elements.genererAnim.onclick();
  verifie('Spirale « Depuis le centre » ajoutée', etat.scenario.scenes[1].effet === 'spirale' && etat.scenario.scenes[1].parametres.sens === 'dehors');

  console.log('Mes visuels');
  verifie('le visuel ajouté est gardé dans Mes visuels (une seule fois)', app.mesVisuels().length === 1 && app.mesVisuels()[0].nom === 'Croix' && app.mesVisuels()[0].grille === P.versHex(exemples[0].scenes[0].visuel.grille), JSON.stringify(app.mesVisuels()));
  verifie('stockage : clé versionnée pharmaled.mesVisuels.v1', 'pharmaled.mesVisuels.v1' in contexte.localStorage.donnees);
  etat.resultat = null; etat.image = null;
  app.reprendreVisuel(0);
  verifie('un clic reprend le visuel : grille, bouton « Ajouter » actif, message', P.egal(etat.resultat.grille, exemples[0].scenes[0].visuel.grille) && elements.genererAnim.disabled === false
    && /Visuel « Croix » repris/.test(message()), message());
  app.choisirEffetCreer('zoom'); elements.genererAnim.onclick();
  verifie('le visuel repris s\'ajoute au scénario avec l\'effet choisi', etat.scenario.scenes[2].effet === 'zoom' && etat.scenario.scenes[2].visuel.nom === 'Croix');
  confirmations = 0; app.retirerVisuel(0);
  verifie('retirer un visuel demande confirmation', confirmations === 1 && app.mesVisuels().length === 0);

  console.log('Mes scénarios');
  elements.enregistrerMonScenario.onclick();
  verifie('« Enregistrer dans Mes scénarios » demande un nom', String(elements.dialogueNomTitre.textContent) === 'Enregistrer dans Mes scénarios');
  elements.saisieNom.value = '   '; elements.formNom.onsubmit({ preventDefault() {} });
  verifie('nom vide : refusé avec une explication', elements.erreurNom.hidden === false && app.mesScenarios().length === 0);
  elements.saisieNom.value = 'Essai Denny'; elements.formNom.onsubmit({ preventDefault() {} });
  verifie('enregistré sous son nom, message rappelant « Enregistrer le projet »', app.mesScenarios().length === 1 && app.mesScenarios()[0].nom === 'Essai Denny'
    && /Enregistrer le projet/.test(message()) && 'pharmaled.mesScenarios.v1' in contexte.localStorage.donnees, message());
  const imagesEnregistrees = P.deroulerScenario(etat.scenario).images;
  confirmations = 0; app.enregistrerMonScenario('Essai Denny');
  verifie('même nom : confirmation avant de remplacer', confirmations === 1 && app.mesScenarios().length === 1);
  app.chargerExemple(exemples[0]);
  confirmations = 0; app.chargerMonScenario(0);
  verifie('un clic recharge le scénario à l\'identique', P.deroulerScenario(etat.scenario).images.every((g, k) => P.egal(g, imagesEnregistrees[k])) && etat.exemple === 'mien:Essai Denny' && /Scénario chargé : Essai Denny/.test(message()), message());
  app.enregistrerMonScenario('Autre');
  verifie('renommer vers un nom déjà pris : refusé', app.renommerMonScenario(0, 'Essai Denny') === false && /existe déjà/.test(message()));
  verifie('renommer', app.renommerMonScenario(0, 'Garde du samedi') === true && app.mesScenarios().map(m => m.nom).join() === 'Garde du samedi,Essai Denny', app.mesScenarios().map(m => m.nom).join());
  confirmations = 0;
  verifie('supprimer demande confirmation', app.supprimerMonScenario(1) === true && confirmations === 1 && app.mesScenarios().length === 1);

  console.log('Envoyer vers Proteus');
  verifie('sans l\'API (navigateur factice) : bouton caché, phrase « utilisez Télécharger »', elements.envoyerProteus.hidden === true && /utilisez « Télécharger »/.test(String(elements.envoiDossier.textContent)));
  const ecrits = []; let choix = 0, droit = 'granted';
  const dossier = nom => ({ name: nom, queryPermission: async () => droit, requestPermission: async () => droit,
    getFileHandle: async (f, o) => ({ createWritable: async () => { const w = { parts: [], write: async d => w.parts.push(Buffer.from(d)), close: async () => ecrits.push({ dossier: nom, fichier: f, cree: o.create, octets: Buffer.concat(w.parts) }) }; return w; } }) });
  contexte.showDirectoryPicker = async () => { choix++; return dossier('0'); };
  app.oublierDossier();
  const attendu = exporter();
  await app.envoyerVersProteus();
  verifie('1er envoi : le dossier est demandé, feu_pharmacie_8192.bin est écrit, identique au téléchargement', choix === 1 && ecrits.length === 1 && ecrits[0].fichier === 'feu_pharmacie_8192.bin'
    && Buffer.compare(ecrits[0].octets, attendu) === 0 && /remplacé dans le dossier « 0 »/.test(message()), message());
  await app.envoyerVersProteus();
  verifie('2e envoi : même dossier sans le redemander, fichier remplacé (même nom)', choix === 1 && ecrits.length === 2 && ecrits[1].fichier === 'feu_pharmacie_8192.bin');
  verifie('le dossier choisi est affiché, avec « Changer de dossier »', /Dossier choisi : « 0 »/.test(String(elements.envoiDossier.textContent)) && elements.changerDossier.hidden === false);
  app.oublierDossier(); contexte.showDirectoryPicker = async () => { choix++; return dossier('Documents'); };
  await app.envoyerVersProteus();
  verifie('dossier qui ne s\'appelle pas « 0 » : avertissement', /attention : le projet Proteus lit le dossier « 0 »/.test(String(elements.envoiDossier.textContent)));
  app.oublierDossier(); contexte.showDirectoryPicker = async () => { throw Object.assign(new Error('annulé'), { name: 'AbortError' }); };
  const avantAnnul = produits.length; await app.envoyerVersProteus();
  verifie('dossier non choisi (Annuler) : rien n\'est écrit ni téléchargé', produits.length === avantAnnul && message() === 'Aucun dossier choisi : rien n\'a été écrit.', message());
  contexte.showDirectoryPicker = async () => dossier('0'); droit = 'denied'; app.oublierDossier();
  const avantRefus = ecrits.length; await app.envoyerVersProteus();
  verifie('autorisation refusée : téléchargement à la place, avec une phrase qui l\'explique', ecrits.length === avantRefus && Buffer.compare(produits.pop(), attendu) === 0
    && /refusée \(NotAllowedError\) : le fichier a été téléchargé à la place/.test(String(elements.envoiDossier.textContent)), String(elements.envoiDossier.textContent));
  delete contexte.showDirectoryPicker; app.oublierDossier();

  console.log('Exporter : « Télécharger » d\'abord (C4a)');
  const source = fs.readFileSync(path.join(RACINE, 'src', 'index.html'), 'utf8');
  verifie('« Télécharger feu_pharmacie_8192.bin » est le bouton principal ; « Envoyer vers Proteus » est discret, en dessous',
    /class="btn principal grand" id="telechargerUnique"/.test(source) && /class="btn tertiaire" id="envoyerProteus"/.test(source)
    && source.indexOf('id="telechargerUnique"') < source.indexOf('id="envoyerProteus"'));
  verifie('ligne d\'aide sous le bouton : nom exact, « Toujours demander où enregistrer », dossier 0',
    source.includes('Le nom doit rester exactement <code>feu_pharmacie_8192.bin</code> : c\'est celui que lisent les 4 EPROM dans Proteus. Pour éviter les copies « (1) », activez dans le navigateur « Toujours demander où enregistrer », puis enregistrez directement dans le dossier <code>0</code> en remplaçant l\'ancien fichier.'));

  console.log('Pictogrammes (C4a)');
  etat.scenario.scenes = []; app.rafraichir();
  const PIC = P.pictogrammesDe(vm.runInContext('DEFAUTS', contexte)), grillePic = nom => PIC.find(p => p.nom === nom).grille;
  verifie('18 pictogrammes dans l\'onglet', app.PICTOS.length === 18 && app.PICTOS[0].nom === 'Croix pleine');
  app.prendrePicto('Caducée');
  verifie('un clic prend le pictogramme comme visuel : grille, « Ajouter » actif, message', P.egal(etat.resultat.grille, grillePic('Caducée')) && elements.genererAnim.disabled === false
    && etat.pictoChoisi === 'Caducée' && /Pictogramme « Caducée » : \d+ LED allumées/.test(String(elements.constatPicto.textContent)) && /Pictogramme « Caducée » choisi/.test(message()), message());
  app.choisirEffetCreer('saut'); elements.genererAnim.onclick();
  verifie('« Ajouter au scénario » : scène Caducée avec l\'effet Saut', etat.scenario.scenes[0].visuel.nom === 'Caducée' && etat.scenario.scenes[0].effet === 'saut' && etat.scenario.scenes[0].images === 64);
  app.prendrePicto('Électrocardiogramme'); app.choisirEffetCreer('defilement', { mode: 'boucle' });
  verifie('défilement « En boucle » réglé sur la carte, nommé dans le résumé', /^Défilement en boucle : 64 images/.test(String(elements.resumeAnim.textContent)), String(elements.resumeAnim.textContent));
  app.choisirEffetCreer('defilement', { mode: 'traverse' });

  console.log('Carte à deux faces (C4a)');
  app.ouvrirEffetsScene(0, 'sortie'); app.choisirEffetScene('retourner', {});
  verifie('« Retourner vers… » : la fenêtre du verso s\'ouvre d\'abord, la scène ne change pas encore', etat.scenario.scenes[0].sortie === null);
  verifie('texte trop large sans « puis défiler » : refusé avec l\'explication', app.appliquerVerso({ texte: 'PHARMACIE', police: 'petit' }) === false && elements.versoErreur.hidden === false
    && /53 colonnes.*puis défiler/.test(String(elements.versoErreur.textContent)) && etat.scenario.scenes[0].sortie === null, String(elements.versoErreur.textContent));
  verifie('texte vide : refusé', app.appliquerVerso({ texte: '  ', police: 'petit' }) === false && /Tapez un texte court/.test(String(elements.versoErreur.textContent)));
  verifie('un clic sur la lune : sortie « Retournement vers « Lune » »', app.appliquerVerso({ nom: 'Lune', grille: P.versHex(grillePic('Lune')) }) === true
    && etat.scenario.scenes[0].sortie.effet === 'retourner' && etat.scenario.scenes[0].sortie.parametres.verso.nom === 'Lune' && /sortie Retournement vers « Lune »/.test(message()), message());
  const finRecto = P.imagesDeScene(etat.scenario.scenes[0]).pop();
  verifie('la scène finit sur la lune entière', P.egal(finRecto, grillePic('Lune')));
  app.continuerSurVerso(0);
  verifie('« Continuer sur le verso » : la scène 2 est la lune, image fixe, sans effet d\'entrée, juste après',
    etat.scenario.scenes.length === 2 && etat.scenario.scenes[1].visuel.nom === 'Lune' && etat.scenario.scenes[1].effet === 'fixe' && P.egal(P.imagesDeScene(etat.scenario.scenes[1])[0], finRecto)
    && /sur le verso de la scène 1/.test(message()), message());
  app.ouvrirEffetsScene(1, 'sortie');
  verifie('« puis défiler » : PHARMACIE accepté, le défilement suit le retournement', app.appliquerVerso({ texte: 'PHARMACIE', police: 'normal' }, true) === true
    && P.imagesDefilementVerso(etat.scenario.scenes[1].sortie.parametres).length === 106 && P.partiesScene(etat.scenario.scenes[1]).sortie >= 114, message());
  verifie('nom de la sortie : « puis défiler »', /Retournement vers le texte « PHARMACIE », puis défiler/.test(app.infoBudget(P.dureeScene(etat.scenario.scenes[0]))), app.infoBudget(P.dureeScene(etat.scenario.scenes[0])));

  console.log('Garder ce visuel (C4a)');
  contexte.localStorage.donnees['pharmaled.mesVisuels.v1'] = '[]';
  app.chargerExemple(exemples.find(e => e.nom === 'Ambulance'));
  app.garderVisuelScene(1);
  verifie('« Garder ce visuel » : le gyrophare rejoint Mes visuels', app.mesVisuels().length === 1 && app.mesVisuels()[0].nom === 'Gyrophare' && /« Gyrophare » gardé dans Mes visuels/.test(message()), message());
  app.garderVisuelScene(1);
  verifie('une 2e fois : pas de doublon, message', app.mesVisuels().length === 1 && /déjà dans Mes visuels/.test(message()), message());

  console.log('Texte en volume (C4a)');
  etat.scenario.scenes = []; app.rafraichir();
  elements.texteSaisie.value = 'PHARMACIE'; elements.texteEffet.value = 'volume'; elements.volForme.value = 'cube'; elements.volAxe.value = 'vertical';
  elements.volSens.value = 'haut'; elements.volFaces.value = 'mot'; elements.texteVitesse.value = 'normale';
  app.majTexte();
  verifie('par mot, « PHARMACIE » ne tient pas sur une face : refusé, « Ajouter » désactivé', /53 colonnes/.test(String(etat.animTexte.erreur)) && elements.placerTexte.disabled === true && elements.reglagesVolume.hidden === false);
  elements.volFaces.value = 'lettre'; app.majTexte();
  verifie('par lettre : accepté, 200 images (9 faces de 16 images, 8 rotations de 7)', !etat.animTexte.erreur && etat.animTexte.images === 200 && elements.placerTexte.disabled === false, `${etat.animTexte.images}`);
  elements.placerTexte.onclick();
  const vol = etat.scenario.scenes[0];
  verifie('scène ajoutée avec ses réglages (cube, vers le haut, par lettre)', vol.effet === 'volume' && vol.parametres.forme === 'cube' && vol.parametres.sens === 'haut' && vol.parametres.faces === 'lettre' && P.dureeScene(vol) === 200);
  verifie('nom dans la barre de budget', /Volume \(cube, vers le haut\)/.test(app.infoBudget(0)), app.infoBudget(0));
  verifie('liste des scènes : « par mot » refusé avec l\'explication, scène inchangée', app.changerTexte(0, sc => { sc.parametres.faces = 'mot'; }) === false && /Réglage refusé : « PHARMACIE » fait 53 colonnes/.test(message()) && etat.scenario.scenes[0].parametres.faces === 'lettre', message());
  verifie('liste des scènes : passer au cylindre (vertical : 9 lettres de 16 lignes et 6 lignes de blanc, 2 images par ligne)', app.changerTexte(0, sc => { sc.parametres.forme = 'cylindre'; }) === true && P.dureeScene(etat.scenario.scenes[0]) === (9 * 16 + 6) * 2, `${P.dureeScene(etat.scenario.scenes[0])}`);
  elements.volAxe.value = 'horizontal'; elements.volSens.value = 'haut'; app.majTexte();
  verifie('changer d\'axe ramène un sens de cet axe', String(elements.volSens.value) === 'gauche', String(elements.volSens.value));
  elements.texteEffet.value = 'defilement'; app.majTexte();
  verifie('hors volume : réglages du volume cachés', elements.reglagesVolume.hidden === true);
  app.chargerExemple(exemples.find(e => e.nom === 'Recto verso'));
  verifie('exemple « Recto verso » : 256 images, export vérifié sans erreur', P.deroulerScenario(etat.scenario).longueur === 256 && P.verifierFichierUnique(exporter(), P.deroulerScenario(etat.scenario).images, etat.reglages) === 0);

  console.log('Retournement en deux modes, sortie dans Créer, bandeau du budget (C4b)');
  {
    const croixB = exemples[0].scenes[0].visuel.grille, luneB = grillePic('Lune'), coeurB = grillePic('Cœur');
    const resume = () => String(elements.resumeAnim.textContent), etatCreer = () => JSON.stringify([etat.effetCreer, etat.sortieCreer]);
    etat.resultat = { grille: croixB, leds: 52, fidelite: null }; etat.image = { nom: 'Croix.png' };
    etat.scenario.scenes = []; app.rafraichir();
    app.choisirRoleCreer('entree'); app.choisirEffetCreer('apparition');
    verifie('scénario vide : pas de bandeau au-dessus de la galerie', elements.pleinCreer.hidden === true);
    const avant = etatCreer();
    app.choisirEffetCreer('retourner', {});
    verifie('Créer, carte Retournement « Vers un autre visuel » : le choix du verso s\'ouvre d\'abord, rien ne change', etat.versoCible === 'creer' && etatCreer() === avant);
    elements.versoAnnuler.onclick();
    verifie('Annuler le verso : rien ne change, et on le dit', etatCreer() === avant && /Aucun verso choisi : rien n'a changé/.test(message()), message());
    app.choisirEffetCreer('retourner', {});
    verifie('verso « Lune » : image fixe puis la sortie existante « retourner » ; résumé et sélecteur nommés « Retournement »',
      app.appliquerVerso({ nom: 'Lune', grille: P.versHex(luneB) }) === true && etat.effetCreer === 'fixe' && etat.sortieCreer.effet === 'retourner'
      && etat.sortieCreer.parametres.verso.nom === 'Lune' && /^Retournement vers « Lune » : \d+ images/.test(resume()) && String(elements.roleCreerEntree.textContent) === 'Entrée : Retournement'
      && String(elements.roleCreerSortie.textContent) === 'Sortie : Retournement', resume());
    const eg = app.etatGalerie({ effet: etat.effetCreer, parametres: {}, sortie: etat.sortieCreer }, 'entree');
    verifie('galerie : la carte « Retournement » est choisie, en mode « vers »', eg.choisi === 'retournement' && eg.retournement.mode === 'vers' && eg.retournement.parametres.verso.nom === 'Lune');
    elements.genererAnim.onclick();
    const rv = etat.scenario.scenes[etat.scenario.scenes.length - 1];
    verifie('« Ajouter au scénario » : scène au format habituel (fixe + sortie), qui finit sur la lune',
      rv.effet === 'fixe' && rv.sortie.effet === 'retourner' && P.egal(P.imagesDeScene(rv).pop(), luneB) && P.egal(P.imagesDeScene(rv)[0], croixB)
      && Object.keys(rv).sort().join() === 'calque,effet,images,parametres,sortie,visuel', Object.keys(rv).join());
    app.choisirEffetCreer('dissolution');
    verifie('une autre carte d\'entrée remplace tout le « Retournement vers… »', etat.effetCreer === 'dissolution' && etat.sortieCreer === null);
    app.choisirEffetCreer('retournement', {}, true);
    verifie('« Sur lui-même » : l\'effet retournement, nommé « Retournement sur lui-même »', etat.effetCreer === 'retournement' && etat.sortieCreer === null && /^Retournement sur lui-même : /.test(resume()), resume());
    app.choisirEffetCreer('dissolution');
    app.choisirRoleCreer('sortie'); app.choisirEffetCreer('pluie');
    verifie('Créer, rôle « Sortie » : la galerie choisit la sortie, l\'entrée reste', etat.effetCreer === 'dissolution' && etat.sortieCreer.effet === 'pluie'
      && /^Dissolution, puis Pluie : 112 images/.test(resume()) && String(elements.roleCreerSortie.textContent) === 'Sortie : Pluie', resume());
    elements.genererAnim.onclick();
    const ds = etat.scenario.scenes[etat.scenario.scenes.length - 1];
    verifie('scène ajoutée avec son entrée et sa sortie (48 + 64 images, sans tenue)', ds.effet === 'dissolution' && ds.sortie.effet === 'pluie' && ds.images === 112
      && P.partiesScene(ds).tenue === 0, JSON.stringify(P.partiesScene(ds)));
    app.choisirEffetCreer('retourner', {});
    app.appliquerVerso({ nom: 'Cœur', grille: P.versHex(coeurB) });
    verifie('en sortie, « Vers un autre visuel » : « Dissolution, puis Retournement vers « Cœur » »', etat.effetCreer === 'dissolution' && etat.sortieCreer.effet === 'retourner'
      && /^Dissolution, puis Retournement vers « Cœur »/.test(resume()), resume());
    app.choisirEffetCreer(null);
    verifie('« Aucune sortie »', etat.sortieCreer === null && String(elements.roleCreerSortie.textContent) === 'Sortie : aucune');
    app.choisirRoleCreer('entree');

    const i = etat.scenario.scenes.indexOf(rv);
    app.ouvrirEffetsScene(i, 'entree'); app.choisirEffetScene('retournement');
    verifie('scène existante : « Sur lui-même » remplace le « Retournement vers… » (sortie comprise)', etat.scenario.scenes[i].effet === 'retournement' && etat.scenario.scenes[i].sortie === null
      && /entrée Retournement sur lui-même/.test(message()), message());
    app.choisirEffetScene('retourner', {});
    verifie('scène existante, entrée « Vers un autre visuel » : le verso d\'abord', etat.versoCible === 'scene' && etat.scenario.scenes[i].effet === 'retournement');
    app.appliquerVerso({ nom: 'Cœur', grille: P.versHex(coeurB) });
    const sv = etat.scenario.scenes[i], egs = app.etatGalerie(sv, 'entree'), ego = app.etatGalerie(sv, 'sortie');
    verifie('… puis image fixe + sortie « retourner » ; les deux galeries montrent « Retournement » en mode « vers »', sv.effet === 'fixe' && sv.sortie.effet === 'retourner'
      && egs.choisi === 'retournement' && egs.retournement.mode === 'vers' && ego.choisi === 'retournement' && ego.retournement.mode === 'vers');
    app.fermerEffets && app.fermerEffets();

    etat.scenario.scenes = [motif(256)]; app.rafraichir();
    verifie('scénario plein : un seul bandeau au-dessus de la galerie de Créer', elements.pleinCreer.hidden === false
      && /^Le scénario est plein \(16,38 s\)\. Cette scène ne tiendra pas : à l'ajout, « Ajuster au budget »/.test(String(elements.pleinCreer.textContent)), String(elements.pleinCreer.textContent));
    etat.scenario.scenes = [motif(250), motif(6)]; app.rafraichir();
    app.ouvrirEffetsScene(1, 'entree');
    verifie('fenêtre d\'une scène, budget plein : bandeau au-dessus de la galerie', elements.pleinScene.hidden === false
      && /^Le scénario est plein \(16,38 s\)\. Un effet plus long que l'actuel ne tiendra pas/.test(String(elements.pleinScene.textContent)), String(elements.pleinScene.textContent));
    etat.scenario.scenes = [motif(200)]; app.rafraichir();
    verifie('il reste 3,58 s : le bandeau le dit (des effets sont plus longs)', elements.pleinCreer.hidden === false && /^Il reste 3,58 s dans le budget\./.test(String(elements.pleinCreer.textContent)), String(elements.pleinCreer.textContent));
    const srcApp = fs.readFileSync(path.join(RACINE, 'src', 'app.js'), 'utf8');
    verifie('les cartes ne portent plus « dépasse de … » en rouge', !/class="depasse"/.test(srcApp) && !/\.carte-effet \.depasse/.test(fs.readFileSync(path.join(RACINE, 'src', 'style.css'), 'utf8')));
    verifie('bulle d\'aide de la carte : les deux modes en une phrase', /Retournement : \$\{P\.AIDE_RETOURNEMENT\}/.test(srcApp) && /Sur lui-même/.test(P.AIDE_RETOURNEMENT));
  }

  console.log('Nouveaux effets et familles (C6)');
  {
    const croixM = exemples[0].scenes[0].visuel.grille, luneM = { nom: 'Lune', grille: P.versHex(grillePic('Lune')) }, resumeM = () => String(elements.resumeAnim.textContent);
    etat.resultat = { grille: croixM, leds: 156, fidelite: null }; etat.image = { nom: 'Croix.png' };
    etat.scenario.scenes = []; app.rafraichir(); app.choisirRoleCreer('sortie'); app.choisirEffetCreer(null); app.choisirRoleCreer('entree');
    for (const e of ['feuArtifice', 'averse', 'adn']) app.choisirEffetCreer(e);
    verifie('un clic sur une carte choisit l\'effet, le résumé le nomme', etat.effetCreer === 'adn' && /^ADN : 80 images/.test(resumeM()), resumeM());
    app.choisirEffetCreer('metamorphose');
    verifie('Métamorphose : choisie tout de suite, sans fenêtre', etat.effetCreer === 'metamorphose' && /^Métamorphose : 48 images/.test(resumeM()), resumeM());
    etat.versoCible = 'creer'; app.ouvrirVerso({}, 'metamorphose');
    verifie('« Autre dessin… » : la fenêtre parle de métamorphose, sans sens ni défilement', String(elements.dialogueVersoTitre.textContent) === 'Métamorphose depuis…'
      && elements.versoSensChoix.hidden === true && elements.versoDefilerChoix.hidden === true);
    verifie('un texte trop large est refusé avec une explication adaptée', app.appliquerVerso({ texte: 'PHARMACIE' }) === false && /2 lettres au plus/.test(String(elements.versoErreur.textContent)), String(elements.versoErreur.textContent));
    verifie('le dessin choisi devient le départ', app.appliquerVerso(luneM) === true && etat.effetCreer === 'metamorphose' && /^Métamorphose avec « Lune »/.test(resumeM()), resumeM());
    app.ouvrirVerso({}, 'retourner');
    verifie('la fenêtre du verso retrouve ses réglages pour « Retournement »', String(elements.dialogueVersoTitre.textContent) === 'Retournement vers…' && elements.versoSensChoix.hidden === false && elements.versoDefilerChoix.hidden === false);
    elements.versoAnnuler.onclick();
    elements.genererAnim.onclick();
    app.ouvrirEffetsScene(0, 'sortie'); etat.versoCible = 'scene'; app.ouvrirVerso({}, 'metamorphose'); app.appliquerVerso(luneM);
    const sm = etat.scenario.scenes[0];
    verifie('scène existante : sortie « Métamorphose » vers la lune', sm.sortie.effet === 'metamorphose' && P.egal(P.imagesDeScene(sm).pop(), grillePic('Lune')));
    app.continuerSurVerso(0);
    verifie('« Continuer sur « Lune » » : la scène suivante part de la lune', etat.scenario.scenes.length === 2 && etat.scenario.scenes[1].visuel.nom === 'Lune' && etat.scenario.scenes[1].effet === 'fixe');
    app.fermerEffets && app.fermerEffets();
    app.choisirRoleCreer('entree'); app.choisirEffetCreer('cube'); etat.versoCible = 'creer'; app.ouvrirVerso({}, 'cube');
    verifie('Cube : « Autre dessin… » ouvre la fenêtre à son nom, sans sens ni défilement', String(elements.dialogueVersoTitre.textContent) === 'L\'autre dessin du cube' && elements.versoSensChoix.hidden === true);
    verifie('le dessin choisi va sur les autres faces', app.appliquerVerso(luneM) === true && etat.effetCreer === 'cube' && /^Cube avec « Lune » : 64 images/.test(resumeM()), resumeM());
    for (const nom of ['Magie', 'Santé', 'Espace 3D', 'Gélule gloutonne']) { app.chargerExemple(exemples.find(e => e.nom === nom)); verifie(`exemple « ${nom} » : export vérifié sans erreur`, P.verifierFichierUnique(exporter(), P.deroulerScenario(etat.scenario).images, etat.reglages) === 0); }
  }

  console.log('Familles d\'effets repliables');
  {
    etat.scenario.scenes = []; app.rafraichir();
    app.choisirRoleCreer('entree'); app.choisirEffetCreer('construction');
    const g = app.galerieDe('galerieEffets'), ouvertes = () => g.familles.filter(f => f.cartes.hidden === false).map(f => f.nom).join();
    if (g.ouverte) app.basculerFamille(g, g.ouverte);
    verifie('au départ, les 6 familles sont repliées et seuls leurs aperçus sont animés', g.familles.map(f => f.nom).join() === 'Magie,3D,Jeux,Santé,Mouvement,Simples' && ouvertes() === '' && g.cartes.length === 6, `${ouvertes()} / ${g.cartes.length}`);
    app.basculerFamille(g, 'Magie');
    verifie('un clic déroule la famille et ses cartes', ouvertes() === 'Magie' && g.cartes.length === 6 + 8, `${ouvertes()} / ${g.cartes.length}`);
    app.basculerFamille(g, 'Santé');
    verifie('ouvrir une autre famille referme la première', ouvertes() === 'Santé' && g.cartes.length === 6 + 7, `${ouvertes()} / ${g.cartes.length}`);
    app.choisirEffetCreer('adn');
    verifie('choisir un effet laisse sa famille ouverte', ouvertes() === 'Santé' && etat.effetCreer === 'adn');
    app.choisirRoleCreer('sortie');
    verifie('en sortie, « Aucune sortie » reste visible au-dessus des familles', g.fixes.length === 1 && g.familles.length === 6 && ouvertes() === 'Santé');
    app.choisirRoleCreer('entree'); app.basculerFamille(g, 'Santé');
    verifie('un second clic replie la famille', ouvertes() === '' && g.cartes.length === 6);
    etat.scenario.scenes = [motif(200)]; app.rafraichir();
    verifie('familles repliées : le bandeau du budget prévient quand même', elements.pleinCreer.hidden === false);
  }

  console.log('Onglet Image : réglages simplifiés (C4c)');
  {
    const html = fs.readFileSync(path.join(RACINE, 'src', 'index.html'), 'utf8');
    const essentiels = html.slice(html.indexOf('id="reglagesImage"'), html.indexOf('id="avancesImage"'));
    const avances = html.slice(html.indexOf('id="avancesImage"'), html.indexOf('</details>', html.indexOf('id="avancesImage"')));
    verifie('3 réglages visibles : Rendu, Épaisseur, Marge', (essentiels.match(/class="reglage"/g) || []).length === 3 && /id="o_rendu"/.test(essentiels) && /id="o_epaisseur"/.test(essentiels) && /id="o_marge"/.test(essentiels) && /plus fin<\/span><span>plus épais/.test(essentiels));
    verifie('le reste est dans « Réglages avancés », replié', /<details class="avances-image" id="avancesImage">\s*<summary>Réglages avancés<\/summary>/.test(html)
      && (avances.match(/id="o_\w+"/g) || []).join() === ['source', 'cadrage', 'sensibilite', 'detail', 'traitsFins', 'ombres', 'proportions', 'inverser'].map(x => `id="o_${x}"`).join() && !/o_remplissage/.test(html));
    const bulles = (html.match(/class="bulle"/g) || []).length, aides = [...html.matchAll(/<p class="aide-reglage" hidden>([^<]+)<\/p>/g)].map(m => m[1]);
    verifie('chaque réglage a sa bulle d\'aide (11)', bulles === 11 && aides.length === 11, `${bulles} bulles, ${aides.length} aides`);
    verifie('bulle « Objet à isoler » : quand s\'en servir', aides.includes('Si le fond est pris pour l\'objet, choisissez Objet sombre ou Objet clair.'));
    const auto = () => elements.reglagesAuto.disabled === true;
    verifie('au départ : Rendu automatique, épaisseur normale, bouton « Revenir… » sans effet donc désactivé',
      elements.o_rendu.value === 'auto' && +elements.o_epaisseur.value === 50 && String(elements.v_epaisseurImage.textContent) === 'normale' && auto() && P.optionsParDefaut(etat.options));
    app.choisirRendu('photo');
    verifie('Rendu « Photo » = zones claires, bouton « Revenir… » actif',
      etat.options.mode === 'lumiere' && elements.reglagesAuto.disabled === false);
    app.choisirEpaisseur(70);
    verifie('« plus épais » : seuil abaissé (remplissage 30), valeur « +4 »', etat.options.remplissage === 30 && String(elements.v_epaisseurImage.textContent) === '+4');
    app.choisirEpaisseur(35);
    verifie('« plus fin » : seuil relevé (remplissage 65), valeur « −3 »', etat.options.remplissage === 65 && String(elements.v_epaisseurImage.textContent) === '−3');
    app.choisirRendu('points');
    verifie('Rendu « Photo en points » = tramage, affiché dans la liste', etat.options.mode === 'trame' && elements.o_rendu.value === 'points');
    app.changerOption('marge', 2); app.changerOption('inverser', true);
    app.reglagesAutomatiques();
    verifie('« Revenir aux réglages automatiques » : toutes les options par défaut, commandes remises, bouton désactivé',
      P.optionsParDefaut(etat.options) && elements.o_rendu.value === 'auto' && +elements.o_epaisseur.value === 50
      && String(elements.o_marge.value) === '0' && String(elements.v_marge.textContent) === '0 LED' && auto());
  }

  console.log('Comment ça marche (C5)');
  {
    const html = fs.readFileSync(path.join(RACINE, 'src', 'index.html'), 'utf8');
    verifie('panneau replié « Comment ça marche », chaîne en 5 maillons et formule', /<details class="panneau" id="commentCaMarche">\s*<summary>Comment ça marche/.test(html)
      && (html.match(/<ol class="chaine"[\s\S]*?<\/ol>/)[0].match(/<li>/g) || []).length === 5 && /adresse = zone × 2048 \+ image × 8 \+ ligne/.test(html)
      && /74HC4040/.test(html) && /74HC138/.test(html) && /27C64/.test(html) && /1000 Hz/.test(html));
    app.chargerExemple(exemples.find(e => e.nom === 'Croix de référence'));
    app.choisirLEDCcm(42, 3, 10);
    verifie('panneau fermé : rien n\'est calculé', etat.ccm.bin === null);
    elements.commentCaMarche.open = true; etat.imageAffichee = 42; app.rafraichirCcm();
    const bin = P.construireFichierUnique(P.deroulerScenario(etat.scenario).images, etat.reglages), ch = String(elements.ccmChemin.innerHTML);
    verifie('LED (3, 10) de l\'image 42 : EPROM U2, zone 1, adresse 1 × 2048 + 42 × 8 + 3 = 2387 = 0x0953',
      /EPROM U2, zone 1 \(A12 A11 = 0 1\)/.test(ch) && /1 × 2048 \+ 42 × 8 \+ 3 = 2387 = 0x0953/.test(ch) && /L3 \(A2 A1 A0 = 011\)/.test(ch) && /A10 à A3 = 00101010/.test(ch), ch);
    const octet = bin[2387], hex = '0x' + octet.toString(16).toUpperCase().padStart(2, '0');
    verifie('l\'octet affiché est celui du fichier exporté, bit D2 encadré', ch.includes('Octet lu</dt><dd>' + hex + ' = ' + octet.toString(2).padStart(8, '0'))
      && /<span class="choisi"><b>[01]<\/b>D2<\/span>/.test(String(elements.ccmOctet.innerHTML)) && /D2 → colonne C3/.test(ch), ch);
    app.choisirLEDCcm(-1, 20, -4);
    verifie('image bouclée (−1 → 255), LED gardée dans l\'écran', etat.ccm.image === 255 && etat.ccm.r === 15 && etat.ccm.c === 0 && /Image 255 sur 255/.test(String(elements.ccmLegende.textContent)));
    elements.commentCaMarche.open = false;
  }

  console.log('Statut de l\'export');
  const v = elements.verif;
  app.verifier();
  verifie('vert : fichier cohérent, orientation validée, une coche par ligne', v.className === 'verif ok' && (String(v.innerHTML).match(/<svg/g) || []).length === 2, v.className);
  etat.reglages.miroir.TL = 'x'; app.verifier();
  verifie('ambre : orientation modifiée, réglages avancés ouverts', v.className === 'verif etat attention' && /Orientation modifiée/.test(v.innerHTML) && elements.reglagesAvances.open === true, v.className);
  etat.reglages.miroir.TL = '';
  const vraie = P.verifierFichierUnique;
  P.verifierFichierUnique = () => 3;                  // relecture incohérente simulée
  app.verifier();
  verifie('rouge : statut « verif ko », icône d\'erreur, message « Export bloqué », bouton désactivé',
    v.className === 'verif ko' && /<li class="erreur"><svg/.test(v.innerHTML) && /Export bloqué\.<\/b> 3 image\(s\) ne se relisent pas à l'identique/.test(v.innerHTML) && elements.telechargerUnique.disabled === true, `${v.className} / ${v.innerHTML}`);
  elements.telechargerUnique.onclick();
  verifie('rouge : un clic forcé sur « Télécharger » ne produit aucun fichier', produits.length === 0 && /Export bloqué : 3 image/.test(message()), message());
  P.verifierFichierUnique = vraie; app.verifier();
  verifie('retour au vert, bouton réactivé', v.className === 'verif ok' && elements.telechargerUnique.disabled === false);

  console.log(`\n${reussis} réussi(s), ${echecs} échec(s)`);
  process.exitCode = echecs ? 1 : 0;
})().catch(e => { console.log('ERREUR', e); process.exitCode = 1; });
