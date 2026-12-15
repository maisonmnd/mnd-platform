/* AUJOURD'HUI, ÉPROUVÉ — 1er décembre 2026 (« La prochaine action », lot 1).
   Les sources et le retard (une heure pour un message), « Mes actions » et
   les prises, rien des consultations et un devis lié à un dossier ignoré, une
   ligne d'argent cachée à qui ne voit pas les prix, le tri, et le socle
   (`offreDeLaDemande`, `finDeJournee`, `retardDit`, `estAMoi`, `plusAnciennes`).
   Puis le câblage : la barre en cinq entrées, l'entrée de tous, l'en-tête. */
import { readFileSync } from 'node:fs';
import {
  actionsDuJour, actionsDesMessages, actionDeLaSalle, actionsAReprogrammer, actionsAClore, rendezVousDuJour, actionsDesRestes,
  actionsDeLAttente, actionsDEnsuite, devisHorsDemande, selonLesAcces, vueDuJour, aTraiterPourMoi, quandDit, motDeLaSalle,
  etatDuRendezVous, cheminDe, type BoiteDuJour, type RdvDuJour, type SourcesDuJour,
  actionsDesMessagesDeLEquipe, type BoiteDeLEquipeDuJour,
  filtreDe, sousLeFiltre, listeATraiter, actionsAConfirmer, estAConfirmerParLaMaison, comptesDesFiltres, quandDeLaLigne, raisonDuClassement, aTraiterPourTous, FILTRES_DU_JOUR,
} from '../src/shared/aujourdhui-pur';
import {
  offreDeLaDemande, finDeJournee, retardDit, estAMoi, plusAnciennes, mesActions, trieLesActions, enRetard, ceQuiAttend, DELAIS, type Action,
} from '../src/shared/prochaine-action-pur';
import { appliqueLesPrises, responsableDe, prisePour, avecLaPrise, sansLaPrise, boiteDeLAction, prisesAGarder, cleDuMessage } from '../src/shared/prises-pur';
import { tachesDuTableau, SUJETS_DE_LA_MAISON, type CeQueLeTableauCompte } from '../src/shared/a-traiter-du-tableau-pur';
import { accueilDe, laBarre, peutVoir, premierEcranVisible, ENTREES_DU_HAUT, entreeAllumee, ANCIENS_DOMAINES, ROUTES_MAITRE_FERMABLES } from '../src/apps/trone/routes/index';

