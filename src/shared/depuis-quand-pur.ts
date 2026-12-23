/* ══ DEPUIS QUAND ? — 23 décembre 2026 ═══════════════════════════════════
   « J'ai des nouvelles clientes qui ont fait une réservation en ligne. Besoin
   de rajouter deux rubriques dans les questions. Si la personne choisit un
   lavage : il faut demander de quand date votre lavage ? Plus de 6 semaines,
   il faut proposer un détox. Quand la cliente signale qu'elle a des résidus,
   cela nécessite un détox aussi. De quand date votre dernière reprise de
   racines ? Si elle est entre 6 et 8 semaines, garder le prix dans la base
   selon le modèle de chacun. Si elle dépasse 8 semaines, appliquer une
   augmentation tarifaire de 10 000 F sur chaque modèle, sur le prix de la
   reprise de racines. » (Yéman, 23 décembre 2026.)

   DEUX QUESTIONS, posées sur /reserver/ dès qu'un geste les appelle :
   · un LAVAGE coché : « Votre dernier lavage » (moins de 6 semaines, plus de
     6 semaines, je ne sais plus) et « Des résidus dans vos locks ? ». Plus de
     6 semaines, ou des résidus : la page PROPOSE le détox WÈWÈ™, d'un toucher,
     et ne l'impose pas ;
   · une REPRISE cochée : « Votre dernière reprise de racines » (moins de 6
     semaines, 6 à 8, plus de 8, je ne sais plus). Plus de 8 semaines : la
     reprise coûte 10 000 F de plus, quel que soit son modèle.

   LE SUPPLÉMENT EST UNE LIGNE DU CATALOGUE, comme le déplacement de « Maison
   MND at your home » : la fiche `sv-reprise-apres-8-semaines` (SUP·41, 10 000 F,
   zéro minute, dans « Préparation et options »). Le SERVEUR la pose dans
   `serviceIds` quand la réponse dit plus de 8 semaines et qu'une reprise est
   là ; la page ne l'envoie jamais (le serveur retire ce qu'elle enverrait), et
   la dit seulement dans son total. Le Trône, la Caisse, la facture, Ma Couronne
   et les messages la lisent comme une ligne ordinaire : aucun moteur de prix
   n'a changé. Le prix se corrige au Catalogue ; `SUPPLEMENT_REPRISE_XOF` n'est
   qu'un repli pour un écran sans catalogue. Une offre à code ne couvre que les
   gestes qu'elle nomme : le supplément garde son prix sous tout code.

   LES RÉPONSES VONT AU TRÔNE en mots, dans `reponses` de la demande (la
   rubrique Demandes les montre sous « Ses réponses sur le site »), dans la
   note du rendez-vous et dans le fil des Conversations.

   LES GESTES SE RECONNAISSENT À LEUR NOM (le site ne connaît pas le code du
   catalogue, et un identifiant change) : KLƆKLƆ™ ou « lavage » pour le lavage,
   SÍNSIN™ ou « reprise » pour la reprise, WÈWÈ™ ou « détox » pour le détox.
   MND Kids n'est pas concerné (son parcours passe par la consultation), et le
   supplément n'est pas une reprise. Le nom du supplément ne porte jamais
   « SÍNSIN » : `estUnSinsin` (agenda-pur) et le verrou de la base reconnaissent
   un SÍNSIN à son nom.

   ENTRE SES REPÈRES ⟨depuis-quand⟩, LE BLOC SE RECOPIE TEL QUEL dans
   `demande-submit` : `node scripts/terminer-copie-serveur.mjs` le réécrit, le
   banc `verifie-depuis-quand` confronte les copies. Ni import ni magasin entre
   les repères. */

/* ⟨depuis-quand⟩ */
export type DernierLavage = 'moins-de-6' | 'plus-de-6' | 'ne-sait-plus';
export type Residus = 'oui' | 'non' | 'ne-sait-pas';
export type DerniereReprise = 'moins-de-6' | '6-a-8' | 'plus-de-8' | 'ne-sait-plus';
/** Sur WhatsApp, Opale propose le détox en mots : sa réponse. */
export type ChoixDuDetox = 'oui' | 'non';
/** Ce qu'elle a répondu ; une question qui ne se posait pas reste absente.
    `detox` : seulement là où le détox se propose en mots (Opale). */
export type DepuisQuand = { lavage?: DernierLavage; residus?: Residus; reprise?: DerniereReprise; detox?: ChoixDuDetox };
/** Les questions qu'appellent ses gestes. */
export type QuestionsDuTemps = { lavage: boolean; reprise: boolean };

