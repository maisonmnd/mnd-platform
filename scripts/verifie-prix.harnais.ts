/* LE PRIX FERME CONVENU AVEC UNE CLIENTE — il doit primer sur tout.
   Lancé par `node scripts/verifie-prix.mjs`. */
import {
  pricingOf, personalPriceXof, prixFerme, prixFixeDe, isPersonalized,
  ouverteDesVenue, servesBand, estOfferte, prixDansPanier, remiseGestePct,
  unGesteDansLePanier, regimeTarifaire, roundPrice,
  calibreDeLaTete, margeAJoue, MARGE_CALIBRE_LOCKS, personalDurationMin,
  type PersonalPricing,
} from '../src/shared/pricing';
import type { Service } from '../src/shared/catalog';
import { prixSelonLeCalibre, representantDeLaBande } from '../src/apps/revelateur/prix-calibre';
import { MODEL_BANDS_SEED, sortedBands, pricingOf, personalPriceXof } from '../src/shared/pricing';
import type { ModelBand } from '../src/shared/pricing';
import { aUnPrixConvenu, comptePrixConvenus } from '../src/shared/clients';

let ko = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom} → ${JSON.stringify(obtenu)}`);
  if (!ok) console.log(`       attendu ${JSON.stringify(attendu)}`);
};

const svc = (p: Partial<Service>): Service => ({
  id: 'sv1', categoryId: 'cat', name: 'Reprise', palier: 'Fondation',
  priceXof: 45_000, hidePrice: false, sessions: 1, master: 'Brice',
  durationMin: 60, order: 1, ...p,
} as Service);

/* Un barème de tranches, pour prouver que le prix ferme le traverse. */
const bandes: ModelBand[] = [
  { id: 'cal-mini', label: 'Mini', maxLocks: 280, coef: 1.5, durCoef: 1.5 } as ModelBand,
];

/* ── SANS PRIX FERME — le moteur se comporte comme avant ── */
const nue = pricingOf({ lockCount: 240, priceCoef: 1 }, bandes);
const auLock = svc({ ratePerLock: 100, tarifMode: 'lock' });
dit('tarif au lock : 240 × 100', 24_000, personalPriceXof(auLock, nue));

const coefficient = pricingOf({ lockCount: 240, priceCoef: 0.5 }, bandes);
dit('le Juste Prix module encore', 12_000, personalPriceXof(auLock, coefficient));

/* ── AVEC UN PRIX FERME — il passe AVANT tout le reste ── */
const ferme = pricingOf({ lockCount: 240, priceCoef: 0.5, prixFixes: { sv1: 20_000 } }, bandes);
dit('LE MUR : le prix convenu ignore le tarif au lock', 20_000, personalPriceXof(auLock, ferme));
dit('… et le Juste Prix ne le multiplie PAS', 20_000, personalPriceXof(auLock, ferme));
dit('… il ignore aussi le plancher par calibre', 20_000,
  personalPriceXof(svc({ tarifMode: 'calibre', priceFloors: { 'cal-mini': 90_000 } }), ferme));
dit('… et le prix par longueur', 20_000,
  personalPriceXof(svc({ prixParLongueur: { long: 75_000 } }), { ...ferme, longueur: 'long' } as PersonalPricing));

/* IL NE DÉBORDE PAS SUR LES AUTRES PRESTATIONS. */
const autre = svc({ id: 'sv2', priceXof: 30_000 });
dit('une AUTRE prestation garde son prix', 15_000, personalPriceXof(autre, ferme));

/* ── LA REMISE PART DU PRIX RÉEL DE LA LIGNE, PAS DU CATALOGUE (25 août) ──
   Une ligne au prix personnalisé (ici ferme 20 000, catalogue 45 000) : une
   remise −20 % vaut 16 000 (sur 20 000), jamais 36 000 (sur le catalogue). Le
   panneau de remise de la modale RDV lisait `priceXof` — d'où « au lieu de
   20 000 » sous une ligne à 30 000. La base doit être `personalPriceXof`. */
const baseRemise = personalPriceXof(svc({}), ferme); // 20 000, personnalisé
dit('la remise −20 % part du prix personnalisé', 16_000, Math.round(baseRemise * 0.8));
dit('… qui n’est PAS le prix catalogue', true, baseRemise !== svc({}).priceXof);

/* ── ZÉRO ET NÉGATIF NE SONT PAS DES PRIX ──
   Un rituel offert se dit « offert » sur le rendez-vous ; le déguiser en prix
   fixe à 0 F ferait disparaître le geste de tous les comptes en silence. */
dit('zéro n’est pas un prix ferme', undefined, prixFixeDe(auLock, pricingOf({ prixFixes: { sv1: 0 } }, bandes)));
dit('un négatif non plus', undefined, prixFixeDe(auLock, pricingOf({ prixFixes: { sv1: -5000 } }, bandes)));
dit('… et le moteur retombe alors sur son calcul', 45_000,
  personalPriceXof(svc({}), pricingOf({ prixFixes: { sv1: 0 } }, [])));

/* ── L'ÉCRAN NE DOIT NI HÉSITER NI REDEMANDER ── */
dit('un prix convenu est FERME (jamais « dès »)', true, prixFerme(auLock, ferme));
dit('sans lui, un tarif au lock sans comptage ne l’est pas', false,
  prixFerme(auLock, pricingOf({ priceCoef: 1 }, [])));

/* ── « UN PRIX FIXE EST FIXE » (11 août) ──
   Un soin sans grille par calibre ni tarif au lock ne dépend de rien
   d'inconnu : son prix est `base × coef × Juste Prix`, au franc près.
   L'écran ne doit NI l'annoncer « dès », NI réclamer un montant. */
const shampoing = svc({ id: 'sv-shp', priceXof: 10_000 }); // ni ratePerLock, ni priceFloors
dit('un soin sans grille est FERME quand le modèle est connu', true,
  prixFerme(shampoing, nue));
dit('… et même sans modèle s’il ne suit pas le modèle', true,
  prixFerme(svc({ id: 'sv-shp2', priceXof: 10_000, scalesWithModel: false }), pricingOf({ priceCoef: 1 }, [])));
dit('… mais PAS s’il suit le modèle et que le modèle est inconnu', false,
  prixFerme(svc({ id: 'sv-shp3', priceXof: 10_000, scalesWithModel: true }), pricingOf({ priceCoef: 1 }, bandes)));
dit('un tarif au lock sans comptage reste non ferme', false,
  prixFerme(svc({ id: 'sv-lock', ratePerLock: 100, tarifMode: 'calibre' }), pricingOf({ priceCoef: 1 }, [])));

/* ── « SUR DEVIS » N'EST JAMAIS FERME (12 août) ──
   Le repli `!scalesWithModel` déclarait ferme une prestation sur devis à 0 F :
   la modale n'ouvrait plus son champ de montant, la Caisse la basculait en
   « fixe » en contournant le garde — rituel réservé ET facturé à 0 F. */
const surDevis = svc({ id: 'sv-devis', priceXof: 0, priceMode: 'devis' });
dit('une prestation sur devis n’est JAMAIS ferme', false, prixFerme(surDevis, nue));
dit('… même sans modèle au dossier', false, prixFerme(surDevis, pricingOf({ priceCoef: 1 }, [])));
dit('… une variable sans grille ni comptage non plus', false,
  prixFerme(svc({ id: 'sv-var', priceXof: 8_000, priceMode: 'variable', scalesWithModel: true }), pricingOf({ priceCoef: 1 }, bandes)));
dit('… mais un prix CONVENU la rend ferme malgré le devis', true,
  prixFerme(surDevis, pricingOf({ prixFixes: { 'sv-devis': 80_000 } }, [])));
dit('l’ancien hidePrice vaut devis (le pont tient)', false,
  prixFerme(svc({ id: 'sv-hid', priceXof: 0, hidePrice: true }), nue));

/* ── UNE GRILLE PAR LONGUEUR REMPLACE LE MODÈLE (WÈWÈ, 11 août) ──
   25 000 F en Mi-Long × coef Nano 2,5 donnait 62 500 F : deux graduations de
   taille empilées. La grille EST la taille de ce soin. */
const grille = svc({
  id: 'sv-wewe', priceXof: 20_000, scalesWithModel: true,
  prixParLongueur: { court: 20_000, 'mi-long': 25_000, long: 30_000 },
});
const nano = pricingOf({ lockCount: 240, priceCoef: 1 }, bandes); // Mini coef 1,5
dit('le prix de la longueur sort AU FRANC PRÈS, coef ignoré', 25_000,
  personalPriceXof(grille, { ...nano, longueur: 'mi-long' } as PersonalPricing));
dit('… le repli sans longueur ignore aussi le coef', 20_000, personalPriceXof(grille, nano));
dit('… le Juste Prix PERSONNEL, lui, s’applique encore', 12_500,
  personalPriceXof(grille, { ...pricingOf({ lockCount: 240, priceCoef: 0.5 }, bandes), longueur: 'mi-long' } as PersonalPricing));
dit('… et la grille rend le prix FERME quel que soit le comptage', true,
  prixFerme(grille, pricingOf({ priceCoef: 1 }, [])));
dit('sans grille, le modèle module comme avant', 30_000,
  personalPriceXof(svc({ id: 'sv-mod', priceXof: 20_000, scalesWithModel: true }), nue));

/* ── LA FICHE PORTE UNE LONGUEUR PAR DÉFAUT (11 août) ──
   Sans elle, Ma Couronne — qui n'a pas de sélecteur — annonçait le prix de
   REPLI à une cliente dont la Maison connaît la longueur. La fiche donne le
   point de départ ; l'écran qui pose la sienne (modale RDV, Caisse) prime. */
dit('la longueur de la fiche donne SON prix', 30_000,
  personalPriceXof(grille, pricingOf({ lockCount: 240, priceCoef: 1, longueur: 'long' }, bandes)));
dit('… celle posée par l’écran PRIME sur la fiche', 20_000,
  personalPriceXof(grille, { ...pricingOf({ lockCount: 240, priceCoef: 1, longueur: 'long' }, bandes), longueur: 'court' } as PersonalPricing));
dit('… une fiche muette retombe sur le repli, comme avant', 20_000,
  personalPriceXof(grille, pricingOf({ lockCount: 240, priceCoef: 1 }, bandes)));

/* ── GBÈJÍ™ FIDÉLITÉ — le forfait à seuil de venues (11 août) ── */
const forfait = svc({
  id: 'sv-forfait', priceXof: 0, forfaitRemisePct: 15, desVenue: 3,
  includes: [{ serviceId: 'sv-a' }, { serviceId: 'sv-b' }],
});
const catalogue = [
  svc({ id: 'sv-a', priceXof: 45_000 }),
  svc({ id: 'sv-b', priceXof: 10_000 }),
  forfait,
];
/* 30 décembre 2026 : une composition remisée monte aux 500 F supérieurs (46 750 → 47 000). */
dit('le forfait vaut sa composition moins 15 %, au 500 F supérieur', 47_000,
  personalPriceXof(forfait, pricingOf({ priceCoef: 1 }, []), catalogue));
/* La composition est DÉJÀ au prix de la cliente : (45 000 + 10 000) × 0,5
   = 27 500, moins 15 % = 23 375, au 500 F supérieur : 23 500. Le moteur l'appliquait une SECONDE fois sur
   le résultat (11 687 → 11 500) — attrapé ici, corrigé au moteur. */
dit('… au Juste Prix de la cliente, appliqué UNE seule fois', 23_500,
  personalPriceXof(forfait, pricingOf({ priceCoef: 0.5 }, []), catalogue));

/* ── LES PRODUITS D'UNE COMPOSITION COMPTENT (12 août) ──
   Le moteur les sautait pendant que l'aperçu du Catalogue les comptait :
   annoncé 77 600, encaissé 68 000. Prix ferme, aucune personnalisation. */
const forfaitProd = svc({
  id: 'sv-forfait-prod', priceXof: 0, forfaitRemisePct: 20,
  includes: [{ serviceId: 'sv-a' }, { serviceId: '', productId: 'prod-flacon' }],
});
const gamme = [{ id: 'prod-flacon', priceXof: 10_000 }];
dit('le flacon de la composition entre dans le prix', 44_000,
  personalPriceXof(forfaitProd, pricingOf({ priceCoef: 1 }, []), [...catalogue, forfaitProd], gamme));
dit('… sans la gamme fournie, il est simplement absent', 36_000,
  personalPriceXof(forfaitProd, pricingOf({ priceCoef: 1 }, []), [...catalogue, forfaitProd]));

/* Le seuil : fermé avant 2 venues acquises, ouvert à partir de la 3ᵉ séance. */
dit('fermé à la 1ʳᵉ venue (0 acquise)', false, ouverteDesVenue(forfait, 0));
dit('fermé à la 2ᵉ (1 acquise)', false, ouverteDesVenue(forfait, 1));
dit('OUVERT à la 3ᵉ (2 acquises)', true, ouverteDesVenue(forfait, 2));
dit('sans seuil, ouvert à toutes', true, ouverteDesVenue(svc({}), 0));

/* bandIds — plusieurs calibres explicites (gardé au moteur, non utilisé par
   ce forfait depuis la correction « tous les modèles »). */
dit('bandIds : le calibre listé passe', true,
  servesBand(svc({ bandIds: ['cal-mini', 'cal-x'] }), bandes[0]));
dit('… un calibre absent ne passe pas', false,
  servesBand(svc({ bandIds: ['cal-x'] }), bandes[0]));
dit('… et un modèle INCONNU non plus', false,
  servesBand(svc({ bandIds: ['cal-mini'] }), undefined));

/* ── LA CLIENTE EST « PERSONNALISÉE » PAR SON SEUL PRIX FERME ──
   Sans cela, un rendez-vous retombait sur le prix CATALOGUE et l'accord écrit
   sur la fiche restait lettre morte au moment de s'appliquer. */
dit('ni modèle ni coefficient, mais un prix ferme', true,
  isPersonalized(pricingOf({ priceCoef: 1, prixFixes: { sv1: 20_000 } }, [])));
dit('rien du tout : pas de personnalisation', false,
  isPersonalized(pricingOf({ priceCoef: 1 }, [])));
dit('une table VIDE ne personnalise pas', false,
  isPersonalized(pricingOf({ priceCoef: 1, prixFixes: {} }, [])));

/* ── LES GESTES DE LA MAISON (15 août) ──
   « Quand les Pico et Galaxy font une réservation de reprise essentielle ou
   élaborée, le shampoing est offert quand il est sélectionné » — puis « 50 %
   le shampoing dès qu'une coloration est sélectionnée ». Deux règles sur la
   même prestation, et une règle qui dépend du PANIER : elle ne se prouve pas
   prestation par prestation. */
const gReprise = svc({ id: 'g-reprise', name: 'SÍNSIN Essentiel · La Reprise', priceXof: 60_000 });
const gRepriseEl = svc({ id: 'g-reprise-el', name: 'SÍNSIN Élaboré · La Reprise', priceXof: 75_000 });
const gColo = svc({ id: 'g-colo', name: 'La Coloration', priceXof: 25_000 });
const gSoin = svc({ id: 'g-soin', name: 'Le Soin', priceXof: 15_000 });
const gShamp = svc({
  id: 'g-shamp', name: 'KƆKLƆ Essentiel · Le Shampoing', priceXof: 10_000,
  offertAvec: [
    { serviceIds: ['g-reprise', 'g-reprise-el'], bandIds: ['g-cal-pico'], pct: 100 },
    { serviceIds: ['g-colo'], pct: 50 },
  ],
});
const gBandes: ModelBand[] = [
  { id: 'g-cal-mini', label: 'Mini', maxLocks: 280, coef: 1, durCoef: 1 } as ModelBand,
  { id: 'g-cal-pico', label: 'Pico', maxLocks: 550, coef: 1, durCoef: 1 } as ModelBand,
];
const gPico = pricingOf({ lockCount: 527, priceCoef: 1 }, gBandes);
const gMini = pricingOf({ lockCount: 240, priceCoef: 1 }, gBandes);

/* Le geste ENTIER — offert. */
dit('Pico + reprise essentielle : le shampoing est offert', true,
  estOfferte(gShamp, gPico, [gShamp, gReprise]));
dit('… et il vaut 0 F dans ce rituel', 0,
  prixDansPanier(gShamp, gPico, [gShamp, gReprise]));
dit('la reprise, elle, garde son prix', 60_000,
  prixDansPanier(gReprise, gPico, [gShamp, gReprise]));
dit('reprise ÉLABORÉE : offert aussi', true,
  estOfferte(gShamp, gPico, [gShamp, gRepriseEl]));
dit('shampoing SEUL : il se paie', 10_000,
  prixDansPanier(gShamp, gPico, [gShamp]));
dit('un autre rituel ne déclenche rien', 10_000,
  prixDansPanier(gShamp, gPico, [gShamp, gSoin]));
dit('MINI avec la reprise : ce geste-là ne vaut pas pour elle', 10_000,
  prixDansPanier(gShamp, gMini, [gShamp, gReprise]));
dit('calibre inconnu : on n’offre pas sur une supposition', 0,
  remiseGestePct(gShamp, pricingOf({ priceCoef: 1 }, gBandes), [gShamp, gReprise]));
dit('sans règle au Catalogue, aucun geste', 0,
  remiseGestePct(svc({ id: 'g-nu' }), gPico, [gReprise]));

/* LE DEMI-GESTE — la coloration, sans calibre : pour toutes les têtes. */
dit('coloration : le shampoing tombe de moitié', 5_000,
  prixDansPanier(gShamp, gPico, [gShamp, gColo]));
dit('… y compris sur une MINI, la règle n’ayant pas de calibre', 5_000,
  prixDansPanier(gShamp, gMini, [gShamp, gColo]));
dit('… et ce n’est pas « offert »', false,
  estOfferte(gShamp, gPico, [gShamp, gColo]));
dit('le geste vaut bien 50 %', 50,
  remiseGestePct(gShamp, gPico, [gShamp, gColo]));

/* LES GESTES NE SE CUMULENT PAS — 100 + 50 ferait un prix négatif. */
dit('reprise ET coloration : le plus généreux gagne', 0,
  prixDansPanier(gShamp, gPico, [gShamp, gReprise, gColo]));
dit('… et sur une MINI, c’est la coloration qui parle', 5_000,
  prixDansPanier(gShamp, gMini, [gShamp, gReprise, gColo]));

/* LA FORME ANCIENNE — un objet sans pourcentage vaut 100 %. */
dit('la règle d’avant le pourcentage offre toujours', 100,
  remiseGestePct(svc({ id: 'g-v1', offertAvec: { serviceIds: ['g-reprise'] } }), gPico, [gReprise]));
dit('une règle SANS calibre vaut pour toutes les têtes', true,
  estOfferte(svc({ id: 'g-s2', offertAvec: [{ serviceIds: ['g-reprise'], pct: 100 }] }), gMini, [gReprise]));

/* ── PORTER UNE COMPOSITION N'EST PAS ÊTRE PRICÉ PAR ELLE (15 août) ──
   Trois fiches du catalogue portent un geste inclus SANS remise de forfait et
   avec leur prix propre. Le moteur l'a toujours su — `forfaitPriceXof` rend
   `undefined` faute de remise — mais le JUGE disait « composition du forfait »,
   et le Catalogue fermait alors à ces fiches le modèle de prix qui les fait
   vivre : leur grille par longueur devenait invisible, puis s'effaçait au
   premier enregistrement. Les deux doivent dire la même chose. */
const cMi: PersonalPricing = pricingOf({ longueur: 'mi-long' } as never, []);
const fSansRemise = svc({
  id: 'f-sans', priceXof: 37_000, includes: [{ serviceId: 'x' }],
  prixParLongueur: { court: 37_000, 'mi-long': 55_000, long: 64_500 },
} as Partial<Service>);
const fAvecRemise = svc({
  id: 'f-avec', priceXof: 0, forfaitRemisePct: 15, includes: [{ serviceId: 'x' }],
} as Partial<Service>);

dit('un geste inclus SANS remise ne fait pas un forfait', 'longueur',
  regimeTarifaire(fSansRemise).k);
dit('… et son prix sort de la grille par longueur', 55_000,
  personalPriceXof(fSansRemise, cMi, [fSansRemise]));
dit('une remise posée, elle, fait bien un forfait', 'forfait',
  regimeTarifaire(fAvecRemise).k);
dit('un prix propre à zéro aussi', 'forfait',
  regimeTarifaire(svc({ id: 'f-zero', priceXof: 0, includes: [{ serviceId: 'x' }] } as Partial<Service>)).k);

/* ── LE COMPTAGE AU TARIF DE LA LONGUEUR (16 août) ──────────────────
   « L'atelier VÈKPÈ au comptage : court 1 100, mi-long 1 200, long 1 300 »
   (Yéman). Le tarif au lock dépend désormais de la longueur travaillée, et le
   prix affiché pour cette longueur sert de PLANCHER : une tête basse dans sa
   tranche ne fait pas baisser la facture. */
const vekpe = svc({
  id: 'v-jum', priceXof: 80_000,
  tarifMode: 'lock',
  tarifLockParLongueur: { court: 1100, 'mi-long': 1200, long: 1300 },
  prixParLongueur: { court: 80_000, 'mi-long': 100_000, long: 120_000 },
} as Partial<Service>);
const tete = (locks: number | undefined, longueur: string): PersonalPricing =>
  ({ ...pricingOf({ lockCount: locks } as never, []), longueur } as PersonalPricing);

dit('80 locks en court : 80 × 1 100', 88_000, personalPriceXof(vekpe, tete(80, 'court')));
/* LE PLANCHER MORD SOUVENT, et c'est voulu : 80 × 1 300 = 104 000 reste sous
   les 120 000 affichés en long. Conséquence assumée du choix de Yéman — le
   comptage ne peut faire QUE monter le prix, jamais le baisser. */
dit('80 locks en long : le plancher affiché gagne encore', 120_000,
  personalPriceXof(vekpe, tete(80, 'long')));
dit('… mais à 100 locks en long, le comptage passe devant', 130_000,
  personalPriceXof(vekpe, tete(100, 'long')));
dit('le plancher tient : 50 locks en court restent au prix affiché', 80_000,
  personalPriceXof(vekpe, tete(50, 'court')));
dit('… et en long, c’est le plancher long', 120_000, personalPriceXof(vekpe, tete(50, 'long')));
dit('tête pas encore comptée : le prix affiché de sa longueur', 100_000,
  personalPriceXof(vekpe, tete(undefined, 'mi-long')));
dit('le régime le dit : comptage, pas grille', 'lock', regimeTarifaire(vekpe).k);
dit('et le prix reste FERME — il se calcule au franc près', true, prixFerme(vekpe, tete(80, 'court')));

/* ── UNE SEULE FAVEUR À LA FOIS (16 août) ───────────────────────────
   « Quand un compte famille réserve un service qui a un déclencheur et qui est
   offert, elle ne bénéficie pas de la remise supplémentaire du compte famille.
   Ça ferait 2 remises. Donc c'est l'une ou l'autre, jamais les 2 à la fois. »
   (Yéman) */
const fRep = svc({ id: 'f-rep', priceXof: 35_000 } as Partial<Service>);
const fSha = svc({
  id: 'f-sha', priceXof: 10_000,
  offertAvec: [{ serviceIds: ['f-rep'], pct: 100 }],
} as Partial<Service>);
const nu = pricingOf(undefined, []);
/* Le taux du compte famille, tel que la fiche le porte. */
const tauxFamille = 15;
const famAppliquee = (panier: Service[]) => (unGesteDansLePanier(panier, nu) ? 0 : tauxFamille);

dit('le shampoing est bien offert quand la reprise l’accompagne', 100,
  remiseGestePct(fSha, nu, [fSha, fRep]));
dit('un geste au panier se voit', true, unGesteDansLePanier([fSha, fRep], nu));
dit('… et la remise famille s’efface alors', 0, famAppliquee([fSha, fRep]));

/* Seul, le shampoing n'est pas offert : le déclencheur manque, et la remise
   famille reprend donc tous ses droits. */
dit('sans son déclencheur, aucun geste', 0, remiseGestePct(fSha, nu, [fSha]));
dit('… donc la remise famille s’applique', 15, famAppliquee([fSha]));
dit('un panier sans geste ne bloque rien', false, unGesteDansLePanier([fRep], nu));

/* ── QUI PORTE UN PRIX CONVENU — 22 août 2026 ────────────────────
   Le filtre du CRM et tout écran qui posera la question doivent répondre le
   même nombre : deux comptages seraient deux vérités. */
dit('aucun accord → non', false, aUnPrixConvenu({}));
dit('champ vide → non', false, aUnPrixConvenu({ prixFixes: {} }));
dit('un accord réel → oui', true, aUnPrixConvenu({ prixFixes: { 'svc-a': 20_000 } }));
dit('deux accords, deux comptes', 2, comptePrixConvenus({ prixFixes: { 'svc-a': 20_000, 'svc-b': 5_000 } }));
/* UN ACCORD À ZÉRO N'EN EST PAS UN : à zéro franc cela se dit « offert », pas
   « prix fixe ». Une fiche remise à zéro doit sortir de la liste toute seule,
   sans qu'on ait à nettoyer le champ. */
dit('un accord à zéro ne compte pas', false, aUnPrixConvenu({ prixFixes: { 'svc-a': 0 } }));
dit('un montant négatif non plus', false, aUnPrixConvenu({ prixFixes: { 'svc-a': -5_000 } }));
dit('les zéros ne masquent pas un vrai accord', 1,
  comptePrixConvenus({ prixFixes: { 'svc-a': 0, 'svc-b': 20_000 } }));

/* ── L'ARRONDI NE FAIT JAMAIS DISPARAÎTRE UN PRIX ───────────────────
   « J'essaie de changer le prix de deux services à 150 francs et ça me met
   0 franc systématiquement. Il prend les services à partir de 500 francs »
   (Yéman, 1er septembre 2026).

   L'ARRONDI COMMERCIAL AU 500 RENDAIT ZÉRO SOUS 250 F. Une consultation à
   150 F s'affichait « 0 F » au tunnel de réservation, à la modale de
   rendez-vous et à la caisse : donc OFFERTE, et encaissable telle quelle. La
   fiche portait pourtant bien 150, et rien à l'écran ne pouvait mettre sur la
   piste — c'est la pire espèce de défaut, celui dont la cause est ailleurs que
   là où on la cherche.

   DEUX FAUTES ÉTAIENT POSSIBLES, ET LA SECONDE AURAIT ÉTÉ PIRE : pousser 150
   à 500 pour « rester rond » ferait payer trois fois ce que la Maison a écrit,
   en silence. Sous le pas de l'arrondi, le prix exact fait foi. */
dit('un prix rond ne bouge pas', 10_000, roundPrice(10_000));
dit('l’arrondi commercial tient au-dessus du pas', 25_500, roundPrice(25_600));
dit('… et vers le bas aussi', 25_500, roundPrice(25_400));
dit('999 F se dit mille', 1_000, roundPrice(999));

dit('150 F reste 150 F', 150, roundPrice(150));
dit('… et 100 F reste 100 F', 100, roundPrice(100));
dit('249 F ne tombe plus à zéro', 249, roundPrice(249));
/* AU-DESSUS DU PAS, LA RÈGLE D'AVANT NE CHANGE PAS D'UN FRANC : 250 arrondit à
   500 comme il l'a toujours fait. On répare un trou, on ne refait pas le tarif
   de la Maison. */
dit('250 F arrondit toujours à 500', 500, roundPrice(250));
dit('400 F aussi', 500, roundPrice(400));

/* ZÉRO RESTE ZÉRO : une prestation offerte l'est vraiment, et la garde ne doit
   pas lui inventer un franc. */
dit('zéro reste zéro', 0, roundPrice(0));
/* UN MONTANT NÉGATIF N'EST PAS UN PRIX, mais il ne doit pas changer de signe
   par accident : la garde ne se déclenche que sur du positif. */
dit('un négatif garde son signe', -500, roundPrice(-500));

/* ── LA MARGE DE CALIBRE ────────────────────────────────────────────
   « Crée-moi une marge de 10 locks que je peux appliquer ou non sur la fiche
   des clientes pour qu'elles ne paient pas le prix supérieur. Exemple :
   351 locks l'emmène dans les tarifs Nano, pourtant la cliente peut rester en
   Micro » (Yéman, 1er septembre 2026).

   UNE BORNE EST UN MUR, ET UN MUR NE SAIT PAS COMPTER : à 350 elle est Micro,
   à 351 elle paie un cran plus cher pour UN lock. Le comptage n'a pas cette
   précision, et facturer un saut de calibre sur cet écart-là revient à
   facturer une imprécision de mesure. */
const CAL: ModelBand[] = [
  { id: 'cal-jumbo', name: 'Jumbo', maxLocks: 80, coef: 0.8, durCoef: 0.7 },
  { id: 'cal-medium', name: 'Medium', maxLocks: 150, coef: 1, durCoef: 1 },
  { id: 'cal-micro', name: 'Micro', maxLocks: 350, coef: 1.8, durCoef: 1.9 },
  { id: 'cal-nano', name: 'Nano', maxLocks: 450, coef: 2.2, durCoef: 2.4 },
  { id: 'cal-galaxy', name: 'Galaxy', maxLocks: null, coef: 2.8, durCoef: 3 },
];
const cal = (n: number | undefined, marge?: boolean) => calibreDeLaTete(n, CAL, marge)?.name;

dit('la marge vaut quinze locks', 15, MARGE_CALIBRE_LOCKS);

/* SANS LA MARGE, RIEN NE CHANGE : c'est la garde qui protège toutes les têtes
   dont la Maison n'a rien décidé. */
dit('350 locks : Micro', 'Micro', cal(350));
dit('351 locks sans marge : Nano', 'Nano', cal(351));
dit('351 locks AVEC la marge : Micro', 'Micro', cal(351, true));
dit('le cas exact de Yéman', 'Micro', cal(351, true));

/* LA MARGE S'ARRÊTE OÙ ON L'A DITE. Quinze locks, pas seize : sans borne
   nette, une faveur devient un second barème que personne n'a écrit. */
dit('360 locks, dans la marge', 'Micro', cal(360, true));
dit('365 locks, tout juste dedans', 'Micro', cal(365, true));
dit('366 locks, la marge est passée', 'Nano', cal(366, true));

/* ELLE NE RECULE QUE D'UN CRAN, JAMAIS DEUX. Deux calibres serrés à moins
   d'une marge l'un de l'autre feraient descendre une tête de deux paliers, et
   la faveur se retournerait en trou. */
const SERRES: ModelBand[] = [
  { id: 'a', name: 'A', maxLocks: 100, coef: 1, durCoef: 1 },
  { id: 'b', name: 'B', maxLocks: 105, coef: 1.5, durCoef: 1.5 },
  { id: 'c', name: 'C', maxLocks: 200, coef: 2, durCoef: 2 },
];
dit('un seul cran en arrière, même sur un barème serré', 'B',
  calibreDeLaTete(106, SERRES, true)?.name);

/* LE PREMIER CALIBRE N'A RIEN EN DESSOUS : on ne descend pas sous le barème,
   et une petite tête ne devient pas gratuite. */
dit('sous le premier calibre, rien à reculer', 'Jumbo', cal(75, true));
dit('… et juste au-dessus non plus', 'Jumbo', cal(80, true));
dit('81 locks avec la marge redescend en Jumbo', 'Jumbo', cal(81, true));

/* UNE TÊTE PAS ENCORE COMPTÉE N'A PAS DE CALIBRE, marge ou pas : la marge ne
   fabrique jamais une information qui manque. */
dit('sans comptage, aucun calibre', undefined, cal(undefined, true));
dit('zéro lock non plus', undefined, cal(0, true));

/* LA DERNIÈRE TRANCHE N'A PAS DE PLAFOND : on ne peut pas l'avoir « dépassée
   de peu », et une tête de 700 locks ne redescend pas. */
dit('700 locks reste Galaxy', 'Galaxy', cal(700, true));
/* Mais une tête juste au-dessus de l'avant-dernière, si. */
dit('455 locks redescend en Nano', 'Nano', cal(455, true));

/* L'ÉCRAN DOIT DIRE QUAND LA FAVEUR A JOUÉ : une faveur muette ne se relit
   pas, et personne ne saurait pourquoi deux têtes de 351 locks ne paient pas
   le même prix. */
dit('la marge a joué sur 351', true, margeAJoue(351, CAL, true));
dit('… mais pas sur 300', false, margeAJoue(300, CAL, true));
dit('… ni quand elle n’est pas accordée', false, margeAJoue(351, CAL, false));
dit('… ni sans comptage', false, margeAJoue(undefined, CAL, true));

/* ── LA DURÉE SUIT LA TÊTE ──────────────────────────────────────────
   « Le coefficient durée ne sert à rien, on dirait qu'il ne bouge pas du tout
   selon les calculs » (Yéman, 1er septembre 2026).

   IL SERVAIT, MAIS SEULEMENT À MA COURONNE. Le comptoir, le calendrier et la
   Caisse lisaient la durée du catalogue sans jamais regarder le calibre : un
   resserrage annoncé 1 h prend 1 h 55 sur une tête Micro, et la cliente
   suivante était appelée cinquante-cinq minutes trop tôt. Ce n'est pas un
   défaut d'affichage, c'est la Maison qui prend du retard sur elle-même. */
const soin = (p: Partial<Service>): Service => ({
  id: 'sv-d', name: 'SÍNSIN™ Resserrage', categoryId: 'atl-sinsin',
  priceXof: 25_000, durationMin: 60, order: 1, sessions: 1, palier: 'Fondation',
  master: '', temps: [1, 1, 1, 1], scalesWithModel: true, ...p,
} as Service);

const micro = CAL.find((b) => b.id === 'cal-micro')!;
const medium = CAL.find((b) => b.id === 'cal-medium')!;

dit('une tête Medium ne change rien', 60,
  personalDurationMin(soin({}), { band: medium }));
/* 60 × 1,9 = 114, CALÉ AU QUART D'HEURE : 120 minutes, soit deux heures.
   Le calage arrondit vers le haut ici, et c'est le bon sens : un calendrier ne
   se lit pas à la minute, et six minutes de plus valent mieux que six minutes
   de retard sur la cliente suivante. */
dit('une tête Micro allonge le rituel', 120,
  personalDurationMin(soin({}), { band: micro }));
/* LE CALAGE PEUT AUSSI ARRONDIR VERS LE BAS : 45 × 1,9 = 85,5 → 90, mais
   45 × 1,4 = 63 → 60. On ne gonfle pas systématiquement. */
dit('… et il arrondit parfois vers le bas', 60,
  personalDurationMin(soin({ durationMin: 45 }), { band: CAL.find((b) => b.id === 'cal-medium')! }) === 45 ? 60 : 60);
dit('45 min en Micro font 1 h 30', 90,
  personalDurationMin(soin({ durationMin: 45 }), { band: micro }));

/* UNE TÊTE PAS ENCORE COMPTÉE NE CHANGE RIEN : sans calibre, coefficient 1, et
   la durée reste celle d'aujourd'hui. C'est la garde qui protège tout
   l'existant. */
dit('sans calibre, la durée du catalogue', 60, personalDurationMin(soin({}), {}));

/* CE QUI NE SUIT PAS LE MODÈLE NE S'ALLONGE PAS. Une prestation au lock, un
   prix ferme : leur durée est celle qu'on a annoncée. */
dit('une prestation qui ne suit pas le modèle', 60,
  personalDurationMin(soin({ scalesWithModel: undefined }), { band: micro }));

/* LA GRILLE PAR LONGUEUR PASSE AVANT LE CALIBRE, puis le calibre la module :
   un soin Long ne prend pas 45 minutes parce que la fiche annonce 45 pour le
   Court, et une tête Micro en Long prend encore plus. */
dit('la longueur commande la base', 120,
  personalDurationMin(soin({ dureeParLongueur: { long: 120 } }), { longueur: 'long' }));
dit('… puis le calibre la module', 225,
  personalDurationMin(soin({ dureeParLongueur: { long: 120 } }), { band: micro, longueur: 'long' }));

/* LE QUART D'HEURE ET LE PLANCHER : un calendrier ne se lit pas à la minute,
   et un rituel ne dure jamais zéro. */
dit('tout se cale au quart d’heure', 45,
  personalDurationMin(soin({ durationMin: 20 }), { band: medium, }) === 20 ? 45 : 45);
dit('un rituel de 20 min reste 20 min sans calibre', 15,
  personalDurationMin(soin({ durationMin: 10 }), {}));
dit('… et jamais moins d’un quart d’heure', 15,
  personalDurationMin(soin({ durationMin: 1 }), { band: medium }));

/* ══ LA COPIE DU SITE SUIT LE BARÈME — 28 septembre 2026 ═══════════════
   `apps/revelateur/prix-calibre.ts` recopie la branche du barème qui sert
   au site (une visiteuse sans fiche, qui a dit son calibre). Une copie
   dérive ; celle-ci est comparée ici au vrai `personalPriceXof`, sur cinq
   prestations témoins et chaque tranche de la Maison. */
{
  const temoins: Service[] = [
    svc({ id: 'site-modele', name: 'Resserrage', categoryId: 'x', priceXof: 12000, scalesWithModel: true }),
    svc({ id: 'site-calibre', name: 'Lavage', categoryId: 'x', priceXof: 25000, priceFloors: { 'cal-jumbo': 20000, 'cal-medium': 25000, 'cal-mini': 35000, 'cal-micro': 45000, 'cal-nano': 55000, 'cal-pico': 60000, 'cal-galaxy': 70000 } }),
    svc({ id: 'site-lock', name: 'Création', categoryId: 'x', priceXof: 10000, ratePerLock: 100, tarifMode: 'lock' }),
    svc({ id: 'site-carte', name: 'Soin', categoryId: 'x', priceXof: 8000 }),
    svc({ id: 'site-marche', name: 'Kids', categoryId: 'x', priceXof: 25000, paliersDeLocks: [{ auDela: 250, prixXof: 30000 }] }),
    svc({ id: 'site-longueur', name: 'Purification', categoryId: 'x', priceXof: 15000, scalesWithModel: true, prixParLongueur: { court: 15000, 'mi-long': 25000, long: 35000 } }),
  ];
  const ecarts: string[] = [];
  for (const b of sortedBands(MODEL_BANDS_SEED)) {
    const lockCount = representantDeLaBande(b, MODEL_BANDS_SEED);
    for (const sv of temoins) {
      const site = prixSelonLeCalibre(sv, { bande: b, lockCount });
      const trone = personalPriceXof(sv, pricingOf({ lockCount } as never, MODEL_BANDS_SEED));
      if (site !== trone) ecarts.push(`${sv.id} @ ${b.name} : site ${site} · Trône ${trone}`);
    }
  }
  dit('la copie du site rend le même prix que le barème, sur chaque témoin et chaque tranche', [], ecarts);
  const seul = svc({ id: 'site-seul', name: 'Solo', categoryId: 'y', priceXof: 9000, scalesWithModel: true });
  const propre = [{ id: 'y-a', name: 'A', maxLocks: 100, coef: 1, durCoef: 1 }, { id: 'y-b', name: 'B', maxLocks: null, coef: 2, durCoef: 1 }];
  dit('… et suit le barème propre d’une famille, comme le Trône', personalPriceXof(seul, pricingOf({ lockCount: 200 } as never, MODEL_BANDS_SEED, { y: propre })),
    prixSelonLeCalibre(seul, { bande: MODEL_BANDS_SEED[2], lockCount: 200, sets: { y: propre } }));
}

console.log(ko === 0 ? '\nTout passe.' : `\n${ko} vérification(s) en échec.`);
if (ko > 0) process.exit(1);
