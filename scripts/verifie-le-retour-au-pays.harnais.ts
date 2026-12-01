/* LE RETOUR AU PAYS, ÉPROUVÉ — 26 novembre 2026.
   `node scripts/verifie-le-retour-au-pays.mjs` ; `--prouve` remet chaque panne.

   « La diaspora, avant les fêtes » (audit du Trône, validé par Yéman) :
     A. LA SAISON : ses fenêtres (défauts 10 décembre au 15 janvier, juillet
        et août ; celles de la direction ; éteinte), la saison du jour, la
        prochaine ;
     B. LE SÉJOUR : ses dates lues dans l'adresse, ce qui s'en réserve déjà
        (ce mois et les trois suivants), le jour où le reste s'ouvre ;
     C. L'ACOMPTE DE LA SAISON (bloc ⟨retour-au-pays⟩, recopié dans
        demande-submit) : sans taux posé, la règle de la Maison, toujours ;
     D. LA DIASPORA (le lieu du classement) et la carte de Ma Couronne ;
     E. AU TRÔNE : qui vient, qui n'a pas réservé, la porte du message (STOP,
        une fois par saison, deux nouvelles en trente jours, quatorze jours),
        le message (ni prix, ni remise) et sa ligne au journal ;
     F. LE CÂBLAGE : demande-submit (copie, acompte, version), la page du
        site, la réservation, Ma Couronne, le Classement, le journal.
   Aucune donnée réelle : des fiches inventées. Sortie en ASCII. */
import { readFileSync } from 'node:fs';
import {
  FENETRES_DU_RETOUR, PARCOURS_DU_RETOUR, SEJOUR_AU_PLUS_JOURS, TYPE_DU_RETOUR, attentionDuRetour, carteDuRetour, dansLeSejour, fenetresDuRetour,
  joursDuSejour, ligneDuRetour, listeDuRetour, messageDuRetour, ouvertureEnLigne, partDuSejour, porteDuRetour, prochaineSaison, saisonDite,
  saisonDuJour, saisonEnVue, sejourDeLAdresse, sejourLu, tauxDeLaSaison, vitALEtranger, type ClienteDuRetour, type EnvoiLuDuRetour,
} from '../src/shared/retour-au-pays-pur';
import { acompteDesGestes } from '../src/shared/rendez-vous-en-attente-pur';
import { derniersMessagesHorsService } from '../src/shared/dernier-message-pur';

