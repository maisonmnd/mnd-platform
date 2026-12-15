/* L'ÉTOILE DE L'AVENT, ÉPROUVÉE — 9 décembre 2026.
   `node scripts/verifie-l-etoile-de-l-avent.mjs` ; `--prouve` remet chaque panne.

   « La Couronne de l'Avent » : l'Étoile par WhatsApp (Yéman, 9 décembre 2026 ;
   choix au sélecteur : les deux Étoiles, créneaux posés par la Maison,
   livraison offerte dans Cotonou, la Maison choisit le cadeau) :
     A. LE JETON ET LE LIEN : sa forme, le lien de la page, le jeton lu ;
     B. LES CRÉNEAUX : deux par jour, du surlendemain à sept jours, jamais le
        dimanche ; un créneau relu ; la réponse d'une cliente relue (adresse
        ou retrait, un créneau proposé, une position lisible) ;
     C. LA PORTE ET LES CANDIDATES : STOP, accord des nouvelles, numéro,
        jamais deux Étoiles ; venues du mois, hors archivées ;
     D. L'ÉTOILE NEUVE, SON COLIS (image en tête, appel et cadeau, le jeton
        du bouton), SA LIGNE EN SALLE ;
     E. L'ÉTAT : en salle, envoyée, pas partie, adresse reçue, à appeler,
        livrée, annulée ;
     F. LA PAGE : ce qu'elle lit d'une réponse du serveur ;
     G. LE CÂBLAGE : la copie serveur identique, la fonction (version,
        actions), la migration (table, RLS), la route du Trône, l'îlot et la
        page du site, le journal, la nature « nouvelle ».
   Aucune donnée réelle : des fiches inventées. Sortie en ASCII. */
import { readFileSync } from 'node:fs';
import {
  ADRESSE_AU_PLUS, APPEL_APRES_H, CADEAUX_DE_L_ETOILE, CHEMIN_DE_LA_PAGE, FORME_DU_JETON_DE_L_ETOILE, MODELE_DE_L_ETOILE, PAR_QUI_DE_L_ETOILE, TABLE_DES_ETOILES,
  TYPE_DE_L_ETOILE, candidatesDeLAvent, colisDeLEtoile, creneauDit, creneauLu, creneauxProposes, etatDeLEtoile, etoileNeuve, jetonDeLAdresse, jetonDeLEtoile,
  lectureLue, lienDeLEtoile, ligneDEnvoiDeLEtoile, porteDeLEtoile, reponseDite, reponseLue, texteDeLEtoile, type CreneauDeLEtoile, type EtoileDeLAvent,
  MOTS_DE_LA_PAGE, choixDit, creneauxParJour, heuresDites, jourLong, lienDeLaCarte, positionManquee,
} from '../src/shared/etoile-de-l-avent-pur';
import { TYPE_DIT } from '../src/shared/envois';
import { natureDuMessage } from '../src/shared/peut-on-lui-ecrire-pur';
import { GENRES_PREVUS, MODELES_CONNUS } from '../src/shared/ce-qui-va-partir-pur';
import { PAGES } from '../src/apps/revelateur/contenu';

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
  const copie = process.env.ETOILE_PANNE_FICHIER === rel ? process.env.ETOILE_PANNE_COPIE : undefined;
  return readFileSync(copie ?? rel, 'utf8').replace(/\r\n/g, '\n');
};
const blocDe = (texte: string, nom: string): string | null => {
  const ouvre = `/* ⟨${nom}⟩ */`;
  const ferme = `/* ⟨/${nom}⟩ */`;
  const i = texte.indexOf(ouvre);
  const k = texte.indexOf(ferme, i);
  return i < 0 || k < 0 ? null : texte.slice(i, k + ferme.length);
};

