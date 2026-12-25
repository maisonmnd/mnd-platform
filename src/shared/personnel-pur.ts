/* ══ LE PERSONNEL, UNE PERSONNE À LA FOIS — 9 décembre 2026 ═══════════════

   « Trop difficile à retrouver, les avances ou retenues, les prêts, les
   bonus ou augmentation de salaire… Il faut une fluidité et une navigation
   extrêmement simplifiée. Je veux que la paie soit reliée, retrouver les
   contrats du personnel, facile à signer à l'écran, et à retrouver. »
   (Yéman, devant #/personnel). Maquette
   `public/maquette-le-personnel-une-personne-a-la-fois.html`, sept choix au
   sélecteur, puis « construis ».

   CE FICHIER NE CONNAÎT AUCUN MAGASIN. Il reçoit ce que les magasins
   contiennent et rend ce que l'écran montre : le salaire d'un mois, le fil
   daté d'une personne, l'état de ses papiers, l'échéancier de son prêt. Le
   banc `verifie-le-personnel` l'éprouve dans les deux sens.

   TROIS RÈGLES DE LA MAISON, DITES ICI UNE FOIS :
   · une augmentation est un AVENANT : elle s'écrit avec sa date d'effet, et
     le bulletin l'applique à cette date même si l'avenant attend encore une
     signature (choix 2 du 9 décembre) ;
   · une échéance de prêt qu'on ne peut pas retenir se REPORTE EN FIN
     d'échéancier, jamais deux retenues sur un même bulletin (choix 3) ;
   · le fil et le résumé de la ligne repliée appellent LA MÊME fonction,
     sinon ils se contredisent un jour sans que rien ne le signale
     ([[ecrans-en-liste-replies]]). */

/* ── Les dates ─────────────────────────────────────────────────────────── */

/** Une date telle qu'elle traîne dans les magasins (« 2026-12-09 »,
    « 09/12/2026 », ou un horodatage ISO) ramenée à « AAAA-MM-JJ ». */
export const enIso = (d: string | undefined | null): string => {
  const s = (d ?? '').trim();
  const fr = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (fr) return `${fr[3]}-${fr[2]}-${fr[1]}`;
  return s.slice(0, 10);
};

