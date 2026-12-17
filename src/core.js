/* PharmaLED Studio - coeur de calcul (sans interface).
 * - CŒUR : grille 16x16 -> octets -> fichier feu_pharmacie_8192.bin (montage de l'équipe)
 * - Analyse d'image : fond, silhouette, contours, details -> grille 16x16
 * - Animations generees a partir d'une grille
 * - Effets, scénario de scènes, budget de 256 images, projets
 * Utilisable dans le navigateur et sous Node (tests : node tests/test_coeur.js).
 */
'use strict';
const N = 16;                 // ecran 16x16

/* Cadence du montage (projet Proteus) : horloge 1000 Hz ; U4 (numéro d'image) avance à chaque
 * front descendant de Q5 de U1, soit toutes les 2^6 = 64 horloges. Durées : à calculer d'ici. */
const HORLOGE_HZ = 1000;
const HORLOGES_PAR_IMAGE = 64;                                  // 8 balayages de 8 lignes
const DUREE_IMAGE_MS = HORLOGES_PAR_IMAGE * 1000 / HORLOGE_HZ;  // 64 ms
const IMAGES_MAX = 256;                                         // A3..A10 : 8 bits d'image
const BUDGET_MS = IMAGES_MAX * DUREE_IMAGE_MS;                  // 16384 ms = 16,38 s, puis tout recommence

/* ================================================================== */
/* CŒUR : grille 16×16 -> octets -> fichier de 8192 octets             */
/* ================================================================== */
/* Le montage (projet Proteus circuit/pharmacieV2___.pdsprj) :
 *  - le compteur U1 donne la LIGNE (AD0..AD2 -> A0..A2) ; le 74HC138 allume cette ligne
 *    (L0..L7, active à 0) sur les 4 matrices en même temps ;
 *  - le compteur U4 donne le numéro d'IMAGE (AD3..AD10 -> A3..A10), 0 à 255 ;
 *  - les 4 EPROM 27C64 lisent le MÊME fichier ; A12 A11, câblés en dur, donnent la ZONE
 *    de 2 Ko propre à chaque matrice ;
 *  - l'octet lu = les 8 colonnes de la ligne : D0..D7 -> colonnes C1..C8, bit à 1 = LED allumée.
 *
 * Donc, pour une LED de l'écran :  matrice -> zone ; ligne de la matrice -> A0..A2 ;
 * image -> A3..A10 ; colonne de la matrice -> numéro du bit D0..D7.
 *      adresse = zone × 2048 + image × 8 + ligne        (= zone<<11 | image<<3 | ligne)
 */
const TAILLE_ZONE = 2048;                       // 256 images × 8 lignes
const TAILLE_FICHIER = 4 * TAILLE_ZONE;         // 8192 octets = une 27C64
const MATRICES = [                              // ligne0 / colonne0 : coin de la matrice sur l'écran 16×16
  { nom: 'TL', position: 'haut gauche', zone: 0, ligne0: 0, colonne0: 0, eprom: 'U7', colonnes: 'N' },
  { nom: 'TR', position: 'haut droite', zone: 1, ligne0: 0, colonne0: 8, eprom: 'U2', colonnes: 'M' },
  { nom: 'BL', position: 'bas gauche',  zone: 2, ligne0: 8, colonne0: 0, eprom: 'U6', colonnes: 'P' },
  { nom: 'BR', position: 'bas droite',  zone: 3, ligne0: 8, colonne0: 8, eprom: 'U8', colonnes: 'O' },
];
const ZONES_FICHIER_UNIQUE = Object.fromEntries(MATRICES.map(m => [m.nom, m.zone]));

/* Adresse, dans le fichier, de l'octet (zone, image, ligne). */
function adresse(zone, image, ligne) {
  return zone * TAILLE_ZONE + image * 8 + ligne;
}

/* Réglages d'orientation : (ligne, colonne) dans la matrice -> (ligne, colonne) réelles.
 * L'orientation validée dans Proteus le 13/12/2026 est « aucun miroir » : rien ne change. */
function orienter(r, c, bloc, s) {
  if (s.transpose) [r, c] = [c, r];
  if (s.flipY) r = 7 - r;
  if (s.flipX) c = 7 - c;
  const m = (s.miroir && s.miroir[bloc]) || '';
  if (m.includes('y')) r = 7 - r;
  if (m.includes('x')) c = 7 - c;
  return [r, c];
}

/* L'octet d'une ligne d'une matrice : bit k (Dk) = LED de la colonne C(k+1). */
function octetDeLigne(grille, matrice, ligne, s) {
  let octet = 0;
  for (let bit = 0; bit < 8; bit++) {
    const [r, c] = orienter(ligne, bit, matrice.nom, s);
    if (grille[(matrice.ligne0 + r) * N + matrice.colonne0 + c]) octet |= 1 << bit;
  }
  return s.colsActiveBas ? octet ^ 0xFF : octet;
}

/* Le fichier complet : pour chaque matrice, chaque image, chaque ligne, un octet.
 * images : les 256 grilles 16×16 de l'animation, dans l'ordre du compteur. */
function construireFichierUnique(images, s) {
  const bin = new Uint8Array(TAILLE_FICHIER);
  for (const m of MATRICES)
    for (let image = 0; image < IMAGES_MAX; image++)
      for (let ligne = 0; ligne < 8; ligne++)
        bin[adresse(m.zone, image, ligne)] = octetDeLigne(images[image], m, ligne, s);
  return bin;
}

/* Chemin inverse : rejoue compteurs -> 74HC138 -> 4 EPROM -> matrices pour une image. */
function decoderFichierUnique(bin, image, s) {
  const vu = vide(), allume = s.colsActiveBas ? 0 : 1;
  for (const m of MATRICES)
    for (let ligne = 0; ligne < 8; ligne++) {
      const octet = bin[adresse(m.zone, image, ligne)];
      for (let bit = 0; bit < 8; bit++) {
        if (((octet >> bit) & 1) !== allume) continue;
        const [r, c] = orienter(ligne, bit, m.nom, s);
        vu[(m.ligne0 + r) * N + m.colonne0 + c] = 1;
      }
    }
  return vu;
}

/* Chemin d'UNE LED, pour le panneau « Comment ça marche » : la LED (r, c) de l'écran (0 à 15) dans
 * l'image n -> matrice, EPROM, zone (A12 A11), ligne L0..L7 (A2..A0), adresse, octet lu, bit Dk.
 * C'est la lecture du montage : on cherche la ligne et le bit qui, une fois orientés, tombent sur
 * cette LED (sans miroir : ligne = r - ligne0, bit = c - colonne0), puis on lit l'octet du fichier. */
function cheminLED(bin, image, r, c, s) {
  const m = MATRICES.find(x => r >= x.ligne0 && r < x.ligne0 + 8 && c >= x.colonne0 && c < x.colonne0 + 8);
  let ligne = 0, bit = 0;
  for (let l = 0; l < 8; l++) for (let b = 0; b < 8; b++) {
    const [rr, cc] = orienter(l, b, m.nom, s);
    if (m.ligne0 + rr === r && m.colonne0 + cc === c) { ligne = l; bit = b; }
  }
  const a = adresse(m.zone, image, ligne), octet = bin[a];
  return {
    matrice: m, zone: m.zone, a12: m.zone >> 1, a11: m.zone & 1, image, ligne, bit, colonne: bit + 1,
    adresse: a, octet, allumee: ((octet >> bit) & 1) === (s.colsActiveBas ? 0 : 1),
  };
}

/* Cohérence interne : relit chaque image et la compare à l'image voulue.
 * Encodage et décodage utilisent la même fonction orienter : cela prouve que le fichier
 * est cohérent, PAS qu'il s'affichera correctement (seul un test dans Proteus le prouve). */
function verifierFichierUnique(bin, images, s) {
  let erreurs = 0;
  for (let image = 0; image < IMAGES_MAX; image++)
    if (!egal(decoderFichierUnique(bin, image, s), images[image])) erreurs++;
  return erreurs;
}

/* Fichiers de test pour Proteus. Ils passent par construireFichierUnique avec les réglages
 * en cours : ils éprouvent donc toute la chaîne. Sans miroir, ils sont identiques aux
 * fichiers de référence de tests/ (vérifié par tests/test_coeur.js). */

/* Orientation : dans chaque matrice, une barre de 4 LED en colonne C1 (lignes 0 à 3) et, sur
 * la ligne 0 à partir de C3, autant de LED que le numéro de la matrice (1 à 4). */
function imageTestOrientation() {
  const g = vide();
  MATRICES.forEach((m, z) => {
    for (let r = 0; r < 4; r++) g[(m.ligne0 + r) * N + m.colonne0] = 1;
    for (let k = 0; k <= z; k++) g[m.ligne0 * N + m.colonne0 + 2 + k] = 1;
  });
  return g;
}
/* Compteur : l'image n affiche n en binaire sur les lignes 0 et 1 de la matrice haut gauche
 * (bit 7 à gauche) ; la ligne 15 de l'écran (ligne 7 des matrices du bas) est allumée en repère. */
function imageTestCompteur(n) {
  const g = vide();
  for (let c = 0; c < 8; c++) if ((n >> (7 - c)) & 1) g[c] = g[N + c] = 1;
  for (let c = 0; c < N; c++) g[15 * N + c] = 1;
  return g;
}
const fichierTestOrientation = s => construireFichierUnique(Array.from({ length: IMAGES_MAX }, imageTestOrientation), s);
const fichierTestCompteur = s => construireFichierUnique(Array.from({ length: IMAGES_MAX }, (_, n) => imageTestCompteur(n)), s);
/* ================================ fin du CŒUR ====================== */

/* Orientation validée dans Proteus 8.13 le 13/12/2026 (tests/test_orientation_8192.bin) :
 * L0 = ligne du haut, D0 = colonne de gauche, aucun miroir sur les 4 matrices.
 * VERSION_REGLAGES marque les projets enregistrés après cette validation. */
const VERSION_REGLAGES = 2;
const REGLAGES_DEFAUT = {
  miroir: { TL: '', TR: '', BL: '', BR: '' },
  flipX: false, flipY: false, transpose: false,
  colsActiveBas: false,
};

/* ------------------------------------------------------------------ */
/* Outils grille                                                       */
/* ------------------------------------------------------------------ */
const vide = () => new Uint8Array(N * N);
const copie = g => Uint8Array.from(g);
function versHex(g) {
  let s = '';
  for (let i = 0; i < N * N; i += 4)
    s += ((g[i] << 3) | (g[i + 1] << 2) | (g[i + 2] << 1) | g[i + 3]).toString(16);
  return s;
}
function depuisHex(s) {
  const g = vide();
  for (let k = 0; k < 64; k++) {
    const v = parseInt(s[k] || '0', 16);
    for (let b = 0; b < 4; b++) g[k * 4 + b] = (v >> (3 - b)) & 1;
  }
  return g;
}
const egal = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
const compte = g => g.reduce((s, v) => s + v, 0);

/* ------------------------------------------------------------------ */
/* Traitement d'image bas niveau                                       */
/* ------------------------------------------------------------------ */
function flouBoite(src, w, h, r) {
  if (r < 1) return Float32Array.from(src);
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let acc = 0; const o = y * w;
    for (let x = -r; x <= r; x++) acc += src[o + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[o + x] = acc / (2 * r + 1);
      acc += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc / (2 * r + 1);
      acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}
const flouGauss = (a, w, h, r) => flouBoite(flouBoite(a, w, h, r), w, h, r);

function otsu(vals, max) {
  const B = 256, hist = new Float64Array(B);
  for (let i = 0; i < vals.length; i++) hist[Math.min(B - 1, Math.floor(vals[i] / max * (B - 1)))]++;
  const tot = vals.length; let sum = 0;
  for (let i = 0; i < B; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = 0, seuil = 0;
  for (let i = 0; i < B; i++) {
    wB += hist[i]; if (!wB) continue;
    const wF = tot - wB; if (!wF) break;
    sB += i * hist[i];
    const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF);
    if (v > best) { best = v; seuil = i; }
  }
  return (seuil + 0.5) / (B - 1) * max;
}

function percentile(arr, p) {
  const s = Float32Array.from(arr).sort();
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
}

function morpho(m, w, h, r, dilate) {         // carre (2r+1), separable
  const a = new Uint8Array(w * h), b = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = dilate ? 0 : 1;
    for (let d = -r; d <= r; d++) {
      const xx = x + d; const p = (xx < 0 || xx >= w) ? 0 : m[y * w + xx];
      if (dilate ? p : !p) { v = dilate ? 1 : 0; break; }
    }
    a[y * w + x] = v;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = dilate ? 0 : 1;
    for (let d = -r; d <= r; d++) {
      const yy = y + d; const p = (yy < 0 || yy >= h) ? 0 : a[yy * w + x];
      if (dilate ? p : !p) { v = dilate ? 1 : 0; break; }
    }
    b[y * w + x] = v;
  }
  return b;
}

function composantes(m, w, h, val) {         // 4-connexite
  const lab = new Int32Array(w * h).fill(-1), comps = [], pile = [];
  for (let i = 0; i < w * h; i++) {
    if (m[i] !== val || lab[i] >= 0) continue;
    const id = comps.length; let n = 0, bord = false; const px = [];
    lab[i] = id; pile.push(i);
    while (pile.length) {
      const p = pile.pop(); n++; px.push(p);
      const x = p % w, y = (p / w) | 0;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) bord = true;
      if (x > 0 && m[p - 1] === val && lab[p - 1] < 0) { lab[p - 1] = id; pile.push(p - 1); }
      if (x < w - 1 && m[p + 1] === val && lab[p + 1] < 0) { lab[p + 1] = id; pile.push(p + 1); }
      if (y > 0 && m[p - w] === val && lab[p - w] < 0) { lab[p - w] = id; pile.push(p - w); }
      if (y < h - 1 && m[p + w] === val && lab[p + w] < 0) { lab[p + w] = id; pile.push(p + w); }
    }
    comps.push({ n, bord, px });
  }
  return comps;
}

function zonesCouleur(m, R, G, B, w, h, tol) {   // regions connexes de couleur proche
  const lab = new Int32Array(w * h).fill(-1), zones = [], pile = [];
  for (let i = 0; i < w * h; i++) {
    if (!m[i] || lab[i] >= 0) continue;
    const id = zones.length, px = []; lab[i] = id; pile.push(i);
    let sr = 0, sg = 0, sb = 0;
    while (pile.length) {
      const p = pile.pop(); px.push(p); sr += R[p]; sg += G[p]; sb += B[p];
      const mr = sr / px.length, mg = sg / px.length, mb = sb / px.length;
      const x = p % w, y = (p / w) | 0;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
        if (q < 0 || !m[q] || lab[q] >= 0) continue;
        if (Math.hypot(R[q] - mr, G[q] - mg, B[q] - mb) > tol) continue;
        lab[q] = id; pile.push(q);
      }
    }
    zones.push({ n: px.length, px });
  }
  return zones;
}

function distanceAuFond(m, w, h) {            // chanfrein 3-4, en pixels
  const INF = 1e9, d = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) d[i] = m[i] ? INF : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (!d[i]) continue;
    let v = d[i];
    if (x > 0) v = Math.min(v, d[i - 1] + 3); else v = Math.min(v, 3);
    if (y > 0) {
      v = Math.min(v, d[i - w] + 3);
      if (x > 0) v = Math.min(v, d[i - w - 1] + 4);
      if (x < w - 1) v = Math.min(v, d[i - w + 1] + 4);
    } else v = Math.min(v, 3);
    d[i] = v;
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x; if (!d[i]) continue;
    let v = d[i];
    if (x < w - 1) v = Math.min(v, d[i + 1] + 3); else v = Math.min(v, 3);
    if (y < h - 1) {
      v = Math.min(v, d[i + w] + 3);
      if (x < w - 1) v = Math.min(v, d[i + w + 1] + 4);
      if (x > 0) v = Math.min(v, d[i + w - 1] + 4);
    } else v = Math.min(v, 3);
    d[i] = v;
  }
  for (let i = 0; i < w * h; i++) d[i] /= 3;
  return d;
}

/* ------------------------------------------------------------------ */
/* Analyse d'image -> grille 16x16                                     */
/* img = {w, h, data: RGBA}                                            */
/* ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ */
/* Pixelisation fidele : recherche binaire directe (DBS)               */
/* On cherche les 256 LED dont l'image, vue avec le flou de l'oeil      */
/* (gaussienne), ressemble le plus a l'image cible floutee de meme.     */
/* ------------------------------------------------------------------ */
const SOUS = 6;                        // sous-pixels par LED
function noyauLED(sigma) {             // une LED (carre SOUS x SOUS) floutee
  const R = Math.ceil(3 * sigma), L = SOUS + 2 * R, p = new Float32Array(L);
  for (let x = 0; x < L; x++) {
    let s = 0;
    for (let u = R; u < R + SOUS; u++) s += Math.exp(-((x - u) ** 2) / (2 * sigma * sigma));
    p[x] = s;
  }
  const norme = 1 / (Math.sqrt(2 * Math.PI) * sigma);
  const G = new Float32Array(L * L);
  for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) G[y * L + x] = p[x] * p[y] * norme * norme;
  return { G, R, L };
}
function flouGaussien1(src, W, H, sigma) {   // flou separable, bords a zero
  const R = Math.ceil(3 * sigma), k = [];
  for (let d = -R; d <= R; d++) k.push(Math.exp(-(d * d) / (2 * sigma * sigma)));
  const s = k.reduce((a, b) => a + b, 0); for (let i = 0; i < k.length; i++) k[i] /= s;
  const tmp = new Float32Array(W * H), out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = 0; for (let d = -R; d <= R; d++) { const xx = x + d; if (xx >= 0 && xx < W) v += src[y * W + xx] * k[d + R]; }
    tmp[y * W + x] = v;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = 0; for (let d = -R; d <= R; d++) { const yy = y + d; if (yy >= 0 && yy < H) v += tmp[yy * W + x] * k[d + R]; }
    out[y * W + x] = v;
  }
  return out;
}
/* cible, poids : tableaux (N*SOUS)^2 ; renvoie {grille, erreur, poids} */
function optimiserGrille(cible, poids, sigma, echanges) {
  const M = N * SOUS, { G, R, L } = noyauLED(sigma), W = M + 2 * R;
  const T = new Float32Array(W * W), Wt = new Float32Array(W * W).fill(1);
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { T[(y + R) * W + x + R] = cible[y * M + x]; Wt[(y + R) * W + x + R] = poids[y * M + x]; }
  const Tb = flouGaussien1(T, W, W, sigma);
  const e = new Float32Array(W * W); for (let i = 0; i < W * W; i++) e[i] = -Tb[i];
  const B = vide();
  const ajouter = (i, s) => {          // e += s * G_i
    const oy = Math.floor(i / N) * SOUS, ox = (i % N) * SOUS;
    for (let y = 0; y < L; y++) { const ro = (oy + y) * W + ox, rg = y * L; for (let x = 0; x < L; x++) e[ro + x] += s * G[rg + x]; }
  };
  const delta = (i, s) => {            // variation de l'erreur si on bascule la LED i
    const oy = Math.floor(i / N) * SOUS, ox = (i % N) * SOUS; let d = 0;
    for (let y = 0; y < L; y++) { const ro = (oy + y) * W + ox, rg = y * L; for (let x = 0; x < L; x++) { const g = G[rg + x]; d += Wt[ro + x] * g * (2 * e[ro + x] * s + g); } }
    return d;
  };
  // depart : moyenne de la cible sur chaque LED
  for (let i = 0; i < N * N; i++) {
    const r = Math.floor(i / N), c = i % N; let s = 0;
    for (let y = 0; y < SOUS; y++) for (let x = 0; x < SOUS; x++) s += cible[(r * SOUS + y) * M + c * SOUS + x];
    if (s / (SOUS * SOUS) >= 0.5) { B[i] = 1; ajouter(i, 1); }
  }
  for (let passe = 0; passe < 12; passe++) {
    let changements = 0;
    for (let i = 0; i < N * N; i++) {
      const s = B[i] ? -1 : 1;
      if (delta(i, s) < -1e-7) { B[i] ^= 1; ajouter(i, s); changements++; }
    }
    if (echanges) {                    // deplacer une LED vers une voisine
      for (let i = 0; i < N * N; i++) {
        if (!B[i]) continue;
        const r = Math.floor(i / N), c = i % N;
        for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const rr = r + dr, cc = c + dc; if (rr < 0 || cc < 0 || rr >= N || cc >= N) continue;
          const j = rr * N + cc; if (B[j]) continue;
          ajouter(i, -1);                  // on retire la LED i, puis on la remet
          const di = delta(i, 1), dj = delta(j, 1);   // la ou elle coute le moins
          if (dj < di - 1e-7) { B[i] = 0; B[j] = 1; ajouter(j, 1); changements++; break; }
          ajouter(i, 1);
        }
      }
    }
    if (!changements) break;
  }
  let err = 0, sw = 0;
  for (let i = 0; i < W * W; i++) { err += Wt[i] * e[i] * e[i]; sw += Wt[i]; }
  return { grille: B, erreur: err / sw };
}

const OPTIONS_ANALYSE = {
  mode: 'auto',        // auto | fidele | details | silhouette | contour | lumiere | trame
  cadrage: 'auto',     // auto | objet | image   (mode fidele)
  allumer: 'auto',     // auto | objet | clair | sombre   (mode fidele)
  contours: 50,        // 0..100 : poids des contours dans l'optimisation
  lissage: 25,         // 0..100 : flou de l'oeil simule (bas = net, haut = nuances tramees)
  source: 'auto',      // auto | fond | sombre | clair
  sensibilite: 0,      // -100..100 : seuil de detection de l'objet
  remplissage: 50,     // 10..90 : % de couverture pour allumer une LED
  detail: 50,          // 0..100 : quantite de details interieurs gardes
  marge: 0,            // 0..3 LED de marge
  proportions: true,
  alignement: true,    // recherche du meilleur calage sur la grille
  traitsFins: true,
  ombres: true,        // ignorer les ombres portees sur le fond
  nettoyer: true,
  inverser: false,
};

/* Réglages simplifiés de l'onglet Image (C4c). Trois réglages visibles, traduits ici en options d'analyse :
 * - « Rendu » choisit un mode (Photo = zones claires, Photo en points = tramage ; Automatique = pixelisation fidèle) ;
 * - « Épaisseur » est le seuil d'allumage à l'envers : plus épais = seuil plus bas = plus de LED allumées
 *   (épaisseur 50 = remplissage 50 : les réglages par défaut donnent exactement le même résultat qu'avant) ;
 * - « Marge » est l'option marge telle quelle. */
const RENDUS_IMAGE = { auto: 'auto', silhouette: 'silhouette', details: 'details', contour: 'contour', photo: 'lumiere', points: 'trame' };
const renduDeMode = mode => Object.keys(RENDUS_IMAGE).find(k => RENDUS_IMAGE[k] === mode) || 'auto';
const epaisseurDeRemplissage = r => 100 - r;
const remplissageDEpaisseur = e => 100 - e;
const optionsParDefaut = o => Object.keys(OPTIONS_ANALYSE).every(k => o[k] === OPTIONS_ANALYSE[k]);

