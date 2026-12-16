/* Le harnais de `verifie-a-ranger` (17 décembre 2026, Portes du paiement,
   vague D, migration 0300). Construit par esbuild, une panne à la fois
   (posée en mémoire dans le texte de la migration et de son essai, que le
   lanceur passe par RANGER_TEXTES, ou dans un fichier du Trône, que le
   lanceur substitue au regroupement).
   Il vérifie, sans base :
     · la règle de la carte (`a-ranger-pur`) : les parts du registre, la
       ligne entière, la mise à part, les collectes MTN, le droit de l'équipe,
       les pièces proposées ;
     · la collecte rapprochée (`collecte-mtn-pur`) : l'écart, la page, le jour
       qui ne se bloque plus ;
     · le pourboire supprimé (`pourboire-efface-pur`) ;
     · L14 resserré (`receipts`, `caisse-du-soir-pur`).
   Il JOUE dans PGlite (BANC_PGLITE ; sans lui, cette partie SAUTE, dite) :
     · l'essai 0300 sur la base d'avant, puis 0300 deux fois, puis l'essai ;
     · la règle de la carte face à la base : ce que la carte propose à
       l'équipe, la base l'accepte ; ce qu'elle réserve à la direction, la base
       le refuse à l'équipe ; une part rangée ne revient pas, en ligne entière
       non plus ; le surplus revient, pour la direction ;
     · le pourboire supprimé, écrit par l'équipe : la garde 0295 n'y change
       rien (avant, elle remontait le merci).
   Les pièces, les clientes et les transactions sont inventées. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  collecteARanger, droitDeLEquipe, entreesDuRegistre, lEquipePeutPoser, piecesProposees, type PieceProposable,
} from '../src/shared/a-ranger-pur';
import { leRapprochement, retenueDuRdv, statutPourLaPage } from '../src/shared/collecte-mtn-pur';
import { pourboireEfface } from '../src/shared/pourboire-efface-pur';
import { etatDuPointage, type Pointage } from '../src/shared/caisse-du-soir-pur';
import { buildReceipts, type Receipt } from '../src/shared/receipts';
import { montantsPortes } from '../src/shared/une-seule-porte-pur';
import { invoiceResteXof } from '../src/shared/finance-pur';
import { lesCollectesDuRapprochement } from '../src/apps/trone/routes/vente/caisse/ce-que-savait-la-fenetre-pur';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
const racine = process.env.RANGER_RACINE ?? process.cwd();
const TEXTES = process.env.RANGER_TEXTES ? JSON.parse(readFileSync(process.env.RANGER_TEXTES, 'utf8')) as Record<string, string> : {};
const lis = (rel: string): string => TEXTES[rel] ?? readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');

let echecs = 0; let n = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n += 1;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) echecs += 1;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : `\n       obtenu  ${JSON.stringify(obtenu)}\n       attendu ${JSON.stringify(attendu)}`}`);
};

const MAINTENANT = Date.parse('2026-12-17T18:00:00.000Z');
const O = { branchId: 'b1', recoitLesSansMaison: false, maintenantMs: MAINTENANT };
const ligne = (id: string, data: Record<string, unknown>, branch: string | null = 'b1') => ({
  id, branch_id: branch,
  data: { id, provider: 'kkiapay', status: 'success', amountXof: 8000, feesXof: 0, at: '2026-12-17T10:00:00.000Z', ...data },
});
const part = (cle: string, xof: number, raison: string, plus: Record<string, unknown> = {}) => ({
  aRapprocher: raison, aRapprocherXof: xof, aRapprocherDe: { [cle]: { xof, raison, le: '2026-12-17T10:00:05.000Z', ...plus } },
});

/* ── 1. LA RÈGLE DE LA CARTE, SANS BASE ───────────────────────────────── */
{
  const l1 = entreesDuRegistre(ligne('t1', { clientId: 'c1', partnerId: 'reg-r1', ...part('piece_introuvable', 8000, 'piece_introuvable', { pieceId: 'f-x', numero: 'MND-X' }) }), O);
  dit('R1 une part du registre : sa clé, ses francs, sa raison, la pièce visée, la cliente', [1, 'part', 'piece_introuvable', 8000, 'f-x', 'MND-X', 'c1', 'reg-r1'],
    [l1.length, l1[0]?.genre, l1[0]?.cle, l1[0]?.xof, l1[0]?.pieceId, l1[0]?.numero, l1[0]?.clientId, l1[0]?.cibleVisee]);
  dit('R2 une autre maison : rien ; sans maison : la maison principale seule', [0, 0, 1],
    [entreesDuRegistre(ligne('t1', part('k', 100, 'trop_percu'), 'b2'), O).length,
      entreesDuRegistre(ligne('t1', part('k', 100, 'trop_percu'), null), O).length,
      entreesDuRegistre(ligne('t1', part('k', 100, 'trop_percu'), null), { ...O, recoitLesSansMaison: true }).length]);
  dit('R3 un paiement raté, ou d un autre prestataire : rien', [0, 0],
    [entreesDuRegistre(ligne('t1', { status: 'failed', ...part('k', 100, 'trop_percu') }), O).length,
      entreesDuRegistre(ligne('t1', { provider: 'fedapay', ...part('k', 100, 'trop_percu') }), O).length]);
  const deux = entreesDuRegistre(ligne('t1', { aRapprocherDe: { b: { xof: 300, raison: 'trop_percu' }, a: { xof: 200, raison: 'sous_paye' }, z: { xof: 0, raison: 'x' } } }), O);
  dit('R4 plusieurs parts : une ligne chacune, rangées par clé ; une part à zéro ne compte pas', [['a', 200], ['b', 300]], deux.map((e) => [e.cle, e.xof]));
  dit('R5 une ligne sur aucune pièce, récente : entière ; rangée, posée, ciblée, ou vieille de plus de 45 jours : rien', [['entiere', 'sur_aucune_piece', 8000], 0, 0, 0, 0],
    [((e) => [e?.genre, e?.raison, e?.xof])(entreesDuRegistre(ligne('t1', {}), O)[0]),
      entreesDuRegistre(ligne('t1', { rangee: true }), O).length,
      entreesDuRegistre(ligne('t1', { poseLe: '2026-12-17T11:00:00Z' }), O).length,
      entreesDuRegistre(ligne('t1', { partnerId: 'rdv-1' }), O).length,
      entreesDuRegistre(ligne('t1', { at: '2026-10-01T10:00:00.000Z' }), O).length]);
  dit('R6 mise à part par la relève : entière, sa raison', [['mise-a-part', 'montant_different', 8000, '']],
    entreesDuRegistre(ligne('t1', { partnerId: 'cmd-1', releve: 'refusee', releveRaison: 'montant_different' }), O).map((e) => [e.genre, e.raison, e.xof, e.cle]));
  dit('R7 « pas à elle » se lit par clé, avec son mot', [{ par: 'Awa', le: 'x', mot: 'sa soeur' }, undefined],
    entreesDuRegistre(ligne('t1', { aRapprocherDe: { a: { xof: 1, raison: 'sous_paye' }, b: { xof: 1, raison: 'sous_paye' } }, pasAElle: { a: { par: 'Awa', le: 'x', mot: 'sa soeur' } } }), O).map((e) => e.pasAElle));
  const e = (o: Record<string, unknown>) => ({ genre: 'part' as const, raison: 'sous_paye', clientId: 'c1', ...o });
  dit('R8 le droit de l équipe : sa cliente oui ; trop-perçu, pas à elle, cliente inconnue, ligne entière : la direction', [true, 'trop_percu', 'pas_a_elle', 'cliente_inconnue', 'ligne_entiere'],
    [droitDeLEquipe(e({})).ok, (droitDeLEquipe(e({ raison: 'trop_percu' })) as Any).pourquoi, (droitDeLEquipe(e({ pasAElle: { par: 'a', le: 'b', mot: 'cde' } })) as Any).pourquoi,
      (droitDeLEquipe(e({ clientId: undefined })) as Any).pourquoi, (droitDeLEquipe(e({ genre: 'entiere' })) as Any).pourquoi]);
  const P = (id: string, o: Partial<PieceProposable>): PieceProposable => ({ id, number: id.toUpperCase(), kind: 'facture', status: 'envoyée', clientId: 'c1', date: '2026-12-17', resteXof: 5000, ...o });
  const pieces = [P('f1', { resteXof: 7000 }), P('f2', { resteXof: 2000 }), P('f3', { clientId: 'c2' }), P('f4', { resteXof: 0 }), P('f5', { status: 'annulée' }), P('f6', { kind: 'devis' }),
    P('f7', { fx: { code: 'EUR' } }), P('f8', { clientId: 'c9', forClientId: 'c1', date: '2026-12-10', resteXof: 8000 }), P('fn', { clientId: 'c3', resteXof: 100 })];
  dit('R9 les pièces proposées : la pièce nommée qui doit encore, puis celles de sa cliente (payeuse ou soignée), le jour le plus proche, puis le reste le plus proche ; trois au plus',
    ['fn', 'f1', 'f2'], piecesProposees({ pieceId: 'fn', clientId: 'c1', at: '2026-12-17T10:00:00Z', le: '', xof: 8000 }, pieces).map((p) => p.id));
  dit('R10 sans pièce nommée : la soignée vient après le même jour', ['f1', 'f2', 'f8'], piecesProposees({ clientId: 'c1', at: '2026-12-17T10:00:00Z', le: '', xof: 8000 }, pieces).map((p) => p.id));
  dit('R11 l équipe pose sur sa cliente, au plus le reste ; jamais une autre cliente', [true, false, false, true],
    [lEquipePeutPoser({ ...e({}), xof: 2000 }, pieces[1]), lEquipePeutPoser({ ...e({}), xof: 2001 }, pieces[1]), lEquipePeutPoser({ ...e({}), xof: 10 }, pieces[2]), lEquipePeutPoser({ ...e({}), xof: 10 }, pieces[7])]);

  /* Les collectes MTN. */
  const c = (o: Record<string, unknown>) => ({ reference: 'aaaaaaaa-1111-4111-8111-111111111111', genre: 'reglement', etat: 'recu', montant_xof: 10160, repondu_le: '2026-12-17T10:00:00.000Z', pose_le: null, a_rapprocher: null, rapprochee: null, ...o });
  dit('R12 MTN reçu, rien de posé depuis un quart d heure : à poser ; depuis cinq minutes : pas encore ; posé : rien', ['mtn-a-poser', null, null],
    [collecteARanger(c({}), { maintenantMs: MAINTENANT })?.genre ?? null, collecteARanger(c({ repondu_le: new Date(MAINTENANT - 300_000).toISOString() }), { maintenantMs: MAINTENANT }),
      collecteARanger(c({ pose_le: '2026-12-17T10:00:01Z' }), { maintenantMs: MAINTENANT })]);
  dit('R13 à rapprocher : dedans ; rapprochée sans écart : dehors ; rapprochée avec un écart : l excédent ; tranché : dehors', [['mtn-a-rapprocher', 10160], null, ['mtn-excedent', 160], null],
    [((x) => x && [x.genre, x.xof])(collecteARanger(c({ a_rapprocher: 'rien_pose' }), { maintenantMs: MAINTENANT })),
      collecteARanger(c({ a_rapprocher: 'rien_pose', rapprochee: { ecartXof: 0 } }), { maintenantMs: MAINTENANT }),
      ((x) => x && [x.genre, x.xof])(collecteARanger(c({ a_rapprocher: 'rien_pose', rapprochee: { ecartXof: 160, pieceId: 'f1' } }), { maintenantMs: MAINTENANT })),
      collecteARanger(c({ a_rapprocher: 'rien_pose', rapprochee: { ecartXof: 160, excedent: { par: 'x', le: 'y', mot: 'rendu' } } }), { maintenantMs: MAINTENANT })]);
  dit('R14 un essai, une demande en attente : jamais à ranger', [null, null],
    [collecteARanger(c({ genre: 'essai' }), { maintenantMs: MAINTENANT }), collecteARanger(c({ etat: 'attente' }), { maintenantMs: MAINTENANT })]);
  dit('R15 le jour d une collecte : celui de Cotonou', '2026-12-18', collecteARanger(c({ repondu_le: '2026-12-17T23:30:00.000Z' }), { maintenantMs: MAINTENANT + 86_400_000 })?.jour);
}

