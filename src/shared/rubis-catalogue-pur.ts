/**
 * Rubis : le pont entre le moteur de la consultation et le Catalogue.
 *
 * Le moteur (rubis-vue-pur.ts) compose ses propositions avec des lignes du
 * Catalogue et de la Gamme. Il ne connaît pas leurs prix : ce module les lui
 * donne, chiffrés par le Trône pour la tête de la cliente, au prix exact que
 * la Caisse sonnera. Aucun prix n'est écrit ici, sauf les trois que Yéman a
 * fixés le 17 décembre 2026 et qui n'ont pas encore leur fiche au Catalogue.
 *
 * PUR : ni magasin, ni React, ni réseau. Le Trône lui passe ses fiches et ses
 * calculs (prix, durée, stock) ; il rend les lignes dans la forme du moteur.
 */
import type { LigneRubis } from './rubis-vue-pur';

/** Les lignes que Rubis sait proposer : leur clé (le code de la fiche au
    Catalogue, sinon son identifiant), puis l'emplacement dans le devis (deux
    lignes du même emplacement ne s'additionnent pas), le nom court de la
    Maison, et le besoin qu'elles servent. */
export const LIGNES_DE_RUBIS: Record<string, [emplacement: string, nom: string, besoin: string]> = {
  "8vx6ngqybx": ["Shampoing","Shampoing","lavage"],
  "770avpghh7": ["Chapeau de douche","Chapeau de douche","lavage"],
  "PLT·05·ESS·C": ["Lavage","KLƆKLƆ™ Essentiel","lavage"],
  "PLT·05·SIG·C": ["Lavage","KLƆKLƆ™ Signature","lavage"],
  "PLT·05·PRE·C": ["Lavage","KLƆKLƆ™ Prestige","lavage"],
  "AFA·KLO": ["Lavage","KLƆKLƆ™ avec votre produit","lavage"],
  "PLT·20·C": ["Détox","WÈWÈ™ Détox","cuir"],
  "ACA·INI·DEC": ["Cours","Séance Découverte · Laver & Hydrater","apprendre"],
  "PLT·10·M": ["Hydratation","DÀNDÀN™","hydratation"],
  "PLT·10·L": ["Hydratation","DÀNDÀN™ Léger","hydratation"],
  "pr-vapo-hydra-mist-350-ml": ["Vapo Hydra Mist","Vapo Hydra Mist 350 ml","hydratation"],
  "ypz4xlx087": ["Recharge du Vapo","Recharge Spray","hydratation"],
  "ATL·II·VEN·MC": ["Programme","Le Moment Cuir chevelu","programme"],
  "cwrt1r54mf": ["Épure","L’Épure","nettoyer"],
  "1740l5ysxj": ["Anti-poux","Rituel Sówà™","poux"],
  "SOI·SOWA·P": ["Anti-poux","Sówà™ · contrôle à J+7","poux"],
  "SOI·SOWA·C": ["Anti-poux","Sówà™ Complet","poux"],
  "sv-forfait-gbeji-fidelite": ["Venue","Rituel Fidélité 20 %","fidelite"],
  "FFT·II·01": ["Programme","GBÈJÍ™ Trimestriel","programme"],
  "ATL·II·VEN·X": ["Entre-deux","Rituel Express","tenue"],
  "ATL·II·VEN·M": ["Programme","Le Moment","programme"],
  "PLT·40·M": ["Anti-casse","GBÌGBÌ™ · Le Renfort","casse"],
  "sv-gbeji-sublimation": ["Renfort","Sublimation","tenue"],
  "PLT·30·C": ["Vivifiant","VÍVÍVÓ™","vivifier"],
  "PLT·30·CUR": ["Vivifiant","VÍVÍVÓ™ · Cure de trois","vivifier"],
  "ATL·I·VEK": ["Création","VÈKPÈ™","acte"],
  "ATL·I·EXT": ["Création","VÈKPÈ™ Extensions","acte"],
  "ATL·II·VEN·E": ["Entretien","GBÈJÍ™ Essentiel","entretien"],
  "FFT·I·01": ["Création","Forfait VÈKPÈ™ Initiation","programme"],
  "FFT·I·02": ["Création","Forfait VÈKPÈ™ × GBÈJÍ™","programme"],
  "prod-trousse-mnd": ["Trousse MND™","Trousse MND™","maison"],
  "sv-plt-50-ret-r-c": ["Contrôle","FÍNFÍN™ · La Retouche","suite"],
  "ATL·II·E": ["Reprise","SÍNSIN™ Essentiel","acte"],
  "SUP·30": ["Essai","VÈKPÈ™ L’Essai","acte"],
  "PLT·45·STD": ["Défaisage","GBÀTÀ™ Essentiel","acte"],
  "PLT·45·INT": ["Défaisage","GBÀTÀ™ Intégral","acte"],
  "SUP·02·L": ["Préparation","Prélude Complet","acte"],
  "SUP·03·C": ["Préparation","Prélude Intensif","acte"],
  "SUP·20·C": ["Démontage","Démontage ancienne coiffure","acte"],
  "pr-cheveux-naturels": ["Cheveux naturels","Cheveux naturels","acte"],
  "STU·C·SIK·1·C": ["Grand jour","Le Grand Jour Essentiel","jour"],
  "STU·C·SIK·2·C": ["Grand jour","Le Grand Jour Signature","jour"],
  "STU·C·EVE·C": ["Grand jour","Coiffure d’événement","jour"],
  "ACA·INI·AUT": ["Cours","Pack Autonomie · 3 séances","apprendre"],
  "SOUV·CREA": ["Portes closes","Portes closes · la Création","intimite"],
  "PLT·40·CUR": ["Anti-casse","GBÌGBÌ™ · Cure de trois","casse"],
  "pr-bonnet-en-soie-l": ["Bonnet en soie","Bonnet en Soie L","nuit"],
  "pr-bonnet-silk-xl": ["Bonnet en soie","Bonnet Silk XL","nuit"],
  "ATL·IV·PROT": ["Protéines","GBÌGBÌ™ Protéiné","fibre"],
  "PLT·60·PC·C": ["Après couleur","Le Protocole Post-Couleur","fibre"],
  "PLT·60·PC·M": ["Après couleur","Le Protocole Post-Couleur","fibre"],
  "PLT·60·PC·L": ["Après couleur","Le Protocole Post-Couleur","fibre"],
  "sv-finfin-legere": ["Réparation","FÍNFÍN™ Légère","acte"],
  "ATL·IV·GBE·C": ["Réparation","FÍNFÍN™ Essentiel","acte"],
  "ATL·IV·GBP·C": ["Réparation","FÍNFÍN™ Profond","acte"],
  "ATL·IV·ALA·C": ["Réparation","ÀLÀLÀ™","acte"],
  "ATL·II·L": ["Reprise","SÍNSIN™ Signature","tenue"],
  "ATL·III·COU·L": ["Couleur","YÈKPÈ™ Couleur","couleur"],
  "PLT·60·CL·C": ["Couleur","YÈKPÈ™ Couleur + Lumière","couleur"],
  "ATL·III·LUM·C": ["Brillance","YÈKPÈ™ Lumière","eclat"],
  "PLT·50·STY·S": ["Coiffure","La sortie Signature","jour"],
  "PLT·50·EVE·C": ["Coiffure","La sortie de grand jour","jour"],
  "PLT·60·WD·C": ["Détox et hydratation","WÈWÈ™ + DÀNDÀN™ · le 2 en 1","cuir"],
  "sv-retouches-post-reprise": ["Retouche","La Retouche","tenue"],
  "OPT·VOL": ["Cheveux volumineux","Cheveux volumineux","acte"],
  "OPT·FIN": ["Cheveux fins","Cheveux fins","acte"],
  "NAT·FOR": ["Cheveux naturels","Cheveux naturels","acte"],
  "OPT·UNI": ["Uniformisation","Uniformisation des tiges","acte"],
  "OPT·TIG·C": ["Tiges","Création des tiges courtes","acte"],
  "OPT·TIG·M": ["Tiges","Création des tiges mi-longues","acte"],
  "OPT·TIG·L": ["Tiges","Création des tiges longues","acte"],
  "OPT·FIX": ["Fixation","Fixation des tiges","acte"],
};

