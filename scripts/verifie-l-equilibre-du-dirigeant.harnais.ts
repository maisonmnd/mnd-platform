/* L'ÉQUILIBRE DU DIRIGEANT, ÉPROUVÉ — `node scripts/verifie-l-equilibre-du-dirigeant.mjs`.

   15 décembre 2026. La règle (src/shared/equilibre-du-dirigeant-pur.ts) : d'où
   vient l'argent, où il va vraiment, ce que Grenat propose, ce que la direction
   tranche et ce qu'elle apprend, les charges réelles, l'ordre de répartition
   avec la dîme, le besoin du foyer observé, la phrase du foyer. Puis le
   CÂBLAGE, par lecture des fichiers : la copie de Grenat (cloture-du-jour),
   la dépense qui porte son classement, la clé effacée à la déconnexion, le
   document réservé au souverain (0291), l'écran et sa place au registre.
   LOT 2 (même jour) : la dîme de l'estimée à la versée (src/shared/la-dime-pur.ts),
   le rappel du 1er et le toucher « Versée » (cloture-du-jour, le webhook), la
   ligne du Conseil, les enveloppes, la prévision, la Synthèse à la part Maison.
   Montants et libellés inventés. Sortie ASCII : la console de Windows. */
import {
  CLE_DE_L_EQUILIBRE, CONFIANCE_SUFFISANTE, EQUILIBRE_PAR_DEFAUT, TAUX_DE_LA_DIME_PAR_DEFAUT, VERSION_DE_L_EQUILIBRE,
  aPlat, avancesPersonnelles, avecLaDime, avecLaRegle, besoinObserve, chargesReelles, classementDe, classementPropose, classementTranche,
  dimeDe, dimeEstimee, ditLeFoyer, estUnMiroir, idDuMiroir, lectureDuFoyer, ligneAClasser, moisClosAvant, motifDuFoyerDesMots, motifMixteDesMots, motsDe,
  niveauDeSeparation, niveauDuMotif, ordreDeRepartition, partMaison, partMaisonRetenue, partsValides, prisParLeFoyer, provenanceDe, regleApprise, regleQuiParle, tauxDeLaDime,
  type CaisseLue, type Classement, type ContexteDuClassement, type DepenseDuMois, type DimeDuMois, type RegleApprise,
  cheminDuConfort, enveloppesProposees, estUnVersementDeDime, fiabilite, moisDeLHorizon, motifObserveDuPrelevement, niveauxDesEnveloppes, parMoisDe, partSure, prevision,
  type EnveloppeDuFoyer, type Niveau,
} from '../src/shared/equilibre-du-dirigeant-pur';
import {
  LIGNE_DU_CONSEIL, MOTIF_DE_LA_DIME, NOTIFICATION_DU_RAPPEL, PREFIXE_DU_BOUTON_VERSEE, TRACE_DE_LA_REPONSE, TRACE_DU_RAPPEL,
  arretDuPremier, auCoffrePourLeMois, avecLeRappel, cleDuNumero, composantsDuRappel, dimeArretee, estUneDime, estUneOffrande, etatDeLaDime, francsDime,
  idDeLaMiseDeCote, idDeLaSortieDuCoffre, idDuBoutonVersee, idDuVersementDeLaDime, ligneDuConseil, lisLeBoutonVersee, moisAcquitte, moisDit, moisPrecedent,
  jourDeLArret, numeroDeMeta, rappelAFaire, sortieDuCoffre, texteApresVersee, texteDuRappel, verseePourLeMois, versementDeLaDime,
  type DimeGardee,
} from '../src/shared/la-dime-pur';
import { readFileSync } from 'node:fs';

let ko = 0;
let n = 0;
const ascii = (v: unknown): string =>
  (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${ascii(obtenu)}`}`);
  if (!ok) console.log(`       attendu ${ascii(attendu)}`);
};
const vrai = (nom: string, b: boolean) => dit(nom, true, b);

/* ══ 1. LE TAUX, LES MOTS ══════════════════════════════════════════════════ */
dit('la version et la cle', ['2026-12-15-d', 'mnd_equilibre_du_dirigeant', 10, 80], [VERSION_DE_L_EQUILIBRE, CLE_DE_L_EQUILIBRE, TAUX_DE_LA_DIME_PAR_DEFAUT, CONFIANCE_SUFFISANTE]);
dit('le document par defaut : dix pour cent, aucune regle, aucune dime', { version: 1, tauxDime: 10, regles: [], dimes: [] }, EQUILIBRE_PAR_DEFAUT);
dit('le taux de la dime : regle, borne de 0 a 100, sinon le defaut',
  [10, 12, 0, 10, 10, 10, 10],
  [tauxDeLaDime(null), tauxDeLaDime({ tauxDime: 12 }), tauxDeLaDime({ tauxDime: 0 }), tauxDeLaDime({ tauxDime: 150 }), tauxDeLaDime({ tauxDime: -1 }),
    tauxDeLaDime({ tauxDime: Number('abc') }), tauxDeLaDime(undefined)]);
dit('a plat : sans accents, en minuscules, l apostrophe droite', "ecole de l'enfant", aPlat('École de l’ENFANT'));
dit('les mots d un libelle', ['ecole', 'payee', '150', '000', 'f'], motsDe('École payée 150 000 F'));
dit('les mots du foyer disent leur motif, et s ils sont surs (l ecole, la famille) ou probables (la pharmacie)',
  [{ motif: 'École', sousMotif: 'Cantine', sur: true }, { motif: 'Santé', sousMotif: 'Pharmacie', sur: false }, { motif: 'Divers', sur: true }, null, null],
  [motifDuFoyerDesMots(['cantine']), motifDuFoyerDesMots(['pharmacie', 'du', 'soir']), motifDuFoyerDesMots(['famille']), motifDuFoyerDesMots(['loyer']), motifDuFoyerDesMots([])]);
dit('les seuls mots surs (l equipe, Opale) : l ecole et la creche parlent ; le marche, la pharmacie, les courses se taisent',
  [{ motif: 'École', sousMotif: 'Scolarité', sur: true }, { motif: 'Maison', sousMotif: 'Entretien', sur: true }, null, null, null],
  [motifDuFoyerDesMots(['ecole'], { seulementSur: true }), motifDuFoyerDesMots(['creche'], { seulementSur: true }), motifDuFoyerDesMots(['marche'], { seulementSur: true }),
    motifDuFoyerDesMots(['pharmacie'], { seulementSur: true }), motifDuFoyerDesMots(['courses'], { seulementSur: true })]);
dit('un mot de la Maison a cote : la Maison l emporte (« marche pour le salon »)', null, motifDuFoyerDesMots(motsDe('Marché pour le salon')));
dit('les mots mixtes : carburant, SBEE ; l ecole n est pas mixte', ['Transport', 'Maison', null], [motifMixteDesMots(['carburant']), motifMixteDesMots(['facture', 'sbee']), motifMixteDesMots(['ecole'])]);

const R1: RegleApprise = { id: 'r1', mots: ['cantine'], destination: 'foyer', motif: 'École', apprisLe: '2026-12-01T10:00:00.000Z', fois: 0 };
const R2: RegleApprise = { id: 'r2', mots: ['cantine', 'junior'], destination: 'foyer', motif: 'École', apprisLe: '2026-12-02T10:00:00.000Z', fois: 0 };
const R3: RegleApprise = { id: 'r3', mots: ['abonnement', 'fibre'], destination: 'mixte', motif: 'Maison', parts: [{ destination: 'maison', pct: 70 }, { destination: 'foyer', pct: 30, motif: 'Maison' }], apprisLe: '2026-12-03T10:00:00.000Z', fois: 0 };
dit('la regle qui parle : tous ses mots dans le libelle, la plus precise d abord', ['r2', 'r1', null, null],
  [regleQuiParle('Cantine de Junior', [R1, R2])?.id ?? null, regleQuiParle('Cantine du mois', [R1, R2])?.id ?? null, regleQuiParle('Loyer', [R1, R2])?.id ?? null, regleQuiParle('Junior', [R2])?.id ?? null]);

/* ══ 2. LA PROVENANCE ══════════════════════════════════════════════════════ */
const CAISSES: CaisseLue[] = [{ name: 'Caisse Principale' }, { name: 'Caisse du foyer', role: 'foyer' }, { name: 'Épargne de côté', horsBilan: true }, { name: 'MoMo Privé' }];
dit('d ou vient l argent : avance de sa poche, la caisse du foyer, une caisse hors bilan, une caisse privee, une caisse de la Maison, une caisse inconnue',
  ['perso', 'foyer', 'foyer', 'perso', 'maison', 'perso', 'maison'],
  [provenanceDe({ cashbox: 'Caisse Principale', avancee: true }, CAISSES), provenanceDe({ cashbox: 'Caisse du foyer' }, CAISSES), provenanceDe({ cashbox: 'Épargne de côté' }, CAISSES),
    provenanceDe({ cashbox: 'MoMo Privé' }, CAISSES), provenanceDe({ cashbox: 'Caisse Principale' }, CAISSES), provenanceDe({ cashbox: 'Compte perso' }, CAISSES), provenanceDe({}, CAISSES)]);

/* ══ 3. CE QUE GRENAT PROPOSE ══════════════════════════════════════════════ */
const MAINTENANT = '2026-12-15T18:00:00.000Z';
const ctx: ContexteDuClassement = { caisses: CAISSES, regles: [R1, R2, R3], maintenant: MAINTENANT };
const p = (e: Parameters<typeof classementPropose>[0], c: ContexteDuClassement = ctx) => classementPropose(e, c);
dit('« hors Maison » cochee : le foyer, sur, avec le motif des mots', { provenance: 'maison', parQui: 'Grenat', le: MAINTENANT, destination: 'foyer', motif: 'Santé', sousMotif: 'Pharmacie', confiance: 95 },
  p({ id: 'a', label: 'Pharmacie', cashbox: 'Caisse Principale', horsMaison: true }));
