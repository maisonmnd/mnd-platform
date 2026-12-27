import { useEffect, useMemo, useState } from 'react';
import { Button, Input, Select, toast } from '../../../../ds/components';
import { quiEncaisse, useInvoices, usePayments } from '../../../../shared/finance';
import { KKIAPAY_INJOIGNABLE_POUR_UN_CREDIT, ditLeVerdictPourUnCredit, quiLaTient, recusPrisParUnCredit } from '../../../../shared/reference-d-un-credit-pur';
import { fmtMoney } from '../../../../shared/currency';
import {
  AUTRE_BANQUE, BANQUES_DU_BENIN, ditCeQuiManque, kkiapayCouvre, peutVoirLaPhoto, refKkiapayPlausible, refKkiapayPropre, traceSuffit,
  type FamilleDeTrace, type TraceDuMoyen,
} from '../../../../shared/trace-du-moyen-pur';
import { ditLeVerdict, estDejaPrise, heureDuRecu, laReferenceSeGarde, normaliseLaReferenceKkiapay, recusAProposer, refsDejaPrises } from '../../../../shared/tpe-kkiapay-pur';
import type { MomoDeLaTrace } from '../../../../shared/trace-du-moyen-pur';
import {
  NOM_DU_MTN_NOTE, ditCeQuiManqueAuMtnNote, ditLeRefus, lueDe, momoSuffit, motValide, normaliseLaReference, referenceDejaPrise, referencePlausible, type PieceVue,
} from '../../../../shared/reference-mtn-pur';
import { COMPTES_MTN, brouillonDuMtnNote, nomDeLaPieceQuiPorte, type CompteMtn } from '../../../../shared/le-paiement-pur';
import { useLesReferencesKkiapayReservees, useRecusDuTpe, verifieLaReference } from '../../../../shared/tpe-kkiapay';
import { adresseDeLaPhoto, deposeLaPhoto, monCompte } from '../../../../shared/traces-coffre';
import { cuivreSi, type ChequeLu } from '../../../../shared/ia-recu-pur';
import { useEstDirection } from '../_vie';
import { LireLaPhotoDuCheque } from './LireLaPhotoDuCheque';

/* ══ LES CHAMPS DE LA TRACE — 18 octobre 2026 ═══════════════════════════
   Maquette « Chèque et carte » validée : sous la tuile Chèque, la banque (une
   liste, plus « Autre banque »), le numéro, « Au nom de » facultatif, ou une
   photo du chèque ; sous la tuile Carte, le n° d'autorisation du ticket (et
   les 4 derniers chiffres, facultatifs), ou une photo du ticket. Un seul
   composant pour l'encaissement du rituel, la Caisse et « Marquer payée ». */
