import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageHead } from '../_ui';
import { Button, demande, toast } from '../../../../ds/components';
import { useBranch } from '../../../../shared/branches';
import { signeLeMessage } from '../../../../shared/identite';
import { clientsStore, ensureInitiePersona, useClients } from '../../../../shared/clients';
import { appointmentsStore, useAppointments } from '../../../../shared/agenda';
import { invoicesStore, useInvoices, invoiceTotal } from '../../../../shared/finance';
import { marqueLaRelance, motDeLaRelance } from '../../../../shared/devis-lisible-pur';
import { fmtMoney } from '../../../../shared/currency';
import { uid, useStore } from '../../../../shared/store';
import { consultationsQueueStore, type OnlineConsultation } from '../../../../shared/bridges';
import { useStaff as useMaTete } from '../../../../shared/auth';
import { lienWaMe } from '../../../../shared/conversations';
import { appelDe } from '../../../../shared/civilite';
import { numeroWa } from '../../../../shared/numero-wa-pur';
import {
  useDemandes, demandesStore, ficheDepuisLaDemande, telephoneMasque, telephoneNormalise, nomDeLaDemande, messageDeRappel, doublonDe,
  type Demande,
} from '../../../../shared/demandes';
import { supabase } from '../../../../shared/supabase';
import { COFFRE_DES_VOIX, voixAEffacer } from '../../../../shared/message-vocal-pur';
import { NOM_DE_L_OFFRE, OFFRES, VERS, estAMoi, retardDit, type Offre } from '../../../../shared/prochaine-action-pur';
import {
  GROUPES_D_ETAPE, RAISONS_DE_CLOTURE, SUITES_CHOISIES, besoinDeLOffre, cheminDuDossier, filtreLesDossiers, groupeDuDossier,
  jourACotonou, jourCourt, laMaisonDoitAgir, ligneOuverteALaMain, momentDit, pastilleDuDossier, quiAgitDans, trieLesDossiers, trouveLeDossier,
  type Dossier, type GroupeDEtape, type RaisonDeCloture, type SuiteChoisie,
} from '../../../../shared/dossiers-pur';
import { ecrisLaVisio, type Visio } from '../../../../shared/visios';
import { useDossiers, useVisiosDesDossiers, relisLesVisiosDesDossiers } from '../../prochaine-action/useDossiers';
import { cEstElle, choisisLaSuite, closLeDossier, noteAuJournal, nouvelleFiche, prendsLeDossier, rouvreLeDossier, supprimeLeDossier } from '../../prochaine-action/gestes-du-dossier';
import { useDeclareLeContexte } from '../../prochaine-action/contexte-de-l-ecran';
import { useEstDirection } from '../_vie';
import { staffAccessStore, useStaff } from '../equipe/data';
import { voitLesPrix } from '../index';
import { VoixDeLaDemande } from './VoixDeLaDemande';
import { ResumeEnTroisTouches } from './ConsultationsVisios';
import { ClientPicker, apptLabelDit, useServicesById } from './_shared';
import './clients.css';
import '../vente/vente.css';
import './demandes.css';

/* ══ DEMANDES · 1er décembre 2026 (« La prochaine action », lot 3) ═════════
   Maquette validée, choix C04 à C09. Trois questions par ligne : où elle en
   est, ce qu'elle attend, ce que la Maison doit faire (qui, pour quand, et
   le bouton qui le fait). Une demande ouverte (`?d=`) dit « Maintenant »,
   ce qui lui a été dit, ses réponses, ses rendez-vous et son journal.

   LE MODÈLE EST PUR (`shared/dossiers-pur`) : l'étape se déduit des objets
   liés (visio, devis, rendez-vous), l'équipe ne la choisit que quand rien ne
   la déduit. Les consultations du site y entrent sans ligne (dossier
   virtuel) ; le premier geste leur en écrit une.

   CE QUI RESTE DE L'ÉCRAN D'AVANT (17 septembre – 19 octobre 2026) : « En
   faire une cliente » (`convertir`, que les Conversations appellent), le
   message de rappel signé, la voix du site et son effacement à 90 jours, la
   suppression d'une demande. Le numéro se masque toujours : écran de comptoir.
   L'onglet « Les consultations » reste à côté, tel quel.

   2 DÉCEMBRE 2026, « finir ou supprimer une demande » (Yéman) : chaque ligne
   de la liste porte « C’est fait » (close, « Tout est fait », d'un toucher)
   et « Supprimer » (après un oui). Supprimer vaut pour toute demande : celle
   qui tient à une consultation ou à une visio se marque au lieu de s'effacer
   (`supprimeLeDossier`), sinon elle renaîtrait. */

/* EN FAIRE UNE CLIENTE. Si une fiche porte déjà ce numéro, on s'y rattache
   au lieu d'en ouvrir une seconde : deux fiches pour une tête, c'est deux
   histoires qui ne se retrouvent plus. Hors du composant depuis le 27
   octobre 2026 (lot 3 de l'Assistant Maison) : la vue « Les conversations »
   fait le même geste depuis la boîte d'une demande ; la demande s'écrit au
   magasin (`demandesStore`), le même que `useDemandes`. */
