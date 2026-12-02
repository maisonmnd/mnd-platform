import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { BookOpen, CalendarClock, CalendarPlus, ClipboardList, FileText, Gift, Inbox, Link2, NotebookPen, Plus, ReceiptText, Repeat, Sparkles, UserRound, Wallet, type LucideIcon } from 'lucide-react';
import { peutVoir } from '../routes/index';
import { staffAccessStore } from '../routes/equipe/data';
import { useStore } from '../../../shared/store';
import { useStaff } from '../../../shared/auth';
import { VERS } from '../../../shared/prochaine-action-pur';
import { jourDitCourt } from '../../../shared/aujourdhui-pur';
import { useContexteDeLEcran } from '../prochaine-action/contexte-de-l-ecran';
import type { RdvInitial } from '../routes/clients/_shared';
import './menu-creer.css';

/* ══ LE BOUTON « + CRÉER » — 10 novembre 2026 ══════════════════════════
   Un seul bouton pour tout créer : rendez-vous, cliente, WhatsApp programmé, facture,
   devis, encaisser, dépense, carte cadeau, abonnement, prestation. Il remplace
   les trois boutons « + Dépense », « + RDV » et « + Encaisser » éparpillés dans
   la barre du haut.

   LES ACCÈS SONT RESPECTÉS, ligne par ligne : chaque entrée qui ouvre un écran
   passe par `peutVoir` — le même juge que la barre latérale. Rendez-vous et
   WhatsApp programmé restent toujours proposés, comme l'étaient les anciens
   boutons (la garde d'écran et la RLS les protègent ensuite). « Encaisser »
   suit l'accès de la Caisse depuis le 2 décembre 2026 (Portes du paiement, P2).

   LE LIEN DE RÉSERVATION (12 novembre 2026) : en tête de Clientèle, pour
   toute l'équipe (un lien du site public n'a rien de privé). Il ouvre la
   fenêtre des liens à envoyer (`LiensAEnvoyer`).

   LE MENU S'OUVRE PAR-DESSUS LA PAGE (12 novembre 2026, « le bouton Créer
   ne marche pas sur la version mobile téléphone », Yéman). Au téléphone, la
   barre du haut est une rangée qui glisse au doigt (`overflow-x: auto`,
   `overflow-y: hidden`, trone.css, 5 novembre 2026) : un menu posé SOUS le
   bouton, à l'intérieur de la barre, était coupé net, invisible. Le toucher
   l'ouvrait pour rien. Comme la Recherche et Trouver, il passe désormais par
   un portail, en position fixe, placé sous le bouton au moment de l'ouvrir ;
   au téléphone, il prend la largeur de l'écran.

   CRÉER SUIT L'ÉCRAN — 1er décembre 2026 (« La prochaine action », choix
   C03). L'écran ouvert déclare ce qu'il montre (`useDeclareLeContexte`) ;
   le menu le lit. Depuis une fiche : un rendez-vous, une demande, une note
   pour ELLE ; depuis une demande : son devis, son rendez-vous ; depuis
   Rendez-vous : le jour déjà choisi. Ailleurs, les choix d'aujourd'hui, le
   rendez-vous en tête. Perle y entre (« Un rendez-vous en une phrase »). */

type Entree = { id: string; label: string; sub: string; Icon: LucideIcon; act: () => void; ou?: string };

