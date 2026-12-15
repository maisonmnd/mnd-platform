import { usePiecesDeLaMaison, useRdvsDeLaMaison } from '../../../../shared/essai';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageHead, WaLien } from '../_ui';
import { Button, Card, Field, Input, Modal, Textarea, demande, toast } from '../../../../ds/components';
import { useBranch } from '../../../../shared/branches';
import { fmtMoney } from '../../../../shared/currency';
import { uid } from '../../../../shared/store';
import {
  useClients, clientsStore, useFamilies, familiesStore, remiseFamillePct, REMISE_FAMILLE_DEFAUT, baremeDuFoyer, nombreDeTetesDuFoyer,
  type Client, type Family,
} from '../../../../shared/clients';
import {
  useCredits, creditMovementsStore, creditBalanceOf, usagesSansFacture, useInvoices, invoiceTotal, invoiceResteXof, useCashboxes, cashboxCurrency,
  usePaymentMethods, moyensAOffrir,
  type CreditHolder, type CreditMovement, type Invoice,
} from '../../../../shared/finance';
import { useAppointments, type Appointment } from '../../../../shared/agenda';
import { holderOf, holderLabel, estMineur, ageDe } from '../../../../shared/accounts';
import { ClientPicker, apptDueXof, apptLabel, useServicesById, useClefDuTarif, frShortAn } from '../clients/_shared';
import { rituelAuCompte } from '../../../../shared/compte';
import { adresseDeLaVente } from '../vente/caisse/adresse-de-la-caisse-pur';
import { usePeutEncaisser } from '../vente/caisse/usePeutEncaisser';
import { ContrepartieMaison, montantsDuTiroir, libelleDuMontant, nettoieLeMontant } from './tiroirs';
import { todayISO } from './_shared';
import { VERS } from '../../../../shared/prochaine-action-pur';

/* Le genre des emprunteurs et le format des jours sont partis avec les prêts,
   dans leur propre écran — 23 août 2026. */
import './finances.css';
import { ChampDeDate } from '../../../../ds/dates';
import { appelDe } from '../../../../shared/civilite';
import { cagnottesStore, poseLAjoutSiVerse, useCagnottes } from '../../../../shared/cagnotte';
import { PALIERS, ajoutDeLaMaison, etatDeLaCagnotte, partsPermises, valableJusquau, type Cagnotte } from '../../../../shared/cagnotte-pur';

/* Comptes & Avoirs — les comptes familles (regroupement + parent payeur) et les
   avoirs (crédit prépayé) qui vivent sur ces comptes. Un avoir se verse d'avance
   et se déduit ensuite à l'encaissement d'un rituel ou à la Caisse. */

/* UNE DATE SE LIT « SAM. 29 AOÛT 2026 » — 5 septembre 2026, demande de Yéman.

   L'ISO BRUT NE SE LIT PAS. « 2026-08-29 » demande un effort à chaque fois, et
   sur un écran d'impayés on lit vite : le jour de la semaine dit si c'était un
   samedi de presse, l'année dit s'il faut s'inquiéter. */
const frDay = (iso: string): string => frShortAn(iso);

/* LA REMISE SE CHANGE SUR LA CARTE (14 août, demande de Yéman) — sans ouvrir
   le foyer. Elle s'écrit à la frappe, comme les Paramètres : rien à valider.
   Le champ libre COMMET AU REPOS (Entrée, ou quand on le quitte) — écrire à
   chaque frappe ferait passer « 22 » par « 2 », et le compte aurait vécu une
   seconde à 2 %. */
