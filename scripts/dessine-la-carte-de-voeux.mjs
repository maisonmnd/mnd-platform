/* LA CARTE DE VŒUX, AU NOM DE CHACUNE — 2 janvier 2027.

   « On va réserver la carte pour l'année prochaine. Il faut la faire pour que
   chacun soit individuelle avec le nom de chacun » (Yéman). Ce script dessine
   la carte à un nom : le vrai logo, les polices et les couleurs de la charte,
   le texte des vœux du 2 janvier 2027.

     node scripts/dessine-la-carte-de-voeux.mjs --annee 2028 --sortie <dossier> "Mme Awa" ["M. Sena"…]

   EN LARGEUR, 1600 x 837 : c'est le format de l'en-tête WhatsApp. En hauteur,
   l'aperçu de Meta rognait la carte et le logo disparaissait.

   ⚠ LE DOSSIER DE SORTIE EST HORS DU DÉPÔT, qui est public : une carte porte
   le nom d'une cliente. Le script refuse d'écrire ici. */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';

const racine = path.resolve(import.meta.dirname, '..');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const LARGE = 1200, HAUT = 628;

const args = process.argv.slice(2);
const prends = (nom) => { const i = args.indexOf(nom); return i < 0 ? '' : args.splice(i, 2)[1] ?? ''; };
const annee = prends('--annee');
const sortie = path.resolve(prends('--sortie') || '.');
if (!/^20\d\d$/.test(annee) || args.length === 0) throw new Error('Il manque l’année (--annee 2028) ou un nom.');
if (!path.relative(racine, sortie).startsWith('..') && !path.isAbsolute(path.relative(racine, sortie))) throw new Error('Le dossier de sortie est dans le dépôt, qui est public : choisir --sortie ailleurs.');

const lis = (p) => readFileSync(path.join(racine, p), 'utf8');
const police = (famille, fichier, plage) => `@font-face{font-family:'${famille}';font-weight:300 700;src:url(data:font/woff2;base64,${readFileSync(path.join(racine, 'src/ds/fonts', fichier)).toString('base64')}) format('woff2');unicode-range:${plage}}`;
const jeton = (nom) => new RegExp(`--color-${nom}:\\s*(#[0-9A-Fa-f]{6})`).exec(lis('src/ds/tokens/colors.css'))[1];
const OA = '\u0254\u0301';
const devise = /DEVISE_COMPLETE = '([^']+)'/.exec(lis('src/shared/identite.ts'))[1].replaceAll(OA, '<span class="fon-oa">\u0254</span>').replace(', ', ',<br>');
const cssOa = /CSS_FON_OA = "(.+)";/.exec(lis('src/ds/fon-pur.ts'))[1].replaceAll('\\\\', '\\');
const logo = lis('docs/marque/sous-marques/logos/verrou-couche/verrou-couche-maison-mnd-ivoire.svg').replace(/<\?xml[^>]*\?>/, '').replace(/ width="\d+" height="\d+"/, '');
const dit = (t) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const page = (nom) => `<!doctype html><html lang="fr"><meta charset="utf-8"><style>
${police('Cormorant Garamond', 'cormorant-latin-ext.woff2', 'U+0100-0253,U+0255,U+0257-025A,U+025C-02BA,U+1E00-1EFF')}
${police('Cormorant Garamond', 'cormorant-latin.woff2', 'U+0000-00FF,U+0131,U+0152-0153,U+2000-206F')}
${police('MND Fon', 'devise-fon.woff2', 'U+0186,U+0189,U+0190,U+0254,U+025B,U+0256,U+0301')}
*{margin:0;box-sizing:border-box}
html,body{width:${LARGE}px;height:${HAUT}px;overflow:hidden}
body{background:${jeton('indigo')};color:${jeton('ivoire')};font:300 40px/1.2 'MND Fon','Cormorant Garamond',serif;text-align:center;
 display:grid;grid-template-columns:392px 1fr;align-items:center;padding:0 48px 0 56px;position:relative}
body::after{content:'';position:absolute;inset:20px;border:1.5px solid ${jeton('copper')};border-radius:3px}
.marque{height:400px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:44px;border-right:1.5px solid ${jeton('copper')};padding-right:44px}
.marque svg{width:336px;display:block}
.devise{font-size:32px;line-height:1.3}
main{padding-left:32px;min-width:0}
.nom{font-size:66px;line-height:1.05;white-space:nowrap;margin-bottom:12px}
.belle{font-size:62px;line-height:1;margin-top:10px}
.an{font-size:142px;line-height:.8;letter-spacing:.02em;margin:8px 0 18px;font-variant-numeric:lining-nums}
.voeu{margin-top:10px}
${cssOa}
</style><body>
<div class="marque">${logo}<p class="devise">${devise}</p></div>
<main>
<p class="nom"><span>${dit(nom)},</span></p>
<p>Brice, Yéman et toute l’équipe MND<br>vous souhaitent</p>
<p class="belle">une très belle année</p>
<p class="an">${annee}</p>
<p>à vous et aux vôtres.</p>
<p class="voeu">Qu’elle vous apporte la santé,<br>la paix et la joie.</p>
</main>
<script>document.fonts.ready.then(() => {
  const p = document.querySelector('.nom'), s = p.firstElementChild;
  for (let t = 66; t > 30 && s.offsetWidth > p.clientWidth; t--) p.style.fontSize = t + 'px';
});</script>
</body></html>`;

const travail = mkdtempSync(path.join(tmpdir(), 'carte-voeux-'));
mkdirSync(sortie, { recursive: true });
try {
  for (const nom of args) {
    const html = path.join(travail, 'carte.html'), brut = path.join(travail, 'carte.png');
    writeFileSync(html, page(nom), 'utf8');
    execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${path.join(travail, 'profil')}`, '--force-device-scale-factor=2',
      `--window-size=${LARGE},${HAUT}`, '--virtual-time-budget=3000', `--screenshot=${brut}`, pathToFileURL(html).href], { stdio: 'ignore' });
    const cible = path.join(sortie, `Carte de voeux ${annee} - ${nom.replace(/[<>:"/\\|?*]/g, '')}.png`);
    await sharp(brut).resize(1600, 837).png({ compressionLevel: 9 }).toFile(cible);
    console.log(cible);
  }
} finally { rmSync(travail, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
