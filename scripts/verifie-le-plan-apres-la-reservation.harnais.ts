/* LE PLAN APRES LA RESERVATION, EPROUVE — 1er decembre 2026.
   `node scripts/verifie-le-plan-apres-la-reservation.mjs` ; `--prouve` remet chaque panne.

   « A chaque fois qu'un nouveau client contacte la maison et a fini de prendre
   son RDV, il faut automatiquement lui envoyer l'itineraire de la maison. Ne
   pas attendre que le client demande » (Yeman).

     A. LA REGLE (`lePlanSuitLaConfirmation`, plan-apres-la-reservation-pur) :
        apres la confirmation partie, a une nouvelle cliente, une fois par
        numero, fenetre ouverte ou modele ;
     B. CE QUI PORTE DEJA LE PLAN, le numero et sa cle, les messages ;
     C. LA COPIE dans confirmation-rdv, et son branchement (chaque sortie) ;
     D. OPALE (whatsapp-automate) : la reservation qu'elle pose emporte le plan ;
     E. LE TRONE nomme la ligne et le modele. */
import { readFileSync } from 'node:fs';
import {
  CHEMIN_DE_LA_MAISON, FIL_OUVERT_MS, LIGNE_DU_CHEMIN, MODELE_DU_PLAN, PLAN_APRES_CONFIRMATION_MS, PLAN_DE_LA_MAISON,
  TEXTE_DU_PLAN_AU_FIL, cleDuNumeroDuPlan, composantsDuPlan, idDuPlan, lePlanSuitLaConfirmation, messagesDuPlan,
  porteDejaLePlan, texteDuModeleDuPlan, variantesDuNumeroDuPlan,
} from '../src/shared/plan-apres-la-reservation-pur';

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
  const copie = process.env.PLAN_PANNE_FICHIER === rel ? process.env.PLAN_PANNE_COPIE : undefined;
  return readFileSync(copie ?? rel, 'utf8').replace(/\r\n/g, '\n');
};

/* ══ A. LA REGLE ═════════════════════════════════════════════════════ */
/* Mardi 1er decembre 2026, 10 h a Cotonou (9 h UTC). */
const MAINTENANT = Date.UTC(2026, 11, 1, 9, 0, 0);
const IL_Y_A = (min: number): string => new Date(MAINTENANT - min * 60_000).toISOString();
const conf = (plus: Record<string, unknown> = {}) => ({ type: 'confirmation', canal: 'whatsapp', statut: 'envoyé', quand: IL_Y_A(3), ...plus });
const rdv = (plus: Record<string, unknown> = {}) => ({ status: 'confirmé', source: 'trone', date: '2026-12-03', time: '14:00', ...plus });
const juge = (plus: Partial<Parameters<typeof lePlanSuitLaConfirmation>[0]> = {}) => lePlanSuitLaConfirmation({
  confirmation: conf(), rdv: rdv(), venues: 0, dejaRecu: false, dernierEntrantMs: MAINTENANT - 30 * 60_000,
  maintenantMs: MAINTENANT, calme: false, modele: '', ...plus,
});
const part = (v: ReturnType<typeof lePlanSuitLaConfirmation>): string => (v.part ? v.voie : 'non');

