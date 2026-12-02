/* LA MARGE RÉELLE DE CHAQUE PRESTATION, ÉPROUVÉE —
   `node scripts/verifie-la-marge-reelle.mjs [--prouve]`
   (2 décembre 2026, audit du Trône B9, validé par Yéman).

   ① LA RÈGLE PURE (shared/marge-reelle-pur) : le moyen de chaque versement,
      ce que la Maison paie elle-même (espèces, l'écart de MTN, le réglage de
      la direction à 0 par défaut), le mélange des moyens sur l'encaissé de
      la fenêtre (avoir, autre branche et hors fenêtre écartés), l'état des
      recettes, les recettes à poser, la marge au prix du catalogue (jamais de
      marge sans recette complète), la marge du mois (son « Gagné » est celui
      de la porte unique A10, au franc près), la barre ;
   ② LA VRAIE COUCHE DE DONNÉES : `coutMatiereXof` (shared/stock.ts) et
      `splitByWeights` (shared/pricing.ts) donnent les nombres attendus ;
   ③ LE CÂBLAGE, lu dans les fichiers : le Juste Prix, la Synthèse (la
      direction seule), À faire, Stock & Achats, le réglage.
   Les textes viennent du lanceur (MARGE_TEXTES), la panne posée en mémoire
   sous `--prouve`. Sortie ASCII : la console de Windows. */
import { readFileSync } from 'node:fs';
import {
  moyenDuVersement, tauxALaChargeDeLaMaison, fraisApresSaisie, melangeDesMoyens, fenetreDuMelange, fraisDuMontant,
  etatsDesRecettes, etatDe, recettesAPoser, margesDuCatalogue, margeDuMois, morceauxDuPrix, seMesure,
  MOYENS_DE_LA_MARGE, MOYENS_REGLABLES, JOURS_DU_MELANGE,
} from '../src/shared/marge-reelle-pur';
import { chiffreDAffairesDuMois } from '../src/shared/chiffres-du-mois-pur';
import { coutMatiereXof } from '../src/shared/stock';
import { splitByWeights } from '../src/shared/pricing';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const TEXTES: Record<string, string> = JSON.parse(readFileSync(process.env.MARGE_TEXTES as string, 'utf8'));
const lis = (f: string): string => {
  const t = TEXTES[f];
  if (t === undefined) throw new Error(`texte absent du lanceur : ${f}`);
  return t.replace(/\r\n/g, '\n');
};
const sansCommentaires = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

let ko = 0;
let n = 0;
const ascii = (v: unknown): string =>
  (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${ascii(obtenu)}`}`);
  if (!ok) console.log(`       attendu ${ascii(attendu)}`);
};

const BR = 'b1';
const AUTRE = 'b2';

/* ══ ① LA RÈGLE PURE ═════════════════════════════════════════════════════ */

/* — Le moyen de chaque versement — */
const moyens: [string, string, string | null][] = [
  ['Espèces', 'Real Money', 'especes'],
  ['Espèces', 'Caisse Principale', 'especes'],
  ['MTN Collection', 'MTN Collection', 'mtn'],
  ['MTN MoMo', 'MTN Collection', 'mtn'],
  ['Momopay', 'Real Money', 'momopay'],
  ['MTN MoMo', 'MoMoPay Maison MND', 'momopay'],
  ['MTN MoMo', 'Real Money', 'momo'],
  ['MoMo Privé', 'MoMo Privé', 'momo'],
  ['KkiaPay', 'KkiaPay', 'kkiapay'],
  ['Carte · KkiaPay', 'KkiaPay', 'kkiapay'],
  ['Carte', 'Carte', 'carte'],
  ['FedaPay · MTN', 'FedaPay', 'fedapay'],
  ['Tap & Go', '', 'fedapay'],
  ['Virement bancaire', 'La Banque', 'autres'],
  ['Chèque', 'Chèque', 'autres'],
  ['Wave', 'Autres', 'autres'],
  ['Zelle', 'Zelle', 'autres'],
  ['', '', 'autres'],
  ['Avoir', '', null],
];
for (const [method, cashbox, attendu] of moyens) dit(`le moyen de « ${method} » dans « ${cashbox} »`, attendu, moyenDuVersement({ method, cashbox }));

