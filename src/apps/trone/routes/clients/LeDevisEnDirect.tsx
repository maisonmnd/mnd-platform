import { useCallback, useEffect, useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Button, toast } from '../../../../ds/components';
import { useBranch } from '../../../../shared/branches';
import { poseUnRendezVous, useAppointments, type Appointment } from '../../../../shared/agenda';
import { useInvoices, type Invoice } from '../../../../shared/finance';
import { useClients } from '../../../../shared/clients';
import { useCategories, useServices, type Service } from '../../../../shared/catalog';
import { estUneConsultation } from '../../../../shared/catalogue-pur';
import { useStaff } from '../../../../shared/auth';
import { uid, useStore } from '../../../../shared/store';
import { demandeAClaude, versionDeIaMaison } from '../../../../shared/ia-maison';
import { peutDemander, saitLeDevisParDescription } from '../../../../shared/ia-maison-pur';
import {
  CHANTIER_DU_DEVIS, USAGE_DU_DEVIS, SCHEMA_DU_DEVIS, SIGNES_MAX_DE_LA_DESCRIPTION,
  consigneDuDevis, descriptionPourClaude, lectureDuDevis,
} from '../../../../shared/devis-par-description-pur';
import { staffAccessStore } from '../equipe/data';
import { voitLesPrix } from '../index';
import { ClientPicker, apptLabelDit, todayISO, useServicesById } from './_shared';
import { DevisEnDirect, type OffreEnCours, type SuggestionDuDevis } from './DevisEnDirect';
import { usePrixPourSaTete } from './EnDirect';
import { useModelBands } from '../../../../shared/pricing';
import {
  ETAPES_DU_DEVIS, heureDeMaintenant, heureDite, heureDuRdv, jourCourt, laFileDuJour,
} from '../../../../shared/le-devis-en-direct-pur';
import './le-devis-en-direct.css';

/* ══ LE DEVIS EN DIRECT, SON MODULE — 3 décembre 2026 ═════════════════════
   « Le devis en direct, composer son devis peut avoir son propre module ? »
   (Yéman), puis « construis » sur la maquette 943RhFtE…, ses cinq choix :
   D1 une entrée « Devis en direct » sous Clientes, à côté des Rendez-vous ;
   D2 une cliente sans rendez-vous : le module pose sa consultation à
      l'instant, puis le devis (pas de devis hors consultation) ;
   D3 le maître qui ne voit pas les prix compose ; l'accueil relit et envoie ;
   D4 l'assistant, en haut du composeur ; on relit avant d'envoyer ;
   D5 un devis sans réponse reste dans la file, en cuivre ; on relance à la
      main (rien ne part tout seul).

   CE MODULE NE CALCULE RIEN DE NEUF. Le composeur est `DevisEnDirect`, le
   même que dans la fenêtre « En direct » du rendez-vous ; ses prix sont ceux
   du Trône pour SA tête (`usePrixPourSaTete`). La page de la cliente et la
   fonction devis-en-direct ne changent pas. La file se lit sur les pièces
   (`lienDuDevis`) et sur les rendez-vous (`devisARelire`). */

const francs = (x: number): string => `${Math.round(x).toLocaleString('fr-FR').replace(/ | /g, ' ')} F`;

