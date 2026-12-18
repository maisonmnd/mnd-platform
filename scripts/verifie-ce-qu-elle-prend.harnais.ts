/* CE QU'ELLE PREND, ÉPROUVÉ — `node scripts/verifie-ce-qu-elle-prend.mjs [--prouve]`.

   14 décembre 2026, les Portes du paiement, V5 (P7, les crédits ; écran E de la
   maquette RL9nsdpE…, variantes « Échéance de formule », « Carte cadeau »,
   « Avoir à verser »). La vente de la Caisse reçoit une échéance de formule
   (`/caisse?formule=`), une carte cadeau (`?carte=`), un avoir à verser
   (`?avoir=`) ; chaque genre garde son écrivain d'aujourd'hui ; seul le panier
   crée une pièce.

   I.   LA RÈGLE DES GENRES, jouée : les tuiles par genre (sans Avoir), les
        options masquées avec leur raison (MTN noté MASQUÉ pour les trois
        genres, les moyens du serveur, le terminal), ni parts ni partiel ni
        pourboire, la devise, le montant proposé (la règle d'openPay), le
        plafond de l'échéance (le montant proposé sauf la direction, la lune
        qui avance dite), la ligne du ticket et « Encaissé » par genre.
   II.  L'ADRESSE, jouée : ?formule=, ?facture= d'une pièce de formule,
        ?carte=<id> et ?carte=neuve, ?avoir=[&cagnotte=], les refus, les
        retours (« Retour aux abonnements », « aux cartes cadeaux »), la carte
        neuve lue dans l'état.
   III. LES ÉCRIVAINS, joués sur des données : l'échéance à identifiant stable
        et son rejeu « déjà » (le contrat de la RPC 0148, lu) ; hors ligne,
        l'échéance attend (la file, une fois par identifiant) ; la carte
        idempotente (un crédit) ; l'avoir à identifiant stable (un double clic,
        un dépôt) ; la Cagnotte abondée une fois ; ni pièce ni chiffre
        d'affaires pour une carte ou un avoir.
   V.   LA CONTRE-RELECTURE DU 15 DÉCEMBRE 2026, jouée sur des données : (1)
        « KkiaPay, déjà reçu » et le TPE KkiaPay refusés pour les trois genres ;
        (2) après un refus du serveur, le même identifiant, le même argent ;
        (3) le reçu de l'échéance sur ce qu'on sait ; (4) un paquet soldé ne
        propose rien, un paquet ne reçoit jamais plus que ce qu'il doit ; (5) ni
        reçu ni pièce pour un crédit ; (6) la garde lit le contrat ; (7) le
        montant tapé, des chiffres seulement ; (8) la phrase par genre ; (9) le
        foyer visé, le compte crédité dit.
   IV.  LE CÂBLAGE, lu dans les fichiers : la vente (la date du jour, la caisse
        du moyen, l'identifiant à l'ouverture, la garde L15 sur le contrat de la
        formule et sa pièce, aucune pièce), les quatre entrées, la fenêtre de
        dépôt fermée ; la contre-relecture dans la vente (IV.23 à IV.32).

   Montants et noms inventés. Sortie ASCII : la console de Windows. */
import { readFileSync } from 'node:fs';
import {
  deviseOfferte, echeanceDite, estUnCredit, estUnGenreDeV5, ligneDuChoixDuGenre, ligneDuTicketDuGenre, montantDansLesBornes, montantModifiable,
  montantProposeDeLEcheance, montantProposeDeLaCagnotte, moyenRefuseParLeGenre, optionsMasqueesDuGenre, partielOffert, partsOffertes, phraseEncaissee,
  plafondDeLEcheance, PLAFOND_DE_LA_RPC_XOF, pourboireOffert, raisonDeLaTuileAbsente, relectureDuGenre, sousLaLigneDuGenre, sousTitreDuGenre, tuilesDuGenre,
  verrouDitDuGenre, type GenreDeLaVente,
  chiffresSeuls, essaiQuiDiffere, foyerRefuse, gesteApresLeRefus, lisLeMontantTape, PAQUET_SOLDE, pieceAMontrer, REFERENCE_GARDEE, recuDeLEcheance, recuOffert,
  resteDuPaquetXof, versementsArrivesSurLaFormule,
} from '../src/apps/trone/routes/vente/caisse/ce-qu-elle-prend-pur';
import { familleDeLaVente, optionDuMoyenDeLaVente } from '../src/shared/le-paiement-pur';
import { MOYEN_CARTE_KKIAPAY } from '../src/shared/choix-du-moyen-pur';
import { carteDe, lisLAdresse, retourDit, type LecteursDeLAdresse } from '../src/apps/trone/routes/vente/caisse/adresse-de-la-caisse-pur';
import { depotAEcrire, depotDeLAvoir, soldeApresLeDepot } from '../src/shared/avoir-a-verser-pur';
import { VERS } from '../src/shared/prochaine-action-pur';
import { creditMovementsStore, invoicesStore, type CreditMovement } from '../src/shared/finance';
import { cartesCadeauxStore, idDuCredit, type CarteCadeau } from '../src/shared/cartes-cadeaux';
import { encaisseLaCarte, vendsUneCarte } from '../src/apps/trone/routes/vente/cartes-actions';
import { cagnottesStore, poseLAjoutSiVerse } from '../src/shared/cagnotte';
import { gardeUnVersement, versementsEnAttente } from '../src/apps/trone/routes/clients/gestes-de-l-abonnement';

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
const corps = (s: string, debut: string, fin: string): string => {
  const i = s.indexOf(debut);
  if (i < 0) return '';
  const j = s.indexOf(fin, i + debut.length);
  return j < 0 ? s.slice(i) : s.slice(i, j);
};
const fmt = (x: number) => `${x.toLocaleString('fr-FR')} F`;
const jour = (iso: string) => iso;
const V5: GenreDeLaVente[] = ['echeance', 'carte', 'verser-avoir'];
const PAS_V5: GenreDeLaVente[] = ['panier', 'reste-facture'];

/* ══════════ I. LA RÈGLE DES GENRES ══════════ */
console.log('I. La regle des genres');
dit('I.1 les genres de V5 et les credits', [[true, true, true, false, false], [false, true, true, false, false]],
  [[...V5, ...PAS_V5].map(estUnGenreDeV5), [...V5, ...PAS_V5].map(estUnCredit)]);
/* Vague C (17 décembre 2026) : Mobile money et Carte reviennent (MTN noté, KkiaPay reçu, le TPE KkiaPay, la référence gardée au serveur). */
dit('I.2 les tuiles d une echeance : sans Avoir (meme avec un solde) ; Mobile money et Carte reviennent (vague C)', [false, true, true, true, true],
  ['avoir', 'mobile', 'carte', 'especes', 'cheque'].map((id) => tuilesDuGenre('echeance', { avoirXof: 40000, enDevise: false }).some((t) => t.id === id)));
dit('I.3 les tuiles d une carte et d un avoir a verser : sans Avoir', [false, false],
  [tuilesDuGenre('carte', { avoirXof: 1, enDevise: false }).some((t) => t.id === 'avoir'), tuilesDuGenre('verser-avoir', { avoirXof: 1, enDevise: false }).some((t) => t.id === 'avoir')]);
dit('I.4 le panier et le reste d une facture gardent la tuile Avoir (V1, V4)', [true, true],
  PAS_V5.map((g) => tuilesDuGenre(g, { avoirXof: 1, enDevise: false }).some((t) => t.id === 'avoir')));
dit('I.5 la devise cache Mobile money, comme avant', false, tuilesDuGenre('verser-avoir', { avoirXof: 0, enDevise: true }).some((t) => t.id === 'mobile'));
dit('I.6 la raison de la tuile Avoir absente, par genre ; aucune pour le panier', [true, true, true, undefined],
  [...V5.map((g) => /avoir/i.test(raisonDeLaTuileAbsente(g, 'avoir') ?? '')), raisonDeLaTuileAbsente('panier', 'avoir')]);
{
  const m = optionsMasqueesDuGenre('echeance');
  dit('I.7 pour une echeance, MASQUES : Payer par MTN, KkiaPay, le QR, FedaPay, Tap & Go, le lien Regler, le terminal',
    ['fedapay', 'kkiapay', 'lien-regler', 'mtn', 'qrKkiapay', 'tapgo', 'terminal'], [...m.keys()].sort());
  dit('I.8 [vague C] « Elle l a deja envoye », « KkiaPay, deja recu » et le TPE KkiaPay ne sont plus masques', [false, false, false],
    ['momopay', 'kkiapayRecu', 'tpeKkiapay'].map((o) => m.has(o as never)));
  dit('I.9 les especes, le cheque, Autres ne sont pas masques', [false, false, false],
    ['especes', 'cheque', 'autre'].map((o) => m.has(o as never)));
  dit('I.10 la carte et l avoir masquent les memes options ; le panier et le reste n en masquent aucune', [7, 7, 0, 0],
    [optionsMasqueesDuGenre('carte').size, optionsMasqueesDuGenre('verser-avoir').size, optionsMasqueesDuGenre('panier').size, optionsMasqueesDuGenre('reste-facture').size]);
}
dit('I.11 [vague C] un moyen MTN note venu de son habitude n est plus refuse pour une echeance ; Payer par MTN l est toujours', [undefined, undefined, undefined, true],
  [moyenRefuseParLeGenre('echeance', 'momopay'), moyenRefuseParLeGenre('reste-facture', 'momopay'), moyenRefuseParLeGenre('echeance', 'especes'), /pièce/.test(moyenRefuseParLeGenre('echeance', 'mtn') ?? '')]);
