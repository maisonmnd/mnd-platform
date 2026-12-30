/**
 * Rubis : la consultation qui construit son devis.
 *
 * La cliente s'assoit, l'équipe choisit un des cinq bilans, répond par touches,
 * et le devis se compose à mesure : deux à quatre propositions (Essentiel, puis
 * Confort vers + 40 %, puis Signature vers + 75 %), faites de lignes du Catalogue.
 * Puis son choix, sa place, son acompte, et le bilan complet qu'elle emporte.
 *
 * Ce module est PUR : ni magasin, ni React, ni réseau. Il reçoit l'état de la
 * consultation (ce qu'on a touché), les données (les fiches, les lignes du
 * Catalogue déjà chiffrées pour sa tête) et un contexte (les clientes du jour,
 * les places libres, les jours fermés, ses codes), et rend TOUT ce que l'écran
 * montre, avec les gestes. Un geste ne fait qu'appeler ctx.pose(morceau d'état).
 *
 * D'où il vient : c'est, à la lettre, le moteur de la maquette que Yéman a
 * validée en dix-neuf passes (16 et 17 décembre 2026). Il a été porté ici par
 * transformation mécanique, puis comparé à la maquette sur 8 000 écrans et
 * 800 touchers : aucun écart. Les styles sont ceux de la maquette, posés en
 * ligne : c'est ce qu'elle a validé, au pixel.
 *
 * Les règles qu'il porte (à garder quand on le retouche) :
 * - l'Essentiel = l'acte et SES choix ; un soin appelé par une réponse entre à
 *   partir du Confort, sinon il se range dans « À prévoir » ;
 * - rien n'est payé deux fois (un forfait exclut ce qu'il contient, l'acte
 *   exclut ce qu'il comprend) ;
 * - l'acompte = 30 % de ce qui reste après la consultation déduite, ou le taux
 *   posé pour ce devis (`S.acomptePct`, 26 décembre 2026) ; il compte
 *   d'abord sur la séance, puis chaque venue règle ce qu'on y fait ;
 * - côté cliente : jamais « extensions », toujours « cheveux naturels ».
 */
import { CREATION_AVEC_TIGES_DE_RUBIS, CREATION_DE_RUBIS, ENTRETIEN_DE_RUBIS, PRIX_PAR_TIGE } from './rubis-catalogue-pur';

/** L'état d'une consultation : ce que l'équipe a touché. Il se garde tel quel. */
export type EtatRubis = Record<string, any>;

/** Une ligne du Catalogue ou de la Gamme, telle que le moteur la lit. */
export type LigneRubis = {
  /** l'emplacement dans le devis : deux lignes du même emplacement ne s'additionnent pas */
  e: string; n: string; th: string; cl: string;
  /** 'p' : un produit de la Gamme */
  t?: 'p'; st?: number;
  /** le prix : un montant, ou un par longueur (courtes, mi-longues, longues) */
  p?: number | number[];
  /** la reprise sur les locks VOULUES, par longueur : le nouveau départ des voies la prend (Yéman, 23 décembre 2026) */
  pv?: number[];
  pc?: number[]; pl?: number[]; fl?: number[];
  /** un forfait : ce qu'il contient [ligne, semaine, offert], et sa remise */
  inc?: [string, number, number][]; r?: number;
  se?: number; m?: number | number[]; cy?: 1; ded?: 1; ex?: 1;
  /** 1 : une ligne « libre », prise dans tout le Catalogue pour la Sur mesure (lot 5) */
  li?: 1;
  /** un prix par tige : l'identifiant de sa fiche au Catalogue, absent quand la fiche manque (24 décembre 2026) */
  fi?: string;
};

export type DonneesRubis = { L: Record<string, LigneRubis>; C: any[]; F: any[] };

/** Une cliente, telle que le premier temps la montre. */
export type ClienteRubis = {
  cle: string | number; nom: string; civ: string; marque: string; heure: string;
  locks: number | null; longueur: number | null; ageMois: number; vise?: boolean;
  mot: string; suggere: number | null; pourquoi: string; vapoVieux?: boolean;
  sait: Record<string, any>; histo: any | null; promo?: PromoRubis | null;
};

/** Un code de la Maison : sa remise, et dans combien de jours il finit (négatif : fini). */
export type PromoRubis = { code: string; pct?: number; xof?: number; j: number; h: string };

export type ContexteRubis = {
  /** l'instant, en millisecondes : le moteur ne lit jamais l'horloge lui-même */
  maintenant: number;
  pose: (morceau: Record<string, any>) => void;
  clientes: ClienteRubis[];
  cleNouvelle?: string | number;
  numero?: string;
  /** la devise de la Maison : DEVISE_COMPLETE, jamais recopiée */
  devise: string;
  ferme: (d: Date) => boolean;
  /** trois places libres au plus, lues à l'agenda pour cette demande */
  places: (demande: { loin: number; essai: boolean }, dans: (n: number, de?: Date) => Date) => { d: Date; h: string }[];
  lisLeCode: (code: string, cl: ClienteRubis | null) => { promo: PromoRubis; aElle: boolean } | null;
  /** les versements réellement reçus (Trône) : présents, le suivi les lit et n'encaisse plus lui-même */
  versements?: { x: number; m: string; dit?: string; ref?: string }[];
  /** le prix de la consultation réglée, lu au Catalogue pour ce bilan (0 : rien à déduire) */
  consultation?: (fiche: string | null) => number;
  /** le prix de la consultation qu'elle a vraiment prise (30 jours, pas encore déduite), 0 sinon */
  consultationPrise?: number;
  /** LA DIRECTION EST AU FAUTEUIL (23 décembre 2026) : une remise de ligne au-delà de 49 % passe ; sinon la ligne garde son prix */
  direction?: boolean;
  /** L'ARCHIVE (23 décembre 2026) : rouvrir la dernière consultation de cette tête (le Trône) */
  rouvre?: (clientId: string) => void;
  /** LE PROGRAMME LIT LE CARNET (23 décembre 2026) : les venues de ce devis déjà posées — la semaine N du
      devis, et la Retouche comprise de cette tête. Le bilan dit alors leur jour et leur heure, jamais une
      date calculée. `heure` est déjà dite (« 10 h 30 »). */
  venuesPosees?: { semaine: number; iso: string; heure: string; retouche?: boolean; id?: string }[];
  /** LE JOUR SE CHANGE DEPUIS LE BILAN (Yéman, 24 décembre 2026 : « Je veux pouvoir modifier les dates
      directement depuis le bilan ») : la date de chaque venue du suivi est un toucher, et le Trône ouvre
      SA fenêtre du rendez-vous — la seule porte de pose — sur le rendez-vous posé (`rdvId`), ou en
      création préremplie (la semaine du devis, la Retouche comprise, le jour compté). Absent : rien à toucher. */
  ouvreLaVenue?: (venue: { semaine: number; retouche?: boolean; rdvId?: string; iso?: string }) => void;
  /** LES TIGES AU CATALOGUE (24 décembre 2026) : ouvrir sa fiche au Catalogue pour en poser ou changer le prix, ou la
      créer quand elle manque (`fiche` null). Absent : pas la direction, le prix se lit sans geste. */
  auCatalogue?: (cle: string, fiche: string | null) => void;
  /** L'ACOMPTE ATTEND SON OUI (24 décembre 2026, Yéman : « je ne veux pas demander l'acompte tant que le devis
      n'est pas accepté. Uniquement après »). Vrai quand la cliente a dit oui au devis (sur son téléphone : validé,
      accepté, place choisie, acompte réglé) ou qu'un versement est déjà reçu. Faux ou absent : le choix fait au
      fauteuil n'est qu'une proposition ; le bilan, le mot, la suite et le suivi disent l'acompte sans le réclamer. */
  ouiAuDevis?: boolean;
  /** L'ACOMPTE À SA MAIN (Yéman, 26 décembre 2026 : « pouvoir modifier l'acompte demandé dans le devis avec son
      pourcentage »). Vrai quand l'acompte est déjà réglé (sur sa page, ou un versement reçu) : le taux se fige. */
  acompteRegle?: boolean;
  /** LES PROPOSITIONS EN PDF (24 décembre 2026) : le Trône ouvre la proposition `rang` au papier de la Maison */
  pdfDeLaProposition?: (rang: number) => void;
  /** LE CALENDRIER DANS LA LIGNE (Yéman, 25 décembre 2026 : « Pourquoi pas le calendrier directement dans la
      ligne ? ») : les jours, autour de celui de la venue, où il reste une place pour elle, et les heures libres
      de chacun — ceux que le Trône juge par sa règle de pose (placesDuJour : l'ouverture, les murs, les
      fauteuils, le maître, la tête lourde), jamais un calendrier nu. Donné avec `poseLeJour`, le toucher sur le
      jour ouvre ce calendrier dans la ligne (`S.cal`), au lieu de la fenêtre ; absent, la fenêtre s'ouvre. */
  joursLibresDeLaVenue?: (venue: { semaine: number; retouche?: boolean; rdvId?: string; iso?: string }) => { iso: string; heures: string[] }[];
  /** Le jour et l'heure touchés dans la ligne : le rendez-vous posé se déplace (la même règle, la base relue,
      écrit par modification) ; une venue pas encore posée ouvre la fenêtre du rendez-vous, préremplie du jour
      et de l'heure — la seule porte de pose. */
  poseLeJour?: (venue: { semaine: number; retouche?: boolean; rdvId?: string; iso?: string }, iso: string, heure: string) => void;
};

/** LES NOMBRES DE LA RÈGLE, nommés (lot 4c, 18 décembre 2026) : le moteur et
    la page « Les règles » (shared/regles-du-devis-pur) lisent les mêmes. Les
    cibles se comptent sur l'Essentiel : Confort vers + 40 %, Signature vers
    + 75 % (L1, L2). Au-delà de 49 % de remise, la direction accorde (L36). Le
    paquet de cheveux naturels porte 75 locks (L27). */
export const CIBLES_DE_RUBIS = { confort: 1.4, signature: 1.75 } as const;
export const REMISE_SANS_LA_DIRECTION_PCT = 49;
/** Les entretiens réglés d'avance avec une création : − 20 % sur eux seuls (Yéman, 30 décembre 2026). */
export const REMISE_D_AVANCE_PCT = 20;
/** Le soin offert de la Signature d'une création, au choix. */
export const SOINS_OFFERTS: readonly [string, string][] = [['sv-gbeji-sublimation', 'Sublimation'], ['PLT·10·M', 'Soin hydratant']];
/** L'acompte de Rubis quand rien n'est posé : 30 % de ce qui reste dû. Le taux d'un devis se change à l'écran (`S.acomptePct`). */
export const ACOMPTE_PAR_DEFAUT_PCT = 30;
export const LOCKS_PAR_PAQUET = 75;

export const ETAT_INITIAL: EtatRubis = { temps: 0, client: null, jour: null, recherche: '', bilan: null, bloc: 0, locks: null, longueur: null, recompte: false, rep: {}, dernier: null, horizon: null, env: null, ajuste: false, edits: {}, issue: null, choix: null, motif: null, date: null, onglet: 0, module: 0, exp: null, nomN: '', telN: '', homN: false, loin: 0, rem: '', soinOffert: null, prixO: {}, prixM: {}, prevoirRetires: [], brouillons: {} };



/** ASSEOIR UNE CLIENTE : ce que fait le toucher de sa carte, et l'entrée
    depuis son rendez-vous du jour (Rubis, lot 4a, 18 décembre 2026). Le
    brouillon de celle qui était assise est gardé, le sien repris ; l'écran
    revient à « La cliente ». `null` : elle est déjà assise. */
export function asseoirLaCliente(S: EtatRubis, c: { cle: string | number; locks?: unknown; longueur?: unknown }): EtatRubis | null {
  if (S.client === c.cle) return null;
  const RAZ = { issue: null, choix: null, date: null, motif: null, envoye: false };
  const br = Object.assign({}, S.brouillons || {});
  if (S.client != null && S.bilan != null) br[S.client] = { locks: S.locks, longueur: S.longueur, bilan: S.bilan, rep: S.rep || {}, recompte: S.recompte, bloc: S.bloc, exp: S.exp, rem: S.rem, ...(S.soinOffert ? { soinOffert: S.soinOffert } : {}), prixO: S.prixO, remises: S.remises, prevoirRetires: Array.isArray(S.prevoirRetires) && S.prevoirRetires.length ? S.prevoirRetires : undefined };
  const b = br[c.cle as string]; delete br[c.cle as string];
  return Object.assign({}, RAZ, { client: c.cle, locks: c.locks, longueur: c.longueur, bilan: null, rep: {}, recompte: false, dernier: null, avant: null, bloc: 0, edits: {}, env: null, horizon: null, koko: null, temps: 0, exp: null, loin: 0, rem: '', soinOffert: null, prixO: {}, remises: {}, remLigne: null, prevoirRetires: [] }, b || {}, { brouillons: br });
}

