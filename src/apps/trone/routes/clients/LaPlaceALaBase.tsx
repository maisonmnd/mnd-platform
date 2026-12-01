/* ══ LA PLACE, RELUE À LA BASE AVANT D'ÉCRIRE — 1er décembre 2026 (A5) ══
   « Plus de double réservation depuis le comptoir » : la fenêtre du
   rendez-vous, celle du foyer et le Calendrier demandent à la base si la
   place est toujours libre juste avant d'écrire (`litLesPlacesALaBase`,
   `laPlaceALaBase`). Prise : l'écran le dit, et offre « Choisir une autre
   heure » ou « Poser quand même » (la main du comptoir, gardée). Hors
   ligne : le poste décide seul et le dit discrètement.

   Ici, seulement l'attente du geste et sa phrase ; la règle vit dans
   `shared/la-regle-de-pose-pur.ts`. */
import { useRef, useState } from 'react';
import { toast } from '../../../../ds/components';
import { JUGE_SUR_CE_POSTE } from '../../../../shared/la-place-a-la-base';

/** Ce que la base répond pour une place. `seul` : le poste a jugé seul
    (`dire` : le dire, parce qu'on est hors ligne ; pas sans base du tout). */
export type ReponseDeLaBase = { etat: 'libre' } | { etat: 'prise'; texte: string } | { etat: 'seul'; dire: boolean };
export type EtatDeLaBase = { etat: 'rien' } | { etat: 'lit' } | { etat: 'prise'; texte: string };

/** LE GESTE ATTEND LA BASE. `peutEcrire(cle, demande, geste)` rend vrai
    quand la base a déjà vu cette place (la même `cle` : jour, heure, maître,
    durée) ou quand la main a dit « Poser quand même » ; sinon il interroge la
    base, rend faux, et rejoue `geste` dès qu'elle dit libre. Une autre place
    choisie entre-temps (`oublie`) fait tomber le geste en attente. */
export function useLaBaseAvantDEcrire() {
  const [etat, setEtat] = useState<EtatDeLaBase>({ etat: 'rien' });
  const vue = useRef<string | null>(null);
  const enAttente = useRef<{ cle: string; geste: () => void } | null>(null);
  const rejoue = (cle: string) => {
    const g = enAttente.current;
    enAttente.current = null;
    vue.current = cle;
    setEtat({ etat: 'rien' });
    if (g && g.cle === cle) g.geste();
  };
  const peutEcrire = (cle: string, demande: () => Promise<ReponseDeLaBase>, geste: () => void): boolean => {
    if (vue.current === cle) return true;
    if (enAttente.current?.cle === cle && etat.etat === 'lit') return false;
    enAttente.current = { cle, geste };
    setEtat({ etat: 'lit' });
    void demande().then((r) => {
      if (enAttente.current?.cle !== cle) return;
      if (r.etat === 'prise') { setEtat({ etat: 'prise', texte: r.texte }); return; }
      if (r.etat === 'seul' && r.dire) toast(JUGE_SUR_CE_POSTE);
      rejoue(cle);
    }, () => {
      if (enAttente.current?.cle !== cle) return;
      toast(JUGE_SUR_CE_POSTE);
      rejoue(cle);
    });
    return false;
  };
  /** « Poser quand même » : la main passe outre ce que la base a vu. */
  const quandMeme = () => {
    const g = enAttente.current;
    if (g) rejoue(g.cle);
  };
  /** « Choisir une autre heure », ou la place a changé : rien n'attend plus. */
  const oublie = () => {
    enAttente.current = null;
    vue.current = null;
    setEtat({ etat: 'rien' });
  };
  return { etat, peutEcrire, quandMeme, oublie };
}

/** LA PLACE PRISE À LA BASE, dite avec ses deux issues. */
export function PlacePriseALaBase({ texte, onAutre, onQuandMeme, autre = 'Choisir une autre heure', quandMeme = 'Poser quand même' }: {
  texte: string;
  onAutre: () => void;
  onQuandMeme: () => void;
  autre?: string;
  quandMeme?: string;
}) {
  return (
    <div className="trc-rdv3__raison is-bloque trc-la-base" role="alert">
      {texte}
      <span className="trc-la-base__gestes">
        <button type="button" className="mnd-btn mnd-btn--sm mnd-btn--ghost" onClick={onAutre}>{autre}</button>
        <button type="button" className="mnd-btn mnd-btn--sm mnd-btn--ghost trc-rdv3__forcer" onClick={onQuandMeme}>{quandMeme}</button>
      </span>
    </div>
  );
}
