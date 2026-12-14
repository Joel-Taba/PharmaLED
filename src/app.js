/* PharmaLED Studio - interface */
'use strict';
(() => {
const P = PharmaLED, N = P.N;
const $ = id => document.getElementById(id);

/* ================================================================== */
/* TRANSITION (fin de phase B -> phase C). Le cœur parle désormais en   */
/* scènes et en images ; cette interface, réécrite en phase C, manipule */
/* encore des « frames » {px, rep}. Ce bloc fait la traduction et       */
/* disparaîtra avec la nouvelle interface.                              */
/* ================================================================== */
const T = (() => {
  const versFrames = images => {
    const out = [];
    for (const g of images) { const d = out[out.length - 1]; if (d && P.egal(d.px, g)) d.rep++; else out.push({ px: g, rep: 1 }); }
    return out;
  };
  const deplierFrames = frames => { const out = []; frames.forEach(f => { for (let k = 0; k < f.rep; k++) out.push(f.px); }); return out; };
  const FIN = { boucle: 'boucler', tenir: 'tenir', eteint: 'noir' }, MODE = { boucler: 'boucle', tenir: 'tenir', noir: 'eteint' };
  function deroulerBanque(frames, remplissage = 'auto') {
    const images = deplierFrames(frames);
    const fin = FIN[remplissage] || (images.length && P.IMAGES_MAX % images.length === 0 ? 'boucler' : 'tenir');
    const scenes = images.length ? [{ visuel: { type: 'images', images }, effet: 'images', parametres: {}, images: images.length }] : [];
    const d = P.deroulerScenario({ scenes, fin });
    return { images: d.images, longueur: d.longueur, tronque: d.depasse, mode: MODE[fin], description: P.decrireDeroule(d) };
  }
  const ANIMATIONS = Object.fromEntries(Object.entries(P.EFFETS).map(([k, e]) => [k, e.nom]));
  const genererAnimation = (g, effet) => versFrames(P.imagesEffet(g, effet, P.EFFETS[effet].defaut));
  function animationTexte(texte, o) {
    const r = P.etapesTexte(texte, o.police, o.effet, o.vitesse);
    const frames = r.etapes.map(e => ({ px: e.grille, rep: e.images }));
    const images = frames.reduce((s, f) => s + f.rep, 0);
    return { frames, images, inconnus: r.inconnus, elements: r.elements, trop: images > P.IMAGES_MAX };
  }
  function enchainerAnimations(grilles, effet, maintien) {
    const images = [];
    grilles.forEach(g => images.push(...P.imagesEffet(g, effet, P.EFFETS[effet].defaut), ...P.imagesEffet(g, 'fixe', maintien)));
    return { frames: versFrames(images), images: images.length, trop: images.length > P.IMAGES_MAX };
  }
  // les 4 animations de départ : la croix de référence validée d'abord (banque 0), puis 3 exemples
  const exemples = P.scenariosExemples(DEFAUTS);
  const defauts = ['Croix animée (référence Proteus)', 'Croix de pharmacie', 'Pharmacie de garde', 'Serpent et bâton']
    .map(nom => exemples.find(e => e.nom === nom))
    .map(e => ({ nom: e.nom, frames: versFrames(P.deroulerScenario(e).images.slice(0, Math.min(P.longueurScenario(e), P.IMAGES_MAX))) }));
  return { versFrames, deplierFrames, deroulerBanque, ANIMATIONS, genererAnimation, animationTexte, enchainerAnimations, defauts, exemples };
})();
// Sauvegarde automatique du navigateur. v3 : après la phase B (nouveaux exemples). Les sauvegardes
// des versions précédentes (v1, v2) restent dans le navigateur mais ne sont plus relues.
const CLE_STOCKAGE = 'pharmaled.projet.v3';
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
  ['#dessinAnnuler', 'annuler', 'Annuler'], ['[data-outil="crayon"]', 'crayon', 'Crayon'], ['[data-outil="gomme"]', 'gomme', 'Gomme'],
  ...['gauche','haut','bas','droite','miroirH','miroirV','rotation'].map(nom => [`[data-action="${nom}"]`, nom, '']),
  ['[data-action="annuler"]', 'annuler', 'Annuler'], ['#lire', 'lecture', 'Lire'], ['#telechargerUnique', 'telecharger', 'Télécharger feu_pharmacie_8192.bin']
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
/* Etat                                                                */
/* ------------------------------------------------------------------ */
const etat = {
  banques: [], b: 0, f: 0,
  reglages: JSON.parse(JSON.stringify(P.REGLAGES_DEFAUT)),
  outil: 'crayon',
  image: null, resultat: null, onglet: 'image',
  options: Object.assign({}, P.OPTIONS_ANALYSE),
  lecture: null,
  historique: [],
};
const banque = () => etat.banques[etat.b];
const frameCourante = () => banque().frames[etat.f];

/* Empreinte d'une animation : permet de savoir si l'utilisateur l'a modifiée depuis son
 * chargement (exemple, .bin, projet), et donc s'il faut confirmer avant de la remplacer. */
const empreinte = frames => frames.map(f => P.versHex(f.px) + '×' + f.rep).join(',');
const modifiee = b => b.origine !== empreinte(b.frames);
function banquesDepuisDefauts() {
  return T.defauts.map(d => {
    const frames = d.frames.map(f => ({ px: P.copie(f.px), rep: f.rep }));
    return { nom: d.nom, frames, exemple: d.nom, origine: empreinte(frames) };
  });
}
/* État de travail complet (4 banques), pour la sauvegarde automatique du navigateur seulement.
 * Le fichier « Enregistrer le projet » utilise le format pharmaled-2 du cœur. */
function serialiser() {
  return {
    format: 'pharmaled-1', reglages: etat.reglages, versionReglages: P.VERSION_REGLAGES,
    banques: etat.banques.map(b => ({ nom: b.nom, exemple: b.exemple || null, origine: b.origine, frames: b.frames.map(f => [P.versHex(f.px), f.rep]) })),
  };
}
function charger(obj) {
  if (!obj || !Array.isArray(obj.banques) || obj.banques.length !== 4) throw new Error('Fichier de projet invalide');
  etat.banques = obj.banques.map(b => {
    const frames = b.frames.map(([h, r]) => ({ px: P.depuisHex(h), rep: Math.max(1, Math.min(256, r | 0)) }));
    return { nom: String(b.nom || 'Animation'), frames, exemple: b.exemple || null, origine: typeof b.origine === 'string' ? b.origine : empreinte(frames) };
  });
  etat.banques.forEach(b => { if (!b.frames.length) b.frames.push({ px: P.vide(), rep: 8 }); });
  etat.reglages = JSON.parse(JSON.stringify(P.REGLAGES_DEFAUT));
  let orientationIgnoree = false;
  if (obj.reglages) {
    if (obj.versionReglages === P.VERSION_REGLAGES) Object.assign(etat.reglages, obj.reglages);
    else {   // projet antérieur à la validation : ses miroirs n'ont jamais été validés, on les ignore
      if (obj.reglages.remplissage) etat.reglages.remplissage = obj.reglages.remplissage;
      orientationIgnoree = true;
    }
  }
  etat.b = 0; etat.f = 0;
  return orientationIgnoree;
}
let minuterieSauvegarde = null;
function sauverLocal() {
  clearTimeout(minuterieSauvegarde);
  minuterieSauvegarde = setTimeout(() => { try { localStorage.setItem(CLE_STOCKAGE, JSON.stringify(serialiser())); } catch (e) { /* stockage indisponible */ } }, 300);
}
function memoriser() {
  etat.historique.push(JSON.stringify({ b: etat.b, f: etat.f, frames: banque().frames.map(f => [P.versHex(f.px), f.rep]), nom: banque().nom }));
  if (etat.historique.length > 80) etat.historique.shift();
}
function annuler() {
  const s = etat.historique.pop(); if (!s) return toast('Rien à annuler');
  const o = JSON.parse(s);
  etat.banques[o.b].frames = o.frames.map(([h, r]) => ({ px: P.depuisHex(h), rep: r }));
  etat.banques[o.b].nom = o.nom;
  etat.b = o.b; etat.f = Math.min(o.f, banque().frames.length - 1);
  toutRafraichir();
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
    const on = grille[r * N + c], fantome = opt.pelure && opt.pelure[r * N + c];
    ctx.beginPath(); ctx.arc(cx, cy, rayon, 0, Math.PI * 2);
    if (on) {
      if (opt.lueur !== false && cellule >= 10) { ctx.shadowColor = 'rgba(57,255,120,.85)'; ctx.shadowBlur = cellule * 0.5; }
      ctx.fillStyle = '#4dff8a'; ctx.fill(); ctx.shadowBlur = 0;
      if (cellule >= 14) { ctx.beginPath(); ctx.arc(cx - rayon * .3, cy - rayon * .3, rayon * .32, 0, Math.PI * 2); ctx.fillStyle = 'rgba(230,255,235,.7)'; ctx.fill(); }
    } else {
      ctx.fillStyle = fantome ? '#24533a' : '#14281c'; ctx.fill();
    }
  }
}

/* ------------------------------------------------------------------ */
/* Pastilles des banques (en-tete) et liste (etape 3)                  */
/* ------------------------------------------------------------------ */
function dessinerMiniature(canvas, grille) {
  const ctx = canvas.getContext('2d'), s = canvas.width / N;
  ctx.fillStyle = '#05090c'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#4dff8a';
  for (let i = 0; i < N * N; i++) if (grille[i]) ctx.fillRect((i % N) * s, Math.floor(i / N) * s, Math.ceil(s), Math.ceil(s));
}
function imageRepresentative(b) {
  let best = b.frames[0], score = -1;
  for (const f of b.frames) { const n = P.compte(f.px), v = (n === N * N ? n / 4 : n) * Math.sqrt(f.rep); if (v > score) { score = v; best = f; } }
  return best.px;
}
/* La miniature de la banque sélectionnée joue son animation à la vitesse réelle (32 ms par image). */
let minuterieMiniature = null;
function animerMiniature(canvas, d) {
  clearInterval(minuterieMiniature);
  const cycle = d.mode === 'boucle' ? Math.max(1, Math.min(d.longueur, P.IMAGES_MAX)) : P.IMAGES_MAX, t0 = performance.now();
  let dernier = -1;
  minuterieMiniature = setInterval(() => {
    const k = Math.floor((performance.now() - t0) / P.DUREE_IMAGE_MS) % cycle;
    if (k !== dernier) { dernier = k; dessinerMiniature(canvas, d.images[k]); }
  }, 30);
}
const BADGE_SELECTION = () => `<span class="badge-selection">${icone('valide')}Sélectionné</span>`;
function afficherBanques() {
  const zone = $('banques'); zone.innerHTML = '';
  etat.banques.forEach((b, i) => {
    const deroule = T.deroulerBanque(b.frames, etat.reglages.remplissage), choisie = i === etat.b;
    const el = document.createElement('div');
    el.className = 'banque' + (choisie ? ' active' : '');
    el.setAttribute('role', 'button'); el.setAttribute('aria-pressed', String(choisie)); el.tabIndex = 0;
    el.innerHTML = `<canvas width="32" height="32"></canvas><div><div class="nom"></div><div class="bits"></div></div>${BADGE_SELECTION()}`;
    el.querySelector('.nom').textContent = `Banque ${i} · ${b.nom}` + (modifiee(b) ? ' (modifiée)' : '');
    el.querySelector('.bits').textContent = deroule.description;
    const canvas = el.querySelector('canvas');
    dessinerMiniature(canvas, imageRepresentative(b));
    if (choisie) animerMiniature(canvas, deroule);
    el.onclick = () => selectionnerBanque(i);
    el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectionnerBanque(i); } };
    zone.appendChild(el);

  });
  $('aideBanque').textContent = `Banque ${etat.b} · ${banque().nom}`;
  afficherExemples();
  afficherExport();
}
/* Clic sur une banque : sélection marquée, miniature animée, aperçu lancé (page Animation) et message. */
function selectionnerBanque(i) {
  const deja = i === etat.b;
  arreter(); etat.b = i; etat.f = 0; toutRafraichir();
  if (pageCourante() === 'animation') lancerLecture();
  const d = T.deroulerBanque(banque().frames, etat.reglages.remplissage);
  toast(`${deja ? 'Banque déjà sélectionnée' : 'Banque sélectionnée'} : ${banque().nom} — ${d.description}`);
}

