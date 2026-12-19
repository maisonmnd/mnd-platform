/* LA DERNIERE MINUTE, EPROUVEE — 3 decembre 2026.
   `node scripts/verifie-la-derniere-minute.mjs` ; `--prouve` remet chaque panne.

   Un client ecrit a 16 h 43 pour le soir meme (un numero d'essai de l'equipe) :
   Opale lui pose 18 h, puis le perd en cherchant 18 h 30, 17 h 45, 17 h 55.
   Page « La derniere minute » (QhELymhi…), huit cartes validees par Yeman :
     A. LES REGLES PURES : une tete lourde a plus de 300 locks ; finir jusqu'a
        1 h apres la fermeture le jour meme et en decembre ; le jour meme des
        30 min, a la demi-heure ; les voisines au quart d'heure, avant et
        apres, « venez des » jusqu'a 30 min ; la raison du refus en mots ; la
        main passee le jour meme reprise apres 5 min ; l'etat du fil.
     B. LA CONVERSATION REJOUEE, au niveau des outils : chaque heure demandee
        ce soir-la finit par un rendez-vous.
     C. LA FONCTION ET LA BASE, sur la lettre : juger avant de liberer, la
        place rendue si elle est prise entre-temps, jamais la main le jour
        meme, la reprise par le cron, les copies identiques, 0283.
   Sortie en ASCII. */
import { readFileSync } from 'node:fs';
import {
  creneauxLibres, DEPASSEMENT_FERMETURE_MIN, depassementDeLaFermeture, SEUIL_TETE_LOURDE, teteLourde,
} from '../src/shared/agenda-pur';
import {
  ARRIVEE_AVANT_MIN, DANS_L_HEURE_MIN, PAS_DES_VOISINES_MIN, heureDuReportDite, raisonDuRefusDite, suiteDeSaDemande,
} from '../src/shared/a-reprogrammer-pur';
import {
  JOUR_MEME_CONFIRME_MIN, JOUR_MEME_DELAI_MIN, MAIN_NON_PRISE_JOUR_MEME_MS, MAIN_NON_PRISE_MS, OUTILS_D_OPALE,
  consigneDOpale, etatApresOpale, laMainNEstPasPrise, propositionLue,
} from '../src/shared/opale-pur';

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
const lis = (rel: string): string => {
  const copie = process.env.DM_PANNE_FICHIER === rel ? process.env.DM_PANNE_COPIE : undefined;
  return readFileSync(copie ?? rel, 'utf8').replace(/\r\n/g, '\n');
};

/* ══ A. LES REGLES PURES ═════════════════════════════════════════════ */
const JEU = '2026-12-03';
dit('les constantes : 300 locks, 1 h apres la fermeture, 30 min le jour meme, confirme a 15, voisines au quart d heure jusqu a 1 h, venez des jusqu a 30 min, la main a 5 min le jour meme (10 sinon)',
  [300, 60, 30, 15, 15, 60, 30, 300_000, 600_000],
  [SEUIL_TETE_LOURDE, DEPASSEMENT_FERMETURE_MIN, JOUR_MEME_DELAI_MIN, JOUR_MEME_CONFIRME_MIN, PAS_DES_VOISINES_MIN, DANS_L_HEURE_MIN, ARRIVEE_AVANT_MIN, MAIN_NON_PRISE_JOUR_MEME_MS, MAIN_NON_PRISE_MS]);
dit('une tete lourde : plus de 300 locks (150 et 300 n en sont pas)', [false, false, true, true, false], [150, 300, 301, '400', 'abc'].map(teteLourde));
dit('finir apres la fermeture : le jour meme, et tout decembre ; jamais un autre jour ni une date illisible', [60, 60, 0, 60, 0, 0],
  [depassementDeLaFermeture(JEU, JEU), depassementDeLaFermeture('2026-12-15', JEU), depassementDeLaFermeture('2027-01-05', JEU), depassementDeLaFermeture('2026-11-26', '2026-11-26'), depassementDeLaFermeture('2026-11-26', JEU), depassementDeLaFermeture('demain', JEU)]);

