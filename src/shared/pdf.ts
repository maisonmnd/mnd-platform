/* Génération de vrais PDF côté client (jsPDF, chargé à la demande).
   Utilisé pour les factures/devis, reçus de caisse et résumés de consultation.
   Le fichier est téléchargé ; l'envoi WhatsApp d'une PIÈCE JOINTE nécessite
   l'API WhatsApp Business (serveur) — ici on télécharge le PDF puis on ouvre le
   chat pré-rempli pour que l'utilisateur joigne le fichier en un geste. */

import qrcode from 'qrcode-generator';
import { identiteDuPapier } from './identite-du-papier';
import { ligneLegaleSousLeNom } from './registre';
import { DEVISE_FON_B64 } from './devise-fon-b64';
import { estIdentifiantMomo } from './momo';
import { LIBELLES_DES_GROUPES, SOUS_TOTAL_DU_GROUPE, type GroupeDeFacture } from './groupes-de-facture-pur';

/* LE NOM, LA DEVISE ET LA RÈGLE « EST-CE LA MAISON ? » — 7 novembre 2026 :
   lus dans identite-du-papier.ts, que identite.ts nourrit, et non plus dans
   identite.ts, qui branche la synchronisation du Trône. Le site public
   (maisonmnd.com/rdv/) construit ainsi la facture d'un rendez-vous réglé
   sans charger la synchronisation. Au Trône, la même identité qu'avant. */
const maisonNom = (): string => identiteDuPapier().nom();
const estLaMaisonMND = (nom: unknown): boolean => identiteDuPapier().estLaMaison(nom);

const INDIGO = '#1E2150';
const COPPER = '#B97A4A';
const INK = '#14141B';
const SOFT = '#6b6b73';
const VERT = '#4A6B52';
const BRIQUE = '#96412E';

/* Les polices standard du PDF (WinAnsi) n'ont pas les espaces fines / insécables —
   dont le séparateur de milliers fr-FR (U+202F) que produit `toLocaleString`. jsPDF
   les rend alors comme un glyphe parasite (« 14 / 000 F »). On les remplace par une
   espace normale sur CHAQUE texte tracé, pour tous les documents. */
const PDF_BAD_CODES = [0x00a0, 0x202f, 0x2007, 0x2008, 0x2009, 0x2060, 0x3000, 0xfeff];
const PDF_BAD_SPACES = new RegExp('[' + PDF_BAD_CODES.map((c) => String.fromCharCode(c)).join('') + ']', 'g');

/* LES CARACTÈRES DE CONTRÔLE PASSENT WinAnsi (code <= 0xFF) MAIS CASSENT LA
   LIGNE — un \r, un \t ou un octet de contrôle glissé par la sync dans un nom
   de cliente déplace le texte tracé. On les réduit à une espace ; seul le saut
   de ligne \n (0x0A) survit, jsPDF sait le rendre. */
const PDF_CONTROLS = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g;

/* LES LETTRES FON N'EXISTENT PAS EN WinAnsi — et jsPDF ne dégrade pas un
   caractère, il dégrade LA LIGNE : un seul « Ɔ » dans « KLƆKLƆ™ » bascule tout
   le texte en 16 bits et l'objet d'un reçu sortait en
   « &K&L&†&K&L&†&™& » (11 août). Sur le papier, on translittère : KLƆKLƆ™
   s'imprime KLOKLO™ — lisible et assumé, la graphie fon vit à l'écran. */
const PDF_TRANSLIT: Record<string, string> = {
  'Ɔ': 'O', 'ɔ': 'o', 'Ɖ': 'D', 'ɖ': 'd', 'Ɛ': 'E', 'ɛ': 'e',
  'Ŋ': 'N', 'ŋ': 'n', 'Ʋ': 'V', 'ʋ': 'v',
  /* Ponctuation typographique hors table : le signe moins de la remise
     (« − 18 000 F ») sortait en « ? » — un tiret dit la même chose. */
  '−': '-', '‑': '-',
};
/* Ce que WinAnsi sait tracer : Latin-1 entier, plus ses quelques extras. */
const WINANSI_EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
const winAnsiOk = (ch: string): boolean => ch.charCodeAt(0) <= 0xff || WINANSI_EXTRA.includes(ch);

/** LE DERNIER REPLI D'UN CARACTÈRE INTROUVABLE — 1er septembre 2026.

    « Pourquoi la date d'aujourd'hui sur la facture vient avec des ???? »
    (Yéman). La pièce du 1er septembre s'imprimait « 1?? septembre 2026 » :
    l'écran écrit l'ordinal en LETTRES SUPÉRIEURES (« 1ᵉʳ »), qui sont de vraies
    lettres Unicode et non des « e » et « r » ordinaires. WinAnsi ne les connaît
    pas, la règle « une perte qui se voit vaut mieux qu'un nom effacé » les
    remplaçait donc par des points d'interrogation, sur l'en-tête de la facture.

    ON DEMANDE À UNICODE CE QUE LE CARACTÈRE VEUT DIRE, plutôt que d'allonger
    une liste. La décomposition de COMPATIBILITÉ (NFKD) est faite exactement
    pour cela : « ᵉ » y devient « e », « ʳ » devient « r », « ⁿ » devient « n »,
    la ligature « ﬁ » devient « fi ». Une liste à la main aurait manqué le
    prochain caractère du même genre, et il serait reparti en « ? ».

    L'ORDRE COMPTE : l'accent se perd AVANT la compatibilité. « é » doit rester
    « é » quand la police sait le tracer, et ne devenir « e » qu'en dernier
    recours ; les caractères couverts par WinAnsi ne passent jamais ici. */
const dernierRepli = (ch: string): string | null => {
  const nu = ch.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
  if (nu === '') return '';
  if ([...nu].every(winAnsiOk)) return nu;
  const compat = ch.normalize('NFKD').replace(/[̀-ͯ]/g, '').normalize('NFC');
  if (compat !== '' && compat !== ch && [...compat].every(winAnsiOk)) return compat;
  return null;
};

export function pdfSafe(s: string): string {
  let t = s.replace(PDF_CONTROLS, ' ').normalize('NFC').replace(PDF_BAD_SPACES, ' ');
  /* Translittérer PUIS recomposer : « ɔ́ » (ɔ + accent flottant) devient
     « o + accent », que NFC referme en « ó » — un vrai glyphe WinAnsi. */
  t = t.replace(/[ƆɔƉɖƐɛŊŋƲʋ−‑]/g, (c) => PDF_TRANSLIT[c]).normalize('NFC');
  /* Dernier filet, caractère par caractère : perdre l'accent plutôt que la
     ligne. Ce qui reste introuvable : « ? » SEULEMENT pour une vraie lettre ou
     un chiffre (une perte qui se voit vaut mieux qu'un nom effacé en silence) ;
     un symbole/emoji/caractère de formatage, lui, est retiré proprement — un
     « ? » parasite au milieu d'un libellé ne dit rien à personne. */
  return [...t].map((ch) => {
    if (winAnsiOk(ch)) return ch;
    const repli = dernierRepli(ch);
    if (repli !== null) return repli;
    return /[\p{L}\p{N}]/u.test(ch) ? '?' : '';
  }).join('');
}

function normalizeSpaces(doc: { text: (...args: any[]) => any }): void {
  const orig = doc.text.bind(doc);
  /* Mis de côté pour la devise : elle s’écrit en fon, dans sa propre police,
     et ne doit surtout pas passer par la translittération. */
  (doc as any).__texteBrut = orig;
  const fix = (s: unknown) => (typeof s === 'string' ? pdfSafe(s) : s);
  doc.text = ((text: any, ...rest: any[]) =>
    orig(Array.isArray(text) ? text.map(fix) : fix(text), ...rest)) as any;
}

/* LES LETTRES FON RESTENT SUR LE PAPIER — règle de marque : elles ne se
   translittèrent JAMAIS. La police `DeviseFon` (sous-ensemble EB Garamond de la
   devise) porte Ɔ ɔ Ɖ ɖ Ɛ ɛ ; ces caractères-là se tracent dans cette police,
   le reste dans la police du document — exactement comme l'écran par
   `unicode-range`. Les lettres fon HORS sous-ensemble (Ŋ Ʋ) n'y figurent pas et
   retombent, elles seules, sur la translittération. */
const FON_PDF = 'ƆɔƉɖƐɛ';

/** Comme `pdfSafe`, mais GARDE les lettres fon couvertes, pour qu'elles
    survivent jusqu'au tracé dans leur police. Le reste est translittéré/borné
    comme d'habitude (les fon non couvertes Ŋ Ʋ et la ponctuation comprises). */
export function pdfSafeGardeFon(s: string): string {
  let t = s.replace(PDF_CONTROLS, ' ').normalize('NFC').replace(PDF_BAD_SPACES, ' ');
  t = t.replace(/[ŊŋƲʋ−‑]/g, (c) => PDF_TRANSLIT[c]).normalize('NFC');
  return [...t].map((ch) => {
    if (FON_PDF.includes(ch)) return ch;
    if (winAnsiOk(ch)) return ch;
    const repli = dernierRepli(ch);
    if (repli !== null) return repli;
    return /[\p{L}\p{N}]/u.test(ch) ? '?' : '';
  }).join('');
}

/** Trace un texte en respectant les lettres fon : chaque Ɔ ɔ Ɖ ɖ Ɛ ɛ passe dans
    la police `DeviseFon`, le reste garde la police courante, caractère par
    caractère (comme l'écran). `texte` doit déjà être passé par `pdfSafeGardeFon`.
    REPLI : sans la police fon prête, on laisse `doc.text` translittérer
    (KLƆKLƆ™ → KLOKLO™) plutôt que d'imprimer des carrés vides. */
function texteFon(doc: any, texte: string, x: number, y: number): void {
  if (!doc.__fonPrete) { doc.text(texte, x, y); return; }
  const brut = doc.__texteBrut ?? doc.text.bind(doc);
  const police = doc.getFont();
  let cx = x;
  let i = 0;
  while (i < texte.length) {
    const estFon = FON_PDF.includes(texte[i]);
    let j = i + 1;
    while (j < texte.length && FON_PDF.includes(texte[j]) === estFon) j += 1;
    const seg = texte.slice(i, j);
    if (estFon) doc.setFont(POLICE_FON, 'normal');
    brut(seg, cx, y);
    cx += doc.getTextWidth(seg);
    if (estFon) doc.setFont(police.fontName, police.fontStyle);
    i = j;
  }
}

/* ── LE QR DE PAIEMENT, LISIBLE PAR UNE MACHINE ───────────────────────
   Premier jet (25 août) : QR présent mais INSCANNABLE. Trois fautes, toutes
   classiques, corrigées ici — et c'est pourquoi ce dessin vit dans SA fonction,
   éprouvée par `scripts/verifie-qr.mjs` :

   ① LA ZONE DE SILENCE. Un QR exige 4 modules de blanc tout autour ; le libellé
     se posait à 2,5 mm et mordait dedans. Elle est désormais COMPRISE dans la
     boîte (`taille`), avec un fond blanc explicite : rien ne peut s'y coucher.
   ② LES FENTES BLANCHES. Des carrés voisins dessinés un par un laissent des
     cheveux blancs au rendu (arrondi sous-pixel), et le lecteur perd la trame.
     On fusionne donc chaque suite horizontale en UN rectangle, et on déborde
     d'un chouïa en hauteur pour souder les lignes entre elles.
   ③ LE CONTRASTE. Noir pur, jamais l'encre de la Maison (#14141B) : un QR se
     lit en noir sur blanc, c'est sa seule coquetterie. */
export function dessineQrPaiement(doc: any, valeur: string, x: number, y: number, taille: number): void {
  const qr = qrcode(0, 'M');
  qr.addData(valeur);
  qr.make();
  const n = qr.getModuleCount();
  const MARGE = 4;                       // modules de silence, norme QR
  const cell = taille / (n + MARGE * 2);
  const x0 = x + MARGE * cell;
  const y0 = y + MARGE * cell;

  doc.setFillColor(255, 255, 255);
  doc.rect(x, y, taille, taille, 'F');
  doc.setFillColor(0, 0, 0);
  const souda = cell * 0.04;             // soudure verticale contre les fentes
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!qr.isDark(r, c)) { c += 1; continue; }
      let fin = c;
      while (fin + 1 < n && qr.isDark(r, fin + 1)) fin += 1;
      doc.rect(x0 + c * cell, y0 + r * cell, (fin - c + 1) * cell, cell + souda, 'F');
      c = fin + 1;
    }
  }
}

/** Charge le sceau MND (cuivre) en data-URL pour l'insérer dans le PDF. */
/* ── TOUTE IMAGE S'EMBARQUE COMPRESSÉE — 6 septembre 2026 ────────────
   Découvert en dessinant le tampon : `addImage` SANS compression rasterise le
   PNG en pixels bruts. Le monogramme de la Maison fait 1600 px de côté, donc
   DIX MÉGAOCTETS dans le fichier — pour une image qui s'imprime en treize
   millimètres.

   Toutes les pièces de la Maison le portaient depuis toujours : factures,
   reçus, relevés, bulletins de paie. Une facture de dix mégaoctets ne s'envoie
   pas par WhatsApp à Cotonou, elle échoue, et personne ne sait pourquoi.

   `'FAST'` deflate le même dessin en soixante kilo-octets, sans rien changer à
   l'écran ni au papier. C'est cent soixante fois moins. */
/* ══ UN FETCH SANS DÉLAI PEUT PENDRE POUR TOUJOURS — 7 septembre 2026 ═
   « Quand je clique Reçu, Reçu disparaît et des points de suspension
   apparaissent » (Yéman). Le bouton attendait un `fetch` sans limite : sur une
   connexion qui se fige — le réseau de ce matin même — la promesse ne se
   règle jamais, et le « … » reste à vie. Huit secondes suffisent à une image
   de soixante kilo-octets ; au-delà, le PDF sort SANS le monogramme plutôt
   que de ne jamais sortir. */
const HUIT_SECONDES = 8_000;

/** LES COULEURS ET LE MONOGRAMME, POUR LES AUTRES PAPIERS — 20 septembre
    2026. Les lettres du prêt se dessinent dans `finances/lettres-du-pret-pdf`
    et veulent la même encre que les contrats : une seule charte, un seul
    endroit. */
export const ENCRES_PDF = { INDIGO, COPPER, INK, SOFT, FILET: '#D9CFBC' } as const;
export const monogrammeDeLaMaison = (): Promise<string | null> => loadSeal();
export const espacesNormalises = (doc: { text: (...args: any[]) => any }): void => normalizeSpaces(doc);

