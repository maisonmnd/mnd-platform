/* LA LIGNE EXCEPTIONNELLE DU RENDEZ-VOUS, EPROUVEE — 27 decembre 2026.
   `node scripts/verifie-la-ligne-exceptionnelle.mjs` (et `--prouve`).

   Yeman : « Rajoute-moi une ligne exceptionnelle sur le RDV avec le prix que
   je definis ». Un libelle et un prix, hors catalogue, poses dans la fenetre
   du rendez-vous (`Appointment.lignesLibres`).

     #1 LA REGLE PURE (ligne-libre-pur) : ce qui s'enregistre, ce que ca vaut ;
     #2 LE PRIX DU RITUEL (_shared) : le brut, le total sans prix fige, le prix
        fige, les parts entre prestations, le prix qui se fige au ticket, le
        libelle ;
     #3 LA PIECE : les lignes du rituel (Caisse, piece reprise) et la piece de
        « Terminer la seance » portent la ligne a son nom, sans « Ajustement » ;
     #4 LE CABLAGE lu dans les sources : la fenetre, la Caisse (clef « x:<i> »),
        la conformite des pieces, la facture depliee.
   Tous les attendus sont ecrits en dur. Aucun nom de cliente. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { LIBELLE_PAR_DEFAUT, lignesLibresDifferent, lignesLibresPropres, lignesLibresXof, prixDeLaLigneLibre } from '../src/shared/ligne-libre-pur';
import { apptLabel, apptTotalXof, brutDuRituel, partsDuRituelXof, prixAFigerAuTicket } from '../src/apps/trone/routes/clients/_shared';
import { lignesDuRituel, remiseDuRituelSurLaPiece } from '../src/apps/trone/routes/vente/caisse/lignes-du-rituel-pur';
import { lignesDuRituelPiece } from '../src/shared/finance';
import { ligneNetXof } from '../src/shared/finance-pur';
import type { Appointment } from '../src/shared/agenda';
import type { Service } from '../src/shared/catalog';

declare const __FAUTE__: { fichier: string; avant: string; apres: string } | null;

let ko = 0;
const ascii = (s: string) => s.replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (n: number, nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(ascii(`${ok ? 'OK   ' : 'ECHEC'} #${n} ${nom} -> ${JSON.stringify(obtenu)?.slice(0, 240)}`));
  if (!ok) console.log(ascii(`       attendu ${JSON.stringify(attendu)?.slice(0, 240)}`));
};

const racine = process.cwd();
const sansCommentaires = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
const source = (rel: string): string => {
  let s = readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
  if (__FAUTE__ && __FAUTE__.fichier === rel) s = s.split(__FAUTE__.avant).join(__FAUTE__.apres);
  return sansCommentaires(s);
};

/* ══ #1 — LA REGLE PURE ══ */
dit(1, 'un prix en francs entiers, jamais negatif', [15_000, 0, 0, 12_000], [prixDeLaLigneLibre({ prixXof: 15_000 }), prixDeLaLigneLibre({ prixXof: -5 }), prixDeLaLigneLibre({ prixXof: Number.NaN }), prixDeLaLigneLibre({ prixXof: 11_999.6 })]);
dit(1, 'ce qui s enregistre : libelle resserre, le defaut s il manque mais qu un prix est la, une ligne vide tombe',
  [{ libelle: 'Perles · pose', prixXof: 15_000 }, { libelle: LIBELLE_PAR_DEFAUT, prixXof: 3_000 }, { libelle: 'Offert', prixXof: 0 }],
  lignesLibresPropres([{ libelle: '  Perles ·   pose ', prixXof: 15_000 }, { libelle: '', prixXof: 3_000 }, { libelle: '', prixXof: 0 }, { libelle: 'Offert', prixXof: 0 }]));
dit(1, 'le defaut se nomme « Ligne exceptionnelle »', 'Ligne exceptionnelle', LIBELLE_PAR_DEFAUT);
dit(1, 'ce que les lignes ajoutent au rituel ; rien sans ligne', [18_000, 0, 0], [
  lignesLibresXof({ lignesLibres: [{ libelle: 'a', prixXof: 15_000 }, { libelle: 'b', prixXof: 3_000 }] }), lignesLibresXof({ lignesLibres: [] }), lignesLibresXof({}),
]);
dit(1, 'les lignes different : prix change, ligne ajoutee ; pas quand seul le blanc bouge ni quand une ligne vide s ajoute', [true, true, false, false], [
  lignesLibresDifferent([{ libelle: 'a', prixXof: 1 }], [{ libelle: 'a', prixXof: 2 }]),
  lignesLibresDifferent(undefined, [{ libelle: 'a', prixXof: 1 }]),
  lignesLibresDifferent([{ libelle: 'a', prixXof: 1 }], [{ libelle: ' a ', prixXof: 1 }]),
  lignesLibresDifferent([{ libelle: 'a', prixXof: 1 }], [{ libelle: 'a', prixXof: 1 }, { libelle: '', prixXof: 0 }]),
]);