function analyserImage(img, opts) {
  const o = Object.assign({}, OPTIONS_ANALYSE, opts || {});
  const { w, h, data } = img, P = w * h;
  const R = new Float32Array(P), G = new Float32Array(P), B = new Float32Array(P), A = new Float32Array(P);
  let transparents = 0;
  for (let i = 0; i < P; i++) {
    const a = data[i * 4 + 3] / 255; A[i] = a; if (a < 0.5) transparents++;
    R[i] = data[i * 4] * a + 255 * (1 - a);
    G[i] = data[i * 4 + 1] * a + 255 * (1 - a);
    B[i] = data[i * 4 + 2] * a + 255 * (1 - a);
  }
  const rf = Math.max(1, Math.round(Math.min(w, h) / 220));
  const Rb = flouGauss(R, w, h, rf), Gb = flouGauss(G, w, h, rf), Bb = flouGauss(B, w, h, rf);
  const gris = new Float32Array(P);
  for (let i = 0; i < P; i++) gris[i] = 0.299 * Rb[i] + 0.587 * Gb[i] + 0.114 * Bb[i];

  /* --- 1. couleur du fond : bordure de l'image --- */
  const ep = Math.max(2, Math.round(0.03 * Math.min(w, h)));
  const br = [], bg = [], bb = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x >= ep && y >= ep && x < w - ep && y < h - ep) continue;
    const i = y * w + x; br.push(Rb[i]); bg.push(Gb[i]); bb.push(Bb[i]);
  }
  const fond = [percentile(br, 0.5), percentile(bg, 0.5), percentile(bb, 0.5)];
  const ecartsBord = br.map((v, k) => Math.hypot(v - fond[0], bg[k] - fond[1], bb[k] - fond[2]));
  const fondUniforme = percentile(ecartsBord, 0.75) < 28;

  /* --- 1b. contours (gradient couleur) --- */
  const bord = new Float32Array(P);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; let m = 0;
    for (const C of [Rb, Gb, Bb]) {
      const gx = C[i - w + 1] + 2 * C[i + 1] + C[i + w + 1] - C[i - w - 1] - 2 * C[i - 1] - C[i + w - 1];
      const gy = C[i + w - 1] + 2 * C[i + w] + C[i + w + 1] - C[i - w - 1] - 2 * C[i - w] - C[i - w + 1];
      m = Math.max(m, gx * gx + gy * gy);
    }
    bord[i] = Math.sqrt(m);
  }
  const ref = Math.max(1, percentile(bord, 0.995));
  for (let i = 0; i < P; i++) bord[i] = Math.min(1, bord[i] / ref);
  /* --- 2. masque de l'objet --- */
  let masque = new Uint8Array(P), source = o.source;
  if (source === 'auto') source = transparents > 0.03 * P ? 'alpha' : 'fond';
  const facteur = Math.pow(2, -o.sensibilite / 100);
  if (source === 'alpha') {
    for (let i = 0; i < P; i++) masque[i] = A[i] >= 0.5 * facteur ? 1 : 0;
  } else if (source === 'fond') {
    const D = new Float32Array(P);
    const sf = fond[0] + fond[1] + fond[2] + 1, lf = sf / 3;
    for (let i = 0; i < P; i++) {
      D[i] = Math.hypot(Rb[i] - fond[0], Gb[i] - fond[1], Bb[i] - fond[2]);
      if (o.ombres) {      // meme teinte que le fond, juste plus sombre : ombre
        const sp = Rb[i] + Gb[i] + Bb[i] + 1, ratio = sp / 3 / lf;
        const teinte = Math.abs(Rb[i] / sp - fond[0] / sf) + Math.abs(Gb[i] / sp - fond[1] / sf) + Math.abs(Bb[i] / sp - fond[2] / sf);
        if (ratio > 0.4 && ratio < 0.97 && teinte < 0.09 && bord[i] < 0.12) D[i] = 0;
      }
    }
    // seuil : juste au-dessus du bruit du fond (objets peu contrastes compris)
    const bruit = percentile(ecartsBord, 0.9);
    const s = Math.min(Math.max(12, otsu(D, 442)), Math.max(18, 3 * bruit + 8)) * facteur;
    for (let i = 0; i < P; i++) masque[i] = D[i] > s ? 1 : 0;
  } else {
    const s = otsu(gris, 256) * (source === 'sombre' ? 1 / facteur : facteur);
    for (let i = 0; i < P; i++) masque[i] = (source === 'sombre' ? gris[i] < s : gris[i] > s) ? 1 : 0;
  }
  // nettoyage : fermeture + ouverture, petites taches et petits trous
  const rm = Math.max(1, Math.round(Math.min(w, h) / 250));
  masque = morpho(morpho(masque, w, h, rm, true), w, h, rm, false);
  masque = morpho(morpho(masque, w, h, rm, false), w, h, rm, true);
  let aire = compte(masque);
  for (const c of composantes(masque, w, h, 1))
    if (c.n < 0.01 * aire) for (const p of c.px) masque[p] = 0;
  for (const c of composantes(masque, w, h, 0))
    if (!c.bord && c.n < 0.0015 * P) for (const p of c.px) masque[p] = 1;
  aire = compte(masque);
  const fractionObjet = aire / P;
  const photo = source !== 'alpha' && (fractionObjet < 0.003 || fractionObjet > 0.93 || (!fondUniforme && source === 'fond'));

  const dist = distanceAuFond(masque, w, h);

  /* --- 3b. details interieurs : zones d'une autre couleur que l'objet --- */
  const detailPx = new Uint8Array(P);
  let dominante = [0, 0, 0];
  if (aire > 0) {
    const hist = new Map();
    for (let i = 0; i < P; i++) if (masque[i]) {
      const k = ((Rb[i] >> 4) << 8) | ((Gb[i] >> 4) << 4) | (Bb[i] >> 4);
      const e = hist.get(k) || [0, 0, 0, 0]; e[0]++; e[1] += Rb[i]; e[2] += Gb[i]; e[3] += Bb[i]; hist.set(k, e);
    }
    let best = null; for (const e of hist.values()) if (!best || e[0] > best[0]) best = e;
    dominante = [best[1] / best[0], best[2] / best[0], best[3] / best[0]];
    const dc = new Float32Array(P), vals = [];
    for (let i = 0; i < P; i++) if (masque[i]) {
      dc[i] = Math.hypot(Rb[i] - dominante[0], Gb[i] - dominante[1], Bb[i] - dominante[2]); vals.push(dc[i]);
    }
    const sd = Math.max(45, otsu(vals, 442)) * (1.6 - o.detail / 100 * 1.1);
    for (let i = 0; i < P; i++) if (masque[i] && dc[i] > sd) detailPx[i] = 1;
    const tailleMax = aire * (0.08 + 0.3 * o.detail / 100);
    // taille approximative d'une LED sur l'image
    let ax0 = w, ax1 = 0, ay0 = h, ay1 = 0;
    for (let i = 0; i < P; i++) if (masque[i]) { const x = i % w, y = (i / w) | 0; if (x < ax0) ax0 = x; if (x > ax1) ax1 = x; if (y < ay0) ay0 = y; if (y > ay1) ay1 = y; }
    const led = Math.max(ax1 - ax0, ay1 - ay0) / (N - 2 * o.marge);
    let distMax = 0; for (let i = 0; i < P; i++) if (dist[i] > distMax) distMax = dist[i];
    for (const c of zonesCouleur(detailPx, Rb, Gb, Bb, w, h, 40)) {
      const d = c.px.map(p => dist[p]).sort((x, y) => x - y)[c.px.length >> 1];
      const liseré = d < 0.6 * led;          // zone collee au bord : liseré
      let zx0 = w, zx1 = 0, zy0 = h, zy1 = 0;
      for (const p of c.px) { const x = p % w, y = (p / w) | 0; if (x < zx0) zx0 = x; if (x > zx1) zx1 = x; if (y < zy0) zy0 = y; if (y > zy1) zy1 = y; }
      const bande = (zx1 - zx0) > 0.6 * (ax1 - ax0) && (zy1 - zy0) > 0.6 * (ay1 - ay0) && d < 0.45 * distMax;  // relief concentrique
      if (liseré || bande || c.n > tailleMax || c.n < 0.0008 * aire) for (const p of c.px) detailPx[p] = 0;
    }
  }

  /* --- 4. cadrage --- */
  let mode = o.mode;
  if (mode === 'auto') mode = 'fidele';
  let cadrage = o.cadrage, allumer = o.allumer;
  if (mode === 'fidele') {
    if (cadrage === 'auto') cadrage = (photo || aire === 0) ? 'image' : 'objet';
    if (cadrage === 'objet' && aire === 0) cadrage = 'image';
    if (allumer === 'auto') allumer = (photo || aire === 0) ? 'clair' : 'objet';
    if (allumer === 'objet' && aire === 0) allumer = 'clair';
  }
  const pleinCadre = mode === 'trame' || mode === 'lumiere' || (mode === 'fidele' && cadrage === 'image');
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  if (!pleinCadre && aire > 0) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
      if (masque[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    x1++; y1++;
  } else { x0 = 0; y0 = 0; x1 = w; y1 = h; }
  const dispo = N - 2 * o.marge, bw = x1 - x0, bh = y1 - y0;
  let csx, csy;
  if (o.proportions) csx = csy = Math.max(bw, bh) / dispo; else { csx = bw / dispo; csy = bh / dispo; }
  let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;

  /* « Épaisseur » (réglage remplissage, C4c) : en plus du seuil de couverture, la forme est épaissie
   * (ou amincie) d'au plus une demi-LED de chaque côté, sinon un dessin net ne changerait jamais.
   * Le cadrage reste celui de la forme d'origine. À 50 (défaut), rayon 0 : rien ne change. */
  const ecartEp = (50 - o.remplissage) / 35;                 // -1 plus fin .. +1 plus épais
  const rayonEp = Math.round(Math.abs(ecartEp) * 0.5 * Math.min(csx, csy));
  const formeEp = rayonEp ? morpho(masque, w, h, rayonEp, ecartEp > 0) : masque;

  // image integrale du masque (couverture rapide)
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let ligne = 0;
    for (let x = 0; x < w; x++) { ligne += formeEp[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + ligne; }
  }
  const rectCellule = (bx, by, sx, sy, r, c) => {
    const xa = bx + c * sx, ya = by + r * sy;
    return [Math.round(xa), Math.round(ya), Math.max(Math.round(xa) + 1, Math.round(xa + sx)), Math.max(Math.round(ya) + 1, Math.round(ya + sy))];
  };
  const couverture = (bx, by, sx, sy) => {
    const cov = new Float32Array(N * N);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const [xa, ya, xb, yb] = rectCellule(bx, by, sx, sy, r, c);
      const xs = Math.max(0, xa), ys = Math.max(0, ya), xe = Math.min(w, xb), ye = Math.min(h, yb);
      let s = 0;
      if (xe > xs && ye > ys) s = I[ye * (w + 1) + xe] - I[ys * (w + 1) + xe] - I[ye * (w + 1) + xs] + I[ys * (w + 1) + xs];
      cov[r * N + c] = s / ((xb - xa) * (yb - ya));
    }
    return cov;
  };
  if (mode === 'fidele') {
    /* --- pixelisation fidele --- */
    const T = new Float32Array(P);
    if (allumer === 'objet') {
      // traits plus fins qu'une LED : epaissis pour rester continus sur l'ecran
      let forme = formeEp, details = detailPx;
      if (o.traitsFins) {
        const r = Math.max(1, Math.round(0.3 * Math.min(csx, csy)));
        const epaissir = m => {
          const ouvert = morpho(morpho(m, w, h, r, false), w, h, r, true), fin = new Uint8Array(P);
          for (let i = 0; i < P; i++) fin[i] = m[i] && !ouvert[i] ? 1 : 0;
          const large = morpho(fin, w, h, Math.max(1, Math.round(0.25 * Math.min(csx, csy))), true);
          const out = Uint8Array.from(m); for (let i = 0; i < P; i++) if (large[i]) out[i] = 1;
          return out;
        };
        forme = epaissir(formeEp);
        details = epaissir(detailPx);
      }
      const vDet = Math.max(0, 1 - o.detail / 45);     // 50 % : details nettement eteints
      for (let i = 0; i < P; i++) T[i] = forme[i] ? (details[i] ? vDet : 1) : 0;   // détail : LED atténuée
    } else {
      // photo : contraste renforce autour du seuil clair / sombre (moins de grain)
      const lo = percentile(gris, 0.02), hi = Math.max(lo + 1, percentile(gris, 0.98)), v = new Float32Array(P);
      for (let i = 0; i < P; i++) v[i] = Math.min(1, Math.max(0, (gris[i] - lo) / (hi - lo)));
      const t0 = otsu(v, 1), pente = 4 + 12 * (1 - o.detail / 100);
      for (let i = 0; i < P; i++) {
        const c = 1 / (1 + Math.exp(-pente * (v[i] - t0)));
        T[i] = allumer === 'sombre' ? 1 - c : c;
      }
    }
    const gamma = Math.pow(2, (o.remplissage - 50) / 25);   // seuil d'allumage
    if (gamma !== 1) for (let i = 0; i < P; i++) T[i] = Math.pow(T[i], gamma);
    const integrale = a => {
      const J = new Float64Array((w + 1) * (h + 1));
      for (let y = 0; y < h; y++) { let l = 0; for (let x = 0; x < w; x++) { l += a[y * w + x]; J[(y + 1) * (w + 1) + x + 1] = J[y * (w + 1) + x + 1] + l; } }
      return J;
    };
    const IT = integrale(T), IE = integrale(bord);
    const moyenne = (J, xa, ya, xb, yb) => {
      const xs = Math.max(0, xa), ys = Math.max(0, ya), xe = Math.min(w, xb), ye = Math.min(h, yb);
      if (xe <= xs || ye <= ys) return 0;
      return (J[ye * (w + 1) + xe] - J[ys * (w + 1) + xe] - J[ye * (w + 1) + xs] + J[ys * (w + 1) + xs]) / ((xb - xa) * (yb - ya));
    };
    const M = N * SOUS, lambda = 6 * o.contours / 100, sigma = (0.2 + 0.6 * o.lissage / 100) * SOUS;
    const echantillonner = (bx, by, sx, sy) => {
      const cible = new Float32Array(M * M), poids = new Float32Array(M * M), ux = sx / SOUS, uy = sy / SOUS;
      for (let Y = 0; Y < M; Y++) {
        const yf = by + Y * uy, ya = Math.round(yf), yb = Math.max(ya + 1, Math.round(yf + uy));
        for (let X = 0; X < M; X++) {
          const xf = bx + X * ux, xa = Math.round(xf), xb = Math.max(xa + 1, Math.round(xf + ux));
          cible[Y * M + X] = moyenne(IT, xa, ya, xb, yb);
          poids[Y * M + X] = 1 + lambda * Math.min(1, 2 * moyenne(IE, xa, ya, xb, yb));
        }
      }
      return { cible, poids };
    };
    const candidats = [];
    if (cadrage === 'objet') {
      const decal = o.alignement ? [-1 / 3, 0, 1 / 3] : [0], echelles = o.alignement ? [0.94, 1, 1.06] : [1];
      for (const k of echelles) for (const dy of decal) for (const dx of decal) {
        const sx2 = csx * k, sy2 = csy * k, bx = cx - 8 * sx2 + dx * sx2, by = cy - 8 * sy2 + dy * sy2;
        const tol = 0.5 * Math.min(sx2, sy2);
        if (x0 < bx - tol || y0 < by - tol || x1 > bx + N * sx2 + tol || y1 > by + N * sy2 + tol) continue;
        candidats.push({ bx, by, sx: sx2, sy: sy2, penalite: Math.abs(1 - k) * 0.02 });
      }
      if (!candidats.length) candidats.push({ bx: cx - 8 * csx, by: cy - 8 * csy, sx: csx, sy: csy, penalite: 0 });
    } else {
      const sz = Math.max(w, h) / (N - 2 * o.marge);
      candidats.push({ bx: w / 2 - 8 * sz, by: h / 2 - 8 * sz, sx: sz, sy: sz, penalite: 0 });
    }
    let best = null;
    for (const c of candidats) {
      const { cible, poids } = echantillonner(c.bx, c.by, c.sx, c.sy);
      const r = optimiserGrille(cible, poids, sigma, false);
      const score = r.erreur + c.penalite;
      if (!best || score < best.score) best = { ...c, score };
    }
    const fin2 = echantillonner(best.bx, best.by, best.sx, best.sy);
    const res = optimiserGrille(fin2.cible, fin2.poids, sigma, true);
    let grille = res.grille;
    // mosaique de couleurs 16x16 (image pixelisee) et cible par LED
    const pixels = new Uint8Array(N * N * 3), cible16 = new Float32Array(N * N);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const xa = Math.round(best.bx + c * best.sx), ya = Math.round(best.by + r * best.sy);
      const xb = Math.max(xa + 1, Math.round(best.bx + (c + 1) * best.sx)), yb = Math.max(ya + 1, Math.round(best.by + (r + 1) * best.sy));
      let sr = 0, sg = 0, sb = 0, n = 0;
      for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) {
        n++;
        if (x < 0 || y < 0 || x >= w || y >= h) { if (!pleinCadre) { sr += fond[0]; sg += fond[1]; sb += fond[2]; } continue; }
        const i = y * w + x; sr += R[i]; sg += G[i]; sb += B[i];
      }
      pixels.set([sr / n, sg / n, sb / n], (r * N + c) * 3);
      cible16[r * N + c] = moyenne(IT, xa, ya, xb, yb);
    }
    const covF = couverture(best.bx, best.by, best.sx, best.sy);
    let graves = 0;
    if (allumer === 'objet') for (let i = 0; i < N * N; i++) if (covF[i] >= 0.5 && !grille[i]) graves++;
    if (o.inverser) { grille = copie(grille); for (let i = 0; i < N * N; i++) grille[i] ^= 1; }
    return {
      grille, mode, source, photo, fondUniforme, fractionObjet, cadrage, allumer,
      fond: fond.map(Math.round), cadre: { bx: best.bx, by: best.by, sx: best.sx, sy: best.sy },
      masque, bord, detailPx, w, h, couverture: covF, details: graves,
      dominante: dominante.map(Math.round), leds: compte(grille),
      fidelite: Math.max(0, 1 - Math.sqrt(res.erreur)), pixels, cible: cible16, candidats: candidats.length,
    };
  }

  // recherche du calage le plus net (LED franchement allumees ou eteintes)
  let meilleur = { bx: cx - 8 * csx, by: cy - 8 * csy, sx: csx, sy: csy, score: Infinity };
  if (!pleinCadre) {
    const decal = o.alignement ? [-0.4, -0.2, 0, 0.2, 0.4] : [0];
    const echelles = o.alignement ? [0.94, 1, 1.06] : [1];
    for (const k of echelles) for (const dy of decal) for (const dx of decal) {
      const sx = csx * k, sy = csy * k;
      const bx = cx - 8 * sx + dx * sx, by = cy - 8 * sy + dy * sy;
      // l'objet doit rester dans l'ecran
      if (x0 < bx - 0.01 || y0 < by - 0.01 || x1 > bx + N * sx + 0.01 || y1 > by + N * sy + 0.01) continue;
      const cov = couverture(bx, by, sx, sy);
      let s = 0; for (let i = 0; i < N * N; i++) s += Math.min(cov[i], 1 - cov[i]);
      s += Math.abs(1 - k) * 4 + (Math.abs(dx) + Math.abs(dy)) * 0.5;
      if (s < meilleur.score) meilleur = { bx, by, sx, sy, score: s };
    }
  } else {   // photo : image entiere, contenue dans l'ecran
    const s = Math.max(w, h) / N;
    meilleur = { bx: w / 2 - 8 * s, by: h / 2 - 8 * s, sx: s, sy: s };
  }
  const { bx, by, sx, sy } = meilleur;

  /* --- 5. mesures par LED --- */
  const cov = couverture(bx, by, sx, sy);
  const detCov = new Float32Array(N * N), lum = new Float32Array(N * N), fin = new Uint8Array(N * N), detFin = new Uint8Array(N * N);
  const kInt = 0.35 * Math.min(sx, sy);
  const lumFond = 0.299 * fond[0] + 0.587 * fond[1] + 0.114 * fond[2];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const [xa, ya, xb, yb] = rectCellule(bx, by, sx, sy, r, c);
    let nd = 0, ls = 0, n = 0, mx0 = 1e9, mx1 = -1, my0 = 1e9, my1 = -1, dx0 = 1e9, dx1 = -1, dy0 = 1e9, dy1 = -1;
    for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) {
      n++;
      if (x < 0 || y < 0 || x >= w || y >= h) { ls += photo ? 0 : lumFond; continue; }
      const i = y * w + x; ls += gris[i];
      if (formeEp[i]) { if (x < mx0) mx0 = x; if (x > mx1) mx1 = x; if (y < my0) my0 = y; if (y > my1) my1 = y; }
      if (detailPx[i] && dist[i] > kInt) {
        nd++; if (x < dx0) dx0 = x; if (x > dx1) dx1 = x; if (y < dy0) dy0 = y; if (y > dy1) dy1 = y;
      }
    }
    detCov[r * N + c] = nd / n; lum[r * N + c] = ls / n;
    if (mx1 >= 0 && ((mx1 - mx0 + 1) >= 0.7 * sx || (my1 - my0 + 1) >= 0.7 * sy)) fin[r * N + c] = 1;
    if (dx1 >= 0 && ((dx1 - dx0 + 1) >= 0.7 * sx || (dy1 - dy0 + 1) >= 0.7 * sy)) detFin[r * N + c] = 1;
  }

  /* --- 6. construction de la grille --- */
  const tRemp = o.remplissage / 100, seuilDetail = 0.5 - 0.35 * o.detail / 100;
  const sil = vide();
  for (let i = 0; i < N * N; i++)
    sil[i] = (cov[i] >= tRemp || (o.traitsFins && fin[i] && cov[i] >= 0.12)) ? 1 : 0;
  const on = (g, r, c) => r >= 0 && c >= 0 && r < N && c < N && g[r * N + c];
  const interieur = (g, r, c) => on(g, r - 1, c) && on(g, r + 1, c) && on(g, r, c - 1) && on(g, r, c + 1);
  let grille = vide();
  const detailsTrouves = [];
  if (mode === 'lumiere') {
    const s = otsu(lum, 256) * Math.pow(2, -o.sensibilite / 200) * Math.pow(2, (o.remplissage - 50) / 100);   // plus épais : seuil plus bas
    for (let i = 0; i < N * N; i++) grille[i] = lum[i] > s ? 1 : 0;
  } else if (mode === 'trame') {
    const v = Array.from(lum), lo = percentile(v, 0.02), hi = percentile(v, 0.98);
    const e = v.map(x => (x - lo) / Math.max(1, hi - lo) + (50 - o.remplissage) / 100);   // plus épais : plus clair
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const i = r * N + c, nv = e[i] >= 0.5 ? 1 : 0, err = e[i] - nv; grille[i] = nv;
      if (c + 1 < N) e[i + 1] += err * 7 / 16;
      if (r + 1 < N) { if (c > 0) e[i + N - 1] += err * 3 / 16; e[i + N] += err * 5 / 16; if (c + 1 < N) e[i + N + 1] += err / 16; }
    }
  } else {
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++)
      if (sil[r * N + c] && interieur(sil, r, c) && (detCov[r * N + c] >= seuilDetail || (o.traitsFins && detFin[r * N + c] && detCov[r * N + c] >= 0.1)))
        detailsTrouves.push(r * N + c);
    if (mode === 'silhouette') grille = copie(sil);
    else if (mode === 'contour') {
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++)
        if (sil[r * N + c] && !interieur(sil, r, c)) grille[r * N + c] = 1;
      for (const i of detailsTrouves) grille[i] = 1;
    } else {   // details : silhouette gravee par les contours interieurs
      grille = copie(sil);
      const interieurs = [];
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (sil[r * N + c] && interieur(sil, r, c)) interieurs.push(r * N + c);
      const max = Math.floor(interieurs.length * 0.45);
      detailsTrouves.sort((a, b) => detCov[b] - detCov[a]);
      for (const i of detailsTrouves.slice(0, max)) grille[i] = 0;
    }
    if (o.nettoyer) {
      const g2 = copie(grille);
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        if (!grille[r * N + c]) continue;
        let v = 0;
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if ((dr || dc) && on(grille, r + dr, c + dc)) v++;
        if (!v && cov[r * N + c] < 0.6) g2[r * N + c] = 0;
      }
      grille = g2;
    }
  }
  if (o.inverser) for (let i = 0; i < N * N; i++) grille[i] ^= 1;

  return {
    grille, mode, source, photo, fondUniforme, fractionObjet,
    fond: fond.map(Math.round), cadre: { bx, by, sx, sy },
    masque, bord, detailPx, w, h, couverture: cov, details: detailsTrouves.length,
    dominante: dominante.map(Math.round),
    leds: compte(grille),
  };
}

/* ------------------------------------------------------------------ */
/* Effets : un visuel 16×16 -> une suite d'images                      */
/* ------------------------------------------------------------------ */
/* Vocabulaire (docs/vision_appli.md) : une IMAGE dure 64 ms ; une ÉTAPE est une grille tenue
 * pendant un certain nombre d'images ; un EFFET transforme un visuel en une suite d'images
 * dont on choisit la durée (en images). */
const etape = (grille, images = 1) => ({ grille, images });
function deplier(etapes) {                       // étapes -> liste d'images
  const out = [];
  for (const e of etapes) for (let k = 0; k < e.images; k++) out.push(e.grille);
  return out;
}
/* Ramène une suite d'étapes à exactement n images, dans l'ordre et en gardant les proportions.
 * La première et la dernière image sont toujours conservées. */
function reechantillonner(etapes, n) {
  const suite = deplier(etapes), T = suite.length;
  if (!T) return Array.from({ length: n }, vide);
  if (n === 1) return [suite[T - 1]];
  return Array.from({ length: n }, (_, k) => suite[Math.round(k * (T - 1) / (n - 1))]);
}

function contourDe(g) {
  const c = vide();
  for (let r = 0; r < N; r++) for (let k = 0; k < N; k++) {
    if (!g[r * N + k]) continue;
    const ext = [[r - 1, k], [r + 1, k], [r, k - 1], [r, k + 1]].some(([a, b]) => a < 0 || b < 0 || a >= N || b >= N || !g[a * N + b]);
    if (ext) c[r * N + k] = 1;
  }
  return c;
}
function ordreTrace(points) {                   // chemin glouton au plus proche
  const reste = points.slice(); const ordre = [];
  reste.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let cur = reste.shift(); if (!cur) return ordre; ordre.push(cur);
  while (reste.length) {
    let bi = 0, bd = Infinity;
    for (let i = 0; i < reste.length; i++) {
      const d = Math.max(Math.abs(reste[i][0] - cur[0]), Math.abs(reste[i][1] - cur[1])) * 10 + Math.hypot(reste[i][0] - cur[0], reste[i][1] - cur[1]);
      if (d < bd) { bd = d; bi = i; }
    }
    cur = reste.splice(bi, 1)[0]; ordre.push(cur);
  }
  return ordre;
}
/* Ordre de croissance : distance geodesique (en restant sur les LED allumees)
   depuis la LED la plus proche du centre ; chaque morceau separe demarre a
   sa distance au centre. Rend une valeur par LED allumee (-1 si eteinte). */
function distancesCroissance(g) {
  const pts = []; for (let i = 0; i < N * N; i++) if (g[i]) pts.push(i);
  const d = new Float32Array(N * N).fill(-1);
  if (!pts.length) return d;
  let cr = 0, ck = 0; for (const i of pts) { cr += (i / N | 0); ck += i % N; }
  cr /= pts.length; ck /= pts.length;
  const dist = new Float32Array(N * N).fill(Infinity), fait = new Uint8Array(N * N);
  for (const i of pts) dist[i] = Math.hypot((i / N | 0) - cr, i % N - ck) * 1.5;
  for (let n = 0; n < pts.length; n++) {
    let b = -1; for (const i of pts) if (!fait[i] && (b < 0 || dist[i] < dist[b])) b = i;
    fait[b] = 1; d[b] = dist[b];
    const r = b / N | 0, k = b % N;
    for (let dr = -1; dr <= 1; dr++) for (let dk = -1; dk <= 1; dk++) {
      const a = r + dr, c = k + dk; if ((!dr && !dk) || a < 0 || c < 0 || a >= N || c >= N) continue;
      const j = a * N + c; if (!g[j] || fait[j]) continue;
      const v = dist[b] + (dr && dk ? 1.414 : 1); if (v < dist[j]) dist[j] = v;
    }
  }
  return d;
}
/* Croissance depuis le centre, en suivant les traits du motif (au plus 12 étapes). */
function etapesCroissance(g) {
  const d = distancesCroissance(g), out = [];
  let dmin = Infinity, dmax = 0;
  for (let i = 0; i < N * N; i++) if (d[i] >= 0) { dmin = Math.min(dmin, d[i]); dmax = Math.max(dmax, d[i]); }
  if (dmin === Infinity) return [etape(vide())];
  const etendue = dmax - dmin, nb = Math.max(1, Math.min(12, Math.ceil(etendue) + 1));
  let prec = null;
  for (let s = 0; s < nb; s++) {
    const f = vide(), lim = dmin + etendue * s / Math.max(1, nb - 1) + 1e-6;
    for (let i = 0; i < N * N; i++) if (d[i] >= 0 && d[i] <= lim) f[i] = 1;
    if (prec && egal(f, prec)) { out[out.length - 1].images++; continue; }
    out.push(etape(f)); prec = f;
  }
  return out;
}
/* Remplissage du motif de bas en haut, à partir de la grille de départ. */
function etapesRemplissage(g, depart) {
  const out = [], cur = copie(depart);
  for (let r = N - 1; r >= 0; r--) {
    let change = false;
    for (let k = 0; k < N; k++) if (g[r * N + k] && !cur[r * N + k]) { cur[r * N + k] = 1; change = true; }
    if (change) out.push(etape(copie(cur)));
  }
  return out;
}

