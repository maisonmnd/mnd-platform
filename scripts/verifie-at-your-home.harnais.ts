/* MAISON MND AT YOUR HOME, EPROUVE — 8 decembre 2026.
   `node scripts/verifie-at-your-home.mjs` ; `--prouve` remet chaque panne.

   « Creer le service a domicile du style Maison MND at your home. Les frais
   de deplacement sont de 15 000 F. Construire les services a la carte at
   your home. » (Yeman.)

     A. LA REGLE PURE (at-your-home-pur) : chez elle par le drapeau ou par la
        prestation, le deplacement une seule fois, le lieu dit, l'adresse,
        les prestations a la carte (ni creation, ni transformation, ni forfait) ;
     B. LE CATALOGUE (SQL) : les deux insert, on conflict, 15 000 F sans
        remise, la categorie masquee des clientes, coherente avec la regle ;
     C. LE TRONE : la fenetre ecrit domicile et la prestation, les lignes
        disent « chez elle », l'adresse au survol ;
     D. LES MESSAGES : le plan ecarte chez elle (confirmation-rdv), rappels-j1
        sans plan, Opale dit le lieu et ne donne pas le chemin de la Maison, la
        ligne du matin dit chez elle ;
     E. LES COPIES serveur identiques, et enregistrees aux deux scripts.
   Sortie ASCII. Aucun nom de cliente : des fiches inventees. */
import { readFileSync } from 'node:fs';
import {
  CATEGORIE_AT_YOUR_HOME_ID, FRAIS_DE_DEPLACEMENT_XOF, NOM_DE_L_OFFRE, SERVICE_DEPLACEMENT_ID,
  adresseDuDomicile, avecLeDeplacement, ditLeLieu, estADomicile, prestationsALaCarteADomicile, raisonHorsDomicile, sansLeDeplacement,
} from '../src/shared/at-your-home-pur';
import { lePlanSuitLaConfirmation } from '../src/shared/plan-apres-la-reservation-pur';
import { ligneDuRendezVous } from '../src/shared/equipe-du-matin-pur';
import { contexteDOpale, type ContexteDOpale } from '../src/shared/opale-pur';

