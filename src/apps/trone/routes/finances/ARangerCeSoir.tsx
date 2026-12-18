import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from '../../../../ds/components';
import { demandeUnTexte } from '../../../../ds/demande';
import { useBranch } from '../../../../shared/branches';
import { useStaff as useMaTete } from '../../../../shared/auth';
import { fmtMoney } from '../../../../shared/currency';
import { useClients } from '../../../../shared/clients';
import { useSettings } from '../../../../shared/settings';
import { usePiecesDeLaMaison, useRdvsDeLaMaison } from '../../../../shared/essai';
import { invoiceResteXof } from '../../../../shared/finance-pur';
import { montantsPortes } from '../../../../shared/une-seule-porte-pur';
import { aRattacher } from '../../../../shared/mnd-pay-pur';
import { mndPayOuvert, useDemandesMndPay } from '../../../../shared/mnd-pay';
import { useClotures, usePointages } from '../../../../shared/caisse-du-soir';
import { cashboxCurrency, useCashboxes } from '../../../../shared/finance';
import {
  droitDeLEquipe, jourDejaClos, laPieceQuiPorteLaCollecte, lEquipePeutPoser, piecesProposees, raisonDite, refusDit,
  type CollecteARanger, type EntreeDuRegistre, type PieceProposable,
} from '../../../../shared/a-ranger-pur';
import {
  ditPasAElle, lisCeQuiEstARanger, metLaPartEnAvoir, rangeLaPart, rendsLaPart, trancheLExcedent, type ListeARanger,
} from '../../../../shared/a-ranger';
import { ageDit, ditLeRefusDuCredit, liberableMaintenant, porteurDit, type ReferenceDUnCreditEnSuspens } from '../../../../shared/reference-d-un-credit-pur';
import { lesReferencesDUnCreditEnSuspens, libereLaReferenceDuCredit } from '../../../../shared/reference-d-un-credit';
import { rapprocheeAuServeur } from './collecte-mtn';
import { useRegistreEncaissements } from './_shared';

/* ══ À RANGER CE SOIR — Portes du paiement, vague D, 17 décembre 2026 ══════
   Tout argent arrivé sans place évidente, en un seul endroit, le soir (la
   règle : shared/a-ranger-pur.ts ; le serveur : la fonction a-ranger).
   Visible de quiconque ouvre La journée. L'équipe POSE une part sur la pièce
   de sa cliente ; la direction TRANCHE le reste. La carte ne bloque JAMAIS
   « Clôturer » : elle ne dit rien à la clôture. Chaque ligne mène au geste
   qui existe déjà quand il y en a un (la vente, le compte MTN, le journal
   FedaPay, le relevé des encaissements).

   APRÈS LA CONTRE-RELECTURE (17 décembre) : la direction RENDS une part à la
   cliente (depuis une caisse qu'elle choisit) ou la met EN AVOIR, et de même
   l'excédent d'une collecte MTN (ou le note seulement : la carte dit que
   rien n'est sorti de la caisse) ; une collecte que la vente a posée mais
   que le serveur n'a pas lue rapprochée se montre « posée, à marquer », et
   se marque d'un toucher ; un rangement qui changerait un jour déjà
   clôturé le dit avant le geste. */

type Lecture = { etat: 'lecture' } | { etat: 'lu'; liste: ListeARanger } | { etat: 'souci'; dit: string };

const heureOuJour = (iso: string, aujourdhui: string): string => {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const local = new Date(ms + 3_600_000).toISOString();
  return local.slice(0, 10) === aujourdhui ? local.slice(11, 16) : `${local.slice(8, 10)}/${local.slice(5, 7)}`;
};