dit('une nouvelle cliente, la fenetre ouverte : l image et le lien', 'fil-ouvert', part(juge()));
dit('... la fenetre fermee et le modele pose : le modele', 'modele', part(juge({ dernierEntrantMs: null, modele: 'plan_pour_venir' })));
dit('... la fenetre fermee sans modele : rien, et le journal le dit', { part: false, pourquoi: 'fenêtre fermée, et le modèle du plan n’est pas encore posé' }, juge({ dernierEntrantMs: null }));
dit('la fenetre : 23 h apres son message, ouverte ; 23 h 40, fermee ; un message date du futur ne l ouvre pas', ['fil-ouvert', 'modele', 'modele'], [
  part(juge({ dernierEntrantMs: MAINTENANT - 23 * 3_600_000, modele: 'm' })),
  part(juge({ dernierEntrantMs: MAINTENANT - (23 * 60 + 40) * 60_000, modele: 'm' })),
  part(juge({ dernierEntrantMs: MAINTENANT + 60 * 60_000, modele: 'm' })),
]);
dit('une ancienne cliente (une venue honoree) ne le recoit pas', { part: false, pourquoi: 'elle connaît déjà la Maison' }, juge({ venues: 1 }));
dit('le plan deja a ce numero ne repart pas', { part: false, pourquoi: 'le plan est déjà à ce numéro' }, juge({ dejaRecu: true }));
dit('jamais avant la confirmation : deposee, ratee, un push, une proposition, rien', ['non', 'non', 'non', 'non', 'non'], [
  part(juge({ confirmation: conf({ statut: 'en-attente' }) })), part(juge({ confirmation: conf({ statut: 'échec' }) })),
  part(juge({ confirmation: conf({ canal: 'push' }) })), part(juge({ confirmation: conf({ type: 'proposition' }) })), part(juge({ confirmation: null })),
]);
dit('une confirmation de plus de deux heures, ou datee du futur, ne se suit plus', ['fil-ouvert', 'non', 'non'], [
  part(juge({ confirmation: conf({ quand: IL_Y_A(119) }) })), part(juge({ confirmation: conf({ quand: IL_Y_A(121) }) })),
  part(juge({ confirmation: conf({ quand: IL_Y_A(-10) }) })),
]);
dit('le rendez-vous annule, honore ou disparu : rien', ['non', 'non', 'non'], [
  part(juge({ rdv: rdv({ status: 'annulé' }) })), part(juge({ rdv: rdv({ status: 'honoré' }) })), part(juge({ rdv: null })),
]);
dit('pris dans la conversation : Opale donne le plan elle-meme', { part: false, pourquoi: 'pris dans la conversation : Opale y donne le plan' }, juge({ rdv: rdv({ source: 'whatsapp' }) }));
dit('les autres portes : le Trone, le site, Ma Couronne, un assistant relie', ['fil-ouvert', 'fil-ouvert', 'fil-ouvert', 'fil-ouvert'],
  ['trone', 'site', 'couronne', 'assistant'].map((s) => part(juge({ rdv: rdv({ source: s }) }))));
dit('le rendez-vous passe (a l heure de Cotonou) : rien ; une minute apres maintenant : oui', ['non', 'non', 'fil-ouvert'], [
  part(juge({ rdv: rdv({ date: '2026-12-01', time: '09:30' }) })), part(juge({ rdv: rdv({ date: '2026-12-01', time: '10:00' }) })),
  part(juge({ rdv: rdv({ date: '2026-12-01', time: '10:01' }) })),
]);
dit('une date ou une heure illisible : rien', ['non', 'non'], [part(juge({ rdv: rdv({ date: '3 dec' }) })), part(juge({ rdv: rdv({ time: '14h' }) }))]);
dit('aux heures calmes : seulement juste apres la confirmation', ['fil-ouvert', 'non'], [
  part(juge({ calme: true, confirmation: conf({ quand: IL_Y_A(10) }) })), part(juge({ calme: true, confirmation: conf({ quand: IL_Y_A(30) }) })),
]);
dit('les durees : fenetre de 23 h 30, deux heures apres la confirmation', [23.5 * 3_600_000, 2 * 3_600_000], [FIL_OUVERT_MS, PLAN_APRES_CONFIRMATION_MS]);