/* — Ce que la Maison paie elle-même — */
dit('les especes ne coutent rien, quoi qu on ecrive', 0, tauxALaChargeDeLaMaison('especes', { fraisALaChargeDeLaMaison: { especes: 3, carte: 3 } as Any }));
dit('Payer par MTN, aux taux d avant (1,6 ajoutes, 1,2 retenus) : rien', 0, tauxALaChargeDeLaMaison('mtn', {}));
dit('Payer par MTN, aux taux poses en base (1,6 retenus) : rien', 0, tauxALaChargeDeLaMaison('mtn', { frais: { mtnRetenuPct: 1.6 } }));
dit('Payer par MTN : la Maison paie l ecart quand MTN retient plus', 0.4, tauxALaChargeDeLaMaison('mtn', { frais: { mtnRetenuPct: 2, mtnAjoutePct: 1.6 } }));
dit('Payer par MTN : le reglage de la direction ne le touche pas', 0, tauxALaChargeDeLaMaison('mtn', { fraisALaChargeDeLaMaison: { autres: 4 } as Any }));
dit('un moyen reglable vaut 0 tant que rien n est pose', [0, 0, 0, 0, 0, 0], MOYENS_REGLABLES.map((m) => tauxALaChargeDeLaMaison(m, {})));
dit('le taux pose par la direction', 1.2, tauxALaChargeDeLaMaison('carte', { fraisALaChargeDeLaMaison: { carte: 1.2 } }));
dit('un taux ecrit a la francaise se lit', 2.5, tauxALaChargeDeLaMaison('momopay', { fraisALaChargeDeLaMaison: { momopay: '2,5' as Any } }));
dit('un taux hors de 0 a 10 % ne vaut rien', 0, tauxALaChargeDeLaMaison('autres', { fraisALaChargeDeLaMaison: { autres: 12 } }));
dit('huit moyens, six reglables', [8, 6], [MOYENS_DE_LA_MARGE.length, MOYENS_REGLABLES.length]);
dit('les especes et MTN ne se reglent pas ici', ['fixe', 'derive'], ['especes', 'mtn'].map((id) => MOYENS_DE_LA_MARGE.find((m) => m.id === id)?.source));

/* — La saisie de la direction — */
dit('« 1,2 » se pose', { carte: 1.2 }, fraisApresSaisie('carte', '1,2', undefined));
dit('vide efface le taux (0 revient)', {}, fraisApresSaisie('carte', '', { carte: 1.2 }));
dit('0 efface le taux', { momo: 1 }, fraisApresSaisie('carte', '0', { carte: 1.2, momo: 1 }));
dit('une saisie illisible ne bouge rien', null, fraisApresSaisie('carte', 'deux', { carte: 1.2 }));
dit('une saisie au-dela de 10 % ne bouge rien', null, fraisApresSaisie('carte', '11', { carte: 1.2 }));

/* — Le mélange des moyens — */
const J = '2026-12-02';
const fen = fenetreDuMelange(J);
dit(`la fenetre fait ${JOURS_DU_MELANGE} jours, aujourd hui compris`, { du: '2026-09-04', au: J }, fen);
const piece = (id: string, branchId: string, payments: Any[]) => ({ id, branchId, kind: 'facture', number: id, date: '2026-11-01', clientId: 'c', lines: [], payments, status: 'payée' } as Any);
const PIECES = [
  piece('f1', BR, [
    { id: 'v1', date: '2026-11-10', amountXof: 60000, method: 'Espèces', cashbox: 'Real Money' },
    { id: 'v2', date: '2026-11-11', amountXof: 30000, method: 'Carte', cashbox: 'Carte' },
    { id: 'v3', date: '2026-11-12', amountXof: 10000, method: 'Avoir' },
    { id: 'v4', date: '2026-11-13', amountXof: 10000, method: 'KkiaPay', cashbox: 'KkiaPay' },
    { id: 'v5', date: '2026-08-01', amountXof: 99000, method: 'Carte', cashbox: 'Carte' },
  ]),
  piece('f2', AUTRE, [{ id: 'v6', date: '2026-11-10', amountXof: 50000, method: 'Carte', cashbox: 'Carte' }]),
];
const RDVS_M = [
  { id: 'r1', clientId: 'c1', branchId: BR, date: '2026-11-20', status: 'honoré', prix: 8000, payments: [{ id: 'p1', date: '2026-11-20', amountXof: 5000, method: 'MTN MoMo', cashbox: 'Real Money' }] },
];
const donnees = (rdvs: Any[]) => ({
  branchId: BR, rdvs, pieces: PIECES, apprenants: [],
  abonnes: [{ payments: [{ date: '2026-11-15', amountXof: 7000 }] }],
  prix: { netDe: (a: Any) => a.prix ?? 0, duDe: (a: Any) => Math.max(0, (a.prix ?? 0) - (a.payments ?? []).reduce((s: number, p: Any) => s + p.amountXof, 0)) },
});
const mel = melangeDesMoyens(donnees(RDVS_M) as Any, fen.du, fen.au, { fraisALaChargeDeLaMaison: { carte: 2 } });
dit('le melange : les moyens, du plus gros au plus petit (avoir, hors fenetre et autre branche ecartes)',
  [['especes', 60000], ['carte', 30000], ['kkiapay', 10000], ['momo', 5000]], mel.parts.map((p) => [p.moyen, p.xof]));
