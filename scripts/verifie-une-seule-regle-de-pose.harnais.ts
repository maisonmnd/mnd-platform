/* UNE SEULE REGLE DE POSE AU COMPTOIR, EPROUVEE — 1er decembre 2026.
   `node scripts/verifie-une-seule-regle-de-pose.mjs` (et `--prouve`).

   « Plus de double reservation depuis le comptoir » (audit du Trone, A5,
   valide par Yeman) : la fenetre du rendez-vous, le glisser-deposer du
   Calendrier et la fenetre du foyer jugent une place par la MEME regle, celle
   des places libres du site (`creneauxLibres`), aux fauteuils de la branche ;
   une heure proposee libre ne se dit jamais pleine, et une heure qui n'est
   pas proposee dit toujours pourquoi ; avant d'ecrire, le poste relit la
   base.

   LES ATTENDUS SONT ECRITS EN DUR, calcules a la main sur la vraie semaine de
   la Maison (8 h en semaine, 9 h le samedi, fermee le lundi et le dimanche,
   deux fauteuils, Team et Expert). La propriete « une seule regle » se
   verifie en plus sur des journees tirees au hasard (graine fixe), contre
   `creneauxLibres`. Le cablage des ecrans se lit dans leurs sources,
   commentaires effaces. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  avantLeDeplacement, defaisLeDeplacement, ditLaBase, ditLaPlace, grilleDuJour, heureDeLaDepose, heuresDuMenu, jugeLaPlace, jugeLesPoses,
  laBaseVoitLesPoses, laPlaceALaBase, occupantsDuJour, peutGlisser, placeLeFoyerALaRegle, RAISON_DU_RITUEL_HONORE, type Occupant,
} from '../src/shared/la-regle-de-pose-pur';
import { bloqueLaPose, placesDuJour, raisonDeLHeure } from '../src/apps/trone/routes/clients/rdv-fluide-pur';
import { creneauxLibres, depassementDeLaFermeture, ouvertureDuJour, type FenetreDuJour } from '../src/shared/agenda-pur';
import { maitresLibres, type Appointment } from '../src/shared/agenda';

declare const __FAUTE__: { fichier: string; avant: string; apres: string } | null;

let ko = 0;
let n = 0;
const ascii = (s: string) => s.replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (k: number, nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(ascii(`${ok ? 'OK   ' : 'ECHEC'} #${k} ${nom} -> ${JSON.stringify(obtenu)?.slice(0, 220)}`));
  if (!ok) console.log(ascii(`       attendu ${JSON.stringify(attendu)?.slice(0, 220)}`));
};
const racine = process.cwd();
const sansCommentaires = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
const source = (rel: string): string => {
  let s = readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
  if (__FAUTE__ && __FAUTE__.fichier === rel) s = s.split(__FAUTE__.avant).join(__FAUTE__.apres);
  return sansCommentaires(s);
};

/* La vraie semaine de la Maison. */
const SEMAINE = [
  { key: 'lun', open: '08h00', close: '20h30', closed: true }, { key: 'mar', open: '08h00', close: '20h30', closed: false },
  { key: 'mer', open: '08h00', close: '20h30', closed: false }, { key: 'jeu', open: '08h00', close: '20h30', closed: false },
  { key: 'ven', open: '08h00', close: '20h30', closed: false }, { key: 'sam', open: '09h00', close: '20h00', closed: false },
  { key: 'dim', open: '10h00', close: '16h00', closed: true },
];
const MARDI = ouvertureDuJour('2026-12-08', SEMAINE);
const SAMEDI = ouvertureDuJour('2026-12-12', SEMAINE);
const LUNDI = ouvertureDuJour('2026-12-07', SEMAINE);
const JOUR = 'mardi 8 décembre 2026';
const h = (hhmm: string) => { const [a, b] = hhmm.split(':').map(Number); return a * 60 + b; };
const occ = (maitre: string, debut: string, dureeMin: number, lourde = false, qui?: string): Occupant => ({ maitre, debutMin: h(debut), dureeMin, ...(lourde ? { lourde } : {}), ...(qui ? { qui } : {}) });
const base = { durationMin: 120, ouverture: MARDI, occupes: [] as Occupant[], bloques: [] as (readonly [number, number])[], sieges: 2 };
const genres = (v: { motifs: { genre: string }[] }) => v.motifs.map((m) => m.genre);

/* ══ #1 — LE JUGE D'UNE HEURE ══ */
dit(1, 'mardi 10:00, rien autour : libre', { libre: true, motifs: [], sansPasseDroit: false }, jugeLaPlace({ ...base, heure: '10:00', maitre: 'Team' }));
dit(1, 'mardi 08:00 : avant 08:30, sans passe-droit ; samedi 08:30 : avant l ouverture (9 h), sans passe-droit', [['avant-le-premier'], true, ['avant-ouverture'], true], [
  genres(jugeLaPlace({ ...base, heure: '08:00' })), jugeLaPlace({ ...base, heure: '08:00' }).sansPasseDroit,
  genres(jugeLaPlace({ ...base, heure: '08:30', ouverture: SAMEDI })), jugeLaPlace({ ...base, heure: '08:30', ouverture: SAMEDI }).sansPasseDroit,
]);
dit(1, 'lundi ferme ; mardi 19:00 pour 2 h (fermeture 20:30) ; un mur de 14:00 a 15:00', [['ferme'], false, ['apres-la-fermeture'], ['bloque']], [
  genres(jugeLaPlace({ ...base, heure: '10:00', ouverture: LUNDI })), jugeLaPlace({ ...base, heure: '10:00', ouverture: LUNDI }).sansPasseDroit,
  genres(jugeLaPlace({ ...base, heure: '19:00' })), genres(jugeLaPlace({ ...base, heure: '13:30', bloques: [[h('14:00'), h('15:00')]] })),
]);
/* LA GRACE DE LA FERMETURE AU COMPTOIR — 14 decembre 2026 : « la meme grace
   au comptoir » (Yeman). Une heure apres, le jour meme et tout decembre. */
