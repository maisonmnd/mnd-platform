/* ══ LA NOUVELLE GRILLE DE LA MAISON — 10 octobre 2026 ═══════════════════
   La genèse des prix : état des lieux, cinq expertises, une synthèse, puis
   les décisions de Yéman au sélecteur et la maquette validée (« construis »).

   LA CARTE EST UNE DONNÉE. Chaque changement dit la ligne qu'il touche, ce
   qu'elle doit ENCORE porter pour qu'on y touche (`si`), ce qu'on y pose
   (`pose`), et QUAND : maintenant, ou au 1er janvier 2027.

   LE JUGE NE TOUCHE QU'UNE LIGNE RESTÉE TELLE QU'ON LA CONNAÎT. Si la Maison
   a renommé ou recoté une prestation à la main depuis le 10 octobre, sa
   décision fait foi et le changement passe son chemin, comme la raison de la
   Maison le 10 octobre (`migreLIdentite`). Rejoué, il ne fait rien : la ligne
   porte déjà ce qu'on voulait poser.

   LE CALENDRIER DÉCIDÉ (question 12) : maintenant, ce qui ne monte aucun
   prix (les noms, les archives, les baisses, les nouveautés au comptoir) ;
   en novembre, le pilote au comptoir ; au 1er janvier 2027, les hausses et
   Ma Couronne. Les nouveautés sont donc MASQUÉES du site et de Ma Couronne
   jusqu'en janvier (`masquesDeLaGrille`).

   LA PHASE « JANVIER » EST ANNULÉE — 30 décembre 2026 (« Je ne veux plus ce
   changement. Annule toute augmentation de prix. On continue comme avant »,
   Yéman). `phaseDeLaGrille` répond « maintenant » quel que soit le jour, et
   plus rien ne lance la bascule. Les lignes « janvier » restent écrites ici
   pour une seule raison : DÉFAIRE ce qu'un poste resté sur l'ancienne version
   poserait encore (`defaitLaCarteDeJanvier`, lancé par
   `shell/bascule-annulee`).

   Pur : aucun magasin, aucun réseau. Le Trône l'applique au démarrage
   (`migreLaNouvelleGrille`, shared/nouvelle-grille.ts), le harnais l'éprouve. */

export type Temps = 'maintenant' | 'janvier';
/** La phase de la grille en vigueur : « maintenant », tous les jours. La phase
    « janvier » est annulée (30 décembre 2026) ; aucun jour ne la rouvre. */
export const phaseDeLaGrille = (_jour?: string): Temps => 'maintenant';

type Champs = Record<string, unknown>;
type Fiche = Champs & { id: string };

export type Retouche = {
  quoi: 'service' | 'categorie';
  id: string;
  temps: Temps;
  /** Ce que la ligne doit encore porter. Une clé à `undefined` = absente. */
  si: Champs;
  /** Ce qu'on pose. Une clé à `undefined` efface le champ. */
  pose: Champs;
  pourquoi: string;
};

export type Naissance = { quoi: 'service' | 'categorie'; temps: Temps; fiche: Fiche; pourquoi: string };

/** Un morceau de description remplacé, seulement s'il y est encore. */
export type Phrase = { id: string; temps: Temps; avant: string; apres: string; pourquoi: string };

/* ── Les catégories ─────────────────────────────────────────────────── */
const CAT = (id: string, si: Champs, pose: Champs, pourquoi: string, temps: Temps = 'maintenant'): Retouche =>
  ({ quoi: 'categorie', id, temps, si, pose, pourquoi });
/* ── Les prestations ────────────────────────────────────────────────── */
const SV = (id: string, si: Champs, pose: Champs, pourquoi: string, temps: Temps = 'maintenant'): Retouche =>
  ({ quoi: 'service', id, temps, si, pose, pourquoi });
const NOM = (id: string, avant: string, apres: string, pourquoi = 'nom de la grille'): Retouche =>
  SV(id, { name: avant }, { name: apres }, pourquoi);
const ARCHIVE = (id: string, nom: string, pourquoi: string, temps: Temps = 'maintenant'): Retouche =>
  SV(id, { name: nom, archived: undefined }, { archived: true }, pourquoi, temps);

/* ── La création par tranches (janvier 2027) ─────────────────────────── */
const TARIF_D_AVANT = { long: 1500, court: 1100, 'mi-long': 1300 };
const TARIF_D_AVANT_FIN = { long: 1600, court: 1400, 'mi-long': 1500 };
export const TARIF_DE_BASE = { court: 1150, 'mi-long': 1350, long: 1550 };
export const AU_DELA_DE_250 = { seuil: 250, tarifParLongueur: { court: 1700, 'mi-long': 1750, long: 1800 } };

