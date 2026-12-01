/* LE DEVIS ÉCRIT PAR L'ASSISTANT, ÉPROUVÉ — `node scripts/verifie-le-devis-par-description.mjs`.

   13 novembre 2026 : on décrit la situation d'une cliente, Claude choisit des
   prestations du catalogue, la Maison calcule. La règle qui tient tout :
   CLAUDE NE DIT JAMAIS UN PRIX. Ce banc éprouve le module pur
   (src/shared/devis-par-description-pur.ts) et la porte (ia-maison) qui lui
   ouvre le chantier « devis ». Tout est inventé : des prix d'exemple, aucune
   cliente. Sortie ASCII : la console de Windows. */
import {
  CHANTIER_DU_DEVIS, USAGE_DU_DEVIS, SCHEMA_DU_DEVIS, LIGNES_MAX, QUANTITE_MAX,
  consigneDuDevis, descriptionPourClaude, devisDepuisLaLecture, lectureDuDevis, prestationsProposables, seCompteAuLock,
  estUneCreationAuLock, suitLaTete, calibresDits, estUnDefaisage, estUneReparation, netDeLaLigneDuDevis,
  type JugeDesGestes, type PrestationDuCatalogue,
} from '../src/shared/devis-par-description-pur';
import { ligneNetXof } from '../src/shared/finance-pur';
import { CHANTIERS_IA, DEPARTEMENTS_PAR_CHANTIER, peutDemander, saitLeDevisParDescription } from '../src/shared/ia-maison-pur';
import { MODEL_BANDS_SEED, bandForService, personalPriceXof, pricingOf, prixDansPanier, remiseGestePct, remiseGesteXof, servesBand } from '../src/shared/pricing';
import { CATALOG_V6 } from '../src/shared/catalog-v6';
import { defaitLaCouronne, type Service } from '../src/shared/catalog';
import { readFileSync } from 'node:fs';

let n = 0;
const ascii = (v: unknown): string =>
  (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) process.exitCode = 1;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${ascii(obtenu)}`}`);
  if (!ok) console.log(`       attendu ${ascii(attendu)}`);
};
const lf = (s: string) => s.replace(/\r\n/g, '\n');

/* Un catalogue d'exemple : une consultation, un défaisage, une réparation, une création au lock, un essai, une archivée. */
const CAT: PrestationDuCatalogue[] = [
  { id: 'consult', name: 'Consultation', priceXof: 10000, categoryId: 'koko' },
  /* Rangés dans leurs vraies familles : GBÀTÀ™ (le défaisage, en base) et FÍNFÍN™ (la réparation). */
  { id: 'defais', name: 'Defaisage', priceXof: 80000, categoryId: 'cat-defaisage' },
  { id: 'repare', name: 'Reparation', priceXof: 80000, categoryId: 'atl-iv-finfin', prixParLongueur: { court: 80000, 'mi-long': 90000, long: 120000 } },
  /* Liée à son calibre comme dans le catalogue en base (`bandIds`) : c'est ce qui en fait une création. */
  { id: 'cree-medium', name: 'Creation Medium', priceXof: 0, categoryId: 'vekpe', tarifMode: 'lock', bandIds: ['cal-medium'], tarifLockParLongueur: { court: 1100, 'mi-long': 1300, long: 1500 } },
  { id: 'essai', name: 'Essai de paiement · 100 F', priceXof: 100, categoryId: '8p8i2vwmx3' },
  { id: 'vieille', name: 'Ancienne prestation', priceXof: 5000, categoryId: 'koko', archived: true },
  { id: 'sur-devis', name: 'Sur mesure', priceXof: 0, categoryId: 'sup', priceMode: 'devis' },
];

/* Le juge des prix, injecté : un prix fixe, ou locks x tarif de la longueur, ou le prix par longueur. */
const prixDe = (sv: PrestationDuCatalogue, o: { locks: number | undefined; longueur: string }): number => {
  if (seCompteAuLock(sv)) {
    const t = sv.tarifLockParLongueur?.[(o.longueur || 'court') as 'court'] ?? 0;
    return (o.locks ?? 0) * t;
  }
  const l = o.longueur ? sv.prixParLongueur?.[o.longueur as 'court'] : undefined;
  return l ?? sv.priceXof;
};
const plafondEquipe = (b: number) => Math.floor(b * 49 / 100);
const plafondDirection = () => Number.POSITIVE_INFINITY;

/* ── ① CE QU'ON PROPOSE ───────────────────────────────────────────────── */
dit('les archivees et les essais de la Maison ne se proposent jamais', ['consult', 'defais', 'repare', 'cree-medium', 'sur-devis'], prestationsProposables(CAT).map((s) => s.id));
dit('seule une creation se compte au lock', [false, true], [seCompteAuLock(CAT[0]), seCompteAuLock(CAT[3])]);
const consigne = consigneDuDevis({ services: CAT, aujourdhui: '2026-11-13' });
dit('la consigne liste le catalogue propre : ni archivee, ni essai', [true, false, false], [consigne.includes('defais | Defaisage'), consigne.includes('vieille'), consigne.includes('essai |')]);
dit('la consigne interdit les prix a Claude', true, /Jamais un nom invent/.test(consigne) && /jamais un prix/.test(consigne));
dit('la consigne dit le jour', true, consigne.includes('2026-11-13'));

