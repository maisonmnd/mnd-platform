// ia-maison - la porte vers Claude pour les huit chantiers du Trone, cote serveur.
//
// LA PREMIERE LIGNE EST VOLONTAIREMENT PAUVRE, comme celles de discussion et
// de whatsapp-webhook : un fichier qu on colle a la main dans un navigateur
// doit commencer par quelque chose qui survit a un collage de travers. Le
// decor vient apres.

/* ═══════════════════════════════════════════════════════════════════════
   IA-MAISON · la porte vers Claude · 19 octobre 2026 · version 2026-10-24-a

   « Je veux construire des choses » avec les 200 $ d'API compris dans son
   abonnement (lié le 19 octobre 2026). Maquette NKQMiMMY… validée (« Tout me
   va »), ses choix lus en base (maquette/chantiers) et au sélecteur du soir.
   LE 24 OCTOBRE 2026 (version 2026-10-24-a) : trois chantiers de plus pour le
   Tableau de bord intelligent (prevision, question, processus ; la direction
   seule, des sommes et jamais une cliente), et le plafond porté à 120 $.
   Huit chantiers du Trône (capture, reçu, cahier, réponse WhatsApp, avis,
   diagnostic, fiche du jour, lettre) demandent à Claude par UNE seule porte :
   celle-ci. Elle ne connaît aucun chantier : le Trône compose la consigne et
   la forme attendue (src/shared/ia-maison-pur.ts), la fonction porte.

   CE QU'ELLE FAIT, DANS L'ORDRE, pour un POST JSON (une DemandeIa) :
     1. LA PORTE : la personne est de l'équipe (son jeton de session, puis sa
        ligne `staff`) ; sinon { erreur: 'equipe' } ;
     2. la demande est recevable (`defautDeLaDemande`) ; sinon { erreur: 'format' } ;
        puis son département lui ouvre ce chantier (`peutDemander`, matrice
        `mnd_staff_access`) ; sinon { erreur: 'equipe' } ;
     3. L'ANONYMISATION DE SÛRETÉ : la consigne et chaque message repassent
        par `sansCoordonnees`, même si le Trône l'a déjà fait ;
     4. LE BUDGET : 120 $ par mois (PLAFOND_DES_HUIT_USD ; 60 $ jusqu'au 24 octobre 2026), compté
        à l'heure de Cotonou dans `documents` · mnd_ia_compteur_huit ; au
        plafond, { erreur: 'budget' } et AUCUN appel ;
     5. LES IMAGES : telles quelles en base64, ou lues dans un coffre de la
        liste blanche (whatsapp, fil, traces-privees ; jamais les papiers de
        la famille) AVEC LA SESSION DE LA PERSONNE, jamais la clé de service :
        la RLS du coffre décide (un chèque, la direction et qui l'a pris) ;
        refusée, { erreur: 'format' } 403 ; trop lourde ou d'un format
        inconnu, refusée ;
     6. L'APPEL : le modèle fin pour une image, le rapide pour un texte, le
        remplaçant si le premier n'est pas ouvert à la clé ; avec un schéma,
        Claude répond par l'outil `reponds` et la fonction rend `data` ; sans,
        elle rend `texte` ;
     7. LE COÛT réel (les jetons rendus par l'API) s'ajoute au compteur, par
        mois et par chantier ; la réponse dit ce qu'il reste.
   INTERNET (21 novembre 2026, `web: true`, le seul chantier « question », la
   direction) : l'outil de recherche d'Anthropic, trois recherches au plus,
   sur le modèle du milieu ; un tour en pause reprend deux fois au plus ; la
   réponse porte ses sources (`data.sources`) ; chaque recherche compte un
   centime de plus au compteur. La question qui arrive ne porte rien de la
   Maison : c'est le Trône qui s'en charge, la porte ne retire que les numéros.
   Ce qu'elle rend est TOUJOURS une proposition : rien ne s'inscrit ni ne
   part d'ici. Un GET rend la version (405) : le Trône ne propose un chantier
   que si la fonction posée le sait (`saitIaMaison`).

   DÉPLOIEMENT : Supabase → Edge Functions → New function → nom « ia-maison »
   → coller CE FICHIER ENTIER → Deploy. Verify JWT ALLUMÉ : c'est la session
   de la personne qui prouve qu'elle est de l'équipe (la clé anon, qui est
   aussi un JWT, passe pour le GET de version). Secrets : ceux qui existent
   déjà, ANTHROPIC_API_KEY et CLE_SERVICE (ou SERVICE_KEY). Aucune migration,
   aucun secret nouveau. Contrôle : un GET sur l'adresse de la fonction rend
   { error: 'method', version: '2026-10-24-a' }.

   LES BLOCS RECOPIÉS : ⟨ia-maison⟩ (la règle R8 de verifie-les-douze-lunes le
   confronte à src/shared/ia-maison-pur.ts), et deux copies entières comme
   dans centre-de-commande (ia-anonymise-pur, ia-budget-pur : `copiesAJour` de
   scripts/copie-dans-le-centre.mjs les confronte dans verifie-ia-maison ;
   `node scripts/copie-dans-le-centre.mjs --fonction supabase/functions/ia-maison/index.ts`
   les rafraîchit). On corrige l'original, puis on recopie le bloc entier. */
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = (Deno.env.get('CLE_SERVICE') ?? Deno.env.get('SERVICE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
/* La clé d'Anthropic ne quitte jamais ce fichier : ni dans une réponse, ni
   dans le journal. Elle vient de l'organisation liée à l'abonnement (19 octobre 2026). */
const ANTHROPIC_API_KEY = (Deno.env.get('ANTHROPIC_API_KEY') ?? '').trim();

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

/** La version de ce fichier : `saitIaMaison` du Trône la compare.
    2026-11-18-a : l'agent des rendez-vous ; 2026-11-18-b : les clés de service
    reconnues à temps constant (⟨cle-du-cron⟩) ; 2026-11-21-a : Perle cherche
    sur internet (`web`, le seul chantier « question ») ; 2026-11-21-b : la
    réponse d'une recherche ne porte plus les mots de travail du modèle ;
    2026-12-01-a : le prix de l'IA, la table unique (Haiku 5.5 à 0,10 $ et
    0,50 $ le million, Sonnet 5.5 à 2 $ et 10 $, Opus 5.5 à 4 $ et 20 $),
    le cache relu et écrit compté chacun à son prix (audit A8). */
const VERSION = '2026-12-01-a';

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (obj: unknown, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

/* LE CONTRAT DES HUIT, RECOPIÉ de `src/shared/ia-maison-pur.ts`. NE RIEN
   RETOUCHER ENTRE LES REPÈRES : on corrige l'original, puis on recopie le
   bloc entier ; `verifie-les-douze-lunes` (R8) confronte les deux. */
/* ⟨ia-maison⟩ */
/** Les huit chantiers, par leur clef : c'est ce que le compteur détaille. */
export const CHANTIERS_IA = ['capture', 'recu', 'cahier', 'reponse-wa', 'avis', 'diagnostic', 'fiche-du-jour', 'lettre', 'prevision', 'question', 'processus', 'achat', 'devis', 'rendez-vous'] as const;
export type ChantierIa = (typeof CHANTIERS_IA)[number];

/** Ce qu'on demande : lire une image (le plus fin) ou écrire un texte (le rapide). */
export type UsageIa = 'image' | 'texte';

/** Son plafond : 60 $ par mois pour les huit (sélecteur du 19 octobre 2026),
    porté à 120 $ le 24 octobre 2026 quand le Tableau de bord intelligent y
    est entré (« jusqu'à 120 $ », au sélecteur), toujours dans les 200 $
    compris dans l'abonnement. Le Centre de commande garde le sien (10 $) ;
    ils ne se mélangent pas. Le nom reste : c'est la clé que tout lit. */
export const PLAFOND_DES_HUIT_USD = 120;
/** Le compteur des huit, dans `documents` : la fonction seule l'écrit. */
export const CLE_DU_COMPTEUR_DES_HUIT = 'mnd_ia_compteur_huit';

/** LE MODÈLE PAR USAGE (« fin-photos »), et son remplaçant si le premier
    n'est pas ouvert à la clé. */
export const MODELES_PAR_USAGE: Record<UsageIa, readonly string[]> = {
  image: ['claude-opus-5-5', 'claude-sonnet-5-5'],
  texte: ['claude-haiku-5-5', 'claude-sonnet-5-5'],
};

/** Une image ne dépasse pas 4 Mo en clair (le Trône la réduit avant), et
    une demande n'en porte pas plus de six (le diagnostic en prend quatre). */
export const OCTETS_MAX_PAR_IMAGE = 4_000_000;
export const IMAGES_MAX_PAR_DEMANDE = 6;
/** Une consigne et un fil ne dépassent pas cette taille : au-delà, le Trône
    a oublié de résumer. */
export const SIGNES_MAX_PAR_DEMANDE = 40_000;
/** La réponse de Claude, au plus. Une proposition tient en peu de mots. */
export const JETONS_MAX_PAR_DEFAUT = 1500;
export const JETONS_MAX_PLAFOND = 4000;

export type ImageIa = { base64: string; mime: string } | { coffre: string; chemin: string };
export type MessageIa = { role: 'user' | 'assistant'; content: string };

/** CE QUE LE TRÔNE ENVOIE. `schema` : la forme attendue (JSON Schema) ; la
    fonction la donne à Claude comme un outil à appeler, et rend l'objet. Sans
    schéma, elle rend le texte. */
export type DemandeIa = {
  chantier: ChantierIa;
  usage: UsageIa;
  systeme: string;
  messages: MessageIa[];
  images?: ImageIa[];
  schema?: Record<string, unknown>;
  maxTokens?: number;
  /** CHERCHER SUR INTERNET (21 novembre 2026, « oui internet ») : Claude
      cherche sur le web avant de répondre. Le seul chantier `question` (la
      direction), en texte, sans schéma ni image ; la fonction rend alors ses
      sources dans `data.sources`. Rien de la Maison ne part dans cette
      demande : le Trône n'y met que la question, sans aucun nom. */
  web?: boolean;
};

/** INTERNET : trois recherches au plus par question, comptées un centime
    chacune en plus des jetons ; le modèle du milieu (l'outil de recherche
    récent ne tourne pas sur le rapide) ; et plus de jetons qu'un texte
    ordinaire, parce que chercher puis répondre en demande. */
export const RECHERCHES_MAX_PAR_QUESTION = 3;
export const PRIX_DE_LA_RECHERCHE_USD = 0.01;
export const MODELE_D_INTERNET = 'claude-sonnet-5-5';
export const JETONS_D_INTERNET = 6000;
/** Une source rendue avec la réponse : le titre de la page et son adresse. */
export type SourceInternet = { titre: string; url: string };

export type ReponseIa<T = unknown> =
  | { ok: true; data: T; texte: string; modele: string; coutUsd: number; resteUsd: number }
  | { ok: false; erreur: 'budget' | 'equipe' | 'format' | 'trop-gros' | 'claude' | 'hors-ligne' | 'reseau' | 'version'; message: string; resteUsd?: number };

/** Les formats d'image qu'on sait montrer à Claude. */
export function mimeDImagePermis(mime: string): boolean {
  const m = String(mime ?? '').toLowerCase().split(';')[0].trim();
  return m === 'image/jpeg' || m === 'image/png' || m === 'image/webp' || m === 'image/gif';
}

/** La demande est-elle recevable, avant de dépenser quoi que ce soit ?
    `null` : oui ; sinon, pourquoi pas. */
export function defautDeLaDemande(d: Partial<DemandeIa> | null | undefined): string | null {
  if (!d || typeof d !== 'object') return 'demande vide';
  if (!CHANTIERS_IA.includes(d.chantier as ChantierIa)) return 'chantier inconnu';
  if (d.usage !== 'image' && d.usage !== 'texte') return 'usage inconnu';
  if (typeof d.systeme !== 'string' || !d.systeme.trim()) return 'consigne vide';
  if (!Array.isArray(d.messages) || !d.messages.length) return 'aucun message';
  if (d.messages.some((m) => (m?.role !== 'user' && m?.role !== 'assistant') || typeof m?.content !== 'string')) return 'message mal formé';
  if (d.messages[0].role !== 'user') return 'le premier message est celui de la Maison';
  const signes = d.systeme.length + d.messages.reduce((n, m) => n + m.content.length, 0);
  if (signes > SIGNES_MAX_PAR_DEMANDE) return 'demande trop longue';
  const images = d.images ?? [];
  if (!Array.isArray(images)) return 'images mal formées';
  if (images.length > IMAGES_MAX_PAR_DEMANDE) return 'trop d’images';
  if (d.usage === 'image' && !images.length) return 'une lecture d’image sans image';
  if (d.usage === 'texte' && images.length) return 'un texte n’emporte pas d’image';
  for (const im of images) {
    /* Une image nulle ou en chaîne ferait lancer le test qui suit
       (`'base64' in null`) : elle se refuse d'abord (19 octobre 2026, au soir). */
    if (!im || typeof im !== 'object' || Array.isArray(im)) return 'image mal formée';
    if ('base64' in im) {
      if (!mimeDImagePermis(im.mime)) return 'format d’image refusé';
      if (typeof im.base64 !== 'string' || im.base64.length < 100) return 'image vide';
      if (im.base64.length > OCTETS_MAX_PAR_IMAGE * 1.37) return 'image trop lourde';
    } else if (!('coffre' in im) || typeof im.coffre !== 'string' || typeof im.chemin !== 'string' || !im.coffre || !im.chemin || im.chemin.includes('..')) {
      return 'image introuvable';
    }
  }
  if (d.schema !== undefined && (typeof d.schema !== 'object' || d.schema === null || Array.isArray(d.schema))) return 'schéma mal formé';
  if (d.maxTokens !== undefined && (!Number.isFinite(d.maxTokens) || d.maxTokens < 50)) return 'maxTokens mal formé';
  if (d.web !== undefined && typeof d.web !== 'boolean') return 'recherche sur internet mal formée';
  if (d.web) {
    if (d.chantier !== 'question') return 'la recherche sur internet n’est ouverte qu’aux questions de la direction';
    if (d.usage !== 'texte' || images.length || d.schema !== undefined) return 'une recherche sur internet est un texte, sans image ni schéma';
  }
  return null;
}

/** Les jetons de sortie accordés : ce que le chantier demande, borné. */
export const jetonsAccordes = (voulus: number | undefined): number =>
  Math.min(JETONS_MAX_PLAFOND, Math.max(50, Math.round(voulus ?? JETONS_MAX_PAR_DEFAUT)));

/** LE PERSONNEL SEUL, ET SES DÉPARTEMENTS (sélecteur du 19 octobre) : la
    direction a tout ; un maître a ce que son département lui ouvre. */
export const DEPARTEMENTS_PAR_CHANTIER: Record<ChantierIa, readonly string[]> = {
  capture: ['dept-clientele', 'dept-vente-caisse', 'dept-finances'],
  recu: ['dept-vente-caisse', 'dept-finances', 'dept-atelier', 'dept-clientele', 'dept-equipe', 'dept-marketing', 'dept-academie', 'dept-systeme'],
  cahier: ['dept-clientele', 'dept-finances'],
  'reponse-wa': ['dept-clientele'],
  avis: ['dept-clientele', 'dept-marketing'],
  diagnostic: ['dept-atelier', 'dept-clientele'],
  'fiche-du-jour': ['dept-clientele', 'dept-atelier'],
  lettre: [],
  /* LE TABLEAU DE BORD INTELLIGENT (24 octobre 2026) : la direction seule.
     Claude explique la prévision, répond à « Demander à la Maison » et
     propose un processus ; il ne voit que des sommes, jamais une cliente. */
  prevision: [],
  question: [],
  processus: [],
  /* L'ACHAT PAR PHOTOS (1er novembre 2026, maquette « Dépenses du jour et
     achats ») : Stock et Achats vit au département de la vente ; les
     finances y voient aussi. Claude lit les produits sur les photos. */
  achat: ['dept-vente-caisse', 'dept-finances'],
  /* LE DEVIS ÉCRIT PAR L'ASSISTANT (13 novembre 2026) : ceux qui font les
     devis, la vente et la clientèle. Claude choisit des prestations du
     catalogue ; les prix, eux, sont calculés par la Maison. */
  devis: ['dept-vente-caisse', 'dept-clientele'],
  /* L'AGENT DES RENDEZ-VOUS (18 novembre 2026) : ceux qui posent les
     rendez-vous au comptoir, la clientèle et la vente. Claude lit la phrase ;
     la cliente se cherche au Trône, la place et le prix sont à la Maison. */
  'rendez-vous': ['dept-clientele', 'dept-vente-caisse'],
};
export function peutDemander(role: string | undefined, chantier: ChantierIa, acces: Record<string, boolean> | undefined): boolean {
  if (!role) return false;
  if (role === 'souverain' || role === 'gerant') return true;
  return DEPARTEMENTS_PAR_CHANTIER[chantier].some((d) => acces?.[d] === true);
}

/** La version de la fonction qui sait tout ceci. Le Trône ne propose un
    chantier que si la fonction posée le sait (sinon la demande échouerait). */
export const saitIaMaison = (version: string | undefined): boolean => !!version && version >= '2026-10-19-a';
/** La fonction qui connaît les trois chantiers du Tableau de bord et les 120 $. */
export const saitLeTableauIntelligent = (version: string | undefined): boolean => !!version && version >= '2026-10-24-a';
/** La fonction qui connaît le chantier de l'achat par photos (1er novembre 2026). */
export const saitLAchatParPhotos = (version: string | undefined): boolean => !!version && version >= '2026-11-01-a';
/** La fonction qui connaît le chantier du devis par description (13 novembre 2026). */
export const saitLeDevisParDescription = (version: string | undefined): boolean => !!version && version >= '2026-11-13-a';
/** La fonction qui connaît le chantier de l'agent des rendez-vous (18 novembre 2026). */
export const saitLAgentDesRendezVous = (version: string | undefined): boolean => !!version && version >= '2026-11-18-a';
/** La fonction qui sait chercher sur internet pour Perle (21 novembre 2026). */
export const saitInternet = (version: string | undefined): boolean => !!version && version >= '2026-11-21-a';
/* ⟨/ia-maison⟩ */

/* CE QUI SORT VERS CLAUDE ET LE PLAFOND, RECOPIÉS ENTIERS comme dans
   centre-de-commande : `scripts/copie-dans-le-centre.mjs --fonction …` les
   refait, `verifie-ia-maison` crie s'ils divergent. */
// ── DÉBUT DE LA COPIE : src/shared/ia-anonymise-pur.ts ──
/* CE QUI SORT DU TRÔNE VERS CLAUDE — 11 octobre 2026.

   Choix de Yéman au sélecteur : « Jamais : prénoms et initiales seulement ».
   Aucun numéro, aucune adresse e-mail, aucun nom complet de cliente ne part
   chez Anthropic. Une cliente se dit « Awa D. », jamais « Awa Dossou ».

   DEUX BARRIÈRES. Le Trône passe chaque texte ici avant l'envoi, avec la
   liste des clientes qu'il connaît (lui seul a les noms). La fonction
   `centre-de-commande` repasse ce qu'elle reçoit et ce qu'elle lit dans la
   base par `sansCoordonnees`, en copie entre ses repères : un numéro glissé
   par erreur ne part pas.

   MODULE PUR. */

/** Un numéro de téléphone : huit chiffres ou plus, avec ou sans indicatif,
    espaces, points ou tirets entre les groupes. Les montants et les dates du
    Trône (« 33 000 F », « 2026-10-11 ») ne sont pas des numéros : huit
    chiffres au moins, et pas de forme de date. */
const TELEPHONE = /(?:\+|00)?\d(?:[\s.\-]?\d){7,}/g;
const DATE_ISO = /^\d{4}-\d{2}-\d{2}$/;
const COURRIEL = /[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/g;

/** Les coordonnées retirées : chaque numéro devient « [numéro] », chaque
    adresse « [adresse] ». Le reste du texte ne bouge pas. */
export function sansCoordonnees(texte: string): string {
  return String(texte ?? '')
    .replace(COURRIEL, '[adresse]')
    .replace(TELEPHONE, (m) => (DATE_ISO.test(m.trim()) ? m : '[numéro]'));
}

export type Personne = { prenom?: string; nom?: string };

const echappe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** « Awa D. » : le prénom, l'initiale du nom. Sans prénom, les initiales. */
export function prenomEtInitiale(p: Personne): string {
  const prenom = (p.prenom ?? '').trim();
  const nom = (p.nom ?? '').trim();
  const initiale = nom ? `${nom.charAt(0).toLocaleUpperCase('fr')}.` : '';
  if (prenom) return initiale ? `${prenom} ${initiale}` : prenom;
  return initiale;
}

/** Chaque nom complet connu devient prénom et initiale, dans les deux ordres
    où on l'écrit (« Awa Dossou », « DOSSOU Awa »), sans tenir compte de la
    casse. Les noms les plus longs passent d'abord, pour qu'un nom composé ne
    soit pas coupé par un plus court. */
export function nomsEnInitiales(texte: string, personnes: readonly Personne[]): string {
  let t = String(texte ?? '');
  const formes = personnes
    .filter((p) => (p.nom ?? '').trim().length > 1)
    .flatMap((p) => {
      const prenom = (p.prenom ?? '').trim();
      const nom = (p.nom ?? '').trim();
      const court = prenomEtInitiale(p);
      return prenom
        ? [{ motif: `${prenom} ${nom}`, court }, { motif: `${nom} ${prenom}`, court }]
        : [{ motif: nom, court }];
    })
    .sort((a, b) => b.motif.length - a.motif.length);
  for (const f of formes) {
    t = t.replace(new RegExp(`(^|[^\\p{L}])${echappe(f.motif)}(?=$|[^\\p{L}])`, 'giu'), (_m, avant: string) => `${avant}${f.court}`);
  }
  return t;
}

/** Les deux barrières à la fois, dans l'ordre : les noms, puis les numéros. */
export const pourClaude = (texte: string, personnes: readonly Personne[] = []): string =>
  sansCoordonnees(nomsEnInitiales(texte, personnes));

/** Un objet entier, champ par champ (les clés ne changent pas). */
export function objetPourClaude<T>(valeur: T, personnes: readonly Personne[] = []): T {
  if (typeof valeur === 'string') return pourClaude(valeur, personnes) as unknown as T;
  if (Array.isArray(valeur)) return valeur.map((v) => objetPourClaude(v, personnes)) as unknown as T;
  if (valeur && typeof valeur === 'object') {
    return Object.fromEntries(Object.entries(valeur as Record<string, unknown>).map(([k, v]) => [k, objetPourClaude(v, personnes)])) as T;
  }
  return valeur;
}
// ── FIN DE LA COPIE ──

// ── DÉBUT DE LA COPIE : src/shared/ia-budget-pur.ts ──
/* LE PLAFOND DES AGENTS — 11 octobre 2026.

   Choix de Yéman au sélecteur : les agents appellent Claude d'eux-mêmes
   (briefing du matin, lundi, vendredi, rapport du mois), « avec un plafond
   mensuel », 10 $ par mois. Au-delà, ils s'arrêtent et le disent.

   LE PRIX DE L'IA, UNE SEULE TABLE — 1er décembre 2026 (audit du Trône,
   A8, validé par Yéman : « Corriger le prix de l'IA, et voir toute la
   dépense »). La table d'avant, « relevée vers le haut », comptait Haiku 5.5
   dix fois trop cher, Opus 5.5 près de quatre fois, Sonnet 5.5 une fois et
   demie : le plafond de 120 $ de Perle se fermait bien avant 120 $ réels.
   Les prix sont désormais ceux du jour, relevés dans la référence de l'API
   de Claude (models.md, prompt-caching.md, model-migration.md) le 1er
   décembre 2026, en dollars par million de jetons : l'entrée, la sortie,
   le cache relu, le cache écrit pour cinq minutes (1,25 fois l'entrée) et
   pour une heure (2 fois). Chaque part de l'usage que Claude rend se compte
   à son prix (`coutDeLUsage`). Seul un modèle absent de la table se compte
   au plus cher de chaque colonne : le compteur atteint alors le plafond
   avant la facture, jamais après. La facture réelle se lit dans la console
   d'Anthropic.

   CETTE TABLE EST LA SEULE DE LA MAISON. Une fonction Edge n'importe rien
   du dépôt : le module se recopie ENTIER entre ses repères
   (`node scripts/copie-le-prix-de-l-ia.mjs`) dans le Centre de commande,
   la porte des chantiers de Perle, whatsapp-automate (Opale) et
   diagnostic-locks (sans ses `export`) ; reception-wa, tri-des-messages, variantes-wa et
   dictee-au-propre l'importent, et esbuild le regroupe.
   `verifie-le-prix-de-l-ia` crie si une copie diverge, si un regroupement a
   pris du retard, ou si un autre tarif réapparaît.

   Le mois se compte à l'heure de Cotonou. MODULE PUR. */

export const PLAFOND_PAR_DEFAUT_USD = 10;

/** Les prix d'un modèle, en dollars par million de jetons. `auDela` : la
    seconde grille d'un modèle dont le prix change avec la longueur de la
    demande (Haiku 5.5, au-delà de 100 000 jetons de demande, cache compris). */
export type PrixDUnModele = {
  entree: number; sortie: number; cacheLu: number; cacheEcrit: number; cacheEcritUneHeure: number;
  auDela?: { jetons: number; entree: number; sortie: number; cacheLu: number; cacheEcrit: number; cacheEcritUneHeure: number };
};

/** Dollars par million de jetons, chaque modèle que la Maison appelle, au
    1er décembre 2026. Le cache relu vaut 0,05 fois l'entrée sur Opus 5.5 et
    Sonnet 5.5, 0,1 fois ailleurs ; le cache écrit, 1,25 fois l'entrée pour
    cinq minutes, 2 fois pour une heure. */
export const PRIX_PAR_MILLION: Record<string, PrixDUnModele> = {
  'claude-opus-5-5': { entree: 4, sortie: 20, cacheLu: 0.2, cacheEcrit: 5, cacheEcritUneHeure: 8 },
  'claude-sonnet-5-5': { entree: 2, sortie: 10, cacheLu: 0.1, cacheEcrit: 2.5, cacheEcritUneHeure: 4 },
  /* Le rapide des chantiers de Perle, de la dictée, du tri, de la réception :
     deux grilles, selon la longueur de la demande. */
  'claude-haiku-5-5': {
    entree: 0.1, sortie: 0.5, cacheLu: 0.01, cacheEcrit: 0.125, cacheEcritUneHeure: 0.2,
    auDela: { jetons: 100_000, entree: 0.5, sortie: 2.5, cacheLu: 0.05, cacheEcrit: 0.625, cacheEcritUneHeure: 1 },
  },
  /* Les remplaçants encore nommés : le bilan rédigé, la suggestion de fiche, le Centre de commande. */
  'claude-opus-4-8': { entree: 5, sortie: 25, cacheLu: 0.5, cacheEcrit: 6.25, cacheEcritUneHeure: 10 },
  'claude-haiku-4-5-20251001': { entree: 1, sortie: 5, cacheLu: 0.1, cacheEcrit: 1.25, cacheEcritUneHeure: 2 },
};

/** Le plus cher de chaque colonne : le prix d'un modèle que la table ne connaît pas. */
const LE_PLUS_CHER: PrixDUnModele = Object.values(PRIX_PAR_MILLION).reduce<PrixDUnModele>((m, p) => {
  const g = p.auDela ?? p;
  return {
    entree: Math.max(m.entree, p.entree, g.entree), sortie: Math.max(m.sortie, p.sortie, g.sortie),
    cacheLu: Math.max(m.cacheLu, p.cacheLu, g.cacheLu), cacheEcrit: Math.max(m.cacheEcrit, p.cacheEcrit, g.cacheEcrit),
    cacheEcritUneHeure: Math.max(m.cacheEcritUneHeure, p.cacheEcritUneHeure, g.cacheEcritUneHeure),
  };
}, { entree: 0, sortie: 0, cacheLu: 0, cacheEcrit: 0, cacheEcritUneHeure: 0 });

/** L'usage que Claude rend avec chaque réponse (les champs de l'API). */
export type UsageDeClaude = {
  input_tokens?: number | null; output_tokens?: number | null;
  cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null;
  /** Le cache écrit, par durée ; absent, tout le cache écrit l'est pour cinq minutes. */
  cache_creation?: { ephemeral_5m_input_tokens?: number | null; ephemeral_1h_input_tokens?: number | null } | null;
};

const nombreDeJetons = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** Les prix d'un modèle pour une demande de cette longueur (entrée, cache
    écrit et cache relu ensemble). Inconnu : le plus cher de la table. */
export function prixDuModele(modele: string, jetonsDeLaDemande = 0): PrixDUnModele {
  const p = PRIX_PAR_MILLION[modele];
  if (!p) return LE_PLUS_CHER;
  return p.auDela && jetonsDeLaDemande > p.auDela.jetons ? p.auDela : p;
}

/** Le coût d'une réponse, en dollars, chaque part à son prix, arrondi au
    centième de cent supérieur. */
export function coutDeLUsage(modele: string, u: UsageDeClaude | null | undefined): number {
  if (!u) return 0;
  const entree = nombreDeJetons(u.input_tokens);
  const sortie = nombreDeJetons(u.output_tokens);
  const lu = nombreDeJetons(u.cache_read_input_tokens);
  const ecrit = nombreDeJetons(u.cache_creation_input_tokens);
  const uneHeure = Math.min(ecrit, nombreDeJetons(u.cache_creation?.ephemeral_1h_input_tokens));
  const p = prixDuModele(modele, entree + lu + ecrit);
  const brut = (entree * p.entree + sortie * p.sortie + lu * p.cacheLu + (ecrit - uneHeure) * p.cacheEcrit + uneHeure * p.cacheEcritUneHeure) / 1_000_000;
  return Math.ceil(Math.round(brut * 1e10) / 1e6) / 10_000;
}

/** Le coût d'un appel compté en jetons d'entrée et de sortie seulement. */
export function coutDeLAppel(modele: string, jetonsEntree: number, jetonsSortie: number): number {
  return coutDeLUsage(modele, { input_tokens: jetonsEntree, output_tokens: jetonsSortie });
}

/** « 2026-10 » : le mois à Cotonou. */
export function moisACotonou(d: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Porto-Novo', year: 'numeric', month: '2-digit' }).format(d).slice(0, 7);
  } catch {
    return d.toISOString().slice(0, 7);
  }
}

export type LigneDuCompteur = { usd: number; appels: number; entree: number; sortie: number };
export type Compteur = Record<string, LigneDuCompteur>;

export const depenseDuMois = (c: Compteur | null | undefined, mois: string): number => c?.[mois]?.usd ?? 0;

/** Un appel peut-il partir ? Le plafond se lit avant l'appel : à 10 $ pile,
    plus rien ne part. Un plafond absent ou abîmé vaut celui par défaut. */
export function peutAppeler(c: Compteur | null | undefined, mois: string, plafondUsd?: number): { oui: boolean; reste: number; plafond: number } {
  const plafond = Number.isFinite(plafondUsd) && (plafondUsd as number) > 0 ? (plafondUsd as number) : PLAFOND_PAR_DEFAUT_USD;
  const depense = depenseDuMois(c, mois);
  const reste = Math.max(0, Math.round((plafond - depense) * 10_000) / 10_000);
  return { oui: depense < plafond, reste, plafond };
}

/** Le compteur après un appel : une ligne par mois, rien d'autre ne bouge.
    `usd` : le coût déjà calculé sur l'usage entier (`coutDeLUsage`, le
    cache compris) ; absent, celui des seuls jetons d'entrée et de sortie. */
export function compteurApres(c: Compteur | null | undefined, mois: string, modele: string, entree: number, sortie: number, usd?: number): Compteur {
  const avant = c?.[mois] ?? { usd: 0, appels: 0, entree: 0, sortie: 0 };
  const cout = typeof usd === 'number' && Number.isFinite(usd) && usd >= 0 ? usd : coutDeLAppel(modele, entree, sortie);
  return {
    ...(c ?? {}),
    [mois]: {
      usd: Math.round((avant.usd + cout) * 10_000) / 10_000,
      appels: avant.appels + 1,
      entree: avant.entree + Math.max(0, entree),
      sortie: avant.sortie + Math.max(0, sortie),
    },
  };
}
// ── FIN DE LA COPIE ──

/* ══ LA PORTE, SANS BASE NI RÉSEAU ═════════════════════════════════════
   Tout ce qui suit jusqu'au repère de fin reçoit ses outils (la base, le
   téléchargeur, l'appel à Anthropic, la montre) au lieu de les prendre :
   `verifie-ia-maison` le rejoue sur de faux outils, sans jamais appeler la
   vraie fonction ni Anthropic. */
// ── DEBUT iaMaison
/** LES COFFRES QUE CLAUDE PEUT LIRE (liste blanche, resserrée le 19 octobre
    2026 au soir) : ceux qu'un chantier lit vraiment, rien de plus.
      · whatsapp        les pièces reçues sur WhatsApp (whatsapp-webhook les
                        range sous `<numéro>/<clé>-<nom>`, migration 0102) : le
                        chantier capture lit les images reçues ;
      · fil             les pièces jointes du fil (0059) : le reçu y joint sa
                        photo (dossier `depense`) ;
      · traces-privees  les chèques et tickets (0134), lus par leur chemin :
                        la photo du chèque.
    RETIRÉS : engagements (0099, une carte d'identité de prestataire peut s'y
    trouver), entre-deux (0132) et site (0114), qu'aucun chantier ne lit.
    JAMAIS : papiers (0117), secretariat (0129, la bourse scolaire y vit), rh
    (0130), signatures (0116), certificats (0103), sauvegardes (0064),
    voix-du-site (0135). Sa règle : les papiers de la famille ne vont jamais
    chez Claude.
    LA LISTE NE SUFFIT PAS : le fichier se lit avec la SESSION de la
    personne (`telecharge(…, jwt)`), jamais avec la clé de service. La RLS
    des compartiments décide alors : un chèque ne se lit que par la direction
    et par qui l'a pris (0134), un numéro réservé à la direction aussi (0102). */
const COFFRES_D_IMAGES: readonly string[] = ['whatsapp', 'fil', 'traces-privees'];

type LigneStaff = { user_id: string; role: string };
type Matrice = Record<string, Record<string, boolean>>;
/** Le détail par chantier : parChantier[mois][chantier] = { usd, appels }. */
type DetailParChantier = Record<string, Record<string, { usd: number; appels: number }>>;
/** Le document du compteur : les lignes du mois (la forme `Compteur` de
    ia-budget-pur, une clé par mois) et, à côté, sous `parChantier`, le détail. */
type DocumentDuCompteur = Record<string, unknown>;
type Fichier = { octets: Uint8Array; mime: string };
/* Un bloc se renvoie TEL QUEL quand le tour reprend après une pause (`pause_turn`) :
   on n'en lit que ces champs, on n'en retire aucun. */
type BlocAnthropic = { type: string; text?: string; name?: string; input?: unknown; citations?: { url?: unknown; title?: unknown }[]; content?: unknown };
type UsageAnthropic = {
  input_tokens?: number; output_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number;
  /** Les recherches sur internet faites pendant l'appel (comptées à part des jetons). */
  server_tool_use?: { web_search_requests?: number };
};
type CorpsAnthropic = { content?: BlocAnthropic[]; usage?: UsageAnthropic; stop_reason?: string; error?: { type?: string; message?: string } };
type BaseDeLaMaison = {
  /** L'identifiant de la personne derrière le jeton de session, ou null. */
  utilisateur(jwt: string): Promise<string | null>;
  staff(userId: string): Promise<LigneStaff | null>;
  /** La matrice des départements (documents · mnd_staff_access), par user_id. */
  matrice(): Promise<Matrice>;
  /** Le compteur des huit (documents · CLE_DU_COMPTEUR_DES_HUIT). */
  compteur(): Promise<DocumentDuCompteur>;
  ecrisLeCompteur(doc: DocumentDuCompteur): Promise<void>;
  /** Un fichier d'un coffre, lu AVEC LA SESSION de la personne (son jeton) :
      null s'il n'y est pas ou si la RLS le lui refuse (les deux se
      confondent, et c'est voulu : on ne dit pas qu'un chèque existe). */
  telecharge(coffre: string, chemin: string, jwt: string): Promise<Fichier | null>;
};
type OutilsDeLaMaison = {
  base: BaseDeLaMaison;
  /** L'appel brut à Anthropic : le statut HTTP et le corps. Lance si le
      réseau ou le délai lâche. `delaiMs` : soixante secondes sans lui ; une
      recherche sur internet en reçoit davantage. */
  appelleAnthropic(corps: Record<string, unknown>, delaiMs?: number): Promise<{ status: number; corps: CorpsAnthropic }>;
  maintenant(): Date;
};
type Rendu = [number, Record<string, unknown>];

const refus = (status: number, erreur: string, message: string, reste: Record<string, unknown> = {}): Rendu =>
  [status, { ok: false, erreur, message, ...reste }];

/** Des octets en base64, par tranches : une photo de 4 Mo tient sans peine. */
function enBase64(octets: Uint8Array): string {
  let s = '';
  for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(s);
}

const mimeNet = (mime: string): string => String(mime ?? '').toLowerCase().split(';')[0].trim();

/** Les lignes du mois seules, sans le détail : ce que lisent `peutAppeler`
    et `compteurApres`. */
const lignesDuCompteur = (doc: DocumentDuCompteur): Compteur =>
  Object.fromEntries(Object.entries(doc).filter(([k, v]) => k !== 'parChantier' && !!v && typeof v === 'object')) as Compteur;

/** Le document après un appel : la ligne du mois (compteurApres) et le détail
    du chantier, au même prix. `usd` : le coût de l'usage entier, chaque part
    à son prix (`coutDeLUsage`, 1er décembre 2026) ; absent, celui des seuls
    jetons d'entrée et de sortie. */
function documentApres(doc: DocumentDuCompteur, mois: string, chantier: string, modele: string, entree: number, sortie: number, usd?: number): DocumentDuCompteur {
  const detail = (doc.parChantier ?? {}) as DetailParChantier;
  const avant = detail[mois]?.[chantier] ?? { usd: 0, appels: 0 };
  const cout = typeof usd === 'number' && Number.isFinite(usd) && usd >= 0 ? usd : coutDeLAppel(modele, entree, sortie);
  return {
    ...compteurApres(lignesDuCompteur(doc), mois, modele, entree, sortie, cout),
    parChantier: {
      ...detail,
      [mois]: { ...(detail[mois] ?? {}), [chantier]: { usd: Math.round((avant.usd + cout) * 10_000) / 10_000, appels: avant.appels + 1 } },
    },
  };
}

/* ── INTERNET (21 novembre 2026) ─────────────────────────────────────── */
/** Une recherche prend son temps : près de deux minutes pour le premier
    appel, moins pour une reprise ; et deux reprises au plus. */
const DELAI_D_INTERNET_MS = 100_000;
const DELAI_DE_LA_REPRISE_MS = 45_000;
const REPRISES_D_INTERNET = 2;

/** Le document après un appel qui a cherché : chaque recherche ajoute son
    centime à la ligne du mois et au détail du chantier (`documentApres` ne
    compte que les jetons). Sans recherche, rien ne bouge. */
function avecLesRecherches(doc: DocumentDuCompteur, mois: string, chantier: string, recherches: number): DocumentDuCompteur {
  const plus = Math.max(0, recherches) * PRIX_DE_LA_RECHERCHE_USD;
  if (plus <= 0) return doc;
  const ligne = (doc[mois] ?? { usd: 0, appels: 0, entree: 0, sortie: 0 }) as LigneDuCompteur;
  const detail = (doc.parChantier ?? {}) as DetailParChantier;
  const duChantier = detail[mois]?.[chantier] ?? { usd: 0, appels: 0 };
  const arrondi = (x: number) => Math.round(x * 10_000) / 10_000;
  return {
    ...doc,
    [mois]: { ...ligne, usd: arrondi(ligne.usd + plus) },
    parChantier: { ...detail, [mois]: { ...(detail[mois] ?? {}), [chantier]: { ...duChantier, usd: arrondi(duChantier.usd + plus) } } },
  };
}

/** LES SOURCES D'UNE RÉPONSE CHERCHÉE : les pages que le texte cite, dans
    l'ordre, sans doublon, six au plus ; s'il n'en cite aucune, les trois
    premières pages trouvées. Une adresse qui n'est pas une adresse web ne
    se rend pas. */
function sourcesDe(blocs: readonly BlocAnthropic[]): { titre: string; url: string }[] {
  const vues = new Map<string, string>();
  const ajoute = (url: unknown, titre: unknown, max: number) => {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url) || vues.has(url) || vues.size >= max) return;
    vues.set(url, typeof titre === 'string' && titre.trim() ? titre.trim().slice(0, 140) : url);
  };
  for (const b of blocs) if (b.type === 'text') for (const c of b.citations ?? []) ajoute(c?.url, c?.title, 6);
  if (!vues.size) {
    for (const b of blocs) {
      if (b.type !== 'web_search_tool_result' || !Array.isArray(b.content)) continue;
      for (const r of b.content as { url?: unknown; title?: unknown }[]) ajoute(r?.url, r?.title, 3);
    }
  }
  return [...vues].map(([url, titre]) => ({ titre, url }));
}