export const RETOUCHES: readonly Retouche[] = [
  /* Les six chapitres, et leurs familles. */
  CAT('koko', { label: 'Le Diagnostic' }, { label: 'Le Regard' }, 'KÒKÒ™ · Le Regard'),
  CAT('atl-i-vekpe', { label: 'Création . La Naissance' }, { label: 'La Naissance' }, 'point isolé retiré'),
  CAT('atl-ii-gbeji', { label: 'Entretien . La Vie' }, { label: 'La Vie' }, 'point isolé retiré'),
  CAT('atl-iii-yekpe', { label: 'Coloration' }, { label: 'La Lumière' }, 'retour au nom de la genèse'),
  CAT('tn29axgoc5', { order: 94 }, { order: 5 }, 'l’acte le plus vendu n’est plus rangé en dernier'),
  CAT('cat-defaisage', { parentId: 'atl-iv-finfin', label: 'Le Défaisage' }, { parentId: undefined, label: 'Le Dénouement', order: 5 }, 'GBÀTÀ™ devient le sixième chapitre'),
  CAT('cat-mnd-kids', { label: 'les petites tetes couronnees' }, { label: 'les petites têtes couronnées' }, 'accents'),
  CAT('cat-souverain', { fon: "L'Édition Souveraine" }, { fon: 'Portes closes', label: 'la Maison pour vous seule' }, 'le mot interdit retiré'),
  CAT('plt-70', { fon: 'SOINS ANNEXES' }, { fon: 'Pendant le rituel' }, 'Pendant le rituel'),
  CAT('sup', { fon: 'PRÉPARATION & SUPPLÉMENTS' }, { fon: 'Préparation et options' }, 'noms francisés'),
  CAT('home-rituals', { fon: 'HOME RITUALS™' }, { fon: 'À la maison' }, 'pas d’anglais dans un nom'),
  CAT('stu-c', { fon: 'SUBLIMER' }, { fon: 'CÉLÉBRER' }, 'évite la collision avec « Sublimation »'),
  CAT('cat-styling', { fon: 'Styling & Coiffures' }, { fon: 'La sortie' }, 'pas d’anglais dans un nom'),

  /* KÒKÒ™ · Le Regard */
  NOM('sv-koko-sui', 'KÒKÒ™ Suivi · Diagnostic locks Externes', 'KÒKÒ™ Accueil · pour des locks nées ailleurs', '« Suivi » disait le contraire'),
  NOM('svc-doto-conseil', 'Consultation Conseil & Diagnostic', 'KÒKÒ™ Conseil · enfant, cheveu naturel', 'la porte des Kids et du Studio'),
  NOM('sv-sup-30', 'Lock Test · Essai de Calibre', 'VÈKPÈ™ L’Essai · essai de calibre', 'anglais retiré'),

  /* VÈKPÈ™ · La Naissance */
  NOM('sv-atl-i-nan', 'VÈKPÈ™ Création Nano · La Couronne KPÒKPÒ™', 'VÈKPÈ™ Création Nano · La Très Haute Précision', 'KPÒKPÒ™ sort du vocabulaire public'),
  ARCHIVE('sv-plt-50-ret-c-c', 'Retouches Post Création', 'fondue dans La Retouche au calibre (35 000 F, plus qu’un resserrage)'),

  /* GBÈJÍ™ · La Vie */
  NOM('sv-atl-ii-l', 'SÍNSIN™ Élaboré · La Reprise Longue Durée', 'SÍNSIN™ Signature · La Reprise Longue Durée', 'une seule gamme : Essentiel, Signature, Prestige'),
  NOM('sv-plt-05-ess-c', 'KLƆKLƆ™ Essentiel · Le Shampoing « Le Souffle »', 'KLƆKLƆ™ Essentiel · Le Souffle'),
  NOM('sv-plt-05-sig-c', 'KLƆKLƆ™ Signature · Le Shampoing « L’Ancrage »', 'KLƆKLƆ™ Signature · L’Ancrage'),
  NOM('sv-plt-05-pre-c', 'KLƆKLƆ™ Prestige · Le Shampoing « La Dépose »', 'KLƆKLƆ™ Prestige · La Dépose'),
  NOM('sv-dds-shp-e', 'KLƆKLƆ™ à Façon Lavage · Shampoing apporté', 'KLƆKLƆ™ avec votre produit · shampoing apporté', '« à Façon » retiré'),
  NOM('sv-plt-50-sty-e', 'Styling · sortie soignée', 'La sortie soignée'),
  NOM('sv-plt-50-sty-s', 'Styling Signature · sortie élaborée', 'La sortie Signature · sortie élaborée'),
  NOM('sv-plt-50-eve-c', 'Coiffure Signature Événement', 'La sortie de grand jour'),
  NOM('sv-plt-10-m', 'DÀNDÀN™ · Le Soin Ultra-Hydratant', 'DÀNDÀN™ · L’hydratation aux sept huiles'),
  ARCHIVE('aqua-locks-ritual', 'AQUA LOCKS RITUAL™ · Le Soin Ultra-Hydratant', 'le même soin que DÀNDÀN™, sous un nom anglais'),
  NOM('sv-plt-30-c', 'VÍVÍVÓ™ · Le Soin L’Activateur de Pousse', 'VÍVÍVÓ™ · Le Vivifiant', 'le mot de la direction'),
  NOM('sv-plt-20-c', 'WÈWÈ™ · Le Soin La Purification', 'WÈWÈ™ · La Purification'),
  SV('sv-plt-40-m', { name: 'GBÌGBÌ™ Module · Le Soin Reconstruction', categoryId: 'atl-iv-finfin' }, { name: 'GBÌGBÌ™ · Le Renfort', categoryId: 'cat-soins' }, 'GBÌGBÌ™ ne nomme plus que le renfort, rangé dans les soins, sans consultation exigée'),
  NOM('sv-plt-30-cur', 'Forfait Cure VÍVÍVÓ™ × 3 séances', 'VÍVÍVÓ™ · Cure de trois'),
  NOM('sv-forfait-sv-plt-60-wd-c', 'WÈWÈ™ + DÀNDÀN™ · la combinaison trimestrielle', 'WÈWÈ™ + DÀNDÀN™ · le soin du trimestre'),
  SV('sv-forfait-sv-plt-60-wd-c', { priceXof: 38500, prixParLongueur: { court: 38500, 'mi-long': 46000, long: 51500 } }, { priceXof: 30000, prixParLongueur: { court: 30000, 'mi-long': 40000, long: 50000 } }, 'plus jamais au-dessus de la carte (baisse)'),
  NOM('sv-dds-dec', 'WÈWÈ™ à Façon Décapage · décapant apporté', 'WÈWÈ™ avec votre produit · décapant apporté', '« à Façon » retiré'),
  NOM('sv-dds-soi-c', 'WÈWÈ™ à Façon Soin · masque ou huile apportés', 'WÈWÈ™ avec votre produit · masque ou huile apportés', '« à Façon » retiré'),
  NOM('sv-retouches-post-reprise', 'Retouches Post Reprise', 'La Retouche · contours et racines', 'une seule ligne au calibre'),

  /* YÈKPÈ™ · La Lumière */
  NOM('sv-atl-iii-lum-c', 'YÈKPÈ™ Couleur Lumière · La Brillance Signature', 'YÈKPÈ™ Lumière · La Brillance Signature'),
  SV('sv-atl-iii-lum-c', { priceXof: 25000 }, { priceXof: 15000 }, 'la finition ne coûte plus plus cher que l’acte de fond (baisse)'),
  NOM('sv-forfait-sv-plt-60-cl-c', 'YÈKPÈ™ Couleur + Lumière · la combinaison complète', 'YÈKPÈ™ Couleur + Lumière · la finition'),
  SV('sv-forfait-sv-plt-60-cl-c', { priceXof: 37000, prixParLongueur: { court: 37000, 'mi-long': 55000, long: 64500 } }, { priceXof: 25000, prixParLongueur: { court: 25000, 'mi-long': 30000, long: 35000 } }, 'la Couleur, plus 10 000 F de Lumière (baisse)'),
  SV('sv-atl-iii-sub-c', { name: 'YÈKPÈ™ Couleur Sublimation · La Transformation Totale', categoryId: 'atl-iii-yekpe' }, { name: 'La Transformation · décoloration et oxydation', categoryId: 'cat-transformation' }, 'la chimie sort de YÈKPÈ™ : la promesse « 100 % végétale » redevient vraie'),
  NOM('sv-dds-col-c', 'YÈKPÈ™ à Façon · pose de couleur apportée', 'YÈKPÈ™ avec votre couleur · couleur apportée', '« à Façon » retiré'),

  /* FÍNFÍN™ · La Renaissance */
  NOM('sv-atl-iv-gbe-c', 'GBÌGBÌ™ Essentiel · La Reconstruction', 'FÍNFÍN™ Essentiel · La Reconstruction', 'la restauration prend le nom de son chapitre'),
  NOM('sv-atl-iv-gbp-c', 'GBÌGBÌ™ Profond · La Reconstruction Intensive', 'FÍNFÍN™ Profond · La Reconstruction Intensive', 'la restauration prend le nom de son chapitre'),
  SV('sv-atl-iv-ala-c', { prixParLongueur: { court: 110000, 'mi-long': 150000, long: 200000 } }, { prixParLongueur: { court: 110000, 'mi-long': 150000, long: 180000 } }, 'décision du 10 octobre : 110 000 / 150 000 / 180 000 F, en deux séances, aucune hausse en 2027'),
  NOM('sv-plt-50-ret-r-c', 'Retouches Post Restauration', 'FÍNFÍN™ · La Retouche'),

  /* GBÀTÀ™ · Le Dénouement */
  NOM('sv-plt-45-std', 'GBÀTÀ™ Standard · Le Défaisage', 'GBÀTÀ™ Essentiel · Le Défaisage'),
  SV('sv-plt-45-std', { consultationAvant: undefined }, { consultationAvant: true }, 'après KÒKÒ™ Accueil : le chapitre sort de FÍNFÍN™, la règle reste'),
  SV('sv-plt-45-int', { consultationAvant: undefined }, { consultationAvant: true }, 'après KÒKÒ™ Accueil : le chapitre sort de FÍNFÍN™, la règle reste'),

  /* MND Kids */
  SV('sv-kids-vekpe', { priceFloors: { 'cal-jumbo': 80000, 'cal-medium': 150000, 'cal-mini': 180000 } }, { priceFloors: { 'cal-jumbo': 80000, 'cal-medium': 120000, 'cal-mini': 180000 } }, 'correctif de la saison : plus de doublement à 81 locks (baisse)'),
  NOM('sv-kids-sinsin', 'SÍNSIN™ Kids · La Reprise Essentielle', 'SÍNSIN™ Kids · La Reprise', 'les noms fon sont masculins'),
  NOM('sv-kids-kloklo', 'KLƆKLƆ™ Kids · Le Shampoing « Le Souffle »', 'KLƆKLƆ™ Kids · Le Souffle'),
  SV('sv-kids-kloklo', { prixBarreXof: 10000 }, { prixBarreXof: undefined }, 'plus de prix barré permanent'),
  NOM('sv-kids-gbigbi', 'GBÌGBÌ™ Kids · Le Renfort durable', 'GBÌGBÌ™ Kids · Le Renfort'),
  SV('sv-kids-gbigbi', { prixBarreXof: 15000 }, { prixBarreXof: undefined }, 'plus de prix barré permanent'),
  NOM('sv-kids-yekpe', 'YÈKPÈ™ × GBÌGBÌ™ Kids · Sublimation & Renfort durable', 'GBÌGBÌ™ Kids · L’Éclat', 'ce n’est pas une couleur'),
  NOM('sv-kids-retouche', 'SÍNSIN™ Kids · La Retouche Post Création', 'La Retouche (Kids)'),
  SV('sv-kids-retouche', { priceXof: 10000, tarifMode: undefined, priceFloors: undefined }, { priceXof: 7000, tarifMode: 'calibre', priceFloors: { 'cal-jumbo': 5000, 'cal-medium': 7000, 'cal-mini': 9000 } }, 'au calibre, comme l’adulte (baisse : elle coûtait plus qu’une retouche d’adulte)'),
  NOM('sv-kids-rituel', 'PACK MND KIDS · Le rituel complet', 'MND Kids · Le Rituel', 'capitales retirées'),
  NOM('sv-kids-naissance', 'PACK MND KIDS · La Première Couronne + Les 3 Premières Venues', 'MND Kids · Les Premières Venues', 'capitales retirées'),

  /* Le Studio : les tresses suspendues (question 10). */
  ARCHIVE('sv-stu-a-lib-fin-dos', 'Tresses Fines · Mi-dos', 'tresses suspendues'),
  ARCHIVE('sv-stu-a-lib-jum-epa', 'Tresses Jumbo · Épaules', 'tresses suspendues'),
  ARCHIVE('sv-stu-a-lib-moy-dos', 'Tresses Moyennes · Mi-dos', 'tresses suspendues'),
  ARCHIVE('sv-stu-a-nat-m', 'Nattes Couronne', 'tresses suspendues'),
  ARCHIVE('sv-stu-a-van-c', 'Vanilles Signature', 'tresses suspendues'),
  NOM('sv-stu-b-eve-c', 'Éveil Studio', 'RÉVÉLER · Éveil'),
  NOM('sv-stu-b-cpf-c', 'Coupe & Forme', 'RÉVÉLER · Coupe et forme'),
  NOM('sv-stu-c-eve-c', 'Coiffure Événement', 'CÉLÉBRER · Coiffure d’événement'),
  NOM('sv-stu-c-sik-1-c', 'Sika Day · Formule Essentielle', 'CÉLÉBRER · Le Grand Jour Essentiel', '« Sika Day » retiré'),
  NOM('sv-stu-c-sik-2-c', 'Sika Day · Formule Signature', 'CÉLÉBRER · Le Grand Jour Signature', '« Sika Day » retiré'),

  /* Portes closes : le mot interdit sort des noms. */
  NOM('sv-souv-1h', 'Le Salon Souverain · Une heure', 'Portes closes · une heure', 'le mot interdit retiré'),
  NOM('sv-souv-2h', 'Le Salon Souverain · Deux heures', 'Portes closes · deux heures', 'le mot interdit retiré'),
  NOM('sv-souv-rep', 'Le Salon Souverain · La Réparation Intensive', 'Portes closes · la Réparation intensive', 'le mot interdit retiré'),
  NOM('sv-souv-crea', 'Le Salon Souverain · La Création', 'Portes closes · la Création', 'le mot interdit retiré'),

  /* Pendant le rituel, options, Académie. */
  NOM('sv-plt-70-man-c', 'Manucure', 'Pendant le rituel · manucure'),
  NOM('sv-plt-70-ped-c', 'Pédicure', 'Pendant le rituel · pédicure'),
  NOM('sv-plt-70-par', 'Pendant le Rituel · manucure et pédicure', 'Pendant le rituel · manucure et pédicure'),
  NOM('sv-sup-50', 'Option Nuage · technique knotless', 'Option Nuage · sans nœud', 'anglais retiré'),
  NOM('sv-aca-pro-biz', 'Module Business du Salon', 'Module Business · Tenir sa maison', 'le mot interdit retiré'),
  NOM('sv-aca-pro-cert', 'Cursus Certifiant Complet · KPLƆ̌N™', 'Cursus Certifiant Complet', 'KPLƆ̌N™ sort du vocabulaire public (son caron échappe à la police fon)'),

  /* ══ JANVIER 2027 : LES HAUSSES ET LA CRÉATION PAR TRANCHES ═══════════
     Posées par la bascule du 1er janvier (`bascule-de-janvier`), après que
     les rendez-vous déjà pris ont été figés à leur prix d'avant. Chaque ligne
     part de l'état que la phase « maintenant » a laissé. */

  /* VÈKPÈ™ · La Naissance, au lock par tranches : les 250 premiers locks à
     1 150 / 1 350 / 1 550 F, les suivants à 1 700 / 1 750 / 1 800 F ;
     plancher 80 / 100 / 120 000 F. Chaque calibre reçoit son « dès » : le
     prix au premier lock du calibre, arrondi aux 5 000 F inférieurs (jamais
     plus que ce qu'une tête du calibre paie au comptage). */
  SV('sv-atl-i-jum', { tarifLockParLongueur: TARIF_D_AVANT, prixParLongueur: { long: 120000, court: 80000, 'mi-long': 100000 }, auDelaDesLocks: undefined },
    { tarifLockParLongueur: TARIF_DE_BASE, auDelaDesLocks: AU_DELA_DE_250, prixParLongueur: { court: 80000, 'mi-long': 100000, long: 120000 } },
    'la création par tranches ; dès 80 000 F', 'janvier'),
  SV('sv-atl-i-med', { tarifLockParLongueur: TARIF_D_AVANT, prixParLongueur: undefined, auDelaDesLocks: undefined },
    { tarifLockParLongueur: TARIF_DE_BASE, auDelaDesLocks: AU_DELA_DE_250, prixParLongueur: { court: 90000, 'mi-long': 105000, long: 125000 } },
    'la création par tranches ; dès 90 000 F (il affichait 0 F)', 'janvier'),
  SV('sv-atl-i-min', { tarifLockParLongueur: TARIF_D_AVANT, prixParLongueur: undefined, auDelaDesLocks: undefined },
    { tarifLockParLongueur: TARIF_DE_BASE, auDelaDesLocks: AU_DELA_DE_250, prixParLongueur: { court: 170000, 'mi-long': 200000, long: 230000 } },
    'la création par tranches ; dès 170 000 F (il affichait 0 F)', 'janvier'),
  SV('sv-atl-i-mic', { tarifLockParLongueur: TARIF_D_AVANT_FIN, prixParLongueur: undefined, auDelaDesLocks: undefined },
    { tarifLockParLongueur: TARIF_DE_BASE, auDelaDesLocks: AU_DELA_DE_250, prixParLongueur: { court: 285000, 'mi-long': 335000, long: 385000 } },
    'la création par tranches ; dès 285 000 F (il affichait 0 F)', 'janvier'),
  SV('sv-atl-i-nan', { tarifLockParLongueur: TARIF_D_AVANT_FIN, prixParLongueur: { long: 600000, court: 525000, 'mi-long': 575000 }, auDelaDesLocks: undefined },
    { tarifLockParLongueur: TARIF_DE_BASE, auDelaDesLocks: AU_DELA_DE_250, prixParLongueur: { court: 455000, 'mi-long': 510000, long: 565000 } },
    'la création par tranches ; dès 455 000 F, au comptage', 'janvier'),
  SV('sv-atl-i-pic', { tarifLockParLongueur: TARIF_D_AVANT_FIN, prixParLongueur: { long: 825000, court: 700000, 'mi-long': 775000 }, auDelaDesLocks: undefined },
    { tarifLockParLongueur: TARIF_DE_BASE, auDelaDesLocks: AU_DELA_DE_250, prixParLongueur: { court: 625000, 'mi-long': 685000, long: 745000 } },
    'la création par tranches ; dès 625 000 F, au comptage', 'janvier'),

  /* GBÈJÍ™ · La Vie : La Retouche au calibre (la première, après une
     création, reste comprise). */
  SV('sv-retouches-post-reprise',
    { priceXof: 4000, priceFloors: { 'cal-mini': 7000, 'cal-nano': 12000, 'cal-pico': 15000, 'cal-jumbo': 3000, 'cal-micro': 10000, 'cal-galaxy': 20000, 'cal-medium': 5000 } },
    { priceXof: 5000, priceFloors: { 'cal-jumbo': 5000, 'cal-medium': 7000, 'cal-mini': 9000, 'cal-micro': 12000, 'cal-nano': 15000, 'cal-pico': 18000, 'cal-galaxy': 20000 } },
    'La Retouche au calibre, de 5 000 à 20 000 F', 'janvier'),

  /* YÈKPÈ™ · La Lumière : l'Éclat comme porte, une seule Couleur, la
     Transformation hors de la couleur végétale. */
  SV('sv-atl-iii-ecl-c', { name: 'YÈKPÈ™ Éclat · Le Raviveur de Couleur · Court', priceXof: 5000 },
    { name: 'YÈKPÈ™ Éclat · Le Raviveur de Couleur', priceXof: 8000 }, 'l’Éclat, la porte de la couleur, 8 000 F sans DÀNDÀN™ inclus', 'janvier'),
  SV('sv-atl-iii-cou-c', { prixParLongueur: { court: 15000, 'mi-long': 20000 } },
    { prixParLongueur: { court: 15000, 'mi-long': 20000, long: 25000 } }, 'les deux YÈKPÈ™ Couleur en une ligne, 15 / 20 / 25 000 F', 'janvier'),
  ARCHIVE('sv-atl-iii-cou-l', 'YÈKPÈ™ Couleur', 'fondue dans YÈKPÈ™ Couleur · La Révélation Végétale', 'janvier'),
  SV('sv-atl-iii-sub-c', { priceXof: 25000, prixParLongueur: { long: 35000, court: 25000, 'mi-long': 30000 } },
    { priceXof: 35000, prixParLongueur: { court: 35000, 'mi-long': 45000, long: 55000 } }, 'La Transformation, 35 / 45 / 55 000 F', 'janvier'),
  ARCHIVE('sv-plt-60-pc-c', 'Le Protocole Post-Couleur · Court', 'remplacé par YÈKPÈ™ · Cure de Lumière', 'janvier'),
  ARCHIVE('sv-plt-60-pc-m', 'Le Protocole Post-Couleur · Mi-Long', 'remplacé par YÈKPÈ™ · Cure de Lumière', 'janvier'),
  ARCHIVE('sv-plt-60-pc-l', 'Le Protocole Post-Couleur · Long ou haute densité', 'remplacé par YÈKPÈ™ · Cure de Lumière', 'janvier'),
  ARCHIVE('sv-forfait-sv-fft-iii-01', 'YÈKPÈ™ × 3 · Le Cycle de Transformation, 3 mois', 'remplacé par YÈKPÈ™ · Cure de Lumière', 'janvier'),

  /* FÍNFÍN™ · La Renaissance : une pente régulière, une cure recomposée. */
  SV('sv-atl-iv-gbp-c', { prixParLongueur: { long: 120000, court: 80000, 'mi-long': 90000 } },
    { prixParLongueur: { court: 80000, 'mi-long': 100000, long: 120000 } }, 'FÍNFÍN™ Profond, pente régulière : 80 / 100 / 120 000 F', 'janvier'),
  SV('sv-fft-iv-01', { name: 'Cure GBÌGBÌ™ Profond × 3 · La Reconstruction Suivie', priceXof: 270000, prixParLongueur: undefined },
    { name: 'FÍNFÍN™ · Cure Profonde de trois', priceXof: 245000, prixParLongueur: { court: 245000, 'mi-long': 310000, long: 370000 } },
    'la cure recomposée, la composition moins 10 % : 245 / 310 / 370 000 F', 'janvier'),
  ARCHIVE('sv-fft-iv-02', 'FÍNFÍN™ × GBÈJÍ™ · La Renaissance + 6 Mois d’Entretien', 'remplacé par FÍNFÍN™ puis le Carnet de Six', 'janvier'),

  /* Les forfaits et abonnements d'avant : les formules en lunes les remplacent.
     `sv-forfait-gbeji-fidelite` n'y est PLUS : c'est le nouveau Fidélité (7 novembre 2026), il reste en vente. */
  ARCHIVE('sv-forfait-sv-fft-ii-01', 'Abonnement : GBÈJÍ™ Trimestriel · Le Cycle de Vie, 3 mois', 'remplacé par les Carnets en lunes', 'janvier'),
  ARCHIVE('sv-forfait-sv-fft-ii-02', 'Abonnement : GBÈJÍ™ Annuel · Le Cycle de Vie, 12 mois', 'doublait le Carnet de l’Année', 'janvier'),
  ARCHIVE('sv-forfait-sv-fft-i-01', 'Forfait VÈKPÈ™ Initiation · La Naissance + Trousse MND™', 'remplacé par VÈKPÈ™ · Les Premières Lunes', 'janvier'),
  ARCHIVE('sv-fft-i-02', 'Forfait VÈKPÈ™ × GBÈJÍ™ · La Naissance + Les 3 Premiers Entretiens', 'remplacé par VÈKPÈ™ · Les Premières Lunes', 'janvier'),

  /* MND Kids : la marche à 150 locks, la naissance recomposée. */
  SV('sv-kids-sinsin', { paliersDeLocks: [{ auDela: 250, prixXof: 20000 }] }, { paliersDeLocks: [{ auDela: 150, prixXof: 20000 }] },
    'SÍNSIN™ Kids : 20 000 F au-delà de 150 locks (et non 250)', 'janvier'),
  SV('sv-kids-rituel', { paliersDeLocks: [{ auDela: 250, prixXof: 30000 }] }, { paliersDeLocks: [{ auDela: 150, prixXof: 30000 }] },
    'la marche du Rituel suit celle du SÍNSIN™ Kids, à 150 locks', 'janvier'),
  SV('sv-kids-naissance', { priceXof: 150000, forfaitRemisePct: undefined }, { priceXof: 0, forfaitRemisePct: 10 },
    'Les Premières Venues : la composition moins 10 %, au calibre de l’enfant', 'janvier'),
];