/** Les programmes datés du Catalogue : ils prennent la place des venues ou de l'acte. */
export const CYCLES_DE_RUBIS: readonly string[] = ['FFT·II·01', 'ATL·II·VEN·M', 'ATL·II·VEN·MC', 'FFT·I·01', 'FFT·I·02'];

/** Des fiches que le moteur connaît sans les proposer seules : elles vivent
    dans un forfait, et il lui faut leur clé pour ne rien faire payer deux fois. */
export const CLES_INCLUSES_DE_RUBIS: readonly string[] = ['sv-plt-40-c', 'sv-plt-40-l', 'sv-plt-10-c', 'sv-plt-20-m', 'sv-plt-20-l', 'ATL·III·COU·C', 'sv-kids-couronne-cocon', 'sv-sowa-controle', 'SOI·SOWA·J7'];

/** Les mots dits à la cliente quand ceux de la fiche ne conviennent pas : un
    produit se dit par ce qu'il est, et la Maison ne s'appelle jamais autrement
    que « la Maison ». Validés par Yéman sur la maquette. */
export const EN_CLAIR_DE_RUBIS: Record<string, string> = {
  'pr-vapo-hydra-mist-350-ml': 'Brume Vapo Hydra Mist',
  'ypz4xlx087': 'Recharge de votre brume',
  'prod-trousse-mnd': 'Trousse d’entretien MND™',
  'pr-bonnet-en-soie-l': 'Bonnet en soie',
  'pr-bonnet-silk-xl': 'Bonnet en soie',
  'SOUV·CREA': 'la Maison pour vous seule pendant la création',
  'sv-retouches-post-reprise': 'retouche des contours et des racines',
};

