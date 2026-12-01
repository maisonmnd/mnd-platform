/* LA CENTRALE D'ACHAT, ÉPROUVÉE — `node scripts/verifie-la-centrale.mjs`.

   Le calcul de `src/shared/centrale-d-achat-pur.ts` : un emballage mal
   converti ferait compter douze flacons pour douze litres ; un frais mal
   partagé ferait mentir le coût de chaque unité ; une comparaison au prix
   affiché ferait choisir l'offre qui coûte le plus une fois arrivée. */
import {
  unitesParColis, facteurEntre, uniteNormale, unitesDites, enXof, prixColisPour, colisPourBesoin,
  partageAuFranc, calculeScenario, jugeLesOffres, proposeLesStrategies,
  attributsDe, attributsInvalides, variantesDe, doublonsProbables, champHonnete, aCompleter,
  amortissement, sousGarantie, finDeGarantie, prochainEntretien, besoinsDuPlanning, coutMoyenPondere, coutAuReel, correctionDuStock, familleDeLUsage, planDApprobation, echeancesDuBon, fiabiliteLue,
  type Scenario, type Offre, type ContexteChoix, type Besoin, type Categorie, type BrouillonProduit,
} from '../src/shared/centrale-d-achat-pur';
import {
  lisUnNombre, deviseLue, consigneDuCatalogue, lisLeCatalogue, emballageDuBrouillon, chainesPartagees, lignesDeLaFeuille, texteBorne,
} from '../src/shared/centrale-catalogue-pur';
import {
  resteAPayer, etapeDeLAchat, etapeDite, natureDuBouton, ficheDuNom, lignesDeLaGrille, nomDeLaCase, modeleIdDe, type Grille,
  paquetsPourLaTete, quantitePourLaTete, locksComptes,
} from '../src/shared/achats-simples-pur';

