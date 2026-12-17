/* PharmaLED Studio - interface */
'use strict';
(() => {
const P = PharmaLED, N = P.N;
const $ = id => document.getElementById(id);

/* ================================================================== */
/* APERÇUS DE L'ÉTAPE CRÉER (en attendant leur réécriture en C4)        */
/* Ces aperçus manipulent encore des suites {px, rep} : ces fonctions   */
/* les fabriquent à partir du cœur.                                     */
/* ================================================================== */
const T = (() => {
  const versFrames = images => {
    const out = [];
    for (const g of images) { const d = out[out.length - 1]; if (d && P.egal(d.px, g)) d.rep++; else out.push({ px: g, rep: 1 }); }
    return out;
  };
  const deplierFrames = frames => { const out = []; frames.forEach(f => { for (let k = 0; k < f.rep; k++) out.push(f.px); }); return out; };
  const ANIMATIONS = Object.fromEntries(Object.entries(P.EFFETS).filter(([k]) => k !== 'retourner').map(([k, e]) => [k, e.nom]));   // « Retourner vers… » : en sortie seulement
  const genererAnimation = (g, effet) => versFrames(P.imagesEffet(g, effet, P.defautEffet(effet)));
  function animationTexte(texte, o) {
    const r = P.etapesTexte(texte, o.police, o.effet, o.vitesse, o.entree || null, o.reglages || {});
    const frames = r.etapes.map(e => ({ px: e.grille, rep: e.images }));
    const images = frames.reduce((s, f) => s + f.rep, 0);
    return { frames, images, inconnus: r.inconnus, elements: r.elements, trop: images > P.IMAGES_MAX, erreur: r.erreur || null };
  }
  function enchainerAnimations(grilles, effet, maintien) {
    const images = [];
    grilles.forEach(g => images.push(...P.imagesEffet(g, effet, P.defautEffet(effet)), ...P.imagesEffet(g, 'fixe', maintien)));
    return { frames: versFrames(images), images: images.length, trop: images.length > P.IMAGES_MAX };
  }
  const exemples = P.scenariosExemples(DEFAUTS);      // scénarios d'exemple (src/defauts.json)
  return { versFrames, deplierFrames, ANIMATIONS, genererAnimation, animationTexte, enchainerAnimations, exemples };
})();
// Sauvegarde automatique du navigateur. v4 : un seul scénario (phase C2). Les sauvegardes des
// versions précédentes (v1 à v3) restent dans le navigateur mais ne sont plus relues.
const CLE_STOCKAGE = 'pharmaled.projet.v4';
// Icônes intégrées : aucune dépendance réseau pour le fichier autonome.
const cheminsIcones = {
  image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  crayon: '<path d="m4 20 4-.8L20 7a2.8 2.8 0 0 0-4-4L4 15.2 3 21zM14 5l5 5"/>',
  texte: '<path d="M4 5h16M12 5v14M8 19h8"/>',
  visage: '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>',
  gomme: '<path d="m4 15 8-9a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3l-5 6H9zM8 11l7 7M14 20h7"/>',
  ligne: '<path d="M5 19 19 5"/>', rectangle: '<rect x="4" y="5" width="16" height="14" rx="1"/>', cercle: '<circle cx="12" cy="12" r="8"/>',
  annuler: '<path d="M9 8 5 12l4 4M5 12h9a5 5 0 0 1 5 5"/>',
  gauche: '<path d="m10 5-7 7 7 7M3 12h18"/>', droite: '<path d="m14 5 7 7-7 7M21 12H3"/>',
  haut: '<path d="m5 10 7-7 7 7M12 3v18"/>', bas: '<path d="m5 14 7 7 7-7M12 21V3"/>',
  miroirH: '<path d="M12 3v18M9 5 3 12l6 7zM15 5l6 7-6 7z"/>',
  miroirV: '<path d="M3 12h18M5 9l7-6 7 6zM5 15l7 6 7-6z"/>',
  rotation: '<path d="M20 11a8 8 0 1 1-2.4-5.7L20 8M20 3v5h-5"/>',
  lecture: '<path d="m8 5 11 7-11 7z"/>', stop: '<rect x="6" y="6" width="12" height="12" rx="1"/>',
  telecharger: '<path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3"/>',
  lune: '<path d="M20 15A8 8 0 0 1 9 4a8.5 8.5 0 1 0 11 11z"/>',
  soleil: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  copie: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  fermer: '<path d="M5 5l14 14M19 5 5 19"/>', plus: '<path d="M12 4v16M4 12h16"/>',
  precedent: '<path d="m14 5-7 7 7 7"/>', suivant: '<path d="m10 5 7 7-7 7"/>',
  avertissement: '<path d="M12 3 2 20h20L12 3zM12 9v4m0 3h.01"/>',
  valide: '<path d="m5 12 4 4L19 6"/>', erreur: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>'
};
function icone(nom) {
  return `<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${cheminsIcones[nom]}</svg>`;
}
function boutonIcone(el, nom, libelle) {
  el.innerHTML = icone(nom) + (libelle ? `<span>${libelle}</span>` : '');
  if (!libelle && el.title) el.setAttribute('aria-label', el.title);
}
[
  ['[data-onglet="image"]', 'image', 'Image'], ['[data-onglet="dessin"]', 'crayon', 'Dessin'],
  ['[data-onglet="texte"]', 'texte', 'Texte'], ['[data-onglet="emoji"]', 'visage', 'Émojis'],
  ['[data-pinceau="crayon"]', 'crayon', 'Crayon'], ['[data-pinceau="gomme"]', 'gomme', 'Gomme'],
  ['[data-pinceau="ligne"]', 'ligne', 'Trait'], ['[data-pinceau="rect"]', 'rectangle', ''], ['[data-pinceau="ellipse"]', 'cercle', ''],
  ['#dessinAnnuler', 'annuler', 'Annuler'],
  ['#lire', 'lecture', 'Lire'], ['#telechargerUnique', 'telecharger', 'Télécharger feu_pharmacie_8192.bin']
].forEach(([selecteur, nom, libelle]) => boutonIcone(document.querySelector(selecteur), nom, libelle));

/* Logotype : « PHARMALED » écrit avec la police 5×7 de l'appli, en LED allumées sur un boîtier. */
(function logotype() {
  const mot = 'PHARMALED', pas = 4, r = 1.55, marge = 4;
  let x = marge, points = '';
  for (const lettre of mot) {
    const g = P.POLICE[lettre];
    for (let ligne = 0; ligne < 7; ligne++) for (let col = 0; col < g[0].length; col++) {
      const allume = g[ligne][col] === '1';
      points += `<circle cx="${x + col * pas + pas / 2}" cy="${marge + ligne * pas + pas / 2}" r="${r}" fill="${allume ? '#4dff8a' : '#1f3a29'}"/>`;
    }
    x += (g[0].length + 1) * pas;
  }
  const largeur = x - pas + marge, hauteur = 7 * pas + 2 * marge;
  $('logo').innerHTML = `<svg viewBox="0 0 ${largeur} ${hauteur}" width="${largeur}" height="${hauteur}"><rect width="${largeur}" height="${hauteur}" rx="5" fill="#0b1410"/>${points}</svg>`;
})();

/* ------------------------------------------------------------------ */
/* État : UN scénario (vocabulaire de docs/vision_appli.md)            */
/* ------------------------------------------------------------------ */
const etat = {
  scenario: { nom: 'Scénario', scenes: [], fin: 'boucler' }, origine: '', exemple: null, sceneChoisie: 0,
  reglages: JSON.parse(JSON.stringify(P.REGLAGES_DEFAUT)),
  image: null, resultat: null, onglet: 'image',
  options: Object.assign({}, P.OPTIONS_ANALYSE),
  lecture: null, historique: [],
};
/* Empreinte du scénario : savoir s'il a été modifié depuis son chargement (exemple, .bin, projet),
 * et donc s'il faut confirmer avant de le remplacer. */
const empreinte = sc => JSON.stringify(P.serialiserScenario(sc));
const modifie = () => etat.origine !== empreinte(etat.scenario);
function definirScenario(sc, exemple = null) {
  etat.scenario = sc; etat.origine = empreinte(sc); etat.exemple = exemple;
  etat.sceneChoisie = 0; etat.historique = [];
}
function memoriser() {
  etat.historique.push(JSON.stringify(P.serialiserScenario(etat.scenario)));
  if (etat.historique.length > 80) etat.historique.shift();
}
function annuler() {
  const s = etat.historique.pop(); if (!s) return toast('Rien à annuler');
  arreter();
  etat.scenario = P.scenarioDepuisDonnees(JSON.parse(s));
  etat.sceneChoisie = Math.max(0, Math.min(etat.sceneChoisie, etat.scenario.scenes.length - 1));
  toutRafraichir(); toast('Dernière modification annulée');
}
/* Sauvegarde automatique du navigateur : le projet (format pharmaled-2) et son origine. */
let minuterieSauvegarde = null;
function sauverLocal() {
  clearTimeout(minuterieSauvegarde);
  minuterieSauvegarde = setTimeout(() => {
    try { localStorage.setItem(CLE_STOCKAGE, JSON.stringify({ projet: P.serialiserProjet(etat.scenario, etat.reglages), origine: etat.origine, exemple: etat.exemple })); }
    catch (e) { /* stockage indisponible */ }
  }, 300);
}

function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('visible');
  clearTimeout(toast.m); toast.m = setTimeout(() => t.classList.remove('visible'), Math.max(2600, 55 * String(msg).length));
}
const sec = n => (n * P.DUREE_IMAGE_MS / 1000).toFixed(2).replace('.', ',');
// Durées affichées : toujours calculées à partir de P.DUREE_IMAGE_MS, jamais écrites en dur.
document.querySelectorAll('option[data-duree]').forEach(o => { o.textContent = `${o.value} images (${sec(+o.value)} s)`; });
document.querySelectorAll('[data-budget]').forEach(el => { el.textContent = `${P.IMAGES_MAX} images (${sec(P.IMAGES_MAX)} s)`; });
$('piedDePage').textContent += ` Une image dure ${P.DUREE_IMAGE_MS} ms (horloge à ${P.HORLOGE_HZ} Hz) ; ${P.IMAGES_MAX} images font ${sec(P.IMAGES_MAX)} s, puis l'animation recommence.`;

/* ------------------------------------------------------------------ */
/* Dessin LED                                                          */
/* ------------------------------------------------------------------ */
function geometrie(cellule, ecart) { const cote = N * cellule + ecart; return { cellule, ecart, cote }; }
function posCellule(g, r, c) {
  return [c * g.cellule + (c >= 8 ? g.ecart : 0), r * g.cellule + (r >= 8 ? g.ecart : 0)];
}
function dessinerLED(ctx, grille, g, opt = {}) {
  const { cellule } = g;
  ctx.fillStyle = '#05090c'; ctx.fillRect(0, 0, g.cote, g.cote);
  for (const [r0, c0] of [[0, 0], [0, 8], [8, 0], [8, 8]]) {     // corps des 4 matrices
    const [x, y] = posCellule(g, r0, c0);
    ctx.fillStyle = '#0b1410'; ctx.fillRect(x + 1, y + 1, 8 * cellule - 2, 8 * cellule - 2);
  }
  const rayon = cellule * 0.36;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const [x, y] = posCellule(g, r, c), cx = x + cellule / 2, cy = y + cellule / 2;
    const on = grille[r * N + c];
    ctx.beginPath(); ctx.arc(cx, cy, rayon, 0, Math.PI * 2);
    if (on) {
      if (opt.lueur !== false && cellule >= 10) { ctx.shadowColor = 'rgba(57,255,120,.85)'; ctx.shadowBlur = cellule * 0.5; }
      ctx.fillStyle = '#4dff8a'; ctx.fill(); ctx.shadowBlur = 0;
      if (cellule >= 14) { ctx.beginPath(); ctx.arc(cx - rayon * .3, cy - rayon * .3, rayon * .32, 0, Math.PI * 2); ctx.fillStyle = 'rgba(230,255,235,.7)'; ctx.fill(); }
    } else {
      ctx.fillStyle = '#14281c'; ctx.fill();
    }
  }
}
function dessinerMiniature(canvas, grille) {
  const ctx = canvas.getContext('2d'), s = canvas.width / N;
  ctx.fillStyle = '#05090c'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#4dff8a';
  for (let i = 0; i < N * N; i++) if (grille[i]) ctx.fillRect((i % N) * s, Math.floor(i / N) * s, Math.ceil(s), Math.ceil(s));
}
/* L'image la plus représentative d'une suite : la plus remplie, sans l'écran entièrement allumé. */
function imageRepresentative(images) {
  let best = images[0] || P.vide(), score = -1;
  for (const g of images) { const n = P.compte(g), v = n === N * N ? n / 4 : n; if (v > score) { score = v; best = g; } }
  return best;
}

/* ------------------------------------------------------------------ */
/* Barre de budget : les 256 cases du compteur                         */
/* ------------------------------------------------------------------ */
/* Chaque case est une image de 64 ms, colorée par scène. Après la fin du scénario, les cases
 * montrent ce que fait la fin choisie (boucler, garder la dernière image, écran noir), en pâle. */
const FINS_COURTES = { tenir: 'Garder', noir: 'Noir', boucler: 'Boucler', etirer: 'Étirer', ajuster: 'Ajuster' };
const COULEURS_SCENES = ['#2e9e5b', '#3a7bd5', '#8a5cc7', '#1f9aa6', '#b07a1f', '#c2577a'];
const couleurScene = i => COULEURS_SCENES[i % COULEURS_SCENES.length];
/* Noms courts des animations de texte, pour la liste étroite d'une scène (la forme du volume a sa
 * propre liste) ; l'étape Créer garde les noms complets. */
const TEXTE_COURT = { defilement: 'Défilement', lettresTracees: 'Lettres tracées', volume: 'Volume', vertical: 'Défilement vertical', chute: 'Chute', deuxLignes: 'Deux lignes' };
const nomScene = s => (s.visuel.type === 'texte' ? `« ${s.visuel.texte} »` : s.visuel.nom);
const nomEffet = s => (s.visuel.type === 'motif'
  ? nomEffetDe(s.effet, s.parametres) + (s.sortie ? `, puis ${nomEffetDe(s.sortie.effet, s.sortie.parametres)}` : '') + (s.calque ? ', avec texte en calque' : '')
  : s.visuel.type === 'texte' ? nomTexte(s.effet, s.parametres) : 'Images personnalisées');
/* « Volume (cube, vers la gauche) », ou le nom de l'animation de texte. */
const nomTexte = (effet, p = {}) => (effet === 'volume'
  ? `Volume (${P.FORMES_VOLUME[P.parametresTexte(effet, p).forme].toLowerCase()}, ${P.SENS_VOLUME[P.parametresTexte(effet, p).sens].toLowerCase()})` : P.EFFETS_TEXTE[effet]);
/* Pour chaque image du compteur : la scène qui la produit (-1 : écran noir) et si c'est du
 * remplissage (images ajoutées par la fin du scénario). Calculé sur le scénario réellement joué
 * (après « Étirer » ou « Ajuster pour boucler »). */
function carteDesImages() {
  const d = P.deroulerScenario(etat.scenario), scenes = [];
  d.effectif.scenes.forEach((s, i) => { for (let k = 0; k < P.dureeScene(s); k++) scenes.push(i); });
  const L = Math.min(scenes.length, P.IMAGES_MAX), carte = [];
  for (let k = 0; k < P.IMAGES_MAX; k++) {
    if (k < L) carte.push({ scene: scenes[k], fin: false });
    else if (!L || d.fin === 'noir') carte.push({ scene: -1, fin: true, type: 'remplissage' });
    else if (d.fin === 'boucler') carte.push({ scene: scenes[(k - L) % L], fin: true, type: 'reprise', lecture: Math.floor(k / L) + 1 });
    else carte.push({ scene: scenes[L - 1], fin: true, type: 'remplissage' });
  }
  return { carte, longueur: L, deroule: d };
}
const casesBudget = [];
(function construireBudget() {
  const barre = $('budgetBarre');
  for (let k = 0; k < P.IMAGES_MAX; k++) { const c = document.createElement('span'); barre.appendChild(c); casesBudget.push(c); }
  const voile = document.createElement('i'); voile.className = 'remplissage'; voile.id = 'budgetRemplissage'; barre.appendChild(voile);
  const grad = $('budgetGraduations'), pas = P.BUDGET_MS > 10000 ? 2 : 1;   // une graduation toutes les 2 s : lisible sur téléphone
  for (let s = 0; s * 1000 / P.DUREE_IMAGE_MS < P.IMAGES_MAX; s += pas) {
    const t = document.createElement('span'); t.textContent = `${s} s`;
    t.style.left = `${(100 * s * 1000 / P.DUREE_IMAGE_MS) / P.IMAGES_MAX}%`; grad.appendChild(t);
  }
  const indice = e => { const r = barre.getBoundingClientRect(); return Math.max(0, Math.min(P.IMAGES_MAX - 1, Math.floor((e.clientX - r.left) / r.width * P.IMAGES_MAX))); };
  barre.addEventListener('pointermove', e => { $('budgetTexte').textContent = infoBudget(indice(e)); });
  barre.addEventListener('pointerleave', () => afficherBudget());
  barre.addEventListener('pointerdown', e => allerImage(indice(e)));
})();
/* Texte du survol : numéro d'image, temps, scène ; 2e lecture (boucle) ou remplissage. */
function infoBudget(k) {
  const { carte, deroule } = carteDesImages(), c = carte[k], debut = `Image ${k} à ${sec(k)} s`;
  if (!c.fin) { const s = deroule.effectif.scenes[c.scene]; return `${debut} : scène ${c.scene + 1}, ${nomScene(s)} (${nomEffet(s)})`; }
  if (c.scene < 0) return `${debut} : remplissage, écran noir`;
  const s = deroule.effectif.scenes[c.scene];
  return c.type === 'reprise' ? `${debut} : ${c.lecture}e lecture, scène ${c.scene + 1} (${nomScene(s)})` + (deroule.bouclageCoupe && c.lecture > Math.floor(P.IMAGES_MAX / deroule.longueur) ? ', coupée' : '')
    : `${debut} : remplissage, dernière image tenue (scène ${c.scene + 1}, ${nomScene(s)})`;
}
function afficherBudget() {
  const b = P.decrireBudget(etat.scenario), { carte, longueur, deroule } = carteDesImages();
  carte.forEach((c, k) => {
    const el = casesBudget[k];
    el.className = c.fin ? (c.type === 'reprise' ? 'reprise' : 'fin') : '';
    el.style.background = c.scene < 0 ? '' : couleurScene(c.scene);
  });
  // après la 1re lecture : voile hachuré pour le remplissage, simple trait pour une reprise en boucle
  const reste = P.IMAGES_MAX - longueur, voile = $('budgetRemplissage');
  voile.hidden = reste <= 0;
  voile.className = deroule.fin === 'boucler' ? 'reprise' : 'remplissage';
  voile.style.left = `${100 * longueur / P.IMAGES_MAX}%`; voile.style.width = `${100 * reste / P.IMAGES_MAX}%`;
  $('budget').className = 'budget ' + b.etat;
  $('budgetTexte').textContent = b.texte;
  $('budgetBarre').setAttribute('aria-label', `Budget : ${b.texte}`);
  const coupe = $('budgetCoupe');
  coupe.hidden = !b.coupees;
  if (b.coupees) coupe.textContent = `+${b.coupees} images coupées : ${P.listeScenes(b.scenesCoupees)}`;
  $('ajusterBudget').hidden = b.etat !== 'depasse';
}
$('ajusterBudget').onclick = () => {
  const r = P.ajusterAuBudget(etat.scenario);
  if (r.change) { memoriser(); etat.scenario = r.scenario; apresModification(); }
  toast(r.message);
};