dit('« hors Maison » sans mot connu : le foyer, Divers, un peu moins sur', { destination: 'foyer', motif: 'Divers', confiance: 85 },
  (({ destination, motif, confiance }) => ({ destination, motif, confiance }))(p({ id: 'b', label: 'Cadeau', horsMaison: true })));
dit('une regle apprise qui parle : ce qu elle dit, signe « regle », confiance 92, la regle nommee',
  { provenance: 'maison', parQui: 'regle', le: MAINTENANT, destination: 'foyer', motif: 'École', confiance: 92, regleId: 'r2' },
  p({ id: 'c', label: 'Cantine de Junior', cashbox: 'Caisse Principale' }));
dit('une regle mixte apprise porte ses parts', [{ destination: 'maison', pct: 70 }, { destination: 'foyer', pct: 30, motif: 'Maison' }], p({ id: 'c2', label: 'Abonnement fibre décembre' }).parts);
dit('un mot du foyer dans le libelle : le foyer et son motif, assez sur', { destination: 'foyer', motif: 'École', sousMotif: 'Scolarité', confiance: 82 },
  (({ destination, motif, sousMotif, confiance }) => ({ destination, motif, sousMotif, confiance }))(p({ id: 'd', label: 'École de J.', category: 'Divers' })));
dit('un mot probable (la pharmacie) payé par la Maison : le foyer propose, peu sur, a trancher ; payé par la Caisse du foyer : assez sur',
  [{ destination: 'foyer', motif: 'Santé', confiance: 60 }, { destination: 'foyer', motif: 'Nourriture', confiance: 82 }],
  [(({ destination, motif, confiance }) => ({ destination, motif, confiance }))(p({ id: 'd2', label: 'Pharmacie', cashbox: 'Caisse Principale' })),
    (({ destination, motif, confiance }) => ({ destination, motif, confiance }))(p({ id: 'd3', label: 'Marché', cashbox: 'Caisse du foyer' }))]);
dit('« marche pour le salon » : la Maison, pas le foyer', 'maison', p({ id: 'e', label: 'Marché pour le salon', category: 'Produits' }).destination);
dit('un mot mixte : moitie-moitie, a repartir', { destination: 'mixte', motif: 'Transport', parts: [{ destination: 'maison', pct: 50 }, { destination: 'foyer', pct: 50, motif: 'Transport' }], confiance: 50 },
  (({ destination, motif, parts, confiance }) => ({ destination, motif, parts, confiance }))(p({ id: 'f', label: 'Carburant', category: 'Transport' })));
dit('sinon la Maison : sur si la categorie est connue, moins si Divers ou absente', [90, 70, 70],
  [p({ id: 'g', label: 'Shampoing', category: 'Produits' }).confiance, p({ id: 'h', label: 'Truc', category: 'Divers' }).confiance, p({ id: 'i', label: 'Truc' }).confiance]);
dit('la provenance suit l argent : avance de sa poche, meme pour la Maison', { provenance: 'perso', destination: 'maison' },
  (({ provenance, destination }) => ({ provenance, destination }))(p({ id: 'j', label: 'Shampoing', category: 'Produits', avancee: true })));
dit('Opale signe quand c est elle qui propose', 'Opale', p({ id: 'k', label: 'Loyer', category: 'Loyer' }, { ...ctx, parQui: 'Opale' }).parQui);
dit('deterministe : la meme depense, le meme classement', p({ id: 'f', label: 'Carburant' }), p({ id: 'f', label: 'Carburant' }));
dit('le classement qui vaut : celui que la depense porte, sinon la proposition ; un classement sans destination ne vaut rien',
  ['direction', 'Grenat'],
  [classementDe({ id: 'l', label: 'Carburant', classement: { provenance: 'maison', destination: 'maison', parQui: 'direction', le: MAINTENANT, confiance: 100 } }, ctx).parQui,
    classementDe({ id: 'm', label: 'Carburant', classement: { destination: '' } as unknown as Classement }, ctx).parQui]);

/* ══ 4. LES PARTS, LA DIRECTION, LA RÈGLE APPRISE ═════════════════════════ */
dit('des parts valides : au moins deux, chacune de 0 a 100, la somme 100',
  [true, false, false, true, false, false],
  [partsValides([{ destination: 'maison', pct: 50 }, { destination: 'foyer', pct: 50 }]), partsValides([{ destination: 'maison', pct: 60 }, { destination: 'foyer', pct: 50 }]),
    partsValides([{ destination: 'maison', pct: 100 }]), partsValides([{ destination: 'maison', pct: 100 }, { destination: 'foyer', pct: 0 }]), partsValides(undefined),
    partsValides([{ destination: 'perso' as unknown as 'maison', pct: 50 }, { destination: 'foyer', pct: 50 }])]);
dit('la part de la Maison : tout, rien, les parts, moitie si les parts ne tiennent pas', [1, 0, 0.7, 0.5],
  [partMaison({ destination: 'maison' }), partMaison({ destination: 'foyer' }),
    partMaison({ destination: 'mixte', parts: [{ destination: 'maison', pct: 70 }, { destination: 'foyer', pct: 30 }] }), partMaison({ destination: 'mixte', parts: [{ destination: 'maison', pct: 70 }] })]);

const AVANT: Classement = { provenance: 'maison', destination: 'mixte', motif: 'Transport', parQui: 'Grenat', le: '2026-12-15T17:00:00.000Z', confiance: 50 };
const tranche = classementTranche(AVANT, { destination: 'foyer', motif: 'Transport', sousMotif: 'École' }, MAINTENANT);
dit('la direction tranche : confiance pleine, signee, l ancien garde en clair',
  { provenance: 'maison', destination: 'foyer', motif: 'Transport', sousMotif: 'École', parQui: 'direction', le: MAINTENANT, confiance: 100,
    avant: { provenance: 'maison', destination: 'mixte', motif: 'Transport', parQui: 'Grenat', le: '2026-12-15T17:00:00.000Z' } }, tranche);
dit('un mixte tranche sans parts valides : moitie-moitie ; avec des parts valides : les siennes',
  [[{ destination: 'maison', pct: 50 }, { destination: 'foyer', pct: 50 }], [{ destination: 'maison', pct: 80 }, { destination: 'foyer', pct: 20 }]],
  [classementTranche(AVANT, { destination: 'mixte', parts: [{ destination: 'maison', pct: 80 }] }, MAINTENANT).parts,
    classementTranche(AVANT, { destination: 'mixte', parts: [{ destination: 'maison', pct: 80 }, { destination: 'foyer', pct: 20 }] }, MAINTENANT).parts]);
dit('sans classement d avant : la provenance dite, sinon la Maison ; pas d « avant »', [{ provenance: 'perso', avant: false }, { provenance: 'maison', avant: false }],
  [classementTranche(null, { provenance: 'perso', destination: 'maison' }, MAINTENANT), classementTranche(undefined, { destination: 'foyer' }, MAINTENANT)]
    .map((c) => ({ provenance: c.provenance, avant: 'avant' in c })));
dit('un classement Maison tranche ne porte pas de parts', false, 'parts' in classementTranche(AVANT, { destination: 'maison' }, MAINTENANT));

const appris = regleApprise('École de Junior payée 15 000 F', tranche, 'r9');
dit('la regle qu on apprend : les mots sans les petits ni les nombres, la destination, le motif, la date du classement',
  { id: 'r9', mots: ['ecole', 'junior'], destination: 'foyer', motif: 'Transport', apprisLe: MAINTENANT, fois: 0 }, appris);
dit('rien a apprendre d un classement Maison, ni d un libelle sans mot', [null, null],
  [regleApprise('École de Junior', classementTranche(null, { destination: 'maison' }, MAINTENANT), 'x'), regleApprise('12 000 F', tranche, 'y')]);
dit('quatre mots au plus ; une regle mixte porte ses parts', [4, [{ destination: 'maison', pct: 80 }, { destination: 'foyer', pct: 20 }]],
  [regleApprise('un deux trois quatre cinq six', tranche, 'z')?.mots.length,
    regleApprise('Abonnement fibre', classementTranche(null, { destination: 'mixte', parts: [{ destination: 'maison', pct: 80 }, { destination: 'foyer', pct: 20 }] }, MAINTENANT), 'w')?.parts]);
dit('les regles apres : la meme liste de mots remplace l ancienne ; rien a apprendre laisse la liste', [['r2', 'r3', 'r9'], ['r1', 'r2', 'r3', 'r9'], ['r1']],
  [avecLaRegle([R1, R2, R3], { ...appris!, mots: ['cantine'] }).map((r) => r.id), avecLaRegle([R1, R2, R3], appris).map((r) => r.id), avecLaRegle([R1], null).map((r) => r.id)]);

/* ══ 5. À CLASSER ══════════════════════════════════════════════════════════ */
const cl = (c: Partial<Classement>): Classement => ({ provenance: 'maison', destination: 'maison', parQui: 'Grenat', le: MAINTENANT, confiance: 90, ...c });
dit('a classer : tranche par la direction, rien ; mixte peu sur, Repartir ; le foyer sans motif, Nommer ; peu sur, Classer ; sur, rien ; un mot probable, Classer',
  [null, 'Répartir', 'Nommer', 'Classer', null, null, 'Classer'],
  [ligneAClasser({ id: '1', montantXof: 100, classement: cl({ parQui: 'direction', destination: 'foyer', confiance: 100 }) }, ctx),
    ligneAClasser({ id: '2', montantXof: 100, label: 'Carburant' }, ctx)?.geste ?? null,
    ligneAClasser({ id: '3', montantXof: 100, classement: cl({ destination: 'foyer', confiance: 95 }) }, ctx)?.geste ?? null,
    ligneAClasser({ id: '4', montantXof: 100, label: 'Truc' }, ctx)?.geste ?? null,
    ligneAClasser({ id: '5', montantXof: 100, label: 'Shampoing', category: 'Produits' }, ctx),
    ligneAClasser({ id: '6', montantXof: 100, label: 'École de J.' }, ctx),
    ligneAClasser({ id: '7', montantXof: 100, label: 'Courses', cashbox: 'Caisse Principale' }, ctx)?.geste ?? null]);
