/* LA VITRINE REVISITÉE, ÉPROUVÉE — `node scripts/verifie-la-vitrine.mjs`.

   Ce harnais lit les PAGES GÉNÉRÉES (chaque index.html sous revelateur/,
   écrit par `node scripts/genere-revelateur.mjs`), pas le contenu : c'est ce que le
   navigateur reçoit qui fait foi. Quatre choses s'y attrapent qu'aucun œil
   ne voit : un lien wa.me sans numéro a l'air d'un lien ; « L'atelier MND »
   peut ressortir d'une réécriture de titre en pleine demande Meta pour
   « Maison MND » ; une bulle posée sur la page qui EST le geste couvrirait
   son bouton d'envoi ; et un rappel promis qui mène au calendrier. */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ACCUEIL, COMMUN, GALERIE, PAGES } from '../src/apps/revelateur/contenu';
import { etatDeLOffre } from '../src/shared/offres-pur';
import { horairesStructures } from '../src/apps/revelateur/schema-pur';

let ko = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom} → ${JSON.stringify(obtenu)}`);
  if (!ok) console.log(`       attendu ${JSON.stringify(attendu)}`);
};

/* Toutes les pages générées, par chemin (« /premiere-couronne/ »). */
const pages = new Map<string, string>();
const marche = (dossier: string, chemin: string) => {
  for (const e of readdirSync(dossier)) {
    const p = join(dossier, e);
    if (statSync(p).isDirectory()) marche(p, `${chemin}${e}/`);
    else if (e === 'index.html') pages.set(chemin, readFileSync(p, 'utf8'));
  }
};
marche('revelateur', '/');
dit('les pages sont générées', true, pages.size >= 30);

/* ── AUCUNE PAGE NE DIT « L'ATELIER MND » ──────────────────────────── */
/* SAUF LA SOUS-MARQUE, DANS LA GAMME — 27 septembre 2026. « L'Atelier MND »
   est depuis le 26 le nom des branches de la Maison (Montréal, Lomé,
   Dakar…), une carte de l'univers avec sa teinte ocre. La règle tient pour
   la MAISON, qui ne s'appelle plus ainsi : on retire les cartes de la gamme
   avant de chercher, et tout autre emploi du nom reste refusé. */
const sansLaGamme = (h: string) => h.replace(/<div class="teinte">[\s\S]*?<\/div>/g, '');
const atelier = [...pages].filter(([, h]) => /L[’']atelier MND/i.test(sansLaGamme(h))).map(([c]) => c);
dit('aucune page ne nomme « L’atelier MND », hors la sous-marque dans la gamme', [], atelier);

/* ── CHAQUE LIEN WHATSAPP PORTE UN NUMÉRO DÈS LA CONSTRUCTION ─────── */
const sansNumero = [...pages].flatMap(([c, h]) =>
  [...h.matchAll(/href="https:\/\/wa\.me\/(\d*)\?/g)].filter((m) => m[1].length < 8).map(() => c));
dit('chaque lien wa.me porte un numéro', [], [...new Set(sansNumero)]);
const numeroRegistre = COMMUN.editeur.telephone.replace(/\D/g, '');
dit('… celui du registre, jamais un chiffre en dur', true,
  [...pages.values()].every((h) => [...h.matchAll(/https:\/\/wa\.me\/(\d+)\?/g)].every((m) => m[1] === numeroRegistre)));

/* ── LA BULLE « NOUS JOINDRE » : partout, sauf sur les pages qui SONT le geste ── */
const sansBulle = ['/reserver/', '/contact/', '/rappel/'];
const manque = [...pages].filter(([c, h]) => !sansBulle.includes(c) && !h.includes('class="joindre"')).map(([c]) => c);
dit('la bulle est sur toutes les pages de lecture', [], manque);
const enTrop = sansBulle.filter((c) => pages.get(c)?.includes('class="joindre"'));
dit('… et jamais sur le calendrier, le contact ni le rappel', [], enTrop);
const accueil = pages.get('/') ?? '';
dit('la bulle appelle le numéro du registre', true, accueil.includes(`href="tel:${COMMUN.editeur.telephone.replace(/\s/g, '')}"`));
dit('… et n’est jamais ouverte d’avance', true, accueil.includes('id="joindre-volet" role="group" aria-labelledby="joindre-titre" hidden'));
dit('… sans tiret cadratin dans ses mots', false, (accueil.split('class="joindre"')[1] ?? '').split('</script>')[0].includes('—'));
/* « JE VEUX… » (28 septembre 2026) : sur l'accueil, qui n'a pas de parcours,
   la bulle propose les six envies, chacune avec son message et le numéro. */
const laBulle = (accueil.split('class="joindre"')[1] ?? '').split('</script>')[0];
dit('la bulle de l’accueil propose les envies, toutes', COMMUN.envies.length, (laBulle.match(/class="joindre__envie"/g) ?? []).length);
dit('… chacune avec son message déjà écrit', [], COMMUN.envies.filter((e) => !laBulle.includes(encodeURIComponent(e.message))).map((e) => e.texte));
/* La bulle façon FedaPay (19 octobre 2026) : le message de la page vit dans le rond « WhatsApp ». */
dit('… et une page qui a son parcours garde son seul message', true, (pages.get('/entretien-locks/') ?? '').includes('class="joindre__rond" data-wa="entretien"') && !(pages.get('/entretien-locks/') ?? '').includes('joindre__envie'));

/* ── LE PREMIER ÉCRAN DIT LE MÉTIER, ET TROIS PROMESSES SUIVENT ───── */
/* La ligne du métier est partie du premier écran le 27 septembre 2026 au
   soir ; c'est la ligne sous l'accroche qui nomme les locks et Cotonou. */
dit('le premier écran nomme les locks et Cotonou', true, /locks/i.test(ACCUEIL.bande.join(' ')) && /Cotonou/.test(ACCUEIL.bande.join(' ')));
/* La bande qui défile (28 septembre 2026) : chaque morceau y est deux fois,
   la seconde fois muette, pour une boucle sans couture. */
const laBande = (accueil.split('class="hero-plein__bande"')[1] ?? '').split('</section>')[0];
dit('… la bande du premier écran porte chaque morceau deux fois', [],
  ACCUEIL.bande.filter((m) => laBande.split(`>${m}</span>`).length - 1 !== 2));
dit('… dont une fois muette pour les lecteurs d’écran', ACCUEIL.bande.length, (laBande.match(/aria-hidden="true"/g) ?? []).length);
/* « La phrase est beaucoup trop longue » (Yéman, 22 septembre 2026) : le titre
   tient en six mots, le paragraphe en deux phrases courtes. */
/* HUIT MOTS DEPUIS LE 27 SEPTEMBRE 2026 : Yéman a choisi « Révélez ce que
   vous avez de plus beau. » parmi quatre accroches posées en place dans la
   maquette. La règle reste une borne, pas un souhait : au-delà, la ligne se
   casse sur trois rangs au téléphone. */
dit('… son titre tient en huit mots', true, ACCUEIL.h1.trim().split(/\s+/).length <= 8);

/* ── LE PREMIER ÉCRAN PLEINE LARGEUR — 23 septembre 2026 ──────────────
   Trois pièges silencieux, nommés par l'autre session avant la construction :
   un menu qui n'existe que par script fait disparaître la navigation de la
   page la plus visitée ; une photo pleine largeur paresseuse ouvre l'accueil
   sur un trou ; un voile réglé à l'œil ne survit pas à la photo suivante. */
dit('l’accueil est en pleine largeur, l’entête posée dessus', true, /<body [^>]*class="accueil-plein"/.test(accueil) && accueil.includes('<section class="hero-plein">'));
/* Sur téléphone elle descend sous les boutons, elle ne disparaît pas : c'est
   la seule ligne du premier écran qui dit ce que la Maison fait (arbitrage
   de Yéman, 23 septembre 2026). */
/* Deux pièges de téléphone, nommés par l'autre session : une hauteur en svh
   sans repli en vh s'effondre sur les navigateurs d'avant 2022 (les Android
   anciens de Cotonou) ; et une ligne du métier sous 11 px est présente mais
   illisible, ce qui revient à la cacher. */
const feuilleSite = readFileSync('src/apps/revelateur/revelateur.css', 'utf8');
dit('toute hauteur en svh est précédée de son repli en vh, dans la même règle', [],
  [...feuilleSite.matchAll(/\{[^}]*\}/g)].map((m) => m[0]).filter((r) => /:\s*[^;]*\bsvh\b/.test(r) && !/min-height:\s*\d+vh;\s*min-height:\s*\d+svh/.test(r)).map((r) => r.slice(0, 60)));
/* LA DEVISE EN SIGNATURE — 27 septembre 2026 : « le slogan en fon
   également mis en valeur » (Yéman). Elle précède le titre, en grand. */
dit('… la devise en fon signe le premier écran, au-dessus du titre', true,
  accueil.indexOf('class="devise devise--grande"') > 0 && accueil.indexOf('class="devise devise--grande"') < accueil.indexOf('<h1>'));
const photoDuPremierEcran = accueil.match(/<img class="hero-plein__photo" src="([^"]+)"[^>]*>/);
dit('la photo du premier écran n’est jamais paresseuse', true, !!photoDuPremierEcran && !photoDuPremierEcran[0].includes('loading="lazy"') && photoDuPremierEcran[0].includes('fetchpriority="high"'));
/* Depuis le 24 septembre, c'est le jumeau WebP qui est préchargé, avec son
   type : un navigateur qui ne le lit pas ignore la précharge et prend le JPEG. */
dit('… et le document précharge son jumeau WebP, en le disant', true, !!photoDuPremierEcran && accueil.includes(`<link rel="preload" as="image" href="${photoDuPremierEcran[1].replace(/\.jpe?g$/i, '.webp')}" type="image/webp" fetchpriority="high" />`));
dit('tous les liens du menu sont dans le HTML de l’accueil, script ou pas', [], COMMUN.nav.map((l) => l.vers).filter((v) => !new RegExp(`<nav class="nav"[^>]*>[\\s\\S]*?href="[^"]*${v}"[\\s\\S]*?</nav>`).test(accueil)));
dit('… repliés par une case à cocher, jamais par un bouton qui attend un script', true, accueil.includes('<input class="menu-etat cache" type="checkbox" id="menu-etat"') && !accueil.includes('<button class="menu-bouton"'));
/* La case doit rester dans le parcours du clavier : cachée par un clip
   (.cache), jamais par display:none, hidden ou tabindex="-1", sinon Tab ne
   l'atteint plus et le menu redevient un geste qui attend un script. */
