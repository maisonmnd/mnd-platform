/* LE SITE VERS LE TRÔNE, ÉPROUVÉ — `node scripts/verifie-le-site-vers-le-trone.mjs`.

   1er décembre 2026 (« La prochaine action », lot 4b : le site vers le
   Trône ; choix C06, C07, C09 : oui de Yéman). Ce banc tient :
     ① l'offre de chaque page du site, de chaque envie, de chaque parcours de
       la consultation, et qu'un lien d'avant garde la sienne ;
     ② Réparer, deux chemins : La Retouche réservée tout de suite, la zone
       qui s'affine par la visio, la règle LUE dans Vos envies (jamais en dur) ;
     ③ ce que le site dépose pour le Trône (offre, page d'origine, ses
       réponses, le rendez-vous recommandé, le rendez-vous pris), et ce que
       le serveur en garde (depotPropre) ;
     ④ les VRAIES fonctions `demande-submit` et `push-notify` (mode
       tunnel-submit), contre une base simulée : ce qu'elles écrivent ;
     ⑤ les branchements (l'îlot, Votre moment, la réservation, Vos envies) ;
     ⑥ les pages générées (si `revelateur/` est là) ;
     ⑦ le réglage `reglage_reparer_deux_chemins_20261201.sql`, joué dans
       PGlite quand BANC_PGLITE le permet, et sa lettre sinon.
   Tout est inventé. Sortie ASCII : la console de Windows. */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  ENVIES_DE_DEPART, ENVIE_A_REPARER, SOUCI_A_REPRENDRE, SOUCI_D_UNE_ZONE, affichesDuSouci, cheminsDesSoucis, enviesSures, poseUnSouci, regleDuSouci,
  soucisSurs, zoneDemandee, type Contexte, type ReglagesDesEnvies,
} from '../src/shared/envies-pur';
import { OFFRES, offreDeLEnvie, offreDeLaDemande } from '../src/shared/prochaine-action-pur';
import { OFFRES_DE_LA_MAISON, cleDeLOffre, pageDOrigine } from '../src/apps/revelateur/offres-de-la-maison';
import { PAGES } from '../src/apps/revelateur/contenu';
import {
  REPONSES_VIDES, SOUHAITS, ZONES, consultationADeposer, lignesDesReponses, offreDeLaConsultation, rendezVousRecommandeDe, sesReponsesDe, tranchesDe,
  type BesoinDuSite, type Reponses,
} from '../src/apps/revelateur/parcours-en-affiches-pur';
import { depotPropre } from '../src/shared/depot-de-la-consultation-pur';
import type { Bande } from '../src/apps/revelateur/prix-calibre';

let n = 0;
/* Les échecs se comptent ici : PGlite remet `process.exitCode` à zéro en se fermant. */
let ko = 0;
const ascii = (v: unknown): string =>
  (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${ascii(obtenu)}`}`);
  if (!ok) console.log(`       attendu ${ascii(attendu)}`);
};
const lf = (f: string): string => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const sansCommentaires = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/* ── ① L'OFFRE DE CHAQUE PAGE, DE CHAQUE ENVIE, DE CHAQUE PARCOURS ──────── */
dit('les six offres du site sont celles du Trone, dans le meme ordre', [...OFFRES], OFFRES_DE_LA_MAISON.map((o) => o.cle));
dit('chaque offre de la porte de la reservation se transmet par sa propre cle', OFFRES_DE_LA_MAISON.map((o) => o.cle),
  OFFRES_DE_LA_MAISON.map((o) => cleDeLOffre(o.besoin, o.famille ?? '')));
dit('le Trone range la reservation de chaque offre dans cette offre (besoin et famille)', OFFRES_DE_LA_MAISON.map((o) => o.cle),
  OFFRES_DE_LA_MAISON.map((o) => offreDeLaDemande({ besoin: o.besoin, famille: o.famille })));
const SIX = ['/premiere-couronne/', '/reparation-locks/', '/entretien-locks/', '/soins-locks/', '/couleur-locks/', '/mnd-kids/'];
const pagesDOffre = SIX.map((c) => PAGES.find((p) => p.chemin === c));
dit('chaque page d offre existe au contenu', SIX, pagesDOffre.map((p) => p?.chemin ?? null));
dit('chaque page d offre mene a la reservation de SON offre (son parcours, sa famille)', SIX.map((c) => offreDeLaDemande({ page: c })),
  pagesDOffre.map((p) => cleDeLOffre((p?.besoin ?? 'inconnu') as never, (p?.cta as { famille?: 'soins' | 'couleur' } | undefined)?.famille ?? '')));
dit('un lien d avant sans famille garde son parcours ; une formation, a choisir : aucune offre', ['entretenir', 'reparer', '', ''],
  [cleDeLOffre('entretien', ''), cleDeLOffre('reparation', ''), cleDeLOffre('formation', ''), cleDeLOffre('inconnu', '')]);

const S = ENVIES_DE_DEPART();
dit('chaque envie de la semence se range dans une des six offres (C06)', S.envies.map(() => true), S.envies.map((e) => !!offreDeLEnvie(e.id)));
dit('Volume, Structure et a defaire dans Reparer ; Finition et Grands jours dans Entretenir ; Lavage et Hydratation dans Soins', [
  'reparer', 'reparer', 'reparer', 'entretenir', 'entretenir', 'soins', 'soins', 'couleur', 'kids', 'creer',
], ['volume', 'structure', 'defaire', 'finition', 'grands-jours', 'lavage', 'hydratation', 'couleur', 'enfants', 'creer'].map((id) => offreDeLEnvie(id)));
const R0 = (x: Partial<Reponses>): Reponses => ({ ...REPONSES_VIDES, pour: 'moi', locks: 'maison', ...x });
dit('l offre d une consultation : un enfant MND Kids ; sans locks Creer ; a defaire Reparer ; un souci Reparer', ['kids', 'creer', 'reparer', 'reparer'], [
  offreDeLaConsultation('envies', R0({ pour: 'enfant', etat: 'bien', envies: ['lavage'] })), offreDeLaConsultation('modele', R0({ locks: 'aucune' })),
  offreDeLaConsultation('defaire', R0({ locks: 'defaire' })), offreDeLaConsultation('envies', R0({ etat: 'souci', envies: ['reparer'] })),
]);
dit('en forme : l offre des envies qui menent a CE rendez-vous, sinon la premiere de ses envies', ['soins', 'reparer', 'entretenir', undefined], [
  offreDeLaConsultation('envies', R0({ etat: 'bien', envies: ['volume', 'lavage'] }), ['lavage']),
  offreDeLaConsultation('envies', R0({ etat: 'bien', envies: ['volume', 'lavage'] }), ['volume']),
  offreDeLaConsultation('envies', R0({ etat: 'bien', envies: ['finition'] })),
  offreDeLaConsultation('envies', R0({ etat: 'bien', envies: ['ev-inconnue'] })),
]);

