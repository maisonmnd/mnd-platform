import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* L'EQUILIBRE DU DIRIGEANT, EPROUVE (15 decembre 2026).
   `node scripts/verifie-l-equilibre-du-dirigeant.mjs` lance le harnais ;
   `--prouve` le relance sur chaque panne ci-dessous, et chaque panne doit le
   faire crier. Meme facture que verifie-les-depenses-preparees : les pannes
   de la regle vivent dans la memoire du bundle, celles des fichiers que le
   harnais LIT dans un depot fantome ; l'empreinte de chaque fichier est
   comparee avant et apres. A ne lancer que dans un arbre a soi. */

const racine = path.resolve(import.meta.dirname, '..');
const P = 'src/shared/equilibre-du-dirigeant-pur.ts';
const CLOTURE = 'supabase/functions/cloture-du-jour/index.ts';
const FINANCE = 'src/shared/finance.ts';
const FOYER = 'src/shared/foyer.ts';
const AUTH = 'src/shared/auth.ts';
const MAGASIN = 'src/shared/equilibre-du-dirigeant.ts';
const SQL = 'supabase/migrations/0291_l_equilibre_du_dirigeant.sql';
const ROUTES = 'src/apps/trone/routes/index.tsx';
const ECRAN = 'src/apps/trone/routes/finances/Equilibre.tsx';
const PHRASE = 'src/shared/depense-en-une-phrase-pur.ts';
const CASE = 'src/apps/trone/routes/finances/DepenseEnUnePhrase.tsx';
const SERVEUR = 'scripts/serveur/assistants-maison.ts';
/* Lot 2 (meme jour). */
const DIME = 'src/shared/la-dime-pur.ts';
const WEBHOOK = 'supabase/functions/whatsapp-webhook/index.ts';
const CONSEIL_S = 'scripts/serveur/conseil-du-matin.ts';
const CONSEIL_B = 'supabase/functions/conseil-du-matin/index.ts';
const CONSEIL_P = 'src/shared/conseil-du-matin-pur.ts';
const CONSEIL_E = 'src/apps/trone/routes/pilotage/ConseilDuMatin.tsx';
const SALON = 'src/apps/trone/routes/finances/SalonFoyer.tsx';
const SYNTHESE = 'src/apps/trone/routes/finances/Synthese.tsx';
const PANNEAU = 'src/apps/trone/routes/finances/EquilibreDime.tsx';
const ENVELOPPES = 'src/apps/trone/routes/finances/EquilibreEnveloppes.tsx';
/* Tout ce que le harnais LIT (readFileSync). */
const LUS = [P, CLOTURE, FINANCE, FOYER, AUTH, MAGASIN, SQL, ROUTES, ECRAN, PHRASE, CASE, SERVEUR,
  DIME, WEBHOOK, CONSEIL_S, CONSEIL_B, CONSEIL_P, CONSEIL_E, SALON, SYNTHESE, PANNEAU, ENVELOPPES];