async function loadSeal(): Promise<string | null> {
  try {
    const url = import.meta.env.BASE_URL.replace(/\/$/, '') + '/assets/monograms/mono-copper.png';
    const res = await fetch(url, { signal: AbortSignal.timeout(HUIT_SECONDES) });
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const r = new FileReader();
      r.onloadend = () => resolve(typeof r.result === 'string' ? r.result : null);
      r.onerror = () => resolve(null);
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/* ── LE TAMPON DE LA MAISON — 6 septembre 2026 ───────────────────────
   « Crée-moi un tampon MND », puis « c'est quoi ces tracés ? Utilise mon vrai
   logo et que tout soit centré » (Yéman).

   J'AVAIS REDESSINÉ LA COURONNE À LA MAIN, en trois courbes de Bézier. Le
   monogramme de la Maison existe, il est juste, et le refaire de mémoire ne
   pouvait donner qu'une approximation. On pose le vrai fichier.

   LE TEXTE EN ARC SE MESURE, IL NE SE DEVINE PAS. Un pas angulaire constant
   serre les I et écarte les M ; l'espacement se calcule donc sur la largeur
   réelle de chaque lettre, et l'ensemble se centre sur son axe — en haut sur le
   sommet, en bas sur le bas. C'était le vrai défaut : mes arcs partaient d'un
   angle arbitraire et ne tombaient au milieu de rien.

   UNE SEULE ENCRE. L'indigo est la signature de la Maison ; le cuivre ponctue
   ailleurs. Un tampon bicolore ne ressemble à aucun tampon.

   IL N'AUTHENTIFIE RIEN À LUI SEUL. C'est une marque d'appartenance, pas une
   preuve : ce qui vaut sur un contrat, c'est la signature de la cliente. */

const MONOS: Record<string, Promise<string | null>> = {};
function chargeMono(nom: string): Promise<string | null> {
  if (!MONOS[nom]) {
    /* UN RATÉ NE SE GRAVE PAS : la promesse en cache qui rend `null` (réseau
       figé, délai passé) s'efface, pour que le prochain papier retente sa
       chance au lieu de sortir sans tampon jusqu'au rechargement. */
    MONOS[nom] = (async () => {
      try {
        const url = import.meta.env.BASE_URL.replace(/\/$/, '') + `/assets/monograms/${nom}.png`;
        const res = await fetch(url, { signal: AbortSignal.timeout(HUIT_SECONDES) });
        if (!res.ok) return null;
        const blob = await res.blob();
        return await new Promise<string | null>((ok) => {
          const r = new FileReader();
          r.onloadend = () => ok(typeof r.result === 'string' ? r.result : null);
          r.onerror = () => ok(null);
          r.readAsDataURL(blob);
        });
      } catch { return null; }
    })().then((r) => {
      if (r === null) delete MONOS[nom];
      return r;
    });
  }
  return MONOS[nom];
}

/* ══ LE VERROU EN TÊTE DES PAPIERS — 25 septembre 2026 ═══════════════
   « Pose le 5 couché en en-tête des documents, à la place du monogramme
   seul » (Yéman). Le verrou, c'est le pictogramme ET le nom, dessinés
   ensemble : il remplace donc le couple que chaque papier composait à la
   main, un monogramme carré d'un côté et « Maison MND » en Times de l'autre.

   POURQUOI UNE IMAGE ET NON DU TEXTE. jsPDF n'embarque que Times et
   Helvetica. Composer le nom de la Maison en Times, ce serait redessiner la
   marque avec une autre plume. L'image sort de `fabrique-le-verrou.mjs`, qui
   la dessine dans la vraie Cormorant du dépôt.

   IL NE S'EMPLOIE QUE SI LE PAPIER EST BIEN CELUI DE LA MAISON. Le nom d'un
   document vient de la table d'identité ; s'il ne dit pas « Maison MND », le
   verrou mentirait, et l'on repose le monogramme avec le nom écrit. */

const VERROUS: Record<string, Promise<string | null>> = {};
function chargeVerrou(encre: string): Promise<string | null> {
  if (!VERROUS[encre]) {
    VERROUS[encre] = (async () => {
      try {
        const url = import.meta.env.BASE_URL.replace(/\/$/, '') + `/assets/verrous/verrou-couche-${encre}.png`;
        const res = await fetch(url, { signal: AbortSignal.timeout(HUIT_SECONDES) });
        if (!res.ok) return null;
        const blob = await res.blob();
        return await new Promise<string | null>((ok) => {
          const r = new FileReader();
          r.onloadend = () => ok(typeof r.result === 'string' ? r.result : null);
          r.onerror = () => ok(null);
          r.readAsDataURL(blob);
        });
      } catch { return null; }
    })().then((r) => {
      if (r === null) delete VERROUS[encre];
      return r;
    });
  }
  return VERROUS[encre];
}

/** POSE LE VERROU COUCHÉ, et rend la hauteur qu'il occupe.
    Rend `null` si l'image manque : l'appelant repose alors le monogramme et
    écrit le nom, comme avant. Un papier sort toujours, avec ou sans réseau.
    La LARGEUR ne descend jamais sous `PLANCHER_COUCHE_MM` ; c'est
    `verifie-le-verrou` qui relit tous les appels et le prouve. */
async function poseLeVerrou(
  doc: any, x: number, y: number, largeur: number, encre: 'indigo' | 'cuivre' | 'ivoire' = 'indigo',
): Promise<number | null> {
  const img = await chargeVerrou(encre);
  if (!img) return null;
  try {
    const p = doc.getImageProperties(img);
    const h = (largeur * p.height) / p.width;
    doc.addImage(img, 'PNG', x, y, largeur, h, undefined, 'FAST');
    return h;
  } catch {
    return null;
  }
}

/** UN TEXTE POSÉ SUR UN ARC, CENTRÉ SUR SON AXE.

    Chaque lettre occupe l'angle que sa VRAIE largeur demande : sans cela, un
    pas constant serre les « I » et écarte les « M », et le mot penche. La
    somme de ces angles donne l'arc total, qu'on centre ensuite sur `axe`. */
function texteEnArc(
  doc: any, mots: string, cx: number, cy: number, r: number,
  o: { axe: number; taille: number; couleur: string; ecart?: number; enBas?: boolean },
): void {
  const lettres = [...mots];
  if (lettres.length === 0) return;
  doc.setFontSize(o.taille);
  doc.setTextColor(o.couleur);
  const ecart = o.ecart ?? o.taille * 0.14;

  /* La largeur d'une lettre, vue depuis le centre, est un angle : w / r. */
  const angles = lettres.map((ch) => ((doc.getTextWidth(ch) + ecart) / r) * (180 / Math.PI));
  const total = angles.reduce((a, b) => a + b, 0);

  /* EN BAS, ON PARCOURT L'ARC À L'ENVERS et l'on retourne chaque glyphe :
     sinon la moitié basse se lit la tête en bas, ce qu'aucun tampon ne fait. */
  const sens = o.enBas ? -1 : 1;
  let a = o.axe - (sens * total) / 2;
  lettres.forEach((ch, i) => {
    a += (sens * angles[i]) / 2;
    const rad = (a * Math.PI) / 180;
    const x = cx + Math.cos(rad) * r;
    const y = cy + Math.sin(rad) * r;
    doc.text(ch, x, y, { angle: o.enBas ? -(a + 90) + 180 : -(a + 90), align: 'center' });
    a += (sens * angles[i]) / 2;
  });
}

/** LE TAMPON, posé à `x, y` (coin haut-gauche), sur `taille` millimètres.
    Rend `false` s'il n'a pas pu être dessiné, pour que l'appelant n'annonce pas
    un cachet qui n'est pas là. */
export async function tamponDeLaMaison(
  doc: any, x: number, y: number, taille: number,
  o: { nom?: string; ville?: string; encre?: string } = {},
): Promise<boolean> {
  const cuivre = (o.encre ?? INDIGO).toUpperCase() === COPPER.toUpperCase();
  const encre = cuivre ? COPPER : INDIGO;
  const mono = await chargeMono(cuivre ? 'mono-copper' : 'mono-indigo');
  const cx = x + taille / 2;
  const cy = y + taille / 2;
  const R = taille / 2;

  try {
    doc.saveGraphicsState?.();
    /* L'ENCRE D'UN TAMPON MARQUE LE PAPIER, elle ne le recouvre pas. */
    const gs = doc.GState?.({ opacity: 0.84 });
    if (gs) doc.setGState(gs);

    doc.setDrawColor(encre);
    doc.setLineWidth(taille * 0.024);
    doc.circle(cx, cy, R * 0.98, 'S');
    doc.setLineWidth(taille * 0.008);
    doc.circle(cx, cy, R * 0.84, 'S');

    /* LE VRAI MONOGRAMME, CENTRÉ. Le fichier porte un quart de vide sur chaque
       bord : on le pose donc large, sinon la couronne paraît minuscule au
       milieu d'un grand cercle. */
    if (mono) {
      const c = taille * 0.52;
      try { doc.addImage(mono, 'PNG', cx - c / 2, cy - c / 2, c, c, undefined, 'FAST'); } catch { /* image indisponible */ }
    }

    doc.setFont('helvetica', 'bold');
    texteEnArc(doc, (o.nom ?? 'MAISON MND').toUpperCase(), cx, cy, R * 0.70, {
      axe: -90, taille: taille * 0.108, couleur: encre,
    });
    if (o.ville) {
      doc.setFont('helvetica', 'normal');
      texteEnArc(doc, o.ville.toUpperCase(), cx, cy, R * 0.70, {
        axe: 90, taille: taille * 0.09, couleur: encre, enBas: true, ecart: taille * 0.03,
      });
    }

    /* DEUX LOSANGES AUX FLANCS, là où les deux arcs se rejoignent : c'est ce
       petit rien qui fait qu'un cercle se lit comme un tampon. */
    doc.setFillColor(encre);
    for (const cote of [-1, 1]) {
      const px = cx + cote * R * 0.70;
      const t = taille * 0.022;
      doc.triangle(px, cy - t, px + t, cy, px, cy + t, 'F');
      doc.triangle(px, cy - t, px - t, cy, px, cy + t, 'F');
    }

    doc.restoreGraphicsState?.();
    return true;
  } catch {
    try { doc.restoreGraphicsState?.(); } catch { /* rien */ }
    return false;
  }
}

/* ── LA DEVISE S'IMPRIME EN FON — 22 août 2026 ──────────────────────
   « S'écrit comme ça : mi nyɔ́ ɖɛkpɛ • la maison veille, au lieu de mi nyó
   dekpe. Respectez les polices fon ! » (Yéman).

   CE QUI BLOQUAIT. Les quatorze polices intégrées d'un PDF n'écrivent que le
   WinAnsi : ni ɔ, ni ɖ, ni ɛ. On translittérait donc — « mi nyó dekpe » — et
   c'était un pis-aller, pas une graphie. Pire : les DEUX polices de la Maison,
   Cormorant Garamond et Jost, ne portent pas ces lettres non plus. À l'écran
   comme sur le papier, le fon empruntait le dessin d'une police de secours
   choisie par la machine.

   CE QU'ON EMBARQUE. `public/assets/fonts/devise-fon.ttf` — EB Garamond,
   réduite aux seules lettres de la devise (21 ko). Un Garamond, comme
   Cormorant : la devise ne dépareille pas à côté du reste. Licence OFL, voir
   le LISEZ-MOI du dossier.

   L'ACCENT SE POSE À LA MAIN. « ɔ́ » n'existe pas en un seul caractère : c'est
   ɔ suivi d'un accent flottant, que les navigateurs recalent grâce aux tables
   de composition. jsPDF n'a pas de moteur de composition — il dessinerait
   l'accent centré sur le point d'arrivée du ɔ, donc à sa droite, dans le
   blanc. On l'écrit donc séparément, reculé de ce qu'il faut pour retomber sur
   le ventre de la lettre. La mesure vient de la police elle-même : le ɔ avance
   de 439/1000 d'em et son centre visuel est à 220 — l'accent recule donc de
   219 millièmes. */

const FICHIER_FON = 'devise-fon.ttf';
const POLICE_FON = 'DeviseFon';
/** ɔ avance de 439 millièmes d'em, son centre est à 220 : l'accent recule de 219. */
const RECUL_DE_L_ACCENT = 0.219;
const ACCENT = '́';

let deviseEnBase64: string | null | undefined;

/** Charge la police fon une fois pour toutes. `null` = indisponible. */
async function policeFon(): Promise<string | null> {
  /* EMBARQUÉE EN DUR (devise-fon-b64.ts), plus de fetch : jsPDF a besoin des
     octets de la police, et le chargement réseau échouait selon le serveur ou
     le chemin (le PDF sortait alors translittéré, « KLOKLO™ »). Les octets sont
     maintenant dans le bundle — la police est toujours disponible. */
  return DEVISE_FON_B64;
}

/** Embarque la police fon dans le document, UNE seule fois (le pied signe chaque
    page ; réembarquer gonflerait le fichier). Rend `true` si elle est prête —
    sinon l'appelant translittère. Partagée par `pieDeLaMaison` et `texteFon`. */
async function assureFon(doc: any): Promise<boolean> {
  if (doc.__fonPrete) return true;
  const b64 = await policeFon();
  if (!b64) return false;
  try {
    doc.addFileToVFS(FICHIER_FON, b64);
    doc.addFont(FICHIER_FON, POLICE_FON, 'normal');
    doc.__fonPrete = true;
    return true;
  } catch {
    return false;
  }
}

/* ── LE PIED DE LA MAISON ────────────────────────────────────────────
   Le nom ET la devise dans la MÊME police (DeviseFon) : le sous-ensemble
   EB Garamond porte l'alphabet latin complet, le nom « Maison MND » y compris
   (demande du 24 août — le nom en helvetica jurait à côté de la devise en
   garamond). L'ensemble est centré. Si la police fon manque (fichier absent,
   hors ligne), on retombe sur la translittération dans la police du document
   plutôt que sur des glyphes parasites : une ligne approchée vaut mieux qu'une
   suite de carrés vides. */
export async function pieDeLaMaison(
  doc: any,
  W: number,
  y: number,
  o: { taille?: number; couleur?: string; nom?: string } = {},
): Promise<void> {
  const taille = o.taille ?? 8;
  const couleur = o.couleur ?? SOFT;
  const DEVISE_COMPLETE = identiteDuPapier().devise;
  /* L'apostrophe typographique ’ (U+2019) n'est PAS dans le sous-ensemble de la
     police : « L'atelier MND » sortirait en carré. On la ramène à l'apostrophe
     droite ' (U+0027), qui, elle, y est. */
  /* UN NOM VIDE (`nom: ''`) : la devise seule, sans préfixe. Le certificat
     la porte ainsi, sous les signatures, comme à l'écran. */
  const prefixe = o.nom === '' ? '' : `${(o.nom ?? maisonNom()).replace(/[‘’]/g, "'")} · `;
  const fonPrete = await assureFon(doc);

  doc.setFontSize(taille);
  doc.setTextColor(couleur);

  if (!fonPrete) {
    doc.setFont('helvetica', 'normal');
    doc.text(prefixe + DEVISE_COMPLETE, W / 2, y, { align: 'center' });
    return;
  }

  /* Le texte brut : `normalizeSpaces` translittère tout ce qui passe par
     `doc.text`, et c'est précisément ce qu'on ne veut pas ici — ni pour la
     devise, ni pour le nom (qui vit maintenant dans la même police). */
  const brut = (doc as any).__texteBrut ?? doc.text.bind(doc);
  const sansAccent = DEVISE_COMPLETE.replace(ACCENT, '');
  const iAccent = DEVISE_COMPLETE.indexOf(ACCENT);
  const avant = DEVISE_COMPLETE.slice(0, iAccent).replace(ACCENT, '');

  doc.setFont(POLICE_FON, 'normal');
  doc.setFontSize(taille);
  const largeurNom = doc.getTextWidth(prefixe);
  const largeurDevise = doc.getTextWidth(sansAccent);
  const x0 = (W - (largeurNom + largeurDevise)) / 2;

  doc.setTextColor(couleur);
  brut(prefixe, x0, y);
  brut(sansAccent, x0 + largeurNom, y);
  if (iAccent > 0) {
    const recul = RECUL_DE_L_ACCENT * taille * 25.4 / 72;
    brut(ACCENT, x0 + largeurNom + doc.getTextWidth(avant) - recul, y);
  }
  doc.setFont('helvetica', 'normal');
}

export type PdfLine = {
  label: string; qty: number; unit: string; total: string;
  /** CE QUE LA LIGNE CONTIENT, SANS PRIX — 1er septembre 2026. Les prestations
      incluses dans un abonnement. Elles se replient sous l'intitulé, en plus
      petit : le PDF est la pièce que la cliente garde, et c'est celui-là
      qu'elle ressortira pour réclamer son cinquième resserrage. */
  detail?: string[];
  /** LA SECTION DE LA LIGNE SUR LA FACTURE — 22 décembre 2026.
      Rendez-vous, repas, produits, frais : le PDF les sépare et dit le
      sous-total de chacune avant le grand total. Absente sur les papiers qui
      ne se découpent pas (devis, relevé, donnée sans nature), qui gardent la
      seule bande « PRESTATION ». */
  groupe?: GroupeDeFacture;
  /** LE SOUS-TOTAL DE LA SECTION, porté par sa dernière ligne : le PDF le
      pose sous elle sans avoir à refaire le calcul des montants. */
  sousTotalGroupe?: string;
};

export type InvoicePdfData = {
  /** LE RELEVÉ DE COMPTE (15 août) — ni une facture ni un devis : l'état de
      ce qu'une cliente doit, rituel par rituel. Même papier, même en-tête ;
      seuls le titre et le nom du fichier changent. */
  kind: 'facture' | 'devis' | 'releve';
  /** LE TITRE DU PAPIER, quand le genre ne suffit pas à le dire (27 octobre
      2026) : « FACTURE DU FOYER » est un relevé des factures d'une journée. */
  titre?: string;
  /** Le début du nom du fichier, avec le titre (« Facture-du-foyer »). */
  nomDuFichier?: string;
  number: string;
  houseName: string;
  houseSub?: string;
  date: string;
  clientName: string;
  /** « CLIENTES » quand le papier porte plusieurs têtes (2 novembre 2026, le
      foyer) ; « CLIENTE » sinon. */
  clientLabel?: string;
  /** QUI RÈGLE, quand ce n'est pas celle qu'on a soignée — 28 août 2026.
      « Comment garder le nom des enfants sur la facture mais dire que c'est
      Merine le parent qui paye ? Sinon cela sème la confusion : le parent
      oublie si le service lui appartient » (Yéman).

      La pièce nommait la PAYEUSE et perdait la tête servie : la mère lisait
      son propre nom sur le rituel de sa fille. La facture nomme donc la tête
      SOIGNÉE, et cette ligne dit qui a réglé. Absente quand c'est la même
      personne — un « réglée par elle-même » n'apprend rien. */
  payeurName?: string;
  clientPhone?: string;
  master?: string;
  lines: PdfLine[];
  subtotal: string;
  discount?: string;
  /** LES REMISES, CHACUNE À SA LIGNE ET SOUS SON NOM (23 octobre 2026) :
      celles des lignes, la globale, puis le code (« ROSE15 · 15 % hors
      gamme, arrondi au millier »). Absentes : la seule ligne « Remise ». */
  remises?: { label: string; value: string }[];
  total: string;
  deposit?: string;
  /** Le nom de la ligne de l'acompte quand « Acompte » ne dit pas assez
      (2 novembre 2026, le foyer : « Avance reçue le 31 octobre 2026 »). */
  depositLabel?: string;
  reste?: string;
  /** Pourboire remis avec le règlement — HORS total : il appartient aux
      maîtres, pas au chiffre de la Maison. Affiché pour que la pièce dise
      tout ce qui a été remis (demande de Yéman, 11 août). */
  tip?: string;
  payment?: string;
  /** LES RÈGLEMENTS, UN PAR UN — « reporte la date du règlement sur la
      facture » (Yéman, 17 août). Le PDF n'annonçait que le moyen ; c'est la
      DATE qui prouve. Absent = on retombe sur `payment` seul, comme avant. */
  reglements?: { date: string; method: string; amount: string }[];
  status?: string;
  note?: string;
  /** DE QUOI PAYER, au bas de la pièce : le QR porte l'IDENTIFIANT MARCHAND que
      l'app MoMo reconnaît (jamais un lien web — leçon du 25 août), le code se
      compose montant compris, et le marchand se nomme. */
  /** `genre: 'tapgo'` (17 octobre 2026) : le QR ouvre la page qui compose le
      numéro Tap & Go ; il se scanne à l'appareil photo, pas dans MoMo. */
  /** `codeDit` (28 octobre 2026) : la ligne qui présente le code quand il n'est
      pas celui du QR. Le QR porte le MoMoPay de la Maison (909099), le code
      celui de Tap & Go, tout réseau, frais compris. */
  momo?: { qr: string; code?: string; marchand?: string; genre?: 'tapgo'; codeDit?: string };
  /** LA LIGNE LÉGALE au pied (10 octobre 2026) : la raison de la Maison, RCCM
      et IFU, comme la facture à l'écran. Seulement pour une pièce datée de
      la bascule ou après (`maisonRaisonDuPdfAu`) : le PDF d'une facture
      d'avant n'avait pas de ligne, il se retélécharge tel qu'il a été remis. */
  legal?: string;
};

/* ── UNE PIÈCE SE TÉLÉCHARGE, OU S'ENVOIE — 14 septembre 2026 ────────
   « Comment aussi joindre des fichiers ? » (Yéman).

   Le même document sert à deux gestes : on l'enregistre sur le poste, ou on
   le joint à une conversation WhatsApp. Le CONSTRUIRE est la partie longue
   et délicate (la police fon, le QR MoMo, le pied de la Maison) ; ce qu'on
   en fait ensuite tient en une ligne. On sépare donc les deux, plutôt que
   de recopier deux cents lignes qui divergeraient au premier changement de
   maquette — et une facture envoyée qui ne ressemblerait pas à la facture
   imprimée serait la pire des confusions au comptoir. */
async function construitLaFacture(d: InvoicePdfData): Promise<{ doc: any; filename: string }> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  normalizeSpaces(doc);
  const W = 210;
  const M = 18;
  let y = 22;

  // — Entête : le verrou de la Maison, pictogramme et nom d'un seul tenant —
  const hVerrou = estLaMaisonMND(d.houseName) ? await poseLeVerrou(doc, M, 12, 46) : null;
  let sousX = M;
  let sousY = 12 + (hVerrou ?? 0) + 4.5;
  if (hVerrou === null) {
    /* LE REPLI. Sans l'image, ou sur un papier qui ne porte pas le nom de la
       Maison, on repose le monogramme et l'on écrit le nom : un papier sort
       toujours, avec ou sans réseau. */
    const seal = await loadSeal();
    if (seal) {
      try { doc.addImage(seal, 'PNG', M, 14, 13, 13, undefined, 'FAST'); } catch { /* image indisponible */ }
    }
    sousX = seal ? M + 16 : M;
    sousY = y + 5;
    doc.setFont('times', 'normal');
    doc.setTextColor(INDIGO);
    doc.setFontSize(22);
    doc.text(d.houseName, sousX, y);
  }
  if (d.houseSub) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(SOFT);
    doc.text(d.houseSub, sousX, sousY);
  }
  // Titre document (droite)
  doc.setFont('times', 'normal');
  doc.setTextColor(COPPER);
  doc.setFontSize(15);
  doc.text(d.titre ?? (d.kind === 'devis' ? 'DEVIS' : d.kind === 'releve' ? 'RELEVÉ DE COMPTE' : 'FACTURE'), W - M, y, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(SOFT);
  doc.text(d.number, W - M, y + 5.5, { align: 'right' });
  doc.text(d.date, W - M, y + 10, { align: 'right' });

  y += 16;
  doc.setDrawColor(COPPER);
  doc.setLineWidth(0.6);
  doc.line(M, y, W - M, y);
  y += 10;

  // — Cliente —
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(SOFT);
  doc.text(d.clientLabel ?? 'CLIENTE', M, y);
  doc.setFont('times', 'normal');
  doc.setFontSize(13);
  doc.setTextColor(INK);
  doc.text(d.clientName, M, y + 6);
  const cmeta = [d.clientPhone, d.master ? `Maître · ${d.master}` : ''].filter(Boolean).join('   ·   ');
  if (cmeta) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(SOFT);
    doc.text(cmeta, M, y + 11);
  }
  y += 20;

  // — Tableau des lignes —
  const aDesGroupes = d.lines.some((l) => l.groupe);
  doc.setFillColor(INDIGO);
  doc.rect(M, y, W - 2 * M, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor('#FFFFFF');
  doc.text(aDesGroupes ? 'DÉSIGNATION' : 'PRESTATION', M + 3, y + 5.4);
  doc.text('QTÉ', W - M - 58, y + 5.4, { align: 'right' });
  doc.text('P.U.', W - M - 32, y + 5.4, { align: 'right' });
  doc.text('TOTAL', W - M - 3, y + 5.4, { align: 'right' });
  y += 8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(INK);
  /* LA PRESTATION SE REPLIE, ELLE NE SE COUPE PLUS (15 août). La ligne était
     tranchée à 60 caractères, sans le dire : un rituel de trois gestes
     n'affichait que le premier, et le prix du tout se lisait en face du geste
     le moins cher. Elle tient désormais sur TROIS lignes dans sa colonne — les
     noms de la Maison font 45 signes chacun, deux lignes n'en portaient pas
     deux — et au-delà les points de suspension AVOUENT la coupe. */
  const COL = W - M - 58 - (M + 3) - 4;
  const INTER = 4.4;
  const MAX_LIGNES = 3;
  /* LES NOMS DE LA MAISON GARDENT LEURS LETTRES FON — KLƆKLƆ™ s'imprime avec le
     Ɔ, jamais « KLOKLO™ » (règle de marque). On embarque la police fon, on
     garde les lettres couvertes au repli (`pdfSafeGardeFon`), et `texteFon`
     bascule caractère par caractère au tracé. */
  await assureFon(doc);
  let groupeCourant: GroupeDeFacture | undefined;
  for (const l of d.lines) {
    /* UNE BANDE PAR NATURE, PUIS SON SOUS-TOTAL — 22 décembre 2026. La
       facture ne mélange plus la coiffure et le repas sous « PRESTATION ».
       La bande reste claire (l'indigo est la surface de l'en-tête) et le
       sous-total se pose sur la dernière ligne de sa section. */
    if (l.groupe && l.groupe !== groupeCourant) {
      groupeCourant = l.groupe;
      y += 2.2;
      doc.setFillColor('#EFE7DA');
      doc.rect(M, y, W - 2 * M, 6, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(INDIGO);
      doc.text(LIBELLES_DES_GROUPES[l.groupe], M + 3, y + 4.1);
      y += 6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(INK);
    }
    /* La découpe voit la chaîne AVEC ses lettres fon (elles ont à peu près la
       largeur de leur translittération) ; le tracé les rend dans leur police. */
    const replie = doc.splitTextToSize(pdfSafeGardeFon(l.label), COL) as string[];
    const bouts = replie.length ? replie.slice(0, MAX_LIGNES) : [''];
    if (replie.length > MAX_LIGNES) {
      bouts[MAX_LIGNES - 1] = `${bouts[MAX_LIGNES - 1].slice(0, -1)}…`;
    }
    const base = y + 6.5;
    bouts.forEach((t, i) => texteFon(doc, t, M + 3, base + i * INTER));
    doc.text(String(l.qty), W - M - 58, base, { align: 'right' });
    doc.text(l.unit, W - M - 32, base, { align: 'right' });
    doc.text(l.total, W - M - 3, base, { align: 'right' });
    /* LE CONTENU SOUS L'INTITULÉ, en plus petit et sans prix en face : la somme
       des prestations incluses ne tombe pas sur le total d'un abonnement, et
       deux chiffres qui ne se rejoignent pas se lisent comme une erreur.
       Il ne se coupe PAS à trois lignes comme l'intitulé : c'est justement ce
       qu'on est venu écrire, et une liste tronquée vaudrait moins que rien. */
    let bas = base + (bouts.length - 1) * INTER;
    const contenu = l.detail ?? [];
    if (contenu.length > 0) {
      doc.setFontSize(8);
      doc.setTextColor(SOFT);
      for (const t of contenu) {
        for (const morceau of doc.splitTextToSize(pdfSafeGardeFon(`· ${t}`), COL - 3) as string[]) {
          bas += INTER;
          texteFon(doc, morceau, M + 6, bas);
        }
      }
      doc.setFontSize(9.5);
      doc.setTextColor(INK);
    }
    /* L'AVANCE RESTE CELLE D'AVANT quand il n'y a pas de contenu : `base` valait
       `y + 6.5` et la ligne avançait de 8, donc `bas + 1.5`. Y ajouter un
       interligne « pour respirer » décalerait TOUTES les factures de la Maison
       pour un besoin qui ne concerne que les abonnements. */
    y = bas + 1.5;
    doc.setDrawColor('#e3dacb');
    doc.setLineWidth(0.2);
    doc.line(M, y, W - M, y);
    if (l.sousTotalGroupe) {
      const libelle = l.groupe ? SOUS_TOTAL_DU_GROUPE[l.groupe] : 'Sous-total';
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(SOFT);
      doc.text(libelle, M + 3, y + 4.2);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(INK);
      doc.text(l.sousTotalGroupe, W - M - 3, y + 4.2, { align: 'right' });
      y += 6.4;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(INK);
    }
  }

  // — Totaux —
  y += 10;
  const rx = W - M;
  /* LA COLONNE DES INTITULÉS S'EST ÉLARGIE — 17 août 2026. Elle tenait sur
     70 mm, taillée pour « Sous-total » et « Total ». Depuis que les règlements
     s'y disent avec leur date (« Règlement · 12 août 2026 »), l'intitulé
     rattrapait la valeur et les deux se chevauchaient sur le papier. */
  const lx = W - M - 116;
  const row = (label: string, value: string, bold = false, color = INK) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 11 : 9.5);
    doc.setTextColor(bold ? INDIGO : SOFT);
    /* ET LE CHEVAUCHEMENT DEVIENT IMPOSSIBLE. Élargir suffisait aujourd'hui ;
       un libellé plus long demain le referait. On mesure la valeur, on donne à
       l'intitulé ce qui reste, et on le coupe s'il déborde — une ligne tronquée
       se lit, deux lignes superposées ne se lisent pas. */
    const dispo = rx - lx - doc.getTextWidth(value) - 4;
    let lab = label;
    if (doc.getTextWidth(lab) > dispo) {
      while (lab.length > 1 && doc.getTextWidth(`${lab}…`) > dispo) lab = lab.slice(0, -1);
      lab = `${lab}…`;
    }
    doc.text(lab, lx, y);
    doc.setTextColor(color);
    doc.text(value, rx, y, { align: 'right' });
    y += bold ? 8 : 6;
  };
  row(aDesGroupes ? 'Sous-total général' : 'Sous-total', d.subtotal);
  if (d.remises?.length) for (const r of d.remises) row(r.label, r.value, false, COPPER);
  else if (d.discount) row('Remise', d.discount, false, COPPER);
  row(aDesGroupes ? 'Grand total' : 'Total', d.total, true);
  if (d.deposit) row(d.depositLabel ?? 'Acompte', d.deposit, false, COPPER);
  /* LE RESTE SE VOIT — 2 novembre 2026 : « reste à solder n'est pas bien
     visible sur les factures » (Yéman). Il prend le corps du total, en cuivre. */
  if (d.reste) row('Reste à régler', d.reste, true, COPPER);
  /* Le pourboire se dit APRÈS le total — il ne s'y additionne pas : c'est un
     merci aux mains, pas une ligne de la Maison. */
  if (d.tip) row('Pourboire, merci', d.tip, false, COPPER);
  if (d.reglements && d.reglements.length > 0) {
    for (const r of d.reglements) {
      row(`Règlement · ${pdfSafe(r.date)}`, `${pdfSafe(r.method)} · ${r.amount}`);
    }
  } else if (d.payment) row('Règlement', d.payment);
  /* LA PAYEUSE APPARTIENT AU BLOC DU RÈGLEMENT — 28 août. Elle vivait sous le
     nom de la tête soignée, en tête de pièce : deux informations de nature
     différente collées l'une à l'autre. Le haut dit POUR QUI l'on a
     travaillé, le bas dit COMMENT et PAR QUI c'est réglé. */
  if (d.payeurName) row('Au compte de', pdfSafe(d.payeurName), false, COPPER);
  if (d.status) row('Statut', d.status);
  /* LE SCEAU DE LA MAISON SUR SES FACTURES — 28 octobre 2026. « Il faut
     rajouter le tampon de la Maison aussi » (Yéman) : au sélecteur, le sceau
     dentelé des contrats. Il se posait à gauche des totaux ; quatre modèles
     montrés le même jour, elle a gardé celui-là « avec le tampon à droite au
     lieu du gauche » : sous les totaux, au bord droit, au-dessus du QR.
     Une pièce trop longue s'en passe plutôt que de pousser le QR de paiement
     hors de la page. Un papier qui ne porte pas le nom de la Maison ne reçoit
     pas son sceau. */
  const yDuSceau = y - 2;
  const sceau = estLaMaisonMND(d.houseName) && yDuSceau + TAILLE_DU_SCEAU < 228 ? await chargeImageDuSite(SCEAU_DES_FACTURES) : null;
  if (sceau) {
    try { doc.addImage(sceau, 'PNG', rx - TAILLE_DU_SCEAU, yDuSceau, TAILLE_DU_SCEAU, TAILLE_DU_SCEAU, undefined, 'FAST'); } catch { /* image indisponible */ }
  }
  /* La note commence sous le sceau, jamais par-dessus. */
  if (sceau) y = Math.max(y, yDuSceau + TAILLE_DU_SCEAU + 2);

  // — Note —
  if (d.note) {
    y += 6;
    doc.setDrawColor(COPPER);
    doc.setLineWidth(0.4);
    doc.line(M, y, M + 24, y);
    y += 6;
    doc.setFont('times', 'italic');
    doc.setFontSize(10);
    doc.setTextColor(INK);
    /* Le QR de paiement occupe le coin bas-droit : la note lui laisse la place. */
    doc.text(doc.splitTextToSize(d.note, W - 2 * M - (d.momo ? 34 : 0)), M, y);
  }

  /* — LE QR DE PAIEMENT (25 août) — il encode la page payer.html au MONTANT
     EXACT du reste dû : la facture imprimée (ou montrée sur un autre écran) se
     scanne avec le téléphone qui paie, et le code à composer s'affiche, somme
     comprise. Il ne se pose que s'il reste quelque chose à régler, et que la
     page a encore la place — une facture-fleuve le sacrifie plutôt que de
     l'écraser sur les totaux. */
  /* TAP & GO (17 octobre 2026) : le QR porte la page qui compose le numéro,
     montant compris ; elle se scanne à l'appareil photo, tout réseau. La
     garde du 25 août (jamais un lien dans un QR MoMo) vaut toujours pour
     l'ancien MoMoPay, que l'application MoMo lit, elle, sans lien. */
  if (d.momo && (d.momo.genre === 'tapgo' || estIdentifiantMomo(d.momo.qr)) && y < 238) {
    try {
      const T = 30;
      const xQr = W - M - T;
      /* Une ligne de plus sous le QR quand le code n'est pas le sien : le QR remonte d'autant. */
      const yQr = d.momo.codeDit ? 243 : 246;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(SOFT);
      doc.text(d.momo.genre === 'tapgo' ? 'RÉGLER PAR MOBILE MONEY · TOUT RÉSEAU' : 'RÉGLER PAR MOBILE MONEY', xQr + T, yQr - 3, { align: 'right' });
      dessineQrPaiement(doc, d.momo.qr, xQr, yQr, T);
      /* Le montant ne tient pas dans l'identifiant marchand : il se dit ici, en
         clair, avec le code à composer pour qui ne scanne pas. */
      let yTxt = yQr + T + 3.5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(SOFT);
      if (d.momo.marchand) {
        doc.text(pdfSafe(d.momo.marchand), xQr + T, yTxt, { align: 'right' });
        yTxt += 3.2;
      }
      if (d.momo.codeDit) {
        doc.text(pdfSafe(d.momo.codeDit), xQr + T, yTxt, { align: 'right' });
        yTxt += 3.2;
      }
      if (d.momo.code) {
        /* Le code à composer, un peu plus grand (2 novembre 2026, épreuve en
           main : « agrandir légèrement l'écriture du code MoMo Pay »). */
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(INK);
        doc.text(pdfSafe(d.momo.code), xQr + T, yTxt + 0.6, { align: 'right' });
      }
    } catch { /* un QR qui échoue ne doit pas priver la cliente de sa facture */ }
  }

  // — Pied —
  /* La ligne légale, juste au-dessus de la devise (10 octobre 2026). Elle
     est centrée, à gauche du QR MoMo qui vit dans la marge de droite. La
     devise dessous commence déjà par le nom de la Maison : la ligne légale
     ne le répète pas (« RCCM … · IFU … » seul, relecture du même jour). */
  if (d.legal?.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(SOFT);
    doc.text(pdfSafe(ligneLegaleSousLeNom(d.legal, maisonNom())), W / 2, 280.5, { align: 'center' });
  }
  /* LE PIED : LE RCCM, PUIS LA DEVISE — 2 novembre 2026. La ligne « Maison MND
     · Code Marchand 909099 » (28 octobre 2026) en est retirée, épreuve en main :
     le code marchand se lit déjà sous le QR et dans le code MoMo à composer.
     La devise remonte sous le RCCM. */
  await pieDeLaMaison(doc, W, 286);

  const filename = `${d.nomDuFichier ?? (d.kind === 'devis' ? 'Devis' : d.kind === 'releve' ? 'Releve' : 'Facture')}-${d.number}.pdf`;
  return { doc, filename };
}