dit('la ligne porte la depense, le montant et le classement propose', { id: '2', geste: 'Répartir', montantXof: 2500, destination: 'mixte' },
  (({ id, geste, montantXof, classement }) => ({ id, geste, montantXof, destination: classement.destination }))(ligneAClasser({ id: '2', montantXof: 2500, label: 'Carburant' }, ctx)!));

/* ══ 6. LES CHIFFRES DU MOIS ═══════════════════════════════════════════════ */
const D = (id: string, montantDuMoisXof: number, plus: Partial<DepenseDuMois> = {}): DepenseDuMois => ({ id, cashbox: 'Caisse Principale', montantDuMoisXof, ...plus });
const DEPENSES: DepenseDuMois[] = [
  D('loyer', 100_000, { label: 'Loyer', category: 'Loyer' }),
  D('carburant', 20_000, { label: 'Carburant', category: 'Transport' }),
  D('ecole', 50_000, { label: 'École de J.' }),
  D('produits', 30_000, { label: 'Produits du mois', category: 'Produits' }),
  D('avance', 8_000, { label: 'Shampoing', category: 'Produits', avancee: true }),
  D('avance-foyer', 12_000, { label: 'Pharmacie', avancee: true }),
  D('du-foyer', 9_000, { label: 'Marché', cashbox: 'Caisse du foyer' }),
];
const PRELEVEMENTS = [{ amountXof: 30_000 }, { amountXof: 5_000, provenance: 'perso' as const }, { amountXof: 7_000, provenance: 'foyer' as const }, { amountXof: 4_000, provenance: 'maison' as const }];
dit('la part retenue : une proposition peu sure reste une charge entiere ; assez sure ou tranchee, selon sa part',
  [1, 1, 0, 0, 0.7, 0.5],
  [partMaisonRetenue(cl({ destination: 'foyer', confiance: 60 })), partMaisonRetenue(cl({ destination: 'mixte', confiance: 50 })),
    partMaisonRetenue(cl({ destination: 'foyer', confiance: 82 })), partMaisonRetenue(cl({ destination: 'foyer', parQui: 'direction', confiance: 100 })),
    partMaisonRetenue(cl({ destination: 'mixte', parQui: 'regle', confiance: 92, parts: [{ destination: 'maison', pct: 70 }, { destination: 'foyer', pct: 30 }] })),
    partMaisonRetenue(cl({ destination: 'mixte', parQui: 'direction', confiance: 100 }))]);
dit('les charges reelles : la part retenue de chaque depense (loyer, carburant entier tant qu il n est pas reparti, produits, les deux avances tant que la pharmacie n est pas tranchee ; rien de l ecole ni du marche du foyer)', 170_000, chargesReelles(DEPENSES, ctx));
dit('ce que le foyer a pris a la Maison : la part foyer retenue payee par une caisse de la Maison, et les prelevements hors ceux de sa poche ou du foyer', 84_000, prisParLeFoyer(DEPENSES, PRELEVEMENTS, ctx));
dit('les avances personnelles pour la Maison : payees de sa poche, part retenue', 20_000, avancesPersonnelles(DEPENSES, ctx));
dit('le niveau de separation : la part du foyer qui n est pas passee par la Maison', 20, niveauDeSeparation(DEPENSES, PRELEVEMENTS, ctx));
const MIROIR = { id: idDuMiroir('ecole'), amountXof: 50_000, provenance: 'maison' as const };
dit('le miroir d une depense tranchee : son nom le dit, et ni le pris ni la separation ne le comptent deux fois',
  ['plv-eq-ecole', true, false, 84_000, 20],
  [MIROIR.id, estUnMiroir(MIROIR.id), estUnMiroir('plv-123'), prisParLeFoyer(DEPENSES, [...PRELEVEMENTS, MIROIR], ctx), niveauDeSeparation(DEPENSES, [...PRELEVEMENTS, MIROIR], ctx)]);
dit('... rien au foyer : null ; tout par la Maison : 0 ; tout de sa poche : 100', [null, 0, 100],
  [niveauDeSeparation([DEPENSES[0]], [], ctx), niveauDeSeparation([DEPENSES[2]], [{ amountXof: 1000 }], ctx), niveauDeSeparation([DEPENSES[5]], [{ amountXof: 1000, provenance: 'perso' }], ctx)]);
dit('une depense classee par la direction compte selon son classement, pas selon ses mots', 50_000,
  chargesReelles([D('ecole', 50_000, { label: 'École de J.', classement: cl({ parQui: 'direction', confiance: 100 }) })], ctx));

/* ══ 7. L'ORDRE DE RÉPARTITION, LA DÎME ════════════════════════════════════ */
dit('la dime : le taux du resultat positif, arrondie ; rien d un resultat nul ou negatif, rien d un taux nul', [10_000, 1235, 0, 0, 0],
  [dimeDe(100_000, 10), dimeDe(12_345, 10), dimeDe(0, 10), dimeDe(-5_000, 10), dimeDe(100_000, 0)]);
dit('l ordre : encaisse - charges = resultat ; - dime = solde ; - Cour - Grenier - tenue = soutenable',
  { encaisseXof: 1_000_000, chargesReellesXof: 600_000, resultatReelXof: 400_000, tauxDime: 10, dimeXof: 40_000, soldeARepartirXof: 360_000, courXof: 72_000, grenierXof: 72_000, tenueDeTresorerieXof: 50_000, soutenableXof: 166_000 },
  ordreDeRepartition({ encaisseXof: 1_000_000, chargesReellesXof: 600_000, tauxDime: 10, pctReinvest: 20, pctReserve: 20, tenueDeTresorerieXof: 50_000 }));
dit('un mois en perte : le resultat negatif se dit, et rien ne se repartit', { resultatReelXof: -100_000, dimeXof: 0, soldeARepartirXof: 0, courXof: 0, grenierXof: 0, soutenableXof: 0, tenueDeTresorerieXof: 0 },
  (({ resultatReelXof, dimeXof, soldeARepartirXof, courXof, grenierXof, soutenableXof, tenueDeTresorerieXof }) => ({ resultatReelXof, dimeXof, soldeARepartirXof, courXof, grenierXof, soutenableXof, tenueDeTresorerieXof }))(
    ordreDeRepartition({ encaisseXof: 300_000, chargesReellesXof: 400_000, tauxDime: 10, pctReinvest: 20, pctReserve: 20 })));
dit('une tenue de tresorerie plus grande que le solde ne rend pas la remuneration negative', 0,
  ordreDeRepartition({ encaisseXof: 100_000, chargesReellesXof: 50_000, tauxDime: 10, pctReinvest: 0, pctReserve: 0, tenueDeTresorerieXof: 90_000 }).soutenableXof);
const E1 = dimeEstimee('2026-12', 400_000.4, 10, MAINTENANT, 'Grenat');
dit('la dime estimee d un mois qui court', { mois: '2026-12', resultatReelXof: 400_000, dimeXof: 40_000, taux: 10, etat: 'estimee', calculeeLe: MAINTENANT, calculeePar: 'Grenat' }, E1);
const A11: DimeDuMois = { mois: '2026-11', resultatReelXof: 300_000, dimeXof: 30_000, taux: 10, etat: 'arretee', calculeeLe: '2026-12-01T08:00:00.000Z', calculeePar: 'direction' };
dit('les dimes apres : une estimee remplace l estimee du meme mois ; une arretee ne se remplace jamais par une estimee ; une arretee remplace l estimee ; triees par mois',
  [[40_000], [30_000], ['2026-11', '2026-12'], ['arretee']],
  [avecLaDime([{ ...E1, dimeXof: 1 }], E1).map((d) => d.dimeXof), avecLaDime([A11], { ...E1, mois: '2026-11', dimeXof: 99 }).map((d) => d.dimeXof),
    avecLaDime([E1], A11).map((d) => d.mois), avecLaDime([{ ...A11, etat: 'estimee' }], A11).map((d) => d.etat)]);

/* ══ 8. LE BESOIN DU FOYER ═════════════════════════════════════════════════ */
dit('le niveau d un motif : l essentielle (Maison, Nourriture, École, Santé, Transport), le confort (Épargne, Loisirs, Projets), l equilibre sinon',
  ['essentielle', 'essentielle', 'confort', 'equilibre', 'equilibre'], [niveauDuMotif('Nourriture'), niveauDuMotif('École'), niveauDuMotif('Loisirs'), niveauDuMotif('Divers'), niveauDuMotif(undefined)]);
const besoin = besoinObserve(['2026-10', '2026-11'], [
  { mois: '2026-10', motif: 'Nourriture', amountXof: 60_000 }, { mois: '2026-11', motif: 'Nourriture', amountXof: 40_000 },
  { mois: '2026-11', motif: 'Loisirs', amountXof: 20_000 }, { mois: '2026-09', motif: 'Nourriture', amountXof: 999_999 }, { mois: '2026-11', amountXof: 10_000 },
]);
dit('le besoin observe : la moyenne par motif sur les mois clos donnes (un autre mois ne compte pas ; sans motif, Divers), du plus lourd au plus leger',
  [{ motif: 'Nourriture', parMoisXof: 50_000, niveau: 'essentielle' }, { motif: 'Loisirs', parMoisXof: 10_000, niveau: 'confort' }, { motif: 'Divers', parMoisXof: 5_000, niveau: 'equilibre' }], besoin.parMotif);