/* Étapes « naturelles » de chaque effet ; imagesEffet les ramène à la durée choisie. */
function etapesEffet(g, effet) {
  const pts = []; for (let r = 0; r < N; r++) for (let k = 0; k < N; k++) if (g[r * N + k]) pts.push([r, k]);
  const tenir = n => etape(copie(g), n);
  switch (effet) {
    case 'fixe': return [tenir(1)];
    case 'apparition': return etapesCroissance(g);
    case 'disparition': return [...etapesCroissance(g).reverse(), etape(vide())];
    case 'trace': {
      const cur = vide(), out = [];
      for (const [r, k] of ordreTrace(pts)) { cur[r * N + k] = 1; out.push(etape(copie(cur))); }
      return out.length ? out : [etape(vide())];
    }
    case 'construction': {      // scénario de la croix d'origine : croissance, tenue, 3 clignotements, contour, remplissage
      const out = etapesCroissance(g).map(e => etape(e.grille, 2 * e.images));
      out.push(tenir(12));
      for (let i = 0; i < 3; i++) out.push(etape(vide(), 3), tenir(3));
      const ct = contourDe(g);
      out.push(etape(ct, 8), ...etapesRemplissage(g, ct), tenir(8));
      return out;
    }
    case 'contour': {
      const ct = contourDe(g), ordre = ordreTrace(pts.filter(([r, k]) => ct[r * N + k]));
      const pas = Math.max(1, Math.ceil(ordre.length / 32)), cur = vide(), out = [];
      ordre.forEach(([r, k], i) => { cur[r * N + k] = 1; if ((i + 1) % pas === 0 || i === ordre.length - 1) out.push(etape(copie(cur))); });
      out.push(etape(copie(cur), 6), ...etapesRemplissage(g, cur), tenir(16));
      return out;
    }
    case 'balayage': {
      const out = [];
      for (let r = 0; r < N; r++) { const f = vide(); for (let i = 0; i < (r + 1) * N; i++) f[i] = g[i]; out.push(etape(f)); }
      return [...out, tenir(16)];
    }
    case 'eclosion': {
      let cr = 0, ck = 0; for (const [r, k] of pts) { cr += r; ck += k; }
      cr /= pts.length || 1; ck /= pts.length || 1;
      const d = pts.map(([r, k]) => Math.hypot(r - cr, k - ck)), dm = Math.max(1, ...d), out = [];
      for (let s = 1; s <= 12; s++) { const f = vide(); pts.forEach(([r, k], i) => { if (d[i] <= dm * s / 12) f[r * N + k] = 1; }); out.push(etape(f)); }
      return [...out, tenir(16)];
    }
    case 'defilement': {        // entre par la droite, reste, sort par la gauche
      const decale = dec => { const f = vide(); for (let r = 0; r < N; r++) for (let k = 0; k < N; k++) { const s = k - dec; if (s >= 0 && s < N) f[r * N + k] = g[r * N + s]; } return f; };
      const out = [];
      for (let dec = N; dec > 0; dec--) out.push(etape(decale(dec)));
      out.push(tenir(16));
      for (let dec = -1; dec >= -N; dec--) out.push(etape(decale(dec)));
      return out;
    }
    case 'battement': {
      const ct = contourDe(g), out = [];
      for (let i = 0; i < 4; i++) out.push(tenir(3), etape(ct, 3));
      return [...out, tenir(16)];
    }
    default: throw new Error(`Effet inconnu : ${effet}`);
  }
}
/* Clignotement × fois : 2 × fois demi-périodes égales, en commençant éteint et en finissant allumé. */
function imagesClignotement(g, n, fois) {
  const demi = 2 * fois;
  return Array.from({ length: n }, (_, k) => (Math.min(demi - 1, Math.floor(k * demi / n)) % 2 ? copie(g) : vide()));
}

/* Rotation et retournement : transformations exactes de la grille (pas de flou). */
const tournerQuart = g => { const t = vide(); for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) t[r * N + c] = g[(N - 1 - c) * N + r]; return t; };   // 90° horaire
const retournerGrille = g => { const t = vide(); for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) t[r * N + c] = g[r * N + N - 1 - c]; return t; }; // gauche-droite
/* Rotation d'un angle quelconque (degrés, sens horaire), au plus proche voisin : sans flou,
 * avec les marches et les trous qu'impose une grille de 16 × 16 LED. */
function tournerGrille(g, angle) {
  const quarts = ((Math.round(angle / 90) % 4) + 4) % 4;
  if (Math.abs(angle - Math.round(angle / 90) * 90) < 1e-9) { let t = copie(g); for (let k = 0; k < quarts; k++) t = tournerQuart(t); return t; }
  const a = -angle * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a), m = (N - 1) / 2, t = vide();
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const x = c - m, y = r - m, sc = Math.round(m + x * cos - y * sin), sr = Math.round(m + x * sin + y * cos);
    if (sr >= 0 && sc >= 0 && sr < N && sc < N) t[r * N + c] = g[sr * N + sc];
  }
  return t;
}
/* Le motif ramené à une largeur de « largeur » colonnes, centré (comme une carte vue de biais). */
function aminci(g, largeur) {
  const t = vide(), m = N / 2;
  for (let c = 0; c < N; c++) {
    const x = c + 0.5 - m;
    if (Math.abs(x) > largeur / 2) continue;
    const sc = Math.min(N - 1, Math.max(0, Math.floor(m + x * N / largeur)));
    for (let r = 0; r < N; r++) t[r * N + c] = g[r * N + sc];
  }
  return t;
}
/* Rotation : 0°, 90°, 180°, 270° (« quarts ») ou en continu, sur « tours » tours ; finit sur le motif. */
function imagesRotation(g, n, p) {
  return Array.from({ length: n }, (_, k) => {
    const f = n > 1 ? k / (n - 1) : 1;
    return p.mode === 'continu' ? tournerGrille(g, f * 360 * p.tours) : tournerGrille(g, Math.floor(f * 4 * p.tours) * 90);
  });
}
/* Retournement : le motif s'amincit jusqu'à une colonne, réapparaît inversé gauche-droite, puis
 * revient : motif, inversé, motif. La première et la dernière image sont le motif. */
function imagesRetournement(g, n) {
  const inverse = retournerGrille(g);
  return Array.from({ length: n }, (_, k) => {
    const f = n > 1 ? k / (n - 1) : 1, phase = f * 4, q = Math.min(3, Math.floor(phase)), u = phase - q;
    const largeur = Math.max(1, Math.round(q % 2 === 0 ? N - u * (N - 1) : 1 + u * (N - 1)));
    return aminci(q === 1 || q === 2 ? inverse : g, k === n - 1 ? N : largeur);
  });
}

/* ------------------------------------------------------------------ */
/* Effets C3c : quarts, dissolution, pluie, spirale, zoom, rideau,     */
/* négatif. Tous déterministes : le même motif donne toujours le même  */
/* .bin (aucun hasard réel).                                           */
/* ------------------------------------------------------------------ */
/* Un quart de l'écran = une matrice = une EPROM (zones 0 à 3 du montage). Sens horaire :
 * haut gauche (zone 0), haut droite (1), bas droite (3), bas gauche (2). */
const QUARTS_HORAIRE = [0, 1, 3, 2];
const MOITIES = [[0, 2], [1, 3], [0, 1], [2, 3]];          // gauche, droite, haut, bas
const IMAGES_PAR_QUART = 4;                                 // 4 × 64 ms = 0,26 s par quart
/* Le motif réduit aux matrices dont on donne les zones. */
function quartsDe(g, zones) {
  const t = vide();
  for (const z of zones) {
    const m = MATRICES[z];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const i = (m.ligne0 + r) * N + m.colonne0 + c; t[i] = g[i]; }
  }
  return t;
}
/* Quarts. Cumulatif : depuis le noir, les quarts s'ajoutent dans le sens horaire, puis le motif
 * entier est tenu (en sortie, joué à l'envers, il finit éteint).
 * Tourniquet : un seul quart allumé à la fois, sens horaire, en boucle. Moitiés : gauche, droite,
 * haut, bas, en boucle. */
function imagesQuarts(g, n, p) {
  if (p.mode === 'cumulatif')
    return reechantillonner([etape(vide(), 1), ...[1, 2, 3].map(k => etape(quartsDe(g, QUARTS_HORAIRE.slice(0, k)), 3)), etape(copie(g), 7)], n);
  const suite = p.mode === 'moities' ? MOITIES : QUARTS_HORAIRE.map(z => [z]);
  return Array.from({ length: n }, (_, k) => quartsDe(g, suite[Math.floor(k / IMAGES_PAR_QUART) % suite.length]));
}
/* Générateur pseudo-aléatoire (mulberry32) à graine FIXE : même suite à chaque appel. */
function aleatoire(graine) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let x = a; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
const GRAINE = 20261214;
const allumees = g => { const l = []; for (let i = 0; i < N * N; i++) if (g[i]) l.push(i); return l; };
/* n images qui allument les LED du motif dans l'ordre donné : l'image k montre les
 * ⌈(k+1) × L / n⌉ premières. Tant que n ≤ L (nombre de LED), chaque image en allume au moins
 * une de plus ; la dernière est le motif entier. */
function imagesDansLOrdre(ordre, n) {
  const L = ordre.length;
  return Array.from({ length: n }, (_, k) => {
    const f = vide(), nb = Math.ceil((k + 1) * L / n);
    for (let j = 0; j < nb; j++) f[ordre[j]] = 1;
    return f;
  });
}
/* Dissolution : les LED du motif, mélangées (Fisher-Yates) avec la graine fixe. */
function ordreDissolution(g) {
  const l = allumees(g), h = aleatoire(GRAINE);
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(h() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  return l;
}
/* Spirale : les 256 positions, du bord vers le centre, dans le sens horaire depuis le coin haut
 * gauche ; on ne garde que les LED allumées du motif (les éteintes sont sautées). */
function ordreSpirale(g, sens) {
  const ordre = [];
  let haut = 0, bas = N - 1, gauche = 0, droite = N - 1;
  while (haut <= bas && gauche <= droite) {
    for (let c = gauche; c <= droite; c++) ordre.push(haut * N + c);
    for (let r = haut + 1; r <= bas; r++) ordre.push(r * N + droite);
    if (haut < bas) for (let c = droite - 1; c >= gauche; c--) ordre.push(bas * N + c);
    if (gauche < droite) for (let r = bas - 1; r > haut; r--) ordre.push(r * N + gauche);
    haut++; bas--; gauche++; droite--;
  }
  const l = ordre.filter(i => g[i]);
  return sens === 'dehors' ? l.reverse() : l;
}
/* Pluie : chaque LED allumée tombe du haut de l'écran jusqu'à sa place, une ligne par image.
 * Les LED du bas partent les premières (2 images d'écart par ligne, plus un petit décalage
 * pseudo-aléatoire à graine fixe). La 1re étape est noire, la dernière est le motif. */
function etapesPluie(g) {
  const h = aleatoire(GRAINE), gouttes = allumees(g).map(i => ({ r: i / N | 0, c: i % N, t0: 2 * (N - 1 - (i / N | 0)) + Math.floor(h() * 3) }));
  const fin = Math.max(0, ...gouttes.map(d => d.t0 + d.r)), out = [etape(vide())];
  for (let t = 0; t <= fin; t++) {
    const f = vide();
    for (const d of gouttes) if (t >= d.t0) f[Math.min(d.r, t - d.t0) * N + d.c] = 1;
    out.push(etape(f));
  }
  return out;
}
const retournerHautBas = g => { const t = vide(); for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) t[r * N + c] = g[(N - 1 - r) * N + c]; return t; };
/* Pluie en sortie : les LED tombent de leur place jusqu'en bas de l'écran (la pluie d'entrée
 * du motif retourné haut-bas, jouée à l'envers, puis retournée). Finit éteinte. */
const sortiePluie = (g, n) => reechantillonner(etapesPluie(retournerHautBas(g)), n).reverse().map(retournerHautBas);
/* Zoom : le motif grandit depuis le centre, mis à l'échelle au plus proche (12 tailles).
 * La moitié gauche (ou haute) est calculée en miroir de l'autre : un motif symétrique le reste. */
function sourceZoom(i, s) {
  const x = N / 2 + Math.abs(i + 0.5 - N / 2) / s, j = Math.floor(x);   // côté droit (ou bas)
  return j >= N ? -1 : i >= N / 2 ? j : N - 1 - j;
}
function etapesZoom(g) {
  const out = [etape(vide())];
  for (let k = 1; k <= 12; k++) {
    const s = k / 12, f = vide();
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const sr = sourceZoom(r, s), sc = sourceZoom(c, s);
      if (sr >= 0 && sc >= 0) f[r * N + c] = g[sr * N + sc];
    }
    out.push(etape(f));
  }
  return out;
}
/* Rideau : le motif se découvre depuis les deux colonnes centrales (7 et 8) vers les bords. */
function etapesRideau(g) {
  const out = [];
  for (let w = 0; w <= N / 2; w++) {
    const f = vide();
    for (let r = 0; r < N; r++) for (let c = N / 2 - w; c < N / 2 + w; c++) f[r * N + c] = g[r * N + c];
    out.push(etape(f));
  }
  return out;
}
/* Négatif : 8 demi-périodes égales, négatif puis motif ; finit sur le motif. */
function imagesNegatif(g, n) {
  const neg = vide(); for (let i = 0; i < N * N; i++) neg[i] = g[i] ? 0 : 1;
  return Array.from({ length: n }, (_, k) => (Math.min(7, Math.floor(k * 8 / n)) % 2 ? copie(g) : copie(neg)));
}

/* ------------------------------------------------------------------ */
/* Effets C4a : saut, rassemblement, défilement en boucle, carte à     */
/* deux faces (sortie « Retourner vers… »)                             */
/* ------------------------------------------------------------------ */
/* Le motif à l'échelle s (1 = taille réelle, 0,5 = moitié), centré sur (cy, cx), au plus proche
 * voisin (sans flou). Chaque moitié est calculée en miroir de l'autre autour du centre : un motif
 * symétrique le reste. À la moitié, une LED sur deux est gardée, celle qui est du côté du centre :
 * le contour de la croix (colonnes 5 et 10) est conservé. */
function sourceEchelle(p, centre, s) {
  const d = p + 0.5 - centre, j = Math.floor(N / 2 + Math.abs(d) / s - 0.25);
  if (j >= N) return -1;
  return d >= 0 ? j : N - 1 - j;
}
function placer(g, s, cy, cx) {
  const t = vide();
  for (let r = 0; r < N; r++) {
    const sr = sourceEchelle(r, cy, s); if (sr < 0) continue;
    for (let c = 0; c < N; c++) { const sc = sourceEchelle(c, cx, s); if (sc >= 0 && g[sr * N + sc]) t[r * N + c] = 1; }
  }
  return t;
}
/* Saut : le motif réduit de moitié apparaît au centre, puis dans chaque coin (chaque coin est une
 * matrice), dans le sens horaire, revient au centre, puis reprend sa taille. La 1re étape est noire :
 * en sortie, jouée à l'envers, l'effet finit éteint. */
const PLACES_SAUT = [[8, 8], [4, 4], [4, 12], [12, 12], [12, 4], [8, 8]];
const etapesSaut = g => [etape(vide()), ...PLACES_SAUT.map(([cy, cx]) => etape(placer(g, 0.5, cy, cx), 4)), etape(copie(g), 6)];
/* Rassemblement : quatre copies réduites de moitié, une au centre de chaque matrice, glissent vers
 * le centre de l'écran en grandissant, et se superposent en un seul motif : la dernière image est le
 * motif entier. 1re étape noire (en sortie, le motif se divise en quatre puis s'éteint). */
const CENTRES_MATRICES = [[4, 4], [4, 12], [12, 4], [12, 12]];
function etapesRassemblement(g) {
  const out = [etape(vide())];
  for (let k = 0; k <= 12; k++) {
    const t = k / 12, s = 0.5 + 0.5 * t, f = vide();
    for (const [cy, cx] of CENTRES_MATRICES) {
      const copieK = placer(g, s, cy + (8 - cy) * t, cx + (8 - cx) * t);
      for (let i = 0; i < N * N; i++) f[i] |= copieK[i];
    }
    out.push(etape(f, k === 0 ? 4 : k === 12 ? 6 : 1));
  }
  return out;
}
/* Défilement en boucle : le motif glisse vers la gauche d'une colonne toutes les 2 images ; ce qui
 * sort à gauche rentre à droite (un motif qui se raccorde à lui-même, comme l'électrocardiogramme,
 * défile sans coupure). 32 images = un tour ; un multiple de 32 finit sur le motif. */
const IMAGES_PAR_COLONNE_BOUCLE = 2;
function imagesDefilementBoucle(g, n) {
  return Array.from({ length: n }, (_, k) => {
    const dec = Math.floor(k / IMAGES_PAR_COLONNE_BOUCLE) % N, f = vide();
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) f[r * N + c] = g[r * N + (c + dec) % N];
    return f;
  });
}

/* Carte à deux faces. Le recto (le motif de la scène) s'amincit jusqu'à une colonne (ou une ligne,
 * en vertical), puis le VERSO (un autre visuel) s'élargit à sa place : la dernière image est le verso
 * entier. Verso : { nom, grille } (pictogramme, visuel, émoji : grille en hexadécimal) ou
 * { nom, texte, police } (un texte court). Un texte plus large que l'écran est refusé, sauf avec
 * « puis défiler » : la carte se retourne sur le début du texte, qui défile ensuite vers la gauche
 * jusqu'à sortir de l'écran. Cette partie a une durée fixe (celle du texte) : rien ne la réduit. */
const transposer = g => { const t = vide(); for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) t[c * N + r] = g[r * N + c]; return t; };
/* La carte vue de biais, ramenée à « largeur » colonnes et centrée : chaque colonne allumée montre la
 * colonne du motif qui tombe au milieu de la partie de carte qu'elle couvre (au plus proche). Même à
 * une colonne, la carte montre son milieu, pas ses bords. */
function amincirCarte(g, largeur) {
  const t = vide(), m = N / 2, h = largeur / 2;
  for (let c = 0; c < N; c++) {
    const a = Math.max(c - m, -h), b = Math.min(c + 1 - m, h);
    if (b - a < 0.5) continue;
    const sc = Math.min(N - 1, Math.max(0, Math.floor(m + (a + b) / 2 * N / largeur)));
    for (let r = 0; r < N; r++) t[r * N + c] = g[r * N + sc];
  }
  return t;
}
const amincirVertical = (g, hauteur) => transposer(amincirCarte(transposer(g), hauteur));
function normaliserVerso(v) {
  if (!v || typeof v !== 'object') return null;
  if (typeof v.texte === 'string' && v.texte.trim()) return { nom: String(v.nom || `Texte « ${v.texte.trim()} »`), texte: v.texte.trim(), police: POLICES[v.police] ? v.police : 'petit' };
  if (typeof v.grille === 'string' && /^[0-9a-f]{64}$/i.test(v.grille)) return { nom: String(v.nom || 'Verso'), grille: v.grille.toLowerCase() };
  return null;
}
/* Colonnes d'un verso texte, et s'il tient dans les 16 colonnes de l'écran. */
function colonnesVerso(verso) {
  const { cols } = colonnesTexte(elementsTexte(verso.texte).elements, verso.police);
  return { cols, tient: cols.length <= N };
}
/* Explication du refus, ou null si le verso est utilisable tel quel. */
function refusVerso(p) {
  const v = p && p.verso;
  if (!v) return 'Choisissez le visuel du verso.';
  if (!v.texte) return null;
  const { cols, tient } = colonnesVerso(v);
  if (!cols.length) return 'Le texte du verso ne contient aucun caractère affichable.';
  if (tient || p.defiler) return null;
  return `« ${v.texte} » fait ${cols.length} colonnes en police ${POLICES[v.police].toLowerCase()} : l'écran n'en a que ${N}. `
    + 'Cochez « puis défiler » pour que la carte se retourne sur le début du texte, qui défile ensuite, ou raccourcissez le texte (2 lettres au plus).';
}
/* La grille du verso telle qu'elle apparaît à la fin du retournement. */
function grilleVerso(p) {
  const v = p && p.verso;
  if (!v) return vide();
  if (v.grille) return depuisHex(v.grille);
  const { cols, tient } = colonnesVerso(v);
  return tient ? grilleCentree(cols) : grilleDepuisColonnes(cols, 0);   // trop large : le début du texte
}
const defileVerso = p => !!(p && p.defiler && p.verso && p.verso.texte && !colonnesVerso(p.verso).tient);
/* Images du défilement qui suit le retournement (0 sans « puis défiler »). */
function imagesDefilementVerso(p) {
  if (!defileVerso(p)) return [];
  const { cols } = colonnesVerso(p.verso), v = VITESSES_TEXTE[p.vitesse] || VITESSES_TEXTE.normale;
  const bande = [...cols, ...Array.from({ length: N }, () => new Uint8Array(N))], out = [];
  for (let d = 1; d <= cols.length; d++) { const g = grilleDepuisColonnes(bande, d); for (let k = 0; k < v.parColonne; k++) out.push(g); }
  return out;
}
const MINIMUM_RETOURNEMENT = 8;
function imagesRetournerVers(g, n, p) {
  const defil = imagesDefilementVerso(p), nf = Math.max(2, n - defil.length), verso = grilleVerso(p);
  const amincir = p.sens === 'vertical' ? amincirVertical : amincirCarte, out = [];
  for (let k = 0; k < nf; k++) {
    const f = k / (nf - 1), largeur = f < 0.5 ? Math.round(N - (f / 0.5) * (N - 1)) : Math.round(1 + ((f - 0.5) / 0.5) * (N - 1));
    out.push(k === 0 ? copie(g) : k === nf - 1 ? copie(verso) : amincir(f < 0.5 ? g : verso, Math.max(1, Math.min(N - 2, largeur))));   // au plus 14 : déjà de biais
  }
  return out.concat(defil).slice(0, Math.max(n, 1));
}
/* Le visuel du verso, pour « Continuer sur le verso » (la scène suivante commence sur lui). */
const visuelVerso = p => visuelMotif(grilleVerso(p), (p.verso && p.verso.nom) || 'Verso');

/* ------------------------------------------------------------------ */
/* Effets C6 : feu d'artifice, tourbillon, métamorphose, baguette,     */
/* averse, remplissage, électrocardiogramme, ADN, explosion,           */
/* scintillement. Chaque LED allumée du motif est traitée comme un     */
/* point qui se déplace. Les tirages viennent du générateur à graine   */
/* fixe : le même motif donne toujours le même .bin.                   */
/* ------------------------------------------------------------------ */
const CENTRE = (N - 1) / 2;
const adoucir = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));      // départ et arrivée en douceur
const entre = (a, b, t) => a + (b - a) * t;
const avancement = (t, debut, fin) => Math.max(0, Math.min(1, (t - debut) / (fin - debut)));
const poser = (f, r, c, v = 1) => { r = Math.round(r); c = Math.round(c); if (r >= 0 && c >= 0 && r < N && c < N) f[r * N + c] = v; };
/* Centre de gravité des LED allumées (le centre de l'écran si le motif est vide). */
function centreMotif(g) {
  const l = allumees(g);
  if (!l.length) return { r: CENTRE, c: CENTRE };
  return { r: l.reduce((s, i) => s + (i / N | 0), 0) / l.length, c: l.reduce((s, i) => s + i % N, 0) / l.length };
}
/* n images dessinées une à une : dessiner(f, t, k) remplit la grille f, t va de 0 à 1, k est le numéro
 * de l'image. La dernière image est toujours « fin », exactement. */
function imagesDessinees(n, fin, dessiner) {
  return Array.from({ length: n }, (_, k) => {
    if (k === n - 1) return copie(fin);
    const f = vide(); dessiner(f, k / (n - 1), k);
    return f;
  });
}

/* Feu d'artifice : une fusée monte, éclate en 12 rayons, et les étincelles retombent une à une, chacune
 * à la place d'une LED du motif. */
function imagesFeuArtifice(g, n) {
  const h = aleatoire(GRAINE), haut = 4.5;
  const etincelles = allumees(g).map(i => {
    const r = i / N | 0, c = i % N, angle = h() * 2 * Math.PI, rayon = 2 + h() * 6;
    return { r, c, r0: Math.min(r, haut + rayon * Math.sin(angle) * 0.8), c0: CENTRE + rayon * Math.cos(angle), depart: 0.36 + 0.34 * h() };
  });
  return imagesDessinees(n, g, (f, t, k) => {
    if (t < 0.2) {                                 // la fusée, et sa traînée qui scintille
      const u = avancement(t, 0, 0.2), r = entre(N, haut, 1 - (1 - u) * (1 - u));
      for (const c of [7, 8]) poser(f, r, c);
      for (let q = 1; q < 5; q++) if ((q + k) % 2) poser(f, r + q, 7 + (q + k >> 1) % 2);
      return;
    }
    const u = avancement(t, 0.2, 0.46);
    if (u < 1) {                                   // l'éclatement : 12 rayons qui s'allongent puis pâlissent
      const rayon = 9 * (1 - (1 - u) * (1 - u));
      for (let q = 0; q < 12; q++) {
        const a = q * Math.PI / 6, traine = u < 0.7 ? 3 : 1;
        for (let d = 0; d < traine; d++) if (u < 0.7 || (q + k) % 2) poser(f, haut + (rayon - d) * Math.sin(a) + 2 * u * u, CENTRE + (rayon - d) * Math.cos(a));
      }
    }
    for (const e of etincelles) {                  // la retombée : de plus en plus vite, comme une chute
      const v = avancement(t, e.depart, e.depart + 0.24);
      if (v > 0) poser(f, entre(e.r0, e.r, v * v), entre(e.c0, e.c, adoucir(v)));
    }
  });
}
/* Tourbillon : les LED arrivent de l'extérieur de l'écran en tournant, en deux bras, et se rangent. */
function imagesTourbillon(g, n) {
  const points = allumees(g).map(i => {
    const y = (i / N | 0) - CENTRE, x = i % N - CENTRE, angle = Math.atan2(y, x);
    const bras = ((angle / Math.PI) % 1 + 1) % 1, rayon = Math.hypot(x, y);
    return { angle, rayon, depart: -0.04 + 0.36 * bras + 0.1 * rayon / 11 };
  });
  return imagesDessinees(n, g, (f, t) => {
    for (const p of points) {
      const v = avancement(t, p.depart, p.depart + 0.5);
      if (v <= 0) continue;
      const reste = (1 - v) ** 1.6, rayon = p.rayon + reste * (10.5 - p.rayon), a = p.angle - reste * 2 * Math.PI;
      poser(f, CENTRE + rayon * Math.sin(a), CENTRE + rayon * Math.cos(a));
    }
  });
}

