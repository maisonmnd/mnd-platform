import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

/* LE PAIEMENT, ÉPROUVÉ · 3 décembre 2026 (les Portes du paiement, P6, V1).
   La règle vit dans src/shared/le-paiement-pur.ts ; elle est pure. Le banc
   lit aussi la fenêtre « Encaisser le rituel » et la vente de la Caisse
   (texte).
   `--prouve` : chaque faute est remise une à une dans le vrai fichier (copie
   gardée, restauration dans un finally, empreintes comparées), et le banc
   doit crier à chacune. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

const PUR = 'src/shared/le-paiement-pur.ts';
const ACTIONS = 'src/apps/trone/routes/clients/actions.tsx';
const CHOIX = 'src/shared/choix-du-moyen-pur.ts';
const FEDA = 'src/apps/trone/routes/vente/MndPay.tsx';
const LIEN = 'src/apps/trone/routes/vente/LienMndPay.tsx';
const TRACE_PUR = 'src/shared/trace-du-moyen-pur.ts';
const TRACE_UI = 'src/apps/trone/routes/vente/TraceDuMoyen.tsx';
const ENC = 'src/apps/trone/routes/vente/encaissement-pur.ts';
const CAISSE = 'src/apps/trone/routes/vente/Caisse.tsx';
const BLOC = 'src/apps/trone/routes/vente/LePaiement.tsx';
const CSS_V = 'src/apps/trone/routes/vente/vente.css';
const RMTN = 'src/shared/reference-mtn.ts';
const PANNES = [
  /* I. Le déplacement */
  ['la caisse FedaPay d une part payee oubliee', PUR, "      methode: pt.mnd?.methode ?? 'FedaPay', caisse: pt.mnd ? CAISSE_MND_PAY : '',", "      methode: pt.mnd?.methode ?? 'FedaPay', caisse: '',"],
  ['la direction ne choisit plus la caisse', PUR, '  const choisie = peut && valide(pt.caisseChoisie) ? pt.caisseChoisie! : \'\';', "  const choisie = '';"],
  ['une caisse choisie hors de la liste acceptee', PUR, '  const choisie = peut && valide(pt.caisseChoisie) ? pt.caisseChoisie! : \'\';', "  const choisie = peut && pt.caisseChoisie ? pt.caisseChoisie : '';"],
  ['les annees passees jamais valides', PUR, "(nom === CAISSE_ANNEES_PASSEES && anneePassee)", '(false)'],
  ['la devise oubliee par la caisse', PUR, 'staffId: c.staffId, enDevise: c.fxOn,', 'staffId: c.staffId, enDevise: false,'],
  ['la date du rendez-vous oubliee', PUR, '    methode, dateDuRdv: c.dateDuRdv, aujourdhui: c.aujourdhui,', '    methode, dateDuRdv: c.aujourdhui, aujourdhui: c.aujourdhui,'],
  ['Payer par MTN dans MoMoPay', PUR, "      methode: 'MTN Collection', caisse: CAISSE_MTN_COLLECTION,", "      methode: 'MTN Collection', caisse: 'MTN MoMoPay',"],
  ['le QR KkiaPay change de caisse a la main', PUR, "      proposee: { caisse: CAISSE_KKIAPAY_EN_LIGNE, pourquoi: 'KkiaPay pose l’argent lui-même, à sa réponse.' }, peutChanger: false,", "      proposee: { caisse: CAISSE_KKIAPAY_EN_LIGNE, pourquoi: 'KkiaPay pose l’argent lui-même, à sa réponse.' }, peutChanger: true,"],
  ['le moyen de la carte au TPE ecrit Carte', PUR, "    case 'carteKkiapay': return MOYEN_CARTE_KKIAPAY;", "    case 'carteKkiapay': return 'Carte';"],
  ['Autres prend une devise d office', PUR, 'autres.find((m) => !deviseDuMoyen(m)) ?? autres[0];', 'autres[0];'],
  ['la fenetre revient avec sa propre caisse (V7)', ACTIONS, 'export function emettreLaPieceDuRituelRegle(', 'const caisseDeLaPart = laCaisseDeLaPart;\nexport function emettreLaPieceDuRituelRegle('],
  /* II. La règle neuve */
  ['la tuile Avoir sans avoir', PUR, '(t.id !== \'avoir\' || Math.round(Number(o.avoirXof) || 0) > 0)', 'true'],
  ['Mobile money en devise', PUR, "(t.id !== 'mobile' || !o.enDevise)", 'true'],
  ['Lien WhatsApp offert sous Autres', PUR, "    if (!p || /lien ?whatsapp/.test(p) || /moov|celti/.test(p)) continue;", '    if (!p || /moov|celti/.test(p)) continue;'],
  ['la Reprise offerte a toute l equipe', PUR, '  if (o.estDirection) out.push({ methode: MOYEN_REPRISE,', '  if (true) out.push({ methode: MOYEN_REPRISE,'],
  ['FedaPay sous Autres sans sa decision D3', PUR, "panneau: 'fedapay', enAttente: EN_ATTENTE_D3 }", "panneau: 'fedapay' }"],
  ['la carte au TPE relue en Mobile money', PUR, "  if (platDe(m) === platDe(MOYEN_CARTE_KKIAPAY)) return 'carte';\n", ''],
  ['le bouton KkiaPay compte ses frais', PUR, '({ fraisXof, qui: fraisXof > 0 ? \'kkiapay\' : \'aucun\', boutonXof: montant,', '({ fraisXof, qui: fraisXof > 0 ? \'kkiapay\' : \'aucun\', boutonXof: montant + fraisXof,'],
  ['les frais offerts ignores', PUR, '    if (o.offerts) return { fraisXof, qui: \'offerts\'', '    if (false) return { fraisXof, qui: \'offerts\''],
  ['les frais MTN sans le pourboire', PUR, '      const f = fraisAjoutesMtn(montant + tip, pct);', '      const f = fraisAjoutesMtn(montant, pct);'],
  ['le terminal au taux d avant', PUR, "      const pct = tauxDe(frais, 'carteTerminalPct');", '      const pct = 2.3;'],
  ['toute l equipe offre les frais', PUR, "  return estDirection && (moyen === 'terminal'", "  return (moyen === 'terminal'"],
  ['KkiaPay deja recu retire', PUR, "  if (voie === 'mobile') out.push({ option: 'kkiapayRecu' });\n", ''],
  ['le compte perso tombe dans MoMoPay', PUR, "    case 'momopay': return de(o.compte === 'perso' ? 'momoPrive' : 'momo');", "    case 'momopay': return de('momo');"],
  ['la vente propose Elle l a deja envoye', CHOIX, "(bloc ? l.rail !== 'momopay' :", '(bloc ? true :'],
  /* Contre-relecture du 3 décembre 2026 : la fenêtre garde sa règle, la vente lit celle du bloc. */
  ['la vente lit la regle de la fenetre', CAISSE, 'railsDuServeur, bloc: true,', 'railsDuServeur,'],
  ['la vente nomme MoMoPay comme la fenetre', CAISSE, 'ficheDuRail(option as Rail, { bloc: true })', 'ficheDuRail(option as Rail)'],
  ['la fenetre prend la regle du bloc', CHOIX, '  const bloc = c.bloc === true;', '  const bloc = true;'],
  ['la vente porte ce que le serveur pose', CHOIX, '    .filter((rail) => !(sansServeur && RAILS_DU_SERVEUR.includes(rail)))', '    .filter(() => true)'],
  ['FedaPay revient sous Mobile money dans la vente (V7)', CHOIX, "  return ['mtn', 'momopay', 'kkiapay'];", "  return ['mtn', 'momopay', 'kkiapay', 'fedapay', 'tapgo'];"],
  ['MTN pas grise pour un numero Moov', CHOIX, '    if (c.bloc && m && !estUnNumeroMtn(m)) return PAS_CHEZ_MTN;\n', ''],
  ['MTN grise compte pour une panne', CHOIX, '[...new Set(ordre.filter((l) => !l.grise).map(', '[...new Set(ordre.filter(() => true).map('],
  ['FedaPay offre les frais a toute l equipe', FEDA, "const peutOffrir = useSaitLesFraisOfferts(true) && peutOffrirLesFrais(estDirection, 'fedapay');", 'const peutOffrir = useSaitLesFraisOfferts(true);'],
  ['le lien FedaPay offre les frais a toute l equipe', LIEN, "&& peutOffrirLesFrais(estDirection, 'fedapay');", ';'],
  ['la vente offre les frais du terminal a toute l equipe', CAISSE, "const peutOffrirIci = optionDuPay === 'terminal' && !fxOnEff && peutOffrirLesFrais(estDirection, 'terminal');", "const peutOffrirIci = optionDuPay === 'terminal' && !fxOnEff;"],
  /* III. Elle l'a déjà envoyé */
  ['la famille momo redemande une trace avant d encaisser (27 dec. 2026 : rien n est exige)', TRACE_PUR, "  if (famille === 'momo') return true;\n", "  if (famille === 'momo') return !!t?.momo?.ref;\n"],
  ['traceAEcrire efface la trace momo', TRACE_PUR, '  if (t.momo) o.momo = t.momo;\n', ''],
  ['hors ligne, une reference se croit prouvee', PUR, '  if (ref && !marque && !o.horsLigne) return', '  if (ref && !marque) return'],
  ['plus de pre-controle avant de reserver', PUR, '    const prise = referenceDejaPrise(b.ref, o.pieces, { sauf: o.sauf, branchId: o.branchId });', '    const prise = null as DejaPrise | null;'],
  ['le refus du serveur ne nomme plus la piece', PUR, "  if (v.raison === 'prise' || v.raison === 'collecte') {", '  if (false) {'],
  ['une autre part du paiement anonyme', PUR, "  if (p.pieceId === ticketId) return 'une autre part de ce paiement';\n", ''],
  ['les parts du paiement oubliees au pre-controle', PUR, 'trace: p.trace?.momo ? { momo: { ref: p.trace.momo.ref } } : null', 'trace: null'],
  ['le reste prend un identifiant neuf a l ecriture', ENC, '      id: v.idDuComptant || v.nouvelId(),', '      id: v.nouvelId(),'],
  ['la Caisse tire la famille momo du texte', CAISSE, 'const famPay = familleDeLaVente(pay, optionDuPay, methods);', 'const famPay = familleDeLaVente(pay, null, methods);'],
  /* Contre-relecture du 3 décembre 2026 : une liste sans MTN. */
  ['la famille momo suit SA liste, pas l option', PUR, "  const geste = option === 'momopay' && estUnCompteMtnDeLaMaison(methode);", '  const geste = false;'],
  ['Payer par MTN demande une reference', PUR, "  const geste = option === 'momopay' && estUnCompteMtnDeLaMaison(methode);", "  const geste = option === 'momopay' || methode === 'MTN Collection';"],
  ['le compte perso n allume plus Elle l a deja envoye', PUR, "    case 'momo': case 'momoPrive': return 'momopay';", "    case 'momo': return 'momopay';"],
  ['la capture MTN suit SA liste', CAISSE, "const m = l.moyen === 'mtn' ? moyenDeLOption('momopay', { methods, compte: 'maison' }).methode : methodeDuMoyenLu(l.moyen, methods);", 'const m = methodeDuMoyenLu(l.moyen, methods);'],
  ['la Caisse oublie les autres parts', CAISSE, 'pieces: [pieceDuPaiement, ...invoices],', 'pieces: [...invoices],'],
  ['une part tire un identifiant a chaque tentative', CAISSE, 'const idPart = idDeLaPart.current || (idDeLaPart.current = `ip-${uid()}`);', 'const idPart = `ip-${uid()}`;'],
  ['la vente abandonnee garde ses references', CAISSE, '    for (const id of reservees.current) void libereLaReference(id);\n', ''],
  /* Recalee le 27 decembre 2026 : le texte « LE POURBOIRE » avait quitte la vente ; l ancre est la piece posee. */
  ['les references ecrites se liberent encore', CAISSE, '    setInvoices((prev) => verseSurLaPiece<Invoice>(prev, inv));\n    /* Les références MTN réservées sont écrites : plus rien à libérer. */\n    reservees.current.clear();\n', '    setInvoices((prev) => verseSurLaPiece<Invoice>(prev, inv));\n    /* Les références MTN réservées sont écrites : plus rien à libérer. */\n'],
  ['le champ oublie les autres parts', TRACE_UI, 'referenceDejaPrise(ref, [...(autres ? [autres] : []), ...pieces])', 'referenceDejaPrise(ref, pieces)'],
  ['le refus KkiaPay ne nomme plus la piece', TRACE_UI, 'règle déjà ${ou} :', 'règle déjà une autre pièce :'],
  /* IV. Le bloc dans la vente */
  ['la date de la vente a toute l equipe', CAISSE, "peutChanger: estDirection && !verrou && genre !== 'carte', onChange: (iso) => setDateVente(iso || todayIso()),", 'peutChanger: true, onChange: (iso) => setDateVente(iso || todayIso()),'],
  ['la capture date la vente pour toute l equipe', CAISSE, '    if (estDirection) setDateVente(l.jour);\n', '    setDateVente(l.jour);\n'],
  ['la caisse se change par toute l equipe', CAISSE, '...(hasCashbox && peutChangerPos ? {', '...(hasCashbox ? {'],
  ['un MTN habituel choisi d office', CAISSE, "    if (!habituel || tuileHabituelle === 'mobile') { setPay('');", "    if (!habituel) { setPay('');"],
  ['KkiaPay deja recu sans sa trace', PUR, "  if (methode === methodeDeLaTuile('kkiapay', methods)) return 'kkiapay';\n", ''],
  /* V2 (9 décembre 2026) : les moyens du serveur entrent pour un rendez-vous sans pièce ; jamais sans rendez-vous. */
  ['la vente porte Payer par MTN sans rendez-vous', CAISSE, 'const railsDuServeur = !!rituelChoisi && !rituelFige;', 'const railsDuServeur = true;'],
  ['le bouton sans les frais du terminal', CAISSE, ': fmtMoney(boutonXof, currency)}', ': fmtMoney(resteApresParts, currency)}'],
  ['l equipe offre les frais du terminal', CAISSE, "&& peutOffrirLesFrais(estDirection, 'terminal');", '&& true;'],
  ['le paiement passe avant la Gamme', CAISSE, '<TempsDeLaCaisse titre="La Gamme"', '<TempsDeLaCaisse titre="La Gamme bis"'],
  ['les tuiles en deux colonnes', CSS_V, '.trv-paiement__tuiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));', '.trv-paiement__tuiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));'],
  ['la date se change dans le bloc pour tous', BLOC, '{p.date.peutChanger ? (', '{true ? ('],
  /* IV bis. L'avoir après une part (contre-relecture du 3 décembre 2026) */
  ['l avoir deborde sur les parts deja posees', PUR, '  const maxXof = Math.min(solde, Math.max(0, aPayer - parts));', '  const maxXof = Math.min(solde, aPayer);'],
  ['l avoir tape au-dela du reste', PUR, '  const prisXof = Math.min(maxXof, positif(Number(o.saisieStr)));', '  const prisXof = Math.min(solde, positif(Number(o.saisieStr)));'],
  ['la Caisse plafonne l avoir sans voir les parts', CAISSE, 'lAvoirDeLaVente({ soldeXof: posAvoirBal, aPayerXof, partsXof, saisieStr: avoirStr });', 'lAvoirDeLaVente({ soldeXof: posAvoirBal, aPayerXof, partsXof: 0, saisieStr: avoirStr });'],
  ['la vente encaisse des parts qui debordent', CAISSE, '    if (!mndPay && partsDebordent) return;\n', ''],
  ['la piece dit un moyen qui n a rien recu', CAISSE, ': partsReglentTout ? parts[0].methode : pay;', ': pay;'],
  ['le bouton s ouvre sur des parts qui debordent', CAISSE, '|| ticketVide || partsDebordent || occupe || devisMissing.length > 0', '|| ticketVide || occupe || devisMissing.length > 0'],
  /* VI. La vente qui attend le serveur (contre-relecture du 3 décembre 2026) */
  ['la reservation attend sans fin', RMTN, '  }), delaiMs, { ok: false, raison: \'serveur\', erreur: \'le serveur n’a pas répondu à temps\', delai: true });', '  }), 3_600_000, { ok: false, raison: \'serveur\', erreur: \'le serveur n’a pas répondu à temps\', delai: true });'],
  ['le delai de la reservation au-dela de cinq secondes', RMTN, 'export const DELAI_DE_LA_RESERVATION_MS = 5000;', 'export const DELAI_DE_LA_RESERVATION_MS = 60000;'],
  ['auPlus laisse passer la reponse tardive', RMTN, '    const t = setTimeout(() => resolve(sinon), ms);', '    const t = setTimeout(() => undefined, ms);'],
  ['une reservation sans reponse ne se rend jamais', RMTN, "export const peutEtreReservee = (v: IssueDeLaReservation): boolean => v.ok || (v.raison === 'serveur' && 'delai' in v && v.delai === true);", 'export const peutEtreReservee = (v: IssueDeLaReservation): boolean => v.ok;'],
  ['une reponse tardive pose sa part dans la vente suivante', CAISSE, '      if (generation.current !== gen) {\n        if (peutEtreReservee(v)) void libereLaReference(versementId);\n        return null;\n      }\n', ''],
  ['la reponse tardive garde sa reservation', CAISSE, '        if (peutEtreReservee(v)) void libereLaReference(versementId);\n', ''],
  ['une reservation sans reponse oubliee a l abandon', CAISSE, '      if (peutEtreReservee(v)) reservees.current.add(versementId);', '      if (v.ok) reservees.current.add(versementId);'],
  ['la part se pose dans une autre vente', CAISSE, '      if (!m || generation.current !== gen) return;\n      trace = { momo: m };', '      if (!m) return;\n      trace = { momo: m };'],
  ['checkout ecrit la vente quittee pendant la garde', CAISSE, '      if (generation.current !== gen) return;\n      if (verdict && laVenteEstFermee', '      if (verdict && laVenteEstFermee'],
  ['checkout ecrit la vente quittee pendant la reservation', CAISSE, '      if (!m || generation.current !== gen) return;\n      traceDuReste = { momo: m };', '      if (!m) return;\n      traceDuReste = { momo: m };'],
  ['le ticket suivant garde la generation', CAISSE, '    generation.current += 1;\n    setReussite(null);', '    setReussite(null);'],
  /* V2 (9 décembre 2026) : une demande MTN ou KkiaPay en vol retient aussi ces deux gestes. */
  ['Retour pendant la verification', CAISSE, 'disabled={occupe || demandeEnVol} onClick={() => { quitteLaVente(); rentre(); }}', 'disabled={demandeEnVol} onClick={() => { quitteLaVente(); rentre(); }}'],
  ['Revenir a la caisse pendant la verification', CAISSE, 'disabled={occupe || demandeEnVol} onClick={() => { quitteLaVente(); setRetour(null); }}', 'disabled={demandeEnVol} onClick={() => { quitteLaVente(); setRetour(null); }}'],
  ['Encaisser pendant l ajout d une part', CAISSE, '    if (!mndPay && prouveEnCours) return;\n', ''],
  ['une part pendant l encaissement', CAISSE, '    if (!partPossible || occupe || submitting.current) return;', '    if (!partPossible || prouveEnCours) return;'],
  ['la barre du pouce pendant la verification', CAISSE, '|| (pay !== MND && !optionServeur && partsDebordent) || occupe ||', '|| (pay !== MND && !optionServeur && partsDebordent) ||'],
  ['les tuiles se touchent pendant la verification', BLOC, 'disabled={p.occupe} onClick={() => p.onTuile(t.id)}', 'onClick={() => p.onTuile(t.id)}'],
  ['Ajouter pendant l encaissement', BLOC, 'disabled={!p.plusieursFois.peut || p.plusieursFois.enCours || p.occupe}', 'disabled={!p.plusieursFois.peut || p.plusieursFois.enCours}'],
  ['la page quittee garde ses references', CAISSE, '      generation.current += 1;\n      rendsLesReferences(false);\n', '      generation.current += 1;\n'],
  ['une reponse arrive apres la page quittee', CAISSE, '      generation.current += 1;\n      rendsLesReferences(false);\n', '      rendsLesReferences(false);\n'],
  ['l onglet ferme garde ses references', CAISSE, "    window.addEventListener('pagehide', quandLaPageSeFerme);\n", ''],
  /* V. Les corrections de checkout */
  ['la piece d un rituel datee du jour de la vente', CAISSE, '      date: rituelChoisi?.date ?? dateVente,\n', '      date: dateVente,\n'],
  ['la caisse ignore le jour du rituel', CAISSE, 'methode: pay, dateDuRdv: apptToSettle ? carnet.find((a) => a.id === apptToSettle)?.date : pieceDuReste?.date, aujourdhui: dateVente,', 'methode: pay, aujourdhui: dateVente,'],
  ['les frais du terminal ne s ecrivent pas', CAISSE, 'const totalFrais = parts.reduce((n, x) => n + (x.fraisCarteXof ?? 0), 0) + fraisDuReste;', 'const totalFrais = 0;'],
  ['le statut sur le net sans les frais', CAISSE, 'const pieceReglee = recuXof + 1 >= invoiceTotal(piece);', 'const pieceReglee = recuXof + 1 >= ticket.netXof;'],
  ['le carnet compte les frais de carte', CAISSE, "|| v.method === 'Avoir' || estVersementDeFraisDeCarte(v)) continue;", "|| v.method === 'Avoir') continue;"],
  ['le recu dit le net sans les frais', CAISSE, '\n        total: fmtMoney(invoiceTotal(inv), currency),', '\n        total: fmtMoney(netXof, currency),'],
  ['le recu d une piece reprise dit le net sans les frais', CAISSE, '\n          total: fmtMoney(invoiceTotal(inv), currency),', '\n          total: fmtMoney(invoiceTotal(inv) - totalFrais, currency),'],
  ['la remise en % mord sur les frais', CAISSE, 'globalDiscountPct: remisePctEnFrancs > 0 ? 0 : ticket.remisePct,', 'globalDiscountPct: ticket.remisePct,'],
  /* VII. Les quatre mineurs de la relecture (3 décembre 2026) */
  ['la tuile Especes reste allumee apres sa part (mineur 6)', CAISSE, "    setTuileVue(null);\n  };\n  const ajouteLaPart = async", "  };\n  const ajouteLaPart = async"],
  ['la ligne des frais prend le taux du reste (mineur 7)', CAISSE, "`il-frais-${uid()}`, tauxDe(settings.frais, 'carteTerminalPct'))", "`il-frais-${uid()}`, fraisDuPaiement?.tauxPct ?? tauxDe(settings.frais, 'carteTerminalPct'))"],
  ['FedaPay apres Tap & Go laisse le panneau sur Tap & Go (mineur 9)', CAISSE, "moyenDeDepart={tapGoChoisi ? 'tapgo' : 'mtn'}", "{...(tapGoChoisi ? { moyenDeDepart: 'tapgo' as const } : {})}"],
  ['les parts ne disent plus leurs paiements KkiaPay (mineur 8)', PUR, '    if (r) out.add(r);', '    if (r && !r) out.add(r);'],
  ['la vente ne passe plus les parts au pre-controle KkiaPay (mineur 8)', CAISSE, '                      dejaDansLePaiement={refsKkiapayDuPaiement} pourUnCredit={!!genreV5}\n', '                      pourUnCredit={!!genreV5}\n'],
  ['le pre-controle KkiaPay oublie les parts (mineur 8)', TRACE_UI, 'refsDejaPrises(pieces, [...(dejaDansLePaiement ?? []), ...reservees, ...prisParUnCredit.keys()])', 'refsDejaPrises(pieces, [...reservees, ...prisParUnCredit.keys()])'],
  /* Vague C (17 décembre 2026) : la référence d'un crédit se rend à l'abandon ; le refus KkiaPay nomme un crédit.
     Contre-relecture (18 décembre) : une écriture en vol garde la sienne (M1), la page qui se ferme part en keepalive (M2). */
  ['[C] la page quittee garde les references d un credit', CAISSE, '      for (const [id, f] of reserveesDuCredit.current) {\n        if (enVol.current.has(id)) continue;\n        if (enFermant) libereLaReferenceDuCreditEnFermant(f, id); else void libereLaReferenceDuCredit(f, id);\n      }\n', ''],
  ['[C] le retour garde les references d un credit', CAISSE, "crédit n'est pas écrit ; une écriture en vol garde la sienne (M1). */\n    for (const [id, f] of reserveesDuCredit.current) if (!enVol.current.has(id)) void libereLaReferenceDuCredit(f, id);\n", "crédit n'est pas écrit ; une écriture en vol garde la sienne (M1). */\n"],
  ['[C] le refus KkiaPay ne nomme plus un credit', TRACE_UI, "reservees.has(n) ? 'une échéance, une carte cadeau ou un avoir versé' : ", ''],
];

