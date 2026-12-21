-- ══ LA MAISON FERME LE 25 DÉCEMBRE 2026 ════════════════════════════════
-- « je veux a present bloquer sur le calendrier de reservation la date du
-- 25 Decembre. Le jour de Noel nous ne travaillons pas. Sur ma couronne, le
-- site et sur google » (Yéman, 21 décembre 2026).
--
-- Une journée de la Maison « Fermé » dans `mnd_horaires_exceptions` : la
-- réservation du site, Ma Couronne, Le Trône, WhatsApp, Perle, Opale et les
-- fonctions serveur lisent tous cette liste. Le jour est donc fermé partout
-- où le calendrier est vivant, sans publier de code.
--
-- L’exception est une journée de la Maison (sans staffId), portée par son
-- propre identifiant `hx-noel-2026-12-25` : le mode « saison des fêtes » ne
-- la touche pas, et elle se relit dans Paramètres › Horaires comme les autres.
--
-- CE QUI N’EST PAS FAIT ICI :
--   · Le rendez-vous confirmé du 25 à 16 h (SÍNSIN™ Essentiel, Team)
--     n’est ni annulé ni déplacé par cette fermeture. La Maison et la
--     cliente décideront de son déplacement ; la fermeture ne l’efface pas.
--   · Google Business Profile : le pont Google actuel ne gère que les avis.
--     Les horaires de la fiche Google ne se modifient pas depuis Le Trône ;
--     l’horaire spécial « 25 décembre 2026, fermé » se pose à la main dans
--     Google Business Profile (ou par un scénario Make à créer).
--
-- Rejouable : si une journée de la Maison porte déjà le 25 décembre, rien
-- n’est ajouté. La copie de repli garde la liste telle qu’elle était avant.

create table if not exists public.repli_fermeture_noel_20261221 as
select to_jsonb(d) as ligne
from public.documents d
where d.key = 'mnd_horaires_exceptions';
alter table public.repli_fermeture_noel_20261221 enable row level security;

update public.documents
   set data = data || jsonb_build_array(jsonb_build_object(
         'id', 'hx-noel-2026-12-25',
         'date', '2026-12-25',
         'note', 'Noël',
         'open', '',
         'close', '',
         'closed', true
       )),
       updated_at = now()
 where key = 'mnd_horaires_exceptions'
   and not exists (
     select 1
       from jsonb_array_elements(data) e
      where e->>'date' = '2026-12-25'
        and e->>'staffId' is null
   );

select e->>'date' as date, e->>'note' as note, e->>'closed' as ferme, e->>'id' as identifiant
  from public.documents d,
       lateral jsonb_array_elements(d.data) e
 where d.key = 'mnd_horaires_exceptions'
   and e->>'date' between '2026-12-01' and '2027-01-31'
 order by 1;