/* ── 2. LA COLLECTE RAPPROCHÉE ─────────────────────────────────────────── */
{
  const c = { montant_xof: 10160, frais_ajoutes_xof: 160, pourboire_xof: 0 };
  const r = leRapprochement(c, 9000, { par: 'Dir', le: '2026-12-17T18:00:00Z', pieceId: 'f1', numero: 'MND-1' });
  dit('C1 le rapprochement : la part pour la pièce moins le merci moins ce qui est posé (frais ajoutés hors)', { par: 'Dir', le: '2026-12-17T18:00:00Z', pieceId: 'f1', numero: 'MND-1', poseXof: 9000, merciXof: 0, ecartXof: 1000 }, r);
  dit('C2 le merci est hors de l écart ; jamais d écart négatif', [0, 0],
    [leRapprochement({ ...c, pourboire_xof: 1000 }, 9000, { par: 'a', le: 'b', pieceId: 'f' }).ecartXof, leRapprochement(c, 20000, { par: 'a', le: 'b', pieceId: 'f' }).ecartXof]);
  const base = { genre: 'reglement' as const, etat: 'recu' as const, montant_xof: 10160, raison: null, pose_le: null, a_rapprocher: 'rien_pose' };
  dit('C3 la page : à rapprocher, puis reçu une fois rapprochée', ['a-rapprocher', 'recu'], [statutPourLaPage(base).etat, statutPourLaPage({ ...base, rapprochee: r }).etat]);
  const jour = Date.parse('2026-12-17T12:00:00Z');
  const col = { rdv_id: 'rdv-1', genre: 'reglement' as const, etat: 'recu' as const, demande_le: '2026-12-17T09:00:00Z', repondu_le: '2026-12-17T09:01:00Z', pose_le: null, a_rapprocher: 'rien_pose' };
  dit('C4 le jour se bloque tant qu elle est à rapprocher, plus une fois rapprochée', ['a_rapprocher', null], [retenueDuRdv([col], 'rdv-1', jour), retenueDuRdv([{ ...col, rapprochee: r }], 'rdv-1', jour)]);
  dit('C5 le rapprochement du Trône lit la marque du serveur, même sans la pièce sur le poste', [null, 'rien_pose'],
    [lesCollectesDuRapprochement([{ reference: 'r1', a_rapprocher: 'rien_pose', rapprochee: { pieceId: 'ailleurs', ecartXof: 0 } }], [])[0].a_rapprocher,
      lesCollectesDuRapprochement([{ reference: 'r1', a_rapprocher: 'rien_pose' }], [])[0].a_rapprocher]);
}