/* ── ② LA LECTURE, REVALIDÉE ──────────────────────────────────────────── */
dit('une reponse qui n\'est pas un objet est refusee', [null, null, null], [lectureDuDevis(null, CAT), lectureDuDevis('texte', CAT), lectureDuDevis({ lignes: 3 }, CAT)]);
const lu = lectureDuDevis({
  lignes: [
    { serviceId: 'consult', quantite: 1, locks: 0, raison: 'locks nees ailleurs' },
    { serviceId: 'inventee', quantite: 1, locks: 0, raison: 'x' },
    { serviceId: 'vieille', quantite: 1, locks: 0, raison: 'archivee' },
    { serviceId: 'cree-medium', quantite: 99, locks: 100, raison: 'recreer' },
    { serviceId: 'defais', quantite: 1, locks: 55, raison: 'les locks ne comptent pas ici' },
  ],
  locksDeLaTete: 295, longueur: 'cheval', totalVoulu: 160000, reserves: ['  a preciser  ', 3],
}, CAT)!;
dit('un identifiant hors catalogue ou archive est ecarte et dit', 2, lu.ecartees.length);
dit('les lignes gardees', ['consult', 'cree-medium', 'defais'], lu.lignes.map((l) => l.serviceId));
dit('la quantite est bornee', QUANTITE_MAX, lu.lignes[1].quantite);
dit('les locks ne comptent que pour une prestation au lock', [0, 100, 0], lu.lignes.map((l) => l.locks));
dit('une longueur inconnue devient vide', '', lu.longueur);
dit('les reserves sont nettoyees', ['a preciser'], lu.reserves);
const trop = lectureDuDevis({ lignes: Array.from({ length: LIGNES_MAX + 3 }, () => ({ serviceId: 'consult', quantite: 1, locks: 0, raison: '' })), locksDeLaTete: 0, longueur: '', totalVoulu: 0, reserves: [] }, CAT)!;
dit('au-dela de douze lignes, on ecarte', [LIGNES_MAX, 3], [trop.lignes.length, trop.ecartees.length]);

/* ── ③ LE DEVIS CHIFFRÉ PAR LA MAISON ─────────────────────────────────── */
const lecture = (over: Record<string, unknown>) => lectureDuDevis({
  lignes: [
    { serviceId: 'consult', quantite: 1, locks: 0, raison: 'a' },
    { serviceId: 'defais', quantite: 1, locks: 0, raison: 'b' },
    { serviceId: 'cree-medium', quantite: 1, locks: 100, raison: 'c' },
  ],
  locksDeLaTete: 295, longueur: 'court', totalVoulu: 0, reserves: [], ...over,
}, CAT)!;
/* La somme se dit par la Maison (ici en euros, pour voir que le « F » en dur a disparu). */
const somme = (xof: number) => `${xof} EUR-banc`;
const sansVoulu = devisDepuisLaLecture(lecture({}), { services: CAT, prixDe, plafondDeRemiseXof: plafondDirection, somme });
dit('les prix viennent du catalogue, jamais de Claude (100 locks x 1100)', [10000, 80000, 110000], sansVoulu.lignes.map((l) => l.unitXof));
dit('sans total voulu : ni remise, ni ecart', [200000, 0, 200000], [sansVoulu.brutXof, sansVoulu.remiseXof, sansVoulu.totalXof]);
const voulu = devisDepuisLaLecture(lecture({ totalVoulu: 160000 }), { services: CAT, prixDe, plafondDeRemiseXof: plafondDirection, somme });
dit('le devis s\'arrete au total voulu : la remise est la difference', [200000, 40000, 160000], [voulu.brutXof, voulu.remiseXof, voulu.totalXof]);
const plafonne = devisDepuisLaLecture(lecture({ totalVoulu: 60000 }), { services: CAT, prixDe, plafondDeRemiseXof: plafondEquipe, somme });
dit('l\'equipe est plafonnee a 49 % : la remise s\'arrete, et on le dit', [98000, 102000, true], [plafonne.remiseXof, plafonne.totalXof, plafonne.avertissements.some((a) => /plafonn/.test(a))]);
const direction = devisDepuisLaLecture(lecture({ totalVoulu: 60000 }), { services: CAT, prixDe, plafondDeRemiseXof: plafondDirection, somme });
dit('la remise plafonnee se dit dans la devise de la branche, jamais en « F » ecrit en dur', [true, false],
  [plafonne.avertissements.some((a) => a.includes('140000 EUR-banc') && a.includes('98000 EUR-banc')), plafonne.avertissements.some((a) => /\d F/.test(a))]);
dit('la direction va au-dela', [140000, 60000], [direction.remiseXof, direction.totalXof]);
const majore = devisDepuisLaLecture(lecture({ totalVoulu: 500000 }), { services: CAT, prixDe, plafondDeRemiseXof: plafondDirection, somme });
dit('un total voulu plus haut que la somme ne majore rien', [0, 200000, true], [majore.remiseXof, majore.totalXof, majore.avertissements.some((a) => /major/.test(a))]);
const sansLocks = devisDepuisLaLecture(lecture({ lignes: [{ serviceId: 'cree-medium', quantite: 1, locks: 0, raison: 'c' }] }), { services: CAT, prixDe, plafondDeRemiseXof: plafondDirection, somme });
dit('le total voulu trop haut se dit aussi dans la devise de la branche', true, majore.avertissements.some((a) => a.includes('500000 EUR-banc') && a.includes('200000 EUR-banc')));
dit('une creation sans nombre de locks se dit et ne vaut rien', [0, true], [sansLocks.lignes[0].unitXof, sansLocks.avertissements.some((a) => /nombre de locks/.test(a))]);
const longueurMuette = devisDepuisLaLecture(lecture({ longueur: '', lignes: [{ serviceId: 'repare', quantite: 1, locks: 0, raison: 'r' }] }), { services: CAT, prixDe, plafondDeRemiseXof: plafondDirection, somme });
dit('sans longueur, les prix par longueur sont ceux du court, et on le dit', [80000, true], [longueurMuette.lignes[0].unitXof, longueurMuette.avertissements.some((a) => /longueur/.test(a))]);
const surDevis = devisDepuisLaLecture(lecture({ lignes: [{ serviceId: 'sur-devis', quantite: 1, locks: 0, raison: 's' }] }), { services: CAT, prixDe, plafondDeRemiseXof: plafondDirection, somme });
dit('une prestation sur devis se dit : son prix est a ecrire', true, surDevis.avertissements.some((a) => /sur devis/.test(a)));
const vide = devisDepuisLaLecture(lecture({ lignes: [] }), { services: CAT, prixDe, plafondDeRemiseXof: plafondDirection, somme });
dit('sans prestation, on le dit et rien n\'est invente', [0, true], [vide.lignes.length, vide.avertissements.some((a) => /Aucune prestation/.test(a))]);
dit('la description trop courte ne part pas, la longue est bornee', [null, 4000], [descriptionPourClaude('court'), descriptionPourClaude('x'.repeat(9000))!.length]);

