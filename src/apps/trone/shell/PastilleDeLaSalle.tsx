/* ══ LA PASTILLE DE LA SALLE D'ATTENTE — 2 octobre 2026 ══════════════════
   « Besoin de voir immédiatement les nouveaux messages qui sont prêts à
   partir » (Yéman). Elle vit dans la barre du Trône, sur tous les écrans :
   dès qu'un message entre dans la salle, elle s'allume, dit combien attendent
   et dans combien de minutes part le premier, et sonne une fois, doucement.
   Un clic mène à la salle (Conversations, les envois).

   ELLE NE SONNE QUE POUR CE QUI ENTRE. Les messages déjà en salle quand on
   ouvre le Trône ne sonnent pas : on ne fait pas sursauter un poste qui vient
   de s'allumer. Et le navigateur refuse tout son avant un premier geste ;
   `sonne()` se tait alors d'elle-même, la pastille, elle, s'affiche toujours.

   LA PASTILLE DEVIENT UNE LIGNE D'AUJOURD'HUI — 1er décembre 2026 (« La
   prochaine action », choix C03 : l'en-tête garde quatre éléments). Le
   veilleur reste monté dans la coquille, muet : il sonne toujours pour ce
   qui entre et recolle les confirmations déplacées ; son mot (`motDeLaSalle`,
   aujourdhui-pur) est dit par la ligne « La salle des envois ». */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBranch } from '../../../shared/branches';
import { sonne } from '../../../shared/sonnette';
import { EN_ATTENTE, RETENU, resumeDeLaSalle } from '../../../shared/salle-des-envois';
import { useEnvois } from '../routes/equipe/data';
import { programmeDansLaSalle } from '../../../shared/envois-programmes-pur';
import { useRecolleLesEnvois } from '../routes/clients/SalleDesEnvois';
import { motDeLaSalle } from '../../../shared/aujourdhui-pur';

type EnvoiLuDeLaSalle = { id: string; branchId?: string; statut?: string; partA?: string } & Record<string, unknown>;

/** CE QUI EST EN SALLE pour la branche : en attente ou retenu ; un envoi
    programmé ne compte que dans l'heure qui vient (13 novembre 2026). */
export function envoisEnSalle<E extends EnvoiLuDeLaSalle>(envois: readonly (E | null | undefined)[], branchId: string, maintenant: number): E[] {
  return envois.filter((e): e is E => !!e && (!e.branchId || e.branchId === branchId) && (e.statut === EN_ATTENTE || e.statut === RETENU)
    && programmeDansLaSalle(e as never, maintenant));
}

export function PastilleDeLaSalle({ muette = false }: { muette?: boolean } = {}) {
  /* Une confirmation en salle suit son rendez-vous déplacé (23 octobre 2026). */
  useRecolleLesEnvois();
  const navigate = useNavigate();
  const { branch } = useBranch();
  const [envois] = useEnvois();
  /* Le compte à rebours avance sans qu'aucun magasin ne bouge. */
  const [, bat] = useState(0);

  const enSalle = useMemo(
    () => envoisEnSalle(envois as unknown as EnvoiLuDeLaSalle[], branch.id, Date.now()),
    [envois, branch.id],
  );
  const cleDesAttentes = enSalle.filter((e) => e.statut === EN_ATTENTE).map((e) => e.id).sort().join('|');

  useEffect(() => {
    if (muette || enSalle.length === 0) return undefined;
    const t = window.setInterval(() => bat((n) => n + 1), 20_000);
    return () => window.clearInterval(t);
  }, [enSalle.length, muette]);

  /* LE SON, pour ce qui ENTRE seulement. */
  const dejaVus = useRef<Set<string> | null>(null);
  useEffect(() => {
    const ids = new Set(cleDesAttentes ? cleDesAttentes.split('|') : []);
    const avant = dejaVus.current;
    dejaVus.current = ids;
    if (avant === null) return;
    for (const id of ids) {
      if (!avant.has(id)) { sonne(); break; }
    }
  }, [cleDesAttentes]);

  if (muette || enSalle.length === 0) return null;
  const r = resumeDeLaSalle(enSalle as never, Date.now());
  const mot = motDeLaSalle(r);

  return (
    <button
      type="button"
      className={`tr-top__salle${r.attente === 0 ? ' tr-top__salle--tenus' : ''}`}
      onClick={() => navigate('/conversations?envois=1')}
      title="Ouvrir la salle d’attente des envois : retenir, relâcher, envoyer maintenant."
    >
      {mot}
    </button>
  );
}
