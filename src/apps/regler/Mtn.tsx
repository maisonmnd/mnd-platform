import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { asset } from '../../shared/asset';
import { TexteFon } from '../../ds/fon';
import { TAUX_AJOUTE_MTN_PCT, estUnNumeroMtn, fraisAjoutesMtn, msisdnDe } from '../../shared/collecte-mtn-pur';
import {
  ATTENTE_MTN_LECTURES, ATTENTE_MTN_MS, demandeAuComptoir, demandeParLeLien, laCollecteEtSesFrais, retrouveAuComptoir, statutDeLaDemande,
  type RdvAuComptoir, type ReponseCollecte,
} from '../../shared/collecte-mtn-serveur';

/* ══ RÉGLER PAR MTN · 11 novembre 2026 ═══════════════════════════════════
   Maquette « Régler par MTN, QR » (AdAaYXGStQetsXHFkZzUW5), vue « Le
   téléphone de la cliente ». Deux portes, une même attente :
   · sur la page « Régler » de son rendez-vous (son lien), « Payer par MTN » ;
   · au comptoir, le QR fixe ouvre cette page (regler.html?comptoir) : elle
     tape son numéro MTN, la Maison retrouve SON rendez-vous du jour.
   La demande part de la Maison, au montant du serveur (le reste de sa
   pièce) ; elle valide sur son téléphone, avec son code secret ; la page
   relit MTN toutes les quatre secondes et ne dit « réglé » que sur la
   réponse de MTN. Les frais MTN (1,6 %, réglables) s'ajoutent pour elle, comme pour
   Tap & Go (20 novembre 2026 ; avant, la Maison gardait ceux de MTN).
   Tant que la Maison n'a pas ouvert le règlement par MTN, rien ne paraît
   sur la page du lien, et le comptoir dit de régler à l'accueil. */

const francs = (x: number): string => `${Math.round(x).toLocaleString('fr-FR').replace(/ | /g, ' ')} F`;
const DEVISE = 'mi nyɔ́ ɖɛkpɛ, votre beauté est déjà là';
const MERCIS = [1000, 2000, 5000];
const MERCI_MAX = 100000;

/** Ce que la page dit d'un refus du serveur, en clair. */
const DIT: Record<string, string> = {
  fermee: 'Le règlement par MTN n’est pas encore ouvert. Réglez à l’accueil, ou par votre lien « Régler ».',
  indisponible: 'MTN ne répond pas pour l’instant. Réessayez dans un moment, ou réglez à l’accueil.',
  numero: 'Ce numéro ne se lit pas : dix chiffres, commençant par 01.',
  en_cours: 'Une demande MTN est déjà partie pour cette séance : validez-la sur votre téléphone (composez *880# si rien ne s’affiche), ou réessayez dans trois minutes.',
  a_rapprocher: 'MTN a déjà reçu un paiement pour cette séance aujourd’hui : la Maison le rattache. Ne réglez pas une seconde fois ; l’accueil vous le confirme.',
  deja_reglee: 'Cette séance est déjà réglée. Merci.',
  sans_piece: 'Votre montant n’est pas encore prêt : l’équipe le prépare. Réessayez dans un instant.',
  introuvable: 'Ce rendez-vous n’est plus là. Retapez votre numéro, ou demandez à l’accueil.',
  annule: 'Ce rendez-vous a été annulé : il n’y a rien à régler.',
  trop: 'Beaucoup de demandes d’un coup. Réessayez dans un instant.',
  reseau: 'Pas de réseau pour l’instant. Réessayez dans un moment.',
  hors_ligne: 'Pas de réseau pour l’instant. Réessayez dans un moment.',
};
const ditLErreur = (e?: string): string => DIT[e ?? ''] ?? 'La demande n’a pas pu partir. Réessayez, ou réglez à l’accueil.';

type Demande =
  | { k: 'repos' }
  | { k: 'envoi' }
  | { k: 'attente'; reference: string; montantXof: number }
  | { k: 'recu'; montantXof: number; honore: boolean }
  /* MTN a reçu son argent, mais rien n'est posé sur sa séance (Portes du
     paiement, L07, 2 décembre 2026) : la page ne dit pas « réglé », et ne
     la laisse pas payer une seconde fois. */
  | { k: 'a-rapprocher'; montantXof: number }
  /* MTN a reçu son argent, la Maison le pose encore sur sa séance (la porte
     n'a pas encore répondu ; 3 décembre 2026) : la page relit, sans dire
     « réglé » ni proposer de recommencer. `longtemps` : après la dernière
     relecture. */
  | { k: 'a-poser'; montantXof: number; longtemps: boolean }
  | { k: 'refuse'; raison: string }
  | { k: 'delai'; montantXof: number }
  | { k: 'erreur'; dit: string };

