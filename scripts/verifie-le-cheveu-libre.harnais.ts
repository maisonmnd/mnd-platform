/* LE CHEVEU LIBRE, ÉPROUVÉ — `node scripts/verifie-le-cheveu-libre.mjs`.

   « Les clientes qui n'ont pas de locks, quand elles se connectent sur Ma
   Couronne, devraient juste voir des services du cheveu afro, pas de locks »
   (Yéman, 7 décembre 2026).

   DEUX FAUTES SE PAIERAIENT DEVANT LA CLIENTE : l'Atelier des locks offert à
   une tête qui n'en porte pas, et la carte entière retirée à une cliente dont
   la fiche n'a rien dit. Le harnais tient les deux, puis vérifie que chaque
   écran qui liste des prestations passe par la règle. Sortie ASCII. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  CHEVEU_AU_TRONE, CHEVEU_DIT, catalogueDuCheveu, masqueesParLeCheveu, pourLeCheveuLibre, verdictCheveu,
} from '../src/shared/cheveu-libre-pur';
import type { CatalogCategory } from '../src/shared/catalog';

let ko = 0;
const ascii = (v: unknown): string =>
  (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom} -> ${ascii(obtenu)}`);
  if (!ok) console.log(`       attendu ${ascii(attendu)}`);
};

/* ── A. LE VERDICT : trois réponses ─────────────────────────────── */
dit('A1 sans fiche : inconnu', 'inconnu', verdictCheveu(undefined));
dit('A2 une fiche muette : inconnu', 'inconnu', verdictCheveu({}));
dit('A3 la fiche dit cheveu libre', 'libre', verdictCheveu({ cheveu: 'libre' }));
dit('A4 la fiche dit locks', 'locks', verdictCheveu({ cheveu: 'locks' }));
dit('A5 des locks comptees disent locks', 'locks', verdictCheveu({ lockCount: 240 }));
dit('A6 des locks declarees au tunnel disent locks', 'locks', verdictCheveu({ lockCountDeclare: 150 }));
dit('A7 la naissance de la couronne dit locks', 'locks', verdictCheveu({ crownSince: '2024-03-01' }));
dit('A8 la fiche l emporte sur le comptage (locks defaites)', 'libre', verdictCheveu({ cheveu: 'libre', lockCount: 240 }));
dit('A9 zero lock compte ne dit rien', 'inconnu', verdictCheveu({ lockCount: 0 }));
dit('A10 les deux mots en clair', ['Porte des locks', 'Cheveu libre, sans locks'], [CHEVEU_DIT.locks, CHEVEU_DIT.libre]);
dit('A11 les mots du Trone quand une tete reserve',
  ['Tête à locks', 'Tête afro, cheveu libre', 'Genre non dit'],
  [CHEVEU_AU_TRONE.locks, CHEVEU_AU_TRONE.libre, CHEVEU_AU_TRONE.inconnu]);

/* ── B. LA RÈGLE : l'Atelier se tait, le Studio et le plateau restent ── */
const cat = (id: string, maison?: 'atelier' | 'studio', parentId?: string): CatalogCategory =>
  ({ id, fon: id, label: id, order: 0, enabled: true, maison, parentId } as CatalogCategory);
const CATS: CatalogCategory[] = [
  cat('atl-ii-gbeji', 'atelier'), cat('cat-lavages', undefined, 'atl-ii-gbeji'), cat('cat-soins', undefined, 'atl-ii-gbeji'),
  cat('atl-i-vekpe', 'atelier'),
  cat('stu-b', 'studio'), cat('stu-c', 'studio'), cat('4z5icbhka0'),
  cat('cat-mnd-kids'), cat('plt-70'), cat('aca-ini'),
];
type Sv = { id: string; categoryId: string };
const sv = (id: string, categoryId: string): Sv => ({ id, categoryId });
const SERVICES: Sv[] = [
  sv('lavage', 'cat-lavages'), sv('soin', 'cat-soins'), sv('creation', 'atl-i-vekpe'),
  sv('eveil', 'stu-b'), sv('grand-jour', 'stu-c'), sv('tresses', '4z5icbhka0'),
  sv('kids', 'cat-mnd-kids'), sv('manucure', 'plt-70'), sv('decouverte', 'aca-ini'),
  sv('orpheline', 'cat-inconnue'),
];
const ids = (l: readonly Sv[]) => l.map((s) => s.id);

