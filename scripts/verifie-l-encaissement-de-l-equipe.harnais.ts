/* L'ENCAISSEMENT PAR L'EQUIPE, EPROUVE — 3 decembre 2026 (lot 3 des
   demandes de l'equipe a Opale).
   `node scripts/verifie-l-encaissement-de-l-equipe.mjs` ; `--prouve` remet
   chaque panne et chacune doit faire crier une epreuve. Avec BANC_PGLITE
   (un dossier qui porte node_modules/@electric-sql/pglite), la 0271 se joue.

     A. LA LECTURE de l'argent, relue ;
     B. LE TRI d'avant Claude ;
     C. LE RENDEZ-VOUS du jour ;
     D. LA PIECE et son reste (jumeau de resteDeLaPieceDeLaFin) ;
     E. LE PARTAGE : juste, surplus, manque, remise a 50 %, une seule, deja regle ;
     F. LES BOUTONS sans etat ;
     G. LES MOTS ;
     H. LE POSTE qui prepare ;
     I. LA LETTRE : la copie, la fonction, le poste, le TPE de poche ;
     J. LA 0271 dans PGlite.

   Noms FICTIFS seulement (depot public). Sortie en ASCII. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  ATTENTE_DU_POSTE_MS, ETATS_OUVERTS_ENC, MONTANT_MAX_ENC, TEXTE_AUCUN_TRONE_ENC, TEXTE_LIEN_PAS_VU_ENC,
  alerteDeLEncaissementEnc, encaissementAPreparer, encaissementLu, estUnIdDEncaissement, francsEnc, heureDeCotonouEnc,
  idDeLEncaissement, idDuBoutonDeLEncaissement, laPieceDuRdvEnc, leRendezVousDuJourEnc, lisLeBoutonDeLEncaissement,
  moyenARemettreEnc, partageDeLaDeclaration, plafondDeLaRemiseEnc, ressembleAUnEncaissement, resteDeLaPieceEnc,
  texteCestInscritEnc, texteDuRecapitulatifEnc, texteDesRendezVousDuJourEnc, texteIntrouvableEnc,
  type PieceEnc, type RdvDuJourEnc,
} from '../src/shared/encaissement-de-l-equipe-pur';
import { CONSIGNE_DE_LA_DEMANDE, OUTIL_DE_LA_DEMANDE, demandeLue, lisLeBoutonDeLaDemande, lisLeBoutonDeLaPose, ressembleAUneDemande } from '../src/shared/demandes-de-l-equipe-pur';
import { pieceDuRdvDeLaFin, resteDeLaPieceDeLaFin } from '../src/shared/terminer-et-regler-pur';
import { provenanceDesEspeces } from '../src/shared/tpe-de-poche-pur';
import { remisesDuRdv } from '../src/shared/cloture-du-jour-pur';
import { arreteDeLaDeclaration, estUnChoixEnc, remiseDejaLaEnc, texteDeLaRemiseHorsRegleEnc, texteDuManqueEnc, texteDuSurplusEnc } from '../src/shared/encaissement-de-l-equipe-pur';
import {
  COMPTES_MTN_DE_LA_MAISON_ENC, compteDuMoyenEnc, encaisseDuRdvEnc, idDuBoutonDuCompteEnc, lisLeBoutonDuCompteEnc, momoSuffitEnc, moyenDeLaDeclarationEnc,
  pourboireEtResteDuEnc, rdvAvecLeVersementEnc, referenceOuMotEnc, traceMomoEnc, verdictMtnEnc, versementDeLEquipeEnc, encaisseParLEquipeAvantDEffacer,
  carteDeLaRemiseAAccorder, idDuBoutonDeLAccordEnc, lisLeBoutonDeLAccordEnc, partageAvecLAccordEnc,
} from '../src/shared/encaissement-de-l-equipe-pur';
import { estUnCompteMtnDeLaMaison, etatDuMtnNote, momoSuffit, traceMomoAEcrire, verdictDuServeur } from '../src/shared/reference-mtn-pur';
import { partageALaPiece } from '../src/shared/une-seule-porte-pur';
import { rdvRegle } from '../src/shared/regler-la-seance-pur';
import { ceQueLEquipeAFaitSurLaFiche, gestesDeLEquipeDuJour, ligneDuGesteDeLEquipe, lignesEnDirect } from '../src/shared/perle-pur';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const ascii = (s: string): string => s.replace(/[«»]/g, '"').replace(/[’]/g, "'").replace(/→/g, '->').replace(/ /g, ' ')
  .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e]/g, '?');
let ko = 0;
let vus = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown): void => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  vus += 1;
  if (!ok) ko += 1;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${ascii(nom)}${ok ? '' : ` -> ${ascii(String(JSON.stringify(obtenu)))}`}`);
  if (!ok) console.log(`       attendu ${ascii(String(JSON.stringify(attendu)))}`);
};
const lit = (rel: string): string => {
  const chemin = process.env.ENC_PANNE_FICHIER === rel && process.env.ENC_PANNE_COPIE ? process.env.ENC_PANNE_COPIE : rel;
  return readFileSync(chemin, 'utf8').replace(/\r\n/g, '\n');
};
const NB = (s: string): string => s.replace(/ /g, ' ');

/* ══ A. LA LECTURE ══════════════════════════════════════════════════════ */
dit('A1 une lecture entiere', { montantXof: 22000, moyen: 'especes', compte: '', pourboireXof: 2000, remiseXof: 0, remisePct: 0, reference: '', finDite: '11:15' },
  encaissementLu({ montantXof: 22000, moyen: 'especes', pourboireXof: 2000, finHeure: '11h15' }));
dit('A2 un montant ecrit avec des espaces', 22000, encaissementLu({ montantXof: '22 000', moyen: 'especes' })?.montantXof);
dit('A3 un moyen inconnu vaut inconnu', 'inconnu', encaissementLu({ montantXof: 1000, moyen: 'cheque' })?.moyen);
dit('A4 un montant negatif ne se lit pas', 0, encaissementLu({ montantXof: -5000, moyen: 'especes' })?.montantXof);
dit('A5 la remise en francs passe devant le pourcentage', [1000, 0], ((l) => [l?.remiseXof, l?.remisePct])(encaissementLu({ montantXof: 1, remiseXof: 1000, remisePct: 10 })));
dit('A6 un pourcentage au-dela de 100 est borne', 100, encaissementLu({ montantXof: 1, remisePct: 250 })?.remisePct);
dit('A7 une fin hors du jour tombe', undefined, encaissementLu({ montantXof: 1, finHeure: '25:10' })?.finDite);
dit('A8 le MoMo sur le numero de l employe', 'momo-employe', encaissementLu({ montantXof: 1, moyen: 'momo-employe' })?.moyen);
dit('A9 le compte de la Maison', 'momo-prive', encaissementLu({ montantXof: 1, moyen: 'momo', compte: 'momo-prive' })?.compte);
dit('A10 rien de lisible', null, encaissementLu('22000'));
dit('A11 le geste encaisser survit a la relecture des lots 1 et 2', 'encaisser', demandeLue({ geste: 'encaisser', cliente: 'Awa' })?.geste);
dit('A12 l outil connait encaisser et ses champs', true, (OUTIL_DE_LA_DEMANDE.input_schema.properties.geste.enum as readonly string[]).includes('encaisser')
  && ['montantXof', 'moyen', 'compte', 'pourboireXof', 'remiseXof', 'remisePct', 'reference', 'finHeure'].every((k) => k in OUTIL_DE_LA_DEMANDE.input_schema.properties));
dit('A13 la consigne dit le MoMo de l employe', true, CONSIGNE_DE_LA_DEMANDE.includes('« momo-employe » (envoyé sur le numéro personnel de qui écrit'));
dit('A14 la consigne : pourboire compris', true, CONSIGNE_DE_LA_DEMANDE.includes('tout l’argent reçu, pourboire compris'));
dit('A15 le nom mtn-perso n est plus nulle part', false, /mtn-perso|momo-perso/.test(lit('src/shared/encaissement-de-l-equipe-pur.ts') + lit('supabase/migrations/0271_l_encaissement_de_l_equipe.sql') + lit('supabase/functions/whatsapp-automate/index.ts')));

/* ══ B. LE TRI ══════════════════════════════════════════════════════════ */
dit('B1 l exemple de Yeman', true, ressembleAUnEncaissement('Awa 22000F espèces dont 2000 pourboire, remise 1000, fini à 11h15'));
dit('B2 20000F Momo pour le RDV de 8h30', true, ressembleAUnEncaissement('20000F Momo pour le RDV aujourd’hui à 8h30'));
dit('B3 des milliers espaces', true, ressembleAUnEncaissement('Fifi a payé 15 000 en cash'));
dit('B4 22k momo', true, ressembleAUnEncaissement('Fifi 22k momo'));
dit('B5 bonjour ne coute rien', false, ressembleAUnEncaissement('Bonjour'));
dit('B6 un deplacement n est pas un encaissement', false, ressembleAUnEncaissement('change le RDV de Awa du vendredi 4 décembre au samedi 5 décembre à 16h'));
dit('B7 un chiffre sans argent ne coute rien', false, ressembleAUnEncaissement('je suis au 2e etage, salle 12'));
dit('B8 le tri des lots 1 et 2 ne change pas', [true, false], [ressembleAUneDemande('Fifi prochain RDV 7 janvier 14h'), ressembleAUneDemande('Merci beaucoup')]);