/** Reçu par MTN, pas encore posé sur sa séance : ce qu'elle lit. */
function APoser({ montantXof, longtemps }: { montantXof: number; longtemps: boolean }) {
  return (
    <div className="rg-mtn-ok" role="status" aria-live="polite">
      <strong>MTN a bien reçu {francs(montantXof)}.</strong>
      <span>{longtemps
        ? 'La Maison le pose sur votre séance. Ne réglez pas une seconde fois ; l’accueil vous le confirme.'
        : 'La Maison le pose sur votre séance, un instant…'}</span>
    </div>
  );
}

/** Reçu par MTN, rien de posé : ce qu'elle lit, sur le lien comme au comptoir. */
function ARapprocher({ montantXof }: { montantXof: number }) {
  return (
    <div className="rg-mtn-ok" role="status">
      <strong>MTN a bien reçu {francs(montantXof)}.</strong>
      <span>Votre séance avait changé entre-temps : la Maison rattache cet argent à votre rendez-vous. Ne réglez pas une seconde fois ; l’accueil vous le confirme.</span>
    </div>
  );
}

/** LA DEMANDE ET SON ATTENTE : la page relit MTN (par la fonction) toutes
    les quatre secondes, trois minutes au plus. */
function useDemandeMtn(): { d: Demande; lance: (envoi: () => Promise<ReponseCollecte>) => Promise<void>; remet: () => void } {
  const [d, setD] = useState<Demande>({ k: 'repos' });
  const vivant = useRef(true);
  useEffect(() => () => { vivant.current = false; }, []);
  const suis = useCallback(async (reference: string, montantXof: number) => {
    let aPoserXof: number | null = null;
    for (let i = 0; i < ATTENTE_MTN_LECTURES && vivant.current; i++) {
      await new Promise((r) => window.setTimeout(r, ATTENTE_MTN_MS));
      const s = await statutDeLaDemande(reference);
      if (!vivant.current) return;
      if (s.etat === 'recu') { setD({ k: 'recu', montantXof: s.montantXof ?? montantXof, honore: s.honore === true }); return; }
      if (s.etat === 'a-rapprocher') { setD({ k: 'a-rapprocher', montantXof: s.montantXof ?? montantXof }); return; }
      if (s.etat === 'refuse') { setD({ k: 'refuse', raison: s.raison ?? 'MTN n’a pas dit pourquoi' }); return; }
      /* Reçu par MTN, pas encore posé : on relit encore. */
      if (s.etat === 'a-poser') { aPoserXof = s.montantXof ?? montantXof; setD({ k: 'a-poser', montantXof: aPoserXof, longtemps: false }); }
    }
    if (!vivant.current) return;
    setD(aPoserXof !== null ? { k: 'a-poser', montantXof: aPoserXof, longtemps: true } : { k: 'delai', montantXof });
  }, []);
  const lance = useCallback(async (envoi: () => Promise<ReponseCollecte>) => {
    setD({ k: 'envoi' });
    const r = await envoi();
    if (!vivant.current) return;
    if (!r.ok || !r.reference) { setD({ k: 'erreur', dit: ditLErreur(r.erreur) }); return; }
    if (r.etat === 'refuse') { setD({ k: 'refuse', raison: r.raison ?? 'MTN n’a pas dit pourquoi' }); return; }
    if (r.etat === 'recu') { setD({ k: 'recu', montantXof: r.montantXof ?? 0, honore: r.honore === true }); return; }
    if (r.etat === 'a-rapprocher') { setD({ k: 'a-rapprocher', montantXof: r.montantXof ?? 0 }); return; }
    setD(r.etat === 'a-poser' ? { k: 'a-poser', montantXof: r.montantXof ?? 0, longtemps: false } : { k: 'attente', reference: r.reference, montantXof: r.montantXof ?? 0 });
    void suis(r.reference, r.montantXof ?? 0);
  }, [suis]);
  return { d, lance, remet: () => setD({ k: 'repos' }) };
}