dit('B1 un lavage (famille de GBEJI, atelier) n est pas pour le cheveu libre', false, pourLeCheveuLibre(sv('lavage', 'cat-lavages'), CATS));
dit('B2 une creation VEKPE non plus', false, pourLeCheveuLibre(sv('creation', 'atl-i-vekpe'), CATS));
dit('B3 le Studio, oui', true, pourLeCheveuLibre(sv('eveil', 'stu-b'), CATS));
dit('B4 le plateau (manucure, Kids, tresses), oui', [true, true, true],
  [pourLeCheveuLibre(sv('manucure', 'plt-70'), CATS), pourLeCheveuLibre(sv('kids', 'cat-mnd-kids'), CATS), pourLeCheveuLibre(sv('tresses', '4z5icbhka0'), CATS)]);
dit('B5 une categorie introuvable ne cache jamais', true, pourLeCheveuLibre(sv('x', 'cat-inconnue'), CATS));

dit('B6 inconnu : tout', ids(SERVICES), ids(catalogueDuCheveu(SERVICES, CATS, 'inconnu')));
dit('B7 locks : tout', ids(SERVICES), ids(catalogueDuCheveu(SERVICES, CATS, 'locks')));
dit('B8 libre : le Studio, le plateau, l Academie, l orpheline ; l Atelier se tait',
  ['eveil', 'grand-jour', 'tresses', 'kids', 'manucure', 'decouverte', 'orpheline'], ids(catalogueDuCheveu(SERVICES, CATS, 'libre')));
dit('B9 libre, la porte ouverte : tout', ids(SERVICES), ids(catalogueDuCheveu(SERVICES, CATS, 'libre', true)));
dit('B10 libre, mais rien que de l Atelier : tout plutot qu un ecran vide',
  ['lavage', 'soin'], ids(catalogueDuCheveu([sv('lavage', 'cat-lavages'), sv('soin', 'cat-soins')], CATS, 'libre')));
dit('B11 combien de cote : trois pour le cheveu libre, zero sinon',
  [3, 0, 0], [masqueesParLeCheveu(SERVICES, CATS, 'libre'), masqueesParLeCheveu(SERVICES, CATS, 'locks'), masqueesParLeCheveu(SERVICES, CATS, 'inconnu')]);
dit('B12 la liste rendue est une copie, jamais l originale', false, catalogueDuCheveu(SERVICES, CATS, 'locks') === SERVICES);
/* « Resserre » (7 décembre, le soir) : une fiche du plateau peut se dire réservée aux locks. */
const essaiDeCalibre = { id: 'essai', categoryId: 'plt-70', reserveLocks: true };
dit('B13 une fiche du plateau reservee aux locks n est pas pour le cheveu libre', false, pourLeCheveuLibre(essaiDeCalibre, CATS));
dit('B14 ... elle sort de la carte du cheveu libre et se compte de cote', [['manucure'], 1],
  [ids(catalogueDuCheveu([sv('manucure', 'plt-70'), essaiDeCalibre], CATS, 'libre')), masqueesParLeCheveu([sv('manucure', 'plt-70'), essaiDeCalibre], CATS, 'libre')]);
dit('B15 ... mais une tete a locks ou inconnue la voit', [2, 2],
  [catalogueDuCheveu([sv('manucure', 'plt-70'), essaiDeCalibre], CATS, 'locks').length, catalogueDuCheveu([sv('manucure', 'plt-70'), essaiDeCalibre], CATS, 'inconnu').length]);