/* ── Les descriptions : Kòfí™ n'existe pas encore, les noms fon sont
   masculins, ÀLÀLÀ™ passe à deux séances. ──────────────────────────── */
export const PHRASES: readonly Phrase[] = [
  { id: 'sv-atl-i-nan', temps: 'maintenant', avant: '1 SÍNSIN™ Nano Essentielle offert', apres: '1 SÍNSIN™ Essentiel offert', pourquoi: 'les noms fon sont masculins' },
  { id: 'sv-atl-i-nan', temps: 'maintenant', avant: ', huile Kòfí™ 100 ml.', apres: '.', pourquoi: 'Kòfí™ retirée tant que le produit n’existe pas' },
  { id: 'sv-atl-i-pic', temps: 'maintenant', avant: '1 SÍNSIN™ Essentielle offerte', apres: '1 SÍNSIN™ Essentiel offert', pourquoi: 'les noms fon sont masculins' },
  { id: 'sv-atl-i-pic', temps: 'maintenant', avant: ', huile Kòfí™ 100 ml.', apres: '.', pourquoi: 'Kòfí™ retirée tant que le produit n’existe pas' },
  { id: 'sv-atl-i-min', temps: 'maintenant', avant: '1 SÍNSIN™ Essentielle offert', apres: '1 SÍNSIN™ Essentiel offert', pourquoi: 'les noms fon sont masculins' },
  { id: 'sv-atl-iii-lum-c', temps: 'maintenant', avant: 'finition huile Kòfí™ MND', apres: 'finition à l’huile', pourquoi: 'Kòfí™ retirée tant que le produit n’existe pas' },
  { id: 'sv-atl-iv-ala-c', temps: 'maintenant', avant: 'Engagement 3 séances minimum.', apres: 'En deux séances.', pourquoi: 'décision du 10 octobre' },
  { id: 'sv-atl-iv-ala-c', temps: 'maintenant', avant: 'Inclus : 3 GBÌGBÌ™ + 3 DÀNDÀN™ répartis', apres: 'Inclus : un GBÌGBÌ™ et un DÀNDÀN™ à chaque séance', pourquoi: 'décision du 10 octobre' },
  { id: 'sv-atl-iv-ala-c', temps: 'maintenant', avant: 'coiffure signature de sortie à la séance 3', apres: 'coiffure signature de sortie à la séance 2', pourquoi: 'décision du 10 octobre' },
  /* LE SOCLE DE LA CRÉATION (lot 4) : la préparation, le DÀNDÀN™ post pose, la sortie, La Retouche posée d'office. Les extras des calibres fins restent. */
  { id: 'sv-atl-i-jum', temps: 'maintenant', avant: 'Inclus : shampoing de préparation, Prélude si nécessaire, Retouches Post Création à 4 semaines.', apres: 'Inclus : la préparation (Prélude si nécessaire), le DÀNDÀN™ post pose, la sortie, et La Retouche à 4 semaines, posée d’office.', pourquoi: 'le socle de la création, le même à tous les calibres (correction 3) ; La Retouche posée d’office' },
  { id: 'sv-atl-i-med', temps: 'maintenant', avant: 'Inclus : shampoing de préparation, DÀNDÀN™ post pose, styling signature de sortie.', apres: 'Inclus : la préparation, le DÀNDÀN™ post pose, la sortie signature, et La Retouche à 4 semaines, posée d’office.', pourquoi: 'le socle de la création, le même à tous les calibres (correction 3) ; La Retouche posée d’office' },
  { id: 'sv-atl-i-min', temps: 'maintenant', avant: 'Inclus : DÀNDÀN™ post pose, 1 SÍNSIN™ Essentiel offert à 6 semaines, styling signature de sortie.', apres: 'Inclus : la préparation, le DÀNDÀN™ post pose, 1 SÍNSIN™ Essentiel offert à 6 semaines, la sortie signature, et La Retouche à 4 semaines, posée d’office.', pourquoi: 'le socle de la création, le même à tous les calibres (correction 3) ; La Retouche posée d’office' },
  { id: 'sv-atl-i-mic', temps: 'maintenant', avant: 'Inclus : DÀNDÀN™ + GBÌGBÌ™ post pose, 1 Retouches Post Création à 4 semaines, coiffure signature de sortie.', apres: 'Inclus : la préparation, DÀNDÀN™ + GBÌGBÌ™ post pose, la sortie signature, et La Retouche à 4 semaines, posée d’office.', pourquoi: 'le socle de la création, le même à tous les calibres (correction 3) ; La Retouche posée d’office' },
  { id: 'sv-atl-i-nan', temps: 'maintenant', avant: 'Inclus : DÀNDÀN™ + GBÌGBÌ™ post pose, 1 SÍNSIN™ Essentiel offert à 6 semaines, coiffure signature de sortie.', apres: 'Inclus : la préparation, DÀNDÀN™ + GBÌGBÌ™ post pose, 1 SÍNSIN™ Essentiel offert à 6 semaines, la sortie signature, et La Retouche à 4 semaines, posée d’office.', pourquoi: 'le socle de la création, le même à tous les calibres (correction 3) ; La Retouche posée d’office' },
  { id: 'sv-atl-i-pic', temps: 'maintenant', avant: 'Inclus : DÀNDÀN™ + GBÌGBÌ™ post pose, 1 SÍNSIN™ Essentiel offert à 6 semaines, coiffure signature de sortie.', apres: 'Inclus : la préparation, DÀNDÀN™ + GBÌGBÌ™ post pose, 1 SÍNSIN™ Essentiel offert à 6 semaines, la sortie signature, et La Retouche à 4 semaines, posée d’office.', pourquoi: 'le socle de la création, le même à tous les calibres (correction 3) ; La Retouche posée d’office' },
  /* ── Janvier 2027 ── */
  { id: 'sv-atl-i-min', temps: 'janvier', avant: 'le DÀNDÀN™ post pose, 1 SÍNSIN™ Essentiel offert à 6 semaines, la sortie signature', apres: 'le DÀNDÀN™ post pose, la sortie signature', pourquoi: 'le SÍNSIN™ à 6 semaines reste à Nano, Pico et Galaxy (maquette validée)' },
  { id: 'sv-atl-iii-ecl-c', temps: 'janvier', avant: 'Inclus : DÀNDÀN™ post couleur et styling de sortie.', apres: 'Inclus : la sortie soignée. Le DÀNDÀN™ se propose à côté.', pourquoi: 'l’Éclat sans DÀNDÀN™ inclus' },
  { id: 'sv-kids-sinsin', temps: 'janvier', avant: '20 000 F au-delà de 250 locks.', apres: '20 000 F au-delà de 150 locks.', pourquoi: 'la marche à 150 locks' },
  { id: 'sv-kids-rituel', temps: 'janvier', avant: 'Au-delà de 250 locks', apres: 'Au-delà de 150 locks', pourquoi: 'la marche à 150 locks' },
  { id: 'sv-kids-naissance', temps: 'janvier', avant: 'La pose, puis les trois venues qui la tiennent : deux retouches post création à 2 et à 4 semaines, et une reprise essentielle à 8 semaines.', apres: 'La création, puis les trois venues qui la tiennent : La Retouche à 2 et à 4 semaines, et un SÍNSIN™ Kids à 8 semaines. La composition moins 10 %, au calibre de l’enfant.', pourquoi: 'la naissance recomposée' },
  { id: 'sv-fft-iv-01', temps: 'janvier', avant: '3 séances GBÌGBÌ™ Profond espacées de 3 semaines', apres: '3 séances FÍNFÍN™ Profond espacées de 3 semaines', pourquoi: 'GBÌGBÌ™ ne nomme plus que le renfort' },
  { id: 'sv-fft-iv-01', temps: 'janvier', avant: '1 Retouches Post Restauration', apres: '1 FÍNFÍN™ · La Retouche', pourquoi: 'la retouche de restauration a son nom' },
];

