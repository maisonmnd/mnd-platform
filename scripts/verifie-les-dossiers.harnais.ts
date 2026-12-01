/* LES DOSSIERS DE LA MAISON, ÉPROUVÉS : 1er décembre 2026 (« La prochaine
   action », lot 3). `node scripts/verifie-les-dossiers.mjs` (et `--prouve`).

   Chaque étape déduite des objets liés (visio, devis, rendez-vous), plusieurs
   dossiers pour une même cliente, le dossier virtuel d'une consultation et la
   ligne qu'il reçoit au premier geste, l'offre et les délais, le rattachement
   ambigu (jamais de fusion), l'enfant (MND Kids), les anciennes demandes du
   site, les actions (aucune quand c'est à elle d'agir ou que tout est posé),
   les gestes écrits ; puis la lettre des écrans. Les clientes sont des
   initiales et des numéros factices. */
import { readFileSync } from 'node:fs';
import {
  BESOIN_EN_MOTS, DEBUT_DES_DOSSIERS, actionsDesDossiers, cheminDuDossier, dossiersDe, dossiersOuvertsDe, filtreLesDossiers,
  groupeDuDossier, idDuDossierDeLaConsultation, ligneDuDossierVirtuel, ligneOuverteALaMain, offreDeLaConsultation,
  jourCourt, pastilleDesDemandes, patchDeCloture, patchDePrise, patchDeRattachement, patchDeReouverture, patchDeSuite, relanceDuDossier,
  trouveLeDossier, type ConsultationLue, type DemandeLue, type Dossier, type SourcesDesDossiers,
} from '../src/shared/dossiers-pur';
import { VERS, finDeJournee, offreDeLaDemande } from '../src/shared/prochaine-action-pur';
import { BESOINS, ditLeBesoin, genreEnBase, type Demande } from '../src/shared/demandes';
import { boitesDeLaMaison } from '../src/shared/boite-unique-pur';

let ko = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const a = JSON.stringify(attendu); const o = JSON.stringify(obtenu);
  if (a === o) console.log(`OK    ${nom}`);
  else { ko++; console.log(`ECHEC ${nom}\n       obtenu  ${o}\n       attendu ${a}`); }
};
const sansCommentaires = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/* Lundi 1er décembre 2026, 11:00 à Cotonou. */
const M = Date.parse('2026-12-01T10:00:00Z');
const H = 3_600_000;
const J = 86_400_000;
const il = (h: number) => new Date(M - h * H).toISOString();
const dans = (h: number) => new Date(M + h * H).toISOString();
const jour = (decalageJours: number) => new Date(M + 3_600_000 + decalageJours * J).toISOString().slice(0, 10);

const ligne = (o: Partial<Demande> & { id: string }): DemandeLue => ({
  genre: 'rdv', createdAt: il(2), branchId: 'b', prenom: 'A.', telephone: '+2290197000011', besoin: 'entretien',
  source: 'site', consentementLe: il(2), statut: 'nouvelle', ...o,
} as DemandeLue);
const cons = (o: Partial<ConsultationLue> & { id: string }): ConsultationLue => ({
  createdAt: il(3), status: 'nouvelle', modalite: 'auto', parcours: 'sos', client: { name: 'B. K.', phone: '0197000022', city: '' },
  answers: {}, besoins: [], ...o,
});
const S = (o: Partial<SourcesDesDossiers>): SourcesDesDossiers => ({
  demandes: [], consultations: [], visios: [], devis: [], rdvs: [], clients: [], familles: [], maintenant: M, ...o,
});
const un = (o: Partial<SourcesDesDossiers>): Dossier => dossiersDe(S(o))[0];
const resume = (o: Record<string, unknown> = {}) => ({ niveau: 'essentielle', longueur: 'mi-longue', par: 'Brice K.', le: il(20), ...o });
const vue = (d: Dossier) => [d.etape, d.qui ?? null, d.aFaire ?? null, actionsDesDossiers([d], M).length];

/* ── 1. Ce qui vient d'arriver ── */
const neuve = un({ demandes: [ligne({ id: 'q1', besoin: 'reparation', createdAt: il(1) })] });
dit('une demande du site sans rendez-vous : reçue, « Lire sa demande », pour la fin de la journée (20 h 30 à Cotonou), « Ouvrir la demande »',
  ['recue', 'Lire sa demande', '2026-12-01T19:30:00.000Z', 'Ouvrir la demande', '/demandes?d=q1', 1],
  [neuve.etape, neuve.aFaire, neuve.echeance, neuve.geste?.libelle, neuve.geste?.vers, actionsDesDossiers([neuve], M).length]);
const tardive = un({ demandes: [ligne({ id: 'q2', createdAt: '2026-12-01T20:10:00Z' })] });
dit('… arrivée après la fermeture : elle se traite le lendemain', '2026-12-02T19:30:00.000Z', tardive.echeance);
dit('… sans fiche, elle se dit par son nom entier (le prénom, puis le nom de sa case)', 'Awa Dossou',
  un({ demandes: [ligne({ id: 'q2b', prenom: 'Awa', nom: 'Dossou', telephone: '0196000001' })] }).nom);
dit('… le délai d’une nouvelle demande est celui du socle (`finDeJournee`)', finDeJournee(il(1)), neuve.echeance);

