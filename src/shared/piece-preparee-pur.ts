/* ══ LA PIÈCE PRÉPARÉE — 16 décembre 2026 ═════════════════════════════════

   « The triggers of the payment link takes too long before it reaches the
   client's whatsapp, make it quicker. Clients are complaining about it's
   speed. When they load the regler page same scenario » (Yéman).

   LA PANNE. Quand la cliente dit « J'ai terminé », la page « Régler »
   attend sa pièce, et seul un Trône OUVERT sait l'écrire : le serveur ne
   lit pas le tarif d'une tête (calibre, Juste Prix, prix tenus, gestes).
   Le 16 décembre à 19 h 36, elle a déclaré, la page a relu sa pièce toutes
   les trois secondes et demie pendant quatre-vingts secondes, puis a dit
   « pas encore prête » ; la pièce est née cinquante-six minutes plus tard,
   quand un poste s'est rouvert. Un Trône (Edge, Windows) avait pourtant
   écrit ce rendez-vous onze minutes avant sa déclaration.

   LA RÈGLE. Le Trône ouvert PRÉPARE la pièce de chaque rendez-vous du jour,
   la même que « Terminer la séance » écrirait (`factureAEnvoyer`, le prix à
   figer, l'acompte et les versements d'avant), et la range au serveur dans
   un document (`mnd_piece_preparee:<rdv>`), avec l'EMPREINTE de ce qu'il a
   lu pour la calculer : les champs du rendez-vous et de la fiche que le
   calcul a réellement touchés, relevés au passage (`lecteurDesChamps`). À
   la déclaration, `terminer-et-regler` relit ces champs : s'ils n'ont pas
   bougé, il écrit lui-même la pièce, avec la réservation du Trône
   (`termineParElle.pieceLe`), son numéro dans la série, et la page la
   trouve à sa première lecture. Si un champ lu a bougé, ou s'il n'y a rien
   de préparé, rien ne change : le Trône l'écrira, comme avant.

   CE QUI N'ENTRE PAS DANS L'EMPREINTE, à dessein : le catalogue, les
   barèmes et le foyer. Une pièce préparée dit alors le prix que l'écran
   montrait quand elle l'a été, la règle du prix figé au premier geste
   d'argent ; un poste ouvert qui change le catalogue la prépare de nouveau.

   Le bloc ⟨piece-preparee⟩ va tel quel dans terminer-et-regler
   (scripts/terminer-copie-serveur.mjs) ; le lecteur des champs reste au
   Trône. Pur : aucun import. Banc : verifie-la-piece-preparee. */

/* ⟨piece-preparee⟩ */
/** Le préfixe du document qui porte la pièce préparée d'un rendez-vous. */
export const PREFIXE_DE_LA_PIECE_PREPAREE = 'mnd_piece_preparee:';
export const cleDeLaPiecePreparee = (apptId: string): string => `${PREFIXE_DE_LA_PIECE_PREPAREE}${apptId}`;
/** La forme du document : une autre version ne se lit pas, le Trône la réécrit. */
export const VERSION_DE_LA_PIECE_PREPAREE = 1;
/** Ce que la déclaration écrit elle-même sur le rendez-vous : jamais dans l'empreinte. */
export const CHAMPS_DE_LA_DECLARATION: readonly string[] = ['termineParElle', 'lienDeReglement', 'lienDuFoyer'];
/** Ce que la fiche dit toujours au tarif, lu ou non au passage : la fenêtre ne tarife qu'une fiche active de la branche du rendez-vous. */
export const CHAMPS_DE_LA_FICHE_TOUJOURS: readonly string[] = ['archived', 'branchId', 'familyId'];

/** Les champs lus : leur liste, ou `'*'` quand le calcul a parcouru l'objet entier (une copie, un `...`). */
export type ChampsLus = readonly string[] | '*';
export type VersementDejaRecu = { id: string; date: string; amountXof: number; method: 'Acompte'; note: string };
export type PiecePreparee = {
  v: number;
  apptId: string;
  /** Le jour du rendez-vous : une pièce d'un autre jour ne vaut pas. */
  jour: string;
  branchId: string;
  prepareeLe: string;
  rdv: { champs: ChampsLus; empreinte: string };
  /** La fiche lue par le tarif, ou null (une vente sans fiche). */
  fiche: { id: string; champs: ChampsLus; empreinte: string } | null;
  /** Le prix que « Terminer la séance » figerait sur le rendez-vous, s'il n'en porte pas. */
  prixAFigerXof?: number;
  /** La facture, sans identifiant, numéro, date de création ni rendez-vous : le serveur les pose. */
  facture: Record<string, unknown>;
  /** L'acompte reconnu et les versements d'avant, montés sur la pièce neuve. */
  deja: VersementDejaRecu[];
};

