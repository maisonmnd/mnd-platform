/* ══ LE GROUPE TÉMOIN DES RELANCES — 3 décembre 2026 (audit du Trône, B12) ══
   « Mesurer le vrai effet des relances » (Yéman, « construis »). Une « venue
   gagnée » comptait tout rendez-vous pris dans les quatorze jours après un
   message ; or la relance part le jour où la cliente devait revenir, et
   beaucoup seraient venues de toute façon : le chiffre était surestimé.

   LE TIRAGE. Une cliente sur dix, toujours la même, ne reçoit AUCUNE
   relance : ni celles de Perle (en retard, une seule venue, endormie, jour
   creux : `RELANCES` de gerard-pur), ni « Les dix du lundi ». Elle est tirée
   par son identifiant seul, comme le classement en sept catégories désigne
   une fiche par l'empreinte md5 de son id : md5(« mnd-temoin-des-relances: »
   + id), ses huit premiers chiffres hexadécimaux lus comme un nombre, modulo
   dix ; zéro, elle est du groupe témoin. Le sel rend ce tirage indépendant de
   tout autre usage de l'empreinte. La base le refait à l'identique :
     ('x' || substr(md5('mnd-temoin-des-relances:' || id), 1, 8))::bit(32)::bigint % 10 = 0
   Rien n'est posé sur sa fiche : le tirage vaut dès que le code est en ligne,
   et il ne change jamais.

   CE QUI LUI PARVIENT TOUJOURS : les services (rappels, confirmations,
   « garder son rendez-vous », l'argent, le plan pour venir), et les autres
   messages de Perle (sa carte d'anniversaire, une envie du fil, « tout
   combiner », Noël). Seules les relances se taisent.

   OÙ LE TÉMOIN EST ÉCARTÉ (chaque fois avec le mot « témoin ») :
     · le plan de Perle (`situationDuJour`, gerard-pur) : ni au Trône (les
       boutons à la main, « Envoyer maintenant », le passage de secours), ni
       au serveur (`assistant-maison`) ; Aujourd'hui dit combien elles sont ;
     · Les dix du lundi : elle n'entre pas (raison `temoin`), et une ligne
       figée avant la mise en ligne se tait (« Groupe témoin ») ;
     · le facteur (`envois-partent`, ce bloc recopié) : une relance de Perle
       déposée pour elle par un Trône resté sur l'ancien code devient
       « écarté », « la Maison ne lui écrit pas : groupe témoin… ».

   LA MESURE (`le-vrai-effet-pur`). Le jour où la relance serait partie se
   note pour les DEUX groupes, de la même façon : au passage du matin, le
   plan de chaque fiche est refait comme si elle n'était pas du témoin ;
   s'il dit une relance, la cliente est « due » ce jour-là (`eligiblesDuJour`).
   Une cliente n'est notée qu'une fois par relance : pas avant l'écart des
   relances de Perle (quatre semaines, deux en saison des fêtes), trois fois
   au plus et à six semaines pour une endormie (`ajouteLesEligibles`), les
   règles mêmes de `situationDuJour`. Le document `mnd_groupe_temoin` les
   garde, des identifiants seulement.

   Pur : `scripts/verifie-le-groupe-temoin.mjs` le prouve (et `--prouve`). */
import {
  ENDORMIE_ECART, ENDORMIE_FOIS_MAX, RELANCES, dateDeCadence, derniereVenue, ecartJours, intervalleDesRelances, partSeule,
  situationDuJour, type ContexteDeGerard, type FicheDeGerard, type GenreDeMessage, type ReglagesDeGerard,
} from './gerard-pur';

/* ⟨groupe-temoin⟩ */
/** LE GROUPE TÉMOIN DES RELANCES (3 décembre 2026, audit B12) : une cliente
    sur dix, tirée par l'empreinte md5 de son identifiant (salée), ne reçoit
    aucune relance de Perle ; tout le reste lui parvient. Le facteur relit
    le tirage avant de porter une ligne de Perle. */
const PART_DU_TEMOIN = 10;
const SEL_DU_TEMOIN = 'mnd-temoin-des-relances';
const GENRES_DU_TEMOIN: readonly string[] = ['retard', 'une-venue', 'endormie', 'creux'];
const RAISON_DU_TEMOIN = 'groupe témoin : une cliente sur dix ne reçoit aucune relance, pour mesurer ce que les relances font vraiment revenir';
const DECALAGES_DU_MD5 = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
const CONSTANTES_DU_MD5 = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0);

