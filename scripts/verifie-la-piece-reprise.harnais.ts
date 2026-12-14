/* LA PIÈCE REPRISE, ÉPROUVÉE — `node scripts/verifie-la-piece-reprise.mjs [--prouve]`.

   3 décembre 2026, les Portes du paiement, V3 (P9, écran F de la maquette
   RL9nsdpE…) : un rituel qui a déjà sa pièce s'encaisse dans la vente de la
   Caisse, et le versement s'inscrit sur CETTE pièce.

   I.   LE DÉPLACEMENT. `lignesDuRituel` vivait en fermeture dans la fenêtre
        « Encaisser le rituel » (clients/actions.tsx, 7f06df049). Ce banc
        garde ICI la fermeture d'avant, recopiée mot pour mot, et compare les
        deux sorties (sans les identifiants de ligne, tirés au hasard) sur des
        centaines de cas : prestations disparues du catalogue, remises de
        ligne en % et en francs, forfaits avec leur contenu, Moment, net
        au-dessus et au-dessous des prix pleins, rituel sans prestation.
   II.  LA RÈGLE DE LA REPRISE, JOUÉE sur des données : aucune pièce jumelle ;
        le journal (l'ancien, matérialisé, plus le nouveau) ; le statut qui
        suit l'argent, au franc ; l'acompte une seule fois ; les lignes de
        Gamme gardées ; le Moment en une ligne sans remise ; une séance 2+
        d'une série sans lignes à zéro ; la date au jour du rituel ; des
        identifiants de versement uniques ; une clé de reçu par versement ;
        horsCarnet qui bloque, et « Inscrire au carnet » qui le lève ; la
        Gamme sur son propre versement ; « Marquer payée » inchangé.
   III. LE CÂBLAGE, lu dans les fichiers (l'adresse, la vente, la fenêtre).

   Montants et noms inventés. Sortie ASCII : la console de Windows. */
import { readFileSync } from 'node:fs';
import {
  acompteDejaSurLaPiece, estLAcompteVrai, lignesDuRituel, NOTE_DU_CARNET_MONTE, remiseDuRituelSurLaPiece,
} from '../src/apps/trone/routes/vente/caisse/lignes-du-rituel-pur';
import {
  NOTE_DE_LA_GAMME, lAcompteAMonter, repriseDeLaPiece, separeLaGamme, soldeDeLaPiece, verseSurLaPiece, versementsDuTicket,
  lArgentAMonterSurLaPiece, leCarnetDeLaReprise, laGammeEnArgent, ceQueDemandeLaReprise, laPieceAChange, horsGammeSurLaReprise,
} from '../src/apps/trone/routes/vente/encaissement-pur';
import { raisonSansRecu } from '../src/shared/recu-whatsapp';
import { laFenetreEncore, lisLAdresse } from '../src/apps/trone/routes/vente/caisse/adresse-de-la-caisse-pur';
import { argentHorsDuCarnet, inscritAuCarnet } from '../src/shared/caisse-du-versement';
import { CLE_DE_LA_PIECE, CLE_DU_VERSEMENT, cleDuRecu } from '../src/shared/une-piece-un-message-pur';
import {
  ligneFacture, ligneProduit, invoiceTotal, invoiceResteXof, invoiceRegleXof, ligneNetXof,
  type Invoice, type InvoiceLine, type InvoicePayment,
} from '../src/shared/finance';
import { ligneDesFraisDeCarte, NOTE_FRAIS_DE_CARTE } from '../src/shared/frais-de-carte-pur';
import { forfaitDuTiers, momentEnTroisDuRang, ditLaPart } from '../src/shared/le-moment-en-trois-pur';
import type { Appointment } from '../src/shared/agenda';

/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
type Any = any;