/** Construit et télécharge le PDF d'une facture / d'un devis. Renvoie le nom du fichier. */
export async function invoicePdf(d: InvoicePdfData): Promise<string> {
  const { doc, filename } = await construitLaFacture(d);
  doc.save(filename);
  return filename;
}

/** UNE PIÈCE PRÊTE À PARTIR — son nom, son genre, et ses octets en base64.

    C'EST LA MÊME FACTURE QUE CELLE QU'ON IMPRIME, au signe près : un seul
    constructeur, deux sorties. Rien ne touche le disque ni le coffre de la
    Maison — les octets vont de la mémoire du navigateur à la fonction
    d'envoi, qui les dépose chez Meta. Aucune adresse publique n'existe à
    aucun moment, ce qui est toute la décision du 14 septembre. */
export type PieceRendue = { nom: string; type: string; donnees: string };

export async function invoiceEnPiece(d: InvoicePdfData): Promise<PieceRendue> {
  const { doc, filename } = await construitLaFacture(d);
  return { nom: filename, type: 'application/pdf', donnees: doc.output('datauristring') };
}

export type ReceiptPdfData = {
  /** Numéro du reçu — dérivé de l'encaissement, donc reproductible. */
  number: string;
  houseName: string;
  houseSub?: string;
  date: string;
  clientName: string;
  /** Ce qui a été réglé, en clair. */
  label: string;
  /** Nature : Facture, Acompte, Formation… */
  kind: string;
  amount: string;
  method: string;
  cashbox?: string;
  /** Preuve d'origine : n° de facture, référence de transaction. */
  ref?: string;
  note?: string;
};

/** Reçu d'encaissement — la preuve que la Maison a reçu cette somme, ce jour-là.
    Format A5 paysage : un reçu n'est pas une facture, il tient sur une demi-page
    et se glisse dans un carnet. Télécharge le fichier, renvoie son nom. */
