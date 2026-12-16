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
import { usePointages } from '../../../../shared/caisse-du-soir';
import {
  droitDeLEquipe, lEquipePeutPoser, piecesProposees, raisonDite, refusDit,
  type CollecteARanger, type EntreeDuRegistre, type PieceProposable,
} from '../../../../shared/a-ranger-pur';
import { ditPasAElle, lisCeQuiEstARanger, rangeLaPart, trancheLExcedent, type ListeARanger } from '../../../../shared/a-ranger';
import { useRegistreEncaissements } from './_shared';

/* ══ À RANGER CE SOIR — Portes du paiement, vague D, 17 décembre 2026 ══════
   Tout argent arrivé sans place évidente, en un seul endroit, le soir (la
   règle : shared/a-ranger-pur.ts ; le serveur : la fonction a-ranger).
   Visible de quiconque ouvre La journée. L'équipe POSE une part sur la pièce
   de sa cliente ; la direction TRANCHE le reste. La carte ne bloque JAMAIS
   « Clôturer » : elle ne dit rien à la clôture. Chaque ligne mène au geste
   qui existe déjà quand il y en a un (la vente, le compte MTN, le journal
   MND PAY, le relevé des encaissements). */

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
  const registre = useRegistreEncaissements();
  const mndPayActif = mndPayOuvert(settings.mndPay);
  const demandes = useDemandesMndPay(branch.id, mndPayActif);
  const recoitLesSansMaison = (branches.find((b) => b.flagship) ?? branches[0])?.id === branch.id;
  const [lecture, setLecture] = useState<Lecture>({ etat: 'lecture' });
  const [enCours, setEnCours] = useState<string | null>(null);
  const [numeros, setNumeros] = useState<Record<string, string>>({});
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
    const p = invoices.find((i) => i.number.toLowerCase() === n);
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
  const excedent = async (c: CollecteARanger) => {
    const mot = await demandeUnTexte({
      quoi: 'À ranger ce soir', titre: 'Que devient cet excédent ?',
      dit: `${f(c.xof)} reçus par MTN au-delà de ce qui s’est posé sur la pièce.`,
      etiquette: 'Ce qu’il devient', gabarit: 'Rendu en espèces au comptoir.',
      accepter: 'Trancher', refuser: 'Ne rien faire',
    });
    if (mot === null) return;
    setEnCours(c.reference);
    const r = await trancheLExcedent(c.reference, mot);
    setEnCours(null);
    if (r.ok) { toast('C’est tranché.'); void relis(); } else toast(r.erreur ?? refusDit(r.raison));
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
        return (
          <div className="lj-ligne" key={cle} data-a-ranger-ligne={e.genre} data-raison={e.raison}>
            <span className="lj-heure">{heureOuJour(e.at || e.le, aujourdhui)}</span>
            <span className="lj-qui-dit">
              <span className="lj-qui">{e.clientId ? nomDe(e.clientId) : e.sansMaison ? 'TPE KkiaPay, sans maison' : 'Cliente inconnue'}</span>
              <span className="lj-dit">{f(e.xof)} · KkiaPay · {raisonDite(e.raison)}{e.numero ? ` · pièce ${e.numero}` : ''}</span>
              {e.pasAElle && <span className="lj-libelle">Pas à elle, dit {e.pasAElle.par} : « {e.pasAElle.mot} »</span>}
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
              {e.genre === 'entiere' && <button type="button" className="lj-g" onClick={() => navigate('/caisse')}>La poser dans la vente</button>}
              {e.genre !== 'part' && <button type="button" className="lj-g" onClick={() => navigate('/encaissements')}>Au registre</button>}
            </span>
          </div>
        );
      })}

      {collectes.map((c) => (
        <div className="lj-ligne" key={c.reference} data-a-ranger-ligne={c.genre}>
          <span className="lj-heure">{heureOuJour(c.le, aujourdhui)}</span>
          <span className="lj-qui-dit">
            <span className="lj-qui">Règlement MTN · réf. {c.reference.slice(0, 8)}</span>
            <span className="lj-dit">
              {f(c.xof)} · {c.genre === 'mtn-excedent' ? 'trop-perçu après rapprochement' : c.genre === 'mtn-a-rapprocher' ? 'à rapprocher : rien n’est posé' : 'reçu par MTN, rien n’est posé'}
            </span>
          </span>
          <span className="lj-etat cuivre">Pour la direction</span>
          <span className="lj-gestes">
            {direction && c.genre !== 'mtn-excedent' && <button type="button" className="lj-g plein" onClick={() => navigate('/mtn')}>Rapprocher</button>}
            {direction && c.genre === 'mtn-excedent' && <button type="button" className="lj-g plein" disabled={enCours === c.reference} data-geste="excedent" onClick={() => void excedent(c)}>Dire ce qu’il devient</button>}
          </span>
        </div>
      ))}

      {orphelines.length > 0 && (
        <div className="lj-ligne" data-a-ranger-ligne="fedapay">
          <span className="lj-heure">MND PAY</span>
          <span className="lj-qui-dit">
            <span className="lj-qui">{orphelines.length > 1 ? `${orphelines.length} paiements FedaPay` : 'Un paiement FedaPay'} sur aucune pièce</span>
            <span className="lj-dit">{f(orphelines.reduce((s, d) => s + d.montantXof, 0))} · à rattacher</span>
          </span>
          <span className="lj-etat ko">À rattacher</span>
          <span className="lj-gestes"><button type="button" className="lj-g" onClick={versLeJournal}>Au journal MND PAY</button></span>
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

      <p className="lj-regle">L’équipe pose une part sur la pièce de sa cliente, au plus ce qu’elle doit encore ; la direction tranche le reste (un trop-perçu, une autre cliente, « pas à elle », un excédent MTN). Cette liste ne bloque jamais la clôture.</p>
    </section>
  );
}