const virtuel = dossiersDe(S({ consultations: [cons({ id: 'c1', answers: { envies: [{ id: 'volume', nom: 'Volume' }], fiche: [['Ce qui ne va pas', 'Elles s’affinent au sommet']] }, couronne: { locks: 186, longueur: 'mi-longues', nees: 'maison', pour: 'moi' } })] }));
dit('une consultation sans ligne : UN dossier virtuel, d’identifiant stable, offre Réparer (l’envie Volume), titre « Volume », source consultation',
  [1, 'dem-cons-c1', true, 'reparer', 'Volume', 'consultation', 'recue'],
  [virtuel.length, virtuel[0].id, virtuel[0].virtuel, virtuel[0].offre, virtuel[0].titre, virtuel[0].source, virtuel[0].etape]);
dit('… ses réponses, en mots (pour qui, ses locks, ses envies, sa fiche, sa couronne)',
  [['Pour qui', 'Elle-même'], ['Ses locks', 'Faites à la Maison'], ['Ses envies', 'Volume'], ['Ce qui ne va pas', 'Elles s’affinent au sommet'], ['Sa couronne', '186 locks · mi-longues']],
  virtuel[0].reponses);
dit('… et ce qui manque pour décider, précisément (Réparer, le volume : depuis quand)', ['depuis quand la zone s’affine'], virtuel[0].manque);

/* ── 2. La visio ── */
const avecVisio = (statut: string, debut: string, r: Record<string, unknown> | null = null) => un({
  consultations: [cons({ id: 'c2', visio: { id: 'v2', debut } })],
  visios: [{ id: 'v2', consultationId: 'c2', debut, statut, resume: r as never, nom: 'B. K.', telephone: '0197000022' }],
});
const planifiee = avecVisio('réservée', dans(30));
dit('visio réservée à venir : Visio planifiée, rien à faire (personne n’agit)', ['visio-planifiee', null, null, 0], vue(planifiee));
const passee = avecVisio('réservée', il(26));
dit('visio réservée, passée, sans résumé : À vérifier, « Noter la visio », pour la fin de son jour', ['a-verifier', null, 'Noter la visio', 1], vue(passee));
dit('… son échéance et son bouton', [finDeJournee(il(26)), 'Noter la visio', true], [passee.echeance, passee.geste?.libelle, passee.visio?.aNoter]);
dit('visio tenue sans résumé : à noter aussi', ['a-verifier', 'Noter la visio'], [avecVisio('tenue', il(5)).etape, avecVisio('tenue', il(5)).aFaire]);
const tenue = avecVisio('tenue', il(20), resume());
dit('visio tenue avec un résumé : Devis à préparer, 48 h après la visio, la promesse dite',
  ['devis-a-preparer', 'Préparer le devis', new Date(M - 20 * H + 48 * H).toISOString(), true, 'Son devis, promis sous 48 h'],
  [tenue.etape, tenue.aFaire, tenue.echeance, /devis sous 48 heures/.test(tenue.promis ?? ''), tenue.attend]);
dit('… le bouton mène au devis neuf de la demande (fiche connue), sinon à la demande', VERS.demande('dem-cons-c2'), tenue.geste?.vers);
const rituel = avecVisio('tenue', il(20), resume({ rituel: { besoin: 'entretien', serviceIds: ['s-ent', 's-soin'], noms: ['Entretien', 'Soin'] } }));
dit('visio tenue, le résumé propose un rituel sans devis : Séance à planifier, ses prestations', ['seance-a-planifier', ['s-ent', 's-soin'], 'Planifier la séance'], [rituel.etape, rituel.serviceIds, rituel.aFaire]);
const privee = avecVisio('tenue', il(20), resume({ privee: true, suite: 'privee' }));
dit('visio tenue, la consultation privée proposée : Séance à planifier', ['seance-a-planifier', 'Sa consultation privée'], [privee.etape, privee.attend]);
dit('… une visio réservée, passée, mais son résumé écrit, vaut tenue', 'devis-a-preparer', avecVisio('réservée', il(20), resume()).etape);
const manquee = avecVisio('manquée', il(30));
dit('visio manquée : Visio à planifier, « Proposer une visio »', ['visio-a-planifier', null, 'Proposer une visio', 1], vue(manquee));
const proposee = (heures: number) => un({
  demandes: [ligne({ id: 'dem-cons-c2', consultationId: 'c2', neeAuTrone: { de: 'consultation', le: il(40) }, statut: 'traitee', journal: [{ le: il(heures), quoi: 'Visio proposée sur WhatsApp', geste: 'visio-proposee' }] })],
  consultations: [cons({ id: 'c2', visio: { id: 'v2', debut: il(120) } })],
  visios: [{ id: 'v2', consultationId: 'c2', debut: il(120), statut: 'manquée' }],
});
dit('… proposée sur WhatsApp hier : c’est à elle, aucune action ; sans réservation trois jours après : « Relancer »',
  [['visio-a-planifier', 'cliente', null, 0], ['visio-a-planifier', 'maison', 'Relancer', 1]], [vue(proposee(24)), vue(proposee(80))]);