/* Galerie des scénarios d'exemple : un clic charge le scénario dans la banque sélectionnée. */
function afficherExemples() {
  const z = $('galerieScenarios'); z.innerHTML = '';
  for (const e of T.exemples) {
    const d = P.deroulerScenario(e), b = banque(), choisi = b.exemple === e.nom && !modifiee(b);
    const c = document.createElement('button'); c.type = 'button';
    c.className = 'carte-scenario' + (choisi ? ' choisi' : ''); c.setAttribute('aria-pressed', String(choisi));
    c.innerHTML = `<canvas width="64" height="64"></canvas><span class="texte"><b></b><small class="desc"></small><small class="duree"></small></span>${BADGE_SELECTION()}`;
    c.querySelector('b').textContent = e.nom;
    c.querySelector('.desc').textContent = e.description;
    c.querySelector('.duree').textContent = P.decrireDeroule(d);
    dessinerMiniature(c.querySelector('canvas'), imageRepresentative({ frames: T.versFrames(d.images.slice(0, Math.max(1, d.longueur))) }));
    c.onclick = () => chargerExemple(e);
    z.appendChild(c);
  }
}
/* Remplace l'animation de la banque sélectionnée (après confirmation si elle a été modifiée). */
function confirmerRemplacement(quoi) {
  const b = banque();
  return !modifiee(b) || confirm(`La banque ${etat.b} (« ${b.nom} ») a été modifiée. La remplacer par ${quoi} ? (Ctrl+Z pour revenir en arrière)`);
}
function remplacerBanque(images, nom, exemple) {
  arreter(); memoriser();
  const b = banque();
  b.frames = images.length ? T.versFrames(images).map(f => ({ px: P.copie(f.px), rep: f.rep })) : [{ px: P.vide(), rep: 1 }];
  b.nom = String(nom).slice(0, 60); b.exemple = exemple || null; b.origine = empreinte(b.frames);
  etat.f = 0; toutRafraichir();
}
function chargerExemple(e) {
  if (!confirmerRemplacement(`le scénario « ${e.nom} »`)) return;
  const d = P.deroulerScenario(e);
  remplacerBanque(d.images.slice(0, Math.min(d.longueur, P.IMAGES_MAX)), e.nom, e.nom);
  montrerApercu();
  toast(`Scénario chargé : ${e.nom} — ${P.decrireDeroule(d)}`);
}

