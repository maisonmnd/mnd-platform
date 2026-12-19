/* ══ LE RENDEZ-VOUS DU FOYER — 2 septembre 2026 ═══════════════════════
   « Comment je peux prendre des RDV dans un foyer pour 2 personnes au
   minimum ? » (Yéman).

   TROIS FOIS LE MÊME FORMULAIRE. Pour la mère et ses deux filles, il fallait
   ouvrir trois rendez-vous, retaper trois fois la date, choisir trois fois le
   maître, et rien ensuite ne disait que ces trois-là n'en faisaient qu'un.

   DEUX RENDEZ-VOUS, PAS UN À DEUX TÊTES. Le calendrier, les mains, les
   commissions et le suivi comptent tous PAR TÊTE : un objet à deux têtes
   casserait les quatre d'un coup. On pose donc des rendez-vous ordinaires,
   liés par `foyerId`, exactement comme les séances d'une série. Chacun se
   déplace, s'annule et se facture seul — une fille malade ne fait pas tomber
   le rendez-vous de sa mère.

   LA RÈGLE DE LA MAISON — 1er décembre 2026 (audit du Trône, A5, validé par
   Yéman). Cette fenêtre avait ses propres heures (08:30 à 21:30, tous les
   jours, même fermés), refusait deux têtes chez le même maître (le
   contraire de « deux têtes chez Team »), et comptait une heure pour un
   rendez-vous sans durée écrite. Elle juge désormais comme la fenêtre du
   rendez-vous (`placeLeFoyerALaRegle`, `jugeLaPlace`) : les heures du jour,
   08:30, les fauteuils, le maître (deux têtes chez Team quand l'une a moins
   de 150 locks), les murs, les vraies durées ; une place qui ne tient pas se
   dit, « Poser quand même » ; avant d'écrire, la base est relue. */
import { remiseEnFrancsArrondie } from '../../../../shared/arrondi-des-remises-pur';
import { useEffect, useMemo, useState } from 'react';
import { Button, Field, Modal, Select, toast } from '../../../../ds/components';
import { OptionsPrestations } from '../_ui';
import { useBranch } from '../../../../shared/branches';
import { fmtMoney } from '../../../../shared/currency';
import { clientsStore, useClients, useFamilies, remiseFamillePct, aUnPrixConvenu, type Client } from '../../../../shared/clients';
import { gesteSansRemise } from '../../../../shared/offres-pur';
import { contratPourLaDate, usePlans, useSubscribers } from '../equipe/data';
import { famPctDeLaTete } from './places-au-trone-pur';
import { ageDe, estKids } from '../../../../shared/accounts';
import { catalogueDeLaTete } from '../../../../shared/kids';
import { CHEVEU_AU_TRONE, catalogueDuCheveu, verdictCheveu } from '../../../../shared/cheveu-libre-pur';
import { useServices, useProducts, type Service } from '../../../../shared/catalog';
import {
  useModelBands, useBandSets, pricingOf, personalPriceXof, prixDeBase, isPersonalized,
  personalDurationMin, regimeTarifaire,
} from '../../../../shared/pricing';
import { estMineur } from '../../../../shared/accounts';
import { gestesEnsemble, libelleDuGeste, remisesDesGestes } from '../../../../shared/ensemble-pur';
import { useCategories } from '../../../../shared/catalog';
import {
  appointmentsStore, useAppointments, type Appointment, estampilleLesPoses } from '../../../../shared/agenda';
import { uid } from '../../../../shared/store';
import { TIME_SLOTS, todayISO, poseLHoteDuFoyer } from './_shared';
import { depassementDeLaFermeture, dureeDuRendezVous, maitresPermis, teteLourde } from '../../../../shared/agenda-pur';
import { maitreParDefaut } from '../../../../shared/branches';
import { openingForIso } from '../../../../shared/settings';
import { plagesBloquees, useBlocages } from '../../../../shared/blocages';
import { jourEnLettres, momentDuSalon } from '../../../../shared/calendrier';
import {
  ditLaBase, ditLaPlace, heuresDuMenu, laBaseVoitLesPoses, occupantsDuJour, placeLeFoyerALaRegle, type PoseAJuger,
} from '../../../../shared/la-regle-de-pose-pur';
import { litLesPlacesALaBase } from '../../../../shared/la-place-a-la-base';
import { PlacePriseALaBase, useLaBaseAvantDEcrire, type ReponseDeLaBase } from './LaPlaceALaBase';
import { ChampDeDate } from '../../../../ds/dates';
import { tetesDuFoyer as tetesDuFoyerPur } from '../../../../shared/foyer-pur';