/* ── ② RÉPARER, DEUX CHEMINS ───────────────────────────────────────────── */
const ouverte: Contexte = { seReserve: () => true, visioOuverte: true };
const RETOUCHE = 'sv-retouches-post-reprise';
dit('la semence : quelques locks a reprendre en Rituel (La Retouche), une zone en Visio avec la zone', [
  { besoin: 'bs-souci-reprendre', chemin: 'rituel', rituels: [RETOUCHE], zone: false }, { besoin: 'bs-souci-zone', chemin: 'visio', rituels: [], zone: true },
], S.soucis);
dit('quelques locks a reprendre : La Retouche, reservee tout de suite, sans visio, faites a la Maison comme ailleurs', [
  { rituel: { prestations: [RETOUCHE], envies: ['reparer'], besoins: [SOUCI_A_REPRENDRE] }, regard: null },
  { rituel: { prestations: [RETOUCHE], envies: ['reparer'], besoins: [SOUCI_A_REPRENDRE] }, regard: null },
], [affichesDuSouci(S, 'maison', ouverte, [SOUCI_A_REPRENDRE]), affichesDuSouci(S, 'ailleurs', ouverte, [SOUCI_A_REPRENDRE])]);
dit('une zone qui s affine : la visio d abord (faites a la Maison), les rendez-vous de Reparer (ailleurs), jamais un rituel', [
  { rituel: null, regard: { envies: ['reparer'], visio: true, privee: false } }, { rituel: null, regard: { envies: ['reparer'], visio: true, privee: true } },
], [affichesDuSouci(S, 'maison', ouverte, [SOUCI_D_UNE_ZONE]), affichesDuSouci(S, 'ailleurs', ouverte, [SOUCI_D_UNE_ZONE])]);
dit('les autres soucis ne changent pas : la regle du 18 novembre, avec ou sans soucis dits', [
  affichesDuSouci(S, 'maison', ouverte), affichesDuSouci(S, 'ailleurs', ouverte),
], [affichesDuSouci(S, 'maison', ouverte, ['bs-012', 'bs-013']), affichesDuSouci(S, 'ailleurs', ouverte, ['bs-012'])]);
dit('un souci au rituel et un autre au regard : le rituel ET la Maison qui regarde, comme pour les envies', {
  rituel: { prestations: [RETOUCHE], envies: ['reparer'], besoins: [SOUCI_A_REPRENDRE] }, regard: { envies: ['reparer'], visio: true, privee: false },
}, affichesDuSouci(S, 'maison', ouverte, [SOUCI_A_REPRENDRE, 'bs-012']));
dit('La Retouche que le serveur refuserait, que la garde ecarte, ou qui ne tient pas : la Maison regarde', [true, true, true], [
  affichesDuSouci(S, 'maison', { ...ouverte, seReserve: (id) => id !== RETOUCHE }, [SOUCI_A_REPRENDRE]).rituel === null,
  affichesDuSouci(S, 'maison', { ...ouverte, ecartees: [RETOUCHE] }, [SOUCI_A_REPRENDRE]).rituel === null,
  affichesDuSouci(S, 'maison', { ...ouverte, tient: () => false }, [SOUCI_A_REPRENDRE]).rituel === null,
]);
dit('sans visio ouverte, la consultation privee prend sa place : il reste toujours une porte', { envies: ['reparer'], visio: false, privee: true },
  affichesDuSouci(S, 'maison', { ...ouverte, visioOuverte: false }, [SOUCI_D_UNE_ZONE]).regard);

/* LA RÈGLE EST LUE DANS VOS ENVIES, JAMAIS EN DUR : la direction la change, le site suit. */
const versLaVisio = poseUnSouci(S, SOUCI_A_REPRENDRE, { chemin: 'visio' });
const unAutre = poseUnSouci(poseUnSouci(S, 'bs-012', { chemin: 'rituel' }), 'bs-012', { rituels: ['sv-finfin-legere'] });
dit('Vos envies passe La Retouche en Visio : le site propose la visio ; un autre souci en Rituel : son rituel', [true, ['sv-finfin-legere']], [
  affichesDuSouci(versLaVisio, 'maison', ouverte, [SOUCI_A_REPRENDRE]).rituel === null,
  affichesDuSouci(unAutre, 'maison', ouverte, ['bs-012']).rituel?.prestations,
]);
dit('un document sans regle de souci : la semence ; une liste vide : aucune regle, tout souci a la Visio', [S.soucis, [], true], [
  enviesSures({ ...S, soucis: undefined }).soucis, enviesSures({ ...S, soucis: [] }).soucis,
  affichesDuSouci(enviesSures({ ...S, soucis: [] }), 'maison', ouverte, [SOUCI_A_REPRENDRE]).rituel === null,
]);
dit('les regles lues : un besoin une fois, un chemin illisible en Visio, des rituels sans double, six au plus', [
  { besoin: 'a', chemin: 'rituel', rituels: ['x', 'y'], zone: false }, { besoin: 'b', chemin: 'visio', rituels: [], zone: true },
], soucisSurs([{ besoin: ' a ', chemin: 'rituel', rituels: ['x', 'x', 'y', 3, ''] }, { besoin: 'a', chemin: 'visio' }, { besoin: 'b', chemin: 'autre', zone: true }, 'texte', { chemin: 'rituel' }, null]));
dit('regler au Trone : Rituel, ses rituels (six au plus), la zone ; revenue au defaut, la regle s efface ; rien ne change : le meme document', [
  { besoin: 'bs-020', chemin: 'rituel', rituels: [], zone: false }, 6, false, true,
], [
  regleDuSouci(poseUnSouci(S, 'bs-020', { chemin: 'rituel' }), 'bs-020'),
  regleDuSouci(poseUnSouci(S, 'bs-020', { rituels: ['1', '2', '3', '4', '5', '6', '7'] }), 'bs-020').rituels.length,
  poseUnSouci(S, SOUCI_D_UNE_ZONE, { zone: false }).soucis.some((x) => x.besoin === SOUCI_D_UNE_ZONE),
  poseUnSouci(S, SOUCI_D_UNE_ZONE, { zone: true }) === S,
]);
dit('passer en Visio garde ses rituels, pour le retour', [RETOUCHE], regleDuSouci(versLaVisio, SOUCI_A_REPRENDRE).rituels);
dit('la zone se demande pour le souci que Vos envies regle ainsi, et pour lui seul', [true, false, false], [
  zoneDemandee(S, ['bs-012', SOUCI_D_UNE_ZONE]), zoneDemandee(S, [SOUCI_A_REPRENDRE, 'bs-012']), zoneDemandee(poseUnSouci(S, SOUCI_D_UNE_ZONE, { zone: false }), [SOUCI_D_UNE_ZONE]),
]);
dit('cheminsDesSoucis dit ce que prend le rituel et ce que la Maison regarde', { prestations: [RETOUCHE], parLeRituel: [SOUCI_A_REPRENDRE], aVoir: ['bs-012', SOUCI_D_UNE_ZONE] },
  cheminsDesSoucis(S, [SOUCI_A_REPRENDRE, 'bs-012', SOUCI_D_UNE_ZONE], ouverte));
