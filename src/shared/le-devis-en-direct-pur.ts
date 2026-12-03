import type { Appointment } from './agenda';
import type { Invoice } from './finance';

/* ══ LE DEVIS EN DIRECT, SON MODULE — la règle pure · 3 décembre 2026 ═════
   La file du jour du module (clients/LeDevisEnDirect.tsx) : chaque devis à
   son étape, lue sur son lien (`lienDuDevis`), et ceux qu'un maître sans les
   prix a composés pour l'accueil (`devisARelire`, choix D3). Un devis sans
   réponse depuis une heure passe en tête, en attente : on la relance à la
   main (choix D5, rien ne part tout seul). Éprouvée par
   `scripts/verifie-le-devis-en-direct-module.mjs`. */

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** « 14 h 05 » : l'heure d'un instant, à l'horloge du poste. */
export const heureDite = (iso?: string): string => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${String(d.getHours()).padStart(2, '0')} h ${String(d.getMinutes()).padStart(2, '0')}`;
};
/** « 9 déc. », « 1er janv. ». */
export const jourCourt = (iso: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${Number(m[3]) === 1 ? '1er' : Number(m[3])} ${MOIS[Number(m[2]) - 1]}` : iso;
};
/** L'heure posée sur un rendez-vous : « 14 h 30 ». */
export const heureDuRdv = (t?: string): string => (/^\d{1,2}:\d{2}$/.test(t ?? '') ? (t as string).padStart(5, '0').replace(':', ' h ') : '');
/** L'heure d'une consultation posée à l'instant : maintenant, aux cinq minutes
    d'avant. Posée à son heure, elle n'envoie aucune confirmation (elle est au
    fauteuil) — et `sansConfirmation` le redit. */
export const heureDeMaintenant = (d = new Date()): string =>
  `${String(d.getHours()).padStart(2, '0')}:${String(Math.floor(d.getMinutes() / 5) * 5).padStart(2, '0')}`;

/** Un devis sans réponse se voit au bout d'une heure (D5). */
export const SANS_REPONSE_MS = 60 * 60 * 1000;
/** La file garde les devis encore ouverts quatorze jours. */
export const GARDE_MS = 14 * 24 * 60 * 60 * 1000;

export const ETAPES_DU_DEVIS = ['Composé', 'Envoyé', 'Ouvert', 'Choisi', 'Accepté', 'Place', 'Acompte'] as const;

/** Le plus petit prix proposé (« dès … ») ; 0 sans modèle. */
export const plusPetitPrix = (modeles: readonly { xof: number }[]): number => (modeles.length ? Math.min(...modeles.map((m) => m.xof)) : 0);

export type TonDeLaLigne = '' | 'ok' | 'attente';

export type LigneDeLaFile = {
  apptId: string;
  nom: string;
  rdv: string;
  /** L'étape atteinte, de 0 (composé) à 6 (acompte). */
  etape: number;
  dit: string;
  ton: TonDeLaLigne;
  /** Le prix du modèle qu'elle a choisi, sinon le plus petit proposé. */
  montantXof: number;
  /** Le dernier geste, pour l'ordre de la file. */
  depuis: number;
};

/** L'ÉTAPE D'UN DEVIS PARTI, lue sur son lien. */
export function etapeDuDevis(p: Pick<Invoice, 'lienDuDevis'>, maintenant = Date.now()): { etape: number; dit: string; ton: TonDeLaLigne } {
  const l = p.lienDuDevis;
  if (!l) return { etape: 0, dit: 'Composé', ton: '' };
  if (l.paiement) return { etape: 6, dit: l.paiement.moyen === 'accueil' ? 'Place confirmée · réglera à l’accueil' : 'Place confirmée · acompte réglé', ton: 'ok' };
  if (l.place) return { etape: 5, dit: 'Place choisie · acompte attendu', ton: 'attente' };
  if (l.accepteLe) return { etape: 4, dit: 'Accepté · choisit sa place', ton: 'attente' };
  if (l.valideLe) return { etape: 3, dit: 'Choix validés · relit son devis', ton: '' };
  if (l.ouvertLe) return { etape: 2, dit: 'Ouvert sur son téléphone', ton: '' };
  const envoye = Date.parse(l.envoyeLe ?? l.creeLe ?? '');
  if (Number.isFinite(envoye) && maintenant - envoye >= SANS_REPONSE_MS) {
    return { etape: 1, dit: `Sans réponse depuis ${heureDite(l.envoyeLe ?? l.creeLe)} · à relancer`, ton: 'attente' };
  }
  return { etape: 1, dit: 'Envoyé · attend qu’elle l’ouvre', ton: '' };
}