/* ── C. LES BRANCHEMENTS : chaque écran qui liste passe par la règle ── */
const racine = process.env.MND_RACINE ?? process.cwd();
const lis = (rel: string): string => readFileSync(path.join(racine, rel), 'utf8');
const branche = (nom: string, rel: string, ...morceaux: string[]) => {
  const t = lis(rel);
  const manque = morceaux.filter((m) => !t.includes(m));
  dit(`C ${nom} (${rel})`, [], manque);
};
branche('la fiche cliente porte le champ', 'src/shared/clients.ts', "cheveu?: 'locks' | 'libre';");
branche('la prestation porte le drapeau', 'src/shared/catalog.ts', "reserveLocks?: boolean;");
branche('le Catalogue pose et lit le drapeau', 'src/apps/trone/routes/vente/Catalogue.tsx',
  "reserveLocks: !!svc.reserveLocks,", "reserveLocks: svcForm.reserveLocks || undefined,", 'label="Réservée aux têtes à locks"', "'Oui, locks seulement'");
branche('le reglage SQL deplace les tresses et pose le drapeau', 'supabase/reglage_cheveu_libre_tresses_dans_coiffer_20261207.sql',
  "repli_catalog_services_20261207_cheveu_libre", "jsonb_build_object('categoryId', 'stu-a')", "where data->>'categoryId' = '4z5icbhka0'", "jsonb_build_object('reserveLocks', true)");
branche('la fiche du Trone dit sa couronne', 'src/apps/trone/routes/clients/Customers.tsx',
  "import { CHEVEU_DIT, verdictCheveu } from '../../../../shared/cheveu-libre-pur';",
  "patch({ cheveu: client.cheveu === k ? undefined : k })", "{CHEVEU_DIT[k]}");
branche('la modale du rendez-vous filtre et le dit', 'src/apps/trone/routes/clients/_shared.tsx',
  "const verdictCheveuDuRdv = verdictCheveu(teteDuRdv);",
  "catalogueDeLaTete(catalogueDuCheveu(ouvertes, cats, verdictCheveuDuRdv, toutLeCatalogue), verdictKids, toutLeCatalogue)",
  "verdictCheveuDuRdv === 'libre' && misesDeCoteCheveu > 0", "'Revenir au cheveu libre'");
branche('le rendez-vous du foyer filtre tete par tete', 'src/apps/trone/routes/clients/RdvFoyer.tsx',
  "catalogueDuCheveu(", "cats, verdictCheveu(t), toutPour.has(t.id),");
/* Quelle tête réserve — 19 décembre 2026 : le Trône le dit et le pose. */
branche('la modale du rendez-vous dit quelle tete reserve et la pose', 'src/apps/trone/routes/clients/_shared.tsx',
  "function CouronneDeLaTete({ client }: { client?: Client }) {",
  "Quelle tête réserve ?", "CHEVEU_AU_TRONE[k]", "<CouronneDeLaTete client={rdvClient} />",
  "if (verdictCheveu(client) === 'libre') return null;");
/* La question ne se pose plus à une fiche qui a déjà parlé (19 décembre 2026). */
branche('la modale ne pose plus la question quand la fiche a deja dit sa couronne', 'src/apps/trone/routes/clients/_shared.tsx',
  "if (verdict !== 'inconnu' && !change) {", "onClick={() => setChange(true)}>Changer</button>");
branche('le rendez-vous du foyer dit la couronne de chaque tete et la pose', 'src/apps/trone/routes/clients/RdvFoyer.tsx',
  "CHEVEU_AU_TRONE[verdictCheveu(t)]", "'Cheveu afro'", "cheveu: c.cheveu === k ? undefined : k");