dit('I.12 le terminal est refuse pour une carte ; sa raison ne renvoie plus au TPE KkiaPay', [true, false],
  [/pièce/.test(moyenRefuseParLeGenre('carte', 'terminal') ?? ''), /TPE KkiaPay/.test(moyenRefuseParLeGenre('carte', 'terminal') ?? '')]);
{
  const ligne = { pourquoi: 'MTN ne repond pas', options: [{ id: 'mtn' }, { id: 'momopay' }, { id: 'kkiapay' }, { id: 'kkiapayRecu' }] };
  const f = ligneDuChoixDuGenre('echeance', 'mobile', ligne);
  dit('I.13 [vague C] la ligne Mobile money d une echeance : MTN note et KkiaPay deja recu, sans Payer par MTN ni KkiaPay ; la reference gardee dite en tete', [['momopay', 'kkiapayRecu'], true, false],
    [f?.options.map((o) => o.id), /le serveur la garde, une seule fois/.test(f?.pourquoi ?? ''), /un mot/.test(f?.pourquoi ?? '')]);
  dit('I.14 [vague C] la ligne Carte d un avoir : le TPE KkiaPay, jamais le terminal ; le pourquoi d avant reste', [['tpeKkiapay'], 'pourquoi'],
    (() => { const g = ligneDuChoixDuGenre('verser-avoir', 'carte', { pourquoi: 'pourquoi', options: [{ id: 'tpeKkiapay' }, { id: 'terminal' }] }); return [g?.options.map((o) => o.id), g?.pourquoi]; })());
  dit('I.15 pour le reste d une facture, la ligne ne change pas', ligne, ligneDuChoixDuGenre('reste-facture', 'mobile', ligne));
  dit('I.16 sans ligne, rien', null, ligneDuChoixDuGenre('carte', 'mobile', null));
}
dit('I.17 ni parts, ni paiement en partie, ni pourboire pour les trois genres ; tout cela reste au panier et au reste',
  [[false, false, false], [false, false, false], [false, false, false], [true, true], [true, true], [true, true]],
  [V5.map(partsOffertes), V5.map(partielOffert), V5.map(pourboireOffert), PAS_V5.map(partsOffertes), PAS_V5.map(partielOffert), PAS_V5.map(pourboireOffert)]);
dit('I.18 la devise : l avoir la porte (le registre a fx), ni l echeance ni la carte', [false, false, true, true, true],
  ['echeance', 'carte', 'verser-avoir', 'panier', 'reste-facture'].map((g) => deviseOfferte(g as GenreDeLaVente)));
dit('I.19 le montant se tape : l echeance, l avoir, la carte sans montant ; pas la carte qui en a un, ni le reste', [true, true, true, false, false],
  [montantModifiable('echeance'), montantModifiable('verser-avoir'), montantModifiable('carte', { carteAvecMontant: false }), montantModifiable('carte', { carteAvecMontant: true }), montantModifiable('reste-facture')]);
/* Le montant proposé : la règle d'openPay (Abonnements, 20 octobre 2026). */
const ARGENT = (x: Partial<Parameters<typeof montantProposeDeLEcheance>[0] & object>) => ({ aRegleAujourdhuiXof: 0, resteXof: 0, echeances: [], ...x }) as NonNullable<Parameters<typeof montantProposeDeLEcheance>[0]>;
dit('I.20 le montant propose : l echu au jour d abord', 25000, montantProposeDeLEcheance(ARGENT({ aRegleAujourdhuiXof: 25000, prochaine: { montantXof: 30000, dueIso: '2027-01-02' } }), 190000));
dit('I.21 sinon la prochaine echeance', 30000, montantProposeDeLEcheance(ARGENT({ prochaine: { montantXof: 30000, dueIso: '2027-01-02' } }), 190000));
dit('I.22 sinon ce qui ouvre une retenue, sinon ce qui rouvre une lune', [45000, 37500],
  [montantProposeDeLEcheance(ARGENT({ pourOuvrir: { montantXof: 45000 } }), 190000), montantProposeDeLEcheance(ARGENT({ luneARegler: { montantXof: 37500 } }), 190000)]);
dit('I.23 sinon SON prix, et sans releve, son prix', [190000, 190000], [montantProposeDeLEcheance(ARGENT({}), 190000), montantProposeDeLEcheance(undefined, 190000)]);
{
  const ech = [
    { numero: 1, statut: 'reglee', resteXof: 0, amountXof: 25000, dueIso: '2026-11-02' },
    { numero: 2, statut: 'a-regler-aujourdhui', resteXof: 25000, amountXof: 25000, dueIso: '2026-12-02' },
    { numero: 3, statut: 'annulee', resteXof: 25000, amountXof: 25000, dueIso: '2026-12-15' },
    { numero: 4, statut: 'a-venir', resteXof: 25000, amountXof: 25000, dueIso: '2027-01-02' },
  ];
  dit('I.24 l echeance dite : « 2 sur 3 », la suivante le 2 janvier (l annulee ne compte pas)', { numero: 2, total: 3, suivante: '2027-01-02' }, echeanceDite(ARGENT({ echeances: ech })));
  dit('I.25 sans echeancier, rien a dire', null, echeanceDite(ARGENT({})));
}
/* Le plafond (risque 1). */
dit('I.26 l equipe plafonne au montant propose, et la raison nomme la direction', [25000, true],
  (() => { const p = plafondDeLEcheance({ proposeXof: 25000, estDirection: false, mode: 'cycle' }); return [p.maxXof, /Seule la direction/.test(p.auDela)]; })());
dit('I.27 la direction va jusqu au plafond de la RPC (5 000 000 F)', PLAFOND_DE_LA_RPC_XOF, plafondDeLEcheance({ proposeXof: 25000, estDirection: true, mode: 'cycle' }).maxXof);
dit('I.28 une Chaque Lune dit que la lune avance ; un paquet, que le versement coule sur la suivante', [true, true],
  [/avance la lune/.test(plafondDeLEcheance({ proposeXof: 1, estDirection: true, mode: 'cycle' }).auDela), /coule sur l’échéance suivante/.test(plafondDeLEcheance({ proposeXof: 1, estDirection: true, mode: 'pack' }).auDela)]);
dit('I.29 le montant tape reste dans les bornes : au-dessus du plafond, ramene ; negatif, zero ; en partie, permis', [25000, 0, 10000, 0],
  [montantDansLesBornes('30000', 25000), montantDansLesBornes('-5', 25000), montantDansLesBornes('10 000', 25000), montantDansLesBornes('abc', 25000)]);
dit('I.30 la part d une Cagnotte : le reste, ou une part (la regle de Comptes)', [20000, 5000],
  [montantProposeDeLaCagnotte({ verseXof: 60000, parts: 3 }, 45000), montantProposeDeLaCagnotte({ verseXof: 60000, parts: 3 }, 5000)]);
/* La ligne et les phrases. */
dit('I.31 la ligne du ticket par genre', ['Échéance de la formule Couronne · 2 sur 6', 'Carte cadeau · pour sa proche · neuve', 'Avoir à verser', ''],
  [ligneDuTicketDuGenre('echeance', { nomDeLaFormule: 'Couronne', echeance: { numero: 2, total: 6 } }), ligneDuTicketDuGenre('carte', { pour: 'sa proche', neuve: true }), ligneDuTicketDuGenre('verser-avoir', {}), ligneDuTicketDuGenre('panier', {})]);