export async function receiptPdf(d: ReceiptPdfData): Promise<string> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a5', orientation: 'landscape' });
  normalizeSpaces(doc);
  const W = 210;
  const M = 16;
  let y = 20;

  /* Le reçu est un A5 couché : le verrou y tient à quarante millimètres, au-dessus
     du plancher, et laisse la moitié droite au montant. */
  const hVerrou = estLaMaisonMND(d.houseName) ? await poseLeVerrou(doc, M, 10, 40) : null;
  let sousX = M;
  let sousY = 10 + (hVerrou ?? 0) + 4;
  if (hVerrou === null) {
    const seal = await loadSeal();
    if (seal) {
      try { doc.addImage(seal, 'PNG', M, 12, 11, 11, undefined, 'FAST'); } catch { /* image indisponible */ }
    }
    sousX = seal ? M + 14 : M;
    sousY = y + 4.5;
    doc.setFont('times', 'normal');
    doc.setTextColor(INDIGO);
    doc.setFontSize(18);
    doc.text(d.houseName, sousX, y);
  }
  if (d.houseSub) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(SOFT);
    doc.text(d.houseSub, sousX, sousY);
  }
  doc.setFont('times', 'normal');
  doc.setTextColor(COPPER);
  doc.setFontSize(13);
  doc.text('REÇU', W - M, y, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(SOFT);
  doc.text(d.number, W - M, y + 5, { align: 'right' });
  doc.text(d.date, W - M, y + 9, { align: 'right' });

  y += 14;
  doc.setDrawColor(COPPER);
  doc.setLineWidth(0.5);
  doc.line(M, y, W - M, y);
  y += 9;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(SOFT);
  doc.text('REÇU DE', M, y);
  doc.setFont('times', 'normal');
  doc.setFontSize(14);
  doc.setTextColor(INK);
  doc.text(d.clientName, M, y + 6);

  /* Le montant en grand : c'est la seule chose qu'on cherche des yeux sur un reçu. */
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(SOFT);
  doc.text('LA SOMME DE', W - M, y, { align: 'right' });
  doc.setFont('times', 'normal');
  doc.setFontSize(24);
  doc.setTextColor(INDIGO);
  doc.text(d.amount, W - M, y + 9, { align: 'right' });

  y += 20;
  /* LE TAMPON PAYÉ SUR LES REÇUS — 28 octobre 2026. « Il faut rajouter le
     tampon de la Maison aussi. Sur les reçus aussi » (Yéman) ; au sélecteur,
     « PAYÉ » : le reçu prouve que l'argent est entré. Il se pose en bas à
     droite, au-dessus du pied, et les valeurs des lignes lui laissent sa place. */
  const paye = estLaMaisonMND(d.houseName) ? await chargeImageDuSite(TAMPON_PAYE.chemin) : null;
  const placeDuTampon = paye ? 42 : 0;
  /* « Objet » porte des noms de prestations : ils gardent leurs lettres fon. */
  await assureFon(doc);
  const row = (label: string, value?: string) => {
    if (!value) return;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(SOFT);
    doc.text(label, M, y);
    doc.setFontSize(9.5);
    doc.setTextColor(INK);
    /* LA VALEUR RESTE DANS LA PAGE. « Objet » porte parfois tout un rituel —
       trois prestations bout à bout — et le texte sortait par la droite, puis
       se superposait à la ligne suivante. On le replie sur deux lignes au plus,
       et la hauteur du bloc suit ce qu'il a réellement écrit. */
    const VX = M + 36;
    const bouts = doc.splitTextToSize(pdfSafeGardeFon(value), W - M - VX - placeDuTampon) as string[];
    const vues = bouts.slice(0, 2);
    if (bouts.length > 2) vues[1] = `${vues[1].slice(0, -1)}…`;
    vues.forEach((t, i) => texteFon(doc, t, VX, y + i * 4.2));
    y += 6 + (vues.length - 1) * 4.2;
  };
  row('Objet', d.label);
  row('Nature', d.kind);
  row('Moyen', d.method);
  row('Caisse', d.cashbox);
  row('Référence', d.ref);
  if (d.note) row('Note', d.note);

  /* « Légèrement monter le cachet payé » (Yéman, 28 octobre 2026) : son pied
     passe de 119 à 114 mm, il ne frôle plus le filet du bas. */
  if (paye) {
    const l = 38;
    try { doc.addImage(paye, 'PNG', W - M - l, 114 - l / TAMPON_PAYE.ratio, l, l / TAMPON_PAYE.ratio, undefined, 'FAST'); } catch { /* image indisponible */ }
  }

  doc.setDrawColor('#e3dacb');
  doc.setLineWidth(0.3);
  doc.line(M, 122, W - M, 122);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(SOFT);
  /* LA DEVISE S’IMPRIME ICI AUSSI — 22 août 2026. Ce pied disait « pas de
     devise en fon : WinAnsi n'a ni ɔ ni ɖ ni ɛ ». C'était vrai des polices
     intégrées ; ça ne l’est plus depuis qu’on embarque la nôtre. */
  doc.text('Reçu émis par Le Trône', W / 2, 124, { align: 'center' });
  await pieDeLaMaison(doc, W, 129, { taille: 7.5 });

  const filename = `Recu-${d.number}.pdf`;
  doc.save(filename);
  return filename;
}

/* ── L'AUTORISATION DE DROIT À L'IMAGE — 6 septembre 2026 ────────────
   « Où est le contrat signé par la cliente ? » (Yéman).

   UN EXEMPLAIRE LUI EST REMIS, et c'est un morceau du consentement, pas une
   politesse : un accord dont elle ne garde aucune trace est un accord qu'elle
   ne peut ni relire, ni opposer, ni retirer en connaissance de cause.

   LA SIGNATURE EST UNE IMAGE, posée telle qu'elle a été tracée. On ne la
   redessine pas, on ne la lisse pas : ce qui vaut, c'est son geste. */
/* UN SEUL FABRICANT DE CONTRATS — 6 septembre 2026. Il s'appelait
   `droitImagePdf` ; les prestataires et l'Academie ont montre qu'il n'avait
   rien de propre au droit a l'image : deux parties, des articles numerotes,
   une signature a gauche, le tampon de la Maison a droite. Trois fabricants
   auraient diverge des le deuxieme. */
export async function contratPdf(o: {
  houseName: string;
  /** La ligne sous le titre : la specialite, le nom de la formation. */
  sousTitre?: string;
  /** Ce qu'on ecrit au-dessus du trait de signature. */
  qualiteSignataire?: string;
  /** Le lieu du « Fait à… » — celui où l'on signe, donc la branche. */
  ville?: string;
  /** LA VILLE QUI SIGNE LE TAMPON — le siège, pas le fauteuil. L'atelier est à
      Suru-Léré et la Maison signe Cotonou : un tampon porte un siège. */
  villeDuSiege?: string;
  titre: string;
  entete: string[];
  articles: { n: string; titre: string; lignes: string[] }[];
  signataire: string;
  pourEnfant?: string;
  jourLisible: string;
  /** Le tracé de sa signature, en data URL PNG. */
  signature: string;
  /** LA SIGNATURE DE LA MAISON — 15 décembre 2026 : le tracé gardé de la
      direction (Secrétariat, « Ma signature »), posé sous « Pour la Maison »
      à côté du sceau. Absent, le sceau seul, comme avant. */
  signatureMaison?: { trace: string; nom: string };
  /** UNE PHOTO POSÉE AVANT LA SIGNATURE — la pièce d'identité sur la décharge
      d'un engagement (15 septembre 2026). JPEG en data URL ; `ratio` =
      largeur / hauteur, pour la poser sans la déformer. */
  piece?: { legende: string; donnees: string; ratio: number };
  pied: string;
  filename: string;
  /** « donnees » : le PDF revient en data URL au lieu d'être téléchargé, pour
      le ranger au dossier (l'avenant du personnel, 9 décembre 2026). */
  sortie?: 'telecharge' | 'donnees';
}): Promise<string> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  normalizeSpaces(doc);
  await assureFon(doc);
  const W = 210, H = 297, M = 20;
  let y = 22;

  const page = (besoin: number) => {
    if (y + besoin < H - 24) return;
    doc.addPage();
    y = 22;
  };

  /* LE VERROU EN TÊTE. Le monogramme seul ouvrait le papier et le nom se
     lisait à côté, en petites capitales ; le verrou dit les deux d'un trait.
     IL PREND SA LIGNE, ET LE TITRE PASSE DESSOUS, sur toute la largeur : posé
     à côté d'un verrou de quarante-six millimètres, un titre long n'aurait
     plus eu la place d'un monogramme de vingt-deux. */
  const hautDeLEntete = y - 10;
  const hVerrou = estLaMaisonMND(o.houseName) ? await poseLeVerrou(doc, M, hautDeLEntete, 46) : null;
  let gauche = M;
  if (hVerrou === null) {
    /* LE REPLI, EN CUIVRE. Le cuivre ponctue, l'indigo structure : la marque
       ouvre le papier, le tampon le ferme. */
    const seal = await loadSeal();
    const CM = 22;
    if (seal) {
      try { doc.addImage(seal, 'PNG', M, y - 9, CM, CM, undefined, 'FAST'); } catch { /* image indisponible */ }
    }
    gauche = seal ? M + CM + 5 : M;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(SOFT);
    doc.text(o.houseName.toUpperCase(), gauche, y);
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(COPPER);
  doc.text(pdfSafe(o.titre.toUpperCase()), W - M, y, { align: 'right' });
  y = hVerrou === null ? y + 9 : hautDeLEntete + hVerrou + 9;

  doc.setFont('times', 'normal');
  doc.setFontSize(20);
  doc.setTextColor(INDIGO);
  doc.text(pdfSafe(o.titre), gauche, y);
  y += 6;
  if (o.sousTitre?.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(COPPER);
    doc.text(pdfSafe(o.sousTitre.trim()), gauche, y);
    y += 6;
  }
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(INK);
  for (const l of o.entete) {
    for (const ligne of doc.splitTextToSize(pdfSafe(l), W - M * 2)) {
      page(6); doc.text(ligne, M, y); y += 5;
    }
  }
  y += 4;

  for (const a of o.articles) {
    page(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(INDIGO);
    doc.text(pdfSafe(`Article ${a.n} · ${a.titre}`), M, y);
    y += 5.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(INK);
    for (const l of a.lignes) {
      const creux = l.startsWith('·') ? 4 : 0;
      for (const ligne of doc.splitTextToSize(pdfSafe(l), W - M * 2 - creux)) {
        page(6); doc.text(ligne, M + creux, y); y += 4.6;
      }
    }
    y += 3.5;
  }

  /* LA PHOTO, AU-DESSUS DE LA SIGNATURE, JAMAIS COUPÉE : une pièce d'identité
     seule en haut d'une page se détacherait de la décharge qu'elle appuie.
     Encadrée d'un filet, comme une pièce jointe agrafée. */
  if (o.piece?.donnees) {
    const maxL = 120, maxH = 80;
    let l = maxL;
    let h = l / (o.piece.ratio > 0 ? o.piece.ratio : 1.58);
    if (h > maxH) { h = maxH; l = h * (o.piece.ratio > 0 ? o.piece.ratio : 1.58); }
    page(h + 12);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(INDIGO);
    doc.text(pdfSafe(o.piece.legende), M, y);
    y += 3;
    try { doc.addImage(o.piece.donnees, 'JPEG', M, y, l, h, undefined, 'FAST'); } catch { /* image illisible */ }
    doc.setDrawColor(220, 213, 195);
    doc.rect(M, y, l, h);
    y += h + 6;
  }

  /* LE BLOC DE SIGNATURE NE SE COUPE JAMAIS EN DEUX : une signature seule en
     haut d'une page se détache du texte qu'elle approuve. */
  page(52);
  y += 4;
  doc.setDrawColor(220, 213, 195);
  doc.line(M, y, W - M, y);
  y += 8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(SOFT);
  doc.text(pdfSafe(`Fait ${o.ville ? `à ${o.ville}, ` : ''}le ${o.jourLisible}`), M, y);
  y += 7;
  doc.setTextColor(INK);
  doc.text(pdfSafe(o.pourEnfant
    ? `${o.signataire}, parent ou représentant légal de ${o.pourEnfant}`
    : o.signataire), M, y);
  y += 4;
  doc.setFontSize(8);
  doc.setTextColor(SOFT);
  doc.text(pdfSafe(o.qualiteSignataire ?? 'Lu et approuvé, signature :'), M, y);
  try { doc.addImage(o.signature, 'PNG', M, y + 2, 62, 22, undefined, 'FAST'); } catch { /* signature illisible */ }

  /* ══ LE TAMPON DE LA MAISON, À DROITE DE LA SIENNE ═══════════════
     Les deux marques se font face : elle signe à gauche, la Maison appose à
     droite. Un tampon posé ailleurs sur la page ne dirait pas qu'il approuve
     CE document-là.

     IL N'AUTHENTIFIE RIEN À LUI SEUL : ce qui vaut, c'est la signature de la
     cliente. Le tampon dit d'où vient le papier. */
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(SOFT);
  doc.text('Pour la Maison :', W - M - 40, y, { align: 'center' });
  /* LE SCEAU DENTELÉ SUR LES CONTRATS — 13 octobre 2026. « Change le tampon
     du droit d'image. Je veux un autre » (Yéman), puis, au sélecteur : le
     sceau dentelé (n° 2 des tampons de la Maison), sur tous les contrats
     que ce papier fabrique (droit à l'image, contrats, décharges). Le même
     PNG que le secrétariat. S'il ne se charge pas, le tampon dessiné : un
     contrat ne sort jamais sans la marque de la Maison. */
  const sceau = await chargeImageDuSite(SCEAU_DES_CONTRATS);
  if (sceau) poseTransparente(doc, sceau, W - M - 40 - 17, y + 2, 34, 34, 0.92);
  else await tamponDeLaMaison(doc, W - M - 40 - 17, y + 2, 34, {
    nom: o.houseName, ville: o.villeDuSiege ?? o.ville,
  });
  /* La signature de la direction, à gauche du sceau, son nom dessous. */
  if (o.signatureMaison?.trace) {
    try { doc.addImage(o.signatureMaison.trace, 'PNG', W - M - 40 - 17 - 66, y + 2, 62, 22, undefined, 'FAST'); } catch { /* signature illisible */ }
    doc.setFontSize(8);
    doc.setTextColor(INK);
    doc.text(pdfSafe(o.signatureMaison.nom), W - M - 40 - 17 - 66 + 31, y + 28, { align: 'center' });
  }
  y += 30;

  await pieDeLaMaison(doc, W, H - 14, { nom: o.houseName });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(SOFT);
  doc.text(pdfSafe(o.pied), W / 2, H - 9, { align: 'center' });

  if (o.sortie === 'donnees') return doc.output('datauristring');
  doc.save(o.filename);
  return o.filename;
}

/* ══ LA FACTURE DU PRESTATAIRE — 13 septembre 2026 ═══════════════════
   « Ce document doit porter leurs noms, prénoms, tel, mail et IFU, les lignes
   de prestation avec un montant total et leur signature » (Yéman).

   ELLE EST ÉMISE PAR LA PRESTATAIRE, à l'attention de la Maison : son nom
   ouvre le papier, sa signature le ferme. Le tampon de la Maison, à droite,
   ne dit qu'une chose : acceptée. Une ligne par semaine du mardi au samedi,
   le total en chiffres et en lettres, le détail des prestations en annexe. */
export async function facturePrestatairePdf(o: {
  houseName: string;
  /** Le lieu du « Fait à… ». */
  ville?: string;
  /** La ville du tampon : le siège. */
  villeDuSiege?: string;
  numero: string;
  emiseLe: string;
  periode: string;
  sousTitre: string;
  prestataire: { nom: string; ifu: string; telephone: string; email: string };
  destinataire: string[];
  semaines: { libelle: string; nombre: number; montant: string }[];
  /** Au forfait : pas de colonne des prestations, rien ne s'y compte. */
  auForfait?: boolean;
  forfait?: { libelle: string; montant: string };
  total: string;
  totalEnLettres?: string;
  signature: { trace: string; jourLisible: string };
  /** « Acceptée par la direction le… » ; absent, le tampon ne se pose pas. */
  acceptee?: string;
  annexe: { titre: string; lignes: { jour: string; libelle: string; montant: string; aEcrire?: boolean }[] }[];
  filename: string;
}): Promise<string> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  normalizeSpaces(doc);
  await assureFon(doc);
  const W = 210, H = 297, M = 20;
  let y = 24;
  const page = (besoin: number) => {
    if (y + besoin < H - 24) return;
    doc.addPage();
    y = 24;
  };
  const filet = () => { doc.setDrawColor(220, 213, 195); doc.setLineWidth(0.3); };

  /* LE VERROU PREND LA PREMIÈRE LIGNE, le mot FACTURE passe dessous. */
  const hautDeLEntete = y - 10;
  const hVerrou = estLaMaisonMND(o.houseName) ? await poseLeVerrou(doc, M, hautDeLEntete, 46) : null;
  let gauche = M;
  if (hVerrou === null) {
    const seal = await loadSeal();
    const CM = 16;
    if (seal) {
      try { doc.addImage(seal, 'PNG', M, y - 9, CM, CM, undefined, 'FAST'); } catch { /* image indisponible */ }
    }
    gauche = seal ? M + CM + 5 : M;
  } else {
    y = hautDeLEntete + hVerrou + 11;
  }
  doc.setFont('times', 'normal');
  doc.setFontSize(26);
  doc.setTextColor(INDIGO);
  doc.text('FACTURE', gauche, y + 1);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(COPPER);
  doc.text(pdfSafe(o.sousTitre), gauche, y + 7);

  doc.setTextColor(INK);
  doc.text(pdfSafe(`N° ${o.numero}`), W - M, y - 4, { align: 'right' });
  doc.setTextColor(SOFT);
  doc.text(pdfSafe(`Émise le ${o.emiseLe}`), W - M, y + 1, { align: 'right' });
  doc.text(pdfSafe(`Période ${o.periode}`), W - M, y + 6, { align: 'right' });
  y += 13;
  doc.setDrawColor(COPPER);
  doc.setLineWidth(0.6);
  doc.line(M, y, W - M, y);
  y += 9;

  /* LES DEUX PARTIES, CÔTE À CÔTE. */
  const col2 = W / 2 + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(COPPER);
  doc.text('LA PRESTATAIRE', M, y);
  doc.text('À L’ATTENTION DE', col2, y);
  y += 5.5;
  let yg = y;
  doc.setFontSize(10.5);
  doc.setTextColor(INK);
  doc.text(pdfSafe(o.prestataire.nom), M, yg);
  yg += 5.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  for (const l of [`IFU ${o.prestataire.ifu}`, o.prestataire.telephone, o.prestataire.email].filter((x) => x.trim())) {
    doc.text(pdfSafe(l), M, yg);
    yg += 5;
  }
  let yd = y;
  o.destinataire.forEach((l, i) => {
    doc.setFont('helvetica', i === 0 ? 'bold' : 'normal');
    doc.setFontSize(i === 0 ? 10.5 : 9.5);
    doc.text(pdfSafe(l), col2, yd);
    yd += i === 0 ? 5.5 : 5;
  });
  y = Math.max(yg, yd) + 6;

  /* UNE LIGNE PAR SEMAINE. */
  const colNb = W - M - 44;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(COPPER);
  doc.text('SEMAINE', M, y);
  if (!o.auForfait) doc.text('PRESTATIONS', colNb, y, { align: 'right' });
  doc.text('MONTANT', W - M, y, { align: 'right' });
  y += 2.5;
  filet();
  doc.line(M, y, W - M, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const ligne = (libelle: string, nombre: string, montant: string) => {
    page(9);
    doc.setTextColor(INK);
    doc.text(pdfSafe(libelle), M, y);
    if (nombre) doc.text(nombre, colNb, y, { align: 'right' });
    doc.text(pdfSafe(montant), W - M, y, { align: 'right' });
    y += 3;
    filet();
    doc.line(M, y, W - M, y);
    y += 6;
  };
  for (const s of o.semaines) ligne(s.libelle, o.auForfait ? '' : String(s.nombre), s.montant);
  if (o.forfait) ligne(o.forfait.libelle, '', o.forfait.montant);

  page(26);
  y += 2;
  doc.setDrawColor(INDIGO);
  doc.setLineWidth(0.5);
  doc.line(W / 2, y - 4, W - M, y - 4);
  y += 3;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(SOFT);
  doc.text('TOTAL', W / 2, y);
  doc.setFont('times', 'normal');
  doc.setFontSize(20);
  doc.setTextColor(INDIGO);
  doc.text(pdfSafe(o.total), W - M, y + 1.5, { align: 'right' });
  y += 8;
  if (o.totalEnLettres) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(SOFT);
    for (const l of doc.splitTextToSize(pdfSafe(o.totalEnLettres), W - M * 2) as string[]) {
      doc.text(l, W - M, y, { align: 'right' });
      y += 4.6;
    }
  }

  /* LE BLOC DE SIGNATURE NE SE COUPE JAMAIS EN DEUX. */
  page(58);
  y += 6;
  filet();
  doc.line(M, y, W - M, y);
  y += 8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(SOFT);
  doc.text(pdfSafe(`Fait ${o.ville ? `à ${o.ville}, ` : ''}le ${o.signature.jourLisible}`), M, y);
  y += 7;
  doc.setTextColor(INK);
  doc.text(pdfSafe(o.prestataire.nom), M, y);
  y += 4;
  doc.setFontSize(8);
  doc.setTextColor(SOFT);
  doc.text('Signature de la prestataire :', M, y);
  if (o.signature.trace) {
    try { doc.addImage(o.signature.trace, 'PNG', M, y + 2, 62, 22, undefined, 'FAST'); } catch { /* signature illisible */ }
  }
  if (o.acceptee) {
    doc.text('Pour la Maison :', W - M - 40, y, { align: 'center' });
    await tamponDeLaMaison(doc, W - M - 40 - 17, y + 2, 34, { nom: o.houseName, ville: o.villeDuSiege ?? o.ville });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(VERT);
    doc.text(pdfSafe(o.acceptee), W - M - 40, y + 41, { align: 'center' });
  } else {
    doc.text('En attente de l’acceptation de la Maison.', W - M - 40, y, { align: 'center' });
  }
  y += 48;

  /* L'ANNEXE : ce que chaque semaine contient, jour par jour. */
  if (o.annexe.length) {
    page(22);
    filet();
    doc.line(M, y, W - M, y);
    y += 7;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(COPPER);
    doc.text('ANNEXE · LE DÉTAIL DES PRESTATIONS', M, y);
    y += 6;
    for (const sem of o.annexe) {
      page(12);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(INDIGO);
      doc.text(pdfSafe(sem.titre), M, y);
      y += 4.8;
      for (const l of sem.lignes) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        const morceaux = doc.splitTextToSize(pdfSafeGardeFon(l.libelle), W - M * 2 - 16 - 32) as string[];
        page(morceaux.length * 4.2 + 1);
        doc.setTextColor(SOFT);
        doc.text(pdfSafe(l.jour), M, y);
        doc.setTextColor(INK);
        let yl = y;
        for (const mo of morceaux) {
          texteFon(doc, mo, M + 16, yl);
          yl += 4.2;
        }
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(l.aEcrire ? COPPER : INK);
        doc.text(pdfSafe(l.montant), W - M, y, { align: 'right' });
        y = yl + 0.6;
      }
      y += 3;
    }
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    await pieDeLaMaison(doc, W, H - 12, { nom: o.houseName });
  }
  doc.save(o.filename);
  return o.filename;
}