export function vueRubis(S: EtatRubis, D: DonneesRubis, ctx: ContexteRubis): any {
    const LG: any = D.L;
    const nb = (n: any) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
    const fmt = (n: any) => nb(n) + '\u00A0F';
    const SERIF = "'Cormorant Garamond','EB Garamond',serif";
    const pile = (actif: any, x?: any) => 'font:inherit;border-radius:3px;padding:8px 14px;min-height:48px;font-size:15px;font-weight:500;cursor:pointer;border:1px solid ' + (actif ? '#1E2150' : '#7B82AD') + ';background:' + (actif ? '#1E2150' : '#FFFFFF') + ';color:' + (actif ? '#F6F1E7' : '#131532') + (x || '');
    const puce = (bg: any, c: any) => 'font-size:12px;font-weight:500;border-radius:3px;padding:3px 8px;white-space:nowrap;background:' + bg + ';color:' + c;
    const caseS = (plein: any, t: any) => 'display:inline-block;width:' + (t || 12) + 'px;height:' + (t || 12) + 'px;border-radius:2px;border:1px solid #1E2150;background:' + (plein ? '#1E2150' : 'transparent');
    const cases = (v: any, t?: any) => [1, 2, 3, 4, 5].map((n) => ({ style: caseS(n <= v, t) }));
    const has = (v: any, x: any) => Array.isArray(v) && v.indexOf(x) >= 0;
    const vide = (v: any) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
    const maj = (t: any) => t.charAt(0).toUpperCase() + t.slice(1);

    /* ── Les clientes de la maquette (inventées) et ce que le Trône sait d'elles ── */
    const CLIENTS: any[] = ((ctx.clientes || []) as any[]).concat([
      { cle: ctx.cleNouvelle === undefined ? 'nouvelle' : ctx.cleNouvelle, nom: (S.nomN || '').trim() || 'Nouvelle venue', nouvelle: true, civ: (S.homN ? 'Monsieur' : 'Madame') + ((S.nomN || '').trim() ? ' ' + S.nomN.trim() : ''), marque: 'Fiche à créer', heure: '', locks: null, longueur: null, ageMois: 0, mot: '', suggere: null, pourquoi: '', sait: {}, histo: null },
    ]);
    const cl: any = S.client != null ? CLIENTS.find((c) => c.cle === S.client) || null : null;
    const H: any = cl && cl.histo ? cl.histo : null;
    const LNOM = ['courtes', 'mi-longues', 'longues'];
    const LTIT = ['Courtes', 'Mi-longues', 'Longues'];

    /* ── La tête ── */
    const locks = Number.isFinite(S.locks) && S.locks > 0 ? S.locks : 0;
    const aLg = S.longueur === 0 || S.longueur === 1 || S.longueur === 2;
    const lgi = aLg ? S.longueur : 1;
    const CAL: any[] = [['Jumbo', 80], ['Medium', 150], ['Mini', 250], ['Micro', 350], ['Nano', 450], ['Pico', 550], ['Galaxy', 650]];
    let ci = CAL.findIndex((b) => locks <= b[1]);
    if (ci < 0) ci = CAL.length - 1;
    const calMin = ci === 0 ? 1 : CAL[ci - 1][1] + 1;
    const calDit = locks ? CAL[ci][0] + ' · ' + (locks > CAL[ci][1] ? calMin + ' locks et plus' : calMin + ' à ' + CAL[ci][1] + ' locks') : '';
    const pret = locks > 0 && aLg;
    const vieux = !!cl && cl.ageMois >= 6 && S.locks === cl.locks && !S.recompte;

    /* ── Les prix, lus du Catalogue et de la Gamme ── */
    /* Un prix changé : pour elle (prixO), sinon pour toutes (prixM), sinon le Catalogue */
    /* LES TIGES SE CHIFFRENT AU CATALOGUE SEUL (Yéman, 24 décembre 2026 : « le prix de la taille des tiges doit
       dépendre des prix au catalogue de ce service ») : ni prix pour elle, ni prix gardé à côté de la fiche. Un ancien
       brouillon qui en porte un le perd ici, et la taille touchée prend le prix de sa fiche. */
    const sansLesTiges = (x: any) => { const y = Object.assign({}, x || {}); PRIX_PAR_TIGE.forEach((k) => { delete y[k]; }); return y; };
    const prixO = sansLesTiges(S.prixO); const prixM = sansLesTiges(S.prixM);
    /* Le prix du Catalogue d'une ligne à prix posé : un montant, ou celui de sa longueur (lot 4b) */
    const prixCatalogue = (id: any) => { const p = (LG[id] || {}).p; return Array.isArray(p) ? p[lgi] : p; };
    const prixMaison = (id: any) => (typeof prixM[id] === 'number' ? prixM[id] : prixCatalogue(id));
    const prix = (id: any) => {
      const o = LG[id];
      if (!o) return 0;
      if (typeof prixO[id] === 'number') return prixO[id];
      if (typeof prixM[id] === 'number') return prixM[id];
      if (typeof o.p === 'number') return o.p;
      if (Array.isArray(o.p)) return o.p[lgi];
      if (o.pc) return o.pc[ci];
      if (o.pl) return Math.max(locks * o.pl[lgi], o.fl ? o.fl[lgi] : 0);
      if (o.inc) return Math.ceil((separement(id) * (1 - (o.r || 0) / 100)) / 500) * 500;
      return 0;
    };
    function separement(id: any) { return ((LG[id] || {}).inc || []).reduce((s: any, x: any) => s + (x[2] ? 0 : prix(x[0])), 0); }

    /* ── La fiche choisie : ses blocs, dans l'ordre de la conversation ── */
    const ORDRE: any = {
      f1: ['tete', 'f1_projet', 'f1_cheveu', 'f1_extensions', 'lavage', 'cuir', 'hydratation', 'f1_demarrage', 'frequence'],
      f2: ['tete', 'f2_objectif_bloc', 'lavage', 'cuir', 'hydratation', 'evolution', 'f2_vie', 'frequence'],
      f3: ['tete', 'cuir', 'hydratation', 'evolution', 'f3_locks', 'f3_alertes', 'f3_verdict_bloc'],
      f4: ['tete', 'f4_projet', 'f4_degats', 'f4_cause', 'f4_protocole_bloc', 'lavage', 'cuir', 'hydratation', 'evolution', 'frequence'],
      f5: ['tete', 'f5_depuis', 'f5_aujourdhui', 'lavage', 'cuir', 'hydratation', 'evolution', 'frequence'],
    };
    const SAUF: any = { f1: ['jauge_hydratation', 'hydra_dernier', 'detox_dernier', 'rythme_reel', 'lavage_rythme'], f3: ['f3_suite'] };
    const FAM: any = { f1: 'crea', f2: 'soin', f3: null, f4: 'repa', f5: 'racines' };
    const GENRE = ['Projet', 'Soin', 'Diagnostic', 'Réparation', 'Fidélité'];
    const COURT = ['Nouveau projet', 'Plan de soin', 'Expertise', 'Restauration', 'Suivi'];
    const SOUS = ['Démarrer des locks', 'Le rituel sur trois mois', 'L’état de la couronne', 'Sauver des locks abîmées', 'Le point d’une régulière'];
    const fiche = S.bilan != null ? D.F[S.bilan] : null;
    const fid = fiche ? fiche.id : null;
    const fam = fid ? FAM[fid] : null;
    const tousBlocs = fiche ? D.C.concat(fiche.bl) : [];
    const BL = fiche ? ORDRE[fid].map((id: any) => tousBlocs.find((b: any) => b.id === id)).filter(Boolean).map((b: any) => ({ id: b.id, t: b.t, tete: b.id === 'tete', ch: b.id === 'tete' ? [] : b.ch.filter((ch: any) => (SAUF[fid] || []).indexOf(ch.id) < 0) })) : [];
    const tous = BL.reduce((a: any, b: any) => a.concat(b.ch), []);
    const rep = S.rep || {};

    /* Les réponses : ce qu'on a touché, sinon ce que sa fiche sait, sinon ce que la règle suggère */
    const R: any = {}; const SRC: any = {};
    tous.forEach((ch: any) => {
      if (!vide(rep[ch.id])) { R[ch.id] = rep[ch.id]; SRC[ch.id] = 'rep'; return; }
      const p = cl ? cl.sait[ch.id] : undefined;
      if (!vide(p)) { R[ch.id] = p; SRC[ch.id] = 'pre'; }
    });
    const lu = (id: any, v: any) => { if (tous.some((ch: any) => ch.id === id) && !vide(v)) { R[id] = v; SRC[id] = 'lu'; } };
    const sug = (id: any, v: any) => { if (tous.some((ch: any) => ch.id === id) && vide(R[id]) && !vide(v)) { R[id] = v; SRC[id] = 'sug'; } };
    const TAILLES = ['Larges', 'Moyennes', 'Fines', 'Très fines', 'Ultra fines', 'Plus fines'];
    const TAILLE_DIT = ['jusqu’à 80', '81 à 150', '151 à 250', '251 à 350', '351 à 450', '451 à 650'];
    const TAILLE_TYPE = [60, 120, 200, 300, 400, 500];
    if (locks) lu('f1_taille', TAILLES[Math.min(ci, 5)]);
    lu('calibre', locks ? CAL[ci][0] : undefined);
    lu('rythme_reel', H && H.rythme ? H.rythme : undefined);
    sug('f5_reprise', 'Essentiel');
    if (R.lavage_qui === 'La Maison' || R.lavage_qui === 'Les deux') sug('lavage_maison', 'Essentiel');
    /* Le protocole d'une réparation : la part des locks touchées, un cran de plus si elles cèdent ou si c'est ancien */
    const PROT = ['Légère', 'Essentiel', 'Profond', 'ÀLÀLÀ™'];
    const touchees = Math.max(0, Math.round(R.f4_touchees) || 0);
    const partTouchee = locks && touchees ? touchees / locks : 0;
    let pi = !touchees ? 1 : partTouchee <= 0.1 ? 0 : partTouchee <= 0.3 ? 1 : partTouchee <= 0.6 ? 2 : 3;
    if ((R.f4_solidite && R.f4_solidite <= 2) || R.f4_depuis === 'Des années') pi = Math.min(3, pi + 1);
    if ((R.f3_fusions || rep.f3_fusions) === 'Nombreuses') pi = 3;
    sug('f4_protocole', PROT[pi]);
    /* RÉPARER OU RECOMMENCER (23 décembre 2026). Une cliente aux locks nées ailleurs, qui veut un autre tracé et
       plus de volume : la Maison ne lui propose pas une réparation à trois richesses, elle compare des VOIES.
       Dès deux voies, chaque proposition EST une voie ; le lavage et la reprise sont les mêmes dans toutes. */
    const veut = Array.isArray(R.f4_souhaits) ? R.f4_souhaits : [];
    const aRefaire = has(veut, 'Refaire le tracé') || has(veut, 'Plus de volume') || R.f4_trace_actuel === 'Inexistant';
    /* LE CHEMIN (Yéman, 23 décembre 2026) : « le client pense venir pour une réparation mais finalement switch pour une
       nouvelle création ». Rubis en suggère un ; il se change d'un toucher, à tout moment. */
    if (aRefaire) sug('f4_chemin', 'Comparer');
    else if (R.f4_tailles === 'Très inégales' || R.f4_rallonges === 'Se défont') sug('f4_chemin', 'Réparer');
    /* Venue réparer, passée en création : ses réponses la suivent, et ses locks d'aujourd'hui sont gardées ici */
    /* Le passage se reconnaît à sa clé, pas au compte (revue du 23 décembre 2026) : sans nombre de locks posé,
       « Revenir à la réparation » et le bilan de réparation sont là quand même. */
    const venueReparer = fid === 'f1' && typeof rep.f4_passage === 'number';
    const passage = venueReparer ? Math.max(0, Math.round(rep.f4_passage) || 0) : 0;
    if (venueReparer) sug('f1_venue', 'Garder la création');
    if (R.f4_chemin === 'Comparer') sug('f4_voies', ['Réparation douce', 'Réparation complète', 'Reconstruction intensive', 'Nouveau départ']);
    else if (R.f4_chemin === 'Réparer') sug('f4_voies', ['Réparation douce', 'Réparation complète', 'Reconstruction intensive']);
    const voies: any[] = fid === 'f4' && Array.isArray(R.f4_voies) ? R.f4_voies.filter((x: any) => x !== 'Aucune') : [];
    const echelle = voies.length >= 2;
    const depart = echelle && has(voies, 'Nouveau départ');
    const locksVoulues = Math.max(0, Math.round(R.f4_cible) || 0) || locks;
    /* Les tiges : une par lock voulue, sauf si on dit autrement. Avec elles, la création est VÈKPÈ™ Extensions ; sans, VÈKPÈ™
       (Yéman, 30 décembre 2026). La taille ne choisit plus la fiche : elle donne le nombre de locks et la durée. */
    const desTiges = R.f1_apporte === 'Elle les apporte' || R.f1_apporte === 'La Maison les crée';
    const creationVoulue = desTiges && LG[CREATION_AVEC_TIGES_DE_RUBIS] ? CREATION_AVEC_TIGES_DE_RUBIS : CREATION_DE_RUBIS;
    if (echelle) { sug('f4_reprise', 'Signature'); sug('lavage_maison', 'Essentiel'); }
    if (depart) sug('f4_defaisage', locks <= 150 ? 'Essentiel' : 'Intégral');
    /* Les cheveux naturels : « Plus longues » les ouvre. Un paquet fait 75 locks ; moins d'un paquet, un forfait à prix fixe */
    const LOT = LOCKS_PAR_PAQUET;
    const plusLongues = R.f1_longueur_voulue === 'Plus longues';
    if (plusLongues && locks) { sug('f1_nat', locks < LOT ? 'Forfait' : 'Paquet entier'); sug('f1_meches', Math.ceil(locks / LOT)); }
    if (desTiges && locksVoulues) sug('f1_tiges', locksVoulues);
    if (R.f4_nat && touchees) sug('f4_meches', Math.ceil(touchees / LOT));
    /* Le rythme conseillé : six semaines, le mot du Catalogue ; quatre quand l'état le demande ; huit quand tout tient */
    const jr = R.jauge_racines; const jc = R.jauge_cuir;
    const matur = R.f3_maturite || rep.f3_maturite || (cl ? cl.sait.f3_maturite : undefined);
    const rythme4 = fam === 'repa' ? 'Le temps de la réparation' : jr && jr <= 2 ? 'Racines à ' + jr + ' sur 5' : jc && jc <= 2 ? 'Cuir chevelu à ' + jc + ' sur 5' : matur === 'Jeunes' ? 'Locks jeunes' : '';
    const rythme8 = !rythme4 && R.f5_reprise === 'Signature' && jr >= 4 && jc >= 3 && matur !== 'Jeunes' && matur !== 'En cours';
    const conseille = rythme4 ? 4 : rythme8 ? 8 : 6;
    const conseillePq = rythme4 || (rythme8 ? 'Reprise longue tenue' : fam === 'crea' ? 'Après les trois premiers mois' : 'Le rythme de la Maison');
    lu('rythme_conseille', conseille + ' semaines');
    sug('rythme_choisi', conseille + ' semaines');
    const ry = parseInt(R.rythme_choisi, 10) || conseille;
    /* Le verdict d'une Expertise */
    const CR4 = [R.f3_pointes === 'Cassées', R.f3_fusions === 'Nombreuses', R.f3_amincissement === 'Marqué', R.f3_elasticite && R.f3_elasticite <= 2, jr && jr <= 2, R.f3_uniformite && R.f3_uniformite <= 2 && R.f3_fusions && R.f3_fusions !== 'Aucune'].filter(Boolean).length;
    const signes = Array.isArray(R.cuir_signes) ? R.cuir_signes.filter((x: any) => x !== 'Aucun') : [];
    const CR2 = [R.jauge_hydratation && R.jauge_hydratation <= 3, jc && jc <= 3, signes.length > 0, R.f3_pointes === 'Amincies', R.f3_fusions === 'Quelques-unes', R.f3_amincissement === 'Léger', R.f3_elasticite === 3, R.jauge_densite && R.jauge_densite <= 2].filter(Boolean).length;
    const vuF3 = ['f3_pointes', 'f3_fusions', 'f3_amincissement', 'f3_elasticite', 'f3_uniformite', 'jauge_racines', 'jauge_hydratation', 'jauge_cuir', 'jauge_densite'].some((id) => !vide(R[id]));
    if (fid === 'f3' && vuF3) {
      sug('f3_verdict', CR4 ? 'Restauration' : CR2 ? 'Soin' : 'Couronne saine');
      sug('f3_priorite', CR4 >= 2 || R.f3_elasticite === 1 || jr === 1 ? 'Urgent' : CR4 === 1 ? 'Ce mois' : 'À surveiller');
    }
    const maison = R.lavage_qui === 'La Maison' || R.lavage_qui === 'Les deux';
    const seule = R.lavage_qui === 'Elle-même' || R.lavage_qui === 'Les deux';
    const VIS: any = {
      lavage_maison: () => maison || echelle,
      f1_venue: () => venueReparer,
      f4_protocole: () => !echelle, f4_defaisage: () => depart, f4_cible: () => depart || has(veut, 'Plus de volume'),
      f4_trace: () => has(veut, 'Refaire le tracé') || R.f4_trace_actuel === 'Irrégulier' || R.f4_trace_actuel === 'Inexistant',
      f4_lachees: () => R.f4_rallonges === 'Se défont',
      lavage_sait: () => seule,
      f1_semaines: () => !vide(R.f1_echeance) && R.f1_echeance !== 'Aucune',
      f1_apporte: () => fid === 'f1' || depart, f1_tiges: () => desTiges && (fid === 'f1' || depart),
      f1_tige_taille: () => R.f1_apporte === 'La Maison les crée' && (fid === 'f1' || depart),
      f1_nat: () => plusLongues, f1_meches: () => plusLongues && R.f1_nat === 'Paquet entier',
      f4_meches: () => R.f4_nat === 'Paquet entier',
    };
    const visible = (ch: any) => !VIS[ch.id] || VIS[ch.id]();

    /* ── Ce que chaque réponse appelle ── */
    const ok = (s: any, v: any) => {
      if (s[0] === '*') return !vide(v);
      if (s[0] === 'in') {
        const hit = Array.isArray(v) ? s[1].some((o: any) => v.indexOf(o) >= 0) : s[1].indexOf(v) >= 0;
        if (!hit) return false;
        const q = s[2];
        if (!q) return true;
        if (q.lg) return q.lg.indexOf(lgi) >= 0;
        if (q.max) return (passage || locks) <= q.max;
        if (q.min) return (passage || locks) >= q.min;
        if (q.eq) return R[q.eq[0]] === q.eq[1];
        if (q.sans) return !has(v, q.sans);
        if (q.vieux) return !!(cl && cl.vapoVieux);
        return true;
      }
      const n = Number(v);
      if (!Number.isFinite(n)) return false;
      return s[0] === '<=' ? n <= s[1] : s[0] === '>=' ? n >= s[1] : n === s[1];
    };
    const SOCLE = ['lavage_qui', 'lavage_maison', 'f1_taille', 'f1_hesite', 'f1_deja', 'f1_texture', 'f1_volume', 'f1_etat', 'f1_nat', 'f1_meches', 'f1_apporte', 'f1_tige_taille', 'f4_nat', 'f4_meches', 'f4_protocole', 'f4_reprise', 'f4_deja', 'f5_reprise', 'f5_style', 'f5_reassort', 'f2_objectif'];
    const GRAV: any = { A: 4, B: 3, C: 2 };
    const ligne = (id: any, x: any) => {
      const o = LG[id]; const w = x.w || 0; const n = x.n || 1; const u = prix(id);
      return { id, e: o.e, k: o.e + '@' + w, nom: o.n, cl: o.cl, u, n, xof: o.ded ? 0 : u * n, ded: !!o.ded, w, g: x.g || 's', r: x.r || 'C', gr: x.gr || GRAV[x.r] || 1, p: x.p || '', src: x.src || '', th: o.th, cy: !!o.cy, inc: o.inc || null, ex: !!o.ex, pdt: o.t === 'p', st: o.st, m: (Array.isArray(o.m) ? o.m[lgi] : o.m) || 0, se: o.se || 0 };
    };
    const FIXATION_OFFERTE = 'fixation offerte';
    /* Pas de petite monnaie (Yéman, 30 décembre 2026) : un montant monte au 500 F supérieur. */
    const auCinqCents = (x: number) => Math.ceil(x / 500 - 1e-9) * 500;
    const cands: any[] = [];
    if (fam && pret) tous.forEach((ch: any) => {
      if (!visible(ch) || vide(R[ch.id])) return;
      (ch.d || []).forEach((d: any) => {
        if (d.f && d.f.indexOf(fid) < 0) return;
        if (!ok(d.s, R[ch.id])) return;
        /* Une ligne que le Catalogue ne porte plus n'est pas proposée */
        const cle = d.l === CREATION_DE_RUBIS ? creationVoulue : d.l;
        if (!LG[cle]) return;
        const n = d.q ? Math.max(0, Math.min(d.q === 'f1_tiges' ? 900 : 99, Math.round(R[d.q]) || 0)) : 1;
        if (!n) return;
        const c: any = ligne(cle, { w: d.w, g: d.g, r: d.r, p: d.p, src: ch.id, n });
        if (d.l === 'pr-cheveux-naturels') { c.nst = n; c.qd = n + ' paquet' + (n > 1 ? 's' : ''); c.p = c.qd; }
        if (d.l === 'NAT·FOR') { c.nst = 1; c.qd = 'Forfait'; c.p = 'Forfait · moins d’un paquet'; }
        /* La tige : comptée une à une. LA FIXATION N'EST JAMAIS UNE LIGNE (Yéman, 30 décembre 2026 : « Fixation et
           uniformisation sont mélangées. La Maison les crée, elle les apporte ») : elle les apporte, on les uniformise ; la
           Maison les crée, on paie leur création. Dans les deux cas la fixation est offerte et se dit SUR la ligne payée :
           retirée ou remise avec elle, elle ne reste jamais seule. */
        if (PRIX_PAR_TIGE.indexOf(d.l) >= 0) { c.qd = n + ' tige' + (n > 1 ? 's' : ''); c.p = (c.u ? fmt(c.u) + ' la tige' : 'Offerte') + ' · ' + FIXATION_OFFERTE; c.fix = true; c.xof = auCinqCents(c.u * n); }
        c.socle = d.r === 'A' && !c.cy && (c.w === 0 || c.g === 'm') && (SOCLE.indexOf(ch.id) >= 0 || c.th === 'poux');
        if (!c.socle && c.th === 'acte') c.th = 'suite';
        cands.push(c);
      });
    });
    /* ── Ce qu'une ligne contient vraiment : elle-même, ou les prestations de son forfait, chacune à sa semaine ── */
    const EMP: any = { 'sv-plt-40-c': 'Anti-casse', 'sv-plt-40-l': 'Anti-casse', 'sv-plt-10-c': 'Hydratation', 'sv-plt-20-m': 'Détox', 'sv-plt-20-l': 'Détox', 'ATL·III·COU·C': 'Couleur', 'sv-kids-couronne-cocon': 'Coiffure', 'sv-sowa-controle': 'Contrôle anti-poux', 'SOI·SOWA·J7': 'Contrôle anti-poux' };
    const eDe = (id: any) => (LG[id] ? LG[id].e : EMP[id] || id);
    const contenu = (l: any) => (l.inc ? l.inc.filter((x: any) => !x[2]).map((x: any) => ({ id: x[0], e: eDe(x[0]), w: l.w + x[1], u: prix(x[0]) })) : (l.ws || [l.w]).map((w: any) => ({ id: l.id, e: l.e, w, u: l.u })));
    const contient = (l: any, e: any) => contenu(l).some((x: any) => x.e === e);
    /* Ce qu'une ligne remplace, de proche en proche : le Pack Autonomie porte déjà la Séance Découverte */
    const RX: any = {};
    D.C.concat(D.F.reduce((a: any, f: any) => a.concat(f.bl), [])).forEach((b: any) => (b.ch || []).forEach((ch: any) => (ch.d || []).forEach((d: any) => { if (d.x) RX[d.l] = d.x; })));
    const remplace = (id: any) => { const out = []; let x = RX[id]; while (x && out.indexOf(x) < 0) { out.push(x); x = RX[x]; } return out; };

    /* L'Essentiel : l'acte, ses choix, ses préalables. Sur un même emplacement, la ligne la plus riche. */
    let A: any[] = [];
    cands.filter((c) => c.socle).forEach((c) => { const i = A.findIndex((l) => l.k === c.k); if (i < 0) A.push(c); else if (c.xof > A[i].xof) A[i] = c; });
    const acte = A.find((l) => l.e === 'Création' || l.e === 'Réparation' || l.e === 'Reprise') || A.find((l) => l.src === 'f2_objectif') || null;
    /* Ce que l'acte comprend déjà, lu au Catalogue : jamais revendu */
    const RET = 'sv-plt-50-ret-r-c';
    const PROT2 = ['ATL·IV·PROT', -1]; const PC3 = [['PLT·60·PC·C', -1], ['PLT·60·PC·M', -1], ['PLT·60·PC·L', -1]];
    const COMPRIS: any = {
      'ATL·I·VEK': { ids: [['PLT·10·M', 0], ['PLT·10·L', 0], [RET, -1]], dit: ['La préparation', 'Le soin hydratant à la pose', 'La sortie', 'La Retouche à 4 semaines'], prog: [[4, 'La Retouche']] },
      'ATL·IV·GBE·C': { ids: [['PLT·20·C', 0], ['PLT·40·M', 0], [RET, -1], PROT2].concat(PC3), dit: ['WÈWÈ™ puis GBÌGBÌ™', 'Votre plan de soin, trois mois', 'La Retouche à 4 semaines'], prog: [[4, 'La Retouche']] },
      'ATL·IV·GBP·C': { ids: [['PLT·10·M', 0], ['PLT·10·L', 0], [RET, -1]], dit: ['Votre bilan écrit', 'Deux Retouches en 6 semaines', 'Un DÀNDÀN™ entre les séances'], prog: [[3, 'La Retouche'], [6, 'La Retouche']] },
      'ATL·IV·ALA·C': { ids: [['PLT·40·M', 0], ['PLT·10·M', 0], ['PLT·10·L', 0], [RET, -1], ['PLT·50·STY·S', 0], PROT2].concat(PC3), dit: ['GBÌGBÌ™ et DÀNDÀN™ à chaque séance', 'Votre plan de soin, six mois', 'Deux Retouches, semaines 4 et 10', 'La coiffure de sortie'], prog: [[4, 'La Retouche'], [10, 'La Retouche']] },
      'ATL·II·E': { ids: [], dit: ['La coiffure de sortie'], prog: [] },
      'ATL·II·L': { ids: [], dit: ['La coiffure de sortie'], prog: [] },
    };
    COMPRIS['ATL·I·EXT'] = COMPRIS['ATL·I·VEK'];
    const RIEN_COMPRIS: any = { ids: [], dit: [], prog: [] };
    const cps = acte && COMPRIS[acte.id] ? COMPRIS[acte.id] : RIEN_COMPRIS;
    /* LE DÉTOX EST EN PLUS (Yéman, 23 décembre 2026) : « le shampoing WÈWÈ détox n'est pas inclus, il est en addition ». Chaque
       réparation porte sa ligne, à son prix ; aucune ne le dit compris. « Pas de détox sur la nouvelle création, tous les locks
       seront défaits » : le nouveau départ n'en porte pas. Une remise s'accorde sur le devis. */
    const sansDetox = (c: any) => ({ ids: c.ids.filter((x: any) => x[0] !== 'PLT·20·C'), dit: c.dit.map((t: any) => (t === 'WÈWÈ™ puis GBÌGBÌ™' ? 'GBÌGBÌ™' : t)), prog: c.prog });
    /* Entre des voies, ce qui est compris dépend de la voie : la réparation ou la création qu'elle porte */
    const DES_TIGES = ['Uniformisation', 'Tiges'];
    const estLaVoie = (l: any) => l.e === 'Réparation' || l.e === 'Création';
    const cpsDe = (ls: any) => { if (!echelle) return cps; const a = ls.find(estLaVoie); return a ? sansDetox(COMPRIS[a.id] || RIEN_COMPRIS) : RIEN_COMPRIS; };
    const comprisDans = (ls: any, c: any) => echelle && cpsDe(ls).ids.some((x: any) => x[0] === c.id && (x[1] < 0 || x[1] === c.w));
    const compris = (c: any) => cps.ids.some((x: any) => x[0] === c.id && (x[1] < 0 || x[1] === c.w));
    A = A.filter((l) => l === acte || !compris(l));
    const SHA = '8vx6ngqybx'; const TRO = 'prod-trousse-mnd'; const VAP = 'pr-vapo-hydra-mist-350-ml'; const RCH = 'ypz4xlx087';
    if (A.some((l) => l.id === TRO)) A = A.filter((l) => l.id !== SHA);
    /* Ce que l'écran dit « compris » : jamais ce que la proposition fait payer à côté */
    const comprisDit = (ls: any) => cpsDe(ls).dit.filter((t: any) => !(t === 'La préparation' && ls.some((l: any) => l.e === 'Préparation')) && !(t.indexOf('La Retouche') === 0 && ls.some((l: any) => l.inc && l.inc.some((x: any) => x[0] === RET))));

    /* ── L'horizon : une venue, trois mois, ou l'acte et sa suite ── */
    const bascule = fam === 'racines' || fam === 'soin';
    const hz = !fam ? 'venue' : !bascule ? 'suite' : S.horizon === 'venue' || S.horizon === 'trimestre' ? S.horizon : fam === 'soin' || R.f5_abonnement === 'Oui' ? 'trimestre' : 'venue';
    const venues: any[] = []; for (let w = 0; w <= 12; w += ry) venues.push(w);
    if (hz === 'trimestre' && fam === 'racines') A = A.map((l) => (l.g === 's' && l.w === 0 && !l.pdt && (l.e === 'Reprise' || l.e === 'Lavage') ? Object.assign({}, l, { ven: true, n: venues.length, xof: l.u * venues.length, ws: venues }) : l));
    const venSlots = A.filter((l) => l.ven).map((l) => l.e);

    /* ── Ajouter une ligne à une proposition : rend la nouvelle liste, ou rien si elle y est déjà payée ── */
    const tot = (ls: any) => ls.reduce((s: any, l: any) => s + l.xof, 0);
    const progDe = (ls: any) => ls.find((l: any) => l.cy) || null;
    const SOINS = ['Détox', 'Hydratation', 'Anti-casse', 'Protéines', 'Détox et hydratation'];
    const POSTC = (l: any) => l.id.indexOf('PLT·60·PC') === 0;
    const LAVS: any = { 'Détox': 'PLT·05·SIG·C', 'Hydratation': 'PLT·05·PRE·C' };
    const apres = (ls: any, c: any) => {
      if (hz === 'venue' && c.w > 0) return null;
      if (c.th === 'couleur' && has(R.f2_sensibilites, 'Colorants')) return null;
      if (ls.some((l: any) => (l.id === c.id && l.w === c.w) || remplace(l.id).indexOf(c.id) >= 0)) return null;
      /* Une venue d'entretien porte déjà son shampoing et sa reprise ; un soin offert ne se remplace ni ne se double. */
      if (['Reprise', 'Lavage'].indexOf(c.e) >= 0 && ls.some((l: any) => l.e === 'Entretien' && l.w === c.w)) return null;
      if (ls.some((l: any) => l.offert && l.w === c.w && l.e === c.e)) return null;
      const pg = progDe(ls);
      if (pg && venSlots.indexOf(c.e) >= 0) return null;
      /* Un soin « par trimestre » est déjà dans l'abonnement */
      if (pg && c.src === 'hydra_dernier' && contient(pg, 'Hydratation')) return null;
      const rc = remplace(c.id);
      const vieuxL = ls.find((l: any) => l.k === c.k) || null;
      if (vieuxL && (c.u <= vieuxL.u || (vieuxL.ven && c.inc))) return null;
      const neuf = Object.assign({}, c, { socle: false }, vieuxL && vieuxL.ven ? { n: vieuxL.n, xof: c.u * vieuxL.n, ven: true, ws: vieuxL.ws } : {});
      const cc = contenu(neuf);
      let out: any[] = [];
      for (let i = 0; i < ls.length; i++) {
        const l = ls[i];
        if (l === vieuxL) continue;
        if (rc.indexOf(l.id) >= 0) { if (l.ven || l.cy) return null; continue; }
        const h = cc.find((y: any) => contenu(l).some((x: any) => x.e === y.e && x.w === y.w));
        if (h) { if (!neuf.inc || l.inc || l.ven || (h.id !== l.id && h.u < l.u)) return null; continue; }
        out.push(l);
      }
      /* Le protocole après couleur, ou ses soins : jamais les deux */
      if (POSTC(c)) { if (out.some((l) => SOINS.indexOf(l.e) >= 0 && (l.socle || l.ven || l.gr >= 4))) return null; out = out.filter((l) => SOINS.indexOf(l.e) < 0); }
      if (SOINS.indexOf(c.e) >= 0 && out.some(POSTC)) return null;
      /* Un seul détox */
      if (cc.some((x: any) => x.e === 'Détox') && out.some((l) => contient(l, 'Détox'))) return null;
      /* Lavage approfondi ou détox, lavage au masque ou hydratation : l'un ou l'autre le même jour */
      const ws = neuf.ws || [c.w];
      if (Object.keys(LAVS).some((e) => LAVS[e] === c.id && out.some((l) => contenu(l).some((x: any) => x.e === e && ws.indexOf(x.w) >= 0)))) return null;
      const soins = cc.filter((x: any) => LAVS[x.e]);
      for (let i = 0; i < soins.length; i++) {
        const s = soins[i]; const lid = LAVS[s.e];
        if (pg && c.gr < 4 && contenu(pg).some((x: any) => x.id === lid && x.w === s.w)) return null;
        const j = out.findIndex((l) => l.id === lid && (l.ws || [l.w]).indexOf(s.w) >= 0);
        if (j < 0) continue;
        if (!out[j].socle) { const a = A.find((l) => l.k === out[j].k); if (a) out[j] = Object.assign({}, a); else out.splice(j, 1); }
        if (out[j] && out[j].id === lid && out[j].socle) { if (c.gr < 4) return null; if (!out[j].ven && LG['PLT·05·ESS·C']) out[j] = ligne('PLT·05·ESS·C', { w: s.w, g: 's', r: 'A', p: 'Lavage doux, avant le soin', src: out[j].src }); }
      }
      /* La brume neuve ou sa recharge ; la Trousse porte déjà le Shampoing */
      if ((c.id === VAP && out.some((l) => l.id === RCH)) || (c.id === RCH && out.some((l) => l.id === VAP))) return null;
      if (c.id === SHA && out.some((l) => l.id === TRO || (l.inc && l.inc.some((x: any) => x[0] === TRO)))) return null;
      if (c.id === TRO) out = out.filter((l) => l.id !== SHA);
      out.push(neuf);
      /* Le Catalogue d'abord : le 2 en 1 à la place du détox et de l'hydratation du même jour */
      const d = out.find((l) => l.id === 'PLT·20·C' && l.n === 1 && !l.ven);
      const h = d ? out.find((l) => l.id === 'PLT·10·M' && l.w === d.w && l.n === 1 && !l.ven) : null;
      if (d && h && LG['PLT·60·WD·C'] && prix('PLT·60·WD·C') < d.xof + h.xof) {
        const x: any = ligne('PLT·60·WD·C', { w: d.w, g: 's', r: d.gr >= h.gr ? d.r : h.r, gr: Math.max(d.gr, h.gr), p: h.p + ' · ' + d.p.charAt(0).toLowerCase() + d.p.slice(1), src: h.src });
        x.src2 = d.src; x.de = [d.id, h.id]; if (d.ajoute || h.ajoute) x.ajoute = true;
        out = out.filter((l) => l !== d && l !== h).concat([x]);
      }
      return out;
    };
    const coutDe = (ls: any, c: any) => { const x = apres(ls, c); return x ? tot(x) - tot(ls) : 0; };
    const peut = (ls: any, c: any) => coutDe(ls, c) > 0;

    /* ── Les besoins, du plus grave au plus léger ; leurs réponses, de la plus légère à la plus riche ── */
    const ORD = ['hydratation', 'cuir', 'nettoyer', 'casse', 'fibre', 'tenue', 'suite', 'lavage', 'vivifier', 'apprendre', 'nuit', 'maison', 'jour', 'eclat', 'couleur', 'intimite', 'fidelite'];
    const libres = cands.filter((c) => !c.socle && !c.cy && c.th !== 'fidelite');
    const comprises = libres.filter(compris);
    const appels: any[] = [];
    libres.filter((c) => !compris(c)).forEach((c) => { const i = appels.findIndex((x) => x.id === c.id && x.w === c.w); if (i < 0) appels.push(c); else if (c.gr > appels[i].gr) appels[i] = c; });
    if (fam && pret) {
      if (!appels.concat(A).some((c) => c.id === VAP || c.id === RCH) && !has(R.hydra_chez_elle, 'Vapo Hydra') && LG[VAP]) appels.push(ligne(VAP, { g: 'm', gr: 1, p: 'Hydrater entre deux venues' }));
      if (!appels.some((c) => c.th === 'nuit') && !A.some((l) => l.th === 'nuit') && R.f2_nuit !== 'Bonnet soie' && LG[lgi === 2 ? 'pr-bonnet-silk-xl' : 'pr-bonnet-en-soie-l']) appels.push(ligne(lgi === 2 ? 'pr-bonnet-silk-xl' : 'pr-bonnet-en-soie-l', { g: 'm', gr: 1, p: 'Protéger la nuit' }));
      /* Il faut toujours de quoi composer deux autres propositions */
      [['PLT·30·C', 's', 'Masser, stimuler la pousse'], [TRO, 'm', 'Son rituel, tout réuni'], ['PLT·10·L', 's', 'Nourrir après le soin']].forEach((x) => { if (LG[x[0]] && appels.filter((c) => peut(A, c)).length < 2 && !appels.some((c) => c.e === LG[x[0]].e)) { const c = ligne(x[0], { g: x[1], gr: 1, p: x[2] }); if (!compris(c) && peut(A, c)) appels.push(c); } });
    }
    const besoins: any[] = [];
    appels.forEach((c) => { let b = besoins.find((x) => x.th === c.th); if (!b) { b = { th: c.th, gr: 0, rep: [] }; besoins.push(b); } b.rep.push(c); b.gr = Math.max(b.gr, c.gr); });
    besoins.forEach((b) => b.rep.sort((x: any, y: any) => x.xof - y.xof));
    besoins.sort((a, b) => b.gr - a.gr || ORD.indexOf(a.th) - ORD.indexOf(b.th));
    const forts = besoins.filter((b) => b.gr >= 4);
    const cycles = cands.filter((c) => c.cy).filter((c, i, a) => a.findIndex((x) => x.id === c.id) === i);

    /* ── Composer une proposition : partir d'une base, prendre dans l'ordre ce qui tient dans la cible ── */
    /* Un programme prend la place de ce qu'il contient, jamais d'un choix plus riche que lui */
    const couverts = (ls: any, P: any) => { const cP = contenu(P); const cv = []; for (let i = 0; i < ls.length; i++) { const l = ls[i]; const h = cP.find((x: any) => x.e === l.e && x.w === l.w); if (!h) { if (l.ven) return []; continue; } if (h.id !== l.id && h.u < l.u) return []; cv.push(l); } return cv; };
    const repond = (ls: any, b: any) => b.rep.some((c: any) => c.gr >= 4 && ls.some((l: any) => (l.id === c.id && l.w === c.w) || (l.inc && l.inc.some((x: any) => x[0] === c.id)) || remplace(l.id).indexOf(c.id) >= 0));
    const compose = (depart: any, cible: any, tol: any, sansArret?: any) => {
      let ls = depart.map((l: any) => Object.assign({}, l));
      const t0 = tot(ls);
      const fini = () => !sansArret && tot(ls) > t0 && tot(ls) >= cible - tol;
      const tient = (c: any) => tot(ls) + coutDe(ls, c) <= cible + tol;
      if (hz !== 'venue' && !progDe(ls) && !sansArret) {
        let best: any = null;
        cycles.forEach((P) => { const cv = couverts(ls, P); if (!cv.length) return; const t = tot(ls) - tot(cv) + P.xof; if (t <= cible + tol && t > tot(ls) && (!best || t > best.t)) best = { P, cv, t }; });
        if (best) { ls = ls.filter((l: any) => best.cv.indexOf(l) < 0); if (best.P.inc.some((x: any) => x[0] === TRO)) ls = ls.filter((l: any) => l.id !== SHA && l.id !== TRO); ls.unshift(Object.assign({}, best.P, { sep: separement(best.P.id) })); }
      }
      besoins.forEach((b) => { if (fini()) return; const c = b.rep.slice().reverse().find((x: any) => peut(ls, x) && tient(x)); if (c) ls = apres(ls, c); });
      besoins.forEach((b) => b.rep.forEach((c: any) => { if (fini()) return; if (peut(ls, c) && tient(c)) ls = apres(ls, c); }));
      return ls;
    };
    const tA = tot(A);
    const tol = Math.max(0.08 * tA, 5000);
    let M: any[][] = [[], [], [], []];
    const deLaCreation = !echelle && fid === 'f1' && pret && !!LG[ENTRETIEN_DE_RUBIS] && A.some((l) => l.e === 'Création');
    const soinOffert = SOINS_OFFERTS.some((x) => x[0] === S.soinOffert && LG[x[0]]) ? S.soinOffert : SOINS_OFFERTS[0][0];
    const tousForts = (ls: any) => forts.every((b) => repond(ls, b));
    /* LES VOIES : chacune son geste, puis le même lavage et la même reprise. Ce que le geste comprend ne se repaie pas. */
    const VOIES: any[] = [
      ['Réparation douce', 'Douce', [['sv-finfin-legere', 'Réparation légère']]],
      ['Réparation complète', 'Complète', [['ATL·IV·GBE·C', 'Locks fragilisées à reconstruire']]],
      ['Reconstruction intensive', 'Intensive', [['ATL·IV·GBP·C', 'Locks très abîmées · deux séances comprises']]],
      ['Nouveau départ', 'Nouveau', [[R.f4_defaisage === 'Intégral' ? 'PLT·45·INT' : 'PLT·45·STD', 'Défaire avant de créer'], [creationVoulue, 'Nouveau tracé' + (R.f4_trace && R.f4_trace !== 'Libre' ? ' en ' + String(R.f4_trace).toLowerCase() : '') + ', ' + locksVoulues + ' locks']]],
    ];
    if (echelle && pret) {
      M = VOIES.map((x) => {
        if (!has(voies, x[0]) || !x[2].every((g: any) => LG[g[0]])) return [];
        const gestes = x[2].map((g: any) => { const l: any = ligne(g[0], { g: 's', r: 'A', p: g[1], src: 'f4_voies' }); if (l.e === 'Création') l.qd = locksVoulues + ' locks'; l.socle = true; return l; });
        if (LG['PLT·20·C'] && !gestes.some((l: any) => l.e === 'Création') && !A.some((l) => l.w === 0 && (l.id === 'PLT·20·C' || l.id === 'PLT·60·WD·C'))) gestes.push(ligne('PLT·20·C', { g: 's', r: 'A', p: 'Nettoyage des locks', src: 'f4_voies' }));
        /* La reprise se compte sur les locks qu'elle portera (Yéman, 23 décembre 2026 : « la reprise est un choix
           personnel ») : les nouvelles dans le nouveau départ, les siennes dans les réparations. Un prix convenu pour
           elle, ou gardé pour toutes, prime. */
        const surLesNouvelles = x[1] === 'Nouveau';
        const auVoulu = (l: any) => {
          const pv = (LG[l.id] || {}).pv;
          if (!surLesNouvelles || l.e !== 'Reprise' || !pv || typeof prixO[l.id] === 'number' || typeof prixM[l.id] === 'number') return Object.assign({}, l);
          const u = pv[lgi];
          return Object.assign({}, l, { u, xof: l.ded ? 0 : u * l.n });
        };
        return gestes.concat(A.filter((l) => !estLaVoie(l) && (DES_TIGES.indexOf(l.e) < 0 || gestes.some((g: any) => g.e === 'Création')) && l.e !== 'Défaisage' && !comprisDans(gestes, l)).map(auVoulu));
      });
    } else if (deLaCreation) {
      /* LES TROIS PROPOSITIONS D'UNE CRÉATION (Yéman, 30 décembre 2026) : « Essentiel c'est du VÈKPÈ seul, Confort c'est
         VÈKPÈ × GBÈJÍ », la Signature est le Confort et plus : six entretiens, et un soin offert un entretien sur deux. La
         création garde son prix ; seuls les entretiens, réglés d'avance, portent − 20 %. La Sur mesure se compose au-dessus. */
      const entretien = (w: number) => {
        const l = ligne(ENTRETIEN_DE_RUBIS, { w, g: 's', r: 'B', p: 'Shampoing et reprise', src: 'f1_taille' });
        const xof = auCinqCents(l.u * (1 - REMISE_D_AVANCE_PCT / 100));
        return Object.assign(l, { inc: null, av: true, brut: l.u, xof, rl: l.u - xof, remDit: '− ' + REMISE_D_AVANCE_PCT + '\u00A0%' });
      };
      const soin = (w: number) => {
        const l = ligne(soinOffert, { w, g: 's', r: 'C', p: 'Un entretien sur deux', src: 'f1_taille' });
        return Object.assign(l, { offert: true, brut: l.u, xof: 0, rl: l.u, remDit: 'offert' });
      };
      const B = A.concat([6, 12, 18].map(entretien));
      const C = B.concat([24, 30, 36].map(entretien), LG[soinOffert] ? [12, 24, 36].map(soin) : []);
      M = [A, B, C, compose(C, tot(C) * 1.2, 0, true)];
    } else if (fam && pret && A.some((l) => !l.pdt)) {
      let B = compose(A, tA * CIBLES_DE_RUBIS.confort, tol);
      if (tot(B) <= tA) { const c = appels.filter((x) => peut(A, x)).sort((x, y) => coutDe(A, x) - coutDe(A, y))[0]; if (c) B = apres(A, c); }
      const C1 = compose(B, tA * CIBLES_DE_RUBIS.signature, tol);
      const C2 = compose(A, tA * CIBLES_DE_RUBIS.signature, tol);
      const dansCible = (ls: any) => Math.abs(tot(ls) - tA * CIBLES_DE_RUBIS.signature) <= tol;
      let C = C1;
      if (tot(C2) > tot(B)) {
        if (!tousForts(C1) && tousForts(C2)) C = C2;
        else if (tousForts(C2) === tousForts(C1)) {
          if (!!progDe(C2) && !progDe(C1) && dansCible(C2)) C = C2;
          else if (!dansCible(C1) && Math.abs(tot(C2) - tA * CIBLES_DE_RUBIS.signature) < Math.abs(tot(C1) - tA * CIBLES_DE_RUBIS.signature)) C = C2;
        }
      }
      const Dm = compose(C, tot(C) * 1.2, 0, true);
      M = [A, B, C, Dm];
    }
    const base = M;

    /* ── Les propositions, après la main de l'équipe : retirer une ligne, en remettre une ── */
    const NOMS = ['Essentiel', 'Confort', 'Signature', 'Sur mesure'];
    /* LA « SUR MESURE » À LA MAIN (lot 5, 18 décembre 2026). La quatrième
       proposition part de ce que Rubis compose au-dessus de la Signature, puis
       la Maison y pose n'importe quelle ligne du Catalogue ou de la Gamme
       (`edits[3].libres`, « Ajuster » puis chercher) et en retire. « Envoyer 4 »
       la montre toujours ; faite à la main, elle part toujours, quel que soit
       le nombre envoyé (avec 3 : Essentiel, Confort, Sur mesure ; avec 2 :
       Essentiel, Sur mesure). Rubis ne la conseille jamais. */
    const SM = echelle ? -1 : 3;
    const edits = S.edits || {};
    const aDevis = !!fam && pret && (echelle ? M.some((ls) => ls.length > 0) : A.some((l) => !l.pdt));
    const cleDe = (c: any) => c.id + '@' + c.w;
    const ligneLibre = (id: any) => { const o = LG[id]; const c: any = ligne(id, { g: o.t === 'p' ? 'm' : 's', r: 'C', p: 'Ajouté par la Maison' }); c.ajoute = true; c.libre = true; return c; };
    const P0 = base.map((ls, i) => {
      const e = edits[i] || {}; const ret = e.ret || []; const aj = e.aj || []; const libres = e.libres || [];
      let out = ls.map((l: any) => (ret.indexOf(l.k) < 0 ? l : l.de && acte && l.de.indexOf(acte.id) >= 0 ? A.find((x) => x.k === acte.k) : null)).filter(Boolean);
      aj.forEach((key: any) => { const c = appels.find((x) => cleDe(x) === key); const nx = c && apres(out, Object.assign({}, c, { ajoute: true })); if (nx) out = nx; });
      libres.forEach((id: any) => { if (!LG[id]) return; const nx = apres(out, ligneLibre(id)); if (nx) out = nx; });
      return out;
    });
    /* DÉFAIRE UN JOUR, CRÉER UN AUTRE (Yéman, 23 décembre 2026) : « s'il y a défaisage, c'est sur une journée et la création
       sur une autre journée ». Le lavage reste avec le défaisage ; la création et ce qui l'accompagne vont à la venue suivante
       (semaine 1, le jour se choisit au Carnet), et ce qui suivait la création se décale d'autant.
       `k` et `w0` gardent la place d'origine : « Ajuster » retrouve ses lignes. */
    /* L'ORDRE DES GESTES (Yéman, 23 décembre 2026) : « c'est toujours le shampoing d'abord, réparation et ensuite la reprise de
       racine ». Une nouvelle création : défaisage, shampoing, création, reprise. Le reste suit, à sa place. */
    const ORDRE_DES_GESTES = ['Défaisage', 'Lavage', 'Détox', 'Détox et hydratation', 'Épure', 'Réparation', 'Création', 'Uniformisation', 'Tiges', 'Reprise'];
    const dansLOrdre = (ls: any[]) => {
      if (!ls.some((l) => l.e === 'Réparation' || l.e === 'Défaisage')) return ls;
      const rang = (l: any) => { const n = ORDRE_DES_GESTES.indexOf(l.e); return n < 0 || l.g === 'm' || (l.w > 0 && !l.autreJour) ? 99 : n; };
      return ls.map((l, n) => ({ l, n })).sort((a, b) => rang(a.l) - rang(b.l) || a.n - b.n).map((x) => x.l);
    };
    const ouvreParUnDefaisage = (ls: any) => ls.some((l: any) => l.e === 'Défaisage' && l.w === 0)
      && ls.some((l: any) => l.w === 0 && (l.e === 'Création' || (l.inc && l.inc.some((x: any) => eDe(x[0]) === 'Création'))));
    /* LA REMISE PAR LIGNE (Yéman, 23 décembre 2026) : « si je veux donner une remise de 50 % au WÈWÈ Détox, je fais
       comment ? ». Elle se tape sur la ligne, en pourcentage ou en francs, et suit la prestation dans chaque proposition où
       elle paraît, comme un prix « pour elle ». Le net d'un pourcentage monte au 500 F supérieur, comme la remise du devis ;
       une ligne « à chaque venue » la prend sur chaque venue. Au-delà de 49 % (L36), la direction seule : sans elle, la ligne
       garde son prix et le dit. La ligne garde son brut (`brut`) et sa remise en francs (`rl`) : la pièce les écrit tels quels. */
    const remises = S.remises || {};
    const TROP_LIGNE = `Plus de ${REMISE_SANS_LA_DIRECTION_PCT} % : la direction accorde.`;
    const litLaRemise = (t: any) => { const m = /^([0-9]+(?:[.,][0-9]+)?)(%|F|FCFA)?$/i.exec(String(t || '').trim().replace(/\s/g, '')); if (!m) return null; const v = Number(m[1].replace(',', '.')); return v > 0 ? { v, pct: m[2] ? m[2].toUpperCase() === '%' : v <= 100 } : null; };
    const remiseSur = (t: any, r: any) => (!(t > 0) ? 0 : r.pct ? t - Math.min(t, Math.ceil((t - (t * r.v) / 100) / 500 - 1e-9) * 500) : Math.min(t, Math.round(r.v)));
    const tropPourLaLigne = (t: any, r: any) => !ctx.direction && (r.pct ? r.v > REMISE_SANS_LA_DIRECTION_PCT : Math.round(r.v) > Math.floor((t * REMISE_SANS_LA_DIRECTION_PCT) / 100));
    const avecLaRemise = (l: any) => {
      const r = litLaRemise(remises[l.id]);
      if (!r || l.ded || !(l.xof > 0)) return l;
      /* Un entretien réglé d'avance a déjà ses − 20 % : la remise tapée s'y ajoute, le brut reste le prix du Catalogue. */
      const brut = l.brut ?? l.xof; const avant = l.rl || 0; const base = l.ven ? l.u : l.xof;
      if (tropPourLaLigne(base, r)) return Object.assign({}, l, { remNon: TROP_LIGNE });
      const sienne = l.ven ? l.n * remiseSur(l.u, r) : remiseSur(l.xof, r); const rl = avant + sienne;
      if (!(sienne > 0)) return l;
      if (avant && !ctx.direction && rl > Math.floor((brut * REMISE_SANS_LA_DIRECTION_PCT) / 100)) return Object.assign({}, l, { remNon: TROP_LIGNE });
      return Object.assign({}, l, { brut, rl, xof: brut - rl, remDit: (avant ? l.remDit + ' puis ' : '') + (r.pct ? '− ' + String(r.v).replace('.', ',') + '\u00A0%' : '− ' + fmt(l.ven ? sienne / l.n : sienne) + (l.ven ? ' la venue' : '')) });
    };
    const P: any[][] = P0.map((ls) => dansLOrdre(!ouvreParUnDefaisage(ls) ? ls : ls.map((l: any) => (
      l.ded || l.g === 'm' || (l.w === 0 && ['Défaisage', 'Lavage', 'Détox', 'Détox et hydratation'].indexOf(l.e) >= 0) ? l
        : Object.assign({}, l, { w: l.w + 1, w0: l.w, autreJour: l.w === 0 })))).map(avecLaRemise));
    const aMain = (i: any) => { const e = edits[i] || {}; return !!((e.ret || []).length || (e.aj || []).length || (e.libres || []).length); };
    const surMesureMain = aDevis && aMain(SM);
    const T = P.map(tot);
    const nEnv = S.env === 2 || S.env === 4 ? S.env : 3;
    const dist: any[] = [];
    if (aDevis) P.forEach((ls, i) => { if (echelle) { if (ls.length) dist.push(i); } else if (!dist.length || T[i] > T[dist[dist.length - 1]] || (i === SM && (surMesureMain || nEnv === 4))) dist.push(i); });
    const finDit = (x: any) => { const d = new Date(ctx.maintenant); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + x.j); return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + x.h; };
    const promo = cl && cl.promo ? cl.promo : null;
    const gain = (x: any) => '−\u00A0' + (x.pct ? String(x.pct).replace('.', ',') + '\u00A0%' : fmt(x.xof));
    const nettoie = (t: any) => t.normalize('NFD').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const remTxt = String(S.rem || '').trim();
    const remNum = /^([0-9]+(?:[.,][0-9]+)?)(%|F|FCFA)?$/i.exec(remTxt.replace(/\s/g, ''));
    const TROP = `Plus de ${REMISE_SANS_LA_DIRECTION_PCT} % : la direction accorde.`;
    let rem: any = null; let remNon = '';
    if (remNum) {
      const enPct = remNum[2] ? remNum[2] === '%' : Number(remNum[1].replace(',', '.')) <= 100; const lu100 = Number(remNum[1].replace(',', '.')); const v = enPct ? Math.min(100, lu100) : lu100;
      if (!ctx.direction && v > 0 && (enPct ? v > REMISE_SANS_LA_DIRECTION_PCT : dist.length > 0 && v > Math.floor((T[dist[0]] * REMISE_SANS_LA_DIRECTION_PCT) / 100))) remNon = TROP;
      else if (v > 0) rem = enPct ? { pct: v, nom: 'Remise · ' + String(v).replace('.', ',') + ' %' } : { xof: Math.round(v), nom: 'Remise' };
    } else if (nettoie(remTxt).length >= 6) {
      /* Un code tapé : le Trône dit s'il existe, à qui il est, et s'il court encore */
      const vu: any = ctx.lisLeCode(nettoie(remTxt), cl);
      if (!vu) remNon = 'Ce code n’existe pas dans la Maison.';
      else if (!vu.aElle) remNon = 'Ce code appartient à une autre cliente.';
      else if (vu.promo.j < 0) remNon = 'Ce code a expiré : ' + finDit(vu.promo) + '.';
      else rem = Object.assign({ nom: 'Code ' + vu.promo.code }, vu.promo);
    }
    /* Le net monte au 500 F supérieur, comme toutes les remises en pourcentage du Trône */
    const remiseDe = (t: any) => (!rem || !t ? 0 : rem.pct ? t - Math.min(t, Math.ceil((t - (t * rem.pct) / 100) / 500 - 1e-9) * 500) : Math.min(t, rem.xof));
    const rangs = (() => {
      if (echelle) return dist.map((_x, j) => j);
      const iSM = dist.indexOf(SM);
      if (surMesureMain && iSM >= 0) return dist.filter((i) => i !== SM).slice(0, Math.max(1, nEnv - 1)).map((i) => dist.indexOf(i)).concat([iSM]);
      return nEnv === 2 && dist.length >= 3 ? [0, 2] : dist.slice(0, nEnv).map((x, j) => j);
    })();
    const E = rangs.map((r, j) => ({ i: dist[r], j, r, nom: echelle ? VOIES[dist[r]][0] : dist[r] === SM ? NOMS[SM] : NOMS[r], ls: P[dist[r]], t: T[dist[r]], brut: P[dist[r]].reduce((s: any, l: any) => s + (l.rl ? l.brut : l.xof), 0), rem: remiseDe(T[dist[r]]), net: T[dist[r]] - remiseDe(T[dist[r]]) }));
    const repondTout = (ls: any) => forts.every((b) => repond(ls, b));
    let cons = -1;
    if (E.length && echelle) {
      /* Un autre tracé ou plus de locks : seul un nouveau départ les donne. Sinon, la voie que les dégâts appellent. */
      const iVoie = depart && aRefaire ? 3 : Math.min(pi, 2);
      const vue = E.find((p) => p.i === iVoie);
      cons = vue ? vue.j : E.length - 1;
    } else if (E.length && deLaCreation) {
      /* Une création : le Confort, VÈKPÈ™ × GBÈJÍ™ ; envoyé à deux, celle d'après l'Essentiel. */
      cons = (E.find((p) => p.i === 1) || E.filter((p) => p.i !== SM).slice(-1)[0]).j;
    } else if (E.length) {
      const pool = E.filter((p) => p.i !== SM);
      const juste = forts.length ? pool.find((p) => repondTout(p.ls)) : null;
      /* Aucune ne répond à tout : celle qui répond au plus de besoins forts, la plus complète à égalité */
      const couvre = (p: any) => forts.filter((b) => repond(p.ls, b)).length;
      cons = juste ? juste.j : pool.length > 1 ? (forts.length ? pool.reduce((m, p) => (couvre(p) >= couvre(m) ? p : m), pool[0]).j : 1) : 0;
    }
    const choix = Number.isInteger(S.choix) && S.choix >= 0 && S.choix < E.length ? S.choix : null;
    const vueJ = choix != null ? choix : cons;
    const LV = vueJ >= 0 && E[vueJ] ? E[vueJ].ls : [];
    /* La création est à une autre journée que le défaisage : la venue « 1 » se dit « un autre jour », jamais une date inventée */
    const deuxJours = LV.some((l: any) => l.autreJour);
    const autre = (w: any) => deuxJours && w === 1;
    const TV = vueJ >= 0 && E[vueJ] ? E[vueJ].t : 0;
    /* L'ACOMPTE À SA MAIN (26 décembre 2026) : 30 % sans rien toucher ; sinon le taux posé pour CE devis (un entier de
       0 à 100, `S.acomptePct`), le même partout (l'écran, son téléphone, le PDF, le suivi, le rendez-vous). La formule est
       celle de sa page (`acompteAttendu` : total × taux / 100, arrondi), pour que les deux disent le même franc. */
    const acomptePct = Number.isInteger(S.acomptePct) && S.acomptePct >= 0 && S.acomptePct <= 100 ? S.acomptePct : ACOMPTE_PAR_DEFAUT_PCT;
    const acompteDe = (t: any) => Math.round((Math.max(0, t) * acomptePct) / 100);
    const acompteDit0 = acomptePct ? 'Acompte · ' + acomptePct + ' %' : 'Aucun acompte';
    /* LE NOUVEAU PROJET DÉDUIT SA CONSULTATION (Yéman, 23 décembre 2026) : « il ne faut pas oublier de déduire le prix de la
       consultation ». Une création, ou un nouveau départ : la consultation trouvée à l'agenda se déduit d'elle-même. Un toucher
       la retire (elle n'a pas été réglée). C'est celle qu'elle a prise qui compte, même venue pour réparer. */
    const prise = Math.max(0, Math.round(Number(ctx.consultationPrise) || 0));
    const nouveauProjet = fid === 'f1' || depart;
    const KOKO = nouveauProjet && prise ? prise : ctx.consultation ? Math.max(0, Math.round(ctx.consultation(fid) || 0)) : fid === 'f1' ? 15000 : fid && fid !== 'f5' ? 10000 : 0;
    const kokoAuto = nouveauProjet && prise > 0;
    /* LA CONSULTATION NE SE DÉDUIT QUE DU NOUVEAU DÉPART (Yéman, 23 décembre 2026 : « à défalquer sur la proposition 4
       uniquement »). Dans une échelle de voies, réparer n'est pas un nouveau projet : la consultation réglée se déduit de la
       seule voie « Nouveau départ » (i === 3), jamais d'une réparation. Sans cette voie, rien ne se déduit et le bouton se tait. */
    const kokoPossible = !echelle || depart;
    const koko = (S.koko ?? kokoAuto) && KOKO && kokoPossible ? KOKO : 0;
    const deduitPour = (p: any) => (!p || (echelle && p.i !== 3) ? 0 : Math.min(koko, Math.max(0, p.net)));

    /* ── Les jours : jamais un dimanche, ni le 25 décembre, ni du 1er au 5 janvier ; le lundi en décembre seulement ── */
    const AUJ = new Date(ctx.maintenant); AUJ.setHours(12, 0, 0, 0);
    const jourDit = (d: any) => d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
    const ferme = (d: any) => !!ctx.ferme(d);
    const dans = (n: any, de?: any) => { const d = new Date(de || AUJ); d.setDate(d.getDate() + n); let g = 0; while (ferme(d) && g < 12) { d.setDate(d.getDate() + 1); g++; } return d; };
    const loin = Math.max(0, Math.min(3, S.loin || 0));
    /* Les places : trois au plus, lues à l'agenda par le Trône pour cette demande */
    const demandePlaces = { loin, essai: A.some((l) => l.ded) };
    const LIBRES: any[] = (ctx.places(demandePlaces, dans) || []).slice(0, 3);
    const PLACES: any[] = LIBRES.map((p) => p.d);
    const HEURES: any[] = LIBRES.map((p) => p.h);
    const dateI = (S.date === 0 || S.date === 1 || S.date === 2) && LIBRES[S.date] ? S.date : null;
    const place = dateI != null ? PLACES[dateI] : null;
    /* LES VENUES POSÉES AU CARNET (Yéman, 23 décembre 2026 : « samedi pour le défaisage, lundi pour la création, la Retouche
       comprise le 8 janvier ») : une venue posée dit son jour et son heure ; une venue calculée dit « dans N semaines ». */
    const dateIso = (iso: any) => { const d = new Date(+String(iso).slice(0, 4), +String(iso).slice(5, 7) - 1, +String(iso).slice(8, 10), 12); return isNaN(d.getTime()) ? null : d; };
    const POSEES: any[] = (ctx.venuesPosees || []).filter((p: any) => p && /^\d{4}-\d{2}-\d{2}$/.test(String(p.iso || '')) && dateIso(p.iso));
    const poseeDe = (w: any, retouche?: any) => POSEES.find((p: any) => (retouche ? p.retouche : !p.retouche && Number(p.semaine) === w)) || null;
    /* La séance posée au Carnet passe avant la place choisie à la consultation : son jour et son heure sont les vrais. */
    const posee0 = poseeDe(0); const d0 = posee0 ? dateIso(posee0.iso) : null;
    const placeAuCarnet = d0 || place; const heureSe = d0 ? posee0.heure : HEURES[dateI];
    const relanceJour = jourDit(dans(3)) + ', 10 h';
    /* « refuse » (26 décembre 2026) : la décision finale. Elle a dit non : le devis se ferme, refusé, et personne ne la relance. */
    const issue = S.issue === 'choisit' || S.issue === 'reflechit' || S.issue === 'plus_tard' || S.issue === 'refuse' ? S.issue : null;

    /* ── Dire une ligne ── */
    const semainesDe = (inc: any) => inc.map((x: any) => x[1]).filter((w: any, i: any, a: any) => a.indexOf(w) === i).length;
    const venuesDe = (inc: any) => { const r = inc.filter((x: any) => eDe(x[0]) === 'Reprise').length; return semainesDe(inc) + ' venues' + (r ? ', dont ' + r + ' reprise' + (r > 1 ? 's' : '') : ''); };
    const prixDit = (l: any) => (l.ded ? 'Déduit' : l.offert ? 'Offert' : tigeOfferte(l) ? 'Offerte' : nb(l.xof));
    const tigeOfferte = (l: any) => !l.xof && DES_TIGES.indexOf(l.e) >= 0;
    const grp = (l: any) => (l.g === 'm' ? 2 : l.w > 0 ? 1 : 0);
    const GT = [hz === 'trimestre' && fam === 'racines' ? 'Les venues' : 'La séance', 'Ensuite', 'Chez vous'];
    const qDe = (l: any) => (l.qd ? ' · ' + l.qd : l.n > 1 ? ' × ' + l.n : ''); const nomDe = (l: any) => l.nom + (l.qd ? '' : qDe(l)); const bes = (l: any) => l.nst || l.n; const nomSt = (l: any, q: any) => (l.nst ? 'paquet' + (q > 1 ? 's' : '') + ' de cheveux naturels' : l.nom);
    const stockDit = (l: any) => { if (!l.pdt || typeof l.st !== 'number') return ''; const manque = Math.max(0, bes(l) - l.st); return manque ? (l.st ? l.st + ' en stock · ' : '') + manque + ' à commander' : ''; };
    /* La remise d'une ligne se dit sous elle : « 22 000 F − 50 % » ; refusée, la raison s'y lit. */
    /* LES VENUES RÉGLÉES D'AVANCE SE LISENT EN UNE LIGNE (30 décembre 2026) : « GBÈJÍ™ Essentiel × 3 · semaines 6, 12 et 18 ».
       En ajustant, chacune reprend la sienne. */
    const semainesDites = (ws: any[]) => 'semaines ' + ws.slice(0, -1).join(', ') + ' et ' + ws[ws.length - 1];
    const regroupe = (ls: any[]) => ls.reduce((out: any[], l: any) => {
      const i = l.av || l.offert ? out.findIndex((x) => x.id === l.id && !!x.av === !!l.av && !!x.offert === !!l.offert) : -1;
      if (i < 0) { out.push(l); return out; }
      const x = out[i];
      out[i] = Object.assign({}, x, { n: x.n + l.n, xof: x.xof + l.xof, brut: x.brut + l.brut, rl: x.rl + l.rl, semaines: (x.semaines || [x.w]).concat([l.w]) });
      return out;
    }, []);
    const remiseDite = (l: any) => (l.offert ? 'offert' : l.rl ? fmt(l.brut) + ' ' + l.remDit : l.remNon || '');
    const sousDe = (l: any, barre?: any) => [l.cy ? venuesDe(l.inc) + ' · au lieu de ' + fmt(separement(l.id)) : l.ded ? 'Avant la création · ' + fmt(l.u) + ', déduits sous 45 jours' : l.p, barre && l.rl && !l.remNon ? '' : remiseDite(l), l.semaines ? semainesDites(l.semaines) : l.autreJour ? 'un autre jour' : l.w ? 'dans ' + l.w + ' semaines' : '', l.ven ? 'à chaque venue' : '', l.av && barre ? 'à régler d’avance' : '', stockDit(l), l.ex ? 'prix d’exemple' : ''].filter(Boolean).join(' · ');
    const clairDe = (ls: any) => regroupe(ls).map((l: any) => maj(l.cl) + qDe(l) + (l.offert ? ' · offert' : '')).join(' · ');
    const minutes = (ls: any) => ls.filter((l: any) => !l.pdt && !l.ded && l.w === 0).reduce((s: any, l: any) => s + (l.m || 0), 0);
    const suitesDe = (ls: any) => ls.filter((l: any) => l.inc && l.w === 0).reduce((a: any, l: any) => a.concat(l.inc.map((x: any) => x[1])), []).filter((w: any, i: any, a: any) => w > 0 && a.indexOf(w) === i).length;
    const portent = (ls: any, id: any) => ls.some((l: any) => (l.id === id && l.w === 0) || (l.inc && l.inc.some((x: any) => x[0] === id)));
    const dureeDit = (ls: any) => { const m = minutes(ls); if (!m) return ''; const h = Math.floor(m / 60); const r = m % 60; return (h ? h + ' h' + (r ? ' ' + (r < 10 ? '0' : '') + r : '') : r + ' min') + (acte && acte.se > 1 && !(acte.e === 'Création' && ci === 0) && portent(ls, acte.id) ? ' · en ' + acte.se + ' séances' : '') + (suitesDe(ls) ? ' · puis ' + suitesDe(ls) + ' venue' + (suitesDe(ls) > 1 ? 's' : '') : ''); };
    const estActe = (l: any) => (echelle ? estLaVoie(l) : !!acte && (l.k === acte.k || l.cy));

    /* ── Ce qui reste à prévoir : appelé par le constat, dans aucune proposition envoyée ── */
    const clesEnvoi: any[] = []; E.forEach((p) => p.ls.forEach((l) => { if (clesEnvoi.indexOf(l.k) < 0) clesEnvoi.push(l.k); }));
    const couvertParProg = (c: any) => E.some((p) => p.ls.some((l) => remplace(l.id).indexOf(c.id) >= 0 || (l.inc && l.inc.some((x: any) => eDe(x[0]) === c.e)) || (POSTC(c) && SOINS.indexOf(l.e) >= 0) || (POSTC(l) && SOINS.indexOf(c.e) >= 0) || (c.id === SHA && l.id === TRO)));
    const deja = (c: any) => clesEnvoi.indexOf(c.k) >= 0 || E.some((p) => p.ls.some((l) => l.de && l.de.indexOf(c.id) >= 0)) || couvertParProg(c);
    /* « Avoir l'option de retirer les à prévoir et laisser au besoin » (Yéman,
       23 décembre 2026) : ce qu'elle retire sort de la liste, du devis envoyé
       et du bilan ; il se remet d'un toucher tant que la fiche est ouverte. */
    const retires: any[] = Array.isArray(S.prevoirRetires) ? S.prevoirRetires : [];
    const aPrevoirL: any[] = []; const retiresL: any[] = [];
    if (aDevis) appels.filter((c) => !deja(c)).sort((a, b) => b.gr - a.gr || a.w - b.w).forEach((c) => {
      if (retires.indexOf(c.e) >= 0) { if (!retiresL.some((x) => x.e === c.e)) retiresL.push(c); return; }
      if (!aPrevoirL.some((x) => x.e === c.e) && aPrevoirL.length < 5) aPrevoirL.push(c);
    });
    const retirePrevu = (c: any) => ctx.pose({ prevoirRetires: retires.filter((e) => e !== c.e).concat([c.e]), envoye: false });
    const remetsPrevu = (c: any) => ctx.pose({ prevoirRetires: retires.filter((e) => e !== c.e), envoye: false });
    const forfaitsL = aDevis ? cycles.filter((c) => !E.some((p) => p.ls.some((l) => l.id === c.id))) : [];
    const fidelite = aDevis && cands.find((c) => c.th === 'fidelite');

    /* Un client : les mots s'accordent */
    const homme = !!cl && cl.civ.indexOf('Monsieur') === 0;
    const GN = [['Elle-même', 'Lui-même'], ['Sait laver seule', 'Sait laver seul'], ['pour elle seule', 'pour lui seul'], ['Chez elle', 'Chez lui'], ['chez elle', 'chez lui'], ['Être suivie', 'Être suivi'], ['être suivie', 'être suivi'], ['Elle choisit', 'Il choisit'], ['Elle réfléchit', 'Il réfléchit'], ['Elle prend', 'Il prend'], ['Revenue à temps', 'Revenu à temps'], ['Déçue', 'Déçu'], ['Ravie', 'Ravi'], ['Elle l’a', 'Il l’a'], ['elle paie', 'il paie'], ['Elle paie', 'Il paie'], ['Elle pose', 'Il pose']];
    const gn = (t: any) => (homme && typeof t === 'string' ? GN.reduce((s, x) => s.split(x[0]).join(x[1]), t) : t);

    /* ── Écrire dans l'état ── */
    const RAZ = { issue: null, choix: null, date: null, motif: null, envoye: false };
    /* Changer l'origine de ses tiges repart d'une ligne entière : un retrait fait sur l'autre réponse ne la cache plus. */
    const sansRetraitDeTiges = () => Object.fromEntries(Object.entries(edits).map(([i, e]: [string, any]) => [i, Object.assign({}, e, { ret: ((e && e.ret) || []).filter((k: any) => DES_TIGES.indexOf(String(k).split('@')[0]) < 0) })]));
    const repondre = (id: any, v: any) => ctx.pose(Object.assign({}, RAZ, id === 'f1_apporte' ? { edits: sansRetraitDeTiges() } : {}, { rep: Object.assign({}, rep, { [id]: v }), dernier: id, avant: aDevis ? E.map((p) => p.t) : null }));
    const poseLocks = (n: any) => ctx.pose(Object.assign({}, RAZ, { locks: Math.max(0, Math.min(900, Math.round(n) || 0)) || null, recompte: true, dernier: 'locks', avant: aDevis ? E.map((p) => p.t) : null }));
    const poseEdit = (i: any, f: any, plus?: any) => { const e = edits[i] || {}; const nx = f({ ret: (e.ret || []).slice(), aj: (e.aj || []).slice(), libres: (e.libres || []).slice() }); ctx.pose(Object.assign({}, RAZ, { edits: Object.assign({}, edits, { [i]: nx }), dernier: null, avant: null }, plus || {})); };
    const NUL = ['Aucun', 'Aucune', 'Rien'];
    const bascM = (id: any, o: any) => { const cur = Array.isArray(R[id]) ? R[id].slice() : []; let nx; if (NUL.indexOf(o) >= 0) nx = cur.indexOf(o) >= 0 ? [] : [o]; else { nx = cur.filter((x) => NUL.indexOf(x) < 0); const i = nx.indexOf(o); if (i >= 0) nx.splice(i, 1); else nx.push(o); } repondre(id, nx); };

    /* ── Ce que chaque réponse devient : au devis, à prévoir, au bilan ── */
    const VAL_CLIENTE: any = { f3_maturite: { Jeunes: 'jeunes', 'En cours': 'en formation', 'Mûres': 'mûres' }, f1_longueur_voulue: { 'La sienne': 'la vôtre', 'Plus longues': 'plus longues' }, lavage_qui: { 'La Maison': 'à la Maison', 'Elle-même': 'chez vous', 'Les deux': 'à la Maison et chez vous' } };
    const GARDE = ['lavage_maison', 'f4_protocole', 'f4_reprise', 'f5_reprise', 'f5_reassort', 'f2_produits', 'hydra_chez_elle'];
    const SI: any = { lavage_sait: 'Non', f1_hesite: 'Oui', f2_casse: 'Oui', f2_rituel: 'Oui', f5_evolution: 'Oui', f5_abonnement: 'Oui', photos: 'Oui', f1_deja: 'À défaire' };
    const bilanDe = (ch: any) => {
      const v = R[ch.id];
      if (!ch.b || vide(v)) return '';
      if (SI[ch.id] && v !== SI[ch.id]) return '';
      if (ch.id === 'lavage_maison' && !maison) return '';
      if (ch.id === 'f4_souhaits' && Array.isArray(v)) { const DS: any = { 'Garder ses locks': 'garder vos locks', 'Plus de volume': 'plus de volume', 'Refaire le tracé': 'refaire le tracé', 'Des locks de même taille': 'des locks de même taille' }; return 'Vos souhaits : ' + v.map((x) => DS[x] || x).join(', '); }
      if (ch.id === 'f2_produits' && Array.isArray(v)) { const v2 = v.filter((x) => NUL.indexOf(x) < 0); const stop = v2.indexOf('Cires, gels') >= 0; const gardes = v2.filter((x) => x !== 'Cires, gels').map((x) => (x === 'Gamme MND' ? x : x.toLowerCase())); return [gardes.length ? 'Vos produits : ' + gardes.join(', ') : '', stop ? 'À arrêter : cires, gels' : ''].filter(Boolean).join(' · '); }
      if (ch.id === 'f4_origine' && Array.isArray(v)) { const OR: any = { Tension: 'la tension', Chimie: 'un produit chimique', 'Entretien espacé': 'l’entretien espacé', Casse: 'la casse' }; const o = v.map((x) => OR[x]).filter(Boolean); return o.length ? 'D’où cela vient : ' + o.join(', ') : ''; }
      if (ch.id === 'cuir_signes' && Array.isArray(v)) { const v2 = v.filter((x) => NUL.indexOf(x) < 0); if (!v2.length) return ''; const dits = v2.filter((x) => x !== 'Odeur' && x !== 'Poux').map((x) => x.toLowerCase()); return 'Votre cuir chevelu : ' + dits.concat(dits.length < v2.length ? ['à assainir'] : []).join(', '); }
      if (typeof v === 'string' && ['Aucun', 'Aucune', 'Jamais', 'Rien'].indexOf(v) >= 0 && ch.b.indexOf('{valeur}') >= 0) return '';
      if (ch.id === 'f4_couleur' && v === 'Non') return '';
      if (/_nat$/.test(ch.id)) return v === 'Forfait' ? 'Cheveux naturels : le forfait' : '';
      if (/_meches$/.test(ch.id)) return 'Cheveux naturels : ' + v + ' paquet' + (v > 1 ? 's' : '');
      if (ch.id === 'f1_echeance' && (v === 'Aucune' || !R.f1_semaines)) return v === 'Aucune' ? '' : 'Échéance : ' + String(v).toLowerCase();
      if (Array.isArray(v) && v.length === 1 && NUL.indexOf(v[0]) >= 0 && ch.b.indexOf('{valeur}') >= 0) return '';
      let dit = Array.isArray(v) ? v.join(', ') : String(v);
      if (VAL_CLIENTE[ch.id]) dit = VAL_CLIENTE[ch.id][v] || dit; else if (GARDE.indexOf(ch.id) < 0) dit = dit.toLowerCase();
      return gn(ch.b).replace('{valeur}', gn(dit)).replace('{locks}', locks || '').replace('{longueur}', aLg ? LNOM[lgi] : '').replace('{calibre}', locks ? CAL[ci][0] : '').replace('{f1_semaines}', R.f1_semaines || '');
    };
    const echoDe = (ch: any) => {
      const miens = cands.filter((c) => c.src === ch.id);
      const dedans: any[] = []; const dehors: any[] = []; let comp = false;
      miens.forEach((c) => {
        if (compris(c)) { comp = true; return; }
        const y = E.some((p) => p.ls.some((l: any) => (l.id === c.id && (l.w0 ?? l.w) === c.w) || (l.de && l.de.indexOf(c.id) >= 0) || (l.inc && l.inc.some((x: any) => x[0] === c.id)) || remplace(l.id).indexOf(c.id) >= 0));
        const ou = y ? dedans : dehors; if (ou.indexOf(c.e) < 0) ou.push(c.e);
      });
      if (dedans.length) return ['Au devis : ' + dedans.slice(0, 2).join(', '), '#7C4C2C'];
      if (comp) return ['Compris dans l’acte', '#4A4D6B'];
      const reste = dehors.filter((e) => aPrevoirL.some((c) => c.e === e));
      if (reste.length) return ['À prévoir : ' + reste.slice(0, 2).join(', '), '#4A4D6B'];
      return bilanDe(ch) ? ['Au bilan', '#4A4D6B'] : ['', '#4A4D6B'];
    };

    /* ── Temps 1 · La cliente ── */
    /* Le suivi n'existe qu'une fois la proposition acceptée et la place choisie — ou la séance déjà posée au Carnet :
       une consultation rouverte n'a plus de place choisie en mémoire, sa séance posée ouvre le suivi (26 décembre 2026). */
    const suivable = aDevis && E.length >= 2 && issue === 'choisit' && choix != null && !!placeAuCarnet;
    const dabord = S.exp && fid !== 'f3' ? 'Expertise, puis ' : venueReparer ? 'Réparation, puis ' : '';
    const temps = fiche ? Math.max(0, Math.min(suivable ? 4 : 3, S.temps || 0)) : 0;
    const q = (S.recherche || '').trim().toLowerCase();
    const clients = CLIENTS.map((c) => ({ c, i: c.cle })).filter((x) => !q || !x.c.heure || x.c.nom.toLowerCase().indexOf(q) >= 0).map((x) => ({
      nom: x.c.nom, marque: (S.brouillons || {})[x.i] ? 'Brouillon gardé' : x.c.marque, heure: x.c.heure || 'Sans rendez-vous',
      tete: x.c.locks ? (x.c.vise ? 'Vise ' : '') + x.c.locks + ' locks · ' + LNOM[x.c.longueur] : 'Rien encore',
      mot: x.c.mot,
      on: () => { const m = asseoirLaCliente(S, x.c); if (m) ctx.pose(m); },
      style: 'display:flex;flex-direction:column;gap:6px;text-align:left;font:inherit;border-radius:3px;padding:16px 18px;min-height:52px;color:#131532;background:#FFFFFF;border:1px solid ' + (S.client === x.i ? '#1E2150' : '#E3DACB') + ';border-left:3px solid ' + (S.client === x.i ? '#B97A4A' : '#E3DACB'),
    }));
    const JN: any = { jauge_cuir: 'Cuir chevelu', jauge_racines: 'Racines', jauge_densite: 'Densité et tenue', jauge_hydratation: 'Hydratation' };
    const barre = (v: any, mn: any, mx: any, auj: any) => 'width:100%;max-width:52px;border-radius:2px 2px 0 0;height:' + Math.round(mx === mn ? 52 : 22 + 50 * (v - mn) / (mx - mn)) + 'px;background:' + (auj ? '#B97A4A' : '#1E2150');
    const barres = (pts: any) => { const vs = pts.map((p: any) => p.locks); const mn = Math.min.apply(null, vs); const mx = Math.max.apply(null, vs); return pts.map((p: any) => ({ v: String(p.locks), q: p.q, cm: p.cm ? p.cm + ' cm' : '', style: barre(p.locks, mn, mx, !!p.auj) })); };
    const moisCases = (ms: any) => ms.map((m: any) => ({ style: 'flex:1 1 0;height:14px;border-radius:2px;border:1px solid #1E2150;background:' + (m ? '#1E2150' : 'transparent') }));
    const hist = H ? {
      depuis: H.depuis,
      tuiles: [{ k: 'Rythme', v: H.rythme ? H.rythme + ' sem.' : 'À poser' }, { k: 'Venues', v: String(H.venues) }, { k: 'Locks', v: cl.locks ? String(cl.locks) : '—' }, { k: 'Longueur', v: cl.longueur != null ? LTIT[cl.longueur] : '—' }],
      aMois: H.mois.length > 0, mois: moisCases(H.mois), aEvol: H.comptages.length > 0, barres: H.comptages.length ? barres(H.comptages) : [],
      aJauges: !!H.jauges, jaugesTitre: 'Dernier bilan · ' + H.jaugesLe, jauges: H.jauges ? Object.keys(JN).map((k) => ({ k: JN[k], cases: cases(H.jauges[k]) })) : [],
      notes: [{ k: 'Déjà pris', v: H.pris }, { k: 'Son mot', v: cl.mot }, { k: 'Dernier devis', v: H.devis }, { k: 'Dernière venue', v: H.derniere || 'Jamais venue' }].concat(H.consult ? [Object.assign({ k: 'Dernière consultation', v: H.consult }, ctx.rouvre ? { on: () => ctx.rouvre!(String(cl.cle)), geste: 'Rouvrir' } : {})] : []),
    } : { depuis: '', tuiles: [], aMois: false, mois: [], aEvol: false, barres: [], aJauges: false, jaugesTitre: '', jauges: [], notes: [] };
    const bilans = D.F.map((f: any, i: any) => {
      const sg = !!cl && cl.suggere === i; const ici = S.bilan === i;
      return { genre: GENRE[i], nom: COURT[i], ligne: SOUS[i], puce: sg ? 'Suggéré' : '', sPuce: sg ? puce('#F1DDC9', '#7C4C2C') : 'display:none', pourquoi: sg ? cl.pourquoi : (f.devis ? 'Devis : ' + f.devis.toLowerCase() : 'Sans devis · un verdict'),
        on: () => ctx.pose(Object.assign({}, RAZ, { bilan: i, temps: 1, bloc: 0, dernier: null, avant: null, edits: {}, env: null, horizon: null, koko: null, exp: null })),
        style: 'display:flex;flex-direction:column;gap:8px;text-align:left;font:inherit;border-radius:3px;padding:18px;min-height:150px;color:#131532;background:#FFFFFF;border:1px solid ' + (ici || sg ? '#1E2150' : '#E3DACB') + ';border-top:3px solid ' + (sg ? '#B97A4A' : ici ? '#1E2150' : '#E3DACB') };
    });

    /* ── Temps 2 · La consultation, un bloc à la fois ── */
    const ECH: any = { jauge_cuir: ['Irrité', 'Apaisé'], jauge_racines: ['Fragiles', 'Solides'], jauge_densite: ['Clairsemée', 'Pleine'], jauge_hydratation: ['Cassantes', 'Hydratées'], f3_elasticite: ['Cassent', 'Souples'], f3_uniformite: ['Inégales', 'Régulières'], f4_solidite: ['Se cassent', 'Tiennent'], f4_engagement: ['Peu', 'Beaucoup'], f5_satisfaction: ['Déçue', 'Ravie'] };
    const MAXN: any = { f4_touchees: locks || 900, f4_lachees: locks || 900, f4_cible: 900, f1_tiges: 900, f1_meches: 99, f4_meches: 99, rythme_reel: 52, meche_cm: 150, f1_semaines: 104 };
    const TAG: any = { pre: ['Sa fiche', puce('#EDEEF4', '#131532')], sug: ['Suggéré', puce('#F1DDC9', '#7C4C2C')], lu: ['Lu au Trône', puce('#EDEEF4', '#131532')] };
    const faitsDe = (b: any) => { if (b.tete) return [locks > 0, aLg].filter(Boolean).length + ' ' + 2; const vs = b.ch.filter(visible); return vs.filter((ch: any) => !vide(R[ch.id])).length + ' ' + vs.length; };
    const bi = Math.max(0, Math.min(BL.length - 1, S.bloc || 0));
    const blocCourant = BL[bi] || { id: '', t: '', tete: true, ch: [] };
    let pleins = 0;
    const blocs = BL.map((b: any, i: any) => {
      const f = faitsDe(b).split(' ').map(Number); const etat = f[1] === 0 || f[0] >= f[1] ? 2 : f[0] > 0 ? 1 : 0; if (etat === 2) pleins++;
      const ici = i === bi;
      return { titre: b.t, on: () => ctx.pose({ bloc: i }),
        sCase: 'flex:0 0 auto;width:14px;height:14px;border-radius:2px;border:1px solid ' + (ici ? '#D6A06F' : '#1E2150') + ';background:' + (etat === 2 ? (ici ? '#D6A06F' : '#1E2150') : etat === 1 ? 'linear-gradient(90deg,' + (ici ? '#D6A06F' : '#1E2150') + ' 50%,transparent 50%)' : 'transparent'),
        style: 'display:flex;align-items:center;gap:10px;text-align:left;font:inherit;font-size:15px;font-weight:500;border-radius:3px;padding:8px 12px;min-height:44px;border:1px solid ' + (ici ? '#1E2150' : 'transparent') + ';background:' + (ici ? '#1E2150' : 'transparent') + ';color:' + (ici ? '#F6F1E7' : '#131532') };
    });
    const sousOpt = (t: any) => (t ? 'font-size:12px;font-weight:400;opacity:.8' : 'display:none');
    /* Le prix d'une ligne, changé depuis la question qui l'appelle : pour elle ; « pour toutes » n'est offert qu'aux trois prix du cheveu */
    const poseLePrix = (o: any, pid: any, chId: any) => {
      if (pid && LG[pid]) {
        const sans = () => { const x = Object.assign({}, prixO); delete x[pid]; return x; };
        const apres = (x: any) => ctx.pose(Object.assign({}, RAZ, { dernier: chId, avant: aDevis ? E.map((p) => p.t) : null }, x));
        o.aPrix = true; o.aToutes = /^(OPT|NAT)·/.test(pid); o.prixNom = 'Prix · ' + LG[pid].n.toLowerCase(); o.prixVal = prixO[pid] === '' ? '' : prix(pid);
        o.onPrix = (e: any) => { const t = String(e.target.value || ''); apres({ prixO: Object.assign({}, prixO, { [pid]: t === '' ? '' : Math.max(0, Math.min(900000, Math.round(Number(t)) || 0)) }) }); };
        o.aChange = typeof prixO[pid] === 'number' && prixO[pid] !== prixMaison(pid);
        o.prixQui = !cl || cl.civ.indexOf('Monsieur') !== 0 ? 'Pour elle seule' : 'Pour lui seul';
        o.pourToutes = () => apres({ prixM: Object.assign({}, prixM, { [pid]: prix(pid) }), prixO: sans() });
        o.remets = () => apres({ prixO: sans() }); o.remetsLabel = 'Remettre ' + fmt(prixMaison(pid));
      }
    };
    /* LE PRIX PAR TIGE EST CELUI DU CATALOGUE (Yéman, 24 décembre 2026) : montré tel quel, jamais une case libre ; il
       se pose ou se change sur sa fiche, que la direction ouvre d'ici (« Si ça n'existe pas je dois créer le service »). */
    const prixAuCatalogue = (o: any, pid: any) => {
      const fi = (LG[pid] || {}).fi || null; const u = prix(pid);
      o.aCat = true;
      o.catDit = u ? 'Catalogue · ' + fmt(u) + ' la tige' : fi ? 'Pas de prix au Catalogue' : 'Pas encore au Catalogue';
      o.catGeste = !ctx.auCatalogue ? '' : u ? 'Changer au Catalogue' : fi ? 'Poser au Catalogue' : 'Créer au Catalogue';
      o.onCat = () => { if (ctx.auCatalogue) ctx.auCatalogue(pid, fi); };
      if (!u && !ctx.auCatalogue) o.catDit += ' · la direction le pose';
    };
    const NEUF = { dernier: null, avant: null, edits: {}, env: null, horizon: null, koko: null, temps: 1 };
    const prendsLeChemin = (x: any) => {
      const nx = Object.assign({}, rep, { f4_chemin: x }); delete nx.f4_voies;
      if (x !== 'Recommencer') { ctx.pose(Object.assign({}, RAZ, { rep: nx, edits: {}, dernier: 'f4_chemin', avant: null })); return; }
      delete nx.f4_chemin;
      /* La création se compte sur les locks souhaitées ; sans ce nombre, on commence par le demander. Les locks actuelles restent à défaire. */
      nx.f4_passage = locks || 0;
      nx.f1_deja = 'À défaire';
      /* Ce que disait sa fiche avant le passage : « Revenir » le rend tel quel, un aller-retour ne compte rien. */
      nx.f4_recompte = S.recompte ? 1 : 0;
      const cible = Math.max(0, Math.round(R.f4_cible) || 0);
      ctx.pose(Object.assign({}, RAZ, NEUF, { bilan: 0, bloc: cible ? 1 : 0, locks: cible || S.locks, recompte: true, rep: nx }));
    };
    const revientReparer = () => {
      const nx = Object.assign({}, rep, { f4_chemin: 'Comparer', f4_cible: locks || null }); const recompte = !!nx.f4_recompte;
      delete nx.f4_passage; delete nx.f4_recompte; delete nx.f1_deja; delete nx.f1_venue; delete nx.f4_voies;
      ctx.pose(Object.assign({}, RAZ, NEUF, { bilan: 3, bloc: 1, locks: passage || null, recompte, rep: nx }));
    };
    /* Le prix par tige se pose avant ses propositions : zéro au Catalogue veut dire « pas encore posé ». */
    const laTige = desTiges && (fid === 'f1' || depart) && R.f1_tiges ? (R.f1_apporte === 'Elle les apporte' ? 'OPT·UNI' : ({ 'Court': 'OPT·TIG·C', 'Mi-long': 'OPT·TIG·M', 'Long': 'OPT·TIG·L' } as any)[R.f1_tige_taille] || '') : '';
    const tigeSansTaille = !laTige && R.f1_apporte === 'La Maison les crée' && (fid === 'f1' || depart);
    const tigeSansPrix = !!laTige && !prix(laTige);
    const champs = blocCourant.ch.filter(visible).map((ch: any) => {
      const v = R[ch.id]; const src = SRC[ch.id]; const tag = src && TAG[src] ? TAG[src] : ['', 'display:none'];
      const echo = echoDe(ch); const neuf = S.dernier === ch.id;
      const o: any = { label: gn(ch.l) + (ch.u && ch.y !== 'n' ? ' · ' + ch.u : ''), tag: tag[0], sTag: tag[1], options: [], nombre: false, val: '', onVal: () => {}, moins: () => {}, plus: () => {}, unite: ch.u || '', motG: '', motD: '', note: '', aCat: false, catDit: '', catGeste: '', onCat: () => {}, aPrix: false, aToutes: false, prixVal: '', onPrix: () => {}, prixNom: '', aChange: false, prixQui: '', pourToutes: () => {}, remets: () => {}, remetsLabel: '', echo: echo[0], sEcho: echo[0] ? 'font-size:13px;font-weight:500;color:' + echo[1] : 'display:none',
        style: 'display:flex;flex-direction:column;gap:8px;padding:0 0 0 12px;border-left:3px solid ' + (neuf && echo[0].indexOf('Au devis') === 0 ? '#B97A4A' : 'transparent') };
      if (ch.id === 'rythme_conseille') { o.tag = 'Calculé'; o.sTag = TAG.lu[1]; o.note = conseille + ' semaines · ' + conseillePq; return o; }
      if (ch.id === 'f1_taille') {
        o.options = TAILLES.map((t, i) => ({ t, sous: TAILLE_DIT[i] + ' locks', sSous: sousOpt(true), style: pile(v === t, ';display:flex;flex-direction:column;align-items:flex-start;gap:1px'), on: () => ctx.pose(Object.assign({}, RAZ, { locks: Math.min(ci, 5) === i && locks ? locks : TAILLE_TYPE[i], recompte: true, dernier: 'f1_taille', avant: aDevis ? E.map((p) => p.t) : null })) }));
        o.note = locks ? 'Lue du nombre de locks' : 'Un toucher pose un nombre type'; o.tag = locks ? 'Lu' : ''; o.sTag = locks ? TAG.lu[1] : 'display:none';
        return o;
      }
      if (ch.y === 'n') {
        const mx = MAXN[ch.id] || 900; const n = Math.max(0, Math.min(mx, Math.round(v) || 0));
        o.nombre = true; o.val = vide(v) ? '' : n; o.onVal = (e: any) => repondre(ch.id, Math.max(0, Math.min(mx, Math.round(Number(e.target.value)) || 0)) || null);
        o.moins = () => repondre(ch.id, Math.max(0, n - 1) || null); o.plus = () => repondre(ch.id, Math.min(mx, n + 1));
        if (ch.id.indexOf('_meches') > 0) {
          const st = (LG['pr-cheveux-naturels'] || {}).st || 0;
          o.unite = (n > 1 ? 'paquets' : 'paquet') + ' de ' + LOT + ' locks';
          o.moins = () => repondre(ch.id, Math.max(1, n - 1));
          if (n) o.note = fmt(n * prix('pr-cheveux-naturels')) + (n > st ? ' · ' + (st ? st + ' en stock · ' : '') + (n - st) + ' à commander' : ' · ' + st + ' en stock');
        }
        else if (ch.id === 'f4_cible' && n && locks) { o.note = n > locks ? '+ ' + (n - locks) + ' locks' : n < locks ? '− ' + (locks - n) + ' locks' : 'Le même nombre'; if (depart) poseLePrix(o, creationVoulue, ch.id); }
        else if (ch.id === 'f1_tiges' && n) { const u = prix(laTige); o.note = tigeSansTaille ? 'Choisissez la taille des tiges' : tigeSansPrix ? 'Le prix par tige se pose au Catalogue' : n + ' × ' + fmt(u) + ' = ' + fmt(n * u); }
        else if (ch.id === 'f4_touchees' && n && locks) o.note = Math.round((n / locks) * 100) + ' % de la couronne';
        else if (ch.id === 'meche_cm' && H && H.comptages.length) { const d = H.comptages[H.comptages.length - 1]; o.note = d.cm + ' cm en ' + d.q.toLowerCase(); }
        return o;
      }
      /* Le prix de la réponse : il se change ici, pour elle d'abord */
      const pidV = ch.px && ch.px[v];
      if (pidV && PRIX_PAR_TIGE.indexOf(pidV) >= 0) prixAuCatalogue(o, pidV); else poseLePrix(o, pidV, ch.id);
      const liste = ch.y === 'e' ? [1, 2, 3, 4, 5] : ch.y === 'o' ? ['Oui', 'Non'] : (ch.o || []);
      if (ch.y === 'e') { const m = ECH[ch.id] || ['Faible', 'Fort']; o.motG = gn(m[0]); o.motD = gn(m[1]); if (H && H.jauges && H.jauges[ch.id]) o.note = H.jauges[ch.id] + ' en ' + H.jaugesLe; }
      o.options = liste.map((x: any) => {
        const actif = ch.y === 'm' ? has(v, x) : v === x;
        const so = ch.px && ch.px[x] ? (PRIX_PAR_TIGE.indexOf(ch.px[x]) >= 0 && !prix(ch.px[x]) ? gn(ch.so[x]) : (ch.pxDit || '+ ') + fmt(prix(ch.px[x]))) : ch.so && ch.so[x] ? gn(ch.so[x]) : ''; return { t: gn(String(x)), sous: so, sSous: sousOpt(!!so), style: pile(actif, ch.y === 'e' ? ';min-width:48px;justify-content:center;font-variant-numeric:tabular-nums' : so ? ';display:flex;flex-direction:column;align-items:flex-start;gap:1px' : ''),
          on: () => (ch.id === 'f4_chemin' ? prendsLeChemin(x) : ch.id === 'f1_venue' ? (x === 'Revenir à la réparation' ? revientReparer() : undefined) : ch.y === 'm' ? bascM(ch.id, x) : repondre(ch.id, actif && src === 'rep' ? null : x)) };
      });
      if (ch.id === 'f4_chemin' && src === 'sug') o.note = [R.f4_trace_actuel === 'Inexistant' || has(veut, 'Refaire le tracé') ? 'Tracé à refaire' : '', has(veut, 'Plus de volume') ? 'Plus de volume' : '', R.f4_tailles === 'Très inégales' ? 'Tailles inégales' : '', R.f4_rallonges === 'Se défont' ? 'Greffes à reprendre' : ''].filter(Boolean).join(' · ');
      return o;
    }).map((o: any) => Object.assign(o, { sMotG: o.motG ? 'font-size:13px;color:#4A4D6B' : 'display:none', sMotD: o.motD ? 'font-size:13px;color:#4A4D6B' : 'display:none', sNote: o.note ? 'font-size:14px;color:#4A4D6B' : 'display:none' }));
    /* Venue réparer, passée en création : le nombre est celui qu'elle veut ; ce qu'elle porte reste à défaire, rien n'est « compté ». */
    const sourceDit = venueReparer ? (passage ? passage + ' locks aujourd’hui, à défaire' : 'Ses locks d’aujourd’hui, à défaire') : !cl ? '' : cl.vise && !S.recompte ? 'Son dépôt · à confirmer' : vieux ? 'À recompter · il y a ' + cl.ageMois + ' mois' : S.recompte || !cl.locks ? 'Compté aujourd’hui' : 'Sa fiche · il y a ' + cl.ageMois + ' mois';
    const longueurs = LTIT.map((t, i) => ({ t, style: pile(S.longueur === i, ';min-width:112px'), on: () => ctx.pose(Object.assign({}, RAZ, { longueur: i, dernier: 'longueur', avant: aDevis ? E.map((p) => p.t) : null })) }));

    /* ── Le panneau : le devis se construit, le bilan s'écrit, son écran ── */
    const largeurCol = E.length > 3 ? 56 : E.length === 3 ? 64 : 84;
    const plusLong = E.reduce((m, p) => { const t = nb(p.t); const ch = t.replace(/[^0-9]/g, '').length; return Math.max(m, ch * 0.52 + (t.length - ch) * 0.26); }, 1);
    const tailleTot = Math.max(13, Math.min(21, Math.floor(largeurCol / plusLong)));
    const cellule = (plein: any, neuf: any) => 'flex:0 0 ' + largeurCol + 'px;text-align:right;font-size:14px;font-variant-numeric:tabular-nums;white-space:nowrap;color:' + (plein ? '#131532' : '#4A4D6B') + (neuf ? ';font-weight:500' : '');
    /* Le tableau garde le même ordre que les propositions : shampoing, réparation ou création, reprise */
    const clesDansLOrdre = (cles: any[]) => dansLOrdre(cles.map((k) => E.map((p) => p.ls.find((l: any) => l.k === k)).find(Boolean)).filter(Boolean)).map((l: any) => l.k);
    const lignesDv = (echelle ? clesDansLOrdre(clesEnvoi) : clesEnvoi).map((k) => {
      const ins = E.map((p) => p.ls.find((l) => l.k === k) || null); const pres = ins.filter(Boolean); const ref = pres[pres.length - 1];
      const neuf = !!S.dernier && pres.some((l) => l.src === S.dernier || l.src2 === S.dernier);
      const noms = pres.map((l) => l.nom).filter((n, i, a) => a.indexOf(n) === i);
      return { g: grp(ref), nom: ref.e + (ref.n > 1 && !ref.qd ? ' × ' + ref.n : '') + (ref.autreJour ? (pres.every((l: any) => l.autreJour) ? ' · autre jour' : '') : ref.w ? ' · sem. ' + ref.w : ''), pq: maj((noms.length > 1 ? [noms.join(' → ')] : [ref.nom === ref.e ? '' : ref.nom, ref.p]).concat([remiseDite(ref), ref.ex ? 'prix d’exemple' : '', ref.ded ? fmt(ref.u) + ', déduits' : '', stockDit(ref)]).filter(Boolean).join(' · ')),
        cells: ins.map((l) => ({ t: l ? prixDit(l) : '—', style: cellule(!!l, neuf) })),
        style: 'display:flex;gap:6px;align-items:flex-start;padding:7px 6px 7px 8px;border-left:3px solid ' + (neuf ? '#B97A4A' : 'transparent') + ';background:' + (neuf ? '#FAF1E9' : 'transparent') };
    });
    const avant = Array.isArray(S.avant) ? S.avant : null;
    const dv: any = {
      plein: aDevis && E.length > 0, compte: aDevis ? E.length + ' proposition' + (E.length > 1 ? 's' : '') : '',
      cols: E.map((p) => ({ t: echelle ? VOIES[p.i][1] : p.nom, style: 'flex:0 0 ' + largeurCol + 'px;text-align:right;font-size:12px;font-weight:500;color:#4A4D6B;white-space:nowrap' })),
      groupes: [0, 1, 2].map((g) => ({ titre: GT[g], lignes: lignesDv.filter((l) => l.g === g) })).filter((g) => g.lignes.length),
      totaux: E.map((p, j) => { const d = avant && avant.length === E.length ? p.t - avant[j] : 0; return { t: nb(p.t), sT: rem ? 'font-size:14px;line-height:1.3;font-variant-numeric:tabular-nums;white-space:nowrap' : "font-family:'Cormorant Garamond','EB Garamond',serif;font-size:" + tailleTot + 'px;line-height:1.1;font-variant-numeric:tabular-nums;white-space:nowrap', d: d ? (d > 0 ? '+ ' : '− ') + nb(Math.abs(d)) : '', ec: j ? (p.t < E[0].t ? '− ' : '+ ') + Math.abs(Math.round((p.t / E[0].t - 1) * 100)) + ' %' : 'F CFA', style: 'flex:0 0 ' + largeurCol + 'px;display:flex;flex-direction:column;align-items:flex-end;gap:2px' }; }),
      aRem: !!rem, remNom: rem ? rem.nom : '', remCells: E.map((p) => ({ t: '−\u00A0' + nb(p.rem), style: 'flex:0 0 ' + largeurCol + 'px;text-align:right;font-size:' + (E.length > 3 ? 12 : 14) + 'px;font-variant-numeric:tabular-nums;white-space:nowrap;color:#7C4C2C;font-weight:500' })),
      nets: E.map((p) => ({ t: nb(p.net), style: 'flex:0 0 ' + largeurCol + "px;text-align:right;font-family:'Cormorant Garamond','EB Garamond',serif;font-size:" + tailleTot + 'px;line-height:1.1;font-variant-numeric:tabular-nums;white-space:nowrap' })),
      compris: aDevis && comprisDit(LV).length ? 'Compris : ' + comprisDit(LV).join(' · ') : '', aPrevoir: aPrevoirL.map((c) => ({ t: c.nom + (c.w ? ' · dans ' + c.w + ' sem.' : ''), p: fmt(c.xof) })), aAPrevoir: aPrevoirL.length > 0,
      vide: aDevis ? '' : !fiche ? '' : !fam ? 'Une Expertise : pas de devis, un verdict.' : !locks ? 'Il manque les locks.' : !aLg ? 'Il manque la longueur.' : fid === 'f2' ? 'Il manque son objectif.' : fid === 'f4' ? 'Il manque le protocole, ou deux voies à comparer.' : fid === 'f5' ? 'Il manque l’acte : reprise ou lavage.' : 'Répondez : le devis se construit.',
    };
    dv.sVide = dv.vide ? 'font-size:15px;color:#4A4D6B;padding:6px 0' : 'display:none';
    dv.sCompris = dv.compris ? 'font-size:13px;line-height:1.45;color:#4A4D6B;border-top:1px solid #E3DACB;padding-top:8px' : 'display:none';
    const bilanBlocs = BL.map((b: any) => ({ titre: b.t, lignes: (b.tete ? (pret ? [{ t: locks + ' locks ' + LNOM[lgi] + ' · ' + calDit }] : []) : b.ch.filter(visible).map((ch: any) => ({ t: bilanDe(ch) })).filter((x: any) => x.t)) })).filter((b: any) => b.lignes.length);
    const nBilan = bilanBlocs.reduce((s: any, b: any) => s + b.lignes.length, 0);
    const og = temps === 1 ? Math.max(0, Math.min(2, S.onglet || 0)) : 2;
    const onglets = [['Devis', aDevis ? String(E.length) : ''], ['Bilan', nBilan ? String(nBilan) : ''], ['Son écran', '']].map((x, i) => ({ t: x[0], n: x[1], sN: x[1] ? 'font-size:12px;border-radius:2px;padding:1px 6px;background:' + (og === i ? '#D6A06F' : '#EDEEF4') + ';color:#131532' : 'display:none', on: () => ctx.pose({ onglet: i }),
      style: 'flex:1 1 0;display:flex;align-items:center;justify-content:center;gap:8px;font:inherit;font-size:14px;font-weight:500;min-height:44px;border-radius:3px;border:1px solid ' + (og === i ? '#1E2150' : '#D3D5E5') + ';background:' + (og === i ? '#1E2150' : '#FFFFFF') + ';color:' + (og === i ? '#F6F1E7' : '#131532') }));

    /* ── Temps 3 · Son choix ── */
    const horizons = [['venue', 'Une venue'], ['trimestre', 'Trois mois']].map((x) => ({ t: x[1], style: pile(hz === x[0], ';min-width:120px'), on: () => ctx.pose(Object.assign({}, RAZ, { horizon: x[0], edits: {}, dernier: null, avant: null })) }));
    /* « 4 » se touche dès qu'il y a un devis : il montre la Sur mesure, à remplir */
    const presets = [2, 3, 4].map((n) => { const peutN = n === 4 ? aDevis : dist.length >= n; const actif = nEnv === 4 ? n === 4 : Math.max(2, Math.min(nEnv, dist.length)) === n; return { t: String(n), style: pile(actif, ';min-width:48px;justify-content:center') + (!peutN ? ';color:#4A4D6B;border:1px dashed #D3D5E5;cursor:default' : ''), on: () => { if (peutN) ctx.pose(Object.assign({}, RAZ, { env: n })); } }; });
    const ajusteOn = !!S.ajuste;
    const visee = [0, CIBLES_DE_RUBIS.confort, CIBLES_DE_RUBIS.signature, 0];
    /* Chercher au Catalogue : sans accents ni majuscules, les lettres fon ramenées à la latine voisine */
    const norm = (t: any) => String(t || '').toLowerCase().replace(/ɔ/g, 'o').replace(/ɛ/g, 'e').replace(/ɖ/g, 'd').normalize('NFD').replace(/[̀-ͯ]/g, '');
    const cherche = norm(S.cherche);
    const marches = E.map((p) => {
      const pct = p.j ? Math.round((p.t / E[0].t - 1) * 100) : 0;
      const sm = p.i === SM;
      const hors = !sm && !echelle && !deLaCreation && (p.r === 1 || p.r === 2) && Math.abs(p.t - tA * visee[p.r]) > tol;
      /* La Sur mesure se compare à la plus riche des autres envoyées (la Signature, d'ordinaire) */
      const ref = sm ? E.filter((q) => q.i !== SM).slice(-1)[0] : null;
      const pctRef = ref && ref.t ? Math.round((p.t / ref.t - 1) * 100) : 0;
      const ecartSM = !ref ? 'À la main' : (pctRef < 0 ? '− ' + -pctRef : '+ ' + pctRef) + ' % sur ' + (ref.r === 0 ? 'l’Essentiel' : 'la ' + ref.nom) + (surMesureMain ? ' · à la main' : ref && (p.t < ref.t * 1.0995 || p.t > ref.t * 1.2005) ? ' · visé + 10 à 20 %' : '');
      const ecart = deLaCreation && !sm ? '' : !p.j ? 'La base' : sm ? ecartSM : (pct < 0 ? '− ' : '+ ') + Math.abs(pct) + ' %' + (hors ? ' · visé + ' + Math.round((visee[p.r] - 1) * 100) + ' %' : '');
      const e = edits[p.i] || {}; const ret = e.ret || [];
      const ajouts = !ajusteOn ? [] : base[p.i].filter((l: any) => ret.indexOf(l.k) >= 0).map((l: any) => ({ t: 'Remettre · ' + l.nom, on: () => poseEdit(p.i, (x: any) => { x.ret = x.ret.filter((k: any) => k !== l.k); return x; }) }))
        .concat(appels.filter((c) => !p.ls.some((l) => l.k === c.k) && !comprisDans(P0[p.i], c) && peut(P0[p.i], c)).slice(0, 6).map((c) => ({ t: c.nom + (c.w ? ' · sem. ' + c.w : '') + ' · ' + nb(c.xof), on: () => poseEdit(p.i, (x: any) => { if (x.aj.indexOf(cleDe(c)) < 0) x.aj.push(cleDe(c)); return x; }) })));
      /* La Sur mesure, en ajustant : tout le Catalogue et la Gamme, au mot tapé ; ce qui s'y pose vraiment */
      const enMain = (sm || echelle) && ajusteOn;
      const trouves = !enMain || cherche.length < 2 ? [] : Object.keys(LG).filter((id) => !p.ls.some((l: any) => l.id === id) && norm(LG[id].n + ' ' + (LG[id].cl || '')).indexOf(cherche) >= 0)
        .map((id) => ligneLibre(id)).filter((c) => (c.xof > 0 || c.ded) && !comprisDans(P0[p.i], c) && !!apres(P0[p.i], c)).slice(0, 8)
        .map((c) => ({ t: c.nom + ' · ' + nb(c.xof), on: () => poseEdit(p.i, (x: any) => { if (x.libres.indexOf(c.id) < 0) x.libres.push(c.id); return x; }, { cherche: '' }) }));
      const choisi = choix === p.j; const conseil = cons === p.j;
      return { rang: 'Proposition ' + (p.j + 1), nom: p.nom, prix: fmt(p.net), /* LA REMISE SE COMPREND D'UN REGARD (Yéman, 30 décembre 2026 : « on ne comprend pas que c'est une remise avec un nouveau
           tarif ») : le prix normal barré, le nouveau en grand, puis ce qu'elle économise. */
        normal: p.brut > p.net ? fmt(p.brut) : '', rem: rem ? (rem.code ? rem.nom : 'Remise globale' + (rem.pct ? ' − ' + String(rem.pct).replace('.', ',') + '\u00A0%' : '')) : '', remXof: rem ? '− ' + fmt(p.rem) : '',
        economie: p.brut > p.net ? 'Économiser ' + fmt(p.brut - p.net) : '',
        ecart, sEcart: !ecart ? 'display:none' : 'font-size:13px;min-height:18px;color:' + (hors ? '#7C4C2C' : '#4A4D6B') + (hors ? ';font-weight:500' : ''),
        puce: choisi ? 'Son choix' : conseil ? 'Conseillée' : '', sPuce: choisi ? puce('#1E2150', '#F6F1E7') : conseil ? puce('#F1DDC9', '#7C4C2C') : 'display:none',
        groupes: [0, 1, 2].map((g) => ({ titre: GT[g], lignes: (ajusteOn ? (x: any[]) => x : regroupe)(p.ls.filter((l) => grp(l) === g)).map((l) => ({ t: nomDe(l).replace(' × ', ' ×\u00A0'), pq: sousDe(l, true), p: prixDit(l),
          barre: l.rl ? nb(l.brut) : '', etiquette: l.rl && !l.offert ? l.remDit : '',
          ret: () => poseEdit(p.i, (x: any) => { if (l.libre) { x.libres = x.libres.filter((id: any) => id !== l.id); return x; } const cles = (l.de || [l.id]).map((id: any) => id + '@' + (l.w0 ?? l.w)); const avantN = x.aj.length; if (l.ajoute) x.aj = x.aj.filter((k: any) => cles.indexOf(k) < 0); if (x.aj.length === avantN && x.ret.indexOf(l.k) < 0) x.ret.push(l.k); return x; }),
          sRet: ajusteOn && !estActe(l) ? 'flex:0 0 auto;width:44px;height:44px;margin:-4px -8px -4px 0;border:0;background:transparent;color:#7C4C2C;font-size:20px;line-height:1' : 'display:none',
          /* La remise de la ligne : un bouton en ajustant, qui ouvre son champ sous la ligne ; posée, il la dit. */
          remOn: () => ctx.pose({ remLigne: S.remLigne === l.id ? null : l.id }),
          remLabel: l.rl ? l.remDit : 'Remise',
          sRemOn: ajusteOn && !l.ded && (l.xof > 0 || l.rl) ? 'flex:0 0 auto;font:inherit;font-size:13px;font-weight:500;min-height:44px;margin:-4px 0;padding:0 10px;border-radius:3px;border:1px ' + (l.rl || l.remNon || S.remLigne === l.id ? 'solid #B97A4A' : 'dashed #7B82AD') + ';background:#FFFFFF;color:#7C4C2C;white-space:nowrap' : 'display:none',
          aRemise: ajusteOn && S.remLigne === l.id,
          remVal: remises[l.id] || '',
          onRem: (ev: any) => ctx.pose({ remises: Object.assign({}, remises, { [l.id]: String(ev.target.value || '').slice(0, 12) }), envoye: false, dernier: null, avant: null }),
          remOff: () => { const x = Object.assign({}, remises); delete x[l.id]; ctx.pose({ remises: x, remLigne: null, envoye: false }); },
          sRemOff: remises[l.id] ? 'font:inherit;font-size:14px;font-weight:500;min-height:44px;padding:6px 12px;border-radius:3px;border:1px solid #7B82AD;background:#FFFFFF;color:#131532' : 'display:none',
          remNote: l.remNon ? l.remNon : l.rl ? fmt(l.brut) + ' ' + l.remDit + ' · ' + fmt(l.xof) : remises[l.id] ? 'Un pourcentage ou un montant : 10 %, 5 000 F.' : '',
          sRemNote: 'font-size:13px;line-height:1.4;' + (l.remNon ? 'font-weight:500;color:#7C4C2C' : 'color:#4A4D6B') })) })).filter((g) => g.lignes.length),
        compris: comprisDit(p.ls).length ? 'Compris : ' + comprisDit(p.ls).join(' · ') : '', sCompris: comprisDit(p.ls).length ? 'font-size:13px;line-height:1.45;color:#4A4D6B' : 'display:none',
        ajuste: ajusteOn && (ajouts.length > 0 || enMain), ajouts, surMesure: sm,
        aCherche: enMain, chercheVal: S.cherche || '', onCherche: (ev: any) => ctx.pose({ cherche: String(ev.target.value || '').slice(0, 40) }), trouves,
        chercheDit: enMain ? (cherche.length < 2 ? 'Tout le Catalogue et la Gamme : tapez un mot.' : trouves.length ? '' : 'Rien à ce mot, ou déjà dans la proposition.') : '',
        duree: [dureeDit(p.ls), 'Acompte ' + fmt(acompteDe(Math.max(0, p.net - deduitPour(p))))].filter(Boolean).join(' · '),
        on: () => ctx.pose({ issue: 'choisit', choix: p.j, date: null, motif: null }), choisirLabel: choisi ? 'Choisie' : gn('Elle prend celle-ci'),
        /* La proposition en PDF (24 décembre 2026) : un bouton à côté de « Elle prend celle-ci », quand le Trône sait l'ouvrir. */
        pdfOn: () => { if (ctx.pdfDeLaProposition) ctx.pdfDeLaProposition(p.j); },
        pdfLabel: 'PDF',
        sPdf: ctx.pdfDeLaProposition ? 'flex:0 0 auto;font:inherit;font-size:14px;font-weight:500;min-height:48px;padding:0 14px;border-radius:3px;border:1px solid #7B82AD;background:#FFFFFF;color:#131532' : 'display:none',
        sChoisir: 'font:inherit;font-size:15px;font-weight:500;min-height:48px;border-radius:3px;border:1px solid ' + (choisi ? '#1E2150' : '#7B82AD') + ';background:' + (choisi ? '#1E2150' : '#FFFFFF') + ';color:' + (choisi ? '#F6F1E7' : '#131532'),
        style: 'display:flex;flex-direction:column;gap:10px;background:#FFFFFF;border-radius:3px;padding:18px;border:1px solid ' + (choisi ? '#1E2150' : '#E3DACB') + ';border-top:3px solid ' + (choisi ? '#1E2150' : conseil ? '#B97A4A' : '#E3DACB') };
    });
    const horsCible = !echelle && !deLaCreation && E.some((p) => (p.r === 1 || p.r === 2) && Math.abs(p.t - tA * visee[p.r]) > tol);
    const arr = (n: any) => Math.round(n / 500) * 500;
    const calcul = !aDevis ? '' : echelle ? 'Chaque proposition est une voie. Le lavage et la reprise y sont les mêmes. « Ajuster » change une voie sans toucher aux autres.' : deLaCreation ? 'Confort : la création au prix plein, trois entretiens réglés d’avance à − ' + REMISE_D_AVANCE_PCT + '\u00A0%. Signature : trois entretiens de plus, et un soin offert un entretien sur deux.' + (surMesureMain ? ' La Sur mesure, faite à la main, part toujours.' : '') + (E.length < 2 ? ' Il en faut deux : ajoutez une ligne.' : '') : 'Visé : Confort ' + fmt(arr(tA * CIBLES_DE_RUBIS.confort)) + ' · Signature ' + fmt(arr(tA * CIBLES_DE_RUBIS.signature)) + ' · à ' + fmt(arr(tol)) + ' près.' + (horsCible ? ' Rien d’autre n’est appelé : l’écart réel est montré.' : '') + (surMesureMain ? ' La Sur mesure, faite à la main, part toujours.' : '') + (E.length < 2 ? ' Il en faut deux : ajoutez une ligne.' : '');
    const aPrevoir = aPrevoirL.map((c) => ({ t: c.nom, pq: c.p + (c.w ? ' · dans ' + c.w + ' semaines' : ''), p: fmt(c.xof), ret: () => retirePrevu(c) }));
    const aRemettre = retiresL.map((c) => ({ t: 'Remettre · ' + c.nom, on: () => remetsPrevu(c) }));
    const forfaits = forfaitsL.map((c) => ({ t: c.nom, pq: venuesDe(c.inc) + ' · au lieu de ' + fmt(separement(c.id)), p: fmt(c.xof) }))
      .concat(fidelite ? [{ t: 'Rituel Fidélité', pq: gn('Revenue à temps') + ', à ' + fidelite.w + ' semaines · 20 % de moins', p: fmt(fidelite.xof) + ' la venue' }] : []);
    const entretien = fid === 'f1' && pret ? prix('ATL·II·E') + (maison ? prix('PLT·05·ESS·C') : 0) : 0;
    const parMois = entretien ? Math.round((entretien * 52) / ry / 12 / 500) * 500 : 0;
    const plafond = ({ 'Moins de 25 000': 25000, '25 000 à 30 000': 30000, '30 000 à 35 000': 35000, '35 000 à 45 000': 45000 } as any)[R.f1_budget] || 0;
    const budgetDit = entretien ? 'Entretien ensuite : ' + fmt(entretien) + ' la venue, toutes les ' + ry + ' semaines · ' + fmt(parMois) + ' par mois' + (plafond && parMois > plafond ? ' · au-dessus de son budget' : '') : '';
    const issues = [['choisit', 'Elle choisit'], ['reflechit', 'Elle réfléchit'], ['plus_tard', 'Pas pour l’instant'], ['refuse', 'Elle refuse']].map((x) => ({ t: gn(x[1]), style: pile(issue === x[0], ';min-width:150px;justify-content:center'), on: () => ctx.pose({ issue: x[0], choix: x[0] === 'choisit' ? (choix != null ? choix : cons >= 0 ? cons : null) : null, date: null, motif: null }) }));
    /* La séance déjà posée au Carnet (une consultation rouverte un autre jour) vaut sa place : elle se montre seule, épinglée. */
    const dates = posee0 && d0 ? [{ t: jourDit(d0) + ' · ' + heureSe + ' · au Carnet', style: pile(true, ';min-width:150px'), on: () => {} }] : PLACES.map((d, i) => ({ t: jourDit(d) + ' · ' + HEURES[i], style: pile(dateI === i, ';min-width:150px'), on: () => ctx.pose({ date: i }) })).concat([{ t: loin < 3 ? 'Autre jour' : 'Revenir', style: pile(false, ';min-width:150px;border-style:dashed'), on: () => ctx.pose({ loin: loin < 3 ? loin + 1 : 0, date: null }) }]);
    const totalChoisi = choix != null ? E[choix].t : 0;
    /* La consultation se déduit d'abord ; l'acompte est la part de ce qui reste dû */
    const netChoisi = choix != null ? E[choix].net : 0;
    const deduit = choix != null ? deduitPour(E[choix]) : 0;
    /* L'ACOMPTE ATTEND SON OUI : avant, il se dit (30 %) mais ne se réclame pas ; la séance porte tout. */
    const ouiAuDevis = !!ctx.ouiAuDevis;
    const acompteDit = acompteDe(netChoisi - deduit);
    const acompte = ouiAuDevis ? acompteDit : 0;
    const reste = netChoisi - deduit - acompte;
    const auFil = choix != null && E[choix].ls.some((l) => !l.pdt && (l.w > 0 || l.ven || (l.inc && l.inc.some((x: any) => x[1] > 0))));
    const kokoOn = () => ctx.pose({ koko: !(S.koko ?? kokoAuto) });
    /* La ligne de l'acompte, à sa main : quatre taux d'un toucher, un champ en pour cent, un champ en francs (il se
       traduit en taux entier quand on le quitte : l'écran, sa page et le lien disent alors le même montant). Figée dès
       que l'acompte est réglé. Le franc tapé reste à l'écran (`S.acompteXofTape`) jusqu'à ce qu'on sorte du champ. */
    const baseAcompte = Math.max(0, netChoisi - deduit);
    const tauxDe = (x: any) => Math.max(0, Math.min(100, Math.round(Number(String(x ?? '').replace(/[^\d]/g, '')) || 0)));
    const petitePile = (actif: any) => pile(actif, ';min-width:0;min-height:40px;padding:6px 14px');
    const acompteUI = choix == null ? null : {
      fige: !!ctx.acompteRegle, pct: acomptePct, pctVal: String(acomptePct),
      xofVal: S.acompteXofTape != null ? String(S.acompteXofTape) : String(acompteDit),
      taux: [0, 20, 30, 50].map((n) => ({ t: n + ' %', style: petitePile(acomptePct === n && S.acompteXofTape == null), on: () => ctx.pose({ acomptePct: n, acompteXofTape: null }) })),
      onPct: (ev: any) => ctx.pose({ acomptePct: tauxDe(ev.target.value), acompteXofTape: null }),
      onXof: (ev: any) => ctx.pose({ acompteXofTape: String(ev.target.value || '').replace(/[^\d]/g, '').slice(0, 7) }),
      onXofFin: () => { if (S.acompteXofTape == null) return; const x = Number(S.acompteXofTape) || 0; ctx.pose({ acomptePct: baseAcompte > 0 ? Math.max(0, Math.min(100, Math.round((x * 100) / baseAcompte))) : acomptePct, acompteXofTape: null }); },
      dit: ctx.acompteRegle ? 'Acompte réglé : le taux ne bouge plus.' : acomptePct === ACOMPTE_PAR_DEFAUT_PCT ? '30 % sans rien toucher. 0 % : aucun acompte demandé.' : acomptePct === 0 ? 'Aucun acompte demandé : la séance porte tout.' : 'Pour ce devis seulement ; le prochain repart à 30 %.',
    };
    const comptes: { k: string; v: string; a?: boolean }[] = choix == null ? [] : [{ k: E[choix].nom, v: fmt(totalChoisi) } as { k: string; v: string; a?: boolean }].concat(rem ? [{ k: rem.nom, v: '− ' + fmt(E[choix].rem) }, { k: 'À payer', v: fmt(netChoisi) }] : []).concat(deduit ? [{ k: 'Consultation déduite', v: '− ' + fmt(deduit) }] : []).concat([{ k: acompteDit0, v: ouiAuDevis ? fmt(acompte) : acomptePct ? fmt(acompteDit) + ' · après son oui' : fmt(0), a: true }, { k: auFil ? 'Reste, au fil des venues' : 'Reste à la séance', v: fmt(reste) }]);
    const MOTIFS = [['Le prix', 'Relance sur l’Essentiel.'], ['La date', 'D’autres places à proposer.'], ['En parler', 'Le devis part sur WhatsApp, à montrer.'], ['Plus tard', 'Rappel à dater dans Aujourd’hui.'], ['Un doute', 'Le maître rappelle.' + (fid === 'f1' && LG['SUP·30'] ? ' L’Essai proposé : ' + fmt(prix('SUP·30')).replace(/\u00A0/g, ' ') + '.' : '')], ['Ailleurs', 'Fiche fermée. Aucune relance.']];
    const motifI = Number.isInteger(S.motif) && MOTIFS[S.motif] ? S.motif : null;
    /* Elle refuse : quatre motifs seulement (« En parler » et « Plus tard » ne sont pas un non), et le motif reste facultatif : un toucher ferme. */
    const MOTIFS_DU_REFUS = [0, 1, 4, 5];
    const motifs = MOTIFS.map((m, i) => ({ t: m[0], style: pile(motifI === i), on: () => ctx.pose({ motif: i }) })).filter((_, i) => issue !== 'refuse' || MOTIFS_DU_REFUS.includes(i));
    const relanceOui = issue === 'reflechit' || (issue === 'plus_tard' && motifI != null && motifI !== 5 && motifI !== 3);
    const motifDit = issue === 'refuse' ? 'Devis refusé. Aucune relance.' + (motifI == null ? ' Le motif, d’un toucher, si elle l’a dit.' : '')
      : motifI == null ? 'Un toucher : le motif sert à la suite.' : MOTIFS[motifI][1] + (relanceOui ? ' Relance le ' + relanceJour + ', une fois.' : '');
    const nMot = ['', 'une', 'deux', 'trois', 'quatre'][E.length] || '';
    const messageDevis = cl ? 'Bonjour ' + cl.civ + ', vos ' + nMot + ' propositions vous attendent. Touchez celle qui vous va : votre place se choisit ensuite.' + (rem ? rem.code ? ' Votre code ' + rem.code + ' est compté, jusqu’à ' + finDit(rem) + '.' : ' Votre remise de ' + gain(rem).slice(2) + ' est comptée.' : '') : '';
    /* La relance cite une place déjà montrée, après le jour où elle part */
    const apresRelance = PLACES.findIndex((d) => d > dans(3)); const placeDite = apresRelance >= 0 ? jourDit(PLACES[apresRelance]) + ' à ' + HEURES[apresRelance] : jourDit(dans(2, dans(3))) + ' à ' + (HEURES[0] || '10 h');
    const messageRelance = cl ? 'Bonjour ' + cl.civ + ', vos propositions sont toujours là. ' + maj(placeDite) + ' est encore libre. Un toucher suffit.' : '';
    /* Le verdict d'une Expertise ouvre la fiche qui suit, déjà remplie */
    const verdict = fid === 'f3' ? R.f3_verdict || '' : '';
    const relanceF3 = fid === 'f3' && !!verdict && verdict !== 'Couronne saine';
    const PRIO: any = { Urgent: 'À faire sans attendre', 'Ce mois': 'À faire ce mois-ci', 'À surveiller': 'À surveiller' };
    const RAISONS = [[R.f3_pointes === 'Cassées', 'Pointes cassées'], [R.f3_fusions === 'Nombreuses', 'Fusions nombreuses'], [R.f3_amincissement === 'Marqué', 'Amincissement marqué'], [R.f3_elasticite && R.f3_elasticite <= 2, 'Élasticité à ' + R.f3_elasticite], [jr && jr <= 2, 'Racines à ' + jr],
      [R.jauge_hydratation && R.jauge_hydratation <= 3, 'Hydratation à ' + R.jauge_hydratation], [jc && jc <= 3, 'Cuir chevelu à ' + jc], [signes.length > 0, signes.join(', ')], [R.f3_pointes === 'Amincies', 'Pointes amincies'], [R.f3_fusions === 'Quelques-unes', 'Quelques fusions'], [R.f3_amincissement === 'Léger', 'Amincissement léger']].filter((x) => x[0]).map((x) => x[1]);
    const verdictTitre = !verdict ? 'Verdict à poser' : verdict === 'Couronne saine' ? 'Couronne saine' : verdict === 'Soin' ? 'Un plan de soin' : 'Une restauration';
    const verdictDit = !verdict ? 'Répondez aux blocs : Rubis lit le verdict.' : (RAISONS.slice(0, 4).join(' · ') || 'Rien d’alarmant') + (R.f3_priorite ? ' — ' + R.f3_priorite : '');
    const ouvre = (i: any) => () => {
      const nx = Object.assign({}, rep);
      if (i === 3) { const z = []; if (R.f3_pointes && R.f3_pointes !== 'Intactes') z.push('Pointes'); if (jr && jr <= 2) z.push('Racines'); if (z.length) nx.f4_zones = z; if (R.f3_elasticite) nx.f4_solidite = R.f3_elasticite; }
      ['jauge_cuir', 'jauge_racines', 'jauge_densite', 'jauge_hydratation', 'cuir_nature', 'cuir_signes', 'meche_cm', 'f3_fusions', 'f3_maturite'].forEach((k) => { if (!vide(R[k])) nx[k] = R[k]; });
      ctx.pose(Object.assign({}, RAZ, { bilan: i, temps: 1, bloc: 1, rep: nx, dernier: null, avant: null, edits: {}, env: null, horizon: null, exp: { t: verdictTitre, r: RAISONS.filter((x) => x !== signes.join(', ')).slice(0, 3), p: R.f3_priorite || '' } }));
    };
    const VSUITE: any = { Restauration: 3, Soin: 1, 'Couronne saine': 4 };
    const verdicts = [[3, 'Ouvrir la Restauration'], [1, 'Ouvrir le Plan de soin'], [4, 'Ouvrir le Suivi']].map((x) => { const principal = VSUITE[verdict] === x[0];
      return { t: x[1], on: ouvre(x[0]), style: 'font:inherit;font-size:15px;font-weight:500;min-height:52px;padding:10px 18px;border-radius:3px;border:1px solid ' + (principal ? '#B97A4A' : '#7B82AD') + ';background:' + (principal ? '#B97A4A' : '#FFFFFF') + ';color:#131532' }; });
    const issueFaite = fid === 'f3' ? !!verdict : E.length < 2 ? false : (issue === 'choisit' && choix != null && (dateI != null || !!posee0)) || issue === 'reflechit' || (issue === 'plus_tard' && motifI != null) || issue === 'refuse';

    /* ── Temps 4 · Le bilan remis ── */
    const moisCourt = AUJ.toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' });
    const docDate = AUJ.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
    const cheveuDit = fid === 'f1' ? [R.f1_texture, R.f1_volume && R.f1_volume !== 'Moyens' ? R.f1_volume.toLowerCase() : ''].filter(Boolean).join(' · ') : '';
    const natL = LV.find((l) => l.nst);
    const docTete = [{ k: fid === 'f1' ? 'Locks prévues' : 'Locks', v: locks ? String(locks) : '—' }, { k: 'Calibre', v: calDit || '—' }, { k: 'Longueur', v: aLg ? LTIT[lgi] + (R.meche_cm ? ' · ' + R.meche_cm + ' cm' : '') : '—' }]
      .concat(cheveuDit ? [{ k: 'Cheveu', v: cheveuDit }] : []).concat(natL ? [{ k: 'Cheveux naturels', v: natL.qd }] : []);
    const MOTJ = ['', 'Très fragile', 'Fragile', 'À soutenir', 'Bien', 'Très bien'];
    const MOTK: any = { jauge_hydratation: ['', 'Cassantes', 'Sèches', 'À nourrir', 'Hydratées', 'Très hydratées'], jauge_cuir: ['', 'Très irrité', 'Irrité', 'À apaiser', 'Apaisé', 'Sain'], jauge_racines: ['', 'Très fragiles', 'Fragiles', 'À soutenir', 'Solides', 'Très solides'], jauge_densite: ['', 'Très clairsemée', 'Clairsemée', 'À soutenir', 'Pleine', 'Très pleine'] };
    const docJauges = Object.keys(JN).filter((k) => R[k]).map((k) => { const h = H && H.jauges ? H.jauges[k] : 0;
      return { k: JN[k], mot: (MOTK[k] || MOTJ)[R[k]], cases: cases(R[k]), v: R[k] + ' sur 5', hier: h ? h + ' en ' + H.jaugesLe + ' · ' + (R[k] > h ? 'Mieux' : R[k] < h ? 'À suivre' : 'Pareil') : 'Premier relevé' }; });
    const HORS_CONSTAT = ['jauge_cuir', 'jauge_racines', 'jauge_densite', 'jauge_hydratation', 'lavage_qui', 'lavage_maison', 'lavage_rythme', 'lavage_sait', 'hydra_dernier', 'hydra_chez_elle', 'detox_dernier', 'rythme_reel', 'rythme_conseille', 'rythme_choisi', 'meche_cm', 'photos', 'f1_taille', 'f3_verdict', 'f3_priorite', 'f5_reprise', 'f5_reassort', 'f5_abonnement', 'f4_protocole', 'f4_reprise', 'f4_chemin', 'f1_venue', 'f4_voies', 'f4_defaisage', 'f4_cible', 'f4_trace_actuel', 'f4_trace', 'f4_tailles', 'f4_rallonges', 'f4_lachees', 'f4_fragiles', 'f4_residus'];
    const constatTous = tous.filter(visible).filter((ch: any) => HORS_CONSTAT.indexOf(ch.id) < 0).map((ch: any) => ({ id: ch.id, t: bilanDe(ch) })).filter((x: any) => x.t);
    const appelant = (id: any) => LV.some((l) => l.src === id || l.src2 === id);
    const exp = S.exp && fid !== 'f3' ? S.exp : null;
    const docConstat = (exp ? [{ t: 'Notre expertise : ' + exp.t.toLowerCase() + (exp.r.length ? ' · ' + exp.r.join(', ').toLowerCase() : '') }] : []).concat(constatTous.filter((x: any) => appelant(x.id)).concat(constatTous.filter((x: any) => !appelant(x.id))).slice(0, exp ? 3 : 4).map((x: any) => ({ t: x.t })));
    /* LE BILAN DE RÉPARATION : où, ce que nous avons vu, ce que nous proposons. Une ligne par constat, rien sans réponse. */
    /* Passée en création, elle repart avec le même bilan : ce que nous avons vu n'a pas changé. */
    const RP: any = venueReparer ? rep : R; const veutR = Array.isArray(RP.f4_souhaits) ? RP.f4_souhaits : []; const aujLocks = venueReparer ? passage : locks; const voulu = venueReparer ? locks : RP.f4_cible;
    /* Un défaisage ne se répare pas : dès qu'elle recommence, rien ne promet plus une réparation. */
    const recree = venueReparer || (echelle && choix != null && !!E[choix] && E[choix].i === 3);
    const auDepart = venueReparer ? ' : dans votre création' : depart ? ' : avec le nouveau départ' : ' : avec une nouvelle création';
    const zonesDe = (v: any) => (Array.isArray(v) ? v.filter((x: any) => NUL.indexOf(x) < 0) : []);
    const residusOu = zonesDe(RP.f4_residus); const fragilesOu = zonesDe(RP.f4_fragiles);
    const enTrace = RP.f4_trace && RP.f4_trace !== 'Libre' ? ' en ' + String(RP.f4_trace).toLowerCase() : '';
    const docReparation: { ou: string; vu: string; fait: string }[] = fid !== 'f4' && !venueReparer ? [] : [
      residusOu.length ? { ou: residusOu.indexOf('Partout') >= 0 ? 'Toute la couronne' : residusOu.join(', '), vu: 'Des résidus dans les locks', fait: recree ? 'Locks défaites, puis shampoing, avant la création' : 'Shampoing décapant et nettoyage détox de ces locks' } : null,
      RP.f4_rallonges === 'Se défont' ? { ou: 'Cheveux ajoutés', vu: 'La greffe se défait' + (RP.f4_lachees ? ' : ' + RP.f4_lachees + ' lock' + (RP.f4_lachees > 1 ? 's relâchées' : ' relâchée') : ''), fait: recree ? 'Défaites, puis recréées' : 'Reprendre la greffe de ces locks' } : null,
      RP.f4_tailles && RP.f4_tailles !== 'Régulières' ? { ou: 'Tailles', vu: 'Des locks ' + (RP.f4_tailles === 'Très inégales' ? 'très' : 'un peu') + ' inégales', fait: recree ? 'Des locks de même taille dans la création' : 'Uniformiser les locks' + (RP.f4_rallonges && RP.f4_rallonges !== 'Aucun' ? ' avec les cheveux ajoutés' : '') } : null,
      fragilesOu.length ? { ou: fragilesOu.join(', '), vu: 'Des locks fragiles', fait: recree ? 'À ménager, du défaisage à la création' : 'Les réparer en premier, sans tension' } : null,
      RP.f4_trace_actuel && RP.f4_trace_actuel !== 'Net' || has(veutR, 'Refaire le tracé') ? { ou: 'Tracé', vu: RP.f4_trace_actuel ? 'Tracé ' + String(RP.f4_trace_actuel).toLowerCase() : 'Un tracé à refaire', fait: 'Nouveau tracé' + enTrace + auDepart } : null,
      aujLocks && voulu > aujLocks && (venueReparer || VIS.f4_cible()) ? { ou: 'Volume', vu: aujLocks + ' locks aujourd’hui', fait: voulu + ' locks' + auDepart } : null,
    ].filter((x): x is { ou: string; vu: string; fait: string } => !!x);
    const pts = (H ? H.comptages : []).concat(locks ? [{ q: maj(moisCourt), locks, cm: R.meche_cm || 0, auj: true }] : []);
    const docEvol = pts.length ? barres(pts) : [];
    const premier = H && H.comptages.length ? H.comptages[0] : null;
    const docEvolDit = fid === 'f1' ? 'Point de départ.' : !premier ? 'Premier relevé.' : (locks === premier.locks ? 'Stable depuis ' : (locks - premier.locks > 0 ? '+ ' : '− ') + Math.abs(locks - premier.locks) + ' locks depuis ') + premier.q.toLowerCase() + (R.meche_cm && premier.cm && R.meche_cm > premier.cm ? ' · mèche témoin : + ' + (R.meche_cm - premier.cm) + ' cm' : '') + '.';
    const reel = Math.round(R.rythme_reel) || 0;
    const ecartR = reel ? reel - conseille : 0;
    const docRythme = (reel ? [{ k: 'Jusqu’ici', v: reel + ' semaines' + (H && H.venues ? ' · ' + H.venues + ' venues' : ''), style: 'font-size:15px;font-weight:500' }] : [])
      .concat([{ k: 'Conseillé', v: conseille + ' semaines', style: 'font-size:15px;font-weight:500' }])
      .concat(reel ? [{ k: 'Écart', v: ecartR ? (ecartR > 0 ? '+ ' : '− ') + Math.abs(ecartR) + ' semaine' + (Math.abs(ecartR) > 1 ? 's' : '') : 'Aucun', style: 'font-size:15px;font-weight:500;' + (Math.abs(ecartR) >= 2 ? 'border-bottom:2px solid #B97A4A' : '') }] : [])
      .concat(H && H.derniere ? [{ k: 'Dernière venue', v: maj(H.derniere), style: 'font-size:15px;font-weight:500' }] : [])
      .concat([{ k: 'Votre rythme', v: 'Toutes les ' + ry + ' semaines', style: 'font-family:' + SERIF + ';font-size:22px;line-height:1.1' }]);
    /* Le programme : sa place, puis ce que le devis date, ce que l'acte comprend, son rythme, la nouvelle mesure */
    const ETD = choix != null ? 'Dans votre devis' : 'Dans vos propositions';
    const prog: any[] = [];
    const DITP: any = { 'La Retouche': 'Retouche', 'Contrôle': 'Retouche', 'Portes closes': 'En privé', 'DÀNDÀN™ Léger': 'Hydratation', Renfort: 'Sublimation' };
    const poseProg = (w: any, nomP: any, etat: any) => { const quoi = DITP[nomP] || nomP; const x = prog.find((y) => y.w === w); if (x) { if (x.quoi.indexOf(quoi) < 0) x.quoi.push(quoi); if (etat === ETD) x.etat = etat; } else prog.push({ w, quoi: [quoi], etat }); };
    const hJ = R.jauge_hydratation || 0;
    if (aDevis) {
      const pg = progDe(LV);
      const seance = LV.filter((l) => l.w === 0 && !l.pdt && !l.ded && l.id.indexOf('OPT·') !== 0 && (l.g === 's' || (l.inc && !l.cy))).map((l) => (l.cy ? l.nom : l.e));
      (pg ? pg.inc.filter((x: any) => x[1] === 0).map((x: any) => eDe(x[0])).filter((e: any, i: any, a: any) => a.indexOf(e) === i && e !== 'Trousse MND™').concat(seance.filter((e) => e !== pg.nom)) : seance).forEach((e: any) => poseProg(0, e, place ? 'Réservée' : choix != null ? 'À choisir' : 'Selon votre choix'));
      if (LV.some((l) => l.ded)) poseProg(-1, 'Essai', 'À réserver');
      LV.filter((l) => l.w > 0 && !l.inc && !l.pdt).forEach((l) => poseProg(l.w, l.e, ETD));
      LV.filter((l) => l.inc).forEach((l) => l.inc.filter((x: any) => l.w + x[1] > 0).forEach((x: any) => poseProg(l.w + x[1], eDe(x[0]), ETD)));
      const finPg = pg ? Math.max.apply(null, pg.inc.map((x: any) => x[1])) : -1;
      LV.filter((l) => l.ven).forEach((l) => (l.ws || []).filter((w: any) => w > 0).forEach((w: any) => poseProg(w, l.e, ETD)));
      if (!pg || pg.e !== 'Création') cpsDe(LV).prog.forEach((x: any) => { const w = x[0] + (deuxJours ? 1 : 0); if (!prog.some((y) => y.w === w)) poseProg(w, x[1], 'Comprise'); });
      if (fam !== 'crea') {
        let premiere = true;
        for (let w = ry; w <= 12; w += ry) {
          if (w <= finPg || prog.some((y) => Math.abs(y.w - w) <= (fam === 'repa' ? 2 : 1))) continue;
          poseProg(w, fam === 'soin' ? 'Votre venue' : 'Reprise', 'À réserver');
          if (maison && fam !== 'soin') poseProg(w, 'Lavage', 'À réserver');
          if (premiere && hJ && hJ <= 3 && !LV.some((l) => l.e === 'Hydratation' && l.w > 0) && !(pg && pg.inc.some((x: any) => x[0] === 'PLT·10·M' && x[1] > 0))) poseProg(w, 'DÀNDÀN™ Léger', 'À réserver');
          premiere = false;
        }
      }
      prog.sort((a, b) => a.w - b.w);
      while (prog.length > 6) { let i = prog.length - 2; while (i > 0 && prog[i].etat !== 'À réserver') i--; if (i <= 0) break; prog.splice(i, 1); }
    }
    /* Une venue se lit seule : sa date, son acte, puis ce qui l'accompagne */
    const RANG = ['Création', 'Réparation', 'Grand jour', 'Reprise', 'Entretien', 'Couleur', 'Retouche', 'Votre venue', 'Coiffure'];
    const rangDe = (t: any) => { const i = RANG.indexOf(t); return i >= 0 ? i : t === 'Lavage' ? 98 : t === 'En privé' ? 99 : 20; };
    const jourMois = (d: any) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
    const isoDe = (d: any) => (d ? d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') : undefined);
    const jourNom = (d: any) => maj(d.toLocaleDateString('fr-FR', { weekday: 'long' }));
    const ATTEND = ['À réserver', 'À prendre'];
    const sDit = (e: any, plus?: any) => (e ? 'font-size:14px;line-height:1.35;white-space:nowrap;' + (ATTEND.indexOf(e) >= 0 ? 'color:#7C4C2C;font-weight:500' : 'color:#4A4D6B') + (plus || '') : 'display:none');
    const docProg = prog.map((x) => {
      const quoi = (x.quoi.length > 1 ? x.quoi.filter((t: any) => t !== 'Votre venue') : x.quoi.slice()).sort((p: any, q: any) => rangDe(p) - rangDe(q));
      /* Posée au Carnet, la venue dit son jour ; la Retouche comprise se reconnaît à son nom, quelle que soit sa semaine. */
      const posee = x.w > 0 ? poseeDe(x.w, quoi.indexOf('Retouche') >= 0) : x.w === 0 ? posee0 : null; const dP = posee ? dateIso(posee.iso) : null;
      const d = dP || (x.w > 0 && place && !autre(x.w) ? dans(7 * x.w, place) : null);
      const etat = dP && x.etat !== 'Comprise' ? 'Réservée' : x.etat;
      return { w: x.w, quand: x.w < 0 ? 'Avant la création' : !x.w ? (dP ? jourDit(dP) + ' · ' + posee.heure : place ? jourDit(place) + ' · ' + HEURES[dateI] : 'Votre séance') : dP ? jourDit(dP) + ' · ' + posee.heure : autre(x.w) ? 'Un autre jour' : d ? jourDit(d) : 'Dans ' + x.w + ' semaines', quoi: quoi.join(' · '), etat, dit: etat.indexOf('Dans v') === 0 ? 'Au devis' : etat,
        date: x.w < 0 ? 'Avant' : dP ? jourMois(dP) : autre(x.w) ? 'Un autre jour' : d ? jourMois(d) : x.w + ' semaines', sous: x.w < 0 ? 'la création' : dP ? jourNom(dP) + ' · ' + posee.heure : autre(x.w) ? 'après le défaisage' : d ? jourNom(d) : 'après votre séance', titre: quoi[0], plus: quoi.slice(1).map((t: any) => ({ t })), sPlus: quoi.length > 1 ? 'display:flex;flex-wrap:wrap;gap:6px' : 'display:none', sEtat: sDit(etat, ';padding-top:6px'),
        sPoint: 'flex:0 0 auto;width:11px;height:11px;box-sizing:border-box;margin-top:11px;border-radius:2px;border:1px solid ' + (etat === 'À réserver' ? '#B97A4A' : '#1E2150') + ';background:' + (etat === 'À réserver' ? '#FFFFFF' : '#1E2150'), sFil: 'flex:1 1 auto;width:1px;background:#D3D5E5' };
    });
    const docAvant = docProg.filter((x) => x.w < 0); const docVenues = docProg.filter((x) => x.w > 0);
    docVenues.forEach((x, i) => { if (i === docVenues.length - 1) x.sFil = 'flex:1 1 auto;width:1px;background:transparent'; });
    const s0 = docProg.find((x) => x.w === 0);
    const docSeance = { a: !!s0, date: placeAuCarnet ? jourMois(placeAuCarnet) : 'À choisir', sous: placeAuCarnet ? jourNom(placeAuCarnet) + ' · ' + heureSe : 'votre place', titre: s0 ? s0.titre : '', plus: s0 ? s0.plus : [], sPlus: s0 ? s0.sPlus : 'display:none', etat: placeAuCarnet ? 'Réservée' : '', sEtat: placeAuCarnet ? 'font-size:14px;font-weight:500;color:#D6A06F;white-space:nowrap' : 'display:none' };
    /* La nouvelle mesure : à la venue la plus proche des douze semaines, sinon à douze semaines */
    const wBilan = (prog.filter((y) => y.w >= 10).sort((p, q) => Math.abs(p.w - 12) - Math.abs(q.w - 12) || q.w - p.w)[0] || { w: 12 }).w;
    const dBilan = place ? dans(7 * wBilan, place) : null;
    const docFin = !aDevis ? [] : [{ k: 'Prochain bilan', t: dBilan ? jourMois(dBilan) : 'Dans ' + wBilan + ' semaines', d: 'Nouvelle mesure de vos locks' }]
      .concat(forfaitsL.length && fam !== 'crea' ? [{ k: 'En forfait', t: forfaitsL[0].nom, d: fmt(forfaitsL[0].xof) + ' · ' + semainesDe(forfaitsL[0].inc) + ' venues' }] : []);
    /* L'hydratation et le lavage : à la Maison, chez vous */
    const etatDe = () => (choix != null ? 'dans votre devis' : 'dans votre proposition'); const etatDit = (_l?: any) => maj(etatDe());
    const hyd = LV.find((l) => l.e === 'Hydratation' || l.e === 'Détox et hydratation'); const hydInc = progDe(LV) && progDe(LV).inc.some((x: any) => x[0] === 'PLT·10·M');
    const vapo = LV.find((l) => l.id === 'pr-vapo-hydra-mist-350-ml'); const recharge = LV.find((l) => l.id === 'ypz4xlx087');
    const ETF = etatDit(); const BR = 'Entre deux venues';
    /* LES MOTS DE LA CLIENTE (Yéman, 23 décembre 2026 : « le client ne comprend pas les codes de KLƆKLƆ, DÀNDÀN… mets les noms
       français ») : l'hydratation et le lavage se disent en clair, comme la fiche du Catalogue le dit à une cliente ; la marque
       reste sur le devis. */
    const enClairDe = (cl: any, nom: any, sinon: any) => (cl && cl !== nom && !/™/.test(cl) ? maj(cl) : sinon);
    const clDe = (id: any, sinon: any) => (LG[id] ? enClairDe(LG[id].cl, LG[id].n, sinon) : sinon);
    const LAVAGE_DE: any = { Essentiel: 'PLT·05·ESS·C', Signature: 'PLT·05·SIG·C', Prestige: 'PLT·05·PRE·C' };
    const fichesDe = (xs: any) => xs.map((x: any) => Object.assign({ d: '', p: '', e: '' }, x)).map((x: any) => Object.assign(x, { v: [x.t, x.d.toLowerCase(), x.p, x.e.toLowerCase()].filter(Boolean).join(' · '), sD: x.d ? 'font-size:14px;line-height:1.4;color:#4A4D6B' : 'display:none', sP: x.p ? 'font-size:16px;font-variant-numeric:tabular-nums;white-space:nowrap' : 'display:none', sE: sDit(x.e) }));
    const docHydra = fichesDe((hJ ? [{ k: 'Niveau', t: MOTK.jauge_hydratation[hJ], e: hJ + ' sur 5' }] : [])
      .concat([Object.assign({ k: 'À la Maison' }, hyd ? { t: enClairDe(hyd.cl, hyd.nom, 'Soin hydratant'), d: hyd.w ? 'Dans ' + hyd.w + ' semaines' : 'À la séance', e: ETF } : hydInc ? { t: clDe('PLT·10·M', 'Soin hydratant'), e: 'Dans votre forfait' } : cpsDe(LV).ids.some((x: any) => x[0] === 'PLT·10·M') ? { t: clDe('PLT·10·M', 'Soin hydratant'), e: 'Compris dans l’acte' } : hJ && hJ <= 3 ? { t: clDe('PLT·10·L', 'Soin hydratant léger'), d: 'Prochaine venue', p: fmt(prix('PLT·10·L')), e: 'À réserver' } : { t: clDe('PLT·10·M', 'Soin hydratant'), d: 'Un par trimestre', p: fmt(prix('PLT·10·M')), e: 'À réserver' })])
      .concat([Object.assign({ k: 'Chez vous', t: 'Vapo Hydra Mist', d: BR }, vapo ? { e: etatDit(vapo) } : has(R.hydra_chez_elle, 'Vapo Hydra') ? { e: 'Déjà chez vous' } : { p: fmt(prix('pr-vapo-hydra-mist-350-ml')), e: 'À prendre' })])
      .concat(recharge ? [{ k: 'Chez vous', t: 'Recharge du Vapo', e: etatDit(recharge) }] : []));
    const trousse = LV.some((l) => l.id === 'prod-trousse-mnd') || !!(progDe(LV) && progDe(LV).inc.some((x: any) => x[0] === 'prod-trousse-mnd'));
    const lav = LV.find((l) => l.e === 'Lavage'); const shamp = LV.find((l) => l.id === '8vx6ngqybx'); const cours = LV.find((l) => l.e === 'Cours');
    const rythmeL = !seule || !R.lavage_rythme ? '' : R.lavage_rythme === 'Deux semaines' ? 'Toutes les deux semaines' : String(R.lavage_rythme);
    const docLavage = vide(R.lavage_qui) ? [] : fichesDe((maison ? [Object.assign({ k: 'À la Maison' }, lav ? { t: enClairDe(lav.cl, lav.nom, 'Lavage'), d: lav.ven ? 'À chaque venue' : lav.w ? 'Dans ' + lav.w + ' semaines' : 'À la séance', e: etatDit(lav) } : LV.some((l) => l.inc && contient(l, 'Lavage')) ? { t: 'Lavage', e: 'Dans votre forfait' } : { t: clDe(LAVAGE_DE[R.lavage_maison], 'Lavage à la Maison'), e: 'À réserver' })] : [])
      .concat(seule ? [Object.assign({ k: 'Chez vous', t: 'Shampoing', d: rythmeL }, trousse ? { e: 'Dans votre Trousse MND™' } : shamp ? { e: etatDit(shamp) } : { p: fmt(prix('8vx6ngqybx')), e: 'À prendre' })] : [])
      .concat(seule && R.lavage_sait === 'Non' ? [Object.assign({ k: 'Apprendre' }, cours ? { t: cours.nom, e: etatDit(cours) } : { t: 'Un cours', p: fmt(prix('ACA·INI·DEC')), e: 'À réserver' })] : []));
    const docProps = choix != null ? [] : E.map((p) => ({ nom: p.nom, prix: fmt(p.net), resume: clairDe(p.ls), puce: cons === p.j ? 'Conseillée' : '', sPuce: cons === p.j ? puce('#F1DDC9', '#7C4C2C') : 'display:none',
      style: 'border:1px solid ' + (cons === p.j ? '#1E2150' : '#E3DACB') + ';border-radius:3px;padding:14px 16px;display:flex;flex-direction:column;gap:6px' }));
    const docChoix = choix == null ? [] : [0, 1, 2].map((g) => ({ titre: GT[g], lignes: E[choix].ls.filter((l) => grp(l) === g).map((l) => ({ t: nomDe(l), cl: [maj(l.cl).toLowerCase() === l.nom.toLowerCase() ? '' : maj(l.cl), l.qd ? maj(l.p) : '', l.autreJour ? 'un autre jour' : l.w ? 'dans ' + l.w + ' semaines' : '', l.ex ? 'prix d’exemple' : ''].filter(Boolean).join(' · '), p: l.ded ? 'Déduit' : l.offert ? 'Offert' : tigeOfferte(l) ? 'Offerte' : fmt(l.xof) })) })).filter((g) => g.lignes.length);
    const docComptes = comptes.filter((x) => !suivable || (x.k.indexOf('Acompte') !== 0 && !x.a && x.k.indexOf('Reste') !== 0)).map((x, i) => ({ k: x.k, v: x.v, style: 'display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:8px 0;border-top:1px solid ' + (i ? '#F0EADF' : '#1E2150') + ';font-size:' + (i ? '15px' : '17px') + ';font-weight:500' }));
    const prochaineW = (prog.find((x) => x.w > 0) || { w: ry }).w;
    const prochainePosee = poseeDe(prochaineW); const dProchaine = prochainePosee ? dateIso(prochainePosee.iso) : null;
    const prochaineDit = dProchaine ? maj(jourDit(dProchaine)) + ' · ' + prochainePosee.heure + (autre(prochaineW) ? ', pour la création' : '')
      : autre(prochaineW) ? 'Un autre jour, pour la création' : place ? maj(jourDit(dans(7 * prochaineW, place))) : 'Dans ' + prochaineW + ' semaines';
    const suiteCommune = [{ k: 'Votre bilan', v: 'Dans Ma Couronne' }];
    const docSuite = (fid === 'f3' ? [{ k: 'Notre verdict', v: verdictTitre }].concat(R.f3_priorite ? [{ k: 'Quand', v: PRIO[R.f3_priorite] || String(R.f3_priorite) }] : []).concat([{ k: 'La suite', v: verdict === 'Couronne saine' ? 'Votre suivi, toutes les ' + conseille + ' semaines' : verdict === 'Soin' ? 'Votre plan de soin, à réserver' : 'Votre restauration, à réserver' }]).concat(relanceF3 ? [{ k: 'Notre rappel', v: maj(relanceJour) + ' · une fois' }] : [])
      : issue === 'choisit' && choix != null ? [{ k: 'Votre séance', v: placeAuCarnet ? maj(jourDit(placeAuCarnet)) + ' · ' + heureSe : 'À choisir' }, ouiAuDevis ? { k: 'Place tenue', v: '24 h' } : { k: 'Acompte', v: 'Après votre oui au devis' }]
      : issue === 'plus_tard' || issue === 'refuse' ? [{ k: 'Vos propositions', v: 'Gardées dans Ma Couronne' }]
      : [{ k: 'Votre réponse', v: 'D’un toucher, sur WhatsApp' }, { k: 'Trois places', v: PLACES.map(jourDit).join(' · ') }, { k: 'Notre rappel', v: maj(relanceJour) + ' · une fois' }, { k: 'Acompte', v: acomptePct ? acomptePct + ' % à votre oui' : 'Aucun' }])
      .concat(LV.some((l) => l.ded) ? [{ k: 'L’Essai', v: 'Avant la création · ' + fmt(prix('SUP·30')) + ', déduits' }] : []).concat(suiteCommune);
    const besoinAchat = LV.filter((l) => l.pdt && typeof l.st === 'number' && bes(l) > l.st).map((l) => (bes(l) - l.st) + (l.nst ? ' ' : ' × ') + nomSt(l, bes(l) - l.st));
    const reserves = LV.filter((l) => l.pdt && typeof l.st === 'number' && l.st > 0).map((l) => Math.min(bes(l), l.st) + (l.nst ? ' ' : ' × ') + nomSt(l, Math.min(bes(l), l.st)));
    const ecrits = [{ k: 'Fiche cliente', v: pret ? locks + ' locks ' + LNOM[lgi] + (S.recompte ? ', comptées ce jour.' : ', gardées de sa fiche.') + (vide(R.lavage_qui) ? '' : ' Lavage : ' + VAL_CLIENTE.lavage_qui[R.lavage_qui] + '.') + ' Rythme conseillé : ' + conseille + ' semaines.' : 'Rien encore.' },
      { k: 'Consultation', v: (fiche ? dabord + COURT[S.bilan] : '') + ' · ' + tous.filter((ch: any) => visible(ch) && !vide(R[ch.id])).length + ' réponses rangées, une par question.' }]
      .concat(aDevis ? [{ k: 'Devis', v: E.length + ' propositions' + (choix != null ? ' · ' + E[choix].nom + ' acceptée.' : issue === 'reflechit' ? ' · en attente.' : issue === 'refuse' ? ' · refusé, sans relance.' : '.') }] : [])
      .concat(Object.keys(prixO).filter((id) => typeof prixO[id] === 'number' && prixO[id] !== prixMaison(id) && LV.some((l) => l.id === id)).map((id) => ({ k: 'Prix convenu', v: LG[id].n + ' : ' + fmt(prixO[id]) + ', ce devis seulement.' })))
      .concat(Object.keys(prixM).filter((id) => prixM[id] !== prixCatalogue(id) && LV.some((l) => l.id === id)).map((id) => ({ k: 'Catalogue', v: LG[id].n + ' : ' + fmt(prixM[id]) + ' pour toutes.' })))
      .concat(aDevis && rem ? [{ k: rem.code ? 'Code' : 'Remise', v: rem.code ? rem.code + ' · ' + gain(rem) + (issue === 'choisit' ? ' · utilisé, il se ferme.' : ' · gardé jusqu’à ' + finDit(rem) + '.') : gain(rem) + ' · au nom du maître.' }] : [])
      .concat(issue === 'choisit' && placeAuCarnet ? [{ k: 'Rendez-vous', v: maj(jourDit(placeAuCarnet)) + ' · ' + heureSe + (ouiAuDevis ? ' · place tenue 24 h.' : '.') }, { k: 'Acompte', v: ouiAuDevis ? fmt(acompte) + ' · lien envoyé.' : fmt(acompteDit) + ' · après son oui au devis.' }] : [])
      .concat(issue === 'choisit' && reserves.length ? [{ k: 'La Gamme', v: 'Réservé : ' + reserves.join(', ') + '.' }] : [])
      .concat(issue === 'choisit' && besoinAchat.length ? [{ k: 'Achats', v: 'Besoin posé : ' + besoinAchat.join(', ') + '.' }] : [])
      .concat(relanceOui || relanceF3 ? [{ k: 'Relance', v: maj(relanceJour) + ' · une seule, annulée dès sa réponse.' }] : [])
      .concat((issue === 'plus_tard' || issue === 'refuse') && motifI != null ? [{ k: 'Motif', v: MOTIFS[motifI][0] + '.' }] : [])
      .concat(fid === 'f5' && R.f5_satisfaction && R.f5_satisfaction <= 2 ? [{ k: 'À traiter', v: 'Satisfaction à ' + R.f5_satisfaction + ' sur 5 · le maître rappelle.' }] : [])
      .concat([{ k: 'Ma Couronne', v: 'Le bilan et ' + (aDevis ? 'le devis' : 'le verdict') + ' y paraissent.' }, { k: 'Aujourd’hui', v: fid === 'f3' ? (relanceF3 ? 'Carte « À traiter » : ' + (verdict === 'Soin' ? 'plan de soin' : 'restauration') + ' à proposer' + (R.f3_priorite === 'Urgent' ? ' · urgent.' : '.') : 'Rien à suivre.') : issue === 'choisit' ? 'Suivre l’acompte.' : relanceOui ? 'Carte « À traiter », trois jours après la relance.' : 'Rien à suivre.' }]);

    /* ── Temps 5 · Son suivi : l'acompte, la séance, puis chaque venue règle ce qui s'y fait ── */
    const SL = suivable ? E[choix].ls : [];
    const aPayer = netChoisi - deduit;
    const parW: any = {}; const nomsW: any = {};
    const ajoute = (w: any, x: any, l: any) => { parW[w] = (parW[w] || 0) + x; (nomsW[w] = nomsW[w] || []).push(l.nom); };
    SL.forEach((l) => { if (l.ded) return; if (l.ven && l.ws && l.ws.length) l.ws.forEach((w: any) => ajoute(w, l.u - (l.rl ? l.rl / l.n : 0), l)); else ajoute(l.w, l.xof, l); });
    const essaiL = SL.find((l) => l.ded);
    const essaiDu = essaiL ? Math.min(prix(essaiL.id), Math.max(0, aPayer - acompte)) : 0;
    /* Remise, consultation, acompte et Essai comptent d'abord sur la séance ; ce qui dépasse passe à la venue suivante */
    const dus: any = {};
    { let credit = (choix != null ? E[choix].rem : 0) + deduit + acompte + essaiDu; Object.keys(parW).map(Number).sort((x, y) => x - y).forEach((w) => { const c = Math.min(credit, parW[w]); dus[w] = parW[w] - c; credit -= c; }); }
    const semainesS = docVenues.map((x) => x.w).concat(Object.keys(parW).map(Number).filter((w) => w > 0)).filter((w, i, a) => a.indexOf(w) === i).sort((x, y) => x - y);
    const gamme0 = SL.some((l) => l.pdt && l.w === 0);
    const moins = [E[choix || 0] && suivable && E[choix].rem ? 'la remise' : '', deduit ? 'la consultation' : '', 'l’acompte', essaiDu ? 'l’Essai' : ''].filter(Boolean);
    const pasS: any[] = !suivable ? [] : ((acompte ? [{ cle: 'acompte', date: jourMois(AUJ), sous: 'Aujourd’hui', titre: 'Acompte', plus: [], du: acompte, note: acomptePct + ' % · place tenue 24 h' }] : []) as any[])
      .concat(essaiL ? [{ cle: 'essai', date: 'Avant', sous: 'la création', titre: 'Essai', plus: [], du: essaiDu, note: 'Déduit de la création' }] : [])
      .concat([{ cle: 'seance', date: jourMois(placeAuCarnet), sous: jourNom(placeAuCarnet) + ' · ' + heureSe, titre: s0 ? s0.titre : 'Votre séance', plus: (s0 ? s0.plus : []).concat(gamme0 ? [{ t: 'La Gamme' }] : []), du: dus[0] || 0, dit: 'Déjà réglée', note: !dus[0] ? '' : fmt(parW[0] || 0) + ', moins ' + moins.join(', ').replace(/, ([^,]*)$/, ' et $1'),
        venue: { semaine: 0, rdvId: posee0 ? posee0.id : undefined, iso: isoDe(placeAuCarnet) } }])
      /* La Retouche comprise se reconnaît à son nom, comme au programme : posée au Carnet, c'est SON rendez-vous qui donne le jour. */
      .concat(semainesS.map((w) => { const x = docVenues.find((y) => y.w === w); const retoucheIci = !!x && (x.titre === 'Retouche' || (x.plus || []).some((p: any) => p.t === 'Retouche')); const pw = poseeDe(w, retoucheIci); const d = (pw ? dateIso(pw.iso) : null) || dans(7 * w, place); const v = parW[w] || 0; const ns = (nomsW[w] || []).filter((t: any, i: any, a: any) => a.indexOf(t) === i);
        return { cle: 'w' + w, date: jourMois(d), sous: jourNom(d), titre: x ? x.titre : ns[0], plus: x ? x.plus : ns.slice(1).map((t: any) => ({ t })), du: dus[w] || 0, note: dus[w] && dus[w] < v ? fmt(v) + ', une part déjà réglée' : '', dit: dus[w] ? '' : v ? 'Déjà réglée' : x && x.etat === 'À réserver' ? 'Hors devis' : 'Comprise',
          venue: Object.assign({ semaine: w }, retoucheIci ? { retouche: true } : {}, { rdvId: pw ? pw.id : undefined, iso: isoDe(d) }) }; }));
    const payes = pasS.filter((x) => x.du > 0);
    /* Les moyens de la Caisse, leurs frais, la caisse où l'argent se range */
    const MOY: any = {
      especes: { v: 'especes', nom: 'Espèces', dit: 'Espèces' },
      mtn: { v: 'mobile', nom: 'Payer par MTN', sous: 'La demande part sur son téléphone', dit: 'Par MTN', pct: 1.6, qui: 'MTN', maison: true, auto: true, caisse: 'MTN Collection' },
      kkm: { v: 'mobile', nom: 'KkiaPay', sous: 'Moov, Celtiis ou MTN', dit: 'Par KkiaPay', pct: 1.6, qui: 'KkiaPay', auto: true, caisse: 'KkiaPay' },
      deja: { v: 'mobile', nom: 'Elle l’a déjà envoyé', sous: 'L’argent est arrivé par MTN', dit: 'MTN, déjà envoyé', ref: true, caisse: 'MTN MoMoPay' },
      tpe: { v: 'carte', nom: 'TPE KkiaPay', sous: 'Elle pose sa carte', dit: 'Carte, TPE KkiaPay', pct: 2.3, qui: 'KkiaPay', ref: true, caisse: 'KkiaPay' },
      qr: { v: 'carte', nom: 'QR KkiaPay', sous: 'Elle paie sur son téléphone', dit: 'QR KkiaPay', pct: 2.3, qui: 'KkiaPay', auto: true, caisse: 'KkiaPay' },
      terminal: { v: 'carte', nom: 'Terminal de la banque', sous: 'La carte tendue au terminal', dit: 'Carte, terminal', pct: 2.3, qui: 'de carte', maison: true, ref: true },
      cheque: { v: 'cheque', nom: 'Chèque', dit: 'Chèque, à déposer', ref: true },
      virement: { v: 'autre', nom: 'Virement bancaire', dit: 'Virement', ref: true }, wave: { v: 'autre', nom: 'Wave', dit: 'Wave', ref: true }, revolut: { v: 'autre', nom: 'Revolut', dit: 'Revolut', ref: true },
      paypal: { v: 'autre', nom: 'PayPal', dit: 'PayPal', ref: true }, zelle: { v: 'autre', nom: 'Zelle', dit: 'Zelle', ref: true }, interac: { v: 'autre', nom: 'Interac', dit: 'Interac', ref: true },
    };
    const fraisDe = (x: any, m: any) => (MOY[m].pct ? Math.ceil(Math.round(x * MOY[m].pct * 100) / 10000) : 0);
    const cleS = [choix, dateI, loin, aPayer].join('|');
    const vers: any[] = (ctx.versements ? ctx.versements : S.vers && S.vers.cle === cleS ? S.vers.l : []).filter((y: any) => y && y.x > 0 && MOY[y.m]);
    const regle = Math.min(aPayer, vers.reduce((s: any, y: any) => s + y.x, 0));
    const resteS = Math.max(0, aPayer - regle);
    /* L'argent reçu se pose dans l'ordre : l'acompte, l'Essai, la séance, puis les venues */
    { let bas = 0; payes.forEach((x: any) => { x.bas = bas; x.eu = Math.max(0, Math.min(x.du, regle - bas)); bas += x.du; x.par = []; let c = 0; vers.forEach((y: any) => { if (c < x.bas + x.du && c + y.x > x.bas) x.par.push(y); c += y.x; }); }); }
    const prochain: any = payes.find((x: any) => x.eu < x.du) || null;
    const duR = prochain ? prochain.du - prochain.eu : 0;
    const recu = (x: any, m: any, plus: any) => ctx.pose({ vers: { cle: cleS, l: vers.concat([Object.assign({ x: Math.max(1, Math.min(resteS, Math.round(x))), m }, plus || {})]) }, pan: null });
    /* Le panneau « Comment elle paie » : il se referme à chaque versement */
    const cleP = cleS + '|' + vers.length;
    const pan = prochain && S.pan && S.pan.cle === cleP ? S.pan : null;
    const posePan = (x: any) => ctx.pose({ pan: Object.assign({ cle: cleP, v: 'mobile', m: 'mtn', x: null, ref: '', lien: false }, pan || {}, x) });
    const pm = pan && MOY[pan.m] ? pan.m : 'mtn'; const pf = MOY[pm];
    const px = !pan || pan.x == null ? duR : pan.x === '' ? 0 : Math.max(0, Math.min(resteS, Number(pan.x) || 0));
    const pfr = fraisDe(px, pm); const pct = pf.pct ? String(pf.pct).replace('.', ',') + ' %' : '';
    const TUI = [['especes', 'Espèces', 'especes'], ['mobile', 'Mobile money', 'mtn'], ['carte', 'Carte', 'tpe'], ['cheque', 'Chèque', 'cheque'], ['autre', 'Autres', 'virement']];
    const tuilesP = !pan ? [] : TUI.map((x) => ({ t: x[1], on: () => posePan({ v: x[0], m: x[2] }), style: pile(pan.v === x[0], ';flex:1 1 104px;justify-content:center') }));
    const optionsP = !pan || pan.v === 'especes' || pan.v === 'cheque' ? [] : Object.keys(MOY).filter((m) => MOY[m].v === pan.v).map((m) => ({ t: gn(MOY[m].nom), s: gn(MOY[m].sous || ''), sS: MOY[m].sous ? 'font-size:13px;line-height:1.35;font-weight:400;color:#4A4D6B' : 'display:none', on: () => posePan({ m }),
      style: 'display:flex;flex-direction:column;gap:2px;justify-content:center;text-align:left;font:inherit;font-size:15px;font-weight:500;min-height:' + (MOY[m].sous ? 60 : 48) + 'px;padding:8px 14px;border-radius:3px;color:#131532;background:#FFFFFF;border:1px solid ' + (pm === m ? '#1E2150' : '#D3D5E5') + ';border-left:3px solid ' + (pm === m ? '#B97A4A' : '#D3D5E5') }));
    const paieDit = !pan ? '' : !px ? 'Posez un montant.' : gn(pfr ? 'Frais ' + pf.qui + ' ' + pct + ' : + ' + fmt(pfr) + '. ' + (pm === 'tpe' ? 'Tapez ' + fmt(px) + ' au TPE : elle paie ' : pm === 'terminal' ? 'À passer au terminal : ' : 'Elle paie ') + fmt(px + pfr) + '.' : 'Aucun frais.')
      + (px < duR ? ' Il restera ' + fmt(duR - px) + ' sur cette ligne.' : px > duR ? ' ' + fmt(px - duR) + ' en avance, pour la suite.' : '');
    const panneau = { titre: gn('Comment elle paie'), montant: !pan || pan.x == null ? duR : pan.x, onMontant: (e: any) => { const t = String(e.target.value || '').replace(/[^0-9]/g, ''); posePan({ x: t === '' ? '' : Math.min(resteS, Number(t)) }); },
      aRef: !!pan && !!pf.ref, ref: pan ? pan.ref || '' : '', onRef: (e: any) => posePan({ ref: String(e.target.value || '').slice(0, 40) }), dit: paieDit,
      caisse: pf.caisse ? 'Caisse ' + pf.caisse : '', sCaisse: pf.caisse ? 'font-size:14px;color:#4A4D6B' : 'display:none',
      payer: () => { if (px > 0) recu(px, pm, { ref: pf.ref ? (pan && pan.ref || '').trim() : '' }); }, payerLabel: pm === 'qr' ? 'Montrer le QR' : (pf.auto ? 'Demander ' : 'Encaisser ') + fmt(pf.maison ? px + pfr : px),
      sPayer: 'font:inherit;font-size:16px;font-weight:500;min-height:52px;padding:10px 22px;border-radius:3px;border:1px solid ' + (px ? '#B97A4A' : '#D3D5E5') + ';background:' + (px ? '#B97A4A' : '#EDEEF4') + ';color:' + (px ? '#131532' : '#4A4D6B'),
      lien: () => posePan({ lien: true }), lienLabel: pan && pan.lien ? 'Lien envoyé' : 'Envoyer le lien', sLien: pile(!!(pan && pan.lien), ';min-height:52px;padding:10px 18px'), fermer: () => ctx.pose({ pan: null }) };
    const sansRef = vers.filter((y: any) => MOY[y.m].ref && !y.ref);
    const moyDit = (y: any) => (y.dit ? y.dit : y.via ? y.via + ', en ligne' : MOY[y.m].dit);
    const bRecu = 'font:inherit;font-size:15px;font-weight:500;min-height:48px;padding:8px 18px;border-radius:3px;border:1px solid #B97A4A;background:#B97A4A;color:#131532';
    /* LE CALENDRIER DANS LA LIGNE (Yéman, 25 décembre 2026) : une seule ligne ouverte à la fois (S.cal.cle), ses jours
       où il reste une place pour elle, puis les heures libres du jour choisi (S.cal.jour). L'heure touchée pose au
       Trône et referme ; « Ouvrir le rendez-vous » reste là pour le maître, les soins et la note. */
    const jourCourt = (d: any) => d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
    const heureCourte = (h: string) => { const p = String(h).split(':'); return Number(p[0]) + ' h' + (p[1] && p[1] !== '00' ? ' ' + p[1] : ''); };
    const sCalLien = 'font:inherit;font-size:13px;font-weight:500;line-height:1.3;min-height:44px;padding:4px;border:0;background:transparent;color:#7C4C2C;text-decoration:underline;text-underline-offset:3px;text-align:left;cursor:pointer';
    const calendrierDeLaLigne = (x: any, cal: any) => {
      if (!cal || !ctx.joursLibresDeLaVenue || !ctx.poseLeJour) return { aCal: false };
      const poseLeJour = ctx.poseLeJour;
      const jours = ctx.joursLibresDeLaVenue(x.venue);
      const choisi = cal.jour ? jours.find((j) => j.iso === cal.jour) : undefined;
      const dJ = choisi ? dateIso(choisi.iso) : null;
      return {
        aCal: true,
        calTitre: x.venue.rdvId ? 'Changer le jour' : 'Poser au Carnet',
        calVide: jours.length ? '' : 'Aucune place pour elle dans les quatre semaines autour de ce jour. La fenêtre du rendez-vous cherche plus loin.',
        calJours: jours.map((j) => ({ t: jourCourt(dateIso(j.iso)), on: () => ctx.pose({ cal: { cle: x.cle, jour: j.iso } }),
          style: pile(j.iso === cal.jour, ';flex:0 0 auto;min-height:44px;padding:6px 12px;font-size:14px;white-space:nowrap' + (j.iso === x.venue.iso && j.iso !== cal.jour ? ';border-color:#B97A4A' : '')) })),
        sCalJours: jours.length ? 'display:flex;gap:8px;overflow-x:auto;padding:2px 0 6px' : 'display:none',
        calDit: choisi && dJ ? 'Les heures libres du ' + jourNom(dJ).toLowerCase() + ' ' + jourMois(dJ) : jours.length ? 'Choisissez le jour, puis l’heure.' : '',
        sCalDit: 'font-size:14px;line-height:1.4;color:#4A4D6B',
        calHeures: choisi ? choisi.heures.map((h) => ({ t: heureCourte(h), on: () => { poseLeJour(x.venue, choisi.iso, h); ctx.pose({ cal: null }); }, style: pile(false, ';min-height:44px;padding:6px 12px;font-size:14px') })) : [],
        sCalHeures: choisi ? 'display:flex;flex-wrap:wrap;gap:8px' : 'display:none',
        calOuvre: () => { if (ctx.ouvreLaVenue) ctx.ouvreLaVenue(x.venue); },
        calOuvreLabel: x.venue.rdvId ? 'Ouvrir le rendez-vous' : 'Ouvrir la fenêtre du rendez-vous',
        calFerme: () => ctx.pose({ cal: null }),
        sCalLien,
      };
    };
    const suiviPas = pasS.map((x: any, i) => { const k = payes.indexOf(x); const fait = k >= 0 && x.eu >= x.du; const tour = k >= 0 && x === prochain;
      const calIci = S.cal && S.cal.cle === x.cle && x.venue && ctx.joursLibresDeLaVenue && ctx.poseLeJour ? S.cal : null;
      const par = k >= 0 ? x.par.map(moyDit).filter((t: any, j: any, a: any) => a.indexOf(t) === j).join(' + ') : '';
      const etat = fait ? 'Réglé' : tour ? (x.eu ? 'Reçu ' + fmt(x.eu) : '') : k >= 0 ? 'À venir' : x.dit || '';
      return { date: x.date, sous: x.sous, titre: x.titre, plus: x.plus, sPlus: x.plus.length ? 'display:flex;flex-wrap:wrap;gap:6px' : 'display:none', note: x.note, sNote: x.note ? 'font-size:14px;line-height:1.4;color:#4A4D6B' : 'display:none',
        prix: x.du ? fmt(x.du) : '', sPrix: x.du ? 'font-family:' + SERIF + ';font-size:26px;line-height:1.2;font-variant-numeric:lining-nums tabular-nums;white-space:nowrap' : 'display:none',
        etat, sEtat: etat ? 'font-size:14px;line-height:1.35;white-space:nowrap;' + (fait ? 'font-weight:500;color:#131532' : 'color:#4A4D6B') : 'display:none',
        par, sPar: par ? 'font-size:13px;line-height:1.35;color:#4A4D6B' : 'display:none', aBouton: tour && !pan, bouton: x.eu ? 'Encaisser le reste' : 'Encaisser', sBouton: bRecu, on: () => posePan({}), aPanneau: tour && !!pan,
        /* Le jour se change ici : le calendrier s'ouvre dans la ligne quand le Trône sait les places (25 décembre 2026) ;
           sinon le Trône ouvre sa fenêtre du rendez-vous sur cette venue. */
        aJour: !!(ctx.ouvreLaVenue && x.venue), jourLabel: x.venue && x.venue.rdvId ? 'Changer le jour' : 'Poser au Carnet',
        jour: () => { if (!x.venue) return; if (ctx.joursLibresDeLaVenue && ctx.poseLeJour) ctx.pose({ cal: calIci ? null : { cle: x.cle } }); else if (ctx.ouvreLaVenue) ctx.ouvreLaVenue(x.venue); },
        sJour: 'font:inherit;font-size:13px;font-weight:500;line-height:1.3;min-height:44px;margin:2px 0 0 -4px;padding:4px;border:0;background:transparent;color:#7C4C2C;text-decoration:underline;text-underline-offset:3px;text-align:left;cursor:pointer',
        ...calendrierDeLaLigne(x, calIci),
        style: 'display:flex;gap:16px;align-items:stretch;padding:0 14px', sBloc: 'border-radius:3px;background:' + (tour ? '#FAF6EE' : 'transparent') + ';box-shadow:inset 3px 0 0 ' + (tour ? '#B97A4A' : 'transparent'),
        sPoint: 'flex:0 0 auto;width:11px;height:11px;box-sizing:border-box;margin-top:27px;border-radius:2px;border:1px solid ' + (tour ? '#B97A4A' : '#1E2150') + ';background:' + (fait ? '#1E2150' : tour ? '#B97A4A' : '#FFFFFF'),
        sFil: 'flex:1 1 auto;width:1px;background:' + (i === pasS.length - 1 ? 'transparent' : '#D3D5E5') }; });
    const suiviEtat = !prochain ? 'Tout est réglé' : prochain.cle === 'acompte' ? 'Acompte attendu' : 'En cours';
    const suiviChiffres = [['À payer', aPayer], ['Réglé', regle], ['Reste', resteS]].map((x) => ({ k: x[0], v: fmt(x[1]) }));
    const barreS = 'height:6px;border-radius:2px;background:#D6A06F;width:' + (aPayer ? Math.round((regle / aPayer) * 100) : 0) + '%;transition:width .24s ease-out';
    const suiviOu = [{ k: 'L’équipe', t: 'Facturation', d: 'Et dans sa fiche' }, { k: gn('Pour elle'), t: 'Ma Couronne', d: 'Ses venues, ses versements' }, { k: 'Prochain bilan', t: dBilan ? jourMois(dBilan) : 'Dans ' + wBilan + ' semaines', d: 'Nouvelle mesure des locks' }];
    const docVersements = payes.map((x) => ({ d: x.date, t: x.cle === 'seance' ? 'Votre séance' : x.titre, p: fmt(x.du) }));
    const aConfirmer = semainesS.length;
    const ecritsSuivi = !suivable ? [] : [{ k: 'Facturation', v: E[choix].nom + ' : ' + fmt(aPayer) + '. Réglé ' + fmt(regle) + ', reste ' + fmt(resteS) + '.' },
      { k: 'À traiter', v: prochain && prochain.cle === 'acompte' ? 'Suivre l’acompte.' : prochain ? 'Encaisser ' + fmt(duR) + (prochain.cle === 'essai' ? ', à l’Essai.' : ', le ' + prochain.date.replace(/\.$/, '') + '.') : 'Rien : tout est réglé.' },
      { k: 'Rendez-vous', v: 'Séance le ' + jourMois(placeAuCarnet) + (aConfirmer ? ' · ' + aConfirmer + ' venue' + (aConfirmer > 1 ? 's' : '') + ' à confirmer.' : '.') },
      { k: 'Ma Couronne', v: 'Le même suivi, en direct.' }]
      .concat(vers.length ? [{ k: 'Versement', v: fmt(vers[vers.length - 1].x) + ' · ' + moyDit(vers[vers.length - 1]) + (MOY[vers[vers.length - 1].m].caisse ? ' · caisse ' + MOY[vers[vers.length - 1].m].caisse : '') + '.' }] : [])
      .concat(sansRef.length ? [{ k: 'À pointer', v: sansRef.map((y: any) => fmt(y.x) + ', ' + MOY[y.m].dit).join(' ; ') + ' : il manque la référence.' }] : []);
    /* Sur son téléphone : quatre façons de payer, frais dits avant */
    const TELM = [['MTN', 'mtn'], ['Moov', 'kkm'], ['Celtiis', 'kkm'], ['Carte', 'qr']];
    const telMoyens = temps === 4 && prochain ? TELM.map((x) => ({ t: x[0], p: fmt(duR + fraisDe(duR, x[1])), on: () => recu(duR, x[1], { via: x[0] }), style: 'display:flex;flex-direction:column;gap:2px;align-items:flex-start;text-align:left;font:inherit;min-height:56px;padding:8px 12px;border-radius:3px;border:1px solid #7B82AD;background:#FFFFFF;color:#131532' })) : [];

    /* ── Son téléphone ── */
    const courtDe = (ls: any) => { const xs = ls.map((l: any) => maj(l.cl) + qDe(l)); return xs.length > 4 ? xs.slice(0, 3).join(' · ') + ' · et ' + (xs.length - 3) + ' autres' : xs.join(' · '); };
    const carteTel = (p: any) => ({ nom: p.nom + (cons === p.j ? ' · conseillée' : ''), prix: fmt(p.net), resume: courtDe(p.ls), on: () => ctx.pose({ issue: 'choisit', choix: p.j, date: null, motif: null, temps: Math.max(2, temps) }),
      style: 'display:flex;flex-direction:column;gap:4px;text-align:left;font:inherit;border-radius:3px;padding:12px;min-height:52px;color:#131532;background:#FFFFFF;border:1px solid ' + (choix === p.j ? '#1E2150' : '#D3D5E5') + ';border-left:3px solid ' + (choix === p.j ? '#B97A4A' : '#D3D5E5') });
    const carteDate = (d: any, i: any) => ({ nom: jourDit(d), prix: HEURES[i], resume: '', on: () => ctx.pose({ date: i }), style: carteTel({ nom: '', t: 0, ls: [], j: -9 }).style.replace('#D3D5E5;border-left:3px solid #D3D5E5', (dateI === i ? '#1E2150' : '#D3D5E5') + ';border-left:3px solid ' + (dateI === i ? '#B97A4A' : '#D3D5E5')) });
    const L1 = (xs: any) => xs.filter(Boolean).map((t: any) => ({ t }));
    const pourElle = (aDevis ? LV : []).filter((l) => !l.cy).map((l) => maj(l.cl)).filter((t, i, a) => a.indexOf(t) === i).slice(0, 6);
    const tel = temps === 0 ? { etat: 'En attente', titre: 'Bienvenue', lignes: L1([cl ? cl.civ : 'Maison MND', fiche ? '' : 'Votre consultation commence.']), cartes: [], bulles: [], pied: 'La Maison MND · Cotonou' }
      : temps === 1 ? { etat: 'En direct', titre: 'Votre consultation', lignes: L1((pourElle.length ? ['Pour vous'] : ['Nous regardons votre couronne.']).concat(pourElle)), cartes: [], bulles: [], pied: fid === 'f3' ? 'Votre maître vous explique la suite.' : 'Vos propositions arrivent.' }
      : temps === 2 && fid === 'f3' ? { etat: 'En direct', titre: 'Votre expertise', lignes: L1([verdict ? verdictTitre : 'Nous regardons votre couronne.', verdict && R.f3_priorite ? PRIO[R.f3_priorite] || '' : '']), cartes: [], bulles: [], pied: 'Votre maître vous explique la suite.' }
      : temps === 2 && issue === 'choisit' && choix != null && (dateI != null || posee0) ? { etat: 'Réservé', titre: 'C’est réservé', lignes: L1([maj(jourDit(placeAuCarnet)) + ' · ' + heureSe, E[choix].nom + ' · ' + fmt(netChoisi)].concat(ouiAuDevis ? ['Acompte : ' + fmt(acompte), 'Place tenue 24 h'] : ['Acompte : après son oui au devis'])), cartes: [], bulles: [], pied: ouiAuDevis ? 'Le lien de l’acompte est dans WhatsApp.' : 'L’acompte se demande quand elle a dit oui au devis.' }
      : temps === 2 && issue === 'choisit' && choix != null ? { etat: 'En direct', titre: 'Votre place', lignes: L1([E[choix].nom + ' · ' + fmt(netChoisi)]), cartes: PLACES.map(carteDate), bulles: [], pied: 'Touchez votre jour.' }
      : temps === 2 && issue === 'reflechit' ? { etat: 'WhatsApp', titre: 'Vos propositions', lignes: [], cartes: [], bulles: [{ texte: messageDevis, signe: ctx.devise }, { texte: messageRelance, signe: ctx.devise }], pied: 'La Maison MND · Cotonou' }
      : temps === 2 && (issue === 'plus_tard' || issue === 'refuse') ? { etat: 'Fermé', titre: 'Merci de votre visite', lignes: L1(['Vos propositions restent dans Ma Couronne.']), cartes: [], bulles: [], pied: 'La Maison MND · Cotonou' }
      : temps === 2 ? { etat: 'En direct', titre: aDevis ? 'Vos ' + nMot + ' propositions' : 'Votre consultation', lignes: L1([aDevis && rem ? (rem.code ? 'Votre code : ' : 'Votre remise : ') + gain(rem) : '']), cartes: E.map(carteTel), bulles: [], pied: aDevis ? 'Touchez votre choix.' : 'Vos propositions arrivent.' }
      : temps === 4 ? { etat: 'Ma Couronne', titre: 'Votre suivi', lignes: L1([E[choix].nom + ' · ' + fmt(aPayer), 'Réglé : ' + fmt(regle), resteS ? 'Reste : ' + fmt(resteS) : 'Tout est réglé.', 'Votre séance : ' + jourDit(placeAuCarnet) + ' · ' + heureSe, prochain ? (prochain.cle === 'acompte' ? 'Acompte à régler' : prochain.cle === 'essai' ? 'Essai à régler' : 'À régler le ' + prochain.date) + ' : ' + fmt(duR) : '']),
        cartes: [], bulles: [], pied: semainesS.length ? 'Ensuite : ' + semainesS.map((w) => jourMois(dans(7 * w, place))).join(' · ') : 'La Maison MND · Cotonou' }
      : { etat: 'WhatsApp', titre: 'Votre bilan', lignes: [], cartes: [], bulles: [{ texte: (cl ? cl.civ + ', v' : 'V') + 'otre bilan est prêt. Il vous attend dans Ma Couronne.', signe: ctx.devise }], pied: 'La Maison MND · Cotonou' };

    /* ── Rubis, en une phrase ── */
    const neufs = S.dernier ? lignesDv.filter((l) => l.style.indexOf('#FAF1E9') >= 0).map((l) => l.nom) : [];
    const rubis = temps === 0 ? (!cl ? 'Qui s’assoit ?' : cl.suggere != null ? COURT[cl.suggere] + ' suggéré. ' + cl.pourquoi + '.' : 'Nouvelle venue : choisissez son bilan.')
      : temps === 1 ? (!locks ? 'Il manque les locks.' : !aLg ? 'Il manque la longueur.' : fid === 'f3' ? (verdict ? 'Verdict lu : ' + verdictTitre.toLowerCase() + '.' : 'Regardez les locks : le verdict se lit.') : !aDevis ? dv.vide : avant && avant.length === E.length && E.some((p, j) => p.t < avant[j] && p.ls.some((l) => l.id === 'PLT·60·WD·C')) ? 'Le 2 en 1 remplace détox et soin.' : neufs.length ? neufs[0] + ' : entré au devis.' : S.dernier && aPrevoirL.some((c) => c.src === S.dernier) ? 'Noté. À prévoir, hors total.' : E.length < 2 ? 'Il en faut deux : répondez encore.' : E.length + ' propositions prêtes.')
      : temps === 2 ? (fid === 'f3' ? (verdict ? 'Ouvrez la suite : tout est déjà rempli.' : 'Il manque le verdict.') : !aDevis ? dv.vide : E.length < 2 ? 'Il en faut deux : ajoutez une ligne.' : issueFaite ? 'La suite est posée.' : issue === 'choisit' ? (choix == null ? 'Quelle proposition ?' : 'Il manque sa place.') : issue === 'plus_tard' ? 'Un motif, et la fiche se ferme.' : cons >= 0 ? 'Conseillée : ' + E[cons].nom + '.' + (!forts.length ? '' : repondTout(E[cons].ls) ? ' Elle répond à tout.' : ' ' + forts.find((b) => !repond(E[cons].ls, b)).rep.slice().sort((a: any, b: any) => b.gr - a.gr)[0].nom + ' : à prévoir.') + (plafond && parMois > plafond ? ' Entretien au-dessus de son budget.' : '') : 'Aucune fiche ne se ferme sans suite.')
      : temps === 4 ? (prochain && prochain.cle === 'acompte' ? 'L’acompte d’abord : la place tient 24 h.' : prochain ? 'Prochain versement : ' + fmt(duR) + (prochain.cle === 'essai' ? ', à l’Essai.' : ', le ' + prochain.date.replace(/\.$/, '') + '.') : 'Tout est réglé. Restent ses venues.')
      : cl && cl.nouvelle && !((S.nomN || '').trim() && (S.telN || '').trim()) ? 'Il manque son nom ou son WhatsApp.' : 'Tout est écrit. Rien ne se perd.';

    /* ── Avancer ── */
    /* LES PROPOSITIONS EN PDF, dans « Écrit dans le Trône » : une par proposition, prise ou non. */
    const pdfs = aDevis && ctx.pdfDeLaProposition && E.length >= 2 ? E.map((p) => ({ t: 'Proposition ' + (p.j + 1) + ' · ' + p.nom, on: () => { if (ctx.pdfDeLaProposition) ctx.pdfDeLaProposition(p.j); } })) : [];
    const TITRES = ['La cliente', 'La consultation', 'Son choix', 'Le bilan', 'Son suivi'];
    const peutAller = [true, !!fiche, !!fiche && !tigeSansPrix && !tigeSansTaille && (fid === 'f3' || (aDevis && E.length >= 2)), !!fiche && issueFaite, !!fiche && suivable];
    const fil = TITRES.map((nom, i) => { const ici = i === temps; const ouvert = peutAller[i];
      return { nom, n: String(i + 1), on: () => { if (ouvert) ctx.pose({ temps: i }); },
        style: 'display:flex;align-items:center;gap:8px;font:inherit;border-radius:3px;padding:6px 14px 6px 6px;min-height:44px;font-size:15px;font-weight:500;border:1px solid ' + (ici ? '#1E2150' : 'transparent') + ';background:' + (ici ? '#1E2150' : 'transparent') + ';color:' + (ici ? '#F6F1E7' : ouvert ? '#131532' : '#4A4D6B') + ';cursor:' + (ouvert ? 'pointer' : 'default'),
        sNum: 'display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:2px;font-family:' + SERIF + ';font-size:20px;line-height:1;background:' + (ici ? '#D6A06F' : ouvert ? '#EDEEF4' : '#F6F1E7') + ';color:#131532' }; });
    const dernierBloc = bi >= BL.length - 1;
    const peutSuite = temps === 0 ? !!fiche : temps === 1 ? (!dernierBloc || peutAller[2]) : temps === 2 ? issueFaite : true;
    const suite = () => {
      if (!peutSuite) return;
      if (temps === 0) ctx.pose({ temps: 1 });
      else if (temps === 1) ctx.pose(dernierBloc ? { temps: 2 } : { bloc: bi + 1 });
      else if (temps === 2) ctx.pose({ temps: 3 });
      else if (temps === 3 && suivable) ctx.pose({ temps: 4 });
      else ctx.pose(Object.assign({}, RAZ, { temps: 0, client: null, bilan: null, locks: null, longueur: null, rep: {}, recompte: false, dernier: null, avant: null, bloc: 0, edits: {}, env: null, horizon: null, koko: null, recherche: '', exp: null, loin: 0, rem: '', soinOffert: null, prixO: {}, remises: {}, remLigne: null, prevoirRetires: [], nomN: '', telN: '', homN: false, vers: null, pan: null, cal: null }));
    };
    const retour = () => { if (temps === 1 && bi > 0) ctx.pose({ bloc: bi - 1 }); else if (temps > 0) ctx.pose({ temps: temps - 1 }); };
    const suiteLabel = temps === 0 ? (Object.keys(rep).length ? 'Reprendre' : 'Commencer') : temps === 1 ? (dernierBloc ? (fid === 'f3' ? 'Voir le verdict' : 'Voir ses propositions') : 'Suivant') : temps === 2 ? 'Remettre le bilan' : temps === 3 && suivable ? 'Voir son suivi' : 'Nouvelle consultation';
    const suiteDit = peutSuite ? (temps === 1 ? pleins + ' sur ' + BL.length : '') : temps === 0 ? (cl ? 'Choisissez son bilan.' : 'Choisissez une cliente.') : temps === 1 ? (tigeSansTaille ? 'Il manque la taille ou le nombre de tiges.' : tigeSansPrix ? 'Il manque le prix par tige, au Catalogue.' : dv.vide || (fid === 'f3' ? 'Il manque le verdict.' : 'Il en faut deux : répondez encore.')) : fid === 'f3' ? 'Il manque le verdict.' : E.length < 2 ? 'Il en faut deux : ajoutez une ligne.' : 'Aucune fiche ne se ferme sans suite.';
    const suiteStyle = 'font:inherit;border-radius:3px;padding:12px 24px;min-height:52px;font-size:16px;font-weight:500;border:1px solid ' + (peutSuite ? '#B97A4A' : '#D3D5E5') + ';background:' + (peutSuite ? '#B97A4A' : '#EDEEF4') + ';color:' + (peutSuite ? '#131532' : '#4A4D6B') + ';cursor:' + (peutSuite ? 'pointer' : 'default');
    const retourStyle = 'font:inherit;border-radius:3px;padding:12px 18px;min-height:52px;font-size:15px;font-weight:500;border:1px solid #7B82AD;background:transparent;color:#131532;visibility:' + (temps > 0 ? 'visible' : 'hidden');
    const resume = [cl ? cl.nom : '', fiche ? COURT[S.bilan] : '', pret ? locks + ' locks · ' + LNOM[lgi] : '', locks ? calDit : ''].filter(Boolean).map((t) => ({ t }));

    return {
      titre: TITRES[temps], resume, fil, t0: temps === 0, t1: temps === 1, t2: temps === 2, t3: temps === 3, t4: temps === 4, aEcrits: temps >= 3, suiviNom: suivable ? (cl ? cl.civ + ' · ' : '') + E[choix].nom : '', suiviSous: 'Devis accepté le ' + jourMois(AUJ) + ' · facture ouverte', suiviEtat, suiviChiffres, barreS, suiviPas, suiviOu, tuilesP, aOptionsP: optionsP.length > 0, optionsP, panneau, telMoyens, aTelMoyens: telMoyens.length > 0, defaire: () => ctx.pose({ vers: { cle: cleS, l: vers.slice(0, -1) }, pan: null }), sDefaire: vers.length && !ctx.versements ? 'font:inherit;font-size:14px;font-weight:500;min-height:44px;padding:6px 14px;border-radius:3px;border:1px solid #7B82AD;background:#FFFFFF;color:#131532' : 'display:none', docVersements, docAVers: docVersements.length > 0,
      recherche: S.recherche || '', onRecherche: (e: any) => ctx.pose({ recherche: e.target.value }), clients, aClient: !!cl, aNouvelle: !!cl && !!cl.nouvelle, nomN: S.nomN || '', telN: S.telN || '', onNomN: (e: any) => ctx.pose({ nomN: String(e.target.value || '').slice(0, 40) }), onTelN: (e: any) => ctx.pose({ telN: String(e.target.value || '').slice(0, 20) }), civilites: [['Madame', false], ['Monsieur', true]].map((x) => ({ t: x[0], style: pile(!!S.homN === x[1], ''), on: () => ctx.pose({ homN: x[1] }) })), aHisto: !!H, hist, bilans,
      blocs, blocCompte: pleins + ' sur ' + BL.length, blocTitre: blocCourant.t, blocTete: !!blocCourant.tete, blocChamps: !blocCourant.tete, champs,
      locksVal: locks || '', onLocks: (e: any) => poseLocks(Number(e.target.value)), locksMoins: () => poseLocks(locks - 1), locksPlus: () => poseLocks(locks + 1),
      locksLabel: fid === 'f1' ? 'Locks prévues' : 'Nombre de locks', calibreDit: calDit || 'Posez le nombre', sourceDit, sourceStyle: 'font-size:14px;font-weight:500;color:' + (vieux || (cl && cl.vise && !S.recompte) ? '#7C4C2C' : '#4A4D6B'), longueurs,
      onglets, og0: temps === 1 && og === 0, og1: temps === 1 && og === 1, og2: og === 2 && temps > 0, dv, bilanBlocs, bilanVide: nBilan ? '' : 'Le bilan s’écrit à chaque réponse.', budgetDit, sBudget: budgetDit ? 'font-size:13px;line-height:1.45;color:' + (plafond && parMois > plafond ? '#7C4C2C' : '#4A4D6B') : 'display:none',
      aDevis2: temps === 2 && aDevis, aVerdict: temps === 2 && fid === 'f3', aHorizon: bascule, horizons, presets, onAjuste: () => ctx.pose({ ajuste: !ajusteOn }), ajusteLabel: ajusteOn ? 'Fini' : 'Ajuster', ajusteStyle: pile(ajusteOn, ';min-width:96px;justify-content:center'),
      /* LA REMISE GLOBALE, AU-DESSUS DES PROPOSITIONS (Yéman, 30 décembre 2026) : elle se touche et les trois se recalculent. */
      remPiles: ['', '5 %', '10 %', '15 %', '20 %'].map((t) => ({ t: t ? t.replace(' ', '\u00A0') : 'Aucune', style: pile(t ? !!rem && !rem.code && rem.pct === parseInt(t, 10) : !remTxt, ';min-width:64px;justify-content:center'), on: () => ctx.pose({ rem: t, envoye: false, dernier: null, avant: null }) })),
      soinsOfferts: deLaCreation && E.some((p) => p.ls.some((l: any) => l.offert)) ? SOINS_OFFERTS.filter((x) => LG[x[0]]).map((x) => ({ t: x[1], style: pile(soinOffert === x[0], ''), on: () => ctx.pose({ soinOffert: x[0], envoye: false }) })) : [],
      remVal: S.rem || '', onRem: (e: any) => ctx.pose({ rem: String(e.target.value || '').slice(0, 24), envoye: false, dernier: null, avant: null }), remOff: () => ctx.pose({ rem: '', envoye: false }), sRemOff: remTxt ? 'font:inherit;font-size:14px;font-weight:500;min-height:48px;padding:6px 14px;border-radius:3px;border:1px solid #7B82AD;background:#FFFFFF;color:#131532' : 'display:none',
      remDit: remNon || (!rem ? '' : rem.code ? 'Code reconnu · ' + gain(rem) + ' · jusqu’à ' + finDit(rem) : gain(rem) + ' sur tout le devis'), sRemDit: remNon || rem ? 'font-size:14px;line-height:1.4;font-weight:500;color:' + (remNon ? '#7C4C2C' : '#131532') : 'display:none',
      aCode: !!promo && promo.j >= 0 && !(rem && rem.code), codeLabel: promo ? 'Son code · ' + promo.code + ' · ' + gain(promo) : '', codeOn: () => ctx.pose({ rem: promo ? promo.code : '', envoye: false, dernier: null, avant: null }),
      marches, calcul: calcul + (calcul && koko ? ' Consultation réglée : − ' + fmt(koko) + (echelle ? ', déduits du Nouveau départ seulement.' : ', déduits de la proposition qu’elle choisit.') : ''), aPresets: !echelle, docReparation, docAReparation: docReparation.length > 0, aAPrevoir: aPrevoir.length > 0 || aRemettre.length > 0, aPrevoir, aRemettre, aForfaits: forfaits.length > 0, forfaits,
      issues, iChoisit: issue === 'choisit', iReflechit: issue === 'reflechit', iPlusTard: issue === 'plus_tard', iRefuse: issue === 'refuse', dates, placeTenueDit: posee0 ? 'Sa séance est au Carnet.' : ouiAuDevis ? 'Place tenue 24 h, le temps de l’acompte.' : 'L’acompte se demande après son oui au devis.', comptes, aComptes: comptes.length > 0, acompteUI, aKoko: KOKO > 0 && kokoPossible, kokoOn, kokoStyle: pile(!!koko), kokoLabel: 'Consultation réglée · ' + fmt(KOKO) + (echelle ? ' · sur le Nouveau départ' : ''),
      relanceDit: maj(relanceJour), messageRelance, motifs, motifDit, verdictTitre, verdictDit, verdicts,
      docQui: cl ? cl.civ : '', docDate, docNum: ctx.numero || '', docGenre: fiche ? GENRE[S.bilan] + ' · ' + dabord + COURT[S.bilan] : '', docTete, docAJauges: docJauges.length > 0 || docConstat.length > 0, docJauges, docConstat,
      docAEvol: docEvol.length > 0, docEvol, docEvolDit, docRythme, docAMois: !!H && H.mois.length > 0, docMois: H ? moisCases(H.mois) : [], docAProg: docProg.length > 0, docProg, docAvant, docSeance, docVenues, docFin,
      docHydra, docALavage: docLavage.length > 0, docLavage, docADevis: aDevis, docPropTitre: choix != null ? 'Votre choix · ' + E[choix].nom : 'Vos propositions', docProps, docChoix, docComptes, docCompris: !aDevis ? '' : [rem && choix == null ? (rem.code ? 'Votre code ' + rem.code + ' : ' + gain(rem) + ', compté, jusqu’à ' + finDit(rem) : 'Votre remise : ' + gain(rem) + ', comptée') : '', comprisDit(LV).length ? 'Compris : ' + comprisDit(LV).join(' · ') : ''].filter(Boolean).join(' · '), docSuite, ecrits: temps === 4 ? ecritsSuivi : ecrits, pdfs, aPdfs: pdfs.length > 0,
      envoye: !!S.envoye, envoyer: () => ctx.pose({ envoye: true }), envoyerLabel: S.envoye ? 'Envoyé' : 'Envoyer sur WhatsApp', envoyerStyle: 'font:inherit;border-radius:3px;padding:12px 22px;min-height:52px;font-size:16px;font-weight:500;border:1px solid ' + (S.envoye ? '#1E2150' : '#B97A4A') + ';background:' + (S.envoye ? '#1E2150' : '#B97A4A') + ';color:' + (S.envoye ? '#F6F1E7' : '#131532'),
      tel, rubis, retour, retourStyle, suite, suiteStyle, suiteLabel, suiteDit, demandePlaces,
      /* Ce que la consultation écrit dans le Trône quand le bilan est remis : des faits, sans style.
         Le devis, la séance, le bilan et la fiche se composent de là (rubis-effets-pur). */
      aEcrire: {
        cliente: cl, fiche: fid, genre: fiche ? GENRE[S.bilan] : '', court: fiche ? dabord + COURT[S.bilan] : '',
        pret, locks, longueur: aLg ? lgi : null, recompte: !!S.recompte, calibre: calDit, cm: R.meche_cm || 0, rythme: ry, rythmeConseille: conseille,
        reponses: tous.filter((ch: any) => visible(ch) && !vide(R[ch.id])).map((ch: any) => ({ id: ch.id, q: ch.l || ch.id, v: R[ch.id] })),
        aDevis, conseillee: cons,
        propositions: aDevis ? E.map((p) => ({ nom: p.nom, total: p.t, remise: p.rem, net: p.net, consultationDeduite: deduitPour(p), lignes: p.ls.map((l: any) => ({ id: l.id, nom: l.nom, clair: l.cl, n: l.n, u: l.u, xof: l.xof, w: l.w, ...(l.autreJour ? { autreJour: true } : {}), ...(l.rl ? { brut: l.brut, remise: l.rl, remiseDit: l.remDit } : {}), ven: !!l.ven, ws: l.ws || null, deduit: !!l.ded, produit: !!l.pdt, chezElle: l.g === 'm', forfait: !!l.inc, minutes: l.m || 0, dit: l.fix ? l.qd + ' · ' + FIXATION_OFFERTE : l.qd || '', contient: l.inc ? l.inc.filter((x: any) => !x[2] || true).map((x: any) => (LG[x[0]] ? LG[x[0]].n : eDe(x[0])) + (x[1] ? ' · semaine ' + x[1] : '') + (x[2] ? ' · offert' : '')) : null })) })) : [],
        remise: rem ? { nom: rem.nom, code: rem.code || '', pct: rem.pct || 0, xof: rem.xof || 0 } : null,
        faite: issueFaite, issue: fid === 'f3' ? (verdict ? 'verdict' : null) : issue, choix, motif: motifI != null ? MOTIFS[motifI][0] : '',
        place: place ? Object.assign({}, LIBRES[dateI]) : null,
        /* `consultationReglee` : la consultation cochée « réglée », avant tout choix
           (son téléphone la déduit de la proposition qu'elle prendra, lot 2). */
        consultationDeduite: deduit, consultationReglee: koko, acompte, acomptePct, reste, aPayer: netChoisi - deduit,
        relance: relanceOui || relanceF3, verdict, verdictTitre, priorite: fid === 'f3' ? R.f3_priorite || '' : '',
        messageDevis, messageRelance,
        doc: {
          tete: docTete.map((x) => ({ k: x.k, v: x.v })),
          jauges: Object.keys(JN).filter((k) => R[k]).map((k) => ({ nom: JN[k], note: String((MOTK[k] || MOTJ)[R[k]] || '').toLowerCase(), valeur: R[k] })),
          constat: docConstat.map((x: any) => x.t),
          reparation: docReparation.map((x) => x.ou + ' : ' + x.vu.charAt(0).toLowerCase() + x.vu.slice(1) + '. ' + x.fait + '.'),
          lavage: docLavage.map((x: any) => ({ k: x.k, t: x.t, d: x.d, e: x.e })),
          hydratation: docHydra.map((x: any) => ({ k: x.k, t: x.t, d: x.d, e: x.e })),
          suite: docSuite.map((x: any) => ({ k: x.k, v: x.v })),
          prochaine: prochaineDit,
        },
      },
    };
  }
