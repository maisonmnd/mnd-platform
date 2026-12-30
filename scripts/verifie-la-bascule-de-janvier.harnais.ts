/* LA BASCULE DU 1er JANVIER 2027, ANNULÉE ET ÉPROUVÉE — 30 décembre 2026.

   La RÈGLE (« Je ne veux plus ce changement. Annule toute augmentation de
   prix. On continue comme avant », Yéman) :
   - le 1er janvier 2027, et tous les jours d'après, rien ne change de prix ;
   - plus rien ne lance la bascule ;
   - un poste resté sur l'ancienne version la jouerait encore : le premier
     Trône à jour la défait, avec une preuve, jamais sur une ressemblance ;
   - la Mini garde son SÍNSIN™ offert à 6 semaines
     (`verifie-les-corrections-de-la-grille`).
   Restent éprouvées, parce que des écrans les lisent encore : la reprise d'une
   formule fermée par la bascule, un prix tenu, la création par tranches.
   Attendus écrits à la main. `node scripts/verifie-la-bascule-de-janvier.mjs` ;
   `--prouve` remet chaque faute une à une et exige que le banc crie. */
import { existsSync, readFileSync } from 'node:fs';
import { BASCULE, peutReprendreSonAncienne, prixTenusActifs, avecLesPrixTenus, rouvreLesFormules } from '../src/shared/bascule-de-janvier-pur';
import {
  RETOUCHES, PHRASES, appliqueLaGrille, carteDeJanvierPosee, defaitLaCarteDeJanvier, masquesDeLaGrille, phaseDeLaGrille, remasqueLaGrille,
} from '../src/shared/nouvelle-grille-pur';
import { masquesDesFormules, IDS_DES_FORMULES_EN_LUNES } from '../src/shared/formules-en-lunes-pur';
import { MODEL_BANDS_SEED, pricingOf, personalPriceXof, locksAuTarif } from '../src/shared/pricing';
import { TOUT_KIDS, kidsVoulus } from '../src/shared/kids';
import { CHAMPS_DE_LA_VISITE } from '../src/shared/reprise-nue';
import type { Service } from '../src/shared/catalog';

let ko = 0;
const ascii = (s: string) => s.replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(ascii(`${ok ? 'OK   ' : 'ECHEC'} ${nom} -> ${JSON.stringify(obtenu)}`));
  if (!ok) console.log(ascii(`       attendu ${JSON.stringify(attendu)}`));
};

/* ── 0. Rien ne bascule ── */
const JOURS = ['2026-12-31', '2027-01-01', '2027-01-02', '2027-06-15', '2028-01-01'];
dit('la phase reste « maintenant », tous les jours', ['maintenant'], [...new Set(JOURS.map((j) => phaseDeLaGrille(j)))]);

/* ── 1. Un vieux poste pose la carte de janvier : elle se defait ── */
type F = { id: string; [k: string]: unknown };
/* Un catalogue d'aujourd'hui : chaque fiche porte ce que janvier attend de trouver. */
const parId = new Map<string, F>();
for (const r of RETOUCHES) if (r.quoi === 'service' && r.temps === 'janvier') parId.set(r.id, { id: r.id, name: r.id, ...(parId.get(r.id) ?? {}), ...JSON.parse(JSON.stringify(r.si)) });
for (const p of PHRASES) if (p.temps === 'janvier') parId.set(p.id, { ...(parId.get(p.id) ?? { id: p.id, name: p.id }), description: `Debut. ${p.avant} Fin.` });
parId.set('sv-temoin', { id: 'sv-temoin', name: 'Temoin', priceXof: 12345 });
const aujourdhui = appliqueLaGrille({ services: [...parId.values()], categories: [] }, 'maintenant', '2026-12-30')?.services ?? [...parId.values()];
const basculee = appliqueLaGrille({ services: aujourdhui, categories: [] }, 'janvier', '2027-01-01')!.services as F[];
const range = (l: readonly F[]) => JSON.stringify([...l].sort((a, b) => a.id.localeCompare(b.id)).map((x) => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined).sort(([a], [b]) => a.localeCompare(b)))));
const NEES = ['sv-yekpe-cure-lumiere', 'sv-stu-transition'];
const rendue = defaitLaCarteDeJanvier(basculee, '2027-01-01');
dit('la carte de janvier change des fiches (le banc n est pas vide)', true, range(basculee) !== range(aujourdhui) && RETOUCHES.filter((r) => r.temps === 'janvier').length >= 20);
dit('defaite : chaque fiche retrouve exactement ce qu elle portait', true, range(rendue!.services.filter((x) => !NEES.includes(x.id)) as F[]) === range(aujourdhui.filter((x) => !NEES.includes(x.id)) as F[]));
dit('les deux fiches nees de la bascule s archivent, sans s effacer', [[NEES[0], true, '2027-01-01'], [NEES[1], true, '2027-01-01']],
  NEES.map((id) => rendue!.services.find((x) => x.id === id)).map((x) => [x?.id, x?.archived, x?.archivedLe]));
