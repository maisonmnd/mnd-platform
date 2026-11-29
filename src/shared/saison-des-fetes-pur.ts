/* ══ LA SAISON DES FÊTES — 29 novembre 2026 ═════════════════════════════
   « Tous les lundis du mois de décembre seront ouverts exceptionnellement.
   Poser ce système comme mode de fonctionnement dans le Trône, et la reprise
   des vacances. Créer ce système exclusivement pour MND et ouvrir le
   calendrier pour ces dates-là » (Yéman). Ses choix, au sélecteur le même
   jour : les lundis de décembre de 08h00 à 20h30 ; « nos reprises seront
   tout le temps le 6 janvier ».

   UN MODE QUI REVIENT CHAQUE ANNÉE, PAS UNE RÈGLE DE PLUS DANS LES MOTEURS.
   Le mode POSE des journées de la Maison dans `mnd_horaires_exceptions`, la
   liste que la réservation du site, Ma Couronne, WhatsApp, Perle, Opale, la
   paie et le Trône lisent déjà :
     · chaque lundi de décembre, « Ouvert » (`closed: false`) à ses heures ;
       `ouvertureDuJour` (agenda-pur) ouvre désormais un jour que la semaine
       ferme quand la Maison le pose « Ouvert » ;
     · du 1er au 5 janvier, « Fermé », reprise le 6.
   Les journées sont posées dès le 1er novembre, pour la saison qui vient. On
   les voit et on les corrige dans Paramètres, comme les autres.

   CE QUE LA MAIN A POSÉ, LE MODE N'Y TOUCHE PAS. Une date qui porte déjà une
   journée de la Maison ne reçoit rien (la fermeture de janvier 2027, posée
   le 6 novembre, reste la sienne). Les journées du mode portent un
   identifiant à elles (`hx-fetes-<date>`) : ce sont les seules qu'il
   réaligne (les heures d'un lundi encore ouvert) ou qu'il retire (son
   interrupteur coupé). Un lundi passé « Fermé » à la main n'est jamais
   rouvert. Les jours passés ne bougent plus.

   Pur : ni magasin, ni horloge. `scripts/verifie-la-saison-des-fetes.mjs`
   l'éprouve. */

export type SaisonDesFetes = {
  /** Le mode entier. */
  actif: boolean;
  lundisDeDecembre: { actif: boolean; open: string; close: string };
  /** La fermeture, en jours de janvier : du `du` au `au` inclus. */
  fermeture: { actif: boolean; du: number; au: number };
};

export const SAISON_PAR_DEFAUT: SaisonDesFetes = {
  actif: true,
  lundisDeDecembre: { actif: true, open: '08h00', close: '20h30' },
  fermeture: { actif: true, du: 1, au: 5 },
};

export const NOTE_DES_LUNDIS = 'Ouverture exceptionnelle de décembre';
export const NOTE_DE_LA_FERMETURE = 'Fermeture annuelle';
export const PREFIXE_DU_MODE = 'hx-fetes-';

/** Une journée de la Maison, la forme de `HoraireException` (settings). */
export type JourneeDeLaMaison = { id: string; date: string; staffId?: string; open?: string; close?: string; closed?: boolean; note?: string };

const HEURE = /^([01]?\d|2[0-3])h([0-5]\d)?$/;
const jourValide = (n: unknown, defaut: number): number => {
  const v = Math.round(Number(n));
  return Number.isFinite(v) && v >= 1 && v <= 31 ? v : defaut;
};

/** Le mode tel qu'on peut s'y fier : ce qui manque ou ne se lit pas retombe
    sur le défaut, une fermeture à l'envers se remet dans l'ordre. */
export function saisonLue(brut: unknown): SaisonDesFetes {
  const o = (brut && typeof brut === 'object' ? brut : {}) as Partial<SaisonDesFetes>;
  const l = (o.lundisDeDecembre && typeof o.lundisDeDecembre === 'object' ? o.lundisDeDecembre : {}) as Partial<SaisonDesFetes['lundisDeDecembre']>;
  const f = (o.fermeture && typeof o.fermeture === 'object' ? o.fermeture : {}) as Partial<SaisonDesFetes['fermeture']>;
  const d = SAISON_PAR_DEFAUT;
  const open = typeof l.open === 'string' && HEURE.test(l.open.trim()) ? l.open.trim() : d.lundisDeDecembre.open;
  const close = typeof l.close === 'string' && HEURE.test(l.close.trim()) ? l.close.trim() : d.lundisDeDecembre.close;
  const du = jourValide(f.du, d.fermeture.du);
  const au = jourValide(f.au, d.fermeture.au);
  return {
    actif: o.actif !== false,
    lundisDeDecembre: { actif: l.actif !== false, open, close },
    fermeture: { actif: f.actif !== false, du: Math.min(du, au), au: Math.max(du, au) },
  };
}