/* ══ #2 — LE PRIX DU RITUEL ══ */
{
  const svA = { id: 'svA', name: 'Souffle', priceXof: 7_000, sessions: 1, durationMin: 60, categoryId: 'c', palier: 'Fondation', order: 1, hidePrice: false } as unknown as Service;
  const svB = { id: 'svB', name: 'Reprise', priceXof: 25_000, sessions: 1, durationMin: 60, categoryId: 'c', palier: 'Fondation', order: 2, hidePrice: false } as unknown as Service;
  const byId = new Map<string, Service>([['svA', svA], ['svB', svB]]);
  const tarifs = { prixPlein: (s: Service) => s.priceXof, gesteDe: () => 0 };
  const libres = [{ libelle: 'Perles · pose', prixXof: 15_000 }];
  dit(2, 'le brut du rituel : les gestes, puis la ligne exceptionnelle a son prix', [32_000, 47_000], [
    brutDuRituel({ serviceIds: ['svA', 'svB'], remisesLignes: [] }, byId, tarifs),
    brutDuRituel({ serviceIds: ['svA', 'svB'], remisesLignes: [], lignesLibres: libres }, byId, tarifs),
  ]);
  dit(2, '... et avec une remise de ligne, la remise mord le geste, pas la ligne exceptionnelle', 42_000,
    brutDuRituel({ serviceIds: ['svA', 'svB'], remisesLignes: [null, { xof: 5_000 }], lignesLibres: libres }, byId, tarifs));
  const sansPrix = { id: 'r1', branchId: 'b', clientId: 'c-inconnue', status: 'confirmé', date: '2026-12-29', time: '10:00', serviceIds: ['svA', 'svB'], lignesLibres: libres } as unknown as Appointment;
  dit(2, 'un rendez-vous sans prix fige se lit au catalogue, ligne exceptionnelle comprise', 47_000, apptTotalXof(sansPrix, byId));
  const fige = { ...sansPrix, id: 'r2', priceXof: 47_000 } as Appointment;
  dit(2, 'un prix fige fait foi, et les parts entre prestations ne portent pas la ligne exceptionnelle', [47_000, [7_000, 25_000]],
    [apptTotalXof(fige, byId), partsDuRituelXof(fige, byId)]);
  dit(2, '... un prix fige plus bas que les gestes et la ligne : les parts se partagent le reste au prorata (14 000 F sur 7 000 et 25 000), jamais negatif', [[3_063, 10_937], [0, 0]], [
    partsDuRituelXof({ ...fige, priceXof: 29_000 } as Appointment, byId), partsDuRituelXof({ ...fige, priceXof: 10_000 } as Appointment, byId),
  ]);
  const auTicket = new Map<string, number>([['svA', 7_000], ['svB', 25_000], ['x:0', 12_000]]);
  dit(2, 'le prix qui se fige au ticket : ce que le ticket dit de la ligne exceptionnelle (clef « x:0 »), sinon son prix', [44_000, 47_000], [
    prixAFigerAuTicket(sansPrix, byId, auTicket).priceXof, prixAFigerAuTicket(sansPrix, byId, new Map([['svA', 7_000], ['svB', 25_000]])).priceXof,
  ]);
  dit(2, 'le libelle du rituel nomme la ligne exceptionnelle apres les gestes', 'Souffle + Reprise + Perles · pose', apptLabel(sansPrix, byId));
  dit(2, 'sans aucune prestation, la ligne exceptionnelle fait le rituel : son libelle, son prix', ['Perles · pose', 15_000],
    [apptLabel({ ...sansPrix, serviceIds: [] } as Appointment, byId), apptTotalXof({ ...sansPrix, serviceIds: [] } as Appointment, byId)]);
}