/** Les semaines d'un forfait que le Catalogue ne dit pas encore. Le Protocole
    Post-Couleur y est rangé en trois séances sans leurs dates : un soin par
    venue, à deux semaines d'écart, comme sur la maquette validée. Dès que la
    fiche porte ses semaines (afterWeeks), c'est elle qui parle. */
export const SEMAINES_DE_RUBIS: Record<string, readonly number[]> = {
  'PLT·60·PC·C': [0, 2, 4],
  'PLT·60·PC·M': [0, 2, 4],
  'PLT·60·PC·L': [0, 2, 4],
};

/** LE DEVIS D'UNE CRÉATION (Yéman, 30 décembre 2026) : deux fiches, au nombre de locks et à la longueur, quelle que soit
    la taille. VÈKPÈ™ avec ses seuls cheveux ; VÈKPÈ™ Extensions quand des tiges se posent. Ses entretiens : GBÈJÍ™. */
export const CREATION_DE_RUBIS = 'ATL·I·VEK';
export const CREATION_AVEC_TIGES_DE_RUBIS = 'ATL·I·EXT';
export const ENTRETIEN_DE_RUBIS = 'ATL·II·VEN·E';

/** L'Essai : payé avant, déduit de la création. */
export const ESSAI_DE_RUBIS = 'SUP·30';

/** Les mèches de cheveux naturels, au paquet : le produit de la Gamme. */
export const PAQUET_DE_CHEVEUX_NATURELS = 'pr-cheveux-naturels';

/** Les trois prix de Yéman (17 décembre 2026) : le travail des cheveux
    volumineux, celui des cheveux fins, et le forfait de cheveux naturels quand
    on ne prend pas tout un paquet. Depuis le lot 4b (18 décembre 2026), chacun
    a sa fiche au Catalogue (`FICHES_DES_PRIX_PROPRES`, posées par
    `supabase/reglage_rubis_trois_prix_20261218.sql`) : c'est elle qui commande,
    et « Garder pour toutes » l'écrit. Ces nombres ne servent plus qu'à un
    poste dont le Catalogue n'a pas encore reçu la fiche. */
export const PRIX_PROPRES_DE_RUBIS: Record<string, { xof: number; clair: string }> = {
  'OPT·VOL': { xof: 15000, clair: 'travail des cheveux volumineux' },
  'OPT·FIN': { xof: 10000, clair: 'travail adapté aux cheveux fins' },
  'NAT·FOR': { xof: 13500, clair: 'Cheveux naturels' },
  'OPT·UNI': { xof: 0, clair: 'uniformisation de vos tiges' },
  'OPT·TIG·C': { xof: 0, clair: 'création de vos tiges courtes' },
  'OPT·TIG·M': { xof: 0, clair: 'création de vos tiges mi-longues' },
  'OPT·TIG·L': { xof: 0, clair: 'création de vos tiges longues' },
  'OPT·FIX': { xof: 0, clair: 'fixation de vos tiges' },
};