const ascii = (s: string): string => s.replace(/[«»]/g, '"').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e]/g, '?');
let ko = 0;
let vus = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown): void => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  vus += 1;
  if (!ok) ko += 1;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${ascii(nom)}${ok ? '' : ` -> ${ascii(JSON.stringify(obtenu))}`}`);
  if (!ok) console.log(`       attendu ${ascii(JSON.stringify(attendu))}`);
};
/* Les fichiers se lisent depuis la racine du depot ; une panne de --prouve
   peut en poser une copie hors de l'arbre (AYH_PANNE_FICHIER, AYH_PANNE_COPIE). */
const lis = (rel: string): string => {
  const copie = process.env.AYH_PANNE_FICHIER === rel ? process.env.AYH_PANNE_COPIE : undefined;
  return readFileSync(copie ?? rel, 'utf8').replace(/\r\n/g, '\n');
};
const porte = (nom: string, rel: string, ...morceaux: string[]): void => {
  const t = lis(rel);
  dit(`${nom} (${rel})`, [], morceaux.filter((m) => !t.includes(m)));
};
const compte = (t: string, morceau: string): number => t.split(morceau).length - 1;

/* ══ A. LA REGLE PURE ═══════════════════════════════════════════════ */
const DEP = SERVICE_DEPLACEMENT_ID;
dit('A1 les constantes de l offre', ['sv-at-your-home-deplacement', 'cat-at-your-home', 'Maison MND at your home', 15000],
  [DEP, CATEGORIE_AT_YOUR_HOME_ID, NOM_DE_L_OFFRE, FRAIS_DE_DEPLACEMENT_XOF]);
dit('A2 chez elle par le drapeau (meme vide)', [true, true], [estADomicile({ domicile: { adresse: 'Rue des Cocotiers' }, serviceIds: ['a'] }), estADomicile({ domicile: {}, serviceIds: [] })]);
dit('A3 chez elle par la prestation seule', true, estADomicile({ serviceIds: ['a', DEP] }));
dit('A4 a la Maison sans l un ni l autre ; un rendez-vous absent aussi', [false, false, false, false],
  [estADomicile({ serviceIds: ['a'] }), estADomicile({}), estADomicile(null), estADomicile({ domicile: 'oui', serviceIds: 'x' })]);
dit('A5 avecLeDeplacement : une fois, a la fin, idempotent', [['a', 'b', DEP], ['a', DEP, 'b'], [DEP]],
  [avecLeDeplacement(avecLeDeplacement(['a', 'b'])), avecLeDeplacement(['a', DEP, 'b']), avecLeDeplacement([])]);
dit('A6 sansLeDeplacement : idempotent, ne touche pas le reste', [['a', 'b'], ['a', 'b'], []],
  [sansLeDeplacement(['a', DEP, 'b']), sansLeDeplacement(sansLeDeplacement(['a', 'b'])), sansLeDeplacement([DEP])]);
dit('A7 la liste d origine n est pas touchee', ['a'], (() => { const l = ['a']; avecLeDeplacement(l); return l; })());
dit('A8 ditLeLieu : chez elle et l adresse', 'chez elle · Rue des Cocotiers, maison 4', ditLeLieu({ domicile: { adresse: '  Rue des Cocotiers,   maison 4 ' } }));
dit('A9 ditLeLieu : chez elle sans adresse ; rien a la Maison', ['chez elle', 'chez elle', ''],
  [ditLeLieu({ serviceIds: [DEP] }), ditLeLieu({ domicile: {} }), ditLeLieu({ serviceIds: ['a'] })]);
dit('A10 l adresse : celle du rendez-vous d abord, sinon celle de la fiche, sinon rien', ['Rue A', 'Rue B', 'Rue C', ''], [
  adresseDuDomicile({ domicile: { adresse: 'Rue A' } }, { address: 'Rue B' }),
  adresseDuDomicile({ domicile: {} }, { address: 'Rue B' }),
  adresseDuDomicile({ serviceIds: [DEP] }, { adresse: 'Rue C' }),
  adresseDuDomicile({ domicile: {} }, { name: 'Fiche Test', city: 'Cotonou' }),
]);
dit('A11 ditLeLieu lit l adresse de la fiche quand le rendez-vous n en a pas', 'chez elle · Rue B', ditLeLieu({ domicile: {} }, { address: 'Rue B' }));

/* Un petit catalogue invente : les familles de la semence. */
const CATS = [
  { id: 'atl-i-vekpe', parentId: undefined }, { id: 'atl-ii-gbeji' }, { id: 'cat-entre-deux', parentId: 'atl-ii-gbeji' },
  { id: 'atl-iv-finfin' }, { id: 'cat-transformation' }, { id: 'cat-deco-nuance', parentId: 'cat-transformation' },
  { id: 'plt-05' }, { id: 'koko' }, { id: 'home-rituals', produits: true }, { id: 'aca-ini' }, { id: CATEGORIE_AT_YOUR_HOME_ID },
];
const sv = (id: string, categoryId: string, plus: Record<string, unknown> = {}) => ({ id, categoryId, name: id, ...plus });
const CARTE = [
  sv('lavage', 'plt-05'), sv('reprise', 'atl-ii-gbeji'), sv('fidelite', 'cat-entre-deux', { includes: [{ serviceId: 'lavage' }, { serviceId: 'reprise' }] }),
  sv('creation', 'atl-i-vekpe'), sv('restauration', 'atl-iv-finfin'), sv('deco', 'cat-deco-nuance'), sv('devis', 'plt-05', { priceMode: 'devis' }),
  sv('regard', 'plt-05', { consultationAvant: true }), sv('archivee', 'plt-05', { archived: true }), sv('fermee', 'plt-05', { enabled: false }),
  sv('consultation', 'koko'), sv('huile', 'home-rituals'), sv('stage', 'aca-ini'), sv(DEP, CATEGORIE_AT_YOUR_HOME_ID),
];
dit('A12 a la carte chez elle : les soins et la consultation ; ni creation, ni transformation, ni forfait, ni devis, ni restauration, ni regard, ni archivee, ni produit, ni formation, ni le deplacement',
  ['lavage', 'reprise', 'consultation'], prestationsALaCarteADomicile(CARTE, CATS).map((s) => s.id));
dit('A13 la raison dite d une prestation hors domicile', ['une création se fait à la Maison', 'une transformation se fait à la Maison', 'un forfait se compose à la carte chez elle', 'ne se fait pas à domicile', null, null],
  [raisonHorsDomicile(CARTE[3], CATS), raisonHorsDomicile(CARTE[5], CATS), raisonHorsDomicile(CARTE[2], CATS), raisonHorsDomicile(CARTE[6], CATS), raisonHorsDomicile(CARTE[0], CATS), raisonHorsDomicile(CARTE[13], CATS)]);

/* ══ B. LE CATALOGUE ════════════════════════════════════════════════ */
const SQL = 'supabase/catalogue_at_your_home_20261208.sql';
const sql = lis(SQL);
dit('B1 le SQL porte les deux insert et leur on conflict', [1, 1, 2],
  [compte(sql, 'insert into public.catalog_categories'), compte(sql, 'insert into public.catalog_services'), compte(sql, 'on conflict (id) do nothing')]);
porte('B2 la categorie : son identifiant, son nom, masquee des clientes, une racine du plateau', SQL,
  `'id', '${CATEGORIE_AT_YOUR_HOME_ID}'`, `'label', '${NOM_DE_L_OFFRE}'`, "'enabled', false", "'order', 22");
dit('B3 ... sans parent (une racine : le site ne la reserve pas)', false, sql.includes('parentId'));
porte('B4 la prestation : son identifiant, 15 000 F fermes, sans remise, zero minute, sa categorie', SQL,
  `'id', '${DEP}'`, `'priceXof', ${FRAIS_DE_DEPLACEMENT_XOF}`, "'priceMode', 'fixe'", "'sansRemise', true", "'durationMin', 0",
  `'categoryId', '${CATEGORIE_AT_YOUR_HOME_ID}'`, "'code', 'HOME·DEP'", `'name', 'Déplacement · ${NOM_DE_L_OFFRE}'`, "'enClair', 'la Maison vient chez vous'", "'archived', false");
porte('B5 le pourquoi et le repli sont ecrits', SQL, '-- Repli :', `delete from public.catalog_services   where id = '${DEP}';`, `delete from public.catalog_categories where id = '${CATEGORIE_AT_YOUR_HOME_ID}';`);
dit('B6 le seed du depot ne porte ni la categorie ni la prestation (SQL seul, comme les fiches recentes)', [false, false],
  [lis('src/shared/catalog.ts').includes(CATEGORIE_AT_YOUR_HOME_ID), lis('src/shared/catalog-v6.ts').includes(DEP)]);

/* ══ C. LE TRONE ════════════════════════════════════════════════════ */
porte('C1 le rendez-vous porte le champ domicile', 'src/shared/agenda.ts', 'domicile?: { adresse?: string; note?: string };');
const MODALE = 'src/apps/trone/routes/clients/_shared.tsx';
porte('C2 la fenetre : l interrupteur, l adresse prerempli, la prestation qui entre et sort', MODALE,
  'const [chezElle, setChezElle] = useState<boolean>(() => estADomicile(appt));',
  'useState<string>(() => adresseDuDomicile(appt, clients.find(',
  'if (deplacementAuCatalogue) setServiceIds((prev) => avecLeDeplacement(prev));',
  'setServiceIds((prev) => sansLeDeplacement(prev));',
  '{`Chez elle · ${NOM_DE_L_OFFRE}`}', 'placeholder="Adresse"');
dit('C3 la fenetre ecrit domicile sur les deux chemins (modifier, creer)', 2, compte(lis(MODALE), 'domicile: domicileAEcrire,'));
porte('C4 la ligne du rituel dit « chez elle » a un seul endroit, sans enumerer le deplacement', MODALE,
  ".filter((s) => s.id !== SERVICE_DEPLACEMENT_ID).map(nomDuSoinDit)", "return soins ? `${soins} · chez elle` : 'chez elle';");
porte('C5 le Calendrier pose l adresse au survol', 'src/apps/trone/routes/clients/Calendrier.tsx', 'title={ditLeLieu(a) || undefined}');
porte('C6 le Carnet aussi', 'src/apps/trone/routes/clients/Carnet.tsx', 'title={ditLeLieu(a) || undefined}');
dit('C7 la Caisse, l encaissement et les factures ne sont pas touches (lots voisins)', [false, false, false],
  ['src/apps/trone/routes/vente/Caisse.tsx', 'src/shared/encaissement-pur.ts', 'src/apps/trone/routes/vente/Factures.tsx'].map((f) => { try { return lis(f).includes('at-your-home'); } catch { return false; } }));

/* ══ D. LES MESSAGES ════════════════════════════════════════════════ */
/* Le plan : la regle pure, puis son branchement. */
const MAINTENANT = Date.UTC(2026, 11, 8, 9, 0, 0);
const juge = (plus: Partial<Parameters<typeof lePlanSuitLaConfirmation>[0]> = {}) => lePlanSuitLaConfirmation({
  confirmation: { type: 'confirmation', canal: 'whatsapp', statut: 'envoyé', quand: new Date(MAINTENANT - 3 * 60_000).toISOString() },
  rdv: { status: 'confirmé', source: 'trone', date: '2026-12-10', time: '14:00' }, venues: 0, dejaRecu: false,
  dernierEntrantMs: MAINTENANT - 30 * 60_000, maintenantMs: MAINTENANT, calme: false, modele: '', ...plus,
});
dit('D1 le plan part a la Maison, et pas chez elle (la raison dite)', [{ part: true, voie: 'fil-ouvert' }, { part: false, pourquoi: 'écarté : à domicile, la Maison vient chez elle' }],
  [juge(), juge({ aDomicile: true })]);
const CR = 'supabase/functions/confirmation-rdv/index.ts';
porte('D2 confirmation-rdv juge chez elle par la regle recopiee, le push dit « chez vous », la version le dit', CR,
  'aDomicile: estADomicile(c.porteur) || c.tetes.some((t) => estADomicile(t)),',
  /* Depuis le 18 décembre 2026 (le push du foyer vers la payeuse), la tête du push se calcule d'abord (`teteDuPush`) ; « chez vous » suit. */
  '? `${teteDuPush} La Maison vient chez vous${adresseChezElle ? ` (${adresseChezElle})` : \'\'}.`',
  /* La version dit le lot ; un lot plus récent peut passer devant (l'Étoile de l'Avent, 9 décembre 2026). */
  'body: corpsDuPush,', 'corps: corpsDuPush,', "2026-12-08-a · Maison MND at your home", 'domicile?: unknown;');
