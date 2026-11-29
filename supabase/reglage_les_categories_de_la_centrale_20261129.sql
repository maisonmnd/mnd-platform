-- ═══════════════════════════════════════════════════════════════════════════
-- LES CATÉGORIES DE DÉPART DE LA CENTRALE — 29 novembre 2026
--
-- « Créé les catégories » (Yéman). Les treize catégories que pose le bouton
-- « Poser les catégories de départ » (La Centrale › Les produits et leurs
-- offres), produites par le code même du bouton (`poserLesCategoriesDeDepart`,
-- shared/centrale.ts) pour la branche Maison MND (br-40r6u6frno).
--
-- UNE SEULE FOIS : rien ne s'écrit si la branche a déjà une catégorie (le
-- bouton refuse de même). Aucune autre table ne bouge. Les catégories se
-- renomment, se retirent, s'enrichissent ensuite au Trône.
-- ═══════════════════════════════════════════════════════════════════════════

insert into public.achats_categories (id, branch_id, data)
select v.id, v.branch_id, v.data from (values
  ('cat-jmj4w36man', 'br-40r6u6frno', '{"id":"cat-jmj4w36man","branchId":"br-40r6u6frno","nom":"Soins capillaires","attributs":[{"cle":"marque","nom":"Marque","type":"texte"},{"cle":"contenance","nom":"Contenance","type":"nombre","unite":"ml ou g"}],"ordre":0}'::jsonb),
  ('cat-0cnmfp6man', 'br-40r6u6frno', '{"id":"cat-0cnmfp6man","branchId":"br-40r6u6frno","nom":"Shampoings","attributs":[{"cle":"type","nom":"Type","type":"choix","choix":["mentholé","antipelliculaire","colorant","clarifiant","hydratant"]}],"ordre":1,"parentId":"cat-jmj4w36man"}'::jsonb),
  ('cat-85n9dd6man', 'br-40r6u6frno', '{"id":"cat-85n9dd6man","branchId":"br-40r6u6frno","nom":"Gels et coiffants","attributs":[{"cle":"tenue","nom":"Tenue","type":"choix","choix":["légère","moyenne","forte"]}],"ordre":2,"parentId":"cat-jmj4w36man"}'::jsonb),
  ('cat-p3ibzq6man', 'br-40r6u6frno', '{"id":"cat-p3ibzq6man","branchId":"br-40r6u6frno","nom":"Huiles et soins","attributs":[],"ordre":3,"parentId":"cat-jmj4w36man"}'::jsonb),
  ('cat-ler38r6man', 'br-40r6u6frno', '{"id":"cat-ler38r6man","branchId":"br-40r6u6frno","nom":"Mèches et extensions","attributs":[{"cle":"marque","nom":"Marque","type":"texte"},{"cle":"couleur","nom":"Couleur","type":"texte","variante":true},{"cle":"longueur","nom":"Longueur","type":"nombre","unite":"cm","variante":true},{"cle":"texture","nom":"Texture","type":"choix","choix":["lisse","bouclée","ondulée","crochet"]},{"cle":"diametre","nom":"Diamètre","type":"nombre","unite":"mm"},{"cle":"poids","nom":"Poids du paquet","type":"nombre","unite":"g"},{"cle":"fibre","nom":"Fibre","type":"choix","choix":["synthétique","kanekalon","humaine"]}],"ordre":4}'::jsonb),
  ('cat-tl79mo6man', 'br-40r6u6frno', '{"id":"cat-tl79mo6man","branchId":"br-40r6u6frno","nom":"Accessoires","attributs":[{"cle":"matiere","nom":"Matière","type":"texte"},{"cle":"couleur","nom":"Couleur","type":"texte","variante":true}],"ordre":5}'::jsonb),
  ('cat-d6ukio6man', 'br-40r6u6frno', '{"id":"cat-d6ukio6man","branchId":"br-40r6u6frno","nom":"Perles et bijoux de locks","attributs":[{"cle":"trou","nom":"Diamètre du trou","type":"nombre","unite":"mm"}],"ordre":6,"parentId":"cat-tl79mo6man"}'::jsonb),
  ('cat-9tobja6man', 'br-40r6u6frno', '{"id":"cat-9tobja6man","branchId":"br-40r6u6frno","nom":"Chouchous et élastiques","attributs":[{"cle":"modele","nom":"Modèle","type":"texte","variante":true},{"cle":"logo","nom":"Étiquette MND","type":"oui_non"}],"ordre":7,"parentId":"cat-tl79mo6man"}'::jsonb),
  ('cat-85bdz36man', 'br-40r6u6frno', '{"id":"cat-85bdz36man","branchId":"br-40r6u6frno","nom":"Équipement","attributs":[{"cle":"marque","nom":"Marque","type":"texte"},{"cle":"modele","nom":"Modèle","type":"texte"},{"cle":"garantie","nom":"Garantie","type":"nombre","unite":"mois"},{"cle":"entretien","nom":"Entretien tous les","type":"nombre","unite":"mois"},{"cle":"puissance","nom":"Puissance","type":"nombre","unite":"W"}],"ordre":8}'::jsonb),
  ('cat-20ddod6man', 'br-40r6u6frno', '{"id":"cat-20ddod6man","branchId":"br-40r6u6frno","nom":"Textile","attributs":[{"cle":"taille","nom":"Taille","type":"choix","choix":["XS","S","M","L","XL","XXL"],"variante":true},{"cle":"matiere","nom":"Matière","type":"texte"}],"ordre":9}'::jsonb),
  ('cat-6jo2pb6man', 'br-40r6u6frno', '{"id":"cat-6jo2pb6man","branchId":"br-40r6u6frno","nom":"Jetables","attributs":[{"cle":"taille","nom":"Taille","type":"texte"}],"ordre":10}'::jsonb),
  ('cat-vyepc56man', 'br-40r6u6frno', '{"id":"cat-vyepc56man","branchId":"br-40r6u6frno","nom":"Emballage","attributs":[{"cle":"format","nom":"Format","type":"texte"},{"cle":"impression","nom":"Impression","type":"texte"}],"ordre":11}'::jsonb),
  ('cat-58qggl6man', 'br-40r6u6frno', '{"id":"cat-58qggl6man","branchId":"br-40r6u6frno","nom":"Marketing","attributs":[{"cle":"format","nom":"Format","type":"texte"},{"cle":"tirage","nom":"Tirage","type":"nombre"}],"ordre":12}'::jsonb)
) as v(id, branch_id, data)
where not exists (select 1 from public.achats_categories where branch_id = 'br-40r6u6frno');

-- ── Contrôle : treize catégories, dont trois sous les Soins capillaires ──
select count(*) as categories,
       count(*) filter (where data->>'parentId' is not null) as sous_categories,
       string_agg(data->>'nom', ', ' order by (data->>'ordre')::int) as noms
  from public.achats_categories where branch_id = 'br-40r6u6frno';