/** Leurs fiches au Catalogue, par clé du moteur (lot 4b). */
export const FICHES_DES_PRIX_PROPRES: Record<string, string> = {
  'OPT·VOL': 'sv-opt-vol',
  'OPT·FIN': 'sv-opt-fin',
  'NAT·FOR': 'sv-nat-for',
  'OPT·UNI': 'sv-opt-uni',
  'OPT·TIG·C': 'sv-opt-tig-c',
  'OPT·TIG·M': 'sv-opt-tig-m',
  'OPT·TIG·L': 'sv-opt-tig-l',
  'OPT·FIX': 'sv-opt-fix',
};

/** LES TIGES (Yéman, 23 décembre 2026) : uniformiser celles qu'elle apporte,
    ou les créer, en trois tailles (court, mi-long, long). Un prix PAR TIGE, que la direction pose : zéro veut dire
    « pas encore posé », jamais « gratuit », et la consultation s'arrête avant
    les propositions tant qu'il manque. Au Catalogue la fiche est au tarif au
    lock (`ratePerLock`) : une tige par lock, le Carnet compte alors juste. */
export const PRIX_PAR_TIGE: readonly string[] = ['OPT·UNI', 'OPT·TIG·C', 'OPT·TIG·M', 'OPT·TIG·L'];

/** SUR QUEL COMPTE DE LOCKS CHAQUE FICHE SE CHIFFRE (revue du 23 décembre 2026).
    Une création se compte sur les locks VOULUES ; tout le reste — défaisage,
    lavage, détox, reprise — sur celles qu'elle porte aujourd'hui, dans chaque
    voie et par les deux chemins : « Comparer » et « Recommencer » donnent le
    même nouveau départ au franc près, et les devis de référence de la
    direction disent la même reprise dans les quatre propositions.
    `locks` : le nombre de la fiche ouverte ; `voulues` : le nombre souhaité
    (0 : pas de création voulue à part) ; `portees` : ses locks d'aujourd'hui
    quand la fiche ouverte en compte d'autres (venue réparer, passée en
    création), sinon 0. `undefined` : pas de compte, le prix s'annonce « dès ». */
export function compteDeLaFiche(code: string | undefined, o: { locks: number | null; voulues: number; portees: number }): number | undefined {
  const creation = !!code && code.startsWith('ATL·I·');
  /* LA REPRISE SE COMPTE SUR LES LOCKS QU'ELLE PORTERA (Yéman, 23 décembre 2026 : « la reprise est un choix
     personnel ») : celles de la fiche ouverte, jamais celles d'avant le passage. Dans les voies à comparer, la ligne
     commune se chiffre sur les siennes ; le nouveau départ la recompte sur les locks voulues (`compteDeLaRepriseVoulue`). */
  const reprise = !!code && ['Reprise', 'Entretien'].includes(LIGNES_DE_RUBIS[code]?.[0]);
  const n = creation ? (o.voulues || o.locks) : reprise ? o.locks : (o.portees || o.locks);
  return n && n > 0 ? n : undefined;
}

/** Le compte de la reprise dans le nouveau départ des voies à comparer : les locks voulues. `undefined` : pas une
    reprise, ou pas de nombre voulu à part (la ligne commune suffit). */
export function compteDeLaRepriseVoulue(code: string | undefined, voulues: number): number | undefined {
  return !!code && LIGNES_DE_RUBIS[code]?.[0] === 'Reprise' && voulues > 0 ? voulues : undefined;
}

/** Leur durée compte dans la journée dès que la fiche en porte une. */
const DUREES_DES_TIGES: Record<string, true> = { 'OPT·UNI': true, 'OPT·TIG·C': true, 'OPT·TIG·M': true, 'OPT·TIG·L': true, 'OPT·FIX': true };

export type LongueurDeRubis = 'court' | 'mi-long' | 'long';
export const LONGUEURS_DE_RUBIS: readonly LongueurDeRubis[] = ['court', 'mi-long', 'long'];

/** Ce que Rubis lit d'une fiche du Catalogue. */
export type FicheLue = {
  id: string; code?: string; name: string; categoryId?: string; enClair?: string; archived?: boolean;
  sessions?: number; forfaitRemisePct?: number; priceXof?: number; ratePerLock?: number; durationMin?: number;
  includes?: readonly { serviceId: string; categoryId?: string; productId?: string; afterWeeks?: number; offert?: boolean }[];
};
export type ProduitLu = { id: string; name: string; priceXof: number };

