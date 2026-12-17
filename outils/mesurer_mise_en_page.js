#!/usr/bin/env node
/* Mesure de la mise en page de PharmaLED_Studio.html, dans le navigateur déjà installé.
 *
 * Usage (après python construire.py) :
 *     node outils/mesurer_mise_en_page.js [--captures DOSSIER] [LARGEUR ...]
 * Par défaut : largeurs 390 768 1024 1280. Exemple : node outils/mesurer_mise_en_page.js 390 1280
 *
 * Aucune dépendance : Node (18 ou plus) et Microsoft Edge ou Google Chrome, déjà présents sur la
 * machine (chemin forcé possible avec la variable d'environnement NAVIGATEUR). Le navigateur est
 * piloté sans fenêtre par son protocole DevTools ; chaque largeur d'écran est émulée.
 *
 * L'outil ne modifie rien dans l'appli ni dans circuit/ : il ouvre PharmaLED_Studio.html en
 * lecture ; le profil du navigateur (et sa sauvegarde locale) et les captures PNG vont dans le
 * dossier temporaire du système, sauf --captures DOSSIER.
 *
 * Résultat : un tableau (à joindre aux rapports de lot), puis le détail en cas de problème.
 * Code de retour 1 si un défaut est trouvé (recouvrement, défilement horizontal, texte coupé…).
 */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');

const RACINE = path.join(__dirname, '..');
const HTML = path.join(RACINE, 'PharmaLED_Studio.html');
const args = process.argv.slice(2);
let captures = path.join(os.tmpdir(), 'pharmaled-mesures');
const i = args.indexOf('--captures');
if (i >= 0) { captures = path.resolve(args[i + 1]); args.splice(i, 2); }
const largeurs = args.length ? args.map(Number) : [390, 768, 1024, 1280];
for (const interdit of [path.join(RACINE, 'src'), path.join(RACINE, 'circuit')])
  if (captures.startsWith(interdit)) { console.error(`Refus : les captures ne vont pas dans ${interdit}.`); process.exit(2); }