/* ══ B. CE QUI PORTE DEJA LE PLAN, LE NUMERO, LES MESSAGES ══════════════ */
dit('porte deja le plan : l image d Opale, le plan joint par l equipe, un fichier, le modele', [true, true, true, true], [
  porteDejaLePlan({ sens: 'sortant', type: 'image', texte: TEXTE_DU_PLAN_AU_FIL, lienImage: PLAN_DE_LA_MAISON }),
  porteDejaLePlan({ sens: 'sortant', type: 'image', texte: 'Plan pour venir à la Maison' }),
  porteDejaLePlan({ sens: 'sortant', type: 'document', piece: { nom: 'plan-pour-venir.png' } }),
  porteDejaLePlan({ sens: 'sortant', type: 'text', modele: MODELE_DU_PLAN }),
]);
dit('ne le porte pas : une phrase qui en parle, un message non remis, un message d elle, une autre image', [false, false, false, false], [
  porteDejaLePlan({ sens: 'sortant', type: 'text', texte: 'Le plan pour venir à la Maison suit ce message.' }),
  porteDejaLePlan({ sens: 'sortant', type: 'image', etat: 'non-remis', lienImage: PLAN_DE_LA_MAISON }),
  porteDejaLePlan({ sens: 'entrant', type: 'image', lienImage: PLAN_DE_LA_MAISON }),
  porteDejaLePlan({ sens: 'sortant', type: 'image', texte: 'Votre reçu', lienImage: 'https://x/recu.png' }),
]);
dit('le numero et sa cle : toutes les formes donnent la meme', ['22962000001', '22962000001', '22962000001', '22962000001', '22962000001'],
  ['+229 01 62 00 00 01', '0162000001', '62000001', '22962000001', '002290162000001'].map(cleDuNumeroDuPlan));
dit('... ses formes au fil, et la ligne du journal (une par numero)', [['22962000001', '+22962000001', '2290162000001', '+2290162000001'], 'plan-22962000001', ''],
  [variantesDuNumeroDuPlan('2290162000001'), idDuPlan('+229 01 62 00 00 01'), idDuPlan('')]);
const [image, lien] = messagesDuPlan('2290162000001');
dit('fenetre ouverte : l image du plan, puis la ligne Google Maps, au bon numero', [
  'image', PLAN_DE_LA_MAISON, 'text', `Maison MND sur Google Maps : ${CHEMIN_DE_LA_MAISON}`, '2290162000001',
], [image.type, (image.image as { link: string }).link, lien.type, (lien.text as { body: string }).body, lien.to]);
dit('le modele : le plan en en-tete, l appel et le moment dans le corps', [
  { type: 'header', parameters: [{ type: 'image', image: { link: PLAN_DE_LA_MAISON } }] },
  { type: 'body', parameters: [{ type: 'text', text: 'Mme Awa' }, { type: 'text', text: 'jeudi 3 décembre 2026 à 14 h' }] },
], composantsDuPlan({ appel: 'Mme Awa', quand: 'jeudi 3 décembre 2026 à 14 h' }));
dit('... et son corps, mot pour mot celui depose chez Meta',
  'Bonjour Mme Awa, voici le plan pour venir à la Maison MND. Votre rendez-vous : jeudi 3 décembre 2026 à 14 h. Le bouton ci-dessous ouvre la Maison sur Google Maps.',
  texteDuModeleDuPlan({ appel: 'Mme Awa', quand: 'jeudi 3 décembre 2026 à 14 h' }));

const WA = lis('supabase/functions/whatsapp-automate/index.ts');
dit('le plan et le lien sont ceux d Opale', [true, true], [
  WA.includes(`const PLAN_POUR_VENIR = '${PLAN_DE_LA_MAISON}';`),
  WA.includes(`const LIEN_POUR_VENIR = '${CHEMIN_DE_LA_MAISON}';`) && WA.includes('`Maison MND sur Google Maps : ${LIEN_POUR_VENIR}`') && LIGNE_DU_CHEMIN === `Maison MND sur Google Maps : ${CHEMIN_DE_LA_MAISON}`,
]);

