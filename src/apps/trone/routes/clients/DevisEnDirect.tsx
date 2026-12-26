import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, demande, toast } from '../../../../ds/components';
import { useEstDirection } from '../_vie';
import { QrSvg } from '../../../../ds/qr';
import { useInvoices, type Invoice } from '../../../../shared/finance';
import { uid } from '../../../../shared/store';
import { appointmentsStore, type Appointment } from '../../../../shared/agenda';
import type { Service } from '../../../../shared/catalog';
import { useClients } from '../../../../shared/clients';
import { useStaff } from '../../../../shared/auth';
import { cheminDeLaConversation } from '../../../../shared/conversations';
import { nomDuSoinDit } from '../../../../shared/en-clair-pur';
import { jetonDuDevis, type ModeleDuDevis, type OffreDuDevis, type OptionDuDevis } from '../../../../shared/devis-en-direct';
import { settingsStore } from '../../../../shared/settings';

/** CE QUE LE COMPOSEUR TIENT EN MAIN, pour l'aperçu du module (3 décembre 2026). */
export type OffreEnCours = {
  modeles: ModeleDuDevis[];
  options: OptionDuDevis[];
  conseille: string;
  deductionXof: number;
  places: { jour: string; heure: string }[];
  mot: string;
};

/** LES PROPOSITIONS DE L'ASSISTANT (le module, choix D4) : des identifiants
    du catalogue ; les prix restent ceux du Trône pour SA tête. `cle` change à
    chaque lecture, pour qu'une même proposition puisse revenir. */
export type SuggestionDuDevis = { cle: number; modeles: readonly string[]; options: readonly string[] };

