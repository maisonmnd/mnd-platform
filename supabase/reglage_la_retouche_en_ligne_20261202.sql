-- ═══ LA RETOUCHE SE RÉSERVE EN LIGNE — 2 décembre 2026 ══════════════════════
-- « ouvre La Retouche à la réservation en ligne » (Yéman, 2 déc. 2026, en
-- réponse à la question E21 de la page « La prochaine action »).
--
-- La Retouche (`sv-retouches-post-reprise`) était dans les prestations masquées
-- pour le site (`mnd_vitrine_config.siteMasques.services`, la case « visible sur
-- le site » du Catalogue). Son atelier (`atl-ii-gbeji`) est réservable et elle
-- ne porte aucune fenêtre après venue : ce masque seul la retenait. Sans lui,
-- « Un souci › Quelques locks à reprendre » mène à « Votre rituel · La
-- Retouche » (choix C09), et elle se réserve aussi depuis /reserver/.
--
-- Une table `repli_` garde d'abord la vitrine telle qu'elle était (RLS activée).
-- Le réglage ne touche que cet identifiant ; les autres masques restent.
-- Rejouable : une seconde passe ne trouve plus l'identifiant et n'écrit rien.
-- Retour en arrière : remettre `data` depuis la table de repli.

create table if not exists public.repli_la_retouche_en_ligne_20261202 as
  select key, data, updated_at, now() as replie_le
    from public.documents
   where key = 'mnd_vitrine_config';
alter table public.repli_la_retouche_en_ligne_20261202 enable row level security;

update public.documents d
   set data = jsonb_set(
         d.data,
         '{siteMasques,services}',
         coalesce((select jsonb_agg(x)
                     from jsonb_array_elements(d.data->'siteMasques'->'services') as x
                    where x <> to_jsonb('sv-retouches-post-reprise'::text)), '[]'::jsonb)),
       updated_at = now()
 where d.key = 'mnd_vitrine_config'
   and jsonb_typeof(d.data->'siteMasques'->'services') = 'array'
   and d.data->'siteMasques'->'services' ? 'sv-retouches-post-reprise';

-- ── CONTRÔLE — LECTURE SEULE ───────────────────────────────────────────────
-- Attendu : `encore_masquee` = false ; `n_apres` = `n_avant` - 1 ;
-- `categories_inchangees` = true.
select (d.data->'siteMasques'->'services' ? 'sv-retouches-post-reprise') as encore_masquee,
       jsonb_array_length(d.data->'siteMasques'->'services') as n_apres,
       (select jsonb_array_length(r.data->'siteMasques'->'services')
          from public.repli_la_retouche_en_ligne_20261202 r) as n_avant,
       (d.data->'siteMasques'->'categories') = (select r.data->'siteMasques'->'categories'
          from public.repli_la_retouche_en_ligne_20261202 r) as categories_inchangees
  from public.documents d
 where d.key = 'mnd_vitrine_config';