/* ══ C. LA COPIE ET LE BRANCHEMENT DANS confirmation-rdv ═════════════════ */
const bloc = (t: string): string => {
  const a = t.indexOf('/* ⟨plan-apres-la-reservation⟩ */');
  const b = t.indexOf('/* ⟨/plan-apres-la-reservation⟩ */');
  return a >= 0 && b > a ? t.slice(a, b) : '';
};
const SRC = lis('src/shared/plan-apres-la-reservation-pur.ts');
const CR = lis('supabase/functions/confirmation-rdv/index.ts');
dit('confirmation-rdv porte la regle, copie conforme', [true, true], [bloc(SRC).length > 2000, bloc(CR) === bloc(SRC)]);
dit('... elle part des confirmations PARTIES, sur WhatsApp, depuis moins de deux heures', true,
  CR.includes(".eq('data->>type', 'confirmation').eq('data->>canal', 'whatsapp').eq('data->>statut', 'envoyé')\n    .gte('data->>quand', depuisIso)"));
dit('... chaque sortie du passage juge les plans (rien a confirmer, deja dits, rafale, fin), pas un journal refuse', [3, true], [
  CR.split('...(await lesPlans())').length - 1, CR.includes('const plansDuPassage = journalRefuse ? {} : await lesPlans();'),
]);
dit('... les venues des tetes nommees, le plan deja au fil ou au journal, son dernier message', [true, true, true], [
  CR.includes("venues: c.tetes.reduce((n, t) => n + (venues.get(t.clientId) ?? 0), 0),"),
  CR.includes('const dejaRecu = (!!ligneDuPlan && !reprise) || piecesLues.some((m) => auNumero(m) && porteDejaLePlan(m));'),
  CR.includes("dernierEntrantMs: derniers.length > 0 ? Math.max(...derniers) : null,"),
]);
dit('... la ligne se prend avant l envoi, une par numero ; le modele vient de son secret et respecte la pause', [true, true, true], [
  CR.includes("{ onConflict: 'id', ignoreDuplicates: true }).select('id');\n    if (errT || !tenue?.length) { retiens('pris par un autre passage'); continue; }"),
  CR.includes("const modele = (Deno.env.get('WA_TEMPLATE_PLAN') ?? '').trim();"),
  CR.includes("if (v && v.verdict !== 'repli') { retiens(v.motif); continue; }"),
]);
dit('... la fenetre refermee entre-temps (131047) passe au modele ; ce qui part entre au fil du Trone', [true, true], [
  CR.includes('} else if (a.code === 131047 && modele) {'),
  CR.includes("auFilDe(a.waId, { type: 'image', texte: TEXTE_DU_PLAN_AU_FIL, lienImage: PLAN_DE_LA_MAISON });"),
]);

/* ══ D. OPALE ════════════════════════════════════════════════════════ */
dit('Opale : la reservation qu elle pose, a qui ne connait pas la Maison, emporte le plan (par le code)', true,
  WA.includes('  if (!issue.silence && !secours && issue.posee && !connaitLeLieu) issue.plan = true;\n'));
dit('... le mot pose par le code au toucher d une place le dit', true,
  WA.includes("issue.texte = `C’est confirmé${virgule(appel)} : ${placeDite(p)}. La Maison vous attend.${connaitLeLieu ? '' : ` ${PLAN_QUI_SUIT}`}`;"));
dit('... et ses deux outils qui posent le lui disent', 2, WA.split("Aucun autre message de confirmation ne partira.${connaitLeLieu ? '' : ` ${CONSIGNE_DU_PLAN_QUI_SUIT}`}").length - 1);

/* ══ E. LE TRONE ═════════════════════════════════════════════════════ */
const EN = lis('src/shared/envois.ts');
const CQ = lis('src/shared/ce-qui-va-partir-pur.ts');
dit('le journal nomme la ligne, l ecran des modeles connait le modele', [true, true, true], [
  EN.includes("  | 'plan';") && EN.includes("plan: 'Le plan pour venir',"),
  CQ.includes("plan_pour_venir: { dit: 'Le plan pour venir',"),
  CQ.includes("plan: { dit: 'Le plan pour venir', modele: 'plan_pour_venir', sorte: 'rdv', raison: (l) => sonRdv(l) },"),
]);

console.log(`\n${vus - ko}/${vus} epreuves : le plan suit la reservation.`);
if (ko) process.exit(1);
