/* Le harnais de `verifie-l-album-de-la-tete.mjs` : il calcule, il ne juge
   pas. Le banc lit `resultat` et compare ; les cas des deux juges partent
   aussi vers la base (PGlite), qui doit rendre la même raison. Aucune
   donnée réelle : des fiches inventées, une signature de « s ». */
import {
  COMPARTIMENT_DE_L_ALBUM, DUREE_DE_L_ADRESSE_S, JOURS_APRES_LA_FIN_DU_DROIT, MOIS_DE_GARDE_SANS_ACCORD, MOIS_D_UN_ACCORD_SANS_TERME,
  OCTETS_MAX_DE_L_ALBUM, COTE_MAX_DE_L_ALBUM, TABLE_DE_L_ALBUM, USAGE_DE_L_ATELIER, USAGE_DU_SITE, PAIRES_AU_SITE_AU_PLUS,
  aEffacer, aEnvoyerMaintenant, aLAtelier, cheminDeLAlbum, choixDuSite, ditLaGarde, ditLaPlace, droitDeLAlbum, droitDeLaFiche, estUnCheminDeLAlbum,
  finDuDroit, gardeDeLaPaire, idDeLaPaire, legendeDuSite, paireAvecLaPhoto, paireSansLaPhoto, peutEtreChoisiePourLeSite, prochainEssaiMs, surLeSite,
  RAISON_DITE, type EnvoiEnAttente, type FicheDuDroit, type PaireDeLAlbum,
} from '../src/shared/album-de-la-tete-pur';
import { MOIS_AVANT_LE_CHAMP, accordePour, estExpire, estMineure, expireLe, type AccordImage, type CleUsage } from '../src/shared/droit-image';
import { aAccorde } from '../src/shared/clients';

const SIG = 's'.repeat(64);
const accord = (x: Record<string, unknown> = {}): Record<string, unknown> => ({
  at: '2026-09-06', usages: ['vitrine', 'reseaux', 'couronne'], signePar: 'Signataire', signature: SIG, version: 'v2', mois: 60, ...x,
});
const sans = (o: Record<string, unknown>, k: string) => { const c = { ...o }; delete c[k]; return c; };

/* ── LES FICHES INVENTÉES ─────────────────────────────────────────── */
const FICHES: Record<string, FicheDuDroit> = {
  vide: {},
  nulle: { accordImage: null },
  tableau: { accordImage: [] as unknown },
  bonne: { accordImage: accord() },
  reseauxSeul: { accordImage: accord({ usages: ['reseaux'] }) },
  vitrineSeule: { accordImage: accord({ usages: ['vitrine'] }) },
  usagesTexte: { accordImage: accord({ usages: 'vitrine' }) },
  retiree: { accordImage: accord({ retireLe: '2026-11-30' }) },
  retireeVrai: { accordImage: accord({ retireLe: true }) },
  retireeVide: { accordImage: accord({ retireLe: '' }) },
  retireeZero: { accordImage: accord({ retireLe: 0 }) },
  sansSignature: { accordImage: sans(accord(), 'signature') },
  signatureCourte: { accordImage: accord({ signature: 'x'.repeat(63) }) },
  sansNom: { accordImage: accord({ signePar: '   ' }) },
  nomTabulation: { accordImage: accord({ signePar: '\t\n' }) },
  sansDate: { accordImage: sans(accord(), 'at') },
  dateFausse: { accordImage: accord({ at: '06/09/2026' }) },
  dateAncienne: { accordImage: accord({ at: '1899-12-31' }) },
  termeTexte: { accordImage: accord({ mois: '60' }) },
  termeDecimal: { accordImage: accord({ mois: 2.5 }) },
  termeZero: { accordImage: accord({ mois: 0 }) },
  sansTerme: { accordImage: sans(accord(), 'mois') },
  termeNul: { accordImage: accord({ mois: null }) },
  expiree: { accordImage: accord({ at: '2020-01-10', mois: 24 }) },
  debordement: { accordImage: accord({ at: '2026-08-31', mois: 6 }) },
  mineureSansParent: { birthday: '2012-01-01', accordImage: accord() },
  mineureAvecParent: { birthday: '2012-01-01', accordImage: accord({ pourEnfant: 'Parent' }) },
  mineureCourte: { birthday: '2012-5-3', accordImage: accord() },
  majeureDuJour: { birthday: '2008-12-03', accordImage: accord() },
  mineureDemain: { birthday: '2008-12-04', accordImage: accord() },
  naissanceSansAn: { birthday: '--05-12', accordImage: accord() },
  aLaMainSeulement: { accordImage: undefined, accordVitrine: '2026-09-01' } as FicheDuDroit,
  resigneeLe4: { accordImage: accord({ at: '2026-12-04' }) },
};
const USAGES: CleUsage[] = ['vitrine', 'reseaux', 'couronne', 'simulation'];
const JOURS = ['2026-12-03', '2031-09-06', '2031-09-07', '2027-03-03', '2027-03-04'];

