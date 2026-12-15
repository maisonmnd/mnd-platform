import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/* LES ENTRÉES OUVRENT LA VENTE, ÉPROUVÉES — les Portes du paiement, V6.
   15 décembre 2026 (plan V6 : D5, M04, M05, M08 en partie, M11 ; critique
   5.1, 5.2, 5.3). Chaque « Encaisser » d'un rendez-vous ouvre la vente de la
   Caisse avec son retour, au lieu de la fenêtre « Encaisser le rituel ».
   Ce banc vérifie :
   · LA RÈGLE (par son harnais) : `adresseDeLaVente`, le seul constructeur ;
     `&capture=` et `&especes=` lus, ce qui est déjà inscrit ou reçu refusé ;
     le retour qui perd `rdv=` (il ramène à l'écran, jamais à la fiche du
     rendez-vous) ; « Retour » qui nomme chaque écran ; les Encaissements qui
     n'ouvrent jamais `/factures?id=` sans pièce ; les collectes MTN « à
     rapprocher » qui ne vont jamais à la vente ; la note des espèces ;
   · LE CÂBLAGE : aucun import de la fenêtre hors d'`actions.tsx` et des cas
     NOMMÉS ci-dessous ; chaque écran navigue avec son retour ; la vente lit
     la capture et les espèces, et marque APRÈS l'écriture ; « Encaisser »
     caché sans la Caisse ; la fiche du rendez-vous (« Encaisser 25 000 F »,
     « Réglé · voir les règlements », les gestes venus de la fenêtre, sans
     « Terminer la séance · le reste part sur son WhatsApp »).
   `--prouve` plante des pannes À LA CONSTRUCTION (rien n'est écrit dans le
   dépôt) et exige que chacune fasse crier le banc.
   Lance : node scripts/verifie-les-entrees-de-la-vente.mjs [--prouve] */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const sansCommentaires = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const lis = (rel, panne) => {
  const t = readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
  return panne && panne.fichier === rel ? t.split(panne.cherche).join(panne.remplace) : t;
};
const code = (l, rel) => sansCommentaires(l(rel));
const compte = (texte, bout) => texte.split(bout).length - 1;

const R = 'src/apps/trone/routes/';
const PUR = `${R}vente/caisse/adresse-de-la-caisse-pur.ts`;
const ENTREES = `${R}vente/caisse/les-entrees-de-la-vente-pur.ts`;
const INDEX = `${R}index.tsx`;
const PEUT = `${R}vente/caisse/usePeutEncaisser.ts`;
const CAISSE = `${R}vente/Caisse.tsx`;
const FENETRE = `${R}clients/actions.tsx`;
const FICHE = `${R}clients/_shared.tsx`;
const GESTES = `${R}clients/GestesDuRendezVous.tsx`;
const EN_DIRECT = `${R}clients/EnDirect.tsx`;
const AUJ = `${R}aujourdhui/Aujourdhui.tsx`;
const CAL = `${R}clients/Calendrier.tsx`;
const CARNET = `${R}clients/Carnet.tsx`;
const FICHE_CLIENTE = `${R}clients/Customers.tsx`;
const MOMENT = `${R}clients/MomentEnTroisFiche.tsx`;
const CAPTURE = `${R}clients/CaptureLue.tsx`;
const DASH = `${R}pilotage/Dashboard.tsx`;
const BILAN = `${R}pilotage/BilanMensuel.tsx`;
const COMPTES = `${R}finances/Comptes.tsx`;
const JOURNEE = `${R}finances/LaJournee.tsx`;
const ENC = `${R}finances/Encaissements.tsx`;
const MTN = `${R}finances/MtnMoMo.tsx`;
const COLLECTE = `${R}finances/CompteDeCollecteMtn.tsx`;
const TPE = `${R}vente/TpeDePoche.tsx`;

/* LES CAS LAISSÉS À LA FENÊTRE « ENCAISSER LE RITUEL » JUSQU'À V7 — nommés,
   avec leur raison. Tout autre fichier qui l'importe fait crier le banc. */