dit('l argent dont le moyen se lit', 105000, mel.connuXof);
dit('le reglement d abonnement est sans moyen dit ; le rituel sans piece se range par ses versements', 7000, mel.inconnuXof);
dit('le taux moyen : 30 000 / 105 000 x 2 %', 0.57, mel.tauxMoyenPct);
dit('sans argent, le taux moyen vaut 0', 0, melangeDesMoyens({ ...donnees([]), pieces: [], abonnes: [] } as Any, fen.du, fen.au, {}).tauxMoyenPct);
dit('les frais d un montant au taux moyen', 205, fraisDuMontant(36000, 0.57));
dit('aucun frais a 0 %', 0, fraisDuMontant(36000, 0));

/* — Les recettes — */
const FICHES = [
  { id: 'meche', branchId: BR, prixAchatXof: 1500, locksParPaquet: 50 },
  { id: 'huile', branchId: BR, prixAchatXof: 3000 },
  { id: 'sansprix', branchId: BR, prixAchatXof: 0 },
] as Any[];
const RECETTES = [
  { id: 'k1', branchId: BR, serviceId: 'sv-pose', produitId: 'meche', quantite: 4, unite: 'paquet', selonLesLocks: true },
  { id: 'k2', branchId: BR, serviceId: 'sv-soin', produitId: 'huile', quantite: 2, unite: 'ml' },
  { id: 'k3', branchId: BR, serviceId: 'sv-mixte', produitId: 'huile', quantite: 1, unite: 'ml' },
  { id: 'k4', branchId: BR, serviceId: 'sv-mixte', produitId: 'sansprix', quantite: 1, unite: 'ml' },
  { id: 'k5', branchId: AUTRE, serviceId: 'sv-ailleurs', produitId: 'huile', quantite: 1, unite: 'ml' },
  { id: 'k6', branchId: BR, serviceId: 'sv-disparu', produitId: 'retire', quantite: 1, unite: 'ml' },
] as Any[];
const etats = etatsDesRecettes(RECETTES, FICHES, BR);
dit('l etat des recettes de la branche',
  ['posee', 'posee', 'prix-a-saisir', 'a-poser', 'prix-a-saisir', 'a-poser'],
  ['sv-pose', 'sv-soin', 'sv-mixte', 'sv-ailleurs', 'sv-disparu', 'sv-rien'].map((id) => etatDe(etats, id)));

/* ② la vraie couche : le coût d'une recette */
dit('coutMatiereXof : 2 x 3 000 F d huile', 6000, coutMatiereXof('sv-soin', RECETTES, FICHES, BR));
dit('coutMatiereXof : la tete moyenne, 4 paquets', 6000, coutMatiereXof('sv-pose', RECETTES, FICHES, BR));
dit('coutMatiereXof : selon ses locks, 230 locks', 7500, coutMatiereXof('sv-pose', RECETTES, FICHES, BR, 230));
dit('splitByWeights : la somme des parts est le total', 10001, splitByWeights(10001, [3, 3, 3]).reduce((s, x) => s + x, 0));

