/* LA PORTE D'UN COMPTE, ÉPROUVÉE — routage de l'écran « Accès & personnel ».

   Le Trône listait comme candidates au personnel TOUS les comptes absents de
   `staff`. Une cliente de Ma Couronne y arrivait donc, avec un bouton
   « Autoriser » à portée de clic — et ce clic lui ouvrait la paie, le coffre
   et les fiches de toutes les autres. Aucun écran ne rattrape cette erreur
   après coup : elle se voit le jour où l'accès a déjà servi. */
import {
  vientDeMaCouronne, origineDeLaSession, adresseDejaPrise, secondesAvantRenvoi, ATTENTE_ENTRE_RENVOIS,
  type CompteEnAttente,
} from '../src/shared/auth';
import { ANCIENS_DOMAINES, DEPARTEMENTS, ECRANS_NES_APRES_LES_DEPARTEMENTS, NAV, ancienDomaineDe, gestesRapides, peutVoir, premierEcranVisible, voitLesPrix } from '../src/apps/trone/routes/index';

let ko = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom} → ${JSON.stringify(obtenu)}`);
  if (!ok) console.log(`       attendu ${JSON.stringify(attendu)}`);
};

const compte = (p: Partial<CompteEnAttente>): CompteEnAttente =>
  ({ user_id: 'u-1', email: 'x@example.com', created_at: '2026-08-01T00:00:00Z', ...p });

/* Aucune fiche de ce côté : le cas d'un Trône qui n'a pas encore hydraté le
   carnet, ou d'une inscrite qui n'a jamais ouvert l'application. */
const sansFiche = () => false;

/* ── ① LA MARQUE SUFFIT, SEULE ──────────────────────────────────────
   C'est tout l'intérêt : la marque est posée à l'inscription, AVANT la
   première ouverture. Une cliente inscrite hier soir est déjà rangée. */
dit('marquée couronne, sans fiche nulle part', true,
  vientDeMaCouronne(compte({ origine: 'couronne' }), sansFiche));
dit('marquée trone, c’est une candidature', false,
  vientDeMaCouronne(compte({ origine: 'trone' }), sansFiche));

/* ── ② LA FICHE SUFFIT, SEULE ───────────────────────────────────────
   Les comptes nés avant la marque n'en portent aucune. Ils restent reconnus
   par leur fiche, du serveur ou d'ici — sinon la correction aurait rangé les
   anciennes clientes du mauvais côté le jour de sa mise en ligne. */
dit('sans marque, mais le serveur voit sa fiche', true,
  vientDeMaCouronne(compte({ a_fiche: true }), sansFiche));
dit('sans marque, mais la fiche est lue d’ici', true,
  vientDeMaCouronne(compte({ user_id: 'u-9' }), (id) => id === 'u-9'));

/* ── ③ CE QUI RESTE UNE CANDIDATURE ─────────────────────────────────
   Ni marque, ni fiche : personne ne peut dire d'où elle vient. Elle reste
   dans la file du Trône, où le souverain vérifie l'adresse. LE DOUTE PENCHE
   VERS LA FILE, jamais vers le silence : un compte oublié dans « Ma
   Couronne » ne serait jamais autorisé, et une collègue attendrait sans
   comprendre. */
dit('ni marque ni fiche, elle reste une candidature', false,
  vientDeMaCouronne(compte({}), sansFiche));
dit('une marque inconnue ne range rien', false,
  vientDeMaCouronne(compte({ origine: 'lokaa' }), sansFiche));
dit('a_fiche à false ne range pas non plus', false,
  vientDeMaCouronne(compte({ a_fiche: false }), sansFiche));
dit('… mais la fiche lue d’ici la rattrape', true,
  vientDeMaCouronne(compte({ a_fiche: false, user_id: 'u-3' }), (id) => id === 'u-3'));

/* ── ④ LE CHAMP ABSENT N'EST PAS UN CHAMP FAUX ──────────────────────
   `origine` et `a_fiche` n'existent qu'une fois la migration passée. Avant
   elle, l'écran doit se comporter EXACTEMENT comme avant — sinon la mise en
   ligne du code et celle du SQL devraient être simultanées, ce qu'on ne peut
   pas garantir depuis un téléphone. */
dit('avant la migration, la fiche décide seule', [false, true],
  [vientDeMaCouronne(compte({}), sansFiche), vientDeMaCouronne(compte({}), () => true)]);
dit('null se lit comme absent', false,
  vientDeMaCouronne(compte({ origine: null, a_fiche: null }), sansFiche));

/* ── ⑤ L'ORIGINE LUE SUR UNE SESSION ────────────────────────────────
   Elle ne rend QUE les deux portes connues : une valeur écrite à la main
   dans les métadonnées ne doit pas devenir une porte. */
const sess = (origine?: unknown) =>
  ({ user: { user_metadata: origine === undefined ? {} : { origine } } }) as never;
dit('la porte de Ma Couronne se lit', 'couronne', origineDeLaSession(sess('couronne')));
dit('celle du Trône aussi', 'trone', origineDeLaSession(sess('trone')));
dit('une porte inventée ne se lit pas', undefined, origineDeLaSession(sess('souverain')));
dit('pas de session, pas de porte', undefined, origineDeLaSession(null));
dit('session sans marque', undefined, origineDeLaSession(sess()));

/* ── ⑥ CE QU'UN MAÎTRE VOIT, ÉCRAN PAR ÉCRAN ───────────────────────
   « Je veux sélectionner si je veux Mon mois, Mon fil ou Mon tableau sur tous
   les comptes employés » (Yéman, 31 août). Ces trois écrans étaient ouverts à
   TOUT le personnel sans recours, et la matrice les excluait même de ses
   cases. */
dit('le calendrier est ouvert sans rien cocher', true, peutVoir('maitre', '/calendrier', {}));
/* MAIS IL SE FERME AUSSI — « Kabirou n'est pas au fauteuil, il n'a pas besoin
   du calendrier » (31 août). Plus aucun écran n'est imposé. */
dit('… et se ferme comme les autres', false, peutVoir('maitre', '/calendrier', { '/calendrier': false }));

/* OUVERTS SANS RIEN COCHER : les comptes déjà autorisés n'ont aucune case
   pour eux ; les rendre fermés d'un coup les retirerait à tout le monde le
   jour de la mise en ligne. */
dit('Mon mois est ouvert sans rien cocher', true, peutVoir('maitre', '/mon-mois', {}));
dit('Le Fil aussi', true, peutVoir('maitre', '/fil', {}));
dit('Le Tableau aussi', true, peutVoir('maitre', '/tableau', {}));

/* SEUL UN REFUS EXPLICITE FERME. */
dit('un refus posé ferme Le Fil', false, peutVoir('maitre', '/fil', { '/fil': false }));
dit('… et n’emporte pas les autres', [true, true],
  [peutVoir('maitre', '/mon-mois', { '/fil': false }), peutVoir('maitre', '/tableau', { '/fil': false })]);

/* LE DOMAINE NE ROUVRE PAS CE QU'ON A FERMÉ : ouvrir « Équipe & croissance »
   en entier ne doit pas rendre à quelqu'un un fil qu'on vient de lui retirer. */
dit('le domaine entier ne rouvre pas un fil fermé', false,
  peutVoir('maitre', '/fil', { equipe: true, '/fil': false }));

/* LES AUTRES ÉCRANS N'ONT PAS CHANGÉ : fermés tant qu'on n'ouvre rien. */
dit('les dépenses restent fermées par défaut', false, peutVoir('maitre', '/depenses', {}));
dit('… et s’ouvrent à la case', true, peutVoir('maitre', '/depenses', { '/depenses': true }));
dit('… ou par leur domaine', true, peutVoir('maitre', '/depenses', { finances: true }));

/* CE QUI EST RÉSERVÉ AU SOUVERAIN LE RESTE, quoi qu'on coche. */
dit('le Journal reste fermé à un maître, quoi qu’on coche', false, peutVoir('maitre', '/journal', { '/journal': true, systeme: true }));
dit('… et s’ouvre au souverain', true, peutVoir('souverain', '/journal', {}));
dit('… et au gérant : la direction lit la trace de la base (0092)', true, peutVoir('gerant', '/journal', {}));
dit('Salon & Foyer reste au souverain seul', false, peutVoir('gerant', '/salon-foyer', {}));
dit('un gérant voit tout le reste', true, peutVoir('gerant', '/depenses', {}));

/* ── LES DÉPARTEMENTS SONT DES RÔLES — 22 septembre 2026 ────────────────
   Dix groupes dans la barre, dix clefs `dept-…` dans la matrice. Les anciens
   domaines cochés avant ce jour gardent EXACTEMENT leur ancienne portée. */
dit('un département donné ouvre ses écrans', true, peutVoir('maitre', '/caisse', { 'dept-vente-caisse': true }));
dit('… et pas ceux d’un autre', false, peutVoir('maitre', '/depenses', { 'dept-vente-caisse': true }));
/* Le Tableau de bord à son adresse depuis le 1er décembre 2026 (« La prochaine action », C01). */
dit('le tableau de bord est à la Direction', [true, false], [peutVoir('maitre', '/tableau-de-bord', { 'dept-direction': true }), peutVoir('maitre', '/tableau-de-bord', {})]);
/* LE QUOTIDIEN N'EST PAS UN DÉPARTEMENT : chaque poste y envoie ses onglets
   lui-même (Shell). Il ne s'attribue donc pas, et il n'est pas dans la barre. */
dit('le Quotidien n’est pas un groupe de la barre', false, NAV.some((g) => g.group === 'Le Quotidien'));
dit('… ni un département qu’on donne', false, DEPARTEMENTS.some((d) => d.k === 'dept-quotidien'));
dit('le Calendrier vit à la Clientèle', true,
  NAV.find((g) => g.group === 'Clientèle')!.items.some((it) => it.path === '/calendrier'));
dit('Le Fil, Le Tableau et Mon mois vivent à l’Équipe', true,
  ['/fil', '/tableau', '/mon-mois'].every((p) => NAV.find((g) => g.group === 'Équipe')!.items.some((it) => it.path === p)));
dit('… et restent ouverts d’office, où qu’ils vivent', true,
  ['/calendrier', '/fil', '/tableau', '/mon-mois'].every((p) => peutVoir('maitre', p, {})));
dit('les Engagements sont aux Finances', true, peutVoir('maitre', '/engagements', { 'dept-finances': true }));
dit('… et plus à la vente', false, peutVoir('maitre', '/engagements', { 'dept-vente-caisse': true }));
/* UN ANCIEN DOMAINE NE S'ÉLARGIT PAS : « vente » ouvrait les Engagements,
   il les ouvre encore ; il n'ouvrait pas les Encaissements, il ne les ouvre
   toujours pas, même si les deux vivent ensemble aujourd'hui. */
dit('l’ancien « vente » ouvre encore les Engagements', true, peutVoir('maitre', '/engagements', { vente: true }));
dit('… mais pas les Encaissements', false, peutVoir('maitre', '/encaissements', { vente: true }));
dit('l’ancien « clients » ouvre encore les Personas', true, peutVoir('maitre', '/personas', { clients: true }));
dit('l’ancien « finances » n’ouvre pas les Engagements', false, peutVoir('maitre', '/engagements', { finances: true }));
dit('Vente & Caisse rend les prix', true, voitLesPrix('maitre', { 'dept-vente-caisse': true }));
dit('Finances aussi', true, voitLesPrix('maitre', { 'dept-finances': true }));
dit('la Clientèle seule ne les rend pas', false, voitLesPrix('maitre', { 'dept-clientele': true }));
dit('Salon & Foyer reste au souverain, même avec Finances', false, peutVoir('maitre', '/salon-foyer', { 'dept-finances': true }));
dit('le Journal reste à la direction, même avec Système', false, peutVoir('maitre', '/journal', { 'dept-systeme': true }));
/* LA BARRE ET LES RÔLES DISENT LA MÊME CHOSE. */
dit('autant de groupes que de départements, mêmes libellés', true,
  NAV.length === DEPARTEMENTS.length && NAV.every((g) => DEPARTEMENTS.some((d) => d.l === g.group)));
dit('aucune clef de département ne ressemble à un ancien domaine', true,
  DEPARTEMENTS.every((d) => d.k.startsWith('dept-') && !(d.k in ANCIENS_DOMAINES)));
/* 28 septembre 2026 : la photographie ne grandit pas. Un écran né après
   elle est NOMMÉ dans ECRANS_NES_APRES_LES_DEPARTEMENTS, et n'a jamais
   d'ancien domaine ; tout autre écran de la barre en a un. */
dit('chaque écran de la barre a un ancien domaine, ou est nommé parmi les écrans nés après', [],
  NAV.flatMap((g) => g.items).map((it) => it.path)
    .filter((p) => !ancienDomaineDe(p) && !ECRANS_NES_APRES_LES_DEPARTEMENTS.includes(p)));
dit('… et aucun écran né après n’a reçu d’ancien domaine', [],
  ECRANS_NES_APRES_LES_DEPARTEMENTS.filter((p) => !!ancienDomaineDe(p)));
dit('… et chaque écran né après est bien dans la barre', [],
  ECRANS_NES_APRES_LES_DEPARTEMENTS.filter((p) => !NAV.some((g) => g.items.some((it) => it.path === p))));
dit('… et aucun ancien domaine ne cite un écran disparu', true,
  Object.values(ANCIENS_DOMAINES).flat().every((p) => NAV.some((g) => g.items.some((it) => it.path === p))));
/* 27 octobre 2026 (lot 3 de l'Assistant Maison) : l'Audience quitte le
   Marketing pour un onglet des Clientes. Née après la photographie, elle se
   nomme parmi les écrans nés après et s'ouvre par la Clientèle seule. */
dit('l’Audience, née le 27 octobre 2026, est nommée parmi les écrans nés après et vit en Clientèle, hors barre (onglet des Clientes)', [true, 'Clientèle', true],
  [ECRANS_NES_APRES_LES_DEPARTEMENTS.includes('/audience'),
    NAV.find((g) => g.items.some((it) => it.path === '/audience'))?.group,
    NAV.flatMap((g) => g.items).find((it) => it.path === '/audience')?.horsMenu === true]);

/* ── ⑦ ON NE RENVOIE QUE VERS UNE PORTE OUVERTE ────────────────────
   LE PIÈGE ÉTAIT UNE BOUCLE : le Shell renvoyait vers l'accueil du rôle, soit
   `/mon-mois` pour un maître. Le jour où l'on ferme cet écran, la redirection
   l'y renvoie, la garde le refuse, elle l'y renvoie encore — l'application
   tourne sur elle-même et personne n'entre plus. */
/* TOUT LE MONDE ENTRE PAR AUJOURD'HUI — 1er décembre 2026 (« La prochaine action », C01). */
dit('un maître ordinaire atterrit sur Aujourd’hui', '/', premierEcranVisible('maitre', {}));
dit('… Aujourd’hui fermé, il atterrit sur le premier écran qui lui reste ouvert (le calendrier)', '/calendrier', premierEcranVisible('maitre', { '/': false }));
dit('… Mon mois fermé, il atterrit ailleurs, mais pas dessus', true,
  premierEcranVisible('maitre', { '/mon-mois': false }) !== '/mon-mois');
dit('… et cet ailleurs lui est bien ouvert', true, (() => {
  const acces = { '/mon-mois': false };
  const ou = premierEcranVisible('maitre', acces);
  return !!ou && peutVoir('maitre', ou, acces);
})());

/* TOUT FERMÉ = AUCUNE DESTINATION. Le Shell le dit alors en toutes lettres au
   lieu d'ouvrir une application vide. */
/* Le Devis en direct (3 décembre 2026) s'ouvre d'office lui aussi : fermé ici comme les autres. */
dit('tout fermé, aucune destination', null,
  premierEcranVisible('maitre', { '/': false, '/mon-mois': false, '/calendrier': false, '/fil': false, '/tableau': false, '/mes-taches': false, '/devis-en-direct': false }));
/* MES TÂCHES (24 octobre 2026) s'ouvre d'office comme le Tableau, et se
   referme de même : c'est la liste de qui travaille, vue 7 de la maquette. */
dit('Mes tâches s ouvre d office a un maitre, et se referme un par un', [true, false],
  [peutVoir('maitre', '/mes-taches', {}), peutVoir('maitre', '/mes-taches', { '/mes-taches': false })]);

/* UN SOUVERAIN GARDE SA PORTE, quoi qu'on ait coché : les cases ne valent que
   pour un maître. */
dit('le souverain atterrit chez lui', '/', premierEcranVisible('souverain', {}));
dit('… même avec des refus posés', '/',
  premierEcranVisible('souverain', { '/mon-mois': false, '/calendrier': false }));

/* ── UN COMPTE ÉCARTÉ NE REVIENT PLUS ───────────────────────────────
   « À chaque fois qu'un nouveau compte se crée sur Ma Couronne ça vient au
   Trône comme demande de permission. Il faut régler de façon définitive »
   (Yéman, 31 août).

   LA MARQUE SUFFIT, ET ELLE SUFFIT SEULE. `ecarter_du_personnel` (0080) ne
   fait rien d'autre que la poser côté serveur : le juge d'écran n'a donc
   aucune règle de plus à connaître, et il ne peut pas diverger de la file. */
dit('un compte marqué couronne sort de la file', true,
  vientDeMaCouronne(compte({ origine: 'couronne' }), () => false));
dit('… même sans fiche cliente', true,
  vientDeMaCouronne(compte({ origine: 'couronne', a_fiche: false }), () => false));
/* CELUI QU'ON A ÉCARTÉ PAR ERREUR SE RATTRAPE : « Autoriser » lui donne un
   rôle, et un membre du personnel ne se lit plus dans cette file du tout. */
dit('une fiche cliente suffit aussi', true,
  vientDeMaCouronne(compte({ a_fiche: true }), () => false));
dit('un inconnu reste une candidature', false,
  vientDeMaCouronne(compte({}), () => false));

/* ── LA BARRE DU BAS NE TEND QUE DES PORTES OUVERTES ────────────────
   « Je ne veux pas mon mois, calendrier et pointer en bas de page si l'employé
   n'est pas concerné » (Yéman, 31 août). Un bouton qui ne fait rien vaut moins
   qu'un bouton absent : on le reclique. */
dit('sans rien de posé, les trois gestes sont là', { monMois: true, calendrier: true, caisse: false, aucun: false },
  gestesRapides('maitre', {}));
dit('Mon mois fermé emporte Pointer avec lui', { monMois: false, calendrier: true, caisse: false, aucun: false },
  gestesRapides('maitre', { '/mon-mois': false }));
dit('le calendrier se ferme seul', { monMois: true, calendrier: false, caisse: false, aucun: false },
  gestesRapides('maitre', { '/calendrier': false }));
/* LA CAISSE VIENT DU DOMAINE VENTE, pas d'un interrupteur d'écran. */
dit('ouvrir la Vente tend la Caisse', true, gestesRapides('maitre', { vente: true }).caisse);

/* TOUT FERMÉ : PLUS DE BARRE. Le Shell lit le même `aucun` pour ne plus
   réserver les 78 px du bas, sinon une bande morte reste sous la page. */
dit('les deux fermés, il ne reste rien à tendre', true,
  gestesRapides('maitre', { '/mon-mois': false, '/calendrier': false }).aucun);
dit('… mais la Caisse ouverte suffit à la garder', false,
  gestesRapides('maitre', { '/mon-mois': false, '/calendrier': false, vente: true }).aucun);

/* ELLE N'EST PAS POUR LES AUTRES RÔLES : un souverain garde sa barre
   latérale, même au téléphone. */
dit('un souverain n’a pas de barre du bas', true, gestesRapides('souverain', {}).aucun);
dit('un compte sans rôle non plus', true, gestesRapides(undefined, {}).aucun);

/* ══ UNE ADRESSE DÉJÀ PRISE NE CRÉE PAS UN SECOND ESPACE ═══════════
   « Elle a ouvert son compte normalement sur le lien de Ma Couronne, puis
   téléchargé l'application sur son téléphone. Ça lui a ouvert carrément un
   nouveau compte avec la même adresse » (Yéman, 5 septembre 2026).

   Supabase laisse passer une seconde inscription tant que la première n'est pas
   CONFIRMÉE — et beaucoup ne l'ont jamais été. Deux signaux le disent, selon le
   réglage du projet, et l'on doit lire les deux. */
dit('confirmations activées : un utilisateur sans identité', true,
  adresseDejaPrise({ user: { identities: [] } }));
dit('confirmations désactivées : le refus le dit', true,
  adresseDejaPrise(null, 'User already registered'));
dit('… quelle que soit la casse', true, adresseDejaPrise(null, 'user_already_exists'));

/* UNE VRAIE INSCRIPTION PASSE. Se tromper dans l'autre sens serait pire : on
   refuserait d'ouvrir un espace à qui n'en a pas. */
dit('une inscription neuve porte son identité', false,
  adresseDejaPrise({ user: { identities: [{ provider: 'email' }] } }));
dit('… une erreur de mot de passe n’est pas une adresse prise', false,
  adresseDejaPrise(null, 'Password should be at least 6 characters'));
dit('… ni un réseau coupé', false, adresseDejaPrise(null, 'Failed to fetch'));
/* PRUDENCE SUR CE QU'ON NE SAIT PAS LIRE : sans identités connues, on n'accuse
   pas. Le doute doit laisser entrer, pas fermer la porte. */
dit('sans identités, on n’accuse pas', false, adresseDejaPrise({ user: {} }));
dit('… ni sur une réponse vide', false, adresseDejaPrise(null));

/* ── RENVOYER UN CODE — 21 septembre 2026 ──────────────────────────
   Le serveur refuse deux envois trop rapprochés et le dit en anglais : on lit
   le délai pour l'afficher en clair, au lieu d'un refus que personne ne
   comprend. */
dit('le délai du serveur se lit dans son refus', 47,
  secondesAvantRenvoi('For security purposes, you can only request this after 47 seconds.'));
dit('un refus qui ne parle pas d’attente ne fait pas patienter', 0,
  secondesAvantRenvoi('Invalid login credentials'));
dit('un message vide non plus', 0, secondesAvantRenvoi(''));
dit('une attente démesurée se borne à cinq minutes', 300,
  secondesAvantRenvoi('you can only request this after 9999 seconds'));
dit('sans délai dit, la Maison attend une minute', 60, ATTENTE_ENTRE_RENVOIS);

console.log(ko === 0 ? '\nTout passe.' : `\n${ko} vérification(s) en échec.`);
if (ko > 0) process.exit(1);
