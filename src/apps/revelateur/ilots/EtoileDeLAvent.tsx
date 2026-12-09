import { useEffect, useState, type FormEvent } from 'react';
import { COMMUN } from '../contenu';
import { client, lienWhatsApp } from '../maison';
import {
  FONCTION_DE_L_ETOILE, MOTS_DE_LA_PAGE, creneauDit, jetonDeLAdresse, lectureLue, memeCreneau,
  type CreneauDeLEtoile, type LectureDeLEtoile,
} from '../../../shared/etoile-de-l-avent-pur';

/* LA PAGE DE L'ÉTOILE — 9 décembre 2026 (/etoile/?e=<jeton>). Le bouton du
   message WhatsApp « Choisir ma livraison » mène ici. La fonction
   `etoile-de-l-avent` lit le jeton et rend son appel, son cadeau et les
   créneaux que la Maison a cochés ; la cliente écrit où la livrer dans
   Cotonou (ou coche le retrait à la Maison), joint sa position si elle veut,
   choisit un créneau, valide. La réponse s'écrit au serveur et le Trône la
   voit aussitôt. Un lien faux ou une Étoile annulée : une phrase calme et le
   WhatsApp de la Maison. La page ne montre jamais le numéro. */

const M = MOTS_DE_LA_PAGE;

async function demande(corps: Record<string, unknown>): Promise<{ data: unknown; statut?: number }> {
  const sb = await client();
  if (!sb) return { data: null };
  const { data, error } = await sb.functions.invoke(FONCTION_DE_L_ETOILE, { body: corps });
  if (!error) return { data };
  const ctx = (error as { context?: Response } | null)?.context;
  let corpsDuRefus: unknown = null;
  try { corpsDuRefus = ctx ? await ctx.clone().json() : null; } catch { corpsDuRefus = null; }
  return { data: corpsDuRefus, statut: ctx?.status };
}

