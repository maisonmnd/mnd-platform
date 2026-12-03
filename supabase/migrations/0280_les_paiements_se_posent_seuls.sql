-- ═══════════════════════════════════════════════════════════════════════════
-- 0280 — LES PAIEMENTS SE POSENT SEULS (2 décembre 2026)
--
-- Les Portes du paiement, P5, validées par la direction. « La pièce se
-- soldera seule », promettait le panneau KkiaPay du Trône : c'était vrai
-- tant que quelqu'un rouvrait le lien Régler ou le panneau. Quand sa page se
-- ferme entre le succès KkiaPay et son règlement, le filet de KkiaPay
-- (`kkiapay-webhook`) écrit la transaction au registre `payments` (référence
-- `reg-<rendez-vous>` ou `reg-foyer-<jeton>`), et l'argent attendait.
--
-- CE FICHIER NE POSE QUE LE RÉVEIL ET SON GUET. Toutes les cinq minutes, la
-- base appelle la fonction Edge `regler-la-seance`, action
-- `poser-le-registre`, avec la clé de service (`appelle_fonction_edge`, 0069,
-- comme le caissier de Grenat, 0207). La fonction choisit ses lignes (au
-- moins deux minutes après le paiement, pour laisser sa page poser avec son
-- merci ; moins d'un jour ; vingt au plus, les plus récentes d'abord) et les
-- pose par la porte de la base (`verse_sur_la_piece`, 0266). Aucune écriture
-- d'argent ici : la porte reste la seule.
--
-- LE GUET. L'appel ne rend pas sa réponse : pg_net la range dans
-- `net._http_response`, sans dire quelle fonction l'a donnée. Chaque appel
-- note donc son numéro de requête (`releves_du_registre`, deux jours
-- gardés) ; `guet_de_la_releve(heures)` les relit avec leur réponse : le
-- statut, la version, vues, posées, rangées, marquées (déjà couvertes,
-- marquées sans rien poser), ignorées, erreurs, et la panne dite en clair
-- (délai dépassé, clé refusée, fonction absente).
--   select * from public.guet_de_la_releve(1);
--
-- L'ORDRE : LA FONCTION D'ABORD (`regler-la-seance` 2026-12-02-a, qui
-- connaît l'action), PUIS CE FICHIER. Avant elle, chaque appel répondrait
-- « action » (400), sans rien poser ni casser.
--
-- REJOUABLE : la table naît si elle manque, le guet se remplace, le réveil
-- est retiré puis reposé sous le même nom.
--
-- REPLI (si la relève dérange) : arrêter le réveil, rien d'autre.
--   select cron.unschedule('les-paiements-se-posent-seuls');
-- La fonction garde son action, que plus personne n'appelle ; la table et le
-- guet ne font rien seuls. Le filet d'avant (la page, le panneau du Trône)
-- continue de poser comme avant.
-- ═══════════════════════════════════════════════════════════════════════════

set local lock_timeout = '5s';


-- ── 1. LES APPELS DE LA RELÈVE, NOTÉS ─────────────────────────────────────
-- Le numéro de requête que rend `appelle_fonction_edge` (celui de
-- `net._http_response`), et l'instant. Personne d'autre que la base ne lit
-- ni n'écrit ici : aucune règle d'accès, et rien n'est donné à l'équipe.
create table if not exists public.releves_du_registre (
  requete bigint primary key,
  le      timestamptz not null default now()
);

alter table public.releves_du_registre enable row level security;
revoke all on table public.releves_du_registre from public, anon, authenticated;


-- ── 2. LE GUET : CHAQUE APPEL ET SA RÉPONSE ───────────────────────────────
-- Les appels des `p_heures` dernières heures (une à quarante-huit), les plus
-- récents d'abord. Une réponse illisible (une page d'erreur de la passerelle)
-- garde son statut et ses premiers mots ; sans réponse, la panne se dit.
-- Retiré d'abord : ses colonnes ont grandi (`marquees`), et `create or
-- replace` refuse un autre type de retour. Il ne sert qu'à le lire.
drop function if exists public.guet_de_la_releve(integer);
create or replace function public.guet_de_la_releve(p_heures integer default 6)
returns table (
  le        timestamptz,
  requete   bigint,
  statut    integer,
  version   text,
  vues      integer,
  posees    integer,
  rangees   integer,
  marquees  integer,
  ignorees  integer,
  erreurs   integer,
  panne     text
)
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  r      record;
  v_rep  jsonb;
  v_nb   integer := greatest(1, least(coalesce(p_heures, 6), 48));
begin
  for r in
    select j.requete, j.le, h.status_code, h.timed_out, h.error_msg, h.content
      from public.releves_du_registre j
      left join net._http_response h on h.id = j.requete
     where j.le > now() - make_interval(hours => v_nb)
     order by j.le desc, j.requete desc
  loop
    v_rep := null;
    begin
      v_rep := case when jsonb_typeof(r.content::jsonb) = 'object' then r.content::jsonb end;
    exception when others then
      v_rep := null;
    end;
    le := r.le;
    requete := r.requete;
    statut := r.status_code;
    version := v_rep ->> 'version';
    vues := case when (v_rep ->> 'vues') ~ '^\d{1,9}$' then (v_rep ->> 'vues')::integer end;
    posees := case when (v_rep ->> 'posees') ~ '^\d{1,9}$' then (v_rep ->> 'posees')::integer end;
    rangees := case when (v_rep ->> 'rangees') ~ '^\d{1,9}$' then (v_rep ->> 'rangees')::integer end;
    marquees := case when (v_rep ->> 'marquees') ~ '^\d{1,9}$' then (v_rep ->> 'marquees')::integer end;
    ignorees := case when (v_rep ->> 'ignorees') ~ '^\d{1,9}$' then (v_rep ->> 'ignorees')::integer end;
    erreurs := case when (v_rep ->> 'erreurs') ~ '^\d{1,9}$' then (v_rep ->> 'erreurs')::integer end;
    panne := case
      when r.status_code is null and coalesce(r.timed_out, false) then 'délai dépassé : la base n''a pas attendu la réponse'
      when r.status_code is null and r.error_msg is not null then 'appel en panne : ' || left(r.error_msg, 160)
      when r.status_code is null then 'pas de réponse (encore en route, ou effacée par pg_net)'
      when r.status_code = 401 then 'clé refusée : la clé de la base n''est pas celle de la fonction'
      when r.status_code = 400 and v_rep ->> 'error' = 'action' then 'action inconnue : la fonction n''est pas encore en 2026-12-02-a'
      when r.status_code = 404 then 'fonction absente'
      when r.status_code <> 200 then coalesce(v_rep ->> 'error', left(coalesce(r.content, ''), 160))
      when coalesce(v_rep ->> 'ok', '') <> 'true' then 'réponse sans « ok »'
      when coalesce(erreurs, 0) > 0 then 'une ligne au moins repassera (pièce verrouillée ou porte en panne)'
    end;
    return next;
  end loop;
end $$;

revoke execute on function public.guet_de_la_releve(integer) from public, anon, authenticated;


-- ── 3. LE RÉVEIL, TOUTES LES CINQ MINUTES ─────────────────────────────────
-- Retiré d'abord s'il existe (rejouable). Un seul ordre : il oublie les
-- appels de plus de deux jours, puis appelle la relève et note sa requête.
select cron.unschedule(jobid) from cron.job where jobname = 'les-paiements-se-posent-seuls';
select cron.schedule('les-paiements-se-posent-seuls', '*/5 * * * *',
  $$with oubli as (delete from public.releves_du_registre where le < now() - interval '2 days')
    insert into public.releves_du_registre (requete)
    values (public.appelle_fonction_edge('regler-la-seance', '{"action":"poser-le-registre","source":"cron"}'::jsonb));$$);


-- ── 4. CONTRÔLE ────────────────────────────────────────────────────────────
-- Un réveil, actif, toutes les cinq minutes. Dix minutes plus tard :
--   select * from public.guet_de_la_releve(1);
-- doit montrer deux appels au moins, statut 200, version 2026-12-02-a.
select jobname, schedule, active from cron.job where jobname = 'les-paiements-se-posent-seuls';