/* ══ #3 — LA PIECE ══ */
{
  const svA = { id: 'svA', name: 'Souffle' } as unknown as Service;
  const svB = { id: 'svB', name: 'Reprise' } as unknown as Service;
  const sansId = (l: readonly { label: string; unitXof: number; qty: number; discountPct?: number; discountXof?: number }[]) =>
    l.map((x) => [x.label, x.unitXof, x.qty, x.discountPct ?? 0, x.discountXof ?? 0]);
  const lignes = lignesDuRituel({
    services: [svA, svB], serviceIds: ['svA', 'svB'], pleinsXof: [7_000, 25_000], remiseDe: () => ({ pct: 0, xof: 0 }), moment: false, nomForfait: '',
    libelle: 'Souffle + Reprise + Perles · pose', netXof: 47_000, detailDe: () => [], libres: [{ libelle: 'Perles · pose', prixXof: 15_000 }],
  });
  dit(3, 'les lignes du rituel (Caisse, piece reprise) : les gestes, la ligne a son nom, aucun « Ajustement », aucune remise globale',
    [[['Souffle', 7_000, 1, 0, 0], ['Reprise', 25_000, 1, 0, 0], ['Perles · pose', 15_000, 1, 0, 0]], 0],
    [sansId(lignes), remiseDuRituelSurLaPiece(lignes, true, 47_000)]);
  dit(3, '... un net plus bas : l ecart se dit en remise globale, la ligne garde son prix', 5_000,
    remiseDuRituelSurLaPiece(lignes, true, 42_000));
  const seule = lignesDuRituel({
    services: [], serviceIds: [], pleinsXof: [], remiseDe: () => ({ pct: 0, xof: 0 }), moment: false, nomForfait: '',
    libelle: 'Sur mesure', netXof: 15_000, detailDe: () => [], libres: [{ libelle: 'Perles · pose', prixXof: 15_000 }],
  });
  dit(3, '... sans prestation, la ligne exceptionnelle est la piece', [['Perles · pose', 15_000, 1, 0, 0]], sansId(seule));
  const piece = lignesDuRituelPiece({
    gestes: [{ nom: 'Souffle', pleinXof: 7_000, remisePct: 0, remiseXof: 0 }, { nom: 'Reprise', pleinXof: 25_000, remisePct: 0, remiseXof: 0 }, { nom: 'Perles · pose', pleinXof: 15_000, remisePct: 0, remiseXof: 0 }],
    netXof: 47_000, libelleNu: 'Souffle + Reprise + Perles · pose',
  });
  dit(3, 'la piece de « Terminer la seance » : trois lignes au net exact, pas d ajustement', [[['Souffle', 7_000, 1, 0, 0], ['Reprise', 25_000, 1, 0, 0], ['Perles · pose', 15_000, 1, 0, 0]], 0, 47_000],
    [sansId(piece.lines), piece.remiseGlobaleXof, piece.lines.reduce((n, l) => n + ligneNetXof(l), 0)]);
}

/* ══ #4 — LE CABLAGE ══ */
{
  const SH = source('src/apps/trone/routes/clients/_shared.tsx');
  const CA = source('src/apps/trone/routes/vente/Caisse.tsx');
  const AC = source('src/apps/trone/routes/clients/actions.tsx');
  const FD = source('src/apps/trone/routes/clients/FactureDepliee.tsx');
  const AG = source('src/shared/agenda.ts');
  const porte = (n: number, nom: string, t: string, ...morceaux: string[]) => dit(n, nom, [], morceaux.filter((m) => !t.includes(m)));
  porte(4, 'le rendez-vous porte ses lignes exceptionnelles', AG, 'lignesLibres?: LigneLibre[];');
  porte(4, 'la fenetre : le bouton, les deux champs, ce qui s enregistre (les deux chemins), le degel du prix fige', SH,
    'data-ligne-libre-ajout', 'data-ligne-libre-panier={i}', 'data-ligne-libre-panier-ajout onClick={ajouteUneLigneLibre}', 'const ajouteUneLigneLibre = () => {', 'aria-label={`Libellé de la ligne exceptionnelle ${i + 1}`}', 'aria-label={`Prix de la ligne exceptionnelle ${i + 1}`}',
    'lignesLibres: libresPropres.length > 0 ? libresPropres : undefined,', '...(libresPropres.length > 0 ? { lignesLibres: libresPropres } : {}),',
    'lignesLibresDifferent(appt.lignesLibres, libresPropres)', 'brutDuRituel({ serviceIds, remisesLignes: remisesL, lignesLibres: libresPropres }, byId, tarifs)');
  porte(4, 'la conformite des pieces : la ligne a son nom, son prix d epoque, dans le brut compare', SH,
    'const libres = lignesLibresPropres(appt.lignesLibres);', 'for (const l of libres) nomsPrestations.add(l.libelle);', 'id: `il-${inv.id}-x${i}`, label: l.libelle', "+ prixDesLibres.reduce((a, p) => a + p, 0)");
  porte(4, 'la Caisse : la clef « x:<i> » dans l offre du ticket, la pose avec le rituel, la piece reprise, le prix fige par la bonne clef', CA,
    'map[`x:${i}`] = { n: l.libelle', 'if (!fige) (a.lignesLibres ?? []).forEach((l, i) => {', 'libres: a.lignesLibres,', 'const cleAuTicket = (key: string): string => (key.startsWith(\'s:\') ? key.slice(2) : key);',
    "serviceIds: lines.filter((l) => l.kind === 'service' && l.key.startsWith('s:')).map((l) => l.key.slice(2)),");
  dit(4, '... et plus aucun prix fige ne se lit par « l.key.slice(2) » nu sur une ligne de service', 0, (CA.match(/auTicket\.set\(l\.key\.slice\(2\)/g) ?? []).length);
  porte(4, '« Terminer la seance » : la ligne exceptionnelle parmi les gestes de la piece', AC, "(appt.lignesLibres ?? []).map((l) => ({ nom: l.libelle, pleinXof: Math.max(0, Math.round(l.prixXof)), remisePct: 0, remiseXof: 0 }))");
  porte(4, 'la facture depliee : la ligne a son nom, dans la somme des lignes', FD, 'cle: `x-${i}`, nom: l.libelle', "+ libres.reduce((n, l) => n + l.prixXof, 0)");
}

console.log(ko === 0 ? '\nLa ligne exceptionnelle tient.' : `\n${ko} ECHEC(S).`);
