import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* LA PIÈCE REPRISE, ÉPROUVÉE · 3 décembre 2026 (les Portes du paiement, V3,
   P9 au comptoir, écran F). Un rituel qui a déjà sa pièce s'encaisse dans la
   vente de la Caisse, et le versement s'inscrit sur CETTE pièce : jamais de
   pièce jumelle. La règle vit dans vente/encaissement-pur.ts
   (`repriseDeLaPiece`, `verseSurLaPiece`, `separeLaGamme`, `lAcompteAMonter`,
   `lArgentAMonterSurLaPiece`, `leCarnetDeLaReprise`, `ceQueDemandeLaReprise`),
   vente/caisse/lignes-du-rituel-pur.ts (sortie de la fenêtre),
   vente/caisse/adresse-de-la-caisse-pur.ts (`lisLAdresse`), shared/
   caisse-du-versement.ts (`inscritAuCarnet`) et shared/une-piece-un-message-pur.ts
   (`cleDuRecu`). Le harnais la JOUE sur des données, puis lit le câblage
   (la vente, l'adresse). Portes V7 (15 décembre 2026) : la fenêtre
   « Encaisser le rituel » est retirée ; ses fautes deviennent celles de la
   vente (ses lignes, la Gamme d'avant) et celle de son retour.

   `node scripts/verifie-la-piece-reprise.mjs [--prouve]`

   Le banc tourne dans un PROCESSUS FILS ; son dossier temporaire s'efface
   dans un `finally`. `--prouve` remet chaque faute UNE À UNE et exige que le
   banc crie. LA FAUTE NE S'ÉCRIT JAMAIS DANS LE DÉPÔT (d'autres équipes y
   écrivent, et le verrou de OneDrive peut garder une panne écrite) : elle est
   servie à esbuild au chargement du fichier, et au harnais quand il lit une
   source (`__FAUTE__`). Les empreintes des fichiers sont comparées avant et
   après. Une faute dont le texte ne se trouve plus (exactement une fois)
   fait échouer la preuve : elle ne prouverait rien. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

const ENC = 'src/apps/trone/routes/vente/encaissement-pur.ts';
const LIGNES = 'src/apps/trone/routes/vente/caisse/lignes-du-rituel-pur.ts';
const ADRESSE = 'src/apps/trone/routes/vente/caisse/adresse-de-la-caisse-pur.ts';
const VERSEMENT = 'src/shared/caisse-du-versement.ts';
const MESSAGE = 'src/shared/une-piece-un-message-pur.ts';
const ACTIONS = 'src/apps/trone/routes/clients/actions.tsx';
const CAISSE = 'src/apps/trone/routes/vente/Caisse.tsx';
const RECU = 'src/shared/recu-whatsapp.ts';
const PANNES = [
  /* I. Le déplacement */
  ['le Moment ventile sur les prix pleins', LIGNES, '  if (o.moment) return [ligneFacture(nomForfait || libelle, net)];\n', ''],
  ['la remise de ligne prend l index de la liste retrouvee', LIGNES, '    const r = o.remiseDe(posRituel[idx] >= 0 ? posRituel[idx] : idx);', '    const r = o.remiseDe(idx);'],
  ['le contenu du forfait n est plus grave', LIGNES, '    if (dedans.length > 0) ligne.detail = dedans;\n', ''],
  ['plus d ajustement au-dessus des prix pleins', LIGNES, "  if (net > grossSum) l.push(ligneFacture('Ajustement · prix consenti ce jour-là', net - grossSum));\n", ''],
  ['la remise globale sans prestation', LIGNES, '  return avecPrestations && netDesLignes > netXof ? netDesLignes - netXof : 0;', '  return netDesLignes > netXof ? netDesLignes - netXof : 0;'],
  ['la vente garde une fermeture des lignes du rituel', CAISSE, '    const lignes = pieceSoldee || (a.seriesIndex ?? 1) > 1 ? null : lignesDuRituel({', '    const lignes = pieceSoldee || (a.seriesIndex ?? 1) > 1 ? null : lignesDuRituelLocal({'],
  ['la fenetre revient dans actions.tsx', ACTIONS, 'export function awardLoyalty(', 'export function PayAppointmentModal() { return null; }\nexport function awardLoyalty('],
  /* II. La reprise */
  ['le journal d avant oublie', ENC, '  const journal = [...invoiceReglements(piece), ...r.versements];', '  const journal = [...r.versements];'],
  ['le journal sans la piece d avant le journal', ENC, '  const journal = [...invoiceReglements(piece), ...r.versements];', '  const journal = [...(piece.payments ?? []), ...r.versements];'],
  ['le statut avec la tolerance de 1 F', ENC, "  return { ...neuve, status: invoiceSoldee(neuve) ? 'payée' : 'envoyée' };", "  return { ...neuve, status: invoiceResteXof(neuve) <= 1 ? 'payée' : 'envoyée' };"],
  ['la piece reprise toujours payee', ENC, "  return { ...neuve, status: invoiceSoldee(neuve) ? 'payée' : 'envoyée' };", "  return { ...neuve, status: 'payée' };"],
  ['la Gamme d avant perdue', ENC, '        ...piece.lines.filter((l) => !estLigneDeFraisDeCarte(l) && gamme(l)),\n', ''],
  ['les frais d avant perdus', ENC, '        ...fraisDAvant,\n        ...fraisEnPlus,\n      ],', '        ...fraisEnPlus,\n      ],'],
  ['le moyen du dernier versement', ENC, "  const premier = journal.find((v) => v.method !== 'Acompte' && v.method !== 'Avoir')\n    ?? journal.find((v) => v.method === 'Avoir') ?? journal[0];", '  const premier = journal[journal.length - 1];'],
  ['le reflet dit Acompte', ENC, "  const premier = journal.find((v) => v.method !== 'Acompte' && v.method !== 'Avoir')\n    ?? journal.find((v) => v.method === 'Avoir') ?? journal[0];", '  const premier = journal[0];'],
  ['le pourcentage d une serie en francs a centimes', ENC, '    const pctEnFrancs = pct > 0 ? Math.round(sous) - Math.round(sous * (1 - pct / 100)) : 0;', '    const pctEnFrancs = pct > 0 ? sous - Math.round(sous * (1 - pct / 100)) : 0;'],
  ['une piece nee pendant la vente ne se voit pas', ENC, '  (tenue ? !relue || relue.id !== tenue.id || invoiceRegleXof(relue) !== invoiceRegleXof(tenue) : !!relue);', '  (tenue ? !relue || relue.id !== tenue.id || invoiceRegleXof(relue) !== invoiceRegleXof(tenue) : false);'],
  ['la piece qui a recu de l argent ne change pas', ENC, '  (tenue ? !relue || relue.id !== tenue.id || invoiceRegleXof(relue) !== invoiceRegleXof(tenue) : !!relue);', '  (tenue ? !relue || relue.id !== tenue.id : !!relue);'],
  ['une prestation passe pour de la Gamme sur une reprise', ENC, "  lignes.filter((l) => l.kind !== 'product');", "  lignes.filter((l) => l.kind === 'formation');"],
  ['l argent du carnet monte passe pour l acompte', LIGNES, "  v.method === 'Acompte' && !(v.note ?? '').startsWith(NOTE_DU_CARNET_MONTE);", "  v.method === 'Acompte';"],
  ['l acompte retire du compte l argent du carnet monte', ENC, '    const k = pool.findIndex((p) => estLAcompteVrai(p) && f(p.amountXof) === depot);', "    const k = pool.findIndex((p) => p.method === 'Acompte' && f(p.amountXof) === depot);"],
  ['la ligne qui nomme la piece ne prend plus son jumeau', ENC, "      const k = jumeau(v, (p) => p.method !== 'Acompte');\n      if (k >= 0) pris.add(k);\n", ''],
  ['le recu d un rituel passe dit encore rattrapage', RECU, "  return `Reçu non envoyé : le rituel date du ${dateDe(o.jourDuRituel ?? o.jourDuPaiement)}, et le règlement d’un rituel passé ne prévient pas la cliente (règle du 18 octobre).`;", "  return 'Reçu non envoyé : un rattrapage d’un jour passé ne prévient pas la cliente.';"],
  ['l acompte ne se cumule plus', ENC, "    depositCreditXof: ((piece.depositCreditXof ?? 0) + f(r.acompteXof ?? 0)) || undefined,", "    depositCreditXof: f(r.acompteXof ?? 0) || undefined,"],
  ['le pourboire ne se cumule plus', ENC, "    tipXof: ((piece.tipXof ?? 0) + f(r.pourboireXof ?? 0)) || undefined,", "    tipXof: f(r.pourboireXof ?? 0) || undefined,"],
  ['la reprise prend une piece jumelle', ENC, '  return prev.some((x) => x.id === piece.id) ? prev.map((x) => (x.id === piece.id ? piece : x)) : [piece, ...prev];', '  return [piece, ...prev];'],
  ['la piece effacee perd l argent', ENC, '  return prev.some((x) => x.id === piece.id) ? prev.map((x) => (x.id === piece.id ? piece : x)) : [piece, ...prev];', '  return prev.map((x) => (x.id === piece.id ? piece : x));'],
  ['une seance de serie ecrit des zeros', ENC, '      lines: [...sansFrais, ...enPlus, ...fraisDAvant, ...fraisEnPlus],', '      lines: [...sansFrais.map((l) => ({ ...l, unitXof: 0 })), ...enPlus, ...fraisDAvant, ...fraisEnPlus],'],
  ['le pourcentage d une serie mord la Gamme du jour', ENC, '      globalDiscountPct: 0,\n      globalDiscountXof: xof > 0 ? xof : undefined,', '      globalDiscountPct: pct,\n      globalDiscountXof: (piece.globalDiscountXof ?? 0) || undefined,'],
  ['la reprise reecrit l argent deja recu en Acompte', ENC, '  for (const d of v.reprise ? [] : v.dejaRecu ?? []) {', '  for (const d of v.dejaRecu ?? []) {'],
  ['l acompte monte deux fois', ENC, '): number => (a.depositConfirmed && f(Number(a.depositXof) || 0) > 0 && !acompteDejaSurLaPiece(piece) ?', '): number => (a.depositConfirmed && f(Number(a.depositXof) || 0) > 0 ?'],
  ['l acompte non verifie monte', ENC, '): number => (a.depositConfirmed && f(Number(a.depositXof) || 0) > 0 && !acompteDejaSurLaPiece(piece) ?', '): number => (f(Number(a.depositXof) || 0) > 0 && !acompteDejaSurLaPiece(piece) ?'],
  ['la Gamme se taille dans les premiers versements', ENC, '  for (let i = versements.length - 1; i >= 0 && reste > 0; i--) {', '  for (let i = 0; i < versements.length && reste > 0; i++) {'],
  ['la Gamme se taille dans l acompte', ENC, "    if (v.method === 'Acompte' || v.method === 'Avoir' || estVersementDeFraisDeCarte(v) || /^Gamme\\b/.test(v.note ?? '')) continue;\n    const m = Math.min(reste, f(v.amountXof));\n    if (m <= 0) continue;\n    reste -= m;", "    if (v.method === 'Avoir' || estVersementDeFraisDeCarte(v) || /^Gamme\\b/.test(v.note ?? '')) continue;\n    const m = Math.min(reste, f(v.amountXof));\n    if (m <= 0) continue;\n    reste -= m;"],
  ['la part de Gamme garde l identifiant du versement', ENC, "{ ...sansTrace, id: nouvelId(), amountXof: m, note: NOTE_DE_LA_GAMME }", "{ ...sansTrace, id: v.id, amountXof: m, note: NOTE_DE_LA_GAMME }"],
  ['Marquer payee ne verse plus le reste', ENC, '  const versements: InvoicePayment[] = reste > 0\n    ? [{', '  const versements: InvoicePayment[] = reste < 0\n    ? [{'],
  /* L'argent que la pièce ne porte pas encore */
  ['le carnet d avant la piece n y monte pas', ENC, "      out.push({ date: jour, amountXof: m, note: 'Reçu au Carnet avant le comptoir' });", ''],
  ['un versement qui nomme la piece remonte une seconde fois', ENC, '      if (v.invoiceId) continue;\n', ''],
  ['l acompte de la piece se lit comme un versement du carnet', ENC, '    if (k >= 0) pool.splice(k, 1);\n', ''],
  ['le carnet d avant le journal oublie', ENC, "    if (paye > surLaPiece) out.push({ date: jourDeLaVente, amountXof: paye - surLaPiece, note: 'Reçu au Carnet avant le comptoir' });\n", ''],
  ['la reprise demande plus que le rendez-vous ne doit', ENC, '  plafondXof === undefined ? f(resteDeLaPieceXof) : Math.min(f(resteDeLaPieceXof), f(plafondXof));', '  f(resteDeLaPieceXof);'],
  /* Le carnet du rendez-vous */
  ['le carnet de la reprise ne nomme pas la piece', ENC, "method: v.method, ...(v.cashbox ? { cashbox: v.cashbox } : {}), invoiceId: o.pieceId });", "method: v.method, ...(v.cashbox ? { cashbox: v.cashbox } : {}), invoiceId: '' });"],
  ['le carnet compte la Gamme comme le rituel', ENC, "    if (v.method === 'Acompte' || v.method === 'Avoir' || estVersementDeFraisDeCarte(v) || /^Gamme\\b/.test(v.note ?? '')) continue;\n    const m = Math.min(reste, f(v.amountXof));\n    if (m <= 0) continue;\n    lignes.push(", "    if (v.method === 'Acompte' || v.method === 'Avoir' || estVersementDeFraisDeCarte(v)) continue;\n    const m = Math.min(reste, f(v.amountXof));\n    if (m <= 0) continue;\n    lignes.push("],
  ['le carnet recoit l avoir sans le reste', ENC, '  const avoirSurRituel = Math.min(f(o.avoirXof), f(o.resteDuRituelXof));', '  const avoirSurRituel = f(o.avoirXof);'],
  /* Le carnet, le reçu */
  ['Inscrire au carnet oublie paidXof', VERSEMENT, '      paidXof: (appt.paidXof ?? 0) + somme,', '      paidXof: appt.paidXof ?? 0,'],
  ['Inscrire au carnet ne nomme plus la piece', VERSEMENT, '...(p.cashbox ? { cashbox: p.cashbox } : {}), invoiceId: piece.id,\n      }))],', '...(p.cashbox ? { cashbox: p.cashbox } : {}),\n      }))],'],
  ['le recu d une reprise sous la cle de la piece', MESSAGE, '  (o.reprise && o.versementId ? CLE_DU_VERSEMENT(o.pieceId, o.versementId) : CLE_DE_LA_PIECE(o.pieceId));', '  CLE_DE_LA_PIECE(o.pieceId);'],
  ['la cle du versement ne nomme pas la piece', MESSAGE, 'export const CLE_DU_VERSEMENT = (pieceId: string, versementId: string): string => `piece-${pieceId}-versement-${versementId}`;', 'export const CLE_DU_VERSEMENT = (pieceId: string, versementId: string): string => `versement-${versementId}`;'],
  /* L'adresse : ce que la vente ne sait pas encore faire */
  /* V7 (15 décembre 2026) : `laFenetreEncore` est partie avec la fenêtre ; ses deux fautes deviennent celles du rituel réglé que l'adresse ouvre. */
  ['un rituel regle se refuse encore a l adresse', ADRESSE, "        return { geste: 'vente-du-rdv', rdvId: r.id, clientId: r.clientId, pieceId: p.id, regle: true };", "        return { geste: 'refus', dit: 'Ce rituel est déjà réglé.', pieceId: p.id };"],
  ['la vente ecarte le rituel regle que l adresse ouvre', CAISSE, '      if (p && a.id === apptToSettle) return true;\n', ''],
  /* III. La vente */
  ['la vente ecarte encore le rituel qui a sa piece', CAISSE, '      return p ? Math.round(invoiceResteXof(p)) > 0 : !a.invoiceId;', '      return !p && !a.invoiceId;'],
  /* La branche du rituel figé ; celle du reste d'une facture (V4) écrit la même ligne, son commentaire la distingue. */
  ['la vente ajoute une piece jumelle', CAISSE, '      setInvoices((prev) => verseSurLaPiece(prev, inv));\n      /* Les références MTN réservées sont écrites : plus rien à libérer. */', '      setInvoices((prev) => [inv, ...prev]);\n      /* Les références MTN réservées sont écrites : plus rien à libérer. */'],
  ['la vente ne relit plus la piece avant d ecrire', CAISSE, '    return { rdvRelu, pieceRelue, aChange: !!rdvRelu && laPieceAChange(rituelFige?.piece, pieceRelue) };', '    return { rdvRelu, pieceRelue: rituelFige?.piece, aChange: false };'],
  ['la vente ecrit sur une piece qui a change', CAISSE, '    if (lue.aChange && !mndPay) { setAvisDeLaReprise(', '    if (false) { setAvisDeLaReprise('],
  ['la piece se relit apres la reference MTN seulement', CAISSE, '    let lue = relisLaPiece();\n    if (lue.aChange && !mndPay)', '    let lue = { ...relisLaPiece(), aChange: false };\n    if (lue.aChange && !mndPay)'],
  ['la reference reservee ne se rend pas quand la piece change', CAISSE, '        if (reservees.current.has(idDuReste)) { reservees.current.delete(idDuReste); void libereLaReference(idDuReste); }\n', ''],
  ['FedaPay demande pour une piece qui a change', CAISSE, '    if (lue.aChange) { setAvisDeLaReprise(ditLaPieceChangee(rituelFige?.piece, lue.pieceRelue)); return false; }', '    void lue;'],
  ['le bouton s ouvre apres le refus', CAISSE, ' || horsGamme.length > 0 || !!avisDeLaReprise || (resteApresParts > 0 && !traceDuMoyenOk)', ' || (resteApresParts > 0 && !traceDuMoyenOk)'],
  ['les prestations restent au ticket quand sa piece nait', CAISSE, '    if (aRetirer.size === 0) return;\n', '    if (aRetirer.size >= 0) return;\n'],
  ['une prestation s encaisse sur une piece reprise', CAISSE, '    if (!mndPay && (horsGamme.length > 0 || !!avisDeLaReprise)) return;', '    if (!mndPay && !!avisDeLaReprise) return;'],
  ['le catalogue ajoute une prestation sur une piece reprise', CAISSE, "    if (rituelFige && !key.startsWith('p:')) return;\n", ''],
  ['la Gamme compte les prestations', CAISSE, "  const gammeDuTicketXof = rituelFige ? Math.round(lines.filter((l) => l.kind === 'product').reduce((n, l) => n + l.netXof, 0)) : 0;", '  const gammeDuTicketXof = rituelFige ? ticket.netXof : 0;'],
  ['le paiement en partie tait le pourboire', CAISSE, "{pourboire > 0 && beneficiaires.length ? ` + pourboire ${fmtMoney(pourboire, currency)}` : ''} · il restera", ' · il restera'],
  ['le code tape passe a la vente suivante', CAISSE, "    setCodeTape('');\n    payTouche.current = false;\n    if (pay === MND) setPay('');", "    payTouche.current = false;\n    if (pay === MND) setPay('');"],
  ['le recu de la vente dit encore rattrapage', CAISSE, 'setRecuHint(raisonSansRecu({ jourDuPaiement: dateVente, jourDuRituel: rituelChoisi.date, aujourdhui: todayIso() }, fmtDateFr));', "setRecuHint('Reçu non envoyé : un rattrapage d’un jour passé ne prévient pas la cliente.');"],
  ['la vente perd la Gamme d avant', ENC, '        ...piece.lines.filter((l) => !estLigneDeFraisDeCarte(l) && gamme(l)),\n', '        ...piece.lines.filter((l) => !estLigneDeFraisDeCarte(l) && !!l.produitId),\n'],
  ['la Gamme d une reprise sort du stock sous la meme cle', CAISSE, '{ pieceId: inv.id, enPlus: !!pieceRelue }', '{ pieceId: inv.id }'],
  ['FedaPay nomme le ticket au lieu de la piece', CAISSE, 'pieceId={pieceReprise?.id ?? resteDePiece?.piece.id ?? ticketId}', 'pieceId={resteDePiece?.piece.id ?? ticketId}'],
  ['la reference MTN se reserve pour le ticket', CAISSE, 'pieceId: pieceReprise?.id ?? resteDePiece?.piece.id ?? ticketId, lue: issue.lue', 'pieceId: resteDePiece?.piece.id ?? ticketId, lue: issue.lue'],
  ['le recu d une reprise sous la cle de la piece (vente)', CAISSE, 'cleUnique: cleDuRecu({ pieceId: inv.id, reprise: !!pieceRelue, versementId: argentEntreR[0]?.id }),', 'cleUnique: CLE_DE_LA_PIECE(inv.id),'],
  ['le Moment se lit comme une remise', CAISSE, 'remiseDuRendezVousXof: rituelChoisi && !rituelFige ?', 'remiseDuRendezVousXof: rituelChoisi ?'],
  ['horsCarnet ne bloque plus', CAISSE, '    if (!mndPay && horsCarnet > 0) return;\n', ''],
  ['FedaPay demande malgre l argent hors du carnet', CAISSE, 'montantXof={horsCarnet > 0 ? 0 : resteApresParts}', 'montantXof={resteApresParts}'],
  ['le bouton s ouvre malgre l argent hors du carnet', CAISSE, ' || devisMissing.length > 0 || horsCarnet > 0 || !!moyenRefuseV5', ' || devisMissing.length > 0 || !!moyenRefuseV5'],
  ['un second pourboire sur un rituel', CAISSE, '  const pourboire = !pourboireOffert(genre) ? 0 : pourboireDeja ? merciDeLaCollecte : Math.max(0, Math.round(Number(pourboireStr) || 0));', '  const pourboire = !pourboireOffert(genre) ? 0 : Math.max(0, Math.round(Number(pourboireStr) || 0));'],
  ['l honneur parle a la reprise', CAISSE, "honoreALEncaissement(rituelChoisi.id, svcById, { muet: true, caisse: activeCashbox || undefined });", "honoreALEncaissement(rituelChoisi.id, svcById, { caisse: activeCashbox || undefined });"],
  ['l acompte verifie dans la vente ne s ecrit pas au rendez-vous', CAISSE, '          ...(acompteAVerifier && acompteVerifie ? { depositConfirmed: true, depositConfirmedAt: a.depositConfirmedAt ?? dateVente } : {}),\n', ''],
  ['la vente ouvre encore la fenetre pour la Gamme reglee par', CAISSE, 'data-caisse="gamme-reglee-par"', 'data-caisse="gamme-reglee-par" onClick={() => setFenetreEncore(a)}'],
  ['la reprise ne garde pas la Gamme d avant', CAISSE, '        estDeLaGamme, lignesEnPlus, fraisEnPlus: lignesDesFrais, versements: versementsDuPassage,', '        lignesEnPlus, fraisEnPlus: lignesDesFrais, versements: versementsDuPassage,'],
  ['la coquille de la vente nait payee', CAISSE, "        branchId: branch.id, serie: 'MND', status: 'envoyée',", "        branchId: branch.id, serie: 'MND', status: 'payée',"],
  ['la piece reprise change de date', CAISSE, '        date: rituelChoisi.date, lines: [],\n      }), id: ticketId,', '        date: dateVente, lines: [],\n      }), id: ticketId,'],
];

const md5 = (f) => createHash('md5').update(readFileSync(path.join(racine, f))).digest('hex');

const BANNIERE = `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = globalThis.window ?? { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, location: { href: '' } };
globalThis.CustomEvent = globalThis.CustomEvent ?? class { constructor(t, o) { this.type = t; Object.assign(this, o); } };
globalThis.document = globalThis.document ?? {
  body: { dataset: {}, appendChild() {} }, addEventListener() {}, removeEventListener() {}, visibilityState: 'visible',
  createElement: () => ({ setAttribute() {}, style: {}, classList: { add() {} }, remove() {} }), querySelectorAll: () => [],
};`;

/** Le banc, bâti avec ou sans une faute, joué dans un fils. */
async function banc(faute) {
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-la-piece-reprise-'));
  const sortie = path.join(dossier, 'harnais.mjs');
  try {
    try {
      await build({
        entryPoints: [path.join(racine, 'scripts/verifie-la-piece-reprise.harnais.ts')],
        bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'silent',
        loader: { '.css': 'empty' },
        plugins: faute ? [{
          name: 'la-faute-remise',
          setup(b) {
            b.onLoad({ filter: /\.(ts|tsx)$/ }, (args) => {
              const rel = path.relative(racine, args.path).split(path.sep).join('/');
              if (rel !== faute.fichier) return undefined;
              const contents = readFileSync(args.path, 'utf8').replace(/\r\n/g, '\n').split(faute.avant).join(faute.apres);
              return { contents, loader: rel.endsWith('.tsx') ? 'tsx' : 'ts', resolveDir: path.dirname(args.path) };
            });
          },
        }] : [],
        /* La vente (encaissement-pur) tire le magasin : un localStorage de banc, sans réseau. */
        define: {
          'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', BASE_URL: '/' }),
          __FAUTE__: JSON.stringify(faute ?? null),
        },
        banner: { js: BANNIERE },
      });
    } catch (e) {
      /* Une faute qui casse la compilation est une faute criée. */
      return { status: 2, sortie: `compilation : ${String(e?.message ?? e).slice(0, 300)}` };
    }
    const r = spawnSync(process.execPath, [sortie], { cwd: racine, encoding: 'utf8' });
    return { status: r.status, sortie: `${r.stdout ?? ''}${r.stderr ?? ''}` };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

if (!prouve) {
  const r = await banc(null);
  process.stdout.write(r.sortie);
  process.exitCode = r.status ?? 1;
} else {
  const propre = await banc(null);
  if (propre.status !== 0) {
    console.log('Le banc ne passe pas sur le code propre :');
    console.log(propre.sortie);
    process.exit(1);
  }
  const fichiers = [...new Set(PANNES.map((x) => x[1]))];
  const avant = new Map(fichiers.map((f) => [f, md5(f)]));
  let criees = 0;
  for (const [nom, fichier, a, b] of PANNES) {
    const texte = readFileSync(path.join(racine, fichier), 'utf8').replace(/\r\n/g, '\n');
    const fois = texte.split(a).length - 1;
    let verdict;
    if (fois !== 1) verdict = `ABSENTE  (${fois} occurrence(s) du texte dans ${fichier})`;
    else {
      const r = await banc({ fichier, avant: a, apres: b });
      verdict = r.status !== 0 ? 'CRIEE   ' : 'MUETTE  ';
    }
    if (verdict.startsWith('CRIEE')) criees++;
    console.log(`${verdict} ${nom}`);
  }
  const intacts = fichiers.every((f) => md5(f) === avant.get(f));
  console.log(`\n${criees}/${PANNES.length} fautes criees${intacts ? ', fichiers intacts' : ', FICHIERS ALTERES'}.`);
  process.exit(criees === PANNES.length && intacts ? 0 : 1);
}
