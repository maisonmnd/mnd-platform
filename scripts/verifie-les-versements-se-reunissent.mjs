import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/* LES VERSEMENTS SE RÉUNISSENT AU LIEU DE SE REMPLACER, ÉPROUVÉ — les Portes
   du paiement, P5 (lot L15), 2 décembre 2026, validé par Yéman sur la page
   https://claude.ai/artifact/5Pxy947fL9UqqgmFdM8pDn.

   Ce banc vérifie :
   · LA RÈGLE (`shared/fusion-des-champs`) : les versements d'une facture
     (`payments`, `reglementsEnLigne`) se réunissent identifiant par
     identifiant ; les autres champs et les autres tables gardent la règle du
     champ ; l'arbitre de la file ;
   · LES QUATRE SITES, SUR LA VRAIE SYNCHRONISATION (`bindCollection`, faux
     serveur) : l'envoi, ce que l'écran absorbe après l'envoi, le direct,
     l'arbitre de la file hors ligne ; un retrait, une dispute ; une dispute
     perdue puis « Reprendre ma version » (au direct et par l'arbitre) : le
     conflit garde le tableau réuni, rien de ce que le serveur a posé ne
     sort ; les rendez-vous et les lignes gardent leur règle ;
   · LA GARDE DE LA VENTE (`deja-reglee-pur`) et sa relecture au serveur
     (`deja-reglee`, lecture seule, cinq secondes au plus) ;
   · LA VOIE NOMMÉE : `retire-le-versement` côté Trône, et la RPC
     `retire_le_versement` (0282) JOUÉE dans PGlite avec son essai à blanc
     (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite> ;
     sans lui, cette partie SAUTE, dite) ;
   · LES BRANCHEMENTS : la Caisse (veille, relecture avant d'écrire, bouton
     fermé, bandeau, l'avis hors ligne ; le panneau MND PAY fermé par la
     vente, et la relecture avant d'y créer une demande), l'heure de chaque
     versement du comptoir, « Supprimer un encaissement » pour un versement
     payé en ligne.
   `--prouve` plante des pannes À LA CONSTRUCTION (rien n'est écrit dans le
   dépôt) et exige que chacune fasse crier le banc ; chaque panne d'un site de
   la synchronisation doit être vue par la séance de CE site.
   Lance : node scripts/verifie-les-versements-se-reunissent.mjs [--prouve] */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const sansCommentaires = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
const lis = (rel, panne) => {
  const t = readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
  return panne && panne.fichier === rel ? t.split(panne.cherche).join(panne.remplace) : t;
};

const FUSION = 'src/shared/fusion-des-champs.ts';
const SYNC = 'src/shared/sync.ts';
const FILE = 'src/shared/file-d-attente.ts';
const GARDE = 'src/shared/deja-reglee-pur.ts';
const RELIT = 'src/shared/deja-reglee.ts';
const VOIE = 'src/shared/retire-le-versement.ts';
const MIG = 'supabase/migrations/0282_retire_le_versement.sql';
const ESSAI = 'supabase/essai_0282_a_blanc.sql';
const CAISSE = 'src/apps/trone/routes/vente/Caisse.tsx';
const FENETRE = 'src/apps/trone/routes/clients/actions.tsx';
const VERSEMENT = 'src/shared/caisse-du-versement.ts';
const TICKET = 'src/apps/trone/routes/vente/encaissement-pur.ts';
const ENC = 'src/apps/trone/routes/finances/Encaissements.tsx';
const AGENDA = 'src/shared/agenda.ts';
const MNDPAY = 'src/apps/trone/routes/vente/MndPay.tsx';

/* Ce que le harnais lit en texte (une panne y est posée en mémoire). */
const TEXTES = [SYNC, FILE, FUSION, RELIT, MIG, ESSAI, 'supabase/migrations/0266_une_seule_porte.sql', 'supabase/migrations/0295_la_garde_des_versements.sql'];