/* ── 3. Le devis ── */
const avecDevis = (status: string, o: Record<string, unknown> = {}, journal: Demande['journal'] = []) => un({
  demandes: [ligne({ id: 'q3', besoin: 'reparation', clientId: 'cl3', statut: 'convertie', devisId: 'f3', journal })],
  clients: [{ id: 'cl3', name: 'C. D.', phone: '+2290197000033' }],
  devis: [{ id: 'f3', kind: 'devis', number: 'D-12', date: jour(-6), status, clientId: 'cl3', ...o }],
});
const brouillon = avecDevis('brouillon');
dit('devis en brouillon : Devis à préparer ; le bouton rouvre CE devis', ['devis-a-preparer', 'Préparer le devis', VERS.devis('f3')], [brouillon.etape, brouillon.aFaire, brouillon.geste?.vers]);
dit('devis « à valider » par la Maison : à préparer ; par elle : envoyé', ['devis-a-preparer', 'devis-envoye'], [avecDevis('à valider', { aValiderPar: 'maison' }).etape, avecDevis('à valider', { aValiderPar: 'cliente', remisLe: il(10) }).etape]);
const envoyeHier = avecDevis('envoyée', { remisLe: il(24) });
dit('devis envoyé hier : Devis envoyé, c’est à elle (aucune action), relance dans trois jours', ['devis-envoye', null, null, 0, new Date(M - 24 * H + 3 * J).toISOString()], [...vue(envoyeHier), envoyeHier.echeance]);
const envoyeIlYA5 = avecDevis('envoyée', { remisLe: il(5 * 24) });
dit('devis envoyé il y a cinq jours : « Relancer le devis », en retard, vers sa conversation',
  [['devis-envoye', 'maison', 'Relancer', 1], 'Relancer le devis', 'Envoyé il y a 5 jours, sans réponse', VERS.conversation('2290197000011')],
  [vue(envoyeIlYA5), envoyeIlYA5.geste?.quoi, envoyeIlYA5.geste?.detail, envoyeIlYA5.geste?.vers]);
dit('… une relance posée hier SUR LE DEVIS (lot 4a, `marqueLaRelance`) repart pour trois jours : plus d’action', 0,
  actionsDesDossiers([avecDevis('envoyée', { remisLe: il(5 * 24), relanceDuDevis: { le: il(24), par: 'Awa D.' } })], M).length);
dit('… la règle est celle du lot 4a (`relanceDuDevisDue`) : la version partie compte, la relance aussi',
  [[new Date(M - 30 * H + 3 * J).toISOString(), false], [new Date(M - 80 * H + 3 * J).toISOString(), true], [new Date(M - 10 * H + 3 * J).toISOString(), false]],
  [relanceDuDossier({ id: 'x', kind: 'devis', date: jour(-9), status: 'envoyée', envoye: { le: il(30) } }, M),
    relanceDuDossier({ id: 'x', kind: 'devis', date: jour(-9), status: 'envoyée', envoye: { le: il(80) } }, M),
    relanceDuDossier({ id: 'x', kind: 'devis', date: jour(-9), status: 'envoyée', envoye: { le: il(80) }, relanceDuDevis: { le: il(10) } }, M)]
    .map((r) => [r.echeance, r.due]));
dit('… la date dite est celle de la version partie (pas celle du devis)', 'Devis D-12 envoyé le lun. 30 nov.', avecDevis('envoyée', { envoye: { le: il(30) } }).promis);
dit('… le jour court, à Cotonou', 'lun. 30 nov.', jourCourt('2026-11-30'));
const accepte = avecDevis('acceptée');
dit('devis accepté : Séance à planifier, vers un rendez-vous neuf pour sa fiche et cette demande',
  ['seance-a-planifier', VERS.nouveauRendezVous('cl3', undefined, 'q3')], [accepte.etape, accepte.geste?.vers]);
const refuse = avecDevis('refusée', { refus: { le: il(5), par: 'Brice', raison: 'trop cher pour l’instant' } });
dit('devis refusé (lot 4a) : À vérifier, et ce qui lui a été dit le refus, sa raison', ['a-verifier', 'Choisir la suite', true, 'trop cher pour l’instant'],
  [refuse.etape, refuse.aFaire, /refusé le .* par Brice · trop cher/.test(refuse.promis ?? ''), refuse.geste?.detail]);
const parLeDossier = un({
  demandes: [ligne({ id: 'q3b', besoin: 'reparation', clientId: 'cl3', statut: 'convertie' })],
  clients: [{ id: 'cl3', name: 'C. D.', phone: '+2290197000033' }],
  devis: [{ id: 'f3b', kind: 'devis', date: jour(-1), status: 'brouillon', clientId: 'cl3', dossierId: 'q3b' }],
});
dit('un devis né de la demande (`Invoice.dossierId`, lot 4a) s’y rattache sans rien écrire sur la ligne', ['f3b', 'devis-a-preparer'], [parLeDossier.liens.devisId, parLeDossier.etape]);

/* ── 4. Les rendez-vous ── */
const avecRdv = (status: string, date: string, o: Partial<Demande> = {}, rdv: Record<string, unknown> = {}) => un({
  demandes: [ligne({ id: 'q4', apptId: 'r4', clientId: 'cl4', statut: 'convertie', createdAt: il(30), ...o })],
  clients: [{ id: 'cl4', name: 'E. F.', phone: '+2290197000011' }],
  rdvs: [{ id: 'r4', clientId: 'cl4', date, time: '10:00', status, serviceIds: ['s-ent'], ...rdv }],
});
const confirme = avecRdv('confirmé', jour(2));
dit('réservation confirmée à venir : Rendez-vous confirmé, ne réclame rien (C07)', ['rdv-confirme', null, null, 0], vue(confirme));
dit('… elle attend sa séance', true, /^Sa séance, /.test(confirme.attend));
const tenueDePlace = avecRdv('en attente', jour(1));
dit('place tenue en ligne (« Je confirme » attendu) : c’est à elle, pastille « Place tenue », groupe « On attend sa réponse »',
  ['rdv-confirme', 'cliente', 'Place tenue', 'cliente', 0], [tenueDePlace.etape, tenueDePlace.qui, tenueDePlace.pastille, groupeDuDossier(tenueDePlace), actionsDesDossiers([tenueDePlace], M).length]);
