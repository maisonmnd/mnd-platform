/* L'ALBUM DE LA TÊTE SUR LE SITE, EN DIRECT — 3 décembre 2026 (audit B13).

   LE SITE NE GARDE AUCUNE PHOTO DE CLIENTE. La page publiée porte une section
   cachée et vide ; à chaque visite, ce module demande à la base les paires
   que la direction a choisies ET dont la fiche porte, à cet instant, un droit
   « vitrine » signé, entier, non retiré, dans son terme (`album_du_site()`,
   0275 : c'est la base qui juge, pas ce navigateur). Puis il demande pour
   elles des adresses de dix minutes au compartiment privé `album`, dont la
   règle rejuge chaque chemin (`album_peut_paraitre`).

   POURQUOI EN DIRECT ET PAS À LA PUBLICATION : une photo écrite dans les
   pages entrerait dans l'historique du dépôt publié, et un retrait ne
   l'en sortirait jamais ; une adresse publique fixe se garderait dans les
   aperçus et les moteurs. Ici, un retrait ferme la porte à l'instant ; une
   adresse déjà donnée meurt dans les dix minutes.

   Une lecture par simple fetch, comme `boutique-ouverte` : la bibliothèque
   Supabase ne se charge pas pour une section. Rien ne s'écrit par
   `innerHTML` : le texte du serveur entre par `textContent`. Sans clef, sans
   réseau ou sans paire, la section reste cachée. */

const ADRESSE = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '');
const CLEF = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const COMPARTIMENT = 'album';
const DUREE_S = 600;
const AU_PLUS = 6;
const FORME = /^seances\/[a-z0-9]{24,64}\.jpg$/;

type PaireDuSite = { avant: string; apres: string; geste: string; detail: string };

const valide = (x: unknown): x is PaireDuSite => {
  const p = x as Partial<PaireDuSite> | null;
  return !!p && typeof p === 'object' && FORME.test(String(p.avant ?? '')) && FORME.test(String(p.apres ?? ''));
};

const delai = (): AbortSignal | undefined =>
  (typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(8000) : undefined);

function figure(p: PaireDuSite, avant: string, apres: string): HTMLElement {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, classe?: string): HTMLElementTagNameMap[K] => {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    return e;
  };
  const image = (src: string, alt: string): HTMLImageElement => {
    const i = el('img');
    i.src = src; i.alt = alt; i.loading = 'lazy'; i.decoding = 'async'; i.referrerPolicy = 'no-referrer';
    return i;
  };
  const geste = p.geste || 'Un soin de la Maison';
  const f = el('figure');
  const c = el('div', 'comparer');
  c.dataset.comparer = '';
  const a = el('div', 'comparer__avant'); a.append(image(avant, `Avant : ${geste}`));
  const b = el('div', 'comparer__apres'); b.append(image(apres, `Après : ${geste}`));
  const g = el('span', 'comparer__etiq comparer__etiq--g'); g.textContent = 'Avant';
  const d = el('span', 'comparer__etiq comparer__etiq--d'); d.textContent = 'Après';
  const r = el('input', 'comparer__poignee');
  r.type = 'range'; r.min = '0'; r.max = '100'; r.value = '50';
  r.setAttribute('aria-label', 'Glisser entre avant et après');
  c.append(a, b, g, d, r);
  const legende = el('figcaption');
  const t = el('b'); t.textContent = geste;
  const s = el('span'); s.textContent = p.detail || '';
  legende.append(t, s);
  f.append(c, legende);
  const pose = () => c.style.setProperty('--x', `${r.value}%`);
  r.addEventListener('input', pose);
  pose();
  c.classList.add('comparer--vif');
  return f;
}

/** Remplit la section et la montre ; rend le nombre de paires montrées. */
export async function montreLAlbum(section: HTMLElement): Promise<number> {
  if (!ADRESSE || !CLEF) return 0;
  const entetes = { apikey: CLEF, Authorization: `Bearer ${CLEF}`, 'Content-Type': 'application/json' };
  const r = await fetch(`${ADRESSE}/rest/v1/rpc/album_du_site`, { method: 'POST', headers: entetes, body: '{}', signal: delai() });
  if (!r.ok) return 0;
  const lu = await r.json() as unknown;
  const paires = (Array.isArray(lu) ? lu : []).filter(valide).slice(0, AU_PLUS);
  if (!paires.length) return 0;
  const s = await fetch(`${ADRESSE}/storage/v1/object/sign/${COMPARTIMENT}`, {
    method: 'POST', headers: entetes, body: JSON.stringify({ expiresIn: DUREE_S, paths: paires.flatMap((p) => [p.avant, p.apres]) }), signal: delai(),
  });
  if (!s.ok) return 0;
  const signees = await s.json() as { path?: string; signedURL?: string; error?: string | null }[];
  const adresse = new Map<string, string>();
  for (const x of Array.isArray(signees) ? signees : []) {
    if (x?.path && typeof x.signedURL === 'string' && !x.error) adresse.set(x.path, `${ADRESSE}/storage/v1${x.signedURL}`);
  }
  const montrees = paires.filter((p) => adresse.has(p.avant) && adresse.has(p.apres));
  const place = section.querySelector<HTMLElement>('.paires');
  if (!montrees.length || !place) return 0;
  place.append(...montrees.map((p) => figure(p, adresse.get(p.avant)!, adresse.get(p.apres)!)));
  section.hidden = false;
  return montrees.length;
}