/* ── LES BRANCHEMENTS ─────────────────────────────────────────────────── */
const checkoutDe = (c) => { const i = c.indexOf('const checkout = async'); return i < 0 ? '' : c.slice(i, c.indexOf('const today = todayIso();', i)); };
const BRANCHEMENTS = [
  ['W1 la Caisse tient la garde : la règle pure, et la relecture au serveur', (l) => {
    const c = sansCommentaires(l(CAISSE));
    return /import \{ ceQueVoitLaGarde, ditLaVente, ditLeDoubleReglement, jugeLaVente, laVenteEstFermee, lesVersementsVus, LIBRE, type VerdictDeLaVente \} from '..\/..\/..\/..\/shared\/deja-reglee-pur';/.test(c)
      /* `relisLaPieceSeule` (Portes, V4, 10 décembre 2026) : la pièce d'une facture sans rendez-vous, relue seule.
         `relisLeContrat` (V5, contre-relecture du 15 décembre 2026, constat 6) : le contrat d'une formule, relu. */
      && /import \{ relisLaPieceSeule, relisLaVente, relisLeContrat \} from '..\/..\/..\/..\/shared\/deja-reglee';/.test(c);
  }],
  ['W2 à l ouverture de la vente d un rendez-vous, elle retient les versements vus', (l) => {
    const c = sansCommentaires(l(CAISSE));
    return /const vu = a \? ceQueVoitLaGarde\(a, invoices, ticketId\) : null;\n\s*setVeille\(a && vu \? \{ rdvId: a\.id, connus: new Set\(lesVersementsVus\(vu\.rdv, vu\.pieces\)\), resteAvantXof: resteDuRdvVu\(a, invoices\) \} : null\);\n[\s\S]{0,120}\}, \[apptToSettle\]\);/.test(c);
  }],
  ['W3 pendant la vente, un versement nouveau ferme la vente (le direct suffit)', (l) => {
    const c = sansCommentaires(l(CAISSE));
    return /const vuDeLaVente = veille && rituelChoisi && veille\.rdvId === rituelChoisi\.id && !submitting\.current\n\s*\? ceQueVoitLaGarde\(rituelChoisi, invoices, ticketId\) : null;/.test(c)
      && /\? jugeLaVente\(\{ connus: veille\.connus, resteAvantXof: veille\.resteAvantXof, rdv: vuDeLaVente\.rdv, pieces: vuDeLaVente\.pieces, resteXof: resteDuRdvVu\(rituelChoisi, invoices\), lu: true \}\)/.test(c)
      /* Le reste d'une facture sans rendez-vous (Portes, V4, 10 décembre 2026) a sa propre veille, sur sa pièce. */
      && /const verdictDeLaVente = verdictRelu \?\? \(rituelChoisi \? verdictVu : verdictDuReste\);\n\s*const venteFermee = laVenteEstFermee\(verdictDeLaVente\);/.test(c)
      && /\? jugeLaVente\(\{ connus: veilleDeLaPiece\.connus, resteAvantXof: veilleDeLaPiece\.resteAvantXof, rdv: null, pieces: \[resteDePiece\.piece\], resteXof: invoiceResteXof\(resteDePiece\.piece\), lu: true \}\)/.test(c);
  }],
  ['W4 juste avant d écrire : la relecture, et un refus n écrit rien', (l) => {
    const c = sansCommentaires(l(CAISSE));
    const k = checkoutDe(c);
    const iGarde = k.indexOf('if (venteFermee) return;');
    const iRelit = k.indexOf('const verdict = await relisEtJugeLaVente();');
    const iFerme = k.indexOf('if (verdict && laVenteEstFermee(verdict)) { setVerdictRelu(verdict); return; }');
    const iCaisse = k.indexOf('poseLaCaisse(prev, caisseANaitre)');
    /* La pièce neuve s'écrit par remplacement d'identifiant (Portes, V2, 9 décembre 2026 : jamais une jumelle de la pièce émise pour le serveur). */
    const iPiece = k.indexOf('setInvoices((prev) => verseSurLaPiece<Invoice>(prev, inv));');
    const iRdv = k.indexOf('appointmentsStore.set(', iPiece);
    /* LA PIÈCE REPRISE (Portes, V3, 3 décembre 2026) : la même garde avant
       elle ; la pièce relue, remplacée par son identifiant, puis le rendez-vous. */
    const iReprise = k.indexOf('if (rituelFige && rituelChoisi) {');
    /* Relue par `relisLaPiece` AVANT la caisse à naître (relecture du contradicteur, 3 décembre 2026). */
    const iLue = k.indexOf('let lue = relisLaPiece();');
    const iRelue = k.indexOf('const pieceRelue = lue.pieceRelue;', iReprise);
    const iVerse = k.indexOf('setInvoices((prev) => verseSurLaPiece(prev, inv));', iReprise);
    const iRdvReprise = k.indexOf('appointmentsStore.set(', iVerse);
    /* LE RESTE D'UNE FACTURE (Portes, V4, 10 décembre 2026) : la même garde, la
       pièce relue, remplacée par son identifiant, avant la branche du rituel. */
    const iReste = k.indexOf('if (resteDePiece && !rituelChoisi) {');
    const iVerseReste = k.indexOf('setInvoices((prev) => verseSurLaPiece(prev, inv));', iReste);
    /* La relecture elle-même : le serveur, puis la vente jugée sans sa pièce.
       Depuis les Portes V2 (10 décembre 2026), `relisLaVenteEtSesPieces` rend
       aussi les pièces du serveur (la vente y cherche une jumelle) ;
       `relisEtJugeLaVente` n'en garde que le verdict. */
    const r = c.slice(c.indexOf('const relisLaVenteEtSesPieces = async'), c.indexOf('const gardeAvantMndPay = async'));
    return iGarde > 0 && iGarde < iRelit && iRelit < iFerme && iFerme < iCaisse && iCaisse < iPiece && iPiece < iRdv
      && iRelit < iLue && iLue < iCaisse
      && iCaisse < iReprise && iReprise < iRelue && iRelue < iVerse && iVerse < iRdvReprise && iRdvReprise < iPiece
      && iCaisse < iReste && iReste < iVerseReste && iVerseReste < iReprise
      && /if \(!mndPay && veilleArmee\) \{/.test(k)
      && /const veilleArmee = \(!!apptToSettle && veille\?\.rdvId === apptToSettle\)\n\s*\|\| \(!apptToSettle && !!resteDePiece && veilleDeLaPiece\?\.pieceId === resteDePiece\.piece\.id\);/.test(k)
      && /const relue = await relisLaPieceSeule<Invoice>\(resteDePiece\.piece\.id\);/.test(r)
      && /if \(!apptToSettle \|\| !veille \|\| veille\.rdvId !== apptToSettle\) return \{ verdict: null, pieces: \[\], lu: false \};\n\s*const relue = await relisLaVente<Appointment, Invoice>\(apptToSettle\);\n\s*const vu = relue\.lu && relue\.rdv \? ceQueVoitLaGarde\(relue\.rdv, relue\.pieces, ticketId\) : null;/.test(r)
      && /\? jugeLaVente\(\{ connus: veille\.connus, rdv: null, pieces: \[\], resteXof: null, lu: false \}\)/.test(r)
      && /const relisEtJugeLaVente = async \(\): Promise<VerdictDeLaVente \| null> => \(await relisLaVenteEtSesPieces\(\)\)\.verdict;/.test(r);
  }],
  ['W5 le serveur muet : on écrit comme avant, et « Encaissé » le dit', (l) => {
    const c = sansCommentaires(l(CAISSE));
    return /if \(verdict\?\.k === 'inconnu'\) avisDeLaGarde = ditLaVente\(verdict, \(n\) => fmtMoney\(n, currency\)\) \?\? undefined;/.test(c)
      && /\.\.\.\(avisDeLaGarde \? \{ avisDeLaGarde \} : \{\}\),/.test(c)
      && /\{reussite\.avisDeLaGarde && <p data-garde="inconnu">\{reussite\.avisDeLaGarde\}<\/p>\}/.test(c);
  }],
  ['W6 la vente fermée ferme les deux boutons (la barre du ticket et celle du pouce)', (l) => {
    const c = sansCommentaires(l(CAISSE));
    /* Le ticket verrouillé par une pièce émise pour le serveur ferme aussi les deux boutons (Portes, V2). */
    return /\|\| \(resteApresParts > 0 && !traceDuMoyenOk\) \|\| quiManque \|\| venteFermee \|\| verrou( \|\| pourboireSansMoyen)?\}/.test(c)
      && /\|\| \(pay !== MND && !optionServeur && quiManque\) \|\| \(pay !== MND && !optionServeur && venteFermee\) \|\| \(!optionServeur && verrou\)( \|\| \(!optionServeur && pourboireSansMoyen\))?\}/.test(c)
      && /title=\{verrou \? 'Le ticket est verrouillé : sa pièce est émise pour le serveur' : venteFermee \? 'Un règlement est arrivé pendant la vente'/.test(c);
  }],
  ['W7 le bandeau dit l heure, et rouvre la vente par la règle de l adresse', (l) => {
    const c = sansCommentaires(l(CAISSE));
    return /\{venteFermee && \(\n\s*<div className="trv-adresse-refus" role="status" data-garde="vente-fermee">\n\s*<p>\{ditLaVente\(verdictDeLaVente, \(n\) => fmtMoney\(n, currency\)\)\}<\/p>/.test(c)
      /* Par la règle de l'adresse : le rendez-vous, sinon la facture (V4). */
      && /onClick=\{rouvreLaVente\}>Rouvrir la vente<\/button>/.test(c)
      /* V5 (14 décembre 2026) : le genre tenu et la cliente se lisent avant de quitter ; une échéance, une carte, un avoir se rouvrent par la même adresse. */
      && /const rouvreLaVente = \(\) => \{\n\s*const rdv = apptToSettle;\n\s*const piece = resteDePieceId;\n\s*const g = genreV5;\n\s*const cliente = clientId;\n\s*quitteLaVente\(\);\n\s*if \(rdv\) encaisseLeRdv\(rdv\);\n\s*else if \(piece\) encaisseLaPiece\(piece\);\n/.test(c);
  }],
  ['W12 MND PAY : la vente fermée ferme le panneau (sans le retirer), et la demande attend la relecture du serveur', (l) => {
    const c = sansCommentaires(l(CAISSE));
    const g = c.slice(c.indexOf('const gardeAvantMndPay = async'), c.indexOf('const gardeAvantMndPay = async') + 900);
    /* La pièce reprise (V3, relecture du 3 décembre 2026) ajoute ses gardes entre la vente fermée et la relecture, puis relit la pièce : l'ordre reste. */
    return /onPayee=\{\(d\) => void checkout\(d\)\}\n\s*ferme=\{venteFermee \? 'Un règlement est arrivé pendant la vente\.' : undefined\}\n\s*avantDeDemander=\{gardeAvantMndPay\}\n\s*\/>/.test(c)
      && /const gardeAvantMndPay = async \(\): Promise<boolean> => \{\n\s*if \(venteFermee\) return false;\n[\s\S]{0,200}?\n\s*const verdict = await relisEtJugeLaVente\(\);\n\s*if \(verdict && laVenteEstFermee\(verdict\)\) \{ setVerdictRelu\(verdict\); return false; \}\n[\s\S]{0,300}?\n\s*return true;\n\s*\};/.test(g);
  }],
  ['W14 … FedaPay confirme une demande partie avant la fermeture : la vente s écrit (l argent est pris), et « Encaissé » dit le double règlement', (l) => {
    const k = checkoutDe(sansCommentaires(l(CAISSE)));
    const iAvis = k.indexOf('if (mndPay && venteFermee) avisDeLaGarde = ditLeDoubleReglement(verdictDeLaVente) ?? undefined;');
    return iAvis > 0 && iAvis < k.indexOf('setInvoices((prev) => verseSurLaPiece<Invoice>(prev, inv));')
      && /if \(!mndPay && veilleArmee\) \{/.test(k);
  }],
  ['W13 … le panneau ne demande rien quand la vente est fermée, et attend la relecture avant de demander', (l) => {
    const c = sansCommentaires(l(MNDPAY));
    const d = c.slice(c.indexOf('const demander = async'), c.indexOf('const recommencer ='));
    const iFerme = d.indexOf('if (occupe || compte.montantXof <= 0 || p.ferme) return;');
    const iAvant = d.indexOf('if (p.avantDeDemander && !(await p.avantDeDemander())) { setOccupe(false); return; }');
    const iDemande = d.indexOf('await demandeLePaiement(');
    return iFerme >= 0 && iFerme < iAvant && iAvant < iDemande
      && /disabled=\{occupe \|\| compte\.montantXof <= 0 \|\| \(auTel && !numeroLu\) \|\| !!p\.ferme\} title=\{p\.ferme\} onClick=\{\(\) => void demander\(\)\}/.test(c)
      && /ferme\?: string;\n\s*avantDeDemander\?: \(\) => Promise<boolean>;/.test(c)
      && (c.match(/data-garde="mnd-pay-ferme"/g) ?? []).length === 2;
  }],
  ['W8 la vente ne se juge pas sur sa propre pièce', (l) => {
    const c = sansCommentaires(l(CAISSE));
    return (c.match(/ceQueVoitLaGarde\([^)]*, ticketId\)/g) ?? []).length === 3 && !/ceQueVoitLaGarde\([^,)]*, [^,)]*\)/.test(c);
  }],
  ['W9 à la Caisse, le versement inscrit au rendez-vous porte son heure (comptant et avoir)', (l) => {
    const c = sansCommentaires(l(CAISSE));
    return /out\.push\(\{ id: `pay-\$\{uid\(\)\}`, amountXof: m, date: dateVente, time: inv\.time \?\? heureDuComptoir\(\), method: v\.method/.test(c)
      && /amountXof: recu\.avoirXof,\n\s*date: dateVente,\n\s*method: 'Avoir' as PaymentMethod,\n\s*time: inv\.time \?\? heureDuComptoir\(\),/.test(c)
      && /const heureDuComptoir = \(\): string => new Date\(\)\.toTimeString\(\)\.slice\(0, 5\);/.test(c);
  }],
  /* Portes V7 (15 décembre 2026) : la fenêtre d'encaissement d'actions.tsx
     est retirée ; le comptoir encaisse par la vente (W9 dit son heure), et
     « Inscrire au carnet » garde l'heure du versement copié. */
  ['W10 au comptoir, la fenetre est retiree : la vente encaisse (W9), et la copie au carnet garde son heure', (l) => {
    const c = sansCommentaires(l(CAISSE));
    return !/export function PayAppointmentModal|amountXof: settleTotal, date: payDate/.test(sansCommentaires(l(FENETRE)))
      && /\.\.\.\(p\.time \? \{ time: p\.time \} : \{\}\),\n\s*\.\.\.\(p\.cashbox \? \{ cashbox: p\.cashbox \} : \{\}\), invoiceId: piece\.id,/.test(sansCommentaires(l(VERSEMENT)))
      && /appointmentsStore\.set\(\(prev\) => prev\.map\(\(a\) => \(a\.id === apptToSettle \? \(inscritAuCarnet\(a, piece\)\?\.rdv \?\? a\) : a\)\)\);/.test(c)
      && /time\?: string;/.test(sansCommentaires(l(AGENDA)));
  }],
  ['W11 l avoir du ticket porte son heure', (l) => {
    const c = sansCommentaires(l(TICKET));
    return /note: 'Réglé par avoir, crédit du compte',\n\s*\.\.\.\(v\.time \? \{ time: v\.time \} : \{\}\),/.test(c);
  }],
  ['E1 « Supprimer un encaissement » : un versement payé en ligne passe par la voie nommée, celui du comptoir garde son chemin', (l) => {
    const c = sansCommentaires(l(ENC));
    /* Vague D (M2) : le refus d'un versement rangé passe avant, dans le même cas. */
    return /case 'facture': \{\n\s*(?:const leVersement = [^\n]*\n[^\n]*\n\s*const range = retraitRefusePourRangement\(leVersement\);\n\s*if \(range\) \{ toast\(range\); return; \}\n\s*)?const enLigne = versementDuServeur\(r\);\n\s*if \(enLigne\) \{ void retireEnLigne\(r, enLigne\); return; \}\n\s*invoicesStore\.set\(\(prev\) => prev\.map\(\(i\) => \(i\.id === cible\.invoiceId\n\s*\? \{ \.\.\.i, payments: \(i\.payments \?\? \[\]\)\.filter\(\(x\) => x\.id !== cible\.paymentId\) \}/.test(c)
      && /const fait = await retireLeVersement\(v\.invoiceId, v\.paymentId, motifDuRetrait, v\.piece\);/.test(c);
  }],
  ['E2 … une clé du serveur se reconnaît par la règle partagée', (l) => {
    const c = sansCommentaires(l(ENC));
    return /return estUneCleDuServeur\(piece, c\.paymentId\) \? \{ invoiceId: c\.invoiceId, paymentId: c\.paymentId, piece \} : null;/.test(c)
      && /import \{ estUneCleDuServeur, retireLeVersement \} from '..\/..\/..\/..\/shared\/retire-le-versement';/.test(c);
  }],
  ['E3 … la direction seule, et pas sans motif', (l) => {
    const c = sansCommentaires(l(ENC));
    return /const direction = estDeLaDirection\(monProfil\?\.role\);/.test(c)
      && /disabled=\{(?:!!rangeIci \|\| \()?!!enLigne && \(!direction \|\| !motifDuRetrait\.trim\(\) \|\| retraitEnCours\)\)?\}/.test(c)
      && /\{direction \? \(\n\s*<Field label="Pourquoi ce versement est retiré">/.test(c);
  }],
  ['E4 la voie nommée côté Trône : la RPC, puis la pièce appliquée comme le direct', (l) => {
    const c = sansCommentaires(l(VOIE));
    return /await supabase\.rpc\('retire_le_versement', \{ p_piece: pieceId, p_cle: cle, p_raison: motif \}\)/.test(c)
      && /appliqueCommeLeDirect\('invoices', \{ id: r\.id, data: r\.data/.test(c);
  }],
  ['M1 la migration : 0282, rejouable, aucun déclencheur, la voie nommée transactionnelle', (l) => {
    const m = l(MIG);
    return /create or replace function public\.retire_le_versement\(p_piece text, p_cle text, p_raison text\)/.test(m)
      && !/create (or replace )?trigger/i.test(m) && !/\bdrop\b/i.test(m)
      && /perform set_config\('mnd\.retrait_de_versement', v_piece\.id \|\| ':' \|\| v_cle, true\);/.test(m)
      && /select \* into v_piece from public\.invoices where id = p_piece for update;/.test(m);
  }],
];

const PANNES = [
  /* La règle. */
  ['les versements ne se reunissent plus', FUSION, "['invoices', ['payments', 'reglementsEnLigne']],", "['invoices', ['reglementsEnLigne']],", ['h:pur', 's:envoi']],
  ['la trace en ligne ne se reunit plus', FUSION, "['invoices', ['payments', 'reglementsEnLigne']],", "['invoices', ['payments']],", ['h:pur']],
  ['un versement retire par le poste reste', FUSION, '    return nousAvonsChange ? N.get(id) : L.get(id);', '    return N.get(id) ?? L.get(id);', ['h:pur', 's:retrait']],
  ['un versement que le serveur retire revient', FUSION, '    return nousAvonsChange ? N.get(id) : L.get(id);', '    return nousAvonsChange ? N.get(id) : (L.get(id) ?? B.get(id));', ['h:pur']],
  ['la dispute d un versement toujours pour nous', FUSION, '      return leurGagneLesDisputes ? L.get(id) : N.get(id);', '      return N.get(id);', ['h:pur', 's:dispute']],
  ['la dispute d un versement ne se dit pas', FUSION, '      if (reunis.dispute) {', '      if (false) {', ['h:pur', 's:dispute']],
  ['tous les tableaux se reunissent', FUSION, '&& parId.includes(k)', '&& Array.isArray(notre[k])', ['h:pur', 's:lignes', 's:rdv']],
  ['les rendez-vous se reunissent aussi', FUSION, "  ['invoices', ['payments', 'reglementsEnLigne']],\n", "  ['invoices', ['payments', 'reglementsEnLigne']],\n  ['appointments', ['payments']],\n", ['h:pur', 's:rdv']],
  ['un tableau sans identifiant se reunit quand meme', FUSION, "    if (!estObjet(x) || typeof x.id !== 'string' || x.id === '' || m.has(x.id)) return null;", '    if (!estObjet(x)) return null;', ['h:pur']],
  ['un poste qui vide le champ efface ce que le serveur a ajoute', FUSION, '  if (v === undefined || v === null) return new Map();', '  if (v === undefined || v === null) return null;', ['h:pur']],
  /* Ce que garde le conflit (revue du lot, 3 décembre 2026). */
  ['le conflit garde notre tableau entier', FUSION, '        ? (reunisParIdentifiant(base[k], notre[k], leur[k], false)?.valeur ?? v) : v;', '        ? notre[k] : v;', ['h:pur', 's:reprendre', 's:reprendre-file']],
  ['le conflit ne garde pas notre versement dispute', FUSION, 'gardee: perdus.length ? range(nous) : rangee', 'gardee: rangee', ['h:pur', 's:dispute', 's:reprendre']],
  ['le conflit d un champ ordinaire perd notre valeur', FUSION, '      w = notre[k];\n', '      w = v;\n', ['h:pur']],
  ['le direct garde notre ligne entiere en conflit', SYNC, 'notre: JSON.stringify(f.gardee), notreAt: enAttente.at,', 'notre: JSON.stringify(local), notreAt: enAttente.at,', ['s:reprendre']],
  ['l arbitre garde notre ligne entiere en conflit', FILE, 'notre: JSON.stringify(f.gardee), notreAt: e.at,', 'notre: JSON.stringify(notre), notreAt: e.at,', ['h:pur', 's:reprendre-file']],
  /* Les quatre sites : chacun vu par SA séance. */
  ['la table oubliee a l envoi', SYNC, 'u.data, leur.data, false, table);', 'u.data, leur.data, false, undefined);', ['s:envoi']],
  ['la table oubliee dans ce que l ecran absorbe', SYNC, 'it, f, false, table).ligne;', 'it, f, false, undefined).ligne;', ['s:absorbe']],
  ['la table oubliee au direct', SYNC, '!leGesteLocalTient(enAttente, distantAt), table);', '!leGesteLocalTient(enAttente, distantAt), undefined);', ['s:direct']],
  ['la table oubliee par l arbitre de la file', SYNC, 'arbitre(serverItems, quand, instantane, contenuCanonique, table)', 'arbitre(serverItems, quand, instantane, contenuCanonique, undefined)', ['s:file']],
  ['l arbitre ne passe pas la table a la regle', FILE, 'fusionneLesChamps(base, notre, s, plusRecentAilleurs, table);', 'fusionneLesChamps(base, notre, s, plusRecentAilleurs, undefined);', ['s:file']],
  /* La garde. */
  ['un versement nouveau ne ferme pas la vente', GARDE, "v.k === 'deja-reglee' || v.k === 'versement';", "v.k === 'deja-reglee';", ['h:garde']],
  ['le reste a zero ne dit pas deja reglee', GARDE, "  if (o.resteXof !== null && Math.round(o.resteXof) <= 0 && (devait || arrives.length > 0)) return { k: 'deja-reglee', heure };\n", '', ['h:garde']],
  ['hors ligne passe pour libre', GARDE, "  if (!o.lu) return { k: 'inconnu' };", '  if (!o.lu) return LIBRE;', ['h:garde']],
  ['le miroir du rendez-vous compte deux fois', GARDE, "regarde(v, typeof v.invoiceId === 'string' && parLaPiece.has(v.invoiceId));", 'regarde(v, false);', ['h:garde']],
  ['l heure de la trace en ligne n est pas lue', GARDE, '      if (Number.isFinite(quand)) return heureDeCotonou(new Date(quand));', '      if (false) return heureDeCotonou(new Date(quand));', ['h:garde']],
  ['la formule passe pour reglee pendant la vente', GARDE, '  const devait = o.resteAvantXof === undefined || Math.round(o.resteAvantXof) > 0;', '  const devait = true;', ['h:garde']],
  ['la piece de la vente compte comme arrivee', GARDE, '  return { rdv: r, pieces: piecesDuRdv(r, pieces).filter((p) => p.id !== s) };', '  return { rdv, pieces: piecesDuRdv(rdv, pieces) };', ['h:garde']],
  ['un devis ou une piece annulee compte pour le rendez-vous', GARDE, "  return pieces.filter((i) => (i.kind ?? 'facture') === 'facture' && i.status !== 'annulée'\n    && (", '  return pieces.filter((i) => (', ['h:garde']],
  /* La relecture. */
  ['la relecture attend une minute', RELIT, 'export const DELAI_DE_LA_RELECTURE_MS = 5000;', 'export const DELAI_DE_LA_RELECTURE_MS = 60000;', ['h:relecture']],
  ['la relecture ecrit', RELIT, "    const { data: r, error: e1 } = await sb.from('appointments')", "    await sb.from('appointments').upsert({ id: rdvId });\n    const { data: r, error: e1 } = await sb.from('appointments')", ['h:relecture']],
  ['la relecture oublie la piece que le rendez-vous nomme', RELIT, '    if (rdv?.invoiceId) nommees.add(rdv.invoiceId);\n', '', ['h:relecture']],
  ['hors ligne passe pour lu', RELIT, "    if (e1) return { lu: false, pourquoi: 'hors-ligne' };", '    if (e1) return { lu: true, rdv: null, pieces: [] };', ['h:relecture']],
  /* La voie nommée, côté Trône. */
  ['une cle MTN passe pour une cle du comptoir', VOIE, 'if (/^(kkia|mtn)-/.test(c)) return true;', 'if (/^kkia-/.test(c)) return true;', ['h:voie']],
  ['la trace en ligne ne reconnait pas une cle du serveur', VOIE, ".some((r) => typeof r?.id === 'string' && r.id === c)", '.some(() => false)', ['h:voie']],
  ['un retrait sans motif part au serveur', VOIE, '  if (!motif) return { ok: false, dit: RAISONS.motif };\n', '', ['h:voie']],
  ['le motif part avec ses blancs', VOIE, 'p_raison: motif }', 'p_raison: raison }', ['h:voie']],
  /* La RPC, dans PGlite. */
  ['l equipe retire un versement en ligne', MIG, '  if not coalesce(public.est_direction(), false) then', '  if false then', ['h:pglite']],
  ['un retrait sans motif passe', MIG, "  if v_raison = '' then", '  if false then', ['h:pglite']],
  ['la voie nommee ne s ouvre pas', MIG, "  perform set_config('mnd.retrait_de_versement', v_piece.id || ':' || v_cle, true);\n", '', ['h:pglite']],
  ['la voie nommee survit a la transaction', MIG, "v_piece.id || ':' || v_cle, true);", "v_piece.id || ':' || v_cle, false);", ['h:pglite']],
  ['le retrait n est pas trace sur la piece', MIG, "  v_data := v_data || jsonb_build_object('versementsRetires', v_retraits || jsonb_build_array(v_trace));\n", '', ['h:pglite']],
  ['la piece reste payee apres le retrait', MIG, "    v_data := v_data || jsonb_build_object('status', 'envoyée');\n", '', ['h:pglite']],
  ['anon peut appeler', MIG, 'revoke all on function public.retire_le_versement(text, text, text) from public, anon;', 'revoke all on function public.retire_le_versement(text, text, text) from public;', ['h:pglite']],
  ['sans limite d attente du verrou', MIG, "set lock_timeout = '5s'\n", '', ['h:pglite']],
  ['le rejeu ecrit', MIG, '  if v_retire is null then\n', '  if false then\n', ['h:pglite']],
  ['la trace en ligne part avec le versement', MIG, "  v_data := v_data || jsonb_build_object('payments', v_payes);", "  v_data := v_data || jsonb_build_object('payments', v_payes, 'reglementsEnLigne', '[]'::jsonb);", ['h:pglite']],
  ['le motif garde ses blancs', MIG, "  v_raison  text := left(btrim(coalesce(p_raison, '')), 500);", "  v_raison  text := left(coalesce(p_raison, ''), 500);", ['h:pglite']],
  /* Les branchements. */
  ['le bouton du ticket ne se ferme pas', CAISSE, '|| quiManque || venteFermee || verrou || pourboireSansMoyen}', '|| quiManque || verrou || pourboireSansMoyen}', ['b']],
  ['la barre du pouce ne se ferme pas', CAISSE, '|| (pay !== MND && !optionServeur && quiManque) || (pay !== MND && !optionServeur && venteFermee) || (!optionServeur && verrou) || (!optionServeur && pourboireSansMoyen)}', '|| (pay !== MND && !optionServeur && quiManque) || (!optionServeur && verrou) || (!optionServeur && pourboireSansMoyen)}', ['b']],
  ['pas de relecture avant d ecrire', CAISSE, 'const relue = await relisLaVente<Appointment, Invoice>(apptToSettle);', "const relue = { lu: false as const, pourquoi: 'hors-ligne' as const };", ['b']],
  ['la relecture ne ferme rien', CAISSE, 'if (verdict && laVenteEstFermee(verdict)) { setVerdictRelu(verdict); return; }', 'if (verdict && laVenteEstFermee(verdict)) { setVerdictRelu(verdict); }', ['b']],
  ['la caisse nait avant la garde', CAISSE, '    if (submitting.current) return;\n    submitting.current = true;', '    if (submitting.current) return;\n    if (caisseANaitre && !mndPay && pay) cashboxesStore.set((prev) => poseLaCaisse(prev, caisseANaitre));\n    submitting.current = true;', ['b']],
  ['hors ligne, la Caisse ecrit sans le dire', CAISSE, "      if (verdict?.k === 'inconnu') avisDeLaGarde = ditLaVente(verdict, (n) => fmtMoney(n, currency)) ?? undefined;\n", '', ['b']],
  ['la relecture se juge sur la piece de la vente', CAISSE, 'const vu = relue.lu && relue.rdv ? ceQueVoitLaGarde(relue.rdv, relue.pieces, ticketId) : null;', 'const vu = relue.lu && relue.rdv ? ceQueVoitLaGarde(relue.rdv, relue.pieces) : null;', ['b']],
  /* MND PAY (revue du lot, 3 décembre 2026). */
  ['le panneau MND PAY reste ouvert quand la vente est fermee', CAISSE, "                  ferme={venteFermee ? 'Un règlement est arrivé pendant la vente.' : undefined}\n", '', ['b']],
  ['MND PAY demande sans relire le serveur', CAISSE, '                  avantDeDemander={gardeAvantMndPay}\n', '', ['b']],
  ['la relecture avant MND PAY ne ferme rien', CAISSE, '{ setVerdictRelu(verdict); return false; }', '{ setVerdictRelu(verdict); }', ['b']],
  ['MND PAY demande alors que la vente est deja fermee', CAISSE, '    if (venteFermee) return false;\n', '', ['b']],
  ['le bouton Demander ignore la vente fermee', MNDPAY, '|| (auTel && !numeroLu) || !!p.ferme} title={p.ferme}', '|| (auTel && !numeroLu)} title={p.ferme}', ['b']],
  ['le panneau ferme demande quand meme', MNDPAY, 'if (occupe || compte.montantXof <= 0 || p.ferme) return;', 'if (occupe || compte.montantXof <= 0) return;', ['b']],
  ['le panneau demande sans attendre la relecture', MNDPAY, '    if (p.avantDeDemander && !(await p.avantDeDemander())) { setOccupe(false); return; }\n', '', ['b']],
  ['FedaPay confirme apres la fermeture sans le dire', CAISSE, '    if (mndPay && venteFermee) avisDeLaGarde = ditLeDoubleReglement(verdictDeLaVente) ?? undefined;\n', '', ['b']],
  ['le double reglement se dit sans la vente fermee', GARDE, '  if (!laVenteEstFermee(v)) return null;\n  const heure', '  const heure', ['h:garde']],
  ['le double reglement tait l heure', GARDE, "était arrivé${heure ? ` à ${heure}` : ''} pendant la vente", 'était arrivé pendant la vente', ['h:garde']],
  ['le panneau ferme ne le dit pas', MNDPAY, '          {p.ferme && <span role="status" data-garde="mnd-pay-ferme"', '          {false && <span role="status"', ['b']],
  ['le bandeau ne se montre pas', CAISSE, '{venteFermee && (\n              <div className="trv-adresse-refus"', '{false && (\n              <div className="trv-adresse-refus"', ['b']],
  ['la vente se juge sur sa propre piece', CAISSE, 'ceQueVoitLaGarde(rituelChoisi, invoices, ticketId)', 'ceQueVoitLaGarde(rituelChoisi, invoices)', ['b']],
  ['la veille ne retient rien a l ouverture', CAISSE, 'connus: new Set(lesVersementsVus(vu.rdv, vu.pieces))', 'connus: new Set<string>()', ['b']],
  ['le versement du rendez-vous a la Caisse sans heure', CAISSE, 'amountXof: m, date: dateVente, time: inv.time ?? heureDuComptoir(),', 'amountXof: m, date: dateVente,', ['b']],
  /* V7 : la fenêtre est retirée ; sa faute devient son retour. */
  ['la fenetre d encaissement revient', FENETRE, 'export function awardLoyalty(', 'export function PayAppointmentModal() { return null; }\nexport function awardLoyalty(', ['b']],
  ['la copie au carnet perd son heure', VERSEMENT, '        ...(p.time ? { time: p.time } : {}),\n', '', ['b']],
  ['l avoir du ticket sans heure', TICKET, "      note: 'Réglé par avoir, crédit du compte',\n      /* Son heure aussi (P5, L15, 2 décembre 2026). */\n      ...(v.time ? { time: v.time } : {}),\n", "      note: 'Réglé par avoir, crédit du compte',\n", ['b']],
  ['un versement en ligne se retire en reecrivant la facture', ENC, '        if (enLigne) { void retireEnLigne(r, enLigne); return; }\n', '', ['b']],
  ['le retrait part sans motif ni direction', ENC, '(!!enLigne && (!direction || !motifDuRetrait.trim() || retraitEnCours))', '(false)', ['b']],
  ['un versement du comptoir passe par la voie nommee', ENC, 'return estUneCleDuServeur(piece, c.paymentId) ? { invoiceId: c.invoiceId, paymentId: c.paymentId, piece } : null;', 'return { invoiceId: c.invoiceId, paymentId: c.paymentId, piece };', ['b']],
].map(([nom, fichier, cherche, remplace, voit]) => ({ nom, fichier, cherche, remplace, voit }));

/* ── LES SÉANCES DE LA SYNCHRONISATION, ET CE QU'ELLES DOIVENT DIRE ─────── */
const lesTrois = ['esp-1', 'kkia-tx1', 'pay-2'];
const SEANCES = {
  envoi: { attendu: { serveur: lesTrois, ecran: lesTrois, traces: [['kkia-tx1'], ['kkia-tx1']], conflits: [] },
    dit: 'une copie d avant encaisse au comptoir : l ENVOI garde KkiaPay et les espèces (serveur, écran, trace)' },
  absorbe: { env: { FAUX_LATENCE_MS: '200', OUVRE_MS: '2500' },
    attendu: { serveur: ['esp-1', 'kkia-tx1', 'pay-2', 'pay-3'], ecran: ['esp-1', 'kkia-tx1', 'pay-2', 'pay-3'], traces: [['kkia-tx1'], ['kkia-tx1']], conflits: [], pendant: ['esp-1', 'pay-2', 'pay-3'] },
    dit: 'un second encaissement pendant que le premier voyage : ce que l écran ABSORBE garde les trois, et le serveur aussi' },
  direct: { attendu: { serveur: lesTrois, ecran: lesTrois, traces: [['kkia-tx1'], ['kkia-tx1']], conflits: [], pendant: lesTrois },
    dit: 'hors ligne, KkiaPay arrive en DIRECT : l écran porte les deux tout de suite, le serveur au retour' },
  file: { attendu: { serveur: lesTrois, ecran: lesTrois, traces: [['kkia-tx1'], ['kkia-tx1']], conflits: [] },
    dit: 'hors ligne, KkiaPay posé sans que le direct le dise : l ARBITRE de la file réunit les deux au retour' },
  retrait: { attendu: { serveur: ['esp-1', 'mtn-tx2'], ecran: ['esp-1', 'mtn-tx2'], traces: [['kkia-tx1', 'mtn-tx2'], ['kkia-tx1', 'mtn-tx2']], conflits: [] },
    dit: 'le poste retire un versement qu il connaissait, MTN en pose un autre : le premier sort, le second reste, les traces restent' },
  dispute: { attendu: { serveur: lesTrois, ecran: lesTrois, traces: [['kkia-tx1'], ['kkia-tx1']], conflits: [['payments']],
    especes: { id: 'esp-1', amountXof: 6000, method: 'Espèces', date: '2026-12-02', time: '10:00' }, especesServeur: { id: 'esp-1', amountXof: 6000, method: 'Espèces', date: '2026-12-02', time: '10:00' } },
    dit: 'le même versement changé des deux côtés : le plus récent gagne, le nôtre en conflit, les ajouts des deux côtés restent' },
  reprendre: { attendu: { serveur: lesTrois, ecran: lesTrois, traces: [['kkia-tx1'], ['kkia-tx1']], conflits: [], garde: lesTrois, repris: true,
    especesServeur: { id: 'esp-1', amountXof: 5000, method: 'Espèces', date: '2026-12-02', time: '09:30' } },
    dit: 'dispute perdue au DIRECT, puis « Reprendre ma version » : le conflit gardait le tableau réuni, nos espèces reviennent, KkiaPay reste au serveur' },
  'reprendre-file': { attendu: { serveur: lesTrois, ecran: lesTrois, traces: [['kkia-tx1'], ['kkia-tx1']], conflits: [], garde: lesTrois, repris: true,
    especesServeur: { id: 'esp-1', amountXof: 5000, method: 'Espèces', date: '2026-12-02', time: '09:30' } },
    dit: 'dispute perdue par l ARBITRE de la file, puis « Reprendre ma version » : KkiaPay reste au serveur' },
  rdv: { attendu: { serveur: ['esp-1', 'pay-2'], ecran: ['esp-1', 'pay-2'], traces: [['kkia-tx1'], ['kkia-tx1']], conflits: [] },
    dit: 'les rendez-vous gardent la règle du champ (notre geste gagne le tableau entier à l envoi)' },
  lignes: { attendu: { serveur: ['l-notre', 'l1'], ecran: ['l-notre', 'l1'] },
    dit: 'un autre tableau de la facture (les lignes) garde la règle du champ' },
};

const dossier = mkdtempSync(path.join(tmpdir(), 'versements-se-reunissent-'));
const PGLITE = process.env.BANC_PGLITE ?? '';

async function construis(entree, panne) {
  const sortie = path.join(dossier, `${entree}-${Math.random().toString(36).slice(2)}.mjs`);
  await build({
    entryPoints: [path.join(racine, `scripts/${entree}`)],
    bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error', loader: { '.css': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: 'http://faux', VITE_SUPABASE_ANON_KEY: 'faux', BASE_URL: '/trone/' }) },
    plugins: [{
      name: 'faux-supabase-et-panne',
      setup(b) {
        b.onResolve({ filter: /\/supabase$/ }, (a) => (a.importer.includes(`${path.sep}src${path.sep}`) || a.importer.includes('/src/')
          ? { path: path.join(racine, 'scripts/faux-supabase.ts') } : undefined));
        if (panne && /\.tsx?$/.test(panne.fichier)) {
          b.onLoad({ filter: /\.tsx?$/ }, (a) => {
            const rel = path.relative(racine, a.path).split(path.sep).join('/');
            if (rel !== panne.fichier) return undefined;
            return { contents: lis(rel, panne), loader: a.path.endsWith('x') ? 'tsx' : 'ts', resolveDir: path.dirname(a.path) };
          });
        }
      },
    }],
  });
  return sortie;
}

function lanceLeHarnais(bundle, panne, parties, muet) {
  const textes = path.join(dossier, `textes-${Math.random().toString(36).slice(2)}.json`);
  writeFileSync(textes, JSON.stringify(Object.fromEntries(TEXTES.map((f) => [f, lis(f, panne)]))));
  const r = spawnSync(process.execPath, [bundle], {
    encoding: 'utf8', timeout: 120_000,
    env: { ...process.env, VERSEMENTS_TEXTES: textes, VERSEMENTS_RACINE: racine, PARTIES: parties ?? '', BANC_PGLITE: PGLITE },
  });
  if (!muet) { process.stdout.write(r.stdout ?? ''); if (r.stderr) process.stderr.write(r.stderr); }
  return r.status === 0;
}

function lanceLaSeance(bundle, etape, muet) {
  const s = SEANCES[etape];
  const r = spawnSync(process.execPath, [bundle], {
    encoding: 'utf8', timeout: 90_000,
    env: { ...process.env, FAUX_LATENCE_MS: '20', FAUX_ECHO_MS: '5', ...(s.env ?? {}), ETAPE: etape },
  });
  const ligne = (r.stdout ?? '').split('\n').find((l) => l.startsWith('RESULTAT '));
  const obtenu = ligne ? JSON.parse(ligne.slice(9)) : { sansResultat: (r.stdout ?? '').slice(-400) + (r.stderr ?? '').slice(-400) };
  const ok = JSON.stringify(obtenu) === JSON.stringify(s.attendu);
  if (!muet) {
    console.log(`${ok ? 'OK   ' : 'ECHEC'} SEANCE ${etape} : ${s.dit}`);
    if (!ok) console.log(`       obtenu  ${JSON.stringify(obtenu)}\n       attendu ${JSON.stringify(s.attendu)}`);
  }
  return ok;
}

function lesBranchements(panne, muet) {
  let ok = true;
  for (const [nom, juge] of BRANCHEMENTS) {
    let tient = false;
    try { tient = !!juge((rel) => lis(rel, panne)); } catch { tient = false; }
    if (!muet) console.log(`${tient ? 'OK   ' : 'ECHEC'} ${nom}`);
    if (!tient) ok = false;
  }
  return ok;
}

/** Tout, ou ce qu'une panne doit faire crier. */
async function passe(panne, muet, voit) {
  const h = voit ? voit.filter((x) => x.startsWith('h:')).map((x) => x.slice(2)) : null;
  const s = voit ? voit.filter((x) => x.startsWith('s:')).map((x) => x.slice(2)) : Object.keys(SEANCES);
  const b = voit ? voit.includes('b') : true;
  let ok = true;
  const avecModule = panne && /\.tsx?$/.test(panne.fichier);
  if (!h || h.length) {
    const bundle = await construis('verifie-les-versements-se-reunissent.harnais.ts', avecModule ? panne : null);
    if (!lanceLeHarnais(bundle, panne, h ? h.join(',') : '', muet)) ok = false;
  }
  if (s.length) {
    const bundle = await construis('verifie-les-versements-se-reunissent.seance.ts', avecModule ? panne : null);
    for (const e of s) if (!lanceLaSeance(bundle, e, muet)) ok = false;
  }
  if (b && !lesBranchements(panne, muet)) ok = false;
  return ok;
}

let code = 0;
try {
  if (!PGLITE) console.log('(BANC_PGLITE absent : la RPC ne sera pas jouée, et ses pannes seront dites SAUTEES)');
  if (!prouve) {
    const ok = await passe(null, false, null);
    console.log(ok ? '\nTOUT EST VERT.' : '\nDES ECHECS.');
    if (!ok) code = 1;
  } else if (!await passe(null, true, null)) {
    console.log('Le banc est rouge sans panne : rien a prouver.'); code = 1;
  } else {
    let vues = 0;
    let sautees = 0;
    for (const p of PANNES) {
      if (!lis(p.fichier).includes(p.cherche)) { console.log(`INTROUVABLE ${p.nom} (${p.fichier})`); code = 1; continue; }
      if (!PGLITE && p.voit.every((x) => x === 'h:pglite')) { console.log(`SAUTEE  ${p.nom} (sans PGlite)`); sautees += 1; continue; }
      const tient = await passe(p, true, p.voit);
      console.log(`${tient ? 'MUETTE ' : 'VUE    '} ${p.nom}`);
      if (tient) code = 1; else vues += 1;
    }
    console.log(`\n${vues} panne(s) vue(s) sur ${PANNES.length}${sautees ? `, ${sautees} sautee(s) sans PGlite` : ''}.${code ? ' DES PANNES MUETTES OU INTROUVABLES.' : ' TOUT EST VERT (preuve).'}`);
  }
} finally {
  rmSync(dossier, { recursive: true, force: true });
}
process.exit(code);