/* ------------------------------------------------------------------ */
/* Galerie des scénarios d'exemple                                     */
/* ------------------------------------------------------------------ */
function afficherExemples() {
  const z = $('galerieScenarios'); z.innerHTML = '';
  for (const e of T.exemples) {
    const d = P.deroulerScenario(e), choisi = etat.exemple === e.nom && !modifie();
    const c = document.createElement('button'); c.type = 'button';
    c.className = 'carte-scenario' + (choisi ? ' choisi' : ''); c.setAttribute('aria-pressed', String(choisi));
    c.innerHTML = `<canvas width="64" height="64"></canvas><span class="texte"><b></b><span class="etiquette-choix">${icone('valide')}Sélectionné</span><small class="desc"></small><small class="duree"></small></span>`;
    c.querySelector('b').textContent = e.nom;
    c.querySelector('.desc').textContent = e.description;
    c.querySelector('.duree').textContent = P.decrireDeroule(d);
    dessinerMiniature(c.querySelector('canvas'), imageRepresentative(d.images.slice(0, Math.max(1, d.longueur))));
    c.onclick = () => chargerExemple(e);
    z.appendChild(c);
  }
}
function confirmerRemplacement(quoi) {
  return !modifie() || confirm(`Le scénario en cours a été modifié. Le remplacer par ${quoi} ? (Ctrl+Z ne pourra pas revenir en arrière.)`);
}
const copieScenario = sc => P.scenarioDepuisDonnees(JSON.parse(JSON.stringify(P.serialiserScenario(sc))));
function chargerExemple(e) {
  if (!confirmerRemplacement(`le scénario « ${e.nom} »`)) return;
  arreter(); definirScenario(copieScenario(e), e.nom); toutRafraichir();
  montrerApercu();
  toast(`Scénario chargé : ${e.nom} — ${P.decrireDeroule(P.deroulerScenario(etat.scenario))}`);
}

