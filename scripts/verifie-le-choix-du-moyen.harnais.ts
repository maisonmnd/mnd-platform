/* LE CHOIX DU MOYEN, ÉPROUVÉ — `node scripts/verifie-le-choix-du-moyen.mjs`.

   12 novembre 2026, maquette « Le choix du moyen » (DnRyTv95…), « construis ».
   La règle (src/shared/choix-du-moyen-pur.ts) cas par cas, puis ce que la
   fenêtre Encaisser, les deux panneaux et la lecture de la santé en font.
   Numéros et montants inventés. Sortie ASCII : la console de Windows. */
import {
  FRAIS_KKIAPAY_CARTE_PCT, HORS_LIGNE, MOYEN_CARTE_KKIAPAY, PANNE_RETENUE_MS, PLAFOND_MTN_XOF, RAILS, RELECTURE_DE_LA_SANTE_MS, autresMoyens, echecSuivant, estUnePanne, etatDuPrestataire,
  fraisKkiapayDeCarteXof, heureDite, leChoixDuMoyen, ordreDuComptoir, type ContexteDuChoix, type SanteDesMoyens,
  PAS_CHEZ_MTN, RAISON_DU_MTN_NOTE, ficheDuRail, horsDuRail,
} from '../src/shared/choix-du-moyen-pur';
import { familleDuMoyen } from '../src/shared/caisses-des-caissiers-pur';
import { familleDeTrace } from '../src/shared/trace-du-moyen-pur';
import { familleDeTraceDuGeste } from '../src/shared/reference-mtn-pur';
import { readFileSync } from 'node:fs';

let ko = 0;
let n = 0;
const ascii = (v: unknown): string =>
  (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${ascii(obtenu)}`}`);
  if (!ok) console.log(`       attendu ${ascii(attendu)}`);
};
const sansCommentaires = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s+/g, ' ');

const MTN = '01 97 00 00 12';
const MOOV = '01 95 00 00 40';
const OK = { ouvert: true, repond: true };
const tous = (o: Partial<SanteDesMoyens> = {}): SanteDesMoyens => ({ mtn: OK, fedapay: OK, ...o });
/* KkiaPay FERMÉ par défaut (sa clé absente, comme l'écran le dit) : les épreuves d'avant
   jouent MTN, FedaPay, Tap & Go et MoMoPay ; celles de KkiaPay l'ouvrent (`chK`). */
const KKIA_FERME = { ouvert: false, pourquoi: 'la clé KkiaPay n’est pas posée au Trône' };
const ch = (o: Partial<ContexteDuChoix> = {}) => leChoixDuMoyen({ voie: 'mobile', telephone: MTN, montantXof: 25_000, sante: tous(), tapGoOuvert: true, kkiapay: KKIA_FERME, ...o });
const chK = (o: Partial<ContexteDuChoix> = {}) => ch({ kkiapay: { ouvert: true }, ...o });
const PANNE_MTN = { ouvert: true, repond: false, pourquoi: 'MTN ne répond pas depuis 14 h 02', depuis: '14 h 02' };
const FERME_MTN = { ouvert: false, repond: true, pourquoi: 'le règlement par MTN n’est pas encore ouvert (Finances › MTN MoMo)' };
const PANNE_FEDA = { ouvert: true, repond: false, pourquoi: 'FedaPay ne répond pas' };

/* ── L'ordre ──────────────────────────────────────────────────────────── */
/* LA FENÊTRE « Encaisser le rituel » EST RETIRÉE (Portes, V7, 15 décembre
   2026). L'option `sansFedaPay` de la vente devient LA règle : FedaPay et Tap
   & Go vivent sous « Autres » (D3), jamais dans la voie Mobile money. La
   règle d'avant le bloc (sans `bloc`) reste éprouvée telle qu'elle est
   désormais ; l'ordre de M02 vit dans le bloc « Le paiement » (plus bas). */
dit('l ordre : un numero MTN (ou aucun) commence par MTN ; Moov ou Celtiis par KkiaPay ; jamais FedaPay ni Tap & Go (V7) ; la carte par le TPE KkiaPay', [
  ['mtn', 'kkiapay', 'momopay'], ['mtn', 'kkiapay', 'momopay'], ['kkiapay', 'momopay'], ['tpeKkiapay', 'qrKkiapay', 'terminal'],
], [ordreDuComptoir('mobile', MTN), ordreDuComptoir('mobile', ''), ordreDuComptoir('mobile', MOOV), ordreDuComptoir('carte', MTN)]);
dit('MoMoPay et le terminal sont des secours ; MTN, FedaPay et Tap & Go se confirment seuls ; le TPE KkiaPay se pointe (le Trone ne lui parle pas)', [
  [true, true], [true, true, true, false],
], [[!!RAILS.momopay.secours, !!RAILS.terminal.secours], [RAILS.mtn.seConfirmeSeul, RAILS.fedapay.seConfirmeSeul, RAILS.tapgo.seConfirmeSeul, RAILS.tpeKkiapay.seConfirmeSeul]]);
dit('la carte par KkiaPay : son nom, et aucun prestataire a relire', ['Carte, par KkiaPay', undefined], [RAILS.tpeKkiapay.nom, RAILS.tpeKkiapay.prestataire]);