/* Métamorphose : les points d'un dessin glissent jusqu'à la place de ceux d'un autre. Une LED allumée
 * dans les deux dessins ne bouge pas. Les autres sont associées par paires, les plus proches d'abord ;
 * si les nombres diffèrent, un point se dédouble ou deux points se rejoignent. */
function trajets(depart, arrivee) {
  const A = allumees(depart), B = allumees(arrivee);
  if (!A.length || !B.length) {                    // un dessin vide : tout part du centre, ou y retourne
    const m = Math.round(CENTRE) * N + Math.round(CENTRE);
    return (A.length ? A.map(a => [a, m]) : B.map(b => [m, b]));
  }
  const d2 = (a, b) => ((a / N | 0) - (b / N | 0)) ** 2 + (a % N - b % N) ** 2;
  const communs = A.filter(a => arrivee[a]), paires = communs.map(a => [a, a]);
  const resteA = new Set(A.filter(a => !arrivee[a])), resteB = new Set(B.filter(b => !depart[b])), liste = [];
  for (const a of resteA) for (const b of resteB) liste.push([d2(a, b), a, b]);
  liste.sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]);
  for (const [, a, b] of liste) if (resteA.has(a) && resteB.has(b)) { paires.push([a, b]); resteA.delete(a); resteB.delete(b); }
  const proche = (x, l) => l.reduce((m, y) => (d2(x, y) < d2(x, m) ? y : m), l[0]);
  for (const a of resteA) paires.push([a, proche(a, B)]);
  for (const b of resteB) paires.push([proche(b, A), b]);
  return paires;
}
/* Dessine l'avancement t (0 à 1) d'une métamorphose ; les points partent l'un après l'autre. */
function dessinerTrajets(f, paires, t) {
  const L = paires.filter(([a, b]) => a !== b).length;
  let i = 0;
  paires.forEach(([a, b]) => {
    if (a === b) { f[a] = 1; return; }
    const v = adoucir(avancement(t, 0.5 * i / L, 0.5 * i / L + 0.5)); i++;
    poser(f, entre(a / N | 0, b / N | 0, v), entre(a % N, b % N, v));
  });
}
const ordonnerTrajets = paires => { const h = aleatoire(GRAINE); return paires.map(p => [h(), p]).sort((x, y) => x[0] - y[0]).map(x => x[1]); };
/* L'autre dessin d'une métamorphose ou d'un cube : celui qu'on a choisi, sinon le cœur (la croix si le motif est le cœur). */
const DESSINS_METAMORPHOSE = [{ nom: 'Cœur', grille: '000000003c3c7e7effffffffffffffff7ffe3ffc1ff80ff007e003c001800000' },
  { nom: 'Croix pleine', grille: '07e007e007e007e007e0ffffffffffffffffffffffff07e007e007e007e007e0' }];
function autreDessin(p, g) {
  if (p && p.verso) return { nom: p.verso.nom, grille: grilleVerso(p) };
  const d = DESSINS_METAMORPHOSE.find(x => x.grille !== versHex(g));
  return { nom: d.nom, grille: depuisHex(d.grille) };
}
/* Le dessin sur lequel une scène s'arrête quand sa sortie mène à un autre visuel, sinon null. */
function dessinFinal(s) {
  const so = s.visuel.type === 'motif' ? s.sortie : null;
  if (so && EFFETS[so.effet].autreDessin) return autreDessin(so.parametres, s.visuel.grille);
  return so && so.effet === 'retourner' && !imagesDefilementVerso(so.parametres).length ? { nom: (so.parametres.verso && so.parametres.verso.nom) || 'Verso', grille: grilleVerso(so.parametres) } : null;
}
/* En entrée, on part de l'autre dessin et on finit sur le motif ; en sortie, c'est joué à l'envers. */
function imagesMetamorphose(g, n, p) {
  const depart = autreDessin(p, g).grille, paires = ordonnerTrajets(trajets(depart, g));
  return imagesDessinees(n, g, (f, t) => { if (t < 0.1) f.set(depart); else dessinerTrajets(f, paires, avancement(t, 0.1, 0.9)); });
}

/* Baguette magique : une étoile traverse l'écran en ondulant, sème des étincelles, et le motif apparaît
 * (ou, en sortie, disparaît) derrière elle. L'étoile et les étincelles inversent les LED : elles se
 * voient aussi sur une partie allumée. */
function imagesBaguette(g, n, efface) {
  const h = aleatoire(GRAINE), retard = Array.from({ length: N * N }, () => 2 + 4 * h());
  const x = t => entre(-3, 23, t), y = c => 8 - 4.5 * Math.cos(c / N * 1.5 * Math.PI);
  const etincelles = Array.from({ length: 2 * n }, (_, i) => {
    const k0 = Math.floor(i / 2), c0 = x(k0 / Math.max(1, n - 1)) - 1 - 2 * h();
    return { k0, c0, r0: y(c0) + 4 * h() - 2, vie: 3 + Math.floor(5 * h()), chute: 0.2 + 0.5 * h() };
  }).filter(e => e.c0 < N);
  return imagesDessinees(n, efface ? vide() : g, (f, t, k) => {
    const tete = x(t);
    for (let i = 0; i < N * N; i++) if (g[i] && (tete - i % N > retard[i]) !== !!efface) f[i] = 1;
    const brillantes = new Set(), briller = (r, c) => { r = Math.round(r); c = Math.round(c); if (r >= 0 && c >= 0 && r < N && c < N) brillantes.add(r * N + c); };
    for (const e of etincelles) { const age = k - e.k0; if (age >= 0 && age < e.vie && (age + e.vie) % 3) briller(e.r0 + age * e.chute, e.c0); }
    const r = Math.round(y(tete)), c = Math.round(tete), grande = k % 4 < 2;
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {   // l'étoile : une croix, puis une croix en biais
      const a = Math.abs(dr), b = Math.abs(dc);
      if (grande ? (a === 0 || b === 0) : (a === b && a < 2)) briller(r + dr, c + dc);
    }
    for (const i of brillantes) f[i] ^= 1;
  });
}
/* Averse : il pleut sur tout l'écran. Les gouttes qui passent à côté du motif éclaboussent en bas ;
 * les autres s'accrochent, dans le désordre, et forment le motif. Une goutte descend d'une ligne par image. */
function imagesAverse(g, n, eclabousse = true) {
  const h = aleatoire(GRAINE), ordre = ordreDissolution(g), L = ordre.length;
  const prises = ordre.map((i, j) => { const r = i / N | 0; return { r, c: i % N, arrivee: Math.max(r + 1, Math.round(entre(6, 0.86 * n, j / Math.max(1, L)))) }; });
  const libres = Array.from({ length: Math.round(0.55 * Math.max(10, n - 20)) }, () => ({ c: Math.floor(h() * N), depart: 1 + Math.floor(h() * Math.max(1, n - 21)) }));
  return imagesDessinees(n, g, (f, t, k) => {
    for (const d of libres) {
      const r = k - d.depart;
      if (r >= 0 && r < N) { poser(f, r, d.c); if (r) poser(f, r - 1, d.c); }
      else if (eclabousse && (r === N || r === N + 1)) { const e = r - N; poser(f, N - 1 - e, d.c - 1 - e); poser(f, N - 1 - e, d.c + 1 + e); }
    }
    for (const p of prises) {
      const r = k - (p.arrivee - p.r);
      if (r >= p.r) poser(f, p.r, p.c); else if (r >= 0) { poser(f, r, p.c); if (r) poser(f, r - 1, p.c); }
    }
  });
}
/* En sortie, la pluie emporte le motif : l'averse du motif retourné haut-bas, jouée à l'envers, puis retournée. */
const sortieAverse = (g, n) => imagesAverse(retournerHautBas(g), n, false).reverse().map(retournerHautBas);

/* Remplissage : un filet coule dans le motif, qui se remplit comme un flacon ; la surface ondule et des
 * bulles montent. En sortie, le motif se vide. */
function imagesRemplissage(g, n, vider) {
  const h = aleatoire(GRAINE), l = allumees(g), lignes = l.map(i => i / N | 0), centre = Math.round(centreMotif(g).c);
  const haut = Math.min(N, ...lignes), bas = Math.max(0, ...lignes);
  const bulles = Array.from({ length: 10 }, (_, i) => ({ c: Math.floor(h() * N), phase: i * 3.1 + h() * 3, vitesse: 0.35 + 0.3 * h() }));
  return imagesDessinees(n, vider ? vide() : g, (f, t, k) => {
    const u = avancement(t, vider ? 0.04 : 0.06, 0.94), niveau = entre(bas + 2, haut - 2, vider ? 1 - u : u);
    const surface = c => niveau + 1.1 * Math.sin(c * 0.75 + k * 0.6);
    for (const i of l) if ((i / N | 0) >= surface(i % N)) f[i] = 1;
    for (const b of bulles) {                      // une bulle : une LED éteinte qui monte dans le liquide
      const course = bas - haut + 8, r = bas + 2 - ((k * b.vitesse + b.phase * 2) % course);
      if (r > surface(b.c) + 1.5) poser(f, r, b.c + (Math.floor(k / 3) % 2 ? 0.4 : -0.4), 0);
    }
    if (!vider && t < 0.86) for (let r = 0; r < surface(centre) && r < N; r++) if (r <= k * 1.5 && ((r - k) % 4 + 4) % 4) f[r * N + centre] = 1;
  });
}

/* Électrocardiogramme : un tracé traverse l'écran, s'emballe au deuxième passage, et le motif apparaît
 * au troisième. En sortie, le tracé remplace le motif, puis s'efface. Une ligne par colonne : */
const BATTEMENT_LENT = [9, 9, 9, 8, 9, 9, 10, 3, 13, 9, 9, 8, 7, 8, 9, 9], BATTEMENT_RAPIDE = [9, 9, 10, 3, 13, 9, 8, 9, 9, 9, 10, 3, 13, 9, 8, 9];
function colonneTrace(f, trace, c) {               // relie la colonne à la précédente par un trait vertical
  if (c < 0 || c >= N) return;
  const a = c ? trace[c - 1] : trace[c], b = trace[c], sens = Math.sign(b - a);
  for (let r = a === b ? b : a + sens; ; r += sens) { poser(f, r, c); if (r === b) break; }
}
function imagesElectro(g, n, efface) {
  const colonneMotif = (f, c) => { for (let r = 0; r < N; r++) f[r * N + c] = g[r * N + c]; };
  const etapes = efface ? [[0.04, 0.46, 'motif', BATTEMENT_LENT], [0.46, 0.96, BATTEMENT_LENT, null]]
    : [[0, 0.3, null, BATTEMENT_LENT], [0.3, 0.54, BATTEMENT_LENT, BATTEMENT_RAPIDE], [0.54, 0.86, BATTEMENT_RAPIDE, 'motif']];
  return imagesDessinees(n, efface ? vide() : g, (f, t) => {
    const [debut, fin, avant, apres] = etapes.find(e => t < e[1]) || etapes[etapes.length - 1];
    const tete = t < debut ? -2 : Math.floor(entre(0, N + 3, avancement(t, debut, fin)));
    const trace = Array.isArray(apres) ? apres : Array.isArray(avant) ? avant : BATTEMENT_LENT;
    const montrer = (quoi, c) => { if (quoi === 'motif') colonneMotif(f, c); else if (quoi) colonneTrace(f, quoi, c); };
    for (let c = 0; c < N; c++) {
      if (c > tete + 1) montrer(avant, c);         // pas encore repassé ; une colonne éteinte devant la tête
      else if (c <= tete - 3) montrer(apres, c);
      else if (c <= tete) colonneTrace(f, trace, c);
    }
  });
}

/* ADN : une double hélice se déploie depuis le milieu et tourne, puis ses points glissent vers le motif. */
function dessinerHelice(f, phase, demiHauteur) {
  for (let r = 0; r < N; r++) {
    if (Math.abs(r - CENTRE) > demiHauteur) continue;
    const a = 5.5 * Math.sin(r * 2 * Math.PI / 15 + phase);
    if (r % 3 === 1 && Math.abs(a) > 2) for (let c = Math.ceil(CENTRE - Math.abs(a)); c <= CENTRE + Math.abs(a); c += 2) poser(f, r, c);   // un barreau
    for (const s of [-1, 1]) { poser(f, r, CENTRE + s * a); poser(f, r, CENTRE + s * (a - Math.sign(a) * (Math.abs(a) > 1 ? 1 : 0))); }
  }
}
function imagesADN(g, n) {
  const tour = t => t * 3.2 * Math.PI, fige = vide(); dessinerHelice(fige, tour(0.62), N);
  const paires = ordonnerTrajets(trajets(fige, g));
  return imagesDessinees(n, g, (f, t) => {
    if (t < 0.62) dessinerHelice(f, tour(t), entre(-0.5, 9, avancement(t, 0, 0.18)));
    else dessinerTrajets(f, paires, avancement(t, 0.62, 0.94));
  });
}

/* Explosion (sortie) : le motif tremble, puis éclate ; les morceaux partent du centre et retombent. */
function imagesExplosion(g, n) {
  const h = aleatoire(GRAINE), m = centreMotif(g);
  const morceaux = allumees(g).map(i => {
    const r = i / N | 0, c = i % N, a = Math.atan2(r - m.r, c - m.c) + (h() - 0.5) * 0.9;
    return { r, c, dr: Math.sin(a), dc: Math.cos(a), vitesse: 3 + 9 * h(), vie: 0.6 + 0.4 * h() };
  });
  return imagesDessinees(n, vide(), (f, t, k) => {
    if (k === 0) { f.set(g); return; }
    const u = avancement(t, 0.18, 1), secousse = u > 0 ? 0 : k % 2 ? 1 : -1;
    for (const p of morceaux) if (u < p.vie) {
      const d = p.vitesse * (1 - (1 - u) * (1 - u));
      poser(f, p.r + p.dr * d + 6 * u * u, p.c + p.dc * d + secousse);
    }
  });
}

/* Scintillement : un reflet (une bande éteinte, en biais) traverse le motif toutes les 2 secondes environ,
 * et de petites étoiles brillent autour. Commence et finit sur le motif. */
const FORMES_ETOILE = [[[0, 0]], [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]], [[-1, 0], [1, 0], [0, -1], [0, 1], [-2, 0], [2, 0], [0, -2], [0, 2]], [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]], [[0, 0]]];
function imagesScintillement(g, n) {
  const h = aleatoire(GRAINE), libres = [], toutes = [];
  for (let r = 1; r < N - 1; r++) for (let c = 1; c < N - 1; c++) {
    const i = r * N + c; toutes.push(i);
    if (![[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]].some(([a, b]) => g[(r + a) * N + c + b])) libres.push(i);
  }
  const places = libres.length >= 4 ? libres : toutes;
  const etoiles = Array.from({ length: Math.ceil(n / 4) }, (_, i) => ({ k0: 1 + 4 * i, place: places[Math.floor(h() * places.length)] }));
  const passages = Math.max(1, Math.round(n / 32));
  return imagesDessinees(n, g, (f, t, k) => {
    f.set(g); if (k === 0) return;
    const p = entre(-4, 24, (t * passages) % 1);
    for (let i = 0; i < N * N; i++) { const d = i % N + (N - 1 - (i / N | 0)) / 2 - p; if (d >= 0 && d < 2.5) f[i] = 0; }
    for (const e of etoiles) { const forme = FORMES_ETOILE[k - e.k0]; if (forme) for (const [a, b] of forme) { const r = (e.place / N | 0) + a, c = e.place % N + b; if (r >= 0 && c >= 0 && r < N && c < N) f[r * N + c] = g[r * N + c] ^ 1; } }
  });
}

/* ------------------------------------------------------------------ */
/* Effets 3D : cube, fil de fer, pièce, globe, hyperespace, horizon,   */
/* volets, tunnel. Une LED n'a pas de nuances : le relief vient de la  */
/* perspective et du mouvement. Repère : x vers la droite, y vers le   */
/* bas, z vers le fond ; l'écran est le plan z = 0, et l'œil est à     */
/* OEIL colonnes devant. Un point (x, y, z) se voit donc à             */
/* (x, y) × OEIL / (OEIL + z) : plus il est loin, plus il est petit.   */
/* ------------------------------------------------------------------ */
const OEIL = 24;
const recul = echelle => OEIL / echelle - OEIL;                // la distance z où un dessin paraît réduit à cette échelle
const motifEn = (g, r, c) => (r >= 0 && c >= 0 && r < N && c < N ? g[Math.floor(r) * N + Math.floor(c)] : 0);
/* Le motif posé sur un plan incliné. Pour chaque LED, on suit le rayon qui part de l'œil et traverse
 * cette LED, et on lit le point du motif qu'il touche. On en suit neuf par LED, et elle s'allume si trois
 * au moins touchent une LED allumée : un trait fin ne se perd donc pas quand le plan est loin ou de biais.
 * tourner : angle autour de l'axe vertical ; basculer : autour de l'axe horizontal ; z : distance ;
 * haut : décalage vers le bas (négatif : le haut). Sans angle ni distance, on retrouve exactement le motif. */
const RAYONS = [-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => [i / 3, j / 3]));
function projeterPlan(f, g, { tourner = 0, basculer = 0, z = 0, haut = 0 }) {
  const ct = Math.cos(tourner), st = Math.sin(tourner), cb = Math.cos(basculer), sb = Math.sin(basculer);
  const colonnes = [ct, 0, st], lignes = [sb * st, cb, -sb * ct], normale = [-st * cb, sb, ct * cb];
  const touche = (x, y) => {                                   // ce que voit le rayon qui passe par le point (x, y) de l'écran
    const pente = x * normale[0] + y * normale[1] + OEIL * normale[2];
    if (Math.abs(pente) < 1e-6) return 0;                      // il longe le plan, vu par la tranche
    const s = (haut * normale[1] + (z + OEIL) * normale[2]) / pente;
    if (s <= 0) return 0;
    const p = [x * s, y * s - haut, OEIL * s - OEIL - z], sur = axe => p[0] * axe[0] + p[1] * axe[1] + p[2] * axe[2] + N / 2;
    return motifEn(g, sur(lignes), sur(colonnes));
  };
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++)
    if (RAYONS.filter(([i, j]) => touche(c - CENTRE + j, r - CENTRE + i)).length >= 3) f[r * N + c] = 1;
}
function relier(f, r0, c0, r1, c1) {                           // un trait entre deux points
  const n = Math.max(1, Math.ceil(1.5 * Math.max(Math.abs(r1 - r0), Math.abs(c1 - c0))));
  for (let i = 0; i <= n; i++) poser(f, entre(r0, r1, i / n), entre(c0, c1, i / n));
}
/* Le motif apparaît dans un disque qui grandit ; un anneau éteint le détache de ce qui l'entoure. */
function ouvrirSur(f, g, rayon) {
  for (let i = 0; i < N * N; i++) {
    const d = Math.hypot((i / N | 0) - CENTRE, i % N - CENTRE);
    if (d < rayon) f[i] = g[i]; else if (d < rayon + 1.4) f[i] = 0;
  }
}

/* Cube : le motif et un autre dessin alternent sur les faces d'un cube qui tourne de trois quarts de
 * tour. Le cube recule pendant qu'il pivote, pour tenir dans l'écran, et ses arêtes restent éteintes.
 * L'axe étant vertical, une colonne de LED ne voit qu'une face : on cherche laquelle, puis on lit ses lignes. */
function imagesCube(g, n, p) {
  const autre = autreDessin(p, g).grille, faces = [g, autre, g, autre], R = N / 2;
  return imagesDessinees(n, g, (f, t, k) => {
    if (k === 0) { f.set(autre); return; }
    const angle = -1.5 * Math.PI * (1 - adoucir(t)), biais = Math.abs(Math.sin(2 * angle)), z = R + 5 * biais;   // z : le centre du cube
    for (let c = 0; c < N; c++) {
      const x = c - CENTRE; let vue = null;
      faces.forEach((face, i) => {
        const a = angle + i * Math.PI / 2, pente = x * Math.sin(a) - OEIL * Math.cos(a);
        if (pente >= -1e-6) return;                            // cette face nous tourne le dos
        const s = (R - (z + OEIL) * Math.cos(a)) / pente, u = x * s * Math.cos(a) + (OEIL * s - OEIL - z) * Math.sin(a) + R;
        if (s > 0 && u >= 0 && u < N && (!vue || s < vue.s)) vue = { face, s, u };
      });
      if (!vue || (biais > 0.12 && (vue.u < 0.8 || vue.u > N - 0.8))) continue;
      for (let r = 0; r < N; r++) if (motifEn(vue.face, (r - CENTRE) * vue.s + R, vue.u)) f[r * N + c] = 1;
    }
  });
}

/* Fil de fer : les arêtes d'un cube qui tourne, vu d'un peu au-dessus. On ne dessine pas les trois
 * arêtes du sommet le plus éloigné, cachées derrière le cube. Il grossit, éclate, et le motif apparaît. */
const SOMMETS_CUBE = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]);
function imagesFilDeFer(g, n) {
  const vue = 0.42;
  return imagesDessinees(n, g, (f, t, k) => {
    if (k === 0) return;
    const u = avancement(t, 0.7, 1), taille = 5 * Math.min(1, 0.15 + t / 0.12) + 11 * u, a = 0.6 + 7 * t;
    const points = SOMMETS_CUBE.map(([x, y, z]) => {
      const x1 = x * Math.cos(a) + z * Math.sin(a), z1 = z * Math.cos(a) - x * Math.sin(a);
      return { r: CENTRE + taille * (y * Math.cos(vue) - z1 * Math.sin(vue)), c: CENTRE + taille * x1, z: y * Math.sin(vue) + z1 * Math.cos(vue) };
    });
    const cache = points.reduce((m, q, i) => (q.z > points[m].z ? i : m), 0);
    for (let i = 0; i < 8; i++) for (const bit of [1, 2, 4]) {  // deux sommets voisins ne diffèrent que par un bit
      const j = i ^ bit;
      if (i < j && i !== cache && j !== cache) relier(f, points[i].r, points[i].c, points[j].r, points[j].c);
    }
    if (u > 0) ouvrirSur(f, g, 12 * u);
  });
}

/* Pièce : le motif arrive de loin en tournant trois fois sur lui-même, de plus en plus lentement, et se pose. */
const imagesPiece = (g, n) => imagesDessinees(n, g, (f, t, k) => {
  if (k === 0) return;
  const e = 1 - (1 - t) ** 2;
  projeterPlan(f, g, { tourner: 6 * Math.PI * (1 - e), z: recul(entre(0.2, 1, Math.min(1, 1.25 * e))), haut: -4 * Math.sin(Math.PI * t) * (1 - t) });
});

/* Horizon : le motif est couché au loin ; il s'approche en se redressant. */
const imagesHorizon = (g, n) => imagesDessinees(n, g, (f, t, k) => {
  if (k === 0) return;
  const e = adoucir(entre(0.12, 1, t));
  projeterPlan(f, g, { basculer: -1.25 * (1 - e), z: recul(entre(0.3, 1, e)), haut: -6 * (1 - e) });
});

/* Globe : une planète en fil de fer (un contour, l'équateur, deux méridiens qui tournent) s'ouvre sur le motif. */
function imagesGlobe(g, n) {
  return imagesDessinees(n, g, (f, t, k) => {
    if (k === 0) return;
    const u = adoucir(avancement(t, 0.68, 1)), R = CENTRE * Math.min(1, t / 0.12);
    for (let i = 0; i < 120; i++) { const a = i * Math.PI / 60; poser(f, CENTRE + R * Math.sin(a), CENTRE + R * Math.cos(a)); }
    relier(f, CENTRE, CENTRE - R, CENTRE, CENTRE + R);
    for (const depart of [0, Math.PI / 2]) {
      const x = Math.sin(9 * t + depart);                      // le méridien, vu de face, est une demi-ellipse
      for (let i = 0; i <= 40; i++) { const a = Math.PI * (i / 40 - 0.5); poser(f, CENTRE + R * Math.sin(a), CENTRE + R * Math.cos(a) * x); }
    }
    if (u > 0) ouvrirSur(f, g, 12 * u);
  });
}

/* Hyperespace : des étoiles foncent vers nous, de plus en plus vite et de plus en plus étirées, puis le
 * motif surgit du fond. */
function imagesHyperespace(g, n) {
  const h = aleatoire(GRAINE), etoiles = Array.from({ length: 46 }, () => ({ a: h() * 2 * Math.PI, ecart: 1.2 + 5 * h(), z: h() }));
  return imagesDessinees(n, g, (f, t, k) => {
    if (k === 0) return;
    const avance = 0.8 * t + 3.2 * t * t, u = avancement(t, 0.62, 1), echelle = entre(0.12, 1, u);
    if (u < 0.75) for (const e of etoiles) {
      const z = 1 - (e.z + avance) % 1;                        // 1 : au fond, 0 : sur nous
      if (z < 0.06) continue;
      const d = e.ecart / z, file = 1 + 0.12 * Math.min(3, 0.3 + 3 * t * (1 - z));
      relier(f, CENTRE + d * Math.sin(e.a), CENTRE + d * Math.cos(e.a), CENTRE + d * file * Math.sin(e.a), CENTRE + d * file * Math.cos(e.a));
    }
    if (u > 0) { ouvrirSur(f, vide(), 11 * echelle); projeterPlan(f, g, { z: recul(echelle) }); }
  });
}