/* ── ⑤ LA REVUE DU 17 NOVEMBRE 2026 ───────────────────────────────────────
   Quatre points : un soin au lock n'est pas une création (2), les calibres
   viennent du barème (10), le juge ne retombe plus en silence sur la fiche (11),
   le total voulu se dit dans la devise de la branche (12). Le juge des prix est
   ici LE VRAI (`personalPriceXof`), sur le catalogue de départ et le barème de
   la Maison : c'est lui que l'écran injecte. */
const BAREME = MODEL_BANDS_SEED;
const leJuge = (locks: number | undefined, longueur: string) => pricingOf({ priceCoef: 1, lockCount: locks, longueur: (longueur || undefined) as never } as never, BAREME);
const vraiPrixDe = (sv: PrestationDuCatalogue, o: { locks: number | undefined; longueur: string }) => personalPriceXof(sv as Service, leJuge(o.locks, o.longueur), CATALOG_V6);
const vraiHorsCalibre = (sv: PrestationDuCatalogue, locks: number) => !servesBand(sv as Service, bandForService(sv as Service, leJuge(locks, '')));
const sinsin = CATALOG_V6.find((s) => /^SÍNSIN™ Essentiel/.test(s.name))!;
const vekpeMicro = CATALOG_V6.find((s) => /^VÈKPÈ™ Micro/.test(s.name))!;
const vekpeNano = CATALOG_V6.find((s) => /^VÈKPÈ™ Nano/.test(s.name))!;

/* (2) Un soin compté au lock qui sert tous les calibres n'est pas une création. */
dit('(2) le SINSIN Essentiel de depart se compte au lock, sur la tete : pas une creation', [true, false, true],
  [seCompteAuLock(sinsin), estUneCreationAuLock(sinsin), suitLaTete(sinsin)]);
dit('(2) une creation est liee a son calibre : bandIds (la base), bandId, ou un plancher unique', [true, true, true, true, false],
  [estUneCreationAuLock(vekpeMicro), estUneCreationAuLock(CAT[3]),
    estUneCreationAuLock({ id: 'b', name: 'b', priceXof: 0, categoryId: 'v', tarifMode: 'lock', bandId: 'cal-mini' }),
    estUneCreationAuLock({ id: 'p', name: 'p', priceXof: 0, categoryId: 'v', ratePerLock: 1100, priceFloors: { 'cal-nano': 400000 } }),
    estUneCreationAuLock({ id: 's', name: 's', priceXof: 0, categoryId: 'v', ratePerLock: 100, priceFloors: { 'cal-mini': 1, 'cal-micro': 2 } })]);
dit('(2) la base : SINSIN Essentiel en mode calibre, six planchers, suit la tete', true,
  suitLaTete({ id: 'e', name: 'e', priceXof: 20000, categoryId: 'g', tarifMode: 'calibre', priceFloors: { 'cal-jumbo': 1, 'cal-medium': 2, 'cal-mini': 3 } }));
const luSinsin = lectureDuDevis({ lignes: [{ serviceId: sinsin.id, quantite: 1, locks: 77, raison: 'resserrage' }], locksDeLaTete: 295, longueur: '', totalVoulu: 0, reserves: [] }, CATALOG_V6)!;
dit('(2) un soin au lock ne garde pas de locks sur sa ligne', 0, luSinsin.lignes[0].locks);
const resserrage = devisDepuisLaLecture(luSinsin, { services: CATALOG_V6, prixDe: vraiPrixDe, plafondDeRemiseXof: plafondDirection, somme });
dit('(2) « elle a 295 locks, resserrage » : le prix de la tete (295 x 100 F, au-dessus du plancher Micro), pas la base', vraiPrixDe(sinsin, { locks: 295, longueur: '' }), resserrage.lignes[0].unitXof);
dit('(2) ... qui n est pas le prix de base du catalogue', true, resserrage.lignes[0].unitXof !== vraiPrixDe(sinsin, { locks: undefined, longueur: '' }));
dit('(2) ... et aucun avertissement de locks manquants', [], resserrage.avertissements.filter((a) => /locks/.test(a)));
const sinsinMuet = devisDepuisLaLecture({ ...luSinsin, locksDeLaTete: 0 }, { services: CATALOG_V6, prixDe: vraiPrixDe, plafondDeRemiseXof: plafondDirection, somme });
dit('(2) sans la tete ni fiche : le prix du catalogue, et on le dit', [vraiPrixDe(sinsin, { locks: undefined, longueur: '' }), true],
  [sinsinMuet.lignes[0].unitXof, sinsinMuet.avertissements.some((a) => /sur la t.te de la cliente/.test(a))]);