export default function MenuCreer({ onRendezVous, onProgrammer, onLiens, onEnUnePhrase }: {
  /** Le rendez-vous, déjà rempli (la cliente, le jour, les prestations) ; `dossierId` : il gardera sa demande. */
  onRendezVous: (initial?: RdvInitial, dossierId?: string) => void;
  /** « Un rendez-vous en une phrase » (Perle) : absent si elle ne sait pas, ou si la personne n'y a pas droit. */
  onEnUnePhrase?: () => void;
  /** « Programmer un WhatsApp » (13 novembre 2026) : il remplace « Appel reçu ». */
  onProgrammer: () => void;
  onLiens: () => void;
}) {
  const navigate = useNavigate();
  const staff = useStaff();
  const acces = useStore(staffAccessStore)[0];
  const mesDomaines = acces[staff?.user_id ?? ''] ?? {};
  const role = staff?.role;
  const [ouvert, setOuvert] = useState(false);
  const racine = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  /* Où poser le menu : sous le bouton, aligné sur son bord droit. */
  const [place, setPlace] = useState({ haut: 64, droite: 12 });
  const bascule = () => {
    if (!ouvert) {
      const r = racine.current?.getBoundingClientRect();
      if (r) setPlace({ haut: Math.round(r.bottom + 8), droite: Math.max(12, Math.round(window.innerWidth - r.right)) });
    }
    setOuvert((v) => !v);
  };

  const peut = (p: string) => peutVoir(role, p, mesDomaines);
  const lance = (act: () => void) => { setOuvert(false); act(); };
  const ctx = useContexteDeLEcran();
  const prenom = (ctx.prenom ?? '').trim() || 'elle';
  /* L'écran d'où l'on part : la vente y ramène par « Retour ». */
  const lieu = useLocation();
  const ici = `${lieu.pathname}${lieu.search}`;

  /* CE QUE L'ÉCRAN MONTRE D'ABORD : la demande ouverte, sinon la cliente. */
  const pourLEcran: { nom: string; entrees: Entree[] } | null = ctx.dossierId
    ? {
      nom: 'Pour cette demande',
      entrees: [
        { id: 'devis-demande', label: 'Un devis pour cette demande', sub: 'la cliente et l’offre déjà remplies', Icon: ClipboardList, act: () => navigate(VERS.nouveauDevis(ctx.clientId, ctx.dossierId)), ou: '/factures' },
        { id: 'rdv-demande', label: 'Un rendez-vous pour cette demande', sub: 'il gardera sa demande', Icon: CalendarPlus, act: () => onRendezVous({ ...(ctx.clientId ? { clientId: ctx.clientId } : {}), ...(ctx.serviceIds?.length ? { serviceIds: ctx.serviceIds } : {}) }, ctx.dossierId) },
      ],
    }
    : ctx.clientId
      ? {
        nom: `Pour ${prenom}`,
        entrees: [
          { id: 'rdv-fiche', label: `Un rendez-vous pour ${prenom}`, sub: 'sa fiche déjà remplie', Icon: CalendarPlus, act: () => onRendezVous({ clientId: ctx.clientId }) },
          { id: 'demande-fiche', label: `Une demande pour ${prenom}`, sub: 'ouvrir son projet', Icon: Inbox, act: () => navigate(VERS.nouvelleDemande(ctx.clientId)), ou: '/demandes' },
          { id: 'note-fiche', label: 'Une note sur sa fiche', sub: 'ce que l’équipe doit savoir', Icon: NotebookPen, act: () => navigate(`${VERS.fiche(ctx.clientId as string)}&note=1`), ou: '/customers' },
          /* LES PORTES DU PAIEMENT, P2 (2 décembre 2026) : sa vente, déjà
             ouverte à son nom ; « Retour » ramène à sa fiche. */
          { id: 'encaisser-fiche', label: `Encaisser pour ${prenom}`, sub: 'sa vente, à la Caisse', Icon: Wallet, act: () => navigate(VERS.encaisserPour(ctx.clientId as string), { state: { retour: ici } }), ou: '/caisse' },
        ],
      }
      : null;

  const groupes: { nom: string; entrees: Entree[] }[] = [
    ...(pourLEcran ? [pourLEcran] : []),
    {
      nom: 'Clientèle',
      entrees: [
        /* LE RENDEZ-VOUS EN TÊTE (1er décembre 2026) ; depuis Rendez-vous, au jour regardé. */
        { id: 'rdv', label: ctx.jour ? `Rendez-vous · ${jourDitCourt(ctx.jour)}` : 'Rendez-vous', sub: 'poser une venue au Carnet', Icon: CalendarPlus, act: () => onRendezVous(ctx.jour ? { date: ctx.jour } : undefined) },
        ...(onEnUnePhrase ? [{ id: 'phrase', label: 'Un rendez-vous en une phrase', sub: 'dites-le, Perle le pose', Icon: Sparkles, act: onEnUnePhrase }] : []),
        { id: 'liens', label: 'Lien de réservation', sub: 'réserver, ou venir au salon', Icon: Link2, act: onLiens },
        { id: 'cliente', label: 'Cliente', sub: 'une nouvelle fiche', Icon: UserRound, act: () => navigate('/customers?nouvelle=1'), ou: '/customers' },
        /* PROGRAMMER UN WHATSAPP (13 novembre 2026, maquette validée) : il remplace
           « Appel reçu » ; « Suite à son appel » est son premier modèle. */
        { id: 'programmer', label: 'Programmer un WhatsApp', sub: 'écrire maintenant, envoyer à l’heure dite', Icon: CalendarClock, act: onProgrammer },
      ],
    },
    {
      nom: 'Argent',
      entrees: [
        { id: 'facture', label: 'Facture', sub: 'émettre une facture', Icon: FileText, act: () => navigate('/factures?nouveau=facture'), ou: '/factures' },
        { id: 'devis', label: 'Devis', sub: 'émettre un devis', Icon: ClipboardList, act: () => navigate('/factures?nouveau=devis'), ou: '/factures' },
        /* Le même accès que la Caisse (les Portes du paiement, P2) : qui ne
           voit pas la Caisse ne se voit plus proposer d'y encaisser. */
        { id: 'encaisser', label: 'Encaisser', sub: 'une vente, à la Caisse', Icon: Wallet, act: () => navigate('/caisse', { state: { retour: ici } }), ou: '/caisse' },
        { id: 'depense', label: 'Dépense', sub: 'inscrire une dépense', Icon: ReceiptText, act: () => navigate('/depenses?nouvelle=1'), ou: '/depenses' },
      ],
    },
    {
      nom: 'Comptoir & catalogue',
      entrees: [
        { id: 'carte', label: 'Carte cadeau', sub: 'une carte à offrir', Icon: Gift, act: () => navigate('/cartes-cadeaux'), ou: '/cartes-cadeaux' },
        { id: 'abo', label: 'Abonnement', sub: 'une formule', Icon: Repeat, act: () => navigate('/abonnements'), ou: '/abonnements' },
        { id: 'presta', label: 'Prestation', sub: 'au catalogue', Icon: BookOpen, act: () => navigate('/catalogue'), ou: '/catalogue' },
      ],
    },
  ];

  const visibles = groupes
    .map((g) => ({ ...g, entrees: g.entrees.filter((e) => !e.ou || peut(e.ou)) }))
    .filter((g) => g.entrees.length > 0);

  useEffect(() => {
    if (!ouvert) return;
    /* Le menu vit hors du bouton (portail) : un toucher DANS le menu ne le
       ferme pas, un toucher ailleurs, oui. */
    const dedans = (t: EventTarget | null) => !!t && ((racine.current?.contains(t as Node) ?? false) || (menu.current?.contains(t as Node) ?? false));
    const auClic = (e: MouseEvent) => { if (!dedans(e.target)) setOuvert(false); };
    const auTouche = (e: KeyboardEvent) => { if (e.key === 'Escape') setOuvert(false); };
    /* Posé en position fixe, il ne suivrait pas la page qui défile ni la barre
       qui glisse : il se referme plutôt que de flotter ailleurs. Défiler DANS
       le menu (long, au téléphone) ne le ferme pas. */
    const auDefilement = (e: Event) => { if (!dedans(e.target)) setOuvert(false); };
    /* La barre d'adresse du téléphone qui se replie redimensionne aussi la
       fenêtre, en hauteur seulement : seul un vrai changement de largeur
       (téléphone tourné, fenêtre élargie) le referme. */
    const largeur = window.innerWidth;
    const auRedimensionnement = () => { if (window.innerWidth !== largeur) setOuvert(false); };
    document.addEventListener('mousedown', auClic);
    document.addEventListener('keydown', auTouche);
    document.addEventListener('scroll', auDefilement, true);
    window.addEventListener('resize', auRedimensionnement);
    return () => {
      document.removeEventListener('mousedown', auClic);
      document.removeEventListener('keydown', auTouche);
      document.removeEventListener('scroll', auDefilement, true);
      window.removeEventListener('resize', auRedimensionnement);
    };
  }, [ouvert]);

  return (
    <div className="trc-creer" ref={racine}>
      <button
        type="button"
        className="trc-creer__bouton"
        aria-haspopup="menu"
        aria-expanded={ouvert}
        title="Créer : rendez-vous, cliente, facture, devis, dépense…"
        onClick={bascule}
      >
        <Plus size={15} />
        Créer
      </button>
      {ouvert && createPortal(
        <div
          ref={menu}
          className="trc-creer__menu"
          role="menu"
          aria-label="Créer"
          style={{ '--trc-creer-haut': `${place.haut}px`, '--trc-creer-droite': `${place.droite}px` } as CSSProperties}
        >
          {visibles.map((g) => (
            <div key={g.nom}>
              <div className="trc-creer__groupe">{g.nom}</div>
              {g.entrees.map((e) => {
                const Icon = e.Icon;
                return (
                  <button key={e.id} type="button" role="menuitem" className="trc-creer__item" data-creer={e.id} onClick={() => lance(e.act)}>
                    <span className="trc-creer__ic"><Icon size={15} /></span>
                    <span className="trc-creer__txt"><b>{e.label}</b><span>{e.sub}</span></span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}