/** LA RÉPONSE D'UNE RECHERCHE, SANS LES MOTS DE TRAVAIL (21 novembre 2026,
    premier essai en ligne : « Le résultat est une chaîne ; je la décode. » en
    tête de la réponse). Entre deux recherches le modèle se parle à lui-même ;
    la réponse, elle, vient APRÈS son dernier outil. On ne rend donc que les
    morceaux de texte qui suivent le dernier bloc qui n'est pas du texte
    (recherche, résultat, tri du résultat). Ils se recollent sans rien entre
    eux : une réponse citée arrive coupée aux citations, parfois au milieu
    d'une phrase. Un tour arrêté en pleine recherche ne rend rien : des mots
    de travail ne sont pas une réponse. */
function reponseDeLaRecherche(blocs: readonly BlocAnthropic[]): string {
  let dernierOutil = -1;
  blocs.forEach((b, i) => { if (b.type !== 'text') dernierOutil = i; });
  return blocs.slice(dernierOutil + 1).map((b) => b.text ?? '').join('').trim();
}

/** Le modèle n'est pas ouvert à la clé : on passe au remplaçant (comme `discussion`). */
const modeleInconnu = (status: number, corps: CorpsAnthropic): boolean =>
  status === 404 || (status === 400 && /model/i.test(corps.error?.message ?? ''));