const md5 = (f) => createHash('md5').update(readFileSync(path.join(racine, f))).digest('hex');

if (prouve) {
  const propre = spawnSync(process.execPath, [import.meta.filename], { encoding: 'utf8' });
  if (propre.status !== 0) { console.log('Le banc ne passe pas sur le code propre :'); console.log(propre.stdout, propre.stderr); process.exit(1); }
  const fichiers = [...new Set(PANNES.map((x) => x[1]))];
  const gardes = new Map(fichiers.map((f) => [f, readFileSync(path.join(racine, f))]));
  const avant = new Map(fichiers.map((f) => [f, md5(f)]));
  let muettes = 0;
  let absentes = 0;
  try {
    for (const [nom, f, a, b] of PANNES) {
      const brut = gardes.get(f).toString('utf8');
      const crlf = brut.includes('\r\n');
      const texte = brut.replace(/\r\n/g, '\n');
      if (!texte.includes(a)) { console.log(`ABSENTE  ${nom} (le texte a remettre n est plus dans ${f})`); absentes++; continue; }
      const neuf = texte.replace(a, b);
      writeFileSync(path.join(racine, f), crlf ? neuf.replace(/\n/g, '\r\n') : neuf);
      const r = spawnSync(process.execPath, [import.meta.filename], { encoding: 'utf8' });
      writeFileSync(path.join(racine, f), gardes.get(f));
      if (r.status === 0) { console.log(`MUETTE   ${nom}`); muettes++; } else console.log(`CRIEE    ${nom}`);
    }
  } finally {
    for (const [f, b] of gardes) writeFileSync(path.join(racine, f), b);
  }
  const intacts = fichiers.every((f) => md5(f) === avant.get(f));
  console.log(`\n${PANNES.length - muettes - absentes}/${PANNES.length} fautes criees${intacts ? ', fichiers rendus intacts' : ', FICHIERS ALTERES'}.`);
  process.exit(muettes || absentes || !intacts ? 1 : 0);
}

