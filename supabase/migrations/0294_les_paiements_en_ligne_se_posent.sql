-- ═══════════════════════════════════════════════════════════════════════════
-- 0294 — LES PAIEMENTS EN LIGNE SE POSENT (16 décembre 2026)
--
-- À PASSER APRÈS LA PUBLICATION DES DEUX FONCTIONS : `devis-en-direct`
-- 2026-12-16-a ET `boutique` 2026-12-16-a, qui connaissent l'action
-- `poser-le-registre`. Avant elles, chaque réveil répondrait « action »
-- (400), sans rien poser ni casser, et le guet le dirait.
--
-- Les Portes du paiement, vague A1 (L09 le devis en direct, L08 la
-- Boutique). Le filet de KkiaPay (`kkiapay-webhook`) inscrit au registre
-- `payments` l'argent d'un acompte de devis (`dev-<pièce>`) ou d'une
-- commande de la Boutique (`cmd-<commande>`) quand la page se ferme trop
-- tôt ; personne ne le posait. La place d'un devis se perdait au bout de
-- vingt-quatre heures, l'argent attendait sans rien dire.
--
-- CE FICHIER NE POSE QUE LES DEUX RÉVEILS ET LEUR GUET, sur le modèle de
-- 0280 (la relève de `regler-la-seance`). Toutes les cinq minutes, la base
-- appelle chaque fonction, action `poser-le-registre`, avec la clé de
-- service (`appelle_fonction_edge`, 0069). Chaque fonction choisit ses
-- lignes (deux minutes au moins après le paiement, pour laisser sa page
-- poser ; moins d'un jour ; vingt traitées au plus, les plus récentes
-- d'abord), RELIT KKIAPAY pour chacune (réussie, du même montant, faite
-- pour sa pièce quand KkiaPay porte une référence ; sinon la ligne est
-- MISE À PART, `releve: 'refusee'`, jamais posée), les pose par le même
-- chemin que sa page (le registre d'abord, la pièce sous condition,
-- l'argent qui ne peut pas se poser rangé « à rapprocher » par
-- `range_au_registre`, 0266), et les marque. Une ligne portée par une
-- autre pièce est mise à part aussi (`releve: 'ignoree'`). Chaque relève
-- rend la main en dix secondes au plus (le délai de la base est de
-- quinze), les notifications partent en tâche de fond ; le reste attend
-- le passage suivant. Aucune écriture d'argent ici.
--
-- LE GUET. pg_net range chaque réponse dans `net._http_response` sans dire
-- quelle fonction l'a donnée : chaque appel note son numéro de requête et
-- sa fonction (`releves_en_ligne`, deux jours gardés) ;
-- `guet_des_paiements_en_ligne(heures)` les relit avec leur réponse : la
-- fonction, le statut, la version, vues, posées, rangées, marquées,
-- ignorées, refusées, erreurs, et la panne dite en clair.
--   select * from public.guet_des_paiements_en_ligne(1);
--
-- REJOUABLE : la table naît si elle manque, le guet se remplace, chaque
-- réveil est retiré puis reposé sous son nom.
--
-- REPLI (si une relève dérange) : arrêter son réveil, rien d'autre.
--   select cron.unschedule('les-devis-se-posent-seuls');
--   select cron.unschedule('la-boutique-se-pose-seule');
-- Les fonctions gardent leur action, que plus personne n'appelle ; la page
-- du devis et celle de la Boutique continuent de poser comme avant.
-- ═══════════════════════════════════════════════════════════════════════════

set local lock_timeout = '5s';


-- ── 1. LES APPELS DES DEUX RELÈVES, NOTÉS ─────────────────────────────────
-- Le numéro de requête que rend `appelle_fonction_edge` (celui de
-- `net._http_response`), la fonction appelée, et l'instant. Personne
-- d'autre que la base ne lit ni n'écrit ici : rien n'est donné à l'équipe.
create table if not exists public.releves_en_ligne (
  requete  bigint primary key,
  fonction text not null,
  le       timestamptz not null default now()
);

alter table public.releves_en_ligne enable row level security;
revoke all on table public.releves_en_ligne from public, anon, authenticated;


