import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../../../../shared/store';
import { useStaff } from '../../../../shared/auth';
import { useBranch } from '../../../../shared/branches';
import { appointmentsStore, type Appointment } from '../../../../shared/agenda';
import { NOM_DE_L_OFFRE, VERS, enRetard, estAMoi, type Action } from '../../../../shared/prochaine-action-pur';
import { quandDit, vueDuJour, jourDeCotonou } from '../../../../shared/aujourdhui-pur';
import { sePrend } from '../../../../shared/prises-pur';
import { prendsLAction, rendsLAction } from '../../../../shared/prises';
import { cestFait, pasEncoreFait } from '../../../../shared/actions-faites';
import { seRange } from '../../../../shared/actions-faites-pur';
import { trouveLeDossier } from '../../../../shared/dossiers-pur';
import { closLeDossier, rouvreLeDossier } from '../../prochaine-action/gestes-du-dossier';
import { useDossiers, useVisiosDesDossiers } from '../../prochaine-action/useDossiers';
import { useActions, useMinuteDuJour } from '../../prochaine-action/useActions';
import { gestesRapides, peutVoir, voitLesPrix } from '../index';
import { staffAccessStore, useStaff as useLEquipe } from '../equipe/data';
import { useEstDirection } from '../_vie';
import { RdvModal } from '../clients/_shared';
import { PayAppointmentModal } from '../clients/actions';
import { useLaMaisonATraiter } from './useLaMaisonATraiter';
import './aujourdhui.css';

/* ══ AUJOURD'HUI · 1er décembre 2026 ═══════════════════════════════════════
   « La prochaine action », lot 1 (maquette validée, choix C01 à C05) :
   l'écran d'entrée de toute l'équipe. Trois chiffres (rendez-vous, à
   traiter, en retard) ; « Mes actions » ou « Équipe » ; « À traiter », une
   ligne par action : pour quand, la cliente et son offre, le verbe et sa
   ligne, qui s'en occupe, UN bouton ; puis « Les rendez-vous du jour » ;
   replié, « Plus ancien », ce qui traîne depuis plus de 45 jours.

   Les actions viennent de `useActions` (une seule liste pour Aujourd'hui, la
   liste des clientes et la fiche). Chaque ligne n'y paraît que si son geste
   mène à un écran ouvert à la personne, et une ligne d'argent qu'à qui voit
   les prix. « Je m'en occupe » pose une prise à son nom ; la direction peut
   confier la ligne à quelqu'un de l'équipe.

   2 DÉCEMBRE 2026, « mettre Répondre ou C'est fait » (Yéman) : chaque ligne
   montre son geste (« Répondre », « Voir le rendez-vous »…) et « C'est fait »,
   qui la range (actions-faites-pur ; une demande se clôt, « Tout est fait »).
   « Je m'en occupe » passe sous « À attribuer », pour toute l'équipe. Une
   ligne rangée se dit un instant, avec « Annuler ». */