const LAISSES = {
  [FENETRE]: 'sa définition',
  [CAISSE]: 'ce que la vente ne sait pas encore faire (V3) : un rituel offert, un forfait qui a bougé, « La Gamme réglée par » un autre moyen',
  [CARNET]: 'le pourboire d un rituel qui ne doit plus rien (la vente refuse un rituel réglé : « la proposition » n est pas encore dans la vente)',
  [MTN]: 'une collecte MTN « à rapprocher » (critique 5.2) : l argent est déjà dans MTN Collection, la direction y choisit la caisse',
};

/* Les écrans qui encaissent un rendez-vous, et le retour que chacun passe. */
const RETOURS = [
  [AUJ, "navigate(adresseDeLaVente({ rdv: a.id }), { state: { retour: '/' } })"],
  [CAL, 'navigate(adresseDeLaVente({ rdv: a.id }), { state: { retour: retourDuCalendrier(anchor, view) } })'],
  [CARNET, "navigate(adresseDeLaVente({ rdv: a.id }), { state: { retour: '/carnet' } })"],
  [FICHE_CLIENTE, 'navigate(adresseDeLaVente({ rdv: a.id }), { state: { retour: retourALaFiche(client.id) } })'],
  [DASH, "navigate(adresseDeLaVente({ rdv: a.id }), { state: { retour: '/tableau-de-bord' } })"],
  [BILAN, "navigate(adresseDeLaVente({ rdv: a.id }), { state: { retour: '/bilan-mensuel' } })"],
  [COMPTES, "navigate(adresseDeLaVente({ rdv: a.id }), { state: { retour: '/comptes' } })"],
  [JOURNEE, "navigate(adresseDeLaVente({ rdv: a.id }), { state: { retour: '/la-journee' } })"],
  [ENC, "navigate(adresseDeLaVente({ rdv: a.id }), { state: { retour: '/encaissements' } })"],
  [MTN, "navigate(adresseDeLaVente({ rdv: ou.rdvId }), { state: { retour: '/mtn' } })"],
  [TPE, "navigate(adresseDeLaVente({ rdv: rdv.id, especes: l.id }), { state: { retour: '/tpe-de-poche' } })"],
  [CAPTURE, 'navigate(adresseDeLaVente({ rdv: rdvCible.id, capture: capture.id }), { state: { retour: `${lieu.pathname}${lieu.search}` } })'],
];

const tousLesTsx = (dossier) => readdirSync(path.join(racine, dossier)).flatMap((n) => {
  const rel = `${dossier}/${n}`;
  if (statSync(path.join(racine, rel)).isDirectory()) return tousLesTsx(rel);
  return /\.tsx?$/.test(n) ? [rel] : [];
});