export const convertir = (d: Demande, navigate: (chemin: string) => void): void => {
  const numero = telephoneNormalise(d.telephone);
  const existante = numero
    ? clientsStore.get().find((c) => !c.archived && telephoneNormalise(c.phone) === numero)
    : undefined;
  let id: string;
  if (existante) {
    id = existante.id;
    toast(`${existante.name} a déjà sa fiche : la demande y est rattachée.`);
  } else {
    const fiche = ficheDepuisLaDemande(d, ensureInitiePersona());
    clientsStore.set((prev) => (prev.some((c) => c.id === fiche.id) ? prev : [...prev, fiche]));
    id = fiche.id;
    toast(`${fiche.name} entre au carnet, au segment Prospect.`);
  }
  /* LE RENDEZ-VOUS SUIT LA FICHE. Posé par le site sans `clientId` (aucune
     fiche n'existait), il s'y rattache maintenant : sans ce geste, le
     carnet garderait « Cliente de passage » sur une tête qu'on connaît. */
  if (d.apptId) {
    appointmentsStore.set((prev) => prev.map((a) =>
      (a.id === d.apptId ? { ...a, clientId: id, clientName: nomDeLaDemande(d) || a.clientName } : a)));
  }
  demandesStore.set((prev) => prev.map((x) => (x.id === d.id ? { ...x, statut: 'convertie', clientId: id } : x)));
  navigate(`/customers?id=${id}`);
};

/* ── LES PETITS MOTS DE L'ÉCRAN ───────────────────────────────────────── */

const prenomDe = (d: Pick<Dossier, 'nom'>): string => d.nom.trim().split(/\s+/)[0] ?? '';
const offreDite = (d: Dossier): string => {
  const o = d.offre ? NOM_DE_L_OFFRE[d.offre] : 'Offre à préciser';
  if (d.pour) return `${o} · parent ${d.nom}`;
  const t = d.titre && d.titre !== o ? d.titre : '';
  return t ? `${o} · ${t.length > 44 ? `${t.slice(0, 42)}…` : t}` : o;
};
const quandDit = (t: number, now: number): string => {
  const j = jourACotonou(t);
  if (j === jourACotonou(now)) return 'aujourd’hui';
  if (j === jourACotonou(now + 86_400_000)) return 'demain';
  return `le ${jourCourt(j)}`;
};
function echeanceDite(d: Dossier, now: number): { dit: string; retard: boolean } {
  if (d.etape === 'close') return { dit: d.cloture?.dit.toLowerCase() ?? 'close', retard: false };
  const qui = quiAgitDans(d);
  if (!d.echeance) return { dit: qui === 'maison' ? 'sans délai' : 'rien à faire', retard: false };
  const t = Date.parse(d.echeance);
  if (qui !== 'maison') return { dit: `relance ${quandDit(t, now)}`, retard: false };
  if (t < now) return { dit: `en retard · ${retardDit(d, now)}`, retard: true };
  return { dit: `pour ${quandDit(t, now)}`, retard: false };
}
const responsableDit = (d: Dossier, moi: string | undefined): string =>
  (d.responsable ? (estAMoi(d.responsable, moi) ? 'Vous' : d.responsable) : quiAgitDans(d) === 'maison' ? 'À attribuer' : '');