/* ── Le choix ─────────────────────────────────────────────────────────── */
const a = ch();
dit('tout repond, numero MTN : Payer par MTN, sans frais pour elle, et pas de panne', ['mtn', true, false, false],
  [a.rail, /^Son numéro est chez MTN/.test(a.pourquoi), !!a.panne, a.aLaMain]);
dit('les autres moyens a un toucher : MoMoPay (FedaPay et Tap & Go sous Autres, V7)', ['momopay'], autresMoyens(a));
const sansNumero = ch({ telephone: '' });
dit('sans numero sur sa fiche : MTN, et on dit de le taper', ['mtn', true], [sansNumero.rail, /tapez-le/.test(sansNumero.pourquoi)]);
const moov = ch({ telephone: MOOV });
dit('un numero Moov, KkiaPay ferme : rien d office (FedaPay vit sous Autres, V7), MoMoPay reste a un toucher', [null, true], [moov.rail, autresMoyens(moov).includes('momopay')]);
dit('un numero Moov, KkiaPay ouvert : KkiaPay, et le pourquoi dit de taper son numero dans sa fenetre', ['kkiapay', true], [chK({ telephone: MOOV }).rail, /pas chez MTN : KkiaPay s’ouvre ici, tapez son numéro/.test(chK({ telephone: MOOV }).pourquoi)]);
const ferme = ch({ sante: tous({ mtn: FERME_MTN }) });
dit('le reglement par MTN est ferme : MoMoPay en secours (FedaPay hors de la voie, V7), et ce n est PAS une panne (aucune ligne rouge)', ['momopay', false, true],
  [ferme.rail, !!ferme.panne, /^Payer par MTN n’est pas proposé : le règlement par MTN n’est pas encore ouvert/.test(ferme.pourquoi)]);
const panne = ch({ sante: tous({ mtn: PANNE_MTN }) });
dit('MTN ne repond pas : MoMoPay en secours, et la panne se dit en une ligne', ['momopay', 'MTN ne répond pas depuis 14 h 02. Le Trône le relit chaque minute et le reprend dès qu’il répond.'],
  [panne.rail, panne.panne]);
const deux = ch({ sante: tous({ mtn: PANNE_MTN, fedapay: PANNE_FEDA }) });
dit('MTN et FedaPay en panne : MoMoPay, en secours, qui ne se confirme pas seul (a pointer le soir)', ['momopay', true, false],
  [deux.rail, /MTN MoMoPay prend sa place\.$/.test(deux.pourquoi), RAILS.momopay.seConfirmeSeul]);
dit('... FedaPay hors de la voie (V7) : sa panne ne se dit plus au comptoir, seule celle de MTN', 'MTN ne répond pas depuis 14 h 02. Le Trône le relit chaque minute et le reprend dès qu’il répond.', deux.panne);
const HL = { ouvert: true, repond: false, pourquoi: 'le Trône est hors ligne' };
const horsLigne = ch({ sante: tous({ mtn: HL, fedapay: HL }) });
dit('hors ligne : MoMoPay, et une seule ligne qui dit le reseau, pas une panne des prestataires', ['momopay', 'Le Trône est hors ligne : les demandes MTN et FedaPay attendent le retour du réseau.'],
  [horsLigne.rail, horsLigne.panne]);
dit('... sans FedaPay dans la voie (V7), MoMoPay prend la place de MTN ferme ou muet', [true, true],
  [ch({ sante: tous({ mtn: PANNE_MTN }) }).rail === 'momopay', ch({ sante: tous({ mtn: FERME_MTN }) }).rail === 'momopay']);
const moovSeul = ch({ telephone: MOOV, sante: tous({ fedapay: PANNE_FEDA }) });
dit('un numero Moov, FedaPay en panne : pas de MoMoPay propose (MTN seulement), mais il reste a un toucher', [null, true, true],
  [moovSeul.rail, /son numéro n’est pas chez MTN/.test(moovSeul.pourquoi), autresMoyens(moovSeul).includes('momopay')]);