/* (10) Les calibres dits à Claude viennent du barème. */
dit('(10) les calibres se disent depuis le bareme de la Maison', 'Jumbo jusqu’à 80, Medium 81 à 150, Mini 151 à 250, Micro 251 à 350, Nano 351 à 450, Pico 451 à 550, Galaxy au-delà de 550', calibresDits(BAREME));
dit('(10) ... dans l ordre des bornes, quel que soit l ordre du reglage', calibresDits(BAREME), calibresDits([...BAREME].reverse()));
const consigneBareme = consigneDuDevis({ services: CATALOG_V6, aujourdhui: '2026-11-17', calibres: BAREME });
dit('(10) la consigne porte les bornes du bareme, plus « 451 a 600 » ecrit en dur', [true, true, false],
  [consigneBareme.includes('Pico 451 à 550'), consigneBareme.includes('Galaxy au-delà de 550'), consigneBareme.includes('451 à 600')]);
const borneDeplacee = consigneDuDevis({ services: CAT, aujourdhui: '2026-11-17', calibres: BAREME.map((b) => (b.id === 'cal-pico' ? { ...b, maxLocks: 600 } : b)) });
dit('(10) une borne deplacee aux Parametres se dit aussitot', true, borneDeplacee.includes('Pico 451 à 600') && borneDeplacee.includes('Galaxy au-delà de 600'));
dit('(10) la consigne distingue la creation du soin au lock sur la tete', [true, true],
  [consigneBareme.includes(`${vekpeMicro.id} | ${vekpeMicro.name} | création au lock`), consigneBareme.includes(`${sinsin.id} | ${sinsin.name} | au lock sur la tête`)]);
const creationDe = (sv: PrestationDuCatalogue, locks: number) => devisDepuisLaLecture(
  lectureDuDevis({ lignes: [{ serviceId: sv.id, quantite: 1, locks, raison: 'creer' }], locksDeLaTete: 0, longueur: 'court', totalVoulu: 0, reserves: [] }, CATALOG_V6)!,
  { services: CATALOG_V6, prixDe: vraiPrixDe, plafondDeRemiseXof: plafondDirection, somme, horsDeSonCalibre: vraiHorsCalibre },
);
const horsCalibre = (d: ReturnType<typeof devisDepuisLaLecture>) => d.avertissements.some((a) => /hors de son calibre/.test(a));
dit('(10) une creation Micro de 560 locks (Galaxy) est hors de son calibre : on le dit', [560, true], [creationDe(vekpeMicro, 560).lignes[0].locks, horsCalibre(creationDe(vekpeMicro, 560))]);
dit('(10) ... pas une creation Micro de 300 locks', false, horsCalibre(creationDe(vekpeMicro, 300)));
dit('(10) la creation Nano de depart sert aussi Galaxy (deux planchers) : 560 locks sont dans son calibre', [true, 560, false],
  [estUneCreationAuLock(vekpeNano), creationDe(vekpeNano, 560).lignes[0].locks, horsCalibre(creationDe(vekpeNano, 560))]);
dit('(2) une creation se reconnait d abord par son atelier VEKPE, meme sans calibre designe', [true, false],
  [estUneCreationAuLock({ id: 'v', name: 'v', priceXof: 0, categoryId: 'atl-i-vekpe', tarifMode: 'lock' }), estUneCreationAuLock({ id: 'w', name: 'w', priceXof: 0, categoryId: 'atl-ii-gbeji', tarifMode: 'lock' })]);

/* (11) Le juge reçoit ce que le module décide, et l'avertissement dit d'où ça vient. */
const vus: { id: string; locks: number | undefined; longueur: string }[] = [];
const espion = (sv: PrestationDuCatalogue, o: { locks: number | undefined; longueur: string }) => { vus.push({ id: sv.id, ...o }); return prixDe(sv, o); };
const avecFiche = devisDepuisLaLecture(lecture({ longueur: '', locksDeLaTete: 0, lignes: [{ serviceId: 'repare', quantite: 1, locks: 0, raison: 'r' }, { serviceId: 'cree-medium', quantite: 1, locks: 0, raison: 'c' }] }),
  { services: CAT, prixDe: espion, plafondDeRemiseXof: plafondDirection, somme, fiche: { lockCount: 295, longueur: 'long' } });
dit('(11) une cliente aux locks longues, longueur non dite : prix long, et on dit que la fiche a servi', [120000, true, false],
  [avecFiche.lignes[0].unitXof, avecFiche.avertissements.some((a) => /celle de sa fiche est prise \(locks longues\)/.test(a)), avecFiche.avertissements.some((a) => /courtes|catalogue, . ajuster/.test(a))]);
dit('(11) une creation sans nombre ne prend JAMAIS la tete de la fiche (295) : le juge recoit « rien »', [undefined, 0, true],
  [vus.find((v) => v.id === 'cree-medium')?.locks, avecFiche.lignes[1].unitXof, avecFiche.avertissements.some((a) => /locks à créer n’est pas dit/.test(a))]);
dit('(11) la longueur donnee au juge est celle que le devis annonce', ['long', 'long'], [vus[0]?.longueur, avecFiche.longueur]);
const sinsinFiche = devisDepuisLaLecture({ ...luSinsin, locksDeLaTete: 0 }, { services: CATALOG_V6, prixDe: vraiPrixDe, plafondDeRemiseXof: plafondDirection, somme, fiche: { lockCount: 300 } });
dit('(11) un resserrage sans tete dite prend celle de la fiche, et le dit', [vraiPrixDe(sinsin, { locks: 300, longueur: '' }), true, false],
  [sinsinFiche.lignes[0].unitXof, sinsinFiche.avertissements.some((a) => /celui de sa fiche est pris \(300 locks\)/.test(a)), sinsinFiche.avertissements.some((a) => /sur la t.te de la cliente/.test(a))]);
