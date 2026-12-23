/* DEPUIS QUAND ?, ÉPROUVÉ — `node scripts/verifie-depuis-quand.mjs`.

   23 décembre 2026 (Yéman : « rajouter deux rubriques dans les questions ») :
   le dernier lavage et les résidus (le détox se propose), la dernière reprise
   de racines (plus de huit semaines : 10 000 F de plus sur la reprise, par la
   fiche du catalogue que le serveur pose). Ce banc tient :
     ① les règles pures (shared/depuis-quand-pur) sur les noms du vrai
       catalogue : qui est un lavage, une reprise, un détox ; les questions ;
       la lecture sans rien croire ; le détox conseillé ; la majoration ; le
       supplément une fois, à la fin, jamais depuis la page ; les mots pour le
       Trône ;
     ② la copie du bloc dans demande-submit, identique à l'original, et le
       script des copies qui la connaît ;
     ③ le branchement du serveur : le supplément retiré à l'entrée, posé APRÈS
       le verdict et AVANT les noms, le code et la pose ; les réponses dans
       `reponses` de la demande, dans la note et dans le fil ; la version ;
     ④ le branchement de la page : la charge `depuisQuand`, le jour qui attend
       les réponses, la ligne du supplément dans le total, les pastilles ;
     ⑤ le SQL de la fiche : son identifiant, sa catégorie, son prix, zéro
       minute, un nom sans « SÍNSIN », rejouable ;
     ⑥ des pannes plantées EN MÉMOIRE dans ces textes, chacune criée.
   Tout est inventé. Sortie ASCII : la console de Windows. */
import { readFileSync } from 'node:fs';
import {
  CHOIX_DE_LA_REPRISE, CHOIX_DES_RESIDUS, CHOIX_DU_LAVAGE, DETOX_ID, SEMAINES_AVANT_LA_MAJORATION, SEMAINES_AVANT_LE_DETOX,
  SUPPLEMENT_REPRISE_ID, SUPPLEMENT_REPRISE_XOF, ceQuElleADit, depuisQuandRepondu, detoxAProposer, detoxConseille, estUnDetox,
  estUnLavage, estUneReprise, gestesAvecLeSupplement, lectureDuDepuisQuand, majorationDeLaReprise, noteDuTemps, questionsAPoser,
  supplementAuCatalogue,
} from '../src/shared/depuis-quand-pur';
import { estUnSinsin } from '../src/shared/agenda-pur';

let n = 0;
let ko = 0;
let koDits = 0;
const ascii = (v: unknown): string =>
  (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; koDits++; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${ascii(obtenu)}\n       attendu ${ascii(attendu)}`}`);
};
const lf = (f: string): string => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const sansCommentaires = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/* ── ① LES RÈGLES PURES, SUR LES NOMS DU VRAI CATALOGUE ─────────────────── */
const LAVAGE = { id: 'sv-plt-05-ess-c', name: 'KLƆKLƆ™ Essentiel · Le Souffle' };
const LAVAGE_PRODUIT = { id: 'sv-dds-shp-e', name: 'KLƆKLƆ™ avec votre produit · shampoing apporté' };
const REPRISE_E = { id: 'sv-atl-ii-e', name: 'SÍNSIN™ Essentiel · La Reprise' };
const REPRISE_L = { id: 'sv-atl-ii-l', name: 'SÍNSIN™ Signature · La Reprise Longue Durée' };
const REPRISE_KIDS = { id: 'sv-kids-sinsin', name: 'SÍNSIN™ Kids · La Reprise' };
const LAVAGE_KIDS = { id: 'sv-kids-kloklo', name: 'KLƆKLƆ™ Kids · Le Souffle · shampoing et lavage' };
const EXPRESS = { id: 'sv-venue-gbeji-exp', name: 'Rituel Express · lavage et retouche' };
const FIDELITE = { id: 'sv-forfait-gbeji-fidelite', name: 'Rituel Fidélité 20 % · lavage KLƆKLƆ™ Essentiel + reprise SÍNSIN™ longue durée' };
const RETOUCHE = { id: 'sv-retouches-post-reprise', name: 'La Retouche' };
const DETOX = { id: DETOX_ID, name: 'WÈWÈ™ · Détox & Purification' };
const DETOX_PRODUIT = { id: 'sv-dds-dec', name: 'WÈWÈ™ avec votre produit · décapant apporté' };
const DEUX_EN_UN = { id: 'sv-forfait-sv-plt-60-wd-c', name: 'WÈWÈ™ + DÀNDÀN™ · le soin 2 en 1' };
const HYDRA = { id: 'sv-plt-10-m', name: 'DÀNDÀN™ · Hydratation' };
const SUPPLEMENT = { id: SUPPLEMENT_REPRISE_ID, name: 'Repousse de plus de 8 semaines' };