/* ------------------------------------------------------------------ */
/* Editeur                                                             */
/* ------------------------------------------------------------------ */
const editeur = $('editeur');
const gEd = geometrie(30, 8);
editeur.width = editeur.height = gEd.cote;
const ctxEd = editeur.getContext('2d');
function dessinerEditeur(grille) {
  const pel = $('pelure').checked && etat.f > 0 && !etat.lecture ? banque().frames[etat.f - 1].px : null;
  dessinerLED(ctxEd, grille || frameCourante().px, gEd, { pelure: pel });
}
function celluleSous(ev) {
  const rect = editeur.getBoundingClientRect(), k = editeur.width / rect.width;
  const x = (ev.clientX - rect.left) * k, y = (ev.clientY - rect.top) * k;
  const c = x < 8 * gEd.cellule ? Math.floor(x / gEd.cellule) : x < 8 * gEd.cellule + gEd.ecart ? -1 : Math.floor((x - gEd.ecart) / gEd.cellule);
  const r = y < 8 * gEd.cellule ? Math.floor(y / gEd.cellule) : y < 8 * gEd.cellule + gEd.ecart ? -1 : Math.floor((y - gEd.ecart) / gEd.cellule);
  return (r < 0 || c < 0 || r >= N || c >= N) ? null : [r, c];
}
let peinture = null;
editeur.addEventListener('contextmenu', e => e.preventDefault());
editeur.addEventListener('pointerdown', e => {
  if (etat.lecture) arreter();
  const cel = celluleSous(e); if (!cel) return;
  memoriser();
  const px = frameCourante().px, i = cel[0] * N + cel[1];
  let v = etat.outil === 'gomme' || e.button === 2 ? 0 : 1;
  if (v === 1 && px[i] && e.button === 0 && etat.outil === 'crayon' && !e.shiftKey) v = px[i] ? 0 : 1;   // clic sur une LED allumee : l'eteindre
  peinture = v; px[i] = v;
  editeur.setPointerCapture(e.pointerId);
  dessinerEditeur(); rafraichirFrise(false);
});
editeur.addEventListener('pointermove', e => {
  if (peinture === null) return;
  const cel = celluleSous(e); if (!cel) return;
  const px = frameCourante().px, i = cel[0] * N + cel[1];
  if (px[i] !== peinture) { px[i] = peinture; dessinerEditeur(); }
});
const finPeinture = () => { if (peinture !== null) { peinture = null; rafraichirFrise(); afficherBanques(); verifier(); sauverLocal(); } };
editeur.addEventListener('pointerup', finPeinture);
editeur.addEventListener('pointercancel', finPeinture);

