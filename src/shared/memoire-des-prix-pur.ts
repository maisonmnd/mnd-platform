/* ══ LA MÉMOIRE DES PRIX — 25 décembre 2026 (mission « Opale, pilotage
   autonome des encaissements », phase G ; choix O06 de la maquette, première
   option : TROIS PORTÉES proposées à chaque arbitrage).

   Ce que la Maison garde quand la direction tranche un prix au bureau
   d'Opale : LE PRIX, QUI l'a dit, QUAND, POURQUOI, et jusqu'où il porte :
   · « rendez-vous » (le défaut) : cette venue seulement. Le Carnet reçoit le
     prix figé (`priceXof`), rien d'autre ne bouge.
   · « cliente » : un accord durable avec cette tête, pour cette prestation.
     Il s'écrit aussi sur sa fiche (`Client.prixFixes`), là où le tarif de
     toujours le lit (`personalPriceXof`, Opale au téléphone, Ma Couronne) ;
     ici on garde la raison et la date, que la fiche n'a jamais sues.
   · « catalogue » : la Maison tranche pour toutes. Le Catalogue reçoit le
     prix (une prestation à prix fixe seulement : un comptage aux locks ou une
     grille par longueur se corrige au Catalogue, pas d'un mot au bureau).

   CE N'EST PAS UN SECOND TARIF. Aucun prix ne se CALCULE ici : le moteur
   reste `personalPriceXof`, qui lit la fiche et le Catalogue. Cette mémoire
   dit d'où vient ce que la fiche et le Catalogue portent, et le bureau la
   montre à l'arbitrage suivant (« la dernière fois, 40 000 F, parce que… »),
   pour que la même question ne revienne pas sans sa réponse.

   Une décision par clé (ce rendez-vous ; cette cliente et cette prestation ;
   cette prestation) : la plus récente remplace, l'ancienne reste dite dans
   `avant`. Les décisions d'un rendez-vous s'oublient avec l'horizon du
   bureau ; les deux autres portées restent. Aucun nom de cliente : des
   identifiants, comme partout au bureau. Lu par le serveur : jamais (il ne
   touche pas aux prix). */

export const VERSION_DE_LA_MEMOIRE_DES_PRIX = '2026-12-25-a';
export const CLE_DE_LA_MEMOIRE_DES_PRIX = 'mnd_memoire_des_prix';

export type PorteeDuPrix = 'rendez-vous' | 'cliente' | 'catalogue';

export const PORTEES: readonly { k: PorteeDuPrix; nom: string; dit: string }[] = [
  { k: 'rendez-vous', nom: 'Ce rendez-vous', dit: 'Cette venue seulement ; la prochaine repart du tarif.' },
  { k: 'cliente', nom: 'Cette cliente', dit: 'Un prix convenu avec elle, écrit sur sa fiche pour cette prestation.' },
  { k: 'catalogue', nom: 'Le catalogue', dit: 'Le prix de cette prestation change pour toutes (prix fixe seulement).' },
];

export type DecisionDePrix = {
  /** `prix:<portée>:<clé>` : une par clé, la plus récente remplace. */
  id: string;
  portee: PorteeDuPrix;
  branchId: string;
  prixXof: number;
  /** Le mot de la direction. Jamais vide : une décision sans raison ne se garde pas. */
  raison: string;
  par: string;
  /** ISO. */
  le: string;
  rdvId?: string;
  clientId?: string;
  serviceId?: string;
  /** Le prix que le bureau lisait avant qu'elle ne tranche. */
  avantXof?: number;
  /** La décision qu'elle remplace sur la même clé, en clair. */
  avant?: { prixXof: number; par: string; le: string; raison: string };
};

export type MemoireDesPrix = { version: 1; decisions: DecisionDePrix[] };
export const MEMOIRE_DES_PRIX_VIDE: MemoireDesPrix = { version: 1, decisions: [] };

/** L'horizon des décisions d'un rendez-vous : celui du bureau. */
export const HORIZON_DES_DECISIONS_DE_RENDEZ_VOUS_JOURS = 120;