dit(1, 'la grace : mardi 19:00 pour 2 h tient avec 60 min de grace (fin 21:00 <= 21:30) ; 19:30 pour 2 h 20 ne tient pas (21:50) ; 20:30 pour 30 min ne commence pas apres la fermeture', [[], ['apres-la-fermeture'], h('21:30'), ['apres-la-fermeture']], [
  genres(jugeLaPlace({ ...base, heure: '19:00', depassementMin: 60 })),
  genres(jugeLaPlace({ ...base, heure: '19:30', durationMin: 140, depassementMin: 60 })),
  (jugeLaPlace({ ...base, heure: '19:30', durationMin: 140, depassementMin: 60 }).motifs[0] as { finAuPlusMin?: number }).finAuPlusMin ?? null,
  genres(jugeLaPlace({ ...base, heure: '20:30', durationMin: 30, depassementMin: 60 })),
]);
dit(1, 'la grace se dit dans la raison : « peut finir jusqu’à 21:30 » ; sans grace, rien de plus', [true, false], [
  /un rituel commencé peut finir jusqu’à 21:30 ce jour-là/.test(ditLaPlace(jugeLaPlace({ ...base, heure: '19:30', durationMin: 140, depassementMin: 60 }), { heure: '19:30', jourDit: JOUR })?.texte ?? ''),
  /peut finir jusqu/.test(ditLaPlace(jugeLaPlace({ ...base, heure: '19:00' }), { heure: '19:00', jourDit: JOUR })?.texte ?? ''),
]);
dit(1, 'la grace vient du jour : 60 min un jour de decembre, 60 min le jour meme, 0 un autre jour ; une grace negative ou absurde vaut 0', [60, 60, 0, [], ['apres-la-fermeture']], [
  depassementDeLaFermeture('2026-12-08', '2026-11-24'), depassementDeLaFermeture('2026-11-24', '2026-11-24'), depassementDeLaFermeture('2026-11-25', '2026-11-24'),
  genres(jugeLaPlace({ ...base, heure: '18:30', depassementMin: -30 })), genres(jugeLaPlace({ ...base, heure: '19:00', depassementMin: Number.NaN })),
]);
dit(1, 'deux fauteuils pris a 10:00 : plein ; un petit service (1 h) et une voisine : une place, il reste la seconde', [['fauteuils'], []], [
  genres(jugeLaPlace({ ...base, heure: '10:00', occupes: [occ('Team', '09:30', 120), occ('Expert', '10:00', 90)] })),
  genres(jugeLaPlace({ ...base, heure: '10:00', occupes: [occ('Team', '10:00', 60), occ('Expert', '10:00', 120)], maitre: 'Team' })),
]);
dit(1, 'Expert recoit deja : une cliente a la fois chez Expert ; Team en recoit une : la seconde passe', [['maitre'], 'une-a-la-fois', []], [
  genres(jugeLaPlace({ ...base, heure: '10:00', occupes: [occ('Expert', '09:00', 120)], maitre: 'Expert' })),
  (jugeLaPlace({ ...base, heure: '10:00', occupes: [occ('Expert', '09:00', 120)], maitre: 'Expert' }).motifs[0] as { pourquoi?: string } | undefined)?.pourquoi ?? null,
  genres(jugeLaPlace({ ...base, heure: '10:00', occupes: [occ('Team', '09:00', 120)], maitre: 'Team' })),
]);
dit(1, 'deux tetes chez Team : 400 et 120 locks oui ; 400 et 400 non ; 400 et un petit service oui ; jamais trois', [[], ['maitre'], [], ['fauteuils', 'maitre']], [
  genres(jugeLaPlace({ ...base, heure: '10:00', occupes: [occ('Team', '10:00', 120, true)], maitre: 'Team', lourde: false })),
  genres(jugeLaPlace({ ...base, heure: '10:00', occupes: [occ('Team', '10:00', 120, true)], maitre: 'Team', lourde: true })),
  genres(jugeLaPlace({ ...base, heure: '10:00', durationMin: 60, occupes: [occ('Team', '10:00', 120, true)], maitre: 'Team', lourde: true })),
  genres(jugeLaPlace({ ...base, heure: '10:00', sieges: 2, occupes: [occ('Team', '10:00', 120), occ('Team', '10:00', 120)], maitre: 'Team' })),
]);
dit(1, 'sans maitre choisi, les fauteuils seuls ; un ancien rendez-vous sans maitre ne passe pas pour le sien', [[], []], [
  genres(jugeLaPlace({ ...base, heure: '10:00', occupes: [occ('Expert', '10:00', 120)] })),
  genres(jugeLaPlace({ ...base, heure: '10:00', occupes: [occ('', '10:00', 120)], maitre: '' })),
]);