const BRANCHEMENTS = [
  ['aucun import de la fenetre hors d actions.tsx et des cas nommes', (l) => {
    const hors = tousLesTsx('src').filter((rel) => /PayAppointmentModal/.test(code(l, rel)) && !LAISSES[rel]);
    const montages = Object.keys(LAISSES).filter((rel) => rel !== FENETRE).map((rel) => compte(code(l, rel), '<PayAppointmentModal'));
    if (hors.length) console.log(`       importent encore la fenetre : ${hors.join(', ')}`);
    return hors.length === 0 && montages.every((n) => n === 1);
  }],
  ['le Carnet ne garde la fenetre que pour le pourboire d un rituel qui ne doit plus rien', (l) => {
    const c = code(l, CARNET);
    return c.includes('if (dueX > 0) encaisse(a); else setPourboireDe(a);') && compte(c, 'setPourboireDe(') === 3
      && c.includes('{pourboireDe && peutEncaisserIci && (') && !/setPayAppt|payAppt/.test(c);
  }],
  ['MTN MoMo ne garde la fenetre que pour une collecte a rapprocher (critique 5.2)', (l) => {
    const m = code(l, MTN);
    const c = code(l, COLLECTE);
    return m.includes("if (ou.vers === 'fenetre') { setRdvAOuvrir(ou.rdvId); return; }") && compte(m, 'setRdvAOuvrir(') === 2
      && m.includes('const ou = ouMeneLaCollecte(c, {') && m.includes('<CompteDeCollecteMtn onOuvreLaCollecte={ouvreLaCollecte} />')
      && c.includes('onClick={() => { if (c.rdv_id && onOuvreLaCollecte) onOuvreLaCollecte(c); }}') && !c.includes('onOuvreLeRdv');
  }],
  ['la Caisse ne rouvre la fenetre que pour l offert, le forfait qui a bouge, la Gamme reglee par (V3)', (l) => {
    const c = code(l, CAISSE);
    return compte(c, 'setFenetreEncore(') === 4 && c.includes('return a && laFenetreEncore(a, apptTotalXof(a, svcById)) ? a : null;');
  }],
  ['chaque ecran navigue vers la vente AVEC son retour', (l) => {
    const manque = RETOURS.filter(([rel, bout]) => !code(l, rel).includes(bout)).map(([rel]) => rel);
    if (manque.length) console.log(`       sans leur retour : ${manque.join(', ')}`);
    const auj = code(l, AUJ);
    return manque.length === 0 && auj.includes("if (a.geste.vers.startsWith('/caisse')) { navigate(a.geste.vers, { state: { retour: '/' } }); return; }")
      && !/setAEncaisser|setPayAppt/.test(auj)
      && code(l, FICHE_CLIENTE).includes('navigate(VERS.encaisserLaPiece(pieceId), { state: { retour: retourALaFiche(client.id) } })')
      && RETOURS.every(([rel]) => !/setPayAppt\(/.test(code(l, rel)));
  }],
  ['le Calendrier rend son jour et sa vue ; la fiche rouvre sa section Compte', (l) => {
    const c = code(l, CAL);
    const f = code(l, FICHE_CLIENTE);
    return c.includes("const vueDeLAdresse = vueDemandee(params.get('vue'));") && c.includes('setView(vueDeLAdresse);')
      && f.includes("if (paramsDeLaFiche.get('focus') !== 'compte') return;") && f.includes("ouvreEtVa('compte', 'fiche-section-compte');");
  }],
  ['la vente lit &capture= et &especes=, et les pose une fois ouverte', (l) => {
    const c = code(l, CAISSE);
    return c.includes("const captureDemandee = adresse.get('capture');") && c.includes("const especesDemandees = adresse.get('especes');")
      && c.includes('foyer: foyerDemande, capture: captureDemandee, especes: especesDemandees }, {')
      && c.includes('capture: (id) => captures[id],') && c.includes("const lesEspeces = useLesEspeces(especesDemandees ? branch.id : '');")
      && c.includes("if (d.geste === 'vente-du-rdv' && (d.capture || d.especes)) {")
      && c.includes("if (!v || v.pose || vue !== 'vente' || !apptToSettle || apptToSettle !== v.rdvId) return;")
      && c.includes('setParts((prev) => [...prev, { id, methode, montantXof: montant, ...(p.caisse ? { caisse: p.caisse } : {}), note: e.note }]);')
      && c.includes('const montant = Math.min(Math.max(0, Math.round(e.montantXof)), Math.max(0, Math.round(resteApresParts)));')
      /* Quitter la vente n'écrit ni ne marque rien (lu avec ses commentaires : la fin de `quitteLaVente`). */
      && l(CAISSE).includes('    setVoyage(null);\n  };\n  /** Une ligne de la journée ou des restes dus ouvre SA vente');
  }],
  ['la capture se marque « inscrite » et les especes « recues » APRES l ecriture seulement', (l) => {
    const c = code(l, CAISSE);
    const apres = c.slice(c.indexOf('const marqueCeQuiAVoyage'));
    const pose = c.slice(c.indexOf('const poseLesEspecesDuTpe'), c.indexOf('const marqueCeQuiAVoyage'));
    return c.indexOf('const marqueCeQuiAVoyage') > 0 && c.indexOf('const poseLesEspecesDuTpe') > 0
      && !/marqueInscrite|especes-traitees/.test(pose)
      && apres.includes("const ecrite = !!v.partId && lesPiecesDuMagasin.get().some((i) => (i.payments ?? []).some((x) => x.id === v.partId));\n    if (!ecrite) return;\n    void gesteDuTpe('especes-traitees', { id: especes.id, statut: 'recue' })")
      && apres.includes('if (!v?.pose || !reussite || reussite.rituelId !== v.rdvId) return;\n    setVoyage(null);\n    marqueCeQuiAVoyage(v, v.rdvId);')
      /* Hors de là, seule la fenêtre de la Caisse (après SON écriture, `onEncaisse`). */
      && compte(c, 'marqueInscrite(') === 2 && compte(c, "gesteDuTpe('especes-traitees'") === 2
      && c.includes('onEncaisse: () => { const v = voyage;');
  }],
  ['le TPE de poche et la capture ne marquent plus rien eux-memes', (l) => {
    const t = code(l, TPE);
    const k = code(l, CAPTURE);
    return !t.includes("statut: 'recue'") && t.includes("gesteDuTpe('especes-traitees', { id: l.id, statut: 'refusee' })")
      && !t.includes('especesRemises') && !k.includes('marqueInscrite(capture.id, rdvCible.id)') && !k.includes('PreremplissageEnc');
  }],
  ['« Encaisser » cache sans acces a la Caisse', (l) => {
    const i = code(l, INDEX);
    return i.includes("export const peutEncaisser = (role: string | undefined, acces: Record<string, boolean> = {}): boolean =>\n  voitLesPrix(role, acces) && peutVoir(role, '/caisse', acces);")
      && code(l, PEUT).includes("return peutEncaisser(moi?.role, acces[moi?.user_id ?? ''] ?? {});")
      && code(l, AUJ).includes('const encaisse = peutEncaisser(role, mesDomaines)')
      && code(l, CAL).includes("const aEncaisser = (a: Appointment) => peutEncaisserIci && (a.status === 'honoré' ? doitEncore(a) : apptPayState(a, byId) !== 'payé');")
      && code(l, CAL).includes('onEncaisser={peutEncaisserIci ? (a) => { setEditAppt(null); encaisse(a); } : undefined}')
      && code(l, CARNET).includes('{canEncaisser && peutEncaisserIci && (') && code(l, CARNET).includes('if (!peutEncaisserIci) { setModal({ appt: a }); return; }')
      && code(l, FICHE_CLIENTE).includes('const encaisse = peutEncaisserIci\n') && code(l, MOMENT).includes('{aEncaisser > 0 && rdvDuJour && onEncaisser && (')
      && code(l, DASH).includes('{peutEncaisserIci && (\n                <button\n                  className="trp-pay__cta"')
      && code(l, BILAN).includes("{state !== 'payé' && state !== 'gratuit' && peutEncaisserIci && (")
      && code(l, COMPTES).includes('{peutEncaisserIci && <Button size="sm" variant="copper"')
      && code(l, JOURNEE).includes("{l.etat !== 'honore-seul' && peutEncaisserIci && <button")
      && code(l, CAPTURE).includes("{cible?.genre === 'rituel' && rdvCible && peutEncaisserIci && (");
  }],
  ['Encaissements ouvre la piece, emise d abord pour un rituel regle sans piece (critique 5.1)', (l) => {
    const e = code(l, ENC);
    return e.includes('const ou = ouMeneLaLigne(r, {') && !e.includes('navigate(`/factures?id=${r.invoiceId}`)')
      && e.includes("if (ou.vers === 'facture') { navigate(`/factures?id=${encodeURIComponent(ou.pieceId)}`); return; }")
      && e.includes('if (e?.ok && e.pieceId) { navigate(`/factures?id=${encodeURIComponent(e.pieceId)}`); return; }')
      && e.includes('<RdvModal') && code(l, FENETRE).includes('return { ok: true, deja: r.deja, pieceId: inv.id };');
  }],
  ['la fiche du rendez-vous : « Encaisser 25 000 F » plein, « Enregistrer » en second, « Regle · voir les reglements » vers sa piece (M11)', (l) => {
    const f = code(l, FICHE);
    return f.includes('Encaisser {argent(aEncaisserXof)}') && f.includes('<Button variant="copper" data-fiche-rdv="encaisser" onClick={enregistreEtEncaisse} disabled={!pret || bloque}>')
      && f.includes("<Button variant={onEncaisser && apptPayState(appt, byId) !== 'payé' && aEncaisserXof > 0 ? 'ghost' : 'copper'} onClick={() => save(status)}")
      && f.includes('Réglé · voir les règlements') && f.includes('navigate(`/factures?id=${encodeURIComponent(pieceId)}`);')
      && f.includes("pieceId = emettreLaPieceDuRituelRegle(relu, byId, relu.branchId).pieceId;")
      && f.includes('if (!save(status, () => onEncaisser(appt))) return;\n    onEncaisser(appt);')
      && !f.includes('Enregistrer et encaisser') && !f.includes('Réglé, voir et corriger les règlements');
  }],
  ['les gestes venus de la fenetre sont dans la fiche ; « Terminer la seance » n y est pas (critique 5.3)', (l) => {
    const f = code(l, FICHE);
    const g = code(l, GESTES);
    return f.includes("const GestesDuRendezVous = lazy(() => import('./GestesDuRendezVous'));") && f.includes('<GestesDuRendezVous appt={appt} onClose={onClose} />')
      && g.includes('honoreSansEncaisser(appt, byId, tarifsDe(appt));') && g.includes('void deshonoreLeRituel(appt, byId);')
      && g.includes('const annulable = estDirection && paye > 0;') && g.includes('const r = cancelAppointmentPayment(appt);')
      && g.includes('envoiDeLaPiece.foyer(piecesDuFoyer(duJour, byId, tarifsDe, { terminer }), appt.date, { renvoi: !terminer })')
      && !/Terminer la séance|part sur son WhatsApp|aRegler\(/.test(g)
      /* Un seul juge de la direction. */
      && !f.includes("role === 'souverain'") && !g.includes("'souverain'") && f.includes('if (!estDirection && ((appt.paidXof ?? 0) > 0');
  }],
  ['« En direct » s ouvre depuis la fiche et porte ce que MTN a confirme', (l) => {
    const f = code(l, FICHE);
    const d = code(l, EN_DIRECT);
    return f.includes('const enDirect = onEnDirect ?? (onEncaisser && !sansPrix ? (a: Appointment) => setEnDirectIci(a) : undefined);')
      && f.includes('<EnDirectALaDemande appt={enDirectIci} onClose={() => setEnDirectIci(null)} />')
      && d.includes('<ConfirmeParMtn appt={appt} />') && d.includes('<ReglementEnDirect appt={appt} />') && d.includes('<DevisEnDirect');
  }],
];

const PANNES = [
  /* La règle. */
  ['une capture deja inscrite se repose', PUR, "    if (c.statut === 'inscrite') return { geste: 'refus', dit: 'Cette capture est déjà inscrite : rien ne s’encaisse deux fois.' };\n", ''],
  ['des especes deja recues se reposent', PUR, "    if (e.statut === 'recue') return { geste: 'refus', dit: 'Ces espèces sont déjà reçues et inscrites : rien ne s’encaisse deux fois.' };\n", ''],
  ['des especes pas encore lues sont refusees au lieu d attendre', PUR, "    if (e === null) return { geste: 'refus', dit: 'Les espèces déclarées se lisent encore : la vente s’ouvrira seule dès qu’elles seront là.', attendre: true };\n", ''],
  ['la capture ne voyage plus avec la vente', PUR, "    return { geste: 'vente-du-rdv', rdvId: r.id, clientId: r.clientId, ...v };", "    return { geste: 'vente-du-rdv', rdvId: r.id, clientId: r.clientId };"],
  ['le retour garde rdv= et rouvre la fiche du rendez-vous', PUR, '  return sansLaFicheDuRendezVous(t);', '  return t;'],
  ['« Retour » ne nomme plus MTN MoMo', PUR, "'/encaissements': 'aux encaissements', '/mtn': 'à MTN MoMo',", "'/encaissements': 'aux encaissements',"],
  ['l adresse oublie les especes', PUR, "['especes', o.especes]", "['especes', undefined]"],
  ['le Calendrier perd sa vue', ENTREES, "${vue === 'jour' ? '' : `&vue=${vue}`}", ''],
  ['Encaissements ouvre une piece que le poste n a pas', ENTREES, '  if (r.invoiceId && o.pieceExiste(r.invoiceId)) return', '  if (r.invoiceId) return'],
  ['une collecte a rapprocher va a la vente', ENTREES, "  if (c.etat === 'recu' && c.a_rapprocher) return { vers: 'fenetre', rdvId };\n", ''],
  ['une collecte recue va a la vente', ENTREES, "  if (c.etat !== 'recu' && Math.round(o.resteXof) > 0)", '  if (Math.round(o.resteXof) > 0)'],
  ['la note des especes perd l appareil', 'src/shared/tpe-de-poche-pur.ts', "reçues sur son TPE${o.appareil ? ` (${o.appareil})` : ''}`", 'reçues sur son TPE`'],
  /* Le câblage. */
  ['le Tableau de bord importe encore la fenetre', DASH, "import { honoreSansEncaisser } from '../clients/actions';", "import { honoreSansEncaisser, PayAppointmentModal } from '../clients/actions';"],
  ['le Carnet rouvre la fenetre pour tout encaissement', CARNET, 'if (dueX > 0) encaisse(a); else setPourboireDe(a);', 'setPourboireDe(a);'],
  ['MTN MoMo envoie une collecte a rapprocher a la vente', MTN, "if (ou.vers === 'fenetre') { setRdvAOuvrir(ou.rdvId); return; }", "if (ou.vers === 'fenetre') { navigate(adresseDeLaVente({ rdv: ou.rdvId })); return; }"],
  ['le Calendrier part sans son retour', CAL, '{ state: { retour: retourDuCalendrier(anchor, view) } }', "{ state: { retour: '/calendrier' } }"],
  ['Aujourd hui intercepte encore la Caisse', AUJ, "if (a.geste.vers.startsWith('/caisse')) { navigate(a.geste.vers, { state: { retour: '/' } }); return; }", "if (a.geste.vers.startsWith('/caisse')) { navigate(a.geste.vers); return; }"],
  ['la fiche cliente part sans son retour', FICHE_CLIENTE, '{ state: { retour: retourALaFiche(client.id) } })\n    : undefined;\n  const encaisseLaPiece', "{ state: { retour: '/customers' } })\n    : undefined;\n  const encaisseLaPiece"],
  ['le TPE de poche n envoie plus ses especes', TPE, 'adresseDeLaVente({ rdv: rdv.id, especes: l.id })', 'adresseDeLaVente({ rdv: rdv.id })'],
  ['la capture n accompagne plus la vente', CAPTURE, 'adresseDeLaVente({ rdv: rdvCible.id, capture: capture.id })', 'adresseDeLaVente({ rdv: rdvCible.id })'],
  ['la vente ne lit plus la capture', CAISSE, 'foyer: foyerDemande, capture: captureDemandee, especes: especesDemandees }, {', 'foyer: foyerDemande }, {'],
  ['les especes se marquent recues sans verifier l ecriture', CAISSE, '    if (!ecrite) return;\n', ''],
  ['la capture se marque inscrite a la pose', CAISSE, '    const partId = v.especes ? poseLesEspecesDuTpe(v.especes) : undefined;', '    const partId = v.especes ? poseLesEspecesDuTpe(v.especes) : undefined;\n    if (v.capture) marqueInscrite(v.capture.id, v.rdvId);'],
  ['les especes depassent le reste', CAISSE, 'const montant = Math.min(Math.max(0, Math.round(e.montantXof)), Math.max(0, Math.round(resteApresParts)));', 'const montant = Math.max(0, Math.round(e.montantXof));'],
  ['quitter la vente garde la capture a marquer', CAISSE, '    setVoyage(null);\n  };\n  /** Une ligne de la journée ou des restes dus ouvre SA vente', '  };\n  /** Une ligne de la journée ou des restes dus ouvre SA vente'],
  ['« Encaisser » se montre sans la Caisse', INDEX, "  voitLesPrix(role, acces) && peutVoir(role, '/caisse', acces);", '  voitLesPrix(role, acces);'],
  ['le Calendrier montre « Encaisser » a qui n a pas la Caisse', CAL, 'const aEncaisser = (a: Appointment) => peutEncaisserIci && (', 'const aEncaisser = (a: Appointment) => ('],
  ['Encaissements ouvre Factures sans piece', ENC, "if (ou.vers === 'facture') { navigate(`/factures?id=${encodeURIComponent(ou.pieceId)}`); return; }", "if (ou.vers === 'facture') { navigate(`/factures?id=${encodeURIComponent(ou.pieceId)}`); return; }\n    if (r.invoiceId) { navigate(`/factures?id=${r.invoiceId}`); return; }"],
  ['la fiche du rendez-vous redit « Enregistrer et encaisser »', FICHE, 'Encaisser {argent(aEncaisserXof)}', 'Enregistrer et encaisser'],
  ['« voir les reglements » rouvre la fenetre', FICHE, 'Réglé · voir les règlements', 'Réglé, voir et corriger les règlements'],
  ['« Annuler l encaissement » s ouvre a toute l equipe', GESTES, 'const annulable = estDirection && paye > 0;', 'const annulable = paye > 0;'],
  ['« Terminer la seance » entre dans la fiche avant la reponse (M08)', GESTES, 'Honorer sans prévenir</Button>', 'Honorer sans prévenir</Button><Button onClick={() => void envoiDeLaPiece.aRegler(appt.id, appt.date)}>Terminer la séance · le reste part sur son WhatsApp</Button>'],
  ['la fiche juge la direction par le souverain seul', FICHE, 'if (!estDirection && ((appt.paidXof ?? 0) > 0', "if (useMaTeteDuRdv()?.role !== 'souverain' && ((appt.paidXof ?? 0) > 0"],
  ['« En direct » perd ce que MTN a confirme', EN_DIRECT, '        <ConfirmeParMtn appt={appt} />\n', ''],
].map(([nom, fichier, cherche, remplace]) => ({ nom, fichier, cherche, remplace }));

const dossier = mkdtempSync(path.join(tmpdir(), 'entrees-de-la-vente-'));

async function passe(panne, muet) {
  const sortie = path.join(dossier, `harnais-${Math.random().toString(36).slice(2)}.mjs`);
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-les-entrees-de-la-vente.harnais.ts')],
    bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
    plugins: panne ? [{
      name: 'la-panne',
      setup(b) {
        b.onLoad({ filter: /\.tsx?$/ }, (args) => {
          const rel = path.relative(racine, args.path).split(path.sep).join('/');
          if (rel !== panne.fichier) return null;
          return { contents: lis(rel, panne), loader: args.path.endsWith('x') ? 'tsx' : 'ts' };
        });
      },
    }] : [],
  });
  const r = spawnSync(process.execPath, [sortie], { encoding: 'utf8' });
  if (!muet) process.stdout.write(r.stdout ?? '');
  if (!muet && r.stderr) process.stderr.write(r.stderr);
  let ok = r.status === 0;
  for (const [nom, juge] of BRANCHEMENTS) {
    let tient = false;
    try { tient = !!juge((rel) => lis(rel, panne)); } catch { tient = false; }
    if (!muet) console.log(`${tient ? 'OK   ' : 'ECHEC'} ${nom}`);
    if (!tient) ok = false;
  }
  return ok;
}

let codeDeSortie = 0;
try {
  if (!prouve) {
    const ok = await passe(null, false);
    console.log(ok ? '\nTOUT EST VERT.' : '\nDES ECHECS.');
    if (!ok) codeDeSortie = 1;
  } else if (!await passe(null, true)) {
    console.log('Le banc est rouge sans panne : rien a prouver.'); codeDeSortie = 1;
  } else {
    let vues = 0;
    for (const p of PANNES) {
      if (!lis(p.fichier).includes(p.cherche)) { console.log(`INTROUVABLE ${p.nom} (${p.fichier})`); codeDeSortie = 1; continue; }
      const tient = await passe(p, true);
      console.log(`${tient ? 'MUETTE ' : 'VUE    '} ${p.nom}`);
      if (tient) codeDeSortie = 1; else vues += 1;
    }
    console.log(`\n${vues} panne(s) vue(s) sur ${PANNES.length}.${codeDeSortie ? ' DES PANNES MUETTES OU INTROUVABLES.' : ' TOUT EST VERT (preuve).'}`);
  }
} finally {
  rmSync(dossier, { recursive: true, force: true });
}
process.exit(codeDeSortie);
