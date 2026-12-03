/* ══ CE QUE CHAQUE MODÈLE FAIT NAÎTRE — 3 décembre 2026 ═══════════════════
   L'audit du Trône, B11 (« construis » de Yéman) : « Pour chaque modèle :
   lus, répondus, STOP. » Sur les 31 demandes d'avis parties en deux mois,
   14 n'avaient jamais été ouvertes ; on ne le voyait qu'en comptant à la main.

   POUR CHAQUE MODÈLE WHATSAPP parti sur la période, lu au fil de la Maison
   (`messages_wa`), numéro par numéro, dans l'ordre du temps :
     · PARTIS : les messages sortants portant ce modèle ;
     · REMIS : ceux que WhatsApp n'a pas dits « non remis » ;
     · LUS : ceux que WhatsApp a dits « lu » (l'accusé de lecture ; une
       cliente qui a éteint les accusés n'est jamais « lue », le chiffre est
       un plancher) ;
     · RÉPONDUS : un message d'elle (un mot, un bouton, une image) est arrivé
       à ce numéro dans les 72 heures, et c'est ce modèle qu'elle avait reçu
       en dernier : une réponse ne se compte qu'une fois, au dernier modèle
       reçu avant elle ;
     · STOP : un « STOP » (`estUnStop`) est arrivé dans les sept jours, et ce
       modèle était le dernier reçu avant lui.
   Un message du site (`canal: 'site'`) n'est pas une réponse WhatsApp.

   LE PLAFOND, VU DU JOURNAL : combien de sollicitations repoussées et
   combien écartées par le plafond du jour ou de la semaine
   (shared/peut-on-lui-ecrire-pur, `ligneAuPlafond`).

   Lecture seule, pour la direction : aucun nom, aucun numéro ne sort d'ici,
   seulement des comptes par modèle. Pur : ni base, ni DOM, ni horloge. */
import { estUnStop } from './assistant-reponses-pur';
import { MARQUE_DU_REPORT, cleDuNumeroAEcrire } from './peut-on-lui-ecrire-pur';

/** Une réponse compte si elle arrive dans les 72 heures. */
export const DELAI_DE_LA_REPONSE_MS = 72 * 3_600_000;
/** Un STOP suit un modèle s'il arrive dans les sept jours. */
export const DELAI_DU_STOP_MS = 7 * 86_400_000;

export type MessageMesure = {
  sens?: unknown; numero?: unknown; modele?: unknown; etat?: unknown; quand?: unknown; texte?: unknown; canal?: unknown;
};
export type MesureDuModele = {
  modele: string;
  partis: number;
  remis: number;
  lus: number;
  repondus: number;
  stops: number;
};
export type MesureDesModeles = {
  lignes: MesureDuModele[];
  total: MesureDuModele;
  /** Les STOP de la période qu'aucun modèle n'a précédés dans les sept jours. */
  stopsSansModele: number;
};

const instant = (v: unknown): number => Date.parse(String(v ?? ''));
const vide = (modele: string): MesureDuModele => ({ modele, partis: 0, remis: 0, lus: 0, repondus: 0, stops: 0 });

/** CE QUE CHAQUE MODÈLE FAIT NAÎTRE, du `depuisMs` au `jusquAMs` (les
    modèles partis dans la période ; leurs réponses et leurs STOP peuvent
    tomber juste après, dans leur délai). Trié du plus envoyé au moins. */