dit('(11) la tete dite passe avant la fiche', vraiPrixDe(sinsin, { locks: 295, longueur: '' }),
  devisDepuisLaLecture(luSinsin, { services: CATALOG_V6, prixDe: vraiPrixDe, plafondDeRemiseXof: plafondDirection, somme, fiche: { lockCount: 120 } }).lignes[0].unitXof);
const ecran = lf(readFileSync('src/apps/trone/routes/vente/AssistantDuDevis.tsx', 'utf8'));
dit('(11) l ecran ne retombe plus en silence sur la fiche : il la donne au module', [false, false, true],
  [/o\.locks \?\? cliente/.test(ecran), /o\.longueur \|\| cliente/.test(ecran), /fiche: cliente \? \{ lockCount: cliente\.lockCount, longueur: cliente\.longueur/.test(ecran)]);

/* (12) Le total voulu se dit dans la devise de la branche. */
dit('(12) le schema accepte un total a centimes', 'number', ((SCHEMA_DU_DEVIS as { properties: Record<string, { type: string }> }).properties.totalVoulu).type);
dit('(12) la lecture garde les centimes, rien de plus', [249.5, 250.13], [lecture({ totalVoulu: 249.5 }).totalVoulu, lecture({ totalVoulu: '250.129' }).totalVoulu]);
const enEuros = devisDepuisLaLecture(lecture({ totalVoulu: 250 }), { services: CAT, prixDe, plafondDeRemiseXof: plafondDirection, somme, enXof: (m) => m * 656 });
dit('(12) « s arreter a 250 € » : 164 000 XOF, pas 250 F (la remise n est pas de presque tout)', [164000, 36000, 164000], [enEuros.totalVoulu, enEuros.remiseXof, enEuros.totalXof]);
dit('(12) sans conversion (franc CFA) : le total voulu tel quel', 160000, devisDepuisLaLecture(lecture({ totalVoulu: 160000 }), { services: CAT, prixDe, plafondDeRemiseXof: plafondDirection, somme }).totalVoulu);
const consigneEuro = consigneDuDevis({ services: CAT, aujourdhui: '2026-11-17', devise: 'EUR' });
const consigneFranc = consigneDuDevis({ services: CAT, aujourdhui: '2026-11-17' });
dit('(12) la consigne dit la devise de la branche, et l exemple en francs seulement en franc', [true, false, true, true],
  [consigneEuro.includes('en euros'), consigneEuro.includes('160 000 F'), consigneFranc.includes('en francs CFA'), consigneFranc.includes('160 000 F')]);
dit('(12) l ecran convertit le total voulu et dit la devise a Claude', [true, true],
  [/enXof: \(montant\) => Math\.round\(toXof\(montant, currency\)\)/.test(ecran), /consigneDuDevis\(\{[^}]*calibres: bands, devise: currency \}\)/.test(ecran)]);

/* ── ⑥ UN DÉFAISAGE NE SE RÉPARE PAS — 18 novembre 2026 ───────────────────
   « On ne peut pas défaire et réparer en même temps. Mais on peut défaire,
   revenir à neuf, cheveux afro, et refaire un nouveau départ, une nouvelle
   création » (Yéman). La règle tient dans le code, pas seulement dans la consigne. */
const gbata = CATALOG_V6.filter((s) => s.categoryId === 'plt-45');
const finfin = CATALOG_V6.filter((s) => s.categoryId === 'atl-iv-finfin');
dit('(D) le defaisage se reconnait comme defaitLaCouronne, en semence et en base', [true, true, true, false],
  [gbata.length > 0 && gbata.every(estUnDefaisage), estUnDefaisage({ categoryId: 'cat-defaisage' }), defaitLaCouronne({ categoryId: 'cat-defaisage' }) === estUnDefaisage({ categoryId: 'cat-defaisage' }), estUnDefaisage({ categoryId: 'atl-iv-finfin' })]);
dit('(D) la reparation, c est l atelier FINFIN (La Renaissance), par sa categorie', [true, false, false],
  [finfin.length > 0 && finfin.every(estUneReparation), estUneReparation({ categoryId: 'cat-defaisage' }), estUneReparation({ categoryId: 'atl-i-vekpe' })]);
const luDefaitRepare = lectureDuDevis({
  lignes: [
    { serviceId: 'consult', quantite: 1, locks: 0, raison: 'a' },
    { serviceId: 'repare', quantite: 1, locks: 0, raison: 'reparer' },
    { serviceId: 'defais', quantite: 1, locks: 0, raison: 'defaire' },
    { serviceId: 'cree-medium', quantite: 1, locks: 100, raison: 'nouvelle creation' },
  ],
  locksDeLaTete: 295, longueur: 'court', totalVoulu: 0, reserves: [],
}, CAT)!;
dit('(D) defaire ET reparer : la reparation est ecartee, le defaisage et la creation restent', ['consult', 'defais', 'cree-medium'], luDefaitRepare.lignes.map((l) => l.serviceId));
const devisDefait = devisDepuisLaLecture(luDefaitRepare, { services: CAT, prixDe, plafondDeRemiseXof: plafondDirection, somme });
dit('(D) ... et le brouillon dit pourquoi', true, devisDefait.avertissements.some((a) => /Reparation.*on ne répare pas des locks qu’on défait.*cheveux naturels/.test(a)));
dit('(D) ... meme quand la reparation vient AVANT le defaisage dans la reponse', false, luDefaitRepare.lignes.some((l) => l.serviceId === 'repare'));
const luRepareSeule = lectureDuDevis({ lignes: [{ serviceId: 'consult', quantite: 1, locks: 0, raison: 'a' }, { serviceId: 'repare', quantite: 1, locks: 0, raison: 'r' }], locksDeLaTete: 0, longueur: '', totalVoulu: 0, reserves: [] }, CAT)!;
dit('(D) une reparation sans defaisage reste au devis', [['consult', 'repare'], []], [luRepareSeule.lignes.map((l) => l.serviceId), luRepareSeule.ecartees]);
dit('(D) la consigne dit la regle a Claude', true, /défaisage et une réparation ne vont JAMAIS ensemble/.test(consigne) && /cheveux naturels/.test(consigne) && /création nouvelle/.test(consigne));
dit('(D) l exemple de l ecran ne defait et ne repare plus en meme temps', [false, true], [/défait, on répare/.test(ecran), /On les défait, retour aux cheveux naturels, puis une nouvelle création/.test(ecran)]);