const laCase = accueil.match(/<input class="menu-etat cache"[^>]*>/)?.[0] ?? '';
dit('… et la case reste atteignable au clavier', true, !!laCase && !/tabindex="-1"|aria-hidden|\bhidden\b/.test(laCase));
const feuille = readFileSync('src/apps/revelateur/revelateur.css', 'utf8');
dit('… ni display:none dans la feuille', [], [...feuille.matchAll(/^[^{\n]*\.(menu-etat|cache)\b[^{]*\{[^}]*display:\s*none/gm)].map((m) => m[0].slice(0, 50)));
/* Les photos des 22 et 23 septembre : les cauris au premier écran (et en image
   de partage), le portrait sur la première porte, les trois couronnes sur
   l'entretien, la mère et l'enfant sur MND Kids. Plus aucune porte sans photo. */
dit('le premier écran porte les cauris', true, /<img class="hero-plein__photo" src="[^"]*photos\/site\/cauris-accueil\.jpg" alt="[^"]+"/.test(accueil));
/* L'image de partage est un PAYSAGE taillé dans la même photo : WhatsApp et
   Facebook coupent un portrait vertical au milieu, et le visage sort du cadre. */
dit('… et l’image de partage est le paysage taillé dedans, avec ses dimensions', true,
  /og:image" content="[^"]*photos\/site\/partage-accueil\.jpg"/.test(accueil) && accueil.includes('og:image:width" content="800"'));
/* LES TROIS ENTRÉES ET LES DEUX PETITES PORTES — 11 octobre 2026, maquette
   validée par Yéman : Créer, Réparer, Entretenir avec leur photo, dans
   l'ordre ; les Soins et MND Kids en petites cartes dessous. Par rang et non
   par parcours : les Soins et l'Entretien partagent le même besoin. */
const blocDesPortes = (accueil.split('id="portes"')[1] ?? '').split('id="objectif"')[0];
dit('les trois entrées portent chacune leur photo, dans l’ordre de la maquette',
  ['portrait-accueil.jpg', 'regard.jpg', 'entretien.jpg'],
  [...blocDesPortes.matchAll(/<div class="entree__photo">[\s\S]*?<img src="[^"]*photos\/site\/([^"]+)"/g)].map((m) => m[1]));
dit('… et les deux petites portes aussi', ['attention.jpg', 'mnd-kids.jpg'],
  [...blocDesPortes.matchAll(/<div class="petite">[\s\S]*?<img src="[^"]*photos\/site\/([^"]+)"/g)].map((m) => m[1]));
/* UNE ENTRÉE N'EST JAMAIS UN SEUL GRAND LIEN (brief du 11 octobre : une
   carte entière cliquable avale les contrôles qu'elle contient). Le mot mène
   à la page, le bouton réserve dans le calendrier de SON parcours (la
   création et la réparation commencent par une consultation, l'entretien se
   réserve directement : porteDuBesoin), et aucun lien n'en contient un
   autre. */
const entrees = [...blocDesPortes.matchAll(/<article class="entree">([\s\S]*?)<\/article>/g)].map((m) => m[1]);
dit('trois entrées, et aucun lien n’en contient un autre', [],
  entrees.length === 3 ? entrees.filter((e) => /<a [^>]*>(?:(?!<\/a>)[\s\S])*<a /.test(e)).map(() => 'lien dans un lien') : ['pas trois entrées']);
/* NOS OFFRES, À PARTIR DE LA SITUATION — 1er décembre 2026. Le bouton plein
   mène à la page de l'offre (« Découvrir… ») ; la réservation directe reste
   dans la carte, juste dessous, vers le calendrier de SON parcours. Les deux
   se tiennent : une carte qui ne ferait plus que l'un des deux perdrait soit
   celle qui découvre, soit celle qui connaît déjà son offre. */
dit('chaque bouton plein mène à la page de son offre', ['premiere-couronne', 'reparation-locks', 'entretien-locks'],
  entrees.map((e) => e.match(/class="btn btn--fort" href="[^"]*\/([a-z-]+)\/"/)?.[1] ?? null));
dit('… et dit « Découvrir »', [true, true, true],
  entrees.map((e) => /class="btn btn--fort"[^>]*>Découvrir /.test(e)));
dit('chaque carte réserve aussi dans le calendrier de son parcours', ['creation', 'reparation', 'entretien'],
  entrees.map((e) => e.match(/class="suite" href="[^"]*\/reserver\/\?besoin=([a-z]+)"/)?.[1] ?? null));
dit('la situation se lit à la première personne, sur chaque entrée', [true, true, true],
  entrees.map((e) => /class="entree__pour">« (?:Je|Mes) [^<]+ »<\/p>/.test(e)));
dit('l’aide au choix se lit dès le haut de la section, et sous les cartes', [true, true],
  [/class="offres-aide">[\s\S]*?\/consultation\/[\s\S]*?M’aider à choisir/.test(blocDesPortes), /id="aide-au-choix"[\s\S]*?M’aider à choisir/.test(blocDesPortes)]);
dit('… et dit ce qui commence', ['consultation', 'consultation', 'directement'],
  entrees.map((e) => /class="entree__porte">Commence par une consultation/.test(e) ? 'consultation' : /class="entree__porte">Se réserve directement/.test(e) ? 'directement' : null));
/* LA MÊME PHOTO DE LA PORTE À SA PAGE — 28 septembre 2026 : « quand on appuie
   Première Couronne et Réparation, on tombe sur une autre photo. Garder la
   même » (Yéman). On ne change pas de visage entre la carte et la page
   qu'elle ouvre. */
dit('chaque porte ouvre une page qui porte sa photo', [],
  ACCUEIL.portes.cartes.filter((c) => c.image && PAGES.find((p) => p.chemin === c.vers)?.image !== c.image).map((c) => c.vers));
dit('… et aucune ne dit « photo à venir »', false, blocDesPortes.includes('Photo de la séance à venir'));
/* LES VISAGES DE LA MAISON (23 septembre 2026) : la paire au-dessus des avis,
   et les vignettes du Journal. Ces vérifications portent la RÈGLE, jamais le
   nombre : le soir du 23, cinq portraits sont devenus deux, et un harnais qui
   comptait cinq aurait crié sur un changement voulu tout en laissant passer
   une sixième photo non inscrite. On vérifie donc, pour TOUTE image de
   personne servie : elle existe dans le dossier, elle porte une ligne au
   registre des accords, et aucun alt ne nomme quelqu'un. */
const registre = readFileSync('docs/site-revelateur/photos.md', 'utf8');
const inscriteAuRegistre = (f: string) => registre.includes('`' + f + '`');
/* La rangée « Nos clientes » est partie de l'accueil le 27 septembre 2026
   au soir (Yéman) ; ses visages servent toujours à la galerie, qui est
   vérifiée plus bas. */
dit('aucun alt de l’accueil ne porte un prénom', false, /alt="[^"]*\b(?:Mme|Madame|Mlle)\b/.test(accueil));

/* ══ LA GALERIE — 26 septembre 2026 ═══════════════════════════════════
   La règle des photos ne connaît pas les pages : une image de cliente servie
   quelque part est inscrite au registre des accords AVANT de partir, et cela
   vaut pour la galerie comme pour la rangée de l'accueil et les vignettes du
   Journal. Elle sert dix-huit photos, dont quatre qui ne servaient plus
   nulle part depuis le 23 septembre.

   ET LA PAGE TIENT DEBOUT SANS SCRIPT. L'animation n'écrit qu'une variable
   de feuille de style ; si le script ne part pas, la constellation garde sa
   place de départ et la grille se lit dessous. On le vérifie sur le HTML
   SERVI, qui est justement ce qu'un navigateur reçoit avant d'exécuter quoi
   que ce soit. */
const galerie = pages.get('/galerie/') ?? '';
dit('la galerie est servie', true, galerie.length > 0);
const photosDeLaGalerie = [...new Set([...GALERIE.boite, ...GALERIE.photos])];
dit('… chaque photo de la galerie existe dans le dossier', [],
  photosDeLaGalerie.filter((f) => !existsSync(`public/assets/photos/site/${f}`)));
dit('… et chacune est inscrite au registre des accords', [],
  photosDeLaGalerie.filter((f) => !inscriteAuRegistre(f)));
dit('… la boîte porte ses dix photos, sans place vide', 10, GALERIE.boite.length);
dit('… le HTML les pose toutes, script ou pas', [],
  GALERIE.boite.filter((f) => !galerie.includes(`photos/site/${f}`)));
dit('… et la grille aussi', [],
  GALERIE.photos.filter((f) => !galerie.includes(`photos/site/${f}`)));
/* Le premier écran ne se charge pas en différé : une image qu'on voit tout de
   suite ne s'attend pas. Tout le reste, si — la grille comme les vues pleine
   page, qui sont cachées jusqu'au clic.

   LE CONTRÔLE DIT L'INTENTION, PAS UN NOMBRE. Il comptait les `lazy` et les
   comparait au nombre de photos de la grille ; le jour où les vues pleine
   page sont arrivées, il a crié sur une page juste. Un compte est une
   coïncidence, une règle est une règle. */
const dansLaConstellation = (galerie.match(/<div class="gal-carte"[\s\S]*?<\/div><\/div>/g) ?? []).join('');
dit('la constellation ne diffère aucune de ses images', false,
  dansLaConstellation.includes('loading="lazy"'));
const figures = galerie.match(/<figure>[\s\S]*?<\/figure>/g) ?? [];
dit('… la grille les diffère toutes', [],
  figures.filter((f) => !f.includes('loading="lazy"')));
const vues = galerie.match(/<div class="gal-plein"[\s\S]*?<\/div>/g) ?? [];
dit('… et les vues pleine page aussi', [],
  vues.filter((v) => !v.includes('loading="lazy"')));
/* CHAQUE PHOTO S'OUVRE, et sans script : une ancre par photo, une vue par
   ancre. Une galerie qui ne s'ouvrirait qu'avec du JavaScript ne s'ouvrirait
   pas du tout le jour où il ne part pas. */
const ancres = new Set([...galerie.matchAll(/class="gal-ouvre" href="#([^"]+)"/g)].map((m) => m[1]));
const vuesId = new Set([...galerie.matchAll(/class="gal-plein" id="([^"]+)"/g)].map((m) => m[1]));
dit('chaque photo cliquable mène à une vue qui existe', [],
  [...ancres].filter((a) => !vuesId.has(a)));
dit('… et aucune vue ne traîne sans photo qui y mène', [],
  [...vuesId].filter((v) => !ancres.has(v)));
dit('… toutes les photos de la galerie sont cliquables',
  photosDeLaGalerie.length, ancres.size);
dit('… et chaque vue se referme', [],
  vues.filter((v) => !/href="#[^"]+" aria-label="Fermer"/.test(v)).map((v) => v.match(/id="([^"]+)"/)?.[1]));
/* FERMER NE BOUGE PAS LA PAGE. Un lien vers « # » ou « #top » remonte la page
   en haut : on fermait une photo de la grille et l'on perdait sa place. La
   fermeture vise donc un fragment qui ne nomme AUCUN élément : le navigateur
   retire la cible et ne défile nulle part. Le jour où quelqu'un donne cet id
   à un élément, la fermeture recommencera à sauter : ce contrôle le dira. */
const fermetures = new Set([...galerie.matchAll(/href="#([^"]*)" aria-label="Fermer"/g)].map((m) => m[1]));
dit('la fermeture vise un seul fragment', 1, fermetures.size);
const [fermeture = ''] = fermetures;
dit('… qui n’est ni vide ni « top », qui remontent la page', false,
  ['', 'top'].includes(fermeture.toLowerCase()));
dit('… et que rien dans la page ne porte comme id', false, galerie.includes(`id="${fermeture}"`));
/* ON FAIT LE TOUR SANS FERMER — 26 septembre 2026. « Une flèche avant et
   arrière pour naviguer entre les photos sans avoir à fermer ou retourner en
   arrière » (Yéman). La règle, pas le cas : depuis n'importe quelle vue,
   « suivante » parcourt TOUTES les vues et revient à la première, et
   « précédente » défait exactement ce que « suivante » fait. Un maillon qui
   manque, un doublon, une flèche vers une vue absente : le tour s'arrête ou
   boucle court, et ce contrôle le dit. */
const maillons = vues.map((v) => ({
  id: v.match(/class="gal-plein" id="([^"]+)"/)?.[1] ?? '',
  avant: v.match(/gal-plein__pas--avant" href="#([^"]+)"/)?.[1] ?? '',
  apres: v.match(/gal-plein__pas--apres" href="#([^"]+)"/)?.[1] ?? '',
}));
dit('chaque vue porte ses deux flèches, vers des vues qui existent', [],
  maillons.filter((m) => !vuesId.has(m.avant) || !vuesId.has(m.apres)).map((m) => m.id));
const apresDe = new Map(maillons.map((m) => [m.id, m.apres]));
const avantDe = new Map(maillons.map((m) => [m.id, m.avant]));
const tour: string[] = [];
for (let id = maillons[0]?.id ?? '', n = 0; id && n < maillons.length; n += 1) {
  tour.push(id);
  id = apresDe.get(id) ?? '';
}
dit('… « suivante » fait le tour de toutes les photos', [...vuesId].sort(), [...tour].sort());
dit('… et revient à la première', maillons[0]?.id, apresDe.get(tour[tour.length - 1] ?? ''));
dit('… « précédente » défait exactement « suivante »', [],
  maillons.filter((m) => avantDe.get(m.apres) !== m.id).map((m) => m.id));
dit('… et les flèches suivent l’ordre de la grille', GALERIE.photos.slice(0, 3).map((f) => `gal-${f.replace(/\.[a-z]+$/i, '')}`),
  tour.slice(0, 3));
/* RIEN NE DOIT AVOIR L'AIR CLIQUABLE SANS L'ÊTRE. « À quoi sert le bouton
   défiler ? » demandait Yéman : à rien. C'était une indication habillée comme
   les boutons du site. On tient donc la règle, et non le cas : tout ce que la
   scène présente comme une action mène quelque part. */
const scene = (galerie.match(/<div class="gal-scene"[\s\S]*?<\/div>\s*<\/div>/) ?? [''])[0];
const cliquables = [...scene.matchAll(/<(a|button)[^>]*>/g)].map((m) => m[0]);
dit('rien dans la scène n’a l’air cliquable sans mener quelque part', [],
  cliquables.filter((b) => !/href="[^"]+"/.test(b)));
dit('… et l’invitation à défiler mène bien à la grille', true,
  /class="defile" href="#gal-grille"/.test(galerie) && galerie.includes('id="gal-grille"'));
dit('… le menu mène à la galerie', true,
  COMMUN.nav.some((l: { vers: string }) => l.vers === '/galerie/'));
/* AUCUN PRÉNOM, comme partout ailleurs sur ce site. Le contrôle ne porte que
   sur LES IMAGES DE LA GALERIE : un premier jet lisait toute la page et
   tombait sur le texte de remplacement du verrou dans l'en-tête, qui, lui,
   doit bien dire « Maison MND ». Un contrôle trop large crie sur du juste, et
   l'on prend l'habitude de l'ignorer. */
const imagesDeLaGalerie = [
  ...(galerie.match(/<div class="gal-carte"[\s\S]*?<\/div>/g) ?? []),
  ...(galerie.match(/<figure>[\s\S]*?<\/figure>/g) ?? []),
].join('');
dit('… et aucune photo n’y est nommée', false, /alt="[^"]+"/.test(imagesDeLaGalerie));
dit('… alors que le verrou de l’en-tête, lui, se nomme', true, /alt="[^"]+"/.test(galerie));

/* LE JOURNAL NOMME SES VIGNETTES, ET UNE CLIENTE N'ILLUSTRE PAS UN DÉFAUT.
   La règle est écrite en haut de docs/site-revelateur/photos.md. Elle tient à
   une chose qu'aucun œil ne rattrape à la relecture : une cliente a dit oui
   pour PARAÎTRE sur le site, et son visage posé sur « Peut-on réparer des
   dreadlocks abîmées ? » devient une affirmation sur elle que personne ne lui
   a demandée. Tant que la vignette se tirait au sort sur le rang du fichier
   dans le dossier, le prochain article ajouté pouvait l'y poser tout seul. */
/* 1er octobre 2026 : `journal-6` (le visage de `journal-5`, une seconde fois) quitte le
   Journal, « je ne veux pas utiliser les mêmes visages deux fois » (Yéman) ; `journal-13`
   est `cliente-13.jpg` en 16/10. */
const VIGNETTES_DE_CLIENTES = ['journal-4.jpg', 'journal-5.jpg', 'journal-13.jpg',
  /* 24 septembre 2026 : trois de plus, dont un ENFANT (journal-7). La règle
     compte double pour lui. journal-9 est `cliente-2.jpg`, descendue de
     l'accueil au Journal. */
  'journal-7.jpg', 'journal-9.jpg',
  /* 26 septembre 2026 : `journal-10` est `cliente-8.jpg`, descendue du rang de
     l'accueil où elle doublait `cliente-7` — c'est la même femme. `journal-8`
     a quitté le site le même jour : sa place était la seule qu'elle occupait,
     et le contrôle d'en bas veut qu'une photo de cliente publiée serve quelque
     part. Elle n'est pas détruite, son original reste chez Yéman ; elle n'est
     simplement plus servie. */
  'journal-10.jpg'];
/* Les mots par lesquels un article nomme un défaut. La liste s'allonge avec
   le Journal : un article qui parlera de chute, d'odeur ou de moisissure
   s'ajoute ici le jour où il est écrit. */
const NOMME_UN_DEFAUT = /abîm|cass|trop lourd|fine|perdue|néglig|chute|pellicule|moisi|odeur|créées ailleurs/i;
const articlesDuJournal = readdirSync('docs/site-revelateur/journal')
  .filter((f) => f.endsWith('.md') && f !== 'index.md')
  .map((f) => {
    const tete = readFileSync(join('docs/site-revelateur/journal', f), 'utf8').replace(/\r\n/g, '\n').split('\n---\n')[0];
    const champ = (c: string) => tete.match(new RegExp(`^${c}:\\s*"?(.*?)"?\\s*$`, 'm'))?.[1] ?? '';
    return { fichier: f, slug: champ('slug'), titre: champ('titre'), image: champ('image'), portrait: champ('portrait'), date: champ('date') };
  });
dit('le Journal a ses dix articles', 10, articlesDuJournal.length);
/* UNE DATE PAR ARTICLE — 11 octobre 2026 (Yéman : « tous les articles ont été
   écrits le 17 septembre, choisis des dates différentes ») : jamais deux le
   même jour, jamais avant la naissance du site (17 septembre 2026), jamais
   après le jour de la construction ; la grille et l'accueil, du plus récent
   au plus ancien. */
const datesDuJournal = articlesDuJournal.map((a) => a.date);
const leJourDuSite = new Date(statSync(join('revelateur', 'index.html')).mtime).toISOString().slice(0, 10);
dit('… chacun a sa date, et deux articles ne partagent pas un jour', 10, new Set(datesDuJournal.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))).size);
dit('… aucune avant le 17 septembre 2026, aucune après la construction', [], articlesDuJournal.filter((a) => a.date < '2026-09-17' || a.date > leJourDuSite).map((a) => `${a.slug} ${a.date}`));
const tempsDe = (html: string) => [...html.matchAll(/<time datetime="(\d{4}-\d{2}-\d{2})">/g)].map((m) => m[1]);
const duPlusRecent = [...datesDuJournal].sort().reverse();
dit('… la grille du Journal va du plus récent au plus ancien', duPlusRecent, tempsDe(pages.get('/journal/') ?? ''));
dit('… et l’accueil montre les trois plus récents', duPlusRecent.slice(0, 3), tempsDe(accueil));
dit('le premier du mois se dit « 1er », sur toute page servie', [],
  [...pages].filter(([, h]) => />1 (janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre) \d{4}/.test(h)).map(([c]) => c));
dit('… et chacun NOMME sa vignette, au lieu de la tirer au sort', [], articlesDuJournal.filter((a) => !a.image).map((a) => a.fichier));
dit('… chaque vignette existe dans le dossier des photos', [], articlesDuJournal.filter((a) => !existsSync(`public/assets/photos/site/${a.image}`)).map((a) => a.image));
dit('… et chaque vignette est inscrite au registre des accords', [], articlesDuJournal.filter((a) => !inscriteAuRegistre(a.image)).map((a) => a.image));
const vignettesServies = [...(pages.get('/journal/') ?? '')
  /* Depuis le 28 septembre 2026 la carte porte aussi sa catégorie (`data-cat`) après le lien. */
  .matchAll(/class="article" href="[^"]*\/journal\/([^/"]+)\/"[^>]*>(?:<picture><source [^>]*>)?<img src="[^"]*photos\/site\/([^"]+)"/g)]
  .map((m) => `${m[1]} · ${m[2]}`);
/* La paire article · vignette compte, pas l'ordre : depuis le 11 octobre 2026
   la grille va du plus récent au plus ancien (vérifié plus haut). */
dit('… et la page servie pose bien celle-là sur cet article-là',
  articlesDuJournal.map((a) => `${a.slug} · ${a.image}`).sort(), [...vignettesServies].sort());
dit('AUCUNE CLIENTE n’illustre un article qui nomme un défaut', [],
  articlesDuJournal.filter((a) => VIGNETTES_DE_CLIENTES.includes(a.image) && NOMME_UN_DEFAUT.test(a.titre))
    .map((a) => `${a.image} sur « ${a.titre} »`));
/* UN VISAGE PAR ARTICLE, ET LA PHOTO EN GRAND — 1er octobre 2026. */
dit('aucune vignette ne sert deux articles', articlesDuJournal.length, new Set(articlesDuJournal.map((a) => a.image)).size);
dit('… chaque portrait nommé existe et tient au registre', [],
  articlesDuJournal.filter((a) => a.portrait && (!existsSync(`public/assets/photos/site/${a.portrait}`) || !inscriteAuRegistre(a.portrait))).map((a) => a.portrait));
dit('… aucun portrait ne sert deux articles', articlesDuJournal.filter((a) => a.portrait).length,
  new Set(articlesDuJournal.filter((a) => a.portrait).map((a) => a.portrait)).size);
dit('… et le portrait d’un article qui nomme un défaut n’est jamais celui d’une cliente', [],
  articlesDuJournal.filter((a) => /^cliente-/.test(a.portrait) && NOMME_UN_DEFAUT.test(a.titre)).map((a) => `${a.portrait} sur « ${a.titre} »`));
dit('la page d’un article montre sa photo en grand, à côté du titre', [],
  articlesDuJournal.filter((a) => !new RegExp(`class="page-hero"[\\s\\S]*?photos/site/${(a.portrait || a.image).replace('.jpg', '')}\\.`).test(pages.get(`/journal/${a.slug}/`) ?? '')).map((a) => a.slug));
dit('… et chaque vignette de cliente sert bien quelque part', [],
  VIGNETTES_DE_CLIENTES.filter((v) => !articlesDuJournal.some((a) => a.image === v)));
/* LES PROMESSES SONT PARTIES LE 27 SEPTEMBRE 2026 avec l'épure. Le
   diagnostic se joue sur l'accueil, entre les portes et les offres. */
/* 17 novembre 2026 : le diagnostic en cinq questions est fermé, la carte de l'accueil mène à la consultation. */
dit('le diagnostic ne se joue plus sur l’accueil : la carte mène à la consultation', [false, true], [accueil.includes('data-ilot="triage"'), /<section class="diag sombre" id="diagnostic">[\s\S]{0,900}href="[^"]*\/consultation\/"/.test(accueil)]);
/* L'ACCUEIL ALLÉGÉ — 11 octobre 2026 (Yéman) : « ça alourdit les pages, garder
   juste la remise qui vient avec ». Les offres et le parrainage quittent
   l'accueil (leurs pages restent), la carte cadeau descend après les avis. */
dit('… entre les portes et la Maison', true,
  accueil.indexOf('id="portes"') < accueil.indexOf('id="diagnostic"') && accueil.indexOf('id="diagnostic"') < accueil.indexOf('id="maison"'));
dit('ni la section des offres ni celle du parrainage ne vivent sur l’accueil', [false, false, false],
  [accueil.includes('data-ilot="offres"'), accueil.includes('id="offres"'), accueil.includes('id="parrainage"')]);
dit('… et leurs pages restent', [true, true], [pages.has('/les-offres/'), pages.has('/parrainage/')]);
dit('la carte cadeau vient après les avis, avant les ingrédients', true,
  accueil.indexOf('id="avis"') > -1 && accueil.indexOf('id="avis"') < accueil.indexOf('id="offrir"') && accueil.indexOf('id="offrir"') < accueil.indexOf('id="ingredients"'));
/* AUCUN ÎLOT NE POSE UN LIEN RELATIF — 24 septembre 2026.

   « Quand on appuie le bouton J'en profite ce n'est branché à rien » (Yéman).
   Ce n'était pas un bouton sans destination : l'îlot des offres écrivait
   `../reserver/`, ce qui tombe juste depuis /revelateur/les-offres/ et sort du
   site depuis /revelateur/, sur une page qui répond 404. Le MÊME composant
   sert les deux pages : un îlot ne connaît pas la profondeur de celle qui le
   monte, donc aucun `../` ne peut être juste partout.

   Cette vérification lit la SOURCE et non les pages, et c'est tout l'intérêt :
   un îlot se monte par script, son lien n'existe dans aucun HTML généré. Le
   reste de ce harnais n'aurait jamais pu l'attraper. Les liens des îlots
   passent par `base()`, qui lit la base posée à la construction. */
const ILOTS = 'src/apps/revelateur/ilots';
/* Les commentaires sont effacés AVANT la lecture, en gardant les retours à la
   ligne. Sans cela la vérification s'attrape elle-même : le commentaire qui
   explique la panne cite `../reserver/`, et un exemple dans une explication
   n'est pas un lien. */
const sansCommentaires = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, (bloc) => bloc.replace(/[^\n]/g, ' '));
const liensRelatifs = readdirSync(ILOTS).filter((f) => f.endsWith('.tsx')).flatMap((f) => sansCommentaires(readFileSync(join(ILOTS, f), 'utf8'))
  .split('\n')
  .filter((l) => /['"`]\.\.\//.test(l) && !/\bfrom\s*['"]\.\./.test(l) && !l.trim().startsWith('//'))
  .map((l) => `${f} · ${l.trim().slice(0, 52)}`));
dit('aucun îlot ne pose un lien relatif', [], liensRelatifs);
/* La porte d'une offre vit dans offre-porte.ts depuis le 11 octobre 2026 :
   la carte des offres et la remise qui revient la lisent toutes deux. */
dit('… et l’îlot des offres bâtit ses portes depuis la base du site', true,
  readFileSync(join(ILOTS, '..', 'offre-porte.ts'), 'utf8').includes("import.meta.env.BASE_URL")
  && /from '\.\.\/offre-porte'/.test(readFileSync(join(ILOTS, 'Offres.tsx'), 'utf8')));

/* ── L'ACCUEIL ÉPURÉ, ET DES MOTS QUI AFFIRMENT — 22 septembre 2026 ────
   « Le salon existe depuis 2010 », « épure-moi cette page », « évite les
   mots négatifs » (Yéman). Le bandeau et la bande de confiance ne vivent plus
   sur l'accueil ; les phrases retirées ne doivent pas revenir par une
   réécriture. */
dit('la Maison existe depuis 2010, nulle part 2014', true, accueil.includes('depuis 2010') && !accueil.includes('2014'));
/* UNE SEULE EXCEPTION — 22 octobre 2026. « En 2014, il nous a quittés. » :
   la phrase de Yéman dans le chapitre de Kolétan (Notre histoire) dit l'année
   de son départ, pas celle de la Maison. Elle seule, mot pour mot, et sur
   cette page seulement ; tout autre 2014 crie encore. */
const KOLETAN_2014 = 'En 2014, il nous a quittés.';
dit('… sur chaque page servie', [], [...pages].filter(([c, h]) => (c === '/notre-histoire/' ? h.split(KOLETAN_2014).join('') : h).includes('2014')).map(([c]) => c));
dit('le bandeau de l’offre ne vit plus sur l’accueil', false, accueil.includes('data-ilot="bandeau-offre"'));
dit('la bande de confiance non plus', false, accueil.includes('class="confiance sombre"'));
dit('le titre des offres affirme', false, /à quelles conditions|Aucun prix|ne solde pas|non cumulable|Rien à payer/.test(accueil));

/* ── AUCUN ACCENT GRAVE DANS UN COMMENTAIRE DE GABARIT ──────────────
   Les gabarits de genere-revelateur.mjs sont des template literals : un
   accent grave dans un commentaire HTML les referme, et le générateur plante
   sans rien écrire. Trois notes écrites (REPRENDRE.md:279 et :711,
   lettres-du-pret.ts:176) n'ont pas suffi, le 22 septembre 2026 le piège
   s'est refermé une troisième fois. Une règle qui ne vit qu'en prose se
   lit après avoir écrit ; celle-ci se lit avant de publier. */
const generateur = readFileSync('scripts/genere-revelateur.mjs', 'utf8');
const commentairesAvecAccentGrave = [...generateur.matchAll(/<!--([\s\S]*?)-->/g)]
  .filter((m) => m[1].includes('`'))
  .map((m) => m[1].trim().slice(0, 60));
dit('aucun accent grave dans un commentaire HTML du générateur', [], commentairesAvecAccentGrave);

/* ── LE RAPPEL PROMIS EXISTE ───────────────────────────────────────── */
dit('la page /rappel/ est écrite', true, pages.has('/rappel/'));
dit('… et monte le formulaire de rappel', true, (pages.get('/rappel/') ?? '').includes('data-ilot="demande"'));
/* Les consultations se réservent en ligne (RESERVABLES : creation, reparation,
   entretien, enfant) ; seule la formation passe par le rappel. */
const premiere = pages.get('/premiere-couronne/') ?? '';
const formations = pages.get('/formations/') ?? '';
dit('« Me faire rappeler » mène au rappel, avec le parcours', true, formations.includes('/rappel/?besoin=formation">Me faire rappeler'));
dit('… et plus au calendrier', false, /\/reserver\/\?besoin=\w+">Me faire rappeler/.test(formations));
dit('le pied envoie « Me faire rappeler » au rappel, sur chaque page', true,
  [...pages.values()].every((h) => /rappel\/">Me faire rappeler/.test(h)));
/* LE RAPPEL SE PREND DEPUIS LE PIED depuis le 27 septembre 2026 : l'appel
   de fin d'accueil est devenu la devise en grand, et « Me faire rappeler »
   vit dans la colonne Contact du pied de page, sur toutes les pages. */
dit('l’accueil mène au rappel depuis le pied de page', true, /rappel\/"[^>]*>Me faire rappeler/.test(accueil));

/* ── LA BARRE DU BAS NE RÉPÈTE PLUS LE MÊME LIEN ───────────────────── */
const entretien = pages.get('/entretien-locks/') ?? '';
dit('la barre du bas d’une page réservable offre WhatsApp en second', true,
  /class="barre-mobile">.*data-wa="entretien"/s.test(entretien) && !entretien.includes('Autre heure'));
dit('… sur la Première Couronne aussi, sans « Autre heure »', true,
  /class="barre-mobile">.*data-wa="creation"/s.test(premiere) && !premiere.includes('Autre heure'));
dit('celle d’une page non réservable offre le rappel', true, /class="barre-mobile">.*\/rappel\/\?besoin=formation">Me faire rappeler/s.test(formations));

/* ── L'APPEL DE FIN NE RÉPÈTE PLUS LE TITRE ────────────────────────── */
const h1 = premiere.match(/<h1>([^<]+)<\/h1>/)?.[1] ?? '';
dit('l’appel de fin de page ne répète pas le H1', false, premiere.includes(`<section class="appel"><div class="conteneur"><div><h2>${h1}</h2>`));

/* ── UNE OFFRE DE VITRINE EST EN COURS SANS DATES ──────────────────── */
dit('une offre active sans dates est « en cours »', 'cours', etatDeLOffre({ active: true }));
dit('… inactive, elle dort', 'dort', etatDeLOffre({ active: false }));

/* ── L'ÉTAT DES LIEUX DU 24 SEPTEMBRE 2026, TENU ────────────────────── */

/* 9 · Le lien d'évitement : premier de chaque page, cible focalisable,
   visible seulement au clavier (déplacé hors écran, jamais display:none). */
dit('chaque page ouvre sur le lien d’évitement, avant tout le reste', [],
  [...pages].filter(([, h]) => !/<body[^>]*>\s*<a class="evitement" href="#contenu">Aller au contenu<\/a>/.test(h)).map(([c]) => c));
dit('… et le contenu principal porte sa cible, focalisable', [],
  [...pages].filter(([, h]) => !h.includes('<main id="contenu" tabindex="-1">')).map(([c]) => c));
const regleEvitement = feuille.match(/\.evitement\s*\{[^}]*\}/)?.[0] ?? '';
dit('… sorti de l’écran par un déplacement, jamais par display:none', true,
  /transform:\s*translateY\(-/.test(regleEvitement) && !/display:\s*none/.test(regleEvitement) && /\.evitement:focus\s*\{[^}]*transform:\s*none/.test(feuille));

/* 6 · Les photos offrent leur WebP. L'attente vient de la règle : TOUTE image
   du dossier des photos servie en JPEG est enveloppée d'un <picture> qui
   propose le jumeau, et tout JPEG du dossier a un jumeau plus léger. */
const jumeau = (f: string) => f.replace(/\.jpe?g$/i, '.webp');
const photosNues = [...pages].flatMap(([c, h]) => {
  const toutes = [...h.matchAll(/<img[^>]* src="\/assets\/photos\/site\/[^"]+\.jpe?g"/g)].length;
  const vetues = [...h.matchAll(/<picture><source type="image\/webp" srcset="\/assets\/photos\/site\/([^"]+)\.webp"><img[^>]* src="\/assets\/photos\/site\/\1\.jpe?g"/g)].length;
  return toutes === vetues ? [] : [`${c} : ${toutes - vetues} photo(s) sans WebP`];
});
dit('chaque photo servie est enveloppée d’un <picture> qui offre son WebP', [], photosNues);
const jpgs = readdirSync('public/assets/photos/site').filter((f) => /\.jpe?g$/i.test(f));
dit('chaque JPEG du dossier des photos a son jumeau WebP', [], jpgs.filter((f) => !existsSync(`public/assets/photos/site/${jumeau(f)}`)));
/* Et la construction fabrique les jumeaux elle-même, avant de construire :
   une photo ajoutée sans conversion n'existe pas comme cas. */
dit('… et build-sites les fabrique avant toute construction', true,
  /execSync\('node scripts\/photos-en-webp\.mjs'[\s\S]*?for \(const site of SITES\)/.test(readFileSync('scripts/build-sites.mjs', 'utf8')));
dit('… plus léger que lui', [], jpgs.filter((f) => existsSync(`public/assets/photos/site/${jumeau(f)}`) && statSync(`public/assets/photos/site/${jumeau(f)}`).size >= statSync(`public/assets/photos/site/${f}`).size));
dit('… et l’image de partage reste le JPEG, que les aperçus lisent partout', true, /og:image" content="[^"]*\.jpg"/.test(accueil));

/* LA BOÎTE EFFACÉE ET L'ENFANT QUI NE DESSINE RIEN — 24 septembre 2026, au
   soir. `picture { display: contents }` efface la boîte du <picture> mais
   PROMEUT ses enfants au rang d'éléments du conteneur : la <source>, qui ne
   dessine rien, prenait quand même une case sur la grille des fondateurs, la
   photo passait à droite et le texte à la ligne. Rien ne le disait dans le
   HTML ni dans la feuille lue séparément, et c'est Yéman qui l'a vu en ligne.

   Cette règle tient la CAUSE : une boîte effacée n'a le droit de l'être que
   si ce qu'elle contient et qui ne dessine rien l'est aussi. La mise en page
   elle-même se prouve au rendu, pas ici. */
const efface = (selecteur: string, valeur: string) =>
  /* String.raw, et non un gabarit nu : dans un gabarit, `\}` vaut « } » et
     `\s` vaut « s », ce qui rend le motif inoffensif et le contrôle MORT. Il
     l'a été le temps d'un essai, et c'est la panne remise qui l'a dit. */
  new RegExp(String.raw`(^|\})\s*${selecteur}\s*\{[^}]*display:\s*${valeur}`, 'm').test(feuille);
dit('quand la feuille efface la boîte du <picture>, sa <source> ne peut pas prendre une case', [],
  efface('picture', 'contents') && !efface(String.raw`(?:picture\s*>\s*)?source`, 'none')
    ? ['picture efface sa boîte, la <source> garde la sienne'] : []);

/* 6 · L'icône d'onglet est une icône : chaque <link> d'icône nomme sa taille,
   le fichier existe et fait exactement cette taille (lue dans l'en-tête PNG). */
const taillePng = (f: string) => { const b = readFileSync(f); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };
const icones = [...accueil.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*sizes="(\d+x\d+)"[^>]*href="([^"]+)"/g)].map((m) => ({ taille: m[1], href: m[2] }));
dit('l’onglet et l’écran d’accueil ont leurs icônes, aux tailles annoncées', ['180x180', '192x192', '32x32'],
  icones.map((i) => (existsSync(`public${i.href}`) && taillePng(`public${i.href}`) === i.taille ? i.taille : `${i.taille} manquante ou fausse`)).sort());
dit('… plus jamais le monogramme de 1600 pixels en icône', false, /<link rel="icon"[^>]*monograms/.test(accueil));
const manifeste = accueil.match(/<link rel="manifest" href="([^"]+)"/)?.[1] ?? '';
const manifesteLu = manifeste && existsSync(`public${manifeste}`) ? JSON.parse(readFileSync(`public${manifeste}`, 'utf8')) : null;
dit('le manifeste existe, et ses icônes aussi, à leur taille', ['192x192', '512x512'],
  (manifesteLu?.icons ?? []).map((i: { src: string; sizes: string }) => (existsSync(`public${i.src}`) && taillePng(`public${i.src}`) === i.sizes ? i.sizes : `${i.sizes} manquante ou fausse`)));
dit('… et reste un site, pas une application', 'browser', manifesteLu?.display);

/* 4 et 8 · La fiche structurée relie exactement les comptes que le contenu
   nomme, le pied les porte dans le même ordre, et la position n'est écrite
   que si le contenu la connaît. Les horaires viennent du Trône : la forme
   pure s'éprouve ici sans réseau. */
const graphe = JSON.parse(accueil.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] ?? '{}')['@graph'] ?? [];
const fiche = graphe.find((n: { '@type': string }) => n['@type'] === 'HairSalon') ?? {};
const comptes = (['instagram', 'facebook', 'tiktok', 'google'] as const).map((k) => COMMUN.comptes?.[k]).filter(Boolean);
dit('la fiche structurée relie exactement les comptes que le contenu nomme', comptes, fiche.sameAs ?? []);

/* LE RÉFÉRENCEMENT DANS LES IA — 2 novembre 2026. L'ancien nom relie la fiche
   Google et les comptes, qui le portent encore, à la Maison ; le résumé pour
   les IA (revelateur/llms.txt) naît avec les pages, des mêmes données. */
dit('la fiche structurée dit l’ancien nom, pour que les IA relient la fiche Google', 'M Natural Dreadlocks', fiche.alternateName);
const llms = existsSync('revelateur/llms.txt') ? readFileSync('revelateur/llms.txt', 'utf8') : '';
const lienLlms = (chemin: string) => `(__LIEN_DU_SITE__${chemin.replace(/^\//, '')})`;
dit('le résumé pour les IA : la Maison, son adresse, sa réservation, chaque page des moteurs', [true, true, true, true], [
  llms.startsWith(`# ${COMMUN.nom}\n`),
  llms.includes(COMMUN.editeur.rue),
  llms.includes('__LIEN_DU_SITE__reserver/'),
  PAGES.filter((p) => !p.enAttente && !p.horsDesMoteurs).every((p) => llms.includes(lienLlms(p.chemin))),
]);
dit('… sans montant, sans Kolétan, sans page hors des moteurs', [false, false, false], [
  /\d[\d  .]*[  ]?(F|FCFA|XOF)\b/.test(llms),
  /Kolétan/i.test(llms),
  PAGES.filter((p) => p.enAttente || p.horsDesMoteurs).some((p) => llms.includes(lienLlms(p.chemin))),
]);
/* UNE ADRESSE LUE DANS DU HTML SE DÉSÉCHAPPE — 26 septembre 2026. L'adresse de
   la fiche Google porte maintenant un `&`, et le générateur l'écrit `&amp;`,
   ce qui est la bonne façon de l'écrire : un navigateur relit bien `&`. Ce
   contrôle, lui, comparait le texte brut de l'attribut et criait sur une page
   juste. Aucune des adresses du pied n'avait jamais porté de `&` avant ce
   jour, et le défaut dormait là depuis le début. */
const deshtml = (t: string) => t.replace(/&amp;/g, '&').replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
/* LA COLONNE « NOUS SUIVRE » SEULE — 11 octobre 2026 : depuis que l'adresse
   de la porte s'écrit au pied, reliée à la fiche Google, le pied porte un
   lien de plus en nouvel onglet ; ce n'est pas un compte. Les titres des
   colonnes sont des h3 depuis la revue des pages (un h4 sous un h2 sautait
   un niveau). */
dit('… le pied du site les porte, dans le même ordre, en nouvel onglet', comptes,
  [...((accueil.split('<footer>')[1] ?? '').split('<h3>Nous suivre</h3>')[1]?.split('</ul>')[0] ?? '').matchAll(/<a href="([^"]+)" target="_blank" rel="noopener">/g)]
    .map((m) => deshtml(m[1])));
/* LA PORTE ET SES HEURES AU PIED DE CHAQUE PAGE — 11 octobre 2026 : l'adresse
   entière, reliée à la fiche Google ; la semaine quand la Maison l'a
   descendue ; la ligne de l'état du jour, cachée jusqu'à sa lecture. */
const piedDe = (html: string) => html.split('<footer>')[1] ?? '';
const lesPages = [...pages.values()];
dit('chaque page porte l adresse de la porte au pied, reliee a la fiche', true,
  lesPages.every((h) => piedDe(h).includes(`<p class="pied-adresse"><a href="${COMMUN.comptes?.google?.replace(/&/g, '&amp;')}" target="_blank" rel="noopener">${COMMUN.editeur.adresseComplete}</a></p>`)));
dit('… et la ligne de l etat du jour, cachee jusqu a sa lecture', true,
  lesPages.every((h) => /<p class="pied-etat" data-etat-maison hidden><\/p>/.test(piedDe(h))));
dit('… la position seulement si le contenu la connaît', COMMUN.position ?? null,
  fiche.geo ? { latitude: fiche.geo.latitude, longitude: fiche.geo.longitude } : null);
dit('… la fiche Google est la carte', COMMUN.comptes?.google ?? null, fiche.hasMap ?? null);
/* L'ADRESSE DE LA FICHE S'OUVRE SUR UN TÉLÉPHONE — 26 septembre 2026. Elle
   s'écrivait `maps/place/?q=place_id:…`. L'application Maps l'attrape avant le
   navigateur, prend l'identifiant pour du TEXTE À CHERCHER et affiche « No
   results found » ; Yéman est tombé dessus, capture à l'appui. C'est une panne
   qu'aucun contrôle de page ne voyait, parce que le lien EXISTE, pointe vers
   google.com et rend 200 : seul son FORMAT est faux. On tient donc le format,
   pas la présence. */
const lienGoogle = COMMUN.comptes?.google ?? '';
dit('la fiche Google s’écrit dans la forme que Google documente', true,
  /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&/.test(lienGoogle));
dit('… elle nomme le lieu par son identifiant', true, /[?&]query_place_id=[A-Za-z0-9_-]{10,}/.test(lienGoogle));
dit('… et porte le `query` que Google exige', true, /[?&]query=[^&]+/.test(lienGoogle));
dit('… plus jamais la forme que l’application prend pour une recherche', false,
  lienGoogle.includes('place_id:'));
/* LE REPLI TOMBE SUR LA PORTE. Si l'identifiant n'est pas honoré, c'est
   `query` qui décide seul de ce qu'on trouve : il doit porter les coordonnées
   de la Maison, pas celles d'ailleurs, et pas un nom qu'elle quitte. */
const q = decodeURIComponent((lienGoogle.match(/[?&]query=([^&]+)/) ?? [])[1] ?? '');
const [qLat, qLon] = q.split(',').map(Number);
dit('… et son repli tombe sur la porte de la Maison', true,
  Number.isFinite(qLat) && Number.isFinite(qLon)
  && Math.abs(qLat - (COMMUN.position?.latitude ?? 0)) < 1e-5
  && Math.abs(qLon - (COMMUN.position?.longitude ?? 0)) < 1e-5);
dit('… un ordre de grandeur, jamais un chiffre', true, fiche.priceRange === '$$' && !/\d/.test(String(fiche.priceRange)));
if (fiche.openingHoursSpecification) {
  dit('… les horaires écrits ouvrent avant de fermer, un jour au moins chacun', [],
    (fiche.openingHoursSpecification as { dayOfWeek: string[]; opens: string; closes: string }[]).filter((r) => !r.dayOfWeek.length || !(r.opens < r.closes)));
} else console.log('—     la fiche ne porte pas d’horaires : base non lue à la génération, ou semaine vide au Trône.');
dit('les horaires du Trône se regroupent par jours consécutifs aux mêmes heures, et un jour fermé n’écrit rien',
  [{ '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], opens: '09:00', closes: '18:00' },
   { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Saturday'], opens: '09:00', closes: '14:00' }],
  horairesStructures([
    { key: 'dim', open: '09:00', close: '18:00', closed: true },
    ...['lun', 'mar', 'mer', 'jeu', 'ven'].map((key) => ({ key, open: '09:00', close: '18:00', closed: false })),
    { key: 'sam', open: '09:00', close: '14:00', closed: false },
  ]));
dit('… une heure mal écrite ou à l’envers ne sort pas', [], horairesStructures([{ key: 'lun', open: '18:00', close: '09:00', closed: false }, { key: 'mar', open: '9h', close: '18:00', closed: false }]));
/* Le Trône écrit « 08h00 » et « 20h30 » : lus tels quels, écrits « 08:00 ». */
dit('… et la forme du Trône, « 08h00 », s’écrit « 08:00 »',
  [{ '@type': 'OpeningHoursSpecification', dayOfWeek: ['Tuesday', 'Wednesday'], opens: '08:00', closes: '20:30' }],
  horairesStructures([{ key: 'lun', open: '08h00', close: '19h00', closed: true }, { key: 'mar', open: '08h00', close: '20h30', closed: false }, { key: 'mer', open: '08h00', close: '20h30', closed: false }]));

/* 7 · Les offres sont dans la page avant le script, quand la construction a
   pu lire la base. La règle : l'onglet ouvert montre les offres en cours,
   sinon celles à venir ; l'accueil montre les offres en cours, sans onglets ;
   chaque carte écrit son code ; le JSON ne peut pas fermer son script. */
const pageOffres = pages.get('/les-offres/') ?? '';
const initialesBrutes = pageOffres.match(/<div data-ilot="offres">\s*<script type="application\/json" data-initiales>([\s\S]*?)<\/script>/)?.[1];
if (initialesBrutes === undefined) {
  console.log('—     les offres ne sont pas écrites dans la page (base non lue à la génération) : l’îlot les montera, rien à éprouver ici.');
} else {
  const initiales = JSON.parse(initialesBrutes) as { code?: string; active?: boolean; du?: string; au?: string; placesParJour?: number }[];
  const enCours = initiales.filter((o) => etatDeLOffre(o) === 'cours');
  const aVenir = initiales.filter((o) => etatDeLOffre(o) === 'venir');
  const cartes = (h: string) => (h.match(/<article class="offre-site/g) ?? []).length;
  dit('la page des offres écrit ses cartes dans le HTML : en cours, sinon à venir', enCours.length || aVenir.length, cartes(pageOffres));
  /* Depuis le 11 octobre 2026, l'accueil n'écrit plus de carte d'offre : la remise qui revient la porte. */
  dit('… l’accueil n’écrit plus de carte d’offre', 0, cartes(accueil));
  dit('… et n’y pose aucun onglet', false, accueil.includes('role="tablist"'));
  const montrees = enCours.length ? enCours : aVenir;
  dit('… chaque carte écrit son code en toutes lettres', [], montrees.filter((o) => o.code && !((o.placesParJour ?? 0) > 0) && !pageOffres.includes(`<b>${o.code}</b>`)).map((o) => o.code));
  /* PLACES LIMITÉES (4 novembre 2026) : aucun code à taper, la remise se pose
     avec la place ; la carte le dit, « sans code · Places limitées ». */
  dit('… une offre à places n’écrit pas son code, elle dit « sans code · Places limitées »', [], montrees
    .filter((o) => (o.placesParJour ?? 0) > 0 && (pageOffres.includes(`<b>${o.code}</b>`) || !pageOffres.includes('<span>sans code</span><b>Places limitées</b>')))
    .map((o) => o.code));
  dit('… le JSON ne peut pas fermer son script', false, /<\/|<script/i.test(initialesBrutes));
  dit('… ni leurs données', false, accueil.includes(`<script type="application/json" data-initiales>${initialesBrutes}</script>`));
}

/* ══ LA MAISON REVISITÉE — 27 septembre 2026, maquette validée ══════════
   Ce que la maquette a promis et que la page doit tenir : « Réserver »
   toujours ce mot dans la barre ; le défilé des marques sans couture (chaque
   marque deux fois, la seconde muette) et aucun logo annoncé qui n'existe
   pas ; la page « Offrir » servie, au menu, avec ses trois motifs posés par
   la feuille ; et rien qui s'enfonce ou glisse au survol. */
dit('la barre dit « Réserver », toujours ce mot', true, /class="btn btn--plein" href="[^"]*\/reserver\/">Réserver<\/a>/.test(accueil.split('</header>')[0] ?? ''));
const laPiste = (accueil.split('class="defile__piste"')[1] ?? '').split('</section>')[0];
dit('le défilé des marques porte chaque marque deux fois, la boucle sans couture', [],
  COMMUN.marques.filter((m) => laPiste.split(m.logo ? `alt="${m.nom}"` : `>${m.nom}<`).length - 1 !== 2).map((m) => m.nom));
dit('… la seconde piste est muette pour les lecteurs d’écran', COMMUN.marques.length, (laPiste.match(/aria-hidden="true"/g) ?? []).length);
dit('… et chaque logo annoncé existe', [], COMMUN.marques.filter((m) => m.logo && !existsSync(`public/assets/marques/${m.logo}`)).map((m) => m.logo));
dit('la page « Offrir » est servie et compose sa carte', true, (pages.get('/offrir/') ?? '').includes('data-ilot="offrir"'));
/* LE CALIBRE ARRIVE JUSQU'AU PRIX — 28 septembre 2026. « J'ai choisi Pico
   mais les prix de reprise sont restés à 25 000 F » (Yéman) : le calcul
   était juste et éprouvé, mais l'écran ne lui passait pas le calibre. Une
   couture s'éprouve de bout en bout : chaque prix que l'îlot affiche ou
   additionne reçoit le contexte. Source lue sans ses commentaires. */
const reserverSrc = readFileSync('src/apps/revelateur/ilots/Reserver.tsx', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
dit('la réservation passe le calibre à chaque prix qu’elle affiche', [],
  [...reserverSrc.matchAll(/prix(?:Ferme|Dit)\(s(?:, devise)?\)/g)].map((m) => m[0]));
dit('… et le passe bien quelque part', true, /prixDit\(s, devise, ctx\)/.test(reserverSrc) && /prixFerme\(s, ctx\)/.test(reserverSrc));
dit('… le menu y mène', true, COMMUN.nav.some((l) => l.vers === '/offrir/'));
const MOTIFS = ['medaillon-seul-cuivre.png', 'allover-aere-indigo-ivoire.png', 'medaillon-aere-ivoire-cuivre.png'];
dit('les trois motifs de la carte existent', [], MOTIFS.filter((f) => !existsSync(`public/assets/motifs/${f}`)));
dit('… et la feuille les pose', [], MOTIFS.filter((f) => !feuilleSite.includes(`/assets/motifs/${f}`)));
/* Les bandes indigo portent l'allover et le médaillon, la devise et les
   marques leur sceau de cire (27 septembre 2026 au soir). */
const MOTIFS_DES_BANDES = ['allover-aere-indigo-cuivre.png', 'cire-cuivre.png'];
dit('les motifs des bandes existent', [], MOTIFS_DES_BANDES.filter((f) => !existsSync(`public/assets/motifs/${f}`)));
dit('… le sceau de cire signe la devise et les marques', 2, (accueil.match(/class="cire" src="\/assets\/motifs\/cire-cuivre\.png"/g) ?? []).length);
dit('rien ne s’enfonce ni ne glisse au survol', [],
  [...feuilleSite.matchAll(/^([^{\n]*:hover[^{\n]*)\{[^}]*transform:\s*translate/gm)].map((m) => m[1].trim()));
dit('la galerie d’hier est gardée telle quelle', true,
  (pages.get('/galerie/') ?? '').includes('class="gal-rail"') && accueil.includes('href="/galerie/"'));

/* ── LA MAISON NE SE DIT JAMAIS « SALON » — 1er octobre 2026 ────────────
   La règle date du récit (30 septembre), mais deux pages légales écrites
   avant elle la contredisaient encore en ligne : « de vive voix au salon »
   (politique de données), « se règle au salon » (conditions). Personne ne
   relit une page légale ; le harnais, si. On lit ce que la visiteuse lit :
   le texte, les titres, les descriptions et les légendes d'image, pas les
   données structurées (où « HairSalon » est le type que Google attend).
   Le Journal reste libre de nommer les salons des AUTRES. */
const ceQueLitLaVisiteuse = (h: string) => {
  const sansCode = h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ');
  const attributs = [...sansCode.matchAll(/\b(?:alt|title|aria-label|content)="([^"]*)"/g)].map((m) => m[1]).join(' ');
  return `${sansCode.replace(/<[^>]+>/g, ' ')} ${attributs}`;
};
const ditSalon = (h: string) => /\bsalons?\b/i.test(ceQueLitLaVisiteuse(h));
dit('le contrôle voit « salon » dans une phrase', true, ditSalon('<p>de vive voix au salon.</p>'));
dit('… et dans une légende d’image', true, ditSalon('<img alt="Le salon de la Maison" src="x.jpg">'));
dit('… mais pas dans les données structurées', false, ditSalon('<p>À la Maison.</p><script type="application/ld+json">{"@type":"HairSalon"}</script>'));
dit('aucune page ne dit « salon » pour la Maison (le Journal peut nommer ceux des autres)', [],
  [...pages].filter(([c, h]) => !c.startsWith('/journal/') && ditSalon(h)).map(([c]) => c));

console.log(ko === 0 ? '\nTout est juste.' : `\n${ko} vérification(s) en échec.`);
/* L'AGENDA ÉCRIT DANS LA PAGE DE RÉSERVATION — 11 octobre 2026 (la vitesse du
   calendrier). Quand la construction a lu la base, /reserver/ porte l'agenda
   assemblé par la même règle que le navigateur, élagué : sa branche, ses
   prestations sans description, sa semaine, et JAMAIS les murs ni les
   créneaux pris, qui se lisent en vif. Sans base, la page le dit, et le
   calendrier lira la base : rien à éprouver ici. */
{
  const reserverHtml = pages.get('/reserver/') ?? '';
  if (/data-initiales-agenda="non"/.test(reserverHtml)) {
    console.log('—     l’agenda n’est pas écrit dans /reserver/ (base non lue à la génération) : le calendrier lira la base.');
  } else {
    const bloc = reserverHtml.match(/<div data-ilot="reserver"[^>]*><script type="application\/json" data-initiales>([\s\S]*?)<\/script>/);
    dit('la page de réservation porte l’agenda pré-écrit, avant son repli', true, !!bloc);
    let agendaEcrit: { branchId?: string; services?: Record<string, unknown>[]; semaine?: unknown[]; murs?: unknown[]; formules?: unknown[] } = {};
    try { agendaEcrit = JSON.parse(bloc?.[1] ?? '{}'); } catch { /* le harnais le dira */ }
    dit('… avec sa branche, des prestations et la semaine', true,
      !!agendaEcrit.branchId && (agendaEcrit.services?.length ?? 0) > 0 && Array.isArray(agendaEcrit.semaine) && agendaEcrit.semaine.length > 0);
    dit('… sans les murs, qui se lisent en vif', [], agendaEcrit.murs ?? ['absents']);
    dit('… élagué : aucune description, aucun champ du Trône dans une prestation', [],
      (agendaEcrit.services ?? []).flatMap((s) => Object.keys(s)).filter((k, i, a) => a.indexOf(k) === i && !['id', 'name', 'categoryId', 'durationMin', 'scalesWithModel', 'priceFloors', 'bandId', 'bandIds', 'ratePerLock', 'tarifMode', 'prixParLongueur', 'paliersDeLocks', 'priceXof', 'priceMode', 'hidePrice', 'consultationAvant', 'enabled', 'archived', 'master', 'fenetreApresVenue', 'sansRemise'].includes(k)));
  }
}
/* LA SUITE DU RAPPEL N'EST PAS CELLE DE LA RÉSERVATION (11 octobre 2026). */
dit('la page du rappel ne dit plus « C’est réservé » ni « Le calendrier se charge »', [],
  ['C’est réservé', 'Le calendrier se charge'].filter((m) => (pages.get('/rappel/') ?? '').includes(m)));
dit('… et aucune page ne promet la confirmation « dans la seconde »', [],
  [...pages.entries()].filter(([, h]) => /Dans la seconde/i.test(h)).map(([c]) => c));
process.exit(ko === 0 ? 0 : 1);