const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « Lundi 1er décembre ». */
function dateDuJour(iso: string): string {
  const [a, m, j] = iso.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1, j, 12));
  return `${JOURS[d.getUTCDay()]} ${j === 1 ? '1er' : j} ${MOIS[m - 1]}`;
}
const prenomDe = (nom: string | undefined): string => (nom ?? '').trim().split(/\s+/)[0] ?? '';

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
  const [equipe, setEquipe] = useState(false);
  const vue = useMemo(() => vueDuJour(actions, { maintenant, moi: moi?.name ?? undefined, equipe }), [actions, maintenant, moi?.name, equipe]);
  const [anciensOuverts, setAnciensOuverts] = useState(false);

  /* « C'EST FAIT » : une ligne se range (une demande se clôt), et se dit un instant, avec « Annuler ». */
  const { branch } = useBranch();
  const dossiers = useDossiers();
  const visios = useVisiosDesDossiers();
  const ctx = { branchId: branch.id, moi: moi?.name?.trim() || undefined, visios };
  const [rangee, setRangee] = useState<{ cle: string; nom: string; dossierId?: string } | null>(null);
  useEffect(() => {
    if (!rangee) return;
    const t = window.setTimeout(() => setRangee(null), 10_000);
    return () => window.clearTimeout(t);
  }, [rangee]);
  const range = (a: Action) => {
    if (a.sorte === 'demande') {
      const d = a.dossierId ? trouveLeDossier(dossiers, a.dossierId) : undefined;
      if (!d) return;
      closLeDossier(d, 'fait', ctx);
      setRangee({ cle: a.cle, nom: a.nom, dossierId: d.id });
      return;
    }
    if (!seRange(a)) return;
    cestFait(a, ctx.moi);
    setRangee({ cle: a.cle, nom: a.nom });
  };
  const annule = () => {
    if (!rangee) return;
    if (rangee.dossierId) {
      const d = trouveLeDossier(dossiers, rangee.dossierId);
      if (d) rouvreLeDossier(d, ctx);
    } else pasEncoreFait(rangee.cle);
    setRangee(null);
  };

  /* LES GESTES QUI S'OUVRENT ICI : la fiche d'un rendez-vous, son encaissement. */
  const [rdvOuvert, setRdvOuvert] = useState<Appointment | null>(null);
  const [aEncaisser, setAEncaisser] = useState<Appointment | null>(null);
  const prix = voitLesPrix(role, mesDomaines);
  const rdvDe = (vers: string, prefixe: string): Appointment | null => {
    if (!vers.startsWith(prefixe)) return null;
    const id = new URLSearchParams(vers.split('?')[1] ?? '').get('rdv');
    return id ? appointmentsStore.get().find((a) => a.id === id) ?? null : null;
  };
  const fais = (a: Action) => {
    const fiche = rdvDe(a.geste.vers, '/calendrier?');
    if (fiche && a.geste.vers.includes('rdv=')) { setRdvOuvert(fiche); return; }
    const caisse = rdvDe(a.geste.vers, '/caisse?');
    if (caisse && prix) { setAEncaisser(caisse); return; }
    navigate(a.geste.vers);
  };

  /* « Pointer » reste à un toucher pour un maître (il vivait dans la barre du
     bas des maîtres) : en tête d'Aujourd'hui, là où il entre. */
  const pointer = gestesRapides(role, mesDomaines).monMois;

  return (
    <div className="mnd-rise tra-auj" data-auj="ecran">
      <header className="tra-auj__tete">
        <div>
          <p className="tra-auj__date">{dateDuJour(jourDeCotonou(maintenant))}</p>
          <h1 className="tra-auj__titre">Aujourd’hui</h1>
        </div>
        <div className="tra-auj__outils">
          {pointer && <button type="button" className="tra-auj__btn" onClick={() => navigate('/mon-mois?pointer=1')}>Pointer</button>}
          <div className="tra-auj__bascule" role="group" aria-label="Quelles actions">
            <button type="button" aria-pressed={!equipe} className={!equipe ? 'est-choisi' : ''} onClick={() => setEquipe(false)}>Mes actions</button>
            <button type="button" aria-pressed={equipe} className={equipe ? 'est-choisi' : ''} onClick={() => setEquipe(true)}>Équipe</button>
          </div>
        </div>
      </header>

      <div className="tra-auj__chiffres" data-auj="chiffres">
        <div><b>{vue.chiffres.rendezVous}</b><span>{vue.chiffres.rendezVous > 1 ? 'rendez-vous' : 'rendez-vous'}</span></div>
        <div><b>{vue.chiffres.aTraiter}</b><span>à traiter</span></div>
        <div className={vue.chiffres.enRetard > 0 ? 'est-retard' : ''}><b>{vue.chiffres.enRetard}</b><span>en retard</span></div>
      </div>

      <section className="tra-auj__bloc" aria-labelledby="auj-a-traiter" data-auj="a-traiter">
        <h2 id="auj-a-traiter" className="tra-auj__sur">À traiter</h2>
        {rangee && (
          <p className="tra-auj__rangee" role="status" data-auj="rangee">
            <span>{rangee.dossierId ? `La demande de ${prenomDe(rangee.nom)} est close : tout est fait.` : `C’est fait : la ligne de ${prenomDe(rangee.nom)} est rangée.`}</span>
            <button type="button" onClick={annule}>Annuler</button>
          </p>
        )}
        {vue.aTraiter.length === 0
          ? <p className="tra-auj__rien">{equipe ? 'Rien à traiter pour l’équipe.' : 'Rien à traiter pour vous.'}</p>
          : (
            <ul className="tra-auj__liste">
              {vue.aTraiter.map((a) => <LigneDAction key={a.cle} a={a} maintenant={maintenant} moi={moi?.name ?? undefined} direction={direction} peut={peut} fais={fais} range={range} />)}
            </ul>
          )}
      </section>

      {direction && <LaMaison />}

      <section className="tra-auj__bloc" aria-labelledby="auj-rdv" data-auj="rendez-vous">
        <h2 id="auj-rdv" className="tra-auj__sur">Les rendez-vous du jour</h2>
        {vue.rendezVous.length === 0
          ? <p className="tra-auj__rien">Aucun rendez-vous aujourd’hui.</p>
          : (
            <ul className="tra-auj__liste">
              {vue.rendezVous.map((a) => <LigneDuRendezVous key={a.cle} a={a} peut={peut} fais={fais} />)}
            </ul>
          )}
      </section>

      {vue.anciennes.length > 0 && (
        <section className="tra-auj__bloc tra-auj__anciennes" data-auj="plus-ancien">
          <button type="button" className="tra-auj__deplier" aria-expanded={anciensOuverts} onClick={() => setAnciensOuverts((v) => !v)}>
            Plus ancien · {vue.anciennes.length}
          </button>
          {anciensOuverts && (
            <ul className="tra-auj__liste">
              {vue.anciennes.map((a) => <LigneDAction key={a.cle} a={a} maintenant={maintenant} moi={moi?.name ?? undefined} direction={direction} peut={peut} fais={fais} range={range} />)}
            </ul>
          )}
        </section>
      )}

      {rdvOuvert && (
        <RdvModal
          appt={rdvOuvert}
          onClose={() => setRdvOuvert(null)}
          sansPrix={!prix}
          onEncaisser={prix ? (a) => { setRdvOuvert(null); setAEncaisser(a); } : undefined}
        />
      )}
      {aEncaisser && prix && (
        <PayAppointmentModal
          appt={aEncaisser}
          onClose={() => setAEncaisser(null)}
          onRetour={() => {
            const frais = appointmentsStore.get().find((x) => x.id === aEncaisser.id) ?? aEncaisser;
            setAEncaisser(null);
            setRdvOuvert(frais);
          }}
        />
      )}
    </div>
  );
}

