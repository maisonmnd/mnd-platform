/* LE PRIX EXPLIQUÉ, ÉPROUVÉ — 25 décembre 2026 (mission « Opale, pilotage
   autonome des encaissements », phase D). Le module `prix-explique-pur` ne
   rend jamais un autre franc que `personalPriceXof` ; il dit d'où il vient,
   jusqu'où il vaut, ce qui le contredit, et l'inconnue à lever (une au plus).
   Tout est inventé. Sortie ASCII : la console de Windows. */
import { pricingOf, personalPriceXof, type ModelBand, type PersonalPricing } from '../src/shared/pricing';
import type { Service, CatalogCategory } from '../src/shared/catalog';
import { prixExplique, prixExpliqueDuRituel } from '../src/shared/prix-explique-pur';
import { readFileSync } from 'node:fs';
import path from 'node:path';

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
const titre = (t: string) => console.log(`\n-- ${t} --`);

const svc = (p: Partial<Service>): Service => ({
  id: 'sv1', categoryId: 'cat-atelier', name: 'Reprise du banc', palier: 'Fondation',
  priceXof: 45_000, hidePrice: false, sessions: 1, durationMin: 60, order: 1, ...p,
} as Service);
const bandes: ModelBand[] = [
  { id: 'cal-medium', name: 'Medium', maxLocks: 150, coef: 1, durCoef: 1 },
  { id: 'cal-mini', name: 'Mini', maxLocks: 280, coef: 1.5, durCoef: 1.5 },
  { id: 'cal-nano', name: 'Nano', maxLocks: null, coef: 2.2, durCoef: 2.4 },
];
const cats: Pick<CatalogCategory, 'id' | 'parentId' | 'maison'>[] = [
  { id: 'cat-atelier', maison: 'atelier' } as Pick<CatalogCategory, 'id' | 'parentId' | 'maison'>,
  { id: 'cat-studio', maison: 'studio' } as Pick<CatalogCategory, 'id' | 'parentId' | 'maison'>,
];
const tete = (c: Parameters<typeof pricingOf>[0], jour?: string, longueur?: 'court' | 'mi-long' | 'long'): PersonalPricing =>
  ({ ...pricingOf(c, bandes, undefined, cats, jour), ...(longueur ? { longueur } : {}) });

/* ── ① Le prix ferme et le prix tenu ─────────────────────────────────── */
titre('le prix ferme de la fiche, le prix tenu de la bascule');
const auLock = svc({ ratePerLock: 100, tarifMode: 'lock' });
const ferme = prixExplique(auLock, tete({ lockCount: 240, priceCoef: 0.5, prixFixes: { sv1: 20_000 } }), { prixFixes: { sv1: 20_000 } });
dit('ferme : le franc du moteur, l origine, sur', [20_000, 'prix-ferme', true], [ferme.xof, ferme.origine, ferme.sur]);
dit('ferme : la validite est celle de la fiche', 'tant que sa fiche le porte', ferme.validite.mots);
dit('ferme : la justification dit le prix catalogue ecarte puis le prix convenu', true,
  ferme.etapes.some((e) => /catalogue pour sa t/.test(e) && /carté/.test(e)) && ferme.etapes.some((e) => /convenu sur sa fiche/.test(e)));
dit('ferme : le Juste Prix ne s applique pas, et l explication ne le dit pas', false, ferme.etapes.some((e) => /Juste Prix/.test(e)));