/** Les gestes partagés par la liste et la demande. */
function useLesGestes() {
  const navigate = useNavigate();
  const { branch } = useBranch();
  const me = useMaTete();
  const moi = me?.name?.trim() || undefined;
  const visios = useVisiosDesDossiers();
  const [lignes] = useDemandes();
  const ctx = { branchId: branch.id, moi, visios };
  const appel = (d: Dossier) => appelDe({ name: prenomDe(d), civilite: lignes.find((x) => x.id === d.id)?.civilite });

  /** « Proposer une visio » : le lien de la consultation, où elle choisit son heure, par WhatsApp. */
  const proposeLaVisio = (d: Dossier) => {
    const texte = signeLeMessage(`Bonjour ${appel(d)}, ici la Maison MND. Pour bien vous conseiller, nous vous proposons une visio de quinze minutes avec la Maison. Vous choisissez votre heure ici : ${window.location.origin}/consultation/`);
    const lien = lienWaMe(d.telephone, texte);
    if (!lien) { toast('Pas de numéro lisible pour WhatsApp : écrivez-lui depuis sa fiche.'); return; }
    window.open(lien, '_blank', 'noopener');
    noteAuJournal(d, { quoi: 'Visio proposée sur WhatsApp', geste: 'visio-proposee' }, ctx);
  };
  /** « Relancer » le devis : le mot du lot 4a sur WhatsApp, et la relance
      posée SUR LE DEVIS (`marqueLaRelance`) : la suivante part de là, pour
      Aujourd'hui comme pour Demandes (`devisARelancer`). */
  const relance = (d: Dossier) => {
    if (d.etape === 'visio-a-planifier') { proposeLaVisio(d); return; }
    const lien = lienWaMe(d.telephone, signeLeMessage(motDeLaRelance(appel(d))));
    if (!lien) { toast('Pas de numéro lisible pour WhatsApp : écrivez-lui depuis sa fiche.'); return; }
    window.open(lien, '_blank', 'noopener');
    if (d.devis) {
      const marque = marqueLaRelance(new Date().toISOString(), moi);
      invoicesStore.set((prev) => prev.map((i) => (i.id === d.devis!.id ? { ...i, ...marque } : i)));
    }
  };
  const fais = (d: Dossier) => {
    if (!d.geste) { navigate(VERS.demande(d.id)); return; }
    if (d.geste.libelle === 'Proposer une visio') proposeLaVisio(d);
    else if (d.geste.libelle === 'Relancer') relance(d);
    else navigate(d.geste.vers);
  };
  const prends = (d: Dossier, nom = moi) => {
    if (!nom) return;
    prendsLeDossier(d, nom, ctx);
    toast(nom === moi ? `Vous vous occupez de la demande de ${prenomDe(d)}.` : `${nom} s’occupe de la demande de ${prenomDe(d)}.`);
  };
  /** « C’est fait » : close, raison « Tout est fait ». Elle reste sous « Close », où « Rouvrir » la rend. */
  const fini = (d: Dossier) => {
    closLeDossier(d, 'fait', ctx);
    toast(`La demande de ${prenomDe(d)} est close : tout est fait.`);
  };
  /** « Supprimer », après un oui. Rend vrai si elle est partie. */
  const supprime = async (d: Dossier): Promise<boolean> => {
    const ligne = lignes.find((x) => x.id === d.id) as (Demande & { codeParrain?: string; marraineId?: string }) | undefined;
    const suite = [
      ligne?.apptId || d.liens.rdvIds.length ? 'Ses rendez-vous restent au calendrier.' : '',
      d.liens.consultationId || d.liens.visioId ? 'Sa consultation reste sous « Les consultations ».' : '',
      ligne?.codeParrain || ligne?.marraineId ? 'Elle est venue par une marraine : la supprimer la retire de ses filleules. « C’est fait » la range sans rien effacer.' : '',
    ].filter(Boolean).join(' ');
    if (!await demande({
      quoi: 'Demande', titre: `Supprimer la demande de ${prenomDe(d)} ?`, dit: 'Elle quitte les demandes pour de bon.',
      suite: suite || undefined, accepter: 'Supprimer la demande', refuser: 'La garder', dur: true,
    })) return false;
    const voix = ligne?.voix;
    if (supprimeLeDossier(d, ctx) === 'effacee' && voix?.chemin && !voix.effaceeLe && supabase) void supabase.storage.from(COFFRE_DES_VOIX).remove([voix.chemin]);
    toast(`La demande de ${prenomDe(d)} est supprimée.`);
    return true;
  };
  return { navigate, ctx, moi, me, fais, prends, proposeLaVisio, relance, lignes, fini, supprime };
}

export default function Demandes() {
  const [params] = useSearchParams();
  const id = params.get('d');
  if (params.get('nouvelle') === '1') return <NouvelleDemande clientId={params.get('client') ?? ''} />;
  if (id) return <UneDemande id={id} />;
  return <LesDemandes />;
}

/* ══ LA LISTE ═════════════════════════════════════════════════════════════ */

