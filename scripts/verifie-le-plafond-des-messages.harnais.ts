/* UN PLAFOND DE MESSAGES PAR CLIENTE, ÉPROUVÉ : `node scripts/verifie-le-plafond-des-messages.mjs`
   (et `--prouve` pour planter les pannes une à une).

   3 décembre 2026, audit du Trône B11 (« construis » de Yéman). Pour un
   premier rendez-vous, une cliente pouvait recevoir neuf à onze messages en
   dix jours, dont trois le jour même ; rien ne les bornait. La règle : au plus
   UNE sollicitation par jour et TROIS par semaine, à un même numéro ; les
   services jamais bornés ; au-delà, repoussée au premier jour libre tant
   qu'elle garde son sens, sinon écartée, la raison dite. Les étoiles passent
   au lendemain par défaut. Et pour chaque modèle : lus, répondus, STOP.

   Quatre étages : I la règle pure (src/shared/peut-on-lui-ecrire-pur, les
   étoiles, la mesure des modèles) ; II les copies et les branchements ;
   III les VRAIES fonctions envois-partent, avis-google, rappels-j1 et
   fete-de-couronne contre une base, un Meta, un Deno et une horloge simulés :
   on compte ce qui part chez Meta, numéro par numéro ; IV la mesure des
   modèles. Les fiches, les prénoms et les numéros sont inventés pour le banc.
   Sortie ASCII : la console de Windows. */
import { readFileSync } from 'node:fs';
import {
  JOURS_DE_REPORT, JOURS_DE_REPORT_DE_PERLE, MARQUE_DU_REPORT, MARQUE_DU_SILENCE, NATURE_DES_ENVOIS, SOLLICITATIONS_PAR_JOUR, SOLLICITATIONS_PAR_SEMAINE,
  cleDeLaSollicitation, estAuPlafond, jourDuSalonDe, joursDeReport, ligneAuPlafond, momentDitDuPlafond, natureDuMessage, peutOnLuiEcrire,
  plafondAtteint, prochainJourLibre, sollicitationsRecues, type EnvoiDejaParti,
} from '../src/shared/peut-on-lui-ecrire-pur';
import { ETOILES_PAR_DEFAUT, departDesEtoiles, ditLeMomentDesEtoiles, reglagesDesEtoiles } from '../src/shared/etoiles-pur';
import { bilanDuPlafond, mesureDesModeles, partSur } from '../src/shared/mesure-des-modeles-pur';
import { motifEnClair } from '../src/shared/envois';
import { ecartsDesCopies } from './terminer-copie-serveur.mjs';
/* Les sources lues PAR LE PAQUET (le greffon du banc les sert en texte) : une
   panne plantée dans un fichier se voit aussi dans les branchements. */
import texteEP from '../supabase/functions/envois-partent/index.ts?texte';
import texteRJ from '../supabase/functions/rappels-j1/index.ts?texte';
import texteCR from '../supabase/functions/confirmation-rdv/index.ts?texte';
import texteAG from '../supabase/functions/avis-google/index.ts?texte';
import texteFC from '../supabase/functions/fete-de-couronne/index.ts?texte';
import texteWE from '../supabase/functions/whatsapp-envoi/index.ts?texte';
import texteMM from '../src/apps/trone/routes/clients/ModelesMeta.tsx?texte';
import texteMDM from '../src/apps/trone/routes/clients/MesureDesModeles.tsx?texte';
import textePA from '../src/apps/trone/routes/systeme/Parametres.tsx?texte';

let ko = 0;
let n = 0;
const ascii = (v: unknown): string =>
  (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${ascii(obtenu)} (attendu ${ascii(attendu)})`}`);
};
const racine = process.cwd();
const lisSurDisque = (rel: string): string => readFileSync(`${racine}/${rel}`, 'utf8');
const EP = 'supabase/functions/envois-partent/index.ts';
const RJ = 'supabase/functions/rappels-j1/index.ts';
const CR = 'supabase/functions/confirmation-rdv/index.ts';
const AG = 'supabase/functions/avis-google/index.ts';
const FC = 'supabase/functions/fete-de-couronne/index.ts';
const WE = 'supabase/functions/whatsapp-envoi/index.ts';
const MM = 'src/apps/trone/routes/clients/ModelesMeta.tsx';
const MDM = 'src/apps/trone/routes/clients/MesureDesModeles.tsx';
const PA = 'src/apps/trone/routes/systeme/Parametres.tsx';
const TEXTES: Record<string, string> = {
  [EP]: texteEP, [RJ]: texteRJ, [CR]: texteCR, [AG]: texteAG, [FC]: texteFC, [WE]: texteWE, [MM]: texteMM, [MDM]: texteMDM, [PA]: textePA,
};
const lis = (rel: string): string => (TEXTES[rel] ?? lisSurDisque(rel)).replace(/\r\n/g, '\n');
const raison = (v: ReturnType<typeof peutOnLuiEcrire>): string => (v.oui ? 'part' : v.raison);