let ko = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom} → ${JSON.stringify(obtenu)}`);
  if (!ok) console.log(`       attendu ${JSON.stringify(attendu)}`);
};
const vrai = (nom: string, v: boolean) => dit(nom, true, v);

/* ── ① LES UNITÉS ET L'EMBALLAGE ────────────────────────────────────── */
dit('litre vers millilitre', 1000, facteurEntre('L', 'ml'));
dit('kilo vers gramme', 1000, facteurEntre('kg', 'g'));
dit('un poids ne devient pas un volume', null, facteurEntre('g', 'ml'));
dit('deux unités de compte ne se convertissent pas seules', null, facteurEntre('carton', 'pièce'));
dit('« Pièces » se lit pièce', 'pièce', uniteNormale('Pièces'));

const shampoing = unitesParColis({ unite: 'carton', contient: [{ quantite: 12, unite: 'flacon' }, { quantite: 1, unite: 'L' }] }, 'ml');
dit('un carton de 12 flacons d’un litre : 12 000 ml', { ok: true, unites: 12000, chemin: `1 carton = 12 flacon = 12 l = ${(12000).toLocaleString('fr-FR')} ml` }, shampoing);
dit('un carton de 10 boîtes de 50 gants : 500 pièces',
  { ok: true, unites: 500, chemin: '1 carton = 10 boîte = 500 pièce' },
  unitesParColis({ unite: 'carton', contient: [{ quantite: 10, unite: 'boîte' }, { quantite: 50, unite: 'pièce' }] }, 'pièce'));
dit('la fiche se compte au paquet, le fournisseur vend le paquet : 1',
  { ok: true, unites: 1, chemin: '1 paquet' }, unitesParColis({ unite: 'paquet', contient: [] }, 'paquet'));
const casse = unitesParColis({ unite: 'carton', contient: [{ quantite: 12, unite: 'flacon' }] }, 'ml');
vrai('une chaîne qui s’arrête au flacon pour une fiche en ml est refusée', !casse.ok);
dit('… et elle dit ce qui manque', 'La chaîne s’arrête en « flacon », la fiche se compte en « ml » : il manque ce que contient un flacon.', casse.ok ? '' : casse.raison);
vrai('un sac de 5 kg pour une fiche en ml est refusé', !unitesParColis({ unite: 'sac', contient: [{ quantite: 5, unite: 'kg' }] }, 'ml').ok);
dit('500 g en kg : 0,5 kg', 0.5, (unitesParColis({ unite: 'pot', contient: [{ quantite: 500, unite: 'g' }] }, 'kg') as { unites: number }).unites);

dit('40 paquets, au pluriel', '40 paquets', unitesDites(40, 'paquet'));
dit('une mesure ne prend pas de s', `${(6000).toLocaleString('fr-FR')} ml`, unitesDites(6000, 'ml'));
dit('un seul reste au singulier', '1 pièce', unitesDites(1, 'pièce'));
dit('les rouleaux', '3 rouleaux', unitesDites(3, 'rouleau'));

/* ── LES DEVISES ─────────────────────────────────────────────────────── */
dit('le franc ne demande pas de taux', { ok: true, xof: 1000 }, enXof(1000, 'XOF', {}));
dit('le dollar au taux figé du scénario', { ok: true, xof: 6010 }, enXof(10, 'USD', { USD: 601 }));
dit('un taux absent est une erreur dite, jamais un 1', { ok: false, raison: 'Il manque le taux du CNY pour ce scénario.' }, enXof(10, 'cny', {}));

/* ── LES PALIERS, LE MINIMUM, LE MULTIPLE ───────────────────────────── */
const paliers = { prixColis: 10, paliers: [{ aPartirDe: 100, prixColis: 8 }, { aPartirDe: 50, prixColis: 9 }] };
dit('sous le premier palier : le prix de base', 10, prixColisPour(paliers, 49));
dit('au palier de 50 : 9', 9, prixColisPour(paliers, 50));
dit('au palier de 100, même déclaré dans le désordre : 8', 8, prixColisPour(paliers, 120));
dit('besoin 25 pièces, colis de 12 : 3 colis', 3, colisPourBesoin({}, 25, 12));
dit('… avec un minimum de 5 colis : 5', 5, colisPourBesoin({ moq: 5 }, 25, 12));
dit('… par multiples de 4 : 8', 8, colisPourBesoin({ moq: 5, multiple: 4 }, 25, 12));
dit('juste le compte : 24 pièces en colis de 12 font 2 colis, pas 3', 2, colisPourBesoin({}, 24, 12));

/* ── ② LE PARTAGE AU FRANC PRÈS ─────────────────────────────────────── */
dit('1 000 F en trois parts égales : 334 + 333 + 333', [334, 333, 333], partageAuFranc(1000, [1, 1, 1]));
dit('la somme des parts rend le frais exact', 77777, (partageAuFranc(77777, [3.3, 1.1, 7.9, 0.4]) ?? []).reduce((a, b) => a + b, 0));
dit('un poids nul ne reçoit rien', [1000, 0], partageAuFranc(1000, [5, 0]));
dit('rien sur quoi partager : null', null, partageAuFranc(1000, [0, 0]));
dit('un avoir se partage aussi, au franc près', -1000, (partageAuFranc(-1000, [1, 1, 1]) ?? []).reduce((a, b) => a + b, 0));

/* ── LE COÛT DE REVIENT D'UN IMPORT ─────────────────────────────────
   Deux lignes en dollars, un fret au poids, une assurance à la valeur, la
   douane à 20 % de la CAF, un transitaire à la quantité. */
const scenario: Scenario = {
  id: 's1', nom: 'Chouchous et brosses', taux: { USD: 600 },
  envois: [{ id: 'e1', nom: 'Envoi de Guangzhou' }],
  lignes: [
    { id: 'l1', libelle: 'Chouchous satin', uniteStock: 'pièce', fournisseurId: 'f1', emballage: { unite: 'carton', contient: [{ quantite: 100, unite: 'pièce' }] }, colis: 2, prixColis: 50, devise: 'USD', usage: 'revente', envoiId: 'e1', poidsColisKg: 4, prixVenteUnitaireXof: 2500 },
    { id: 'l2', libelle: 'Brosses à démêler', uniteStock: 'pièce', fournisseurId: 'f1', emballage: { unite: 'carton', contient: [{ quantite: 50, unite: 'pièce' }] }, colis: 1, prixColis: 100, devise: 'USD', remisePct: 10, usage: 'usage_pro', envoiId: 'e1', poidsColisKg: 12 },
  ],
  frais: [
    { id: 'fr1', nature: 'transport_international', libelle: 'Fret aérien', montant: 200000, devise: 'XOF', portee: { type: 'envoi', id: 'e1' }, cle: 'poids' },
    { id: 'fr2', nature: 'assurance', libelle: 'Assurance', montant: 10, devise: 'USD', portee: { type: 'tout' }, cle: 'valeur' },
    { id: 'fr3', nature: 'douane', libelle: 'Droits et taxes', pourcent: 20, base: 'caf', portee: { type: 'tout' }, cle: 'valeur' },
    { id: 'fr4', nature: 'transit', libelle: 'Transitaire', montant: 25000, devise: 'XOF', portee: { type: 'tout' }, cle: 'quantite' },
  ],
};
const r = calculeScenario(scenario);
const l1 = r.lignes[0]; const l2 = r.lignes[1];
dit('marchandise ligne 1 : 2 × 50 $ × 600', 60000, l1.marchandiseXof);
dit('marchandise ligne 2 : 100 $ moins 10 %', 54000, l2.marchandiseXof);
dit('… et la remise se dit', 6000, l2.remiseXof);
dit('le fret au poids : 8 kg contre 12 kg', [80000, 120000], [l1.frais.transport_international, l2.frais.transport_international]);
dit('l’assurance à la valeur, au franc près', 6000, (l1.frais.assurance ?? 0) + (l2.frais.assurance ?? 0));
dit('la douane sur la CAF (marchandise + fret + assurance) de la ligne 1', Math.round((60000 + 80000 + (l1.frais.assurance ?? 0)) * 0.2), l1.frais.douane);
dit('le transitaire à la quantité : 200 pièces contre 50', [20000, 5000], [l1.frais.transit, l2.frais.transit]);
dit('le total est la marchandise et tous les frais', r.marchandiseXof + r.fraisXof, r.totalXof);
dit('chaque frais en montant se retrouve en entier', 200000 + 6000 + 25000, (r.fraisParNature.transport_international ?? 0) + (r.fraisParNature.assurance ?? 0) + (r.fraisParNature.transit ?? 0));
dit('le coût d’un chouchou arrivé', Math.round(l1.totalXof / 200), Math.round(l1.parUniteXof ?? 0));
vrai('la marge d’un chouchou se lit contre son prix de vente', l1.margePct === Math.round(((2500 - (l1.parUniteXof ?? 0)) / 2500) * 100));
dit('aucune alerte sur un scénario complet', [], r.alertes);
dit('tout est payé en dollars : l’exposition au change', 114000, r.enDeviseXof);

/* Un poids manquant ne devient pas zéro : le fret au poids refuse et se dit. */
const sansPoids = calculeScenario({ ...scenario, lignes: scenario.lignes.map((l) => (l.id === 'l2' ? { ...l, poidsColisKg: undefined } : l)) });
vrai('sans le poids d’une ligne, le fret au poids refuse', sansPoids.alertes.some((a) => a.niveau === 'erreur' && a.fraisId === 'fr1'));
dit('… et il reste « non réparti », pas effacé', 200000, sansPoids.nonRepartiXof);
const sansTaux = calculeScenario({ ...scenario, taux: {} });
vrai('sans le taux du dollar, la ligne est en erreur', sansTaux.alertes.some((a) => a.niveau === 'erreur' && a.ligneId === 'l1'));
const manuel = calculeScenario({
  ...scenario,
  frais: [{ id: 'm', nature: 'inspection', libelle: 'Inspection', montant: 9000, devise: 'XOF', portee: { type: 'lignes', ids: ['l1', 'l2'] }, cle: 'manuel', parts: { l1: 2, l2: 1 } }],
});
dit('à la main : deux parts contre une', [6000, 3000], manuel.lignes.map((l) => l.frais.inspection));

/* ── ③ ④ COMPARER ET CHOISIR ──────────────────────────────────────────
   Le shampoing : une offre locale chère au litre, une offre chinoise moins
   chère affichée mais lourde ; les chouchous : seulement à l'international. */
const ctx: ContexteChoix = {
  jour: '2026-11-29', taux: { USD: 600 },
  fournisseurs: [
    { id: 'loc', nom: 'Tout Mèches', origine: 'locale', fiabilite: 0.95, livraisonXof: 2000 },
    { id: 'cn1', nom: 'Guangzhou Satin', origine: 'internationale', pays: 'Chine', fiabilite: 0.8, acomptePct: 30 },
    { id: 'cn2', nom: 'Yiwu Hair', origine: 'internationale', pays: 'Chine', acomptePct: 50 },
  ],
  modes: [
    { id: 'air', nom: 'Avion', fixeXof: 30000, parKgXof: 6000, delaiJours: 10 },
    { id: 'mer', nom: 'Bateau', fixeXof: 90000, parKgXof: 800, delaiJours: 45 },
  ],
  douanePct: 20, transitXof: 25000, groupageParFournisseurXof: 15000, banquePct: 2,
};
const offres: Offre[] = [
  { id: 'o-sh-loc', produitId: 'sh', fournisseurId: 'loc', emballage: { unite: 'flacon', contient: [{ quantite: 500, unite: 'ml' }] }, prixColis: 3500, devise: 'XOF', delaiJours: 0, qualite: 4, dateDevis: '2026-10-31' },
  { id: 'o-sh-cn', produitId: 'sh', fournisseurId: 'cn2', emballage: { unite: 'carton', contient: [{ quantite: 24, unite: 'flacon' }, { quantite: 500, unite: 'ml' }] }, prixColis: 60, devise: 'USD', moq: 2, delaiJours: 7, poidsColisKg: 14, dateDevis: '2026-11-20' },
  { id: 'o-ch-cn1', produitId: 'ch', fournisseurId: 'cn1', emballage: { unite: 'lot', contient: [{ quantite: 50, unite: 'pièce' }] }, prixColis: 30, devise: 'USD', moq: 4, delaiJours: 15, poidsColisKg: 1.5, qualite: 5, dateDevis: '2026-11-28', valableJusquAu: '2026-12-28' },
  { id: 'o-ch-cn2', produitId: 'ch', fournisseurId: 'cn2', emballage: { unite: 'lot', contient: [{ quantite: 100, unite: 'pièce' }] }, prixColis: 45, devise: 'USD', moq: 3, delaiJours: 10, poidsColisKg: 3, qualite: 3, dateDevis: '2026-10-01', valableJusquAu: '2026-11-01' },
];
const besoins: Besoin[] = [
  { produitId: 'sh', libelle: 'Shampoing mentholé', uniteStock: 'ml', unites: 10000, usage: 'consommation', prixHabituelXof: 7 },
  { produitId: 'ch', libelle: 'Chouchous satin', uniteStock: 'pièce', unites: 200, usage: 'revente', prixVenteUnitaireXof: 2500, prixHabituelXof: 600 },
];
const jugees = jugeLesOffres(besoins[0], offres, ctx);
dit('le shampoing local : 20 flacons pour 10 litres', 20, jugees.find((j) => j.offre.id === 'o-sh-loc')?.colis);
dit('le shampoing chinois : le minimum fait 2 cartons, 24 litres', [2, 24000], [jugees.find((j) => j.offre.id === 'o-sh-cn')?.colis, jugees.find((j) => j.offre.id === 'o-sh-cn')?.unites]);
vrai('le prix affiché chinois est le plus bas…', (jugees.find((j) => j.offre.id === 'o-sh-cn')?.affiche ?? 99) < (jugees.find((j) => j.offre.id === 'o-sh-loc')?.affiche ?? 0));
dit('… mais arrivé au salon, le local passe devant', 'o-sh-loc', jugees[0].offre.id);

const strategies = proposeLesStrategies(besoins, offres, ctx);
const s = (cle: string) => strategies.find((x) => x.cle === cle);
vrai('six stratégies au plus, le moins cher toujours là', !!s('moins_cher') && strategies.length <= 6);
vrai('le moins cher ne coûte pas plus qu’aucune autre qui couvre tout', strategies.filter((x) => x.couvert).every((x) => x.totalXof >= (s('moins_cher')?.totalXof ?? 0)));
vrai('une stratégie qui ne couvre pas tout le dit', s('local')?.couvert === false);
dit('le moins cher prend le shampoing local', 'o-sh-loc', s('moins_cher')?.affectations.find((a) => a.besoin.produitId === 'sh')?.offre.id);
dit('le moins cher prend les chouchous qui ne sont pas périmés', 'o-ch-cn1', s('moins_cher')?.affectations.find((a) => a.besoin.produitId === 'ch')?.offre.id);
dit('tout en local ne couvre pas les chouchous', ['Chouchous satin'], s('local')?.manque);
vrai('le plus rapide n’est jamais plus lent que le moins cher', (s('plus_rapide')?.delaiJours ?? 99) <= (s('moins_cher')?.delaiJours ?? 0));
vrai('l’économie se dit contre le prix habituel', s('moins_cher')?.economieXof === 10000 * 7 + 200 * 600 - (s('moins_cher')?.totalXof ?? 0));
const sansHabitude = proposeLesStrategies([besoins[0], { ...besoins[1], prixHabituelXof: undefined }], offres, ctx).find((x) => x.cle === 'moins_cher')!;
vrai('un produit jamais acheté n’efface pas l’économie des autres', sansHabitude.economieXof != null);
dit('l’avion des chouchous ne pèse pas sur le shampoing local', 10000 * 7 - (20 * 3500 + 2000), sansHabitude.economieXof);
vrai('… et la raison dit ce qu’elle ne compte pas', sansHabitude.raisons.some((t) => t.includes('Chouchous satin : jamais acheté') || t.includes('ne compte pas Chouchous satin')));
vrai('un fournisseur jamais commandé porte son risque', strategies.some((x) => x.risques.some((t) => t.startsWith('Yiwu Hair : jamais commandé'))));
vrai('payer en dollars porte le risque du change', (s('moins_cher')?.risques ?? []).some((t) => t.includes('USD')));
vrai('les acomptes de 30 % font sortir moins à la commande que le total', (s('moins_cher')?.aLaCommandeXof ?? 0) < (s('moins_cher')?.totalXof ?? 0));
/* Deux fournisseurs chinois forcés (le shampoing chez l'un, les chouchous
   chez l'autre) : un seul envoi, un transitaire, un groupage de plus. */
const deuxChinois = proposeLesStrategies(besoins, offres.filter((o) => o.id === 'o-sh-cn' || o.id === 'o-ch-cn1'), ctx);
const groupe = deuxChinois.find((x) => x.cle === 'moins_cher')!;
dit('deux fournisseurs chinois, un seul envoi : un groupage de plus', 15000 + 25000, groupe.autresFraisXof - Math.round((groupe.marchandiseXof * 2) / 100));
/* Libre de choisir, la recherche voit que les chouchous de Yiwu, même un peu
   plus chers, évitent le groupage : un seul fournisseur international. */
const toutChinois = proposeLesStrategies(besoins, offres.filter((o) => o.fournisseurId !== 'loc'), ctx).find((x) => x.cle === 'moins_cher')!;
vrai('libre, la recherche peut préférer un seul expéditeur au moins cher affiché', toutChinois.totalXof <= groupe.totalXof);
const devisPerimes = proposeLesStrategies([besoins[1]], offres.filter((o) => o.id === 'o-ch-cn2'), ctx);
vrai('un devis périmé reste comparé, mais porte son risque', devisPerimes[0].risques.some((t) => t.includes('a expiré')));
vrai('un minimum qui fait trop acheter porte son risque', devisPerimes[0].risques.some((t) => t.includes('minimum de commande')));
dit('les mêmes données rendent les mêmes stratégies', JSON.stringify(strategies.map((x) => [x.cle, x.totalXof])), JSON.stringify(proposeLesStrategies(besoins, offres, ctx).map((x) => [x.cle, x.totalXof])));

/* La recherche au-delà de 20 000 combinaisons ne s'arrête pas en route. */
const beaucoup: Besoin[] = Array.from({ length: 6 }, (_, i) => ({ produitId: `p${i}`, libelle: `P${i}`, uniteStock: 'pièce', unites: 10, usage: 'consommation' }));
const offresBeaucoup: Offre[] = beaucoup.flatMap((b, i) => Array.from({ length: 7 }, (_, k) => ({
  id: `o${i}-${k}`, produitId: b.produitId, fournisseurId: k % 2 ? 'loc' : 'cn1',
  emballage: { unite: 'pièce', contient: [] }, prixColis: 100 + ((i * 7 + k * 13) % 17) * 10, devise: 'XOF', poidsColisKg: 0.1, dateDevis: '2026-11-01',
})));
const grand = proposeLesStrategies(beaucoup, offresBeaucoup, ctx);
vrai('plus de 100 000 combinaisons : une réponse, couverte', !!grand.find((x) => x.cle === 'moins_cher')?.couvert);

/* ── LES CATÉGORIES ET LEURS ATTRIBUTS ──────────────────────────────── */
const cats: Categorie[] = [
  { id: 'cap', nom: 'Capillaire', attributs: [{ cle: 'marque', nom: 'Marque', type: 'texte' }] },
  { id: 'mec', parentId: 'cap', nom: 'Mèches', attributs: [
    { cle: 'longueur', nom: 'Longueur', type: 'nombre', unite: 'cm', requis: true, variante: true },
    { cle: 'diametre', nom: 'Diamètre', type: 'nombre', unite: 'mm' },
    { cle: 'couleur', nom: 'Couleur', type: 'choix', choix: ['1', '1B', '2', '4', '350'], variante: true },
  ] },
  { id: 'eqp', nom: 'Équipement', attributs: [{ cle: 'garantie', nom: 'Garantie', type: 'nombre', unite: 'mois' }] },
];
dit('les mèches héritent de la marque', ['marque', 'longueur', 'diametre', 'couleur'], attributsDe('mec', cats).map((a) => a.cle));
dit('l’équipement ne connaît pas le diamètre', ['garantie'], attributsDe('eqp', cats).map((a) => a.cle));
dit('ce qui manque et ce qui ne va pas', ['Longueur : à renseigner.', 'Couleur : « vert » n’est pas dans la liste.'], attributsInvalides(attributsDe('mec', cats), { couleur: 'vert' }));
dit('deux longueurs, deux couleurs : quatre variantes', 4, variantesDe([{ cle: 'longueur', valeurs: ['50', '60'] }, { cle: 'couleur', valeurs: ['1', '1B'] }]).length);

/* ── LES BROUILLONS ET LES DOUBLONS ─────────────────────────────────── */
dit('un champ lu sans source n’a pas été lu', { valeur: null, source: null }, champHonnete({ valeur: '12 $' }, (v) => String(v)));
dit('un champ lu avec sa page est gardé', { valeur: 12, source: 'page 3' }, champHonnete({ valeur: '12', source: 'page 3' }, (v) => Number(v)));
const vide = { valeur: null, source: null };
const brouillon: BrouillonProduit = {
  id: 'b1', documentId: 'd1', nom: { valeur: 'Gel Eco Styler', source: 'p1' }, reference: vide, categorie: vide, attributs: {},
  prix: vide, devise: vide, emballage: { valeur: 'carton', source: 'p1' }, quantiteParColis: vide, moq: vide, image: vide,
};
dit('le brouillon dit ce qu’il reste à compléter', ['le prix', 'la devise', 'la quantité par colis'], aCompleter(brouillon));
const fiches = [
  { id: 'a', nom: 'Gel Eco Styler Krystal 236 ml', reference: 'ES-236', fournisseurId: 'loc' },
  { id: 'b', nom: 'Mèches X-Pression Super Braid', attributs: { couleur: '1' } },
];
dit('la même référence chez le même fournisseur : la même offre', 'meme_reference', doublonsProbables({ nom: 'Eco Styler', reference: 'es 236', fournisseurId: 'loc' }, fiches)[0]?.force);
dit('un nom presque identique : à lier', 'a', doublonsProbables({ nom: 'Gel Éco Styler Krystal 236ml' }, fiches)[0]?.ficheId);
dit('« 236ml » et « 236 ml » : le même nom, très proche', 'tres_proche', doublonsProbables({ nom: 'Gel Éco Styler Krystal 236ml' }, fiches)[0]?.force);
dit('pour un import, le poids du colis est exigé', ['le prix', 'la devise', 'la quantité par colis', 'le poids du colis'], aCompleter(brouillon, { poidsRequis: true }));
dit('une autre couleur n’est pas un doublon', [], doublonsProbables({ nom: 'Mèches X-Pression Super Braid', attributs: { couleur: '1B' } }, fiches, ['couleur']));

/* ── ⑤ LE CYCLE ─────────────────────────────────────────────────────── */
dit('le coût moyen : 10 en rayon à 100, 10 qui arrivent à 200 → 150', 150, coutMoyenPondere(10, 100, 10, 200));
dit('une réserve vide prend le prix qui arrive', 200, coutMoyenPondere(0, 100, 10, 200));
dit('une fiche sans prix prend le prix qui arrive', 1.6, coutMoyenPondere(40, 0, 10, 1.6));
dit('un cadeau du fournisseur ne fait pas baisser le reste', 100, coutMoyenPondere(10, 100, 5, 0));
dit('un stock négatif (vendu avant d’être compté) prend le prix qui arrive', 200, coutMoyenPondere(-3, 100, 10, 200));
dit('la revente fait une fiche Revente', 'revente', familleDeLUsage('revente'));
dit('l’investissement fait une fiche Équipement', 'equipement', familleDeLUsage('investissement'));
dit('le marketing fait une fiche Fourniture', 'fourniture', familleDeLUsage('marketing'));
const plan = planDApprobation(scenario);
dit('approuver fait un bon par fournisseur', 1, plan.bons.length);
dit('… ses lignes en unités de stock', [200, 50], plan.bons[0].lignes.map((l) => l.quantite));
dit('… au prix de la marchandise seule', 300, plan.bons[0].lignes[0].prixUnitaireXof);
dit('… et au coût de revient, frais compris', Math.round((l1.totalXof / 200) * 100) / 100, plan.bons[0].lignes[0].coutRevientUnitaireXof);
dit('rien ne bloque un scénario complet', [], plan.erreurs);
vrai('un frais non réparti bloque l’approbation', planDApprobation({ ...scenario, lignes: scenario.lignes.map((l) => (l.id === 'l2' ? { ...l, poidsColisKg: undefined } : l)) }).erreurs.length > 0);
vrai('un taux manquant bloque l’approbation', planDApprobation({ ...scenario, taux: {} }).erreurs.some((t) => t.includes('taux')));
vrai('un panier vide ne s’approuve pas', planDApprobation({ ...scenario, lignes: [], frais: [] }).erreurs.includes('Le panier est vide.'));
dit('30 % d’acompte : l’acompte, puis le solde', [{ quoi: 'Acompte 30 %', xof: 30000 }, { quoi: 'Solde', xof: 70000 }], echeancesDuBon(100000, 30));
dit('sans acompte dit, tout à la commande', [{ quoi: 'Paiement', xof: 100000 }], echeancesDuBon(100000, undefined));
dit('la fiabilité : 97 conformes sur 100', 0.97, fiabiliteLue([{ quantiteRecue: 97, defectueux: 3 }]));
dit('rien de reçu : inconnue, pas parfaite', null, fiabiliteLue([{ quantiteRecue: 0 }]));

/* ── LE COÛT DE REVIENT AU RÉEL ──────────────────────────────────────── */
const sansReel = coutAuReel(scenario, []);
dit('sans frais réel payé, le réel est l’estimé', [r.totalXof, [0, 0]], [sansReel.reelXof, sansReel.lignes.map((l) => l.ecartXof)]);
const fretReel = coutAuReel(scenario, [{ nature: 'transport_international', xof: 230000, fournisseurId: 'f1' }]);
dit('le fret réel : 30 000 F de plus, au poids comme l’estimé (8 kg contre 12)', [12000, 18000], fretReel.lignes.map((l) => l.ecartXof));
dit('… le total au réel', r.totalXof + 30000, fretReel.reelXof);
dit('… le chouchou au réel, à l’unité', Math.round(((l1.totalXof + 12000) / 200) * 100) / 100, fretReel.lignes[0].parUniteReelXof);
dit('… la nature se lit : estimé, payé, écart', [{ nature: 'transport_international', estimeXof: 200000, reelXof: 230000, ecartXof: 30000 }], fretReel.natures);
const moinsCher = coutAuReel(scenario, [{ nature: 'transit', xof: 15000 }]);
dit('un frais réel moins cher que l’estimé fait baisser le coût, à la quantité', [-8000, -2000], moinsCher.lignes.map((l) => l.ecartXof));
const imprevu = coutAuReel(scenario, [{ nature: 'inspection', xof: 6000, fournisseurId: 'f1' }]);
dit('un frais imprévu se répartit à la valeur, au franc près', [6000, true], [imprevu.lignes.reduce((t, l) => t + l.ecartXof, 0), imprevu.lignes[0].ecartXof > imprevu.lignes[1].ecartXof]);
dit('deux paiements du même frais s’additionnent', [12000, 18000], coutAuReel(scenario, [{ nature: 'transport_international', xof: 200000 }, { nature: 'transport_international', xof: 30000 }]).lignes.map((l) => l.ecartXof));
dit('la correction du stock : tout reçu encore en rayon', { differenceXof: 10000, absorbeXof: 10000, nonAbsorbeXof: 0, nouveauPrixXof: 1100 },
  correctionDuStock({ recues: 100, valeurEntreeXof: 100000, parUniteReelXof: 1100, stock: 100, prixAchatXof: 1000 }));
dit('… la moitié déjà partie : seule la moitié en rayon se corrige, à son vrai coût', { differenceXof: 10000, absorbeXof: 5000, nonAbsorbeXof: 5000, nouveauPrixXof: 1100 },
  correctionDuStock({ recues: 100, valeurEntreeXof: 100000, parUniteReelXof: 1100, stock: 50, prixAchatXof: 1000 }));
dit('… tout parti : rien à corriger en rayon, l’écart est dit', { differenceXof: 10000, absorbeXof: 0, nonAbsorbeXof: 10000, nouveauPrixXof: 1000 },
  correctionDuStock({ recues: 100, valeurEntreeXof: 100000, parUniteReelXof: 1100, stock: 0, prixAchatXof: 1000 }));
dit('… rien reçu encore : rien à corriger', { differenceXof: 0, absorbeXof: 0, nonAbsorbeXof: 0, nouveauPrixXof: 1000 },
  correctionDuStock({ recues: 0, valeurEntreeXof: 0, parUniteReelXof: 1100, stock: 40, prixAchatXof: 1000 }));

/* ── LA LECTURE DES CATALOGUES ─────────────────────────────────────── */
dit('les nombres comme on les écrit', [1200, 12.5, 12.5, 3500, 1200, 1200000, 1234.5, null],
  ['1 200', '12,50', '$12.5', '3 500 F', '1,200', '1.200.000', '1.234,5', 'sur devis'].map(lisUnNombre));
dit('les devises ramenées à leur code', ['XOF', 'XOF', 'USD', 'CNY', null], ['F CFA', 'fcfa', '$', 'rmb', 'cauris'].map(deviseLue));
vrai('la consigne interdit d’inventer', consigneDuCatalogue({ fiches: [], nature: 'pages' }).includes('N’INVENTE RIEN'));
const rendu = {
  produits: [
    { nom: { valeur: 'Satin scrunchie Indigo XL', source: 'page 1' }, prix: { valeur: '95', source: 'page 2' }, devise: { valeur: 'USD', source: 'page 2' },
      emballage: { valeur: 'lots', source: 'page 2' }, quantiteParColis: { valeur: '50', source: 'page 2' }, uniteStock: { valeur: 'pcs', source: 'page 2' },
      poids: { valeur: '1.1', source: '' }, moq: { valeur: '2', source: 'page 2' }, attributs: { Couleur: { valeur: 'indigo', source: 'page 1' }, logo: { valeur: '', source: '' } } },
    { nom: { valeur: '', source: '' }, prix: { valeur: '10', source: 'page 3' } },
  ],
  remarques: ['À partir de 4 lots : 88 $.'],
};
const lu = lisLeCatalogue(rendu, 'd1');
dit('une ligne sans nom ne fait pas de brouillon', 1, lu.brouillons.length);
const b0 = lu.brouillons[0];
dit('le prix, la devise, l’emballage lus avec leur source', [95, 'page 2', 'USD', 'lot', 50, 'pièce', 2], [b0.prix.valeur, b0.prix.source, b0.devise.valeur, b0.emballage.valeur, b0.quantiteParColis.valeur, b0.uniteStock?.valeur, b0.moq.valeur]);
dit('un poids rendu sans source n’a pas été lu', { valeur: null, source: null }, b0.poids);
dit('les attributs sans source tombent, les autres se rangent', { couleur: { valeur: 'indigo', source: 'page 1' } }, b0.attributs);
dit('les remarques restent', ['À partir de 4 lots : 88 $.'], lu.remarques);
dit('quarante produits au plus', 40, lisLeCatalogue({ produits: Array.from({ length: 45 }, (_, i) => ({ nom: { valeur: `P${i}`, source: 'p' } })) }, 'd').brouillons.length);
dit('un rendu illisible ne casse rien', { brouillons: [], remarques: [] }, lisLeCatalogue('pas un objet', 'd'));
dit('l’emballage d’un brouillon : un lot de 50 pièces', { unite: 'lot', contient: [{ quantite: 50, unite: 'pièce' }] }, emballageDuBrouillon(b0));
dit('… une pièce vendue à la pièce ne contient rien', { unite: 'pièce', contient: [] }, emballageDuBrouillon({ emballage: { valeur: 'pièce', source: 'l2' }, quantiteParColis: { valeur: 1, source: 'l2' }, uniteStock: { valeur: null, source: null } }));
dit('… sans quantité par colis, on ne devine pas', null, emballageDuBrouillon({ ...b0, quantiteParColis: { valeur: null, source: null } }));
const partagees = chainesPartagees('<sst><si><t>Produit</t></si><si><t>Prix</t></si><si><r><t>Gel </t></r><r><t>Eco &amp; Styler</t></r></si></sst>');
dit('les chaînes partagées d’un classeur', ['Produit', 'Prix', 'Gel Eco & Styler'], partagees);
dit('une feuille devient des lignes de texte', ['Produit\tPrix', 'Gel Eco & Styler\t16200'],
  lignesDeLaFeuille('<sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>16200</v></c></row><row r="3"></row></sheetData>', partagees));
dit('un texte trop long se coupe, et le dit', [30000, true], (() => { const t = texteBorne('x'.repeat(31000)); return [t.texte.length, t.coupe]; })());

/* ── L'ÉQUIPEMENT ───────────────────────────────────────────────────── */
dit('un casque à 360 000 F sur 36 mois, un an après', { parMoisXof: 10000, restantXof: 240000, moisEcoules: 12 }, amortissement(360000, '2026-01-15', 36, '2027-01-20'));
vrai('sous garantie onze mois après, pour un an', sousGarantie('2026-01-15', 12, '2026-12-20'));
vrai('plus sous garantie treize mois après', !sousGarantie('2026-01-15', 12, '2027-02-20'));
dit('la fin de garantie : un an après', '2027-01-15', finDeGarantie('2026-01-15', 12));
dit('… le 31 janvier plus un mois est le 28 février', '2027-02-28', finDeGarantie('2027-01-31', 1));
dit('sans garantie, pas de fin', null, finDeGarantie('2026-01-15', undefined));
dit('le prochain entretien depuis l’achat', { date: '2026-07-15', enRetard: false }, prochainEntretien('2026-01-15', 6, [], '2026-03-01'));
dit('… depuis le dernier fait, et en retard', { date: '2026-10-02', enRetard: true }, prochainEntretien('2026-01-15', 6, [{ date: '2026-04-02' }], '2026-11-29'));
const rdvs = [
  { branchId: 'b', date: '2026-12-02', status: 'confirmé', serviceIds: ['tresse', 'tresse'] },
  { branchId: 'b', date: '2026-12-05', status: 'en attente', serviceIds: ['tresse'] },
  { branchId: 'b', date: '2026-12-06', status: 'annulé', serviceIds: ['tresse'] },
  { branchId: 'b', date: '2027-02-01', status: 'confirmé', serviceIds: ['tresse'] },
  { branchId: 'autre', date: '2026-12-03', status: 'confirmé', serviceIds: ['tresse'] },
];
const recettes = [{ branchId: 'b', serviceId: 'tresse', produitId: 'xp', quantite: 4 }, { branchId: 'b', serviceId: 'tresse', produitId: 'gel', quantite: 0.5 }];
dit('le planning : trois tresses à venir, ni l’annulée, ni la lointaine, ni l’autre branche',
  [{ produitId: 'xp', prevu: 12, enStock: 5, manque: 7, rdvs: 2 }, { produitId: 'gel', prevu: 1.5, enStock: 3, manque: 0, rdvs: 2 }],
  besoinsDuPlanning(rdvs, recettes, new Map([['xp', 5], ['gel', 3]]), { branchId: 'b', du: '2026-11-29', au: '2026-12-29' }));

/* ══ LES ACHATS SIMPLIFIÉS (1er décembre 2026) ══ */
dit('le reste à payer : la marchandise non réglée, puis l’estimé des frais pas encore couvert',
  727320, resteAPayer({ marchandiseXof: 1162800, payeMarchandiseXof: 492480, frais: [{ estimeXof: 28500, reelXof: 0 }, { estimeXof: 28500, reelXof: 0 }] }));
dit('… un frais payé plus cher que prévu ne rend rien négatif', 0, resteAPayer({ marchandiseXof: 10000, payeMarchandiseXof: 10000, frais: [{ estimeXof: 3000, reelXof: 4500 }] }));
dit('… un trop-payé sur la marchandise non plus', 0, resteAPayer({ marchandiseXof: 10000, payeMarchandiseXof: 12000 }));
dit('les étapes : brouillon, à payer, à recevoir, terminé, annulé',
  ['a_commander', 'a_commander', 'a_payer', 'a_recevoir', 'termine', 'termine', 'annule'],
  [etapeDeLAchat({ statut: 'scenario', resteXof: 0, suiviDesPaiements: false }),
    etapeDeLAchat({ statut: 'brouillon', resteXof: 500, suiviDesPaiements: true }),
    etapeDeLAchat({ statut: 'envoyee', resteXof: 500, suiviDesPaiements: true }),
    etapeDeLAchat({ statut: 'partielle', resteXof: 0, suiviDesPaiements: true }),
    etapeDeLAchat({ statut: 'recue', resteXof: 0, suiviDesPaiements: true }),
    etapeDeLAchat({ statut: 'recue', resteXof: 9000, suiviDesPaiements: false }),
    etapeDeLAchat({ statut: 'annulee', resteXof: 9000, suiviDesPaiements: true })]);
dit('… un bon reçu mais pas soldé reste à payer', 'a_payer', etapeDeLAchat({ statut: 'recue', resteXof: 1, suiviDesPaiements: true }));
dit('l’étape en toutes lettres', ['À payer : 727 320 F', 'À recevoir'], [etapeDite('a_payer', 727320, (x) => `${x.toLocaleString('fr-FR').replace(/ /g, ' ')} F`), etapeDite('a_recevoir', 0, String)]);
dit('les frais d’un bouton : le transport d’ici et d’ailleurs, la douane, le transitaire, le reste',
  ['transport_local', 'transport_international', 'douane', 'transit', 'divers'],
  [natureDuBouton('transport', false), natureDuBouton('transport', true), natureDuBouton('douane', true), natureDuBouton('transitaire', true), natureDuBouton('autre', false)]);
const fichesConnues = [{ id: 'f1', nom: 'Gel Eco Styler Krystal 236 ml' }, { id: 'f2', nom: 'Extensions de locks · 1B · 40 cm · moyenne' }, { id: 'f3', nom: 'Vieux gel', actif: false }];
dit('la fiche d’un nom tapé : même nom aux accents et à la casse près, rien de proche', ['f1', undefined, undefined],
  [ficheDuNom('gel eco styler krystal 236 ML', fichesConnues)?.id, ficheDuNom('Gel Eco Styler', fichesConnues)?.id, ficheDuNom('Vieux gel', fichesConnues)?.id]);
const g: Grille = {
  modele: 'Extensions de locks', couleur: '1B', vendues: true, unite: 'paquet', epaisseurs: ['Fine', 'Moyenne'],
  longueurs: [{ nom: '30 cm', achat: 9000, vente: 15000 }, { nom: '40 cm', achat: 11000, vente: 20000 }],
  quantites: [[2, 0], [1, 3]], categorieId: 'cat-meches', categorieGamme: 'meches',
};
let n = 0;
const lg = lignesDeLaGrille(g, fichesConnues, () => `l${++n}`);
dit('la grille : une ligne par case remplie, nommée modèle · couleur · longueur · épaisseur',
  ['Extensions de locks · 1B · 30 cm · fine', 'Extensions de locks · 1B · 40 cm · fine', 'Extensions de locks · 1B · 40 cm · moyenne'], lg.map((l) => l.nom));
dit('… une case dont la fiche existe la reprend (son stock continue)', [undefined, undefined, 'f2'], lg.map((l) => l.produitId));
dit('… une case nouvelle dit sa fiche : revente, catégorie, longueur en cm, épaisseur, couleur, modèle',
  { famille: 'revente', categorieId: 'cat-meches', attributs: { longueur: 30, epaisseur: 'Fine', couleur: '1B' }, modeleId: modeleIdDe(g), gamme: { nom: 'Extensions de locks · 1B · 30 cm', prixXof: 15000, categorieGamme: 'meches' } },
  lg[0].ficheNeuve);
dit('… quantité, prix d’achat de la longueur, unité, usage', [2, 9000, 'paquet', 'revente'], [lg[0].quantite, lg[0].prix, lg[0].unite, lg[0].usage]);
const posees = lignesDeLaGrille({ ...g, vendues: false }, [], () => 'x');
dit('posées en prestation : famille Mèches, usage consommation, pas de Gamme', ['meches', 'consommation', undefined], [posees[0].ficheNeuve?.famille, posees[0].usage, posees[0].ficheNeuve?.gamme]);
dit('le nom d’une case sans couleur', 'Kanekalon · 60 cm · épaisse', nomDeLaCase({ modele: 'Kanekalon' }, '60 cm', 'Épaisse'));

/* ══ LA RECETTE AU NOMBRE DE LOCKS ══ */
dit('230 locks, 25 par paquet : 10 paquets (arrondi au-dessus) ; 250 : 10 juste ; 251 : 11', [10, 10, 11], [paquetsPourLaTete(230, 25), paquetsPourLaTete(250, 25), paquetsPourLaTete(251, 25)]);
dit('une tête sans locks ou un paquet sans rendement : rien à calculer', [0, 0], [paquetsPourLaTete(0, 25), paquetsPourLaTete(230, 0)]);
dit('selon ses locks : la tête compte ; sans comptage ou sans rendement, la quantité posée ; une recette fixe reste fixe',
  [10, 4, 4, 4], [quantitePourLaTete({ quantite: 4, selonLesLocks: true }, 25, 230), quantitePourLaTete({ quantite: 4, selonLesLocks: true }, 25, undefined),
    quantitePourLaTete({ quantite: 4, selonLesLocks: true }, undefined, 230), quantitePourLaTete({ quantite: 4 }, 25, 230)]);
dit('un nombre de locks se lit en chiffres seulement', [230, 230, undefined, undefined, undefined], [locksComptes(230), locksComptes(' 230 '), locksComptes('environ 200'), locksComptes(0), locksComptes(undefined)]);
dit('les besoins du planning comptent la tête de chaque rendez-vous',
  [{ produitId: 'mch', prevu: 14, enStock: 6, manque: 8, rdvs: 2 }],
  besoinsDuPlanning(
    [{ branchId: 'b', date: '2026-12-02', status: 'confirmé', serviceIds: ['pose'], locks: 230 }, { branchId: 'b', date: '2026-12-03', status: 'confirmé', serviceIds: ['pose'] }],
    [{ branchId: 'b', serviceId: 'pose', produitId: 'mch', quantite: 4, selonLesLocks: true }],
    new Map([['mch', 6]]), { branchId: 'b', du: '2026-12-01', au: '2026-12-31', locksParPaquet: new Map([['mch', 25]]) }));

console.log(ko === 0 ? '\nTout passe.' : `\n${ko} ÉCHEC(S).`);
process.exit(ko === 0 ? 0 : 1);