async function traiteLaDemande(o: OutilsDeLaMaison, body: unknown, jwt: string): Promise<Rendu> {
  /* 1. LA PORTE : de l'équipe. Le jeton est celui de la session du Trône ;
     la ligne `staff` dit le rôle. */
  const uid = jwt ? await o.base.utilisateur(jwt) : null;
  const ligne = uid ? await o.base.staff(uid) : null;
  if (!uid || !ligne) return refus(403, 'equipe', 'Cette porte est celle de l’équipe : ouvrez une session du Trône.');

  /* 2. LA DEMANDE EST RECEVABLE, avant de dépenser quoi que ce soit (une
     image nulle ou en chaîne y compris : le contrat la refuse lui-même). */
  const defaut = defautDeLaDemande(body as Partial<DemandeIa>);
  if (defaut) return refus(400, 'format', `La demande n’est pas recevable : ${defaut}.`);
  const d = body as DemandeIa;
  /* ... et son département lui ouvre ce chantier (la direction a tout). */
  const matrice = await o.base.matrice();
  if (!peutDemander(ligne.role, d.chantier, matrice[uid])) return refus(403, 'equipe', 'Ce chantier n’est pas ouvert à votre département.');

  /* 3. L'ANONYMISATION DE SÛRETÉ : même si le Trône a déjà fait son travail,
     un numéro ou une adresse glissés par erreur ne partent pas. Les images
     ne se touchent pas. */
  const systeme = sansCoordonnees(d.systeme);
  const messages = d.messages.map((m) => ({ role: m.role, content: sansCoordonnees(m.content) }));

  /* 4. LE BUDGET : les 60 $ du mois, à l'heure de Cotonou. */
  const mois = moisACotonou(o.maintenant());
  const permis = peutAppeler(lignesDuCompteur(await o.base.compteur()), mois, PLAFOND_DES_HUIT_USD);
  if (!permis.oui) return refus(402, 'budget', `Les ${PLAFOND_DES_HUIT_USD} $ du mois sont dépensés : Claude se tait jusqu’au 1er.`, { resteUsd: 0 });

  /* 5. LES IMAGES : en base64 telles quelles ; d'un coffre, seulement un
     coffre d'images de la Maison, pas plus lourde que la borne, d'un format
     que Claude sait lire. */
  const images: { media_type: string; data: string }[] = [];
  for (const im of d.images ?? []) {
    if ('base64' in im) { images.push({ media_type: mimeNet(im.mime), data: im.base64 }); continue; }
    if (!COFFRES_D_IMAGES.includes(im.coffre)) return refus(400, 'format', `Le coffre « ${im.coffre} » n’est pas un coffre d’images que Claude peut lire.`);
    const lu = await o.base.telecharge(im.coffre, im.chemin, jwt);
    if (!lu) return refus(403, 'format', 'Cette image n’est pas lisible pour vous.');
    if (lu.octets.length > OCTETS_MAX_PAR_IMAGE) return refus(413, 'trop-gros', 'Cette image dépasse 4 Mo : réduisez-la avant de la montrer à Claude.');
    if (!mimeDImagePermis(lu.mime)) return refus(400, 'format', 'Ce fichier n’est pas une image que Claude sait lire (JPEG, PNG, WebP, GIF).');
    images.push({ media_type: mimeNet(lu.mime), data: enBase64(lu.octets) });
  }

  /* 6. L'APPEL. La première charge de la Maison porte les images, puis son
     texte ; avec un schéma, Claude répond par l'outil `reponds`. */
  const premier = messages[0];
  const charge = images.length
    ? [
      ...images.map((im) => ({ type: 'image', source: { type: 'base64', media_type: im.media_type, data: im.data } })),
      ...(premier.content.trim() ? [{ type: 'text', text: premier.content }] : []),
    ]
    : premier.content;
  const fil: { role: string; content: unknown }[] = [{ role: 'user', content: charge }, ...messages.slice(1)];
  const schema = d.schema;
  /* CHERCHER SUR INTERNET (21 novembre 2026) : l'outil de recherche d'Anthropic,
     trois recherches au plus ; le modèle du milieu seul (l'outil récent ne
     tourne pas sur le rapide), à petit effort ; plus de jetons, parce que
     chercher puis répondre en demande. Le contrat l'a réservé au chantier
     « question », sans schéma ni image. */
  const web = d.web === true;
  const corpsCommun: Record<string, unknown> = {
    max_tokens: web ? JETONS_D_INTERNET : jetonsAccordes(d.maxTokens),
    system: systeme,
    messages: fil,
    ...(schema
      ? { tools: [{ name: 'reponds', description: 'La réponse, dans la forme demandée.', input_schema: schema }], tool_choice: { type: 'tool', name: 'reponds' } }
      : {}),
    ...(web
      ? { tools: [{ type: 'web_search_20260209', name: 'web_search', max_uses: RECHERCHES_MAX_PAR_QUESTION }], output_config: { effort: 'low' } }
      : {}),
  };
  const depart = o.maintenant().getTime();
  let derniere = '';
  for (const modele of (web ? [MODELE_D_INTERNET] : MODELES_PAR_USAGE[d.usage])) {
    let r: { status: number; corps: CorpsAnthropic };
    try {
      r = await o.appelleAnthropic({ model: modele, ...corpsCommun }, web ? DELAI_D_INTERNET_MS : undefined);
    } catch (e) {
      return refus(502, 'claude', `Claude n’a pas répondu : ${String((e as Error)?.message ?? e).slice(0, 300)}`);
    }
    if (modeleInconnu(r.status, r.corps)) { derniere = `${modele} : ${r.corps.error?.message ?? r.status}`; continue; }
    if (r.status < 200 || r.status >= 300) {
      /* Le refus se journalise sobrement : le statut et le genre d'erreur,
         jamais le message (il pourrait citer la demande). */
      console.error(`ia-maison: ${d.chantier} ${modele} refus ${r.status} ${r.corps.error?.type ?? ''}`.trim());
      return refus(502, 'claude', `Claude n’a pas répondu (${r.status}) : ${r.corps.error?.message ?? 'sans détail'}`.slice(0, 400));
    }

    /* 7. LE COÛT, DÛ MÊME SI LA RÉPONSE EST INUTILISABLE. Les jetons rendus
       par l'API, chaque part à son prix (1er décembre 2026, audit A8 : la
       table unique d'ia-budget-pur, le cache relu et le cache écrit compris ;
       il se comptait avant au plein prix d'entrée, sur une table trop chère).
       Lire, additionner, écrire : UNE seule écriture par appel. Deux appels
       au même instant peuvent se marcher dessus d'un coût d'appel : le
       compteur est une estimation prudente, pas une facture (la vraie se lit
       chez Anthropic), et ce n'est pas grave. */
    /* LE TOUR EN PAUSE (`pause_turn`) : une recherche longue rend la main avant
       d'avoir fini. On renvoie ce qu'elle a rendu, TEL QUEL, et elle reprend ;
       deux reprises au plus, et jamais passé la minute et demie (la fonction
       a un délai, mieux vaut une réponse courte qu'aucune). Ce qui est déjà
       dépensé reste dû, reprise réussie ou non. */
    const comptes = [r.corps.usage ?? {}];
    let blocs: BlocAnthropic[] = r.corps.content ?? [];
    let arret = r.corps.stop_reason;
    for (let reprise = 0; web && arret === 'pause_turn' && reprise < REPRISES_D_INTERNET && o.maintenant().getTime() - depart < 90_000; reprise += 1) {
      let suite: { status: number; corps: CorpsAnthropic };
      try {
        suite = await o.appelleAnthropic({ model: modele, ...corpsCommun, messages: [...fil, { role: 'assistant', content: blocs }] }, DELAI_DE_LA_REPRISE_MS);
      } catch { break; }
      if (suite.status < 200 || suite.status >= 300) break;
      comptes.push(suite.corps.usage ?? {});
      blocs = [...blocs, ...(suite.corps.content ?? [])];
      arret = suite.corps.stop_reason;
    }
    const entree = comptes.reduce((s, u) => s + Math.max(0, Number(u.input_tokens) || 0) + Math.max(0, Number(u.cache_creation_input_tokens) || 0) + Math.max(0, Number(u.cache_read_input_tokens) || 0), 0);
    const sortie = comptes.reduce((s, u) => s + Math.max(0, Number(u.output_tokens) || 0), 0);
    /* Les recherches se paient à part des jetons : un centime chacune. */
    const recherches = comptes.reduce((s, u) => s + Math.max(0, Math.floor(Number(u.server_tool_use?.web_search_requests) || 0)), 0);
    const coutDesJetons = Math.round(comptes.reduce((s, u) => s + coutDeLUsage(modele, u), 0) * 10_000) / 10_000;
    const cout = Math.round((coutDesJetons + recherches * PRIX_DE_LA_RECHERCHE_USD) * 10_000) / 10_000;
    const frais = avecLesRecherches(documentApres(await o.base.compteur(), mois, d.chantier, modele, entree, sortie, coutDesJetons), mois, d.chantier, recherches);
    await o.base.ecrisLeCompteur(frais);
    const reste = peutAppeler(lignesDuCompteur(frais), mois, PLAFOND_DES_HUIT_USD).reste;
    /* Le journal, sobre : jamais le contenu, jamais la clé. */
    console.log(`ia-maison: ${d.chantier} ${modele} entrée=${entree} sortie=${sortie}${web ? ` recherches=${recherches}` : ''} coût=${cout} $ reste=${reste} $`);

    if (web) {
      /* La réponse seule, sans ce que le modèle s'est dit entre deux recherches. */
      const texte = reponseDeLaRecherche(blocs);
      if (!texte) return refus(502, 'claude', 'La recherche sur internet n’a rien rendu : reformulez la question.', { resteUsd: reste });
      return [200, { ok: true, data: { sources: sourcesDe(blocs), recherches, ...(arret === 'max_tokens' || arret === 'pause_turn' ? { coupee: true } : {}) }, texte, modele, coutUsd: cout, resteUsd: reste }];
    }
    if (schema) {
      /* COUPÉE EN ROUTE (19 octobre 2026) : au bout de ses jetons, Claude
         rend un outil inachevé, une liste qui s'arrête au troisième article
         sur cinq, et qui a l'air entière. On ne la rend pas : le chantier
         redemande plus court, ou avec plus de jetons. */
      if (r.corps.stop_reason === 'max_tokens') return refus(502, 'claude', 'La réponse de Claude a été coupée avant la fin : redemandez plus court.', { resteUsd: reste });
      const outil = blocs.find((b) => b.type === 'tool_use');
      if (!outil || !outil.input || typeof outil.input !== 'object') return refus(502, 'claude', 'Claude n’a pas répondu dans la forme demandée.', { resteUsd: reste });
      return [200, { ok: true, data: outil.input, texte: '', modele, coutUsd: cout, resteUsd: reste }];
    }
    const texte = blocs.filter((b) => b.type === 'text').map((b) => b.text ?? '').join('\n').trim();
    return [200, { ok: true, data: null, texte, modele, coutUsd: cout, resteUsd: reste }];
  }
  return refus(502, 'claude', derniere ? `Aucun modèle n’est ouvert à la clé (${derniere}).` : 'Aucun modèle n’est ouvert à la clé.');
}
// ── FIN iaMaison

