/* Le harnais de `verifie-la-garde-des-versements` (16 décembre 2026, les
   Portes du paiement, vague B des lots serveur, migration 0295). Construit
   par esbuild, une panne à la fois (posée en mémoire dans le texte de la
   migration et de son essai, que le lanceur passe par GARDE_TEXTES). Du
   Trône, deux règles pures seulement : le lanceur bouchonne le serveur et la
   synchronisation qu'elles importent.
   Il JOUE dans PGlite (BANC_PGLITE=<dossier qui porte
   node_modules/@electric-sql/pglite> ; sans lui, tout SAUTE, dit) :
     · la garde, sur une table `invoices` qui porte les déclencheurs de la
       base dans leur ordre (`a_rien_a_ecrire`, la garde, `invoice_trace_modif`,
       `invoices_touch`, `z_l_heure_ne_bouge_pas`), avec 0266 (la porte, le
       reste de la pièce) et 0282 (la voie nommée) ;
     · le poste en retard, l'équipe, le serveur, l'éditeur : tous gardés ;
     · la règle du Trône (`estUneCleDuServeur`) et celle de la base : les
       mêmes clés gardées ;
     · « Corriger un versement » (`corrigeLeVersement`) : passe ;
     · l'essai à blanc, avant la migration et rejoué après.
   Les pièces sont inventées. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { estUneCleDuServeur } from '../src/shared/retire-le-versement';
import { corrigeLeVersement } from '../src/shared/caisse-du-versement';
import type { Invoice } from '../src/shared/finance';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
const racine = process.env.GARDE_RACINE ?? process.cwd();
const TEXTES = process.env.GARDE_TEXTES ? JSON.parse(readFileSync(process.env.GARDE_TEXTES, 'utf8')) as Record<string, string> : {};
const lis = (rel: string): string => TEXTES[rel] ?? readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');

let echecs = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) echecs += 1;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : `\n       obtenu  ${JSON.stringify(obtenu)}\n       attendu ${JSON.stringify(attendu)}`}`);
};
/** Un objet aux clés rangées : la base range les clés d'un jsonb à sa façon. */
const range = (x: Any): Any => (Array.isArray(x) ? x.map(range) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, range(x[k])])) : x);
const ids = (d: Any): string[] => (Array.isArray(d?.payments) ? d.payments.map((x: Any) => x?.id ?? null) : []);