/* ── Ce qui naît. Masqué du site et de Ma Couronne jusqu'en janvier :
   le pilote se fait au comptoir (question 12). ─────────────────────── */
const PRESTATION = (f: Fiche): Fiche => ({
  palier: 'Élévation', palierPose: true, hidePrice: false, priceMode: 'fixe', sessions: 1, master: '', ...f,
});

export const NAISSANCES: readonly Naissance[] = [
  { quoi: 'categorie', temps: 'maintenant', pourquoi: 'la venue nommée a sa famille, en tête de GBÈJÍ™', fiche: {
    id: 'cat-venue', fon: 'La venue', label: 'GBÈJÍ™ Essentiel, Signature, Le Moment', order: 1, maison: 'atelier', parentId: 'atl-ii-gbeji', enabled: true, code: 'ATL·II·VEN',
  } },
  { quoi: 'categorie', temps: 'maintenant', pourquoi: 'la décoloration sort de YÈKPÈ™ (question 9)', fiche: {
    id: 'cat-transformation', fon: 'La Transformation', label: 'décoloration et oxydation, hors de la couleur végétale', order: 6, maison: 'atelier', enabled: true, code: 'TRF',
  } },
  { quoi: 'service', temps: 'maintenant', pourquoi: 'la venue de tous les jours porte enfin un nom (question 3)', fiche: PRESTATION({
    id: 'sv-venue-gbeji-ess', categoryId: 'cat-venue', name: 'GBÈJÍ™ Essentiel · la venue d’entretien', code: 'ATL·II·VEN·E', order: 1,
    priceXof: 0, forfaitRemisePct: 0, durationMin: 150, durationMaxMin: 280,
    includes: [{ serviceId: 'sv-plt-05-ess-c' }, { serviceId: 'sv-atl-ii-e' }, { serviceId: 'sv-plt-50-sty-e', offert: true }],
    description: 'La venue toutes les six semaines, au prix de la carte : KLƆKLƆ™ Essentiel et SÍNSIN™ Essentiel, la sortie soignée comprise.',
  }) },
  { quoi: 'service', temps: 'maintenant', pourquoi: 'la combinaison la plus vendue, en une ligne (question 3)', fiche: PRESTATION({
    id: 'sv-venue-gbeji-sig', categoryId: 'cat-venue', name: 'GBÈJÍ™ Signature · la venue d’entretien', code: 'ATL·II·VEN·S', order: 2,
    priceXof: 0, forfaitRemisePct: 0, durationMin: 180, durationMaxMin: 310,
    includes: [{ serviceId: 'sv-plt-05-ess-c' }, { serviceId: 'sv-atl-ii-l' }, { serviceId: 'sv-plt-50-sty-e', offert: true }],
    description: 'KLƆKLƆ™ Essentiel et SÍNSIN™ Signature, la sortie soignée comprise. La reprise longue durée, au prix de la carte.',
  }) },
  { quoi: 'service', temps: 'maintenant', pourquoi: 'le soin et le temps (question 3)', fiche: PRESTATION({
    id: 'sv-le-moment', categoryId: 'cat-venue', name: 'Le Moment Signature', code: 'ATL·II·VEN·M', order: 3,
    priceXof: 0, forfaitRemisePct: 0, durationMin: 300, durationMaxMin: 420,
    includes: [
      { serviceId: 'sv-plt-05-sig-c' }, { serviceId: 'sv-atl-ii-l' }, { serviceId: 'sv-plt-10-m' },
      { serviceId: 'sv-plt-30-c', offert: true }, { serviceId: 'sv-plt-50-sty-s', offert: true },
    ],
    description: 'KLƆKLƆ™ Signature, SÍNSIN™ Signature et DÀNDÀN™, sans horloge, sur un créneau dédié. Le VÍVÍVÓ™ et la sortie Signature sont offerts.',
  }) },
  { quoi: 'service', temps: 'maintenant', pourquoi: 'la lecture qui déclenche une recommandation de soin', fiche: PRESTATION({
    id: 'sv-koko-bilan', categoryId: 'koko', name: 'KÒKÒ™ Bilan · la lecture de votre couronne', code: 'KOKO·BIL', order: 3,
    palier: 'Fondation', priceXof: 10000, durationMin: 30,
    description: 'Mèche témoin, longueur, cuir chevelu : la Maison lit votre couronne et vous dit le soin dont elle a besoin.',
  }) },
  { quoi: 'service', temps: 'maintenant', pourquoi: 'la marche entre le renfort et la restauration', fiche: PRESTATION({
    id: 'sv-gbigbi-cure-trois', categoryId: 'cat-soins', name: 'GBÌGBÌ™ · Cure de trois', code: 'PLT·40·CUR', order: 26,
    palier: 'Fondation', priceXof: 0, forfaitRemisePct: 50 / 3, durationMin: 80,
    includes: [{ serviceId: 'sv-plt-40-m' }, { serviceId: 'sv-plt-40-m', afterWeeks: 3 }, { serviceId: 'sv-plt-40-m', afterWeeks: 6 }],
    description: 'Trois renforts GBÌGBÌ™ en six semaines, posés au carnet.',
  }) },

  /* ── Janvier 2027 : visibles dès leur naissance ── */
  { quoi: 'service', temps: 'janvier', pourquoi: 'la couleur et ses soins en une cure, au lieu de trois protocoles aux liens morts', fiche: PRESTATION({
    id: 'sv-yekpe-cure-lumiere', categoryId: 'atl-iii-yekpe', name: 'YÈKPÈ™ · Cure de Lumière', code: 'ATL·III·CUR', order: 20,
    priceXof: 0, forfaitRemisePct: 15, durationMin: 150,
    includes: [
      { serviceId: 'sv-atl-iii-cou-c' }, { serviceId: 'sv-plt-40-m', afterWeeks: 2 }, { serviceId: 'sv-plt-10-m', afterWeeks: 4 },
      { serviceId: 'sv-plt-20-c', afterWeeks: 6 }, { serviceId: 'sv-atl-iii-ecl-c', afterWeeks: 8 },
    ],
    description: 'La Couleur, puis ses soins posés au carnet : le Renfort à deux semaines, le DÀNDÀN™ à un mois, le WÈWÈ™ à six semaines, l’Éclat à huit semaines. La composition moins 15 %.',
  }) },
  { quoi: 'service', temps: 'janvier', pourquoi: 'la passerelle du cheveu naturel vers les locks (question 10)', fiche: PRESTATION({
    id: 'sv-stu-transition', categoryId: 'stu-b', name: 'RÉVÉLER · Le Programme Transition', code: 'STU·B·TRA', order: 3,
    priceXof: 16000, prixParLongueur: { court: 16000, 'mi-long': 22000, long: 30000 }, sessions: 2, durationMin: 60,
    description: 'La passerelle du cheveu naturel vers les locks : deux Éveils, posés au fil de la transition. Le second est déduit de la création qui suit.',
  }) },
];