export function ChampsDeLaTrace({ famille, valeur, onChange, branchId, etiquette, montantXof, titreKkiapay, dejaDansLePaiement, pourUnCredit }: {
  famille: FamilleDeTrace;
  valeur: TraceDuMoyen | undefined;
  onChange: (t: TraceDuMoyen) => void;
  branchId: string;
  /** « Part 2 », pour les lecteurs d'écran quand il y a plusieurs parts. */
  etiquette?: string;
  /** Le montant de la part : le TPE KkiaPay le compare à ce que KkiaPay a reçu. */
  montantXof?: number;
  /** Le titre de la trace KkiaPay quand ce n'est pas le TPE (« KkiaPay, déjà reçu »). */
  titreKkiapay?: string;
  /** Les paiements KkiaPay que les autres parts de ce paiement portent déjà
      (refsKkiapayDesParts) : une part et le reste n'en portent pas un même. */
  dejaDansLePaiement?: ReadonlySet<string>;
  /** Une échéance, une carte cadeau, un avoir (M3, vague C) : la référence
      KkiaPay doit être vérifiée, jamais gardée sans réponse. */
  pourUnCredit?: boolean;
}) {
  const t = valeur ?? {};
  const pose = (patch: Partial<TraceDuMoyen>) => onChange({ ...t, ...patch });
  const [envoi, setEnvoi] = useState(false);
  const [autreBanque, setAutreBanque] = useState(!!t.banque && !BANQUES_DU_BENIN.includes(t.banque));
  /* LA PHOTO REMPLIT LA BANQUE ET LE NUMÉRO (19 octobre 2026, chantier
     `recu`) : en cuivre jusqu'à ce qu'on les touche ; une banque hors liste
     passe en « Autre banque ». L'encaissement inscrit, comme avant. */
  const [lus, setLus] = useState<Set<'banque' | 'numero'>>(new Set());
  const touche = (k: 'banque' | 'numero') => setLus((s) => (s.has(k) ? new Set([...s].filter((x) => x !== k)) : s));
  const poseLaLecture = (lu: ChequeLu) => {
    const patch: Partial<TraceDuMoyen> = {};
    if (lu.banque) { patch.banque = lu.banque; setAutreBanque(lu.horsListe); }
    if (lu.numero) patch.numero = lu.numero;
    if (!Object.keys(patch).length) return;
    pose(patch);
    setLus(new Set<'banque' | 'numero'>([...(lu.banque ? ['banque' as const] : []), ...(lu.numero ? ['numero' as const] : [])]));
  };
  const suffit = traceSuffit(famille, t, montantXof);
  /* « ELLE L'A DÉJÀ ENVOYÉ » (P6, 3 décembre 2026) : sa référence MTN ou un
     mot, son propre champ ; la vente lui passe aussi le compte et la capture. */
  if (famille === 'momo') {
    return <ChampsDuMtnNote valeur={t.momo} onChange={(m) => onChange({ ...t, momo: m })} branchId={branchId} etiquette={etiquette} />;
  }
  const titre = famille === 'cheque' ? 'La trace du chèque' : famille === 'kkiapay' ? (titreKkiapay ?? 'Son paiement au TPE KkiaPay') : 'La trace de la carte';
  const id = (k: string) => `trace-${etiquette ? etiquette.replace(/\W+/g, '-') : 'x'}-${k}`;

  const photo = async (f: File | undefined) => {
    if (!f) return;
    setEnvoi(true);
    const r = await deposeLaPhoto(branchId, f, quiEncaisse());
    setEnvoi(false);
    if (!r.ok) { toast(r.erreur); return; }
    pose({ photo: r.photo });
  };

  return (
    <div data-trace={famille} data-trace-ok={suffit ? '1' : '0'} style={{ display: 'grid', gap: 8, background: '#FFFFFF', border: `1px solid ${suffit ? 'var(--hairline)' : 'var(--copper-300)'}`, borderRadius: 6, padding: 10 }}>
      <span style={{ fontFamily: 'var(--font-sans)', fontSize: 9.5, letterSpacing: '.16em', textTransform: 'uppercase', color: 'var(--copper-700)' }}>{titre}</span>
      {famille === 'cheque' ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: 6 }}>
            <Select
              id={id('banque')}
              aria-label={`Banque du chèque${etiquette ? ` · ${etiquette}` : ''}`}
              value={autreBanque ? AUTRE_BANQUE : (t.banque ?? '')}
              style={cuivreSi(lus.has('banque'))}
              onChange={(e) => {
                touche('banque');
                const v = e.target.value;
                if (v === AUTRE_BANQUE) { setAutreBanque(true); pose({ banque: '' }); } else { setAutreBanque(false); pose({ banque: v }); }
              }}
            >
              <option value="">Banque…</option>
              {BANQUES_DU_BENIN.map((b) => <option key={b} value={b}>{b}</option>)}
              <option value={AUTRE_BANQUE}>{AUTRE_BANQUE}</option>
            </Select>
            <Input
              id={id('numero')}
              inputMode="numeric"
              autoComplete="off"
              placeholder="N° du chèque"
              aria-label={`Numéro du chèque${etiquette ? ` · ${etiquette}` : ''}`}
              value={t.numero ?? ''}
              style={cuivreSi(lus.has('numero'))}
              onChange={(e) => { touche('numero'); pose({ numero: e.target.value }); }}
            />
          </div>
          {autreBanque && (
            <Input id={id('autre')} autoComplete="off" placeholder="Le nom de la banque" aria-label="Le nom de la banque" value={t.banque ?? ''} style={cuivreSi(lus.has('banque'))} onChange={(e) => { touche('banque'); pose({ banque: e.target.value }); }} />
          )}
          <Input id={id('aunom')} autoComplete="off" placeholder="Au nom de (si ce n’est pas la cliente), facultatif" aria-label="Au nom de" value={t.auNomDe ?? ''} onChange={(e) => pose({ auNomDe: e.target.value })} />
        </>
      ) : famille === 'kkiapay' ? (
        <ChampsDuTpe t={t} pose={pose} branchId={branchId} montantXof={montantXof} id={id} dejaDansLePaiement={dejaDansLePaiement} pourUnCredit={pourUnCredit} />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 1fr)', gap: 6 }}>
          <Input id={id('auto')} autoComplete="off" placeholder="N° d’autorisation du ticket" aria-label={`Numéro d’autorisation${etiquette ? ` · ${etiquette}` : ''}`} value={t.autorisation ?? ''} onChange={(e) => pose({ autorisation: e.target.value })} />
          <Input id={id('quatre')} inputMode="numeric" maxLength={4} autoComplete="off" placeholder="4 derniers chiffres" aria-label="4 derniers chiffres de la carte" value={t.quatre ?? ''} onChange={(e) => pose({ quatre: e.target.value })} />
        </div>
      )}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', fontSize: 12 }}>
        <span style={{ color: 'var(--ink-soft)', letterSpacing: '.16em', textTransform: 'uppercase', fontSize: 9.5 }}>ou</span>
        {t.photo?.chemin ? (
          <>
            <span style={{ color: '#2F6B4F' }}>{famille === 'cheque' ? 'Photo du chèque prise' : famille === 'kkiapay' ? 'Photo de l’écran du TPE prise' : 'Photo du ticket prise'}</span>
            <VoirLaPhoto chemin={t.photo.chemin} />
            {famille === 'cheque' && <LireLaPhotoDuCheque chemin={t.photo.chemin} onLu={poseLaLecture} />}
            <button type="button" className="tre-link-btn" onClick={() => pose({ photo: undefined })}>Retirer</button>
          </>
        ) : (
          <label htmlFor={id('photo')} style={{ cursor: 'pointer', border: '1px dashed var(--copper-300)', color: 'var(--copper-700)', borderRadius: 6, padding: '6px 10px' }}>
            {envoi ? 'Envoi de la photo…' : famille === 'cheque' ? 'Prendre le chèque en photo' : famille === 'kkiapay' ? 'Prendre l’écran du TPE en photo' : 'Prendre le ticket en photo'}
            <input id={id('photo')} type="file" accept="image/*" capture="environment" disabled={envoi} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} onChange={(e) => { void photo(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
        )}
      </div>
      {!suffit && <span role="status" style={{ fontSize: 12, color: 'var(--color-brique, #96412E)' }}>{ditCeQuiManque(famille)}</span>}
    </div>
  );
}