/** « Validez sur votre téléphone » : ce qu'elle voit pendant que MTN attend son code. */
function Attente({ montantXof }: { montantXof: number }) {
  return (
    <div className="rg-mtn-attente" aria-live="polite">
      <span className="rg-anneau" aria-hidden="true" />
      <p className="rg-mtn-titre">Validez sur votre téléphone</p>
      <p className="rg-doux">MTN vous envoie une demande de {francs(montantXof)} pour la Maison MND. Tapez votre code secret pour l’accepter.</p>
      <p className="rg-doux rg-petit">Rien ne s’affiche ? Composez *880# puis « Mes approbations ».</p>
    </div>
  );
}

/** Le champ du numéro MTN, et ce qu'il dit d'un numéro d'un autre réseau. */
function ChampDuNumero({ valeur, onChange, autoFocus }: { valeur: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  const lu = msisdnDe(valeur);
  return (
    <label className="rg-autre-montant">
      <span className="rg-doux">Votre numéro MTN</span>
      <span className="rg-champ">
        <input inputMode="tel" autoComplete="tel" placeholder="01 …" value={valeur} autoFocus={autoFocus}
          onChange={(e) => onChange(e.target.value.replace(/[^\d+ ]/g, '').slice(0, 20))} />
      </span>
      {lu && !estUnNumeroMtn(lu) && <span className="rg-doux rg-petit">Ce numéro n’est pas chez MTN : Moov, Celtiis ou carte se règlent par KkiaPay.</span>}
    </label>
  );
}

/* ══ SUR LA PAGE DU LIEN ══════════════════════════════════════════════ */

/** « PAYER PAR MTN » sur la page « Régler » d'un rendez-vous : seulement
    une séance avec sa pièce (ni le foyer, ni le règlement d'avance, qui
    restent à KkiaPay), et seulement quand la Maison l'a ouvert.
    Depuis Le Sceau (22 novembre 2026), son bouton est le SCEAU lui-même
    (`geste`), et le geste se dit au Trône (`onGeste`) avant que la demande
    ne part. `masque` cache le bloc quand elle a choisi un autre moyen, SANS
    le démonter : une demande MTN en vol ne doit pas être oubliée en route. */
export function PayerParMtn({ jeton, totalXof, pourboireXof, onOccupe, onRegle, masque, onOuverte, onGeste, geste, bloque, fraisOfferts }: {
  jeton: string; totalXof: number; pourboireXof: number;
  /** LES FRAIS MTN OFFERTS PAR LA MAISON (Portes du paiement, VS, 16 décembre
      2026) : la direction les a offerts sur ce rendez-vous (`fraisMtnOfferts`
      de la page) ; le serveur de MTN relit la même marque. */
  fraisOfferts?: boolean;
  onOccupe: (occupe: boolean) => void; onRegle: (payeXof: number, honore: boolean) => void;
  masque?: boolean; onOuverte?: (ouverte: boolean) => void;
  onGeste?: () => void;
  /** Aucune demande ne part (seconde relecture A6) : un paiement en
      vérification, ou une fenêtre KkiaPay ouverte il y a moins de
      quatre-vingt-dix secondes. */
  bloque?: boolean;
  /** Le bouton du geste, quand la page veut le sceau. */
  geste?: (o: { montantXof: number; disabled: boolean; onTenue: () => void }) => ReactNode;
}) {
  const [ouverte, setOuverte] = useState(false);
  const [numero, setNumero] = useState('');
  const { d, lance, remet } = useDemandeMtn();
  /* LE TAUX DU SERVEUR (22 novembre 2026) : celui que la demande portera. */
  const [tauxMtn, setTauxMtn] = useState(TAUX_AJOUTE_MTN_PCT);
  useEffect(() => { let v = true; void laCollecteEtSesFrais().then((o) => { if (!v) return; setOuverte(o.ouverte); if (o.fraisAjoutesPct !== undefined) setTauxMtn(o.fraisAjoutesPct); }); return () => { v = false; }; }, []);
  /* « À poser » et « à rapprocher » retiennent aussi les autres moyens : son argent est chez MTN. */
  const occupe = d.k === 'envoi' || d.k === 'attente' || d.k === 'a-poser' || d.k === 'a-rapprocher';
  useEffect(() => { onOccupe(occupe); }, [occupe, onOccupe]);
  useEffect(() => { onOuverte?.(ouverte); }, [ouverte, onOuverte]);
  const dit = useRef(false);
  useEffect(() => {
    if (d.k !== 'recu' || dit.current) return;
    dit.current = true;
    onRegle(d.montantXof, d.honore);
  }, [d, onRegle]);
  if (d.k === 'a-poser') return <APoser montantXof={d.montantXof} longtemps={d.longtemps} />;
  if (d.k === 'a-rapprocher') return <ARapprocher montantXof={d.montantXof} />;
  if (!ouverte || masque) return null;
  const lu = msisdnDe(numero);

  if (d.k === 'attente') return <Attente montantXof={d.montantXof} />;
  /* LES 1,6 % DE MTN, AJOUTÉS (20 novembre 2026), comme le serveur les compte ; offerts par la Maison (16 décembre 2026), aucun. */
  const frais = fraisOfferts ? 0 : fraisAjoutesMtn(totalXof, tauxMtn);
  const demande = () => { if (bloque) return; void lance(() => demandeParLeLien(jeton, lu ?? '', pourboireXof)); };
  return (
    <div className="rg-mtn">
      <p className="rg-mtn-titre">Payer par MTN</p>
      {fraisOfferts
        ? <p className="rg-doux rg-petit" data-regler="frais-mtn-offerts">La demande arrive sur votre téléphone. Frais MTN offerts par la Maison.</p>
        : <p className="rg-doux rg-petit">La demande arrive sur votre téléphone. Frais MTN ajoutés ({String(tauxMtn).replace('.', ',')} %) : {francs(frais)}.</p>}
      <ChampDuNumero valeur={numero} onChange={setNumero} />
      {geste
        ? geste({ montantXof: totalXof + frais, disabled: !!bloque || !lu || !estUnNumeroMtn(lu) || d.k === 'envoi', onTenue: () => { if (bloque) return; onGeste?.(); demande(); } })
        : (
          <button type="button" className="rg-regler" disabled={!!bloque || !lu || !estUnNumeroMtn(lu) || d.k === 'envoi'}
            onClick={() => { onGeste?.(); demande(); }}>
            {d.k === 'envoi' ? 'Demande en cours…' : `Recevoir la demande MTN · ${francs(totalXof + frais)}`}
          </button>
        )}
      {d.k === 'erreur' && <p className="rg-souci" role="alert">{d.dit}</p>}
      {d.k === 'refuse' && <p className="rg-souci" role="alert">MTN dit que la demande n’a pas abouti : {d.raison}. Vous pouvez recommencer, ou régler autrement.</p>}
      {d.k === 'delai' && (
        <p className="rg-souci" role="alert">Pas encore de réponse de MTN. Si vous avez validé, la Maison le verra ; sinon, recommencez. <button type="button" className="rg-lien" onClick={remet}>Recommencer</button></p>
      )}
      <p className="rg-ou" aria-hidden="true">ou</p>
    </div>
  );
}

/* ══ AU COMPTOIR, PAR LE QR ═══════════════════════════════════════════ */

export function Comptoir() {
  const [ouverte, setOuverte] = useState<boolean | null>(null);
  const [numero, setNumero] = useState('');
  const [cherche, setCherche] = useState(false);
  const [trouves, setTrouves] = useState<RdvAuComptoir[] | null>(null);
  const [souci, setSouci] = useState('');
  const [choisi, setChoisi] = useState<RdvAuComptoir | null>(null);
  const [merci, setMerci] = useState(0);
  const [autre, setAutre] = useState(false);
  const [saisie, setSaisie] = useState('');
  const { d, lance, remet } = useDemandeMtn();

  /* LE TAUX DU SERVEUR (22 novembre 2026) : celui que la demande portera. */
  const [tauxMtn, setTauxMtn] = useState(TAUX_AJOUTE_MTN_PCT);
  useEffect(() => { let v = true; void laCollecteEtSesFrais().then((o) => { if (!v) return; setOuverte(o.ouverte); if (o.fraisAjoutesPct !== undefined) setTauxMtn(o.fraisAjoutesPct); }); return () => { v = false; }; }, []);
  const lu = msisdnDe(numero);

  const retrouve = async () => {
    if (!lu) { setSouci(DIT.numero); return; }
    setSouci(''); setCherche(true);
    const r = await retrouveAuComptoir(lu);
    setCherche(false);
    if (r.ouverte === false) { setOuverte(false); return; }
    if (!r.ok) { setSouci(ditLErreur(r.erreur)); return; }
    const liste = r.rdvs ?? [];
    setTrouves(liste);
    if (liste.length === 1) setChoisi(liste[0]);
    if (!liste.length) setSouci('Aucun rendez-vous aujourd’hui avec ce numéro. Tapez le numéro donné à la Maison, ou demandez à l’accueil.');
  };
  const recommence = () => { remet(); setChoisi(null); setTrouves(null); setMerci(0); setAutre(false); setSaisie(''); setSouci(''); };

  const avantFrais = choisi ? choisi.resteXof + (choisi.pourboire ? merci : 0) : 0;
  /* LES 1,6 % DE MTN, AJOUTÉS (20 novembre 2026), comme le serveur les compte ; offerts par la Maison sur son rendez-vous (16 décembre 2026), aucun. */
  const frais = choisi?.fraisOfferts ? 0 : fraisAjoutesMtn(avantFrais, tauxMtn);
  const total = avantFrais + frais;

  return (
    <main className="rg">
      <header className="rg-tete">
        <img className="rg-verrou" src={asset('assets/vectoriel/verrou-couche-indigo.svg')} alt="Maison MND" />
      </header>

      {ouverte === null && <p className="rg-doux rg-centre">Un instant…</p>}

      {ouverte === false && (
        <section className="rg-bloc" aria-label="Régler par MTN">
          <p className="rg-sur">Régler mon rituel</p>
          <p className="rg-doux">Le règlement par MTN ouvre bientôt. Réglez à l’accueil, ou par le lien « Régler » reçu sur WhatsApp.</p>
        </section>
      )}

      {ouverte && d.k === 'attente' && <section className="rg-bloc" aria-label="Validez sur votre téléphone"><Attente montantXof={d.montantXof} /></section>}

      {ouverte && d.k === 'recu' && (
        <section className="rg-bloc" aria-label="Séance réglée">
          <p className="rg-sur">Régler mon rituel</p>
          <div className="rg-mtn-ok">
            <strong>{choisi ? `Merci ${choisi.prenom.replace(/\s+\p{L}\.$/u, '')}, c’est réglé.` : 'Merci, c’est réglé.'}</strong>
            <span>{francs(d.montantXof)} reçus par MTN. Votre reçu arrive sur WhatsApp.</span>
            {d.honore && <span>Vous pouvez partir : la Maison est prévenue.</span>}
          </div>
        </section>
      )}

      {ouverte && d.k === 'a-rapprocher' && (
        <section className="rg-bloc" aria-label="Paiement reçu par MTN">
          <p className="rg-sur">Régler mon rituel</p>
          <ARapprocher montantXof={d.montantXof} />
        </section>
      )}

      {ouverte && d.k === 'a-poser' && (
        <section className="rg-bloc" aria-label="Paiement reçu par MTN">
          <p className="rg-sur">Régler mon rituel</p>
          <APoser montantXof={d.montantXof} longtemps={d.longtemps} />
        </section>
      )}

      {ouverte && d.k !== 'attente' && d.k !== 'recu' && d.k !== 'a-rapprocher' && d.k !== 'a-poser' && !choisi && (
        <section className="rg-bloc" aria-label="Retrouver mon rendez-vous">
          <p className="rg-sur">Régler mon rituel</p>
          <h1 className="rg-titre">Tapez votre numéro MTN : la Maison retrouve votre rendez-vous du jour.</h1>
          <ChampDuNumero valeur={numero} onChange={(v) => { setNumero(v); setTrouves(null); setSouci(''); }} autoFocus />
          <button type="button" className="rg-regler" disabled={!lu || cherche} onClick={() => { void retrouve(); }}>
            {cherche ? 'Recherche…' : 'Retrouver mon rendez-vous'}
          </button>
          {trouves && trouves.length > 1 && (
            <div className="rg-lignes">
              {trouves.map((t) => (
                <button key={t.n} type="button" className="rg-ligne rg-choix" onClick={() => setChoisi(t)}>
                  <span>{t.prenom}</span><span>{t.etat === 'a-regler' ? francs(t.resteXof) : t.etat === 'reglee' ? 'réglé' : 'en préparation'}</span>
                </button>
              ))}
            </div>
          )}
          {souci && <p className="rg-souci" role="alert">{souci}</p>}
          <p className="rg-doux rg-petit">Moov, Celtiis ou carte : réglez à l’accueil, ou par le lien « Régler » reçu sur WhatsApp.</p>
        </section>
      )}

      {ouverte && d.k !== 'attente' && d.k !== 'recu' && d.k !== 'a-rapprocher' && d.k !== 'a-poser' && choisi && (
        <section className="rg-bloc" aria-label="Votre séance">
          <p className="rg-sur">Régler mon rituel</p>
          <h1 className="rg-titre">Bonjour {choisi.prenom}.</h1>
          {choisi.etat === 'reglee' && <p className="rg-doux">Votre séance est déjà réglée. Merci.</p>}
          {choisi.etat === 'sans-piece' && <p className="rg-doux">Votre montant n’est pas encore prêt : l’équipe le prépare. Réessayez dans un instant.</p>}
          {choisi.etat === 'a-regler' && (
            <>
              <div className="rg-lignes">
                <div className="rg-ligne rg-fort"><span>Reste à régler</span><span>{francs(choisi.resteXof)}</span></div>
              </div>
              {choisi.pourboire && (
                <div className="rg-merci">
                  <span className="rg-doux">Un merci pour l’équipe ?</span>
                  <div className="rg-puces">
                    {MERCIS.map((x) => {
                      const on = !autre && merci === x;
                      return (
                        <button key={x} type="button" className={on ? 'rg-puce rg-puce--on' : 'rg-puce'} aria-pressed={on}
                          onClick={() => { setAutre(false); setSaisie(''); setMerci(on ? 0 : x); }}>
                          {francs(x)}
                        </button>
                      );
                    })}
                    <button type="button" className={autre ? 'rg-puce rg-puce--on' : 'rg-puce'} aria-pressed={autre}
                      onClick={() => { const o = !autre; setAutre(o); setSaisie(''); setMerci(0); }}>
                      Autre
                    </button>
                  </div>
                  {autre && (
                    <label className="rg-autre-montant">
                      <span className="rg-doux">Le montant de votre merci</span>
                      <span className="rg-champ">
                        <input inputMode="numeric" autoComplete="off" placeholder="Par exemple 3 000" value={saisie} autoFocus
                          onChange={(e) => {
                            const x = Math.min(MERCI_MAX, Number(e.target.value.replace(/\D/g, '').slice(0, 6)) || 0);
                            setSaisie(x ? x.toLocaleString('fr-FR').replace(/ | /g, ' ') : '');
                            setMerci(x);
                          }} />
                        <span>F</span>
                      </span>
                    </label>
                  )}
                </div>
              )}
              <div className="rg-lignes">
                {choisi.fraisOfferts
                  ? <div className="rg-ligne rg-doux" data-regler="frais-mtn-offerts"><span>Frais MTN</span><span>offerts par la Maison</span></div>
                  : <div className="rg-ligne rg-doux"><span>Frais MTN, ajoutés ({String(tauxMtn).replace('.', ',')} %)</span><span>+ {francs(frais)}</span></div>}
                <div className="rg-ligne rg-fort"><span>Total demandé par MTN</span><span>{francs(total)}</span></div>
              </div>
              <button type="button" className="rg-regler" disabled={d.k === 'envoi' || !lu}
                onClick={() => { void lance(() => demandeAuComptoir(lu ?? '', choisi.n, choisi.pourboire ? merci : 0)); }}>
                {d.k === 'envoi' ? 'Demande en cours…' : 'Recevoir la demande MTN'}
              </button>
            </>
          )}
          {d.k === 'erreur' && <p className="rg-souci" role="alert">{d.dit}</p>}
          {d.k === 'refuse' && <p className="rg-souci" role="alert">MTN dit que la demande n’a pas abouti : {d.raison}. Vous pouvez recommencer, ou régler à l’accueil.</p>}
          {d.k === 'delai' && <p className="rg-souci" role="alert">Pas encore de réponse de MTN. Si vous avez validé, la Maison le verra ; sinon, recommencez.</p>}
          <button type="button" className="rg-autre" onClick={recommence}>Ce n’est pas moi, recommencer</button>
        </section>
      )}

      <p className="rg-devise"><TexteFon texte={DEVISE} penche /></p>
    </main>
  );
}
