-- ═══ VÈKPÈ™ × GBÈJÍ™ RECOMPOSÉ, LES SIX TAILLES ARCHIVÉES — 30 décembre 2026 ═══
-- Décision de Yéman : « Recompose-moi le forfait VÈKPÈ et GBÈJÍ, il est mal
-- codé. » La création garde son prix ; trois entretiens GBÈJÍ™ identiques à 6,
-- 12 et 18 semaines portent − 20 %, eux seuls (`remisePct` de la ligne).
--
-- ÉTAPE 2 SUR 2, À PASSER APRÈS LA PUBLICATION DU TRÔNE : l'ancien Trône ne
-- connaît pas la remise d'une ligne de forfait et propose encore les six tailles.
-- Rien n'est effacé : les six fiches sont ARCHIVÉES, l'historique et les
-- rendez-vous déjà pris gardent leur fiche et leur prix.
-- Rejouable. Retour arrière : remettre `data` depuis les deux tables repli_.

create table if not exists public.repli_catalogue_vekpe_20261230 as
  select id, branch_id, data, updated_at, now() as replie_le from public.catalog_services
   where id in ('sv-atl-i-jum', 'sv-atl-i-med', 'sv-atl-i-min', 'sv-atl-i-mic', 'sv-atl-i-nan', 'sv-atl-i-pic', 'sv-fft-i-02', 'sv-forfait-sv-fft-i-01');
alter table public.repli_catalogue_vekpe_20261230 enable row level security;
create table if not exists public.repli_documents_vekpe_20261230 as
  select key, data, updated_at, now() as replie_le from public.documents
   where key in ('mnd_besoins', 'mnd_reponses_maison', 'mnd_fiches_de_procedure');
alter table public.repli_documents_vekpe_20261230 enable row level security;

do $$
declare
  six constant text[] := array['sv-atl-i-jum', 'sv-atl-i-med', 'sv-atl-i-min', 'sv-atl-i-mic', 'sv-atl-i-nan', 'sv-atl-i-pic'];
  med jsonb; f jsonb; sec text; t text;