/* ── UNE LIGNE D'« À TRAITER » ─────────────────────────────────────────── */

function LaCliente({ a, peut }: { a: Action; peut: (c: string) => boolean }) {
  const navigate = useNavigate();
  const offre = a.offre ? NOM_DE_L_OFFRE[a.offre] : a.etat;
  return (
    <span className="tra-auj__qui">
      {a.clientId && peut('/customers')
        ? <button type="button" className="tra-auj__nom" onClick={() => navigate(VERS.fiche(a.clientId!))}>{a.nom}</button>
        : <b className="tra-auj__nom">{a.nom}</b>}
      {offre && <span className="tra-auj__offre">{offre}</span>}
    </span>
  );
}

function LigneDAction({ a, maintenant, moi, direction, peut, fais, range }: {
  a: Action; maintenant: number; moi?: string; direction: boolean; peut: (c: string) => boolean; fais: (a: Action) => void; range: (a: Action) => void;
}) {
  const retard = enRetard(a, maintenant);
  const aMoi = estAMoi(a.responsable, moi);
  const libre = sePrend(a) && !a.responsable;
  const [confier, setConfier] = useState(false);
  return (
    <li className={`tra-auj__ligne${retard ? ' est-retard' : ''}`} data-cle={a.cle}>
      <span className="tra-auj__quand">{quandDit(a, maintenant)}</span>
      <LaCliente a={a} peut={peut} />
      <span className="tra-auj__quoi"><b>{a.quoi}</b>{a.detail && <span>{a.detail}</span>}</span>
      <span className="tra-auj__resp">
        {sePrend(a) && (direction || libre || aMoi) && (direction || moi)
          ? (
            <button type="button" className={`tra-auj__qui-le-tient${libre ? ' est-libre' : ''}`} aria-expanded={confier} onClick={() => setConfier((v) => !v)}>
              {libre ? 'À attribuer' : aMoi ? 'Vous' : prenomDe(a.responsable)}
            </button>
          )
          : <span className={libre ? 'est-libre' : ''}>{libre ? 'À attribuer' : aMoi ? 'Vous' : a.responsable ? prenomDe(a.responsable) : a.maitre ?? ''}</span>}
        {confier && <Confier a={a} moi={moi} direction={direction} fermer={() => setConfier(false)} />}
      </span>
      <span className="tra-auj__geste">
        <button type="button" className="tra-auj__btn tra-auj__btn--plein" onClick={() => fais(a)}>{a.geste.libelle}</button>
        {(seRange(a) || (a.sorte === 'demande' && !!a.dossierId)) && (
          <button type="button" className="tra-auj__btn" data-auj="c-est-fait" onClick={() => range(a)}>C’est fait</button>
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
    <div className="tra-auj__confier" role="menu" aria-label="Confier à">
      {moi && !estAMoi(a.responsable, moi) && <button type="button" role="menuitem" onClick={() => { prendsLAction(a, moi); fermer(); }}>Je m’en occupe</button>}
      {direction && noms.filter((n) => !estAMoi(n, moi)).map((n) => (
        <button key={n} type="button" role="menuitem" onClick={() => { prendsLAction(a, n, moi); fermer(); }}>{n}</button>
      ))}
      {a.responsable && (direction || estAMoi(a.responsable, moi)) && <button type="button" role="menuitem" className="est-rendre" onClick={() => { rendsLAction(a); fermer(); }}>À attribuer</button>}
    </div>
  );
}

/* ── UN RENDEZ-VOUS DU JOUR ────────────────────────────────────────────── */

function LigneDuRendezVous({ a, peut, fais }: { a: Action; peut: (c: string) => boolean; fais: (a: Action) => void }) {
  const encaisser = a.geste.libelle === 'Encaisser';
  return (
    <li className={`tra-auj__ligne tra-auj__ligne--rdv${encaisser ? ' est-a-encaisser' : ''}`} data-cle={a.cle}>
      <span className="tra-auj__quand tra-auj__heure">{a.heure}</span>
      <LaCliente a={{ ...a, etat: undefined }} peut={peut} />
      <span className="tra-auj__quoi"><b>{a.etat}</b>{a.detail && <span>{a.detail}</span>}</span>
      <span className="tra-auj__resp">{a.maitre}</span>
      <span className="tra-auj__geste">
        <button type="button" className={`tra-auj__btn${encaisser ? ' tra-auj__btn--plein' : ''}`} onClick={() => fais(a)}>{a.geste.libelle}</button>
      </span>
    </li>
  );
}

/* ── LA MAISON (la direction) ──────────────────────────────────────────── */

function LaMaison() {
  const navigate = useNavigate();
  const sujets = useLaMaisonATraiter();
  if (sujets.length === 0) return null;
  return (
    <section className="tra-auj__bloc" aria-labelledby="auj-maison" data-auj="la-maison">
      <h2 id="auj-maison" className="tra-auj__sur">La Maison</h2>
      <ul className="tra-auj__maison">
        {sujets.map((t) => (
          <li key={t.k} className={t.ko ? 'est-ko' : ''}>
            <b>{t.n || ''}</b>
            <span>{t.dit}</span>
            <button type="button" className="tra-auj__btn" onClick={() => navigate(t.vers)}>{t.geste}</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