/* ══ I. LA RÈGLE PURE ══════════════════════════════════════════════════ */
const MIDI = Date.parse('2026-12-03T11:00:00Z');
const N = '+229 01 97 00 00 11';
const K = '22997000011';
const recu = (o: Partial<EnvoiDejaParti> & { quand: string }): EnvoiDejaParti => ({ statut: 'envoyé', canal: 'whatsapp', numeroCle: K, ...o });
{
  dit('I1 la promesse : une par jour, trois par semaine', [1, 3], [SOLLICITATIONS_PAR_JOUR, SOLLICITATIONS_PAR_SEMAINE]);
  const matin = [recu({ id: 'a', type: 'avis-google', invoiceId: 'f1', quand: '2026-12-03T08:00:00Z' })];
  const r = sollicitationsRecues(matin, { numero: N });
  dit('I2 une sollicitation recue ce matin : la deuxieme du jour attend (etoiles, proposition, Perle, fete, campagne)',
    ['plafond-du-jour', 'plafond-du-jour', 'plafond-du-jour', 'plafond-du-jour', 'plafond-du-jour'],
    [['avis-google'], ['proposition'], ['gerard', 'envie'], ['fete-de-couronne'], ['campagne']].map(([t, g]) =>
      raison(peutOnLuiEcrire({ type: t, genre: g, canal: 'whatsapp', fiche: { nouvelles: { oui: true } }, numero: N, recues: r, maintenantMs: MIDI }))));
  dit('I3 un service n est jamais borne, meme recu trois fois aujourd hui : rappel, confirmation, facture, echeance, papier, visio, plan, Perle « garder »',
    [true, true, true, true, true, true, true, true],
    [['rappel-j1'], ['confirmation'], ['relance-facture'], ['rappel-echeance'], ['papier-de-la-piece'], ['visio'], ['plan'], ['gerard', 'garder']].map(([t, g]) =>
      peutOnLuiEcrire({ type: t, genre: g, fiche: {}, numero: N, recues: [...r, ...r, ...r], maintenantMs: MIDI }).oui));
  dit('I4 un service recu ne compte pas : apres trois rappels et une confirmation, la premiere sollicitation part', 'part',
    raison(peutOnLuiEcrire({ type: 'avis-google', fiche: {}, numero: N, maintenantMs: MIDI, recues: sollicitationsRecues([
      recu({ id: 'r1', type: 'rappel-j1', apptId: 'x', quand: '2026-12-03T08:00:00Z' }), recu({ id: 'r2', type: 'confirmation', apptId: 'y', quand: '2026-12-03T08:10:00Z' }),
      recu({ id: 'r3', type: 'relance-facture', invoiceId: 'z', quand: '2026-12-03T08:20:00Z' }), recu({ id: 'r4', type: 'programme', quand: '2026-12-03T08:30:00Z' }),
    ], { numero: N }) })));
  dit('I5 ce qui n est pas parti ne compte pas (ecarte, perime, echec, sans abonnement, en salle) ; parti a la main et en route comptent',
    [0, 1, 1],
    [sollicitationsRecues(['écarté', 'périmé', 'échec', 'sans-abonnement', 'en-attente', 'retenu'].map((s, i) => recu({ id: `s${i}`, type: 'avis-google', invoiceId: `f${i}`, statut: s, quand: '2026-12-03T08:00:00Z' })), { numero: N }).length,
      sollicitationsRecues([recu({ id: 'm', type: 'gerard', genre: 'envie', statut: 'à-la-main', quand: '2026-12-03T08:00:00Z' })], { numero: N }).length,
      sollicitationsRecues([recu({ id: 'e', type: 'avis-google', statut: 'en-envoi', quand: '2026-12-01T08:00:00Z', prisLe: '2026-12-03T10:59:00Z' })], { numero: N }).filter((x) => x.jour === '2026-12-03').length]);
  dit('I6 par numero : la meme cle sous toutes ses ecritures compte ; un autre numero non ; sans cle de numero, la fiche qui l a recue',
    [1, 1, 0, 1, 1, 0],
    [sollicitationsRecues([recu({ id: 'a', type: 'avis-google', quand: '2026-12-03T08:00:00Z', numeroCle: undefined, numero: '2290197000011' })], { numero: '97000011' }).length,
      sollicitationsRecues(matin, { numero: '0197000011' }).length,
      sollicitationsRecues(matin, { numero: '0166000022' }).length,
      sollicitationsRecues([recu({ id: 'a', type: 'avis-google', quand: '2026-12-03T08:00:00Z', numeroCle: undefined, clientId: 'cl-fils' })], { numero: N, fiches: ['cl-mere', 'cl-fils'] }).length,
      sollicitationsRecues([recu({ id: 'a', type: 'gerard', genre: 'envie', quand: '2026-12-03T08:00:00Z', numeroCle: undefined, clientId: 'cl-fils', pourId: 'cl-mere' })], { numero: N, fiches: ['cl-mere'] }).length,
      sollicitationsRecues([recu({ id: 'a', type: 'avis-google', quand: '2026-12-03T08:00:00Z', numeroCle: undefined, clientId: 'cl-autre' })], { numero: N, fiches: ['cl-mere'] }).length]);
  dit('I7 la ligne qu on juge ne se compte pas elle-meme (`sauf`)', 0, sollicitationsRecues(matin, { numero: N, sauf: 'a' }).length);
  const deuxCanaux = sollicitationsRecues([recu({ id: 'conf-ap-1-whatsapp', type: 'proposition', apptId: 'ap-1', quand: '2026-12-03T10:00:00Z' })], { numero: N });
  dit('I8 un meme evenement par un autre canal le meme jour ne compte pas deux fois (la proposition en notification apres WhatsApp)',
    ['part', 'plafond-du-jour'],
    [raison(peutOnLuiEcrire({ type: 'proposition', fiche: {}, numero: N, recues: deuxCanaux, cle: cleDeLaSollicitation({ id: 'conf-ap-1-push', type: 'proposition', apptId: 'ap-1' }), maintenantMs: MIDI })),
      raison(peutOnLuiEcrire({ type: 'proposition', fiche: {}, numero: N, recues: deuxCanaux, cle: cleDeLaSollicitation({ id: 'conf-ap-2-push', type: 'proposition', apptId: 'ap-2' }), maintenantMs: MIDI }))]);
  dit('I9 la cle d un evenement : son rendez-vous, sa piece, sa seance, sinon la ligne sans son canal',
    ['proposition||ap-1', 'avis-google||f1', 'point-apres||s1', 'gerard|envie|gerard-2026-12-03-cl-a'],
    [cleDeLaSollicitation({ id: 'conf-ap-1-whatsapp', type: 'proposition', apptId: 'ap-1' }), cleDeLaSollicitation({ type: 'avis-google', apptId: '', invoiceId: 'f1' }),
      cleDeLaSollicitation({ type: 'point-apres', apptId: '', seanceId: 's1' }), cleDeLaSollicitation({ id: 'gerard-2026-12-03-cl-a-push', type: 'gerard', genre: 'envie', apptId: '' })]);
  const semaine = sollicitationsRecues([
    recu({ id: 'w1', type: 'avis-google', invoiceId: 'f1', quand: '2026-12-02T10:00:00Z' }),
    recu({ id: 'w2', type: 'point-apres', seanceId: 's2', quand: '2026-11-30T10:00:00Z' }),
    recu({ id: 'w3', type: 'gerard', genre: 'envie', quand: '2026-11-28T10:00:00Z' }),
  ], { numero: N });
  dit('I10 trois en sept jours (28 nov., 30 nov., 2 dec.) : la semaine est pleine le 3 ; le 5, la plus ancienne est sortie',
    ['plafond-de-la-semaine', 'plafond-de-la-semaine', null, '2026-12-05'],
    [plafondAtteint(semaine, '', MIDI), plafondAtteint(semaine, '', Date.parse('2026-12-04T11:00:00Z')), plafondAtteint(semaine, '', Date.parse('2026-12-05T11:00:00Z')),
      prochainJourLibre(semaine, MIDI, '2026-12-31')]);
  const nuit = sollicitationsRecues([recu({ id: 'n', type: 'avis-google', quand: '2026-12-02T23:30:00Z' })], { numero: N });
  dit('I11 le jour du salon (Cotonou, UTC+1) : 23 h 30 UTC le 2, c est le 3 a la Maison', ['2026-12-03', 'plafond-du-jour'],
    [jourDuSalonDe(Date.parse('2026-12-02T23:30:00Z')), plafondAtteint(nuit, '', MIDI)]);
  dit('I12 le STOP passe avant le plafond : la raison dite est le STOP', 'stop',
    raison(peutOnLuiEcrire({ type: 'avis-google', fiche: { nouvelles: { oui: false, par: 'stop' } }, numero: N, recues: r, maintenantMs: MIDI })));
  dit('I13 sans relecture (`recues` absent), le plafond ne se juge pas : au depot, le facteur jugera', 'part',
    raison(peutOnLuiEcrire({ type: 'avis-google', fiche: {}, numero: N, maintenantMs: MIDI })));
  /* Chaque sollicitation et chaque nouvelle dit combien de jours elle garde son sens. */
  const bornees = Object.entries(NATURE_DES_ENVOIS).filter(([, nature]) => nature === 'sollicitation' || nature === 'nouvelle').map(([t]) => t);
  dit('I14 chaque sollicitation et chaque nouvelle a ses jours de report declares', [], bornees.filter((t) => !(t in JOURS_DE_REPORT)));
  dit('I15 les jours de report par defaut : etoiles 2, proposition 2, relance 1, point d apres 3, fete 0, campagne 0, Perle 2 (anniversaire 0, une place 0)',
    [2, 2, 1, 3, 0, 0, 2, 0, 0, 3], [joursDeReport('avis-google'), joursDeReport('proposition'), joursDeReport('reprise-j3'), joursDeReport('point-apres'),
      joursDeReport('fete-de-couronne'), joursDeReport('campagne'), joursDeReport('gerard', 'envie'), joursDeReport('gerard', 'anniversaire'),
      joursDeReport('gerard', 'une-venue'), JOURS_DE_REPORT_DE_PERLE.endormie]);
  const vJour = peutOnLuiEcrire({ type: 'avis-google', fiche: {}, numero: N, recues: r, maintenantMs: MIDI });
  const etoiles = ligneAuPlafond(vJour, { type: 'avis-google', partA: '2026-12-03T18:00:00.000Z' }, r, MIDI);
  dit('I16 au plafond du jour, les etoiles de 19 h sont repoussees au lendemain 19 h, en salle, la raison dite, l annonce a refaire',
    ['en-attente', '2026-12-04T18:00:00.000Z', '2026-12-03T18:00:00.000Z', true, true, true, 'la Maison'],
    [etoiles.statut, etoiles.partA, etoiles.partAOrigine, String(etoiles.detail).startsWith(`${MARQUE_DU_REPORT} au vendredi 4 décembre à 19 h : plafond du jour`),
      'annonceLe' in etoiles && etoiles.annonceLe === undefined, estAuPlafond(vJour), etoiles.repoussePar]);
  const deuxieme = ligneAuPlafond(vJour, { type: 'avis-google', partA: '2026-12-05T18:00:00.000Z', partAOrigine: '2026-12-03T18:00:00.000Z' }, r, Date.parse('2026-12-05T18:01:00Z'));
  dit('I17 le sens se compte depuis le premier depart prevu : deux jours passes, les etoiles s ecartent', ['écarté', true],
    [deuxieme.statut, String(deuxieme.detail).startsWith(`${MARQUE_DU_SILENCE} : plafond du jour`)]);
  const fete = ligneAuPlafond(peutOnLuiEcrire({ type: 'fete-de-couronne', fiche: {}, numero: N, recues: r, maintenantMs: MIDI }), { type: 'fete-de-couronne', partA: '2026-12-03T09:00:00.000Z' }, r, MIDI);
  const campagne = ligneAuPlafond(peutOnLuiEcrire({ type: 'campagne', canal: 'push', fiche: {}, numero: N, recues: r, maintenantMs: MIDI }), { type: 'campagne', partA: '2026-12-03T09:00:00.000Z' }, r, MIDI);
  dit('I18 la fete (du jour) et une campagne (datee) ne se repoussent pas : ecartees, « plafond du jour », et le Trone le dit tel quel',
    ['écarté', 'écarté', true, String(fete.detail)],
    [fete.statut, campagne.statut, /plafond du jour/.test(String(fete.detail)), motifEnClair({ statut: 'écarté', detail: String(fete.detail), canal: 'whatsapp' })]);
  const relance = (dateRdv: string) => ligneAuPlafond(peutOnLuiEcrire({ type: 'reprise-j3', fiche: {}, numero: N, recues: r, maintenantMs: MIDI }),
    { type: 'reprise-j3', partA: '2026-12-03T10:00:00.000Z', dateRdv }, r, MIDI);
  dit('I19 jamais le jour du rendez-vous ni apres : la relance d un rendez-vous de demain s ecarte ; d apres-demain, elle passe a demain',
    ['écarté', 'en-attente', '2026-12-04T10:00:00.000Z'], [relance('2026-12-04').statut, relance('2026-12-05').statut, relance('2026-12-05').partA]);
  const vSemaine = peutOnLuiEcrire({ type: 'point-apres', fiche: {}, numero: N, recues: semaine, maintenantMs: MIDI });
  const point = ligneAuPlafond(vSemaine, { type: 'point-apres', partA: '2026-12-03T09:30:00.000Z' }, semaine, MIDI);
  dit('I20 au plafond de la semaine, le point d apres seance attend le premier jour ou la semaine a de la place (le 5, a la meme heure)',
    ['plafond-de-la-semaine', 'en-attente', '2026-12-05T09:30:00.000Z', true],
    [raison(vSemaine), point.statut, point.partA, /samedi 5 décembre à 10 h 30 : plafond de la semaine/.test(String(point.detail))]);
  dit('I21 une autre raison de se taire reste un ecart, comme avant', 'écarté',
    ligneAuPlafond(peutOnLuiEcrire({ type: 'avis-google', fiche: { archived: true } }), { type: 'avis-google' }, [], MIDI).statut);
  dit('I22 le moment dit : « jeudi 3 decembre a 12 h », « vendredi 4 decembre a 19 h 05 »', ['jeudi 3 décembre à 12 h', 'vendredi 4 décembre à 19 h 05'],
    [momentDitDuPlafond(MIDI), momentDitDuPlafond(Date.parse('2026-12-04T18:05:00Z'))]);
  dit('I23 un genre inconnu reste un service (A9) : jamais borne', [true, 'service'],
    [peutOnLuiEcrire({ type: 'un-genre-neuf', fiche: {}, numero: N, recues: r, maintenantMs: MIDI }).oui, natureDuMessage('un-genre-neuf')]);

  /* LES ÉTOILES, LE SOIR MÊME PAR DÉFAUT. */
  const salle = { salleMin: 10, calmeDe: 20, calmeA: 8 };
  const lendemain = { ...ETOILES_PAR_DEFAUT, moment: 'lendemain' as const };
  dit('I24 les etoiles : le soir meme a 18 h par defaut (le 21 decembre 2026) ; le lendemain et aussitot restent au choix ; un moment inconnu revient au defaut', ['soir', 'soir', 'lendemain', 'aussitot', 'soir', 18],
    [ETOILES_PAR_DEFAUT.moment, reglagesDesEtoiles({}).moment, reglagesDesEtoiles({ etoiles: { moment: 'lendemain' } }).moment,
      reglagesDesEtoiles({ etoiles: { moment: 'aussitot' } }).moment, reglagesDesEtoiles({ etoiles: { moment: 'n-importe' } }).moment, reglagesDesEtoiles(null).heure]);
  dit('I25 le lendemain choisi : regle a 14 h, a 22 h, a 0 h 30, la demande part le lendemain (du salon) a 18 h ; le soir garde le soir meme',
    ['2026-12-04T17:00:00.000Z', '2026-12-04T17:00:00.000Z', '2026-12-04T17:00:00.000Z', '2026-12-03T17:00:00.000Z'],
    [Date.parse('2026-12-03T13:00:00Z'), Date.parse('2026-12-03T21:00:00Z'), Date.parse('2026-12-02T23:30:00Z')].map((t) => new Date(departDesEtoiles(t, lendemain, salle)).toISOString())
      .concat([new Date(departDesEtoiles(Date.parse('2026-12-03T13:00:00Z'), reglagesDesEtoiles({ etoiles: { moment: 'soir' } }), salle)).toISOString()]));
  dit('I26 la phrase des Parametres et des avis le dit', 'La demande part le soir même à 18 h. Un seul rappel le lendemain, si elle n’a pas touché son bouton.',
    ditLeMomentDesEtoiles(reglagesDesEtoiles({})));
}