export function ARangerCeSoir({ aujourdhui }: { aujourdhui: string }) {
  const navigate = useNavigate();
  const { branch, branches, currency } = useBranch();
  const me = useMaTete();
  const [clients] = useClients();
  const [settings] = useSettings();
  const [invoices] = usePiecesDeLaMaison();
  const [rdvs] = useRdvsDeLaMaison();
  const [pointages] = usePointages();
  const [clotures] = useClotures();
  const [cashboxes] = useCashboxes();
  const registre = useRegistreEncaissements();
  const mndPayActif = mndPayOuvert(settings.mndPay);
  const demandes = useDemandesMndPay(branch.id, mndPayActif);
  const recoitLesSansMaison = (branches.find((b) => b.flagship) ?? branches[0])?.id === branch.id;
  const [lecture, setLecture] = useState<Lecture>({ etat: 'lecture' });
  const [enCours, setEnCours] = useState<string | null>(null);
  const [numeros, setNumeros] = useState<Record<string, string>>({});
  const [depuis, setDepuis] = useState<Record<string, string>>({});
  const f = (x: number) => fmtMoney(x, currency);

  const relis = useCallback(async () => {
    const r = await lisCeQuiEstARanger(branch.id, recoitLesSansMaison);
    if (r.ok) setLecture({ etat: 'lu', liste: r });
    else setLecture({ etat: 'souci', dit: r.erreur ?? refusDit(r.raison) });
  }, [branch.id, recoitLesSansMaison]);
  useEffect(() => { setLecture({ etat: 'lecture' }); void relis(); }, [relis]);

  /* Le rôle : celui que le serveur a lu ; avant, celui du poste (pour l'affichage seul). */
  const direction = lecture.etat === 'lu' ? lecture.liste.role === 'direction' : me?.role === 'souverain' || me?.role === 'gerant';
  const nomDe = (id?: string) => (id ? clients.find((c) => c.id === id)?.name ?? 'Cliente' : 'Cliente inconnue');

  const pieces: PieceProposable[] = useMemo(() => invoices.map((i) => ({
    id: i.id, number: i.number, kind: i.kind, status: i.status as string, clientId: i.clientId, forClientId: i.forClientId,
    branchId: i.branchId, date: i.date, fx: i.fx, resteXof: invoiceResteXof(i),
  })), [invoices]);

  /* Une ligne entière que pièces et rendez-vous portent déjà ne se range plus. */
  const portees = useMemo(() => montantsPortes({ pieces: invoices, rdvs }), [invoices, rdvs]);
  const entrees: EntreeDuRegistre[] = useMemo(() => {
    if (lecture.etat !== 'lu') return [];
    return (lecture.liste.registre ?? []).filter((e) => e.genre === 'part' || (portees.get(e.registre) ?? 0) < e.montantXof);
  }, [lecture, portees]);
  const collectes: CollecteARanger[] = lecture.etat === 'lu' ? lecture.liste.collectes ?? [] : [];
  const orphelines = mndPayActif ? aRattacher(demandes, invoices, Date.now()) : [];
  /* L14 resserré : un MTN noté sans référence, pas encore retrouvé au relevé. */
  const aPointer = useMemo(() => {
    const pointe = new Set(pointages.filter((p) => p.comment === 'releve').map((p) => p.id));
    return registre.filter((r) => r.aPointerAuReleve && !pointe.has(r.id));
  }, [registre, pointages]);

  const nombre = entrees.length + collectes.length + (orphelines.length ? 1 : 0) + (aPointer.length ? 1 : 0);
  const totalXof = entrees.reduce((s, e) => s + e.xof, 0) + collectes.reduce((s, c) => s + c.xof, 0)
    + orphelines.reduce((s, d) => s + d.montantXof, 0) + aPointer.reduce((s, r) => s + r.amountXof, 0);

  const range = async (e: EntreeDuRegistre, pieceId: string, numero?: string) => {
    setEnCours(`${e.registre}:${e.cle}`);
    const r = await rangeLaPart(direction, e.registre, e.cle, pieceId);
    setEnCours(null);
    if (r.ok) {
      toast(`${f(r.versementXof ?? e.xof)} rangé${numero ? ` sur la pièce ${numero}` : ''}.${(r.resteXof ?? 0) > 0 ? ` Elle doit encore ${f(r.resteXof ?? 0)}.` : ''}`);
      void relis();
    } else toast(r.erreur ?? refusDit(r.raison, r.pourquoi));
  };
  const rangeParNumero = (e: EntreeDuRegistre) => {
    const n = (numeros[`${e.registre}:${e.cle}`] ?? '').trim().toLowerCase();
    /* m7 : une pièce sans numéro ne casse plus la carte. */
    const p = n ? invoices.find((i) => String(i.number ?? '').trim().toLowerCase() === n) : undefined;
    if (!p) { toast('Aucune pièce de ce numéro dans cette maison.'); return; }
    void range(e, p.id, p.number);
  };
  const pasAElle = async (e: EntreeDuRegistre, lever: boolean) => {
    const mot = lever ? '' : await demandeUnTexte({
      quoi: 'À ranger ce soir', titre: 'Cet argent n’est pas à elle ?',
      dit: `${f(e.xof)} par KkiaPay. Dites en quelques mots ce que vous savez : la direction tranche.`,
      etiquette: 'Ce que vous savez', gabarit: 'Payé par sa sœur pour son propre rendez-vous.',
      accepter: 'Le dire à la direction', refuser: 'Ne rien faire',
    });
    if (mot === null) return;
    setEnCours(`${e.registre}:${e.cle}`);
    const r = await ditPasAElle(direction, e.registre, e.cle, mot);
    setEnCours(null);
    if (r.ok) { toast(lever ? 'La marque est levée.' : 'C’est dit : la direction tranche.'); void relis(); }
    else toast(r.erreur ?? refusDit(r.raison));
  };
  /* LES CAISSES D'OÙ RENDRE : celles de la maison, en francs (la base refuse les autres). */
  const caissesPourRendre = useMemo(() => cashboxes
    .filter((b) => b.branchId === branch.id && !b.horsBilan && cashboxCurrency(b) === 'XOF')
    .map((b) => b.name), [cashboxes, branch.id]);
  const optionsDeRendu = (caisseDeLEntree: string) => [caisseDeLEntree, ...caissesPourRendre.filter((n) => n !== caisseDeLEntree)];

  /* RENDU À LA CLIENTE, OU EN AVOIR : une part du registre (M5, direction). */
  const rendsOuAvoir = async (e: EntreeDuRegistre, geste: 'rendu' | 'avoir') => {
    const cle = `${e.registre}:${e.cle}`;
    const caisse = depuis[cle] || 'KkiaPay';
    const mot = await demandeUnTexte(geste === 'rendu' ? {
      quoi: 'À ranger ce soir', titre: 'Rendre cet argent à la cliente ?',
      dit: `${f(e.xof)} reçus par KkiaPay. La caisse KkiaPay les reçoit, et ils sortent de « ${caisse} », aujourd’hui. Dites comment ils ont été rendus.`,
      etiquette: 'Comment', gabarit: caisse === 'KkiaPay' ? 'Remboursé par KkiaPay, référence…' : 'Rendu en espèces au comptoir.',
      accepter: 'Écrire le rendu', refuser: 'Ne rien faire',
    } : {
      quoi: 'À ranger ce soir', titre: 'Mettre cet argent en avoir ?',
      dit: `${f(e.xof)} reçus par KkiaPay vont au compte de ${nomDe(e.clientId)} (sa famille, si elle en a une), caisse KkiaPay, aujourd’hui.`,
      etiquette: 'Un mot (facultatif)', gabarit: 'Pour sa prochaine séance.', facultatif: true,
      accepter: 'Mettre en avoir', refuser: 'Ne rien faire',
    });
    if (mot === null) return;
    setEnCours(cle);
    const r = geste === 'rendu'
      ? await rendsLaPart(e.registre, e.cle, branch.id, mot, caisse === 'KkiaPay' ? undefined : caisse)
      : await metLaPartEnAvoir(e.registre, e.cle, branch.id, mot);
    setEnCours(null);
    if (r.ok) { toast(geste === 'rendu' ? `${f(e.xof)} rendus : l’entrée et la sortie sont écrites.` : `${f(e.xof)} mis en avoir.`); void relis(); }
    else toast(r.erreur ?? refusDit(r.raison));
  };

  /* L'EXCÉDENT D'UNE COLLECTE MTN (M5, direction) : rendu, en avoir, ou noté seulement. */
  const excedent = async (c: CollecteARanger, devient: 'rendu' | 'avoir' | 'mot') => {
    const caisse = depuis[c.reference] || 'MTN Collection';
    const mot = await demandeUnTexte(devient === 'rendu' ? {
      quoi: 'À ranger ce soir', titre: 'Rendre cet excédent à la cliente ?',
      dit: `${f(c.xof)} reçus par MTN au-delà de ce qui s’est posé sur la pièce. La caisse MTN Collection les reçoit, et ils sortent de « ${caisse} », aujourd’hui.`,
      etiquette: 'Comment', gabarit: 'Rendu en espèces au comptoir.',
      accepter: 'Écrire le rendu', refuser: 'Ne rien faire',
    } : devient === 'avoir' ? {
      quoi: 'À ranger ce soir', titre: 'Mettre cet excédent en avoir ?',
      dit: `${f(c.xof)} vont au compte de la cliente de la pièce, caisse MTN Collection, aujourd’hui.`,
      etiquette: 'Un mot (facultatif)', gabarit: 'Pour sa prochaine séance.', facultatif: true,
      accepter: 'Mettre en avoir', refuser: 'Ne rien faire',
    } : {
      quoi: 'À ranger ce soir', titre: 'Noter seulement ?',
      dit: `${f(c.xof)} reçus par MTN au-delà de la pièce. Noter seulement n’écrit rien d’autre que le mot : rien n’est sorti de la caisse, la trésorerie le garde à part.`,
      etiquette: 'Ce qu’il devient', gabarit: 'Laissé pour la séance de sa fille.',
      accepter: 'Noter seulement', refuser: 'Ne rien faire',
    });
    if (mot === null) return;
    setEnCours(c.reference);
    const r = await trancheLExcedent(c.reference, devient, mot, devient === 'rendu' && caisse !== 'MTN Collection' ? caisse : undefined);
    setEnCours(null);
    if (r.ok) {
      toast(devient === 'rendu' ? `${f(c.xof)} rendus : l’entrée et la sortie sont écrites.` : devient === 'avoir' ? `${f(c.xof)} mis en avoir.` : 'Noté : rien n’est sorti de la caisse.');
      void relis();
    } else toast(r.erreur ?? refusDit(r.raison));
  };

  /* « POSÉE, À MARQUER » (G1) : la vente a posé la part ; le serveur la marque rapprochée. */
  const marqueRapprochee = async (c: CollecteARanger, pieceId: string) => {
    setEnCours(c.reference);
    const r = await rapprocheeAuServeur(c.reference, pieceId);
    setEnCours(null);
    if (r.ok || r.deja) { toast('La collecte est marquée rapprochée.'); void relis(); }
    else toast(refusDit(r.erreur));
  };
  const versLeJournal = () => document.querySelector('[data-mnd-pay="journal"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <section className="lj-carte lj-ar" aria-label="À ranger ce soir" data-lj="a-ranger" data-a-ranger-nombre={nombre}>
      <div className="lj-carte__tete">
        <span className="lj-carte__titre">À ranger ce soir</span>
        <span className="lj-passage">
          {lecture.etat === 'lecture' ? 'Lecture…' : nombre === 0 ? 'rien' : `${nombre} ${nombre > 1 ? 'lignes' : 'ligne'} · ${f(totalXof)}`}
        </span>
      </div>

      {lecture.etat === 'souci' && (
        <p className="lj-vide" data-a-ranger="souci">La liste n’a pas pu se lire ({lecture.dit}). La clôture n’en dépend pas. <button type="button" className="lj-g" onClick={() => void relis()}>Relire</button></p>
      )}
      {lecture.etat === 'lu' && nombre === 0 && <p className="lj-vide" data-a-ranger="vide">Rien à ranger : tout l’argent reçu a sa place.</p>}

      {entrees.map((e) => {
        const cle = `${e.registre}:${e.cle}`;
        const droit = droitDeLEquipe(e);
        const proposees = e.genre === 'part' ? piecesProposees(e, pieces) : [];
        const occupe = enCours === cle;
        /* m2 : le rangement porte le jour d'arrivée de l'argent ; ce jour clôturé, la carte le dit avant le geste. */
        const clos = e.genre === 'part' ? jourDejaClos(e, clotures, branch.id) : null;
        return (
          <div className="lj-ligne" key={cle} data-a-ranger-ligne={e.genre} data-raison={e.raison}>
            <span className="lj-heure">{heureOuJour(e.at || e.le, aujourdhui)}</span>
            <span className="lj-qui-dit">
              <span className="lj-qui">{e.clientId ? nomDe(e.clientId) : e.sansMaison ? 'TPE KkiaPay, sans maison' : 'Cliente inconnue'}</span>
              <span className="lj-dit">{f(e.xof)} · KkiaPay · {raisonDite(e.raison)}{e.numero ? ` · pièce ${e.numero}` : ''}</span>
              {e.pasAElle && <span className="lj-libelle">Pas à elle, dit {e.pasAElle.par} : « {e.pasAElle.mot} »</span>}
              {clos && <span className="lj-libelle" data-a-ranger="jour-clos">Comptée au {clos.slice(8, 10)}/{clos.slice(5, 7)}, jour déjà clôturé : la poser sur une pièce change ce jour-là.</span>}
            </span>
            <span className={`lj-etat ${droit.ok ? 'ko' : 'cuivre'}`}>{droit.ok ? 'À poser' : 'Pour la direction'}</span>
            <span className="lj-gestes">
              {e.genre === 'part' && proposees.filter((p) => direction || lEquipePeutPoser(e, p)).map((p) => (
                <button type="button" key={p.id} className="lj-g plein" disabled={occupe} data-geste="poser" onClick={() => void range(e, p.id, p.number)}>
                  Poser sur {p.number ?? 'sa pièce'} ({f(p.resteXof)})
                </button>
              ))}
              {e.genre === 'part' && direction && (
                <span className="lj-ar-piece">
                  <input aria-label="Numéro de pièce" placeholder="N° de pièce" value={numeros[cle] ?? ''}
                    onChange={(ev) => setNumeros((m) => ({ ...m, [cle]: ev.target.value }))} />
                  <button type="button" className="lj-g" disabled={occupe || !(numeros[cle] ?? '').trim()} data-geste="trancher" onClick={() => rangeParNumero(e)}>Ranger ici</button>
                </span>
              )}
              {e.genre === 'part' && !e.pasAElle && (
                <button type="button" className="lj-g" disabled={occupe} data-geste="pas-a-elle" onClick={() => void pasAElle(e, false)}>Pas à elle</button>
              )}
              {e.genre === 'part' && e.pasAElle && direction && (
                <button type="button" className="lj-g" disabled={occupe} onClick={() => void pasAElle(e, true)}>Lever « pas à elle »</button>
              )}
              {e.genre === 'part' && direction && (
                <span className="lj-ar-piece">
                  <select aria-label="Rendre depuis la caisse" value={depuis[cle] || 'KkiaPay'} onChange={(ev) => setDepuis((m) => ({ ...m, [cle]: ev.target.value }))}>
                    {optionsDeRendu('KkiaPay').map((n) => <option key={n} value={n}>{n === 'KkiaPay' ? 'Rendu par KkiaPay' : `Rendu depuis ${n}`}</option>)}
                  </select>
                  <button type="button" className="lj-g" disabled={occupe} data-geste="rendu" onClick={() => void rendsOuAvoir(e, 'rendu')}>Rendu à la cliente</button>
                  {e.clientId && <button type="button" className="lj-g" disabled={occupe} data-geste="avoir" onClick={() => void rendsOuAvoir(e, 'avoir')}>En avoir</button>}
                </span>
              )}
              {e.genre === 'entiere' && <button type="button" className="lj-g" onClick={() => navigate('/caisse')}>La poser dans la vente</button>}
              {e.genre !== 'part' && <button type="button" className="lj-g" onClick={() => navigate('/encaissements')}>Au registre</button>}
            </span>
          </div>
        );
      })}

      {collectes.map((c) => {
        const posee = c.genre === 'mtn-a-rapprocher' ? laPieceQuiPorteLaCollecte(c.reference, invoices) : undefined;
        const occupe = enCours === c.reference;
        return (
          <div className="lj-ligne" key={c.reference} data-a-ranger-ligne={c.genre} {...(posee ? { 'data-posee': 'oui' } : {})}>
            <span className="lj-heure">{heureOuJour(c.le, aujourdhui)}</span>
            <span className="lj-qui-dit">
              <span className="lj-qui">Règlement MTN · réf. {c.reference.slice(0, 8)}</span>
              <span className="lj-dit">
                {f(c.xof)} · {c.genre === 'mtn-excedent' ? 'trop-perçu après rapprochement'
                  : posee ? `posée sur la pièce ${posee.number || 'de la vente'}, à marquer`
                    : c.genre === 'mtn-a-rapprocher' ? 'à rapprocher : rien n’est posé' : 'reçu par MTN, rien n’est posé'}
              </span>
            </span>
            <span className="lj-etat cuivre">{posee ? 'À marquer' : 'Pour la direction'}</span>
            <span className="lj-gestes">
              {direction && posee && <button type="button" className="lj-g plein" disabled={occupe} data-geste="marquer" onClick={() => void marqueRapprochee(c, posee.id)}>Marquer rapprochée</button>}
              {direction && !posee && c.genre !== 'mtn-excedent' && <button type="button" className="lj-g plein" onClick={() => navigate('/mtn')}>Rapprocher</button>}
              {direction && c.genre === 'mtn-excedent' && (
                <span className="lj-ar-piece">
                  <select aria-label="Rendre depuis la caisse" value={depuis[c.reference] || 'MTN Collection'} onChange={(ev) => setDepuis((m) => ({ ...m, [c.reference]: ev.target.value }))}>
                    {optionsDeRendu('MTN Collection').map((n) => <option key={n} value={n}>{n === 'MTN Collection' ? 'Rendu par MTN' : `Rendu depuis ${n}`}</option>)}
                  </select>
                  <button type="button" className="lj-g plein" disabled={occupe} data-geste="excedent-rendu" onClick={() => void excedent(c, 'rendu')}>Rendu à la cliente</button>
                  <button type="button" className="lj-g" disabled={occupe} data-geste="excedent-avoir" onClick={() => void excedent(c, 'avoir')}>En avoir</button>
                  <button type="button" className="lj-g" disabled={occupe} data-geste="excedent" onClick={() => void excedent(c, 'mot')}>Noter seulement</button>
                </span>
              )}
            </span>
          </div>
        );
      })}

      {orphelines.length > 0 && (
        <div className="lj-ligne" data-a-ranger-ligne="fedapay">
          <span className="lj-heure">FedaPay</span>
          <span className="lj-qui-dit">
            <span className="lj-qui">{orphelines.length > 1 ? `${orphelines.length} paiements FedaPay` : 'Un paiement FedaPay'} sur aucune pièce</span>
            <span className="lj-dit">{f(orphelines.reduce((s, d) => s + d.montantXof, 0))} · à rattacher</span>
          </span>
          <span className="lj-etat ko">À rattacher</span>
          <span className="lj-gestes"><button type="button" className="lj-g" onClick={versLeJournal}>Au journal FedaPay</button></span>
        </div>
      )}

      {aPointer.length > 0 && (
        <div className="lj-ligne" data-a-ranger-ligne="mtn-a-pointer">
          <span className="lj-heure">MoMo</span>
          <span className="lj-qui-dit">
            <span className="lj-qui">{aPointer.length > 1 ? `${aPointer.length} MTN notés` : 'Un MTN noté'} sans référence</span>
            <span className="lj-dit">{f(aPointer.reduce((s, r) => s + r.amountXof, 0))} · {aPointer.length > 1 ? 'se pointent' : 'se pointe'} contre le relevé collé</span>
          </span>
          <span className="lj-etat ko">À pointer</span>
          <span className="lj-gestes"><button type="button" className="lj-g" onClick={() => navigate('/encaissements?releve=1')}>Au relevé</button></span>
        </div>
      )}

      {direction && <LesReferencesEnSuspens aujourdhui={aujourdhui} />}

      <p className="lj-regle">L’équipe pose une part sur la pièce de sa cliente, au plus ce qu’elle doit encore ; la direction tranche le reste (un trop-perçu, une séance déjà réglée, une autre cliente, « pas à elle », un excédent MTN) : elle le pose, le rend ou le met en avoir. Cette liste ne bloque jamais la clôture.</p>
    </section>
  );
}