const tenus = { jusquau: '2027-03-31', services: { sv1: 40_000 } };
const tenu = prixExplique(svc({}), tete({ lockCount: 240, priceCoef: 1, prixTenus: tenus }, '2027-01-15'), { prixTenus: tenus, jour: '2027-01-15' });
dit('tenu : son prix d avant, borne au 31 mars', [40_000, 'prix-tenu', '2027-03-31', true], [tenu.xof, tenu.origine, tenu.validite.jusquau, tenu.sur]);
const echu = prixExplique(svc({}), tete({ lockCount: 240, priceCoef: 1, prixTenus: tenus }, '2027-04-02'), { prixTenus: tenus, jour: '2027-04-02' });
dit('tenu echu : le catalogue reprend, sans date', [45_000, true, undefined], [echu.xof, echu.origine !== 'prix-tenu', echu.validite.jusquau]);
const deux = prixExplique(svc({}), tete({ lockCount: 240, priceCoef: 1, prixFixes: { sv1: 38_000 }, prixTenus: tenus }, '2027-01-15'), { prixFixes: { sv1: 38_000 }, prixTenus: tenus, jour: '2027-01-15' });
dit('ferme ET tenu : le ferme gagne, le conflit est dit', [38_000, 'prix-ferme', true], [deux.xof, deux.origine, deux.conflits.some((c) => /prix tenu de 40/.test(c) && /l.emporte/.test(c))]);

/* ── ② Le comptage ───────────────────────────────────────────────────── */
titre('le comptage');
const compte = prixExplique(auLock, tete({ lockCount: 240, priceCoef: 1 }));
dit('240 locks x 100 F : comptage, sur, sans recommandation', [24_000, 'comptage', true, undefined], [compte.xof, compte.origine, compte.sur, compte.recommandation]);
dit('... la justification montre le calcul', true, compte.etapes.some((e) => /240 locks/.test(e) && /100/.test(e)));
const sansLocks = prixExplique(auLock, tete({ priceCoef: 1 }));
dit('sans comptage : prix de repli, PAS sur, une recommandation', [45_000, false, 'Compter ses locks : le prix est un comptage.'], [sansLocks.xof, sansLocks.sur, sansLocks.recommandation]);
const juste = prixExplique(auLock, tete({ lockCount: 240, priceCoef: 0.5 }));
dit('le Juste Prix module le comptage, et l explication le dit', [12_000, 0.5, true], [juste.xof, juste.justePrix, juste.etapes.some((e) => /Juste Prix de la cliente/.test(e))]);
const studio = prixExplique(svc({ categoryId: 'cat-studio', ratePerLock: 100, tarifMode: 'lock' }), tete({ lockCount: 240, priceCoef: 0.5 }));
dit('hors de l Atelier, le Juste Prix ne touche pas : x 1', [24_000, 1], [studio.xof, studio.justePrix]);

/* ── ③ Le calibre ────────────────────────────────────────────────────── */
titre('le prix par calibre');
const calibre = prixExplique(svc({ tarifMode: 'calibre', ratePerLock: 100, priceFloors: { 'cal-medium': 25_000, 'cal-mini': 35_000, 'cal-nano': 55_000 } }), tete({ lockCount: 240, priceCoef: 1 }));
dit('Mini : le prix de la tranche, sur', [35_000, 'calibre', true], [calibre.xof, calibre.origine, calibre.sur]);
dit('... le tarif au lock inscrit mais muet est un conflit dit', true, calibre.conflits.some((c) => /tarif au lock/.test(c) && /ne commande pas/.test(c)));
const horsCalibre = prixExplique(svc({ bandIds: ['cal-nano'], priceXof: 90_000 }), tete({ lockCount: 240, priceCoef: 1 }));
dit('reserve au Nano, tete Mini : hors calibre, prix catalogue', [90_000, 'hors-calibre'], [horsCalibre.xof, horsCalibre.origine]);
const calibreInconnu = prixExplique(svc({ bandIds: ['cal-nano'], priceXof: 90_000 }), tete({ priceCoef: 1 }));
dit('reserve a un calibre, tete non comptee : la recommandation compte les locks', 'Compter ses locks pour connaître son calibre.', calibreInconnu.recommandation);