dit('I.32 sous la ligne : l echeance dit la suivante ; l avoir dit le solde avant et apres ; la carte, le code a l encaissement', [true, true, true],
  [/La suivante, le 2027-01-02/.test(sousLaLigneDuGenre('echeance', { suivante: '2027-01-02' }, fmt, jour)),
    /de 15 000 F à 40 000 F/.test(sousLaLigneDuGenre('verser-avoir', { soldeAvantXof: 15000, montantXof: 25000 }, fmt, jour).replace(/ /g, ' ')),
    /code de la carte naît/.test(sousLaLigneDuGenre('carte', {}, fmt, jour))]);
dit('I.33 « Encaisse » : l echeance en attente, deja, inscrite', [true, true, true], [
  /gardés sur cet appareil/.test(phraseEncaissee('echeance', { montantXof: 25000, moyen: 'Espèces', issue: { enAttente: true } }, fmt)),
  /déjà inscrit/.test(phraseEncaissee('echeance', { montantXof: 25000, moyen: 'Espèces', issue: { deja: true } }, fmt)),
  /inscrits au contrat et sur sa pièce, sur la formule Couronne/.test(phraseEncaissee('echeance', { montantXof: 25000, moyen: 'Espèces', nomDeLaFormule: 'Couronne' }, fmt))]);
dit('I.34 « Encaisse » : la carte dit son code et « aucune piece » ; l avoir dit le solde, la Cagnotte versee, l ajout pose', [true, true],
  [/son code : ABCD/.test(phraseEncaissee('carte', { montantXof: 1, moyen: 'Espèces', code: 'ABCD' }, fmt)) && /aucune pièce/.test(phraseEncaissee('carte', { montantXof: 1, moyen: 'Espèces', code: 'ABCD' }, fmt)),
    /solde 40 000 F/.test(phraseEncaissee('verser-avoir', { montantXof: 25000, moyen: 'Espèces', soldeApresXof: 40000, cagnotteComplete: true, ajoutPose: true }, fmt).replace(/ /g, ' ')) && /ajout de la Maison est posé/.test(phraseEncaissee('verser-avoir', { montantXof: 1, moyen: 'Espèces', cagnotteComplete: true, ajoutPose: true }, fmt))]);
dit('I.35 le sous-titre, le verrou dit, la relecture par genre', [['Une échéance de formule', 'Une carte cadeau', 'Un avoir à verser'], ['la formule', 'la carte', 'son avoir'], [true, false, false]],
  [V5.map(sousTitreDuGenre), V5.map(verrouDitDuGenre), V5.map((g) => relectureDuGenre(g).relit)]);

/* ══════════ II. L'ADRESSE ══════════ */
console.log('II. L adresse');
{
  const CLIENTES = [{ id: 'c1', branchId: 'b1', familyId: 'fam-1' }, { id: 'c2', branchId: 'b1' }, { id: 'c-arch', branchId: 'b1', archived: true }, { id: 'c-ailleurs', branchId: 'b2' }];
  const FORMULES = [{ id: 'sub-1', clientId: 'c1', branchId: 'b1' }, { id: 'sub-sans', branchId: 'b1' }, { id: 'sub-ailleurs', clientId: 'c1', branchId: 'b2' }, { id: 'sub-arch', clientId: 'c-arch', branchId: 'b1' }];
  const CARTES = [{ id: 'k-1', branchId: 'b1', statut: 'a-regler' }, { id: 'k-reglee', branchId: 'b1', statut: 'reglee' }, { id: 'k-annulee', branchId: 'b1', statut: 'annulee' }, { id: 'k-ailleurs', branchId: 'b2', statut: 'a-regler' }];
  const CAGNOTTES = [{ id: 'cg-1', familyId: 'fam-1', branchId: 'b1' }, { id: 'cg-autre', familyId: 'fam-2', branchId: 'b1' }];
  const PIECES = [{ id: 'p-formule', clientId: 'c1', branchId: 'b1', kind: 'facture', number: 'F-4', subId: 'sub-1' }, { id: 'p-formule-absente', clientId: 'c1', branchId: 'b1', kind: 'facture', number: 'F-5', subId: 'sub-inconnu' }];
  const L: LecteursDeLAdresse = {
    brancheId: 'b1', nomDeLaMaison: (b) => (b === 'b2' ? 'MND Calavi' : undefined),
    rdv: () => undefined, cliente: (id) => CLIENTES.find((c) => c.id === id), piece: (id) => PIECES.find((p) => p.id === id),
    pieceDuRdv: () => undefined, rdvDeLaPiece: () => undefined, resteDeLaPiece: () => 4000, duDuRdv: () => 0,
    formule: (id) => FORMULES.find((s) => s.id === id), carte: (id) => CARTES.find((c) => c.id === id), cagnotte: (id) => CAGNOTTES.find((c) => c.id === id),
  };
  const g = (a: Parameters<typeof lisLAdresse>[0], l: LecteursDeLAdresse = L) => {
    const d = lisLAdresse(a, l);
    return d.geste === 'refus' ? ['refus', d.dit, d.pieceId ?? null, !!d.attendre] : d;
  };
  dit('II.1 ?formule= : l echeance, au nom de la cliente du contrat', { geste: 'echeance', subId: 'sub-1', clientId: 'c1' }, g({ formule: 'sub-1' }));
  dit('II.2 la piece d une formule mene a l echeance (plus le refus de V4)', { geste: 'echeance', subId: 'sub-1', clientId: 'c1' }, g({ facture: 'p-formule' }));
  dit('II.3 la piece d une formule dont le contrat manque : on attend, la piece montree', ['refus', true, 'p-formule-absente', true],
    (() => { const r = g({ facture: 'p-formule-absente' }) as unknown[]; return [r[0], /contrat n’est pas encore sur ce poste/.test(String(r[1])), r[2], r[3]]; })());
  dit('II.4 un contrat absent du poste : on attend ; d une autre maison : refuse ; sans fiche : refuse', [true, true, false],
    [(g({ formule: 'sub-x' }) as unknown[])[3], /MND Calavi/.test(String((g({ formule: 'sub-ailleurs' }) as unknown[])[1])), (g({ formule: 'sub-sans' }) as unknown[])[3]]);
  dit('II.5 la cliente du contrat archivee : refuse', true, /archivée/.test(String((g({ formule: 'sub-arch' }) as unknown[])[1])));
  dit('II.6 ?carte=<id> a regler : la carte, sans acheteuse', { geste: 'carte', carteId: 'k-1', clientId: '' }, g({ carte: 'k-1' }));
  dit('II.7 ?carte=neuve&client= : une carte neuve, l acheteuse', { geste: 'carte', carteId: null, clientId: 'c2' }, g({ carte: 'neuve', client: 'c2' }));
  dit('II.8 une carte reglee, ecartee, d ailleurs : refusees ; absente : on attend', [true, true, true, true], [
    /déjà réglée/.test(String((g({ carte: 'k-reglee' }) as unknown[])[1])), /écartée/.test(String((g({ carte: 'k-annulee' }) as unknown[])[1])),
    /MND Calavi/.test(String((g({ carte: 'k-ailleurs' }) as unknown[])[1])), (g({ carte: 'k-x' }) as unknown[])[3]]);
  dit('II.9 ?avoir= : un avoir a verser sur son compte', { geste: 'verser-avoir', clientId: 'c2' }, g({ avoir: 'c2' }));
  dit('II.10 ?avoir=&cagnotte= : sur la Cagnotte de SON compte famille', { geste: 'verser-avoir', clientId: 'c1', cagnotteId: 'cg-1' }, g({ avoir: 'c1', cagnotte: 'cg-1' }));
  dit('II.11 la Cagnotte d un autre foyer, ou pour une cliente sans foyer : refusee', [true, true],
    [/bon foyer/.test(String((g({ avoir: 'c1', cagnotte: 'cg-autre' }) as unknown[])[1])), /bon foyer/.test(String((g({ avoir: 'c2', cagnotte: 'cg-1' }) as unknown[])[1]))]);
  dit('II.12 une cliente archivee ne verse pas d avoir ; d ailleurs non plus ; absente : on attend', [true, true, true],
    [/archivée/.test(String((g({ avoir: 'c-arch' }) as unknown[])[1])), /MND Calavi/.test(String((g({ avoir: 'c-ailleurs' }) as unknown[])[1])), (g({ avoir: 'c-x' }) as unknown[])[3]]);
  dit('II.13 un poste qui ne lit ni formules ni cartes ni Cagnottes le dit', [true, true, true], [
    /Abonnements/.test(String((g({ formule: 'sub-1' }, { ...L, formule: undefined }) as unknown[])[1])),
    /Cartes cadeaux/.test(String((g({ carte: 'k-1' }, { ...L, carte: undefined }) as unknown[])[1])),
    /Comptes/.test(String((g({ avoir: 'c1', cagnotte: 'cg-1' }, { ...L, cagnotte: undefined }) as unknown[])[1]))]);
  dit('II.14 l adresse suit la plus precise : la facture avant la formule, la formule avant la carte, la carte avant l avoir, l avoir avant la cliente', ['echeance', 'echeance', 'carte', 'verser-avoir'],
    [(g({ facture: 'p-formule', formule: 'sub-1', carte: 'k-1' }) as { geste: string }).geste, (g({ formule: 'sub-1', carte: 'k-1' }) as { geste: string }).geste, (g({ carte: 'k-1', avoir: 'c2' }) as { geste: string }).geste, (g({ avoir: 'c2', client: 'c2' }) as { geste: string }).geste]);
  dit('II.15 « Retour aux abonnements », « Retour aux cartes cadeaux », « Retour aux comptes »', ['Retour aux abonnements', 'Retour aux cartes cadeaux', 'Retour aux comptes'],
    [retourDit('/abonnements'), retourDit('/cartes-cadeaux'), retourDit('/comptes')]);
  dit('II.16 la carte neuve lue dans l etat : ses mots, la remise sure, rien de bancal', [{ pour: 'Sa proche', de: 'Sa tante', telephone: '0197000000', remise: 'imprimee', mot: 'Joyeux' }, { pour: '', de: '', telephone: '', remise: 'numerique' }, null],
    [carteDe({ carte: { pour: ' Sa proche ', de: 'Sa tante', telephone: '0197000000', remise: 'imprimee', mot: 'Joyeux' } }), carteDe({ carte: { remise: 'x', pour: 12 } }), carteDe({ retour: '/x' })]);
  dit('II.17 les adresses VERS', ['/caisse?formule=sub-1', '/caisse?carte=k-1', '/caisse?carte=neuve&client=c2', '/caisse?avoir=c1&cagnotte=cg-1', '/caisse?avoir=c2'],
    [VERS.encaisserLEcheance('sub-1'), VERS.encaisserLaCarte('k-1'), VERS.encaisserLaCarte('neuve', 'c2'), VERS.verserUnAvoir('c1', 'cg-1'), VERS.verserUnAvoir('c2')]);
  /* Contre-relecture du 15 décembre 2026, constat 9 : le foyer visé par Comptes voyage avec l'adresse. */
  dit('II.18 [constat 9] l adresse du foyer : ?avoir=&foyer= ; la cliente du foyer passe, avec son foyer', ['/caisse?avoir=c1&foyer=fam-1', { geste: 'verser-avoir', clientId: 'c1', foyerId: 'fam-1' }, { geste: 'verser-avoir', clientId: 'c1', cagnotteId: 'cg-1', foyerId: 'fam-1' }],
    [VERS.verserUnAvoir('c1', undefined, 'fam-1'), g({ avoir: 'c1', foyer: 'fam-1' }), g({ avoir: 'c1', cagnotte: 'cg-1', foyer: 'fam-1' })]);
  dit('II.19 [constat 9] une cliente qui n est pas de ce foyer (un autre foyer, aucun foyer) : refusee, l avoir irait ailleurs', [true, true],
    [/pas de ce foyer/.test(String((g({ avoir: 'c1', foyer: 'fam-2' }) as unknown[])[1])), /pas de ce foyer/.test(String((g({ avoir: 'c2', foyer: 'fam-1' }) as unknown[])[1]))]);
}