/* ══ II. LES COPIES ET LES BRANCHEMENTS ════════════════════════════════ */
{
  dit('II1 la copie de la porte est identique dans les six fonctions, celle des etoiles dans avis-google', [],
    ecartsDesCopies(racine).filter((e: string) => /peut-on-lui-ecrire|etoiles/.test(e)));
  const version = (rel: string) => /const VERSION = '([^']+)'/.exec(lis(rel))?.[1] ?? '';
  /* La version porte le plafond, à sa lettre (la suivante de son fichier ce jour-là) ; un lot
     plus récent peut passer devant (Maison MND at your home, 8 décembre 2026, dans rappels-j1 et confirmation-rdv). */
  dit('II2 chaque fonction touchee dit sa nouvelle version, le plafond a sa lettre (la suivante de son fichier)', [true, true, true, true, true, true],
    [[EP, '2026-12-01-b'], [RJ, '2026-12-01-b'], [AG, '2026-12-01-b'], [FC, '2026-12-01-b'], [WE, '2026-12-01-b'], [CR, '2026-12-03-b']]
      .map(([f, v]) => version(f).includes(`${v} · un plafond de messages par cliente (audit B11)`)));
  const ep = lis(EP);
  const avant = (src: string, a: string, b: string) => src.indexOf(a) >= 0 && src.indexOf(b) > src.indexOf(a);
  dit('II3 le facteur juge le plafond avec le STOP, avant la porte d Opale ; une main qui a dit « maintenant » n est pas bornee ; le colis reste',
    [true, true, true, true],
    [avant(ep, 'const recues = borne && envoisDeLaSemaine ? sollicitationsRecues(envoisDeLaSemaine', "if (quellePorte(devant) !== 'aucune') {"),
      avant(ep, 'if (numerosEnStop === undefined) numerosEnStop = await litLesNumerosEnStop(sb);', 'const recues = borne && envoisDeLaSemaine'),
      ep.includes('const borne = l.data.parLaMain !== true;'), ep.includes('await ecris({ ...auPlafond, colis: colisDepose });')]);
  dit('II4 le facteur ecrit la cle du numero sur la ligne et compte aussitot ce qui part (WhatsApp, notification, SMS)', [true, 3],
    [ep.includes('if (cleDuNumeroDuPlafond) (base as Record<string, unknown>).numeroCle = cleDuNumeroDuPlafond;'), ep.split('compteLaSollicitation();').length - 1]);
  const rj = lis(RJ);
  dit('II5 rappels-j1, le facteur muet : la relance et le point d apres passent le plafond avant d envoyer eux-memes', [true, true, true],
    [rj.includes("const auPlafond = peutOnLuiEcrire({ type: 'reprise-j3', canal: 'whatsapp', fiche: fiche ?? null, numero: tel, numerosEnStop, recues,"),
      rj.includes("if (!salleOuverte && natureDuMessage(`point-${p.type}`) !== 'service') {"),
      rj.split('...ligneAuPlafond(auPlafond, aDeposer, recues, Date.now())').length - 1 === 2]);
  const ag = lis(AG);
  dit('II6 avis-google : une demande dont l heure n est pas venue se depose meme le facteur muet ; aussitot et muet, le plafond ; un toucher retient la demande en salle',
    [true, true, true],
    [ag.includes('if (salleOuverte || sonHeureNEstPasVenue) {'), avant(ag, 'const auPlafond = peutOnLuiEcrire({', 'const r = await fetch(`https://graph.facebook.com/v20.0/${WA_PHONE_ID}/messages`'),
      ag.includes("detail: 'elle a touché ses étoiles avant que la demande parte'")]);
  dit('II7 fete-de-couronne (non deployee) : le facteur muet, la fete passe le plafond', true,
    avant(lis(FC), 'const auPlafond = peutOnLuiEcrire({', "let statut = 'échec';"));
  const we = lis(WE);
  dit('II8 whatsapp-envoi : le merci et la fin de paquet envoyes seuls refusent au plafond (409, la raison dite), avant la cle d unicite', [true, true],
    [we.includes('if (!auPlafond.oui) return refus(`${MARQUE_DU_SILENCE} : ${auPlafond.motif}`, 409);'),
      avant(we, 'if (!auPlafond.oui) return refus(', 'if (cleUnique) {')]);
  dit('II9 confirmation-rdv : la copie seule (la proposition en salle est jugee par le facteur)', false, /litLesEnvoisDeLaSemaine\(sb,/.test(lis(CR).replace(/\/\* ⟨peut-on-lui-ecrire⟩ \*\/[\s\S]*?\/\* ⟨\/peut-on-lui-ecrire⟩ \*\//, '')));
  const mm = lis(MM);
  const mdm = lis(MDM);
  dit('II10 le Trone : la mesure sous les modeles, la direction seule ; aucune rubrique de plus a la barre', [true, false, false],
    [mm.includes('{direction && <MesureDesModeles />}'), lisSurDisque('src/apps/trone/routes/index.tsx').includes('MesureDesModeles'),
      /MesureDesModeles/.test(lisSurDisque('src/apps/trone/shell/Shell.tsx'))]);
  dit('II11 la mesure n affiche ni nom, ni numero, ni texte de message : des comptes', [],
    ['.numero', 'clientId', 'nomProfil', '.texte', 'name'].filter((mot) => mdm.includes(mot)));
  dit('II12 les Parametres proposent le lendemain et l ecrivent', [true, true],
    [lis(PA).includes('Le lendemain à {heureDite(h)}'), lis(PA).includes("moment: 'lendemain', heure: Number(e.target.value.slice(1))")]);
  dit('II13 la salle d attente du Trone dit pourquoi une ligne est repoussee, et a quel jour', true,
    lisSurDisque('src/apps/trone/routes/clients/SalleDesEnvois.tsx').includes('{e.repousseLe && e.detail && <span className="tsa-deplace">'));
}

/* ══ III. LES VRAIES FONCTIONS ═════════════════════════════════════════ */
type Ligne = Record<string, any>;
let TABLES: Record<string, Ligne[]> = {};
let PANNE_DE_LA_SEMAINE = false;
const table = (t: string): Ligne[] => (TABLES[t] ??= []);
const cleDe = (t: string): string => (t === 'documents' ? 'key' : 'id');
function valeur(l: Ligne, col: string): unknown {
  const m = /^data((?:->[A-Za-z0-9_]+)*)->>([A-Za-z0-9_]+)$/.exec(col);
  if (!m) return l[col];
  let v: any = l.data;
  for (const k of m[1].split('->').filter(Boolean)) v = v?.[k];
  v = v?.[m[2]];
  return v === undefined || v === null ? null : typeof v === 'object' ? JSON.stringify(v) : String(v);
}
function projette(l: Ligne, cols: string): Ligne {
  if (!cols || cols.trim() === '*') return structuredClone(l);
  const r: Ligne = {};
  for (const brut of cols.split(',').map((c) => c.trim()).filter(Boolean)) r[brut] = structuredClone(valeur(l, brut));
  return r;
}
const contient = (v: any, attendu: any): boolean => {
  if (Array.isArray(attendu)) return Array.isArray(v) && attendu.every((x) => v.some((y: unknown) => contient(y, x)));
  if (attendu && typeof attendu === 'object') return !!v && typeof v === 'object' && Object.entries(attendu).every(([k, x]) => contient(v[k], x));
  return v === attendu;
};
class Requete {
  private filtres: ((l: Ligne) => boolean)[] = [];
  private mode: 'select' | 'update' | 'upsert' | 'insert' = 'select';
  private cols = '*';
  private rendre = false;
  private plafond = Infinity;
  private debut = 0;
  private seule: 'non' | 'peut-etre' = 'non';
  private tri: { col: string; monte: boolean } | null = null;
  private charge: any = null;
  private options: any = {};
  private litLaSemaine = false;
  constructor(private t: string) {}
  select(cols = '*') { if (this.mode === 'select') this.cols = cols; else { this.rendre = true; this.cols = cols; } return this; }
  eq(c: string, v: unknown) { this.filtres.push((l) => String(valeur(l, c)) === String(v)); return this; }
  neq(c: string, v: unknown) { this.filtres.push((l) => String(valeur(l, c)) !== String(v)); return this; }
  gt(c: string, v: unknown) { this.filtres.push((l) => String(valeur(l, c) ?? '') > String(v)); return this; }
  gte(c: string, v: unknown) { if (c === 'data->>quand') this.litLaSemaine = true; this.filtres.push((l) => String(valeur(l, c) ?? '') >= String(v)); return this; }
  lt(c: string, v: unknown) { this.filtres.push((l) => String(valeur(l, c) ?? '') < String(v)); return this; }
  in(c: string, vs: unknown[]) { const s = new Set(vs.map(String)); this.filtres.push((l) => s.has(String(valeur(l, c)))); return this; }
  is(c: string, v: unknown) { this.filtres.push((l) => (v === null ? valeur(l, c) === null || valeur(l, c) === undefined : valeur(l, c) === v)); return this; }
  contains(c: string, v: unknown) { this.filtres.push((l) => c === 'data' && contient(l.data, v)); return this; }
  or() { return this; }
  order(c: string, o: { ascending?: boolean } = {}) { this.tri = { col: c, monte: o.ascending !== false }; return this; }
  limit(k: number) { this.plafond = k; return this; }
  range(a: number, b: number) { this.debut = a; this.plafond = b - a + 1; return this; }
  maybeSingle() { this.seule = 'peut-etre'; return this; }
  update(d: any) { this.mode = 'update'; this.charge = d; return this; }
  upsert(d: any, o: any = {}) { this.mode = 'upsert'; this.charge = d; this.options = o; return this; }
  insert(d: any) { this.mode = 'insert'; this.charge = d; return this; }
  private execute(): { data: any; error: any } {
    if (PANNE_DE_LA_SEMAINE && this.t === 'envois' && this.mode === 'select' && this.litLaSemaine) return { data: null, error: { message: 'panne du banc' } };
    const lignes = table(this.t);
    const cle = this.options.onConflict ?? cleDe(this.t);
    if (this.mode === 'insert' || this.mode === 'upsert') {
      const poses: Ligne[] = [];
      for (const brut of [].concat(this.charge)) {
        const l: Ligne = JSON.parse(JSON.stringify(brut));
        const i = lignes.findIndex((x) => x[cle] !== undefined && x[cle] === l[cle]);
        if (i >= 0 && this.mode === 'insert') return { data: null, error: { code: '23505', message: 'duplicate key' } };
        if (i >= 0 && this.options.ignoreDuplicates) continue;
        if (i >= 0) lignes[i] = l; else lignes.push(l);
        poses.push(l);
      }
      return { data: this.rendre ? poses.map((l) => projette(l, this.cols)) : null, error: null };
    }
    let vues = lignes.filter((l) => this.filtres.every((f) => f(l)));
    if (this.mode === 'update') {
      /* Comme PostgREST : la charge passe en JSON, un champ `undefined` disparaît. */
      for (const l of vues) Object.assign(l, JSON.parse(JSON.stringify(this.charge)));
      return { data: this.rendre ? vues.map((l) => projette(l, this.cols)) : null, error: null };
    }
    if (this.tri) { const { col, monte } = this.tri; vues = [...vues].sort((a, b) => (String(valeur(a, col)) < String(valeur(b, col)) ? -1 : 1) * (monte ? 1 : -1)); }
    const data = vues.slice(this.debut, this.debut + this.plafond).map((l) => projette(l, this.cols));
    if (this.seule !== 'non') return { data: data[0] ?? null, error: null };
    return { data, error: null };
  }
  then(ok: (r: any) => unknown, ko2?: (e: unknown) => unknown) {
    try { return Promise.resolve(this.execute()).then(ok, ko2); } catch (e) { return Promise.reject(e).then(ok, ko2); }
  }
}
const client = { from: (t: string) => new Requete(t), rpc: async () => ({ data: null, error: { message: 'rpc absente du banc' } }) };

/* L'horloge du banc : `new Date()` et `Date.now()` disent l'instant choisi. */
const VraieDate = Date;
let MAINTENANT = VraieDate.parse('2026-12-03T17:05:00Z');
class DateDuBanc extends VraieDate {
  constructor(...a: unknown[]) {
    if (a.length === 0) super(MAINTENANT);
    else super(...(a as [string]));
  }
  static now() { return MAINTENANT; }
}
(globalThis as any).Date = DateDuBanc;
const a = (isoDuBanc: string) => { MAINTENANT = VraieDate.parse(isoDuBanc); };
const iso = (ms: number) => new VraieDate(ms).toISOString();

const ENV: Record<string, string | undefined> = {
  SUPABASE_URL: 'http://faux.local', SUPABASE_SERVICE_ROLE_KEY: 'le-secret-de-la-plateforme', CLE_SERVICE: 'la-cle-de-la-maison',
  WA_TOKEN: 'jeton-meta-de-banc', WA_PHONE_ID: '1234', WA_TEMPLATE_PROPOSITION: 'proposition_rituel',
  WA_TEMPLATE_FETE_DE_COURONNE: 'fete_de_couronne', WA_TEMPLATE_POINT_APRES: 'point_apres_seance',
};
const SERVIS: ((req: Request) => Promise<Response>)[] = [];
let META: { modele: string; to: string }[] = [];
let PUSH: string[] = [];
(globalThis as any).__faux = { client: () => client };
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { SERVIS.push(h); } };
let numeroMeta = 0;
(globalThis as any).fetch = async (url: string, init?: { body?: string }) => {
  if (String(url).includes('graph.facebook.com')) {
    const corps = JSON.parse(String(init?.body ?? '{}'));
    META.push({ modele: corps.template?.name, to: corps.to });
    return new Response(JSON.stringify({ messages: [{ id: `wamid.plafond${++numeroMeta}` }] }), { status: 200 });
  }
  if (String(url).includes('push-notify')) {
    const corps = JSON.parse(String(init?.body ?? '{}'));
    if (corps.mode === 'to-client') { PUSH.push(String(corps.clientId)); return new Response(JSON.stringify({ sent: 1 }), { status: 200 }); }
  }
  return new Response(JSON.stringify({ sent: 0 }), { status: 200 });
};
console.error = () => {};
console.log = ((ecrire) => (...x: unknown[]) => { if (typeof x[0] === 'string' && /^(OK   |ECHEC|\n?\d+\/\d+ )/.test(x[0])) ecrire(...x); })(console.log.bind(console));

await import('../supabase/functions/rappels-j1/index.ts');
await import('../supabase/functions/envois-partent/index.ts');
await import('../supabase/functions/avis-google/index.ts');
await import('../supabase/functions/fete-de-couronne/index.ts');
const [servirRappels, servirFacteur, servirAvis, servirFete] = SERVIS;
const appelle = async (h: (req: Request) => Promise<Response>, corps?: unknown) =>
  (await h(new Request('http://faux.local/', { method: 'POST', headers: { authorization: `Bearer ${ENV.CLE_SERVICE}`, 'content-type': 'application/json' }, ...(corps ? { body: JSON.stringify(corps) } : {}) }))).json();
const rappels = () => appelle(servirRappels);
const facteur = () => appelle(servirFacteur);
const avis = () => appelle(servirAvis);
const fete = () => appelle(servirFete);

/* Les numéros du banc, sous la forme où le facteur les porte à Meta. */
const T: Record<string, string> = {
  adjo: '2290197000011', bea: '2290166000022', cora: '2290195000033', dina: '2290194000044', eva: '2290193000055',
  fifi: '2290192000066', gina: '2290191000077', hawa: '2290190000088', ines: '2290189000099', faith: '2290166000007', ama: '2290196000003',
};
const cle = (t: string) => `229${t.slice(5)}`;
const OUI = { oui: true, le: '2026-11-02', par: 'whatsapp' };
function nouvelleBase(facteurVivant: boolean, plus: Record<string, unknown> = {}) {
  TABLES = {};
  META = [];
  PUSH = [];
  PANNE_DE_LA_SEMAINE = false;
  for (const [nom, numero] of Object.entries(T)) {
    table('clients').push({ id: `cl-${nom}`, branch_id: 'br-1', data: { name: `${nom[0].toUpperCase()}${nom.slice(1)} Banc`, phone: `0${numero.slice(4)}`, branchId: 'br-1', ...(nom === 'fifi' ? { nouvelles: OUI } : {}) } });
  }
  table('clients').push({ id: 'cl-dina-fils', branch_id: 'br-1', data: { name: 'Fils Banc', phone: `0${T.dina.slice(4)}`, branchId: 'br-1' } });
  table('documents').push({ key: 'mnd_facteur', data: { vuLe: iso(MAINTENANT - (facteurVivant ? 60_000 : 3_600_000)) } });
  table('documents').push({ key: 'mnd_auto_config', data: { avisAuto: true, reviewLink: 'https://avis.exemple/banc', ...plus } });
  /* L'interrupteur du Trône (26 décembre 2026) : la fête de couronne est ouverte dans ce monde. */
  table('documents').push({ key: 'mnd_settings', data: { feteDeCouronne: { actif: true } } });
}
const auNumero = (to: string) => META.filter((m) => m.to === to).length;
const ligne = (id: string) => table('envois').find((x) => x.id === id)?.data;
const colisWa = (numero: string, modele: string, appel: string, parQui = 'la Maison, automatiquement') => ({
  genre: 'whatsapp', numero, modele, parQui, texteAuFil: `Bonjour ${appel}, un message du banc.`,
  composants: [{ type: 'body', parameters: [{ type: 'text', text: appel }] }],
});
const enSalle = (id: string, o: Ligne) => table('envois').push({ id, branch_id: 'br-1', data: {
  id, branchId: 'br-1', canal: 'whatsapp', statut: 'en-attente', quand: iso(MAINTENANT - 11 * 60_000), deposeLe: iso(MAINTENANT - 11 * 60_000),
  partA: iso(MAINTENANT - 60_000), apptId: '', dateRdv: '', ...o,
} });
const parti = (id: string, o: Ligne) => table('envois').push({ id, branch_id: 'br-1', data: { id, branchId: 'br-1', canal: 'whatsapp', statut: 'envoyé', apptId: '', dateRdv: '', ...o } });
const rdv = (id: string, clientId: string, date: string, time = '10:00', status = 'confirmé') =>
  table('appointments').push({ id, branch_id: 'br-1', data: { id, branchId: 'br-1', clientId, date, time, status, serviceIds: [] } });

/* ── F1 : une proposition à 18 h 05, des étoiles parties ce matin au même numéro ── */
{
  a('2026-12-03T17:05:00Z');
  nouvelleBase(true);
  parti('env-inv-a1-wa-avis', { type: 'avis-google', clientId: 'cl-adjo', invoiceId: 'inv-a1', quand: '2026-12-03T09:00:00Z', numeroCle: cle(T.adjo) });
  rdv('ap-s1', 'cl-adjo', '2026-12-20');
  enSalle('conf-ap-s1-whatsapp', { type: 'proposition', clientId: 'cl-adjo', apptId: 'ap-s1', dateRdv: '2026-12-20', heure: '10:00', colis: colisWa(T.adjo, 'proposition_rituel', 'Adjo', 'Le Trône') });
  const r = await facteur();
  const l = ligne('conf-ap-s1-whatsapp');
  dit('IIIF1 deuxieme sollicitation du jour : rien ne part, la proposition attend demain a la meme heure, en salle, la raison dite',
    [0, 'en-attente', '2026-12-04T17:04:00.000Z', '2026-12-03T17:04:00.000Z', true, false, 1],
    [auNumero(T.adjo), l?.statut, l?.partA, l?.partAOrigine, String(l?.detail ?? '').startsWith('repoussé par la Maison au vendredi 4 décembre à 18 h 04 : plafond du jour'),
      !!l && 'annonceLe' in l, r.repoussesParLePlafond]);
  dit('IIIF2 ... son colis gardé et la cle de son numero ecrite', ['proposition_rituel', cle(T.adjo)], [l?.colis?.modele, l?.numeroCle]);
  a('2026-12-04T17:10:00Z');
  await facteur();
  const l2 = ligne('conf-ap-s1-whatsapp');
  dit('IIIF3 le lendemain, jour libre : elle part, une fois, et garde la trace de son report', [1, 'envoyé', '2026-12-03T17:04:00.000Z', cle(T.adjo)],
    [auNumero(T.adjo), l2?.statut, l2?.partAOrigine, l2?.numeroCle]);
}

/* ── F2 : au même réveil, les étoiles, le point d'après et le rappel de la veille au même numéro ── */
{
  a('2026-12-03T17:05:00Z');
  nouvelleBase(true);
  rdv('ap-b-demain', 'cl-bea', '2026-12-04');
  /* Une sollicitation à un autre numéro passe la première : la semaine est lue avant que les étoiles de Bea soient prises. */
  enSalle('env-inv-e9-wa-avis', { type: 'avis-google', clientId: 'cl-eva', invoiceId: 'inv-e9', partA: iso(MAINTENANT - 180_000), colis: colisWa(T.eva, 'vos_etoiles', 'Eva') });
  enSalle('env-inv-b1-wa-avis', { type: 'avis-google', clientId: 'cl-bea', invoiceId: 'inv-b1', partA: iso(MAINTENANT - 120_000), colis: colisWa(T.bea, 'vos_etoiles', 'Bea') });
  enSalle('pe-ap-pt-b-apres-whatsapp', { type: 'point-apres', clientId: 'cl-bea', seanceId: 'ap-pt-b', colis: colisWa(T.bea, 'point_apres_seance', 'Bea') });
  enSalle('env-ap-b-demain-whatsapp', { type: 'rappel-j1', clientId: 'cl-bea', apptId: 'ap-b-demain', dateRdv: '2026-12-04', heure: '10:00',
    colis: { ...colisWa(T.bea, 'rappel_rdv', 'Bea'), texteAuFil: 'Bea, votre rendez-vous est demain à 10 h.', composants: [{ type: 'body', parameters: [{ type: 'text', text: 'Bea' }, { type: 'text', text: '10 h' }] }] } });
  await facteur();
  dit('IIIF4 au meme reveil : les etoiles partent, le point d apres attend (ce qui vient de partir compte aussitot), le rappel de la veille part (un service)',
    [2, ['vos_etoiles', 'rappel_rdv'], 'en-attente', true, 'envoyé'],
    [auNumero(T.bea), META.filter((m) => m.to === T.bea).map((m) => m.modele), ligne('pe-ap-pt-b-apres-whatsapp')?.statut,
      /plafond du jour/.test(String(ligne('pe-ap-pt-b-apres-whatsapp')?.detail ?? '')), ligne('env-ap-b-demain-whatsapp')?.statut]);
}

/* ── F3 : la même proposition sur WhatsApp et en notification ── */
{
  a('2026-12-03T17:05:00Z');
  nouvelleBase(true);
  rdv('ap-c', 'cl-cora', '2026-12-20');
  enSalle('conf-ap-c-whatsapp', { type: 'proposition', clientId: 'cl-cora', apptId: 'ap-c', dateRdv: '2026-12-20', heure: '10:00', colis: colisWa(T.cora, 'proposition_rituel', 'Cora', 'Le Trône') });
  enSalle('conf-ap-c-push', { type: 'proposition', canal: 'push', clientId: 'cl-cora', apptId: 'ap-c', dateRdv: '2026-12-20', heure: '10:00',
    colis: { genre: 'push', clientId: 'compte-cora', titre: 'Maison MND', corps: 'Votre prochain rituel.', url: '/couronne/' } });
  await facteur();
  dit('IIIF5 un meme evenement par deux canaux : le WhatsApp et la notification partent tous deux, et la notification porte la cle du numero de sa fiche',
    [1, ['compte-cora'], 'envoyé', cle(T.cora)], [auNumero(T.cora), PUSH, ligne('conf-ap-c-push')?.statut, ligne('conf-ap-c-push')?.numeroCle]);
}

/* ── F4 : une notification de Perle au numéro où un autre enfant a reçu ses étoiles ── */
{
  a('2026-12-03T17:05:00Z');
  nouvelleBase(true);
  parti('env-inv-d1-wa-avis', { type: 'avis-google', clientId: 'cl-dina-fils', invoiceId: 'inv-d1', quand: '2026-12-03T08:00:00Z', numeroCle: cle(T.dina) });
  enSalle('gerard-2026-12-03-cl-dina-push', { type: 'gerard', genre: 'envie', canal: 'push', clientId: 'cl-dina', colis: { genre: 'push', clientId: 'compte-dina', titre: 'Maison MND', corps: 'Une envie.', url: '/couronne/' } });
  enSalle('env-inv-e1-wa-avis', { type: 'avis-google', clientId: 'cl-eva', invoiceId: 'inv-e1', colis: colisWa(T.eva, 'vos_etoiles', 'Eva') });
  await facteur();
  dit('IIIF6 par numero : la notification de Perle attend (son numero, lu sur sa fiche, a deja recu les etoiles du fils) ; Eva, a un autre numero, recoit les siennes',
    [[], 'en-attente', 1], [PUSH, ligne('gerard-2026-12-03-cl-dina-push')?.statut, auNumero(T.eva)]);
}

/* ── F5 : la fête de couronne et une campagne au numéro déjà sollicité ce jour ── */
{
  a('2026-12-03T17:05:00Z');
  nouvelleBase(true);
  table('clients').push({ id: 'k-fifi', branch_id: 'br-1', data: { name: 'Kid Banc', familyId: 'fo-fi', branchId: 'br-1' } });
  parti('gerard-2026-12-03-cl-fifi-whatsapp', { type: 'gerard', genre: 'envie', clientId: 'cl-fifi', quand: '2026-12-03T09:30:00Z' });
  enSalle('fc-k-fifi-2026-whatsapp', { type: 'fete-de-couronne', clientId: 'cl-fifi', teteId: 'k-fifi', colis: colisWa(T.fifi, 'fete_de_couronne', 'Fifi') });
  enSalle('camp-9-cl-fifi', { type: 'campagne', clientId: 'cl-fifi', campagneId: 'camp-9', colis: colisWa(T.fifi, 'nouvelles_de_la_maison', 'Fifi', 'Le Trône · campagne') });
  const r = await facteur();
  const f = ligne('fc-k-fifi-2026-whatsapp');
  dit('IIIF7 la fete (du jour) et la campagne (datee) ne se repoussent pas : ecartees, « plafond du jour », le Trone le dit ; rien ne part',
    [0, 'écarté', 'écarté', true, String(f?.detail ?? ''), 2, true],
    [auNumero(T.fifi), f?.statut, ligne('camp-9-cl-fifi')?.statut, String(f?.detail ?? '').startsWith(`${MARQUE_DU_SILENCE} : plafond du jour`),
      motifEnClair({ statut: 'écarté', detail: String(f?.detail ?? ''), canal: 'whatsapp' }), r.ecartesParLePlafond, !!f?.colis?.modele]);
}

/* ── F6 : une main qui a dit « maintenant » ── */
{
  a('2026-12-03T17:05:00Z');
  nouvelleBase(true);
  parti('env-inv-g1-wa-avis', { type: 'avis-google', clientId: 'cl-gina', invoiceId: 'inv-g1', quand: '2026-12-03T08:00:00Z', numeroCle: cle(T.gina) });
  enSalle('pe-ap-pt-g-apres-whatsapp', { type: 'point-apres', clientId: 'cl-gina', seanceId: 'ap-pt-g', parLaMain: true, colis: colisWa(T.gina, 'point_apres_seance', 'Gina') });
  await facteur();
  dit('IIIF8 une main qui a dit « maintenant » n est pas bornee : la main a choisi', [1, 'envoyé'], [auNumero(T.gina), ligne('pe-ap-pt-g-apres-whatsapp')?.statut]);
}

/* ── F7 : la semaine pleine, et une relance la veille de son rendez-vous ── */
{
  a('2026-12-03T09:05:00Z');
  nouvelleBase(true);
  parti('h1', { type: 'avis-google', clientId: 'cl-hawa', invoiceId: 'inv-h1', quand: '2026-12-02T10:00:00Z', numeroCle: cle(T.hawa) });
  parti('h2', { type: 'point-apres', clientId: 'cl-hawa', seanceId: 's-h2', quand: '2026-11-30T10:00:00Z', numeroCle: cle(T.hawa) });
  parti('h3', { type: 'gerard', genre: 'envie', clientId: 'cl-hawa', quand: '2026-11-28T10:00:00Z', numeroCle: cle(T.hawa) });
  enSalle('env-inv-h4-wa-avis', { type: 'avis-google', clientId: 'cl-hawa', invoiceId: 'inv-h4', partA: '2026-12-03T09:04:00.000Z', colis: colisWa(T.hawa, 'vos_etoiles', 'Hawa') });
  parti('i1', { type: 'gerard', genre: 'envie', clientId: 'cl-ines', quand: '2026-12-03T08:00:00Z', numeroCle: cle(T.ines) });
  rdv('ap-i', 'cl-ines', '2026-12-04');
  enSalle('rep3-ap-i-whatsapp', { type: 'reprise-j3', clientId: 'cl-ines', apptId: 'ap-i', dateRdv: '2026-12-04', heure: '10:00', colis: colisWa(T.ines, 'reprise_proposee', 'Ines') });
  await facteur();
  const h = ligne('env-inv-h4-wa-avis');
  dit('IIIF9 trois en sept jours : les etoiles attendent le premier jour ou la semaine a de la place (samedi 5, meme heure)',
    [0, 'en-attente', '2026-12-05T09:04:00.000Z', true], [auNumero(T.hawa), h?.statut, h?.partA, /samedi 5 décembre à 10 h 04 : plafond de la semaine/.test(String(h?.detail ?? ''))]);
  dit('IIIF10 la relance d un rendez-vous de demain, au plafond du jour : jamais le jour du rendez-vous, elle s ecarte', [0, 'écarté', true],
    [auNumero(T.ines), ligne('rep3-ap-i-whatsapp')?.statut, /plafond du jour/.test(String(ligne('rep3-ap-i-whatsapp')?.detail ?? ''))]);
}

/* ── F8 : la lecture de la semaine en panne ; F9 : minuit à Cotonou ── */
{
  a('2026-12-03T17:05:00Z');
  nouvelleBase(true);
  PANNE_DE_LA_SEMAINE = true;
  enSalle('env-inv-e2-wa-avis', { type: 'avis-google', clientId: 'cl-eva', invoiceId: 'inv-e2', colis: colisWa(T.eva, 'vos_etoiles', 'Eva') });
  await facteur();
  const l = ligne('env-inv-e2-wa-avis');
  dit('IIIF11 la semaine illisible : rien ne part sans elle, la ligne repasse dans une minute', [0, 'en-attente', iso(MAINTENANT + 60_000), true],
    [auNumero(T.eva), l?.statut, l?.partA, /pas pu être relu/.test(String(l?.detail ?? ''))]);
  PANNE_DE_LA_SEMAINE = false;
  a('2026-12-03T10:00:00Z');
  nouvelleBase(true);
  parti('e0', { type: 'avis-google', clientId: 'cl-eva', invoiceId: 'inv-e0', quand: '2026-12-02T23:30:00Z', numeroCle: cle(T.eva) });
  enSalle('env-inv-e3-wa-avis', { type: 'avis-google', clientId: 'cl-eva', invoiceId: 'inv-e3', colis: colisWa(T.eva, 'vos_etoiles', 'Eva') });
  await facteur();
  dit('IIIF12 parti a 0 h 30 a Cotonou (23 h 30 UTC la veille) : c est aujourd hui, la deuxieme attend', [0, 'en-attente'], [auNumero(T.eva), ligne('env-inv-e3-wa-avis')?.statut]);
}

/* ── G : avis-google, les étoiles le soir même ── */
const facturePayee = (id: string, clientId: string, jour: string) => ({ id, branch_id: 'br-1', data: {
  id, branchId: 'br-1', kind: 'facture', status: 'payée', date: jour, clientId, lines: [{ qty: 1, unitXof: 10000 }],
} });
{
  a('2026-12-03T09:05:00Z');
  nouvelleBase(false);
  table('invoices').push(facturePayee('inv-g1', 'cl-bea', '2026-12-03'));
  await avis();
  const l = ligne('env-inv-g1-wa-avis');
  dit('IIIG1 par defaut, le facteur muet : la demande d etoiles se depose pour le soir meme a 18 h, rien ne part tout de suite',
    [0, 'en-attente', '2026-12-03T17:00:00.000Z'], [auNumero(T.bea), l?.statut, l?.partA]);
}
{
  a('2026-12-03T09:05:00Z');
  nouvelleBase(false, { etoiles: { moment: 'aussitot' } });
  table('invoices').push(facturePayee('inv-g2', 'cl-bea', '2026-12-03'), facturePayee('inv-g3', 'cl-eva', '2026-12-03'));
  parti('gerard-2026-12-03-cl-bea-whatsapp', { type: 'gerard', genre: 'envie', clientId: 'cl-bea', quand: '2026-12-03T08:00:00Z', numeroCle: cle(T.bea) });
  const r = await avis();
  const l = ligne('env-inv-g2-wa-avis');
  dit('IIIG2 « aussitot », le facteur muet : Bea, deja sollicitee ce matin, attend demain (deposee) ; Eva recoit les siennes',
    [0, 'en-attente', '2026-12-04T09:15:00.000Z', true, 1, 1], [auNumero(T.bea), l?.statut, l?.partA, /plafond du jour/.test(String(l?.detail ?? '')), auNumero(T.eva), r.auPlafond]);
}
{
  a('2026-12-03T15:00:00Z');
  nouvelleBase(true);
  table('envois').push({ id: 'env-inv-t1-wa-avis', branch_id: 'br-1', data: { id: 'env-inv-t1-wa-avis', type: 'avis-google', canal: 'whatsapp', statut: 'en-attente', clientId: 'cl-bea', jeton: 'abcdefghjkmnpq', partA: '2026-12-04T18:00:00.000Z', colis: colisWa(T.bea, 'vos_etoiles', 'Bea') } });
  const rep = await appelle(servirAvis, { action: 'etoiles', jeton: 'abcdefghjkmnpq' });
  const l = ligne('env-inv-t1-wa-avis');
  dit('IIIG3 elle touche ses etoiles sur la page « Regler » avant le lendemain : la demande en salle ne partira pas, son toucher reste note',
    [true, 'écarté', true], [rep.ok === true, l?.statut, !!l?.toucheLe]);
}

/* ── H : rappels-j1, le facteur muet, le point d'après séance ── */
{
  a('2026-12-09T17:05:00Z');
  nouvelleBase(false);
  rdv('ap-pt-h', 'cl-bea', '2026-12-02', '10:00', 'honoré');
  rdv('ap-pt-e', 'cl-eva', '2026-12-02', '11:00', 'honoré');
  parti('gerard-2026-12-09-cl-bea-whatsapp', { type: 'gerard', genre: 'envie', clientId: 'cl-bea', quand: '2026-12-09T08:00:00Z', numeroCle: cle(T.bea) });
  await rappels();
  const l = ligne('pe-ap-pt-h-apres-whatsapp');
  dit('IIIH1 le facteur muet : le point d apres de Bea (sollicitee ce matin) se depose pour demain ; celui d Eva part',
    [0, 'en-attente', true, 1], [auNumero(T.bea), l?.statut, String(l?.partA ?? '').startsWith('2026-12-10'), auNumero(T.eva)]);
}

/* ── I : fete-de-couronne (non déployée), le facteur muet ── */
{
  a('2026-12-02T09:05:00Z');
  nouvelleBase(false);
  table('clients').push({ id: 'k-deux', branch_id: 'br-1', data: { name: 'Eli Banc', familyId: 'fo-f', branchId: 'br-1' } },
    { id: 'k-une', branch_id: 'br-1', data: { name: 'Nia Banc', familyId: 'fo-a', branchId: 'br-1' } });
  table('families').push({ id: 'fo-f', data: { payerClientId: 'cl-faith' } }, { id: 'fo-a', data: { payerClientId: 'cl-ama' } });
  rdv('ap-k2', 'k-deux', '2025-12-02', '10:00', 'honoré');
  rdv('ap-k1', 'k-une', '2025-12-02', '10:00', 'honoré');
  for (const id of ['ap-k1', 'ap-k2']) { const x = table('appointments').find((y) => y.id === id); if (x) x.data.serviceIds = ['sv-kids-vekpe']; }
  parti('env-inv-f1-wa-avis', { type: 'avis-google', clientId: 'cl-faith', invoiceId: 'inv-f1', quand: '2026-12-02T08:00:00Z', numeroCle: cle(T.faith) });
  await fete();
  dit('IIII1 la fete d un enfant au numero du parent deja sollicite ce jour s ecarte au plafond ; l autre part',
    [0, 'écarté', true, 1], [auNumero(T.faith), ligne('fc-k-deux-2026-whatsapp')?.statut, /plafond du jour/.test(String(ligne('fc-k-deux-2026-whatsapp')?.detail ?? '')), auNumero(T.ama)]);
}

/* ══ IV. CE QUE CHAQUE MODÈLE FAIT NAÎTRE ═════════════════════════════ */
{
  const t0 = VraieDate.parse('2026-11-20T18:00:00Z');
  const h = 3_600_000;
  const m = (numero: string, sens: string, dt: number, o: Record<string, unknown> = {}) => ({ numero, sens, quand: new VraieDate(t0 + dt).toISOString(), ...o });
  const fil = [
    m('0197000001', 'sortant', 0, { modele: 'vos_etoiles', etat: 'lu' }),
    m('+229 97 00 00 01', 'entrant', h, { texte: 'Merci beaucoup' }),
    m('2290197000001', 'entrant', 2 * h, { texte: 'super' }),
    m('0197000001', 'entrant', 48 * h, { texte: 'STOP' }),
    m('0197000001', 'sortant', 72 * h, { modele: 'point_apres_seance', etat: 'remis' }),
    m('0197000001', 'entrant', 72 * h + 80 * h, { texte: 'oui' }),
    m('0197000002', 'sortant', h, { modele: 'vos_etoiles', etat: 'non-remis' }),
    m('0197000002', 'entrant', 2 * h, { texte: 'Je veux un rendez-vous', canal: 'site' }),
    m('0197000003', 'entrant', 5 * h, { texte: 'stop' }),
    m('0197000004', 'sortant', 0, { modele: 'rappel_rdv', etat: 'lu' }),
    m('0197000004', 'entrant', 9 * 24 * h, { texte: 'STOP' }),
    m('0197000005', 'sortant', -40 * 24 * h, { modele: 'vos_etoiles', etat: 'lu' }),
  ];
  const r = mesureDesModeles(fil, t0 - 24 * h, t0 + 30 * 24 * h);
  const de = (modele: string) => r.lignes.find((l) => l.modele === modele);
  dit('IV1 les etoiles : 2 parties, 1 remise, 1 lue, 1 reponse (une seule, au dernier modele), 1 STOP dans les sept jours',
    { modele: 'vos_etoiles', partis: 2, remis: 1, lus: 1, repondus: 1, stops: 1 }, de('vos_etoiles'));
  dit('IV2 le point d apres : une reponse 80 heures plus tard ne compte pas', { modele: 'point_apres_seance', partis: 1, remis: 1, lus: 0, repondus: 0, stops: 0 }, de('point_apres_seance'));
  dit('IV3 un message du site n est pas une reponse ; un STOP neuf jours apres le dernier modele, ou sans modele, se compte a part',
    [{ modele: 'rappel_rdv', partis: 1, remis: 1, lus: 1, repondus: 0, stops: 0 }, 2], [de('rappel_rdv'), r.stopsSansModele]);
  dit('IV4 hors de la periode, un modele ne se compte pas ; le total additionne', [3, 4, 3, 2], [r.lignes.length, r.total.partis, r.total.remis, r.total.lus]);
  dit('IV5 une part en pour cent entier, rien sur zero', [50, null], [partSur(1, 2), partSur(1, 0)]);
  const depuis = '2026-11-20T00:00:00.000Z';
  dit('IV6 le plafond vu du journal : repoussees (dont celles qui attendent), ecartees ; un STOP ne se compte pas ici',
    { repoussees: 2, enAttente: 1, ecartees: 1 },
    bilanDuPlafond([
      { statut: 'en-attente', repousseLe: '2026-11-21T10:00:00Z', partAOrigine: '2026-11-21T09:00:00Z', plafond: { raison: 'plafond-du-jour' } },
      { statut: 'envoyé', repousseLe: '2026-11-22T10:00:00Z', partAOrigine: '2026-11-22T09:00:00Z', plafond: { raison: 'plafond-de-la-semaine' } },
      { statut: 'écarté', quand: '2026-11-23T10:00:00Z', silence: { raison: 'plafond-du-jour' } },
      { statut: 'écarté', quand: '2026-11-23T10:00:00Z', silence: { raison: 'stop' } },
      { statut: 'en-attente', repousseLe: '2026-11-01T10:00:00Z', plafond: { raison: 'plafond-du-jour' } },
    ], depuis));
}

console.log(`\n${n - ko}/${n} epreuves tenues${ko ? ` ; ${ko} en echec` : ''}.`);
