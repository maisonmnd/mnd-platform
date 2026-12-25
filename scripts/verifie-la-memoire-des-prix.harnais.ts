/* LA MÉMOIRE DES PRIX, ÉPROUVÉE — 25 décembre 2026 (mission « Opale,
   pilotage autonome des encaissements », phase G ; choix O06, trois portées).
   Ce qui se garde, ce qui se refuse, ce qui se dit sur la carte du bureau,
   et le geste du Trône (useGestesDuBureau) lu dans sa source. Aucun nom de
   cliente : des identifiants. */
import {
  CLE_DE_LA_MEMOIRE_DES_PRIX, HORIZON_DES_DECISIONS_DE_RENDEZ_VOUS_JOURS, MEMOIRE_DES_PRIX_VIDE, PORTEES,
  accordDeLaCliente, cleDeLaDecision, decisionDite, decisionDuPrixDit, decisionDuRendezVous, decisionsDeLaCliente, gardeLaDecision,
  memoireAGarder, memoireDuDossier, refusDuPrixDit, regleDuCatalogue, type DecisionDePrix, type MemoireDesPrix, type PrixDit,
} from '../src/shared/memoire-des-prix-pur';
import { readFileSync } from 'node:fs';

let ko = 0;
let n = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const lisse = (v: unknown) => JSON.stringify(v)?.replace(/\u00a0/g, ' ');
  const ok = lisse(attendu) === lisse(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom}${ok ? '' : ` → ${JSON.stringify(obtenu)}\n       attendu ${JSON.stringify(attendu)}`}`);
};
const vrai = (nom: string, v: boolean) => dit(nom, true, v);

const LE = '2026-12-25T13:00:00.000Z';
const QUI = { branchId: 'b1', par: 'La direction', le: LE };
const unDit = (o: Partial<PrixDit>): PrixDit => ({ portee: 'rendez-vous', prixXof: 40_000, raison: 'locks très fines', rdvId: 'r1', clientId: 'c1', serviceIds: ['s1'], avantXof: 45_000, ...o });

/* ── ① CE QUI SE REFUSE, ET POURQUOI ───────────────────────────────────── */
{
  dit('un prix entier et une raison : recevable', null, refusDuPrixDit(unDit({})));
  dit('un prix négatif se refuse', 'Un prix en francs entiers, zéro ou plus.', refusDuPrixDit(unDit({ prixXof: -1 })));
  dit('un prix à virgule se refuse', 'Un prix en francs entiers, zéro ou plus.', refusDuPrixDit(unDit({ prixXof: 40_000.5 })));
  dit('un prix sans nombre se refuse', 'Un prix en francs entiers, zéro ou plus.', refusDuPrixDit(unDit({ prixXof: Number.NaN })));
  dit('zéro franc est un prix (un geste offert)', null, refusDuPrixDit(unDit({ prixXof: 0 })));
  dit('sans raison, rien ne se garde', 'Dire pourquoi : la raison se garde avec le prix.', refusDuPrixDit(unDit({ raison: '   ' })));
  dit('cette venue : il faut un rendez-vous', 'Sans rendez-vous, rien à figer.', refusDuPrixDit(unDit({ rdvId: '' })));
  dit('cette cliente : une seule prestation', null, refusDuPrixDit(unDit({ portee: 'cliente' })));
  vrai('cette cliente, deux prestations : refusé, dit prestation par prestation', (refusDuPrixDit(unDit({ portee: 'cliente', serviceIds: ['s1', 's2'] })) ?? '').startsWith('Plusieurs prestations'));
  vrai('cette cliente, aucune prestation : refusé', (refusDuPrixDit(unDit({ portee: 'cliente', serviceIds: [] })) ?? '').includes('aucune prestation'));
  vrai('cette cliente, sans fiche : refusé', (refusDuPrixDit(unDit({ portee: 'cliente', clientId: undefined })) ?? '').startsWith('Sans fiche'));
  dit('le catalogue, prix fixe : recevable', null, refusDuPrixDit(unDit({ portee: 'catalogue' }), { prixFixe: true }));
  vrai('le catalogue, un comptage : refusé, renvoyé au Catalogue', (refusDuPrixDit(unDit({ portee: 'catalogue' }), { prixFixe: false }) ?? '').includes('se corrige au Catalogue'));
  dit('le catalogue, nature inconnue : on laisse passer (le Trône a vérifié avant)', null, refusDuPrixDit(unDit({ portee: 'catalogue' })));
}

/* ── ② LA DÉCISION ET SA CLÉ ───────────────────────────────────────────── */
{
  const d = decisionDuPrixDit(unDit({}), QUI);
  dit('la clé d une venue porte le rendez-vous', 'prix:rendez-vous:r1', d.id);
  dit('la décision garde qui, quand, pourquoi, et ce que le bureau lisait', ['La direction', LE, 'locks très fines', 45_000, 'c1', 's1'], [d.par, d.le, d.raison, d.avantXof, d.clientId, d.serviceId]);
  dit('la clé d un accord de cliente porte la cliente et la prestation', 'prix:cliente:c1:s1', decisionDuPrixDit(unDit({ portee: 'cliente' }), QUI).id);
  dit('la clé d une règle du catalogue porte la prestation seule', 'prix:catalogue:s1', decisionDuPrixDit(unDit({ portee: 'catalogue' }), QUI).id);
  dit('la raison se range sans ses blancs', 'geste convenu', decisionDuPrixDit(unDit({ raison: '  geste convenu  ' }), QUI).raison);
  dit('deux prestations : aucune prestation sur la décision', undefined, decisionDuPrixDit(unDit({ serviceIds: ['s1', 's2'] }), QUI).serviceId);
  dit('cleDeLaDecision suit la portée', ['prix:rendez-vous:r9', 'prix:cliente:c9:s9', 'prix:catalogue:s9'],
    [cleDeLaDecision({ portee: 'rendez-vous', rdvId: 'r9' }), cleDeLaDecision({ portee: 'cliente', clientId: 'c9', serviceId: 's9' }), cleDeLaDecision({ portee: 'catalogue', serviceId: 's9' })]);
}

/* ── ③ GARDER : UNE PAR CLÉ, L ANCIENNE DITE DANS AVANT, IDEMPOTENT ──── */
{
  const d1 = decisionDuPrixDit(unDit({ portee: 'cliente' }), QUI);
  let m: MemoireDesPrix = gardeLaDecision(MEMOIRE_DES_PRIX_VIDE, d1);
  dit('une décision gardée', 1, m.decisions.length);
  vrai('la même décision ne se garde pas deux fois (même objet rendu)', gardeLaDecision(m, d1) === m);
  const d2 = decisionDuPrixDit(unDit({ portee: 'cliente', prixXof: 38_000, raison: 'elle revient chaque mois' }), { ...QUI, le: '2026-12-26T09:00:00.000Z' });
  m = gardeLaDecision(m, d2);
  dit('la plus récente remplace sur la même clé', [1, 38_000], [m.decisions.length, m.decisions[0].prixXof]);
  dit('l ancienne reste dite dans avant', { prixXof: 40_000, par: 'La direction', le: LE, raison: 'locks très fines' }, m.decisions[0].avant);
  const d3 = decisionDuPrixDit(unDit({ portee: 'cliente', prixXof: 38_000, raison: 'elle revient chaque mois' }), { ...QUI, le: '2026-12-27T09:00:00.000Z' });
  m = gardeLaDecision(m, d3);
  dit('le même prix redit un autre jour garde l avant d origine', 40_000, m.decisions[0].avant?.prixXof);
  m = gardeLaDecision(m, decisionDuPrixDit(unDit({ portee: 'rendez-vous', rdvId: 'r2' }), QUI));
  m = gardeLaDecision(m, decisionDuPrixDit(unDit({ portee: 'catalogue', prixXof: 42_000, raison: 'nouveau tarif' }), QUI));
  dit('trois portées cohabitent', 3, m.decisions.length);
  dit('l accord de la cliente se retrouve', 38_000, accordDeLaCliente(m, 'c1', 's1')?.prixXof);
  dit('la règle du catalogue se retrouve', 42_000, regleDuCatalogue(m, 's1')?.prixXof);
  dit('la décision du rendez-vous se retrouve', 'prix:rendez-vous:r2', decisionDuRendezVous(m, 'r2')?.id);
  dit('les décisions d une cliente, les plus récentes d abord', ['prix:cliente:c1:s1', 'prix:rendez-vous:r2', 'prix:catalogue:s1'], decisionsDeLaCliente(m, 'c1').map((d) => d.id));

  /* Le ménage : les venues s'oublient avec l'horizon, les accords restent. */
  const vieille = decisionDuPrixDit(unDit({ portee: 'rendez-vous', rdvId: 'r0' }), { ...QUI, le: '2026-08-01T09:00:00.000Z' });
  const vieilAccord = decisionDuPrixDit(unDit({ portee: 'cliente', clientId: 'c7', serviceIds: ['s7'] }), { ...QUI, le: '2025-01-01T09:00:00.000Z' });
  const avecVieilles = gardeLaDecision(gardeLaDecision(m, vieille), vieilAccord);
  const apres = memoireAGarder(avecVieilles, Date.parse(LE));
  dit('la venue d août s oublie à 120 jours, l accord de 2025 reste', [false, true], [apres.decisions.some((d) => d.id === 'prix:rendez-vous:r0'), apres.decisions.some((d) => d.id === 'prix:cliente:c7:s7')]);
  dit('l horizon est celui du bureau', 120, HORIZON_DES_DECISIONS_DE_RENDEZ_VOUS_JOURS);
  vrai('sans rien à oublier, la mémoire rendue est la même', memoireAGarder(m, Date.parse(LE)) === m);

  /* ── ④ CE QUE LA CARTE DIT ─────────────────────────────────────────── */
  /* Les francs dits portent une espace insécable, la date une fine : le banc les lit comme une espace. */
  const ligne = decisionDite(m.decisions.find((d) => d.id === 'prix:cliente:c1:s1') as DecisionDePrix, 'Soin profond').replace(/[\u00a0\u202f]/g, ' ');
  vrai('une ligne dit le prix, la portée, la prestation, qui, quand, ce que le bureau lisait, la raison',
    ligne.includes('38 000 F pour cette cliente (Soin profond)') && ligne.includes('La direction, 27 déc. 2026') && ligne.includes('le bureau lisait 45 000 F') && ligne.endsWith('elle revient chaque mois'));
  const sansEcart = decisionDite(decisionDuPrixDit(unDit({ avantXof: 40_000 }), QUI));
  vrai('sans écart avec ce que le bureau lisait, rien n est redit', !sansEcart.includes('lisait'));
  const lignes = memoireDuDossier(m, { clientId: 'c1', serviceIds: ['s1'], rdvId: 'r3' }, (s) => (s === 's1' ? 'Soin profond' : undefined));
  dit('le dossier d une autre venue de c1 lit son accord, la règle du catalogue, puis sa venue tranchée (trois au plus)', 3, lignes.length);
  vrai('l accord d abord', lignes[0].includes('pour cette cliente'));
  vrai('la règle du catalogue ensuite', lignes[1].includes('au catalogue'));
  dit('un dossier sans cliente ni prestation ne dit rien', [], memoireDuDossier(m, {}));
  const memeVenue = memoireDuDossier(m, { clientId: 'c1', serviceIds: ['s1'], rdvId: 'r2' });
  vrai('la décision de cette venue même passe en tête', memeVenue[0].includes('pour cette venue'));
  /* Deux prestations, chacune avec son accord et sa règle, plus la venue : cinq candidates, trois lignes. */
  const large = gardeLaDecision(gardeLaDecision(m, decisionDuPrixDit(unDit({ portee: 'cliente', serviceIds: ['s2'], prixXof: 20_000 }), QUI)), decisionDuPrixDit(unDit({ portee: 'catalogue', serviceIds: ['s2'], prixXof: 22_000 }), QUI));
  dit('jamais plus de trois lignes', 3, memoireDuDossier(large, { clientId: 'c1', serviceIds: ['s1', 's2'], rdvId: 'r2' }).length);
  dit('les trois portées, cette venue par défaut en tête', ['rendez-vous', 'cliente', 'catalogue'], PORTEES.map((p) => p.k));
  dit('la clé du document', 'mnd_memoire_des_prix', CLE_DE_LA_MEMOIRE_DES_PRIX);
}

/* ── ⑤ LE GESTE DU TRÔNE, LU DANS SA SOURCE ───────────────────────────── */
{
  const src = readFileSync('src/apps/trone/routes/finances/useGestesDuBureau.ts', 'utf8');
  vrai('le prix dit fige le Carnet (priceXof)', src.includes("x.id === a.id && x.priceXof !== o.prixXof ? { ...x, priceXof: o.prixXof }"));
  vrai('la portée cliente écrit le prix convenu sur la fiche', src.includes("prixFixes: { ...(c.prixFixes ?? {}), [sv.id]: o.prixXof }"));
  vrai('la portée catalogue écrit le prix de la prestation', src.includes("s.id === sv.id && s.priceXof !== o.prixXof ? { ...s, priceXof: o.prixXof }"));
  vrai('le refus est demandé avant toute écriture', src.indexOf('const refus = refusDuPrixDit(dit, { prixFixe });') < src.indexOf('appointmentsStore.set((prev) => prev.map((x) => (x.id === a.id && x.priceXof'));
  vrai('la décision se garde et la clé du dossier se tranche', src.includes('gardeUneDecisionDePrix(decisionDuPrixDit(dit, { branchId: branch.id, par: moi, le }));') && src.includes('tranche({ branchId: branch.id, cle: d.cleDeDecision, par: moi, mot:'));
  vrai('le geste se note au journal du bureau', src.includes("noteLeFaitDuBureau(d.reference, `Prix dit par la direction : ${francsDits(o.prixXof)}${ou}"));
  const panneau = readFileSync('src/apps/trone/routes/finances/BureauDOpale.tsx', 'utf8');
  vrai('le bouton « Dire le prix » est à la direction seule', panneau.includes("d.decision?.genre === 'prix' && direction && d.cleDeDecision && d.rdvId && (") && panneau.includes('data-bo="dire-le-prix"'));
  vrai('la portée par défaut est cette venue', panneau.includes("portee: 'rendez-vous' }"));
  vrai('la carte dit la mémoire avant l arbitrage', panneau.includes('data-bo="memoire"'));
  const serveur = readFileSync('supabase/functions/cloture-du-jour/index.ts', 'utf8');
  vrai('le serveur ne lit jamais la mémoire des prix', !serveur.includes('mnd_memoire_des_prix'));
  const fiche = readFileSync('src/apps/trone/routes/clients/Customers.tsx', 'utf8');
  vrai('la fiche dit la raison derrière un prix ferme', fiche.includes('accordDeLaCliente(memoireDesPrix, client.id, sid)'));
}

console.log(`\n${n - ko}/${n} épreuves : la mémoire des prix, trois portées.`);
if (ko) { console.log('IL Y A DES ÉCHECS.'); process.exit(1); }
console.log('\nTOUT EST VERT.');
