import { useEffect, useMemo, useState } from 'react';
import { toast } from '../../../../ds/components';
import { useStaff } from '../../../../shared/auth';
import { momentDuSalon } from '../../../../shared/calendrier';
import { appointmentsStore } from '../../../../shared/agenda';
import { useServices } from '../../../../shared/catalog';
import { useClients, type Client } from '../../../../shared/clients';
import { useStore } from '../../../../shared/store';
import { nomDuSoinDit } from '../../../../shared/en-clair-pur';
import { estDeLaDirection } from '../../../../shared/effacement-de-la-direction-pur';
import { jourEnClair } from '../../../../shared/ia-faits-pur';
import { adressesDe, choisisPourLeSite, retireDuSite, retireLaPhoto, useAlbum, useFileDeLAlbum } from '../../../../shared/album-de-la-tete';
import {
  MOMENTS, MOMENT_DIT, aLAtelier, ditLaGarde, ditLaPlace, droitDeLaFiche, gardeDeLaPaire, legendeDuSite, peutEtreChoisiePourLeSite,
  surLeSite, USAGE_DE_L_ATELIER, type PaireDeLAlbum,
} from '../../../../shared/album-de-la-tete-pur';
import './album.css';

/* ══ L'ALBUM DE LA TÊTE — 3 décembre 2026 (audit B13) ══════════════════════

   Trois lectures du même album, chacune avec ses yeux :
     · LA FICHE ET LA CONSULTATION (l'équipe) : toutes les paires de la tête,
       ce qu'elles peuvent devenir, combien de temps elles se gardent. La
       direction seule choisit une paire pour le site ;
     · L'ATELIER DES CONTENUS (les fondateurs) : SEULEMENT les paires dont le
       droit « réseaux » vaut aujourd'hui, sans prénom ni fiche ;
     · le site lit en direct, par la base (revelateur/album-du-site.ts).

   Les photos se voient par des adresses de dix minutes ; la fiche ne porte
   rien de l'album. La photo ronde de la fiche (shared/photo) reste où elle
   est. */

function useAdresses(chemins: string[]): Map<string, string> {
  const cle = chemins.slice().sort().join('|');
  const [m, setM] = useState<Map<string, string>>(() => new Map());
  useEffect(() => {
    let vivant = true;
    if (!cle) { setM(new Map()); return; }
    void adressesDe(cle.split('|')).then((x) => { if (vivant) setM(x); });
    return () => { vivant = false; };
  }, [cle]);
  return m;
}

/** La légende du site : les gestes du rendez-vous et leur durée, depuis le
    catalogue du jour. Jamais un prénom. */
function useLegende(): (p: PaireDeLAlbum) => { geste: string; detail: string } {
  const [rdvs] = useStore(appointmentsStore);
  const [services] = useServices();
  return (p) => {
    const rdv = (rdvs ?? []).find((a) => a.id === p.rdvId);
    const soins = (rdv?.serviceIds ?? []).map((id) => services.find((s) => s.id === id)).filter(Boolean)
      .map((s) => ({ nom: nomDuSoinDit(s), minutes: s!.durationMin }));
    return legendeDuSite(soins);
  };
}

function Vignette({ url, titre }: { url?: string; titre: string }) {
  return url
    ? <a className="trc-album-vignette" href={url} target="_blank" rel="noopener noreferrer" title={`Ouvrir la photo ${titre.toLowerCase()} (adresse valable dix minutes)`}><img src={url} alt={titre} loading="lazy" /></a>
    : <span className="trc-album-vignette est-vide">{titre}</span>;
}