/* ══ LES VRAIS OUTILS ═══════════════════════════════════════════════════
   La fonction ne lit que deux documents : la matrice des départements et
   son compteur. Jamais la table des clientes, jamais un autre document.
   DEUX CLIENTS (19 octobre 2026, au soir) : celui de service pour `staff`,
   les documents et le compteur ; un LECTEUR à la session de la personne
   pour les coffres, que la RLS de storage juge comme si le Trône lisait. */
async function lisLeDocument<T>(cle: string, defaut: T): Promise<T> {
  const { data } = await admin.from('documents').select('data').eq('key', cle).maybeSingle();
  const v = (data as { data?: unknown } | null)?.data;
  return (v === null || v === undefined ? defaut : v) as T;
}

/* LA CLÉ COMPARÉE SANS RIEN LAISSER FUIR (17 novembre 2026, revue de code) :
   copie du bloc de src/shared/cle-du-cron-pur.ts, réécrite par
   scripts/terminer-copie-serveur.mjs ; scripts/verifie-la-cle-du-cron.mjs la
   compare. */
/* ⟨cle-du-cron⟩ */
/** Deux clés sont-elles la même ? À TEMPS CONSTANT : `===` s'arrête au
    premier caractère qui diffère, et ce temps-là se mesure de l'extérieur,
    caractère après caractère. Une clé vide ne vaut jamais : un secret qui
    n'est pas posé n'ouvre rien. */