dit('... les trois niveaux cumules', { essentielleXof: 50_000, equilibreXof: 55_000, confortXof: 65_000, mois: ['2026-10', '2026-11'] },
  { essentielleXof: besoin.essentielleXof, equilibreXof: besoin.equilibreXof, confortXof: besoin.confortXof, mois: besoin.mois });
dit('... sans mois clos : trois zeros, rien d invente', { mois: [], parMotif: [], essentielleXof: 0, equilibreXof: 0, confortXof: 0 }, besoinObserve([], [{ mois: '2026-11', motif: 'Nourriture', amountXof: 1 }]));
dit('les mois clos avant un mois, du plus ancien au plus recent ; l annee tourne ; un mois mal ecrit ne donne rien',
  [['2026-09', '2026-10', '2026-11'], ['2025-11', '2025-12'], []], [moisClosAvant('2026-12', 3), moisClosAvant('2026-01', 2), moisClosAvant('nimporte', 3)]);

/* ══ 9. LA PHRASE DU FOYER ═════════════════════════════════════════════════ */
dit('ce que dit une phrase du foyer : le motif, et d ou vient l argent',
  [{ motif: 'École', sousMotif: 'Scolarité', provenance: 'perso' }, { motif: 'Nourriture', sousMotif: 'Marché', provenance: 'foyer' }, { motif: 'Santé', sousMotif: 'Pharmacie', provenance: 'maison' }, { motif: 'Nourriture', sousMotif: 'Supermarché', provenance: 'perso' }],
  [lectureDuFoyer('École de J. 150 000 F de ma poche'), lectureDuFoyer('Marché 20 000 F caisse du foyer'), lectureDuFoyer('Pharmacie 5 000 F'), lectureDuFoyer('Courses 30 000 F MoMo perso')]);
dit('une phrase sans mot du foyer, ou « pour le salon » : rien', [null, null], [lectureDuFoyer('Loyer 300 000 F'), lectureDuFoyer('Marché pour le salon 20 000 F')]);
const R4: RegleApprise = { id: 'r4', mots: ['tontine'], destination: 'foyer', motif: 'Divers', apprisLe: '2026-12-04T10:00:00.000Z', fois: 0 };
dit('une regle apprise du foyer parle dans la phrase ; une regle Maison ou mixte ne fait pas du foyer', [{ motif: 'École', provenance: 'maison' }, null, { motif: 'Divers', provenance: 'maison' }],
  [lectureDuFoyer('Junior cantine 10 000', [R2]), lectureDuFoyer('Abonnement fibre 10 000', [R3]), lectureDuFoyer('Tontine 10 000', [R4])]);
dit('la phrase de l equipe (seulement les mots surs) : l ecole oui ; la pharmacie, les courses et les regles de la direction non',
  [{ motif: 'École', sousMotif: 'Scolarité', provenance: 'maison' }, null, null, null],
  [lectureDuFoyer('École de J. 150 000 F', [], { seulementSur: true }), lectureDuFoyer('Pharmacie 5 000 F', [], { seulementSur: true }),
    lectureDuFoyer('Courses 30 000 F', [], { seulementSur: true }), lectureDuFoyer('Tontine 10 000', [R4], { seulementSur: true })]);
dit('le morceau du foyer que dit Grenat', ['le foyer, École (Scolarité) · payé de votre poche, hors de la Maison', 'le foyer, Nourriture · pris sur la Caisse du foyer', 'le foyer, Santé · pris sur Caisse du mois, un prélèvement, pas une charge', 'le foyer, Santé · pris sur la caisse, un prélèvement, pas une charge'],
  [ditLeFoyer({ motif: 'École', sousMotif: 'Scolarité', provenance: 'perso' }), ditLeFoyer({ motif: 'Nourriture', provenance: 'foyer' }), ditLeFoyer({ motif: 'Santé', provenance: 'maison' }, 'Caisse du mois'), ditLeFoyer({ motif: 'Santé', provenance: 'maison' })]);

/* ══ 9 bis. LA DÎME, DE L'ESTIMÉE À LA VERSÉE (lot 2, la-dime-pur) ════════ */
const B = 'br1';
dit('les identifiants du mois : le versement, la mise de cote (forme des dotations), la sortie du Coffre',
  ['plv-dime-br1-2026-11', 'dot-br1-dime-2026-11', 'cof-dime-br1-2026-11'],
  [idDuVersementDeLaDime(B, '2026-11'), idDeLaMiseDeCote(B, '2026-11'), idDeLaSortieDuCoffre(B, '2026-11')]);
dit('un versement de dime : son identifiant, ou le motif Dime pose a la main (sans accent, en capitales) ; ni Dimanche ni une offrande',
  [true, true, true, false, false, false],
  [estUneDime({ id: 'plv-dime-br1-2026-11' }), estUneDime({ motif: 'DÎME' }), estUneDime({ motif: ' dime ' }), estUneDime({ motif: 'Dimanche' }), estUneDime({ motif: 'Offrande' }), estUneDime({})]);
dit('les offrandes, dons, intentions de messe, quetes : un registre a part ; ni la dime ni une donation',
  [true, true, true, true, false, false],
  [estUneOffrande({ motif: 'Offrandes' }), estUneOffrande({ motif: 'Don' }), estUneOffrande({ motif: 'Intention de messe' }), estUneOffrande({ motif: 'Quête' }), estUneOffrande({ motif: 'Dîme' }), estUneOffrande({ motif: 'Donation' })]);
dit('le numero au format de Meta, et sa cle (l ancien a 8 chiffres et le nouveau 01 se retrouvent)',
  ['2290197000001', '2290197000001', '2290197000001', '2290197000001', true],
  [numeroDeMeta('+229 01 97 00 00 01'), numeroDeMeta('0197000001'), numeroDeMeta('0022901 97000001'), numeroDeMeta('97000001'), cleDuNumero('2290197000001') === cleDuNumero('22997000001')]);
dit('le mois d avant (l annee tourne), le mois qu un versement acquitte (le sien, sinon celui d avant sa date), le mois dit, les francs',
  ['2026-12', '', '2026-11', '2026-10', 'novembre 2026', '114 000 F', '1 234 568 F', '0 F'],
  [moisPrecedent('2027-01'), moisPrecedent('nimporte'), moisAcquitte({ date: '2026-12-03' }), moisAcquitte({ date: '2026-12-03', dime: { mois: '2026-10' } }), moisDit('2026-11'),
    francsDime(114_000), francsDime(1_234_567.6), francsDime(Number('x'))]);
const EST11: DimeGardee = { mois: '2026-11', resultatReelXof: 300_000, dimeXof: 30_000, taux: 10, etat: 'estimee', calculeeLe: '2026-11-28T10:00:00.000Z', calculeePar: 'direction', branchId: B };
const ARR11 = dimeArretee(EST11, { mois: '2026-11', resultatReelXof: 300_000, dimeXof: 30_000, taux: 10, maintenant: '2026-12-01T05:45:00.000Z', par: 'Grenat' });
dit('l arret d une estimee : arretee, la maison et le calcul gardes, sans « avant »',
  { mois: '2026-11', resultatReelXof: 300_000, dimeXof: 30_000, taux: 10, etat: 'arretee', calculeeLe: '2026-11-28T10:00:00.000Z', calculeePar: 'direction', branchId: B, arreteeLe: '2026-12-01T05:45:00.000Z', arreteePar: 'Grenat' },
  ARR11);
const RE11 = dimeArretee({ ...ARR11, rappelLe: '2026-12-01T06:00:00.000Z' }, { mois: '2026-11', resultatReelXof: 320_000.4, dimeXof: -5, taux: 10, maintenant: '2026-12-02T09:00:00.000Z', par: 'direction' });
dit('un nouvel arret garde l ancien en clair, et le rappel parti reste parti ; jamais une dime negative',
  [0, 320_000, { dimeXof: 30_000, resultatReelXof: 300_000, arreteeLe: '2026-12-01T05:45:00.000Z', arreteePar: 'Grenat' }, '2026-12-01T06:00:00.000Z', 'direction'],
  [RE11.dimeXof, RE11.resultatReelXof, RE11.avant, RE11.rappelLe, RE11.arreteePar]);
const EST12: DimeGardee = { ...EST11, mois: '2026-12', dimeXof: 41_000 };
const apresLe1er = arretDuPremier([EST12, EST11], '2026-12', '2026-12-01T05:45:00.000Z');
dit('l arret du 1er : la dime du mois d avant, estimee, arretee par Grenat sur ses chiffres ; le mois qui court reste estime ; trie',
  [['2026-11', 'arretee', 'Grenat', 30_000], ['2026-12', 'estimee', undefined, 41_000]],
  (apresLe1er ?? []).map((d) => [d.mois, d.etat, d.arreteePar, d.dimeXof]));
dit('... rien a arreter : deja arretee, jamais estimee, mois mal ecrit', [null, null, null],
  [arretDuPremier([ARR11], '2026-12', 'x'), arretDuPremier([EST12], '2026-12', 'x'), arretDuPremier([EST11], 'nimporte', 'x')]);
