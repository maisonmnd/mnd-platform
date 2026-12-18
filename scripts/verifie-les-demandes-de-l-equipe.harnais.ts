/* LES DEMANDES DE L'EQUIPE A OPALE, EPROUVEES — 3 decembre 2026.
   `node scripts/verifie-les-demandes-de-l-equipe.mjs` ; `--prouve` remet
   chaque panne et chacune doit faire crier une epreuve.

   « Je veux avoir la possibilite de faire des demandes a Opale depuis nos
   numeros WhatsApp, du style : change le RDV de X du vendredi 4 decembre au
   samedi 5 decembre a 16 h » (Yeman).

     A. QUI peut demander ;
     B. LE TRI d'avant Claude ;
     C. LA LECTURE relue (dates, heures, geste) ;
     D. LES DATES ET LES HEURES dites, le calendrier ;
     E. LE NOM retrouve dans le code ;
     F. LE RENDEZ-VOUS designe ;
     G. LA CIBLE et LES PLACES LES PLUS PROCHES ;
     H. LES BOUTONS sans etat ;
     I. LES MOTS ;
     J. LA LETTRE : la fonction, sa copie, le webhook, le script de copie.

   Noms de clientes FICTIFS seulement (depot public). Sortie en ASCII. */
import { readFileSync } from 'node:fs';
import {
  CONSIGNE_DE_LA_DEMANDE, MODELE_DE_LA_DEMANDE, OUTIL_DE_LA_DEMANDE, PREFIXE_DE_LA_DEMANDE, TEXTE_ANNULE_DEM,
  accordDuNomDem, alerteDuDeplacementDem, calendrierDeLaDemande, cibleDuDeplacement, demandeLue, encoreAVenirDem, estUnBoutonDeLaDemande,
  estUneSuggestionDem, heureDeLaDemande, heureValideDem, idDuBoutonDeLaDemande, jourCourtDeLaDemande, jourDeCotonouDem, jourLongDeLaDemande,
  leRendezVousDeLaDemande, lisLeBoutonDeLaDemande, minutesDeCotonouDem, nomCourtDem, peutDemanderAOpale, placesLesPlusProchesDem,
  raisonDeLaPlaceDem, ressembleAUneDemande, ceQueRecoitLaClienteDem, cleDeLaConfirmation, deplaceParLEquipeRecemment, deplaceParElle, reconfirmeApresSonDeplacement, texteCestFaitDem, texteDesPlacesProchesDem, texteDesRendezVousTrouvesDem,
  texteDuRecapitulatifDem, texteIntrouvableDem, texteSansCibleDem, titreDePlaceDem, titreDuRendezVousDem,
  type DemandeLue, type RdvDeLaDemande,
  alerteDeLaPoseDem, cibleDeLaPoseDem, idDuBoutonDeLaPose, idDuRendezVousPoseDem, lesFichesNommeesDem, leRituelHabituelDem, leRituelNommeDem,
  lisLeBoutonDeLaPose, texteCestPoseDem, texteDeLaPoseImpossibleDem, texteDesFichesTrouveesDem, texteDesHeuresDuJourDem, texteDuRecapitulatifDeLaPoseDem,
  texteDuRituelIntrouvableDem, titreDeLaFicheDem,
} from '../src/shared/demandes-de-l-equipe-pur';

