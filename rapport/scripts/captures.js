/* Captures de l'application pour le rapport (Edge ou Chrome sans fenêtre, profil temporaire).
 * Lancement : node rapport/scripts/captures.js  ->  rapport/figures/app_*.png */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const R = path.join(__dirname, '..', '..'), SORTIE = path.join(__dirname, '..', 'figures');
const nav = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(f => fs.existsSync(f));
const PORT = 9850 + Math.floor(Math.random() * 100), profil = fs.mkdtempSync(path.join(os.tmpdir(), 'pharmaled-rapport-'));
const proc = spawn(nav, ['--headless=new', '--disable-gpu', '--no-first-run', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profil}`, 'about:blank'], { stdio: 'ignore' });
const pause = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let cible; for (let k = 0; k < 60 && !cible; k++) { await pause(250); try { cible = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find(t => t.type === 'page'); } catch (e) { /* pas prêt */ } }
  const ws = new WebSocket(cible.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
  let id = 0; const att = {}; ws.addEventListener('message', m => { const d = JSON.parse(m.data); if (att[d.id]) { att[d.id](d); delete att[d.id]; } });
  const cmd = (method, params = {}) => new Promise(r => { const n = ++id; att[n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
  const js = async e => { const r = await cmd('Runtime.evaluate', { expression: `(async () => { ${e} })()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception)); return r.result.result.value; };
  await cmd('Page.enable'); await cmd('Runtime.enable');
  await cmd('Emulation.setDeviceMetricsOverride', { width: 1180, height: 1000, deviceScaleFactor: 2, mobile: false });
  await cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await cmd('Page.navigate', { url: 'file:///' + path.join(R, 'PharmaLED_Studio.html').replace(/\\/g, '/') }); await pause(2500);
  // capture d'une zone : du haut de « de » au bas de « a » (sélecteurs), dans la page entière
  const zone = async (nom, de, a = de, marge = 8, haut = 0) => {
    const b = JSON.parse(await js(`const q = s => document.querySelector(s).getBoundingClientRect(); const a = q(${JSON.stringify(de)}), z = q(${JSON.stringify(a)}); return JSON.stringify({ x: Math.min(a.left, z.left) + scrollX, y: a.top + scrollY, r: Math.max(a.right, z.right) + scrollX, b: z.bottom + scrollY });`));
    const H = haut ? Math.min(haut, b.b - b.y) : b.b - b.y;
    const r = await cmd('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: Math.max(0, b.x - marge), y: Math.max(0, b.y - marge), width: b.r - b.x + 2 * marge, height: H + 2 * marge, scale: 1 } });
    fs.writeFileSync(path.join(SORTIE, `app_${nom}.png`), Buffer.from(r.result.data, 'base64')); console.log(nom, Math.round(b.r - b.x), 'x', Math.round(H));
  };
  const aller = p => js(`location.hash = '${p}'; await new Promise(r => setTimeout(r, 400)); document.querySelector('header').style.position = 'static'; scrollTo(0, 0);`);
  const charger = nom => js(`const ex = PharmaLED.scenariosExemples(DEFAUTS).find(x => x.nom === ${JSON.stringify(nom)}); PharmaLEDApp.chargerExemple(ex); await new Promise(r => setTimeout(r, 400));`);
  await js(`const s = document.createElement('style'); s.textContent = '#toast { display: none !important; }'; document.head.appendChild(s);`);   // pas de notification sur les captures
  // Créer, onglet Image
  await charger('Mire de calibration');
  await aller('creation');
  await js(`document.querySelector('[data-onglet="image"]').click(); document.querySelector('[data-exemple="visage"]').click(); await new Promise(r => setTimeout(r, 3600));`);
  await zone('creer_image', '#page-creation .carte', '#avancesImage');
  await zone('creer_galerie', '.role-creer', '#galerieEffets');
  await js(`document.querySelector('[data-onglet="picto"]').click(); await new Promise(r => setTimeout(r, 400));`);
  // Scénario
  await charger('Pharmacie de garde'); await aller('animation');
  await js(`PharmaLEDApp.infoBudget(0); const l = document.getElementById('lire'); if (/Arr/.test(l.textContent)) l.click(); await new Promise(r => setTimeout(r, 300)); const b = document.getElementById('budgetBarre'), q = b.getBoundingClientRect(); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: q.left + q.width * 150.5 / 256 })); await new Promise(r => setTimeout(r, 400)); if (/Arr/.test(l.textContent)) l.click();`);
  await zone('scenario', '.composition');
  await zone('budget', '#budget');
  await zone('exemples', '#carteExemples');
  // Exporter
  await charger('Croix de référence'); await aller('export');
  await js(`await new Promise(r => setTimeout(r, 700));`);
  await zone('export', '#page-export .panneau', '#verif');
  await js(`document.getElementById('commentCaMarche').open = true; await new Promise(r => setTimeout(r, 300)); PharmaLEDApp.choisirLEDCcm(14, 6, 10); await new Promise(r => setTimeout(r, 300));`);
  await zone('comment', '#commentCaMarche');
  ws.close();
})().catch(e => { console.error('ERREUR', e.message || e); process.exitCode = 1; }).finally(async () => { proc.kill(); await pause(700); try { fs.rmSync(profil, { recursive: true, force: true }); } catch (e) { /* profil encore ouvert */ } });