/* Tunnel : des cadres carrés foncent vers nous en serpentant ; le motif est au bout. */
function imagesTunnel(g, n) {
  return imagesDessinees(n, g, (f, t, k) => {
    if (k === 0) return;
    const u = avancement(t, 0.62, 1);
    for (let i = 0; i < 4; i++) {
      const z = ((i - 5 * t) % 4 + 4) % 4 * 0.75 + 0.8, d = 6 / z;  // d : demi-côté du cadre vu à cette distance
      if (d > 8.2 || d < 2.4 || d < 9.5 * u) continue;         // déjà passé, trop petit, ou caché par le motif
      const ecart = 0.7 * (z - 0.3) * (1 - u), r = CENTRE + ecart * Math.cos(6 * t), c = CENTRE + ecart * Math.sin(8 * t);
      relier(f, r - d, c - d, r - d, c + d); relier(f, r + d, c - d, r + d, c + d);
      relier(f, r - d, c - d, r + d, c - d); relier(f, r - d, c + d, r + d, c + d);
    }
    if (u > 0) projeterPlan(f, g, { z: recul(Math.max(0.05, u)) });
  });
}

/* Volets : le motif est coupé en quatre lames verticales, qui font un tour complet l'une après l'autre. */
function imagesVolets(g, n) {
  return imagesDessinees(n, g, (f, t) => {
    for (let lame = 0; lame < 4; lame++) {
      const u = avancement(t, 0.125 * lame, 0.125 * lame + 0.62);
      if (u <= 0) continue;
      const x = Math.cos(2 * Math.PI * (1 - adoucir(u)));      // largeur apparente ; négative quand on voit le dos
      for (let c = 0; c < 4; c++) {
        const source = Math.abs(x) < 0.1 ? -1 : Math.round((c - 1.5) / x + 1.5);
        if (source >= 0 && source < 4) for (let r = 0; r < N; r++) f[r * N + 4 * lame + c] = g[r * N + 4 * lame + source];
      }
    }
  });
}

/* ------------------------------------------------------------------ */
/* Petites histoires : gélule gloutonne, briques, gélule qui s'ouvre,  */
/* comprimé effervescent, goutte, radar. Mêmes règles que les autres   */
/* effets dessinés : première image éteinte, dernière image exactement */
/* égale au motif, tirages à graine fixe.                              */
/* ------------------------------------------------------------------ */
/* Vrai si le point (y, x), mesuré depuis le centre, est dans une gélule couchée : un rectangle aux bouts ronds. */
const dansGelule = (y, x, demiHauteur, demiLongueur) => Math.hypot(y, Math.max(0, Math.abs(x) - (demiLongueur - demiHauteur))) <= demiHauteur;

/* Gélule gloutonne : elle traverse l'écran en mangeant des microbes ; devenue énorme, elle repasse dans
 * l'autre sens, et le motif apparaît derrière elle. */
const MICROBES = [[[-1, -1], [-1, 1], [0, 0], [1, -1], [1, 1]], [[-1, 0], [0, -1], [0, 0], [0, 1], [1, 0]]];   // il gigote : ×, puis +
const OUVERTURES = [0.1, 0.5, 0.95, 0.5];                        // la bouche : fermée, à demi, ouverte, à demi
function dessinerGloutonne(f, centre, demiHauteur, demiLongueur, sens, ouverture) {
  const milieu = CENTRE, oeilR = Math.round(milieu - 0.55 * demiHauteur), oeilC = Math.round(centre + sens * 0.25 * demiLongueur);
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const y = r - milieu, x = (c - centre) * sens;              // x : vers l'avant
    if (!dansGelule(y, x, demiHauteur, demiLongueur)) continue;
    const bouche = x > 0 && Math.abs(y) < x * ouverture, couture = Math.abs(x + 0.35 * demiLongueur) < 0.5;
    f[r * N + c] = bouche || couture ? 0 : 1;
  }
  if (oeilC >= 0 && oeilC < N) f[oeilR * N + oeilC] = 0;
}
function imagesGloutonne(g, n) {
  const places = [3, 8, 13];
  return imagesDessinees(n, g, (f, t, k) => {
    if (k === 0) return;
    const ouverture = OUVERTURES[Math.floor(k / 2) % 4];
    if (t < 0.46) {                                // 1er passage, vers la droite : elle mange
      const centre = entre(-7, 21, t / 0.46);
      for (const c of places) if (c > centre + 2) for (const [a, b] of MICROBES[Math.floor(k / 4) % 2]) poser(f, 7 + a, c + b);
      dessinerGloutonne(f, centre, 4.6, 5.8, 1, ouverture);
      return;
    }
    const centre = entre(21, -11, avancement(t, 0.46, 1));   // 2e passage, vers la gauche : énorme
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (c > centre + 9) f[r * N + c] = g[r * N + c];
    dessinerGloutonne(f, centre, 7.6, 8.4, -1, ouverture);
  });
}
/* En sortie, la gélule géante mange le motif : il n'en reste que ce qui est devant elle. */
const sortieGloutonne = (g, n) => imagesDessinees(n, vide(), (f, t, k) => {
  if (k === 0) { f.set(g); return; }
  const centre = entre(-9, 25, t);
  dessinerGloutonne(f, centre, 7.6, 8.4, 1, OUVERTURES[Math.floor(k / 2) % 4]);
  for (let i = 0; i < N * N; i++) if (g[i] && i % N > centre + 6) f[i] = 1;
});

/* Briques : le motif est découpé en pièces de 4 LED au plus. Chacune tombe en tournant et se pose ; le
 * motif monte de bas en haut. Une pièce ne prend que les LED les plus basses encore libres de leurs
 * colonnes : elle ne traverse donc jamais une pièce déjà posée. */
function piecesDe(g) {
  const colonnes = Array.from({ length: N }, (_, c) => { const l = []; for (let r = 0; r < N; r++) if (g[r * N + c]) l.push(r); return l; });
  const bas = c => (c >= 0 && c < N && colonnes[c].length ? colonnes[c][colonnes[c].length - 1] : -1);   // la LED la plus basse encore libre
  const h = aleatoire(GRAINE), pieces = [];
  let avant = 0;
  for (;;) {
    const r0 = Math.max(...colonnes.map((_, c) => bas(c)));
    if (r0 < 0) return pieces;
    const libres = colonnes.map((_, c) => c).filter(c => bas(c) === r0);
    let c = libres.reduce((m, x) => (Math.abs(x - avant) > Math.abs(m - avant) ? x : m));   // loin de la pièce précédente
    avant = c;
    const piece = [];
    while (piece.length < 4) {
      piece.push([colonnes[c].pop(), c]);
      const voisines = [...new Set(piece.map(p => p[1]).flatMap(x => [x - 1, x, x + 1]))].filter(x => bas(x) >= 0 && piece.some(([r, y]) => Math.abs(r - bas(x)) + Math.abs(y - x) === 1));
      if (!voisines.length) break;
      c = voisines[Math.floor(h() * voisines.length)];
    }
    pieces.push(piece);
  }
}
function imagesBriques(g, n) {
  const pieces = piecesDe(g), chute = Math.min(10, 0.3 * n), L = Math.max(1, pieces.length - 1);
  return imagesDessinees(n, g, (f, t, k) => pieces.forEach((piece, j) => {
    const bas = Math.max(...piece.map(p => p[0])), pose = entre(chute + 1, 0.95 * n, j / L);   // l'image où elle se pose
    const age = k - pose + (bas + 1) * chute / N;
    if (age < 0) return;
    const descente = Math.floor(age * N / chute);   // lignes déjà descendues
    if (descente >= bas + 1) { for (const [r, c] of piece) f[r * N + c] = 1; return; }
    const [rm, cm] = piece[0], tournee = bas > 5 && descente < bas - 3;   // elle tourne d'un quart avant de se poser
    for (const [r, c] of piece) poser(f, (tournee ? rm + (c - cm) : r) - bas - 1 + descente, tournee ? cm - (r - rm) : c);
  }));
}
/* En sortie, les pièces du bas tombent les premières (même astuce que l'averse). */
const sortieBriques = (g, n) => imagesBriques(retournerHautBas(g), n).reverse().map(retournerHautBas);

/* Gélule qui s'ouvre : une moitié pleine, une moitié vide ; elles s'écartent, et les billes qui en
 * jaillissent vont former le motif. */
function imagesGelule(g, n) {
  const h = aleatoire(GRAINE);
  const billes = allumees(g).map(i => ({ r: i / N | 0, c: i % N, r0: CENTRE + 3 * (h() - 0.5), c0: CENTRE + 3 * (h() - 0.5), depart: 0.4 + 0.3 * h(), elan: 2 + 4 * h() }));
  return imagesDessinees(n, g, (f, t, k) => {
    if (k === 0) return;
    const chute = avancement(t, 0, 0.16), secousse = t > 0.2 && t < 0.34 ? (k % 2 ? 0.5 : -0.5) : 0, ecart = 11 * adoucir(avancement(t, 0.34, 0.66));
    const r0 = entre(-4, CENTRE, 0.4 * chute + 0.6 * chute * chute);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const y = r - r0;
      for (const cote of [-1, 1]) {
        const x = c - CENTRE - secousse - cote * ecart;
        if (x * cote < 0.4 || !dansGelule(y, x, 3.6, 7.1)) continue;
        if (cote < 0 || !dansGelule(y, x, 2.6, 6.1)) f[r * N + c] = 1;   // à gauche : pleine ; à droite : son contour
      }
    }
    for (const b of billes) {
      const v = avancement(t, b.depart, b.depart + 0.24);
      if (v > 0) poser(f, entre(b.r0, b.r, adoucir(v)) - b.elan * 4 * v * (1 - v) * 0.6, entre(b.c0, b.c, adoucir(v)));
    }
  });
}

/* Comprimé effervescent : il tombe dans un verre d'eau et se dissout ; on plonge dans le verre, et le
 * motif remonte avec les bulles. */
function imagesComprime(g, n) {
  const h = aleatoire(GRAINE);
  const bulles = Array.from({ length: 26 }, () => ({ c: 4 + 8 * h(), depart: 0.28 + 0.5 * h(), vitesse: 0.16 + 0.1 * h(), phase: 6 * h() }));
  const remontees = allumees(g).map(i => ({ r: i / N | 0, c: i % N, depart: 0.5 + 0.2 * h() + 0.1 * (i / N | 0) / N, phase: 6 * h() }));
  return imagesDessinees(n, g, (f, t, k) => {
    if (k === 0) return;
    const plongee = adoucir(avancement(t, 0.5, 0.66)), gauche = 2 - 3.6 * plongee, droite = 13 + 3.6 * plongee, fond = 15 + 2 * plongee;
    const surface = 5 - 7 * plongee;
    relier(f, 2 - 4 * plongee, gauche, fond, gauche); relier(f, 2 - 4 * plongee, droite, fond, droite); relier(f, fond, gauche, fond, droite);
    const choc = t > 0.15 && t < 0.3 ? 1.6 : 0.7;             // l'eau s'agite quand le comprimé entre
    for (let c = Math.ceil(gauche) + 1; c < droite; c++) poser(f, surface + choc * Math.sin(c * 0.9 + k * 0.7) * 0.8, c);
    const u = avancement(t, 0.03, 0.16), r0 = t < 0.16 ? entre(-2, 6, u * u) : entre(6, 13, avancement(t, 0.16, 0.28)), demi = 2.5 * (1 - avancement(t, 0.34, 0.6));
    if (demi > 0.3) for (let r = -1; r <= 1; r++) for (let c = -3; c <= 3; c++) if (Math.abs(c) <= demi && (Math.abs(r) < 1 || demi > 1.4)) poser(f, r0 + r, CENTRE + c);
    for (const b of bulles) {
      const v = (t - b.depart) / b.vitesse;
      if (v > 0 && v < 1) { const r = entre(13, surface + 1, v), c = b.c + 0.8 * Math.sin(b.phase + 9 * v); poser(f, r, c); if (v < 0.5) poser(f, r, c + 1); }
    }
    for (const p of remontees) {
      const v = avancement(t, p.depart, p.depart + 0.16);
      if (v > 0) poser(f, entre(N, p.r, v), p.c + 1.3 * (1 - v) * Math.sin(p.phase + 8 * v));
    }
  });
}

/* Goutte : une première goutte fait des ronds dans l'eau ; ceux de la deuxième découvrent le motif. Les
 * ronds inversent les LED : ils se voient aussi en traversant le motif. */
function imagesGoutte(g, n) {
  const CHOCS = [0.2, 0.52];
  return imagesDessinees(n, g, (f, t, k) => {
    if (k === 0) return;
    const decouvert = 14 * avancement(t, CHOCS[1], 0.9) - 1.5;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const d = Math.hypot(r - CENTRE, c - CENTRE);
      if (d < decouvert) f[r * N + c] = g[r * N + c];
      CHOCS.forEach((choc, j) => { for (let q = 0; q < 2; q++) {
        const rayon = 14 * (t - choc) / 0.37 - 4.5 * q;
        if (rayon > 0.4 && Math.abs(d - rayon) < 0.6 && (j || rayon < 12)) f[r * N + c] ^= 1;
      } });
    }
    for (const choc of CHOCS) {
      const u = avancement(t, choc - 0.2, choc);
      if (u <= 0 || u >= 1) continue;
      const pointe = entre(-1, CENTRE + 4, 0.4 * u + 0.6 * u * u);   // le bas de la goutte
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const y = pointe - r, largeur = y < 0 ? -1 : y < 4 ? [1.6, 2.6, 2.6, 1.6][Math.floor(y)] : y < 7 ? 0.6 : -1;
        if (Math.abs(c - CENTRE) <= largeur) f[r * N + c] = 1;
      }
    }
  });
}

/* Radar : le rayon fait un premier tour et repère trois échos ; au deuxième, il découvre le motif. */
function imagesRadar(g, n) {
  const TOUR = 2 * Math.PI, echos = [[4, 11], [11, 10], [9, 4]];
  const angle = (r, c) => (Math.atan2(c - CENTRE, CENTRE - r) + TOUR) % TOUR;   // 0 en haut, dans le sens horaire
  return imagesDessinees(n, g, (f, t, k) => {
    if (k === 0) return;
    const tete = 2 * TOUR * t, deuxieme = tete - TOUR;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const i = r * N + c, a = angle(r, c), d = Math.hypot(r - CENTRE, c - CENTRE), retard = ((tete - a) % TOUR + TOUR) % TOUR;
      if (deuxieme > a) { f[i] = g[i]; if (retard < 0.45 && d * retard < 2.2) f[i] = 0; }   // découvert ; un trait éteint suit le rayon
      else if (Math.abs(d - 7.5) < 0.5) f[i] = 1;
      else if (d < 7 && tete > a && retard < 0.9 && (r + c) % 2) f[i] = 1;   // la traînée, une LED sur deux
    }
    for (const [r, c] of echos) { const a = angle(r, c); if (tete > a && deuxieme < a && (tete - a < 1 || k % 6 < 4)) for (const [y, x] of [[0, 0], [0, 1], [1, 0], [1, 1]]) poser(f, r + y, c + x); }
    relier(f, CENTRE, CENTRE, CENTRE - 7.4 * Math.cos(tete), CENTRE + 7.4 * Math.sin(tete));
  });
}

/* Catalogue des effets d'un motif. nom : nom complet ; court : nom affiché sur les cartes.
 * minimum : nombre d'images en dessous duquel l'effet n'est plus lisible ; defaut : durée
 * proposée (en images de 64 ms). entree : utilisable en entrée de scène (false : non).
 * sortie : 'inverse' (joué à l'envers en sortie), 'tel' (joué tel quel), 'propre' (une sortie
 * à lui, décrite par « sens » : le défilement sort à gauche, la pluie tombe vers le bas), false
 * (pas de sens en sortie), ou une fonction des paramètres. aide : explication en bulle d'aide.
 * autreDessin : l'effet relie le motif à un autre dessin, réglable (paramètre « verso »).
 * choix : valeurs permises des réglages (la première valeur invalide est remplacée par le défaut).
 * Les cartes des galeries sont rangées par famille (FAMILLES_EFFETS, plus bas). */
/* Les deux modes de la carte « Retournement », en une phrase (bulle d'aide des galeries). */
const AIDE_RETOURNEMENT = 'Sur lui-même, le motif se retourne comme une carte et revient (rien ne se voit sur un motif symétrique comme la croix) ; '
  + 'vers un autre visuel, la carte se retourne et montre au dos le visuel choisi';
const EFFETS = {
  fixe: { nom: 'Image fixe', court: 'Image fixe', minimum: 1, defaut: 32, sortie: false },   // en sortie, ce serait une tenue plus longue
  apparition: { nom: 'Apparition progressive', court: 'Apparition', minimum: 2, defaut: 32, sortie: false },
  disparition: { nom: 'Disparition progressive', court: 'Disparition', minimum: 2, defaut: 32, entree: false, sortie: 'tel' },
  clignotement: { nom: 'Clignotement', court: 'Clignotement', minimum: p => 2 * p.fois, defaut: 48, parametres: { fois: 3 }, sortie: 'tel' },
  trace: { nom: 'Tracé point par point', court: 'Tracé', minimum: 2, defaut: 64, sortie: 'inverse' },
  defilement: { nom: 'Défilement (entre à droite, sort à gauche)', court: 'Défilement', minimum: 16, defaut: 64,
    parametres: { mode: 'traverse' }, choix: { mode: ['traverse', 'boucle'] }, sortie: p => (p.mode === 'boucle' ? 'tel' : 'propre'), sens: 'sort à gauche' },
  construction: { nom: 'Construction progressive (comme la croix)', court: 'Construction', minimum: 32, defaut: 128, sortie: 'inverse' },
  contour: { nom: 'Tracé du contour puis remplissage', court: 'Contour', minimum: 8, defaut: 64, sortie: 'inverse' },
  balayage: { nom: 'Apparition ligne par ligne', court: 'Balayage', minimum: 4, defaut: 32, sortie: 'inverse' },
  eclosion: { nom: 'Éclosion depuis le centre', court: 'Éclosion', minimum: 4, defaut: 32, sortie: 'inverse' },
  battement: { nom: 'Battement (contour / plein)', court: 'Battement', minimum: 8, defaut: 48, sortie: 'tel' },
  rotation: { nom: 'Rotation', court: 'Rotation', minimum: 4, defaut: 64, parametres: { mode: 'quarts', tours: 1 }, choix: { mode: ['quarts', 'continu'] }, sortie: 'tel' },
  retournement: { nom: 'Retournement sur lui-même', court: 'Retournement', aide: AIDE_RETOURNEMENT, minimum: 8, defaut: 48, sortie: 'tel' },
  quarts: { nom: 'Quarts', court: 'Quarts', aide: 'Chaque matrice a sa propre EPROM', minimum: 4, defaut: 64,
    parametres: { mode: 'tourniquet' }, choix: { mode: ['cumulatif', 'tourniquet', 'moities'] }, sortie: p => (p.mode === 'cumulatif' ? 'inverse' : 'tel') },
  dissolution: { nom: 'Dissolution', court: 'Dissolution', aide: 'Les LED s\'allument une à une, dans un désordre toujours le même', minimum: 2, defaut: 48, sortie: 'inverse' },
  pluie: { nom: 'Pluie', court: 'Pluie', aide: 'Chaque LED tombe du haut jusqu\'à sa place', minimum: 8, defaut: 64, sortie: 'propre', sens: 'tombe vers le bas' },
  spirale: { nom: 'Spirale', court: 'Spirale', aide: 'Les LED du motif s\'allument en spirale ; les LED éteintes sont sautées', minimum: 2, defaut: 64,
    parametres: { sens: 'centre' }, choix: { sens: ['centre', 'dehors'] }, sortie: 'inverse' },
  zoom: { nom: 'Zoom', court: 'Zoom', aide: 'Le motif grandit depuis le centre', minimum: 4, defaut: 32, sortie: 'inverse' },
  rideau: { nom: 'Rideau', court: 'Rideau', aide: 'Le motif se découvre depuis la colonne centrale vers les deux côtés', minimum: 4, defaut: 32, sortie: 'inverse' },
  negatif: { nom: 'Négatif', court: 'Négatif', aide: 'Le motif et son négatif (LED éteintes allumées) en alternance', minimum: 8, defaut: 48, sortie: 'tel' },
  saut: { nom: 'Saut', court: 'Saut', aide: 'Le motif réduit de moitié saute du centre aux quatre coins (une matrice chacun), puis reprend sa taille', minimum: 8, defaut: 64, sortie: 'inverse' },
  rassemblement: { nom: 'Rassemblement', court: 'Rassemblement', aide: 'Quatre copies réduites, une par matrice, se rejoignent au centre et forment le motif', minimum: 8, defaut: 48, sortie: 'inverse' },
  retourner: { nom: 'Retournement vers un autre visuel', court: 'Retournement', aide: AIDE_RETOURNEMENT,
    minimum: p => MINIMUM_RETOURNEMENT + imagesDefilementVerso(p).length, defaut: p => 32 + imagesDefilementVerso(p).length,
    parametres: { sens: 'horizontal', verso: null, defiler: false, vitesse: 'normale' }, choix: { sens: ['horizontal', 'vertical'], vitesse: ['lente', 'normale', 'rapide'] },
    normaliser: p => { p.verso = normaliserVerso(p.verso); p.defiler = !!p.defiler && !!(p.verso && p.verso.texte); },
    entree: false, sortie: 'propre', sens: 'vers un autre visuel' },
  feuArtifice: { nom: 'Feu d\'artifice', court: 'Feu d\'artifice', aide: 'Une fusée monte, éclate, et les étincelles retombent en formant le motif', minimum: 32, defaut: 64, sortie: false },
  tourbillon: { nom: 'Tourbillon', court: 'Tourbillon', aide: 'Les LED arrivent des bords en tournant et s\'assemblent', minimum: 24, defaut: 64, sortie: 'inverse' },
  metamorphose: { nom: 'Métamorphose', court: 'Métamorphose', aide: 'Les points d\'un dessin glissent un à un pour en former un autre', minimum: 16, defaut: 48,
    parametres: { verso: null }, normaliser: p => { p.verso = normaliserVerso(p.verso); }, autreDessin: true, sortie: 'inverse' },
  baguette: { nom: 'Baguette magique', court: 'Baguette magique', aide: 'Une étoile traverse l\'écran en semant des étincelles, et le motif apparaît derrière elle', minimum: 32, defaut: 64, sortie: 'propre', sens: 'l\'étoile l\'efface' },
  averse: { nom: 'Averse', court: 'Averse', aide: 'Il pleut sur tout l\'écran ; les gouttes qui touchent le motif s\'y accrochent', minimum: 32, defaut: 64, sortie: 'propre', sens: 'la pluie l\'emporte' },
  explosion: { nom: 'Explosion', court: 'Explosion', aide: 'Le motif tremble puis éclate en morceaux', minimum: 12, defaut: 32, entree: false, sortie: 'tel' },
  scintillement: { nom: 'Scintillement', court: 'Scintillement', aide: 'Un reflet traverse le motif et de petites étoiles brillent autour', minimum: 16, defaut: 48, sortie: 'tel' },
  remplissage: { nom: 'Remplissage', court: 'Remplissage', aide: 'Le motif se remplit comme un flacon, avec des vagues et des bulles', minimum: 24, defaut: 64, sortie: 'propre', sens: 'se vide' },
  electro: { nom: 'Électrocardiogramme', court: 'Tracé du cœur', aide: 'Un tracé de cœur traverse l\'écran, s\'emballe, puis laisse place au motif', minimum: 32, defaut: 64, sortie: 'propre', sens: 'le tracé l\'efface' },
  adn: { nom: 'ADN', court: 'ADN', aide: 'Une double hélice tourne, puis ses points forment le motif', minimum: 40, defaut: 80, sortie: 'inverse' },
  cube: { nom: 'Cube', court: 'Cube', aide: 'Le motif et un autre dessin sont peints sur les faces d\'un cube qui tourne', minimum: 24, defaut: 64,
    parametres: { verso: null }, normaliser: p => { p.verso = normaliserVerso(p.verso); }, autreDessin: true, sortie: 'inverse' },
  filDeFer: { nom: 'Cube en fil de fer', court: 'Fil de fer', aide: 'Les arêtes d\'un cube tournent, puis le cube éclate sur le motif', minimum: 24, defaut: 64, sortie: 'inverse' },
  piece: { nom: 'Pièce lancée', court: 'Pièce', aide: 'Le motif arrive de loin en tournoyant comme une pièce, puis se pose', minimum: 24, defaut: 64, sortie: 'inverse' },
  globe: { nom: 'Globe', court: 'Globe', aide: 'Une planète tourne, puis s\'ouvre sur le motif', minimum: 24, defaut: 64, sortie: 'inverse' },
  hyperespace: { nom: 'Hyperespace', court: 'Hyperespace', aide: 'On file entre les étoiles, et le motif surgit du fond', minimum: 24, defaut: 64, sortie: 'inverse' },
  horizon: { nom: 'Horizon', court: 'Horizon', aide: 'Le motif est couché au loin, puis se redresse en s\'approchant', minimum: 12, defaut: 48, sortie: 'inverse' },
  volets: { nom: 'Volets', court: 'Volets', aide: 'Quatre lames pivotent l\'une après l\'autre', minimum: 16, defaut: 48, sortie: 'inverse' },
  tunnel: { nom: 'Tunnel', court: 'Tunnel', aide: 'Des cadres foncent vers nous, et le motif est au bout', minimum: 24, defaut: 64, sortie: 'inverse' },
  gloutonne: { nom: 'Gélule gloutonne', court: 'Gélule gloutonne', aide: 'Une gélule mange des microbes, grossit, et le motif apparaît derrière elle', minimum: 40, defaut: 72, sortie: 'propre', sens: 'elle le mange' },
  briques: { nom: 'Briques', court: 'Briques', aide: 'Des pièces tombent, tournent et s\'empilent jusqu\'à former le motif', minimum: 32, defaut: 80, sortie: 'propre', sens: 'les pièces tombent' },
  gelule: { nom: 'Gélule qui s\'ouvre', court: 'Gélule', aide: 'Une gélule s\'ouvre, et ses billes vont former le motif', minimum: 32, defaut: 64, sortie: 'inverse' },
  comprime: { nom: 'Comprimé effervescent', court: 'Comprimé', aide: 'Un comprimé tombe dans un verre d\'eau, et le motif remonte avec les bulles', minimum: 40, defaut: 80, sortie: 'inverse' },
  goutte: { nom: 'Goutte', court: 'Goutte', aide: 'Deux gouttes tombent, et leurs ronds dans l\'eau découvrent le motif', minimum: 32, defaut: 64, sortie: 'inverse' },
  radar: { nom: 'Radar', court: 'Radar', aide: 'Un rayon fait le tour de l\'écran, repère trois échos, puis découvre le motif', minimum: 32, defaut: 64, sortie: 'inverse' },
};
/* Les familles, dans l'ordre des galeries. « retourner » partage la carte de « retournement ». */
const FAMILLES_EFFETS = {
  Magie: ['feuArtifice', 'tourbillon', 'metamorphose', 'baguette', 'averse', 'explosion', 'scintillement', 'radar', 'dissolution'],
  '3D': ['cube', 'filDeFer', 'piece', 'globe', 'hyperespace', 'horizon', 'volets', 'tunnel'],
  Jeux: ['gloutonne', 'briques'],
  'Santé': ['gelule', 'comprime', 'goutte', 'remplissage', 'electro', 'adn', 'battement'],
  Mouvement: ['defilement', 'rotation', 'retournement', 'retourner', 'quarts', 'pluie', 'saut', 'rassemblement', 'zoom'],
  Simples: ['fixe', 'apparition', 'disparition', 'clignotement', 'construction', 'trace', 'contour', 'balayage', 'eclosion', 'rideau', 'spirale', 'negatif'],
};
/* Les effets possibles dans un rôle, par famille : [[nom de la famille, [effets]], …]. */
const effetsParFamille = role => { const ok = effetsPourRole(role); return Object.entries(FAMILLES_EFFETS).map(([nom, l]) => [nom, l.filter(k => ok.includes(k))]).filter(([, l]) => l.length); };
/* Effets qui se répètent : sous un calque, ils sont bouclés par défaut (les autres sont ramenés). */
const EFFETS_REPETES = ['fixe', 'clignotement', 'battement', 'rotation', 'retournement', 'defilement', 'quarts', 'negatif', 'scintillement'];
const effetsPourRole = role => Object.keys(EFFETS).filter(k => (role === 'sortie' ? EFFETS[k].sortie : EFFETS[k].entree !== false));
function parametresEffet(effet, parametres) {
  const def = EFFETS[effet];
  if (!def) throw new Error(`Effet inconnu : ${effet}`);
  const p = Object.assign({}, def.parametres, parametres);
  if ('fois' in p) p.fois = Math.max(1, Math.min(20, Math.round(+p.fois) || 1));
  for (const [cle, valeurs] of Object.entries(def.choix || {})) if (!valeurs.includes(p[cle])) p[cle] = def.parametres[cle];
  if ('tours' in p) p.tours = Math.max(1, Math.min(4, Math.round(+p.tours) || 1));
  if (def.normaliser) def.normaliser(p);
  return p;
}
function minimumEffet(effet, parametres) {
  const def = EFFETS[effet], p = parametresEffet(effet, parametres);
  return typeof def.minimum === 'function' ? def.minimum(p) : def.minimum;
}
/* Durée proposée d'un effet (en images), avec ses réglages. */
function defautEffet(effet, parametres) {
  const def = EFFETS[effet];
  if (!def) throw new Error(`Effet inconnu : ${effet}`);
  return typeof def.defaut === 'function' ? def.defaut(parametresEffet(effet, parametres)) : def.defaut;
}
/* Les effets dessinés image par image qui n'ont pas de réglage, et les sorties « propres » (une façon de partir bien à elles). */
const EFFETS_DESSINES = {
  feuArtifice: imagesFeuArtifice, tourbillon: imagesTourbillon, baguette: (g, n) => imagesBaguette(g, n, false), averse: (g, n) => imagesAverse(g, n),
  explosion: imagesExplosion, scintillement: imagesScintillement, remplissage: (g, n) => imagesRemplissage(g, n, false), electro: (g, n) => imagesElectro(g, n, false), adn: imagesADN,
  filDeFer: imagesFilDeFer, piece: imagesPiece, globe: imagesGlobe, hyperespace: imagesHyperespace, horizon: imagesHorizon, volets: imagesVolets, tunnel: imagesTunnel,
  gloutonne: imagesGloutonne, briques: imagesBriques, gelule: imagesGelule, comprime: imagesComprime, goutte: imagesGoutte, radar: imagesRadar,
};
const SORTIES_PROPRES = {
  defilement: (g, n) => sortieDefilement(g, n), pluie: (g, n) => sortiePluie(g, n), retourner: imagesRetournerVers, averse: sortieAverse,
  baguette: (g, n) => [copie(g), ...imagesBaguette(g, n, true).slice(1)], remplissage: (g, n) => [copie(g), ...imagesRemplissage(g, n, true).slice(1)], electro: (g, n) => imagesElectro(g, n, true),
  gloutonne: sortieGloutonne, briques: sortieBriques,
};
/* Les n images d'un effet appliqué au motif g. */
function imagesEffet(g, effet, n, parametres) {
  const p = parametresEffet(effet, parametres);
  if (effet === 'clignotement') return imagesClignotement(g, n, p.fois);
  if (effet === 'rotation') return imagesRotation(g, n, p);
  if (effet === 'retournement') return imagesRetournement(g, n);
  if (effet === 'quarts') return imagesQuarts(g, n, p);
  if (effet === 'dissolution') return imagesDansLOrdre(ordreDissolution(g), n);
  if (effet === 'spirale') return imagesDansLOrdre(ordreSpirale(g, p.sens), n);
  if (effet === 'negatif') return imagesNegatif(g, n);
  if (effet === 'pluie') return reechantillonner(etapesPluie(g), n);
  if (effet === 'zoom') return reechantillonner(etapesZoom(g), n);
  if (effet === 'rideau') return reechantillonner(etapesRideau(g), n);
  if (effet === 'saut') return reechantillonner(etapesSaut(g), n);
  if (effet === 'rassemblement') return reechantillonner(etapesRassemblement(g), n);
  if (effet === 'defilement' && p.mode === 'boucle') return imagesDefilementBoucle(g, n);
  if (effet === 'retourner') return imagesRetournerVers(g, n, p);
  if (effet === 'metamorphose') return imagesMetamorphose(g, n, p);
  if (effet === 'cube') return imagesCube(g, n, p);
  if (EFFETS_DESSINES[effet]) return EFFETS_DESSINES[effet](g, n);
  return reechantillonner(etapesEffet(g, effet), n);
}
/* Les n images d'un effet de SORTIE : à l'envers pour les effets d'apparition, tel quel sinon. */
/* Comment l'effet se joue en sortie, avec ces réglages : 'inverse', 'tel', 'propre' ou false. */
function modeSortie(effet, parametres) {
  const s = EFFETS[effet] && EFFETS[effet].sortie;
  return typeof s === 'function' ? s(parametresEffet(effet, parametres)) : s;
}
function imagesSortie(g, effet, n, parametres) {
  const mode = modeSortie(effet, parametres);
  if (!mode) throw new Error(`Effet sans sortie : ${effet}`);
  if (mode === 'propre') return SORTIES_PROPRES[effet](g, n, parametresEffet(effet, parametres));
  const imgs = imagesEffet(g, effet, n, parametres);
  return mode === 'inverse' ? imgs.reverse() : imgs;
}
/* Défilement en sortie : seule la partie « sort à gauche ». Le motif part de sa place
 * (1re image) et glisse vers la gauche jusqu'à disparaître (dernière image : éteinte). */