const casDuDroit: { fiche: string; usage: CleUsage; jour: string; raison: string; valable: boolean; jusquAu: string | null }[] = [];
for (const [nom, f] of Object.entries(FICHES)) {
  for (const usage of USAGES) {
    for (const jour of JOURS) {
      const d = droitDeLaFiche(f, usage, jour);
      casDuDroit.push({ fiche: nom, usage, jour, raison: d.raison, valable: d.valable, jusquAu: d.jusquAu ?? null });
    }
  }
}

/* LE CONTRE-JUGE : la règle de la fiche. Ce que l'album laisse passer,
   la fiche le laisse passer aussi (jamais plus permissif). */
const plusPermissif: string[] = [];
for (const c of casDuDroit) {
  if (!c.valable) continue;
  const a = FICHES[c.fiche].accordImage as AccordImage;
  const mineure = estMineure(FICHES[c.fiche].birthday as string | undefined, c.jour);
  if (!(accordePour(a, c.usage, { mineure }) && !estExpire(a, c.jour))) plusPermissif.push(`${c.fiche}/${c.usage}/${c.jour}`);
}
/* Le terme : le même jour que `expireLe`, pour tout accord lisible. */
const termes = ['bonne', 'sansTerme', 'expiree', 'debordement', 'resigneeLe4'].map((n) => {
  const a = FICHES[n].accordImage as AccordImage;
  return [n, finDuDroit(a), expireLe(a)];
});

/* ── LES PAIRES ───────────────────────────────────────────────────── */
const A = cheminDeLAlbum('a'.repeat(32));
const B = cheminDeLAlbum('b'.repeat(32));
const C = cheminDeLAlbum('c'.repeat(32));
const base: PaireDeLAlbum = {
  id: idDeLaPaire('rdv1'), branchId: 'b1', clientId: 'c1', rdvId: 'rdv1', jour: '2026-12-03',
  avant: { chemin: A, prisLe: '2026-12-03T09:00:00Z' }, apres: { chemin: B, prisLe: '2026-12-03T12:00:00Z' },
};
const choisie: PaireDeLAlbum = { ...base, site: choixDuSite(base, { geste: 'Un geste', detail: 'Une séance' }, '2026-12-03T13:00:00Z', 'Direction') };
const PAIRES: Record<string, PaireDeLAlbum> = {
  choisie,
  nonChoisie: base,
  sansApres: { ...choisie, apres: undefined },
  apresReprise: { ...choisie, apres: { chemin: C, prisLe: '2026-12-03T14:00:00Z' } },
  cheminFaux: { ...choisie, avant: { chemin: 'c1/rdv1/avant.jpg', prisLe: '' } },
  siteSansJour: { ...choisie, site: { ...choisie.site!, le: 'hier' } },
  siteTexte: { ...choisie, site: 'oui' as never },
  siteSansChemins: { ...choisie, site: { le: '2026-12-03T13:00:00Z', geste: 'g', detail: 'd' } as never },
  choisieLe1: { ...choisie, site: { ...choisie.site!, le: '2026-12-01T10:00:00Z' } },
};
const casDuSite: { paire: string; fiche: string; jour: string; raison: string }[] = [];
for (const [np, p] of Object.entries(PAIRES)) {
  for (const nf of ['bonne', 'reseauxSeul', 'vitrineSeule', 'retiree', 'expiree', 'mineureSansParent', 'mineureAvecParent', 'resigneeLe4', 'vide']) {
    for (const jour of ['2026-12-03', '2026-12-05', '2031-09-07']) {
      casDuSite.push({ paire: np, fiche: nf, jour, raison: surLeSite(p, FICHES[nf], jour).raison });
    }
  }
}

