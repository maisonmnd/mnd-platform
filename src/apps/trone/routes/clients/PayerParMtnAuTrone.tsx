import { useEffect, useRef, useState } from 'react';
import { Button, Input } from '../../../../ds/components';
import { fmtMoney } from '../../../../shared/currency';
import { estUnNumeroMtn, fraisAjoutesMtn, msisdnDe, raisonDiteALaCliente } from '../../../../shared/collecte-mtn-pur';
import { SANS_SERVEUR, demandeDuTrone, statutDeLaCollecte } from '../finances/collecte-mtn';
import { useSettings } from '../../../../shared/settings';
import { tauxDe, tauxDit } from '../../../../shared/frais-des-moyens-pur';
import { quiEncaisse } from '../../../../shared/finance';

/* ══ « PAYER PAR MTN » DANS LA FENÊTRE ENCAISSER — 11 novembre 2026 ═════
   « Il faut mettre Payer par MTN » (Yéman, devant « Encaisser le rituel »).
   La demande part du Trône vers le numéro MTN de la cliente, pour CE
   rendez-vous : la fonction collecte-mtn calcule le reste de la pièce au
   serveur, la cliente valide avec son code secret, et l'argent se pose sur
   la pièce à la réponse de MTN, caisse « MTN Collection ». Le Trône
   n'écrit rien lui-même : il émet la pièce si elle manque, attend qu'elle
   soit au serveur, puis relit MTN jusqu'à la réponse.
   L'ARGENT REÇU QUE LA PORTE N'A PAS POSÉ (Portes du paiement, L07,
   2 décembre 2026) : la pièce avait été réglée ou baissée au comptoir
   entre-temps, ou annulée. Le Trône ne dit plus « soldée » : « à
   rapprocher », et la direction le range (Finances › MTN MoMo).
   REÇU, PAS ENCORE POSÉ (3 décembre 2026) : la porte n'a pas encore répondu
   (la base retente toutes les deux minutes). Le Trône relit, dit « reçu par
   MTN, la Maison le pose », et ne propose jamais de renvoyer la demande.
   DEUX RAPPELS DISTINCTS (contre-relecture V2, 10 décembre 2026) : `onRegle`
   dit « l'argent est posé » (reçu confirmé) ; `onQuitte` dit « fermer sans
   rien écrire » (à rapprocher, pas encore posé, le délai). La vente de la
   Caisse n'honore ni ne partage le pourboire sur `onQuitte`. Et « en vol »
   ne compte que les états où une demande part ou attend sa réponse : un
   délai, un reçu, un « à rapprocher » rendent la main ; le démontage aussi. */

type Etat =
  | { k: 'pret' }
  | { k: 'piece' }
  | { k: 'envoi' }
  | { k: 'attente'; reference: string; montantXof: number }
  | { k: 'recu'; montantXof: number }
  | { k: 'a-rapprocher'; montantXof: number }
  /* Reçu par MTN, rien de posé encore : `longtemps` après la dernière relecture. */
  | { k: 'a-poser'; reference: string; montantXof: number; longtemps: boolean }
  | { k: 'refuse'; dit: string }
  | { k: 'delai'; reference: string }
  | { k: 'erreur'; dit: string };

const ERREURS: Record<string, string> = {
  fermee: 'Le règlement par MTN est fermé aux clientes : il s’ouvre dans Finances › Encaissements.',
  indisponible: 'MTN ne répond pas pour l’instant. Réessayez, ou encaissez autrement.',
  numero: 'Ce numéro ne se lit pas : dix chiffres, commençant par 01.',
  annule: 'Ce rendez-vous est annulé.',
  deja_reglee: 'Cette séance est déjà réglée.',
  en_cours: 'Une demande MTN est déjà en cours pour ce rendez-vous : en attente de sa validation, ou reçue par MTN et en train de se poser.',
  a_rapprocher: 'Un paiement MTN reçu aujourd’hui pour ce rendez-vous attend d’être rapproché (Finances › MTN MoMo) : pas de seconde demande MTN.',
  personnel: 'Votre session ne permet pas d’envoyer la demande. Reconnectez-vous au Trône.',
  introuvable: 'Le rendez-vous n’est pas encore au serveur. Réessayez dans un instant.',
  trop: 'Trop de demandes d’un coup. Patientez une minute.',
  registre: 'Le registre MTN n’a pas pu être écrit. Réessayez.',
};

const ATTENTE_PIECE_MS = 2500;
const ESSAIS_PIECE = 16;
const RELECTURE_MS = 4000;
const RELECTURES = 60;