export default function LeDevisEnDirect() {
  const { branch, currency } = useBranch();
  const [rdvs] = useAppointments();
  const [pieces] = useInvoices();
  const [clients] = useClients();
  const moi = useStaff();
  const mesDomaines = useStore(staffAccessStore)[0][moi?.user_id ?? ''] ?? {};
  const sansPrix = !voitLesPrix(moi?.role, mesDomaines);
  void currency;

  const aujourdhui = todayISO();
  const [maintenant, setMaintenant] = useState(() => Date.now());
  useEffect(() => { const t = window.setInterval(() => setMaintenant(Date.now()), 60_000); return () => window.clearInterval(t); }, []);
  const nomDe = useCallback((id: string, repli?: string) => clients.find((c) => c.id === id)?.name ?? repli ?? 'Cliente', [clients]);
  const file = useMemo(
    () => laFileDuJour({ pieces, rdvs, branchId: branch.id, aujourdhui, maintenant, nomDe }),
    [pieces, rdvs, branch.id, aujourdhui, maintenant, nomDe],
  );

  /* Le rendez-vous ouvert au centre : choisi dans la file, ou trouvé pour un nouveau devis. */
  const [apptId, setApptId] = useState('');
  const appt = rdvs.find((a) => a.id === apptId) ?? null;

  return (
    <div className="tdd">
      <header className="tdd__tete">
        <div>
          <span className="tdd__sur">Clientes · Devis en direct</span>
          <h1 className="tdd__titre">Les devis du jour.</h1>
        </div>
        <Button variant="ghost" onClick={() => setApptId('')} data-devis="nouveau">+ Nouveau devis</Button>
      </header>

      <div className="tdd__trois">
        <section className="tdd__bloc" aria-label="La file du jour">
          <span className="tdd__bloc-t">La file du jour</span>
          {file.length === 0 && <p className="tdd__doux">Aucun devis en cours. « + Nouveau devis » en compose un, devant elle.</p>}
          <div className="tdd__file">
            {file.map((l) => (
              <button key={l.apptId} type="button" className="tdd__ligne" aria-pressed={l.apptId === apptId} onClick={() => setApptId(l.apptId)}>
                <span className="tdd__ligne-haut">
                  <span className="tdd__nom">{l.nom}</span>
                  {!sansPrix && l.montantXof > 0 && <span className="tdd__mt">{francs(l.montantXof)}</span>}
                </span>
                {l.rdv && <span className="tdd__rdv">{l.rdv}</span>}
                <span className={`tdd__puce${l.ton ? ` tdd__puce--${l.ton}` : ''}`}>{l.dit}</span>
                <span className="tdd__etapes" aria-label={`Étape : ${ETAPES_DU_DEVIS[l.etape]}`}>
                  {ETAPES_DU_DEVIS.map((nom, i) => <i key={nom} className={i <= l.etape ? 'fait' : ''} />)}
                </span>
              </button>
            ))}
          </div>
          <p className="tdd__doux tdd__petit">L’étape se met à jour seule. Un devis sans réponse depuis une heure passe en tête : relancez-la à la main.</p>
        </section>

        {appt ? (
          <Composeur key={appt.id} appt={appt} sansPrix={sansPrix} />
        ) : (
          <NouveauDevis onRendezVous={setApptId} />
        )}
      </div>
    </div>
  );
}

/* ── UN NOUVEAU DEVIS : sa fiche, puis sa consultation (D2) ─────────────── */
function NouveauDevis({ onRendezVous }: { onRendezVous: (id: string) => void }) {
  const { branch } = useBranch();
  const [rdvs] = useAppointments();
  const [clients] = useClients();
  const [services] = useServices();
  const [categories] = useCategories();
  const byId = useServicesById();
  const moi = useStaff();
  const [clientId, setClientId] = useState('');
  const aujourdhui = todayISO();
  const cliente = clients.find((c) => c.id === clientId);
  const sesRdv = rdvs.filter((a) => a.clientId === clientId && a.branchId === branch.id && a.date === aujourdhui && a.status !== 'annulé')
    .sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
  const consultations = services.filter((s) => !s.archived && estUneConsultation(s, categories));

  const poseLaConsultation = (sv: Service) => {
    if (!cliente) return;
    const rdv: Appointment = {
      id: uid(),
      branchId: branch.id,
      clientId: cliente.id,
      clientName: cliente.name,
      serviceIds: [sv.id],
      master: moi?.name ?? '',
      date: aujourdhui,
      time: heureDeMaintenant(),
      status: 'confirmé',
      /* Posée à son heure : ni confirmation ni rappel. Elle est au fauteuil. */
      sansConfirmation: true,
    };
    const pose = poseUnRendezVous(rdv);
    toast(`Consultation posée pour ${cliente.name.split(' ')[0]}, à ${heureDuRdv(rdv.time)}.`);
    onRendezVous(pose.id);
  };

  return (
    <>
      <section className="tdd__bloc" aria-label="Un nouveau devis">
        <span className="tdd__bloc-t">Un nouveau devis</span>
        <div className="tdd__champ">
          <span>Elle</span>
          <ClientPicker value={clientId} onChange={setClientId} placeholder="Sa fiche : nom ou numéro" />
        </div>
        {cliente && (
          <div className="tdd__champ">
            <span>Sa consultation d’aujourd’hui</span>
            {sesRdv.length > 0 ? (
              <div className="tdd__choix">
                {sesRdv.map((a) => (
                  <Button key={a.id} variant="ghost" onClick={() => onRendezVous(a.id)}>
                    {heureDuRdv(a.time) || 'Aujourd’hui'} · {apptLabelDit(a, byId)}
                  </Button>
                ))}
              </div>
            ) : (
              <p className="tdd__doux">Aucun rendez-vous aujourd’hui. Le devis ne se donne qu’en consultation : posez la sienne maintenant.</p>
            )}
            <div className="tdd__choix" data-devis="poser-la-consultation">
              {consultations.map((sv) => (
                <Button key={sv.id} variant={sesRdv.length ? 'ghost' : 'indigo'} onClick={() => poseLaConsultation(sv)}>
                  Poser maintenant : {sv.name}
                </Button>
              ))}
              {consultations.length === 0 && <span className="tdd__doux">Aucune consultation au catalogue.</span>}
            </div>
          </div>
        )}
        {!cliente && <p className="tdd__doux">Cherchez sa fiche. Le devis se compose ensuite pour sa tête, à ses prix.</p>}
      </section>
      <section className="tdd__bloc tdd__apercu" aria-label="Ce qu’elle verra">
        <span className="tdd__bloc-t">Ce qu’elle verra</span>
        <p className="tdd__doux">Son devis s’affiche ici pendant que vous le composez : les modèles, les options, son total.</p>
      </section>
    </>
  );
}