function sortieDefilement(g, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const dec = n === 1 ? N : Math.round(i * N / (n - 1));      // colonnes déjà sorties
    const f = vide();
    for (let r = 0; r < N; r++) for (let k = 0; k + dec < N; k++) f[r * N + k] = g[r * N + k + dec];
    out.push(f);
  }
  return out;
}
/* Vrai si l'effet ne change rien à l'écran sur ce motif (ex. : rotation par quarts de la croix). */
function sansEffetVisible(g, effet, parametres, n) {
  const imgs = imagesEffet(g, effet, n || defautEffet(effet, parametres), parametres);
  return imgs.every(x => egal(x, imgs[0]));
}

/* ------------------------------------------------------------------ */
/* Durées                                                              */
/* ------------------------------------------------------------------ */
const imagesDepuisSecondes = s => Math.max(1, Math.round(s * 1000 / DUREE_IMAGE_MS));
const secondesDepuisImages = n => n * DUREE_IMAGE_MS / 1000;
const formaterSecondes = n => secondesDepuisImages(n).toFixed(2).replace('.', ',') + ' s';

/* ------------------------------------------------------------------ */
/* Scénario : la suite des scènes, déroulée sur les 256 images         */
/* ------------------------------------------------------------------ */
/* Un VISUEL :  { type: 'motif',  nom, grille }        un motif 16×16 (image, dessin, émoji)
 *              { type: 'texte',  texte, police }       un texte, plus large que l'écran
 *              { type: 'images', nom, images: [...] }  des images personnalisées (retouchées ou importées)
 * Une SCÈNE :  { visuel, effet, parametres, images }   images = durée choisie (motif seulement)
 *   Motif : effet = effet d'ENTRÉE ; sortie = { effet, parametres } ou null ; entre les deux, la
 *   TENUE montre le motif. Sans sortie, l'entrée occupe toute la scène (comme avant pharmaled-3).
 *   calque = texte qui défile PAR-DESSUS le motif ; la durée de la scène est alors celle du texte.
 * Un SCÉNARIO: { nom, scenes: [...], fin }             fin : 'boucler' | 'tenir' | 'noir'
 * La durée d'un texte découle de sa longueur et de sa vitesse ; celle d'images personnalisées,
 * de leur nombre : seules les scènes de motif se règlent (et s'ajustent au budget). */
/* Fin du scénario, quand il dure moins de 256 images. « etirer » et « ajuster » ne remplissent pas :
 * ils changent les durées des scènes de motif au moment du déroulé (les durées choisies restent). */
const FINS = {
  tenir: 'Garder la dernière image',
  noir: 'Écran noir',
  boucler: 'Boucler',
  etirer: 'Étirer pour remplir',
  ajuster: 'Ajuster pour boucler',
};
const visuelMotif = (grille, nom = 'Motif') => ({ type: 'motif', nom, grille: copie(grille) });
const visuelTexte = (texte, police = 'normal') => ({ type: 'texte', texte: String(texte), police });
const visuelImages = (images, nom = 'Images personnalisées') => ({ type: 'images', nom, images: images.map(copie) });

/* Calque : texte qui défile par-dessus un motif. Découpe : le texte inverse les LED du motif
 * (OU exclusif) ; OU : les deux sont allumés. Hauteur (petite police) : haut = lignes 0 à 6,
 * milieu = lignes 5 à 11 (sur la barre de la croix, lignes 5 à 10), bas = lignes 9 à 15. */
const MODES_CALQUE = { decoupe: 'Découpe', ou: 'OU' };
const HAUTEURS_CALQUE = { haut: 'Haut', milieu: 'Milieu', bas: 'Bas' };
const DECALAGE_CALQUE = { haut: -5, milieu: 0, bas: 4 };
const MOTIF_SOUS_CALQUE = { etirer: 'Ramené à la durée du texte', boucler: 'Bouclé' };
function normaliserCalque(c, effetEntree) {
  if (!c || !String(c.texte || '').trim()) return null;
  return {
    texte: String(c.texte), police: POLICES[c.police] ? c.police : 'petit',
    mode: MODES_CALQUE[c.mode] ? c.mode : 'decoupe', hauteur: HAUTEURS_CALQUE[c.hauteur] ? c.hauteur : 'milieu',
    vitesse: VITESSES_TEXTE[c.vitesse] ? c.vitesse : 'normale',
    motif: MOTIF_SOUS_CALQUE[c.motif] ? c.motif : (EFFETS_REPETES.includes(effetEntree) ? 'boucler' : 'etirer'),
  };
}
const decalerVertical = (g, d) => { const t = vide(); for (let r = 0; r < N; r++) { const s = r - d; if (s >= 0 && s < N) for (let c = 0; c < N; c++) t[r * N + c] = g[s * N + c]; } return t; };
function imagesCalque(c) {
  const imgs = deplier(etapesTexte(c.texte, c.police, 'defilement', c.vitesse).etapes);
  const d = c.police === 'petit' ? DECALAGE_CALQUE[c.hauteur] : 0;
  return d ? imgs.map(g => decalerVertical(g, d)) : imgs;
}
function combinerCalque(motif, texte, mode) {
  const t = vide();
  for (let i = 0; i < N * N; i++) t[i] = mode === 'ou' ? (motif[i] | texte[i]) : (motif[i] ^ texte[i]);
  return t;
}

/* Choix d'une carte de galerie dans un rôle (entrée ou sortie) : la scène { effet, parametres,
 * sortie } qui en résulte. La carte « Retournement » a deux modes. « Sur lui-même », c'est l'effet
 * 'retournement'. « Vers un autre visuel » n'est pas un effet de plus : c'est la sortie 'retourner'
 * (carte à deux faces). Choisi comme effet de la scène, il donne l'image fixe (le recto est tenu)
 * puis cette sortie ; le format des scènes ne change donc pas. Une autre carte choisie ensuite
 * comme effet de la scène remplace tout le « Retournement vers… », sortie comprise. */
const versAutreVisuel = s => s.effet === 'fixe' && !!s.sortie && s.sortie.effet === 'retourner';
function avecEffetChoisi(s, role, effet, parametres = {}) {
  if (role === 'sortie') return { effet: s.effet, parametres: s.parametres, sortie: effet ? { effet, parametres: parametresEffet(effet, parametres) } : null };
  if (effet === 'retourner') return { effet: 'fixe', parametres: parametresEffet('fixe', {}), sortie: { effet: 'retourner', parametres: parametresEffet('retourner', parametres) } };
  return { effet, parametres: parametresEffet(effet, parametres), sortie: versAutreVisuel(s) ? null : s.sortie || null };
}
function normaliserSortie(s) {
  return s && EFFETS[s.effet] && EFFETS[s.effet].sortie ? { effet: s.effet, parametres: parametresEffet(s.effet, s.parametres) } : null;
}
function nouvelleScene(visuel, effet, options = {}) {
  if (visuel.type === 'images') return { visuel, effet: 'images', parametres: {}, images: visuel.images.length };
  if (visuel.type === 'texte') {
    effet = effet || 'defilement';
    if (!EFFETS_TEXTE[effet]) throw new Error(`Effet de texte inconnu : ${effet}`);
    const vitesse = VITESSES_TEXTE[options.vitesse] ? options.vitesse : 'normale';
    const entree = EFFETS[options.entree] && EFFETS[options.entree].entree !== false ? options.entree : null;
    const scene = { visuel, effet, parametres: Object.assign(entree ? { vitesse, entree } : { vitesse }, parametresTexte(effet, options)), images: 0 };
    scene.images = dureeScene(scene);
    return scene;
  }
  if (visuel.type !== 'motif') throw new Error(`Visuel inconnu : ${visuel.type}`);
  effet = effet || 'fixe';
  const parametres = parametresEffet(effet, options.parametres);
  const sortie = normaliserSortie(options.sortie), calque = normaliserCalque(options.calque, effet);
  const scene = { visuel, effet, parametres, sortie, calque, images: 0 };
  const voulu = options.images != null ? Math.round(options.images) : defautEffet(effet, parametres) + (sortie ? defautEffet(sortie.effet, sortie.parametres) : 0);
  scene.images = Math.max(minimumMotif(scene), voulu);
  return scene;
}
/* Minimum d'une scène de motif : entrée + sortie (la tenue peut tomber à 0). */
const minimumMotif = s => minimumEffet(s.effet, s.parametres) + (s.sortie ? minimumEffet(s.sortie.effet, s.sortie.parametres) : 0);
/* Répartition d'une durée n entre entrée, tenue et sortie : entrée et sortie à leur durée par
 * défaut, la tenue prend le reste ; si n est trop court, entrée et sortie rétrécissent
 * proportionnellement jusqu'à leurs minimums. Sans sortie, l'entrée occupe tout. */
function partiesScene(scene, n = scene.images) {
  if (!scene.sortie) return { entree: n, tenue: 0, sortie: 0 };
  const me = minimumEffet(scene.effet, scene.parametres), ms = minimumEffet(scene.sortie.effet, scene.sortie.parametres);
  const de = Math.max(me, defautEffet(scene.effet, scene.parametres)), ds = Math.max(ms, defautEffet(scene.sortie.effet, scene.sortie.parametres));
  if (de + ds <= n) return { entree: de, tenue: n - de - ds, sortie: ds };
  const r = repartir([de, ds], [me, ms], Math.max(n, me + ms));
  return { entree: r[0], tenue: 0, sortie: r[1] };
}
/* Les n images du motif seul : entrée, tenue (le motif), sortie. */
function imagesMotif(scene, n) {
  const g = scene.visuel.grille, p = partiesScene(scene, n);
  const imgs = [...imagesEffet(g, scene.effet, p.entree, scene.parametres), ...Array.from({ length: p.tenue }, () => copie(g))];
  if (scene.sortie) imgs.push(...imagesSortie(g, scene.sortie.effet, p.sortie, scene.sortie.parametres));
  return imgs.length === n ? imgs : Array.from({ length: n }, (_, k) => imgs[Math.min(imgs.length - 1, Math.floor(k * imgs.length / n))]);
}
const ajustable = scene => scene.visuel.type === 'motif' && !scene.calque;
function dureeScene(scene) {
  const v = scene.visuel;
  if (v.type === 'motif') return scene.calque ? Math.max(1, imagesCalque(scene.calque).length) : scene.images;
  if (v.type === 'images') return v.images.length;
  return etapesTexte(v.texte, v.police, scene.effet, scene.parametres.vitesse, scene.parametres.entree, scene.parametres).etapes.reduce((s, e) => s + e.images, 0);
}
const minimumScene = scene => (ajustable(scene) ? minimumMotif(scene) : dureeScene(scene));
function imagesDeScene(scene) {
  const v = scene.visuel;
  if (v.type === 'motif') {
    if (!scene.calque) return imagesMotif(scene, scene.images);
    const texte = imagesCalque(scene.calque), T = texte.length;
    if (!T) return imagesMotif(scene, 1);
    const cycle = scene.calque.motif === 'boucler' ? imagesMotif(scene, scene.images) : imagesMotif(scene, T);
    return texte.map((t, k) => combinerCalque(cycle[k % cycle.length], t, scene.calque.mode));
  }
  if (v.type === 'images') return v.images.slice();
  return deplier(etapesTexte(v.texte, v.police, scene.effet, scene.parametres.vitesse, scene.parametres.entree, scene.parametres).etapes);
}
/* Ce que le calque fait gagner : sans lui, le texte demanderait une scène de plus de cette durée. */
const economieCalque = scene => (scene.calque ? dureeScene(scene) : 0);
const longueurScenario = scenario => scenario.scenes.reduce((s, sc) => s + dureeScene(sc), 0);

/* « Ajuster pour boucler » vise 128 ou 256 images, la plus proche (256 en cas d'égalité). */
const cibleAjustement = L => (Math.abs(128 - L) < Math.abs(IMAGES_MAX - L) ? 128 : IMAGES_MAX);
/* Le scénario réellement joué. Pour « etirer » (256 images) et « ajuster » (128 ou 256), les scènes
 * de motif sont mises à l'échelle, puis le résultat boucle ; si c'est impossible (scènes à durée
 * fixe seulement), on garde la dernière image (ok = false). */
function scenarioEffectif(scenario) {
  const demandee = FINS[scenario.fin] ? scenario.fin : 'boucler', L = longueurScenario(scenario);
  if ((demandee !== 'etirer' && demandee !== 'ajuster') || L === 0) return { scenario, fin: demandee, ok: true };
  const cible = demandee === 'etirer' ? IMAGES_MAX : cibleAjustement(L);
  if (L === cible) return { scenario, fin: 'boucler', ok: true, cible };
  const r = ajusterDurees(scenario, cible);
  return r.ok ? { scenario: r.scenario, fin: 'boucler', ok: true, cible } : { scenario, fin: 'tenir', ok: false, cible };
}

/* Les 256 images vues par le compteur : le scénario, puis la fin choisie s'il reste de la place.
 * longueur : images d'animation réellement jouées (après étirement ou ajustement) ; le reste est
 * du remplissage. bouclageCoupe : en boucle, la dernière répétition est coupée. */
function deroulerScenario(scenario) {
  const eff = scenarioEffectif(scenario), fin = eff.fin;
  let suite = [];
  for (const scene of eff.scenario.scenes) suite.push(...imagesDeScene(scene));
  const longueur = suite.length, depasse = longueur > IMAGES_MAX;
  suite = suite.slice(0, IMAGES_MAX);
  const images = suite.slice();
  for (let i = 0; images.length < IMAGES_MAX; i++) {
    if (!suite.length || fin === 'noir') images.push(vide());
    else images.push(fin === 'boucler' ? suite[i % suite.length] : suite[suite.length - 1]);
  }
  const bouclageCoupe = fin === 'boucler' && longueur > 0 && longueur < IMAGES_MAX && IMAGES_MAX % longueur !== 0;
  return { images, longueur, depasse, fin, bouclageCoupe, effectif: eff.scenario, finDemandee: FINS[scenario.fin] ? scenario.fin : 'boucler', finImpossible: !eff.ok };
}

/* Description courte d'un déroulé, pour les messages : « 128 images répétées 2 fois (8,19 s) »,
 * « 256 images (16,38 s) »… d : résultat de deroulerScenario. */
function decrireDeroule(d) {
  const L = d.longueur;
  if (!L) return 'aucune image (écran noir)';
  if (L > IMAGES_MAX) return `${L} images (${formaterSecondes(L)}), coupées à ${IMAGES_MAX} (${formaterSecondes(IMAGES_MAX)})`;
  if (L === IMAGES_MAX) return `${L} images (${formaterSecondes(L)})`;
  if (d.fin === 'boucler') {
    return d.bouclageCoupe ? `${L} images (${formaterSecondes(L)}), répétées avec une coupure au bouclage`
      : `${L} images répétées ${IMAGES_MAX / L} fois (${formaterSecondes(L)})`;
  }
  return `${L} images (${formaterSecondes(L)}), puis ${d.fin === 'noir' ? 'écran noir' : 'la dernière image est tenue'}`;
}

/* Ce que fait la fin choisie, en une phrase, avec les vrais chiffres. niveau : 'info' ou 'attention'.
 * proposerAjuster : « Boucler » couperait la dernière lecture ; « Ajuster pour boucler » est conseillé. */
function decrireFin(scenario) {
  const L = longueurScenario(scenario), fin = FINS[scenario.fin] ? scenario.fin : 'boucler';
  const info = texte => ({ texte, niveau: 'info', proposerAjuster: false });
  if (!L) return info('Scénario vide : l\'écran reste noir.');
  const R = IMAGES_MAX - L;
  if (fin === 'etirer' || fin === 'ajuster') {
    const eff = scenarioEffectif(scenario);
    if (!eff.ok) return { niveau: 'attention', proposerAjuster: false,
      texte: `Impossible : les textes et les images personnalisées ont une durée fixe. La dernière image reste affichée${R > 0 ? ` pendant ${formaterSecondes(R)}` : ''}.` };
    if (eff.cible === L) return info(fin === 'etirer' || L === IMAGES_MAX ? `Le scénario remplit déjà les ${formaterSecondes(IMAGES_MAX)} : rien à ${fin === 'etirer' ? 'étirer' : 'ajuster'}.`
      : `Le scénario (${formaterSecondes(L)}) est rejoué ${IMAGES_MAX / L} fois, sans coupure.`);
    const sens = eff.cible > L ? 'allongées' : 'raccourcies';
    return info(fin === 'etirer'
      ? `Étirer : les scènes de motif sont ${sens}, ${formaterSecondes(L)} → ${formaterSecondes(IMAGES_MAX)}, sans image de remplissage.`
      : eff.cible === IMAGES_MAX
        ? `Ajuster pour boucler : ${formaterSecondes(L)} → ${formaterSecondes(eff.cible)} (${eff.cible} images) : remplit le cycle, sans coupure.`
        : `Ajuster pour boucler : ${formaterSecondes(L)} → ${formaterSecondes(eff.cible)} (${eff.cible} images), rejoué ${IMAGES_MAX / eff.cible} fois sans coupure.`);
  }
  if (L > IMAGES_MAX) return { texte: `Le scénario dépasse les ${formaterSecondes(IMAGES_MAX)} : il sera coupé.`, niveau: 'attention', proposerAjuster: false };
  if (L === IMAGES_MAX) return info(`Le scénario remplit exactement les ${formaterSecondes(IMAGES_MAX)} : rien n'est ajouté.`);
  if (fin === 'tenir') return info(`${formaterSecondes(R)} restantes : la dernière image reste affichée.`);
  if (fin === 'noir') return info(`${formaterSecondes(R)} restantes : l'écran reste noir jusqu'à la reprise.`);
  if (IMAGES_MAX % L === 0) return info(`Le scénario (${formaterSecondes(L)}) est rejoué ${IMAGES_MAX / L} fois, sans coupure.`);
  const n = Math.floor(IMAGES_MAX / L), reste = IMAGES_MAX - n * L;
  return { texte: `Boucler : la ${n + 1}e lecture sera coupée après ${formaterSecondes(reste)}. Choisissez plutôt « ${FINS.ajuster} ».`, niveau: 'attention', proposerAjuster: true };
}