/** Les nouveautés masquées du site et de Ma Couronne jusqu'en janvier. */
export const MASQUEES_JUSQUEN_JANVIER: readonly string[] = NAISSANCES
  .filter((n) => n.quoi === 'service' && n.temps === 'maintenant').map((n) => n.fiche.id);
/** Ce que janvier montre en plus : la Cure VÍVÍVÓ™, décidée visible. */
export const DEMASQUEES_EN_JANVIER: readonly string[] = ['sv-plt-30-cur'];

/* ══ LE JUGE ══════════════════════════════════════════════════════════ */

/** Deux valeurs égales, quel que soit l'ordre des clés d'un objet : le jsonb
    rend les champs dans un autre ordre (leçon du 2 octobre, `memeContenu`). */
export function egaux(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    return a === undefined && b === undefined;
  }
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const bb = b as unknown[];
    return a.length === bb.length && a.every((x, i) => egaux(x, bb[i]));
  }
  const ka = Object.keys(a as Champs).filter((k) => (a as Champs)[k] !== undefined);
  const kb = Object.keys(b as Champs).filter((k) => (b as Champs)[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => egaux((a as Champs)[k], (b as Champs)[k]));
}

const porte = (f: Champs, si: Champs): boolean => Object.keys(si).every((k) => egaux(f[k], si[k]));
const deja = (f: Champs, pose: Champs): boolean => Object.keys(pose).every((k) => egaux(f[k], pose[k]));
const posee = (f: Fiche, pose: Champs, jour: string): Fiche => {
  const g: Champs = { ...f };
  for (const [k, v] of Object.entries(pose)) {
    if (v === undefined) delete g[k]; else g[k] = v;
  }
  if (pose.archived === true && !g.archivedLe) g.archivedLe = jour;
  return g as Fiche;
};