dit('R1 un lavage se reconnait a KLOKLO ou a « lavage », pas Kids', [true, true, true, true, false, false, false],
  [estUnLavage(LAVAGE), estUnLavage(LAVAGE_PRODUIT), estUnLavage(EXPRESS), estUnLavage(FIDELITE), estUnLavage(LAVAGE_KIDS), estUnLavage(REPRISE_E), estUnLavage(HYDRA)]);
dit('R2 une reprise se reconnait a SINSIN ou a « reprise », pas Kids, pas la retouche, jamais le supplement', [true, true, true, false, false, false, false],
  [estUneReprise(REPRISE_E), estUneReprise(REPRISE_L), estUneReprise(FIDELITE), estUneReprise(REPRISE_KIDS), estUneReprise(RETOUCHE), estUneReprise(EXPRESS), estUneReprise(SUPPLEMENT)]);
dit('R3 un detox se reconnait a WEWE ou a « detox »', [true, true, true, false], [estUnDetox(DETOX), estUnDetox(DETOX_PRODUIT), estUnDetox(DEUX_EN_UN), estUnDetox(HYDRA)]);
dit('R4 un nom ecrit sans ses signes se reconnait encore', [true, true], [estUnLavage({ id: 'x', name: 'Kloklo essentiel' }), estUneReprise({ id: 'y', name: 'Sinsin signature' })]);
dit('R5 le detox a proposer : celui de la Maison d abord, sinon un detox sans produit ni autre soin, sinon n importe lequel, sinon rien',
  [DETOX_ID, DEUX_EN_UN.id, DETOX_PRODUIT.id, null],
  [detoxAProposer([DETOX_PRODUIT, DETOX, HYDRA])?.id ?? null, detoxAProposer([DETOX_PRODUIT, DEUX_EN_UN])?.id ?? null, detoxAProposer([HYDRA, DETOX_PRODUIT])?.id ?? null, detoxAProposer([HYDRA, LAVAGE])]);
dit('R6 les questions qu appellent les gestes', [{ lavage: true, reprise: false }, { lavage: false, reprise: true }, { lavage: true, reprise: true }, { lavage: false, reprise: false }],
  [questionsAPoser([LAVAGE, HYDRA]), questionsAPoser([REPRISE_L]), questionsAPoser([LAVAGE, REPRISE_E]), questionsAPoser([HYDRA, DETOX])]);
dit('R7 la lecture ne croit rien : trois mots connus, rien d autre', [{ lavage: 'plus-de-6', residus: 'oui', reprise: 'plus-de-8' }, {}, {}, { reprise: '6-a-8' }],
  [lectureDuDepuisQuand({ lavage: 'plus-de-6', residus: 'oui', reprise: 'plus-de-8', autre: 1 }), lectureDuDepuisQuand('plus-de-8'), lectureDuDepuisQuand({ lavage: 'PLUS-DE-6', reprise: 9 }), lectureDuDepuisQuand({ reprise: '6-a-8', residus: 'peut-etre' })]);
dit('R8 les questions posees attendent leurs reponses ; sans question, rien n attend', [true, false, false, true, true],
  [depuisQuandRepondu({ lavage: false, reprise: false }, {}), depuisQuandRepondu({ lavage: true, reprise: false }, { lavage: 'moins-de-6' }),
    depuisQuandRepondu({ lavage: false, reprise: true }, { lavage: 'moins-de-6', residus: 'non' }), depuisQuandRepondu({ lavage: true, reprise: false }, { lavage: 'ne-sait-plus', residus: 'ne-sait-pas' }),
    depuisQuandRepondu({ lavage: true, reprise: true }, { lavage: 'plus-de-6', residus: 'non', reprise: 'plus-de-8' })]);
dit('R9 le detox se conseille : plus de six semaines, ou des residus', [true, true, false, false, false],
  [detoxConseille({ lavage: 'plus-de-6', residus: 'non' }), detoxConseille({ lavage: 'moins-de-6', residus: 'oui' }), detoxConseille({ lavage: 'moins-de-6', residus: 'non' }), detoxConseille({ lavage: 'ne-sait-plus', residus: 'ne-sait-pas' }), detoxConseille({})]);