/* Le budget : 256 images = 16,38 s. Orange au-delà de 90 %, vert « plein » à 256, rouge au-delà. */
function budget(scenario) {
  const images = longueurScenario(scenario), fraction = images / IMAGES_MAX;
  return {
    images, max: IMAGES_MAX, fraction,
    secondes: secondesDepuisImages(images), maxSecondes: secondesDepuisImages(IMAGES_MAX),
    etat: images > IMAGES_MAX ? 'depasse' : images === IMAGES_MAX ? 'plein' : fraction > 0.9 ? 'attention' : 'ok',
    texte: `${formaterSecondes(images)} / ${formaterSecondes(IMAGES_MAX)} (${images} / ${IMAGES_MAX} images)`,
  };
}

/* Le budget en une phrase, selon la fin choisie (sur le scénario réellement joué), et la partie
 * coupée au-delà de 256 images. Exemples (161 images) : « 8,19 s (128 images) jouées 2 fois = 16,38 s »
 * avec « Ajuster pour boucler » ; « 10,30 s (161 images), puis rejoué, coupé après 6,08 s » avec « Boucler ». */
function decrireBudget(scenario) {
  const L0 = longueurScenario(scenario), d = deroulerScenario(scenario), L = d.longueur, M = IMAGES_MAX;
  const fmt = n => `${formaterSecondes(n)} (${n} images)`;
  const res = { etat: 'ok', coupees: 0, scenesCoupees: [], texte: '' };
  if (!L0) return Object.assign(res, { texte: `Scénario vide : 0 / ${M} images` });
  if (L > M) {
    let debut = 0;
    d.effectif.scenes.forEach((s, i) => { const fin = debut + dureeScene(s); if (fin > M) res.scenesCoupees.push(i + 1); debut = fin; });
    return Object.assign(res, { etat: 'depasse', coupees: L - M, texte: `${fmt(L)} : ${L - M} images coupées au-delà de ${formaterSecondes(M)}` });
  }
  res.etat = L === M ? 'plein' : L > 0.9 * M ? 'attention' : 'ok';
  if (L === M) res.texte = L0 === M ? `${fmt(M)} : plein` : `${fmt(L0)} ${L0 < M ? 'étirées' : 'ramenées'} à ${fmt(M)} : plein`;
  else if (d.fin === 'boucler') {
    if (M % L === 0) res.texte = `${fmt(L)} jouées ${M / L} fois = ${formaterSecondes(M)}`;
    else {
      const n = Math.floor(M / L), reste = M - n * L;
      res.texte = `${fmt(L)}${n > 1 ? ` jouées ${n} fois` : ''}, puis rejoué, coupé après ${formaterSecondes(reste)}`;
    }
  } else res.texte = `${fmt(L)}, puis ${formaterSecondes(M - L)} de remplissage : ${d.fin === 'noir' ? 'écran noir' : 'dernière image tenue'} (hachuré)`;
  return res;
}
/* Liste lisible de numéros de scènes : « scène 3 », « scènes 2 et 3 », « scènes 2, 3 et 4 ». */
function listeScenes(numeros) {
  if (numeros.length <= 1) return `scène ${numeros[0]}`;
  return `scènes ${numeros.slice(0, -1).join(', ')} et ${numeros[numeros.length - 1]}`;
}

/* Répartit « cible » images entre des scènes, proportionnellement à leurs durées actuelles,
 * sans descendre sous leurs minimums. Rend des entiers de somme exacte, ou null si impossible. */
function repartir(valeurs, minimums, cible) {
  const somMin = minimums.reduce((a, b) => a + b, 0);
  if (!valeurs.length || cible < somMin) return null;
  const total = k => valeurs.reduce((s, v, i) => s + Math.max(minimums[i], k * v), 0);
  let bas = 0, haut = 1;
  while (total(haut) < cible) haut *= 2;
  for (let it = 0; it < 200; it++) { const m = (bas + haut) / 2; if (total(m) < cible) bas = m; else haut = m; }
  const reels = valeurs.map((v, i) => Math.max(minimums[i], haut * v));
  const entiers = reels.map(Math.floor);
  let reste = cible - entiers.reduce((a, b) => a + b, 0);
  const ordre = reels.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
  for (let j = 0; reste > 0; j = (j + 1) % ordre.length) { entiers[ordre[j]]++; reste--; }
  for (let j = 0; reste < 0 && j < 10 * ordre.length; j++) {      // sécurité (arrondis)
    const i = ordre[ordre.length - 1 - (j % ordre.length)];
    if (entiers[i] > minimums[i]) { entiers[i]--; reste++; }
  }
  return reste === 0 ? entiers : null;
}
const copieScenario = sc => Object.assign({}, sc, { scenes: sc.scenes.map(s => Object.assign({}, s)) });

/* Règle les durées des scènes de motif pour que le scénario dure exactement « cible » images. */
function ajusterDurees(scenario, cible) {
  const sc = copieScenario(scenario);
  const reglables = sc.scenes.map((s, i) => (ajustable(s) ? i : -1)).filter(i => i >= 0);
  const fixe = sc.scenes.reduce((s, scene) => s + (ajustable(scene) ? 0 : dureeScene(scene)), 0);
  if (!reglables.length) return { scenario: sc, ok: fixe === cible };
  const res = repartir(reglables.map(i => sc.scenes[i].images), reglables.map(i => minimumScene(sc.scenes[i])), cible - fixe);
  if (!res) return { scenario: sc, ok: false };
  reglables.forEach((i, j) => { sc.scenes[i].images = res[j]; });
  return { scenario: sc, ok: true };
}

/* « Ajuster au budget » : réduit proportionnellement les scènes de motif pour remplir
 * exactement les 256 images, sans passer sous leurs minimums. */
function ajusterAuBudget(scenario) {
  const L = longueurScenario(scenario);
  if (L <= IMAGES_MAX) return { scenario, ok: true, change: false, message: `Le scénario tient dans le budget : ${L} / ${IMAGES_MAX} images.` };
  const r = ajusterDurees(scenario, IMAGES_MAX);
  if (r.ok) return { scenario: r.scenario, ok: true, change: true, message: `Durées réduites proportionnellement : ${L} → ${IMAGES_MAX} images (${formaterSecondes(IMAGES_MAX)}).` };
  const sc = copieScenario(scenario);
  sc.scenes.forEach(s => { if (ajustable(s)) s.images = minimumScene(s); });
  const L2 = longueurScenario(sc);
  return {
    scenario: sc, ok: false, change: L2 !== L,
    message: `Impossible de tenir dans ${IMAGES_MAX} images : même au minimum, le scénario dure ${L2} images (${formaterSecondes(L2)}). `
      + 'Les textes et les images personnalisées ont une durée fixe : accélérez un texte ou retirez une scène.',
  };
}

/* Bouclage sans coupure : la durée doit diviser 256 (1, 2, 4… 128 ou 256 images).
 * Propose la durée la plus proche qui le permet, et le scénario ajusté. Rend null si rien à faire. */
const DUREES_BOUCLE = [1, 2, 4, 8, 16, 32, 64, 128, 256];
function proposerBouclage(scenario) {
  const L = longueurScenario(scenario);
  if ((FINS[scenario.fin] ? scenario.fin : 'boucler') !== 'boucler' || L === 0 || L >= IMAGES_MAX || IMAGES_MAX % L === 0) return null;
  const constat = `Le scénario dure ${L} images (${formaterSecondes(L)}). ${IMAGES_MAX} n'est pas un multiple de ${L} : `
    + 'en boucle, la dernière répétition serait coupée.';
  const candidats = DUREES_BOUCLE.slice().sort((a, b) => Math.abs(a - L) - Math.abs(b - L) || b - a);
  for (const cible of candidats) {
    const r = ajusterDurees(scenario, cible);
    if (r.ok) {
      const fois = IMAGES_MAX / cible;
      return {
        cible, scenario: r.scenario, ok: true,
        message: `${constat} Durée proposée : ${cible} images (${formaterSecondes(cible)}), `
          + (fois === 1 ? 'qui remplit exactement le cycle.' : `répétée exactement ${fois} fois par cycle.`),
      };
    }
  }
  return { cible: null, scenario, ok: false, message: `${constat} Aucune durée possible ne boucle sans coupure (scènes à durée fixe) : choisissez plutôt « ${FINS.tenir} » ou « ${FINS.noir} ».` };
}

/* ------------------------------------------------------------------ */
/* Ouvrir un .bin, enregistrer et rouvrir un projet                    */
/* ------------------------------------------------------------------ */
/* Plus petite période p (diviseur de la longueur) telle que la suite se répète tous les p. */
function periode(suite) {
  for (let p = 1; p < suite.length; p++) {
    if (suite.length % p) continue;
    let ok = true;
    for (let i = p; i < suite.length && ok; i++) if (!egal(suite[i], suite[i - p])) ok = false;
    if (ok) return p;
  }
  return suite.length;
}
/* Relit un feu_pharmacie_8192.bin : ses 256 images deviennent une scène d'images personnalisées
 * (réduite à sa période, avec la fin « boucler », pour retrouver exactement le même fichier). */
function scenarioDepuisFichier(bin, reglages) {
  if (!bin || bin.length !== TAILLE_FICHIER) throw new Error(`Fichier de ${bin ? bin.length : 0} octets : il en faut exactement ${TAILLE_FICHIER}.`);
  const images = Array.from({ length: IMAGES_MAX }, (_, k) => decoderFichierUnique(bin, k, reglages));
  const p = periode(images);
  return { nom: 'Fichier importé', scenes: [nouvelleScene(visuelImages(images.slice(0, p), 'Images du fichier importé'))], fin: 'boucler' };
}

/* Images <-> liste compacte [[grille en hexadécimal, nombre d'images], ...] */
function compresserImages(images) {
  const out = [];
  for (const g of images) {
    const h = versHex(g), dernier = out[out.length - 1];
    if (dernier && dernier[0] === h) dernier[1]++; else out.push([h, 1]);
  }
  return out;
}
function deplierImages(liste, max = 4 * IMAGES_MAX) {
  if (!Array.isArray(liste)) throw new Error('Liste d\'images invalide');
  const out = [];
  for (const [h, n] of liste) for (let k = 0; k < Math.max(1, n | 0) && out.length < max; k++) out.push(depuisHex(String(h)));
  return out;
}
function serialiserScenario(sc) {
  return {
    nom: sc.nom, fin: sc.fin,
    scenes: sc.scenes.map(s => {
      const v = s.visuel;
      const visuel = v.type === 'motif' ? { type: 'motif', nom: v.nom, grille: versHex(v.grille) }
        : v.type === 'images' ? { type: 'images', nom: v.nom, images: compresserImages(v.images) }
          : { type: 'texte', texte: v.texte, police: v.police };
      const o = { visuel, effet: s.effet, parametres: s.parametres, images: s.images };
      if (s.sortie) o.sortie = s.sortie;
      if (s.calque) o.calque = s.calque;
      return o;
    }),
  };
}
function scenarioDepuisDonnees(obj) {
  if (!obj || !Array.isArray(obj.scenes)) throw new Error('Scénario invalide : liste de scènes absente');
  const scenes = obj.scenes.map((s, i) => {
    const v = s && s.visuel;
    if (!v) throw new Error(`Scène ${i + 1} : visuel absent`);
    if (v.type === 'images') return nouvelleScene(visuelImages(deplierImages(v.images), v.nom));
    if (v.type === 'texte') return nouvelleScene(visuelTexte(v.texte, POLICES[v.police] ? v.police : 'normal'), s.effet, (s.parametres || {}));
    if (v.type === 'motif') return nouvelleScene(visuelMotif(depuisHex(String(v.grille)), v.nom), s.effet, { parametres: s.parametres, images: s.images, sortie: s.sortie, calque: s.calque });
    throw new Error(`Scène ${i + 1} : visuel inconnu (${v.type})`);
  });
  return { nom: String(obj.nom || 'Scénario'), description: obj.description || '', scenes, fin: FINS[obj.fin] ? obj.fin : 'boucler' };
}
const scenariosExemples = donnees => donnees.exemples.map(scenarioDepuisDonnees);
/* Pictogrammes 16×16 dessinés LED par LED (src/defauts.json) : { categorie, nom, grille }. */
const pictogrammesDe = donnees => (donnees.pictogrammes || []).map(p => ({ categorie: String(p.categorie), nom: String(p.nom), grille: depuisHex(String(p.grille)) }));

const FORMAT_PROJET = 'pharmaled-3';          // pharmaled-3 : sortie et calque des scènes de motif
const FORMATS_LUS = ['pharmaled-2', 'pharmaled-3'];
const CLES_ORIENTATION = ['miroir', 'flipX', 'flipY', 'transpose', 'colsActiveBas'];
function serialiserProjet(scenario, reglages) {
  const r = {}; for (const k of CLES_ORIENTATION) r[k] = reglages[k];
  return { format: FORMAT_PROJET, versionReglages: VERSION_REGLAGES, reglages: r, scenario: serialiserScenario(scenario) };
}
/* Rouvre un projet. Les réglages d'orientation d'un projet antérieur à la validation dans Proteus
 * sont ignorés (orientationIgnoree). Un projet de l'ancien format (« pharmaled-1 », 4 animations)
 * est repris par sa première animation, en images personnalisées. */
function chargerProjet(obj) {
  if (!obj || typeof obj !== 'object') throw new Error('Fichier de projet invalide');
  const reglages = JSON.parse(JSON.stringify(REGLAGES_DEFAUT));
  let orientationIgnoree = false;
  if (obj.reglages) {
    if (obj.versionReglages === VERSION_REGLAGES) { for (const k of CLES_ORIENTATION) if (k in obj.reglages) reglages[k] = obj.reglages[k]; }
    else orientationIgnoree = true;
  }
  if (FORMATS_LUS.includes(obj.format)) return { scenario: scenarioDepuisDonnees(obj.scenario), reglages, orientationIgnoree, avertissements: [] };
  // ancien format : clés « banques » et « frames » de pharmaled-1, lues ici pour la migration seulement
  if (obj.format === 'pharmaled-1' && Array.isArray(obj.banques) && obj.banques.length) {
    const anc = obj.banques[0], nom = String(anc.nom || 'Ancienne animation');
    const images = deplierImages(anc.frames || []).slice(0, IMAGES_MAX);
    const choix = obj.reglages && { boucle: 'boucler', tenir: 'tenir', eteint: 'noir' }[obj.reglages.remplissage];
    const fin = choix || (images.length && IMAGES_MAX % images.length === 0 ? 'boucler' : 'tenir');
    return {
      scenario: { nom, description: '', scenes: images.length ? [nouvelleScene(visuelImages(images, nom))] : [], fin },
      reglages, orientationIgnoree,
      avertissements: obj.banques.length > 1 ? [`Projet de l'ancien format : seule la première des ${obj.banques.length} animations (« ${nom} ») est reprise.`] : [],
    };
  }
  throw new Error('Format de projet non reconnu');
}