/** Ce que la direction dit au bureau. */
export type PrixDit = {
  portee: PorteeDuPrix;
  prixXof: number;
  raison: string;
  rdvId: string;
  clientId?: string;
  /** Les prestations du rendez-vous : une seule pour « cliente » et « catalogue ». */
  serviceIds: readonly string[];
  avantXof?: number;
};

export const cleDeLaDecision = (d: Pick<DecisionDePrix, 'portee' | 'rdvId' | 'clientId' | 'serviceId'>): string => {
  if (d.portee === 'rendez-vous') return `prix:rendez-vous:${d.rdvId ?? ''}`;
  if (d.portee === 'cliente') return `prix:cliente:${d.clientId ?? ''}:${d.serviceId ?? ''}`;
  return `prix:catalogue:${d.serviceId ?? ''}`;
};

/** Un prix dit est-il recevable, et pourquoi pas ? `null` quand il l'est. */
export function refusDuPrixDit(p: PrixDit, o: { prixFixe?: boolean } = {}): string | null {
  if (!Number.isFinite(p.prixXof) || p.prixXof < 0 || Math.round(p.prixXof) !== p.prixXof) return 'Un prix en francs entiers, zéro ou plus.';
  if (!p.raison.trim()) return 'Dire pourquoi : la raison se garde avec le prix.';
  if (p.portee === 'rendez-vous') return p.rdvId ? null : 'Sans rendez-vous, rien à figer.';
  if (p.serviceIds.length !== 1) return p.serviceIds.length === 0
    ? 'Ce rendez-vous ne porte aucune prestation : le prix ne vaut que pour cette venue.'
    : 'Plusieurs prestations : un prix convenu se pose prestation par prestation, sur sa fiche ou au Catalogue. Ici, cette venue seulement.';
  if (p.portee === 'cliente') return p.clientId ? null : 'Sans fiche, pas de prix convenu : cette venue seulement.';
  return o.prixFixe === false ? 'Cette prestation se compte (aux locks, à la longueur) : son prix se corrige au Catalogue. Ici, cette venue seulement.' : null;
}

/** La décision à garder, telle que la mémoire la rangera. */
export function decisionDuPrixDit(p: PrixDit, o: { branchId: string; par: string; le: string }): DecisionDePrix {
  const serviceId = p.serviceIds.length === 1 ? p.serviceIds[0] : undefined;
  const base = {
    portee: p.portee, branchId: o.branchId, prixXof: p.prixXof, raison: p.raison.trim(), par: o.par, le: o.le,
    rdvId: p.rdvId, ...(p.clientId ? { clientId: p.clientId } : {}), ...(serviceId ? { serviceId } : {}), ...(typeof p.avantXof === 'number' ? { avantXof: p.avantXof } : {}),
  };
  return { id: cleDeLaDecision(base), ...base };
}

/** Garder : une décision par clé, la précédente dite dans `avant`. Idempotent sur une décision identique. */
export function gardeLaDecision(m: MemoireDesPrix, d: DecisionDePrix): MemoireDesPrix {
  const ancienne = m.decisions.find((x) => x.id === d.id);
  if (ancienne && ancienne.prixXof === d.prixXof && ancienne.raison === d.raison && ancienne.par === d.par && ancienne.le === d.le) return m;
  const neuve: DecisionDePrix = ancienne && !(ancienne.prixXof === d.prixXof && ancienne.raison === d.raison)
    ? { ...d, avant: { prixXof: ancienne.prixXof, par: ancienne.par, le: ancienne.le, raison: ancienne.raison } }
    : ancienne ? { ...d, ...(ancienne.avant ? { avant: ancienne.avant } : {}) } : d;
  return { version: 1, decisions: [...m.decisions.filter((x) => x.id !== d.id), neuve] };
}