const PANNES = [
  /* La regle. */
  { nom: 'le taux hors bornes passe', fichier: P, avant: 'const t = Number(', apres: 'const t = 150 + 0 * Number(' },
  { nom: 'le salon ne l emporte plus sur le marche', fichier: P, avant: "if (mots.some((m) => MOTS_DE_LA_MAISON.has(m) && m !== 'maison')) return null;", apres: '' },
  { nom: 'l equipe entend aussi les mots probables', fichier: P, avant: 'if (o.seulementSur && !l.sur) continue;', apres: '' },
  { nom: 'la regle la plus precise ne passe plus devant', fichier: P, avant: '.sort((a, b) => b.mots.length - a.mots.length || String(b.apprisLe).localeCompare(String(a.apprisLe)));', apres: '.sort(() => 0);' },
  { nom: 'l avance de sa poche devient la Maison', fichier: P, avant: "if (e.avancee) return 'perso';", apres: '' },
  { nom: 'la caisse du foyer devient la Maison', fichier: P, avant: "if (c && (c.role === 'foyer' || c.horsBilan)) return 'foyer';", apres: '' },
  { nom: '« hors Maison » oublie', fichier: P, avant: 'if (e.horsMaison) {', apres: 'if (false) {' },
  { nom: 'la regle apprise se tait', fichier: P, avant: 'const regle = regleQuiParle(e.label, ctx.regles);', apres: 'const regle = null;' },
  { nom: 'un mot probable compte comme sur', fichier: P, avant: "confiance: foyer.sur || provenance === 'foyer' ? 82 : 60 }", apres: 'confiance: 82 }' },
  { nom: 'le marche de la caisse du foyer reste a trancher', fichier: P, avant: "confiance: foyer.sur || provenance === 'foyer' ? 82 : 60 }", apres: 'confiance: foyer.sur ? 82 : 60 }' },
  { nom: 'un mot mixte compte pour la Maison', fichier: P, avant: 'const mixte = motifMixteDesMots(mots);', apres: 'const mixte = null;' },
  { nom: 'Divers passe pour une categorie connue', fichier: P, avant: "&& aPlat(e.category) !== 'divers';", apres: ';' },
  { nom: 'des parts qui ne font pas cent passent', fichier: P, avant: '.reduce((s, p) => s + p.pct, 0) === 100', apres: '.reduce((s, p) => s + p.pct, 0) > 0' },
  { nom: 'une proposition incertaine sort des charges', fichier: P, avant: "c.parQui !== 'direction' && !(c.confiance >= CONFIANCE_SUFFISANTE) ? 1 : partMaison(c);", apres: 'partMaison(c);' },
  { nom: 'le miroir se compte deux fois au pris', fichier: P, avant: '.filter((p) => !estUnMiroir(p.id) && p.provenance', apres: '.filter((p) => p.provenance' },
  { nom: 'le miroir se compte deux fois a la separation', fichier: P, avant: 'if (estUnMiroir(p.id) || estUnVersementDeDime(p)) continue;', apres: 'if (estUnVersementDeDime(p)) continue;' },
  { nom: 'le pris compte l argent de sa poche', fichier: P, avant: "    if (c.provenance !== 'maison') return s;\n", apres: '' },
  { nom: 'la direction tranche sans confiance pleine', fichier: P, avant: "    parQui: 'direction',\n    le: maintenant,\n    confiance: 100,", apres: "    parQui: 'direction',\n    le: maintenant,\n    confiance: 90," },
  { nom: 'le tranche oublie l ancien', fichier: P, avant: '...(avant ? { avant: { provenance: avant.provenance,', apres: '...(false ? { avant: { provenance: avant.provenance,' },
  { nom: 'on apprend une regle de la Maison', fichier: P, avant: "  if (c.destination === 'maison') return null;\n", apres: '' },
  { nom: 'la regle apprise garde les nombres', fichier: P, avant: ' && !/^\\d+$/.test(m)', apres: '' },
  { nom: 'deux regles des memes mots', fichier: P, avant: "return [...regles.filter((x) => x.mots.join(' ') !== cle), r];", apres: 'return [...regles, r];' },
  { nom: 'la ligne tranchee se redemande', fichier: P, avant: "  if (c.parQui === 'direction') return null;\n  if (c.destination === 'mixte'", apres: "  if (c.destination === 'mixte'" },
  { nom: 'la dime d un mois en perte', fichier: P, avant: 'resultatReelXof > 0 && taux > 0 ?', apres: 'taux > 0 ?' },
  { nom: 'la dime apres La Cour et Le Grenier', fichier: P, avant: 'const solde = Math.max(0, resultat - dime);', apres: 'const solde = Math.max(0, resultat);' },
  { nom: 'la remuneration peut etre negative', fichier: P, avant: 'const soutenable = Math.max(0, solde - cour - grenier - tenue);', apres: 'const soutenable = solde - cour - grenier - tenue;' },
  { nom: 'une estimee remplace une arretee', fichier: P, avant: "if (ancienne && ancienne.etat === 'arretee' && d.etat === 'estimee') return [...dimes];", apres: '' },
  { nom: 'le besoin compte un mois non clos', fichier: P, avant: '      if (!gardes.has(l.mois)) continue;\n', apres: '' },
  { nom: 'le confort ne comprend plus l equilibre', fichier: P, avant: "const confort = equilibre + somme((x) => x === 'confort');", apres: "const confort = somme((x) => x === 'confort');" },
  { nom: 'l equipe entend les regles de la direction', fichier: P, avant: 'const regle = o.seulementSur ? null : regleQuiParle(phrase, regles);', apres: 'const regle = regleQuiParle(phrase, regles);' },
  { nom: '« de ma poche » se perd', fichier: P, avant: "/\\b(ma poche|de ma poche|mon argent|momo perso|momo prive|perso|prive|privee)\\b/.test(p) ? 'perso'", apres: "false ? 'perso'" },
  /* Les fichiers que le harnais lit. */
  { nom: 'Grenat n a plus la copie de la regle', fichier: CLOTURE, avant: 'return Math.round(desDepenses + desPrelevements);', apres: 'return Math.round(desDepenses);', disque: true },
  { nom: 'Grenat ecrit sans condition', fichier: CLOTURE, avant: ".eq('id', l.id).eq('updated_at', l.updated_at).select('id');", apres: ".eq('id', l.id).select('id');", disque: true },
  { nom: 'Grenat reclasse une depense classee', fichier: CLOTURE, avant: "          if (d.classement && typeof d.classement === 'object') continue;\n", apres: '', disque: true },
  { nom: 'Grenat classe une refusee', fichier: CLOTURE, avant: "          if ((d.validation as { etat?: string } | null | undefined)?.etat === 'refusee') continue;\n", apres: '', disque: true },
  { nom: 'Grenat ecrit a l essai', fichier: CLOTURE, avant: "if (essai) { faits.push({ genre: 'classer-la-depense'", apres: "if (false) { faits.push({ genre: 'classer-la-depense'", disque: true },
  { nom: 'Grenat classe au matin', fichier: CLOTURE, avant: 'const classeAujourdhui = !matin && !caisse && ici.heure === heureDesDepenses;', apres: 'const classeAujourdhui = !caisse;', disque: true },
  { nom: 'Grenat lit les caisses de toutes les maisons', fichier: CLOTURE, avant: 'caissesLues.filter((c) => c.branchId === branche)', apres: 'caissesLues', disque: true },
  { nom: 'la depense perd son classement', fichier: FINANCE, avant: '  classement?: Classement;\n', apres: '', disque: true },
  { nom: 'le prelevement perd sa provenance', fichier: FOYER, avant: "provenance?: 'maison' | 'perso' | 'foyer';", apres: 'provenance?: string;', disque: true },
  { nom: 'le document reste sur le poste a la deconnexion', fichier: AUTH, avant: "'mnd_equilibre_du_dirigeant',", apres: '', disque: true },
  { nom: 'le magasin change de cle', fichier: MAGASIN, avant: "createStore<EquilibreDuDirigeant>('mnd_equilibre_du_dirigeant',", apres: "createStore<EquilibreDuDirigeant>('mnd_equilibre',", disque: true },
  { nom: '0291 : la regle devient permissive', fichier: SQL, avant: '  as restrictive\n', apres: '  as permissive\n', disque: true },
  { nom: '0291 : le gerant lit le document', fichier: SQL, avant: '  using (not (key = any(public.cles_du_souverain())) or public.is_souverain())\n', apres: '  using (not (key = any(public.cles_du_souverain())) or public.est_direction())\n', disque: true },
  { nom: 'l ecran sort de la liste du souverain', fichier: ROUTES, avant: "export const ROUTES_SOUVERAIN = ['/salon-foyer', '/equilibre', ", apres: "export const ROUTES_SOUVERAIN = ['/salon-foyer', ", disque: true },
  { nom: 'l ecran s ouvre a tous', fichier: ECRAN, avant: '  if (!souverain) {\n', apres: '  if (false) {\n', disque: true },
  { nom: 'la dime s ecrit avant la descente du document', fichier: ECRAN, avant: 'if (!souverain || !moisEnCours || !descendu) return;', apres: 'if (!souverain || !moisEnCours) return;', disque: true },
  { nom: 'le classement s ecrit avant la descente', fichier: ECRAN, avant: 'if (!x || !descendu) return;', apres: 'if (!x) return;', disque: true },
  { nom: 'le miroir perd son nom', fichier: ECRAN, avant: 'const idPlv = idDuMiroir(e.id);', apres: 'const idPlv = `plv-${e.id}`;', disque: true },
  { nom: 'le besoin compte le miroir', fichier: ECRAN, avant: '|| estUnMiroir(p.id) || estUneDime(p)) continue;', apres: '|| estUneDime(p)) continue;', disque: true },
  { nom: 'le besoin retire une proposition incertaine', fichier: ECRAN, avant: 'const part = 1 - partMaisonRetenue(c);', apres: 'const part = 1 - partMaison(c);', disque: true },
  { nom: 'la phrase de l equipe entend tout le foyer', fichier: PHRASE, avant: ', { seulementSur: !ctx.foyerAccepte })', apres: ')', disque: true },
  { nom: 'le prelevement devient une dette au Compte courant', fichier: CASE, avant: "label: 'Prélèvement de la direction', amountXof: p.amountXof, cashbox: lecture.caisse,", apres: "label: 'Prélèvement de la direction', amountXof: p.amountXof, cashbox: lecture.caisse, staffId: maFiche?.id,", disque: true },
  { nom: 'Opale refuse le marche du salon', fichier: SERVEUR, avant: ', { seulementSur: true });', apres: ');', disque: true },
  /* Lot 2 · la regle de la dime (en memoire). */
  { nom: 'Dimanche passe pour une dime', fichier: DIME, avant: "aPlatDime(p.motif) === 'dime'", apres: "aPlatDime(p.motif).startsWith('dim')" },
  { nom: 'une donation passe pour une offrande', fichier: DIME, avant: 'quete)\\b/.test', apres: 'quete)/.test' },
  { nom: 'le mois d avant est le mois meme', fichier: DIME, avant: 'const d = new Date(Date.UTC(y, m - 2, 1));', apres: 'const d = new Date(Date.UTC(y, m - 1, 1));' },
  { nom: 'le versement a la main acquitte son propre mois', fichier: DIME, avant: "moisPrecedent(String(p.date ?? '').slice(0, 7));", apres: "String(p.date ?? '').slice(0, 7);" },
  { nom: 'un nouvel arret efface l ancien', fichier: DIME, avant: "...(prec && prec.etat === 'arretee'", apres: '...(false' },
  { nom: 'l arret oublie le rappel parti', fichier: DIME, avant: '    ...(prec?.rappelLe ? { rappelLe: prec.rappelLe } : {}),\n', apres: '' },
  { nom: 'l arret du 1er rearrete une arretee', fichier: DIME, avant: "if (!mois || !d || d.etat !== 'estimee') return null;", apres: 'if (!mois || !d) return null;' },
  { nom: 'le mois qui court passe pour clos', fichier: DIME, avant: 'if (o.mois >= o.moisCourant)', apres: 'if (o.mois > o.moisCourant)' },
  { nom: 'le Coffre ne retient rien de la mise de cote', fichier: DIME, avant: 'const aMettreDeCoteXof = Math.max(0, resteXof - Math.max(0, Math.round(o.auCoffreXof)));', apres: 'const aMettreDeCoteXof = resteXof;' },
  { nom: 'le rappel part avant 7 h', fichier: DIME, avant: 'if (o.heure < HEURE_DU_RAPPEL || o.heure >= HEURE_LIMITE_DU_RAPPEL) return false;', apres: 'if (o.heure >= HEURE_LIMITE_DU_RAPPEL) return false;' },
  { nom: 'le rappel part deux fois', fichier: DIME, avant: ' && !d.rappelLe && ', apres: ' && ' },
  { nom: 'le rappel part le jour d un arret a l ecran', fichier: DIME, avant: "const avantAujourdhui = d.arreteePar === 'Grenat' || jourDeLArret(d.arreteeLe) < String(o.jour);", apres: 'const avantAujourdhui = true;' },
  { nom: 'le jour de l arret lu en UTC', fichier: DIME, avant: 'jourDeLArret(d.arreteeLe) < String(o.jour)', apres: "String(d.arreteeLe ?? '').slice(0, 10) < String(o.jour)" },
  { nom: 'le jour de l arret sans le decalage de Cotonou', fichier: DIME, avant: 'new Date(t + 3_600_000).toISOString()', apres: 'new Date(t).toISOString()' },
  { nom: 'l arret de Grenat attend le lendemain', fichier: DIME, avant: "d.arreteePar === 'Grenat' || jourDeLArret(d.arreteeLe", apres: "jourDeLArret(d.arreteeLe" },
  { nom: 'Grenat rappelle sans dire le jour', fichier: CLOTURE, avant: 'rappelAFaire({ moisCourant, jour: ici.jour, heure: ici.heure,', apres: "rappelAFaire({ moisCourant, jour: '9999-12-31', heure: ici.heure,", disque: true },
  { nom: 'le rappel part une fois versee', fichier: DIME, avant: ' && Math.round(o.verseXof) < d.dimeXof;', apres: ';' },
  { nom: 'le toucher lit une maison a deux-points', fichier: DIME, avant: '([A-Za-z0-9_-]{1,80})', apres: '([A-Za-z0-9_:-]{1,80})' },
  { nom: 'la trace du fil dit la dime', fichier: DIME, avant: "export const TRACE_DU_RAPPEL = 'Un engagement du 1er à honorer (le détail au Trône, réservé au souverain).';", apres: "export const TRACE_DU_RAPPEL = 'La dîme du mois est arrêtée.';" },
  { nom: 'la notification dit le chiffre', fichier: DIME, avant: "corps: 'À honorer : Finances › L’équilibre.' }", apres: "corps: 'À honorer : 30 000 F.' }" },
  { nom: 'la ligne du Conseil reste une fois versee', fichier: DIME, avant: 'return Math.round(o.verseXof) < d.dimeXof ? LIGNE_DU_CONSEIL : null;', apres: 'return LIGNE_DU_CONSEIL;' },
  { nom: 'le versement sans l identifiant du mois', fichier: DIME, avant: '    id: idDuVersementDeLaDime(o.branchId, o.mois),\n', apres: '    id: `plv-${o.mois}`,\n' },
  { nom: 'la sortie du Coffre a zero s ecrit', fichier: DIME, avant: '  if (!(montant > 0)) return null;\n', apres: '' },
  { nom: 'l enveloppe compte une autre enveloppe', fichier: DIME, avant: "    if (l.enveloppe !== 'dime') continue;\n", apres: '' },
  { nom: 'l enveloppe devient negative', fichier: DIME, avant: '  return Math.max(0, n);\n}', apres: '  return n;\n}' },
  { nom: 'une offrande se compte comme versee', fichier: DIME, avant: '&& estUneDime(p) && moisAcquitte(p) === mois)', apres: '&& moisAcquitte(p) === mois)' },
  { nom: 'une autre maison se compte comme versee', fichier: DIME, avant: '(p.branchId === undefined || p.branchId === branchId) && ', apres: '' },
  /* Lot 2 · l'equilibre (en memoire). */
  { nom: 'la dime versee se compte au pris', fichier: P, avant: "&& p.provenance !== 'foyer' && !estUnVersementDeDime(p))", apres: "&& p.provenance !== 'foyer')" },
  { nom: 'la dime versee se compte a la separation', fichier: P, avant: 'if (estUnMiroir(p.id) || estUnVersementDeDime(p)) continue;', apres: 'if (estUnMiroir(p.id)) continue;' },
  { nom: 'l annuel ne se mensualise pas', fichier: P, avant: "return e.rythme === 'annuel' || e.rythme === 'saisonnier' ? Math.round(m / 12) : m;", apres: 'return m;' },
  { nom: 'l argent de poche se fond dans son motif', fichier: P, avant: "return b && aPlat(b) !== 'foyer' ?", apres: 'return false ?' },
  { nom: 'la fiabilite ne tombe pas avec l horizon', fichier: P, avant: 'Math.max(0, Math.min(1, o.tenue))', apres: '1' },
  { nom: 'le gros de l annuel ne pese pas', fichier: P, avant: "if (e.rythme !== 'annuel' && e.rythme !== 'saisonnier') continue;", apres: 'continue;' },
  { nom: 'la dime s ajoute au besoin', fichier: P, avant: 'ecartXof: soutenable - besoin,', apres: 'ecartXof: soutenable - besoin - Math.round(o.dimeParMoisXof * h.mois),' },
  { nom: 'une proposition incertaine passe pour sure', fichier: P, avant: "if (c.parQui === 'direction' || c.confiance >= CONFIANCE_SUFFISANTE) sur +=", apres: 'sur +=' },
  { nom: 'le chemin rend toutes les charges', fichier: P, avant: '? Math.round(o.chargesXof - (o.encaisseXof * o.repereCharges) / 100) : 0', apres: '? Math.round(o.chargesXof) : 0' },
  /* Lot 2 · le cablage (depot fantome). */
  { nom: 'Grenat n a plus la copie de la dime', fichier: CLOTURE, avant: "if (o.mois >= o.moisCourant) return { etat: 'en-cours'", apres: "if (o.mois > o.moisCourant) return { etat: 'en-cours'", disque: true },
  { nom: 'le rappel part a tout le personnel', fichier: CLOTURE, avant: "from('staff').select('name').eq('role', 'souverain')", apres: "from('staff').select('name')", disque: true },
  { nom: 'le toucher d un autre numero se note', fichier: CLOTURE, avant: "  if (!souverains.some((x) => cleDuNumero(x.numero) === cleDuNumero(numero))) { dis('dîme · toucher venu d’un autre numéro'); return { ok: false, code: 'pas-le-souverain' }; }\n", apres: '', disque: true },
  { nom: 'le fil garde le message entier', fichier: CLOTURE, avant: 'await laTraceNeutre(sb, s.numero, waId, TRACE_DU_RAPPEL,', apres: 'await laTraceNeutre(sb, s.numero, waId, corps,', disque: true },
  { nom: 'le rappel part sans etre marque', fichier: CLOTURE, avant: "  if (!(await ecris(avecLeRappel(dimesDe(), mois, new Date(ms).toISOString())))) return { arretee, rien: 'le document a bougé (rappel)' };\n", apres: '', disque: true },
  { nom: 'le document s ecrit sans condition', fichier: CLOTURE, avant: ".eq('key', CLE_DE_L_EQUILIBRE).eq('updated_at', version)", apres: ".eq('key', CLE_DE_L_EQUILIBRE)", disque: true },
  { nom: 'le rappel rend le montant au journal', fichier: CLOTURE, avant: 'return { arretee, rappel: true, parWhatsApp, horsFenetre, notifies };', apres: 'return { arretee, rappel: true, parWhatsApp, horsFenetre, notifies, dimeXof: dime.dimeXof };', disque: true },
  { nom: 'la dime passe au caissier', fichier: CLOTURE, avant: "if (!caisse && !essai) {\n      try { dis('dîme'", apres: "if (!essai) {\n      try { dis('dîme'", disque: true },
  { nom: 'le toucher entre sans la cle du cron', fichier: CLOTURE, avant: "      if (porte !== 'cron') return json({ ok: false, motif: 'reserve-au-webhook', version: VERSION }, 403);\n", apres: '', disque: true },
  { nom: 'le toucher sort du Coffre plus qu il ne porte', fichier: CLOTURE, avant: 'Math.min(auCoffre, reste)', apres: 'reste', disque: true },
  { nom: 'le webhook n a pas le prefixe de la regle', fichier: WEBHOOK, avant: "const PREFIXE_DU_BOUTON_VERSEE = 'dime-versee:';", apres: "const PREFIXE_DU_BOUTON_VERSEE = 'dime:';", disque: true },
  { nom: 'le toucher part a l automate', fichier: WEBHOOK, avant: '        if (estLeBoutonDeLaDime(e.bouton?.id)) continue;\n', apres: '', disque: true },
  { nom: 'le toucher sonne l alerte', fichier: WEBHOOK, avant: '        .filter((e) => !estLeBoutonDeLaDime(e.bouton?.id))\n', apres: '', disque: true },
  { nom: 'le rappel part a un autre numero', fichier: CLOTURE, avant: "        waId = await envoieDeLaDime(meta, {\n          to: s.numero, type: 'template',", apres: "        waId = await envoieDeLaDime(meta, {\n          to: String(dime.branchId), type: 'template',", disque: true },
  { nom: 'le Conseil oublie l engagement', fichier: CONSEIL_P, avant: '    engagement: f.engagementDuPremier || null,\n', apres: '', disque: true },
  { nom: 'le bundle du Conseil dit la dime', fichier: CONSEIL_B, avant: 'var LIGNE_DU_CONSEIL = "Un engagement du 1er à honorer.";', apres: 'var LIGNE_DU_CONSEIL = "La dîme est à verser.";', disque: true },
  { nom: 'Le foyer compte la dime prelevee', fichier: SALON, avant: "p.provenance === 'perso' || estUneDime(p) ? s", apres: "p.provenance === 'perso' ? s", disque: true },
  { nom: 'l epargne du Partage compte la dime', fichier: FOYER, avant: "(env ? m.enveloppe === env : m.enveloppe !== 'dime')", apres: '(env ? m.enveloppe === env : true)', disque: true },
  { nom: 'la dime passe pour non flechee', fichier: FINANCE, avant: "&& m.enveloppe !== 'dime')", apres: ')', disque: true },
  { nom: 'une depense mixte pese entiere', fichier: FINANCE, avant: 'e.horsMaison ? 0 : e.classement && e.classement.destination ? partMaisonRetenue(e.classement) : 1;', apres: 'e.horsMaison ? 0 : 1;', disque: true },
  { nom: 'la Synthese compte la depense entiere', fichier: SYNTHESE, avant: '{ occurrences: expenseOccurrences, total: chargeDe, estUneCharge: porteUneCharge }', apres: '{ occurrences: expenseOccurrences, total: expenseTotal, estUneCharge: porteUneCharge }', disque: true },
  { nom: 'l ecran sort du Coffre plus qu il ne porte', fichier: PANNEAU, avant: 'montantXof: Math.min(dot?.amountXof ?? 0, total)', apres: 'montantXof: total', disque: true },
  { nom: 'l ecran arrete le mois qui court', fichier: PANNEAU, avant: 'if (!descendu || mk >= moisCourant) return;', apres: 'if (!descendu) return;', disque: true },
  { nom: 'le besoin compte la dime', fichier: ECRAN, avant: '|| estUnMiroir(p.id) || estUneDime(p)) continue;', apres: '|| estUnMiroir(p.id)) continue;', disque: true },
  { nom: 'la dime estimee sans sa maison', fichier: ECRAN, avant: "'direction'), branchId: branch.id };", apres: "'direction') };", disque: true },
];