/* ── ④ La longueur ───────────────────────────────────────────────────── */
titre('la grille par longueur, le comptage par longueur');
const grille = svc({ prixParLongueur: { court: 20_000, 'mi-long': 25_000, long: 30_000 }, scalesWithModel: true });
const longue = prixExplique(grille, tete({ lockCount: 240, priceCoef: 1 }, undefined, 'long'));
dit('long : 30 000 F saisis, sur', [30_000, 'longueur', true], [longue.xof, longue.origine, longue.sur]);
dit('... la grille neutralise le modele : conflit dit', true, longue.conflits.some((c) => /neutralise/.test(c)));
const sansLongueur = prixExplique(grille, tete({ lockCount: 240, priceCoef: 1 }));
dit('sans longueur : repli, pas sur, « poser sa longueur »', [false, 'Poser sa longueur (court, mi-long, long).'], [sansLongueur.sur, sansLongueur.recommandation]);
const vekpe = svc({ tarifLockParLongueur: { court: 1_100, 'mi-long': 1_200, long: 1_300 }, prixParLongueur: { court: 150_000, 'mi-long': 180_000, long: 200_000 }, tarifMode: 'lock' });
const comptee = prixExplique(vekpe, tete({ lockCount: 100, priceCoef: 1 }, undefined, 'long'));
dit('100 locks x 1 300 F sous le plancher 200 000 F : le plancher, dit', [200_000, 'comptage-longueur', true], [comptee.xof, comptee.origine, comptee.etapes.some((e) => /Jamais sous le prix affiché/.test(e))]);
const grande = prixExplique(vekpe, tete({ lockCount: 400, priceCoef: 1 }, undefined, 'long'));
dit('400 locks x 1 300 F = 520 000 F, au-dessus du plancher', [520_000, 'comptage-longueur'], [grande.xof, grande.origine]);
const tranches = prixExplique(svc({ ...vekpe, auDelaDesLocks: { seuil: 300, tarifParLongueur: { long: 900 } } }), tete({ lockCount: 400, priceCoef: 1 }, undefined, 'long'));
dit('par tranches : 300 x 1 300 + 100 x 900 = 480 000 F, dit', [480_000, true], [tranches.xof, tranches.etapes.some((e) => /300 premiers locks/.test(e) && /100 ×/.test(e))]);
const nonComptee = prixExplique(vekpe, tete({ priceCoef: 1 }, undefined, 'long'));
dit('longueur connue, locks inconnus : le prix affiche, la recommandation compte', [200_000, false, 'Compter ses locks : le prix est un comptage.'], [nonComptee.xof, nonComptee.sur, nonComptee.recommandation]);

/* ── ⑤ Le modele, le forfait, le devis ───────────────────────────────── */
titre('le modele, le forfait, le devis');
const modele = prixExplique(svc({ scalesWithModel: true }), tete({ lockCount: 240, priceCoef: 1 }));
dit('suit le modele, Mini x 1,5 : 67 500 F', [67_500, 'modele', true], [modele.xof, modele.origine, modele.sur]);
const a = svc({ id: 'a', priceXof: 20_000 });
const b = svc({ id: 'b', priceXof: 30_000 });
const forfait = svc({ id: 'f', priceXof: 48_000, includes: [{ serviceId: 'a' }, { serviceId: 'b' }] as Service['includes'], forfaitRemisePct: 10 });
const catalogue = [a, b, forfait];
const f = prixExplique(forfait, tete({ lockCount: 240, priceCoef: 1 }), { catalogue });
dit('le forfait : sa composition moins 10 %, au 500 superieur', [45_000, 'forfait'], [f.xof, f.origine]);
dit('... le prix annonce par la fiche qui differe est un conflit dit', true, f.conflits.some((c) => /48/.test(c) && /commande/.test(c)));
const devis = prixExplique(svc({ priceMode: 'devis', priceXof: 0 }), tete({ lockCount: 240, priceCoef: 1 }));
dit('sur devis : jamais sur, « convenir le montant »', [false, true], [devis.sur, /Convenir le montant/.test(devis.recommandation ?? '')]);
const paliers = prixExplique(svc({ paliersDeLocks: [{ auDela: 250, prixXof: 30_000 }], priceXof: 25_000 }), tete({ lockCount: 300, priceCoef: 1 }));
dit('le palier franchi : 30 000 F, dit', [30_000, true], [paliers.xof, paliers.etapes.some((e) => /Palier de locks franchi/.test(e))]);