/* ------------------------------------------------------------------ */
/* Mes scénarios et Mes visuels : gardés dans CE navigateur            */
/* (localStorage). La sauvegarde sûre reste « Enregistrer le projet ». */
/* Clés versionnées : un futur format prendra une nouvelle clé.        */
/* ------------------------------------------------------------------ */
const CLE_MES_SCENARIOS = 'pharmaled.mesScenarios.v1', CLE_MES_VISUELS = 'pharmaled.mesVisuels.v1', MAX_VISUELS = 24;
function lireListe(cle) {
  try { const l = JSON.parse(localStorage.getItem(cle) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; }
}
function ecrireListe(cle, liste) {
  try { localStorage.setItem(cle, JSON.stringify(liste)); return true; }
  catch (e) { toast('Ce navigateur refuse d\'enregistrer (stockage plein ou désactivé) : utilisez « Enregistrer le projet » (.json).'); return false; }
}
const mesScenarios = () => lireListe(CLE_MES_SCENARIOS).filter(m => m && typeof m.nom === 'string' && m.scenario);
const MIEN = 'mien:';                              // etat.exemple d'un scénario chargé depuis Mes scénarios
function afficherMesScenarios() {
  const z = $('galerieMesScenarios'), liste = mesScenarios(); z.innerHTML = '';
  $('mesScenariosVide').hidden = liste.length > 0;
  liste.forEach((m, i) => {
    let sc; try { sc = P.scenarioDepuisDonnees(m.scenario); } catch (e) { return; }
    const d = P.deroulerScenario(sc), choisi = etat.exemple === MIEN + m.nom && !modifie();
    const bloc = document.createElement('div'); bloc.className = 'mon-scenario';
    bloc.innerHTML = `<button type="button" class="carte-scenario${choisi ? ' choisi' : ''}" aria-pressed="${choisi}"><canvas width="64" height="64"></canvas><span class="texte"><b></b><span class="etiquette-choix">${icone('valide')}Sélectionné</span><small class="duree"></small></span></button>`
      + '<div class="actions-mien"><button type="button" class="btn" data-a="renommer">Renommer</button><button type="button" class="btn danger" data-a="supprimer">Supprimer</button></div>';
    bloc.querySelector('b').textContent = m.nom;
    bloc.querySelector('.duree').textContent = P.decrireDeroule(d);
    dessinerMiniature(bloc.querySelector('canvas'), imageRepresentative(d.images.slice(0, Math.max(1, d.longueur))));
    bloc.querySelector('.carte-scenario').onclick = () => chargerMonScenario(i);
    bloc.querySelector('[data-a="renommer"]').onclick = () => demanderNom('Renommer le scénario', 'Renommer', m.nom, nom => renommerMonScenario(i, nom));
    bloc.querySelector('[data-a="supprimer"]').onclick = () => supprimerMonScenario(i);
    z.appendChild(bloc);
  });
}
function enregistrerMonScenario(nom) {
  nom = String(nom || '').trim().slice(0, 40);
  if (!nom) return false;
  const liste = mesScenarios(), i = liste.findIndex(m => m.nom === nom);
  if (i >= 0 && !confirm(`« ${nom} » existe déjà dans Mes scénarios. Le remplacer par le scénario en cours ?`)) return false;
  const m = { nom, date: new Date().toISOString(), scenario: P.serialiserScenario(Object.assign({}, etat.scenario, { nom })) };
  if (i >= 0) liste[i] = m; else liste.unshift(m);
  if (!ecrireListe(CLE_MES_SCENARIOS, liste)) return false;
  etat.scenario.nom = nom; etat.exemple = MIEN + nom; etat.origine = empreinte(etat.scenario);
  sauverLocal(); afficherExemples(); afficherMesScenarios(); afficherExport();
  toast(`« ${nom} » enregistré dans Mes scénarios, dans ce navigateur. Pour le garder à coup sûr : « Enregistrer le projet » (.json).`);
  return true;
}
function chargerMonScenario(i) {
  const m = mesScenarios()[i]; if (!m) return;
  if (etat.exemple !== MIEN + m.nom && !confirmerRemplacement(`« ${m.nom} »`)) return;
  arreter(); definirScenario(P.scenarioDepuisDonnees(m.scenario), MIEN + m.nom); toutRafraichir();
  montrerApercu();
  toast(`Scénario chargé : ${m.nom} — ${P.decrireDeroule(P.deroulerScenario(etat.scenario))}`);
}
function renommerMonScenario(i, nom) {
  nom = String(nom || '').trim().slice(0, 40);
  const liste = mesScenarios(), m = liste[i];
  if (!m || !nom || nom === m.nom) return false;
  if (liste.some(x => x.nom === nom)) { toast(`« ${nom} » existe déjà dans Mes scénarios : choisissez un autre nom.`); return false; }
  const ancien = m.nom; m.nom = nom; m.scenario = Object.assign({}, m.scenario, { nom });
  if (!ecrireListe(CLE_MES_SCENARIOS, liste)) return false;
  if (etat.exemple === MIEN + ancien) { const pareil = !modifie(); etat.exemple = MIEN + nom; etat.scenario.nom = nom; if (pareil) etat.origine = empreinte(etat.scenario); sauverLocal(); afficherExport(); }
  afficherMesScenarios(); toast(`« ${ancien} » renommé « ${nom} »`);
  return true;
}
function supprimerMonScenario(i) {
  const liste = mesScenarios(), m = liste[i]; if (!m) return false;
  if (!confirm(`Supprimer « ${m.nom} » de Mes scénarios ? Il ne pourra pas être récupéré (sauf s'il a été enregistré comme projet .json).`)) return false;
  liste.splice(i, 1);
  if (!ecrireListe(CLE_MES_SCENARIOS, liste)) return false;
  if (etat.exemple === MIEN + m.nom) etat.exemple = null;
  afficherMesScenarios(); toast(`« ${m.nom} » supprimé de Mes scénarios. Le scénario en cours n'a pas changé.`);
  return true;
}
/* Fenêtre « nom » (enregistrer, renommer). */
let actionNom = null;
function demanderNom(titre, bouton, valeur, action) {
  actionNom = action;
  $('dialogueNomTitre').textContent = titre; $('nomValider').textContent = bouton;
  $('saisieNom').value = valeur || ''; $('erreurNom').hidden = true;
  const d = $('dialogueNom'); if (d.showModal && !d.open) d.showModal();
  $('saisieNom').focus();
}
function fermerNom() { actionNom = null; const d = $('dialogueNom'); if (d.open && d.close) d.close(); }
$('formNom').onsubmit = e => {
  e.preventDefault();
  const nom = String($('saisieNom').value).trim();
  if (!nom) { $('erreurNom').textContent = 'Donnez un nom au scénario.'; $('erreurNom').hidden = false; return; }
  const a = actionNom; fermerNom(); if (a) a(nom);
};
$('nomAnnuler').onclick = fermerNom;
$('enregistrerMonScenario').onclick = () => {
  if (!etat.scenario.scenes.length) return toast('Le scénario est vide : rien à enregistrer.');
  const nom = etat.exemple && etat.exemple.startsWith(MIEN) ? etat.exemple.slice(MIEN.length) : (etat.scenario.nom && etat.scenario.nom !== 'Scénario' ? etat.scenario.nom : '');
  demanderNom('Enregistrer dans Mes scénarios', 'Enregistrer', nom, enregistrerMonScenario);
};

/* Mes visuels : chaque motif ajouté au scénario, du plus récent au plus ancien (24 au plus). */
const mesVisuels = () => lireListe(CLE_MES_VISUELS).filter(v => v && typeof v.grille === 'string' && v.grille.length === 64);
function garderVisuels(scenes) {
  const liste = mesVisuels();
  for (const s of scenes) if (s.visuel && s.visuel.type === 'motif') {
    const hex = P.versHex(s.visuel.grille), i = liste.findIndex(v => v.grille === hex);
    if (i >= 0) liste.splice(i, 1);
    liste.unshift({ nom: s.visuel.nom || 'Visuel', grille: hex });
  }
  if (ecrireListe(CLE_MES_VISUELS, liste.slice(0, MAX_VISUELS))) afficherMesVisuels();
}
function afficherMesVisuels() {
  const z = $('galerieMesVisuels'), liste = mesVisuels(); z.innerHTML = '';
  $('mesVisuelsVide').hidden = liste.length > 0;
  liste.forEach((v, i) => {
    const bloc = document.createElement('div'); bloc.className = 'mon-visuel';
    bloc.innerHTML = `<button type="button" class="reprendre"><canvas width="48" height="48"></canvas><small></small></button><button type="button" class="retirer" aria-label="Retirer de Mes visuels" title="Retirer de Mes visuels">${icone('fermer')}</button>`;
    bloc.querySelector('small').textContent = v.nom;
    bloc.querySelector('.reprendre').title = `Reprendre « ${v.nom} »`;
    dessinerMiniature(bloc.querySelector('canvas'), P.depuisHex(v.grille));
    bloc.querySelector('.reprendre').onclick = () => reprendreVisuel(i);
    bloc.querySelector('.retirer').onclick = () => retirerVisuel(i);
    z.appendChild(bloc);
  });
}
/* Prend un motif déjà prêt (Mes visuels, pictogramme) comme visuel de la prochaine scène : pas d'analyse. */
function prendreVisuel(nom, grille, origine) {
  clearTimeout(minuterieAnalyse);                  // une analyse en attente ne doit pas remplacer ce visuel
  etat.image = { nom, repris: true };
  etat.resultat = { grille: P.copie(grille), leds: P.compte(grille), fidelite: null };
  $('genererAnim').disabled = false;
  const phrase = `${origine} : ${etat.resultat.leds} LED allumées. Choisissez un effet, puis « Ajouter au scénario ».`;
  $('constat').textContent = phrase; $('constatPicto').textContent = phrase;
  demarrerApercu();
}
function reprendreVisuel(i) {
  const v = mesVisuels()[i]; if (!v) return;
  if (etat.onglet !== 'image') changerOnglet('image');
  prendreVisuel(v.nom, P.depuisHex(v.grille), `Visuel « ${v.nom} » repris de Mes visuels`);
  toast(`Visuel « ${v.nom} » repris : choisissez un effet, puis « Ajouter au scénario »`);
}
/* Onglet Pictogrammes : un clic prend le pictogramme comme visuel. */
etat.pictoChoisi = null;
function afficherPictos() { remplirPictos($('galeriePictos'), prendrePicto, p => p.nom === etat.pictoChoisi); }
function prendrePicto(p) {
  if (typeof p === 'string') p = PICTOS.find(x => x.nom === p);
  if (!p) return;
  etat.pictoChoisi = p.nom;
  prendreVisuel(p.nom, p.grille, `Pictogramme « ${p.nom} »`);
  afficherPictos();
  toast(`Pictogramme « ${p.nom} » choisi : choisissez un effet, puis « Ajouter au scénario »`);
}
function retirerVisuel(i) {
  const liste = mesVisuels(), v = liste[i]; if (!v) return false;
  if (!confirm(`Retirer « ${v.nom} » de Mes visuels ? Les scènes du scénario qui l'utilisent ne changent pas.`)) return false;
  liste.splice(i, 1);
  if (ecrireListe(CLE_MES_VISUELS, liste)) { afficherMesVisuels(); toast(`« ${v.nom} » retiré de Mes visuels`); }
  return true;
}

/* ------------------------------------------------------------------ */
/* Liste des scènes                                                    */
/* ------------------------------------------------------------------ */
const versSecondes = n => (n * P.DUREE_IMAGE_MS / 1000).toFixed(2);
function afficherScenes() {
  const liste = $('listeScenes'); liste.innerHTML = '';
  const scenes = etat.scenario.scenes, d = P.deroulerScenario(etat.scenario);
  const effectif = d.effectif !== etat.scenario ? d.effectif : null;      // durées changées par « Étirer » / « Ajuster »
  $('scenesVide').hidden = scenes.length > 0;
  $('aideScenes').textContent = scenes.length ? `${scenes.length} scène${scenes.length > 1 ? 's' : ''}, à réordonner par glisser-déposer ou avec les flèches` : '';
  scenes.forEach((s, i) => {
    const li = document.createElement('li');
    li.className = 'scene' + (i === etat.sceneChoisie ? ' choisie' : '');
    li.draggable = etat.calqueOuvert !== i; li.dataset.i = i;
    li.style.setProperty('--couleur', couleurScene(i));
    const imgs = P.imagesDeScene(s), duree = P.dureeScene(s), jouee = effectif ? P.dureeScene(effectif.scenes[i]) : duree;
    li.innerHTML = `<span class="poignee" title="Glisser pour déplacer" aria-hidden="true">⋮⋮</span>
      <canvas width="48" height="48"></canvas>
      <div class="scene-corps"><b class="scene-nom"></b><div class="scene-reglages"></div></div>
      <div class="scene-duree"></div>
      <div class="scene-actions"><button type="button" data-a="monter" title="Monter" aria-label="Monter la scène">${icone('haut')}</button><button type="button" data-a="descendre" title="Descendre" aria-label="Descendre la scène">${icone('bas')}</button><button type="button" data-a="supprimer" title="Supprimer" aria-label="Supprimer la scène">${icone('fermer')}</button></div>`;
    li.querySelector('.scene-nom').textContent = `${i + 1}. ${nomScene(s)}`;
    const versAutre = s.visuel.type === 'motif' && [s.effet, s.sortie && s.sortie.effet].some(e => e && (e === 'retourner' || P.EFFETS[e].autreDessin));   // la sortie montre un autre visuel
    dessinerMiniature(li.querySelector('canvas'), versAutre ? s.visuel.grille : imageRepresentative(imgs));
    const reglages = li.querySelector('.scene-reglages'), zoneDuree = li.querySelector('.scene-duree');
    const ajouterChoix = (options, valeur, libelle, change) => {
      const sel = document.createElement('select'); sel.setAttribute('aria-label', libelle);
      for (const [v, t] of options) sel.add(new Option(t, v));
      sel.value = valeur; sel.onchange = () => (s.visuel.type === 'texte' ? changerTexte : modifierScene)(i, sc => change(sc, sel.value)); reglages.appendChild(sel);
    };
    if (s.visuel.type === 'motif') {
      const bouton = (texte, titre, action, classe = 'btn btn-effet') => {
        const b = document.createElement('button'); b.type = 'button'; b.className = classe;
        b.title = titre; b.textContent = texte; b.onclick = action; reglages.appendChild(b);
      };
      bouton(`Entrée : ${nomEffetDe(s.effet, s.parametres)}`, 'Changer l\'effet d\'entrée', () => ouvrirEffetsScene(i, 'entree'));
      bouton(`Sortie : ${s.sortie ? nomEffetDe(s.sortie.effet, s.sortie.parametres) : 'aucune'}`, 'Changer l\'effet de sortie', () => ouvrirEffetsScene(i, 'sortie'));
      bouton(s.calque ? `Texte en calque : « ${s.calque.texte} »` : '+ Texte en calque', 'Un texte qui défile par-dessus le motif, sans durée en plus', () => basculerCalque(i));
      const final = P.dessinFinal(s);
      if (final)
        bouton(s.sortie.effet === 'retourner' ? 'Continuer sur le verso' : `Continuer sur « ${final.nom} »`, `Ajoute après cette scène une scène qui commence directement sur « ${final.nom} », sans effet d'entrée`, () => continuerSurVerso(i), 'btn tertiaire');
      bouton('Garder ce visuel', 'Ajoute ce motif à Mes visuels (étape Créer)', () => garderVisuelScene(i), 'btn tertiaire');
      if (s.sortie && !s.calque) {
        const pa = P.partiesScene(s), small = document.createElement('small'); small.className = 'parties';
        small.textContent = `entrée ${sec(pa.entree)} s, tenue ${sec(pa.tenue)} s, sortie ${sec(pa.sortie)} s`;
        reglages.appendChild(small);
      }
      if (s.calque) {
        zoneDuree.innerHTML = `<span>${sec(duree)} s</span><small>durée du texte</small>`;
      } else {
      zoneDuree.innerHTML = '<label><input type="number" min="0.03" step="0.1" aria-label="Durée en secondes"> s</label><small></small><small class="jouee"></small>';
      const inp = zoneDuree.querySelector('input'); inp.value = versSecondes(duree);
      inp.onchange = () => modifierScene(i, sc => { sc.images = Math.max(P.minimumScene(sc), P.imagesDepuisSecondes(+inp.value || 0)); });
      zoneDuree.querySelector('small').textContent = `${duree} images`;
      const note = zoneDuree.querySelector('.jouee');
      note.hidden = jouee === duree;
      note.textContent = `jouée ${sec(jouee)} s (${jouee} images)`;
      }
      if (etat.calqueOuvert === i) li.appendChild(panneauCalque(s, i));
    } else if (s.visuel.type === 'texte') {
      ajouterChoix(Object.keys(P.EFFETS_TEXTE).map(k => [k, TEXTE_COURT[k] || P.EFFETS_TEXTE[k]]), s.effet, 'Effet du texte',
        (sc, v) => { sc.effet = v; sc.parametres = parametresTexteScene(v, sc.parametres); });
      if (s.effet === 'volume') {                  // forme, sens, contenu des faces, dos
        const q = P.parametresTexte('volume', s.parametres), volume = (cle, v) => sc => { sc.parametres = Object.assign({}, sc.parametres, { [cle]: v }); };
        ajouterChoix(Object.entries(P.FORMES_VOLUME), q.forme, 'Forme du volume', (sc, v) => volume('forme', v)(sc));
        ajouterChoix(Object.entries(P.SENS_VOLUME), q.sens, 'Sens de rotation (le sens donne l\'axe)', (sc, v) => volume('sens', v)(sc));
        if (q.forme !== 'cylindre') ajouterChoix(Object.entries(P.FACES_VOLUME).filter(([k]) => k !== 'phrase' || q.forme === 'soi'), q.faces, 'Contenu des faces', (sc, v) => volume('faces', v)(sc));
        if (q.forme === 'soi') ajouterChoix(Object.entries(P.DOS_VOLUME), q.dos, 'Dos du bloc', (sc, v) => volume('dos', v)(sc));
      }
      ajouterChoix(Object.entries(P.VITESSES_TEXTE).map(([k, v]) => [k, v.nom]), s.parametres.vitesse, 'Vitesse', (sc, v) => { sc.parametres = Object.assign({}, sc.parametres, { vitesse: v }); });
      if (s.effet === 'lettres') ajouterChoix([['', 'Entrée des lettres : aucune'], ...P.effetsPourRole('entree').map(k => [k, `Entrée des lettres : ${P.EFFETS[k].nom}`])],
        s.parametres.entree || '', 'Effet d\'entrée de chaque lettre', (sc, v) => { sc.parametres = v ? { vitesse: sc.parametres.vitesse, entree: v } : { vitesse: sc.parametres.vitesse }; });
      zoneDuree.innerHTML = `<span>${sec(duree)} s</span><small>${duree} images</small>`;
    } else {
      reglages.textContent = `Images personnalisées (${duree})`;
      zoneDuree.innerHTML = `<span>${sec(duree)} s</span><small>${duree} images</small>`;
    }
    li.onclick = e => { if (e.target.closest('select, input, button, label, .scene-calque')) return; choisirScene(i); };
    li.querySelectorAll('[data-a]').forEach(b => b.onclick = () => ({ monter: () => deplacerScene(i, i - 1), descendre: () => deplacerScene(i, i + 1), supprimer: () => supprimerScene(i) })[b.dataset.a]());
    li.addEventListener('dragstart', e => { e.dataTransfer.setData('text/plain', String(i)); li.classList.add('deplacee'); });
    li.addEventListener('dragend', () => li.classList.remove('deplacee'));
    li.addEventListener('dragover', e => { e.preventDefault(); li.classList.add('cible'); });
    li.addEventListener('dragleave', () => li.classList.remove('cible'));
    li.addEventListener('drop', e => { e.preventDefault(); li.classList.remove('cible'); deplacerScene(+e.dataTransfer.getData('text/plain'), i); });
    liste.appendChild(li);
  });
}
/* Entrée ou sortie d'une scène : la galerie s'ouvre dans une fenêtre, sur le visuel de la scène.
 * En sortie, les aperçus jouent l'effet comme il sera joué. La durée de la scène est conservée. */
function ouvrirEffetsScene(i, role = 'entree') {
  etat.sceneEffets = i; etat.roleEffets = role;
  $('dialogueEffetsTitre').textContent = `${role === 'sortie' ? 'Sortie' : 'Entrée'} de la scène ${i + 1} : ${nomScene(etat.scenario.scenes[i])}`;
  $('dialogueEffetsAide').textContent = role === 'sortie'
    ? 'un clic choisit l\'effet de sortie ; les effets d\'apparition sont joués à l\'envers ; la tenue s\'ajuste'
    : 'un clic choisit l\'effet d\'entrée ; la durée de la scène est conservée';
  afficherEffetsScene();
  const d = $('dialogueEffets'); if (d.showModal && !d.open) d.showModal();
}
/* La scène telle qu'elle serait avec cet effet dans ce rôle (pour la durée de la partie). */
function sceneAvec(s, role, effet, parametres) {
  const sc = Object.assign({}, s, P.avecEffetChoisi(s, role, effet, parametres));
  sc.images = Math.max(P.minimumMotif(sc), sc.images);
  return sc;
}
/* Ce que montre une galerie pour une scène { effet, parametres, sortie } dans un rôle : la carte
 * choisie, et le mode de la carte « Retournement » (« sur lui-même » ou « vers » un autre visuel,
 * avec les réglages du verso). */
function etatGalerie(s, role) {
  const vers = s.sortie && s.sortie.effet === 'retourner' && (role === 'sortie' || P.versAutreVisuel(s)) ? s.sortie.parametres : null;
  if (vers) return { choisi: 'retournement', retournement: { mode: 'vers', parametres: vers } };
  return { choisi: role === 'sortie' ? (s.sortie ? s.sortie.effet : null) : s.effet, retournement: { mode: 'lui', parametres: null } };
}
function afficherEffetsScene() {
  const i = etat.sceneEffets, role = etat.roleEffets, s = etat.scenario.scenes[i];
  const actuel = role === 'sortie' ? s.sortie : { effet: s.effet, parametres: s.parametres };
  const p = (actuel && actuel.parametres) || {}, eg = etatGalerie(s, role);
  const r = creerGalerieEffets($('galerieEffetsScene'), {
    role, grille: s.visuel.grille, restant: Infinity, trop: (effet, parametres) => tropScene(i, sceneAvec(s, role, effet, parametres)),
    duree: (effet, parametres) => (effet === 'retourner' && role !== 'sortie' ? P.dureeScene(sceneAvec(s, role, effet, parametres))
      : P.partiesScene(sceneAvec(s, role, effet, parametres))[role === 'sortie' ? 'sortie' : 'entree']),
    choisi: eg.choisi, retournement: eg.retournement, onChoix: choisirEffetScene,
    onAutreDessin: (x, effet) => { etat.versoCible = 'scene'; ouvrirVerso(x, effet); },
    parametresDe: effet => (actuel && actuel.effet === effet ? p : {}),
  });
  afficherBandeau($('pleinScene'), r.depasse, P.IMAGES_MAX - P.longueurScenario(etat.scenario), 'scene');
}
/* Images de trop qu'apporterait la scène i remplacée par « sc » : 0 si elle tient dans le budget,
 * ou si elle ne rallonge pas (un scénario déjà trop long n'est pas aggravé). */
function tropScene(i, sc) {
  const avant = P.dureeScene(etat.scenario.scenes[i]), apres = P.dureeScene(sc);
  return Math.max(0, Math.min(apres - avant, P.longueurScenario(etat.scenario) - avant + apres - P.IMAGES_MAX));
}
function choisirEffetScene(effet, parametres = {}, depuisReglage = false, versoChoisi = false) {
  if (effet === 'retourner' && !versoChoisi) { etat.versoCible = 'scene'; ouvrirVerso(parametres); return; }     // d'abord choisir le verso
  const i = etat.sceneEffets, role = etat.roleEffets || 'entree', s = etat.scenario.scenes[i];
  const nouvelle = sceneAvec(s, role, effet, parametres), trop = tropScene(i, nouvelle);
  if (trop > 0) {                                  // même avertissement qu'à l'ajout : Ajuster ou Annuler
    const essai = Object.assign({}, etat.scenario, { scenes: etat.scenario.scenes.slice() }); essai.scenes[i] = nouvelle;
    const possible = P.ajusterAuBudget(essai).ok, avant = P.dureeScene(s), apres = P.dureeScene(nouvelle);
    etat.ajoutEnAttente = { changement: { i, role, effet, parametres, depuisReglage } };
    $('dialogueAjoutTitre').textContent = 'Ce changement ne tient pas dans le budget';
    $('dialogueAjoutTexte').textContent = `Avec ${role === 'sortie' ? 'la sortie' : 'l\'entrée'} « ${nomEffetDe(effet, parametres)} », la scène ${i + 1} passerait de ${fmtImages(avant)} à ${fmtImages(apres)}, soit ${fmtImages(trop)} de trop. `
      + (possible ? '« Ajuster au budget » raccourcit les scènes de motif pour tout faire tenir.'
        : 'Même en raccourcissant les scènes de motif au minimum, le scénario ne tiendrait pas (les textes ont une durée fixe) : choisissez un effet plus court.');
    $('ajoutAjuster').disabled = !possible; $('ajoutRemplacer').hidden = true;
    const d = $('dialogueAjout'); if (d.showModal && !d.open) d.showModal();
    return;
  }
  appliquerEffetScene(i, role, effet, parametres, depuisReglage, false);
}
function appliquerEffetScene(i, role, effet, parametres, depuisReglage, ajuster) {
  modifierScene(i, sc => Object.assign(sc, sceneAvec(sc, role, effet, parametres)));
  let suite = '';
  if (ajuster) {
    const r = P.ajusterAuBudget(etat.scenario);
    if (r.change) { etat.scenario = r.scenario; apresModification(); }
    suite = `. ${r.message}`;
  }
  const s = etat.scenario.scenes[i];
  if (depuisReglage) afficherEffetsScene(); else fermerEffets();
  toast(`Scène ${i + 1} : ${role === 'sortie' ? 'sortie' : 'entrée'} ${nomEffetDe(effet, parametres)}, ${sec(P.dureeScene(s))} s${suite}`);
}

/* Texte en calque : il défile par-dessus le motif pendant que celui-ci joue son effet. */
function basculerCalque(i) { etat.calqueOuvert = etat.calqueOuvert === i ? null : i; afficherScenes(); }
function definirCalque(i, calque) {
  modifierScene(i, sc => Object.assign(sc, P.nouvelleScene(sc.visuel, sc.effet, { parametres: sc.parametres, images: sc.images, sortie: sc.sortie, calque })));
  const s = etat.scenario.scenes[i];
  toast(s.calque ? `Scène ${i + 1} : texte en calque « ${s.calque.texte} », ${sec(P.dureeScene(s))} s. Le calque économise ${sec(P.economieCalque(s))} s.`
    : `Scène ${i + 1} : calque retiré`);
}
function panneauCalque(s, i) {
  const c = s.calque || { texte: '', mode: 'decoupe', hauteur: 'milieu', vitesse: 'normale', motif: P.EFFETS_REPETES.includes(s.effet) ? 'boucler' : 'etirer' };
  const pan = document.createElement('div'); pan.className = 'scene-calque';
  pan.innerHTML = `<label class="champ">Texte qui défile par-dessus le motif <input type="text" placeholder="Ex. : PHARMACIE DE GARDE"></label>
    <div class="calque-choix"></div><p class="economie"></p>
    <div class="rangee"><button class="btn" type="button" data-c="fermer">Fermer</button><button class="btn danger" type="button" data-c="retirer">Retirer le calque</button></div>`;
  const inp = pan.querySelector('input'); inp.value = c.texte;
  inp.onchange = () => definirCalque(i, Object.assign({}, c, { texte: inp.value }));
  const choix = pan.querySelector('.calque-choix');
  const groupe = (titre, options, cle) => {
    const f = document.createElement('fieldset'); f.className = 'segmente';
    f.innerHTML = `<legend></legend><div class="segments"></div>`;
    f.querySelector('legend').textContent = titre;
    for (const [v, t] of options) {
      const l = document.createElement('label'); l.className = 'segment';
      l.innerHTML = `<input type="radio" name="calque-${i}-${cle}" value="${v}"><span></span>`;
      l.querySelector('span').textContent = t;
      const r = l.querySelector('input'); r.checked = c[cle] === v;
      r.onchange = () => { if (c.texte.trim()) definirCalque(i, Object.assign({}, c, { [cle]: v })); else { c[cle] = v; } };
      f.querySelector('.segments').appendChild(l);
    }
    choix.appendChild(f);
  };
  groupe('Mode', Object.entries(P.MODES_CALQUE), 'mode');
  groupe('Hauteur du texte', Object.entries(P.HAUTEURS_CALQUE), 'hauteur');
  groupe('Vitesse', Object.entries(P.VITESSES_TEXTE).map(([k, v]) => [k, v.nom]), 'vitesse');
  groupe('Effet du motif sous le texte', [['etirer', 'Ramené'], ['boucler', 'Bouclé']], 'motif');
  pan.querySelector('.economie').textContent = s.calque
    ? `Le motif et le texte se jouent en même temps : le calque économise ${sec(P.economieCalque(s))} s (sans lui, le texte demanderait une scène de plus).`
    : 'Tapez un texte : il défilera par-dessus le motif, sans durée en plus. « Découpe » éteint les LED du motif sous les lettres.';
  pan.querySelector('[data-c="fermer"]').onclick = () => basculerCalque(i);
  pan.querySelector('[data-c="retirer"]').onclick = () => { etat.calqueOuvert = null; definirCalque(i, null); };
  return pan;
}
function fermerEffets() {
  const d = $('dialogueEffets'); if (d.open && d.close) d.close();
}
$('fermerEffets').onclick = fermerEffets;

/* ------------------------------------------------------------------ */
/* Carte à deux faces : la fenêtre « Retourner vers… »                 */
/* ------------------------------------------------------------------ */
/* Un clic sur un pictogramme, un visuel ou un émoji l'applique comme verso ; un texte court
 * s'applique avec son bouton, ou est refusé avec l'explication s'il ne tient pas dans l'écran. */
const PICTOS = P.pictogrammesDe(DEFAUTS);
const gPicto = geometrie(4, 4);                 // panneau LED des cartes de pictogramme : 68 px
/* Les navigateurs ne savent pas tous couper un mot français : les noms trop longs pour une carte
 * reçoivent des césures possibles (trait d'union conditionnel, invisible si le mot tient). */
const CESURES = { 'Électrocardiogramme': 'Électro\u00ADcardio\u00ADgramme' };
const coupable = nom => nom.replace(/[^\s]+/g, mot => CESURES[mot] || mot);
function carteVisuel(nom, grille, action, choisi) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'carte-picto' + (choisi ? ' choisi' : '');
  b.setAttribute('aria-pressed', String(!!choisi)); b.title = nom;
  b.innerHTML = `<canvas width="${gPicto.cote}" height="${gPicto.cote}"></canvas><span></span>`;
  b.querySelector('span').textContent = coupable(nom);
  dessinerLED(b.querySelector('canvas').getContext('2d'), grille, gPicto, { lueur: false });
  b.onclick = action;
  return b;
}
/* Les pictogrammes, par catégorie (un titre par catégorie). */
function remplirPictos(zone, action, choisi) {
  zone.innerHTML = ''; let categorie = null;
  for (const p of PICTOS) {
    if (p.categorie !== categorie) { categorie = p.categorie; const h = document.createElement('h4'); h.textContent = categorie; zone.appendChild(h); }
    zone.appendChild(carteVisuel(p.nom, p.grille, () => action(p), choisi(p)));
  }
}
/* Verso montré sur la carte « Retourner vers… » avant tout choix : la croix en contour (ou pleine). */
const versoApercu = recto => {
  const p = PICTOS.find(x => x.nom === 'Croix en contour' && !P.egal(x.grille, recto)) || PICTOS.find(x => x.nom === 'Croix pleine');
  return { nom: p.nom, grille: P.versHex(p.grille) };
};
for (const [k, v] of Object.entries(P.POLICES)) $('versoPolice').add(new Option(v, k));
/* La même fenêtre sert au verso d'une carte (« retourner ») et à l'autre dessin d'une métamorphose ou d'un cube. */
const TEXTES_VERSO = {
  retourner: { titre: () => 'Retournement vers…', aide: 'un clic choisit le visuel du verso de la carte', champ: 'Texte du verso', valider: 'Retourner vers ce texte' },
  metamorphose: { titre: role => (role === 'sortie' ? 'Métamorphose vers…' : 'Métamorphose depuis…'), aide: 'un clic choisit l\'autre dessin ; ses points glissent pour former le motif, ou l\'inverse en sortie', champ: 'Texte court', valider: 'Utiliser ce texte' },
  cube: { titre: () => 'L\'autre dessin du cube', aide: 'un clic choisit le dessin des autres faces ; le cube commence dessus, ou finit dessus en sortie', champ: 'Texte court', valider: 'Utiliser ce texte' },
};
function ouvrirVerso(p = {}, effet = 'retourner') {
  etat.versoEffet = effet;
  const textes = TEXTES_VERSO[effet];
  $('dialogueVersoTitre').textContent = textes.titre(etat.versoCible === 'creer' ? etat.roleCreer : etat.roleEffets); $('versoAide').textContent = textes.aide;
  $('versoTexteNom').textContent = textes.champ; $('versoTexteValider').textContent = textes.valider;
  $('versoSensChoix').hidden = $('versoDefilerChoix').hidden = effet !== 'retourner';
  const v = P.normaliserVerso(p.verso), hex = v && v.grille, choisi = g => hex === P.versHex(g);
  document.querySelectorAll('input[name="versoSens"]').forEach(r => { r.checked = r.value === (p.sens === 'vertical' ? 'vertical' : 'horizontal'); });
  remplirPictos($('versoPictos'), x => appliquerVerso({ nom: x.nom, grille: P.versHex(x.grille) }), x => choisi(x.grille));
  const visuels = mesVisuels(), zv = $('versoVisuels'), ze = $('versoEmojis');
  zv.innerHTML = ''; $('versoVisuelsVide').hidden = visuels.length > 0;
  for (const x of visuels) zv.appendChild(carteVisuel(x.nom, P.depuisHex(x.grille), () => appliquerVerso({ nom: x.nom, grille: x.grille }), hex === x.grille));
  ze.innerHTML = '';
  for (const e of P.EMOJIS) ze.appendChild(carteVisuel(e.titre, e.grille, () => appliquerVerso({ nom: e.titre, grille: P.versHex(e.grille) }), choisi(e.grille)));
  $('versoTexte').value = v && v.texte ? v.texte : ''; $('versoPolice').value = v && v.texte ? v.police : 'petit';
  $('versoDefiler').checked = !!p.defiler; $('versoErreur').hidden = true;
  const d = $('dialogueVerso'); if (d.showModal && !d.open) d.showModal();
}
const sensVerso = () => { const r = [...document.querySelectorAll('input[name="versoSens"]')].find(x => x.checked); return r ? r.value : 'horizontal'; };
function fermerVerso() { const d = $('dialogueVerso'); if (d.open && d.close) d.close(); }
/* Applique le verso : à la scène en cours (etat.sceneEffets), ou à la scène que prépare l'étape
 * Créer (etat.versoCible === 'creer') ; rend false si refusé. */
function appliquerVerso(verso, defiler = false, sens = sensVerso()) {
  const erreur = $('versoErreur');
  if (verso && verso.texte !== undefined && !String(verso.texte).trim()) { erreur.textContent = 'Tapez un texte court (2 lettres au plus), ou choisissez un visuel.'; erreur.hidden = false; return false; }
  const effet = etat.versoEffet || 'retourner', carte = effet === 'retourner';
  const p = P.parametresEffet(effet, carte ? { verso, sens, defiler } : { verso });
  const refus = P.refusVerso(p) && !carte ? 'Ce texte ne tient pas dans les 16 colonnes de l\'écran : 2 lettres au plus.' : P.refusVerso(p);
  if (refus) { erreur.textContent = refus; erreur.hidden = false; return false; }
  fermerVerso();
  if (etat.versoCible === 'creer') choisirEffetCreer(effet, p, false, true); else choisirEffetScene(effet, p, false, true);
  return true;
}
$('formVerso').onsubmit = e => { e.preventDefault(); appliquerVerso({ texte: $('versoTexte').value, police: $('versoPolice').value }, $('versoDefiler').checked); };
/* Sans verso, rien ne change ; la galerie redessinée remet la carte « Retournement » dans son mode. */
function annulerVerso() {
  fermerVerso(); toast((etat.versoEffet || 'retourner') !== 'retourner' ? 'Aucun dessin choisi : rien n\'a changé' : 'Aucun verso choisi : rien n\'a changé');
  if (etat.versoCible === 'creer') afficherEffetsCreer(); else if ($('dialogueEffets').open) afficherEffetsScene();
}
$('versoAnnuler').onclick = annulerVerso;
$('dialogueVerso').addEventListener('cancel', e => { e.preventDefault(); annulerVerso(); });     // touche Échap