/* ══ A. LE JETON ET LE LIEN ══════════════════════════════════════════ */
const ALEAS = Array.from({ length: 26 }, (_, i) => (i * 7 + 3) % 256);
const JETON = jetonDeLEtoile(ALEAS);
dit('A1 un jeton de 26 signes surs, toujours le meme pour les memes aleas', [26, true, JETON], [JETON.length, FORME_DU_JETON_DE_L_ETOILE.test(JETON), jetonDeLEtoile(ALEAS)]);
dit('A2 le lien de la page : /etoile/?e=<jeton>, sans double barre', `https://maisonmnd.com${CHEMIN_DE_LA_PAGE}?e=${JETON}`, lienDeLEtoile('https://maisonmnd.com/', JETON));
dit('A3 le jeton lu dans l adresse ; rien pour un jeton court, forge ou absent', [JETON, null, null, null],
  [jetonDeLAdresse(`?e=${JETON}`), jetonDeLAdresse('?e=court'), jetonDeLAdresse('?e=' + 'a'.repeat(30) + '<script>'), jetonDeLAdresse('')]);

/* ══ B. LES CRÉNEAUX ═════════════════════════════════════════════════ */
/* Le 9 décembre 2026 est un mercredi : du 11 (vendredi) au 16 (mercredi), le dimanche 13 saute. */
const PROPOSES = creneauxProposes('2026-12-09');
dit('B1 deux creneaux par jour, du surlendemain a sept jours, jamais le dimanche', [10, ['2026-12-11', '2026-12-12', '2026-12-14', '2026-12-15', '2026-12-16'], ['09:00', '12:00'], ['15:00', '18:00']],
  [PROPOSES.length, [...new Set(PROPOSES.map((c) => c.jour))], [PROPOSES[0].de, PROPOSES[0].a], [PROPOSES[1].de, PROPOSES[1].a]]);
dit('B2 un creneau se dit « ven. 11 dec. · 9 h a 12 h »', 'ven. 11 déc. · 9 h à 12 h', creneauDit(PROPOSES[0]));
dit('B3 un creneau relu : jour reel, heures lisibles, le debut avant la fin', [{ jour: '2026-12-11', de: '09:00', a: '12:00' }, null, null, null, null],
  [creneauLu({ jour: '2026-12-11', de: '09:00', a: '12:00' }), creneauLu({ jour: '2026-02-30', de: '09:00', a: '12:00' }), creneauLu({ jour: '2026-12-11', de: '12:00', a: '09:00' }),
    creneauLu({ jour: '2026-12-11', de: '9h', a: '12h' }), creneauLu('2026-12-11')]);
const LE = '2026-12-10T10:00:00.000Z';
const C0 = PROPOSES[0];
dit('B4 la reponse relue : une adresse et un creneau propose', { ok: true, reponse: { retrait: false, adresse: 'Fidjrossè, derrière la pharmacie', creneau: C0, le: LE } },
  reponseLue({ adresse: '  Fidjrossè,   derrière la pharmacie ', creneau: C0 }, PROPOSES, LE));
dit('B5 le retrait a la Maison : pas d adresse, pas de position gardee', { ok: true, reponse: { retrait: true, adresse: '', creneau: C0, le: LE } },
  reponseLue({ retrait: true, adresse: 'x', creneau: C0, position: { lat: 6.36, lng: 2.42 } }, PROPOSES, LE));
dit('B6 refus : adresse trop courte, creneau hors liste, creneau illisible, position illisible', ['adresse', 'creneau', 'creneau', 'position'], [
  (reponseLue({ adresse: 'ab', creneau: C0 }, PROPOSES, LE) as { raison?: string }).raison,
  (reponseLue({ adresse: 'Cadjèhoun', creneau: { jour: '2026-12-13', de: '09:00', a: '12:00' } }, PROPOSES, LE) as { raison?: string }).raison,
  (reponseLue({ adresse: 'Cadjèhoun', creneau: 'demain' }, PROPOSES, LE) as { raison?: string }).raison,
  (reponseLue({ adresse: 'Cadjèhoun', creneau: C0, position: { lat: 'ici', lng: 2 } }, PROPOSES, LE) as { raison?: string }).raison,
]);
const longue = 'x'.repeat(ADRESSE_AU_PLUS + 50);
dit('B7 une adresse longue est coupee a 240 ; une position est arrondie', [ADRESSE_AU_PLUS, { lat: 6.123457, lng: 2.654321 }], [
  (reponseLue({ adresse: longue, creneau: C0 }, PROPOSES, LE) as { reponse: { adresse: string } }).reponse.adresse.length,
  (reponseLue({ adresse: 'Cadjèhoun', creneau: C0, position: { lat: 6.1234567, lng: 2.6543211 } }, PROPOSES, LE) as { reponse: { position?: unknown } }).reponse.position,
]);