const faite = avecRdv('honoré', jour(-1));
dit('réservation simple honorée : Close d’elle-même après la séance', ['close', 'Séance faite', true, 0], [faite.etape, faite.cloture?.dit, faite.cloture?.seule, actionsDesDossiers([faite], M).length]);
dit('réservation annulée pour de bon : close', 'close', avecRdv('annulé', jour(-2)).etape);
const aReprog = avecRdv('annulé', jour(-2), {}, { aReprogrammerDepuis: il(10) });
dit('place libérée à reprogrammer : Séance à planifier, « À reprogrammer », l’action reste celle du rendez-vous (lot 1)', ['seance-a-planifier', 'À reprogrammer', 0], [aReprog.etape, aReprog.pastille, actionsDesDossiers([aReprog], M).length]);
const projet = (joursApres: number) => un({
  maintenant: M,
  demandes: [ligne({ id: 'q5', besoin: 'reparation', clientId: 'cl5', statut: 'convertie', devisId: 'f5' })],
  clients: [{ id: 'cl5', name: 'G. H.', phone: '+2290197000055' }],
  devis: [{ id: 'f5', kind: 'devis', date: jour(-20), status: 'acceptée', clientId: 'cl5' }],
  rdvs: [{ id: 'r5', clientId: 'cl5', date: jour(-joursApres), time: '09:00', status: 'honoré', devisId: 'f5' }],
});
dit('une réparation (devis) dont la séance est faite : Suivi, « Faire le suivi » ; close à J+7', [['suivi', null, 'Prendre de ses nouvelles', 1], 'close', 'Suivi passé'],
  [vue(projet(2)), projet(9).etape, projet(9).cloture?.dit]);
dit('… le rendez-vous lié par son devis est dans la demande', ['r5'], projet(2).liens.rdvIds);

/* ── 5. La consultation privée ── */
const privees = S({
  demandes: [ligne({ id: 'dem-privee-c6', consultationId: 'c6', besoin: 'reparation', genre: 'rdv' })],
  consultations: [cons({ id: 'c6' })],
  rdvs: [{ id: 'rdv-privee-c6', clientId: 'cl6', date: jour(-1), time: '08:30', status: 'honoré' }],
  clients: [{ id: 'cl6', name: 'I. J.', phone: '+2290197000011' }],
});
const ds6 = dossiersDe(privees);
dit('la privée réglée (sa ligne `dem-privee-` porte la consultation) : un seul dossier, pas de virtuel en plus', [1, 'dem-privee-c6'], [ds6.length, ds6[0].id]);
dit('… la privée faite : Devis à préparer (le devis ferme), 48 h', ['devis-a-preparer', 'Préparer le devis'], [ds6[0].etape, ds6[0].aFaire]);
dit('… l’adresse de la consultation mène à cette ligne', 'dem-privee-c6', trouveLeDossier(ds6, idDuDossierDeLaConsultation('c6'))?.id);

/* ── 6. Le dossier virtuel reçoit sa ligne ── */
const v7 = dossiersDe(S({ consultations: [cons({ id: 'c7', branchId: 'b' })] }))[0];
const l7 = ligneDuDossierVirtuel(v7, { consultation: cons({ id: 'c7', branchId: 'b' }), branchId: 'b', maintenantIso: new Date(M).toISOString(), par: 'Awa D.' });
dit('le premier geste écrit la ligne SOUS LE MÊME identifiant, genre `prospect` (genreEnBase), consultation liée, née au Trône, statut « traitée »',
  ['dem-cons-c7', 'prospect', 'prospect', 'c7', 'consultation', 'traitee', '+2290197000022', 'reparation'],
  [l7.id, l7.genre, genreEnBase(l7), l7.consultationId, l7.neeAuTrone?.de, l7.statut, l7.telephone, l7.besoin]);
const apres7 = dossiersDe(S({ demandes: [{ ...l7, ...patchDePrise(l7, 'Awa D.', new Date(M).toISOString()) }], consultations: [cons({ id: 'c7', branchId: 'b' })] }));
dit('… la ligne posée, toujours un seul dossier, même adresse, plus virtuel, et la prise se lit', [1, 'dem-cons-c7', false, 'Awa D.'],
  [apres7.length, apres7[0].id, !!apres7[0].virtuel, apres7[0].responsable]);
dit('… une ligne née au Trône ne fait pas de bulle dans les Conversations', 0,
  boitesDeLaMaison({ fils: [], clientes: [], demandes: [l7 as Demande], maintenant: M, branchId: 'b' }).length);
dit('… une demande du site, elle, en fait une', 1,
  boitesDeLaMaison({ fils: [], clientes: [], demandes: [ligne({ id: 'q-site' }) as Demande], maintenant: M, branchId: 'b' }).length);
const visioSeule = dossiersDe(S({ visios: [{ id: 'v8', consultationId: null, debut: dans(5), statut: 'réservée', nom: 'K. L.', telephone: '0197000088' }] }));
dit('une visio réservée sans consultation : son dossier virtuel', ['dem-visio-v8', 'visio-planifiee', 'visio'], [visioSeule[0]?.id, visioSeule[0]?.etape, visioSeule[0]?.source]);