const RJ = 'supabase/functions/rappels-j1/index.ts';
dit('D3 rappels-j1 ne porte aucun plan pour venir, et sa version dit la relecture', [0, 0, true],
  [compte(lis(RJ), 'plan_pour_venir'), compte(lis(RJ), 'PLAN_DE_LA_MAISON'), lis(RJ).includes("2026-12-08-a · Maison MND at your home")]);
const WA = 'supabase/functions/whatsapp-automate/index.ts';
porte('D4 Opale : le lieu dans son agenda, le chemin de la Maison retenu chez elle, la version', WA,
  '...(ditLeLieu(l.data) ? { lieu: ditLeLieu(l.data) } : {}),',
  'const toutChezElle = rdvs.length > 0 && rdvs.every((r) => !!r.lieu);',
  'if (issue.plan && toutChezElle && !demandeLeCheminWa(textesDuTour)) issue.plan = false;',
  "const VERSION = '2026-12-08-a · Maison MND at your home");
porte('D5 ... la demande explicite du chemin garde son plan (la ligne d avant est intacte)', WA,
  "if (!issue.silence && (demandeLeCheminWa(textesDuTour) || donneLeChemin(issue.texte, String(agenda?.lignes.branche.data?.address ?? '')))) issue.plan = true;");
const ctx: ContexteDOpale = {
  maintenantMs: MAINTENANT, aujourdhui: '2026-12-08', heureDuJour: '10 h', reouverture: null, heures: [], fiches: [], connaitLeLieu: false,
  rdvs: [{ id: 'r1', date: '2026-12-10', time: '14:00', gestes: ['lavage', DEP], statut: 'confirmé', pour: 'f1', lieu: 'chez elle · Rue des Cocotiers' }],
  adresse: 'Ilot 130-F', liens: { catalogue: 'c', creation: 'cr', reparation: 'r' }, paiements: [], offres: [], catalogue: [],
  fil: [], nouveaux: [{ sens: 'entrant', texte: 'Bonjour', quand: '2026-12-08T09:00:00Z' }], nomDe: (x) => x,
};
const consigne = contexteDOpale(ctx);
dit('D6 la consigne d Opale dit le lieu du rendez-vous et interdit l adresse de la Maison pour lui', [true, true, true, false], [
  consigne.includes('à domicile : chez elle · Rue des Cocotiers'),
  consigne.includes('la Maison vient chez elle le'),
  consigne.includes('ne donne ni l’adresse de la Maison ni le plan pour venir'),
  contexteDOpale({ ...ctx, rdvs: [{ ...ctx.rdvs[0], lieu: undefined }] }).includes('À domicile'),
]);
dit('D7 la ligne du matin dit chez elle et l adresse, apres les soins et la main', [
  '8 h 30 · Cliente T. : Reprise, chez elle · Rue des Cocotiers',
  '11 h · Cliente T. : Lavage (Expert), chez elle',
  '8 h 30 · Cliente T. : Reprise',
], [
  ligneDuRendezVous({ minute: 510, qui: 'Cliente T.', prestations: ['Reprise'], maitre: 'Team', lieu: 'chez elle · Rue des Cocotiers' }),
  ligneDuRendezVous({ minute: 660, qui: 'Cliente T.', prestations: ['Lavage'], maitre: 'Expert', lieu: 'chez elle' }),
  ligneDuRendezVous({ minute: 510, qui: 'Cliente T.', prestations: ['Reprise'], maitre: 'Team' }),
]);
const EM = 'supabase/functions/equipe-du-matin/index.ts';
porte('D8 equipe-du-matin : le deplacement ne se dit pas comme un soin, le lieu par la regle recopiee, la version', EM,
  '.filter((id) => id !== SERVICE_DEPLACEMENT_ID)', '...(ditLeLieu(r, f) ? { lieu: ditLeLieu(r, f) } : {}),',
  "2026-12-08-a · Maison MND at your home");

