import { useEffect, useMemo } from 'react';
import { appointmentsStore, useAppointments } from '../../../shared/agenda';
import { invoicesStore, useInvoices } from '../../../shared/finance';
import { clientsStore, useClients, ensureInitiePersona, joursDeLaTete, type Client } from '../../../shared/clients';
import { useAuth } from '../../../shared/auth';
import { useStore } from '../../../shared/store';
import { consultationsQueueStore } from '../../../shared/bridges';
import { branchesStore, currentBranchStore } from '../../../shared/branches';
import { tablePrete } from '../../../shared/sync';
import { servicesStore, fondeLaCouronne } from '../../../shared/catalog';
import { jourFavoriDe } from '../../../shared/cadence';
import { annuaireStore, nomDuCompte } from '../routes/equipe/data';
import { supabase } from '../../../shared/supabase';
import { poseLIdentite } from '../../../shared/journal';
/* Un automatisme qui réécrit les fiches en boucle se tait de lui-même
   (1er octobre 2026, voir shared/ecriture-automatique.ts). */
import { gardeLEcriture } from '../../../shared/ecriture-automatique';
import { rendezVousEnOrdre } from '../../../shared/ordre-canonique';
import { useDemandes } from '../../../shared/demandes';
import { numeroWa } from '../../../shared/numero-wa-pur';
/** Segment marquant une personne encore en phase de consultation (pas encore cliente). */
export const PROSPECT_SEGMENT = 'Prospect';

/* Auto-réparation des fiches clientes — Le Trône.

   Un RDV ou une facture venus de Ma Couronne portent un `clientId` (= l'identifiant
   Supabase de la cliente). Si, pour une raison de synchronisation (fiche créée avant
   l'hydratation des branches, course d'initialisation, RLS au premier chargement…),
   la fiche cliente correspondante n'est pas présente, Le Trône affichait « Cliente de
   passage ». Ce hook garantit qu'à chaque `clientId` orphelin correspond une vraie
   fiche cliente, éditable, rattachée à la même branche que son RDV/sa facture, et
   nommée d'après le nom porté par le document. La fiche remonte ensuite normalement
   dans le CRM et se synchronise (le personnel a les droits d'écriture). */

/** Au-delà, ce ne sont plus des fiches qui manquent, c'est la liste. */
export const FICHES_MANQUANTES_AU_PLUS = 3;