/** L'EMPREINTE MD5 d'un texte (UTF-8), en hexadécimal, comme `md5()` de la base. */
function md5Hex(texte: string): string {
  const octets = new TextEncoder().encode(texte);
  const n = octets.length;
  const mots = new Uint32Array((((n + 8) >>> 6) + 1) * 16);
  for (let i = 0; i < n; i++) mots[i >>> 2] |= octets[i] << ((i % 4) * 8);
  mots[n >>> 2] |= 0x80 << ((n % 4) * 8);
  mots[mots.length - 2] = (n * 8) >>> 0;
  mots[mots.length - 1] = Math.floor(n / 0x20000000) >>> 0;
  let a = 0x67452301; let b = 0xefcdab89; let c = 0x98badcfe; let d = 0x10325476;
  for (let bloc = 0; bloc < mots.length; bloc += 16) {
    let aa = a; let bb = b; let cc = c; let dd = d;
    for (let j = 0; j < 64; j++) {
      let f: number; let g: number;
      if (j < 16) { f = (bb & cc) | (~bb & dd); g = j; }
      else if (j < 32) { f = (dd & bb) | (~dd & cc); g = (5 * j + 1) % 16; }
      else if (j < 48) { f = bb ^ cc ^ dd; g = (3 * j + 5) % 16; }
      else { f = cc ^ (bb | ~dd); g = (7 * j) % 16; }
      const s = DECALAGES_DU_MD5[(j >>> 4) * 4 + (j % 4)];
      const x = (aa + f + CONSTANTES_DU_MD5[j] + mots[bloc + g]) | 0;
      aa = dd; dd = cc; cc = bb;
      bb = (bb + ((x << s) | (x >>> (32 - s)))) | 0;
    }
    a = (a + aa) | 0; b = (b + bb) | 0; c = (c + cc) | 0; d = (d + dd) | 0;
  }
  let hex = '';
  for (const v of [a, b, c, d]) for (let k = 0; k < 4; k++) hex += ((v >>> (k * 8)) & 0xff).toString(16).padStart(2, '0');
  return hex;
}

/** SON RANG DANS LE TIRAGE, de 0 à 9 : 0, elle est du groupe témoin. */
function rangDuTemoin(clientId: string): number {
  return parseInt(md5Hex(`${SEL_DU_TEMOIN}:${clientId}`).slice(0, 8), 16) % PART_DU_TEMOIN;
}

/** EST-ELLE DU GROUPE TÉMOIN ? Toujours la même réponse pour la même fiche. */
function estDuTemoin(clientId: unknown): boolean {
  const id = typeof clientId === 'string' ? clientId : '';
  return id !== '' && rangDuTemoin(id) === 0;
}

/** UNE LIGNE DE PERLE QUI RELANCERAIT UNE CLIENTE DU GROUPE TÉMOIN. */
function estUneRelanceDuTemoin(l: { type?: unknown; genre?: unknown; clientId?: unknown }): boolean {
  return l.type === 'gerard' && GENRES_DU_TEMOIN.includes(String(l.genre ?? '')) && estDuTemoin(l.clientId);
}

/** CE QUE LA LIGNE DEVIENT : « écarté », jamais retentée, la raison dite
    comme celles de la Maison qui se tait (le Trône la montre telle quelle). */
function ligneEcarteeDuTemoin(maintenantIso: string): Record<string, unknown> {
  return { statut: 'écarté', ecartePar: 'la Maison', ecarteLe: maintenantIso, detail: `la Maison ne lui écrit pas : ${RAISON_DU_TEMOIN}`, temoin: true };
}
/* ⟨/groupe-temoin⟩ */

export {
  PART_DU_TEMOIN, SEL_DU_TEMOIN, GENRES_DU_TEMOIN, RAISON_DU_TEMOIN,
  md5Hex, rangDuTemoin, estDuTemoin, estUneRelanceDuTemoin, ligneEcarteeDuTemoin,
};

/** Le mot court, à l'écran. */
export const TEMOIN_DIT = 'Groupe témoin';

/* ── LE JOUR OÙ LA RELANCE SERAIT PARTIE ─────────────────────────────── */

/** Le document où le passage du matin note les clientes dues. */
export const CLE_DU_TEMOIN = 'mnd_groupe_temoin';
/** Pourquoi elle est due : le motif de Perle hors du fil (④ de `situationDuJour`). */
export type MotifDuTemoin = 'retard' | 'une-venue' | 'endormie';
/** Par où la relance serait partie : Ma Couronne, Meta seule, ou à la main. */
export type VoieDuTemoin = 'couronne' | 'meta' | 'main';
/** UNE CLIENTE DUE UN JOUR : `t` dit le groupe (témoin ou relancée). */
export type EligibleDuTemoin = { c: string; t: boolean; m: MotifDuTemoin; g: GenreDeMessage; le: string; v: VoieDuTemoin };
export type BrancheDuTemoin = { jours: string[]; eligibles: EligibleDuTemoin[] };
/** `depuis` : le premier passage qui a noté, donc la mise en ligne du tirage. */
export type DocumentDuTemoin = { depuis?: string; branches: Record<string, BrancheDuTemoin> };

const JOUR = /^\d{4}-\d{2}-\d{2}$/;
const MOTIFS = new Set<string>(['retard', 'une-venue', 'endormie']);
const VOIES = new Set<string>(['couronne', 'meta', 'main']);