/** Au-delà de six semaines sans lavage, le détox se propose. */
export const SEMAINES_AVANT_LE_DETOX = 6;
/** Au-delà de huit semaines sans reprise, la reprise est majorée. */
export const SEMAINES_AVANT_LA_MAJORATION = 8;
/** La fiche du supplément au Catalogue (SUP·41), posée par le SQL du 23 décembre 2026. */
export const SUPPLEMENT_REPRISE_ID = 'sv-reprise-apres-8-semaines';
/** Le repli quand le catalogue n'est pas là. Le prix VIENT du catalogue. */
export const SUPPLEMENT_REPRISE_XOF = 10000;
/** Le détox de la Maison (PLT·20·C), celui que la page propose d'abord. */
export const DETOX_ID = 'sv-plt-20-c';

export const CHOIX_DU_LAVAGE: readonly (readonly [DernierLavage, string])[] = [
  ['moins-de-6', 'Moins de 6 semaines'],
  ['plus-de-6', 'Plus de 6 semaines'],
  ['ne-sait-plus', 'Je ne sais plus'],
];
export const CHOIX_DES_RESIDUS: readonly (readonly [Residus, string])[] = [
  ['oui', 'Oui'],
  ['non', 'Non'],
  ['ne-sait-pas', 'Je ne sais pas'],
];
export const CHOIX_DE_LA_REPRISE: readonly (readonly [DerniereReprise, string])[] = [
  ['moins-de-6', 'Moins de 6 semaines'],
  ['6-a-8', '6 à 8 semaines'],
  ['plus-de-8', 'Plus de 8 semaines'],
  ['ne-sait-plus', 'Je ne sais plus'],
];

/** Un geste tel que la page ou le serveur le tient : son identifiant, son nom. */
export type GesteNomme = { id: string; name?: string | null };

/** Le nom à plat : sans accent, en minuscules, ɔ lu comme o, pour que
    « KLƆKLƆ™ » et « SÍNSIN™ » se reconnaissent d'un clavier à l'autre. */
const nomAPlat = (nom: unknown): string =>
  String(nom ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[ɔƆ]/g, 'o').replace(/[ɛƐ]/g, 'e').toLowerCase();

const estPourLesEnfants = (n: string): boolean => /\bkids?\b/.test(n);

/** Un lavage : KLƆKLƆ™, ou « lavage » dans le nom (le Rituel Express en porte un). Jamais Kids. */
export function estUnLavage(s: GesteNomme): boolean {
  const n = nomAPlat(s.name);
  return !estPourLesEnfants(n) && /kloklo|lavage/.test(n);
}
/** Une reprise : SÍNSIN™, ou « reprise » dans le nom. Jamais Kids, jamais le supplément lui-même. */
export function estUneReprise(s: GesteNomme): boolean {
  if (s.id === SUPPLEMENT_REPRISE_ID) return false;
  const n = nomAPlat(s.name);
  return !estPourLesEnfants(n) && /sinsin|reprise/.test(n);
}
/** Un détox : WÈWÈ™, ou « détox » dans le nom. */
export function estUnDetox(s: GesteNomme): boolean {
  return /wewe|detox/.test(nomAPlat(s.name));
}

/** LE DÉTOX À PROPOSER parmi les gestes que cette porte offre : celui de la
    Maison (PLT·20·C) s'il s'y réserve ; sinon un détox de la Maison, seul
    d'abord, avec un autre soin ensuite (le 2 en 1) ; en dernier celui qui
    demande d'apporter son produit ; sinon rien, et la page dit que la Maison
    le proposera au fauteuil. */
export function detoxAProposer<S extends GesteNomme>(offerts: readonly S[]): S | null {
  const sien = offerts.find((s) => s.id === DETOX_ID);
  if (sien) return sien;
  const tous = offerts.filter(estUnDetox);
  const sansProduit = tous.filter((s) => !/produit|apport/.test(nomAPlat(s.name)));
  const seul = sansProduit.find((s) => !/2 en 1|\+/.test(nomAPlat(s.name)));
  return seul ?? sansProduit[0] ?? tous[0] ?? null;
}

/** Les questions qu'appellent les gestes choisis. */
export const questionsAPoser = (choisis: readonly GesteNomme[]): QuestionsDuTemps => ({
  lavage: choisis.some(estUnLavage),
  reprise: choisis.some(estUneReprise),
});

/** Ce que la page a envoyé, relu sans rien croire : trois mots parmi les
    valeurs connues, rien d'autre. */
export function lectureDuDepuisQuand(x: unknown): DepuisQuand {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return {};
  const d = x as Record<string, unknown>;
  const out: DepuisQuand = {};
  const lavage = CHOIX_DU_LAVAGE.find(([v]) => v === d.lavage)?.[0];
  const residus = CHOIX_DES_RESIDUS.find(([v]) => v === d.residus)?.[0];
  const reprise = CHOIX_DE_LA_REPRISE.find(([v]) => v === d.reprise)?.[0];
  if (lavage) out.lavage = lavage;
  if (residus) out.residus = residus;
  if (reprise) out.reprise = reprise;
  if (d.detox === 'oui' || d.detox === 'non') out.detox = d.detox;
  return out;
}