/* ── 3. LE POURBOIRE SUPPRIMÉ ─────────────────────────────────────────── */
const PIECE_MERCI = () => ({
  tipXof: 1500,
  payments: [{ id: 'pay-1', amountXof: 5000 }, { id: 'kkia-tx1', amountXof: 7000 }],
  reglementsEnLigne: [{ id: 'kkia-tx1', pourboireXof: 1000 }, { id: 'kkia-partie', pourboireXof: 400 }],
  pourboiresPoses: [{ jour: '2026-12-16', caisse: 'Espèces', xof: 500 }, { jour: '2026-12-17', caisse: 'KkiaPay', xof: 1000, versementId: 'kkia-tx1' }, { jour: '2026-12-17', caisse: 'KkiaPay', xof: 400, versementId: 'kkia-partie' }],
});
{
  dit('E1 le merci payé en ligne reste (celui des versements encore sur la pièce), la ligne du comptoir part', { tipXof: 1000, pourboiresPoses: [{ jour: '2026-12-17', caisse: 'KkiaPay', xof: 1000, versementId: 'kkia-tx1' }], resteXof: 1000 }, pourboireEfface(PIECE_MERCI()));
  dit('E2 sans merci en ligne : zéro, et plus aucune ligne posée (m-3)', { tipXof: 0, pourboiresPoses: undefined, resteXof: 0 },
    pourboireEfface({ tipXof: 800, payments: [{ id: 'pay-1', amountXof: 5000 }], pourboiresPoses: [{ jour: '2026-12-16', caisse: 'Espèces', xof: 800 }] }));
  dit('E3 jamais plus que la pièce ne portait', 300, pourboireEfface({ ...PIECE_MERCI(), tipXof: 300 }).tipXof);
  dit('E4 une clé du comptoir ne passe pas pour une clé du serveur', undefined,
    pourboireEfface({ tipXof: 500, payments: [{ id: 'pay-1', amountXof: 1 }], reglementsEnLigne: [], pourboiresPoses: [{ jour: 'x', caisse: 'y', xof: 500, versementId: 'pay-1' }] }).pourboiresPoses);
}