const SERVICES = [
  { id: 'sv-pose', name: 'Pose', priceXof: 40000 },
  { id: 'sv-soin', name: 'Soin', priceXof: 20000 },
  { id: 'sv-mixte', name: 'Mixte', priceXof: 15000 },
  { id: 'sv-rien', name: 'Sans recette faite', priceXof: 30000 },
  { id: 'sv-rare', name: 'Sans recette jamais faite', priceXof: 10000 },
  { id: 'sv-forfait', name: 'Forfait', priceXof: 300000, includes: ['sv-soin'] },
  { id: 'sv-devis', name: 'Sur devis', priceXof: 0 },
  { id: 'sv-vieux', name: 'Archivee', priceXof: 9000, archived: true },
] as Any[];
const FOIS = new Map([['sv-pose', 3], ['sv-soin', 9], ['sv-mixte', 2], ['sv-rien', 5], ['sv-forfait', 4], ['sv-devis', 2], ['sv-vieux', 6]]);
dit('se mesurent : ni forfait, ni sur devis, ni archivee',
  ['sv-pose', 'sv-soin', 'sv-mixte', 'sv-rien', 'sv-rare'], SERVICES.filter(seMesure).map((s: Any) => s.id));
dit('les recettes a poser : faites en 90 jours, sans recette (le prix a saisir a son propre geste)',
  { combien: 1, faites: 4, ids: ['sv-rien'] }, recettesAPoser({ prestations: SERVICES, etats, fois: FOIS }));

/* — La marge au prix du catalogue — */
const cat = margesDuCatalogue({ prestations: SERVICES, etats, coutDe: (id) => coutMatiereXof(id, RECETTES, FICHES, BR), tauxPct: 1, fois: FOIS });
dit('l ordre : avec recette par marge, puis les plus faites', ['sv-pose', 'sv-soin', 'sv-rien', 'sv-mixte', 'sv-rare'], cat.map((l) => l.serviceId));
const pose = cat.find((l) => l.serviceId === 'sv-pose') as Any;
dit('la pose : 40 000 - 6 000 de produits - 400 de frais', { produitsXof: 6000, fraisXof: 400, margeXof: 33600, margePct: 84 },
  { produitsXof: pose.produitsXof, fraisXof: pose.fraisXof, margeXof: pose.margeXof, margePct: pose.margePct });
const rien = cat.find((l) => l.serviceId === 'sv-rien') as Any;
dit('sans recette : pas de produits, pas de marge, seulement « avant produits »',
  { recette: 'a-poser', produitsXof: null, margeXof: null, margePct: null, avantProduitsXof: 29700 },
  { recette: rien.recette, produitsXof: rien.produitsXof, margeXof: rien.margeXof, margePct: rien.margePct, avantProduitsXof: rien.avantProduitsXof });
const mixte = cat.find((l) => l.serviceId === 'sv-mixte') as Any;
dit('un produit sans prix d achat : pas de marge non plus', { recette: 'prix-a-saisir', margeXof: null }, { recette: mixte.recette, margeXof: mixte.margeXof });
dit('JAMAIS DE MARGE SANS RECETTE COMPLETE', [], cat.filter((l) => l.recette !== 'posee' && (l.margeXof !== null || l.produitsXof !== null)).map((l) => l.serviceId));

/* — La marge du mois — */
type R = { id: string; clientId: string; branchId: string; date: string; status: string; serviceIds: string[]; prix: number; coveredBySub?: boolean; seriesIndex?: number };
const rdv = (id: string, date: string, serviceIds: string[], prix: number, o: Partial<R> = {}): R =>
  ({ id, clientId: o.clientId ?? 'c1', branchId: BR, date, status: 'honoré', serviceIds, prix, ...o });