/** Le ménage : les décisions d'un rendez-vous au-delà de l'horizon s'oublient ; les autres portées restent. */
export function memoireAGarder(m: MemoireDesPrix, maintenantMs: number, horizonJours = HORIZON_DES_DECISIONS_DE_RENDEZ_VOUS_JOURS): MemoireDesPrix {
  const limite = maintenantMs - horizonJours * 86_400_000;
  const decisions = m.decisions.filter((d) => d.portee !== 'rendez-vous' || !(Date.parse(d.le) < limite));
  return decisions.length === m.decisions.length ? m : { version: 1, decisions };
}

/** Ce que la mémoire sait d'une cliente, du plus récent au plus ancien : ses accords, et les venues tranchées. */
export const decisionsDeLaCliente = (m: MemoireDesPrix, clientId: string): DecisionDePrix[] =>
  m.decisions.filter((d) => d.clientId === clientId).sort((a, b) => (a.le < b.le ? 1 : a.le > b.le ? -1 : 0));

/** L'accord durable d'une cliente pour une prestation (la raison derrière `prixFixes`). */
export const accordDeLaCliente = (m: MemoireDesPrix, clientId: string, serviceId: string): DecisionDePrix | undefined =>
  m.decisions.find((d) => d.portee === 'cliente' && d.clientId === clientId && d.serviceId === serviceId);

/** Ce que la Maison a tranché pour une prestation. */
export const regleDuCatalogue = (m: MemoireDesPrix, serviceId: string): DecisionDePrix | undefined =>
  m.decisions.find((d) => d.portee === 'catalogue' && d.serviceId === serviceId);

/** La décision prise pour un rendez-vous, quelle que soit sa portée. */
export const decisionDuRendezVous = (m: MemoireDesPrix, rdvId: string): DecisionDePrix | undefined =>
  m.decisions.filter((d) => d.rdvId === rdvId).sort((a, b) => (a.le < b.le ? 1 : -1))[0];

const F = (xof: number): string => `${Math.round(xof).toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0')}\u00a0F`;
const jourDit = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso.slice(0, 10) : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
};

/** Une décision, en une ligne pour la carte du bureau et la fiche : « 40 000 F pour cette cliente · Yéman, 3 déc. 2026 · locks très fines ». */
export function decisionDite(d: DecisionDePrix, nomDeLaPrestation?: string): string {
  const portee = d.portee === 'rendez-vous' ? 'pour cette venue' : d.portee === 'cliente' ? 'pour cette cliente' : 'au catalogue';
  const quoi = nomDeLaPrestation ? ` (${nomDeLaPrestation})` : '';
  const avant = typeof d.avantXof === 'number' && d.avantXof !== d.prixXof ? `, le bureau lisait ${F(d.avantXof)}` : '';
  return `${F(d.prixXof)} ${portee}${quoi} · ${d.par}, ${jourDit(d.le)}${avant} · ${d.raison}`;
}

/** Les lignes de mémoire à montrer sur un dossier : l'accord de la cliente pour ces prestations, puis ses dernières venues tranchées (trois au plus). */
export function memoireDuDossier(m: MemoireDesPrix, o: { clientId?: string; serviceIds?: readonly string[]; rdvId?: string }, nomDe?: (serviceId: string) => string | undefined): string[] {
  const lignes: string[] = [];
  const vues = new Set<string>();
  const pousse = (d: DecisionDePrix | undefined) => {
    if (!d || vues.has(d.id)) return;
    vues.add(d.id);
    lignes.push(decisionDite(d, d.serviceId ? nomDe?.(d.serviceId) : undefined));
  };
  if (o.rdvId) pousse(decisionDuRendezVous(m, o.rdvId));
  for (const s of o.serviceIds ?? []) {
    if (o.clientId) pousse(accordDeLaCliente(m, o.clientId, s));
    pousse(regleDuCatalogue(m, s));
  }
  if (o.clientId) for (const d of decisionsDeLaCliente(m, o.clientId)) { if (lignes.length >= 3) break; pousse(d); }
  return lignes.slice(0, 3);
}