function modifierScene(i, change) {
  memoriser();
  const sc = Object.assign({}, etat.scenario.scenes[i]);
  change(sc);
  if (sc.visuel.type === 'texte') sc.images = P.dureeScene(sc);
  etat.scenario.scenes[i] = sc; etat.sceneChoisie = i;
  apresModification();
}
/* Réglages d'une scène de texte quand l'animation change : la vitesse (et l'entrée des lettres) restent,
 * ceux du volume sont ajoutés ou retirés. */
const parametresTexteScene = (effet, p) => Object.assign(p.entree && effet === 'lettres' ? { vitesse: p.vitesse, entree: p.entree } : { vitesse: p.vitesse }, P.parametresTexte(effet, p));
/* Change une scène de texte, sauf si le texte ne peut pas être affiché ainsi (un mot trop large pour une face) :
 * la scène reste alors inchangée et l'explication s'affiche. */
function changerTexte(i, change) {
  const sc = Object.assign({}, etat.scenario.scenes[i]); sc.parametres = Object.assign({}, sc.parametres);
  change(sc);
  const r = P.etapesTexte(sc.visuel.texte, sc.visuel.police, sc.effet, sc.parametres.vitesse, sc.parametres.entree, sc.parametres);
  if (r.erreur) { toast(`Réglage refusé : ${r.erreur}`); afficherScenes(); return false; }
  modifierScene(i, x => Object.assign(x, sc));
  return true;
}
/* « Continuer sur le verso » : après une scène qui se retourne vers un visuel, ou s'y métamorphose,
 * la scène suivante commence directement sur ce visuel (image fixe, sans effet d'entrée). */
function continuerSurVerso(i) {
  const s = etat.scenario.scenes[i];
  const final = s && P.dessinFinal(s);
  if (!final) return;
  const v = P.visuelMotif(final.grille, final.nom), scene = P.nouvelleScene(v, 'fixe');
  ajouterScenes([scene], `« ${v.nom} », ${s.sortie.effet === 'retourner' ? 'sur le verso' : 'à la suite'} de la scène ${i + 1}, ${sec(scene.images)} s`, i + 1);
}
/* « Garder ce visuel » : le motif de la scène rejoint Mes visuels. */
function garderVisuelScene(i) {
  const s = etat.scenario.scenes[i];
  if (!s || s.visuel.type !== 'motif') return;
  const deja = mesVisuels().some(v => v.grille === P.versHex(s.visuel.grille));
  garderVisuels([s]);
  toast(deja ? `« ${s.visuel.nom} » est déjà dans Mes visuels : il passe en tête` : `« ${s.visuel.nom} » gardé dans Mes visuels (étape Créer)`);
}
function deplacerScene(de, vers) {
  const sc = etat.scenario.scenes;
  if (de === vers || vers < 0 || vers >= sc.length) return;
  memoriser();
  const [s] = sc.splice(de, 1); sc.splice(vers, 0, s); etat.sceneChoisie = vers;
  apresModification(); toast(`Scène déplacée en position ${vers + 1}`);
}
function supprimerScene(i) {
  memoriser();
  const [s] = etat.scenario.scenes.splice(i, 1);
  etat.sceneChoisie = Math.max(0, Math.min(i, etat.scenario.scenes.length - 1));
  apresModification(); toast(`Scène supprimée : ${nomScene(s)} (Ctrl+Z pour annuler)`);
}
/* Clic sur une scène : elle est marquée et l'aperçu montre sa première image. */
function choisirScene(i) {
  etat.sceneChoisie = i; afficherScenes();
  const debut = etat.scenario.scenes.slice(0, i).reduce((t, s) => t + P.dureeScene(s), 0);
  allerImage(Math.min(debut, P.IMAGES_MAX - 1));
}
/* Ajoute des scènes à la fin du scénario (depuis l'étape Créer). Si l'ajout ne tient pas dans le
 * budget, on prévient AVANT, avec le temps restant, et on propose : ajuster, remplacer, annuler. */
const fmtImages = n => `${sec(n)} s (${n} images)`;
function ajouterScenes(scenes, libelle, position = null) {
  const avant = P.longueurScenario(etat.scenario), ajout = scenes.reduce((t, s) => t + P.dureeScene(s), 0);
  if (avant + ajout > P.IMAGES_MAX) {
    etat.ajoutEnAttente = { scenes, libelle, position };
    $('dialogueAjoutTitre').textContent = 'Cet ajout ne tient pas dans le budget';
    $('ajoutAjuster').disabled = false; $('ajoutRemplacer').hidden = false;
    const reste = P.IMAGES_MAX - avant;
    $('dialogueAjoutTexte').textContent = (reste > 0 ? `Il reste ${fmtImages(reste)} dans le budget` : reste === 0 ? 'Le budget est déjà plein' : 'Le budget est déjà dépassé')
      + ` ; l'ajout (${libelle}) dure ${fmtImages(ajout)}, soit ${fmtImages(avant + ajout - Math.max(avant, P.IMAGES_MAX))} de trop.`
      + ' « Ajuster au budget » raccourcit les scènes de motif pour tout faire tenir ; « Remplacer le scénario » ne garde que cet ajout.';
    const d = $('dialogueAjout'); if (d.showModal) d.showModal();
    return;
  }
  appliquerAjout(scenes, libelle, 'ajouter', position);
}
function appliquerAjout(scenes, libelle, mode, position = null) {
  arreter(); memoriser(); garderVisuels(scenes);
  if (mode === 'remplacer') etat.scenario.scenes = scenes.slice();
  else if (position != null) etat.scenario.scenes.splice(position, 0, ...scenes);
  else etat.scenario.scenes.push(...scenes);
  let message = mode === 'remplacer' ? `Scénario remplacé par : ${libelle}` : `Ajouté au scénario : ${libelle}`;
  if (mode === 'ajuster') {
    const r = P.ajusterAuBudget(etat.scenario);
    if (r.change) etat.scenario = r.scenario;
    message += `. ${r.message}`;
  }
  etat.sceneChoisie = mode !== 'remplacer' && position != null ? position : etat.scenario.scenes.length - 1;
  apresModification();
  toast(`${message}. Budget : ${P.decrireBudget(etat.scenario).texte}`);
}
function fermerAjout(mode) {
  const a = etat.ajoutEnAttente; etat.ajoutEnAttente = null;
  const d = $('dialogueAjout'); if (d.open && d.close) d.close();
  if (!a) return;
  if (a.changement) {                              // changement d'effet d'une scène
    const c = a.changement;
    if (mode === 'ajuster') appliquerEffetScene(c.i, c.role, c.effet, c.parametres, c.depuisReglage, true);
    else { if (c.depuisReglage) afficherEffetsScene(); toast('Changement annulé : le scénario n\'a pas changé'); }
    return;
  }
  if (mode) appliquerAjout(a.scenes, a.libelle, mode, a.position); else toast('Ajout annulé : le scénario n\'a pas changé');
}
$('ajoutAjuster').onclick = () => fermerAjout('ajuster');
$('ajoutRemplacer').onclick = () => fermerAjout('remplacer');
$('ajoutAnnuler').onclick = () => fermerAjout(null);
$('dialogueAjout').addEventListener('cancel', () => fermerAjout(null));     // touche Échap
function afficherFin() {
  const zone = $('finChoix');
  if (!zone.dataset.construit) {
    zone.dataset.construit = '1';
    for (const [k, v] of Object.entries(P.FINS)) {
      const l = document.createElement('label'); l.className = 'segment'; l.title = v;
      l.innerHTML = `<input type="radio" name="finScenario" value="${k}"><span></span>`;
      l.querySelector('input').setAttribute('aria-label', v);
      l.querySelector('span').textContent = FINS_COURTES[k];
      l.querySelector('input').onchange = () => choisirFin(k);
      zone.appendChild(l);
    }
  }
  zone.querySelectorAll('input').forEach(i => { i.checked = i.value === etat.scenario.fin; });
  const f = P.decrireFin(etat.scenario), p = $('finExplication');
  p.textContent = f.texte;
  p.className = 'fin-explication' + (f.niveau === 'attention' ? ' attention' : '');
  $('passerAjuster').hidden = !f.proposerAjuster;
}
function choisirFin(k) {
  if (etat.scenario.fin === k) return;
  memoriser(); etat.scenario.fin = k; apresModification();
  toast(`Fin du scénario : ${P.FINS[k]}. ${P.decrireFin(etat.scenario).texte}`);
}
$('passerAjuster').onclick = () => choisirFin('ajuster');
function apresModification() {
  if (etat.resultat) afficherEffetsCreer();             // le coût des effets dépend du budget restant
  afficherScenes(); afficherBudget(); afficherFin(); afficherExemples(); afficherMesScenarios(); afficherExport(); verifier(); rafraichirCcm(); sauverLocal();
  if (etat.lecture) lancerLecture(); else allerImage(etat.imageAffichee || 0);
}

/* ------------------------------------------------------------------ */
/* Aperçu du scénario, à la vitesse réelle (P.DUREE_IMAGE_MS par image) */
/* ------------------------------------------------------------------ */
const apercu = $('apercuScenario');
const gAp = geometrie(30, 8);
apercu.width = apercu.height = gAp.cote;
const ctxAp = apercu.getContext('2d');
/* Affiche l'image k du compteur : panneau LED, chronomètre, case courante de la barre de budget. */
function allerImage(k) {
  const d = P.deroulerScenario(etat.scenario);
  etat.imageAffichee = k;
  dessinerLED(ctxAp, d.images[k], gAp);
  $('progression').style.width = (100 * (k + 1) / P.IMAGES_MAX) + '%';
  $('chrono').textContent = `${sec(k)} s / ${sec(P.IMAGES_MAX)} s`;
  casesBudget.forEach((c, i) => c.classList.toggle('courante', i === k));
}
function lire() {
  if (etat.lecture) return arreter();
  const d = P.deroulerScenario(etat.scenario), t0 = performance.now(), depart = etat.imageAffichee || 0;
  let dernier = -1;
  const pas = () => {
    const k = (depart + Math.floor((performance.now() - t0) / P.DUREE_IMAGE_MS)) % P.IMAGES_MAX;
    if (k === dernier) return; dernier = k;
    etat.imageAffichee = k;
    dessinerLED(ctxAp, d.images[k], gAp);
    $('progression').style.width = (100 * (k + 1) / P.IMAGES_MAX) + '%';
    $('chrono').textContent = `${sec(k)} s / ${sec(P.IMAGES_MAX)} s`;
    casesBudget.forEach((c, i) => c.classList.toggle('courante', i === k));
  };
  etat.lecture = setInterval(pas, 16); pas();
  boutonIcone($('lire'), 'stop', 'Arrêter');
}
function arreter() {
  if (!etat.lecture) return;
  clearInterval(etat.lecture); etat.lecture = null;
  boutonIcone($('lire'), 'lecture', 'Lire');
}
/* (Re)lance la lecture depuis le début. */
function lancerLecture() { arreter(); etat.imageAffichee = 0; lire(); }
/* Passe à la page Scénario et lance l'aperçu à la vitesse réelle : effet visible immédiat. */
function montrerApercu() {
  if (location.hash !== '#animation') location.hash = 'animation';
  afficherPage();
  lancerLecture();
  if (apercu.scrollIntoView) apercu.scrollIntoView({ block: 'nearest' });
}
$('lire').onclick = lire;

/* ------------------------------------------------------------------ */
/* 1. Image : chargement, analyse, vues                                */
/* ------------------------------------------------------------------ */
const TAILLE_ANALYSE = 400;
function chargerImageElement(img, nom) {
  const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
  if (!W || !H) return toast('Image illisible');
  const k = TAILLE_ANALYSE / Math.max(W, H);
  const w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = k < 1 || Math.max(W, H) > 64;        // pixel-art : agrandi sans flou
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);
  etat.image = { w, h, data: ctx.getImageData(0, 0, w, h).data, canvas: c, nom: nom || 'image' };
  if (nom !== 'Dessin') etat.imageSource = { el: img, nom };
  analyser();
  $('genererAnim').disabled = false;
}
function chargerFichier(fichier) {
  if (!fichier || !/^image\//.test(fichier.type)) return toast('Ce fichier n\'est pas une image');
  if (etat.onglet !== 'image') changerOnglet('image');
  const url = URL.createObjectURL(fichier), img = new Image();
  img.onload = () => { chargerImageElement(img, fichier.name); URL.revokeObjectURL(url); };
  img.onerror = () => toast('Impossible de lire cette image');
  img.src = url;
}
const depot = $('depot');
depot.onclick = () => $('fichierImage').click();
$('fichierImage').onchange = e => chargerFichier(e.target.files[0]);
['dragenter', 'dragover'].forEach(t => depot.addEventListener(t, e => { e.preventDefault(); depot.classList.add('survol'); }));
['dragleave', 'drop'].forEach(t => depot.addEventListener(t, e => { e.preventDefault(); depot.classList.remove('survol'); }));
depot.addEventListener('drop', e => chargerFichier(e.dataTransfer.files[0]));
document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files[0]) chargerFichier(e.dataTransfer.files[0]); });
document.addEventListener('paste', e => {
  const it = [...(e.clipboardData || {}).items || []].find(i => i.type.startsWith('image/'));
  if (it) chargerFichier(it.getAsFile());
});

let minuterieAnalyse = null;
function analyser() {
  if (!etat.image || etat.image.repris) return;      // visuel repris de Mes visuels : rien à analyser
  clearTimeout(minuterieAnalyse);
  minuterieAnalyse = setTimeout(() => {
    etat.resultat = P.analyserImage(etat.image, etat.options);
    dessinerAnalyse();
  }, 60);
}
function dessinerAnalyse() {
  const r = etat.resultat, im = etat.image;
  const cv = $('vueAnalyse'), ctx = cv.getContext('2d');
  const k = Math.min(cv.width / im.w, cv.height / im.h), ox = (cv.width - im.w * k) / 2, oy = (cv.height - im.h * k) / 2;
  ctx.fillStyle = '#0a1015'; ctx.fillRect(0, 0, cv.width, cv.height);
  // damier sous l'image (transparence)
  ctx.save(); ctx.beginPath(); ctx.rect(ox, oy, im.w * k, im.h * k); ctx.clip();
  for (let y = 0; y < cv.height; y += 10) for (let x = 0; x < cv.width; x += 10) { ctx.fillStyle = ((x + y) / 10) % 2 ? '#2a333b' : '#1e262d'; ctx.fillRect(x, y, 10, 10); }
  ctx.restore();
  ctx.globalAlpha = 0.55; ctx.drawImage(im.canvas, ox, oy, im.w * k, im.h * k); ctx.globalAlpha = 1;
  // contour de l'objet et details
  const ov = ctx.createImageData(im.w, im.h), d = ov.data, { masque, detailPx, w, h } = r;
  if (!r.photo || r.mode === 'details' || r.mode === 'silhouette' || r.mode === 'contour') {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (detailPx[i]) { d[i * 4] = 255; d[i * 4 + 1] = 181; d[i * 4 + 2] = 71; d[i * 4 + 3] = 170; }
      else if (masque[i]) {
        const bordObj = x === 0 || y === 0 || x === w - 1 || y === h - 1 || !masque[i - 1] || !masque[i + 1] || !masque[i - w] || !masque[i + w];
        if (bordObj) { d[i * 4] = 47; d[i * 4 + 1] = 255; d[i * 4 + 2] = 122; d[i * 4 + 3] = 255; }
        else { d[i * 4] = 47; d[i * 4 + 1] = 224; d[i * 4 + 2] = 122; d[i * 4 + 3] = 60; }
      }
    }
  }
  const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h; tmp.getContext('2d').putImageData(ov, 0, 0);
  ctx.imageSmoothingEnabled = false; ctx.drawImage(tmp, ox, oy, w * k, h * k); ctx.imageSmoothingEnabled = true;
  // cadrage 16x16
  const c = r.cadre;
  ctx.strokeStyle = 'rgba(79,179,255,.35)'; ctx.lineWidth = 1;
  for (let i = 1; i < N; i++) {
    ctx.beginPath(); ctx.moveTo(ox + (c.bx + i * c.sx) * k, oy + c.by * k); ctx.lineTo(ox + (c.bx + i * c.sx) * k, oy + (c.by + N * c.sy) * k); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ox + c.bx * k, oy + (c.by + i * c.sy) * k); ctx.lineTo(ox + (c.bx + N * c.sx) * k, oy + (c.by + i * c.sy) * k); ctx.stroke();
  }
  ctx.strokeStyle = '#4fb3ff'; ctx.lineWidth = 2;
  ctx.strokeRect(ox + c.bx * k, oy + c.by * k, N * c.sx * k, N * c.sy * k);
  // rendu LED
  dessinerPixels(r);
  // constat
  const nomsModes = { fidele: 'pixelisation fidèle', details: 'silhouette + détails', silhouette: 'silhouette pleine', contour: 'contours', trame: 'tramage', lumiere: 'zones claires' };
  const hex = '#' + r.fond.map(v => v.toString(16).padStart(2, '0')).join('');
  const src = { alpha: 'transparence de l\'image', fond: `fond ${r.fondUniforme ? 'uni' : 'varié'} <span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${hex};vertical-align:-1px"></span> ${hex}`, sombre: 'objet sombre', clair: 'objet clair' }[r.source];
  $('constat').innerHTML = r.photo && (r.mode === 'trame' || r.mode === 'lumiere')
    ? `<b>Photo ou scène sans fond uni</b> : rendu « ${nomsModes[r.mode]} ». Pour isoler un objet, choisissez « Objet sombre » ou « Objet clair ».<br><b>${r.leds}</b> LED allumées sur 256.`
    : `Objet isolé par ${src} : <b>${(r.fractionObjet * 100).toFixed(0)} %</b> de l'image · <b>${r.details}</b> LED de détail · rendu <b>${nomsModes[r.mode]}</b> · <b>${r.leds}</b> LED allumées.`;
  $('legendeLED').textContent = `Rendu sur les 4 matrices · ${r.leds} LED` + (r.fidelite != null ? ` · fidélité ${(r.fidelite * 100).toFixed(0)} %` : '');
  if (r.mode === 'fidele') {
    const quoi = { objet: 'l\'objet', clair: 'les zones claires', sombre: 'les zones sombres' }[r.allumer];
    $('constat').innerHTML = `<b>Pixelisation fidèle</b> : ${r.cadrage === 'image' ? 'image entière' : 'cadrage sur l\'objet'}, LED allumées pour ${quoi}`
      + (r.photo ? ' (photo ou scène sans fond uni)' : ` · objet isolé par ${src}`)
      + `.<br>Ressemblance avec l'image : <b>${(r.fidelite * 100).toFixed(0)} %</b> · <b>${r.leds}</b> LED allumées sur 256`
      + (r.details ? ` · <b>${r.details}</b> LED éteintes pour les détails` : '') + '.';
  }
  demarrerApercu();
}
/* ------------------------------------------------------------------ */
/* Galerie d'effets : un aperçu animé par effet, sur LE visuel         */
/* ------------------------------------------------------------------ */
/* Une seule minuterie anime toutes les cartes de toutes les galeries, et seulement celles qui
 * sont visibles à l'écran (IntersectionObserver) : rien ne tourne tant qu'aucune galerie ne se voit. */