const dansLeTemps = (t: Temps, phase: Temps): boolean => t === 'maintenant' || phase === 'janvier';

export type Bilan = { services: Fiche[]; categories: Fiche[]; faits: string[] };

/** APPLIQUE LA GRILLE d'une phase sur le catalogue vivant. Rend le catalogue
    neuf et ce qui a été fait, ou `null` s'il n'y a rien à faire. */
export function appliqueLaGrille(
  catalogue: { services: readonly Fiche[]; categories: readonly Fiche[] },
  phase: Temps,
  jour: string,
): Bilan | null {
  const services = catalogue.services.map((s) => ({ ...s }));
  const categories = catalogue.categories.map((c) => ({ ...c }));
  const faits: string[] = [];
  const liste = (q: 'service' | 'categorie') => (q === 'service' ? services : categories);

  for (const n of NAISSANCES) {
    if (!dansLeTemps(n.temps, phase)) continue;
    const l = liste(n.quoi);
    if (l.some((x) => x.id === n.fiche.id)) continue;
    l.push({ ...n.fiche });
    faits.push(`naît ${n.fiche.id}`);
  }
  for (const r of RETOUCHES) {
    if (!dansLeTemps(r.temps, phase)) continue;
    const l = liste(r.quoi);
    const i = l.findIndex((x) => x.id === r.id);
    if (i < 0 || deja(l[i], r.pose) || !porte(l[i], r.si)) continue;
    l[i] = posee(l[i], r.pose, jour);
    faits.push(`${r.id} : ${r.pourquoi}`);
  }
  for (const p of PHRASES) {
    if (!dansLeTemps(p.temps, phase)) continue;
    const i = services.findIndex((x) => x.id === p.id);
    if (i < 0) continue;
    const d = services[i].description;
    if (typeof d !== 'string' || !d.includes(p.avant)) continue;
    services[i] = { ...services[i], description: d.replace(p.avant, p.apres) };
    faits.push(`${p.id} : ${p.pourquoi}`);
  }
  return faits.length ? { services, categories, faits } : null;
}

