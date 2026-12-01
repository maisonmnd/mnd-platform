import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBranch } from '../../../../shared/branches';
import { fmtMoney } from '../../../../shared/currency';
import { momentDuSalon } from '../../../../shared/calendrier';
import { clientsStore, type Client } from '../../../../shared/clients';
import { useDemandes } from '../../../../shared/demandes';
import { useOffers } from '../../../../shared/offers';
import { useCodesPromo } from '../../../../shared/promos';
import { usePiecesDeLaMaison } from '../../../../shared/essai';
import { EST_ACTIVITE } from '../../../../shared/receipts';
import type { Appointment } from '../../../../shared/agenda';
import { compteParCode, type DemandeLue, type EnvoiDuCompteur } from '../../../../shared/compteur-des-remises-pur';
import {
  JOURS_APRES_LA_PREMIERE_VENUE, PORTES_DE_NAISSANCE, PORTE_DITE, PORTES_DES_USAGES, PORTE_DE_L_USAGE_DITE, RAISONS_SANS_PLACE, RAISON_DITE, SORTE_SANS_CODE_DITE,
  carteDesCanaux, liensDuMois, marqueDite, moisDeLaCarte, partRenseignee, pourquoiPasDePlace, remisesSansCode, rendementDeLaLigne,
  type LigneDeLaCarte, type RdvDuDiagnostic, type RdvRemise,
} from '../../../../shared/d-ou-elles-viennent-pur';
import { porteSurLeJourDeLaVenue } from '../../../../shared/offres-pur';
import { Button } from '../../../../ds/components';
import { PageHead } from '../_ui';
import { useEstDirection } from '../_vie';
import { useEnvois } from '../equipe/data';
import { useRegistreEncaissements } from '../finances/_shared';
import { apptNetXof, apptTotalXof, useBranchAppointments, useBranchClients, useServicesById } from './_shared';
import { ConnueParDUnToucher, reponseDuComptoir } from './ConnueParDUnToucher';
import './d-ou-elles-viennent.css';

/* ══ D'OÙ ELLES VIENNENT — 1er décembre 2026 ══════════════════════════════
   Audit du Trône, point B5 (« savoir d'où viennent les nouvelles clientes »,
   validé par Yéman). Onglet des Clientes, à la direction seule. Trois blocs :
     1. LA CARTE DES CANAUX d'un mois : par réponse à « Comment nous avez-vous
        connus ? », les fiches nées, les premières venues, leurs rituels et ce
        qu'elles ont versé dans les 90 jours qui suivent la première venue
        (le registre des encaissements, la porte unique de ce qui entre) ;
        « Non renseigné » à part, avec la porte par où ces fiches sont nées et
        la question à poser d'un toucher ; puis les liens et les QR marqués ;
     2. LE RENDEMENT DES OFFRES ET DES CODES, quelle que soit la porte (le
        Trône, le site, Ma Couronne, WhatsApp) : le compteur des remises
        (`compteur-des-remises-pur`), le même qu'« Offres et remises » ;
     3. POURQUOI UNE OFFRE À PLACES NE S'EST PAS POSÉE, et les remises sans code.
   Les règles vivent dans `shared/d-ou-elles-viennent-pur.ts`. Graphique
   dessiné à la main, l'indigo seul ; le cuivre en filet. */