const ETAT = (dime: DimeGardee | null, auCoffreXof: number, verseXof: number, mois = '2026-11') => etatDeLaDime({ mois, moisCourant: '2026-12', dime, auCoffreXof, verseXof });
dit('l etat d une dime : le mois qui court ; a arreter ; sans dime ; arretee (tout a mettre de cote) ; en partie au Coffre ; au Coffre ; versee ; en partie versee',
  [
    { etat: 'en-cours', dimeXof: 41_000, resteXof: 0, aMettreDeCoteXof: 0 },
    { etat: 'a-arreter', dimeXof: 30_000, resteXof: 0, aMettreDeCoteXof: 0 },
    { etat: 'sans-dime', dimeXof: 0, resteXof: 0, aMettreDeCoteXof: 0 },
    { etat: 'arretee', dimeXof: 30_000, resteXof: 30_000, aMettreDeCoteXof: 30_000 },
    { etat: 'arretee', dimeXof: 30_000, resteXof: 30_000, aMettreDeCoteXof: 18_000 },
    { etat: 'au-coffre', dimeXof: 30_000, resteXof: 30_000, aMettreDeCoteXof: 0 },
    { etat: 'versee', dimeXof: 30_000, resteXof: 0, aMettreDeCoteXof: 0 },
    { etat: 'au-coffre', dimeXof: 30_000, resteXof: 20_000, aMettreDeCoteXof: 0 },
  ],
  [ETAT(EST12, 0, 0, '2026-12'), ETAT(EST11, 0, 0), ETAT({ ...ARR11, dimeXof: 0 }, 0, 0), ETAT(ARR11, 0, 0), ETAT(ARR11, 12_000, 0), ETAT(ARR11, 30_000, 0), ETAT(ARR11, 30_000, 30_000), ETAT(ARR11, 20_000, 10_000)]);
const RAP = (heure: number, dime: DimeGardee | null, verseXof = 0, moisCourant = '2026-12', jour = '2026-12-01') => rappelAFaire({ moisCourant, jour, heure, dime, verseXof });
dit('le rappel part le matin du mois suivant, une fois : pas avant 7 h, pas a 21 h, pas rappele deux fois, pas verse, pas estime, pas nul, pas un autre mois',
  [true, false, false, false, false, false, false, false, true],
  [RAP(7, ARR11), RAP(6, ARR11), RAP(21, ARR11), RAP(8, { ...ARR11, rappelLe: 'x' }), RAP(8, ARR11, 30_000), RAP(8, EST11), RAP(8, { ...ARR11, dimeXof: 0 }), RAP(8, ARR11, 0, '2027-01'), RAP(20, ARR11, 29_999)]);
dit('le rappel note au document, pour ce mois seulement', [['2026-11', 'le'], ['2026-12', undefined]],
  avecLeRappel([ARR11, EST12], '2026-11', 'le').map((d) => [d.mois, d.rappelLe]));
const ECRAN11 = dimeArretee(EST11, { mois: '2026-11', resultatReelXof: 300_000, dimeXof: 30_000, taux: 10, maintenant: '2026-12-09T10:00:00.000Z', par: 'direction' });
dit('arretee a l ecran par la direction : le matin suivant, jamais le jour meme ; arretee par Grenat : le jour meme des 7 h',
  [false, false, true, true, true],
  [RAP(10, ECRAN11, 0, '2026-12', '2026-12-09'), RAP(20, ECRAN11, 0, '2026-12', '2026-12-09'), RAP(7, ECRAN11, 0, '2026-12', '2026-12-10'),
    RAP(7, ARR11, 0, '2026-12', '2026-12-01'), RAP(9, { ...ECRAN11, arreteeLe: undefined }, 0, '2026-12', '2026-12-09')]);
const MINUIT = { ...ECRAN11, arreteeLe: '2026-12-09T23:30:00.000Z' };
dit('le jour de l arret se lit a Cotonou (UTC+1) : 23 h 30 UTC est le lendemain ; arretee a 0 h 30, pas rappelee ce matin-la, rappelee le suivant',
  ['2026-12-10', '2026-12-09', '2027-01-01', '', 'pas-une-da', false, true],
  [jourDeLArret('2026-12-09T23:30:00.000Z'), jourDeLArret('2026-12-09T22:59:59.000Z'), jourDeLArret('2026-12-31T23:30:00.000Z'), jourDeLArret(undefined), jourDeLArret('pas-une-date'),
    RAP(7, MINUIT, 0, '2026-12', '2026-12-10'), RAP(7, MINUIT, 0, '2026-12', '2026-12-11')]);
dit('le toucher « Versee » : son identifiant se relit ; un mois faux, une maison a deux-points, un autre prefixe ne se lisent pas',
  ['dime-versee:br_1-x:2026-11', { branchId: 'br_1-x', mois: '2026-11' }, null, null, null, null],
  [idDuBoutonVersee('br_1-x', '2026-11'), lisLeBoutonVersee(idDuBoutonVersee('br_1-x', '2026-11')), lisLeBoutonVersee('dime-versee:br1:2026-13'),
    lisLeBoutonVersee('dime-versee:a:b:2026-11'), lisLeBoutonVersee('equipe:br1:2026-11'), lisLeBoutonVersee(undefined)]);
dit('le rappel, dans la voix de la Maison : le mois, le montant arrete, ou il dort',
  [
    'Bonjour Awa, la dîme de novembre 2026 est arrêtée : 30 000 F. Elle attend au Coffre, enveloppe Dîme. Touchez « Versée » une fois versée.',
    'La dîme de novembre 2026 est arrêtée : 30 000 F. 12 000 F attendent au Coffre, enveloppe Dîme. Touchez « Versée » une fois versée.',
    'La dîme de novembre 2026 est arrêtée : 30 000 F. Elle n’est pas encore mise de côté au Coffre. Touchez « Versée » une fois versée.',
  ],
  [texteDuRappel({ prenom: 'Awa', mois: '2026-11', dimeXof: 30_000, auCoffreXof: 30_000 }), texteDuRappel({ mois: '2026-11', dimeXof: 30_000, auCoffreXof: 12_000 }),
    texteDuRappel({ mois: '2026-11', dimeXof: 30_000, auCoffreXof: 0 })]);
dit('le modele Meta hors fenetre : trois parametres (le prenom, sinon Madame), une reponse rapide qui porte l identifiant du toucher',
  [{ type: 'body', parameters: [{ type: 'text', text: 'Madame' }, { type: 'text', text: 'novembre 2026' }, { type: 'text', text: '30 000 F' }] },
    { type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: 'dime-versee:br1:2026-11' }] }],
  composantsDuRappel({ prenom: '', mois: '2026-11', dimeXof: 30_000, branchId: B }));
dit('le mot rendu au toucher : notee versee, ou deja notee',
  ['Notée versée : la dîme de novembre 2026, 30 000 F. La paroisse, le moyen et la pièce se complètent au Trône, Finances › L’équilibre.', 'La dîme de novembre 2026 est déjà notée versée.'],
  [texteApresVersee({ mois: '2026-11', dimeXof: 30_000, deja: false }), texteApresVersee({ mois: '2026-11', dimeXof: 30_000, deja: true })]);
const neutre = (s: string) => !/d[iî]me/i.test(s) && !/\d{2,}/.test(s) && !/\bF\b/.test(s);
vrai('ce que lisent d autres yeux (le fil de WhatsApp, l ecran verrouille, le Conseil du matin) : ni le mot ni le chiffre',
  [TRACE_DU_RAPPEL, TRACE_DE_LA_REPONSE, NOTIFICATION_DU_RAPPEL.titre, NOTIFICATION_DU_RAPPEL.corps, LIGNE_DU_CONSEIL].every(neutre));
dit('la ligne du Conseil : tant que la dime d avant, arretee, attend ; rien une fois versee, rien d une estimee, rien d une nulle, rien d un autre mois',
  [LIGNE_DU_CONSEIL, LIGNE_DU_CONSEIL, null, null, null, null],
  [ligneDuConseil({ moisCourant: '2026-12', dime: ARR11, verseXof: 0 }), ligneDuConseil({ moisCourant: '2026-12', dime: ARR11, verseXof: 29_999 }),
    ligneDuConseil({ moisCourant: '2026-12', dime: ARR11, verseXof: 30_000 }), ligneDuConseil({ moisCourant: '2026-12', dime: EST11, verseXof: 0 }),
    ligneDuConseil({ moisCourant: '2026-12', dime: { ...ARR11, dimeXof: 0 }, verseXof: 0 }), ligneDuConseil({ moisCourant: '2027-01', dime: ARR11, verseXof: 0 })]);
const V = versementDeLaDime({ branchId: B, mois: '2026-11', dimeXof: 30_000.4, date: '2026-12-01', paroisse: `  ${'P'.repeat(100)} `, moyen: ' Mobile Money ', piece: '', par: 'WhatsApp', le: 'le' });
dit('le versement : un prelevement Dime de la Maison, sous l identifiant du mois, la paroisse bornee, la piece absente non ecrite',
  { id: 'plv-dime-br1-2026-11', branchId: B, date: '2026-12-01', beneficiaire: 'P'.repeat(80), motif: MOTIF_DE_LA_DIME, note: 'Dîme de novembre 2026', amountXof: 30_000, provenance: 'maison',
    dime: { mois: '2026-11', paroisse: 'P'.repeat(80), moyen: 'Mobile Money', par: 'WhatsApp', le: 'le' } },
  V);
dit('... sans paroisse : « Paroisse » ; il se reconnait comme une dime, et acquitte son mois', ['Paroisse', true, '2026-11'],
  [versementDeLaDime({ branchId: B, mois: '2026-11', dimeXof: 1, date: '2026-12-01', par: 'x', le: 'x' }).beneficiaire, estUneDime(V), moisAcquitte(V)]);
dit('la sortie du Coffre : un virement de la reserve, enveloppe Dime, sous l identifiant du mois ; rien quand l enveloppe ne porte rien',
  [{ id: 'cof-dime-br1-2026-11', branchId: B, kind: 'virement', amountXof: 12_000, date: '2026-12-01', bank: 'Paroisse', note: 'Réserve · Dîme · versée (novembre 2026)', origine: 'reserve', enveloppe: 'dime' }, null],
  [sortieDuCoffre({ branchId: B, mois: '2026-11', montantXof: 12_000, date: '2026-12-01' }), sortieDuCoffre({ branchId: B, mois: '2026-11', montantXof: 0, date: '2026-12-01' })]);