/* ── LA GARDE ─────────────────────────────────────────────────────── */
const g = (fiche: FicheDuDroit, jour: string, p: Pick<PaireDeLAlbum, 'jour'> = base) => gardeDeLaPaire(p, fiche, jour);
const garde = {
  consentie: g(FICHES.bonne, '2026-12-03'),
  consentieReseauxSeul: g(FICHES.reseauxSeul, '2026-12-03'),
  sansAccord: g(FICHES.vide, '2026-12-03'),
  simulationSeule: g({ accordImage: accord({ usages: ['simulation'] }) }, '2026-12-03'),
  retireeTard: g({ accordImage: accord({ retireLe: '2027-11-20' }) }, '2027-11-21'),
  retireeTot: g(FICHES.retiree, '2026-12-03'),
  expireeVieille: g(FICHES.expiree, '2026-12-03', { jour: '2020-03-01' }),
  retireeVraiVieille: g(FICHES.retireeVrai, '2028-06-01', { jour: '2026-12-03' }),
  jourIllisible: g(FICHES.vide, '2030-01-01', { jour: 'un jour' }),
  incomplete: g(FICHES.sansSignature, '2026-12-03'),
};
const effacer = {
  leJourMeme: aEffacer(base, FICHES.vide, '2027-12-03'),
  leLendemain: aEffacer(base, FICHES.vide, '2027-12-04'),
  consentieDansDixAns: aEffacer(base, { accordImage: accord({ mois: 1200 }) }, '2036-12-04'),
  sansDate: aEffacer({ jour: '' }, FICHES.vide, '2099-01-01'),
  retireeErreurLeLendemain: aEffacer({ jour: '2025-01-01' }, { accordImage: accord({ retireLe: '2026-12-02' }) }, '2026-12-03'),
  retireeTrenteEtUn: aEffacer({ jour: '2025-01-01' }, { accordImage: accord({ retireLe: '2026-12-02' }) }, '2027-01-02'),
};

/* ── LES GESTES ───────────────────────────────────────────────────── */
const pose1 = paireAvecLaPhoto(undefined, { branchId: 'b1', clientId: 'c1', rdvId: 'rdv9', jour: '2026-12-03' }, 'avant', { chemin: A, prisLe: 'x' });
const pose2 = paireAvecLaPhoto(pose1.paire, pose1.paire, 'avant', { chemin: C, prisLe: 'y' });
const pose3 = paireAvecLaPhoto(pose2.paire, pose2.paire, 'apres', { chemin: B, prisLe: 'z' });
const ote = paireSansLaPhoto(choisie, 'apres');

/* ── LA FILE ──────────────────────────────────────────────────────── */
const e = (id: string, prisLe: string, prochainMs: number): EnvoiEnAttente => ({
  id, chemin: A, moment: 'avant', rdvId: 'r', clientId: 'c', branchId: 'b', jour: '2026-12-03', prisLe, octets: 1, essais: 0, prochainMs,
});
const file = [e('2', '2026-12-03T10:00:00Z', 0), e('1', '2026-12-03T09:00:00Z', 0), e('3', '2026-12-03T08:00:00Z', 5_000)];

let jette = '';
try { cheminDeLAlbum('court'); } catch (x) { jette = x instanceof Error ? x.message : String(x); }