const leRdvDit = (a: Pick<Appointment, 'date' | 'time'>, aujourdhui: string): string =>
  `${a.date === aujourdhui ? 'Aujourd’hui' : jourCourt(a.date)}${heureDuRdv(a.time) ? ` · ${heureDuRdv(a.time)}` : ''}`;

/** LA FILE : les devis partis encore ouverts (ou d'aujourd'hui) de la maison,
    puis ceux qui attendent l'accueil. Ce qui attend une main (à relire, à
    relancer) passe en tête ; puis le plus récent. */
export function laFileDuJour(o: {
  pieces: readonly Pick<Invoice, 'kind' | 'lienDuDevis' | 'apptId' | 'branchId' | 'date' | 'clientId' | 'clientName' | 'devisDuFauteuil' | 'choixDeLaCliente'>[];
  rdvs: readonly Pick<Appointment, 'id' | 'branchId' | 'clientId' | 'clientName' | 'date' | 'time' | 'status' | 'devisARelire'>[];
  branchId: string;
  aujourdhui: string;
  maintenant?: number;
  nomDe: (clientId: string, repli?: string) => string;
}): LigneDeLaFile[] {
  const maintenant = o.maintenant ?? Date.now();
  const rdvDe = new Map(o.rdvs.map((a) => [a.id, a]));
  const lignes: LigneDeLaFile[] = [];
  for (const p of o.pieces) {
    if (p.kind !== 'devis' || !p.lienDuDevis || !p.apptId) continue;
    if (p.branchId && p.branchId !== o.branchId) continue;
    const e = etapeDuDevis(p, maintenant);
    const l = p.lienDuDevis;
    const cree = Date.parse(l.creeLe ?? '') || 0;
    const duJour = (p.date ?? '') === o.aujourdhui;
    /* Hors du jour : fini (acompte ou accueil), ou trop ancien, il quitte la file. */
    if (!duJour && (e.etape === 6 || maintenant - cree > GARDE_MS)) continue;
    const a = rdvDe.get(p.apptId);
    const offre = p.devisDuFauteuil;
    const choisi = offre?.modeles.find((m) => m.id === p.choixDeLaCliente?.modele);
    lignes.push({
      apptId: p.apptId,
      nom: o.nomDe(p.clientId ?? '', p.clientName),
      rdv: a ? leRdvDit(a, o.aujourdhui) : '',
      ...e,
      montantXof: choisi ? choisi.xof : plusPetitPrix(offre?.modeles ?? []),
      depuis: Math.max(cree, ...[l.ouvertLe, l.valideLe, l.accepteLe, l.placeLe, l.paiement?.le].map((x) => Date.parse(x ?? '') || 0)),
    });
  }
  for (const a of o.rdvs) {
    if (!a.devisARelire || a.branchId !== o.branchId || a.status === 'annulé') continue;
    if (lignes.some((l) => l.apptId === a.id)) continue;
    lignes.push({
      apptId: a.id,
      nom: o.nomDe(a.clientId, a.clientName),
      rdv: leRdvDit(a, o.aujourdhui),
      etape: 0,
      dit: `À relire par l’accueil · composé à ${heureDite(a.devisARelire.le)}`,
      ton: 'attente',
      montantXof: plusPetitPrix(a.devisARelire.offre.modeles),
      depuis: Date.parse(a.devisARelire.le) || 0,
    });
  }
  const attendUneMain = (l: LigneDeLaFile) => (l.ton === 'attente' && l.etape <= 1 ? 0 : 1);
  return lignes.sort((x, y) => attendUneMain(x) - attendUneMain(y) || y.depuis - x.depuis);
}