/* ══════════ III. LES ÉCRIVAINS, SUR DES DONNÉES ══════════ */
console.log('III. Les ecrivains');
const AUJ = '2026-12-14';
{
  /* L'échéance : la RPC est au serveur ; ici, le contrat qu'elle tient (0148, lu), et la file hors ligne. */
  const sql = readFileSync('supabase/migrations/0148_le_contenu_de_la_ligne_en_tableau.sql', 'utf8').replace(/\r\n/g, '\n');
  dit('III.1 la RPC 0148 rend « dejaVerse » quand l identifiant est deja sur le contrat ET sa piece', true,
    sql.includes("return jsonb_build_object('ok', true, 'dejaVerse', true, 'pieceId', v_piece.id);") && sql.includes('if v_sur_c and v_sur_p then'));
  dit('III.2 la RPC accepte jusqu a 5 000 000 F, et avance la lune d autant de lunes que le montant en couvre (risque 1)', true,
    sql.includes('if v_montant > 5000000 then') && sql.includes('v_lunes := floor((v_montant + 1) / v_prix);'));
  dit('III.3 la RPC date le versement du jour tendu, et porte la caisse et qui a encaisse', true,
    /'cashbox', v_caisse, 'note', v_note,/.test(sql) && /'encaissePar', v_par/.test(sql));
  /* Hors ligne, l'échéance attend : la file, une fois par identifiant. */
  const v = { id: 'pay-stable-1', date: AUJ, montantXof: 25000, moyen: 'Espèces', cashbox: 'Espèces', note: 'Abonnement', source: 'comptoir' as const, encaissePar: 'Expert' };
  dit('III.4 hors ligne, le versement se garde une fois par identifiant (un double clic, une attente)', [true, true, 1, 'pay-stable-1'],
    [gardeUnVersement('sub-1', v), gardeUnVersement('sub-1', v), versementsEnAttente().length, versementsEnAttente()[0]?.versement.id]);
}
{
  /* La carte : un crédit par carte (`idDuCredit`), idempotent. */
  const carte: CarteCadeau = { id: 'k-banc', branchId: 'b1', creeLe: `${AUJ}T10:00:00.000Z`, origine: 'trone', objet: 'montant', modele: 'medaillon', pour: 'Sa proche', de: 'Sa tante', remise: 'numerique', telephone: '', statut: 'a-regler' };
  cartesCadeauxStore.set(() => []);
  creditMovementsStore.set(() => []);
  invoicesStore.set(() => []);
  const code = vendsUneCarte(carte, { montantXof: 25000, cashbox: 'Espèces', methode: 'Espèces' });
  const apres = cartesCadeauxStore.get().find((c) => c.id === 'k-banc');
  dit('III.5 la carte vendue : reglee, un code, un credit « carte » de 25 000 F dans la caisse du moyen, date du jour local', [true, 'reglee', 1, 'carte', 'k-banc', 25000, 'Espèces', 'Espèces', 10],
    [!!code && code === apres?.code, apres?.statut, creditMovementsStore.get().length, creditMovementsStore.get()[0]?.holderType, creditMovementsStore.get()[0]?.holderId, creditMovementsStore.get()[0]?.amountXof, creditMovementsStore.get()[0]?.cashbox, creditMovementsStore.get()[0]?.method, creditMovementsStore.get()[0]?.date.length]);
  dit('III.6 le credit porte l identifiant derive de la carte : rejoue, il n entre qu une fois', [idDuCredit('k-banc'), 1],
    [creditMovementsStore.get()[0]?.id, (encaisseLaCarte(apres!, { montantXof: 25000, cashbox: 'Espèces', methode: 'Espèces' }), creditMovementsStore.get().length)]);
  dit('III.7 ni piece ni chiffre d affaires : aucune facture n est nee, le credit ne nomme aucune piece', [0, undefined, 'depot'],
    [invoicesStore.get().length, creditMovementsStore.get()[0]?.invoiceId, creditMovementsStore.get()[0]?.kind]);
}
{
  /* L'avoir : le dépôt à identifiant stable, un double clic = un dépôt. */
  const d = { id: 'cm-stable-1', branchId: 'b1', holder: { type: 'client' as const, id: 'c2' }, amountXof: 25000, date: AUJ, cashbox: 'Espèces', method: 'Espèces', encaissePar: 'Expert' };
  const un = depotDeLAvoir([], d);
  const deux = depotDeLAvoir(un.registre, d);
  dit('III.8 un double clic, un seul depot ; le second ne pose rien', [true, 1, false, 1], [un.pose, un.registre.length, deux.pose, deux.registre.length]);
  dit('III.9 le depot : kind depot, la caisse du moyen, le moyen, la date du jour, qui a encaisse dans la note, aucune piece', ['depot', 'Espèces', 'Espèces', AUJ, 'encaissé par Expert', undefined, 'client', 'c2'],
    (() => { const m = un.registre[0]; return [m.kind, m.cashbox, m.method, m.date, m.note, m.invoiceId, m.holderType, m.holderId]; })());
  dit('III.10 un montant nul ou un porteur vide ne posent rien', [false, false], [depotDeLAvoir([], { ...d, amountXof: 0 }).pose, depotDeLAvoir([], { ...d, holder: { type: 'client', id: '' } }).pose]);
  dit('III.11 la devise se garde (fx), la Cagnotte se nomme, la note de la Cagnotte par defaut', [{ code: 'EUR', rate: 655.957, amount: 38.11 }, 'cg-1', 'Cagnotte du Foyer · versement · encaissé par Expert'],
    (() => { const m = depotAEcrire({ ...d, fx: { code: 'EUR', rate: 655.957, amount: 38.11 }, cagnotteId: 'cg-1' }); return [m.fx, m.cagnotteId, m.note]; })());
  dit('III.12 le solde apres le depot', 40000, soldeApresLeDepot(15000, 25000));
  /* La Cagnotte abondée une seule fois. */
  cagnottesStore.set(() => [{ id: 'cg-banc', branchId: 'b1', familyId: 'fam-banc', verseXof: 50000, ajoutXof: 5000, parts: 2, ouverteLe: AUJ, valableJusquau: '2027-06-14' } as never]);
  creditMovementsStore.set(() => []);
  const part = (id: string, x: number): CreditMovement => depotAEcrire({ id, branchId: 'b1', holder: { type: 'family', id: 'fam-banc' }, amountXof: x, date: AUJ, cashbox: 'Espèces', method: 'Espèces', cagnotteId: 'cg-banc' });
  creditMovementsStore.set((prev) => depotDeLAvoir(prev, { id: 'cm-cg-1', branchId: 'b1', holder: { type: 'family', id: 'fam-banc' }, amountXof: 25000, date: AUJ, cashbox: 'Espèces', method: 'Espèces', cagnotteId: 'cg-banc' }).registre);
  dit('III.13 la premiere part ne pose pas l ajout', false, poseLAjoutSiVerse('cg-banc', AUJ));
  creditMovementsStore.set((prev) => [...prev, part('cm-cg-2', 25000)]);
  const p1 = poseLAjoutSiVerse('cg-banc', AUJ);
  const p2 = poseLAjoutSiVerse('cg-banc', AUJ);
  const ajouts = creditMovementsStore.get().filter((m) => m.abondement);
  dit('III.14 la Cagnotte versee pose l ajout de la Maison UNE fois, rejoue il ne pose pas', [true, false, 1, 5000, 'fam-banc', true],
    [p1, p2, ajouts.length, ajouts[0]?.amountXof, ajouts[0]?.holderId, ajouts[0]?.cashbox === undefined]);
  dit('III.15 ni piece ni chiffre d affaires pour l avoir : aucune facture', 0, invoicesStore.get().length);
}