/* ══ C. LA PORTE ET LES CANDIDATES ═══════════════════════════════════ */
const OUI = { oui: true, par: 'comptoir' };
const STOP = { oui: false, par: 'stop' };
const fiche = (id: string, extra: Record<string, unknown> = {}) => ({ id, branchId: 'b1', name: `Cliente ${id}`, phone: '+229 01 97 00 00 01', nouvelles: OUI, ...extra });
dit('C1 la porte : ouverte avec l accord et un numero ; fermee apres un STOP, sans accord, sans numero, ou deja une Etoile',
  [{ ouverte: true }, { ouverte: false, raison: 'stop' }, { ouverte: false, raison: 'sans-accord' }, { ouverte: false, raison: 'sans-accord' }, { ouverte: false, raison: 'sans-numero' }, { ouverte: false, raison: 'deja' }],
  [porteDeLEtoile({ fiche: fiche('a'), dejaUneEtoile: false }), porteDeLEtoile({ fiche: fiche('a', { nouvelles: STOP }), dejaUneEtoile: false }),
    porteDeLEtoile({ fiche: fiche('a', { nouvelles: { oui: false, par: 'site' } }), dejaUneEtoile: false }), porteDeLEtoile({ fiche: fiche('a', { nouvelles: undefined }), dejaUneEtoile: false }),
    porteDeLEtoile({ fiche: fiche('a', { phone: '' }), dejaUneEtoile: false }), porteDeLEtoile({ fiche: fiche('a'), dejaUneEtoile: true })]);
const RDVS = [
  { clientId: 'a', date: '2026-12-04', status: 'honoré' }, { clientId: 'a', date: '2026-12-08', status: 'honoré' },
  { clientId: 'b', date: '2026-12-06', status: 'confirmé' }, { clientId: 'c', date: '2026-12-02', status: 'annulé' },
  { clientId: 'd', date: '2026-11-28', status: 'honoré' }, { clientId: 'e', date: '2026-12-07', status: 'honoré' }, { clientId: 'f', date: '2026-12-09', status: 'honoré' },
];
const FICHES = [fiche('a'), fiche('b', { nouvelles: STOP }), fiche('c'), fiche('d'), fiche('e', { archived: true }), fiche('f', { branchId: 'b2' })];
const CAND = candidatesDeLAvent({ fiches: FICHES, rdvs: RDVS, etoiles: [], branchId: 'b1', du: '2026-12-01', au: '2026-12-31' });
dit('C2 les candidates : venues du mois (honore ou confirme), de la branche, hors archivees ; les portes ouvertes d abord, la derniere venue', [['a', '2026-12-08', true], ['b', '2026-12-06', false]],
  CAND.map((c) => [c.clientId, c.derniereVenue, c.porte.ouverte]));
dit('C3 une Etoile deja donnee ferme la porte ; annulee, elle ne compte plus', ['deja', true], [
  (candidatesDeLAvent({ fiches: FICHES, rdvs: RDVS, etoiles: [{ clientId: 'a' }], branchId: 'b1', du: '2026-12-01', au: '2026-12-31' })[0].porte as { raison?: string }).raison,
  candidatesDeLAvent({ fiches: FICHES, rdvs: RDVS, etoiles: [{ clientId: 'a', annuleeLe: LE }], branchId: 'b1', du: '2026-12-01', au: '2026-12-31' })[0].porte.ouverte,
]);

/* ══ D. L'ÉTOILE NEUVE, SON COLIS, SA LIGNE ══════════════════════════ */
const ETOILE = etoileNeuve({ jeton: JETON, branchId: 'b1', clientId: 'a', appel: 'Mme Awa', prenom: 'Awa', numero: '22901970000001', cadeau: `  ${CADEAUX_DE_L_ETOILE[0]}  `, creneaux: PROPOSES.slice(0, 2), maintenantIso: LE, par: 'Y.' });
dit('D1 l Etoile neuve : son identifiant du jeton, sa ligne d envoi, le cadeau propre, les creneaux copies', [`etoile-${JETON}`, `env-etoile-${JETON}`, CADEAUX_DE_L_ETOILE[0], 2, 'Y.'],
  [ETOILE.id, ETOILE.envoiId, ETOILE.cadeau, ETOILE.creneaux.length, ETOILE.creePar]);