/** Le document tel qu'il descend, lu sans confiance : une ligne abîmée ne casse rien. */
export function documentDuTemoinLu(brut: unknown): DocumentDuTemoin {
  const x = brut as { depuis?: unknown; branches?: unknown } | null | undefined;
  const branches: Record<string, BrancheDuTemoin> = {};
  if (x && x.branches && typeof x.branches === 'object') {
    for (const [id, b] of Object.entries(x.branches as Record<string, unknown>)) {
      const y = b as { jours?: unknown; eligibles?: unknown } | null;
      if (!y || typeof y !== 'object') continue;
      const jours = Array.isArray(y.jours) ? [...new Set(y.jours.filter((j): j is string => typeof j === 'string' && JOUR.test(j)))].sort() : [];
      const eligibles: EligibleDuTemoin[] = [];
      for (const e of Array.isArray(y.eligibles) ? y.eligibles : []) {
        const z = e as Partial<Record<keyof EligibleDuTemoin, unknown>> | null;
        if (!z || typeof z.c !== 'string' || !z.c || typeof z.le !== 'string' || !JOUR.test(z.le) || !MOTIFS.has(String(z.m))) continue;
        if (!RELANCES.includes(String(z.g) as GenreDeMessage)) continue;
        eligibles.push({ c: z.c, t: z.t === true, m: z.m as MotifDuTemoin, g: z.g as GenreDeMessage, le: z.le, v: VOIES.has(String(z.v)) ? (z.v as VoieDuTemoin) : 'main' });
      }
      branches[id] = { jours, eligibles };
    }
  }
  return { ...(x && typeof x.depuis === 'string' && JOUR.test(x.depuis) ? { depuis: x.depuis } : {}), branches };
}

/** LE MOTIF D'UNE RELANCE, ou rien : un jour creux offert dans le fil
    (l'envie du mois tombée un jour creux) n'est pas une relance de retour ;
    hors du fil, il remplace « en retard ». */
export function motifDeLaRelance(f: FicheDeGerard, aujourdhui: string, genre: GenreDeMessage): MotifDuTemoin | null {
  if (genre === 'retard' || genre === 'une-venue' || genre === 'endormie') return genre;
  if (genre !== 'creux') return null;
  const s0 = derniereVenue(f, aujourdhui);
  const c = dateDeCadence(f, aujourdhui);
  const venues = f.rdvs.filter((r) => r.venu).length;
  const dansLeFil = !!s0 && !!c && aujourdhui > s0 && aujourdhui <= c.iso && (c.posee || venues >= 2);
  return dansLeFil ? null : 'retard';
}

/** LES CLIENTES DUES AUJOURD'HUI, des deux groupes, calculées pareil : le
    plan de Perle refait pour chaque fiche comme si elle n'était pas du
    témoin. La relancée reçoit ce que dit le plan ; la témoin, rien. */
export function eligiblesDuJour(fiches: readonly FicheDeGerard[], ctx: ContexteDeGerard, reglages: Pick<ReglagesDeGerard, 'mode' | 'approuves'>): EligibleDuTemoin[] {
  const out: EligibleDuTemoin[] = [];
  for (const f of fiches) {
    const s = situationDuJour(f.temoin ? { ...f, temoin: false } : f, ctx);
    if (!s || !RELANCES.includes(s.genre)) continue;
    const m = motifDeLaRelance(f, ctx.aujourdhui, s.genre);
    if (!m) continue;
    out.push({ c: f.id, t: f.temoin === true, m, g: s.genre, le: ctx.aujourdhui, v: s.canal === 'couronne' ? 'couronne' : partSeule(s, reglages) ? 'meta' : 'main' });
  }
  return out;
}

/** UNE CLIENTE NOTÉE UNE FOIS PAR RELANCE, aux règles de Perle : rien avant
    l'écart des relances depuis la dernière fois qu'elle a été due ; une
    endormie trois fois au plus, à six semaines d'écart. Le même jour deux
    fois : rien de plus (un second passage ne double rien). */
export function ajouteLesEligibles(doc: DocumentDuTemoin, branchId: string, jour: string, eligibles: readonly EligibleDuTemoin[]): DocumentDuTemoin {
  const avant = doc.branches[branchId] ?? { jours: [], eligibles: [] };
  const liste = [...avant.eligibles];
  for (const e of eligibles) {
    if (e.le !== jour) continue;
    const siennes = liste.filter((x) => x.c === e.c);
    const derniere = siennes.reduce<string>((d, x) => (x.le > d ? x.le : d), '');
    if (derniere && (derniere >= jour || ecartJours(derniere, jour) < intervalleDesRelances(jour))) continue;
    if (e.m === 'endormie') {
      const endormies = siennes.filter((x) => x.m === 'endormie').map((x) => x.le).sort();
      if (endormies.length >= ENDORMIE_FOIS_MAX) continue;
      if (endormies.length && ecartJours(endormies[endormies.length - 1], jour) < ENDORMIE_ECART) continue;
    }
    liste.push(e);
  }
  const jours = avant.jours.includes(jour) ? avant.jours : [...avant.jours, jour].sort();
  return { depuis: doc.depuis && doc.depuis <= jour ? doc.depuis : jour, branches: { ...doc.branches, [branchId]: { jours, eligibles: liste } } };
}
