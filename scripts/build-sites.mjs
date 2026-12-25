import { execSync } from 'node:child_process';
import { renameSync, writeFileSync, readFileSync, rmSync, cpSync, existsSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { origineDuCompte } from './origine-des-pages.mjs';
import { injecteLeService } from './sw-a-garder.mjs';
import { adressesARenvoyer, cibleDe, pageDeRenvoi, page404DeRenvoi } from './renvoi.mjs';

/* Construit les 4 sites séparés de la Maison MND (déploiement GitHub Pages) :

     mnd-platform  → portail (hub) — liens externes vers les trois sœurs
     trone         → Le Trône + La Consultation + le Certificat (embarqués)
     couronne      → Ma Couronne
     lokaa         → LOKAA

   Toutes les surfaces restent sur la MÊME origine (le compte GitHub Pages), donc
   les ponts localStorage et la synchronisation Supabase continuent de fonctionner
   entre elles. Sorties dans dist-sites/<nom>/.

   Les liens entre sœurs sont des CHEMINS relatifs à l'origine (`/trone/`,
   `/couronne/`…) : ils ne contiennent AUCUN nom de domaine, donc changer de
   compte GitHub (yemanb.github.io → maisonmnd.github.io…) ne casse rien et ne
   demande aucune modification de code — juste un redéploiement vers les nouveaux
   dépôts. Ne jamais réintroduire un domaine en dur ici.

   Usage : node scripts/build-sites.mjs
   Requiert : VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY dans l'environnement
   (ou .env.local, lu par Vite). VITE_ALLOW_OPEN, lui, est toujours forcé à
   « false » : le Trône et Ma Couronne publiés exigent la connexion ; le
   portail, LOKAA, l'Académie et la vitrine n'en demandent aucune et ne le
   lisent pas. VITE_AUTH_SCOPE est épinglé de même : « couronne » pour Ma
   Couronne, vide pour tout autre site (voir le lancement de Vite). */

const root = path.resolve(import.meta.dirname, '..');
const HOST = ''; // chemins relatifs à l'origine — indépendants du nom de domaine

/* ══ LA CARTE DE LIEN A BESOIN D'UNE ADRESSE ABSOLUE — 7 septembre 2026 ═
   og:image et og:url ne tolèrent pas un chemin relatif : WhatsApp les lit
   depuis SES serveurs, sans savoir d'où vient la page. Le domaine se LIT
   depuis l'origine du dépôt, comme le fait déjà `publie.mjs` — jamais écrit
   en dur, changer de compte GitHub ne casse rien. Sans remote (archive,
   poste neuf), les repères restent : la carte se dégrade, le site marche. */
function origineDesPages() {
  try {
    const url = execSync('git remote get-url origin', { cwd: root, encoding: 'utf8' }).trim();
    const m = url.match(/[/:]([^/:]+)\/[^/]+?(?:\.git)?$/);
    /* Le domaine propre du compte s'il en a un (19 septembre 2026), lu chez
       GitHub : voir `origine-des-pages.mjs`. */
    return m ? origineDuCompte(m[1]) : '';
  } catch {
    return '';
  }
}
const ORIGINE_PAGES = origineDesPages();

/* QUI SE LAISSE EXPLORER PAR GOOGLE, ET QUI NON — 17 septembre 2026.
   « On y va pour le moteur » (Yéman). La vitrine de l'Académie, le portail et
   LOKAA sont faits pour être trouvés. Le Trône est un ERP et Ma Couronne
   demande un compte : les laisser indexer offrirait aux moteurs des écrans
   que personne ne doit lire, et des adresses de connexion. */
const INDEXABLES = new Set(['academie', 'lokaa', 'mnd-platform', 'revelateur']);

/* À LA RACINE DU DOMAINE, SEULEMENT CE QUI EST À LA VITRINE — 24 septembre 2026.
   `public/` est recopié tel quel dans CHAQUE site. Tant que la vitrine vivait
   sous /revelateur/, le service worker du Trône, les manifestes des
   applications, la page de paiement du Trône (que le Trône lie sur SON
   adresse, /trone/payer.html), l'affiche MoMo et les deux anciennes pages
   légales de Ma Couronne (celles que Meta connaît sous /couronne/) y étaient
   recopiés sans conséquence. Le jour où la vitrine est allée à la racine, ils
   sont devenus maisonmnd.com/payer.html, maisonmnd.com/confidentialite.html :
   la portée d'une page de la vitrine, sans qu'aucune page ne les lie.
   Le site qui vit à la racine ne garde de `public/` que ce qui lui appartient :
   les jetons de vérification Google (jamais effacés), la consigne `.nojekyll`
   que Pages lit, et le dossier assets/.
   Tout autre fichier posé à la racine de `public/` appartient aux applications
   et reste sous leur chemin. Le harnais verifie-les-adresses tient la règle
   dans les deux sens : un fichier cité par une page de la vitrine et absent
   crie aussi. */
const JETON_GOOGLE = /^google[0-9a-f]+\.html$/i;

const SITES = [
  {
    name: 'trone',
    base: '/trone/',
    /* `tpe` reste ici pour RENVOYER l'ancienne adresse /trone/tpe.html vers le
       portail (src/apps/tpe/main.tsx), où Trône Terminal vit désormais. */
    apps: 'trone,consultation,certificat,bilan,bulletin,carte,regler,devis,tpe',
    rename: { 'trone.html': 'index.html' },
    // Connexion obligatoire pour l'ERP (le personnel se connecte par e-mail) :
    // son verrou n'est pas posé ici, mais pour TOUS les sites, au lancement de
    // Vite (seuls le Trône et Ma Couronne le lisent). Tiroir de session par
    // défaut : le lancement lui donne une portée vide.
  },
  {
    name: 'couronne',
    base: '/couronne/',
    apps: 'couronne',
    rename: { 'couronne.html': 'index.html' },
    // Connexion cliente obligatoire (le verrou est posé pour tous les sites,
    // au lancement de Vite) — et SESSION À PART (même origine que le Trône :
    // sans tiroir séparé, l'admin connecté au Trône bloquait Ma Couronne dans
    // le même navigateur). Le lancement reprend cette portée en dernier ;
    // tout autre site y reçoit une portée vide.
    env: { VITE_AUTH_SCOPE: 'couronne' },
  },
  { name: 'lokaa', base: '/lokaa/', apps: 'lokaa', rename: { 'lokaa.html': 'index.html' } },
  /* MND ACADÉMIE — 17 septembre 2026. La vitrine publique des neuf parcours.
     Aucune connexion : elle se lit, elle ne s'ouvre pas. */
  { name: 'academie', base: '/academie/', apps: 'academie', rename: { 'academie.html': 'index.html' } },
  /* LE SITE RÉVÉLATEUR — 17 septembre 2026. La porte d'entrée publique : de
     vraies pages, une adresse par dossier, générées par
     `scripts/genere-revelateur.mjs` avant la construction (vite.config.ts
     s'en charge). Vite les écrit sous `dist/revelateur/…` : `racine` les
     remonte à la racine du site, où GitHub Pages les sert. */
  /* À LA RACINE DU DOMAINE — 24 septembre 2026. L'état des lieux du site
     l'a mesuré : la racine servait une page vide marquée noindex qui
     renvoyait par script vers /revelateur/, si bien que l'adresse imprimée
     partout n'était pas celle que Google connaissait. La vitrine se
     construit donc avec la base « / » ; `publie.mjs` la dépose sur le dépôt
     principal du compte (voir `destinationDuSite`), et l'ancien chemin
     /revelateur/ devient un site de RENVOIS, construit juste après celui-ci.
     L'ancien préfixe reste écrit ici, à un seul endroit. */
  {
    name: 'revelateur', base: '/', apps: 'revelateur', rename: {}, racine: 'revelateur',
    ancienPrefixe: '/revelateur',
    env: { VITE_LINK_COURONNE: `${HOST}/couronne/`, VITE_LINK_ACADEMIE: `${HOST}/academie/` },
  },
  {
    name: 'mnd-platform',
    base: '/mnd-platform/',
    /* TRÔNE TERMINAL VIT ICI — 26 novembre 2026. Sous /trone/, l'app Le Trône
       installée sur un Android captait le lien du TPE de poche : il s'ouvrait
       DANS Le Trône, et rien ne proposait d'installer Trône Terminal. Le
       portail est hors de sa portée. tpe.html y vit avec la page « Régler »
       (le TPE l'ouvre à côté de lui, `regler.html?r=…&tpe=1`, dans la portée
       de l'app) ; payer.html (public/) y mène aussi. « Le portail, tout de
       suite », au sélecteur (Yéman) : le compte maisonmnd ne peut pas recevoir
       de dépôt « terminal » sans elle. */
    apps: 'portail,tpe,regler',
    rename: {},
    env: {
      VITE_LINK_TRONE: `${HOST}/trone/`,
      VITE_LINK_COURONNE: `${HOST}/couronne/`,
      VITE_LINK_LOKAA: `${HOST}/lokaa/`,
      VITE_LINK_CONSULTATION: `${HOST}/trone/consultation.html`,
      VITE_LINK_CERTIFICAT: `${HOST}/trone/certificat.html`,
    },
  },
];

/* EMPREINTE DE CONSTRUCTION — injectee dans le bundle ET deposee a cote de lui.
   L'app compare les deux et se recharge quand elles divergent : c'est ce qui
   fait qu'un deploiement atteint enfin le comptoir sans purge manuelle. */
/** Toutes les pages HTML d'un dossier, chemins relatifs avec des barres obliques. */
function pagesHtml(dossier, rel = '') {
  const out = [];
  for (const f of readdirSync(dossier)) {
    const chemin = path.join(dossier, f);
    const ici = rel ? `${rel}/${f}` : f;
    if (statSync(chemin).isDirectory()) out.push(...pagesHtml(chemin, ici));
    else if (f.endsWith('.html')) out.push(ici);
  }
  return out;
}

const BUILD_ID = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);