const COLIS = colisDeLEtoile({ numero: ETOILE.numero, appel: ETOILE.appel, cadeau: ETOILE.cadeau, jeton: JETON, lienImage: 'https://maisonmnd.com/assets/avent/etoile-de-l-avent.png' });
dit('D2 le colis : le modele, l image en tete par son lien, l appel et le cadeau au corps, le jeton au bouton, qui envoie', [MODELE_DE_L_ETOILE, 'https://maisonmnd.com/assets/avent/etoile-de-l-avent.png', ['Mme Awa', CADEAUX_DE_L_ETOILE[0]], ['url', '0', JETON], PAR_QUI_DE_L_ETOILE],
  [COLIS.modele, (COLIS.composants[0] as { parameters: { image: { link: string } }[] }).parameters[0].image.link,
    (COLIS.composants[1] as { parameters: { text: string }[] }).parameters.map((p) => p.text),
    [(COLIS.composants[2] as { sub_type: string }).sub_type, (COLIS.composants[2] as { index: string }).index, (COLIS.composants[2] as { parameters: { text: string }[] }).parameters[0].text], COLIS.parQui]);
dit('D3 le texte au fil : les mots du modele, variables posees', texteDeLEtoile('Mme Awa', CADEAUX_DE_L_ETOILE[0]), COLIS.texteAuFil);
dit('D4 le texte dit le cadeau, Cotonou, sans frais, ou et quand', [true, true, true], [/Cotonou/.test(COLIS.texteAuFil), /sans frais/.test(COLIS.texteAuFil), /où et quand/.test(COLIS.texteAuFil)]);
const LIGNE = ligneDEnvoiDeLEtoile({ etoile: ETOILE, partA: '2026-12-10T10:10:00.000Z', calme: false, maintenantIso: LE, lienImage: 'https://x/e.png' });
dit('D5 la ligne en salle : en attente, le type, WhatsApp, la fiche, l Etoile, le genre nouvelles, sans rendez-vous', ['en-attente', TYPE_DE_L_ETOILE, 'whatsapp', 'a', ETOILE.id, 'nouvelles', '', LIGNE.id],
  [LIGNE.statut, LIGNE.type, LIGNE.canal, LIGNE.clientId, LIGNE.etoileId, LIGNE.genre, LIGNE.apptId, ETOILE.envoiId]);

/* ══ E. L'ÉTAT ═══════════════════════════════════════════════════════ */
const T0 = Date.parse(LE);
const H = 3_600_000;
dit('E1 en salle sans ligne, en attente, retenue, en envoi', ['en-salle', 'en-salle', 'en-salle', 'en-salle'],
  [etatDeLEtoile(ETOILE, null, T0), etatDeLEtoile(ETOILE, { statut: 'en-attente' }, T0), etatDeLEtoile(ETOILE, { statut: 'retenu' }, T0), etatDeLEtoile(ETOILE, { statut: 'en-envoi' }, T0)]);
dit('E2 envoyee, puis a appeler apres 48 heures ; pas partie si ecartee, perimee ou en echec', ['envoyee', 'envoyee', 'a-appeler', 'pas-partie', 'pas-partie', 'pas-partie'],
  [etatDeLEtoile(ETOILE, { statut: 'envoyé', quand: LE }, T0 + H), etatDeLEtoile(ETOILE, { statut: 'envoyé', quand: LE }, T0 + (APPEL_APRES_H - 1) * H),
    etatDeLEtoile(ETOILE, { statut: 'envoyé', quand: LE }, T0 + APPEL_APRES_H * H), etatDeLEtoile(ETOILE, { statut: 'écarté' }, T0), etatDeLEtoile(ETOILE, { statut: 'périmé' }, T0), etatDeLEtoile(ETOILE, { statut: 'échec' }, T0)]);
const REP = { retrait: false, adresse: 'Cadjèhoun, rue de l’église', creneau: C0, le: LE };
dit('E3 adresse recue l emporte sur le delai ; livree et annulee l emportent sur tout', ['adresse-recue', 'livree', 'annulee'],
  [etatDeLEtoile({ ...ETOILE, reponse: REP }, { statut: 'envoyé', quand: LE }, T0 + 100 * H), etatDeLEtoile({ ...ETOILE, reponse: REP, livreeLe: LE }, { statut: 'envoyé', quand: LE }, T0),
    etatDeLEtoile({ ...ETOILE, livreeLe: LE, annuleeLe: LE }, null, T0)]);