/* ══ #2 — UNE SEULE REGLE : ce que la fenetre propose, ce qu'elle dit ══ */
{
  /* Graine fixe : la meme suite a chaque passage. */
  let graine = 20261201;
  const hasard = () => { graine = (graine * 1103515245 + 12345) % 2147483648; return graine / 2147483648; };
  const parmi = <T,>(l: readonly T[]): T => l[Math.floor(hasard() * l.length)];
  const DEMI = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
  let journees = 0; let heures = 0; let ecartsRaison = 0; let ecartsJuge = 0; let ecartsSite = 0; let premier = '';
  for (let k = 0; k < 600; k++) {
    const ouverture: FenetreDuJour = hasard() < 0.12 ? { closed: true, openMin: 0, closeMin: 0 }
      : { closed: false, openMin: parmi([7 * 60, 8 * 60, 9 * 60, 10 * 60]), closeMin: parmi([18 * 60, 19 * 60, 20 * 60 + 30, 21 * 60]) };
    const occupes: Occupant[] = Array.from({ length: Math.floor(hasard() * 6) }, () => ({
      maitre: parmi(['Team', 'Team', 'Expert', '']), debutMin: 8 * 60 + 30 * Math.floor(hasard() * 22), dureeMin: parmi([30, 60, 90, 120, 150, 240]), ...(hasard() < 0.4 ? { lourde: true } : {}),
    }));
    const bloques: [number, number][] = hasard() < 0.25 ? [[h(parmi(['11:00', '13:00', '15:00'])), h(parmi(['14:00', '16:00', '17:30']))]] : [];
    const sieges = parmi([0, 1, 2, 2, 2, 3]);
    const maitre = parmi([undefined, 'Team', 'Team', 'Expert', '']);
    const lourde = hasard() < 0.5;
    const durationMin = parmi([30, 60, 90, 105, 120, 150, 210]);
    const aujourdhui = parmi(['2026-12-07', '2026-12-08']);
    const maintenantMin = 8 * 60 + 30 * Math.floor(hasard() * 20);
    /* Un jour de decembre, un jour de novembre (sans grace), le jour meme. */
    const iso = parmi(['2026-12-08', '2026-12-08', '2026-11-25', '2026-11-25']);
    const o = { iso, aujourdhui: iso === '2026-11-25' ? parmi(['2026-11-25', '2026-11-24']) : aujourdhui, maintenantMin, ouverture, durationMin, occupes, bloques, sieges, maitre, lourde };
    const places = placesDuJour(o).heures;
    journees++;
    /* La grille du site, a la meme regle (sans maitre : les fauteuils seuls),
       la meme grace de la fermeture (14 decembre 2026). */
    const depassementMin = depassementDeLaFermeture(o.iso, o.aujourdhui);
    const site = creneauxLibres({
      opening: ouverture, durationMin: Math.max(15, Math.round(durationMin)), occupes, lourde, bloques, master: maitre || '\u0000personne',
      capSimultane: sieges, maintenantMin: o.aujourdhui === o.iso ? maintenantMin : null, pasMin: 30, depassementMin,
    });
    if (JSON.stringify(site) !== JSON.stringify(places)) { ecartsSite++; premier ||= `site ${JSON.stringify(site)} / fenetre ${JSON.stringify(places)}`; }
    for (const heure of DEMI) {
      if (o.aujourdhui === o.iso && h(heure) <= maintenantMin) continue;
      heures++;
      const proposee = places.includes(heure);
      const r = raisonDeLHeure({ heure, durationMin, maitre: maitre ?? '', ouverture, occupes, bloques, sieges, jourDit: JOUR, lourde, depassementMin });
      const v = jugeLaPlace({ heure, durationMin, ouverture, occupes, bloques, sieges, maitre, lourde, depassementMin });
      if (proposee !== (r === null)) { ecartsRaison++; premier ||= `${heure} proposee ${proposee}, raison ${JSON.stringify(r)}`; }
      if (proposee !== v.libre) { ecartsJuge++; premier ||= `${heure} proposee ${proposee}, juge ${JSON.stringify(v.motifs)}`; }
    }
  }
  dit(2, `${journees} journees tirees au hasard : chaque heure proposee se dit libre, chaque heure non proposee dit pourquoi`, [0, 0], [ecartsRaison, ecartsJuge]);
  dit(2, '... et la fenetre propose exactement les heures du site (creneauxLibres) a la meme regle', 0, ecartsSite);
  if (premier) console.log(ascii(`       premier ecart : ${premier.slice(0, 300)}`));
  dit(2, '... sur assez d heures pour le dire', true, heures > 15000);
}
dit(2, 'la fenetre : Team recoit deja deux clientes de 10:00 a 12:30 : ni proposee, ni muette', [false, true], (() => {
  const occupes = [occ('Team', '10:00', 150, false, 'A. K.'), occ('Team', '10:30', 150, false, 'M. B.')];
  const o = { iso: '2026-12-08', aujourdhui: '2026-12-01', maintenantMin: 0, ouverture: MARDI, durationMin: 60, occupes, bloques: [], sieges: 3, maitre: 'Team' };
  return [placesDuJour(o).heures.includes('11:00'), raisonDeLHeure({ ...o, heure: '11:00', jourDit: JOUR })?.bloque ?? false];
})());