const galeries = new Set();
let minuterieEffets = null;
const gCarte = geometrie(5, 4);                 // panneau LED des cartes : 84 px
const observateur = typeof IntersectionObserver === 'function'
  ? new IntersectionObserver(entrees => {
    for (const e of entrees) for (const g of galeries) if (g.conteneur === e.target) g.visible = e.isIntersecting;
    animerGaleries();
  })
  : null;
function animerGaleries() {
  const actives = [...galeries].some(g => g.visible);
  if (!actives) { clearInterval(minuterieEffets); minuterieEffets = null; return; }
  if (minuterieEffets) return;
  const t0 = performance.now();
  minuterieEffets = setInterval(() => {
    const k = Math.floor((performance.now() - t0) / P.DUREE_IMAGE_MS);
    for (const g of galeries) if (g.visible) for (const c of g.cartes) {
      const i = k % c.images.length;
      if (i !== c.dernier) { c.dernier = i; dessinerLED(c.ctx, c.images[i], gCarte, { lueur: false }); }
    }
  }, 30);
}
/* Coût d'un effet, par rapport au budget restant : « 4,10 s · 64 images », « dépasse de 2,43 s ». */
function texteCout(n, restant) {
  const trop = n - Math.max(0, restant);
  return { cout: `${sec(n)} s · ${n} images`, depasse: trop > 0 ? `dépasse de ${sec(trop)} s` : '' };
}
/* Nom d'un effet avec ses réglages : « Clignotement × 3 », « Rotation (en continu) ». */
/* Réglages qui se font sur la carte d'un effet (liste de choix). */
const REGLAGES_CARTE = {
  rotation: { cle: 'mode', titre: 'Par quarts de tour, ou en continu', options: [['quarts', 'Quarts'], ['continu', 'Continu']] },
  quarts: { cle: 'mode', titre: 'Cumulatif : les quarts s\'ajoutent. Tourniquet : un quart à la fois. Moitiés : gauche, droite, haut, bas.',
    options: [['cumulatif', 'Cumulatif'], ['tourniquet', 'Tourniquet'], ['moities', 'Moitiés']] },
  spirale: { cle: 'sens', titre: 'Du bord vers le centre, ou du centre vers le bord', options: [['centre', 'Vers le centre'], ['dehors', 'Depuis le centre']] },
  defilement: { cle: 'mode', titre: 'Traverse l\'écran, ou en boucle : ce qui sort à gauche rentre à droite', options: [['traverse', 'Traverse'], ['boucle', 'En boucle']] },
};
const NOMS_REGLAGES = { rotation: { quarts: 'par quarts', continu: 'en continu' }, quarts: { cumulatif: 'cumulatif', tourniquet: 'tourniquet', moities: 'moitiés' },
  defilement: { traverse: 'traverse', boucle: 'en boucle' },
  spirale: { centre: 'vers le centre', dehors: 'depuis le centre' } };
/* Le mode de la carte « Retournement » en sous-titre : « sur lui-même », « vers « Lune » »,
 * « vers le texte « PHARMACIE » », ou « vers… (verso à choisir) ». */
const modeRetournement = q => (!q ? 'sur lui-même' : !q.verso ? 'vers… (verso à choisir)'
  : q.verso.texte ? `vers le texte « ${q.verso.texte} »` : `vers « ${q.verso.nom} »`);
/* Nom d'un effet avec ses réglages : « Clignotement × 3 », « Rotation (en continu) », « Quarts (tourniquet) ». */
function nomEffetDe(effet, p = {}) {
  if (!effet) return 'aucune';
  const q = P.parametresEffet(effet, p), r = REGLAGES_CARTE[effet];
  if (effet === 'defilement') return q.mode === 'boucle' ? 'Défilement en boucle' : P.EFFETS[effet].nom;
  if (effet === 'retournement') return 'Retournement sur lui-même';
  if (effet === 'retourner') return `Retournement ${modeRetournement(q)}${q.verso && q.defiler ? ', puis défiler' : ''}${q.verso && q.sens === 'vertical' ? ' (vertical)' : ''}`;
  if (P.EFFETS[effet].autreDessin && q.verso) return `${P.EFFETS[effet].nom} avec « ${q.verso.nom} »`;
  return P.EFFETS[effet].nom + (effet === 'clignotement' ? ` × ${q.fois}` : r ? ` (${NOMS_REGLAGES[effet][q[r.cle]]})` : '');
}
/* Construit la galerie dans « conteneur ». o : { role ('entree' | 'sortie'), grille,
 * duree(effet, parametres) -> images, restant (images libres), trop(effet, parametres) -> images
 * de trop (facultatif), choisi (effet ou null), retournement ({ mode: 'lui' | 'vers', parametres }
 * de la carte « Retournement »), parametresDe(effet) -> réglages en cours de l'effet,
 * onChoix(effet ou null, parametres, depuisReglage), onAutreDessin(parametres, effet) pour la métamorphose et le cube }.
 * En sortie, les aperçus jouent l'effet comme il sera joué (à l'envers pour une apparition), et la
 * première carte est « Aucune sortie ». Les effets sans sens dans le rôle ne sont pas proposés.
 * La carte « Retournement » a deux modes : « sur lui-même » (effet 'retournement') et « vers un
 * autre visuel » (sortie 'retourner', choisie par onChoix('retourner', …)).
 * Les cartes ne montrent que leur durée : le dépassement du budget est dit une seule fois, par le
 * bandeau au-dessus de la galerie. Rend { depasse } : au moins une carte ne tient pas.
 * Les familles sont repliées : leur en-tête (chevron, aperçu, noms des effets, effet choisi) suffit
 * à s'orienter, un clic déroule les cartes et referme l'autre famille ouverte (basculerFamille).
 * Les cartes d'une famille ne sont construites qu'à sa première ouverture. */
const MODES_RETOURNEMENT = [['lui', 'Sur lui-même'], ['vers', 'Vers un autre visuel']];
function creerGalerieEffets(conteneur, o) {
  let g = [...galeries].find(x => x.conteneur === conteneur);
  if (!g) { g = { conteneur, cartes: [], familles: [], fixes: [], ouverte: null, visible: !observateur }; galeries.add(g); if (observateur) observateur.observe(conteneur); }
  const role = o.role || 'entree', ret = o.retournement || { mode: 'lui', parametres: null };
  let depasse = false;
  const pretes = new Map();                        // effet -> { carte, ctx, images, nom } : une carte n'est construite qu'une fois
  const preparer = effet => { if (!pretes.has(effet)) pretes.set(effet, construireCarte(effet)); return pretes.get(effet); };
  const construireCarte = effet => {
    const parametres = effet ? P.parametresEffet(effet, o.parametresDe ? o.parametresDe(effet) : {}) : {};
    const choisi = effet === o.choisi;
    const carte = document.createElement('div');
    carte.className = 'carte-effet' + (choisi ? ' choisi' : '');
    carte.setAttribute('role', 'button'); carte.tabIndex = 0; carte.setAttribute('aria-pressed', String(choisi));
    carte.innerHTML = `<canvas width="${gCarte.cote}" height="${gCarte.cote}"></canvas><b></b><small class="sens" hidden></small><small class="cout"></small><small class="note" hidden></small>`;
    let images, choisir = () => o.onChoix(effet, parametres, false);
    const ligneSens = carte.querySelector('.sens');
    if (!effet) {                                  // pas de sortie : l'entrée occupe toute la scène
      images = [o.grille];
      carte.querySelector('b').textContent = 'Aucune sortie';
      carte.querySelector('.cout').textContent = 'l\'entrée occupe toute la scène';
    } else if (effet === 'retournement' && ret.mode === 'vers' && choisi) {
      // « vers un autre visuel » : le recto se retourne sur le verso choisi (sinon, sur un exemple)
      const pv = P.parametresEffet('retourner', ret.parametres && ret.parametres.verso ? ret.parametres : Object.assign({}, ret.parametres, { verso: versoApercu(o.grille) }));
      const n = o.duree('retourner', pv), tour = Math.max(P.minimumEffet('retourner', pv), P.defautEffet('retourner', pv));
      const flip = P.imagesSortie(o.grille, 'retourner', tour, pv);
      images = role === 'sortie' ? P.imagesSortie(o.grille, 'retourner', n, pv) : [...Array.from({ length: 12 }, () => o.grille), ...flip];
      carte.querySelector('b').textContent = P.EFFETS.retournement.court;
      ligneSens.textContent = modeRetournement(ret.parametres); ligneSens.hidden = false;
      carte.title = `${nomEffetDe('retourner', ret.parametres || {})}. ${P.AIDE_RETOURNEMENT}. Un clic change le verso.`;
      carte.querySelector('.cout').textContent = texteCout(n, Infinity).cout;
      choisir = () => o.onChoix('retourner', ret.parametres || {}, false);       // rouvre le choix du verso
    } else {
      const n = o.duree(effet, parametres), cout = texteCout(n, o.restant);
      images = role === 'sortie' ? P.imagesSortie(o.grille, effet, n, parametres) : P.imagesEffet(o.grille, effet, n, parametres);
      // nom court sur la carte, nom complet en bulle d'aide ; en sortie, la façon de jouer sur une 2e ligne
      const def = P.EFFETS[effet], mode = role === 'sortie' ? P.modeSortie(effet, parametres) : null;
      const sens = effet === 'retournement' ? 'sur lui-même' : mode === 'inverse' ? 'à l\'envers' : mode === 'propre' ? def.sens : '';
      carte.querySelector('b').textContent = def.court;
      carte.title = effet === 'retournement' ? `Retournement : ${P.AIDE_RETOURNEMENT}.`
        : nomEffetDe(effet, parametres) + (def.aide ? `. ${def.aide}` : '') + (mode === 'inverse' ? '. En sortie, joué à l\'envers' : mode === 'propre' ? `. En sortie : ${def.sens}` : '');
      ligneSens.textContent = sens; ligneSens.hidden = !sens;
      carte.querySelector('.cout').textContent = cout.cout;
      const invisible = effet !== 'fixe' && images.every(x => P.egal(x, images[0]));   // l'image fixe ne bouge pas : c'est son principe
      const note = carte.querySelector('.note');
      note.hidden = !invisible;
      note.textContent = !invisible ? '' : 'sans effet visible sur ce motif' + (effet === 'rotation' && parametres.mode === 'quarts' ? ' : essayez « Continu »'
        : effet === 'retournement' ? ' : essayez « Vers un autre visuel »' : '');
      if (effet === 'clignotement') {              // le nombre de fois se règle sur la carte
        const l = document.createElement('label'); l.className = 'reglage-carte'; l.title = 'Nombre de clignotements';
        l.innerHTML = '× <input type="number" min="1" max="20" step="1" aria-label="Nombre de clignotements">';
        const inp = l.querySelector('input'); inp.value = parametres.fois;
        inp.onchange = () => o.onChoix('clignotement', { fois: Math.max(1, Math.min(20, Math.round(+inp.value) || 1)) }, true);
        carte.appendChild(l);
      }
      if (def.autreDessin) {                       // métamorphose, cube : l'autre dessin se choisit dans la même fenêtre que le verso d'une carte
        const autre = P.autreDessin(parametres, o.grille), l = document.createElement('label'), b = document.createElement('button');
        l.className = 'reglage-carte autre-dessin'; b.type = 'button'; b.className = 'btn'; b.textContent = 'Autre dessin…';
        b.title = `Actuellement : ${autre.nom}. Choisir le dessin ${role === 'sortie' ? 'd\'arrivée' : 'de départ'}`;
        b.onclick = () => o.onAutreDessin(parametres, effet);
        l.appendChild(b); carte.appendChild(l);
        ligneSens.textContent = `${role === 'sortie' ? 'vers' : 'depuis'} « ${autre.nom} »`; ligneSens.hidden = false;
      }
      const reglage = REGLAGES_CARTE[effet];
      if (reglage) {                               // rotation, quarts, spirale, défilement : une liste sur la carte
        const l = document.createElement('label'); l.className = 'reglage-carte'; l.title = reglage.titre;
        const sel = document.createElement('select'); sel.setAttribute('aria-label', `${def.court} : ${reglage.titre}`);
        for (const [v, texte] of reglage.options) sel.add(new Option(texte, v));
        sel.value = parametres[reglage.cle];
        sel.onchange = () => o.onChoix(effet, { [reglage.cle]: sel.value }, true);
        l.appendChild(sel); carte.appendChild(l);
      }
    }
    if (effet === 'retournement') {                // « Sur lui-même » / « Vers un autre visuel » : deux boutons
      const f = document.createElement('fieldset'); f.className = 'modes-carte'; f.title = P.AIDE_RETOURNEMENT;   // radio, qui passent à la ligne
      const nomGroupe = `${conteneur.id}-retournement`, actuel = choisi ? ret.mode : null;
      f.innerHTML = '<legend>Retournement</legend>';
      for (const [v, texte] of MODES_RETOURNEMENT) {
        const l = document.createElement('label'), r = document.createElement('input');
        r.type = 'radio'; r.setAttribute('name', nomGroupe); r.value = v; r.checked = v === actuel;
        r.onchange = () => (v === 'vers' ? o.onChoix('retourner', ret.parametres || {}, true) : o.onChoix('retournement', {}, true));
        const t = document.createElement('span'); t.textContent = texte; l.appendChild(r); l.appendChild(t); f.appendChild(l);
      }
      carte.appendChild(f);
    }
    carte.onclick = e => { if (e.target.closest('label, input, select, fieldset')) return; choisir(); };
    carte.onkeydown = e => { if (e.target === carte && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); choisir(); } };
    const ctx = carte.querySelector('canvas').getContext('2d');
    dessinerLED(ctx, images[images.length - 1], gCarte, { lueur: false });
    return { carte, ctx, images, nom: effet ? P.EFFETS[effet].court : 'Aucune sortie', dernier: -1 };
  };
  conteneur.innerHTML = ''; g.familles = []; g.fixes = [];
  if (role === 'sortie') {                         // « Aucune sortie » reste visible au-dessus des familles
    const c = preparer(null); c.carte.className += ' carte-aucune';
    conteneur.appendChild(c.carte); g.fixes.push(c);
  }
  for (const [nom, liste] of P.effetsParFamille(role)) {
    const effets = liste.filter(k => k !== 'retourner');
    for (const k of effets) {                      // le budget se vérifie aussi pour les familles repliées
      const vers = k === 'retournement' && ret.mode === 'vers' && o.choisi === k, e = vers ? 'retourner' : k;
      const p = P.parametresEffet(e, vers ? Object.assign({}, ret.parametres, { verso: (ret.parametres && ret.parametres.verso) || versoApercu(o.grille) }) : o.parametresDe ? o.parametresDe(k) : {});
      if (o.trop ? o.trop(e, p) > 0 : o.duree(e, p) > Math.max(0, o.restant)) depasse = true;
    }
    const choisi = effets.includes(o.choisi) ? o.choisi : null;
    const modele = preparer(choisi || (effets.includes(APERCUS_FAMILLES[nom]) ? APERCUS_FAMILLES[nom] : effets[0]));
    const section = document.createElement('section'), id = `${conteneur.id}-famille${g.familles.length + 1}`;
    section.className = 'famille';
    section.innerHTML = `<h4><button type="button" class="famille-tete" aria-controls="${id}">${icone('suivant')}<canvas width="${gCarte.cote}" height="${gCarte.cote}"></canvas>`
      + `<span class="famille-texte"><b></b><span class="famille-nombre"></span><span class="famille-choix" hidden></span><span class="famille-noms"></span></span></button></h4><div class="famille-cartes" id="${id}"></div>`;
    const tete = section.querySelector('.famille-tete'), marque = section.querySelector('.famille-choix');
    section.querySelector('b').textContent = nom;
    section.querySelector('.famille-nombre').textContent = `${effets.length} effets`;
    section.querySelector('.famille-noms').textContent = effets.map(k => P.EFFETS[k].court).join(', ');
    marque.hidden = !choisi;
    if (choisi) { marque.innerHTML = `${icone('valide')}<span></span>`; marque.querySelector('span').textContent = modele.nom; }
    const ctx = section.querySelector('canvas').getContext('2d');
    dessinerLED(ctx, modele.images[modele.images.length - 1], gCarte, { lueur: false });
    const f = { nom, section, tete, cartes: section.querySelector('.famille-cartes'), apercu: { ctx, images: modele.images, dernier: -1 }, preparer: () => effets.map(preparer), pretes: null };
    tete.onclick = () => basculerFamille(g, nom);
    g.familles.push(f); conteneur.appendChild(section);
  }
  montrerFamilles(g);
  animerGaleries();
  return { depasse };
}
/* L'aperçu joué dans l'en-tête d'une famille, tant que l'effet choisi est dans une autre. */
const APERCUS_FAMILLES = { Magie: 'feuArtifice', '3D': 'filDeFer', Jeux: 'gloutonne', 'Santé': 'electro', Mouvement: 'rotation', Simples: 'spirale' };
/* Montre la famille ouverte (g.ouverte, ou aucune), replie les autres, et n'anime que ce qui se voit. */
function montrerFamilles(g) {
  g.cartes = [...g.fixes];
  for (const f of g.familles) {
    const ouverte = f.nom === g.ouverte;
    f.section.className = 'famille' + (ouverte ? ' ouverte' : '');
    f.tete.setAttribute('aria-expanded', String(ouverte)); f.cartes.hidden = !ouverte;
    if (ouverte && !f.pretes) { f.pretes = f.preparer(); for (const c of f.pretes) f.cartes.appendChild(c.carte); }
    g.cartes.push(f.apercu, ...(ouverte ? f.pretes : []));
  }
}
/* Un clic sur un en-tête : déroule la famille (une seule à la fois) ou la replie. L'en-tête cliqué
 * reste sous la souris même si une famille se referme au-dessus ; puis la page défile juste assez
 * pour montrer les cartes déroulées. */
function basculerFamille(g, nom) {
  const f = g.familles.find(x => x.nom === nom), fenetre = g.conteneur.closest('dialog'), zone = fenetre || window;
  cancelAnimationFrame(defilement);                // un clic pendant le défilement du clic précédent l'arrête
  const avant = f.tete.getBoundingClientRect().top;
  g.ouverte = g.ouverte === nom ? null : nom;
  montrerFamilles(g);
  zone.scrollBy(0, f.tete.getBoundingClientRect().top - avant);
  if (g.ouverte !== nom) return;
  f.section.className += ' deroule';               // le déroulement ne se joue qu'au clic, pas à chaque choix d'effet
  const entete = document.querySelector('header'), bords = fenetre ? fenetre.getBoundingClientRect()
    : { top: getComputedStyle(entete).position === 'sticky' ? entete.getBoundingClientRect().bottom : 0, bottom: window.innerHeight };
  const r = f.section.getBoundingClientRect(), manque = Math.min(r.bottom + 12 - bords.bottom, r.top - 12 - bords.top);
  if (manque > 0) defilerDe(zone, manque);
}
/* Fait défiler la page (ou la fenêtre) de « distance » pixels en un quart de seconde. Le défilement
 * animé du navigateur ne s'arrête pas net : un clic rapide ferait sortir l'en-tête de l'écran. */
