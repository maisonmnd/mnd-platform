import { useState, type ChangeEvent } from 'react';
import { toast } from '../../../../ds/components';
import { useStaff } from '../../../../shared/auth';
import { momentDuSalon } from '../../../../shared/calendrier';
import type { Appointment } from '../../../../shared/agenda';
import { apercuLocal, prendsLaPhoto, useAlbum, useFileDeLAlbum } from '../../../../shared/album-de-la-tete';
import { MOMENTS, MOMENT_DIT, idDeLaPaire, type MomentDeLaPhoto } from '../../../../shared/album-de-la-tete-pur';
import './album.css';

/* ══ LES PHOTOS DE LA SÉANCE, EN LA TERMINANT — 3 décembre 2026 (audit B13) ══

   « Deux photos prises en terminant la séance » (proposition validée). Dès
   que la séance du jour est terminée (« Terminer la séance » au menu, ou
   « Honoré » d'un toucher), sa ligne du Carnet propose « Photo avant » et
   « Photo après » : un toucher chacune. L'avant se choisit dans la galerie
   (prise au début de la séance) ou se prend ; l'après ouvre l'appareil.

   RIEN N'ATTEND LA PHOTO. Le rendez-vous est déjà honoré, la facture déjà
   partie ; la photo se réduit sur le poste, se range dans la file, et part
   quand le réseau est là (shared/album-de-la-tete). Sans fiche, rien ne
   s'affiche : la photo n'aurait nulle part où vivre. */

export function PhotosDeLaSeance({ rdv }: { rdv: Appointment }) {
  /* La garde d'abord, sans aucun abonnement : le Carnet monte ce composant
     sur chacune de ses lignes, et seule la séance du jour terminée s'en sert. */
  if (!rdv.clientId || rdv.status !== 'honoré' || rdv.date !== momentDuSalon().jour) return null;
  return <LesDeuxPhotos rdv={rdv} />;
}

function LesDeuxPhotos({ rdv }: { rdv: Appointment }) {
  const album = useAlbum();
  const file = useFileDeLAlbum();
  const staff = useStaff();
  const [occupe, setOccupe] = useState<MomentDeLaPhoto | null>(null);

  const paire = album.find((p) => p.id === idDeLaPaire(rdv.id));
  const prends = async (moment: MomentDeLaPhoto, e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setOccupe(moment);
    const r = await prendsLaPhoto({
      rdv: { id: rdv.id, branchId: rdv.branchId, clientId: rdv.clientId, date: rdv.date },
      moment, fichier: f, par: staff?.name?.split(' ')[0] || undefined,
    });
    setOccupe(null);
    if (!r.ok) { toast(`La photo ${moment === 'avant' ? 'avant' : 'après'} n’est pas gardée : ${r.pourquoi}`, 6000); return; }
    toast(r.ou === 'seance'
      ? 'Photo gardée sur cet onglet seulement : gardez-le ouvert jusqu’à son envoi.'
      : 'Photo gardée. Elle part dès que le réseau le permet ; elle ne sort du Trône qu’avec son droit à l’image signé.', 5000);
  };

  return (
    <span className="trc-rdv__vite trc-album-prises" onClick={(e) => e.stopPropagation()}>
      {MOMENTS.map((m) => {
        const enFile = file.some((x) => x.rdvId === rdv.id && x.moment === m);
        const prise = !!paire?.[m];
        const apercu = apercuLocal(rdv.id, m);
        const etat = occupe === m ? 'se réduit…' : enFile ? 'attend le réseau' : prise ? 'prise' : '';
        return (
          <label key={m} className={`trc-album-prise${prise || enFile ? ' est-prise' : ''}`}
            title={prise ? `Reprendre la photo ${m === 'avant' ? 'avant' : 'après'}` : `Photo ${m === 'avant' ? 'avant' : 'après'} la séance`}>
            <input
              type="file"
              accept="image/*"
              {...(m === 'apres' ? { capture: 'environment' as const } : {})}
              disabled={occupe !== null}
              onChange={(e) => { void prends(m, e); }}
            />
            {apercu ? <img src={apercu} alt="" /> : null}
            <span>Photo {MOMENT_DIT[m].toLowerCase()}{etat ? ` · ${etat}` : ''}</span>
          </label>
        );
      })}
    </span>
  );
}
