/* PharmaLED Studio - coeur de calcul (sans interface).
 * - Analyse d'image : fond, silhouette, contours, details -> grille 16x16
 * - Animations generees a partir d'une grille
 * - Construction / verification / decodage des EPROM du montage v2
 * Utilisable dans le navigateur et sous Node (tests).
 */
'use strict';
const N = 16;                 // ecran 16x16
const IMAGES_PAR_BANQUE = 256; // A3-A10 des EPROM de colonnes
const DUREE_IMAGE_MS = 128;    // 1 kHz : 16 balayages de 8 lignes
const BLOCS = { TL: [0, 0], TR: [0, 8], BL: [8, 0], BR: [8, 8] };
const REGLAGES_DEFAUT = {
  miroir: { TL: 'xy', TR: 'y', BL: 'x', BR: '' },   // matrices retournees sur le schema
  flipX: false, flipY: false, transpose: false,
  colsActiveBas: false, lignesActiveHaut: false,
  remplissage: 'auto',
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

  // image integrale du masque (couverture rapide)
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let ligne = 0;
    for (let x = 0; x < w; x++) { ligne += masque[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + ligne; }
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
      let forme = masque, details = detailPx;
      if (o.traitsFins) {
        const r = Math.max(1, Math.round(0.3 * Math.min(csx, csy)));
        const epaissir = m => {
          const ouvert = morpho(morpho(m, w, h, r, false), w, h, r, true), fin = new Uint8Array(P);
          for (let i = 0; i < P; i++) fin[i] = m[i] && !ouvert[i] ? 1 : 0;
          const large = morpho(fin, w, h, Math.max(1, Math.round(0.25 * Math.min(csx, csy))), true);
          const out = Uint8Array.from(m); for (let i = 0; i < P; i++) if (large[i]) out[i] = 1;
          return out;
        };
        forme = epaissir(masque);
        details = epaissir(detailPx);
      }
      const vDet = Math.max(0, 1 - o.detail / 45);     // 50 % : details nettement eteints
      for (let i = 0; i < P; i++) T[i] = forme[i] ? (details[i] && masque[i] ? vDet : (details[i] ? vDet : 1)) : 0;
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
      if (masque[i]) { if (x < mx0) mx0 = x; if (x > mx1) mx1 = x; if (y < my0) my0 = y; if (y > my1) my1 = y; }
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
    const s = otsu(lum, 256) * Math.pow(2, -o.sensibilite / 200);
    for (let i = 0; i < N * N; i++) grille[i] = lum[i] > s ? 1 : 0;
  } else if (mode === 'trame') {
    const v = Array.from(lum), lo = percentile(v, 0.02), hi = percentile(v, 0.98);
    const e = v.map(x => (x - lo) / Math.max(1, hi - lo));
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
/* Animations generees                                                 */
/* ------------------------------------------------------------------ */
const ANIMATIONS = {
  construction: 'Construction progressive (comme la croix)',
  dessin: 'Dessin point par point (comme le serpent)',
  fixe: 'Image fixe',
  contour: 'Trace du contour puis remplissage',
  balayage: 'Apparition ligne par ligne',
  centre: 'Eclosion depuis le centre',
  clignote: 'Clignotement',
  defile: 'Entree par la droite, sortie par la gauche',
  pulse: 'Battement (contour / plein)',
};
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
  // depart de chaque LED : distance au centre (amorce), puis propagation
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
function genererAnimation(g, type, maintien = 16) {
  // la duree totale est completee jusqu'a un diviseur de 256 (64, 128...) :
  // l'animation boucle alors sans saut sur le montage
  const fr = genererAnimationBrute(g, type, maintien);
  const total = fr.reduce((s, f) => s + f.rep, 0);
  let cible = 1; while (cible < total) cible *= 2;
  if (cible <= IMAGES_PAR_BANQUE) fr[fr.length - 1].rep += cible - total;
  return fr;
}
function genererAnimationBrute(g, type, maintien) {
  const F = (px, rep = 1) => ({ px, rep });
  const out = [];
  const pts = []; for (let r = 0; r < N; r++) for (let k = 0; k < N; k++) if (g[r * N + k]) pts.push([r, k]);
  if (type === 'fixe') return [F(copie(g), maintien)];
  if (type === 'construction') {
    // meme scenario que la croix de la banque 0 :
    // croissance, maintien, clignotement x3, contour, remplissage bas -> haut, maintien
    const d = distancesCroissance(g);
    let dmin = Infinity, dmax = 0;
    for (let i = 0; i < N * N; i++) if (d[i] >= 0) { dmin = Math.min(dmin, d[i]); dmax = Math.max(dmax, d[i]); }
    const etendue = dmax - dmin, etapes = Math.max(1, Math.min(12, Math.ceil(etendue) + 1));
    let prec = null;
    for (let s = 0; s < etapes; s++) {
      const f = vide(), lim = dmin + etendue * s / Math.max(1, etapes - 1) + 1e-6;
      for (let i = 0; i < N * N; i++) if (d[i] >= 0 && d[i] <= lim) f[i] = 1;
      if (prec && f.every((v, i) => v === prec[i])) { out[out.length - 1].rep += 2; continue; }
      out.push(F(f, 2)); prec = f;
    }
    out.push(F(copie(g), 12));
    for (let i = 0; i < 3; i++) out.push(F(vide(), 3), F(copie(g), 3));
    const ct = contourDe(g);
    out.push(F(copie(ct), 8));
    for (let r = N - 1; r >= 0; r--) {
      let change = false; const f = copie(out[out.length - 1].px);
      for (let k = 0; k < N; k++) if (g[r * N + k] && !f[r * N + k]) { f[r * N + k] = 1; change = true; }
      if (change) out.push(F(f));
    }
    out.push(F(copie(g), 8));
    return out;
  }
  if (type === 'dessin') {
    // trace continu point par point (comme l'enroulement du serpent)
    const ordre = ordreTrace(pts), cur = vide();
    const parFrame = Math.max(1, Math.ceil(ordre.length / 80)), rep = ordre.length / parFrame <= 50 ? 3 : 2;
    for (let i = 0; i < ordre.length; i++) {
      cur[ordre[i][0] * N + ordre[i][1]] = 1;
      if ((i + 1) % parFrame === 0 || i === ordre.length - 1) out.push(F(copie(cur), rep));
    }
    out.push(F(copie(g), maintien));
    for (let i = 0; i < 2; i++) out.push(F(vide(), 3), F(copie(g), 3));
    out.push(F(copie(g), maintien));
    return out;
  }
  if (type === 'contour') {
    const ct = contourDe(g), ordre = ordreTrace(pts.filter(([r, k]) => ct[r * N + k]));
    const pas = Math.max(1, Math.ceil(ordre.length / 32)), cur = vide();
    for (let i = 0; i < ordre.length; i++) {
      cur[ordre[i][0] * N + ordre[i][1]] = 1;
      if ((i + 1) % pas === 0 || i === ordre.length - 1) out.push(F(copie(cur)));
    }
    out.push(F(copie(cur), 6));
    for (let r = N - 1; r >= 0; r--) {                 // remplissage bas -> haut
      let change = false;
      for (let k = 0; k < N; k++) if (g[r * N + k] && !cur[r * N + k]) { cur[r * N + k] = 1; change = true; }
      if (change) out.push(F(copie(cur)));
    }
    out.push(F(copie(g), maintien));
    return out;
  }
  if (type === 'balayage') {
    for (let r = 0; r < N; r++) { const f = vide(); for (let i = 0; i < (r + 1) * N; i++) f[i] = g[i]; out.push(F(f)); }
    out.push(F(copie(g), maintien)); return out;
  }
  if (type === 'centre') {
    let cr = 0, ck = 0; for (const [r, k] of pts) { cr += r; ck += k; }
    cr /= pts.length || 1; ck /= pts.length || 1;
    const d = pts.map(([r, k]) => Math.hypot(r - cr, k - ck)), dm = Math.max(1, ...d);
    for (let s = 1; s <= 12; s++) { const f = vide(); pts.forEach(([r, k], i) => { if (d[i] <= dm * s / 12) f[r * N + k] = 1; }); out.push(F(f)); }
    out.push(F(copie(g), maintien)); return out;
  }
  if (type === 'clignote') {
    for (let i = 0; i < 3; i++) out.push(F(copie(g), 3), F(vide(), 3));
    out.push(F(copie(g), maintien)); return out;
  }
  if (type === 'defile') {
    const dec = d => { const f = vide(); for (let r = 0; r < N; r++) for (let k = 0; k < N; k++) { const s = k - d; if (s >= 0 && s < N) f[r * N + k] = g[r * N + s]; } return f; };
    for (let d = N; d > 0; d--) out.push(F(dec(d)));
    out.push(F(copie(g), maintien));
    for (let d = -1; d >= -N; d--) out.push(F(dec(d)));
    return out;
  }
  if (type === 'pulse') {
    const ct = contourDe(g);
    for (let i = 0; i < 4; i++) out.push(F(copie(g), 3), F(ct, 3));
    out.push(F(copie(g), maintien)); return out;
  }
  return [F(copie(g), maintien)];
}

/* ------------------------------------------------------------------ */
/* EPROM du montage v2                                                 */
/* ------------------------------------------------------------------ */
function orienter(r, c, bloc, s) {
  if (s.transpose) [r, c] = [c, r];
  if (s.flipY) r = 7 - r;
  if (s.flipX) c = 7 - c;
  const m = (s.miroir && s.miroir[bloc]) || '';
  if (m.includes('y')) r = 7 - r;
  if (m.includes('x')) c = 7 - c;
  return [r, c];
}

/* Deroule les frames (avec repetitions) sur les 256 images d'une banque. */
function deroulerBanque(frames, remplissage = 'auto') {
  let seq = [];
  for (const f of frames) for (let k = 0; k < f.rep; k++) seq.push(f.px);
  const longueur = seq.length, tronque = longueur > IMAGES_PAR_BANQUE;
  if (!longueur) seq = [vide()];
  seq = seq.slice(0, IMAGES_PAR_BANQUE);
  let mode = remplissage;
  if (mode === 'auto') mode = IMAGES_PAR_BANQUE % seq.length === 0 ? 'boucle' : 'tenir';
  const res = seq.slice();
  let i = 0;
  while (res.length < IMAGES_PAR_BANQUE) {
    if (mode === 'boucle') res.push(seq[i++ % seq.length]);
    else if (mode === 'eteint') res.push(vide());
    else res.push(seq[seq.length - 1]);
  }
  return { images: res, longueur, tronque, mode };
}

function construireEprom(banques, s) {   // banques : 4 x 256 grilles
  const roms = {};
  for (const bloc of Object.keys(BLOCS)) {
    const [r0, c0] = BLOCS[bloc], rom = new Uint8Array(8192);
    for (let b = 0; b < 4; b++) for (let fr = 0; fr < IMAGES_PAR_BANQUE; fr++) {
      const img = banques[b][fr];
      for (let ligne = 0; ligne < 8; ligne++) {
        let v = 0;
        for (let bit = 0; bit < 8; bit++) {
          const [r, c] = orienter(ligne, bit, bloc, s);
          if (img[(r0 + r) * N + c0 + c]) v |= 1 << bit;
        }
        if (s.colsActiveBas) v ^= 0xFF;
        rom[(b << 11) | (fr << 3) | ligne] = v;
      }
    }
    roms[bloc] = rom;
  }
  const row = new Uint8Array(8192);
  for (let a = 0; a < 8192; a++) {
    const ligne = a & 7, clk = (a >> 3) & 1, on = (a >> 4) & 1;
    const actif = clk === 1 && on === 1 && (a >> 5) === 0;
    row[a] = s.lignesActiveHaut ? (actif ? 1 << ligne : 0) : (actif ? 0xFF ^ (1 << ligne) : 0xFF);
  }
  roms.ROW = row;
  return roms;
}

/* Rejoue le montage (compteur -> EPROM -> LED) et compare a l'image voulue. */
function decoderImage(roms, b, fr, s) {
  const vu = vide();
  for (let ligne = 0; ligne < 8; ligne++) {
    const rowByte = roms.ROW[ligne | (1 << 3) | (1 << 4)];
    for (const bloc of Object.keys(BLOCS)) {
      const [r0, c0] = BLOCS[bloc], col = roms[bloc][(b << 11) | (fr << 3) | ligne];
      for (let rl = 0; rl < 8; rl++) {
        const ligneOn = ((rowByte >> rl) & 1) === (s.lignesActiveHaut ? 1 : 0);
        if (!ligneOn) continue;
        for (let bit = 0; bit < 8; bit++) {
          if (((col >> bit) & 1) !== (s.colsActiveBas ? 0 : 1)) continue;
          const [r, c] = orienter(rl, bit, bloc, s);
          vu[(r0 + r) * N + c0 + c] = 1;
        }
      }
    }
  }
  return vu;
}
function verifierEprom(roms, banques, s) {
  let erreurs = 0;
  for (let b = 0; b < 4; b++) for (let fr = 0; fr < IMAGES_PAR_BANQUE; fr++)
    if (!egal(decoderImage(roms, b, fr, s), banques[b][fr])) erreurs++;
  for (let a = 0; a < 32; a++)                      // CLK = 0 ou ON = 0 : tout eteint
    if (!(((a >> 3) & 1) && ((a >> 4) & 1)) && roms.ROW[a] !== (s.lignesActiveHaut ? 0 : 0xFF)) erreurs++;
  return erreurs;
}

/* Decode des EPROM existantes (TL/TR/BL/BR) en 4 banques de frames. */
function decoderBanques(roms, s) {
  const r = Object.assign({}, roms);
  if (!r.ROW) r.ROW = construireEprom([[], [], [], []].map(() => Array(256).fill(vide())), s).ROW;
  const out = [];
  for (let b = 0; b < 4; b++) {
    const seq = [];
    for (let fr = 0; fr < IMAGES_PAR_BANQUE; fr++) seq.push(decoderImage(r, b, fr, s));
    out.push(compresserSequence(seq));
  }
  return out;
}
function compresserSequence(seq) {
  let periode = seq.length;
  for (let p = 1; p < seq.length; p++) {
    if (seq.length % p) continue;
    let ok = true;
    for (let i = p; i < seq.length && ok; i++) if (!egal(seq[i], seq[i - p])) ok = false;
    if (ok) { periode = p; break; }
  }
  const frames = [];
  for (let i = 0; i < periode; i++) {
    const last = frames[frames.length - 1];
    if (last && egal(last.px, seq[i])) last.rep++;
    else frames.push({ px: copie(seq[i]), rep: 1 });
  }
  return frames;
}

/* Fichiers annexes */
function intelHex(data) {
  const l = [];
  for (let a = 0; a < data.length; a += 16) {
    const ch = data.slice(a, a + 16), rec = [ch.length, (a >> 8) & 0xFF, a & 0xFF, 0, ...ch];
    const cs = (-rec.reduce((x, y) => x + y, 0)) & 0xFF;
    l.push(':' + rec.map(b => b.toString(16).toUpperCase().padStart(2, '0')).join('') + cs.toString(16).toUpperCase().padStart(2, '0'));
  }
  l.push(':00000001FF');
  return l.join('\n') + '\n';
}
const TABLE_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(d) { let c = 0xFFFFFFFF; for (let i = 0; i < d.length; i++) c = TABLE_CRC[(c ^ d[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function creerZip(fichiers) {                    // [{nom, donnees: Uint8Array}] - methode "stored"
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  const u16 = v => [v & 0xFF, (v >> 8) & 0xFF], u32 = v => [v & 0xFF, (v >> 8) & 0xFF, (v >> 16) & 0xFF, (v >>> 24) & 0xFF];
  for (const f of fichiers) {
    const nom = enc.encode(f.nom), crc = crc32(f.donnees), n = f.donnees.length;
    const loc = Uint8Array.from([...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(n), ...u32(n), ...u16(nom.length), ...u16(0), ...nom]);
    central.push(Uint8Array.from([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(n), ...u32(n), ...u16(nom.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off), ...nom]));
    parts.push(loc, f.donnees); off += loc.length + n;
  }
  const tailleC = central.reduce((s, c) => s + c.length, 0);
  const fin = Uint8Array.from([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(fichiers.length), ...u16(fichiers.length), ...u32(tailleC), ...u32(off), ...u16(0)]);
  const tout = [...parts, ...central, fin], out = new Uint8Array(tout.reduce((s, p) => s + p.length, 0));
  let p = 0; for (const t of tout) { out.set(t, p); p += t.length; }
  return out;
}

/* ------------------------------------------------------------------ */
/* Texte : police 5x7 complete (celle de la banque 2, etendue)         */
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
const EQUIVALENTS = { '’': "'", '‘': "'", '«': '"', '»': '"', '“': '"', '”': '"', '–': '-', '—': '-', '…': '...', '❤': '♥', '♡': '♥', ' ': ' ' };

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
  for (let ch of Array.from(String(texte).replace(/[︎️‍]/g, ''))) {
    if (EMOJI_PAR_CAR[ch]) { out.push({ emoji: EMOJI_PAR_CAR[ch] }); continue; }
    if (EQUIVALENTS[ch]) { for (const c of EQUIVALENTS[ch]) out.push({ car: c }); continue; }
    if (ch === '\n' || ch === '\t') ch = ' ';
    let c = ch.toUpperCase();
    if (!POLICE[c] && !LETTRES_ACCENTUEES[c]) {
      const base = c.normalize('NFD').replace(/[̀-ͯ]/g, '');
      if (POLICE[base]) c = base;
      else if (c === 'SS' || ch === 'ß') { out.push({ car: 'S' }, { car: 'S' }); continue; }
      else { inconnus.push(ch); continue; }
    }
    out.push({ car: c });
  }
  return { elements: out, inconnus: [...new Set(inconnus)] };
}
const STYLES_TEXTE = { normal: 'Haute (5×14, comme la banque 2)', gras: 'Grasse (10×14)', petit: 'Petite (5×7)' };
/* Colonne de 16 LED (bit = ligne) pour chaque element. */
function glypheColonnes(el, style, avecAccent) {
  if (el.emoji) {
    const cols = [];
    for (let k = 0; k < N; k++) { const c = new Uint8Array(N); for (let r = 0; r < N; r++) c[r] = el.emoji.grille[r * N + k]; cols.push(c); }
    return cols;
  }
  let base = el.car, accent = null;
  if (LETTRES_ACCENTUEES[base]) [base, accent] = LETTRES_ACCENTUEES[base];
  const g = POLICE[base], larg = g[0].length, ex = style === 'gras' ? 2 : 1, ey = style === 'petit' ? 1 : 2;
  const haut = style === 'petit' ? 5 : (avecAccent ? 2 : 1);
  const cols = [];
  for (let x = 0; x < larg; x++) for (let rx = 0; rx < ex; rx++) {
    const c = new Uint8Array(N);
    for (let y = 0; y < 7; y++) if (g[y][x] === '1') for (let ry = 0; ry < ey; ry++) c[haut + y * ey + ry] = 1;
    if (accent) {
      const a = ACCENTS[accent], ax = x - Math.floor((larg - 5) / 2);
      const r0 = style === 'petit' ? haut - 3 : 0;
      for (let y = 0; y < 2; y++) if (a[y][ax] === '1') c[r0 + y] = 1;
    }
    cols.push(c);
  }
  return cols;
}
function colonnesTexte(elements, style) {
  const avecAccent = elements.some(e => e.car && LETTRES_ACCENTUEES[e.car]);
  const cols = [];
  elements.forEach((e, i) => {
    cols.push(...glypheColonnes(e, style, avecAccent));
    if (i < elements.length - 1) for (let s = 0; s < (style === 'gras' ? 2 : 1); s++) cols.push(new Uint8Array(N));
  });
  return { cols, avecAccent };
}
function grilleDepuisColonnes(cols, depart) {
  const g = vide();
  for (let k = 0; k < N; k++) { const c = cols[depart + k]; if (c) for (let r = 0; r < N; r++) if (c[r]) g[r * N + k] = 1; }
  return g;
}
function completerPuissance2(fr) {
  const total = fr.reduce((s, f) => s + f.rep, 0);
  let cible = 1; while (cible < total) cible *= 2;
  if (fr.length && cible <= IMAGES_PAR_BANQUE) fr[fr.length - 1].rep += cible - total;
  return fr;
}
const EFFETS_TEXTE = { defilement: 'Défilement de droite à gauche', lettre: 'Lettre par lettre', construction: 'Lettre par lettre, construite point par point' };
/* Animation d'un texte. vitesse : 'auto' ou nombre de colonnes par image (defilement),
   duree : 'auto' ou images par lettre. Rend { frames, images, vitesse, duree, trop, inconnus }. */
function animationTexte(texte, opts = {}) {
  const style = opts.style || 'normal', effet = opts.effet || 'defilement';
  const { elements, inconnus } = elementsTexte(texte);
  const res = { frames: [], images: 0, inconnus, elements: elements.length, trop: false };
  if (!elements.length) return res;
  const fr = [];
  if (effet === 'defilement') {
    const { cols } = colonnesTexte(elements, style);
    const tout = [...Array(N)].map(() => new Uint8Array(N)).concat(cols, [...Array(N)].map(() => new Uint8Array(N)));
    const nb = v => Math.floor((tout.length - N) / v) + 1;
    let v = opts.vitesse === 'auto' || !opts.vitesse ? 1 : +opts.vitesse;
    if (opts.vitesse === 'auto' || !opts.vitesse) while (v < 8 && nb(v) > IMAGES_PAR_BANQUE) v++;
    for (let d = 0; d <= tout.length - N; d += v) fr.push({ px: grilleDepuisColonnes(tout, d), rep: 1 });
    res.vitesse = v;
  } else {
    // une lettre (ou un emoji) centree par frame ; les espaces deviennent une pause
    const parLettre = n => elements.reduce((s, e) => s + (e.car === ' ' ? Math.ceil(n / 2) : (effet === 'construction' ? n + 6 : n) + 1), 0);
    let d = opts.duree === 'auto' || !opts.duree ? 0 : +opts.duree;
    if (!d) { d = 2; for (const c of [12, 10, 8, 6, 5, 4, 3]) if (parLettre(c) <= IMAGES_PAR_BANQUE) { d = c; break; } }
    const { avecAccent } = colonnesTexte(elements, style);
    for (const e of elements) {
      if (e.car === ' ') { fr.push({ px: vide(), rep: Math.ceil(d / 2) }); continue; }
      const cols = glypheColonnes(e, style, avecAccent), g = grilleDepuisColonnes(cols.length >= N ? cols : [...Array(Math.floor((N - cols.length) / 2))].map(() => new Uint8Array(N)).concat(cols), 0);
      if (effet === 'construction') {
        // trace rapide point par point (6 images) puis maintien
        const pts = []; for (let r = 0; r < N; r++) for (let k = 0; k < N; k++) if (g[r * N + k]) pts.push([r, k]);
        const ordre = ordreTrace(pts), cur = vide(), pas = Math.max(1, Math.ceil(ordre.length / 6));
        for (let i = 0; i < ordre.length; i++) {
          cur[ordre[i][0] * N + ordre[i][1]] = 1;
          if ((i + 1) % pas === 0 && i < ordre.length - 1) fr.push({ px: copie(cur), rep: 1 });
        }
      }
      fr.push({ px: g, rep: d }, { px: vide(), rep: 1 });
    }
    res.duree = d;
  }
  res.images = fr.reduce((s, f) => s + f.rep, 0);
  res.trop = res.images > IMAGES_PAR_BANQUE;
  res.frames = res.trop ? fr : completerPuissance2(fr);
  return res;
}
/* Enchainement de plusieurs grilles (emojis) avec un meme effet. */
function enchainerAnimations(grilles, type, maintien = 16) {
  const fr = [];
  grilles.forEach(g => fr.push(...genererAnimationBrute(g, type, maintien)));
  const images = fr.reduce((s, f) => s + f.rep, 0);
  return { frames: images > IMAGES_PAR_BANQUE ? fr : completerPuissance2(fr), images, trop: images > IMAGES_PAR_BANQUE };
}

const PharmaLED = {
  N, IMAGES_PAR_BANQUE, DUREE_IMAGE_MS, BLOCS, REGLAGES_DEFAUT, OPTIONS_ANALYSE, ANIMATIONS,
  vide, copie, versHex, depuisHex, egal, compte, contourDe,
  analyserImage, genererAnimation, orienter, deroulerBanque, construireEprom,
  verifierEprom, decoderImage, decoderBanques, compresserSequence, intelHex, creerZip, crc32,
  POLICE, LETTRES_ACCENTUEES, EMOJIS, STYLES_TEXTE, EFFETS_TEXTE, elementsTexte, animationTexte, enchainerAnimations,
};
if (typeof module !== 'undefined') module.exports = PharmaLED;