dit('la preuve : posee, puis plus rien a defaire', [false, true, false, null], [
  carteDeJanvierPosee(aujourdhui), carteDeJanvierPosee(basculee), carteDeJanvierPosee(rendue!.services), defaitLaCarteDeJanvier(rendue!.services, '2027-01-02')]);
const janvierALaMain = basculee.filter((x) => !NEES.includes(x.id)).map((x) => { const y = { ...x }; delete y.auDelaDesLocks; return y; });
dit('un prix de janvier pose a la main, sans preuve, ne se touche pas', null, defaitLaCarteDeJanvier(janvierALaMain, '2027-01-02'));
const avecUnGeste = basculee.map((x) => (x.id === 'sv-kids-sinsin' ? { ...x, paliersDeLocks: [{ auDela: 150, prixXof: 18000 }] } : x));
dit('une fiche retouchee par la Maison apres la bascule garde son prix', [{ auDela: 150, prixXof: 18000 }],
  defaitLaCarteDeJanvier(avecUnGeste, '2027-01-02')!.services.find((x) => x.id === 'sv-kids-sinsin')?.paliersDeLocks);

/* Les formules : celles de la bascule se rouvrent, celles de la main restent. */
const formules = [
  { id: 'pl-mkt-juste-cadence', nom: 'A', fermee: true, fermeeLe: '2027-01-01', fermeeParLaBascule: true },
  { id: 'pl-mkt-suite', nom: 'B', fermee: true, fermeeLe: '2026-11-02' }, { id: 'pl-lune-quatre', nom: 'C' },
];
const rouvertes = rouvreLesFormules(formules);
dit('fermee par la bascule : rouverte, sans trace ; a la main : fermee', [['pl-mkt-juste-cadence'], [{ id: 'pl-mkt-juste-cadence', nom: 'A' }, formules[1], formules[2]]],
  [rouvertes?.rouvertes, rouvertes?.plans]);
dit('rejouee : rien', null, rouvreLesFormules(rouvertes!.plans));

/* Les masques : ce que janvier montrait se recache, ceux de la Maison restent. */
const vitrineDuJour = { hiddenServices: ['sv-dds-dec', 'sv-venue-gbeji-ess', 'sv-plt-30-cur'], siteMasques: { services: ['sv-retouches-post-reprise'], categories: ['sup'] }, hiddenPlans: ['pl-a-elle'] };
const montree = masquesDesFormules(masquesDeLaGrille(remasqueLaGrille(vitrineDuJour)!, 'janvier')!, 'janvier') ?? masquesDeLaGrille(remasqueLaGrille(vitrineDuJour)!, 'janvier')!;
dit('janvier avait tout montre', [false, false], [montree.hiddenServices!.includes('sv-venue-gbeji-ess'), montree.siteMasques!.services!.includes('sv-plt-30-cur')]);
const recachee = masquesDesFormules(remasqueLaGrille(montree)!, 'maintenant')!;
dit('recachees : la venue nommee, la Cure VIVIVO, les formules en lunes ; les masques de la Maison gardes', [true, true, true, true, true, true, ['sup']], [
  recachee.hiddenServices!.includes('sv-venue-gbeji-ess'), recachee.hiddenServices!.includes('sv-plt-30-cur'), recachee.siteMasques!.services!.includes('sv-plt-30-cur'),
  IDS_DES_FORMULES_EN_LUNES.every((i) => recachee.hiddenPlans!.includes(i)), recachee.hiddenPlans!.includes('pl-a-elle'),
  recachee.hiddenServices!.includes('sv-dds-dec') && recachee.siteMasques!.services!.includes('sv-retouches-post-reprise'), recachee.siteMasques!.categories]);