/* ══ C. LE RENDEZ-VOUS DU JOUR ══════════════════════════════════════════ */
const R = (o: Partial<RdvDuJourEnc> & { id: string }): RdvDuJourEnc => ({
  time: '10:00', status: 'confirmé', clientId: `c-${o.id}`, nom: 'Awa Kossou', serviceIds: ['s1'], updatedAt: '2026-12-03T08:00:00.000Z', ...o,
});
const DU_JOUR: RdvDuJourEnc[] = [
  R({ id: 'a1', time: '08:30' }),
  R({ id: 'f1', time: '10:00', nom: 'Fifi Adjo' }),
  R({ id: 'f2', time: '14:00', nom: 'Fifi Mensah' }),
  R({ id: 'h1', time: '09:00', nom: 'Rose Dah', status: 'honoré' }),
  R({ id: 'x1', time: '11:00', nom: 'Zelie Hounsa', status: 'annulé' }),
  R({ id: 'e1', time: '12:00', nom: 'Edwige Hounsa', status: 'en attente' }),
];
const ids = (p: ReturnType<typeof leRendezVousDuJourEnc>): string[] => p.genre === 'un' ? [p.rdv.id] : p.genre === 'plusieurs' ? p.rdvs.map((r) => r.id) : [];
dit('C1 son rendez-vous du jour', ['a1'], ids(leRendezVousDuJourEnc({ cliente: 'Awa', rdvs: DU_JOUR })));
dit('C2 deux Fifi : on departage', ['f1', 'f2'], ids(leRendezVousDuJourEnc({ cliente: 'Fifi', rdvs: DU_JOUR })));
dit('C3 l heure tranche', ['f2'], ids(leRendezVousDuJourEnc({ cliente: 'Fifi', heure: '14:00', rdvs: DU_JOUR })));
dit('C4 sans nom, l heure', ['f1'], ids(leRendezVousDuJourEnc({ cliente: '', heure: '10:00', rdvs: DU_JOUR })));
dit('C5 sans nom ni heure : introuvable', 'introuvable', leRendezVousDuJourEnc({ cliente: '', rdvs: DU_JOUR }).genre);
dit('C6 un annule ne s encaisse pas', 'introuvable', leRendezVousDuJourEnc({ cliente: 'Zelie', rdvs: DU_JOUR }).genre);
dit('C7 un en attente ne s encaisse pas', 'introuvable', leRendezVousDuJourEnc({ cliente: 'Edwige', rdvs: DU_JOUR }).genre);
dit('C8 un honore qui doit encore se retrouve', ['h1'], ids(leRendezVousDuJourEnc({ cliente: 'Rose', rdvs: DU_JOUR })));
dit('C9 un confirme passe devant un honore', ['r2'], ids(leRendezVousDuJourEnc({ cliente: 'Rose', rdvs: [...DU_JOUR, R({ id: 'r2', time: '16:00', nom: 'Rose Dah' })] })));
dit('C10 une heure qui ne repond pas ne perd pas la cliente', ['a1'], ids(leRendezVousDuJourEnc({ cliente: 'Awa', heure: '17:00', rdvs: DU_JOUR })));
dit('C12 la meilleure note seulement', ['k1'], ids(leRendezVousDuJourEnc({ cliente: 'Awa Kossou', rdvs: [R({ id: 'k1' }), R({ id: 'k2', nom: 'Awa Kossoua', time: '15:00' })] })));
dit('C11 trois au plus', 3, ((p) => p.genre === 'plusieurs' ? p.rdvs.length : 0)(leRendezVousDuJourEnc({ cliente: 'Lou', rdvs: Array.from({ length: 5 }, (_, i) => R({ id: `l${i}`, nom: `Lou N${i}`, time: `1${i}:00` })) })));

/* ══ D. LA PIECE ════════════════════════════════════════════════════════ */
{
  let graine = 7;
  const hasard = (n: number): number => { graine = (graine * 48271) % 2147483647; return graine % n; };
  let ecarts = 0;
  for (let i = 0; i < 400; i += 1) {
    const p: PieceEnc = {
      id: `p${i}`, apptId: 'r1', kind: 'facture', status: hasard(5) === 0 ? 'payée' : 'envoyée', date: `2026-12-0${1 + hasard(3)}`,
      lines: Array.from({ length: 1 + hasard(3) }, () => ({ qty: 1 + hasard(2), unitXof: 1000 * hasard(40), discountPct: hasard(4) === 0 ? 10 * hasard(5) : 0, discountXof: hasard(5) === 0 ? 500 : 0 })),
      globalDiscountPct: hasard(6) === 0 ? 5 : 0, globalDiscountXof: hasard(6) === 0 ? 1000 : 0,
      payments: hasard(3) === 0 ? [] : [{ amountXof: 1000 * hasard(20) }],
    };
    if (resteDeLaPieceEnc(p) !== resteDeLaPieceDeLaFin(p)) ecarts += 1;
  }
  dit('D1 le reste du serveur est celui de la fin du rituel, sur 400 pieces', 0, ecarts);
  const pieces: PieceEnc[] = [
    { id: 'old', apptId: 'r1', kind: 'facture', status: 'payée', date: '2026-12-03', lines: [{ qty: 1, unitXof: 20000 }], payments: [{ amountXof: 20000 }] },
    { id: 'due', apptId: 'r1', kind: 'facture', status: 'envoyée', date: '2026-12-02', lines: [{ qty: 1, unitXof: 20000 }] },
    { id: 'ann', apptId: 'r1', kind: 'facture', status: 'annulée', date: '2026-12-04', lines: [{ qty: 1, unitXof: 9000 }] },
    { id: 'dev', apptId: 'r1', kind: 'devis', date: '2026-12-04', lines: [{ qty: 1, unitXof: 9000 }] },
  ];
  dit('D2 celle qui doit encore d abord, ni annulee ni devis', 'due', laPieceDuRdvEnc(pieces, 'r1')?.id);
  dit('D3 meme choix que la fin du rituel', pieceDuRdvDeLaFin(pieces, 'r1')?.id, laPieceDuRdvEnc(pieces, 'r1')?.id);
  dit('D4 une remise globale en francs compte', 18000, resteDeLaPieceEnc({ id: 'g', lines: [{ qty: 1, unitXof: 20000 }], globalDiscountXof: 2000 }));
}

/* ══ E. LE PARTAGE ══════════════════════════════════════════════════════ */
const P = (o: Partial<Parameters<typeof partageDeLaDeclaration>[0]>) => partageDeLaDeclaration({ resteXof: 20000, montantXof: 20000, pourboireXof: 0, remiseXof: 0, remisePct: 0, remiseDejaLa: false, ...o });
dit('E1 juste', { cas: 'juste', noteXof: 20000, pourboireXof: 0, remiseXof: 0 }, P({}));
dit('E2 juste, avec son pourboire dit', { cas: 'juste', noteXof: 20000, pourboireXof: 2000, remiseXof: 0 }, P({ montantXof: 22000, pourboireXof: 2000 }));
dit('E3 un surplus non dit', { cas: 'surplus', noteXof: 20000, ecartXof: 2000, pourboireXof: 0, remiseXof: 0 }, P({ montantXof: 22000 }));
dit('E4 un manque non dit', { cas: 'manque', noteXof: 15000, ecartXof: 5000, pourboireXof: 0, remiseXof: 0, remisePossible: true }, P({ montantXof: 15000 }));
dit('E5 un manque au-dela de la moitie : pas de remise possible', false, ((p) => p.cas === 'manque' && p.remisePossible)(P({ montantXof: 9000 })));
dit('E6 deja regle', { cas: 'deja-regle' }, P({ resteXof: 0 }));
dit('E7 la remise dite en francs, sous le plafond', { cas: 'juste', noteXof: 19000, pourboireXof: 0, remiseXof: 1000 }, P({ montantXof: 19000, remiseXof: 1000 }));
dit('E8 la remise en pourcentage', { cas: 'juste', noteXof: 18000, pourboireXof: 0, remiseXof: 2000 }, P({ montantXof: 18000, remisePct: 10 }));
dit('E9 50 % en francs passe', 'juste', P({ montantXof: 10000, remiseXof: 10000 }).cas);
dit('E10 plus de 50 % en francs : la direction', { cas: 'remise-a-la-direction', remiseXof: 10001, plafondXof: 10000, pourquoi: 'plafond' }, P({ montantXof: 9999, remiseXof: 10001 }));
dit('E11 plus de 50 % en pourcentage : la direction', 'remise-a-la-direction', P({ montantXof: 8000, remisePct: 60 }).cas);
dit('E12 une seconde remise : la direction', { cas: 'remise-a-la-direction', remiseXof: 1000, plafondXof: 10000, pourquoi: 'deja-une-remise' }, P({ montantXof: 19000, remiseXof: 1000, remiseDejaLa: true }));
dit('E13 l ecart se calcule sur le reste, pas sur le prix', 'juste', P({ resteXof: 15000, montantXof: 15000 }).cas);
dit('E14 le plafond en francs', 7500, plafondDeLaRemiseEnc(15000));
dit('E15 deja une remise et un manque : pas de remise possible', false, ((p) => p.cas === 'manque' && p.remisePossible)(P({ montantXof: 19000, remiseDejaLa: true })));

/* ══ F. LES BOUTONS ═════════════════════════════════════════════════════ */
{
  const id = idDeLEncaissement('rdv-fdb0a4d5-d1fc-4bfc-bd99-5ed84e3ca5c7', Date.parse('2026-12-03T10:15:00Z'));
  dit('F1 l identifiant d une declaration', true, id.startsWith('enc-rdv-fdb0a4d5') && estUnIdDEncaissement(id));
  for (const g of ['confirmer', 'corriger', 'pourboire', 'erreur', 'reste-du', 'remise'] as const) {
    dit(`F2 ${g} se relit`, { geste: g, id }, lisLeBoutonDeLEncaissement(idDuBoutonDeLEncaissement(g, id)));
  }
  const conf = idDuBoutonDeLEncaissement('confirmer', id);
  dit('F3 256 signes au plus', true, conf.length <= 256);
  dit('F4 ni un deplacement ni une pose', [null, null], [lisLeBoutonDeLaDemande(conf), lisLeBoutonDeLaPose(conf)]);
  dit('F5 un bouton de deplacement n est pas un encaissement', null, lisLeBoutonDeLEncaissement('MND:EQ|D|ap-x1|2026-12-05|16:00|1764583200000'));
  dit('F6 une declaration au nom etrange ne se lit pas', null, lisLeBoutonDeLEncaissement('MND:EQ|E|enc-ap x1'));
  dit('F7 une lettre inconnue ne se lit pas', null, lisLeBoutonDeLEncaissement(`MND:EQ|Q|${id}`));
  dit('F8 sans le prefixe enc-, rien', null, lisLeBoutonDeLEncaissement('MND:EQ|E|rdv-1'));
}