dit('ce que l enveloppe porte pour un mois : sa mise de cote moins sa sortie ; ni une autre enveloppe, ni un autre mois ; jamais negatif',
  [18_000, 0],
  [auCoffrePourLeMois([
    { id: idDeLaMiseDeCote(B, '2026-11'), kind: 'depot', amountXof: 30_000, enveloppe: 'dime' },
    { id: idDeLaSortieDuCoffre(B, '2026-11'), kind: 'virement', amountXof: 12_000, enveloppe: 'dime' },
    { id: idDeLaMiseDeCote(B, '2026-10'), kind: 'depot', amountXof: 99_000, enveloppe: 'dime' },
    { id: 'dot-br1-fiscale-2026-11', kind: 'depot', amountXof: 77_000, enveloppe: 'fiscale' },
    { id: idDeLaMiseDeCote(B, '2026-11'), kind: 'depot', amountXof: 5_000, enveloppe: 'reinvestissement' },
  ], B, '2026-11'),
  auCoffrePourLeMois([{ id: idDeLaSortieDuCoffre(B, '2026-11'), kind: 'virement', amountXof: 12_000, enveloppe: 'dime' }], B, '2026-11')]);
dit('ce qui a ete verse pour un mois : le versement du Trone et la dime posee a la main le mois suivant ; ni une offrande, ni une autre maison, ni un autre mois',
  20_000,
  verseePourLeMois([
    { id: 'plv-dime-br1-2026-11', motif: 'Dîme', date: '2026-12-01', amountXof: 15_000, branchId: B, dime: { mois: '2026-11' } },
    { id: 'plv-9', motif: 'Dime', date: '2026-12-04', amountXof: 5_000, branchId: B },
    { id: 'plv-8', motif: 'Offrande', date: '2026-12-04', amountXof: 7_000, branchId: B },
    { id: 'plv-7', motif: 'Dîme', date: '2026-12-04', amountXof: 9_000, branchId: 'br2' },
    { id: 'plv-6', motif: 'Dîme', date: '2026-11-04', amountXof: 3_000, branchId: B },
  ], B, '2026-11'));
const VERSEMENT = { id: idDuVersementDeLaDime(B, '2026-11'), motif: 'Dîme', amountXof: 30_000, provenance: 'maison' as const };
dit('la dime versee n est pas ce que le foyer a pris, ni un ecart de separation (reservee avant la remuneration)',
  [true, 84_000, 20, 84_000],
  [estUnVersementDeDime(VERSEMENT), prisParLeFoyer(DEPENSES, [...PRELEVEMENTS, VERSEMENT], ctx), niveauDeSeparation(DEPENSES, [...PRELEVEMENTS, VERSEMENT], ctx),
    prisParLeFoyer(DEPENSES, [...PRELEVEMENTS, { amountXof: 30_000, motif: 'DÎME' }], ctx)]);

/* ══ 9 ter. LES ENVELOPPES, LA PRÉVISION (lot 2) ═════════════════════════════ */
const ENV = (id: string, rythme: EnveloppeDuFoyer['rythme'], montantXof: number, niveau: Niveau, plus: Partial<EnveloppeDuFoyer> = {}): EnveloppeDuFoyer => ({ id, nom: id, rythme, montantXof, niveau, ...plus });
dit('une enveloppe mensualisee : le mensuel tel quel, l annuel et le saisonnier en douziemes', [50_000, 20_000, 10_000, 0],
  [parMoisDe(ENV('a', 'mensuel-fixe', 50_000, 'essentielle')), parMoisDe(ENV('b', 'mensuel-variable', 20_000, 'equilibre')), parMoisDe(ENV('c', 'annuel', 120_000, 'essentielle')), parMoisDe(ENV('d', 'mensuel-fixe', -5, 'confort'))]);
dit('le motif observe d un prelevement : nomme, l argent de poche de son beneficiaire ; au foyer, son motif ; sinon Divers',
  ['École', 'Argent de poche · J.', 'Divers', 'Nourriture'],
  [motifObserveDuPrelevement({ beneficiaire: 'Foyer', motif: 'École' }), motifObserveDuPrelevement({ beneficiaire: ' J. ', motif: 'Loisirs' }), motifObserveDuPrelevement({}), motifObserveDuPrelevement({ beneficiaire: 'FOYER', motif: ' Nourriture ' })]);
dit('les enveloppes proposees : une par motif observe, au millier, mensuelles variables ; l argent de poche nomme a part ; rien de nul',
  [{ id: 'e0', nom: 'Nourriture', motif: 'Nourriture', rythme: 'mensuel-variable', montantXof: 51_000, niveau: 'essentielle' },
    { id: 'e1', nom: 'Argent de poche · J.', pour: 'J.', rythme: 'mensuel-variable', montantXof: 10_000, niveau: 'equilibre' }],
  enveloppesProposees({ parMotif: [{ motif: 'Nourriture', parMoisXof: 50_600, niveau: 'essentielle' }, { motif: 'Argent de poche · J.', parMoisXof: 9_800, niveau: 'equilibre' }, { motif: 'Loisirs', parMoisXof: 0, niveau: 'confort' }] }, (i) => `e${i}`));
const ENVS = [ENV('Nourriture', 'mensuel-fixe', 60_000, 'essentielle'), ENV('Rentrée', 'annuel', 240_000, 'essentielle', { moisDuGros: [9] }), ENV('Poche', 'mensuel-fixe', 15_000, 'equilibre'), ENV('Vacances', 'saisonnier', 120_000, 'confort', { moisDuGros: [7, 8] })];
dit('les trois niveaux depuis les enveloppes reglees, cumules et mensualises', { essentielleXof: 80_000, equilibreXof: 95_000, confortXof: 105_000 }, niveauxDesEnveloppes(ENVS));
dit('la fiabilite : les mois lus sur trois, la part sure, la tenue de l horizon ; bornee', [95, 32, 51, 0, 60],
  [fiabilite({ moisLus: 3, partSure: 1, tenue: 0.95 }), fiabilite({ moisLus: 1, partSure: 1, tenue: 0.95 }), fiabilite({ moisLus: 3, partSure: 0.6, tenue: 0.85 }), fiabilite({ moisLus: 0, partSure: 1, tenue: 1 }), fiabilite({ moisLus: 9, partSure: 2, tenue: 0.6 })]);
dit('les mois d un horizon, le depart compris ; l annee tourne', [['2026-12', '2027-01', '2027-02'], []], [moisDeLHorizon('2026-12', 3), moisDeLHorizon('x', 3)]);
const PREV = prevision({ depart: '2027-01', besoinParMoisXof: 95_000, enveloppes: ENVS, soutenableParMoisXof: 120_000, dimeParMoisXof: 30_000, moisLus: 3, partSure: 1 });
dit('la prevision : 30 jours, 3, 6, 12 mois ; le besoin et le soutenable multiplies, l ecart, la dime nommee (pas ajoutee), la fiabilite qui tombe',
  [['30j', 95_000, 120_000, 25_000, 30_000, 95], ['3m', 285_000, 360_000, 75_000, 90_000, 85], ['6m', 570_000, 720_000, 150_000, 180_000, 72], ['12m', 1_140_000, 1_440_000, 300_000, 360_000, 60]],
  PREV.map((h) => [h.cle, h.besoinXof, h.soutenableXof, h.ecartXof, h.dimeXof, h.fiabilite]));
dit('... ce qui pese : les gros de l annuel et du saisonnier qui tombent dans l horizon (la rentree en septembre, les vacances en deux fois)',
  [[], [], [{ nom: 'Vacances', montantXof: 60_000, mois: '2027-07' }, { nom: 'Vacances', montantXof: 60_000, mois: '2027-08' }, { nom: 'Rentrée', montantXof: 240_000, mois: '2027-09' }]],
  [PREV[1].gros, PREV[2].gros.filter((g) => g.mois > '2027-06'), PREV[3].gros]);
dit('la part sure : en montant, ce que la direction a tranche ou dont la confiance suffit ; 1 sans rien a lire', [0.5, 1],
  [partSure([D('a', 50_000, { label: 'Pharmacie', avancee: true }), D('b', 50_000, { label: 'Loyer', category: 'Loyer', classement: cl({ destination: 'maison', parQui: 'direction', confiance: 100 }) })], ctx), partSure([], ctx)]);
dit('le chemin du confort : ce qui manque, les charges face a leur repere, ce que les y ramener rendrait',
  [{ manqueXof: 40_000, chargesPct: 55, repere: 45, rendXof: 100_000 }, { manqueXof: 40_000, chargesPct: 40, repere: 45, rendXof: 0 }, { manqueXof: 0, chargesPct: null, repere: 45, rendXof: 0 }],
  [cheminDuConfort({ manqueXof: 40_000, encaisseXof: 1_000_000, chargesXof: 550_000, repereCharges: 45 }), cheminDuConfort({ manqueXof: 40_000, encaisseXof: 1_000_000, chargesXof: 400_000, repereCharges: 45 }),
    cheminDuConfort({ manqueXof: -3, encaisseXof: 0, chargesXof: 10, repereCharges: 45 })]);

