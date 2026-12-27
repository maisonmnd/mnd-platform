import { useEffect, useRef } from 'react';
import type { Appointment } from '../../../../shared/agenda';
import { apptPaidXof } from '../../../../shared/agenda-pur';
import { useProducts, useServices, type Service } from '../../../../shared/catalog';
import { fmtMoney } from '../../../../shared/currency';
import { invoiceReglements, invoiceResteXof, invoiceTotal, ligneNetXof, useInvoices, type Invoice } from '../../../../shared/finance';
import { ligneNetteXof } from '../../../../shared/gamme';
import {
  apptDepositCreditXof, apptDuTotalXof, apptTotalXof, libelleDit, lignesDeLaNote, nomDuSoinDit,
} from './_shared';

/* ══ LA FACTURE DÉPLIÉE — 2 décembre 2026 ════════════════════════════════
   « La vue calendrier, j'aimerais pouvoir déplier pour voir toute la
   facture » (Yéman). Une flèche sur la carte d'un rendez-vous, dans la vue
   jour, ouvre sous elle ce que la cliente doit et ce qu'elle a déjà donné,
   sans quitter la grille.

   DEUX LECTURES, JAMAIS MÊLÉES :
   · le rendez-vous a sa FACTURE (une pièce `facture` qui porte son
     `apptId`) : la pièce fait foi, ligne par ligne, avec ses remises, ses
     versements et son reste (`invoiceTotal`, `invoiceReglements`,
     `invoiceResteXof`, les juges de toute la Maison) ;
   · pas encore de facture : SA NOTE, au même calcul que la fenêtre du
     rendez-vous et le Carnet (`lignesDeLaNote`, `apptDuTotalXof`), l'acompte
     vérifié et ce qui est déjà encaissé.
   Les montants passent tous par `fmtMoney`, dans la devise de la branche ;
   les noms des soins, par leurs mots en clair. Le Calendrier ne montre la
   flèche qu'à qui voit les prix. */

const JOUR_DIT = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
/** « 2 décembre 2026 » : toute date qu'on lit porte son année. */
export const jourDit = (iso: string | undefined): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  return m ? JOUR_DIT.format(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : '';
};

/** Les pièces d'un rendez-vous : ses factures (jamais un devis), la plus ancienne d'abord. */
export const facturesDuRdv = (invoices: readonly Invoice[], apptId: string): Invoice[] =>
  invoices.filter((i) => i.kind === 'facture' && i.apptId === apptId)
    .sort((x, y) => (x.date === y.date ? x.number.localeCompare(y.number) : x.date.localeCompare(y.date)));

type Ligne = { cle: string; nom: string; detail?: string; montant?: number; moins?: boolean };

/** Ce qu'une remise de ligne retire, dit en clair (« − 10 % », « − 5 000 F »). */
const remiseDite = (pct: number, xof: number, money: (n: number) => string): string | undefined => {
  const morceaux = [pct > 0 ? `− ${pct} %` : '', xof > 0 ? `− ${money(xof)}` : ''].filter(Boolean);
  return morceaux.length ? `remise ${morceaux.join(' puis ')}` : undefined;
};

function LignesDeLaFacture({ lignes, money }: { lignes: Ligne[]; money: (n: number) => string }) {
  return (
    <ul className="trc-facture__lignes">
      {lignes.map((l) => (
        <li key={l.cle} className={l.moins ? 'is-moins' : undefined}>
          <span className="trc-facture__nom">
            {l.nom}
            {l.detail && <span className="trc-facture__detail">{l.detail}</span>}
          </span>
          {l.montant !== undefined && <span className="trc-facture__mt">{l.moins ? `− ${money(l.montant)}` : money(l.montant)}</span>}
        </li>
      ))}
    </ul>
  );
}

function Versements({ titre, lignes, money }: { titre: string; lignes: { cle: string; dit: string; montant: number }[]; money: (n: number) => string }) {
  if (!lignes.length) return null;
  return (
    <div className="trc-facture__recu">
      <p className="trc-facture__sur">{titre}</p>
      <ul className="trc-facture__lignes">
        {lignes.map((v) => (
          <li key={v.cle}><span className="trc-facture__nom">{v.dit}</span><span className="trc-facture__mt">{money(v.montant)}</span></li>
        ))}
      </ul>
    </div>
  );
}