/* ── 7. L'offre ── */
dit('l’offre : la page du site (Soins arrive en « entretien »), la famille de la réservation, le besoin',
  ['soins', 'couleur', 'kids', 'creer'],
  [offreDeLaDemande({ besoin: 'entretien', page: '/soins-locks/' }), offreDeLaDemande({ besoin: 'entretien', famille: 'couleur' }), offreDeLaDemande({ besoin: 'enfant' }), offreDeLaDemande({ besoin: 'creation' })]);
dit('l’offre d’une consultation : celle transmise, l’enfant, ses envies, ses familles d’avant, son parcours',
  ['couleur', 'kids', 'reparer', 'entretenir', 'creer'],
  [offreDeLaConsultation(cons({ id: 'x', offre: 'couleur' })), offreDeLaConsultation(cons({ id: 'x', couronne: { pour: 'enfant' }, answers: { envies: [{ id: 'volume' }] } })),
    offreDeLaConsultation(cons({ id: 'x', answers: { familles: ['structure', 'finition'] } })), offreDeLaConsultation(cons({ id: 'x', parcours: 'creation', answers: { familles: ['finition'] } })),
    offreDeLaConsultation(cons({ id: 'x', parcours: 'creation' }))]);
dit('les mots du besoin sont ceux de `ditLeBesoin`', BESOINS.map(ditLeBesoin), BESOINS.map((b) => BESOIN_EN_MOTS[b]));
const sansLocks = un({ demandes: [ligne({ id: 'q9', besoin: 'entretien', statut: 'rappelee' })] });
dit('À vérifier dit précisément ce qui manque : son nombre de locks', ['a-verifier', ['son nombre de locks']], [sansLocks.etape, sansLocks.manque]);

/* ── 8. Le rattachement ── */
const fiches = [{ id: 'f1', name: 'Awa Dossou', phone: '+229 01 97 00 00 11' }];
dit('le même numéro, écrit autrement : la fiche, reconnue', ['f1', 'Awa Dossou'], [un({ demandes: [ligne({ id: 'q10', telephone: '0197000011' })], clients: fiches }).clientId, un({ demandes: [ligne({ id: 'q10', telephone: '97000011' })], clients: fiches }).nom]);
const deux = un({ demandes: [ligne({ id: 'q11', prenom: 'Awa', nom: 'Dossou' })], clients: [...fiches, { id: 'f2', name: 'Mariam S.', phone: '+2290197000011' }] });
dit('deux fiches sur ce numéro : À vérifier, les deux candidates, « Vérifier sa fiche », ce qui manque le dit ; aucune fiche n’est choisie',
  ['a-verifier', ['f1', 'f2'], 'Vérifier sa fiche', true, null],
  [deux.etape, (deux.candidats ?? []).map((c) => c.id), deux.aFaire, (deux.manque ?? []).includes('à quelle fiche elle correspond'), deux.clientId ?? null]);
const wa = un({ demandes: [ligne({ id: 'q12', source: 'whatsapp', prenom: 'Mariam' })], clients: [...fiches, { id: 'f2', name: 'Mariam S.', phone: '+2290197000011' }] });
dit('sur WhatsApp, le prénom départage deux fiches du même numéro', 'f2', wa.clientId);
const homonyme = un({ consultations: [cons({ id: 'c13', client: { name: 'Awa Dossou', phone: '', city: '' } })], clients: [{ id: 'f3', name: 'Awa Dossou' }] });
dit('un homonyme sans numéro : À vérifier, dit tel quel, jamais pris pour elle', ['a-verifier', 'même nom, sans numéro', null], [homonyme.etape, homonyme.candidats?.[0]?.pourquoi, homonyme.clientId ?? null]);
const autreNumero = un({ consultations: [cons({ id: 'c14', client: { name: 'Awa Dossou', phone: '0196000099', city: '' } })], clients: fiches });
dit('un homonyme qui porte un autre numéro : montré aussi', 'même nom, un autre numéro', autreNumero.candidats?.[0]?.pourquoi);
const ditParLEquipe = un({ demandes: [{ ...ligne({ id: 'q15', prenom: 'Awa' }), ...patchDeRattachement(ligne({ id: 'q15' }), { id: 'f2', name: 'Mariam S.' }, new Date(M).toISOString(), 'Awa D.') }], clients: [...fiches, { id: 'f2', name: 'Mariam S.', phone: '+2290197000011' }] });
dit('« C’est elle » : la fiche dite l’emporte, la demande du site devient « convertie »', ['f2', 'convertie'], [ditParLEquipe.clientId, patchDeRattachement(ligne({ id: 'q15' }), { id: 'f2', name: 'M.' }, il(0)).statut]);
const prospect = un({ consultations: [cons({ id: 'c16' })], clients: [{ id: 'prospect-c16', name: 'B. K.', phone: '' }] });
dit('la fiche Prospect née pour cette consultation la rattache', 'prospect-c16', prospect.clientId);