export function useReconcileClients(): void {
  const { session } = useAuth();
  /* MÊME ORDRE SUR TOUS LES POSTES (1er octobre 2026) : ce qui est lu se range d'abord,
     d'une seule façon, pour que deux postes ne se renvoient pas la même fiche parce
     qu'ils l'ont lue dans deux ordres (voir shared/ordre-canonique.ts). */
  const [apptsLus] = useAppointments();
  const appts = useMemo(() => rendezVousEnOrdre(apptsLus), [apptsLus]);
  const [invoices] = useInvoices();
  const [queue] = useStore(consultationsQueueStore);
  /* Se ré-exécute quand le CRM change — c'est aussi lui qui dit qui est connu. */
  const [tousClients] = useClients();

  useEffect(() => {
    // L'écriture des fiches exige le personnel (RLS) : n'agir qu'avec une session.
    if (!session) return;
    /* PAS DE FICHE AVANT D'AVOIR LU (13 août — Hermine D. et Elodie A.
       ÉCRASÉES). Quand les rendez-vous arrivaient avant les fiches (hydratation
       ou Realtime en retard), chaque clientId semblait orphelin : le hook
       créait une fiche fourre-tout AVEC LE MÊME identifiant, et la poussée de
       synchronisation l'écrivait PAR-DESSUS la vraie fiche du serveur — le nom
       devenait « Cliente Ma Couronne », le téléphone se vidait. On attend donc
       la première lecture de TOUTES les tables concernées. */
    if (!tablePrete('clients') || !tablePrete('appointments') || !tablePrete('invoices')) return;

    const known = new Set(clientsStore.get().map((c) => c.id));
    /* Un candidat par clientId manquant : on retient la branche et le nom du
       document le plus récent qui le référence. */
    const missing = new Map<string, { branchId: string; name?: string; since: string }>();

    const consider = (
      clientId: string | undefined,
      branchId: string | undefined,
      name: string | undefined,
      date: string | undefined,
    ) => {
      /* `walkin` est un marqueur d'écran (vente anonyme au comptoir), jamais un
         identifiant : le laisser passer ouvrait UNE fiche fourre-tout où toutes
         les ventes sans cliente venaient s'empiler. Les deux écrans qui le
         produisent le traduisent maintenant en amont — ceci est la ceinture. */
      if (!clientId || clientId === 'c-local' || clientId === 'walkin' || known.has(clientId)) return;
      const prev = missing.get(clientId);
      const since = date || new Date().toISOString().slice(0, 10);
      // Garde le nom le plus informatif et la branche associée.
      missing.set(clientId, {
        branchId: branchId ?? prev?.branchId ?? clientsStore.get()[0]?.branchId ?? 'maison',
        name: name ?? prev?.name,
        since: prev && prev.since < since ? prev.since : since,
      });
    };

    for (const a of appts) consider(a.clientId, a.branchId, a.clientName, a.date);
    for (const i of invoices) consider(i.clientId, i.branchId, i.clientName ?? undefined, i.date);

    if (missing.size === 0) return;

    /* UN LOT N'EST PAS UNE FICHE PERDUE (panne du 22 décembre 2026 : 281
       fiches réécrites à vide d'un seul envoi). Une fiche manque à l'unité ;
       quand il en manque beaucoup, c'est ce poste qui a perdu sa liste. */
    if (missing.size > FICHES_MANQUANTES_AU_PLUS) return;

    /* LA CEINTURE : avant de créer, on demande AU SERVEUR s'il porte déjà ces
       identifiants. Une fiche qui existe là-bas n'est pas orpheline — elle est
       simplement en route (Realtime) : la créer ici l'écraserait à la poussée.
       On ne fabrique une fiche que pour un identifiant inconnu DES DEUX côtés. */
    void (async () => {
      if (supabase) {
        const ids = [...missing.keys()];
        const { data, error } = await supabase.from('clients').select('id').in('id', ids);
        /* Serveur muet (réseau, RLS) : on s'abstient — créer dans le doute est
           exactement l'accident qu'on répare. Le prochain passage retentera. */
        if (error) return;
        /* « ZÉRO LIGNE » N'EST PAS « INCONNUE » : sans session reconnue, la
           base ne rend rien, et sans erreur. On ne la croit que si elle
           montre au moins une fiche à ce poste. */
        const temoin = await supabase.from('clients').select('id').limit(1);
        if (temoin.error || !temoin.data?.length) return;
        for (const r of data ?? []) missing.delete((r as { id: string }).id);
        if (missing.size === 0) return;
      }
      /* L'ÉTAT DU MOMENT, PAS CELUI D'AVANT (14 novembre 2026, fusion de
         Jocelyne S.). Cet effet lit les rendez-vous et les factures du rendu
         qui l'a lancé ; une fusion venait de les déplacer vers la fiche gardée
         et d'effacer l'autre. Le serveur, interrogé juste après l'effacement,
         ne la connaissait plus : la fiche effacée renaissait, vide. On ne crée
         donc que pour un identifiant que les magasins portent ENCORE, et qui
         n'a toujours pas de fiche, maintenant. */
      const portes = new Set<string>();
      for (const a of appointmentsStore.get()) if (a.clientId) portes.add(a.clientId);
      for (const i of invoicesStore.get()) if (i.clientId) portes.add(i.clientId);
      const connues = new Set(clientsStore.get().map((c) => c.id));
      for (const id of [...missing.keys()]) if (!portes.has(id) || connues.has(id)) missing.delete(id);
      if (missing.size === 0) return;
      gardeLEcriture('fiches', clientsStore).set((prev) => {
        const have = new Set(prev.map((c) => c.id));
        const created = [...missing.entries()]
          .filter(([id]) => !have.has(id))
          .map(([id, m]) => ({
            id,
            branchId: m.branchId,
            name: m.name || 'Cliente Ma Couronne',
            phone: '',
            city: '',
            /* Le Trône tourne côté personnel : il peut créer le persona d'accueil
               s'il manque encore (idempotent). */
            persona: ensureInitiePersona(),
            since: m.since,
            segments: ['Ma Couronne'],
            priceCoef: 1,
            loyaltyPoints: 0,
          }));
        return created.length ? [...prev, ...created] : prev;
      });
    })();
  }, [session, appts, invoices, tousClients]);

  /* ── QUI TIENT LA PLUME — 21 août 2026 ────────────────────────────
     Le journal des gestes est capté dans la couche de synchronisation, qui vit
     sous `shared/` et ne peut donc pas lire l'annuaire (il est sous
     `apps/trone/`). C'est l'application qui POSE son identité, ici, à chaque
     changement de session ou d'annuaire. Tant que rien n'est posé, un geste
     s'inscrit sans nom plutôt que sous un nom faux. */
  const [annuaire] = useStore(annuaireStore);
  useEffect(() => {
    const mail = session?.user?.email?.trim().toLowerCase();
    poseLIdentite({
      mail,
      nom: mail ? nomDuCompte(annuaire, mail, mail) : 'Main inconnue',
      porte: 'trone',
    });
  }, [session, annuaire]);

  /* ── L'ANNUAIRE DES COMPTES SE REMPLIT — 19 août 2026 ─────────────
     Le nom de chaque compte (celui d'Accès & personnel) descend dans le
     document `mnd_annuaire`, lisible de tous : c'est lui qui signe le Fil et
     le Tableau. `list_staff_full` rend une liste vide à qui n'est pas
     souverain — pas une erreur — donc l'appel est sans danger partout, et
     l'annuaire se rafraîchit à chaque passage d'un souverain. */
  useEffect(() => {
    if (!session || !supabase) return;
    void supabase.rpc('list_staff_full').then(({ data, error }) => {
      if (error || !data || (data as { email: string }[]).length === 0) return;
      const frais: Record<string, string> = {};
      for (const r of data as { email: string; name: string | null }[]) {
        const mail = (r.email ?? '').trim().toLowerCase();
        if (mail && r.name?.trim()) frais[mail] = r.name.trim();
      }
      if (Object.keys(frais).length === 0) return;
      const actuel = annuaireStore.get();
      const change = Object.entries(frais).some(([k, v]) => actuel[k] !== v)
        || Object.keys(actuel).length !== Object.keys(frais).length;
      if (change) gardeLEcriture('fiches', annuaireStore).set(frais);
    });
  }, [session]);

  /* ── LA COURONNE RATTRAPÉE — 19 août 2026 ─────────────────────────
     « Fix it for all VÈKPÈ creations » : les couronnes déjà posées dont la
     fiche est restée muette. Pour chaque cliente SANS « Couronne depuis »
     qui porte un rituel HONORÉ contenant une création VÈKPÈ, on inscrit la
     date du PREMIER de ces rituels — la couronne est née ce jour-là, pas au
     dernier passage. Idempotent : une fiche déjà datée (à la main ou par un
     passage précédent) n'est jamais réécrite ; le geste vivant est dans
     `honorAppointment`, ceci n'est que le rattrapage de l'histoire. La
     reconnaissance passe par la CATÉGORIE (fondeLaCouronne), jamais par le
     nom. On attend la première lecture du catalogue : sans les fiches de
     prestations, tout rituel semblerait étranger à VÈKPÈ. */
  useEffect(() => {
    if (!session) return;
    if (!tablePrete('clients') || !tablePrete('appointments') || !tablePrete('catalog_services')) return;
    const services = new Map(servicesStore.get().map((s) => [s.id, s]));
    const naissances = new Map<string, string>();
    for (const a of appts) {
      if (a.status !== 'honoré' || !a.clientId) continue;
      if (!a.serviceIds.some((id) => { const sv = services.get(id); return sv && fondeLaCouronne(sv); })) continue;
      const deja = naissances.get(a.clientId);
      if (!deja || a.date < deja) naissances.set(a.clientId, a.date);
    }
    /* ══ LA COURONNE SUIT SON VÈKPÈ, DE BOUT EN BOUT — 6 septembre 2026 ══
       « J'ai supprimé le RDV de VÈKPÈ du 4 sept 2025, donc ça doit annuler la
       date de la couronne. Fix it de bout en bout » (Yéman).

       ELLE SE POSAIT, PUIS SE RÉALIGNAIT, MAIS NE S'EFFAÇAIT JAMAIS. Le calcul
       ne regardait que les têtes QUI ONT un VÈKPÈ honoré : une création
       supprimée sortait de la liste, donc plus personne ne touchait sa date, et
       la couronne survivait au rituel qui l'avait fondée.

       TROIS ÉTATS, UN SEUL JUGE : le premier VÈKPÈ honoré. S'il existe, la date
       le suit ; s'il disparaît, elle disparaît avec lui.

       DEUX CHOSES L'ARRÊTENT, ET ELLES SE VALENT :
       ① `crownPose` — la Maison a écrit la date elle-même. Une décision ne se
          réécrit pas, et surtout ne s'efface pas dans le dos de qui l'a prise.
       ② UNE FICHE SANS AUCUN RENDEZ-VOUS. Elle ne peut pas avoir PERDU un
          VÈKPÈ : sa date vient d'ailleurs — une reprise d'historique, une
          cliente d'avant l'ERP — et l'effacer serait détruire ce qu'on n'a
          jamais écrit. */
    const avecRituel = new Set(appts.filter((a) => a.clientId).map((a) => a.clientId as string));
    const aAligner = clientsStore.get().filter((c) => {
      if (c.crownPose) return false;
      const voulu = naissances.get(c.id);
      if (c.crownSince === voulu) return false;
      /* Effacer n'est permis que si l'on peut avoir perdu quelque chose. */
      if (voulu === undefined && !avecRituel.has(c.id)) return false;
      return true;
    });
    if (aAligner.length === 0) return;
    const aligner = new Set(aAligner.map((c) => c.id));
    gardeLEcriture('fiches', clientsStore).set((prev) => prev.map((c) => {
      if (!aligner.has(c.id)) return c;
      const voulu = naissances.get(c.id);
      if (voulu) return { ...c, crownSince: voulu };
      const { crownSince: _parti, ...sansCouronne } = c;
      return sansCouronne;
    }));
  }, [session, appts, tousClients]);

  /* ══ SES JOURS, LUS POUR TOUTES LES TÊTES — 6 septembre 2026 ═══════
     « Remettre à jour toutes les fiches des clientes » (Yéman).

     LA DÉDUCTION SE FAISAIT À L'OUVERTURE D'UNE FICHE, donc n'atteignait que
     celles qu'on ouvrait. Changer la règle — trois venues au lieu de quatre,
     puis deux jours au lieu d'un — laissait derrière soi trois cents fiches
     figées sur l'ancienne. Le rattrapage les aligne toutes, d'un seul geste.

     UNE MAIN QUI A TRANCHÉ NE SE REPREND PAS (`jourPose`) : c'est la seule
     chose qui arrête l'alignement, et c'est une décision.

     ON N'ÉCRIT QUE CE QUI CHANGE : sans cette comparaison, chaque descente du
     carnet réécrirait trois cents fiches identiques, et la synchronisation
     porterait ce bruit à tous les postes. */
  useEffect(() => {
    if (!session) return;
    if (!tablePrete('clients') || !tablePrete('appointments')) return;
    const memeSuite = (a: readonly number[], b: readonly number[]) =>
      a.length === b.length && a.every((x, i) => x === b[i]);
    const aAligner = clientsStore.get().filter((c) => {
      if (c.jourPose) return false;
      const voulu = jourFavoriDe(appts, c.id)?.jours ?? [];
      return !memeSuite(joursDeLaTete(c), voulu);
    });
    if (aAligner.length === 0) return;
    const cibles = new Set(aAligner.map((c) => c.id));
    gardeLEcriture('fiches', clientsStore).set((prev) => prev.map((c) => {
      if (!cibles.has(c.id)) return c;
      const voulu = jourFavoriDe(appts, c.id)?.jours ?? [];
      return {
        ...c,
        joursPreferes: voulu.length > 0 ? voulu : undefined,
        /* LE CHAMP D'HIER S'EFFACE À LA PREMIÈRE ÉCRITURE : deux sources pour
           une même préférence finiraient par diverger. */
        jourPrefere: undefined,
      };
    }));
  }, [session, appts, tousClients]);

  /* Prospects — chaque consultation en ligne (tunnel Ma Couronne) crée
     automatiquement une fiche « Prospect » (personne en phase de consultation,
     pas encore cliente), si aucune fiche ne correspond déjà par nom ou téléphone.

     LE MÊME NUMÉRO, ET CE QUE L'ÉQUIPE A DIT — 1er décembre 2026 (« La
     prochaine action », lot 3). Le numéro se compare au format de Meta
     (`numeroWa`) : « 97 00 00 00 » et « +229 01 97 00 00 00 » sont le même,
     et la fiche ne se double plus. Le nom se compare sans accents. Un homonyme
     arrête toujours la fiche, mais ne se tait plus : le dossier de la
     consultation passe « À vérifier » et montre les fiches possibles
     (`shared/dossiers-pur`, `rattache`). Et une consultation que l'équipe a
     déjà rattachée (« C'est elle », « Nouvelle fiche » : sa ligne `demandes`
     porte `clientId`) n'ouvre plus de fiche. */
  const [demandesLues] = useDemandes();
  useEffect(() => {
    if (!session || queue.length === 0) return;
    const digits = (s: string) => numeroWa(s);
    const sansAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
    const rattachees = new Set(demandesLues.filter((d) => d.consultationId && d.clientId).map((d) => d.consultationId as string));
    const clients = clientsStore.get();
    const names = new Set(clients.map((c) => sansAccents(c.name)));
    const phones = new Set(clients.map((c) => digits(c.phone)).filter((p) => p.length >= 8));
    /* La consultation en ligne ne porte pas de branche → on crée le prospect dans
       la branche actuellement affichée (résolue comme useBranch), pour qu'il soit
       toujours visible là où le personnel travaille. */
    const branches = branchesStore.get();
    const curId = currentBranchStore.get();
    const branchId = (branches.find((b) => b.id === curId) ?? branches[0])?.id ?? 'maison';

    const seen = new Set<string>();
    const created: Client[] = [];
    for (const o of queue) {
      if (rattachees.has(o.id)) continue;
      const nm = o.client.name.trim();
      if (!nm) continue;
      const nameKey = sansAccents(nm);
      const phoneKey = digits(o.client.phone);
      if (names.has(nameKey)) continue;
      if (phoneKey.length >= 8 && phones.has(phoneKey)) continue;
      const key = `${nameKey}|${phoneKey}`;
      if (seen.has(key)) continue;
      seen.add(key);
      created.push({
        id: `prospect-${o.id}`,
        branchId,
        name: nm,
        phone: o.client.phone || '',
        city: o.client.city || '',
        persona: ensureInitiePersona(),
        since: (o.createdAt || new Date().toISOString()).slice(0, 10),
        segments: [PROSPECT_SEGMENT],
        priceCoef: 1,
        loyaltyPoints: 0,
      });
    }
    if (created.length) {
      gardeLEcriture('fiches', clientsStore).set((prev) => {
        const have = new Set(prev.map((c) => c.id));
        const add = created.filter((c) => !have.has(c.id));
        return add.length ? [...prev, ...add] : prev;
      });
    }
  }, [session, queue, demandesLues]);
}