/* ══ 10. LE CÂBLAGE ════════════════════════════════════════════════════════ */
const lf = (s: string) => s.replace(/\r\n/g, '\n');
const lis = (f: string) => lf(readFileSync(f, 'utf8'));
const entre = (src: string, nom: string): string | null => {
  const a = src.indexOf(`/* ⟨${nom}⟩ */`);
  const b = src.indexOf(`/* ⟨/${nom}⟩ */`);
  return a >= 0 && b > a ? src.slice(a, b) : null;
};
const pur = lis('src/shared/equilibre-du-dirigeant-pur.ts');
const cloture = lis('supabase/functions/cloture-du-jour/index.ts');
const finance = lis('src/shared/finance.ts');
const foyer = lis('src/shared/foyer.ts');
const auth = lis('src/shared/auth.ts');
const magasin = lis('src/shared/equilibre-du-dirigeant.ts');
const sql = lis('supabase/migrations/0291_l_equilibre_du_dirigeant.sql');
const routes = lis('src/apps/trone/routes/index.tsx');
const ecran = lis('src/apps/trone/routes/finances/Equilibre.tsx');
const phrase = lis('src/shared/depense-en-une-phrase-pur.ts');
const caseP = lis('src/apps/trone/routes/finances/DepenseEnUnePhrase.tsx');
const serveur = lis('scripts/serveur/assistants-maison.ts');

vrai('la regle est pure : aucun import', !/^import /m.test(pur));
const bloc = entre(pur, 'equilibre');
vrai('le bloc ⟨equilibre⟩ de la regle existe et porte tout le module', !!bloc && bloc.length > 2000 && bloc.includes('export const ditLeFoyer'));
vrai('Grenat (cloture-du-jour) porte la copie exacte du bloc', !!bloc && entre(cloture, 'equilibre') === bloc);
/* 16 decembre 2026 (Portes du paiement, A2) : Grenat passe en 2026-12-16-a pour sa regle 6 (le pourboire pose),
   l'equilibre reste en 2026-12-15-d ; la version de la fonction porte au moins celle de la regle. */