function transformer(action) {
  const g = frameCourante().px, n = P.vide();
  const at = (r, c) => (r >= 0 && c >= 0 && r < N && c < N) ? g[r * N + c] : 0;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    let v;
    switch (action) {
      case 'gauche': v = at(r, c + 1); break;
      case 'droite': v = at(r, c - 1); break;
      case 'haut': v = at(r + 1, c); break;
      case 'bas': v = at(r - 1, c); break;
      case 'miroirH': v = at(r, N - 1 - c); break;
      case 'miroirV': v = at(N - 1 - r, c); break;
      case 'rotation': v = at(N - 1 - c, r); break;
      case 'inverser': v = g[r * N + c] ^ 1; break;
      case 'remplir': v = 1; break;
      case 'effacer': v = 0; break;
    }
    n[r * N + c] = v;
  }
  memoriser(); frameCourante().px = n; apresModification();
}
document.querySelectorAll('[data-action]').forEach(b => b.onclick = () => {
  arreter();
  if (b.dataset.action === 'annuler') annuler(); else transformer(b.dataset.action);
});
document.querySelectorAll('[data-outil]').forEach(b => b.onclick = () => {
  etat.outil = b.dataset.outil;
  document.querySelectorAll('[data-outil]').forEach(x => x.classList.toggle('actif', x === b));
});
$('pelure').onchange = () => dessinerEditeur();

/* ------------------------------------------------------------------ */
/* Frise des frames                                                    */
/* ------------------------------------------------------------------ */
function rafraichirFrise(complet = true) {
  const frise = $('frise');
  if (!complet) {      // miniature courante seulement
    const c = frise.querySelector(`.frame[data-i="${etat.f}"] canvas`);
    if (c) dessinerLED(c.getContext('2d'), frameCourante().px, geometrie(4.5, 6), { lueur: false });
    return;
  }
  frise.innerHTML = '';
  const g = geometrie(4.5, 6);
  banque().frames.forEach((f, i) => {
    const el = document.createElement('div');
    el.className = 'frame' + (i === etat.f ? ' sel' : ''); el.dataset.i = i;
    el.innerHTML = `<canvas width="${g.cote}" height="${g.cote}"></canvas>
      <div class="ligne"><span>#${i + 1}</span><span><input type="number" min="1" max="256" value="${f.rep}" title="Durée en images de ${P.DUREE_IMAGE_MS} ms"> ×</span></div>
      <div class="ligne"><span></span><span class="duree">${sec(f.rep)} s</span></div>
      <div class="mini"><button title="Avancer" aria-label="Avancer">${icone('precedent')}</button><button title="Dupliquer" aria-label="Dupliquer">${icone('copie')}</button><button title="Supprimer" aria-label="Supprimer">${icone('fermer')}</button><button title="Reculer" aria-label="Reculer">${icone('suivant')}</button></div>`;
    dessinerLED(el.querySelector('canvas').getContext('2d'), f.px, g, { lueur: false });
    el.onclick = e => { if (e.target.closest('input,button')) return; arreter(); etat.f = i; rafraichirFrise(); dessinerEditeur(); };
    const inp = el.querySelector('input');
    inp.onchange = () => { memoriser(); f.rep = Math.max(1, Math.min(256, parseInt(inp.value, 10) || 1)); inp.value = f.rep; el.querySelector('.duree').textContent = sec(f.rep) + ' s'; resumer(); afficherBanques(); verifier(); sauverLocal(); };
    const [avant, dup, sup, apres] = el.querySelectorAll('.mini button');
    avant.onclick = () => deplacer(i, -1);
    apres.onclick = () => deplacer(i, 1);
    dup.onclick = () => { memoriser(); banque().frames.splice(i + 1, 0, { px: P.copie(f.px), rep: f.rep }); etat.f = i + 1; apresModification(); };
    sup.onclick = () => {
      memoriser();
      if (banque().frames.length === 1) banque().frames[0] = { px: P.vide(), rep: f.rep };
      else banque().frames.splice(i, 1);
      etat.f = Math.min(etat.f, banque().frames.length - 1); apresModification();
    };
    frise.appendChild(el);
  });
  const aj = document.createElement('div'); aj.className = 'ajout';
  aj.innerHTML = `${icone('plus')}<span>frame vide</span>${icone('copie')}<span>copie</span>`; aj.title = 'Clic : frame vide · Maj+clic : copie de la frame courante';
  aj.onclick = e => {
    memoriser();
    const px = e.shiftKey ? P.copie(frameCourante().px) : P.vide();
    banque().frames.splice(etat.f + 1, 0, { px, rep: frameCourante().rep });
    etat.f++; apresModification();
  };
  frise.appendChild(aj);
  const sel = frise.querySelector('.frame.sel'); if (sel) sel.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  resumer();
}
function deplacer(i, d) {
  const fr = banque().frames, j = i + d; if (j < 0 || j >= fr.length) return;
  memoriser(); [fr[i], fr[j]] = [fr[j], fr[i]]; etat.f = j; apresModification();
}
function resumer() {
  const d = T.deroulerBanque(banque().frames, etat.reglages.remplissage);
  const lib = { boucle: 'répétée pour remplir les 256 images', tenir: 'dernière image tenue jusqu\'au bouclage', eteint: 'écran éteint jusqu\'au bouclage' }[d.mode];
  $('resume').innerHTML = `<b>${banque().frames.length}</b> frame(s) · <b>${Math.min(d.longueur, 256)}</b> images de ${P.DUREE_IMAGE_MS} ms = <b>${sec(Math.min(d.longueur, 256))} s</b> sur ${sec(P.IMAGES_MAX)} s disponibles` +
    (d.tronque ? ` · <span class="alerte">trop longue : coupée à 256 images</span>` : d.longueur < 256 ? ` · ${lib}` : '') +
    `<br>Astuce : clic gauche allume/éteint, glisser pour peindre, clic droit efface. <kbd>Ctrl</kbd>+<kbd>Z</kbd> annule.`;
}
function apresModification() { rafraichirFrise(); dessinerEditeur(); afficherBanques(); verifier(); sauverLocal(); }