/** LES QUESTIONS EN MOTS, pour qui les pose dans une conversation (Opale) :
    seulement celles qui manquent encore, dans l'ordre où la Maison les pose.
    Vide quand tout est répondu. */
export function questionsEnMots(q: QuestionsDuTemps, d: DepuisQuand): string[] {
  const out: string[] = [];
  if (q.lavage && !d.lavage) out.push(`de quand date son dernier lavage (moins ou plus de ${SEMAINES_AVANT_LE_DETOX} semaines)`);
  if (q.lavage && !d.residus) out.push('si elle sent des résidus dans ses locks');
  if (q.reprise && !d.reprise) out.push(`de quand date sa dernière reprise de racines (moins de ${SEMAINES_AVANT_LE_DETOX} semaines, ${SEMAINES_AVANT_LE_DETOX} à ${SEMAINES_AVANT_LA_MAJORATION}, ou plus de ${SEMAINES_AVANT_LA_MAJORATION})`);
  return out;
}

/** Les questions posées ont-elles toutes leur réponse ? Sans question, oui. */
export const depuisQuandRepondu = (q: QuestionsDuTemps, d: DepuisQuand): boolean =>
  (!q.lavage || (!!d.lavage && !!d.residus)) && (!q.reprise || !!d.reprise);

/** Le détox se conseille : plus de six semaines sans lavage, ou des résidus. */
export const detoxConseille = (d: DepuisQuand): boolean => d.lavage === 'plus-de-6' || d.residus === 'oui';

/** La reprise se majore : une reprise choisie, et plus de huit semaines depuis la dernière. */
export const majorationDeLaReprise = (avecReprise: boolean, d: DepuisQuand): boolean =>
  avecReprise && d.reprise === 'plus-de-8';

/** Le supplément est-il au catalogue, vivant, avec un prix ? Sans lui, rien ne se pose. */
export function supplementAuCatalogue(catalogue: readonly { id: string; data?: { archived?: boolean; enabled?: boolean; priceXof?: number } | null }[]): boolean {
  const s = catalogue.find((x) => x.id === SUPPLEMENT_REPRISE_ID)?.data;
  return !!s && s.archived !== true && Number(s.priceXof ?? 0) > 0;
}

/** Les gestes SANS le supplément (ce que la page envoie ne compte jamais),
    puis AVEC lui, une seule fois, à la fin, quand la reprise se majore. */
export function gestesAvecLeSupplement(serviceIds: readonly string[], majore: boolean): string[] {
  const sans = serviceIds.filter((id) => id !== SUPPLEMENT_REPRISE_ID);
  return majore ? [...sans, SUPPLEMENT_REPRISE_ID] : sans;
}

/** Ce qu'elle a dit, en lignes [question, réponse] pour le Trône (« Ses
    réponses sur le site »). Une question qui ne se posait pas n'écrit rien ;
    le détox se dit quand il était conseillé ; la reprise majorée le dit. */
export function ceQuElleADit(o: { questions: QuestionsDuTemps; dit: DepuisQuand; detoxPris: boolean; majore: boolean }): [string, string][] {
  const out: [string, string][] = [];
  const mot = <V extends string>(choix: readonly (readonly [V, string])[], v: V | undefined): string => choix.find(([x]) => x === v)?.[1] ?? '';
  if (o.questions.lavage) {
    const lavage = mot(CHOIX_DU_LAVAGE, o.dit.lavage);
    const residus = mot(CHOIX_DES_RESIDUS, o.dit.residus);
    if (lavage) out.push(['Dernier lavage', lavage]);
    if (residus) out.push(['Résidus', residus]);
    if (detoxConseille(o.dit)) out.push(['Détox', o.detoxPris ? 'Conseillé, ajouté' : 'Conseillé, pas ajouté']);
  }
  if (o.questions.reprise) {
    const reprise = mot(CHOIX_DE_LA_REPRISE, o.dit.reprise);
    if (reprise) out.push(['Dernière reprise', `${reprise}${o.majore ? ' · reprise majorée' : ''}`]);
  }
  return out;
}

/** Les mêmes lignes en une phrase, pour la note du rendez-vous et le fil :
    « Dernier lavage : plus de 6 semaines · Résidus : oui · Détox : conseillé,
    ajouté ». Vide sans réponse. */
export const noteDuTemps = (lignes: readonly (readonly [string, string])[]): string =>
  lignes.map(([q, r]) => `${q} : ${r.charAt(0).toLowerCase()}${r.slice(1)}`).join(' · ');
/* ⟨/depuis-quand⟩ */