const dossier = path.join(racine, 'node_modules/.cache', `verifie-le-paiement-${process.pid}`);
const sortie = path.join(dossier, 'harnais.mjs');
mkdirSync(dossier, { recursive: true });
try {
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-le-paiement.harnais.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: sortie,
    logLevel: 'error',
    loader: { '.css': 'empty' },
    /* La vente (encaissement-pur) tire le magasin : un localStorage de banc, sans réseau. */
    define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', BASE_URL: '/' }) },
    banner: {
      js: `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = globalThis.window ?? { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, location: { href: '' } };
globalThis.CustomEvent = globalThis.CustomEvent ?? class { constructor(t, o) { this.type = t; Object.assign(this, o); } };
globalThis.document = globalThis.document ?? {
  body: { dataset: {}, appendChild() {} }, addEventListener() {}, removeEventListener() {}, visibilityState: 'visible',
  createElement: () => ({ setAttribute() {}, style: {}, classList: { add() {} }, remove() {} }), querySelectorAll: () => [],
};`,
    },
  });
  process.chdir(racine);
  await import(pathToFileURL(sortie).href);
} finally {
  rmSync(dossier, { recursive: true, force: true });
}
/* Le verdict du harnais, relu ici : PGlite remet `process.exitCode` à zéro en s'arrêtant. */
process.exit(globalThis.__echecsDuPaiement ? 1 : 0);