/* ------------------------------------------------------------------ */
/* Lecture temps reel (comme le montage : P.DUREE_IMAGE_MS par image)  */
/* ------------------------------------------------------------------ */
/* (Re)lance la lecture depuis le début, même si elle tournait déjà. */
function lancerLecture() { arreter(); lire(); }
/* Passe à la page Animation et lance l'aperçu à la vitesse réelle : effet visible immédiat. */
function montrerApercu() {
  if (location.hash !== '#animation') location.hash = 'animation';
  afficherPage();
  lancerLecture();
  const ed = $('editeur'); if (ed.scrollIntoView) ed.scrollIntoView({ block: 'nearest' });
}
function lire() {
  if (etat.lecture) return arreter();
  const d = T.deroulerBanque(banque().frames, etat.reglages.remplissage);
  const indexFrame = [];
  banque().frames.forEach((f, i) => { for (let k = 0; k < f.rep; k++) indexFrame.push(i); });
  const total = Math.min(256, Math.max(d.longueur, 1));
  const cycle = d.mode === 'boucle' ? total : 256;
  let k = 0;
  const t0 = performance.now();
  const pas = () => {
    k = Math.floor((performance.now() - t0) / P.DUREE_IMAGE_MS) % cycle;
    dessinerLED(ctxEd, d.images[k], gEd);
    $('progression').style.width = (100 * (k + 1) / cycle) + '%';
    $('chrono').textContent = `${sec(k + 1)} s / ${sec(cycle)} s`;
    const fi = k < indexFrame.length ? indexFrame[k] : -1;
    document.querySelectorAll('.frame').forEach(el => el.classList.toggle('joue', +el.dataset.i === fi));
  };
  etat.lecture = setInterval(pas, 16); pas();
  boutonIcone($('lire'), 'stop', 'Arrêter');
}
function arreter() {
  if (!etat.lecture) return;
  clearInterval(etat.lecture); etat.lecture = null;
  boutonIcone($('lire'), 'lecture', 'Lire');
  document.querySelectorAll('.frame.joue').forEach(el => el.classList.remove('joue'));
  dessinerEditeur();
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
  ['versFrame', 'nouvelleFrame', 'genererAnim'].forEach(id => $(id).disabled = false);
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
  if (!etat.image) return;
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
/* Apercu anime : l'animation de construction est definie des que l'image est
   analysee et jouee en boucle sur la vue LED, a la vitesse du montage. */
function demarrerApercu() {
  const r = etat.resultat; if (!r) return;
  clearInterval(etat.apercu); etat.apercu = null;
  const ctx = $('vueLED').getContext('2d'), gLED = geometrie(17.75, 16);
  const fidel = r.fidelite != null ? ` · fidélité ${(r.fidelite * 100).toFixed(0)} %` : '';
  etat.animImage = T.genererAnimation(r.grille, $('typeAnim').value);
  const fr = etat.animImage, total = fr.reduce((s, f) => s + f.rep, 0);
  const nom = $('typeAnim').selectedOptions[0].textContent.replace(/ \(.*\)$/, '');
  $('resumeAnim').textContent = `${fr.length} frames · ${total} images de ${P.DUREE_IMAGE_MS} ms = ${sec(total)} s`;
  if (!$('apercuAnime').checked) {
    dessinerLED(ctx, r.grille, gLED);
    $('legendeLED').textContent = `Rendu sur les 4 matrices · ${r.leds} LED` + fidel; return;
  }
  const images = []; fr.forEach(f => { for (let k = 0; k < f.rep; k++) images.push(f.px); });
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

// reglages d'analyse
const CLES_OPTIONS = ['mode', 'cadrage', 'allumer', 'contours', 'lissage', 'source', 'sensibilite', 'remplissage', 'detail', 'marge', 'alignement', 'traitsFins', 'ombres', 'nettoyer', 'proportions', 'inverser'];
function afficherValeurs() {
  $('v_sensibilite').textContent = (etat.options.sensibilite > 0 ? '+' : '') + etat.options.sensibilite;
  $('v_remplissage').textContent = etat.options.remplissage + ' %';
  $('v_detail').textContent = etat.options.detail + ' %';
  $('v_marge').textContent = etat.options.marge + ' LED';
  $('v_contours').textContent = etat.options.contours + ' %';
  $('v_lissage').textContent = etat.options.lissage + ' %';
}
CLES_OPTIONS.forEach(k => {
  const el = $('o_' + k);
  if (el.type === 'checkbox') el.checked = !!etat.options[k]; else el.value = etat.options[k];
  el.addEventListener('input', () => {
    etat.options[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
    afficherValeurs(); analyser();
  });
});
afficherValeurs();

$('versFrame').onclick = () => { if (!etat.resultat) return; arreter(); memoriser(); frameCourante().px = P.copie(etat.resultat.grille); apresModification(); toast('Image placée dans la frame #' + (etat.f + 1)); };
$('nouvelleFrame').onclick = () => {
  if (!etat.resultat) return; arreter(); memoriser();
  banque().frames.splice(etat.f + 1, 0, { px: P.copie(etat.resultat.grille), rep: 16 }); etat.f++; apresModification();
  toast('Nouvelle frame ajoutée');
};
for (const [k, v] of Object.entries(T.ANIMATIONS)) {
  const o = document.createElement('option'); o.value = k;
  o.textContent = v.replace('Trace', 'Tracé').replace('Eclosion', 'Éclosion'); $('typeAnim').appendChild(o);
}
$('typeAnim').value = 'construction';
$('typeAnim').addEventListener('change', demarrerApercu);
$('apercuAnime').addEventListener('change', demarrerApercu);
$('genererAnim').onclick = () => {
  if (!etat.resultat) return;
  const fr = T.genererAnimation(etat.resultat.grille, $('typeAnim').value);
  placerDansBanque(fr, (etat.image.nom || 'Image').replace(/\.[a-z0-9]+$/i, '').slice(0, 24), $('animAjouter').checked);
};

/* ------------------------------------------------------------------ */
/* Placement d'une animation dans la banque courante (commun)          */
/* ------------------------------------------------------------------ */
function placerDansBanque(fr, nom, ajouter) {
  if (!fr || !fr.length) return toast('Rien à placer');
  arreter(); memoriser();
  fr = fr.map(f => ({ px: P.copie(f.px), rep: f.rep }));
  if (ajouter) { banque().frames.push(...fr); etat.f = banque().frames.length - fr.length; }
  else { banque().frames = fr; etat.f = 0; if (nom) banque().nom = nom.slice(0, 28); }
  apresModification();
  const n = fr.reduce((s, f) => s + f.rep, 0);
  toast(`Placé dans la banque ${etat.b} : ${fr.length} frames, ${sec(n)} s — prêt pour l'export EPROM`);
  lire();
}
/* Lecture en boucle d'une suite de frames sur un canevas, a la vitesse du montage */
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
['texteSaisie', 'texteStyle', 'texteEffet', 'texteVitesse'].forEach(id => $(id).addEventListener('input', () => majTexte()));
function majTexte() {
  const effet = $('texteEffet').value;
  const vitesse = $('texteVitesse').value;
  const r = T.animationTexte($('texteSaisie').value, { police: $('texteStyle').value, effet, vitesse });
  etat.animTexte = r;
  jouerApercu('texte', $('apercuTexte'), r.frames, $('legendeTexte'), 'Aperçu sur les 4 matrices');
  const info = $('infoTexte');
  info.classList.toggle('alerte', r.trop || r.inconnus.length > 0);
  if (!r.elements) { info.textContent = 'Tapez un mot ou une phrase.'; $('placerTexte').disabled = true; return; }
  let h = `<b>${r.elements}</b> caractères · <b>${r.frames.length}</b> frames · <b>${r.images}</b> images = <b>${sec(r.images)} s</b>`;
  const v = P.VITESSES_TEXTE[vitesse];
  h += ` · vitesse <b>${v.nom.toLowerCase()}</b> (` + (effet === 'defilement' ? `${v.parColonne} image${v.parColonne > 1 ? 's' : ''} par colonne)` : `${v.parLettre} images par lettre)`);
  if (r.trop) h += `<br>${icone('avertissement')} Trop long pour une banque (${sec(r.images)} s > ${sec(P.IMAGES_MAX)} s) : raccourcissez le texte, accélérez, ou répartissez-le sur deux banques.`;
  if (r.inconnus.length) h += `<br>${icone('avertissement')} Caractères non affichables ignorés : ${r.inconnus.map(c => `« ${c} »`).join(' ')}`;
  info.innerHTML = h; $('placerTexte').disabled = r.trop;
}
$('placerTexte').onclick = () => {
  const r = etat.animTexte; if (!r || r.trop) return;
  placerDansBanque(r.frames, 'Texte « ' + $('texteSaisie').value.trim().slice(0, 18) + ' »', $('texteAjouter').checked);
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
    : `<b>${seq.length}</b> émoji${seq.length > 1 ? 's' : ''} · <b>${r.frames.length}</b> frames · <b>${r.images}</b> images = <b>${sec(r.images)} s</b>`
      + (r.trop ? `<br>${icone('avertissement')} Trop long pour une banque (${sec(P.IMAGES_MAX)} s maximum) : retirez un émoji, réduisez le maintien ou choisissez une animation plus courte.` : '');
  $('placerEmoji').disabled = !seq.length || r.trop;
}
$('placerEmoji').onclick = () => {
  const r = etat.animEmoji; if (!r || r.trop) return;
  const parNom = Object.fromEntries(P.EMOJIS.map(e => [e.nom, e]));
  placerDansBanque(r.frames, 'Émojis ' + etat.sequenceEmojis.map(n => parNom[n].car).join(''), $('emojiAjouter').checked);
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
/* 3. EPROM                                                            */
/* ------------------------------------------------------------------ */
/* L'orientation en cours est-elle celle validée dans Proteus le 13/12/2026 (aucun miroir) ? */
function orientationValidee(s) {
  return Object.values(s.miroir || {}).every(m => !m) && !s.flipX && !s.flipY && !s.transpose && !s.colsActiveBas;
}
/* Vérification honnête : elle prouve la COHÉRENCE INTERNE du fichier (relu, il redonne les
 * images voulues), pas qu'il s'affichera correctement : seul un essai dans Proteus le prouve. */
/* Trois états bien distincts : vert (cohérent, orientation validée), ambre (cohérent, orientation
 * modifiée non validée), rouge (incohérent : export bloqué). Un échec ne ressemble jamais à un succès. */
function verifier() {
  const d = T.deroulerBanque(banque().frames, etat.reglages.remplissage);
  const err = P.verifierFichierUnique(P.construireFichierUnique(d.images, etat.reglages), d.images, etat.reglages);
  const valide = orientationValidee(etat.reglages), v = $('verif');
  $('telechargerUnique').disabled = !!err;
  if (err) {
    v.className = 'verif ko';
    v.innerHTML = `${icone('erreur')}<div><b>Export bloqué.</b> ${err} image(s) ne se relisent pas à l'identique : le fichier serait faux.</div>`;
    return err;
  }
  v.className = valide ? 'verif ok' : 'verif etat attention';
  v.innerHTML = `${icone(valide ? 'valide' : 'avertissement')}<div><ul>`
    + `<li class="valide">${icone('valide')}<span><b>Fichier cohérent</b> : relu, il redonne les ${P.IMAGES_MAX} images de la banque ${etat.b}.</span></li>`
    + (valide
      ? `<li class="valide">${icone('valide')}<span><b>Orientation validée</b> dans Proteus le 13/12/2026 (aucun miroir).</span></li>`
      : `<li class="attention">${icone('avertissement')}<span><b>Orientation modifiée</b> : elle n'a pas été validée dans Proteus. Testez-la avec le fichier de test d'orientation.</span></li>`)
    + `</ul><p class="note">Cette vérification contrôle le fichier lui-même. Seul un essai dans Proteus prouve l'affichage réel.</p></div>`;
  if (!valide) $('reglagesAvances').open = true;
  return 0;
}
/* Ce qui sera exporté : la banque sélectionnée, jouée en boucle à la vitesse réelle (32 ms par image). */
function afficherExport() {
  const d = T.deroulerBanque(banque().frames, etat.reglages.remplissage);
  $('exportQuoi').textContent = `Banque ${etat.b} sélectionnée`;
  $('exportNom').textContent = banque().nom;
  jouerApercu('export', $('apercuExport'), T.versFrames(d.images), $('exportDuree'), d.description);
}
function telecharger(nom, donnees, type = 'application/octet-stream') {
  const url = URL.createObjectURL(new Blob([donnees], { type }));
  const a = document.createElement('a'); a.href = url; a.download = nom; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
}
$('telechargerUnique').onclick = () => {
  const d = T.deroulerBanque(banque().frames, etat.reglages.remplissage);
  const bin = P.construireFichierUnique(d.images, etat.reglages);
  const err = P.verifierFichierUnique(bin, d.images, etat.reglages);
  if (err) return toast(`Vérification en échec (${err} image(s)) : export annulé`);
  telecharger('feu_pharmacie_8192.bin', bin);
  toast(`feu_pharmacie_8192.bin : banque ${etat.b}, ${Math.min(P.IMAGES_MAX, d.longueur)} images. Remplacez le fichier chargé par les 4 EPROM.`);
};
// fichiers de test pour Proteus (avec les réglages d'orientation en cours)
[['testOrientation', 'test_orientation_8192.bin', P.fichierTestOrientation], ['testCompteur', 'test_compteur_8192.bin', P.fichierTestCompteur]]
  .forEach(([id, nom, fabrique]) => { $(id).onclick = () => telecharger(nom, fabrique(etat.reglages)); });

// reglages du montage
const OPTIONS_MIROIR = [['', 'normale'], ['x', 'miroir X'], ['y', 'miroir Y'], ['xy', 'rotation 180°']];
function afficherReglages() {
  const z = $('miroirs'); z.innerHTML = '';
  for (const m of P.MATRICES) {
    const l = document.createElement('label'); l.textContent = `Matrice ${m.position} (${m.eprom}, colonnes ${m.colonnes})`;
    const s = document.createElement('select');
    OPTIONS_MIROIR.forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; s.appendChild(o); });
    s.value = etat.reglages.miroir[m.nom] || '';
    s.onchange = () => { etat.reglages.miroir[m.nom] = s.value; verifier(); sauverLocal(); };
    l.appendChild(s); z.appendChild(l);
  }
  for (const k of ['flipX', 'flipY', 'transpose', 'colsActiveBas']) {
    const el = $('r_' + k); el.checked = !!etat.reglages[k];
    el.onchange = () => { etat.reglages[k] = el.checked; verifier(); sauverLocal(); };
  }
  if (!etat.reglages.remplissage) etat.reglages.remplissage = 'auto';
  $('remplissage').value = etat.reglages.remplissage;
}
$('remplissage').onchange = e => { etat.reglages.remplissage = e.target.value; resumer(); afficherBanques(); verifier(); sauverLocal(); };
$('reglagesDefaut').onclick = () => {
  const r = etat.reglages.remplissage;
  etat.reglages = JSON.parse(JSON.stringify(P.REGLAGES_DEFAUT)); etat.reglages.remplissage = r;
  afficherReglages(); verifier(); sauverLocal(); toast('Orientation validée rétablie : aucun miroir');
};

// ouvrir un .bin / projet : le contenu remplace la banque sélectionnée (confirmation si elle a été
// modifiée), puis l'aperçu se lance aussitôt à la vitesse réelle, avec un message qui décrit la durée.
$('ouvrirBin').onclick = () => $('fichierBin').click();
$('fichierBin').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const sc = P.scenarioDepuisFichier(new Uint8Array(await f.arrayBuffer()), etat.reglages);
    if (!confirmerRemplacement(`le contenu de ${f.name}`)) return;
    const d = P.deroulerScenario(sc);
    remplacerBanque(d.images.slice(0, d.longueur), `Images importées (${f.name})`, null);
    montrerApercu();
    toast(`${f.name} ouvert : ${P.decrireDeroule(d)}`);
  } catch (err) { toast(err.message); }
};
/* Le projet enregistré (format pharmaled-2) contient l'animation de la banque sélectionnée,
 * en images personnalisées, et les réglages d'orientation. */