/* ── 4. L14 RESSERRÉ ───────────────────────────────────────────────────── */
{
  const piece: Any = {
    id: 'f-momo', branchId: 'b1', kind: 'facture', number: 'MND-M', clientId: 'c1', date: '2026-12-17', status: 'payée', globalDiscountPct: 0,
    lines: [{ label: 'Rituel', qty: 1, unitXof: 9000, discountPct: 0 }],
    payments: [
      { id: 'v-sans', amountXof: 5000, method: 'MTN MoMo', cashbox: 'MTN MoMo', date: '2026-12-17', trace: { momo: { lue: 'tapee', mot: 'pas de ref', aPointer: true } } },
      { id: 'v-ref', amountXof: 3000, method: 'MTN MoMo', cashbox: 'MTN MoMo', date: '2026-12-17', trace: { momo: { lue: 'tapee', ref: '1234567890', aPointer: false } } },
      { id: 'v-pointe', amountXof: 1000, method: 'MTN MoMo', cashbox: 'MTN MoMo', date: '2026-12-17', trace: { momo: { lue: 'tapee', aPointer: true, pointeLe: '2026-12-17T19:00:00Z' } } },
    ],
  };
  const rs: Receipt[] = buildReceipts({
    branchId: 'b1', invoices: [piece], online: [], appointments: [], credits: [], formation: [], abonnements: [],
    nameOf: () => 'Cliente', apptLabel: () => '', horsActivite: [], recoitLesSansMaison: true,
  } as Any);
  const de = (id: string) => rs.find((r) => r.id === `r-inv-f-momo-${id}`);
  dit('L1 le MTN noté sans référence porte « à pointer au relevé » ; avec sa référence, ou déjà pointé : non', [true, undefined, undefined],
    [de('v-sans')?.aPointerAuReleve, de('v-ref')?.aPointerAuReleve, de('v-pointe')?.aPointerAuReleve]);
  const r = de('v-sans')!;
  const p = (comment: 'main' | 'releve'): Map<string, Pointage> => new Map([[r.id, { id: r.id, branchId: 'b1', date: r.date, montantXof: r.amountXof, comment, par: 'x', le: 'y' } as Pointage]]);
  dit('L2 une coche à la main ne le pointe pas ; le relevé, oui ; une autre ligne se coche toujours', ['a-pointer', 'releve', 'main'],
    [etatDuPointage(r, p('main'), []), etatDuPointage(r, p('releve'), []), etatDuPointage({ ...r, aPointerAuReleve: undefined }, p('main'), [])]);
}