export type SummarySection = {
  heading: string;
  rows: { label: string; value?: string; strong?: boolean; sub?: boolean }[];
};

/** PDF générique — résumé de consultation, récapitulatif d'un foyer, etc.
    Télécharge le fichier. */
export async function summaryPdf(o: {
  eyebrow?: string;
  title: string;
  houseName: string;
  /** AUX COULEURS DE L'ACADÉMIE MND (7 octobre 2026) : son verrou en tête,
      sa signature au pied, son sceau dentelé ; rien de la Maison. */
  academie?: boolean;
  meta?: string[];
  sections: SummarySection[];
  /** LE MONTANT QUI CONCLUT — 4 septembre 2026.

      « Je veux un PDF qui résume leurs 3 RDV avant que j'envoie le lien de
      paiement » (Yéman). Un papier qu'on remet à quelqu'un avant de lui
      demander de l'argent doit dire CE QU'ON DEMANDE, une fois, en grand. La
      somme perdue au milieu des lignes se recompte de tête, et on ne recompte
      pas de tête devant une mère de trois filles. */
  total?: { label: string; value: string };
  /** ══ CE QUI SE SIGNE — 6 septembre 2026 ═════════════════════════
      Un résumé ne se signe pas ; un entretien, si. Une évaluation que
      personne n'a signée ne s'oppose à rien : elle se relit l'année suivante
      comme un avis, et la personne peut dire qu'on ne lui a jamais montré.

      LE TAMPON VIENT AVEC, à droite de la sienne — les deux marques se font
      face, comme sur un contrat. */
  signature?: {
    trace: string;
    nom: string;
    qualite?: string;
    jourLisible: string;
    /** Le lieu du « Fait à… ». */
    ville?: string;
    /** La ville du tampon : le siège, pas le fauteuil. */
    villeDuSiege?: string;
  };
  footer?: string;
  filename: string;
  /** LE MÊME PAPIER, EN OCTETS — 3 décembre 2026 (le dossier comptable,
      audit B14) : au lieu de télécharger, le résumé est rendu à qui le range
      dans un paquet. */
  recoit?: (octets: Uint8Array) => void;
}): Promise<string> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  normalizeSpaces(doc);
  /* LA POLICE FON D'ABORD. Le pied l'embarque en fin de course : d'ici là,
     `texteFon` retombait sur la translittération et « KLƆKLƆ™ » sortait
     « KLOKLO™ » sur un papier qui porte le nom des gestes de la Maison. */
  await assureFon(doc);
  const W = 210;
  const M = 18;
  let y = 20;

  // Sceau MND centré + signature de la Maison ; le verrou de l'Académie pour elle
  const verrouAcademie = o.academie ? await chargeImageDuSite(VERROU_ACADEMIE.chemin) : null;
  const seal = o.academie ? null : await loadSeal();
  if (verrouAcademie) {
    const l = 46;
    try { doc.addImage(verrouAcademie, 'PNG', W / 2 - l / 2, y, l, l / VERROU_ACADEMIE.ratio, undefined, 'FAST'); } catch { /* image indisponible */ }
    y += l / VERROU_ACADEMIE.ratio + 9;
  }
  if (seal) {
    const s = 20;
    try { doc.addImage(seal, 'PNG', W / 2 - s / 2, y, s, s, undefined, 'FAST'); } catch { /* image indisponible */ }
    y += s + 3;
    doc.setFont('times', 'normal');
    doc.setFontSize(13);
    doc.setTextColor(COPPER);
    doc.text('MND', W / 2, y, { align: 'center' });
    y += 8;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(SOFT);
  doc.text(o.houseName.toUpperCase(), M, y);
  if (o.eyebrow) {
    doc.setTextColor(COPPER);
    doc.text(o.eyebrow.toUpperCase(), W - M, y, { align: 'right' });
  }
  y += 8;
  doc.setFont('times', 'normal');
  doc.setFontSize(22);
  doc.setTextColor(INDIGO);
  doc.text(o.title, M, y);
  y += 4;
  if (o.meta?.length) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(SOFT);
    for (const m of o.meta) { y += 5.5; doc.text(m, M, y); }
  }
  y += 6;
  doc.setDrawColor(COPPER);
  doc.setLineWidth(0.6);
  doc.line(M, y, W - M, y);
  y += 10;

  for (const sec of o.sections) {
    if (y > 265) { doc.addPage(); y = 24; }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(COPPER);
    doc.text(sec.heading.toUpperCase(), M, y);
    y += 6;
    doc.setTextColor(INK);
    for (const r of sec.rows) {
      if (y > 275) { doc.addPage(); y = 24; }
      /* `sub` : ce que contient la ligne du dessus — plus petit, en retrait et
         en gris, comme le contenu d'un forfait sur une facture. */
      doc.setFont('helvetica', r.strong ? 'bold' : 'normal');
      doc.setFontSize(r.sub ? 8 : 10);
      doc.setTextColor(r.sub ? SOFT : INK);
      const gauche = M + (r.sub ? 6 : 0);
      const texte = pdfSafeGardeFon(r.label);
      const wrapped = doc.splitTextToSize(texte, W - M - gauche - (r.value ? 34 : 0)) as string[];
      let ligne = y;
      for (const morceau of wrapped) {
        texteFon(doc, morceau, gauche, ligne);
        ligne += r.sub ? 4 : 5;
      }
      if (r.value) {
        doc.setTextColor(r.strong ? INK : SOFT);
        doc.text(r.value, W - M, y, { align: 'right' });
      }
      y += wrapped.length * (r.sub ? 4 : 5) + (r.sub ? 0 : 2);
    }
    y += 5;
  }

  /* LE MONTANT QUI CONCLUT — voir l'en-tête. Il se pose sous un filet de
     cuivre, comme le total d'une facture : c'est le même geste, et la cliente
     ne doit pas avoir à apprendre deux papiers. */
  if (o.total) {
    if (y > 250) { doc.addPage(); y = 24; }
    y += 2;
    doc.setDrawColor(COPPER);
    doc.setLineWidth(0.6);
    doc.line(M, y, W - M, y);
    y += 9;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(SOFT);
    doc.text(o.total.label.toUpperCase(), M, y);
    doc.setFont('times', 'normal');
    doc.setFontSize(20);
    doc.setTextColor(INDIGO);
    doc.text(o.total.value, W - M, y + 1.5, { align: 'right' });
    y += 12;
  }

  /* LE BLOC DE SIGNATURE NE SE COUPE JAMAIS EN DEUX : une signature seule en
     haut d'une page se détache de ce qu'elle approuve. */
  if (o.signature) {
    if (y > 218) { doc.addPage(); y = 24; }
    y += 4;
    doc.setDrawColor(220, 213, 195);
    doc.setLineWidth(0.4);
    doc.line(M, y, W - M, y);
    y += 8;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(SOFT);
    doc.text(`Fait ${o.signature.ville ? `à ${o.signature.ville}, ` : ''}le ${o.signature.jourLisible}`, M, y);
    y += 7;
    doc.setTextColor(INK);
    doc.text(o.signature.nom, M, y);
    y += 4;
    doc.setFontSize(8);
    doc.setTextColor(SOFT);
    doc.text(o.signature.qualite ?? 'Lu et approuvé, signature :', M, y);
    try { doc.addImage(o.signature.trace, 'PNG', M, y + 2, 62, 22, undefined, 'FAST'); } catch { /* signature illisible */ }
    doc.text('Pour la Maison :', W - M - 40, y, { align: 'center' });
    const sceauAcademie = o.academie ? await chargeImageDuSite(SCEAU_ACADEMIE) : null;
    if (sceauAcademie) poseTransparente(doc, sceauAcademie, W - M - 40 - 17, y + 2, 34, 34, 0.92);
    else await tamponDeLaMaison(doc, W - M - 40 - 17, y + 2, 34, {
      nom: o.houseName, ville: o.signature.villeDuSiege ?? o.signature.ville,
    });
  }

  if (o.footer) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(SOFT);
    doc.text(o.footer, W / 2, 280, { align: 'center' });
  }
  if (o.academie) {
    doc.setFont('times', 'italic');
    doc.setFontSize(11);
    doc.setTextColor(VERT_SAVOIR);
    doc.text(SIGNATURE_ACADEMIE_PDF, W / 2, 287, { align: 'center' });
  } else {
    await pieDeLaMaison(doc, W, 286);
  }
  if (o.recoit) { o.recoit(new Uint8Array(doc.output('arraybuffer'))); return o.filename; }
  doc.save(o.filename);
  return o.filename;
}

/* ---------- Bulletin de paie (mise en page soignée + signature & tampon) ---------- */

export type PayslipRow = { label: string; value: string; strong?: boolean; sub?: boolean };
export type PayslipData = {
  houseName: string;
  houseSub?: string;
  employeeName: string;
  role?: string;
  period: string;
  rows: PayslipRow[];
  net: string;
  paid?: { line: string; by: string };
  gerantName?: string;
  filename: string;
  /** Libellés surchargeables — pour réutiliser sur un reçu prestataire. */
  docLabel?: string; // défaut « BULLETIN DE PAIE »
  partyLabel?: string; // défaut « MAÎTRE »
  netLabel?: string; // défaut « NET À VERSER »
};

/** Bulletin de paie MND — en-tête au sceau, encadré NET, zone signature Gérant +
    tampon de la Maison + mention PAYÉ. Toutes les valeurs doivent être en ASCII
    (espaces simples) : le PDF n'affiche pas les espaces fins Unicode. */
export async function payslipPdf(d: PayslipData): Promise<string> {
  const { doc, filename } = await construitLeBulletin(d);
  doc.save(filename);
  return filename;
}

/** LE BULLETIN EN PIÈCE, PRÊT À PARTIR SUR WHATSAPP — 15 septembre 2026.
    Le même constructeur que celui qu'on télécharge, au signe près : rien ne
    touche le disque ni le coffre, les octets vont de la mémoire à la
    fonction d'envoi. Même décision que `invoiceEnPiece`. */
export async function bulletinEnPiece(d: PayslipData): Promise<PieceRendue> {
  const { doc, filename } = await construitLeBulletin(d);
  return { nom: filename, type: 'application/pdf', donnees: doc.output('datauristring') };
}