const FIN_DE_REMPLISSAGE = { boucle: 'boucler', tenir: 'tenir', eteint: 'noir' };
const REMPLISSAGE_DE_FIN = { boucler: 'boucle', tenir: 'tenir', noir: 'eteint' };
function scenarioDeLaBanque() {
  const b = banque(), images = T.deplierFrames(b.frames);
  const fin = FIN_DE_REMPLISSAGE[etat.reglages.remplissage] || (images.length && P.IMAGES_MAX % images.length === 0 ? 'boucler' : 'tenir');
  return { nom: b.nom, scenes: images.length ? [P.nouvelleScene(P.visuelImages(images, b.nom))] : [], fin };
}
$('sauverProjet').onclick = () => {
  telecharger('projet_pharmaled.json', JSON.stringify(P.serialiserProjet(scenarioDeLaBanque(), etat.reglages), null, 1), 'application/json');
  toast(`Projet enregistré (format ${P.FORMAT_PROJET}) : ${banque().nom}`);
};
$('ouvrirProjet').onclick = () => $('fichierProjet').click();
$('fichierProjet').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const r = P.chargerProjet(JSON.parse(await f.text()));
    if (!confirmerRemplacement(`le projet ${f.name}`)) return;
    Object.assign(etat.reglages, r.reglages, { remplissage: REMPLISSAGE_DE_FIN[r.scenario.fin] });
    const d = P.deroulerScenario(r.scenario);
    remplacerBanque(d.images.slice(0, Math.min(d.longueur, P.IMAGES_MAX)), r.scenario.nom, null);
    montrerApercu();
    toast([`Projet ouvert : ${r.scenario.nom} — ${P.decrireDeroule(d)}.`, ...r.avertissements,
      r.orientationIgnoree ? 'Ancienne orientation ignorée : orientation validée appliquée (aucun miroir).' : ''].filter(Boolean).join(' '));
  } catch (err) { toast(err.message); }
};