let ko = 0;
let n = 0;
const ascii = (v: unknown): string =>
  (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${ascii(nom).slice(1, -1)}${ok ? '' : ` -> ${ascii(obtenu)}`}`);
  if (!ok) console.log(`       attendu ${ascii(attendu)}`);
};
/* La faute de `--prouve`, servie aussi à la lecture des sources : le dépôt n'est jamais écrit. */
declare const __FAUTE__: { fichier: string; avant: string; apres: string } | null;
const lis = (f: string): string => {
  const s = readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  const faute = typeof __FAUTE__ !== 'undefined' ? __FAUTE__ : null;
  return faute && faute.fichier === f ? s.split(faute.avant).join(faute.apres) : s;
};
const sansCommentaires = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/* Un hasard rejouable. */
let graine = 20261203;
const hasard = (): number => { graine = (graine * 1103515245 + 12345) % 2147483648; return graine / 2147483648; };
const entre = (a: number, b: number): number => a + Math.floor(hasard() * (b - a + 1));
const unDe = <T,>(t: readonly T[]): T => t[Math.floor(hasard() * t.length)];

/* ══════════ I. LE DÉPLACEMENT ══════════ */
console.log('I. Le deplacement de lignesDuRituel');

type Sv = { id: string; name: string; includes?: { serviceId: string }[] };
type Cas = {
  services: Sv[]; serviceIds: string[]; svcWeights: number[]; remisesLignes: ({ pct?: number; xof?: number } | null)[];
  momentEnTrois: boolean; nomForfait: string; libelle: string; net: number;
};
const detailDe = (sv: Sv, unit: number): string[] => (sv.includes ?? []).map((i) => `${i.serviceId} · ${unit} F`);

/* LA FERMETURE D'AVANT, recopiée de clients/actions.tsx (7f06df049), seuls
   `detailDuForfait` (le détail du forfait) et `apptLabel` (le libellé) sont
   passés par le cas. */
function lignesDAvant(c: Cas): { lignes: InvoiceLine[]; remise: number } {
  const { services, svcWeights, nomForfait, net } = c;
  const appt = { serviceIds: c.serviceIds, momentEnTrois: c.momentEnTrois, remisesLignes: c.remisesLignes };
  const remiseDeLigne = (a: { remisesLignes?: ({ pct?: number; xof?: number } | null)[] }, i: number): { pct: number; xof: number } => {
    const r = a.remisesLignes?.[i];
    return { pct: Math.max(0, Math.min(100, r?.pct ?? 0)), xof: Math.max(0, r?.xof ?? 0) };
  };
  const grossSum = svcWeights.reduce((s, w) => s + w, 0);
  const lignesDuRituelDAvant = (): InvoiceLine[] => {
    if (services.length === 0) return [ligneFacture(nomForfait || c.libelle, net)];
    if (appt.momentEnTrois) return [ligneFacture(nomForfait || c.libelle, net)];
    const posRituel = services.map((sv) => appt.serviceIds.indexOf(sv.id));
    const l = services.map((sv, idx) => {
      const ligne = ligneFacture(sv.name, svcWeights[idx]);
      const r = remiseDeLigne(appt, posRituel[idx] >= 0 ? posRituel[idx] : idx);
      if (r.pct > 0) ligne.discountPct = r.pct;
      if (r.xof > 0) ligne.discountXof = r.xof;
      const dedans = (sv.includes?.length ?? 0) > 0
        ? detailDe(sv, ligne.unitXof)
        : [];
      if (dedans.length > 0) ligne.detail = dedans;
      return ligne;
    });
    if (net > grossSum) l.push(ligneFacture('Ajustement · prix consenti ce jour-là', net - grossSum));
    return l;
  };
  const lines = lignesDuRituelDAvant();
  const netDesLignes = lines.reduce((s, l) => s + ligneNetXof(l), 0);
  const detailRemise = services.length > 0 && netDesLignes > net ? netDesLignes - net : 0;
  return { lignes: lines, remise: detailRemise };
}

const sansId = (l: readonly InvoiceLine[]) => l.map(({ id: _id, ...r }) => r);
const CATALOGUE: Sv[] = [
  { id: 'sv-a', name: 'Resserrage' }, { id: 'sv-b', name: 'Soin profond' }, { id: 'sv-c', name: 'Shampoing' },
  { id: 'sv-d', name: 'Forfait Signature', includes: [{ serviceId: 'sv-a' }, { serviceId: 'sv-b' }] },
  { id: 'sv-e', name: 'Coloration' },
];
let pareils = 0;
const CAS = 600;
for (let k = 0; k < CAS; k++) {
  const nb = entre(0, 4);
  const serviceIds = Array.from({ length: nb }, () => unDe([...CATALOGUE.map((s) => s.id), 'sv-disparue']));
  const services = serviceIds.map((id) => CATALOGUE.find((s) => s.id === id)).filter((s): s is Sv => !!s);
  const svcWeights = services.map(() => entre(0, 12) * 2500);
  const remisesLignes = serviceIds.map(() => unDe([null, { pct: 10 }, { pct: 20 }, { xof: 2000 }, { pct: 15, xof: 1000 }, { pct: 120 }, { xof: -50 }]));
  const brut = svcWeights.reduce((s, w) => s + w, 0);
  const c: Cas = {
    services, serviceIds, svcWeights, remisesLignes,
    momentEnTrois: hasard() < 0.15,
    nomForfait: unDe(['', '', 'Forfait du jour', 'Le Moment en trois venues · venue 2 sur 3']),
    libelle: services.map((s) => s.name).join(' + ') || unDe(['retwist', '—']),
    net: Math.max(0, Math.round(brut * unDe([0, 0.5, 0.8, 1, 1.2]) + unDe([0, 500, -500]))),
  };
  const avant = lignesDAvant(c);
  const apres = lignesDuRituel({
    services: c.services, serviceIds: c.serviceIds, pleinsXof: c.svcWeights,
    remiseDe: (i) => { const r = c.remisesLignes[i]; return { pct: Math.max(0, Math.min(100, r?.pct ?? 0)), xof: Math.max(0, r?.xof ?? 0) }; },
    moment: c.momentEnTrois, nomForfait: c.nomForfait, libelle: c.libelle, netXof: c.net, detailDe,
  });
  const remiseApres = remiseDuRituelSurLaPiece(apres, c.services.length > 0, c.net);
  if (JSON.stringify(sansId(avant.lignes)) === JSON.stringify(sansId(apres)) && avant.remise === remiseApres) pareils++;
  else if (CAS - pareils <= 3) console.log(`       cas ${k} : ${ascii({ avant: sansId(avant.lignes), apres: sansId(apres), r: [avant.remise, remiseApres] })}`);
}
dit(`la meme sortie que la fermeture d avant, sur ${CAS} cas (lignes, prix, remises de ligne, detail du forfait, Moment, ajustement, remise globale)`, CAS, pareils);

dit('la remise globale ne se lit que sur des prestations reconnues', [0, 5000],
  [remiseDuRituelSurLaPiece([ligneFacture('retwist', 10000)], false, 5000), remiseDuRituelSurLaPiece([ligneFacture('retwist', 10000)], true, 5000)]);

/* ══════════ II. LA RÈGLE DE LA REPRISE ══════════ */
console.log('\nII. La reprise de la piece, jouee');

let compteur = 0;
const nouvelId = () => `ip-t${++compteur}`;
const versement = (id: string, montant: number, date: string, method = 'Espèces', autres: Partial<InvoicePayment> = {}): InvoicePayment =>
  ({ id, date, amountXof: montant, method, ...autres });

/* Une pièce de rituel réglée en partie : Rituel Signature 30 000 + Soin profond
   10 000, 15 000 F reçus le 2 décembre par MTN, numéro et date du rituel. */
const ligneSig = ligneFacture('Rituel Signature', 30000);
const ligneSoin = ligneFacture('Soin profond', 10000);
const pieceEnPartie: Invoice = {
  id: 'inv-partie', branchId: 'b', kind: 'facture', number: 'F-2026-1210', clientId: 'c1', date: '2026-12-02',
  lines: [ligneSig, ligneSoin], globalDiscountPct: 0, theme: 'Rose', status: 'envoyée', apptId: 'rdv-1',
  payments: [versement('ip-mtn-1', 15000, '2026-12-02', 'MTN Collection', { cashbox: 'MTN Collection', time: '09:12' })],
  payment: 'MTN Collection', cashbox: 'MTN Collection',
} as Invoice;
const recales = lignesDuRituel({
  services: [{ id: 'sv-sig', name: 'Rituel Signature' }, { id: 'sv-soin', name: 'Soin profond' }], serviceIds: ['sv-sig', 'sv-soin'],
  pleinsXof: [30000, 10000], remiseDe: () => ({ pct: 0, xof: 0 }), moment: false, nomForfait: '', libelle: 'Rituel Signature + Soin profond', netXof: 40000, detailDe: () => [],
});
const second = versement('ip-esp-2', 25000, '2026-12-03', 'Espèces', { cashbox: 'Caisse du comptoir', time: '15:02' });
const reprise1 = repriseDeLaPiece(pieceEnPartie, {
  lignesDuRituel: recales, remiseDuRituelXof: remiseDuRituelSurLaPiece(recales, true, 40000), versements: [second], apptId: 'rdv-1',
});
const autres: Invoice[] = [{ ...pieceEnPartie, id: 'inv-autre', number: 'MND-0007', apptId: 'rdv-9', payments: [] } as Invoice];
const magasin = verseSurLaPiece([...autres, pieceEnPartie], reprise1);
dit('aucune piece jumelle : la piece reprise remplace la sienne, au meme rang, les autres ne bougent pas',
  [2, 1, 'inv-autre', 'inv-partie', 40000],
  [magasin.length, magasin.filter((p) => p.id === 'inv-partie').length, magasin[0].id, magasin[1].id, invoiceRegleXof(magasin[1])]);
const relue = verseSurLaPiece(magasin, repriseDeLaPiece(magasin[1], { lignesDuRituel: recales, versements: [versement('ip-x', 0, '2026-12-03')] }));
dit('... une seconde reprise de la meme piece : toujours une seule piece sous son identifiant', 1, relue.filter((p) => p.id === 'inv-partie').length);
dit('... une piece effacee entre la lecture et l ecriture s ecrit une fois, l argent n est pas perdu', [1, 'inv-partie'],
  [verseSurLaPiece(autres, reprise1).filter((p) => p.id === 'inv-partie').length, verseSurLaPiece(autres, reprise1)[0].id]);
dit('le journal : l ancien, puis le nouveau, dans l ordre ; le moyen et la caisse du PREMIER versement',
  [['ip-mtn-1', 'ip-esp-2'], 'MTN Collection', 'MTN Collection'],
  [reprise1.payments?.map((p) => p.id), reprise1.payment, reprise1.cashbox]);
const payeeSansJournal: Invoice = { ...pieceEnPartie, id: 'inv-vieille', status: 'payée', payments: undefined, payment: 'Espèces', cashbox: 'Caisse principale', lines: [ligneFacture('Rituel Signature', 30000)] } as Invoice;
const agrandie = repriseDeLaPiece(payeeSansJournal, { lignesDuRituel: recales, versements: [versement('ip-n', 10000, '2026-12-03')] });
dit('... une piece d avant le journal : son versement se materialise (ip-<id>), date et caisse d avant, puis le nouveau',
  [['ip-inv-vieille', 'ip-n'], [30000, 10000], ['2026-12-02', '2026-12-03'], 'Caisse principale', 'payée'],
  [agrandie.payments?.map((p) => p.id), agrandie.payments?.map((p) => p.amountXof), agrandie.payments?.map((p) => p.date), agrandie.payments?.[0].cashbox, agrandie.status]);
const unFrancCourt = repriseDeLaPiece(pieceEnPartie, { lignesDuRituel: recales, versements: [versement('ip-c', 24999, '2026-12-03')] });
const partiel = repriseDeLaPiece(pieceEnPartie, { lignesDuRituel: recales, versements: [versement('ip-p', 10000, '2026-12-03')] });
dit('le statut suit l argent, au franc : 40 000 F recus payee ; 39 999 F envoyee (plus de tolerance de 1 F) ; 10 000 F de plus envoyee, reste 15 000 F',
  ['payée', 'envoyée', 1, 'envoyée', 15000],
  [reprise1.status, unFrancCourt.status, invoiceResteXof(unFrancCourt), partiel.status, invoiceResteXof(partiel)]);
dit('la date reste celle du rituel, le numero et la serie ne changent pas, meme quand l argent entre un autre jour',
  ['2026-12-02', 'F-2026-1210', '2026-12-03'], [reprise1.date, reprise1.number, reprise1.payments?.[1].date]);

/* L'acompte. */
const acompteSurLaPiece: Invoice = { ...pieceEnPartie, id: 'inv-ac', payments: [versement('ip-ac', 10000, '2026-11-28', 'Acompte', { note: 'Acompte reçu avant le comptoir' })] } as Invoice;
const rdvAcompte = { depositXof: 10000, depositConfirmed: true } as Pick<Appointment, 'depositXof' | 'depositConfirmed'>;
dit('l acompte une seule fois : deja sur la piece, rien a monter ; absent, il monte ; non verifie, rien ; aucune piece, il monte',
  [true, 0, 10000, 0, 10000],
  [acompteDejaSurLaPiece(acompteSurLaPiece), lAcompteAMonter(rdvAcompte, acompteSurLaPiece), lAcompteAMonter(rdvAcompte, pieceEnPartie),
    lAcompteAMonter({ depositXof: 10000, depositConfirmed: false }, pieceEnPartie), lAcompteAMonter(rdvAcompte, undefined)]);
const dejaRecu = [{ date: '2026-11-28', amountXof: 10000, note: 'Acompte reçu avant le comptoir' }, { date: '2026-12-02', amountXof: 15000, note: 'Reçu au Carnet avant le comptoir' }];
/* Sur la reprise, le carnet a reçu 15 000 F le 20 novembre, déjà sur la pièce : il ne remonte pas. */
const dejaRecuDuCarnet = [{ date: '2026-11-20', amountXof: 15000, note: 'Reçu au Carnet avant le comptoir' }, { date: '2026-11-28', amountXof: 10000, note: 'Acompte reçu avant le comptoir' }];
const surReprise = versementsDuTicket({
  nouvelId, date: '2026-12-03', comptantXof: 25000, moyen: 'Espèces', avoirXof: 0, acompteXof: 10000, acompteDate: '2026-11-28', dejaRecu: dejaRecuDuCarnet, reprise: true,
});
const surPieceNeuve = versementsDuTicket({ nouvelId, date: '2026-12-03', comptantXof: 25000, moyen: 'Espèces', avoirXof: 0, acompteXof: 25000, dejaRecu });
dit('versementsDuTicket sur une reprise : l argent deja recu ne se reecrit pas en Acompte ; l acompte verifie, une fois, date de sa reconnaissance',
  [[['Acompte', 10000, '2026-11-28', 'Acompte reçu avant le comptoir'], ['Espèces', 25000, '2026-12-03', undefined]]],
  [surReprise.map((v) => [v.method, v.amountXof, v.date, v.note])]);
dit('... sur une piece neuve, comme avant : chaque argent deja recu a son jour, en Acompte',
  [['Acompte', 10000, '2026-11-28'], ['Acompte', 15000, '2026-12-02'], ['Espèces', 25000, '2026-12-03']],
  surPieceNeuve.map((v) => [v.method, v.amountXof, v.date]));
const avecAcompte = repriseDeLaPiece(pieceEnPartie, {
  lignesDuRituel: recales, versements: surReprise, acompteXof: 10000, avoirXof: 0, pourboireXof: 2000,
});
dit('... la piece reprise cumule acompte, avoir et pourboire', [10000, 2000, undefined],
  [avecAcompte.depositCreditXof, avecAcompte.tipXof, avecAcompte.avoirXof]);
const deuxFois = repriseDeLaPiece({ ...avecAcompte, depositCreditXof: 10000, avoirXof: 3000, tipXof: 2000 } as Invoice, {
  lignesDuRituel: recales, versements: [], acompteXof: 0, avoirXof: 2000, pourboireXof: 1000,
});
dit('... sur une piece qui en portait deja : ils s ajoutent', [10000, 5000, 3000], [deuxFois.depositCreditXof, deuxFois.avoirXof, deuxFois.tipXof]);

/* La Gamme et les frais d'avant. */
const flacon = ligneProduit('pr-huile', 'Huile DODO', 9000, 1);
const fraisDAvant = ligneDesFraisDeCarte(400, 'il-frais-avant', 4);
const pieceAvecGamme: Invoice = {
  ...pieceEnPartie, id: 'inv-g', lines: [ligneSig, ligneSoin, flacon, fraisDAvant],
  payments: [versement('ip-1', 15000, '2026-12-02', 'Carte'), versement('ip-g', 9000, '2026-12-02', 'Carte', { note: NOTE_DE_LA_GAMME }), versement('ip-f', 400, '2026-12-02', 'Carte', { note: NOTE_FRAIS_DE_CARTE })],
} as Invoice;
const nouveauFlacon = ligneProduit('pr-baume', 'Baume', 6000, 1);
const repriseGamme = repriseDeLaPiece(pieceAvecGamme, {
  lignesDuRituel: recales, versements: [versement('ip-3', 31200, '2026-12-03')], lignesEnPlus: [nouveauFlacon],
  fraisEnPlus: [ligneDesFraisDeCarte(200, 'il-frais-neuf', 4)],
});
dit('les lignes de Gamme deja reglees restent, la Gamme du jour s ajoute, les frais d avant restent puis ceux du jour',
  [['Rituel Signature', 'Soin profond', 'Huile DODO', 'Baume', 'il-frais-avant', 'il-frais-neuf'], 'payée', 0],
  [repriseGamme.lines.map((l) => (l.frais ? l.id : l.label)), repriseGamme.status, invoiceResteXof(repriseGamme)]);
const nomsDeLaGamme = new Set(['Huile DODO']);
const pieceDeLaVente: Invoice = { ...pieceAvecGamme, id: 'inv-v', lines: [ligneSig, ligneSoin, ligneFacture('Huile DODO', 9000), fraisDAvant] } as Invoice;
dit('... une ligne de Gamme ecrite par la vente sans son produit se reconnait a son nom (estDeLaGamme)', ['Rituel Signature', 'Soin profond', 'Huile DODO'],
  repriseDeLaPiece(pieceDeLaVente, { lignesDuRituel: recales, versements: [], estDeLaGamme: (l) => !!l.produitId || nomsDesProduitsOu(nomsDeLaGamme, l) })
    .lines.filter((l) => !l.frais).map((l) => l.label));
function nomsDesProduitsOu(noms: Set<string>, l: InvoiceLine): boolean { return noms.has(l.label); }

/* Le Moment. */
const plan = momentEnTroisDuRang('plan-1', 2, 75000, undefined, 3)!;
const forfait = forfaitDuTiers(plan, '2026-11-04');
const lignesDuTiers = lignesDuRituel({
  services: [{ id: 'sv-venue-gbeji-sig', name: 'Entretien GBEJI Signature' }, { id: 'sv-cuir', name: 'Soin du cuir chevelu' }], serviceIds: ['sv-venue-gbeji-sig', 'sv-cuir'],
  pleinsXof: [30000, 12000], remiseDe: () => ({ pct: 0, xof: 0 }), moment: true, nomForfait: forfait.nom, libelle: 'Entretien GBEJI Signature + Soin du cuir chevelu', netXof: forfait.totalXof, detailDe: () => [],
});
const pieceDuTiers: Invoice = {
  ...pieceEnPartie, id: 'inv-tiers', number: 'MND-0042', date: '2026-12-03', status: 'envoyée', payments: [],
  /* Émise par « Terminer la séance » : les prix pleins, et le tiers lu en remise. */
  lines: [ligneFacture('Entretien GBEJI Signature', 30000), ligneFacture('Soin du cuir chevelu', 12000)], globalDiscountXof: 17000,
} as Invoice;
const repriseDuTiers = repriseDeLaPiece(pieceDuTiers, {
  lignesDuRituel: lignesDuTiers, remiseDuRituelXof: remiseDuRituelSurLaPiece(lignesDuTiers, true, forfait.totalXof), versements: [versement('ip-t', 25000, '2026-12-03')],
});
dit('le Moment en une ligne, a sa part, sans remise : la piece du tiers relue en remise se recale',
  [1, `Le Moment en trois venues · venue 2 sur 3`, 25000, undefined, 25000, 'payée', 'le tiers', 'le quart'],
  [repriseDuTiers.lines.length, repriseDuTiers.lines[0].label, repriseDuTiers.lines[0].unitXof, repriseDuTiers.globalDiscountXof,
    invoiceTotal(repriseDuTiers), repriseDuTiers.status, ditLaPart(plan.tiers.length), ditLaPart(4)]);

/* Une séance 2+ d'une série. */
const pieceDeSerie: Invoice = {
  ...pieceEnPartie, id: 'inv-serie', lines: [ligneFacture('Rituel Signature', 30000)], globalDiscountPct: 10, globalDiscountXof: 1000,
  payments: [versement('ip-s1', 10000, '2026-12-01')],
} as Invoice;
const repriseDeSerie = repriseDeLaPiece(pieceDeSerie, { lignesDuRituel: null, versements: [versement('ip-s2', 22000, '2026-12-03')], lignesEnPlus: [nouveauFlacon] });
dit('une seance 2+ d une serie : aucune ligne a zero ; la piece garde les siennes, son pourcentage dit en francs ne mord pas la Gamme du jour',
  [false, ['Rituel Signature', 'Baume'], 0, 4000, 32000, 'payée'],
  [repriseDeSerie.lines.some((l) => l.unitXof === 0), repriseDeSerie.lines.map((l) => l.label), repriseDeSerie.globalDiscountPct,
    repriseDeSerie.globalDiscountXof, invoiceTotal(repriseDeSerie), repriseDeSerie.status]);
dit('... son total d avant ne bouge pas (30 000 F, -10 %, -1 000 F)', invoiceTotal(pieceDeSerie),
  invoiceTotal(repriseDeLaPiece(pieceDeSerie, { lignesDuRituel: null, versements: [] })));

/* Les identifiants et la clé du reçu. */
const tous = [...(reprise1.payments ?? []), ...(repriseGamme.payments ?? []), ...surReprise, ...surPieceNeuve].map((p) => p.id);
const coupes = separeLaGamme([versement('ip-a', 20000, '2026-12-03', 'Espèces'), versement('ip-b', 15000, '2026-12-03', 'Carte', { trace: { carte: { autorisation: '123' } } as Any })], 21000, nouvelId);
dit('des identifiants de versement uniques, d une reprise a l autre, et la part de Gamme taillee en prend un neuf',
  [true, true], [new Set(tous).size === tous.length, new Set(coupes.map((v) => v.id)).size === coupes.length]);
dit('cle de recu : un versement sur une piece reprise a la sienne, deux versements deux cles ; une piece neuve garde la cle de la piece',
  ['piece-inv-partie-versement-ip-esp-2', true, 'piece-inv-neuve', 'piece-inv-neuve'],
  [cleDuRecu({ pieceId: 'inv-partie', reprise: true, versementId: 'ip-esp-2' }),
    cleDuRecu({ pieceId: 'inv-partie', reprise: true, versementId: 'ip-1' }) !== cleDuRecu({ pieceId: 'inv-partie', reprise: true, versementId: 'ip-2' })
      && cleDuRecu({ pieceId: 'inv-partie', reprise: true, versementId: 'ip-1' }) !== CLE_DE_LA_PIECE('inv-partie'),
    cleDuRecu({ pieceId: 'inv-neuve', reprise: false, versementId: 'ip-9' }), CLE_DE_LA_PIECE('inv-neuve')]);
dit('... et la cle du versement nomme la piece', CLE_DU_VERSEMENT('p', 'v'), 'piece-p-versement-v');

/* La Gamme sur son propre versement. */
dit('la Gamme se taille dans les DERNIERS versements d argent : le rituel garde les premiers, la trace reste sur le sien',
  [[['ip-a', 'Espèces', 14000, undefined, false], ['ip-a*', 'Espèces', 6000, NOTE_DE_LA_GAMME, false], ['ip-b', 'Carte', 15000, `${NOTE_DE_LA_GAMME}`, true]]],
  [coupes.map((v) => [v.id === 'ip-a' || v.id === 'ip-b' ? v.id : 'ip-a*', v.method, v.amountXof, v.note, !!v.trace])]);
dit('... ni l acompte, ni l avoir, ni les frais de carte ne se taillent', [['Acompte', undefined], ['Avoir', undefined], ['Espèces', NOTE_FRAIS_DE_CARTE], ['Espèces', NOTE_DE_LA_GAMME]],
  separeLaGamme([versement('a', 5000, 'd', 'Acompte'), versement('b', 5000, 'd', 'Avoir'), versement('c', 5000, 'd', 'Espèces', { note: NOTE_FRAIS_DE_CARTE }), versement('e', 5000, 'd', 'Espèces')], 10000, nouvelId)
    .map((v) => [v.method, v.note]));

/* horsCarnet qui bloque, et le carnet qui le lève. */
const rdvBase = { id: 'rdv-1', date: '2026-12-02', clientId: 'c1', serviceIds: ['sv-sig'], status: 'honoré', paidXof: 0, payments: [] } as unknown as Appointment;
dit('horsCarnet : la piece porte 15 000 F que le carnet ignore, la vente ne les encaisse pas une seconde fois', 15000, argentHorsDuCarnet(rdvBase, pieceEnPartie));
const inscrit = inscritAuCarnet(rdvBase, pieceEnPartie)!;
dit('... Inscrire au carnet les recopie sous leur identifiant, chacun nomme la piece, et horsCarnet tombe a zero',
  [15000, ['ip-mtn-1'], ['inv-partie'], 'inv-partie', 15000, 0, null],
  [inscrit.sommeXof, inscrit.rdv.payments?.map((p) => p.id), inscrit.rdv.payments?.map((p) => p.invoiceId), inscrit.rdv.invoiceId, inscrit.rdv.paidXof, argentHorsDuCarnet(inscrit.rdv, pieceEnPartie), inscritAuCarnet(inscrit.rdv, pieceEnPartie)]);
/* La vente reprend la pièce, rituel réglé en partie, et une Huile achetée : le carnet ne reçoit que le rituel. */
const rdvSuivi = { ...inscrit.rdv } as Appointment;
const versementsDuJour = separeLaGamme([versement('ip-j', 19000, '2026-12-03', 'Espèces')], 9000, nouvelId);
const repriseAvecFlacon = repriseDeLaPiece(pieceEnPartie, { lignesDuRituel: recales, versements: versementsDuJour, lignesEnPlus: [flacon] });
const carnetApres = { ...rdvSuivi, paidXof: 25000, payments: [...(rdvSuivi.payments ?? []), { id: 'pay-1', amountXof: 10000, date: '2026-12-03', method: 'Espèces', invoiceId: 'inv-partie' }] } as Appointment;
dit('... apres une reprise avec de la Gamme, le rituel doit encore 15 000 F et la piece ne porte rien que le carnet ignore', [15000, 0],
  [invoiceResteXof(repriseAvecFlacon), argentHorsDuCarnet(carnetApres, repriseAvecFlacon)]);

/* « Marquer payée » : l'enveloppe rend ce que rendait la fonction d'avant. */
const solde = soldeDeLaPiece(pieceEnPartie, { id: 'ip-solde', jour: '2026-12-04', moyen: 'Chèque', caisse: 'Chèque', time: '10:00' });
const soldeVieille = soldeDeLaPiece(payeeSansJournal, { id: 'ip-rien', jour: '2026-12-04', moyen: 'Espèces' });
dit('soldeDeLaPiece garde sa signature : le reste du jour par un versement, payee, au moyen choisi ; une piece soldee ne recoit rien',
  ['payée', 'Chèque', [['ip-mtn-1', 15000], ['ip-solde', 25000]], 'payée', [['ip-inv-vieille', 30000]]],
  [solde.status, solde.payment, solde.payments?.map((p) => [p.id, p.amountXof]), soldeVieille.status, soldeVieille.payments?.map((p) => [p.id, p.amountXof])]);

/* ══════════ II bis. CE QUE LA PIÈCE NE PORTE PAS ENCORE, LE CARNET, LE PLAFOND ══════════ */
console.log('\nII bis. L argent a monter, le carnet du rendez-vous, ce que la vente demande');

/* Une pièce émise par « Terminer la séance » : prestations seules, aucun versement. */
const pieceDeLaFin: Invoice = { ...pieceEnPartie, id: 'inv-fin', number: 'MND-0101', payments: [], status: 'envoyée', apptId: 'rdv-fin' } as Invoice;
const rdvFin = {
  id: 'rdv-fin', date: '2026-12-02', clientId: 'c1', serviceIds: ['sv-sig', 'sv-soin'], status: 'honoré',
  depositXof: 10000, depositConfirmed: true, depositConfirmedAt: '2026-11-28T10:00:00.000Z',
  paidXof: 5000, payments: [{ id: 'pay-ancien', amountXof: 5000, date: '2026-11-30', method: 'Espèces' }],
} as unknown as Appointment;
const aMonter = lArgentAMonterSurLaPiece(rdvFin, pieceDeLaFin, '2026-12-03');
dit('la piece de la fin ne porte rien : l acompte verifie et le carnet d avant elle y montent, chacun a son jour',
  [['2026-11-28', 10000, 'Acompte reçu avant le comptoir'], ['2026-11-30', 5000, 'Reçu au Carnet avant le comptoir']],
  aMonter.map((d) => [d.date, d.amountXof, d.note]));
const versementsFin = versementsDuTicket({
  nouvelId, date: '2026-12-03', comptantXof: 25000, moyen: 'Espèces', caisse: 'Caisse du comptoir', avoirXof: 0,
  acompteXof: aMonter.reduce((n, d) => n + d.amountXof, 0), dejaRecu: aMonter,
});
const finReprise = repriseDeLaPiece(pieceDeLaFin, { lignesDuRituel: recales, versements: versementsFin, acompteXof: 15000, apptId: 'rdv-fin' });
dit('... la vente demande 25 000 F, pas 40 000 F ; la piece est payee, sans tiroir pour l argent d avant, depositCreditXof 15 000 F',
  ['payée', 40000, [['Acompte', 10000, '2026-11-28', false], ['Acompte', 5000, '2026-11-30', false], ['Espèces', 25000, '2026-12-03', true]], 15000],
  [finReprise.status, invoiceRegleXof(finReprise), finReprise.payments?.map((p) => [p.method, p.amountXof, p.date, !!p.cashbox]), finReprise.depositCreditXof]);
dit('... une seconde reprise de cette piece : rien ne remonte (l acompte une seule fois, le carnet retrouve a son jour)', [],
  lArgentAMonterSurLaPiece(rdvFin, finReprise, '2026-12-04'));
dit('un versement du carnet qui nomme la piece y est deja (ventile, son montant ne se compare pas) ; un qui en nomme une autre est sur l autre', [],
  lArgentAMonterSurLaPiece({ ...rdvFin, depositConfirmed: false, payments: [
    { id: 'pay-v', amountXof: 12000, date: '2026-12-02', method: 'Espèces', invoiceId: 'inv-fin' },
    { id: 'pay-w', amountXof: 3000, date: '2026-12-01', method: 'Espèces', invoiceId: 'inv-autre' },
  ] } as unknown as Appointment, pieceDeLaFin, '2026-12-03'));
const piecAvecAcompte: Invoice = { ...pieceDeLaFin, id: 'inv-fin2', payments: [versement('ip-acf', 10000, '2026-11-28', 'Acompte')] } as Invoice;
dit('l acompte deja sur la piece ne passe pas pour le versement du carnet du meme jour, du meme montant', [['2026-11-28', 10000, 'Reçu au Carnet avant le comptoir']],
  lArgentAMonterSurLaPiece({ ...rdvFin, payments: [{ id: 'pay-m', amountXof: 10000, date: '2026-11-28', method: 'Espèces' }] } as unknown as Appointment, piecAvecAcompte, '2026-12-03')
    .map((d) => [d.date, d.amountXof, d.note]));
dit('un carnet d avant le journal (8 000 F, la piece en porte 3 000) : la difference monte, au jour de la vente', [['2026-12-03', 5000]],
  lArgentAMonterSurLaPiece({ id: 'r', date: '2026-12-01', paidXof: 8000 } as unknown as Appointment,
    { ...pieceDeLaFin, payments: [versement('ip-3k', 3000, '2026-12-01')] } as Invoice, '2026-12-03').map((d) => [d.date, d.amountXof]));
dit('ce que la vente demande : le reste de la piece, jamais plus que ce que le rendez-vous doit ; une seance de serie, sa piece',
  [20000, 25000, 25000, 25000], [ceQueDemandeLaReprise(25000, 20000), ceQueDemandeLaReprise(25000, 30000), ceQueDemandeLaReprise(25000, undefined), ceQueDemandeLaReprise(25000.4, 26000)]);

/* Le carnet du rendez-vous. */
let pay = 0;
const carnet = leCarnetDeLaReprise({
  versements: [versement('a', 10000, 'd', 'Acompte'), versement('b', 20000, '2026-12-03', 'Espèces', { cashbox: 'Caisse du comptoir' }), versement('c', 9000, '2026-12-03', 'Espèces', { note: NOTE_DE_LA_GAMME }),
    versement('d', 400, '2026-12-03', 'Carte', { note: NOTE_FRAIS_DE_CARTE }), versement('e', 5000, '2026-12-03', 'Avoir')],
  resteDuRituelXof: 25000, avoirXof: 5000, pieceId: 'inv-partie', date: '2026-12-03', time: '15:02', nouvelId: () => `pay-t${++pay}`,
});
dit('le carnet ventile comme la piece : l avoir d abord, puis l argent du rituel ; ni acompte, ni Gamme, ni frais ; chaque ligne nomme la piece',
  [25000, 5000, [['Espèces', 20000, 'Caisse du comptoir', 'inv-partie'], ['Avoir', 5000, undefined, 'inv-partie']]],
  [carnet.recuXof, carnet.avoirSurRituelXof, carnet.lignes.map((l) => [l.method, l.amountXof, l.cashbox, l.invoiceId])]);
dit('... en partie : 10 000 F de 25 000 F, le carnet recoit 10 000 F ; un avoir plus grand que le reste ne s y pose qu a hauteur du reste',
  [10000, 25000, 25000],
  [leCarnetDeLaReprise({ versements: [versement('x', 10000, 'd')], resteDuRituelXof: 25000, avoirXof: 0, pieceId: 'p', date: 'd', nouvelId }).recuXof,
    leCarnetDeLaReprise({ versements: [], resteDuRituelXof: 25000, avoirXof: 30000, pieceId: 'p', date: 'd', nouvelId }).avoirSurRituelXof,
    leCarnetDeLaReprise({ versements: [versement('y', 30000, 'd')], resteDuRituelXof: 25000, avoirXof: 0, pieceId: 'p', date: 'd', nouvelId }).recuXof]);
dit('... en partie, la Gamme taillee la premiere ne passe pas au carnet : 10 000 F au rituel, pas 19 000 F', [10000, ['b']],
  ((r) => [r.recuXof, r.lignes.map((l) => l.method === 'Espèces' ? 'b' : l.method)])(leCarnetDeLaReprise({
    versements: [versement('g', 9000, 'd', 'Espèces', { note: NOTE_DE_LA_GAMME }), versement('b', 10000, 'd', 'Espèces')],
    resteDuRituelXof: 25000, avoirXof: 0, pieceId: 'p', date: 'd', nouvelId,
  })));
dit('la Gamme en argent : ce que l avoir ne prend pas au rituel la paie d abord', [9000, 4000, 9000],
  [laGammeEnArgent(9000, 5000, 25000), laGammeEnArgent(9000, 30000, 25000), laGammeEnArgent(9000, 0, 0)]);

/* LE PARCOURS ENTIER : un rituel réglé en partie (15 000 F par MTN, au carnet
   comme sur la pièce) reçoit son second versement dans la vente. */
const rdvPartie = { ...rdvBase, paidXof: 15000, payments: [{ id: 'ip-mtn-1', amountXof: 15000, date: '2026-12-02', method: 'MTN Collection', cashbox: 'MTN Collection', invoiceId: 'inv-partie' }] } as unknown as Appointment;
const vuePartie = repriseDeLaPiece(pieceEnPartie, { lignesDuRituel: recales, versements: [] });
const demande = ceQueDemandeLaReprise(invoiceResteXof(vuePartie), 40000 - 15000);
const aMonterPartie = lArgentAMonterSurLaPiece(rdvPartie, pieceEnPartie, '2026-12-03');
const duPassage = versementsDuTicket({ nouvelId, date: '2026-12-03', time: '15:02', comptantXof: demande, moyen: 'Espèces', caisse: 'Caisse du comptoir', avoirXof: 0, acompteXof: 0, dejaRecu: aMonterPartie });
const pieceApres = repriseDeLaPiece(pieceEnPartie, { lignesDuRituel: recales, versements: duPassage, apptId: 'rdv-1' });
const registre = verseSurLaPiece([...autres, pieceEnPartie], pieceApres);
const carnetPartie = leCarnetDeLaReprise({ versements: duPassage, resteDuRituelXof: demande, avoirXof: 0, pieceId: pieceApres.id, date: '2026-12-03', time: '15:02', nouvelId: () => `pay-p${++pay}` });
const rdvApres = { ...rdvPartie, invoiceId: pieceApres.id, paidXof: (rdvPartie.paidXof ?? 0) + carnetPartie.recuXof, payments: [...(rdvPartie.payments ?? []), ...carnetPartie.lignes] } as Appointment;
dit('le parcours : 25 000 F demandes, une seule piece, payee, son journal l ancien plus le nouveau, son numero et sa date',
  [25000, [], 1, 'payée', ['ip-mtn-1', duPassage[0].id], 'F-2026-1210', '2026-12-02'],
  [demande, aMonterPartie, registre.filter((p) => p.id === 'inv-partie').length, pieceApres.status, pieceApres.payments?.map((p) => p.id), pieceApres.number, pieceApres.date]);
dit('... le rendez-vous : paidXof 40 000 F, la ligne pay- nomme la piece, rien hors du carnet, rien a monter la fois suivante',
  [40000, ['inv-partie', 'inv-partie'], 0, []],
  [rdvApres.paidXof, rdvApres.payments?.map((p) => p.invoiceId), argentHorsDuCarnet(rdvApres, pieceApres), lArgentAMonterSurLaPiece(rdvApres, pieceApres, '2026-12-04')]);
dit('... le recu de ce versement a sa cle, pas celle de la piece', `piece-inv-partie-versement-${duPassage[0].id}`,
  cleDuRecu({ pieceId: pieceApres.id, reprise: true, versementId: duPassage[0].id }));

/* Le Moment sans pièce : la neuve, à sa part, au jour du rituel. */
/* La coquille de la vente naît « envoyée » : « payée » sans versement, elle en
   recevrait un fantôme à 0 F qui dirait son moyen. */
const coquilleDuMoment = { id: 'inv-ticket', branchId: 'b', kind: 'facture', number: 'MND-0200', clientId: 'c1', date: '2026-12-03', lines: [], globalDiscountPct: 0, theme: 'Aube', status: 'envoyée' } as unknown as Invoice;
const pieceDuMoment = repriseDeLaPiece(coquilleDuMoment, {
  lignesDuRituel: lignesDuTiers, remiseDuRituelXof: remiseDuRituelSurLaPiece(lignesDuTiers, true, forfait.totalXof),
  versements: [versement('ip-m', 25000, '2026-12-05', 'MTN MoMo', { cashbox: 'MTN MoMoPay' })], apptId: 'rdv-m',
});
dit('le tiers d un Moment sans piece : une piece neuve, une ligne, 25 000 F, aucune remise, au jour du rituel, payee, un seul versement et son moyen',
  [1, 25000, undefined, '2026-12-03', ['ip-m'], '2026-12-05', 'payée', 'MTN MoMo', 'MTN MoMoPay'],
  [pieceDuMoment.lines.length, invoiceTotal(pieceDuMoment), pieceDuMoment.globalDiscountXof, pieceDuMoment.date, pieceDuMoment.payments?.map((p) => p.id),
    pieceDuMoment.payments?.[0].date, pieceDuMoment.status, pieceDuMoment.payment, pieceDuMoment.cashbox]);

/* L'adresse, et ce que la vente ne sait pas encore faire. */
dit('ce que la vente ne sait pas encore faire : un rituel offert, un forfait qui a bouge ; la part d un Moment, un forfait juste, rien : la vente',
  ['offert', 'forfait-bouge', null, null, null],
  [laFenetreEncore({ offertPar: 'c2' }, 40000), laFenetreEncore({ forfait: { baseXof: 40000 } }, 45000),
    laFenetreEncore({ forfait: { baseXof: 25000 }, momentEnTrois: { rang: 2 } }, 75000), laFenetreEncore({ forfait: { baseXof: 40000 } }, 40000), laFenetreEncore({}, 40000)]);
const lecteurs = (reste: number) => ({
  brancheId: 'b', nomDeLaMaison: () => undefined, rdv: () => ({ id: 'rdv-1', clientId: 'c1', branchId: 'b', status: 'honoré' }), cliente: () => undefined, piece: () => undefined,
  pieceDuRdv: () => ({ id: 'inv-partie', kind: 'facture', branchId: 'b', apptId: 'rdv-1' }), rdvDeLaPiece: () => undefined, resteDeLaPiece: () => reste, duDuRdv: () => reste,
});
dit('l adresse : un rituel dont la piece a un reste ouvre sa vente, avec la piece ; reste a zero, le refus d aujourd hui',
  [{ geste: 'vente-du-rdv', rdvId: 'rdv-1', clientId: 'c1', pieceId: 'inv-partie' }, 'refus'],
  [lisLAdresse({ rdv: 'rdv-1' }, lecteurs(25000)), lisLAdresse({ rdv: 'rdv-1' }, lecteurs(0)).geste]);

/* ══════════ II ter. LA RELECTURE DU CONTRADICTEUR (3 décembre 2026) ══════════ */
console.log('\nII ter. La relecture : la piece nee pendant la vente, l acompte vrai, les centimes, le jumeau, le reflet, la fenetre, le recu');

/* 1. Une pièce qui naît pendant la vente. */
const neeDeLaFin: Invoice = { ...pieceEnPartie, id: 'inv-nee', number: 'MND-0300', payments: [], status: 'envoyée' } as Invoice;
dit('la piece relue au moment d ecrire : nee pendant la vente (aucune tenue, une relue), elle a change ; rien, rien ; la meme, rien ; la meme avec de l argent, une autre, effacee : change',
  [true, false, false, true, true, true],
  [laPieceAChange(undefined, neeDeLaFin), laPieceAChange(undefined, undefined), laPieceAChange(pieceEnPartie, pieceEnPartie),
    laPieceAChange(pieceEnPartie, reprise1), laPieceAChange(pieceEnPartie, neeDeLaFin), laPieceAChange(pieceEnPartie, undefined)]);
/* Le ticket d'un rituel de 40 000 F encore sans pièce porte ses prestations ; sa pièce naît (40 000 F, rien de reçu). */
const ticketDuRituel = [{ kind: 'service', n: 'Rituel Signature', netXof: 30000 }, { kind: 'service', n: 'Soin profond', netXof: 10000 }, { kind: 'product', n: 'Huile DODO', netXof: 9000 }];
const resteDeLaNee = invoiceResteXof(repriseDeLaPiece(neeDeLaFin, { lignesDuRituel: recales, versements: [] }));
const gammeSeule = ticketDuRituel.filter((l) => !horsGammeSurLaReprise(ticketDuRituel).includes(l));
dit('... sans la garde, la vente demandait 89 000 F (le reste de la piece, plus les memes prestations) ; avec elle, les prestations se retirent : 49 000 F',
  [89000, ['Rituel Signature', 'Soin profond'], 49000],
  [resteDeLaNee + ticketDuRituel.reduce((n, l) => n + l.netXof, 0), horsGammeSurLaReprise(ticketDuRituel).map((l) => l.n), resteDeLaNee + gammeSeule.reduce((n, l) => n + l.netXof, 0)]);
dit('... sur un rituel fige, la Gamme seule : une prestation ou une formation au ticket se retire ; des produits seuls, rien',
  [2, 0], [horsGammeSurLaReprise([{ kind: 'service' }, { kind: 'product' }, { kind: 'formation' }]).length, horsGammeSurLaReprise([{ kind: 'product' }]).length]);

/* 2. L'acompte vrai : l'argent du carnet monté n'est pas lui. Une pièce de
   « Terminer la séance » de 40 000 F ; 5 000 F au carnet sans pièce ; un
   acompte de 10 000 F pas encore vérifié. Avant la correction, la case de
   l'acompte disparaissait après le passage 1, et l'acompte vérifié ailleurs
   ne montait plus : la pièce restait « envoyée » de 10 000 F que le
   rendez-vous ne devait plus. */
const pieceDeLaSeance: Invoice = { ...pieceEnPartie, id: 'inv-seance', number: 'MND-0310', payments: [], status: 'envoyée', apptId: 'rdv-s' } as Invoice;
const rdvSeance = {
  id: 'rdv-s', date: '2026-12-02', clientId: 'c1', serviceIds: ['sv-sig', 'sv-soin'], status: 'honoré', depositXof: 10000, depositConfirmed: false,
  paidXof: 5000, payments: [{ id: 'pay-c5', amountXof: 5000, date: '2026-11-30', method: 'Espèces' }],
} as unknown as Appointment;
const monte1 = lArgentAMonterSurLaPiece(rdvSeance, pieceDeLaSeance, '2026-12-03');
const passage1 = versementsDuTicket({ nouvelId, date: '2026-12-03', comptantXof: 20000, moyen: 'Espèces', caisse: 'Caisse du comptoir', avoirXof: 0, acompteXof: 5000, dejaRecu: monte1 });
const seance1 = repriseDeLaPiece(pieceDeLaSeance, { lignesDuRituel: recales, versements: passage1, acompteXof: 5000, apptId: 'rdv-s' });
const carnet1 = leCarnetDeLaReprise({ versements: passage1, resteDuRituelXof: 35000, avoirXof: 0, pieceId: seance1.id, date: '2026-12-03', nouvelId: () => `pay-s${++pay}` });
const rdvSeance1 = { ...rdvSeance, invoiceId: seance1.id, paidXof: 5000 + carnet1.recuXof, payments: [...(rdvSeance.payments ?? []), ...carnet1.lignes] } as Appointment;
dit('passage 1 : 20 000 F en partie, le carnet d avant monte en « Acompte » (sa note), la piece reste envoyee avec 15 000 F',
  [[['Acompte', 5000, NOTE_DU_CARNET_MONTE], ['Espèces', 20000, undefined]], 'envoyée', 15000],
  [seance1.payments?.map((p) => [p.method, p.amountXof, p.note]), seance1.status, invoiceResteXof(seance1)]);
dit('... l argent du carnet monte n est pas l acompte : la case « Acompte recu et verifie » reste proposee, et l acompte verifie montera (10 000 F)',
  [false, false, true, 10000],
  [estLAcompteVrai(seance1.payments![0]), acompteDejaSurLaPiece(seance1), estLAcompteVrai({ method: 'Acompte', note: 'Acompte reçu avant le comptoir' }),
    lAcompteAMonter({ ...rdvSeance1, depositConfirmed: true }, seance1)]);
const rdvSeance2 = { ...rdvSeance1, depositConfirmed: true, depositConfirmedAt: '2026-12-04' } as Appointment;
const monte2 = lArgentAMonterSurLaPiece(rdvSeance2, seance1, '2026-12-04');
const vue2 = repriseDeLaPiece(seance1, { lignesDuRituel: recales, versements: monte2.map((d, i) => ({ id: `apercu-${i}`, date: d.date, amountXof: d.amountXof, method: 'Acompte', note: d.note })) });
/* Ce que le rendez-vous doit : 40 000 F, moins l'acompte vérifié, moins ce qu'il a reçu (25 000 F). */
const plafond2 = 40000 - 10000 - (rdvSeance2.paidXof ?? 0);
const demande2 = ceQueDemandeLaReprise(invoiceResteXof(vue2), plafond2);
const passage2 = versementsDuTicket({ nouvelId, date: '2026-12-04', comptantXof: demande2, moyen: 'Espèces', avoirXof: 0, acompteXof: 10000, acompteDate: '2026-12-04', dejaRecu: monte2 });
const seance2 = repriseDeLaPiece(seance1, { lignesDuRituel: recales, versements: passage2, acompteXof: 10000 });
dit('passage 2, l acompte verifie : il monte une fois (le carnet d avant n est pas remonte), la vente demande les 5 000 F que le rendez-vous doit, et la piece passe payee',
  [[['2026-12-04', 10000, 'Acompte reçu avant le comptoir']], 5000, 5000, 'payée', 0, 1],
  [monte2.map((d) => [d.date, d.amountXof, d.note]), demande2, plafond2, seance2.status, invoiceResteXof(seance2),
    (seance2.payments ?? []).filter((p) => estLAcompteVrai(p)).length]);
dit('... une seconde reprise : plus rien a monter, ni l acompte ni le carnet', [], lArgentAMonterSurLaPiece(rdvSeance2, seance2, '2026-12-05'));
/* L'acompte (5 000 F) ne retire pas du compte l'argent du carnet monté du même montant. */
const pieceCarnetMonte: Invoice = { ...pieceDeLaSeance, id: 'inv-cm', payments: [versement('deja-1', 5000, '2026-11-30', 'Acompte', { note: NOTE_DU_CARNET_MONTE })] } as Invoice;
dit('... un acompte de 5 000 F confirme ne prend pas pour lui l argent du carnet monte de 5 000 F : seul l acompte monte, le carnet n est pas recompte',
  [['Acompte reçu avant le comptoir', 5000]],
  lArgentAMonterSurLaPiece({ ...rdvSeance, depositXof: 5000, depositConfirmed: true, depositConfirmedAt: '2026-11-29' } as Appointment, pieceCarnetMonte, '2026-12-03').map((d) => [d.note, d.amountXof]));

/* 3. Les centimes d'un pourcentage : « Encaisser le reste » solde. */
const ligneACentimes = { ...ligneFacture('Rituel Signature', 12347), discountPct: 15 } as InvoiceLine;
const pieceACentimes: Invoice = { ...pieceEnPartie, id: 'inv-cts', lines: [ligneACentimes], globalDiscountPct: 10, globalDiscountXof: undefined, payments: [], status: 'envoyée' } as Invoice;
const pieceACentimes2: Invoice = { ...pieceACentimes, id: 'inv-cts2', lines: [{ ...ligneACentimes, unitXof: 12348 }] } as Invoice;
const solde1 = soldeDeLaPiece(pieceACentimes, { id: 'ip-s1', jour: '2026-12-04', moyen: 'Espèces' });
const solde2 = soldeDeLaPiece(pieceACentimes2, { id: 'ip-s2', jour: '2026-12-04', moyen: 'Espèces' });
dit('« Encaisser le reste » d une piece a pourcentage sur des centimes (12 347 F a -15 %, -10 %) : 9 445 F verses, payee ; 12 348 F : 9 446 F, payee',
  [9445, 'payée', 9446, 'payée'], [solde1.payments?.[0].amountXof, solde1.status, solde2.payments?.[0].amountXof, solde2.status]);
const serieACentimes = repriseDeLaPiece(pieceACentimes, { lignesDuRituel: null, versements: [] });
dit('... la seance 2+ reprise : sa remise en francs ronds, son total d avant inchange', [true, 9445, 9445],
  [Number.isInteger(serieACentimes.globalDiscountXof ?? 0), invoiceTotal(serieACentimes), invoiceTotal(pieceACentimes)]);

/* 4. Le jumeau d'une ligne qui nomme la pièce. */
const pieceA10: Invoice = { ...pieceDeLaSeance, id: 'inv-10', payments: [versement('ip-p10', 10000, '2026-12-02', 'Espèces')] } as Invoice;
dit('une ligne qui nomme la piece prend d abord son jumeau : 10 000 F sans piece, le meme jour, montent (la piece reste sinon a jamais due)',
  [['2026-12-02', 10000, NOTE_DU_CARNET_MONTE]],
  lArgentAMonterSurLaPiece({ id: 'rdv-10', date: '2026-12-02', depositConfirmed: false, paidXof: 20000, payments: [
    { id: 'pay-a', amountXof: 10000, date: '2026-12-02', method: 'Espèces', invoiceId: 'inv-10' },
    { id: 'pay-b', amountXof: 10000, date: '2026-12-02', method: 'Espèces' },
  ] } as unknown as Appointment, pieceA10, '2026-12-03').map((d) => [d.date, d.amountXof, d.note]));
dit('... l argent monte reste au carnet sans piece : rien ne remonte quand la piece porte deja les deux', [],
  lArgentAMonterSurLaPiece({ id: 'rdv-10', date: '2026-12-02', depositConfirmed: false, paidXof: 20000, payments: [
    { id: 'pay-b', amountXof: 10000, date: '2026-12-02', method: 'Espèces' },
    { id: 'pay-a', amountXof: 10000, date: '2026-12-02', method: 'Espèces', invoiceId: 'inv-10' },
  ] } as unknown as Appointment, { ...pieceA10, payments: [versement('deja-b', 10000, '2026-12-02', 'Acompte', { note: NOTE_DU_CARNET_MONTE }), versement('ip-p10', 10000, '2026-12-02', 'Espèces')] } as Invoice, '2026-12-03'));

/* 5. Le reflet de la pièce neuve d'un Moment dont l'acompte monte d'abord. */
const momentAvecAcompte = repriseDeLaPiece(coquilleDuMoment, {
  lignesDuRituel: lignesDuTiers, versements: [versement('ip-ac', 10000, '2026-11-28', 'Acompte', { note: 'Acompte reçu avant le comptoir' }), versement('ip-m2', 15000, '2026-12-05', 'MTN MoMo', { cashbox: 'MTN MoMoPay' })], acompteXof: 10000,
});
dit('la piece neuve d un Moment dont l acompte monte d abord dit le moyen et la caisse de l argent du jour, pas « Acompte » ; l avoir seul dit Avoir',
  ['MTN MoMo', 'MTN MoMoPay', 'Avoir', 'Avoir'],
  [momentAvecAcompte.payment, momentAvecAcompte.cashbox,
    repriseDeLaPiece(coquilleDuMoment, { lignesDuRituel: lignesDuTiers, versements: [versement('ip-av', 25000, '2026-12-05', 'Avoir')] }).payment,
    repriseDeLaPiece(coquilleDuMoment, { lignesDuRituel: lignesDuTiers, versements: [versement('ip-ac2', 10000, '2026-11-28', 'Acompte'), versement('ip-av2', 15000, '2026-12-05', 'Avoir')] }).payment]);

/* 6. La fenêtre reprend une pièce de la vente qui porte de la Gamme et un reste. */
const lignesDeLaFenetre = (piece: Invoice, avecLaGammeDAvant: boolean): InvoiceLine[] => [
  ...recales,
  ...(avecLaGammeDAvant ? piece.lines.filter((l) => !l.frais && (!!l.produitId || nomsDeLaGamme.has(l.label))) : []),
  ...piece.lines.filter((l) => !!l.frais),
];
const leResteParLaFenetre = (avecLaGammeDAvant: boolean): Invoice => {
  const journal = [...(repriseAvecFlacon.payments ?? []), versement('ip-fen', invoiceResteXof(repriseAvecFlacon), '2026-12-05', 'Espèces')];
  const neuve = { ...repriseAvecFlacon, lines: lignesDeLaFenetre(repriseAvecFlacon, avecLaGammeDAvant), payments: journal } as Invoice;
  return { ...neuve, status: invoiceRegleXof(neuve) >= invoiceTotal(neuve) ? 'payée' : 'envoyée' };
};
dit('la fenetre solde une piece de la vente (rituel 40 000 F en partie, Gamme 9 000 F) : la Gamme d avant reste, le total vaut l argent recu (avant : 40 000 F pour 49 000 F)',
  [[40000, 49000], [49000, 49000, 'payée', true]],
  [[invoiceTotal(leResteParLaFenetre(false)), invoiceRegleXof(leResteParLaFenetre(false))],
    [invoiceTotal(leResteParLaFenetre(true)), invoiceRegleXof(leResteParLaFenetre(true)), leResteParLaFenetre(true).status, leResteParLaFenetre(true).lines.some((l) => l.label === 'Huile DODO')]]);

/* 7. Le reçu d'un rituel passé, dit vrai. */
const dateDe = (iso: string) => `le ${iso}`;
dit('le recu : aujourd hui, il part ; le reste d un rituel passe paye aujourd hui, la vraie raison (la regle du 18 octobre) ; une vente datee d un autre jour, le rattrapage',
  [null, true, true],
  [raisonSansRecu({ jourDuPaiement: '2026-12-04', jourDuRituel: '2026-12-04', aujourdhui: '2026-12-04' }, dateDe),
    /le rituel date du le 2026-12-02, et le règlement d’un rituel passé ne prévient pas la cliente \(règle du 18 octobre\)/.test(raisonSansRecu({ jourDuPaiement: '2026-12-04', jourDuRituel: '2026-12-02', aujourdhui: '2026-12-04' }, dateDe) ?? ''),
    /datée d’un autre jour, et un rattrapage/.test(raisonSansRecu({ jourDuPaiement: '2026-12-03', jourDuRituel: '2026-12-04', aujourdhui: '2026-12-04' }, dateDe) ?? '')]);

/* ══════════ III. LE CÂBLAGE ══════════ */
console.log('\nIII. Le cablage');
{
  const c = sansCommentaires(lis('src/apps/trone/routes/vente/Caisse.tsx'));
  const debut = c.indexOf('if (rituelFige && rituelChoisi) {');
  const fin = c.indexOf('const piece: Invoice = { ...nouvelleFacture({', debut);
  const branche = debut >= 0 && fin > debut ? c.slice(debut, fin) : '';
  dit('la vente : le rituel qui a sa piece entre s il lui reste quelque chose', true,
    /const p = pieceDuRendezVous\(a, invoices\);\s*return p \? Math\.round\(invoiceResteXof\(p\)\) > 0 : !a\.invoiceId;/.test(c));
  dit('la reprise : la piece remplacee par son identifiant, jamais une jumelle ; ni nouvelleFacture pour une piece qui existe', [true, true, false, true],
    [branche.length > 2000, branche.includes('setInvoices((prev) => verseSurLaPiece(prev, inv));'), branche.includes('[inv, ...prev]'),
      /const inv = repriseDeLaPiece\(pieceRelue \?\? coquille, \{/.test(branche)]);
  /* LA RELECTURE AVANT TOUTE ÉCRITURE (relecture du contradicteur, 1 et 3) : dans
     checkout, APRÈS la garde de la vente, AVANT la référence MTN, la veille et
     la caisse à naître ; relue encore après la réservation, qui se rend. */
  const k = c.slice(c.indexOf('const checkout = async'), c.indexOf('LE JOURNAL DE CAISSE A QUITTÉ LA CAISSE') > 0 ? c.indexOf('LE JOURNAL DE CAISSE A QUITTÉ LA CAISSE') : c.length);
  const iGarde = k.indexOf('const verdict = await relisEtJugeLaVente();');
  const iLue = k.indexOf('let lue = relisLaPiece();');
  const iMtn = k.indexOf('const m = await prouveLeMtnNote(traceCaisse.momo, idDuReste, gen);');
  /* V5 (14 décembre 2026) : la branche d'une échéance, d'une carte, d'un avoir vit entre la relecture et la référence MTN, et
     s'arrête là (elle a sa propre veille et sa propre caisse à naître) ; l'ordre du chemin V1/V3/V4 se lit APRÈS la référence MTN. */
  const iVeille = k.indexOf('setVeille(null);', iMtn);
  const iCaisse = k.indexOf('cashboxesStore.set((prev) => poseLaCaisse(prev, caisseANaitre));', iMtn);
  const iV1 = k.indexOf('const piece: Invoice = { ...nouvelleFacture({');
  dit('... la piece se relit APRES la garde de la vente et AVANT la reference MTN, la veille, la caisse a naitre et la piece neuve du chemin V1 ; changee ou nee, rien ne s ecrit (sauf FedaPay)',
    [true, true, true],
    [iGarde > 0 && iLue > iGarde && iMtn > iLue && iVeille > iMtn && iCaisse > iVeille && iV1 > iCaisse,
      /let lue = relisLaPiece\(\);\s*if \(lue\.aChange && !mndPay\) \{ setAvisDeLaReprise\(ditLaPieceChangee\(rituelFige\?\.piece, lue\.pieceRelue\)\); return; \}/.test(k),
      /const pieceRelue = rdvRelu \? pieceDuRendezVous\(rdvRelu, piecesDeLaMaison\(\)\.filter\(\(p\) => p\.id !== ticketId\)\) : undefined;\s*return \{ rdvRelu, pieceRelue, aChange: !!rdvRelu && laPieceAChange\(rituelFige\?\.piece, pieceRelue\) \};/.test(c)]);
  dit('... relue encore apres la reservation MTN : changee, la reference se rend et rien ne s ecrit ; la reprise ecrit sur la piece relue', [true, true],
    [/traceDuReste = \{ momo: m \};\s*lue = relisLaPiece\(\);\s*if \(lue\.aChange\) \{\s*if \(reservees\.current\.has\(idDuReste\)\) \{ reservees\.current\.delete\(idDuReste\); void libereLaReference\(idDuReste\); \}\s*setAvisDeLaReprise\(/.test(k),
      /const pieceRelue = lue\.pieceRelue;\s*const pieceAChange = lue\.aChange;/.test(branche)]);
  dit('... FedaPay ne demande pas pour une piece qui a change ; le refus ferme les trois boutons', [true, true, true, true],
    [/const lue = relisLaPiece\(\);\s*if \(lue\.aChange\) \{ setAvisDeLaReprise\(ditLaPieceChangee\(rituelFige\?\.piece, lue\.pieceRelue\)\); return false; \}/.test(c),
      /* Le ticket verrouillé par une pièce émise pour le serveur ferme aussi les boutons (Portes, V2, 9 décembre 2026). */
      c.includes('|| horsGamme.length > 0 || !!avisDeLaReprise || (resteApresParts > 0 && !traceDuMoyenOk) || quiManque || venteFermee || verrou}'),
      c.includes('|| (pay !== MND && !optionServeur && (horsGamme.length > 0 || !!avisDeLaReprise)) ||'),
      c.includes('disabled={occupe || quiManque || venteFermee || horsCarnet > 0 || horsGamme.length > 0 || !!avisDeLaReprise || partsDebordent || devisMissing.length > 0}')]);
  dit('la piece nee pendant la vente : les prestations posees par le rituel quittent le ticket, et l ecran le dit', true,
    /const aRetirer = new Set\(posesParRituel\.current\.filter\(\(k\) => !k\.startsWith\('p:'\)\)\);\s*if \(aRetirer\.size === 0\) return;\s*setCart\(\(c\) => Object\.fromEntries\(Object\.entries\(c\)\.filter\(\(\[k\]\) => !aRetirer\.has\(k\)\)\)\);[\s\S]{0,200}setAvisDeLaPieceNee\(/.test(c)
      && /\}, \[pieceFigeeId\]\);/.test(c));
  dit('sur un rituel fige, la Gamme seule : add refuse une prestation, checkout aussi, la Gamme se compte sur les produits, le catalogue grise', [true, true, true, true],
    [c.includes("if (rituelFige && !key.startsWith('p:')) return;"), c.includes('if (!mndPay && (horsGamme.length > 0 || !!avisDeLaReprise)) return;'),
      c.includes("const gammeDuTicketXof = rituelFige ? Math.round(lines.filter((l) => l.kind === 'product').reduce((n, l) => n + l.netXof, 0)) : 0;"),
      (c.match(/disabled=\{!!rituelFige && it\.kind !== 'product'\}/g) ?? []).length === 2]);
  dit('le code tape ne passe pas a la vente suivante ; le recu dit sa vraie raison, sur les deux chemins', [true, 2, false],
    [/setAvisDeLaPieceNee\(null\);\s*setCodeTape\(''\);\s*payTouche\.current = false;/.test(c),
      (c.match(/setRecuHint\(raisonSansRecu\(\{ jourDuPaiement: dateVente, jourDuRituel: rituelChoisi\??\.date, aujourdhui: todayIso\(\) \}, fmtDateFr\)\)/g) ?? []).length,
      c.includes('un rattrapage d’un jour passé ne prévient pas la cliente')]);
  dit('... la Gamme d avant gardee, la piece neuve d un Moment au jour du rituel et « envoyee » sans argent, le stock en plus, le recu par versement', [true, true, true, true, true],
    [branche.includes('estDeLaGamme, lignesEnPlus, fraisEnPlus: lignesDesFrais, versements: versementsDuPassage,'),
      branche.includes("branchId: branch.id, serie: 'MND', status: 'envoyée',"),
      /date: rituelChoisi\.date, lines: \[\],\s*\}\), id: ticketId,/.test(branche),
      branche.includes('{ pieceId: inv.id, enPlus: !!pieceRelue }'),
      branche.includes('cleUnique: cleDuRecu({ pieceId: inv.id, reprise: !!pieceRelue, versementId: argentEntreR[0]?.id }),')]);
  dit('... le rendez-vous : la piece nommee, le carnet de la reprise, l acompte verifie et sa date, l honneur muet', [true, true, true, true],
    [/invoiceId: inv\.id,\s*paidXof: \(a\.paidXof \?\? 0\) \+ recuDuRituel,\s*\.\.\.\(recuDuRituel > 0 \? \{ payments: \[\.\.\.\(a\.payments \?\? \[\]\), \.\.\.carnetR\.lignes\] \} : \{\}\),/.test(branche),
      /const carnetR = leCarnetDeLaReprise\(\{\s*versements: versementsDuPassage, resteDuRituelXof: rituelFige\.resteXof, avoirXof: posAvoir, pieceId: inv\.id,/.test(branche),
      branche.includes('...(acompteAVerifier && acompteVerifie ? { depositConfirmed: true, depositConfirmedAt: a.depositConfirmedAt ?? dateVente } : {}),'),
      branche.includes('honoreALEncaissement(rituelChoisi.id, svcById, { muet: true, caisse: activeCashbox || undefined });')]);
  dit('le rituel fige : sa part de Moment sans remise du rendez-vous, l argent a monter, le plafond du rendez-vous', [true, true, true],
    [c.includes('remiseDuRendezVousXof: rituelChoisi && !rituelFige ? Math.max(0, apptTotalXof(rituelChoisi, svcById) - apptNetXof(rituelChoisi, svcById)) : 0,'),
      c.includes('const dejaRecu = pieceReprise ? lArgentAMonterSurLaPiece(a, pieceReprise, dateVente) : lArgentDejaRecu(a, dateVente);'),
      /const plafond = pieceReprise && \(a\.seriesIndex \?\? 1\) <= 1 \? apptDueXof\(a, svcById\) : undefined;[\s\S]{0,200}resteXof: ceQueDemandeLaReprise\(resteDeLaPieceXof, plafond\)/.test(c)]);
  dit('les gardes de la fenetre dans la vente : horsCarnet, un pourboire par rituel, la piece nommee par FedaPay et par la reference MTN', [true, true, true, true],
    [c.includes('if (!mndPay && horsCarnet > 0) return;') && c.includes('montantXof={horsCarnet > 0 ? 0 : resteApresParts}')
      && /disabled=\{\(resteApresParts > 0 && \(!pay \|\| especesCourtes\)\) \|\| ticketVide \|\| partsDebordent \|\| occupe \|\| devisMissing\.length > 0 \|\| horsCarnet > 0 \|\|/.test(c),
      /* V5 (14 décembre 2026) : une échéance, une carte, un avoir n'en portent pas non plus (`pourboireOffert`). */
      c.includes('const pourboire = pourboireDeja || !pourboireOffert(genre) ? 0 : Math.max(0, Math.round(Number(pourboireStr) || 0));'),
      /* Le reste d'une facture (V4, 10 décembre 2026) nomme sa pièce de même. */
      c.includes('pieceId={pieceReprise?.id ?? resteDePiece?.piece.id ?? ticketId}'), c.includes('pieceId: pieceReprise?.id ?? resteDePiece?.piece.id ?? ticketId, lue: issue.lue')]);
  dit('l acompte verifie dans la vente s ecrit aussi pour un rituel encore au ticket', [true, true],
    [c.includes('const acompteReconnu = acompteAVerifier && acompteVerifie ? { depositConfirmed: true, depositConfirmedAt: a.depositConfirmedAt ?? dateVente } : {};'),
      c.includes('dejaRecu: rituelLu ? lArgentDejaRecu(rituelLu, dateVente) : undefined,')]);
  dit('le bouton : « Encaisser 25 000 F · le tiers » (M06), et le paiement en partie « il restera »', [true, true, true],
    [/const partDuMomentDite = rituelFige\?\.moment \? ` · \$\{ditLaPart\(rituelFige\.moment\.tiers\.length\)\}/.test(c),
      c.includes('fmtMoney(boutonXof, currency)}{partDuMomentDite}'),
      /onClick=\{\(\) => void checkout\(undefined, true\)\}>\s*Encaisser \{fmtMoney\(partsXof \+ posAvoir, currency\)\}\{pourboire > 0 && beneficiaires\.length \? ` \+ pourboire \$\{fmtMoney\(pourboire, currency\)\}` : ''\} · il restera \{fmtMoney\(resteApresParts, currency\)\}/.test(c)]);
  dit('la fenetre ne s ouvre plus depuis la Caisse, sauf l offert, le forfait qui a bouge, la Gamme reglee par', [false, true, true, true],
    [c.includes('resteAOuvrir'), c.includes("const fenetre = d.geste === 'vente-du-rdv' ? laFenetrePour(d.rdvId) : null;"),
      c.includes('if (laFenetreEncore(a, apptTotalXof(a, svcById))) { setApptToSettle(\'\'); setFenetreEncore(a); return; }'),
      /data-caisse="gamme-reglee-par"[\s\S]{0,400}setFenetreEncore\(a\);/.test(c)]);
  dit('« Encaisse » : l accord au comptoir, l avis Google de la premiere venue', [true, true],
    [c.includes('<AccordAuComptoir client={clients.find((c) => c.id === reussite.clientId)} />'), c.includes('onClick={() => navigate(reussite.avisGoogle!)}')]);
}
const actions = sansCommentaires(lis('src/apps/trone/routes/clients/actions.tsx'));
dit('la fenetre ecrit les lignes du rituel par la regle partagee, et la garde de l acompte',
  [true, true, true, false],
  [/const lines = lignesDuRituel\(\{\s*services, serviceIds: appt\.serviceIds, pleinsXof: svcWeights,/.test(actions),
    /const detailRemise = remiseDuRituelSurLaPiece\(lines, services\.length > 0, net\);/.test(actions),
    /!acompteDejaSurLaPiece\(pieceDuRituelOuverte\)/.test(actions),
    /const lignesDuRituel = \(\): InvoiceLine\[\] =>/.test(actions)]);
dit('la fenetre inscrit au carnet par le geste pur', true,
  /appointmentsStore\.set\(\(prev\) => prev\.map\(\(a\) => \(a\.id === appt\.id \? \(inscritAuCarnet\(a, piece\)\?\.rdv \?\? a\) : a\)\)\);/.test(actions));
dit('la fenetre qui reprend une piece garde la Gamme d avant, dans l ordre de la reprise (le cas joue en II ter, 6)', true,
  /lines: \[\s*\.\.\.lines,\s*\.\.\.pieceDuRituel\.lines\.filter\(\(l\) => !estLigneDeFraisDeCarte\(l\) && \(!!l\.produitId \|\| nomsDesProduits\.has\(l\.label\)\)\),\s*\.\.\.lignesGamme,\s*\.\.\.pieceDuRituel\.lines\.filter\(estLigneDeFraisDeCarte\),\s*\.\.\.lignesFrais,\s*\],/.test(actions));

const cablage = (globalThis as Any).__cablageDeLaReprise as undefined | ((d: typeof dit) => void);
if (cablage) cablage(dit);

console.log(`\n${n - ko}/${n} controles verts.`);
if (ko) console.log(`${ko} controle(s) en echec.`);