/* ── ⑥ L invariant : jamais un autre franc que le moteur ─────────────── */
titre('l invariant du franc');
const prestations = [auLock, grille, vekpe, forfait, a, svc({ scalesWithModel: true }), svc({ tarifMode: 'calibre', priceFloors: { 'cal-mini': 35_000 } }), svc({ priceMode: 'devis', priceXof: 0 })];
const tetes = [
  tete({ lockCount: 240, priceCoef: 1 }), tete({ lockCount: 240, priceCoef: 0.5 }, undefined, 'long'), tete({ priceCoef: 1 }),
  tete({ lockCount: 90, priceCoef: 1 }, undefined, 'court'), tete({ lockCount: 500, priceCoef: 1.2, prixFixes: { sv1: 10_000 } }, undefined, 'mi-long'),
  tete({ lockCount: 240, priceCoef: 1, prixTenus: tenus }, '2027-02-01'),
];
let ecarts = 0;
let total = 0;
for (const sv of prestations) for (const t of tetes) {
  total++;
  if (prixExplique(sv, t, { catalogue }).xof !== personalPriceXof(sv, t, catalogue)) ecarts++;
}
dit(`${total} couples prestation x tete : zero ecart avec personalPriceXof`, 0, ecarts);
dit('deux appels, la meme explication (deterministe)', JSON.stringify(prixExplique(vekpe, tetes[1], { catalogue })), JSON.stringify(prixExplique(vekpe, tetes[1], { catalogue })));
dit('une recommandation au plus, jamais une liste', true, prestations.every((sv) => tetes.every((t) => { const r = prixExplique(sv, t, { catalogue }).recommandation; return r === undefined || typeof r === 'string'; })));

/* ── ⑦ Le rituel entier, pour le bureau d Opale ───────────────────────── */
titre('le rituel entier');
const rituel = prixExpliqueDuRituel([auLock, grille], tete({ lockCount: 240, priceCoef: 1 }, undefined, 'long'));
dit('deux lignes sures : total et sur', [54_000, true, undefined], [rituel.totalXof, rituel.sur, rituel.recommandation]);
const douteux = prixExpliqueDuRituel([auLock, grille], tete({ priceCoef: 1 }));
dit('une ligne douteuse suffit : pas sur, la premiere inconnue', [false, 'Compter ses locks : le prix est un comptage.'], [douteux.sur, douteux.recommandation]);
const mixte = prixExpliqueDuRituel([auLock, grille], tete({ lockCount: 240, priceCoef: 1 }));
dit('une ligne sure et une douteuse : le rituel n est pas sur, l inconnue est celle de la douteuse', [false, 'Poser sa longueur (court, mi-long, long).'], [mixte.sur, mixte.recommandation]);
dit('les conflits du rituel sont ceux de ses lignes', 1, prixExpliqueDuRituel([svc({ tarifMode: 'calibre', ratePerLock: 100, priceFloors: { 'cal-mini': 35_000 } })], tete({ lockCount: 240, priceCoef: 1 })).conflits.length);

/* ── ⑧ Opale lit les prix tenus (audit 04, recommandation 1) ──────────── */
titre('Opale lit les prix tenus de la bascule');
const automate = readFileSync(path.join(process.cwd(), 'supabase/functions/whatsapp-automate/index.ts'), 'utf8').replace(/\r\n/g, '\n');
dit('les fiches du numero lisent prixTenus avec prixFixes', true, automate.includes("fixes:data->prixFixes, tenus:data->prixTenus')"));
dit('un prix tenu vaut jusqu a son jour, au jour de Cotonou', true, automate.includes("typeof tenus.jusquau === 'string' && jourDeCotonou(Date.now()) <= tenus.jusquau"));
dit('le prix ferme de la fiche passe avant le prix tenu', true, automate.includes('if (fixes[k] === undefined && typeof v === \'number\' && v > 0) fixes[k] = v;'));
dit('la version de l automate date le geste', true, /^const VERSION = '2026-12-25-a · les prix tenus de la bascule lus par Opale/m.test(automate));

console.log(`\n${n - ko}/${n} vérifications tiennent.${ko ? ` ${ko} en échec.` : ''}`);