/* ══ B. LA CONVERSATION REJOUEE ══════════════════════════════════════
   Jeudi 3 decembre, ouvert 08:00-20:30, deux fauteuils ; chez Team, une
   cliente de 15 h a 18 h (petite tete) ; lui : reprise et lavage, 2 h 20 ;
   il ecrit a 16 h 44. */
const OUVERT = { closed: false, openMin: 8 * 60, closeMin: 20 * 60 + 30 };
const DUREE = 140;
const MAINTENANT = 16 * 60 + 44;
const quinzeHeures = (lourde = false) => [{ maitre: 'Team', debutMin: 15 * 60, dureeMin: 180, ...(lourde ? { lourde: true } : {}) }];
const placesDuSoir = (o: { lourde?: boolean; neuf?: boolean } = {}) => creneauxLibres({
  opening: OUVERT, durationMin: DUREE, occupes: quinzeHeures(!!o.lourde), master: 'Team', capSimultane: 2,
  ...(o.neuf === false
    ? { maintenantMin: MAINTENANT + 60 - 1 }
    : { maintenantMin: MAINTENANT + JOUR_MEME_DELAI_MIN - 1, pasMin: 30, depassementMin: depassementDeLaFermeture(JEU, JEU) }),
  ...(o.lourde ? { lourde: true } : {}),
});
dit('« aujourd hui » a 16 h 44 : quatre places ce soir, des 17 h 30, la derniere finit a 21 h 20', ['17:30', '18:00', '18:30', '19:00'], placesDuSoir());
dit('... avec les regles d avant (une heure d avance, a l heure, finir avant 20 h 30) : 18 h seul', ['18:00'], placesDuSoir({ neuf: false }));
dit('... deux tetes de plus de 300 locks : pas avant la fin de la premiere, 18 h', ['18:00', '18:30', '19:00'], placesDuSoir({ lourde: true }));

/** Le juge d'une heure ce soir-la, tel que le serveur le rend : l'avance du
    jour meme, la fermeture et son depassement, Team qui partage sauf deux
    lourdes. `decembre` faux : un jeudi de novembre, sans depassement. */
const juge = (o: { lourde?: boolean; aujourdhui?: boolean; decembre?: boolean } = {}) => {
  const aujourdhui = o.aujourdhui ?? true;
  const depassement = aujourdhui || (o.decembre ?? true) ? DEPASSEMENT_FERMETURE_MIN : 0;
  const mn = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const libre = (h: string): string[] => {
    const debut = mn(h), fin = debut + DUREE;
    if (aujourdhui && debut < MAINTENANT + JOUR_MEME_DELAI_MIN) return [];
    if (debut < 8 * 60 + 30 || debut >= OUVERT.closeMin || fin > OUVERT.closeMin + depassement) return [];
    if (o.lourde && debut < 18 * 60 && fin > 15 * 60) return [];
    return ['Team'];
  };
  return { libre, auDela: () => null };
};
dit('18 h 30 ce soir : oui (le rituel finit a 20 h 50, la Maison ferme a 20 h 30 : une heure de grace)', { genre: 'son-heure', heure: '18:30', maitres: ['Team'] }, suiteDeSaDemande('18:30', juge()));
dit('17 h 45 ce soir : oui, a cote de la cliente de 15 h (deux tetes, aucune au-dela de 300 locks)', { genre: 'son-heure', heure: '17:45', maitres: ['Team'] }, suiteDeSaDemande('17:45', juge()));
dit('17 h 55 ce soir : oui', 'son-heure', suiteDeSaDemande('17:55', juge()).genre);
dit('17 h 45, deux tetes lourdes : « venez des 17 h 45, votre rituel commence a 18 h »', { genre: 'des-que-libre', heure: '18:00', arrivee: '17:45', maitres: ['Team'] }, suiteDeSaDemande('17:45', juge({ lourde: true })));
dit('17 h 55, deux tetes lourdes : 18 h, un quart d heure rond (jamais 18 h 10)', { genre: 'des-que-libre', heure: '18:00', arrivee: '17:55', maitres: ['Team'] }, suiteDeSaDemande('17:55', juge({ lourde: true })));
dit('17 h 15, deux tetes lourdes : rien jusqu a 17 h 45 ; les voisines, 18 h puis 18 h 15 (16 h 45 et avant sont trop tot)', { genre: 'dans-l-heure', heures: ['18:00', '18:15'] }, suiteDeSaDemande('17:15', juge({ lourde: true })));
dit('18 h 30 un jeudi de novembre, un autre jour : non, et les voisines avant, 18 h, 17 h 45, 17 h 30', { genre: 'dans-l-heure', heures: ['18:00', '17:45', '17:30'] }, suiteDeSaDemande('18:30', juge({ aujourdhui: false, decembre: false })));
dit('a egale distance, la plus tardive d abord', { genre: 'dans-l-heure', heures: ['15:45', '14:15'] },
  suiteDeSaDemande('15:00', { libre: (h) => (['15:45', '14:15'].includes(h) ? ['Team'] : []), auDela: () => null }));
