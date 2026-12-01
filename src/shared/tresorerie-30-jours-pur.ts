/* ══ LA TRÉSORERIE DES 30 PROCHAINS JOURS — 1er décembre 2026 ═════════════
   Audit du Trône, point B8, validé par Yéman : « une courbe jour par jour qui
   annonce le point bas : le 5, il manque X sur MTN pour la paie ».

   La prévision du mois ne connaissait que l'argent qui ENTRE
   (`prevision-du-mois-pur`). Or chaque sortie datée existe déjà au Trône : la
   paie du 5, les charges de chaque mois et leur jour, les échéances des
   emprunts, les versements promis aux prestataires des Engagements. Ce
   module les met bout à bout, jour après jour, à partir de la position de la
   Maison (`position-de-la-maison-pur`), poche par poche.

   LES ENTRÉES (prudentes : on ne compte que ce qui est POSÉ) :
     · les rendez-vous posés, pour ce qu'ils doivent encore, comptés au taux
       des venues honorées des douze derniers mois : LA MÊME RÈGLE que la
       prévision du mois (`TAUX_D_HONNEUR_PAR_DEFAUT` sous dix venues ; le banc
       compare les deux taux) ;
     · les échéances des abonnements, à leur jour.
     Ni les reprises attendues par la Cadence, ni les créances : on ne sait
     pas quand elles tombent. L'écran le dit.
     OÙ ARRIVE L'ARGENT D'UNE CLIENTE ? On ne le sait pas d'avance : il se
     répartit entre les poches comme les encaissements des 90 derniers jours
     (`repartitionDesEncaissements`). Sans historique, il ne va qu'au total.

   LES SORTIES :
     · la paie (les bulletins pas encore versés des runs, au jour de paie :
       le 5, samedi 4 ou mardi 6 — `calendrierDeLaPaie`) : par MTN pour qui a
       un numéro MTN, à la main pour les autres, les pourboires en espèces ;
       une prestataire à SA date (le 10 par défaut, Les paiements). Un mois
       sans bulletins encore se dit ESTIMÉ sur le dernier run. Les retenues de
       prêt n'en sortent pas : le bulletin les a déjà retirées du net ;
     · les charges du mois (Engagements du mois, à leur jour et sur leur
       caisse ; les anciennes dépenses récurrentes, à leur jour) ;
     · les échéances des emprunts, sur la caisse qui a reçu le prêt ;
     · les versements promis aux prestataires des Engagements (`prevuLe`),
       convertis en francs pour un dossier en devise ;
     · les dépenses qui attendent un oui, et les avances à rendre à l'équipe :
       aujourd'hui, car elles sortiront dès qu'on les accepte.
     Une sortie déjà échue et pas faite tombe aujourd'hui, « en retard ».
     Une sortie d'une caisse HORS DU TOTAL (en devise, hors bilan, ancienne,
     discrète fermée) s'écarte : son argent n'est pas dans le départ non plus
     (`horsDuTotal`), et l'écran la nomme.

   LE POINT BAS et LE MANQUE : la poche qui passe sous zéro le jour d'une
   sortie dit « Le 5 décembre, il manque X sur MTN pour la paie » ; sinon,
   « Rien ne manque sur 30 jours », et le point bas de la courbe.

   Pur : aucun magasin, aucune base, aucune horloge lue en douce. Le banc
   `scripts/verifie-la-tresorerie-des-30-jours.mjs` le prouve. */

import { TAUX_D_HONNEUR_PAR_DEFAUT } from './prevision-du-mois-pur';
import { calendrierDeLaPaie, duMois, pourboiresEnEspecesXof } from './paie-du-5-pur';
import { cleDeLigne, dateDePaie, jourLu, type JourDePaie } from './les-paiements-pur';
import { dateDuMois } from './engagements-du-mois-pur';
import { ECRANS, POCHES, SUR_LA_POCHE, zeroParPoche, type EcranSource, type Poche } from './position-de-la-maison-pur';

export const JOURS_DE_LA_TRESORERIE = 30;
/** Les encaissements qui disent où arrive l'argent d'une cliente. */
export const JOURS_DE_LA_REPARTITION = 90;