dit('rejouee : rien', null, remasqueLaGrille(recachee));

/* ── 2. Le premier renouvellement, a l ancien prix ── */
const fermeeBascule = { id: 'pl-mkt-juste-cadence', fermee: true, fermeeParLaBascule: true };
const contrats = [{ clientId: 'c1', planId: 'pl-mkt-juste-cadence', startIso: '2026-11-03' }];
dit('elle la tenait : elle peut la reprendre', true, peutReprendreSonAncienne(fermeeBascule, 'c1', contrats));
dit('une fois seulement', false, peutReprendreSonAncienne(fermeeBascule, 'c1', [...contrats, { clientId: 'c1', planId: 'pl-mkt-juste-cadence', startIso: '2027-02-10' }]));
dit('une autre tete : non ; une formule fermee a la main : non ; ouverte : rien a reprendre', [false, false, false], [
  peutReprendreSonAncienne(fermeeBascule, 'c2', contrats),
  peutReprendreSonAncienne({ id: 'pl-mkt-juste-cadence', fermee: true }, 'c1', contrats),
  peutReprendreSonAncienne({ id: 'pl-mkt-juste-cadence' }, 'c1', contrats),
]);
dit('le debut se lit au jour de la vente quand la premiere venue manque', true,
  peutReprendreSonAncienne(fermeeBascule, 'c1', [{ clientId: 'c1', planId: 'pl-mkt-juste-cadence', sinceIso: '2026-12-20' }]));

dit('la reprise se borne toujours au 1er janvier 2027', '2027-01-01', BASCULE);
dit('une reprise ne recopie pas le prix de la bascule', true, CHAMPS_DE_LA_VISITE.includes('prixFigeParLaBascule' as never));

/* ── 3. Un prix tenu se lit encore, s il y en a un ── */
const tenus = { jusquau: '2027-03-31', services: { 'sv-kids-sinsin': 15000 } };
dit('tenus jusqu au 31 mars 2027 inclus', [{ 'sv-kids-sinsin': 15000 }, { 'sv-kids-sinsin': 15000 }, undefined],
  [prixTenusActifs(tenus, '2027-01-02'), prixTenusActifs(tenus, '2027-03-31'), prixTenusActifs(tenus, '2027-04-01')]);
dit('un prix ferme pose a la main l emporte', { 'sv-kids-sinsin': 12000, x: 1 }, avecLesPrixTenus({ 'sv-kids-sinsin': 12000, x: 1 }, tenus, '2027-02-01'));
dit('pricingOf lit les prix tenus au jour du rendez-vous', [15000, undefined], [
  pricingOf({ prixTenus: tenus } as never, MODEL_BANDS_SEED, undefined, undefined, '2027-03-31').prixFixes?.['sv-kids-sinsin'],
  pricingOf({ prixTenus: tenus } as never, MODEL_BANDS_SEED, undefined, undefined, '2027-04-01').prixFixes?.['sv-kids-sinsin'],
]);