/* ══ LE TPE KKIAPAY — 22 novembre 2026, « les deux voies » (Yéman) ═════════
   Voie 1 : les paiements que KkiaPay a signalés ces trois dernières heures,
   le bon montant en tête : « C'est son paiement ». Voie 2 : la référence du
   reçu, demandée à KkiaPay. Ni ticket, ni n° d'autorisation, ni 4 chiffres. */
function ChampsDuTpe({ t, pose, branchId, montantXof, id, dejaDansLePaiement, pourUnCredit }: {
  t: TraceDuMoyen;
  pose: (patch: Partial<TraceDuMoyen>) => void;
  branchId: string;
  montantXof?: number;
  id: (k: string) => string;
  dejaDansLePaiement?: ReadonlySet<string>;
  pourUnCredit?: boolean;
}) {
  const { recus, lu } = useRecusDuTpe(true);
  const [pieces] = useInvoices();
  /* Les réservations du serveur (17 décembre 2026, Portes, vague C) : une
     échéance, une carte cadeau, un avoir versé y gardent leur paiement. */
  const reservees = useLesReferencesKkiapayReservees(true);
  /* LE REÇU MARQUÉ AU REGISTRE PAR UN CRÉDIT (G1, 0299) : la marque reste
     sur sa ligne, quel que soit son âge ; la même référence tapée plus tard
     sur une pièce est refusée en nommant le crédit. */
  const [registre] = usePayments();
  const prisParUnCredit = useMemo(() => recusPrisParUnCredit(registre), [registre]);
  /* Les pièces du poste, PLUS les autres parts de ce paiement (relecture de
     V1, mineur 8) : un même paiement KkiaPay ne règle pas deux parts ; PLUS
     les réservations d'un crédit, et les reçus qu'un crédit a pris. */
  const pris = useMemo(() => refsDejaPrises(pieces, [...(dejaDansLePaiement ?? []), ...reservees, ...prisParUnCredit.keys()]), [pieces, dejaDansLePaiement, reservees, prisParUnCredit]);
  const k = t.kkiapay;
  const propositions = recusAProposer(recus, { maintenantMs: Date.now(), dejaPris: pris, montantXof, branchId }).slice(0, 4);
  const [saisie, setSaisie] = useState(k && !k.choisi ? k.ref : '');
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState('');
  const couvre = kkiapayCouvre(k, montantXof);

  const verifie = async () => {
    const ref = refKkiapayPropre(saisie);
    if (!refKkiapayPlausible(ref)) { setMessage(ditLeVerdict({ ok: false, raison: 'mal-formee' })); return; }
    /* LE REFUS NOMME LA PIÈCE (P6, M07, 3 décembre 2026), comme celui de MTN. */
    if (estDejaPrise(pris, ref)) {
      const n = normaliseLaReferenceKkiapay(ref);
      const porte = pieces.find((p) => (p.payments ?? []).some((v) => normaliseLaReferenceKkiapay(v.trace?.kkiapay?.ref) === n));
      const credit = prisParUnCredit.get(n);
      const ou = porte?.number ? `la facture ${porte.number}`
        : [...(dejaDansLePaiement ?? [])].some((x) => normaliseLaReferenceKkiapay(x) === n) ? 'une autre part de ce paiement'
          : credit ? (quiLaTient({ porteur: credit }) ?? 'une échéance, une carte cadeau ou un avoir versé')
            : reservees.has(n) ? 'une échéance, une carte cadeau ou un avoir versé' : 'une autre pièce';
      pose({ kkiapay: undefined });
      setMessage(`Cette référence KkiaPay règle déjà ${ou} : un même paiement ne s’encaisse pas deux fois.`);
      return;
    }
    setEnCours(true); setMessage('');
    const v = await verifieLaReference(ref, branchId);
    setEnCours(false);
    if (v.ok) {
      pose({ kkiapay: { ref, montantXof: v.montantXof, fraisXof: v.fraisXof, ...(v.source ? { source: v.source } : {}), verifieeLe: new Date().toISOString() } });
    } else if (pourUnCredit) {
      /* M3 : POUR UN CRÉDIT, JAMAIS SANS LA RÉPONSE DE KKIAPAY. Muette :
         réessayer, ou les espèces ; inconnue de sa route : refusée (rien ne
         la pointerait le soir, faute de pièce). */
      pose({ kkiapay: undefined });
      setMessage(ditLeVerdictPourUnCredit(v));
    } else if (laReferenceSeGarde(v)) {
      /* MUET, OU INCONNUE DE SA ROUTE DE STATUT (24 novembre 2026) : la
         caisse encaisse quand même, la référence se pointe le soir. Refuser
         de vendre une cliente qui a payé, parce que KkiaPay ne voit pas son
         TPE, n'est pas une règle : c'est une panne qu'on lui ferait payer. */
      pose({ kkiapay: { ref, injoignable: true } });
      setMessage(ditLeVerdict(v));
    } else {
      pose({ kkiapay: undefined });
      setMessage(ditLeVerdict(v));
    }
  };

  if (k?.verifieeLe) {
    return (
      <div data-tpe-kkiapay="verifie" style={{ display: 'grid', gap: 4, fontSize: 13 }}>
        <span>
          <b style={{ color: '#2F6B4F', fontWeight: 600 }}>{k.choisi ? 'Son paiement, reçu de KkiaPay' : 'Vérifié par KkiaPay'}</b>
          {' · réf. '}{k.ref}
          {Number(k.montantXof) > 0 && <>{' · '}{fmtMoney(Number(k.montantXof), 'XOF')} pour la Maison</>}
          {Number(k.fraisXof) > 0 && <>{' (+ '}{fmtMoney(Number(k.fraisXof), 'XOF')} de frais payés par elle)</>}
        </span>
        {couvre === false && (
          <span role="alert" style={{ color: 'var(--color-brique, #96412E)' }}>
            KkiaPay a reçu {fmtMoney(Number(k.montantXof), 'XOF')} : la part dit {fmtMoney(Number(montantXof), 'XOF')}. Ramenez la part à ce montant, ou choisissez un autre paiement.
          </span>
        )}
        <span><button type="button" className="tre-link-btn" onClick={() => { pose({ kkiapay: undefined }); setMessage(''); }}>Changer</button></span>
      </div>
    );
  }

  return (
    <div data-tpe-kkiapay="a-choisir" style={{ display: 'grid', gap: 8, fontSize: 13 }}>
      {lu && (propositions.length > 0 ? (
        <div style={{ display: 'grid', gap: 6 }} aria-label="Les paiements reçus de KkiaPay">
          {propositions.map((r) => (
            <div key={r.ref} data-recu-du-tpe={r.ref} style={{ display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', border: `1px solid ${r.juste ? 'var(--copper-300)' : 'var(--hairline)'}`, borderRadius: 4, padding: '6px 10px' }}>
              <span>
                {heureDuRecu(r.at)}{' · '}<b style={{ color: 'var(--color-indigo)', fontWeight: 600 }}>{fmtMoney(r.montantXof, 'XOF')}</b>
                {r.fraisXof > 0 && <>{' (+ '}{fmtMoney(r.fraisXof, 'XOF')} de frais)</>}
                {r.juste && <span style={{ color: 'var(--ink-soft)' }}>{' · le montant de la part'}</span>}
                {/* « Autre montant » d'un TPE de poche (lot 2b) : qui l'a encaissé, et pour quoi. */}
                {r.autre && <span data-recu-autre="" style={{ color: 'var(--ink-soft)' }}>{' · '}{r.autre.nom ? `TPE de ${r.autre.nom}, ` : 'TPE de poche, '}{r.autre.motif.toLowerCase()}{r.autre.precision ? ` (${r.autre.precision})` : ''}</span>}
              </span>
              <Button size="sm" variant={r.juste ? 'copper' : 'ghost'} onClick={() => {
                pose({ kkiapay: { ref: r.ref, montantXof: r.montantXof, fraisXof: r.fraisXof, ...(r.source ? { source: r.source } : {}), verifieeLe: new Date().toISOString(), choisi: true } });
                setMessage('');
              }}>C’est son paiement</Button>
            </div>
          ))}
        </div>
      ) : (
        <span style={{ color: 'var(--ink-soft)' }}>Aucun paiement signalé par KkiaPay ces trois dernières heures. Il paraît ici quand KkiaPay le signale ; sinon, la référence du reçu.</span>
      ))}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 6 }}>
        <Input
          id={id('kkiapay')}
          autoComplete="off"
          placeholder="Référence KkiaPay du reçu"
          aria-label="Référence KkiaPay du reçu"
          value={saisie}
          onChange={(e) => { setSaisie(e.target.value); setMessage(''); if (k) pose({ kkiapay: undefined }); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void verifie(); } }}
        />
        <Button size="sm" variant="ghost" disabled={enCours || !saisie.trim()} onClick={() => void verifie()}>{enCours ? 'KkiaPay…' : 'Vérifier'}</Button>
      </div>
      {k?.injoignable && (pourUnCredit
        ? <span role="status" style={{ color: 'var(--color-brique, #96412E)' }}>{KKIAPAY_INJOIGNABLE_POUR_UN_CREDIT}</span>
        : <span style={{ color: 'var(--ink-soft)' }}>Référence {k.ref} gardée, à pointer le soir.</span>)}
      {message && !k?.injoignable && <span role="status" style={{ color: 'var(--color-brique, #96412E)' }}>{message}</span>}
    </div>
  );
}

