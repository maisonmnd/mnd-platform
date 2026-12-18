import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/* CE QUE SAVAIT LA FENÊTRE, ÉPROUVÉ — les Portes du paiement, V7.
   15 décembre 2026 (plan V7 ; critique p679, section 3 ; contre-relecture
   V6, constat 9 ; critique 5.2 de V6 ; décision M08 de la directrice). La
   fenêtre « Encaisser le rituel » quitte le Trône : avant, la vente apprend
   ce qu'elle seule savait faire. Ce banc joue sur données (son harnais) et
   lit le câblage :
   1. LE RITUEL OFFERT : la pièce à celle qui offre, la soignée en mention ;
      le reçu à la payeuse ;
   2. LE FORFAIT QUI A BOUGÉ : la bande, « Reporter le même taux », le
      forfait écrit sur le rendez-vous comme la fenêtre, sans remise du
      comptoir fantôme ;
   3. « LA GAMME RÉGLÉE PAR » un autre moyen : par les parts, chacune sa
      caisse et sa trace, le stock sous la pièce ;
   4. LA GAMME OU LE POURBOIRE D'UN RITUEL RÉGLÉ : l'adresse l'ouvre, la
      même pièce grandit, le rituel figé à zéro ; le Carnet y mène ;
   5. LA COLLECTE MTN « À RAPPROCHER » : la direction seule, la caisse MTN
      Collection, l'identifiant `mtn-<référence>` du serveur, aucun frais ;
      lue ensuite rapprochée (MTN MoMo, la trésorerie) ;
   6. « TERMINER LA SÉANCE » (M08) : il honore sans envoyer le lien Régler,
      dans la fiche du rendez-vous le jour même, au Carnet, au Tableau de
      bord et à La journée ; un rendez-vous PASSÉ garde au Carnet le geste
      unique « Terminer la séance · envoyer la facture » (18 décembre 2026) ;
   7. LA REMISE À REPORTER (la bande de la fenêtre, 2 octobre 2026) : une
      facture payée du rendez-vous porte une remise qu'il n'a pas reçue ; la
      vente la propose d'un geste, écrite avec le marqueur du comptoir ;
   8. LA CONTRE-RELECTURE DE V7 (15 décembre 2026) : la pièce soldée jamais
      recalculée (A1), le pourboire à son jour et dans sa caisse (A2), la
      collecte rapprochée lue réglée (A3) et ses frais écrits (A4), le merci
      qui s'ajoute (A5), le rôle attendu (A6), le forfait qui efface les
      remises (A7), le plafond comme la fenêtre (A8), la pièce d'un rituel
      réglé (P1), la carte du prochain rituel dans la fiche (P2), les jetons
      du pourboire, ceux de la page Régler (B5).
   `--prouve` plante des pannes À LA CONSTRUCTION (rien n'est écrit dans le
   dépôt) et exige que chacune fasse crier le banc.
   Lance : node scripts/verifie-ce-que-savait-la-fenetre.mjs [--prouve] */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const sansCommentaires = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const lis = (rel, panne) => {
  const t = readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
  return panne && panne.fichier === rel ? t.split(panne.cherche).join(panne.remplace) : t;
};
const code = (l, rel) => sansCommentaires(l(rel));
const compte = (texte, bout) => texte.split(bout).length - 1;
/** Le morceau entre deux repères ; un repère absent rend '' (garde : jamais un morceau faux). */
const entre = (texte, debut, fin) => {
  const i = texte.indexOf(debut);
  if (i < 0) return '';
  const j = fin ? texte.indexOf(fin, i + debut.length) : texte.length;
  return j < 0 ? '' : texte.slice(i, j);
};

const R = 'src/apps/trone/routes/';
const PUR = `${R}vente/caisse/ce-que-savait-la-fenetre-pur.ts`;
const ADRESSE = `${R}vente/caisse/adresse-de-la-caisse-pur.ts`;
const ENTREES = `${R}vente/caisse/les-entrees-de-la-vente-pur.ts`;
const CAISSE = `${R}vente/Caisse.tsx`;
const CARNET = `${R}clients/Carnet.tsx`;
const GESTES = `${R}clients/GestesDuRendezVous.tsx`;
const DASH = `${R}pilotage/Dashboard.tsx`;
const JOURNEE = `${R}finances/LaJournee.tsx`;
const MTN = `${R}finances/MtnMoMo.tsx`;
const COLLECTE = `${R}finances/CompteDeCollecteMtn.tsx`;
const TRESO = `${R}finances/tresorerie-donnees.ts`;
const LECTURE = `${R}vente/caisse/useLaCollecteARapprocher.ts`;
const ENCAISSEMENT = `${R}vente/encaissement-pur.ts`;
const ACTIONS = `${R}clients/actions.tsx`;
const ENCAISSEMENTS = `${R}finances/Encaissements.tsx`;
const JOUR = 'src/shared/caisse-du-jour-pur.ts';
const RECUS = 'src/shared/receipts.ts';
const REGLER = 'src/apps/regler/App.tsx';