/* ── 4. La creation par tranches : le moteur la compte encore, aucune fiche ne la porte ── */
const creations: Record<string, unknown>[] = [
  { id: 'sv-atl-i-jum', bandIds: ['cal-jumbo'], tarifMode: 'lock', priceXof: 0, categoryId: 'atl-i-vekpe', tarifLockParLongueur: { long: 1500, court: 1100, 'mi-long': 1300 }, prixParLongueur: { long: 120000, court: 80000, 'mi-long': 100000 } },
  { id: 'sv-atl-i-med', bandIds: ['cal-medium'], tarifMode: 'lock', priceXof: 0, categoryId: 'atl-i-vekpe', tarifLockParLongueur: { long: 1500, court: 1100, 'mi-long': 1300 } },
  { id: 'sv-atl-i-min', bandIds: ['cal-mini'], tarifMode: 'lock', priceXof: 0, categoryId: 'atl-i-vekpe', tarifLockParLongueur: { long: 1500, court: 1100, 'mi-long': 1300 } },
  { id: 'sv-atl-i-mic', bandIds: ['cal-micro'], tarifMode: 'lock', priceXof: 0, categoryId: 'atl-i-vekpe', tarifLockParLongueur: { long: 1600, court: 1400, 'mi-long': 1500 } },
  { id: 'sv-atl-i-nan', bandIds: ['cal-nano'], tarifMode: 'lock', priceXof: 0, categoryId: 'atl-i-vekpe', tarifLockParLongueur: { long: 1600, court: 1400, 'mi-long': 1500 }, prixParLongueur: { long: 600000, court: 525000, 'mi-long': 575000 } },
  { id: 'sv-atl-i-pic', bandIds: ['cal-pico', 'cal-galaxy'], tarifMode: 'lock', priceXof: 0, categoryId: 'atl-i-vekpe', tarifLockParLongueur: { long: 1600, court: 1400, 'mi-long': 1500 }, prixParLongueur: { long: 825000, court: 700000, 'mi-long': 775000 } },
];
const enJanvier = appliqueLaGrille({ services: creations as never, categories: [] }, 'janvier', '2027-01-01')!.services as unknown as Service[];
const prixDe = (cat: readonly Service[], id: string, locks: number | undefined, longueur: 'court' | 'mi-long' | 'long') =>
  personalPriceXof(cat.find((s) => s.id === id)!, { ...pricingOf({ lockCount: locks }, MODEL_BANDS_SEED), longueur }, cat);
dit('aujourd hui : Medium 120 locks court 132 000, Nano 400 court 560 000', [132000, 560000],
  [prixDe(creations as never, 'sv-atl-i-med', 120, 'court'), prixDe(creations as never, 'sv-atl-i-nan', 400, 'court')]);
dit('en janvier : 120 court 138 000 ; 250 long 387 500 ; 300 court 372 500 ; 400 long 657 500 ; 500 mi-long 775 000', [138000, 387500, 372500, 657500, 775000], [
  prixDe(enJanvier, 'sv-atl-i-med', 120, 'court'), prixDe(enJanvier, 'sv-atl-i-min', 250, 'long'), prixDe(enJanvier, 'sv-atl-i-mic', 300, 'court'),
  prixDe(enJanvier, 'sv-atl-i-nan', 400, 'long'), prixDe(enJanvier, 'sv-atl-i-pic', 500, 'mi-long'),
]);
dit('le plancher : Jumbo de 50 locks, long, 120 000', 120000, prixDe(enJanvier, 'sv-atl-i-jum', 50, 'long'));
dit('le lock 251 coute le tarif fin, jamais le saut d un calibre', 1700,
  prixDe(enJanvier, 'sv-atl-i-mic', 251, 'court') - prixDe(enJanvier, 'sv-atl-i-min', 250, 'court'));