/** Le texte d'un contenu, champs rangés : deux contenus égaux rendent le même (la règle de meme-contenu). */
function canoniqueDeLaPiece(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return `[${v.map((x) => (x === undefined ? 'null' : canoniqueDeLaPiece(x))).join(',')}]`;
  const o = v as Record<string, unknown>;
  const cles = Object.keys(o).filter((k) => o[k] !== undefined && typeof o[k] !== 'function').sort();
  return `{${cles.map((k) => `${JSON.stringify(k)}:${canoniqueDeLaPiece(o[k])}`).join(',')}}`;
}

/** Deux hachages de 53 bits (cyrb53), côte à côte : une empreinte, pas un secret. */
function hacheLaPiece(s: string): string {
  const un = (graine: number): string => {
    let h1 = 0xdeadbeef ^ graine;
    let h2 = 0x41c6ce57 ^ graine;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761);
      h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  };
  return `${un(1)}.${un(7)}.${s.length.toString(36)}`;
}

/** Les champs pris en compte : la liste lue, ou tous les champs présents ; jamais ceux de la déclaration. */
export function champsDeLEmpreinte(o: Record<string, unknown> | null | undefined, champs: ChampsLus, toujours: readonly string[] = []): string[] {
  const lus = champs === '*' ? Object.keys(o ?? {}).filter((k) => (o ?? {})[k] !== undefined) : [...champs];
  return [...new Set([...lus, ...toujours])].filter((k) => !CHAMPS_DE_LA_DECLARATION.includes(k)).sort();
}

/** L'empreinte de ces champs : un champ absent et un champ `undefined` se valent, comme en base. */
export function empreinteDesChamps(o: Record<string, unknown> | null | undefined, champs: ChampsLus, toujours: readonly string[] = []): string {
  const liste = champsDeLEmpreinte(o, champs, toujours);
  const valeurs: Record<string, unknown> = {};
  for (const k of liste) valeurs[k] = (o ?? {})[k];
  return hacheLaPiece(canoniqueDeLaPiece({ champs: liste, valeurs }));
}

/** Le rendez-vous nomme déjà une pièce (lui-même, ou un de ses versements) : en écrire une seconde compterait l'argent deux fois. */
export function nommeDejaUnePiece(rdv: Record<string, unknown>): boolean {
  if (typeof rdv.invoiceId === 'string' && rdv.invoiceId) return true;
  const versements = Array.isArray(rdv.payments) ? rdv.payments as { invoiceId?: unknown }[] : [];
  return versements.some((v) => typeof v?.invoiceId === 'string' && !!v.invoiceId);
}

export type VerdictDeLaPiecePreparee =
  | { ok: true; piece: Record<string, unknown>; prixAFigerXof?: number }
  | { ok: false; raison: 'absente' | 'forme' | 'autre-rdv' | 'autre-jour' | 'statut' | 'reservee' | 'deja-une-piece' | 'rdv-change' | 'fiche-changee' };

/** LE JUGE DU SERVEUR : la pièce préparée vaut-elle encore pour CE rendez-vous,
    tel qu'il est en base ? Si oui, la pièce à écrire, avec son identifiant
    et son numéro. `fiche` : la fiche de sa tête, relue au serveur. */