dit('la zone et le souhait : cinq zones, trois souhaits, jamais « extensions »', [5, 3, false],
  [ZONES.length, SOUHAITS.length, /extension|faux cheveux/i.test(JSON.stringify([ZONES, SOUHAITS]))]);

/* ── ③ CE QUE LE SITE DÉPOSE POUR LE TRÔNE ──────────────────────────────── */
const BANDES: Bande[] = [{ id: 'cal-jumbo', name: 'Jumbo', maxLocks: 80, coef: 0.8, durCoef: 0.8 }, { id: 'cal-medium', name: 'Medium', maxLocks: 150, coef: 0.8, durCoef: 1 }];
const T = tranchesDe(BANDES);
const BS: BesoinDuSite[] = [
  { id: SOUCI_D_UNE_ZONE, famille: 'reparer', mots: 'Une zone s’affine', garde: false },
  { id: SOUCI_A_REPRENDRE, famille: 'reparer', mots: 'Quelques locks à reprendre', garde: false },
];
const reparer = S.envies.filter((e) => e.id === ENVIE_A_REPARER);
const REP_Z: Reponses = { ...REPONSES_VIDES, pour: 'moi', locks: 'maison', etat: 'souci', envies: ['reparer'], besoins: [SOUCI_D_UNE_ZONE], nombre: '120', calibre: 'cal-medium', longueur: 'mi-long', zone: 'sommet', souhait: 'volume' };
const aZ = affichesDuSouci(S, 'maison', ouverte, REP_Z.besoins);
const depotZ = consultationADeposer({
  id: 'cg-banc-1', maintenant: '2026-12-01T10:00:00.000Z', prenom: 'Abla', telephone: '+229 01 00 00 00 71', devise: 'XOF', branchId: 'br',
  parcours: 'envies', reponses: REP_Z, envies: reparer, besoins: BS.slice(0, 1), tranche: T[1], epaisseur: null, fiche: null, rendezVous: 'visio',
  offre: offreDeLaConsultation('envies', REP_Z, aZ.regard?.envies), pageDOrigine: '/reparation-locks/', recommande: rendezVousRecommandeDe(aZ),
});
dit('la zone qui s affine deposee : offre Reparer, sa page, le rendez-vous recommande, le rendez-vous pris', ['reparer', '/reparation-locks/', { visio: true }, { genre: 'visio' }],
  [depotZ.offre, depotZ.pageDOrigine, depotZ.rendezVousRecommande, depotZ.rendezVousPris]);
dit('ses reponses pour le Trone : ce qu elle observe, ou, ce qu elle souhaite, sa couronne', {
  pour: 'moi', locks: 'maison', etat: 'souci', observe: ['Une zone s’affine'], zone: 'Le sommet', souhaite: ['Retrouver du volume'], couronne: '120 locks · Medium · Mi-longues',
}, (({ fiche: _f, ...x }) => x)(depotZ.sesReponses ?? { fiche: [] } as never));
dit('ses lignes disent ou et son souhait, apres ce qui ne va pas ; answers garde leurs identifiants', [
  [['Pour', 'Elle'], ['Ses locks', 'Des locks faites à la Maison MND'], ['État', 'Un souci'], ['Ce qui ne va pas', 'Une zone s’affine'], ['Où', 'Le sommet'], ['Son souhait', 'Retrouver du volume'], ['Locks', '120 · Medium'], ['Longueur', 'Mi-longues']],
  'sommet', 'volume',
], [depotZ.sesReponses?.fiche, (depotZ.answers as { zone?: string }).zone, (depotZ.answers as { souhait?: string }).souhait]);
dit('jamais la cle « reservation » : le Trone la lit encore avec son ancien sens (mode, date, heure)', false, 'reservation' in depotZ);
const depotJNSP = consultationADeposer({
  id: 'cg-banc-2', maintenant: 'x', prenom: 'B', telephone: 't', devise: 'XOF', branchId: 'br', parcours: 'envies',
  reponses: { ...REP_Z, souhait: 'inconnu', longueur: 'inconnue' }, envies: reparer, besoins: BS.slice(0, 1), tranche: T[1], epaisseur: null, fiche: null, rendezVous: 'privee',
  moment: { jour: '2026-12-04', heure: '10:30' },
});
dit('« Je ne sais pas » ne part jamais tel quel ; le rendez-vous pris dit son moment', [false, ['À voir avec la Maison'], { genre: 'privee', jour: '2026-12-04', heure: '10:30' }],
  [/je ne sais pas/i.test(JSON.stringify(depotJNSP)), depotJNSP.sesReponses?.souhaite, depotJNSP.rendezVousPris]);
const enForme = sesReponsesDe({ parcours: 'envies', reponses: { ...REP_Z, etat: 'bien', envies: ['lavage'], zone: 'sommet', souhait: 'volume' }, envies: S.envies.filter((e) => e.id === 'lavage'), besoins: [], tranche: T[1], epaisseur: null, fiche: null });
dit('en forme : ses envies sont ce qu elle souhaite ; ni observation, ni zone', [['Lavage'], [], undefined, false], [enForme.souhaite, enForme.observe, enForme.zone, enForme.fiche.some(([k]) => k === 'Où')]);
dit('les lignes pour le Trone sont celles de la fiche de la consultation, sans le rendez-vous demande', (depotZ.answers as { fiche: [string, string][] }).fiche.slice(0, -1),
  lignesDesReponses({ parcours: 'envies', reponses: REP_Z, envies: reparer, besoins: BS.slice(0, 1), tranche: T[1], epaisseur: null, fiche: null }));