dit('R10 la reprise se majore : une reprise choisie ET plus de huit semaines ; 6 a 8, moins de 6, je ne sais plus : le prix de la base', [true, false, false, false, false],
  [majorationDeLaReprise(true, { reprise: 'plus-de-8' }), majorationDeLaReprise(false, { reprise: 'plus-de-8' }), majorationDeLaReprise(true, { reprise: '6-a-8' }), majorationDeLaReprise(true, { reprise: 'moins-de-6' }), majorationDeLaReprise(true, { reprise: 'ne-sait-plus' })]);
dit('R11 les seuils dits', [6, 8, 10000], [SEMAINES_AVANT_LE_DETOX, SEMAINES_AVANT_LA_MAJORATION, SUPPLEMENT_REPRISE_XOF]);
dit('R12 le supplement : jamais depuis la page, une seule fois, a la fin', [['a', 'b'], ['a', 'b', SUPPLEMENT_REPRISE_ID], ['a', 'b', SUPPLEMENT_REPRISE_ID], ['a']],
  [gestesAvecLeSupplement(['a', SUPPLEMENT_REPRISE_ID, 'b'], false), gestesAvecLeSupplement(['a', 'b'], true), gestesAvecLeSupplement([SUPPLEMENT_REPRISE_ID, 'a', 'b'], true), gestesAvecLeSupplement(['a'], false)]);
dit('R13 le supplement au catalogue : present, vivant, avec un prix', [true, false, false, false],
  [supplementAuCatalogue([{ id: SUPPLEMENT_REPRISE_ID, data: { priceXof: 10000 } }]), supplementAuCatalogue([{ id: SUPPLEMENT_REPRISE_ID, data: { priceXof: 10000, archived: true } }]),
    supplementAuCatalogue([{ id: SUPPLEMENT_REPRISE_ID, data: { priceXof: 0 } }]), supplementAuCatalogue([{ id: 'autre', data: { priceXof: 10000 } }])]);
const lignes = ceQuElleADit({ questions: { lavage: true, reprise: true }, dit: { lavage: 'plus-de-6', residus: 'oui', reprise: 'plus-de-8' }, detoxPris: false, majore: true });
dit('R14 ce qu elle a dit, en lignes pour le Trone', [['Dernier lavage', 'Plus de 6 semaines'], ['Résidus', 'Oui'], ['Détox', 'Conseillé, pas ajouté'], ['Dernière reprise', 'Plus de 8 semaines · reprise majorée']], lignes);
dit('R15 le detox ajoute se dit ; la reprise non majoree ne dit rien de plus ; une question non posee n ecrit rien', [
  [['Dernier lavage', 'Moins de 6 semaines'], ['Résidus', 'Oui'], ['Détox', 'Conseillé, ajouté']],
  [['Dernière reprise', '6 à 8 semaines']],
  [],
], [
  ceQuElleADit({ questions: { lavage: true, reprise: false }, dit: { lavage: 'moins-de-6', residus: 'oui', reprise: 'plus-de-8' }, detoxPris: true, majore: false }),
  ceQuElleADit({ questions: { lavage: false, reprise: true }, dit: { lavage: 'plus-de-6', residus: 'oui', reprise: '6-a-8' }, detoxPris: false, majore: false }),
  ceQuElleADit({ questions: { lavage: false, reprise: false }, dit: { lavage: 'plus-de-6', reprise: 'plus-de-8' }, detoxPris: false, majore: true }),
]);
dit('R16 la note en une phrase, sans majuscule aux reponses', 'Dernier lavage : plus de 6 semaines · Résidus : oui · Détox : conseillé, pas ajouté · Dernière reprise : plus de 8 semaines · reprise majorée', noteDuTemps(lignes));
dit('R17 les pastilles : trois, trois et quatre, « je ne sais » toujours en dernier', [3, 3, 4, 'ne-sait-plus', 'ne-sait-pas', 'ne-sait-plus'],
  [CHOIX_DU_LAVAGE.length, CHOIX_DES_RESIDUS.length, CHOIX_DE_LA_REPRISE.length, CHOIX_DU_LAVAGE[2][0], CHOIX_DES_RESIDUS[2][0], CHOIX_DE_LA_REPRISE[3][0]]);
dit('R18 le nom du supplement n est pas un SINSIN (le verrou et les maitres le lisent au nom)', false, estUnSinsin(SUPPLEMENT.name));

