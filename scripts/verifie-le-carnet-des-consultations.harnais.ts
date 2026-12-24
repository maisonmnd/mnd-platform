/* LE CARNET DES CONSULTATIONS, ÉPROUVÉ — 18 décembre 2026 (Rubis, lot 2c).
   `node scripts/verifie-le-carnet-des-consultations.mjs` ; `--prouve` remet chaque panne.

   Une ligne par tête et par jour, au Trône (table `consultations_rubis`) :
     A. LA LIGNE : son identifiant, ce qu'elle garde et ce qu'elle laisse
        (les brouillons des autres têtes, la recherche, le nom tapé), son
        heure de début qui ne bouge plus, son empreinte stable ;
     B. LA REPRISE : la consultation du jour retrouvée, reprise seulement si
        l'autre poste est plus avancé, ce qu'elle a écrit appris (son devis :
        jamais un second), la phrase dite ;
     C. LE PRÉREMPLISSAGE : seulement ce qui ne change pas d'une venue à
        l'autre, la réponse la plus récente, jamais celle du jour ; le moteur
        la montre « Sa fiche », une réponse touchée passe devant ;
     D. L'HISTORIQUE : « Dernière consultation », dite court ;
     E. LA TABLE : le personnel seul, rien pour anon, l'heure, le temps réel ;
     F. LE CÂBLAGE : la Consultation lit le carnet, l'écrit après un geste
        (jamais au chargement), reprend en choisissant la tête, ne reprend
        pas son propre écho ;
     G. L'ARCHIVE (23 décembre 2026) : la fiche liste ses consultations, dites
        court ; rouvrir travaille sur le jour de la consultation (la ligne, le
        comptage, la note, le bilan), le devis sur ce jour-ci ; le lien porte
        le jour ; la carte rouvre la dernière d'un toucher.
   Aucune donnée réelle : des têtes inventées. Sortie en ASCII. */
import { readFileSync } from 'node:fs';
import {
  REPONSES_QUI_RESTENT, TABLE_DES_CONSULTATIONS, ceQueSaFicheSait, derniereConsultationDite, ecritsReunis, empreinteDeLaConsultation,
  etatAReprendre, etatPourLaLigne, etatRepris, idDeLaConsultation, ligneDeLaConsultation, repriseDite, repriseDuJour, sesConsultationsPassees,
  consultationDite, jourDeLaConsultation, joursEcritsDe, rouvertureDite, sesConsultations,
  type ConsultationRubis,
} from '../src/shared/consultations-rubis-pur';
import { ETAT_INITIAL, vueRubis, type ClienteRubis, type ContexteRubis, type DonneesRubis, type EtatRubis } from '../src/shared/rubis-vue-pur';
import { BLOCS_COMMUNS_RUBIS, FICHES_RUBIS } from '../src/shared/rubis-fiches-pur';
import { clienteDeRubis, type FaitsDeRubis } from '../src/shared/rubis-effets-pur';