/* ══ E. LES COPIES ══════════════════════════════════════════════════ */
const entre = (src: string, nom: string): string | null => {
  const ouvre = `/* ⟨${nom}⟩ */\n`;
  const i = src.indexOf(ouvre);
  const k = src.indexOf(`\n/* ⟨/${nom}⟩ */`, i);
  return i < 0 || k < 0 ? null : src.slice(i + ouvre.length, k);
};
const original = entre(lis('src/shared/at-your-home-pur.ts'), 'at-your-home');
dit('E1 l original porte ses reperes, sans import ni magasin', [true, false, false], [!!original && original.length > 500, /\bimport\b/.test(original ?? ''), /localStorage|supabase/i.test(original ?? '')]);
for (const f of [CR, WA, EM]) dit(`E2 la copie de at-your-home est identique (${f.split('/')[2]})`, true, entre(lis(f), 'at-your-home') === original);
dit('E3 les copies d Opale, du plan et du matin sont identiques a leur original', [true, true, true], [
  entre(lis(WA), 'opale') === entre(lis('src/shared/opale-pur.ts'), 'opale'),
  entre(lis(CR), 'plan-apres-la-reservation') === entre(lis('src/shared/plan-apres-la-reservation-pur.ts'), 'plan-apres-la-reservation'),
  entre(lis(EM), 'equipe-du-matin') === entre(lis('src/shared/equipe-du-matin-pur.ts'), 'equipe-du-matin'),
]);
porte('E4 le script des copies connait le bloc', 'scripts/terminer-copie-serveur.mjs', "{ bloc: 'at-your-home', source: 'src/shared/at-your-home-pur.ts', cibles: [");
porte('E5 les douze lunes (R8) connaissent l original', 'scripts/verifie-les-douze-lunes.harnais.ts', "'at-your-home': { fichier: 'src/shared/at-your-home-pur.ts', extrait: (s) => entre(s, 'at-your-home') },");

console.log(ko === 0 ? `\nTout passe (${vus} epreuves).` : `\n${ko} ECHEC(S) sur ${vus}.`);
process.exit(ko === 0 ? 0 : 1);