export default function EtoileDeLAvent() {
  const [jeton] = useState(() => jetonDeLAdresse(typeof location === 'undefined' ? '' : location.search));
  const [lu, setLu] = useState<LectureDeLEtoile | null>(null);
  const [retrait, setRetrait] = useState(false);
  const [adresse, setAdresse] = useState('');
  const [creneau, setCreneau] = useState<CreneauDeLEtoile | null>(null);
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [positionDit, setPositionDit] = useState('');
  const [dit, setDit] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [note, setNote] = useState(false);
  const wa = lienWhatsApp(COMMUN.editeur.telephone.replace(/\D/g, ''), 'Bonjour, j’ai reçu le message de l’Étoile de la Maison MND.');

  useEffect(() => {
    if (!jeton) { setLu({ ok: false, raison: 'lien' }); return; }
    let vivant = true;
    void demande({ action: 'lire', jeton }).then(({ data, statut }) => {
      if (!vivant) return;
      const l = lectureLue(data, statut);
      setLu(l);
      if (l.ok && l.reponse) { setRetrait(l.reponse.retrait); setAdresse(l.reponse.adresse); setCreneau(l.reponse.creneau); }
    });
    return () => { vivant = false; };
  }, [jeton]);

  const joindreLaPosition = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) { setPositionDit(M.positionRefusee); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => { setPosition({ lat: p.coords.latitude, lng: p.coords.longitude }); setPositionDit(M.positionJointe); },
      () => setPositionDit(M.positionRefusee),
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    );
  };

  const valide = async (e: FormEvent) => {
    e.preventDefault();
    if (envoi || !jeton) return;
    if (!retrait && adresse.trim().length < 3) { setDit(M.adresseManque); return; }
    if (!creneau) { setDit(M.creneauManque); return; }
    setDit('');
    setEnvoi(true);
    try {
      const { data, statut } = await demande({ action: 'repondre', jeton, retrait, adresse: adresse.trim(), creneau, ...(position && !retrait ? { position } : {}) });
      const l = lectureLue(data, statut);
      if (l.ok) { setLu(l); setNote(true); } else setDit(l.raison === 'trop' ? M.trop : M.panne);
    } catch {
      setDit(M.panne);
    }
    setEnvoi(false);
  };

  if (!lu) return <p className="corps">Un instant…</p>;
  if (!lu.ok) {
    return (
      <div className="rdv-page">
        <p className="sur">{M.sur}</p>
        <p className="corps">{lu.raison === 'lien' ? M.lien : lu.raison === 'trop' ? M.trop : M.indisponible}</p>
        <p className="rangee"><a className="btn btn--plein" href={wa} target="_blank" rel="noopener">Écrire à la Maison</a></p>
      </div>
    );
  }
  if (lu.livree) {
    return (
      <div className="rdv-page">
        <p className="sur">{M.sur}</p>
        <h2>{M.titre(lu.prenom)}</h2>
        <p className="corps">{M.dejaLivree}</p>
      </div>
    );
  }
  if (note && lu.reponse) {
    const r = lu.reponse;
    return (
      <div className="rdv-page" role="status">
        <p className="sur">{M.sur}</p>
        <h2>{M.note}</h2>
        <p className="corps">{r.retrait ? `Nous vous attendons à la Maison, ${creneauDit(r.creneau)}.` : `Livraison ${creneauDit(r.creneau)}, au repère : ${r.adresse}.`}</p>
        <p className="legende">{M.changer}</p>
        <p className="rangee"><button type="button" className="btn" onClick={() => setNote(false)}>Revoir ma réponse</button></p>
      </div>
    );
  }

  return (
    <form className="rdv-page" onSubmit={(e) => { void valide(e); }} noValidate>
      <p className="sur">{M.sur}</p>
      <h2>{M.titre(lu.prenom)}</h2>
      <p className="corps">{M.cadeau} <b>{lu.cadeau}</b>.</p>
      {lu.reponse && !note && <p className="legende avertit">Vous avez déjà répondu : {lu.reponse.retrait ? `retrait à la Maison, ${creneauDit(lu.reponse.creneau)}` : `livraison ${creneauDit(lu.reponse.creneau)}, ${lu.reponse.adresse}`}. Vous pouvez changer ci-dessous.</p>}
      <div className="champ">
        <label htmlFor="etoile-adresse">{M.ou}</label>
        <textarea id="etoile-adresse" name="adresse" value={adresse} rows={3} disabled={retrait} placeholder="Quartier, rue, repère"
          onChange={(e) => { setAdresse(e.target.value.slice(0, 240)); setDit(''); }} />
        <small>{M.aide}</small>
        {!retrait && (
          <p className="rangee" style={{ marginTop: 4 }}>
            <button type="button" className="btn" onClick={joindreLaPosition}>{M.position}</button>
            {positionDit && <span className="legende">{positionDit}</span>}
          </p>
        )}
      </div>
      <div className="champ">
        <label>{M.quand}</label>
        <div role="radiogroup" aria-label={M.quand} style={{ display: 'grid', gap: 6 }}>
          {lu.creneaux.map((c) => {
            const id = `etoile-${c.jour}-${c.de.replace(':', '')}`;
            const on = !!creneau && memeCreneau(creneau, c);
            return (
              <label key={id} htmlFor={id} className="rangee" style={{ gap: 10, cursor: 'pointer' }}>
                <input type="radio" id={id} name="creneau" checked={on} onChange={() => { setCreneau(c); setDit(''); }} />
                <span>{creneauDit(c)}</span>
              </label>
            );
          })}
          {lu.creneaux.length === 0 && <small>Aucun créneau n’est encore ouvert : écrivez-nous sur WhatsApp.</small>}
        </div>
      </div>
      <label className="rangee" htmlFor="etoile-retrait" style={{ gap: 10, cursor: 'pointer', alignItems: 'flex-start' }}>
        <input type="checkbox" id="etoile-retrait" checked={retrait} onChange={(e) => { setRetrait(e.target.checked); setDit(''); }} style={{ marginTop: 4 }} />
        <span className="corps" style={{ margin: 0 }}>{M.hors}</span>
      </label>
      {dit && <p className="rdv-cherche__dit" role="alert">{dit}</p>}
      <p className="rangee"><button type="submit" className="btn btn--plein" disabled={envoi || lu.creneaux.length === 0}>{envoi ? M.enCours : M.valider}</button></p>
      <p className="legende"><a href={wa} target="_blank" rel="noopener">Une question ? Écrivez à la Maison.</a></p>
    </form>
  );
}