const deux = (n: number) => String(n).padStart(2, '0');
const dateDe = (a: number, m: number, j: number) => `${a}-${deux(m)}-${deux(j)}`;

/** La saison dont c'est le moment : de novembre à décembre de l'année A,
    celle de A (ses lundis, puis janvier A+1) ; en janvier, celle de A-1 (ses
    derniers jours fermés) ; le reste de l'année, aucune. */
export function anneeDeLaSaison(aujourdhui: string): number | null {
  const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(aujourdhui ?? '');
  if (!m) return null;
  const a = Number(m[1]); const mois = Number(m[2]);
  if (mois >= 11) return a;
  if (mois === 1) return a - 1;
  return null;
}

/** Les journées du mode pour la saison de l'année A : les lundis de décembre
    A, puis la fermeture de janvier A+1. */
export function journeesDeLaSaison(annee: number, mode: SaisonDesFetes): JourneeDeLaMaison[] {
  if (!mode.actif) return [];
  const out: JourneeDeLaMaison[] = [];
  if (mode.lundisDeDecembre.actif) {
    for (let j = 1; j <= 31; j += 1) {
      if (new Date(Date.UTC(annee, 11, j)).getUTCDay() !== 1) continue;
      const date = dateDe(annee, 12, j);
      out.push({ id: `${PREFIXE_DU_MODE}${date}`, date, closed: false, open: mode.lundisDeDecembre.open, close: mode.lundisDeDecembre.close, note: NOTE_DES_LUNDIS });
    }
  }
  if (mode.fermeture.actif) {
    for (let j = mode.fermeture.du; j <= mode.fermeture.au; j += 1) {
      const date = dateDe(annee + 1, 1, j);
      out.push({ id: `${PREFIXE_DU_MODE}${date}`, date, closed: true, open: '', close: '', note: NOTE_DE_LA_FERMETURE });
    }
  }
  return out;
}

/** La reprise : le lendemain du dernier jour fermé (« le 6 janvier »). */
export const repriseDeLaSaison = (mode: SaisonDesFetes): number => mode.fermeture.au + 1;

export type AlignementDeLaSaison = {
  ajouter: JourneeDeLaMaison[];
  /** Identifiants des journées du mode à retirer (son interrupteur coupé). */
  retirer: string[];
  /** Journées du mode dont les heures suivent le mode. */
  modifier: { id: string; open: string; close: string }[];
};

/** CE QU'IL FAUT ÉCRIRE pour que la liste porte la saison qui vient.
    Idempotent : une liste déjà alignée rend trois listes vides. */
export function alignementDeLaSaison(o: {
  aujourdhui: string;
  mode: SaisonDesFetes;
  exceptions: readonly JourneeDeLaMaison[];
}): AlignementDeLaSaison {
  const vide: AlignementDeLaSaison = { ajouter: [], retirer: [], modifier: [] };
  const annee = anneeDeLaSaison(o.aujourdhui);
  if (annee === null) return vide;
  /* La saison entière, de décembre à fin janvier : une journée du mode qui
     y tombe et que le mode ne veut plus (son interrupteur coupé, une
     fermeture raccourcie) se retire. */
  const dansLaSaison = (date: string) => date >= `${annee}-12-01` && date <= `${annee + 1}-01-31`;
  const voulues = new Map(journeesDeLaSaison(annee, o.mode).map((j) => [j.date, j]));
  const aVenir = (date: string) => date >= o.aujourdhui;
  const liste = Array.isArray(o.exceptions) ? o.exceptions.filter((x) => x && typeof x.date === 'string') : [];
  const deLaMaison = new Map<string, JourneeDeLaMaison>();
  for (const x of liste) if (!x.staffId && !deLaMaison.has(x.date)) deLaMaison.set(x.date, x);

  const ajouter = [...voulues.values()].filter((j) => aVenir(j.date) && !deLaMaison.has(j.date));
  const retirer = liste
    .filter((x) => String(x.id ?? '').startsWith(PREFIXE_DU_MODE) && !x.staffId && aVenir(x.date) && dansLaSaison(x.date) && !voulues.has(x.date))
    /* Un lundi passé « Fermé » à la main reste fermé, même mode coupé. */
    .filter((x) => !(x.closed === true && new Date(`${x.date}T12:00:00Z`).getUTCMonth() === 11))
    .map((x) => x.id);
  const modifier = liste
    .filter((x) => String(x.id ?? '').startsWith(PREFIXE_DU_MODE) && !x.staffId && aVenir(x.date) && x.closed === false)
    .map((x) => ({ x, v: voulues.get(x.date) }))
    .filter(({ x, v }) => !!v && v.closed === false && (x.open !== v.open || x.close !== v.close))
    .map(({ x, v }) => ({ id: x.id, open: v!.open!, close: v!.close! }));
  return { ajouter, retirer, modifier };
}