/* ══ #3 — LA RAISON, DITE ══ */
{
  const r = (o: Partial<Parameters<typeof raisonDeLHeure>[0]>) => raisonDeLHeure({
    heure: '10:00', durationMin: 120, maitre: 'Team', ouverture: MARDI, occupes: [], bloques: [], sieges: 2, jourDit: JOUR, premiereLibre: '14:00', ...o,
  });
  dit(3, 'fauteuils pleins', { bloque: true, texte: 'Les 2 fauteuils sont occupés le mardi 8 décembre 2026 à 10:00 : cette heure est pleine. Première place libre ce jour-là : 14:00.' },
    r({ occupes: [occ('Team', '09:30', 120), occ('Expert', '10:00', 90)] }));
  dit(3, 'une cliente a la fois chez Expert, et Team est libre', {
    bloque: true, texte: 'Expert reçoit déjà A. K. de 09:00 à 11:00 : une cliente à la fois chez Expert. Team est libre à cette heure. Première place libre ce jour-là : 14:00.',
  }, r({ maitre: 'Expert', occupes: [occ('Expert', '09:00', 120, false, 'A. K.')], autresMaitres: ['Team', 'Expert'] }));
  dit(3, 'jamais deux tetes lourdes chez Team', {
    bloque: true, texte: 'Team reçoit déjà M. B. de 10:00 à 12:00, une tête de plus de 300 locks : jamais deux têtes lourdes ensemble chez Team. Première place libre ce jour-là : 14:00.',
  }, r({ lourde: true, occupes: [occ('Team', '10:00', 120, true, 'M. B.')], sieges: 3 }));
  dit(3, 'deux au plus chez Team', {
    bloque: true, texte: 'Team reçoit déjà deux clientes à cette heure : deux au plus chez Team. Plus aucune place ce jour-là.',
  }, r({ occupes: [occ('Team', '10:00', 120), occ('Team', '10:00', 120)], sieges: 3, premiereLibre: null }));
  dit(3, 'ferme, hors des heures, mur : bloques, la main peut passer outre', [
    { bloque: true, texte: 'La Maison est fermée le mardi 8 décembre 2026.' },
    { bloque: true, texte: 'Hors des heures d’ouverture : la Maison ouvre de 08:00 à 20:30, le rituel irait de 19:30 à 21:30. Première place libre ce jour-là : 14:00.' },
    { bloque: true, texte: 'Un créneau est bloqué au planning à cette heure pour Team. Première place libre ce jour-là : 14:00.' },
  ], [r({ ouverture: LUNDI }), r({ heure: '19:30' }), r({ bloques: [[h('11:00'), h('12:00')]] })]);
  dit(3, '08:00 et 08:30 un samedi : sans passe-droit, l heure dite', [
    { bloque: true, sansPasseDroit: true, texte: 'Avant 08:30 : le premier rendez-vous de la journée est à 08:30. Choisissez 08:30 ou plus tard.' },
    { bloque: true, sansPasseDroit: true, texte: 'La Maison ouvre à 09:00 le samedi 12 décembre 2026 : aucun rendez-vous n’y commence avant 09:00. Choisissez 09:00 ou plus tard.' },
  ], [r({ heure: '08:00' }), r({ heure: '08:30', ouverture: SAMEDI, jourDit: 'samedi 12 décembre 2026' })]);
  dit(3, 'une heure libre : rien a dire', null, r({}));
  const plein = r({ occupes: [occ('Team', '09:30', 120), occ('Expert', '10:00', 90)] });
  const pose = (o: Partial<Parameters<typeof bloqueLaPose>[0]>) => bloqueLaPose({ raison: plein, statut: 'confirmé', date: '2026-12-08', time: '10:00', dureeMin: 120, ...o });
  dit(3, 'tout motif bloque la pose ; « Poser quand meme » passe, sauf 08:30 et l ouverture ; un relu immobile et un honore s enregistrent', [true, false, true, false, false], [
    pose({}), pose({ force: true }), pose({ raison: r({ heure: '08:00' }), force: true }),
    pose({ relu: { date: '2026-12-08', time: '10:00', dureeMin: 120 } }), pose({ statut: 'honoré' }),
  ]);
  dit(3, 'relu au meme jour et a la meme heure, passe chez un autre maitre : il bouge, la pose se rejuge', [true, false], [
    pose({ maitre: 'Expert', relu: { date: '2026-12-08', time: '10:00', dureeMin: 120, maitre: 'Team' } }),
    pose({ maitre: 'Team', relu: { date: '2026-12-08', time: '10:00', dureeMin: 120, maitre: 'Team' } }),
  ]);
}

/* ══ #4 — LA BASE, RELUE AVANT D'ECRIRE ══ */
{
  const creneaux = [
    { jour: '2026-12-08', maitre: 'Team', debut: '10:00', duree: 120, lourde: false },
    { jour: '2026-12-08', maitre: 'Expert', debut: '10:00', duree: 120, lourde: false },
    { jour: '2026-12-09', maitre: 'Team', debut: '10:00', duree: 120, lourde: false },
  ];
  const lit = (o: Partial<Parameters<typeof laPlaceALaBase>[0]>) => laPlaceALaBase({ creneaux, iso: '2026-12-08', heure: '10:30', durationMin: 90, sieges: 2, maitre: 'Team', lourde: false, ...o });
  dit(4, 'la base voit les deux fauteuils pris : non ; un autre jour ne compte pas ; deplace, sa place d avant ne le gene pas', [false, true, true], [
    lit({}).libre, lit({ iso: '2026-12-10' }).libre, lit({ retirer: [{ jour: '2026-12-08', maitre: 'Expert', debut: '10:00' }] }).libre,
  ]);
  dit(4, 'ce qu on pose dans le meme geste compte ; la base ne juge ni l ouverture ni les murs (le poste l a fait)', [false, true], [
    laPlaceALaBase({ creneaux: [], iso: '2026-12-08', heure: '10:00', durationMin: 90, sieges: 2, maitre: 'Team', avec: [occ('Team', '10:00', 90), occ('Expert', '10:00', 90)] }).libre,
    laPlaceALaBase({ creneaux: [], iso: '2026-12-08', heure: '07:00', durationMin: 90, sieges: 2, maitre: 'Team' }).libre,
  ]);
  dit(4, 'la phrase de la base', 'La base voit cette place prise : un autre poste ou une porte en ligne vient de la remplir. Les 2 fauteuils sont occupés le mardi 8 décembre 2026 à 10:30 : cette heure est pleine.',
    ditLaBase(lit({}), { heure: '10:30', maitre: 'Team', jourDit: JOUR }));
  const poses = [
    { id: 'a', iso: '2026-12-08', heure: '14:00', dureeMin: 120, maitre: 'Team', lourde: true },
    { id: 'b', iso: '2026-12-08', heure: '14:00', dureeMin: 120, maitre: 'Team', lourde: true },
  ];
  dit(4, 'deux poses d un geste, deux tetes lourdes chez Team : la seconde ne tient pas, au poste comme a la base', [1, 1], [
    jugeLesPoses({ poses, occupantsDe: () => [], ouvertureDe: () => MARDI, bloquesDe: () => [], sieges: 2 })?.indice ?? null,
    laBaseVoitLesPoses({ creneaux: [], poses, sieges: 2 })?.indice ?? null,
  ]);
}

