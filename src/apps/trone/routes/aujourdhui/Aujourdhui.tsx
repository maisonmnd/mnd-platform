import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../../../../shared/store';
import { useStaff } from '../../../../shared/auth';
import { useBranch } from '../../../../shared/branches';
import { appointmentsStore, type Appointment } from '../../../../shared/agenda';
import { NOM_DE_L_OFFRE, VERS, enRetard, estAMoi, type Action } from '../../../../shared/prochaine-action-pur';
import {
  FILTRES_DU_JOUR, comptesDesFiltres, jourDeCotonou, listeATraiter, quandDeLaLigne, raisonDuClassement, sousLeFiltre, vueDuJour,
  type FiltreDuJour,
} from '../../../../shared/aujourdhui-pur';
import { sePrend } from '../../../../shared/prises-pur';
import { prendsLAction, rendsLAction } from '../../../../shared/prises';
import { cestFait, pasEncoreFait } from '../../../../shared/actions-faites';
import { seRange } from '../../../../shared/actions-faites-pur';
import { trouveLeDossier } from '../../../../shared/dossiers-pur';
import { closLeDossier, rouvreLeDossier } from '../../prochaine-action/gestes-du-dossier';
import { useDossiers, useVisiosDesDossiers } from '../../prochaine-action/useDossiers';
import { useActions, useMinuteDuJour } from '../../prochaine-action/useActions';
import { gestesRapides, peutEncaisser, peutVoir, voitLesPrix } from '../index';
import { staffAccessStore, useStaff as useLEquipe } from '../equipe/data';
import { useEstDirection } from '../_vie';
import { RdvModal } from '../clients/_shared';
import { EnDirect } from '../clients/EnDirect';
import { adresseDeLaVente } from '../vente/caisse/adresse-de-la-caisse-pur';
import { useLaMaisonATraiter } from './useLaMaisonATraiter';
import { BureauDOpale } from '../finances/BureauDOpale';
import './aujourdhui.css';

/* ══ AUJOURD'HUI · 1er décembre 2026 ═══════════════════════════════════════
   « La prochaine action », lot 1 (maquette validée, choix C01 à C05) :
   l'écran d'entrée de toute l'équipe. Les actions viennent de `useActions`
   (une seule liste pour Aujourd'hui, la liste des clientes et la fiche).
   Chaque ligne n'y paraît que si son geste mène à un écran ouvert à la
   personne, et une ligne d'argent qu'à qui voit les prix.

   2 DÉCEMBRE 2026, « mettre Répondre ou C'est fait » (Yéman) : chaque ligne
   montre son geste et « C'est fait », qui la range (actions-faites-pur ; une
   demande se clôt, « Tout est fait »). Une ligne rangée se dit un instant,
   avec « Annuler ».

   3 DÉCEMBRE 2026, EN DEUX COLONNES. « Refaire la maquette de Aujourd'hui.
   C'est assez précaire. Je ne me retrouve pas facilement » (Yéman). Maquette
   1qepoLwBW4RuxayfYp3Je4, ses choix A01 à A09 :
   · à gauche, « À traiter » : UNE liste dans l'ordre où il faut traiter
     (`listeATraiter`), la priorité en tête, en une ligne, avec sa raison
     (A02), des chips pour filtrer (A03), dix lignes puis « Voir les autres »
     (A09), « Plus ancien » avec « Tout ranger » (A07) ;
   · à droite, « La journée » (l'agenda du jour), puis « La Maison » pour la
     direction (A08) ;
   · plus de trois chiffres (A04), plus de bascule « Mes actions / Équipe »
     (A06, « tout le monde voit tout ») ; un seul bouton plein, celui de la
     priorité (A05) ; « C'est fait » et « Confier » derrière « ··· ».
   Les gestes ne changent pas : `fais`, `range`, les prises, les fenêtres. */

const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « Lundi 1er décembre ». */
function dateDuJour(iso: string): string {
  const [a, m, j] = iso.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1, j, 12));
  return `${JOURS[d.getUTCDay()]} ${j === 1 ? '1er' : j} ${MOIS[m - 1]}`;
}
const prenomDe = (nom: string | undefined): string => (nom ?? '').trim().split(/\s+/)[0] ?? '';
/** Dix lignes, puis « Voir les N autres » (A09). */
const LIGNES_VISIBLES = 10;