dit('E4 la reponse dite : livraison, ou retrait a la Maison', ['Livraison ven. 11 déc. · 9 h à 12 h, Cadjèhoun, rue de l’église', 'Retrait à la Maison, ven. 11 déc. · 9 h à 12 h'],
  [reponseDite(REP), reponseDite({ ...REP, retrait: true, adresse: '' })]);

/* ══ F. LA PAGE ══════════════════════════════════════════════════════ */
dit('F1 la lecture d une bonne reponse : appel, prenom, cadeau, creneaux relus, pas de reponse, pas livree', { ok: true, appel: 'Mme Awa', prenom: 'Awa', cadeau: 'un bonnet', creneaux: [C0], livree: false },
  lectureLue({ ok: true, appel: 'Mme Awa', prenom: 'Awa', cadeau: 'un bonnet', creneaux: [C0, { jour: 'hier' }] }));
dit('F2 une reponse deja donnee revient a la page', { retrait: false, adresse: 'Cadjèhoun', creneau: C0 },
  (lectureLue({ ok: true, creneaux: [C0], reponse: { retrait: false, adresse: 'Cadjèhoun', creneau: C0 } }) as { reponse?: unknown }).reponse);
dit('F3 les refus : lien (404, 400, erreur lien), trop (429), indisponible (le reste)', ['lien', 'lien', 'lien', 'trop', 'trop', 'indisponible', 'indisponible'],
  [lectureLue(null, 404), lectureLue(null, 400), lectureLue({ erreur: 'lien' }), lectureLue(null, 429), lectureLue({ erreur: 'trop' }), lectureLue(null, 503), lectureLue({ ok: false })].map((l) => (l as { raison: string }).raison));
/* La page refaite le 15 décembre 2026 : la position déjà jointe revient, les créneaux par jour, la phrase du choix, la vraie raison d'une position manquée. */
const posDe = (rep: Record<string, unknown>) => (lectureLue({ ok: true, creneaux: [C0], reponse: { adresse: 'Fidjrossè', creneau: C0, ...rep } }) as { reponse?: { position?: unknown } }).reponse?.position ?? null;
dit('F4 la position deja jointe revient a la page ; jamais pour un retrait, jamais illisible', [{ lat: 6.36, lng: 2.48 }, null, null, null],
  [posDe({ retrait: false, position: { lat: 6.36, lng: 2.48 } }), posDe({ retrait: true, position: { lat: 6.36, lng: 2.48 } }), posDe({ retrait: false, position: { lat: 'x', lng: 2 } }), posDe({ retrait: false, position: { lat: 120, lng: 2 } })]);
const J17A: CreneauDeLEtoile = { jour: '2026-12-17', de: '15:00', a: '18:00' };
const J17M: CreneauDeLEtoile = { jour: '2026-12-17', de: '09:00', a: '12:00' };
const J18M: CreneauDeLEtoile = { jour: '2026-12-18', de: '09:00', a: '12:00' };
dit('F5 les creneaux par jour : jours dans l ordre, heures dans l ordre, le jour dit en entier (1er compris)',
  [['2026-12-17', 'Jeudi 17 décembre', ['9 h à 12 h', '15 h à 18 h']], ['2026-12-18', 'Vendredi 18 décembre', ['9 h à 12 h']], 'Mardi 1er décembre'],
  [...creneauxParJour([J18M, J17A, J17M]).map((j) => [j.jour, j.dit, j.creneaux.map(heuresDites)]), jourLong('2026-12-01')]);
dit('F6 la phrase sous le bouton : livraison ou retrait, le jour et les heures', ['Livraison jeudi 17 décembre, entre 15 h et 18 h.', 'Retrait à la Maison jeudi 17 décembre, entre 9 h et 12 h.'],
  [choixDit(false, J17A), choixDit(true, J17M)]);