/* ══ LES RÉFÉRENCES EN SUSPENS — M2, contre-relecture de la vague C ═════════
   Pour la direction seule (la base ne rend rien à une autre personne) : la
   référence MTN ou KkiaPay qu'une échéance, une carte cadeau ou un avoir a
   réservée il y a plus de quinze minutes, et qui ne s'est pas écrite. Le
   porteur, la maison, l'âge, qui l'a faite, et « Libérer » : tout de suite
   pour une échéance (la base attend l'écriture en vol), six heures après
   pour une carte ou un avoir (ils s'écrivent au poste, peut-être sur un poste
   pas encore relié). Jamais une ligne écrite : la base la refuse. Rien ici
   n'est de l'argent à ranger : ni le compte, ni le total de la carte n'en
   tiennent compte, et la clôture n'en dit rien. */
function LesReferencesEnSuspens({ aujourdhui }: { aujourdhui: string }) {
  const { branches } = useBranch();
  const [lignes, setLignes] = useState<ReferenceDUnCreditEnSuspens[] | null>(null);
  const [enCours, setEnCours] = useState<string | null>(null);
  const [maintenant, setMaintenant] = useState(() => Date.now());
  const relis = useCallback(async () => {
    setLignes(await lesReferencesDUnCreditEnSuspens());
    setMaintenant(Date.now());
  }, []);
  useEffect(() => {
    void relis();
    const m = setInterval(() => setMaintenant(Date.now()), 60_000);
    return () => clearInterval(m);
  }, [relis]);
  if (!lignes || lignes.length === 0) return null;
  const maison = (id?: string) => (id ? branches.find((b) => b.id === id)?.name ?? 'Maison inconnue' : 'Maison inconnue');
  const libere = async (r: ReferenceDUnCreditEnSuspens) => {
    setEnCours(r.versementId);
    const v = await libereLaReferenceDuCredit(r.fournisseur, r.versementId);
    setEnCours(null);
    toast(v.ok ? `Référence ${r.ref} rendue : elle peut de nouveau régler un paiement.` : ditLeRefusDuCredit(v, r.fournisseur));
    void relis();
  };
  return (
    <div className="lj-bloc" data-a-ranger="references-en-suspens" aria-label="Références en suspens">
      <p className="lj-bloc__tete"><span>Références en suspens</span><span>{lignes.length} · la direction seule</span></p>
      {lignes.map((r) => {
        const pret = liberableMaintenant(r, maintenant);
        return (
          <div className="lj-ligne" key={`${r.fournisseur}:${r.versementId}`} data-a-ranger-ligne="reference-en-suspens" data-porteur={r.porteur}>
            <span className="lj-heure">{heureOuJour(r.creeLe, aujourdhui)}</span>
            <span className="lj-qui-dit">
              <span className="lj-qui">{porteurDit(r.porteur)} · {r.fournisseur === 'mtn' ? 'MTN' : 'KkiaPay'} réf. {r.ref}</span>
              <span className="lj-dit">{maison(r.branchId)} · depuis {ageDit(r.creeLe, maintenant)}{r.qui ? ` · par ${r.qui}` : ''}</span>
              {!pret && <span className="lj-libelle">Peut-être écrite sur un poste pas encore relié : libérable à {heureOuJour(r.liberableDes, aujourdhui)}.</span>}
            </span>
            <span className="lj-etat cuivre">Pas écrite</span>
            <span className="lj-gestes">
              {pret && <button type="button" className="lj-g" disabled={enCours === r.versementId} data-geste="liberer" onClick={() => void libere(r)}>Libérer</button>}
            </span>
          </div>
        );
      })}
    </div>
  );
}
