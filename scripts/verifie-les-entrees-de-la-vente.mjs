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
     rapprocher » qui ne vont jamais à la vente comme un reste (depuis V7,
     au rapprochement de la direction) ; la note des espèces ;
   · LE CÂBLAGE : PLUS AUCUNE FENÊTRE (Portes, V7, 15 décembre 2026) : ni
     `PayAppointmentModal` ni `EcranCEstRegle`, nulle part dans le code ;
     chaque écran navigue avec son retour ; la vente lit la capture, les
     espèces et la collecte MTN, et marque APRÈS l'écriture ; « Encaisser »
     caché sans la Caisse ; la fiche du rendez-vous (« Encaisser 25 000 F »,
     « Réglé · voir les règlements », les gestes venus de la fenêtre,
     « Terminer la séance » le jour même, sans le lien Régler : M08).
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

/* PLUS AUCUN CAS LAISSÉ À LA FENÊTRE « ENCAISSER LE RITUEL » (V7) : la vente
   sait le rituel offert, le forfait qui a bougé, la Gamme réglée par un autre
   moyen, le pourboire d'un rituel réglé, la collecte MTN à rapprocher. Le nom
   de la fenêtre et de son écran « C'est réglé » ne vit plus que dans les
   commentaires qui racontent leur départ. */