const ascii = (s: string): string => s.replace(/[«»]/g, '"').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e]/g, '?');
let ko = 0;
let vus = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown): void => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  vus += 1;
  if (!ok) ko += 1;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${ascii(nom)}${ok ? '' : ` -> ${ascii(String(JSON.stringify(obtenu)))}`}`);
  if (!ok) console.log(`       attendu ${ascii(String(JSON.stringify(attendu)))}`);
};
const lis = (rel: string): string => {
  const copie = process.env.CARNET_PANNE_FICHIER === rel ? process.env.CARNET_PANNE_COPIE : undefined;
  return readFileSync(copie ?? rel, 'utf8').replace(/\r\n/g, '\n');
};

const AUJOURDHUI = '2026-12-18';
const ligne = (o: Partial<ConsultationRubis> & { clientId: string; jour: string }): ConsultationRubis => ({
  id: idDeLaConsultation(o.clientId, o.jour), branchId: 'b-banc', etat: {}, commenceeLe: `${o.jour}T09:12:00.000Z`, majLe: `${o.jour}T09:40:00.000Z`, ...o,
});

/* ══ A · LA LIGNE ════════════════════════════════════════════════════ */
dit('A1 la table', 'consultations_rubis', TABLE_DES_CONSULTATIONS);
dit('A1 une ligne par tete et par jour', ['cr-c-k-2026-12-18', 'cr-c-k-2026-12-19', 'cr-c-k---2026-12-18'],
  [idDeLaConsultation('c-k', AUJOURDHUI), idDeLaConsultation('c-k', '2026-12-19'), idDeLaConsultation('c-k/ ', AUJOURDHUI)]);
{
  const base = { branchId: 'b-banc', clientId: 'c-k', jour: AUJOURDHUI, etat: { temps: 1 }, quand: '2026-12-18T09:12:00.000Z' };
  dit('A2 sans fiche, sans branche ou sans jour : rien ne s ecrit', [null, null, null],
    [ligneDeLaConsultation(null, { ...base, clientId: '' }), ligneDeLaConsultation(null, { ...base, branchId: '' }), ligneDeLaConsultation(null, { ...base, jour: '18/12/2026' })]);
  const etat = { temps: 2, client: 'c-k', rep: { lavage_qui: 'La Maison' }, brouillons: { 'c-t': { rep: { f2_nuit: 'Rien' } } }, recherche: 'Mme T', onglet: 1, nomN: 'Nom tape', telN: '22901000000099', exp: true };
  const l1 = ligneDeLaConsultation(null, { ...base, etat, ecrit: { devisId: 'inv-banc', devisNumero: 'MND-D-0042' }, bilanNom: 'Suivi', par: 'Equipe du banc', poste: 'poste-a' });
  dit('A3 la ligne laisse les brouillons des autres tetes, la recherche, l onglet, le nom et le numero tapes',
    { temps: 2, client: 'c-k', rep: { lavage_qui: 'La Maison' }, exp: true }, l1?.etat);
  dit('A3 et garde ce qu elle a ecrit, son bilan, qui, quel poste',
    [{ devisId: 'inv-banc', devisNumero: 'MND-D-0042' }, 'Suivi', 'Equipe du banc', 'poste-a', '2026-12-18T09:12:00.000Z'],
    [l1?.ecrit, l1?.bilanNom, l1?.par, l1?.poste, l1?.commenceeLe]);
  const l2 = ligneDeLaConsultation(l1, { ...base, etat: { ...etat, temps: 3 }, quand: '2026-12-18T10:05:00.000Z' });
  dit('A4 son heure de debut ne bouge plus, son heure de mise a jour suit',
    ['2026-12-18T09:12:00.000Z', '2026-12-18T10:05:00.000Z'], [l2?.commenceeLe, l2?.majLe]);
  dit('A4 ce qu elle a ecrit, son bilan et qui restent si le geste ne les redit pas',
    [{ devisId: 'inv-banc', devisNumero: 'MND-D-0042' }, 'Suivi', 'Equipe du banc'], [l2?.ecrit, l2?.bilanNom, l2?.par]);
  const autreJour = ligneDeLaConsultation(l1, { ...base, jour: '2026-12-19', quand: '2026-12-19T08:30:00.000Z' });
  dit('A4 un autre jour est une autre consultation', ['cr-c-k-2026-12-19', '2026-12-19T08:30:00.000Z'], [autreJour?.id, autreJour?.commenceeLe]);
  dit('A5 l empreinte ne depend pas de l ordre des cles (la base le change)', true,
    empreinteDeLaConsultation({ etat: { a: 1, rep: { x: 1, y: [1, 2] } }, ecrit: { devisId: 'd', bilanId: 'b' } })
      === empreinteDeLaConsultation({ etat: { rep: { y: [1, 2], x: 1 }, a: 1 }, ecrit: { bilanId: 'b', devisId: 'd' } }));
  dit('A5 ni de ce qui ne bouge qu a l ecran', true,
    empreinteDeLaConsultation({ etat: { temps: 1, recherche: 'a', onglet: 0, brouillons: {} } }) === empreinteDeLaConsultation({ etat: { temps: 1, recherche: 'b', onglet: 1, brouillons: { x: 1 } } }));
  dit('A5 une reponse changee la change', false,
    empreinteDeLaConsultation({ etat: { rep: { lavage_qui: 'La Maison' } } }) === empreinteDeLaConsultation({ etat: { rep: { lavage_qui: 'Elle-même' } } }));
  dit('A5 son devis ecrit la change', false,
    empreinteDeLaConsultation({ etat: { temps: 2 } }) === empreinteDeLaConsultation({ etat: { temps: 2 }, ecrit: { devisId: 'd' } }));
  dit('A5 etatPourLaLigne ne touche pas l etat donne', true, 'brouillons' in etat && !('brouillons' in etatPourLaLigne(etat)));
}

/* ══ B · LA REPRISE ══════════════════════════════════════════════════ */
{
  const duJour = ligne({ clientId: 'c-k', jour: AUJOURDHUI, etat: { temps: 2, client: 'c-k', bilan: 4, rep: { a: 1, b: 2 } }, ecrit: { devisId: 'inv-banc' }, poste: 'poste-a' });
  const hier = ligne({ clientId: 'c-k', jour: '2026-12-17', etat: { temps: 3 } });
  const autre = ligne({ clientId: 'c-t', jour: AUJOURDHUI, etat: { temps: 3 } });
  const lignes = [hier, autre, duJour];
  dit('B1 sa consultation du jour se retrouve', duJour.id, repriseDuJour(lignes, 'c-k', AUJOURDHUI)?.id);
  dit('B1 ni celle d hier, ni celle d une autre tete', [null, null], [repriseDuJour([hier, autre], 'c-k', AUJOURDHUI), repriseDuJour(lignes, 'c-x', AUJOURDHUI)]);
  dit('B2 sans ligne : rien a reprendre', false, etatAReprendre({ temps: 0, client: 'c-k' }, null));
  dit('B2 une autre tete a l ecran : on reprend', true, etatAReprendre({ temps: 3, client: 'c-t' }, duJour));
  dit('B2 ce poste est en retard (temps plus tot) : on reprend', true, etatAReprendre({ temps: 0, client: 'c-k', rep: { a: 1, b: 2, c: 3 } }, duJour));
  dit('B2 ce poste est en avance : on garde le sien', false, etatAReprendre({ temps: 3, client: 'c-k', rep: {} }, duJour));
  dit('B2 meme temps, moins de reponses ici : on reprend', true, etatAReprendre({ temps: 2, client: 'c-k', rep: { a: 1 } }, duJour));
  dit('B2 meme temps, autant de reponses : on garde le sien', false, etatAReprendre({ temps: 2, client: 'c-k', rep: { a: 9, b: 9 } }, duJour));
  const repris = etatRepris({ temps: 0, client: 'c-k', recherche: 'Mme', onglet: 1, brouillons: { 'c-k': { rep: { z: 1 } }, 'c-t': { rep: { y: 1 } } } },
    { ...duJour, etat: { ...duJour.etat, brouillons: { 'c-x': {} }, recherche: 'autre', onglet: 0 } });
  dit('B3 l etat repris : celui de la ligne, ses brouillons a lui (sans celui de cette tete), sa recherche, son onglet',
    { temps: 2, client: 'c-k', bilan: 4, rep: { a: 1, b: 2 }, jour: '2026-12-18', brouillons: { 'c-t': { rep: { y: 1 } } }, recherche: 'Mme', onglet: 1 }, repris);
  dit('B4 ce qu un autre poste a ecrit s apprend (son devis : jamais un second)', { devisId: 'inv-banc', bilanNumero: 'MND-BC-0007' },
    ecritsReunis(undefined, { devisId: 'inv-banc', bilanNumero: 'MND-BC-0007' }));
  dit('B4 ce que ce poste sait ne se perd pas', { devisId: 'inv-ici', bilanNumero: 'MND-BC-0007', rdvId: 'rdv-ici' },
    ecritsReunis({ devisId: 'inv-ici', rdvId: 'rdv-ici' }, { devisId: 'inv-banc', bilanNumero: 'MND-BC-0007' }));
  dit('B4 rien de part et d autre : rien', undefined, ecritsReunis(undefined, undefined));
  dit('B5 la reprise se dit court', ['Consultation reprise : commencée à 10 h 12 sur un autre poste.', 'Consultation reprise : commencée à 9 h 05.'].map(ascii),
    [repriseDite(duJour, 'poste-b', 612), repriseDite({ ...duJour, poste: 'poste-b' }, 'poste-b', 545)].map(ascii));
}

/* ══ C · LE PRÉREMPLISSAGE ═══════════════════════════════════════════ */
{
  const recente = ligne({ clientId: 'c-k', jour: '2026-11-12', etat: { rep: { lavage_qui: 'La Maison', f2_nuit: 'Bonnet soie', f1_budget: 'Moins de 25 000', rythme_choisi: '4 semaines', jauge_cuir: 2, meche_cm: 22, f1_deja: 'Jamais', f1_longueur_voulue: 'Plus longues', detox_dernier: 'Ce mois' } }, bilanNom: 'Suivi', ecrit: { devisNumero: 'MND-D-0042' } });
  const ancienne = ligne({ clientId: 'c-k', jour: '2026-06-02', etat: { rep: { lavage_qui: 'Elle-même', cuir_nature: 'Sec', f2_sensibilites: ['Parfums'], f2_produits: [] } } });
  const duJour = ligne({ clientId: 'c-k', jour: AUJOURDHUI, etat: { rep: { f1_texture: 'Bouclé' } } });
  const autre = ligne({ clientId: 'c-t', jour: '2026-12-01', etat: { rep: { f1_volume: 'Fins' } } });
  const lignes = [ancienne, duJour, autre, recente];
  dit('C1 la plus recente d abord', ['2026-11-12', '2026-06-02'], sesConsultationsPassees(lignes, 'c-k', AUJOURDHUI).map((c) => c.jour));
  const sait = ceQueSaFicheSait(lignes, 'c-k', AUJOURDHUI);
  dit('C1 sa fiche sait : la reponse la plus recente, sinon une plus ancienne ; jamais celle du jour ni d une autre tete ; jamais une liste vide',
    { lavage_qui: 'La Maison', f2_nuit: 'Bonnet soie', cuir_nature: 'Sec', f2_sensibilites: ['Parfums'] }, sait);
  dit('C1 jamais ce qui se decide ce jour-la, se mesure, date, ou qu un projet a change',
    [], ['f1_budget', 'rythme_choisi', 'jauge_cuir', 'meche_cm', 'f1_deja', 'f1_longueur_voulue', 'detox_dernier', 'rythme_reel', 'f3_verdict'].filter((k) => REPONSES_QUI_RESTENT.includes(k) || k in sait));
  const toutes = JSON.stringify([FICHES_RUBIS, BLOCS_COMMUNS_RUBIS]);
  dit('C1 chaque reponse qui reste est une vraie question de Rubis', [], REPONSES_QUI_RESTENT.filter((k) => !toutes.includes(`"id":"${k}"`)));
  dit('C1 une liste rendue est une copie', false, ceQueSaFicheSait(lignes, 'c-k', AUJOURDHUI).f2_sensibilites === (ancienne.etat.rep as Record<string, unknown>).f2_sensibilites);

  /* Le moteur, sur une tête inventée qui a une consultation passée. */
  const tete = (o: { sait?: Record<string, unknown>; derniere?: string }) => clienteDeRubis({
    id: 'c-k', nom: 'Mme K. du banc', civ: 'Madame K.', locks: 136, longueur: 'mi-long', venues: ['2026-08-20', '2026-11-12'], heureDuJour: '10:00',
    ...(o.sait ? { sait: o.sait } : {}), ...(o.derniere ? { derniereConsultation: o.derniere } : {}),
  }, AUJOURDHUI);
  const L = {} as DonneesRubis['L'];
  const D: DonneesRubis = { L, C: BLOCS_COMMUNS_RUBIS as DonneesRubis['C'], F: FICHES_RUBIS as DonneesRubis['F'] };
  const ctx = (cl: Record<string, unknown>): ContexteRubis => ({
    maintenant: new Date(2026, 11, 18, 10, 0).getTime(), pose: () => {}, clientes: [cl] as unknown as ClienteRubis[], cleNouvelle: 'nouvelle',
    numero: '', devise: 'banc', ferme: () => false, places: () => [], lisLeCode: () => null,
  });
  const rendu = (cl: Record<string, unknown>, etat: EtatRubis) => vueRubis({ ...ETAT_INITIAL, ...etat }, D, ctx(cl)) as Record<string, any>;
  const tagsSaFiche = (cl: Record<string, unknown>, etat: EtatRubis) => {
    let n = 0;
    for (let bloc = 0; bloc < 10; bloc++) n += (JSON.stringify(rendu(cl, { ...etat, bloc })).match(/"tag":"Sa fiche"/g) ?? []).length;
    return n;
  };
  const avec = tete({ sait: { lavage_qui: 'La Maison', f2_nuit: 'Bonnet soie' }, derniere: '12 novembre 2026 (2 en tout) · Suivi · devis MND-D-0042' });
  const sans = tete({});
  dit('C2 la tete porte ce que sa fiche sait (une copie)', [{ lavage_qui: 'La Maison', f2_nuit: 'Bonnet soie' }, {}], [avec.sait, sans.sait]);
  const SOIN: EtatRubis = { client: 'c-k', bilan: 1, temps: 1, locks: 136, longueur: 1, rep: {} };
  const reponse = (cl: Record<string, unknown>, etat: EtatRubis, id: string) => ((rendu(cl, etat).aEcrire as FaitsDeRubis).reponses ?? []).find((r) => r.id === id)?.v;
  dit('C2 le moteur prend la reponse de sa fiche', ['La Maison', undefined], [reponse(avec, SOIN, 'lavage_qui'), reponse(sans, SOIN, 'lavage_qui')]);
  dit('C2 et la montre « Sa fiche »', [true, 0], [tagsSaFiche(avec, SOIN) >= 2, tagsSaFiche(sans, SOIN)]);
  dit('C2 une reponse touchee passe devant sa fiche', 'Elle-même', reponse(avec, { ...SOIN, rep: { lavage_qui: 'Elle-même' } }, 'lavage_qui'));
}

/* ══ D · L'HISTORIQUE ════════════════════════════════════════════════ */
{
  const l = [
    ligne({ clientId: 'c-k', jour: '2026-11-12', bilanNom: 'Suivi', ecrit: { devisNumero: 'MND-D-0042' } }),
    ligne({ clientId: 'c-k', jour: '2026-06-02', bilanNom: 'Plan de soin' }),
    ligne({ clientId: 'c-k', jour: AUJOURDHUI, bilanNom: 'Expertise' }),
  ];
  dit('D1 sa derniere consultation, dite court', ascii('12 novembre 2026 (2 en tout) · Suivi · devis MND-D-0042'), ascii(derniereConsultationDite(l, 'c-k', AUJOURDHUI)));
  dit('D1 une seule, sans devis', ascii('2 juin 2026 · Plan de soin'), ascii(derniereConsultationDite(l.slice(1), 'c-k', AUJOURDHUI)));
  dit('D1 celle du jour ne compte pas ; aucune : rien', ['', ''], [derniereConsultationDite(l.slice(2), 'c-k', AUJOURDHUI), derniereConsultationDite([], 'c-k', AUJOURDHUI)]);
  const cl = clienteDeRubis({ id: 'c-n', nom: 'Mme N. du banc', civ: 'Madame N.', venues: [], derniereConsultation: '2 juin 2026 · Plan de soin' }, AUJOURDHUI) as Record<string, any>;
  dit('D2 une consultation passee suffit a ouvrir son histoire', '2 juin 2026 · Plan de soin', cl.histo?.consult);
  const vue = vueRubis({ ...ETAT_INITIAL, client: 'c-n' }, { L: {} as DonneesRubis['L'], C: BLOCS_COMMUNS_RUBIS as DonneesRubis['C'], F: FICHES_RUBIS as DonneesRubis['F'] },
    { maintenant: Date.UTC(2026, 11, 18, 9), pose: () => {}, clientes: [cl] as unknown as ClienteRubis[], cleNouvelle: 'nouvelle', numero: '', devise: 'banc', ferme: () => false, places: () => [], lisLeCode: () => null }) as Record<string, any>;
  dit('D2 sa carte la dit', { k: 'Dernière consultation', v: '2 juin 2026 · Plan de soin' }, (vue.hist?.notes ?? []).find((n: { k: string }) => n.k === 'Dernière consultation'));
  const sansC = clienteDeRubis({ id: 'c-n', nom: 'Mme N. du banc', civ: 'Madame N.', venues: ['2026-06-02'] }, AUJOURDHUI) as Record<string, any>;
  const vue2 = vueRubis({ ...ETAT_INITIAL, client: 'c-n' }, { L: {} as DonneesRubis['L'], C: BLOCS_COMMUNS_RUBIS as DonneesRubis['C'], F: FICHES_RUBIS as DonneesRubis['F'] },
    { maintenant: Date.UTC(2026, 11, 18, 9), pose: () => {}, clientes: [sansC] as unknown as ClienteRubis[], cleNouvelle: 'nouvelle', numero: '', devise: 'banc', ferme: () => false, places: () => [], lisLeCode: () => null }) as Record<string, any>;
  dit('D2 sans consultation passee, rien de plus', [4, false], [(vue2.hist?.notes ?? []).length, (vue2.hist?.notes ?? []).some((n: { k: string }) => n.k === 'Dernière consultation')]);
}

/* ══ E · LA TABLE ════════════════════════════════════════════════════ */
{
  const sql = lis('supabase/migrations/0302_le_carnet_des_consultations.sql');
  const code = sql.split('\n').filter((x) => !x.trim().startsWith('--')).join('\n');
  dit('E1 la table, sa forme', true, /create table if not exists public\.consultations_rubis \(\s*id\s+text primary key,\s*branch_id\s+text,\s*data\s+jsonb not null,\s*updated_at\s+timestamptz not null default now\(\)\s*\);/.test(code));
  dit('E1 la RLS allumee', true, code.includes('alter table public.consultations_rubis enable row level security;'));
  dit('E2 le personnel seul', true, /create policy consultations_rubis_maison on public\.consultations_rubis for all to authenticated\s+using \(public\.is_staff\(\)\) with check \(public\.is_staff\(\)\);/.test(code));
  dit('E2 une seule regle, rien pour anon ni dev_all', [1, false, false],
    [(code.match(/create policy/g) ?? []).length, /\banon\b/.test(code), /create policy dev_all/.test(code)]);
  dit('E3 l heure de la ligne et ses deux gardes', [true, true, true],
    [code.includes('execute function public.touch_updated_at()'), code.includes("create trigger a_rien_a_ecrire before update on public.consultations_rubis"), code.includes("create trigger z_l_heure_ne_bouge_pas before update on public.consultations_rubis")]);
  dit('E3 le temps reel, et l index de la fiche', [true, true],
    [code.includes("'alter publication supabase_realtime add table public.consultations_rubis'"), code.includes("on public.consultations_rubis ((data->>'clientId'))")]);
  dit('E3 la relecture a la fin', true, /-- ── RELECTURE[\s\S]*consultations_en_base;\s*$/.test(sql));
}

/* ══ F · LE CÂBLAGE ══════════════════════════════════════════════════ */
{
  const magasin = lis('src/shared/consultations-rubis.ts');
  dit('F1 le magasin est relie a la table', [true, true],
    [magasin.includes("createStore<ConsultationRubis[]>('mnd_consultations_rubis', [])"), magasin.includes('bindCollection(consultationsRubisStore, TABLE_DES_CONSULTATIONS);')]);
  const page = lis('src/apps/trone/routes/clients/rubis/LaConsultation.tsx');
  dit('F2 la tete recoit ce que sa fiche sait, et sa derniere consultation', [true, true],
    [page.includes('sait: ceQueSaFicheSait(lignesRubis, id, aujourdhui),'), page.includes('derniereConsultation: derniereConsultationDite(lignesRubis, id, aujourdhui),')]);
  dit('F3 la ligne s ecrit apres un geste, jamais au chargement', [true, true, true],
    [page.includes('if (derniereEcrite.current === null) { derniereEcrite.current = empreinteLocale; return undefined; }'),
      /window\.setTimeout\(\(\) => \{\s*derniereEcrite\.current = empreinteLocale;[\s\S]*?noteLaConsultation\(ligne\);\s*\}, 1500\);/.test(page),
      page.includes('if (!ligne || (avant && empreinteDeLaConsultation(avant) === empreinteDeLaConsultation(ligne))) return;')]);
  dit('F4 choisir la tete reprend sa consultation du jour', [true, true],
    [page.includes('const ligne = repriseDuJour(consultationsRubisStore.get(), m.client, aujourdhui);'), page.includes('if (etatAReprendre(candidat, ligne)) {')]);
  dit('F5 un poste ne reprend pas son propre echo', true, page.includes('if (!ligneDuJour || ligneDuJour.poste === monPoste()) return;'));
  dit('F5 et ce qu un autre poste a ecrit s apprend avant toute reprise', true,
    /if \(!ligneDuJour \|\| ligneDuJour\.poste === monPoste\(\)\) return;\s*reunisLesEcrits\(ligneDuJour\);/.test(page));
}

/* ── G. L'ARCHIVE : retrouver et rouvrir (23 décembre 2026) ── */
{
  const ligne = (clientId: string, jour: string, x: Partial<ConsultationRubis> = {}): ConsultationRubis => ({
    id: idDeLaConsultation(clientId, jour), branchId: 'br-1', clientId, jour, etat: { temps: 2, rep: {} }, commenceeLe: `${jour}T09:00:00.000Z`, majLe: `${jour}T09:30:00.000Z`, ...x,
  });
  const toutes = [
    ligne('c-1', '2026-11-03', { bilanNom: 'Suivi', par: 'Aya', ecrit: { signature: 's', devisId: 'd-1', devisNumero: 'MND-D-2026-0001', bilanId: 'b-1', bilanNumero: 'MND-BS-2026-0007' } }),
    ligne('c-2', '2026-12-20'),
    ligne('c-1', '2026-12-22', { bilanNom: 'Restauration', par: 'Brice' }),
    ligne('c-1', '2026-12-23', { bilanNom: 'Projet' }),
    ligne('c-1', '2026-12-10', { bilanNom: 'Suivi', majLe: '2026-12-23T11:00:00.000Z', ecrit: { signature: 's2', devisId: 'd-2', devisNumero: 'MND-D-2026-0004' } }),
  ];
  dit('G1 toutes ses consultations, la plus recente d abord, celle du jour comprise, jamais celles d une autre tete',
    ['2026-12-23', '2026-12-22', '2026-12-10', '2026-11-03'], sesConsultations(toutes, 'c-1').map((c) => c.jour));
  dit('G1b une tete sans consultation : rien', [], sesConsultations(toutes, 'c-3'));
  dit('G2 une consultation finie se dit : le bilan, qui, le devis, le bilan remis',
    { titre: '3 novembre 2026', details: ['Suivi', 'par Aya', 'devis MND-D-2026-0001', 'bilan MND-BS-2026-0007'], duJour: false, terminee: true },
    consultationDite(toutes[0], '2026-12-23'));
  dit('G2b une consultation arretee en route se dit en cours',
    { titre: '22 décembre 2026', details: ['Restauration', 'par Brice', 'en cours, pas terminée'], duJour: false, terminee: false },
    consultationDite(toutes[2], '2026-12-23'));
  dit('G2c celle du jour se dit aujourd hui', { titre: '23 décembre 2026 · aujourd’hui', duJour: true }, (({ titre, duJour }) => ({ titre, duJour }))(consultationDite(toutes[3], '2026-12-23')));
  dit('G2d retouchee un autre jour, la ligne le dit, et garde son jour',
    ['10 décembre 2026', 'Suivi · devis MND-D-2026-0004 · retouchée le 23 décembre 2026'],
    (({ titre, details }) => [titre, details.join(' · ')])(consultationDite(toutes[4], '2026-12-23')));
  dit('G3 le jour de l ecran : celui de la consultation rouverte pour la tete assise', '2026-12-22', jourDeLaConsultation({ clientId: 'c-1', jour: '2026-12-22' }, 'c-1', '2026-12-23'));
  dit('G3b une autre tete assise : ce jour-ci', '2026-12-23', jourDeLaConsultation({ clientId: 'c-1', jour: '2026-12-22' }, 'c-2', '2026-12-23'));
  dit('G3c rien de rouvert : ce jour-ci', '2026-12-23', jourDeLaConsultation(null, 'c-1', '2026-12-23'));
  dit('G3d un jour mal forme ne commande rien', '2026-12-23', jourDeLaConsultation({ clientId: 'c-1', jour: 'hier' }, 'c-1', '2026-12-23'));
  /* La veille remise reste la veille (24 décembre 2026). */
  dit('G3e remise hier (temps 4, jour d hier) : hier', '2026-12-23', jourDeLaConsultation(null, 'c-1', '2026-12-24', { jour: '2026-12-23', temps: 4 }));
  dit('G3f commencee hier, pas remise (temps 2) : ce jour-ci', '2026-12-24', jourDeLaConsultation(null, 'c-1', '2026-12-24', { jour: '2026-12-23', temps: 2 }));
  dit('G3g remise ce jour-ci : ce jour-ci', '2026-12-24', jourDeLaConsultation(null, 'c-1', '2026-12-24', { jour: '2026-12-24', temps: 4 }));
  dit('G3h un brouillon d avant (sans jour), remis, des ecrits d hier seulement : hier', '2026-12-23', jourDeLaConsultation(null, 'c-1', '2026-12-24', { temps: 4 }, ['2026-12-22', '2026-12-23']));
  dit('G3i … mais un ecrit de ce jour-ci aussi : ce jour-ci', '2026-12-24', jourDeLaConsultation(null, 'c-1', '2026-12-24', { temps: 4 }, ['2026-12-23', '2026-12-24']));
  dit('G3j … sans aucun ecrit : ce jour-ci', '2026-12-24', jourDeLaConsultation(null, 'c-1', '2026-12-24', { temps: 4 }, []));
  dit('G3k la consultation rouverte passe avant le brouillon', '2026-12-20', jourDeLaConsultation({ clientId: 'c-1', jour: '2026-12-20' }, 'c-1', '2026-12-24', { jour: '2026-12-23', temps: 4 }));
  dit('G3l les jours ecrits d une tete : ses cles du poste et ses lignes avec un ecrit, tries', ['2026-12-21', '2026-12-23', '2026-12-24'],
    joursEcritsDe('c-1', ['c-1|2026-12-24', 'c-2|2026-12-23', 'c-1|hier'], [{ clientId: 'c-1', jour: '2026-12-23', ecrit: { devisId: 'd' } }, { clientId: 'c-1', jour: '2026-12-22' }, { clientId: 'c-1', jour: '2026-12-21', ecrit: {} }, { clientId: 'c-2', jour: '2026-12-20', ecrit: {} }]));
  dit('G3m le brouillon repris d une ligne rouverte porte son jour', '2026-12-22', etatRepris({}, { id: 'cr-c-1-2026-12-22', branchId: 'b', clientId: 'c-1', jour: '2026-12-22', etat: {}, commenceeLe: 't', majLe: 't' } as never).jour);
  dit('G4 ce que l ecran dit en rouvrant', 'Consultation du 22 décembre 2026, rouverte : ce qu’elle réécrit retouche le même devis.', rouvertureDite('2026-12-22'));
  const page = lis('src/apps/trone/routes/clients/rubis/LaConsultation.tsx');
  dit('G5 l ecran travaille sur le jour de la consultation : la cle des ecrits, la ligne, le comptage, la note, le bilan', [true, true, true, true, true, true],
    [page.includes('const jourC = jourDeLaConsultation(rouverte, S.client, aujourdhui, S, joursDeSesEcrits);'), page.includes('const cleDuJour = (cle: string | number) => `${cle}|${jourC}`;'),
      page.includes('branchId: branch.id, clientId: clientDeLaLigne, jour: jourC, etat, ecrit: ecritAlors, bilanNom,'), page.includes('poseUnComptage(clientId, { iso: jourC, locks: appris.locks,'),
      page.includes('const note = noteDeRubis(faits, jourLong(jourC), argent);'), page.includes('const champs = bilanDeRubis(faits, { branchId: branch.id, clientId, numero, jour: jourC, devisRemis: !!suite.devisRemis,')]);
  dit('G5b le devis et les places restent a ce jour-ci', [true, true],
    [page.includes("consultationDeduite: rem.consultationDeduite, jour: aujourdhui });"), page.includes('offreDeRubis(faits, { cible, jour: aujourdhui,')]);
  dit('G6 rouvrir reprend l etat et les ecrits de la ligne, et le dit ; une autre tete referme', [true, true, true],
    [page.includes('brouillonStore.set((prev) => ({ ...ETAT_INITIAL, ...etatRepris(prev as Record<string, unknown>, ligne) }) as EtatRubis);'),
      page.includes('setAvis(rouvertureDite(ligne.jour));'), page.includes("if (rouverteStore.get() && rouverteStore.get()?.clientId !== m.client) rouverteStore.set(null);")]);
  dit('G7 la fiche mene a la consultation de ce jour-la, et la carte rouvre la derniere', [true, true, true],
    [lis('src/apps/trone/routes/clients/_shared.tsx').includes('${jour ? `&jour=${encodeURIComponent(jour)}` : \'\'}'),
      lis('src/apps/trone/routes/clients/Customers.tsx').includes('navigate(lienDeLaConsultation(client.id, c.jour))'),
      /rouvre: \(clientId\) => \{\s*const derniere = sesConsultationsPassees\(consultationsRubisStore\.get\(\), clientId, aujourdhui\)\[0\];\s*if \(derniere\) rouvre\(derniere\);/.test(page)]);
  dit('G8 le bandeau dit la consultation rouverte et la referme d un toucher', [true, true],
    [page.includes("|| (jourC !== aujourdhui ? rouvertureDite(jourC) : '');"), page.includes('<button type="button" onClick={revientAAujourdhui} style={st(bouton(false))}>')]);
}

console.log(`\n${vus - ko}/${vus} epreuves passent.`);
process.exit(ko === 0 ? 0 : 1);
