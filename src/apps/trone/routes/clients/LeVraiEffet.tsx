import { useEffect, useMemo, useState } from 'react';
import { useBranch } from '../../../../shared/branches';
import { supabase } from '../../../../shared/supabase';
import { fmtMoney } from '../../../../shared/currency';
import { jourAn } from '../../../../shared/calendrier';
import { useInvoices } from '../../../../shared/finance';
import { useLesDixDuLundi } from '../../../../shared/les-dix-du-lundi';
import { documentDuLundiLu, encaisseDesRdvs } from '../../../../shared/les-dix-du-lundi-pur';
import { CLE_DU_TEMOIN, PART_DU_TEMOIN, documentDuTemoinLu } from '../../../../shared/groupe-temoin-pur';
import {
  FENETRES_POUR_CONCLURE, FENETRE_DE_PERLE_JOURS, FENETRE_DES_DIX_JOURS, vraiEffetDePerle, vraiEffetDesDix,
  type EnvoiDeLaMesure, type GroupeMesure, type RdvDeLaMesure, type VraiEffet,
} from '../../../../shared/le-vrai-effet-pur';
import type { Appointment } from '../../../../shared/agenda';
import type { Client } from '../../../../shared/clients';
import './le-vrai-effet.css';

/* ══ LE VRAI EFFET DES RELANCES, À L'ÉCRAN — 3 décembre 2026 (audit B12) ══
   Dans « Ce que ça rapporte » (Perle › Résultats), la direction seule ;
   aucune rubrique de plus à la barre. Deux mesures côte à côte, chacune avec
   ses deux barres faites main : Perle (le jour où la relance serait partie,
   quatorze jours) et Les dix du lundi (le lundi de la liste, soixante
   jours). Tout le calcul vit dans `shared/le-vrai-effet-pur` ; ici, la
   lecture et le dessin. Le document `mnd_groupe_temoin` se lit directement,
   sans magasin, comme les compteurs de la page. Aucun nom à l'écran. */

const pct = (x: number | null): string => (x === null ? '·' : `${Math.round(x * 100)} %`);
const LARGEUR = 320;
const GAUCHE = 86;

/** Les deux barres : le taux de retour de chaque groupe, sur des fenêtres closes. */
function DeuxBarres({ v, titre }: { v: VraiEffet; titre: string }) {
  const plein = LARGEUR - GAUCHE - 92;
  const w = (g: GroupeMesure) => (g.taux === null ? 0 : Math.max(2, Math.round(plein * g.taux)));
  const ligne = (g: GroupeMesure, y: number, nom: string, classe: string) => (
    <g>
      <text className="tve-svg__l" x={GAUCHE - 8} y={y + 12} textAnchor="end">{nom}</text>
      <rect className="tve-svg__fond" x={GAUCHE} y={y} width={plein} height={16} rx={2} />
      <rect className={classe} x={GAUCHE} y={y} width={w(g)} height={16} rx={2} />
      <text className="tve-svg__n" x={GAUCHE + plein + 6} y={y + 12}>{g.taux === null ? 'à venir' : `${pct(g.taux)} · ${g.revenues}/${g.closes}`}</text>
    </g>
  );
  return (
    <svg viewBox={`0 0 ${LARGEUR} 60`} className="tve-svg" role="img"
      aria-label={`${titre} : relancées ${pct(v.relancees.taux)} revenues, témoin ${pct(v.temoin.taux)}`}>
      {ligne(v.relancees, 4, 'Relancées', 'tve-svg__indigo')}
      {ligne(v.temoin, 34, 'Témoin', 'tve-svg__temoin')}
    </svg>
  );
}

function LaMesure({ titre, fenetre, v, currency, recuesDit }: { titre: string; fenetre: string; v: VraiEffet; currency: string; recuesDit: string }) {
  const r = v.relancees;
  const t = v.temoin;
  return (
    <div className="tve__mesure">
      <h4 className="trc-am__sous">{titre} <span>{fenetre}</span></h4>
      <DeuxBarres v={v} titre={titre} />
      <p className={`tve__verdict${v.etat === 'net-positif' ? ' est-net' : v.etat === 'net-negatif' ? ' est-contre' : ''}`}>{v.dit}</p>
      <ul className="trc-am__puces tve__puces">
        <li><span className="trc-am__cle">Relancées</span> <span>{`${r.dues} fois dues · ${r.closes} closes · ${r.enCours} en cours · ${r.recues} ${recuesDit}`}</span></li>
        <li><span className="trc-am__cle">Témoin</span> <span>{`${t.dues} fois dues · ${t.closes} closes · ${t.enCours} en cours`}</span></li>
        <li>
          <span className="trc-am__cle">Réglé par cliente</span>
          <span>{`relancées ${r.francsParCliente === null ? '·' : fmtMoney(r.francsParCliente, currency)} · témoin ${t.francsParCliente === null ? '·' : fmtMoney(t.francsParCliente, currency)}`}</span>
        </li>
        {v.ecart && (
          <li>
            <span className="trc-am__cle">Écart réglé, à titre indicatif</span>
            <span>{`${fmtMoney(v.ecart.francsParCliente, currency)} par cliente relancée${v.ecart.francsBas !== null && v.ecart.francsHaut !== null ? `, entre ${fmtMoney(v.ecart.francsBas, currency)} et ${fmtMoney(v.ecart.francsHaut, currency)}` : ''}`}</span>
          </li>
        )}
        {t.recues > 0 && (
          <li className="trc-am__alarme"><span className="trc-am__cle">Témoin relancé quand même</span> <span>{`${t.recues} : un poste encore sur l’ancien Trône, à recharger`}</span></li>
        )}
      </ul>
    </div>
  );
}