/* ── ⑦ LA REVUE DU 1er DÉCEMBRE 2026 ──────────────────────────────────────
   Deux points : une création qui n'a QUE sa grille au lock par longueur se
   compte au lock, comme le juge des prix la chiffre (C) ; les gestes de la
   Maison (une prestation moins chère parce qu'une autre est au même devis)
   s'appliquent au devis comme au rendez-vous (G). Le juge des gestes est LE
   VRAI (`remiseGestePct`, `remiseGesteXof`), celui que l'écran injecte. */

/* (C) La grille au lock par longueur suffit à compter au lock. */
const grilleSeule: PrestationDuCatalogue = { id: 'cree-grille', name: 'Creation a la grille', priceXof: 0, categoryId: 'atl-i-vekpe', bandIds: ['cal-medium'], tarifLockParLongueur: { court: 1100, 'mi-long': 1300, long: 1500 } };
dit('(C) une creation qui n a que sa grille au lock se compte au lock : une creation, pas un prix fixe', [true, true, false],
  [seCompteAuLock(grilleSeule), estUneCreationAuLock(grilleSeule), suitLaTete(grilleSeule)]);
dit('(C) des prix par calibre rendent la grille inerte, comme chez le juge : pas au lock', [false, false],
  [seCompteAuLock({ id: 'k', name: 'k', priceXof: 0, categoryId: 'g', tarifMode: 'calibre', tarifLockParLongueur: { court: 100 }, priceFloors: { 'cal-mini': 1, 'cal-micro': 2 } }),
    seCompteAuLock({ id: 'k2', name: 'k2', priceXof: 0, categoryId: 'g', tarifLockParLongueur: { court: 100 }, priceFloors: { 'cal-mini': 1 } })]);
dit('(C) une grille vide ne compte pas', false, seCompteAuLock({ id: 'v0', name: 'v0', priceXof: 5000, categoryId: 'g', tarifLockParLongueur: {} }));
const CAT_GRILLE = [...CAT, grilleSeule];
dit('(C) la consigne la dit « creation au lock », plus « prix fixe »', [true, false],
  [consigneDuDevis({ services: CAT_GRILLE, aujourdhui: '2026-12-01' }).includes('cree-grille | Creation a la grille | création au lock'), consigneDuDevis({ services: CAT_GRILLE, aujourdhui: '2026-12-01' }).includes('cree-grille | Creation a la grille | prix fixe')]);
const luGrille = lectureDuDevis({ lignes: [{ serviceId: 'cree-grille', quantite: 1, locks: 100, raison: 'recreer 100 locks' }], locksDeLaTete: 295, longueur: 'court', totalVoulu: 0, reserves: [] }, CAT_GRILLE)!;
dit('(C) ses locks restent sur sa ligne (100), plus forces a 0', 100, luGrille.lignes[0].locks);
const devisGrille = devisDepuisLaLecture(luGrille, { services: CAT_GRILLE, prixDe: vraiPrixDe, plafondDeRemiseXof: plafondDirection, somme });
dit('(C) « recreer 100 locks » sur une tete de 295 : 100 x 1 100 F chez le vrai juge, pas 295 x 1 100 F', [110000, 100, false],
  [devisGrille.lignes[0].unitXof, devisGrille.lignes[0].locks, devisGrille.lignes[0].unitXof === vraiPrixDe(grilleSeule, { locks: 295, longueur: 'court' })]);

/* (G) Les gestes de la Maison. Un shampoing a moitie prix avec une coloration, offert aux
   Micro avec une reprise, 5 000 F de moins avec un soin : les formes du catalogue en base. */