/* ══ LA BASCULE ANNULÉE : DÉFAIRE CE QU'UN VIEUX POSTE POSERAIT ════════════
   Un téléphone resté sur une version d'avant le 30 décembre 2026 garde le
   lanceur de janvier dans sa copie, et tout compte de l'équipe écrit le
   catalogue. S'il le joue, le premier poste à jour le défait.

   IL FAUT UNE PREUVE, jamais une ressemblance : un prix de janvier peut avoir
   été posé à la main. Deux traces qu'aucun écran ne sait écrire : une des deux
   fiches nées de la bascule, encore vivante ; ou une création « par tranches »
   (`auDelaDesLocks`, que le Catalogue lit sans jamais l'écrire). Sans preuve,
   rien ne bouge. Avec elle, chaque ligne qui porte exactement ce que janvier
   posait reprend exactement ce qu'elle portait. */
const NEES_EN_JANVIER: readonly string[] = NAISSANCES.filter((n) => n.quoi === 'service' && n.temps === 'janvier').map((n) => n.fiche.id);

export const carteDeJanvierPosee = (services: readonly Fiche[]): boolean =>
  services.some((s) => (NEES_EN_JANVIER.includes(s.id) && s.archived !== true) || egaux(s.auDelaDesLocks, AU_DELA_DE_250));

