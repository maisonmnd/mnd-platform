/* LA PORTE DE LA BASE, EN MÉMOIRE — pour les bancs (1er décembre 2026, A6).

   `verse_sur_la_piece` (migration 0266, remplacée par 0297 : le merci posé
   à son jour) et `range_au_registre` (0266) écrits en
   JavaScript, ligne pour ligne, sur les tables simulées des harnais
   (`db[table]` : des lignes `{ id, branch_id, data, updated_at }`). Les
   bancs qui rejouent la VRAIE fonction `regler-la-seance` contre une base
   simulée (verifie-regler-la-seance, verifie-terminer-et-regler) appellent
   `admin.rpc(...)` : ce modèle leur répond. verifie-une-seule-porte joue
   les mêmes cas dans PGlite (le vrai SQL) et ici, et exige les mêmes
   réponses et les mêmes lignes : le modèle ne peut pas mentir aux autres
   bancs sans que celui-là crie.

   Ce n'est pas du code de la Maison : rien de `src/` ne l'importe. */
import { partageALaPiece } from '../src/shared/une-seule-porte-pur';
import { resteDeLaPiece, lesPosesAvecLeMerci, type PieceLue } from '../src/shared/regler-la-seance-pur';

type Row = { id?: string; branch_id?: string | null; data?: any; updated_at?: string; [k: string]: unknown };
export type BaseSimulee = Record<string, Row[]>;

const estObjet = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);

/** `porte_nombre` : un nombre lisible, sinon zéro (la lecture de la base). */
export function nombreDeLaBase(v: unknown): number {
  if (v === null || v === undefined) return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string') {
    const t = v.replace(/^ +| +$/g, '');
    if (t === '') return 0;
    if (/^[+-]?([0-9]+[.]?[0-9]*|[.][0-9]+)([eE][+-]?[0-9]+)?$/.test(t)) { const x = Number(t); return Number.isFinite(x) ? x : 0; }
    return 0;
  }
  return 0;
}
/** `porte_arrondi` : Math.round. */
const arrondi = (x: number): number => Math.floor(x) + (x - Math.floor(x) >= 0.5 ? 1 : 0);

const sans = (o: Record<string, any>, cles: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !cles.includes(k)));
let tic = 0;
const heure = () => `m${++tic}`;

/** `range_au_registre`. */
export function rangeAuRegistre(db: BaseSimulee, id: unknown, cle: unknown, xof: unknown, raison: unknown, detail: unknown, maintenant: string): Record<string, unknown> {
  const pId = String(id ?? '').trim();
  const pCle = String(cle ?? '').trim();
  if (!pId || !pCle) return { ok: false, raison: 'sans_identifiant' };
  const ligne = (db.payments ??= []).find((r) => r.id === pId);
  if (!ligne) return { ok: false, raison: 'registre_introuvable' };
  const d = estObjet(ligne.data) ? ligne.data : {};
  const de: Record<string, any> = estObjet(d.aRapprocherDe) ? structuredClone(d.aRapprocherDe) : {};
  const x = Math.round(Math.max(0, Number(xof) || 0));
  const r = String(raison ?? '').trim() || 'trop_percu';
  const det = estObjet(detail) ? detail : {};
  const quand = String(det.le ?? '').trim() || maintenant;
  const total0 = Number(d.aRapprocherXof) || 0;
  if (x <= 0) {
    if (!(pCle in de)) return { ok: true, deja: true, aRapprocherXof: total0 };
    delete de[pCle];
  } else {
    if (pCle in de && String(de[pCle]?.xof) === String(x) && de[pCle]?.raison === r) return { ok: true, deja: true, aRapprocherXof: total0 };
    de[pCle] = { ...sans(det, ['le']), xof: x, raison: r, le: quand };
  }
  const xofDe = (e: any) => (/^[0-9]+(\.[0-9]+)?$/.test(String(e?.xof ?? '')) ? Number(e.xof) : 0);
  const total = Object.values(de).reduce((s, e) => s + xofDe(e), 0);
  const tete = Object.entries(de).sort(([ka, a], [kb, b]) => xofDe(b) - xofDe(a) || (ka < kb ? -1 : ka > kb ? 1 : 0))[0];
  const base = sans(d, ['aRapprocher', 'aRapprocherXof', 'aRapprocherDe']);
  ligne.data = Object.keys(de).length === 0 ? base : { ...base, aRapprocher: tete?.[1]?.raison ?? r, aRapprocherXof: total, aRapprocherDe: de };
  ligne.updated_at = heure();
  return { ok: true, deja: false, aRapprocherXof: total };
}

