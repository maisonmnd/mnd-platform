/* ══ LA LISTE DES CLIENTES · 1er décembre 2026 ═════════════════════════════
   La prochaine action, lot 2, choix C10 : « Par défaut : le nom, le
   téléphone, ce qui l'attend, sa dernière visite et son prochain rendez-vous,
   sans " + RDV " sur la ligne. Segments, paliers, points, dépenses et locks
   passent derrière Filtrer et Colonnes. » Et, du même jour, « je veux
   maintenir dernière visite et mon prochain RDV » : la colonne « Au dernier
   RDV » (04ab72bfe) reste.

   Ici : ce qui se garde (la vue par poste, la position au retour d'une fiche,
   les colonnes choisies), et les cellules neuves. La liste elle-même vit dans
   Customers.tsx, avec ses règles validées une à une. */
import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { cheminDeLaConversation, lienWaMe } from '../../../../../shared/conversations';
import { enRetard, retardDit, type Action } from '../../../../../shared/prochaine-action-pur';
import { numeroVoile } from '../../../../../shared/recherche-des-clientes-pur';
import { frShortAn } from '../_shared';

/* ── LA VUE SE GARDE, PAR POSTE ─────────────────────────────────────────────
   « Au retour d'une fiche, la recherche et la position reviennent. » La
   recherche, le registre, les filtres et le tri vivent dans la session de
   l'onglet (sessionStorage) : un retour, un rafraîchissement, une fiche ouverte
   depuis Trouver puis refermée, et la liste est telle qu'on l'a laissée. Un
   autre onglet, un autre poste, part de la liste entière. */
const CLE_DE_LA_VUE = 'mnd_trone_clientes_vue';
const CLE_DE_LA_POSITION = 'mnd_trone_clientes_position';
const CLE_DES_COLONNES = 'mnd_trone_clientes_colonnes';