dit('rien dans l heure : au-dela des fauteuils, a son heure puis aux quarts d heure suivants', { genre: 'au-dela', heure: '15:15', maitre: 'Expert' },
  suiteDeSaDemande('15:00', { libre: () => [], auDela: (h) => (h === '15:15' ? 'Expert' : null) }));
dit('la raison en mots : la fermeture, la duree, la derniere heure possible (18 h sans grace, 19 h avec)', [
  `la Maison ferme à ${heureDuReportDite('20:30')} et le rituel dure 2 h 20 : la dernière heure possible ce jour-là est ${heureDuReportDite('18:00')}`,
  `la Maison ferme à ${heureDuReportDite('20:30')} et le rituel dure 2 h 20 : la dernière heure possible ce jour-là est ${heureDuReportDite('19:00')}`,
  'il faut 30 min à la Maison pour préparer la venue', 'la Maison reçoit déjà à cette heure', 'la Maison est fermée ce jour-là',
].map(ascii), [
  raisonDuRefusDite('creneau_hors_ouverture', { fermeture: '20:30', dureeMin: 140, depassementMin: 0 }),
  raisonDuRefusDite('creneau_hors_ouverture', { fermeture: '20:30', dureeMin: 140, depassementMin: 60 }),
  raisonDuRefusDite('creneau_hors_fenetre', { jourMeme: true, delaiMin: 30 }), raisonDuRefusDite('creneau_pris'), raisonDuRefusDite('creneau_ferme'),
].map(ascii));

/* La proposition du jour meme : une demi-heure d'avance, plus une heure. */
const prop = (heure: string) => propositionLue({ pour: 'f1', gestes: ['g1'], date: JEU, heure }, { fiches: ['f1'], connus: new Set(['g1']), aujourdhui: JEU, minutesDuJour: MAINTENANT });
dit('proposer le jour meme : 17 h 15 passe (31 min), 17 h 10 non, et le refus dit la demi-heure', [true, false, true],
  [prop('17:15').ok, prop('17:10').ok, !prop('17:10').ok && /demi-heure/.test(prop('17:10').ok ? '' : (prop('17:10') as { pourquoi: string }).pourquoi)]);

/* La main passee le jour meme : reprise a 5 min, 10 sinon ; un mot de l'equipe la garde. */
const T0 = Date.parse('2026-12-03T15:50:06Z');
const fil = (equipe = false) => [{ sens: 'entrant', quand: '2026-12-03T15:50:01Z' }, ...(equipe ? [{ sens: 'sortant', qui: 'equipe', quand: '2026-12-03T15:52:00Z' }] : [])];
dit('la main passee il y a 6 min : reprise le jour meme, pas un autre jour ; jamais si l equipe a ecrit', [true, false, false], [
  laMainNEstPasPrise({ mainPasseeLe: new Date(T0).toISOString(), fil: fil(), maintenantMs: T0 + 6 * 60_000, jourMeme: true }),
  laMainNEstPasPrise({ mainPasseeLe: new Date(T0).toISOString(), fil: fil(), maintenantMs: T0 + 6 * 60_000 }),
  laMainNEstPasPrise({ mainPasseeLe: new Date(T0).toISOString(), fil: fil(true), maintenantMs: T0 + 6 * 60_000, jourMeme: true }),
]);