export type SourcesDeRubis<F extends FicheLue = FicheLue, P extends ProduitLu = ProduitLu> = {
  fiches: readonly F[];
  produits: readonly P[];
  /** le prix de la fiche pour SA tête, à cette longueur : celui de la Caisse */
  prix: (fiche: F, longueur: LongueurDeRubis) => number;
  /** sa durée, en minutes, à cette longueur */
  duree: (fiche: F, longueur: LongueurDeRubis) => number;
  /** la fiche chiffrée sur les locks VOULUES : la reprise du nouveau départ ; `undefined` : rien de plus */
  prixVoulu?: (fiche: F, longueur: LongueurDeRubis) => number | undefined;
  /** le stock du jour d'un produit */
  stock: (produit: P) => number;
  /** pour une ligne de forfait « selon le calibre » : la fiche de cet atelier que sert sa tête */
  duCalibre?: (categoryId: string) => F | undefined;
};

/** La fiche d'une clé : son identifiant d'abord, sinon son code (deux fiches
    peuvent porter le même code ; une archivée ne passe qu'en dernier). */
export function ficheDeLaCle<F extends FicheLue>(cle: string, fiches: readonly F[]): F | undefined {
  return fiches.find((f) => f.id === cle && !f.archived)
    ?? fiches.find((f) => f.code === cle && !f.archived)
    ?? fiches.find((f) => f.id === cle)
    ?? fiches.find((f) => f.code === cle);
}

/** La clé d'une fiche pour le moteur : celle sous laquelle Rubis la connaît,
    sinon son code quand il est seul à le porter, sinon son identifiant. */
export function cleDeLaFiche<F extends FicheLue>(f: F, fiches: readonly F[]): string {
  const connue = (cle: string) => !!LIGNES_DE_RUBIS[cle] || CLES_INCLUSES_DE_RUBIS.includes(cle);
  if (connue(f.id)) return f.id;
  if (f.code && connue(f.code) && ficheDeLaCle(f.code, fiches) === f) return f.code;
  return f.id;
}

/** Les lignes du moteur, chiffrées pour sa tête. Une fiche que le Catalogue ne
    porte plus n'y figure pas : le moteur ne la propose alors pas. */