/** « Voir la photo » : à la direction et à qui l'a prise ; la base refuse les autres. */
export function VoirLaPhoto({ chemin }: { chemin: string }) {
  const estDirection = useEstDirection();
  const [compte, setCompte] = useState<string | undefined>();
  useEffect(() => { void monCompte().then(setCompte); }, []);
  if (!peutVoirLaPhoto(chemin, { estDirection, compte })) return null;
  return (
    <button
      type="button"
      className="tre-link-btn"
      onClick={async () => {
        const url = await adresseDeLaPhoto(chemin);
        if (!url) { toast('La photo ne s’ouvre pas : le coffre la réserve à la direction et à qui l’a prise.'); return; }
        window.open(url, '_blank', 'noopener');
      }}
    >
      Voir la photo
    </button>
  );
}

/* ══ « ELLE L'A DÉJÀ ENVOYÉ » — 3 décembre 2026 (Portes du paiement, P6) ══
   Maquette RL9nsdpE…, écran B, ses choix M02 et M07, et la décision du
   3 décembre : l'argent est arrivé sur l'un des DEUX comptes MTN de la
   Maison, MoMoPay Maison (code 909099) ou le compte MTN perso ; l'équipe
   dit lequel (deux pastilles), chacun garde sa caisse. La référence MTN se
   lit sur la capture ou se tape ; une référence déjà prise est refusée tout
   de suite, en nommant la pièce, sans passe-droit ; sans référence, un mot
   (le nom de l'expéditrice) : la ligne attend le pointage du soir. Hors
   ligne, le mot seul. La règle est dans `reference-mtn-pur` et
   `le-paiement-pur` ; le champ ne fait que l'appliquer. La réservation au
   serveur se fait à l'encaissement (la vente), jamais ici.

   27 DÉCEMBRE 2026 — Yéman : « pour le MoMo, supprime-moi les références MTN
   avant validation, trop compliqué ». Plus rien à taper : le compte touché,
   et une phrase. Une référence lue sur la capture se garde en silence (elle
   se réserve à l'encaissement) ; sans elle, la ligne attend le pointage du
   soir, qui prend tout MTN noté à la main. Seul un CRÉDIT (échéance, carte
   cadeau, avoir : vague C) garde les champs d'avant, parce qu'une référence y
   est exigée (`laReferenceDuCreditSuffit`). */