function LesDemandes() {
  const dossiers = useDossiers();
  const { navigate, moi, fais, prends, lignes, fini, supprime } = useLesGestes();
  const [offre, setOffre] = useState<Offre | 'toutes'>('toutes');
  const [groupe, setGroupe] = useState<GroupeDEtape | 'ouvertes'>('ouvertes');
  const [resp, setResp] = useState<string>('tous');
  const maintenant = Date.now();

  /* LES VOIX DE PLUS DE 90 JOURS S'EFFACENT (19 octobre 2026, sa décision) :
     quand la direction ouvre Les demandes, une fois. La demande reste et dit
     quand sa voix est partie. La fonction du site en fait autant à chaque
     nouveau message. */
  const estDirection = useEstDirection();
  const purgee = useRef(false);
  useEffect(() => {
    if (!estDirection || purgee.current || !supabase || lignes.length === 0) return;
    purgee.current = true;
    const vieilles = voixAEffacer(lignes, Date.now());
    if (vieilles.length === 0) return;
    void supabase.storage.from(COFFRE_DES_VOIX).remove(vieilles.map((d) => d.voix!.chemin)).then(({ error }) => {
      if (error) return;
      const le = new Date().toISOString();
      const ids = new Set(vieilles.map((d) => d.id));
      demandesStore.set((prev) => prev.map((x) => (ids.has(x.id) && x.voix ? { ...x, voix: { ...x.voix, effaceeLe: le } } : x)));
    });
  }, [estDirection, lignes]);

  const ouvertes = dossiers.filter((d) => d.etape !== 'close').length;
  const responsables = useMemo(() => [...new Set(dossiers.filter((d) => d.etape !== 'close' && d.responsable && !estAMoi(d.responsable, moi)).map((d) => d.responsable!))]
    .sort((a, b) => a.localeCompare(b, 'fr')), [dossiers, moi]);
  const visibles = useMemo(
    () => trieLesDossiers(filtreLesDossiers(dossiers, { offre, groupe, responsable: resp }, moi), maintenant),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dossiers, offre, groupe, resp, moi],
  );
  const choix = <T extends string>(actif: T, valeur: T, dit: string, poser: (v: T) => void) => (
    <button key={valeur} type="button" className="trv-ach-choix" aria-pressed={actif === valeur} onClick={() => poser(valeur)}>{dit}</button>
  );

  return (
    <div className="tdm mnd-rise">
      <PageHead
        eyebrow={`${ouvertes} ouverte${ouvertes > 1 ? 's' : ''}`}
        title="Demandes"
        actions={<Button variant="indigo" size="sm" onClick={() => navigate(VERS.nouvelleDemande())}>Créer une demande</Button>}
      />
      <div className="tdm-filtres">
        <div className="tdm-filtre" role="group" aria-label="Offre">
          <span className="tdm-filtre__nom">Offre</span>
          {choix(offre, 'toutes' as Offre | 'toutes', 'Toutes', setOffre)}
          {OFFRES.map((o) => choix(offre, o as Offre | 'toutes', NOM_DE_L_OFFRE[o], setOffre))}
        </div>
        <div className="tdm-filtre" role="group" aria-label="Étape">
          <span className="tdm-filtre__nom">Étape</span>
          {choix(groupe, 'ouvertes' as GroupeDEtape | 'ouvertes', 'Toutes', setGroupe)}
          {GROUPES_D_ETAPE.map((g) => choix(groupe, g.id as GroupeDEtape | 'ouvertes', g.dit, setGroupe))}
        </div>
        <div className="tdm-filtre" role="group" aria-label="Responsable">
          <span className="tdm-filtre__nom">Responsable</span>
          {choix(resp, 'tous', 'Toute l’équipe', setResp)}
          {moi && choix(resp, 'vous', 'Vous', setResp)}
          {responsables.map((r) => choix(resp, r, r.split(/\s+/)[0] ?? r, setResp))}
          {choix(resp, 'a-attribuer', 'À attribuer', setResp)}
        </div>
      </div>

      <div className="tdm-liste">
        {visibles.length === 0 && <div className="tdm-vide">Aucune demande pour ce tri.</div>}
        {visibles.map((d) => {
          const g = groupeDuDossier(d);
          const e = echeanceDite(d, maintenant);
          const agir = laMaisonDoitAgir(d);
          const enfant = !!d.pour;
          return (
            <div key={d.id} className={`tdm-ligne${e.retard ? ' is-retard' : ''}`}>
              <div className="tdm-qui">
                <button type="button" className="tdm-qui__nom" onClick={() => navigate(VERS.demande(d.id))}>{d.pour ?? d.nom}</button>
                <span className="tdm-qui__offre">{offreDite(d)}</span>
              </div>
              <div className="tdm-col">
                <span className="tdm-col__nom">{enfant ? 'Où il en est' : 'Où elle en est'}</span>
                <span className={`tdm-pastille tdm-pastille--${g}`}>{pastilleDuDossier(d)}</span>
              </div>
              <div className="tdm-col tdm-col--attend">
                <span className="tdm-col__nom">{enfant ? 'Le parent attend' : 'Elle attend'}</span>
                <span className="tdm-col__dit">{d.attend}{d.manque?.length && g === 'maison' ? ` · il manque ${d.manque[0]}` : ''}</span>
              </div>
              <div className="tdm-col">
                <span className="tdm-col__dit">{responsableDit(d, moi) || ' '}</span>
                <span className={`tdm-col__sous${e.retard ? ' is-retard' : ''}`}>{e.dit}</span>
              </div>
              <div className="tdm-geste">
                {agir && !d.responsable && moi
                  ? <Button size="sm" variant="ghost" onClick={() => prends(d)}>Je m’en occupe</Button>
                  : agir
                    ? <Button size="sm" variant="copper" onClick={() => fais(d)}>{d.geste!.libelle}</Button>
                    : <Button size="sm" variant="ghost" onClick={() => navigate(VERS.demande(d.id))}>Ouvrir</Button>}
                <span className="tdm-geste__petits">
                  {d.etape !== 'close' && <button type="button" className="tdm-lien" data-tdm="c-est-fait" onClick={() => fini(d)}>C’est fait</button>}
                  <button type="button" className="tdm-lien tdm-lien--doux" data-tdm="supprimer" onClick={() => void supprime(d)}>Supprimer</button>
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ══ UNE DEMANDE ══════════════════════════════════════════════════════════ */

function UneDemande({ id }: { id: string }) {
  const dossiers = useDossiers();
  const d = trouveLeDossier(dossiers, id);
  const { navigate, ctx, moi, me, fais, prends, proposeLaVisio, lignes, supprime } = useLesGestes();
  const { branch, currency } = useBranch();
  const estDirection = useEstDirection();
  const [queue] = useStore(consultationsQueueStore);
  const visios = useVisiosDesDossiers();
  const [invoices] = useInvoices();
  const [appts] = useAppointments();
  const [clients] = useClients();
  const byId = useServicesById();
  const [equipe] = useStaff();
  const [acces] = useStore(staffAccessStore);
  const prix = voitLesPrix(me?.role, acces[me?.user_id ?? ''] ?? {});
  const [noter, setNoter] = useState(false);
  const [clore, setClore] = useState<RaisonDeCloture | null>(null);
  const [motDeCloture, setMotDeCloture] = useState('');
  const [note, setNote] = useState('');
  const [choisirFiche, setChoisirFiche] = useState('');

  const ligne = d ? lignes.find((x) => x.id === d.id) : undefined;
  useDeclareLeContexte(d ? {
    ...(d.clientId ? { clientId: d.clientId } : {}), prenom: prenomDe(d), dossierId: d.id, ...(d.offre ? { offre: d.offre } : {}),
    ...(d.devis ? { devisId: d.devis.id } : {}), ...(d.serviceIds?.length ? { serviceIds: d.serviceIds } : {}),
  } : null);

  const lEquipe = useMemo(() => equipe
    .filter((m) => (!m.branchId || m.branchId === branch.id) && (m.compteMail || m.roleDAcces) && !/part|sorti|ancien|archiv/i.test(m.statut ?? ''))
    .map((m) => m.name.trim()).filter((n, i, t) => n && t.indexOf(n) === i)
    .sort((a, b) => a.localeCompare(b, 'fr')), [equipe, branch.id]);

  if (!d) {
    return (
      <div className="tdm mnd-rise">
        <button type="button" className="tdm-retour" onClick={() => navigate('/demandes')}>‹ Demandes</button>
        <div className="tdm-vide">Cette demande n’existe plus, ou elle appartient à une autre Maison.</div>
      </div>
    );
  }

  const maintenant = Date.now();
  const consultation = d.liens.consultationId ? queue.find((o) => o.id === d.liens.consultationId) : undefined;
  const visioTable = d.liens.visioId ? visios.find((v) => v.id === d.liens.visioId) : undefined;
  const devis = d.devis ? invoices.find((i) => i.id === d.devis!.id) : undefined;
  const rdvs = d.liens.rdvIds.map((rid) => appts.find((a) => a.id === rid)).filter((a): a is NonNullable<typeof a> => !!a);
  const agir = laMaisonDoitAgir(d);
  const e = echeanceDite(d, maintenant);
  const chemin = cheminDuDossier(d);
  const ouverte = d.etape !== 'close';
  const aVerifier = ouverte && (d.etape === 'a-verifier' || d.etape === 'recue');
  const nombre = numeroWa(d.telephone);
  const fiche = d.clientId ? clients.find((c) => c.id === d.clientId) : undefined;

  /* Une demande pareille arrivée juste avant (même numéro, même besoin, 48 h) : un doublon possible. */
  const doublon = ligne && ouverte && !ligne.neeAuTrone
    ? doublonDe(lignes.filter((x) => x.id !== ligne.id && !x.neeAuTrone && Date.parse(x.createdAt) <= Date.parse(ligne.createdAt)), ligne.telephone, ligne.besoin, new Date(Date.parse(ligne.createdAt) - 2 * 86_400_000).toISOString())
    : undefined;

  /* La visio à noter : le résumé en trois touches de la file B, ici même. */
  const visioANoter: Visio | null = d.visio?.aNoter && visioTable ? {
    id: visioTable.id, consultationId: visioTable.consultationId ?? null, debut: visioTable.debut,
    fin: visioTable.fin ?? new Date(Date.parse(visioTable.debut) + 15 * 60_000).toISOString(),
    nom: visioTable.nom ?? d.nom, telephone: visioTable.telephone ?? d.telephone ?? '', statut: visioTable.statut as Visio['statut'],
    resume: visioTable.resume ?? null, deplacements: 0, deplaceeDe: null, rdvId: visioTable.rdvId ?? null, lienEtat: null, annuleePar: null, suiteVueLe: null,
  } : null;

  const lienDeRappel = (): string | null => {
    if (d.source === 'trone' || !nombre) return null;
    const base = ligne ?? { prenom: prenomDe(d), besoin: besoinDeLOffre(d.offre), civilite: undefined };
    return lienWaMe(d.telephone, signeLeMessage(messageDeRappel(base)));
  };
  const choisis = (s: SuiteChoisie) => {
    /* La Retouche se prépare : la prestation du catalogue qui porte ce nom, si elle existe. */
    const retouche = s === 'retouche' ? [...byId.values()].find((sv) => /^la retouche/i.test(sv.name.trim()) && !(sv as { archived?: boolean }).archived) : undefined;
    choisisLaSuite(d, s, ctx, retouche ? [retouche.id] : undefined);
    toast(`Suite choisie : ${SUITES_CHOISIES.find((x) => x.id === s)?.dit ?? s}.`);
  };
  const clos = () => {
    if (!clore) return;
    closLeDossier(d, clore, ctx, motDeCloture);
    setClore(null); setMotDeCloture('');
    toast(`La demande de ${prenomDe(d)} est close.`);
  };
  const posLaNote = () => {
    const t = note.trim();
    if (!t) return;
    noteAuJournal(d, { quoi: `Note : ${t}`, geste: 'note' }, ctx);
    setNote('');
  };

  /* Le bouton principal de « Maintenant » : le geste, sauf quand il ne ferait que rouvrir cette page. */
  const direct = (l: string) => l === 'Proposer une visio' || l === 'Relancer' || (l === 'Noter la visio' && !!visioANoter);
  const principal = agir && d.geste && (direct(d.geste.libelle) || d.geste.vers !== VERS.demande(d.id)) ? d.geste : undefined;
  const rappel = lienDeRappel();

  return (
    <div className="tdm mnd-rise">
      <button type="button" className="tdm-retour" onClick={() => navigate('/demandes')}>‹ Demandes</button>

      <header className="tdm-tete">
        <span className="tdm-tete__sur">
          {d.offre ? NOM_DE_L_OFFRE[d.offre] : 'Offre à préciser'} · {d.pour ? `${d.pour} · parent ${d.nom}` : d.nom}
        </span>
        <h1 className="tdm-tete__titre">{d.titre}</h1>
        <span className="tdm-tete__sous">
          <span className={`tdm-pastille tdm-pastille--${groupeDuDossier(d)}`}>{pastilleDuDossier(d)}</span>
          {d.telephone && <span>{telephoneMasque(d.telephone)}</span>}
          {d.clientId && <button type="button" className="tdm-lien" onClick={() => navigate(VERS.fiche(d.clientId!))}>Sa fiche</button>}
          {nombre && <button type="button" className="tdm-lien" onClick={() => navigate(VERS.conversation(nombre))}>Sa conversation</button>}
        </span>
      </header>

      <ol className="tdm-chemin" aria-label="Les étapes">
        {chemin.map((p) => (
          <li key={p.cle} className={`tdm-pas is-${p.etat}`} aria-current={p.etat === 'en-cours' ? 'step' : undefined}>
            <b>{p.nom}</b>
            {p.sous && <span>{p.sous}</span>}
          </li>
        ))}
      </ol>

      <section className={`tdm-maintenant${agir ? '' : ' is-calme'}`} aria-label="Maintenant">
        <span className="trv-stk-bloc__t">Maintenant</span>
        <h2 className="tdm-maintenant__titre">
          {!ouverte ? `Close · ${d.cloture?.dit ?? ''}` : d.aFaire ?? 'Rien à faire'}
        </h2>
        <span className={`tdm-maintenant__qui${e.retard ? ' is-retard' : ''}`}>
          {ouverte ? [responsableDit(d, moi), agir || d.echeance ? e.dit : d.attend].filter(Boolean).join(' · ') : d.attend}
        </span>
        <div className="tdm-gestes">
          {principal && <Button size="sm" variant="copper" onClick={() => (principal.libelle === 'Noter la visio' && visioANoter ? setNoter((v) => !v) : fais(d))}>{principal.libelle}</Button>}
          {d.aFaire === 'Relire ses réponses' && rdvs[0] && <Button size="sm" variant="ghost" onClick={() => navigate(VERS.rendezVous(rdvs[0].id))}>Voir le rendez-vous</Button>}
          {d.aFaire === 'Relire ses réponses' && <Button size="sm" variant="copper" onClick={() => { noteAuJournal(d, { quoi: 'Réponses relues', geste: 'relue' }, ctx, { relueLe: new Date().toISOString() }); toast('Relu : rien d’autre à faire avant sa séance.'); }}>C’est relu</Button>}
          {d.etape === 'suivi' && <Button size="sm" variant="ghost" onClick={() => { closLeDossier(d, 'fait', ctx); toast('Suivi fait : la demande est close.'); }}>Suivi fait</Button>}
          {ouverte && quiAgitDans(d) === 'maison' && moi && !d.responsable && <Button size="sm" variant="ghost" onClick={() => prends(d)}>Je m’en occupe</Button>}
          {ouverte && rappel && (d.etape === 'recue' || d.etape === 'a-verifier' || d.etape === 'suivi') && (
            <a className="mnd-btn mnd-btn--ghost mnd-btn--sm" style={{ textDecoration: 'none' }} href={rappel} target="_blank" rel="noreferrer">Lui écrire</a>
          )}
          {ouverte && estDirection && lEquipe.length > 0 && (
            <label className="tdm-confier">
              Confier à
              <select value="" onChange={(ev) => { if (ev.target.value) prends(d, ev.target.value); }}>
                <option value="">Choisir</option>
                {lEquipe.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          )}
          {ouverte
            ? <button type="button" className="tdm-lien tdm-lien--doux" onClick={() => setClore(clore ? null : 'fait')}>Clore</button>
            : ligne && <button type="button" className="tdm-lien" onClick={() => { rouvreLeDossier(d, ctx); toast('La demande est rouverte.'); }}>Rouvrir</button>}
        </div>
        {clore && ouverte && (
          <div className="tdm-saisie">
            <div className="tdm-filtre" role="group" aria-label="La raison">
              {RAISONS_DE_CLOTURE.map((r) => (
                <button key={r.id} type="button" className="trv-ach-choix" aria-pressed={clore === r.id} onClick={() => setClore(r.id)}>{r.dit}</button>
              ))}
            </div>
            <input value={motDeCloture} onChange={(ev) => setMotDeCloture(ev.target.value)} placeholder="Un mot, si besoin" maxLength={200} />
            <div className="tdm-gestes">
              <Button size="sm" variant="indigo" onClick={clos}>Clore la demande</Button>
              <button type="button" className="tdm-lien tdm-lien--doux" onClick={() => setClore(null)}>Ne pas clore</button>
            </div>
          </div>
        )}
        {noter && visioANoter && (
          <ResumeEnTroisTouches
            visio={visioANoter}
            consultation={consultation as OnlineConsultation | undefined}
            onEcrit={(mot) => { setNoter(false); if (mot) toast(mot); void relisLesVisiosDesDossiers(); }}
          />
        )}
        {d.aFaire === 'Noter la visio' && visioTable?.statut === 'réservée' && (
          <button type="button" className="tdm-lien tdm-lien--doux" style={{ justifySelf: 'start' }} onClick={() => void ecrisLaVisio(visioTable.id, { statut: 'manquée' }).then(() => relisLesVisiosDesDossiers())}>
            Elle n’est pas venue
          </button>
        )}
        {d.aFaire === 'Noter la visio' && !visioTable && (
          <button type="button" className="tdm-lien" style={{ justifySelf: 'start' }} onClick={() => navigate('/consultations')}>Ouvrir la file des visios</button>
        )}
      </section>

      <div className="tdm-deux">
        <div className="tdm-pile">
          {ouverte && !d.clientId && (
            <section className="trv-stk-bloc" aria-label="Sa fiche">
              <span className="trv-stk-bloc__t">{d.candidats?.length ? 'Quelle fiche ?' : 'Pas encore de fiche'}</span>
              {d.candidats?.map((c) => (
                <div key={c.id} className="tdm-candidat">
                  <div><b>{c.nom}</b><span>{c.pourquoi}</span></div>
                  <Button size="sm" variant="ghost" onClick={() => { cEstElle(d, { id: c.id, name: c.nom }, ctx); toast(`Rattachée à la fiche de ${c.nom}.`); }}>C’est elle</Button>
                </div>
              ))}
              <ClientPicker value={choisirFiche} onChange={(cid) => {
                setChoisirFiche(cid);
                const f = clients.find((c) => c.id === cid);
                if (f) { cEstElle(d, f, ctx); toast(`Rattachée à la fiche de ${f.name}.`); }
              }} placeholder="Chercher une autre fiche" />
              <div className="tdm-gestes">
                <Button size="sm" variant="indigo" onClick={() => { const f = nouvelleFiche(d, ctx); if (f) toast(`${f.name} entre au carnet, au segment Prospect.`); }}>Nouvelle fiche</Button>
              </div>
            </section>
          )}

          <section className="trv-stk-bloc" aria-label="Ce qui lui a été dit">
            <span className="trv-stk-bloc__t">Ce qui lui a été dit</span>
            {d.promis ? <p className="tdm-dit">{d.promis}</p> : <p className="tdm-dit tdm-note-doux">Rien encore.</p>}
            {devis && (
              <p className="tdm-dit">
                {`Devis ${devis.number}${prix ? ` · ${fmtMoney(invoiceTotal(devis), currency)}` : ''} · ${devis.status} `}
                <button type="button" className="tdm-lien" onClick={() => navigate(VERS.devis(devis.id))}>Ouvrir le devis</button>
              </p>
            )}
          </section>

          <section className="trv-stk-bloc" aria-label="Ses réponses sur le site">
            <span className="trv-stk-bloc__t">{d.source === 'trone' ? 'Ce que l’équipe a noté' : 'Ses réponses sur le site'}</span>
            {d.reponses?.length ? (
              <dl className="tdm-reponses">
                {d.reponses.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
              </dl>
            ) : <p className="tdm-dit tdm-note-doux">Aucune réponse en ligne.</p>}
            {ligne?.voix && <VoixDeLaDemande d={ligne} />}
          </section>

          {aVerifier && (
            <section className="trv-stk-bloc" aria-label="Si les réponses ne suffisent pas">
              <span className="trv-stk-bloc__t">Si les réponses ne suffisent pas</span>
              {d.manque?.length
                ? <p className="tdm-manque">Il manque {d.manque.join(', ')}.</p>
                : <p className="tdm-dit tdm-note-doux">Rien ne manque : choisissez la suite.</p>}
              <div className="tdm-gestes">
                {SUITES_CHOISIES.map((s) => <Button key={s.id} size="sm" variant="ghost" onClick={() => choisis(s.id)}>{s.dit}</Button>)}
                {d.etape === 'visio-a-planifier' && <Button size="sm" variant="copper" onClick={() => proposeLaVisio(d)}>Proposer une visio</Button>}
              </div>
              {estDirection && <button type="button" className="tdm-lien tdm-lien--doux" style={{ justifySelf: 'start' }} onClick={() => navigate('/besoins')}>Les règles d’orientation</button>}
            </section>
          )}
          {doublon && (
            <p className="tdm-manque">
              {`Une demande pareille est arrivée ${quandDit(Date.parse(doublon.createdAt), maintenant)}. `}
              <button type="button" className="tdm-lien" onClick={() => { closLeDossier(d, 'doublon', ctx); toast('Close comme doublon.'); }}>Clore celle-ci : doublon</button>
            </p>
          )}
        </div>

        <div className="tdm-pile">
          <section className="trv-stk-bloc" aria-label="Rendez-vous de cette demande">
            <span className="trv-stk-bloc__t">Rendez-vous de cette demande</span>
            {d.visio && (
              <div className="tdm-rdv">
                <span>{`Visio · ${momentDit(d.visio.debut)} · ${d.visio.statut}`}</span>
                {d.visio.aNoter && <span className="tdm-note-doux">à noter</span>}
              </div>
            )}
            {rdvs.map((a) => (
              <div key={a.id} className="tdm-rdv">
                <span>{`${jourCourt(a.date)} à ${a.time} · ${apptLabelDit(a, byId)} · ${a.status}${a.master ? ` · ${a.master}` : ''}`}</span>
                <button type="button" className="tdm-lien" onClick={() => navigate(VERS.rendezVous(a.id))}>Voir</button>
              </div>
            ))}
            {!d.visio && rdvs.length === 0 && <p className="tdm-dit tdm-note-doux">Aucun pour l’instant.</p>}
            {d.serviceIds?.length && rdvs.length === 0 ? <p className="tdm-dit">{`Prestation reconnue : ${apptLabelDit({ serviceIds: d.serviceIds }, byId)}`}</p> : null}
            {ouverte && d.clientId && d.etape !== 'rdv-confirme' && (
              <div className="tdm-gestes">
                <Button size="sm" variant="ghost" onClick={() => navigate(VERS.nouveauRendezVous(d.clientId, d.serviceIds, d.id))}>Planifier la séance</Button>
                {(d.etape === 'devis-a-preparer' || d.etape === 'a-verifier') && <Button size="sm" variant="ghost" onClick={() => navigate(d.devis ? VERS.devis(d.devis.id) : VERS.nouveauDevis(d.clientId, d.id))}>Préparer le devis</Button>}
              </div>
            )}
            {fiche && d.pour && <p className="tdm-note-doux">{`Le parent qui règle : ${fiche.name}.`}</p>}
          </section>

          <section className="trv-stk-bloc" aria-label="Journal">
            <span className="trv-stk-bloc__t">Journal</span>
            <div className="tdm-journal">
              {(d.journal ?? []).map((j, i) => (
                <div key={`${j.le}-${i}`} className="tdm-journal__l">
                  <time dateTime={j.le}>{momentDit(j.le)}</time>
                  <span>{j.par ? `${j.par.split(/\s+/)[0]} · ` : ''}{j.quoi}</span>
                </div>
              ))}
            </div>
            <div className="tdm-saisie">
              <textarea rows={2} value={note} onChange={(ev) => setNote(ev.target.value)} placeholder="Une note pour la Maison" maxLength={600} />
              <div className="tdm-gestes">
                <Button size="sm" variant="ghost" onClick={posLaNote} disabled={!note.trim()}>Ajouter la note</Button>
                <button type="button" className="tdm-lien tdm-lien--doux" onClick={() => void supprime(d).then((parti) => { if (parti) navigate('/demandes'); })}>Supprimer la demande</button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

/* ══ UNE DEMANDE OUVERTE À LA MAIN (`?nouvelle=1&client=`) ═════════════════ */

function NouvelleDemande({ clientId }: { clientId: string }) {
  const navigate = useNavigate();
  const { branch } = useBranch();
  const me = useMaTete();
  const [clients] = useClients();
  const [cid, setCid] = useState(clientId);
  const [offre, setOffre] = useState<Offre | undefined>(undefined);
  const [titre, setTitre] = useState('');
  const [note, setNote] = useState('');
  const fiche = clients.find((c) => c.id === cid);
  useDeclareLeContexte(fiche ? { clientId: fiche.id, prenom: fiche.name.split(/\s+/)[0] ?? '', ...(offre ? { offre } : {}) } : null);

  const ouvre = () => {
    if (!fiche) return;
    const id = `dem-main-${uid()}`;
    const ligne = ligneOuverteALaMain({
      id, fiche, branchId: branch.id, offre, titre, note, maintenantIso: new Date().toISOString(), par: me?.name?.trim() || undefined,
    });
    demandesStore.set((prev) => [...prev, ligne]);
    toast(`La demande de ${fiche.name.split(/\s+/)[0]} est ouverte.`);
    navigate(VERS.demande(id), { replace: true });
  };

  return (
    <div className="tdm mnd-rise">
      <button type="button" className="tdm-retour" onClick={() => navigate('/demandes')}>‹ Demandes</button>
      <PageHead eyebrow="Une demande" title={fiche ? `Pour ${fiche.name}` : 'Pour quelle cliente ?'} />
      <section className="trv-stk-bloc">
        {!fiche && <ClientPicker value={cid} onChange={setCid} />}
        <span className="trv-stk-bloc__t">L’offre</span>
        <div className="tdm-filtre" role="group" aria-label="L’offre">
          {OFFRES.map((o) => <button key={o} type="button" className="trv-ach-choix" aria-pressed={offre === o} onClick={() => setOffre(o)}>{NOM_DE_L_OFFRE[o]}</button>)}
        </div>
        <div className="tdm-saisie">
          <span className="trv-stk-bloc__t">Ce qu’elle veut</span>
          <input value={titre} onChange={(ev) => setTitre(ev.target.value)} placeholder="Retrouver du volume au sommet" maxLength={90} />
          <span className="trv-stk-bloc__t">Une note</span>
          <textarea rows={3} value={note} onChange={(ev) => setNote(ev.target.value)} placeholder="Ce qu’elle a dit, ce qui est promis" maxLength={600} />
        </div>
        <div className="tdm-gestes">
          <Button variant="indigo" size="sm" disabled={!fiche || !offre} onClick={ouvre}>Ouvrir la demande</Button>
        </div>
      </section>
    </div>
  );
}
