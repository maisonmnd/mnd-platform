/* LA BARRE RÉUNIE, ÉPROUVÉE — 14 octobre 2026.

   « Il y a certaines rubriques dans la barre qui peuvent être fusionnées »
   (Yéman). Analyse 7tZF49MT…, choix cochés : quatorze fusions sur quinze
   (les vitrines et les QR codes restent séparés), les prêts au personnel aux
   Ressources humaines (la direction et les Finances y gardent l'accès), et
   les accès tenus ONGLET PAR ONGLET.

   LA BARRE À VINGT-HUIT, 27 octobre 2026 (lot 3 de l'Assistant Maison, spec
   §3, maquette validée) : seize rubriques quittent la barre et gardent leur
   adresse, trois réunions grandissent (Synthèse, Ressources humaines,
   Clientes), l'Audience naît en onglet des Clientes. Les promesses du 14
   octobre se réécrivent le même jour, avec la même intention, jamais
   supprimées.

   Les promesses sont écrites ici à la main, jamais déduites de REUNIONS :
   le nombre de rubriques, qui voit quel onglet, ce que la barre montre. */
import { readFileSync } from 'node:fs';
import { DEPARTEMENTS, ECRANS_NES_APRES_LES_DEPARTEMENTS, NAV, REUNIONS, RETIRES_DE_LA_BARRE, ROUTES_SOUVERAIN, cheminOuvert, domaineDe, ecranDAvant, peutVoir, premierEcranVisible, reunionDe } from '../src/apps/trone/routes/index';

