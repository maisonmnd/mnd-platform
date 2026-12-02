/* ══ LES GESTES D'UN DOSSIER · 1er décembre 2026 (lot 3) ══════════════════
   Ce que l'équipe écrit sur une demande : la prise, la suite choisie, une
   note, la relance, la clôture, le rattachement. Les données de chaque geste
   sont tirées par `shared/dossiers-pur` (éprouvées par le banc) ; ici, on les
   écrit au magasin `demandes`, que la synchronisation porte à la table.

   LE PREMIER GESTE SUR UN DOSSIER VIRTUEL (une consultation, une visio du site)
   LUI ÉCRIT SA LIGNE, sous le même identifiant : l'adresse ne change pas. */
import { demandesStore, ficheDepuisLaDemande, type Demande } from '../../../shared/demandes';
import { consultationsQueueStore } from '../../../shared/bridges';
import { appointmentsStore } from '../../../shared/agenda';
import { clientsStore, ensureInitiePersona, type Client } from '../../../shared/clients';
import { numeroWa } from '../../../shared/numero-wa-pur';
import {
  avecLeJournal, ligneDuDossierVirtuel, patchDeCloture, patchDeSuppression, seSupprimeEnMarquant, patchDePrise, patchDeRattachement, patchDeReouverture, patchDeSuite,
  type ConsultationLue, type Dossier, type EntreeDuJournal, type RaisonDeCloture, type SuiteChoisie, type VisioLue,
} from '../../../shared/dossiers-pur';

const maintenant = (): string => new Date().toISOString();

/** La ligne du dossier, écrite si elle manque, puis le patch posé dessus. */
export function ecrisLeDossier(
  d: Dossier,
  o: { branchId: string; par?: string; visios?: readonly VisioLue[] },
  patch: (ligne: Demande) => Partial<Demande>,
): void {
  /* Le patch se tire HORS de l'écriture : il peut poser une fiche ou un rendez-vous. */
  let ligne = demandesStore.get().find((x) => x.id === d.id);
  if (!ligne) {
    const consultation = d.liens.consultationId
      ? (consultationsQueueStore.get().find((c) => c.id === d.liens.consultationId) as unknown as ConsultationLue | undefined)
      : undefined;
    const visio = d.liens.visioId ? o.visios?.find((v) => v.id === d.liens.visioId) : undefined;
    ligne = ligneDuDossierVirtuel(d, { consultation, visio, branchId: o.branchId, maintenantIso: maintenant(), par: o.par });
  }
  const suivante = { ...ligne, ...patch(ligne) } as Demande;
  /* Une clé posée à `undefined` s'efface : la ligne ne garde pas de trou. */
  for (const k of Object.keys(suivante) as (keyof Demande)[]) if (suivante[k] === undefined) delete suivante[k];
  demandesStore.set((prev) => (prev.some((x) => x.id === d.id) ? prev.map((x) => (x.id === d.id ? suivante : x)) : [...prev, suivante]));
}

type Contexte = { branchId: string; moi?: string; visios?: readonly VisioLue[] };
const ctx = (c: Contexte) => ({ branchId: c.branchId, par: c.moi, visios: c.visios });

/** « Je m'en occupe », ou « Confier à » (la direction). */
export const prendsLeDossier = (d: Dossier, nom: string, c: Contexte): void =>
  ecrisLeDossier(d, ctx(c), (l) => patchDePrise(l, nom, maintenant(), c.moi));

/** La suite choisie (C09) : la Retouche, la visio, la consultation privée. */
export const choisisLaSuite = (d: Dossier, suite: SuiteChoisie, c: Contexte, serviceIds?: string[]): void =>
  ecrisLeDossier(d, ctx(c), (l) => patchDeSuite(l, suite, maintenant(), c.moi, serviceIds));

/** Une ligne au journal : une note, une relance, une visio proposée, « c'est relu ». */
export function noteAuJournal(d: Dossier, e: Omit<EntreeDuJournal, 'le' | 'par'>, c: Contexte, extra?: Partial<Demande>): void {
  const le = maintenant();
  ecrisLeDossier(d, ctx(c), (l) => ({ ...(extra ?? {}), journal: avecLeJournal(l, { le, ...(c.moi ? { par: c.moi } : {}), ...e }) }));
}

export const closLeDossier = (d: Dossier, raison: RaisonDeCloture, c: Contexte, mot?: string): void =>
  ecrisLeDossier(d, ctx(c), (l) => patchDeCloture(l, raison, maintenant(), c.moi, mot));

/** SUPPRIMER (2 décembre 2026) : la ligne s'efface, ou se marque quand sa
    consultation ou sa visio la ferait renaître. Rend ce qui a été fait. */
export function supprimeLeDossier(d: Dossier, c: Contexte): 'effacee' | 'marquee' {
  const ligne = demandesStore.get().find((x) => x.id === d.id);
  if (seSupprimeEnMarquant(d.id, ligne)) {
    ecrisLeDossier(d, ctx(c), (l) => patchDeSuppression(l, maintenant(), c.moi));
    return 'marquee';
  }
  demandesStore.set((prev) => prev.filter((x) => x.id !== d.id));
  return 'effacee';
}

export const rouvreLeDossier = (d: Dossier, c: Contexte): void =>
  ecrisLeDossier(d, ctx(c), (l) => patchDeReouverture(l, maintenant(), c.moi));

/** LE RENDEZ-VOUS SUIT LA FICHE (comme « En faire une cliente ») : posé par le site sans fiche, il s'y rattache. */
const leRdvSuit = (ligne: Pick<Demande, 'apptId'>, fiche: Pick<Client, 'id' | 'name'>) => {
  if (!ligne.apptId) return;
  appointmentsStore.set((prev) => prev.map((a) => (a.id === ligne.apptId && !a.clientId ? { ...a, clientId: fiche.id, clientName: a.clientName || fiche.name } : a)));
};

/** « C'est elle » : le dossier va à cette fiche. Jamais de fusion. */
export function cEstElle(d: Dossier, fiche: Pick<Client, 'id' | 'name'>, c: Contexte): void {
  ecrisLeDossier(d, ctx(c), (l) => { leRdvSuit(l, fiche); return patchDeRattachement(l, fiche, maintenant(), c.moi); });
}

/** « Nouvelle fiche » : une fiche Prospect naît pour elle (la même que le Trône
    ouvre pour une consultation, ou celle d'« En faire une cliente »). */
export function nouvelleFiche(d: Dossier, c: Contexte): Client | undefined {
  let fiche: Client | undefined;
  ecrisLeDossier(d, ctx(c), (l) => {
    const persona = ensureInitiePersona();
    if (d.liens.consultationId && l.neeAuTrone?.de === 'consultation') {
      const o = consultationsQueueStore.get().find((x) => x.id === d.liens.consultationId);
      const n = numeroWa(o?.client.phone ?? l.telephone);
      fiche = {
        id: `prospect-${d.liens.consultationId}`, branchId: l.branchId || c.branchId, name: (o?.client.name ?? d.nom).trim() || d.nom,
        phone: n ? `+${n}` : '', city: o?.client.city ?? '', persona, since: (l.createdAt || maintenant()).slice(0, 10),
        segments: ['Prospect'], priceCoef: 1, loyaltyPoints: 0, source: 'site',
      };
    } else {
      fiche = ficheDepuisLaDemande(l, persona);
    }
    const f = fiche;
    clientsStore.set((prev) => (prev.some((x) => x.id === f.id) ? prev : [...prev, f]));
    leRdvSuit(l, f);
    return patchDeRattachement(l, f, maintenant(), c.moi, true);
  });
  return fiche;
}