const BRANCHEMENTS = [
  ['1. le rituel offert : la piece a celle qui offre, la soignee en mention, le recu a la payeuse', (l) => {
    const c = code(l, CAISSE);
    return c.includes('const posPayerId = rituelChoisi?.offertPar ? payeuseDuRituel({ offertPar: rituelChoisi.offertPar, payeurDuCompte: payeurDuCompteId, cliente: posClient?.id }) : payeurDuCompteId;')
      /* La pièce de la vente (neuve, coquille d'une reprise, pièce émise pour le serveur) au nom de la payeuse. */
      && compte(c, "posPayerId || client?.id || ''") === 3 && compte(c, 'forClientId: posPayerId && posPayerId !== clientId ? clientId : undefined') === 3
      /* Le reçu : les deux chemins d'un rituel. */
      && c.includes('const destR = destinataireDuRecu(') && c.includes('client: { ...destR, branchId: destR.branchId }, pdf: receiptR,')
      && c.includes('const destinataire = destinataireDuRecu(') && c.includes('client: { ...destinataire, branchId: destinataire.branchId }, pdf: receipt,')
      && c.includes('data-caisse="rituel-offert"')
      /* La case du reçu suit la fiche de celle qui le reçoit (la payeuse quand elle a un numéro). */
      && c.includes('const sansPapierPos = destinataireDuRecu(posPayer && posPayer.id !== posClient?.id ? posPayer : undefined, posClient)?.sansPapiersWa === true;')
      /* L'avoir reste celui du compte de la soignée (la fenêtre aussi) : son libellé nomme le payeur du compte. */
      && c.includes("...(payeurDuCompteId && payeurDuCompteId !== clientId ? { compte: payeurDuCompte?.name ?? 'famille' } : {}),");
  }],
  ['2. le forfait qui a bouge : la bande, « Reporter le meme taux », le forfait ecrit sur le rendez-vous (les deux chemins)', (l) => {
    const c = code(l, CAISSE);
    return c.includes('const forfaitBouge = rituelChoisi && !pieceSoldee ? leForfaitABouge(rituelChoisi, apptTotalXof(rituelChoisi, svcById)) : null;')
      && c.includes('leForfaitEcrit(rituelChoisi.forfait, { brutXof: forfaitBouge.brutXof, totalXof: forfaitReporte ? forfaitBouge.reporteXof : forfaitBouge.promisXof, aujourdhui: todayIso() })')
      && c.includes('const rituelAuForfait: Appointment | undefined = rituelChoisi && forfaitDuPassage ? { ...rituelChoisi, forfait: forfaitDuPassage } : rituelChoisi;')
      && c.includes('apptNetXof(rituelLu ?? rituelChoisi, svcById)')
      && compte(c, '...(forfaitDuPassage ? { forfait: forfaitDuPassage, discountPct: undefined, discountXof: undefined } : {}),') === 2
      && c.includes('...remiseDuComptoirEcrite(forfaitDuPassage ? { ...a, discountXof: undefined } : a, remise),')
      && c.includes('resteAvantXof: apptDueXof({ ...aAuForfait, ...fige, ...acompteReconnu }, svcById) + acompteImpute')
      && c.includes('data-caisse="forfait-bouge"') && c.includes('data-caisse="reporter-le-taux"') && c.includes('data-caisse="garder-le-total"')
      && c.includes('useEffect(() => { setForfaitReporte(false); }, [apptToSettle]);');
  }],
  ['3. « la Gamme reglee par » un autre moyen : par les parts, chacune sa caisse et sa trace, le stock sous la piece', (l) => {
    const c = code(l, CAISSE);
    return c.includes('data-caisse="gamme-reglee-par"') && !c.includes('setFenetreEncore') && !c.includes('fenetreEncore')
      && compte(c, 'versementsDesParts(parts, {') >= 3
      && c.includes('venteGamme(l.key.slice(2), l.qty, inv.number, dateVente, branch.id, { pieceId: inv.id, enPlus: !!pieceRelue })')
      && c.includes('venteGamme(l.key.slice(2), l.qty, inv.number, dateVente, branch.id, { pieceId: inv.id })')
      && c.includes('const versementsDuPassage = separeLaGamme(versementsR, laGammeEnArgent(gammeDuTicketXof, posAvoir, rituelFige.resteXof), () => `ip-${uid()}`);');
  }],
  ['4. le rituel regle : la vente l accepte pour sa Gamme ou son pourboire, sur sa piece, fige a zero ; le Carnet y mene', (l) => {
    const c = code(l, CAISSE);
    const k = code(l, CARNET);
    return c.includes('const pieceSoldee = !!pieceReprise && Math.round(invoiceResteXof(pieceReprise)) <= 0;')
      && c.includes('const dejaRecu = pieceSoldee ? [] : pieceReprise ? lArgentAMonterSurLaPiece(a, pieceReprise, dateVente) : lArgentDejaRecu(a, dateVente);')
      && c.includes('&& !(rituelFige?.piece && pieceSoldee && pourboire > 0);')
      && c.includes('if (p && a.id === apptToSettle) return true;')
      && c.includes('!ticketVide || (pieceSoldee && !!rituelFige?.piece) ? (')
      && c.includes('const acompteAVerifier = !!rituelChoisi && !pieceSoldee && !rituelChoisi.depositConfirmed')
      && c.includes('data-caisse="rituel-regle"')
      /* Le Carnet : « Encaisser (pourboire) » mène à la vente ; un rituel réglé sans pièce reçoit d'abord la sienne. */
      && k.includes('if (dueX > 0) encaisse(a); else encaisseLeRegle(a);')
      && k.includes("if (!pieceDuRendezVous(a, invoicesStore.get())) {\n      const r = emettreLaPieceDuRituelRegle(a, byId, branch.id);")
      && k.includes("navigate(adresseDeLaVente({ rdv: a.id }), { state: { retour: '/carnet' } });\n  };\n  \n")
      && !k.includes('PayAppointmentModal') && !k.includes('pourboireDe');
  }],
  ['5. la collecte MTN a rapprocher : la direction seule, la caisse MTN Collection, mtn-<reference>, sans frais ; lue rapprochee', (l) => {
    const c = code(l, CAISSE);
    const m = code(l, MTN);
    return c.includes("const laCollecte = useLaCollecteARapprocher(collecteDemandee && estDirection ? collecteDemandee : '');")
      && c.includes('const collecte = v.collecte && estDirection ? poseLaCollecte(v.collecte) : undefined;')
      && c.includes('const juge = laCollecteSePose(c, resteApresParts, (n) => fmtMoney(n, currency));')
      && c.includes('const id = idDeLaCollecte(c.reference);')
      && c.includes('setParts((prev) => (prev.some((x) => x.id === id) ? prev : [...prev, { id, methode: MTN_COLLECTION, montantXof: juge.pose, caisse: MTN_COLLECTION, note: noteDeLaCollecte(c.reference) }]));')
      && c.includes('cashboxesStore.set((prev) => poseLaCaisse(prev, caisseMtnNeuve(branch.id)))')
      && c.includes('const posee = invoices.find((i) => (i.payments ?? []).some((x) => x.id === idDeLaCollecte(ref)));')
      /* La direction ne relance l'adresse que pour une collecte (sinon son chargement défaisait le rituel choisi). */
      && c.includes('const directionPourLaCollecte: boolean | null = collecteDemandee ? (roleSu ? estDirection : null) : false;')
      && c.includes('      estDirection: directionPourLaCollecte,\n    });')
      /* Sans collecte demandée, le crochet répond la même chose dès le premier rendu. */
      && code(l, LECTURE).includes('if (!demandee) return RIEN_A_LIRE;')
      && code(l, LECTURE).includes(".eq('reference', ref).limit(1)")
      && m.includes("if (estDirection) navigate(adresseDeLaVente({ rdv: ou.rdvId, collecte: ou.reference }), { state: { retour: '/mtn' } });")
      && m.includes("else toast('Ce règlement MTN se rapproche à la Caisse, par la direction.');") && m.includes('const estDirection = useEstDirection();')
      && m.includes('...(rapprochee ? { rapprocheeSur: rapprochee.piece.id } : {}),') && !m.includes('PayAppointmentModal')
      && code(l, COLLECTE).includes('etatDuRapprochement(c, piecesDuPoste)')
      && code(l, TRESO).includes('const rapp = etatDuRapprochement(c, pieces);') && code(l, TRESO).includes('if (rapp.rapprochee && rapp.resteXof <= 0) continue;');
  }],
  ['6. « Terminer la seance » honore sans envoyer le lien Regler (M08) : la fiche le jour meme, le Carnet, le Tableau de bord, La journee ; un RDV passe garde « Terminer la seance · envoyer la facture » au Carnet (18 decembre)', (l) => {
    const g = code(l, GESTES);
    const k = code(l, CARNET);
    const termine = entre(k, 'const termineLaSeance = (a: Appointment, envoyer = false) => {', 'const honoreDuDoigt');
    const doigt = entre(k, 'const honoreDuDoigt = (a: Appointment) => {', '\n  };');
    /* 18 décembre 2026 (« je ne veux pas deux gestes ») : le seul envoi de
       `termineLaSeance` est celui du geste exprès d'un rendez-vous PASSÉ. */
    const envoiDuPasse = 'if (envoyer && a.date < todayISO() && h.facture && !h.deja) void envoiDeLaPiece.aRegler(h.facture.id, a.date, { memePasse: true });';
    const advance = entre(code(l, DASH), 'const advance = (a: Appointment) => {', '\n  };');
    const honore = entre(code(l, JOURNEE), "if (g === 'honore') {", 'return;');
    return g.includes("const terminable = appt.date === aujourdhui && appt.status !== 'honoré' && droits.peutEncaisser;")
      && g.includes('data-fiche-rdv="terminer-la-seance"') && g.includes("const honorable = appt.date < aujourdhui && appt.status !== 'honoré' && droits.peutEncaisser;")
      && !g.includes('aRegler(') && g.includes('if (!terminer) void envoiDeLaPiece.foyer(ids, appt.date, { renvoi: true });')
      && termine.length > 0 && termine.includes('honoreSansEncaisser(a, byId,')
      && compte(termine, 'aRegler(') === 1 && compte(termine, envoiDuPasse) === 1
      && doigt.includes('const h = termineLaSeance(a);') && !doigt.includes('termineLaSeance(a, true)')
      && k.includes('<button onClick={termine}>Terminer la séance</button>') && !k.includes('le reste part sur son WhatsApp')
      && compte(k, 'termineLaSeance(a, true)') === 1
      && k.includes('{a.date < todayISO() && dueX > 0 && (\n                        <button onClick={termineEtEnvoie}>Terminer la séance · envoyer la facture</button>')
      && k.includes('if (!terminer) void envoiDeLaPiece.foyer(ids, a.date, { renvoi: true });')
      && k.includes("setDefaire({ dit: `${qui} · ${a.time} : honoré, sans message${sonProchain}`, fn: () => { void deshonoreLeRituel(a, byId); } });")
      && advance.length > 0 && advance.includes('honoreSansEncaisser(a, byId,') && !advance.includes('aRegler(')
      && honore.length > 0 && honore.includes('honoreSansEncaisser(a, byId,') && !honore.includes('aRegler(');
  }],
  ['7. la remise a reporter : proposee d un geste, ecrite avec le marqueur du comptoir, jamais pour un forfait', (l) => {
    const c = code(l, CAISSE);
    return c.includes('const aReporter = rituelChoisi && !rituelChoisi.forfait ? remiseDeFactureAReporter({')
      && c.includes('remiseDejaSurLeRdvXof: rituelChoisi.discountXof ?? 0,')
      && c.includes("factures: invoices.filter((i) => i.kind === 'facture' && i.status === 'payée'")
      && c.includes('{ ...a, ...remiseDuComptoirEcrite(a, aReporter.xof) }')
      && c.includes('data-caisse="reporter-la-remise" disabled={occupe} onClick={reporteLaRemise}')
      && c.includes('(!!rituelChoisi.offertPar || !!forfaitBouge || !!aReporter)');
  }],
  ['8. la contre-relecture de V7 : piece soldee figee, pourboire a son jour, collecte lue reglee et ses frais, merci, role, forfait, plafond, piece du rituel regle, carte, jetons', (l) => {
    const c = code(l, CAISSE);
    const k = code(l, CARNET);
    const g = code(l, GESTES);
    const reg = l(REGLER).match(/const POURBOIRES = \[([0-9, ]+)\];/);
    /* A1 : la pièce soldée, ni lignes ni reste redemandé. */
    return c.includes('const lignes = pieceSoldee || (a.seriesIndex ?? 1) > 1 ? null : lignesDuRituel({')
      && c.includes('resteXof: pieceSoldee ? 0 : ceQueDemandeLaReprise(resteDeLaPieceXof, plafond),')
      /* A2 : le pourboire posé à son jour et dans sa caisse ; sans moyen, il ne s'encaisse pas. */
      && c.includes('pourboiresPoses: lesPourboiresDuPassage({\n            pourboireXof: pourboireRecu, jour: dateVente, versements: versementsDuPassage,')
      && c.includes('caisseDuMoyen: !mndPay && pay && pay !== MND ? activeCashbox || undefined : undefined,')
      && c.includes('if (!mndPay && pourboireSansMoyen) return;') && c.includes('data-caisse="pourboire-sans-moyen"')
      && compte(c, 'pourboireSansMoyen') >= 5
      /* A3 : la trésorerie lit les collectes rapprochées réglées. */
      && code(l, TRESO).includes('collectes: lesCollectesDuRapprochement(collectes, pieces),')
      /* A4 : les frais aux identifiants du serveur, une fois ; le crochet lit frais_xof. */
      && c.includes('const frais = lesFraisDeLaCollecte(v.collecte, { branchId: branch.id, jour: dateVente, reglages: settings });')
      && c.includes('if (frais.depense) { const d = frais.depense; expensesStore.set((prev) => (prev.some((e) => e.id === d.id) ? prev : [...prev, d])); }')
      && c.includes('if (frais.entree) { const h: MouvementHorsActivite = { ...frais.entree,')
      && c.includes('entreesHorsActiviteStore.set((prev) => (prev.some((e) => e.id === h.id) ? prev : [...prev, h]));')
      && code(l, LECTURE).includes('pourboire_xof,frais_xof')
      /* A5 : le merci s'ajoute ; sans destination, il se dit. */
      && c.includes('if (c.pourboireXof > 0 && !pourboireDeja && merciAjoute.current !== id) {\n      merciAjoute.current = id;\n      setPourboireStr((s) => String(Math.max(0, Math.round(Number(s) || 0)) + c.pourboireXof));')
      && c.includes('const merciNonPose = merciDeLaCollecte > 0 ? merciDeLaCollecte - (beneficiaires.length ? Math.min(pourboire, merciDeLaCollecte) : 0) : 0;')
      && c.includes('data-caisse="merci-non-pose"')
      /* A6 : le rôle d'abord su. */
      && c.includes('const roleSu = useMaTete().pret;')
      /* A8 : comme la fenêtre, la fiche de celle qui paie, jamais celle de la soignée. */
      && c.includes('const payeurDuTicket = posPayerId ? clients.find((c) => c.id === posPayerId) : undefined;')
      && c.includes('const tetesDuFoyer = payeurDuTicket ? tetesDuCompte(payeurDuTicket, clients, families) : posPayerId ? [posPayerId] : [];')
      /* P1 : « (pourboire) » pour un rituel rendu ; Encaissements de même. */
      && k.includes("{canEncaisser && peutEncaisserIci && (dueX > 0 || a.status === 'honoré') && (")
      && code(l, ENCAISSEMENTS).includes("&& a.status === 'honoré'\n    && !a.invoiceId")
      /* P2 : la carte du prochain rituel, puis la fiche se ferme. */
      && g.includes('if (h.honore && laCarteSOuvreApresLHonneur(appt.id)) setProchainPour(appt.id);\n    else onClose();')
      && g.includes('if (prochainPour) return <FenetreDuProchainRituel rituelId={prochainPour} onClose={() => { setProchainPour(null); onClose(); }} />;')
      /* B5 : les jetons du pourboire de la vente sont ceux de la page Régler. */
      && !!reg && c.includes(`{[${reg[1]}].map((v) => (`);
  }],
];