type AvecGestes = PrestationDuCatalogue & Pick<Service, 'offertAvec'>;
const CAT_GESTES: AvecGestes[] = [
  { id: 'shamp', name: 'Shampoing', priceXof: 8000, categoryId: 'lav', offertAvec: [{ pct: 50, serviceIds: ['colo'] }, { pct: 100, bandIds: ['cal-micro'], serviceIds: ['reprise'] }, { xof: 5000, serviceIds: ['soin'] }] },
  { id: 'colo', name: 'Coloration', priceXof: 30000, categoryId: 'col' },
  { id: 'reprise', name: 'Reprise', priceXof: 20000, categoryId: 'rep' },
  { id: 'soin', name: 'Soin', priceXof: 12000, categoryId: 'soi' },
];
const prixSimple = (sv: PrestationDuCatalogue, o: { locks: number | undefined; longueur: string }) => personalPriceXof(sv as Service, leJuge(o.locks, o.longueur), CAT_GESTES as unknown as Service[]);
const vraiGeste: JugeDesGestes = (sv, o, panier) => {
  const tete = leJuge(o.locks, o.longueur);
  return { pct: remiseGestePct(sv as Service, tete, panier as readonly Service[]), xof: remiseGesteXof(sv as Service, tete, panier as readonly Service[]) };
};
const devisAvec = (ids: (string | [string, number])[], over: { tete?: number; voulu?: number; plafond?: (b: number) => number; gesteDe?: JugeDesGestes | null } = {}) => devisDepuisLaLecture(
  lectureDuDevis({ lignes: ids.map((x) => ({ serviceId: typeof x === 'string' ? x : x[0], quantite: typeof x === 'string' ? 1 : x[1], locks: 0, raison: '' })), locksDeLaTete: over.tete ?? 0, longueur: '', totalVoulu: over.voulu ?? 0, reserves: [] }, CAT_GESTES)!,
  { services: CAT_GESTES, prixDe: prixSimple, plafondDeRemiseXof: over.plafond ?? plafondDirection, somme, ...(over.gesteDe === null ? {} : { gesteDe: over.gesteDe ?? vraiGeste }) },
);
const gestesDe = (d: ReturnType<typeof devisDepuisLaLecture>) => d.lignes.map((l) => [l.unitXof, l.gestePct, l.gesteXof, netDeLaLigneDuDevis(l)]);
const moitie = devisAvec(['shamp', 'colo']);
dit('(G) shampoing + coloration : le shampoing a moitie prix, son prix plein reste sur la ligne', [[8000, 50, 0, 4000], [30000, 0, 0, 30000]], gestesDe(moitie));
dit('(G) ... et le sous-total est celui du rendez-vous (34 000, pas 38 000)', [34000, 34000], [moitie.brutXof, moitie.totalXof]);
/* Le même chiffre que le juge des totaux du rendez-vous et de la Caisse. */
const panierDe = (ids: string[]) => ids.map((id) => CAT_GESTES.find((s) => s.id === id)! as unknown as Service);
const auRendezVous = (ids: string[], tete?: number) => panierDe(ids).reduce((s, sv) => s + prixDansPanier(sv, leJuge(tete, ''), panierDe(ids), CAT_GESTES as unknown as Service[]), 0);
dit('(G) le devis dit ce que `prixDansPanier` fera payer', [auRendezVous(['shamp', 'colo']), auRendezVous(['shamp', 'soin']), auRendezVous(['shamp', 'reprise'], 300), auRendezVous(['shamp', 'reprise'], 100)],
  [moitie.brutXof, devisAvec(['shamp', 'soin']).brutXof, devisAvec(['shamp', 'reprise'], { tete: 300 }).brutXof, devisAvec(['shamp', 'reprise'], { tete: 100 }).brutXof]);
dit('(G) un geste en francs s ecrit en francs, jamais en pourcentage a virgule', [8000, 0, 5000, 3000], gestesDe(devisAvec(['shamp', 'soin']))[0]);
dit('(G) deux gestes ensemble : le plus genereux gagne, sans cumul', [8000, 0, 5000, 3000], gestesDe(devisAvec(['shamp', 'colo', 'soin']))[0]);
const offert = devisAvec(['shamp', 'reprise'], { tete: 300 });
dit('(G) borne a un calibre : offert a une tete Micro (300 locks), et ce n est pas « sans prix »', [[8000, 100, 0, 0], false],
  [gestesDe(offert)[0], offert.avertissements.some((a) => /n’a pas de prix|sur devis/.test(a))]);
dit('(G) ... rien pour une tete Medium, ni pour une tete inconnue', [[8000, 0, 0, 8000], [8000, 0, 0, 8000]],
  [gestesDe(devisAvec(['shamp', 'reprise'], { tete: 100 }))[0], gestesDe(devisAvec(['shamp', 'reprise']))[0]]);