vrai('la version de Grenat porte celle de la regle (egale ou plus recente)',
  ((v) => v.length === 12 && v >= VERSION_DE_L_EQUILIBRE)(cloture.match(/\nconst VERSION = '([^']+)';/)?.[1] ?? ''));
vrai('Grenat classe a la cloture des depenses : la proposition de la regle, signee Grenat, ecrite sous condition updated_at inchange, et seulement elle',
  /classementPropose\(\{[\s\S]*?parQui: 'Grenat' \}\);/.test(cloture)
  && /from\('expenses'\)\.update\(\{ data: \{ \.\.\.d, classement: proposition \} \}\)\.eq\('id', l\.id\)\.eq\('updated_at', l\.updated_at\)/.test(cloture)
  && (cloture.match(/from\('expenses'\)\s*\.\s*(insert|update|upsert|delete)\(/g) ?? []).length === 1);
vrai('Grenat ne classe que ce qui ne l est pas, jamais une refusee, jamais sans repere de version, et rien a l essai',
  /if \(d\.classement && typeof d\.classement === 'object'\) continue;/.test(cloture)
  && /etat === 'refusee'\) continue;/.test(cloture)
  && /if \(!l\.updated_at\) \{ passes\.push/.test(cloture)
  && /if \(essai\) \{ faits\.push\(\{ genre: 'classer-la-depense'[^\n]*continue; \}\n\s+const \{ data: ecrit \} = await sb\.from\('expenses'\)\.update/.test(cloture));
vrai('Grenat ne classe qu a la cloture des depenses (19 h), jamais au matin ni a la caisse, avec les caisses de la maison',
  cloture.includes('const classeAujourdhui = !matin && !caisse && ici.heure === heureDesDepenses;') && cloture.includes('caissesLues.filter((c) => c.branchId === branche)'));
vrai('Grenat lit les caisses et le document de l equilibre (les regles apprises) avant de classer',
  cloture.includes("from('cashboxes').select('id, branch_id, data')") && cloture.includes(".eq('key', CLE_DE_L_EQUILIBRE)"));
vrai('la depense porte son classement (finance.ts), venu de la regle',
  finance.includes("import { partMaisonRetenue, type Classement } from './equilibre-du-dirigeant-pur';") && /^\s+classement\?: Classement;$/m.test(finance));
vrai('le prelevement du foyer porte d ou vient l argent et la phrase qui l a dit (foyer.ts)',
  /^\s+provenance\?: 'maison' \| 'perso' \| 'foyer';$/m.test(foyer) && /^\s+phrase\?: string;$/m.test(foyer));
vrai('le document de l equilibre s efface a la deconnexion (SENSITIVE_KEYS)',
  /SENSITIVE_KEYS[\s\S]*?'mnd_equilibre_du_dirigeant',[\s\S]*?\]/.test(auth));
vrai('le magasin : la cle en toutes lettres, liee au document',
  magasin.includes("createStore<EquilibreDuDirigeant>('mnd_equilibre_du_dirigeant', EQUILIBRE_PAR_DEFAUT)") && magasin.includes('bindDocument(equilibreStore, CLE_DE_L_EQUILIBRE)'));
vrai('0291 : la cle du souverain, une regle restrictive, le souverain seul, en lecture comme en ecriture',
  sql.includes("select array['mnd_equilibre_du_dirigeant']::text[]") && sql.includes('create or replace function public.cles_du_souverain()')
  && sql.includes('create policy docs_souverain_seul on public.documents') && /\n\s+as restrictive\n/.test(sql)
  && (sql.match(/or public\.is_souverain\(\)\)/g) ?? []).length === 2 && !sql.includes('est_direction'));
vrai('l ecran L equilibre est au registre, reserve au souverain', /\{ path: '\/equilibre', label: 'L’équilibre', icon: \w+, Component: lazy\(\(\) => import\('\.\/finances\/Equilibre'\)\) \}/.test(routes)
  && /export const ROUTES_SOUVERAIN = \[[^\]]*'\/equilibre'/.test(routes));
vrai('la reunion L equilibre absorbe Le foyer et Le compte courant',
  /\{ hote: '\/equilibre', titre: 'L’équilibre', onglets: \[[^\]]*\{ path: '\/salon-foyer'[^\]]*\{ path: '\/compte-courant'/.test(routes));
vrai('l ecran se ferme a qui n est pas souverain', /const souverain = tete\?\.role === 'souverain';/.test(ecran) && /if \(!souverain\) \{/.test(ecran) && ecran.includes("import { useMaTete } from '../../../../shared/auth';"));
vrai('l ecran lit le document (useEquilibre) et la regle', ecran.includes("import { useEquilibre } from '../../../../shared/equilibre-du-dirigeant';")
  && /from '\.\.\/\.\.\/\.\.\/\.\.\/shared\/equilibre-du-dirigeant-pur';/.test(ecran) && ['ordreDeRepartition', 'chargesReelles', 'ligneAClasser', 'classementTranche', 'regleApprise', 'besoinObserve'].every((f) => ecran.includes(f)));
vrai('la phrase lit le foyer avec la regle (lectureDuFoyer) ; l equipe, les seuls mots surs',
  phrase.includes("from './equilibre-du-dirigeant-pur'") && phrase.includes('lectureDuFoyer(phrase, ctx.regles ?? [], { seulementSur: !ctx.foyerAccepte })'));
vrai('la case : le souverain seul accepte le foyer, et le dit a la lecture', /const foyerAccepte = [^;\n]*'souverain'/.test(caseP) && /\n\s+foyerAccepte,\n/.test(caseP));
const hap = caseP.match(/id: `hap-\$\{p\.id\}`[\s\S]*?\};/)?.[0] ?? '';
vrai('le prelevement pris sur une caisse de la Maison sort sans fiche (pas une dette au Compte courant), au libelle neutre',
  hap.length > 0 && !hap.includes('staffId') && hap.includes("label: 'Prélèvement de la direction'") && !caseP.includes("'Prélèvement du foyer'"));
vrai('Opale refuse le foyer sur les seuls mots surs', /motifDuFoyerDesMots\(motsDuFoyer\([^\n]*\), \{ seulementSur: true \}\)/.test(serveur));
vrai('l ecran : le miroir porte son nom, le besoin le saute, la part retenue compte',
  ecran.includes('const idPlv = idDuMiroir(e.id);') && ecran.includes("if (p.branchId !== o.branchId || estUnMiroir(p.id) || estUneDime(p)) continue;") && ecran.includes('const part = 1 - partMaisonRetenue(c);')
  && ecran.includes('motif: motifObserveDuPrelevement(p),'));
vrai('l ecran n ecrit rien avant que le document et les registres soient descendus',
  ecran.includes('documentDescendu(CLE_DE_L_EQUILIBRE)') && ecran.includes('if (!souverain || !moisEnCours || !descendu) return;')
  && ecran.includes('if (!x || !descendu) return;') && ecran.includes('if (tauxSaisi === null || !descendu) return;'));

/* ══ 10 bis. LE CÂBLAGE DU LOT 2 : la dîme, le rappel, la Synthèse ═════════ */
const dimeP = lis('src/shared/la-dime-pur.ts');
const webhook = lis('supabase/functions/whatsapp-webhook/index.ts');
const conseilS = lis('scripts/serveur/conseil-du-matin.ts');
const conseilB = lis('supabase/functions/conseil-du-matin/index.ts');
const conseilP = lis('src/shared/conseil-du-matin-pur.ts');
const conseilE = lis('src/apps/trone/routes/pilotage/ConseilDuMatin.tsx');
const salon = lis('src/apps/trone/routes/finances/SalonFoyer.tsx');
const synthese = lis('src/apps/trone/routes/finances/Synthese.tsx');
const panneau = lis('src/apps/trone/routes/finances/EquilibreDime.tsx');
const enveloppesE = lis('src/apps/trone/routes/finances/EquilibreEnveloppes.tsx');
const blocDime = entre(dimeP, 'dime');
vrai('la regle de la dime est pure : aucun import', !/^import /m.test(dimeP));
vrai('le bloc ⟨dime⟩ porte toute la regle, et Grenat (cloture-du-jour) en porte la copie exacte',
  !!blocDime && blocDime.includes('export function etatDeLaDime') && blocDime.includes('export const verseePourLeMois') && entre(cloture, 'dime') === blocDime);
const partDime = cloture.slice(cloture.indexOf('/* ══ LA DÎME DU 1er'), cloture.indexOf('/* LA CLÉ COMPARÉE SANS RIEN LAISSER FUIR'));
const premier = partDime.slice(partDime.indexOf('async function laDimeDuPremier'), partDime.indexOf('async function laDimeVersee'));
const versee = partDime.slice(partDime.indexOf('async function laDimeVersee'));
vrai('Grenat ne parle qu au souverain : ses comptes, puis leurs numeros ; le toucher venu d un autre numero ne note rien',
  partDime.includes("from('staff').select('name').eq('role', 'souverain')") && /souverains\.some\(\(x\) => cleDuNumero\(x\.numero\) === cleDuNumero\(numero\)\)\) \{[^\n]*return \{ ok: false, code: 'pas-le-souverain' \}; \}/.test(versee)
  && versee.indexOf('pas-le-souverain') < versee.indexOf("from('prelevements').insert")
  && premier.includes('for (const s of await lesNumerosDuSouverain(sb)) {')
  && (partDime.match(/envoieDeLaDime\(meta, \{\s*to: [\w.]+/g) ?? []).length === 3
  && (partDime.match(/envoieDeLaDime\(meta, \{\s*to: [\w.]+/g) ?? []).every((x) => /to: (s\.numero|numero)$/.test(x))
  && (cloture.match(/graph\.facebook\.com/g) ?? []).length === 1 && partDime.includes('graph.facebook.com'));
vrai('le fil de WhatsApp ne garde que la trace neutre (le gerant le lit) : chaque trace est l une des deux phrases de la regle',
  (partDime.match(/laTraceNeutre\(sb, [^)]*\)/g) ?? []).length === 2
  && (partDime.match(/laTraceNeutre\(sb, [^)]*\)/g) ?? []).every((x) => /TRACE_DU_RAPPEL|TRACE_DE_LA_REPONSE/.test(x))
  && (partDime.match(/from\('messages_wa'\)\.(upsert|insert|update)/g) ?? []).length === 1);
vrai('la notification est celle de la regle, au souverain seul (to-staff)', premier.includes('previensLeSouverain(sb, url, service, NOTIFICATION_DU_RAPPEL)')
  && partDime.includes("from('staff').select('user_id').eq('role', 'souverain')") && partDime.includes("mode: 'to-staff'"));
vrai('le rappel se marque au document AVANT de partir, et toute ecriture du document est sous condition (updated_at)',
  premier.includes('rappelAFaire({ moisCourant, jour: ici.jour, heure: ici.heure, dime, verseXof: verse })')
  && premier.indexOf('avecLeRappel(') > 0 && premier.indexOf('avecLeRappel(') < premier.indexOf('envoieDeLaDime(') && premier.includes(".eq('key', CLE_DE_L_EQUILIBRE).eq('updated_at', version)")
  && (premier.match(/from\('documents'\)\.(update|upsert|insert)/g) ?? []).length === 1);
vrai('le rappel ne rend que des marques, jamais un montant (le journal de la fonction)', !/return \{[^\n]*Xof/.test(premier) && !/return \{[^\n]*Xof/.test(versee));
vrai('dans la fenetre, le toucher Versee ; hors fenetre, le modele (WA_TEMPLATE_DIME) ; sans modele, rien',
  premier.includes('reply: { id: idDuBoutonVersee(branchId, mois), title: BOUTON_VERSEE }') && premier.includes('components: composantsDuRappel(')
  && partDime.includes("Deno.env.get('WA_TEMPLATE_DIME')") && /\} else if \(meta\.modele\) \{/.test(premier));
vrai('la dime passe a chaque heure, jamais au caissier ni a l essai, et sa panne ne retient pas la cloture',
  /if \(!caisse && !essai\) \{\n\s+try \{ dis\('dîme', await laDimeDuPremier\(sb, url, service, ici, maintenantMs\)\); \}\n\s+catch \(e\)/.test(cloture));
vrai('le toucher Versee n entre que par la cle du cron (le webhook), et s ecrit sous ses identifiants du mois',
  /if \(corps\.geste === 'dime-versee'\) \{\n\s+if \(porte !== 'cron'\) return json\(/.test(cloture)
  && versee.includes('versementDeLaDime(') && versee.includes("from('prelevements').insert({ id: v.id,") && versee.includes('sortieDuCoffre(') && versee.includes("from('coffre_movements').insert({ id: sortie.id,")
  && versee.includes('Math.min(auCoffre, reste)'));
vrai('le webhook : le meme prefixe que la regle ; le toucher ni a l automate ni a l alerte ; relaye a cloture-du-jour avec la cle service',
  webhook.includes(`const PREFIXE_DU_BOUTON_VERSEE = '${PREFIXE_DU_BOUTON_VERSEE}';`)
  && webhook.includes('if (estLeBoutonDeLaDime(e.bouton?.id)) continue;') && webhook.includes('      const arrivees: Arrivee[] = entrants\n        .filter((e) => !estLeBoutonDeLaDime(e.bouton?.id))\n')
  && /functions\/v1\/cloture-du-jour[\s\S]{0,400}body: JSON\.stringify\(\{ geste: 'dime-versee', id, numero: e\.numero \}\)/.test(webhook));
vrai('la version du webhook, publique, ne dit pas la dime', !/d[iî]me(?!-versee)/i.test(webhook.match(/const VERSION = '[^']*'/)?.[0] ?? 'dime'));
vrai('le Conseil du matin : la ligne de la regle, lue au serveur et au bundle, ecrite telle quelle, montree a l ecran',
  conseilS.includes('ligneDuConseil(') && conseilB.includes(`var LIGNE_DU_CONSEIL = "${LIGNE_DU_CONSEIL}";`)
  && conseilP.includes('engagement: f.engagementDuPremier || null,') && conseilE.includes('{p.engagement && <p className="cdm-revue">{p.engagement}</p>}'));
vrai('Le foyer ne compte pas la dime dans ce qui a ete preleve', salon.includes("p.provenance === 'perso' || estUneDime(p) ? s : s + p.amountXof"));
vrai('l enveloppe Dime : son nom au Coffre, hors de l epargne du Partage et hors du « non flechee »',
  foyer.includes("  dime: 'Dîme',") && foyer.includes("(env ? m.enveloppe === env : m.enveloppe !== 'dime')") && finance.includes("&& m.enveloppe !== 'dime')")
  && finance.includes("enveloppe?: 'reinvestissement' | 'fiscale' | 'dime';"));
vrai('une depense mixte ne pese que sa part Maison : la Synthese, les depenses du mois, le Partage',
  /export const partDeCharge = [^\n]*\n\s+e\.horsMaison \? 0 : e\.classement && e\.classement\.destination \? partMaisonRetenue\(e\.classement\) : 1;/.test(finance)
  && finance.includes('.filter((e) => e.branchId === branchId && !e.stopped && porteUneCharge(e))') && finance.includes('return s + chargeDe(e) * occ;')
  && synthese.includes('{ occurrences: expenseOccurrences, total: chargeDe, estUneCharge: porteUneCharge }') && synthese.includes('porteUneCharge(e)) ajoute(cats, e.category || \'Sans catégorie\', chargeDe(e));')
  && foyer.includes('porteUneCharge(e))\n    .reduce((s, e) => s + chargeDe(e) * occurrencesDepuis(e, mk, debut), 0);'));
vrai('le panneau de la dime : arreter (la direction, la maison), mettre de cote (enveloppe Dime, l identifiant du mois), noter versee (la regle), sortir du Coffre ce qu il porte, pas plus',
  panneau.includes("par: 'direction', branchId,") && panneau.includes('const id = idDeLaMiseDeCote(branchId, mk);') && panneau.includes("origine: 'reserve', enveloppe: 'dime',")
  && panneau.includes('const ligne = versementDeLaDime({') && panneau.includes('montantXof: Math.min(dot?.amountXof ?? 0, total)') && panneau.includes('if (!descendu || mk >= moisCourant) return;')
  && panneau.includes('if (!descendu || !(e.aMettreDeCoteXof > 0)) return;') && panneau.includes('if (!descendu || !ouvert || !montantValide) return;'));
vrai('les offrandes a part de la dime', panneau.includes('estUneOffrande(p)') && panneau.includes('estUneDime(p)'));
vrai('les enveloppes : proposees par la regle, ecrites au document, l argent de poche nomme', enveloppesE.includes('enveloppesProposees(') && enveloppesE.includes('niveauxDesEnveloppes(')
  && /setDoc\(\(prev\) => \(\{ \.\.\.prev, enveloppes:/.test(enveloppesE));
vrai('l ecran : le panneau, les enveloppes, la prevision ; la dime estimee porte sa maison ; la dime a regler en tete',
  ecran.includes("import { LaDime } from './EquilibreDime';") && ecran.includes("import { EnveloppesDuFoyer } from './EquilibreEnveloppes';")
  && ecran.includes('<LaDime ') && ecran.includes('<EnveloppesDuFoyer ') && ecran.includes('prevision({') && ecran.includes('cheminDuConfort({')
  && ecran.includes("taux, new Date().toISOString(), 'direction'), branchId: branch.id };") && ecran.includes('{dimeARegler && (')
  && ecran.includes("caisses.filter((c) => c.role !== 'foyer' && !c.horsBilan)"));
console.log(`\n${n - ko} OK, ${ko} ECHEC.`);
if (ko) console.log(`\n${ko} controle(s) en echec.`);
else console.log('\nL equilibre du dirigeant tient : d ou vient l argent, ou il va, la dime avant la remuneration.');