async function construitLeBulletin(d: PayslipData): Promise<{ doc: any; filename: string }> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  normalizeSpaces(doc);
  const W = 210;
  const M = 18;
  let y = 22;

  // — En-tête : le verrou de la Maison —
  const hVerrou = estLaMaisonMND(d.houseName) ? await poseLeVerrou(doc, M, 12, 46) : null;
  let sousX = M;
  let sousY = 12 + (hVerrou ?? 0) + 4.5;
  if (hVerrou === null) {
    const seal = await loadSeal();
    if (seal) { try { doc.addImage(seal, 'PNG', M, 14, 13, 13, undefined, 'FAST'); } catch { /* indisponible */ } }
    sousX = seal ? M + 16 : M;
    sousY = y + 5;
    doc.setFont('times', 'normal'); doc.setTextColor(INDIGO); doc.setFontSize(20);
    doc.text(d.houseName, sousX, y);
  }
  if (d.houseSub) { doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(SOFT); doc.text(d.houseSub, sousX, sousY); }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(COPPER);
  doc.text(d.docLabel ?? 'BULLETIN DE PAIE', W - M, y - 1, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(SOFT);
  doc.text(d.period, W - M, y + 4.5, { align: 'right' });
  y += 12;
  doc.setDrawColor(COPPER); doc.setLineWidth(0.6); doc.line(M, y, W - M, y);
  y += 11;

  // — Salarié —
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(SOFT); doc.text(d.partyLabel ?? 'MAÎTRE', M, y);
  doc.setFont('times', 'normal'); doc.setFontSize(17); doc.setTextColor(INK); doc.text(d.employeeName, M, y + 8);
  if (d.role) { doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(SOFT); doc.text(d.role, M, y + 13.5); }
  y += 22;

  // — Rémunération —
  doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(COPPER); doc.text('RÉMUNÉRATION', M, y); y += 8;
  for (const r of d.rows) {
    doc.setFont('helvetica', r.strong ? 'bold' : 'normal');
    doc.setFontSize(r.sub ? 9.5 : 10.5);
    doc.setTextColor(r.sub ? SOFT : INK);
    doc.text(r.label, M + (r.sub ? 4 : 0), y);
    doc.setTextColor(r.strong ? INDIGO : SOFT);
    doc.text(r.value, W - M, y, { align: 'right' });
    doc.setDrawColor(232); doc.setLineWidth(0.1); doc.line(M, y + 2.4, W - M, y + 2.4);
    y += r.sub ? 6 : 7.5;
  }
  y += 4;

  // — Encadré NET À VERSER —
  doc.setFillColor(INDIGO); doc.roundedRect(M, y, W - 2 * M, 17, 2, 2, 'F');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor('#C9A98A'); doc.text(d.netLabel ?? 'NET À VERSER', M + 7, y + 10.5);
  doc.setFont('times', 'normal'); doc.setFontSize(19); doc.setTextColor('#FFFFFF'); doc.text(d.net, W - M - 7, y + 11.5, { align: 'right' });
  y += 26;

  // — Règlement —
  doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(COPPER); doc.text('RÈGLEMENT', M, y); y += 6.5;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(INK);
  doc.text(d.paid ? d.paid.line : 'En attente de règlement, non confirmé à ce jour.', M, y); y += 5.5;
  if (d.paid) { doc.setTextColor(SOFT); doc.setFontSize(9); doc.text(d.paid.by, M, y); }

  // — Zone de signatures (bas de page) —
  const zY = 238;
  doc.setDrawColor(210); doc.setLineWidth(0.2); doc.line(M, zY - 8, W - M, zY - 8);

  // Le Gérant (gauche)
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(SOFT); doc.text('LE GÉRANT', M, zY);
  doc.setDrawColor(170); doc.setLineWidth(0.35); doc.line(M, zY + 22, M + 62, zY + 22);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(SOFT);
  doc.text(`Signature${d.gerantName ? ` · ${d.gerantName}` : ''}`, M, zY + 27);

  // Tampon de la Maison (droite) — emplacement réservé (double cercle cuivre)
  const cx = W - M - 22; const cy = zY + 13; const R = 17;
  doc.setDrawColor(COPPER); doc.setLineWidth(0.6); doc.circle(cx, cy, R, 'S'); doc.setLineWidth(0.3); doc.circle(cx, cy, R - 2.6, 'S');
  doc.setFont('times', 'normal'); doc.setFontSize(12); doc.setTextColor(COPPER); doc.text('MND', cx, cy + 0.5, { align: 'center' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(5.5); doc.text('MAISON MND', cx, cy + 5, { align: 'center' });
  doc.setFontSize(7.5); doc.setTextColor(SOFT); doc.text('Tampon de la Maison', cx, zY, { align: 'center' });

  // Mention PAYÉ (centre) — cadre cuivre si réglé, sinon EN ATTENTE grisé
  const px = W / 2 - 20; const py = zY + 4;
  if (d.paid) {
    doc.setDrawColor(COPPER); doc.setLineWidth(0.9); doc.roundedRect(px, py, 40, 15, 2, 2, 'S');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.setTextColor(COPPER); doc.text('PAYÉ', px + 20, py + 10, { align: 'center' });
  } else {
    doc.setDrawColor(200); doc.setLineWidth(0.5); doc.roundedRect(px, py, 40, 15, 2, 2, 'S');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(SOFT); doc.text('EN ATTENTE', px + 20, py + 9.5, { align: 'center' });
  }

  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(SOFT);
  doc.text('Document généré par Le Trône', W / 2, 283, { align: 'center' });
  await pieDeLaMaison(doc, W, 288, { taille: 7.5 });
  return { doc, filename: d.filename };
}

/* ---------- Le livre de caisse (rapport de caisse) ---------- */

/* LA FEUILLE DOIT DIRE LA MÊME CHOSE QUE L'ÉCRAN — 22 août 2026, à la demande
   de Yéman. Elle ne recalcule RIEN : les lignes, les soldes et les totaux lui
   arrivent déjà faits, de la source même que lit le relevé du tiroir. Un
   rapport qui referait les additions de son côté finirait par contredire
   l'écran — et c'est alors le papier qu'on croit.

   LE SOLDE D'OUVERTURE EST LA PREMIÈRE LIGNE. Un livre qui part de zéro dit un
   solde faux jusqu'à la dernière ligne quand la caisse contenait déjà quelque
   chose. */
export type CashMove = {
  date: string;
  label: string;
  detail?: string;
  inn?: string;
  out?: string;
  balance: string;
};
export type CashLedger = {
  name: string;
  sub?: string;
  openLabel: string;
  opening: string;
  closeLabel: string;
  closing: string;
  totalIn: string;
  totalOut: string;
  moves: CashMove[];
};
export type CashGroup = { heading?: string; ledgers: CashLedger[] };

export async function cashbookPdf(o: {
  houseName: string;
  eyebrow: string;
  title: string;
  meta: string[];
  resume?: { label: string; value: string; tone?: 'in' | 'out' }[];
  groups: CashGroup[];
  aside?: { heading: string; note: string; groups: CashGroup[] };
  refus?: string[];
  filename: string;
}): Promise<string> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  normalizeSpaces(doc);
  const W = 210;
  const M = 16;
  /* Six colonnes sur 178 mm. Les trois montants se lisent alignés à droite :
     un chiffre se compare par sa dernière décimale, jamais par sa première. */
  const xDate = M;
  const xLabel = M + 18;
  const xDetail = M + 68;
  const rIn = 132;
  const rOut = 162;
  const rSolde = W - M;
  let y = 18;

  const saut = (limite = 262) => {
    if (y <= limite) return;
    doc.addPage();
    y = 20;
  };

  const enTete = () => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(SOFT);
    doc.text('DATE', xDate, y);
    doc.text('LIBELLÉ', xLabel, y);
    doc.text('DÉTAIL', xDetail, y);
    doc.text('ENTRÉE', rIn, y, { align: 'right' });
    doc.text('SORTIE', rOut, y, { align: 'right' });
    doc.text('SOLDE', rSolde, y, { align: 'right' });
    y += 2;
    doc.setDrawColor(COPPER);
    doc.setLineWidth(0.3);
    doc.line(M, y, W - M, y);
    y += 4.5;
  };

  /* Une ligne du livre. Le libellé et le détail se replient ; la hauteur suit
     le plus long des deux, sinon deux lignes se chevaucheraient. */
  const ligne = (m: CashMove, ton?: 'ouverture' | 'cloture') => {
    const lab = doc.splitTextToSize(m.label, xDetail - xLabel - 3) as string[];
    const det = m.detail ? (doc.splitTextToSize(m.detail, rIn - 22 - xDetail) as string[]) : [];
    const hauteur = Math.max(lab.length, det.length, 1) * 3.6 + 2.4;
    if (y + hauteur > 272) { doc.addPage(); y = 20; enTete(); }
    if (ton === 'cloture') {
      doc.setDrawColor(COPPER);
      doc.setLineWidth(0.3);
      doc.line(M, y - 3, W - M, y - 3);
    } else {
      doc.setDrawColor('#EFE9DC');
      doc.setLineWidth(0.2);
      doc.line(M, y - 3, W - M, y - 3);
    }
    doc.setFont('helvetica', ton ? 'bold' : 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(ton ? INDIGO : SOFT);
    doc.text(m.date, xDate, y);
    doc.setTextColor(ton ? INDIGO : INK);
    doc.text(lab, xLabel, y);
    if (det.length) {
      doc.setTextColor(SOFT);
      doc.setFontSize(6.8);
      doc.text(det, xDetail, y);
      doc.setFontSize(7.6);
    }
    doc.setFont('helvetica', ton ? 'bold' : 'normal');
    if (m.inn) { doc.setTextColor(VERT); doc.text(m.inn, rIn, y, { align: 'right' }); }
    if (m.out) { doc.setTextColor(BRIQUE); doc.text(m.out, rOut, y, { align: 'right' }); }
    doc.setTextColor(INDIGO);
    doc.text(m.balance, rSolde, y, { align: 'right' });
    y += hauteur;
  };

  const livre = (l: CashLedger) => {
    saut(244);
    y += 6;
    doc.setFont('times', 'normal');
    doc.setFontSize(14);
    doc.setTextColor(INDIGO);
    doc.text(l.name, M, y);
    doc.text(l.closing, rSolde, y, { align: 'right' });
    /* LE COMPTE PASSE SOUS LE NOM — 22 août 2026. Il se posait à sa droite,
       calé sur une largeur mesurée : « Caisse Principale11 mouvements » se
       lisait en un seul mot sur la feuille. Une ligne dessous ne chevauche
       rien, quelle que soit la longueur du nom. */
    if (l.sub) {
      y += 3.6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(SOFT);
      doc.text(l.sub, M, y);
    }
    y += 5.5;
    /* UNE CAISSE SANS MOUVEMENT LE DIT EN UNE LIGNE. Deux lignes de solde
       identiques encadrant le vide se lisaient comme un tableau cassé. */
    if (l.moves.length === 0) {
      doc.setDrawColor(COPPER);
      doc.setLineWidth(0.25);
      doc.line(M, y - 3, W - M, y - 3);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(SOFT);
      doc.text(l.openLabel + ' · aucun mouvement sur la période', M, y);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(INDIGO);
      doc.text(l.closing, rSolde, y, { align: 'right' });
      y += 7;
      return;
    }
    enTete();
    ligne({ date: '', label: l.openLabel, balance: l.opening }, 'ouverture');
    for (const m of l.moves) ligne(m);
    ligne({ date: '', label: l.closeLabel, inn: l.totalIn, out: l.totalOut, balance: l.closing }, 'cloture');
    y += 5;
  };

  const groupe = (g: CashGroup) => {
    if (g.heading) {
      saut(248);
      y += 6;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(COPPER);
      doc.text(g.heading.toUpperCase(), M, y);
      y += 1.6;
      doc.setDrawColor(COPPER);
      doc.setLineWidth(0.25);
      doc.line(M, y, W - M, y);
      y += 2;
    }
    for (const l of g.ledgers) livre(l);
  };

  const seal = await loadSeal();
  if (seal) {
    const s = 16;
    try { doc.addImage(seal, 'PNG', W / 2 - s / 2, y, s, s, undefined, 'FAST'); } catch { /* image indisponible */ }
    y += s + 2.5;
    doc.setFont('times', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(COPPER);
    doc.text('MND', W / 2, y, { align: 'center' });
    y += 7;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(SOFT);
  doc.text(o.houseName.toUpperCase(), M, y);
  doc.setTextColor(COPPER);
  doc.text(o.eyebrow.toUpperCase(), W - M, y, { align: 'right' });
  y += 8;
  doc.setFont('times', 'normal');
  doc.setFontSize(21);
  doc.setTextColor(INDIGO);
  doc.text(o.title, M, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(SOFT);
  for (const m of o.meta) { y += 4.6; doc.text(m, M, y); }
  y += 4;
  doc.setDrawColor(COPPER);
  doc.setLineWidth(0.5);
  doc.line(M, y, W - M, y);
  y += 8;

  /* LES QUATRE CASES — solde d'ouverture, entrées, sorties, solde de clôture.
     Elles ne se posent que sur une caisse seule : quatre cases au-dessus de six
     tiroirs en trois monnaies additionneraient ce qui ne s'additionne pas. */
  if (o.resume?.length) {
    const largeur = (W - 2 * M) / o.resume.length;
    doc.setDrawColor('#E3C9AE');
    doc.setLineWidth(0.25);
    doc.rect(M, y - 5, W - 2 * M, 14);
    o.resume.forEach((c, i) => {
      const x = M + i * largeur + 3;
      if (i > 0) doc.line(M + i * largeur, y - 5, M + i * largeur, y + 9);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.4);
      doc.setTextColor(SOFT);
      doc.text(c.label.toUpperCase(), x, y - 1);
      doc.setFont('times', 'normal');
      doc.setFontSize(13);
      doc.setTextColor(c.tone === 'in' ? VERT : c.tone === 'out' ? BRIQUE : INDIGO);
      doc.text(c.value, x, y + 5.5);
    });
    y += 16;
  }

  for (const g of o.groups) groupe(g);

  /* HORS BILAN : SON PROPRE RANGEMENT, sur le papier comme à l'écran. Leur
     argent est réel ; il n'entre simplement dans aucun total de la Maison. */
  if (o.aside && o.aside.groups.length) {
    saut(236);
    y += 8;
    doc.setFont('times', 'normal');
    doc.setFontSize(15);
    doc.setTextColor(INDIGO);
    doc.text(o.aside.heading, M, y);
    y += 4.6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(SOFT);
    const note = doc.splitTextToSize(o.aside.note, W - 2 * M) as string[];
    doc.text(note, M, y);
    y += note.length * 3.4 + 1;
    for (const g of o.aside.groups) groupe(g);
  }

  /* CE QUI MANQUE SE DIT. Une caisse discrète refermée ne s'imprime pas — son
     livre dirait son solde ligne à ligne — mais un document amputé en silence
     vaudrait pire que pas de document du tout. */
  if (o.refus?.length) {
    saut(256);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(BRIQUE);
    for (const r of o.refus) {
      const t = doc.splitTextToSize(r, W - 2 * M) as string[];
      doc.text(t, M, y);
      y += t.length * 3.6 + 1;
    }
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    await pieDeLaMaison(doc, W, 287, { taille: 7 });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(SOFT);
    if (pages > 1) doc.text(String(i) + ' / ' + String(pages), W - M, 287, { align: 'right' });
  }
  doc.save(o.filename);
  return o.filename;
}

/* ══ LE CERTIFICAT DE L'ACADÉMIE, EN PDF — 16 septembre 2026 ══════════════
   « Me permettre de sauvegarder le certificat » (Yéman) : un fichier PDF sur
   le poste, et une copie au dossier de l'apprenant (`certificats-coffre`).

   LE MÊME PAPIER QUE L'APERÇU. La feuille à l'écran fait 1120 × 792 px pour
   un A4 paysage : chaque cote d'ici se lit en pixels d'écran, aux mêmes
   places que `certificat.css`, et se convertit en millimètres. Ce qui bouge
   à l'écran bouge ici, au même endroit.

   LES POLICES DU PDF (times, helvetica) ne sont pas Cormorant et Jost, comme
   pour tous les papiers de la Maison : la marque tient par le double filet,
   le monogramme, le tampon de cuivre et la devise en fon, pas par la police. */

const IVOIRE = '#F6F1E7';
const OBSIDIENNE = '#2A2A32';
const CUIVRE_300 = '#D6A06F';
const CUIVRE_600 = '#9E6238';
const FILET_GRIS = '#D7D3CB';

const ECRAN_LARGEUR = 1120;
const K = 297 / ECRAN_LARGEUR;
/** Une cote d'écran (px) en millimètres. */
const px = (n: number): number => n * K;
/** Une taille de police d'écran (px) en points PDF. */
const pt = (n: number): number => (n * K / 25.4) * 72;
/** La ligne de base d'un texte posé au haut `haut` (px) : l'ascendante
    d'une police ordinaire fait ~0,85 de sa taille. */
const base = (haut: number, taille: number): number => px(haut + taille * 0.85);

export type CertificatPdfData = {
  apprenant: string;
  /** Le texte du certificat en trois morceaux (`texteDuCertificat`,
      shared/parcours) : ce qui précède les mots en gras, les mots en gras,
      ce qui suit. */
  texte: { avant: string; gras: string; apres: string };
  numero: string;
  mention: string;
  jourLisible: string;
  /** La photo d'identité en data URL (JPEG ou PNG), déjà réduite. */
  photo?: string;
  signataires: readonly { nom: string; role: string }[];
  filename: string;
};

/** UN TEXTE LETTRÉ (interlettrage en em), CENTRÉ, ALIGNÉ À GAUCHE OU À
    DROITE. jsPDF ne compte pas l'interlettrage dans sa mesure : on le compte
    ici, sinon un mot lettré se centre de travers. */
function texteLettre(
  doc: any, s: string, x: number, y: number,
  o: { taillePx: number; em: number; ancre?: 'centre' | 'gauche' | 'droite' },
): void {
  const t = pdfSafe(s);
  const charSpace = px(o.em * o.taillePx);
  const w = doc.getTextWidth(t) + charSpace * Math.max(0, t.length - 1);
  const x0 = o.ancre === 'droite' ? x - w : o.ancre === 'gauche' ? x : x - w / 2;
  doc.text(t, x0, y, { charSpace });
}

/** UN PARAGRAPHE CENTRÉ, AVEC DES MOTS EN GRAS AU MILIEU (le titre du
    parcours). Un morceau qui commence sans espace (« , Palier III ») se
    colle au mot d'avant, pour que la virgule ne flotte pas. */
function paragrapheCentre(
  doc: any, morceaux: readonly { texte: string; gras?: boolean }[],
  cx: number, y: number, maxW: number, interligne: number, taillePt: number,
  /** La couleur des mots en gras (le reste garde celle du moment). */
  couleurGras?: string,
): number {
  /* LES MOTS. Un morceau qui commence sans blanc, après un morceau qui finit
     sans blanc, se colle au mot d'avant (« L'Œuvre » + « , Palier »). Un
     blanc d'un côté ou de l'autre suffit à séparer : « le » + « Maître »
     s'imprimait « leMaître » quand seul le début du morceau était regardé. */
  type Mot = { m: string; gras: boolean };
  const mots: Mot[] = [];
  let finEnBlanc = true;
  for (const p of morceaux) {
    const t = pdfSafe(p.texte);
    if (!t) continue;
    const colle = mots.length > 0 && !finEnBlanc && !/^\s/.test(t);
    const parts = t.split(/\s+/).filter(Boolean);
    parts.forEach((m, i) => {
      if (i === 0 && colle) mots[mots.length - 1].m += m;
      else mots.push({ m, gras: !!p.gras });
    });
    finEnBlanc = /\s$/.test(t);
  }
  doc.setFontSize(taillePt);
  const police = (gras: boolean) => doc.setFont('helvetica', gras ? 'bold' : 'normal');
  const largeur = (s: string, gras: boolean): number => { police(gras); return doc.getTextWidth(s); };
  const esp = largeur(' ', false);

  /* LA COUPE, mot par mot, à la largeur mesurée. */
  const lignes: Mot[][] = [[]];
  let lw = 0;
  for (const w of mots) {
    const ww = largeur(w.m, w.gras);
    const l = lignes[lignes.length - 1];
    const ajout = l.length ? esp + ww : ww;
    if (l.length && lw + ajout > maxW) { lignes.push([w]); lw = ww; }
    else { l.push(w); lw += ajout; }
  }

  /* LE TRACÉ, PAR SEGMENTS D'UN MÊME STYLE, jamais mot par mot : c'est jsPDF
     qui espace les mots d'un segment, et une largeur de « Œ » ou de « ™ »
     qu'il mesure de travers ne mange plus l'espace qui suit
     (« L'Œuvre(quatre », « GBÀTÀ™,selon » au premier essai). Seule la
     frontière entre normal et gras se pose à la mesure. */
  let yy = y;
  const couleurDuTexte = doc.getTextColor?.() ?? '#000000';
  for (const l of lignes) {
    const segments: { s: string; gras: boolean }[] = [];
    l.forEach((w, i) => {
      const texte = i < l.length - 1 ? `${w.m} ` : w.m;
      const dernier = segments[segments.length - 1];
      if (dernier && dernier.gras === w.gras) dernier.s += texte;
      else segments.push({ s: texte, gras: w.gras });
    });
    const largeurs = segments.map((s) => largeur(s.s, s.gras));
    const total = largeurs.reduce((a, b) => a + b, 0);
    let x = cx - total / 2;
    segments.forEach((s, i) => {
      police(s.gras);
      if (couleurGras) {
        if (s.gras) { doc.setTextColor(couleurGras); } else { doc.setTextColor(couleurDuTexte); }
      }
      doc.text(s.s, x, yy);
      x += largeurs[i];
    });
    yy += interligne;
  }
  police(false);
  if (couleurGras) doc.setTextColor(couleurDuTexte);
  return yy;
}

/** LA PHOTO RECADRÉE AU CADRE (comme `object-fit: cover` à l'écran), sur
    fond blanc, en JPEG. `null` si l'image ne se lit pas. */
async function recadre(dataUrl: string, ratio: number, hauteurMax = 900): Promise<string | null> {
  try {
    const img = await new Promise<HTMLImageElement>((ok, ko) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => ko(new Error('Image illisible.'));
      i.src = dataUrl;
    });
    let sw = img.width, sh = img.height;
    if (sw / sh > ratio) sw = Math.round(sh * ratio); else sh = Math.round(sw / ratio);
    const sx = Math.round((img.width - sw) / 2);
    const sy = Math.round((img.height - sh) / 2);
    const h = Math.max(1, Math.min(hauteurMax, sh));
    const w = Math.max(1, Math.round(h * ratio));
    const toile = document.createElement('canvas');
    toile.width = w; toile.height = h;
    const c = toile.getContext('2d');
    if (!c) return null;
    c.fillStyle = '#FFFFFF';
    c.fillRect(0, 0, w, h);
    c.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    return toile.toDataURL('image/jpeg', 0.9);
  } catch { return null; }
}

/* ══ LE CERTIFICAT DE L'ACADÉMIE MND — 7 octobre 2026 ════════════════
   « Avec la charte de l'Académie, retirer Maison MND du certificat et
   redessiner » (Yéman). Maquette DagAWw1Wfb2S1rt2pYc4pW validée : la même
   feuille que l'écran (src/apps/certificat), cote pour cote. Le verrou
   couché de l'Académie en tête, le Vert Savoir pour la vocation, MND en
   indigo, le filet cuivre, le sceau dentelé de l'Académie (image fabriquée
   par scripts/fabrique-le-sceau-de-l-academie.py), sa signature au pied.
   Plus rien de la Maison. */
const VERT_SAVOIR = '#2F5D50';
const VERROU_ACADEMIE = { chemin: '/assets/academie/verrou-couche.png', ratio: 2048 / 641 };
const PICTO_ACADEMIE = { chemin: '/assets/academie/pictogramme.png', ratio: 2048 / 1691 };
const SCEAU_ACADEMIE = '/assets/tampons/academie-dentele.png';
/** Le tampon des contrats de la Maison (13 octobre 2026) : le sceau dentelé. */
const SCEAU_DES_CONTRATS = '/assets/tampons/mnd-6-dentele.png';
/** Le même sceau sur les factures, devis et relevés (28 octobre 2026), en millimètres. */
const SCEAU_DES_FACTURES = SCEAU_DES_CONTRATS;
const TAILLE_DU_SCEAU = 30;
/** Le tampon des reçus (28 octobre 2026) : « Maison MND · PAYÉ », 600 × 323. */
const TAMPON_PAYE = { chemin: '/assets/tampons/mnd-paye.png', ratio: 600 / 323 };
export const SIGNATURE_ACADEMIE_PDF = 'Former. Transmettre. Affirmer.';

const IMAGES_DU_SITE: Record<string, Promise<string | null>> = {};
/** Une image servie par le site, en data URL ; un raté ne se garde pas. */
function chargeImageDuSite(chemin: string): Promise<string | null> {
  if (!IMAGES_DU_SITE[chemin]) {
    IMAGES_DU_SITE[chemin] = (async () => {
      try {
        const url = import.meta.env.BASE_URL.replace(/\/$/, '') + chemin;
        const res = await fetch(url, { signal: AbortSignal.timeout(HUIT_SECONDES) });
        if (!res.ok) return null;
        const blob = await res.blob();
        return await new Promise<string | null>((ok) => {
          const r = new FileReader();
          r.onloadend = () => ok(typeof r.result === 'string' ? r.result : null);
          r.onerror = () => ok(null);
          r.readAsDataURL(blob);
        });
      } catch { return null; }
    })().then((r) => {
      if (r === null) delete IMAGES_DU_SITE[chemin];
      return r;
    });
  }
  return IMAGES_DU_SITE[chemin];
}

/** L'image tournée de `deg` degrés (sens horaire), sur fond transparent ; le
    côté rend la boîte qui la contient, pour la poser centrée. */
async function imageTournee(dataUrl: string, deg: number): Promise<{ image: string; agrandit: number } | null> {
  try {
    const img = await new Promise<HTMLImageElement>((ok, ko) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = ko;
      i.src = dataUrl;
    });
    const a = (deg * Math.PI) / 180;
    const w = img.width, h = img.height;
    const W = Math.ceil(Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a)));
    const H = Math.ceil(Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a)));
    const toile = document.createElement('canvas');
    toile.width = W; toile.height = H;
    const c = toile.getContext('2d');
    if (!c) return null;
    c.translate(W / 2, H / 2);
    c.rotate(a);
    c.drawImage(img, -w / 2, -h / 2);
    return { image: toile.toDataURL('image/png'), agrandit: W / w };
  } catch { return null; }
}