const RDVS: R[] = [
  rdv('m1', '2026-11-03', ['sv-pose', 'sv-soin'], 60000, { clientId: 'grosse' }),
  rdv('m2', '2026-11-05', ['sv-soin'], 20000),
  rdv('m3', '2026-11-06', ['sv-soin'], 20000, { coveredBySub: true }),
  rdv('m4', '2026-11-07', ['sv-rien'], 30000),
  rdv('m5', '2026-11-08', ['sv-pose'], 40000, { seriesIndex: 2 }),
  rdv('m6', '2026-11-09', [], 12000),
  rdv('m7', '2026-11-10', ['sv-soin'], 20000, { status: 'annulé' }),
  rdv('m8', '2026-11-11', ['sv-soin'], 20000, { branchId: AUTRE }),
  rdv('m9', '2026-12-01', ['sv-soin'], 20000),
  rdv('m10', '2026-11-28', ['sv-soin'], 20000),
];
const netDe = (a: R) => a.prix;
const LOCKS: Record<string, number> = { grosse: 230 };
const mm = margeDuMois({
  rdvs: RDVS, branchId: BR, mois: '2026-11', jusquAu: '2026-11-27', netDe, partage: splitByWeights,
  poidsDe: (id) => SERVICES.find((s: Any) => s.id === id)?.priceXof ?? 0, etats,
  coutDe: (id, a) => coutMatiereXof(id, RECETTES, FICHES, BR, LOCKS[a.clientId]), tauxPct: 1,
  nomDe: (id) => SERVICES.find((s: Any) => s.id === id)?.name ?? '?',
});
const a10 = chiffreDAffairesDuMois({ branchId: BR, rdvs: RDVS as Any, pieces: [], apprenants: [], abonnes: [], prix: { netDe: netDe as Any, duDe: () => 0 } }, '2026-11', '2026-11-27');
dit('LE GAGNE DU MOIS EST CELUI DE LA PORTE UNIQUE (A10)', [a10.xof, a10.nombre], [mm.gagneXof, mm.rituels]);
dit('… et la somme des lignes plus le hors-prestation le refait', mm.gagneXof, mm.lignes.reduce((s, l) => s + l.gagneXof, 0) + mm.horsPrestationXof);
dit('un rendez-vous sans prestation au catalogue se dit a part', 12000, mm.horsPrestationXof);
const ligne = (id: string) => mm.lignes.find((l) => l.serviceId === id) as Any;
dit('la pose : sa part du m1 (40/60) et la suite de serie (0 F), ses produits sur la tete (230 locks) et sur la moyenne',
  { fois: 2, gagneXof: 40000, produitsXof: 7500 + 6000, fraisXof: 400, margeXof: 40000 - 13500 - 400 },
  { fois: ligne('sv-pose').fois, gagneXof: ligne('sv-pose').gagneXof, produitsXof: ligne('sv-pose').produitsXof, fraisXof: ligne('sv-pose').fraisXof, margeXof: ligne('sv-pose').margeXof });
dit('le soin : la seance de formule n apporte rien, ses produits comptent',
  { fois: 3, gagneXof: 20000 + 20000, produitsXof: 3 * 6000 },
  { fois: ligne('sv-soin').fois, gagneXof: ligne('sv-soin').gagneXof, produitsXof: ligne('sv-soin').produitsXof });
dit('sans recette : gagne, frais, avant produits, et aucune marge',
  { recette: 'a-poser', gagneXof: 30000, fraisXof: 300, avantProduitsXof: 29700, produitsXof: null, margeXof: null },
  (({ recette, gagneXof, fraisXof, avantProduitsXof, produitsXof, margeXof }) => ({ recette, gagneXof, fraisXof, avantProduitsXof, produitsXof, margeXof }))(ligne('sv-rien')));
dit('les totaux : mesure et sans recette, a part',
  { mesure: { prestations: 2, fois: 5, gagneXof: 80000, produitsXof: 31500, fraisXof: 800, margeXof: 47700 }, sansRecette: { prestations: 1, fois: 1, gagneXof: 30000, fraisXof: 300, avantProduitsXof: 29700 } },
  { mesure: mm.mesure, sansRecette: mm.sansRecette });
dit('ni annule, ni autre branche, ni mois suivant, ni apres le jour dit', [], mm.lignes.filter((l) => l.fois > 3).map((l) => l.serviceId));
dit('un mois sans rituel : rien', { rituels: 0, lignes: 0, gagneXof: 0 },
  (({ rituels, lignes: ls, gagneXof }) => ({ rituels, lignes: ls.length, gagneXof }))(margeDuMois({
    rdvs: RDVS, branchId: BR, mois: '2026-10', jusquAu: null, netDe, partage: splitByWeights, poidsDe: () => 1, etats,
    coutDe: () => 0, tauxPct: 0, nomDe: () => '' })));

/* — La barre — */
dit('la barre : produits, frais, reste', { produits: 0.15, frais: 0.01, reste: 0.84, perte: false },
  (({ produits, frais, reste, perte }) => ({ produits: Math.round(produits * 100) / 100, frais: Math.round(frais * 100) / 100, reste: Math.round(reste * 100) / 100, perte }))(morceauxDuPrix(40000, 6000, 400)));