const garde = depotPropre(JSON.parse(JSON.stringify(depotZ)), { parLEquipe: false });
dit('le serveur garde tout ce que le Trone lit, d un depot public', [true, 'reparer', '/reparation-locks/', 'Le sommet', { visio: true }, { genre: 'visio' }], [
  garde.ok, garde.ok ? garde.data.offre : null, garde.ok ? garde.data.pageDOrigine : null, garde.ok ? (garde.data.sesReponses as { zone?: string }).zone : null,
  garde.ok ? garde.data.rendezVousRecommande : null, garde.ok ? garde.data.rendezVousPris : null,
]);
dit('la retouche reservee : rendez-vous recommande, le rituel ; aucune visio', { rituel: [RETOUCHE] }, rendezVousRecommandeDe(affichesDuSouci(S, 'maison', ouverte, [SOUCI_A_REPRENDRE])));
dit('la page d origine : un chemin de la meme origine, jamais une autre, jamais elle-meme', ['/soins-locks/', '', '', '', '/'], [
  pageDOrigine('https://site.exemple/soins-locks/?x=1#y', 'https://site.exemple', '/reserver/'), pageDOrigine('https://ailleurs.exemple/soins-locks/', 'https://site.exemple', '/reserver/'),
  pageDOrigine('https://site.exemple/reserver/', 'https://site.exemple', '/reserver/'), pageDOrigine('', 'https://site.exemple', '/reserver/'), pageDOrigine('https://site.exemple/', 'https://site.exemple', '/reserver/'),
]);

/* ── ④ LES VRAIES FONCTIONS, CONTRE UNE BASE SIMULÉE ───────────────────── */
type Ligne = Record<string, any>;
const TABLES: Record<string, Ligne[]> = {};
const table = (t: string): Ligne[] => (TABLES[t] ??= []);
function valeur(l: Ligne, col: string): unknown {
  const m = /^data((?:->[A-Za-z0-9_]+)*)->>([A-Za-z0-9_]+)$/.exec(col);
  if (!m) return l[col];
  let v: any = l.data;
  for (const k of m[1].split('->').filter(Boolean)) v = v?.[k];
  v = v?.[m[2]];
  return v === undefined || v === null ? null : typeof v === 'object' ? JSON.stringify(v) : String(v);
}
function projette(l: Ligne, cols: string): Ligne {
  if (!cols || cols.trim() === '*') return structuredClone(l);
  const r: Ligne = {};
  for (const brut of cols.split(',').map((c) => c.trim()).filter(Boolean)) {
    const [alias, chemin] = brut.includes(':') ? brut.split(':') : [brut.replace(/^data->>/, ''), brut];
    r[alias] = structuredClone(valeur(l, chemin));
  }
  return r;
}
class Requete {
  private filtres: ((l: Ligne) => boolean)[] = [];
  private mode: 'select' | 'update' | 'upsert' | 'insert' | 'delete' = 'select';
  private cols = '*';
  private rendre = false;
  private tete = false;
  private plafond = Infinity;
  private seule: 'non' | 'peut-etre' | 'oui' = 'non';
  private charge: any = null;
  private options: any = {};
  constructor(private t: string) {}
  select(cols = '*', o: { count?: string; head?: boolean } = {}) {
    if (this.mode === 'select') { this.cols = cols; this.tete = !!o.head; } else { this.rendre = true; this.cols = cols; }
    return this;
  }
  eq(c: string, v: unknown) { this.filtres.push((l) => String(valeur(l, c)) === String(v)); return this; }
  neq(c: string, v: unknown) { this.filtres.push((l) => String(valeur(l, c)) !== String(v)); return this; }
  gt(c: string, v: unknown) { this.filtres.push((l) => String(valeur(l, c) ?? '') > String(v)); return this; }
  gte(c: string, v: unknown) { this.filtres.push((l) => String(valeur(l, c) ?? '') >= String(v)); return this; }
  lt(c: string, v: unknown) { this.filtres.push((l) => String(valeur(l, c) ?? '') < String(v)); return this; }
  lte(c: string, v: unknown) { this.filtres.push((l) => String(valeur(l, c) ?? '') <= String(v)); return this; }
  in(c: string, vs: unknown[]) { const s = new Set(vs.map(String)); this.filtres.push((l) => s.has(String(valeur(l, c)))); return this; }
  is(c: string, v: unknown) { this.filtres.push((l) => (valeur(l, c) ?? null) === v); return this; }
  limit(k: number) { this.plafond = k; return this; }
  order() { return this; }
  maybeSingle() { this.seule = 'peut-etre'; return this; }
  single() { this.seule = 'oui'; return this; }
  update(d: any) { this.mode = 'update'; this.charge = d; return this; }
  upsert(d: any, o: any = {}) { this.mode = 'upsert'; this.charge = d; this.options = o; return this; }
  insert(d: any) { this.mode = 'insert'; this.charge = d; return this; }
  delete() { this.mode = 'delete'; return this; }
  private execute(): { data: any; error: any; count?: number } {
    const lignes = table(this.t);
    const cle = this.options.onConflict ?? (this.t === 'documents' ? 'key' : 'id');
    if (this.mode === 'insert' || this.mode === 'upsert') {
      const faites: Ligne[] = [];
      for (const brut of [].concat(this.charge)) {
        const l: Ligne = { at: new Date().toISOString(), ...structuredClone(brut) };
        const i = lignes.findIndex((x) => x[cle] !== undefined && x[cle] === l[cle]);
        if (i >= 0 && this.mode === 'insert') return { data: null, error: { code: '23505', message: 'duplicate key' } };
        if (i >= 0) { if (this.options.ignoreDuplicates) continue; lignes[i] = l; } else lignes.push(l);
        faites.push(l);
      }
      return { data: this.rendre ? faites.map((l) => projette(l, this.cols)) : null, error: null };
    }
    const vues = lignes.filter((l) => this.filtres.every((f) => f(l)));
    if (this.mode === 'delete') { TABLES[this.t] = lignes.filter((l) => !vues.includes(l)); return { data: null, error: null }; }
    if (this.mode === 'update') {
      for (const l of vues) Object.assign(l, structuredClone(this.charge));
      return { data: this.rendre ? vues.map((l) => projette(l, this.cols)) : null, error: null };
    }
    if (this.tete) return { data: null, error: null, count: vues.length };
    const data = vues.slice(0, this.plafond).map((l) => projette(l, this.cols));
    if (this.seule !== 'non') return { data: data[0] ?? null, error: null };
    return { data, error: null, count: vues.length };
  }
  then(ok: (r: any) => unknown, ko?: (e: unknown) => unknown) {
    try { return Promise.resolve(this.execute()).then(ok, ko); } catch (e) { return Promise.reject(e).then(ok, ko); }
  }
}
const client = {
  from: (t: string) => new Requete(t),
  rpc: async () => ({ data: null, error: { message: 'rpc absente du banc' } }),
  auth: { getUser: async () => ({ data: { user: null }, error: null }) },
  storage: { from: () => ({}) },
};
const ENV: Record<string, string | undefined> = { SUPABASE_URL: 'http://faux.local', SUPABASE_SERVICE_ROLE_KEY: 'le-secret-du-banc', WA_TOKEN: 'jeton-de-banc', WA_PHONE_ID: '1234' };
const SERVIS: ((req: Request) => Promise<Response>)[] = [];
const EN_FOND: Promise<unknown>[] = [];
(globalThis as any).__faux = { client: () => client };
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { SERVIS.push(h); } };
(globalThis as any).EdgeRuntime = { waitUntil: (p: Promise<unknown>) => { EN_FOND.push(p); } };
(globalThis as any).fetch = async (url: string) => (String(url).includes('graph.facebook.com')
  ? new Response(JSON.stringify({ messages: [{ id: 'wamid.banc' }] }), { status: 200 })
  : new Response(JSON.stringify({ sent: 0 }), { status: 200 }));