function Reste({ reste, money }: { reste: number; money: (n: number) => string }) {
  return reste > 0
    ? <p className="trc-facture__reste"><span>Reste à régler</span><span>{money(reste)}</span></p>
    : <p className="trc-facture__reste is-regle"><span>Réglé</span></p>;
}

export function FactureDepliee({
  a, byId, currency, nom, onFermer, onEncaisser, placement,
}: {
  a: Appointment;
  byId: Map<string, Service>;
  currency: string;
  nom: string;
  onFermer: () => void;
  /** Absent : rien à encaisser, ou pas le droit. */
  onEncaisser?: () => void;
  /** Où le panneau se pose dans sa colonne (sous la carte, ou au-dessus quand la journée finit). */
  placement: React.CSSProperties;
}) {
  const [invoices] = useInvoices();
  const [services] = useServices();
  const [produits] = useProducts();
  const money = (n: number) => fmtMoney(n, currency);
  const boite = useRef<HTMLDivElement>(null);

  /* Échap replie ; le panneau prend le focus pour qu'on le lise au clavier. */
  useEffect(() => {
    boite.current?.focus({ preventScroll: true });
    const touche = (e: KeyboardEvent) => { if (e.key === 'Escape') onFermer(); };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, [onFermer]);

  const pieces = facturesDuRdv(invoices, a.id);

  const contenu = pieces.length > 0 ? (
    <>
      {pieces.map((p) => {
        const lignes: Ligne[] = p.lines.map((l) => ({
          cle: l.id,
          nom: l.qty > 1 ? `${libelleDit(l.label, services)} × ${l.qty}` : libelleDit(l.label, services),
          detail: remiseDite(l.discountPct, l.discountXof ?? 0, money),
          montant: ligneNetXof(l),
        }));
        const sousTotal = p.lines.reduce((n, l) => n + ligneNetXof(l), 0);
        const total = invoiceTotal(p);
        if (sousTotal - total > 0) {
          lignes.push({
            cle: 'remise', moins: true, montant: sousTotal - total,
            nom: p.discountLabel?.trim() || 'Remise',
            detail: p.globalDiscountPct > 0 ? `${p.globalDiscountPct} %` : undefined,
          });
        }
        const recus = invoiceReglements(p).map((v) => ({
          cle: v.id,
          dit: [jourDit(v.date), v.time, v.method, v.encaissePar ? `par ${v.encaissePar}` : ''].filter(Boolean).join(' · '),
          montant: v.amountXof,
        }));
        return (
          <section key={p.id} className="trc-facture__piece" aria-label={`Facture ${p.number}`}>
            <p className="trc-facture__sur">Facture {p.number} · {jourDit(p.date)}</p>
            <LignesDeLaFacture lignes={lignes} money={money} />
            <p className="trc-facture__total"><span>Total</span><span>{money(total)}</span></p>
            <Versements titre="Reçu" lignes={recus} money={money} />
            <Reste reste={invoiceResteXof(p)} money={money} />
          </section>
        );
      })}
    </>
  ) : (() => {
    /* PAS ENCORE DE FACTURE : sa note, au calcul de la fenêtre. */
    const note = lignesDeLaNote(a, byId);
    const totalRituel = apptTotalXof(a, byId);
    /* Les lignes exceptionnelles (27 décembre 2026) comptent avec les gestes. */
    const libres = (a.lignesLibres ?? []).map((l) => ({ libelle: l.libelle, prixXof: Math.max(0, Math.round(l.prixXof)) }));
    const sommeDesLignes = note.reduce((n, l) => n + l.net, 0) + libres.reduce((n, l) => n + l.prixXof, 0);
    /* Les prix ligne à ligne seulement s'ils tombent sur le total : sinon
       (forfait, prix figé, arrondi), les noms seuls et le prix du rituel. */
    const parLigne = !a.forfait && sommeDesLignes === totalRituel;
    const lignes: Ligne[] = note.map((l) => {
      const r = a.remisesLignes?.[l.i];
      return {
        cle: `s-${l.i}`,
        nom: nomDuSoinDit(l.sv),
        detail: parLigne ? remiseDite(Math.max(0, r?.pct ?? 0), Math.max(0, r?.xof ?? 0), money) : undefined,
        montant: parLigne ? l.net : undefined,
      };
    });
    libres.forEach((l, i) => lignes.push({ cle: `x-${i}`, nom: l.libelle, montant: parLigne ? l.prixXof : undefined }));
    if (!note.length && !libres.length && a.forfait?.nom) lignes.push({ cle: 'nom-du-forfait', nom: a.forfait.nom.trim() });
    const prixDuRituel = a.forfait ? Math.max(0, Math.round(a.forfait.totalXof)) : totalRituel;
    if (!parLigne) lignes.push({ cle: 'prix', nom: a.forfait ? 'Forfait' : 'Prix du rituel', montant: prixDuRituel });
    const nomDuProduit = new Map(produits.map((x) => [x.id, x.name]));
    let sommeGamme = 0;
    for (const g of a.gamme ?? []) {
      const net = ligneNetteXof(g);
      sommeGamme += net;
      lignes.push({
        cle: `g-${g.id}`,
        nom: `${nomDuProduit.get(g.id) ?? 'Produit de la Gamme'}${g.qty > 1 ? ` × ${g.qty}` : ''}`,
        detail: remiseDite(Math.max(0, g.remise?.pct ?? 0), Math.max(0, g.remise?.xof ?? 0), money),
        montant: net,
      });
    }
    const duEnTout = apptDuTotalXof(a, byId);
    /* La remise du rendez-vous (son pourcentage porte aussi sur la Gamme,
       ses francs sur les gestes) : ce qui sépare les lignes du total. */
    const remise = prixDuRituel + sommeGamme - duEnTout;
    if (remise > 0) {
      lignes.push({ cle: 'remise', moins: true, montant: remise, nom: 'Remise', detail: (a.discountPct ?? 0) > 0 ? `${a.discountPct} %` : undefined });
    }
    const acompte = apptDepositCreditXof(a);
    const recus = [
      ...(acompte > 0 ? [{ cle: 'acompte', dit: 'Acompte vérifié', montant: acompte }] : []),
      ...(a.payments?.length
        ? a.payments.map((v) => ({ cle: v.id, dit: [jourDit(v.date), v.method].filter(Boolean).join(' · ') || 'Versement', montant: v.amountXof }))
        : apptPaidXof(a) > 0 ? [{ cle: 'deja', dit: 'Déjà encaissé', montant: apptPaidXof(a) }] : []),
    ];
    const reste = Math.max(0, duEnTout - acompte - apptPaidXof(a));
    return (
      <section className="trc-facture__piece" aria-label="Sa note">
        <p className="trc-facture__sur">Sa note · pas encore facturée</p>
        <LignesDeLaFacture lignes={lignes} money={money} />
        <p className="trc-facture__total"><span>Total</span><span>{money(duEnTout)}</span></p>
        {(a.depositXof ?? 0) > 0 && !a.depositConfirmed && (
          <p className="trc-facture__note">Acompte de {money(a.depositXof ?? 0)} demandé, pas encore vérifié : il ne se déduit pas.</p>
        )}
        <Versements titre="Reçu" lignes={recus} money={money} />
        <Reste reste={reste} money={money} />
      </section>
    );
  })();

  return (
    <div
      ref={boite}
      className="trc-facture"
      role="region"
      aria-label={`La facture de ${nom}`}
      tabIndex={-1}
      style={placement}
      /* La colonne prend un rendez-vous au toucher d'un créneau vide : rien de
         ce qui se touche ici ne doit lui parvenir. */
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onDragStart={(e) => { e.preventDefault(); e.stopPropagation(); }}
    >
      <div className="trc-facture__tete">
        <p className="trc-facture__qui">{nom}</p>
        <button type="button" className="trc-facture__replier" onClick={onFermer}>Replier</button>
      </div>
      {contenu}
      {onEncaisser && (
        <button type="button" className="trc-facture__encaisser" onClick={onEncaisser}>Encaisser</button>
      )}
    </div>
  );
}