/* ── 9. MND Kids ── */
const foyer = { clients: [
  { id: 'p1', name: 'Parent M.', phone: '+2290197000044', familyId: 'fam1' },
  { id: 'e1', name: 'Enfant D.', phone: '+2290197000044', familyId: 'fam1', birthday: '2019-05-01' },
  { id: 's1', name: 'Sœur M.', phone: '+2290197000044', familyId: 'fam1', birthday: '1990-01-01' },
], familles: [{ id: 'fam1', payerClientId: 'p1' }] };
const kidsRdv = un({ ...foyer, demandes: [ligne({ id: 'q17', besoin: 'enfant', apptId: 'r17', statut: 'convertie' })], rdvs: [{ id: 'r17', clientId: 'e1', date: jour(1), time: '10:00', status: 'confirmé' }] });
dit('l’enfant au rendez-vous : le dossier va au parent qui règle, l’enfant est dit', ['p1', 'Parent M.', 'Enfant D.', 'kids'], [kidsRdv.clientId, kidsRdv.nom, kidsRdv.pour, kidsRdv.offre]);
dit('… l’action et la liste disent l’enfant', 'Enfant D.', actionsDesDossiers([{ ...kidsRdv, qui: 'maison', geste: { quoi: 'x', libelle: 'x', vers: '/' } }], M)[0]?.nom);
const kidsNumero = un({ clients: foyer.clients.slice(0, 2), familles: foyer.familles, demandes: [ligne({ id: 'q18', besoin: 'enfant', telephone: '0197000044' })] });
dit('le numéro du parent et de son enfant : une seule tête, le parent', ['p1', 'Enfant D.', null], [kidsNumero.clientId, kidsNumero.pour, kidsNumero.candidats ?? null]);
const soeur = un({ ...foyer, demandes: [ligne({ id: 'q19', telephone: '0197000044' })] });
dit('une sœur adulte du foyer sur le même numéro reste une tête à part : à vérifier', ['a-verifier', 2], [soeur.etape, soeur.candidats?.length ?? 0]);

/* ── 10. Les anciennes demandes du site ── */
const ancienne = (o: Partial<Demande>, rdv?: Record<string, unknown>) => un({
  demandes: [ligne({ id: 'qa', createdAt: '2026-11-22T09:00:00Z', ...o })],
  clients: [{ id: 'cla', name: 'A. A.', phone: '+2290197000011' }],
  rdvs: rdv ? [{ id: 'ra', clientId: 'cla', time: '10:00', serviceIds: [], ...rdv } as never] : [],
});
dit('anciennes demandes : convertie + rendez-vous à venir → Rendez-vous confirmé ; honoré → Close ; écartée, traitée, archivée, convertie sans rendez-vous → Close ; rappelée → À vérifier',
  ['rdv-confirme', 'close', 'close', 'close', 'close', 'close', 'a-verifier'],
  [ancienne({ statut: 'convertie', apptId: 'ra' }, { date: jour(3), status: 'confirmé' }).etape,
    ancienne({ statut: 'convertie', apptId: 'ra' }, { date: jour(-5), status: 'honoré' }).etape,
    ancienne({ statut: 'ecartee' }).etape, ancienne({ statut: 'traitee' }).etape, ancienne({ archiveeLe: il(100) }).etape,
    ancienne({ statut: 'convertie' }).etape, ancienne({ statut: 'rappelee' }).etape]);
dit('… une demande d’après les dossiers, rattachée à sa fiche (« En faire une cliente ») sans rendez-vous, reste à traiter', 'recue',
  un({ demandes: [ligne({ id: 'qn', statut: 'convertie', clientId: 'cla', createdAt: il(3) })], clients: [{ id: 'cla', name: 'A. A.', phone: '+2290197000011' }] }).etape);
dit('… et ce qu’elles disent de leur clôture', ['Écartée', 'Traitée', 'Rangée', 'Devenue cliente'],
  [ancienne({ statut: 'ecartee' }).cloture?.dit, ancienne({ statut: 'traitee' }).cloture?.dit, ancienne({ archiveeLe: il(100) }).cloture?.dit, ancienne({ statut: 'convertie' }).cloture?.dit]);

/* ── 11. C09 : la Retouche réservée se relit ── */
const retouche = (o: Partial<Demande>) => un({
  demandes: [ligne({ id: 'qr', besoin: 'reparation', apptId: 'rr', clientId: 'clr', statut: 'convertie', serviceIds: ['s-ret'], ...o })],
  clients: [{ id: 'clr', name: 'H. D.', phone: '+2290197000011' }],
  rdvs: [{ id: 'rr', clientId: 'clr', date: jour(2), time: '10:00', status: 'confirmé', serviceIds: ['s-ret'] }],
  nomDuSoin: (id) => (id === 's-ret' ? 'La Retouche' : undefined),
});
const aRelire = retouche({ createdAt: il(3) });
dit('une Retouche réservée sur le site : Rendez-vous confirmé, mais « Relire ses réponses » (la Maison), pour la journée',
  ['rdv-confirme', 'maison', 'Relire ses réponses', 1, 'Ouvrir la demande'], [aRelire.etape, aRelire.qui, aRelire.aFaire, actionsDesDossiers([aRelire], M).length, aRelire.geste?.libelle]);
dit('… relue : rien à faire ; arrivée avant les dossiers : pas remise à relire', [0, 0], [actionsDesDossiers([retouche({ createdAt: il(3), relueLe: il(1) })], M).length, actionsDesDossiers([retouche({ createdAt: '2026-11-28T09:00:00Z' })], M).length]);
dit('… le jour où les dossiers naissent', '2026-12-01T00:00:00+01:00', DEBUT_DES_DOSSIERS);