/* ══════════ V. LA CONTRE-RELECTURE DU 15 DÉCEMBRE 2026, JOUÉE ══════════ */
console.log('V. La contre-relecture du 15 decembre');
{
  /* Constat 1 : « KkiaPay, déjà reçu » et le TPE KkiaPay, masqués pour les trois genres. */
  const METHODES = ['Espèces', 'KkiaPay', 'MTN MoMo', 'Chèque', 'Wave'];
  const kkia = optionDuMoyenDeLaVente('KkiaPay');
  const tpe = optionDuMoyenDeLaVente(MOYEN_CARTE_KKIAPAY);
  dit('V.1 [constat 1] le moyen « KkiaPay » (deja recu) et le TPE KkiaPay se lisent comme leurs options', ['kkiapayRecu', 'tpeKkiapay', 'kkiapay'],
    [kkia, tpe, familleDeLaVente('KkiaPay', kkia, METHODES)]);
  dit('V.2 [vague C] venus d une habitude ou d une capture, ils sont PRIS pour l echeance, la carte, l avoir (la reference gardee) ; le panier et le reste les gardent',
    [[undefined, undefined, undefined], [undefined, undefined, undefined], [undefined, undefined, undefined, undefined]],
    [V5.map((g) => moyenRefuseParLeGenre(g, kkia)), V5.map((g) => moyenRefuseParLeGenre(g, tpe)),
      [moyenRefuseParLeGenre('panier', kkia), moyenRefuseParLeGenre('panier', tpe), moyenRefuseParLeGenre('reste-facture', kkia), moyenRefuseParLeGenre('reste-facture', tpe)]]);
  dit('V.3 [constat 1] les especes, le cheque, Wave (Autres) restent pour les trois genres', [[undefined, undefined, undefined], [undefined, undefined, undefined], [undefined, undefined, undefined]],
    ['Espèces', 'Chèque', 'Wave'].map((x) => V5.map((g) => moyenRefuseParLeGenre(g, optionDuMoyenDeLaVente(x)))));
  dit('V.4 [vague C] la reference gardee se dit : exigee, gardee une seule fois ; sans elle, ou hors ligne, un autre moyen', [[true, true, true], [true, true, true]],
    [V5.map((g) => /demandent la référence du paiement : le serveur la garde, une seule fois/.test(REFERENCE_GARDEE(g))), V5.map((g) => /Sans référence, ou hors ligne, encaissez par un autre moyen/.test(REFERENCE_GARDEE(g)))]);
  dit('V.5 [vague C] plus de raison pour Mobile money ni Carte : elles sont la ; l Avoir garde la sienne', [undefined, undefined, true, undefined],
    [raisonDeLaTuileAbsente('carte', 'mobile'), raisonDeLaTuileAbsente('verser-avoir', 'carte'), /avoir/i.test(raisonDeLaTuileAbsente('verser-avoir', 'avoir') ?? ''), raisonDeLaTuileAbsente('panier', 'mobile')]);
}
{
  /* Constat 2 : après un refus du serveur, l'identifiant reste ; le second essai porte le même argent. */
  dit('V.6 [constat 2] un refus du serveur offre « Reessayer » (le meme identifiant) ; un versement arrive d ailleurs, « Rouvrir la vente »', ['reessayer', 'rouvrir'],
    [gesteApresLeRefus({ refusDuServeur: true }), gesteApresLeRefus({ refusDuServeur: false })]);
  const premier = { montantXof: 25000, moyen: 'Espèces' };
  dit('V.7 [constat 2] le second essai : le meme montant et le meme moyen passent ; un autre montant ou un autre moyen ferment le bouton ; sans refus, rien',
    [undefined, true, true, undefined],
    [essaiQuiDiffere(premier, { montantXof: 25000, moyen: 'Espèces' }), /autre montant/.test(essaiQuiDiffere(premier, { montantXof: 30000, moyen: 'Espèces' }) ?? ''),
      /même moyen/.test(essaiQuiDiffere(premier, { montantXof: 25000, moyen: 'Chèque' }) ?? ''), essaiQuiDiffere(null, { montantXof: 1, moyen: 'x' })]);
  /* Joué sur la file : un second essai sous le même identifiant ne se garde qu'une fois (l'image du serveur idempotent). */
  const v = { id: 'pay-reessai-1', date: '2026-12-15', montantXof: 25000, moyen: 'Espèces', cashbox: 'Espèces', note: 'Abonnement', source: 'comptoir' as const };
  const avant = versementsEnAttente().length;
  gardeUnVersement('sub-r', v); gardeUnVersement('sub-r', v);
  dit('V.8 [constat 2] deux essais sous le meme identifiant : un seul versement', 1, versementsEnAttente().length - avant);
}
{
  /* Constat 3 : le reçu de l'échéance, sur la pièce du poste pas encore synchronisée. */
  const pay = [{ id: 'pay-ancien', amountXof: 50000 }];
  dit('V.9 [constat 3] la piece locale sans ce versement : deja recu 50 000 (pas 0), pas soldee (100 000 sur 150 000)', { dejaAvantXof: 50000, soldee: false },
    recuDeLEcheance({ payments: pay, idDuGeste: 'pay-neuf', montantXof: 50000, totalXof: 150000 }));
  dit('V.10 [constat 3] la piece deja synchronisee (ce versement dedans) : il ne compte pas deux fois ; le dernier tiers la solde', [{ dejaAvantXof: 50000, soldee: false }, { dejaAvantXof: 100000, soldee: true }],
    [recuDeLEcheance({ payments: [...pay, { id: 'pay-neuf', amountXof: 50000 }], idDuGeste: 'pay-neuf', montantXof: 50000, totalXof: 150000 }),
      recuDeLEcheance({ payments: [...pay, { id: 'pay-2', amountXof: 50000 }], idDuGeste: 'pay-3', montantXof: 50000, totalXof: 150000 })]);
}
{
  /* Constat 4 : un paquet soldé ne propose rien ; un paquet ne reçoit jamais plus que ce qu'il doit. */
  const solde = ARGENT({ resteXof: 0 });
  dit('V.11 [constat 4] un paquet solde : 0 propose (plus son prix entier) ; le plafond 0, meme pour la direction, et la phrase le dit',
    [0, 0, 0, PAQUET_SOLDE],
    [montantProposeDeLEcheance(solde, 190000, 'pack'), plafondDeLEcheance({ proposeXof: 0, estDirection: false, mode: 'pack', resteXof: resteDuPaquetXof(solde) }).maxXof,
      plafondDeLEcheance({ proposeXof: 0, estDirection: true, mode: 'pack', resteXof: 0 }).maxXof, plafondDeLEcheance({ proposeXof: 0, estDirection: true, mode: 'pack', resteXof: 0 }).auDela]);
  dit('V.12 [constat 4] un paquet qui doit 20 000 : la prochaine de 30 000 est ramenee a 20 000 ; la direction ne depasse pas 20 000',
    [20000, 20000, 20000],
    [montantProposeDeLEcheance(ARGENT({ resteXof: 20000, prochaine: { montantXof: 30000, dueIso: '2027-01-02' } }), 190000, 'pack'),
      plafondDeLEcheance({ proposeXof: 20000, estDirection: false, mode: 'pack', resteXof: 20000 }).maxXof, plafondDeLEcheance({ proposeXof: 20000, estDirection: true, mode: 'pack', resteXof: 20000 }).maxXof]);
  dit('V.13 [constat 4] un paquet retenu (rien de du, une ouverture a regler) garde ce qui l ouvre', [45000, 45000],
    [resteDuPaquetXof(ARGENT({ resteXof: 0, pourOuvrir: { montantXof: 45000 } })), montantProposeDeLEcheance(ARGENT({ resteXof: 0, pourOuvrir: { montantXof: 45000 } }), 190000, 'pack')]);
  dit('V.14 [constat 4] une Chaque Lune n est pas touchee : son prix, et la direction jusqu au plafond de la RPC', [37500, PLAFOND_DE_LA_RPC_XOF],
    [montantProposeDeLEcheance(ARGENT({ resteXof: 0 }), 37500, 'cycle'), plafondDeLEcheance({ proposeXof: 37500, estDirection: true, mode: 'cycle', resteXof: 0 }).maxXof]);
}
{
  /* Constat 5 : ni reçu ni pièce pour une carte ou un avoir. */
  dit('V.15 [constat 5] le recu se propose pour l echeance (sa piece), pas pour une carte ni un avoir ; « Voir la piece » seulement avec une piece',
    [[true, false, false, true, true], [false, false, true]],
    [[...V5, ...PAS_V5].map(recuOffert), [pieceAMontrer(''), pieceAMontrer(undefined), pieceAMontrer('p-1')]]);
}
{
  /* Constat 6 : la garde lit le contrat ET sa pièce ; une pièce neuve ne la trompe plus. */
  const connus = new Set(['pay-1', 'pay-2']);
  dit('V.16 [constat 6] un versement pose ailleurs sur le CONTRAT (sa piece neuve pas connue du poste) ferme le bouton', { ids: ['pay-autre'], montantXof: 25000 },
    versementsArrivesSurLaFormule({ connus, idDuGeste: 'pay-moi', contrat: [{ id: 'pay-1', amountXof: 25000 }, { id: 'pay-2', amountXof: 25000 }, { id: 'pay-autre', amountXof: 25000 }], piece: [] }));
  dit('V.17 [constat 6] le meme versement sur le contrat et sa piece compte une fois ; le versement de cette vente (un second essai) ne compte pas', [{ ids: ['pay-autre'], montantXof: 25000 }, { ids: [], montantXof: 0 }],
    [versementsArrivesSurLaFormule({ connus, idDuGeste: 'pay-moi', contrat: [{ id: 'pay-autre', amountXof: 25000 }], piece: [{ id: 'pay-autre', amountXof: 25000 }] }),
      versementsArrivesSurLaFormule({ connus, idDuGeste: 'pay-moi', contrat: [{ id: 'pay-1', amountXof: 25000 }, { id: 'pay-moi', amountXof: 25000 }], piece: [{ id: 'pay-moi', amountXof: 25000 }] })]);
}
{
  /* Constat 7 : le montant tapé. */
  dit('V.18 [constat 7] « 1e5 », « 25.000 », « -5 » ne valent rien (invalides) au lieu de 15 F, 25 F, 5 F ; « 10 000 » vaut 10 000',
    [{ xof: 0, ramene: false, invalide: true }, { xof: 0, ramene: false, invalide: true }, { xof: 0, ramene: false, invalide: true }, { xof: 10000, ramene: false, invalide: false }],
    [lisLeMontantTape('1e5', 5000000), lisLeMontantTape('25.000', 5000000), lisLeMontantTape('-5', 5000000), lisLeMontantTape('10 000', 5000000)]);
  dit('V.19 [constat 7] au-dessus du plafond : ramene ET dit ; le champ ne garde que des chiffres', [{ xof: 25000, ramene: true, invalide: false }, '15', '25000'],
    [lisLeMontantTape('30000', 25000), chiffresSeuls('1e5'), chiffresSeuls('25 000')]);
}
{
  /* Constat 8 : la phrase, par genre. */
  dit('V.20 [constat 8, vague C] la reference gardee ne renvoie pas « depuis son rendez-vous » ; chacune parle de son genre', [[false, false, false], [true, true, true]],
    [V5.map((g) => /rendez-vous/.test(REFERENCE_GARDEE(g))), [/une échéance de formule/.test(REFERENCE_GARDEE('echeance')), /une carte cadeau/.test(REFERENCE_GARDEE('carte')), /un avoir à verser/.test(REFERENCE_GARDEE('verser-avoir'))]]);
}
{
  /* Constat 9 : le porteur doit être le foyer visé ; le compte crédité se lit. */
  dit('V.21 [constat 9] le foyer vise : le compte famille de ce foyer passe ; son compte a elle (le foyer pas sur le poste), un autre foyer : refuses ; sans foyer vise, rien',
    [undefined, true, true, undefined],
    [foyerRefuse('fam-1', { type: 'family', id: 'fam-1' }), /autre compte/.test(foyerRefuse('fam-1', { type: 'client', id: 'c1' }) ?? ''),
      /autre compte/.test(foyerRefuse('fam-1', { type: 'family', id: 'fam-2' }) ?? ''), foyerRefuse(undefined, { type: 'client', id: 'c1' })]);
  dit('V.22 [constat 9] sous la ligne, le compte credite se lit : le compte famille nomme, ou le sien', [true, true],
    [/Le compte crédité : Famille A\. \(compte famille\)/.test(sousLaLigneDuGenre('verser-avoir', { soldeAvantXof: 0, montantXof: 1, compte: 'Famille A.' }, fmt, jour)),
      /Le compte crédité : le sien/.test(sousLaLigneDuGenre('verser-avoir', { soldeAvantXof: 0, montantXof: 1 }, fmt, jour))]);
}