const memeCle = (a: string, b: string): boolean => {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i += 1) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0 && x.length > 0;
};

/** Une clé refusée se dit AU JOURNAL de la fonction, en longueurs seules
    (sb_secret ≈ 40 à 50 signes · legacy eyJ… ≈ 200 et plus · 0 = rien de
    posé de ce côté-là) : elles suffisent à situer la panne. Jamais dans la
    réponse : celui qui frappe sans la clé n'a pas à les lire. */
const noteLeRefus = (porte: string, attendue: string, recue: string): void => {
  console.error(`${porte} : clé refusée`, { attendueLg: attendue.length, recueLg: recue.length });
};
/* ⟨/cle-du-cron⟩ */

/** Les clés de service connues : aucune ne sert jamais à lire un coffre.
    Reconnues à temps constant (memeCle, 17 novembre 2026). */
const CLES_DE_SERVICE: readonly string[] = [Deno.env.get('CLE_SERVICE'), Deno.env.get('SERVICE_KEY'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')]
  .map((c) => (c ?? '').trim()).filter(Boolean);

/** LA CLÉ PUBLIQUE DU TRÔNE : celle que la requête porte (`apikey`), sinon
    celle de l'environnement. Jamais une clé de service : glissée dans
    l'en-tête, elle lirait par-dessus la RLS. */
function clePubliqueDe(req: Request): string {
  const recue = (req.headers.get('apikey') ?? '').trim();
  if (recue && !CLES_DE_SERVICE.some((cle) => memeCle(recue, cle))) return recue;
  const env = (Deno.env.get('SUPABASE_ANON_KEY') ?? '').trim();
  return CLES_DE_SERVICE.includes(env) ? '' : env;
}

function baseDeLaRequete(clePublique: string): BaseDeLaMaison {
  return {
    utilisateur: async (jwt) => {
      const { data } = await admin.auth.getUser(jwt);
      return data?.user?.id ?? null;
    },
    staff: async (uid) => {
      const { data } = await admin.from('staff').select('user_id, role').eq('user_id', uid).maybeSingle();
      return (data as LigneStaff | null) ?? null;
    },
    matrice: () => lisLeDocument<Matrice>('mnd_staff_access', {}),
    compteur: () => lisLeDocument<DocumentDuCompteur>(CLE_DU_COMPTEUR_DES_HUIT, {}),
    ecrisLeCompteur: async (doc) => {
      const { error } = await admin.from('documents').upsert({ key: CLE_DU_COMPTEUR_DES_HUIT, data: doc });
      if (error) throw new Error(`compteur : ${error.message}`);
    },
    /* Le coffre se lit avec la clé publique et le jeton de la personne :
       la RLS dit oui ou non, la fonction n'en sait pas plus que le Trône. */
    telecharge: async (coffre, chemin, jwt) => {
      if (!clePublique || !jwt || CLES_DE_SERVICE.some((cle) => memeCle(jwt, cle))) return null;
      const lecteur = createClient(SUPABASE_URL, clePublique, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${jwt}` } },
      });
      const { data, error } = await lecteur.storage.from(coffre).download(chemin);
      if (error || !data) return null;
      return { octets: new Uint8Array(await data.arrayBuffer()), mime: data.type || '' };
    },
  };
}

/** Anthropic, soixante secondes au plus (une lecture de quatre photos prend
    son temps). Rend le statut et le corps ; lance si le réseau ou le délai
    lâche. La clé ne figure que dans l'en-tête de la requête. */
async function appelleAnthropic(corps: Record<string, unknown>, delaiMs = 60_000): Promise<{ status: number; corps: CorpsAnthropic }> {
  if (!ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY manque dans les secrets de la fonction.');
  const arret = new AbortController();
  const minuterie = setTimeout(() => arret.abort(), delaiMs);
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: arret.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify(corps),
    });
    const texte = await r.text();
    let lu: CorpsAnthropic;
    try { lu = JSON.parse(texte) as CorpsAnthropic; } catch { lu = { error: { message: texte.slice(0, 200) } }; }
    return { status: r.status, corps: lu };
  } catch (e) {
    throw new Error(arret.signal.aborted ? `${Math.round(delaiMs / 1000)} secondes sans réponse` : String((e as Error)?.message ?? e));
  } finally {
    clearTimeout(minuterie);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method', version: VERSION }, 405);
  const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  let body: unknown;
  try { body = await req.json(); } catch { return json({ ok: false, erreur: 'format', message: 'La demande n’est pas du JSON.', version: VERSION }, 400); }
  const outils: OutilsDeLaMaison = { base: baseDeLaRequete(clePubliqueDe(req)), appelleAnthropic, maintenant: () => new Date() };
  try {
    const [status, corps] = await traiteLaDemande(outils, body, jwt);
    return json({ ...corps, version: VERSION }, status);
  } catch (e) {
    console.error('ia-maison:', String((e as Error)?.message ?? e));
    return json({ ok: false, erreur: 'claude', message: 'La porte a trébuché : réessayez dans un instant.', version: VERSION }, 500);
  }
});