const PANNES = [
  /* La règle. */
  ['1 la payeuse passe apres le compte famille', PUR, "  const offert = String(o.offertPar ?? '').trim();\n  if (offert) return offert;\n", ''],
  ['1 le recu va a la payeuse sans numero', PUR, '  return payeuse && payeuse.phone?.trim() ? payeuse : soignee;', '  return payeuse ?? soignee;'],
  ['2 un Moment se lit comme un forfait qui a bouge', PUR, '  if (!f || a.momentEnTrois) return null;', '  if (!f) return null;'],
  ['2 le report ne reprend pas le taux', PUR, 'reporteXof: Math.max(0, Math.round(brut * (1 - taux / 100)))', 'reporteXof: brut'],
  ['2 le forfait ecrit garde l ancienne base', PUR, 'baseXof: Math.max(0, Math.round(Number(o.brutXof) || 0)), poseAt };', 'baseXof: Math.round(Number(f.baseXof) || 0), poseAt };'],
  ['4 l adresse refuse encore un rituel regle', ADRESSE, "        return { geste: 'vente-du-rdv', rdvId: r.id, clientId: r.clientId, pieceId: p.id, regle: true };", "        return { geste: 'refus', dit: 'Ce rituel est déjà réglé.', pieceId: p.id };"],
  ['4 une capture se pose sur un rituel regle', ADRESSE, "        if (voyage) return { geste: 'refus', dit: 'Ce rituel est déjà réglé.', pieceId: p.id };\n", ''],
  ['5 la collecte s ouvre a toute l equipe', ADRESSE, "    if (!l.estDirection) return { geste: 'refus', dit: 'Rapprocher un règlement MTN est réservé à la direction.' };\n", ''],
  ['5 une collecte deja sur une piece se repose', ADRESSE, "    if (c.pieceDejaPosee) return { geste: 'refus',", "    if (false) return { geste: 'refus',"],
  ['5 une collecte encore en lecture est refusee au lieu d attendre', ADRESSE, "    if (c === null) return { geste: 'refus', dit: 'Le règlement MTN se lit encore : la vente s’ouvrira seule dès qu’il sera là.', attendre: true };\n", ''],
  ['5 la collecte d un autre rendez-vous se pose', ADRESSE, "    if ((c.rdv_id ?? '').trim() !== rdvId) return", '    if (false) return'],
  ['5 l identifiant n est plus celui du serveur', PUR, 'export const idDeLaCollecte = (reference: string): string => `mtn-${String(reference).trim().toLowerCase()}`;', 'export const idDeLaCollecte = (reference: string): string => `rap-${String(reference).trim().toLowerCase()}`;'],
  ['5 les frais ajoutes vont sur la piece', PUR, '  const pourLaPiece = Math.max(0, n(c.montant_xof) - n(c.frais_ajoutes_xof));', '  const pourLaPiece = n(c.montant_xof);'],
  ['5 la collecte se pose au-dela du reste', PUR, '  const pose = Math.min(m, r);', '  const pose = m;'],
  ['5 la ligne a rapprocher va a la piece au lieu de la vente', ENTREES, "  if (c.etat === 'recu' && c.a_rapprocher) return { vers: 'rapprocher',", "  if (false) return { vers: 'rapprocher',"],
  ['5 une collecte rapprochee se rouvre', ENTREES, '  if (o.rapprocheeSur) return { vers: \'facture\', pieceId: o.rapprocheeSur };\n', ''],
  /* Le câblage. */
  ['1 la piece d un rituel offert va au compte famille', CAISSE, 'const posPayerId = rituelChoisi?.offertPar ? payeuseDuRituel(', 'const posPayerId = false ? payeuseDuRituel('],
  ['1 le recu d une reprise part chez la soignee', CAISSE, 'client: { ...destR, branchId: destR.branchId }, pdf: receiptR,', 'client: { ...client!, branchId: client!.branchId }, pdf: receiptR,'],
  ['1 la case du recu suit la soignee, pas celle qui le recoit', CAISSE, 'const sansPapierPos = destinataireDuRecu(posPayer && posPayer.id !== posClient?.id ? posPayer : undefined, posClient)?.sansPapiersWa === true;', 'const sansPapierPos = posClient?.sansPapiersWa === true;'],
  ['7 la remise se reporte sur un forfait', CAISSE, 'const aReporter = rituelChoisi && !rituelChoisi.forfait ? remiseDeFactureAReporter({', 'const aReporter = rituelChoisi ? remiseDeFactureAReporter({'],
  ['7 le report oublie le marqueur du comptoir', CAISSE, '{ ...a, ...remiseDuComptoirEcrite(a, aReporter.xof) }', '{ ...a, discountXof: (a.discountXof ?? 0) + aReporter.xof }'],
  ['7 la bande de la remise ne se montre plus', CAISSE, '(!!rituelChoisi.offertPar || !!forfaitBouge || !!aReporter)', '(!!rituelChoisi.offertPar || !!forfaitBouge)'],
  ['2 la bande du forfait disparait', CAISSE, 'data-caisse="reporter-le-taux"', 'data-caisse="autre"'],
  ['2 le forfait ne s ecrit plus sur le rendez-vous (piece reprise)', CAISSE, "          ...(forfaitDuPassage ? { forfait: forfaitDuPassage, discountPct: undefined, discountXof: undefined } : {}),\n          invoiceId: inv.id,\n          paidXof: (a.paidXof ?? 0) + recuDuRituel,", "          invoiceId: inv.id,\n          paidXof: (a.paidXof ?? 0) + recuDuRituel,"],
  ['2 le report fait une remise du comptoir fantome', CAISSE, 'resteAvantXof: apptDueXof({ ...aAuForfait, ...fige, ...acompteReconnu }, svcById) + acompteImpute', 'resteAvantXof: apptDueXof({ ...a, ...fige, ...acompteReconnu }, svcById) + acompteImpute'],
  ['2 le ticket ignore le forfait reporte', CAISSE, 'apptNetXof(rituelLu ?? rituelChoisi, svcById)', 'apptNetXof(rituelChoisi, svcById)'],
  ['3 la Gamme d une reprise ne sort plus du stock', CAISSE, "if (!venteGamme(l.key.slice(2), l.qty, inv.number, dateVente, branch.id, { pieceId: inv.id, enPlus: !!pieceRelue })) sansFicheR.push(l);", 'if (false) sansFicheR.push(l);'],
  ['4 un rituel regle remonte son argent sur sa piece', CAISSE, 'const dejaRecu = pieceSoldee ? [] : pieceReprise', 'const dejaRecu = pieceReprise'],
  ['4 le pourboire seul ne s encaisse pas', CAISSE, '\n    && !(rituelFige?.piece && pieceSoldee && pourboire > 0);', ';'],
  ['4 le Carnet n emet plus la piece d un vieux rituel regle', CARNET, "    if (!pieceDuRendezVous(a, invoicesStore.get())) {\n      const r = emettreLaPieceDuRituelRegle(a, byId, branch.id);", "    if (false) {\n      const r = emettreLaPieceDuRituelRegle(a, byId, branch.id);"],
  ['5 le chargement de la direction relance l adresse d un simple rendez-vous', CAISSE, 'const directionPourLaCollecte: boolean | null = collecteDemandee ? (roleSu ? estDirection : null) : false;', 'const directionPourLaCollecte: boolean | null = roleSu ? estDirection : null;'],
  ['5 le crochet de la collecte bascule apres l ouverture', LECTURE, '  if (!demandee) return RIEN_A_LIRE;' + String.fromCharCode(10), ''],
  ['5 la collecte se pose pour toute l equipe', CAISSE, 'const collecte = v.collecte && estDirection ? poseLaCollecte(v.collecte) : undefined;', 'const collecte = v.collecte ? poseLaCollecte(v.collecte) : undefined;'],
  ['5 la collecte prend un identifiant neuf', CAISSE, '    const id = idDeLaCollecte(c.reference);', '    const id = `ip-${uid()}`;'],
  ['5 la collecte va dans une autre caisse', CAISSE, 'montantXof: juge.pose, caisse: MTN_COLLECTION, note:', 'montantXof: juge.pose, caisse: activeCashbox, note:'],
  ['5 MTN MoMo n envoie plus la collecte a la vente', MTN, 'adresseDeLaVente({ rdv: ou.rdvId, collecte: ou.reference })', 'adresseDeLaVente({ rdv: ou.rdvId })'],
  ['5 la tresorerie compte encore une collecte rapprochee', TRESO, '      if (rapp.rapprochee && rapp.resteXof <= 0) continue;\n', ''],
  ['6 la fiche n offre pas « Terminer la seance » le jour meme', GESTES, "  const terminable = appt.date === aujourdhui && appt.status !== 'honoré' && droits.peutEncaisser;", '  const terminable = false;'],
  ['6 le Carnet renvoie le lien a « Terminer »', CARNET, 'if (envoyer && a.date < todayISO() && h.facture && !h.deja) void envoiDeLaPiece', 'if (h.facture && !h.deja) void envoiDeLaPiece'],
  /* 18 décembre 2026 : le geste exprès d'un RDV passé envoie, rien d'autre. */
  ['6 le Carnet envoie aussi le jour meme quand on le demande', CARNET, 'if (envoyer && a.date < todayISO() && h.facture', 'if (envoyer && h.facture'],
  ['6 le toucher direct du Carnet envoie', CARNET, '    const h = termineLaSeance(a);\n    if (!h.honore) return;', '    const h = termineLaSeance(a, true);\n    if (!h.honore) return;'],
  ['6 « Terminer la seance · envoyer la facture » n envoie plus', CARNET, '                    termineLaSeance(a, true);\n', '                    termineLaSeance(a);\n'],
  ['6 « Terminer la seance · envoyer la facture » disparait', CARNET, '<button onClick={termineEtEnvoie}>Terminer la séance · envoyer la facture</button>', '<button onClick={termineEtEnvoie}>Honorer</button>'],
  ['6 le Tableau de bord renvoie le lien a « Terminer »', DASH, '        bands, sets, cats: categories, byId, tousServices: [...byId.values()], produits: produitsTarif,\n      }));\n', "        bands, sets, cats: categories, byId, tousServices: [...byId.values()], produits: produitsTarif,\n      }));\n      void ({} as { aRegler: (x: string) => void }).aRegler('x');\n"],
  ['6 La journee renvoie le lien a « Terminer »', JOURNEE, "        client: clients.find((c) => c.id === a.clientId), bands, sets, cats: categories, byId, tousServices: services, produits,\n      }));\n      return;", "        client: clients.find((c) => c.id === a.clientId), bands, sets, cats: categories, byId, tousServices: services, produits,\n      }));\n      void envoiDeLaPiece.aRegler(a.id, a.date, { memePasse: true });\n      return;"],
  ['6 la fiche termine le foyer en envoyant sa facture', GESTES, '    if (!terminer) void envoiDeLaPiece.foyer(ids, appt.date, { renvoi: true });', '    void envoiDeLaPiece.foyer(ids, appt.date, { renvoi: !terminer });'],
  /* La contre-relecture de V7 (15 décembre 2026). */
  ['A1 la piece soldee se recale sur le rituel', ENCAISSEMENT, '  const lignesDuRituel = pieceSoldeeAvant(piece) ? null : r.lignesDuRituel;', '  const lignesDuRituel = r.lignesDuRituel;'],
  ['A1 une piece qui doit encore se lit soldee', ENCAISSEMENT, "  piece.status === 'payée' && Math.round(invoiceResteXof(piece)) <= 0;", "  piece.status === 'payée';"],
  ['A1 la vente recalcule les lignes d une piece soldee', CAISSE, 'const lignes = pieceSoldee || (a.seriesIndex ?? 1) > 1 ? null : lignesDuRituel({', 'const lignes = (a.seriesIndex ?? 1) > 1 ? null : lignesDuRituel({'],
  ['A1 la vente redemande l ecart d une piece soldee', CAISSE, 'resteXof: pieceSoldee ? 0 : ceQueDemandeLaReprise(resteDeLaPieceXof, plafond),', 'resteXof: ceQueDemandeLaReprise(resteDeLaPieceXof, plafond),'],
  ['A2 la reprise oublie le pourboire pose', ENCAISSEMENT, '    ...(posesDuPassage.length > 0 ? { pourboiresPoses: [...(piece.pourboiresPoses ?? []), ...posesDuPassage] } : {}),\n', ''],
  ['A2 la caisse du jour ignore le pourboire pose', JOUR, '    for (const p of i.pourboiresPoses ?? []) {', '    for (const p of [] as { xof: number; caisse: string; jour: string }[]) {'],
  ['A2 le registre ignore le pourboire pose', RECUS, "      const poses = i.fx ? [] : (i.pourboiresPoses ?? []).filter(", "      const poses = [].filter("],
  ['A2 le merci d une collecte ne va pas a MTN Collection', ENCAISSEMENT, '  if (o.merci && o.merci.caisse) {', '  if (false) {'],
  ['A2 la vente ne pose plus le pourboire a son jour', CAISSE, '          pourboiresPoses: lesPourboiresDuPassage({\n            pourboireXof: pourboireRecu, jour: dateVente, versements: versementsDuPassage,', '          pourboiresPosesOublies: lesPourboiresDuPassage({\n            pourboireXof: pourboireRecu, jour: dateVente, versements: versementsDuPassage,'],
  ['A2 le pourboire seul s encaisse sans moyen', CAISSE, '    if (!mndPay && pourboireSansMoyen) return;\n', ''],
  ['A3 la collecte rapprochee reste a rapprocher', PUR, '  return collectes.map((c) => (c.a_rapprocher && etatDuRapprochement(c, pieces).rapprochee ? { ...c, a_rapprocher: null } : c));', '  return collectes.map((c) => c);'],
  ['A3 la tresorerie lit les collectes brutes', TRESO, 'collectes: lesCollectesDuRapprochement(collectes, pieces),', 'collectes,'],
  ['A4 les frais gardes prennent un identifiant neuf', 'src/shared/collecte-mtn-pur.ts', "    id: `hors-mtn-${String(o.reference).toLowerCase()}`,", "    id: `hors-${String(o.reference).toLowerCase()}`,"],
  ['A4 la vente n ecrit pas les frais', CAISSE, 'if (frais.entree) { const h', 'if (false) { const h'],
  ['A4 les frais s ecrivent deux fois', CAISSE, 'expensesStore.set((prev) => (prev.some((e) => e.id === d.id) ? prev : [...prev, d]));', 'expensesStore.set((prev) => [...prev, d]);'],
  ['A4 les frais lus ignorent ceux du serveur', PUR, '  const fraisMtn = n(c.frais_xof) > 0 ? n(c.frais_xof) : fraisDeMtn(n(c.montant_xof));', '  const fraisMtn = fraisDeMtn(n(c.montant_xof));'],
  ['A5 le merci remplace le pourboire', CAISSE, 'setPourboireStr((s) => String(Math.max(0, Math.round(Number(s) || 0)) + c.pourboireXof));', 'setPourboireStr(String(c.pourboireXof));'],
  ['A5 le merci s ajoute deux fois quand la pose se rejoue', CAISSE, ' && !pourboireDeja && merciAjoute.current !== id) {', ' && !pourboireDeja) {'],
  ['A5 le merci non pose ne se dit pas', CAISSE, 'data-caisse="merci-non-pose"', 'data-caisse="autre-chose"'],
  ['A6 le role inconnu refuse la collecte', ADRESSE, "    if (l.estDirection === null) return { geste: 'refus', dit: 'Le rôle se lit encore : la vente s’ouvrira seule dès qu’il sera su.', attendre: true };\n", ''],
  ['A6 MTN MoMo envoie toute l equipe a la vente', MTN, 'if (estDirection) navigate(adresseDeLaVente(', 'if (true) navigate(adresseDeLaVente('],
  ['A7 le forfait garde les remises', CAISSE, "          ...(forfaitDuPassage ? { forfait: forfaitDuPassage, discountPct: undefined, discountXof: undefined } : {}),\n          ...acompteReconnu,", "          ...(forfaitDuPassage ? { forfait: forfaitDuPassage } : {}),\n          ...acompteReconnu,"],
  ['A7 la remise du comptoir s ajoute a l ancienne sous un forfait', CAISSE, '...remiseDuComptoirEcrite(forfaitDuPassage ? { ...a, discountXof: undefined } : a, remise),', '...remiseDuComptoirEcrite(a, remise),'],
  ['A8 le plafond retombe sur la soignee', CAISSE, 'const payeurDuTicket = posPayerId ? clients.find((c) => c.id === posPayerId) : undefined;', 'const payeurDuTicket = posPayer ?? posClient;'],
  ['P1 la piece d un rituel a venir s emet', ACTIONS, "  if (appt.status !== 'honoré') return { ok: false, deja: false };\n  const r = factureAEnvoyer(", '  const r = factureAEnvoyer('],
  ['P1 l acompte ne monte pas sur la piece', ACTIONS, '      if (acompte > 0) {\n        monte.push(', '      if (false) {\n        monte.push('],
  ['P1 l argent d un carnet d avant n est pas monte', ACTIONS, '      if (carnetDAvant > dejaSurLaPiece) {', '      if (false) {'],
  ['P1 le Carnet propose « (pourboire) » a un rendez-vous a venir', CARNET, "{canEncaisser && peutEncaisserIci && (dueX > 0 || a.status === 'honoré') && (", '{canEncaisser && peutEncaisserIci && ('],
  ['P1 Encaissements emet pour un rendez-vous a venir', ENCAISSEMENTS, "    && a.status === 'honoré'\n    && !a.invoiceId", '    && !a.invoiceId'],
  ['P2 la fiche ferme sans la carte du prochain rituel', GESTES, '    if (h.honore && laCarteSOuvreApresLHonneur(appt.id)) setProchainPour(appt.id);\n    else onClose();', '    onClose();'],
  ['B5 les jetons de la vente s ecartent de la page Regler', CAISSE, '{[500, 1000, 2000, 5000, 10000].map((v) => (', '{[500, 1000, 2000, 5000].map((v) => ('],
].map(([nom, fichier, cherche, remplace]) => ({ nom, fichier, cherche, remplace }));