/* ── LE COMPOSEUR : l'assistant, le devis, le fil, l'aperçu ──────────────── */
function Composeur({ appt, sansPrix }: { appt: Appointment; sansPrix: boolean }) {
  const [clients] = useClients();
  const [pieces] = useInvoices();
  const byId = useServicesById();
  const cliente = clients.find((c) => c.id === appt.clientId);
  const { services, prixDuService } = usePrixPourSaTete(appt);
  const [offre, setOffre] = useState<OffreEnCours | null>(null);
  const [suggestion, setSuggestion] = useState<SuggestionDuDevis | undefined>(undefined);
  const parti = pieces.find((p) => p.apptId === appt.id && p.kind === 'devis' && !!p.lienDuDevis) ?? null;
  const nom = cliente?.name ?? appt.clientName ?? 'Cliente';
  const tete = [cliente?.lockCount ? `${cliente.lockCount} locks` : '', cliente?.longueur ?? ''].filter(Boolean).join(' · ');

  return (
    <>
      <section className="tdd__bloc" aria-label={`Le devis de ${nom}`}>
        <span className="tdd__bloc-t">{parti ? 'Le fil de ce devis' : 'Composer'}</span>
        <div className="tdd__elle">
          <span className="tdd__chip"><b>{nom}</b></span>
          <span className="tdd__chip">{appt.date === todayISO() ? 'Aujourd’hui' : jourCourt(appt.date)}{heureDuRdv(appt.time) ? ` · ${heureDuRdv(appt.time)}` : ''} · {apptLabelDit(appt, byId)}</span>
          {tete && <span className="tdd__chip">{tete}</span>}
        </div>
        {!parti && <AssistantDuModule appt={appt} services={services} prixDuService={prixDuService} onPropose={setSuggestion} />}
        <DevisEnDirect appt={appt} services={services} prixDuService={prixDuService} ouvertDAbord sansPrix={sansPrix} suggestion={suggestion} onOffre={setOffre} />
        {parti?.lienDuDevis && <LeFil piece={parti} />}
      </section>
      <section className="tdd__bloc tdd__apercu" aria-label="Ce qu’elle voit">
        <span className="tdd__bloc-t">Ce qu’elle voit</span>
        <Apercu prenom={nom.split(' ')[0]} sansPrix={sansPrix}
          offre={parti?.devisDuFauteuil
            ? { modeles: parti.devisDuFauteuil.modeles, options: parti.devisDuFauteuil.options, conseille: parti.devisDuFauteuil.modeleConseille ?? '', deductionXof: parti.devisDuFauteuil.deductionXof ?? 0, places: parti.devisDuFauteuil.places ?? [], mot: parti.devisDuFauteuil.mot ?? '' }
            : offre}
          choix={parti?.choixDeLaCliente} />
      </section>
    </>
  );
}