console.error = () => {};

const ds = await import('../supabase/functions/demande-submit/index.ts') as any;
await import('../supabase/functions/push-notify/index.ts');
const [servirDemande, servirPush] = SERVIS;
let ip = 0;
const poste = async (servir: (r: Request) => Promise<Response>, corps: unknown) => {
  const r = await servir(new Request('http://faux.local/functions/v1/x', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.4.0.${++ip}` }, body: JSON.stringify(corps),
  }));
  return { statut: r.status, corps: await r.json().catch(() => null) };
};
const demandeDe = async (data: Record<string, unknown>) => {
  const r = await poste(servirDemande, { genre: 'prospect', data: { consentement: true, prenom: 'Abla', dial: '+229', ...data } });
  await Promise.allSettled(EN_FOND.splice(0));
  return { r, ligne: table('demandes').find((d) => d.id === r.corps?.id)?.data as Record<string, unknown> | undefined };
};

const soins = await demandeDe({ telephone: '01 97 00 00 41', besoin: 'entretien', famille: 'soins', offre: 'soins', page: '/reserver/', pageDOrigine: '/soins-locks/' });
dit('S1 la reservation des Soins : offre, famille et page d origine sur la demande', [true, 'soins', 'soins', '/soins-locks/', '/reserver/'],
  [soins.r.corps?.ok, soins.ligne?.offre, soins.ligne?.famille, soins.ligne?.pageDOrigine, soins.ligne?.page]);
dit('S2 le fil des Conversations dit l offre par son nom, plus « Entretenir ma couronne »', [true, false],
  [String(table('messages_wa').find((m) => m.id === `site-${soins.r.corps?.id}`)?.data?.texte ?? '').split('\n').includes('Soins'),
    String(table('messages_wa').find((m) => m.id === `site-${soins.r.corps?.id}`)?.data?.texte ?? '').includes('Entretenir ma couronne')]);
const ancienne = await demandeDe({ telephone: '01 97 00 00 42', besoin: 'reparation', page: '/reserver/' });
const couleur = await demandeDe({ telephone: '01 97 00 00 43', besoin: 'entretien', famille: 'couleur', page: '/reserver/' });
const rappel = await demandeDe({ telephone: '01 97 00 00 44', besoin: 'inconnu', page: '/rappel/' });
dit('S3 une page d avant (un lien deja envoye) : l offre tiree du besoin et de la famille ; sans besoin, aucune', ['reparer', 'couleur', undefined, false],
  [ancienne.ligne?.offre, couleur.ligne?.offre, rappel.ligne?.offre, !!rappel.ligne && 'offre' in rappel.ligne]);
const forgee = await demandeDe({ telephone: '01 97 00 00 45', besoin: 'entretien', offre: 'gratuit', famille: 'tout', pageDOrigine: 'https://ailleurs.exemple/x' });
dit('S4 une offre inconnue, une famille inconnue, une adresse entiere : rien ne passe', ['entretenir', undefined, undefined],
  [forgee.ligne?.offre, forgee.ligne?.famille, forgee.ligne?.pageDOrigine]);
const rituel = await demandeDe({
  telephone: '01 97 00 00 46', besoin: 'entretien', offre: 'reparer', page: '/consultation/', pageDOrigine: '/reparation-locks/', consultationId: 'cg-banc-1',
  sesReponses: { pour: 'moi', locks: 'maison', etat: 'souci', observe: ['Quelques locks à reprendre'], souhaite: [], couronne: '120 locks · Medium', prixXof: 5000, fiche: [['Ce qui ne va pas', 'Quelques locks à reprendre'], ['x'], ['a', 'b', 'c']] },
  rendezVousRecommande: { rituel: [RETOUCHE], visio: false },
});
dit('S5 un rituel de la consultation : son offre (Reparer, plus « entretien » pour tout), ses reponses, le rendez-vous recommande, sa consultation', [
  'reparer', 'entretien', { pour: 'moi', locks: 'maison', etat: 'souci', observe: ['Quelques locks à reprendre'], couronne: '120 locks · Medium', fiche: [['Ce qui ne va pas', 'Quelques locks à reprendre']] },
  { rituel: [RETOUCHE] }, 'cg-banc-1',
], [rituel.ligne?.offre, rituel.ligne?.besoin, rituel.ligne?.sesReponses, rituel.ligne?.rendezVousRecommande, rituel.ligne?.consultationId]);
dit('S6 la regle du serveur est celle du socle (offreDeLaDemande), pour chaque besoin et chaque famille', [], (() => {
  const ecarts: string[] = [];
  for (const besoin of ['creation', 'reparation', 'entretien', 'enfant', 'formation', 'inconnu']) {
    for (const famille of [undefined, 'soins', 'couleur', 'autre']) {
      for (const offre of [undefined, ...OFFRES, 'gratuit']) {
        const socle = offreDeLaDemande({ besoin, famille, offre }) ?? '';
        const serveur = ds.offreDuSite({ besoin, famille, offre });
        if (socle !== serveur) ecarts.push(`${besoin}/${famille}/${offre}: ${socle} != ${serveur}`);
      }
    }
  }
  return ecarts;
})());
dit('S7 les six offres et leurs noms : ceux du socle', [[...OFFRES], ['Créer', 'Réparer', 'Entretenir', 'Soins', 'Couleur végétale', 'MND Kids']],
  [[...ds.OFFRES_DU_SITE], OFFRES.map((o) => ds.NOM_DE_L_OFFRE_DU_SITE[o])]);

const tunnel = async (data: Record<string, unknown>) => {
  const r = await poste(servirPush, { mode: 'tunnel-submit', consultation: { id: 'cg-propose', data } });
  return { r, ligne: table('consultations_queue').find((c) => c.id === r.corps?.id)?.data as Record<string, unknown> | undefined };
};
const depose = await tunnel(JSON.parse(JSON.stringify(depotZ)));
dit('P1 push-notify (tunnel-submit) garde l offre, la page d origine, ses reponses, le rendez-vous recommande et le rendez-vous pris', [
  true, 'reparer', '/reparation-locks/', 'Le sommet', ['Une zone s’affine'], { visio: true }, { genre: 'visio' }, 'sommet',
], [depose.r.corps?.ok, depose.ligne?.offre, depose.ligne?.pageDOrigine, (depose.ligne?.sesReponses as { zone?: string })?.zone,
  (depose.ligne?.sesReponses as { observe?: string[] })?.observe, depose.ligne?.rendezVousRecommande, depose.ligne?.rendezVousPris, (depose.ligne?.answers as { zone?: string })?.zone]);
const fausse = await tunnel({ ...JSON.parse(JSON.stringify(depotZ)), offre: 'tout', pageDOrigine: 'javascript:alert(1)' });
const sans = await tunnel({ ...JSON.parse(JSON.stringify(depotZ)), offre: undefined, pageDOrigine: undefined });
dit('P2 une offre inconnue et une page qui n est pas un chemin ne passent pas ; une page d avant n en porte pas', [true, false, false, false, false],
  [fausse.r.corps?.ok, !!fausse.ligne && 'offre' in fausse.ligne, !!fausse.ligne && 'pageDOrigine' in fausse.ligne, !!sans.ligne && 'offre' in sans.ligne, !!sans.ligne && 'pageDOrigine' in sans.ligne]);
dit('P3 l identifiant est fait par le serveur, et le depot ne dit rien de regle', [true, 0, 'aucun'],
  [/^cg-[a-z0-9]{20}$/.test(String(depose.r.corps?.id)), depose.ligne?.paidXof, depose.ligne?.reglement]);

/* ── ⑤ LES BRANCHEMENTS ────────────────────────────────────────────────── */
const ILOT = lf('src/apps/revelateur/ilots/Consultation.tsx');
const PORTES = lf('src/apps/revelateur/ilots/PortesDeLaConsultation.tsx');
const RESERVER = lf('src/apps/revelateur/ilots/Reserver.tsx');
const TRONE = lf('src/apps/trone/routes/systeme/VosEnvies.tsx');
const ENVIES = lf('src/shared/envies-pur.ts');
const PUR = lf('src/apps/revelateur/parcours-en-affiches-pur.ts');
dit('l ilot : un souci passe ses soucis a la regle, la zone se demande par la regle, Continuer attend la zone', [true, true, true], [
  ILOT.includes('(souci ? affichesDuSouci(r, rep.locks, contexte, rep.besoins) : enForme())'),
  ILOT.includes('const avecZone = zoneDemandee(r, rep.besoins);') && ILOT.includes("{mots('La zone', ZONES, rep.zone, (id) => pose({ zone: id }), 'ca-mot--nombre')}"),
  ILOT.includes('disabled={rep.besoins.length === 0 || zoneManque}') && ILOT.includes('const zoneManque = avecZone && !(rep.zone && rep.souhait);'),
]);
dit('l ilot : la consultation et le rituel portent chacun l offre de SON rendez-vous, la page d origine, ses reponses et le rendez-vous recommande', [true, true, true], [
  ILOT.includes('offre: offreDeLaConsultation(parcours, rep, affiches.regard?.envies), ...(venue ? { pageDOrigine: venue } : {}), recommande,'),
  ILOT.includes('offre: offreDeLaConsultation(parcours, rep, affiches.rituel?.envies), ...(venue ? { pageDOrigine: venue } : {}),'),
  ILOT.includes('sesReponses: sesReponsesDe(ceQuElleADit), rendezVousRecommande: recommande,'),
]);
dit('l ilot : la zone ne part qu avec le souci qui la demande ; le rituel d un souci reste « Votre rituel »', [true, true], [
  ILOT.includes('return (r.zone || r.souhait) && !(souci && zoneDemandee(d.envies, r.besoins)) ? { ...r, zone: null, souhait: null } : r;'),
  ILOT.includes("nom={parcours === 'envies' && !souci ? nomDuRituel(rep.locks) : 'Votre rituel'}"),
]);
dit('Votre moment : le rituel part a demande-submit avec ce que le Trone lit, et sa consultation deja deposee', [true, true, true], [
  /functions\.invoke\('demande-submit', \{\n\s*body: \{\n\s*genre: 'rdv',[\s\S]{0,900}\.\.\.\(transmis \?\? \{\}\),\n\s*\.\.\.\(depot \? \{ consultationId: depot \} : \{\}\),/.test(PORTES),
  PORTES.includes("besoin: 'entretien', mot: mot ?? '',"),
  PORTES.includes('consultation, consultationId, mot, transmis, pourQui,'),
]);
dit('la reservation du site : l offre lue a l ecran, sa famille et la page d origine partent a demande-submit', [true, true, true], [
  RESERVER.includes('const cleOffre = cleDeLOffre(besoin, familleOuverte);') && RESERVER.includes('const offreDite = nomDeLOffre(besoin, familleOuverte) || NOM_DU_PARCOURS[besoin];'),
  RESERVER.includes('...(cleOffre ? { offre: cleOffre } : {}),') && RESERVER.includes('...(familleOuverte ? { famille: familleOuverte } : {}),'),
  RESERVER.includes('...(venueDe() ? { pageDOrigine: venueDe() } : {}),') && RESERVER.includes('try { return pageDOrigine(document.referrer, location.origin, location.pathname); } catch { return \'\'; }'),
]);
dit('Vos envies : chaque souci de Reparer, son chemin Rituel ou Visio, ses rituels, la zone ; sous la direction seule', [true, true, true, true], [
  TRONE.includes('besoins.besoins.filter((b) => b.famille === ENVIE_A_REPARER && typeof b.mots === \'string\' && b.mots.trim() !== \'\')'),
  TRONE.includes('onClick={() => pose((d) => poseUnSouci(d, b.id, { chemin: c.id }))}') && TRONE.includes('const regle = regleDuSouci(r, b.id);'),
  TRONE.includes('pose((d) => poseUnSouci(d, b.id, { rituels: [...regle.rituels, v] }))') && TRONE.includes('pose((d) => poseUnSouci(d, b.id, { zone: !regle.zone }))'),
  TRONE.indexOf('<fieldset disabled={!estDirection} className="tev-champs">') < TRONE.indexOf('aria-label="Un souci"') && TRONE.indexOf('aria-label="Un souci"') < TRONE.indexOf('</fieldset>'),
]);
dit('la regle n est jamais ecrite en dur : ni l ilot, ni Votre moment, ni le parcours ne nomment La Retouche ou un souci', [[], 2, 2], [
  ['sv-retouches-post-reprise', 'bs-souci-', 'SOUCI_A_REPRENDRE', 'SOUCI_D_UNE_ZONE'].filter((x) => sansCommentaires(`${ILOT}\n${PORTES}\n${PUR}\n${TRONE}`).includes(x)),
  (sansCommentaires(ENVIES).match(/sv-retouches-post-reprise/g) ?? []).length,
  (sansCommentaires(ENVIES).match(/besoin: SOUCI_(A_REPRENDRE|D_UNE_ZONE)/g) ?? []).length,
]);
const DS = lf('supabase/functions/demande-submit/index.ts');
const PN = lf('supabase/functions/push-notify/index.ts');
dit('les versions du jour : demande-submit 2026-12-01-s (l histoire gardee), push-notify 2026-12-01-s', [true, true, true], [
  /^const VERSION = '2026-12-01-s · l offre transmise au Trône/m.test(DS), DS.includes('; 2026-11-29-b · le retour au pays'), PN.includes("const VERSION = '2026-12-01-s';"),
]);
dit('demande-submit ajoute sans rien renommer ; push-notify ne touche que le mode tunnel-submit', [true, true, 1], [
  DS.includes('...(d.page ? { page: texte(d.page, 120) } : {}),') && DS.includes("...(d.campagne ? { campagne: texte(d.campagne, 80) } : {}),") && DS.includes('...(duCode.offreId ? { offreId: duCode.offreId } : {}),'),
  /if \(body\.mode === 'tunnel-submit'\) \{[\s\S]{0,1400}if \(!OFFRES_DE_LA_MAISON\.includes\(String\(propre\.data\.offre \?\? ''\)\)\) delete propre\.data\.offre;/.test(PN),
  (PN.match(/OFFRES_DE_LA_MAISON/g) ?? []).length - 1,
]);
dit('aucun emoji, aucun nom de domaine, aucune cle dans les fichiers du lot', [[], []], (() => {
  const F = ['src/shared/envies-pur.ts', 'src/apps/revelateur/parcours-en-affiches-pur.ts', 'src/apps/revelateur/offres-de-la-maison.ts', 'src/apps/revelateur/ilots/Consultation.tsx',
    'src/apps/revelateur/ilots/PortesDeLaConsultation.tsx', 'src/apps/trone/routes/systeme/VosEnvies.tsx', 'supabase/reglage_reparer_deux_chemins_20261201.sql'];
  const t = F.map(lf);
  return [F.filter((_, i) => /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(t[i])), F.filter((_, i) => /maisonmnd\.|supabase\.co|github\.io|sk_live|eyJhbGci/i.test(t[i]))];
})());

/* ── ⑥ LES PAGES GÉNÉRÉES ──────────────────────────────────────────────── */
if (existsSync('revelateur/index.html')) {
  const ecarts: string[] = [];
  for (const c of SIX) {
    const f = path.join('revelateur', c, 'index.html');
    if (!existsSync(f)) { ecarts.push(`${c} absente`); continue; }
    const html = readFileSync(f, 'utf8');
    const liens = [...html.matchAll(/href="([^"]*\/reserver\/\?besoin=[^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
    if (!liens.length) { ecarts.push(`${c} sans lien de reservation`); continue; }
    for (const l of liens) {
      const q = new URLSearchParams(l.slice(l.indexOf('?')));
      const lue = cleDeLOffre((q.get('besoin') ?? 'inconnu') as never, (q.get('famille') === 'soins' || q.get('famille') === 'couleur' ? q.get('famille') : '') as 'soins' | 'couleur' | '');
      if (lue !== offreDeLaDemande({ page: c })) ecarts.push(`${c} -> ${l} (${lue})`);
    }
  }
  dit('les pages generees : chaque lien de reservation d une page d offre ouvre SON offre', [], ecarts);
  dit('les pages generees : /consultation/ et /reserver/ portent leur ilot', [true, true], [
    /data-ilot="consultation"/.test(readFileSync(path.join('revelateur', 'consultation', 'index.html'), 'utf8')),
    /data-ilot="reserver"/.test(readFileSync(path.join('revelateur', 'reserver', 'index.html'), 'utf8')),
  ]);
} else console.log('SAUTE les pages generees : revelateur/ absent (node scripts/genere-revelateur.mjs d abord)');

/* ── ⑦ LE RÉGLAGE ──────────────────────────────────────────────────────── */
const SQL = 'supabase/reglage_reparer_deux_chemins_20261201.sql';
const sql = lf(SQL);
const sqlNu = sql.replace(/^\s*--.*$/gm, '');
dit('le reglage : son repli sous RLS, deux documents seulement, rien d efface', [true, ['mnd_besoins', 'mnd_envies'], false], [
  /create table if not exists public\.repli_reparer_deux_chemins_20261201 as[\s\S]*alter table public\.repli_reparer_deux_chemins_20261201 enable row level security;/.test(sqlNu),
  [...new Set(sqlNu.match(/where d\.key = '([a-z_]+)'/g)?.map((x) => x.slice(15, -1)) ?? [])].sort(),
  /delete from|\bdrop\b|truncate|insert into/i.test(sqlNu),
]);
dit('le reglage : la regle de la semence, et jamais par-dessus celle de la direction', [true, true], [
  sqlNu.includes(`'[${JSON.stringify(S.soucis.map((x) => ({ besoin: x.besoin, chemin: x.chemin, rituels: x.rituels, zone: x.zone }))).slice(1, -1)}]'::jsonb`),
  sqlNu.includes("   and not (d.data ? 'soucis');"),
]);

const ou = process.env.BANC_PGLITE;
/* PGlite se croirait dans un navigateur : la fenêtre et le document simulés du contenu s'en vont. */
delete (globalThis as any).window;
delete (globalThis as any).document;
let PGlite: any = null;
if (ou) { try { PGlite = (await import(pathToFileURL(path.join(ou, 'node_modules/@electric-sql/pglite/dist/index.js')).href)).PGlite ?? null; } catch { PGlite = null; } }
if (!PGlite) console.log('SAUTE le reglage ne se joue pas ici, PGlite absent (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite>)');
else {
  const db = new PGlite();
  const range = (v: unknown) => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
  const egal = (nom: string, attendu: unknown, obtenu: unknown) => dit(nom, range(attendu), range(obtenu));
  try {
    const b = (id: string, famille: string, mots: string) => ({ id, famille, mots, points: 10, prestations: ['sv-x'] });
    const besoins = { version: 1, besoins: [b('bs-001', 'creer', 'Un'), b('bs-012', 'reparer', 'Elles cassent'), b('bs-021', 'volume', 'Deux'), b('bs-011', 'reparer', 'Quelques-unes s’abîment')], seuils: [0, 20, 40, 70] };
    const envies = { version: 1, envies: [{ id: 'reparer', nom: 'Réparer', groupes: ['visio', 'privee'], rituels: [] }], paires: [], ecarts: [] };
    const regleDeLaDirection = { ...envies, soucis: [{ besoin: 'bs-012', chemin: 'rituel', rituels: ['sv-y'], zone: false }] };
    await db.exec('create table public.documents (key text primary key, data jsonb, updated_at timestamptz not null default now());');
    for (const [cle, data] of [['mnd_besoins', besoins], ['mnd_envies', envies], ['mnd_settings', { hours: [] }]] as const) {
      await db.query("insert into public.documents (key, data, updated_at) values ($1, $2::jsonb, '2026-11-30T00:00:00Z')", [cle, JSON.stringify(data)]);
    }
    const lis = async () => Object.fromEntries(((await db.query('select key, data, updated_at from public.documents')).rows as any[]).map((r) => [r.key, { data: r.data, le: new Date(r.updated_at).toISOString() }]));
    await db.exec(sql);
    const un = await lis();
    egal('PGlite : les deux soucis naissent en tete de Reparer ; les autres besoins ne bougent ni de place ni de contenu',
      ['bs-001', 'bs-souci-reprendre', 'bs-souci-zone', 'bs-012', 'bs-021', 'bs-011'], un.mnd_besoins.data.besoins.map((x: { id: string }) => x.id));
    egal('PGlite : La Retouche pour les locks a reprendre, ALALA et GBATA pour la zone, famille Reparer',
      [['reparer', 'Quelques locks à reprendre', ['sv-retouches-post-reprise']], ['reparer', 'Une zone s’affine', ['sv-atl-iv-ala-c', 'sv-plt-45-std']]],
      un.mnd_besoins.data.besoins.slice(1, 3).map((x: { famille: string; mots: string; prestations: string[] }) => [x.famille, x.mots, x.prestations]));
    egal('PGlite : la regle des deux soucis dans mnd_envies, le reste du document intact', [S.soucis, envies.envies, true],
      [un.mnd_envies.data.soucis, un.mnd_envies.data.envies, /réglage du 1er décembre 2026/.test(String(un.mnd_envies.data.modifiePar))]);
    egal('PGlite : un autre document n est pas touche ; les deux changes portent une date neuve', [{ hours: [] }, '2026-11-30T00:00:00.000Z', true, true],
      [un.mnd_settings.data, un.mnd_settings.le, un.mnd_besoins.le !== '2026-11-30T00:00:00.000Z', un.mnd_envies.le !== '2026-11-30T00:00:00.000Z']);
    await db.exec("update public.documents set updated_at = '2026-12-01T00:00:00Z'");
    await db.exec(sql);
    const deux = await lis();
    egal('PGlite : rejoue, le reglage ne change rien', [un.mnd_besoins.data, un.mnd_envies.data, '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z'],
      [deux.mnd_besoins.data, deux.mnd_envies.data, deux.mnd_besoins.le, deux.mnd_envies.le]);
    const repli = ((await db.query("select c.relrowsecurity as rls, (select count(*)::int from public.repli_reparer_deux_chemins_20261201) as n from pg_class c where c.relname = 'repli_reparer_deux_chemins_20261201'")).rows as any[])[0];
    egal('PGlite : le repli garde les deux documents d avant, sous RLS, une seule fois', [true, 2], [repli?.rls, repli?.n]);
    /* La direction a deja regle ses soucis, et un des deux existe deja. */
    await db.exec('drop table public.repli_reparer_deux_chemins_20261201;');
    await db.query("update public.documents set data = $1::jsonb where key = 'mnd_envies'", [JSON.stringify(regleDeLaDirection)]);
    const avecUn = { ...besoins, besoins: [besoins.besoins[0], { ...b('bs-souci-reprendre', 'reparer', 'Mes mots à moi'), prestations: ['sv-z'] }, ...besoins.besoins.slice(1)] };
    await db.query("update public.documents set data = $1::jsonb where key = 'mnd_besoins'", [JSON.stringify(avecUn)]);
    await db.exec(sql);
    const trois = await lis();
    egal('PGlite : la regle de la direction n est pas touchee ; un souci deja la garde ses mots, seul le manquant nait', [
      regleDeLaDirection.soucis, ['bs-001', 'bs-souci-reprendre', 'bs-souci-zone', 'bs-012', 'bs-021', 'bs-011'], 'Mes mots à moi',
    ], [trois.mnd_envies.data.soucis, trois.mnd_besoins.data.besoins.map((x: { id: string }) => x.id), trois.mnd_besoins.data.besoins[1].mots]);
  } catch (e) {
    ko++;
    console.log(`ECHEC PGlite : le reglage ne se joue pas : ${String((e as Error)?.message ?? e).split('\n')[0]}`);
  } finally {
    try { await db.close(); } catch { /* deja fermee */ }
  }
}

console.log(`\n${n} verifications.`);
process.exitCode = ko ? 1 : 0;
if (ko) console.log(`ECHEC : le site ne dit pas tout au Trone (${ko} en echec).`);
else console.log('TOUT VA BIEN : le site dit au Trone l offre, ses reponses et le rendez-vous, et Reparer prend ses deux chemins.');