let ko = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : `\n       attendu ${JSON.stringify(attendu)}\n       obtenu  ${JSON.stringify(obtenu)}`}`);
};
const lis = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const sansCommentaires = (f: string) => lis(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const items = NAV.flatMap((g) => g.items.map((it) => ({ ...it, groupe: g.group })));
const item = (p: string) => items.find((it) => it.path === p);
const dansLaBarre = items.filter((it) => !it.horsMenu);

/* ── 1. CE QUE LA BARRE MONTRE ── */
/* 40 depuis le 15 octobre 2026 : « Entre deux séances » (maquette EfhgzxjA…
   validée) s'ajoute à la Clientèle ; les quatorze réunions ne bougent pas. */
/* 41 depuis le 24 octobre 2026 : « Les projets » (maquette VJ5PJEGU…,
   choix du sélecteur : rangés sous Direction) prennent une rubrique ; « Mes
   tâches », né le même soir, est un onglet du Fil et n'en prend aucune. */
/* 42 depuis le 26 octobre 2026 : « Les avis Google » (maquette YaWfiqou…,
   « Tout me va ») prennent une rubrique à Marketing & fidélité, sous « Les
   vitrines ». */
/* 43 depuis le même jour : « Les prévisions » (maquette 1opRHqoV…, choix du
   sélecteur : en Direction, sous le Centre de commande). */
/* 44 depuis le même jour : « Gérard » (maquette 4bPVFik1…), en Clientèle,
   sous « Clientes ». */
/* 28 depuis le 27 octobre 2026 : seize rubriques quittent la barre (audit du
   26 octobre : 13 mort-nées, 17 dormantes ; spec de l'Assistant Maison §3),
   l'Audience entre en onglet des Clientes, pas en rubrique. Le groupe
   Marketing & Fidélité reste, à deux rubriques (maquette validée). */
/* 29 depuis le 31 octobre 2026 : « Les assistants » (maquette TtHPKpjC…,
   Opale et Onyx reliés par le Trône), en Direction, sous Les agents ; les
   souverains seuls. */
/* 30 depuis le 4 novembre 2026 : « La journée » (la clôture de Grenat et la
   caisse du jour, maquette 9KCMgAb1…), première des Finances. */
/* 31 depuis le 5 novembre 2026 : « Les pourboires » (maquette 2e4ZNFxy…,
   choix de Yéman : Équipe › Les pourboires, réservé à la direction), sous
   les Ressources humaines. */
/* 32 depuis le 11 novembre 2026 : Finances › MTN MoMo, la page à part de la collecte et du décaissement. */
/* 33 depuis le 13 novembre 2026 : Système › Besoins et règles (la Consultation, lot 1). */
/* LE 23 NOVEMBRE 2026, LES ASSISTANTS CHANGENT DE DÉPARTEMENT — « un peu
   moins d'encombrement, un peu plus de clarté » (Yéman). Ils quittent
   Direction pour Équipe : ce sont des personnes, avec un porteur. Le total ne
   bouge pas (33), et leur ouverture non plus (`ROUTES_SOUVERAIN`). Le même
   jour, les Tendances rentrent dans la Synthèse : l'hôte `/analytics` n'existe
   plus, ses deux onglets vivent dans la réunion de `/synthese`.
   LE 25 NOVEMBRE 2026, LE POINT ENTRE AU MENU, dans Vente & Caisse (« oui
   ajoute le point dans le menu », Yéman) : 34 rubriques.
   LE 25 NOVEMBRE 2026 AUSSI, LE TPE DE POCHE, dans Vente & Caisse (« Create a
   terminal of payment for the Trône… give the access to certain employees »,
   Yéman ; lot 1 au sélecteur) : 35 rubriques. Réservé à la direction
   (ROUTES_DIRECTION) : un maître ne le voit pas.
   LE 1er DÉCEMBRE 2026 (« La prochaine action », C01 et C02) : Aujourd'hui
   entre à `/` (Clientèle), le Tableau de bord passe à `/tableau-de-bord`,
   Demandes revient dans la barre, le Carnet devient l'onglet « Carnet » (« La liste » jusqu'au 2 décembre) de
   Rendez-vous (l'hôte est le Calendrier) : 36 rubriques, la Clientèle à 5,
   qui forment les cinq entrées du haut (`laBarre`). */
/* 3 décembre 2026 : le Devis en direct entre dans la Clientèle (entrée du haut, à côté des Rendez-vous). */
/* 15 décembre 2026 : L'équilibre (hôte souverain) entre aux Finances ; la réunion
   « Prêts & compte courant » se défait, Les prêts restent. L'Étoile de l'Avent
   (2cd9bb831) est au Marketing depuis le 9 décembre : 39 rubriques, les
   Finances à 7, le Marketing à 3. */
dit('la barre montre 39 rubriques', 39, dansLaBarre.length);
dit('... par département : Direction 4, Clientèle 6, Atelier 2, Vente & Caisse 6, Finances 7, Marketing & Fidélité 3, Équipe 6, Système 5',
  { Direction: 4, 'Clientèle': 6, Atelier: 2, 'Vente & Caisse': 6, Finances: 7, 'Marketing & Fidélité': 3, 'Équipe': 6, 'Système': 5 },
  Object.fromEntries(NAV.map((g) => [g.group, g.items.filter((it) => !it.horsMenu).length])));
/* L'ACADÉMIE N'EST PLUS UN DÉPARTEMENT DE LA BARRE — 23 novembre 2026 : une
   rubrique seule fait un titre pour rien. Elle se range chez l'Équipe et garde
   sa clef ; la matrice la donne toujours, puisque Accès & rôles lit les
   départements et non la barre. */
dit('l Académie se range chez Equipe, s ouvre par sa propre clef, et le rangement ne l ouvre à personne',
  ['Équipe', 'dept-academie', true, false],
  [item('/academie')?.groupe, domaineDe('/academie'),
    peutVoir('maitre', '/academie', { 'dept-academie': true }),
    peutVoir('maitre', '/academie', { 'dept-equipe': true })]);
dit('... dont Les prévisions, en Direction', ['Direction', false], [item('/previsions')?.groupe, !!item('/previsions')?.horsMenu]);
/* LA CLEF D'OUVERTURE N'EST PLUS CELLE DU RANGEMENT — 23 novembre 2026.
   Un écran se range par ce qu'il EST, s'ouvre par ce qu'il ENGAGE : les deux
   se prouvent séparément, dans les deux sens. */
dit('le secrétariat se range en Système, s ouvre par la Direction, et le rangement ne l ouvre à personne',
  ['Système', 'dept-direction', true, true, false],
  [item('/secretariat')?.groupe, domaineDe('/secretariat'),
    peutVoir('maitre', '/secretariat', { 'dept-direction': true }),
    peutVoir('souverain', '/secretariat', {}),
    peutVoir('maitre', '/secretariat', { 'dept-systeme': true })]);
dit('le Juste Prix se range en Vente & Caisse, s ouvre par la Direction, et le rangement ne l ouvre à personne',
  ['Vente & Caisse', 'dept-direction', true, false],
  [item('/juste-prix')?.groupe, domaineDe('/juste-prix'),
    peutVoir('maitre', '/juste-prix', { 'dept-direction': true }),
    peutVoir('maitre', '/juste-prix', { 'dept-vente-caisse': true })]);
dit('... dont Conversations (ex-Perle, ex-Assistant Maison : l endroit unique des conversations), en Clientèle, juste sous Clientes', ['Clientèle', false, 'Conversations', true],
  [item('/perle')?.groupe, !!item('/perle')?.horsMenu, item('/perle')?.label,
    dansLaBarre.findIndex((it) => it.path === '/perle') === dansLaBarre.findIndex((it) => it.path === '/customers') + 1]);
/* 27 octobre 2026 : Les avis Google et Entre deux séances sont des vues de
   l'Assistant ; la rubrique s'efface, l'adresse et le groupe restent. */
dit('... Les avis Google ont quitté la barre (vue de l Assistant), sous Les vitrines par l adresse', ['Marketing & Fidélité', true], [item('/avis-google')?.groupe, !!item('/avis-google')?.horsMenu]);
dit('... Entre deux séances a quitté la barre (filtre des conversations), l adresse reste en Clientèle', ['Clientèle', true], [item('/entre-deux')?.groupe, !!item('/entre-deux')?.horsMenu]);
dit('... dont Les projets, sous Direction ; Mes taches reste un onglet du Fil', ['Direction', false, true],
  [item('/projets')?.groupe, !!item('/projets')?.horsMenu, item('/mes-taches')?.horsMenu === true]);
const absorbes = ['/tableau', '/recommandations', '/bilan-mensuel', '/consultations', '/marque', '/cadence', '/coffre', '/cartes-cadeaux', '/personas', '/fournisseurs', '/compte-courant', '/appels', '/atelier-des-contenus', '/branches'];
dit('les quatorze ecrans absorbes ont quitte la barre', absorbes, absorbes.filter((p) => item(p)?.horsMenu === true));
/* Les seize du 27 octobre 2026 (spec §3, tableau « Quitte la barre »). */
const retiresLe27 = ['/centre-de-commande', '/analytics', '/a-faire', '/juste-prix', '/conversations', '/entre-deux', '/demandes', '/laboratoire', '/encaissements', '/creances', '/chiffre-des-prestations', '/salon-foyer', '/marketing', '/cercle', '/avis-google', '/prestataires'];
/* `/demandes` en est ressortie le 1er décembre 2026 : une des cinq entrées du haut. */
const revenues = ['/demandes'];
dit('les seize rubriques retirees le 27 octobre 2026 ont quitte la barre, sauf Demandes, revenue le 1er decembre 2026', retiresLe27.filter((p) => !revenues.includes(p)), retiresLe27.filter((p) => item(p)?.horsMenu === true));
dit('... RETIRES_DE_LA_BARRE les nomme toutes, avec les Recommandations, sans Demandes : seize', [16, true, false],
  [RETIRES_DE_LA_BARRE.length, retiresLe27.filter((p) => !revenues.includes(p)).every((p) => RETIRES_DE_LA_BARRE.includes(p)) && RETIRES_DE_LA_BARRE.includes('/recommandations'), RETIRES_DE_LA_BARRE.includes('/demandes')]);
const horsBarre = [...absorbes, ...retiresLe27.filter((p) => !absorbes.includes(p))];
dit('... et les trente restent joignables : chacun garde son adresse', 30, horsBarre.filter((p) => !!item(p)).length);
const titres: Record<string, string> = {
  '/fil': 'Le Fil', '/synthese': 'Synthèse & bilan', '/parametres': 'Paramètres',
  '/caisses': 'Caisses & coffre', '/comptes': 'Avoirs & cartes cadeaux',
  /* 15 décembre 2026 : la réunion « Prêts & compte courant » est défaite ; le
     compte courant rejoint L'équilibre (hôte souverain, vérifié plus bas) et
     Les prêts redeviennent une rubrique simple de la barre. */
  '/home-rituals': 'Stock & Achats',
  '/personnel': 'Ressources humaines', '/customers': 'Clientes',
  /* 1er décembre 2026 : Rendez-vous (le Calendrier et Le Carnet), Demandes revenue. */
  '/calendrier': 'Rendez-vous', '/demandes': 'Demandes',
};
dit('chaque rubrique reunie porte son titre et reste dans la barre', titres,
  Object.fromEntries(Object.keys(titres).map((p) => [p, item(p)?.horsMenu ? 'HORS BARRE' : item(p)?.label])));
/* L'ÉQUILIBRE DU DIRIGEANT (15 décembre 2026) : une réunion dont l'hôte est
   au souverain seul. Le souverain l'ouvre sur L'équilibre ; la direction et
   les Finances n'y voient que le compte courant, comme avant. */
dit('L equilibre : hote souverain en Finances, dans la barre, titre et onglets', ['Finances', false, 'L’équilibre', 'L’équilibre', ['/equilibre', '/salon-foyer', '/compte-courant'], true, true],
  [item('/equilibre')?.groupe, !!item('/equilibre')?.horsMenu, item('/equilibre')?.label, reunionDe('/equilibre')?.titre,
    REUNIONS.find((r) => r.hote === '/equilibre')?.onglets.map((o) => o.path),
    ROUTES_SOUVERAIN.includes('/equilibre'), ECRANS_NES_APRES_LES_DEPARTEMENTS.includes('/equilibre')]);
dit('... le souverain l ouvre sur L equilibre, la direction sur le compte courant, le foyer reste au souverain', ['/equilibre', '/compte-courant', false, true],
  [cheminOuvert('souverain', '/equilibre', {}), cheminOuvert('gerant', '/equilibre', {}),
    peutVoir('gerant', '/salon-foyer', {}), peutVoir('souverain', '/salon-foyer', {})]);
dit('... Les prets restent une rubrique simple de la barre, sans reunion', ['Les prêts', false, undefined],
  [item('/prets')?.label, !!item('/prets')?.horsMenu, reunionDe('/prets')?.hote]);
/* Quatre hôtes de réunion ont quitté la barre le 27 octobre 2026 : ils gardent
   la réunion (la barre d'onglets) et leur titre, joignables par l'adresse.
   `/analytics` n'en est plus un depuis le 23 novembre 2026 : ses onglets sont
   ceux de la Synthèse, et son adresse y mène. */
const hotesRetires: Record<string, string> = {
  '/centre-de-commande': 'HORS BARRE', '/conversations': 'HORS BARRE', '/marketing': 'HORS BARRE',
};
dit('les trois hotes retires sont hors barre (Demandes est revenue le 1er decembre 2026), et gardent leur reunion et son titre', [hotesRetires, true],
  [Object.fromEntries(Object.keys(hotesRetires).map((p) => [p, item(p)?.horsMenu ? 'HORS BARRE' : item(p)?.label])),
    Object.keys(hotesRetires).every((p) => reunionDe(p)?.hote === p && item(p)?.label === reunionDe(p)?.titre)]);
dit('les vitrines et les QR codes restent separes (choix du 14 octobre), visibles dans Marketing & Fidelite a cote de l Etoile de l Avent', [false, false, undefined, ['/etoile-de-l-avent', '/vitrine', '/qr-codes']],
  [!!item('/vitrine')?.horsMenu, !!item('/qr-codes')?.horsMenu, reunionDe('/qr-codes')?.hote,
    NAV.find((g) => g.group === 'Marketing & Fidélité')?.items.filter((it) => !it.horsMenu).map((it) => it.path)]);
dit('les libelles : « QR de la Maison », « Conversations » (6 novembre 2026, son nom d origine), et le Foyer sans le mot banni', ['QR de la Maison', 'Conversations', false],
  [item('/qr-codes')?.label, item('/perle')?.label, /salon/i.test(item('/salon-foyer')?.label ?? '')]);
dit('les Recommandations quittent la barre sans reunion', [true, true, undefined],
  [RETIRES_DE_LA_BARRE.includes('/recommandations'), item('/recommandations')?.horsMenu === true, reunionDe('/recommandations')]);
/* LA PANNE DU 27 OCTOBRE 2026 : le retrait jugé avant la réunion rendait un
   hôte retiré sans écran réuni, et ses onglets sans écran d'avant. */
dit('chaque onglet montre l ecran d avant, et l ecran d avant existe (les hotes retires aussi)', true,
  REUNIONS.every((r) => r.onglets.every((o) => !!item(o.path) && !!ecranDAvant(o.path))));
dit('un onglet n appartient qu a une reunion', true,
  REUNIONS.flatMap((r) => r.onglets.map((o) => o.path)).every((p, i, t) => t.indexOf(p) === i));
/* Les trois réunions qui grandissent le 27 octobre 2026. */
/* LE CLASSEMENT (20 novembre 2026) entre en onglet des Clientes, juste après le registre. */
/* D'OÙ ELLES VIENNENT (1er décembre 2026, audit B5) entre en dernier onglet des Clientes, direction seule. */
dit('Clientes : les clientes, le classement, l Audience, les Ambassadrices, d ou elles viennent', ['/customers', '/classement', '/audience', '/parrainages', '/d-ou-elles-viennent'], REUNIONS.find((r) => r.hote === '/customers')?.onglets.map((o) => o.path));
dit('Synthese & bilan : le resultat, le mois, les prestations, l analyse, la cadence', ['/synthese', '/bilan-mensuel', '/chiffre-des-prestations', '/analytics', '/cadence'], REUNIONS.find((r) => r.hote === '/synthese')?.onglets.map((o) => o.path));
/* 5 novembre 2026 : « Les paiements » (maquette maquette-les-paiements.html,
   v5) entre aux Ressources humaines, en deuxième onglet. */
dit('Ressources humaines : le personnel, les paiements, les prets au personnel, les prestataires', ['/personnel', '/paiements', '/prets-personnel', '/prestataires'], REUNIONS.find((r) => r.hote === '/personnel')?.onglets.map((o) => o.path));
dit('l Audience : nee le 27 octobre 2026 en Clientele, hors barre (onglet), nommee parmi les ecrans nes apres', ['Clientèle', true, true],
  [item('/audience')?.groupe, item('/audience')?.horsMenu === true, ECRANS_NES_APRES_LES_DEPARTEMENTS.includes('/audience')]);
dit('les Ambassadrices : la ligne garde horsMenu, et vit sous Clientes', ['Clientèle', true],
  [item('/parrainages')?.groupe, /path: '\/parrainages', horsMenu: true/.test(lis('src/apps/trone/routes/index.tsx'))]);
dit('la ligne d Entre deux seances n a pas bouge : le retrait passe par RETIRES, jamais par horsMenu dans la ligne', true,
  lis('src/apps/trone/routes/index.tsx').includes("{ path: '/entre-deux', label: 'Entre deux séances', icon: HeartPulse, Component: lazy(() => import('./clients/EntreDeuxSeances')) },"));

/* ── 2. ONGLET PAR ONGLET : chacun garde exactement ce qu'il voyait ── */
const maitre = (acces: Record<string, boolean>) => ({ role: 'maitre', acces });
const ouvre = (who: { role: string; acces: Record<string, boolean> }, p: string) => cheminOuvert(who.role, p, who.acces);
dit('la direction ouvre chaque rubrique reunie visible sur son premier onglet', Object.keys(titres),
  Object.keys(titres).map((p) => ouvre({ role: 'gerant', acces: {} }, p)));
dit('... et un hote retire mene encore a son premier onglet ouvert, par l adresse', ['/conversations', '/demandes', '/marketing', '/centre-de-commande'],
  [ouvre({ role: 'gerant', acces: {} }, '/conversations'), ouvre({ role: 'gerant', acces: {} }, '/demandes'),
    ouvre({ role: 'gerant', acces: {} }, '/marketing'), ouvre({ role: 'souverain', acces: {} }, '/centre-de-commande')]);
const consult = maitre({ '/consultations': true });
dit('qui ne voyait que Consultations voit la reunion, ouverte sur les consultations (par l adresse : la rubrique est hors barre)', ['/consultations', false, true],
  [ouvre(consult, '/demandes'), peutVoir('maitre', '/demandes', consult.acces), peutVoir('maitre', '/consultations', consult.acces)]);
dit('qui ne voyait rien de la reunion ne voit pas la rubrique', null, ouvre(maitre({}), '/comptes'));
dit('un maitre sans refus garde le fil et le tableau (ouverts sauf refus)', ['/fil', true], [ouvre(maitre({}), '/fil'), peutVoir('maitre', '/tableau', {})]);
dit('un tableau refuse reste refuse dans la reunion', [false, true], [peutVoir('maitre', '/tableau', { '/tableau': false }), peutVoir('maitre', '/fil', { '/tableau': false })]);
/* 27 octobre 2026 : neuf départements, neuf clefs figées ; après le retrait,
   chacune ouvre encore au moins une rubrique visible ou un onglet. */
dit('chaque departement ouvre encore au moins une rubrique visible ou un onglet a qui le recoit', DEPARTEMENTS.map((d) => d.k),
  DEPARTEMENTS.filter((d) => items.some((it) => (!it.horsMenu || !!reunionDe(it.path)) && peutVoir('maitre', it.path, { [d.k]: true }))).map((d) => d.k));
dit('la Clientele ouvre l Audience et les Ambassadrices, en onglets des Clientes', ['/customers', true, true],
  [ouvre(maitre({ 'dept-clientele': true }), '/customers'), peutVoir('maitre', '/audience', { 'dept-clientele': true }), peutVoir('maitre', '/parrainages', { 'dept-clientele': true })]);

/* ── 3. LES PRÊTS SE COUPENT EN DEUX ── */
const finances = maitre({ 'dept-finances': true });
const equipe = maitre({ 'dept-equipe': true });
dit('les Finances voient les prets au personnel, sans le reste des RH', [true, false, '/prets-personnel'],
  [peutVoir('maitre', '/prets-personnel', finances.acces), peutVoir('maitre', '/personnel', finances.acces), ouvre(finances, '/personnel')]);
dit('le departement Equipe seul ne les voit pas (la direction et les Finances, seulement)', false, peutVoir('maitre', '/prets-personnel', equipe.acces));
dit('la direction les voit', [true, true], [peutVoir('souverain', '/prets-personnel', {}), peutVoir('gerant', '/prets-personnel', {})]);
dit('les prets au personnel vivent aux Ressources humaines', ['Équipe', '/personnel'], [item('/prets-personnel')?.groupe, reunionDe('/prets-personnel')?.hote]);
const prets = sansCommentaires('src/apps/trone/routes/finances/Prets.tsx');
dit('l ecran des prets se lit pour l equipe seule a cette adresse, pour le reste aux Finances', true,
  prets.includes("const duPersonnel = useLocation().pathname === '/prets-personnel';")
  && prets.includes("return prets.filter((p) => estDuPersonnel(p) === duPersonnel);")
  && prets.includes("etatsDesEmprunteurs(lesMiens, branch.id")
  && prets.includes('const dette = detteEnCours(lesMiens, branch.id);'));
dit('aux RH, on ne pose qu un pret a l equipe ; aux Finances, jamais', true,
  prets.includes("((duPersonnel ? ['equipe'] : ['cliente', 'tiers', 'associe', 'foyer']) as GenreEmprunteur[])"));
dit('ce que la Maison doit et les objectifs restent aux Finances', true,
  prets.includes("{!duPersonnel && registre === 'doit' ? <CeQueLaMaisonDoit /> : !duPersonnel && registre === 'objectifs' ? <LesObjectifs /> : ("));

/* ── 4. LA BARRE ET L'ÉCRAN RÉUNI ── */
const shell = sansCommentaires('src/apps/trone/shell/Shell.tsx');
/* Depuis le 1er décembre 2026, le filtre vit dans `laBarre` (routes/index), que le Shell lit. */
const routesIndex = sansCommentaires('src/apps/trone/routes/index.tsx');
dit('la barre montre une rubrique des qu un de ses onglets s ouvre, et y mene', true,
  routesIndex.includes('.filter((it) => !it.horsMenu && !enHaut.has(it.path) && cheminOuvert(role, it.path, acces) !== null)')
  && shell.includes('const barre = laBarre(role, mesDomaines);')
  && shell.includes('to={cheminOuvert(role, it.path, mesDomaines) ?? it.path}'));
dit('un ecran absorbe range au quotidien suit sa rubrique', true, shell.includes('quotidienPerso.map((p) => reunionDe(p)?.hote ?? p)'));
const reuni = sansCommentaires('src/apps/trone/routes/_reuni.tsx');
dit('l ecran reuni ne montre que les onglets que la personne peut ouvrir', true,
  reuni.includes('.filter((o) => peutVoir(tete?.role, o.path, mesDomaines))') && reuni.includes('navigate(o.path)'));
/* 27 octobre 2026 : la réunion des Demandes a quitté la barre ; le premier
   écran d'un maître se lit sur une réunion encore visible (le mois, onglet
   de Synthèse). Qui n'a qu'un écran retiré n'a plus de premier écran : la
   barre ne le montre pas, l'adresse reste. Depuis le 1er décembre 2026,
   Aujourd'hui (`/`) s'ouvre aussi d'office : on le ferme ici comme les autres. */
/* Le Devis en direct (3 décembre 2026) s'ouvre d'office lui aussi : on le ferme ici comme les autres. */
const seulementLeMois = { '/bilan-mensuel': true, '/': false, '/mon-mois': false, '/calendrier': false, '/fil': false, '/tableau': false, '/mes-taches': false, '/devis-en-direct': false };
dit('le premier ecran ouvert d un maitre tient compte des reunions (un onglet absorbe)', '/bilan-mensuel', premierEcranVisible('maitre', seulementLeMois));
const seulementConsultations = { '/consultations': true, '/': false, '/mon-mois': false, '/calendrier': false, '/fil': false, '/tableau': false, '/mes-taches': false, '/devis-en-direct': false };
/* Depuis le 1er décembre 2026, Demandes est revenue dans la barre : qui n'ouvre que les consultations y entre par son onglet. */
dit('... et qui ne voit que les consultations entre par Demandes, revenue dans la barre, a son onglet', '/consultations', premierEcranVisible('maitre', seulementConsultations));

/* LA JOURNÉE (4 novembre 2026) : en Finances, ouverte à qui ouvre la Caisse. */
dit('La journée est la première des Finances', ['Finances', false, '/la-journee'], [item('/la-journee')?.groupe, !!item('/la-journee')?.horsMenu, NAV.find((g) => g.group === 'Finances')?.items[0]?.path]);

/* LES POURBOIRES (5 novembre 2026) : en Équipe, sous les Ressources humaines,
   la direction seule ; un maître ne l'ouvre ni par le département Équipe, ni
   par la case de l'écran. */
dit('Les pourboires : en Équipe, juste sous les Ressources humaines, nés après les départements', ['Équipe', false, true, true],
  [item('/pourboires')?.groupe, !!item('/pourboires')?.horsMenu,
    dansLaBarre.findIndex((it) => it.path === '/pourboires') === dansLaBarre.findIndex((it) => it.path === '/personnel') + 1,
    ECRANS_NES_APRES_LES_DEPARTEMENTS.includes('/pourboires')]);
dit('... la direction seule : souverain et gérant oui, un maître non (département Équipe, case de l écran, Finances)', [true, true, false, false, false],
  [peutVoir('souverain', '/pourboires', {}), peutVoir('gerant', '/pourboires', {}), peutVoir('maitre', '/pourboires', { 'dept-equipe': true }),
    peutVoir('maitre', '/pourboires', { '/pourboires': true }), peutVoir('maitre', '/pourboires', { 'dept-finances': true, equipe: true })]);

/* LES PAIEMENTS (5 novembre 2026) : un onglet des Ressources humaines, hors
   barre, né après les départements, au souverain seul (comme la paie). */
dit('Les paiements : en Équipe, onglet des Ressources humaines (hors barre), nés après les départements', ['Équipe', true, '/personnel', true],
  [item('/paiements')?.groupe, item('/paiements')?.horsMenu === true, reunionDe('/paiements')?.hote, ECRANS_NES_APRES_LES_DEPARTEMENTS.includes('/paiements')]);
dit('... le souverain seul : ni le gérant, ni un maître (département Équipe, case de l écran)', [true, false, false, false],
  [peutVoir('souverain', '/paiements', {}), peutVoir('gerant', '/paiements', {}), peutVoir('maitre', '/paiements', { 'dept-equipe': true }), peutVoir('maitre', '/paiements', { '/paiements': true })]);

/* ACCÈS & RÔLES JUGE COMME LA BARRE (1er décembre 2026, revue de code). La
   matrice refaisait le calcul de son côté : un écran du souverain ou de la
   direction s'y affichait « ouvert par le département » pour un maître à qui
   la route le refuse, et un gérant comptait parmi ceux qui atteignent Les
   paiements. Elle demande désormais à `peutVoir`, et une case qui ne peut
   rien ouvrir (réservée par le rôle, ou ouverte par un autre écran) ne se
   coche pas. */
const accesEcran = sansCommentaires('src/apps/trone/routes/systeme/Acces.tsx');
dit('Accès et rôles demande à peutVoir, pour chaque pastille et pour « qui atteint »', [true, true],
  [accesEcran.includes('peutVoir(m.role, path, acces[m.user_id] ?? {})'), accesEcran.includes('const quiAtteint = (path: string) => team.filter((m) => ecranOuvert(m, path));')]);
dit('une case qui n ouvre rien : Les paiements, le TPE de poche, les prêts au personnel ; la Caisse et La journée ont la leur', [true, true, true, false, false],
  [!peutVoir('maitre', '/paiements', { '/paiements': true }), !peutVoir('maitre', '/tpe-de-poche', { '/tpe-de-poche': true }), !peutVoir('maitre', '/prets-personnel', { '/prets-personnel': true }),
    !peutVoir('maitre', '/caisse', { '/caisse': true }), !peutVoir('maitre', '/la-journee', { '/la-journee': true })]);
dit('... et l écran le pose : la bascule s arrête, la pastille est inerte, un réservé sort du compte', [true, true, true, true],
  [accesEcran.includes("const sansCase = (path: string) => !peutVoir('maitre', path, { [path]: true });"), accesEcran.includes('if (sansCase(path)) return;'),
    accesEcran.includes("inerte ? 'est-inerte' : ''"), accesEcran.includes('const aDonner = ecrans.filter((it) => !estReserve(it.path));')]);

/* L'ADRESSE DES CONVERSATIONS, `/perle` — 15 décembre 2026 (« Pourquoi dans
   l'adresse je vois gerard ? Il faut me changer cela de façon définitive »,
   Yéman). Aucune adresse `/gerard` ne revient, ni dans le Trône ni dans les
   fonctions (les noms de fichiers gerard-pur, gerard-donnees, shared/gerard
   restent : ils ne se voient pas) ; l'ancienne mène à la nouvelle. */
{
  const { readdirSync, statSync } = await import('node:fs');
  const ADRESSE = /(?<=['"`#(=\s>])\/gerard(?=['"`?#)\s,;:&<$]|$)/m;
  /* Les deux seules mentions permises : la correction d'avant la porte (main.tsx), qui doit nommer l'ancienne adresse. */
  const PERMISES = ["ancre.slice('#/gerard'.length)", "ancre.startsWith('#/gerard')"];
  const fautifs: string[] = [];
  const parcours = (d: string) => {
    for (const e of readdirSync(d)) {
      const p = `${d}/${e}`;
      if (statSync(p).isDirectory()) { if (e !== 'node_modules') parcours(p); continue; }
      if (/\.(tsx?|css|html)$/.test(e) && ADRESSE.test(PERMISES.reduce((x, m) => x.split(m).join(''), sansCommentaires(p)))) fautifs.push(p);
    }
  };
  parcours('src');
  parcours('supabase/functions');
  dit('aucune adresse /gerard dans le Trône ni dans les fonctions', [], fautifs);
  dit('l entrée Conversations est /perle, dans la barre et en haut', [true, true],
    [item('/perle')?.label === 'Conversations', lis('src/apps/trone/routes/index.tsx').includes("{ path: '/perle', label: 'Conversations' },")]);
  const principal = lis('src/apps/trone/main.tsx');
  dit('l ancienne adresse mène à /perle, ses paramètres compris', [true, true],
    [principal.includes("{ path: 'gerard', element: <VersPerle /> },"), principal.includes('return <Navigate to={`/perle${search}`} replace />;')]);
  dit('... et avant la porte (Vérification de vos accès, connexion) : l adresse se corrige sans entrée nouvelle', [true, true, true],
    [principal.includes("if (ancre.startsWith('#/gerard') && (reste === '' || reste.startsWith('?') || reste.startsWith('/'))) {"),
      principal.includes('window.history.replaceState(window.history.state, \'\', `${window.location.pathname}${window.location.search}#/perle${reste}`);'),
      principal.indexOf("ancre.startsWith('#/gerard')") < principal.indexOf('createRoot(document')]);
  dit('l alerte du téléphone ouvre /perle, ici et dans whatsapp-webhook', [true, true],
    [lis('src/shared/conversations.ts').includes('`/trone/#/perle?vue=conversations&n=${a.numero}&ouvre=1`'),
      lis('supabase/functions/whatsapp-webhook/index.ts').includes('`/trone/#/perle?vue=conversations&n=${a.numero}&ouvre=1`')]);
}

console.log(ko ? `\n${ko} ECHEC.` : '\nLa barre reunie tient ses promesses.');
if (ko) process.exitCode = 1;