/* ── 12. L'étape choisie, quand rien ne la déduit ── */
const base = ligne({ id: 'qs', besoin: 'reparation', mot: 'Quelques locks à reprendre' });
const choisieVisio = un({ demandes: [{ ...base, ...patchDeSuite(base, 'visio', il(1), 'Awa D.') }] });
dit('suite choisie « Visio » : Visio à planifier, « Proposer une visio »', ['visio-a-planifier', 'Proposer une visio'], [choisieVisio.etape, choisieVisio.aFaire]);
const choisieRetouche = un({ demandes: [{ ...base, clientId: 'cls', ...patchDeSuite(base, 'retouche', il(1), 'Awa D.', ['s-ret']) }], clients: [{ id: 'cls', name: 'S. S.', phone: '+2290197000011' }] });
dit('suite choisie « Retouche » : Séance à planifier, la Retouche préparée', ['seance-a-planifier', VERS.nouveauRendezVous('cls', ['s-ret'], 'qs')], [choisieRetouche.etape, choisieRetouche.geste?.vers]);
const objetsGagnent = un({
  demandes: [{ ...base, consultationId: 'cs', ...patchDeSuite(base, 'visio', il(10)) }],
  consultations: [cons({ id: 'cs', visio: { id: 'vs', debut: dans(20) } })],
  visios: [{ id: 'vs', consultationId: 'cs', debut: dans(20), statut: 'réservée' }],
});
dit('… mais les objets l’emportent : la visio réservée fait « Visio planifiée »', 'visio-planifiee', objetsGagnent.etape);

/* ── 13. Les gestes écrits ── */
const close = patchDeCloture(ligne({ id: 'qc' }), 'essai', il(0), 'Awa D.');
dit('clore « Essai » : close, le statut d’avant gardé, la demande du site « écartée »', ['essai', 'nouvelle', 'ecartee'], [close.close?.raison, close.close?.statutAvant, close.statut]);
dit('… « Tout est fait » : traitée ; une ligne née au Trône garde son statut', ['traitee', 'traitee'],
  [patchDeCloture(ligne({ id: 'qc' }), 'fait', il(0)).statut, patchDeCloture({ statut: 'traitee', neeAuTrone: { de: 'main', le: il(1) } }, 'essai', il(0)).statut]);
const closeDossier = un({ demandes: [{ ...ligne({ id: 'qc' }), ...close }] });
dit('… le dossier se lit Close, « Essai », sans action', ['close', 'Essai', 0], [closeDossier.etape, closeDossier.cloture?.dit, actionsDesDossiers([closeDossier], M).length]);
const rouverte = { ...ligne({ id: 'qc' }), ...close };
dit('rouvrir : la clôture s’efface, le statut d’avant revient', [undefined, 'nouvelle'].map(String), [String(patchDeReouverture(rouverte, il(0)).close), String(patchDeReouverture(rouverte, il(0)).statut)]);
const confiee = patchDePrise(ligne({ id: 'qp' }), 'Teckle', il(0), 'Yéman');
dit('« Confier à » : la prise dit qui, et qui l’a confiée ; « Je m’en occupe » : prise par soi',
  ['Teckle', 'Yéman', 'Confiée à Teckle', 'Prise par Awa D.'],
  [confiee.responsable?.nom, confiee.responsable?.par, confiee.journal?.[0]?.quoi, patchDePrise(ligne({ id: 'qp' }), 'Awa D.', il(0), 'Awa D.').journal?.[0]?.quoi]);
const main = ligneOuverteALaMain({ id: 'dem-main-x', fiche: { id: 'cm', name: 'Mireille Adjovi', phone: '0197000077' }, branchId: 'b', offre: 'soins', titre: 'Cuir chevelu', note: 'Elle revient en janvier', maintenantIso: new Date(M).toISOString(), par: 'Awa D.' });
const dMain = un({ demandes: [main], clients: [{ id: 'cm', name: 'Mireille Adjovi', phone: '0197000077' }] });
dit('une demande ouverte à la main : sa fiche, son offre, son titre, sa note, prise par qui l’ouvre, source Trône, pas de bulle',
  ['cm', 'soins', 'Cuir chevelu', 'Awa D.', 'trone', 'prospect', 2, 0],
  [dMain.clientId, dMain.offre, dMain.titre, dMain.responsable, dMain.source, genreEnBase(main), main.journal?.length, boitesDeLaMaison({ fils: [], clientes: [], demandes: [main as Demande], maintenant: M, branchId: 'b' }).length]);

/* ── 14. Plusieurs dossiers pour une même cliente, et les actions ── */
const meme = S({
  demandes: [
    ligne({ id: 'm1', clientId: 'cx', statut: 'convertie', apptId: 'rx', createdAt: il(30) }),
    ligne({ id: 'm2', clientId: 'cx', statut: 'convertie', besoin: 'reparation', devisId: 'fx', responsable: { nom: 'Awa D.', le: il(5) } }),
    ligne({ id: 'm3', clientId: 'cx', statut: 'convertie', besoin: 'reparation', devisId: 'fy' }),
  ],
  clients: [{ id: 'cx', name: 'F. T.', phone: '+2290197000011' }],
  rdvs: [{ id: 'rx', clientId: 'cx', date: jour(0), time: '14:00', status: 'confirmé' }],
  devis: [{ id: 'fx', kind: 'devis', date: jour(-1), status: 'brouillon', clientId: 'cx' }, { id: 'fy', kind: 'devis', date: jour(-1), status: 'envoyée', remisLe: il(20), clientId: 'cx' }],
});
const tous = dossiersDe(meme);
const ouverts = dossiersOuvertsDe(tous, 'cx', M);
dit('une cliente, trois dossiers : un entretien confirmé, une réparation qui attend son devis, une autre où c’est à elle — la Maison d’abord',
  [3, 'm2', 'devis-a-preparer'], [ouverts.length, ouverts[0].id, ouverts[0].etape]);