const md5 = (rel) => createHash('md5').update(readFileSync(path.join(racine, rel))).digest('hex');
const applique = (texte, p) => {
  let t = texte.split(p.avant).join(p.apres);
  if (p.plus) t = t.split(p.plus.avant).join(p.plus.apres);
  return t;
};

const lance = async (panne) => {
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-l-equilibre-du-dirigeant-'));
  const sortie = path.join(dossier, 'harnais.mjs');
  try {
    let cwd = racine;
    if (panne?.disque) {
      cwd = path.join(dossier, 'depot');
      for (const rel of LUS) {
        const texte = readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
        const cible = path.join(cwd, rel);
        mkdirSync(path.dirname(cible), { recursive: true });
        writeFileSync(cible, rel === panne.fichier ? applique(texte, panne) : texte);
      }
    }
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-l-equilibre-du-dirigeant.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
      plugins: panne && !panne.disque ? [{
        name: 'panne',
        setup(b) {
          b.onLoad({ filter: /\.(ts|tsx)$/ }, (args) => {
            const rel = path.relative(racine, args.path).split(path.sep).join('/');
            if (rel !== panne.fichier) return undefined;
            const contents = applique(readFileSync(args.path, 'utf8').replace(/\r\n/g, '\n'), panne);
            return { contents, loader: rel.endsWith('.tsx') ? 'tsx' : 'ts', resolveDir: path.dirname(args.path) };
          });
        },
      }] : [],
    });
    return spawnSync(process.execPath, [sortie], { cwd, encoding: 'utf8' });
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
};