-- ── 2. LE GUET : CHAQUE APPEL ET SA RÉPONSE ───────────────────────────────
-- Les appels des `p_heures` dernières heures (une à quarante-huit), les plus
-- récents d'abord. Une réponse illisible (une page d'erreur de la passerelle)
-- garde son statut et ses premiers mots ; sans réponse, la panne se dit.
drop function if exists public.guet_des_paiements_en_ligne(integer);
create or replace function public.guet_des_paiements_en_ligne(p_heures integer default 6)
returns table (
  le        timestamptz,
  fonction  text,
  requete   bigint,
  statut    integer,
  version   text,
  vues      integer,
  posees    integer,
  rangees   integer,
  marquees  integer,
  ignorees  integer,
  refusees  integer,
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
    select j.requete, j.fonction, j.le, h.status_code, h.timed_out, h.error_msg, h.content
      from public.releves_en_ligne j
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
    fonction := r.fonction;
    requete := r.requete;
    statut := r.status_code;
    version := v_rep ->> 'version';
    vues := case when (v_rep ->> 'vues') ~ '^\d{1,9}$' then (v_rep ->> 'vues')::integer end;
    posees := case when (v_rep ->> 'posees') ~ '^\d{1,9}$' then (v_rep ->> 'posees')::integer end;
    rangees := case when (v_rep ->> 'rangees') ~ '^\d{1,9}$' then (v_rep ->> 'rangees')::integer end;
    marquees := case when (v_rep ->> 'marquees') ~ '^\d{1,9}$' then (v_rep ->> 'marquees')::integer end;
    ignorees := case when (v_rep ->> 'ignorees') ~ '^\d{1,9}$' then (v_rep ->> 'ignorees')::integer end;
    refusees := case when (v_rep ->> 'refusees') ~ '^\d{1,9}$' then (v_rep ->> 'refusees')::integer end;
    erreurs := case when (v_rep ->> 'erreurs') ~ '^\d{1,9}$' then (v_rep ->> 'erreurs')::integer end;
    panne := case
      when r.status_code is null and coalesce(r.timed_out, false) then 'délai dépassé : la base n''a pas attendu la réponse'
      when r.status_code is null and r.error_msg is not null then 'appel en panne : ' || left(r.error_msg, 160)
      when r.status_code is null then 'pas de réponse (encore en route, ou effacée par pg_net)'
      when r.status_code = 401 then 'clé refusée : la clé de la base n''est pas celle de la fonction'
      when r.status_code = 400 and v_rep ->> 'error' = 'action' then 'action inconnue : la fonction n''est pas encore en 2026-12-16-a'
      when r.status_code = 404 then 'fonction absente'
      when r.status_code <> 200 then coalesce(v_rep ->> 'error', left(coalesce(r.content, ''), 160))
      when coalesce(v_rep ->> 'ok', '') <> 'true' then 'réponse sans « ok »'
      when coalesce(erreurs, 0) > 0 then 'une ligne au moins repassera (pièce qui bouge, ou porte en panne)'
      when coalesce(refusees, 0) > 0 then 'une ligne au moins refusée : KkiaPay ne la confirme pas (à rapprocher au Trône)'
      when coalesce(ignorees, 0) > 0 then 'une ligne au moins mise à part : sa transaction est portée par une autre pièce'
    end;
    return next;
  end loop;
end $$;

revoke execute on function public.guet_des_paiements_en_ligne(integer) from public, anon, authenticated;


-- ── 3. LES DEUX RÉVEILS, TOUTES LES CINQ MINUTES ──────────────────────────
-- Retirés d'abord s'ils existent (rejouable). Un ordre chacun : il oublie
-- les appels de plus de deux jours, puis appelle sa relève et note sa
-- requête.
select cron.unschedule(jobid) from cron.job where jobname = 'les-devis-se-posent-seuls';
select cron.schedule('les-devis-se-posent-seuls', '*/5 * * * *',
  $$with oubli as (delete from public.releves_en_ligne where le < now() - interval '2 days')
    insert into public.releves_en_ligne (requete, fonction)
    values (public.appelle_fonction_edge('devis-en-direct', '{"action":"poser-le-registre","source":"cron"}'::jsonb), 'devis-en-direct');$$);

select cron.unschedule(jobid) from cron.job where jobname = 'la-boutique-se-pose-seule';
select cron.schedule('la-boutique-se-pose-seule', '*/5 * * * *',
  $$with oubli as (delete from public.releves_en_ligne where le < now() - interval '2 days')
    insert into public.releves_en_ligne (requete, fonction)
    values (public.appelle_fonction_edge('boutique', '{"action":"poser-le-registre","source":"cron"}'::jsonb), 'boutique');$$);


-- ── 4. CONTRÔLE ────────────────────────────────────────────────────────────
-- Deux réveils, actifs, toutes les cinq minutes. Dix minutes plus tard :
--   select * from public.guet_des_paiements_en_ligne(1);
-- doit montrer deux appels au moins par fonction, statut 200, version
-- 2026-12-16-a.
select jobname, schedule, active from cron.job where jobname in ('les-devis-se-posent-seuls', 'la-boutique-se-pose-seule') order by jobname;
