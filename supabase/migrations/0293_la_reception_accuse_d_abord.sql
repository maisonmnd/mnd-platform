-- ═══════════════════════════════════════════════════════════════════════════
-- 0293 · LA RÉCEPTION ACCUSE D'ABORD · 15 décembre 2026
--
-- « Oui, la réception confirme d'abord à Meta, construis » (Yéman, 15 décembre
-- 2026, après l'essai réel de la dernière minute).
--
-- Ce matin-là, de 09:43 à 09:48Z, la base était saturée (« Timed out acquiring
-- connection from connection pool », des lectures tuées par le délai) : la
-- réception (`whatsapp-webhook`) attendait la base AVANT de répondre à Meta,
-- sans borne, jusqu'à 150 s, puis tombait en 504. Meta a renvoyé le message
-- toutes les 23 s, puis s'est tu cinq minutes : la première réponse d'Opale
-- est venue en 7 minutes au lieu d'une.
--
-- Désormais la réception GARDE D'ABORD LA LIVRAISON TELLE QUELLE, ici, en une
-- écriture bornée, RÉPOND 200 À META, puis lit la base et fait tout le reste
-- en tâche de fond. Si même cette écriture échoue, elle répond 503 tout de
-- suite (au lieu de 150 s) et Meta garde le message : la Maison le tient, ou
-- Meta le tient, jamais personne.
--
--   1. `livraisons_wa` : la boîte de réception. Une ligne par livraison de
--      Meta, le corps brut tel que reçu (signature déjà vérifiée), sous la
--      clé de son empreinte (sha256 des octets). La ligne PART quand la
--      livraison est entendue (la fonction l'efface par l'API : son contenu
--      vit alors dans messages_wa, envois, appels_wa) ; la table est presque
--      toujours vide. Personne d'autre que le serveur ne la lit ni ne
--      l'écrit (RLS sans politique, droits retirés, comme 0280).
--        · `jeton` : la marque que portent les messages rangés par CETTE
--          ligne (data.livraison de messages_wa). Une écriture que la base a
--          faite sans que la réponse revienne se reconnaît ainsi à l'essai
--          suivant : ses messages restent « neufs », confiés à Opale.
--        · `rangee_le`, `rangee_par` : le moment où les messages ont été
--          rangés et leurs gestes lancés, et qui l'a posé. Posé UNE fois,
--          sous condition : un geste (un bouton, une réponse, l'automate) ne
--          se joue jamais deux fois. Celui qui l'a posé sans en recevoir la
--          réponse s'y reconnaît à l'essai suivant (son `prise_par`), et le
--          rend en lâchant la livraison : ses gestes n'avaient pas joué.
--        · `prise_le`, `prise_par` : le bail de celui qui la traite.
--        · `essais` : combien de fois elle a été prise ; `plantages` :
--          combien d'essais ont planté HORS de la base (trois : de côté).
--        · `numeros`, `a_des_messages` : qui écrit, pour garder l'ordre d'un
--          même numéro (un « Un autre moment » resté en plan ne passe pas
--          après le « Je confirme » qui l'a suivi).
--        · `abandonnee_le` : rangée de côté après trop d'échecs ; GARDÉE,
--          jamais effacée, et comptée par le contrôle de santé.
--   2. `garde_la_livraison_wa(…)` : l'écriture du premier instant, en un
--      seul appel. Neuve : gardée et prise. Déjà là : rendue à celui dont le
--      premier essai avait écrit sans réponse (même `p_par`), ou reprise si
--      son bail est échu ; sinon « déjà ». Une livraison d'un numéro dont
--      une livraison plus ancienne est restée en plan attend son tour
--      (« en_file ») : la reprise les passera dans l'ordre.
--   3. `prends_une_livraison_wa(p_par, p_bail_s)` : la reprise en prend UNE,
--      sous verrou (`for update skip locked`) : la plus ancienne en plan
--      depuis plus d'une minute, celles qui portent des messages d'abord,
--      jamais avant une plus ancienne du même numéro.
--   4. `livraisons_wa_en_souffrance()` : vrai s'il en reste une en plan
--      depuis plus d'une minute. Le cron d'une minute n'appelle la
--      réception que dans ce cas (même garde que 0292) : base calme,
--      aucun appel.
--
-- Rien n'est effacé ici. Rejouable.
-- ═══════════════════════════════════════════════════════════════════════════


-- ── 1. LA BOÎTE ──────────────────────────────────────────────────────────
create table if not exists public.livraisons_wa (
  id              text primary key,
  jeton           uuid not null default gen_random_uuid(),
  corps           text not null,
  numeros         text[] not null default '{}',
  a_des_messages  boolean not null default false,
  recue_le        timestamptz not null default now(),
  prise_le        timestamptz,
  prise_par       uuid,
  essais          integer not null default 0,
  rangee_le       timestamptz,
  rangee_par      uuid,
  plantages       integer not null default 0,
  derniere_erreur text,
  abandonnee_le   timestamptz
);

alter table public.livraisons_wa add column if not exists rangee_par uuid;
alter table public.livraisons_wa add column if not exists plantages integer not null default 0;

alter table public.livraisons_wa enable row level security;
revoke all on public.livraisons_wa from anon, authenticated;

create index if not exists livraisons_wa_en_plan
  on public.livraisons_wa (recue_le) where abandonnee_le is null;


-- ── 2. LA GARDE DU PREMIER INSTANT ───────────────────────────────────────
create or replace function public.garde_la_livraison_wa(
  p_id text, p_corps text, p_numeros text[], p_messages boolean, p_par uuid, p_bail_s integer default 150)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  r public.livraisons_wa;
  bail interval := make_interval(secs => greatest(coalesce(p_bail_s, 150), 30));
begin
  insert into public.livraisons_wa as l (id, corps, numeros, a_des_messages, prise_le, prise_par, essais)
  values (p_id, p_corps, coalesce(p_numeros, '{}'), coalesce(p_messages, false), now(), p_par, 1)
  on conflict (id) do update
     set prise_le = now(),
         prise_par = excluded.prise_par,
         essais = l.essais + case when l.prise_par = excluded.prise_par then 0 else 1 end
   where l.abandonnee_le is null
     and (l.prise_par = excluded.prise_par or l.prise_le is null or l.prise_le < now() - bail)
  returning * into r;

  if not found then
    return jsonb_build_object('etat', 'deja');
  end if;

  /* L'ORDRE D'UN MÊME NUMÉRO : une livraison plus ancienne de ce numéro est
     restée en plan (jamais rangée, et lâchée, échue ou tombée en erreur). */
  if r.a_des_messages and r.rangee_le is null and exists (
       select 1
         from public.livraisons_wa o
        where o.id <> r.id
          and o.a_des_messages
          and o.numeros && r.numeros
          and o.recue_le < r.recue_le
          and o.rangee_le is null
          and o.abandonnee_le is null
          and (o.prise_le is null or o.prise_le < now() - bail or o.derniere_erreur is not null)
     ) then
    update public.livraisons_wa set prise_le = null, prise_par = null where id = r.id;
    return jsonb_build_object('etat', 'en_file');
  end if;

  return jsonb_build_object(
    'etat', 'gardee',
    'jeton', r.jeton,
    'essais', r.essais,
    'rangee', r.rangee_le is not null,
    'plantages', r.plantages,
    'recue_le', r.recue_le
  );
end;
$$;
revoke execute on function public.garde_la_livraison_wa(text, text, text[], boolean, uuid, integer) from public, anon, authenticated;
grant execute on function public.garde_la_livraison_wa(text, text, text[], boolean, uuid, integer) to service_role;


-- ── 3. LA REPRISE, UNE À LA FOIS ─────────────────────────────────────────
create or replace function public.prends_une_livraison_wa(p_par uuid, p_bail_s integer default 150)
returns setof public.livraisons_wa
language sql
volatile
security definer
set search_path = public
as $$
  update public.livraisons_wa l
     set prise_le = now(), prise_par = p_par, essais = l.essais + 1
   where l.id = (
     select x.id
       from public.livraisons_wa x
      where x.abandonnee_le is null
        and x.recue_le < now() - interval '1 minute'
        and (x.prise_le is null or x.prise_le < now() - make_interval(secs => greatest(coalesce(p_bail_s, 150), 30)))
        and not (x.a_des_messages and x.rangee_le is null and exists (
              select 1
                from public.livraisons_wa o
               where o.id <> x.id
                 and o.a_des_messages
                 and o.numeros && x.numeros
                 and o.recue_le < x.recue_le
                 and o.rangee_le is null
                 and o.abandonnee_le is null))
      order by x.a_des_messages desc, x.recue_le
      limit 1
      for update skip locked)
  returning l.*;
$$;
revoke execute on function public.prends_une_livraison_wa(uuid, integer) from public, anon, authenticated;
grant execute on function public.prends_une_livraison_wa(uuid, integer) to service_role;


-- ── 4. Y A-T-IL UNE LIVRAISON EN SOUFFRANCE ? ────────────────────────────
create or replace function public.livraisons_wa_en_souffrance()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.livraisons_wa l
     where l.abandonnee_le is null
       and l.recue_le < now() - interval '1 minute'
       and (l.prise_le is null or l.prise_le < now() - interval '150 seconds')
  );
$$;
revoke execute on function public.livraisons_wa_en_souffrance() from public, anon, authenticated;


-- ── 5. LE CRON, CHAQUE MINUTE ───────────────────────────────────────────
select cron.unschedule(jobid) from cron.job where jobname = 'reception-wa-rattrapage';

select cron.schedule('reception-wa-rattrapage', '* * * * *',
  $$select public.appelle_fonction_edge('whatsapp-webhook', '{"rattrapage":true}'::jsonb)
     where public.livraisons_wa_en_souffrance();$$);


-- ── Contrôle ──────────────────────────────────────────────────────────
select jobname, schedule, active from cron.job where jobname = 'reception-wa-rattrapage';
select relrowsecurity as boite_sous_rls from pg_class where oid = 'public.livraisons_wa'::regclass;
select count(*) filter (where abandonnee_le is null) as en_attente,
       count(*) filter (where abandonnee_le is not null) as abandonnees,
       public.livraisons_wa_en_souffrance() as en_souffrance
  from public.livraisons_wa;
