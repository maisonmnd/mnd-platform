import { useCallback, useEffect, useMemo, useState } from 'react';
import { asset } from '../../shared/asset';
import { TexteFon } from '../../ds/fon';
import { SCEAU_CUIVRE, MOYENS_DU_SCEAU, type MoyenDuSceau } from '../../shared/le-sceau-pur';
import { Sceau } from '../../ds/sceau';
import { abandonneLePaiementKkiapay, estUneFenetreFermee, payWithKkiapay } from '../../shared/kkiapay-widget';
import {
  accepteLeDevis, confirmeLaPlace, ditLArgentRecu, ditLeRefus, ditLeRefusDuPaiement, lisLeDevis, paieLAcompte, regleraALAccueil, valideLeDevis,
  type PageDuDevis,
} from '../../shared/devis-en-direct-serveur';
import { SaPropreDate, heureDite } from './SaPropreDate';

/* ══ LE DEVIS EN DIRECT — la page de la cliente · 22 novembre 2026 ══════
   Maquette FCTFNSr748gq1ecEHxhDMj, lot 1. Ouverte depuis le bouton de son
   message (`payer.html?tg=d-<jeton>` → `devis.html?d=<jeton>`).
   Elle choisit UN modèle et ses options, valide, accepte, prend sa place.
   Trois boutons, à ses mots, un par page — et la page ne décide d'aucun
   montant : le total qu'elle voit bouger est la somme des prix que la
   Maison a envoyés, et c'est la fonction qui recalcule la pièce au
   « Valider » (passation mnd-passation-sceau-et-devis). */

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const DEVISE = 'mi nyɔ́ ɖɛkpɛ, votre beauté est déjà là';