/** DÉFAIT la carte de janvier. `null` : elle n'est pas posée, rien à faire.
    Les deux fiches nées de la bascule s'archivent, elles ne s'effacent pas. */
export function defaitLaCarteDeJanvier(services: readonly Fiche[], jour: string): { services: Fiche[]; faits: string[] } | null {
  if (!carteDeJanvierPosee(services)) return null;
  const faits: string[] = [];
  const rendus = services.map((s) => {
    let f: Fiche = { ...s };
    if (NEES_EN_JANVIER.includes(f.id) && f.archived !== true) {
      faits.push(`archive ${f.id}`);
      return { ...f, archived: true, archivedLe: jour };
    }
    for (const r of RETOUCHES) {
      if (r.temps !== 'janvier' || r.id !== f.id || !deja(f, r.pose)) continue;
      f = posee(f, r.si, jour);
      if (r.pose.archived === true) delete f.archivedLe;
      faits.push(`défait ${r.id}`);
    }
    for (const p of PHRASES) {
      if (p.temps !== 'janvier' || p.id !== f.id || typeof f.description !== 'string') continue;
      if (!f.description.includes(p.apres) || f.description.includes(p.avant)) continue;
      f = { ...f, description: f.description.replace(p.apres, p.avant) };
      faits.push(`texte rendu ${p.id}`);
    }
    return f;
  });
  return faits.length ? { services: rendus, faits } : null;
}

/** LES MASQUES RENDUS : ce que la bascule montrait se cache de nouveau, du
    site et de Ma Couronne. `null` si rien ne manque. */
export function remasqueLaGrille<C extends { hiddenServices?: string[]; siteMasques?: { services?: string[]; categories?: string[] } }>(cfg: C): C | null {
  const ids = [...MASQUEES_JUSQUEN_JANVIER, ...DEMASQUEES_EN_JANVIER];
  const caches = cfg.hiddenServices ?? [];
  const site = cfg.siteMasques?.services ?? [];
  const nCaches = [...caches, ...ids.filter((i) => !caches.includes(i))];
  const nSite = [...site, ...ids.filter((i) => !site.includes(i))];
  if (nCaches.length === caches.length && nSite.length === site.length) return null;
  return { ...cfg, hiddenServices: nCaches, siteMasques: { ...(cfg.siteMasques ?? {}), services: nSite } };
}

/** LES MASQUES DE LA PHASE. Maintenant : les nouveautés sont cachées du site
    et de Ma Couronne (le pilote est au comptoir). En janvier : on les montre.
    Rend la configuration neuve, ou `null` si rien ne change. */
export function masquesDeLaGrille<C extends { hiddenServices?: string[]; siteMasques?: { services?: string[]; categories?: string[] } }>(
  cfg: C, phase: Temps,
): C | null {
  const ids = MASQUEES_JUSQUEN_JANVIER;
  const montrees = [...ids, ...DEMASQUEES_EN_JANVIER];
  const caches = cfg.hiddenServices ?? [];
  const site = cfg.siteMasques?.services ?? [];
  const nCaches = phase === 'maintenant' ? [...caches, ...ids.filter((i) => !caches.includes(i))] : caches.filter((i) => !montrees.includes(i));
  const nSite = phase === 'maintenant' ? [...site, ...ids.filter((i) => !site.includes(i))] : site.filter((i) => !montrees.includes(i));
  if (egaux(nCaches, caches) && egaux(nSite, site)) return null;
  return { ...cfg, hiddenServices: nCaches, siteMasques: { ...(cfg.siteMasques ?? {}), services: nSite } };
}