/* ══ LE DEVIS EN DIRECT, AU TRÔNE — 22 novembre 2026 ════════════════════
   « Le même système de connexion automatique entre le Trône et les portables
   de nos clients pour faire les devis » (Yéman). Maquette
   FCTFNSr748gq1ecEHxhDMj, lot 1. Ce panneau se tient dans la fenêtre du
   rendez-vous, à côté du règlement : le maître compose devant elle.

   CE QU'IL COMPOSE, ET RIEN D'AUTRE :
   · les MODÈLES qu'il propose (deux ou trois, avec leur prix pour SA tête —
     le calcul est celui du Trône, `prixDuService`), dont un conseillé ;
   · les OPTIONS du catalogue, à leur prix : « Proposer » la laisse choisir,
     « Inclure » la met d'office (offerte sur sa pièce) ;
   · son mot, sous le devis ;
   · la consultation déjà réglée, s'il y a lieu : elle se déduit une fois ;
   · les PLACES qu'il propose — deux ou trois moments, pas un calendrier
     entier. La cliente ne choisit que parmi elles, et la fonction le
     vérifie. (Le calendrier des disponibilités viendra quand la Maison
     aura dit, passation : « la place sans acompte se libère-t-elle ».)

   LA PIÈCE NAÎT ICI, VIDE DE LIGNES. Son prix se chiffre chez elle, au
   « Valider », par la fonction : une pièce qui porterait déjà trois modèles
   vaudrait trois fois le devis. */
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const francs = (x: number): string => `${Math.round(x).toLocaleString('fr-FR').replace(/ | /g, ' ')} F`;
const jourDit = (iso: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return `${JOURS[d.getDay()]} ${Number(m[3]) === 1 ? '1er' : Number(m[3])} ${MOIS[Number(m[2]) - 1]} ${m[1]}`;
};
const aujourdhui = (): string => new Date().toISOString().slice(0, 10);
/** « 14 h 05 » : l'heure d'un instant, à l'horloge du poste. */
const heureDite = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${String(d.getHours()).padStart(2, '0')} h ${String(d.getMinutes()).padStart(2, '0')}`;
};

/** L'adresse que porte le bouton de son message (payer.html?tg=d-<jeton>). */
export const adresseDuDevis = (jeton: string): string => {
  const u = new URL(window.location.href);
  return `${u.origin}${u.pathname.replace(/[^/]*$/, '')}payer.html?tg=d-${jeton}`;
};

export function DevisEnDirect({ appt, services, prixDuService, ouvertDAbord, sansPrix, suggestion, onOffre }: {
  appt: Appointment;
  services: readonly Service[];
  prixDuService: (sv: Service) => number;
  /* La fenêtre « En direct » (23 novembre 2026) l'ouvre déjà : on y vient pour
     composer, un toucher de moins. Dans « Encaisser », il reste replié. */
  ouvertDAbord?: boolean;
  /** LE MAÎTRE QUI NE VOIT PAS LES PRIX (le module, choix D3, 3 décembre
      2026) : il compose sans un montant à l'écran ; « Prêt pour l'accueil »
      pose le devis sur le rendez-vous (`devisARelire`), et l'accueil le relit
      puis l'envoie. Rien ne part vers elle avant. */
  sansPrix?: boolean;
  /** Ce que l'assistant propose : posé comme si on l'avait touché. */
  suggestion?: SuggestionDuDevis;
  /** L'aperçu du module lit ce qui est composé, à chaque changement. */
  onOffre?: (o: OffreEnCours) => void;
}) {
  const [pieces, setPieces] = useInvoices();
  const [clients] = useClients();
  const moi = useStaff();
  const navigate = useNavigate();
  const aRelire = appt.devisARelire;
  const [ouvert, setOuvert] = useState(!!ouvertDAbord);
  /* Un devis à relire s'ouvre de lui-même : on vient pour lui. */
  useEffect(() => { if (aRelire) setOuvert(true); }, [aRelire?.le]);
  const [cherche, setCherche] = useState('');
  const [modeles, setModeles] = useState<ModeleDuDevis[]>(() => aRelire?.offre.modeles ?? []);
  const [options, setOptions] = useState<OptionDuDevis[]>(() => aRelire?.offre.options ?? []);
  const [conseille, setConseille] = useState(() => aRelire?.offre.modeleConseille ?? '');
  const [mot, setMot] = useState(() => aRelire?.offre.mot ?? '');
  const [deduction, setDeduction] = useState(() => (aRelire?.offre.deductionXof ? String(aRelire.offre.deductionXof) : ''));
  /* L'ACOMPTE À SA MAIN (Yéman, 26 décembre 2026) : le taux de CE devis, entier de 0 à 100 ; le taux des Paramètres
     (30 % par défaut) tant qu'on n'y touche pas. Un devis à relire garde celui du maître. */
  const tauxDesParametres = Math.max(0, Math.min(100, Number(settingsStore.get().onlineDepositPct) || 0));
  const [acompte, setAcompte] = useState(() => String(Number.isFinite(aRelire?.offre.acomptePct) ? aRelire!.offre.acomptePct : tauxDesParametres));
  const acomptePct = Math.max(0, Math.min(100, Math.round(Number(acompte) || 0)));
  const [places, setPlaces] = useState<{ jour: string; heure: string }[]>(() => aRelire?.offre.places ?? []);
  const [jour, setJour] = useState(appt.date ?? aujourdhui());
  const [heure, setHeure] = useState('10 h');
  const [qrVu, setQrVu] = useState(false);
  /* SUPPRIMER UN DEVIS (3 décembre 2026, « créer le bouton supprimer un
     devis », Yéman). Un devis envoyé est une pièce : la base n'en laisse
     l'effacement qu'à la direction (0264), le bouton aussi. Un devis encore
     à relire n'est qu'une marque sur le rendez-vous : toute l'équipe l'ôte. */
  const estDirection = useEstDirection();
  const retireLaMarque = () => appointmentsStore.set((prev) => prev.map((a) => {
    if (a.id !== appt.id) return a;
    const { devisARelire: _retire, ...reste } = a;
    void _retire;
    return reste;
  }));
  const supprimeLeBrouillon = async () => {
    if (!await demande({
      quoi: 'Devis en direct',
      titre: 'Supprimer ce devis ?',
      dit: 'Il quitte la file : ni l’accueil ni elle ne le verront.',
      accepter: 'Supprimer le devis',
      refuser: 'Garder le devis',
    })) return;
    if (aRelire) retireLaMarque();
    setModeles([]); setOptions([]); setConseille(''); setMot(''); setDeduction(''); setAcompte(String(tauxDesParametres)); setPlaces([]);
    toast('Devis supprimé.');
  };
  /** Un montant à l'écran, sauf pour qui ne voit pas les prix. */
  const prixDit = (x: number): string => (sansPrix ? '' : francs(x));

  /* Le devis déjà parti pour ce rendez-vous : on ne le recompose pas. */
  const parti = useMemo(
    () => pieces.find((p) => p.apptId === appt.id && p.kind === 'devis' && !!p.lienDuDevis) ?? null,
    [pieces, appt.id],
  );

  const prixs = useMemo(() => {
    const m = new Map<string, { xof: number; dureeMin: number }>();
    for (const sv of services) {
      if (sv.archived) continue;
      m.set(sv.id, { xof: Math.max(0, Math.round(prixDuService(sv))), dureeMin: Math.round(Number((sv as { durationMin?: number }).durationMin) || 0) });
    }
    return m;
  }, [services, prixDuService]);

  const trouvees = useMemo(() => {
    const q = cherche.trim().toLowerCase();
    return [...prixs.entries()]
      .map(([id, p]) => {
        const sv = services.find((s) => s.id === id);
        /* `nom` reste nu : il s'écrit dans le devis. `dit` ne sert qu'à
           l'écran, avec les mots en clair ; on trouve aussi par eux. */
        return { id, nom: sv?.name ?? id, dit: sv ? nomDuSoinDit(sv) : id, ...p };
      })
      .filter((s) => !q || s.dit.toLowerCase().includes(q))
      .slice(0, 24);
  }, [prixs, services, cherche]);

  const enModele = (id: string, nom: string) => {
    if (modeles.some((m) => m.id === id)) return;
    const p = prixs.get(id); if (!p) return;
    setModeles((v) => [...v.slice(0, 2), { id, nom, xof: p.xof, dureeMin: p.dureeMin }]);
    if (!conseille) setConseille(id);
  };
  const enOption = (id: string, nom: string) => {
    if (options.some((o) => o.id === id)) return;
    const p = prixs.get(id); if (!p) return;
    setOptions((v) => [...v, { id, nom, xof: p.xof, dureeMin: p.dureeMin, etat: 'proposee' }]);
  };
  const retourneLOption = (id: string) => setOptions((v) => v.map((o) => (o.id === id ? { ...o, etat: o.etat === 'incluse' ? 'proposee' : 'incluse' } : o)));

  /* L'ASSISTANT A PROPOSÉ (choix D4) : ses modèles et ses options remplacent
     ce qui était composé, chacun à SON prix pour cette tête. On relit avant
     d'envoyer. */
  const derniereSuggestion = useRef(0);
  useEffect(() => {
    if (!suggestion || suggestion.cle === derniereSuggestion.current) return;
    derniereSuggestion.current = suggestion.cle;
    const nomDe = (id: string) => services.find((s) => s.id === id)?.name ?? id;
    const mods: ModeleDuDevis[] = [];
    for (const id of suggestion.modeles) {
      const p = prixs.get(id);
      if (p && !mods.some((m) => m.id === id) && mods.length < 3) mods.push({ id, nom: nomDe(id), xof: p.xof, dureeMin: p.dureeMin });
    }
    const opts: OptionDuDevis[] = [];
    for (const id of suggestion.options) {
      const p = prixs.get(id);
      if (p && !mods.some((m) => m.id === id) && !opts.some((o) => o.id === id)) opts.push({ id, nom: nomDe(id), xof: p.xof, dureeMin: p.dureeMin, etat: 'proposee' });
    }
    setModeles(mods);
    setOptions(opts);
    setConseille(mods[0]?.id ?? '');
    setOuvert(true);
  }, [suggestion, prixs, services]);

  /* L'aperçu du module suit chaque geste. */
  useEffect(() => {
    onOffre?.({ modeles, options, conseille, deductionXof: Number(deduction.replace(/\D/g, '') || 0), places, mot: mot.trim() });
  }, [modeles, options, conseille, deduction, places, mot, onOffre]);

  const envoyer = () => {
    if (!modeles.length) { toast('Proposez au moins un modèle : c’est ce qu’elle choisira.'); return; }
    const jeton = jetonDuDevis(crypto.getRandomValues(new Uint8Array(14)));
    const quand = new Date().toISOString();
    const offre: OffreDuDevis = {
      modeleConseille: conseille || modeles[0].id,
      modeles,
      options,
      ...(mot.trim() ? { mot: mot.trim() } : {}),
      places,
      /* L'ACOMPTE (23 novembre 2026) : le taux réglé au Trône, 30 % par
         défaut ; depuis le 26 décembre 2026, celui que le maître pose pour ce
         devis. Il part avec l'offre ; la fonction le relit pour dire ce
         qu'elle doit. */
      acomptePct,
      ...(Number(deduction.replace(/\D/g, '') || 0) > 0 ? { deductionXof: Number(deduction.replace(/\D/g, '')) } : {}),
    };
    /* LE MAÎTRE SANS LES PRIX (choix D3) : le devis attend l'accueil, sur
       son rendez-vous. Aucune pièce, aucun lien : rien ne part vers elle. */
    if (sansPrix) {
      appointmentsStore.set((prev) => prev.map((a) => (a.id === appt.id
        ? { ...a, devisARelire: { offre, ...(moi?.name ? { par: moi.name } : {}), le: quand } }
        : a)));
      toast('Prêt pour l’accueil : il relit le devis, puis l’envoie.');
      return;
    }
    /* L'accueil envoie ce qu'un maître a composé : la marque s'efface. */
    if (aRelire) {
      appointmentsStore.set((prev) => prev.map((a) => {
        if (a.id !== appt.id) return a;
        const { devisARelire: _relu, ...reste } = a;
        void _relu;
        return reste;
      }));
    }
    const inv: Invoice = {
      id: uid(), branchId: appt.branchId, kind: 'devis',
      number: `D-${aujourdhui().replace(/-/g, '')}-${jeton.slice(0, 4).toUpperCase()}`,
      clientId: appt.clientId, clientName: appt.clientName, date: aujourdhui(),
      lines: [], globalDiscountPct: 0, theme: 'Aube', status: 'envoyée',
      apptId: appt.id, master: appt.master,
      remisLe: quand, auFauteuil: { le: quand },
      lienDuDevis: { jeton, creeLe: quand, envoyeLe: quand },
      devisDuFauteuil: offre,
    };
    setPieces((prev) => [inv, ...prev]);
    setOuvert(false);
    toast(`Devis prêt · ${francs(modeles.reduce((s, m) => Math.min(s, m.xof), Number.MAX_SAFE_INTEGER))} et plus. Son lien est prêt à copier.`);
  };

  const cliente = clients.find((c) => c.id === appt.clientId);
  const prenomDElle = (cliente?.name ?? appt.clientName ?? '').trim().split(/\s+/)[0] ?? '';

  if (parti?.lienDuDevis) {
    const lien = parti.lienDuDevis;
    const adresse = adresseDuDevis(lien.jeton);
    /* Un acompte réglé en ligne : de l'argent est entré. La pièce s'efface
       alors dans Factures & devis, avec son motif (la règle des pièces payées). */
    const acompteRegle = lien.paiement?.moyen === 'en-ligne' || (parti.payments ?? []).length > 0;
    const supprimeLeDevis = async () => {
      if (!await demande({
        quoi: 'Devis en direct',
        titre: `Supprimer le devis ${parti.number} ?`,
        dit: 'Il quitte la file et les Factures & devis. Son lien ne s’ouvre plus chez elle : sa page dira que ce devis n’est plus là.',
        scelle: 'Rien ne pourra le rétablir, sauf une sauvegarde antérieure à aujourd’hui.',
        accepter: 'Supprimer le devis',
        refuser: 'Garder le devis',
        dur: true,
      })) return;
      setPieces((prev) => prev.filter((i) => i.id !== parti.id));
      toast('Devis supprimé : son lien ne s’ouvre plus.');
    };
    const versSonFil = cheminDeLaConversation(cliente?.phone,
      `Bonjour${prenomDElle ? ` ${prenomDElle}` : ''}, voici votre devis de la Maison MND : ${adresse} Choisissez votre modèle et vos options, puis validez.`);
    const etat = parti.status === 'confirmé' ? 'Place choisie' : parti.status === 'acceptée' ? 'Devis accepté' : lien.valideLe ? 'Choix validés' : lien.ouvertLe ? 'Devis ouvert' : 'Devis envoyé';
    return (
      <section aria-label="Le devis en direct" style={{ border: '1px solid var(--line, #E5D8C6)', borderRadius: 8, padding: '12px 14px', display: 'grid', gap: 8, background: 'var(--paper, #FFFDF9)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
          <span style={{ font: '500 11px Jost, system-ui, sans-serif', letterSpacing: '.18em', textTransform: 'uppercase', color: 'var(--copper, #9A6036)' }}>Le devis en direct</span>
          <span style={{ fontSize: 13 }}>{etat}</span>
        </div>
        <p style={{ margin: 0, fontSize: 13 }} className="mnd-muted">
          {lien.place ? `Place choisie : ${jourDit(lien.place.jour)}, ${lien.place.heure}.` : lien.accepteLe ? 'Le devis est accepté : elle choisit sa place sur son téléphone.' : lien.valideLe ? 'Ses choix sont arrêtés : elle lit son devis une dernière fois.' : lien.ouvertLe ? 'Elle a ouvert son devis : elle choisit son modèle.' : 'Son lien est prêt : sur son WhatsApp, ou par son QR au fauteuil.'}
        </p>
        {parti.choixDeLaCliente?.modele && (
          <p style={{ margin: 0, fontSize: 13 }}>Elle a retenu <b>{parti.devisDuFauteuil?.modeles.find((m) => m.id === parti.choixDeLaCliente?.modele)?.nom ?? 'un modèle'}</b>.</p>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {/* SUR SON WHATSAPP, OU AU FAUTEUIL (le module, 3 décembre 2026) :
              Conversations s'ouvre sur son fil, le message posé ; il part du
              numéro de la Maison quand on l'envoie. Ou son QR, qu'elle scanne. */}
          {versSonFil && !lien.ouvertLe && (
            <Button size="sm" variant="indigo" onClick={() => navigate(versSonFil)}>Envoyer sur son WhatsApp</Button>
          )}
          <Button size="sm" variant="ghost" aria-pressed={qrVu} onClick={() => setQrVu((v) => !v)}>{qrVu ? 'Cacher le QR' : 'Son QR, au fauteuil'}</Button>
          <Button size="sm" variant="ghost" onClick={() => { void navigator.clipboard.writeText(adresse).then(() => toast('Lien du devis copié : collez-le dans sa conversation.')).catch(() => toast(adresse, 9000)); }}>Copier son lien</Button>
          <a className="mnd-btn mnd-btn--ghost mnd-btn--sm" href={adresse} target="_blank" rel="noreferrer">Ouvrir comme elle</a>
        </div>
        {qrVu && (
          <div style={{ display: 'grid', justifyItems: 'center', gap: 6, paddingTop: 4 }}>
            <QrSvg valeur={adresse} style={{ width: 220, height: 220, display: 'block' }} dit={`Le QR du devis de ${prenomDElle || 'la cliente'}`} />
            <span className="mnd-muted" style={{ fontSize: 12 }}>Elle le scanne avec l’appareil photo : son devis s’ouvre.</span>
          </div>
        )}
        {estDirection && !acompteRegle && (
          <button type="button" className="tre-link-btn tre-link-btn--danger" data-devis="supprimer" style={{ justifySelf: 'start' }}
            onClick={() => { void supprimeLeDevis(); }}>Supprimer ce devis</button>
        )}
        {estDirection && acompteRegle && (
          <span className="mnd-muted" style={{ fontSize: 12 }}>Un acompte est réglé : ce devis s’efface dans Factures & devis, avec son motif.</span>
        )}
        {!estDirection && (
          <span className="mnd-muted" style={{ fontSize: 12 }}>Un devis envoyé ne se supprime que par la direction.</span>
        )}
      </section>
    );
  }

  return (
    <section aria-label="Le devis en direct" style={{ border: '1px solid var(--line, #E5D8C6)', borderRadius: 8, padding: '12px 14px', display: 'grid', gap: 10, background: 'var(--paper, #FFFDF9)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <span style={{ font: '500 11px Jost, system-ui, sans-serif', letterSpacing: '.18em', textTransform: 'uppercase', color: 'var(--copper, #9A6036)' }}>Le devis en direct</span>
        <span style={{ fontSize: 13 }} className="mnd-muted">elle le reçoit sur son téléphone</span>
      </div>
      {/* À RELIRE (choix D3) : composé par un maître sans les prix. L'accueil
          le relit ici, prix compris, puis l'envoie ; le maître peut encore le
          changer tant qu'il n'est pas parti. */}
      {aRelire && (
        <p data-devis="a-relire" style={{ margin: 0, fontSize: 13, padding: '8px 10px', borderRadius: 4, background: 'var(--copper-50, #F7EEE4)', border: '1px solid var(--copper-300, #E9D3BC)' }}>
          {sansPrix
            ? `Prêt pour l’accueil depuis ${heureDite(aRelire.le)} : il relit le devis, puis l’envoie. Vous pouvez encore le changer.`
            : `Composé par ${aRelire.par ?? 'un maître'} à ${heureDite(aRelire.le)} : relisez les prix, puis envoyez.`}
        </p>
      )}
      {!ouvert ? (
        <Button size="sm" variant="indigo" onClick={() => setOuvert(true)}>Composer son devis</Button>
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
            <span className="mnd-muted">Chercher dans le catalogue</span>
            <input value={cherche} onChange={(e) => setCherche(e.target.value)} placeholder="DÀNDÀN, reprise, styling…"
              style={{ border: '1px solid var(--line, #E5D8C6)', borderRadius: 4, padding: '6px 9px', font: 'inherit', fontSize: 14 }} />
          </label>
          <div style={{ display: 'grid', gap: 0, maxHeight: 220, overflowY: 'auto' }}>
            {trouvees.map((sv) => (
              <div key={sv.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', borderBottom: '1px solid var(--line, #EDE4D6)', padding: '5px 0', fontSize: 12.5 }}>
                <span>{sv.dit} <span className="mnd-muted">{prixDit(sv.xof)}</span></span>
                <span style={{ display: 'flex', gap: 4 }}>
                  <Button size="sm" variant="ghost" disabled={modeles.some((m) => m.id === sv.id) || modeles.length >= 3} onClick={() => enModele(sv.id, sv.nom)}>Un modèle</Button>
                  <Button size="sm" variant="ghost" disabled={options.some((o) => o.id === sv.id)} onClick={() => enOption(sv.id, sv.nom)}>Une option</Button>
                </span>
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gap: 3 }}>
            <span className="mnd-muted" style={{ fontSize: 11 }}>Les modèles qu'elle choisira</span>
            {modeles.length === 0 && <span style={{ fontSize: 12.5 }} className="mnd-muted">Aucun pour l’instant.</span>}
            {modeles.map((m) => (
              <div key={m.id} style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12.5 }}>
                <button type="button" className="mnd-link" onClick={() => { setModeles((v) => v.filter((x) => x.id !== m.id)); if (conseille === m.id) setConseille(modeles.find((x) => x.id !== m.id)?.id ?? ''); }}>Retirer</button>
                <span>{m.nom}{sansPrix ? '' : ` · ${francs(m.xof)}`}</span>
                <Button size="sm" variant={conseille === m.id ? 'indigo' : 'ghost'} onClick={() => setConseille(m.id)}>{conseille === m.id ? 'Conseillé' : 'Conseiller'}</Button>
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gap: 3 }}>
            <span className="mnd-muted" style={{ fontSize: 11 }}>Les options, du catalogue</span>
            {options.length === 0 && <span style={{ fontSize: 12.5 }} className="mnd-muted">Aucune pour l’instant.</span>}
            {options.map((o) => (
              <div key={o.id} style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12.5, flexWrap: 'wrap' }}>
                <button type="button" className="mnd-link" onClick={() => setOptions((v) => v.filter((x) => x.id !== o.id))}>Retirer</button>
                <span>{o.nom}{sansPrix ? '' : ` · ${francs(o.xof)}`}</span>
                <Button size="sm" variant={o.etat === 'incluse' ? 'indigo' : 'ghost'} onClick={() => retourneLOption(o.id)}>{o.etat === 'incluse' ? 'Comprise' : 'Proposer'}</Button>
              </div>
            ))}
          </div>

          <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
            <span className="mnd-muted">Un mot pour elle</span>
            <input value={mot} onChange={(e) => setMot(e.target.value)} maxLength={120} placeholder="Venez les locks lavées."
              style={{ border: '1px solid var(--line, #E5D8C6)', borderRadius: 4, padding: '6px 9px', font: 'inherit', fontSize: 14 }} />
          </label>

          {/* Un montant : l'accueil le pose à la relecture, pas le maître sans les prix. */}
          {!sansPrix && (
          <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
            <span className="mnd-muted">Sa consultation déjà réglée, en francs (facultatif)</span>
            <input inputMode="numeric" value={deduction} onChange={(e) => setDeduction(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="15 000"
              style={{ border: '1px solid var(--line, #E5D8C6)', borderRadius: 4, padding: '6px 9px', font: 'inherit', fontSize: 14, width: 140 }} />
          </label>
          )}

          {/* L'ACOMPTE À SA MAIN (26 décembre 2026) : le taux de ce devis, sur ce qu'elle paiera. */}
          {!sansPrix && (
          <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
            <span className="mnd-muted">L’acompte demandé à son oui, en pour cent ({tauxDesParametres} % aux Paramètres)</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input inputMode="numeric" data-acompte-pct="" value={acompte} onChange={(e) => setAcompte(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder={String(tauxDesParametres)}
                style={{ border: '1px solid var(--line, #E5D8C6)', borderRadius: 4, padding: '6px 9px', font: 'inherit', fontSize: 14, width: 72, textAlign: 'right' }} />
              <span className="mnd-muted">%{acomptePct === 0 ? ' · aucun acompte demandé' : ''}</span>
            </span>
          </label>
          )}

          <div style={{ display: 'grid', gap: 6 }}>
            <span className="mnd-muted" style={{ fontSize: 11 }}>Les places qu'elle pourra prendre</span>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <input type="date" value={jour} onChange={(e) => setJour(e.target.value)} style={{ border: '1px solid var(--line, #E5D8C6)', borderRadius: 4, padding: '5px 8px', font: 'inherit', fontSize: 13 }} />
              <input value={heure} onChange={(e) => setHeure(e.target.value)} placeholder="10 h" style={{ border: '1px solid var(--line, #E5D8C6)', borderRadius: 4, padding: '5px 8px', font: 'inherit', fontSize: 13, width: 70 }} />
              <Button size="sm" variant="ghost" disabled={!jour || !heure || places.length >= 6}
                onClick={() => setPlaces((v) => (v.some((p) => p.jour === jour && p.heure === heure) ? v : [...v, { jour, heure }]))}>Ajouter</Button>
            </div>
            {places.map((p) => (
              <div key={`${p.jour}-${p.heure}`} style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12.5 }}>
                <button type="button" className="mnd-link" onClick={() => setPlaces((v) => v.filter((x) => !(x.jour === p.jour && x.heure === p.heure)))}>Retirer</button>
                <span>{jourDit(p.jour)}, {p.heure}</span>
              </div>
            ))}
            {places.length === 0 && <span style={{ fontSize: 12.5 }} className="mnd-muted">Sans place, elle ne pourra pas réserver : le devis lui dira d’écrire à la Maison.</span>}
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Button size="sm" variant="indigo" disabled={!modeles.length} onClick={envoyer}>{sansPrix ? 'Prêt pour l’accueil' : 'Envoyer le devis'}</Button>
            <Button size="sm" variant="ghost" onClick={() => setOuvert(false)}>Fermer</Button>
            {/* Le devis pas encore parti : composé ici, ou à relire. Rien n'est une pièce. */}
            {(aRelire || modeles.length > 0 || options.length > 0) && (
              <button type="button" className="tre-link-btn tre-link-btn--danger" data-devis="supprimer-le-brouillon"
                onClick={() => { void supprimeLeBrouillon(); }}>Supprimer ce devis</button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