dit('Tap & Go, allume ou non, n est jamais dans la voie (sous Autres, D3, V7)', [false, false],
  [ch({ tapGoOuvert: false }).ordre.some((l) => l.rail === 'tapgo'), ch({ tapGoOuvert: true }).ordre.some((l) => l.rail === 'tapgo')]);
dit('au-dela de 2 000 000 F, la demande MTN ne se propose pas', ['momopay', 'au-delà de 2 000 000 F'],
  [ch({ montantXof: PLAFOND_MTN_XOF + 1 }).rail, ch({ montantXof: PLAFOND_MTN_XOF + 1 }).ordre[0].hors]);
dit('... a 2 000 000 F pile, si', 'mtn', ch({ montantXof: PLAFOND_MTN_XOF }).rail);
dit('plusieurs parts : MTN regle tout le reste en une fois, il passe la main', ['momopay', 'MTN règle tout le reste en une seule fois'],
  [ch({ plusieursParts: true }).rail, ch({ plusieursParts: true }).ordre[0].hors]);
dit('FedaPay deja pris par une autre part : ni FedaPay ni Tap & Go, MoMoPay', 'momopay', ch({ plusieursParts: true, fedapayPris: true }).rail);
/* V7 (15 décembre 2026) : FedaPay et Tap & Go ne sont plus dans aucune voie du comptoir ; leurs
   raisons de refus vivent encore dans `horsDuRail` (la règle pure), lues ici directement. */
const contexteNu = { voie: 'mobile' as const, montantXof: 25_000, sante: tous() };
dit('horsDuRail : FedaPay deja pris par une autre part, Tap & Go eteint, chacun sa raison ; Tap & Go allume, aucune', ['une autre part passe déjà par FedaPay', 'Tap & Go n’est pas ouvert', ''],
  [horsDuRail('fedapay', { ...contexteNu, tapGoOuvert: true, plusieursParts: true, fedapayPris: true } as ContexteDuChoix),
    horsDuRail('tapgo', { ...contexteNu, tapGoOuvert: false } as ContexteDuChoix),
    horsDuRail('tapgo', { ...contexteNu, tapGoOuvert: true } as ContexteDuChoix)]);
/* « ELLE L'A DÉJÀ ENVOYÉ » (2 décembre 2026, les Portes du paiement, L12) :
   le rail MoMoPay, proposé en secours ou touché à la main, demande la
   référence MTN ou un mot ; Payer par MTN (il se confirme seul) et le texte
   « MTN Collection » ne demandent rien. Le rail garde son code et son QR (D3). */
dit('le rail MoMoPay demande la reference MTN ou un mot, propose ou a la main ; Payer par MTN et le texte d un moyen, rien',
  ['momo', 'momo', 'momo', null, null, null, null],
  [familleDeTraceDuGeste({ rail: deux.rail }), familleDeTraceDuGeste({ rail: horsLigne.rail }), familleDeTraceDuGeste({ aLaMain: 'momopay', rail: 'momopay' }),
    familleDeTraceDuGeste({ rail: 'mtn', methode: 'MTN Collection' }), familleDeTraceDuGeste({ aLaMain: 'tapgo', rail: 'momopay' }),
    familleDeTraceDuGeste({ methode: 'MTN MoMo' }), familleDeTraceDuGeste({ rail: ch({}).rail })]);
/* La fenêtre garde son nom ; le bloc « Le paiement » le nomme par son geste (plus bas). */
dit('... le rail MoMoPay garde son nom, son code 909099 et reste a portee de main (D3 en attente)', ['MTN MoMoPay', 'code 909099', true],
  [RAILS.momopay.nom, RAILS.momopay.sous, autresMoyens(ch({})).includes('momopay')]);
dit('en devise : aucun moyen mobile (tous en francs)', [null, 3], [ch({ enDevise: true }).rail, ch({ enDevise: true }).ordre.filter((l) => l.hors).length]);

/* ── LE BLOC « LE PAIEMENT » DE LA VENTE (P6, M02, 3 décembre 2026) ────────
   L'ordre de M02, Payer par MTN grisé pour un numéro Moov ou Celtiis, « Elle
   l'a déjà envoyé » jamais proposé d'office et nommé par son geste (le bloc
   demande sa référence ou un mot). La fenêtre, au-dessus, garde sa règle. */