const M0262 = lis('supabase/migrations/0262_les_ecritures_qui_ne_changent_rien.sql');
const fonctionDe = (sql: string, nom: string): string => {
  const i = sql.indexOf(`create or replace function public.${nom}()`);
  const k = sql.indexOf('end $$;', i);
  return i < 0 ? '' : sql.slice(i, k + 7);
};
const DIRECTION = '11111111-1111-4111-8111-111111111111';
const EQUIPE = '22222222-2222-4222-8222-222222222222';
const MAISON = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  grant anon, authenticated, service_role to current_user;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on all functions in schema auth to anon, authenticated, service_role;
  create function public.touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
  create table public.invoices (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
  create table public.payments (id text primary key, branch_id text, data jsonb not null, updated_at timestamptz not null default now());
  create table public.appointments (id text primary key, branch_id text, data jsonb, updated_at timestamptz not null default now());
  create table public.staff (id text primary key, user_id uuid, role text, created_at timestamptz default now());
  create table public.invoice_audit (id bigserial primary key, invoice_id text not null, branch_id text, numero text, auteur uuid,
    fait_le timestamptz not null default now(), avant jsonb not null, apres jsonb not null);
  grant all on all tables in schema public to anon, authenticated, service_role;
  grant all on all sequences in schema public to anon, authenticated, service_role;
  create function public.est_direction() returns boolean language sql stable security definer set search_path = public as $$
    select exists (select 1 from public.staff where user_id = auth.uid() and role in ('souverain', 'gerant')) $$;
  -- Les déclencheurs que la base porte sur les pièces, dans leur ordre (0015, 0262).
  ${fonctionDe(M0262, 'a_rien_a_ecrire')}
  ${fonctionDe(M0262, 'l_heure_ne_bouge_pas')}
  create function public.invoice_trace_modif() returns trigger language plpgsql security definer set search_path = public as $$
  begin
    if (old.data ->> 'status') = 'payée' and new.data is distinct from old.data then
      insert into public.invoice_audit (invoice_id, branch_id, numero, auteur, avant, apres)
      values (old.id, old.branch_id, old.data ->> 'number', auth.uid(), old.data, new.data);
    end if;
    return new;
  end $$;
  create trigger a_rien_a_ecrire before update on public.invoices for each row execute function public.a_rien_a_ecrire();
  create trigger invoice_trace_modif before update on public.invoices for each row execute function public.invoice_trace_modif();
  create trigger invoices_touch before update on public.invoices for each row execute function public.touch_updated_at();
  create trigger z_l_heure_ne_bouge_pas before update on public.invoices for each row execute function public.l_heure_ne_bouge_pas();
  insert into public.staff (id, user_id, role) values ('s-dir', '${DIRECTION}', 'souverain'), ('s-eq', '${EQUIPE}', 'maitre');
`;

async function laBase(): Promise<Any> {
  const dossier = process.env.BANC_PGLITE;
  if (!dossier) return null;
  try {
    const m = await import(pathToFileURL(path.join(dossier, 'node_modules/@electric-sql/pglite/dist/index.js')).href);
    return m?.PGlite ?? null;
  } catch { return null; }
}
/* PGlite se croit dans un navigateur quand `window` existe : on la retire. */
delete (globalThis as Any).window;
delete (globalThis as Any).document;
const PGlite = await laBase();

const JOUR = '2026-12-16';
const v = (id: string, amountXof: number, o: Record<string, unknown> = {}) => ({ id, amountXof, method: 'Espèces', date: JOUR, time: '10:00', ...o });
const kkia = (id: string, amountXof: number) => v(id, amountXof, { method: 'KkiaPay', cashbox: 'KkiaPay', time: '11:00', note: 'Réglé en ligne' });
const trace = (id: string, montantXof: number, pourboireXof = 0) => ({ id, transactionId: id.replace(/^kkia-/, ''), payeLe: `${JOUR}T11:00:00.000Z`, montantXof, pourboireXof, fraisXof: 0 });
const piece = (o: Record<string, unknown> = {}): Any => ({
  kind: 'facture', status: 'envoyée', number: 'MND-BANC-1', date: JOUR, lines: [{ label: 'Rituel', qty: 1, unitXof: 12000, discountPct: 0 }], globalDiscountPct: 0, ...o,
});
/** La pièce payée du banc : 5 000 au comptoir, 7 000 par KkiaPay avec 1 000 F de merci. */
const payee = (o: Record<string, unknown> = {}): Any => piece({
  status: 'payée', tipXof: 1000, payments: [v('pay-1', 5000), kkia('kkia-tx1', 7000)], reglementsEnLigne: [trace('kkia-tx1', 7000, 1000)], ...o,
});
/** Ce que tient un poste en retard : la pièce d'avant le règlement en ligne. */
const enRetard = (o: Record<string, unknown> = {}): Any => piece({ status: 'envoyée', tipXof: 0, payments: [v('pay-1', 5000)], ...o });

if (!PGlite) {
  console.log('SAUTE la garde jouee dans PGlite : PGlite absent (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite>)');
} else {
  const MIG = lis('supabase/migrations/0295_la_garde_des_versements.sql');
  const base = new PGlite();
  await base.exec(MAISON);
  await base.exec(lis('supabase/migrations/0266_une_seule_porte.sql'));
  await base.exec(lis('supabase/migrations/0282_retire_le_versement.sql'));
  let erreur: string | null = null;
  let controle: Any = null;
  try { const r = await base.exec(MIG); controle = r[r.length - 1]?.rows?.[0] ?? null; await base.exec(MIG); } catch (e) { erreur = String((e as Error)?.message ?? e); }
  dit('G0 la migration passe, et se rejoue', null, erreur);
  if (!erreur) {
    dit('G0 son contrôle : posée, security definer, retirée à l équipe ; sa place, après a_rien_a_ecrire, avant invoice_trace_modif, invoices_touch et z_l_heure_ne_bouge_pas',
      { posee: true, security_definer: true, equipe_peut: false, ordre: 'a_rien_a_ecrire < garde_les_versements_du_serveur < invoice_trace_modif < invoices_touch < z_l_heure_ne_bouge_pas' }, controle);
    const conf = (await base.query("select array_to_string(proconfig, ',') as c from pg_proc where proname = 'garde_les_versements_du_serveur'")).rows[0]?.c;
    dit('G0 search_path = public, pg_temp', true, /search_path=public, pg_temp/.test(String(conf)));

    const un = async (q: string, p: unknown[] = []) => (await base.query(q, p)).rows[0] as Any;
    const pose = async (id: string, data: Any) => { await base.query('delete from public.invoices where id = $1', [id]); await base.query("insert into public.invoices (id, branch_id, data) values ($1, 'b1', $2::jsonb)", [id, JSON.stringify(data)]); };
    const lue = async (id: string): Promise<Any> => (await un('select data from public.invoices where id = $1', [id]))?.data ?? null;
    /** Écrire comme quelqu'un : l'éditeur (rien), l'équipe ou la direction (authenticated), le serveur (service_role). Rend l'erreur, ou null. */
    const ecrit = async (qui: 'editeur' | 'equipe' | 'direction' | 'serveur', sql: string, p: unknown[] = []): Promise<string | null> => {
      try {
        await base.transaction(async (tx: Any) => {
          if (qui === 'serveur') await tx.exec(`select set_config('request.jwt.claims', '{"role":"service_role"}', true); set local role service_role;`);
          else if (qui !== 'editeur') {
            const sub = qui === 'direction' ? DIRECTION : EQUIPE;
            await tx.exec(`select set_config('request.jwt.claims', '${JSON.stringify({ role: 'authenticated', sub })}', true); set local role authenticated;`);
          }
          await tx.query(sql, p);
        });
        return null;
      } catch (e) { return String((e as Error)?.message ?? e); }
    };
    const remplace = (qui: 'editeur' | 'equipe' | 'direction' | 'serveur', id: string, data: Any) =>
      ecrit(qui, 'update public.invoices set data = $2::jsonb where id = $1', [id, JSON.stringify(data)]);

    /* G1 · Le poste en retard (l'éditeur, sans jeton) : tout revient. */
    await pose('f1', payee());
    const e1 = await remplace('editeur', 'f1', enRetard());
    const d1 = await lue('f1');
    dit('G1 un poste en retard efface le versement KkiaPay : il revient ENTIER (montant, moyen, caisse, heure, note), la trace revient, le merci revient, la pièce repasse « payée », aucune erreur',
      [null, ['pay-1', 'kkia-tx1'], range(kkia('kkia-tx1', 7000)), ['kkia-tx1'], 1000, 'payée'],
      [e1, ids(d1), range(d1.payments[1]), ids({ payments: d1.reglementsEnLigne }), d1.tipXof, d1.status]);
    dit('G1 … le retour est noté sur la pièce : la clé, le montant, l instant, une fois', [['kkia-tx1', 7000, 1, true]],
      (d1.versementsRendus ?? []).map((x: Any) => [x.id, x.amountXof, x.fois, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(String(x.le))]));
    dit('G1 … le registre des pièces payées voit la pièce RENDUE (la garde passe avant invoice_trace_modif)', [['pay-1', 'kkia-tx1']],
      (await base.query("select apres from public.invoice_audit where invoice_id = 'f1' order by id desc limit 1")).rows.map((r: Any) => ids(r.apres)));
    await remplace('editeur', 'f1', enRetard());
    const d1b = await lue('f1');
    dit('G1 … rejoué : rendu encore, compté deux fois, une seule entrée', [['pay-1', 'kkia-tx1'], [['kkia-tx1', 2]]],
      [ids(d1b), (d1b.versementsRendus ?? []).map((x: Any) => [x.id, x.fois])]);

    /* G2 · L'équipe (authenticated) et le serveur (service_role) : gardés pareil. */
    for (const qui of ['equipe', 'direction', 'serveur'] as const) {
      await pose('f2', payee());
      const e = await remplace(qui, 'f2', enRetard());
      const d = await lue('f2');
      dit(`G2 ${qui} : la même écriture en retard, le versement revient (la garde tourne avec ses droits à elle)`, [null, ['pay-1', 'kkia-tx1'], 1000, 'payée'],
        [e, ids(d), d.tipXof, d.status]);
    }

    /* G3 · Les clés du serveur : MTN, FedaPay par sa trace, une trace que seule la pièce d'avant connaît. */
    await pose('f3', piece({ status: 'payée', payments: [v('mtn-ref1', 4000, { method: 'MTN MoMo' }), v('lien-fp1', 6000, { method: 'FedaPay' }), v('pay-9', 2000)],
      lines: [{ label: 'Rituel', qty: 1, unitXof: 12000 }], reglementsEnLigne: [trace('lien-fp1', 6000)] }));
    await remplace('equipe', 'f3', piece({ status: 'envoyée', payments: [], lines: [{ label: 'Rituel', qty: 1, unitXof: 12000 }] }));
    const d3 = await lue('f3');
    dit('G3 MTN (`mtn-…`) et une clé que seule la trace connaît (FedaPay) reviennent, la trace aussi ; le versement du comptoir retiré sort', [['mtn-ref1', 'lien-fp1'], ['lien-fp1'], 'envoyée'],
      [ids(d3), ids({ payments: d3.reglementsEnLigne }), d3.status]);

    /* G4 · Ce que le comptoir retire sort. */
    await pose('f4', payee());
    await remplace('equipe', 'f4', { ...payee(), status: 'envoyée', payments: [kkia('kkia-tx1', 7000)] });
    const d4 = await lue('f4');
    dit('G4 un versement du comptoir (`pay-…`) retiré sort : la garde ne garde que le serveur', [['kkia-tx1'], undefined], [ids(d4), d4.versementsRendus]);
    await pose('f4b', piece({ status: 'payée', payments: [v('ip-f4b', 12000)] }));
    await remplace('equipe', 'f4b', piece({ status: 'envoyée', payments: [] }));
    dit('G4 … et le versement d une pièce d avant (`ip-…`) aussi', [], ids(await lue('f4b')));

    /* G5 · La voie nommée (0282). */
    await pose('f5', payee());
    let voie: Any = null;
    await base.exec(`select set_config('request.jwt.claims', '${JSON.stringify({ role: 'authenticated', sub: DIRECTION })}', false);`);
    voie = (await un("select public.retire_le_versement('f5', 'kkia-tx1', 'Remboursée chez KkiaPay') as r")).r;
    await base.exec("select set_config('request.jwt.claims', '', false);");
    const d5 = await lue('f5');
    dit('G5 la direction retire le KkiaPay par la voie nommée : il sort, la trace reste, la pièce repasse « envoyée », rien n est noté rendu', [true, ['pay-1'], ['kkia-tx1'], 'envoyée', undefined],
      [voie?.ok, ids(d5), ids({ payments: d5.reglementsEnLigne }), d5.status, d5.versementsRendus]);
    await remplace('equipe', 'f5', { ...d5, note: 'après le retrait', tipXof: 0 });
    const d5b = await lue('f5');
    dit('G5 … puis une écriture ordinaire (le merci baissé à 0) : rien ne revient, le merci d un versement retiré ne fait plus plancher', [['pay-1'], 0, 'après le retrait'],
      [ids(d5b), d5b.tipXof, d5b.note]);
    await pose('f5c', payee());
    const e5c = await ecrit('direction', "update public.invoices set data = data || jsonb_build_object('payments', jsonb_build_array(data -> 'payments' -> 0)) where id = 'f5c'");
    dit('G5 … la direction elle-même, par une écriture ordinaire (sans la voie nommée) : le versement revient', [null, ['pay-1', 'kkia-tx1']], [e5c, ids(await lue('f5c'))]);
    await pose('f5d', payee());
    let voieAutre: Any = null;
    await base.transaction(async (tx: Any) => {
      await tx.exec("select set_config('mnd.retrait_de_versement', 'f5d:kkia-autre', true);");
      await tx.query("update public.invoices set data = data || jsonb_build_object('payments', jsonb_build_array(data -> 'payments' -> 0)) where id = 'f5d'");
      voieAutre = (await tx.query("select data from public.invoices where id = 'f5d'")).rows[0].data;
    });
    await pose('f5e', payee());
    await base.transaction(async (tx: Any) => {
      await tx.exec("select set_config('mnd.retrait_de_versement', 'f5d:kkia-tx1', true);");
      await tx.query("update public.invoices set data = data || jsonb_build_object('payments', jsonb_build_array(data -> 'payments' -> 0)) where id = 'f5e'");
    });
    dit('G5 … la voie ouverte pour une autre clé, ou pour une autre pièce, n ouvre rien ici', [['pay-1', 'kkia-tx1'], ['pay-1', 'kkia-tx1']], [ids(voieAutre), ids(await lue('f5e'))]);

    /* G6 · Le merci. */
    await pose('f6', payee({ tipXof: 3000 }));
    await remplace('equipe', 'f6', enRetard({ tipXof: 2000 }));
    dit('G6 le merci du comptoir (2 000) que tenait le poste, et celui du serveur (1 000) qui revient avec son versement : 3 000', 3000, (await lue('f6')).tipXof);
    await pose('f6b', payee({ tipXof: 3000 }));
    await remplace('equipe', 'f6b', { ...payee({ tipXof: 3000 }), payments: [v('pay-1', 5000)] });
    dit('G6 … un versement retiré dont le merci était resté sur la pièce : le merci ne double pas (jamais plus que la pièce d avant)', [['pay-1', 'kkia-tx1'], 3000],
      [ids(await lue('f6b')), (await lue('f6b')).tipXof]);
    await pose('f6c', payee({ tipXof: 3000 }));
    await remplace('equipe', 'f6c', payee({ tipXof: 0 }));
    dit('G6 … le merci baissé à 0, versements intacts : il remonte au plancher du serveur (1 000), pas plus', 1000, (await lue('f6c')).tipXof);
    await pose('f6d', payee({ tipXof: 400 }));
    await remplace('equipe', 'f6d', payee({ tipXof: 0 }));
    dit('G6 … une pièce dont le merci était déjà sous le plancher (400) : il remonte à 400, jamais au-delà de ce qu elle portait', 400, (await lue('f6d')).tipXof);
    await pose('f6e', payee());
    await remplace('equipe', 'f6e', payee({ tipXof: 2500 }));
    dit('G6 … le merci monté (2 500) : il passe', 2500, (await lue('f6e')).tipXof);
    await pose('f6f', payee({ tipXof: '1000' }));
    await remplace('equipe', 'f6f', payee({ tipXof: 0 }));
    dit('G6 … un merci écrit en texte (« 1000 ») : relu comme le Trône, la valeur d avant revient telle quelle', '1000', (await lue('f6f')).tipXof);

    /* G7 · Le statut. */
    await pose('f7', payee({ status: 'annulée' }));
    await remplace('equipe', 'f7', enRetard({ status: 'annulée' }));
    dit('G7 une pièce annulée : le versement revient, elle reste annulée', [['pay-1', 'kkia-tx1'], 'annulée'], [ids(await lue('f7')), (await lue('f7')).status]);
    await pose('f7b', piece({ status: 'payée', lines: [{ label: 'Rituel', qty: 1, unitXof: 20000 }], payments: [v('pay-1', 5000), kkia('kkia-tx1', 7000)], reglementsEnLigne: [trace('kkia-tx1', 7000)] }));
    await remplace('equipe', 'f7b', piece({ status: 'envoyée', lines: [{ label: 'Rituel', qty: 1, unitXof: 20000 }], payments: [v('pay-1', 5000)] }));
    dit('G7 … une pièce que le versement rendu ne solde pas : elle reste « envoyée »', [['pay-1', 'kkia-tx1'], 'envoyée'], [ids(await lue('f7b')), (await lue('f7b')).status]);
    await pose('f7c', payee({ kind: 'devis', status: 'brouillon' }));
    await remplace('equipe', 'f7c', enRetard({ kind: 'devis', status: 'brouillon' }));
    dit('G7 … un devis : le versement revient, son statut ne devient pas « payée »', [['pay-1', 'kkia-tx1'], 'brouillon'], [ids(await lue('f7c')), (await lue('f7c')).status]);

    /* G8 · La note des retours : une entrée par clé, les trente dernières. */
    const cles = Array.from({ length: 32 }, (_, i) => `kkia-n${String(i).padStart(2, '0')}`);
    await pose('f8', piece({ status: 'payée', lines: [{ label: 'Rituel', qty: 1, unitXof: 32000 }], payments: cles.map((c) => kkia(c, 1000)), reglementsEnLigne: cles.map((c) => trace(c, 1000)) }));
    await remplace('equipe', 'f8', piece({ status: 'envoyée', lines: [{ label: 'Rituel', qty: 1, unitXof: 32000 }], payments: [] }));
    const d8 = await lue('f8');
    dit('G8 trente-deux versements rendus d un coup : tous reviennent, la note garde les trente derniers', [32, 30, 'kkia-n02', 'kkia-n31'],
      [ids(d8).length, (d8.versementsRendus ?? []).length, d8.versementsRendus?.[0]?.id, d8.versementsRendus?.[29]?.id]);

    /* G9 · Le double encaissement. */
    await pose('f9', payee());
    await remplace('equipe', 'f9', enRetard({ status: 'payée', payments: [v('pay-1', 5000), v('pay-2', 7000)] }));
    const d9 = await lue('f9');
    dit('G9 le poste en retard encaisse au comptoir le reste que KkiaPay avait déjà payé : KkiaPay revient, le double est marqué (le versement ajouté, ce qui dépasse), rien n est retiré',
      [['pay-1', 'pay-2', 'kkia-tx1'], 'pay-2', 7000, true], [ids(d9), d9.doubleEncaissement?.id, d9.doubleEncaissement?.xof, /^\d{4}-/.test(String(d9.doubleEncaissement?.le))]);
    await pose('f9b', payee());
    await remplace('equipe', 'f9b', { ...payee(), payments: [...payee().payments, v('pay-3', 7000)] });
    dit('G9 … un poste à jour ajoute un versement du comptoir à une pièce déjà soldée : marqué', ['pay-3', 7000], [(await lue('f9b')).doubleEncaissement?.id, (await lue('f9b')).doubleEncaissement?.xof]);
    await pose('f9c', piece({ payments: [v('pay-1', 5000)] }));
    await remplace('equipe', 'f9c', piece({ payments: [v('pay-1', 5000), v('pay-2', 9000)] }));
    dit('G9 … une pièce qui n était PAS soldée, qu un versement fait dépasser : pas un double encaissement', undefined, (await lue('f9c')).doubleEncaissement);
    await pose('f9d', payee({ doubleEncaissement: { id: 'pay-0', le: '2026-12-01T00:00:00.000Z', xof: 500 } }));
    await remplace('equipe', 'f9d', { ...payee({ doubleEncaissement: { id: 'pay-0', le: '2026-12-01T00:00:00.000Z', xof: 500 } }), payments: [...payee().payments, v('pay-4', 7000)] });
    dit('G9 … une marque déjà posée reste la première', 'pay-0', (await lue('f9d')).doubleEncaissement?.id);
    await pose('f9e', payee({ status: 'annulée' }));
    await remplace('equipe', 'f9e', { ...payee({ status: 'annulée' }), payments: [...payee().payments, v('pay-5', 7000)] });
    dit('G9 … une pièce annulée : aucune marque', undefined, (await lue('f9e')).doubleEncaissement);
    await pose('f9f', payee());
    await remplace('equipe', 'f9f', { ...payee(), payments: [v('pay-1', 5000), kkia('kkia-tx1', 7000), v('pay-g', 0, { method: 'Espèces', note: 'Gamme' })] });
    dit('G9 … un versement ajouté qui ne fait rien dépasser (0 F) : aucune marque', undefined, (await lue('f9f')).doubleEncaissement);

    /* G10 · Rien ne lève. */
    const illisibles: [string, Any][] = [
      ['des versements qui ne sont pas un tableau', { ...payee(), payments: 'illisible' }],
      ['des versements qui ne sont pas des objets', { ...payee(), payments: [12, null, 'x', v('pay-1', 5000)] }],
      ['une trace qui n est pas un tableau', { ...enRetard(), reglementsEnLigne: { id: 'kkia-tx1' } }],
      ['des montants et un merci illisibles', { ...enRetard(), tipXof: 'beaucoup', payments: [v('pay-1', 'cinq mille' as Any)] }],
      ['des données nulles', null],
    ];
    for (const [nom, d] of illisibles) {
      await pose('f10', payee());
      const e = await (d === null
        ? ecrit('equipe', "update public.invoices set data = 'null'::jsonb where id = 'f10'")
        : remplace('equipe', 'f10', d));
      const lu = await lue('f10');
      dit(`G10 ${nom} : aucune erreur${d === null ? ', l écriture passe telle quelle' : ', ce que le serveur a posé revient'}`, [null, d === null ? [] : true],
        [e, d === null ? ids(lu) : ids(lu).includes('kkia-tx1')]);
    }
    await pose('f10b', payee());
    await base.exec(`alter function public.reste_de_la_piece(jsonb) rename to reste_de_la_piece_banc;
      create function public.reste_de_la_piece(d jsonb) returns double precision language plpgsql as $$ begin raise exception 'panne du banc'; end $$;`);
    const e10 = await remplace('equipe', 'f10b', enRetard());
    await base.exec('drop function public.reste_de_la_piece(jsonb); alter function public.reste_de_la_piece_banc(jsonb) rename to reste_de_la_piece;');
    dit('G10 une panne au milieu de la garde : l écriture passe telle qu elle est écrite (jamais une erreur au comptoir)', [null, ['pay-1']], [e10, ids(await lue('f10b'))]);

    /* G11 · Une écriture qui ne touche pas l'argent. */
    await pose('f11', payee());
    const avant11 = await lue('f11');
    await remplace('equipe', 'f11', { ...avant11, note: 'une note' });
    dit('G11 une écriture qui ne touche ni les versements, ni la trace, ni le merci : telle quelle', range({ ...avant11, note: 'une note' }), range(await lue('f11')));

    /* G12 · La règle du Trône et celle de la base : les mêmes clés gardées. */
    const essais: [string, boolean][] = [['kkia-a', false], ['mtn-b', false], ['kkia', false], ['KKIA-c', false], [' kkia-d', false], ['lien-e', true], ['lien-f', false],
      ['pay-g', false], ['ip-h', false], ['mndpay-i', true], ['fp-j', false], ['mtn', false], ['kkia-k-f12', false]];
    const ecarts: Any[] = [];
    for (const [cle, dansLaTrace] of essais) {
      const p = piece({ status: 'payée', lines: [{ label: 'Rituel', qty: 1, unitXof: 1000 }], payments: [v(cle, 1000)], reglementsEnLigne: dansLaTrace ? [trace(cle, 1000)] : [] });
      await pose('f12', p);
      await remplace('equipe', 'f12', { ...p, payments: [] });
      const garde = ids(await lue('f12')).includes(cle);
      const trone = estUneCleDuServeur(p, cle);
      if (garde !== trone) ecarts.push([cle, dansLaTrace, { base: garde, trone }]);
    }
    dit(`G12 treize clés : la base garde exactement celles que le Trône dit « du serveur » (estUneCleDuServeur)`, [], ecarts);

    /* G13 · « Corriger un versement » (Factures) sur un versement du serveur : il passe. */
    const p13 = payee() as Invoice;
    await pose('f13', p13);
    const corrigee = corrigeLeVersement({ ...p13, id: 'f13' } as Invoice, 'kkia-tx1', { method: 'MTN MoMo', cashbox: 'MTN', date: '2026-12-15' });
    const e13 = await remplace('equipe', 'f13', corrigee);
    const d13 = await lue('f13');
    dit('G13 « Corriger un versement » (corrigeLeVersement) sur un KkiaPay : la correction passe, rien n est rendu ni marqué', [null, ['pay-1', 'kkia-tx1'], ['MTN MoMo', 'MTN', '2026-12-15', 7000], undefined, undefined],
      [e13, ids(d13), [d13.payments[1].method, d13.payments[1].cashbox, d13.payments[1].date, d13.payments[1].amountXof], d13.versementsRendus, d13.doubleEncaissement]);

    /* G14 · La porte (0266) sous la garde : elle pose, la garde ne dit rien. */
    await pose('f14', piece());
    await base.query("insert into public.payments (id, branch_id, data) values ('tx14', 'b1', $1::jsonb) on conflict (id) do nothing", [JSON.stringify({ provider: 'kkiapay', amountXof: 13000, status: 'success' })]);
    const r14 = (await un("select public.verse_sur_la_piece('f14', $1::jsonb) as r", [JSON.stringify({
      id: 'kkia-tx14', montantXof: 13000, pourboireChoisiXof: 1000, registre: 'tx14', quand: `${JOUR}T11:00:00.000Z`,
      ligne: { date: JOUR, time: '11:00', method: 'KkiaPay', cashbox: 'KkiaPay' }, trace: { transactionId: 'tx14' }, defauts: { payment: 'KkiaPay', cashbox: 'KkiaPay' },
    })])).r;
    const d14 = await lue('f14');
    dit('G14 la porte de 0266 pose son versement et son merci sous la garde : rien rendu, rien marqué', [true, ['kkia-tx14'], 1000, 'payée', undefined, undefined],
      [r14.ok, ids(d14), Number(d14.tipXof), d14.status, d14.versementsRendus, d14.doubleEncaissement]);

    /* ── Après la contre-relecture du 16 décembre (M1, M2, m4, m5) ── */
    /** Écrire avec le jeton de la clé de service SANS changer de rôle : une fonction du serveur passée par une fonction de la base. */
    const parLeServeurViaLaBase = async (id: string, data: Any, ancien = false): Promise<string | null> => {
      try {
        await base.transaction(async (tx: Any) => {
          await tx.exec(ancien ? "select set_config('request.jwt.claim.role', 'service_role', true);" : "select set_config('request.jwt.claims', '{\"role\":\"service_role\"}', true);");
          await tx.query('update public.invoices set data = $2::jsonb where id = $1', [id, JSON.stringify(data)]);
        });
        return null;
      } catch (e) { return String((e as Error)?.message ?? e); }
    };
    const retire = async (id: string, cle: string) => {
      await base.exec(`select set_config('request.jwt.claims', '${JSON.stringify({ role: 'authenticated', sub: DIRECTION })}', false);`);
      const r = (await un('select public.retire_le_versement($1, $2, $3) as r', [id, cle, 'Remboursée chez KkiaPay'])).r;
      await base.exec("select set_config('request.jwt.claims', '', false);");
      return r;
    };

    /* G17 · Le merci posé à son jour (0297, `pourboiresPoses`) revient avec sa clé (M2, cas I). */
    const lignes22 = [{ label: 'Rituel', qty: 1, unitXof: 22000, discountPct: 0 }];
    const especes14 = v('pay-1', 20000, { cashbox: 'Caisse principale', date: '2026-12-14' });
    const lien16 = kkia('kkia-txI', 2000);
    const poseI = { jour: JOUR, caisse: 'KkiaPay', xof: 2000, versementId: 'kkia-txI' };
    const poseTrone = { jour: '2026-12-15', caisse: 'Caisse principale', xof: 300 };
    const avantI = piece({ status: 'payée', lines: lignes22, tipXof: 2300, payments: [especes14, lien16], reglementsEnLigne: [trace('kkia-txI', 2000, 2000)], pourboiresPoses: [poseTrone, poseI] });
    await pose('f17', avantI);
    const e17 = await remplace('editeur', 'f17', piece({ status: 'envoyée', lines: lignes22, tipXof: 300, payments: [especes14], pourboiresPoses: [poseTrone] }));
    const d17 = await lue('f17');
    dit('G17 le poste en retard efface le lien du 16 et son merci : le versement revient, le merci aussi, et la ligne posée à son jour (16, KkiaPay) avec sa clé ; la ligne du Trône reste, une fois',
      [null, ['pay-1', 'kkia-txI'], 2300, [range(poseTrone), range(poseI)], 'payée'], [e17, ids(d17), d17.tipXof, (d17.pourboiresPoses ?? []).map(range), d17.status]);
    await pose('f17b', avantI);
    const sansPoses = { ...avantI }; delete sansPoses.pourboiresPoses;
    await remplace('equipe', 'f17b', sansPoses);
    dit('G17 … une écriture qui garde le versement mais perd les posés : la ligne du serveur revient (celle du Trône, sans clé, n est pas gardée)',
      [range(poseI)], ((await lue('f17b')).pourboiresPoses ?? []).map(range));
    await pose('f17c', avantI);
    const poseAutre = { ...poseI, xof: 1500 };
    await remplace('equipe', 'f17c', { ...avantI, pourboiresPoses: [poseAutre] });
    dit('G17 … une écriture qui porte sa propre ligne pour la même clé : la sienne, une seule', [range(poseAutre)], ((await lue('f17c')).pourboiresPoses ?? []).map(range));
    await pose('f17d', { ...avantI, pourboiresPoses: [poseI, { jour: JOUR, caisse: 'Caisse principale', xof: 100, versementId: 'pay-1' }, { jour: JOUR, caisse: 'KkiaPay', xof: 100, versementId: 'kkia-absent' }] });
    await remplace('equipe', 'f17d', { ...avantI, pourboiresPoses: [] });
    dit('G17 … ni la ligne d une clé du comptoir, ni celle d un versement que la pièce ne porte pas : seule celle du lien revient', [range(poseI)], ((await lue('f17d')).pourboiresPoses ?? []).map(range));
    await pose('f17e', avantI);
    await remplace('equipe', 'f17e', { ...avantI, pourboiresPoses: { illisible: true } });
    dit('G17 … des posés illisibles écrits : la garde n y touche pas', { illisible: true }, (await lue('f17e')).pourboiresPoses);

    /* G18 · Ce que seuls le serveur et la garde écrivent tient à l'écriture suivante (M1, cas D2). */
    await pose('f18', payee());
    const copie18 = enRetard({ status: 'payée', payments: [v('pay-1', 5000), v('pay-2', 7000)] });
    await remplace('equipe', 'f18', copie18);
    const m18 = (await lue('f18')).doubleEncaissement;
    await remplace('equipe', 'f18', { ...copie18, note: 'le même poste, un mot de plus' });
    const d18 = await lue('f18');
    dit('G18 la marque du double encaissement tient à l écriture suivante du même poste (sa copie ne la porte pas) ; le retour est compté deux fois',
      [true, range(m18), [['kkia-tx1', 2]], 'le même poste, un mot de plus'], [!!m18, range(d18.doubleEncaissement), (d18.versementsRendus ?? []).map((x: Any) => [x.id, x.fois]), d18.note]);
    const sans18 = { ...d18 }; delete sans18.doubleEncaissement; delete sans18.versementsRendus;
    await remplace('equipe', 'f18', sans18);
    const d18b = await lue('f18');
    dit('G18 … une écriture qui garde l argent mais perd la marque et la note : les deux restent', [range(m18), [['kkia-tx1', 2]]],
      [range(d18b.doubleEncaissement), (d18b.versementsRendus ?? []).map((x: Any) => [x.id, x.fois])]);
    await remplace('equipe', 'f18', { ...d18b, doubleEncaissement: null });
    const d18c = await lue('f18');
    dit('G18 … une écriture qui RANGE la marque (`doubleEncaissement: null`) : rangée', [true, null], ['doubleEncaissement' in d18c, d18c.doubleEncaissement]);

    /* G19 · Le retrait tient (M1, cas E). */
    await pose('f19', payee());
    const r19 = await retire('f19', 'kkia-tx1');
    await remplace('equipe', 'f19', { ...payee(), note: 'le poste ouvert avant le retrait' });
    const d19 = await lue('f19');
    dit('G19 le poste ouvert avant le retrait ramène KkiaPay : il sort de nouveau, la pièce reste « envoyée », le retrait reste écrit, la trace d avant reste, la retenue est notée',
      [true, ['pay-1'], 'envoyée', ['kkia-tx1'], ['kkia-tx1'], [['kkia-tx1', 7000, 1]], 'le poste ouvert avant le retrait'],
      [r19?.ok, ids(d19), d19.status, (d19.versementsRetires ?? []).map((x: Any) => x.id), ids({ payments: d19.reglementsEnLigne }),
        (d19.versementsRetenus ?? []).map((x: Any) => [x.id, x.amountXof, x.fois]), d19.note]);
    await remplace('equipe', 'f19', payee());
    dit('G19 … rejoué : retenu encore, compté deux fois', [['pay-1'], [['kkia-tx1', 2]]], [ids(await lue('f19')), ((await lue('f19')).versementsRetenus ?? []).map((x: Any) => [x.id, x.fois])]);
    for (const qui of ['direction', 'editeur'] as const) {
      await remplace(qui, 'f19', payee());
      dit(`G19 … ${qui === 'direction' ? 'la direction, par une écriture ordinaire' : 'l éditeur SQL sans jeton'} : retenu aussi`, ['pay-1'], ids(await lue('f19')));
    }
    await pose('f19d', piece({ payments: [v('pay-1', 5000)], versementsRetires: [{ id: 'kkia-tz', amountXof: 7000, raison: 'Remboursée', le: '2026-12-16T09:00:00.000Z', par: DIRECTION }] }));
    await remplace('equipe', 'f19d', piece({ status: 'payée', payments: [v('pay-1', 5000), kkia('kkia-tz', 7000)], reglementsEnLigne: [trace('kkia-tz', 7000)] }));
    const d19d = await lue('f19d');
    dit('G19 … une clé retirée que l écriture ramène AVEC une trace que la pièce d avant n avait pas : les deux sortent ; le retrait reste écrit',
      [['pay-1'], [], 'envoyée', ['kkia-tz']], [ids(d19d), ids({ payments: d19d.reglementsEnLigne }), d19d.status, (d19d.versementsRetires ?? []).map((x: Any) => x.id)]);
    await pose('f19e', piece({ payments: [v('pay-1', 5000)], versementsRetires: [{ id: 'kkia-ty', amountXof: 7000 }] }));
    await remplace('equipe', 'f19e', piece({ kind: 'devis', status: 'payée', payments: [v('pay-1', 5000), kkia('kkia-ty', 7000)] }));
    dit('G19 … sur un devis : retenu, mais son statut ne bouge pas', [['pay-1'], 'payée'], [ids(await lue('f19e')), (await lue('f19e')).status]);

    /* G20 · La clé de service repose un versement retiré ; ensuite il est gardé comme les autres. */
    await remplace('serveur', 'f19', { ...payee(), note: 'le serveur repose' });
    const d20 = await lue('f19');
    dit('G20 la clé de service (rôle service_role) repose le versement retiré : il passe, rien n est noté de plus', [['pay-1', 'kkia-tx1'], 'payée', [['kkia-tx1', 4]]],
      [ids(d20), d20.status, (d20.versementsRetenus ?? []).map((x: Any) => [x.id, x.fois])]);
    await remplace('equipe', 'f19', { ...d20, note: 'une écriture ordinaire ensuite', tipXof: 1500 });
    dit('G20 … une écriture ordinaire ensuite (le merci monté au comptoir) le garde : il est sur la pièce d avant', [['pay-1', 'kkia-tx1'], 1500, 'payée'],
      [ids(await lue('f19')), (await lue('f19')).tipXof, (await lue('f19')).status]);
    for (const [nom, ancien] of [['le jeton de la clé de service lu dans request.jwt.claims, sans changer de rôle (une fonction de la base)', false],
      ['… et dans l ancien request.jwt.claim.role', true]] as const) {
      await pose('f20b', payee());
      await retire('f20b', 'kkia-tx1');
      const e = await parLeServeurViaLaBase('f20b', payee(), ancien);
      dit(`G20 ${nom} : il passe`, [null, ['pay-1', 'kkia-tx1']], [e, ids(await lue('f20b'))]);
    }

    /* G21 · Un identifiant vide ou nul n'est pas un versement ajouté (m4, cas C). */
    for (const [nom, sansId] of [['sans identifiant', v('', 12000)], ['à l identifiant blanc', v('   ', 12000)], ['à l identifiant nul', { ...v('x', 12000), id: null }]] as const) {
      const p = piece({ status: 'payée', payments: [nom === 'sans identifiant' ? (({ id: _i, ...reste }) => reste)(sansId as Any) : sansId] });
      await pose('f21', p);
      await remplace('equipe', 'f21', { ...p, tipXof: 500, globalDiscountXof: 2000 });
      dit(`G21 une pièce payée par un versement ${nom}, une écriture qui touche le merci et la remise : aucun double encaissement`, undefined, (await lue('f21')).doubleEncaissement);
    }

    /* G22 · L'« insérer ou modifier » de la synchronisation (cas H) : la garde tire sur la branche ON CONFLICT. */
    const upsert = 'insert into public.invoices (id, branch_id, data) values ($1, \'b1\', $2::jsonb) on conflict (id) do update set data = excluded.data, branch_id = excluded.branch_id';
    await pose('f22', payee());
    const e22 = await ecrit('equipe', upsert, ['f22', JSON.stringify(enRetard())]);
    const d22 = await lue('f22');
    dit('G22 l upsert du poste en retard : le versement, le merci et le statut reviennent', [null, ['pay-1', 'kkia-tx1'], 1000, 'payée'], [e22, ids(d22), d22.tipXof, d22.status]);
    await pose('f22b', payee());
    await retire('f22b', 'kkia-tx1');
    await ecrit('equipe', upsert, ['f22b', JSON.stringify(payee())]);
    dit('G22 … et l upsert d une copie d avant le retrait : retenu', [['pay-1'], 'envoyée', 1], [ids(await lue('f22b')), (await lue('f22b')).status, ((await lue('f22b')).versementsRetires ?? []).length]);

    /* G23 · Les retraits : l'union, sans doublon. */
    const r1 = { id: 'kkia-r1', amountXof: 1000, raison: 'un', le: '2026-12-15T09:00:00.000Z' };
    const r2 = { id: 'kkia-r2', amountXof: 2000, raison: 'deux', le: '2026-12-16T09:00:00.000Z' };
    await pose('f23', piece({ payments: [v('pay-1', 5000)], versementsRetires: [r1] }));
    await remplace('equipe', 'f23', piece({ payments: [v('pay-1', 5000)], versementsRetires: [r2] }));
    dit('G23 une écriture qui porte un autre retrait : les deux, le sien d abord', [range(r2), range(r1)], ((await lue('f23')).versementsRetires ?? []).map(range));
    await remplace('equipe', 'f23', piece({ payments: [v('pay-1', 5000)], versementsRetires: [r1, r2], note: 'x' }));
    dit('G23 … une écriture qui les porte déjà : aucun doublon', 2, ((await lue('f23')).versementsRetires ?? []).length);
    await remplace('equipe', 'f23', piece({ payments: [v('pay-1', 5000)] }));
    dit('G23 … une écriture qui ne les porte pas : ils restent', 2, ((await lue('f23')).versementsRetires ?? []).length);

    /* G15 · L'essai à blanc, rejoué sur cette base migrée : il tient, il ne laisse rien. */
    let essai = '';
    try { await base.exec(lis('supabase/essai_0295_a_blanc.sql')); } catch (e) { essai = String((e as Error)?.message ?? e); }
    dit('G15 l essai à blanc rejoué APRÈS la migration : « TIENT », aucune pièce d essai ne reste', [true, 0],
      [/^ESSAI 0295 : TIENT \(tout est annulé ; avant la garde, le poste en retard laissait \[pay-essai-0295-a,kkia-essai-0295-tx1\]\)$/.test(essai),
        Number((await un("select count(*)::int as k from public.invoices where id like 'essai-0295-%'")).k)]);
    if (!/ESSAI 0295 : TIENT/.test(essai)) console.log(`       l essai dit : ${essai}`);
  }
  await base.close();

  /* G16 · L'essai à blanc sur une base SANS la garde (comme la base vivante avant 0295). */
  const neuve = new PGlite();
  await neuve.exec(MAISON);
  await neuve.exec(lis('supabase/migrations/0266_une_seule_porte.sql'));
  await neuve.exec(lis('supabase/migrations/0282_retire_le_versement.sql'));
  let essai = '';
  try { await neuve.exec(lis('supabase/essai_0295_a_blanc.sql')); } catch (e) { essai = String((e as Error)?.message ?? e); }
  const reste = (await neuve.query("select (select count(*)::int from public.invoices where id like 'essai-0295-%') as k, (select count(*)::int from pg_trigger where tgname = 'garde_les_versements_du_serveur') as t, (select count(*)::int from public.invoice_audit) as a")).rows[0];
  dit('G16 l essai à blanc joué AVANT la migration : « TIENT », il montre le poste en retard qui effaçait KkiaPay, et ne laisse rien (ni pièce, ni garde, ni registre)',
    ['ESSAI 0295 : TIENT (tout est annulé ; avant la garde, le poste en retard laissait [pay-essai-0295-a])', 0, 0, 0], [essai, reste.k, reste.t, reste.a]);
  await neuve.close();
}

console.log(echecs ? `${echecs} ECHEC(S)` : 'HARNAIS VERT');
process.exit(echecs ? 1 : 0);