/** Au téléphone (≤ 900 px), la journée se replie au-dessus de la liste. */
function useTelephone(): boolean {
  const [tel, setTel] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 900px)').matches);
  useEffect(() => {
    const m = window.matchMedia('(max-width: 900px)');
    const suit = () => setTel(m.matches);
    m.addEventListener('change', suit);
    return () => m.removeEventListener('change', suit);
  }, []);
  return tel;
}

type Rangee = { cles: string[]; dossiers: string[]; dit: string };

export default function Aujourdhui() {
  const navigate = useNavigate();
  const moi = useStaff();
  const [accesTous] = useStore(staffAccessStore);
  const mesDomaines = accesTous[moi?.user_id ?? ''] ?? {};
  const role = moi?.role;
  const direction = useEstDirection();
  const peut = (chemin: string) => peutVoir(role, chemin, mesDomaines);
  const maintenant = useMinuteDuJour();
  const actions = useActions();
  /* A06 : tout le monde voit tout. */
  const vue = useMemo(() => vueDuJour(actions, { maintenant, moi: moi?.name ?? undefined, equipe: true }), [actions, maintenant, moi?.name]);
  const liste = useMemo(() => listeATraiter(vue, maintenant), [vue, maintenant]);
  const priorite: Action | undefined = liste[0];
  const suite = useMemo(() => liste.slice(1), [liste]);
  const comptes = useMemo(() => comptesDesFiltres(suite, maintenant), [suite, maintenant]);
  const [filtre, setFiltre] = useState<FiltreDuJour>('toutes');
  const filtrees = useMemo(() => sousLeFiltre(suite, filtre), [suite, filtre]);
  const [toutVoir, setToutVoir] = useState(false);
  useEffect(() => { setToutVoir(false); }, [filtre]);
  const montrees = toutVoir ? filtrees : filtrees.slice(0, LIGNES_VISIBLES);
  const cachees = filtrees.length - montrees.length;
  const [anciensOuverts, setAnciensOuverts] = useState(false);
  const [confirmeTout, setConfirmeTout] = useState(false);
  const telephone = useTelephone();
  const [journeeOuverte, setJourneeOuverte] = useState(false);
  const journeeVisible = !telephone || journeeOuverte;

  /* « C'EST FAIT » : une ligne se range (une demande se clôt), et se dit un instant, avec « Annuler ».
     « TOUT RANGER » (A07) : les lignes anciennes d'un geste, avec le même « Annuler ». */
  const { branch } = useBranch();
  const dossiers = useDossiers();
  const visios = useVisiosDesDossiers();
  const ctx = { branchId: branch.id, moi: moi?.name?.trim() || undefined, visios };
  const [rangee, setRangee] = useState<Rangee | null>(null);
  useEffect(() => {
    if (!rangee) return;
    const t = window.setTimeout(() => setRangee(null), 10_000);
    return () => window.clearTimeout(t);
  }, [rangee]);
  /** Range une ligne ; rend ce qu'il faudra annuler, ou rien si elle ne se range pas. */
  const rangeUne = (a: Action): { cle?: string; dossierId?: string } | null => {
    if (a.sorte === 'demande') {
      const d = a.dossierId ? trouveLeDossier(dossiers, a.dossierId) : undefined;
      if (!d) return null;
      closLeDossier(d, 'fait', ctx);
      return { dossierId: d.id };
    }
    if (!seRange(a)) return null;
    cestFait(a, ctx.moi);
    return { cle: a.cle };
  };
  const range = (a: Action) => {
    const r = rangeUne(a);
    if (!r) return;
    setRangee({
      cles: r.cle ? [r.cle] : [], dossiers: r.dossierId ? [r.dossierId] : [],
      dit: r.dossierId ? `La demande de ${prenomDe(a.nom)} est close : tout est fait.` : `C’est fait : la ligne de ${prenomDe(a.nom)} est rangée.`,
    });
  };
  const rangeTout = () => {
    const cles: string[] = [], ids: string[] = [];
    for (const a of vue.anciennes) {
      const r = rangeUne(a);
      if (r?.cle) cles.push(r.cle);
      if (r?.dossierId) ids.push(r.dossierId);
    }
    const n = cles.length + ids.length;
    setConfirmeTout(false);
    setAnciensOuverts(false);
    setRangee({ cles, dossiers: ids, dit: n === 0 ? 'Rien à ranger.' : n === 1 ? 'Une ligne ancienne est rangée.' : `${n} lignes anciennes sont rangées.` });
  };
  const annule = () => {
    if (!rangee) return;
    for (const id of rangee.dossiers) {
      const d = trouveLeDossier(dossiers, id);
      if (d) rouvreLeDossier(d, ctx);
    }
    for (const cle of rangee.cles) pasEncoreFait(cle);
    setRangee(null);
  };

  /* LES GESTES QUI S'OUVRENT ICI : la fiche d'un rendez-vous. SON ENCAISSEMENT
     OUVRE LA VENTE (les Portes du paiement, V6, 15 décembre 2026) : la ligne
     « Encaisser » mène à `/caisse?rdv=`, et « Retour à Aujourd'hui » y ramène ;
     la fenêtre « Encaisser le rituel » ne s'ouvre plus d'ici. */
  const [rdvOuvert, setRdvOuvert] = useState<Appointment | null>(null);
  /* « En direct » depuis la fiche (contre-relecture V6, constat 10) : ouvert ICI, hors de la fiche, il survit à son enregistrement. */
  const [directAppt, setDirectAppt] = useState<Appointment | null>(null);
  const prix = voitLesPrix(role, mesDomaines);
  const encaisse = peutEncaisser(role, mesDomaines)
    ? (a: Appointment) => navigate(adresseDeLaVente({ rdv: a.id }), { state: { retour: '/' } })
    : undefined;
  const rdvDe = (vers: string, prefixe: string): Appointment | null => {
    if (!vers.startsWith(prefixe)) return null;
    const id = new URLSearchParams(vers.split('?')[1] ?? '').get('rdv');
    return id ? appointmentsStore.get().find((a) => a.id === id) ?? null : null;
  };
  const fais = (a: Action) => {
    const fiche = rdvDe(a.geste.vers, '/calendrier?');
    /* CONFIRMER D'UN TOUCHER (10 décembre 2026) : un rendez-vous qu'elle a
       pris ou déplacé elle-même passe à « confirmé » ici ; la confirmation
       WhatsApp part dans les dix minutes, avec la date nouvelle. */
    if (fiche && a.cle.startsWith('confirmer:')) {
      if (fiche.status === 'en attente') {
        appointmentsStore.set((prev) => prev.map((x) => (x.id === fiche.id ? { ...x, status: 'confirmé' } : x)));
      }
      setRangee({ cles: [], dossiers: [], dit: `Le rendez-vous de ${prenomDe(a.nom)} est confirmé.` });
      return;
    }
    if (fiche && a.geste.vers.includes('rdv=')) { setRdvOuvert(fiche); return; }
    /* « Encaisser » (`/caisse?rdv=`) ouvre la vente : son retour ramène ici. */
    if (a.geste.vers.startsWith('/caisse')) { navigate(a.geste.vers, { state: { retour: '/' } }); return; }
    navigate(a.geste.vers);
  };

  /* « Pointer » reste à un toucher pour un maître (il vivait dans la barre du
     bas des maîtres) : en tête d'Aujourd'hui, là où il entre. */
  const pointer = gestesRapides(role, mesDomaines).monMois;
  const sujets = useLaMaisonATraiter();
  const laMaison = direction && sujets.length > 0;
  const ligneProps = { maintenant, moi: moi?.name ?? undefined, direction, peut, fais, range };

  return (
    <div className="mnd-rise tra-auj" data-auj="ecran">
      <header className="tra-auj__tete">
        <div>
          <p className="tra-auj__date">{dateDuJour(jourDeCotonou(maintenant))}</p>
          <h1 className="tra-auj__titre">Aujourd’hui</h1>
        </div>
        {pointer && (
          <div className="tra-auj__outils">
            <button type="button" className="tra-auj__btn" onClick={() => navigate('/mon-mois?pointer=1')}>Pointer</button>
          </div>
        )}
      </header>

      <div className={`tra-auj__deux${laMaison ? '' : ' sans-maison'}`}>
        {/* ── À GAUCHE : À TRAITER ── */}
        <div className="tra-auj__col-t est-gauche">
          <h2 id="auj-a-traiter" className="tra-auj__h">À traiter</h2>
          <span className="tra-auj__cpt">{liste.length}</span>
          <span className={`tra-auj__mot${comptes.toutes.tard + (priorite && enRetard(priorite, maintenant) ? 1 : 0) > 0 ? ' est-retard' : ''}`}>
            {(() => { const t = comptes.toutes.tard + (priorite && enRetard(priorite, maintenant) ? 1 : 0); return t === 0 ? 'rien en retard' : t === 1 ? '1 en retard' : `${t} en retard`; })()}
          </span>
        </div>

        {priorite
          ? (
            <div className="tra-auj__prio" data-auj="priorite" data-cle={priorite.cle}>
              <div className="tra-auj__prio-txt">
                <p className="tra-auj__prio-sur">À traiter en priorité</p>
                <p className="tra-auj__prio-qui">
                  {priorite.clientId && peut('/customers')
                    ? <button type="button" className="tra-auj__prio-nom" onClick={() => navigate(VERS.fiche(priorite.clientId!))}>{priorite.nom}</button>
                    : <span className="tra-auj__prio-nom">{priorite.nom}</span>}
                  <small>{[priorite.offre ? NOM_DE_L_OFFRE[priorite.offre] : '', quiTient(priorite, moi?.name ?? undefined)].filter(Boolean).join(' · ')}</small>
                </p>
                <p className="tra-auj__prio-raison"><b>{raisonDuClassement(priorite, maintenant)}</b> · {priorite.quoi}{priorite.detail ? ` · ${priorite.detail}` : ''}</p>
              </div>
              <div className="tra-auj__prio-gestes">
                <button type="button" className="tra-auj__btn tra-auj__btn--plein" onClick={() => fais(priorite)}>{priorite.geste.libelle}</button>
                {(seRange(priorite) || (priorite.sorte === 'demande' && !!priorite.dossierId)) && (
                  <button type="button" className="tra-auj__btn tra-auj__btn--nuit" data-auj="c-est-fait-prio" onClick={() => range(priorite)}>C’est fait</button>
                )}
              </div>
            </div>
          )
          : <p className="tra-auj__prio tra-auj__prio--rien" data-auj="priorite">Rien à traiter : la journée est à jour.</p>}

        <div className="tra-auj__chips" role="group" aria-label="Filtrer" data-auj="filtres">
          {FILTRES_DU_JOUR.map((f) => (
            <button key={f.k} type="button" aria-pressed={filtre === f.k} className={comptes[f.k].tard > 0 ? 'a-du-retard' : ''} onClick={() => setFiltre(f.k)}>
              <span>{f.nom}</span><b>{comptes[f.k].n}</b>
            </button>
          ))}
        </div>

        <section className="tra-auj__zone" aria-labelledby="auj-a-traiter" data-auj="a-traiter">
          {rangee && (
            <p className="tra-auj__rangee" role="status" data-auj="rangee">
              <span>{rangee.dit}</span>
              {(rangee.cles.length + rangee.dossiers.length) > 0 && <button type="button" onClick={annule}>Annuler</button>}
            </p>
          )}
          {filtrees.length === 0
            ? <p className="tra-auj__rien">{filtre === 'toutes' ? (priorite ? 'Rien d’autre à traiter.' : 'Rien à traiter.') : 'Rien sous ce filtre.'}</p>
            : (
              <div className="tra-auj__liste-cadre">
                <ul className="tra-auj__liste">
                  {montrees.map((a) => <LigneDAction key={a.cle} a={a} {...ligneProps} />)}
                </ul>
                {(cachees > 0 || toutVoir) && filtrees.length > LIGNES_VISIBLES && (
                  <button type="button" className="tra-auj__plus" aria-expanded={toutVoir} data-auj="voir-les-autres" onClick={() => setToutVoir((v) => !v)}>
                    {toutVoir ? 'Replier' : `Voir les ${cachees} autres`}
                  </button>
                )}
              </div>
            )}
        </section>

        {vue.anciennes.length > 0 && (
          <section className="tra-auj__zone tra-auj__anciennes-zone" data-auj="plus-ancien">
            <div className="tra-auj__anciennes">
              <b>{vue.anciennes.length}</b>
              <span>{vue.anciennes.length === 1 ? 'ligne de plus de 45 jours, repliée.' : 'lignes de plus de 45 jours, repliées.'}</span>
              <button type="button" className="tra-auj__btn tra-auj__btn--doux" aria-expanded={anciensOuverts} onClick={() => setAnciensOuverts((v) => !v)}>{anciensOuverts ? 'Replier' : 'Voir'}</button>
              {confirmeTout
                ? (
                  <span className="tra-auj__confirme">
                    <span>Ranger ces lignes ?</span>
                    <button type="button" className="tra-auj__btn" data-auj="tout-ranger-oui" onClick={rangeTout}>Oui, tout ranger</button>
                    <button type="button" className="tra-auj__btn tra-auj__btn--doux" onClick={() => setConfirmeTout(false)}>Non</button>
                  </span>
                )
                : <button type="button" className="tra-auj__btn" data-auj="tout-ranger" onClick={() => setConfirmeTout(true)}>Tout ranger</button>}
            </div>
            {anciensOuverts && (
              <div className="tra-auj__liste-cadre">
                <ul className="tra-auj__liste">
                  {vue.anciennes.map((a) => <LigneDAction key={a.cle} a={a} {...ligneProps} />)}
                </ul>
              </div>
            )}
          </section>
        )}

        {/* ── À DROITE : LA JOURNÉE ── */}
        <div className="tra-auj__col-t est-droite">
          {telephone
            ? (
              <button type="button" className="tra-auj__h tra-auj__h--bouton" id="auj-rdv" aria-expanded={journeeOuverte} onClick={() => setJourneeOuverte((v) => !v)}>
                La journée
              </button>
            )
            : <h2 id="auj-rdv" className="tra-auj__h">La journée</h2>}
          <span className="tra-auj__cpt">{vue.rendezVous.length}</span>
          <span className="tra-auj__mot">{motDeLaJournee(vue.rendezVous)}</span>
        </div>
        <section className="tra-auj__zone tra-auj__journee" aria-labelledby="auj-rdv" data-auj="rendez-vous" hidden={!journeeVisible}>
          {vue.rendezVous.length === 0
            ? <p className="tra-auj__rien">Aucun rendez-vous aujourd’hui.</p>
            : (
              <div className="tra-auj__liste-cadre">
                <ul className="tra-auj__liste">
                  {vue.rendezVous.map((a) => <LigneDuRendezVous key={a.cle} a={a} peut={peut} fais={fais} />)}
                </ul>
              </div>
            )}
        </section>

        {/* LE BUREAU D'OPALE (25 décembre 2026, choix O01) : sous la journée,
            pour qui voit les prix ; la même prise que la boîte d'« À traiter ». */}
        {prix && (
          <section className="tra-auj__zone tra-auj__bureau-zone" aria-label="Le bureau d’Opale" data-auj="bureau" hidden={!journeeVisible}>
            <BureauDOpale compact />
          </section>
        )}

        {laMaison && (
          <>
            <div className="tra-auj__col-t est-maison">
              <h2 id="auj-maison" className="tra-auj__h">La Maison</h2>
              <span className="tra-auj__cpt">{sujets.length}</span>
              {sujets.some((t) => t.ko) && <span className="tra-auj__mot est-retard">{sujets.filter((t) => t.ko).length === 1 ? '1 anomalie' : `${sujets.filter((t) => t.ko).length} anomalies`}</span>}
            </div>
            <section className="tra-auj__zone tra-auj__maison-zone" aria-labelledby="auj-maison" data-auj="la-maison">
              <div className="tra-auj__liste-cadre">
                <ul className="tra-auj__maison">
                  {sujets.map((t) => (
                    <li key={t.k} className={t.ko ? 'est-ko' : ''}>
                      <b>{t.n || ''}</b>
                      <span>{t.dit}</span>
                      <button type="button" className="tra-auj__btn tra-auj__btn--doux" onClick={() => navigate(t.vers)}>{t.geste}</button>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </>
        )}
      </div>

      {rdvOuvert && (
        <RdvModal
          appt={rdvOuvert}
          onClose={() => setRdvOuvert(null)}
          sansPrix={!prix}
          onEncaisser={encaisse ? (a) => { setRdvOuvert(null); encaisse(a); } : undefined}
          onEnDirect={prix ? (a) => { setRdvOuvert(null); setDirectAppt(a); } : undefined}
        />
      )}
      {directAppt && prix && <EnDirect appt={directAppt} onClose={() => setDirectAppt(null)} />}
    </div>
  );
}

/** Qui s'en occupe, en un mot : « Vous », un prénom, le maître ; rien si personne. */
function quiTient(a: Action, moi: string | undefined): string {
  if (estAMoi(a.responsable, moi)) return 'Vous';
  if (a.responsable) return prenomDe(a.responsable);
  return a.maitre ?? '';
}

/** Le mot de la colonne de droite : « 1 à encaisser · 1 place tenue ». */
function motDeLaJournee(rdvs: readonly Action[]): string {
  const n = (etat: string) => rdvs.filter((a) => a.etat === etat).length;
  const mots = [
    [n('À encaisser'), 'à encaisser'], [n('Place tenue'), 'place tenue', 'places tenues'], [n('À recevoir'), 'à recevoir'], [n('À clore'), 'à clore'],
  ].filter(([k]) => (k as number) > 0).map(([k, un, plusieurs]) => `${k} ${(k as number) > 1 && plusieurs ? plusieurs : un}`);
  return mots.length ? mots.join(' · ') : rdvs.length ? 'tout est posé' : '';
}

/* ── UNE LIGNE D'« À TRAITER » ─────────────────────────────────────────── */

function LaCliente({ a, peut }: { a: Action; peut: (c: string) => boolean }) {
  const navigate = useNavigate();
  const offre = a.offre ? NOM_DE_L_OFFRE[a.offre] : undefined;
  return (
    <span className="tra-auj__qui">
      {a.clientId && peut('/customers')
        ? <button type="button" className="tra-auj__nom" onClick={() => navigate(VERS.fiche(a.clientId!))}>{a.nom}</button>
        : <b className="tra-auj__nom">{a.nom}</b>}
      {offre && <span className="tra-auj__offre">{offre}</span>}
    </span>
  );
}

/** Une ligne, la même structure partout (A05) : la cliente et son offre ; la
    situation (le verbe, le détail) et l'échéance avec qui s'en occupe ; à
    droite le geste, et « ··· » qui garde « C'est fait » et « Confier ». */
function LigneDAction({ a, maintenant, moi, direction, peut, fais, range }: {
  a: Action; maintenant: number; moi?: string; direction: boolean; peut: (c: string) => boolean; fais: (a: Action) => void; range: (a: Action) => void;
}) {
  const retard = enRetard(a, maintenant);
  const aMoi = estAMoi(a.responsable, moi);
  const libre = sePrend(a) && !a.responsable;
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    if (!menu) return;
    const ferme = (e: MouseEvent) => { if (!(e.target as HTMLElement | null)?.closest?.(`[data-cle="${CSS.escape(a.cle)}"] .tra-auj__geste`)) setMenu(false); };
    const clavier = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    document.addEventListener('click', ferme);
    document.addEventListener('keydown', clavier);
    return () => { document.removeEventListener('click', ferme); document.removeEventListener('keydown', clavier); };
  }, [menu, a.cle]);
  const qui = quiTient(a, moi);
  const cestFaitIci = (seRange(a) || (a.sorte === 'demande' && !!a.dossierId));
  const confierIci = sePrend(a) && (direction || libre || aMoi) && (direction || moi);
  return (
    <li className={`tra-auj__ligne${retard ? ' est-retard' : ''}`} data-cle={a.cle}>
      <LaCliente a={a} peut={peut} />
      <span className="tra-auj__sit">
        <span className="tra-auj__quoi"><b>{a.quoi}</b>{a.detail && <span> · {a.detail}</span>}</span>
        <span className={`tra-auj__quand${retard ? ' est-retard' : ''}`}>
          {quandDeLaLigne(a, maintenant)}
          {qui && <span className="tra-auj__tient"> · {qui}</span>}
          {libre && <span className="tra-auj__libre"> · À attribuer</span>}
        </span>
      </span>
      <span className="tra-auj__geste">
        <button type="button" className="tra-auj__btn" onClick={() => fais(a)}>{a.geste.libelle}</button>
        {(cestFaitIci || confierIci) && (
          <button type="button" className="tra-auj__btn tra-auj__btn--pts" aria-haspopup="menu" aria-expanded={menu} aria-label="Autres gestes" onClick={() => setMenu((v) => !v)}>···</button>
        )}
        {menu && (
          <div className="tra-auj__confier" role="menu" aria-label="Autres gestes">
            {(seRange(a) || (a.sorte === 'demande' && !!a.dossierId)) && (
              <button type="button" role="menuitem" data-auj="c-est-fait" onClick={() => range(a)}>C’est fait</button>
            )}
            {sePrend(a) && (direction || libre || aMoi) && (direction || moi)
              ? <Confier a={a} moi={moi} direction={direction} fermer={() => setMenu(false)} />
              : null}
          </div>
        )}
      </span>
    </li>
  );
}

/** CONFIER : « Je m'en occupe » pour toute l'équipe ; la direction confie aussi
    à quelqu'un d'autre, ou rend la ligne à « À attribuer ». */
function Confier({ a, moi, direction, fermer }: { a: Action; moi?: string; direction: boolean; fermer: () => void }) {
  const { branch } = useBranch();
  const [equipe] = useLEquipe();
  const noms = useMemo(() => [...new Set(equipe
    .filter((m) => (!m.branchId || m.branchId === branch.id) && !m.archiveeLe && m.name?.trim())
    .map((m) => m.name.trim()))].sort((x, y) => x.localeCompare(y, 'fr')), [equipe, branch.id]);
  return (
    <>
      {moi && !estAMoi(a.responsable, moi) && <button type="button" role="menuitem" onClick={() => { prendsLAction(a, moi); fermer(); }}>Je m’en occupe</button>}
      {direction && noms.filter((n) => !estAMoi(n, moi)).map((n) => (
        <button key={n} type="button" role="menuitem" onClick={() => { prendsLAction(a, n, moi); fermer(); }}>Confier à {n}</button>
      ))}
      {a.responsable && (direction || estAMoi(a.responsable, moi)) && <button type="button" role="menuitem" className="est-rendre" onClick={() => { rendsLAction(a); fermer(); }}>À attribuer</button>}
    </>
  );
}

/* ── UN RENDEZ-VOUS DE LA JOURNÉE ──────────────────────────────────────── */

function LigneDuRendezVous({ a, peut, fais }: { a: Action; peut: (c: string) => boolean; fais: (a: Action) => void }) {
  const encaisser = a.geste.libelle === 'Encaisser';
  const fini = a.etat === 'Réglé';
  return (
    <li className={`tra-auj__ligne tra-auj__ligne--rdv${encaisser ? ' est-a-encaisser' : ''}${fini ? ' est-fini' : ''}`} data-cle={a.cle}>
      <span className="tra-auj__heure">{a.heure}</span>
      <span className="tra-auj__sit">
        <LaCliente a={{ ...a, etat: undefined }} peut={peut} />
        <span className="tra-auj__quoi">
          <span className={`tra-auj__pil${encaisser ? ' est-faire' : fini ? ' est-gris' : a.etat === 'Rendez-vous confirmé' ? ' est-ok' : ''}`}>{a.etat}</span>
          {a.detail && <span> {a.detail}</span>}
          {a.maitre && <span> · {a.maitre}</span>}
        </span>
      </span>
      <span className="tra-auj__geste">
        <button type="button" className="tra-auj__btn" onClick={() => fais(a)}>{a.geste.libelle}</button>
      </span>
    </li>
  );
}