export function ChampsDuMtnNote({ valeur, onChange, branchId, etiquette, compte, onCompte, refDeLaCapture, autres, refusServeur, pourUnCredit }: {
  valeur: MomoDeLaTrace | undefined;
  onChange: (m: MomoDeLaTrace) => void;
  branchId: string;
  etiquette?: string;
  /** Le compte touché, et le geste qui en change (la vente). */
  compte?: CompteMtn;
  onCompte?: (c: CompteMtn) => void;
  /** La référence lue sur la capture déposée (elle préremplit le champ). */
  refDeLaCapture?: string;
  /** Les autres parts de ce paiement, vues comme une pièce (deux parts ne portent pas un même envoi). */
  autres?: PieceVue;
  /** Le refus du serveur, pour CETTE référence : la pièce nommée. */
  refusServeur?: { ref: string; raison: 'prise' | 'collecte'; message: string };
  /** Un crédit (échéance, carte cadeau, avoir) : la référence reste exigée, les champs d'avant le 27 décembre 2026. */
  pourUnCredit?: boolean;
}) {
  const [pieces] = useInvoices();
  const [ref, setRef] = useState(valeur?.ref ?? refDeLaCapture ?? '');
  const [mot, setMot] = useState(valeur?.mot ?? '');
  /* Une capture lue après coup remplit la case (on la corrige à la main). */
  useEffect(() => { if (refDeLaCapture) setRef(refDeLaCapture); }, [refDeLaCapture]);
  const horsLigne = typeof navigator !== 'undefined' && navigator.onLine === false;
  const refNette = normaliseLaReference(ref);
  const prise = useMemo(
    () => (referencePlausible(ref) ? referenceDejaPrise(ref, [...(autres ? [autres] : []), ...pieces]) : null),
    [ref, autres, pieces],
  );
  const refus = refusServeur && refusServeur.ref === refNette ? refusServeur : undefined;
  const brouillon = brouillonDuMtnNote({ ref, mot, refDeLaCapture, prise, refusee: refus?.raison ?? null, horsLigne });
  const cle = JSON.stringify(brouillon);
  useEffect(() => {
    if (JSON.stringify(valeur ?? null) !== cle) onChange(brouillon);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle]);
  const suffit = pourUnCredit ? momoSuffit(brouillon) : true;
  const id = (k: string) => `momo-${etiquette ? etiquette.replace(/\W+/g, '-') : 'x'}-${k}`;
  const nom = prise ? nomDeLaPieceQuiPorte(prise, autres?.id ?? '') : undefined;
  const titre = (
    <span style={{ fontFamily: 'var(--font-sans)', fontSize: 9.5, letterSpacing: '.16em', textTransform: 'uppercase', color: 'var(--copper-700)' }}>{NOM_DU_MTN_NOTE}</span>
  );
  const radios = onCompte && (
    <div role="radiogroup" aria-label="Le compte MTN qui a reçu l’argent" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {COMPTES_MTN.map((c) => (
        <button key={c.id} type="button" role="radio" aria-checked={compte === c.id} data-compte-mtn={c.id}
          className={`trv-palier-chip ${compte === c.id ? 'is-active' : ''}`} onClick={() => onCompte(c.id)}>
          {c.nom}
        </button>
      ))}
    </div>
  );
  if (!pourUnCredit) {
    /* LA CAISSE NE DEMANDE PLUS RIEN (27 décembre 2026) : le compte, une phrase. */
    const lue = !!refDeLaCapture && referencePlausible(refDeLaCapture);
    return (
      <div data-trace="momo" data-trace-ok="1" data-momo-a-pointer={brouillon.aPointer ? '1' : '0'}
        style={{ display: 'grid', gap: 8, background: '#FFFFFF', border: '1px solid var(--hairline)', borderRadius: 4, padding: 10 }}>
        {titre}
        {radios}
        <span role="status" data-momo-dit="info" style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--ink-soft)' }}>
          {lue
            ? `Référence lue sur sa capture : ${normaliseLaReference(refDeLaCapture)}${prise || refus ? ' · déjà vue sur une autre pièce, le pointage du soir le dira' : ''}.`
            : 'Sans référence : la ligne se pointe ce soir, sur le relevé MTN.'}
        </span>
      </div>
    );
  }
  const dit = refus
    ? { alerte: true, texte: refus.message }
    : prise
      ? { alerte: true, texte: ditLeRefus(prise.ou === 'collecte' ? 'collecte' : 'prise', nom) }
      : horsLigne
        ? { alerte: false, texte: ditLeRefus('hors-ligne') }
        : refNette && !referencePlausible(ref)
          ? { alerte: true, texte: ditLeRefus('illisible') }
          : referencePlausible(ref)
            ? { alerte: false, texte: `${lueDe(ref, refDeLaCapture) === 'capture' ? 'Lue sur sa capture. ' : ''}Référence nouvelle : elle se réserve à l’encaissement.` }
            : null;
  return (
    <div data-trace="momo" data-trace-ok={suffit ? '1' : '0'} data-momo-a-pointer={brouillon.aPointer ? '1' : '0'}
      style={{ display: 'grid', gap: 8, background: '#FFFFFF', border: `1px solid ${suffit ? 'var(--hairline)' : 'var(--copper-300)'}`, borderRadius: 4, padding: 10 }}>
      {titre}
      {radios}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 6 }}>
        <Input id={id('ref')} autoComplete="off" placeholder="Référence MTN" aria-label={`Référence MTN${etiquette ? ` · ${etiquette}` : ''}`}
          value={ref} style={cuivreSi(!!refDeLaCapture && normaliseLaReference(refDeLaCapture) === refNette && !!refNette)}
          onChange={(e) => setRef(e.target.value)} />
        <Input id={id('mot')} autoComplete="off" placeholder="Un mot : le nom de l’expéditrice" aria-label={`Un mot, sans référence${etiquette ? ` · ${etiquette}` : ''}`}
          value={mot} onChange={(e) => setMot(e.target.value)} />
      </div>
      {dit && (
        <span role={dit.alerte ? 'alert' : 'status'} data-momo-dit={dit.alerte ? 'refus' : 'info'} style={{ fontSize: 12, lineHeight: 1.5, color: dit.alerte ? 'var(--color-brique, #96412E)' : 'var(--ink-soft)' }}>
          {dit.texte}
          {(prise || refus) && (
            /* La référence refusée reste écrite à côté, marquée, pour le
               pointage (L12) : seul le mot manque. */
            <> <button type="button" className="tre-link-btn" onClick={() => document.getElementById(id('mot'))?.focus()}>Encaisser sans référence</button></>
          )}
        </span>
      )}
      {brouillon.aPointer && (
        <span style={{ fontSize: 12, lineHeight: 1.5, color: motValide(mot) ? 'var(--ink-soft)' : 'var(--color-brique, #96412E)' }}>
          {motValide(mot) ? 'À pointer ce soir : la ligne attend le pointage du soir, sur le relevé MTN.' : ditCeQuiManqueAuMtnNote(horsLigne)}
        </span>
      )}
    </div>
  );
}