/* ── 5. DANS PGLITE ────────────────────────────────────────────────────── */
const M0262 = lis('supabase/migrations/0262_les_ecritures_qui_ne_changent_rien.sql');
const fonctionDe = (sql: string, nom: string): string => {
  const i = sql.indexOf(`create or replace function public.${nom}()`);
  const k = sql.indexOf('end $$;', i);
  return i < 0 ? '' : sql.slice(i, k + 7);
};
const MAISON = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  grant anon, authenticated, service_role to current_user;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  create function public.touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
  create table public.invoices (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
  create table public.payments (id text primary key, branch_id text, data jsonb not null, updated_at timestamptz not null default now());
  create table public.appointments (id text primary key, branch_id text, data jsonb, updated_at timestamptz not null default now());
  create table public.collectes_mtn (reference uuid primary key, genre text, etat text, montant_xof numeric, a_rapprocher text, updated_at timestamptz not null default now());
  create table public.invoice_audit (id bigserial primary key, invoice_id text not null, branch_id text, numero text, auteur uuid,
    fait_le timestamptz not null default now(), avant jsonb not null, apres jsonb not null);
  grant all on all tables in schema public to anon, authenticated, service_role;
  ${fonctionDe(M0262, 'a_rien_a_ecrire')}
  ${fonctionDe(M0262, 'l_heure_ne_bouge_pas')}
  create trigger a_rien_a_ecrire before update on public.invoices for each row execute function public.a_rien_a_ecrire();
  create trigger invoices_touch before update on public.invoices for each row execute function public.touch_updated_at();
  create trigger z_l_heure_ne_bouge_pas before update on public.invoices for each row execute function public.l_heure_ne_bouge_pas();
  create trigger payments_touch before update on public.payments for each row execute function public.touch_updated_at();
`;

async function laBase(): Promise<Any> {
  const dossier = process.env.BANC_PGLITE;
  if (!dossier) return null;
  try {
    const m = await import(pathToFileURL(path.join(dossier, 'node_modules/@electric-sql/pglite/dist/index.js')).href);
    return m?.PGlite ?? null;
  } catch { return null; }
}
/* PGlite se croit dans un navigateur quand `window` existe (la bannière du lanceur le pose pour les magasins) : on le retire. */
delete (globalThis as Any).window;
delete (globalThis as Any).document;
const PGlite = await laBase();

const essai = async (db: Any): Promise<string> => {
  try { await db.exec(lis('supabase/essai_0300_a_blanc.sql')); return 'sans erreur'; } catch (e) { return String((e as Error).message ?? e); }
};

if (!PGlite) {
  console.log('SAUTE  PGlite absent (BANC_PGLITE) : la migration et l essai ne sont pas joués.');
} else {
  const db = new PGlite();
  await db.exec(MAISON);
  for (const f of ['0266_une_seule_porte', '0282_retire_le_versement', '0295_la_garde_des_versements', '0297_le_merci_a_son_jour']) await db.exec(lis(`supabase/migrations/${f}.sql`));
  const avant = await essai(db);
  dit('P1 l essai sur la base d avant 0300 : il tient, et ne laisse rien', [true, 0],
    [avant.startsWith('ESSAI 0300 : TIENT'), (await db.query('select count(*)::int as k from public.invoices')).rows[0].k]);
  if (!avant.startsWith('ESSAI 0300 : TIENT')) console.log(`       ${avant}`);
  let passe = 'oui';
  try { await db.exec(lis('supabase/migrations/0300_le_soir_range.sql')); await db.exec(lis('supabase/migrations/0300_le_soir_range.sql')); } catch (e) { passe = String((e as Error).message); }
  dit('P2 0300 passe, et se rejoue', 'oui', passe);
  const apres = await essai(db);
  dit('P3 l essai rejoué après la migration : il tient', true, apres.startsWith('ESSAI 0300 : TIENT'));
  if (!apres.startsWith('ESSAI 0300 : TIENT')) console.log(`       ${apres}`);

  /* La règle de la carte face à la base. */
  const piece = (id: string, client: string, xof: number, payes: Any[] = [], plus: Record<string, unknown> = {}) => ({
    id, branch_id: 'b1',
    data: { id, kind: 'facture', status: 'envoyée', number: id.toUpperCase(), date: '2026-12-17', clientId: client, branchId: 'b1', lines: [{ label: 'Rituel', qty: 1, unitXof: xof, discountPct: 0 }], globalDiscountPct: 0, payments: payes, ...plus },
  });
  const pieces = [
    piece('banc-f1', 'c1', 12000, [{ id: 'banc-cash', amountXof: 5000, method: 'Espèces', date: '2026-12-17' }]),
    piece('banc-f2', 'c2', 10000),
    piece('banc-f3', 'c1', 2000),
  ];
  for (const p of pieces) await db.query('insert into public.invoices (id, branch_id, data) values ($1, $2, $3)', [p.id, p.branch_id, p.data]);
  const lignes = [
    ligne('banc-t1', { clientId: 'c1', partnerId: 'reg-r1', ...part('piece_introuvable', 8000, 'piece_introuvable') }),
    ligne('banc-t2', { amountXof: 2000, clientId: 'c1', cibleVisee: 'rdv-x', ...part('sous_paye', 2000, 'sous_paye') }),
    ligne('banc-t3', { amountXof: 1500, clientId: 'c1', ...part('piece_annulee', 1500, 'piece_annulee') }),
  ];
  for (const l of lignes) await db.query('insert into public.payments (id, branch_id, data) values ($1, $2, $3)', [l.id, l.branch_id, l.data]);
  const relisLaLigne = async (id: string) => (await db.query('select id, branch_id, data from public.payments where id = $1', [id])).rows[0];
  const lesPieces = async (): Promise<PieceProposable[]> => (await db.query('select data from public.invoices where id like $1 order by id', ['banc-%'])).rows.map((r: Any) => ({
    id: r.data.id, number: r.data.number, kind: r.data.kind, status: r.data.status, clientId: r.data.clientId, forClientId: r.data.forClientId, date: r.data.date, fx: r.data.fx, resteXof: invoiceResteXof(r.data),
  }));
  const range = async (reg: string, cle: string, pieceId: string, direction: boolean) =>
    (await db.query('select public.range_sur_sa_piece($1, $2, $3, $4) as r', [reg, cle, pieceId, { par: direction ? 'Dir' : 'Equipe', direction }])).rows[0].r;

  const e1 = entreesDuRegistre(await relisLaLigne('banc-t1'), O)[0];
  const ps = await lesPieces();
  const f1 = ps.find((p) => p.id === 'banc-f1')!; const f2 = ps.find((p) => p.id === 'banc-f2')!;
  dit('P4 la carte propose à l équipe la pièce de sa cliente ; elle ne lui offre pas une part plus grande que le reste, ni une autre cliente',
    [['banc-f1', 'banc-f3'], false, false], [piecesProposees(e1, ps).map((p) => p.id), lEquipePeutPoser(e1, f1), lEquipePeutPoser(e1, f2)]);
  dit('P5 la base dit la même chose à l équipe : le reste dépassé, l autre cliente', [['depasse_le_reste', 7000], 'autre_cliente'],
    [((r) => [r.raison, Number(r.resteXof)])(await range('banc-t1', 'piece_introuvable', 'banc-f1', false)), (await range('banc-t1', 'piece_introuvable', 'banc-f2', false)).raison]);
  const r1 = await range('banc-t1', 'piece_introuvable', 'banc-f1', true);
  dit('P6 la direction range : 7 000 sur la pièce, le surplus reste au registre', [true, 7000, 0], [r1.ok, Number(r1.versementXof), Number(r1.resteXof)]);
  const apresT1 = entreesDuRegistre(await relisLaLigne('banc-t1'), O);
  dit('P7 la part rangée ne revient pas ; le surplus revient, sous la clé dérivée, pour la direction', [[['kkia-banc-t1-banc-f1', 1000, 'trop_percu']], 'trop_percu'],
    [apresT1.map((e) => [e.cle, e.xof, e.raison]), (droitDeLEquipe(apresT1[0]) as Any).pourquoi]);
  dit('P7b la critique #6 : le surplus ne revient pas sur la pièce qui porte déjà la transaction (clé dérivée)', 'porte_deja_la_transaction',
    (await range('banc-t1', 'kkia-banc-t1-banc-f1', 'banc-f1', true)).raison);
  const lesDonnees = async () => (await db.query('select data from public.invoices where id like $1 order by id', ['banc-%'])).rows.map((r: Any) => r.data);
  dit('P8 la pièce porte la transaction : le registre ne la compte plus qu une fois', 7000, montantsPortes({ pieces: await lesDonnees(), rdvs: [] }).get('banc-t1'));

  const e2 = entreesDuRegistre(await relisLaLigne('banc-t2'), O)[0];
  const f3 = (await lesPieces()).find((p) => p.id === 'banc-f3')!;
  const r2 = await range('banc-t2', 'sous_paye', 'banc-f3', false);
  dit('P9 ce que la carte offre à l équipe, la base l accepte ; ensuite plus rien, ni part ni ligne entière', [true, true, []],
    [lEquipePeutPoser(e2, f3), r2.ok, entreesDuRegistre(await relisLaLigne('banc-t2'), O)]);
  const m = (await db.query('select public.marque_pas_a_elle($1, $2, $3, $4) as r', ['banc-t3', 'piece_annulee', { par: 'Equipe', direction: false }, 'payé par sa soeur'])).rows[0].r;
  const e3 = entreesDuRegistre(await relisLaLigne('banc-t3'), O)[0];
  const r3 = await range('banc-t3', 'piece_annulee', 'banc-f2', false);
  dit('P10 « pas à elle » : la carte le lit et le réserve à la direction ; la base le refuse à l équipe', [true, 'payé par sa soeur', 'pas_a_elle', 'pour_la_direction', 'pas_a_elle'],
    [m.ok, e3.pasAElle?.mot, (droitDeLEquipe(e3) as Any).pourquoi, r3.raison, r3.pourquoi]);

  /* Le pourboire supprimé, écrit par l'équipe, sous la garde 0295. */
  const merci = { id: 'banc-merci', ...piece('banc-merci', 'c1', 12000, [], { status: 'payée', ...PIECE_MERCI() }) };
  merci.data.payments = PIECE_MERCI().payments.map((v) => ({ ...v, method: v.id.startsWith('kkia') ? 'KkiaPay' : 'Espèces', date: '2026-12-17' }));
  await db.query('insert into public.invoices (id, branch_id, data) values ($1, $2, $3)', [merci.id, 'b1', merci.data]);
  const ecrisEnEquipe = async (data: Any) => {
    await db.exec(`set role authenticated; select set_config('request.jwt.claims', '{"role":"authenticated"}', false);`);
    try { await db.query('update public.invoices set data = $1 where id = $2', [data, 'banc-merci']); } finally { await db.exec(`reset role; select set_config('request.jwt.claims', '', false);`); }
    return (await db.query('select data from public.invoices where id = $1', ['banc-merci'])).rows[0].data;
  };
  const lue = (await db.query('select data from public.invoices where id = $1', ['banc-merci'])).rows[0].data;
  const ef = pourboireEfface(lue);
  const ecrite = await ecrisEnEquipe({ ...lue, tipXof: ef.tipXof, pourboiresPoses: ef.pourboiresPoses });
  dit('P11 le geste écrit ce que la garde attend : elle n y change rien (le merci en ligne reste, la ligne du comptoir part)', [1000, [1000]],
    [Number(ecrite.tipXof), (ecrite.pourboiresPoses ?? []).map((x: Any) => Number(x.xof))]);
  const ancien = await ecrisEnEquipe({ ...lue, tipXof: 0 });
  dit('P12 témoin : l ancien geste (tipXof 0, lignes laissées) était remonté par la garde', 1000, Number(ancien.tipXof));
}

console.log(`RESULTAT ${JSON.stringify({ echecs, n })}`);
console.log(echecs ? `\n${echecs} echec(s) sur ${n}.` : `\nÀ ranger ce soir : tout tient (${n} controles).`);
process.exit(echecs ? 1 : 0);