/* ══════════ IV. LE CÂBLAGE ══════════ */
console.log('IV. Le cablage');
const CAISSE = sansCommentaires(lis('src/apps/trone/routes/vente/Caisse.tsx'));
const branche = corps(CAISSE, '    if (genreV5) {\n      if (!pay || !idDuGeste) return;', "    /* « ELLE L'A DÉJÀ ENVOYÉ » (P6)".replace(/\/\*.*$/, ''));
const brancheV5 = corps(CAISSE, '    if (genreV5) {\n      if (!pay || !idDuGeste) return;', '    let traceDuReste = ');
dit('IV.1 la vente aiguille le checkout selon le genre, avant toute ecriture de piece', true, brancheV5.length > 500 && brancheV5.includes("genreV5.genre === 'echeance'") && brancheV5.includes("genreV5.genre === 'carte'"));
dit('IV.2 aucune piece ne nait dans la branche des trois genres (ni setInvoices, ni verseSurLaPiece, ni nouvelleFacture)', [false, false, false],
  [brancheV5.includes('setInvoices('), brancheV5.includes('verseSurLaPiece('), brancheV5.includes('nouvelleFacture(')]);
dit('IV.3 l echeance : verseSurLAbonnement, l identifiant reserve a l ouverture, la date de la vente (D8), la caisse du moyen, source comptoir, qui encaisse', [true, true, true, true, true],
  [brancheV5.includes('await verseSurLAbonnement(genreV5.subId, versement)'), CAISSE.includes('setIdDuGeste(`pay-${uid()}`);'),
    brancheV5.includes('id: idDuGeste, date: dateVente, montantXof: montantV5, moyen: pay,'), brancheV5.includes('cashbox: caisseV5,\n          note: `Abonnement'),
    brancheV5.includes("source: 'comptoir',") && brancheV5.includes('encaissePar: quiEcrit')]);