function RemiseSurCarte({ famille, autoPct, onClose }: {
  famille: Family;
  autoPct: number;
  onClose: () => void;
}) {
  const pose = (v: number | undefined) =>
    familiesStore.set((prev) => prev.map((f) => (f.id === famille.id ? { ...f, remisePct: v } : f)));
  const [libre, setLibre] = useState(famille.remisePct === undefined ? '' : String(famille.remisePct));
  const commit = () => {
    const n = libre.replace(/[^0-9]/g, '');
    if (n === '') return;
    pose(Math.max(0, Math.min(100, parseInt(n, 10))));
  };
  const estAuto = famille.remisePct === undefined;
  return (
    <div style={{ marginTop: 10, padding: '10px 12px', border: '1px solid var(--copper-300)', borderRadius: 3, background: 'var(--surface-card)' }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <button
          type="button"
          className={`tre-chip ${estAuto ? 'is-on' : ''}`}
          onClick={() => { pose(undefined); setLibre(''); }}
          title="2 têtes au foyer → 10 % · 3 et plus → 15 %, adultes comprises, le taux suit la famille"
        >
          Barème · −{autoPct}%
        </button>
        {[10, 15, 18, 20].map((p) => (
          <button
            key={p}
            type="button"
            className={`tre-chip ${!estAuto && famille.remisePct === p ? 'is-on' : ''}`}
            onClick={() => { pose(p); setLibre(String(p)); }}
          >
            −{p}%
          </button>
        ))}
        <Input
          inputMode="numeric"
          value={libre}
          placeholder="—"
          onChange={(e) => setLibre(e.target.value.replace(/[^0-9]/g, ''))}
          onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
          style={{ width: 62, textAlign: 'right' }}
          aria-label={`Remise personnalisée de ${famille.name}`}
        />
        <span className="mnd-muted" style={{ fontSize: 11.5 }}>%</span>
        <Button size="sm" variant="ghost" style={{ marginLeft: 'auto' }} onClick={() => { commit(); onClose(); }}>Fermer</Button>
      </div>
      <div className="mnd-muted" style={{ fontSize: 10.5, marginTop: 7, lineHeight: 1.5 }}>
        {estAuto
          ? <>Le barème suit le foyer, une tête de plus, et le taux monte. Un taux à la main devient une remise personnalisée.</>
          : <>Remise personnalisée, la main fait foi (0 = pas de remise). Posée hors forfaits, déjà réduits.</>}
      </div>
    </div>
  );
}

export default function Comptes() {
  const { branch, currency } = useBranch();
  const [clients] = useClients();
  const [families] = useFamilies();
  const [credits] = useCredits();

  const branchClients = useMemo(() => clients.filter((c) => c.branchId === branch.id && !c.archived), [clients, branch.id]);
  const branchFamilies = useMemo(() => families.filter((f) => f.branchId === branch.id), [families, branch.id]);
  const nameOf = (id?: string) => branchClients.find((c) => c.id === id)?.name ?? '—';

  const balOf = (holder: CreditHolder) => creditBalanceOf(credits, holder);
  const famBalance = (f: Family) => balOf({ type: 'family', id: f.id });
  const membersOf = (f: Family) => branchClients.filter((c) => c.familyId === f.id);

  /* Avoirs individuels : clientes SANS famille qui ont un solde. */
  const soloAvoirs = useMemo(
    () => branchClients
      .filter((c) => !c.familyId && balOf({ type: 'client', id: c.id }) > 0)
      .map((c) => ({ client: c, bal: balOf({ type: 'client', id: c.id }) }))
      .sort((a, b) => b.bal - a.bal),
    [branchClients, credits],
  );

  const totalAvoirs = branchFamilies.reduce((s, f) => s + famBalance(f), 0)
    + soloAvoirs.reduce((s, a) => s + a.bal, 0);

  /* DEUX REGISTRES, JAMAIS MÊLÉS (14 août — la page mêlait le foyer et
     l'argent : seize cartes annonçaient « 0 F » pour qu'une seule dise un
     solde). On ouvre sur les foyers : c'est ce qu'on vient chercher. */
  /* DEUX REGISTRES, PLUS TROIS — 23 août 2026. Les prêts sont partis dans leur
     propre écran : un avoir est de l'argent que la Maison DOIT, un prêt de
     l'argent qu'on lui doit. Les mêler obligeait à lire le titre pour savoir de
     quel côté penchait la somme affichée. */
  const [registre, setRegistre] = useState<'foyers' | 'avoirs'>('foyers');

  /* ── LES PRÊTS — 22 août 2026 ───────────────────────────────────────
     « Comment contrôler les prêts et les remboursements ? »

     Le registre vivait dans Salon & Foyer, qui est l'affaire du foyer. Or une
     avance sur salaire est l'affaire de la MAISON : sa place est ici, auprès
     des avoirs, avec lesquels il forme la paire — un avoir est de l'argent que
     la cliente a déjà remis, un prêt est de l'argent qu'elle doit. Deux sens
     opposés, un même écran : ce que la Maison doit, et ce qu'on lui doit.

     Salon & Foyer garde sa conversion « dépassement du mois → prêt » : ce
     mouvement-là reste un geste du foyer. */
  /* La remise s'ouvre sur la carte ; les gestes rares sous les trois points. */
  const [remiseOuverte, setRemiseOuverte] = useState<string | null>(null);
  const [plusOuvert, setPlusOuvert] = useState<string | null>(null);

  const [famModal, setFamModal] = useState<Family | 'new' | null>(null);
  /* La cliente d'où l'on vient, quand on arrive depuis sa fiche : elle devient
     membre et parent payeur du compte qui s'ouvre. */
  const [prefill, setPrefill] = useState<Client | null>(null);

  /* ARRIVÉE DEPUIS UNE FICHE. Le lien « Rattacher un enfant » y mène ici avec le
     compte visé — sinon il faudrait le retrouver parmi tous, et le geste se
     perdrait en route. Le paramètre est effacé aussitôt : recharger la page ne
     doit pas rouvrir une modale qu'on vient de fermer. */
  const [params, setParams] = useSearchParams();
  /* ARRIVÉE DEPUIS LE REGISTRE DES ENCAISSEMENTS — 22 août 2026. La ligne y
     est en lecture seule ; « Corriger » mène ici, à la pièce, et ouvre la
     modale sur elle. Le paramètre est effacé aussitôt : recharger ne doit pas
     rouvrir une modale qu’on vient de fermer. */
  useEffect(() => {
    const aid = params.get('avoir');
    if (!aid) return;
    const m = credits.find((x) => x.id === aid);
    /* UNE CARTE CADEAU PAS ENCORE VENUE (2 octobre 2026) ne se corrige pas
       ici : elle n'a pas de compte, elle vit dans Vente & Caisse. */
    if (m && m.holderType === 'carte') {
      window.location.hash = '#/cartes-cadeaux';
      return;
    }
    if (m) {
      setDeposit({ holder: { type: m.holderType as 'family' | 'client', id: m.holderId }, kind: m.kind === 'remboursement' ? 'remboursement' : 'depot', edite: m });
      setRegistre('avoirs');
    }
    const p2 = new URLSearchParams(params);
    p2.delete('avoir');
    setParams(p2, { replace: true });
  }, [params, credits, setParams]);

  /* ══ ARRIVÉE SUR L'AVOIR D'UNE TÊTE — 5 septembre 2026 ════════════
     « Quand je clique avoir, ça doit m'ouvrir directement le compte avoir de
     M. » (Yéman).

     LE LIEN MENAIT À LA PAGE, PAS AU COMPTE. Une cliente sans foyer n'a pas de
     `famille` à passer : on atterrissait sur la liste entière, à charge de
     retrouver son nom parmi cent. Un lien qui annonce un compte et ouvre un
     annuaire fait perdre le geste qu'on venait faire.

     `?cliente=<id>` ouvre SON registre. Le paramètre s'efface aussitôt :
     recharger ne doit pas rouvrir une fenêtre qu'on vient de fermer. */
  useEffect(() => {
    const cid = params.get('cliente');
    if (!cid) return;
    /* Les têtes ne sont peut-être pas encore descendues : on ne touche à rien,
       l'effet repassera. */
    if (!branchClients.some((c) => c.id === cid)) return;
    setLedgerHolder({ type: 'client', id: cid });
    setRegistre('avoirs');
    const p3 = new URLSearchParams(params);
    p3.delete('cliente');
    setParams(p3, { replace: true });
  }, [params, branchClients, setParams]);

  useEffect(() => {
    const fid = params.get('famille');
    const pid = params.get('parent');
    if (!fid && !pid) return;
    const famille = fid ? branchFamilies.find((f) => f.id === fid) : undefined;
    const parent = pid ? branchClients.find((c) => c.id === pid) : undefined;
    /* Ni l'un ni l'autre trouvé : les données ne sont peut-être pas encore
       chargées. On ne touche à rien, l'effet repassera. */
    if (!famille && !parent) return;
    if (famille) setFamModal(famille);
    else { setFamModal('new'); setPrefill(parent ?? null); }
    setParams({}, { replace: true });
  }, [params, branchFamilies, branchClients, setParams]);
  const [deposit, setDeposit] = useState<{ holder: CreditHolder; kind: 'depot' | 'remboursement'; edite?: CreditMovement; cagnotte?: Cagnotte; montant?: number } | null>(null);
  /* LA CAGNOTTE DU FOYER — 10 octobre 2026 (la genèse des prix). */
  const [cagnottes] = useCagnottes();
  const [cagnotteAOuvrir, setCagnotteAOuvrir] = useState<Family | null>(null);
  /* Le filet : un versement venu d'ailleurs (une correction, un autre poste)
     qui complète une Cagnotte pose l'ajout ici. Le geste ne pose jamais deux
     fois. */
  useEffect(() => {
    for (const c of cagnottes) poseLAjoutSiVerse(c.id, todayISO());
  }, [cagnottes, credits]);
  const [ledgerHolder, setLedgerHolder] = useState<CreditHolder | null>(null);
  /* Impayés d'un compte (RDV dus + factures envoyées de ses membres) — pour les
     solder directement par l'avoir. */
  const [unpaidFor, setUnpaidFor] = useState<CreditHolder | null>(null);
  /* « Encaisser » d'un impayé ouvre la vente de la Caisse (les Portes du
     paiement, V6, 15 décembre 2026) ; « Retour aux comptes » y ramène. Seulement pour qui ouvre la Caisse. */
  const peutEncaisserIci = usePeutEncaisser();
  /* « Solder par l'avoir » ouvre la vente de la Caisse (Portes, V4). */
  const navigate = useNavigate();
  const [appts] = useRdvsDeLaMaison();
  /* ══ « VERSER UN AVOIR » OUVRE LA VENTE DE LA CAISSE — 14 décembre 2026
     (Portes, V5, écran E). La fenêtre de dépôt de cet écran écrivait elle-même
     (date modifiable, caisse ouverte à toute l'équipe, sans dire qui
     encaissait). Un dépôt passe désormais par la vente (`/caisse?avoir=`), avec
     le bloc « Le paiement » : le moyen, la caisse du moyen, la date du jour
     (D8), « qui encaisse » ; l'écrivain reste le dépôt du registre des avoirs,
     à identifiant stable (`shared/avoir-a-verser-pur`). QUI PEUT VERSER : qui
     ouvre Comptes, comme avant (la direction, le département Finances) ; la
     vente ajoute « qui encaisse ». Le compte famille se verse par son parent
     payeur (la vente retrouve le compte par `holderOf`) ; sans parent payeur,
     par la première tête du foyer. La fenêtre de dépôt ne sert plus qu'au
     remboursement et à la correction. */
  const [pourQui, setPourQui] = useState<string | null>(null);
  const payeurDuPorteur = (holder: CreditHolder): string | undefined => {
    if (holder.type === 'client') return holder.id;
    const f = branchFamilies.find((x) => x.id === holder.id);
    return f?.payerClientId || branchClients.find((c) => c.familyId === holder.id)?.id;
  };
  const verseALaCaisse = (holder: CreditHolder, cagnotteId?: string) => {
    const cliente = payeurDuPorteur(holder);
    if (!cliente) { toast('Ce compte famille n’a aucune tête sur ce poste : donnez-lui un parent payeur, puis versez.'); return; }
    /* Le foyer visé voyage avec l'adresse (contre-relecture du 15 décembre 2026, constat 9) : la vente refuse une cliente qui n'en est pas. */
    navigate(VERS.verserUnAvoir(cliente, cagnotteId, holder.type === 'family' ? holder.id : undefined), { state: { retour: '/comptes' } });
  };
  const [invoices] = usePiecesDeLaMaison();
  const byId = useServicesById();
  /* `unpaidOfHolder` additionne au rendu, sans mémo, des restes dus lus au
     tarif de la tête : l'écran se redessine quand ce tarif change
     (10 octobre 2026). */
  useClefDuTarif();

  /** Les membres d'un compte : les clientes de la famille, ou la cliente seule. */
  const membersOfHolder = (holder: CreditHolder): Client[] =>
    holder.type === 'family'
      ? branchClients.filter((c) => c.familyId === holder.id)
      : branchClients.filter((c) => c.id === holder.id);

  /** Impayés d'un compte : rituels avec un reste dû + factures « envoyées ». */
  const unpaidOfHolder = (holder: CreditHolder) => {
    const ids = new Set(membersOfHolder(holder).map((c) => c.id));
    /* LE MÊME JUGE QUE LA FICHE — 28 août. Cet écran acceptait tout rituel non
       annulé, la fiche n'acceptait que les « honorés » : la Famille Zinsou
       devait 104 400 F ici et rien du tout là-bas. `rituelAuCompte` tranche
       une fois pour toutes, sur la DATE (voir `shared/compte.ts`). */
    const dueAppts = appts
      .filter((a) => a.branchId === branch.id && ids.has(a.clientId)
        && rituelAuCompte(a, todayISO()) && apptDueXof(a, byId) > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
    /* LE LIEN SE LIT DANS LES DEUX SENS — 28 août. Ce garde-fou ne lisait
       que `Appointment.invoiceId` ; la Maison porte aussi `Invoice.apptId`,
       et une facture liée par ce côté-là faisait compter la vente deux fois.
       Même faute, même jour, que dans `shared/compte.ts`. */
    const idsRdv = new Set(appts.map((a) => a.id));
    const linked = new Set([
      ...appts.filter((a) => a.invoiceId).map((a) => a.invoiceId),
      ...invoices.filter((i) => i.apptId && idsRdv.has(i.apptId)).map((i) => i.id),
    ]);
    const dueInvoices = invoices
      .filter((i) => i.branchId === branch.id && i.kind === 'facture' && i.status === 'envoyée'
        && (ids.has(i.clientId) || (i.forClientId ? ids.has(i.forClientId) : false)))
      .map((i) => ({ inv: i, linkedToAppt: linked.has(i.id) }));
    return { dueAppts, dueInvoices };
  };

  /* « SOLDER PAR L'AVOIR » PASSE PAR LA VENTE — 10 décembre 2026 (les Portes
     du paiement, V4, M09, M12). Jusqu'ici, ce bouton écrivait `status: 'payée'`,
     `payment: 'Avoir'` et `avoirXof` SANS versement au journal : la pièce
     passait payée par un menu, pas par de l'argent. Il ouvre désormais la
     vente de la Caisse sur cette facture (`/caisse?facture=&moyen=avoir`), la
     tuile Avoir choisie d'office, plafonnée au solde du compte et au reste de
     la pièce : c'est la vente qui écrit le versement « Avoir » daté du jour,
     l'avoir qui s'additionne et le mouvement « usage » qui nomme la pièce ;
     « Retour aux comptes » ramène ici. Réservé aux factures NON liées à un
     rituel (celles-là reprennent leur pièce par le rituel, V3). */
  const settleInvoiceByAvoir = (inv: Invoice) => {
    setUnpaidFor(null);
    navigate(VERS.encaisserLaPiece(inv.id, 'avoir'), { state: { retour: '/comptes' } });
  };

  /* CE QUI PRESSE — les foyers dont la payeuse n'a pas d'adresse : ils ne se
     retrouveront pas sur Ma Couronne (l'adoption se fait par l'adresse). */
  const sansAdresse = branchFamilies.filter((f) => {
    const p = branchClients.find((c) => c.id === f.payerClientId);
    return p && !p.authUserId && !(p.email ?? '').trim();
  }).length;

  /* Le registre de l'argent — familles créditées ET clientes seules, mêlées :
     un porteur, un solde. Le dernier mouvement dit si le solde dort. */
  const lignesAvoirs = useMemo(() => {
    const dernier = (h: CreditHolder) => credits
      .filter((m) => m.holderType === h.type && m.holderId === h.id)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    const desFamilles = branchFamilies
      .map((f) => ({ holder: { type: 'family' as const, id: f.id }, nom: f.name, sous: `Compte famille · payeuse ${nameOf(f.payerClientId)}`, bal: famBalance(f) }))
      .filter((r) => r.bal > 0);
    const desClientes = soloAvoirs
      .map(({ client, bal }) => ({ holder: { type: 'client' as const, id: client.id }, nom: client.name, sous: 'Cliente · avoir individuel', bal }));
    return [...desFamilles, ...desClientes]
      .map((r) => ({ ...r, mvt: dernier(r.holder) }))
      .sort((a, b) => b.bal - a.bal);
  }, [branchFamilies, soloAvoirs, credits, branchClients]);

  const MOT_MVT: Record<string, string> = { depot: 'Dépôt', usage: 'Usage', remboursement: 'Remboursement' };

  /* ── LES AVOIRS ÉPUISÉS GARDENT LEUR HISTOIRE — 20 août 2026 ──────
     « Quand l'avoir est à 0, c'est passé. Mais besoin de voir comment a été
     utilisé l'avoir du client. » L'onglet ne listait que les soldes
     positifs : un avoir consommé disparaissait AVEC tout son registre —
     précisément ce qu'on veut relire (qui a versé, quels rituels l'ont
     consommé, quand). Un porteur qui a EU des mouvements garde sa ligne,
     à zéro, avec la porte vers son registre. */
  const avoirsEteints = useMemo(() => {
    const aBouge = (h: CreditHolder) => credits.some((m) => m.holderType === h.type && m.holderId === h.id);
    const dernier = (h: CreditHolder) => credits
      .filter((m) => m.holderType === h.type && m.holderId === h.id)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    const totalVerse = (h: CreditHolder) => credits
      .filter((m) => m.holderType === h.type && m.holderId === h.id && m.kind === 'depot' && !m.abondement)
      .reduce((s, m) => s + m.amountXof, 0);
    const desFamilles = branchFamilies
      .map((f) => ({ holder: { type: 'family' as const, id: f.id }, nom: f.name }))
      .filter((r) => famBalance(branchFamilies.find((f) => f.id === r.holder.id)!) === 0 && aBouge(r.holder));
    const desClientes = branchClients
      .filter((c) => !c.familyId)
      .map((c) => ({ holder: { type: 'client' as const, id: c.id }, nom: c.name }))
      .filter((r) => balOf(r.holder) === 0 && aBouge(r.holder));
    return [...desFamilles, ...desClientes]
      .map((r) => ({ ...r, mvt: dernier(r.holder), verse: totalVerse(r.holder) }))
      .sort((a, b) => (b.mvt?.date ?? '').localeCompare(a.mvt?.date ?? ''));
  }, [branchFamilies, branchClients, credits]);

  return (
    <div className="mnd-rise">
      <PageHead
        eyebrow="Finances"
        title={registre === 'foyers' ? 'Les foyers.' : 'Les avoirs.'}
        sub={registre === 'foyers'
          ? "Un foyer regroupe une famille sous un parent payeur : il règle pour tous, la remise s'applique d'office, et les enfants le suivent sur Ma Couronne."
          : "Un crédit versé d'avance, déduit ensuite à l'encaissement d'un rituel ou à la Caisse. Seuls les porteurs qui ont un solde figurent ici."}
        actions={registre === 'foyers'
          ? <Button variant="copper" onClick={() => setFamModal('new')}>+ Compte famille</Button>
          : <Button variant="copper" onClick={() => setPourQui('')}>+ Verser un avoir</Button>}
      />

      {/* Les deux registres — le foyer d'un côté, l'argent de l'autre. */}
      <div style={{ display: 'flex', gap: 26, borderBottom: '1px solid var(--hairline)', margin: '0 0 18px' }}>
        {([
          { k: 'foyers' as const, mot: 'Les foyers', n: String(branchFamilies.length) },
          { k: 'avoirs' as const, mot: 'Les avoirs', n: fmtMoney(totalAvoirs, currency) },
        ]).map((t) => (
          <button
            key={t.k}
            type="button"
            onClick={() => setRegistre(t.k)}
            aria-current={registre === t.k ? 'page' : undefined}
            style={{
              appearance: 'none', background: 'none', border: 'none', cursor: 'pointer', font: 'inherit',
              padding: '10px 2px', display: 'inline-flex', alignItems: 'baseline', gap: 9,
              fontSize: 14.5, color: registre === t.k ? 'var(--color-indigo)' : 'var(--ink-soft)',
              fontWeight: registre === t.k ? 600 : 400,
              borderBottom: `2px solid ${registre === t.k ? 'var(--color-copper)' : 'transparent'}`,
              marginBottom: -1,
            }}
          >
            {t.mot}
            <span style={{
              fontSize: 11, letterSpacing: '.02em',
              color: registre === t.k ? 'var(--copper-700)' : 'var(--ink-soft)',
              border: `1px solid ${registre === t.k ? 'var(--copper-300)' : 'var(--hairline)'}`,
              borderRadius: 999, padding: '1px 9px',
            }}>{t.n}</span>
          </button>
        ))}
      </div>

      {/* ══════════ LES FOYERS ══════════ */}
      {registre === 'foyers' && (
        <>
          {sansAdresse > 0 && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
              background: 'var(--copper-50, #F7EDE4)', border: '1px solid var(--copper-300)',
              borderRadius: 3, padding: '11px 14px', marginBottom: 16, fontSize: 13,
            }}>
              <span>
                <b style={{ fontWeight: 600, color: 'var(--copper-700)' }}>{sansAdresse} foyer{sansAdresse > 1 ? 's' : ''}</b> n’{sansAdresse > 1 ? 'ont' : 'a'} pas
                l’adresse de {sansAdresse > 1 ? 'leur' : 'sa'} payeuse, {sansAdresse > 1 ? 'leurs' : 'ses'} enfants resteront invisibles sur Ma Couronne.
              </span>
            </div>
          )}

          {branchFamilies.length === 0 ? (
            <Card style={{ padding: 22 }}>
              <div className="mnd-muted" style={{ fontSize: 13 }}>
                Aucun foyer. « + Compte famille » regroupe plusieurs clientes sous un parent payeur.
              </div>
            </Card>
          ) : (
            <div className="tr-grid tr-grid--2" style={{ alignItems: 'start' }}>
              {branchFamilies.map((f) => {
                const members = membersOf(f);
                const bal = famBalance(f);
                const payeuse = branchClients.find((c) => c.id === f.payerClientId);
                const autres = members.filter((m) => m.id !== f.payerClientId);
                /* Le barème du foyer, le même juge que partout (10 octobre 2026). */
                const autoPct = baremeDuFoyer(nombreDeTetesDuFoyer(f, branchClients));
                const pct = remiseFamillePct(f, branchClients, todayISO());
                const sansNaissance = autres.filter((m) => !(m.birthday ?? '').trim()).length;
                const adresseAbsente = !!payeuse && !payeuse.authUserId && !(payeuse.email ?? '').trim();
                return (
                  <Card key={f.id} filet="indigo" style={{ padding: 16 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
                      <div style={{ fontFamily: 'var(--font-serif)', fontSize: 20, color: 'var(--color-indigo)', minWidth: 0 }}>{f.name}</div>
                      {/* LA REMISE EN TÊTE — et modifiable ici même. */}
                      <button
                        type="button"
                        onClick={() => setRemiseOuverte(remiseOuverte === f.id ? null : f.id)}
                        title={f.remisePct === undefined ? 'Barème du foyer, toucher pour changer' : 'Remise personnalisée, toucher pour changer'}
                        style={{
                          flex: 'none', cursor: 'pointer', font: 'inherit', fontSize: 12, fontWeight: 600,
                          letterSpacing: '.03em', borderRadius: 999, padding: '3px 11px',
                          color: pct > 0 ? 'var(--copper-700)' : 'var(--ink-soft)',
                          background: pct > 0 ? 'var(--copper-50, #F7EDE4)' : 'transparent',
                          border: `1px solid ${pct > 0 ? 'var(--copper-300)' : 'var(--hairline)'}`,
                        }}
                      >
                        {pct > 0 ? `−${pct} %` : 'aucune'}
                      </button>
                    </div>

                    <div className="mnd-muted" style={{ fontSize: 12, marginTop: 4, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <span>★ <b style={{ color: 'var(--color-indigo)', fontWeight: 600 }}>{nameOf(f.payerClientId) || 'payeur à désigner'}</b> règle pour tous{payeuse?.payeuseSeulement ? ' · ne se coiffe pas à la Maison' : ''}</span>
                      {payeuse?.phone && (
                        <WaLien phone={payeuse.phone} message={`Bonjour ${appelDe(payeuse)}, la Maison MND revient vers vous au sujet de votre compte famille « ${f.name} ».`} style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--copper-700)' }} />
                      )}
                    </div>

                    {remiseOuverte === f.id && (
                      <RemiseSurCarte famille={f} autoPct={autoPct} onClose={() => setRemiseOuverte(null)} />
                    )}

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                      {autres.length === 0 && <span className="mnd-muted" style={{ fontSize: 11.5 }}>Aucun membre rattaché</span>}
                      {autres.map((m) => {
                        const a = ageDe(m.birthday, todayISO());
                        return (
                          <span key={m.id} className="trc-chip" style={{ cursor: 'default' }}>
                            {m.name}{a !== undefined ? <span style={{ color: 'var(--ink-soft)' }}> · {a}</span> : ''}
                          </span>
                        );
                      })}
                    </div>

                    {/* LA CASE DU FOYER, SUR LA CARTE — 4 novembre 2026 : elle se
                        coche ici même, comme la remise, sans ouvrir le foyer. Elle
                        ne paraît qu'à partir de deux têtes rattachées. */}
                    {members.length >= 2 && (
                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 12.5, cursor: 'pointer', color: f.toujoursEnsemble ? 'var(--copper-700)' : 'var(--ink-soft)' }}>
                        <input
                          type="checkbox"
                          checked={!!f.toujoursEnsemble}
                          onChange={(e) => {
                            const oui = e.target.checked;
                            familiesStore.set((prev) => prev.map((x) => (x.id === f.id ? { ...x, toujoursEnsemble: oui || undefined } : x)));
                          }}
                          style={{ accentColor: 'var(--color-copper)' }}
                        />
                        Elles viennent toujours ensemble
                      </label>
                    )}

                    {(adresseAbsente || sansNaissance > 0) && (
                      <div style={{ marginTop: 9, fontSize: 12, color: 'var(--copper-700)', lineHeight: 1.5 }}>
                        {adresseAbsente && <div>Adresse e-mail absente : elle ne retrouvera pas ses enfants en s’inscrivant sur Ma Couronne.</div>}
                        {sansNaissance > 0 && <div>{sansNaissance} naissance{sansNaissance > 1 ? 's' : ''} manquante{sansNaissance > 1 ? 's' : ''} : {sansNaissance > 1 ? 'ces enfants n’apparaîtront pas' : 'cet enfant n’apparaîtra pas'} dans son espace.</div>}
                      </div>
                    )}

                    {(() => {
                      /* LA CAGNOTTE DU FOYER, dite sur la carte : ce qui est versé,
                         ce qui reste, l'ajout de la Maison et sa validité. */
                      const sienne = cagnottes.filter((c) => c.familyId === f.id).sort((a, b) => b.ouverteLe.localeCompare(a.ouverteLe))[0];
                      if (!sienne) return null;
                      const e = etatDeLaCagnotte(sienne, credits);
                      const jusquau = new Date(`${sienne.valableJusquau}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
                      return (
                        <div style={{ marginTop: 10, border: '1px solid var(--copper-300)', borderLeft: '3px solid var(--color-copper)', borderRadius: 3, padding: '8px 11px', fontSize: 12.5, lineHeight: 1.55 }}>
                          <div style={{ fontWeight: 600, color: 'var(--copper-700)' }}>Cagnotte du Foyer · {fmtMoney(sienne.verseXof, currency)}</div>
                          <div className="mnd-muted">
                            {e.complete
                              ? <>Versée. L’ajout de la Maison {e.ajoutPose ? 'est posé' : 'se pose'} : +{fmtMoney(sienne.ajoutXof, currency)}. Valable jusqu’au {jusquau}.</>
                              : <>{fmtMoney(e.verseXof, currency)} versés, {fmtMoney(e.resteXof, currency)} à verser. L’ajout de la Maison, +{fmtMoney(sienne.ajoutXof, currency)}, arrive avec le dernier versement. Valable jusqu’au {jusquau}.</>}
                          </div>
                          {!e.complete && (
                            <Button size="sm" variant="ghost" style={{ marginTop: 6 }}
                              onClick={() => verseALaCaisse({ type: 'family', id: f.id }, sienne.id)}>
                              Verser sur la Cagnotte
                            </Button>
                          )}
                        </div>
                      );
                    })()}

                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 12, paddingTop: 11, borderTop: '1px solid var(--hairline)' }}>
                      <Button size="sm" variant="ghost" onClick={() => setFamModal(f)}>Ouvrir le foyer</Button>
                      <Button size="sm" variant="ghost" onClick={() => setUnpaidFor({ type: 'family', id: f.id })}>Impayés</Button>
                      {bal > 0 && (
                        <button
                          type="button"
                          onClick={() => setLedgerHolder({ type: 'family', id: f.id })}
                          style={{
                            cursor: 'pointer', font: 'inherit', fontSize: 12, color: 'var(--color-indigo)',
                            background: 'var(--surface-card)', border: '1px solid var(--hairline)',
                            borderRadius: 2, padding: '4px 10px',
                          }}
                        >
                          Avoir · {fmtMoney(bal, currency)}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPlusOuvert(plusOuvert === f.id ? null : f.id)}
                        aria-label="Autres gestes"
                        aria-expanded={plusOuvert === f.id}
                        style={{ marginLeft: 'auto', cursor: 'pointer', background: 'none', border: 'none', color: 'var(--ink-soft)', fontSize: 17, letterSpacing: '.12em', padding: '0 4px' }}
                      >
                        ⋯
                      </button>
                    </div>

                    {plusOuvert === f.id && (
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                        <Button size="sm" variant="ghost" onClick={() => { setPlusOuvert(null); verseALaCaisse({ type: 'family', id: f.id }); }}>Verser un avoir</Button>
                        <Button size="sm" variant="ghost" onClick={() => { setCagnotteAOuvrir(f); setPlusOuvert(null); }}>Ouvrir une Cagnotte du Foyer</Button>
                        <Button size="sm" variant="ghost" onClick={() => { setLedgerHolder({ type: 'family', id: f.id }); setPlusOuvert(null); }}>Mouvements</Button>
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ══════════ LES AVOIRS ══════════ */}
      {/* ══════════ LES PRÊTS ══════════ */}
      {registre === 'avoirs' && (
        <>
          {lignesAvoirs.length === 0 ? (
            <Card style={{ padding: 22 }}>
              <div className="mnd-muted" style={{ fontSize: 13 }}>
                Aucun avoir en circulation, la maison ne doit rien d’avance.
              </div>
            </Card>
          ) : (
            <Card style={{ padding: 0, overflow: 'hidden' }}>
              {lignesAvoirs.map((r) => (
                <div key={`${r.holder.type}-${r.holder.id}`} style={{
                  display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap',
                  padding: '13px 16px', borderBottom: '1px solid var(--hairline)',
                }}>
                  <span style={{ flex: '1 1 200px', minWidth: 0 }}>
                    <span style={{ display: 'block', fontFamily: 'var(--font-serif)', fontSize: 17, color: 'var(--color-indigo)' }}>{r.nom}</span>
                    <span className="mnd-muted" style={{ fontSize: 11.5 }}>{r.sous}</span>
                  </span>
                  <span className="mnd-muted" style={{ flex: 'none', fontSize: 12 }}>
                    {r.mvt ? `${MOT_MVT[r.mvt.kind] ?? r.mvt.kind} · ${frDay(r.mvt.date)}` : 'aucun mouvement'}
                  </span>
                  <span style={{ flex: 'none', fontFamily: 'var(--font-serif)', fontSize: 21, color: 'var(--copper-700)', minWidth: 110, textAlign: 'right' }}>
                    {fmtMoney(r.bal, currency)}
                  </span>
                  <span style={{ display: 'flex', gap: 8, flex: 'none' }}>
                    <Button size="sm" variant="ghost" onClick={() => setUnpaidFor(r.holder)}>Impayés</Button>
                    <Button size="sm" variant="ghost" onClick={() => setLedgerHolder(r.holder)}>Mouvements</Button>
                  </span>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, padding: '13px 16px', background: 'var(--surface-alt, #F3EDE1)' }}>
                <span className="mnd-muted" style={{ fontSize: 12.5 }}>Crédit prépayé que la maison doit encore</span>
                <span style={{ fontFamily: 'var(--font-serif)', fontSize: 22, color: 'var(--color-indigo)' }}>{fmtMoney(totalAvoirs, currency)}</span>
              </div>
            </Card>
          )}

          {/* L'HISTOIRE DES AVOIRS CONSOMMÉS — à zéro, mais pas effacés. */}
          {avoirsEteints.length > 0 && (
            <div style={{ marginTop: 18 }}>
              <div className="trc-microlabel" style={{ color: 'var(--ink-soft)' }}>Avoirs épuisés · l’histoire reste · {avoirsEteints.length}</div>
              <Card style={{ padding: 0, overflow: 'hidden' }}>
                {avoirsEteints.map((r) => (
                  <div key={`${r.holder.type}-${r.holder.id}`} style={{
                    display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap',
                    padding: '11px 16px', borderBottom: '1px solid var(--hairline)', opacity: 0.85,
                  }}>
                    <span style={{ flex: '1 1 200px', minWidth: 0, fontFamily: 'var(--font-serif)', fontSize: 15.5, color: 'var(--color-indigo)' }}>{r.nom}</span>
                    <span className="mnd-muted" style={{ flex: 'none', fontSize: 12 }}>
                      {fmtMoney(r.verse, currency)} versés en tout
                      {r.mvt ? ` · dernier mouvement ${frDay(r.mvt.date)}` : ''}
                    </span>
                    <Button size="sm" variant="ghost" onClick={() => setLedgerHolder(r.holder)}>Voir comment il a servi</Button>
                  </div>
                ))}
              </Card>
            </div>
          )}

          {branchFamilies.length > lignesAvoirs.length && (
            <div className="mnd-muted" style={{ fontSize: 12.5, marginTop: 12, fontStyle: 'italic' }}>
              Les autres foyers n’ont pas d’avoir, ils vivent sous « Les foyers ».
            </div>
          )}
        </>
      )}

      {famModal && (
        <FamilyModal
          family={famModal === 'new' ? null : famModal}
          parent={famModal === 'new' ? prefill : null}
          branchId={branch.id}
          clients={branchClients}
          credits={credits}
          currency={currency}
          onClose={() => { setFamModal(null); setPrefill(null); }}
        />
      )}
      {/* « POUR QUI ? » (V5) : le bouton général « Verser un avoir » n'a pas de cliente ; on la choisit, et la vente s'ouvre. */}
      {pourQui !== null && (
        <Modal title="Verser un avoir." onClose={() => setPourQui(null)} width={440}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }} data-comptes="pour-qui">
            <Field label="Cliente · son compte reçoit l'avoir">
              <ClientPicker value={pourQui} onChange={setPourQui} placeholder="Choisir la cliente…" />
            </Field>
            <p className="mnd-muted" style={{ fontSize: 12, margin: 0, lineHeight: 1.55 }}>
              Le montant, le moyen et la caisse se règlent dans la vente de la Caisse ; l’avoir va sur son compte, ou sur le compte famille si elle en a un.
            </p>
            <div style={{ display: 'flex', gap: 10 }}>
              <Button variant="ghost" onClick={() => setPourQui(null)}>Annuler</Button>
              <Button variant="copper" style={{ flex: 1 }} disabled={!pourQui} onClick={() => { const id = pourQui; setPourQui(null); if (id) verseALaCaisse({ type: 'client', id }); }}>Verser à la caisse</Button>
            </div>
          </div>
        </Modal>
      )}
      {deposit && (
        <DepositModal
          initHolder={deposit.holder}
          kind={deposit.kind}
          currency={currency}
          branchId={branch.id}
          clients={branchClients}
          families={branchFamilies}
          credits={credits}
          edite={deposit.edite}
          cagnotte={deposit.cagnotte}
          montantPropose={deposit.montant}
          onClose={() => setDeposit(null)}
        />
      )}
      {cagnotteAOuvrir && (
        <CagnotteModal
          famille={cagnotteAOuvrir}
          remiseFamillePct={remiseFamillePct(cagnotteAOuvrir, branchClients, todayISO())}
          currency={currency}
          branchId={branch.id}
          onClose={() => setCagnotteAOuvrir(null)}
          onOuverte={(c) => { setCagnotteAOuvrir(null); verseALaCaisse({ type: 'family', id: c.familyId }, c.id); }}
        />
      )}
      {ledgerHolder && (
        <LedgerModal
          holder={ledgerHolder}
          title={holderLabel(ledgerHolder, branchClients, branchFamilies)}
          currency={currency}
          credits={credits}
          clients={branchClients}
          /* « Verser » passe par la vente (V5) ; « Rembourser » reste ici (l'argent SORT, ce n'est pas un encaissement). */
          onDeposit={(kind) => { setLedgerHolder(null); if (kind === 'depot') verseALaCaisse(ledgerHolder); else setDeposit({ holder: ledgerHolder, kind }); }}
          onCorriger={(m) => { setDeposit({ holder: ledgerHolder, kind: m.kind as 'depot' | 'remboursement', edite: m }); setLedgerHolder(null); }}
          onClose={() => setLedgerHolder(null)}
        />
      )}

      {/* ===== IMPAYÉS DU COMPTE — solder par l'avoir ===== */}
      {unpaidFor && (() => {
        const holder = unpaidFor;
        const bal = balOf(holder);
        const { dueAppts, dueInvoices } = unpaidOfHolder(holder);
        const nm = (id: string) => branchClients.find((c) => c.id === id)?.name ?? 'Cliente';
        return (
          <Modal title={`Impayés · ${holderLabel(holder, branchClients, branchFamilies)}`} onClose={() => setUnpaidFor(null)} width={560}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="trf-coffre-suggest" style={{ background: 'var(--surface-card)', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="mnd-muted" style={{ fontSize: 12 }}>Avoir disponible pour solder</span>
                <span style={{ fontFamily: 'var(--font-serif)', fontSize: 22, color: bal > 0 ? 'var(--copper-700)' : 'var(--ink-soft)' }}>{fmtMoney(bal, currency)}</span>
              </div>

              {dueAppts.length === 0 && dueInvoices.length === 0 && (
                <div className="mnd-muted" style={{ fontSize: 12.5 }}>Aucun impayé sur ce compte, tout est réglé.</div>
              )}

              {dueAppts.length > 0 && (
                <div>
                  <div className="trc-microlabel" style={{ marginBottom: 8 }}>Rituels avec un reste dû · {dueAppts.length}</div>
                  {dueAppts.map((a) => (
                    <div key={a.id} className="trf-coffre-row" style={{ paddingLeft: 0, paddingRight: 0 }}>
                      <span className="trf-coffre-row__main">
                        <span className="trf-coffre-row__title">{nm(a.clientId)} · {apptLabel(a, byId)}</span>
                        <span className="trf-coffre-row__meta">{frShortAn(a.date)} · {a.time} · {a.master}</span>
                      </span>
                      <span className="trf-coffre-row__amount trf-coffre-row__amount--virement">reste {fmtMoney(apptDueXof(a, byId), currency)}</span>
                      {/* Encaisser ouvre la vente (V6) : la tuile Avoir y est, la facture sort au parent payeur. */}
                      {peutEncaisserIci && <Button size="sm" variant="copper" onClick={() => { setUnpaidFor(null); navigate(adresseDeLaVente({ rdv: a.id }), { state: { retour: '/comptes' } }); }}>Encaisser</Button>}
                    </div>
                  ))}
                </div>
              )}

              {dueInvoices.length > 0 && (
                <div>
                  <div className="trc-microlabel" style={{ marginBottom: 8 }}>Factures impayées · {dueInvoices.length}</div>
                  {dueInvoices.map(({ inv, linkedToAppt }) => {
                    const total = invoiceResteXof(inv);
                    const canSettle = !linkedToAppt && total > 0 && bal >= total;
                    return (
                      <div key={inv.id} className="trf-coffre-row" style={{ paddingLeft: 0, paddingRight: 0 }}>
                        <span className="trf-coffre-row__main">
                          <span className="trf-coffre-row__title">{inv.number} · {inv.clientName ?? nm(inv.clientId)}</span>
                          <span className="trf-coffre-row__meta">{frShortAn(inv.date)}{linkedToAppt ? ' · liée à un rituel, encaissez le rituel ci-dessus' : ''}</span>
                        </span>
                        <span className="trf-coffre-row__amount trf-coffre-row__amount--virement">{fmtMoney(total, currency)}</span>
                        {!linkedToAppt && (
                          <Button
                            size="sm"
                            variant="copper"
                            disabled={!canSettle}
                            title={canSettle ? undefined : bal < total ? 'Avoir insuffisant, versez d’abord' : undefined}
                            onClick={() => { settleInvoiceByAvoir(inv); }}
                          >
                            Solder par l’avoir
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Modal>
        );
      })()}

    </div>
  );
}

/* ---------- Créer / modifier un compte famille ---------- */
function FamilyModal({
  family, parent, branchId, clients, credits, currency, onClose,
}: {
  family: Family | null;
  /* La cliente d'où l'on vient, quand le compte s'ouvre depuis sa fiche. */
  parent?: Client | null;
  branchId: string;
  clients: Client[];
  credits: CreditMovement[];
  currency: string;
  onClose: () => void;
}) {
  /* Le libellé part de son nom À ELLE — c'est son compte, et il se corrige juste
     au-dessus. Les enfants, eux, portent le nom de leur père : rien ici ne
     nomme personne d'autre. */
  const nomDeFamille = parent?.name.trim().split(/\s+/).slice(-1)[0] ?? '';
  const [name, setName] = useState(family?.name ?? (nomDeFamille ? `Famille ${nomDeFamille}` : ''));
  const [note, setNote] = useState(family?.note ?? '');
  /* L'avoir du compte, visible et AJUSTABLE ici même : saisir le solde voulu écrit
     une écriture de correction (dépôt ou remboursement de la différence) — jamais
     de mutation silencieuse du registre. */
  const famBalance = family ? creditBalanceOf(credits, { type: 'family', id: family.id }) : 0;
  const [balDraft, setBalDraft] = useState('');
  const balTarget = parseInt(balDraft.replace(/[^0-9]/g, ''), 10);
  const balDiff = Number.isFinite(balTarget) ? balTarget - famBalance : 0;
  const adjustBalance = () => {
    if (!family || !Number.isFinite(balTarget) || balTarget < 0 || balDiff === 0) return;
    creditMovementsStore.set((prev) => [...prev, {
      id: uid(), branchId, holderType: 'family', holderId: family.id,
      kind: balDiff > 0 ? 'depot' : 'remboursement', amountXof: Math.abs(balDiff),
      date: todayISO(), note: 'Ajustement manuel du solde',
    }]);
    setBalDraft('');
  };
  const initMembers = family
    ? clients.filter((c) => c.familyId === family.id).map((c) => c.id)
    : (parent ? [parent.id] : []);
  const [memberIds, setMemberIds] = useState<string[]>(initMembers);
  const [payerId, setPayerId] = useState(family?.payerClientId ?? parent?.id ?? '');
  const [pick, setPick] = useState('');
  /* ELLES VIENNENT TOUJOURS ENSEMBLE — 4 novembre 2026 (le parcours du
     foyer, arbitrage 5). Décochée par défaut : un compte famille n'est pas
     une venue, et une mère qui règle pour sa fille ne vient pas forcément
     avec elle. */
  const [toujoursEnsemble, setToujoursEnsemble] = useState(!!family?.toujoursEnsemble);
  /* LA REMISE FAMILLE — deux régimes (14 août, décision de Yéman) :
     · BARÈME DU FOYER (compte muet) : 1 enfant mineur → 10 %, 2 et plus →
       15 %, aucun → 0. Il suit la famille tout seul — un enfant s'ajoute,
       le taux monte.
     · PERSONNALISÉE (taux posé) : la main fait foi, 0 = remise coupée.
     Elle ne porte jamais sur les forfaits, déjà réduits.
     UN SEUL ÉTAT — 'auto' ou le taux saisi. Deux états séparés (drapeau +
     valeur) se sont désynchronisés à l'écran de Yéman le jour même : 22
     saisi, barème encore en vedette. Un seul état ne peut pas mentir. */
  const [remiseChoix, setRemiseChoix] = useState<string>(
    family ? (family.remisePct === undefined ? 'auto' : String(family.remisePct)) : 'auto',
  );
  const remiseAuto = remiseChoix === 'auto';
  const remiseNum = remiseAuto ? 0 : Math.max(0, Math.min(100, Math.round(Number(remiseChoix.replace(/[^0-9]/g, '')) || 0)));

  const addMember = (id: string) => {
    if (!id || memberIds.includes(id)) return;
    setMemberIds((prev) => [...prev, id]);
    if (!payerId) setPayerId(id);
    setPick('');
  };
  const removeMember = (id: string) => {
    setMemberIds((prev) => prev.filter((x) => x !== id));
    if (payerId === id) setPayerId('');
  };

  const del = async () => {
    if (!family) return;
    if (!await demande({
      quoi: 'Compte de famille',
      titre: `Supprimer le compte « ${family.name} » ?`,
      dit: 'Seul le regroupement disparaît : les clientes ne sont pas effacées, leurs fiches et leur histoire restent.',
      scelle: 'Leur avoir familial deviendra inaccessible.',
      accepter: 'Supprimer le compte',
      refuser: 'Garder le compte',
      dur: true,
    })) return;
    clientsStore.set((prev) => prev.map((c) => (c.familyId === family.id ? { ...c, familyId: undefined } : c)));
    familiesStore.set((prev) => prev.filter((f) => f.id !== family.id));
    onClose();
  };

  const save = () => {
    if (!name.trim()) return;
    const id = family?.id ?? `fam-${uid()}`;
    /* Barème du foyer = remisePct ABSENT — le juge décide, et suit la famille.
       CE QUE L'ÉDITEUR NE MONTRE PAS SE GARDE (4 novembre 2026) : le compte
       se réécrivait d'un objet neuf, et un champ posé ailleurs (la case du
       foyer, demain un autre) partait au premier enregistrement. */
    const rec: Family = {
      ...(family ?? {}),
      id, branchId, name: name.trim(), payerClientId: payerId || undefined, note: note.trim() || undefined,
      remisePct: remiseAuto ? undefined : remiseNum,
      toujoursEnsemble: toujoursEnsemble || undefined,
    };
    familiesStore.set((prev) => (family ? prev.map((f) => (f.id === id ? rec : f)) : [...prev, rec]));
    /* Rattachements : membres cochés → familyId, retirés → familyId effacé. */
    clientsStore.set((prev) => prev.map((c) => {
      if (memberIds.includes(c.id)) return c.familyId === id ? c : { ...c, familyId: id };
      if (c.familyId === id) return { ...c, familyId: undefined };
      return c;
    }));
    onClose();
  };

  const memberClients = memberIds.map((mid) => clients.find((c) => c.id === mid)).filter((c): c is Client => !!c);

  return (
    <Modal title={family ? 'Modifier le compte famille.' : 'Nouveau compte famille.'} onClose={onClose} width={520}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Field label="Nom du compte">
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Membres du compte">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {memberClients.length === 0 && <span className="mnd-muted" style={{ fontSize: 11.5 }}>Aucun membre pour l'instant, ajoutez les clientes de la famille.</span>}
            {memberClients.map((m) => (
              <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 8, border: '1px solid var(--hairline)', borderRadius: 2, padding: '8px 10px', background: 'var(--surface-card)' }}>
                <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: 'var(--color-indigo)' }}>{m.name}</span>
                <button type="button" className={`tre-chip ${payerId === m.id ? 'is-on' : ''}`} style={{ flex: 'none' }} onClick={() => setPayerId(m.id)}>
                  {payerId === m.id ? '★ payeur' : 'payeur ?'}
                </button>
                <button type="button" aria-label="Retirer" style={{ flex: 'none', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ink-soft)', fontSize: 13 }} onClick={() => removeMember(m.id)}>✕</button>
              </div>
            ))}
            {/* `allowPassage` : un membre de la famille sans fiche (un enfant,
                un conjoint jamais venu) se crée ICI — prénom + téléphone — et
                rejoint le compte dans le même geste. La fiche naît « de
                passage », comme toute fiche créée depuis le Trône ; sa place
                à la Maison se constate à sa première venue. */}
            <ClientPicker value={pick} onChange={addMember} allowPassage placeholder="Ajouter une cliente au compte…" />
            <div className="mnd-muted" style={{ fontSize: 10.5 }}>Le parent payeur (★) est celui qui règle les factures du compte.</div>
          </div>
        </Field>
        <Field label="Leurs rendez-vous">
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 9, cursor: 'pointer', fontSize: 13, lineHeight: 1.5 }}>
            <input
              type="checkbox" checked={toujoursEnsemble} onChange={(e) => setToujoursEnsemble(e.target.checked)}
              style={{ accentColor: 'var(--color-copper)', marginTop: 3 }}
            />
            <span>
              <b style={{ fontWeight: 600, color: 'var(--color-indigo)' }}>Elles viennent toujours ensemble</b>
              <span className="mnd-muted" style={{ display: 'block', fontSize: 11.5 }}>
                Un rendez-vous pour l’une pose les autres à la même heure, sur l’autre fauteuil, avec les mêmes gestes au tarif
                de leur âge. Le foyer se déplace d’un geste ; l’annulation demande « les deux, ou seulement elle ? ».
              </span>
            </span>
          </label>
        </Field>
        <Field label="Remise famille">
          {(() => {
            /* Le barème, lu sur les membres COCHÉS ICI — l'aperçu dit ce que
               le compte donnera une fois enregistré, pas l'état d'hier. */
            /* La payeuse qui ne se coiffe pas n'est pas une tête (8 décembre 2026). */
            const coiffees = (id: string) => clients.find((c) => c.id === id)?.payeuseSeulement !== true;
            const autoPct = baremeDuFoyer(new Set([...memberClients.map((m) => m.id), ...(payerId ? [payerId] : [])].filter(coiffees)).size);
            return (
              <>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    type="button"
                    className={`tre-chip ${remiseAuto ? 'is-on' : ''}`}
                    onClick={() => setRemiseChoix('auto')}
                    title="2 têtes au foyer → 10 % · 3 et plus → 15 %, adultes comprises, le taux suit la famille tout seul"
                  >
                    Barème du foyer · −{autoPct}%
                  </button>
                  {[10, 15, 18, 20].map((p) => (
                    <button key={p} type="button" className={`tre-chip ${!remiseAuto && remiseNum === p ? 'is-on' : ''}`} onClick={() => setRemiseChoix(String(p))}>
                      −{p}%
                    </button>
                  ))}
                  {/* Le champ libre : taper un chiffre BASCULE en personnalisée
                      (le même état porte les deux — rien à désynchroniser).
                      Vider le champ ne repasse pas en barème d'autorité : on
                      lit alors « 0 », et la chip du barème est à un clic. */}
                  <Input
                    inputMode="numeric"
                    value={remiseAuto ? '' : String(remiseNum)}
                    placeholder="—"
                    onChange={(e) => setRemiseChoix(e.target.value.replace(/[^0-9]/g, '') || '0')}
                    style={{ width: 68, textAlign: 'right' }}
                    aria-label="Remise famille personnalisée en pourcentage"
                  />
                  <span className="mnd-muted" style={{ fontSize: 11.5 }}>%</span>
                </div>
                <div className="mnd-muted" style={{ fontSize: 10.5, marginTop: 6 }}>
                  {remiseAuto
                    ? <>Le barème suit le foyer : 2 têtes → −10 %, 3 et plus → −15 %, adultes comprises, ce compte donne
                        aujourd’hui −{autoPct}%. Un taux saisi à la main devient une remise personnalisée.</>
                    : <>Remise personnalisée · <b style={{ fontWeight: 600, color: 'var(--copper-700)' }}>−{remiseNum}%</b>, la main fait foi
                        (0 = pas de remise pour ce compte). Revenir au barème : touchez « Barème du foyer ».</>}
                  {' '}Posée d’office sur les rendez-vous des membres, hors forfaits, déjà réduits,
                  et nommée « Remise famille » jusqu’à la facture.
                </div>
              </>
            );
          })()}
        </Field>
        {family && (
          <Field label="Avoir du compte">
            <div className="trf-coffre-suggest" style={{ background: 'var(--surface-card)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
                <span className="mnd-muted" style={{ fontSize: 12 }}>Solde disponible</span>
                <span style={{ fontFamily: 'var(--font-serif)', fontSize: 22, color: famBalance > 0 ? 'var(--copper-700)' : 'var(--ink-soft)' }}>{fmtMoney(famBalance, currency)}</span>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <Input
                  inputMode="numeric"
                  value={balDraft}
                  placeholder={String(famBalance)}
                  onChange={(e) => setBalDraft(e.target.value.replace(/[^0-9]/g, ''))}
                  style={{ width: 130, textAlign: 'right' }}
                  aria-label="Nouveau solde d'avoir"
                />
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!Number.isFinite(balTarget) || balDiff === 0}
                  onClick={adjustBalance}
                  title={balDiff !== 0 && Number.isFinite(balTarget) ? `${balDiff > 0 ? 'Dépôt' : 'Remboursement'} de ${fmtMoney(Math.abs(balDiff), currency)} (ajustement)` : undefined}
                >
                  Ajuster le solde
                </Button>
                <span className="mnd-muted" style={{ fontSize: 10.5 }}>
                  saisir le solde voulu, l’écart s’écrit comme {balDiff >= 0 ? 'un dépôt' : 'un remboursement'} d’ajustement, tracé au registre.
                </span>
              </div>
            </div>
          </Field>
        )}
        <Field label="Note · facultatif">
          <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          {family && <Button variant="ghost" onClick={del} style={{ color: 'var(--copper-700)' }}>Supprimer</Button>}
          <Button variant="copper" style={{ flex: 1 }} onClick={save} disabled={!name.trim()}>
            {family ? 'Enregistrer' : 'Créer le compte'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/* ---------- Verser / rembourser / CORRIGER un avoir ---------- */
/* CORRIGER PASSE PAR LA MÊME MODALE — 22 août 2026, « je veux lui changer de
   caisse ». Un second formulaire aurait dérivé du premier au premier champ
   ajouté, et les deux se seraient contredits sur la même écriture : c’est la
   faute du registre des encaissements, refaite trois fois cette semaine.
   `edite` bascule la modale de « poser » à « reprendre ». */
/* ══ OUVRIR UNE CAGNOTTE DU FOYER — 10 octobre 2026 (la genèse des prix) ══
   « Vous mettez de côté, la Maison ajoute. » Trois paliers ; l'ajout est
   plafonné pour que la remise famille et la Cagnotte ensemble ne dépassent
   jamais 25 % ; en 2 fois dès 100 000 F, en 3 fois dès 200 000 F. Ouvrir
   n'encaisse rien : le premier versement suit, dans la fenêtre de dépôt
   (une caisse, un moyen), et l'ajout se pose avec le dernier. */
function CagnotteModal({ famille, remiseFamillePct: r, currency, branchId, onClose, onOuverte }: {
  famille: Family; remiseFamillePct: number; currency: string; branchId: string;
  onClose: () => void; onOuverte: (c: Cagnotte) => void;
}) {
  const [palier, setPalier] = useState(PALIERS[1].verseXof);
  const [parts, setParts] = useState(1);
  const choisi = PALIERS.find((p) => p.verseXof === palier) ?? PALIERS[0];
  const ajout = ajoutDeLaMaison(choisi, r);
  const permises = partsPermises(palier);
  const nParts = permises.includes(parts) ? parts : 1;
  const ouvrir = () => {
    const jour = todayISO();
    const c: Cagnotte = {
      id: `cg-${uid()}`, branchId, familyId: famille.id, verseXof: palier, ajoutXof: ajout, parts: nParts,
      ouverteLe: jour, valableJusquau: valableJusquau(jour), remiseFamillePct: r,
    };
    cagnottesStore.set((prev) => [...prev, c]);
    onOuverte(c);
  };
  return (
    <Modal onClose={onClose} title={`Ouvrir une Cagnotte du Foyer · ${famille.name}`}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="mnd-muted" style={{ fontSize: 13, lineHeight: 1.6 }}>
          Le foyer met de côté, la Maison ajoute. Chaque tête du foyer y puise, enfants compris, pour toute prestation, pendant douze lunes.
        </div>
        <Field label="Le palier">
          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
            {PALIERS.map((p) => (
              <button key={p.verseXof} type="button" className={`tre-chip ${palier === p.verseXof ? 'is-on' : ''}`} onClick={() => setPalier(p.verseXof)}>
                {fmtMoney(p.verseXof, currency)} · +{fmtMoney(ajoutDeLaMaison(p, r), currency)}
              </button>
            ))}
          </div>
        </Field>
        <Field label="En combien de fois">
          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
            {permises.map((n) => (
              <button key={n} type="button" className={`tre-chip ${nParts === n ? 'is-on' : ''}`} onClick={() => setParts(n)}>
                {n === 1 ? 'En une fois' : `En ${n} fois`}
              </button>
            ))}
          </div>
        </Field>
        <div style={{ border: '1px solid var(--copper-300)', borderLeft: '3px solid var(--color-copper)', borderRadius: 3, padding: '9px 12px', fontSize: 13, lineHeight: 1.6 }}>
          Le foyer verse <b>{fmtMoney(palier, currency)}</b>{nParts > 1 ? ` en ${nParts} fois` : ''} ; la Maison ajoute <b>{fmtMoney(ajout, currency)}</b> avec le dernier versement : <b>{fmtMoney(palier + ajout, currency)}</b> de crédit pour le foyer.
          {ajout < Math.floor((palier * choisi.ajoutPct) / 100 / 500) * 500 && (
            <span className="mnd-muted" style={{ display: 'block', marginTop: 4 }}>
              L’ajout est plafonné : avec la remise famille de {r} %, l’avantage ne dépasse jamais 25 %.
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="copper" style={{ flex: 1 }} onClick={ouvrir}>Ouvrir et encaisser le premier versement</Button>
        </div>
      </div>
    </Modal>
  );
}

function DepositModal({
  initHolder, kind, currency, branchId, clients, families, credits, edite, cagnotte, montantPropose, onClose,
}: {
  initHolder: CreditHolder;
  kind: 'depot' | 'remboursement';
  edite?: CreditMovement;
  /** Un versement sur la Cagnotte du Foyer (10 octobre 2026). */
  cagnotte?: Cagnotte;
  montantPropose?: number;
  currency: string;
  branchId: string;
  clients: Client[];
  families: Family[];
  credits: CreditMovement[];
  onClose: () => void;
}) {
  /* Le porteur peut être fixé d'avance (depuis une famille) ou résolu depuis une
     cliente choisie (bouton « Verser un avoir » global). */
  const fixed = initHolder.id !== '';
  const [clientId, setClientId] = useState(initHolder.type === 'client' ? initHolder.id : '');
  const chosenClient = clients.find((c) => c.id === clientId);
  const holder: CreditHolder = fixed
    ? initHolder
    : chosenClient ? holderOf(chosenClient, families) : { type: 'client', id: '' };
  const holderReady = holder.id !== '';
  /* Le solde de référence est celui SANS ce mouvement : sinon, corriger un
     dépôt le compterait deux fois — une fois tel qu’il est, une fois tel
     qu’on le réécrit. */
  const autresMouvements = edite ? credits.filter((m) => m.id !== edite.id) : credits;
  const balance = holderReady ? creditBalanceOf(autresMouvements, holder) : 0;
  const holderName = holder.type === 'family'
    ? families.find((f) => f.id === holder.id)?.name ?? 'Compte famille'
    : clients.find((c) => c.id === holder.id)?.name ?? '';

  const [amount, setAmount] = useState(edite ? String(edite.fx ? edite.fx.amount : edite.amountXof) : (montantPropose ? String(montantPropose) : ''));
  const [date, setDate] = useState(edite?.date?.slice(0, 10) ?? todayISO());
  const [note, setNote] = useState(edite?.note ?? '');

  /* ── L'ARGENT A UNE CAISSE — 19 août 2026 ────────────────────────
     « Verser un avoir doit aller dans une caisse et être retracé. » Le
     compte de la cliente se créditait, et les billets n'entraient nulle
     part : aucun tiroir ne les connaissait. Le dépôt nomme désormais sa
     caisse (elle ENTRE) et son moyen ; le remboursement aussi (elle SORT).
     Le relevé de la caisse, dans Dépenses, les montre ligne à ligne. */
  const [cashboxes] = useCashboxes();
  const [methodsPose] = usePaymentMethods();
  /* TOUTES LES CAISSES, DEVISES COMPRISES — 22 août 2026. Un avoir peut être
     versé en dollars ; le compte de la cliente se crédite en francs, et le
     tiroir compte ses billets. */
  const caissesMaison = cashboxes.filter((b) => b.branchId === branchId);
  const caisseParDefaut = (caissesMaison.find((b) => b.name === 'Terrasse · Tiroir espèces') ?? caissesMaison.find((b) => b.name === 'Caisse principale') ?? caissesMaison[0])?.name ?? 'Caisse principale';
  const [boxName, setBoxName] = useState(edite?.cashbox ?? '');
  const caisseActive = caissesMaison.some((b) => b.name === boxName) ? boxName : caisseParDefaut;
  /* LA LISTE DES PARAMÈTRES, PAS UNE COPIE — 5 septembre 2026. Voir
     `moyensAOffrir` : ajouter « Chèque » à l'encaissement doit se voir ici. */
  const MOYENS = moyensAOffrir(methodsPose, edite?.method);
  const [moyen, setMoyen] = useState(edite?.method || MOYENS[0] || '');
  const [enDevise, setEnDevise] = useState(edite?.fx ? String(edite.amountXof) : '');
  const caisseChoisie = caissesMaison.find((b) => b.name === caisseActive);
  /* LE MONTANT SE DIT DANS LA MONNAIE DU TIROIR — 23 août 2026. `amount`
     porte donc des dollars quand la caisse en tient ; le franc suit. */
  const montants = montantsDuTiroir(caisseChoisie, currency, amount, enDevise);

  const amountNum = montants.xof;
  const tooMuch = kind === 'remboursement' && amountNum > balance;
  /* ON NE RABOTE PAS UN AVOIR DÉJÀ CONSOMMÉ. Ramener ce dépôt sous ce que la
     cliente a déjà utilisé rendrait son compte débiteur — un solde négatif
     qu’aucun écran ne sait lire. On le refuse en le disant. */
  const troppeu = kind === 'depot' && !!edite && balance + amountNum < 0;
  const canSave = holderReady && amountNum > 0 && !tooMuch && !troppeu;


  const save = () => {
    if (!canSave) return;
    const corps = {
      amountXof: amountNum,
      date: date || todayISO(),
      note: note.trim() || undefined,
      cashbox: caisseActive,
      method: moyen,
      fx: montants.fx,
    };
    if (edite) {
      /* L’IDENTIFIANT NE BOUGE PAS : la ligne du registre des encaissements
         en est dérivée (`r-cre-<id>`), et le journal des gestes suit la pièce
         par lui. Une correction doit rester la MÊME écriture, corrigée. */
      creditMovementsStore.set((prev) => prev.map((m) => (m.id === edite.id ? { ...m, ...corps } : m)));
      onClose();
      return;
    }
    creditMovementsStore.set((prev) => [...prev, {
      id: uid(), branchId, holderType: holder.type, holderId: holder.id, kind,
      ...corps,
      ...(cagnotte && kind === 'depot' ? { cagnotteId: cagnotte.id, note: corps.note ?? 'Cagnotte du Foyer · versement' } : {}),
    }]);
    /* LE DERNIER VERSEMENT POSE L'AJOUT DE LA MAISON, dans le même geste. */
    if (cagnotte && kind === 'depot') poseLAjoutSiVerse(cagnotte.id, corps.date);
    onClose();
  };

  const title = edite
    ? (kind === 'depot' ? 'Corriger ce versement.' : 'Corriger ce remboursement.')
    : (kind === 'depot' ? 'Verser un avoir.' : 'Rembourser un avoir.');
  /* UN DÉPÔT NEUF NE S'ÉCRIT PLUS ICI — 14 décembre 2026 (Portes, V5) : la
     vente de la Caisse le reçoit (`/caisse?avoir=`), avec le moyen, la caisse
     du moyen, la date du jour et qui encaisse. Cette fenêtre garde le
     remboursement (l'argent SORT) et la correction d'une ligne écrite. Aucun
     chemin n'y mène plus pour un dépôt ; si l'un renaissait, il lirait ceci. */
  if (kind === 'depot' && !edite) {
    return (
      <Modal title={title} onClose={onClose} width={440}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }} data-comptes="depot-a-la-caisse">
          <p className="mnd-muted" style={{ fontSize: 13, lineHeight: 1.6, margin: 0 }}>
            Un avoir se verse dans la vente de la Caisse : le moyen, la caisse du moyen, la date du jour et qui encaisse y sont dits. Touchez « Verser un avoir » depuis le compte, ou « + Verser un avoir » en tête de l’écran.
          </p>
          <Button variant="ghost" onClick={onClose}>Fermer</Button>
        </div>
      </Modal>
    );
  }
  return (
    <Modal title={title} onClose={onClose} width={480}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {!fixed && (
          <Field label="Cliente · son compte reçoit l'avoir">
            <ClientPicker value={clientId} onChange={setClientId} placeholder="Choisir la cliente…" />
            {chosenClient && (
              <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 6 }}>
                Compte crédité : <b style={{ color: 'var(--color-indigo)' }}>{holderName}</b>
                {holder.type === 'family' ? ' (compte famille)' : ' (compte individuel)'}
              </div>
            )}
          </Field>
        )}
        {holderReady && (
          <div className="trf-coffre-suggest" style={{ background: 'var(--surface-card)' }}>
            <div className="mnd-muted" style={{ fontSize: 12 }}>
              {holderName} · avoir actuel : <b style={{ color: 'var(--color-indigo)' }}>{fmtMoney(balance, currency)}</b>
            </div>
          </div>
        )}
        <Field label={`Montant ${kind === 'depot' ? 'versé' : 'remboursé'} · ${montants.devise}`}>
          <Input inputMode="decimal" value={amount} placeholder="0" onChange={(e) => setAmount(nettoieLeMontant(e.target.value, montants.enDevise))} />
          {tooMuch && <div style={{ fontSize: 11.5, color: '#8f3b30', marginTop: 6 }}>Le remboursement dépasse l'avoir disponible.</div>}
          {troppeu && (
            <div style={{ fontSize: 11.5, color: '#8f3b30', marginTop: 6 }}>
              Ce compte a déjà utilisé plus que cela. Descendre si bas le rendrait débiteur,
              il faut d’abord reprendre les usages.
            </div>
          )}
        </Field>
        <Field label={kind === 'depot' ? 'Moyen de règlement' : 'Rendu par'}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {MOYENS.map((p) => (
              <button key={p} type="button" className={`tre-chip ${moyen === p ? 'is-on' : ''}`} onClick={() => setMoyen(p)}>{p}</button>
            ))}
          </div>
        </Field>
        <Field label={kind === 'depot' ? 'Caisse créditée' : 'Caisse débitée'}>
          {caissesMaison.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {caissesMaison.map((b) => (
                <button key={b.id} type="button" className={`tre-chip ${caisseActive === b.name ? 'is-on' : ''}`} onClick={() => setBoxName(b.name)}>{b.name}</button>
              ))}
            </div>
          ) : (
            <span className="mnd-muted" style={{ fontSize: 12 }}>Aucune caisse en {currency}, l'écriture citera « Caisse principale ».</span>
          )}
        </Field>
        <ContrepartieMaison
          caisse={caisseChoisie}
          maison={currency}
          saisie={amount}
          contrepartie={enDevise}
          onChange={setEnDevise}
          sortant={kind === 'remboursement'}
        />
        <Field label="Date">
          <ChampDeDate compact sens="arriere" value={date} onChange={setDate} />
        </Field>
        <Field label="Note · facultatif">
          <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant={kind === 'depot' ? 'copper' : 'ghost'} style={{ flex: 1 }} onClick={save} disabled={!canSave}>
            {edite
              ? 'Enregistrer la correction'
              : kind === 'depot' ? `Verser ${amountNum > 0 ? fmtMoney(amountNum, currency) : ''}` : `Rembourser ${amountNum > 0 && !tooMuch ? fmtMoney(amountNum, currency) : ''}`}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/* ---------- Registre des mouvements d'un compte ---------- */
function LedgerModal({
  holder, title, currency, credits, clients, onDeposit, onCorriger, onClose,
}: {
  holder: CreditHolder;
  title: string;
  currency: string;
  credits: CreditMovement[];
  clients: Client[];
  onDeposit: (kind: 'depot' | 'remboursement') => void;
  /* CORRIGER SE FAIT D’OÙ L’ON VOIT — 22 août 2026. Le registre du compte est
     l’endroit où l’on repère une ligne fausse ; il doit donc y mener. */
  onCorriger: (m: CreditMovement) => void;
  onClose: () => void;
}) {
  const rows = credits
    .filter((m) => m.holderType === holder.type && m.holderId === holder.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const balance = creditBalanceOf(credits, holder);
  const nameOf = (id?: string) => clients.find((c) => c.id === id)?.name;
  /* L'USAGE NOMME SA FACTURE — 20 août : « besoin de voir comment a été
     utilisé l'avoir ». « Réglé · Faith » disait qui, jamais QUOI : la pièce
     se retrouve par son numéro, et s'ouvre d'un clic. */
  const [invoices] = useInvoices();
  const navigate = useNavigate();
  const factureDe = (m: CreditMovement) => invoices.find((i) => i.id === m.invoiceId);
  /* L'AVOIR DÉPENSÉ POUR UNE FACTURE DISPARUE se rend d'un geste (3 octobre
     2026) : avant ce jour, supprimer la pièce d'un rendez-vous déjà effacé
     laissait le compte débité. Voir `usagesSansFacture`. */
  const orphelins = new Set(usagesSansFacture(rows, invoices).map((m) => m.id));
  const rendre = async (m: CreditMovement) => {
    if (!await demande({
      quoi: 'Avoir',
      titre: `Rendre ${fmtMoney(m.amountXof, currency)} à l’avoir ?`,
      dit: 'La facture que cet avoir réglait n’existe plus. Le montant revient sur le compte, prêt à servir.',
      accepter: 'Rendre à l’avoir',
      refuser: 'Laisser',
    })) return;
    creditMovementsStore.set((prev) => prev.filter((x) => x.id !== m.id));
  };
  const label = (m: CreditMovement) => {
    if (m.kind === 'depot') return 'Dépôt d’avoir';
    if (m.kind === 'remboursement') return 'Remboursement';
    const inv = factureDe(m);
    return `Réglé${inv ? ` · ${inv.number}` : ''}${m.forClientId ? ` · ${nameOf(m.forClientId) ?? 'membre'}` : ''}`;
  };

  return (
    <Modal title={`Avoir · ${title}`} onClose={onClose} width={500}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="trf-coffre-suggest" style={{ background: 'var(--surface-card)', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="mnd-muted" style={{ fontSize: 12 }}>Solde d'avoir</span>
          <span style={{ fontFamily: 'var(--font-serif)', fontSize: 22, color: 'var(--color-indigo)' }}>{fmtMoney(balance, currency)}</span>
        </div>
        {rows.length === 0 ? (
          <div className="mnd-muted" style={{ fontSize: 12.5 }}>Aucun mouvement pour ce compte.</div>
        ) : (
          <div style={{ maxHeight: 300, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
            {rows.map((m) => (
              <div key={m.id} className="trf-coffre-row" style={{ paddingLeft: 0, paddingRight: 0 }}>
                <span className={`trf-coffre-row__icon trf-coffre-row__icon--${m.kind === 'depot' ? 'depot' : 'virement'}`}>{m.kind === 'depot' ? '↑' : '↓'}</span>
                <span className="trf-coffre-row__main">
                  <span className="trf-coffre-row__title">{label(m)}</span>
                  <span className="trf-coffre-row__meta">{frDay(m.date)}{m.cashbox ? ` · ${m.cashbox}` : ''}{m.method ? ` · ${m.method}` : ''}{m.note ? ` · ${m.note}` : ''}</span>
                  {m.kind !== 'usage' && (
                    <button
                      type="button"
                      onClick={() => onCorriger(m)}
                      style={{ alignSelf: 'flex-start', cursor: 'pointer', background: 'none', border: 'none', padding: 0, font: 'inherit', fontSize: 11, fontWeight: 600, color: 'var(--copper-700)' }}
                    >
                      Corriger
                    </button>
                  )}
                  {orphelins.has(m.id) && (
                    <button
                      type="button"
                      onClick={() => void rendre(m)}
                      style={{ alignSelf: 'flex-start', cursor: 'pointer', background: 'none', border: 'none', padding: 0, font: 'inherit', fontSize: 11, fontWeight: 600, color: 'var(--copper-700)' }}
                    >
                      Sa facture n’existe plus · Rendre à l’avoir
                    </button>
                  )}
                  {m.kind === 'usage' && factureDe(m) && (
                    <button
                      type="button"
                      onClick={() => navigate(`/factures?id=${m.invoiceId}`)}
                      style={{ alignSelf: 'flex-start', cursor: 'pointer', background: 'none', border: 'none', padding: 0, font: 'inherit', fontSize: 11, fontWeight: 600, color: 'var(--copper-700)' }}
                    >
                      Ouvrir la facture →
                    </button>
                  )}
                </span>
                <span className={`trf-coffre-row__amount trf-coffre-row__amount--${m.kind === 'depot' ? 'depot' : 'virement'}`}>
                  {m.kind === 'depot' ? '+' : '−'}{fmtMoney(m.amountXof, currency)}
                </span>
              </div>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', gap: 10, marginTop: 2 }}>
          <Button variant="copper" style={{ flex: 1 }} onClick={() => onDeposit('depot')}>Verser</Button>
          <Button variant="ghost" onClick={() => onDeposit('remboursement')} disabled={balance <= 0}>Rembourser</Button>
        </div>
      </div>
    </Modal>
  );
}