/* ------------------------------------------------------------------ */
/* Texte : police 5x7 complète et étendue (accents, symboles, émojis) */
/* ------------------------------------------------------------------ */
const POLICE = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '10001', '11001', '10101', '10011', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'],
  '.': ['0', '0', '0', '0', '0', '0', '1'],
  ',': ['00', '00', '00', '00', '01', '01', '10'],
  '!': ['1', '1', '1', '1', '1', '0', '1'],
  '?': ['01110', '10001', '00001', '00010', '00100', '00000', '00100'],
  "'": ['1', '1', '0', '0', '0', '0', '0'],
  '"': ['101', '101', '000', '000', '000', '000', '000'],
  '-': ['0000', '0000', '0000', '1111', '0000', '0000', '0000'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  ':': ['0', '0', '1', '0', '0', '1', '0'],
  ';': ['00', '00', '01', '00', '00', '01', '10'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '(': ['001', '010', '100', '100', '100', '010', '001'],
  ')': ['100', '010', '001', '001', '001', '010', '100'],
  '&': ['01100', '10010', '10100', '01000', '10101', '10010', '01101'],
  '@': ['01110', '10001', '10111', '10101', '10111', '10000', '01111'],
  '#': ['01010', '01010', '11111', '01010', '11111', '01010', '01010'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  '=': ['0000', '0000', '1111', '0000', '1111', '0000', '0000'],
  '*': ['00000', '10101', '01110', '11111', '01110', '10101', '00000'],
  '_': ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
  '<': ['0001', '0010', '0100', '1000', '0100', '0010', '0001'],
  '>': ['1000', '0100', '0010', '0001', '0010', '0100', '1000'],
  '€': ['00111', '01000', '11110', '01000', '11110', '01000', '00111'],
  '°': ['010', '101', '010', '000', '000', '000', '000'],
  '♥': ['01010', '11111', '11111', '11111', '01110', '00100', '00000'],
  'Œ': ['01111', '10100', '10100', '10111', '10100', '10100', '01111'],
  'Æ': ['01111', '10100', '10100', '11111', '10100', '10100', '10111'],
  'Ç': ['01110', '10001', '10000', '10000', '10001', '01110', '00100'],
};
const ACCENTS = { aigu: ['00010', '00100'], grave: ['01000', '00100'], circ: ['00100', '01010'], trema: ['00000', '01010'] };
const LETTRES_ACCENTUEES = {
  'À': ['A', 'grave'], 'Â': ['A', 'circ'], 'Ä': ['A', 'trema'], 'É': ['E', 'aigu'], 'È': ['E', 'grave'],
  'Ê': ['E', 'circ'], 'Ë': ['E', 'trema'], 'Î': ['I', 'circ'], 'Ï': ['I', 'trema'], 'Ô': ['O', 'circ'],
  'Ö': ['O', 'trema'], 'Ù': ['U', 'grave'], 'Û': ['U', 'circ'], 'Ü': ['U', 'trema'], 'Ÿ': ['Y', 'trema'],
};
const EQUIVALENTS = { '’': "'", '‘': "'", '«': '"', '»': '"', '“': '"', '”': '"', '–': '-', '—': '-', '…': '...', '❤': '♥', '♡': '♥', '\u00A0': ' ' };   // \u00A0 : espace insécable

/* Emojis d'expressions faciales 16x16 : contour du visage commun + traits */
const VISAGE = ['.....######.....', '...##......##...', '..#..........#..', '.#............#.', '.#............#.',
  '#..............#', '#..............#', '#..............#', '#..............#', '#..............#',
  '#..............#', '.#............#.', '.#............#.', '..#..........#..', '...##......##...', '.....######.....'];
const YEUX = { 4: '....##....##....', 5: '....##....##....', 6: '....##....##....' };
const SOURIRE = { 9: '...#........#...', 10: '....#......#....', 11: '.....######.....' };
const GRAND_SOURIRE = { 9: '...##########...', 10: '....#......#....', 11: '.....######.....' };
const MOUE = { 10: '.....######.....', 11: '....#......#....', 12: '...#........#...' };
const EMOJIS = [
  { nom: 'content', titre: 'Content', car: '🙂', traits: { ...YEUX, ...SOURIRE } },
  { nom: 'sourire', titre: 'Grand sourire', car: '😀', traits: { ...YEUX, ...GRAND_SOURIRE } },
  { nom: 'rire', titre: 'Mort de rire', car: '😂', traits: { 4: '.....#....#.....', 5: '....#.#..#.#....', 6: '..#..........#..', 7: '..#..........#..', 8: '...##########...', 9: '...##########...', 10: '....########....', 11: '.....######.....' } },
  { nom: 'clin', titre: "Clin d'œil", car: '😉', traits: { 4: '....##..........', 5: '....##...####...', 6: '....##..........', ...SOURIRE } },
  { nom: 'triste', titre: 'Triste', car: '🙁', traits: { ...YEUX, ...MOUE } },
  { nom: 'pleure', titre: 'Pleure', car: '😢', traits: { ...YEUX, 7: '............#...', 8: '...........###..', 9: '...........###..', ...MOUE } },
  { nom: 'colere', titre: 'En colère', car: '😠', traits: { 3: '...#........#...', 4: '....##....##....', 5: '....##....##....', 6: '....##....##....', 10: '....########....', 11: '...#........#...' } },
  { nom: 'surpris', titre: 'Surpris', car: '😮', traits: { 3: '....##....##....', ...YEUX, 9: '......####......', 10: '.....#....#.....', 11: '.....#....#.....', 12: '......####......' } },
  { nom: 'amoureux', titre: 'Amoureux', car: '😍', traits: { 3: '...#.#....#.#...', 4: '..#####..#####..', 5: '...###....###...', 6: '....#......#....', ...GRAND_SOURIRE } },
  { nom: 'bisou', titre: 'Bisou', car: '😘', traits: { 4: '....##..........', 5: '....##...####...', 6: '....##..........', 9: '.......##.......', 10: '.........#......', 11: '.......##.......', 12: '.........#..#.#.', 13: '...........###..' } },
  { nom: 'langue', titre: 'Tire la langue', car: '😛', traits: { ...YEUX, 9: '...##########...', 10: '........###.....', 11: '........###.....', 12: '.........#......' } },
  { nom: 'cool', titre: 'Cool (lunettes)', car: '😎', traits: { 4: '..############..', 5: '..#####..#####..', 6: '...###....###...', 10: '....#......#....', 11: '.....######.....' } },
  { nom: 'neutre', titre: 'Neutre', car: '😐', traits: { ...YEUX, 10: '....########....' } },
  { nom: 'endormi', titre: 'Endormi', car: '😴', traits: { 2: '.........###....', 3: '..........#.....', 4: '.........###....', 6: '...###....###...', 10: '.......##.......', 11: '.......##.......' } },
  { nom: 'confus', titre: 'Confus', car: '😕', traits: { ...YEUX, 10: '..........##....', 11: '.......###......', 12: '....###.........' } },
  { nom: 'masque', titre: 'Masque (malade)', car: '😷', traits: { 4: '....##....##....', 5: '....##....##....', 8: '.##############.', 9: '..#..........#..', 10: '..############..', 11: '...#........#...', 12: '....########....' } },
];
function grilleEmoji(e) {
  const g = vide();
  for (let r = 0; r < N; r++) {
    const t = e.traits[r] || '';
    for (let k = 0; k < N; k++) if (VISAGE[r][k] === '#' || t[k] === '#') g[r * N + k] = 1;
  }
  return g;
}
const EMOJI_PAR_CAR = {};
EMOJIS.forEach(e => { e.grille = grilleEmoji(e); EMOJI_PAR_CAR[e.car] = e; });

/* Decoupe un texte en elements affichables : caracteres de la police ou emojis */
function elementsTexte(texte) {
  const out = [], inconnus = [];
  // \uFE0E \uFE0F : sélecteurs de variante ; \u200D : liant d'émoji (invisibles, ignorés)
  for (let ch of Array.from(String(texte).replace(/[\uFE0E\uFE0F\u200D]/g, ''))) {
    if (EMOJI_PAR_CAR[ch]) { out.push({ emoji: EMOJI_PAR_CAR[ch] }); continue; }
    if (EQUIVALENTS[ch]) { for (const c of EQUIVALENTS[ch]) out.push({ car: c }); continue; }
    if (ch === '\n' || ch === '\t') ch = ' ';
    let c = ch.toUpperCase();
    if (!POLICE[c] && !LETTRES_ACCENTUEES[c]) {
      const base = c.normalize('NFD').replace(/[\u0300-\u036F]/g, '');   // retire les accents combinants
      if (POLICE[base]) c = base;
      else if (c === 'SS' || ch === 'ß') { out.push({ car: 'S' }, { car: 'S' }); continue; }
      else { inconnus.push(ch); continue; }
    }
    out.push({ car: c });
  }
  return { elements: out, inconnus: [...new Set(inconnus)] };
}
const POLICES = { normal: 'Haute (5×14)', gras: 'Grasse (10×14)', petit: 'Petite (5×7)' };
/* Colonne de 16 LED (bit = ligne) pour chaque element. */
function glypheColonnes(el, police, avecAccent) {
  if (el.emoji) {
    const cols = [];
    for (let k = 0; k < N; k++) { const c = new Uint8Array(N); for (let r = 0; r < N; r++) c[r] = el.emoji.grille[r * N + k]; cols.push(c); }
    return cols;
  }
  let base = el.car, accent = null;
  if (LETTRES_ACCENTUEES[base]) [base, accent] = LETTRES_ACCENTUEES[base];
  const g = POLICE[base], larg = g[0].length, ex = police === 'gras' ? 2 : 1, ey = police === 'petit' ? 1 : 2;
  const haut = police === 'petit' ? 5 : (avecAccent ? 2 : 1);
  const cols = [];
  for (let x = 0; x < larg; x++) for (let rx = 0; rx < ex; rx++) {
    const c = new Uint8Array(N);
    for (let y = 0; y < 7; y++) if (g[y][x] === '1') for (let ry = 0; ry < ey; ry++) c[haut + y * ey + ry] = 1;
    if (accent) {
      const a = ACCENTS[accent], ax = x - Math.floor((larg - 5) / 2);
      const r0 = police === 'petit' ? haut - 3 : 0;
      for (let y = 0; y < 2; y++) if (a[y][ax] === '1') c[r0 + y] = 1;
    }
    cols.push(c);
  }
  return cols;
}
function colonnesTexte(elements, police, avecAccent = elements.some(e => e.car && LETTRES_ACCENTUEES[e.car])) {
  const cols = [];
  elements.forEach((e, i) => {
    cols.push(...glypheColonnes(e, police, avecAccent));
    if (i < elements.length - 1) for (let s = 0; s < (police === 'gras' ? 2 : 1); s++) cols.push(new Uint8Array(N));
  });
  return { cols, avecAccent };
}
/* Des colonnes (au plus 16) centrées sur l'écran. */
const grilleCentree = cols => grilleDepuisColonnes([...Array.from({ length: Math.max(0, Math.floor((N - cols.length) / 2)) }, () => new Uint8Array(N)), ...cols], 0);
function grilleDepuisColonnes(cols, depart) {
  const g = vide();
  for (let k = 0; k < N; k++) { const c = cols[depart + k]; if (c) for (let r = 0; r < N; r++) if (c[r]) g[r * N + k] = 1; }
  return g;
}

/* Vitesse du texte (docs/vision_appli.md) : défilement = images par décalage d'une colonne ;
 * lettre par lettre = images par lettre. */
const VITESSES_TEXTE = {
  lente: { nom: 'Lente', parColonne: 3, parLettre: 24, parRotation: 12 },
  normale: { nom: 'Normale', parColonne: 2, parLettre: 16, parRotation: 8 },
  rapide: { nom: 'Rapide', parColonne: 1, parLettre: 8, parRotation: 4 },
};
/* parRotation : images d'un pas de rotation (volume) ou de la chute d'une lettre. */
const EFFETS_TEXTE = {
  defilement: 'Défilement de droite à gauche',
  lettres: 'Lettre par lettre',
  lettresTracees: 'Lettre par lettre, tracée point par point',
  volume: 'Volume qui tourne',                      // formes : cube, prisme, pavé, cylindre, sur soi-même
  vertical: 'Défilement vertical (de bas en haut)',
  vague: 'Vague',
  machine: 'Machine à écrire',
  chute: 'Chute des lettres',
  deuxLignes: 'Deux lignes (petite police)',
};
const AIDES_TEXTE = {
  volume: 'Le texte posé sur les faces d\'un volume qui tourne',
  vertical: 'Les lettres, l\'une sous l\'autre, montent du bas de l\'écran',
  vague: 'Le texte défile en ondulant d\'une ou deux lignes',
  machine: 'Les lettres arrivent une à une ; le texte glisse pour laisser la place',
  chute: 'Chaque lettre tombe du haut jusqu\'à sa place',
  deuxLignes: 'Le premier mot en haut, la suite en bas ; une ligne trop large défile',
};
/* ------------------------------------------------------------------ */
/* Animations de texte C4a : volume (cube, prisme, pavé, cylindre, sur */
/* soi-même), défilement vertical, vague, machine à écrire, chute,     */
/* deux lignes. Tout est calculé au plus proche : aucun flou.          */
/* ------------------------------------------------------------------ */
const FORMES_VOLUME = { cube: 'Cube', prisme: 'Prisme', pave: 'Pavé', cylindre: 'Cylindre', soi: 'Sur soi-même' };
const AIDES_FORMES = {
  cube: '4 faces : à chaque quart de tour, la face qui part s\'écrase pendant que la suivante grandit',
  prisme: '3 faces : un tiers de tour (120°) d\'une face à la suivante',
  pave: 'Une face large (le mot) alterne avec une face étroite qui porte un repère (« + » ou 1 à 2 caractères)',
  cylindre: 'Le texte entier, enroulé sur un tambour qui tourne : colonnes larges au centre, comprimées vers les bords',
  soi: 'Le bloc affiché fait un tour complet sur lui-même',
};
const AXES_VOLUME = { horizontal: 'Horizontal', vertical: 'Vertical' };
const SENS_VOLUME = { gauche: 'Vers la gauche', droite: 'Vers la droite', haut: 'Vers le haut', bas: 'Vers le bas' };
const SENS_PAR_AXE = { horizontal: ['gauche', 'droite'], vertical: ['haut', 'bas'] };
const axeDuSens = sens => (sens === 'haut' || sens === 'bas' ? 'vertical' : 'horizontal');
const FACES_VOLUME = { lettre: 'Par lettre', mot: 'Par mot', phrase: 'Phrase entière' };
const DOS_VOLUME = { miroir: 'Dos en miroir', lisible: 'Dos lisible' };
/* Réglages d'une animation de texte (seul le volume en a, en plus de la vitesse). Les valeurs
 * inconnues sont remplacées par le défaut ; « phrase entière » n'existe que pour « sur soi-même ». */
function parametresTexte(effet, p = {}) {
  if (effet !== 'volume') return {};
  const q = {
    forme: FORMES_VOLUME[p.forme] ? p.forme : 'cube',
    sens: SENS_VOLUME[p.sens] ? p.sens : 'gauche',
    faces: FACES_VOLUME[p.faces] ? p.faces : 'lettre',
    dos: DOS_VOLUME[p.dos] ? p.dos : 'miroir',
    repere: typeof p.repere === 'string' && p.repere.trim() ? Array.from(p.repere.trim()).slice(0, 2).join('') : '+',
  };
  if (q.faces === 'phrase' && q.forme !== 'soi') q.faces = 'lettre';
  return q;
}
const blancs = n => Array.from({ length: n }, () => new Uint8Array(N));
const colonnesDe = g => Array.from({ length: N }, (_, c) => { const col = new Uint8Array(N); for (let r = 0; r < N; r++) col[r] = g[r * N + c]; return col; });
/* Une face : 16 colonnes (ou moins pour la face étroite du pavé, alors centrée). */
const grilleFace = cols => (cols.length >= N ? grilleDepuisColonnes(cols, 0) : grilleCentree(cols));
/* Les faces d'un texte, en grilles 16×16 : une par lettre (une espace donne une face noire) ou une
 * par mot. Un mot de plus de 16 colonnes ne tient pas sur une face : refus expliqué. */
function facesTexte(elements, police, parMot) {
  const avecAccent = elements.some(e => e.car && LETTRES_ACCENTUEES[e.car]);
  if (!parMot) return { faces: elements.map(e => (e.car === ' ' ? vide() : grilleCentree(glypheColonnes(e, police, avecAccent)))) };
  const mots = []; let mot = [];
  for (const e of elements) { if (e.car === ' ') { if (mot.length) mots.push(mot); mot = []; } else mot.push(e); }
  if (mot.length) mots.push(mot);
  const faces = [];
  for (const m of mots) {
    const { cols } = colonnesTexte(m, police, avecAccent);
    if (cols.length > N) {
      const texte = m.map(e => (e.emoji ? e.emoji.car : e.car)).join('');
      return { erreur: `« ${texte} » fait ${cols.length} colonnes : une face n'en a que ${N} (2 lettres au plus dans cette police). Choisissez « par lettre ».` };
    }
    faces.push(grilleCentree(cols));
  }
  return { faces };
}
/* Projection d'un volume (prisme droit) qui tourne autour de son axe. sommets : la section [x, z]
 * (x vers la droite, z vers le spectateur) ; la face i va du sommet i au sommet i + 1, la face 0 est
 * de face. faces[i] : ses colonnes, de gauche à droite (null : face noire). angle en radians,
 * positif = vers la gauche. Projection orthogonale ; si le volume déborde de l'écran, il est réduit
 * pour tenir dans les 16 colonnes. Une face est visible si elle se projette de gauche à droite.
 * Une face vue de biais est plus étroite que ses colonnes : chaque colonne de la face est posée sur
 * la colonne de LED où tombe son milieu (plusieurs peuvent tomber sur la même, on les superpose).
 * Ainsi aucun trait n'est perdu pendant la rotation (la jambe d'un P, par exemple). Une face plus
 * étroite qu'une demi-colonne de LED n'est pas dessinée (on la voit par la tranche). */
function projeterVolume(sommets, faces, angle) {
  const c = Math.cos(angle), s = Math.sin(angle), xs = sommets.map(([x, z]) => x * c - z * s);
  const k = Math.min(1, (N / 2) / Math.max(...xs.map(Math.abs))), g = vide();
  for (let i = 0; i < xs.length; i++) {
    const a = xs[i], b = xs[(i + 1) % xs.length], contenu = faces[i];
    if ((b - a) * k < 0.5 || !contenu) continue;            // face cachée (vue de dos), noire, ou vue par la tranche
    for (let j = 0; j < contenu.length; j++) {
      const milieu = a + (b - a) * (j + 0.5) / contenu.length, col = Math.floor(milieu * k + N / 2);
      if (col < 0 || col >= N) continue;
      for (let r = 0; r < N; r++) if (contenu[j][r]) g[r * N + col] = 1;
    }
  }
  return g;
}
const RAC3 = Math.sqrt(3);
const SECTIONS = {
  cube: { sommets: [[-8, 8], [8, 8], [8, -8], [-8, -8]], pas: Math.PI / 2 },
  prisme: { sommets: [[-8, 8 / RAC3], [8, 8 / RAC3], [0, -16 / RAC3]], pas: 2 * Math.PI / 3 },   // triangle équilatéral de côté 16
};
const sectionPave = profondeur => ({ sommets: [[-8, profondeur / 2], [8, profondeur / 2], [8, -profondeur / 2], [-8, -profondeur / 2]], pas: Math.PI / 2 });
const BLOC = sectionPave(2).sommets;                       // « sur soi-même » : un bloc de 2 colonnes d'épaisseur
/* Le profil d'une face (vue de côté) : une ligne est allumée si une LED de cette ligne l'est. */
const profil = cols => { const p = new Uint8Array(N); for (const col of cols) for (let r = 0; r < N; r++) p[r] |= col[r]; return p; };
/* Une suite de faces, de rotation en rotation : chaque face est tenue, puis le volume tourne d'un pas
 * (vers la gauche : la face suivante vient de la droite). La face k est posée sur la face (±k mod n)
 * du volume : sur le pavé, les faces larges et étroites alternent d'elles-mêmes. */
function etapesTour(items, section, gauche, v) {
  const n = section.sommets.length, out = [], R = v.parRotation;
  const place = k => (((gauche ? k : -k) % n) + n) % n;
  items.forEach((it, k) => {
    if (k > 0) {
      const faces = Array(n).fill(null); faces[place(k - 1)] = items[k - 1]; faces[place(k)] = it;
      for (let j = 1; j < R; j++) out.push(etape(projeterVolume(section.sommets, faces, (gauche ? 1 : -1) * section.pas * (k - 1 + j / R))));
    }
    out.push(etape(grilleFace(it), v.parLettre));
  });
  return out;
}
/* « Sur soi-même » : chaque face est tenue, fait un tour complet (4 × parRotation images), est tenue
 * à nouveau ; une image noire sépare deux faces. Le dos est la face vue de derrière (en miroir), ou
 * la face elle-même (« dos lisible »). Un tour complet revient exactement à l'image de départ. */
const facesBloc = (it, dos) => { const p = [profil(it)]; return [it, p, dos === 'miroir' ? it.slice().reverse() : it, p]; };
function etapesSurSoi(items, gauche, v, dos) {
  const T = 4 * v.parRotation, demi = Math.max(1, Math.round(v.parLettre / 2)), out = [];
  items.forEach((it, k) => {
    if (k > 0) out.push(etape(vide(), 1));
    if (!it.some(col => col.some(x => x))) { out.push(etape(vide(), v.parLettre)); return; }      // espace
    const faces = facesBloc(it, dos);
    out.push(etape(grilleFace(it), demi));
    for (let t = 1; t < T; t++) out.push(etape(projeterVolume(BLOC, faces, (gauche ? 1 : -1) * 2 * Math.PI * t / T)));
    out.push(etape(grilleFace(it), demi));
  });
  return out;
}
/* Cylindre : la bande (le texte entier et un blanc de 6 colonnes) fait le tour d'un tambour. La
 * colonne de la bande vue à l'abscisse x est celle de l'angle asin(x / R) + rotation : larges au
 * centre (une LED par colonne de texte), comprimées vers les bords. Le rayon R est celui pour lequel
 * la bande fait exactement le tour (au moins 8 : le tambour remplit l'écran). Un tour complet montre
 * toutes les colonnes du texte ; une colonne de plus toutes les parColonne images. */
function projeterCylindre(bande, angle) {
  const M = bande.length, R = Math.max(N / 2, M / (2 * Math.PI)), g = vide();
  for (let col = 0; col < N; col++) {
    const x = col + 0.5 - N / 2;
    if (Math.abs(x) >= R) continue;
    const u = (Math.asin(x / R) + angle) / (2 * Math.PI) * M + 1e-9, j = ((Math.floor(u) % M) + M) % M;
    for (let r = 0; r < N; r++) g[r * N + col] = bande[j][r];
  }
  return g;
}
function etapesCylindre(bande, gauche, v) {
  const M = bande.length, R = Math.max(N / 2, M / (2 * Math.PI)), depart = Math.asin((N / 2 - 0.5) / R), out = [];
  for (let t = 0; t < M; t++) out.push(etape(projeterCylindre(bande, depart + (gauche ? t : -t) * 2 * Math.PI / M), v.parColonne));
  return out;
}
/* Les lettres empilées de haut en bas (chacune centrée), en lignes de 16 LED : pour le défilement
 * vertical et le cylindre vertical. Deux lignes vides séparent deux lettres ; une espace vaut une
 * demi-lettre. */
function pileLettres(faces) {
  let lo = N, hi = -1;
  for (const g of faces) for (let i = 0; i < N * N; i++) if (g[i]) { lo = Math.min(lo, i / N | 0); hi = Math.max(hi, i / N | 0); }
  if (hi < 0) return [];
  lo = Math.max(0, lo - 1); hi = Math.min(N - 1, hi + 1);
  const out = [];
  for (const g of faces) {
    if (!compte(g)) { out.push(...blancs(Math.ceil((hi - lo + 1) / 2))); continue; }
    for (let r = lo; r <= hi; r++) out.push(g.slice(r * N, r * N + N));
  }
  return out;
}
function etapesVolume(elements, police, v, q) {
  const vertical = axeDuSens(q.sens) === 'vertical', gauche = q.sens === 'gauche' || q.sens === 'haut';
  const versRendu = g => colonnesDe(vertical ? transposer(g) : g), depuisRendu = g => (vertical ? transposer(g) : g);
  const rendre = etapes => ({ etapes: etapes.map(e => etape(depuisRendu(e.grille), e.images)) });
  if (q.forme === 'cylindre') {
    const bande = vertical ? pileLettres(facesTexte(elements, police, false).faces) : colonnesTexte(elements, police).cols;
    return rendre(etapesCylindre([...bande, ...blancs(6)], gauche, v));
  }
  if (q.forme === 'soi' && q.faces === 'phrase') {           // la phrase défile PENDANT que le bloc tourne
    const { cols } = colonnesTexte(elements, police), bande = [...blancs(N), ...cols, ...blancs(N)], T = 4 * v.parRotation, out = [];
    for (let t = 0; t < (bande.length - N + 1) * v.parColonne; t++) {
      const faces = facesBloc(versRendu(grilleDepuisColonnes(bande, Math.floor(t / v.parColonne))), q.dos);
      out.push(etape(projeterVolume(BLOC, faces, (gauche ? 1 : -1) * 2 * Math.PI * (t % T) / T)));
    }
    return rendre(out);
  }
  const f = facesTexte(elements, police, q.faces === 'mot');
  if (f.erreur) return f;
  const items = f.faces.map(versRendu);
  if (q.forme === 'soi') return rendre(etapesSurSoi(items, gauche, v, q.dos));
  if (q.forme !== 'pave') return rendre(etapesTour(items, SECTIONS[q.forme], gauche, v));
  // pavé : la face étroite porte le repère (petite police), entre deux faces larges
  const reps = versRendu(grilleCentree(colonnesTexte(elementsTexte(q.repere).elements, 'petit').cols));
  let a = reps.findIndex(col => col.some(x => x)), b = reps.length - 1 - [...reps].reverse().findIndex(col => col.some(x => x));
  if (a < 0) { a = 7; b = 8; }
  const etroite = reps.slice(Math.max(0, a - 1), Math.min(N, b + 2)), suite = [];
  items.forEach((it, k) => { if (k) suite.push(etroite); suite.push(it); });
  return rendre(etapesTour(suite, sectionPave(etroite.length), gauche, v));
}
/* Défilement vertical : les lettres, empilées, montent du bas de l'écran et sortent par le haut. */
function etapesVertical(elements, police, v) {
  const bande = [...blancs(N), ...pileLettres(facesTexte(elements, police, false).faces), ...blancs(N)], out = [];
  for (let p = 0; p <= bande.length - N; p++) out.push(etape(transposer(grilleDepuisColonnes(bande, p)), v.parColonne));
  return { etapes: out };
}
/* Vague : le défilement, chaque colonne décalée d'une ligne (deux en petite police) vers le haut ou
 * le bas selon une onde qui avance avec le temps. */
function etapesVague(elements, police, v) {
  const { cols } = colonnesTexte(elements, police), bande = [...blancs(N), ...cols, ...blancs(N)];
  const A = police === 'petit' ? 2 : 1, out = [];
  for (let t = 0; t < (bande.length - N + 1) * v.parColonne; t++) {
    const d = Math.floor(t / v.parColonne), g = vide();
    for (let c = 0; c < N; c++) {
      const col = bande[d + c], dy = Math.round(A * Math.sin(2 * Math.PI * ((d + c) / 16 - t / 24)));
      for (let r = 0; r < N; r++) if (col[r] && r + dy >= 0 && r + dy < N) g[(r + dy) * N + c] = 1;
    }
    out.push(etape(g));
  }
  return { etapes: out };
}
/* Machine à écrire (et chute) : les lettres arrivent une à une, de gauche à droite ; quand la suivante
 * ne tient plus, le texte glisse vers la gauche pour lui laisser la place. Chute : chaque lettre tombe
 * du haut de l'écran jusqu'à sa place (parRotation images). */
function etapesSaisie(elements, police, v, tombe) {
  const avecAccent = elements.some(e => e.car && LETTRES_ACCENTUEES[e.car]), cols = [], blocs = [];
  elements.forEach((e, i) => {
    const debut = cols.length; cols.push(...glypheColonnes(e, police, avecAccent));
    blocs.push({ debut, fin: cols.length, espace: e.car === ' ' });
    if (i < elements.length - 1) cols.push(...blancs(police === 'gras' ? 2 : 1));
  });
  const vue = (k, o, dy = 0) => {
    const g = vide(), fin = k >= 0 ? blocs[k].fin : 0, debutK = k >= 0 ? blocs[k].debut : 0;
    for (let c = 0; c < N; c++) {
      const i = o + c; if (i >= fin) continue;
      const decal = i >= debutK ? dy : 0;
      for (let r = 0; r < N; r++) if (cols[i][r] && r + decal >= 0) g[(r + decal) * N + c] = 1;
    }
    return g;
  };
  const frappe = Math.max(1, Math.round(v.parLettre / 2)), out = [];
  let o = 0;
  blocs.forEach((b, k) => {
    while (b.fin - o > N) { o++; out.push(etape(vue(k - 1, o), v.parColonne)); }
    if (tombe && !b.espace) for (let j = 1; j < v.parRotation; j++) out.push(etape(vue(k, o, Math.round(-N + N * j / v.parRotation))));
    out.push(etape(vue(k, o), frappe));
  });
  out.push(etape(vue(blocs.length - 1, o), v.parLettre));
  return { etapes: out };
}
/* Deux lignes (petite police) : le premier mot en haut (lignes 1 à 7), la suite en bas (lignes 9 à 15).
 * Une ligne qui tient dans l'écran reste centrée ; une ligne plus large défile, l'autre reste fixe. */
function etapesDeuxLignes(elements, v) {
  const i = elements.findIndex(e => e.car === ' ');
  const lignes = (i < 0 ? [elements] : [elements.slice(0, i), elements.slice(i + 1)]).map(l => {
    let a = 0, b = l.length; while (a < b && l[a].car === ' ') a++; while (b > a && l[b - 1].car === ' ') b--;
    return l.slice(a, b);
  }).filter(l => l.length);
  const avecAccent = elements.some(e => e.car && LETTRES_ACCENTUEES[e.car]);
  const cols = lignes.map(l => colonnesTexte(l, 'petit', avecAccent).cols), decalages = lignes.length > 1 ? [-4, 4] : [0];
  const positions = Math.max(0, ...cols.map(c => (c.length > N ? c.length + N + 1 : 0)));
  const image = p => {
    const g = vide();
    cols.forEach((c, k) => {
      const bande = [...blancs(N), ...c, ...blancs(N)];
      const l = c.length > N ? grilleDepuisColonnes(bande, Math.min(p, bande.length - N)) : grilleCentree(c);
      for (let r = 0; r < N; r++) { const rr = r + decalages[k]; if (rr >= 0 && rr < N) for (let x = 0; x < N; x++) if (l[r * N + x]) g[rr * N + x] = 1; }
    });
    return g;
  };
  if (!positions) return { etapes: [etape(image(0), 4 * v.parLettre)] };
  return { etapes: Array.from({ length: positions }, (_, p) => etape(image(p), v.parColonne)) };
}

/* Étapes d'un texte. Sa durée découle de sa longueur et de la vitesse : elle ne se choisit pas.
 * Exemple : « PHARMACIE » en défilement normal = 70 positions × 2 images = 140 images = 8,96 s. */
const IMAGES_ENTREE_LETTRE = 6;                 // durée de l'effet d'entrée de chaque lettre
function etapesTexte(texte, police = 'normal', effet = 'defilement', vitesse = 'normale', entreeLettre = null, reglages = {}) {
  const v = VITESSES_TEXTE[vitesse];
  if (!v) throw new Error(`Vitesse de texte inconnue : ${vitesse}`);
  if (!EFFETS_TEXTE[effet]) throw new Error(`Effet de texte inconnu : ${effet}`);
  const { elements, inconnus } = elementsTexte(texte);
  const etapes = [];
  if (effet === 'defilement' && elements.length) {
    const { cols } = colonnesTexte(elements, police);
    const blancs = () => Array.from({ length: N }, () => new Uint8Array(N));
    const bande = [...blancs(), ...cols, ...blancs()];          // entre par la droite, sort par la gauche
    for (let d = 0; d <= bande.length - N; d++) etapes.push(etape(grilleDepuisColonnes(bande, d), v.parColonne));
  } else if (elements.length && effet !== 'lettres' && effet !== 'lettresTracees') {   // animations C4a
    const r = effet === 'volume' ? etapesVolume(elements, police, v, parametresTexte(effet, reglages))
      : effet === 'vertical' ? etapesVertical(elements, police, v)
        : effet === 'vague' ? etapesVague(elements, police, v)
          : effet === 'deuxLignes' ? etapesDeuxLignes(elements, v)
            : etapesSaisie(elements, police, v, effet === 'chute');
    if (r.erreur) return { etapes: [], inconnus, elements: elements.length, erreur: r.erreur };
    etapes.push(...r.etapes);
  } else if (elements.length) {
    const { avecAccent } = colonnesTexte(elements, police);
    for (const e of elements) {
      if (e.car === ' ') { etapes.push(etape(vide(), Math.ceil(v.parLettre / 2))); continue; }   // espace : pause
      const cols = glypheColonnes(e, police, avecAccent);
      const marge = cols.length >= N ? [] : Array.from({ length: Math.floor((N - cols.length) / 2) }, () => new Uint8Array(N));
      const g = grilleDepuisColonnes(marge.concat(cols), 0);
      if (effet === 'lettresTracees') {          // tracé rapide (6 images au plus), puis la lettre entière
        const pts = []; for (let r = 0; r < N; r++) for (let k = 0; k < N; k++) if (g[r * N + k]) pts.push([r, k]);
        const ordre = ordreTrace(pts), cur = vide(), pas = Math.max(1, Math.ceil(ordre.length / 6));
        ordre.forEach(([r, k], i) => { cur[r * N + k] = 1; if ((i + 1) % pas === 0 && i < ordre.length - 1) etapes.push(etape(copie(cur))); });
      } else if (entreeLettre && EFFETS[entreeLettre]) {   // effet d'entrée de la lettre (tracé, éclosion, rotation…)
        const n = Math.max(IMAGES_ENTREE_LETTRE, minimumEffet(entreeLettre));
        for (const img of imagesEffet(g, entreeLettre, n)) etapes.push(etape(img));
      }
      etapes.push(etape(g, v.parLettre), etape(vide(), 1));
    }
  }
  return { etapes, inconnus, elements: elements.length };
}

const PharmaLED = {
  // circuit et cœur (grille -> octets -> fichier)
  N, HORLOGE_HZ, HORLOGES_PAR_IMAGE, DUREE_IMAGE_MS, IMAGES_MAX, BUDGET_MS,
  TAILLE_ZONE, TAILLE_FICHIER, MATRICES, ZONES_FICHIER_UNIQUE, REGLAGES_DEFAUT, VERSION_REGLAGES,
  adresse, orienter, octetDeLigne, construireFichierUnique, decoderFichierUnique, verifierFichierUnique,
  imageTestOrientation, imageTestCompteur, fichierTestOrientation, fichierTestCompteur,
  // grilles
  vide, copie, versHex, depuisHex, egal, compte, contourDe,
  // visuels : image, texte, émojis
  cheminLED, OPTIONS_ANALYSE, RENDUS_IMAGE, renduDeMode, epaisseurDeRemplissage, remplissageDEpaisseur, optionsParDefaut, analyserImage, POLICE, LETTRES_ACCENTUEES, POLICES, EMOJIS, elementsTexte,
  // effets et durées
  EFFETS, EFFETS_REPETES, FAMILLES_EFFETS, effetsParFamille, autreDessin, dessinFinal, piecesDe, effetsPourRole, imagesEffet, imagesSortie, modeSortie, sansEffetVisible, minimumEffet, defautEffet, parametresEffet, QUARTS_HORAIRE, quartsDe,
  placer, transposer, normaliserVerso, refusVerso, grilleVerso, visuelVerso, imagesDefilementVerso,
  FORMES_VOLUME, AIDES_FORMES, AXES_VOLUME, SENS_VOLUME, SENS_PAR_AXE, axeDuSens, FACES_VOLUME, DOS_VOLUME, AIDES_TEXTE, parametresTexte,
  projeterVolume, projeterCylindre, grilleCentree, pictogrammesDe,
  tournerQuart, tournerGrille, retournerGrille, aminci, partiesScene, minimumMotif,
  MODES_CALQUE, HAUTEURS_CALQUE, MOTIF_SOUS_CALQUE, imagesCalque, combinerCalque, economieCalque, FORMATS_LUS, EFFETS_TEXTE, VITESSES_TEXTE, etapesTexte, deplier,
  imagesDepuisSecondes, secondesDepuisImages, formaterSecondes,
  // scénario et budget
  FINS, visuelMotif, visuelTexte, visuelImages, versAutreVisuel, avecEffetChoisi, AIDE_RETOURNEMENT, nouvelleScene, dureeScene, minimumScene, ajustable, imagesDeScene,
  longueurScenario, scenarioEffectif, deroulerScenario, decrireDeroule, decrireFin, budget, decrireBudget, listeScenes, repartir, ajusterDurees, ajusterAuBudget, DUREES_BOUCLE, proposerBouclage,
  // fichiers et projets
  periode, scenarioDepuisFichier, compresserImages, deplierImages, serialiserScenario, scenarioDepuisDonnees,
  scenariosExemples, FORMAT_PROJET, serialiserProjet, chargerProjet,
};
if (typeof module !== 'undefined') module.exports = PharmaLED;