const LA_FENETRE = /\b(?:PayAppointmentModal|EcranCEstRegle)\b/;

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
  ['V7 plus aucune fenetre : ni PayAppointmentModal ni EcranCEstRegle, nulle part dans le code', (l) => {
    const encore = tousLesTsx('src').filter((rel) => LA_FENETRE.test(code(l, rel)));
    if (encore.length) console.log(`       portent encore la fenetre : ${encore.join(', ')}`);
    /* La garde lit bien quelque chose : la vente, le Carnet et MTN MoMo existent et ne la portent plus. */
    return encore.length === 0 && [CAISSE, CARNET, MTN, FENETRE].every((rel) => code(l, rel).length > 1000);
  }],
  ['le Carnet mene le pourboire d un rituel qui ne doit plus rien a la vente (V7)', (l) => {
    const c = code(l, CARNET);
    return c.includes('if (dueX > 0) encaisse(a); else encaisseLeRegle(a);') && !c.includes('setPourboireDe(')
      && !c.includes('pourboireDe') && !/setPayAppt|payAppt/.test(c);
  }],
  ['MTN MoMo envoie une collecte a rapprocher a la vente, avec sa reference (V7, critique 5.2)', (l) => {
    const m = code(l, MTN);
    const c = code(l, COLLECTE);
    return m.includes("navigate(adresseDeLaVente({ rdv: ou.rdvId, collecte: ou.reference }), { state: { retour: '/mtn' } })")
      && !m.includes('setRdvAOuvrir') && m.includes('const ou = ouMeneLaCollecte(c, {') && m.includes('<CompteDeCollecteMtn onOuvreLaCollecte={ouvreLaCollecte} />')
      && c.includes('onClick={() => { if (c.rdv_id && onOuvreLaCollecte) onOuvreLaCollecte(c); }}') && !c.includes('onOuvreLeRdv');
  }],
  ['la Caisse ne rouvre plus aucune fenetre (V7)', (l) => {
    const c = code(l, CAISSE);
    return !c.includes('setFenetreEncore') && !c.includes('laFenetreEncore') && !c.includes('fenetreEncore');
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
      && c.includes('foyer: foyerDemande, repas: repasDemande, capture: captureDemandee, especes: especesDemandees, collecte: collecteDemandee }, {')
      && c.includes('capture: (id) => captures[id],') && c.includes("const lesEspeces = useLesEspeces(especesDemandees ? branch.id : '');")
      && c.includes("if (d.geste === 'vente-du-rdv' && (d.capture || d.especes || d.collecte)) {")
      && c.includes("if (!v || v.pose || vue !== 'vente' || !apptToSettle || apptToSettle !== v.rdvId) return;")
      /* Contre-relecture du 15 décembre 2026 : la part porte l'identifiant de sa déclaration (constat 3),
         la déclaration se pose entière ou pas du tout (constat 4). */
      && c.includes('setParts((prev) => (prev.some((x) => x.id === id) ? prev : [...prev, { id, methode, montantXof: montant, ...(p.caisse ? { caisse: p.caisse } : {}), note: e.note }]));')
      && c.includes('const id = partDesEspeces(e.id);')
      && c.includes('const juge = lesEspecesSePosent(e.montantXof, resteApresParts, (n) => fmtMoney(n, currency));\n    if (\'refus\' in juge) return { refus: juge.refus };\n    const montant = juge.pose;')
      && c.includes("dejaPosee: invoices.some((i) => (i.payments ?? []).some((x) => x.id === partDesEspeces(e.id))),")
      && c.includes("`${voyage.especes.note} : ${voyage.refusDesEspeces ?? 'rien n’est posé.'}`")
      /* Le rendez-vous d'essai nommé par l'adresse entre au carnet de la vente (constat 7). */
      && c.includes("if (d.geste === 'vente-du-rdv') setRdvNomme(d.rdvId);")
      && c.includes('const nomme = allAppts.find((a) => a.id === rdvNomme && a.branchId === branch.id);\n    return nomme ? [...carnetSansEssais, nomme] : carnetSansEssais;')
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
      && apres.includes('if (!v?.pose || !reussite || reussite.rituelId !== v.rdvId) return;\n    setVoyage(null);\n    marqueCeQuiAVoyage(v, v.rdvId, reussite.invoiceId);')
      /* La capture, seulement si son versement est sur la pièce (constat 11). */
      && apres.includes('if (v.capture && piece && laCaptureEstEcrite({ versements: piece.payments ?? [], connus: new Set(v.connus ?? []), methode: v.methodeLue })) marqueInscrite(v.capture.id, rdvId);')
      /* Nulle part ailleurs (V7 : la fenêtre de la Caisse, et son `onEncaisse`, sont partis). */
      && compte(c, 'marqueInscrite(') === 1 && compte(c, "gesteDuTpe('especes-traitees'") === 1
      && !c.includes('onEncaisse:') && !c.includes('onEncaisse=');
  }],
  ['le TPE de poche et la capture ne marquent plus rien eux-memes ; le TPE « Marque recue » ce qu une piece porte deja (constat 3)', (l) => {
    const t = code(l, TPE);
    const k = code(l, CAPTURE);
    return compte(t, "statut: 'recue'") === 1 && t.includes("gesteDuTpe('especes-traitees', { id: l.id, statut: 'refusee' })")
      && t.includes("{offreDe(e) === 'marquer-recue'\n                      ? <Button variant=\"copper\" size=\"sm\" disabled={enCours !== null} onClick={() => { void marqueRecue(e); }}")
      && compte(t, 'marqueRecue(') === 1
      && t.includes('partPosee: pieces.some((i) => (i.payments ?? []).some((x) => x.id === partDesEspeces(l.id))),')
      && !t.includes('especesRemises') && !k.includes('marqueInscrite(capture.id, rdvCible.id)') && !k.includes('PreremplissageEnc');
  }],
  ['« Encaisser » cache sans acces a la Caisse', (l) => {
    const i = code(l, INDEX);
    return i.includes("export const peutEncaisser = (role: string | undefined, acces: Record<string, boolean> = {}): boolean =>\n  voitLesPrix(role, acces) && peutVoir(role, '/caisse', acces);")
      && code(l, PEUT).includes('peutEncaisser: peutEncaisser(moi?.role, siens),') && code(l, PEUT).includes('return useDroitsDeLaCaisse().peutEncaisser;')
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
      && e.includes('<RdvModal') && code(l, FENETRE).includes('return { ok: true, deja: r.deja, pieceId: inv.id };')
      /* Une ligne sans pièce ni rendez-vous le dit (constat 12). */
      && e.includes("if (ou.vers === 'carnet') { navigate('/carnet'); return; }\n    \n    toast('Cette ligne ne nomme ni une pièce ni un rendez-vous de ce poste");
  }],
  ['la fiche du rendez-vous : « Encaisser 25 000 F » plein, « Enregistrer » en second, « Regle · voir les reglements » vers sa piece (M11)', (l) => {
    const f = code(l, FICHE);
    return f.includes('Encaisser {argent(aEncaisserXof)}') && f.includes('<Button variant="copper" data-fiche-rdv="encaisser" onClick={enregistreEtEncaisse} disabled={!pret || bloque}>')
      && f.includes("<Button variant={onEncaisser && apptPayState(appt, byId) !== 'payé' && aEncaisserXof > 0 ? 'ghost' : 'copper'} onClick={() => save(status)}")
      && f.includes('Réglé · voir les règlements') && f.includes('navigate(`/factures?id=${encodeURIComponent(pieceId)}`);')
      /* Constat 13 : seulement pour qui ouvre Factures ; lire n'émet jamais de pièce ; sans pièce, on le dit. */
      && f.includes('!droits.ouvreFactures ? null : pieceDeLaFiche ? (') && f.includes('Réglé · pas encore de pièce')
      && !f.includes('emettreLaPieceDuRituelRegle')
      && f.includes('if (!save(status, () => onEncaisser(appt))) return;\n    onEncaisser(appt);')
      && !f.includes('Enregistrer et encaisser') && !f.includes('Réglé, voir et corriger les règlements')
      /* Constat 14 : plus de chemin « Encaisser → Annuler l'encaissement ». */
      && !f.includes('Encaisser → Annuler');
  }],
  ['les gestes venus de la fenetre sont dans la fiche ; « Terminer la seance » le jour meme, sans le lien Regler (M08)', (l) => {
    const f = code(l, FICHE);
    const g = code(l, GESTES);
    return f.includes("const GestesDuRendezVous = lazy(() => import('./GestesDuRendezVous'));") && f.includes('<GestesDuRendezVous appt={appt} onClose={onClose} />')
      /* Chaque geste ferme la fiche, dont le statut serait sinon périmé (constat 2). */
      /* Honorer ferme la fiche, ou ouvre la carte du prochain rituel qui la ferme en se fermant (contre-relecture V7, P2). */
      && g.includes('const h = honoreSansEncaisser(appt, byId, tarifsDe(appt));\n    if (h.honore && laCarteSOuvreApresLHonneur(appt.id)) setProchainPour(appt.id);\n    else onClose();')
      && g.includes('onClose={() => { setProchainPour(null); onClose(); }}') && g.includes('if (await deshonoreLeRituel(appt, byId)) onClose();')
      && g.includes('const ids = piecesDuFoyer(duJour, byId, tarifsDe, { terminer });\n    if (!terminer) void envoiDeLaPiece.foyer(ids, appt.date, { renvoi: true });\n    onClose();')
      && g.includes('const r = cancelAppointmentPayment(appt);')
      && !/part sur son WhatsApp|aRegler\(/.test(g)
      && g.includes("const terminable = appt.date === aujourdhui && appt.status !== 'honoré' && droits.peutEncaisser;")
      && g.includes('data-fiche-rdv="terminer-la-seance"')
      /* Les droits lus dans la fiche (constat 5) ; « Honorer sans prévenir » aux jours passés seulement (constat 6). */
      && g.includes("if (appt.status === 'annulé' || !droits.voitLesPrix) return null;")
      && g.includes("const honorable = appt.date < aujourdhui && appt.status !== 'honoré' && droits.peutEncaisser;")
      && g.includes('const foyerATerminer = droits.peutEncaisser && duJour.length >= 2')
      /* Effacer un encaissement : le souverain seul (constat 1), jamais un argent reçu en ligne (constat 8). */
      && g.includes("{annulation.geste === 'offert' && (") && g.includes('enLigne: porteUnArgentEnLigne(pieces.filter((i) => sesPieces.has(i.id)), appt.payments ?? []),')
      && !g.includes('useEstDirection') && !g.includes('estDirection')
      && f.includes("const souverainDuRdv = useMaTeteDuRdv()?.role === 'souverain';") && f.includes('if (!souverainDuRdv && ((appt.paidXof ?? 0) > 0')
      && f.includes('if (porteUnArgentEnLigne(invoicesStore.get().filter((i) => ids.has(i.id)), appt.payments ?? [])) { toast(DIT_DE_L_ARGENT_EN_LIGNE); return; }')
      && code(l, PEUT).includes('effaceUnEncaissement: peutEffacerUnEncaissement(moi?.role),');
  }],
  ['« En direct » s ouvre par l ecran, hors de la fiche (constat 10), et porte ce que MTN a confirme', (l) => {
    const f = code(l, FICHE);
    const d = code(l, EN_DIRECT);
    return f.includes("const enDirectSOffre = !!appt && !!onEnDirect && appt.status !== 'annulé'")
      && !f.includes('EnDirectALaDemande') && !f.includes('setEnDirectIci')
      && code(l, AUJ).includes('onEnDirect={prix ? (a) => { setRdvOuvert(null); setDirectAppt(a); } : undefined}') && code(l, AUJ).includes('<EnDirect appt={directAppt}')
      && code(l, BILAN).includes('onEnDirect={(a) => { setEditAppt(null); setDirectAppt(a); }}') && code(l, BILAN).includes('<EnDirect appt={directAppt}')
      && code(l, ENC).includes('onEnDirect={(a) => { setRdvAOuvrir(null); setDirectAppt(a); }}') && code(l, ENC).includes('<EnDirect appt={directAppt}')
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
  ['une collecte a rapprocher va a la vente comme un reste', ENTREES, "  if (c.etat === 'recu' && c.a_rapprocher) return { vers: 'rapprocher', rdvId, reference: String(c.reference ?? '').trim().toLowerCase() };\n", ''],
  ['une collecte recue va a la vente', ENTREES, "  if (c.etat !== 'recu' && Math.round(o.resteXof) > 0)", '  if (Math.round(o.resteXof) > 0)'],
  ['la note des especes perd l appareil', 'src/shared/tpe-de-poche-pur.ts', "reçues sur son TPE${o.appareil ? ` (${o.appareil})` : ''}`", 'reçues sur son TPE`'],
  /* Le câblage. */
  ['le Tableau de bord importe encore la fenetre', DASH, "import { honoreSansEncaisser } from '../clients/actions';", "import { honoreSansEncaisser, PayAppointmentModal } from '../clients/actions';"],
  ['le Carnet garde la fenetre du pourboire', CARNET, 'if (dueX > 0) encaisse(a); else encaisseLeRegle(a);', 'if (dueX > 0) encaisse(a); else setPourboireDe(a);'],
  ['MTN MoMo rouvre une fenetre pour une collecte a rapprocher', MTN, "navigate(adresseDeLaVente({ rdv: ou.rdvId, collecte: ou.reference }), { state: { retour: '/mtn' } })", 'setRdvAOuvrir(ou.rdvId)'],
  ['V7 la fenetre revient dans un ecran', CARNET, "import { pieceDuRendezVous } from '../vente/journee-de-caisse-pur';", "import { pieceDuRendezVous } from '../vente/journee-de-caisse-pur';\nimport { PayAppointmentModal } from './actions';\nvoid PayAppointmentModal;"],
  ['V7 l ecran « C est regle » revient dans les actions', FENETRE, 'export function emettreLaPieceDuRituelRegle(', 'function EcranCEstRegle() { return null; }\nvoid EcranCEstRegle;\nexport function emettreLaPieceDuRituelRegle('],
  ['V7 la Caisse rouvre une fenetre', CAISSE, "    if (d.geste === 'vente-du-rdv') ouvreLeRendezVous(d.rdvId, d.clientId);", "    if (d.geste === 'vente-du-rdv') { setFenetreEncore(null); ouvreLeRendezVous(d.rdvId, d.clientId); }"],
  ['le Calendrier part sans son retour', CAL, '{ state: { retour: retourDuCalendrier(anchor, view) } }', "{ state: { retour: '/calendrier' } }"],
  ['Aujourd hui intercepte encore la Caisse', AUJ, "if (a.geste.vers.startsWith('/caisse')) { navigate(a.geste.vers, { state: { retour: '/' } }); return; }", "if (a.geste.vers.startsWith('/caisse')) { navigate(a.geste.vers); return; }"],
  ['la fiche cliente part sans son retour', FICHE_CLIENTE, '{ state: { retour: retourALaFiche(client.id) } })\n    : undefined;\n  const encaisseLaPiece', "{ state: { retour: '/customers' } })\n    : undefined;\n  const encaisseLaPiece"],
  ['le TPE de poche n envoie plus ses especes', TPE, 'adresseDeLaVente({ rdv: rdv.id, especes: l.id })', 'adresseDeLaVente({ rdv: rdv.id })'],
  ['la capture n accompagne plus la vente', CAPTURE, 'adresseDeLaVente({ rdv: rdvCible.id, capture: capture.id })', 'adresseDeLaVente({ rdv: rdvCible.id })'],
  ['la vente ne lit plus la capture', CAISSE, 'foyer: foyerDemande, repas: repasDemande, capture: captureDemandee, especes: especesDemandees, collecte: collecteDemandee }, {', 'foyer: foyerDemande }, {'],
  ['les especes se marquent recues sans verifier l ecriture', CAISSE, '    if (!ecrite) return;\n', ''],
  ['la capture se marque inscrite a la pose', CAISSE, '    const especes = v.especes ? poseLesEspecesDuTpe(v.especes) : undefined;', '    const especes = v.especes ? poseLesEspecesDuTpe(v.especes) : undefined;\n    if (v.capture) marqueInscrite(v.capture.id, v.rdvId);'],
  /* La contre-relecture du 15 décembre 2026. */
  ['C4 les especes depassent le reste et se posent quand meme', ENTREES, "  if (d > r) return { refus: `${argent(d)} déclarés, ${argent(r)} dus : réglez l’écart avec la directrice. Rien n’est posé.` };\n", ''],
  ['C4 la vente ramene la declaration au reste en silence', CAISSE, "    if ('refus' in juge) return { refus: juge.refus };\n    const montant = juge.pose;", '    const montant = Math.min(e.montantXof, resteApresParts);'],
  ['C3 la part des especes prend un identifiant neuf (rejouee, deux parts)', CAISSE, '    const id = partDesEspeces(e.id);', '    const id = `ip-${uid()}`;'],
  ['C3 une declaration deja posee se repose', PUR, "    if (e.dejaPosee) return { geste: 'refus',", "    if (false) return { geste: 'refus',"],
  ['C3 le TPE de poche n offre plus « Marquer recue »', TPE, "{offreDe(e) === 'marquer-recue'", "{false"],
  ['C1 le gerant efface un encaissement', ENTREES, "export const peutEffacerUnEncaissement = (role: string | undefined): boolean => role === 'souverain';", "export const peutEffacerUnEncaissement = (role: string | undefined): boolean => role === 'souverain' || role === 'gerant';"],
  ['C1 la fiche ouvre au gerant la suppression d un rendez-vous encaisse', FICHE, 'if (!souverainDuRdv && ((appt.paidXof ?? 0) > 0', 'if (!estDirection && ((appt.paidXof ?? 0) > 0'],
  ['C8 l annulation efface un argent recu en ligne', ENTREES, "  if (o.enLigne) return { geste: 'en-ligne', dit: DIT_DE_L_ARGENT_EN_LIGNE };\n", ''],
  ['C8 un versement mtn- n est plus reconnu', ENTREES, '/^(?:kkia|mtn|reg)-/', '/^(?:kkia|reg)-/'],
  ['C8 la suppression du rendez-vous efface un argent recu en ligne', FICHE, '{ toast(DIT_DE_L_ARGENT_EN_LIGNE); return; }', '{ /* rien */ }'],
  ['C2 la fiche reste ouverte apres « Honorer sans prevenir »', GESTES, 'setProchainPour(appt.id);\n    else onClose();', 'setProchainPour(appt.id);'],
  ['C2 la carte du prochain rituel laisse la fiche ouverte en se fermant', GESTES, 'onClose={() => { setProchainPour(null); onClose(); }}', 'onClose={() => { setProchainPour(null); }}'],
  ['C5 les gestes s ouvrent a qui ne voit pas les prix', GESTES, "if (appt.status === 'annulé' || !droits.voitLesPrix) return null;", "if (appt.status === 'annulé') return null;"],
  ['C5 « Honorer sans prevenir » sans la Caisse', GESTES, "appt.status !== 'honoré' && droits.peutEncaisser;", "appt.status !== 'honoré';"],
  ['C6 « Honorer sans prevenir » le jour meme', GESTES, "const honorable = appt.date < aujourdhui", "const honorable = appt.date <= aujourdhui"],
  ['C7 la vente ignore le rendez-vous d essai', CAISSE, "    if (d.geste === 'vente-du-rdv') setRdvNomme(d.rdvId);\n", ''],
  ['C10 Aujourd hui perd « En direct »', AUJ, "          onEnDirect={prix ? (a) => { setRdvOuvert(null); setDirectAppt(a); } : undefined}\n", ''],
  ['C11 la capture se marque sans son versement', ENTREES, '!o.connus.has(v.id) && ', ''],
  ['C11 la capture se marque inscrite sans verifier sa piece', CAISSE, 'if (v.capture && piece && laCaptureEstEcrite(', 'if (v.capture && (true || laCaptureEstEcrite('],
  ['C12 Encaissements se tait sur une ligne sans rien', ENC, "    toast('Cette ligne ne nomme ni une pièce ni un rendez-vous de ce poste", "    void ('Cette ligne ne nomme ni une pièce ni un rendez-vous de ce poste"],
  ['C13 « voir les reglements » s offre a qui n ouvre pas Factures', FICHE, '!droits.ouvreFactures ? null : pieceDeLaFiche ? (', 'pieceDeLaFiche ? ('],
  ['quitter la vente garde la capture a marquer', CAISSE, '    setVoyage(null);\n  };\n  /** Une ligne de la journée ou des restes dus ouvre SA vente', '  };\n  /** Une ligne de la journée ou des restes dus ouvre SA vente'],
  ['« Encaisser » se montre sans la Caisse', INDEX, "  voitLesPrix(role, acces) && peutVoir(role, '/caisse', acces);", '  voitLesPrix(role, acces);'],
  ['le Calendrier montre « Encaisser » a qui n a pas la Caisse', CAL, 'const aEncaisser = (a: Appointment) => peutEncaisserIci && (', 'const aEncaisser = (a: Appointment) => ('],
  ['Encaissements ouvre Factures sans piece', ENC, "if (ou.vers === 'facture') { navigate(`/factures?id=${encodeURIComponent(ou.pieceId)}`); return; }", "if (ou.vers === 'facture') { navigate(`/factures?id=${encodeURIComponent(ou.pieceId)}`); return; }\n    if (r.invoiceId) { navigate(`/factures?id=${r.invoiceId}`); return; }"],
  ['la fiche du rendez-vous redit « Enregistrer et encaisser »', FICHE, 'Encaisser {argent(aEncaisserXof)}', 'Enregistrer et encaisser'],
  ['« voir les reglements » rouvre la fenetre', FICHE, 'Réglé · voir les règlements', 'Réglé, voir et corriger les règlements'],
  ['« Annuler l encaissement » s ouvre a toute l equipe', GESTES, "{annulation.geste === 'offert' && (", "{paye > 0 && ("],
  ['« Terminer la seance » de la fiche renvoie le lien Regler (M08)', GESTES, 'Honorer sans prévenir</Button>', 'Honorer sans prévenir</Button><Button onClick={() => void envoiDeLaPiece.aRegler(appt.id, appt.date)}>Terminer la séance · le reste part sur son WhatsApp</Button>'],
  ['« Terminer la seance » absent de la fiche le jour meme (M08)', GESTES, "  const terminable = appt.date === aujourdhui && appt.status !== 'honoré' && droits.peutEncaisser;", '  const terminable = false;'],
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