/* ══ #5 — LE FOYER, A LA MEME REGLE ══ */
{
  const tete = (clientId: string, dureeMin: number, lourde = false, permis: string[] = []) => ({ clientId, dureeMin, lourde, permis });
  const foyer = (o: Partial<Parameters<typeof placeLeFoyerALaRegle>[0]>) => placeLeFoyerALaRegle({
    tetes: [tete('mere', 120, true), tete('fille', 90)], heure: '10:00', ensemble: true, maitres: ['Team', 'Expert'], ouverture: MARDI,
    occupes: [], bloquesDe: () => [], sieges: 2, ...o,
  }).map((p) => [p.clientId, p.time, p.master, p.verdict.libre]);
  dit(5, 'ensemble : Team pour la mere, Expert seul a cette heure pour la fille (comme la base)', [['mere', '10:00', 'Team', true], ['fille', '10:00', 'Expert', true]], foyer({}));
  dit(5, 'Expert pris : deux tetes chez Team, la fille a moins de 150 locks', [['mere', '10:00', 'Team', true], ['fille', '10:00', 'Team', true]],
    foyer({ occupes: [occ('Expert', '09:00', 180)], sieges: 3 }));
  dit(5, 'deux tetes lourdes, Expert pris : la seconde a la suite, apres la premiere', [['mere', '10:00', 'Team', true], ['soeur', '12:00', 'Team', true]],
    foyer({ tetes: [tete('mere', 120, true), tete('soeur', 90, true)], occupes: [occ('Expert', '09:00', 180)], sieges: 3 }));
  dit(5, 'un SINSIN ne va que chez Team', [['mere', '10:00', 'Expert', true], ['enfant', '10:00', 'Team', true]],
    foyer({ tetes: [tete('mere', 120, true, ['Expert']), tete('enfant', 60, false, ['Team'])] }));
  dit(5, 'a la suite : chez un seul maitre, l une apres l autre', [['mere', '10:00', 'Team', true], ['fille', '12:00', 'Team', true]], foyer({ ensemble: false }));
  dit(5, 'un samedi a 08:30 : aucune tete ne tient (avant 9 h), la main ne passe pas', [false, true], (() => {
    const p = placeLeFoyerALaRegle({ tetes: [tete('mere', 120)], heure: '08:30', ensemble: true, maitres: ['Team'], ouverture: SAMEDI, occupes: [], bloquesDe: () => [], sieges: 2 });
    return [p[0].verdict.libre, p[0].verdict.sansPasseDroit];
  })());
  dit(5, 'les heures du menu suivent le jour : 08:30 a 20:00 un mardi, 09:00 a 19:30 un samedi ; un jour ferme garde le menu du comptoir', [
    '08:30', '20:00', '09:00', '19:30', ['10:00'],
  ], [heuresDuMenu(MARDI, [])[0], heuresDuMenu(MARDI, []).slice(-1)[0], heuresDuMenu(SAMEDI, [])[0], heuresDuMenu(SAMEDI, []).slice(-1)[0], heuresDuMenu(LUNDI, ['10:00'])]);
  dit(5, 'la grille d un jour pour 2 h : de 08:30 a 18:30 un mardi', ['08:30', '18:30'], [grilleDuJour(MARDI, 120)[0], grilleDuJour(MARDI, 120).slice(-1)[0]]);
  dit(5, 'la grace a la grille : 2 h avec 60 min de grace finit a 19:30 ; 2 h 30 a 19:00 ; le menu des heures, lui, ne bouge pas (on commence avant la fermeture)', ['19:30', '19:00', '20:00'], [
    grilleDuJour(MARDI, 120, 30, 60).slice(-1)[0], grilleDuJour(MARDI, 150, 30, 60).slice(-1)[0], heuresDuMenu(MARDI, []).slice(-1)[0],
  ]);
  dit(5, 'les places de la fenetre portent la grace du jour : derniere place 19:30 un mardi de decembre, 18:30 un mercredi de novembre (vu de la veille), 19:30 le jour meme en novembre', ['19:30', '18:30', '19:30'], [
    placesDuJour({ iso: '2026-12-08', aujourdhui: '2026-11-24', maintenantMin: 0, ouverture: MARDI, durationMin: 120, occupes: [], bloques: [], sieges: 2 }).heures.slice(-1)[0],
    placesDuJour({ iso: '2026-11-25', aujourdhui: '2026-11-24', maintenantMin: 0, ouverture: ouvertureDuJour('2026-11-25', SEMAINE), durationMin: 120, occupes: [], bloques: [], sieges: 2 }).heures.slice(-1)[0],
    placesDuJour({ iso: '2026-11-25', aujourdhui: '2026-11-25', maintenantMin: 9 * 60, ouverture: ouvertureDuJour('2026-11-25', SEMAINE), durationMin: 120, occupes: [], bloques: [], sieges: 2 }).heures.slice(-1)[0],
  ]);
  dit(5, 'le depot du Calendrier et le foyer portent la grace : 19:00 pour 2 h tient avec elle, pas sans', [null, 0, true, false], [
    jugeLesPoses({ poses: [{ id: 'a', iso: '2026-12-08', heure: '19:00', dureeMin: 120, maitre: 'Team', lourde: false }], occupantsDe: () => [], ouvertureDe: () => MARDI, bloquesDe: () => [], sieges: 2, depassementDe: () => 60 }),
    jugeLesPoses({ poses: [{ id: 'a', iso: '2026-12-08', heure: '19:00', dureeMin: 120, maitre: 'Team', lourde: false }], occupantsDe: () => [], ouvertureDe: () => MARDI, bloquesDe: () => [], sieges: 2 })?.indice ?? null,
    placeLeFoyerALaRegle({ tetes: [tete('mere', 120)], heure: '19:00', ensemble: true, maitres: ['Team'], ouverture: MARDI, occupes: [], bloquesDe: () => [], sieges: 2, depassementMin: 60 })[0].verdict.libre,
    placeLeFoyerALaRegle({ tetes: [tete('mere', 120)], heure: '19:00', ensemble: true, maitres: ['Team'], ouverture: MARDI, occupes: [], bloquesDe: () => [], sieges: 2 })[0].verdict.libre,
  ]);
}

