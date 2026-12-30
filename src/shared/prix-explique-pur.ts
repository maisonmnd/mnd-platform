/* ══ LE PRIX EXPLIQUÉ — 25 décembre 2026 ═══════════════════════════════════
   (mission « Opale, pilotage autonome des encaissements », phase D : le moteur
   tarifaire déterministe et explicable).

   LE PRIX NE CHANGE PAS : `personalPriceXof` reste le seul moteur, et ce
   module ne rend jamais un autre franc que lui. Il dit D'OÙ vient ce franc,
   par QUELLE règle, jusqu'à QUAND elle vaut, et ce qui le rend SÛR ou non :

     · origine     — l'étage du moteur qui a commandé (prix ferme de sa fiche,
                     prix tenu de la bascule, forfait, comptage, calibre, grille
                     par longueur, prix catalogue…) ;
     · regle       — la règle en mots, celle que le Catalogue affiche déjà
                     (`regimeTarifaire`), ou l'accord de la fiche ;
     · validite    — jusqu'où ce prix vaut (un prix tenu a sa date ; un prix
                     ferme vaut tant que la fiche le porte ; un prix du
                     catalogue vaut le catalogue courant) ;
     · etapes      — la justification, une ligne par étape, dans l'ordre du
                     moteur, pour qu'une relecture refasse le calcul ;
     · conflits    — ce qui aurait pu donner un autre prix (deux sources qui
                     se contredisent, un prix tenu que son prix ferme écrase,
                     une remise de ligne sur un geste sans remise…) ;
     · recommandation — UNE au plus, l'inconnue à lever pour que le prix soit
                     sûr (compter les locks, poser la longueur, convenir le
                     montant), jamais plusieurs ;
     · sur         — le prix est-il exactement connu pour cette tête ? C'est
                     `prixFerme`, le juge que la Caisse et la fenêtre utilisent
                     déjà. Le bureau d'Opale n'émet qu'un prix SÛR (O03) ; un
                     prix douteux va à l'arbitrage (O05).

   TOUT EST PUR : aucun store, aucune date lue en cachette (le jour se passe).
   Les mots sont français, sans émoji, et ne portent jamais un nom de cliente. */
import {
  bandForService, coefJustePrix, forfaitPriceXof, isFixedPrice, isPersonalized, locksAuTarif, perLockPriceXof,
  personalPriceXof, prixDeBase, prixFerme, prixFixeDe, prixSelonLesLocks, regimeTarifaire, scalesWithModel,
  servesBand, tarifModeOf, type ModelBand, type PersonalPricing,
} from './pricing';
import { priceModeOf, type CatalogCategory, type LongueurId, type Service } from './catalog';
import { prixTenusActifs, type PrixTenus } from './bascule-de-janvier-pur';

export type OrigineDuPrix =
  | 'prix-ferme' // convenu sur sa fiche (`Client.prixFixes`)
  | 'prix-tenu' // la bascule de janvier 2027 : son prix d'avant, jusqu'au 31 mars
  | 'forfait' // la composition du forfait, moins sa remise
  | 'catalogue-ferme' // une prestation à prix ferme du catalogue (hors Juste Prix)
  | 'hors-calibre' // la prestation ne sert pas son calibre : prix catalogue, sans personnalisation
  | 'calibre' // le plancher de sa tranche EST le prix
  | 'comptage-longueur' // locks × le tarif de sa longueur, plancher = prix de la longueur
  | 'comptage' // locks × tarif
  | 'longueur' // la grille par longueur, un prix saisi
  | 'modele' // prix de base × coefficient du calibre
  | 'catalogue'; // le prix catalogue, tel quel (× Juste Prix s'il y en a un)

export type ExplicationDuPrix = {
  /** Le franc du moteur, à l'identique de `personalPriceXof`. */
  xof: number;
  origine: OrigineDuPrix;
  /** La règle en mots. */
  regle: string;
  /** Jusqu'où ce prix vaut. `jusquau` AAAA-MM-JJ quand une date le borne. */
  validite: { jusquau?: string; mots: string };
  /** La justification, une ligne par étape, dans l'ordre du moteur. */
  etapes: string[];
  /** Ce qui aurait pu donner un autre prix. Vide : aucune contradiction. */
  conflits: string[];
  /** L'inconnue à lever, une au plus. */
  recommandation?: string;
  /** Le prix est-il exactement connu pour cette tête ? (`prixFerme`) */
  sur: boolean;
  /** Le Juste Prix effectivement appliqué (1 = aucun). */
  justePrix: number;
};