let defilement = 0;
function defilerDe(zone, distance) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { zone.scrollBy(0, distance); return; }
  const debut = performance.now(); let fait = 0;
  const avancer = () => {
    const t = Math.min(1, (performance.now() - debut) / 250), voulu = Math.round(distance * (1 - (1 - t) ** 3));
    zone.scrollBy(0, voulu - fait); fait = voulu;
    if (t < 1) defilement = requestAnimationFrame(avancer);
  };
  avancer();
}
const galerieDe = id => [...galeries].find(g => g.conteneur === $(id));
/* Le bandeau au-dessus d'une galerie, quand un effet ne tiendrait pas dans le budget (une seule
 * fois, au lieu d'un message rouge sur chaque carte). contexte : 'creer' (ajout d'une scène) ou
 * 'scene' (changement d'effet d'une scène existante). */
function afficherBandeau(el, depasse, restant, contexte) {
  el.hidden = !depasse; if (!depasse) return;
  const debut = restant <= 0 ? `Le scénario est plein (${sec(P.IMAGES_MAX)} s).` : `Il reste ${sec(restant)} s dans le budget.`;
  el.textContent = debut + (contexte === 'creer'
    ? (restant <= 0 ? ' Cette scène ne tiendra pas' : ' Un effet plus long ne tiendra pas')
      + ' : à l\'ajout, « Ajuster au budget » raccourcira les scènes de motif ; vous pouvez aussi raccourcir une scène d\'abord.'
    : ' Un effet plus long que l\'actuel ne tiendra pas : l\'appli proposera alors « Ajuster au budget ».');
}

/* Étape Créer : la scène qui sera ajoutée. Son effet d'entrée et, si on veut, sa sortie se
 * choisissent dans la même galerie, selon le rôle affiché (« Entrée » ou « Sortie »). */
etat.effetCreer = 'construction'; etat.reglagesCreer = {};          // réglages choisis sur les cartes, par effet
etat.sortieCreer = null; etat.reglagesSortieCreer = {}; etat.roleCreer = 'entree';
const parametresCreer = () => P.parametresEffet(etat.effetCreer, etat.reglagesCreer[etat.effetCreer]);
const dureeCreer = (effet, parametres) => Math.max(P.minimumEffet(effet, parametres), P.defautEffet(effet, parametres));
const sceneCreerBase = () => ({ effet: etat.effetCreer, parametres: parametresCreer(), sortie: etat.sortieCreer });
/* Durée de la scène préparée : entrée et sortie à leur durée par défaut, sans tenue. */
const dureeSceneCreer = (sc = sceneCreerBase()) => dureeCreer(sc.effet, sc.parametres) + (sc.sortie ? dureeCreer(sc.sortie.effet, sc.sortie.parametres) : 0);
const sceneCreer = (grille, nom = 'Visuel') => { const sc = sceneCreerBase(); return P.nouvelleScene(P.visuelMotif(grille, nom), sc.effet, { parametres: sc.parametres, sortie: sc.sortie, images: dureeSceneCreer(sc) }); };
/* « Apparition progressive », « Apparition progressive, puis Dissolution », « Retournement vers « Lune » ». */
const nomEffetCreer = () => {
  const sc = sceneCreerBase();
  if (P.versAutreVisuel(sc)) return nomEffetDe('retourner', sc.sortie.parametres);
  return nomEffetDe(sc.effet, sc.parametres) + (sc.sortie ? `, puis ${nomEffetDe(sc.sortie.effet, sc.sortie.parametres)}` : '');
};
function afficherEffetsCreer() {
  const r = etat.resultat; if (!r) return;
  const role = etat.roleCreer, sc = sceneCreerBase(), eg = etatGalerie(sc, role);
  const restant = P.IMAGES_MAX - P.longueurScenario(etat.scenario) - (role === 'sortie' ? dureeCreer(sc.effet, sc.parametres) : sc.sortie && !P.versAutreVisuel(sc) ? dureeCreer(sc.sortie.effet, sc.sortie.parametres) : 0);
  const res = creerGalerieEffets($('galerieEffets'), {
    role, grille: r.grille, restant, choisi: eg.choisi, retournement: eg.retournement, onChoix: choisirEffetCreer,
    onAutreDessin: (p, effet) => { etat.versoCible = 'creer'; ouvrirVerso(p, effet); },
    duree: (effet, parametres) => (effet === 'retourner' && role !== 'sortie' ? dureeSceneCreer(P.avecEffetChoisi(sc, role, effet, parametres)) : dureeCreer(effet, parametres)),
    parametresDe: effet => (role === 'sortie' ? (sc.sortie && sc.sortie.effet === effet ? sc.sortie.parametres : etat.reglagesSortieCreer[effet] || {}) : etat.reglagesCreer[effet] || {}),
  });
  afficherBandeau($('pleinCreer'), res.depasse, P.IMAGES_MAX - P.longueurScenario(etat.scenario), 'creer');
  // le sélecteur Entrée / Sortie dit ce qui est choisi de chaque côté
  const vers = P.versAutreVisuel(sc);
  $('roleCreerEntree').textContent = `Entrée : ${vers ? 'Retournement' : P.EFFETS[sc.effet].court}`;
  $('roleCreerSortie').textContent = `Sortie : ${sc.sortie ? P.EFFETS[sc.sortie.effet].court : 'aucune'}`;
  document.querySelectorAll('input[name="roleCreer"]').forEach(x => { x.checked = x.value === role; });
}
/* Un clic dans la galerie de Créer : la carte s'applique au rôle affiché. « Retournement vers un
 * autre visuel » demande d'abord le verso (même fenêtre que pour une scène). */
function choisirEffetCreer(effet, parametres = {}, depuisReglage = false, versoChoisi = false) {
  if (effet === 'retourner' && !versoChoisi) { etat.versoCible = 'creer'; ouvrirVerso(parametres); return; }
  const role = etat.roleCreer, memo = role === 'sortie' ? etat.reglagesSortieCreer : etat.reglagesCreer;
  const p = effet ? Object.assign({}, memo[effet], parametres) : {};
  if (effet) memo[effet] = p;
  const n = P.avecEffetChoisi(sceneCreerBase(), role, effet, p);
  etat.effetCreer = n.effet; etat.reglagesCreer[n.effet] = n.parametres; etat.sortieCreer = n.sortie;
  demarrerApercu();
  if (versoChoisi) toast(`${nomEffetCreer()} : choisi pour la scène à ajouter`);
}
function choisirRoleCreer(role) { etat.roleCreer = role === 'sortie' ? 'sortie' : 'entree'; afficherEffetsCreer(); }
document.querySelectorAll('input[name="roleCreer"]').forEach(x => { x.onchange = () => choisirRoleCreer(x.value); });

/* Aperçu animé : l'effet choisi est joué en boucle sur la grande vue LED, à la vitesse du montage. */
function demarrerApercu() {
  const r = etat.resultat; if (!r) return;
  afficherEffetsCreer();
  clearInterval(etat.apercu); etat.apercu = null;
  const ctx = $('vueLED').getContext('2d'), gLED = geometrie(17.75, 16);
  const fidel = r.fidelite != null ? ` · fidélité ${(r.fidelite * 100).toFixed(0)} %` : '';
  const scene = sceneCreer(r.grille), n = scene.images, nom = nomEffetCreer();
  const images = P.imagesDeScene(scene);
  $('resumeAnim').textContent = `${nom} : ${n} images de ${P.DUREE_IMAGE_MS} ms = ${sec(n)} s. « Ajouter au scénario » ajoute cette scène.`;
  if (!$('apercuAnime').checked) {
    dessinerLED(ctx, r.grille, gLED);
    $('legendeLED').textContent = `Rendu sur les 4 matrices · ${r.leds} LED` + fidel; return;
  }
  const t0 = performance.now(); let dernier = -1;
  const pas = () => {
    const k = Math.floor((performance.now() - t0) / P.DUREE_IMAGE_MS) % images.length;
    if (k === dernier) return; dernier = k;
    dessinerLED(ctx, images[k], gLED);
    $('legendeLED').textContent = `Aperçu « ${nom} » · ${sec(k + 1)} / ${sec(images.length)} s` + fidel;
  };
  etat.apercu = setInterval(pas, 30); pas();
}
// image pixelisee 16x16 : couleur moyenne de chaque case du cadrage
function dessinerPixels(r) {
  const cv = $('vuePixels'), ctx = cv.getContext('2d'), t = cv.width / N;
  ctx.fillStyle = '#0a1015'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!r.pixels) {
    ctx.fillStyle = '#4b6273'; ctx.font = '13px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Disponible en pixelisation fidèle', cv.width / 2, cv.height / 2);
    $('legendePixels').textContent = 'Image pixelisée 16×16'; return;
  }
  for (let i = 0; i < N * N; i++) {
    const p = r.pixels.subarray(i * 3, i * 3 + 3);
    ctx.fillStyle = `rgb(${p[0]},${p[1]},${p[2]})`;
    ctx.fillRect((i % N) * t, Math.floor(i / N) * t, Math.ceil(t), Math.ceil(t));
  }
  ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1;
  for (let k = 1; k < N; k++) { ctx.beginPath(); ctx.moveTo(k * t, 0); ctx.lineTo(k * t, cv.height); ctx.moveTo(0, k * t); ctx.lineTo(cv.width, k * t); ctx.stroke(); }
  $('legendePixels').textContent = 'Image pixelisée 16×16 (référence)';
}

// réglages d'analyse : « Rendu », « Épaisseur », « Marge » visibles ; huit autres dans « Réglages avancés ».
// Les options allumer, contours, lissage, alignement et nettoyer du cœur gardent leur valeur automatique.
const CLES_OPTIONS = ['cadrage', 'source', 'sensibilite', 'detail', 'marge', 'traitsFins', 'ombres', 'proportions', 'inverser'];
const signe = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
function afficherValeurs() {
  const o = etat.options, e = P.epaisseurDeRemplissage(o.remplissage);
  $('v_sensibilite').textContent = signe(o.sensibilite);
  $('v_epaisseurImage').textContent = e === 50 ? 'normale' : signe((e - 50) / 5);
  $('v_detail').textContent = o.detail + ' %';
  $('v_marge').textContent = o.marge + ' LED';
  $('reglagesAuto').disabled = P.optionsParDefaut(o);   // déjà automatiques : le bouton n'a rien à faire
}
// recopie etat.options dans toutes les commandes (au départ et après « Revenir aux réglages automatiques »)
function rendreReglagesImage() {
  CLES_OPTIONS.forEach(k => { const el = $('o_' + k); if (el.type === 'checkbox') el.checked = !!etat.options[k]; else el.value = etat.options[k]; });
  $('o_rendu').value = P.renduDeMode(etat.options.mode);
  $('o_epaisseur').value = P.epaisseurDeRemplissage(etat.options.remplissage);
  afficherValeurs();
}
function changerOption(k, v) {
  etat.options[k] = v;
  if (k === 'mode') $('o_rendu').value = P.renduDeMode(v);
  afficherValeurs(); analyser();
}
CLES_OPTIONS.forEach(k => {
  const el = $('o_' + k);
  el.addEventListener('input', () => changerOption(k, el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value));
});
function choisirRendu(r) {
  const mode = P.RENDUS_IMAGE[r];
  if (!mode) return;
  changerOption('mode', mode);
}
const choisirEpaisseur = e => { $('o_epaisseur').value = e; changerOption('remplissage', P.remplissageDEpaisseur(e)); };
$('o_rendu').addEventListener('input', () => choisirRendu($('o_rendu').value));
$('o_epaisseur').addEventListener('input', () => choisirEpaisseur(+$('o_epaisseur').value));
function reglagesAutomatiques() {
  etat.options = Object.assign({}, P.OPTIONS_ANALYSE);
  rendreReglagesImage(); analyser();
}
$('reglagesAuto').onclick = reglagesAutomatiques;
// bulles « ? » : ouvrent ou ferment l'aide « quand s'en servir » de leur réglage (et la donnent au survol)
document.querySelectorAll('.bulle').forEach(b => {
  const aide = b.closest('.reglage').querySelector('.aide-reglage');
  b.title = aide.textContent;
  b.onclick = () => { aide.hidden = !aide.hidden; b.setAttribute('aria-expanded', String(!aide.hidden)); };
});
rendreReglagesImage();

$('apercuAnime').addEventListener('change', demarrerApercu);
$('genererAnim').onclick = () => {
  if (!etat.resultat) return;
  const nom = (etat.image.nom || 'Image').replace(/\.[a-z0-9]+$/i, '').slice(0, 24);
  const s = sceneCreer(etat.resultat.grille, nom);
  ajouterScenes([s], `${nom}, ${nomEffetCreer()}, ${sec(s.images)} s`);
};

/* Lecture en boucle d'une suite d'étapes sur un canevas, à la vitesse du montage */
const minuteriesApercu = {};
function jouerApercu(cle, canvas, frames, legende, prefixe) {
  clearInterval(minuteriesApercu[cle]);
  const ctx = canvas.getContext('2d'), g = geometrie(17.75, 16);
  const images = []; frames.forEach(f => { for (let k = 0; k < f.rep; k++) images.push(f.px); });
  if (!images.length) { dessinerLED(ctx, P.vide(), g); legende.textContent = prefixe; return; }
  const t0 = performance.now(); let dernier = -1;
  const pas = () => {
    const k = Math.floor((performance.now() - t0) / P.DUREE_IMAGE_MS) % images.length;
    if (k === dernier) return; dernier = k;
    dessinerLED(ctx, images[k], g);
    legende.textContent = `${prefixe} · ${sec(k + 1)} / ${sec(images.length)} s`;
  };
  minuteriesApercu[cle] = setInterval(pas, 30); pas();
}

/* ------------------------------------------------------------------ */
/* Onglets de la colonne 1 : image, dessin, texte, emojis              */
/* ------------------------------------------------------------------ */
const TITRES_ONGLETS = {
  image: ['Analyser une image', 'glisser, cliquer ou <kbd>Ctrl</kbd>+<kbd>V</kbd>'],
  dessin: ['Dessiner un motif', 'pixelisé automatiquement'],
  texte: ['Écrire un texte', 'toutes les lettres, chiffres et accents'],
  emoji: ['Émojis d\'expression', '16 visages en 16×16'],
  picto: ['Pictogrammes', `${P.pictogrammesDe(DEFAUTS).length} dessins 16×16, LED par LED`],
};
function changerOnglet(o) {
  etat.onglet = o;
  document.querySelectorAll('.onglet').forEach(b => b.classList.toggle('actif', b.dataset.onglet === o));
  document.querySelectorAll('[data-p]').forEach(el => { el.hidden = !el.dataset.p.split(' ').includes(o); });
  $('titreSource').textContent = TITRES_ONGLETS[o][0]; $('aideSource').innerHTML = TITRES_ONGLETS[o][1];
  if (o === 'image' && etat.imageSource && etat.image && etat.image.nom === 'Dessin') chargerImageElement(etat.imageSource.el, etat.imageSource.nom);
  if (o === 'dessin' && !dessinVide()) pixeliserDessin();
  if (o === 'texte') majTexte();
  if (o === 'emoji') majEmojis();
  if (o === 'picto') afficherPictos();
}
document.querySelectorAll('.onglet').forEach(b => b.onclick = () => changerOnglet(b.dataset.onglet));

/* ---------------------------- Dessin libre ---------------------------- */
const toile = $('toile'), ctxT = toile.getContext('2d');
const dessin = { outil: 'crayon', annulations: [], trace: null };
function effacerToile() { ctxT.fillStyle = '#fff'; ctxT.fillRect(0, 0, toile.width, toile.height); }
effacerToile();
function dessinVide() {
  const d = ctxT.getImageData(0, 0, toile.width, toile.height).data;
  for (let i = 0; i < d.length; i += 16) if (d[i] < 200) return false;
  return true;
}
let minuterieDessin = null;
function pixeliserDessin() {
  clearTimeout(minuterieDessin);
  minuterieDessin = setTimeout(() => {
    if (dessinVide()) return;
    chargerImageElement(toile, 'Dessin');
  }, 120);
}
function posToile(e) {
  const r = toile.getBoundingClientRect();
  return [(e.clientX - r.left) * toile.width / r.width, (e.clientY - r.top) * toile.height / r.height];
}
function formeToile(a, b) {
  const t = dessin.trace, pleine = $('formesPleines').checked;
  ctxT.putImageData(t.instantane, 0, 0);
  ctxT.strokeStyle = ctxT.fillStyle = '#000'; ctxT.lineWidth = +$('epaisseur').value; ctxT.lineCap = ctxT.lineJoin = 'round';
  ctxT.beginPath();
  if (dessin.outil === 'ligne') { ctxT.moveTo(t.x0, t.y0); ctxT.lineTo(a, b); ctxT.stroke(); return; }
  if (dessin.outil === 'rect') ctxT.rect(Math.min(t.x0, a), Math.min(t.y0, b), Math.abs(a - t.x0), Math.abs(b - t.y0));
  else ctxT.ellipse((t.x0 + a) / 2, (t.y0 + b) / 2, Math.abs(a - t.x0) / 2, Math.abs(b - t.y0) / 2, 0, 0, 2 * Math.PI);
  pleine ? ctxT.fill() : ctxT.stroke();
}
toile.addEventListener('pointerdown', e => {
  e.preventDefault(); toile.setPointerCapture(e.pointerId);
  const [x, y] = posToile(e), instantane = ctxT.getImageData(0, 0, toile.width, toile.height);
  dessin.annulations.push(instantane); if (dessin.annulations.length > 30) dessin.annulations.shift();
  dessin.trace = { x0: x, y0: y, x, y, instantane, gomme: e.button === 2 || dessin.outil === 'gomme' };
  if (dessin.outil === 'crayon' || dessin.outil === 'gomme' || e.button === 2) {
    ctxT.fillStyle = dessin.trace.gomme ? '#fff' : '#000';
    ctxT.beginPath(); ctxT.arc(x, y, +$('epaisseur').value / 2, 0, 2 * Math.PI); ctxT.fill();
  }
});
toile.addEventListener('pointermove', e => {
  const t = dessin.trace; if (!t) return;
  const [x, y] = posToile(e);
  if (dessin.outil === 'crayon' || t.gomme) {
    ctxT.strokeStyle = t.gomme ? '#fff' : '#000'; ctxT.lineWidth = +$('epaisseur').value; ctxT.lineCap = ctxT.lineJoin = 'round';
    ctxT.beginPath(); ctxT.moveTo(t.x, t.y); ctxT.lineTo(x, y); ctxT.stroke();
  } else formeToile(x, y);
  t.x = x; t.y = y;
});
const finTrace = () => { if (!dessin.trace) return; dessin.trace = null; pixeliserDessin(); };
toile.addEventListener('pointerup', finTrace);
toile.addEventListener('pointercancel', finTrace);
toile.addEventListener('contextmenu', e => e.preventDefault());
document.querySelectorAll('[data-pinceau]').forEach(b => b.onclick = () => {
  dessin.outil = b.dataset.pinceau;
  document.querySelectorAll('[data-pinceau]').forEach(x => x.classList.toggle('actif', x === b));
});
$('dessinAnnuler').onclick = () => { const s = dessin.annulations.pop(); if (!s) return toast('Rien à annuler'); ctxT.putImageData(s, 0, 0); pixeliserDessin(); };
$('dessinEffacer').onclick = () => { dessin.annulations.push(ctxT.getImageData(0, 0, toile.width, toile.height)); effacerToile(); toast('Dessin effacé'); };
const majEpaisseur = () => { $('v_epaisseur').textContent = (+$('epaisseur').value * 16 / toile.width).toFixed(1).replace('.', ',') + ' LED'; };
$('epaisseur').oninput = majEpaisseur; majEpaisseur();
$('grilleGuide').onchange = () => { $('grilleGuideCalque').hidden = !$('grilleGuide').checked; };