/* ══ #6 — CE QUI OCCUPE UN JOUR, AUX VRAIES DUREES ══ */
{
  const rdvs = [
    { id: 'r1', date: '2026-12-08', time: '10:00', status: 'confirmé', master: 'Team', clientId: 'c1' },
    { id: 'r2', date: '2026-12-08', time: '11:00', status: 'annulé', master: 'Team', clientId: 'c2' },
    { id: 'r3', date: '2026-12-08', time: '', status: 'confirmé', master: 'Team', clientId: 'c2' },
    { id: 'r4', date: '2026-12-08', time: '14:00', status: 'en attente', master: 'Expert', clientId: 'c3', locksAnnonces: '420' },
    { id: 'r5', date: '2026-12-09', time: '10:00', status: 'confirmé', master: 'Team', clientId: 'c1' },
    { id: 'r6', date: '2026-12-08', time: '16:00', status: 'confirmé', master: 'Team', clientId: 'c1' },
  ];
  const o = occupantsDuJour(rdvs, '2026-12-08', { sauf: ['r6'], dureeDe: (a) => (a.id === 'r1' ? 210 : 45), locksDe: (id) => (id === 'c1' ? 380 : undefined) });
  dit(6, 'annule, sans heure, autre jour, celui qu on deplace : dehors ; la duree du rendez-vous, pas une heure ; lourde par sa fiche ou ses locks annonces', [
    { maitre: 'Team', debutMin: 600, dureeMin: 210, lourde: true }, { maitre: 'Expert', debutMin: 840, dureeMin: 45, lourde: true },
  ], o.map(({ qui: _q, ...x }) => x));
  const appts = [{ id: 'x', branchId: 'b', clientId: 'c', serviceIds: ['s'], date: '2026-12-08', time: '10:00', master: 'Team', status: 'confirmé', dureeMin: 180 } as Appointment];
  dit(6, 'maitresLibres lit la duree du rendez-vous qu on lui donne (plus jamais une heure d office)', [['Expert'], ['Expert']], [
    maitresLibres({ appts, branchId: 'b', dateIso: '2026-12-08', heure: '12:00', dureeMin: 60, maitres: ['Team', 'Expert'] }),
    maitresLibres({ appts: [{ ...appts[0], dureeMin: undefined }], branchId: 'b', dateIso: '2026-12-08', heure: '12:00', dureeMin: 60, maitres: ['Team', 'Expert'], dureeDe: () => 180 }),
  ]);
}

/* ══ #7 — LE CALENDRIER : GLISSER, DEPOSER, DEFAIRE ══ */
{
  const grille = { pasMin: 30, grilleDeMin: 8 * 60, grilleAMin: 21 * 60 };
  dit(7, 'la depose : 08:00 un mardi devient 08:30, 08:30 un samedi devient 09:00, 20:45 un mardi devient 20:00, 14:10 se cale a 14:00', ['08:30', '09:00', '20:00', '14:00'], [
    heureDeLaDepose({ ...grille, brutMin: 8 * 60, ouverture: MARDI }), heureDeLaDepose({ ...grille, brutMin: 8 * 60 + 30, ouverture: SAMEDI }),
    heureDeLaDepose({ ...grille, brutMin: 20 * 60 + 45, ouverture: MARDI }), heureDeLaDepose({ ...grille, brutMin: 14 * 60 + 10, ouverture: MARDI }),
  ]);
  dit(7, 'un rituel honore ne se glisse pas, et le dit en une ligne', [false, true, true, true], [
    peutGlisser({ status: 'honoré' }), peutGlisser({ status: 'confirmé' }), peutGlisser({ status: 'en attente' }), !RAISON_DU_RITUEL_HONORE.includes('\n') && RAISON_DU_RITUEL_HONORE.length < 140,
  ]);
  const avant = [
    { id: 'a', date: '2026-12-08', time: '10:00', master: 'Team', foyerId: 'fo-1', note: 'x' },
    { id: 'b', date: '2026-12-08', time: '10:00', master: 'Expert', foyerId: 'fo-1' },
    { id: 'c', date: '2026-12-09', time: '15:00', master: 'Team' },
  ];
  const photo = avantLeDeplacement(avant, ['a', 'b']);
  const apres = avant.map((x) => (x.id === 'a' ? { ...x, date: '2026-12-10', time: '14:00', master: 'Expert', paidXof: 5000 } : x.id === 'b' ? { ...x, date: '2026-12-10', time: '14:00' } : x));
  const defait = defaisLeDeplacement(apres, photo);
  dit(7, 'Defaire : la date, l heure, le maitre d avant, par modification (memes identifiants, meme nombre), ce qui a change entre-temps reste', [
    ['a', 'b', 'c'], { date: '2026-12-08', time: '10:00', master: 'Team', foyerId: 'fo-1', paidXof: 5000, note: 'x' }, { date: '2026-12-08', time: '10:00', master: 'Expert' },
  ], [defait.map((x) => x.id), (({ date, time, master, foyerId, paidXof, note }) => ({ date, time, master, foyerId, paidXof, note }))((defait[0] ?? {}) as typeof defait[0] & { paidXof?: number; note?: string }),
    (({ date, time, master }) => ({ date, time, master }))(defait[1] ?? ({} as typeof defait[1]))]);
  dit(7, 'Defaire rend son foyer a un rendez-vous detache, et n en invente pas', ['fo-1', false], [
    defaisLeDeplacement([{ id: 'a', date: 'x', time: 'y', master: 'z' }], photo)[0]?.foyerId ?? null,
    'foyerId' in (defaisLeDeplacement([{ id: 'c', date: 'x', time: 'y', master: 'z', foyerId: 'fo-9' }], avantLeDeplacement(avant, ['c']))[0] ?? { foyerId: 'perdu' }),
  ]);
}