/** La largeur d'un texte lettré (comme `texteLettre` le pose). */
function largeurLettree(doc: any, s: string, taillePx: number, em: number): number {
  const t = pdfSafe(s);
  return doc.getTextWidth(t) + px(em * taillePx) * Math.max(0, t.length - 1);
}

/** Une image posée à une opacité donnée. */
function poseTransparente(doc: any, image: string, x: number, y: number, w: number, h: number, opacite: number): void {
  try {
    doc.saveGraphicsState?.();
    const gs = doc.GState?.({ opacity: opacite });
    if (gs) doc.setGState(gs);
    doc.addImage(image, 'PNG', x, y, w, h, undefined, 'FAST');
    doc.restoreGraphicsState?.();
  } catch { try { doc.restoreGraphicsState?.(); } catch { /* rien */ } }
}

export async function certificatEnPiece(d: CertificatPdfData): Promise<PieceRendue & { blob: Blob }> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
  normalizeSpaces(doc);
  await assureFon(doc);
  const W = 297, H = 210;
  const CX = W / 2;

  /* LE PAPIER : ivoire, double filet, Vert Savoir dehors, cuivre dedans. */
  doc.setFillColor(IVOIRE);
  doc.rect(0, 0, W, H, 'F');
  doc.setDrawColor(VERT_SAVOIR);
  doc.setLineWidth(px(2.4));
  doc.rect(px(22), px(22), W - 2 * px(22), H - 2 * px(22), 'S');
  doc.setDrawColor(COPPER);
  doc.setLineWidth(px(1));
  doc.rect(px(31), px(31), W - 2 * px(31), H - 2 * px(31), 'S');

  /* LE FILIGRANE : le pictogramme de l'Académie, à peine posé, au centre. */
  const [picto, verrou, sceau] = await Promise.all([
    chargeImageDuSite(PICTO_ACADEMIE.chemin), chargeImageDuSite(VERROU_ACADEMIE.chemin), chargeImageDuSite(SCEAU_ACADEMIE),
  ]);
  if (picto) {
    const lw = px(430), lh = lw / PICTO_ACADEMIE.ratio;
    poseTransparente(doc, picto, CX - lw / 2, H * 0.52 - lh / 2, lw, lh, 0.055);
  }

  /* LE PORTRAIT, EN HAUT À GAUCHE, dans son double filet : cuivre dehors,
     vert dedans, comme la feuille. Sans photo, rien ne se dessine. */
  if (d.photo) {
    const bx = px(68), by = px(54), bw = px(120), bh = px(154);
    const marge = px(6);
    const iw = bw - 2 * marge, ih = bh - 2 * marge;
    const image = await recadre(d.photo, iw / ih);
    doc.setFillColor(IVOIRE);
    doc.setDrawColor(COPPER);
    doc.setLineWidth(px(1));
    doc.rect(bx, by, bw, bh, 'FD');
    if (image) {
      try { doc.addImage(image, 'JPEG', bx + marge, by + marge, iw, ih, undefined, 'FAST'); } catch { /* image indisponible */ }
    }
    doc.setDrawColor(VERT_SAVOIR);
    doc.rect(bx + marge, by + marge, iw, ih, 'S');
  }

  /* LE CORPS, CENTRÉ, DU HAUT VERS LE BAS — les cotes de l'écran (px). */
  let y = 58;
  const hauteurVerrou = 210 / VERROU_ACADEMIE.ratio;
  if (verrou) {
    try { doc.addImage(verrou, 'PNG', CX - px(105), px(y), px(210), px(hauteurVerrou), undefined, 'FAST'); } catch { /* rien */ }
  }
  y += hauteurVerrou;

  /* « Certificat » seul : « Certification » au-dessus disait deux fois la
     même chose (Yéman, 7 octobre). */
  y += 44;
  doc.setFont('times', 'normal');
  doc.setFontSize(pt(74));
  doc.setTextColor(VERT_SAVOIR);
  doc.text('Certificat', CX, px(y + 74 * 0.8), { align: 'center' });
  y += 74;

  y += 22;
  doc.setFillColor(COPPER);
  doc.rect(CX - px(23), px(y), px(46), px(1.4), 'F');
  y += 1.4 + 20;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(pt(11));
  doc.setTextColor(SOFT);
  texteLettre(doc, 'EST DÉCERNÉ À', CX, base(y, 11), { taillePx: 11, em: 0.3 });
  y += 13;

  y += 18;
  doc.setFont('times', 'italic');
  doc.setFontSize(pt(46));
  doc.setTextColor(INDIGO);
  doc.text(pdfSafe(d.apprenant), CX, px(y + 46 * 0.8), { align: 'center' });
  y += 48;

  /* LE TEXTE, « Maître Locticien » en gras et en Vert Savoir, comme à l'écran. */
  y += 24;
  doc.setTextColor(OBSIDIENNE);
  const apres = paragrapheCentre(doc, [
    { texte: d.texte.avant },
    { texte: d.texte.gras, gras: true },
    { texte: d.texte.apres },
  ], CX, base(y, 14.5) + px(4), px(760), px(14.5 * 1.6), pt(14.5), VERT_SAVOIR);

  /* LA LIGNE DU NUMÉRO, juste sous le texte, centrée, trois morceaux espacés. */
  const yMeta = apres + px(13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(pt(10.5));
  doc.setTextColor(SOFT);
  const numero = d.numero.trim();
  const morceaux = [
    numero ? `CERTIFICAT N° ${numero}` : 'CERTIFICAT N°',
    `MENTION ${d.mention}`.toUpperCase(),
    `FAIT À COTONOU, LE ${d.jourLisible}`.toUpperCase(),
  ];
  const blanc = numero ? 0 : px(120);
  const largeurs = morceaux.map((t) => largeurLettree(doc, t, 10.5, 0.22));
  const total = largeurs.reduce((a, b) => a + b, 0) + blanc + 2 * px(26);
  let x = CX - total / 2;
  morceaux.forEach((t, i) => {
    texteLettre(doc, t, x, yMeta, { taillePx: 10.5, em: 0.22, ancre: 'gauche' });
    x += largeurs[i];
    if (i === 0 && blanc) {
      doc.setDrawColor(FILET_GRIS);
      doc.setLineWidth(px(1));
      doc.line(x + px(6), yMeta, x + blanc, yMeta);
      x += blanc;
    }
    x += px(26);
  });

  /* LE BAS, DU BAS VERS LE HAUT : la signature de l'Académie, la rangée des
     signataires, le sceau dentelé penché au milieu. */
  doc.setFont('times', 'italic');
  doc.setFontSize(pt(17));
  doc.setTextColor(VERT_SAVOIR);
  doc.text(SIGNATURE_ACADEMIE_PDF, CX, px(746), { align: 'center' });

  const centres = [px(277.5), W - px(277.5)];
  d.signataires.slice(0, 2).forEach((sg, i) => {
    const cx = centres[i];
    doc.setFont('times', 'normal');
    doc.setFontSize(pt(18));
    doc.setTextColor(INDIGO);
    doc.text(pdfSafe(sg.nom), cx, px(688), { align: 'center' });
    doc.setDrawColor('#9AA39D');
    doc.setLineWidth(px(1));
    doc.line(cx - px(147.5), px(697), cx + px(147.5), px(697));
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(pt(9.5));
    doc.setTextColor(VERT_SAVOIR);
    texteLettre(doc, sg.role.toUpperCase(), cx, px(712), { taillePx: 9.5, em: 0.22 });
  });

  if (sceau) {
    const t = await imageTournee(sceau, -8);
    const cote = px(150) * (t?.agrandit ?? 1);
    poseTransparente(doc, t?.image ?? sceau, CX - cote / 2, px(651) - cote / 2, cote, cote, 0.92);
  }

  return {
    nom: d.filename,
    type: 'application/pdf',
    donnees: doc.output('datauristring'),
    blob: doc.output('blob') as Blob,
  };
}

/* ══ LE BILAN DE SÉANCE — 4 octobre 2026 ═════════════════════════════

   « Un bilan en bonne et due forme pour la Maison MND, super professionnel »
   (Yéman). Maquette 2n4fqCnnhG2vYrMbwngPcr, écran 3 : une page A4, le verrou
   couché en tête comme les factures et les certificats, numéroté, daté,
   signé du maître, la devise en pied, et rien qui ne soit à elle.

   UN SEUL CONSTRUCTEUR, TROIS SORTIES : la pièce qui part sur WhatsApp, le
   fichier qu'on télécharge, l'aperçu qu'on imprime. Ils disent la même chose
   au signe près. « Rédigé avec l'assistant » n'y paraît jamais : le papier
   porte la signature du maître, qui l'a relu. */
export type BilanPdfData = {
  houseName: string;
  numero: string;
  /** « Madame Awa K. » */
  pourQui: string;
  /** Déjà dite : « 4 octobre 2026 ». */
  dateSeance: string;
  prestation?: string;
  praticien?: string;
  diagnostic?: string;
  sens?: string;
  solutions?: string;
  propositions?: { nom: string; quand: string }[];
  points: string[];
  jauges: { nom: string; valeur: number; note: string }[];
  rituel: { nom: string; cadence: string; texte: string; ingredients?: string[] }[];
  prochaineVisite?: string;
  /** Le jour de la remise, dit. */
  remisLe: string;
  filename: string;
};