const bl = (o: Partial<ContexteDuChoix> = {}) => ch({ bloc: true, ...o });
const blK = (o: Partial<ContexteDuChoix> = {}) => chK({ bloc: true, ...o });
dit('le bloc, l ordre de M02 : MTN puis Elle l a deja envoye ; Moov par KkiaPay, MTN en dernier ; jamais FedaPay ni Tap & Go (V7) ; la carte par le TPE KkiaPay', [
  ['mtn', 'momopay', 'kkiapay'], ['mtn', 'momopay', 'kkiapay'], ['kkiapay', 'momopay', 'mtn'], ['tpeKkiapay', 'qrKkiapay', 'terminal'],
], [ordreDuComptoir('mobile', MTN, { bloc: true }), ordreDuComptoir('mobile', '', { bloc: true }), ordreDuComptoir('mobile', MOOV, { bloc: true }), ordreDuComptoir('carte', MTN, { bloc: true })]);
const blDeux = bl({ sante: tous({ mtn: PANNE_MTN, fedapay: PANNE_FEDA }) });
dit('le bloc, MTN et FedaPay en panne : rien d office, la phrase dit de toucher Elle l a deja envoye (1.2) ; seule la panne de MTN se dit (V7)', [null, true, true, true],
  [blDeux.rail, /si l’argent est déjà arrivé par MTN, touchez « Elle l’a déjà envoyé »/.test(blDeux.pourquoi), autresMoyens(blDeux).includes('momopay'), /^MTN ne répond pas depuis 14 h 02\. Le Trône/.test(blDeux.panne ?? '')]);
dit('le bloc, hors ligne ou FedaPay deja pris : rien d office ; tout repond : Payer par MTN', [null, null, 'mtn'],
  [bl({ sante: tous({ mtn: HL, fedapay: HL }) }).rail, bl({ plusieursParts: true, fedapayPris: true }).rail, bl().rail]);
const blMoov = blK({ telephone: MOOV });
dit('le bloc, un numero Moov : KkiaPay, et Payer par MTN grise avec sa raison, sans jamais dire de panne (M02)', ['kkiapay', { rail: 'mtn', hors: PAS_CHEZ_MTN, grise: true }, undefined, false],
  [blMoov.rail, blMoov.ordre.at(-1), blK({ telephone: MOOV, sante: tous({ mtn: PANNE_MTN }) }).panne, autresMoyens(blMoov).includes('mtn')]);
dit('... la fenetre, elle, ne grise rien pour un numero Moov : MTN n est pas dans son ordre', [false, 'kkiapay'],
  [chK({ telephone: MOOV }).ordre.some((l) => l.rail === 'mtn' || l.grise), chK({ telephone: MOOV }).rail]);
const blMain = bl({ railsDuServeur: false, aLaMain: 'momopay' });
dit('le bloc de la vente, Elle l a deja envoye touche : sa phrase, jamais comparee a une proposition', ['momopay', RAISON_DU_MTN_NOTE],
  [blMain.rail, blMain.pourquoi]);
dit('le bloc nomme MoMoPay par son geste, sans frais ni secours ; la fenetre garde MTN MoMoPay', [['Elle l’a déjà envoyé', 'l’argent est arrivé par MTN', 'aucun frais', false], ['MTN MoMoPay', 'code 909099']],
  [[ficheDuRail('momopay', { bloc: true }).nom, ficheDuRail('momopay', { bloc: true }).sous, ficheDuRail('momopay', { bloc: true }).frais, !!ficheDuRail('momopay', { bloc: true }).secours],
    [ficheDuRail('momopay').nom, ficheDuRail('momopay').sous]]);
dit('... dans le bloc, la phrase d un moyen a la place d un autre dit Elle l a deja envoye, jamais MTN MoMoPay', false,
  [bl({ aLaMain: 'momopay' }), bl({ sante: tous({ mtn: PANNE_MTN }), kkiapay: { ouvert: true } })].some((x) => /MTN MoMoPay/.test(x.pourquoi)));
/* Tap & Go n'est plus dans la voie (V7) : la main touche MoMoPay. */
const main = ch({ aLaMain: 'momopay' });
dit('la caissiere touche MoMoPay : il est pris, et on dit ce que le Trone proposait', ['momopay', true, 'Choisi à la main. Le Trône proposait Payer par MTN.'],
  [main.rail, main.aLaMain, main.pourquoi]);
