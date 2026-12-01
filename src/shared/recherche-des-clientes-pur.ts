/* ══ RETROUVER UNE CLIENTE · 1er décembre 2026 ════════════════════════════
   La prochaine action, lot 2, choix C10 : « La recherche ignore les accents
   et cherche dans toutes les clientes. » Elle cherchait dans le registre
   affiché seulement, sans les accents (« houe » ne trouvait pas Houéfa), et
   le téléphone devait être tapé comme il était écrit sur la fiche.

   UNE SEULE RÈGLE, PURE : la liste des clientes l'appelle, le banc
   (`scripts/verifie-l-histoire.mjs`) l'éprouve, et l'histoire de la fiche s'en
   sert pour reconnaître son numéro sur une consultation ou une visio, qui ne
   portent pas sa fiche.

   LE NUMÉRO BÉNINOIS A DEUX ÂGES. Depuis 2024 il a dix chiffres et commence
   par « 01 » ; les fiches anciennes en portent huit, avec ou sans « +229 ».
   On compare donc le CŒUR du numéro (les huit chiffres après « 01 ») ; c'est
   la même lecture que `telephoneNormalise` (shared/demandes.ts), qui fait
   d'un numéro à huit chiffres un « +22901… » : le banc vérifie qu'elles
   s'accordent. */

/** Sans accents, sans majuscules, et les lettres fon ramenées à leur sœur
    latine (ɔ, ɛ, ɖ) : « Sɛ́na » se cherche « sena ». */
export function plat(s: string | undefined | null): string {
  return (s ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[ɔƆ]/g, 'o').replace(/[ɛƐ]/g, 'e').replace(/[ɖƉ]/g, 'd')
    .toLowerCase()
    .replace(/[’'`\-_.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const INDICATIF_DE_LA_MAISON = '229';

/** Les chiffres du numéro, en international, sans le « + » : « 2290197123456 ».
    Huit chiffres béninois deviennent dix, avec leur « 01 », comme le fait
    `telephoneNormalise`. Vide quand il n'y a pas de numéro. */
export function chiffresInternationaux(brut: string | undefined | null): string {
  const t = (brut ?? '').trim();
  const c = t.replace(/\D/g, '');
  if (!c) return '';
  if (t.startsWith('+')) return c;
  if (c.startsWith('00') && c.length >= 11) return c.slice(2);
  if (c.length > 10) return c;
  if (c.length === 8) return `${INDICATIF_DE_LA_MAISON}01${c}`;
  return `${INDICATIF_DE_LA_MAISON}${c}`;
}

/** Le cœur du numéro : pour le Bénin, les huit chiffres sans « 229 » ni
    « 01 » ; ailleurs, le numéro international entier. */
export function coeurDuNumero(brut: string | undefined | null): string {
  const c = chiffresInternationaux(brut);
  if (!c.startsWith(INDICATIF_DE_LA_MAISON)) return c;
  const national = c.slice(INDICATIF_DE_LA_MAISON.length);
  return national.length === 10 && national.startsWith('01') ? national.slice(2) : national;
}

/** Deux écritures du même numéro (« +229 01 97 12 34 56 », « 97123456 »). */
export function memeNumero(a: string | undefined | null, b: string | undefined | null): boolean {
  const x = coeurDuNumero(a);
  return x.length >= 7 && x === coeurDuNumero(b);
}

/** Ce que la saisie peut vouloir dire : telle quelle, sans « 00 », sans
    « 229 », sans le « 01 » béninois, sans le « 0 » d'un numéro national
    d'ailleurs (« 06 12… » en France). */
function formesDeLaSaisie(chiffres: string): string[] {
  const f = new Set<string>([chiffres]);
  let c = chiffres;
  if (c.startsWith('00') && c.length >= 11) { c = c.slice(2); f.add(c); }
  if (c.startsWith(INDICATIF_DE_LA_MAISON) && c.length >= 11) { c = c.slice(3); f.add(c); }
  if (c.length === 10 && c.startsWith('01')) f.add(c.slice(2));
  if (c.startsWith('0') && c.length >= 9) f.add(c.slice(1));
  return [...f];
}

/** Le numéro répond-il aux chiffres tapés ? Deux chiffres suffisent pour
    commencer (« 41 27 », la fin qu'on lit sur la liste). */
export function numeroRepond(numero: string | undefined | null, chiffresTapes: string): boolean {
  const q = chiffresTapes.replace(/\D/g, '');
  if (q.length < 2) return false;
  const inter = chiffresInternationaux(numero);
  if (!inter) return false;
  const national = inter.startsWith(INDICATIF_DE_LA_MAISON) ? inter.slice(3) : inter;
  const coeur = coeurDuNumero(numero);
  const sesFormes = [inter, national, coeur];
  return formesDeLaSaisie(q).some((x) => x.length >= 2 && sesFormes.some((s) => s.includes(x)));
}

export type ClienteCherchee = {
  name: string;
  prenomUsage?: string;
  phone?: string;
  phone2?: string;
};

/** La cliente répond-elle à la recherche ? Chaque mot fait de lettres doit se
    trouver dans son nom (ou son prénom d'usage) ; les chiffres, mis bout à
    bout, dans son premier OU son second numéro. Une recherche vide répond
    toujours oui, et un chiffre seul ne trie encore rien. */
export function laClienteRepond(c: ClienteCherchee, requete: string): boolean {
  const mots = plat(requete).split(' ').filter(Boolean);
  if (mots.length === 0) return true;
  const lettres = mots.filter((m) => /[a-z]/.test(m));
  const tapes = mots.filter((m) => !/[a-z]/.test(m)).join('').replace(/\D/g, '');
  const chiffres = tapes.length >= 2 ? tapes : '';
  if (lettres.length === 0 && !chiffres) return true;
  const nom = plat(`${c.name} ${c.prenomUsage ?? ''}`);
  if (lettres.some((m) => !nom.includes(m))) return false;
  if (chiffres && !(numeroRepond(c.phone, chiffres) || numeroRepond(c.phone2, chiffres))) return false;
  return true;
}

/** Une recherche en cours : dès qu'on tape, la liste cherche dans toutes
    les clientes, sans tenir compte du registre affiché. */
export const rechercheEnCours = (requete: string): boolean => plat(requete) !== '';

/** Le numéro tel que la liste le montre : le début et la fin, le milieu
    voilé (« 01 •• •• 41 27 »). Le Trône est un écran de comptoir. */
export function numeroVoile(brut: string | undefined | null): string {
  const inter = chiffresInternationaux(brut);
  if (inter.length < 6) return '';
  const fin = inter.slice(-4);
  const queue = `•• •• ${fin.slice(0, 2)} ${fin.slice(2)}`;
  if (inter.startsWith(INDICATIF_DE_LA_MAISON)) {
    const national = inter.slice(3);
    return national.length === 10 ? `${national.slice(0, 2)} ${queue}` : queue;
  }
  const brutNet = (brut ?? '').trim();
  const indicatif = brutNet.startsWith('+') && /^\+\d{1,3}\s/.test(brutNet)
    ? brutNet.split(/\s/)[0]
    : `+${inter.slice(0, 2)}`;
  return `${indicatif} ${queue}`;
}