begin
  if (select count(*) from public.catalog_services where id in ('sv-atl-i-vek', 'sv-atl-i-ext') and coalesce(data->>'archived', 'false') <> 'true') <> 2 then
    raise exception 'réglage arrêté : passer d''abord reglage_vekpe_deux_fiches_20261230.sql';
  end if;
  if not exists (select 1 from public.catalog_services where id = 'sv-venue-gbeji-ess' and coalesce(data->>'archived', 'false') <> 'true') then
    raise exception 'réglage arrêté : la venue GBÈJÍ Essentiel manque';
  end if;

  /* ① Le forfait VÈKPÈ™ × GBÈJÍ™ */
  update public.catalog_services
     set data = (data - 'tarifMode') || $j${
           "name": "Forfait VÈKPÈ™ × GBÈJÍ™ · La création et trois entretiens",
           "enClair": "création de locks et trois entretiens",
           "description": "Votre création VÈKPÈ™, puis trois entretiens GBÈJÍ™ à 6, 12 et 18 semaines : shampoing et reprise des racines. Les trois entretiens se règlent d’avance, à − 20 %.",
           "includes": [
             {"serviceId": "sv-atl-i-vek"},
             {"serviceId": "sv-venue-gbeji-ess", "afterWeeks": 6, "remisePct": 20},
             {"serviceId": "sv-venue-gbeji-ess", "afterWeeks": 12, "remisePct": 20},
             {"serviceId": "sv-venue-gbeji-ess", "afterWeeks": 18, "remisePct": 20}],
           "forfaitRemisePct": 0, "priceXof": 0, "sessions": 4, "durationMin": 240, "durationMaxMin": 330
         }$j$::jsonb, updated_at = now()
   where id = 'sv-fft-i-02';

  /* ② Le forfait Initiation porte la nouvelle fiche */
  update public.catalog_services
     set data = replace(data::text, '"sv-atl-i-med"', '"sv-atl-i-vek"')::jsonb
                || jsonb_build_object('description', replace(data->>'description', 'VÈKPÈ™ Medium', 'VÈKPÈ™')), updated_at = now()
   where id = 'sv-forfait-sv-fft-i-01' and data::text like '%"sv-atl-i-med"%';

  /* ③ Les besoins : la création une seule fois, à la place de la première taille */
  update public.documents d
     set data = d.data || jsonb_build_object(
           'besoins', (
             select jsonb_agg(case when jsonb_typeof(b->'prestations') <> 'array' then b else b || jsonb_build_object('prestations', (
                 select coalesce(jsonb_agg(to_jsonb(p.id) order by p.rang), '[]'::jsonb) from (
                   select case when x.v = any(six) then 'sv-atl-i-vek' else x.v end as id, min(x.n) as rang
                     from jsonb_array_elements_text(b->'prestations') with ordinality x(v, n) group by 1) p)) end order by o)
               from jsonb_array_elements(d.data->'besoins') with ordinality e(b, o)),
           'paliersPoses', case when d.data->'paliersPoses' ? 'sv-atl-i-med'
             then (d.data->'paliersPoses') - 'sv-atl-i-med' || jsonb_build_object('sv-atl-i-vek', d.data->'paliersPoses'->'sv-atl-i-med')
             else coalesce(d.data->'paliersPoses', '{}'::jsonb) end),
         updated_at = now()
   where d.key = 'mnd_besoins' and jsonb_typeof(d.data->'besoins') = 'array' and d.data::text ~ 'sv-atl-i-(jum|med|min|mic|nan|pic)';

  /* ④ La réponse « Prix d'une création » : le nouveau repère */
  update public.documents
     set data = replace(data::text,
           'une création commence à {prix:sv-atl-i-jum} (VÈKPÈ™ Jumbo, de 50 à 100 locks) et à {prix:sv-atl-i-med} pour un Medium (de 100 à 180 locks) ; plus les locks sont fines, plus elles sont nombreuses.',
           'une création (VÈKPÈ™) commence à {prix:sv-atl-i-vek} ; elle se compte au nombre de locks et à la longueur de vos cheveux : plus les locks sont fines, plus elles sont nombreuses.')::jsonb,
         updated_at = now()
   where key = 'mnd_reponses_maison' and data::text like '%{prix:sv-atl-i-jum}%';

  /* ⑤ Les fiches de procédure : celle du Medium sert aux deux créations, sans sa taille ; le forfait dit ses trois entretiens */
  select data->'sv-atl-i-med' into med from public.documents where key = 'mnd_fiches_de_procedure';
  if med is not null then
    t := replace(replace(replace(replace(med::text,
      'La création de 81 à 150 locks.', 'La création de locks, au nombre décidé au KÒKÒ™ Origine.'),
      'L’équilibre entre volume et facilité d’entretien : le choix le plus fréquent.', 'La taille des locks règle leur nombre et la durée ; le prix vient du nombre et de la longueur.'),
      'Durée au catalogue : 4 h, en 2 séances.', 'Durée au catalogue : de 3 h à 12 h selon la taille.'),
      '"sv-atl-i-med"', '"sv-atl-i-vek"');
    t := replace(replace(t, 'ATL·I·MED', 'ATL·I·VEK'), 'VÈKPÈ™ Création Medium · Naissance Classique', 'VÈKPÈ™');
    update public.documents
       set data = jsonb_build_object('sv-atl-i-vek', t::jsonb,
             'sv-atl-i-ext', replace(replace(t, 'sv-atl-i-vek', 'sv-atl-i-ext'), 'ATL·I·VEK', 'ATL·I·EXT')::jsonb || jsonb_build_object('titre', 'VÈKPÈ™ Extensions')) || data,
           updated_at = now()
     where key = 'mnd_fiches_de_procedure' and not (data ? 'sv-atl-i-vek');
  end if;
  select data->'sv-fft-i-02' into f from public.documents where key = 'mnd_fiches_de_procedure';
  if f is not null and f::text like '%VÈKPÈ™ Création Mini%' then
    for sec in select jsonb_object_keys(f->'validee'->'contenu') loop
      if jsonb_typeof(f->'validee'->'contenu'->sec) = 'array' then
        f := jsonb_set(f, array['validee', 'contenu', sec], (
          select coalesce(jsonb_agg(l order by n), '[]'::jsonb) from jsonb_array_elements(f->'validee'->'contenu'->sec) with ordinality z(l, n)
           where coalesce(l->>'texte', '') not like '8 semaines après :%'));
      end if;
    end loop;
    t := replace(replace(replace(replace(replace(f::text,
      '2 semaines après : SÍNSIN™ Essentiel · La Reprise.', '6 semaines après : GBÈJÍ™ Essentiel, shampoing et reprise.'),
      '4 semaines après : KLƆKLƆ™ Essentiel · Le Souffle.', '12 semaines après : GBÈJÍ™ Essentiel, shampoing et reprise.'),
      '4 semaines après : SÍNSIN™ Essentiel · La Reprise.', '18 semaines après : GBÈJÍ™ Essentiel, shampoing et reprise.'),
      'VÈKPÈ™ Création Mini · La Naissance Fine', 'VÈKPÈ™'),
      'VÈKPÈ™ Mini · 3 SÍNSIN™ Essentielle aux semaines 4, 8 et 12 · 2 DÀNDÀN™ · 1 coiffure signature à 2 mois.', 'VÈKPÈ™, puis trois entretiens GBÈJÍ™ à 6, 12 et 18 semaines, réglés d’avance à − 20 %.');
    update public.documents set data = data || jsonb_build_object('sv-fft-i-02', t::jsonb), updated_at = now() where key = 'mnd_fiches_de_procedure';
  end if;

  /* ⑥ Les six tailles quittent la carte ; l'historique les garde */
  update public.catalog_services set data = data || '{"archived": true}'::jsonb, updated_at = now()
   where id = any(six) and coalesce(data->>'archived', 'false') <> 'true';
end $$;