/* ── LES JOURS ────────────────────────────────────────────────────────── */
export const jourPlus = (iso: string, n: number): string => {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const moisDe = (iso: string): string => iso.slice(0, 7);
const moisPlus = (mk: string, n: number): string => {
  const [a, m] = mk.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1, 12));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};
const MOIS_LONGS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
/** « samedi 5 décembre », « mardi 1er décembre ». */
export const jourDit = (iso: string, avecLeJour = true): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const j = Number(m[3]);
  const sem = JOURS[new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00Z`).getUTCDay()];
  return `${avecLeJour ? `${sem} ` : ''}${j === 1 ? '1er' : j} ${MOIS_LONGS[Number(m[2]) - 1]}`;
};
const entier = (n: unknown): number => {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? v : 0;
};

/* ── UN MOUVEMENT ─────────────────────────────────────────────────────── */
export type GenreDeMouvement = 'rdv' | 'abonnement' | 'paie' | 'pourboires' | 'charge' | 'echeance' | 'engagement' | 'a-valider' | 'avance';

export type Mouvement = {
  cle: string;
  jour: string;
  sens: 'entree' | 'sortie';
  /** Toujours positif ; le sens porte le signe. */
  xof: number;
  /** La poche qu'il touche ; `null` : on ne sait pas (au total seulement, ou réparti). */
  poche: Poche | null;
  /** Une entrée sans poche se répartit ainsi (parts de 0 à 1) ; absent : au total seulement. */
  repartition?: Partial<Record<Poche, number>>;
  genre: GenreDeMouvement;
  libelle: string;
  /** Ce qu'il paie, dans la phrase du manque : « pour la paie ». */
  pour: string;
  /** Le détail, en clair (le taux, le rang, l'estimation). */
  dit?: string;
  source: EcranSource;
  estime?: boolean;
  enRetard?: boolean;
  /** La caisse nommée d'où sort l'argent, quand l'écriture la nomme. */
  caisse?: string;
};

/** UNE SORTIE D'UNE CAISSE HORS DU TOTAL NE PÈSE PAS SUR LA COURBE. Un tiroir
    en devise, hors bilan, ancien ou discret fermé n'est pas dans la position
    de départ : l'argent qui en sortira n'en sort pas non plus. Ces sorties
    s'écartent, et l'écran les nomme. */
export function horsDuTotal(mouvements: readonly Mouvement[], caisseComptee: (nom: string) => boolean): { gardes: Mouvement[]; ecartes: Mouvement[] } {
  const gardes: Mouvement[] = [];
  const ecartes: Mouvement[] = [];
  for (const m of mouvements) (m.caisse && !caisseComptee(m.caisse) ? ecartes : gardes).push(m);
  return { gardes, ecartes };
}

/* ── LES ENTRÉES ──────────────────────────────────────────────────────── */

/** LE TAUX D'HONNEUR, la règle de la prévision du mois : sous dix venues
    jugées, 90 % ; sinon les honorées sur les honorées et les annulées. */
export function tauxDHonneur(h: { honores: number; annules: number }): number {
  const total = h.honores + h.annules;
  return total < 10 ? TAUX_D_HONNEUR_PAR_DEFAUT : h.honores / total;
}

/** OÙ ARRIVE L'ARGENT D'UNE CLIENTE : la part de chaque poche dans les
    encaissements des 90 derniers jours. Vide : aucune part. */
export function repartitionDesEncaissements(l: readonly { poche: Poche | null; xof: number }[]): Partial<Record<Poche, number>> {
  const par = zeroParPoche();
  let total = 0;
  for (const x of l) {
    const v = Math.max(0, entier(x.xof));
    if (!x.poche || v <= 0) continue;
    par[x.poche] += v;
    total += v;
  }
  if (total <= 0) return {};
  const out: Partial<Record<Poche, number>> = {};
  for (const p of POCHES) if (par[p] > 0) out[p] = par[p] / total;
  return out;
}

const pct = (x: number): string => `${Math.round(x * 100)} %`;

/** LES RENDEZ-VOUS POSÉS, un mouvement par jour : ce qu'ils doivent encore,
    au taux d'honneur. */
export function entreesDesRendezVous(o: {
  rdvs: readonly { date: string; duXof: number }[];
  honneur: { honores: number; annules: number };
  du: string; au: string;
  repartition: Partial<Record<Poche, number>>;
}): Mouvement[] {
  const taux = tauxDHonneur(o.honneur);
  const peu = o.honneur.honores + o.honneur.annules < 10;
  const parJour = new Map<string, { n: number; du: number }>();
  for (const r of o.rdvs) {
    const v = entier(r.duXof);
    if (v <= 0 || r.date < o.du || r.date > o.au) continue;
    const c = parJour.get(r.date) ?? { n: 0, du: 0 };
    c.n += 1; c.du += v;
    parJour.set(r.date, c);
  }
  return [...parJour.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([jour, c]) => ({
    cle: `rdv:${jour}`, jour, sens: 'entree' as const, xof: Math.round(c.du * taux), poche: null,
    ...(Object.keys(o.repartition).length ? { repartition: o.repartition } : {}),
    genre: 'rdv' as const,
    libelle: `${c.n} rendez-vous posé${c.n > 1 ? 's' : ''}`,
    pour: 'les rendez-vous',
    dit: `ce qu’ils doivent encore, compté à ${pct(taux)}${peu ? ' (trop peu de venues pour mesurer : 90 % par défaut)' : ' (vos venues honorées des douze derniers mois)'}`,
    source: ECRANS.calendrier,
  }));
}

/** Une échéance d'abonnement, telle que le juge des abonnements la rend. */
export type EcheanceVue = { cle: string; dueIso: string; resteXof: number; statut: string; numero: number; total: number; formule: string };

/** LES ÉCHÉANCES DES ABONNEMENTS, à leur jour ; une en retard n'est pas
    comptée (c'est une créance : on ne sait pas quand elle rentre). */
export function entreesDesAbonnements(o: {
  echeances: readonly EcheanceVue[];
  du: string; au: string;
  repartition: Partial<Record<Poche, number>>;
}): Mouvement[] {
  return o.echeances
    .filter((e) => entier(e.resteXof) > 0 && (e.statut === 'a-venir' || e.statut === 'a-regler-aujourdhui') && e.dueIso <= o.au)
    .map((e) => {
      const jour = e.dueIso < o.du ? o.du : e.dueIso;
      return {
        cle: `abo:${e.cle}:${e.numero}`, jour, sens: 'entree' as const, xof: entier(e.resteXof), poche: null,
        ...(Object.keys(o.repartition).length ? { repartition: o.repartition } : {}),
        genre: 'abonnement' as const,
        libelle: `Abonnement ${e.formule}, échéance ${e.numero} sur ${e.total}`,
        pour: 'les abonnements',
        source: ECRANS.abonnements,
      };
    })
    .sort((a, b) => a.jour.localeCompare(b.jour));
}

/* ── LA PAIE ──────────────────────────────────────────────────────────── */

/** Une ligne de bulletin, telle que la trésorerie la lit (`PayrollLine`). */
export type LigneDePaieVue = {
  employeeId: string;
  prestataire?: boolean;
  result?: { net?: number };
  gains?: { pourboires?: number };
  payeLe?: string;
};
/** Un run de paie (`PayrollRun`). */
export type RunVu = { id: string; period: string; branchId?: string; lines: readonly LigneDePaieVue[] };

/** LES SORTIES DE LA PAIE dont le jour tombe entre `du` et `au`. `voieDe` :
    l'opérateur du numéro de paie de la fiche ; `jourDuPrestataire` : le jour
    réglé dans Les paiements (le 10 par défaut). `runs` : `null` quand ce poste
    ne lit pas la paie (le souverain seul la lit). */
export function sortiesDeLaPaie(o: {
  runs: readonly RunVu[] | null;
  branchId: string;
  voieDe: (employeeId: string) => string | undefined;
  jourDuPrestataire: (cle: string) => JourDePaie | undefined;
  du: string; au: string;
}): { mouvements: Mouvement[]; note?: string } {
  if (!o.runs) return { mouvements: [], note: 'La paie ne se lit que du poste du souverain : elle n’est pas dans cette courbe.' };
  const siens = o.runs.filter((r) => r && /^\d{4}-\d{2}$/.test(r.period) && (!r.branchId || r.branchId === o.branchId));
  const parCle = new Map<string, Mouvement>();
  const ajoute = (m: Omit<Mouvement, 'xof'>, xof: number) => {
    if (xof <= 0) return;
    const deja = parCle.get(m.cle);
    if (deja) { deja.xof += xof; return; }
    parCle.set(m.cle, { ...m, xof });
  };
  let note: string | undefined;
  /* Les mois dont la paie peut tomber dans la fenêtre : du mois d'avant (sa
     paie tombe ce mois-ci, peut-être échue et pas versée) au mois de la fin.
     Un run plus ancien resté sans pointage ne revient pas en retard ici. */
  for (let p = moisPlus(moisDe(o.du), -1); p <= moisDe(o.au); p = moisPlus(p, 1)) {
    const cal = calendrierDeLaPaie(p);
    if (!cal) continue;
    const runs = siens.filter((r) => r.period === p);
    let lignes: readonly LigneDePaieVue[];
    let estime = false;
    let surQuoi = '';
    if (runs.length) lignes = runs.flatMap((r) => (Array.isArray(r.lines) ? r.lines : [])).filter((l) => l && !String(l.payeLe ?? '').trim());
    else {
      /* PAS ENCORE DE BULLETINS : estimée sur le dernier run d'avant, seulement
         si son jour de paie tombe dans la fenêtre (un mois passé sans run n'a
         rien à verser). */
      if (cal.jourDePaie < o.du || cal.jourDePaie > o.au) continue;
      const avant = siens.filter((r) => r.period < p).sort((a, b) => b.period.localeCompare(a.period));
      if (!avant.length) { note = 'Aucune paie au Trône encore : la paie n’est pas dans cette courbe.'; continue; }
      const dernier = avant[0].period;
      lignes = avant.filter((r) => r.period === dernier).flatMap((r) => (Array.isArray(r.lines) ? r.lines : [])).filter(Boolean);
      estime = true;
      surQuoi = dernier;
    }
    for (const l of lignes) {
      const net = Math.max(0, entier(l.result?.net));
      if (net <= 0) continue;
      let jour = cal.jourDePaie;
      if (l.prestataire) jour = dateDePaie(p, jourLu(o.jourDuPrestataire(cleDeLigne('prestataire', l.employeeId))))?.jour ?? cal.jourDePaie;
      if (jour > o.au) continue;
      const enRetard = jour < o.du;
      if (enRetard) jour = o.du;
      const especes = Math.min(net, pourboiresEnEspecesXof(l));
      const reste = net - especes;
      const mtn = o.voieDe(l.employeeId) === 'MTN';
      const de = `${l.prestataire ? 'Les prestataires' : 'La paie'} ${duMois(p)}`;
      const commun = {
        jour, sens: 'sortie' as const, genre: 'paie' as const, source: ECRANS.paiements,
        ...(estime ? { estime: true, dit: `estimée sur celle ${duMois(surQuoi)} : pas encore de bulletins` } : {}),
        ...(enRetard ? { enRetard: true } : {}),
      };
      ajoute({
        ...commun, cle: `paie:${p}:${jour}:${mtn ? 'mtn' : 'main'}:${l.prestataire ? 'p' : 'e'}`,
        poche: mtn ? 'mtn' : null,
        libelle: `${de}${mtn ? ', par MTN' : ', à la main (Moov ou sans numéro MTN)'}`,
        pour: l.prestataire ? 'les prestataires' : 'la paie',
      }, reste);
      ajoute({
        ...commun, genre: 'pourboires', cle: `pourboires:${p}:${jour}`, poche: 'especes',
        libelle: `Les pourboires ${duMois(p)}, en espèces`, pour: 'les pourboires',
      }, especes);
    }
  }
  return { mouvements: [...parCle.values()].sort((a, b) => a.jour.localeCompare(b.jour) || a.cle.localeCompare(b.cle)), ...(note ? { note } : {}) };
}

/* ── LES CHARGES DU MOIS ──────────────────────────────────────────────── */

/** Un engagement du mois (`EngagementDuMois`), tel que la trésorerie le lit. */
export type EngagementDuMoisVu = { id: string; branchId: string; libelle: string; montantXof: number; caisse: string; jour: number; actif: boolean; depuis: string; faits?: readonly string[] };
/** Une ancienne dépense récurrente (`Expense`), telle que la trésorerie la lit. */
export type RecurrenteVue = { id: string; branchId: string; label: string; amountXof: number; date: string; cashbox: string; recurring?: string | null; stopped?: boolean; paused?: boolean };

/** LES CHARGES À LEUR JOUR. Un mois déjà préparé par Grenat (`faits`) a sa
    dépense : elle n'est pas comptée deux fois (à valider, elle est dans les
    dépenses à valider ; validée, elle est déjà sortie de sa caisse). Une
    ancienne récurrente reprise par un engagement (`reprises`) ne compte plus. */
export function sortiesDesCharges(o: {
  engagements: readonly EngagementDuMoisVu[];
  recurrentes: readonly RecurrenteVue[];
  /** Les dépenses reprises par un engagement (`reprisDe`). */
  reprises: ReadonlySet<string>;
  branchId: string;
  pocheDe: (caisse: string) => Poche | null;
  du: string; au: string;
}): Mouvement[] {
  const out: Mouvement[] = [];
  for (const e of o.engagements) {
    if (!e || e.branchId !== o.branchId || !e.actif || !(entier(e.montantXof) > 0) || !/^\d{4}-\d{2}$/.test(e.depuis)) continue;
    const faits = new Set(e.faits ?? []);
    for (let m = moisDe(o.du); m <= moisDe(o.au); m = moisPlus(m, 1)) {
      if (m < e.depuis || faits.has(m)) continue;
      let jour = dateDuMois(e.jour, m);
      if (jour > o.au) continue;
      const enRetard = jour < o.du;
      if (enRetard) jour = o.du;
      out.push({
        cle: `charge:${e.id}:${m}`, jour, sens: 'sortie', xof: entier(e.montantXof), poche: o.pocheDe(e.caisse),
        genre: 'charge', libelle: `${e.libelle} (${e.caisse || 'caisse à choisir'})`, pour: `« ${e.libelle} »`,
        source: ECRANS.depenses, ...(e.caisse ? { caisse: e.caisse } : {}), ...(enRetard ? { enRetard: true, dit: 'son jour est passé, Grenat la prépare' } : {}),
      });
    }
  }
  for (const d of o.recurrentes) {
    if (!d || d.branchId !== o.branchId || d.stopped || d.paused || o.reprises.has(d.id) || !(entier(d.amountXof) > 0)) continue;
    if (!/^\d{4}-\d{2}-\d{2}/.test(d.date)) continue;
    const jours: string[] = [];
    if (d.recurring === 'mensuel') {
      const jourDuMois = Number(d.date.slice(8, 10));
      for (let m = moisDe(o.du); m <= moisDe(o.au); m = moisPlus(m, 1)) {
        if (m <= moisDe(d.date)) continue;
        jours.push(dateDuMois(jourDuMois, m));
      }
    } else if (d.recurring === 'hebdomadaire') {
      for (let j = d.date.slice(0, 10); j <= o.au; j = jourPlus(j, 7)) if (j > d.date.slice(0, 10)) jours.push(j);
    } else continue;
    for (const jour of jours) {
      if (jour < o.du || jour > o.au) continue;
      out.push({
        cle: `recurrente:${d.id}:${jour}`, jour, sens: 'sortie', xof: entier(d.amountXof), poche: o.pocheDe(d.cashbox),
        genre: 'charge', libelle: `${d.label} (${d.cashbox || 'caisse à choisir'})`, pour: `« ${d.label} »`,
        dit: d.recurring === 'mensuel' ? 'dépense mensuelle, ancienne forme' : 'dépense de chaque semaine',
        source: ECRANS.depenses, ...(d.cashbox ? { caisse: d.cashbox } : {}),
      });
    }
  }
  return out.sort((a, b) => a.jour.localeCompare(b.jour) || a.cle.localeCompare(b.cle));
}

/* ── LES EMPRUNTS ─────────────────────────────────────────────────────── */
export type EmpruntVu = {
  id: string; branchId: string; preteur: string; nombre: number; cashbox: string;
  echeances: readonly { rang: number; dueIso: string; totalXof: number; regleeLe?: string }[];
};

/** LES ÉCHÉANCES À RENDRE, à leur jour, sur la caisse qui a reçu le prêt. */
export function sortiesDesEmprunts(o: { emprunts: readonly EmpruntVu[]; branchId: string; pocheDe: (caisse: string) => Poche | null; du: string; au: string }): Mouvement[] {
  const out: Mouvement[] = [];
  for (const e of o.emprunts) {
    if (!e || e.branchId !== o.branchId) continue;
    for (const x of e.echeances) {
      if (x.regleeLe || !(entier(x.totalXof) > 0) || x.dueIso > o.au) continue;
      const enRetard = x.dueIso < o.du;
      out.push({
        cle: `echeance:${e.id}:${x.rang}`, jour: enRetard ? o.du : x.dueIso, sens: 'sortie', xof: entier(x.totalXof),
        poche: o.pocheDe(e.cashbox), genre: 'echeance',
        libelle: `${e.preteur}, échéance ${x.rang} sur ${e.nombre}`, pour: `l’échéance de ${e.preteur}`,
        source: ECRANS.prets, ...(e.cashbox ? { caisse: e.cashbox } : {}), ...(enRetard ? { enRetard: true, dit: `due le ${jourDit(x.dueIso, false)}` } : {}),
      });
    }
  }
  return out.sort((a, b) => a.jour.localeCompare(b.jour) || a.cle.localeCompare(b.cle));
}

/* ── LES ENGAGEMENTS (les prestataires) ───────────────────────────────── */
export type DossierVu = { id: string; branchId: string; numero: string; prestataire: string; devise?: string; abandonneLe?: string };
export type VersementVu = { id: string; engagementId: string; libelle: string; montantXof: number; prevuLe?: string; verseLe?: string; cashbox?: string };

/** LES VERSEMENTS PROMIS (`prevuLe`) pas encore faits. Un dossier en devise
    garde ses montants dans sa devise (l'exception de CLAUDE.md) : `enFrancs`
    les convertit ; un taux inconnu (0) écarte le versement, et le dit. */
export function sortiesDesEngagements(o: {
  dossiers: readonly DossierVu[];
  versements: readonly VersementVu[];
  branchId: string;
  enFrancs: (montant: number, devise: string) => number;
  pocheDe: (caisse: string) => Poche | null;
  du: string; au: string;
}): { mouvements: Mouvement[]; sansTaux: number } {
  const dossiers = new Map(o.dossiers.filter((d) => d && d.branchId === o.branchId && !d.abandonneLe).map((d) => [d.id, d]));
  const out: Mouvement[] = [];
  let sansTaux = 0;
  for (const v of o.versements) {
    const d = v ? dossiers.get(v.engagementId) : undefined;
    if (!d || v.verseLe || !v.prevuLe || !/^\d{4}-\d{2}-\d{2}/.test(v.prevuLe) || v.prevuLe > o.au) continue;
    const devise = d.devise && d.devise !== 'XOF' ? d.devise : 'XOF';
    const xof = devise === 'XOF' ? entier(v.montantXof) : entier(o.enFrancs(Number(v.montantXof) || 0, devise));
    if (xof <= 0) { if (devise !== 'XOF') sansTaux += 1; continue; }
    const enRetard = v.prevuLe < o.du;
    out.push({
      cle: `engagement:${v.id}`, jour: enRetard ? o.du : v.prevuLe.slice(0, 10), sens: 'sortie', xof,
      poche: v.cashbox ? o.pocheDe(v.cashbox) : null, genre: 'engagement', ...(v.cashbox ? { caisse: v.cashbox } : {}),
      libelle: `${d.prestataire}, ${v.libelle} (${d.numero})`, pour: `le versement à ${d.prestataire}`,
      ...(devise !== 'XOF' || enRetard ? { dit: [devise !== 'XOF' ? `${Number(v.montantXof).toLocaleString('fr-FR')} ${devise}, en francs au taux du jour` : '', enRetard ? `promis le ${jourDit(v.prevuLe, false)}` : ''].filter(Boolean).join(' ; ') } : {}),
      source: ECRANS.engagements, ...(enRetard ? { enRetard: true } : {}),
    });
  }
  return { mouvements: out.sort((a, b) => a.jour.localeCompare(b.jour) || a.cle.localeCompare(b.cle)), sansTaux };
}

/* ── CE QUI SORTIRA DÈS QU'ON DIT OUI ─────────────────────────────────── */

/** LES DÉPENSES QUI ATTENDENT UN OUI, aujourd'hui, réunies par caisse : elles
    ne pèsent encore sur aucun tiroir, et sortiront dès qu'on les accepte. */
export function sortiesAValider(o: { depenses: readonly { amountXof: number; cashbox: string }[]; pocheDe: (caisse: string) => Poche | null; du: string }): Mouvement[] {
  const par = new Map<string, { n: number; xof: number }>();
  for (const d of o.depenses) {
    const v = entier(d?.amountXof);
    if (v <= 0) continue;
    const k = String(d.cashbox ?? '');
    const c = par.get(k) ?? { n: 0, xof: 0 };
    c.n += 1; c.xof += v;
    par.set(k, c);
  }
  return [...par.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([caisse, c]) => ({
    cle: `a-valider:${caisse || 'aucune'}`, jour: o.du, sens: 'sortie' as const, xof: c.xof, poche: caisse ? o.pocheDe(caisse) : null, genre: 'a-valider' as const,
    libelle: `${c.n} dépense${c.n > 1 ? 's' : ''} à valider (${caisse || 'caisse à choisir'})`, pour: 'les dépenses à valider',
    dit: 'elles sortiront de leur caisse à votre oui', source: ECRANS.depenses, ...(caisse ? { caisse } : {}),
  }));
}

/** LES AVANCES À RENDRE à qui a payé de sa poche, aujourd'hui (la caisse se
    choisit au remboursement : au total seulement). */
export function sortieDesAvances(o: { resteXof: number; personnes: number; du: string }): Mouvement[] {
  const v = entier(o.resteXof);
  if (v <= 0) return [];
  return [{
    cle: 'avances', jour: o.du, sens: 'sortie', xof: v, poche: null, genre: 'avance',
    libelle: `Les avances à rendre (${o.personnes} personne${o.personnes > 1 ? 's' : ''})`, pour: 'les avances à rendre',
    dit: 'payées de leur poche, la Maison les rembourse', source: ECRANS.depenses,
  }];
}

/* ── LA COURBE ────────────────────────────────────────────────────────── */

export type JourDeTresorerie = {
  iso: string;
  entreesXof: number;
  sortiesXof: number;
  /** Le solde du soir, toutes poches. */
  soldeXof: number;
  /** Le solde du soir de chaque poche (ce qu'on sait y affecter). */
  parPoche: Record<Poche, number>;
  mouvements: Mouvement[];
};

export type Manque = {
  iso: string;
  /** La poche qui manque ; `null` : la Maison entière. */
  poche: Poche | null;
  manqueXof: number;
  /** La plus grosse sortie du jour sur cette poche. */
  cause: Mouvement;
};

export type Tresorerie = {
  du: string;
  au: string;
  departXof: number;
  departParPoche: Record<Poche, number>;
  jours: JourDeTresorerie[];
  pointBas: { iso: string; soldeXof: number };
  /** Le premier manque de chaque poche, puis celui de la Maison, par date. */
  manques: Manque[];
  entreesXof: number;
  sortiesXof: number;
};

const ORDRE_DES_POCHES: Record<string, number> = { mtn: 0, especes: 1, banque: 2, mobile: 3, maison: 4 };

/** LA TRÉSORERIE DES 30 JOURS : de la position du jour, jour après jour. */
export function tresorerieDes30Jours(o: {
  aujourdhui: string;
  depart: { totalXof: number; parPoche: Record<Poche, number> };
  mouvements: readonly Mouvement[];
  jours?: number;
}): Tresorerie {
  const n = Math.max(1, Math.floor(o.jours ?? JOURS_DE_LA_TRESORERIE));
  const du = o.aujourdhui.slice(0, 10);
  const au = jourPlus(du, n - 1);
  const parJour = new Map<string, Mouvement[]>();
  for (const m of o.mouvements) {
    if (!m || !(m.xof > 0) || m.jour < du || m.jour > au) continue;
    const l = parJour.get(m.jour) ?? [];
    l.push(m);
    parJour.set(m.jour, l);
  }
  let solde = Math.round(o.depart.totalXof);
  const poches = { ...zeroParPoche(), ...o.depart.parPoche };
  const jours: JourDeTresorerie[] = [];
  let entreesXof = 0;
  let sortiesXof = 0;
  for (let i = 0; i < n; i++) {
    const iso = jourPlus(du, i);
    const ms = (parJour.get(iso) ?? []).slice().sort((a, b) => (a.sens === b.sens ? b.xof - a.xof : a.sens === 'entree' ? -1 : 1));
    let e = 0; let s = 0;
    for (const m of ms) {
      const signe = m.sens === 'entree' ? 1 : -1;
      if (m.sens === 'entree') e += m.xof; else s += m.xof;
      if (m.poche) poches[m.poche] += signe * m.xof;
      else if (m.repartition) for (const p of POCHES) poches[p] += signe * m.xof * (m.repartition[p] ?? 0);
    }
    solde += e - s;
    entreesXof += e; sortiesXof += s;
    const arrondies = zeroParPoche();
    for (const p of POCHES) arrondies[p] = Math.round(poches[p]);
    jours.push({ iso, entreesXof: e, sortiesXof: s, soldeXof: solde, parPoche: arrondies, mouvements: ms });
  }
  const bas = jours.reduce((b, j) => (j.soldeXof < b.soldeXof ? j : b), jours[0]);

  /* LE MANQUE : le premier jour où une poche finit sous zéro un jour où elle
     paie quelque chose, la plus grosse de ses sorties ce jour-là pour cause ;
     puis le premier jour où la Maison entière finit sous zéro. */
  const manques: Manque[] = [];
  for (const p of POCHES) {
    for (const j of jours) {
      const sorties = j.mouvements.filter((m) => m.sens === 'sortie' && m.poche === p);
      if (j.parPoche[p] < 0 && sorties.length) {
        manques.push({ iso: j.iso, poche: p, manqueXof: -j.parPoche[p], cause: sorties.reduce((a, b) => (b.xof > a.xof ? b : a)) });
        break;
      }
    }
  }
  for (const j of jours) {
    const sorties = j.mouvements.filter((m) => m.sens === 'sortie');
    if (j.soldeXof < 0 && sorties.length) {
      manques.push({ iso: j.iso, poche: null, manqueXof: -j.soldeXof, cause: sorties.reduce((a, b) => (b.xof > a.xof ? b : a)) });
      break;
    }
  }
  manques.sort((a, b) => a.iso.localeCompare(b.iso) || (ORDRE_DES_POCHES[a.poche ?? 'maison'] - ORDRE_DES_POCHES[b.poche ?? 'maison']));
  return {
    du, au, departXof: Math.round(o.depart.totalXof), departParPoche: { ...zeroParPoche(), ...o.depart.parPoche },
    jours, pointBas: { iso: bas.iso, soldeXof: bas.soldeXof }, manques, entreesXof, sortiesXof,
  };
}

/** LA PHRASE DU MATIN : le premier manque, ou « rien ne manque » et le point bas. */
export function phraseDeLaTresorerie(t: Tresorerie, fmt: (xof: number) => string): string {
  const m = t.manques[0];
  if (m) {
    const ou = m.poche ? SUR_LA_POCHE[m.poche] : 'à la Maison, toutes poches réunies,';
    return `Le ${jourDit(m.iso, false)}, il manque ${fmt(m.manqueXof)} ${ou} pour ${m.cause.pour}.`;
  }
  return `Rien ne manque sur ${t.jours.length} jours. Le point bas : ${fmt(t.pointBas.soldeXof)}, le ${jourDit(t.pointBas.iso, false)}.`;
}
