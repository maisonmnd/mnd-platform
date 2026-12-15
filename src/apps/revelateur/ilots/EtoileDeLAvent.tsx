import { useEffect, useRef, useState, type FormEvent } from 'react';
import { COMMUN } from '../contenu';
import { client, lienWhatsApp } from '../maison';
import {
  FONCTION_DE_L_ETOILE, MOTS_DE_LA_PAGE, choixDit, creneauxParJour, heuresDites, jetonDeLAdresse, lectureLue, lienDeLaCarte, memeCreneau, positionManquee,
  type CreneauDeLEtoile, type LectureDeLEtoile, type PositionManquee,
} from '../../../shared/etoile-de-l-avent-pur';

/* LA PAGE DE L'ÉTOILE — 9 décembre 2026 (/etoile/?e=<jeton>). Le bouton du
   message WhatsApp « Choisir ma livraison » mène ici. La fonction
   `etoile-de-l-avent` lit le jeton et rend son appel, son cadeau et les
   créneaux que la Maison a cochés. Un lien faux ou une Étoile annulée : une
   phrase calme et le WhatsApp de la Maison. La page ne montre jamais le numéro.

   REFAITE LE 15 DÉCEMBRE 2026. Yéman, devant la première : « le bouton
   joindre ma position ne marche pas. Ensuite je n'aime pas la sélection des
   créneaux horaires. Refaire l'UI/L'UX ». Trois temps, dans l'ordre où l'on
   y pense :
     1. COMMENT LE RECEVOIR : deux grandes cartes, « Livré chez vous » ou
        « À la Maison » (la case « hors de Cotonou » en bas de page
        grisait l'adresse au-dessus, à rebours) ;
     2. OÙ (livraison seulement) : le repère, et la position, qui dit
        maintenant ce qu'elle fait (« Je cherche… », jointe avec son lien
        vers la carte, ou la vraie raison du refus, jamais « le téléphone »
        sur un ordinateur) ; un second essai sans la haute précision quand
        la première ne vient pas ;
     3. QUAND : une ligne par jour, ses heures en cases (celles de la
        réservation du site). Les créneaux étaient des boutons ronds que la
        règle des champs (`.champ input`, pleine largeur, 48 px) gonflait.
   Sous le bouton, la phrase de ce qui sera noté. */

const M = MOTS_DE_LA_PAGE;
type Position = { lat: number; lng: number };
type EtatDeLaPosition = { quoi: 'rien' } | { quoi: 'cherche' } | { quoi: 'jointe'; p: Position } | { quoi: 'manquee'; pourquoi: PositionManquee };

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

const Repere = () => (
  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
    <path d="M12 21s-6.5-6.1-6.5-11.2A6.5 6.5 0 0 1 12 3.3a6.5 6.5 0 0 1 6.5 6.5C18.5 14.9 12 21 12 21Z" /><circle cx="12" cy="9.8" r="2.3" />
  </svg>
);
const Coche = () => (
  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);