export function lignesDeRubis<F extends FicheLue, P extends ProduitLu>(s: SourcesDeRubis<F, P>): Record<string, LigneRubis> {
  const L: Record<string, LigneRubis> = {};
  const paquet = s.produits.find((p) => p.id === PAQUET_DE_CHEVEUX_NATURELS);
  for (const [cle, [e, n, th]] of Object.entries(LIGNES_DE_RUBIS)) {
    const propre = PRIX_PROPRES_DE_RUBIS[cle];
    if (propre) {
      /* Sa fiche au Catalogue commande dès qu'elle existe (lot 4b) ; archivée,
         le moteur ne la propose plus. Sans fiche, le prix propre. Un prix fixe
         reste un nombre ; posé par longueur au Catalogue, il suit la longueur. */
      const fp = ficheDeLaCle(cle, s.fiches);
      if (fp?.archived) continue;
      const parTige = PRIX_PAR_TIGE.includes(cle);
      const xs = !fp ? [] : LONGUEURS_DE_RUBIS.map((l) => (parTige ? fp.ratePerLock ?? fp.priceXof ?? 0 : s.prix(fp, l)));
      const p: number | number[] = !fp ? propre.xof : xs.every((x) => x === xs[0]) ? xs[0] : xs;
      const cl = (fp && (EN_CLAIR_DE_RUBIS[cle] || fp.enClair)) || propre.clair;
      /* Le forfait de cheveux naturels se sert dans le même stock que le paquet */
      L[cle] = cle === 'NAT·FOR'
        ? { e, n, th, cl, t: 'p', p: Array.isArray(p) ? p[0] : p, st: paquet ? Math.max(0, s.stock(paquet)) : 0 }
        : { e, n, th, cl, p, ...(fp && cle in DUREES_DES_TIGES && (fp.durationMin ?? 0) > 0 ? { m: fp.durationMin } : {}), ...(fp && parTige ? { fi: fp.id } : {}) };
      continue;
    }
    const produit = s.produits.find((p) => p.id === cle);
    if (produit) {
      L[cle] = { e, n, th, cl: EN_CLAIR_DE_RUBIS[cle] || n, t: 'p', p: produit.priceXof, st: Math.max(0, s.stock(produit)) };
      continue;
    }
    const f = ficheDeLaCle(cle, s.fiches);
    if (!f) continue;
    const o: LigneRubis = {
      e, n, th,
      cl: EN_CLAIR_DE_RUBIS[cle] || f.enClair || f.name,
      p: LONGUEURS_DE_RUBIS.map((l) => s.prix(f, l)),
      m: LONGUEURS_DE_RUBIS.map((l) => s.duree(f, l)),
    };
    if (f.forfaitRemisePct) o.r = f.forfaitRemisePct;
    /* La reprise sur les locks voulues, quand elle vaut autre chose que sur les siennes (Yéman, 23 décembre 2026). */
    if (s.prixVoulu) {
      const pv = LONGUEURS_DE_RUBIS.map((l) => s.prixVoulu!(f, l));
      if (pv.every((x): x is number => typeof x === 'number') && pv.some((x, i) => x !== (o.p as number[])[i])) o.pv = pv;
    }
    /* L'entretien GBÈJÍ™ se dit en une ligne (30 décembre 2026) : « shampoing et reprise », jamais un programme. */
    if (f.includes?.length && cle !== ENTRETIEN_DE_RUBIS) {
      const inc: [string, number, number][] = [];
      const dites = f.includes.some((x) => Number.isFinite(x.afterWeeks));
      const propres = dites ? undefined : SEMAINES_DE_RUBIS[cle];
      for (const [rang, x] of f.includes.entries()) {
        const semaine = Number.isFinite(x.afterWeeks) ? Math.max(0, Math.round(x.afterWeeks as number)) : propres?.[rang] ?? 0;
        if (x.productId) { inc.push([x.productId, semaine, x.offert ? 1 : 0]); continue; }
        const cible = x.categoryId ? s.duCalibre?.(x.categoryId) : s.fiches.find((y) => y.id === x.serviceId);
        /* Une inclusion dont la fiche manque au Catalogue garde son identifiant :
           le moteur sait la ranger (elle ne coûte rien à part, le forfait a son prix). */
        if (!cible) { if (x.serviceId) inc.push([x.serviceId, semaine, x.offert ? 1 : 0]); continue; }
        inc.push([cleDeLaFiche(cible, s.fiches), semaine, x.offert ? 1 : 0]);
      }
      if (inc.length) o.inc = inc;
    }
    if (CYCLES_DE_RUBIS.includes(cle)) o.cy = 1;
    if ((f.sessions ?? 1) > 1) o.se = f.sessions;
    if (cle === ESSAI_DE_RUBIS) o.ded = 1;
    L[cle] = o;
  }
  return L;
}

/** TOUT LE CATALOGUE, POUR LA « SUR MESURE » (lot 5, 18 décembre 2026).
    Les fiches et les produits que Rubis ne connaît pas par ses clés, chiffrés
    pour sa tête, pour que la Maison les pose à la main dans la quatrième
    proposition. Chaque ligne a son propre emplacement (`libre:<id>`) : elle ne
    remplace rien et rien ne la remplace. Une fiche archivée, ou qui ne vaut
    rien au Catalogue (un « sur devis »), n'y est pas. */
export function lignesLibresDeRubis<F extends FicheLue, P extends ProduitLu>(s: SourcesDeRubis<F, P>): Record<string, LigneRubis> {
  const L: Record<string, LigneRubis> = {};
  const connue = (cle: string) => !!LIGNES_DE_RUBIS[cle] || CLES_INCLUSES_DE_RUBIS.includes(cle);
  for (const f of s.fiches) {
    if (f.archived || connue(f.id) || connue(cleDeLaFiche(f, s.fiches))) continue;
    const p = LONGUEURS_DE_RUBIS.map((l) => Math.max(0, Math.round(s.prix(f, l) || 0)));
    if (!p.some((x) => x > 0)) continue;
    L[f.id] = { e: 'libre:' + f.id, n: f.name, th: 'libre', cl: f.enClair || f.name, p, m: LONGUEURS_DE_RUBIS.map((l) => s.duree(f, l)), li: 1 };
  }
  for (const pr of s.produits) {
    if (connue(pr.id) || !(pr.priceXof > 0)) continue;
    L[pr.id] = { e: 'libre:' + pr.id, n: pr.name, th: 'libre', cl: pr.name, t: 'p', p: pr.priceXof, st: Math.max(0, s.stock(pr)), li: 1 };
  }
  return L;
}