export type ContexteDuPrixExplique = {
  catalogue?: readonly Service[];
  produits?: readonly { id: string; priceXof: number }[];
  /** Ses prix fermes et ses prix tenus, SÉPARÉS : `PersonalPricing.prixFixes`
      les a déjà fondus et ne sait plus lequel a parlé. */
  prixFixes?: Record<string, number>;
  prixTenus?: PrixTenus;
  /** Le jour du prix (AAAA-MM-JJ) : un prix tenu se lit à sa date. */
  jour?: string;
  cats?: readonly Pick<CatalogCategory, 'id' | 'parentId' | 'maison'>[];
};

const F = (n: number): string => `${Math.round(n).toLocaleString('fr-FR')} F`;
const nomDuCalibre = (b: ModelBand | undefined): string => b?.name ?? b?.id ?? 'calibre inconnu';
const motDeLaLongueur = (l: LongueurId | undefined): string => (l === 'court' ? 'court' : l === 'long' ? 'long' : l === 'mi-long' ? 'mi-long' : 'longueur inconnue');

/** Ce qui FAIT le prix de cette prestation pour cette tête, dit et justifié. */
export function prixExplique(sv: Service, p: PersonalPricing, ctx: ContexteDuPrixExplique = {}): ExplicationDuPrix {
  const xof = personalPriceXof(sv, p, ctx.catalogue, ctx.produits);
  const sur = prixFerme(sv, p);
  const etapes: string[] = [];
  const conflits: string[] = [];
  const regime = regimeTarifaire(sv, ctx.cats ?? p.cats);
  const justePrix = coefJustePrix(sv, p);
  const fini = (origine: OrigineDuPrix, regle: string, validite: ExplicationDuPrix['validite'], recommandation?: string): ExplicationDuPrix => {
    if (justePrix !== 1 && origine !== 'prix-ferme' && origine !== 'prix-tenu' && origine !== 'forfait' && origine !== 'catalogue-ferme' && origine !== 'hors-calibre') {
      etapes.push(`Juste Prix de la cliente × ${justePrix.toLocaleString('fr-FR')}.`);
    }
    etapes.push(`Prix retenu : ${F(xof)}.`);
    /* UN PRIX QUI POSE ENCORE UNE QUESTION N'EST PAS SÛR : le juge `prixFerme`
       dit « connu », la recommandation dit « à condition de ». Les deux
       doivent tenir pour qu'Opale émette sans arbitrage (O03, O05). */
    return { xof, origine, regle, validite, etapes, conflits, ...(recommandation ? { recommandation } : {}), sur: sur && recommandation === undefined, justePrix };
  };

  /* ① SON PRIX FERME, ou son prix tenu — le moteur les lit fondus dans
     `p.prixFixes` ; ici, on dit lequel a parlé. */
  const ferme = prixFixeDe(sv, p);
  if (ferme !== undefined) {
    const deLaFiche = ctx.prixFixes?.[sv.id];
    const tenus = prixTenusActifs(ctx.prixTenus, ctx.jour ?? '9999-12-31');
    const tenu = tenus?.[sv.id];
    const parLaFiche = typeof deLaFiche === 'number' && deLaFiche > 0 && Math.round(deLaFiche) === ferme;
    const parLaBascule = !parLaFiche && typeof tenu === 'number' && tenu > 0 && Math.round(tenu) === ferme;
    if (parLaFiche && typeof tenu === 'number' && tenu > 0 && Math.round(tenu) !== ferme) {
      conflits.push(`Un prix tenu de ${F(tenu)} existe aussi ; son prix ferme ${F(ferme)} l’emporte.`);
    }
    const catalogue = prixDeBase(sv, p);
    if (catalogue > 0 && catalogue !== ferme) etapes.push(`Prix catalogue pour sa tête : ${F(catalogue)}, écarté.`);
    if (parLaBascule) {
      etapes.push(`Prix tenu depuis la bascule de janvier 2027 : ${F(ferme)}, jusqu’au ${ctx.prixTenus!.jusquau}.`);
      return fini('prix-tenu', 'prix d’avant la bascule, tenu trois mois', { jusquau: ctx.prixTenus!.jusquau, mots: `jusqu’au ${ctx.prixTenus!.jusquau}` });
    }
    etapes.push(`Prix convenu sur sa fiche : ${F(ferme)}, avant tout calcul.`);
    if (!parLaFiche && !parLaBascule) conflits.push('Le prix ferme lu ne figure ni sur sa fiche ni dans ses prix tenus : contexte incomplet.');
    return fini('prix-ferme', 'prix convenu sur sa fiche, hors Juste Prix', { mots: 'tant que sa fiche le porte' });
  }

  /* ② LE FORFAIT : la composition au prix de la cliente, moins sa remise. */
  if (ctx.catalogue) {
    const forfait = forfaitPriceXof(sv, p, ctx.catalogue, ctx.produits);
    if (forfait !== undefined) {
      const lignes = (sv.includes ?? []).filter((i) => !i.offert).length;
      etapes.push(`Composition du forfait : ${lignes} ligne${lignes > 1 ? 's' : ''} au prix de sa tête.`);
      for (const pct of [...new Set((sv.includes ?? []).filter((i) => !i.offert && i.remisePct).map((i) => i.remisePct))]) {
        const n = (sv.includes ?? []).filter((i) => !i.offert && i.remisePct === pct).length;
        etapes.push(`Remise de ligne : −${pct} % sur ${n} ligne${n > 1 ? 's' : ''}, montée au 500 F supérieur.`);
      }
      if (sv.forfaitRemisePct) etapes.push(`Remise du forfait : −${sv.forfaitRemisePct} %, montée au 500 F supérieur.`);
      if (sv.priceXof > 0 && sv.priceXof !== xof) conflits.push(`La fiche du forfait annonce ${F(sv.priceXof)} ; sa composition donne ${F(xof)}, qui commande.`);
      return fini('forfait', regime.mots, { mots: 'le catalogue courant et les prix de sa tête' });
    }
  }

  /* ③ UN PRIX FERME DU CATALOGUE : rien ne le module. */
  if (isFixedPrice(sv)) {
    etapes.push(`Prix ferme du catalogue : ${F(sv.priceXof)}.`);
    return fini('catalogue-ferme', 'prix ferme du catalogue, hors Juste Prix', { mots: 'le catalogue courant' });
  }

  /* ④ HORS DE SON CALIBRE : le prix catalogue, sans personnalisation. */
  const bande = bandForService(sv, p);
  if (!servesBand(sv, bande)) {
    etapes.push(bande ? `La prestation ne sert pas le calibre ${nomDuCalibre(bande)} : prix catalogue.` : 'Calibre inconnu, la prestation est réservée à des calibres : prix catalogue.');
    return fini('hors-calibre', 'hors de son calibre, prix catalogue sans personnalisation', { mots: 'le catalogue courant' },
      bande ? undefined : 'Compter ses locks pour connaître son calibre.');
  }

  /* ⑤ LE PRIX PAR CALIBRE : le plancher de la tranche EST le prix. */
  if (tarifModeOf(sv) === 'calibre' && bande && sv.priceFloors?.[bande.id] !== undefined) {
    etapes.push(`Calibre ${nomDuCalibre(bande)}${p.lockCount ? ` (${p.lockCount} locks` : ' ('}${p.margeCalibre ? ', marge de calibre accordée' : ''}) : prix de la tranche ${F(sv.priceFloors[bande.id])}.`);
    if (sv.ratePerLock) conflits.push(`Un tarif au lock de ${F(sv.ratePerLock)} est inscrit mais ne commande pas : le Catalogue a choisi le calibre.`);
    return fini('calibre', regime.mots, { mots: 'le catalogue courant' });
  }

  /* ⑥ LE COMPTAGE : au tarif de sa longueur, ou au tarif unique. */
  const tarifLong = p.longueur ? sv.tarifLockParLongueur?.[p.longueur] : undefined;
  const plancherLong = p.longueur ? sv.prixParLongueur?.[p.longueur] : undefined;
  if (tarifLong !== undefined) {
    if (p.lockCount && p.lockCount > 0) {
      const brut = locksAuTarif({ auDelaDesLocks: sv.auDelaDesLocks }, p.lockCount, p.longueur as LongueurId, tarifLong);
      etapes.push(sv.auDelaDesLocks && p.lockCount > sv.auDelaDesLocks.seuil
        ? `${sv.auDelaDesLocks.seuil} premiers locks × ${F(tarifLong)}, puis ${p.lockCount - sv.auDelaDesLocks.seuil} × ${F(sv.auDelaDesLocks.tarifParLongueur[p.longueur as LongueurId] ?? tarifLong)} (${motDeLaLongueur(p.longueur)}) = ${F(brut)}.`
        : `${p.lockCount} locks × ${F(tarifLong)} (${motDeLaLongueur(p.longueur)}) = ${F(brut)}.`);
      if (sv.arrondi500 && brut % 500) etapes.push(`Monté au 500 F supérieur : ${F(locksAuTarif(sv, p.lockCount, p.longueur as LongueurId, tarifLong))}.`);
      if (plancherLong !== undefined && plancherLong > brut) etapes.push(`Jamais sous le prix affiché pour cette longueur : ${F(plancherLong)}.`);
      return fini('comptage-longueur', regime.mots, { mots: 'le catalogue courant' });
    }
    const repli = plancherLong !== undefined ? ` ; en attendant, le prix affiché pour cette longueur, ${F(plancherLong)}` : '';
    etapes.push(`Tarif au lock pour ${motDeLaLongueur(p.longueur)} : ${F(tarifLong)}, sans comptage${repli}.`);
    return fini(plancherLong !== undefined ? 'longueur' : 'catalogue', regime.mots, { mots: 'le catalogue courant' }, 'Compter ses locks : le prix est un comptage.');
  }
  if (sv.tarifLockParLongueur && Object.keys(sv.tarifLockParLongueur).length > 0 && !p.longueur) {
    etapes.push('Tarif au lock par longueur, longueur inconnue : prix de repli.');
    return fini('catalogue', regime.mots, { mots: 'le catalogue courant' }, 'Poser sa longueur (court, mi-long, long).');
  }
  const auLock = sv.tarifMode === 'lock'
    ? (p.lockCount && p.lockCount > 0 && sv.ratePerLock ? p.lockCount * sv.ratePerLock : undefined)
    : perLockPriceXof(sv, p.lockCount, bande);
  if (auLock !== undefined) {
    etapes.push(`${p.lockCount} locks × ${F(sv.ratePerLock ?? 0)} = ${F((p.lockCount ?? 0) * (sv.ratePerLock ?? 0))}.`);
    if (sv.tarifMode !== 'lock' && bande && (sv.priceFloors?.[bande.id] ?? 0) > (p.lockCount ?? 0) * (sv.ratePerLock ?? 0)) {
      etapes.push(`Plancher du calibre ${nomDuCalibre(bande)} : ${F(sv.priceFloors![bande.id])}.`);
    }
    return fini('comptage', regime.mots, { mots: 'le catalogue courant' });
  }
  if (sv.ratePerLock || sv.tarifMode === 'lock') {
    etapes.push(sv.ratePerLock ? `Tarif au lock ${F(sv.ratePerLock)}, sans comptage : prix de repli ${F(prixDeBase(sv, p))}.` : 'Tarif au lock à poser au Catalogue : prix de repli.');
    const reco = sv.ratePerLock ? 'Compter ses locks : le prix est un comptage.' : 'Poser le tarif au lock au Catalogue.';
    const base = prixDeBase(sv, p);
    const modelCoef = scalesWithModel(sv) && bande && !(sv.prixParLongueur && Object.keys(sv.prixParLongueur).length > 0) ? bande.coef : 1;
    if (modelCoef !== 1) etapes.push(`× coefficient du calibre ${nomDuCalibre(bande)} (${modelCoef.toLocaleString('fr-FR')}) sur ${F(base)}.`);
    return fini('catalogue', regime.mots, { mots: 'le catalogue courant' }, reco);
  }

  /* ⑦ LA GRILLE PAR LONGUEUR, ou le prix de base × calibre. */
  const grille = !!sv.prixParLongueur && Object.keys(sv.prixParLongueur).length > 0;
  if (grille) {
    const parLongueur = p.longueur ? sv.prixParLongueur?.[p.longueur] : undefined;
    if (parLongueur !== undefined) {
      etapes.push(`Grille par longueur, ${motDeLaLongueur(p.longueur)} : ${F(parLongueur)}, un prix saisi.`);
      if (scalesWithModel(sv) && bande) conflits.push(`La prestation « suit le modèle », mais la grille par longueur neutralise le coefficient du calibre ${nomDuCalibre(bande)}.`);
      return fini('longueur', regime.mots, { mots: 'le catalogue courant' });
    }
    etapes.push(`Grille par longueur, longueur inconnue : prix de repli ${F(prixDeBase(sv, p))}.`);
    return fini('catalogue', regime.mots, { mots: 'le catalogue courant' }, 'Poser sa longueur (court, mi-long, long).');
  }
  const base = prixDeBase(sv, p);
  const palier = prixSelonLesLocks(sv, p.lockCount);
  if (palier !== undefined) etapes.push(`Palier de locks franchi (${p.lockCount} locks) : ${F(palier)}.`);
  else if (sv.paliersDeLocks?.length && !p.lockCount) etapes.push('Des paliers de locks existent, aucun comptage : prix de base.');
  if (scalesWithModel(sv) && bande) {
    etapes.push(`Prix de base ${F(base)} × coefficient du calibre ${nomDuCalibre(bande)} (${bande.coef.toLocaleString('fr-FR')}).`);
    return fini('modele', regime.mots, { mots: 'le catalogue courant' });
  }
  if (scalesWithModel(sv) && !bande) {
    etapes.push(`Prix de base ${F(base)} ; la prestation suit le modèle mais le calibre est inconnu.`);
    return fini('catalogue', regime.mots, { mots: 'le catalogue courant' }, 'Compter ses locks pour connaître son calibre.');
  }
  const mode = priceModeOf(sv);
  etapes.push(`Prix catalogue : ${F(base)}.`);
  const reco = mode === 'devis' ? 'Convenir le montant au fauteuil : prestation sur devis.' : mode === 'variable' ? 'Convenir le montant au fauteuil : prix de départ « dès ».' : undefined;
  if (sv.paliersDeLocks?.length && !p.lockCount) return fini('catalogue', regime.mots, { mots: 'le catalogue courant' }, 'Compter ses locks : un palier peut changer le prix.');
  return fini('catalogue', regime.mots, { mots: 'le catalogue courant' }, reco);
}

/** LE PRIX SÛR D'UN RENDEZ-VOUS, pour le bureau d'Opale : chaque prestation
    expliquée, le total, et ce qui manque. `sur` est faux dès qu'UNE ligne ne
    l'est pas ; la recommandation est la première inconnue rencontrée. */
export function prixExpliqueDuRituel(
  services: readonly Service[], p: PersonalPricing, ctx: ContexteDuPrixExplique = {},
): { totalXof: number; sur: boolean; lignes: ExplicationDuPrix[]; recommandation?: string; conflits: string[] } {
  const lignes = services.map((sv) => prixExplique(sv, p, ctx));
  const totalXof = lignes.reduce((s, l) => s + l.xof, 0);
  const douteuse = lignes.find((l) => !l.sur);
  const recommandation = douteuse?.recommandation ?? lignes.find((l) => l.recommandation)?.recommandation;
  return {
    totalXof, sur: lignes.every((l) => l.sur), lignes,
    ...(recommandation ? { recommandation } : {}),
    conflits: lignes.flatMap((l) => l.conflits),
  };
}

/** Le même contexte que `tarifsDuRituel`, sans la fiche : le prix d'une tête
    non personnalisée est son prix de base. Gardé ici pour que l'explication
    et le moteur partagent la MÊME porte : quand rien ne personnalise, le
    moteur rend `prixDeBase`, et l'explication doit le dire. */
export const explicationEstPersonnalisee = (p: PersonalPricing): boolean => isPersonalized(p);