/* LES JUMEAUX WEBP AVANT TOUT — 24 septembre 2026. Le générateur enveloppe
   chaque photo d'un <picture> qui offre son .webp ; un navigateur qui sait le
   lire le CHOISIT, et s'il manque, l'image est cassée, sans repli vers le
   JPEG. Une photo ajoutée sans conversion ne doit donc pas pouvoir exister :
   le script tourne ici, avant toute construction, et ne refait que ce qui
   manque ou a changé. */
execSync('node scripts/photos-en-webp.mjs', { cwd: root, stdio: 'inherit' });

const out = path.join(root, 'dist-sites');
rmSync(out, { recursive: true, force: true });

for (const site of SITES) {
  console.log(`\n═══ ${site.name} (base ${site.base}) ═══`);
  /* LE TRÔNE ET MA COURONNE PUBLIÉS NE S'OUVRENT JAMAIS SANS CONNEXION —
     17 novembre 2026 (audit du 4 novembre). Avec un backend, la connexion
     est exigée par défaut (`requireAuth`, shared/auth.ts) et seul
     VITE_ALLOW_OPEN=true l'efface. Le verrou est posé ici UNE fois pour tous
     les sites, et EN DERNIER : ni l'environnement du poste, ni l'`env` propre
     d'un site ne peuvent le lever, ni un .env.local (Vite fait toujours
     passer l'environnement du processus devant ses fichiers .env). Ce qu'il
     garantit : le Trône et Ma Couronne, seuls à le lire, exigent la
     connexion. Le portail, LOKAA, l'Académie et la vitrine ne demandent
     aucune connexion ; pour eux, il ne change rien.

     LE TIROIR DE SESSION, ÉPINGLÉ DE MÊME — 18 novembre 2026. Ma Couronne
     publie avec la portée de son `env` (« couronne ») ; tout autre site
     reçoit une portée VIDE, posée elle aussi après toute recopie. Vide
     compte pour absente (`porteeDeSession`, shared/supabase.ts) : la page
     décide, et les pages du Trône ne portent pas de balise, donc le tiroir
     par défaut. Sans cette ligne, un VITE_AUTH_SCOPE égaré dans
     l'environnement du poste ou dans un .env.local changeait le tiroir du
     Trône publié (tout le personnel déconnecté au déploiement) ; avec la
     valeur « couronne », Trône et Ma Couronne retombaient dans un même
     tiroir, le conflit du 14 août. */
  execSync('npx vite build', {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, VITE_BASE: site.base, VITE_APPS: site.apps, VITE_BUILD_ID: BUILD_ID, ...(site.env ?? {}), VITE_ALLOW_OPEN: 'false', VITE_AUTH_SCOPE: site.env?.VITE_AUTH_SCOPE ?? '' },
  });
  const dist = path.join(root, 'dist');
  for (const [from, to] of Object.entries(site.rename)) {
    if (existsSync(path.join(dist, from))) renameSync(path.join(dist, from), path.join(dist, to));
  }
  if (site.racine) {
    const nid = path.join(dist, site.racine);
    if (existsSync(nid)) {
      for (const f of readdirSync(nid)) renameSync(path.join(nid, f), path.join(dist, f));
      rmSync(nid, { recursive: true, force: true });
    }
  }
  writeFileSync(path.join(dist, '.nojekyll'), '');
  writeFileSync(path.join(dist, 'version.json'), JSON.stringify({ build: BUILD_ID }));

  /* LES MORCEAUX DU CALENDRIER SE PRÉCHARGENT — 11 octobre 2026 (la vitesse de
     la réservation). Un `import()` part en priorité basse : sur un téléphone
     lent, React (le plus gros morceau) arrivait après les polices, la feuille
     et la bibliothèque de la base, et les gestes paraissaient à 4,9 s. Un
     `modulepreload` dans la page le demande en priorité haute, dès la lecture
     du HTML. Vite nomme ses morceaux après coup : on les retrouve ici, et seule
     la page qui monte le calendrier les reçoit. */
  {
    const assets = path.join(dist, 'assets');
    /* Le plus court des noms qui commencent par le préfixe : « agenda- » ne doit pas attraper « agenda-pur- ». */
    const morceau = (prefixe) => (existsSync(assets) ? readdirSync(assets).filter((f) => f.startsWith(`${prefixe}-`) && f.endsWith('.js')).sort((x, y) => x.length - y.length)[0] : undefined);
    /* ET CE DONT CES MORCEAUX DÉPENDENT (lu dans leur code construit, jamais
       nommé à la main) : l'îlot importait Demande, refus-du-serveur et
       diagnostic-garde, demandés seulement quand son code s'exécutait, soit
       un aller-retour de plus après tout le reste. */
    const dependances = (f) => (f ? [...readFileSync(path.join(assets, f), 'utf8').matchAll(/(?:from|import)"\.\/([^"]+\.js)"/g)].map((m) => m[1]) : []);
    const racines = ['monte', 'Reserver', 'agenda', 'agenda-pur'].map(morceau).filter(Boolean);
    const tous = [...new Set([...racines, ...racines.flatMap(dependances)])].filter((f) => existsSync(path.join(assets, f)));
    const liens = tous.map((f) => `<link rel="modulepreload" crossorigin href="${site.base}assets/${f}" />`).join('\n    ');
    const pages = [];
    const marche = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) marche(p); else if (e.name === 'index.html') pages.push(p); } };
    if (liens) marche(dist);
    let prechargees = 0;
    for (const p of pages) {
      const h = readFileSync(p, 'utf8');
      if (!h.includes('data-ilot="reserver"') || h.includes('data-calendrier-precharge')) continue;
      writeFileSync(p, h.replace('</head>', `    <!-- data-calendrier-precharge -->\n    ${liens}\n  </head>`));
      prechargees += 1;
    }
    if (prechargees) console.log(`  calendrier préchargé sur ${prechargees} page(s)`);
  }

  /* L'APPLICATION RESTE SUR LE TÉLÉPHONE — 4 octobre 2026, maquette « Le
     Trône hors ligne », temps 2. Le service (`sw.js`, recopié de `public/`)
     reçoit ici l'empreinte de CETTE construction et la liste de ce qu'il doit
     garder : la page, le code, les styles, les polices, les sceaux. Les photos
     se gardent à mesure qu'on les voit. Un fichier `sw.js` qui change à chaque
     construction est ce qui fait installer la nouvelle version au téléphone. */
  const garde = injecteLeService(dist, BUILD_ID);
  if (garde) console.log(`  hors ligne : ${garde.fichiers} fichiers gardés au téléphone (${garde.mo.toFixed(1)} Mo)`);

  /* LES MAQUETTES NE PARTENT PAS AVEC LE SITE — 18 août 2026.

     Vite recopie `public/` tel quel : une maquette posée là se retrouvait SERVIE
     sur les quatre sites, et son contenu entrait dans l'historique des dépôts
     `gh-pages`, qui sont publics. Or une maquette parle de VRAIES pièces pour
     être crédible — « la facture d'Hermine », « les 93 locks de Jade » — et ce
     qui est publié une fois ne se reprend jamais tout à fait.

     Elles restent lisibles en développement (localhost:5173/maquette-*.html),
     là où elles servent. Elles ne sortent pas. */
  const restees = readdirSync(dist).filter((f) => /^maquette-.*\.html$/i.test(f));
  for (const f of restees) rmSync(path.join(dist, f));
  if (restees.length) console.log(`  maquettes retirées du site : ${restees.join(', ')}`);
  if (site.base === '/') {
    const dossierPublic = path.join(root, 'public');
    const auxApplications = readdirSync(dossierPublic)
      .filter((f) => !statSync(path.join(dossierPublic, f)).isDirectory() && !JETON_GOOGLE.test(f) && f !== '.nojekyll' && existsSync(path.join(dist, f)));
    for (const f of auxApplications) rmSync(path.join(dist, f));
    if (auxApplications.length) console.log(`  rendus aux applications, hors de la racine du domaine : ${auxApplications.join(', ')}`);
    /* LES DEUX ADRESSES DE PAIEMENT RENVOIENT AU TRÔNE — 25 décembre 2026.
       Diagnostic des paiements : `/payer.html` et `/regler.html` à la racine
       répondaient par la page introuvable. Aucun lien du code n'y mène (le
       Trône lie `/trone/payer.html`), mais un QR imprimé avant le 24
       septembre, un favori ou une adresse recopiée de mémoire y mènent
       encore, et une cliente devant « Page introuvable » ne paie pas. La
       racine ne SERT toujours pas ces applications : elle pose deux pages de
       RENVOI (renvoi.mjs), qui gardent la recherche (`?tg=r-…`, `?r=…`) et
       mènent sous /trone/. Sans adresse publique (développement), rien. */
    if (ORIGINE_PAGES) {
      const renvoyees = ['payer.html', 'regler.html'];
      for (const f of renvoyees) writeFileSync(path.join(dist, f), pageDeRenvoi(`${ORIGINE_PAGES}/trone/${f}`));
      console.log(`  renvois à la racine, vers /trone/ : ${renvoyees.join(', ')}`);
    }
  }
  cpSync(dist, path.join(out, site.name), { recursive: true });
  rmSync(dist, { recursive: true, force: true });

  /* Les repères de la carte de lien deviennent les adresses réelles du site.
     Chaque page porte la sienne ; l'image, elle, vit à la racine du site. */
  if (ORIGINE_PAGES) {
    const dossierSite = path.join(out, site.name);
    const lienSite = `${ORIGINE_PAGES}${site.base}`;
    /* Récursif depuis le 17 septembre : le site révélateur range une page
       par dossier, et chacune porte sa canonique et sa carte de lien. */
    for (const rel of pagesHtml(dossierSite)) {
      const chemin = path.join(dossierSite, rel);
      const avant = readFileSync(chemin, 'utf8');
      if (!avant.includes('__LIEN_DU_SITE__')) continue;
      const lienPage = rel === 'index.html' ? lienSite : `${lienSite}${rel.replace(/index\.html$/, '')}`;
      writeFileSync(chemin, avant
        .replaceAll('__LIEN_DE_LA_PAGE__', lienPage)
        .replaceAll('__LIEN_DU_SITE__', lienSite));
    }
  }

  /* ── ROBOTS ET SITEMAP — 17 septembre 2026 ────────────────────────
     Sans eux, un moteur explore au hasard et peut indexer ce qui ne le
     regarde pas. Ils sont ÉCRITS ICI, site par site, parce que `public/` est
     recopié tel quel dans TOUS les sites : un seul fichier partagé aurait
     ouvert le Trône aux moteurs pour ouvrir la vitrine.

     AUCUN DOMAINE EN DUR : l'adresse vient de `ORIGINE_PAGES`, lue sur le
     dépôt. En développement elle est vide, et le sitemap ne s'écrit pas,
     faute d'adresse absolue : un sitemap relatif ne vaut rien. */
  const dossierPublie = path.join(out, site.name);
  const indexable = INDEXABLES.has(site.name);
  /* PAS DE « Disallow: /trone/ » DANS LE ROBOTS.TXT DE LA RACINE, et c'est
     voulu (24 septembre 2026). Le Trône et Ma Couronne sont DÉJÀ dans
     Google. Un Disallow empêcherait Google de revenir lire la balise
     noindex qu'ils portent désormais, et les figerait en « indexés, mais
     bloqués », indéfiniment. La balise seule les fait sortir ; le Disallow
     ne vient qu'APRÈS leur disparition des résultats, et le harnais
     verifie-les-adresses refuse qu'on le pose avant. Ne « réparez » pas
     cet oubli : ce n'en est pas un. */
  const adresseDuSite = ORIGINE_PAGES ? `${ORIGINE_PAGES}${site.base}` : '';
  const robots = !indexable
    ? `User-agent: *
Disallow: /
`
    : adresseDuSite
      ? `User-agent: *
Allow: /

Sitemap: ${adresseDuSite}sitemap.xml
`
      : `User-agent: *
Allow: /
`;
  writeFileSync(path.join(dossierPublie, 'robots.txt'), robots);
  if (indexable && adresseDuSite) {
    const jour = new Date().toISOString().slice(0, 10);
    /* Un site à une page ne liste que sa racine ; le site révélateur liste
       chacune de ses adresses canoniques (la forme avec barre finale), la
       page 404 exceptée. */
    /* … et toute page qui se dit hors des moteurs (noindex) : le lien court
       des ambassadrices `/m/` (7 octobre 2026) mène ailleurs, il n'a rien à
       faire dans le plan. */
    const adresses = site.racine
      ? pagesHtml(dossierPublie)
        .filter((rel) => rel.endsWith('index.html'))
        .filter((rel) => !/<meta name="robots" content="noindex"/.test(readFileSync(path.join(dossierPublie, rel), 'utf8')))
        .map((rel) => `${adresseDuSite}${rel.replace(/index\.html$/, '')}`)
      : [adresseDuSite];
    writeFileSync(path.join(dossierPublie, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${adresses.map((loc) => `  <url>
    <loc>${loc}</loc>
    <lastmod>${jour}</lastmod>
    <changefreq>weekly</changefreq>
  </url>`).join('\n')}
</urlset>
`);
    if (site.racine) console.log(`  sitemap : ${adresses.length} adresses`);
  }
  console.log(`  ${indexable ? 'explorable' : 'ferme aux moteurs'} : robots.txt${indexable && adresseDuSite ? ' + sitemap.xml' : ''}`);
  /* LE RÉSUMÉ POUR LES IA — 2 novembre 2026. `genere-revelateur.mjs` l'écrit
     avec les pages ; il ne vaut qu'à la racine du domaine, avec ses adresses
     absolues, comme le sitemap. */
  const llms = site.racine ? path.join(root, site.racine, 'llms.txt') : '';
  if (indexable && adresseDuSite && llms && existsSync(llms)) {
    writeFileSync(path.join(dossierPublie, 'llms.txt'), readFileSync(llms, 'utf8').replaceAll('__LIEN_DU_SITE__', adresseDuSite));
    console.log('  llms.txt : le résumé pour les IA');
  }

  /* ── LE SITE QUI VIT À LA RACINE PORTE LE DOMAINE ────────────────
     GitHub Pages lit le fichier CNAME du dépôt principal ; sans lui, TOUTE
     publication efface le domaine — pas seulement une refonte, puisqu'une
     publication ordinaire commence par `git rm -r .`. Le nom vient de la
     configuration Pages lue chez GitHub (`origineDesPages`), jamais de ce
     dépôt, qui est public.

     « SANS DOMAINE PROPRE, PAS DE CNAME » EST VRAI ; « RIEN NE CASSE » NE
     L'ÉTAIT PAS. Le 26 septembre 2026, la lecture chez GitHub a rendu vide
     sans rien dire, aucun CNAME n'a été écrit, et la publication a emporté
     le domaine : maisonmnd.com a rendu 404 sur toutes ses pages. On le DIT
     désormais, au lieu de le taire, et `publie.mjs` reprend le CNAME du
     dépôt quand la construction n'en donne pas : le silence d'ici ne suffit
     plus à faire tomber le site. */
  if (site.base === '/') {
    const hote = ORIGINE_PAGES ? new URL(ORIGINE_PAGES).host : '';
    if (hote && !hote.endsWith('.github.io')) {
      writeFileSync(path.join(dossierPublie, 'CNAME'), `${hote}\n`);
    } else {
      console.log('  ATTENTION : aucun domaine propre lu chez GitHub, donc pas de CNAME '
        + 'écrit pour le site de la racine. Si le dépôt en porte un, `publie.mjs` le '
        + 'reprendra ; sinon le site ne sera servi que sous l\'adresse github.io.');
    }
  }

  /* ── LES ANCIENNES ADRESSES RENVOIENT VERS LES NOUVELLES ─────────
     Une page par adresse de la vitrine, plus un 404 qui garde le chemin :
     voir `renvoi.mjs`. Construit dans un site à part, parce que c'est un
     AUTRE dépôt qui le sert (l'ancien site-projet), et que `publie.mjs` sait
     l'y déposer. Sans adresse publique (développement), rien ne s'écrit. */
  if (site.ancienPrefixe && adresseDuSite) {
    const renvoi = path.join(out, `${site.name}-renvoi`);
    rmSync(renvoi, { recursive: true, force: true });
    const pages = adressesARenvoyer(pagesHtml(dossierPublie));
    for (const rel of pages) {
      const chemin = path.join(renvoi, rel);
      mkdirSync(path.dirname(chemin), { recursive: true });
      writeFileSync(chemin, pageDeRenvoi(cibleDe(adresseDuSite, rel)));
    }
    writeFileSync(path.join(renvoi, '404.html'), page404DeRenvoi(adresseDuSite, site.ancienPrefixe));
    writeFileSync(path.join(renvoi, '.nojekyll'), '');
    writeFileSync(path.join(renvoi, 'version.json'), JSON.stringify({ build: BUILD_ID }));
    writeFileSync(path.join(renvoi, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
    console.log(`  renvois : ${pages.length} anciennes adresses sous ${site.ancienPrefixe}/ renvoient vers ${adresseDuSite}`);
  }
}
console.log('\nSites construits dans dist-sites/.');