const mainEnPanne = ch({ aLaMain: 'fedapay', sante: tous({ fedapay: PANNE_FEDA }) });
dit('un moyen touche a la main qui tombe en panne : la regle reprend la main', ['mtn', false], [mainEnPanne.rail, mainEnPanne.aLaMain]);
dit('toucher le moyen deja propose n est pas « a la main »', false, ch({ aLaMain: 'mtn' }).aLaMain);
const carte = leChoixDuMoyen({ voie: 'carte', montantXof: 25_000, sante: tous(), tapGoOuvert: true });
const carteSans = leChoixDuMoyen({ voie: 'carte', montantXof: 25_000, sante: tous({ fedapay: { ouvert: false, repond: true, pourquoi: 'FedaPay n’est pas allumé (Paramètres › FedaPay)' } }), tapGoOuvert: true });
const carteHorsLigne = leChoixDuMoyen({ voie: 'carte', montantXof: 25_000, sante: tous({ mtn: { ouvert: true, repond: false, pourquoi: HORS_LIGNE }, fedapay: { ouvert: true, repond: false, pourquoi: HORS_LIGNE } }), tapGoOuvert: true });
const carteEnDevise = leChoixDuMoyen({ voie: 'carte', montantXof: 25_000, sante: tous(), tapGoOuvert: true, enDevise: true });
dit('la carte : le TPE KkiaPay, que FedaPay eteint, le reseau coupe ni une panne ne touchent ; sans ligne de panne', ['tpeKkiapay', 'tpeKkiapay', 'tpeKkiapay', false, false],
  [carte.rail, carteSans.rail, carteHorsLigne.rail, !!carteSans.panne, !!carteHorsLigne.panne]);
dit('... en devise, le terminal de la banque (le TPE KkiaPay ne prend que des francs)', ['terminal', 'le TPE KkiaPay ne prend que des francs'],
  [carteEnDevise.rail, carteEnDevise.ordre.find((l) => l.rail === 'tpeKkiapay')?.hors]);
dit('... le QR de son rendez-vous et le terminal de la banque restent a un toucher', ['qrKkiapay', 'terminal'], autresMoyens(carte));
dit('... KkiaPay ferme (sa cle absente, hors ligne) : le QR ne se propose pas, le terminal reste',
  [['terminal'], 'la clé KkiaPay n’est pas posée au Trône'],
  [autresMoyens(leChoixDuMoyen({ voie: 'carte', montantXof: 25_000, sante: tous(), tapGoOuvert: true, kkiapay: KKIA_FERME })),
    leChoixDuMoyen({ voie: 'carte', montantXof: 25_000, sante: tous(), tapGoOuvert: true, kkiapay: KKIA_FERME }).ordre.find((l) => l.rail === 'qrKkiapay')?.hors]);

/* ── KkiaPay pour MTN, Moov et Celtiis (22 novembre 2026) ─────────────── */
dit('KkiaPay ouvert : un numero MTN, Payer par MTN d abord ; Moov, KkiaPay d abord ; MTN ferme, KkiaPay prend sa place avant FedaPay',
  ['mtn', 'kkiapay', 'kkiapay', false], [chK().rail, chK({ telephone: MOOV }).rail, chK({ sante: tous({ mtn: FERME_MTN }) }).rail, !!chK({ sante: tous({ mtn: FERME_MTN }) }).panne]);
dit('... KkiaPay se confirme seul, comme le QR ; ni l un ni l autre n est un prestataire relu en base',
  [true, true, undefined, undefined, 'mobile', 'carte'],
  [RAILS.kkiapay.seConfirmeSeul, RAILS.qrKkiapay.seConfirmeSeul, RAILS.kkiapay.prestataire, RAILS.qrKkiapay.prestataire, RAILS.kkiapay.voie, RAILS.qrKkiapay.voie]);
dit('... plusieurs parts, en devise, sa cle absente : KkiaPay ne se propose pas, et dit pourquoi (FedaPay sous Autres, V7)',
  [[null, 'KkiaPay règle tout le reste en une seule fois'], 'KkiaPay ne prend que des francs', [null, 'la clé KkiaPay n’est pas posée au Trône']],
  [[chK({ telephone: MOOV, plusieursParts: true }).rail, chK({ telephone: MOOV, plusieursParts: true }).ordre[0].hors],
    chK({ telephone: MOOV, enDevise: true }).ordre[0].hors, [ch({ telephone: MOOV }).rail, ch({ telephone: MOOV }).ordre[0].hors]]);
dit('... une panne vue sur KkiaPay se dit dans son pourquoi (FedaPay sous Autres, V7)', [null, 'KkiaPay ne répond pas depuis 14 h 02'],
  ((x) => [x.rail, x.ordre[0].hors])(chK({ telephone: MOOV, kkiapay: { ouvert: false, pourquoi: 'KkiaPay ne répond pas depuis 14 h 02' } })));
