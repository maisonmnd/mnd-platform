/* LA RELANCE DU DEVIS, ÉPROUVÉE — 18 décembre 2026 (Rubis, lot 2b).
   `node scripts/verifie-la-relance-du-devis.mjs` ; `--prouve` remet chaque panne.

   « Une seule relance, à J+3 » (Yéman). Le Trône la dépose en ouvrant ses
   propositions sur son téléphone ; le facteur relit le devis juste avant :
     A. CE QUI LA TAIT : effacé, plus un devis, un autre lien, accepté (ou
        sa place, son acompte), refusé, ou relancé à la main depuis ;
     B. SON HEURE : trois jours après, 10 h à Cotonou, le dimanche au lundi ;
     C. SON COLIS : devis_pret, l'appel au {{1}}, le jeton au bouton ;
     D. LES REGISTRES : le journal, la nature (un service), ce qui va
        partir, la catégorie Meta, la porte d'Opale (un rappel) ;
     E. LA CARTE D'AUJOURD'HUI : la marque posée repousse la relance à la main ;
     F. LE CÂBLAGE : la copie du facteur identique, sa relecture avant le
        colis, sa marque après l'envoi, sa version ; le dépôt du Trône (modèle
        approuvé d'abord), le repli hors fenêtre du lien.
   Aucune donnée réelle : des pièces inventées. Sortie en ASCII. */
import { readFileSync } from 'node:fs';
import {
  HEURE_DE_LA_RELANCE_DU_DEVIS, JOURS_AVANT_LA_RELANCE, MODELE_DES_PROPOSITIONS, TYPE_DE_LA_RELANCE_DU_DEVIS, colisDeLaRelanceDuDevis,
  idDeLaRelanceDuDevis, partDeLaRelanceDuDevis, pourquoiLaRelanceDuDevisNePartPlus, texteDesPropositions, type DevisALaRelance,
} from '../src/shared/relance-du-devis-pur';
import { TYPE_DIT, modeleDit } from '../src/shared/envois';
import { natureDuMessage } from '../src/shared/peut-on-lui-ecrire-pur';
import { GENRES_PREVUS, MODELES_CONNUS } from '../src/shared/ce-qui-va-partir-pur';
import { entreeDe } from '../src/shared/porte-des-modeles-pur';
import { relanceDuDevisDue } from '../src/shared/devis-lisible-pur';
import { parametreDuDevis } from '../src/shared/devis-en-direct';