export function LeVraiEffet({ appts, clients, envois, aujourdhui }: {
  appts: readonly Appointment[];
  clients: readonly Client[];
  envois: readonly EnvoiDeLaMesure[];
  /** AAAA-MM-JJ, au jour du salon. */
  aujourdhui: string;
}) {
  const { branch, currency } = useBranch();
  const [pieces] = useInvoices();
  const [brutDesDix] = useLesDixDuLundi();
  /* Le document du témoin, lu directement (le serveur l'écrit une fois par jour). */
  const [brut, setBrut] = useState<unknown>(undefined);
  useEffect(() => {
    const sb = supabase;
    if (!sb) { setBrut(null); return undefined; }
    let vivant = true;
    void sb.from('documents').select('data').eq('key', CLE_DU_TEMOIN).maybeSingle().then(({ data, error }) => {
      if (vivant) setBrut(error ? null : (data?.data ?? null));
    });
    return () => { vivant = false; };
  }, []);

  const exclues = useMemo(() => new Set(clients.filter((c) => c.essai === true).map((c) => c.id)), [clients]);
  const rdvs = useMemo<RdvDeLaMesure[]>(() => {
    const regle = encaisseDesRdvs(appts, pieces);
    return appts.map((a) => ({ id: a.id, clientId: a.clientId, date: a.date, status: a.status, creeLe: a.creeLe, regleXof: regle.get(a.id) ?? 0 }));
  }, [appts, pieces]);
  const doc = useMemo(() => documentDuTemoinLu(brut), [brut]);
  const perle = useMemo(() => vraiEffetDePerle({ doc, branchId: branch.id, rdvs, envois, aujourdhui, exclues }), [doc, branch.id, rdvs, envois, aujourdhui, exclues]);
  const listes = useMemo(() => Object.values(documentDuLundiLu(brutDesDix).listes), [brutDesDix]);
  const dix = useMemo(() => vraiEffetDesDix({ listes, branchId: branch.id, rdvs, aujourdhui, exclues }), [listes, branch.id, rdvs, aujourdhui, exclues]);

  return (
    <section className="trc-ger__carte tve" aria-label="Le vrai effet des relances">
      <div className="trc-ger__haut">
        <h3>Le vrai effet des relances <span>{`une cliente sur ${PART_DU_TEMOIN} sans relance : le groupe témoin`}</span></h3>
        <span className="trc-am__resume">
          {brut === undefined ? 'en lecture…'
            : perle.depuis ? `depuis le ${jourAn(perle.depuis)} · ${perle.joursNotes} jour${perle.joursNotes > 1 ? 's' : ''} de passage noté${perle.joursNotes > 1 ? 's' : ''} · ${dix.listes} liste${dix.listes > 1 ? 's' : ''} des dix`
              : 'commence au premier passage de Perle après la mise en ligne'}
        </span>
      </div>
      <div className="tve__deux">
        <LaMesure titre="Le jour où Perle relance" fenetre={`rendez-vous pris sous ${FENETRE_DE_PERLE_JOURS} jours, honoré`} v={perle} currency={currency} recuesDit="ont reçu le message" />
        <LaMesure titre="Les dix du lundi" fenetre={`rendez-vous dans les ${FENETRE_DES_DIX_JOURS} jours, honoré`} v={dix} currency={currency} recuesDit="contactées" />
      </div>
      <p className="trc-ger__doux">
        {`Une cliente sur ${PART_DU_TEMOIN}, toujours la même, ne reçoit aucune relance ; ses rappels et ses autres messages partent comme avant. Le jour dû se note chaque matin pour les deux groupes ; une relancée compte même si son message n’est pas parti. Rien ne se conclut avant ${FENETRES_POUR_CONCLURE} clientes témoin aux fenêtres closes, ni sans un écart net à 95 %.`}
      </p>
    </section>
  );
}