dit('les frais de KkiaPay sur une carte : 2,3 % au franc superieur, comme sur son recu (64 480 F : 1 484 F)', [1484, 1426, 0, 2.3],
  [fraisKkiapayDeCarteXof(64_480), fraisKkiapayDeCarteXof(62_000), fraisKkiapayDeCarteXof(0), FRAIS_KKIAPAY_CARTE_PCT]);
dit('le moyen ecrit sur la piece : « Carte · KkiaPay », range chez KkiaPay (sa caisse), avec la trace du TPE (sa reference KkiaPay, 22 novembre 2026)', ['Carte · KkiaPay', 'kkiapay', 'kkiapay'],
  [MOYEN_CARTE_KKIAPAY, familleDuMoyen(MOYEN_CARTE_KKIAPAY), familleDeTrace(MOYEN_CARTE_KKIAPAY)]);
dit('une panne de MTN ne se dit pas sur la tuile Carte (MTN n y est pas)', false,
  !!leChoixDuMoyen({ voie: 'carte', montantXof: 1000, sante: tous({ mtn: PANNE_MTN }), tapGoOuvert: true }).panne);

/* ── Ce que le Trône sait d'un prestataire ────────────────────────────── */
const T = Date.UTC(2026, 10, 12, 13, 2);
const etat = (p: 'mtn' | 'fedapay', o: Partial<Parameters<typeof etatDuPrestataire>[1]> = {}) =>
  etatDuPrestataire(p, { enLigne: true, allume: true, maintenantMs: T, ...o });
dit('l heure de Cotonou : 13 h 02 UTC se dit 14 h 02 ; 23 h 30 UTC, 0 h 30', ['14 h 02', '0 h 30'], [heureDite(T), heureDite(Date.UTC(2026, 10, 12, 23, 30))]);
dit('jamais lu : on fait confiance (la demande dira le reste)', { ouvert: true, repond: true }, etat('mtn'));
dit('hors ligne : rien ne repond', { ouvert: true, repond: false, pourquoi: 'le Trône est hors ligne' }, etat('mtn', { enLigne: false }));
dit('la fonction muette : ne repond pas', [false, 'MTN ne répond pas'], [etat('mtn', { lecture: null }).repond, etat('mtn', { lecture: null }).pourquoi]);
dit('MTN sans ses cles, ou ferme par la direction : pas ouvert, mais pas en panne', [[false, true], [false, true]], [
  [etat('mtn', { lecture: { pret: false, ouvert: true, le: T } }).ouvert, etat('mtn', { lecture: { pret: false, ouvert: true, le: T } }).repond],
  [etat('mtn', { lecture: { pret: true, ouvert: false, le: T } }).ouvert, etat('mtn', { lecture: { pret: true, ouvert: false, le: T } }).repond]]);
dit('FedaPay eteint dans Parametres, ou sans cle : pas ouvert', [false, false],
  [etat('fedapay', { allume: false }).ouvert, etat('fedapay', { lecture: { pret: false, le: T } }).ouvert]);
dit('une demande echouee il y a neuf minutes : en panne depuis son heure ; il y a onze, oubliee', [[false, '14 h 02'], true], [
  [etat('mtn', { echec: { depuis: T, le: T }, maintenantMs: T + 9 * 60_000 }).repond, etat('mtn', { echec: { depuis: T, le: T }, maintenantMs: T + 9 * 60_000 }).depuis],
  etat('mtn', { echec: { depuis: T, le: T }, maintenantMs: T + 11 * 60_000 }).repond]);
dit('une panne qui dure garde son « depuis » ; une nouvelle, apres dix minutes, en prend un neuf', [T, T + 20 * 60_000],
  [echecSuivant({ depuis: T, le: T + 5 * 60_000 }, T + 8 * 60_000).depuis, echecSuivant({ depuis: T, le: T }, T + 20 * 60_000).depuis]);
dit('la panne se retient dix minutes ; la sante se relit chaque minute', [600_000, 60_000], [PANNE_RETENUE_MS, RELECTURE_DE_LA_SANTE_MS]);
dit('une panne : 5xx ou injoignable ; pas un refus (4xx), pas une coupure du poste', [true, true, true, false, false, false], [
  estUnePanne({ status: 502 }), estUnePanne({ status: 0 }), estUnePanne({ code: 'indisponible' }),
  estUnePanne({ status: 400 }), estUnePanne({ status: 409 }), estUnePanne({ status: 503, horsLigne: true })]);

/* ── La vente, la seule qui encaisse (la fenêtre est retirée, Portes V7) ── */
/* Les tuiles vivent dans la règle commune depuis le 3 décembre 2026 (P6) ; la
   fenêtre « Encaisser le rituel » et ses tuiles par part (la bascule, les parts
   engagées, la ligne du moyen) sont parties avec elle (V7, 15 décembre 2026). */