const francs = (x: number): string => `${Math.round(x).toLocaleString('fr-FR').replace(/ | /g, ' ')} F`;
const minutesDites = (t: number): string => {
  const m = Math.max(0, Math.round(t));
  const h = Math.floor(m / 60); const r = m % 60;
  if (!h) return r ? `${r} min` : '';
  return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`;
};
/** « samedi 19 décembre 2026 » — toujours l'année, comme la Maison l'écrit. */
function jourDit(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const j = Number(m[3]) === 1 ? '1er' : String(Number(m[3]));
  return `${JOURS[d.getDay()]} ${j} ${MOIS[Number(m[2]) - 1]} ${m[1]}`;
}
const courtDit = (iso: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return `${JOURS[d.getDay()].slice(0, 3)}. ${Number(m[3]) === 1 ? '1er' : Number(m[3])}`;
};

export default function App() {
  const jeton = (new URLSearchParams(window.location.search).get('d') ?? '').trim();
  const [page, setPage] = useState<PageDuDevis | null>(null);
  const [erreur, setErreur] = useState('');
  const [occupe, setOccupe] = useState(false);
  /* Ses choix, à l'écran, avant le « Valider ». */
  const [modele, setModele] = useState('');
  const [options, setOptions] = useState<string[]>([]);
  const [jour, setJour] = useState('');
  const [heure, setHeure] = useState('');
  /* Elle choisit sa propre date, hors des places proposées (3 décembre 2026). */
  const [libre, setLibre] = useState(false);
  /* L'ACOMPTE (23 novembre 2026) : le moyen choisi et l'attente de KkiaPay. */
  const [moyen, setMoyen] = useState<MoyenDuSceau>('mtn');
  /* Une fenêtre KkiaPay est ouverte : la page offre « Changer de moyen » (23 novembre 2026). */
  const [enPaiement, setEnPaiement] = useState(false);

  /* UNE ERREUR REND AUSSI LA PAGE RELUE (16 décembre 2026, contre-relecture
     A1, M5) : elle remplace l'ancienne, et plus aucun sceau ne reste sous un
     paiement déjà reçu. */
  const applique = useCallback((r: { ok?: boolean; page?: PageDuDevis; error?: string }, dire: (e?: string) => string = ditLeRefus) => {
    if (r.page) setPage(r.page);
    if (!r.ok || !r.page) { setErreur(dire(r.error)); return false; }
    setErreur('');
    return true;
  }, []);

  useEffect(() => {
    if (!jeton) { setErreur(ditLeRefus('lien')); return; }
    void lisLeDevis(jeton).then((r) => applique(r));
  }, [jeton, applique]);

  /* ELLE REVIENT SUR LA PAGE (18 décembre 2026, Rubis) : la consultation a pu
     ajuster son devis pendant qu'elle regardait ailleurs. La page se relit
     quand elle redevient visible, tant que rien n'est validé ; pas de lecture
     à l'horloge (toute la Maison partage une adresse, et la fonction freine). */
  const etatLu = page?.etat;
  useEffect(() => {
    if (!jeton || etatLu !== 'devis') return undefined;
    const relis = () => {
      if (document.visibilityState !== 'visible') return;
      void lisLeDevis(jeton).then((r) => { if (r.ok && r.page) setPage(r.page); });
    };
    document.addEventListener('visibilitychange', relis);
    return () => document.removeEventListener('visibilitychange', relis);
  }, [jeton, etatLu]);

  /* Le modèle conseillé est proposé d'avance ; ses options déjà prises
     reviennent telles quelles si elle revient sur la page. */
  useEffect(() => {
    if (!page || page.etat !== 'devis') return;
    /* Un devis ajusté peut avoir perdu la proposition qu'elle regardait : la conseillée revient. */
    setModele((m) => (m && page.modeles.some((x) => x.id === m) ? m : page.choisi || page.modele || page.modeles.find((x) => x.conseille)?.id || page.modeles[0]?.id || ''));
    setOptions((o) => (o.length ? o : (page.prises ?? [])));
  }, [page]);

  /* L'ACOMPTE (23 novembre 2026) : le sceau ouvre KkiaPay, et la fonction
     relit la transaction chez KkiaPay avant d'écrire quoi que ce soit. La
     page ne dit qu'une chose — la transaction qu'elle vient de faire. */
  const payerLAcompte = async (acompteXof: number, reference: string, branchId: string) => {
    if (occupe) return;
    setOccupe(true);
    setEnPaiement(true);
    setErreur('');
    try {
      /* LE MOYEN CHOISI OUVRE SA FENÊTRE, ET LA REFERMER REND LA MAIN (23
         novembre 2026). « Quand on choisit un mode de paiement, on ne peut
         plus revenir en arrière et modifier. C'est toujours paiement en
         cours » (Yéman, pendant l'essai) : la page attendait pour toujours
         une fenêtre refermée. La carte ouvre la carte ; MTN, Moov et Celtiis
         ouvrent le mobile money, qui demande son numéro. */
      const { transactionId } = await payWithKkiapay({
        amountXof: acompteXof, partnerId: reference, branchId,
        rendLaMainALaFermeture: true,
        moyens: moyen === 'carte' ? ['card'] : ['momo'],
      });
      setEnPaiement(false);
      const r = await paieLAcompte(jeton, transactionId);
      /* LA PAGE SE RECHARGE APRÈS UNE ERREUR (M5) : la fonction la rend avec
         son refus ; sans elle (le réseau, une page muette), elle se relit.
         Et le refus se dit sans jamais l'inviter à payer deux fois. */
      if (!r.ok && !r.page) {
        const relue = await lisLeDevis(jeton);
        if (relue.page) setPage(relue.page);
      }
      applique(r, ditLeRefusDuPaiement);
    } catch (e) {
      /* Elle a refermé la fenêtre, ou touché « Changer de moyen » : rien à dire en rouge. */
      if (!estUneFenetreFermee(e)) setErreur(e instanceof Error ? e.message : 'Le paiement n’a pas abouti.');
    } finally {
      setEnPaiement(false);
      setOccupe(false);
    }
  };

  const geste = async (envoi: () => Promise<{ ok?: boolean; page?: PageDuDevis; error?: string }>) => {
    if (occupe) return;
    setOccupe(true);
    applique(await envoi());
    setOccupe(false);
  };

  /* LE TOTAL QU'ELLE VOIT BOUGER : les prix reçus, la déduction, rien
     d'autre. La fonction les recalcule au « Valider ». */
  const p = page && page.etat !== 'introuvable' ? page : null;
  /* LA CONSULTATION QUE SON CHOIX DÉDUIT (23 décembre 2026) : celle du modèle
     touché s'il la porte (le Nouveau départ seul, dans une échelle de voies),
     sinon celle de la page, la même pour tous. */
  const deductionVue = useMemo(() => {
    if (!p || p.etat !== 'devis') return p?.deductionXof ?? 0;
    const m = p.modeles.find((x) => x.id === (modele || p.modele));
    return Math.max(0, m?.deductionXof ?? p.deductionXof ?? 0);
  }, [p, modele]);
  const total = useMemo(() => {
    if (!p || p.etat !== 'devis') return p?.totalXof ?? 0;
    const m = p.modeles.find((x) => x.id === (modele || p.modele));
    const choisis = p.options.filter((o) => o.etat === 'incluse' || options.includes(o.id));
    const brut = (m?.xof ?? 0) + choisis.reduce((s, o) => s + o.xof, 0);
    return Math.max(0, brut - deductionVue);
  }, [p, modele, options, deductionVue]);

  const duree = useMemo(() => {
    if (!p) return 0;
    if (p.etat !== 'devis') return p.dureeMin;
    const m = p.modeles.find((x) => x.id === (modele || p.modele));
    const choisis = p.options.filter((o) => o.etat === 'incluse' || options.includes(o.id));
    return (m?.dureeMin ?? 0) + choisis.reduce((s, o) => s + (o.dureeMin ?? 0), 0);
  }, [p, modele, options]);

  /* Les jours proposés, groupés ; puis les heures de celui qu'elle regarde. */
  const jours = useMemo(() => {
    const vus = new Map<string, string[]>();
    for (const x of p?.places ?? []) {
      if (!vus.has(x.jour)) vus.set(x.jour, []);
      vus.get(x.jour)!.push(x.heure);
    }
    return [...vus.entries()].map(([j, hs]) => ({ jour: j, heures: hs }));
  }, [p]);

  return (
    <main className="dv">
      <header className="dv-tete">
        <img className="dv-verrou" src={asset('assets/vectoriel/verrou-couche-indigo.svg')} alt="Maison MND" />
      </header>

      {!page && !erreur && <p className="dv-doux">Un instant, la Maison prépare votre devis…</p>}
      {erreur && <p className="dv-doux" role="alert">{erreur}</p>}
      {/* L'ARGENT REÇU ET MIS DE CÔTÉ (contre-relecture A1, m5) : dit à part, jamais comme payé. */}
      {p && p.etat !== 'a-payer' && (p.recuXof ?? 0) > 0 && <p className="dv-remarque" role="status">{ditLArgentRecu(p.recuXof ?? 0)}</p>}

      {page && (page.etat === 'introuvable' || page.etat === 'brouillon') && (
        <section className="dv-bloc">
          <p className="dv-sur">Votre devis</p>
          <h1 className="dv-titre">{page.etat === 'brouillon' ? 'Votre devis se prépare encore.' : 'Ce devis n’est plus là.'}</h1>
          <p className="dv-doux">{page.etat === 'brouillon'
            ? 'La Maison le termine devant vous. Restez sur cette page : il s’ouvrira tout seul.'
            : 'Demandez-en un nouveau à la Maison, elle vous l’enverra.'}</p>
        </section>
      )}

      {page && page.etat === 'devis' && (
        <section className="dv-bloc" aria-label="Votre devis">
          <p className="dv-sur">Votre devis</p>
          <h1 className="dv-titre">{page.prenom ? `${page.prenom}, voici votre devis.` : 'Voici votre devis.'}</h1>
          <div className="dv-couronne">
            {page.locks ? <b>{page.locks} locks{page.calibre ? ` · ${page.calibre}` : ''}</b> : null}
            {page.longueur ? <span>{page.longueur}</span> : null}
          </div>

          <div className="dv-choix">
            <span className="dv-doux">{page.propositions ? 'Vos propositions' : 'Votre modèle'}</span>
            {page.modeles.map((m) => {
              const pris = m.id === (modele || page.modele);
              return (
                <button key={m.id} type="button" className={pris ? 'dv-carte-choix pris' : 'dv-carte-choix'} aria-pressed={pris}
                  onClick={() => setModele(m.id)}>
                  <span className="dv-rond" aria-hidden="true" />
                  <span>
                    {m.nom}{m.conseille ? <em>{page.propositions ? ' conseillée' : ' conseillé'}</em> : null}
                    {m.maison ? <small>{m.maison} · {minutesDites(m.dureeMin)}</small> : minutesDites(m.dureeMin) ? <small>{minutesDites(m.dureeMin)}</small> : null}
                    {/* Une proposition (Rubis) : ce qu'elle contient, une ligne par soin. */}
                    {(m.contenu ?? []).map((x, i) => <small key={i} className="dv-contenu">{x}</small>)}
                  </span>
                  <span className="num">{francs(m.xof)}</span>
                </button>
              );
            })}
          </div>

          {page.options.length > 0 && (
            <div className="dv-choix">
              <span className="dv-doux">Les options</span>
              {page.options.map((o) => {
                const incluse = o.etat === 'incluse';
                const pris = incluse || options.includes(o.id);
                return (
                  <button key={o.id} type="button" className={pris ? 'dv-carte-choix pris' : 'dv-carte-choix'} aria-pressed={pris}
                    disabled={incluse}
                    onClick={() => setOptions((v) => (v.includes(o.id) ? v.filter((x) => x !== o.id) : [...v, o.id]))}>
                    <span className="dv-case" aria-hidden="true" />
                    <span>{o.nom}{incluse ? <em> compris</em> : null}</span>
                    <span className="num">{incluse ? 'offert' : `+ ${francs(o.xof)}`}</span>
                  </button>
                );
              })}
            </div>
          )}

          {page.mot ? <p className="dv-remarque">La Maison : {page.mot}</p> : null}

          <div className="dv-lignes">
            {deductionVue > 0 && (
              <div className="dv-ligne"><span>Consultation déjà réglée <em>déduite</em></span><span>− {francs(deductionVue)}</span></div>
            )}
            <div className="dv-ligne fort"><span>Votre devis</span><span>{francs(total)}</span></div>
            {duree > 0 && <div className="dv-ligne dv-doux"><span>Durée</span><span>{minutesDites(duree)}</span></div>}
          </div>

          <p className="dv-direct"><i aria-hidden="true" />En direct avec la Maison</p>
          <button type="button" className="dv-oui" disabled={occupe || !modele}
            onClick={() => { void geste(() => valideLeDevis(jeton, modele, options, page.version)); }}>
            Valider
          </button>
          <p className="dv-doux dv-petit dv-centre">Rien n’est payé à cette étape. Vos choix se figent, et le devis se lit une dernière fois.</p>
        </section>
      )}

      {page && page.etat === 'valide' && (
        <section className="dv-bloc" aria-label="Votre devis accepté">
          <p className="dv-sur">Votre devis</p>
          <h1 className="dv-titre">Ce que vous avez retenu.</h1>
          <div className="dv-lignes">
            {page.modeles.filter((m) => m.id === (page.choisi ?? page.modele)).map((m) => (
              <div className="dv-ligne" key={m.id}>
                <span>{m.nom}{(m.contenu ?? []).map((x, i) => <small key={i} className="dv-contenu">{x}</small>)}</span>
                <span>{francs(m.xof)}</span>
              </div>
            ))}
            {page.options.filter((o) => o.etat === 'incluse' || (page.prises ?? []).includes(o.id)).map((o) => (
              <div className="dv-ligne" key={o.id}><span>{o.nom}{o.etat === 'incluse' ? <em>compris</em> : null}</span><span>{o.etat === 'incluse' ? 'offert' : `+ ${francs(o.xof)}`}</span></div>
            ))}
            {(page.deductionXof ?? 0) > 0 && (
              <div className="dv-ligne"><span>Consultation déjà réglée <em>déduite</em></span><span>− {francs(page.deductionXof ?? 0)}</span></div>
            )}
            <div className="dv-ligne fort"><span>Total</span><span>{francs(page.totalXof)}</span></div>
            {page.dureeMin > 0 && <div className="dv-ligne dv-doux"><span>Durée</span><span>{minutesDites(page.dureeMin)}</span></div>}
          </div>
          <button type="button" className="dv-oui" disabled={occupe} onClick={() => { void geste(() => accepteLeDevis(jeton)); }}>
            Oui, j’accepte le devis
          </button>
        </section>
      )}

      {page && page.etat === 'accepte' && (
        <section className="dv-bloc" aria-label="Votre place">
          <p className="dv-sur">Votre place</p>
          <h1 className="dv-titre">Quand venez-vous ?</h1>
          {/* SA PROPRE DATE (3 décembre 2026) : les places que la Maison propose
              d'abord, s'il y en a ; puis « Choisir mon jour », le calendrier
              des places libres pour son rituel, comme sur le site. */}
          {jours.length > 0 && (
            <>
              <p className="dv-doux">Les jours et les heures que la Maison vous propose pour ce rituel{dureeReelle(page) ? ` (${minutesDites(dureeReelle(page))})` : ''}.</p>
              <div className="dv-cal">
                <div className="dv-jours">
                  {jours.map((j) => (
                    <button key={j.jour} type="button" className={!libre && jour === j.jour ? 'dv-jour pris' : 'dv-jour'}
                      aria-pressed={!libre && jour === j.jour} onClick={() => { setLibre(false); setJour(j.jour); setHeure(''); }}>
                      {courtDit(j.jour)}
                    </button>
                  ))}
                </div>
                {!libre && jour && (
                  <div className="dv-heures">
                    {(jours.find((j) => j.jour === jour)?.heures ?? []).map((h) => (
                      <button key={h} type="button" className={heure === h ? 'dv-heure pris' : 'dv-heure'}
                        aria-pressed={heure === h} onClick={() => setHeure(h)}>{h}</button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
          {jours.length === 0 && (
            <p className="dv-doux">Choisissez votre jour et votre heure pour ce rituel{dureeReelle(page) ? ` (${minutesDites(dureeReelle(page))})` : ''}.</p>
          )}
          {jours.length > 0 && !libre && (
            <button type="button" className="dv-autre" data-devis="choisir-mon-jour" onClick={() => { setLibre(true); setJour(''); setHeure(''); }}>
              Choisir mon jour
            </button>
          )}
          {(libre || jours.length === 0) && (
            <SaPropreDate branchId={page.branchId} serviceIds={sesPrestations(page)} lourde={(page.locks ?? 0) >= 150}
              jour={jour} heure={heure} onChoisit={(j, h) => { setLibre(true); setJour(j); setHeure(h); }} />
          )}
          {jour && <p className="dv-doux dv-petit">{jourDit(jour)}{heure ? `, ${heureDite(heure)}` : ''}</p>}
          <button type="button" className="dv-oui" disabled={occupe || !jour || !heure}
            onClick={() => { void geste(() => confirmeLaPlace(jeton, jour, heure)); }}>
            Oui, je confirme ma place
          </button>
        </section>
      )}

      {page && page.etat === 'a-payer' && (
        <section className="dv-bloc" aria-label="Votre acompte">
          <p className="dv-sur">Votre acompte</p>
          <h1 className="dv-titre">{page.place ? `${jourDit(page.place.jour)}, ${heureDite(page.place.heure)}.` : 'Votre place.'}</h1>
          <p className="dv-doux">Votre place est tenue{page.placeTientJusqua ? ` jusqu’à ${page.placeTientJusqua}` : ''}. L’acompte la confirme.</p>

          {page.acompteXof > 0 && (page.recuXof ?? 0) > 0 ? (
            <>
              {/* UN PAIEMENT DÉJÀ REÇU, MIS DE CÔTÉ (m5) : ni sceau ni moyen de paiement, elle ne paie pas deux fois. */}
              <p className="dv-remarque" role="status">{ditLArgentRecu(page.recuXof ?? 0)} Ne payez pas une seconde fois.</p>
              <button type="button" className="dv-autre" disabled={occupe}
                onClick={() => { void geste(() => regleraALAccueil(jeton)); }}>
                Je règle à l’accueil
              </button>
            </>
          ) : page.acompteXof > 0 ? (
            <>
              <div className="dv-moyens">
                <span className="dv-doux">Comment régler</span>
                <div className="dv-puces">
                  {MOYENS_DU_SCEAU.map((m) => {
                    const on = moyen === m.k;
                    return (
                      <button key={m.k} type="button" className={on ? 'dv-puce dv-puce--on' : 'dv-puce'} aria-pressed={on}
                        disabled={occupe} onClick={() => setMoyen(m.k)}>{m.nom}</button>
                    );
                  })}
                </div>
              </div>
              <div className="dv-lignes">
                <div className="dv-ligne"><span>Acompte ({page.acomptePct} %)</span><span>{francs(page.acompteXof)}</span></div>
                <div className="dv-ligne dv-doux"><span>KkiaPay ajoute ses frais</span><span>au paiement</span></div>
              </div>
              <Sceau montantXof={page.acompteXof} disabled={occupe}
                dit={occupe ? 'Paiement en cours…' : 'Maintenez le sceau une seconde'}
                onTenue={() => { void payerLAcompte(page.acompteXof, page.reference, page.branchId); }} />
              {/* TOUJOURS UNE SORTIE (23 novembre 2026) : pendant le paiement,
                  un lien rend la main, que la fenêtre se soit montrée ou non. */}
              {enPaiement ? (
                <p className="dv-centre"><button type="button" className="dv-lien" onClick={abandonneLePaiementKkiapay}>Changer de moyen</button></p>
              ) : moyen === 'carte' ? (
                <p className="dv-doux dv-petit dv-centre">KkiaPay s’ouvre pour votre carte.</p>
              ) : (
                <p className="dv-doux dv-petit dv-centre">KkiaPay s’ouvre sur votre téléphone : votre numéro {MOYENS_DU_SCEAU.find((m) => m.k === moyen)?.nom ?? 'MTN'}, puis votre code secret.</p>
              )}
              <button type="button" className="dv-autre" disabled={occupe}
                onClick={() => { void geste(() => regleraALAccueil(jeton)); }}>
                Je règle à l’accueil
              </button>
            </>
          ) : (
            <>
              <p className="dv-doux">La Maison ne demande pas d’acompte pour ce rituel : votre place se confirme d’un toucher.</p>
              <button type="button" className="dv-oui" disabled={occupe}
                onClick={() => { void geste(() => regleraALAccueil(jeton)); }}>
                Confirmer ma place
              </button>
            </>
          )}
          {erreur && <p className="dv-souci" role="alert">{erreur}</p>}
        </section>
      )}

      {page && page.etat === 'place' && (
        <section className="dv-bloc dv-final" aria-label="Votre rendez-vous">
          <img className="dv-sceau" src={asset(SCEAU_CUIVRE)} alt="Le sceau cuivre de la Maison MND" />
          <h2 className="dv-merci">Merci.</h2>
          <p className="dv-signe">Maison MND</p>
          {page.place && (
            <p className="dv-doux"><b>{jourDit(page.place.jour)}, {heureDite(page.place.heure)}</b><br />
              {page.modeles.find((m) => m.id === (page.choisi ?? page.modele))?.nom ?? ''}
              {page.totalXof > 0 ? ` · ${francs(page.totalXof)}` : ''}
            </p>
          )}
          <p className="dv-doux dv-petit">Votre place est tenue. La Maison vous écrit pour la suite, et le rendez-vous vous arrive sur WhatsApp.</p>
        </section>
      )}

      <p className="dv-devise"><TexteFon texte={DEVISE} penche /></p>
    </main>
  );
}

/** LES PRESTATIONS DE SON DEVIS, pour lire ses places libres : le modèle
    retenu, les options qu'elle a prises et celles comprises. Ce sont des
    prestations du catalogue : le calendrier du site en lit la durée. */
function sesPrestations(p: PageDuDevis): string[] {
  if (!('modeles' in p)) return [];
  const modele = p.choisi ?? p.modele ?? p.modeles[0]?.id;
  /* Une proposition (Rubis) n'est pas une prestation : elle dit celles de sa séance. */
  const deLaProposition = p.modeles.find((m) => m.id === modele)?.prestations;
  if (deLaProposition?.length) return [...new Set(deLaProposition)];
  const options = p.options.filter((o) => o.etat === 'incluse' || (p.prises ?? []).includes(o.id)).map((o) => o.id);
  return [...new Set([modele, ...options].filter((x): x is string => !!x))];
}

/** La durée d'un devis déjà accepté (elle est dans la page, en minutes). */
function dureeReelle(p: PageDuDevis): number {
  return 'dureeMin' in p ? Number((p as { dureeMin?: number }).dureeMin) || 0 : 0;
}