const ascii = (s: string): string => s.replace(/[«»]/g, '"').replace(/[’]/g, "'").replace(/→/g, '->').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e]/g, '?');
let ko = 0;
let vus = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown): void => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  vus += 1;
  if (!ok) ko += 1;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${ascii(nom)}${ok ? '' : ` -> ${ascii(String(JSON.stringify(obtenu)))}`}`);
  if (!ok) console.log(`       attendu ${ascii(String(JSON.stringify(attendu)))}`);
};
/* Le fichier LU (et non importe) : sa copie en panne quand le lanceur la donne. */
const lit = (rel: string): string => {
  const chemin = process.env.DEMANDES_PANNE_FICHIER === rel && process.env.DEMANDES_PANNE_COPIE ? process.env.DEMANDES_PANNE_COPIE : rel;
  return readFileSync(chemin, 'utf8').replace(/\r\n/g, '\n');
};

/* ══ A. QUI ═════════════════════════════════════════════════════════════ */
dit('A1 un praticien demande', true, peutDemanderAOpale('Praticien'));
dit('A2 la gerante demande', true, peutDemanderAOpale('Gérant·e'));
dit('A3 le maitre fondateur demande', true, peutDemanderAOpale('Maître fondateur'));
dit('A4 l agent d entretien ne demande pas', false, peutDemanderAOpale('Agent d’entretien'));
dit('A5 la stagiaire ne demande pas', false, peutDemanderAOpale('Stagière'));
dit('A6 un role vide ne demande pas', false, peutDemanderAOpale(''));
dit('A7 un role inconnu ne demande pas', false, peutDemanderAOpale('Comptable'));
dit('A8 la direction demande', true, peutDemanderAOpale('Direction'));

/* ══ B. LE TRI ══════════════════════════════════════════════════════════ */
dit('B1 la phrase de Yeman', true, ressembleAUneDemande('change le RDV de Awa du vendredi 4 decembre au samedi 5 decembre a 16h'));
dit('B2 l heure seule', true, ressembleAUneDemande('Le RDV de 15h aujourd’hui passe à 16h30'));
dit('B3 le prochain rendez-vous', true, ressembleAUneDemande('Fifi prochain RDV 7 janvier 14h'));
dit('B4 decaler sans le mot rdv', true, ressembleAUneDemande('décale Fifi à samedi 10h'));
dit('B5 un bonjour ne coute rien', false, ressembleAUneDemande('Bonjour'));
dit('B6 en route ne coute rien', false, ressembleAUneDemande('Je suis en route, j arrive'));
dit('B7 merci ne coute rien', false, ressembleAUneDemande('Merci beaucoup'));
dit('B8 la maison n est pas le mois de mai', false, ressembleAUneDemande('je passe à la maison vers 10h'));
dit('B9 un vocal transcrit', true, ressembleAUneDemande('Opale tu peux mettre le rendez-vous de Fifi mardi à 11 heures'));
dit('B10 une date chiffree', true, ressembleAUneDemande('rdv Awa le 09/12 a 10h'));

/* ══ C. LA LECTURE RELUE ════════════════════════════════════════════════ */
dit('C1 une lecture entiere', { geste: 'deplacer', cliente: 'Awa', depuisDate: '2026-12-04', versDate: '2026-12-05', versHeure: '16:00' },
  demandeLue({ geste: 'deplacer', cliente: '  Awa ', depuisDate: '2026-12-04', versDate: '2026-12-05', versHeure: '16:00' }));
dit('C2 une date qui n existe pas tombe', { geste: 'deplacer', cliente: 'Awa', versHeure: '09:30' },
  demandeLue({ geste: 'deplacer', cliente: 'Awa', versDate: '2026-02-30', versHeure: '9h30' }));
dit('C3 une heure hors du jour tombe', { geste: 'deplacer', cliente: 'Awa' }, demandeLue({ geste: 'deplacer', cliente: 'Awa', versHeure: '25:00' }));
dit('C4 un geste inconnu vaut aucune', 'aucune', demandeLue({ geste: 'annuler', cliente: 'Awa' })?.geste);
dit('C5 rien de lisible', null, demandeLue('deplacer'));
dit('C6 16h se lit 16:00', '16:00', heureValideDem('16h'));
dit('C7 le nom borne a 60 signes', 60, demandeLue({ geste: 'deplacer', cliente: 'A'.repeat(90) })?.cliente.length);
dit('C8 poser se lit, avec son rituel', { geste: 'poser', cliente: 'Fifi', versDate: '2027-01-07', versHeure: '14:00', rituel: 'reprise' },
  demandeLue({ geste: 'poser', cliente: 'Fifi', versDate: '2027-01-07', versHeure: '14:00', rituel: 'reprise' }));

/* ══ D. LES DATES ET LES HEURES ═════════════════════════════════════════ */
dit('D1 16 h', '16 h', heureDeLaDemande('16:00'));
dit('D2 9 h 30', '9 h 30', heureDeLaDemande('09:30'));
dit('D3 le jour long', 'vendredi 4 décembre 2026', jourLongDeLaDemande('2026-12-04'));
dit('D4 le premier du mois', 'mardi 1er décembre 2026', jourLongDeLaDemande('2026-12-01'));
dit('D5 le jour court sans annee', 'ven. 4 déc.', jourCourtDeLaDemande('2026-12-04', '2026-12-03'));
dit('D6 le jour court avec l annee suivante', 'jeu. 7 janv. 2027', jourCourtDeLaDemande('2027-01-07', '2026-12-03'));
{
  let trop = 0;
  for (let i = 0; i < 400; i += 1) {
    const iso = new Date(Date.UTC(2026, 11, 1) + i * 86_400_000).toISOString().slice(0, 10);
    for (const h of ['08:30', '10:00', '16:30', '23:45']) if (titreDePlaceDem({ date: iso, time: h }).length > 20) trop += 1;
  }
  dit('D7 aucun titre de place au-dela de 20 signes', 0, trop);
}
/* 3 decembre 2026, 23 h 30 UTC = 4 decembre 0 h 30 a Cotonou. */
const TARD = Date.parse('2026-12-03T23:30:00Z');
dit('D8 le jour de Cotonou passe minuit avant Londres', '2026-12-04', jourDeCotonouDem(TARD));
dit('D9 les minutes de Cotonou', 30, minutesDeCotonouDem(TARD));
{
  const MATIN = Date.parse('2026-12-03T08:00:00Z');
  const cal = calendrierDeLaDemande(MATIN).split('\n');
  dit('D10 le calendrier commence aujourd hui', '2026-12-03 : jeudi 3 décembre 2026 (aujourd’hui)', cal[0]);
  dit('D11 demain est dit', true, cal[1].endsWith('(demain)'));
  dit('D12 le samedi 5 decembre s y lit', true, cal.includes('2026-12-05 : samedi 5 décembre 2026'));
  dit('D12b le 7 janvier de l annee suivante aussi', true, cal.includes('2027-01-07 : jeudi 7 janvier 2027'));
  dit('D13 cent vingt jours apres aujourd hui', 121, cal.length);
  dit('D14 le calendrier part dans la consigne', true, lit('supabase/functions/whatsapp-automate/index.ts').includes('text: `${CONSIGNE_DE_LA_DEMANDE}\\n\\nLE CALENDRIER (Cotonou) :\\n${calendrierDeLaDemande(ms)}`'));
}

/* ══ E. LE NOM ══════════════════════════════════════════════════════════ */
dit('E1 le prenom exact', 3, accordDuNomDem('Awa', 'Awa Kossou'));
dit('E2 prenom et nom', 3, accordDuNomDem('awa kossou', 'Awa Kossou'));
dit('E3 le debut du nom', 2, accordDuNomDem('Awa Koss', 'Awa Kossou'));
dit('E4 une lettre de trop', 1, accordDuNomDem('Fiffi', 'Fifi Adjo'));
dit('E5 deux lettres echangees', 1, accordDuNomDem('Adjovi', 'Ajdovi Mensah'));
dit('E6 un autre nom', 0, accordDuNomDem('Rose', 'Awa Kossou'));
dit('E7 la civilite ne compte pas', 3, accordDuNomDem('Mme Awa', 'Awa Kossou'));
dit('E8 les lettres fon', 3, accordDuNomDem('Akosua', 'Akɔsua Dossou'));
dit('E9 le prenom d usage', 3, accordDuNomDem('Didi', 'Edwige Hounsa', 'Didi'));
dit('E10 trois lettres ne tolerent pas de faute', 0, accordDuNomDem('Ava', 'Awa Kossou'));
dit('E11 un nom vide', 0, accordDuNomDem('', 'Awa Kossou'));
dit('E12 le nom court', 'Awa K.', nomCourtDem('Awa Kossou'));
dit('E13 le nom court d un prenom seul', 'Fifi', nomCourtDem('Fifi'));
dit('E14 le nom court au prenom d usage', 'Didi H.', nomCourtDem('Edwige Hounsa', 'Didi'));

/* ══ F. LE RENDEZ-VOUS DESIGNE ══════════════════════════════════════════ */
const R = (o: Partial<RdvDeLaDemande> & { id: string }): RdvDeLaDemande => ({
  date: '2026-12-04', time: '10:00', status: 'confirmé', clientId: `c-${o.id}`, nom: 'Awa Kossou', updatedAt: '2026-12-01T10:00:00.000Z',
  master: 'Team', serviceIds: ['s1'], ...o,
});
const AUJ = '2026-12-03';
const MAINTENANT = 9 * 60;
const L = (o: Partial<DemandeLue>): DemandeLue => ({ geste: 'deplacer', cliente: '', ...o });
const RDVS: RdvDeLaDemande[] = [
  R({ id: 'a1', date: '2026-12-04', time: '10:00' }),
  R({ id: 'a2', date: '2026-12-11', time: '10:00', clientId: 'c-a1' }),
  R({ id: 'f1', date: '2026-12-05', time: '14:00', nom: 'Fifi Adjo' }),
  R({ id: 'f2', date: '2026-12-04', time: '16:00', nom: 'Fifi Mensah' }),
  R({ id: 'old', date: '2026-12-02', time: '10:00' }),
  R({ id: 'tot', date: AUJ, time: '08:30', nom: 'Rose Dah' }),
  R({ id: 'tard', date: AUJ, time: '15:00', nom: 'Rose Dah' }),
  R({ id: 'ann', date: '2026-12-06', time: '10:00', nom: 'Awa Kossou', status: 'annulé', clientId: 'c-x' }),
];
const plan = (o: Partial<DemandeLue>) => leRendezVousDeLaDemande({ lue: L(o), rdvs: RDVS, aujourdhui: AUJ, maintenantMin: MAINTENANT });
const ids = (p: ReturnType<typeof plan>): string[] => p.genre === 'un' ? [p.rdv.id] : p.genre === 'plusieurs' ? p.rdvs.map((r) => r.id) : [];
dit('F1 son prochain rendez-vous, sans jour dit', ['a1'], ids(plan({ cliente: 'Awa' })));
dit('F2 au jour dit', ['a2'], ids(plan({ cliente: 'Awa', depuisDate: '2026-12-11' })));
dit('F3 un annule ne se deplace pas', 'introuvable', plan({ cliente: 'Awa', depuisDate: '2026-12-06' }).genre);
dit('F4 un passe ne se deplace pas', 'introuvable', plan({ cliente: 'Awa', depuisDate: '2026-12-02' }).genre);
dit('F5 deux Fifi : on choisit', ['f2', 'f1'], ids(plan({ cliente: 'Fifi' })));
dit('F6 le nom entier tranche', ['f1'], ids(plan({ cliente: 'Fifi Adjo' })));
dit('F7 la meilleure note seulement', ['f1'], ids(plan({ cliente: 'Fifi Adjo', depuisDate: '2026-12-05' })));
dit('F8 aujourd hui, deja commence, ne se deplace pas', ['tard'], ids(plan({ cliente: 'Rose', depuisDate: AUJ })));
dit('F9 sans nom, le jour et l heure designent', ['tard'], ids(plan({ depuisDate: AUJ, depuisHeure: '15:00' })));
dit('F10 sans nom ni place : introuvable', 'introuvable', plan({ versDate: '2026-12-05' }).genre);
dit('F11 l heure dite tranche', ['f2'], ids(plan({ cliente: 'Fifi', depuisHeure: '16:00' })));
dit('F12 une heure qui ne repond pas ne perd pas la cliente', ['a1'], ids(plan({ cliente: 'Awa', depuisDate: '2026-12-04', depuisHeure: '11:00' })));
dit('F13 un inconnu', 'introuvable', plan({ cliente: 'Zoe' }).genre);
{
  const beaucoup = Array.from({ length: 6 }, (_, i) => R({ id: `m${i}`, nom: `Zelie N${i}`, clientId: `cm${i}`, date: `2026-12-${String(10 + i)}` }));
  const p = leRendezVousDeLaDemande({ lue: L({ cliente: 'Zelie' }), rdvs: beaucoup, aujourdhui: AUJ, maintenantMin: MAINTENANT });
  dit('F14 trois au plus a choisir', 3, p.genre === 'plusieurs' ? p.rdvs.length : 0);
}
{
  const deux = [R({ id: 'x1', nom: 'Awa Kossou' }), R({ id: 'x2', nom: 'Awa Kossoua', clientId: 'cx2', date: '2026-12-08' })];
  const p = leRendezVousDeLaDemande({ lue: L({ cliente: 'Awa Kossou' }), rdvs: deux, aujourdhui: AUJ, maintenantMin: MAINTENANT });
  dit('F17 le nom exact passe devant le nom a une lettre pres', ['x1'], ids(p));
}
dit('F15 encore a venir : en attente compte', true, encoreAVenirDem({ status: 'en attente', date: '2026-12-04', time: '10:00' }, AUJ, MAINTENANT));
dit('F16 encore a venir : honore ne compte pas', false, encoreAVenirDem({ status: 'honoré', date: '2026-12-04', time: '10:00' }, AUJ, MAINTENANT));

/* ══ G. LA CIBLE ET LES PLACES ══════════════════════════════════════════ */
const RDV = { date: '2026-12-04', time: '10:00' };
dit('G1 le jour et l heure', { ok: true, date: '2026-12-05', time: '16:00' }, cibleDuDeplacement(RDV, L({ versDate: '2026-12-05', versHeure: '16:00' }), AUJ, MAINTENANT));
dit('G2 le jour seul garde l heure', { ok: true, date: '2026-12-09', time: '10:00' }, cibleDuDeplacement(RDV, L({ versDate: '2026-12-09' }), AUJ, MAINTENANT));
dit('G3 l heure seule garde le jour', { ok: true, date: '2026-12-04', time: '16:30' }, cibleDuDeplacement(RDV, L({ versHeure: '16:30' }), AUJ, MAINTENANT));
dit('G4 rien de dit', { ok: false, pourquoi: 'sans-cible' }, cibleDuDeplacement(RDV, L({}), AUJ, MAINTENANT));
dit('G5 la meme place', { ok: false, pourquoi: 'meme-place' }, cibleDuDeplacement(RDV, L({ versHeure: '10:00' }), AUJ, MAINTENANT));
dit('G6 une heure deja passee aujourd hui', { ok: false, pourquoi: 'passee' }, cibleDuDeplacement(RDV, L({ versDate: AUJ, versHeure: '08:30' }), AUJ, MAINTENANT));
dit('G7 aujourd hui plus tard se peut', { ok: true, date: AUJ, time: '16:00' }, cibleDuDeplacement(RDV, L({ versDate: AUJ, versHeure: '16:00' }), AUJ, MAINTENANT));
dit('G8 un jour passe', { ok: false, pourquoi: 'passee' }, cibleDuDeplacement(RDV, L({ versDate: '2026-12-01' }), AUJ, MAINTENANT));
{
  const places = [
    { iso: '2026-12-06', heure: '16:00' }, { iso: '2026-12-05', heure: '10:00' }, { iso: '2026-12-05', heure: '17:00' },
    { iso: '2026-12-04', heure: '16:00' }, { iso: '2026-12-05', heure: '15:00' }, { iso: '2026-12-05', heure: '17:00' },
  ];
  const v = { date: '2026-12-05', time: '16:00' };
  dit('G9 le meme jour d abord, l heure la plus proche, plus tard avant plus tot', ['2026-12-05 17:00', '2026-12-05 15:00', '2026-12-05 10:00'],
    placesLesPlusProchesDem(places, v).map((p) => `${p.iso} ${p.heure}`));
  dit('G10 puis le jour apres avant le jour avant', ['2026-12-06 16:00', '2026-12-04 16:00'],
    placesLesPlusProchesDem(places.filter((p) => p.iso !== '2026-12-05'), v).map((p) => `${p.iso} ${p.heure}`));
  dit('G11 aucune place', [], placesLesPlusProchesDem([], v));
}

/* ══ H. LES BOUTONS ═════════════════════════════════════════════════════ */
{
  const d = { geste: 'deplacer' as const, rdvId: 'rdv-fdb0a4d5-d1fc-4bfc-bd99-5ed84e3ca5c7', date: '2026-12-05', time: '16:00', vuMs: Date.parse('2026-12-01T10:00:00.123Z') };
  const id = idDuBoutonDeLaDemande(d);
  dit('H1 le bouton Confirmer se relit', d, lisLeBoutonDeLaDemande(id));
  dit('H2 il commence par MND:EQ|', true, id.startsWith('MND:EQ|') && estUnBoutonDeLaDemande(id));
  dit('H3 256 signes au plus', true, id.length <= 256);
  dit('H4 annuler', { geste: 'annuler' }, lisLeBoutonDeLaDemande(idDuBoutonDeLaDemande({ geste: 'annuler' })));
  dit('H5 choisir, sans cible', { geste: 'choisir', rdvId: 'ap-x1' }, lisLeBoutonDeLaDemande(idDuBoutonDeLaDemande({ geste: 'choisir', rdvId: 'ap-x1' })));
  dit('H6 choisir, avec la cible', { geste: 'choisir', rdvId: 'ap-x1', date: '2026-12-05', time: '16:00' },
    lisLeBoutonDeLaDemande(idDuBoutonDeLaDemande({ geste: 'choisir', rdvId: 'ap-x1', date: '2026-12-05', time: '16:00' })));
  dit('H7 une heure abimee ne se lit pas', null, lisLeBoutonDeLaDemande('MND:EQ|D|ap-x1|2026-12-05|16h|1764583200000'));
  dit('H8 une date impossible ne se lit pas', null, lisLeBoutonDeLaDemande('MND:EQ|D|ap-x1|2026-02-30|16:00|1764583200000'));
  dit('H9 un rendez-vous au nom etrange ne se lit pas', null, lisLeBoutonDeLaDemande('MND:EQ|D|ap x1|2026-12-05|16:00|1764583200000'));
  dit('H10 sans son instant, rien', null, lisLeBoutonDeLaDemande('MND:EQ|D|ap-x1|2026-12-05|16:00'));
  dit('H11 un bouton d Opale n en est pas un', null, lisLeBoutonDeLaDemande('MND:place|2026-12-05|16:00'));
  dit('H12 le prefixe', 'MND:EQ|', PREFIXE_DE_LA_DEMANDE);
  dit('H13 le titre d un rendez-vous a choisir', '1 · ven. 4 déc. 10 h', titreDuRendezVousDem({ date: '2026-12-04', time: '10:00' }, 1));
}

/* ══ I. LES MOTS ════════════════════════════════════════════════════════ */
{
  const recap = texteDuRecapitulatifDem({ qui: 'Awa K.', rituel: 'SÍNSIN™ Essentiel', de: { date: '2026-12-04', time: '10:00' }, vers: { date: '2026-12-05', time: '16:00' }, aujourdhui: AUJ });
  dit('I1 le recapitulatif dit les deux places', true, recap.includes('ven. 4 déc. 10 h → sam. 5 déc. 16 h.'));
  dit('I2 le recapitulatif dit Confirmer', true, recap.includes('« Confirmer »'));
  dit('I3 en attente se dit', true, texteDuRecapitulatifDem({ qui: 'Awa K.', rituel: '', de: RDV, vers: { date: '2026-12-05', time: '16:00' }, aujourdhui: AUJ, enAttente: true }).includes('en attente de son oui'));
  dit('I4 une proposition se dit', true, texteDuRecapitulatifDem({ qui: 'Awa K.', rituel: '', de: RDV, vers: { date: '2026-12-05', time: '16:00' }, aujourdhui: AUJ, suggere: true }).includes('proposition de la Maison'));
  dit('I5 c est fait : sa confirmation part a la nouvelle date', 'C’est fait : le rendez-vous de Awa K. est déplacé au samedi 5 décembre 2026 à 16 h.\nLa Maison lui envoie sa confirmation à la nouvelle date sur WhatsApp.',
    texteCestFaitDem({ qui: 'Awa K.', vers: { date: '2026-12-05', time: '16:00' }, cliente: 'confirmation' }));
  dit('I6 en attente : rien ne part, l equipe le sait', true,
    texteCestFaitDem({ qui: 'Awa K.', vers: { date: '2026-12-05', time: '16:00' }, cliente: 'en-attente' }).includes('rien ne lui est envoyé. Prévenez-la'));
  dit('I7 une proposition : sa proposition a la nouvelle date', true,
    texteCestFaitDem({ qui: 'Awa K.', vers: { date: '2026-12-05', time: '16:00' }, cliente: 'proposition' }).includes('elle reçoit la proposition à la nouvelle date'));
  dit('I7b ce qu elle recoit : confirme', 'confirmation', ceQueRecoitLaClienteDem({ status: 'confirmé' }));
  dit('I7c ce qu elle recoit : en attente', 'en-attente', ceQueRecoitLaClienteDem({ status: 'en attente' }));
  dit('I7d ce qu elle recoit : une proposition', 'proposition', ceQueRecoitLaClienteDem({ status: 'confirmé', suggereLe: '2026-12-01T10:00:00Z' }));
  dit('I7e ce qu elle recoit : la Maison la previent elle-meme', 'sans-confirmation', ceQueRecoitLaClienteDem({ status: 'confirmé', sansConfirmation: true }));
  dit('I8 les places proches disent pourquoi', true, texteDesPlacesProchesDem({ qui: 'Awa K.', voulue: { date: '2026-12-05', time: '16:00' }, raison: 'creneau_pris', places: 2 }).includes('la place est prise'));
  dit('I9 sans place proche, on demande un autre jour', true, texteDesPlacesProchesDem({ qui: 'Awa K.', voulue: { date: '2026-12-05', time: '16:00' }, raison: 'creneau_ferme', places: 0 }).includes('autre jour'));
  dit('I10 introuvable nomme la recherche et le jour', 'Je ne trouve aucun rendez-vous à venir de « Zoe » le vendredi 4 décembre 2026. Écrivez son prénom et son nom comme sur sa fiche, et le jour de son rendez-vous.',
    texteIntrouvableDem({ cherche: 'Zoe', depuisDate: '2026-12-04' }));
  dit('I11 sans cible, on demande ou', true, texteSansCibleDem({ qui: 'Awa K.', de: RDV, pourquoi: 'sans-cible', aujourdhui: AUJ }).startsWith('À quel jour et à quelle heure'));
  dit('I12 plusieurs, numerotes', true, texteDesRendezVousTrouvesDem({ cherche: 'Fifi', rdvs: [RDVS[3], RDVS[2]], aujourdhui: AUJ }).includes('\n1. Fifi M., ven. 4 déc. 16 h\n2. Fifi A., sam. 5 déc. 14 h'));
  dit('I13 hors ouverture se dit', true, raisonDeLaPlaceDem('creneau_hors_ouverture').includes('8 h 30'));
  dit('I14 annuler', 'Rien n’a changé.', TEXTE_ANNULE_DEM);
  const alerte = alerteDuDeplacementDem({ parQui: 'Gérard', prenom: 'Awa', vers: { date: '2026-12-05', time: '16:00' } });
  dit('I15 l alerte : qui, le prenom, la place, rien d autre', { titre: 'Rendez-vous déplacé par Gérard', corps: 'Awa, samedi 5 décembre 2026 à 16 h', url: '/trone/#/calendrier' }, alerte);
  dit('I16 une proposition non acceptee', true, estUneSuggestionDem({ status: 'confirmé', suggereLe: '2026-12-01T10:00:00Z' }));
  dit('I17 une proposition acceptee n en est plus une', false, estUneSuggestionDem({ status: 'confirmé', suggereLe: '2026-12-01T10:00:00Z', confirmeeParLaClienteLe: '2026-12-02T10:00:00Z' }));
  dit('I18 un rendez-vous ordinaire', false, estUneSuggestionDem({ status: 'confirmé' }));
}

/* ══ J. LA LETTRE ═══════════════════════════════════════════════════════ */
{
  const FN = lit('supabase/functions/whatsapp-automate/index.ts');
  const PUR = lit('src/shared/demandes-de-l-equipe-pur.ts');
  const entre = (src: string, nom: string): string | null => {
    const ouvre = `/* ⟨${nom}⟩ */\n`;
    const i = src.indexOf(ouvre);
    const k = src.indexOf(`\n/* ⟨/${nom}⟩ */`, i);
    return i < 0 || k < 0 ? null : src.slice(i + ouvre.length, k);
  };
  const corpsDe = (nom: string): string => {
    const i = FN.indexOf(`async function ${nom}(`);
    if (i < 0) return '';
    const k = FN.indexOf('\n}\n', i);
    return FN.slice(i, k);
  };
  dit('J1 la copie de la fonction est l original', true, entre(PUR, 'demandes-de-l-equipe') !== null && entre(FN, 'demandes-de-l-equipe') === entre(PUR, 'demandes-de-l-equipe'));
  dit('J2 le script de copie la connait', true, lit('scripts/terminer-copie-serveur.mjs').includes("{ bloc: 'demandes-de-l-equipe', source: 'src/shared/demandes-de-l-equipe-pur.ts', cibles: ['supabase/functions/whatsapp-automate/index.ts'] }"));
  const servir = corpsDe('servirLeNumero');
  const iDemande = servir.indexOf('const demande = await laDemandeDeLEquipe(sb, o, docs);');
  dit('J3 la demande passe avant Opale et l interrupteur', true, iDemande > 0 && iDemande < servir.indexOf('opaleSert(') && iDemande < servir.indexOf('numeroServi('));
  dit('J4 seulement pour le tiroir equipe', true, servir.includes("if (o.tiroir === 'equipe') {\n    const demande = await laDemandeDeLEquipe(sb, o, docs);\n    if (demande) return demande;\n  }"));
  const laDemande = corpsDe('laDemandeDeLEquipe');
  /* Lot 3b : la réponse à « quelle référence ? » passe aussi le tri (une déclaration qui l'attend). */
  dit('J5 hors demande, le chemin d avant', true, laDemande.includes('const demandeOuArgent = ressembleAUneDemande(texte) || ressembleAUnEncaissement(texte);')
    && laDemande.includes('if (boutons.length === 0 && !attend && !demandeOuArgent) return null;') && laDemande.includes("if (!lue || lue.geste === 'aucune') return null;"));
  dit('J6 un numero sans droit ne demande rien', true, laDemande.includes('if (!qui || !peutDemanderAOpale(qui.role)) {'));
  dit('J7 les messages pris sous condition', true, corpsDe('prendsLesMessagesWa').includes(".eq('id', id).is('data->>demandeDeLEquipe', null).select('id');"));
  dit('J8 deux appels : un seul repond', true, laDemande.includes("if (pris.length === 0) { dis('demande · deja prise par un autre appel'); return { pris: true }; }"));
  const lecture = corpsDe('litLaDemandeWa');
  dit('J9 Claude ne recoit que le texte', true, lecture.includes("messages: [{ role: 'user', content: texte.slice(0, 1500) }],") && !/rdvs|noms|fiches|clients/.test(lecture));
  dit('J10 un seul outil, force', true, lecture.includes('tool_choice: { type: \'tool\', name: OUTIL_DE_LA_DEMANDE.name },'));
  dit('J11 le modele de la demande', 'claude-haiku-5-5', MODELE_DE_LA_DEMANDE);
  dit('J12 l outil lit le geste et la cliente', ['geste', 'cliente'], OUTIL_DE_LA_DEMANDE.input_schema.required);
  dit('J13 la consigne : mon rendez-vous n est pas une demande', true, CONSIGNE_DE_LA_DEMANDE.includes('« mon rendez-vous »'));
  const deplace = corpsDe('deplaceParLEquipeWa');
  dit('J14 Confirmer relit le rendez-vous et son instant', true, deplace.includes('if (Date.parse(r.rdv.updatedAt) !== b.vuMs) return { ok: false, raison: \'modifie\', r };'));
  dit('J15 la place rejugee avant d ecrire', true, deplace.indexOf('laPlaceTientPourLeMaitreWa(') > 0 && deplace.indexOf('laPlaceTientPourLeMaitreWa(') < deplace.indexOf(".update({ data: apres })")
    && deplace.includes('if (!place.ok) return { ok: false, raison: place.erreur, r };'));
  dit('J16 l ecriture sous condition', true, deplace.includes(".eq('id', r.rdv.id).eq('updated_at', r.rdv.updatedAt).select('id');"));
  dit('J17 signe equipe, avec qui', true, deplace.includes("deplacePar: 'equipe',") && deplace.includes('deplaceParStaffId: c.qui.staffId'));
  dit('J18 au journal des gestes', true, deplace.includes(".from('journal_gestes').upsert("));
  /* Lot 1b : l'automate n'écrit plus à la cliente ; confirmation-rdv la confirme à la nouvelle place. */
  dit('J19 l automate n ecrit plus a la cliente', true, !FN.includes('laClienteDuDeplacementWa') && !FN.includes('texteALaClienteDem'));
  dit('J20 le C est fait dit ce qu elle recoit', true, corpsDe('joueLeBoutonDeLaDemandeWa').includes('const cliente = ceQueRecoitLaClienteDem(v.r.data);'));
  const CONFR = lit('supabase/functions/confirmation-rdv/index.ts');
  dit('J21 confirmation-rdv voit le deplacement de l equipe', true,
    CONFR.includes('      || deplaceParLEquipeRecemment(a, maintenant, FENETRE_MS)));'));
  dit('J21b chaque cle de confirmation passe par cleDeLaConfirmation', true,
    /* 22 depuis le 18 décembre 2026 : le push du foyer vers la payeuse lit la clé une fois de plus. */
    !/conf-\$\{a\.id\}-/.test(CONFR) && !/conf-\$\{t\.id\}-/.test(CONFR) && (CONFR.match(/conf-\$\{cleDeLaConfirmation\(a\)\}-/g) ?? []).length === 22);
  dit('J21c la copie dans confirmation-rdv est l original', true,
    entre(PUR, 'confirmation-du-deplacement') !== null && entre(CONFR, 'confirmation-du-deplacement') === entre(PUR, 'confirmation-du-deplacement'));
  dit('J21d le script de copie la connait', true, lit('scripts/terminer-copie-serveur.mjs').includes("{ bloc: 'confirmation-du-deplacement', source: 'src/shared/demandes-de-l-equipe-pur.ts', cibles: ['supabase/functions/confirmation-rdv/index.ts'] }"));
  /* Un lot plus récent peut passer devant (Maison MND at your home, 8 décembre 2026) : la version du 3 décembre reste au-dessus de celle de d6. */
  dit('J21e la version de confirmation-rdv passe par-dessus celle de d6', true, /const VERSION = '[^']*2026-12-03-[a-z] · [^']*2026-12-02-a · suggérer un rendez-vous/.test(CONFR));
  const bouton = corpsDe('joueLeBoutonDeLaDemandeWa');
  dit('J22 la direction alertee apres un deplacement', true, bouton.includes('return { pris: true, alerte: alerteDuDeplacementDem('));
  dit('J23 le jour meme permis a une heure a venir', true, corpsDe('recapituleLeDeplacementWa').includes('{ date: r.rdv.date, time: r.rdv.time }, c.ms, true);'));
  dit('J24 la version du jour', true, /const VERSION = '[^']*2026-12-03-[a-z] · les demandes de l equipe a Opale, lot 1 :/.test(FN));
  /* Le webhook confie les boutons des demandes a l automate : aucun de ses filtres ne les avale. */
  const WEB = lit('supabase/functions/whatsapp-webhook/index.ts');
  dit('J25 le webhook ne filtre pas MND:EQ|', false, /MND:EQ/.test(WEB));
  dit('J26 le tour d Opale n avale pas ces boutons avant la demande', true, FN.indexOf('const demande = await laDemandeDeLEquipe(sb, o, docs);') < FN.indexOf('const r = await unTourDOpale(sb, o, docs, reglage, maisonDOpale, essai);'));
}

/* ══ K. LOT 2 : POSER LE PROCHAIN RENDEZ-VOUS ═══════════════════════════ */
{
  const FICHES = [
    { id: 'c1', nom: 'Awa Kossou' }, { id: 'c2', nom: 'Awa Kossoua' }, { id: 'c3', nom: 'Fifi Adjo' }, { id: 'c4', nom: 'Awa Dah' },
  ];
  dit('K1 la fiche au nom exact', ['c1'], lesFichesNommeesDem('Awa Kossou', FICHES).map((f) => f.id));
  dit('K2 un prenom seul : on choisit', ['c1', 'c2', 'c4'], lesFichesNommeesDem('Awa', FICHES).map((f) => f.id));
  dit('K3 personne', [], lesFichesNommeesDem('Zoe', FICHES));
  dit('K3b sans nom, personne', [], lesFichesNommeesDem('Mme', FICHES));
  const SERVICES = [
    { id: 's-rep', name: 'SÍNSIN™ Essentiel · La Reprise', enClair: 'resserrage des racines' },
    { id: 's-lav', name: 'KLƆKLƆ™ Essentiel · Le Lavage', enClair: 'lavage doux' },
    { id: 's-arch', name: 'Reprise ancienne', archived: true },
    { id: 's-off', name: 'Reprise du soir', enabled: false },
  ];
  dit('K4 la reprise, sans l archivee ni l eteinte', { ok: true, id: 's-rep' }, leRituelNommeDem('reprise', SERVICES));
  dit('K5 le lavage, ecrit en fon ou non', { ok: true, id: 's-lav' }, leRituelNommeDem('kloklo', SERVICES));
  dit('K6 le resserrage, par ses mots en clair', { ok: true, id: 's-rep' }, leRituelNommeDem('resserrage', SERVICES));
  dit('K7 un rituel inconnu', { ok: false, pourquoi: 'inconnu', noms: [] }, leRituelNommeDem('coloration', SERVICES));
  dit('K8 deux reprises : on ne devine pas', false, leRituelNommeDem('reprise', [...SERVICES, { id: 's-rep2', name: 'SÍNSIN™ Prestige · La Reprise' }]).ok);
  const SIENS = [
    { date: '2026-11-20', time: '10:00', status: 'honoré', serviceIds: ['s-old'] },
    { date: '2026-11-28', time: '10:00', status: 'honoré', serviceIds: ['s-last'] },
    { date: '2026-12-01', time: '10:00', status: 'annulé', serviceIds: ['s-ann'] },
    { date: '2027-01-15', time: '10:00', status: 'confirmé', serviceIds: ['s-futur'] },
  ];
  dit('K9 son dernier rendez-vous passe, pas l annule ni le futur', ['s-last'], leRituelHabituelDem(SIENS, AUJ));
  dit('K10 son rendez-vous du jour d abord', ['s-jour'], leRituelHabituelDem([...SIENS, { date: AUJ, time: '09:00', status: 'honoré', serviceIds: ['s-jour'] }], AUJ));
  dit('K11 rien de connu', [], leRituelHabituelDem([{ date: '2026-12-01', time: '10:00', status: 'annulé', serviceIds: ['s-ann'] }], AUJ));
  const P = (o: Partial<DemandeLue>) => cibleDeLaPoseDem({ geste: 'poser', cliente: 'Awa', ...o }, AUJ);
  dit('K12 sans jour', { ok: false, pourquoi: 'sans-jour' }, P({ versHeure: '14:00' }));
  dit('K13 un jour passe', { ok: false, pourquoi: 'passee', date: '2026-12-01' }, P({ versDate: '2026-12-01', versHeure: '14:00' }));
  dit('K14 aujourd hui se pose au Trone', { ok: false, pourquoi: 'aujourdhui', date: AUJ }, P({ versDate: AUJ, versHeure: '16:00' }));
  dit('K15 un jour sans heure', { ok: false, pourquoi: 'sans-heure', date: '2027-01-07' }, P({ versDate: '2027-01-07' }));
  dit('K16 le jour et l heure', { ok: true, date: '2027-01-07', time: '14:00' }, P({ versDate: '2027-01-07', versHeure: '14:00' }));
  const pose = { geste: 'poser' as const, clientId: '00000000-1111-4222-8333-444444444444', date: '2027-01-07', time: '14:00', serviceIds: ['sv-fictif-a', 'x1fictif2b'] };
  dit('K17 le bouton Confirmer d une pose se relit', pose, lisLeBoutonDeLaPose(idDuBoutonDeLaPose(pose)));
  dit('K18 il tient en 256 signes', true, idDuBoutonDeLaPose(pose).length <= 256);
  dit('K19 la fiche choisie, la cible en chemin', { geste: 'fiche', clientId: 'c1', date: '2027-01-07', serviceIds: ['s-rep'] },
    lisLeBoutonDeLaPose(idDuBoutonDeLaPose({ geste: 'fiche', clientId: 'c1', date: '2027-01-07', serviceIds: ['s-rep'] })));
  dit('K20 une pose sans rituel ne se lit pas', null, lisLeBoutonDeLaPose('MND:EQ|P|c1|2027-01-07|14:00|-'));
  dit('K21 une prestation au nom etrange ne se lit pas', null, lisLeBoutonDeLaPose('MND:EQ|P|c1|2027-01-07|14:00|s rep'));
  dit('K22 cinq prestations, c est trop', null, lisLeBoutonDeLaPose('MND:EQ|P|c1|2027-01-07|14:00|a,b,c,d,e'));
  dit('K23 un bouton de deplacement n est pas une pose', null, lisLeBoutonDeLaPose('MND:EQ|D|ap-x1|2026-12-05|16:00|1764583200000'));
  dit('K24 une pose n est pas un deplacement', null, lisLeBoutonDeLaDemande(idDuBoutonDeLaPose(pose)));
  const idA = idDuRendezVousPoseDem({ clientId: 'c1', date: '2027-01-07', time: '14:00', serviceIds: ['a', 'b'] });
  dit('K25 l identifiant d une pose : le meme pour la meme demande', idA, idDuRendezVousPoseDem({ clientId: 'c1', date: '2027-01-07', time: '14:00', serviceIds: ['b', 'a'] }));
  dit('K26 une autre heure, un autre rendez-vous', false, idA === idDuRendezVousPoseDem({ clientId: 'c1', date: '2027-01-07', time: '15:00', serviceIds: ['a', 'b'] }));
  dit('K27 le verrou veut rdv-', true, idA.startsWith('rdv-wa-eq-'));
  const recap = texteDuRecapitulatifDeLaPoseDem({ qui: 'Awa K.', rituel: 'SÍNSIN™ Essentiel', vers: { date: '2027-01-07', time: '14:00' }, aujourdhui: AUJ, habituel: true });
  dit('K28 le recapitulatif dit le rituel habituel, la place, l equipe et Confirmer', true,
    recap.includes('(son rituel habituel)') && recap.includes('jeu. 7 janv. 2027 14 h, avec l’équipe.') && recap.includes('« Confirmer »'));
  dit('K29 c est pose', 'C’est fait : rendez-vous posé pour Awa K. le jeudi 7 janvier 2027 à 14 h, avec l’équipe. Elle reçoit sa confirmation sur WhatsApp.',
    texteCestPoseDem({ qui: 'Awa K.', vers: { date: '2027-01-07', time: '14:00' } }));
  dit('K30 les heures du jour', true, texteDesHeuresDuJourDem({ qui: 'Awa K.', date: '2027-01-07', heures: 4 }).includes('à quelle heure ?'));
  dit('K31 un jour plein', true, texteDesHeuresDuJourDem({ qui: 'Awa K.', date: '2027-01-07', heures: 0 }).includes('plus d’heure libre'));
  dit('K32 aujourd hui se dit', true, texteDeLaPoseImpossibleDem({ qui: 'Awa K.', pourquoi: 'aujourdhui' }).includes('au Trône'));
  dit('K33 sans rituel, on demande', true, texteDeLaPoseImpossibleDem({ qui: 'Awa K.', pourquoi: 'sans-rituel' }).includes('prochain RDV 7 janvier 14h, reprise'));
  dit('K34 deux rituels nommes', true, texteDuRituelIntrouvableDem({ nomme: 'reprise', noms: ['SÍNSIN™ Essentiel', 'SÍNSIN™ Prestige'] }).includes('plusieurs rituels'));
  dit('K35 les fiches a choisir', true, texteDesFichesTrouveesDem({ cherche: 'Awa', fiches: FICHES.slice(0, 2) }).includes('\n1. Awa Kossou\n2. Awa Kossoua'));
  dit('K36 le titre d une fiche', '1 · Awa K.', titreDeLaFicheDem(FICHES[0], 1));
  dit('K37 l alerte d une pose', { titre: 'Rendez-vous posé par Nassim', corps: 'Awa, jeudi 7 janvier 2027 à 14 h', url: '/trone/#/calendrier' },
    alerteDeLaPoseDem({ parQui: 'Nassim', prenom: 'Awa', vers: { date: '2027-01-07', time: '14:00' } }));
  dit('K38 la consigne : un encaissement et un prochain rendez-vous, c est poser', true, CONSIGNE_DE_LA_DEMANDE.includes('« 20000F Momo ») et un prochain rendez-vous est « poser »'));

  const FN = lit('supabase/functions/whatsapp-automate/index.ts');
  const corpsDe = (nom: string): string => {
    const i = FN.indexOf(`async function ${nom}(`);
    if (i < 0) return '';
    return FN.slice(i, FN.indexOf('\n}\n', i));
  };
  const laDemande = corpsDe('laDemandeDeLEquipe');
  dit('J27 un bouton de pose se joue avant un bouton de deplacement', true,
    laDemande.includes('if (pose) return await joueLeBoutonDeLaPoseWa(c, pose);') && laDemande.indexOf('lisLeBoutonDeLaPose(id)') < laDemande.indexOf('lisLeBoutonDeLaDemande(id)'));
  dit('J28 poser va a la pose', true, laDemande.includes("if (lue.geste === 'poser') return await proposeLaPoseWa(c, lue);"));
  const poser = corpsDe('poseParLEquipeWa');
  dit('J29 le verrou, sur Team, sans ligne de confirmation (confirmation-rdv confirme)', true,
    poser.includes("c.sb.rpc('pose_si_libre', { p_rdv: rdv, p_maitres: [MAITRE_QUI_PARTAGE], p_demande: null, p_envoi: null });"));
  dit('J30 confirme, source trone, signe de qui', true,
    poser.includes("status: 'confirmé', source: 'trone', creeLe: maintenant,") && poser.includes('poseePar: c.qui.prenom, poseeParStaffId: c.qui.staffId,'));
  dit('J31 la place rejugee avant le verrou', true,
    poser.includes('if (!place.ok) return await proposeLesPlacesDeLaPoseWa(c, f, lu, serviceIds, dureeMin, { date: b.date, time: b.time }, place.erreur);')
    && poser.indexOf('laPlaceTientPourLeMaitreWa(') < poser.indexOf("rpc('pose_si_libre'"));
  dit('J32 l identifiant de la demande', true, poser.includes('const id = idDuRendezVousPoseDem({ clientId: f.id, date: b.date, time: b.time, serviceIds });'));
  dit('J33 la direction alertee d une vraie pose seulement', true, poser.includes("if (v.ok === true && v.verdict === 'pose') {") && (poser.match(/alerteDeLaPoseDem\(/g) ?? []).length === 1);
  dit('J34 plus de trois heures : une liste', true, corpsDe('recapituleLaPoseWa').includes("forme: 'liste', etape: 'recap', corps, bouton: 'Choisir l’heure',"));
  /* confirmation-rdv voit une pose de l'equipe : confirmee, une fiche, a venir, posee a l'instant (la trace de la base). */
  const CONF = lit('supabase/functions/confirmation-rdv/index.ts');
  dit('J35 confirmation-rdv confirme un rendez-vous confirme, a une fiche, a venir', true,
    CONF.includes("): boolean => a.status === 'confirmé' && !!a.clientId && momentDuRdv(a) > maintenantMs;"));
  dit('J36 confirmation-rdv lit l heure de pose pour la source trone', true,
    CONF.includes("if (a.source === 'site' || a.source === 'whatsapp') return true;\n  const pose = Date.parse(poseLe ?? a.creeLe ?? '');"));
}

/* ══ L. LOT 1b : LA CONFIRMATION A LA NOUVELLE PLACE ════════════════════ */
{
  const MAINT = Date.parse('2026-12-03T11:00:00Z');
  const DEUX_H = 2 * 60 * 60 * 1000;
  dit('L1 un deplacement de l equipe il y a dix minutes', true, deplaceParLEquipeRecemment({ deplacePar: 'equipe', deplaceLe: '2026-12-03T10:50:00.000Z' }, MAINT, DEUX_H));
  dit('L2 un deplacement de l equipe d hier', false, deplaceParLEquipeRecemment({ deplacePar: 'equipe', deplaceLe: '2026-12-02T10:50:00.000Z' }, MAINT, DEUX_H));
  dit('L3 un deplacement du site', false, deplaceParLEquipeRecemment({ deplacePar: 'site', deplaceLe: '2026-12-03T10:50:00.000Z' }, MAINT, DEUX_H));
  dit('L4 un deplacement d Opale', false, deplaceParLEquipeRecemment({ deplacePar: 'whatsapp', deplaceLe: '2026-12-03T10:50:00.000Z' }, MAINT, DEUX_H));
  dit('L5 une horloge d une heure en avance', false, deplaceParLEquipeRecemment({ deplacePar: 'equipe', deplaceLe: '2026-12-03T12:00:00.000Z' }, MAINT, DEUX_H));
  dit('L6 la cle d un rendez-vous ordinaire', 'ap-x1', cleDeLaConfirmation({ id: 'ap-x1', date: '2026-12-11', time: '15:00' }));
  dit('L7 la cle d un rendez-vous deplace par l equipe', 'ap-x1-202612111500', cleDeLaConfirmation({ id: 'ap-x1', date: '2026-12-11', time: '15:00', deplacePar: 'equipe' }));
  dit('L8 une autre place, une autre cle', false,
    cleDeLaConfirmation({ id: 'ap-x1', date: '2026-12-11', time: '15:00', deplacePar: 'equipe' }) === cleDeLaConfirmation({ id: 'ap-x1', date: '2026-12-12', time: '15:00', deplacePar: 'equipe' }));
  dit('L9 un jour illisible garde la cle d avant', 'ap-x1', cleDeLaConfirmation({ id: 'ap-x1', date: '11/12', time: '15:00', deplacePar: 'equipe' }));

  /* DEPLACE PAR ELLE, PUIS RECONFIRME (10 decembre 2026). */
  const T = Date.parse('2026-12-10T09:00:00Z');
  const elle = { id: 'ap-m1', date: '2026-12-10', time: '11:00', deplaceeDe: { date: '2026-12-30', time: '10:00' } };
  dit('M1 deplacee par elle : deplaceeDe porte une date', [true, false, false, false],
    [deplaceParElle(elle), deplaceParElle({ deplaceeDe: null }), deplaceParElle({ deplaceeDe: {} }), deplaceParElle({})]);
  dit('M2 sa cle porte la nouvelle place', 'ap-m1-202612101100', cleDeLaConfirmation(elle));
  dit('M3 une autre place qu elle choisit, une autre cle', false,
    cleDeLaConfirmation(elle) === cleDeLaConfirmation({ ...elle, date: '2026-12-11' }));
  dit('M4 reconfirmee il y a une heure : sa confirmation repart', true,
    reconfirmeApresSonDeplacement(elle, new Date(T - 3_600_000).toISOString(), T, 2 * 3_600_000));
  dit('M5 reconfirmee il y a trois heures, ou jamais : rien', [false, false],
    [reconfirmeApresSonDeplacement(elle, new Date(T - 3 * 3_600_000).toISOString(), T, 2 * 3_600_000), reconfirmeApresSonDeplacement(elle, undefined, T, 2 * 3_600_000)]);
  dit('M6 jamais deplacee : la regle ne la touche pas, sa cle reste nue', [false, 'ap-m2'],
    [reconfirmeApresSonDeplacement({}, new Date(T).toISOString(), T, 2 * 3_600_000), cleDeLaConfirmation({ id: 'ap-m2', date: '2026-12-10', time: '11:00' })]);
  dit('M7 confirmation-rdv lit le passage a confirme dans les traces, et ne laisse pas le raccourci du site la reveiller', true,
    lit('supabase/functions/confirmation-rdv/index.ts').includes("if (r.apres?.status === 'confirmé' && r.avant?.status !== 'confirmé') m.set(r.piece_id, r.fait_le);")
      && lit('supabase/functions/confirmation-rdv/index.ts').includes('? reconfirmeApresSonDeplacement(a, confirmes.get(a.id), maintenant, FENETRE_MS)'));
}

console.log(`\n${vus - ko} / ${vus} epreuves tiennent.`);
if (ko > 0) process.exit(1);