let ko = 0;
let n = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom}${ok ? '' : ` → ${JSON.stringify(obtenu)}\n       attendu ${JSON.stringify(attendu)}`}`);
};
const vrai = (nom: string, v: boolean) => dit(nom, true, v);

/* Lundi 1er décembre 2026, 14 h 00 à Cotonou (13 h 00 UTC). */
const MAINTENANT = Date.parse('2026-12-01T13:00:00.000Z');
const AUJ = '2026-12-01';
const H = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const noms: Record<string, string> = { c1: 'Olaïtan Hounkpè', c2: 'Ayaba Adjovi', c3: 'Mahoutin Kpadonou', c4: 'Ablawa Kpadonou', c5: 'Kossiwa Nonvignon' };
const base: Pick<SourcesDuJour, 'maintenant' | 'aujourdhui' | 'branchId' | 'nomDe'> = { maintenant: MAINTENANT, aujourdhui: AUJ, branchId: 'b1', nomDe: (id) => noms[id] ?? '' };

const bulle = (quand: string, auteur: 'elle' | 'equipe' | 'assistant', texte = 'Vous avez une place samedi ?', parQui?: string) =>
  ({ id: quand, quand, source: 'whatsapp' as const, auteur, texte, gris: false, de: { table: 'messages_wa' as const, id: quand }, ...(parQui ? { parQui } : {}) });
const boite = (o: Partial<BoiteDuJour> & { cle: string }): BoiteDuJour => ({
  nom: 'Olaïtan Hounkpè', clientId: 'c1', numero: '22990000001', attendUneReponse: true, pourquoi: ['whatsapp'], sante: false,
  bulles: [], ...o,
} as BoiteDuJour);

/* ── ① LES MESSAGES : une heure depuis son message ─────────────────────── */
{
  const il = iso(MAINTENANT - 2 * H - 20 * 60_000); // 11 h 40 à Cotonou : 2 h 20 avant
  const b = boite({ cle: 'c:c1', derniereDElle: bulle(il, 'elle'), bulles: [bulle(il, 'elle')] });
  const [a] = actionsDesMessages({ ...base, boites: [b] });
  dit('un message : « Répondre à son message », sa ligne, le geste Répondre', ['message', 'Répondre à son message', 'Vous avez une place samedi ?', 'Répondre'], [a.sorte, a.quoi, a.detail, a.geste.libelle]);
  dit('... une heure après son message', iso(Date.parse(il) + H), a.echeance);
  dit('... donc en retard de 1 h 20', ['1 h 20', 'En retard · 1 h 20'], [retardDit(a, MAINTENANT), quandDit(a, MAINTENANT)]);
  vrai('... le geste ouvre sa conversation, lue (ouvre=1)', a.geste.vers === '/gerard?vue=conversations&n=22990000001&ouvre=1');
  dit('... la clé de l action est celle de sa boîte', ['message:c:c1', 'c:c1'], [a.cle, boiteDeLAction(a)]);
  const recent = boite({ cle: 'c:c2', clientId: 'c2', derniereDElle: bulle(iso(MAINTENANT - 20 * 60_000), 'elle') });
  dit('un message de 20 min : « Dans 40 min », pas en retard', ['Dans 40 min', false], (() => { const [x] = actionsDesMessages({ ...base, boites: [recent] }); return [quandDit(x, MAINTENANT), enRetard(x, MAINTENANT)]; })());
  dit('une demande du site seule ne fait pas de ligne (elle est un dossier, lot 3)', 0, actionsDesMessages({ ...base, boites: [boite({ cle: 'd:1', pourquoi: ['demande'] })] }).length);
  dit('un démarcheur trié ne fait pas de ligne', 0, actionsDesMessages({ ...base, boites: [boite({ cle: 'n:1', tri: { etat: 'bloque', entree: {} as never } })] }).length);
  dit('une boîte qui n attend rien ne fait pas de ligne', 0, actionsDesMessages({ ...base, boites: [boite({ cle: 'c:c1', attendUneReponse: false })] }).length);
  dit('... sauf reçue et pas lue (Perle a répondu) : « Lire son message », sans délai', ['Lire son message', undefined, 'Lire'],
    (() => { const [x] = actionsDesMessages({ ...base, boites: [boite({ cle: 'c:c1', attendUneReponse: false, derniereDElle: bulle(il, 'elle') })], recus: new Set(['c:c1']) }); return [x?.quoi, x?.echeance, x?.geste.libelle]; })());
  const tenue = boite({ cle: 'c:c1', derniereDElle: bulle(il, 'elle'), bulles: [bulle(il, 'elle'), bulle(iso(MAINTENANT - H), 'equipe', 'Je regarde', 'Teckle')] });
  dit('qui la tient (qui-tient-pur) : la main de l équipe de moins de 48 h', 'Teckle', actionsDesMessages({ ...base, boites: [tenue] })[0].responsable);
  dit('... et la prise écrite (mnd_qui_tient) passe devant', 'Brice', actionsDesMessages({ ...base, boites: [tenue], prisesDesBoites: { 'c:c1': { nom: 'Brice', le: iso(MAINTENANT) } } })[0].responsable);
}

/* ── ① bis LES MESSAGES DE L'ÉQUIPE, À LIRE (15 décembre 2026) ─────────── */
{
  const il = iso(MAINTENANT - 2 * H); // 12 h 00 à Cotonou
  const deLEquipe = (o: Partial<BoiteDeLEquipeDuJour> & { cle: string }): BoiteDeLEquipeDuJour => ({
    ...boite({ nom: 'Awa Dossou', numero: '22997000001', attendUneReponse: true, derniereDElle: bulle(il, 'elle', 'Je serai là à 10 h demain'), ...o }),
    clientId: undefined, tiroir: 'equipe', ...o,
  } as BoiteDeLEquipeDuJour);
  const awa = deLEquipe({ cle: 'n:22997000001' });
  const recus = new Set(['n:22997000001', 'n:22997000002']);
  const [a] = actionsDesMessagesDeLEquipe({ boitesDeLEquipe: [awa], recusDeLEquipe: recus });
  dit('un message de l équipe reçu, pas lu : « Lire son message », « Équipe · » et son texte, le geste Lire',
    ['message', 'Awa Dossou', 'Lire son message', 'Équipe · Je serai là à 10 h demain', 'Lire'], [a?.sorte, a?.nom, a?.quoi, a?.detail, a?.geste.libelle]);
  dit('... une heure après son message, comme tout message écrit', iso(Date.parse(il) + H), a?.echeance);
  dit('... le geste ouvre sa conversation (la puce Équipe des Conversations), lue', '/gerard?vue=conversations&n=22997000001&ouvre=1', a?.geste.vers);
  dit('... sans fiche de cliente, la clé de sa boîte', [undefined, 'message:n:22997000001'], [a?.clientId, a?.cle]);
  const kofi = deLEquipe({ cle: 'n:22997000002', nom: 'Kofi Agbo', numero: '22997000002', tiroir: 'prestataires' });
  dit('un prestataire : « Prestataire · »', 'Prestataire · Je serai là à 10 h demain', actionsDesMessagesDeLEquipe({ boitesDeLEquipe: [kofi], recusDeLEquipe: recus })[0]?.detail);
  dit('une conversation de l équipe déjà lue ne fait pas de ligne', 0, actionsDesMessagesDeLEquipe({ boitesDeLEquipe: [awa], recusDeLEquipe: new Set() }).length);
  dit('un numéro trié ne fait pas de ligne', 0, actionsDesMessagesDeLEquipe({ boitesDeLEquipe: [deLEquipe({ cle: 'n:22997000001', tri: { etat: 'bloque', entree: {} as never } })], recusDeLEquipe: recus }).length);
  dit('une boîte de cliente passée là par erreur ne fait pas de ligne', 0, actionsDesMessagesDeLEquipe({ boitesDeLEquipe: [deLEquipe({ cle: 'n:22997000001', tiroir: 'clientes' })], recusDeLEquipe: recus }).length);
  dit('sans boîtes de l équipe (le personnel), rien', 0, actionsDesMessagesDeLEquipe({ recusDeLEquipe: recus }).length);
  dit('Aujourd hui l assemble avec les autres', true, actionsDuJour({ ...base, boitesDeLEquipe: [awa], recusDeLEquipe: recus }).some((x) => x.cle === 'message:n:22997000001'));
  dit('... et qui ouvre Perle la voit', 1, selonLesAcces([a], { voitLesPrix: false, peut: (c) => c === '/gerard' }).length);
  const crochet = readFileSync('src/apps/trone/prochaine-action/useActions.ts', 'utf8');
  dit('le crochet ne passe les boîtes de l équipe qu à la direction, et leurs reçus', true,
    crochet.includes('const boitesDeLEquipe = direction ? boitesDeLEquipeToutes : AUCUNE_BOITE;')
    && crochet.includes('recusDeLEquipe: recusEquipe,') && crochet.includes('const direction = useEstDirection();'));
}

/* ── ② LA SALLE DES ENVOIS : l'ancienne pastille, une ligne ─────────────── */
{
  dit('le mot de la pastille, tel quel', ['2 envois retenus', '1 envoi part · dans 8 min', '3 envois partent · au matin'],
    [motDeLaSalle({ attente: 0, tenus: 2, prochainDansMin: null }), motDeLaSalle({ attente: 1, tenus: 0, prochainDansMin: 8 }), motDeLaSalle({ attente: 3, tenus: 1, prochainDansMin: 600 })]);
  const [r] = actionDeLaSalle({ ...base, salle: { attente: 0, tenus: 2, mot: '2 envois retenus' } });
  dit('des envois retenus : à décider aujourd hui', ['Décider des envois retenus', '2 envois retenus', '/conversations?envois=1', true], [r.quoi, r.detail, r.geste.vers, !!r.echeance]);
  dit('rien en salle : pas de ligne', 0, actionDeLaSalle({ ...base, salle: { attente: 0, tenus: 0, mot: '' } }).length);
}

/* ── ③ LES RENDEZ-VOUS ─────────────────────────────────────────────────── */
const rdv = (o: Partial<RdvDuJour> & { id: string }): RdvDuJour => ({ clientId: 'c4', date: AUJ, time: '08:30', master: 'Team', status: 'confirmé', ...o });
{
  const tenu = rdv({ id: 'r1', clientId: 'c5', time: '16:30', attenduJusquAu: '2026-12-01T12:10:00.000Z', suggereLe: '2026-12-01T10:10:00.000Z' });
  const fini = rdv({ id: 'r2', time: '08:30' });
  const honore = rdv({ id: 'r3', time: '10:00', status: 'honoré' });
  const site = rdv({ id: 'r4', time: '17:00', source: 'site' });
  const reporte = rdv({ id: 'r5', time: '18:00', status: 'annulé', aReprogrammerDepuis: iso(MAINTENANT - 3 * 24 * H) });
  const liste = rendezVousDuJour({ ...base, rdvs: [tenu, fini, honore, site, reporte, rdv({ id: 'r6', status: 'annulé' }), rdv({ id: 'r7', date: '2026-12-02' })], dureeDe: () => 90, resteDuRdv: (a) => (a.id === 'r2' ? 15000 : 0) });
  dit('les rendez-vous du jour, à l heure ; ni annulé, ni demain, ni à reprogrammer', ['rdv:r2', 'rdv:r3', 'rdv:r1', 'rdv:r4'], liste.map((a) => a.cle));
  dit('la place tenue dit son « Je confirme » jusqu à 13 h 10', ['Place tenue', 'Attend son « Je confirme » jusqu’à 13 h 10'], [liste[2].etat, liste[2].detail]);
  dit('la séance finie qui doit : « À encaisser », le geste Encaisser', ['À encaisser', 'Encaisser', '/caisse?rdv=r2'], [liste[0].etat, liste[0].geste.libelle, liste[0].geste.vers]);
  dit('honoré et réglé : « Réglé », voir le rendez-vous', ['Réglé', '/calendrier?rdv=r3'], [liste[1].etat, liste[1].geste.vers]);
  vrai('« Réservé sur le site » sur un rendez-vous du site', String(liste[3].detail).includes('Réservé sur le site'));
  dit('un rendez-vous garde son maître et n a pas de responsable (C04)', ['Team', undefined], [liste[0].maitre, liste[0].responsable]);
  dit('suggéré sans oui', 'Suggéré', etatDuRendezVous(rdv({ id: 'x', time: '19:00', suggereLe: 'x' }), { maintenant: MAINTENANT, aujourdhui: AUJ, duree: 60, reste: 0 }).etat);
  const [rep] = actionsAReprogrammer({ ...base, rdvs: [reporte] });
  dit('à reprogrammer : « Reprogrammer », sa place libérée, à l équipe au 9e jour', ['Reprogrammer', 'Sa place du 1er déc. a été libérée', iso(Date.parse(String(reporte.aReprogrammerDepuis)) + 9 * 24 * H)], [rep.quoi, rep.detail, rep.echeance]);
  const [clore] = actionsAClore({ ...base, rdvs: [rdv({ id: 'p1', date: '2026-11-28', time: '10:00' }), rdv({ id: 'p2', date: '2026-11-28', status: 'honoré' })] });
  dit('un rendez-vous passé encore confirmé : « Clore le rendez-vous », en retard depuis la fin de son jour', ['Clore le rendez-vous', true, 'Team'], [clore.quoi, enRetard(clore, MAINTENANT), clore.maitre]);
}

/* ── ④ LES RESTES ET L'ARGENT ──────────────────────────────────────────── */
{
  const restes = [{ cle: 'p:f1', clientId: 'c2', resteXof: 10000, date: '2026-11-26' }, { cle: 'r:a1', clientId: 'c2', resteXof: 5000, date: '2026-11-28' }];
  const [p] = actionsDesRestes({ ...base, restes, francs: (x) => `${x.toLocaleString('fr-FR').replace(/\s/g, ' ')} F` });
  dit('une ligne par cliente : la somme depuis le plus ancien', ['point:c2', 'Faire le point', '15 000 F depuis le 26 nov.'], [p.cle, p.quoi, p.detail]);
  dit('... pour la semaine', 'Cette semaine', quandDit(p, MAINTENANT));
  const [appel] = actionsDesRestes({ ...base, restes, aAppeler: [{ clientId: 'c2', resteXof: 15000 }] });
  dit('les relances finies : « L’appeler pour son reste », en retard', ['L’appeler pour son reste', true], [appel.quoi, enRetard(appel, MAINTENANT)]);
  const peut = () => true;
  dit('une ligne d argent cachée à qui ne voit pas les prix', [1, 0], [selonLesAcces([p], { voitLesPrix: true, peut }).length, selonLesAcces([p], { voitLesPrix: false, peut }).length]);
  const [aEnc] = rendezVousDuJour({ ...base, rdvs: [rdv({ id: 'r2' })], dureeDe: () => 30, resteDuRdv: () => 5000 });
  dit('... un rendez-vous à encaisser reste, mais tend « Voir le rendez-vous » sans les prix', ['Voir le rendez-vous', '/calendrier?rdv=r2'],
    (() => { const [x] = selonLesAcces([aEnc], { voitLesPrix: false, peut }); return [x.geste.libelle, x.geste.vers]; })());
  dit('une ligne dont l écran est fermé ne paraît pas', 0, selonLesAcces([p], { voitLesPrix: true, peut: (c) => c !== '/point' }).length);
  dit('le chemin d une adresse', ['/point', '/', '/gerard'], [cheminDe('/point?id=c2'), cheminDe('/'), cheminDe('/gerard?vue=avis')]);
}

/* ── ⑤ LISTE D'ATTENTE, AVIS, BILANS, DEVIS ───────────────────────────── */
{
  const [att] = actionsDeLAttente({ attentes: [{ jour: '2026-12-05', file: [{ prenom: 'Sènami', creeLe: '2026-11-30T10:00:00Z' }] }] });
  dit('la liste d attente : une ligne par jour, avant son ouverture', ['Sènami', 'Lui trouver une place', '/calendrier?jour=2026-12-05', '2026-12-05T07:00:00.000Z'], [att.nom, att.quoi, att.geste.vers, att.echeance]);
  dit('avis et bilans : deux lignes, sans délai', [['Relire les réponses aux avis', '/gerard?vue=avis'], ['Remettre les bilans', '/customers?focus=bilans']],
    actionsDEnsuite({ avisARelire: 2, bilansARemettre: 1 }).map((a) => [a.quoi, a.geste.vers]));
  const devis = [
    { id: 'd1', branchId: 'b1', kind: 'devis', status: 'envoyée', clientId: 'c2', date: '2026-11-26', remisLe: '2026-11-26T09:00:00.000Z' },
    { id: 'd2', branchId: 'b1', kind: 'devis', status: 'envoyée', clientId: 'c3', date: '2026-11-25', remisLe: '2026-11-25T09:00:00.000Z' },
    { id: 'd3', branchId: 'b1', kind: 'devis', status: 'brouillon', clientId: 'c3', date: '2026-11-20' },
    { id: 'd4', branchId: 'b1', kind: 'devis', status: 'envoyée', clientId: 'c3', date: '2026-11-30', remisLe: '2026-11-30T09:00:00.000Z' },
    /* Lot 4a : le devis d'une demande porte `dossierId` ; une relance faite repart pour trois jours ; un refus n'attend plus rien. */
    { id: 'd5', branchId: 'b1', kind: 'devis', status: 'envoyée', clientId: 'c3', date: '2026-11-20', remisLe: '2026-11-20T09:00:00.000Z', dossierId: 'dos-1' },
    { id: 'd6', branchId: 'b1', kind: 'devis', status: 'envoyée', clientId: 'c3', date: '2026-11-20', remisLe: '2026-11-20T09:00:00.000Z', relanceDuDevis: { le: '2026-11-30T09:00:00.000Z' } },
    { id: 'd7', branchId: 'b1', kind: 'devis', status: 'refusée', clientId: 'c3', date: '2026-11-20', remisLe: '2026-11-20T09:00:00.000Z' },
  ] as never[];
  const r = devisHorsDemande({ ...base, devis, devisDesDossiers: new Set(['d2']) });
  dit('devis : relancer à 3 jours (la règle du lot 4a), finir un vieux brouillon ; ni devis de demande, ni récent, ni relancé hier, ni refusé', [['devis:d1', 'Relancer le devis'], ['devis:d3', 'Finir le devis']], r.map((a) => [a.cle, a.quoi]));
  dit('... « Envoyé il y a 5 jours, sans réponse », en retard de 2 jours', ['Envoyé il y a 5 jours, sans réponse', 'En retard · 2 jours'], [r[0].detail, quandDit(r[0], MAINTENANT)]);
  dit('le délai de relance du socle : 3 jours', 3 * 24 * H, DELAIS.relanceDevisMs);
}

/* ── ⑥ RIEN DES CONSULTATIONS : aucune source n'en fabrique ─────────────── */
{
  const toutes = actionsDuJour({ ...base, boites: [boite({ cle: 'd:9', pourquoi: ['demande'], clientId: undefined })] });
  dit('une consultation, une visio, une demande du site ne font aucune action ici', [], toutes.map((a) => a.cle));
  vrai('le fichier ne lit ni consultation ni visio', !/consultation|visio/i.test(readFileSync('src/shared/aujourdhui-pur.ts', 'utf8').split('\n').filter((l) => /^import /.test(l)).join('\n')));
}

/* ── ⑦ MES ACTIONS, LES PRISES ─────────────────────────────────────────── */
{
  const a = (cle: string, o: Partial<Action> = {}): Action => ({ cle, sorte: 'point', nom: cle, quoi: 'x', geste: { libelle: 'g', vers: '/' }, ...o });
  const liste = [a('point:1'), a('point:2', { responsable: 'Teckle' }), a('point:3', { responsable: 'Yéman Boya' }), a('rdv:1', { sorte: 'rendez-vous', maitre: 'Team' })];
  dit('« Mes actions » : les miennes (prénom seul, sans accents) et ce que personne n a pris, jamais un rendez-vous', ['point:1', 'point:3'], mesActions(liste, 'yeman').map((x) => x.cle));
  dit('estAMoi : sans accents ni majuscules, prénom seul', [true, true, false, false], [estAMoi('Yéman Boya', 'yeman'), estAMoi('Yéman', 'YEMAN BOYA'), estAMoi('Teckle', 'Yéman'), estAMoi(undefined, 'Yéman')]);
  const pris = appliqueLesPrises(liste, { 'point:1': { nom: 'Brice', le: 'x' }, 'rdv:1': { nom: 'Brice', le: 'x' } }, {});
  dit('une prise donne un responsable ; un rendez-vous ne se prend pas', ['Brice', undefined], [pris[0].responsable, pris[3].responsable]);
  dit('le responsable porté (un dossier) passe devant la prise', 'Teckle', responsableDe(liste[1], { 'point:2': { nom: 'Brice', le: 'x' } }, {}));
  dit('un message se prend dans mnd_qui_tient, par sa boîte', 'Brice', responsableDe(a(cleDuMessage('c:c1'), { sorte: 'message' }), {}, { 'c:c1': { nom: 'Brice', le: 'x' } }));
  dit('prisePour : la personne et qui la lui confie ; rien sans nom', [{ nom: 'Teckle', le: 'q', par: 'Yéman' }, { nom: 'Yéman', le: 'q' }, null],
    [prisePour('Teckle', 'q', 'Yéman'), prisePour('Yéman', 'q', 'Yéman'), prisePour('  ', 'q')]);
  dit('avecLaPrise / sansLaPrise', [{ k: { nom: 'A', le: 'q' } }, {}], [avecLaPrise({}, 'k', { nom: 'A', le: 'q' }), sansLaPrise({ k: { nom: 'A', le: 'q' } }, 'k')]);
  dit('le ménage des prises : 30 jours, jamais une clé vivante', ['vive', 'recente'], Object.keys(prisesAGarder({
    vive: { nom: 'A', le: iso(MAINTENANT - 90 * 24 * H) }, vieille: { nom: 'A', le: iso(MAINTENANT - 90 * 24 * H) }, recente: { nom: 'A', le: iso(MAINTENANT - 2 * 24 * H) },
  }, new Set(['vive']), MAINTENANT)));
}

/* ── ⑧ LE TRI, LA VUE, LE MÉNAGE ───────────────────────────────────────── */
{
  const a = (cle: string, o: Partial<Action> = {}): Action => ({ cle, sorte: 'autre', nom: cle, quoi: 'x', geste: { libelle: 'g', vers: '/' }, ...o });
  const liste = [
    a('sans'), a('demain', { echeance: iso(MAINTENANT + 24 * H) }), a('retard-1h', { echeance: iso(MAINTENANT - H) }),
    a('retard-2j', { echeance: iso(MAINTENANT - 48 * H) }), a('vieux', { depuis: iso(MAINTENANT - 60 * 24 * H) }),
    a('rdv', { sorte: 'rendez-vous', heure: '10:00' }), a('pris', { responsable: 'Teckle', echeance: iso(MAINTENANT - 3 * H) }),
  ];
  dit('le tri : en retard d abord (le plus ancien retard en tête), puis l échéance, puis sans échéance', ['retard-2j', 'pris', 'retard-1h', 'demain', 'vieux', 'sans'],
    trieLesActions(liste.filter((x) => x.sorte !== 'rendez-vous'), MAINTENANT).map((x) => x.cle));
  const moi = vueDuJour(liste, { maintenant: MAINTENANT, moi: 'Yéman', equipe: false });
  dit('la vue « Mes actions » : sans la ligne de Teckle, le vieux replié', [['retard-2j', 'retard-1h', 'demain', 'sans'], ['vieux'], ['rdv']], [moi.aTraiter.map((x) => x.cle), moi.anciennes.map((x) => x.cle), moi.rendezVous.map((x) => x.cle)]);
  dit('... les trois chiffres', { rendezVous: 1, aTraiter: 4, enRetard: 2 }, moi.chiffres);
  dit('la vue « Équipe » : celle de Teckle aussi', 5, vueDuJour(liste, { maintenant: MAINTENANT, moi: 'Yéman', equipe: true }).chiffres.aTraiter);
  dit('la pastille d Aujourd hui : à traiter pour moi', 4, aTraiterPourMoi(liste, 'Yéman', MAINTENANT));
  dit('plusAnciennes : 45 jours, jamais un rendez-vous', [['vieux'], 7], (() => { const r = plusAnciennes([...liste, a('rdv-vieux', { sorte: 'rendez-vous', depuis: iso(MAINTENANT - 90 * 24 * H) })], MAINTENANT); return [r.anciennes.map((x) => x.cle), r.recentes.length]; })());
  dit('ce qui l attend : la plus pressante d une cliente', 'b', ceQuiAttend([a('a', { clientId: 'c1', echeance: iso(MAINTENANT + H * 5) }), a('b', { clientId: 'c1', echeance: iso(MAINTENANT - H) })], 'c1', MAINTENANT)?.cle);
  dit('quand, en mots', ['Sans délai', 'Demain', 'Cette semaine', 'Plus tard', 'Dans 1 h 30'], [
    quandDit({}, MAINTENANT), quandDit({ echeance: iso(MAINTENANT + 20 * H) }, MAINTENANT), quandDit({ echeance: iso(MAINTENANT + 3 * 24 * H) }, MAINTENANT),
    quandDit({ echeance: iso(MAINTENANT + 10 * 24 * H) }, MAINTENANT), quandDit({ echeance: iso(MAINTENANT + 90 * 60_000) }, MAINTENANT)]);
  dit('« Avant midi » le matin, « Aujourd’hui » l après-midi', ['Avant midi', 'Aujourd’hui'], [
    quandDit({ echeance: '2026-12-01T10:30:00.000Z' }, Date.parse('2026-12-01T06:00:00.000Z')), quandDit({ echeance: '2026-12-01T17:00:00.000Z' }, Date.parse('2026-12-01T06:00:00.000Z'))]);
}

/* ── ⑧ bis EN DEUX COLONNES (3 décembre 2026, maquette 1qepoLwBW4…, A01 à A09) ── */
{
  const a = (cle: string, o: Partial<Action> = {}): Action => ({ cle, sorte: 'autre', nom: cle, quoi: 'x', geste: { libelle: 'g', vers: '/' }, ...o });
  dit('les cinq chips, « Toutes » d abord', ['toutes', 'messages', 'demandes', 'paiements', 'relances'], FILTRES_DU_JOUR.map((f) => f.k));
  dit('la chip de chaque sorte : message, dossier, relance de devis, brouillon de devis, reste dû, séance, et le reste sous Relances',
    ['messages', 'demandes', 'demandes', 'demandes', 'paiements', 'paiements', 'relances', 'relances', 'relances', 'relances'], [
      filtreDe(a('message:1', { sorte: 'message' })), filtreDe(a('dossier:1', { sorte: 'demande' })), filtreDe(a('devis:1', { sorte: 'relance' })), filtreDe(a('devis:2', { sorte: 'autre' })),
      filtreDe(a('point:1', { sorte: 'point' })), filtreDe(a('rdv:1', { sorte: 'rendez-vous' })), filtreDe(a('reprogrammer:1', { sorte: 'reprogrammer' })),
      filtreDe(a('attente:1', { sorte: 'attente' })), filtreDe(a('envoi:salle', { sorte: 'envoi' })), filtreDe(a('suggerer:1', { sorte: 'autre' }))]);
  const vue = {
    aTraiter: trieLesActions([a('demain', { echeance: iso(MAINTENANT + 24 * H) }), a('retard', { echeance: iso(MAINTENANT - H) }), a('sans')], MAINTENANT),
    rendezVous: [
      a('rdv:ok', { sorte: 'rendez-vous', etat: 'Rendez-vous confirmé', geste: { libelle: 'Voir le rendez-vous', vers: '/calendrier?rdv=1' } }),
      a('rdv:enc', { sorte: 'rendez-vous', etat: 'À encaisser', quoi: 'À encaisser', geste: { libelle: 'Encaisser', vers: '/caisse?rdv=2' } }),
    ],
  };
  const liste = listeATraiter(vue, MAINTENANT);
  dit('la liste à traiter : les retards, puis la séance finie à encaisser, puis le reste dans l ordre', ['retard', 'rdv:enc', 'demain', 'sans'], liste.map((x) => x.cle));
  dit('... la séance à encaisser dit son verbe et « Maintenant » ; elle garde son geste', ['Encaisser la séance', 'Maintenant', 'Encaisser'], [liste[1].quoi, quandDeLaLigne(liste[1], MAINTENANT), liste[1].geste.libelle]);
  dit('les comptes des chips, et leurs retards', { toutes: { n: 4, tard: 1 }, messages: { n: 0, tard: 0 }, demandes: { n: 0, tard: 0 }, paiements: { n: 1, tard: 0 }, relances: { n: 3, tard: 1 } }, comptesDesFiltres(liste, MAINTENANT));
  dit('sous un filtre, l ordre tient', [['retard', 'demain', 'sans'], ['rdv:enc'], 4], [sousLeFiltre(liste, 'relances').map((x) => x.cle), sousLeFiltre(liste, 'paiements').map((x) => x.cle), sousLeFiltre(liste, 'toutes').length]);
  dit('la raison du classement, en une phrase (A02)', ['En retard de 1 h : le plus ancien retard', 'Sa séance est finie, elle est encore là', 'Demain : la première échéance', 'Sans délai : rien de plus pressant'],
    liste.map((x) => raisonDuClassement(x, MAINTENANT)));
  dit('la pastille de la barre compte pour tous (A06) : la ligne de Teckle aussi, jamais un rendez-vous', 2,
    aTraiterPourTous([a('x'), a('pris', { responsable: 'Teckle' }), a('rdv', { sorte: 'rendez-vous' })], MAINTENANT));
  const auj = readFileSync('src/apps/trone/routes/aujourdhui/Aujourdhui.tsx', 'utf8');
  dit('l écran : tout le monde voit tout (A06), plus de bascule ni de trois chiffres (A04), la priorité, les chips, dix lignes (A09), la journée à droite, « Tout ranger » (A07)',
    [true, false, false, true, true, true, true, true], [
      auj.includes('equipe: true }), [actions, maintenant, moi?.name]'), auj.includes('tra-auj__bascule'), auj.includes('data-auj="chiffres"'),
      auj.includes('data-auj="priorite"'), auj.includes('data-auj="filtres"'), auj.includes('const LIGNES_VISIBLES = 10;'), auj.includes('data-auj="rendez-vous"'), auj.includes('data-auj="tout-ranger"')]);
  const shell = readFileSync('src/apps/trone/shell/Shell.tsx', 'utf8');
  vrai('la pastille d Aujourd hui dans la barre compte pour tous (A06)', shell.includes('const nAujourdhui = aTraiterPourTous(actionsDuShell, Date.now());'));
}

/* ── ⑨ LE SOCLE ────────────────────────────────────────────────────────── */
{
  dit('offreDeLaDemande : l offre dite, la famille soins ou couleur, la page, le besoin', ['reparer', 'soins', 'couleur', 'soins', 'creer', 'kids', 'entretenir', undefined], [
    offreDeLaDemande({ offre: 'reparer', besoin: 'entretien' }), offreDeLaDemande({ besoin: 'entretien', famille: 'soins' }), offreDeLaDemande({ besoin: 'entretien', famille: 'couleur' }),
    offreDeLaDemande({ page: '/soins-locks/?x=1', besoin: 'entretien' }), offreDeLaDemande({ besoin: 'creation' }), offreDeLaDemande({ besoin: 'enfant' }),
    offreDeLaDemande({ besoin: 'entretien' }), offreDeLaDemande({ besoin: 'inconnu' })]);
  dit('finDeJournee : 20 h 30 à Cotonou ; après la fermeture, le lendemain', ['2026-12-01T19:30:00.000Z', '2026-12-02T19:30:00.000Z'], [finDeJournee('2026-12-01T08:00:00.000Z'), finDeJournee('2026-12-01T20:00:00.000Z')]);
  dit('retardDit : minutes, heures, jours', ['5 min', '2 h', '1 jour', '3 jours', ''], [
    retardDit({ echeance: iso(MAINTENANT - 5 * 60_000) }, MAINTENANT), retardDit({ echeance: iso(MAINTENANT - 2 * H) }, MAINTENANT),
    retardDit({ echeance: iso(MAINTENANT - 25 * H) }, MAINTENANT), retardDit({ echeance: iso(MAINTENANT - 3 * 24 * H - H) }, MAINTENANT), retardDit({ echeance: iso(MAINTENANT + H) }, MAINTENANT)]);
}

/* ── ⑩ « À TRAITER » DU TABLEAU DE BORD : la règle sortie ───────────────── */
{
  const vide: CeQueLeTableauCompte = {
    whatsapp: { n: 0, pressants: 0 }, piecesEffacees: 0, ecartsDeCaisse: 0, tiroirsOublies: 0, depenses: null, zeroDepenseDuMois: false,
    santeOuverte: 0, entreDeuxEnRetard: 0, rappelsALaMain: 0, livraisonsEnRetard: 0, prets: { n: 0, enRetard: 0 }, jalons: { n: 0, enRetard: 0 },
    aClore: 0, aRevoir: 0, gestesDeGrenat: 0, depensesAValider: 0, factures: 0, rituels: 0, aRecevoir: 0, demandes: 0, appels: { n: 0, enRetard: 0 },
    envoisAValider: 0, compositions: 0, anniversaires: 0, enfants: 0, reprisesARelancer: 0, engagements: { enCours: 0, sansDecharge: 0, restesDits: '' }, cadence: 0,
  };
  dit('rien à compter, rien à traiter', [], tachesDuTableau(vide));
  const t = tachesDuTableau({ ...vide, factures: 2, whatsapp: { n: 3, pressants: 1 }, zeroDepenseDuMois: true, aClore: 1, depensesAValider: 3, depenses: { aValiderDuJour: 1, ecarts: 0, sansDepense: 0, aCompleter: 0 } });
  dit('les anomalies d abord, l alarme WhatsApp en tête ; les mots du tableau', [
    ['whatsapp', 'messages WhatsApp sans réponse · 1 sous 2 h', true], ['dep-jour', 'dépense du jour à valider', true], ['dep-mois', 'dépense depuis le 1er', true],
    ['a-clore', 'rendez-vous du jour à clore', false], ['dep-preparees', 'dépenses préparées à valider', false], ['factures', 'factures impayées', false]],
    t.map((x) => [x.k, x.dit, !!x.ko]));
  dit('une anomalie passe devant ce qui la precede dans la liste (un rappel a la main avant un souci en retard)', ['rappels', 'entre-deux'],
    tachesDuTableau({ ...vide, entreDeuxEnRetard: 1, rappelsALaMain: 1 }).map((x) => x.k));
  vrai('la Maison dans Aujourd hui ne redit pas ce qu il dit cliente par cliente', !['whatsapp', 'factures', 'rituels', 'attente', 'demandes', 'appels', 'envois-a-valider', 'cadence'].some((k) => SUJETS_DE_LA_MAISON.has(k)));
  const dash = readFileSync('src/apps/trone/routes/pilotage/Dashboard.tsx', 'utf8');
  vrai('le Tableau de bord lit la même règle, sa liste n est plus écrite dans le composant', dash.includes('const taches = tachesDuTableau({') && !dash.includes('const toutes: Tache[] = ['));
}

/* ── ⑪ L'ENTRÉE, LA BARRE, L'EN-TÊTE ───────────────────────────────────── */
{
  dit('tout le monde entre par Aujourd hui (C01)', ['/', '/', '/'], [accueilDe('souverain'), accueilDe('gerant'), accueilDe('maitre')]);
  dit('Aujourd hui s ouvre d office à un maître, et se referme à la main', [true, false, true], [peutVoir('maitre', '/', {}), peutVoir('maitre', '/', { '/': false }), ROUTES_MAITRE_FERMABLES.includes('/')]);
  dit('le premier écran d un maître : Aujourd hui', '/', premierEcranVisible('maitre', {}));
  dit('le Tableau de bord à sa propre adresse, sous Direction ; « pilotage » l ouvre encore', [true, false, true, true],
    [peutVoir('maitre', '/tableau-de-bord', { 'dept-direction': true }), peutVoir('maitre', '/tableau-de-bord', {}), peutVoir('maitre', '/tableau-de-bord', { pilotage: true }), ANCIENS_DOMAINES.pilotage.includes('/tableau-de-bord')]);
  /* LE DEVIS EN DIRECT (3 décembre 2026, maquette 943RhFtE…, choix D1) : une sixième entrée,
     à côté des Rendez-vous ; la barre du bas au téléphone garde les cinq de C02. */
  dit('les entrées du haut, dans l ordre (C02, puis le Devis en direct à côté des Rendez-vous)', ['Aujourd’hui', 'Clientes', 'Demandes', 'Rendez-vous', 'Devis en direct', 'Conversations'], ENTREES_DU_HAUT.map((e) => e.label));
  dit('... au téléphone, les cinq de C02 seulement', ['Aujourd’hui', 'Clientes', 'Demandes', 'Rendez-vous', 'Conversations'], ENTREES_DU_HAUT.filter((e) => !e.pasAuTelephone).map((e) => e.label));
  const souv = laBarre('souverain', {});
  dit('... la direction les voit toutes ; Rendez-vous mène au calendrier, Demandes aux demandes', [6, '/calendrier', '/demandes'], [souv.haut.length, souv.haut[3].vers, souv.haut[2].vers]);
  dit('... puis les départements repliés, titrés pour la barre, sans la Clientèle (tout est en haut)', ['Atelier', 'Caisse', 'Finances', 'Équipe', 'Direction', 'Marketing', 'Système'], souv.groupes.map((g) => g.titre));
  vrai('... aucune entrée du haut ne se répète dans un département', !souv.groupes.some((g) => g.items.some((it) => ENTREES_DU_HAUT.some((e) => e.path === it.path))));
  dit('... la Direction commence par le Tableau de bord', '/tableau-de-bord', souv.groupes.find((g) => g.group === 'Direction')?.items[0]?.path);
  const maitre = laBarre('maitre', {});
  dit('un maître ordinaire : Aujourd hui, Rendez-vous et le Devis en direct (il y compose, D3), rien d autre ouvert par défaut en haut', ['/', '/calendrier', '/devis-en-direct'], maitre.haut.map((e) => e.path));
  dit('Rendez-vous s allume sur le calendrier et sur la liste ; Conversations sur ses deux portes', [true, true, true, true, false],
    [entreeAllumee('/calendrier', '/calendrier'), entreeAllumee('/calendrier', '/carnet'), entreeAllumee('/gerard', '/gerard'), entreeAllumee('/gerard', '/discussions'), entreeAllumee('/', '/customers')]);
  const shell = readFileSync('src/apps/trone/shell/Shell.tsx', 'utf8');
  const sansCom = shell.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\s*\}/g, '');
  const tete = sansCom.slice(sansCom.indexOf('<header className="tr-top">'), sansCom.indexOf('</header>'));
  dit('l en-tête : Trouver, la cloche, Créer, les initiales, et le point de synchro (C03)', [true, true, true, true, true],
    [tete.includes('<Trouver />'), tete.includes('<NotificationsBell />'), tete.includes('<MenuCreer'), tete.includes('<MenuDesInitiales'), tete.includes('<SyncDot />')]);
  dit('... plus de pastille des reçus ni de Perle à part ; la salle reste montée, muette', [false, false, true, false],
    [tete.includes('PastilleDesRecus'), tete.includes('<AgentDesRendezVous'), tete.includes('<PastilleDeLaSalle muette />'), tete.includes('tr-top__trail')]);
  const initiales = tete.slice(tete.indexOf('<MenuDesInitiales'));
  dit('... sous les initiales : Dicter, Rechercher, l empreinte', [true, true, true], [initiales.includes('<BoutonDictee />'), initiales.includes('<Recherche />'), initiales.includes('<BoutonDesCles')]);
  const menu = readFileSync('src/apps/trone/shell/MenuCreer.tsx', 'utf8');
  dit('Créer suit l écran : il lit le contexte ; Perle y est « Un rendez-vous en une phrase » ; le rendez-vous en tête', [true, true, true],
    [menu.includes('const ctx = useContexteDeLEcran();'), menu.includes("label: 'Un rendez-vous en une phrase'"), menu.indexOf("id: 'rdv'") < menu.indexOf("id: 'liens'")]);
  const main = readFileSync('src/apps/trone/main.tsx', 'utf8');
  vrai('une adresse inconnue mène à Aujourd hui', main.includes("{ path: '*', element: <Navigate to=\"/\" replace /> }"));
  const cal = readFileSync('src/apps/trone/routes/clients/Calendrier.tsx', 'utf8');
  dit('Rendez-vous honore ?rdv et ?nouveau, dit « Réservé sur le site », montre les visios en lecture', [true, true, true],
    [cal.includes('useRendezVousParLAdresse({'), cal.includes("a.source === 'site' ? <span className=\"trc-cal__serie\" title=\"Réservé sur le site\">Réservé sur le site</span>"), cal.includes("{view === 'jour' && <VisiosDuJour jour={anchor} />}")]);
}

/* ── UN RENDEZ-VOUS À CONFIRMER (10 décembre 2026) ── */
{
  const base = { clientId: 'c1', clientName: 'Awa K.', master: 'Team', time: '11:00' } as const;
  const deplace = { ...base, id: 'r1', date: '2026-12-18', status: 'en attente', source: 'couronne', deplaceeDe: { date: '2026-12-30', time: '10:00' }, deplaceeLe: '2026-12-02T12:57:04.615Z' } as unknown as RdvDuJour;
  const prisCouronne = { ...base, id: 'r2', date: '2026-12-19', status: 'en attente', source: 'couronne', creeLe: '2026-12-09T08:00:00.000Z' } as unknown as RdvDuJour;
  const poseTrone = { ...base, id: 'r3', date: '2026-12-19', status: 'en attente', source: 'trone' } as unknown as RdvDuJour;
  const confirme = { ...deplace, id: 'r4', status: 'confirmé' } as unknown as RdvDuJour;
  const duJour = { ...deplace, id: 'r5', date: '2026-12-10' } as unknown as RdvDuJour;
  const placeTenue = { ...prisCouronne, id: 'r6', status: 'confirmé', attenduJusquAu: '2026-12-11T10:00:00.000Z' } as unknown as RdvDuJour;
  const sources = { rdvs: [deplace, prisCouronne, poseTrone, confirme, duJour], aujourdhui: '2026-12-10', nomDe: () => 'Awa K.' };
  const lignes = actionsAConfirmer(sources);
  dit('à confirmer : déplacé par elle et pris sur Ma Couronne, à venir ; ni posé au Trône, ni confirmé, ni du jour', ['confirmer:r1', 'confirmer:r2'], lignes.map((a) => a.cle));
  dit('à confirmer : la ligne dit l ancienne et la nouvelle place, et tend « Confirmer »', ['Déplacé par elle', 'Confirmer', '/calendrier?rdv=r1&confirmer=1'],
    [lignes[0].etat, lignes[0].geste.libelle, lignes[0].geste.vers]);
  dit('à confirmer : le détail nomme les deux places', true, /^Du .*30 d.*10:00 au .*18 d.*11:00/.test(String(lignes[0].detail)));
  dit('à confirmer : vingt-quatre heures après son geste', '2026-12-03T12:57:04.615Z', lignes[0].echeance);
  dit('à confirmer : au plus tard la veille à 21 h', '2026-12-18T20:00:00.000Z',
    actionsAConfirmer({ ...sources, rdvs: [{ ...prisCouronne, date: '2026-12-19', creeLe: '2026-12-18T19:00:00.000Z' } as unknown as RdvDuJour] })[0].echeance);
  dit('à confirmer : une place tenue d une conversation garde son mot', false, estAConfirmerParLaMaison(placeTenue, '2026-12-10'));
  dit('à confirmer : la chip Demandes et devis ; dans les actions du jour', ['demandes', true],
    [filtreDe(lignes[0]), actionsDuJour({ maintenant: Date.parse('2026-12-10T08:00:00Z'), branchId: 'b', ...sources }).some((a) => a.cle === 'confirmer:r1')]);
  dit('le jour même : la journée dit « Déplacé par elle, à confirmer »', 'Déplacé par elle, à confirmer',
    etatDuRendezVous(duJour, { maintenant: Date.parse('2026-12-10T08:00:00Z'), aujourdhui: '2026-12-10', duree: 90, reste: 0 }).detail);
  const ecran = readFileSync('src/apps/trone/routes/aujourdhui/Aujourdhui.tsx', 'utf8');
  dit('Aujourd hui confirme d un toucher, sans quitter l écran', true,
    ecran.includes("if (fiche && a.cle.startsWith('confirmer:')) {") && ecran.includes("{ ...x, status: 'confirmé' }"));
  const cloche = readFileSync('src/apps/trone/shell/Notifications.tsx', 'utf8');
  dit('la cloche dit « Déplacé par la cliente, à confirmer », plus « Acompte en attente » pour un déplacement', true,
    cloche.includes('Déplacé par la cliente, à confirmer · ${who}') && cloche.includes('Pris sur Ma Couronne, à confirmer · ${who}'));
}

console.log(ko === 0 ? `\nAujourd’hui tient : ${n} contrôles.` : `\n${ko} contrôle(s) sur ${n} en échec.`);
if (ko > 0) process.exit(1);