/* L'etat du fil : le jour touche se garde, la reprise se note. */
const neuf = { numero: '229', version: 1, etape: 'besoin', depuis: '2026-12-03T15:43:00Z', versionDeLEtape: 1, majLe: '2026-12-03T15:43:00Z', traites: [], panier: {}, ecarts: 0, envois: [] } as unknown as Parameters<typeof etatApresOpale>[0];
const e1 = etatApresOpale(neuf, { issue: { genre: 'parle' }, waIds: ['a'], envois: 1, planEnvoye: false, maintenantMs: T0, derniereMinute: JEU });
const e2 = etatApresOpale(e1, { issue: { genre: 'main', motif: 'question' }, waIds: ['b'], envois: 1, planEnvoye: false, maintenantMs: T0 + 60_000 });
const e3 = etatApresOpale(e2, { issue: { genre: 'parle' }, waIds: [], envois: 1, planEnvoye: false, maintenantMs: T0 + 6 * 60_000, reprise: true });
dit('l etat du fil : le jour touche reste apres la main passee, la reprise s ecrit', [JEU, JEU, undefined, new Date(T0 + 6 * 60_000).toISOString()],
  [e1.opale.derniereMinuteLe, e2.opale.derniereMinuteLe, e2.opale.repriseLe, e3.opale.repriseLe]);

/* La consigne et les outils. */
const consigne = consigneDOpale();
dit('la consigne : le jour meme ne passe jamais la main, deux tetes de plus de 300 locks, une demi-heure, la raison d abord, changer d heure par accommoder', [true, true, true, true, true], [
  consigne.includes('Une demande pour le jour même ne passe JAMAIS la main'),
  consigne.includes('sauf deux têtes de plus de 300 locks'),
  consigne.includes('au moins une demi-heure plus tard'),
  consigne.includes('Jamais « ne peut pas » seul : ne la décourage jamais.'),
  consigne.includes('appelle `accommoder` avec ce rendez-vous (champ « rdv ») et son heure. Sa place actuelle reste à elle tant que la nouvelle n’est pas posée'),
]);
const accommoder = OUTILS_D_OPALE.find((o) => o.name === 'accommoder');
dit('l outil accommoder : la place tenue ne se libere que si la nouvelle est posee ; une demi-heure le jour meme', [true, true],
  [!!accommoder && accommoder.description.includes('Un rendez-vous qu’elle a ne se libère que si la nouvelle place est posée'),
    !!OUTILS_D_OPALE.find((o) => o.name === 'chercher_des_places')?.description.includes('une demi-heure plus tard au plus tôt')]);

/* ══ C. LA FONCTION ET LA BASE ═══════════════════════════════════════ */
const WA = lis('supabase/functions/whatsapp-automate/index.ts');
const DS = lis('supabase/functions/demande-submit/index.ts');
const bloc = (src: string, nom: string): string => {
  const i = src.indexOf(`/* ⟨${nom}⟩ */`), k = src.indexOf(`/* ⟨/${nom}⟩ */`);
  return i < 0 || k < i ? `absent:${nom}` : src.slice(i, k);
};
/* La tête de whatsapp-automate peut avoir avancé depuis (Maison MND at your home, 8 décembre 2026) : au moins h, et le lot nommé.
   Celle de demande-submit aussi (les heures de la venue, 18 décembre 2026) : le lot de la dernière minute reste dans son historique. */
const teteWA = /^const VERSION = '(\d{4}-\d{2}-\d{2}-[a-z]) · /m.exec(WA)?.[1] ?? '';
const teteDS = /^const VERSION = '(\d{4}-\d{2}-\d{2}-[a-z]) · /m.exec(DS)?.[1] ?? '';
dit('les versions : whatsapp-automate 2026-12-03-h au moins (et le lot nomme), demande-submit 2026-12-03-a au moins (et le lot nomme)', [true, true],
  [teteWA >= '2026-12-03-h' && /2026-12-03-h · la derniere minute/.test(WA),
    teteDS >= '2026-12-03-a' && /^const VERSION = '[^'\n]*2026-12-03-a · la derniere minute/m.test(DS)]);