const enc = sansCommentaires('src/apps/trone/routes/vente/Caisse.tsx') + sansCommentaires('src/shared/le-paiement-pur.ts');
const fenetre = sansCommentaires('src/apps/trone/routes/clients/actions.tsx');
dit('six tuiles : Especes, Mobile money, Carte, Cheque, Avoir, Autres ; plus de Payer par MTN, MoMoPay, KkiaPay ni FedaPay en tuile', [true, false, false, false, false],
  [enc.includes("const TUILES_VUES: { id: TuileVue; nom: string; sous: string }[] = [ { id: 'especes', nom: 'Espèces', sous: 'au comptoir' }, { id: 'mobile', nom: 'Mobile money', sous: 'le Trône choisit' }, { id: 'carte', nom: 'Carte', sous: 'TPE KkiaPay' }, { id: 'cheque', nom: 'Chèque', sous: 'à déposer' }, { id: 'avoir', nom: 'Avoir', sous: 'crédit du compte' }, { id: 'autre', nom: 'Autres', sous: 'les autres moyens' }, ];"),
    /nom: 'Payer par MTN'/.test(enc), /nom: 'MTN MoMoPay'/.test(enc), /nom: 'KkiaPay'/.test(enc), /\{ id: '\w+', nom: 'FedaPay'/.test(enc)]);
dit('la vente tire ses moyens de la regle du bloc ; la fenetre ne choisit plus rien', [true, false],
  [enc.includes('const choixDeLaVente = (voie: Voie, aLaMain?: Rail) => leChoixDuMoyen({') && enc.includes('railsDuServeur, bloc: true,'), /leChoixDuMoyen\(/.test(fenetre)]);
const KK = sansCommentaires('src/apps/trone/routes/clients/KkiapayAuTrone.tsx');
dit('la vente : KkiaPay sur le Trone et le QR de son rendez-vous passent par leur panneau, et ne s encaissent pas d un bouton', [true, true],
  [enc.includes('<PayerParKkiapayAuTrone') && enc.includes('<QrDuReglementEnLigne'), enc.includes('if (verrou || (optionServeur && !mndPay)) return;')]);
dit('les panneaux KkiaPay passent par le lien Regler : le jeton pose, la page lue, le paiement rendu au serveur ; jamais d argent ecrit par le Trone', [true, true, true, false, false],
  [KK.includes('const jeton = poseLeLienDeReglement(rdvId);'), KK.includes('const r = await lisLeLien(jeton);'),
    /* 1er décembre 2026 (A6) : le merci du comptoir et le reste lu voyagent avec la transaction. */
    /const r = await regleLeLien\(prep\.jeton, transactionId[,)]/.test(KK), /invoicesStore|setInvoices|paymentsStore|\.payments\s*=/.test(KK), /appointmentsStore\.set/.test(KK)]);
dit('... une fenetre KkiaPay remplacee ne touche plus l ecran ; le QR se voit regle sur la piece, ou relu au serveur', [true, true, true],
  [KK.includes('const encore = () => vivant.current && tour.current === n;'), KK.includes("if (etat.k === 'qr' && lu.etat === 'reglee' && regleEnLigne === null) setRegleEnLigne(lu.recuXof);"),
    KK.includes("if (vivant.current && r.page?.etat === 'reglee') setRegleEnLigne(r.page.recuXof);")]);
dit('la fenetre et ses tuiles par part sont parties : ni bascule, ni part engagee, ni FedaPay dans la voie (V7)', [false, false, false],
  [fenetre.includes('function PayAppointmentModal'), fenetre.includes('MOYENS_FEDAPAY_MOBILE'), fenetre.includes('moyenFedaPayDuRail')]);
dit('les panneaux de la vente disent au Trone : panne, reussite, MTN ferme ; une demande en vol retient la vente', [true, true, true, true, true],
  [enc.includes("onPanne={() => signaleUnePanne('mtn')}"), enc.includes('onFerme={signaleMtnFerme}'), enc.includes("onPanne={() => signaleUnePanne('fedapay')}"),
    enc.includes('onOccupe={setDemandeEnVol}'), enc.includes("onReussite={() => signaleUneReussite('mtn')}")]);
dit('le panneau FedaPay de la vente s ouvre sur MTN ou Tap & Go touche sous Autres ; plus de carte par FedaPay (21 novembre 2026)', [true, false, false],
  [enc.includes("moyenDeDepart={tapGoChoisi ? 'tapgo' : 'mtn'}"), enc.includes('MOYENS_FEDAPAY_CARTE'), sansCommentaires('src/apps/trone/routes/vente/MndPay.tsx').includes("{ id: 'carte', nom: 'Carte', sous: 'QR au comptoir' }")]);
dit('la part Carte par KkiaPay : sa tuile, son moyen ; les frais au terminal seulement', [true, true, true],
  [enc.includes("r === 'tpeKkiapay' ? 'carteKkiapay'"), enc.includes("case 'carteKkiapay': return MOYEN_CARTE_KKIAPAY;"),
    enc.includes("const fraisDeLaPart = optionDuPay === 'terminal' && !fxOnEff")]);
dit('une capture lue (argent deja arrive par MTN) : Mobile money, MoMoPay touche a la main', true,
  enc.includes("const mtn = l.moyen === 'mtn' ? { voie: 'mobile' as const, aLaMain: 'momopay' as const } : {};"));
dit('en devise, pas de Mobile money', true, enc.includes("return TUILES_VUES.filter((t) => (t.id !== 'mobile' || !o.enDevise)"));

/* ── Les panneaux et la santé ─────────────────────────────────────────── */
const feda = sansCommentaires('src/apps/trone/routes/vente/MndPay.tsx');
dit('FedaPay : une panne se signale, une demande passee aussi ; le moyen suit la regle tant que rien n est demande', [true, true, true],
  [feda.includes('if (r.panne) p.onPanne?.();'), feda.includes('p.onReussite?.();'), feda.includes('if (p.moyenDeDepart && !demandeId) setMoyen(p.moyenDeDepart);')]);
const client = sansCommentaires('src/shared/mnd-pay.ts');
dit('FedaPay : une erreur 5xx ou une fonction injoignable est une panne, un refus non', [true, true],
  [client.includes("if (nom === 'FunctionsFetchError' || nom === 'FunctionsRelayError') return typeof navigator === 'undefined' || navigator.onLine !== false;"),
    client.includes('...(estUnePanneDeFedaPay(error) ? { panne: true } : {})')]);
const mtn = sansCommentaires('src/apps/trone/routes/clients/PayerParMtnAuTrone.tsx');
dit('MTN : indisponible ou muet est une panne, ferme se dit ferme ; une demande partie retient la part', [true, true, true, true],
  [mtn.includes("const PANNES_MTN = new Set(['indisponible', SANS_SERVEUR]);"), mtn.includes('if (PANNES_MTN.has(code)) onPanne?.();'), mtn.includes("if (code === 'fermee') onFerme?.();"),
    /* L07 (2 et 3 décembre 2026) : un MTN « à rapprocher », ou reçu et pas encore posé (« à poser »), retient aussi la part.
       Contre-relecture V2 (10 décembre 2026) : le DÉLAI ne retient plus (rien n'a bougé, il a « Relire » et « Fermer »). */
    mtn.includes("const occupeLa = etat.k === 'piece' || etat.k === 'envoi' || etat.k === 'attente' || etat.k === 'a-poser' || etat.k === 'recu' || etat.k === 'a-rapprocher';")]);
const sante = sansCommentaires('src/apps/trone/routes/clients/sante-des-moyens.ts');
dit('la sante : les deux fonctions relues sans argent (GET), chaque minute, ecran visible, une lecture a la fois', [true, true, true, true],
  [sante.includes("supabase.functions.invoke(nom, { method: 'GET' })"), sante.includes("if (document.visibilityState === 'visible') void relisLaSante(); }, RELECTURE_DE_LA_SANTE_MS);"),
    sante.includes('if (enCours) return enCours;'), sante.includes("const mtn: LectureDuPrestataire = m ? { pret: m.pret === true, ouvert: m.ouverte === true, le } : null;")]);
/* Vague C (17 décembre 2026) : la vente lit cette santé, relue tant qu'elle est ouverte et en ligne ; plus de « tout répond » en dur. */
dit('[vague C] la vente choisit avec cette sante : relue tant que la vente est ouverte et en ligne, FedaPay allume ou non ; rien d ecrit en dur', [true, true, false],
  [enc.includes("const santeDesMoyens = useLaSanteDesMoyens(vue === 'vente' && enLigne, mndOn);"),
    enc.includes('montantXof: resteApresParts, sante: santeDesMoyens,'), enc.includes('sante: { mtn: { ouvert: true, repond: true }, fedapay: { ouvert: true, repond: true } }')]);

console.log(`\n${n - ko}/${n} epreuves : le choix du moyen.`);
if (ko) console.log(`${ko} ECHEC(S).`);