/* ------------------------------- Texte -------------------------------- */
for (const [k, v] of Object.entries(P.POLICES)) $('texteStyle').add(new Option(v, k));
for (const [k, v] of Object.entries(P.EFFETS_TEXTE)) $('texteEffet').add(new Option(v, k));
P.EMOJIS.forEach(e => {
  const b = document.createElement('button'); b.textContent = e.car; b.title = e.titre;
  b.onclick = () => {
    const t = $('texteSaisie'), a = t.selectionStart, z = t.selectionEnd;
    t.value = t.value.slice(0, a) + e.car + t.value.slice(z); t.focus(); t.selectionStart = t.selectionEnd = a + e.car.length; majTexte();
  };
  $('paletteTexte').appendChild(b);
});
document.querySelectorAll('[data-texte]').forEach(b => b.onclick = () => { $('texteSaisie').value = b.dataset.texte; majTexte(); });
['texteSaisie', 'texteStyle', 'texteEffet', 'texteVitesse', 'texteEntree', 'volForme', 'volAxe', 'volSens', 'volFaces', 'volDos', 'volRepere'].forEach(id => $(id).addEventListener('input', () => majTexte()));
for (const [k, v] of Object.entries(P.FORMES_VOLUME)) $('volForme').add(new Option(v, k));
for (const [k, v] of Object.entries(P.AXES_VOLUME)) $('volAxe').add(new Option(v, k));
for (const [k, v] of Object.entries(P.DOS_VOLUME)) $('volDos').add(new Option(v, k));
$('volForme').value = 'cube'; $('volAxe').value = 'horizontal';
/* Les listes du volume suivent la forme et l'axe : 2 sens par axe ; « phrase entière » pour « sur soi-même »
 * seulement ; pas de faces pour le cylindre (il porte tout le texte) ; dos pour « sur soi-même » ; repère pour le pavé. */
function majReglagesVolume() {
  const forme = $('volForme').value, axe = $('volAxe').value;
  const remplir = (sel, options) => {
    const avant = sel.value; sel.innerHTML = '';
    for (const [k, v] of options) sel.add(new Option(v, k));
    sel.value = options.some(([k]) => k === avant) ? avant : options[0][0];
  };
  remplir($('volSens'), P.SENS_PAR_AXE[axe].map(k => [k, P.SENS_VOLUME[k]]));
  remplir($('volFaces'), Object.entries(P.FACES_VOLUME).filter(([k]) => k !== 'phrase' || forme === 'soi'));
  $('lblFaces').hidden = forme === 'cylindre'; $('lblDos').hidden = forme !== 'soi'; $('lblRepere').hidden = forme !== 'pave';
}
const reglagesVolume = () => P.parametresTexte('volume', { forme: $('volForme').value, sens: $('volSens').value, faces: $('volFaces').value, dos: $('volDos').value, repere: $('volRepere').value });
for (const k of P.effetsPourRole('entree')) $('texteEntree').add(new Option(P.EFFETS[k].nom, k));
function majTexte() {
  const effet = $('texteEffet').value, volume = effet === 'volume';
  const vitesse = $('texteVitesse').value;
  $('lblEntree').hidden = effet !== 'lettres';
  $('reglagesVolume').hidden = !volume;
  if (volume) majReglagesVolume();
  const reglages = volume ? reglagesVolume() : {};
  const aide = (P.AIDES_TEXTE[effet] || '') + (volume ? ` : ${P.AIDES_FORMES[reglages.forme].replace(/^./, c => c.toLowerCase())}.` : P.AIDES_TEXTE[effet] ? '.' : '');
  $('aideTexteEffet').textContent = aide; $('aideTexteEffet').hidden = !aide;
  const r = T.animationTexte($('texteSaisie').value, { police: $('texteStyle').value, effet, vitesse, entree: effet === 'lettres' ? $('texteEntree').value || null : null, reglages });
  etat.animTexte = r;
  jouerApercu('texte', $('apercuTexte'), r.frames, $('legendeTexte'), 'Aperçu sur les 4 matrices');
  const info = $('infoTexte');
  info.classList.toggle('alerte', r.trop || r.inconnus.length > 0 || !!r.erreur);
  if (!r.elements) { info.textContent = 'Tapez un mot ou une phrase.'; $('placerTexte').disabled = true; return; }
  if (r.erreur) { info.innerHTML = icone('avertissement'); info.append(` ${r.erreur}`); $('placerTexte').disabled = true; return; }
  let h = `<b>${r.elements}</b> caractères · <b>${r.frames.length}</b> étapes · <b>${r.images}</b> images = <b>${sec(r.images)} s</b>`;
  const v = P.VITESSES_TEXTE[vitesse], parColonne = ['defilement', 'vertical', 'vague', 'deuxLignes'].includes(effet) || (volume && (reglages.forme === 'cylindre' || reglages.faces === 'phrase'));
  h += ` · vitesse <b>${v.nom.toLowerCase()}</b> (` + (parColonne ? `${v.parColonne} image${v.parColonne > 1 ? 's' : ''} par ${effet === 'vertical' ? 'ligne' : 'colonne'})`
    : volume ? `${v.parLettre} images par face, ${v.parRotation} par rotation)` : `${v.parLettre} images par lettre)`);
  if (r.trop) h += `<br>${icone('avertissement')} Plus long que le budget (${sec(r.images)} s pour ${sec(P.IMAGES_MAX)} s) : choisissez une vitesse plus rapide ou un texte plus court.`;
  if (r.inconnus.length) h += `<br>${icone('avertissement')} Caractères non affichables ignorés : ${r.inconnus.map(c => `« ${c} »`).join(' ')}`;
  info.innerHTML = h; $('placerTexte').disabled = !r.elements;
}
$('placerTexte').onclick = () => {
  const r = etat.animTexte; if (!r || !r.elements) return;
  const texte = $('texteSaisie').value;
  const effet = $('texteEffet').value;
  const s = P.nouvelleScene(P.visuelTexte(texte, $('texteStyle').value), effet, Object.assign({ vitesse: $('texteVitesse').value, entree: $('texteEntree').value || null }, effet === 'volume' ? reglagesVolume() : {}));
  ajouterScenes([s], `texte « ${texte.trim().slice(0, 18)} », ${sec(s.images)} s`);
};

/* ------------------------------- Emojis ------------------------------- */
etat.sequenceEmojis = ['content'];
for (const [k, v] of Object.entries(T.ANIMATIONS)) $('emojiEffet').add(new Option(v.replace('Trace', 'Tracé').replace('Eclosion', 'Éclosion'), k));
$('emojiEffet').value = 'construction';
P.EMOJIS.forEach(e => {
  const d = document.createElement('div'); d.className = 'carte-emoji'; d.dataset.nom = e.nom; d.title = e.titre + ' ' + e.car;
  const c = document.createElement('canvas'); c.width = c.height = 120;
  dessinerLED(c.getContext('2d'), e.grille, geometrie(7, 8));
  d.append(c, e.titre);
  d.onclick = () => { etat.sequenceEmojis.push(e.nom); majEmojis(); };
  $('galerieEmojis').appendChild(d);
});
['emojiEffet', 'emojiMaintien'].forEach(id => $(id).addEventListener('input', () => majEmojis()));
function majEmojis() {
  const seq = etat.sequenceEmojis, parNom = Object.fromEntries(P.EMOJIS.map(e => [e.nom, e]));
  document.querySelectorAll('.carte-emoji').forEach(d => d.classList.toggle('choisi', seq.includes(d.dataset.nom)));
  const s = $('sequenceEmojis'); s.innerHTML = seq.length ? 'Séquence :' : 'Aucun émoji choisi : cliquez sur un visage.';
  seq.forEach((n, i) => {
    const p = document.createElement('span'); p.className = 'puce'; p.textContent = `${i + 1}. ${parNom[n].car} ${parNom[n].titre}`;
    const x = document.createElement('button'); x.innerHTML = icone('fermer'); x.title = 'Retirer'; x.setAttribute('aria-label', `Retirer ${parNom[n].titre}`);
    x.onclick = () => { seq.splice(i, 1); majEmojis(); };
    p.appendChild(x); s.appendChild(p);
  });
  if (seq.length > 1) { const v = document.createElement('button'); v.className = 'btn'; v.textContent = 'Vider'; v.onclick = () => { seq.length = 0; majEmojis(); }; s.appendChild(v); }
  const r = T.enchainerAnimations(seq.map(n => parNom[n].grille), $('emojiEffet').value, +$('emojiMaintien').value);
  etat.animEmoji = r;
  jouerApercu('emoji', $('apercuEmoji'), r.frames, $('legendeEmoji'), 'Aperçu sur les 4 matrices');
  const info = $('infoEmoji'); info.classList.toggle('alerte', r.trop);
  info.innerHTML = !seq.length ? 'Choisissez au moins une expression.'
    : `<b>${seq.length}</b> émoji${seq.length > 1 ? 's' : ''} · <b>${r.frames.length}</b> étapes · <b>${r.images}</b> images = <b>${sec(r.images)} s</b>`
      + (r.trop ? `<br>${icone('avertissement')} Plus long que le budget (${sec(P.IMAGES_MAX)} s) : retirez un émoji ou réduisez le maintien.` : '');
  $('placerEmoji').disabled = !seq.length;
}
$('placerEmoji').onclick = () => {
  const parNom = Object.fromEntries(P.EMOJIS.map(e => [e.nom, e]));
  const effet = $('emojiEffet').value, maintien = +$('emojiMaintien').value, scenes = [];
  etat.sequenceEmojis.forEach(n => {
    const v = P.visuelMotif(parNom[n].grille, parNom[n].titre);
    scenes.push(P.nouvelleScene(v, effet), P.nouvelleScene(v, 'fixe', { images: maintien }));
  });
  if (!scenes.length) return;
  ajouterScenes(scenes, `${etat.sequenceEmojis.length} émoji${etat.sequenceEmojis.length > 1 ? 's' : ''} (${scenes.length} scènes)`);
};

/* Exemples dessines dans le navigateur */
function exemple(nom) {
  const S = 400, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  const fond = (a, b) => { const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, S, S); };
  if (nom === 'croix') {
    fond('#f4f6f7', '#d9dee2');
    const croix = (m, couleur) => { x.fillStyle = couleur; x.fillRect(140 + m, 40 + m, 120 - 2 * m, 320 - 2 * m); x.fillRect(40 + m, 140 + m, 320 - 2 * m, 120 - 2 * m); };
    x.save(); x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 24; x.shadowOffsetX = 10; x.shadowOffsetY = 12; croix(0, '#0a8f3c'); x.restore();
    croix(10, '#16b04f'); croix(30, '#3fd170');
  } else if (nom === 'caducee') {
    fond('#fbf8ef', '#efe7d2');
    x.fillStyle = '#6b4423'; x.fillRect(188, 40, 24, 330); x.beginPath(); x.arc(200, 40, 22, 0, 7); x.fill();
    x.strokeStyle = '#1f8a4c'; x.lineWidth = 20; x.lineCap = 'round'; x.beginPath();
    for (let t = 0; t <= 1.0001; t += 0.01) { const px = 200 + 80 * Math.sin(t * Math.PI * 4.4), py = 345 - t * 255; t ? x.lineTo(px, py) : x.moveTo(px, py); }
    x.stroke(); x.fillStyle = '#1f8a4c'; x.beginPath(); x.ellipse(200 + 80 * Math.sin(4.4 * Math.PI), 82, 26, 18, -0.3, 0, 7); x.fill();
    x.fillStyle = '#fbf8ef'; x.beginPath(); x.arc(208 + 80 * Math.sin(4.4 * Math.PI), 77, 5, 0, 7); x.fill();
  } else if (nom === 'gelule') {
    fond('#e3effa', '#c8dcf0');
    x.translate(200, 200); x.rotate(-0.6);
    const capsule = () => { x.beginPath(); x.moveTo(-100, -55); x.lineTo(100, -55); x.arc(100, 0, 55, -Math.PI / 2, Math.PI / 2); x.lineTo(-100, 55); x.arc(-100, 0, 55, Math.PI / 2, Math.PI * 1.5); x.closePath(); };
    x.save(); x.shadowColor = 'rgba(0,0,0,.25)'; x.shadowBlur = 18; x.shadowOffsetY = 10; capsule(); x.fillStyle = '#fff'; x.fill(); x.restore();
    x.save(); capsule(); x.clip(); x.fillStyle = '#e23a4a'; x.fillRect(-160, -60, 160, 120); x.fillStyle = '#fafafa'; x.fillRect(0, -60, 160, 120); x.restore();
    x.fillStyle = '#7a8590'; x.fillRect(-3, -55, 6, 110);
  } else if (nom === 'coeur') {
    fond('#ffffff', '#f3f3f3'); x.fillStyle = '#d4183a'; x.beginPath();
    for (let i = 0; i <= 200; i++) { const t = i / 200 * Math.PI * 2, px = 200 + 10 * 16 * Math.pow(Math.sin(t), 3), py = 190 - 10 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)); i ? x.lineTo(px, py) : x.moveTo(px, py); }
    x.fill();
  } else if (nom === 'visage') {
    fond('#fafafa', '#eeeeee'); x.fillStyle = '#ffcd2e'; x.strokeStyle = '#7a5200'; x.lineWidth = 6;
    x.beginPath(); x.arc(200, 200, 170, 0, 7); x.fill(); x.stroke();
    x.fillStyle = '#2a1e14'; x.beginPath(); x.ellipse(145, 150, 24, 40, 0, 0, 7); x.ellipse(255, 150, 24, 40, 0, 0, 7); x.fill();
    x.strokeStyle = '#2a1e14'; x.lineWidth = 22; x.lineCap = 'round'; x.beginPath(); x.arc(200, 215, 95, 0.25 * Math.PI, 0.75 * Math.PI); x.stroke();
  }
  chargerImageElement(c, { croix: 'Croix', caducee: 'Caducée', gelule: 'Gélule', coeur: 'Cœur', visage: 'Visage' }[nom]);
}
document.querySelectorAll('[data-exemple]').forEach(b => b.onclick = () => exemple(b.dataset.exemple));

/* ------------------------------------------------------------------ */
/* 3. Exporter                                                         */
/* ------------------------------------------------------------------ */
/* L'orientation en cours est-elle celle validée dans Proteus le 13/12/2026 (aucun miroir) ? */
function orientationValidee(s) {
  return Object.values(s.miroir || {}).every(m => !m) && !s.flipX && !s.flipY && !s.transpose && !s.colsActiveBas;
}
/* Vérification honnête : elle prouve la COHÉRENCE INTERNE du fichier (relu, il redonne les images
 * voulues), pas qu'il s'affichera correctement : seul un essai dans Proteus le prouve.
 * Trois états bien distincts : vert (cohérent, orientation validée), ambre (cohérent, orientation
 * modifiée non validée), rouge (incohérent : export bloqué). Un échec ne ressemble jamais à un succès. */
function verifier() {
  const d = P.deroulerScenario(etat.scenario);
  const err = P.verifierFichierUnique(P.construireFichierUnique(d.images, etat.reglages), d.images, etat.reglages);
  const valide = orientationValidee(etat.reglages), v = $('verif');
  $('telechargerUnique').disabled = !!err; $('envoyerProteus').disabled = !!err;
  if (err) {
    v.className = 'verif ko';
    v.innerHTML = `<ul><li class="erreur">${icone('erreur')}<span><b>Export bloqué.</b> ${err} image(s) ne se relisent pas à l'identique : le fichier serait faux.</span></li></ul>`;
    return err;
  }
  v.className = valide ? 'verif ok' : 'verif etat attention';
  v.innerHTML = '<div><ul>'
    + `<li class="valide">${icone('valide')}<span><b>Fichier cohérent</b> : relu, il redonne les ${P.IMAGES_MAX} images du scénario.</span></li>`
    + (valide
      ? `<li class="valide">${icone('valide')}<span><b>Orientation validée</b> dans Proteus le 13/12/2026 (aucun miroir).</span></li>`
      : `<li class="attention">${icone('avertissement')}<span><b>Orientation modifiée</b> : elle n'a pas été validée dans Proteus. Testez-la avec le fichier de test d'orientation.</span></li>`)
    + '</ul><p class="note">Cette vérification contrôle le fichier lui-même. Seul un essai dans Proteus prouve l\'affichage réel.</p></div>';
  if (!valide) $('reglagesAvances').open = true;
  return 0;
}
/* Ce qui sera exporté : le scénario, joué en boucle à la vitesse réelle (64 ms par image). */
function afficherExport() {
  const d = P.deroulerScenario(etat.scenario), n = etat.scenario.scenes.length;
  $('exportQuoi').textContent = `Scénario en cours, ${n} scène${n > 1 ? 's' : ''}`;
  $('exportNom').textContent = etat.scenario.nom || 'Scénario';
  jouerApercu('export', $('apercuExport'), T.versFrames(d.images), $('exportDuree'), P.decrireDeroule(d));
}
/* ------------------------------------------------------------------ */
/* « Comment ça marche » (pour l'oral) : d'où sort l'octet d'une LED   */
/* ------------------------------------------------------------------ */
/* L'écran du panneau montre l'image n relue DANS le fichier exporté ; une LED survolée, cliquée ou
 * choisie au clavier affiche son chemin : matrice, zone, ligne, image, adresse, octet, bit. */