const NAVIGATEURS = [process.env.NAVIGATEUR,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/microsoft-edge', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
const navigateur = NAVIGATEURS.find(p => p && fs.existsSync(p));
if (!navigateur) { console.error('Aucun navigateur Edge ou Chrome trouvé (variable NAVIGATEUR pour en indiquer un).'); process.exit(2); }
if (!fs.existsSync(HTML)) { console.error('PharmaLED_Studio.html absent : lancez d\'abord python construire.py'); process.exit(2); }
if (typeof WebSocket !== 'function') { console.error('Node 22 ou plus est nécessaire (WebSocket intégré).'); process.exit(2); }

const PORT = 9300 + Math.floor(Math.random() * 500);
const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'pharmaled-profil-'));
const nav = spawn(navigateur, ['--headless=new', '--disable-gpu', '--no-first-run', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profil}`, 'about:blank'], { stdio: 'ignore' });
const pause = ms => new Promise(r => setTimeout(r, ms));

/* Mesures faites dans la page (état de l'appli modifié en mémoire seulement). */
const MESURE = `(async () => {
  const pause = ms => new Promise(r => setTimeout(r, ms));
  const P = PharmaLED, app = window.PharmaLEDApp, etat = app.etat;
  const croix = P.scenariosExemples(DEFAUTS)[0].scenes[0].visuel.grille;
  const inter = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const aller = async page => { location.hash = page; await pause(250); window.scrollTo(0, 0); };
  const res = { largeur: document.documentElement.clientWidth };
  const entete = document.querySelector('header');
  res.entete = { hauteur: Math.round(entete.getBoundingClientRect().height), fixe: getComputedStyle(entete).position === 'sticky' };
  // textes coupés : libellés tronqués, et listes dont une option ne tient pas dans la largeur
  const mesureur = document.createElement('canvas').getContext('2d');
  const listeCoupee = s => { const st = getComputedStyle(s); mesureur.font = [st.fontStyle, st.fontWeight, st.fontSize, st.fontFamily].join(' ');   // le raccourci « font » peut être vide
    const dispo = s.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight) - 18;   // 18 px : la flèche
    return [...s.options].some(o => mesureur.measureText(o.text).width > dispo); };
  const coupesVisibles = page => [...document.querySelectorAll('.carte-scenario .desc, .carte-scenario b, .carte-effet b, .carte-effet small, .mon-visuel small')]
    .filter(d => d.offsetParent && (d.scrollWidth > d.clientWidth + 1 || getComputedStyle(d).textOverflow === 'ellipsis'))
    .concat([...document.querySelectorAll('.carte-effet select')].filter(s => s.offsetParent && listeCoupee(s)))
    .map(e => page + ' : ' + e.tagName.toLowerCase() + ' « ' + (e.tagName === 'SELECT' ? [...e.options].map(o => o.text).join(' / ') : e.textContent).slice(0, 40) + ' »');
  // Mes scénarios et Mes visuels remplis (profil temporaire du navigateur, effacé à la fin)
  await aller('animation');
  etat.scenario.scenes = []; app.rafraichir();
  app.ajouterScenes([P.nouvelleScene(P.visuelMotif(croix, 'Croix de garde du samedi'), 'spirale', { images: 64 })], 'essai');
  localStorage.removeItem('pharmaled.mesScenarios.v1');            // pas de « remplacer ? » d'une largeur à l'autre
  app.enregistrerMonScenario('Garde du samedi soir, version longue');
  // scène longue en « Ajuster » : mention « jouée … » sous la durée
  etat.scenario.scenes = [P.nouvelleScene(P.visuelMotif(croix, 'Croix'), 'construction', { images: 161 })];
  etat.scenario.fin = 'ajuster'; app.rafraichir(); await pause(100);
  const li = document.querySelector('.scene'), commandes = [...li.querySelectorAll('.scene-reglages select, .scene-reglages .btn-effet')].map(e => e.getBoundingClientRect());
  const note = li.querySelector('.jouee').getBoundingClientRect(), duree = li.querySelector('.scene-duree').getBoundingClientRect();
  res.recouvrement = Math.round(commandes.reduce((s, c) => s + inter(c, note) + inter(c, duree), 0));
  // scène avec sortie, puis scène à texte en calque, panneau du calque ouvert
  etat.scenario.scenes = [P.nouvelleScene(P.visuelMotif(croix, 'Croix'), 'eclosion', { images: 160, sortie: { effet: 'eclosion' } }),
    P.nouvelleScene(P.visuelMotif(croix, 'Croix'), 'eclosion', { calque: { texte: 'PHARMACIE DE GARDE' } })];
  etat.scenario.fin = 'noir'; app.rafraichir(); app.basculerCalque(1); await pause(100);
  const lis = [...document.querySelectorAll('.scene')], largeur = document.documentElement.clientWidth;
  const debords = lis.flatMap(li => { const b = li.getBoundingClientRect(); return [...li.querySelectorAll('*:not([type=radio])')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > b.right + 1 || r.left < b.left - 1); }); });
  const blocs = [...document.querySelectorAll('.scene-calque fieldset, .scene-calque input[type=text], .scene-calque .economie, .scene-calque .btn')].map(e => e.getBoundingClientRect());
  const petits = (page) => [...document.querySelectorAll('body *')].filter(e => e.getClientRects().length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())
    && parseFloat(getComputedStyle(e).fontSize) < 13).map(e => page + ' : ' + e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/ +/).join('.') : '') + ' (' + parseFloat(getComputedStyle(e).fontSize).toFixed(1) + ' px)');
  res.petits = petits('scénario');
  res.calque = { ouvert: !!document.querySelector('.scene-calque'), parties: !!lis[0].querySelector('.parties'), debords: debords.length,
    recouvrements: blocs.filter((a, i) => blocs.some((b, j) => j !== i && inter(a, b) > 1)).length, defilement: document.documentElement.scrollWidth > largeur };
  // dépassement : bloc rouge et graduations
  etat.scenario.scenes = [P.nouvelleScene(P.visuelMotif(croix, 'Croix'), 'fixe', { images: 300 })];
  etat.scenario.fin = 'tenir'; app.rafraichir(); await pause(100);
  const barre = document.getElementById('budgetBarre').getBoundingClientRect(), coupe = document.getElementById('budgetCoupe').getBoundingClientRect();
  res.blocRouge = coupe.top >= barre.bottom - 1 ? 'sous la barre' : 'à droite';
  res.barre = Math.round(barre.width);
  const et = [...document.querySelectorAll('#budgetGraduations span')].filter(s => getComputedStyle(s).color !== 'rgba(0, 0, 0, 0)').map(s => s.getBoundingClientRect());
  res.graduations = et.filter((r, i) => i && r.left < et[i - 1].right - 1).length;
  res.coupes = coupesVisibles('scénario');
  // galerie d'effets (étape Créer) : animée seulement quand elle est visible
  await aller('creation');
  app.exemple('croix'); await pause(900);
  // les familles s'ouvrent une par une : on les déroule toutes, l'une après l'autre
  const gal = app.galerieDe('galerieEffets'), attendues = P.effetsPourRole('entree').length;
  const deroulees = () => gal.familles.filter(f => !f.cartes.hidden).length;
  res.galerie = { cartes: 0, attendues, recouvrements: 0, replieesAuDepart: deroulees() === 0, uneSeule: true, perdues: 0 };
  const repos = async () => { let y; do { y = scrollY; await pause(250); } while (scrollY !== y); };      // fin du défilement
  for (const nom of gal.familles.map(f => f.nom)) {
    gal.familles.find(f => f.nom === nom).tete.click(); await repos();
    const f = gal.familles.find(x => x.nom === nom), rc = [...f.cartes.children].map(c => c.getBoundingClientRect()), rt = f.tete.getBoundingClientRect();
    res.galerie.cartes += rc.length; res.galerie.recouvrements += rc.filter((a, i) => rc.some((b, j) => j !== i && inter(a, b) > 1)).length;
    if (deroulees() !== 1) res.galerie.uneSeule = false;
    if (rt.top < 0 || rt.top > innerHeight) res.galerie.perdues++;             // l'en-tête cliqué doit rester à l'écran
    res.coupes.push(...coupesVisibles('créer, ' + nom));
  }
  document.getElementById('galerieEffets').scrollIntoView(); await pause(300);
  res.galerie.animeeVisible = app.effetsAnimes();
  // C4b : budget plein → un seul bandeau, aucune carte en rouge ; carte « Retournement » vers la lune
  res.bandeau = { visible: !document.getElementById('pleinCreer').hidden, rouges: document.querySelectorAll('#galerieEffets .depasse').length };
  gal.familles.find(f => f.nom === 'Mouvement').tete.click(); await pause(450);
  app.choisirEffetCreer('retourner', {}); app.appliquerVerso({ nom: 'Lune', grille: P.versHex(app.PICTOS.find(x => x.nom === 'Lune').grille) }); await pause(200);
  const choisies = [...document.querySelectorAll('#galerieEffets .carte-effet.choisi')], cr = choisies[0];
  res.retournement = { choisies: choisies.length, titre: cr ? cr.querySelector('b').textContent : '', sousTitre: cr ? cr.querySelector('.sens').textContent : '', mode: cr && cr.querySelector('.modes-carte input:checked') ? cr.querySelector('.modes-carte input:checked').value : '',
    modesCoupes: [...document.querySelectorAll('#galerieEffets .modes-carte label')].filter(x => x.scrollWidth > x.clientWidth + 1).length };
  res.coupes.push(...coupesVisibles('créer, Retournement vers'));
  app.choisirEffetCreer('construction');
  await aller('export'); await pause(300);
  res.galerie.arreteeCachee = !app.effetsAnimes();
  // C4a : onglet Pictogrammes (étape Créer), puis fenêtre du verso et bloc d'export
  const recouvre = els => { const r = els.map(e => e.getBoundingClientRect()); return r.filter((a, i) => r.some((b, j) => j !== i && inter(a, b) > 1)).length; };
  const etiquettesCoupees = els => els.filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).length;
  await aller('creation');
  document.querySelector('.onglet[data-onglet="picto"]').click(); await pause(200);
  const pictos = [...document.querySelectorAll('#galeriePictos .carte-picto')];
  res.pictos = { visibles: pictos.filter(e => e.offsetParent).length, cartes: pictos.length, attendues: app.PICTOS.length, recouvrements: recouvre(pictos), coupes: etiquettesCoupees(pictos) };
  // onglet Texte en volume : listes de forme, d'axe et sens, de faces (aucune ne doit être coupée)
  document.querySelector('.onglet[data-onglet="texte"]').click(); await pause(150);
  const effetTexte = document.getElementById('texteEffet'); effetTexte.value = 'volume'; effetTexte.dispatchEvent(new Event('input')); await pause(200);
  const optionTropLongue = x => { const st = getComputedStyle(x); mesureur.font = [st.fontStyle, st.fontWeight, st.fontSize, st.fontFamily].join(' ');
    const dispo = x.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight) - 18; return [...x.options].find(o => mesureur.measureText(o.text).width > dispo); };
  const listesCoupees = (page, racine) => [...racine.querySelectorAll('select')].filter(x => x.offsetParent && listeCoupee(x))
    .map(x => page + ' : option « ' + optionTropLongue(x).text + ' »');
  res.volumeVisible = !document.getElementById('reglagesVolume').hidden;
  res.coupes.push(...listesCoupees('créer', document.body));
  // liste des scènes avec une sortie « Retourner vers… » et une scène de texte en volume
  await aller('animation');
  const ex = P.scenariosExemples(DEFAUTS), rv = ex.find(x => x.nom === 'Recto verso'), vo = ex.find(x => x.nom === 'Volume');
  etat.scenario.scenes = [...rv.scenes, vo.scenes[0]]; app.rafraichir(); await pause(150);
  res.coupes.push(...listesCoupees('scènes', document.querySelector('.scenes') || document.body));
  app.ouvrirVerso({}); await pause(200);
  const dlg = document.getElementById('dialogueVerso'), rd = dlg.getBoundingClientRect(), lv = document.documentElement.clientWidth;
  const cartesVerso = [...dlg.querySelectorAll('.carte-picto')];
  res.verso = { ouvert: dlg.open, deborde: rd.left < -1 || rd.right > lv + 1 || dlg.scrollWidth > dlg.clientWidth + 1, recouvrements: recouvre(cartesVerso), coupes: etiquettesCoupees(cartesVerso),
    petits: [...dlg.querySelectorAll('*')].filter(e => e.getClientRects().length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 13).length };
  document.getElementById('versoAnnuler').click(); await pause(100);
  res.verso.ferme = !dlg.open;
  await aller('export');
  const tel = document.getElementById('telechargerUnique').getBoundingClientRect(), env = document.getElementById('envoyerProteus').getBoundingClientRect();
  res.envoi = env.top >= tel.bottom - 1 ? 'Télécharger, puis Envoyer en dessous' : 'ORDRE INATTENDU';
  // défilement horizontal, page par page
  res.defilement = {};
  for (const page of ['creation', 'animation', 'export']) {
    await aller(page);
    const w = document.documentElement.clientWidth;
    if (page !== 'animation') { res.petits.push(...petits(page)); res.coupes.push(...coupesVisibles(page)); }
    res.defilement[page] = document.documentElement.scrollWidth > w
      ? [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.right > w + 1 && getComputedStyle(e).position !== 'fixed'; })
        .filter(e => ![...e.querySelectorAll('*')].some(f => f.getBoundingClientRect().right > w + 1)).slice(0, 4)
        .map(e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/ +/).join('.') : ''))
      : [];
  }
  // « Comment ça marche » (C5) : panneau ouvert, clic sur la LED (3, 10), rien ne déborde ni n'est coupé
  await aller('export');
  const ccm = document.getElementById('commentCaMarche'); ccm.open = true; await pause(200);
  const cvc = document.getElementById('ccmEcran'), rcc = cvc.getBoundingClientRect(), kc = rcc.width / cvc.width;
  cvc.dispatchEvent(new MouseEvent('click', { clientX: rcc.left + (10 * 18 + 12 + 9) * kc, clientY: rcc.top + (3 * 18 + 9) * kc, bubbles: true })); await pause(100);
  const bordCcm = ccm.getBoundingClientRect().right, lvCcm = document.documentElement.clientWidth, texteCcm = document.getElementById('ccmChemin').textContent;
  res.ccm = { chemin: texteCcm.includes('EPROM U2') && texteCcm.includes('× 8 + 3 = '), ecran: Math.round(rcc.width),
    deborde: [...ccm.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > bordCcm + 1).length + (document.documentElement.scrollWidth > lvCcm ? 1 : 0),
    coupes: [...ccm.querySelectorAll('.chaine li, dd, dt, .formule span, .ccm-octet span')].filter(e => e.scrollWidth > e.clientWidth + 1).length,
    petits: petits('comment').length };
  ccm.open = false;
  // onglet Image (C4c) : 3 réglages visibles, « Réglages avancés » replié puis ouvert, toutes les bulles ouvertes
  await aller('creation');
  document.querySelector('.onglet[data-onglet="image"]').click(); await pause(150);
  const av = document.getElementById('avancesImage'), zoneImage = document.getElementById('reglagesImage');
  const visibles = [...zoneImage.querySelectorAll('.reglage')].filter(e => e.offsetParent).length, replie = !av.open;
  av.open = true; await pause(100);
  const bulles = [...document.querySelectorAll('.bulle')].filter(b => b.offsetParent);
  bulles.forEach(b => b.click()); await pause(100);
  const aidesOuvertes = [...document.querySelectorAll('.aide-reglage')].filter(e => !e.hidden && e.offsetParent).length;
  const carte = zoneImage.closest('.carte') || document.body, bordCarte = carte.getBoundingClientRect().right;
  const debordeImage = [zoneImage, av, ...av.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > bordCarte + 1).length;
  app.choisirRendu('points'); await pause(50);
  const renduAutre = document.getElementById('o_rendu').selectedOptions[0].text;
  app.reglagesAutomatiques(); await pause(50);
  res.image = { visibles, replie, bulles: bulles.length, aidesOuvertes, deborde: debordeImage, renduAutre, resetInactif: document.getElementById('reglagesAuto').disabled,
    coupes: listesCoupees('image', zoneImage).concat(listesCoupees('image avancé', av)), petits: petits('image').length };
  bulles.forEach(b => b.click()); av.open = false;
  await aller('animation');
  return JSON.stringify(res);
})()`;

(async () => {
  let cible;
  for (let k = 0; k < 60 && !cible; k++) {
    await pause(250);
    try { cible = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find(t => t.type === 'page'); } catch (e) { /* navigateur pas encore prêt */ }
  }
  if (!cible) throw new Error('le navigateur ne répond pas');
  const ws = new WebSocket(cible.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  let id = 0; const attente = {};
  const dialogues = [];                            // une boîte de dialogue bloquerait la page : on la refuse et on la signale
  ws.addEventListener('message', m => {
    const d = JSON.parse(m.data);
    if (d.method === 'Page.javascriptDialogOpening') { dialogues.push(d.params.message); ws.send(JSON.stringify({ id: ++id, method: 'Page.handleJavaScriptDialog', params: { accept: false } })); }
    if (d.id && attente[d.id]) { attente[d.id](d); delete attente[d.id]; }
  });
  const cmd = (method, params = {}) => new Promise(r => { const n = ++id; attente[n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
  await cmd('Page.enable'); await cmd('Runtime.enable');
  fs.mkdirSync(captures, { recursive: true });
  const lignes = [], defauts = [];
  for (const l of largeurs) {
    await cmd('Emulation.setDeviceMetricsOverride', { width: l, height: 900, deviceScaleFactor: 1, mobile: l < 600 });
    await cmd('Page.navigate', { url: 'file:///' + HTML.replace(/\\/g, '/') });
    let prete = false;                                   // attendre que l'appli soit chargée (15 s au plus)
    for (let k = 0; k < 60 && !prete; k++) {
      await pause(250);
      const t = await cmd('Runtime.evaluate', { expression: "typeof window.PharmaLEDApp === 'object' && document.readyState === 'complete'", returnByValue: true });
      prete = t.result && t.result.result && t.result.result.value === true;
    }
    if (!prete) throw new Error(`à ${l} px : la page ne s'est pas chargée`);
    await pause(300);
    const r = await cmd('Runtime.evaluate', { expression: MESURE, awaitPromise: true, returnByValue: true });
    if (r.result.exceptionDetails) throw new Error(`à ${l} px : ${JSON.stringify(r.result.exceptionDetails.exception || r.result.exceptionDetails)}`);
    const m = JSON.parse(r.result.result.value);
    const capture = await cmd('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(captures, `scenario-${l}.png`), Buffer.from(capture.result.data, 'base64'));
    await cmd('Runtime.evaluate', { expression: "location.hash = 'creation'; setTimeout(() => document.getElementById('galerieEffets').scrollIntoView({ block: 'center' }), 200)" });
    await pause(800);
    const creer = await cmd('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(captures, `creer-${l}.png`), Buffer.from(creer.result.data, 'base64'));
    await cmd('Runtime.evaluate', { expression: "document.querySelector('.onglet[data-onglet=\"image\"]').click(); document.getElementById('avancesImage').open = true; document.querySelector('[for=o_source]').parentNode.querySelector('.bulle').click(); setTimeout(() => window.scrollTo(0, document.getElementById('reglagesImage').getBoundingClientRect().top + scrollY - document.querySelector('header').offsetHeight - 16), 200)" });
    await pause(600);
    const image = await cmd('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(captures, `image-${l}.png`), Buffer.from(image.result.data, 'base64'));
    await cmd('Runtime.evaluate', { expression: "document.querySelector('[for=o_source]').parentNode.querySelector('.bulle').click(); document.getElementById('avancesImage').open = false" });
    await cmd('Runtime.evaluate', { expression: "location.hash = 'export'; setTimeout(() => { const d = document.getElementById('commentCaMarche'); d.open = true; setTimeout(() => { const cv = document.getElementById('ccmEcran'), r = cv.getBoundingClientRect(), k = r.width / cv.width; cv.dispatchEvent(new MouseEvent('click', { clientX: r.left + (10 * 18 + 12 + 9) * k, clientY: r.top + (3 * 18 + 9) * k, bubbles: true })); window.scrollTo(0, d.getBoundingClientRect().top + scrollY - document.querySelector('header').offsetHeight - 8); }, 150); }, 250)" });
    await pause(900);
    const comment = await cmd('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(captures, `comment-${l}.png`), Buffer.from(comment.result.data, 'base64'));
    await cmd('Runtime.evaluate', { expression: "document.getElementById('commentCaMarche').open = false" });
    const pages = Object.entries(m.defilement).filter(([, f]) => f.length);
    const g = m.galerie, c = m.calque;
    lignes.push(`| ${l} px | ${m.recouvrement} | ${pages.length ? pages.map(([p]) => p).join(', ') : 'aucun'} | ${m.blocRouge} (barre ${m.barre} px) | ${m.graduations} | ${m.coupes.length} | ${m.entete.hauteur} px, ${m.entete.fixe ? 'fixe' : 'non fixe'} | ${m.petits.length} | ${c.ouvert ? 'ouvert' : 'fermé'}, ${c.debords} débord, ${c.recouvrements} recouvrement${c.defilement ? ', défilement' : ''} | ${g.cartes} cartes, ${g.recouvrements} recouvrement, ${g.animeeVisible ? 'animée' : 'IMMOBILE'} visible, ${g.arreteeCachee ? 'arrêtée' : 'ANIMÉE'} cachée | ${m.pictos.cartes} sur ${m.pictos.attendues}, ${m.pictos.recouvrements} recouvrement, ${m.pictos.coupes} coupé | ${m.verso.deborde ? 'DÉBORDE' : 'tient'}, ${m.verso.recouvrements} recouvrement, ${m.verso.coupes} coupé, ${m.verso.petits} < 13 px | ${m.envoi} | ${m.bandeau.visible ? 'bandeau' : 'PAS DE BANDEAU'}, ${m.bandeau.rouges} carte rouge ; ${m.retournement.titre} ${m.retournement.sousTitre} | ${m.image.visibles} visibles, avancés ${m.image.replie ? 'repliés' : 'OUVERTS'}, ${m.image.aidesOuvertes}/${m.image.bulles} aides, ${m.image.coupes.length} coupé, ${m.image.deborde} débord | écran ${m.ccm.ecran} px, chemin ${m.ccm.chemin ? 'affiché' : 'ABSENT'}, ${m.ccm.coupes} coupé, ${m.ccm.deborde} débord, ${m.ccm.petits} < 13 px |`);
    if (m.recouvrement) defauts.push(`${l} px : la commande d'effet recouvre la durée (${m.recouvrement} px²)`);
    for (const [p, f] of pages) defauts.push(`${l} px : défilement horizontal sur la page ${p} (${f.join(', ')})`);
    if (m.graduations) defauts.push(`${l} px : ${m.graduations} graduation(s) chevauchée(s)`);
    if (m.coupes.length) defauts.push(`${l} px : texte(s) ou liste(s) coupé(s) (${[...new Set(m.coupes)].slice(0, 4).join(', ')})`);
    if (l < 560 && m.blocRouge !== 'sous la barre') defauts.push(`${l} px : le bloc rouge devrait être sous la barre`);
    if (l < 560 && m.entete.fixe) defauts.push(`${l} px : l'en-tête ne devrait pas rester fixe`);
    if (g.cartes !== g.attendues || g.recouvrements) defauts.push(`${l} px : galerie d'effets (${g.cartes} cartes sur ${g.attendues}, ${g.recouvrements} recouvrement)`);
    if (!g.replieesAuDepart || !g.uneSeule || g.perdues) defauts.push(`${l} px : familles d'effets (repliées au départ : ${g.replieesAuDepart}, une seule ouverte : ${g.uneSeule}, en-têtes hors de l'écran : ${g.perdues})`);
    if (m.petits.length) defauts.push(`${l} px : texte(s) sous 13 px (${[...new Set(m.petits)].slice(0, 4).join(', ')})`);
    if (!c.ouvert || !c.parties || c.debords || c.recouvrements || c.defilement) defauts.push(`${l} px : scène à calque (${JSON.stringify(c)})`);
    const pv = m.pictos, v = m.verso;
    if (!m.volumeVisible) defauts.push(`${l} px : réglages du volume non affichés`);
    if (pv.cartes !== pv.attendues || pv.visibles !== pv.cartes || pv.recouvrements || pv.coupes) defauts.push(`${l} px : onglet Pictogrammes (${JSON.stringify(pv)})`);
    if (!v.ouvert || !v.ferme || v.deborde || v.recouvrements || v.coupes || v.petits) defauts.push(`${l} px : fenêtre du verso (${JSON.stringify(v)})`);
    const rt = m.retournement;
    if (!m.bandeau.visible || m.bandeau.rouges) defauts.push(`${l} px : budget plein, bandeau ${m.bandeau.visible ? 'visible' : 'absent'}, ${m.bandeau.rouges} carte(s) en rouge`);
    if (rt.choisies !== 1 || rt.titre !== 'Retournement' || rt.sousTitre !== 'vers « Lune »' || rt.mode !== 'vers' || rt.modesCoupes) defauts.push(`${l} px : carte Retournement vers la lune (${JSON.stringify(rt)})`);
    const im = m.image;
    if (im.visibles !== 3 || !im.replie || im.bulles !== 11 || im.aidesOuvertes !== 11 || im.deborde || im.coupes.length || im.petits || im.renduAutre !== 'Photo en points' || !im.resetInactif) defauts.push(`${l} px : onglet Image (${JSON.stringify(im)})`);
    if (!m.ccm.chemin || m.ccm.coupes || m.ccm.deborde || m.ccm.petits) defauts.push(`${l} px : Comment ça marche (${JSON.stringify(m.ccm)})`);
    if (m.envoi === 'ORDRE INATTENDU') defauts.push(`${l} px : « Envoyer vers Proteus » devrait être sous « Télécharger »`);
    if (!g.animeeVisible || !g.arreteeCachee) defauts.push(`${l} px : galerie d'effets animée hors de vue ou immobile à l'écran`);
  }
  console.log(`Navigateur : ${path.basename(navigateur)} — captures : ${captures}\n`);
  console.log('| Largeur | Recouvrement (px²) | Défilement horizontal | Bloc rouge | Graduations chevauchées | Textes coupés | En-tête | Textes < 13 px | Panneau du calque | Galerie d\'effets | Pictogrammes | Fenêtre du verso | Export | Budget plein, Retournement | Onglet Image | Comment ça marche |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  lignes.forEach(l => console.log(l));
  for (const msg of dialogues) defauts.push(`boîte de dialogue inattendue : « ${msg} »`);
  console.log(defauts.length ? `\n${defauts.length} défaut(s) :\n- ${defauts.join('\n- ')}` : '\nAucun défaut.');
  process.exitCode = defauts.length ? 1 : 0;
  ws.close();
})().catch(e => { console.error('ERREUR', e.message || e); process.exitCode = 1; }).finally(async () => {
  nav.kill(); await pause(500);
  try { fs.rmSync(profil, { recursive: true, force: true }); } catch (e) { /* le navigateur peut tarder à libérer son profil */ }
});