const ascii = (s: string): string => s.replace(/[«»]/g, '"').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e]/g, '?');
let ko = 0;
let vus = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown): void => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  vus += 1;
  if (!ok) ko += 1;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${ascii(nom)}${ok ? '' : ` -> ${ascii(JSON.stringify(obtenu))}`}`);
  if (!ok) console.log(`       attendu ${ascii(JSON.stringify(attendu))}`);
};
const lis = (rel: string): string => {
  const copie = process.env.RETOUR_PANNE_FICHIER === rel ? process.env.RETOUR_PANNE_COPIE : undefined;
  return readFileSync(copie ?? rel, 'utf8').replace(/\r\n/g, '\n');
};

/* ══ A. LA SAISON ════════════════════════════════════════════════════ */
dit('A1 les fenetres par defaut : 10 decembre au 15 janvier, juillet et aout', [{ du: '12-10', au: '01-15' }, { du: '07-01', au: '08-31' }], fenetresDuRetour(undefined));
dit('A2 une saison eteinte n a aucune fenetre', [], fenetresDuRetour({ eteinte: true }));
dit('A3 des fenetres illisibles : les defauts', FENETRES_DU_RETOUR, fenetresDuRetour({ fenetres: [{ du: '13-40', au: '01-15' }] }));
dit('A4 la saison des fetes, du premier au dernier jour, passe le 31 decembre', [
  { du: '2026-12-10', au: '2027-01-15' }, { du: '2026-12-10', au: '2027-01-15' }, { du: '2026-12-10', au: '2027-01-15' }, null, null,
], [saisonDuJour('2026-12-10', undefined), saisonDuJour('2027-01-01', undefined), saisonDuJour('2027-01-15', undefined), saisonDuJour('2026-12-09', undefined), saisonDuJour('2027-01-16', undefined)]);
dit('A5 l ete : juillet et aout', [{ du: '2027-07-01', au: '2027-08-31' }, null], [saisonDuJour('2027-08-31', undefined), saisonDuJour('2027-09-01', undefined)]);
dit('A6 la prochaine saison : les fetes vues du 26 novembre, l ete vu du 16 janvier, les fetes vues de septembre', [
  { du: '2026-12-10', au: '2027-01-15' }, { du: '2027-07-01', au: '2027-08-31' }, { du: '2027-12-10', au: '2028-01-15' },
], [prochaineSaison('2026-11-26', undefined), prochaineSaison('2027-01-16', undefined), prochaineSaison('2027-09-01', undefined)]);
dit('A7 les fenetres de la direction l emportent', [{ du: '2026-12-01', au: '2026-12-31' }, null],
  [saisonDuJour('2026-12-05', { fenetres: [{ du: '12-01', au: '12-31' }] }), saisonDuJour('2027-01-05', { fenetres: [{ du: '12-01', au: '12-31' }] })]);
dit('A8 eteinte : ni saison en cours, ni prochaine', [null, null], [saisonEnVue('2026-12-20', { eteinte: true }), prochaineSaison('2026-11-26', { eteinte: true })]);
dit('A9 l attention : vide par defaut, sinon la phrase de la direction', ['', 'Un mot de la Maison.'], [attentionDuRetour(undefined), attentionDuRetour({ attention: '  Un mot de la Maison. ' })]);
dit('A10 la saison se dit « du 10 decembre au 15 janvier »', 'du 10 décembre au 15 janvier', saisonDite({ du: '2026-12-10', au: '2027-01-15' }));

/* ══ B. LE SÉJOUR ════════════════════════════════════════════════════ */
dit('B1 le sejour ecrit dans l adresse', { du: '2026-12-18', au: '2027-01-05' }, sejourDeLAdresse('?besoin=entretien&sejour=2026-12-18.2027-01-05'));
dit('B2 refuse : a l envers, un jour qui n existe pas, plus de 120 jours, du texte', [null, null, null, null],
  [sejourLu('2027-01-05.2026-12-18'), sejourLu('2027-02-30.2027-03-02'), sejourLu('2026-12-01.2027-04-15'), sejourLu('demain')]);
dit('B3 120 jours tout juste passent', true, !!sejourLu(`2026-12-01.2027-03-31`) && SEJOUR_AU_PLUS_JOURS === 120);
dit('B4 dans le sejour : ses jours, et tous sans sejour', [true, true, false, true],
  [dansLeSejour({ du: '2026-12-18', au: '2027-01-05' }, '2026-12-18'), dansLeSejour({ du: '2026-12-18', au: '2027-01-05' }, '2027-01-05'), dansLeSejour({ du: '2026-12-18', au: '2027-01-05' }, '2027-01-06'), dansLeSejour(null, '2030-01-01')]);
dit('B5 la longueur du sejour, arrivee et depart compris', 19, joursDuSejour({ du: '2026-12-18', au: '2027-01-05' }));
dit('B6 un jour s ouvre en ligne le 1er du mois, trois mois avant le sien', ['2026-12-01', '2026-10-01', '2027-04-01'], [ouvertureEnLigne('2027-03-10'), ouvertureEnLigne('2027-01-05'), ouvertureEnLigne('2027-07-20')]);
const HORIZON = { du: '2026-11-26', au: '2027-02-28' };
dit('B7 un sejour a cheval sur l horizon : ce qui se reserve, ce qui s ouvre le 1er decembre', {
  reservable: { du: '2027-02-20', au: '2027-02-28' }, plusTard: { du: '2027-03-01', au: '2027-03-10', ouvreLe: '2026-12-01' }, passe: false,
}, partDuSejour({ du: '2027-02-20', au: '2027-03-10' }, HORIZON));
dit('B8 un sejour deja commence ne se reserve qu a partir d aujourd hui', { du: '2026-11-26', au: '2026-12-02' }, partDuSejour({ du: '2026-11-20', au: '2026-12-02' }, HORIZON).reservable);
dit('B9 un sejour passe : rien a reserver', { reservable: null, plusTard: null, passe: true }, partDuSejour({ du: '2026-11-01', au: '2026-11-10' }, HORIZON));
dit('B10 un sejour en aout vu de novembre : rien encore, il s ouvre le 1er mai', { reservable: null, plusTard: { du: '2027-08-01', au: '2027-08-20', ouvreLe: '2027-05-01' }, passe: false },
  partDuSejour({ du: '2027-08-01', au: '2027-08-20' }, HORIZON));

/* ══ C. L'ACOMPTE DE LA SAISON ══════════════════════════════════════ */
const MAISON = { s2: 50 };
const R = { acomptePct: 30 };
dit('C1 hors de ce parcours : la regle de la Maison, telle quelle', MAISON, tauxDeLaSaison({ reglage: R, parcours: undefined, jour: '2026-12-20', serviceIds: ['s1'], tauxDeLaMaison: MAISON }));
dit('C2 par ce parcours, un jour de la saison : chaque geste au moins au taux de la saison', { s2: 50, s1: 30 },
  tauxDeLaSaison({ reglage: R, parcours: PARCOURS_DU_RETOUR, jour: '2026-12-20', serviceIds: ['s1', 's2'], tauxDeLaMaison: MAISON }));
dit('C3 par ce parcours, un jour hors saison : la regle de la Maison', MAISON, tauxDeLaSaison({ reglage: R, parcours: PARCOURS_DU_RETOUR, jour: '2027-02-20', serviceIds: ['s1'], tauxDeLaMaison: MAISON }));
dit('C4 sans taux pose (le defaut) : la regle de la Maison, rien de plus', [MAISON, MAISON, MAISON], [
  tauxDeLaSaison({ reglage: undefined, parcours: PARCOURS_DU_RETOUR, jour: '2026-12-20', serviceIds: ['s1'], tauxDeLaMaison: MAISON }),
  tauxDeLaSaison({ reglage: { acomptePct: 0 }, parcours: PARCOURS_DU_RETOUR, jour: '2026-12-20', serviceIds: ['s1'], tauxDeLaMaison: MAISON }),
  tauxDeLaSaison({ reglage: { acomptePct: 150 }, parcours: PARCOURS_DU_RETOUR, jour: '2026-12-20', serviceIds: ['s1'], tauxDeLaMaison: MAISON })]);
dit('C5 le compte de l acompte : 30 % de 20 000 F', 6000,
  acompteDesGestes([{ id: 's1', prixXof: 20000 }], tauxDeLaSaison({ reglage: R, parcours: PARCOURS_DU_RETOUR, jour: '2026-12-20', serviceIds: ['s1'], tauxDeLaMaison: {} })));
dit('C6 saison eteinte : plus d acompte de saison', 0,
  acompteDesGestes([{ id: 's1', prixXof: 20000 }], tauxDeLaSaison({ reglage: { acomptePct: 30, eteinte: true }, parcours: PARCOURS_DU_RETOUR, jour: '2026-12-20', serviceIds: ['s1'], tauxDeLaMaison: {} })));

/* ══ D. LA DIASPORA ══════════════════════════════════════════════════ */
const A = '2026-12-20';
dit('D1 elle vit a l etranger : une ville de l etranger, la marque, un numero etranger', [true, true, true],
  [vitALEtranger({ id: 'a', city: 'Paris' }, A), vitALEtranger({ id: 'b', diaspora: true }, A), vitALEtranger({ id: 'c', phone: '+1 514 000 0000' }, A)]);
dit('D2 elle vit ici : Cotonou, un numero du Benin, le choix de son dossier', [false, false, false],
  [vitALEtranger({ id: 'd', city: 'Cotonou' }, A), vitALEtranger({ id: 'e', phone: '+229 01 00 00 00 00' }, A), vitALEtranger({ id: 'f', city: 'Paris', parcours: { lieu: 'cotonou' } }, A)]);
dit('D3 la carte de Ma Couronne : pendant la saison, a la diaspora seule', [{ du: '2026-12-10', au: '2027-01-15' }, null, null, null],
  [carteDuRetour({ id: 'a', city: 'Paris' }, A, undefined), carteDuRetour({ id: 'a', city: 'Paris' }, '2026-11-26', undefined),
    carteDuRetour({ id: 'd', city: 'Cotonou' }, A, undefined), carteDuRetour({ id: 'a', city: 'Paris' }, A, { eteinte: true })]);

/* ══ E. AU TRÔNE ═════════════════════════════════════════════════════ */
const SAISON = { du: '2026-12-10', au: '2027-01-15' };
const cl = (id: string, o: Partial<ClienteDuRetour> = {}): ClienteDuRetour => ({ id, nom: `Cliente ${id}`, stop: false, telephone: true, ...o });
const quand = (jour: string) => `${jour}T10:00:00.000Z`;
dit('E1 la porte : ouverte, puis close par STOP, sans numero', [{ ouverte: true }, { ouverte: false, raison: 'stop' }, { ouverte: false, raison: 'sans-numero' }],
  [porteDuRetour({ cliente: cl('a'), saison: SAISON, aujourdhui: A, envois: [] }), porteDuRetour({ cliente: cl('a', { stop: true }), saison: SAISON, aujourdhui: A, envois: [] }),
    porteDuRetour({ cliente: cl('a', { telephone: false }), saison: SAISON, aujourdhui: A, envois: [] })]);
const deja: EnvoiLuDuRetour[] = [{ type: TYPE_DU_RETOUR, clientId: 'a', statut: 'à-la-main', quand: quand('2026-11-01'), saison: '2026-12-10' }];
const ancien: EnvoiLuDuRetour[] = [{ type: TYPE_DU_RETOUR, clientId: 'a', statut: 'à-la-main', quand: quand('2026-06-01'), saison: '2026-07-01' }];
dit('E2 une fois par saison : deja ecrite cette saison ; celle d avant ne compte pas', [{ ouverte: false, raison: 'deja-ecrite' }, { ouverte: true }],
  [porteDuRetour({ cliente: cl('a'), saison: SAISON, aujourdhui: A, envois: deja }), porteDuRetour({ cliente: cl('a'), saison: SAISON, aujourdhui: A, envois: ancien })]);
const deuxDePerle: EnvoiLuDuRetour[] = [
  { type: 'gerard', clientId: 'a', statut: 'parti', genre: 'retard', modele: 'place', quand: quand('2026-12-01') },
  { type: 'gerard', clientId: 'a', statut: 'parti', genre: 'envie', modele: 'envie', quand: quand('2026-12-05') },
];
dit('E3 deux nouvelles en trente jours : la promesse tient, rien ne part', { ouverte: false, raison: 'plafond' }, porteDuRetour({ cliente: cl('a'), saison: SAISON, aujourdhui: A, envois: deuxDePerle }));
dit('E4 une seule nouvelle : la porte reste ouverte (si quatorze jours ont passe)', { ouverte: true },
  porteDuRetour({ cliente: cl('a'), saison: SAISON, aujourdhui: A, envois: deuxDePerle.slice(0, 1) }));
dit('E5 un message hors service il y a dix jours : trop tot ; quatorze jours : ouvert', [{ ouverte: false, raison: 'trop-tot' }, { ouverte: true }],
  [porteDuRetour({ cliente: cl('a', { dernierHorsService: '2026-12-10' }), saison: SAISON, aujourdhui: A, envois: [] }),
    porteDuRetour({ cliente: cl('a', { dernierHorsService: '2026-12-06' }), saison: SAISON, aujourdhui: A, envois: [] })]);
const rdvs = [
  { clientId: 'a', date: '2026-12-22', time: '10:00', status: 'confirmé' },
  { clientId: 'b', date: '2026-12-15', time: '14:00', status: 'en attente' },
  { clientId: 'c', date: '2026-12-23', time: '09:00', status: 'annulé' },
  { clientId: 'd', date: '2027-02-01', time: '09:00', status: 'confirmé' },
  { clientId: 'e', date: '2026-12-12', time: '09:00', status: 'confirmé' },
];
const liste = listeDuRetour({ clientes: ['a', 'b', 'c', 'd', 'e'].map((x) => cl(x)), rdvs, envois: [], saison: SAISON, aujourdhui: A });
dit('E6 elles viennent : un rendez-vous confirme ou en attente dans la saison, a venir, le plus proche d abord', ['a'], liste.viennent.map((l) => l.clientId));
dit('E7 pas encore : annule, apres la saison, deja passe, en attente passe', ['b', 'c', 'd', 'e'], liste.attendues.map((l) => l.clientId).sort());
const avant = listeDuRetour({ clientes: ['a', 'b'].map((x) => cl(x)), rdvs, envois: [], saison: SAISON, aujourdhui: '2026-11-26' });
dit('E8 vue d avant la saison : toute la saison compte', ['b', 'a'], avant.viennent.map((l) => l.clientId));
const msg = messageDuRetour({ appel: 'Mme A.', saison: SAISON, lien: 'https://exemple.test/retour-au-pays/' });
dit('E9 le message : son appel, la saison, le lien ; ni prix, ni remise, ni « ! »', [true, true, true, false, false, false],
  [msg.startsWith('Bonjour Mme A., vous rentrez à Cotonou du 10 décembre au 15 janvier ?'), msg.includes('aux heures de Cotonou'), msg.endsWith('https://exemple.test/retour-au-pays/'), /%|\bF\b|remise|offert|gratuit/i.test(msg), msg.includes('!'), msg.includes('dekpe')]);
dit('E10 l attention ecrite par la direction se dit dans le message', true, messageDuRetour({ appel: '', saison: SAISON, lien: 'L', attention: 'Un mot.' }).includes('\nUn mot.\nL'));
const ligne = ligneDuRetour({ clientId: 'a', branchId: 'br', saison: SAISON, maintenantIso: '2026-12-20T09:00:00.000Z', texte: msg });
dit('E11 la ligne au journal : a la main, une par saison, une nouvelle', ['retour-2026-12-10-a', 'retour-au-pays', 'wa-main', 'à-la-main', 'nouvelles', '2026-12-10'],
  [ligne.id, ligne.type, ligne.canal, ligne.statut, ligne.genre, ligne.saison]);
dit('E12 elle compte dans les quatorze jours de toutes les voix', '2026-12-20', derniersMessagesHorsService([ligne]).get('a'));
dit('E13 et la porte se ferme ensuite pour la saison', { ouverte: false, raison: 'deja-ecrite' }, porteDuRetour({ cliente: cl('a'), saison: SAISON, aujourdhui: '2027-01-10', envois: [ligne] }));

/* ══ F. LE CÂBLAGE ═══════════════════════════════════════════════════ */
const entre = (src: string, nom: string): string | null => {
  const o = `/* ⟨${nom}⟩ */\n`;
  const i = src.indexOf(o);
  const k = src.indexOf(`\n/* ⟨/${nom}⟩ */`, i);
  return i < 0 || k < 0 ? null : src.slice(i + o.length, k);
};
const PUR = lis('src/shared/retour-au-pays-pur.ts');
const DS = lis('supabase/functions/demande-submit/index.ts');
dit('F1 demande-submit porte la copie de ⟨retour-au-pays⟩, mot pour mot', true, !!entre(PUR, 'retour-au-pays') && entre(PUR, 'retour-au-pays') === entre(DS, 'retour-au-pays'));
dit('F2 l acompte du site passe par la saison', true,
  DS.includes('}), tauxDeLaSaison({ reglage: reglagesDeLaMaison?.saisonDuRetour, parcours: d.parcours, jour: date, serviceIds, tauxDeLaMaison: reglagesDeLaMaison?.depositPctByService }));'));
dit('F3 la demande et la note du rendez-vous disent la porte ; la version le dit', [true, true, true],
  [DS.includes('...(d.parcours === PARCOURS_DU_RETOUR ? { parcours: PARCOURS_DU_RETOUR } : {}),'), DS.includes("d.parcours === PARCOURS_DU_RETOUR ? 'Le retour au pays' : '',"),
    /* La version du jour garde la sienne dans son histoire (1er décembre 2026 : 2026-12-01-s la précède). */
    /const VERSION = '[^'\n]*2026-11-29-b · le retour au pays/.test(DS)]);
const CONT = lis('src/apps/revelateur/contenu.ts');
dit('F4 le site : la page /retour-au-pays/ monte la reservation', true, /chemin: '\/retour-au-pays\/',[\s\S]{0,700}?ilot: 'reserver',/.test(CONT));
const RES = lis('src/apps/revelateur/ilots/Reserver.tsx');
dit('F5 la reservation : le bloc du sejour, les jours du sejour, la porte envoyee', [2, true, true],
  [(RES.match(/<SejourDuRetour \/>/g) ?? []).length, RES.includes('const jours = useMemo(() => joursDuSite.filter((j) => dansLeSejour(sejourDuRetour, j.iso)), [joursDuSite, sejourDuRetour]);'),
    RES.includes('...(estLaPageDuRetour() ? { parcours: PARCOURS_DU_RETOUR } : {}),')]);
const SEJ = lis('src/apps/revelateur/ilots/SejourDuRetour.tsx');
dit('F6 le bloc du sejour : la page du retour seule, la saison, ce qui s ouvre plus tard', [true, true, true],
  [SEJ.includes('/\\/retour-au-pays\\/?$/.test(location.pathname)'), SEJ.includes('saisonDuJour(aujourdhui, reglage)'), SEJ.includes('partDuSejour(sejour, horizon)')]);
dit('F7 l agenda du site porte la saison de mnd_settings', true, lis('src/apps/revelateur/agenda-assemble.ts').includes('saisonDuRetour: (reglages as { saisonDuRetour?: unknown }).saisonDuRetour'));
const MC = lis('src/apps/couronne/SaisonDuRetour.tsx');
dit('F8 Ma Couronne : la carte sur l accueil, pendant la saison, a la diaspora', [true, true],
  [lis('src/apps/couronne/Tabs.tsx').includes('<SaisonDuRetour onOpenBooking={() => onOpenBooking()} />'), MC.includes('carteDuRetour(client, todayIso(), reglages.saisonDuRetour)')]);
const TR = lis('src/apps/trone/routes/clients/RetourAuPays.tsx');
dit('F9 le Trone : l onglet du Classement, la liste, le bouton a la main note au journal', [true, true, true, true, true],
  [lis('src/apps/trone/routes/clients/Classement.tsx').includes("vue === 'retour' ? <RetourAuPays fiches={fiches} res={res} />"),
    TR.includes('listeDuRetour({ clientes, rdvs, envois, saison: vue, aujourdhui })'), TR.includes('lienWaMe(c?.phone, texte)'),
    TR.includes('onClick={() => noteLEnvoi(l.clientId, texte)}'), TR.includes('signeLeMessage(messageDuRetour(')]);
dit('F10 le Trone ne l envoie jamais par Meta (ni facteur, ni modele)', [false, false], [/colis|modeleMeta|envoieLeModele/.test(TR), /statut: 'en-attente'/.test(PUR)]);
dit('F11 le journal des envois nomme la ligne ; le magasin l accepte', [true, true],
  [lis('src/shared/envois.ts').includes("'retour-au-pays': 'Le retour au pays',"), /* Un type plus loin dans l'union (le plan, 1er décembre 2026) : la ligne reste nommée. */
    /\| 'retour-au-pays'[;\s]/.test(lis('src/apps/trone/routes/equipe/data.ts'))]);
dit('F12 les reglages portent la saison', true, lis('src/shared/settings.ts').includes('saisonDuRetour?: ReglageDuRetour'));

console.log(ko === 0 ? `\n${vus} epreuves, toutes tiennent.` : `\n${ko} epreuve(s) en echec sur ${vus}.`);
if (ko) process.exitCode = 1;