async function construitLeBilan(d: BilanPdfData): Promise<{ doc: any; filename: string }> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  normalizeSpaces(doc);
  await assureFon(doc);
  const W = 210;
  const M = 18;
  const LARGE = W - 2 * M;
  const BAS = 268;
  let y = 22;

  // — En-tête : le verrou de la Maison —
  const hVerrou = estLaMaisonMND(d.houseName) ? await poseLeVerrou(doc, M, 12, 46) : null;
  if (hVerrou === null) {
    const seal = await loadSeal();
    if (seal) { try { doc.addImage(seal, 'PNG', M, 14, 13, 13, undefined, 'FAST'); } catch { /* indisponible */ } }
    doc.setFont('times', 'normal'); doc.setTextColor(INDIGO); doc.setFontSize(20);
    doc.text(d.houseName, seal ? M + 16 : M, y);
  }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(COPPER);
  doc.text('BILAN DE SÉANCE', W - M, y - 1, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(SOFT);
  doc.text(d.numero, W - M, y + 4.5, { align: 'right' });
  y += 12;
  doc.setDrawColor(COPPER); doc.setLineWidth(0.6); doc.line(M, y, W - M, y);
  y += 11;

  // — Pour qui, et quelle séance —
  doc.setFont('times', 'normal'); doc.setFontSize(19); doc.setTextColor(INK);
  doc.text(d.pourQui, M, y);
  y += 6.5;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(SOFT);
  const meta = [`Séance du ${d.dateSeance}`, d.prestation, d.praticien ? `avec ${d.praticien}` : '']
    .filter(Boolean).join(' · ');
  /* DEUX LIGNES AU PLUS (5 octobre 2026) : trois prestations et un maître
     ne tiennent pas toujours sur une seule. */
  const metaLignes = (doc.splitTextToSize(pdfSafeGardeFon(meta), LARGE) as string[]).slice(0, 2);
  metaLignes.forEach((l, k) => texteFon(doc, l, M, y + k * 4.4));
  y += 10 + (metaLignes.length - 1) * 4.4;

  const saut = (besoin: number) => {
    if (y + besoin <= BAS) return;
    doc.addPage();
    y = 22;
  };
  const titre = (t: string) => {
    saut(14);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(COPPER);
    doc.text(t.toUpperCase(), M, y, { charSpace: 0.35 });
    y += 5.5;
  };
  const paragraphe = (t: string, taille = 10.5) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(taille); doc.setTextColor(INK);
    const lignes: string[] = doc.splitTextToSize(t, LARGE);
    const pas = taille * 0.47;
    for (const l of lignes) { saut(pas); doc.text(l, M, y); y += pas; }
    y += 4;
  };

  if (d.diagnostic) { titre('Ce que nous avons vu'); paragraphe(d.diagnostic); }
  if (d.sens) { titre('Ce que cela veut dire'); paragraphe(d.sens); }

  // — Les jauges : deux colonnes, cinq points chacune —
  if (d.jauges.length) {
    titre('L’état de votre couronne');
    const col = LARGE / 2;
    /* LA NOTE A SA COLONNE, ET LA LIGNE GRANDIT AVEC ELLE — 5 octobre 2026 :
       passé 23 mm, la note va à la ligne (trois au plus), et la rangée
       suivante descend d'autant au lieu de lui marcher dessus. */
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
    const notes = d.jauges.map((j) => (j.note ? (doc.splitTextToSize(j.note, col - 64) as string[]).slice(0, 3) : []));
    for (let i = 0; i < d.jauges.length; i += 2) {
      const lignesMax = Math.max(1, notes[i]?.length ?? 0, notes[i + 1]?.length ?? 0);
      const hauteur = Math.max(7.5, 3.2 * (lignesMax - 1) + 7.5);
      saut(hauteur);
      for (let k = i; k < Math.min(i + 2, d.jauges.length); k += 1) {
        const j = d.jauges[k];
        const x = M + (k % 2) * col;
        doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(INK);
        doc.text(j.nom, x, y);
        for (let v = 1; v <= 5; v += 1) {
          const cx = x + 36 + (v - 1) * 4.6;
          doc.setDrawColor(COPPER); doc.setLineWidth(0.35);
          if (v <= j.valeur) { doc.setFillColor(COPPER); doc.circle(cx, y - 1.2, 1.5, 'FD'); } else doc.circle(cx, y - 1.2, 1.5, 'S');
        }
        doc.setFontSize(8); doc.setTextColor(SOFT);
        notes[k].forEach((l, n) => doc.text(l, x + 62, y + n * 3.2));
      }
      y += hauteur;
    }
    y += 3.5;
  }

  if (d.points.length) {
    titre('Votre séance');
    for (const p of d.points) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(INK);
      const lignes: string[] = doc.splitTextToSize(p, LARGE - 5);
      saut(lignes.length * 4.7);
      doc.setFillColor(COPPER); doc.circle(M + 1.6, y - 1.3, 0.8, 'F');
      for (const l of lignes) { doc.text(l, M + 5, y); y += 4.7; }
      y += 1;
    }
    y += 3;
  }

  // — Ce que la Maison propose : le texte, puis chaque prestation sur sa ligne —
  if (d.solutions || d.propositions?.length) {
    titre('Ce que la Maison vous propose');
    if (d.solutions) paragraphe(d.solutions);
    for (const p of d.propositions ?? []) {
      saut(6);
      doc.setDrawColor(COPPER); doc.setLineWidth(0.5); doc.line(M, y - 3.6, M, y + 0.8);
      doc.setFont('times', 'normal'); doc.setFontSize(12.5); doc.setTextColor(INDIGO);
      texteFon(doc, pdfSafeGardeFon(p.nom), M + 5, y);
      const largeurNom = doc.getTextWidth(pdfSafe(p.nom));
      if (p.quand) {
        doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(SOFT);
        if (doc.getTextWidth(`· ${p.quand}`) <= LARGE - 7 - largeurNom) {
          doc.text(`· ${p.quand}`, M + 7 + largeurNom, y);
        } else {
          /* Trop long pour la ligne du nom : il passe dessous, à la ligne. */
          for (const l of doc.splitTextToSize(p.quand, LARGE - 5) as string[]) { y += 4.3; saut(4.3); doc.text(l, M + 5, y); }
        }
      }
      y += 6.5;
    }
    y += 2;
  }

  // — La routine : les Quatre Temps, deux par deux —
  if (d.rituel.length) {
    titre('Votre routine à la maison');
    const gout = 6;
    const lc = (LARGE - gout) / 2;
    for (let i = 0; i < d.rituel.length; i += 2) {
      const paire = d.rituel.slice(i, i + 2);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
      const corps = paire.map((t) => doc.splitTextToSize(t.texte, lc - 8) as string[]);
      const ingr = paire.map((t) => (t.ingredients?.length ? t.ingredients.join(' · ') : ''));
      /* LA CADENCE NE MORD JAMAIS SUR LE TITRE — 5 octobre 2026 (« tous les 10
         à 14 jours, toutes les 3 semaines en hiver » passait sur « Purifier »).
         Courte, elle tient à droite du titre ; longue, elle passe dessous, à
         la ligne, et la case grandit d'autant. */
      const cadences = paire.map((t) => {
        doc.setFont('times', 'normal'); doc.setFontSize(13.5);
        const titreL = doc.getTextWidth(t.nom);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
        return doc.getTextWidth(t.cadence) <= lc - 8 - titreL - 4 ? null : (doc.splitTextToSize(t.cadence, lc - 8) as string[]);
      });
      const decale = cadences.map((c) => (c ? c.length * 3.6 + 1.5 : 0));
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
      const h = 11.5 + Math.max(...corps.map((c, k) => (c.length + (ingr[k] ? 1.2 : 0)) * 4.4 + decale[k]));
      saut(h + 2);
      paire.forEach((t, k) => {
        const x = M + k * (lc + gout);
        doc.setDrawColor('#D9CFBC'); doc.setLineWidth(0.3); doc.roundedRect(x, y - 4, lc, h, 1.5, 1.5, 'S');
        doc.setFont('times', 'normal'); doc.setFontSize(13.5); doc.setTextColor(INDIGO);
        doc.text(t.nom, x + 4, y + 2);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(COPPER);
        const cad = cadences[k];
        if (!cad) doc.text(t.cadence, x + lc - 4, y + 2, { align: 'right' });
        else cad.forEach((l, n) => doc.text(l, x + 4, y + 6.8 + n * 3.6));
        doc.setFontSize(9.5); doc.setTextColor(INK);
        let yy = y + 8.5 + decale[k];
        for (const l of corps[k]) { doc.text(l, x + 4, yy); yy += 4.4; }
        if (ingr[k]) {
          doc.setFontSize(8.5); doc.setTextColor(COPPER);
          doc.text(ingr[k], x + 4, yy + 1);
        }
      });
      y += h + 2.5;
    }
    y += 2;
  }

  // — La prochaine visite : le bandeau indigo —
  if (d.prochaineVisite) {
    /* LA DATE TIENT DANS SON BANDEAU — 5 octobre 2026 : elle rapetisse
       jusqu'à 10 pt, puis passe à la ligne, et le bandeau grandit. */
    const LIBELLE = 'VOTRE PROCHAINE VISITE';
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5);
    const dispo = LARGE - 12 - (doc.getTextWidth(LIBELLE) + 0.3 * LIBELLE.length) - 6;
    doc.setFont('times', 'normal');
    let taille = 14;
    doc.setFontSize(taille);
    while (taille > 10 && doc.getTextWidth(d.prochaineVisite) > dispo) { taille -= 0.5; doc.setFontSize(taille); }
    const lignesV: string[] = doc.getTextWidth(d.prochaineVisite) > dispo ? doc.splitTextToSize(d.prochaineVisite, dispo) : [d.prochaineVisite];
    const hb = 13 + (lignesV.length - 1) * 4.8;
    saut(hb + 3);
    doc.setFillColor(INDIGO); doc.roundedRect(M, y - 2, LARGE, hb, 2, 2, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor('#C9A98A');
    doc.text(LIBELLE, M + 6, y + 5.8, { charSpace: 0.3 });
    doc.setFont('times', 'normal'); doc.setFontSize(taille); doc.setTextColor('#FFFFFF');
    lignesV.forEach((l, k) => doc.text(l, W - M - 6, y + 6.2 + k * 4.8, { align: 'right' }));
    y += hb + 3;
  }

  // — La signature du maître : jusqu'au filet du pied, jamais seule sur une page —
  if (y + 10 > 278) { doc.addPage(); y = 22; }
  doc.setFont('times', 'italic'); doc.setFontSize(13); doc.setTextColor(INDIGO);
  doc.text(d.praticien ? `Signé : ${d.praticien}, maître de la Maison` : 'Signé : la Maison', M, y + 4);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(SOFT);
  doc.text(`Remis le ${d.remisLe} · ${d.numero}`, M, y + 9.5);

  // — Le pied, sur chaque page —
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor('#D9CFBC'); doc.setLineWidth(0.2); doc.line(M, 280, W - M, 280);
    await pieDeLaMaison(doc, W, 286, { taille: 8.5, couleur: COPPER });
  }
  return { doc, filename: d.filename };
}

/** Le bilan en pièce, prêt à partir sur WhatsApp — même patron que les factures. */
export async function bilanEnPiece(d: BilanPdfData): Promise<PieceRendue> {
  const { doc, filename } = await construitLeBilan(d);
  return { nom: filename, type: 'application/pdf', donnees: doc.output('datauristring') };
}

/** Télécharge le bilan. */
export async function bilanPdf(d: BilanPdfData): Promise<string> {
  const { doc, filename } = await construitLeBilan(d);
  doc.save(filename);
  return filename;
}

/** Ouvre le bilan dans un onglet, pour l'imprimer. Sans onglet permis, il se
    télécharge : un papier sort toujours. */
export async function bilanApercu(d: BilanPdfData): Promise<void> {
  const { doc, filename } = await construitLeBilan(d);
  const url = URL.createObjectURL(doc.output('blob') as Blob);
  const w = window.open(url, '_blank');
  if (!w) doc.save(filename);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/* ══ LE SECRÉTARIAT : UN DOCUMENT ÉCRIT — 6 octobre 2026 ═════════════

   Une lettre, une attestation, un contrat, au nom de Maison MND, d'ACIA 1,
   d'une entreprise créée à l'instant, ou une lettre personnelle. La mise en
   page est celle de l'écran (secretariat-pur, PAGE et ZONE) : signatures,
   nom et tampon se posent dans une zone ancrée APRÈS la formule de
   politesse, jamais à un endroit absolu ; l'aperçu et le papier tombent
   donc au même endroit, même sur deux pages. Le verrou de Maison MND et sa
   devise ne paraissent que pour Maison MND : ACIA 1 n'en porte rien. */
export type PieceEcritePdfData = {
  enTete: { entite: string; nom: string; verrou: boolean; lignes: string[]; expediteur: string[]; pied: string[]; devise: boolean; encre: string };
  numero?: string;
  brouillon: boolean;
  remplace?: string;
  lieuEtDate: string;
  destinataire: string;
  objet: string;
  appel: string;
  paragraphes: string[];
  cloture: string;
  zone: {
    largeur: number; hauteur: number;
    signatures: { x: number; y: number; image: string; largeur: number; hauteurMax: number }[];
    tampon?: { x: number; y: number; image: string; l: number; h: number };
    /** Placés par `nomsDansLaZone` (secretariat-pur) : en colonnes, ou empilés. */
    noms: { nom: string; qualite: string; x: number }[];
    colonnes: boolean;
    xEntite: number;
    nomEntite?: string;
  };
  filename: string;
};

async function construitLaPieceEcrite(d: PieceEcritePdfData): Promise<{ doc: any; filename: string }> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  normalizeSpaces(doc);
  await assureFon(doc);
  const W = 210; const M = 18; const LARGE = 174; const BAS = 268; const LIGNE = 5.2;
  const encre = d.enTete.encre;
  let y = 20;

  // — L'en-tête de l'entité —
  if (d.enTete.verrou) {
    const h = estLaMaisonMND(d.enTete.nom) ? await poseLeVerrou(doc, M, 12, 46) : null;
    if (h === null) { doc.setFont('times', 'normal'); doc.setFontSize(20); doc.setTextColor(encre); doc.text(d.enTete.nom, M, 22); }
    y = 12 + (h ?? 12) + 4;
  } else if (d.enTete.expediteur.length) {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(INK);
    d.enTete.expediteur.forEach((l, i) => {
      if (i === 1) { doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(SOFT); }
      doc.text(l, M, 18 + i * 5);
    });
    y = 18 + d.enTete.expediteur.length * 5 + 2;
  } else {
    doc.setFont('times', 'bold'); doc.setFontSize(21); doc.setTextColor(encre);
    doc.text(d.enTete.nom, M, 22, { charSpace: 0.6 });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(SOFT);
    d.enTete.lignes.forEach((l, i) => doc.text(l, M, 28 + i * 4.2));
    y = 28 + d.enTete.lignes.length * 4.2 + 1;
  }
  if (d.enTete.entite !== 'perso') {
    doc.setDrawColor(d.enTete.verrou ? COPPER : encre); doc.setLineWidth(0.5); doc.line(M, y, W - M, y);
  }
  // Numéro ou brouillon, en haut à droite.
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5);
  doc.setTextColor(d.brouillon ? '#9A8F80' : encre);
  doc.text(d.brouillon ? 'BROUILLON · NON SIGNÉ' : (d.numero ? `N° ${d.numero}` : ''), W - M, 16, { align: 'right' });
  y += 10;

  const saut = (besoin: number) => { if (y + besoin <= BAS) return; doc.addPage(); y = 22; };

  // — Lieu et date, à droite —
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); doc.setTextColor(INK);
  doc.text(d.lieuEtDate, W - M, y, { align: 'right' });
  y += 10;

  // — Le destinataire, sur la moitié droite —
  const dest = d.destinataire.split('\n').map((l) => l.trim()).filter(Boolean);
  if (dest.length) {
    dest.forEach((l, i) => {
      doc.setFont('helvetica', i === 0 ? 'bold' : 'normal'); doc.setTextColor(i === 0 ? encre : INK);
      for (const part of doc.splitTextToSize(l, W - M - 105) as string[]) { doc.text(part, 105, y); y += LIGNE; }
    });
    y += 6;
  }

  // — L'objet —
  if (d.objet.trim()) {
    doc.setFont('helvetica', 'bold'); doc.setTextColor(encre);
    doc.text('Objet :', M, y);
    const debut = M + doc.getTextWidth('Objet : ');
    doc.setFont('helvetica', 'normal'); doc.setTextColor(INK);
    const lignes = doc.splitTextToSize(d.objet.trim(), LARGE - (debut - M)) as string[];
    lignes.forEach((l, i) => { doc.text(l, debut, y); if (i < lignes.length - 1) y += LIGNE; });
    y += LIGNE + 4;
  }
  if (d.remplace) {
    doc.setFont('helvetica', 'italic'); doc.setFontSize(9); doc.setTextColor(SOFT);
    doc.text(`Ce document remplace le document n° ${d.remplace}.`, M, y); y += LIGNE + 2;
    doc.setFontSize(10.5);
  }

  // — L'appel, le corps, la politesse —
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); doc.setTextColor(INK);
  const paragraphe = (t: string) => {
    for (const ligne of t.split('\n')) {
      for (const l of doc.splitTextToSize(ligne, LARGE) as string[]) { saut(LIGNE); doc.text(l, M, y); y += LIGNE; }
    }
    y += 3;
  };
  if (d.appel.trim()) paragraphe(d.appel.trim());
  d.paragraphes.forEach(paragraphe);
  if (d.cloture.trim()) paragraphe(d.cloture.trim());

  // — La zone de signature, ancrée après la politesse —
  if (y + d.zone.hauteur + 6 > BAS + 6) { doc.addPage(); y = 24; }
  const zy = y + 4;
  const z = d.zone;
  if (z.tampon) {
    try { doc.addImage(z.tampon.image, 'PNG', M + z.tampon.x, zy + z.tampon.y, z.tampon.l, z.tampon.h, undefined, 'FAST'); } catch { /* image illisible */ }
  }
  for (const s of z.signatures) {
    try {
      const p = doc.getImageProperties(s.image);
      let l = s.largeur; let h = (l * p.height) / p.width;
      if (h > s.hauteurMax) { h = s.hauteurMax; l = (h * p.width) / p.height; }
      doc.addImage(s.image, 'PNG', M + s.x, zy + s.y, l, h, undefined, 'FAST');
    } catch { /* image illisible */ }
  }
  let ny = zy + 26;
  let plusBas = ny;
  z.noms.forEach((n) => {
    let ly = z.colonnes ? zy + 26 : ny;
    doc.setFont('times', 'normal'); doc.setFontSize(12); doc.setTextColor(encre);
    doc.text(n.nom, M + n.x, ly); ly += 4.6;
    if (n.qualite) { doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(SOFT); doc.text(n.qualite, M + n.x, ly); ly += 4.4; }
    ny = ly; plusBas = Math.max(plusBas, ly);
  });
  if (z.nomEntite) { doc.setFont('times', 'bold'); doc.setFontSize(12); doc.setTextColor(encre); doc.text(z.nomEntite, M + z.xEntite, plusBas); }

  // — Le pied, sur chaque page —
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    if (d.enTete.pied.length || d.enTete.devise) {
      doc.setDrawColor('#D9CFBC'); doc.setLineWidth(0.2); doc.line(M, 279, W - M, 279);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(SOFT);
      d.enTete.pied.forEach((l, i) => doc.text(l, W / 2, 283.5 + i * 3.6, { align: 'center' }));
      if (d.enTete.devise) await pieDeLaMaison(doc, W, 283.5 + Math.max(1, d.enTete.pied.length) * 3.6 + 1.4, { taille: 8, couleur: COPPER, nom: '' });
    }
    if (pages > 1) { doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(SOFT); doc.text(`${p} / ${pages}`, W - M, 293, { align: 'right' }); }
  }
  return { doc, filename: d.filename };
}

/** Le document en pièce, prêt à partir sur WhatsApp. */
export async function pieceEcriteEnPiece(d: PieceEcritePdfData): Promise<PieceRendue> {
  const { doc, filename } = await construitLaPieceEcrite(d);
  return { nom: filename, type: 'application/pdf', donnees: doc.output('datauristring') };
}
/** Le document en fichier, pour la feuille de partage (WhatsApp · l'app). */
export async function pieceEcriteEnFichier(d: PieceEcritePdfData): Promise<File> {
  const { doc, filename } = await construitLaPieceEcrite(d);
  return new File([doc.output('blob') as Blob], filename, { type: 'application/pdf' });
}
/** Télécharge le document. */
export async function pieceEcritePdf(d: PieceEcritePdfData): Promise<void> {
  const { doc, filename } = await construitLaPieceEcrite(d);
  doc.save(filename);
}
/** Ouvre le document dans un onglet, pour l'imprimer ; sinon il se télécharge. */
export async function pieceEcriteApercu(d: PieceEcritePdfData): Promise<void> {
  const { doc, filename } = await construitLaPieceEcrite(d);
  const url = URL.createObjectURL(doc.output('blob') as Blob);
  const w = window.open(url, '_blank');
  if (!w) doc.save(filename);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