export const resultat = {
  constantes: {
    compartiment: COMPARTIMENT_DE_L_ALBUM, table: TABLE_DE_L_ALBUM, garde: MOIS_DE_GARDE_SANS_ACCORD, apres: JOURS_APRES_LA_FIN_DU_DROIT,
    adresse: DUREE_DE_L_ADRESSE_S, site: USAGE_DU_SITE, atelier: USAGE_DE_L_ATELIER, auPlus: PAIRES_AU_SITE_AU_PLUS,
    sansTerme: [MOIS_D_UN_ACCORD_SANS_TERME, MOIS_AVANT_LE_CHAMP], octets: OCTETS_MAX_DE_L_ALBUM, cote: COTE_MAX_DE_L_ALBUM,
  },
  droit: Object.fromEntries(casDuDroit.filter((c) => c.jour === '2026-12-03' && c.usage === 'vitrine').map((c) => [c.fiche, c.raison])),
  bornes: {
    finBonne: droitDeLaFiche(FICHES.bonne, 'vitrine', '2031-09-06'),
    lendemain: droitDeLaFiche(FICHES.bonne, 'vitrine', '2031-09-07').raison,
    debordement: [droitDeLaFiche(FICHES.debordement, 'vitrine', '2027-03-03').raison, droitDeLaFiche(FICHES.debordement, 'vitrine', '2027-03-04').raison],
    majeureDuJour: droitDeLaFiche(FICHES.majeureDuJour, 'vitrine', '2026-12-03').raison,
    mineureDemain: droitDeLaFiche(FICHES.mineureDemain, 'vitrine', '2026-12-03').raison,
  },
  plusPermissif,
  termes,
  aLaMain: { fiche: aAccorde(FICHES.aLaMainSeulement as never, 'vitrine'), album: droitDeLaFiche(FICHES.aLaMainSeulement, 'vitrine', '2026-12-03').raison },
  album: { bonne: droitDeLAlbum(FICHES.bonne, '2026-12-03'), simulation: droitDeLAlbum({ accordImage: accord({ usages: ['simulation'] }) }, '2026-12-03') },
  site: Object.fromEntries(casDuSite.filter((c) => c.jour === '2026-12-03').map((c) => [`${c.paire}/${c.fiche}`, c.raison])),
  siteLe5: { resigneeLe4: surLeSite(choisie, FICHES.resigneeLe4, '2026-12-05').raison },
  choisissable: [peutEtreChoisiePourLeSite(base, FICHES.bonne, '2026-12-03'), peutEtreChoisiePourLeSite(base, FICHES.reseauxSeul, '2026-12-03'), peutEtreChoisiePourLeSite(PAIRES.sansApres, FICHES.bonne, '2026-12-03')],
  atelier: [aLAtelier(base, FICHES.reseauxSeul, '2026-12-03'), aLAtelier(base, FICHES.vitrineSeule, '2026-12-03'), aLAtelier(PAIRES.sansApres, FICHES.bonne, '2026-12-03'), aLAtelier({ ...base, avant: undefined, apres: undefined }, FICHES.bonne, '2026-12-03'), aLAtelier(base, FICHES.retiree, '2026-12-03')],
  garde, effacer,
  gestes: {
    pose1: [pose1.paire.id, !!pose1.paire.avant, pose1.ancien ?? null], pose2: [pose2.paire.avant?.chemin === C, pose2.ancien === A],
    pose3: [pose3.paire.apres?.chemin === B, pose3.ancien ?? null], ote: [!!ote.paire.apres, !!ote.paire.site, ote.ancien === B, !!ote.paire.avant],
  },
  chemins: { A, forme: [estUnCheminDeLAlbum(A), estUnCheminDeLAlbum('seances/abc.jpg'), estUnCheminDeLAlbum('c1/rdv/avant.jpg'), estUnCheminDeLAlbum(`seances/${'A'.repeat(32)}.jpg`)], jette },
  file: {
    horsLigne: aEnvoyerMaintenant(file, 1_000, false).map((x) => x.id),
    enLigne: aEnvoyerMaintenant(file, 1_000, true).map((x) => x.id),
    plusTard: aEnvoyerMaintenant(file, 6_000, true).map((x) => x.id),
    attentes: [0, 1, 2, 5, 6, 20].map((n) => (prochainEssaiMs(n, 0)) / 1000),
  },
  legende: [legendeDuSite([{ nom: 'Le Souffle (lavage)', minutes: 45 }, { nom: 'Retouche', minutes: 165 }, { nom: 'Le Souffle (lavage)', minutes: 0 }]), legendeDuSite([]), legendeDuSite([{ nom: '  ', minutes: 60 }])],
  phrases: [
    ditLaPlace(choisie, FICHES.bonne, '2026-12-03'), ditLaPlace(base, FICHES.bonne, '2026-12-03'), ditLaPlace(base, FICHES.vide, '2026-12-03'),
    ditLaPlace(PAIRES.apresReprise, FICHES.bonne, '2026-12-03'), ditLaPlace(PAIRES.sansApres, FICHES.bonne, '2026-12-03'), ditLaPlace(base, FICHES.retiree, '2026-12-03'),
    ditLaGarde(garde.consentie), ditLaGarde(garde.sansAccord), ditLaGarde(garde.jourIllisible), ...Object.values(RAISON_DITE),
  ],
  /* Les cas des deux juges, pour la base. */
  jumeaux: {
    fiches: FICHES,
    paires: PAIRES,
    droit: casDuDroit.map(({ fiche, usage, jour, raison }) => ({ fiche, usage, jour, raison })),
    site: casDuSite,
  },
};