export function reprendsLaVueGardee(): Record<string, unknown> {
  try {
    const brut = window.sessionStorage.getItem(CLE_DE_LA_VUE);
    const v = brut ? (JSON.parse(brut) as unknown) : null;
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
export function gardeLaVueDuPoste(v: Record<string, unknown>): void {
  try { window.sessionStorage.setItem(CLE_DE_LA_VUE, JSON.stringify(v)); } catch { /* le poste oublie */ }
}

/** Ce qui défile : la zone du Trône (`main.tr-content`), ou la page entière
    sur un téléphone. */
const zoneQuiDefile = (): HTMLElement | null => document.querySelector<HTMLElement>('main.tr-content');

/** Au départ vers une fiche : où l'on en était dans la liste. */
export function gardeLaPositionDeLaListe(): void {
  try {
    const z = zoneQuiDefile();
    window.sessionStorage.setItem(CLE_DE_LA_POSITION, JSON.stringify({ zone: z?.scrollTop ?? 0, page: window.scrollY }));
  } catch { /* le poste oublie */ }
}
/** Au retour : la liste reprend sa place, une fois. */
export function rendsLaPositionDeLaListe(): void {
  try {
    const brut = window.sessionStorage.getItem(CLE_DE_LA_POSITION);
    if (!brut) return;
    window.sessionStorage.removeItem(CLE_DE_LA_POSITION);
    const p = JSON.parse(brut) as { zone?: number; page?: number };
    const z = zoneQuiDefile();
    if (z && typeof p.zone === 'number') z.scrollTop = p.zone;
    if (typeof p.page === 'number') window.scrollTo(0, p.page);
  } catch { /* rien à rendre */ }
}
/** Une fiche s'ouvre en haut de page. */
export function enHautDeLaPage(): void {
  const z = zoneQuiDefile();
  if (z) z.scrollTop = 0;
  window.scrollTo(0, 0);
}

/* ── LES COLONNES EN PLUS, GARDÉES PAR POSTE ────────────────────────────── */
export type ColonnesEnPlus = { points: boolean; depense: boolean; locks: boolean; persona: boolean };
const AUCUNE: ColonnesEnPlus = { points: false, depense: false, locks: false, persona: false };
export const NOM_DES_COLONNES: Record<keyof ColonnesEnPlus, string> = {
  locks: 'Locks', points: 'Points', depense: 'Dépensé', persona: 'Persona',
};

export function useColonnesEnPlus(): [ColonnesEnPlus, (k: keyof ColonnesEnPlus) => void] {
  const [c, setC] = useState<ColonnesEnPlus>(() => {
    try {
      const brut = window.localStorage.getItem(CLE_DES_COLONNES);
      return brut ? { ...AUCUNE, ...(JSON.parse(brut) as Partial<ColonnesEnPlus>) } : AUCUNE;
    } catch {
      return AUCUNE;
    }
  });
  const bascule = useCallback((k: keyof ColonnesEnPlus) => setC((avant) => {
    const suite = { ...avant, [k]: !avant[k] };
    try { window.localStorage.setItem(CLE_DES_COLONNES, JSON.stringify(suite)); } catch { /* le poste oublie */ }
    return suite;
  }), []);
  return [c, bascule];
}

/* ── LES CELLULES ──────────────────────────────────────────────────────── */

/** Le numéro voilé (« 01 •• •• 41 27 »), qui ouvre sa conversation dans le
    Trône, et la seconde porte vers l'application (15 septembre 2026). */
export function NumeroVoile({ phone }: { phone?: string }) {
  const vers = cheminDeLaConversation(phone);
  const voile = numeroVoile(phone);
  if (!vers || !voile) return <span className="trv-cl-num trv-cl-num--vide">Sans numéro</span>;
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  return (
    <span className="trv-cl-num">
      <Link className="trc-wa" to={vers} onClick={stop} title="Ouvrir sa conversation dans le Trône">
        <span className="trc-wa__num">{voile}</span>
      </Link>
      <a
        className="trc-wa trc-wa--app"
        href={lienWaMe(phone) ?? '#'}
        target="_blank"
        rel="noreferrer"
        onClick={stop}
        title="Ouvrir l’application WhatsApp. Ce qui s’y écrit n’entre pas dans le fil de la Maison."
      >
        <span className="trc-wa__num">app</span>
      </a>
    </span>
  );
}

/** « Ce qui l'attend » : la pastille, et une ligne. Rien s'il n'y a rien. */
export function CeQuiLAttend({ action, maintenant }: { action: Action | undefined; maintenant: number }) {
  if (!action) return <span className="trv-cl-attend trv-cl-attend--rien" aria-hidden="true" />;
  const tard = enRetard(action, maintenant);
  const pastille = action.etat ?? action.quoi;
  const ligne = action.etat ? action.quoi : action.detail;
  return (
    <span className="trv-cl-attend">
      <span className={`trv-pil ${tard ? 'trv-pil--tard' : 'trv-pil--faire'}`}>
        {pastille}{tard ? ` · ${retardDit(action, maintenant)}` : ''}
      </span>
      {ligne && <small>{ligne}</small>}
    </span>
  );
}

const JOURS_COURTS = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** « Aujourd'hui · 14:00 », « Demain · 10:00 », « Jeu. 3 déc. · 10:00 » ;
    l'année dès qu'elle n'est pas celle d'aujourd'hui. */
export function jourDuRendezVous(date: string, heure: string | undefined, aujourdhui: string): string {
  const [a, m, j] = date.split('-').map(Number);
  const d = new Date(a, (m || 1) - 1, j || 1);
  const [ta, tm, tj] = aujourdhui.split('-').map(Number);
  const t = new Date(ta, (tm || 1) - 1, tj || 1);
  const ecart = Math.round((d.getTime() - t.getTime()) / 86_400_000);
  const jour = ecart === 0 ? 'Aujourd’hui' : ecart === 1 ? 'Demain'
    : `${JOURS_COURTS[d.getDay()]} ${j} ${MOIS_COURTS[d.getMonth()]}${a !== ta ? ` ${a}` : ''}`;
  return heure ? `${jour} · ${heure}` : jour;
}

/** Le prochain rendez-vous : le vrai s'il est posé, sinon « ≈ » et la date
    estimée d'après son rythme, sinon « Rien de prévu ». */
export function ProchainRendezVous({
  rdv, estime, aujourdhui,
}: {
  rdv?: { date: string; time?: string } | null;
  estime?: string | null;
  aujourdhui: string;
}) {
  return (
    <span className="trv-cl-dt">
      <small className="trv-cl-lab">Prochain rendez-vous</small>
      {rdv
        ? <b>{jourDuRendezVous(rdv.date, rdv.time, aujourdhui)}</b>
        : estime
          ? <span className="trv-cl-estime" title={`Estimé d’après son rythme : ${frShortAn(estime)}`}>≈ {jourDuRendezVous(estime, undefined, aujourdhui)}</span>
          : <span className="trv-cl-rien">Rien de prévu</span>}
    </span>
  );
}