/** LE FIL D'UN DEVIS PARTI : chaque étape, avec son heure. */
function LeFil({ piece }: { piece: Invoice }) {
  const l = piece.lienDuDevis!;
  const etapes: [string | undefined, string][] = [
    [l.creeLe, 'Composé et envoyé'],
    [l.ouvertLe, 'Ouvert sur son téléphone'],
    [l.valideLe, 'Ses choix validés'],
    [l.accepteLe, 'Oui, j’accepte le devis'],
    [l.placeLe, l.place ? `Place : ${jourCourt(l.place.jour)}, ${l.place.heure}` : 'Sa place'],
    [l.paiement?.le, l.paiement ? (l.paiement.moyen === 'accueil' ? 'Réglera à l’accueil' : 'Acompte réglé') : 'L’acompte'],
  ];
  return (
    <ol className="tdd__fil" aria-label="Le fil du devis">
      {etapes.map(([quand, quoi]) => (
        <li key={quoi} className={quand ? '' : 'tdd__fil-a-venir'}>
          <span className="tdd__fil-h">{quand ? heureDite(quand) : 'ensuite'}</span>
          <span>{quoi}</span>
        </li>
      ))}
    </ol>
  );
}

/** CE QU'ELLE VOIT : son devis tel que sa page le montrera — les modèles, les
    options proposées à cocher, les comprises, la consultation déduite. Les
    cases se jouent ici pour voir le total bouger ; rien ne part. */
function Apercu({ prenom, offre, choix, sansPrix }: {
  prenom: string; offre: OffreEnCours | null; choix?: { modele?: string; options?: string[] }; sansPrix: boolean;
}) {
  const [modele, setModele] = useState('');
  const [coches, setCoches] = useState<Record<string, boolean>>({});
  useEffect(() => { if (choix?.modele) setModele(choix.modele); if (choix?.options) setCoches(Object.fromEntries(choix.options.map((id) => [id, true]))); }, [choix?.modele, choix?.options]);
  if (!offre || offre.modeles.length === 0) {
    return <p className="tdd__doux">Son devis s’affiche ici dès le premier modèle proposé.</p>;
  }
  const retenu = offre.modeles.find((m) => m.id === modele) ?? offre.modeles.find((m) => m.id === offre.conseille) ?? offre.modeles[0];
  /* La consultation que CE modèle déduit (23 décembre 2026) : la sienne s'il la porte, sinon celle de l'offre. */
  const deduction = Math.max(0, retenu.deductionXof ?? offre.deductionXof);
  const total = Math.max(0, retenu.xof + offre.options.filter((o) => o.etat === 'proposee' && coches[o.id]).reduce((n, o) => n + o.xof, 0) - deduction);
  const p = (x: number) => (sansPrix ? '' : francs(x));
  return (
    <div className="tdd__tel">
      <span className="tdd__tel-marque">MAISON MND</span>
      <h2 className="tdd__tel-titre">Votre devis{prenom ? `, ${prenom}` : ''}.</h2>
      <span className="tdd__doux tdd__petit">Choisissez un modèle, puis vos options.</span>
      {offre.modeles.map((m) => (
        <label key={m.id} className="tdd__tel-ligne">
          <span><input type="radio" name="apercu-modele" checked={retenu.id === m.id} onChange={() => setModele(m.id)} /> {m.nom}{m.id === offre.conseille ? ' · conseillé' : ''}</span>
          <span>{p(m.xof)}</span>
        </label>
      ))}
      {offre.options.map((o) => (o.etat === 'incluse' ? (
        <div key={o.id} className="tdd__tel-ligne"><span>{o.nom}</span><span className="tdd__offert">compris</span></div>
      ) : (
        <label key={o.id} className="tdd__tel-ligne">
          <span><input type="checkbox" checked={!!coches[o.id]} onChange={(e) => setCoches((c) => ({ ...c, [o.id]: e.target.checked }))} /> {o.nom}</span>
          <span>{sansPrix ? '' : `+ ${francs(o.xof)}`}</span>
        </label>
      )))}
      {deduction > 0 && !sansPrix && <div className="tdd__tel-ligne"><span>Consultation déjà réglée</span><span>− {francs(deduction)}</span></div>}
      {!sansPrix && <div className="tdd__tel-total"><span>Son total</span><span>{francs(total)}</span></div>}
      {offre.mot && <p className="tdd__doux tdd__petit">« {offre.mot} »</p>}
      <span className="tdd__tel-valider" aria-hidden="true">Valider</span>
      <span className="tdd__doux tdd__petit">Ensuite : « Oui, j’accepte le devis », sa place parmi {offre.places.length || 'celles proposées'}, l’acompte ou « Je règle à l’accueil ».</span>
    </div>
  );
}

