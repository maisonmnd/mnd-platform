import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* LES PLACES LIMITEES AU TRONE, EPROUVEES (4 novembre 2026).
   `node scripts/verifie-les-places-au-trone.mjs` lance le harnais ;
   `--prouve` le relance sur chaque panne ci-dessous, et chaque panne doit le
   faire crier. Les pannes vivent dans la memoire du bundle (un greffon
   d'esbuild remplace le texte lu) et dans la lecture des sources par le
   harnais (`__PANNE__`), jamais dans le depot : l'empreinte de chaque
   fichier est comparee avant et apres. Une panne dont le texte ne se trouve
   plus exactement une fois fait echouer la preuve : elle ne prouverait rien. */

const racine = path.resolve(import.meta.dirname, '..');
const P = 'src/apps/trone/routes/clients/places-au-trone-pur.ts';
const PP = 'src/apps/trone/routes/systeme/parametres-pur.ts';
const S = 'src/apps/trone/routes/clients/_shared.tsx';
const C = 'src/apps/trone/routes/vente/Caisse.tsx';
const B = 'src/apps/trone/routes/vente/SonProchainRituel.tsx';
const F = 'src/apps/trone/routes/clients/RdvFoyer.tsx';
const A = 'src/apps/trone/routes/clients/actions.tsx';
const PR = 'src/apps/trone/routes/systeme/Parametres.tsx';
const K = 'src/apps/trone/routes/systeme/CartePlacesLimitees.tsx';
const U = 'src/apps/trone/routes/clients/Customers.tsx';
const E = 'src/apps/trone/routes/vente/encaissement-pur.ts';
const CF = 'src/apps/trone/routes/vente/caisse-fluide-pur.ts';
/* Les chemins qui deplacent un rendez-vous (18 decembre 2026). */
const CAL = 'src/apps/trone/routes/clients/Calendrier.tsx';
const AG = 'src/apps/trone/shell/FenetreDeLAgent.tsx';
const DB = 'src/apps/trone/routes/pilotage/Dashboard.tsx';
const FG = 'src/apps/trone/routes/clients/foyer-gestes.ts';

const PANNES = [
  /* Le Rituel Sowa ne prend aucune remise, meme posee a la main (4 novembre 2026). */
  { nom: 'le ticket ignore la part du Sowa', fichier: E,
    avant: 'const sans = Math.min(Math.round(prest), f(e.sansRemiseXof ?? 0));', apres: 'const sans = 0;' },
  { nom: 'le pourcentage du ticket mord sur le Sowa', fichier: E,
    avant: 'const resteApresPct = Math.round((sous - sans) * (1 - pctEff / 100));', apres: 'const resteApresPct = Math.round(sous * (1 - pctEff / 100)) - sans;' },
  { nom: 'les francs du ticket mordent sur le Sowa', fichier: E,
    avant: 'const xofTenu = sans > 0 ? Math.min(xofEff, Math.max(0, resteApresPct - rdvEff)) : xofEff;', apres: 'const xofTenu = xofEff;' },
  { nom: 'la piece applique le pourcentage au Sowa', fichier: E,
    avant: 'const enFrancs = sans > 0 && pctEff > 0;', apres: 'const enFrancs = false;' },
  { nom: 'la ligne du Sowa garde sa remise au ticket', fichier: E,
    avant: '(disc: number, sansRemise: boolean): number => (sansRemise ? 0 : disc);', apres: '(disc: number, sansRemise: boolean): number => (sansRemise ? disc : disc);' },
  { nom: 'la remise sur tout du rendez-vous mord sur le Sowa', fichier: P,
    avant: 'const base = Math.min(brut - sans, Math.max(0, Math.round(e.basePctXof ?? brut - sans)));', apres: 'const base = Math.max(0, Math.round(e.basePctXof ?? brut));' },
  { nom: 'les francs du rendez-vous mordent sur le Sowa', fichier: P,
    avant: 'const xof = sans > 0 ? Math.min(saisi, Math.max(0, brut - sans - pctXof)) : saisi;', apres: 'const xof = saisi;' },
  { nom: 'le pourcentage du rendez-vous s ecrit en pour cent, Sowa compris', fichier: P,
    avant: 'enFrancs: sans > 0 && pctXof > 0 };', apres: 'enFrancs: false };' },
  { nom: 'une remise de ligne d avant revient sur le Sowa', fichier: P,
    avant: 'return remises.map((r, i) => (r && !sansRemise(serviceIds[i]) ? r : null));', apres: 'return remises.map((r) => r ?? null);' },
  { nom: 'la phrase du Sowa se perd', fichier: P,
    avant: 'return /^rituel\\b/i.test(n) ? `Le ${n} ne prend aucune remise.` : `${n} ne prend aucune remise.`;', apres: 'return `${n}, sans remise.`;' },
  { nom: 'la Caisse : la remise de ligne s ouvre sur le Sowa', fichier: C,
    avant: 'setCart((c) => (c[key] && !ligneSansRemise(key) && !verrou ?', apres: 'setCart((c) => (c[key] && !verrou ?' },
  { nom: 'la Caisse : la ligne du Sowa se remise', fichier: C,
    avant: 'const v = { ...posee, disc: remiseDeLaLigneTenue(posee.disc, sansRemise) };', apres: 'const v = posee;' },
  { nom: 'la Caisse : le ticket ne connait pas la part du Sowa', fichier: C,
    avant: 'sansRemiseXof: lines.filter((l) => l.sansRemise).reduce((n, l) => n + l.netXof, 0),', apres: 'sansRemiseXof: 0,' },
  { nom: 'la Caisse : un code mord sur le Sowa', fichier: C,
    avant: "    .filter((l) => !l.sansRemise)\n", apres: '' },
  { nom: 'la Caisse : le soin offert se pose sur le Sowa', fichier: C,
    avant: ": lines.find((l) => l.kind === 'service' && !l.sansRemise)?.key);", apres: ": lines.find((l) => l.kind === 'service')?.key);" },
  { nom: 'la Caisse tait le Sowa sur sa ligne', fichier: C,
    avant: '{l.sansRemise ? (', apres: '{false ? (' },
  { nom: 'la Caisse tait le Sowa sous la remise sur tout', fichier: C,
    avant: '{ticket.sansRemiseXof > 0 && (', apres: '{false && (' },
  { nom: 'la fenetre remise le Sowa sur tout', fichier: S,
    avant: 'brutXof: effGross, sansRemiseXof, pct: discountPct, xof: discountXof,', apres: 'brutXof: effGross, sansRemiseXof: 0, pct: discountPct, xof: discountXof,' },
  { nom: 'la fenetre ecrit le pourcentage sur le Sowa', fichier: S,
    avant: 'const discountPctEcrit = effCovered || forfaitPose || remiseEstFamille || surTout.enFrancs ? undefined', apres: 'const discountPctEcrit = effCovered || forfaitPose || remiseEstFamille ? undefined' },
  { nom: 'la fenetre ouvre la remise de ligne du Sowa', fichier: S,
    avant: '                if (gesteSansRemise(sv)) {\n                  return (', apres: '                if (false) {\n                  return (' },
  { nom: 'la fenetre tait le Sowa sous la remise sur tout', fichier: S,
    avant: '{sansRemiseXof > 0 && (', apres: '{false && (' },
  { nom: 'la fenetre garde une remise de ligne d avant sur le Sowa', fichier: S,
    avant: 'remisesHorsDuGesteSansRemise(remisesDeLaMainDuRdv(appt, offresDeLaMaison), appt.serviceIds, (id) => gesteSansRemise(byId.get(id)))',
    apres: 'remisesDeLaMainDuRdv(appt, offresDeLaMaison)' },

  /* Les regles du Trone. */
  { nom: 'le relu au plein tarif rouvre le jour', fichier: P,
    avant: 'saufId: tenue ? e.relu?.id : undefined', apres: 'saufId: e.relu?.id' },
  { nom: 'une place prise se perd au Trone', fichier: P,
    avant: '      const tenue = placeTenue(relu, date, [o]);', apres: '      const tenue = undefined;' },
  { nom: 'la place suit un rendez-vous deplace', fichier: P,
    avant: "  if (String(rdv.date ?? '').slice(0, 10) !== String(dateIso).slice(0, 10)) return undefined;", apres: '' },
  { nom: 'les tickets de passage ne comptent pas', fichier: P,
    avant: 'return e.pieces ? { ...occ, prises: occ.prises + prisesAuComptoir(offre, e.pieces, dateIso, e.branchId) } : occ;', apres: 'return occ;' },
  { nom: 'un ticket d un autre jour compte', fichier: P,
    avant: "    && String(p.date ?? '').slice(0, 10) === dateIso\n", apres: '\n' },
  { nom: 'un devis compte', fichier: P,
    avant: "p.kind !== 'devis'", apres: 'true' },
  { nom: 'le bandeau ne dit pas la place tenue', fichier: P,
    avant: '  if (j.tenue) return `${titre} · place tenue`;\n', apres: '' },
  { nom: 'la plus faible retenue', fichier: P,
    avant: 'if (j && (!mieux || (j.offre.discountPct ?? 0) > (mieux.offre.discountPct ?? 0))) mieux = j;', apres: 'if (j && (!mieux || (j.offre.discountPct ?? 0) < (mieux.offre.discountPct ?? 0))) mieux = j;' },
  { nom: 'le compte d une offre sert a l autre', fichier: P,
    avant: 'const occupation = occupationPourLeRdv(o, rdvs, date,', apres: 'const occupation = occupationPourLeRdv(offres[0], rdvs, date,' },
  { nom: 'la famille par-dessus un geste offert', fichier: P,
    avant: 't.gesteAuPanier ? 0 : remiseFamilleDeLaTete(pctDuCompte, t);', apres: 'remiseFamilleDeLaTete(pctDuCompte, t);' },
  { nom: 'la famille sur le Rituel Sowa', fichier: P,
    avant: '(l.forfait || l.sansRemise ? 0 :', apres: '(l.forfait ? 0 :' },
  { nom: 'la famille suit une tete aux prix convenus', fichier: P,
    avant: '!t.prixConvenus && !t.abonnee', apres: '!t.abonnee' },
  { nom: 'la place passe pour une remise de la main quand le pourcentage change', fichier: P,
    avant: 'return seules.map((r, i) => (r && !r.xof && (r.pct ?? 0) > 0 && couvre.has(rdv.serviceIds[i]) ? null : r));', apres: 'return seules;' },
  { nom: 'pourquoi tait les prix convenus', fichier: P,
    avant: "  if (v.prixConvenus) return non('ses prix convenus s’appliquent (une seule remise)');\n", apres: '' },
  { nom: 'le reglage ne borne pas les places', fichier: P,
    avant: 'places: borne(changes.places ?? lu.places, BORNES_DES_PLACES.places, DEFAUTS_DES_PLACES.places),', apres: 'places: changes.places ?? lu.places,' },
  { nom: 'le reglage allume dans le dos de la direction', fichier: P,
    avant: 'active: changes.active ?? lu.active,', apres: 'active: changes.active ?? true,' },
  { nom: 'le reglage oublie les gestes du mercredi', fichier: P,
    avant: 'serviceIds: [...(mercredi?.serviceIds ?? [])],', apres: 'serviceIds: [],' },
  { nom: 'le code change avec le pourcentage', fichier: P,
    avant: '    deal: `−${r.pct} %`,\n', apres: '    deal: `−${r.pct} %`,\n    code: `PLACES${r.pct}`,\n' },
  { nom: 'le samedi coche par defaut', fichier: P,
    avant: "jours: ['Mar', 'Mer', 'Jeu', 'Ven'], places: 3", apres: "jours: ['Mar', 'Mer', 'Jeu', 'Ven', 'Sam'], places: 3" },
  { nom: 'les jours dans le desordre', fichier: P,
    avant: 'JOURS_DES_OFFRES.filter((j) => (JOURS_REGLABLES as readonly string[]).includes(j) && jours.includes(j));',
    apres: '[...jours].filter((j) => (JOURS_REGLABLES as readonly string[]).includes(j));' },
  { nom: 'le lundi se coche', fichier: P,
    avant: 'JOURS_DES_OFFRES.filter((j) => (JOURS_REGLABLES as readonly string[]).includes(j) && jours.includes(j));',
    apres: 'JOURS_DES_OFFRES.filter((j) => jours.includes(j));' },
  { nom: 'la tuile dit allumee quand elle est eteinte', fichier: PP,
    avant: "  if (!r.active) return { dit, etat: { ton: 'neutre', dit: 'éteinte' } };\n", apres: '' },
  { nom: 'la tuile ne groupe pas mar. au ven.', fichier: PP,
    avant: 'if (suites.length === 1 && suites[0].length >= 3) {', apres: 'if (false) {' },

  /* La fenetre du rendez-vous. */
  { nom: 'la fenetre ne compte pas le carnet', fichier: S,
    avant: '    rdvs: tousLesRdv,\n    relu: appt ?? null,', apres: '    rdvs: [],\n    relu: appt ?? null,' },
  { nom: 'la fenetre perd la place tenue', fichier: S,
    avant: '    rdvs: tousLesRdv,\n    relu: appt ?? null,', apres: '    rdvs: tousLesRdv,\n    relu: null,' },
  { nom: 'la fenetre oublie les prix convenus', fichier: S,
    avant: 'prixConvenus: prixConvenusDeLaTete,\n    autreRemise: autreRemiseIci,', apres: 'prixConvenus: false,\n    autreRemise: autreRemiseIci,' },
  { nom: 'la famille et la place cumulees dans la fenetre', fichier: S,
    avant: 'const autreRemiseIci = famPctCompte > 0 || gesteAuPanier ||', apres: 'const autreRemiseIci = gesteAuPanier ||' },
  { nom: 'la remise de ligne et la place cumulees dans la fenetre', fichier: S,
    avant: '\n    || remisesALaMain.some((r) => (r?.pct ?? 0) > 0 || (r?.xof ?? 0) > 0);', apres: ';' },
  { nom: 'une abonnee prend une place dans la fenetre', fichier: S,
    avant: 'couvertParAbonnement: couvertIci || abonneeALaDate,', apres: 'couvertParAbonnement: couvertIci,' },
  { nom: 'la famille par-dessus les prix convenus dans la fenetre', fichier: S,
    avant: 'const famPctCompte = famPctDeLaTete(famPctDuFoyer, { prixConvenus: prixConvenusDeLaTete, abonnee: abonneeALaDate });', apres: 'const famPctCompte = famPctDuFoyer;' },
  { nom: 'la famille sur le Rituel Sowa dans la fenetre', fichier: S,
    avant: ".filter((sv) => regimeTarifaire(sv, cats).k === 'forfait' || gesteSansRemise(sv))", apres: ".filter((sv) => regimeTarifaire(sv, cats).k === 'forfait')" },
  { nom: 'le Rituel Sowa prend la place dans la fenetre', fichier: S,
    avant: 'prixFerme(sv, pricing) && !gesteSansRemise(sv) };', apres: 'prixFerme(sv, pricing) };' },
  { nom: 'le panier tait la place', fichier: S,
    avant: '{!sansPrix && !effCovered && !estSuite && placeDite && retireParLaPlace > 0 && (', apres: '{false && (' },
  { nom: 'les compagnes prennent la famille de la tete', fichier: S,
    avant: 'famPct: famPctIci, ctx: ctxDuTarif', apres: 'famPct: famPctCompte, ctx: ctxDuTarif' },
  { nom: 'la plus forte des deux revient dans la fenetre', fichier: S,
    avant: '  const discountPct = discountPctSaisi;\n', apres: '  const discountPct = laPlusForteDesDeux ? discountPctSaisi : 0;\n' },
  { nom: 'la fenetre reprend les lignes de la place pour la main', fichier: S,
    avant: 'remisesDeLaMainDuRdv(appt, offresDeLaMaison)', apres: 'remisesDeLaMainSeules(appt, offresDeLaMaison)' },

  /* La Caisse. */
  { nom: 'la Caisse ne compte pas les tickets de passage', fichier: C,
    avant: '    relu: rituelDuTicket ?? null,\n    pieces: invoices,', apres: '    relu: rituelDuTicket ?? null,' },
  { nom: 'la Caisse ne compte pas le carnet', fichier: C,
    avant: '    rdvs: carnet,\n    relu: rituelDuTicket ?? null,', apres: '    rdvs: [],\n    relu: rituelDuTicket ?? null,' },
  { nom: 'la famille et la place cumulees a la Caisse', fichier: C,
    avant: 'const autreRemiseDuTicket = familleDuTicketPct > 0 || globalDisc', apres: 'const autreRemiseDuTicket = globalDisc' },
  { nom: 'la Caisse oublie les prix convenus', fichier: C,
    avant: 'prixConvenus: prixConvenusDuTicket,\n    autreRemise: autreRemiseDuTicket,', apres: 'prixConvenus: false,\n    autreRemise: autreRemiseDuTicket,' },
  { nom: 'une abonnee prend une place a la Caisse', fichier: C,
    avant: '|| (rituelDuTicket?.seriesIndex ?? 1) > 1 || abonneeDuTicket,', apres: '|| (rituelDuTicket?.seriesIndex ?? 1) > 1,' },
  { nom: 'la remise du ticket et la place cumulees', fichier: C,
    avant: 'familleDuTicketPct > 0 || globalDisc > 0 || globalDiscXof > 0 || remiseDuRituelXof > 0', apres: 'familleDuTicketPct > 0' },
  { nom: 'la Caisse prend le code des places tape a la main', fichier: C,
    avant: 'const offreCodee = !codeNominatif && !codeAPlacesTape ? offreDuCode(', apres: 'const offreCodee = !codeNominatif ? offreDuCode(' },
  { nom: 'la Caisse tait le decompte', fichier: C,
    avant: '`${ditLaPlaceDuRdv(jugeDuTicket)} · −', apres: '`${offreDuMercredi.title} · −' },

  /* Son prochain rituel. */
  { nom: 'le prochain rituel cumule famille et place', fichier: B,
    avant: 'autreRemise: famPctA(iso) > 0 || tarif.gesteAuPanier,', apres: 'autreRemise: false,' },
  { nom: 'le prochain rituel oublie les prix convenus', fichier: B,
    avant: '      prixConvenus,\n      autreRemise:', apres: '      autreRemise:' },
  { nom: 'le prochain rituel pose sur un carnet vieilli', fichier: B,
    avant: 'leMercrediDeLaPlace(p.iso, p.heure, appointmentsStore.get())', apres: 'leMercrediDeLaPlace(p.iso, p.heure)' },
  { nom: 'le prochain rituel : la famille d une tete aux prix convenus', fichier: B,
    avant: 'famPctDeLaTete(famPctDuFoyer, { prixConvenus, abonnee: !!contratPourLaDate(subs, clientId, iso, plans) })', apres: 'famPctDuFoyer' },
  { nom: 'le prochain rituel pose la famille sur un geste offert', fichier: B,
    avant: 'const pct = tarif.gesteAuPanier || tarif.baseFamilleXof <= 0 ? 0 : famPctA(iso);', apres: 'const pct = famPctA(iso);' },
  { nom: 'le prochain rituel cumule la place et la famille sur le rendez-vous', fichier: B,
    avant: 'remiseFamilleXof: mercredi ? 0 : familleXof(p.iso),', apres: 'remiseFamilleXof: familleXof(p.iso),' },
  { nom: 'la place du prochain rituel sans decompte', fichier: B,
    avant: '{`${mercredi.phrase} · −${mercredi.offre.discountPct ?? 0} %`}', apres: '{`${mercredi.offre.title} · −${mercredi.offre.discountPct ?? 0} %`}' },

  /* Le foyer, la reprise. */
  { nom: 'le foyer : la famille d une tete aux prix convenus', fichier: F,
    avant: 'prixConvenus: aUnPrixConvenu(l.tete),', apres: 'prixConvenus: false,' },
  { nom: 'le foyer : la famille sur le Rituel Sowa', fichier: F,
    avant: "(regimeTarifaire(sv).k === 'forfait' || gesteSansRemise(sv))", apres: "regimeTarifaire(sv).k === 'forfait'" },
  /* 4 novembre 2026 : la reprise d'office et la visite reprogrammee sont
     retirees ; seule La Retouche comprise part encore de la visite. */
  { nom: 'la Retouche comprise garde la place', fichier: A,
    avant: '    ...sansLaPlaceDuJour(appt),\n    lienDeReglement: undefined,', apres: '    lienDeReglement: undefined,' },
  { nom: 'la Retouche comprise prend la famille de la visite', fichier: A,
    avant: '    remiseFamille: undefined, remiseFamilleXof: undefined,\n', apres: '' },
  { nom: 'la visite reprogrammee revient', fichier: A,
    avant: '    ...sansLaVisite(appt),\n    /* La place limitée ne suit pas (4 novembre 2026) ; la famille non plus,', apres: '    ...sansLaVisite(appt),\n    ...laFamilleQuiSuitLaTete(appt, nextDate),\n    /* La place limitée ne suit pas (4 novembre 2026) ; la famille non plus,' },

  /* Systeme › Parametres. */
  { nom: 'pas de carte des places', fichier: PR,
    avant: "{ouverte === 'places' && <CartePlacesLimitees />}", apres: '' },
  { nom: 'la tuile ne lit pas l offre', fichier: PR,
    avant: 'places: resumePlaces(reglageDesPlaces(offresDeLaMaison)),', apres: 'places: resumePlaces(reglageDesPlaces([])),' },
  { nom: 'la carte sans garde de la direction', fichier: K,
    avant: "    if (!estDirection) { toast('Ce réglage appartient à la direction.'); return; }\n    setOffres(", apres: '    setOffres(' },
  { nom: 'la carte n ecrit pas l offre', fichier: K,
    avant: "setOffres((prev) => offresApresLeReglage(prev, changes, { branchId: branch?.id ?? '' }));", apres: 'setOffres((prev) => prev);' },
  { nom: 'la carte tait qui lit le reglage', fichier: K,
    avant: 'Le site, Ma Couronne, la fenêtre du rendez-vous et la Caisse lisent ce réglage', apres: 'Ce réglage vaut ici' },
  { nom: 'la carte ne borne pas le pourcentage', fichier: K,
    avant: 'min={BORNES_DES_PLACES.pct.min} max={BORNES_DES_PLACES.pct.max}', apres: 'min={0} max={100}' },
  { nom: 'un tiret long dans la carte', fichier: K,
    avant: '<div className="sys-section__title">Places limitées</div>', apres: '<div className="sys-section__title">Places limitées — le réglage</div>' },
  { nom: 'un crochet sous un return dans la carte', fichier: K,
    avant: '  const ouverts = apercu.filter((j) => j.reste > 0);\n',
    apres: '  if (!branch) return null;\n  const ouverts = useMemo(() => apercu.filter((j) => j.reste > 0), [apercu]);\n' },
  { nom: 'la fiche annonce la famille aux prix convenus', fichier: U,
    avant: '(aUnPrixConvenu(client) || !!contratPourLaDate(subs, client.id, todayISO(), plans))', apres: '(false)' },

  /* Les heures de la venue (18 decembre 2026, « le mercredi et le samedi de
     16h a 18h », Yeman). */
  { nom: 'pourquoi tait l heure hors de la plage', fichier: P,
    avant: 'const horsDeLaPlage = porteSurLHeureDeLaVenue(o) && !lHeureTombeBien(o, v.heure);', apres: 'const horsDeLaPlage = false;' },
  { nom: 'une place tenue deplacee hors de la plage dit le jour complet', fichier: P,
    avant: '  if (horsDeLaPlage && v.tenue) return laPlage;\n', apres: '' },
  { nom: 'la Caisse ne dit plus l heure qui ecarte', fichier: P,
    avant: '    if (dedans) return { offre: dedans.offre, texte: ditLaPlageDeLOffre(dedans.offre) };', apres: '' },
  { nom: 'le reglage rallume le jour vide', fichier: P,
    avant: '    jourVideSeulement: r.jourVide,', apres: '    jourVideSeulement: true,' },
  { nom: 'toute la journee garde la plage', fichier: P,
    avant: '    delete sans.heuresDeLaVenue;\n', apres: '' },
  { nom: 'une plage a l envers s ecrit', fichier: P,
    avant: ': plageReglee(changes.heures) ?? undefined;', apres: ': (changes.heures as PlageReglee);' },
  { nom: 'la carte laisse passer un debut apres la fin', fichier: P,
    avant: "  if (de >= a) return 'Le début doit venir avant la fin.';\n", apres: '' },
  { nom: 'la Caisse propose une offre bornee en heures', fichier: CF,
    avant: '    if (porteSurLHeureDeLaVenue(o)) continue;\n', apres: '' },
  { nom: 'la fenetre juge sans l heure choisie', fichier: S,
    avant: '    branchId: branch.id, dateIso: date, heure: time, serviceIds, aujourdhui: todayISO(),', apres: '    branchId: branch.id, dateIso: date, serviceIds, aujourdhui: todayISO(),' },
  { nom: 'la fenetre tait l heure de la place', fichier: S,
    avant: 'heure: time, tenue: !!placeTenue(appt, date, [aPlaces]),', apres: '' },
  { nom: 'la Caisse juge sans l heure du ticket', fichier: C,
    avant: 'heure: heureDuTicket, serviceIds: lignesRemisables', apres: 'serviceIds: lignesRemisables' },
  { nom: 'le code tape a la Caisse ignore l heure', fichier: C,
    avant: 'offreDuCode(offresDeLaBranche, codeTape, new Date(), venueDuTicket, heureDuTicket)', apres: 'offreDuCode(offresDeLaBranche, codeTape, new Date(), venueDuTicket)' },
  { nom: 'la carte ne refuse plus une plage a l envers', fichier: K,
    avant: 'const refus = refusDeLaPlage({ de, a });', apres: 'const refus = null;' },
  { nom: 'la carte sans « Toute la journée »', fichier: K,
    avant: '<option value="">Toute la journée</option>', apres: '' },

  /* La relecture du 18 decembre 2026. */
  { nom: 'le prochain rituel juge la place sans son heure', fichier: B,
    avant: 'branchId: branch.id, dateIso: iso, heure, serviceIds: ids, aujourdhui,', apres: 'branchId: branch.id, dateIso: iso, serviceIds: ids, aujourdhui,' },
  { nom: 'la place montree par la carte sans son heure', fichier: B,
    avant: 'leMercrediDeLaPlace(carte.place.iso, carte.place.heure)', apres: "leMercrediDeLaPlace(carte.place.iso, '')" },
  { nom: 'la carte deplace en gardant la place', fichier: B,
    avant: ': sansLaPlaceQuiNeTientPlus({ ...lu, date: f.place.iso, time: f.place.heure }, offres, (r) => apptTotalXof(r, byId));',
    apres: ': { ...lu, date: f.place.iso, time: f.place.heure };' },
  { nom: 'une place deplacee dans la plage tombe quand meme', fichier: P,
    avant: '  if (laPlaceTientIci(rdv, offres)) return rdv;\n', apres: '' },
  { nom: 'une place survit a une heure hors de la plage', fichier: P,
    avant: 'return !o || (laVenueTombeBien(o, rdv.date) && lHeureTombeBien(o, rdv.time));', apres: 'return !o || laVenueTombeBien(o, rdv.date);' },
  { nom: 'la remise de la main tombe avec la place', fichier: P,
    avant: 'remisesLignes: reste ? rdv.serviceIds.map((_, k) => main[k] ?? null) : undefined,', apres: 'remisesLignes: undefined,' },
  { nom: 'le prix fige compte l arrondi du code deux fois apres un versement', fichier: P,
    avant: 'const sansLArgent = (r: T): T => ({ ...r, priceXof: undefined, payments: undefined, paidXof: undefined } as T);',
    apres: 'const sansLArgent = (r: T): T => ({ ...r, priceXof: undefined } as T);' },
  { nom: 'le prix fige garde la remise otee', fichier: P,
    avant: 'return { ...sans, priceXof: Math.max(0, Math.round(rdv.priceXof + Math.max(0, sansElle - avec))) };', apres: 'return sans;' },
  { nom: 'un rendez-vous honore perd sa place', fichier: P,
    avant: "if (!rdv || rdv.status === 'annulé' || rdv.status === 'honoré' || rdv.invoiceId) return rdv;", apres: "if (!rdv || rdv.status === 'annulé') return rdv;" },
  { nom: 'une offre d une autre maison ote la place', fichier: P,
    avant: '(!o.branchId || !rdv.branchId || o.branchId === rdv.branchId)', apres: 'true' },
  { nom: 'Defaire ne rend pas la place', fichier: P,
    avant: '    if (!m || codeNormalise(a.codeOffre) || a.offreId) return a;\n', apres: '    return a;\n' },
  { nom: 'l ecran tait la place otee', fichier: P,
    avant: '    if (o) return ditLaPlaceOtee(o);\n', apres: '' },
  { nom: 'la Caisse juge a l heure du rendu', fichier: P,
    avant: '  return o.arrivee || o.maintenant;', apres: '  return o.maintenant;' },
  { nom: 'la Caisse ne fige pas l arrivee', fichier: C,
    avant: '    if (venteOuverte && heureDArrivee === null) setHeureDArrivee(heureDuComptoir());\n', apres: '' },
  { nom: 'la Caisse juge sans l arrivee figee', fichier: C,
    avant: 'arrivee: heureDArrivee, maintenant: heureDuComptoir(),', apres: 'arrivee: null, maintenant: heureDuComptoir(),' },
  { nom: 'l arrivee ne repart pas avec le ticket', fichier: C,
    avant: "    /* L'heure d'arrivée repart avec le ticket (18 décembre 2026). */\n    setPlaceOtee(null);\n    setHeureDArrivee(null);\n", apres: '' },
  { nom: 'la Caisse tait l arrivee', fichier: C,
    avant: '{arriveeAuComptoir && (', apres: '{false && (' },
  { nom: 'un code du jour qui ne tient plus ferme le jugement', fichier: C,
    avant: 'dejaUnCode: !!rituelDuTicket?.codeOffre && laPlaceTientIci(rituelDuTicket, offresDeLaBranche),', apres: 'dejaUnCode: !!rituelDuTicket?.codeOffre,' },
  { nom: 'la Caisse encaisse une place qui ne tient plus', fichier: C,
    avant: 'const a = sansPiece ? sansLaPlaceQuiNeTientPlus(lu, offresDeLaBranche, (r) => apptTotalXof(r, svcById)) : lu;', apres: 'const a = lu;' },
  { nom: 'la Caisse tait la place otee', fichier: C,
    avant: '{placeOtee.texte}', apres: '{null}' },
  { nom: 'le foyer deplace sans oter la place', fichier: FG,
    avant: 'sansLesPlacesQuiNeTiennentPlus(appliqueLeDeplacement(prev, d), d.map((x) => x.id), offres, o.lePrix)', apres: 'appliqueLeDeplacement(prev, d)' },
  { nom: 'le calendrier : Defaire ne rend pas la place', fichier: CAL,
    avant: '    remetsLesPlaces(d.marques);\n', apres: '' },
  { nom: 'le calendrier tait la place otee', fichier: CAL,
    avant: "${otee ? ` ${otee}` : ''}", apres: '' },
  { nom: 'Perle : Annuler ne rend pas la place', fichier: AG,
    avant: '      if (a && avant) remetsLesPlaces(etape.marques ?? []);\n', apres: '' },
  { nom: 'Proposer une autre date garde la place', fichier: DB,
    avant: "...leDeplace(x), status: 'en attente',", apres: "...x, date: proposeFor.date, time: proposeFor.time, status: 'en attente'," },
  { nom: 'la fenetre deplace sans oter la place', fichier: S,
    avant: 'if (marques.length) appointmentsStore.set((prev) => sansLesPlacesQuiNeTiennentPlus(prev, bougent, offresDeLaMaison, (r) => apptTotalXof(r, byId)));', apres: '' },
  { nom: 'la carte montre une plage illisible en toute la journee', fichier: K,
    avant: 'value={plageIllisible ? PLAGE_ILLISIBLE : deSaisi}', apres: 'value={deSaisi}' },
  { nom: 'la carte sans fin illisible', fichier: K,
    avant: '{!aSaisi && <option value="" disabled>Fin illisible</option>}', apres: '' },
  { nom: 'la tuile tait la plage', fichier: PP,
    avant: 'joursDesPlacesDits(r.jours), plage,', apres: 'joursDesPlacesDits(r.jours),' },
  { nom: 'la tuile ne dit pas la plage illisible', fichier: PP,
    avant: "laPlageDite({ heuresDeLaVenue: r.heures }) || 'plage illisible'", apres: "laPlageDite({ heuresDeLaVenue: r.heures })" },
];

const md5 = (rel) => createHash('md5').update(readFileSync(path.join(racine, rel))).digest('hex');

/* Le ticket de la Caisse (encaissement-pur) lit `shared/promos`, qui monte
   un magasin : un navigateur de carton le laisse naitre sans se plaindre,
   comme dans verifie-l-arrondi-du-code. */
const BANNIERE = `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = { addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; }, location: { href: '', hash: '' }, setTimeout: () => 0 };
globalThis.document = { body: { dataset: {}, appendChild() {} }, addEventListener() {}, createElement: () => ({ setAttribute() {}, style: {}, classList: { add() {} }, remove() {} }), querySelectorAll: () => [] };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`;

const lance = async (panne) => {
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-les-places-au-trone-'));
  const sortie = path.join(dossier, 'harnais.mjs');
  try {
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-les-places-au-trone.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
      plugins: panne ? [{
        name: 'panne',
        setup(b) {
          b.onLoad({ filter: /\.(ts|tsx)$/ }, (args) => {
            const rel = path.relative(racine, args.path).split(path.sep).join('/');
            if (rel !== panne.fichier) return undefined;
            const contents = readFileSync(args.path, 'utf8').replace(/\r\n/g, '\n').split(panne.avant).join(panne.apres);
            return { contents, loader: rel.endsWith('.tsx') ? 'tsx' : 'ts', resolveDir: path.dirname(args.path) };
          });
        },
      }] : [],
      define: {
        __PANNE__: JSON.stringify(panne ?? null),
        'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', BASE_URL: '/' }),
      },
      loader: { '.css': 'empty' },
      banner: { js: BANNIERE },
    });
    return spawnSync(process.execPath, [sortie], { cwd: racine, encoding: 'utf8' });
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
};

const prouve = process.argv.includes('--prouve');
/* `--voir <n>` : la sortie entiere du banc sous la panne n (de 1 a PANNES.length), rien d'autre. */
const voir = process.argv.indexOf('--voir');
if (voir > 0) {
  const r = await lance(PANNES[Number(process.argv[voir + 1]) - 1] ?? null);
  process.stdout.write(r.stdout ?? '');
  process.stderr.write(r.stderr ?? '');
  process.exit(r.status ?? 1);
}
const net = await lance(null);
process.stdout.write(net.stdout ?? '');
if (net.status !== 0) { process.stderr.write(net.stderr ?? ''); process.exit(1); }
if (prouve) {
  let muettes = 0;
  for (const p of PANNES) {
    const texte = readFileSync(path.join(racine, p.fichier), 'utf8').replace(/\r\n/g, '\n');
    const fois = texte.split(p.avant).length - 1;
    const avant = md5(p.fichier);
    let verdict;
    if (fois !== 1) verdict = `INTROUVABLE (${fois} fois)`;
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