dit('IV.4 l echeance : la garde L15 relit le contrat ET sa piece au serveur ; un versement arrive ferme ; le recu ne part qu avec le pieceId de la RPC', [true, true, true, true],
  [brancheV5.includes('const contratLu = await relisLeContrat(genreV5.subId);'), brancheV5.includes('? await relisLaPieceSeule<Invoice>(veilleDeLaFormule.pieceId) : null;'),
    brancheV5.includes('sont arrivés sur la formule pendant la vente : rien n’a été écrit'),
    brancheV5.includes('if (r.pieceId && !r.enAttente && !r.deja && envoyerRecu')]);
dit('IV.5 « Encaisse » dit enAttente et deja', true, brancheV5.includes('issue: { enAttente: r.enAttente, deja: r.deja }'));
dit('IV.6 la carte : encaisseLaCarte ou vendsUneCarte, une carte deja reglee refuse, la caisse du moyen', [true, true, true, true],
  [brancheV5.includes('code = encaisseLaCarte(dejaLa, o)'), brancheV5.includes('code = vendsUneCarte(neuve, o)'), brancheV5.includes("if (dejaLa && dejaLa.statut !== 'a-regler') { setAvisV5("),
    brancheV5.includes('const o = { montantXof: montantV5, cashbox: caisseV5, methode: pay };')]);
/* Vague C, contre-relecture (M2) : l'identifiant de la carte neuve se garde
   sur le poste (idDeLaCarteNeuve, nouvelIdDeCarte s'il n'y en a pas). */
dit('IV.7 la carte neuve : son identifiant reserve a l ouverture (idDeLaCarteNeuve, sinon nouvelIdDeCarte), ses mots lus dans l etat', [true, true],
  [CAISSE.includes('neuf: nouvelIdDeCarte });') && CAISSE.includes('    setIdDuGeste(id);\n    setVeilleDeLaFormule(null);'),
    CAISSE.includes("ouvreLaCarte(d.carteId, d.clientId, d.carteId ? null : carteDe(lieu.state))")]);
dit('IV.8 l avoir : depotDeLAvoir dans le magasin, l identifiant reserve a l ouverture, qui encaisse, la devise, la Cagnotte ; puis poseLAjoutSiVerse', [true, true, true, true],
  [brancheV5.includes('const d = depotDeLAvoir(prev, {'), CAISSE.includes('setIdDuGeste(`cm-${uid()}`);'),
    brancheV5.includes('...(quiEcrit ? { encaissePar: quiEcrit } : {}), ...(fxV5 ? { fx: fxV5 } : {}), ...(genreV5.cagnotteId ? { cagnotteId: genreV5.cagnotteId } : {}),'),
    brancheV5.includes('const ajoutPose = genreV5.cagnotteId ? poseLAjoutSiVerse(genreV5.cagnotteId, dateVente) : false;')]);
dit('IV.9 un depot deja inscrit ne s ecrit pas deux fois, et on le dit', true, brancheV5.includes("if (!pose) { setAvisV5('Ce versement était déjà inscrit sur son avoir : rien n’a été écrit deux fois.'); return; }"));
dit('IV.10 submitting.current couvre tous les genres : la branche vit dans checkout, apres la garde', true,
  CAISSE.indexOf('    if (submitting.current) return;\n    submitting.current = true;\n    /* La génération de la vente au toucher') < CAISSE.indexOf('    if (genreV5) {\n      if (!pay || !idDuGeste) return;') && brancheV5.length > 0);
dit('IV.11 le bloc « Le paiement » est filtre par la regle des genres : tuiles, ligne du choix, avoir, parts, frais, capture', [true, true, true, true, true, true],
  [CAISSE.includes('tuiles={tuilesDuGenre(genre, {'), CAISSE.includes("ligne={ligneDuChoixDuGenre(genre, tuileDuMoyen === 'carte' ? 'carte' : 'mobile', ligneDuChoix)}"),
    CAISSE.includes('avoir={!estUnGenreDeV5(genre) && posAvoirBal > 0 && aPayerXof > 0 ? {'), CAISSE.includes('plusieursFois={partsOffertes(genre) && !ticketVide'),
    CAISSE.includes('frais={moyenRefuseV5 ? null : fraisDuPaiement}'), CAISSE.includes('{!verrou && !genreV5 && <DeposerUneCapture')]);
dit('IV.12 un moyen refuse par le genre ferme les deux boutons avec sa raison, et checkout le refuse ; l avoir du compte vaut zero ; le pourboire aussi', [true, true, true, true],
  [CAISSE.includes('|| horsCarnet > 0 || !!moyenRefuseV5 || !!avisV5 || (fxOnEff && resteApresParts > 0') && CAISSE.includes('moyenRefuseV5 ? moyenRefuseV5 :') && CAISSE.includes('|| devisMissing.length > 0 || !!moyenRefuseV5 || !!avisV5 || (pay !== MND && !optionServeur && fxOnEff'),
    CAISSE.includes('if (genreV5 && (mndPay || partiel || parts.length > 0 || moyenRefuseV5 || avisV5 || montantV5 <= 0)) return;'),
    CAISSE.includes('const posAvoir = estUnGenreDeV5(genre) ? 0 : avoirDeLaVente.prisXof;'),
    /* Le merci d'une collecte rapprochée s'ajoute au pourboire déjà là (contre-relecture V7, A5) : le genre décide d'abord. */
    CAISSE.includes('const pourboire = !pourboireOffert(genre) ? 0 :')]);
dit('IV.13 le ticket verrouille a une ligne : montant propose, plafond dit, ni catalogue ni remises ni Gamme', [true, true, true, true],
  [CAISSE.includes('data-caisse="ce-qu-elle-prend" data-genre={genre}'), CAISSE.includes('data-caisse="plafond-de-l-echeance" data-max={plafondV5.maxXof}'),
    CAISSE.includes('const ticketVerrouille = !!resteDePiece || !!genreV5;') && CAISSE.includes('{!ticketVerrouille && (\n          <div className="trv-pos-offre">'),
    CAISSE.includes('if (verrou || resteDePiece || genreV5) return;')]);
dit('IV.14 le plafond de l echeance dans la vente : plafondDeLEcheance(estDirection, le reste du paquet), le montant tape lu dans les bornes', true,
  CAISSE.includes('plafondDeLEcheance({ proposeXof: formuleV5.proposeXof, estDirection, mode: formuleV5.mode, resteXof: formuleV5.resteDuPaquetXof })') && CAISSE.includes('lisLeMontantTape(montantV5Str, plafondV5?.maxXof ?? PLAFOND_DE_LA_RPC_XOF)'));
dit('IV.15 l adresse : les trois lecteurs et les trois gestes', [true, true],
  [CAISSE.includes('formule: (id) => subs.find((s) => s.id === id),') && CAISSE.includes('carte: (id) => cartes.find((c) => c.id === id),') && CAISSE.includes('cagnotte: (id) => cagnottes.find((c) => c.id === id),'),
    CAISSE.includes("else if (d.geste === 'echeance') ouvreLEcheance(d.subId, d.clientId);") && CAISSE.includes("else if (d.geste === 'verser-avoir') ouvreLAvoir(d.clientId, d.cagnotteId, d.foyerId);")]);
void branche;
/* Les entrées. */
const ABO = sansCommentaires(lis('src/apps/trone/routes/equipe/Abonnements.tsx'));
const CARTE_ABO = sansCommentaires(lis('src/apps/trone/routes/clients/CarteAbonnement.tsx'));
const CC = sansCommentaires(lis('src/apps/trone/routes/vente/CartesCadeaux.tsx'));
const COMPTES = sansCommentaires(lis('src/apps/trone/routes/finances/Comptes.tsx'));
dit('IV.16 Abonnements : « Regler » ouvre la vente avec son retour ; plus de savePay, de formulaire ni de verseSurLAbonnement ici', [true, false, false, false, false],
  [ABO.includes("navigate(VERS.encaisserLEcheance(m.id), { state: { retour: '/abonnements' } });"), ABO.includes('savePay'), ABO.includes('payForm'), ABO.includes('verseSurLAbonnement('), ABO.includes('Enregistrer le règlement')]);