export function mesureDesModeles(messages: readonly (MessageMesure | null | undefined)[], depuisMs: number, jusquAMs: number): MesureDesModeles {
  type Vu = { t: number; m: MessageMesure };
  const parNumero = new Map<string, Vu[]>();
  for (const m of messages) {
    if (!m) continue;
    const t = instant(m.quand);
    const k = cleDuNumeroAEcrire(m.numero);
    if (!Number.isFinite(t) || !k) continue;
    const l = parNumero.get(k);
    if (l) l.push({ t, m }); else parNumero.set(k, [{ t, m }]);
  }
  const parModele = new Map<string, MesureDuModele>();
  let stopsSansModele = 0;
  for (const fil of parNumero.values()) {
    fil.sort((a, b) => a.t - b.t);
    /* Le dernier modèle reçu, et s'il a déjà sa réponse et son STOP. */
    let dernier: { t: number; modele: string; dansLaPeriode: boolean; repondu: boolean; stop: boolean } | null = null;
    for (const { t, m } of fil) {
      const sens = String(m.sens ?? '');
      const modele = String(m.modele ?? '').trim();
      if (sens === 'sortant' && modele) {
        const dansLaPeriode = t >= depuisMs && t <= jusquAMs;
        if (dansLaPeriode) {
          const c = parModele.get(modele) ?? vide(modele);
          c.partis += 1;
          if (m.etat !== 'non-remis') c.remis += 1;
          if (m.etat === 'lu') c.lus += 1;
          parModele.set(modele, c);
        }
        dernier = { t, modele, dansLaPeriode, repondu: false, stop: false };
        continue;
      }
      if (sens !== 'entrant' || m.canal === 'site') continue;
      const stop = estUnStop(String(m.texte ?? ''));
      if (stop && t >= depuisMs && t <= jusquAMs + DELAI_DU_STOP_MS && (!dernier || t - dernier.t > DELAI_DU_STOP_MS)) stopsSansModele += 1;
      if (!dernier || !dernier.dansLaPeriode) continue;
      const c = parModele.get(dernier.modele);
      if (!c) continue;
      if (!dernier.repondu && t - dernier.t <= DELAI_DE_LA_REPONSE_MS) { c.repondus += 1; dernier.repondu = true; }
      if (stop && !dernier.stop && t - dernier.t <= DELAI_DU_STOP_MS) { c.stops += 1; dernier.stop = true; }
    }
  }
  const lignes = [...parModele.values()].sort((a, b) => b.partis - a.partis || a.modele.localeCompare(b.modele));
  const total = lignes.reduce((s, l) => ({
    modele: 'tous', partis: s.partis + l.partis, remis: s.remis + l.remis, lus: s.lus + l.lus, repondus: s.repondus + l.repondus, stops: s.stops + l.stops,
  }), vide('tous'));
  return { lignes, total, stopsSansModele };
}

/** Une part, en pour cent entier ; null quand il n'y a rien à diviser. */
export const partSur = (n: number, sur: number): number | null => (sur > 0 ? Math.round((n * 100) / sur) : null);

/** Une ligne du journal des envois, telle que le bilan du plafond la lit. */
export type EnvoiAuPlafond = { statut?: unknown; quand?: unknown; detail?: unknown; partAOrigine?: unknown; repousseLe?: unknown; plafond?: unknown; silence?: unknown };
/** LE PLAFOND VU DU JOURNAL, depuis un instant : les lignes repoussées (une
    fois au moins), celles qui attendent encore leur nouveau jour, et celles
    écartées par le plafond du jour ou de la semaine. */
export function bilanDuPlafond(envois: readonly (EnvoiAuPlafond | null | undefined)[], depuisIso: string): { repoussees: number; enAttente: number; ecartees: number } {
  let repoussees = 0, enAttente = 0, ecartees = 0;
  for (const e of envois) {
    if (!e) continue;
    const repousse = String(e.repousseLe ?? '');
    const detail = String(e.detail ?? '');
    const raisonDe = (o: unknown): string => (o && typeof o === 'object' ? String((o as { raison?: unknown }).raison ?? '') : '');
    const raison = e.statut === 'écarté' ? raisonDe(e.silence) || raisonDe(e.plafond) : raisonDe(e.plafond);
    const auPlafond = raison === 'plafond-du-jour' || raison === 'plafond-de-la-semaine';
    if (e.statut === 'écarté' && auPlafond && String(e.quand ?? '') >= depuisIso) { ecartees += 1; continue; }
    if (repousse && repousse >= depuisIso && (auPlafond || detail.startsWith(MARQUE_DU_REPORT) || !!e.partAOrigine)) {
      repoussees += 1;
      if (e.statut === 'en-attente') enAttente += 1;
    }
  }
  return { repoussees, enAttente, ecartees };
}
