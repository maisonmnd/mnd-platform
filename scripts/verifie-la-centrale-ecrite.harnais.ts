/* LA CENTRALE, ÉCRITE DE BOUT EN BOUT — `node scripts/verifie-la-centrale-ecrite.mjs`.

   Les gestes de `src/shared/centrale.ts`, en mémoire, sans base : un
   scénario se pose, se duplique ; l'approbation fait un bon par fournisseur
   au coût de revient figé, une seule fois ; la réception contrôlée fait
   entrer les conformes et tient le coût moyen ; le paiement écrit une
   dépense liée au bon ; une offre neuve éteint l'ancienne sans l'effacer. */
import {
  fournisseursStore, produitsStockStore, mouvementsStockStore, commandesAchatStore, lignesAchatStore,
  creerFournisseur, creerProduitStock, envoyerCommande, stockDe, lignesDe,
  consommationsStore, poserRecette, recetteSelonLesLocks, poserLocksParPaquet, consommerPourRituel, coutMatiereXof,
} from '../src/shared/stock';
import { expensesStore } from '../src/shared/finance';
import {
  scenariosAchatStore, offresAchatStore, categoriesAchatStore,
  creerScenario, majScenario, dupliquerScenario, approuverScenario, abandonnerScenario,
  ligneDepuisOffre, ligneDepuisFiche, poserOffre, remplacerOffre, recevoirAvecControle, payerLeBon, payeSurLeBon,
  poserCategorie, poserAttribut, retirerCategorie, rangerFiche, poserLesCategoriesDeDepart,
  contexteDuScenario, prendreLePlan, fraisEstimesEtReels, recalculerAuReel,
  documentsAchatStore, brouillonsAchatStore, equipementsStore, poserEquipement, noterEntretien,
  lesAchats, commanderLAchat, acheterEtEmporter,
} from '../src/shared/centrale';
import { productsStore } from '../src/shared/catalog';
import { lignesDeLaGrille } from '../src/shared/achats-simples-pur';
import { deposerLeCatalogue, faireLireLeCatalogue, approuverLeBrouillon, completerLeBrouillon, ecarterLeBrouillon } from '../src/shared/centrale-catalogue';
import { lisLeCatalogue } from '../src/shared/centrale-catalogue-pur';
import { calculeScenario, fiabiliteLue, proposeLesStrategies } from '../src/shared/centrale-d-achat-pur';