dit('F7 la position manquee dit sa vraie raison ; jamais « le telephone » sur la page ; le lien de la carte', ['refusee', 'introuvable', 'lente', 'absente', false, 'https://www.google.com/maps?q=6.36,2.48'],
  [positionManquee(1), positionManquee(2), positionManquee(3), positionManquee(null), /t[ée]l[ée]phone/i.test(JSON.stringify(MOTS_DE_LA_PAGE)), lienDeLaCarte({ lat: 6.36, lng: 2.48 })]);
const ILOT = lis('src/apps/revelateur/ilots/EtoileDeLAvent.tsx');
dit('F8 l ilot : les heures en cases de la reservation, aucun bouton rond, la position cherchee une seconde fois sans haute precision', [true, false, true],
  [ILOT.includes('className={`heure${on ? \' est-choisie\' : \'\'}`}'), /type="radio"/.test(ILOT), ILOT.includes('if (haute && e.code !== 1) { essai(false); return; }')]);

/* ══ G. LE CÂBLAGE ═══════════════════════════════════════════════════ */
const PUR = 'src/shared/etoile-de-l-avent-pur.ts';
const FN = 'supabase/functions/etoile-de-l-avent/index.ts';
const pur = lis(PUR);
const fn = lis(FN);
dit('G1 la fonction porte le bloc ⟨etoile-de-l-avent⟩, identique a la source', true, !!blocDe(pur, 'etoile-de-l-avent') && blocDe(pur, 'etoile-de-l-avent') === blocDe(fn, 'etoile-de-l-avent'));
dit('G2 la fonction : sa version datee, les deux actions, le frein, la table, jamais le numero rendu, la position deja jointe rendue', [true, true, true, true, true, true, true],
  [/const VERSION = 'etoile-de-l-avent 2026-\d\d-\d\d-[a-z]'/.test(fn), fn.includes("action === 'lire'"), fn.includes("action === 'repondre'"), fn.includes("'edge_rate_limits'"),
    fn.includes(`const TABLE = '${TABLE_DES_ETOILES}'`), !/numero/.test(fn.replace(/jamais le numéro/g, '')),
    fn.includes('...(e.reponse.position && e.reponse.retrait !== true ? { position: e.reponse.position } : {})')]);
const SQL = lis('supabase/migrations/0287_l_etoile_de_l_avent.sql');
dit('G3 la migration : la table, la RLS allumee, le personnel seul, le temps reel, rien pour anon', [true, true, true, true, false],
  [SQL.includes(`create table if not exists public.${TABLE_DES_ETOILES}`), SQL.includes(`alter table public.${TABLE_DES_ETOILES} enable row level security`),
    /for all to authenticated\s+using \(public\.is_staff\(\)\) with check \(public\.is_staff\(\)\)/.test(SQL), SQL.includes('supabase_realtime add table'), /to anon/.test(SQL)]);
dit('G4 le Trone : la route, l ecran, le magasin relie a la table', [true, true, true],
  [lis('src/apps/trone/routes/index.tsx').includes("path: '/etoile-de-l-avent'"), lis('src/apps/trone/routes/equipe/EtoileDeLAvent.tsx').includes('candidatesDeLAvent('),
    lis('src/shared/etoiles-de-l-avent.ts').includes('bindCollection(etoilesStore, TABLE_DES_ETOILES)')]);
const page = PAGES.find((p) => p.chemin === CHEMIN_DE_LA_PAGE);
dit('G5 le site : la page /etoile/, hors des moteurs, l ilot monte, le gabarit la rend', [true, 'etoile', true, true],
  [!!page?.horsDesMoteurs, page?.ilot, lis('src/apps/revelateur/monte.tsx').includes("etoile: () => import('./ilots/EtoileDeLAvent')"), lis('scripts/genere-revelateur.mjs').includes("nom === 'etoile'")]);
dit('G6 le journal et la salle : le type nomme, la nature « nouvelle » (STOP, accord, plafond), le genre prevu et le modele connu', ['L’Étoile de l’Avent', 'nouvelle', 'etoile_de_l_avent', 'fidelite'],
  [TYPE_DIT[TYPE_DE_L_ETOILE], natureDuMessage(TYPE_DE_L_ETOILE), GENRES_PREVUS[TYPE_DE_L_ETOILE]?.modele, MODELES_CONNUS[MODELE_DE_L_ETOILE]?.sorte]);

console.log(`\n${vus - ko} / ${vus} epreuves passent.`);
if (ko) process.exit(1);