const ascii = (s: string): string => s.replace(/[«»]/g, '"').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e]/g, '?');
let ko = 0;
let vus = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown): void => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  vus += 1;
  if (!ok) ko += 1;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${ascii(nom)}${ok ? '' : ` -> ${ascii(JSON.stringify(obtenu))}`}`);
  if (!ok) console.log(`       attendu ${ascii(JSON.stringify(attendu))}`);
};
const lis = (rel: string): string => {
  const copie = process.env.RELANCE_PANNE_FICHIER === rel ? process.env.RELANCE_PANNE_COPIE : undefined;
  return readFileSync(copie ?? rel, 'utf8').replace(/\r\n/g, '\n');
};
const entre = (texte: string, nom: string): string | null => {
  const ouvre = `/* ⟨${nom}⟩ */\n`;
  const ferme = `\n/* ⟨/${nom}⟩ */`;
  const i = texte.indexOf(ouvre);
  const k = texte.indexOf(ferme, i);
  return i < 0 || k < 0 ? null : texte.slice(i + ouvre.length, k);
};

const JETON = 'k7m2p9q4r8s3t6v5w2x9';
const DEPOSE = '2026-12-18T14:00:00.000Z';
const LIGNE = { jeton: JETON, deposeLe: DEPOSE };
const ATTEND: DevisALaRelance = { kind: 'devis', status: 'envoyée', lienDuDevis: { jeton: JETON } };
const avec = (d: Partial<DevisALaRelance> & { lien?: DevisALaRelance['lienDuDevis'] }): DevisALaRelance => {
  const { lien, ...reste } = d;
  return { ...ATTEND, ...reste, lienDuDevis: { ...ATTEND.lienDuDevis, ...(lien ?? {}) } };
};

/* ══ A. CE QUI LA TAIT ═════════════════════════════════════════════════ */
dit('A1 un devis envoye, au meme lien, sans reponse : elle part', null, pourquoiLaRelanceDuDevisNePartPlus(ATTEND, LIGNE));
dit('A2 ses choix valides sans « Oui, j accepte » : elle part encore', null, pourquoiLaRelanceDuDevisNePartPlus(avec({ lien: { jeton: JETON } }), LIGNE));
dit('A3 le devis efface : non', 'le devis n’existe plus', pourquoiLaRelanceDuDevisNePartPlus(null, LIGNE));
dit('A4 la piece n est plus un devis : non', 'la pièce n’est plus un devis', pourquoiLaRelanceDuDevisNePartPlus(avec({ kind: 'facture' }), LIGNE));
dit('A5 un autre lien (ou plus de lien) : non', ['son lien a changé', 'son lien a changé'],
  [pourquoiLaRelanceDuDevisNePartPlus(avec({ lien: { jeton: 'autre' } }), LIGNE), pourquoiLaRelanceDuDevisNePartPlus({ kind: 'devis', status: 'envoyée' }, LIGNE)]);
dit('A6 accepte sur son telephone, sa place prise, son acompte regle : non', ['elle a déjà accepté son devis', 'elle a déjà accepté son devis', 'elle a déjà accepté son devis'], [
  pourquoiLaRelanceDuDevisNePartPlus(avec({ lien: { jeton: JETON, accepteLe: '2026-12-19T09:00:00.000Z' } }), LIGNE),
  pourquoiLaRelanceDuDevisNePartPlus(avec({ lien: { jeton: JETON, place: { jour: '2027-01-08' } } }), LIGNE),
  pourquoiLaRelanceDuDevisNePartPlus(avec({ lien: { jeton: JETON, paiement: { le: '2026-12-19T09:05:00.000Z' } } }), LIGNE),
]);
dit('A7 refuse : non, la raison dite', 'le devis est refusé', pourquoiLaRelanceDuDevisNePartPlus(avec({ status: 'refusée' }), LIGNE));
dit('A8 accepte au fauteuil, seance posee, regle : non', ['le devis n’attend plus sa réponse', 'le devis n’attend plus sa réponse', 'le devis n’attend plus sa réponse'],
  ['acceptée', 'confirmé', 'payée'].map((status) => pourquoiLaRelanceDuDevisNePartPlus(avec({ status }), LIGNE)));
dit('A9 relancee a la main depuis le depot : non ; relancee avant le depot : elle part', ['l’équipe l’a déjà relancée', null], [
  pourquoiLaRelanceDuDevisNePartPlus(avec({ relanceDuDevis: { le: '2026-12-20T08:30:00.000Z' } }), LIGNE),
  pourquoiLaRelanceDuDevisNePartPlus(avec({ relanceDuDevis: { le: '2026-12-10T08:30:00.000Z' } }), LIGNE),
]);

/* ══ B. SON HEURE ══════════════════════════════════════════════════════ */
const iso = (ms: number): string => new Date(ms).toISOString();
dit('B1 trois jours, 10 h a Cotonou', [3, 10], [JOURS_AVANT_LA_RELANCE, HEURE_DE_LA_RELANCE_DU_DEVIS]);
dit('B2 un vendredi 18 decembre a 15 h : le lundi 21 a 10 h (9 h UTC)', '2026-12-21T09:00:00.000Z', iso(partDeLaRelanceDuDevis(Date.parse('2026-12-18T14:00:00.000Z'))));
dit('B3 un jeudi 17 : le dimanche 20 passe au lundi 21', '2026-12-21T09:00:00.000Z', iso(partDeLaRelanceDuDevis(Date.parse('2026-12-17T10:00:00.000Z'))));
dit('B4 le jour se compte a Cotonou : 23 h 30 le 18 donne le 21, 0 h 30 le 19 donne le 22', ['2026-12-21T09:00:00.000Z', '2026-12-22T09:00:00.000Z'],
  [iso(partDeLaRelanceDuDevis(Date.parse('2026-12-18T22:30:00.000Z'))), iso(partDeLaRelanceDuDevis(Date.parse('2026-12-18T23:30:00.000Z')))]);

/* ══ C. SON COLIS ══════════════════════════════════════════════════════ */
const colis = colisDeLaRelanceDuDevis({ numero: '22901000000099', appel: 'Mme K.', parametre: parametreDuDevis(JETON) });
dit('C1 le modele devis_pret, le Trone qui depose', ['devis_pret', 'devis_pret', 'Le Trône', 'whatsapp'], [MODELE_DES_PROPOSITIONS, colis.modele, colis.parQui, colis.genre]);
dit('C2 l appel au {{1}}, le jeton au bouton (d-<jeton>)', [['body', 'Mme K.'], ['button', 'url', '0', `d-${JETON}`]], [
  [colis.composants[0].type, colis.composants[0].parameters[0].text],
  [colis.composants[1].type, (colis.composants[1] as { sub_type?: string }).sub_type, (colis.composants[1] as { index?: string }).index, colis.composants[1].parameters[0].text],
]);
dit('C3 le fil montre les mots du modele, sans tiret long ni « salon »', [true, false, false],
  [colis.texteAuFil === texteDesPropositions('Mme K.') && colis.texteAuFil.startsWith('Bonjour Mme K., votre devis de la Maison MND est prêt'), /—/.test(colis.texteAuFil), /salon/i.test(colis.texteAuFil)]);
dit('C4 sans appel, « a vous », jamais un parametre vide', ['à vous', 'Bonjour à vous, votre devis'],
  [colisDeLaRelanceDuDevis({ numero: '1', appel: '  ', parametre: 'd-x' }).composants[0].parameters[0].text, texteDesPropositions('').slice(0, 27)]);
dit('C5 une ligne par devis, son identifiant propre', ['env-relance-devis-inv-1', 'env-relance-devis-a-b-c'], [idDeLaRelanceDuDevis('inv-1'), idDeLaRelanceDuDevis('a/b c')]);

/* ══ D. LES REGISTRES ══════════════════════════════════════════════════ */
dit('D1 le journal la nomme, la nature est un service (comme la relance d une facture)', ['Relance du devis', 'service', 'vos propositions'],
  [TYPE_DIT[TYPE_DE_LA_RELANCE_DU_DEVIS], natureDuMessage(TYPE_DE_LA_RELANCE_DU_DEVIS), modeleDit(MODELE_DES_PROPOSITIONS)]);
dit('D2 ce qui va partir : le genre prevu et le modele connu, sorte argent', ['devis_pret', 'argent', 'argent'],
  [GENRES_PREVUS[TYPE_DE_LA_RELANCE_DU_DEVIS]?.modele, GENRES_PREVUS[TYPE_DE_LA_RELANCE_DU_DEVIS]?.sorte, MODELES_CONNUS[MODELE_DES_PROPOSITIONS]?.sorte]);
dit('D3 la categorie Meta : utilitaire', true, /\n  devis_pret: 'utilitaire',\n/.test(lis('src/shared/conversations.ts')));
const e = entreeDe({ type: TYPE_DE_LA_RELANCE_DU_DEVIS });
dit('D4 la porte d Opale : sa famille, un rappel (rien a qui a ecrit depuis), l appel au {{1}}, toute la porte, aucun secret', ['relance-devis', true, 1, false, 'toutes', [], ['devis_pret']],
  e && [e.famille, e.rappel, e.appel, e.rdv, e.porte, e.secrets, e.modeles]);

/* ══ E. LA CARTE D'AUJOURD'HUI ═════════════════════════════════════════ */
const piece = { kind: 'devis' as const, status: 'envoyée' as const, date: '2026-12-18', remisLe: '2026-12-18T14:00:00.000Z' };
dit('E1 sans relance, la carte « Relancer le devis » vient a J+3', true, relanceDuDevisDue(piece, Date.parse('2026-12-21T15:00:00.000Z')) !== null);
dit('E2 la marque de la relance partie la repousse de trois jours', [null, true], [
  relanceDuDevisDue({ ...piece, relanceDuDevis: { le: '2026-12-21T09:00:30.000Z', par: 'la Maison' } }, Date.parse('2026-12-22T15:00:00.000Z')),
  relanceDuDevisDue({ ...piece, relanceDuDevis: { le: '2026-12-21T09:00:30.000Z', par: 'la Maison' } }, Date.parse('2026-12-24T10:00:00.000Z')) !== null,
]);

/* ══ F. LE CÂBLAGE ═════════════════════════════════════════════════════ */
const EP = 'supabase/functions/envois-partent/index.ts';
const ep = lis(EP);
const original = entre(lis('src/shared/relance-du-devis-pur.ts'), 'relance-du-devis');
dit('F1 le facteur porte la regle, caractere pour caractere', [true, true], [!!original, original !== null && entre(ep, 'relance-du-devis') === original]);
const avant = (src: string, a: string, b: string): boolean => src.indexOf(a) >= 0 && src.indexOf(b) > src.indexOf(a);
dit('F2 le facteur relit le devis avant le colis, et ecarte avec la raison', [true, true, true], [
  avant(ep, "const motifDuDevis = pourquoiLaRelanceDuDevisNePartPlus(devis, { jeton: l.data.jeton, deposeLe: l.data.deposeLe });", "if (!colis) { await ecris({ statut: 'échec', detail: 'déposé sans colis' });"),
  ep.includes("if (motifDuDevis) { await ecris({ statut: 'périmé', detail: motifDuDevis }); perimes++; continue; }"),
  ep.includes("const { data: lu, error: errDevis } = await sb.from('invoices').select('id, data').eq('id', l.data.devisId).maybeSingle();"),
]);
dit('F3 partie, la marque se pose sur le devis', [true, true], [
  avant(ep, "await ecris({ statut: 'envoyé', ...(waId ? { waMessageId: waId }", "if (l.data.type === TYPE_DE_LA_RELANCE_DU_DEVIS && typeof l.data.devisId === 'string' && l.data.devisId) await marqueLaRelanceDuDevis(sb, l.data.devisId);"),
  ep.includes("relanceDuDevis: { le: new Date().toISOString(), par: 'la Maison' }"),
]);
dit('F4 sa version le dit', true, /const VERSION = '[^']*2026-12-18-b · la relance du devis/.test(ep));
const depot = lis('src/shared/relance-du-devis.ts');
dit('F5 le Trone ne depose qu avec le modele approuve, une ligne inseree (jamais deux), son heure, le devis et son jeton', [true, true, true, true], [
  avant(depot, 'if (!estApprouveChezMeta(modelesMetaStore.get(), MODELE_DES_PROPOSITIONS)) return \'sans-modele\';', "const { error } = await sb.from('envois').insert({"),
  depot.includes("return (error as { code?: string }).code === '23505' ? 'deja' : 'impossible';"),
  depot.includes('partA: new Date(partDeLaRelanceDuDevis(maintenant)).toISOString()'),
  depot.includes('devisId: o.devisId, jeton: o.jeton,'),
]);
const consult = lis('src/apps/trone/routes/clients/rubis/LaConsultation.tsx');
const ouvre = consult.slice(consult.indexOf('const ouvreSurSonTelephone = () => {'), consult.indexOf('/* L\'OFFRE SUIT LA CONSULTATION'));
dit('F6 « Ouvrir sur son telephone » depose la relance de ce devis', [true, true],
  [ouvre.includes('void deposeLaRelanceDuDevis({'), ouvre.includes('devisId: piece.id, jeton,')]);
dit('F7 fenetre fermee, son lien part par devis_pret, le jeton au bouton', true,
  /if \(!r\.ok && \/fenêtre\/i\.test\(r\.erreur\)\) \{\n\s+r = await envoieSurWhatsApp\(\{ \.\.\.base, modele: MODELE_DES_PROPOSITIONS, variables: \[qui \|\| 'à vous'\], boutonUrl: parametreDuDevis\(lien\.jeton\) \}\);/.test(consult));
dit('F8 la copie est tenue par le script et par les douze lunes', [true, true], [
  lis('scripts/terminer-copie-serveur.mjs').includes("{ bloc: 'relance-du-devis', source: 'src/shared/relance-du-devis-pur.ts', cibles: ['supabase/functions/envois-partent/index.ts'] },"),
  lis('scripts/verifie-les-douze-lunes.harnais.ts').includes("'relance-du-devis': { fichier: 'src/shared/relance-du-devis-pur.ts'"),
]);

console.log(`\n${vus - ko} / ${vus} epreuves passent.`);
if (ko) process.exit(1);