/* ══ G. LES MOTS ════════════════════════════════════════════════════════ */
{
  const recap = NB(texteDuRecapitulatifEnc({ qui: 'Awa K.', heureRdv: '08:30', rituel: 'SÍNSIN™ Essentiel', noteXof: 20000, pourboireXof: 2000, moyen: 'especes', parQui: 'Gérard', finDite: '11:15' }));
  dit('G1 le recapitulatif dit la note, le moyen, le pourboire, la fin, a remettre et Confirmer', true,
    recap.includes('· sa note : 20 000 F, réglée en espèces ;') && recap.includes('· pourboire : 2 000 F ;') && recap.includes('· fin du rituel : 11 h 15.')
    && recap.includes('À remettre par Gérard à la direction : 22 000 F.') && recap.includes('« Confirmer »'));
  dit('G2 le MoMo sur son numero se dit', true, NB(texteDuRecapitulatifEnc({ qui: 'Awa K.', heureRdv: '08:30', rituel: '', noteXof: 20000, pourboireXof: 0, moyen: 'mtn-employe', parQui: 'Nassim', finDite: '11:00' })).includes('réglée par MoMo, sur le numéro de Nassim ;'));
  dit('G3 sans pourboire, pas de ligne', false, texteDuRecapitulatifEnc({ qui: 'Awa K.', heureRdv: '08:30', rituel: '', noteXof: 20000, pourboireXof: 0, moyen: 'especes', parQui: 'Gérard', finDite: '11:00' }).includes('pourboire'));
  dit('G4 c est inscrit, honore', true, NB(texteCestInscritEnc({ qui: 'Awa K.', noteXof: 20000, pourboireXof: 2000, moyen: 'especes', parQui: 'Gérard', finDite: '11:15', honore: true })).includes('22 000 F en espèces (dont 2 000 F de pourboire), à remettre par vous') );
  dit('G5 l honneur rate se dit', true, texteCestInscritEnc({ qui: 'Awa K.', noteXof: 20000, pourboireXof: 0, moyen: 'especes', parQui: 'Gérard', finDite: '11:15', honore: false }).includes('faites-le au Trône'));
  dit('G6 l alerte : qui, le prenom, le montant, a remettre', { titre: 'Encaissé par Gérard', corps: 'Awa, 22 000 F en espèces, à remettre', url: '/trone/#/tpe-de-poche' },
    ((a) => ({ ...a, corps: NB(a.corps) }))(alerteDeLEncaissementEnc({ parQui: 'Gérard', prenom: 'Awa', totalXof: 22000, moyen: 'especes' })));
  dit('G7 les francs', '1 250 000 F', NB(francsEnc(1250000)));
  dit('G8 le lien s inscrit seul', 'Je ne vois pas encore ce paiement : il s’inscrit seul dès que MTN le confirme.', TEXTE_LIEN_PAS_VU_ENC);
  dit('G9 aucun Trone ouvert', true, TEXTE_AUCUN_TRONE_ENC.startsWith('Aucun Trône n’est ouvert à la Maison'));
  dit('G10 plusieurs du jour, numerotes', true, texteDesRendezVousDuJourEnc({ cherche: 'Fifi', rdvs: [DU_JOUR[1], DU_JOUR[2]] }).includes('\n1. Fifi A., 10 h\n2. Fifi M., 14 h\n'));
  dit('G11 introuvable nomme la recherche', true, texteIntrouvableEnc('Zoe').includes('pour « Zoe »'));
  dit('G12 a remettre : especes et MoMo de l employe seulement', ['especes', 'mtn-employe', null, null, null], (['especes', 'momo-employe', 'momo', 'lien', 'inconnu'] as const).map(moyenARemettreEnc));
  dit('G13 la fin a Cotonou', '11:15', heureDeCotonouEnc(Date.parse('2026-12-03T10:15:00Z')));
  dit('G14 le TPE de poche dit d ou viennent les especes', ['reçues par Gérard, sur son TPE', 'remises par Gérard, déclarées sur WhatsApp', 'MoMo reçu sur le numéro de Gérard, déclaré sur WhatsApp'],
    [provenanceDesEspeces({ nom: 'Gérard' }), provenanceDesEspeces({ nom: 'Gérard', source: 'whatsapp', moyen: 'especes' }), provenanceDesEspeces({ nom: 'Gérard', source: 'whatsapp', moyen: 'mtn-employe' })]);
  dit('G15 le montant maximal', 2000000, MONTANT_MAX_ENC);
}

/* ══ H. LE POSTE ════════════════════════════════════════════════════════ */
{
  const M = Date.parse('2026-12-03T10:00:00Z');
  dit('H1 jamais reservee : on prepare', true, encaissementAPreparer({ etat: 'a-preparer', reserve_le: null }, M));
  dit('H2 reservee il y a 30 s : on attend', false, encaissementAPreparer({ etat: 'a-preparer', reserve_le: new Date(M - 30_000).toISOString() }, M));
  dit('H3 reservee il y a 90 s : on reprend', true, encaissementAPreparer({ etat: 'a-preparer', reserve_le: new Date(M - ATTENTE_DU_POSTE_MS).toISOString() }, M));
  dit('H4 deja preparee : rien', false, encaissementAPreparer({ etat: 'prepare', reserve_le: null }, M));
  dit('H5 un geste a poser : on prepare', true, encaissementAPreparer({ etat: 'a-poser-le-geste', reserve_le: null }, M));
  dit('H6 les etats ouverts', ['a-preparer', 'prepare', 'a-confirmer', 'a-poser-le-geste', 'geste-pose'], [...ETATS_OUVERTS_ENC]);
}

/* ══ K. LOT 3c : L'ECART ET LA REMISE ═══════════════════════════════════ */
{
  const A = (p: ReturnType<typeof P>, choix?: string) => arreteDeLaDeclaration(p, choix);
  dit('K1 juste : la note, le pourboire, la remise dite', { noteXof: 19000, pourboireXof: 1000, erreurXof: 0, remiseXof: 1000, resteDuXof: 0, totalXof: 20000 }, A(P({ montantXof: 20000, pourboireXof: 1000, remiseXof: 1000 })));
  dit('K2 un surplus sans choix attend', null, A(P({ montantXof: 22000 })));
  dit('K3 surplus : Pourboire', { noteXof: 20000, pourboireXof: 2000, erreurXof: 0, remiseXof: 0, resteDuXof: 0, totalXof: 22000 }, A(P({ montantXof: 22000 }), 'pourboire'));
  dit('K4 surplus : Erreur, hors de la piece', { noteXof: 20000, pourboireXof: 0, erreurXof: 2000, remiseXof: 0, resteDuXof: 0, totalXof: 22000 }, A(P({ montantXof: 22000 }), 'erreur'));
  dit('K5 un manque sans choix attend', null, A(P({ montantXof: 15000 })));
  dit('K6 manque : Reste du', { noteXof: 15000, pourboireXof: 0, erreurXof: 0, remiseXof: 0, resteDuXof: 5000, totalXof: 15000 }, A(P({ montantXof: 15000 }), 'reste-du'));
  dit('K7 manque : Remise', { noteXof: 15000, pourboireXof: 0, erreurXof: 0, remiseXof: 5000, resteDuXof: 0, totalXof: 15000 }, A(P({ montantXof: 15000 }), 'remise'));
  dit('K8 manque au-dela de la moitie : pas de Remise', null, A(P({ montantXof: 9000 }), 'remise'));
  dit('K9 deja une remise : pas de Remise', null, A(P({ montantXof: 15000, remiseDejaLa: true }), 'remise'));
  dit('K10 un choix d un autre ecart ne vaut rien', null, A(P({ montantXof: 22000 }), 'reste-du'));
  dit('K11 les choix', [true, true, true, true, false], ['pourboire', 'erreur', 'reste-du', 'remise', 'confirmer'].map(estUnChoixEnc));
  /* La regle « une seule remise », jumelle de remisesDuRdv (cloture-du-jour-pur). */
  const CAS: Record<string, unknown>[] = [
    {}, { codeOffre: 'NOEL' }, { offreId: 'o1' }, { remiseFamille: true, discountPct: 10 }, { discountPct: 10 }, { discountXof: 500 },
    { discountXof: 500, remiseFamilleXof: 500 }, { discountXof: 500, remiseDuComptoirXof: 500 }, { remisesLignes: [null, { pct: 10 }] },
    { remisesLignes: [{ pct: 0, xof: 0 }] }, { sinsinOffert: true }, { subId: 's1' }, { coverKind: 'formule' }, { forfait: { totalXof: 1 } },
  ];
  let ecarts = 0;
  for (const c of CAS) if (remiseDejaLaEnc(c, null, null) !== (remisesDuRdv({ id: 'r', date: '2026-12-03', ...c } as Any).length > 0)) ecarts += 1;
  dit('K12 une remise deja la : la meme regle que la cloture du jour, sur 14 cas', 0, ecarts);
  dit('K13 des prix convenus comptent', true, remiseDejaLaEnc({}, null, [{ serviceId: 's', prixXof: 1 }]));
  const nette: Any = { id: 'p', lines: [{ qty: 1, unitXof: 20000 }] };
  dit('K14 sur la piece : rien', false, remiseDejaLaEnc({}, nette));
  dit('K15 sur la piece : un geste de la Maison', true, remiseDejaLaEnc({}, { ...nette, gesteDeLaMaison: { xof: 1000 } }));
  dit('K16 sur la piece : une remise globale', true, remiseDejaLaEnc({}, { ...nette, globalDiscountXof: 1000 }));
  dit('K17 sur la piece : une ligne remisee', true, remiseDejaLaEnc({}, { id: 'p', lines: [{ qty: 1, unitXof: 20000, discountPct: 10 }] }));
  dit('K18 la famille compte', true, remiseDejaLaEnc({ remiseFamille: true }));
  const recap = NB(texteDuRecapitulatifEnc({ qui: 'Awa K.', heureRdv: '08:30', rituel: '', noteXof: 15000, pourboireXof: 0, moyen: 'especes', parQui: 'Gérard', finDite: '11:15', remiseXof: 5000 }));
  dit('K19 le recapitulatif d une remise', true, recap.includes('· remise de la Maison : 5 000 F ;') && recap.includes('· sa note, remise faite : 15 000 F,') && recap.includes('la remise se pose au Trône'));
  const recapE = NB(texteDuRecapitulatifEnc({ qui: 'Awa K.', heureRdv: '08:30', rituel: '', noteXof: 20000, pourboireXof: 0, moyen: 'especes', parQui: 'Gérard', finDite: '11:15', erreurXof: 2000 }));
  dit('K20 le recapitulatif d une erreur : a rendre, dans le total', true, recapE.includes('· reçu en trop : 2 000 F, à rendre à la direction ;') && recapE.includes('à la direction : 22 000 F.'));
  dit('K21 le recapitulatif d un reste du', true, NB(texteDuRecapitulatifEnc({ qui: 'Awa K.', heureRdv: '08:30', rituel: '', noteXof: 15000, pourboireXof: 0, moyen: 'especes', parQui: 'Gérard', finDite: '11:15', resteDuXof: 5000 })).includes('· il restera dû : 5 000 F, sur sa pièce ;'));
  dit('K22 le surplus demande', true, NB(texteDuSurplusEnc({ qui: 'Awa K.', recuXof: 22000, noteXof: 20000, ecartXof: 2000 })).includes('les 2 000 F de plus sont-ils un pourboire, ou une erreur à rendre ?'));
  dit('K23 le manque demande, ou dit la direction', [true, true], [
    NB(texteDuManqueEnc({ qui: 'Awa K.', recuXof: 15000, noteXof: 20000, ecartXof: 5000, remisePossible: true })).includes('Restent-ils dus, ou est-ce une remise de la Maison ?'),
    NB(texteDuManqueEnc({ qui: 'Awa K.', recuXof: 9000, noteXof: 20000, ecartXof: 11000, remisePossible: false })).includes('se demande à la direction'),
  ]);
  dit('K24 une remise hors regle n inscrit rien', true, texteDeLaRemiseHorsRegleEnc({ qui: 'Awa K.', remiseXof: 12000, plafondXof: 10000, pourquoi: 'plafond' }).endsWith('rien n’est inscrit.'));
  dit('K25 c est inscrit : l erreur et le reste du se disent', true, ((t) => t.includes('(dont 2 000 F reçus en trop)') && t.includes('Il reste 5 000 F dû sur sa pièce.'))(NB(texteCestInscritEnc({ qui: 'Awa K.', noteXof: 15000, pourboireXof: 0, moyen: 'especes', parQui: 'Gérard', finDite: '11:15', honore: true, erreurXof: 2000, resteDuXof: 5000 }))));
  dit('K26 l alerte dit ce qui sort de l ordinaire', 'Awa, 22 000 F en espèces, à remettre, dont 2 000 F reçus en trop',
    NB(alerteDeLEncaissementEnc({ parQui: 'Gérard', prenom: 'Awa', totalXof: 22000, moyen: 'especes', erreurXof: 2000 }).corps));
}