/* ------------------------------------------------------------------ */
/* Clavier et demarrage                                                */
/* ------------------------------------------------------------------ */
document.addEventListener('keydown', e => {
  if (e.target.matches('input, select, textarea')) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); arreter(); annuler(); }
  else if (e.key === ' ') { e.preventDefault(); lire(); }
  else if (e.key === 'ArrowRight' && !e.ctrlKey) { arreter(); etat.f = Math.min(banque().frames.length - 1, etat.f + 1); rafraichirFrise(); dessinerEditeur(); }
  else if (e.key === 'ArrowLeft' && !e.ctrlKey) { arreter(); etat.f = Math.max(0, etat.f - 1); rafraichirFrise(); dessinerEditeur(); }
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
function toutRafraichir() { afficherReglages(); afficherBanques(); rafraichirFrise(); dessinerEditeur(); verifier(); sauverLocal(); }

try {
  const s = localStorage.getItem(CLE_STOCKAGE);
  if (s) charger(JSON.parse(s)); else etat.banques = banquesDepuisDefauts();
} catch (e) { etat.banques = banquesDepuisDefauts(); }
toutRafraichir();
// apercu vide
dessinerLED($('vueLED').getContext('2d'), P.vide(), geometrie(17.75, 16));
{ const c = $('vueAnalyse').getContext('2d'); c.fillStyle = '#0a1015'; c.fillRect(0, 0, 300, 300); c.fillStyle = '#4b6273'; c.font = '13px sans-serif'; c.textAlign = 'center'; c.fillText('L\'analyse de l\'image apparaîtra ici', 150, 150); }
{ const c = $('vuePixels').getContext('2d'); c.fillStyle = '#0a1015'; c.fillRect(0, 0, 300, 300); c.fillStyle = '#4b6273'; c.font = '13px sans-serif'; c.textAlign = 'center'; c.fillText('Image pixelisée 16×16', 150, 150); }
// adresse de demonstration : ?demo=croix&anim=contour&f=12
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
  if (prm.get('anim')) setTimeout(() => {
    $('typeAnim').value = prm.get('anim'); $('genererAnim').click(); arreter();
    etat.f = Math.min(+prm.get('f') || 0, banque().frames.length - 1); rafraichirFrise(); dessinerEditeur();
  }, 400);
}
window.PharmaLEDApp = { etat, exemple, verifier, selectionnerBanque, chargerExemple, modifiee: () => modifiee(banque()) };   // pour les essais et la console
})();