let ko = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom} → ${JSON.stringify(obtenu)}`);
  if (!ok) console.log(`       attendu ${JSON.stringify(attendu)}`);
};
const vrai = (nom: string, v: boolean) => dit(nom, true, v);
const BR = 'br'; const J = '2026-11-29'; const T = '2026-11-29T10:00:00.000Z';

/* Le décor : un fournisseur local, un chinois à 30 % d'acompte, deux fiches. */
const loc = creerFournisseur(BR, { nom: 'Tout Mèches' }).id!;
const cn = creerFournisseur(BR, { nom: 'Atelier satin A' }).id!;
fournisseursStore.set((prev) => prev.map((f) => (f.id === cn ? { ...f, origine: 'internationale', pays: 'Chine', acomptePct: 30 } : f)));
const sham = creerProduitStock(BR, { nom: 'Shampooing Elan', famille: 'consommable', unite: 'ml', prixAchatXof: 1.6 }, 0, J).id!;
const chou = creerProduitStock(BR, { nom: 'Chouchou satin Indigo XL', famille: 'revente', unite: 'pièce', prixAchatXof: 0 }, 0, J).id!;
const fiche = (id: string) => produitsStockStore.get().find((p) => p.id === id)!;

/* ── Les offres ── */
vrai('une offre dont l’emballage ne finit pas dans l’unité de la fiche est refusée',
  !poserOffre(BR, { produitId: sham, fournisseurId: loc, emballage: { unite: 'carton', contient: [{ quantite: 12, unite: 'flacon' }] }, prixColis: 9000, devise: 'XOF', dateDevis: J }).ok);
const oSham = poserOffre(BR, { produitId: sham, fournisseurId: loc, emballage: { unite: 'flacon', contient: [{ quantite: 500, unite: 'ml' }] }, prixColis: 800, devise: 'XOF', dateDevis: '2026-10-31' }).id!;
const oChou = poserOffre(BR, { produitId: chou, fournisseurId: cn, emballage: { unite: 'lot', contient: [{ quantite: 50, unite: 'pièce' }] }, prixColis: 95, devise: 'usd', moq: 2, poidsColisKg: 1.1, dateDevis: J }).id!;
dit('la devise se range en capitales', 'USD', offresAchatStore.get().find((o) => o.id === oChou)?.devise);
const ancienne = offresAchatStore.get().find((o) => o.id === oSham)!;
const neuve = remplacerOffre(ancienne, { ...ancienne, prixColis: 850, dateDevis: J });
vrai('un nouveau prix fait une offre neuve', neuve.ok);
dit('… l’ancienne s’éteint, elle n’est pas effacée', [false, true], [offresAchatStore.get().find((o) => o.id === oSham)?.active, offresAchatStore.get().some((o) => o.id === oSham)]);
dit('… et la neuve dit qui elle remplace', oSham, offresAchatStore.get().find((o) => neuve.ok && o.id === neuve.id)?.remplace);

/* ── Les catégories ── */
const capi = poserCategorie(BR, 'Soins capillaires').id!;
const shp = poserCategorie(BR, 'Shampoings', capi).id!;
vrai('deux sœurs ne portent pas le même nom', !poserCategorie(BR, 'shampoings', capi).ok);
vrai('une liste sans valeurs est refusée', !poserAttribut(shp, { nom: 'Type', type: 'choix' }).ok);
vrai('un attribut se pose', poserAttribut(shp, { nom: 'Type', type: 'choix', choix: ['mentholé', 'antipelliculaire'] }).ok);
vrai('… pas deux fois', !poserAttribut(shp, { nom: 'type', type: 'texte' }).ok);
rangerFiche(sham, shp, { type: 'mentholé' });
dit('la fiche se range et garde ses attributs', [shp, 'mentholé'], [fiche(sham).categorieId, fiche(sham).attributs?.type]);
vrai('une catégorie qui a des sous-catégories ne se retire pas', !retirerCategorie(capi).ok);
vrai('une catégorie qui range une fiche ne se retire pas', !retirerCategorie(shp).ok);
vrai('l’arbre de départ ne se pose pas sur un arbre déjà commencé', !poserLesCategoriesDeDepart(BR).ok);
vrai('il se pose sur une autre branche vide', poserLesCategoriesDeDepart('autre').ok);
dit('… treize catégories', 13, categoriesAchatStore.get().filter((c) => c.branchId === 'autre').length);
dit('… dont trois sous les Soins capillaires', 3, categoriesAchatStore.get().filter((c) => c.branchId === 'autre' && c.parentId === categoriesAchatStore.get().find((x) => x.branchId === 'autre' && x.nom === 'Soins capillaires')?.id).length);

/* ── Le scénario ── */
const sid = creerScenario(BR, 'Le réassort de décembre', 'Yéman', T).id!;
const s0 = () => scenariosAchatStore.get().find((x) => x.id === sid)!;
vrai('il naît au brouillon, avec des taux à corriger', s0().statut === 'brouillon' && s0().taux.USD > 0);
const lsh = ligneDepuisOffre(offresAchatStore.get().find((o) => neuve.ok && o.id === neuve.id)!, fiche(sham), 12, 'consommation');
const lch = ligneDepuisOffre(offresAchatStore.get().find((o) => o.id === oChou)!, fiche(chou), 2, 'revente', 'env-1');
majScenario(sid, T, (s) => ({
  ...s, taux: { USD: 600 }, lignes: [lsh, { ...lch, prixVenteUnitaireXof: 4000 }],
  frais: [{ id: 'fr', nature: 'transport_international', libelle: 'Fret', montant: 11000, devise: 'XOF', portee: { type: 'envoi', id: 'env-1' }, cle: 'poids' }],
}));
const r = calculeScenario(s0());
dit('le coût de revient : 12 flacons, 2 lots à 95 $, le fret sur les chouchous', [10200, 114000, 11000], [r.lignes[0].marchandiseXof, r.lignes[1].marchandiseXof, r.fraisXof]);
const cid = dupliquerScenario(sid, 'Brice', T).id!;
dit('dupliquer fait un brouillon de plus, l’original ne bouge pas', [2, 'Le réassort de décembre (copie)', sid], [scenariosAchatStore.get().length, scenariosAchatStore.get().find((x) => x.id === cid)?.nom, scenariosAchatStore.get().find((x) => x.id === cid)?.copieDe]);
vrai('abandonner la copie', abandonnerScenario(cid).ok);

/* ── Approuver ── */
const app = approuverScenario(sid, { parNom: 'Yéman', date: J, maintenant: T });
vrai('approuver réussit', app.ok);
dit('deux bons, un par fournisseur', 2, app.ok ? app.numeros.length : 0);
dit('le scénario se fige avec son coût', ['approuve', r.totalXof], [s0().statut, s0().fige?.totalXof]);
vrai('approuver deux fois refuse', !approuverScenario(sid, { parNom: 'Yéman', date: J, maintenant: T }).ok);
vrai('un scénario approuvé ne se réécrit plus', !majScenario(sid, T, (s) => ({ ...s, nom: 'autre' })).ok);
vrai('un scénario approuvé ne s’abandonne pas', !abandonnerScenario(sid).ok);
const bons = commandesAchatStore.get().filter((c) => c.scenarioId === sid);
dit('les bons naissent au brouillon, liés au scénario', ['brouillon', 'brouillon'], bons.map((b) => b.statut));
const bonChou = bons.find((b) => b.fournisseurId === cn)!;
const ligneChou = lignesDe(lignesAchatStore.get(), bonChou.id)[0];
dit('la ligne compte en unités de stock, au prix de la marchandise', [100, 1140], [ligneChou.quantiteCommandee, ligneChou.prixAchatUnitaireXof]);
dit('… et porte son coût de revient, fret compris', Math.round((r.lignes[1].totalXof / 100) * 100) / 100, ligneChou.coutRevientUnitaireXof);
dit('… et son colis', [2, 'lot'], [ligneChou.colis, ligneChou.uniteColis]);
dit('aucun mouvement de stock à l’approbation', 0, mouvementsStockStore.get().filter((m) => m.type === 'entree_achat').length);

/* ── Recevoir, contrôler ── */
envoyerCommande(bonChou);
const lc = () => lignesDe(lignesAchatStore.get(), bonChou.id)[0];
vrai('la réception contrôlée réussit', recevoirAvecControle(lc(), 97, 3, J).ok);
dit('seuls les conformes entrent au stock', 97, stockDe(chou, mouvementsStockStore.get()));
dit('les défectueux se comptent sur la ligne', 3, lc().defectueux);
dit('le prix de la fiche devient le coût de revient (réserve vide)', ligneChou.coutRevientUnitaireXof, fiche(chou).prixAchatXof);
dit('la fiabilité lue : 97 %', 0.97, fiabiliteLue([lc()]));
vrai('rien de reçu ne s’écrit pas', !recevoirAvecControle(lc(), 0, 0, J).ok);
const bonSham = bons.find((b) => b.fournisseurId === loc)!;
envoyerCommande(bonSham);
/* 2 000 ml déjà en rayon à 1,6 F : le coût moyen avec 6 000 ml qui arrivent à 1,7. */
creerProduitStock(BR, { nom: 'sans lien', famille: 'jetable', unite: 'pièce' }, 0, J);
mouvementsStockStore.set((prev) => [...prev, { id: 'mv-avant', branchId: BR, date: J, type: 'ajustement', produitId: sham, quantite: 2000 }]);
const lsham = lignesDe(lignesAchatStore.get(), bonSham.id)[0];
recevoirAvecControle(lsham, 6000, 0, J);
dit('le coût moyen pondéré : (2 000 × 1,6 + 6 000 × 1,7) / 8 000', Math.round(((2000 * 1.6 + 6000 * 1.7) / 8000) * 100) / 100, fiche(sham).prixAchatXof);

/* ── Payer ── */
vrai('un paiement sans caisse est refusé', !payerLeBon(bonChou.id, { quoi: 'Acompte 30 %', xof: 34200, date: J, caisse: '', categorie: 'Matières premières' }, { parNom: 'Yéman', role: 'souverain' }).ok);
const p1 = payerLeBon(bonChou.id, { quoi: 'Acompte 30 %', xof: 34200, date: J, caisse: 'Banque', categorie: 'Matières premières', fx: { code: 'USD', rate: 600, amount: 57 } }, { parNom: 'Yéman', role: 'souverain' });
vrai('le paiement écrit une dépense', p1.ok && expensesStore.get().some((e) => e.id === p1.id));
const dep = expensesStore.get().find((e) => p1.ok && e.id === p1.id)!;
dit('… liée au fournisseur, dans sa catégorie, avec son change', [cn, 'Matières premières', 34200, 'USD'], [dep.fournisseurId, dep.category, dep.amountXof, dep.fx?.code]);
dit('… et le bon garde son paiement', 34200, payeSurLeBon(commandesAchatStore.get().find((c) => c.id === bonChou.id)!));
const p2 = payerLeBon(bonChou.id, { quoi: 'Solde', xof: 79800, date: J, caisse: 'Banque', categorie: 'Matières premières' }, { parNom: 'Aïcha', role: 'maitre' });
vrai('un compte qui soumet : la dépense attend la direction', !!expensesStore.get().find((e) => p2.ok && e.id === p2.id)?.validation);

/* ── Comparer, puis prendre le plan ── */
const sid2 = creerScenario(BR, 'Comparé', 'Yéman', T).id!;
const s2 = () => scenariosAchatStore.get().find((x) => x.id === sid2)!;
majScenario(sid2, T, (s) => ({ ...s, taux: { USD: 600 }, lignes: [ligneDepuisFiche(fiche(sham), 'consommation'), { ...ligneDepuisFiche(fiche(chou), 'revente'), colis: 100 }] }));
const besoinsC = [
  { produitId: sham, libelle: 'Shampooing Elan', uniteStock: 'ml', unites: 6000, usage: 'consommation' as const, prixHabituelXof: fiche(sham).prixAchatXof },
  { produitId: chou, libelle: 'Chouchou satin', uniteStock: 'pièce', unites: 100, usage: 'revente' as const },
];
const ctxC = contexteDuScenario(s2(), fournisseursStore.get(), new Map(), J);
const strat = proposeLesStrategies(besoinsC, offresAchatStore.get().filter((o) => o.active), ctxC).find((x) => x.cle === 'moins_cher')!;
vrai('le moins cher couvre les deux besoins', strat.couvert);
majScenario(sid2, T, (s) => prendreLePlan(s, strat, fournisseursStore.get(), produitsStockStore.get()));
const apres = calculeScenario(s2());
vrai('le plan pris : le panier dit le total de la carte, à quelques francs d’arrondi près', Math.abs(apres.totalXof - strat.totalXof) <= 3);
dit('… et aucun frais ne reste sans ligne', [0, []], [apres.nonRepartiXof, apres.alertes.filter((a) => a.niveau === 'erreur').map((a) => a.texte)]);
vrai('… les frais estimés portent leur marque', s2().frais.length > 0 && s2().frais.every((f) => f.id.startsWith('auto-')));
const avantFrais = s2().frais.length;
majScenario(sid2, T, (s) => prendreLePlan(s, strat, fournisseursStore.get(), produitsStockStore.get()));
dit('reprendre le même plan ne double pas ses frais', avantFrais, s2().frais.length);
dit('les lignes gardent leur place, l’offre change', [2, oChou], [s2().lignes.length, s2().lignes.find((l) => l.produitId === chou)?.offreId]);

/* ── L'estimé et le réel ── */
const pf = payerLeBon(bonChou.id, { quoi: 'Fret', xof: 12500, date: J, caisse: 'Banque', categorie: 'Logistique', nature: 'transport_international' }, { parNom: 'Yéman', role: 'souverain' });
vrai('un frais se paie comme une dépense Logistique', pf.ok && expensesStore.get().find((e) => e.id === pf.id)?.category === 'Logistique');
dit('… il ne compte pas comme marchandise payée', 34200 + 79800, payeSurLeBon(commandesAchatStore.get().find((c) => c.id === bonChou.id)!));
const er = fraisEstimesEtReels(s0(), commandesAchatStore.get().filter((c) => c.scenarioId === sid));
dit('le fret : 11 000 estimés, 12 500 payés', { nature: 'transport_international', estimeXof: 11000, reelXof: 12500 }, er.find((x) => x.nature === 'transport_international'));

/* ── Le coût de revient au réel ──
   Le fret payé (12 500 pour 11 000 estimés) a déclenché le recalcul : les
   1 500 F d'écart vont tous aux chouchous (la seule ligne au fret). */
const ligneChouApres = () => lignesDe(lignesAchatStore.get(), bonChou.id)[0];
const parUniteReel = Math.round(((114000 + 11000 + 1500) / 100) * 100) / 100;
vrai('payer un frais réel dit ce que le coût devient', pf.ok && !!pf.dit && pf.dit.includes('Coût de revient au réel'));
dit('la ligne du bon passe au coût réel', parUniteReel, ligneChouApres().coutRevientUnitaireXof);
dit('les 97 reçus en rayon : la fiche passe au coût réel', parUniteReel, fiche(chou).prixAchatXof);
dit('… et la valeur entrée retient ce qui est corrigé', Math.round(97 * parUniteReel * 100) / 100, ligneChouApres().valeurEntreeXof);
const encore = recalculerAuReel(sid, T);
dit('relancer sans paiement neuf ne change rien', [true, parUniteReel, 0], [encore.ok, fiche(chou).prixAchatXof, encore.ok ? encore.corrections.length : -1]);
dit('le scénario garde son estimé, et note le réel', [r.totalXof, r.totalXof + 1500], [s0().fige?.totalXof, s0().auReel?.reelXof]);
/* Une douane que personne n'avait prévue : à la valeur, sur les lignes du fournisseur qui l'a payée. */
payerLeBon(bonChou.id, { quoi: 'Douane', xof: 20000, date: J, caisse: 'Banque', categorie: 'Logistique', nature: 'douane' }, { parNom: 'Yéman', role: 'souverain' });
dit('une douane imprévue va aux chouchous seuls (le shampoing local n’en porte rien)', [parUniteReel + 200, 1.7], [fiche(chou).prixAchatXof, lignesDe(lignesAchatStore.get(), bonSham.id)[0].coutRevientUnitaireXof]);
/* La moitié des chouchous vendue, puis une inspection payée : seule la part en rayon se corrige. */
mouvementsStockStore.set((prev) => [...prev, { id: 'mv-vente', branchId: BR, date: J, type: 'sortie_vente', produitId: chou, quantite: -47 }]);
const avantInspection = fiche(chou).prixAchatXof;
payerLeBon(bonChou.id, { quoi: 'Inspection', xof: 10000, date: J, caisse: 'Banque', categorie: 'Logistique', nature: 'inspection' }, { parNom: 'Yéman', role: 'souverain' });
dit('47 vendus avant l’inspection : les 50 en rayon prennent leur part, à leur vrai coût', avantInspection + 100, fiche(chou).prixAchatXof);
dit('… l’écart des unités déjà vendues est dit, pas posé', 4700, s0().auReel?.nonAbsorbeXof);
/* Payé AVANT la réception : la ligne entre au réel quand elle arrive. */
const sid3 = creerScenario(BR, 'Cuivre', 'Yéman', T).id!;
const chc = creerProduitStock(BR, { nom: 'Chouchou satin Cuivre bicolore', famille: 'revente', unite: 'pièce', prixAchatXof: 0 }, 0, J).id!;
const oChc = poserOffre(BR, { produitId: chc, fournisseurId: cn, emballage: { unite: 'lot', contient: [{ quantite: 50, unite: 'pièce' }] }, prixColis: 105, devise: 'USD', poidsColisKg: 1.1, dateDevis: J }).id!;
majScenario(sid3, T, (s) => ({ ...s, taux: { USD: 600 }, lignes: [ligneDepuisOffre(offresAchatStore.get().find((o) => o.id === oChc)!, fiche(chc), 2, 'revente', 'env-1')],
  frais: [{ id: 'fr3', nature: 'transport_international', libelle: 'Fret', montant: 10000, devise: 'XOF', portee: { type: 'envoi', id: 'env-1' }, cle: 'poids' }] }));
approuverScenario(sid3, { parNom: 'Yéman', date: J, maintenant: T });
const bonChc = commandesAchatStore.get().find((c) => c.scenarioId === sid3)!;
envoyerCommande(bonChc);
payerLeBon(bonChc.id, { quoi: 'Fret', xof: 14000, date: J, caisse: 'Banque', categorie: 'Logistique', nature: 'transport_international' }, { parNom: 'Yéman', role: 'souverain' });
const reelChc = Math.round(((126000 + 14000) / 100) * 100) / 100;
dit('payé avant la réception : la ligne attend au coût réel', reelChc, lignesDe(lignesAchatStore.get(), bonChc.id)[0].coutRevientUnitaireXof);
recevoirAvecControle(lignesDe(lignesAchatStore.get(), bonChc.id)[0], 100, 0, J);
dit('… et la fiche entre au réel', reelChc, fiche(chc).prixAchatXof);
vrai('un scénario au brouillon ne se recalcule pas', !recalculerAuReel(sid2, T).ok);

/* ── Les catalogues ── */
const depot = await deposerLeCatalogue({ branchId: BR, nom: 'Devis WhatsApp', fournisseurId: cn, texte: 'Scrunchie satin, 95 $ le lot de 50', date: J });
vrai("un texte collé se dépose", depot.ok);
vrai('un lien sans https est refusé', !(await deposerLeCatalogue({ branchId: BR, nom: 'x', url: 'http://site', date: J })).ok);
vrai('rien à déposer : refusé', !(await deposerLeCatalogue({ branchId: BR, nom: 'x', date: J })).ok);
const lecture = await faireLireLeCatalogue(depot.ok ? depot.id! : '', { texte: 'Scrunchie satin, 95 $ le lot de 50' }, {});
vrai('hors ligne, la lecture échoue et le dit, sans rien inventer', !lecture.ok);
dit('… le document le garde écrit', 'erreur', documentsAchatStore.get().find((d) => depot.ok && d.id === depot.id)?.etat);
dit('… et aucun brouillon ne naît', 0, brouillonsAchatStore.get().length);
/* Un brouillon comme Claude en rendrait un : le poids manque. */
const brl = { id: 'brl-1', branchId: BR, documentId: 'doc-x', etat: 'a_relire' as const, ...lisLeCatalogue({ produits: [{
  nom: { valeur: 'Chouchou satin Cuivre bicolore', source: 'page 1' }, reference: { valeur: 'CBI-50', source: 'page 1' }, prix: { valeur: '105', source: 'page 2' },
  devise: { valeur: 'USD', source: 'page 2' }, emballage: { valeur: 'lot', source: 'page 2' }, quantiteParColis: { valeur: '50', source: 'page 2' }, uniteStock: { valeur: 'pièce', source: 'page 2' },
  attributs: { modele: { valeur: 'Cuivre bicolore', source: 'page 1' } } }] }, 'doc-x').brouillons[0] };
brouillonsAchatStore.set(() => [brl]);
const r1 = approuverLeBrouillon('brl-1', { mode: 'creer', famille: 'revente' }, { fournisseurId: cn, date: J, poidsRequis: true });
dit('pour un import, sans le poids, l’approbation refuse', [false, 'Il manque le poids du colis.'], [r1.ok, r1.ok ? '' : r1.erreur]);
completerLeBrouillon('brl-1', 'poids', 1.1);
dit('le poids complété porte sa source', { valeur: 1.1, source: 'saisi au Trône' }, brouillonsAchatStore.get()[0].poids);
const avantFiches = produitsStockStore.get().length;
const r2 = approuverLeBrouillon('brl-1', { mode: 'creer', famille: 'revente' }, { fournisseurId: cn, date: J, poidsRequis: true });
vrai('créer la fiche : la fiche et son offre naissent', r2.ok && produitsStockStore.get().length === avantFiches + 1);
const neuveFiche = produitsStockStore.get()[produitsStockStore.get().length - 1];
dit('… la fiche se compte en pièces, garde ses attributs', ['pièce', 'Cuivre bicolore', 'revente'], [neuveFiche.unite, neuveFiche.attributs?.modele, neuveFiche.famille]);
const offreNee = offresAchatStore.get().find((o) => r2.ok && o.id === r2.id)!;
dit('… l’offre : 105 $ le lot de 50, sa référence, son document', [105, 'USD', 'lot', 50, 'CBI-50', 'doc-x', 1.1], [offreNee.prixColis, offreNee.devise, offreNee.emballage.unite, offreNee.emballage.contient[0].quantite, offreNee.reference, offreNee.sourceId, offreNee.poidsColisKg]);
dit('… et le brouillon est traité, une seule fois', ['cree', false], [brouillonsAchatStore.get()[0].etat, approuverLeBrouillon('brl-1', { mode: 'creer', famille: 'revente' }, { fournisseurId: cn, date: J, poidsRequis: true }).ok]);
brouillonsAchatStore.set((prev) => [...prev, { ...brl, id: 'brl-2' }]);
const r3 = approuverLeBrouillon('brl-2', { mode: 'lier', ficheId: chou }, { fournisseurId: cn, date: J, poidsRequis: false });
vrai('lier l’offre à une fiche existante : pas de seconde fiche', r3.ok && offresAchatStore.get().some((o) => r3.ok && o.id === r3.id && o.produitId === chou));
brouillonsAchatStore.set((prev) => [...prev, { ...brl, id: 'brl-3' }]);
ecarterLeBrouillon('brl-3');
dit('écarter un brouillon le garde, écarté', 'ecarte', brouillonsAchatStore.get().find((b) => b.id === 'brl-3')?.etat);
vrai('sans fournisseur, rien ne s’approuve', !approuverLeBrouillon('brl-3', { mode: 'lier', ficheId: chou }, { date: J, poidsRequis: false }).ok);

/* ── Les équipements ── */
vrai('un équipement sans coût est refusé', !poserEquipement(BR, { nom: 'Casque', dateAchat: J, coutXof: 0 }).ok);
const eq = poserEquipement(BR, { nom: 'Casque vapeur', dateAchat: '2026-01-15', coutXof: 170000, garantieMois: 12, entretienMois: 6, amortissementMois: 36 });
noterEntretien(eq.ok ? eq.id! : '', { date: '2026-07-20', note: 'Joint changé' });
dit('l’entretien se note sur l’équipement', ['Joint changé'], equipementsStore.get()[0].entretiens.map((e) => e.note));

/* ══ LES ACHATS SIMPLIFIÉS (1er décembre 2026) ══ */
{
  const BR2 = 'br-simple';
  const tm = creerFournisseur(BR2, { nom: 'Tout Mèches Akpakpa' }).id!;
  const gel = creerProduitStock(BR2, { nom: 'Gel Eco Styler', famille: 'consommable', unite: 'pot', prixAchatXof: 1500 }, 0, J).id!;
  const vide = creerScenario(BR2, 'Achat Decembre', 'Yéman', T).id!;
  const vu0 = lesAchats(BR2).find((a) => a.scenarioId === vide)!;
  dit('un brouillon vide reste un achat, à commander, fournisseur à choisir', ['a_commander', 'Fournisseur à choisir'], [vu0.etape, vu0.nom]);
  dit('commander un achat vide est refusé', false, commanderLAchat(vide, { parNom: 'Yéman', date: J, maintenant: T }).ok);

  /* Une commande : commander, payer en deux fois, recevoir. */
  const a1 = creerScenario(BR2, 'Gel', 'Yéman', T).id!;
  majScenario(a1, T, (s) => ({ ...s, fournisseurId: tm, lignes: [{ ...ligneDepuisFiche(produitsStockStore.get().find((p) => p.id === gel)!, 'consommation'), fournisseurId: tm, colis: 10, prixColis: 1400 }] }));
  const c1 = commanderLAchat(a1, { parNom: 'Yéman', date: J, maintenant: T });
  vrai('commander : le bon naît et part', c1.ok && commandesAchatStore.get().find((c) => c.id === (c1.ok ? c1.commandeIds[0] : ''))?.statut === 'envoyee');
  const bc1 = c1.ok ? c1.commandeIds[0] : '';
  dit('… il est à payer, 14 000 F', ['a_payer', 14000], [lesAchats(BR2).find((a) => a.commandeId === bc1)?.etape, lesAchats(BR2).find((a) => a.commandeId === bc1)?.resteXof]);
  payerLeBon(bc1, { quoi: 'Acompte', xof: 4000, date: J, caisse: 'Caisse Principale', categorie: 'Matières premières' }, { parNom: 'Yéman', role: 'souverain' });
  dit('… après 4 000 F, il en reste 10 000', 10000, lesAchats(BR2).find((a) => a.commandeId === bc1)?.resteXof);
  payerLeBon(bc1, { quoi: 'Solde', xof: 10000, date: J, caisse: 'Caisse Principale', categorie: 'Matières premières' }, { parNom: 'Yéman', role: 'souverain' });
  dit('… soldé, il est à recevoir', 'a_recevoir', lesAchats(BR2).find((a) => a.commandeId === bc1)?.etape);
  const dep = expensesStore.get().find((e) => e.label.startsWith('Solde'))!;
  dit('… la dépense dit que la Maison a payé, depuis sa caisse', [true, 'Caisse Principale'], [dep.laMaisonAPaye, dep.cashbox]);
  const l1 = lignesAchatStore.get().find((l) => l.commandeId === bc1)!;
  recevoirAvecControle(l1, 10, 0, J);
  dit('… reçu, il est terminé, et le stock est monté', ['termine', 10], [lesAchats(BR2).find((a) => a.commandeId === bc1)?.etape, stockDe(gel, mouvementsStockStore.get())]);

  /* Payé et emporté : un geste. */
  const a2 = creerScenario(BR2, 'Marché', 'Sandrine', T).id!;
  majScenario(a2, T, (s) => ({
    ...s, fournisseurId: tm,
    lignes: [{ ...ligneDepuisFiche(produitsStockStore.get().find((p) => p.id === gel)!, 'consommation'), fournisseurId: tm, colis: 4, prixColis: 1500 }],
    frais: [{ id: 'frs-course', nature: 'transport_local', libelle: 'Transport', montant: 1000, devise: 'XOF', portee: { type: 'tout' }, cle: 'valeur' }],
  }));
  const avantStock = stockDe(gel, mouvementsStockStore.get());
  const e2 = acheterEtEmporter(a2, { caisse: 'Real Money', date: J, fichier: { chemin: 'br/depense/recu.jpg', nom: 'recu.jpg', type: 'image/jpeg', taille: 1 } }, { parNom: 'Sandrine', role: 'maitre', maintenant: T });
  vrai('payé et emporté : tout se fait en un geste', e2.ok);
  const bc2 = commandesAchatStore.get().find((c) => c.scenarioId === a2)!;
  dit('… le bon est reçu, payé, le stock monte de 4', ['recue', 4], [bc2.statut, stockDe(gel, mouvementsStockStore.get()) - avantStock]);
  dit('… deux paiements : la marchandise, puis la course, en nature', [['Payé et emporté', 6000, undefined], ['Transport', 1000, 'transport_local']], (bc2.paiements ?? []).map((p) => [p.quoi, p.xof, p.nature]));
  const depMarche = expensesStore.get().find((e) => e.id === bc2.paiements![0].depenseId)!;
  dit('… la photo du reçu va sur la dépense, et un compte à valider soumet', ['recu.jpg', 'attente'], [depMarche.fichier?.nom, depMarche.validation?.etat]);
  dit('… et l’achat est terminé', 'termine', lesAchats(BR2).find((a) => a.commandeId === bc2.id)?.etape);
  dit('… une caisse manquante est refusée', false, acheterEtEmporter(a2, { caisse: '', date: J }, { parNom: 'S', role: undefined, maintenant: T }).ok);

  /* La grille des mèches : les fiches naissent habillées, la Gamme porte le prix. */
  const a3 = creerScenario(BR2, 'Mèches', 'Yéman', T).id!;
  const grille = lignesDeLaGrille({
    modele: 'Extensions de locks', couleur: '1B', vendues: true, unite: 'paquet', epaisseurs: ['Fine', 'Moyenne'],
    longueurs: [{ nom: '40 cm', achat: 11000, vente: 20000 }], quantites: [[2, 3]], categorieId: 'cat-meches', categorieGamme: 'meches',
  }, produitsStockStore.get(), () => `lgn-g${Math.random().toString(36).slice(2, 7)}`);
  majScenario(a3, T, (s) => ({ ...s, fournisseurId: tm, lignes: grille.map((l) => ({
    id: l.id, libelle: l.nom, uniteStock: l.unite, fournisseurId: tm, emballage: { unite: l.unite, contient: [] }, colis: l.quantite, prixColis: l.prix, devise: 'XOF', usage: l.usage, ficheNeuve: l.ficheNeuve,
  })) }));
  const avantGamme = productsStore.get().length;
  const c3 = commanderLAchat(a3, { parNom: 'Yéman', date: J, maintenant: T });
  vrai('la grille se commande', c3.ok);
  const nees = produitsStockStore.get().filter((p) => p.nom.startsWith('Extensions de locks · 1B · 40 cm'));
  dit('… deux fiches Revente, rangées, avec longueur, épaisseur et modèle', [['revente', 'cat-meches', 40, 'Fine'], ['revente', 'cat-meches', 40, 'Moyenne']],
    nees.map((p) => [p.famille, p.categorieId, p.attributs?.longueur, p.attributs?.epaisseur]));
  dit('… un seul modèle les réunit', 1, new Set(nees.map((p) => p.modeleId)).size);
  const gammeNee = productsStore.get().slice(avantGamme);
  dit('… un seul produit de Gamme pour la longueur, à 20 000 F, dans les mèches', [[1], 'Extensions de locks · 1B · 40 cm', 20000, 'meches'], [[gammeNee.length], gammeNee[0]?.name, gammeNee[0]?.priceXof, gammeNee[0]?.categoryId]);
  vrai('… et les deux fiches y sont liées', nees.every((p) => p.catalogProductId === gammeNee[0]?.id));

  /* La recette au nombre de locks : la sortie du rendez-vous suit la tête. */
  const mch = creerProduitStock(BR2, { nom: 'Kanekalon 60 cm', famille: 'meches', unite: 'paquet', prixAchatXof: 2000 }, 20, J).id!;
  poserLocksParPaquet(mch, 25);
  poserRecette(BR2, 'svc-pose', produitsStockStore.get().find((p) => p.id === mch)!, 4);
  recetteSelonLesLocks(consommationsStore.get().find((c) => c.produitId === mch)!, true);
  const avantPose = stockDe(mch, mouvementsStockStore.get());
  consommerPourRituel({ id: 'rdv-tete', branchId: BR2, serviceIds: ['svc-pose'], locks: 230 }, J);
  dit('une pose sur 230 locks, 25 par paquet : 10 paquets sortent', 10, avantPose - stockDe(mch, mouvementsStockStore.get()));
  consommerPourRituel({ id: 'rdv-sans', branchId: BR2, serviceIds: ['svc-pose'] }, J);
  dit('… sans comptage sur la fiche : la quantité posée, 4', 14, avantPose - stockDe(mch, mouvementsStockStore.get()));
  dit('le coût matière suit la tête : 10 paquets à 2 000 F, ou 4 sans tête', [20000, 8000],
    [coutMatiereXof('svc-pose', consommationsStore.get(), produitsStockStore.get(), BR2, 230), coutMatiereXof('svc-pose', consommationsStore.get(), produitsStockStore.get(), BR2)]);
}

console.log(ko === 0 ? '\nTout passe.' : `\n${ko} ÉCHEC(S).`);
process.exit(ko === 0 ? 0 : 1);