export default function EtoileDeLAvent() {
  const [jeton] = useState(() => jetonDeLAdresse(typeof location === 'undefined' ? '' : location.search));
  const [lu, setLu] = useState<LectureDeLEtoile | null>(null);
  const [retrait, setRetrait] = useState(false);
  const [adresse, setAdresse] = useState('');
  const [creneau, setCreneau] = useState<CreneauDeLEtoile | null>(null);
  const [position, setPosition] = useState<EtatDeLaPosition>({ quoi: 'rien' });
  const [dit, setDit] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [note, setNote] = useState(false);
  const vivant = useRef(true);
  const wa = lienWhatsApp(COMMUN.editeur.telephone.replace(/\D/g, ''), 'Bonjour, j’ai reçu le message de l’Étoile de la Maison MND.');

  // Rallumé à chaque montage : React monte deux fois en développement, et un garde resté éteint figeait la page sur « Un instant… ».
  useEffect(() => { vivant.current = true; return () => { vivant.current = false; }; }, []);
  useEffect(() => {
    if (!jeton) { setLu({ ok: false, raison: 'lien' }); return; }
    void demande({ action: 'lire', jeton }).then(({ data, statut }) => {
      if (!vivant.current) return;
      const l = lectureLue(data, statut);
      setLu(l);
      if (l.ok && l.reponse) {
        setRetrait(l.reponse.retrait);
        setAdresse(l.reponse.adresse);
        setCreneau(l.reponse.creneau);
        if (l.reponse.position) setPosition({ quoi: 'jointe', p: l.reponse.position });
      }
    });
  }, [jeton]);

  const joindreLaPosition = () => {
    const geo = typeof navigator !== 'undefined' ? navigator.geolocation : undefined;
    if (!geo || (typeof window !== 'undefined' && window.isSecureContext === false)) { setPosition({ quoi: 'manquee', pourquoi: 'absente' }); return; }
    setPosition({ quoi: 'cherche' });
    const essai = (haute: boolean) => geo.getCurrentPosition(
      (p) => { if (vivant.current) setPosition({ quoi: 'jointe', p: { lat: p.coords.latitude, lng: p.coords.longitude } }); },
      (e) => {
        if (!vivant.current) return;
        // Un refus est un refus ; une position introuvable ou lente se retente une fois, sans la haute précision.
        if (haute && e.code !== 1) { essai(false); return; }
        setPosition({ quoi: 'manquee', pourquoi: positionManquee(e.code) });
      },
      haute ? { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 } : { enableHighAccuracy: false, timeout: 20_000, maximumAge: 600_000 },
    );
    essai(true);
  };

  const valide = async (e: FormEvent) => {
    e.preventDefault();
    if (envoi || !jeton) return;
    if (!retrait && adresse.trim().length < 3) { setDit(M.adresseManque); return; }
    if (!creneau) { setDit(M.creneauManque); return; }
    setDit('');
    setEnvoi(true);
    try {
      const p = position.quoi === 'jointe' && !retrait ? position.p : null;
      const { data, statut } = await demande({ action: 'repondre', jeton, retrait, adresse: retrait ? '' : adresse.trim(), creneau, ...(p ? { position: p } : {}) });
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
      <div className="rdv-page etoile" role="status">
        <p className="sur">{M.sur}</p>
        <span className="rdv-page__coche" aria-hidden="true"><Coche /></span>
        <h2>{M.note}</h2>
        <p className="corps">{choixDit(r.retrait, r.creneau)}{!r.retrait && r.adresse ? ` Au repère : ${r.adresse}.` : ''}</p>
        <p className="legende">{M.changer}</p>
        <p className="rangee"><button type="button" className="btn" onClick={() => setNote(false)}>Revoir ma réponse</button></p>
      </div>
    );
  }

  const jours = creneauxParJour(lu.creneaux);
  const nQuand = retrait ? 2 : 3;
  return (
    <form className="rdv-page etoile" onSubmit={(e) => { void valide(e); }} noValidate>
      <p className="sur">{M.sur}</p>
      <h2>{M.titre(lu.prenom)}</h2>
      <p className="etoile-cadeau"><span>{M.cadeau}</span> <b>{lu.cadeau}</b></p>
      {lu.reponse && <p className="legende avertit">Vous avez déjà répondu : {choixDit(lu.reponse.retrait, lu.reponse.creneau).replace(/\.$/, '')}. Vous pouvez changer ci-dessous.</p>}

      <section className="etoile-temps" aria-labelledby="etoile-comment">
        <h3 id="etoile-comment" className="etoile-temps__titre"><span className="etoile-temps__n">1</span>{M.comment}</h3>
        <div className="etoile-choix" role="group" aria-labelledby="etoile-comment">
          {([[false, M.livre, M.livreAide], [true, M.retrait, M.retraitAide]] as const).map(([r, titre, aide]) => (
            <button key={titre} type="button" className={`etoile-carte${retrait === r ? ' est-choisie' : ''}`} aria-pressed={retrait === r}
              onClick={() => { setRetrait(r); setDit(''); }}>
              <span className="etoile-carte__titre">{titre}</span>
              <span className="etoile-carte__aide">{aide}</span>
            </button>
          ))}
        </div>
      </section>

      {!retrait && (
        <section className="etoile-temps" aria-labelledby="etoile-ou">
          <h3 id="etoile-ou" className="etoile-temps__titre"><span className="etoile-temps__n">2</span>{M.ou}</h3>
          <div className="champ">
            <textarea id="etoile-adresse" name="adresse" aria-labelledby="etoile-ou" aria-describedby="etoile-aide" value={adresse} rows={3} placeholder="Quartier, rue, repère"
              onChange={(e) => { setAdresse(e.target.value.slice(0, 240)); setDit(''); }} />
            <small id="etoile-aide">{M.aide}</small>
          </div>
          <div className="etoile-position" aria-live="polite">
            {position.quoi === 'jointe' ? (
              <p className="etoile-position__ok">
                <span className="etoile-position__puce"><Coche /> {M.positionJointe}</span>
                <a href={lienDeLaCarte(position.p)} target="_blank" rel="noopener">{M.positionVoir}</a>
                <button type="button" className="etoile-lien" onClick={() => setPosition({ quoi: 'rien' })}>{M.positionRetirer}</button>
              </p>
            ) : (
              <>
                <button type="button" className="btn etoile-position__bouton" onClick={joindreLaPosition} disabled={position.quoi === 'cherche'}>
                  <Repere /> {position.quoi === 'cherche' ? M.positionCherche : M.position}
                </button>
                {position.quoi === 'manquee'
                  ? <small className="etoile-position__dit">{M.positionManquee[position.pourquoi]}</small>
                  : position.quoi === 'cherche' ? <small>{M.positionAutoriser}</small> : <small>{M.positionFacultative}</small>}
              </>
            )}
          </div>
        </section>
      )}

      <section className="etoile-temps" aria-labelledby="etoile-quand">
        <h3 id="etoile-quand" className="etoile-temps__titre"><span className="etoile-temps__n">{nQuand}</span>{M.quand}</h3>
        <p className="legende">{retrait ? M.quandAideRetrait : M.quandAide}</p>
        {jours.length === 0 && <small>Aucun créneau n’est encore ouvert : écrivez-nous sur WhatsApp.</small>}
        <div className="etoile-jours">
          {jours.map((j) => (
            <div key={j.jour} className="etoile-jour" role="group" aria-label={j.dit}>
              <span className="etoile-jour__dit">{j.dit}</span>
              <span className="etoile-jour__heures">
                {j.creneaux.map((c) => {
                  const on = !!creneau && memeCreneau(creneau, c);
                  return (
                    <button key={c.de} type="button" className={`heure${on ? ' est-choisie' : ''}`} aria-pressed={on}
                      aria-label={`${j.dit}, ${heuresDites(c)}`} onClick={() => { setCreneau(c); setDit(''); }}>
                      {heuresDites(c)}
                    </button>
                  );
                })}
              </span>
            </div>
          ))}
        </div>
      </section>

      {dit && <p className="rdv-cherche__dit" role="alert">{dit}</p>}
      <div className="etoile-valide">
        {creneau && <p className="etoile-valide__recap">{choixDit(retrait, creneau)}</p>}
        <button type="submit" className="btn btn--plein" disabled={envoi || lu.creneaux.length === 0}>{envoi ? M.enCours : retrait ? M.validerRetrait : M.valider}</button>
      </div>
      <p className="legende"><a href={wa} target="_blank" rel="noopener">Une question ? Écrivez à la Maison.</a></p>
    </form>
  );
}
