-- ══════════════════════════════════════════════════════════════════
-- 0270 · LE NOUVEAU RENDEZ-VOUS DU JOUR À L'ÉQUIPE · 2 décembre 2026
--
-- « Quand un nouveau RDV se pose dans le Trône pour la journée, il faut
-- immédiatement informer le staff des nouveaux RDV à venir » (Yéman). Ce
-- matin-là, un rendez-vous de 8 h 30 posé à 6 h 08 n'était pas dans la
-- journée partie à 6 h.
--
-- CE QU'IL POSE : un déclencheur APRÈS écriture sur les rendez-vous. Quand un
-- rendez-vous DEVIENT un rendez-vous du jour (heure de Cotonou, UTC+1) :
--   · posé pour aujourd'hui, confirmé ou en attente ;
--   · déplacé d'un autre jour à aujourd'hui ;
--   · remis en place après une annulation ou une place libérée,
-- il appelle la fonction `equipe-du-matin` ({ geste: 'nouveau', apptId }),
-- qui juge (après 6 h, encore à venir, la Maison ouverte, ses réglages
-- allumés) et dépose le message à chacune des personnes qui reçoivent la
-- journée. Un rendez-vous déjà du jour qu'on retouche (l'heure, le
-- règlement, son oui) n'appelle rien : seul le passage compte.
--
-- JAMAIS UN RENDEZ-VOUS REFUSÉ POUR UN MESSAGE : tout est dans un bloc qui
-- rattrape ses erreurs (Vault absent, pg_net en panne) et n'en fait qu'un
-- avertissement. L'appel part par pg_net APRÈS la validation de l'écriture :
-- un rendez-vous refusé par une garde n'appelle rien.
--
-- `appelle_fonction_edge(nom, corps)` vient de 0069. Rejouable.
-- ══════════════════════════════════════════════════════════════════

create or replace function public.rdv_du_jour_previent_l_equipe()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  aujourdhui text := to_char(timezone('UTC', now()) + interval '1 hour', 'YYYY-MM-DD');
begin
  begin
    if coalesce(new.data ->> 'date', '') <> aujourdhui then
      return new;
    end if;
    if not (coalesce(new.data ->> 'status', '') = any (array['confirmé', 'en attente'])) then
      return new;
    end if;
    -- Déjà un rendez-vous du jour avant cette écriture : rien de nouveau.
    if tg_op = 'UPDATE'
       and coalesce(old.data ->> 'date', '') = aujourdhui
       and coalesce(old.data ->> 'status', '') = any (array['confirmé', 'en attente', 'honoré']) then
      return new;
    end if;
    perform public.appelle_fonction_edge('equipe-du-matin', jsonb_build_object('geste', 'nouveau', 'apptId', new.id));
  exception when others then
    raise warning 'rendez-vous % : l''équipe n''est pas prévenue (%)', new.id, sqlerrm;
  end;
  return new;
end;
$$;

revoke execute on function public.rdv_du_jour_previent_l_equipe() from public, anon, authenticated;

drop trigger if exists rdv_du_jour_previent_l_equipe on public.appointments;
create trigger rdv_du_jour_previent_l_equipe
  after insert or update of data on public.appointments
  for each row execute function public.rdv_du_jour_previent_l_equipe();