/** Les têtes d'un foyer : toutes celles rattachées au compte, quel que soit
    leur âge. `tetesPortees` ne rend que les MINEURES, ce qui est juste pour Ma
    Couronne — un adulte ne réserve pas pour un autre adulte sans son mot — mais
    faux au comptoir, où la Maison a les deux sœurs devant elle.
    LA RÈGLE VIT DANS shared/foyer-pur.ts depuis le 4 novembre 2026 (le
    parcours du foyer) : la fenêtre du rendez-vous la lit aussi, pour poser
    les sœurs qui viennent toujours ensemble. */
export const tetesDuFoyer = (client: Client, clients: readonly Client[], familyId?: string): Client[] =>
  tetesDuFoyerPur(client, clients, familyId);

type Choix = { serviceIds: string[] };

export function RdvFoyerModal({ clientId, onClose }: { clientId: string; onClose: () => void }) {
  const { branch, currency } = useBranch();
  const [clients] = useClients();
  const [families] = useFamilies();
  const [services] = useServices();
  const [produits] = useProducts();
  const [cats] = useCategories();
  const [bands] = useModelBands();
  const [sets] = useBandSets();
  const [appts] = useAppointments();
  /* Les formules : une tête abonnée à la date ne prend pas la remise famille. */
  const [subs] = useSubscribers();
  const [plans] = usePlans();

  const client = clients.find((c) => c.id === clientId);
  const famille = client?.familyId ? families.find((f) => f.id === client.familyId) : undefined;
  const tetes = useMemo(
    () => (client ? tetesDuFoyer(client, clients) : []),
    [client, clients],
  );

  /* LA TÊTE PAR LAQUELLE ON EST ARRIVÉ EST COCHÉE : c'est elle qu'on servait
     quand l'idée du foyer est venue. */
  /* ELLES VIENNENT TOUJOURS ENSEMBLE (4 novembre 2026) : la case du compte
     coche d'office toutes les têtes ; on en décoche une pour cette fois. */
  const [pris, setPris] = useState<Record<string, Choix>>(() => (famille?.toujoursEnsemble
    ? Object.fromEntries(tetes.map((t) => [t.id, { serviceIds: [] }]))
    : { [clientId]: { serviceIds: [] } }));
  /* LES TÊTES POUR QUI LA GARDE MND KIDS EST LEVÉE, sur CE rendez-vous.
     Tête par tête : dans un foyer, l'enfant garde sa section pendant que la
     mère mal datée retrouve la sienne. Rien n'est retenu d'une fois sur
     l'autre — une garde levée la semaine passée ne doit pas se rouvrir dans
     le dos de personne. */
  const [toutPour, setToutPour] = useState<Set<string>>(() => new Set());
  /* LA COURONNE NE SE DEMANDE PAS À UNE TÊTE QUI A DÉJÀ PARLÉ — 19 décembre 2026. */
  const [couronneChange, setCouronneChange] = useState<string | null>(null);
  /* Le jour du salon, pas celui du poste (l'ordinateur du bureau est à l'heure de Chine). */
  const [date, setDate] = useState(() => momentDuSalon().jour);
  const [heure, setHeure] = useState('10:00');
  const [ensemble, setEnsemble] = useState(true);
  const [blocages] = useBlocages();
  /* « Poser quand même » : pour ce jour, cette heure et ces têtes seulement. */
  const [force, setForce] = useState(false);
  /* LA BASE, AVANT D'ÉCRIRE (1er décembre 2026, audit A5). */
  const laBase = useLaBaseAvantDEcrire();

  const byId = useMemo(() => new Map(services.map((s) => [s.id, s])), [services]);

  /* SON PRIX ET SA DURÉE À ELLE. Micro, Nano, Pico : trois têtes d'un même
     foyer ne paient pas le même resserrage, et le total du foyer est une somme
     de prix personnels, jamais un tarif de groupe. */
  const chiffreDe = (c: Client, ids: string[]) => {
    const pricing = pricingOf(c, bands, sets, cats);
    const perso = isPersonalized(pricing);
    const svcs = ids.map((id) => byId.get(id)).filter(Boolean) as Service[];
    /* LIGNE À LIGNE (10 octobre 2026) : un geste offre UNE ligne, et la remise
       famille ne porte pas sur les forfaits. */
    const prixLignes = ids.map((id) => {
      const sv = byId.get(id);
      return sv ? (perso ? personalPriceXof(sv, pricing, services, produits) : prixDeBase(sv, pricing)) : 0;
    });
    /* Hors remise famille : les forfaits, et un geste sans remise (le Rituel
       Sówà™, « aucune remise », 4 novembre 2026). */
    const forfaitXof = ids.reduce((n, id, i) => {
      const sv = byId.get(id);
      return n + (sv && (regimeTarifaire(sv).k === 'forfait' || gesteSansRemise(sv)) ? prixLignes[i] : 0);
    }, 0);
    const prixXof = prixLignes.reduce((n, x) => n + x, 0);
    const dureeMin = svcs.reduce((n, sv) => n + (personalDurationMin(sv, pricing) ?? sv.durationMin ?? 60), 0);
    return { prixXof, prixLignes, forfaitXof, dureeMin: dureeMin || 60, perso };
  };

  const retenues = tetes.filter((t) => pris[t.id]);
  const lignes = retenues.map((t) => ({ tete: t, ...chiffreDe(t, pris[t.id].serviceIds), ids: pris[t.id].serviceIds }));
  const totalXof = lignes.reduce((n, l) => n + l.prixXof, 0);

  /* ══ ENSEMBLE, LE MÊME JOUR — 10 octobre 2026 (la genèse des prix) ══════
     Un geste plutôt qu'un pourcentage : le KLƆKLƆ™ Kids de l'enfant offert
     avec la venue du parent ; en saison, le lavage de la seconde tête adulte
     offert. UNE FAVEUR À LA FOIS : la tête qui reçoit un geste ne prend pas
     la remise famille sur ce rendez-vous.

     LA REMISE FAMILLE SE FIGE EN FRANCS, HORS FORFAITS, tête par tête, comme
     à la modale (`_shared`). Elle se posait ici en pourcentage sur tout,
     forfaits compris : le même foyer payait autrement selon l'écran. */
  const famPctDuFoyer = remiseFamillePct(famille, clients, todayISO());
  const gestes = gestesEnsemble(lignes.map((l) => ({ id: l.tete.id, mineur: estMineur(l.tete, todayISO()), serviceIds: l.ids })), date);
  const chiffres = lignes.map((l) => {
    const g = gestes[l.tete.id];
    const gesteXof = (g ?? []).reduce((n, x) => n + (l.prixLignes[x.index] ?? 0), 0);
    /* UNE SEULE REMISE, TÊTE PAR TÊTE (4 novembre 2026) : aux prix convenus,
       ou abonnée à la date du rendez-vous, aucune remise famille. */
    const famPct = famPctDeLaTete(famPctDuFoyer, {
      prixConvenus: aUnPrixConvenu(l.tete),
      abonnee: !!contratPourLaDate(subs, l.tete.id, date, plans),
    });
    const famXof = !g && famPct > 0 ? remiseEnFrancsArrondie(Math.max(0, l.prixXof - l.forfaitXof), famPct) : 0;
    return { id: l.tete.id, gestes: g, gesteXof, famXof };
  });
  const remisesXof = chiffres.reduce((n, c) => n + c.gesteXof + c.famXof, 0);
  const netXof = Math.max(0, totalXof - remisesXof);

  /* CE QUE L'AGENDA PERMET, avant de proposer quoi que ce soit. Promettre deux
     fauteuils qui n'existent pas se paie à l'arrivée, devant la famille.
     LA RÈGLE DE LA MAISON (1er décembre 2026) : les rendez-vous du jour à
     leur vraie durée, les fauteuils de la branche, le maître de chacune
     (deux têtes chez Team quand l'une a moins de 150 locks), l'ouverture du
     jour, 08:30, les murs. */
  const ouverture = openingForIso(date);
  const sieges = Math.max(0, branch.seats ?? 0);
  const maitresDansLOrdre = useMemo(() => {
    const d = maitreParDefaut(branch);
    return d ? [d, ...branch.masters.filter((m) => m !== d)] : [...branch.masters];
  }, [branch]);
  const occupes = useMemo(() => occupantsDuJour(appts.filter((a) => a.branchId === branch.id), date, {
    dureeDe: (a) => dureeDuRendezVous(a, byId),
    locksDe: (id) => clients.find((c) => c.id === id)?.lockCount,
    quiDe: (a) => clients.find((c) => c.id === a.clientId)?.name ?? a.clientName,
  }), [appts, branch.id, date, byId, clients]);
  const tetesAPlacer = lignes.map((l) => ({
    clientId: l.tete.id,
    dureeMin: l.dureeMin,
    lourde: teteLourde(l.tete.lockCount),
    permis: maitresPermis(l.ids.map((id) => byId.get(id)?.name), branch.masters),
  }));
  const placer = (h: string, ens: boolean) => placeLeFoyerALaRegle({
    tetes: tetesAPlacer, heure: h, ensemble: ens, maitres: maitresDansLOrdre, ouverture, occupes,
    bloquesDe: (m) => plagesBloquees(blocages, branch.id, date, m), sieges,
    depassementMin: depassementDeLaFermeture(date, momentDuSalon().jour),
  });
  /* « Ensemble » : au moins deux têtes à l'heure dite, chacune à une place qui tient. */
  const enRegle = lignes.length >= 2 ? placer(heure, true) : [];
  const peutEnsemble = enRegle.filter((p) => !p.aLaSuite && p.verdict.libre).length >= 2;
  const places = placer(heure, ensemble && peutEnsemble);
  /* LES HEURES DU JOUR, comme la fenêtre du rendez-vous : de l'ouverture
     (jamais avant 08:30) à la fermeture ; un jour fermé garde le menu du
     comptoir, et le dit. */
  const heuresDuJour = heuresDuMenu(ouverture, TIME_SLOTS);
  const jourDit = jourEnLettres(date).replace(/^./, (c) => c.toLowerCase());
  const premiereQuiNeTientPas = places.find((p) => !p.verdict.libre);
  const raisonDuFoyer = premiereQuiNeTientPas
    ? ditLaPlace(premiereQuiNeTientPas.verdict, { heure: premiereQuiNeTientPas.time, maitre: premiereQuiNeTientPas.master, jourDit, sansIssue: true })
    : null;
  const nomDeLaTete = (id: string) => (tetes.find((t) => t.id === id)?.name ?? '').split(' ')[0] || 'Une tête';
  /* Un autre jour, une autre heure, d'autres têtes ou d'autres gestes : tout se rejuge. */
  const cleDesTetes = lignes.map((l) => `${l.tete.id}:${l.ids.join('+')}`).join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setForce(false); laBase.oublie(); }, [date, heure, ensemble, cleDesTetes]);

  /* La place de chaque tête se relit à la base, juste avant d'écrire. */
  const posesDuFoyer: PoseAJuger[] = places.map((p) => {
    const t = tetesAPlacer.find((x) => x.clientId === p.clientId);
    return { id: p.clientId, iso: date, heure: p.time, dureeMin: t?.dureeMin ?? 60, maitre: p.master, lourde: !!t?.lourde };
  });
  const cleDuFoyer = `${date}|${posesDuFoyer.map((p) => `${p.id}@${p.heure}/${p.maitre}/${p.dureeMin}`).join(',')}`;
  const demandeALaBase = async (): Promise<ReponseDeLaBase> => {
    const lu = await litLesPlacesALaBase(branch.id, date);
    if (!lu.lu) return { etat: 'seul', dire: lu.pourquoi === 'hors-ligne' };
    const echec = laBaseVoitLesPoses({ creneaux: lu.creneaux, poses: posesDuFoyer, sieges });
    if (!echec) return { etat: 'libre' };
    const p = posesDuFoyer[echec.indice];
    const texte = ditLaBase(echec.verdict, { heure: p.heure, maitre: p.maitre, jourDit });
    return { etat: 'prise', texte: `${nomDeLaTete(p.id)} : ${texte ?? 'la base voit cette place prise.'}` };
  };

  const bascule = (id: string) => setPris((prev) => {
    const suite = { ...prev };
    if (suite[id]) delete suite[id]; else suite[id] = { serviceIds: [] };
    return suite;
  });

  const poser = () => {
    if (lignes.length < 2) { toast('Cochez au moins deux têtes du foyer.'); return; }
    const sans = lignes.find((l) => l.ids.length === 0);
    if (sans) { toast(`Ajoutez au moins une prestation pour ${sans.tete.name.split(' ')[0]}.`); return; }
    /* LA RÈGLE DE LA MAISON : une place qui ne tient pas attend « Poser quand
       même » ; l'ouverture et 08:30 ne se forcent pas. */
    if (premiereQuiNeTientPas && (premiereQuiNeTientPas.verdict.sansPasseDroit || !force)) {
      toast(`${nomDeLaTete(premiereQuiNeTientPas.clientId)} : ${raisonDuFoyer?.texte ?? 'cette place ne tient pas.'}`);
      return;
    }
    if (!premiereQuiNeTientPas && !laBase.peutEcrire(cleDuFoyer, demandeALaBase, poser)) return;
    const foyerId = `fo-${uid()}`;
    const neufs: Appointment[] = places.map((p) => {
      const l = lignes.find((x) => x.tete.id === p.clientId)!;
      return {
        id: `ap-${uid()}`,
        branchId: branch.id,
        clientId: l.tete.id,
        clientName: l.tete.name,
        serviceIds: l.ids,
        date,
        time: p.time,
        master: p.master,
        status: 'confirmé',
        source: 'trone',
        foyerId,
        dureeMin: l.dureeMin,
        /* LE PRIX SE FIGE QUAND IL EST PERSONNEL, comme à la modale : sans
           cela, la fiche relirait le catalogue et contredirait le comptoir. */
        ...(l.perso ? { priceXof: l.prixXof } : {}),
        ...(() => {
          const c = chiffres.find((x) => x.id === l.tete.id);
          if (c?.gestes) return { remisesLignes: remisesDesGestes(l.ids, c.gestes) };
          return c && c.famXof > 0 ? { remiseFamille: true as const, discountXof: c.famXof, remiseFamilleXof: c.famXof } : {};
        })(),
      } as Appointment;
    });
    appointmentsStore.set((prev) => [...prev, ...estampilleLesPoses(neufs)]);
    toast(`${neufs.length} rendez-vous posés pour le foyer, le ${date}.`);
    onClose();
  };

  if (!client) return null;

  return (
    <Modal title={`Rendez-vous du foyer · ${famille?.name ?? client.name}`} onClose={onClose} width={560}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

        {tetes.length < 2 ? (
          <div className="tre-inline-note">
            <span className="mark">!</span>
            <span>
              {famille
                ? <>Ce foyer ne compte qu’une tête. Rattachez-en une autre depuis <b>Comptes &amp; Avoirs</b>, et le rendez-vous du foyer s’ouvrira.</>
                : <><b>{client.name}</b> n’a pas encore de foyer. Ouvrez-en un dans <b>Comptes &amp; Avoirs</b> : il désigne le payeur, pose la remise et tient un seul compteur de Cercle pour tout le monde.</>}
            </span>
          </div>
        ) : (
          <>
            <div>
              <div className="mnd-eyebrow" style={{ fontSize: 9.5, marginBottom: 8 }}>Qui vient</div>
              {tetes.map((t) => {
                const coche = !!pris[t.id];
                const l = lignes.find((x) => x.tete.id === t.id);
                return (
                  <div
                    key={t.id}
                    style={{
                      border: `1px solid ${coche ? 'var(--copper-300)' : 'var(--hairline)'}`,
                      borderLeft: coche ? '3px solid var(--color-copper)' : '1px solid var(--hairline)',
                      background: coche ? 'var(--copper-50)' : 'var(--surface-card)',
                      borderRadius: 3, padding: '11px 13px', marginBottom: 9,
                    }}
                  >
                    <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                      <input type="checkbox" checked={coche} onChange={() => bascule(t.id)} style={{ accentColor: 'var(--color-copper)' }} />
                      <span style={{ flex: 1, minWidth: 0, fontFamily: 'var(--font-serif)', fontSize: 18, color: 'var(--color-indigo)' }}>
                        {t.name}
                        {t.lockCount ? <span className="mnd-muted" style={{ fontFamily: 'var(--font-sans)', fontSize: 11 }}> · {t.lockCount} locks</span> : null}
                      </span>
                      {l && l.prixXof > 0 && (
                        <span style={{ fontFamily: 'var(--font-serif)', fontSize: 17, color: 'var(--color-indigo)' }}>
                          {fmtMoney(l.prixXof, currency)}
                        </span>
                      )}
                    </label>
                    {/* QUELLE TÊTE RÉSERVE, TÊTE PAR TÊTE — 19 décembre 2026 : le
                        rendez-vous du foyer mêle souvent une mère à locks et une
                        enfant au cheveu afro. Le genre se dit sous le nom, et se
                        pose d'un toucher sur la fiche ; chaque menu suit. */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginTop: 6 }}>
                      <span className="trc-rdv3__meta" style={{ fontSize: 11 }}>
                        {CHEVEU_AU_TRONE[verdictCheveu(t)]}
                      </span>
                      {verdictCheveu(t) !== 'inconnu' && couronneChange !== t.id ? (
                        <button type="button" className="trv-minibtn" onClick={() => setCouronneChange(t.id)}>Changer</button>
                      ) : (['locks', 'libre'] as const).map((k) => (
                        <button
                          key={k}
                          type="button"
                          className={`tre-chip ${t.cheveu === k ? 'is-on' : ''}`}
                          aria-pressed={t.cheveu === k}
                          style={{ fontSize: 11 }}
                          onClick={() => { clientsStore.set((prev) => prev.map((c) => (
                            c.id === t.id ? { ...c, cheveu: c.cheveu === k ? undefined : k } : c
                          ))); setCouronneChange(null); }}
                        >
                          {k === 'locks' ? 'Des locks' : 'Cheveu afro'}
                        </button>
                      ))}
                    </div>
                    {coche && (
                      <div style={{ marginTop: 9 }}>
                        <Select
                          value=""
                          onChange={(e) => {
                            if (!e.target.value) return;
                            const v = e.target.value;
                            setPris((prev) => ({ ...prev, [t.id]: { serviceIds: [...prev[t.id].serviceIds, v] } }));
                            e.currentTarget.value = '';
                          }}
                          style={{ borderStyle: 'dashed', color: 'var(--copper-600)' }}
                        >
                          <option value="" disabled>+ Ajouter une prestation…</option>
                          {/* CHAQUE TÊTE VOIT SA SECTION. Sur le rendez-vous du
                              foyer, l'enfant voit MND Kids et la mère ne la voit
                              pas, dans le même écran. */}
                          {/* CHAQUE TÊTE VOIT SON CATALOGUE, et rien que le
                              sien : l'enfant MND Kids, la mère le reste. Dans
                              le même écran, sans que la main ait à trier. */}
                          <OptionsPrestations
                            services={catalogueDeLaTete(
                              /* ET SA COURONNE (7 décembre 2026) : une tête sans
                                 locks du foyer ne voit que le Studio et le plateau. */
                              catalogueDuCheveu(
                                services.filter((sv) => !sv.reserveEnfants || estKids(t, todayISO()) !== 'non'),
                                cats, verdictCheveu(t), toutPour.has(t.id),
                              ),
                              estKids(t, todayISO()),
                              toutPour.has(t.id),
                            )}
                            exclure={(sv) => pris[t.id].serviceIds.includes(sv.id)}
                          />
                        </Select>
                        {/* LA MÊME PORTE QUE LA MODALE DE RDV — 11 sept. 2026.
                            Une date de naissance fausse enfermait une mère dans
                            la section enfants, sur l'écran même où elle réserve
                            pour toute sa famille. L'âge s'écrit, donc l'erreur
                            se voit ; la garde se lève tête par tête. */}
                        {estKids(t, todayISO()) === 'oui' && (
                          <button
                            type="button"
                            className="trv-minibtn"
                            style={{ marginTop: 6 }}
                            title={t.birthday ? `Née le ${t.birthday}` : undefined}
                            onClick={() => setToutPour((prev) => {
                              const n = new Set(prev);
                              if (n.has(t.id)) n.delete(t.id); else n.add(t.id);
                              return n;
                            })}
                          >
                            {toutPour.has(t.id)
                              ? 'Revenir à MND Kids'
                              : `Lue ${ageDe(t.birthday, todayISO()) ?? '?'} ans · voir tout le catalogue`}
                          </button>
                        )}
                        {pris[t.id].serviceIds.length > 0 && (
                          <div style={{ marginTop: 7, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {pris[t.id].serviceIds.map((id, i) => (
                              <button
                                key={`${id}-${i}`} type="button" className="tre-chip"
                                onClick={() => setPris((prev) => ({
                                  ...prev,
                                  [t.id]: { serviceIds: prev[t.id].serviceIds.filter((_, k) => k !== i) },
                                }))}
                                title="Retirer"
                              >
                                {byId.get(id)?.name ?? 'Prestation retirée'} ✕
                              </button>
                            ))}
                          </div>
                        )}
                        {l && l.dureeMin > 0 && pris[t.id].serviceIds.length > 0 && (
                          <div className="mnd-muted" style={{ fontSize: 10.5, marginTop: 6 }}>
                            {Math.floor(l.dureeMin / 60) > 0 ? `${Math.floor(l.dureeMin / 60)} h ` : ''}
                            {l.dureeMin % 60 > 0 ? `${l.dureeMin % 60} min` : ''} au fauteuil
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="tr-grid tr-grid--2">
              <Field label="Date">
                <ChampDeDate sens="avant" alertePasse value={date} onChange={setDate} ariaLabel="Le jour du rituel" />
              </Field>
              <Field label="Heure">
                <Select value={heure} onChange={(e) => setHeure(e.target.value)}>
                  {!heuresDuJour.includes(heure) && <option value={heure}>{heure}</option>}
                  {heuresDuJour.map((t) => <option key={t} value={t}>{t}</option>)}
                </Select>
              </Field>
            </div>
            {ouverture.closed && (
              <div className="mnd-muted" style={{ fontSize: 10.5, marginTop: -8 }}>La Maison est fermée ce jour-là : une heure ne s’y pose que si elle ouvre exprès.</div>
            )}

            {/* « ENSEMBLE » NE PARAÎT QUE SI L'AGENDA LE PERMET. Deux têtes au
                même créneau demandent deux maîtres libres ; promettre deux
                fauteuils qui n'existent pas se paie à l'arrivée. */}
            {lignes.length >= 2 && (
              <div>
                <div className="mnd-eyebrow" style={{ fontSize: 9.5, marginBottom: 8 }}>Le moment</div>
                <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap' }}>
                  <button
                    type="button" className={`tre-chip ${ensemble && peutEnsemble ? 'is-on' : ''}`}
                    disabled={!peutEnsemble} onClick={() => setEnsemble(true)}
                    title={peutEnsemble ? undefined : 'Il faut deux places qui tiennent à cette heure'}
                  >
                    Ensemble · {heure}
                  </button>
                  <button
                    type="button" className={`tre-chip ${!ensemble || !peutEnsemble ? 'is-on' : ''}`}
                    onClick={() => setEnsemble(false)}
                  >
                    À la suite
                  </button>
                </div>
                {!peutEnsemble && (
                  <div className="mnd-muted" style={{ fontSize: 10.5, marginTop: 6 }}>
                    {enRegle.some((p) => !p.aLaSuite && p.verdict.libre)
                      ? 'Une seule place tient à cette heure : elles passeront à la suite.'
                      : 'Aucune place ne tient à cette heure : elles passeront à la suite.'}
                  </div>
                )}
                <div style={{ marginTop: 10 }}>
                  {places.map((p) => {
                    const t = tetes.find((x) => x.id === p.clientId);
                    return (
                      <div key={p.clientId} style={{ display: 'flex', gap: 10, alignItems: 'baseline', padding: '6px 0', borderTop: '1px solid var(--hairline)', fontSize: 12.5 }}>
                        <span style={{ flex: 1, minWidth: 0, color: 'var(--color-indigo)' }}>{t?.name}</span>
                        <span className="mnd-muted" style={{ fontVariantNumeric: 'tabular-nums' }}>{p.time} · {p.master}{p.verdict.libre ? '' : ' · ne tient pas'}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* UNE PLACE QUI NE TIENT PAS, dite par la règle de la Maison
                (1er décembre 2026) ; puis ce que la base a vu. */}
            {premiereQuiNeTientPas && raisonDuFoyer && (
              <div className="trc-rdv3__raison is-bloque" role="alert">
                {nomDeLaTete(premiereQuiNeTientPas.clientId)} : {raisonDuFoyer.texte}
                {!raisonDuFoyer.sansPasseDroit && (force ? (
                  <span style={{ display: 'block', marginTop: 6 }}>Posé quand même, hors de la règle des places : la Maison s’organise.</span>
                ) : (
                  <span style={{ display: 'block', marginTop: 8 }}>
                    <button type="button" className="mnd-btn mnd-btn--sm mnd-btn--ghost trc-rdv3__forcer" onClick={() => setForce(true)}>Poser quand même</button>
                  </span>
                ))}
              </div>
            )}
            {laBase.etat.etat === 'prise' && (
              <PlacePriseALaBase texte={laBase.etat.texte} onAutre={laBase.oublie} onQuandMeme={laBase.quandMeme} />
            )}
            {laBase.etat.etat === 'lit' && <div className="mnd-muted" role="status" style={{ fontSize: 11 }}>La place se vérifie à la base…</div>}

            {totalXof > 0 && (
              <div style={{ borderTop: '1px solid var(--hairline)', paddingTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
                <span className="mnd-eyebrow" style={{ fontSize: 9.5 }}>Le foyer règle</span>
                <span style={{ fontFamily: 'var(--font-serif)', fontSize: 24, color: 'var(--color-indigo)' }}>{fmtMoney(netXof, currency)}</span>
                {remisesXof > 0 && (
                  <span className="mnd-muted" style={{ flex: '1 1 100%', fontSize: 11, lineHeight: 1.5 }}>
                    {fmtMoney(totalXof, currency)}
                    {chiffres.some((c) => c.famXof > 0) ? ` moins la remise famille de ${famPctDuFoyer} % (hors forfaits${chiffres.some((c) => c.famXof <= 0 && !c.gestes) ? ', et pas sur une tête aux prix convenus ou abonnée' : ''})` : ''}
                    {chiffres.filter((c) => c.gestes).map((c) => ` · ${(c.gestes ?? []).map(libelleDuGeste).join(', ')}`).join('')}
                  </span>
                )}
              </div>
            )}

            <div style={{ display: 'flex', gap: 10 }}>
              <Button variant="ghost" style={{ flex: 1 }} onClick={onClose}>Annuler</Button>
              <Button style={{ flex: 1 }} onClick={poser} disabled={lignes.length < 2}>
                Poser {places.length > 0 ? places.length : ''} rendez-vous
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

/** L'HÔTE — monté UNE fois dans la coquille. Il se déclare à
    `poseLHoteDuFoyer`, et toute modale de rendez-vous peut dès lors ouvrir le
    foyer sans rien savoir de lui.

    IL SE RETIRE EN PARTANT : un hôte démonté qui resterait déclaré ferait
    appeler un `setState` sur un composant mort, et le lien ne s'ouvrirait plus
    jamais. */
export function RdvFoyerHote() {
  const [pour, setPour] = useState<string | null>(null);
  useEffect(() => {
    poseLHoteDuFoyer((clientId) => setPour(clientId));
    return () => poseLHoteDuFoyer(null);
  }, []);
  if (!pour) return null;
  return <RdvFoyerModal clientId={pour} onClose={() => setPour(null)} />;
}