/* ── L'ASSISTANT DU MODULE (D4) ───────────────────────────────────────────
   Le même chantier que l'assistant des devis écrits (`CHANTIER_DU_DEVIS`) :
   Claude ne rend que des identifiants du catalogue, jamais un prix. La ligne
   la plus chère pour SA tête devient le modèle conseillé, les autres des
   options proposées ; on relit avant d'envoyer. */
function AssistantDuModule({ appt, services, prixDuService, onPropose }: {
  appt: Appointment; services: readonly Service[]; prixDuService: (sv: Service) => number; onPropose: (s: SuggestionDuDevis) => void;
}) {
  const { currency } = useBranch();
  const moi = useStaff();
  const mesDomaines = useStore(staffAccessStore)[0][moi?.user_id ?? ''] ?? {};
  const [bands] = useModelBands();
  const [clients] = useClients();
  const cliente = clients.find((c) => c.id === appt.clientId);
  const [saitFaire, setSaitFaire] = useState<boolean | null>(null);
  const [texte, setTexte] = useState('');
  const [lit, setLit] = useState(false);
  const [mot, setMot] = useState('');
  useEffect(() => {
    let vivant = true;
    void versionDeIaMaison().then((v) => { if (vivant) setSaitFaire(saitLeDevisParDescription(v)); });
    return () => { vivant = false; };
  }, []);
  if (!saitFaire || !peutDemander(moi?.role, CHANTIER_DU_DEVIS, mesDomaines)) return null;

  const propose = async () => {
    const tete = [cliente?.lockCount ? `${cliente.lockCount} locks` : '', cliente?.longueur ? `longueur ${cliente.longueur}` : ''].filter(Boolean).join(', ');
    const description = descriptionPourClaude(tete ? `${texte} (Sa tête : ${tete}.)` : texte);
    if (!description) { setMot('Décrivez la situation en une ou deux phrases.'); return; }
    setLit(true); setMot('L’assistant lit la situation…');
    try {
      const r = await demandeAClaude<unknown>({
        chantier: CHANTIER_DU_DEVIS, usage: USAGE_DU_DEVIS,
        systeme: consigneDuDevis({ services, aujourdhui: todayISO(), calibres: bands, devise: currency }),
        messages: [{ role: 'user', content: description }],
        schema: SCHEMA_DU_DEVIS, maxTokens: 1500,
      });
      if (!r.ok) { setMot(`${r.message} Composez à la main en attendant.`); return; }
      const lu = lectureDuDevis(r.data, services);
      if (!lu || lu.lignes.length === 0) { setMot('Aucune prestation du catalogue ne répond à cette description. Reformulez, ou composez à la main.'); return; }
      const prix = (id: string) => { const sv = services.find((s) => s.id === id); return sv ? prixDuService(sv) : 0; };
      const ids = [...new Set(lu.lignes.map((l) => l.serviceId))].sort((a, b) => prix(b) - prix(a));
      onPropose({ cle: Date.now(), modeles: ids.slice(0, 1), options: ids.slice(1) });
      setMot('Proposé : relisez le modèle et les options, ajoutez-en, puis envoyez.');
    } finally {
      setLit(false);
    }
  };

  return (
    <div className="tdd__assistant">
      <label className="tdd__champ" htmlFor="tdd-situation">
        <span><Sparkles size={13} aria-hidden /> La situation, en deux phrases : l’assistant propose le modèle et les options du catalogue</span>
        <textarea id="tdd-situation" className="mnd-input" rows={3} maxLength={SIGNES_MAX_DE_LA_DESCRIPTION} value={texte} disabled={lit}
          placeholder="Ex. : reprise complète, elle veut une coiffure pour un mariage le 20 ; cuir chevelu sensible."
          onChange={(e) => setTexte(e.target.value)} />
      </label>
      <div className="tdd__choix">
        <Button variant="ghost" disabled={lit || !texte.trim()} onClick={() => { void propose(); }}>{lit ? 'L’assistant lit…' : 'Proposer'}</Button>
        {mot && <span className="tdd__doux tdd__petit" role="status">{mot}</span>}
      </div>
    </div>
  );
}