/** « AAAA-MM » → le mois d'après. */
export const moisSuivant = (mois: string): string => {
  const [y, m] = mois.split('-').map(Number);
  const d = new Date(Date.UTC(y, m, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

/** « AAAA-MM » → le mois d'avant. */
export const moisPrecedent = (mois: string): string => {
  const [y, m] = mois.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

/** « AAAA-MM » décalé de `n` mois (négatif pour reculer). */
export const moisDecaleDe = (mois: string, n: number): string => {
  const [y, m] = mois.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

const MOIS_LONGS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « 2026-12 » → « décembre 2026 ». */
export const moisEnClair = (mois: string): string => {
  const [y, m] = mois.split('-').map(Number);
  return `${MOIS_LONGS[(m || 1) - 1]} ${y}`;
};
/** « 2026-12 » → « de décembre 2026 » / « d'octobre 2026 ». */
export const duMoisEnClair = (mois: string): string => {
  const n = moisEnClair(mois);
  return /^[aeiouéô]/.test(n) ? `d’${n}` : `de ${n}`;
};
/** « 2026-12-09 » → « 9 déc. ». */
export const jourCourt = (iso: string): string => {
  const [, m, d] = enIso(iso).split('-').map(Number);
  const courts = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  if (!m || !d) return '·';
  return `${d === 1 ? '1er' : d} ${courts[m - 1]}`;
};

/* ── Le salaire d'un mois ──────────────────────────────────────────────── */

/** Une augmentation : d'où, vers où, à partir de quand. L'avenant qu'elle a
    produit est une pièce du dossier (`avenantId`). */
export type Augmentation = {
  id: string;
  deXof: number;
  aXof: number;
  /** Le premier jour où le nouveau salaire s'applique, ISO. Le bulletin du
      mois de cette date le porte déjà. */
  effetLe: string;
  note?: string;
  avenantId?: string;
  creeLe: string;
  par: string;
};

/** LE SALAIRE DE BASE QU'UN BULLETIN DOIT PORTER. La fiche tient toujours le
    salaire D'AUJOURD'HUI ; les augmentations dont l'effet est APRÈS le mois
    demandé ramènent au salaire d'avant la plus proche d'entre elles. Une
    augmentation inscrite pour janvier ne touche donc pas le bulletin de
    décembre, et une augmentation passée ne change rien : la fiche la porte. */
export function salaireDeBaseDuMois(
  salaireActuel: number,
  augmentations: readonly Augmentation[] | undefined,
  mois: string,
): number {
  const futures = (augmentations ?? [])
    .filter((a) => a && enIso(a.effetLe).slice(0, 7) > mois)
    .sort((a, b) => enIso(a.effetLe).localeCompare(enIso(b.effetLe)));
  return futures.length ? futures[0].deXof : salaireActuel;
}

/** LE MOIS DONT LE SALAIRE CHIFFRE UN PRÊT (16 décembre 2026) : celui de
    son premier bulletin s'il est à venir, sinon le mois en cours. La part se
    dit en francs sur les lettres et se juge contre le plafond ; lue sur la
    fiche, elle prenait le salaire d'une augmentation qui n'a pas commencé.
    Une seule règle pour Les prêts au personnel et le volet « Son prêt ». */
export const moisDeLaBaseDuPret = (premierMois: string | undefined, moisDuJour: string): string =>
  (premierMois && premierMois > moisDuJour ? premierMois : moisDuJour);

/** LA DATE D'EFFET D'UNE NOUVELLE AUGMENTATION doit suivre toutes celles déjà
    inscrites (16 décembre 2026). Chaque augmentation part du dernier salaire
    décidé (`deXof`) : en glisser une AVANT une autre casserait la chaîne, et
    `salaireDeBaseDuMois` rendrait un salaire qui n'a jamais existé. Rend la
    date de celle qui gêne, ou rien. */
export const augmentationQuiGene = (augmentations: readonly Augmentation[] | undefined, effetLe: string): string | undefined => {
  const dernieres = (augmentations ?? []).map((a) => enIso(a.effetLe)).filter((d) => d >= enIso(effetLe)).sort();
  return dernieres.length ? dernieres[dernieres.length - 1] : undefined;
};

/* ── Le fil de sa paie ─────────────────────────────────────────────────── */

export type GenreDeLigne =
  | 'paie' | 'avance' | 'prime' | 'retenue' | 'pret' | 'remboursement' | 'retenue-pret' | 'augmentation';

export type LigneDuFil = {
  id: string;
  genre: GenreDeLigne;
  /** ISO, le jour qui range la ligne. */
  date: string;
  mois: string;
  titre: string;
  sous?: string;
  montantXof: number;
  sens: 'plus' | 'moins' | 'neutre';
  etat: string;
  ton: 'ok' | 'attend' | 'neutre';
};

/** Ce que le fil lit, sous la forme la plus pauvre qui suffise : les
    magasins du Trône la satisfont sans conversion. */
export type SourcesDuFil = {
  staffId: string;
  avances: readonly { id: string; employeeId: string; amountXof: number; date: string; period?: string; note?: string; cashbox?: string }[];
  primes: readonly { id: string; type: string; amountXof: number; date: string; note?: string; label?: string }[];
  retenues: readonly { id: string; type: string; amountXof: number; date: string; days?: number; note?: string }[];
  prets: readonly {
    id: string; type: 'pret' | 'remboursement'; date: string; amountXof: number; motif?: string; personneId?: string;
    retenue?: { partPct: number; premierMois: string }; signatureDesLettres?: unknown;
  }[];
  augmentations: readonly Augmentation[];
  /** Les runs où la personne a une ligne. */
  runs: readonly {
    id: string; period: string; status: string; paidAt?: string;
    lines: readonly { employeeId: string; result: { net: number }; deductions: { avance: number; retenuePret?: number }; payeLe?: string; payeMoyen?: string }[];
  }[];
  /** Quelle pièce porte l'avenant d'une augmentation, et si elle est signée. */
  avenantSigne?: (avenantId: string | undefined) => boolean | undefined;
  libellePrime?: (type: string) => string;
  libelleRetenue?: (type: string) => string;
  /** Comment une somme se dit dans un titre : `fmtMoney` dans la devise de
      la branche, prêté par l'écran (16 décembre 2026). Les titres écrivaient
      « 100 000 F » en dur, faux hors du franc. Absent : le franc, pour le banc. */
  somme?: (xof: number) => string;
};

/** Le début de l'identifiant qu'un run réglé donne au remboursement d'une
    retenue de prêt : `prt-ret-<AAAA-MM>-<fiche>` (Paie.tsx, `inscrireLesRetenues`). */
export const PREFIXE_DE_LA_RETENUE = 'prt-ret-';

const F = (n: number): string => `${Math.round(n).toLocaleString('fr-FR').replace(/[  ]/g, ' ')} F`;
const pct = (n: number): string => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

/** LE FIL D'UNE PERSONNE, du plus récent au plus ancien. Chaque ligne dit
    ce qui s'est passé, quand, combien, et où elle en est. */
export function filDeLaPaie(s: SourcesDuFil): LigneDuFil[] {
  const out: LigneDuFil[] = [];
  const dit = s.somme ?? F;
  /* Les bulletins dont la retenue de prêt est déjà dite par le run. */
  const retenuesDites = new Set<string>();
  const runDuMois = (period: string) => s.runs.find((r) => r.period === period && r.lines.some((l) => l.employeeId === s.staffId));
  const lignePayee = (period: string): boolean => {
    const r = runDuMois(period);
    const l = r?.lines.find((x) => x.employeeId === s.staffId);
    return !!(l?.payeLe || r?.paidAt);
  };

  for (const r of s.runs) {
    const l = r.lines.find((x) => x.employeeId === s.staffId);
    if (!l) continue;
    const payee = !!(l.payeLe || r.paidAt);
    const date = enIso(l.payeLe || r.paidAt || `${moisSuivant(r.period)}-05`);
    out.push({
      id: `paie-${r.id}`, genre: 'paie', date, mois: date.slice(0, 7),
      titre: `Paie ${duMoisEnClair(r.period)}`,
      sous: payee ? `net ${l.payeMoyen ? `par ${l.payeMoyen}` : 'versé'}` : r.status === 'brouillon' ? 'en préparation' : r.status === 'valide' ? 'validée, à verser' : undefined,
      /* Un net négatif se dit négatif (15 décembre 2026) : il s'affichait
         « 30 000 F », comme une somme à toucher. */
      montantXof: l.result?.net ?? 0, sens: (l.result?.net ?? 0) < 0 ? 'moins' : 'neutre',
      etat: payee ? 'Payée' : r.status === 'brouillon' ? 'En préparation' : 'À verser', ton: payee ? 'ok' : 'attend',
    });
    if ((l.deductions?.retenuePret ?? 0) > 0) {
      retenuesDites.add(r.period);
      out.push({
        id: `rp-${r.id}`, genre: 'retenue-pret', date, mois: date.slice(0, 7),
        titre: 'Retenue de prêt', sous: `bulletin ${duMoisEnClair(r.period)}`,
        montantXof: -(l.deductions.retenuePret ?? 0), sens: 'moins',
        etat: payee ? 'Faite' : 'Sur le bulletin', ton: payee ? 'ok' : 'attend',
      });
    }
  }

  for (const a of s.avances) {
    if (a.employeeId !== s.staffId || !(a.amountXof > 0)) continue;
    const date = enIso(a.date);
    const period = a.period ?? date.slice(0, 7);
    const deduite = lignePayee(period);
    out.push({
      id: `av-${a.id}`, genre: 'avance', date, mois: date.slice(0, 7),
      titre: 'Avance sur salaire',
      sous: [a.note, a.cashbox ? `caisse ${a.cashbox}` : undefined].filter(Boolean).join(' · ') || undefined,
      montantXof: -a.amountXof, sens: 'moins',
      etat: deduite ? 'Déduite' : `Sur le bulletin ${duMoisEnClair(period)}`, ton: deduite ? 'ok' : 'attend',
    });
  }
  for (const p of s.primes) {
    if (!(p.amountXof > 0)) continue;
    const date = enIso(p.date);
    const payee = lignePayee(date.slice(0, 7));
    out.push({
      id: `pr-${p.id}`, genre: 'prime', date, mois: date.slice(0, 7),
      titre: `Prime · ${(s.libellePrime?.(p.type) ?? p.label ?? p.type).toLowerCase()}`, sous: p.note || undefined,
      montantXof: p.amountXof, sens: 'plus',
      etat: payee ? 'Payée' : `Sur le bulletin ${duMoisEnClair(date.slice(0, 7))}`, ton: payee ? 'ok' : 'attend',
    });
  }
  for (const r of s.retenues) {
    if (!(r.amountXof > 0)) continue;
    const date = enIso(r.date);
    const faite = lignePayee(date.slice(0, 7));
    out.push({
      id: `re-${r.id}`, genre: 'retenue', date, mois: date.slice(0, 7),
      titre: `Retenue · ${(s.libelleRetenue?.(r.type) ?? r.type).toLowerCase()}`,
      sous: [r.days ? `${r.days} j` : undefined, r.note].filter(Boolean).join(' · ') || undefined,
      montantXof: -r.amountXof, sens: 'moins',
      etat: faite ? 'Faite' : `Sur le bulletin ${duMoisEnClair(date.slice(0, 7))}`, ton: faite ? 'ok' : 'attend',
    });
  }
  for (const p of s.prets) {
    if (p.personneId !== s.staffId) continue;
    const date = enIso(p.date);
    /* UNE RETENUE NE SE DIT QU'UNE FOIS (16 décembre 2026). Le run réglé
       écrit au registre des prêts le remboursement `prt-ret-<mois>-<fiche>` :
       c'est la même retenue que la ligne du bulletin, vue de l'autre côté.
       Le fil montrait les deux, un « − » et un « + » le même jour, comme deux
       mouvements d'argent. La ligne du bulletin la raconte ; le remboursement
       ne reste que s'il est seul (un run d'avant le 18 septembre, sans ligne
       de prêt, ou un run effacé). */
    if (p.type === 'remboursement' && p.id.startsWith(PREFIXE_DE_LA_RETENUE) && retenuesDites.has(p.id.slice(PREFIXE_DE_LA_RETENUE.length, PREFIXE_DE_LA_RETENUE.length + 7))) continue;
    if (p.type === 'pret') {
      out.push({
        id: `pt-${p.id}`, genre: 'pret', date, mois: date.slice(0, 7),
        titre: `Prêt de ${dit(p.amountXof)}`,
        sous: p.retenue
          ? `${pct(p.retenue.partPct)} % du salaire de base par bulletin · premier bulletin ${duMoisEnClair(p.retenue.premierMois)}${p.signatureDesLettres ? ' · lettres signées' : ' · lettres à signer'}`
          : p.motif || undefined,
        montantXof: p.amountXof, sens: 'neutre', etat: 'Accordé', ton: 'neutre',
      });
    } else {
      out.push({
        id: `rb-${p.id}`, genre: 'remboursement', date, mois: date.slice(0, 7),
        titre: p.motif?.trim() || 'Remboursement du prêt', montantXof: p.amountXof, sens: 'plus', etat: 'Reçu', ton: 'ok',
      });
    }
  }
  for (const a of s.augmentations) {
    const date = enIso(a.effetLe);
    const signe = s.avenantSigne?.(a.avenantId);
    out.push({
      id: `au-${a.id}`, genre: 'augmentation', date, mois: date.slice(0, 7),
      titre: `Augmentation · ${dit(a.deXof)} → ${dit(a.aXof)}`,
      sous: a.note || undefined,
      montantXof: a.aXof - a.deXof, sens: a.aXof >= a.deXof ? 'plus' : 'moins',
      etat: signe === true ? 'Avenant signé' : signe === false ? 'Avenant à signer' : 'Inscrite', ton: signe === true ? 'ok' : 'attend',
    });
  }

  const rang: Record<GenreDeLigne, number> = { paie: 0, 'retenue-pret': 1, augmentation: 2, pret: 3, remboursement: 4, avance: 5, prime: 6, retenue: 7 };
  return out.sort((a, b) => b.date.localeCompare(a.date) || rang[a.genre] - rang[b.genre] || a.id.localeCompare(b.id));
}

export type FiltreDuFil = 'tout' | 'argent' | 'pret' | 'paies';
export const FILTRES_DU_FIL: [FiltreDuFil, string][] = [
  ['tout', 'Tout'], ['argent', 'Avances, primes, retenues'], ['pret', 'Le prêt'], ['paies', 'Les paies'],
];
export const sousLeFiltre = (l: LigneDuFil, f: FiltreDuFil): boolean => {
  if (f === 'tout') return true;
  if (f === 'argent') return l.genre === 'avance' || l.genre === 'prime' || l.genre === 'retenue' || l.genre === 'augmentation';
  if (f === 'pret') return l.genre === 'pret' || l.genre === 'remboursement' || l.genre === 'retenue-pret';
  return l.genre === 'paie';
};

/** LES LIGNES QUE LE CODE DES PRÊTS COUVRE (25 décembre 2026, revue) : le
    prêt accordé et ses remboursements viennent du registre des prêts, qui
    vit derrière CLE_PRETS. La retenue du bulletin, elle, appartient à la
    paie : l'écran Paie la montre sans code, le fil aussi. */
export const vientDuRegistreDesPrets = (l: LigneDuFil): boolean =>
  l.genre === 'pret' || l.genre === 'remboursement';

/** Le fil groupé par mois, dans l'ordre du fil. */
export function parMois(lignes: readonly LigneDuFil[]): { mois: string; lignes: LigneDuFil[] }[] {
  const out: { mois: string; lignes: LigneDuFil[] }[] = [];
  for (const l of lignes) {
    const d = out[out.length - 1];
    if (d && d.mois === l.mois) d.lignes.push(l); else out.push({ mois: l.mois, lignes: [l] });
  }
  return out;
}

/* ── Le résumé de la ligne repliée ─────────────────────────────────────── */

export type Puce = { ton: 'cuivre' | 'alerte' | 'doux'; texte: string };

/** LE RÉSUMÉ CHIFFRÉ DE LA LIGNE REPLIÉE : ce qu'on doit savoir sans
    ouvrir. Au plus trois puces ; l'ordre est celui de l'urgence. */
export function resumeDeLaPersonne(o: {
  restePretXof: number;
  avanceDuMoisXof: number;
  primeDuMoisXof: number;
  aSigner: number;
  manquants: number;
  /** Comment une somme se dit (voir `SourcesDuFil.somme`). */
  somme?: (xof: number) => string;
  /** Le code des Prêts est posé et fermé : le prêt se dit sans son reste. */
  pretSousCode?: boolean;
}): Puce[] {
  const out: Puce[] = [];
  const dit = o.somme ?? F;
  if (o.aSigner > 0) out.push({ ton: 'alerte', texte: `${o.aSigner} à signer` });
  if (o.restePretXof > 0) out.push({ ton: 'cuivre', texte: o.pretSousCode ? 'Prêt en cours' : `Prêt · reste ${dit(o.restePretXof)}` });
  if (o.avanceDuMoisXof > 0) out.push({ ton: 'cuivre', texte: `Avance ${dit(o.avanceDuMoisXof)}` });
  if (o.primeDuMoisXof > 0) out.push({ ton: 'doux', texte: `Prime ${dit(o.primeDuMoisXof)}` });
  if (o.manquants > 0) out.push({ ton: 'alerte', texte: `${o.manquants} pièce${o.manquants > 1 ? 's' : ''} manquante${o.manquants > 1 ? 's' : ''}` });
  if (out.length === 0) out.push({ ton: 'doux', texte: 'Rien en attente' });
  return out.slice(0, 3);
}

/* ── Ses papiers ───────────────────────────────────────────────────────── */

/* « inconnu » (16 décembre 2026) : le coffre n'a pas encore répondu, ou ne
   se lit pas. Ni signé ni manquant : l'écran ne conclut pas à sa place, et
   ne dit plus « Attend sa signature » d'une pièce qu'il n'a pas lue. */
export type EtatDuPapier = 'signe' | 'attend' | 'manquant' | 'sans-objet' | 'valide' | 'depose' | 'inconnu';
export const MOT_DE_L_ETAT: Record<EtatDuPapier, string> = {
  signe: 'Signé', attend: 'Attend sa signature', manquant: 'Manquant', 'sans-objet': 'Sans objet', valide: 'Valide', depose: 'Déposé', inconnu: 'Non lu',
};
export type ColonneDePapier = 'contrat' | 'avenant' | 'lettres-du-pret' | 'reglement' | 'fiche-de-poste' | 'aptitude' | 'identite' | 'cnss';
export const COLONNES_DE_PAPIERS: [ColonneDePapier, string][] = [
  ['contrat', 'Contrat'], ['avenant', 'Avenant'], ['lettres-du-pret', 'Lettres du prêt'], ['reglement', 'Règlement'],
  ['fiche-de-poste', 'Fiche de poste'], ['aptitude', 'Aptitude'], ['identite', 'Pièce d’identité'], ['cnss', 'CNSS'],
];
export type Papier = {
  cle: string;
  colonne: ColonneDePapier;
  titre: string;
  sous: string;
  etat: EtatDuPapier;
  /** La pièce du dossier qui le porte, quand il y en a une. */
  pieceId?: string;
  /** Un papier préparé qui attend une signature à l'écran. */
  aSigner: boolean;
  /** Un papier à préparer depuis un modèle (il manque). */
  aPreparer: boolean;
};

export type FichePourPapiers = {
  contractType?: 'CDI' | 'CDD' | 'apprentissage' | 'prestataire';
  associe?: boolean;
  reglement?: { at: string; version: string; signature?: string };
  aptitude?: { apte: boolean; le: string };
  cnssNum?: string;
};
export type PiecePourPapiers = { id: string; type: string; titre: string; le: string; fichier?: unknown; partage?: boolean };

const dateFr = (iso: string): string => enIso(iso).split('-').reverse().join('/');

/** L'ÉTAT DE CHAQUE PAPIER D'UNE PERSONNE, dans l'ordre des colonnes. Une
    pièce déposée avec son fichier est signée ; une pièce sans fichier est
    préparée et attend ; rien du tout manque, quand le contrat l'exige. Les
    mêmes règles font la grille de toute l'équipe et le volet « Ses papiers »,
    ce qui interdit qu'ils se contredisent. */
export function papiersDe(o: {
  fiche: FichePourPapiers;
  pieces: readonly PiecePourPapiers[];
  reglementEnVigueur: string;
  /** « oui » / « non » quand le coffre a répondu, « inconnu » sinon. */
  identite: 'oui' | 'non' | 'inconnu';
  /** Les lettres du prêt COURANT : absentes quand la personne n'a aucun
      prêt, « inconnu » tant que le coffre n'a pas répondu, « illisible »
      s'il ne se lit pas (voir `etatDesLettresDuPret`). */
  pret?: EtatDesLettres | null;
  /** Le jour de la lecture, ISO : il dit si l'aptitude est échue. */
  jour: string;
}): Papier[] {
  const f = o.fiche;
  const salariee = f.contractType === 'CDI' || f.contractType === 'CDD';
  const apprentie = f.contractType === 'apprentissage';
  const prestataire = f.contractType === 'prestataire';
  const out: Papier[] = [];
  const piecesDe = (type: string) => o.pieces.filter((p) => p.type === type).slice().sort((a, b) => enIso(b.le).localeCompare(enIso(a.le)));
  const dePiece = (colonne: ColonneDePapier, p: PiecePourPapiers): Papier => ({
    cle: `${colonne}:${p.id}`, colonne, titre: p.titre, pieceId: p.id,
    sous: p.fichier ? `signé le ${dateFr(p.le)}${p.partage ? ' · elle la lit aussi' : ''}` : `préparé le ${dateFr(p.le)} · attend sa signature`,
    etat: p.fichier ? 'signe' : 'attend', aSigner: !p.fichier, aPreparer: false,
  });

  /* Le contrat. */
  const contrats = piecesDe('contrat');
  if (contrats.length) out.push(dePiece('contrat', contrats[0]));
  else if (salariee || apprentie || prestataire) {
    const titre = prestataire ? 'Contrat de prestation' : apprentie ? 'Contrat d’apprentissage' : `Contrat de travail · ${f.contractType}`;
    out.push({ cle: 'contrat', colonne: 'contrat', titre, sous: 'à préparer depuis le modèle', etat: 'manquant', aSigner: false, aPreparer: true });
  } else out.push({ cle: 'contrat', colonne: 'contrat', titre: 'Contrat', sous: f.associe ? 'associé de la société' : 'aucun type de contrat sur la fiche', etat: 'sans-objet', aSigner: false, aPreparer: false });

  /* Les avenants, tous. */
  for (const p of piecesDe('avenant')) out.push(dePiece('avenant', p));

  /* Les lettres du prêt. */
  if (o.pret === 'inconnu' || o.pret === 'illisible') {
    /* NI « MANQUANT » NI « SIGNÉ » TANT QUE LE COFFRE N'A RIEN DIT (16 décembre
       2026) : une lecture lente ou refusée affichait « manquant · à préparer »
       et gonflait le compte des manquants, de quoi faire refaire des lettres
       déjà signées. */
    out.push({
      cle: 'lettres-du-pret', colonne: 'lettres-du-pret', titre: 'Lettres du prêt · demande et engagement',
      sous: o.pret === 'inconnu' ? 'lecture du coffre…' : 'le coffre ne répond pas : rouvrez l’écran', etat: 'inconnu', aSigner: false, aPreparer: false,
    });
  } else if (o.pret) {
    out.push({
      cle: 'lettres-du-pret', colonne: 'lettres-du-pret', titre: 'Lettres du prêt · demande et engagement',
      sous: o.pret.signees ? 'signées, au coffre' : o.pret.vierges ? 'préparées, à signer' : 'à préparer depuis le prêt',
      etat: o.pret.signees ? 'signe' : o.pret.vierges ? 'attend' : 'manquant', aSigner: !o.pret.signees && o.pret.vierges, aPreparer: !o.pret.signees && !o.pret.vierges,
    });
  }

  /* Le règlement intérieur : trois états, pas deux (6 septembre 2026). */
  if (prestataire || (!salariee && !apprentie && !f.contractType)) {
    out.push({ cle: 'reglement', colonne: 'reglement', titre: 'Règlement intérieur', sous: prestataire ? 'prestataire' : '·', etat: 'sans-objet', aSigner: false, aPreparer: false });
  } else if (!f.reglement?.signature) {
    out.push({ cle: 'reglement', colonne: 'reglement', titre: 'Règlement intérieur', sous: 'jamais remis contre décharge', etat: 'manquant', aSigner: true, aPreparer: false });
  } else if (f.reglement.version !== o.reglementEnVigueur) {
    out.push({ cle: 'reglement', colonne: 'reglement', titre: 'Règlement intérieur', sous: `${f.reglement.version} signée · nouvelle version à signer`, etat: 'attend', aSigner: true, aPreparer: false });
  } else {
    out.push({ cle: 'reglement', colonne: 'reglement', titre: 'Règlement intérieur', sous: `signé le ${dateFr(f.reglement.at)}`, etat: 'signe', aSigner: false, aPreparer: false });
  }

  /* La fiche de poste. */
  const fiches = piecesDe('fiche-de-poste');
  if (fiches.length) out.push(dePiece('fiche-de-poste', fiches[0]));
  else if (salariee || apprentie) out.push({ cle: 'fiche-de-poste', colonne: 'fiche-de-poste', titre: 'Fiche de poste', sous: 'à préparer', etat: 'manquant', aSigner: false, aPreparer: true });
  else out.push({ cle: 'fiche-de-poste', colonne: 'fiche-de-poste', titre: 'Fiche de poste', sous: '·', etat: 'sans-objet', aSigner: false, aPreparer: false });

  /* L'aptitude médicale : apte ou pas, et la date, jamais un diagnostic. */
  if (f.aptitude) {
    /* LA VISITE SE REFAIT UN AN APRÈS, MOIS POUR MOIS (16 décembre 2026). Le
       mois annoncé tombait treize mois après (mois suivant, puis un an), et
       `jour` n'était pas lu : une aptitude restait « valide » pour toujours.
       Passé le mois du renouvellement, elle manque, et elle se compte. */
    const echeance = moisDecaleDe(enIso(f.aptitude.le).slice(0, 7), 12);
    const echue = f.aptitude.apte && enIso(o.jour).slice(0, 7) > echeance;
    out.push({
      cle: 'aptitude', colonne: 'aptitude', titre: 'Aptitude médicale',
      sous: `${f.aptitude.apte ? 'apte' : 'inapte'} · ${dateFr(f.aptitude.le)} · à renouveler ${echue ? 'depuis ' : ''}${moisEnClair(echeance)}`,
      etat: !f.aptitude.apte ? 'attend' : echue ? 'manquant' : 'valide', aSigner: false, aPreparer: false,
    });
  } else if (salariee || apprentie) out.push({ cle: 'aptitude', colonne: 'aptitude', titre: 'Aptitude médicale', sous: 'à faire passer', etat: 'manquant', aSigner: false, aPreparer: false });
  else out.push({ cle: 'aptitude', colonne: 'aptitude', titre: 'Aptitude médicale', sous: '·', etat: 'sans-objet', aSigner: false, aPreparer: false });

  /* La pièce d'identité, au coffre, lue de la direction seule. */
  out.push({
    cle: 'identite', colonne: 'identite', titre: 'Pièce d’identité',
    sous: o.identite === 'oui' ? 'au coffre · direction seule' : o.identite === 'non' ? 'à déposer' : 'lecture du coffre…',
    etat: o.identite === 'oui' ? 'depose' : o.identite === 'non' ? 'manquant' : 'inconnu', aSigner: false, aPreparer: false,
  });

  /* Le numéro CNSS. */
  if (salariee) {
    const n = (f.cnssNum ?? '').trim();
    out.push({ cle: 'cnss', colonne: 'cnss', titre: 'N° CNSS', sous: n ? `n° ${n}` : 'à demander', etat: n ? 'depose' : 'manquant', aSigner: false, aPreparer: false });
  } else out.push({ cle: 'cnss', colonne: 'cnss', titre: 'N° CNSS', sous: '·', etat: 'sans-objet', aSigner: false, aPreparer: false });

  return out;
}

/** Où en sont les lettres d'un prêt : lues, pas encore lues, ou illisibles. */
export type EtatDesLettres = { signees: boolean; vierges: boolean } | 'inconnu' | 'illisible';

/** OÙ EN SONT LES LETTRES DU PRÊT COURANT (16 décembre 2026). Deux fautes
    d'avant : l'absence de réponse du coffre se lisait « rien au coffre », et
    une lettre signée pour un ANCIEN prêt disait « signées » pour le nouveau.
    `lettres` est ce que le coffre a rendu pour la personne : `undefined` tant
    qu'il n'a pas répondu, `null` s'il ne se lit pas. Seules comptent les
    lettres du prêt nommé ; sans prêt nommé, rien n'est signé ni préparé. */
export function etatDesLettresDuPret(
  lettres: readonly { pretId: string; etat: string }[] | null | undefined,
  pretId: string | undefined,
): EtatDesLettres {
  if (lettres === undefined) return 'inconnu';
  if (lettres === null) return 'illisible';
  const duPret = pretId ? lettres.filter((l) => l.pretId === pretId) : [];
  return { signees: duPret.some((l) => l.etat === 'signee'), vierges: duPret.some((l) => l.etat === 'vierge') };
}

/** LE PRÊT COURANT D'UNE PERSONNE : le plus récent qui doit encore quelque
    chose ; à défaut, le plus récent. Une seule règle pour le volet Son prêt,
    Ses papiers et la grille : ils parlent du même prêt. */
export function pretCourantDe<T extends { id: string; type: string; date: string }>(
  pretsDe: readonly T[], resteDe: (id: string) => number,
): T | undefined {
  const lesPrets = pretsDe.filter((p) => p.type === 'pret').slice().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  return lesPrets.find((p) => resteDe(p.id) > 0) ?? lesPrets[0];
}

/** Combien de papiers attendent une signature ou manquent, pour la ligne repliée. */
export const compteDesPapiers = (papiers: readonly Papier[]): { aSigner: number; manquants: number } => ({
  aSigner: papiers.filter((p) => p.aSigner).length,
  manquants: papiers.filter((p) => p.etat === 'manquant' && !p.aSigner).length,
});

/* ── L'échéancier du prêt ──────────────────────────────────────────────── */

export type Echeance = {
  rang: number;
  mois: string;
  retenueXof: number;
  resteApresXof: number;
  /** Une échéance reportée en fin d'échéancier (choix 3 du 9 décembre). */
  sautee: boolean;
};

/** L'ÉCHÉANCIER SE SIMULE DEPUIS LE RESTE DÛ : chaque bulletin retient la
    mensualité ou ce qui reste, le plus petit des deux ; un mois reporté ne
    retient rien et le prêt dure un mois de plus. Jamais deux retenues sur
    un même bulletin. */
export function echeancierDuPret(o: {
  resteXof: number; mensXof: number; depuisMois: string; moisSautes?: readonly string[]; max?: number;
}): Echeance[] {
  const out: Echeance[] = [];
  let reste = Math.max(0, Math.round(o.resteXof));
  if (!(o.mensXof > 0)) return out;
  let mois = o.depuisMois;
  let rang = 0;
  for (let k = 0; reste > 0 && k < (o.max ?? 120); k += 1) {
    if (o.moisSautes?.includes(mois)) {
      out.push({ rang: 0, mois, retenueXof: 0, resteApresXof: reste, sautee: true });
    } else {
      const r = Math.min(Math.round(o.mensXof), reste);
      reste -= r;
      rang += 1;
      out.push({ rang, mois, retenueXof: r, resteApresXof: reste, sautee: false });
    }
    mois = moisSuivant(mois);
  }
  return out;
}

/** Le jour de paie d'un bulletin : le 5 du mois suivant, un dimanche passe
    au samedi 4, un lundi au mardi 6 (règle de la paie du 5, 11 nov. 2026). */
export function jourDePaieDuBulletin(moisDuBulletin: string): string {
  const paie = moisSuivant(moisDuBulletin);
  const [y, m] = paie.split('-').map(Number);
  const jour = new Date(Date.UTC(y, m - 1, 5)).getUTCDay();
  const d = jour === 0 ? 4 : jour === 1 ? 6 : 5;
  return `${paie}-${String(d).padStart(2, '0')}`;
}

/** LE BULLETIN QUI VIENT (16 décembre 2026) : celui du mois d'avant tant
    qu'il n'est pas versé, sinon celui du mois courant.

    La règle d'avant exigeait que le run du mois d'avant EXISTE : du 1er au
    jour où quelqu'un le crée, l'écran sautait au mois courant, et montrait
    un net sans les avances du bulletin qu'on allait justement payer le 5.

    · Sa ligne existe dans le run du mois d'avant : elle fait foi, versée ou non.
    · Ce run existe sans elle : la Maison a fait ce mois-là sans elle.
    · Aucun run, et le règlement a été confirmé à la main (Personnel) : versé.
    · Aucun run, et elle n'était pas encore en poste ce mois-là : rien à verser.
    · Aucun run, jusqu'au jour de paie compris : c'est le bulletin qu'on prépare.
    · Aucun run, le jour de paie passé : ce mois s'est réglé hors du Trône ;
      l'écran ne reste pas bloqué dessus, il passe au mois courant. */
export function bulletinQuiVient(o: {
  jour: string;
  /** Sa ligne dans le run du mois d'avant : versée, à verser, ou absente. */
  ligneDuMoisDAvant?: 'versee' | 'a-verser';
  /** Un run existe pour ce mois-là, avec ou sans elle. */
  unRunDuMoisDAvant?: boolean;
  /** Le règlement du mois d'avant a été confirmé à la main. */
  confirmeALaMain?: boolean;
  /** Son premier jour à la Maison, ISO. Inconnu : elle y était. */
  depuis?: string;
}): string {
  const moisCourant = enIso(o.jour).slice(0, 7);
  const moisDAvant = moisPrecedent(moisCourant);
  if (o.ligneDuMoisDAvant) return o.ligneDuMoisDAvant === 'a-verser' ? moisDAvant : moisCourant;
  if (o.unRunDuMoisDAvant || o.confirmeALaMain) return moisCourant;
  const entree = enIso(o.depuis).slice(0, 7);
  if (entree.length === 7 && entree > moisDAvant) return moisCourant;
  return enIso(o.jour) <= jourDePaieDuBulletin(moisDAvant) ? moisDAvant : moisCourant;
}

/* ── Le lot 2 (15 décembre 2026) ───────────────────────────────────────── */

/** LE DÉPART AVANT LA FIN DU PRÊT (choix 4 du 9 décembre 2026) : le reste
    dû se retient sur le solde de tout compte, dans la limite du plafond de
    la paie (une part du net) ; ce que le plafond laisse passer reste dû,
    écrit et daté au dossier. Sans plafond réglé, tout le reste dû se
    retient : c'est la règle du bulletin, qui ne retient jamais plus que le
    solde lui-même. */
export function departAvantLaFin(o: { resteDuPretXof: number; soldeNetXof: number; plafondPct?: number | null }): {
  retenuXof: number; creanceXof: number; plafondXof: number | null;
} {
  const reste = Math.max(0, Math.round(o.resteDuPretXof));
  const solde = Math.max(0, Math.round(o.soldeNetXof));
  const plafond = o.plafondPct != null && Number.isFinite(o.plafondPct) && o.plafondPct > 0
    ? Math.floor((solde * o.plafondPct) / 100)
    : null;
  const retenu = Math.min(reste, plafond ?? solde);
  return { retenuXof: retenu, creanceXof: reste - retenu, plafondXof: plafond };
}

/** COMBIEN ATTEND DERRIÈRE CHAQUE ENTRÉE DE « PLUS » : ce que la direction
    a à regarder, compté par onglet. La paie et les papiers ne sont pas
    sous Plus, mais la même règle les compte, pour qui voudra. */
export function compteParOnglet(items: readonly { onglet: string; urgent?: boolean }[]): Record<string, { n: number; urgents: number }> {
  const out: Record<string, { n: number; urgents: number }> = {};
  for (const i of items) {
    const c = out[i.onglet] ?? (out[i.onglet] = { n: 0, urgents: 0 });
    c.n += 1;
    if (i.urgent) c.urgents += 1;
  }
  return out;
}