const actions = actionsDesDossiers(tous, M);
dit('une action par dossier où la Maison doit agir, aucune quand c’est à elle ni quand tout est posé', [['demande:m2']], [actions.map((a) => a.cle)]);
dit('… l’action porte la sorte, la cliente, l’offre, le verbe, la pastille, le responsable, l’échéance et le dossier',
  ['demande', 'cx', 'reparer', 'Préparer le devis', 'Devis à préparer', 'Awa D.', true, 'm2', VERS.devis('fx')],
  [actions[0].sorte, actions[0].clientId, actions[0].offre, actions[0].quoi, actions[0].etat, actions[0].responsable, !!actions[0].echeance, actions[0].dossierId, actions[0].geste.vers]);
dit('la pastille « Demandes » de la barre compte les mêmes', actions.length, pastilleDesDemandes(tous));

/* ── 15. Les filtres et la barre des étapes ── */
dit('les filtres : la Maison, elle, posé ; Vous ; À attribuer',
  [['m2'], ['m3'], ['m1'], ['m2'], []],
  [filtreLesDossiers(tous, { groupe: 'maison' }, 'Awa').map((d) => d.id), filtreLesDossiers(tous, { groupe: 'cliente' }, 'Awa').map((d) => d.id),
    filtreLesDossiers(tous, { groupe: 'confirme' }, 'Awa').map((d) => d.id), filtreLesDossiers(tous, { responsable: 'vous' }, 'awa').map((d) => d.id),
    filtreLesDossiers(tous, { responsable: 'a-attribuer' }, 'Awa').map((d) => d.id)]);
dit('la barre d’une réparation : reçue faite, visio faite, devis en cours, séance et suivi à venir',
  [['recue', 'fait'], ['visio', 'fait'], ['devis', 'en-cours'], ['seance', 'a-venir'], ['suivi', 'a-venir']],
  cheminDuDossier(tenue).map((p) => [p.cle, p.etat]));
dit('… celle d’une réservation : sans visio ni devis', ['recue', 'seance', 'suivi'], cheminDuDossier(confirme).map((p) => p.cle));
dit('… celle d’une consultation qui arrive : la visio et le devis à venir, la séance après son oui',
  [['recue', 'en-cours'], ['visio', 'a-venir'], ['devis', 'a-venir'], ['seance', 'a-venir', 'après son oui'], ['suivi', 'a-venir']],
  cheminDuDossier(virtuel[0]).map((p) => (p.cle === 'seance' ? [p.cle, p.etat, p.sous] : [p.cle, p.etat])));

/* ── 16. La lettre des écrans ── */
const lis = (f: string) => sansCommentaires(readFileSync(f, 'utf8'));
const ecran = lis('src/apps/trone/routes/clients/Demandes.tsx');
const css = readFileSync('src/apps/trone/routes/clients/demandes.css', 'utf8');
dit('l’écran déclare son contexte (Créer suit l’écran)', true, /useDeclareLeContexte\(d \? \{[\s\S]{0,200}dossierId: d\.id/.test(ecran));
dit('… ses trois filtres, ses colonnes et ses gestes', [true, true, true, true, true, true, true, true, true],
  ['aria-label="Offre"', 'aria-label="Étape"', 'aria-label="Responsable"', 'Où elle en est', 'Elle attend', 'Je m’en occupe', 'Confier à', 'Les règles d’orientation', 'Ce qui lui a été dit'].map((m) => ecran.includes(m)));
dit('… « En faire une cliente » reste exporté (les Conversations l’appellent)', true, /export const convertir = /.test(ecran));
dit('… pas d’obsidienne, pas d’émoji', [false, false], [/variant="obsidian"/.test(ecran), /\p{Extended_Pictographic}/u.test(ecran.replace(/[‹›«»’]/g, ''))]);
dit('… la feuille tient au téléphone (900 px) et garde des rayons de 2 à 4 px', [true, []],
  [/@media \(max-width: 900px\)/.test(css), [...css.matchAll(/border-radius:\s*(\d+)px/g)].map((m) => Number(m[1])).filter((r) => r < 2 || r > 4)]);
dit('« Sa demande » ailleurs : sous le fil, dans la fenêtre du rendez-vous, dans les Consultations', [true, true, true],
  [/<SaDemandeSousLeFil clientId=\{b\.clientId\} numero=\{b\.numero\} \/>/.test(lis('src/apps/trone/routes/clients/LesConversations.tsx')),
    /\{appt && <SaDemandeDuRdv apptId=\{appt\.id\} onOuvre=\{onClose\} \/>\}/.test(lis('src/apps/trone/routes/clients/_shared.tsx')),
    /<OuvrirLaDemande consultationId=\{o\.id\} \/>/.test(lis('src/apps/trone/routes/clients/Consultations.tsx'))]);
dit('la fiche Prospect d’une consultation : numéro au format de Meta, sans accents, rien pour une consultation déjà rattachée', [true, true, true],
  [/const digits = \(s: string\) => numeroWa\(s\);/.test(lis('src/apps/trone/shell/useReconcileClients.ts')),
    /if \(rattachees\.has\(o\.id\)\) continue;/.test(lis('src/apps/trone/shell/useReconcileClients.ts')),
    /const nameKey = sansAccents\(nm\);/.test(lis('src/apps/trone/shell/useReconcileClients.ts'))]);

console.log(ko === 0 ? '\nLes dossiers tiennent.' : `\n${ko} échec(s).`);
process.exitCode = ko === 0 ? 0 : 1;