dit('une perte remplit la barre de couts', { reste: 0, perte: true }, (({ reste, perte }) => ({ reste, perte }))(morceauxDuPrix(10000, 12000, 100)));

/* ══ ③ LE CÂBLAGE ════════════════════════════════════════════════════════ */
const PUR = sansCommentaires(lis('src/shared/marge-reelle-pur.ts'));
const UI = lis('src/apps/trone/routes/finances/LaMargeReelle.tsx');
const UIC = sansCommentaires(UI);
const JP = lis('src/apps/trone/routes/finances/JustePrix.tsx');
const SY = lis('src/apps/trone/routes/finances/Synthese.tsx');
const AF = lis('src/apps/trone/routes/pilotage/AFaire.tsx');
const HR = lis('src/apps/trone/routes/vente/HomeRituals.tsx');
const ST = lis('src/shared/settings.ts');

dit('la regle lit la porte unique (honoresDuMois, lignesEncaissees), sans recopier la seance sans argent', [true, true, false],
  [PUR.includes('const h = honoresDuMois([a], o.mois, o.jusquAu, o.netDe);'), PUR.includes('for (const l of lignesEncaissees(d, du, au)) {'), /coveredBySub|seriesIndex/.test(PUR)]);
dit('le Juste Prix montre la marge, avec ou sans cliente choisie', 2, JP.split('<LaMargeAuJustePrix />').length - 1);
dit('la Synthese montre la marge du mois choisi', true, SY.includes('<LaMargeDuMois month={month} monthName={monthName} />'));
dit('la marge du mois : la direction seule', true, /if \(!estDirection\) return null;\n\n  const vues = toutes \? r\.lignes/.test(UI));
dit('A faire porte le geste des recettes, parmi les gestes', true, /\n\s*\)\)\}\n\s*\{\/\* Les recettes qui manquent[^\n]*\*\/\}\n\s*<GesteDesRecettes \/>\n\s*<\/div>/.test(AF));
dit('Stock & Achats s ouvre sur « Les soins » par le lien', true, HR.includes("useEffect(() => { if (params.get('onglet') === 'soins') setOnglet('soins'); }, [params]);") && UI.includes("export const OU_SE_POSENT_LES_RECETTES = '/home-rituals?onglet=soins';"));
dit('le cout d une recette : coutMatiereXof de la branche, sur la tete de la cliente', [true, true],
  [UIC.includes('coutMatiereXof(serviceId, consommations, fiches, branch.id, locks)'), UIC.includes('coutDe: (id, a) => m.coutDe(id, locksDe.get(a.clientId)),')]);
dit('les recettes de la branche', true, UIC.includes('etatsDesRecettes(consommations, fiches, branch.id)'));
dit('le melange lit l encaisse de la porte unique, sur la branche', true,
  UIC.includes('melangeDesMoyens(donneesDesChiffres({ invoices, appts: r.appts, byId, apprenants, abonnes, branchId: r.branch.id }), du, au, settings)'));
dit('le gagne du mois : apptNetXof, ventile comme le chiffre par maison', [true, true, true],
  [UIC.includes('netDe: (a) => apptNetXof(a, m.byId),'), UIC.includes('partage: splitByWeights,'), UIC.includes('poidsDe: (id) => m.byId.get(id)?.priceXof ?? 0,')]);
dit('le jour du salon, jamais l horloge du poste', [true, false], [UIC.includes('momentDuSalon().jour'), /todayISO|getHours|new Date\(\)/.test(UIC)]);
dit('les rendez-vous sans les fiches d essai', true, UIC.includes('const [appts] = useRdvsDeLaMaison();'));
dit('une ligne sans recette dit ce qui manque, jamais un zero', [true, true],
  [UIC.includes('{l.produitsXof === null ? <Manque etat={l.recette} /> : f(l.produitsXof)}'), UIC.includes('avant produits {f(l.avantProduitsXof)}')]);
dit('tout montant passe par fmtMoney', false, /toLocaleString|\bF\b'\)|' F'/.test(UIC));
dit('le reglage de la direction est garde', [true, true],
  [ST.includes('fraisALaChargeDeLaMaison?: FraisALaChargeDeLaMaison;'), UIC.includes("if (!estDirection) { toast('Ce réglage appartient à la direction.'); return; }")]);
dit('aucun emoji', false, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(UI + PUR));

console.log(`RESULTAT ${JSON.stringify({ ko, n })}`);