const dossier = mkdtempSync(path.join(tmpdir(), 'ce-que-savait-la-fenetre-'));
/* La vente (encaissement-pur, finance) tire le magasin : un localStorage de banc, sans réseau. */
const BANNIERE = `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = globalThis.window ?? { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, location: { href: 'http://x/', origin: 'http://x', pathname: '/', hash: '', search: '' } };
globalThis.CustomEvent = globalThis.CustomEvent ?? class { constructor(t, o) { this.type = t; Object.assign(this, o); } };
globalThis.document = globalThis.document ?? {
  body: { dataset: {}, appendChild() {} }, addEventListener() {}, removeEventListener() {}, visibilityState: 'visible',
  createElement: () => ({ setAttribute() {}, style: {}, classList: { add() {} }, remove() {} }), querySelectorAll: () => [],
};`;

async function passe(panne, muet) {
  const sortie = path.join(dossier, `harnais-${Math.random().toString(36).slice(2)}.mjs`);
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-ce-que-savait-la-fenetre.harnais.ts')],
    bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
    loader: { '.css': 'empty', '.woff2': 'empty', '.png': 'empty', '.svg': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', BASE_URL: '/' }) },
    banner: { js: BANNIERE },
    plugins: panne ? [{
      name: 'la-panne',
      setup(b) {
        b.onLoad({ filter: /\.tsx?$/ }, (args) => {
          const rel = path.relative(racine, args.path).split(path.sep).join('/');
          if (rel !== panne.fichier) return null;
          return { contents: lis(rel, panne), loader: args.path.endsWith('x') ? 'tsx' : 'ts', resolveDir: path.dirname(args.path) };
        });
      },
    }] : [],
  });
  const r = spawnSync(process.execPath, [sortie], { cwd: racine, encoding: 'utf8' });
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
