/* LA CENTRALE, ÉCRITE DE BOUT EN BOUT — `node scripts/verifie-la-centrale-ecrite.mjs`.

   Les gestes de `src/shared/centrale.ts`, en mémoire, sans base : un
   scénario se pose, se duplique ; l'approbation fait un bon par fournisseur
   au coût de revient figé, une seule fois ; la réception contrôlée fait
   entrer les conformes et tient le coût moyen ; le paiement écrit une
   dépense liée au bon ; une offre neuve éteint l'ancienne sans l'effacer. */
import {
  fournisseursStore, produitsStockStore, mouvementsStockStore, commandesAchatStore, lignesAchatStore,
  creerFournisseur, creerProduitStock, envoyerCommande, stockDe, lignesDe,
} from '../src/shared/stock';
import { expensesStore } from '../src/shared/finance';
import {
  scenariosAchatStore, offresAchatStore, categoriesAchatStore,
  creerScenario, majScenario, dupliquerScenario, approuverScenario, abandonnerScenario,
  ligneDepuisOffre, ligneDepuisFiche, poserOffre, remplacerOffre, recevoirAvecControle, payerLeBon, payeSurLeBon,
  poserCategorie, poserAttribut, retirerCategorie, rangerFiche, poserLesCategoriesDeDepart,
  contexteDuScenario, prendreLePlan, fraisEstimesEtReels,
} from '../src/shared/centrale';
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

console.log(ko === 0 ? '\nTout passe.' : `\n${ko} ÉCHEC(S).`);
process.exit(ko === 0 ? 0 : 1);