dit('(G) sans l autre prestation au devis, aucun geste', [[8000, 0, 0, 8000]], gestesDe(devisAvec(['shamp'])));
dit('(G) une ligne comptee deux fois : le geste vaut une fois, ecrit en francs', [8000, 0, 4000, 12000], gestesDe(devisAvec([['shamp', 2], 'colo']))[0]);
const versTotal = devisAvec(['shamp', 'colo'], { voulu: 30000 });
dit('(G) la remise vers le total voulu se compte APRES le geste (4 000, pas 8 000)', [34000, 4000, 30000], [versTotal.brutXof, versTotal.remiseXof, versTotal.totalXof]);
const plafonneApres = devisAvec(['shamp', 'colo'], { voulu: 10000, plafond: plafondEquipe });
dit('(G) le plafond de l equipe se prend sur la somme, gestes deduits', [Math.floor(34000 * 49 / 100), 34000 - Math.floor(34000 * 49 / 100)], [plafonneApres.remiseXof, plafonneApres.totalXof]);
dit('(G) sans juge des gestes, rien ne change', [[8000, 0, 0, 8000], 38000], [gestesDe(devisAvec(['shamp', 'colo'], { gesteDe: null }))[0], devisAvec(['shamp', 'colo'], { gesteDe: null }).brutXof]);
dit('(G) un juge qui rendrait n importe quoi est borne : jamais plus que le prix', [[8000, 0, 8000, 0], [8000, 100, 0, 0], [8000, 0, 0, 8000]], [
  gestesDe(devisAvec(['shamp'], { gesteDe: () => ({ pct: 10, xof: 99999 }) }))[0],
  gestesDe(devisAvec(['shamp'], { gesteDe: () => ({ pct: 250, xof: 0 }) }))[0],
  gestesDe(devisAvec(['shamp'], { gesteDe: () => ({ pct: Number.NaN, xof: -5 }) }))[0],
]);
/* L'éditeur reçoit la ligne comme une pièce née d'un rituel : même sous-total. */
const commeLEditeur = (d: ReturnType<typeof devisDepuisLaLecture>) => Math.round(d.lignes.reduce((s, l) => s + ligneNetXof({ qty: l.qty, unitXof: l.unitXof, discountPct: l.gestePct, ...(l.gesteXof > 0 ? { discountXof: l.gesteXof } : {}) }), 0));
dit('(G) le sous-total du brouillon est celui que l editeur recalcule', [moitie.brutXof, offert.brutXof, 42000], [commeLEditeur(moitie), commeLEditeur(offert), commeLEditeur(devisAvec([['shamp', 2], 'colo']))]);
const editeur = lf(readFileSync('src/apps/trone/routes/vente/Factures.tsx', 'utf8'));
dit('(G) l ecran injecte le juge des gestes et montre le prix net ; l editeur ecrit la remise de ligne', [true, true, true, true, true], [
  /services: maCarte, prixDe, gesteDe,/.test(ecran), /remiseGestePct\(sv as Service, tete, panier/.test(ecran) && /remiseGesteXof\(sv as Service, tete, panier/.test(ecran),
  /fmtMoney\(net, currency\)/.test(ecran) && !/fmtMoney\(l\.qty \* l\.unitXof, currency\)/.test(ecran),
  /ligneFacture\(l\.label, l\.unitXof, l\.qty, auMenu \? l\.gestePct : 0\)/.test(editeur), /gesteXof > 0 \? \{ discountXof: gesteXof \} : \{\}/.test(editeur),
]);
dit('(G) le juge des prix de l ecran recoit les produits, comme la Caisse (un forfait qui en porte)', true, /personalPriceXof\(sv as Service, contexte\(o\.locks, o\.longueur\), maCarte, produits\)/.test(ecran));

/* ── ④ LA PORTE ───────────────────────────────────────────────────────── */
dit('le chantier est ouvert dans la porte, usage texte', ['devis', 'texte', true], [CHANTIER_DU_DEVIS, USAGE_DU_DEVIS, (CHANTIERS_IA as readonly string[]).includes('devis')]);
dit('la vente et la clientele le demandent, l\'atelier non', [true, true, false], [
  peutDemander('maitre', 'devis', { 'dept-vente-caisse': true }),
  peutDemander('maitre', 'devis', { 'dept-clientele': true }),
  peutDemander('maitre', 'devis', { 'dept-atelier': true }),
]);
dit('la direction a tout', true, peutDemander('souverain', 'devis', {}));
dit('departements du chantier', ['dept-vente-caisse', 'dept-clientele'], [...DEPARTEMENTS_PAR_CHANTIER.devis]);
dit('le Trone ne propose le chantier que si la fonction le sait', [false, false, true], [saitLeDevisParDescription(undefined), saitLeDevisParDescription('2026-11-01-a'), saitLeDevisParDescription('2026-11-13-a')]);
/* CLAUDE NE DIT JAMAIS UN PRIX, ET LE CONTRÔLE PEUT ÉCHOUER — 1er décembre 2026.
   L'ancien contrôle était vrai dès que `totalVoulu` existait (un « ou » qui
   l'emportait toujours) : un `prixXof` ajouté au schéma serait passé. On lit
   désormais chaque champ, à toute profondeur. Le seul qui parle d'argent est
   `totalVoulu`, le total que la Maison veut atteindre, recopié et jamais
   calculé ; et hors de lui, aucun texte du schéma ne parle de prix. */
const schema = SCHEMA_DU_DEVIS as { properties: Record<string, unknown> };
const champsDuSchema = (noeud: unknown): string[] => {
  if (!noeud || typeof noeud !== 'object') return [];
  const o = noeud as { properties?: Record<string, unknown>; items?: unknown };
  return [
    ...Object.entries(o.properties ?? {}).flatMap(([k, v]) => [k, ...champsDuSchema(v)]),
    ...champsDuSchema(o.items),
  ];
};
const parleDArgent = (k: string) => /prix|xof|montant|tarif|total|francs?|unit/i.test(k);
dit('le schema demande des identifiants et des nombres, aucun prix', [], champsDuSchema(SCHEMA_DU_DEVIS).filter((k) => k !== 'totalVoulu' && parleDArgent(k)));
dit('hors du total voulu, aucun texte du schema ne parle de prix', false, /prix|Xof|francs? par/i.test(JSON.stringify({ ...schema, properties: { ...schema.properties, totalVoulu: undefined } })));
dit('le controle des champs sait echouer : un prixXof ajoute serait vu', ['prixXof'], champsDuSchema({ properties: { lignes: { items: { properties: { serviceId: {}, prixXof: {} } } }, totalVoulu: {} } }).filter((k) => k !== 'totalVoulu' && parleDArgent(k)));
dit('le schema ne porte aucun champ de prix de ligne', false, Object.keys(((schema.properties.lignes as { items: { properties: Record<string, unknown> } }).items.properties)).some((k) => /prix|unit|montant/i.test(k)));
const serveur = lf(readFileSync('supabase/functions/ia-maison/index.ts', 'utf8'));
dit('la fonction connait le chantier, sa version et ses departements', [true, true, true], [
  /* Le chantier et une version qui le connaît (2026-11-13-a ou plus tard : l'agent des rendez-vous est venu ensuite). */
  /'achat', 'devis'[,\]]/.test(serveur), (/const VERSION = '(\d{4}-\d{2}-\d{2}-[a-z])'/.exec(serveur)?.[1] ?? '') >= '2026-11-13-a', /devis: \['dept-vente-caisse', 'dept-clientele'\]/.test(serveur),
]);

console.log(`\n${n} verifications.`);
if (process.exitCode) console.log('ECHEC : le devis par description ne tient pas ses promesses.');
else console.log('TOUT VA BIEN : le devis par description tient ses promesses.');