const numeroDeDepart = (tel: string | undefined): string => {
  const m = msisdnDe(tel ?? '');
  if (!m || !estUnNumeroMtn(m)) return '';
  const local = m.slice(3);
  return local.replace(/(\d{2})(?=\d)/g, '$1 ').trim();
};

/** LE CHOIX DU MOYEN (12 novembre 2026) : un serveur muet ou « indisponible »
    est une panne, le choix passe alors à FedaPay ; « fermée » dit que le
    règlement par MTN n'est pas ouvert. Un refus de la cliente n'est ni l'un
    ni l'autre. */
const PANNES_MTN = new Set(['indisponible', SANS_SERVEUR]);

export function PayerParMtnAuTrone({ rdvId, telephone, resteXof, pourboireXof, currency, emetLaPiece, onRegle, onQuitte, onOccupe, onPanne, onFerme, onReussite, libelleDuBouton, fraisOfferts }: {
  rdvId: string;
  /** LES FRAIS MTN OFFERTS (Portes du paiement, VS, 16 décembre 2026) :
      `rdv`, la direction les a offerts sur la fiche du rendez-vous (le
      serveur relit la marque) ; `comptoir`, la direction coche « Offrir les
      frais » dans la vente (le serveur vérifie sa session). Le serveur
      décide : sa réponse dit s'il les a offerts. */
  fraisOfferts?: 'rdv' | 'comptoir' | null;
  telephone?: string;
  resteXof: number;
  pourboireXof: number;
  currency: string;
  /** Émet la pièce du rendez-vous si elle manque ; faux quand elle ne peut pas
      naître. La vente de la Caisse (V2) relit d'abord le serveur : elle
      répond en promesse. */
  emetLaPiece: () => { ok: boolean; erreur?: string } | Promise<{ ok: boolean; erreur?: string }>;
  /** L'ARGENT EST POSÉ (reçu confirmé par MTN et posé sur la pièce) : l'appelant peut honorer et fermer. */
  onRegle: () => void;
  /** FERMER SANS RIEN ÉCRIRE (à rapprocher, reçu pas encore posé, délai) : rien n'est encaissé. Absent : `onRegle`. */
  onQuitte?: () => void;
  /** Ce que dit le bouton qui envoie (la vente : « Encaisser 25 400 F », M06). */
  libelleDuBouton?: string;
  /** Une demande part ou attend sa réponse : on ne bascule plus. Retombe au démontage. */
  onOccupe?: (occupe: boolean) => void;
  onPanne?: () => void;
  onFerme?: () => void;
  onReussite?: () => void;
}) {
  const [numero, setNumero] = useState(() => numeroDeDepart(telephone));
  const [etat, setEtat] = useState<Etat>({ k: 'pret' });
  const vivant = useRef(true);
  useEffect(() => () => { vivant.current = false; }, []);
  /* EN VOL : la demande part ou attend sa réponse, ou l'argent est entre MTN
     et la pièce (reçu, à poser, à rapprocher : L07, l'appelant reste retenu
     jusqu'à « Fermer », qui le libère par `onRegle` ou `onQuitte`). Le DÉLAI
     n'y est plus (contre-relecture V2, constat 2) : rien n'a bougé, et il a
     ses sorties, « Relire » et « Fermer ». */
  const occupeLa = etat.k === 'piece' || etat.k === 'envoi' || etat.k === 'attente' || etat.k === 'a-poser' || etat.k === 'recu' || etat.k === 'a-rapprocher';
  useEffect(() => { onOccupe?.(occupeLa); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [occupeLa]);
  /* Le panneau démonté rend la main : « en vol » ne survit pas au panneau. */
  useEffect(() => () => { onOccupe?.(false); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const lu = msisdnDe(numero);
  const mtn = !!lu && estUnNumeroMtn(lu);
  const occupe = etat.k === 'piece' || etat.k === 'envoi' || etat.k === 'attente';
  /* LES 1,6 % DE MTN, AJOUTÉS POUR ELLE (20 novembre 2026), comme le serveur les compte. */
  /* Le taux de Paramètres › Paiements (22 novembre 2026), celui que le serveur lit aussi. */
  const [reglages] = useSettings();
  const tauxMtn = tauxDe(reglages.frais, 'mtnAjoutePct');
  const frais = fraisOfferts ? 0 : fraisAjoutesMtn(resteXof + Math.max(0, pourboireXof), tauxMtn);
  const total = resteXof + Math.max(0, pourboireXof) + frais;
  /* Le serveur n'a pas offert les frais qu'on lui demandait : il le dit, la vente le dit. */
  const [avisDesFrais, setAvisDesFrais] = useState<string | null>(null);

  const relis = async (reference: string) => {
    let aPoserXof: number | null = null;
    for (let i = 0; i < RELECTURES && vivant.current; i++) {
      await new Promise((ok) => window.setTimeout(ok, RELECTURE_MS));
      const s = await statutDeLaCollecte(reference);
      if (!vivant.current) return;
      if (s.etat === 'recu') { setEtat({ k: 'recu', montantXof: s.montantXof ?? total }); return; }
      if (s.etat === 'a-rapprocher') { setEtat({ k: 'a-rapprocher', montantXof: s.montantXof ?? total }); return; }
      if (s.etat === 'refuse') { setEtat({ k: 'refuse', dit: raisonDiteALaCliente(s.raison) }); return; }
      /* Reçu par MTN, pas encore posé : on relit encore, sans rien proposer de renvoyer. */
      if (s.etat === 'a-poser') { aPoserXof = s.montantXof ?? total; setEtat({ k: 'a-poser', reference, montantXof: aPoserXof, longtemps: false }); }
    }
    if (!vivant.current) return;
    setEtat(aPoserXof !== null ? { k: 'a-poser', reference, montantXof: aPoserXof, longtemps: true } : { k: 'delai', reference });
  };

  const envoie = async () => {
    if (!lu) { setEtat({ k: 'erreur', dit: ERREURS.numero }); return; }
    setEtat({ k: 'piece' });
    const p = await emetLaPiece();
    if (!vivant.current) return;
    if (!p.ok) { setEtat({ k: 'erreur', dit: `La facture ne peut pas être émise : ${p.erreur ?? 'raison inconnue'}.` }); return; }
    /* LA PIÈCE MONTE AU SERVEUR PAR LA SYNCHRO : on redemande tant qu'elle
       n'y est pas, quelques secondes au plus. */
    setAvisDesFrais(null);
    for (let i = 0; i < ESSAIS_PIECE && vivant.current; i++) {
      /* « Offrir les frais » de la vente : le nom de qui les offre voyage ; le serveur, lui, relit sa session. */
      const r = await demandeDuTrone(rdvId, lu, pourboireXof, fraisOfferts === 'comptoir' ? { fraisOfferts: true, offertsPar: quiEncaisse() ?? 'la direction' } : undefined);
      if (!vivant.current) return;
      if (r.reference) {
        onReussite?.();
        if (fraisOfferts && !r.fraisOfferts) {
          setAvisDesFrais(r.fraisOffertsRefuses
            ? 'Le serveur n’a pas offert les frais : seule une session de la direction les offre. La demande est partie frais MTN compris.'
            : 'Le serveur n’a pas offert les frais : la marque du rendez-vous ne lui est pas encore arrivée. La demande est partie frais MTN compris.');
        }
        /* L'inverse (VS, m1) : la vente comptait les frais, le serveur a lu une marque scellée sur le rendez-vous. Le montant suit le sien. */
        if (!fraisOfferts && r.fraisOfferts) {
          setAvisDesFrais('Le serveur a offert les frais MTN (marque du rendez-vous) : la demande part sans les 1,6 %.');
        }
        if (r.etat === 'refuse') { setEtat({ k: 'refuse', dit: raisonDiteALaCliente(r.raison) }); return; }
        setEtat({ k: 'attente', reference: r.reference, montantXof: r.montantXof ?? total });
        void relis(r.reference);
        return;
      }
      const code = r.erreur ?? '';
      if (code !== 'sans_piece' && code !== 'introuvable') {
        setEtat({ k: 'erreur', dit: ERREURS[code] ?? code ?? 'La demande n’a pas pu partir.' });
        if (PANNES_MTN.has(code)) onPanne?.();
        if (code === 'fermee') onFerme?.();
        return;
      }
      setEtat({ k: 'envoi' });
      await new Promise((ok) => window.setTimeout(ok, ATTENTE_PIECE_MS));
    }
    if (vivant.current) setEtat({ k: 'erreur', dit: 'La facture n’est pas encore arrivée au serveur. Vérifiez « Synchronisé » en haut, puis réessayez.' });
  };

  const BLOC = { background: 'var(--color-indigo)', color: 'var(--color-ivoire)', borderRadius: 'var(--radius-md)', padding: 12, fontFamily: 'var(--font-sans)', fontSize: 13, lineHeight: 1.5, display: 'grid', gap: 8 } as const;

  if (etat.k === 'recu') {
    return (
      <div style={BLOC} role="status">
        <span>Réglé par MTN · {fmtMoney(etat.montantXof, currency)} → caisse « MTN Collection ». La pièce est soldée, rien d’autre à encaisser.</span>
        <Button variant="copper" onClick={onRegle}>Fermer</Button>
      </div>
    );
  }
  if (etat.k === 'a-rapprocher') {
    return (
      <div style={BLOC} role="alert">
        <span>Reçu par MTN · {fmtMoney(etat.montantXof, currency)}, mais rien n’est posé sur la pièce : elle avait été réglée, baissée ou annulée entre-temps. L’argent est à rapprocher (Finances › MTN MoMo). N’encaissez pas une seconde fois sans avoir vérifié.</span>
        {/* Rien n'est posé : fermer, sans rien écrire (jamais `onRegle`). */}
        <Button variant="copper" onClick={onQuitte ?? onRegle}>Fermer</Button>
      </div>
    );
  }
  if (etat.k === 'a-poser') {
    const { reference, montantXof } = etat;
    return (
      <div style={BLOC} role={etat.longtemps ? 'alert' : 'status'} aria-live="polite">
        {etat.longtemps
          ? <span>Reçu par MTN · {fmtMoney(montantXof, currency)}, pas encore posé sur la pièce. N’encaissez rien d’autre et ne renvoyez pas de demande : la base réessaie toutes les deux minutes, et la direction le voit dans Finances › MTN MoMo.</span>
          : <span>Reçu par MTN · {fmtMoney(montantXof, currency)}. La Maison le pose sur la pièce, un instant… N’encaissez rien d’autre.</span>}
        {etat.longtemps && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button variant="copper" onClick={() => { setEtat({ k: 'a-poser', reference, montantXof, longtemps: false }); void relis(reference); }}>Relire</Button>
            {/* Pas encore posé : fermer sans rien écrire ; la base posera, la pièce le montrera. */}
            <Button variant="ghost-invert" onClick={onQuitte ?? onRegle}>Fermer</Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={BLOC}>
      <span>
        La demande part sur son téléphone : <b>{fmtMoney(total, currency)}</b>
        {pourboireXof > 0 ? `, dont ${fmtMoney(pourboireXof, currency)} de pourboire` : ''}
        {fraisOfferts
          ? <span data-mtn-au-trone="frais-offerts">, frais MTN offerts par la Maison{fraisOfferts === 'rdv' ? ' (sur son rendez-vous)' : ''}</span>
          : <>, frais MTN de {tauxDit(tauxMtn)} % compris ({fmtMoney(frais, currency)})</>}. Elle valide avec son code secret.
      </span>
      {avisDesFrais && <span role="alert" data-mtn-au-trone="frais-pas-offerts">{avisDesFrais}</span>}
      {(etat.k === 'pret' || etat.k === 'erreur' || etat.k === 'refuse' || etat.k === 'delai') && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <Input value={numero} onChange={(e) => setNumero(e.target.value)} inputMode="tel" placeholder="Son numéro MTN, 01 …" aria-label="Numéro MTN de la cliente" style={{ maxWidth: 200 }} />
          <Button variant="copper" disabled={occupe || !lu} onClick={() => { void envoie(); }}>
            {etat.k === 'pret' ? (libelleDuBouton ?? 'Envoyer la demande MTN') : 'Renvoyer la demande'}
          </Button>
        </div>
      )}
      {lu && !mtn && etat.k === 'pret' && <span style={{ color: 'var(--copper-200)' }}>Ce numéro ne semble pas MTN : vérifiez-le avant d’envoyer.</span>}
      {etat.k === 'piece' && <span aria-live="polite">La facture se prépare…</span>}
      {etat.k === 'envoi' && <span aria-live="polite">La facture monte au serveur, la demande part dans un instant…</span>}
      {etat.k === 'attente' && <span aria-live="polite">Demande envoyée : {fmtMoney(etat.montantXof, currency)}. Qu’elle valide sur son téléphone ; rien ne s’affiche ? *880# puis « Mes approbations ».</span>}
      {etat.k === 'delai' && (
        <span style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'baseline' }}>
          <span>Pas encore de réponse de MTN. La ligne apparaîtra dans Finances › Encaissements dès que MTN confirme ; la base la pose alors sur la pièce.</span>
          {/* LE DÉLAI A UNE SORTIE (contre-relecture V2) : fermer sans rien écrire, ou relire. */}
          <button type="button" className="tre-link-btn" style={{ color: 'var(--copper-200)' }} onClick={() => { setEtat({ k: 'attente', reference: etat.reference, montantXof: total }); void relis(etat.reference); }}>Relire</button>
          <button type="button" className="tre-link-btn" style={{ color: 'var(--copper-200)' }} data-mtn-au-trone="fermer-le-delai" onClick={onQuitte ?? onRegle}>Fermer</button>
        </span>
      )}
      {etat.k === 'refuse' && <span role="alert">Refusé : {etat.dit}</span>}
      {etat.k === 'erreur' && <span role="alert">{etat.dit}</span>}
    </div>
  );
}