const prouve = process.argv.includes('--prouve');
const net = await lance(null);
process.stdout.write(net.stdout ?? '');
if (net.status !== 0) { process.stderr.write(net.stderr ?? ''); process.exit(1); }
if (prouve) {
  let muettes = 0;
  for (const p of PANNES) {
    const texte = readFileSync(path.join(racine, p.fichier), 'utf8').replace(/\r\n/g, '\n');
    const fois = texte.split(p.avant).length - 1;
    const foisPlus = p.plus ? texte.split(p.plus.avant).length - 1 : 1;
    const avant = md5(p.fichier);
    let verdict;
    if (fois !== 1 || foisPlus !== 1) verdict = `INTROUVABLE (${fois} fois${p.plus ? `, ${foisPlus}` : ''})`;
    else {
      const r = await lance(p);
      verdict = r.status !== 0 ? 'CRIE ' : 'MUETTE';
    }
    if (md5(p.fichier) !== avant) verdict = `LE FICHIER A CHANGE (${verdict})`;
    if (verdict !== 'CRIE ') muettes++;
    console.log(`${verdict} ${p.nom}`);
  }
  if (muettes) { console.log(`\n${muettes} panne(s) muette(s) ou introuvable(s) : le banc ne voit pas tout.`); process.exit(1); }
  console.log(`\nLes ${PANNES.length} pannes crient.`);
}