dit('les copies identiques : agenda-pur et place-du-serveur dans les deux fonctions, a-reprogrammer et opale dans Opale', [true, true, true, true, true, true], [
  bloc(WA, 'agenda-pur') === bloc(lis('src/shared/agenda-pur.ts'), 'agenda-pur'), bloc(DS, 'agenda-pur') === bloc(lis('src/shared/agenda-pur.ts'), 'agenda-pur'),
  bloc(WA, 'place-du-serveur') === bloc(lis('src/shared/place-du-serveur.ts'), 'place-du-serveur'), bloc(DS, 'place-du-serveur') === bloc(lis('src/shared/place-du-serveur.ts'), 'place-du-serveur'),
  bloc(WA, 'a-reprogrammer') === bloc(lis('src/shared/a-reprogrammer-pur.ts'), 'a-reprogrammer'), bloc(WA, 'opale') === bloc(lis('src/shared/opale-pur.ts'), 'opale'),
]);
const debutAcc = WA.indexOf('  const accommodeDOpale = async (e: any): Promise<string> => {');
const finAcc = WA.indexOf('  const noteLeRetardDOpale = async', debutAcc);
const ACC = debutAcc > 0 && finAcc > debutAcc ? WA.slice(debutAcc, finAcc) : '';
const branche = ACC.slice(ACC.indexOf("if (typeof e?.rdv === 'string' && e.rdv) {"), ACC.indexOf('const g = gestesLus(e?.gestes, connus);'));
dit('accommoder, un rendez-vous tenu : juge d abord sur l agenda ou sa place est rendue libre, libere seulement si une heure tient, la rend si la place est prise entre-temps', [true, true, true, true], [
  branche.includes("agendaSansLeRdvWa(agenda.agenda, String(r.data.master ?? ''), { date: dAvant.iso, time: dAvant.heure })"),
  branche.indexOf('suiteDeSaDemande(heure, { libre: (h) => libreDOpaleSur(vue0') > 0 && branche.indexOf('suiteDeSaDemande(heure, { libre: (h) => libreDOpaleSur(vue0') < branche.indexOf("metsAReprogrammerWa(sb, r, 'opale', aujourdhui)"),
  branche.includes("if (suite.genre === 'son-heure' || suite.genre === 'des-que-libre' || suite.genre === 'au-dela') {\n        const p = { iso: date, heure: suite.heure };\n        const auDela = suite.genre === 'au-dela' ? suite.maitre : null;\n        if (tenu) {\n          const fait = await metsAReprogrammerWa(sb, r, 'opale', aujourdhui);"),
  (WA.match(/const retour = await reprendsDOpale\(r, dAvant, null\);/g) ?? []).length === 2,
]);
dit('accommoder : « venez des », la raison, sa place d avant dans les boutons, jamais la main le jour meme (l alerte Derniere minute)', [true, true, true, true, true], [
  ACC.includes('votre rituel commence à ${heureDite(debut)}, dès que la Maison est disponible.'),
  ACC.includes('const pourquoi = pourquoiDOpale(date, heure, gestes, lourde, vue0);') && ACC.includes('const pourquoi = pourquoiDOpale(date, heure, g.ids, lourde);'),
  ACC.includes("const saPlace: PlaceDuReport[] = !tenu && dAvant.iso >= aujourdhui && libreDOpale(dAvant.iso, dAvant.heure, gestes, lourde).length > 0 ? [dAvant] : [];"),
  (ACC.match(/issue\.alerte = alerteDeLaDerniereMinute\(prenomPourAlerte, heure, pourquoi\);/g) ?? []).length === 4,
  ACC.includes("...(arrivee ? { arrivee } : {})") && WA.includes("...(a.arrivee ? { arriveeAnnoncee: a.arrivee } : {}),"),
]);
dit('le toucher d une place pour un rendez-vous tenu : juge d abord, libere si la place tient, rendue si elle est prise', [true, true], [
  WA.includes("if (libreDOpaleSur(vue0, p.iso, p.heure, gestesDuRdvWa(r), lourdeDuRdvLuWa(r, fiches)).length === 0) {\n          issue.texte = `Cette place vient d’être prise${virgule(appel)} ; votre rendez-vous de ${placeDite(dAvant)} vous reste réservé."),
  WA.includes("if (await metsAReprogrammerWa(sb, r, 'opale', aujourdhui) === 'non') return false;\n        await rafraichisLeJour(sb, agenda, p.iso, vue.oublie);\n        tenu = true;"),
]);
dit('le jour meme garde la main (motif question), et se marque sur le fil (accommoder, chercher, proposer, le retard)', [true, true, true, true, true, true], [
  WA.includes("if (derniereMinute && motif === 'question') {"),
  WA.includes("let derniereMinute = String((fil as { opale?: EtatDOpale } | null)?.opale?.derniereMinuteLe ?? '') === aujourdhui;"),
  WA.includes('if (date === aujourdhui) derniereMinute = true;'), WA.includes('if (souhaitLu(e ?? {}).jour === aujourdhui) derniereMinute = true;'),
  WA.includes('if (p.date === aujourdhui) derniereMinute = true;'), WA.includes("if (nom === 'noter_un_retard') { derniereMinute = true; return noteLeRetardDOpale(e); }"),
]);
dit('la main passee le jour meme : reprise a 5 min au message suivant, et par le cron sans message (une fois par main)', [true, true, true, true, true], [
  WA.includes("const jourMeme = String((fil as { opale?: EtatDOpale } | null)?.opale?.derniereMinuteLe ?? '') === jourDeCotonou(ms) || !!o.repriseDeLaMain;"),
  WA.includes('if (!filAvant || !laMainNEstPasPrise({ mainPasseeLe: passeeLe, fil: filAvant, maintenantMs: ms, jourMeme })) {'),
  WA.includes("repriseDeLaMain: true }, docs, reglage, maison, 1);") && WA.includes('if (op.repriseLe && Date.parse(op.repriseLe) >= Date.parse(passeeLe)) continue;'),
  WA.includes('if (!filLu || !laMainNEstPasPrise({ mainPasseeLe: passeeLe, fil: filLu, maintenantMs: ms, jourMeme: true })) continue;'),
  WA.includes('if (o.repriseDeLaMain && !laMainEstPassee) return { pris: false };') && WA.includes('...(o.repriseDeLaMain ? { reprise: true } : {}),') && WA.includes('...(derniereMinute ? { derniereMinute: aujourdhui } : {}),'),
]);
dit('les places du jour a la demi-heure, et la fermeture avec sa grace dans les trois juges de la fonction', [true, 3], [
  WA.includes('pasMin: PAS_DU_JOUR_MEME_MIN, depassementMin: depassementDeLaFermeture(iso, iso),'),
  (WA.match(/depassementDeLaFermeture\(p\.date, jourDeCotonou\(ms\)\)/g) ?? []).length,
]);

const SQL = lis('supabase/migrations/0283_la_derniere_minute.sql');
const sansCommentaires = SQL.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
dit('0283 : plus de 300 locks, quinze minutes au verrou (pose et reprise), deux places des deux fauteuils, le cron toutes les cinq minutes, rien d efface, une transaction', [true, 2, true, true, false, true], [
  SQL.includes('then btrim(p)::numeric > 300 else false end') && !SQL.includes('>= 150'),
  (SQL.match(/::int \+ 15\)/g) ?? []).length,
  SQL.includes('>= 2\n           then 2'),
  SQL.includes("cron.schedule('opale-relances', '*/5 7-19 * * *',"),
  /\b(drop\s+table|drop\s+schema|truncate|delete\s+from|drop\s+column)\b/i.test(sansCommentaires),
  /^begin;$/m.test(SQL) && /^commit;$/m.test(SQL),
]);

console.log(`\n${vus - ko}/${vus}`);
if (ko) process.exit(1);