dit('une tete pas encore comptee lit le des de son calibre', [90000, 170000, 285000, 455000, 625000], [
  prixDe(enJanvier, 'sv-atl-i-med', undefined, 'court'), prixDe(enJanvier, 'sv-atl-i-min', undefined, 'court'),
  prixDe(enJanvier, 'sv-atl-i-mic', undefined, 'court'), prixDe(enJanvier, 'sv-atl-i-nan', undefined, 'court'), prixDe(enJanvier, 'sv-atl-i-pic', undefined, 'court'),
]);
dit('le des de chaque calibre ne depasse jamais son premier lock compte', true, [
  ['sv-atl-i-med', 81], ['sv-atl-i-min', 151], ['sv-atl-i-mic', 251], ['sv-atl-i-nan', 351], ['sv-atl-i-pic', 451],
].every(([id, n]) => (['court', 'mi-long', 'long'] as const).every((l) =>
  (enJanvier.find((s) => s.id === id)!.prixParLongueur?.[l] ?? 0) <= locksAuTarif(enJanvier.find((s) => s.id === id)!, n as number, l, enJanvier.find((s) => s.id === id)!.tarifLockParLongueur![l]!))));
dit('sans tranche : le comptage d avant', 1100 * 300, locksAuTarif({}, 300, 'court', 1100));

/* ── 5. Les Kids ne changent pas ── */
const kids = (jour: string) => JSON.stringify(kidsVoulus(jour));
dit('le bouton Kids veut les memes fiches avant et apres le 1er janvier', [true, true], [kids('2026-12-31') === kids('2027-01-01'), kids('2026-12-31') === kids('2027-06-15')]);
dit('le SINSIN Kids : 20 000 F au-dela de 250 locks, pas de 150', [{ auDela: 250, prixXof: 20000 }], kidsVoulus('2027-01-01').find((x) => x.id === 'sv-kids-sinsin')?.paliersDeLocks);

/* ── 6. Le lanceur et les ecrans (commentaires effaces) ── */
const sansCom = (fichier: string) => readFileSync(fichier, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const principal = sansCom('src/apps/trone/main.tsx');
const lanceur = sansCom('src/apps/trone/shell/bascule-annulee.ts');
dit('l ancien lanceur n existe plus, le Trone lance l annulation', [false, false, true], [
  existsSync('src/apps/trone/shell/bascule-de-janvier.ts'), /migreLaBasculeDeJanvier/.test(principal), /\nannuleLaBasculeDeJanvier\(\);/.test(principal)]);
dit('l annulation ne pose rien de janvier', false, /'janvier'|appliqueLaGrille|prixTenus|priceXof/.test(lanceur));
dit('la marque de l ancien lanceur se pose avant tout, sans attendre le serveur', true,
  /export function annuleLaBasculeDeJanvier\(\): void \{\s*try \{ localStorage\.setItem\(MARQUE_DE_L_ANCIEN/.test(lanceur)
  && /MARQUE_DE_L_ANCIEN = 'mnd_bascule_de_janvier_2027_v1'/.test(lanceur));
dit('sans session, rien ne s ecrit', true, /if \(!\(await sb\.auth\.getSession\(\)\)\.data\.session\) return;\s*if \(carte\) servicesStore\.set/.test(lanceur));
dit('les deux tables sont attendues', true, /pretes = \{ catalog_services: false, plans: false \}/.test(lanceur));
dit('la vitrine relue au serveur avant les masques', true, /from\('documents'\)\.select\('data'\)\.eq\('key', 'mnd_vitrine_config'\)/.test(lanceur));
dit('le tarif de la tete lit le jour du rendez-vous', true,
  /pricingOf\(ctx\.client, ctx\.bands, ctx\.sets, ctx\.cats, appt\.date\?\.slice\(0, 10\)\)/.test(sansCom('src/apps/trone/routes/clients/_shared.tsx')));
dit('la vente propose son renouvellement a l ancien prix', true,
  /\|\| peutReprendreSonAncienne\(p, subForm\.clientId, subs\)\)\.map\(/.test(sansCom('src/apps/trone/routes/equipe/Abonnements.tsx')));
dit('le juge est pur', false, /^\s*import\s/m.test(sansCom('src/shared/bascule-de-janvier-pur.ts')));

console.log(ko === 0 ? '\nLa bascule de janvier est bien annulee.' : `\n${ko} epreuve(s) en echec.`);