/* ── ② LA COPIE DU BLOC ─────────────────────────────────────────────────── */
const entre = (src: string, nom: string): string | null => {
  const ouvre = `/* ⟨${nom}⟩ */\n`;
  const i = src.indexOf(ouvre);
  const k = src.indexOf(`\n/* ⟨/${nom}⟩ */`, i);
  return i < 0 || k < 0 ? null : src.slice(i + ouvre.length, k);
};
const PUR = lf('src/shared/depuis-quand-pur.ts');
const DS = lf('supabase/functions/demande-submit/index.ts');
const original = entre(PUR, 'depuis-quand');
dit('C1 le bloc existe, sans import ni magasin', [true, false], [!!original, /^\s*import |from '\.|localStorage|supabase/m.test(original ?? 'import ')]);
dit('C2 la copie de demande-submit est identique a l original', true, !!original && entre(DS, 'depuis-quand') === original);
dit('C3 le script des copies connait le bloc', true, lf('scripts/terminer-copie-serveur.mjs').includes("{ bloc: 'depuis-quand', source: 'src/shared/depuis-quand-pur.ts', cibles: ['supabase/functions/demande-submit/index.ts'] }"));

/* ── ③ LE SERVEUR ───────────────────────────────────────────────────────── */
const DSC = sansCommentaires(DS);
const ordre = (src: string, morceaux: string[]): boolean => {
  let depuis = -1;
  for (const m of morceaux) { const i = src.indexOf(m, depuis + 1); if (i < 0) return false; depuis = i; }
  return true;
};
dit('S1 la page n impose jamais le supplement : retire a l entree de serviceIds', true, DSC.includes(".map((x) => texte(x, 60)).filter(Boolean).filter((x) => x !== SUPPLEMENT_REPRISE_ID)"));
dit('S2 ses reponses sont relues sans rien croire', true, DSC.includes('const depuisQuand = lectureDuDepuisQuand(d.depuisQuand);'));
dit('S3 le supplement se pose APRES le verdict de la place, AVANT les noms des gestes, le code, l acompte et la pose', true, ordre(DSC, [
  "const verdict = await laPlaceDemandee({ branche: branche.ligne, serviceIds, date, time, telephone, lockCount });",
  "questionsDuTemps = questionsAPoser(serviceIds.map((sid) => ({ id: sid, name: verdict.catalogue.find((x) => x.id === sid)?.data?.name })));",
  'majore = majorationDeLaReprise(questionsDuTemps.reprise, depuisQuand) && supplementAuCatalogue(verdict.catalogue);',
  'if (majore) serviceIds.push(SUPPLEMENT_REPRISE_ID);',
  'nomsDesGestes = serviceIds.map(',
  'duCode = remiseDuCode({ code: codeEcrit, serviceIds,',
  'acompteXof = acompteDesGestes(serviceIds.map(',
  "await admin.rpc('pose_si_libre', { p_rdv: appt, p_maitres: maitresLibres })",
]));
dit('S4 les reponses vont au Trone dans « reponses » de la demande, et la phrase du temps dans le fil et la note', [true, 2], [
  DSC.includes('...(lignesDuTemps.length ? { reponses: lignesDuTemps } : {}),'), (DSC.match(/\n\s+noteDuTemps\(lignesDuTemps\),\n/g) ?? []).length,
]);
dit('S5 le detox pris se lit sur les gestes poses', true, DSC.includes("detoxPris: serviceIds.some((sid) => estUnDetox({ id: sid, name: catalogueLu.find((x) => x.id === sid)?.data?.name }))"));
dit('S6 la version le dit', true, /^const VERSION = '2026-12-23-a · depuis quand \? /m.test(DS));

/* ── ④ LA PAGE ──────────────────────────────────────────────────────────── */
const RES = lf('src/apps/revelateur/ilots/Reserver.tsx');
const RESC = sansCommentaires(RES);
dit('P1 la page lit les regles du module pur, jamais les siennes', [true, false], [
  RES.includes("} from '../../../shared/depuis-quand-pur';"), /plus-de-8|plus-de-6/.test(RESC.replace(/'ne-sait-plus'/g, '')),
]);
dit('P2 le jour attend les reponses des questions posees', true, RESC.includes('const pret = choisi && (!assistant || repondu) && leTempsRepondu;'));
dit('P3 le supplement est une ligne de plus dans le total, au prix du catalogue, le repli sans lui', [true, true], [
  RESC.includes('...(majore ? [{ id: SUPPLEMENT_REPRISE_ID, prixXof: supplementXof, ferme: true }] : []),'),
  RESC.includes('const supplementXof = (ficheDuSupplement ? prixFerme(ficheDuSupplement) : 0) || SUPPLEMENT_REPRISE_XOF;'),
]);
dit('P4 la charge envoyee porte depuisQuand, et jamais le supplement dans serviceIds', [true, false], [
  RESC.includes('depuisQuand: {') && RESC.includes("...(questionsDuTemps.lavage ? { lavage: depuisQuand.lavage, residus: depuisQuand.residus } : {}),") && RESC.includes("...(questionsDuTemps.reprise ? { reprise: depuisQuand.reprise } : {}),"),
  /setServiceIds\([^)]*SUPPLEMENT_REPRISE_ID/.test(RESC),
]);
dit('P5 les trois questions en pastilles, le detox d un toucher, la repousse fondue dans le prix de la reprise (pas de ligne a part)', [true, true, true, true, true, true, false], [
  RESC.includes('CHOIX_DU_LAVAGE.map(([v, t]) =>'), RESC.includes('CHOIX_DES_RESIDUS.map(([v, t]) =>'), RESC.includes('CHOIX_DE_LA_REPRISE.map(([v, t]) =>'),
  RESC.includes('onClick={() => basculerLeGeste(leDetox.id)}'), RESC.includes('const enPlus = (s: PrestationPublique): number => (majore && estUneReprise(s) ? supplementXof : 0);'),
  RES.includes('<p className="sur">Depuis quand ?</p>'), RESC.includes('panier__ligne--supplement'),
]);
/* « Les clientes n'aiment pas le mot supplément, ce n'est pas vendeur » (Yéman,
   23 décembre 2026) : aucun texte de la page ne le dit ; les identifiants du
   code (SUPPLEMENT_REPRISE_ID, supplementXof...) ne sont pas des textes. */
const RESC_TEXTES = RESC.replace(/SUPPLEMENT_REPRISE_(ID|XOF)|supplementXof|ficheDuSupplement|nomDuSupplement|supplementAuCatalogue/g, '');
dit('P5b la cliente ne lit jamais « supplement » ; elle lit « repousse » et le prix de la reprise majoree', [false, true, true, true], [
  /suppl[ée]ment/i.test(RESC_TEXTES),
  RESC.includes("...(majore ? ['repousse de plus de 8 semaines'] : [])].join(' · ')"),
  RESC.includes('repousse de plus de {SEMAINES_AVANT_LA_MAJORATION} semaines</small>'),
  RESC.includes('prixDit(laReprise, devise, ctx, supplementXof)') && RESC.includes('prixDit(s, devise, ctx, enPlus(s))') && RESC.includes('fmtMoney(netDe(s.id) + enPlus(s), devise)'),
]);
dit('P6 le bloc des questions precede « Votre venue » et ne parait pas tant que le calibre se demande', true,
  ordre(RESC, ['{choisi && !demandeLeCalibre && (!assistant || repondu) && (questionsDuTemps.lavage || questionsDuTemps.reprise) && (', '<p className="sur">Votre venue</p>']));
dit('P7 l ecran « c est reserve » nomme la repousse', true, RESC.includes("gestes: [...choisies.map((s) => s.name), ...(majore ? [nomDuSupplement] : [])],"));
const CSS = lf('src/apps/revelateur/revelateur.css');
dit('P8 les styles : le conseil en filet cuivre pointille (rayon 6), plus de ligne a part', [true, true, false],
  [CSS.includes('.conseil-du-site { display: grid;'), CSS.includes('border: 1px dashed var(--accent); border-radius: 6px; }'), CSS.includes('.panier__ligne--supplement')]);

/* ── ⑤ LE SQL DE LA FICHE ───────────────────────────────────────────────── */
const SQL = lf('supabase/catalogue_reprise_apres_8_semaines_20261223.sql');
dit('Q1 la fiche : son identifiant, sa categorie, 10 000 F fermes, zero minute, rejouable (le nom se renomme, le prix reste)', [true, true, true, true, true, true], [
  SQL.includes("values ('sv-reprise-apres-8-semaines', null, jsonb_build_object("), SQL.includes("'categoryId', 'sup',"),
  SQL.includes("'priceXof', 10000,"), SQL.includes("'durationMin', 0))"), SQL.includes("'priceMode', 'fixe',"), SQL.includes('on conflict (id) do update') && SQL.includes("jsonb_build_object('name', excluded.data->>'name', 'enClair', excluded.data->>'enClair')"),
]);
const nomSql = /'name', '([^']+)'/.exec(SQL)?.[1] ?? '';
dit('Q2 son nom est celui du module, sans SINSIN, et le code SUP·41', [SUPPLEMENT.name, false, true], [nomSql, estUnSinsin(nomSql), SQL.includes("'code', 'SUP·41',")]);
dit('Q3 l identifiant du SQL est celui du module', true, SQL.includes(`'${SUPPLEMENT_REPRISE_ID}'`) && SUPPLEMENT_REPRISE_ID === 'sv-reprise-apres-8-semaines');

/* ── ⑥ LES PANNES PLANTÉES ──────────────────────────────────────────────── */
let pannes = 0;
let criees = 0;
const panne = (nom: string, texte: string, plante: (s: string) => string, juge: (s: string) => boolean) => {
  pannes++;
  const casse = plante(texte);
  const vue = casse === texte ? false : !juge(casse);
  if (vue) criees++; else { ko++; process.exitCode = 1; }
  console.log(`${vue ? 'OK   ' : 'ECHEC'} panne ${nom}${vue ? '' : ' : pas criee'}`);
};
panne('le supplement envoye par la page passerait', DSC, (s) => s.replace(".filter(Boolean).filter((x) => x !== SUPPLEMENT_REPRISE_ID)", '.filter(Boolean)'),
  (s) => s.includes(".map((x) => texte(x, 60)).filter(Boolean).filter((x) => x !== SUPPLEMENT_REPRISE_ID)"));
panne('le supplement pose apres les noms des gestes', DSC,
  (s) => s.replace('if (majore) serviceIds.push(SUPPLEMENT_REPRISE_ID);\n', '').replace('duCode = remiseDuCode({ code: codeEcrit, serviceIds,', 'if (majore) serviceIds.push(SUPPLEMENT_REPRISE_ID);\n    duCode = remiseDuCode({ code: codeEcrit, serviceIds,'),
  (s) => s.includes('if (majore) serviceIds.push(SUPPLEMENT_REPRISE_ID);') && s.indexOf('if (majore) serviceIds.push(SUPPLEMENT_REPRISE_ID);') < s.indexOf('nomsDesGestes = serviceIds.map('));
panne('les reponses oubliees sur la demande', DSC, (s) => s.replace('...(lignesDuTemps.length ? { reponses: lignesDuTemps } : {}),\n', ''), (s) => s.includes('...(lignesDuTemps.length ? { reponses: lignesDuTemps } : {}),'));
panne('le jour s ouvre sans les reponses', RESC, (s) => s.replace('const pret = choisi && (!assistant || repondu) && leTempsRepondu;', 'const pret = choisi && (!assistant || repondu);'),
  (s) => s.includes('const pret = choisi && (!assistant || repondu) && leTempsRepondu;'));
panne('le total oublie le supplement', RESC, (s) => s.replace('...(majore ? [{ id: SUPPLEMENT_REPRISE_ID, prixXof: supplementXof, ferme: true }] : []),\n', ''),
  (s) => s.includes('...(majore ? [{ id: SUPPLEMENT_REPRISE_ID, prixXof: supplementXof, ferme: true }] : []),'));
panne('la copie du bloc derive', DS, (s) => s.replace("export const SEMAINES_AVANT_LA_MAJORATION = 8;", "export const SEMAINES_AVANT_LA_MAJORATION = 7;"), (s) => entre(s, 'depuis-quand') === original);
panne('la fiche du SQL change de prix', SQL, (s) => s.replace("'priceXof', 10000,", "'priceXof', 12000,"), (s) => s.includes("'priceXof', 10000,"));
panne('la fiche du SQL se nomme SINSIN', SQL, (s) => s.replace("'name', 'Repousse de plus de 8 semaines'", "'name', 'SÍNSIN™ · repousse 8 semaines'"), (s) => !estUnSinsin(/'name', '([^']+)'/.exec(s)?.[1] ?? ''));

console.log(`\n${n - koDits}/${n} epreuves tenues ; ${criees} pannes criees sur ${pannes}.`);
if (ko > 0) { console.log(`ECHEC : ${ko} en echec.`); process.exitCode = 1; } else console.log('Tout tient.');