const gCcm = geometrie(18, 12);
$('ccmEcran').width = $('ccmEcran').height = gCcm.cote;
etat.ccm = { image: 0, r: 3, c: 10, bin: null };
const binaire = (v, n) => v.toString(2).padStart(n, '0');
const hexa = (v, n) => '0x' + v.toString(16).toUpperCase().padStart(n, '0');
/* Le fichier change avec le scénario et l'orientation : on le refait, puis on redessine. */
function rafraichirCcm() {
  if (!$('commentCaMarche').open) return;                // panneau fermé : rien à calculer
  etat.ccm.bin = P.construireFichierUnique(P.deroulerScenario(etat.scenario).images, etat.reglages);
  afficherCcm();
}
function afficherCcm() {
  if (!etat.ccm.bin) return;
  const { image, r, c, bin } = etat.ccm, s = etat.reglages;
  const ch = P.cheminLED(bin, image, r, c, s), m = ch.matrice, z = m.zone;
  $('ccmImage').value = image;
  $('ccmLegende').textContent = `Image ${image} sur ${P.IMAGES_MAX - 1}, à ${sec(image)} s, relue dans le fichier.`;
  const ctx = $('ccmEcran').getContext('2d'), cel = gCcm.cellule;
  dessinerLED(ctx, P.decoderFichierUnique(bin, image, s), gCcm, { lueur: false });
  // les 8 LED de l'octet (une ligne de la matrice) dans un cadre, la LED choisie cerclée
  const pos = Array.from({ length: 8 }, (_, b) => { const [rr, cc] = P.orienter(ch.ligne, b, m.nom, s); return posCellule(gCcm, m.ligne0 + rr, m.colonne0 + cc); });
  const xs = pos.map(p => p[0]), ys = pos.map(p => p[1]);
  ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2;
  ctx.strokeRect(Math.min(...xs) + 1, Math.min(...ys) + 1, Math.max(...xs) - Math.min(...xs) + cel - 2, Math.max(...ys) - Math.min(...ys) + cel - 2);
  const [x, y] = posCellule(gCcm, r, c);
  ctx.beginPath(); ctx.arc(x + cel / 2, y + cel / 2, cel * 0.55, 0, Math.PI * 2); ctx.lineWidth = 3; ctx.strokeStyle = '#ffffff'; ctx.stroke();
  const lignes = [
    ['LED de l\'écran', `ligne ${r}, colonne ${c} (de 0 à 15)`],
    ['Matrice', `${m.position}, EPROM ${m.eprom}, zone ${z} (A12 A11 = ${ch.a12} ${ch.a11})`],
    ['Ligne', `L${ch.ligne} (A2 A1 A0 = ${binaire(ch.ligne, 3)}), mise à 0 par le 74HC138`],
    ['Image', `${image} (A10 à A3 = ${binaire(image, 8)})`],
    ['Adresse', `<span class="calcul">${z} × 2048 + ${image} × 8 + ${ch.ligne} = ${ch.adresse} = ${hexa(ch.adresse, 4)}</span>`],
    ['Octet lu', `${hexa(ch.octet, 2)} = ${binaire(ch.octet, 8)} (de D7 à D0)`],
    ['Bit', `D${ch.bit} → colonne C${ch.colonne} : ${(ch.octet >> ch.bit) & 1}, LED ${ch.allumee ? 'allumée' : 'éteinte'}`],
  ];
  $('ccmChemin').innerHTML = lignes.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
  $('ccmOctet').innerHTML = Array.from({ length: 8 }, (_, k) => `<span${k === ch.bit ? ' class="choisi"' : ''}><b>${(ch.octet >> k) & 1}</b>D${k}</span>`).join('');
}
/* Choisit l'image et la LED du panneau (image bouclée sur 0..255, LED gardée dans l'écran). */
function choisirLEDCcm(image, r = etat.ccm.r, c = etat.ccm.c) {
  etat.ccm.image = ((image % P.IMAGES_MAX) + P.IMAGES_MAX) % P.IMAGES_MAX;
  etat.ccm.r = Math.max(0, Math.min(N - 1, r)); etat.ccm.c = Math.max(0, Math.min(N - 1, c));
  afficherCcm();
}
$('commentCaMarche').addEventListener('toggle', () => { etat.ccm.image = etat.imageAffichee || 0; rafraichirCcm(); });
$('ccmImage').addEventListener('input', () => choisirLEDCcm(+$('ccmImage').value));
$('ccmPrec').onclick = () => choisirLEDCcm(etat.ccm.image - 1);
$('ccmSuiv').onclick = () => choisirLEDCcm(etat.ccm.image + 1);
/* Position de la souris -> LED (rien dans l'espace entre les matrices). */
function ledSousPointeur(e) {
  const cv = $('ccmEcran'), rect = cv.getBoundingClientRect(), k = gCcm.cote / rect.width, cel = gCcm.cellule;
  const axe = v => (v < 8 * cel ? Math.floor(v / cel) : v >= 8 * cel + gCcm.ecart ? 8 + Math.floor((v - 8 * cel - gCcm.ecart) / cel) : -1);
  const c = axe((e.clientX - rect.left) * k), r = axe((e.clientY - rect.top) * k);
  return r >= 0 && r < N && c >= 0 && c < N ? [r, c] : null;
}
const suivreLED = e => { const p = ledSousPointeur(e); if (p && (p[0] !== etat.ccm.r || p[1] !== etat.ccm.c)) choisirLEDCcm(etat.ccm.image, p[0], p[1]); };
$('ccmEcran').addEventListener('pointermove', suivreLED);
$('ccmEcran').addEventListener('click', suivreLED);
$('ccmEcran').addEventListener('keydown', e => {
  const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
  if (!d) return;
  e.preventDefault(); choisirLEDCcm(etat.ccm.image, etat.ccm.r + d[0], etat.ccm.c + d[1]);
});

function telecharger(nom, donnees, type = 'application/octet-stream') {
  const url = URL.createObjectURL(new Blob([donnees], { type }));
  const a = document.createElement('a'); a.href = url; a.download = nom; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
}
const NOM_BIN = 'feu_pharmacie_8192.bin';
/* Le fichier à exporter, relu et vérifié ; null (avec un message) s'il ne se relit pas à l'identique. */
function fichierExport() {
  const d = P.deroulerScenario(etat.scenario);
  const bin = P.construireFichierUnique(d.images, etat.reglages);
  const err = P.verifierFichierUnique(bin, d.images, etat.reglages);
  if (err) { toast(`Export bloqué : ${err} image(s) ne se relisent pas à l'identique`); return null; }
  return { d, bin };
}
$('telechargerUnique').onclick = () => {
  const f = fichierExport(); if (!f) return;
  telecharger(NOM_BIN, f.bin);
  toast(`${NOM_BIN} téléchargé : ${etat.scenario.nom} — ${P.decrireDeroule(f.d)}`);
};

/* « Envoyer vers Proteus » : écrit feu_pharmacie_8192.bin dans le dossier « 0 » du projet Proteus,
 * choisi UNE fois (API File System Access d'Edge et de Chrome), en remplaçant le fichier (pas de
 * « (1) »). La poignée du dossier est gardée dans IndexedDB ; le navigateur redemande l'autorisation
 * d'écrire une fois par session. Sans l'API, ou si l'écriture est refusée : téléchargement. */
const apiDossier = () => typeof window.showDirectoryPicker === 'function';
function baseDossiers() {
  return new Promise((ok, ko) => {
    if (!window.indexedDB) return ko(new Error('IndexedDB absent'));
    const q = indexedDB.open('pharmaled', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('poignees');
    q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error);
  });
}
async function lireDossierProteus() {
  try {
    const db = await baseDossiers();
    return await new Promise(ok => { const q = db.transaction('poignees').objectStore('poignees').get('dossierProteus'); q.onsuccess = () => ok(q.result || null); q.onerror = () => ok(null); });
  } catch (e) { return null; }
}
async function garderDossierProteus(h) {
  try {
    const db = await baseDossiers();
    await new Promise((ok, ko) => { const tx = db.transaction('poignees', 'readwrite'); tx.objectStore('poignees').put(h, 'dossierProteus'); tx.oncomplete = ok; tx.onerror = () => ko(tx.error); });
    return true;
  } catch (e) { return false; }
}
etat.dossierProteus = null;
function afficherDossierProteus(phrase) {
  const z = $('envoiDossier'), h = etat.dossierProteus;
  $('envoyerProteus').hidden = !apiDossier(); $('changerDossier').hidden = !apiDossier() || !h;
  if (phrase) { z.textContent = phrase; return; }
  z.textContent = !apiDossier()
    ? '« Envoyer vers Proteus » demande Edge ou Chrome : utilisez « Télécharger » ci-dessus.'
    : h ? `Dossier choisi : « ${h.name} »${h.name !== '0' ? ' (attention : le projet Proteus lit le dossier « 0 »)' : ''}. Chaque envoi y remplace ${NOM_BIN}.`
      + (etat.dossierRetenu === false ? ' Ce navigateur ne peut pas le retenir : il sera redemandé à la prochaine ouverture.' : '')
      : 'Au premier envoi, choisissez le dossier « 0 » du projet Proteus : il sera retenu pour les envois suivants.';
}
async function choisirDossierProteus() {
  const h = await window.showDirectoryPicker({ id: 'pharmaled-proteus', mode: 'readwrite' });
  etat.dossierProteus = h; etat.dossierRetenu = await garderDossierProteus(h); afficherDossierProteus();
  return h;
}
async function ecrireDansDossier(h, octets) {
  const opt = { mode: 'readwrite' };
  if (h.queryPermission && await h.queryPermission(opt) !== 'granted' && (!h.requestPermission || await h.requestPermission(opt) !== 'granted'))
    throw Object.assign(new Error('autorisation refusée'), { name: 'NotAllowedError' });
  const f = await h.getFileHandle(NOM_BIN, { create: true }), w = await f.createWritable();   // createWritable : le fichier est remplacé
  await w.write(octets); await w.close();
}
async function envoyerVersProteus() {
  const f = fichierExport(); if (!f) return;
  const repli = pourquoi => {
    telecharger(NOM_BIN, f.bin);
    const phrase = `${pourquoi} : le fichier a été téléchargé à la place. Copiez-le dans le dossier 0 du projet Proteus, en remplaçant l'ancien.`;
    afficherDossierProteus(phrase); toast(phrase);
  };
  if (!apiDossier()) return repli('Ce navigateur ne permet pas d\'écrire directement dans un dossier');
  let h = etat.dossierProteus;
  try {
    if (!h) h = await choisirDossierProteus();
    await ecrireDansDossier(h, f.bin);
    afficherDossierProteus();
    toast(`${NOM_BIN} remplacé dans le dossier « ${h.name} » : ${etat.scenario.nom} — ${P.decrireDeroule(f.d)}. Relancez la simulation dans Proteus.`);
  } catch (e) {
    if (e && e.name === 'AbortError') return toast('Aucun dossier choisi : rien n\'a été écrit.');
    repli(`L'écriture dans le dossier a été refusée (${(e && e.name) || 'erreur'})`);
  }
}
$('envoyerProteus').onclick = () => envoyerVersProteus();
$('changerDossier').onclick = async () => {
  try { const h = await choisirDossierProteus(); toast(`Dossier « ${h.name} » retenu pour « Envoyer vers Proteus »`); }
  catch (e) { toast(e && e.name === 'AbortError' ? 'Dossier inchangé.' : `Le dossier n'a pas pu être choisi (${(e && e.name) || 'erreur'}).`); }
};
afficherDossierProteus();
const dossierPret = lireDossierProteus().then(h => { if (h) { etat.dossierProteus = h; etat.dossierRetenu = true; afficherDossierProteus(); } });
// fichiers de test pour Proteus (avec les réglages d'orientation en cours)
[['testOrientation', 'test_orientation_8192.bin', P.fichierTestOrientation], ['testCompteur', 'test_compteur_8192.bin', P.fichierTestCompteur]]
  .forEach(([id, nom, fabrique]) => { $(id).onclick = () => { telecharger(nom, fabrique(etat.reglages)); toast(`${nom} téléchargé`); }; });

// réglages avancés : orientation des matrices
const OPTIONS_MIROIR = [['', 'normale'], ['x', 'miroir gauche-droite'], ['y', 'miroir haut-bas'], ['xy', 'rotation 180°']];
function afficherReglages() {
  const z = $('miroirs'); z.innerHTML = '';
  for (const m of P.MATRICES) {
    const l = document.createElement('label'); l.textContent = `Matrice ${m.position} (${m.eprom}, colonnes ${m.colonnes})`;
    const s = document.createElement('select');
    OPTIONS_MIROIR.forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; s.appendChild(o); });
    s.value = etat.reglages.miroir[m.nom] || '';
    s.onchange = () => { etat.reglages.miroir[m.nom] = s.value; verifier(); rafraichirCcm(); sauverLocal(); };
    l.appendChild(s); z.appendChild(l);
  }
  for (const k of ['flipX', 'flipY', 'transpose', 'colsActiveBas']) {
    const el = $('r_' + k); el.checked = !!etat.reglages[k];
    el.onchange = () => { etat.reglages[k] = el.checked; verifier(); rafraichirCcm(); sauverLocal(); };
  }
}
$('reglagesDefaut').onclick = () => {
  etat.reglages = JSON.parse(JSON.stringify(P.REGLAGES_DEFAUT));
  afficherReglages(); verifier(); rafraichirCcm(); sauverLocal(); toast('Orientation validée rétablie : aucun miroir');
};

// ouvrir un .bin / un projet : le contenu remplace le scénario (confirmation s'il a été modifié),
// puis l'aperçu se lance aussitôt à la vitesse réelle, avec un message qui décrit la durée.
$('ouvrirBin').onclick = () => $('fichierBin').click();
$('fichierBin').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const sc = P.scenarioDepuisFichier(new Uint8Array(await f.arrayBuffer()), etat.reglages);
    if (!confirmerRemplacement(`le contenu de ${f.name}`)) return;
    sc.nom = `Images importées (${f.name})`; sc.scenes[0].visuel.nom = 'Images importées';
    arreter(); definirScenario(sc); toutRafraichir();
    montrerApercu();
    toast(`${f.name} ouvert : ${P.decrireDeroule(P.deroulerScenario(sc))}`);
  } catch (err) { toast(err.message); }
};
$('sauverProjet').onclick = () => {
  telecharger('projet_pharmaled.json', JSON.stringify(P.serialiserProjet(etat.scenario, etat.reglages), null, 1), 'application/json');
  toast(`Projet enregistré (format ${P.FORMAT_PROJET}) : ${etat.scenario.nom}`);
};
$('ouvrirProjet').onclick = () => $('fichierProjet').click();
$('fichierProjet').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const r = P.chargerProjet(JSON.parse(await f.text()));
    if (!confirmerRemplacement(`le projet ${f.name}`)) return;
    etat.reglages = r.reglages;
    arreter(); definirScenario(r.scenario); toutRafraichir();
    montrerApercu();
    toast([`Projet ouvert : ${r.scenario.nom} — ${P.decrireDeroule(P.deroulerScenario(r.scenario))}.`, ...r.avertissements,
      r.orientationIgnoree ? 'Ancienne orientation ignorée : orientation validée appliquée (aucun miroir).' : ''].filter(Boolean).join(' '));
  } catch (err) { toast(err.message); }
};

/* ------------------------------------------------------------------ */
/* Clavier et demarrage                                                */
/* ------------------------------------------------------------------ */
document.addEventListener('keydown', e => {
  if (e.target.matches('input, select, textarea')) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); annuler(); }
  else if (e.key === ' ' && pageCourante() === 'animation') { e.preventDefault(); lire(); }
});
const themeToggle = $('themeToggle');
const themeStockee = localStorage.getItem('pharmaled-theme');
if (themeStockee) document.documentElement.dataset.theme = themeStockee;
function actualiserTheme() {
  const sombre = document.documentElement.dataset.theme === 'dark';
  boutonIcone(themeToggle, sombre ? 'soleil' : 'lune', '');
  themeToggle.title = sombre ? 'Passer au thème clair' : 'Passer au thème sombre';
  themeToggle.setAttribute('aria-label', themeToggle.title);
}
themeToggle.onclick = () => {
  const sombre = document.documentElement.dataset.theme === 'dark';
  document.documentElement.dataset.theme = sombre ? 'light' : 'dark';
  localStorage.setItem('pharmaled-theme', document.documentElement.dataset.theme);
  actualiserTheme();
};
actualiserTheme();
const pages = ['creation', 'animation', 'export'];
const pageCourante = () => { const nom = location.hash.slice(1); return pages.includes(nom) ? nom : 'creation'; };
function afficherPage() {
  const page = pageCourante();
  document.querySelectorAll('.page-espace').forEach(section => {
    section.hidden = section.id !== 'page-' + page;
  });
  document.querySelectorAll('[data-page]').forEach(lien => {
    if (lien.dataset.page === page) lien.setAttribute('aria-current', 'page');
    else lien.removeAttribute('aria-current');
  });
  if (page !== 'animation') arreter();
  document.title = ({ creation: 'Créer', animation: 'Scénario', export: 'Exporter' })[page] + ' · PharmaLED Studio';
}
window.addEventListener('hashchange', afficherPage);
afficherPage();
function toutRafraichir() { afficherReglages(); apresModification(); }

/* Au démarrage : la dernière session (sauvegarde du navigateur), sinon le premier scénario d'exemple. */
try {
  const s = JSON.parse(localStorage.getItem(CLE_STOCKAGE) || 'null');
  if (s && s.projet) {
    const r = P.chargerProjet(s.projet);
    etat.reglages = r.reglages; etat.scenario = r.scenario;
    etat.origine = s.origine || empreinte(r.scenario); etat.exemple = s.exemple || null;
  } else definirScenario(copieScenario(T.exemples[0]), T.exemples[0].nom);
} catch (e) { definirScenario(copieScenario(T.exemples[0]), T.exemples[0].nom); }
toutRafraichir(); afficherMesScenarios(); afficherMesVisuels();
// apercu vide
dessinerLED($('vueLED').getContext('2d'), P.vide(), geometrie(17.75, 16));
{ const c = $('vueAnalyse').getContext('2d'); c.fillStyle = '#0a1015'; c.fillRect(0, 0, 300, 300); c.fillStyle = '#4b6273'; c.font = '13px sans-serif'; c.textAlign = 'center'; c.fillText('L\'analyse de l\'image apparaîtra ici', 150, 150); }
{ const c = $('vuePixels').getContext('2d'); c.fillStyle = '#0a1015'; c.fillRect(0, 0, 300, 300); c.fillStyle = '#4b6273'; c.font = '13px sans-serif'; c.textAlign = 'center'; c.fillText('Image pixelisée 16×16', 150, 150); }
// adresse de démonstration : ?demo=croix&anim=contour
const prm = new URLSearchParams(location.search);
if (prm.get('onglet')) {
  if (prm.get('texte') != null) $('texteSaisie').value = prm.get('texte');
  if (prm.get('effet')) $('texteEffet').value = prm.get('effet');
  if (prm.get('emojis')) etat.sequenceEmojis = prm.get('emojis').split(',');
  if (prm.get('trace')) {   // dessin de demonstration : maison au trait
    ctxT.strokeStyle = '#000'; ctxT.lineWidth = 14; ctxT.lineJoin = ctxT.lineCap = 'round';
    ctxT.strokeRect(90, 190, 220, 160); ctxT.beginPath(); ctxT.moveTo(70, 200); ctxT.lineTo(200, 70); ctxT.lineTo(330, 200); ctxT.stroke();
    ctxT.strokeRect(175, 270, 50, 80); ctxT.fillRect(115, 220, 40, 35);
  }
  changerOnglet(prm.get('onglet'));
}
if (prm.get('demo')) {
  exemple(prm.get('demo'));
  if (prm.get('anim') && P.EFFETS[prm.get('anim')]) setTimeout(() => { choisirEffetCreer(prm.get('anim')); $('genererAnim').click(); }, 400);
}
window.PharmaLEDApp = { etat, exemple, rafraichirCcm, choisirLEDCcm, choisirRendu, choisirEpaisseur, changerOption, reglagesAutomatiques, verifier, chargerExemple, ajouterScenes, infoBudget, annuler, modifie, choisirFin, rafraichir: () => apresModification(),
  choisirEffetCreer, choisirRoleCreer, etatGalerie, galerieDe, basculerFamille, ouvrirEffetsScene, choisirEffetScene, texteCout, effetsAnimes: () => minuterieEffets !== null, definirCalque, basculerCalque, majTexte, tropScene,
  enregistrerMonScenario, chargerMonScenario, renommerMonScenario, supprimerMonScenario, reprendreVisuel, retirerVisuel, mesScenarios, mesVisuels,
  envoyerVersProteus, dossierPret, oublierDossier: () => { etat.dossierProteus = null; afficherDossierProteus(); },
  prendrePicto, ouvrirVerso, appliquerVerso, continuerSurVerso, garderVisuelScene, changerTexte, PICTOS };   // pour les essais et la console
})();