/** `verse_sur_la_piece`. */
export function verseSurLaPiece(db: BaseSimulee, pieceId: unknown, versement: unknown, maintenant: string): Record<string, unknown> {
  const v = estObjet(versement) ? versement : {};
  const id = String(v.id ?? '').trim();
  const montant = nombreDeLaBase(v.montantXof);
  const choisi = Math.max(0, nombreDeLaBase(v.pourboireChoisiXof));
  const registre = String(v.registre ?? '').trim() || null;
  const quand = String(v.quand ?? '').trim() || maintenant;
  const ligneIn = estObjet(v.ligne) ? v.ligne : {};
  const traceIn = estObjet(v.trace) ? v.trace : {};
  const defauts = estObjet(v.defauts) ? v.defauts : {};
  if (!id || id.length > 200) return { ok: false, raison: 'versement_sans_identifiant' };
  if (!(montant > 0) || montant > 10_000_000) return { ok: false, raison: 'montant_invalide' };

  const row = (db.invoices ??= []).find((r) => r.id === String(pieceId));
  let data: Record<string, any> = structuredClone(estObjet(row?.data) ? row!.data : {});
  let payes: any[] = Array.isArray(data.payments) ? data.payments : [];
  /* Déjà posé, AVANT de juger la pièce (relecture A6). */
  if (row) {
    const existant = payes.find((x) => estObjet(x) && x.id !== undefined && x.id !== null && String(x.id) === id);
    const rdvId = String(data.apptId ?? '').trim() || null;
    const surLeRdv = !!rdvId && (db.appointments ?? []).some((a) => a.id === rdvId && Array.isArray(a.data?.payments)
      && a.data.payments.some((p: any) => estObjet(p) && p.id === id));
    if (existant || surLeRdv) {
      /* Le merci qui arrive après un autre lecteur (seconde relecture A6) :
         la différence passe du registre au merci de la pièce, une fois. */
      let bouge = 0;
      if (existant && registre && id.startsWith(`kkia-${registre}`) && (v.rendsLeMerci === true || v.merciSeulement === true)
        && String(data.kind ?? 'facture') === 'facture' && String(data.status ?? '') !== 'annulée') {
        const traces: any[] = Array.isArray(data.reglementsEnLigne) ? data.reglementsEnLigne : [];
        const estLaSienne = (x: any) => estObjet(x) && x.id !== undefined && x.id !== null && String(x.id) === id;
        const trace = traces.find(estLaSienne);
        if (trace && arrondi(choisi) > nombreDeLaBase(trace.pourboireXof)) {
          const lr = (db.payments ?? []).find((r) => r.id === registre);
          const de = lr && estObjet(lr.data?.aRapprocherDe) ? lr.data.aRapprocherDe : null;
          const entree = de && estObjet(de[id]) ? de[id] : null;
          if (entree && entree.raison === 'trop_percu' && entree.pieceId !== undefined && entree.pieceId !== null && String(entree.pieceId) === String(row.id)) {
            bouge = Math.round(Math.max(0, Math.min(arrondi(choisi) - nombreDeLaBase(trace.pourboireXof), nombreDeLaBase(entree.xof))));
          }
          if (bouge > 0) {
            const r = rangeAuRegistre(db, registre, id, Math.round(nombreDeLaBase(entree!.xof)) - bouge, 'trop_percu', entree, maintenant);
            if (r.ok !== true) throw new Error(`verse_sur_la_piece : le registre refuse (${String(r.raison ?? '?')})`);
            const rap = Math.round(nombreDeLaBase(trace.aRapprocherXof)) - bouge;
            const neuve = { ...sans(trace, ['pourboireXof', 'aRapprocherXof']), pourboireXof: Math.round(nombreDeLaBase(trace.pourboireXof)) + bouge, ...(rap > 0 ? { aRapprocherXof: rap } : {}) };
            data = { ...data, tipXof: nombreDeLaBase(data.tipXof) + bouge, reglementsEnLigne: traces.map((x) => (estLaSienne(x) ? neuve : x)) };
            /* M1 (0297) : tout le merci de ce versement, à son jour, dans sa caisse. */
            const posesBouge = lesPosesAvecLeMerci(data, existant, neuve.pourboireXof);
            if (posesBouge) data = { ...data, pourboiresPoses: posesBouge };
            row.data = data;
            row.updated_at = heure();
          }
        }
      }
      return {
        ok: true, dejaVerse: true, pieceId: row.id,
        versementXof: existant ? Math.round(nombreDeLaBase(existant.amountXof)) : 0,
        surLeRdv: !existant, pourboireXof: bouge,
        resteXof: arrondi(resteDeLaPiece(data as PieceLue)), statut: data.status ?? null,
      };
    }
  }
  /* Le merci seul : rien d'autre ne se pose, ni ne se range. */
  if (v.merciSeulement === true) return { ok: false, raison: 'pas_encore_pose', pieceId: String(pieceId) };
  const kind = row?.data?.kind ?? 'facture';
  if (!row || kind !== 'facture' || row.data?.status === 'annulée') {
    const raison = row ? 'piece_annulee' : 'piece_introuvable';
    let range: Record<string, unknown> | null = null;
    if (registre) range = rangeAuRegistre(db, registre, id, Math.round(montant), raison, { pieceId: String(pieceId), le: quand }, maintenant);
    return { ok: false, raison, pieceId: String(pieceId), aRapprocherXof: range?.ok === true ? Math.round(montant) : 0 };
  }
  const reste = resteDeLaPiece(data as PieceLue);
  const p = partageALaPiece({ montantXof: montant, resteXof: reste, pourboireChoisiXof: choisi });
  if (p.aRapprocherXof > 0 && (!registre || !(db.payments ?? []).some((r) => r.id === registre))) {
    return { ok: false, raison: registre ? 'registre_introuvable' : 'registre_requis', pieceId: row.id };
  }
  let apres = reste;
  if (p.versementXof > 0) {
    const ligne = { ...sans(ligneIn, ['id', 'amountXof']), id, amountXof: p.versementXof };
    payes = [...payes, ligne];
    data = { ...data, payments: payes };
    apres = resteDeLaPiece(data as PieceLue);
    if (apres <= 0) data.status = 'payée';
    if ((data.payment === undefined || data.payment === null) && defauts.payment !== undefined) data.payment = defauts.payment;
    if ((data.cashbox === undefined || data.cashbox === null) && defauts.cashbox !== undefined) data.cashbox = defauts.cashbox;
    if ((data.time === undefined || data.time === null) && ligne.time !== undefined) data.time = ligne.time;
    if (p.pourboireXof > 0) {
      data.tipXof = nombreDeLaBase(data.tipXof) + p.pourboireXof;
      /* M1 (0297) : le merci se pose aussi au jour et dans la caisse de CE versement. */
      const poses = lesPosesAvecLeMerci(data, ligne, p.pourboireXof);
      if (poses) data.pourboiresPoses = poses;
    }
    const trace = {
      ...sans(traceIn, ['id', 'montantXof', 'pourboireXof', 'aRapprocherXof']),
      id, montantXof: p.versementXof, pourboireXof: p.pourboireXof,
      ...(p.aRapprocherXof > 0 ? { aRapprocherXof: p.aRapprocherXof } : {}),
      ...(typeof v.resteVuXof === 'number' ? { resteVuXof: v.resteVuXof } : {}),
    };
    const traces = (Array.isArray(data.reglementsEnLigne) ? data.reglementsEnLigne : []).filter((x: any) => String(x?.id ?? '') !== id);
    data.reglementsEnLigne = [...traces, trace];
    row.data = data;
    row.updated_at = heure();
  }
  if (registre) {
    const lr = (db.payments ?? []).find((r) => r.id === registre);
    const dejaRange = estObjet(lr?.data?.aRapprocherDe) && id in lr!.data.aRapprocherDe;
    if (p.aRapprocherXof > 0 || dejaRange) {
      const r = rangeAuRegistre(db, registre, id, p.aRapprocherXof, p.raison,
        { pieceId: row.id, le: quand, ...('number' in data ? { numero: data.number } : {}) }, maintenant);
      if (r.ok !== true) throw new Error(`verse_sur_la_piece : le registre refuse (${String(r.raison ?? '?')})`);
    }
  }
  return {
    ok: true, dejaVerse: false, pieceId: row.id,
    versementXof: p.versementXof, pourboireXof: p.pourboireXof, aRapprocherXof: p.aRapprocherXof,
    raison: p.raison, resteXof: arrondi(apres), statut: data.status ?? null,
  };
}

/** `admin.rpc` d'un harnais : la porte de la base, sur ses tables simulées. */
export const rpcDeLaPorte = (db: BaseSimulee, maintenant: () => string) => async (nom: string, a: Record<string, unknown>) => {
  try {
    if (nom === 'verse_sur_la_piece') return { data: verseSurLaPiece(db, a.p_piece_id, a.p_versement, maintenant()), error: null };
    if (nom === 'range_au_registre') return { data: rangeAuRegistre(db, a.p_id, a.p_cle, a.p_xof, a.p_raison, a.p_detail ?? {}, maintenant()), error: null };
    return { data: null, error: { message: `fonction inconnue : ${nom}` } };
  } catch (e) {
    return { data: null, error: { message: e instanceof Error ? e.message : String(e) } };
  }
};