dit('IV.17 Abonnements : la fenetre garde l echeancier (dater) et mene a la caisse', true, ABO.includes('Échéancier · ${echeancierFor.name}') && ABO.includes('onClick={() => openPay(echeancierFor)}>Encaisser à la caisse') && ABO.includes('reposerLaDate(echeancierFor, e.numero, iso)'));
dit('IV.18 CarteAbonnement : « Encaisser » ouvre la vente, retour a sa fiche ; plus de panneau ni d ecriture', [true, false, false, true],
  [CARTE_ABO.includes("navigate(VERS.encaisserLEcheance(subId), { state: { retour: `/customers?id=${client.id}` } })"), CARTE_ABO.includes("g === 'encaisser'"), CARTE_ABO.includes('verseSurLAbonnement('), CARTE_ABO.includes('Encaisser {fmtMoney(montantDu, currency)}')]);
dit('IV.19 CartesCadeaux : « Encaisser » et « Vendre une carte » ouvrent la vente ; les mots de la carte dans l etat ; plus d ecriture ici', [true, true, false, false, false],
  [CC.includes("navigate(VERS.encaisserLaCarte(c.id), { state: { retour: '/cartes-cadeaux' } })"), CC.includes("navigate(VERS.encaisserLaCarte('neuve'), { state: { retour: '/cartes-cadeaux', carte: aVendre } })"),
    CC.includes('encaisseLaCarte('), CC.includes('vendsUneCarte('), CC.includes('Caisse qui reçoit')]);
dit('IV.20 Comptes : « Verser un avoir » et « Verser sur la Cagnotte » ouvrent la vente, retour aux comptes ; la fenetre de depot est fermee au depot neuf', [true, true, true, true, true],
  [COMPTES.includes("navigate(VERS.verserUnAvoir(cliente, cagnotteId, holder.type === 'family' ? holder.id : undefined), { state: { retour: '/comptes' } });"), COMPTES.includes('verseALaCaisse({ type: \'family\', id: f.id }, sienne.id)'),
    COMPTES.includes("if (kind === 'depot') verseALaCaisse(ledgerHolder); else setDeposit({ holder: ledgerHolder, kind });"), COMPTES.includes("if (kind === 'depot' && !edite) {"),
    COMPTES.includes('data-comptes="pour-qui"')]);
dit('IV.21 Comptes : le remboursement et la correction restent dans la fenetre', true, COMPTES.includes("kind === 'remboursement' ? 'remboursement' : 'depot', edite: m }") && COMPTES.includes('Rembourser un avoir.'));
dit('IV.22 les adresses VERS portent les trois genres', true, lis('src/shared/prochaine-action-pur.ts').includes('encaisserLEcheance: (subId: string) => `/caisse${q({ formule: subId })}`,'));

/* La contre-relecture du 15 décembre 2026, dans la vente. */
{
  /* Vague C (17 décembre 2026) : MTN noté et KkiaPay passent, la référence gardée au serveur JUSTE AVANT chaque écrivain. */
  const garde = 'if (!(await gardeLaReference())) return;';
  const avant = (ecrivain: string) => { const i = brancheV5.indexOf(ecrivain); const g = brancheV5.lastIndexOf(garde, i); return i > 0 && g > 0 && g < i; };
  dit('IV.23 [vague C] checkout prend MTN note et KkiaPay ; la reference se garde AVANT l echeance, la carte, le depot ; refusee, rien ne s ecrit', [true, false, 3, true, true, true, true],
    [brancheV5.includes('if (!pay || !idDuGeste) return;'), /famPay === 'momo' \|\| famPay === 'kkiapay'/.test(brancheV5), brancheV5.split(garde).length - 1,
      avant('await verseSurLAbonnement(genreV5.subId, versement)'), avant('if (dejaLa) code = encaisseLaCarte(dejaLa, o);'), avant('const d = depotDeLAvoir(prev, {'),
      brancheV5.includes('if (!t || generation.current !== gen) return false;')]);
}
dit('IV.24 [vague C] la reference gardee se dit dans la vente ; la raison des tuiles absentes n y est plus', [true, false],
  [CAISSE.includes('data-caisse="reference-gardee"') && CAISSE.includes('{REFERENCE_GARDEE(genre)}'), CAISSE.includes('data-caisse="sans-mobile-ni-carte"')]);
dit('IV.24b [vague C] la tuile Carte d un credit ne prend jamais d office un moyen masque (le terminal)', true,
  CAISSE.includes('if (ch.rail && !(genreV5 && moyenRefuseParLeGenre(genre, ch.rail))) { prendsLeMoyen('));
dit('IV.25 [constat 2] un refus du serveur garde l identifiant : « Reessayer » ne tire rien de neuf, le premier essai est tenu', [true, true, true, true],
  [brancheV5.includes('setRefusDuServeur(true);') && brancheV5.includes('setPremierEssaiV5((p) => p ?? { montantXof: montantV5, moyen: pay });'),
    CAISSE.includes("{gesteApresLeRefus({ refusDuServeur }) === 'reessayer' ? ("),
    CAISSE.includes('onClick={() => { setAvisV5(null); setRefusDuServeur(false); }}>Réessayer</button>'),
    CAISSE.includes('?? essaiQuiDiffere(premierEssaiV5, { montantXof: montantV5, moyen: pay })')]);
dit('IV.26 [constat 3] le recu de l echeance : le deja recu d avant ce versement, la piece soldee par lui', [true, true, true],
  [brancheV5.includes('const recu = recuDeLEcheance({ payments: invoiceReglements(piece), idDuGeste, montantXof: montantV5, totalXof: invoiceTotal(piece) });'),
    brancheV5.includes("deposit: recu.dejaAvantXof > 0 ?"), brancheV5.includes("status: recu.soldee ? 'payée' : 'envoyée',")]);
dit('IV.27 [constat 4] la vente propose selon le mode ; Abonnements cache « Regler » d un paquet solde', [true, true, true],
  [CAISSE.includes("montantProposeDeLEcheance(releve?.argent, prixVenduXof(sub, plan, sub.cycle ?? 'mensuel'), releve?.mode ?? 'cycle')"),
    CAISSE.includes('proposeXof: montantProposeDeLEcheance(releve?.argent, prix, mode)'),
    ABO.includes("if (!r || r.mode !== 'pack') return true;\n    return resteDuPaquetXof(r.argent) > 0;") && ABO.includes('{doitEncore(m) && <button className="tre-link-btn" onClick={() => openPay(m)}>Régler</button>}')]);
dit('IV.28 [constat 5] ni recu ni « Voir la piece » sans piece', [true, true],
  [CAISSE.includes('{(posClient?.phone || (posPayer && posPayer.id !== posClient?.id && posPayer.phone)) && !ticketVide && recuOffert(genre) && ('), (CAISSE.match(/\{pieceAMontrer\(reussite\.invoiceId\) && <Button/g) ?? []).length === 2]);
dit('IV.29 [constat 6] la veille connait les versements du contrat a l ouverture', true,
  CAISSE.includes('connus: new Set([...(sub.payments ?? []).map((v) => v.id), ...(piece ? invoiceReglements(piece).map((v) => v.id) : [])]),'));
dit('IV.30 [constat 7] le champ du montant : du texte, des chiffres seulement, le ramene dit', [true, true, false],
  [CAISSE.includes('onChange={(e) => setMontantV5Str(chiffresSeuls(e.target.value))}'), CAISSE.includes('data-caisse="montant-ramene"'), CAISSE.includes('id="caisse-montant-du-genre" className="mnd-input" type="number"')]);
dit('IV.31 [constat 9] le foyer lu a l adresse, tenu par la vente, verifie avant d ecrire ; le compte credite dit', [true, true, true, true],
  /* V6 (15 décembre 2026) : la capture et les espèces d'un TPE suivent le foyer dans l'adresse lue. */
  [CAISSE.includes("foyer: foyerDemande, repas: repasDemande, capture: captureDemandee, especes: especesDemandees, collecte: collecteDemandee }, {") && CAISSE.includes('ouvreLAvoir(d.clientId, d.cagnotteId, d.foyerId)'),
    brancheV5.includes('const refusDuFoyer = foyerRefuse(genreV5.foyerId, posAccount);\n      if (refusDuFoyer) { setAvisV5(refusDuFoyer); return; }'),
    CAISSE.includes("?? (genreV5.genre === 'verser-avoir' ? foyerRefuse(genreV5.foyerId, posAccount) : undefined))"),
    CAISSE.includes('compte: compteCrediteV5,')]);
dit('IV.32 [constat 10] Abonnements n importe plus useInvoices ni InvoicePayment', [false, false], [/\buseInvoices\b/.test(ABO), /\bInvoicePayment\b/.test(ABO)]);

console.log(ko === 0 ? `\nCe qu elle prend tient : ${n} controles, les trois genres gardent leur ecrivain, aucune piece ne nait.` : `\n${ko} ECHEC(S) sur ${n}.`);
process.exit(ko === 0 ? 0 : 1);