/* ══ I. LA LETTRE ═══════════════════════════════════════════════════════ */
const FN = lit('supabase/functions/whatsapp-automate/index.ts');
const PUR = lit('src/shared/encaissement-de-l-equipe-pur.ts');
const SQL = lit('supabase/migrations/0271_l_encaissement_de_l_equipe.sql');
{
  const entre = (src: string, nom: string): string | null => {
    const ouvre = `/* ⟨${nom}⟩ */\n`;
    const i = src.indexOf(ouvre);
    const k = src.indexOf(`\n/* ⟨/${nom}⟩ */`, i);
    return i < 0 || k < 0 ? null : src.slice(i + ouvre.length, k);
  };
  const corpsDe = (nom: string): string => {
    const i = FN.indexOf(`async function ${nom}(`);
    if (i < 0) return '';
    return FN.slice(i, FN.indexOf('\n}\n', i));
  };
  dit('I1 la copie de la fonction est l original', true, entre(PUR, 'encaissement-de-l-equipe') !== null && entre(FN, 'encaissement-de-l-equipe') === entre(PUR, 'encaissement-de-l-equipe'));
  dit('I2 le script de copie la connait', true, lit('scripts/terminer-copie-serveur.mjs').includes("{ bloc: 'encaissement-de-l-equipe', source: 'src/shared/encaissement-de-l-equipe-pur.ts', cibles: ['supabase/functions/whatsapp-automate/index.ts'] }"));
  dit('I3 les douze lunes la gardent', true, lit('scripts/verifie-les-douze-lunes.harnais.ts').includes("'encaissement-de-l-equipe': { fichier: 'src/shared/encaissement-de-l-equipe-pur.ts', extrait: (s) => entre(s, 'encaissement-de-l-equipe') },"));
  const laDemande = corpsDe('laDemandeDeLEquipe');
  dit('I4 le tri laisse passer un encaissement', true, laDemande.includes('const demandeOuArgent = ressembleAUneDemande(texte) || ressembleAUnEncaissement(texte);')
    && laDemande.includes('if (boutons.length === 0 && !attend && !demandeOuArgent) return null;'));
  dit('I5 un bouton d encaissement se joue avant les autres', true, laDemande.includes('if (enc) return await joueLeBoutonDeLEncaissementWa(c, enc);')
    && laDemande.indexOf('lisLeBoutonDeLEncaissement(id)') < laDemande.indexOf('lisLeBoutonDeLaPose(id)'));
  dit('I6 encaisser va a l encaissement', true, laDemande.includes("if (lue.geste === 'encaisser') {"));
  dit('I7 l argent se lit du meme appel', true, corpsDe('litLaDemandeWa').includes("return lue && lue.geste === 'encaisser' ? { ...lue, encaissement: encaissementLu(appel.input) } : lue;"));
  const propose = corpsDe('proposeLEncaissementWa');
  dit('I8 la declaration n ecrit jamais le rendez-vous', false, /from\('appointments'\)\.update|honoreLeRdvEncWa/.test(propose));
  dit('I9 le MoMo de la Maison se declare (3b), sans compte propose rien', true, propose.includes('const moyen = moyenDeLaDeclarationEnc(enc);') && propose.includes('if (!moyen) return await dit(TEXTE_MOMO_MAISON_ENC);'));
  dit('I10 le lien ne s inscrit jamais a la main', true, propose.includes("if (enc.moyen === 'lien') return await dit(TEXTE_LIEN_PAS_VU_ENC);"));
  dit('I11 deja regle avant tout', true, propose.indexOf('texteDejaRegleEnc(qui)') > 0 && propose.indexOf('texteDejaRegleEnc(qui)') < propose.indexOf(".from('encaissements_de_l_equipe').insert("));
  dit('I12 sans piece, on attend un poste puis on le dit', true, propose.includes("etat: piece ? 'prepare' : 'a-preparer'") && propose.includes('return await dit(TEXTE_AUCUN_TRONE_ENC);'));
  dit('I13 une ancienne declaration ouverte est remplacee', true, propose.includes(".eq('rdv_id', r.rdv.id).in('etat', [...ETATS_OUVERTS_ENC]);"));
  const recap = corpsDe('recapituleLEncaissementWa');
  dit('I14 le recapitulatif part une fois (etat sous condition)', true, recap.includes("if (!(await avanceLEncWa(sb, id, l.etat, 'a-confirmer', data))) return { pris: true };")
    && recap.indexOf("avanceLEncWa(sb, id, l.etat, 'a-confirmer', data)") < recap.indexOf('montreLaDeclarationEncWa('));
  dit('I15 avancer sous condition', true, corpsDe('avanceLEncWa').includes(".eq('id', id).eq('etat', de).select('id');"));
  dit('I16 le partage sur le reste lu par le poste', true, ((s) => s.includes('const reste = Math.max(0, Number(l.reste_vu_xof) || 0);') && s.includes('partageAvecLAccordEnc({'))(FN.slice(FN.indexOf('function partageDeLaLigneEnc('), FN.indexOf('function partageDeLaLigneEnc(') + 700)));
  const inscris = corpsDe('inscrisLEncaissementWa');
  const confirme = corpsDe('confirmeLEncaissementWa');
  dit('I17 Confirmer prend la declaration sous condition avant d ecrire', true, confirme.indexOf("avanceLEncWa(k.sb, l.id, 'a-confirmer', 'a-remettre'") > 0
    && confirme.indexOf("avanceLEncWa(k.sb, l.id, 'a-confirmer', 'a-remettre'") < confirme.indexOf('inscrisLEncaissementWa(') && !inscris.includes("'a-confirmer', 'a-remettre'"));
  dit('I18 la ligne a remettre, de WhatsApp, au membre', true, inscris.includes("statut: 'a-remettre', source: 'whatsapp', moyen,") && inscris.includes('membre_id: l.staff_id'));
  dit('I19 le montant de la piece, le pourboire a part', true, inscris.includes('montant_xof: arrete.noteXof, pourboire_xof: arrete.pourboireXof,'));
  /* Lot 3c. */
  dit('I35 une remise attend le Trone avant de s inscrire', true, confirme.includes('if (arrete.remiseXof > 0 && d.gestePose !== true) {')
    && confirme.indexOf("'a-poser-le-geste', { ...d, arrete }") > 0 && confirme.indexOf("'a-poser-le-geste'") < confirme.indexOf('inscrisLEncaissementWa('));
  const apres = corpsDe('inscrisApresLeGesteEncWa');
  dit('I36 apres le geste, le reste relu doit etre l attendu', true, apres.includes('if (Math.round(Number(l.reste_vu_xof) || 0) !== arrete.noteXof + arrete.resteDuXof) {')
    && apres.indexOf('!== arrete.noteXof + arrete.resteDuXof') < apres.indexOf("'geste-pose', 'a-remettre'"));
  dit('I37 apres le geste, la direction alertee d ici', true, apres.includes('if (r.alerte) await alerteALaDirectionEncWa(r.alerte);'));
  const choisis = corpsDe('choisisLEcartEncWa');
  dit('I38 un choix d ecart, permis et sous condition', true, choisis.includes('if (!arreteDeLaDeclaration(p, choix)) return') && choisis.includes("avanceLEncWa(k.sb, l.id, 'a-confirmer', 'a-confirmer', data)"));
  const montre = corpsDe('montreLaDeclarationEncWa');
  dit('I39 le bouton Remise seulement quand elle est permise', true, montre.includes("...(p.remisePossible ? [{ id: idDuBoutonDeLEncaissement('remise', l.id), titre: 'Remise' }] : []),"));
  dit('I40 une remise hors regle n inscrit rien : elle part a la direction (3d)', true, montre.includes("if (p.cas === 'remise-a-la-direction') {") && montre.includes('return await demandeLaRemiseALaDirectionWa(k, l, p);')
    && !montre.slice(montre.indexOf("if (p.cas === 'remise-a-la-direction') {"), montre.indexOf('return await demandeLaRemiseALaDirectionWa(k, l, p);')).includes("'annule'"));
  dit('I41 le recapitulatif sait les remises deja la', true, recap.includes('const remiseDejaLa = await remiseDejaLaEncWa(sb, l);') && recap.includes('if (remiseDejaLa === null) return { pris: false };'));
  /* Un lot plus récent peut passer devant (Maison MND at your home, 8 décembre 2026) : la lettre du jour et le lot nommé suffisent. */
  dit('I42 la version du lot 3c', true, /const VERSION = '[^']*2026-12-03-[e-z] · [^']*lot 3c/.test(FN));
  dit('I20 l honneur apres la ligne', true, inscris.indexOf('honoreLeRdvEncWa(') > inscris.indexOf(".from('tpe_especes').insert("));
  dit('I21 la direction alertee', true, inscris.includes('return { pris: true, alerte: alerteDeLEncaissementEnc('));
  const honore = corpsDe('honoreLeRdvEncWa');
  dit('I22 l honneur sous condition, quatre essais', true, honore.includes(".eq('id', l.rdv_id).eq('updated_at', row.updated_at).select('id');") && honore.includes('for (let essai = 0; essai < 4; essai += 1)'));
  dit('I23 l honneur pose les suites, la fin et qui', true, honore.includes("{ status: 'honoré', honoreAuReglement: { le } }") && honore.includes('finReelle: {') && honore.includes('encaissePar: { staffId: l.staff_id,'));
  dit('I24 seul un confirme (ou deja honore) s honore', true, honore.includes("if (d.status !== 'confirmé' && d.status !== 'honoré') return false;"));
  const bouton = corpsDe('joueLeBoutonDeLEncaissementWa');
  dit('I25 seul qui a declare confirme', true, bouton.includes('cleWa(l.numero) !== cleWa(c.o.numero) || l.staff_id !== c.qui.staffId'));
  dit('I26 Corriger n inscrit rien', true, bouton.includes("const ok = await avanceLEncWa(c.sb, l.id, 'a-confirmer', 'annule');"));
  const serve = FN.slice(FN.indexOf('Deno.serve('));
  dit('I27 la base rappelle par la cle de service, avant le tour', true, serve.indexOf("if (corps.geste === 'encaissement-equipe') {") > serve.indexOf('if (!service || !memeCle(recue, service)) {')
    && serve.indexOf("if (corps.geste === 'encaissement-equipe') {") < serve.indexOf('if (numero.length < 8 || waIds.length === 0) return json({ pris: false });'));
  dit('I28 la version du lot 3a', true, /const VERSION = '[^']*2026-12-03-[d-z] · [^']*lot 3a/.test(FN));
  /* Le poste. */
  const POSTE = lit('src/apps/trone/shell/useLesEncaissementsDeLEquipe.ts');
  dit('I29 le poste reserve avant d ecrire la piece', true, POSTE.indexOf("sb.rpc('reserve_l_encaissement'") > 0 && POSTE.indexOf("sb.rpc('reserve_l_encaissement'") < POSTE.indexOf('factureAEnvoyer(frais'));
  dit('I30 le poste dit la piece apres l avoir ecrite', true, POSTE.lastIndexOf("sb.rpc('prepare_l_encaissement'") > POSTE.indexOf('factureAEnvoyer(frais'));
  dit('I31 le poste n honore jamais', false, /honorAppointment|honoreSansEncaisser|status: 'honoré'/.test(POSTE));
  dit('I32 une piece liee autrement : aucune autre', true, POSTE.includes('if (aDejaSaPiece(a, invoicesStore.get())) { sansSuite.add(l.id); return; }'));
  dit('I43 le poste pose la remise comme Offrir un geste, une fois, puis dit le reste', true, POSTE.includes('const dejaPose = accordee ? fraiche.gesteDeLaMaison?.demande === l.id : !!fraiche.gesteDeLaMaison;')
    && POSTE.includes('if (!dejaPose) {')
    && POSTE.includes('globalDiscountXof: (Number(fraiche.globalDiscountXof) || 0) + x,') && POSTE.indexOf("sb.rpc('geste_pose_sur_l_encaissement'") > POSTE.indexOf('globalDiscountXof: (Number(fraiche'));
  dit('I33 le Trone monte le poste', true, lit('src/apps/trone/shell/Shell.tsx').includes('  useLesEncaissementsDeLEquipe();'));
  dit('I34 le bloc du TPE de poche n est pas touche', false, (() => { const t = lit('src/shared/tpe-de-poche-pur.ts'); return t.slice(0, t.indexOf('/* ⟨/tpe-de-poche⟩ */')).includes('whatsapp'); })());
}

/* ══ L. LOT 3b : MTN SUR UN COMPTE DE LA MAISON ═════════════════════════ */
{
  const md = (moyen: string, compte: string, comptes?: Any) => moyenDeLaDeclarationEnc({ moyen: moyen as Any, compte: compte as Any }, comptes);
  dit('L1 le moyen declare : le compte dit, sinon a demander ; a remettre ; le lien et rien : rien',
    ['mtn-momopay', 'mtn-prive', 'mtn-maison', 'especes', 'mtn-employe', null, null, 'mtn-momopay', null],
    [md('momo', 'momopay'), md('momo', 'momo-prive'), md('momo', ''), md('especes', ''), md('momo-employe', ''), md('lien', ''), md('inconnu', ''),
      md('momo', '', [COMPTES_MTN_DE_LA_MAISON_ENC[0]]), md('momo', '', [])]);
  dit('L2 chaque compte garde sa caisse, celle du comptoir ; le serveur les tient pour la Maison', [
    ['mtn-momopay', 'MTN MoMo', 'MoMoPay Maison MND', true], ['mtn-prive', 'MoMo Privé', 'MoMo Privé', true],
  ], COMPTES_MTN_DE_LA_MAISON_ENC.map((c) => [c.moyen, c.method, c.cashbox, estUnCompteMtnDeLaMaison(c.method) && c.titre.length <= 20]));
  const rom = (t: string, reponse = false) => referenceOuMotEnc(t, { reponse });
  dit('L3 la reference ou le mot', [
    { ref: '1234567890' }, { ref: '1234567890' }, { ref: 'MP2312031234A12345' }, { mot: 'Afi' }, null, { mot: 'c’est Afi K. qui a envoyé' }, null, { ref: '7845123690' }, null,
  ], [rom('1234567890'), rom('Réf : 12 34 56 78 90'), rom('ID MP231203.1234.A12345'), rom('Afi'), rom('0100000000'), rom('c’est Afi K. qui a envoyé'),
    rom('20000F espèces', true), rom('la réf est 7845123690 merci', true), rom('ab')]);
  const cas = [
    { ref: '12345678', reservee: true }, { ref: '12345678', reservee: false, mot: 'Afi' }, { ref: '12345678', refusee: 'prise' as const, mot: 'Afi' },
    { ref: '12345678', refusee: 'collecte' as const }, { mot: 'Af' }, { mot: 'Afi K.' }, { ref: 'ABCDEF', mot: 'Afi' }, { ref: '12-34-56-78', reservee: true },
    { ref: '1234567890', reservee: true, mot: 'Ama' },
  ];
  /* 27 décembre 2026 : la Caisse écrit aussi une trace sans mot ni réserve (à pointer) ; l'équipe, elle, demande
     toujours la référence ou le mot par WhatsApp. Les jumelles se comparent donc là où l'équipe écrit. */
  dit('L4 la trace et sa suffisance, jumelles de reference-mtn-pur partout ou l equipe ecrit', cas.map((o) => { const e = traceMomoEnc(o); if (!e) return null; const t = traceMomoAEcrire({ ...o, lue: 'tapee' }); return [t, momoSuffit(t)]; }),
    cas.map((o) => { const t = traceMomoEnc(o); return t ? [t, momoSuffitEnc(t)] : null; }));
  const reps = [{ ok: true, deja: false, ref: 'X1' }, { ok: false, raison: 'prise', enCours: true }, { ok: false, raison: 'sans_qui' }, { ok: false, raison: 'zzz' }, null, { ok: false, raison: 'collecte', enCours: true }];
  dit('L5 la reponse du serveur, jumelle de verdictDuServeur', reps.map((r) => { const v = verdictDuServeur(r) as Any; return [v.ok, v.ok ? v.deja : v.raison, v.enCours ?? null]; }),
    reps.map((r) => { const v = verdictMtnEnc(r) as Any; return [v.ok, v.ok ? v.deja : v.raison, v.enCours ?? null]; }));
  const arrete = { noteXof: 20000, pourboireXof: 2000, erreurXof: 3000, remiseXof: 0, resteDuXof: 0, totalXof: 25000 };
  const momo = traceMomoEnc({ ref: '1234567890', reservee: true })!;
  const compte = COMPTES_MTN_DE_LA_MAISON_ENC[0];
  const v = versementDeLEquipeEnc({ declarationId: 'enc-r1-x', arrete, compte, momo, staffId: 'st1', prenom: 'Gérard', ms: Date.parse('2026-12-03T23:30:00Z') });
  dit('L6 le versement : la note et le pourboire, jamais l erreur ; sans registre ; la trace sur la ligne et sur le reglement ; le jour de Cotonou', [
    'equipe-enc-r1-x', 22000, 2000, false, 'MTN MoMo', 'MoMoPay Maison MND', momo, momo, 'MTN', '2026-12-04', '00:30', 'Déclaré par Gérard sur WhatsApp',
  ], [v.id, v.montantXof, v.pourboireChoisiXof, 'registre' in v, v.ligne.method, v.ligne.cashbox, v.ligne.trace.momo, v.trace.momo, v.trace.moyen, v.ligne.date, v.ligne.time, v.ligne.note]);
  dit('L7 la porte pose la note puis le merci, rien a rapprocher ; un reste du : la note seule', [
    { versementXof: 20000, pourboireXof: 2000, aRapprocherXof: 0, raison: 'solde' }, { versementXof: 15000, pourboireXof: 0, aRapprocherXof: 0, raison: 'partiel' }, [true, false],
  ], [partageALaPiece({ montantXof: v.montantXof, resteXof: 20000, pourboireChoisiXof: v.pourboireChoisiXof }), partageALaPiece({ montantXof: 15000, resteXof: 20000, pourboireChoisiXof: 0 }),
    [pourboireEtResteDuEnc({ ...arrete, resteDuXof: 5000 }), pourboireEtResteDuEnc({ ...arrete, pourboireXof: 0, resteDuXof: 5000 })]]);
  const ligneV = { id: v.id, amountXof: 20000, date: '2026-12-03', method: compte.method, cashbox: compte.cashbox };
  const avant = { id: 'r1', payments: [{ id: 'p0', amountXof: 5000 }], paidXof: 5000 };
  dit('L8 le versement recopie sur le rendez-vous, jumelle de rdvRegle, une fois', [
    ((x: Any) => [x.paidXof, x.payments])(rdvRegle(avant as Any, ligneV as Any, 'inv1')), true,
  ], [((x: Any) => [x.paidXof, x.payments])(rdvAvecLeVersementEnc(avant, ligneV, 'inv1')), rdvAvecLeVersementEnc(rdvAvecLeVersementEnc(avant, ligneV, 'inv1'), ligneV, 'inv1').payments.length === 2]);
  const ligneSurLaPiece = { id: v.id, method: v.ligne.method, trace: v.ligne.trace };
  const auMot = { ...ligneSurLaPiece, trace: { momo: traceMomoEnc({ mot: 'Afi K.' })! } };
  dit('L9 le pointage du soir (L14) : prouvee si la reference est tenue, au mot sinon, meme passe par la porte', ['prouvee', 'au-mot'], [
    etatDuMtnNote(ligneSurLaPiece as Any, { reservees: new Map([[v.id, '1234567890']]), duServeur: new Set([v.id]) }),
    etatDuMtnNote(auMot as Any, { reservees: new Map(), duServeur: new Set([v.id]) })]);
  const idM = idDuBoutonDuCompteEnc(compte, 'enc-r1-x');
  dit('L10 le bouton du compte : relu, jamais pris pour un autre', [true, null, null, null], [
    lisLeBoutonDuCompteEnc(idM)?.compte.moyen === 'mtn-momopay' && lisLeBoutonDuCompteEnc(idM)?.id === 'enc-r1-x',
    lisLeBoutonDeLEncaissement(idM), lisLeBoutonDuCompteEnc(idDuBoutonDeLEncaissement('confirmer', 'enc-r1-x')), lisLeBoutonDeLaPose(idM)]);
  const recap = NB(texteDuRecapitulatifEnc({ qui: 'Awa K.', heureRdv: '11:30', rituel: '', noteXof: 20000, pourboireXof: 2000, moyen: 'mtn-momopay', parQui: 'Gérard', finDite: '12:15', erreurXof: 3000, momo }));
  dit('L11 le recapitulatif du MoMo de la Maison', [true, true, true, false], [recap.includes('réglée par MoMo, sur MoMoPay Maison MND'), recap.includes('· référence MTN : 1234567890 ;'),
    recap.includes('Inscrit sur sa pièce : 22 000 F.') && recap.includes('sur le compte de la Maison : la direction le rendra'), recap.includes('À remettre')]);
  const inscrit = NB(texteCestInscritEnc({ qui: 'Awa K.', noteXof: 20000, pourboireXof: 0, moyen: 'mtn-prive', parQui: 'Gérard', finDite: '12:15', honore: true, momo: traceMomoEnc({ mot: 'Afi' }) }));
  const alerte = alerteDeLEncaissementEnc({ parQui: 'Gérard', prenom: 'Awa', totalXof: 25000, moyen: 'mtn-momopay', erreurXof: 3000, momo });
  dit('L12 c est inscrit et l alerte', [true, true, '/trone/#/caisse', 'Awa, 25 000 F par MoMo sur MoMoPay Maison MND, réf. 1234567890, dont 3 000 F reçus en trop, à rendre'], [
    inscrit.includes('sur MoMo Privé, le compte de la Maison, sur sa pièce.'), inscrit.includes('Sans référence MTN : la ligne se pointera ce soir.'), alerte.url, NB(alerte.corps)]);
  /* La lettre de la fonction. */
  const corps = (nom: string): string => { const i = FN.indexOf(`async function ${nom}(`); return i < 0 ? '' : FN.slice(i, FN.indexOf('\n}\n', i)); };
  const montre = corps('montreLaDeclarationEncWa');
  dit('L13 le compte, puis la reference, puis le recapitulatif', true, montre.indexOf("if (moyen === 'mtn-maison') {") > 0
    && montre.indexOf("if (moyen === 'mtn-maison') {") < montre.indexOf('if (!momoSuffitEnc(d.momo)) return await prendsLaReferenceEncWa(')
    && montre.indexOf('prendsLaReferenceEncWa(') < montre.indexOf('texteDuRecapitulatifEnc({'));
  const inscris = corps('inscrisLEncaissementWa');
  dit('L14 le MoMo de la Maison ne passe jamais par la ligne a remettre', true, inscris.indexOf('return await inscrisLeMtnDeLaMaisonWa(k, l, arrete);') >= 0
    && inscris.indexOf('return await inscrisLeMtnDeLaMaisonWa(k, l, arrete);') < inscris.indexOf(".from('tpe_especes').insert("));
  const mtn = corps('inscrisLeMtnDeLaMaisonWa');
  dit('L15 le reste relu, la reference tenue, la porte, puis l honneur et inscrit', true,
    mtn.indexOf('!== arrete.noteXof + arrete.resteDuXof) return await rate(TEXTE_NOTE_BOUGEE_ENC);') > 0
    && mtn.indexOf('reserveLaReferenceEncWa(k.sb, l, momo.ref)') > mtn.indexOf('TEXTE_NOTE_BOUGEE_ENC')
    && mtn.indexOf("k.sb.rpc('verse_sur_la_piece'") > mtn.indexOf('reserveLaReferenceEncWa(k.sb, l, momo.ref)')
    && mtn.indexOf('honoreLeRdvEncWa(') > mtn.indexOf("k.sb.rpc('verse_sur_la_piece'") && mtn.includes("'a-remettre', 'inscrit'") && mtn.includes('if (!v?.ok) return await rate('));
  dit('L16 le serveur reserve au nom de qui a declare', true, corps('reserveLaReferenceEncWa').includes("p_par: parDeLaDeclarationEnc(l.staff_id, String(l.data?.parQui ?? ''))")
    && corps('libereLaReferenceEncWa').includes("p_par: parDeLaDeclarationEnc(l.staff_id, String(l.data?.parQui ?? ''))"));
  {
    /* LA RÉFÉRENCE D'UN CRÉDIT (Portes, vague C, 0299, 17 décembre 2026) :
       `reserve_la_reference_mtn` et `libere_la_reference_mtn` deviennent des
       enveloppes, à signature INCHANGÉE. Les paramètres nommés que cette
       fonction envoie sont exactement les siens (une surcharge rendrait
       PostgREST ambigu) ; chaque raison qu'elle peut rendre pour une pièce est
       lue ici. Le jeu dans la base : verifie-la-reference-d-un-credit. */
    const sql = lit('supabase/migrations/0299_la_reference_d_un_credit.sql');
    const params = (s: string) => [...s.matchAll(/\b(p_[a-z_]+)\s+text\b/g)].map((m) => m[1]);
    const enveloppe = sql.match(/create or replace function public\.reserve_la_reference_mtn\(([\s\S]*?)\) returns jsonb/)?.[1] ?? '';
    const enveloppeLibere = sql.match(/create or replace function public\.libere_la_reference_mtn\(([\s\S]*?)\) returns jsonb/)?.[1] ?? '';
    const envoyes = (f: string) => [...corps(f).matchAll(/\b(p_[a-z_]+):/g)].map((m) => m[1]);
    dit('L16b [vague C] 0299 garde les enveloppes a six et deux parametres ; whatsapp-automate envoie exactement leurs noms', [
      ['p_ref', 'p_versement_id', 'p_piece_id', 'p_lue', 'p_branch_id', 'p_par'], ['p_versement_id', 'p_par'], 1, 1, true, true,
    ], [params(enveloppe), params(enveloppeLibere), sql.split('create or replace function public.reserve_la_reference_mtn(').length - 1,
      sql.split('create or replace function public.libere_la_reference_mtn(').length - 1,
      JSON.stringify(envoyes('reserveLaReferenceEncWa').slice().sort()) === JSON.stringify(params(enveloppe).slice().sort()),
      JSON.stringify(envoyes('libereLaReferenceEncWa').slice().sort()) === JSON.stringify(params(enveloppeLibere).slice().sort())]);
    dit('L16c [vague C] l enveloppe ne parle que de pieces : ses raisons sont toutes lues par whatsapp-automate', true,
      ['prise', 'collecte', 'illisible', 'sans_versement', 'sans_piece', 'equipe', 'versement_ecrit', 'pas_a_vous', 'sans_qui']
        .every((r) => verdictMtnEnc({ ok: false, raison: r }).ok === false && (verdictMtnEnc({ ok: false, raison: r }) as { raison: string }).raison === r)
      && /return public\.reserve_la_reference_d_un_credit\('mtn', p_ref, 'piece', p_piece_id, p_versement_id, p_lue, p_branch_id, p_par\);/.test(sql));
  }
  const bouton = corps('joueLeBoutonDeLEncaissementWa');
  dit('L17 Corriger libere la reference', true, bouton.includes('if (ok) await libereLaReferenceEncWa(c.sb, l);'));
  const laDemande = corps('laDemandeDeLEquipe');
  dit('L18 la reponse a la reference : celle de qui a declare, avant tout le reste', true, laDemande.includes('if (attend && reponse && attend.staff_id === qui.staffId) {')
    && laDemande.indexOf('if (attend && reponse && attend.staff_id === qui.staffId) {') < laDemande.indexOf('if (boutons.length > 0) {'));
  dit('L19 un bouton de compte se joue avant les autres, par qui a declare', true, laDemande.indexOf('lisLeBoutonDuCompteEnc(id)') < laDemande.indexOf('lisLeBoutonDeLEncaissement(id)')
    && corps('joueLeBoutonDuCompteEncWa').includes("l.staff_id !== c.qui.staffId || l.etat !== 'a-confirmer'"));
  dit('L20 Confirmer exige le compte et la reference', true, corps('confirmeLEncaissementWa').includes("(estUnMoyenDeLaMaisonEnc(moyenDit) && (!momoSuffitEnc(d.momo) || pourboireEtResteDuEnc(arrete)))) return"));
  dit('L21 la version du lot 3b', true, /const VERSION = '[^']*2026-12-03-[f-z] · [^']*lot 3b/.test(FN));
  dit('L22 l honneur recopie le versement', true, corps('honoreLeRdvEncWa').includes('const d = en.versement && l.piece_id ? rdvAvecLeVersementEnc(row.data, en.versement, l.piece_id) : row.data;'));
}

/* ══ M. LOT 3e : CE QUE VOIT LA DIRECTION ═══════════════════════════════ */
{
  const arrete = { noteXof: 20000, pourboireXof: 0, erreurXof: 3000, remiseXof: 0, resteDuXof: 0, totalXof: 23000 };
  dit('M1 le rendez-vous garde combien, comment, l erreur', { totalXof: 23000, moyen: 'especes', erreurXof: 3000 }, encaisseDuRdvEnc(arrete, 'especes'));
  const rdvs = [
    { id: 'r1', date: '2026-12-03', time: '11:30', clientName: 'Awa K.', finReelle: { le: '2026-12-03T11:15:00Z', dite: '12:15' },
      encaissePar: { staffId: 'st1', prenom: 'Gérard', demande: 'enc-r1', le: '2026-12-03T11:20:00Z', ...encaisseDuRdvEnc(arrete, 'especes') } },
    { id: 'r2', date: '2026-12-05', time: '16:00', clientName: 'Ama B.', deplacePar: 'equipe', deplaceLe: '2026-12-03T09:00:00Z', deplaceParNom: 'Nassim', deplaceDe: { date: '2026-12-04', time: '14:00' } },
    { id: 'r3', date: '2026-12-17', time: '16:00', clientName: 'Afi C.', poseeVia: 'whatsapp-equipe', poseePar: 'Aimé', creeLe: '2026-12-03T10:00:00Z' },
    { id: 'r4', date: '2026-12-02', time: '10:00', clientName: 'Hier', encaissePar: { staffId: 'st1', prenom: 'Gérard', demande: 'enc-r4', le: '2026-12-02T10:00:00Z' } },
  ];
  const gestes = gestesDeLEquipeDuJour(rdvs, '2026-12-03', (r) => String(r.clientName ?? ''));
  dit('M2 les gestes du jour, le plus recent d abord, jamais ceux d hier', ['encaisse', 'pose', 'deplace'], gestes.map((g) => g.genre));
  const l = ligneDuGesteDeLEquipe(gestes[0]);
  dit('M3 la ligne de l encaissement dit l erreur', ['Encaissé par Gérard sur WhatsApp : 23 000 F', true, true], [NB(l.titre), NB(l.detail).includes('dont 3 000 F reçus en trop, à rendre'), NB(l.detail).includes('fini à 12 h 15')]);
  const fil = lignesEnDirect({ jour: '2026-12-03', minutes: 700, encaisseXof: 0, pourboiresXof: 0, aEncaisser: { n: 0, xof: 0 }, rdvs: [], sansReponse: { n: 0, plusAncienneMin: null }, ferme: false, placesLibres: [], aConfirmer: 0, parLEquipe: gestes });
  dit('M4 En direct porte une ligne par geste de l equipe', ['equipe-enc-r1', 'equipe-pose-r3', 'equipe-dep-r2'], fil.filter((x) => x.cle.startsWith('equipe-')).map((x) => x.cle));
  const fiche = ceQueLEquipeAFaitSurLaFiche(rdvs[0]).map(NB);
  dit('M5 la fiche du rendez-vous : la fin reelle, l encaissement et l erreur', [true, true], [fiche[0] === 'Fini à 12 h 15, dit par Gérard sur WhatsApp', !!fiche[1]?.includes('dont 3 000 F reçus en trop, à rendre')]);
  dit('M6 la fiche les montre, En direct les recoit', true, lit('src/apps/trone/routes/clients/_shared.tsx').includes('const lignes = ceQueLEquipeAFaitSurLaFiche(appt);')
    && lit('src/apps/trone/routes/clients/_shared.tsx').includes('{lignes.map((t) => <span key={t}>{t}</span>)}')
    && lit('src/apps/trone/routes/pilotage/perle-donnees.ts').includes('parLEquipe: gestesDeLEquipeDuJour(rdvs, jour,'));
  const FN2 = lit('supabase/functions/whatsapp-automate/index.ts');
  dit('M7 l honneur garde l encaissement ; les especes aussi', true, FN2.includes('demande: l.id, le, ...(en.encaisse ?? {}) },')
    && FN2.includes('const honore = await honoreLeRdvEncWa(k.sb, l, ms, { encaisse: encaisseDuRdvEnc(arrete, moyen) });'));
  void compteDuMoyenEnc;
  /* Effacer un rendez-vous encaissé par l'équipe : la fenêtre le dit (enquête du 3 décembre). */
  dit('M8 avant d effacer : encaisse sur WhatsApp, l argent a remettre reste ; le MoMo de la Maison aussi ; sinon rien', [
    'Encaissé par Gérard sur WhatsApp : sa pièce et l’argent à remettre restent, à recevoir au TPE de poche.',
    'Encaissé par Gérard sur WhatsApp, par MoMo sur MoMoPay Maison MND : sa pièce et son versement restent.', '',
  ], [encaisseParLEquipeAvantDEffacer({ encaissePar: { prenom: 'Gérard', moyen: 'especes' } }), encaisseParLEquipeAvantDEffacer({ encaissePar: { prenom: 'Gérard', moyen: 'mtn-momopay' } }),
    encaisseParLEquipeAvantDEffacer({})]);
  const CARNET = lit('src/apps/trone/routes/clients/Carnet.tsx');
  const SHARED = lit('src/apps/trone/routes/clients/_shared.tsx');
  dit('M9 les deux fenetres « Supprimer ce rendez-vous » le disent', true,
    CARNET.includes("suite: [encaisseParLEquipeAvantDEffacer(a), aEteEncaisse(a) ? 'Son encaissement est annulé avec lui")
    && SHARED.includes("suite: [encaisseParLEquipeAvantDEffacer(appt), encaisse ? 'Son encaissement est annulé avec lui"));
}

/* ══ N. LOT 3d : UNE REMISE HORS REGLE PART A LA DIRECTION ═══════════════ */
{
  const idA = idDuBoutonDeLAccordEnc(true, 'enc-r1-x');
  const idR = idDuBoutonDeLAccordEnc(false, 'enc-r1-x');
  dit('N1 Accepter et Refuser, relus, jamais pris pour un autre bouton', [{ oui: true, id: 'enc-r1-x' }, { oui: false, id: 'enc-r1-x' }, null, null, null, null], [
    lisLeBoutonDeLAccordEnc(idA), lisLeBoutonDeLAccordEnc(idR), lisLeBoutonDeLEncaissement(idA), lisLeBoutonDuCompteEnc(idR), lisLeBoutonDeLaPose(idA),
    lisLeBoutonDeLAccordEnc(idDuBoutonDeLEncaissement('confirmer', 'enc-r1-x'))]);
  const base = { resteXof: 20000, montantXof: 8000, pourboireXof: 0, remiseXof: 12000, remisePct: 0, remiseDejaLa: false };
  dit('N2 accordee, la remise suit le chemin des autres ; refusee ou absente, la direction', ['remise-a-la-direction', 'juste', 'remise-a-la-direction', 'juste'], [
    partageAvecLAccordEnc(base).cas, partageAvecLAccordEnc(base, { oui: true }).cas, partageAvecLAccordEnc(base, { oui: false }).cas,
    partageAvecLAccordEnc({ ...base, remiseXof: 2000, montantXof: 18000, remiseDejaLa: true }, { oui: true }).cas]);
  const carte = carteDeLaRemiseAAccorder({ id: 'enc-r1-x', reste_vu_xof: 20000, data: { parQui: 'Gérard', qui: 'Awa K.', heureRdv: '11:30', aAccorder: { remiseXof: 12000, plafondXof: 10000, pourquoi: 'plafond', demandeLe: '' } } });
  dit('N3 la carte et la demande disent qui, combien, pourquoi', true, NB(carte.texte).includes('Gérard demande une remise de 12 000 F pour le rendez-vous de Awa K.') && NB(carte.texte).endsWith('plus de la moitié. L’accordez-vous ?'));
  const corps = (nom: string): string => { const i = FN.indexOf(`async function ${nom}(`); return i < 0 ? '' : FN.slice(i, FN.indexOf('\n}\n', i)); };
  const demande = corps('demandeLaRemiseALaDirectionWa');
  dit('N4 la demande : une fois, sous condition, puis l equipe, la direction par WhatsApp fenetre ouverte ou par le modele, et l alerte', true,
    demande.indexOf("avanceLEncWa(k.sb, l.id, 'a-confirmer', 'a-confirmer', { ...d, aAccorder })") > 0
    && demande.indexOf("avanceLEncWa(k.sb, l.id, 'a-confirmer', 'a-confirmer', { ...d, aAccorder })") < demande.indexOf('texteRemiseDemandeeEnc(')
    && demande.includes('if (await fenetreOuverteWa(k.sb, dir.numero, ms)) {') && demande.includes('} else if (modele) {')
    && demande.includes("const modele = (Deno.env.get('WA_TEMPLATE_REMISE') ?? '').trim();")
    && demande.includes("await alerteALaDirectionEncWa({ titre: 'Une remise à accorder', corps, url: '/trone/#/demander-a-perle' });"));
  const accorde = corps('accordeLaRemiseWa');
  dit('N5 la reponse : une fois, sous condition ; refusee, annulee ; accordee, le recapitulatif repart', true,
    accorde.includes("if (!l || l === 'erreur' || l.etat !== 'a-confirmer' || !l.data?.aAccorder || l.data?.accord) return")
    && accorde.includes("avanceLEncWa(sb, l.id, 'a-confirmer', oui ? 'a-confirmer' : 'annule', data)") && accorde.includes('await montreLaDeclarationEncWa(k, vue, partageDeLaLigneEnc(vue));'));
  dit('N6 seule la direction repond : son numero (WhatsApp) ou est_direction (le Trone)', true,
    corps('joueLeBoutonDeLAccordWa').includes('if (!direction.some((x) => x.teamId === c.qui.staffId)) {')
    && FN.includes("const { data: estDir, error: errDir } = await commeAppelant.rpc('est_direction');")
    && FN.includes("if (errDir || estDir !== true) return jsonCors({ ok: false, erreur: 'réservé à la direction' }, 403);")
    && corps('laDemandeDeLEquipe').indexOf('lisLeBoutonDeLAccordEnc(id)') < corps('laDemandeDeLEquipe').indexOf('lisLeBoutonDuCompteEnc(id)'));
  dit('N7 le partage de la ligne lit l accord', true, FN.includes('return partageAvecLAccordEnc({') && FN.includes('}, d.accord);'));
  const CARTE = lit('src/apps/trone/routes/pilotage/RemisesAAccorder.tsx');
  dit('N8 la carte du Trone : dans En direct, Accepter et Refuser par la porte de la direction', true,
    lit('src/apps/trone/routes/pilotage/DemanderAPerle.tsx').includes('<RemisesAAccorder />')
    && CARTE.includes("supabase.functions.invoke('whatsapp-automate', { body: { remiseAccord: { id, oui } } })")
    && CARTE.includes(".eq('etat', 'a-confirmer').not('data->aAccorder', 'is', null).is('data->accord', null)"));
  dit('N9 la version du lot 3d', true, /const VERSION = '[^']*2026-12-03-[g-z] · [^']*lot 3d/.test(FN));
}

/* ══ J. LA 0271 DANS PGLITE ═════════════════════════════════════════════ */
const MAISON = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  -- Comme Supabase : toute table neuve est donnée d'office aux trois rôles ; la 0271 doit reprendre l'écriture.
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  create table public.reglage_du_banc (staff boolean not null);
  insert into public.reglage_du_banc values (true);
  create function public.is_staff() returns boolean language sql stable as $$ select staff from public.reglage_du_banc limit 1 $$;
  create table public.appels_du_banc (nom text, corps jsonb);
  create function public.appelle_fonction_edge(nom text, corps jsonb) returns bigint language plpgsql as $$
  begin insert into public.appels_du_banc values (nom, corps); return 1; end $$;
  create table public.tpe_especes (
    id text primary key, branch_id text not null, membre_id text not null, nom text not null, rdv_id text not null, piece_id text not null,
    montant_xof integer not null check (montant_xof > 0), prenom text, prestations text, declare_le timestamptz not null default now(),
    statut text not null default 'a-remettre' check (statut in ('a-remettre', 'recue', 'refusee')), traite_le timestamptz, traite_par text, encaissement_id text);
  create unique index tpe_especes_une_par_seance on public.tpe_especes (rdv_id) where statut = 'a-remettre';
`;
async function laBase(): Promise<Any> {
  const dossier = process.env.BANC_PGLITE;
  if (!dossier) return null;
  try {
    const m = await import(pathToFileURL(path.join(dossier, 'node_modules/@electric-sql/pglite/dist/index.js')).href);
    return m?.PGlite ?? null;
  } catch { return null; }
}
const PGlite = await laBase();
if (!PGlite) {
  console.log('SAUTE la 0271 dans PGlite : PGlite absent (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite>)');
} else {
  const base = new PGlite();
  await base.exec(MAISON);
  let erreur: string | null = null;
  try { await base.exec(SQL); } catch (e) { erreur = String((e as Error)?.message ?? e); }
  dit('J0 la 0271 passe', null, erreur);
  let erreur2: string | null = null;
  try { await base.exec(SQL); } catch (e) { erreur2 = String((e as Error)?.message ?? e); }
  dit('J0b la 0271 se rejoue', null, erreur2);
  if (!erreur) {
    const un = async (q: string, p: unknown[] = []): Promise<Any> => (await base.query(q, p)).rows[0];
    const essaie = async (q: string, p: unknown[] = []): Promise<string | null> => { try { await base.query(q, p); return null; } catch (e) { return String((e as Error)?.message ?? e); } };
    const pose = (id: string, rdv: string, etat = 'a-preparer') => base.query(
      'insert into public.encaissements_de_l_equipe (id, branch_id, rdv_id, staff_id, numero, data, etat) values ($1, $2, $3, $4, $5, $6, $7)',
      [id, 'b1', rdv, 'st1', '22900000001', JSON.stringify({ montantXof: 20000 }), etat]);
    await pose('enc-r1-a', 'r1');
    dit('J1 une seule declaration ouverte par rendez-vous', true, !!(await essaie("insert into public.encaissements_de_l_equipe (id, rdv_id, staff_id, numero) values ('enc-r1-b', 'r1', 'st1', 'n')")));
    dit('J2 un etat inconnu est refuse', true, !!(await essaie("insert into public.encaissements_de_l_equipe (id, rdv_id, staff_id, numero, etat) values ('enc-r9-a', 'r9', 'st1', 'n', 'paye')")));
    dit('J3 un premier poste reserve', true, (await un("select public.reserve_l_encaissement('enc-r1-a') as ok")).ok);
    dit('J4 un second poste ne reserve pas', false, (await un("select public.reserve_l_encaissement('enc-r1-a') as ok")).ok);
    await pose('enc-r2-a', 'r2');
    dit('J5 preparer sans reservation : rien', false, (await un("select public.prepare_l_encaissement('enc-r2-a', 'inv1', 20000) as ok")).ok);
    await base.query("update public.encaissements_de_l_equipe set reserve_le = now() - interval '91 seconds' where id = 'enc-r1-a'");
    dit('J6 apres 90 secondes, un autre reprend', true, (await un("select public.reserve_l_encaissement('enc-r1-a') as ok")).ok);
    dit('J7 un reste avec une piece vide est refuse', true, !!(await essaie("select public.prepare_l_encaissement('enc-r1-a', '', 20000)")));
    dit('J8 aucun appel avant la piece', 0, Number((await un('select count(*)::int as n from public.appels_du_banc')).n));
    dit('J9 la piece dite', true, (await un("select public.prepare_l_encaissement('enc-r1-a', 'inv1', 20000) as ok")).ok);
    const l = await un("select etat, piece_id, reste_vu_xof, reserve_le from public.encaissements_de_l_equipe where id = 'enc-r1-a'");
    dit('J10 prepare, sa piece, son reste, la reservation levee', ['prepare', 'inv1', 20000, null], [l.etat, l.piece_id, l.reste_vu_xof, l.reserve_le]);
    const appel = await un('select nom, corps from public.appels_du_banc');
    dit('J11 la base rappelle whatsapp-automate', ['whatsapp-automate', 'encaissement-equipe', 'enc-r1-a'], [appel?.nom, appel?.corps?.geste, appel?.corps?.id]);
    dit('J12 preparer deux fois : rien', false, (await un("select public.prepare_l_encaissement('enc-r1-a', 'inv1', 20000) as ok")).ok);
    await base.query("update public.encaissements_de_l_equipe set etat = 'a-confirmer' where id = 'enc-r1-a'");
    await base.query("update public.encaissements_de_l_equipe set etat = 'a-remettre' where id = 'enc-r1-a'");
    dit('J13 confirmer et inscrire n appellent rien', 1, Number((await un('select count(*)::int as n from public.appels_du_banc')).n));
    await pose('enc-r1-c', 'r1');
    dit('J14 inscrite, une nouvelle declaration peut s ouvrir', 'a-preparer', (await un("select etat from public.encaissements_de_l_equipe where id = 'enc-r1-c'")).etat);
    await pose('enc-r3-a', 'r3', 'a-poser-le-geste');
    await un("select public.reserve_l_encaissement('enc-r3-a') as ok");
    dit('J15 le geste pose (3c)', true, (await un("select public.geste_pose_sur_l_encaissement('enc-r3-a', 18000) as ok")).ok);
    dit('J16 le geste pose rappelle aussi', 2, Number((await un('select count(*)::int as n from public.appels_du_banc')).n));
    await pose('enc-r4-a', 'r4');
    await un("select public.reserve_l_encaissement('enc-r4-a') as ok");
    dit('J17 rien a regler : pas de piece, reste nul', true, (await un("select public.prepare_l_encaissement('enc-r4-a', '', 0) as ok")).ok);
    await base.query('update public.reglage_du_banc set staff = false');
    dit('J18 hors du personnel, refuse', true, /personnel/.test(String(await essaie("select public.reserve_l_encaissement('enc-r1-c')"))));
    await base.query('update public.reglage_du_banc set staff = true');
    const commeUnRole = async (q: string): Promise<string | null> => {
      try { await base.exec(q); return null; } catch (e) { return String((e as Error)?.message ?? e); } finally { await base.exec('reset role'); }
    };
    dit('J19 anon ne reserve pas', true, /permission/.test(String(await commeUnRole("set role anon; select public.reserve_l_encaissement('enc-r1-c');"))));
    dit('J20 l equipe n ecrit pas la table', true, /permission/.test(String(await commeUnRole("set role authenticated; update public.encaissements_de_l_equipe set etat = 'inscrit';"))));
    dit('J20b l equipe reserve (is_staff juge)', null, await commeUnRole("set role authenticated; select public.reserve_l_encaissement('enc-r1-c');"));
    const cols = (await base.query("select column_name, column_default from information_schema.columns where table_name = 'tpe_especes' and column_name in ('source', 'moyen', 'pourboire_xof') order by column_name")).rows as Any[];
    dit('J21 tpe_especes gagne source, moyen, pourboire', ['moyen', 'pourboire_xof', 'source'], cols.map((c) => c.column_name));
    dit('J22 une ligne d avant reste du TPE', true, !(await essaie("insert into public.tpe_especes (id, branch_id, membre_id, nom, rdv_id, piece_id, montant_xof) values ('esp-1', 'b1', 'm1', 'Gerard', 'r7', 'inv7', 1000)"))
      && (await un("select source, pourboire_xof from public.tpe_especes where id = 'esp-1'")).source === 'tpe');
    dit('J23 un moyen inconnu est refuse', true, !!(await essaie("insert into public.tpe_especes (id, branch_id, membre_id, nom, rdv_id, piece_id, montant_xof, source, moyen) values ('esp-2', 'b1', 'm1', 'Gerard', 'r8', 'inv8', 1000, 'whatsapp', 'mtn-perso')")));
    dit('J24 une ligne de WhatsApp, MoMo de l employe', null, await essaie("insert into public.tpe_especes (id, branch_id, membre_id, nom, rdv_id, piece_id, montant_xof, source, moyen, pourboire_xof) values ('esp-3', 'b1', 'm1', 'Gerard', 'r9', 'inv9', 1000, 'whatsapp', 'mtn-employe', 500)"));
    dit('J25 une source inconnue est refusee', true, !!(await essaie("insert into public.tpe_especes (id, branch_id, membre_id, nom, rdv_id, piece_id, montant_xof, source) values ('esp-4', 'b1', 'm1', 'Gerard', 'r10', 'inv10', 1000, 'site')")));
  }
}

console.log(`\n${vus - ko} / ${vus} epreuves tiennent.`);
if (ko > 0) process.exit(1);