const MOIS_DITS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const moisDit = (m: string): string => `${MOIS_DITS[Number(m.slice(5, 7)) - 1] ?? ''} ${m.slice(0, 4)}`;
const jourDit = (j: string): string => `${Number(j.slice(8, 10))} ${MOIS_DITS[Number(j.slice(5, 7)) - 1]?.slice(0, 4) ?? ''}. ${j.slice(0, 4)}`;
const pct = (x: number | null): string => (x === null ? '—' : `${Math.round(x * 100)} %`);
const rendementDit = (r: number | null): string => (r === null ? '—' : r.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const LISTE_MAX = 30;

/** Les canaux en barres : les premières venues, l'encaissé à côté. */
function BarresDesCanaux({ lignes, devise }: { lignes: readonly LigneDeLaCarte[]; devise: string }) {
  const vues = lignes.filter((l) => l.premieres > 0);
  if (vues.length === 0) return null;
  const max = Math.max(1, ...vues.map((l) => l.premieres));
  const hauteur = vues.length * 30 + 4;
  return (
    <svg className="dov-barres" viewBox={`0 0 620 ${hauteur}`} role="img" aria-label="Les premières venues du mois, par canal">
      {vues.map((l, i) => {
        const w = Math.max(4, Math.round((l.premieres / max) * 300));
        const y = i * 30 + 4;
        return (
          <g key={l.canal}>
            <text className="dov-barres__nom" x={150} y={y + 15} textAnchor="end">{l.dit}</text>
            <line className="dov-barres__base" x1={158} y1={y} x2={158} y2={y + 22} />
            <rect className={`dov-barres__barre${l.canal === 'non-dit' ? ' is-non-dit' : ''}`} x={158} y={y + 4} width={w} height={14} rx={2}>
              <title>{`${l.dit} : ${l.premieres} première${l.premieres > 1 ? 's' : ''} venue${l.premieres > 1 ? 's' : ''}, ${fmtMoney(l.encaisseXof, devise)} à 90 jours`}</title>
            </rect>
            <text className="dov-barres__valeur" x={158 + w + 8} y={y + 15}>{`${l.premieres} · ${fmtMoney(l.encaisseXof, devise)}`}</text>
          </g>
        );
      })}
    </svg>
  );
}

export default function DOuEllesViennent() {
  const { branch, currency } = useBranch();
  const navigate = useNavigate();
  const direction = useEstDirection();
  const fiches = useBranchClients();
  const rdvs = useBranchAppointments();
  const byId = useServicesById();
  const registre = useRegistreEncaissements();
  const [demandes] = useDemandes();
  const [offres] = useOffers();
  const [codes] = useCodesPromo();
  const [envois] = useEnvois();
  const [pieces] = usePiecesDeLaMaison();
  const aujourdhui = momentDuSalon().jour;
  const lesMois = useMemo(() => moisDeLaCarte(aujourdhui, 6), [aujourdhui]);
  const [mois, setMois] = useState<string>(() => lesMois[lesMois.length - 2] ?? lesMois[0]);
  const [ouvert, setOuvert] = useState(false);

  const encaissements = useMemo(
    () => registre.filter((r) => EST_ACTIVITE[r.kind]).map((r) => ({ clientId: r.clientId, date: r.date, amountXof: r.amountXof })),
    [registre],
  );
  const demandesDeLaBranche = useMemo(() => demandes.filter((d) => !d.branchId || d.branchId === branch.id), [demandes, branch.id]);
  const carte = useMemo(() => carteDesCanaux({ fiches, rdvs, encaissements, mois, aujourdhui }), [fiches, rdvs, encaissements, mois, aujourdhui]);
  const historique = useMemo(
    () => lesMois.map((m) => (m === mois ? carte : carteDesCanaux({ fiches, rdvs, encaissements, mois: m, aujourdhui }))),
    [lesMois, mois, carte, fiches, rdvs, encaissements, aujourdhui],
  );
  const liens = useMemo(() => liensDuMois({ fiches, rdvs, demandes: demandesDeLaBranche, mois }), [fiches, rdvs, demandesDeLaBranche, mois]);
  const ficheDe = useMemo(() => new Map(fiches.map((f) => [f.id, f] as const)), [fiches]);

  /* ── Le rendement : le compteur des remises, celui d'« Offres et remises ». ── */
  const remiseDuRdvXof = useMemo(() => {
    const parId = new Map(rdvs.map((a) => [a.id, a] as const));
    return (rdvId: string): number => {
      const a = parId.get(rdvId);
      if (!a) return 0;
      const sans: Appointment = { ...a, remisesLignes: undefined, codeOffre: undefined, priceXof: undefined };
      const avec = typeof a.priceXof === 'number' ? a.priceXof : apptTotalXof(a, byId);
      return Math.max(0, Math.round(apptTotalXof(sans, byId) - avec));
    };
  }, [rdvs, byId]);
  const compte = useMemo(() => compteParCode({
    codes: codes.filter((c) => c.branchId === branch.id),
    offres: offres.filter((o) => o.branchId === branch.id),
    envois: (envois as unknown as EnvoiDuCompteur[]).filter((e) => !e.branchId || e.branchId === branch.id),
    pieces: pieces.filter((p) => p.branchId === branch.id),
    rdvs,
    demandes: demandesDeLaBranche as unknown as DemandeLue[],
    remiseDuRdvXof,
    maintenant: new Date().toISOString(),
  }), [codes, offres, envois, pieces, rdvs, demandesDeLaBranche, remiseDuRdvXof, branch.id]);

  /* ── Les offres du jour de la venue, et pourquoi elles ne se sont pas posées. ── */
  const offresDuJour = useMemo(
    /* En ligne seulement : d'une offre éteinte, on ne sait pas quand elle l'a été. */
    () => offres.filter((o) => o.active && o.branchId === branch.id && porteSurLeJourDeLaVenue(o) && !!o.du && o.du <= aujourdhui),
    [offres, branch.id, aujourdhui],
  );
  const diagnostics = useMemo(
    () => offresDuJour.map((o) => ({ offre: o, d: pourquoiPasDePlace(o, rdvs as unknown as RdvDuDiagnostic[]) })),
    [offresDuJour, rdvs],
  );

  /* ── Les remises sans code du mois : le catalogue de sa tête moins son net. ── */
  const sansCode = useMemo(() => {
    const marques = rdvs.filter((a) => String(a.date ?? '').startsWith(mois) && (!!a.forfait || !!a.remiseFamille
      || (a.discountXof ?? 0) > 0 || (a.discountPct ?? 0) > 0 || (a.remisesLignes ?? []).some((r) => !!r && ((r.pct ?? 0) > 0 || (r.xof ?? 0) > 0))));
    const lus: RdvRemise[] = marques.map((a) => ({
      id: a.id, date: a.date, status: a.status, codeOffre: a.codeOffre, offreId: a.offreId, remiseFamille: a.remiseFamille, forfait: a.forfait,
      remiseXof: Math.max(0, apptTotalXof({ ...a, remisesLignes: undefined, codeOffre: undefined, priceXof: undefined }, byId) - apptNetXof(a, byId)),
    }));
    return remisesSansCode(lus, mois);
  }, [rdvs, byId, mois]);

  const repond = (f: Client, k: Parameters<typeof reponseDuComptoir>[0]) => {
    if (!k) return;
    const champs = reponseDuComptoir(k, momentDuSalon().jour);
    clientsStore.set((prev) => prev.map((c) => (c.id === f.id ? { ...c, ...champs } : c)));
  };

  if (!direction) {
    return (
      <div className="dov">
        <PageHead eyebrow="Clientes · Direction" title="D’où elles viennent" sub="Cette page est réservée à la direction." />
      </div>
    );
  }

  const nonDit = carte.lignes.find((l) => l.canal === 'non-dit');
  const lignesVues = carte.lignes.filter((l) => l.fichesNees > 0 || l.premieres > 0 || l.canal === 'non-dit');
  const aRenseigner = carte.aRenseigner.filter((x) => ficheDe.has(x.id));
  const nominatifs = compte.lignes.filter((l) => l.envoyes !== 'public');
  const publiques = compte.lignes.filter((l) => l.envoyes === 'public');

  return (
    <div className="dov">
      <PageHead
        eyebrow="Clientes · Direction"
        title="D’où elles viennent"
        sub="Les nouvelles clientes par leur réponse à « Comment nous avez-vous connus ? », ce qu’elles ont versé dans les 90 jours qui suivent leur première venue, et ce que rapportent les offres et les codes."
        actions={<select className="dov-select" value={mois} onChange={(e) => setMois(e.target.value)} aria-label="Le mois">{lesMois.map((m) => <option key={m} value={m}>{moisDit(m)}</option>)}</select>}
      />

      <div className="dov-tuiles">
        <div className="dov-tuile"><span>Fiches nées</span><b>{carte.total.fichesNees}</b><small>en {moisDit(mois)}</small></div>
        <div className="dov-tuile"><span>Premières venues</span><b>{carte.total.premieres}</b><small>{carte.total.venues} rituel{carte.total.venues > 1 ? 's' : ''} à 90 jours</small></div>
        <div className="dov-tuile"><span>Encaissé à 90 jours</span><b>{fmtMoney(carte.total.encaisseXof, currency)}</b><small>{carte.total.ouvertes ? `${carte.total.ouvertes} fenêtre${carte.total.ouvertes > 1 ? 's' : ''} encore ouverte${carte.total.ouvertes > 1 ? 's' : ''}` : 'toutes les fenêtres closes'}</small></div>
        <div className="dov-tuile"><span>Part renseignée</span><b>{pct(partRenseignee(carte))}</b><small>des premières venues ont répondu</small></div>
      </div>

      <section className="dov-bloc">
        <h3>La carte des canaux</h3>
        <p className="dov-aide">
          Chaque ligne est une réponse à la question du comptoir. Les <b>fiches nées</b> ce mois, puis celles venues <b>pour la première fois</b> ce mois,
          leurs rituels honorés et ce qu’elles ont versé dans les {JOURS_APRES_LA_PREMIERE_VENUE} jours qui suivent cette première venue (l’acompte d’avant compris). Sans réponse,
          le code d’une marraine posé sur la fiche vaut « Une marraine » ; rien d’autre ne se devine.
        </p>
        <BarresDesCanaux lignes={carte.lignes} devise={currency} />
        <div className="dov-defile">
          <table className="dov-table">
            <thead><tr><th>Canal</th><th>Fiches nées</th><th>Premières venues</th><th>Rituels à 90 j</th><th>Encaissé à 90 j</th><th>Par nouvelle</th></tr></thead>
            <tbody>
              {lignesVues.map((l) => (
                <tr key={l.canal} className={l.canal === 'non-dit' ? 'is-non-dit' : undefined}>
                  <td>{l.dit}{l.parCode ? <small> · {l.parCode} par code</small> : null}</td>
                  <td>{l.fichesNees}</td><td>{l.premieres}</td><td>{l.venues}</td>
                  <td>{fmtMoney(l.encaisseXof, currency)}{l.ouvertes ? <small> · {l.ouvertes} ouverte{l.ouvertes > 1 ? 's' : ''}</small> : null}</td>
                  <td>{l.premieres ? fmtMoney(Math.round(l.encaisseXof / l.premieres), currency) : '—'}</td>
                </tr>
              ))}
              <tr className="dov-table__total">
                <td>Total</td><td>{carte.total.fichesNees}</td><td>{carte.total.premieres}</td><td>{carte.total.venues}</td>
                <td>{fmtMoney(carte.total.encaisseXof, currency)}</td>
                <td>{carte.total.premieres ? fmtMoney(Math.round(carte.total.encaisseXof / carte.total.premieres), currency) : '—'}</td>
              </tr>
            </tbody>
          </table>
        </div>
        {(nonDit?.fichesNees ?? 0) > 0 && (
          <p className="dov-manque">
            <b>{nonDit?.fichesNees} fiche{(nonDit?.fichesNees ?? 0) > 1 ? 's' : ''} née{(nonDit?.fichesNees ?? 0) > 1 ? 's' : ''} sans réponse :</b>{' '}
            {PORTES_DE_NAISSANCE.filter((p) => carte.nonDit.parPorte[p] > 0).map((p) => `${carte.nonDit.parPorte[p]} ${PORTE_DITE[p]}`).join(', ')}.
            {carte.nonDit.avecMarque ? ` Dont ${carte.nonDit.avecMarque} portant une marque de lien ou de QR.` : ''}
            {' '}La question n’est obligatoire qu’au formulaire de la fiche neuve ; ailleurs, elle se pose à la venue.
          </p>
        )}
        {aRenseigner.length > 0 && (
          <div className="dov-rattrape">
            <Button size="sm" variant="ghost" onClick={() => setOuvert((x) => !x)}>
              {ouvert ? 'Replier' : `Demander à ${aRenseigner.length} cliente${aRenseigner.length > 1 ? 's' : ''} du mois`}
            </Button>
            {ouvert && (
              <ul className="dov-liste">
                {aRenseigner.slice(0, LISTE_MAX).map((x) => {
                  const f = ficheDe.get(x.id)!;
                  return (
                    <li key={x.id}>
                      <div className="dov-liste__qui">
                        <b>{f.name || 'Sans nom'}</b>
                        <small>née {PORTE_DITE[x.porte]} · {x.premiereVenue ? `première venue le ${jourDit(x.premiereVenue)}` : 'pas encore venue'}{x.marque ? ` · ${marqueDite(x.marque).dit}` : ''}</small>
                      </div>
                      <ConnueParDUnToucher valeur={null} onChange={(k) => repond(f, k)} titre="" compact />
                    </li>
                  );
                })}
                {aRenseigner.length > LISTE_MAX && <li className="dov-aide">Et {aRenseigner.length - LISTE_MAX} de plus : elles viendront à mesure.</li>}
              </ul>
            )}
          </div>
        )}
      </section>

      <section className="dov-bloc">
        <h3>Six mois</h3>
        <div className="dov-defile">
          <table className="dov-table">
            <thead><tr><th>Mois</th><th>Fiches nées</th><th>Renseignées</th><th>Premières venues</th><th>Part renseignée</th><th>Encaissé à 90 j</th></tr></thead>
            <tbody>
              {historique.map((c) => {
                const nd = c.lignes.find((l) => l.canal === 'non-dit');
                return (
                  <tr key={c.mois} className={c.mois === mois ? 'is-mois' : undefined}>
                    <td>{moisDit(c.mois)}</td><td>{c.total.fichesNees}</td><td>{c.total.fichesNees - (nd?.fichesNees ?? 0)}</td>
                    <td>{c.total.premieres}</td><td>{pct(partRenseignee(c))}</td>
                    <td>{fmtMoney(c.total.encaisseXof, currency)}{c.total.ouvertes ? <small> · ouvert</small> : null}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="dov-bloc">
        <h3>Les liens et les QR</h3>
        <p className="dov-aide">
          Les QR codes du site et de Ma Couronne portent désormais leur marque (« QR du site · affiche imprimée », « … · écran du comptoir ») ; une
          campagne peut porter la sienne (« ?campagne=… » dans son lien). Le site la garde jusqu’à la demande, Ma Couronne jusqu’à l’inscription.
        </p>
        {liens.length === 0 ? (
          <p className="dov-aide">Aucune fiche ni demande marquée en {moisDit(mois)}.</p>
        ) : (
          <table className="dov-table">
            <thead><tr><th>Marque</th><th>Fiches nées</th><th>Premières venues</th><th>Demandes du site</th></tr></thead>
            <tbody>
              {liens.map((l) => <tr key={l.marque}><td>{l.dit}</td><td>{l.fiches}</td><td>{l.premieres}</td><td>{l.demandes}</td></tr>)}
            </tbody>
          </table>
        )}
      </section>

      <section className="dov-bloc">
        <h3>Le rendement des offres et des codes</h3>
        <p className="dov-aide">
          Chaque usage, quelle que soit la porte : un rendez-vous qui porte le code ou l’offre (le Trône, le site, Ma Couronne, WhatsApp), une pièce de
          la Caisse qui le nomme, un code à son nom fermé au comptoir. Encaissé : ce que ces venues ont versé. Net : l’encaissé moins la remise
          accordée. Rendement : l’encaissé divisé par la remise.
        </p>
        <div className="dov-defile">
          <table className="dov-table">
            <thead><tr><th>Offre ou code</th><th>Usages</th><th>Par porte</th><th>Encaissé</th><th>Remise</th><th>Net</th><th>Rendement</th></tr></thead>
            <tbody>
              {[...publiques, ...nominatifs].map((l) => {
                const r = rendementDeLaLigne(l);
                const portes = PORTES_DES_USAGES.filter((p) => r.parPorte[p] > 0).map((p) => `${r.parPorte[p]} ${PORTE_DE_L_USAGE_DITE[p]}`).join(', ');
                return (
                  <tr key={l.cle}>
                    <td>{l.libelle}{l.titre ? <small> · {l.titre}</small> : <small> · {l.quoi}</small>}</td>
                    <td>{r.usages}</td><td>{portes || '—'}</td>
                    <td>{fmtMoney(r.encaisseXof, currency)}</td><td>{fmtMoney(r.remiseXof, currency)}</td>
                    <td>{fmtMoney(r.netXof, currency)}</td><td>{rendementDit(r.rendement)}</td>
                  </tr>
                );
              })}
              {compte.lignes.length === 0 && <tr><td colSpan={7} className="dov-aide">Aucune offre ni aucun code dans cette maison.</td></tr>}
            </tbody>
          </table>
        </div>
        <div><Button size="sm" variant="ghost" onClick={() => navigate('/gerard?vue=offres')}>Ouvrir Offres et remises</Button></div>
      </section>

      {diagnostics.length > 0 && (
        <section className="dov-bloc">
          <h3>Pourquoi l’offre du jour ne s’est pas posée</h3>
          <p className="dov-aide">
            Les rendez-vous non annulés qui tombent un de ses jours, dans sa saison, avec au moins un geste qu’elle couvre ; chacun dit la première
            raison qui l’a tenu à l’écart.
          </p>
          {diagnostics.map(({ offre, d }) => (
            <div key={offre.id} className="dov-diag">
              <p className="dov-aide"><b>{offre.title}</b>{offre.code ? ` (${offre.code})` : ''}, {offre.active ? 'en ligne' : 'éteinte'}, depuis le {jourDit(offre.du!)} : {d.rdvs} rendez-vous concerné{d.rdvs > 1 ? 's' : ''}.</p>
              {d.rdvs > 0 && (
                <table className="dov-table">
                  <tbody>
                    {RAISONS_SANS_PLACE.filter((k) => d.parRaison[k] > 0).map((k) => (
                      <tr key={k} className={k === 'inexpliquee' ? 'is-non-dit' : undefined}>
                        <td>{RAISON_DITE[k]}{k === 'hors-horizon' && offre.horizonJours ? ` (${offre.horizonJours} jours)` : ''}</td><td>{d.parRaison[k]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {(() => {
                /* Ce que la règle de l'offre écarte d'elle-même : pris avant l'ouverture des places, un jour déjà occupé, ses places prises. */
                const parLaRegle = d.parRaison['hors-horizon'] + d.parRaison['jour-pris'] + d.parRaison['places-prises'];
                const restants = d.rdvs - d.parRaison.posee;
                return restants > 0 && parLaRegle * 2 > restants ? (
                  <p className="dov-manque">
                    {parLaRegle} rendez-vous sur {restants} ont été écartés par la règle de l’offre elle-même (son horizon, « seulement un jour vide », ses places),
                    pas par la porte ni par le comptoir. Ces réglages se changent dans les offres.
                  </p>
                ) : null;
              })()}
            </div>
          ))}
        </section>
      )}

      <section className="dov-bloc">
        <h3>Les remises sans code, en {moisDit(mois)}</h3>
        <p className="dov-aide">
          Les rendez-vous du mois sans code ni offre dont le prix est sous le tarif de la tête : ce que la main a retiré. Lu au tarif d’aujourd’hui de
          chaque tête, à quelques francs près quand le catalogue a bougé depuis.
        </p>
        {sansCode.total.rdvs === 0 ? <p className="dov-aide">Aucune remise sans code ce mois.</p> : (
          <table className="dov-table">
            <thead><tr><th>Sorte</th><th>Rendez-vous</th><th>Remise</th></tr></thead>
            <tbody>
              {(['main', 'famille', 'forfait'] as const).filter((k) => sansCode[k].rdvs > 0).map((k) => (
                <tr key={k}><td>{SORTE_SANS_CODE_DITE[k]}</td><td>{sansCode[k].rdvs}</td><td>{fmtMoney(sansCode[k].xof, currency)}</td></tr>
              ))}
              <tr className="dov-table__total"><td>Total</td><td>{sansCode.total.rdvs}</td><td>{fmtMoney(sansCode.total.xof, currency)}</td></tr>
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