/* ══ #8 — LE CABLAGE DES TROIS PORTES ══ */
{
  const fenetre = source('src/apps/trone/routes/clients/_shared.tsx');
  const cal = source('src/apps/trone/routes/clients/Calendrier.tsx');
  const foyer = source('src/apps/trone/routes/clients/RdvFoyer.tsx');
  const fluide = source('src/apps/trone/routes/clients/rdv-fluide-pur.ts');
  const agenda = source('src/shared/agenda.ts');
  const hook = source('src/apps/trone/routes/clients/LaPlaceALaBase.tsx');
  const lecture = source('src/shared/la-place-a-la-base.ts');
  dit(8, 'rdv-fluide : les places et la raison viennent du meme juge', [true, true, true], [
    /grilleDuJour\(o\.ouverture, o\.durationMin, o\.pasMin \?\? PAS_DES_PLACES_MIN, depassementMin\)/.test(fluide) && /\.filter\(\(h\) => jugeLaPlace\(\{/.test(fluide),
    /const v = juge\(o\.maitre\);\n\s*if \(v\.libre\) return null;/.test(fluide) && /return ditLaPlace\(v, \{/.test(fluide),
    !/creneauxLibres\(/.test(fluide),
  ]);
  dit(8, 'la grace de la fermeture (14 decembre 2026) : les places la calculent du jour, la raison, le depot, la remise a son heure, le foyer et le filet la recoivent', [true, 2, true, true, true, true], [
    /const depassementMin = depassementDeLaFermeture\(o\.iso, o\.aujourdhui\);/.test(fluide) && /lourde: o\.lourde, depassementMin,\n\s*\}\)\.libre\);/.test(fluide),
    (fenetre.match(/depassementMin: depassementDeLaFermeture\((date|v\.date), aujourdhui\)/g) ?? []).length,
    /depassementDe: \(iso\) => depassementDeLaFermeture\(iso, today\),/.test(cal),
    /depassementMin: depassementDeLaFermeture\(a\.date, today\),/.test(cal),
    /depassementMin: depassementDeLaFermeture\(date, momentDuSalon\(\)\.jour\),/.test(foyer),
    /depassementMin: o\.depassementMin \}\),/.test(source('src/apps/trone/routes/clients/le-filet-pur.ts')),
  ]);
  dit(8, 'la fenetre : la tete lourde et le maitre aux places, a la raison, aux venues du Moment, a la base', [true, true, true, 5], [
    /lourde: lourdeDuRdv\(a\),/.test(fenetre),
    /bloques: plagesBloquees\(blocages, branch\.id, iso, master\),\n\s*sieges,\n\s*maitre: master,\n\s*lourde: lourdeIci,/.test(fenetre),
    /autresMaitres: maitresPermis\(chosen\.map\(\(sv\) => sv\.name\), branch\.masters\),/.test(fenetre),
    (fenetre.match(/lourde: lourdeIci/g) ?? []).length,
  ]);
  dit(8, 'la fenetre demande a la base avant d ecrire, dit la place prise, et oublie quand la place change', [true, true, true, true, true], [
    /if \(aRelireALaBase\(chosenStatus\) && !laBase\.peutEcrire\(cleDeLaPlace, demandeALaBase, \(\) => \{ if \(save\(chosenStatus\) && puis\) puis\(\); \}\)\) return false;\n\s*if \(appt\) \{/.test(fenetre),
    /const lu = await litLesPlacesALaBase\(branch\.id, date\);/.test(fenetre) && /laPlaceALaBase\(\{ creneaux: lu\.creneaux,/.test(fenetre),
    /<PlacePriseALaBase/.test(fenetre) && /onQuandMeme=\{laBase\.quandMeme\}/.test(fenetre),
    /useEffect\(\(\) => \{ laBase\.oublie\(\);/.test(fenetre),
    /if \(!save\(status, \(\) => onEncaisser\(appt\)\)\) return;/.test(fenetre),
  ]);
  dit(8, 'le crochet : la base d abord, le geste rejoue seulement pour la meme place', [true, true, true], [
    /if \(vue\.current === cle\) return true;/.test(hook),
    /if \(enAttente\.current\?\.cle !== cle\) return;/.test(hook),
    /sb\.rpc\('creneaux_occupes', \{ p_branch: branchId, p_du: du, p_au: au \}\)/.test(lecture) && /DELAI_DE_LA_BASE_MS = 5000/.test(lecture),
  ]);
  dit(8, 'le Calendrier : la meme regle au depot, la base avant d ecrire, Defaire par modification, l honore reste, la grille part de 08:30', [true, true, true, true, true, true], [
    /const echec = jugeLesPoses\(\{/.test(cal) && /occupantsDe: \(iso\) => occupantsDuJour\(tousLesRdv, iso, \{ sauf: ids,/.test(cal),
    /const lu = await litLesPlacesALaBase\(branch\.id, iso\);/.test(cal) && /laBaseVoitLesPoses\(\{/.test(cal),
    /appointmentsStore\.set\(\(prev\) => defaisLeDeplacement\(prev, d\.avant\)\);/.test(cal) && !/appointmentsStore\.set\(\(prev\) => prev\.filter/.test(cal),
    /if \(!peutGlisser\(a\)\) \{ e\.preventDefault\(\); flashHint\(RAISON_DU_RITUEL_HONORE\); return; \}/.test(cal),
    /heureDeLaDepose\(\{ brutMin: OPEN_HOUR \* 60 \+ \(y \/ HOUR_PX\) \* 60, pasMin: SLOT_MIN, ouverture: openingForIso\(iso\),/.test(cal),
    !/const collides = /.test(cal),
  ]);
  dit(8, 'le foyer : la regle de la Maison, les heures du jour, les vraies durees, la base avant d ecrire', [true, true, true, true, true], [
    /placeLeFoyerALaRegle\(\{/.test(foyer) && !/placeLeFoyer\(\{/.test(foyer) && !/maitresLibres\(\{/.test(foyer),
    /heuresDuMenu\(ouverture, TIME_SLOTS\)/.test(foyer) && !/\{TIME_SLOTS\.map\(/.test(foyer),
    /dureeDe: \(a\) => dureeDuRendezVous\(a, byId\),/.test(foyer),
    /const lu = await litLesPlacesALaBase\(branch\.id, date\);/.test(foyer) && /laBaseVoitLesPoses\(\{/.test(foyer),
    /<PlacePriseALaBase/.test(foyer),
  ]);
  /* LA QUATRIEME PORTE — 25 decembre 2026 : le calendrier dans la ligne du
     bilan (Rubis). Les jours et les heures qu'il montre sortent de
     placesDuJour, maitre et tete lourde compris ; le deplacement d'un
     rendez-vous pose se juge ici, se relit a la base, s'ecrit par
     deplaceAvecLeFoyer (une modification) ; l'honore reste ; une venue pas
     posee ne se cree que par la fenetre, preremplie. */
  const bilan = source('src/apps/trone/routes/clients/rubis/LaConsultation.tsx');
  dit(8, 'le bilan : ses jours et ses heures par placesDuJour (maitre, tete lourde), les occupants sans elle, aux vraies durees', [true, true], [
    /const p = placesDuJour\(\{\n\s*iso, aujourdhui, maintenantMin: minutes, ouverture: openingForIso\(iso\), durationMin: j\.durationMin,\n\s*occupes: occupesDuJour\(iso, j\.sauf\), bloques: plagesBloquees\(blocages, branch\.id, iso, j\.maitre \?\? ''\),\n\s*sieges, maitre: j\.maitre, lourde: j\.lourde,/.test(bilan),
    /occupantsDuJour\(rdvs\.filter\(\(a\) => a\.branchId === branch\.id\), iso, \{ sauf, dureeDe: \(a\) => apptDurationMin\(a, byId\), locksDe:/.test(bilan),
  ]);
  dit(8, 'le bilan : le deplacement juge par la regle (grace comprise), la base relue sans sa place d avant, ecrit par modification, l honore reste, rien de cree hors la fenetre', [true, true, true, true, true], [
    /const verdict = jugeLaPlace\(\{\n\s*heure, durationMin: j\.durationMin, ouverture: openingForIso\(iso\), occupes: occupesDuJour\(iso, \[rdv\.id\]\),/.test(bilan) && /depassementMin: depassementDeLaFermeture\(iso, aujourdhui\),/.test(bilan),
    /const lu = await litLesPlacesALaBase\(branch\.id, iso\);/.test(bilan) && /laPlaceALaBase\(\{ creneaux: lu\.creneaux, iso, heure, durationMin: j\.durationMin, sieges, maitre: j\.maitre, lourde: j\.lourde, retirer: \[\{ jour: rdv\.date, maitre: rdv\.master \?\? '', debut: rdv\.time \}\] \}\)/.test(bilan),
    /deplaceAvecLeFoyer\(rdv, \{ date: iso, time: heure \}, \{ lePrix: \(r\) => apptTotalXof\(r, byId\) \}\)/.test(bilan) && !/appointmentsStore\.set\(\(prev\) => prev\.filter/.test(bilan),
    /if \(!peutGlisser\(rdv\)\) \{ setAvis\(RAISON_DU_RITUEL_HONORE\); return; \}/.test(bilan),
    /if \(j\.rdv\) \{ void deplaceDepuisLeBilan\(j\.rdv, iso, heure, j\); return; \}\n\s*ouvreLaVenueA\(venue, \{ date: iso, time: heure \}\);/.test(bilan),
  ]);
  dit(8, 'maitresLibres : la duree que l ecran lui donne, une heure seulement a defaut', true,
    /const duree = o\.dureeDe \?\? \(\(a: Appointment\) => a\.dureeMin \|\| 60\);/.test(agenda) && /chevauche\(o\.heure, o\.dureeMin, a\.time, duree\(a\)\)/.test(agenda));
}

console.log(ko === 0 ? `Une seule regle de pose au comptoir (${n} controles).` : `${ko} constat(s) en echec sur ${n}.`);