/* ── LA FICHE, LA CONSULTATION ─────────────────────────────────────────── */
export function AlbumDeLaTete({ client }: { client: Client }) {
  const album = useAlbum();
  const file = useFileDeLAlbum();
  const staff = useStaff();
  const direction = estDeLaDirection(staff?.role);
  const legende = useLegende();
  const jour = momentDuSalon().jour;
  const [tout, setTout] = useState(false);
  const paires = useMemo(() => album.filter((p) => p.clientId === client.id).sort((a, b) => b.jour.localeCompare(a.jour)), [album, client.id]);
  const enFile = file.filter((e) => e.clientId === client.id).length;
  const vues = tout ? paires : paires.slice(0, 3);
  const adresses = useAdresses(vues.flatMap((p) => [p.avant?.chemin, p.apres?.chemin].filter((c): c is string => !!c)));

  return (
    <div className="trc-album">
      <span className="trc-microlabel">L’album de la tête · avant, après</span>
      {!paires.length && !enFile && (
        <div className="trc-sub">Aucune photo de séance. Elles se prennent en terminant la séance, sur la ligne du rendez-vous au Carnet.</div>
      )}
      {enFile > 0 && <div className="trc-sub">{enFile === 1 ? 'Une photo attend' : `${enFile} photos attendent`} le réseau sur ce poste.</div>}
      {vues.map((p) => {
        const site = surLeSite(p, client, jour);
        const choisissable = peutEtreChoisiePourLeSite(p, client, jour);
        return (
          <div key={p.id} className="trc-album-paire">
            <div className="trc-album-paire__photos">
              {MOMENTS.map((m) => <Vignette key={m} url={p[m] ? adresses.get(p[m]!.chemin) : undefined} titre={MOMENT_DIT[m]} />)}
            </div>
            <div className="trc-album-paire__dit">
              <b>{jourEnClair(p.jour)}</b>
              <span>{ditLaPlace(p, client, jour)}</span>
              <span>{ditLaGarde(gardeDeLaPaire(p, client, jour))}</span>
              <span className="trc-album-paire__gestes">
                {MOMENTS.filter((m) => p[m]).map((m) => (
                  <button key={m} type="button" className="trc-rowact"
                    title="Retirer cette photo du Trône et du compartiment. Elle ne se retrouve pas."
                    onClick={() => { void retireLaPhoto(p, m).then(() => toast(`Photo ${MOMENT_DIT[m].toLowerCase()} retirée.`)); }}>
                    Retirer {MOMENT_DIT[m].toLowerCase()}
                  </button>
                ))}
                {direction && site.oui && (
                  <button type="button" className="trc-rowact" onClick={() => { retireDuSite(p); toast('La paire quitte le site : la page ne la montre plus.'); }}>Retirer du site</button>
                )}
                {direction && !site.oui && choisissable && (
                  <button type="button" className="trc-rowact trc-rowact--rdv"
                    title="Montrer cette paire sur le site de la Maison, avec le geste et la durée, jamais le prénom."
                    onClick={() => { choisisPourLeSite(p, legende(p), staff?.name?.split(' ')[0]); toast('La paire paraît sur le site, tant que son droit à l’image vaut.'); }}>
                    Montrer sur le site
                  </button>
                )}
              </span>
            </div>
          </div>
        );
      })}
      {paires.length > 3 && (
        <button type="button" className="trc-rowact" onClick={() => setTout(!tout)}>{tout ? 'Les trois dernières' : `Toutes les séances (${paires.length})`}</button>
      )}
    </div>
  );
}

/* ── L'ATELIER DES CONTENUS ────────────────────────────────────────────── */
export function AlbumDeLAtelier() {
  const album = useAlbum();
  const [clients] = useClients();
  const legende = useLegende();
  const jour = momentDuSalon().jour;
  const fiches = useMemo(() => new Map((clients ?? []).map((c) => [c.id, c])), [clients]);
  const permises = useMemo(() => album
    .filter((p) => fiches.has(p.clientId) && aLAtelier(p, fiches.get(p.clientId), jour).oui)
    .sort((a, b) => b.jour.localeCompare(a.jour)), [album, fiches, jour]);
  const adresses = useAdresses(permises.flatMap((p) => [p.avant?.chemin, p.apres?.chemin].filter((c): c is string => !!c)));
  return (
    <section className="at-section">
      <p className="at-note">
        Les avant / après dont la cliente a signé l’usage « Les réseaux », et seulement tant qu’il vaut :
        un retrait ou un terme échu les fait sortir d’ici à l’instant. Ni prénom, ni fiche : le contrat
        interdit de publier un nom à côté d’une image sans un accord séparé.
      </p>
      {!permises.length && <p className="at-vide">Aucune paire n’est permise sur les réseaux pour l’instant.</p>}
      <div className="trc-album-atelier">
        {permises.map((p) => {
          const d = droitDeLaFiche(fiches.get(p.clientId), USAGE_DE_L_ATELIER, jour);
          const l = legende(p);
          return (
            <div key={p.id} className="trc-album-paire">
              <div className="trc-album-paire__photos">
                {MOMENTS.map((m) => <Vignette key={m} url={p[m] ? adresses.get(p[m]!.chemin) : undefined} titre={MOMENT_DIT[m]} />)}
              </div>
              <div className="trc-album-paire__dit">
                <b>{l.geste}</b>
                <span>{l.detail} · {jourEnClair(p.jour)}</span>
                <span>Les réseaux, accordés jusqu’au {jourEnClair(d.jusquAu ?? '')}.</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