branche('le foyer ne pose plus la question quand la tete a deja dit sa couronne', 'src/apps/trone/routes/clients/RdvFoyer.tsx',
  "verdictCheveu(t) !== 'inconnu' && couronneChange !== t.id ?");
branche('la nouvelle fiche demande la couronne et la garde', 'src/apps/trone/routes/clients/Customers.tsx',
  "const [cheveu, setCheveu] = useState<'' | 'locks' | 'libre'>('');", "cheveu: cheveu || undefined,");
branche('le carnet dit le genre de tete qui vient', 'src/apps/trone/routes/clients/Carnet.tsx',
  "trc-rdv__cheveu", "verdictCheveu(c) !== 'inconnu'");
branche('le tunnel de Ma Couronne filtre, pose la question et le dit', 'src/apps/couronne/Booking.tsx',
  "const verdictCheveuServie = verdictCheveu(cible ?? undefined);",
  "catalogueDeLaTete(catalogueDuCheveu(offrables, tousCats, verdictCheveuServie, toutLeCatalogue), verdictKids, toutLeCatalogue)",
  "verdictCheveuServie === 'inconnu' && (", "ditSaCouronne('locks')", "ditSaCouronne('libre')",
  "verdictCheveuServie === 'libre' && misesDeCoteCheveu > 0", "t('Revenir au cheveu libre')");
branche('les forfaits de Ma Couronne filtrent', 'src/apps/couronne/Compose.tsx',
  "catalogueDuCheveu(services, tousCats, verdictCheveuDeLaTete)");
branche('l accueil de Ma Couronne ne recommande pas un soin de locks', 'src/apps/couronne/Tabs.tsx',
  "catalogueDuCheveu(servicesVisibles, cats, verdictCheveu(client))");
branche('le Profil de Ma Couronne la laisse dire', 'src/apps/couronne/Tabs.tsx',
  "const [cheveu, setCheveu] = useState<Cheveu | ''>(client?.cheveu ?? '');",
  "cheveu: cheveu || undefined", "t('Votre couronne')", "t('Cheveu libre')");
/* Sa couronne dès la création du compte — 19 décembre 2026 : le choix de
   l'inscription voyage dans les métadonnées et descend sur la fiche cliente. */
branche('l inscription de Ma Couronne demande la couronne', 'src/apps/couronne/Onboarding.tsx',
  "const [cheveu, setCheveu] = useState<'' | 'locks' | 'libre'>('');",
  "signUpClient(email.trim(), password, nomComplet, cheveu || undefined)",
  "t('Des locks')", "t('Cheveu libre')");
branche('le choix de l inscription se garde avec le compte', 'src/shared/auth.ts',
  "cheveu?: 'locks' | 'libre',", "...(cheveu ? { cheveu } : {})");
branche('la fiche cliente nait avec la couronne dite a l inscription', 'src/apps/couronne/lib.ts',
  "const metaCheveu: 'locks' | 'libre' | undefined =",
  "ensureClient(clientId, session?.user?.email, undefined, metaName, uid, metaCheveu);",
  "...(cheveu && !c.cheveu ? { cheveu } : {})", "...(cheveu ? { cheveu } : {})");
branche('l anglais connait les mots du tunnel', 'src/apps/couronne/i18n/en-booking.ts',
  "'Portez-vous des locks ?'", "'Non, cheveu libre'", "'Revenir au cheveu libre'");
branche('l anglais connait les mots du Profil', 'src/apps/couronne/i18n/en-tabs.ts', "'Des locks'", "'Cheveu libre'");

/* Le mot « cheveu libre » et « Atelier » : jamais de tiret cadratin dans la règle (F16 de la Maison). */
dit('D1 aucun tiret cadratin dans la regle pure', false, lis('src/shared/cheveu-libre-pur.ts').includes('—'));

console.log(ko === 0 ? '\nTout passe.' : `\n${ko} ECHEC(S).`);
process.exit(ko === 0 ? 0 : 1);