export function pieceDeLaNotePreparee(o: {
  note: unknown; apptId: string;
  rdv: Record<string, unknown> | null; fiche: Record<string, unknown> | null;
  id: string; numero: string; maintenantIso: string;
}): VerdictDeLaPiecePreparee {
  const n = o.note as PiecePreparee | null | undefined;
  if (!n || typeof n !== 'object') return { ok: false, raison: 'absente' };
  const facture = n.facture as Record<string, unknown> | undefined;
  if (n.v !== VERSION_DE_LA_PIECE_PREPAREE || !facture || typeof facture !== 'object' || !Array.isArray(facture.lines)
    || facture.kind !== 'facture' || facture.status !== 'envoyée' || typeof n.branchId !== 'string' || !n.rdv
    || !Array.isArray(n.deja)) return { ok: false, raison: 'forme' };
  if (n.apptId !== o.apptId) return { ok: false, raison: 'autre-rdv' };
  const rdv = o.rdv;
  if (!rdv) return { ok: false, raison: 'absente' };
  if (String(rdv.date ?? '').slice(0, 10) !== n.jour) return { ok: false, raison: 'autre-jour' };
  if (rdv.status !== 'confirmé') return { ok: false, raison: 'statut' };
  const marque = rdv.termineParElle as { pieceLe?: unknown } | null | undefined;
  if (marque && typeof marque.pieceLe === 'string' && marque.pieceLe) return { ok: false, raison: 'reservee' };
  if (nommeDejaUnePiece(rdv)) return { ok: false, raison: 'deja-une-piece' };
  if (empreinteDesChamps(rdv, n.rdv.champs) !== n.rdv.empreinte) return { ok: false, raison: 'rdv-change' };
  if (n.fiche) {
    if (!o.fiche || String(rdv.clientId ?? '') !== n.fiche.id
      || empreinteDesChamps(o.fiche, n.fiche.champs, CHAMPS_DE_LA_FICHE_TOUJOURS) !== n.fiche.empreinte) return { ok: false, raison: 'fiche-changee' };
  }
  const deja = n.deja.filter((v) => v && Number(v.amountXof) > 0);
  const dejaXof = deja.reduce((s, v) => s + Math.round(Number(v.amountXof) || 0), 0);
  const versements = Array.isArray(facture.payments) ? facture.payments as unknown[] : [];
  const piece: Record<string, unknown> = {
    ...facture,
    id: o.id, number: o.numero, creeeLe: o.maintenantIso, apptId: o.apptId,
    ...(deja.length > 0 ? { payments: [...versements, ...deja], depositCreditXof: (Number(facture.depositCreditXof) || 0) + dejaXof } : {}),
  };
  return { ok: true, piece, ...(typeof n.prixAFigerXof === 'number' && Number.isFinite(n.prixAFigerXof) ? { prixAFigerXof: n.prixAFigerXof } : {}) };
}

/** LE NUMÉRO SUIVANT DE LA SÉRIE `MND`, comme `nextInvoiceNumber` du Trône :
    le plus grand de l'année, plus un, sur quatre chiffres au moins. */
export function numeroDeLaPieceSuivante(numeros: readonly string[], annee: number): string {
  const re = new RegExp(`^MND-${annee}-(\\d+)$`);
  const pris = new Set(numeros);
  let max = 0;
  for (const x of numeros) {
    const m = re.exec(String(x ?? ''));
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  let k = max + 1;
  let numero = `MND-${annee}-${String(k).padStart(4, '0')}`;
  while (pris.has(numero)) {
    k += 1;
    numero = `MND-${annee}-${String(k).padStart(4, '0')}`;
  }
  return numero;
}
/* ⟨/piece-preparee⟩ */

/* ══ LE LECTEUR DES CHAMPS (Trône seulement) ════════════════════════════
   Une vue de l'objet qui note chaque champ lu, présent ou non. Un parcours
   entier (un `...`, `Object.keys`, `JSON.stringify`) le dit par `'*'` :
   l'empreinte couvre alors tout l'objet, et la pièce préparée tombe au
   moindre changement. Jamais plus large qu'il ne faut, jamais plus étroit. */
export function lecteurDesChamps<T extends object>(o: T): { vue: T; champs: () => ChampsLus } {
  const lus = new Set<string>();
  let tout = false;
  const vue = new Proxy(o, {
    get(cible, cle, recepteur) {
      if (typeof cle === 'string') lus.add(cle);
      return Reflect.get(cible, cle, recepteur);
    },
    has(cible, cle) {
      if (typeof cle === 'string') lus.add(cle);
      return Reflect.has(cible, cle);
    },
    ownKeys(cible) {
      tout = true;
      return Reflect.ownKeys(cible);
    },
    getOwnPropertyDescriptor(cible, cle) {
      if (typeof cle === 'string') lus.add(cle);
      return Reflect.getOwnPropertyDescriptor(cible, cle);
    },
  });
  return { vue, champs: () => (tout ? '*' : [...lus].sort()) };
}
