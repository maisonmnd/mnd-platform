/* LE DEVIS LISIBLE, EPROUVE - 1er decembre 2026 (La prochaine action, lot 4a, choix C12).
   `node scripts/verifie-le-devis-lisible.mjs` (et `--prouve`).

   Ce que le banc tient :
     A. l'etat refuse : sa date, qui l'a note, sa raison ; il ne se facture pas ;
        il se recopie en un brouillon neuf ; il n'est plus « le » devis de sa consultation ;
     B. « Planifier la seance » : la fenetre du rendez-vous s'ouvre remplie, la
        Maison choisit le jour ; plus aucun rendez-vous pose d'office a 09:00 ;
     C. la ligne de la visio (offerte, 0 F) et celle de la privee (deduite), a part ;
     D. le prix convenu : sur la ligne pour l'equipe, jamais sur le papier de la cliente ;
     E. la version envoyee gardee, lisible apres une modification ;
     F. `devisARelancer` : trois jours sans reponse ;
     G. la suite dite a la cliente, et les branchements des ecrans. */
import { readFileSync } from 'node:fs';
import type { Invoice, InvoiceLine } from '../src/shared/finance';
import { invoiceTotal } from '../src/shared/finance-pur';
import { pieceDeLaConsultation } from '../src/shared/devis-remis-pur';
import {
  changeDepuisLEnvoi, devisApresLaSeance, devisARelancer, dupliqueEnBrouillon, evaluationDite, figeLEnvoi, laSuiteDuDevis,
  ligneDeLaPrivee, ligneDeLaVisio, ligneDuCatalogue, lignesDites, marqueLaRelance, papierDuDevis, pieceTelleQuEnvoyee,
  prixConvenuDit, refuseLeDevis, refusDit, relanceDuDevisDue, remisesDuDevis, seanceAPlanifier, seanceDuDevis,
  prixDuDevisAuCarnet, seanceDuDevisAPoser, seFacture,
} from '../src/shared/devis-lisible-pur';

let ko = 0;
let n = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${JSON.stringify(obtenu).slice(0, 500)}`}`);
  if (!ok) console.log(`       attendu ${JSON.stringify(attendu).slice(0, 500)}`);
};
const lf = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const entre = (t: string, a: string, b: string) => { const i = t.indexOf(a); const j = t.indexOf(b, i + a.length); return i < 0 ? '' : t.slice(i, j < 0 ? undefined : j); };
const F = (x: number) => `${Math.round(x).toLocaleString('fr-FR').replace(/ | /g, ' ')} F`;

const L = (o: Partial<InvoiceLine> & { label: string; unitXof: number }): InvoiceLine => ({ id: `l-${o.label}`, qty: 1, discountPct: 0, ...o });
const D = (o: Partial<Invoice> = {}): Invoice => ({
  id: 'd1', branchId: 'b', kind: 'devis', number: 'MND-D-2026-0042', clientId: 'cl-1', date: '2026-11-28',
  lines: [L({ label: 'Défaire la zone', unitXof: 11000, serviceId: 'sv-def' }), L({ label: 'Reprendre les locks', unitXof: 22000, serviceId: 'sv-rep' })],
  globalDiscountPct: 0, theme: 'Aube', status: 'envoyée', remisLe: '2026-11-28T10:00:00.000Z', ...o,
});

/* ── A. L'ETAT REFUSE ─────────────────────────────────────────────────── */
const refus = refuseLeDevis(D(), '2026-12-01T09:30:00.000Z', 'Brice', '  trop cher   pour l instant ');
dit('A1 refuser : l etat, la date, qui, la raison detouree', { status: 'refusée', refus: { le: '2026-12-01T09:30:00.000Z', par: 'Brice', raison: 'trop cher pour l instant' } }, refus);
dit('A2 la raison est facultative', { status: 'refusée', refus: { le: 'q' } }, refuseLeDevis(D({ status: 'acceptée' }), 'q', '', '   '));
dit('A3 ni une facture, ni un brouillon jamais parti, ni un devis confirme ou paye', [null, null, null, null],
  [refuseLeDevis(D({ kind: 'facture' }), 'q'), refuseLeDevis(D({ status: 'brouillon' }), 'q'), refuseLeDevis(D({ status: 'confirmé' }), 'q'), refuseLeDevis(D({ status: 'payée' }), 'q')]);
dit('A4 estime et a valider se refusent aussi', ['refusée', 'refusée'], [refuseLeDevis(D({ status: 'estimé' }), 'q')?.status, refuseLeDevis(D({ status: 'à valider' }), 'q')?.status]);
dit('A5 un devis refuse ne se facture pas ; les autres oui ; une facture oui', [false, true, true],
  [seFacture(D({ status: 'refusée' })), seFacture(D({ status: 'acceptée' })), seFacture(D({ kind: 'facture', status: 'refusée' }))]);
dit('A6 le refus se dit', 'Refusé le 1er décembre par Brice · trop cher', refusDit({ refus: { le: '2026-12-01T09:30:00.000Z', par: 'Brice', raison: 'trop cher' } }));
const refuse = D({
  status: 'refusée', refus: { le: 'x' }, apptId: 'rdv-1', consultationId: 'cg-1', dossierId: 'dem-1', aValiderPar: 'cliente',
  envoye: { le: 'x', lines: [], globalDiscountPct: 0, totalXof: 0 }, remisPar: 'Yéman', relanceDuDevis: { le: 'x' },
  payments: [{ id: 'p', date: '2026-11-29', amountXof: 5000, method: 'Espèces' }], globalDiscountXof: 2000, discountLabel: 'Geste',
});
let k = 0;
const copie = dupliqueEnBrouillon(refuse, { id: 'd2', number: 'MND-D-2026-0050', date: '2026-12-01', creeeLe: 'c', idDeLigne: (i) => `nl-${i}-${k++}` });
dit('A7 la copie : un brouillon neuf, son numero, son jour, la trace de son origine', ['d2', 'MND-D-2026-0050', '2026-12-01', 'brouillon', 'devis', 'd1'],
  [copie.id, copie.number, copie.date, copie.status, copie.kind, copie.dupliqueDe]);
dit('A8 la copie ne porte ni refus, ni envoi, ni remise, ni rendez-vous, ni argent, ni relance', [undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined],
  [copie.refus, copie.envoye, copie.remisLe, copie.remisPar, copie.apptId, copie.payments, copie.relanceDuDevis, copie.aValiderPar]);
dit('A9 la copie garde la cliente, le dossier, la consultation, les remises et les lignes (ids neufs)', ['cl-1', 'dem-1', 'cg-1', 2000, 'Geste', ['Défaire la zone', 'Reprendre les locks'], true],
  [copie.clientId, copie.dossierId, copie.consultationId, copie.globalDiscountXof, copie.discountLabel, copie.lines.map((l) => l.label), copie.lines.every((l) => l.id.startsWith('nl-'))]);
dit('A10 un devis refuse n est plus « le » devis de sa consultation', ['d-vivant', undefined],
  [pieceDeLaConsultation([{ id: 'd-ref', date: '2026-11-30', consultationId: 'cg-1', status: 'refusée' }, { id: 'd-vivant', date: '2026-11-01', consultationId: 'cg-1', status: 'envoyée' }], 'cg-1')?.id,
    pieceDeLaConsultation([{ id: 'd-ref', date: '2026-11-30', consultationId: 'cg-1', status: 'refusée' }], 'cg-1')?.id]);

/* ── B. PLANIFIER LA SEANCE ───────────────────────────────────────────── */
const rdv = (o: { id: string; devisId?: string; note?: string; status?: string; clientId?: string }) => ({ clientId: 'cl-1', status: 'confirmé', ...o });
dit('B1 accepte sans seance : a planifier ; envoye : non ; confirme sans seance : a planifier', [true, false, true],
  [seanceAPlanifier(D({ status: 'acceptée' }), []), seanceAPlanifier(D({ status: 'envoyée' }), []), seanceAPlanifier(D({ status: 'confirmé' }), [])]);
dit('B2 une seance qui porte le devis la ferme ; annulee, elle se replanifie', [false, true],
  [seanceAPlanifier(D({ status: 'acceptée' }), [rdv({ id: 'r1', devisId: 'd1' })]), seanceAPlanifier(D({ status: 'acceptée' }), [rdv({ id: 'r1', devisId: 'd1', status: 'annulé' })])]);
dit('B3 la seance se lit aussi par apptId, et par la note des rendez-vous d avant', ['r2', 'r3'],
  [seanceDuDevis(D({ apptId: 'r2' }), [rdv({ id: 'r2' })])?.id, seanceDuDevis(D(), [rdv({ id: 'r3', note: 'Devis MND-D-2026-0042 confirmé, à planifier.' })])?.id]);
const enDirect = D({ status: 'confirmé', apptId: 'r-fauteuil', lienDuDevis: { jeton: 'j', creeLe: 'x', place: { jour: '2026-12-12', heure: '10:00' } } });
dit('B4 le devis en direct : le rendez-vous du fauteuil n est pas sa seance', [true, undefined, 'r-seance'],
  [seanceAPlanifier(enDirect, [rdv({ id: 'r-fauteuil', devisId: 'd1' })]), seanceDuDevis(enDirect, [rdv({ id: 'r-fauteuil' })])?.id, seanceDuDevis(enDirect, [rdv({ id: 'r-fauteuil', devisId: 'd1' }), rdv({ id: 'r-seance', devisId: 'd1' })])?.id]);
const accepte = D({ status: 'acceptée', globalDiscountXof: 15000, globalDiscountPct: 5, master: 'Expert', lines: [
  L({ label: 'Défaire la zone', unitXof: 11000, serviceId: 'sv-def', qty: 22 }), L({ label: 'Ancienne ligne', unitXof: 5000 }), L({ label: 'Ligne libre', unitXof: 3000 }),
  ligneDeLaVisio('v', '2026-11-29T10:00:00.000Z')] });
/* Le catalogue a aussi une prestation au nom de la visio : elle ne doit pas entrer dans la seance. */
const pose = seanceDuDevisAPoser(accepte, (nom) => (nom === 'Ancienne ligne' ? 'sv-ancienne' : nom.startsWith('Visio') ? 'sv-visio' : undefined));
dit('B5 la fenetre recoit la cliente, une prestation par ligne du catalogue (ni la visio ni la libre), le devis, ses remises', ['cl-1', ['sv-def', 'sv-ancienne'], 'd1', 5, 15000, 'Expert'],
  [pose.clientId, pose.serviceIds, pose.devisId, pose.discountPct, pose.discountXof, pose.master]);
dit('B6 ni jour ni heure : la Maison choisit ; la note nomme le devis et la ligne libre', [undefined, undefined, true, true],
  [pose.date, pose.time, pose.note.startsWith('Devis MND-D-2026-0042 accepté'), /ligne libre/.test(pose.note)]);
dit('B7 la place qu elle a choisie sur son telephone vient avec (devis en direct)', ['2026-12-12', '10:00'], [seanceDuDevisAPoser(enDirect, () => undefined).date, seanceDuDevisAPoser(enDirect, () => undefined).time]);
/* LE CARNET GARDE LE PRIX DU DEVIS (30 decembre 2026). */
dit('B7b la seance part au prix du devis, quantite comprise', { 'sv-def': 242000, 'sv-ancienne': 5000 }, pose.prixDuDevis);
{
  const confort = [
    L({ label: 'Creation', unitXof: 180000, serviceId: 'sv-crea' }),
    L({ label: 'Entretien', unitXof: 26000, serviceId: 'sv-ent', discountXof: 5000 }),
    L({ label: 'Sublimation', unitXof: 15000, serviceId: 'sv-sub', discountXof: 15000 }),
  ];
  dit('B7c l entretien d avance garde sa remise, le soin offert reste offert, la creation son prix',
    { prixDuDevis: { 'sv-crea': 180000, 'sv-ent': 26000, 'sv-sub': 15000 }, remisesLignes: [null, { xof: 5000 }, { pct: 100 }] },
    prixDuDevisAuCarnet(confort, ['sv-crea', 'sv-ent', 'sv-sub']));
  dit('B7d un soin pose deux fois le meme jour garde le Catalogue', {}, prixDuDevisAuCarnet([confort[1], confort[1]], ['sv-ent', 'sv-ent']));
  dit('B7e la fenetre du rendez-vous et la consultation le lisent', [true, true, true], [
    /prixFixes: \{ \.\.\.rdvClient\.prixFixes, \.\.\.initial\.prixDuDevis \}/.test(lf('src/apps/trone/routes/clients/_shared.tsx')),
    /!appt \? \(initial\?\.remisesLignes \?\? \[\]\)/.test(lf('src/apps/trone/routes/clients/_shared.tsx')),
    /\.\.\.prixDuDevisAuCarnet\(d\.lines\.filter/.test(lf('src/apps/trone/routes/clients/rubis/LaConsultation.tsx'))]);
}
dit('B8 la seance posee : la piece prend son rendez-vous et passe confirme ; le devis en direct garde son fauteuil', [{ status: 'confirmé', apptId: 'r9' }, { status: 'confirmé' }, { status: 'payée', apptId: 'r9' }],
  [devisApresLaSeance(D({ status: 'acceptée' }), 'r9'), devisApresLaSeance(enDirect, 'r9'), devisApresLaSeance(D({ status: 'payée' }), 'r9')]);

const fac = lf('src/apps/trone/routes/vente/Factures.tsx');
const partage = lf('src/apps/trone/routes/clients/_shared.tsx');
const conversion = entre(fac, 'const convertDevisToAppt = ', 'const {\n');
dit('B9 plus aucun rendez-vous pose d office : ni 09:00, ni rendez-vous ecrit au Carnet par la conversion', [false, false, false],
  [/time: '09:00'/.test(conversion), /appointmentsStore\.set\(\(prev\) => \[\.\.\.prev/.test(conversion), /estampilleLaPose\(/.test(conversion)]);
dit('B10 la conversion ouvre la fenetre du rendez-vous, remplie depuis le devis', [true, true, true], [
  /setSeanceDe\(\{ devisId: devis\.id, initial: seanceDuDevisAPoser\(devis,/.test(conversion),
  /<RdvModal initial=\{seanceDe\.initial\} title="Planifier la séance" onClose=\{finDeLaSeance\} \/>/.test(fac),
  /onClick=\{\(\) => planifierLaSeance\(selected\)\}>\n\s*Planifier la séance/.test(fac),
]);
dit('B11 la fenetre ecrit le devis sur le rendez-vous cree, et ses remises', [true, true, true], [
  /\.\.\.\(initial\?\.devisId \? \{ devisId: initial\.devisId \} : \{\}\),/.test(partage),
  /useState<number>\(appt\?\.discountPct \?\? initial\?\.discountPct \?\? 0\)/.test(partage),
  /useState<number>\(appt\?\.discountXof \?\? initial\?\.discountXof \?\? 0\)/.test(partage),
]);
dit('B12 « Planifier la seance » n apparait que si la seance est a planifier ; « Confirmer et creer » a disparu', [true, false],
  [/\{selected\.kind === 'devis' && seanceAPlanifier\(selected, appointments\) && \(/.test(fac), /Confirmer et créer le rendez-vous\n/.test(fac)]);
dit('B13 la fenetre refermee relie la seance a la piece', true, /const rdv = rendezVousDuDevis\(devis\);\n\s*if \(rdv\) \{\n\s*relieLaSeance\(devis, rdv\);/.test(fac));

/* ── C. LA VISIO, LA PRIVEE : A PART ──────────────────────────────────── */
const visio = ligneDeLaVisio('v1', '2026-11-29T10:00:00.000Z');
dit('C1 la visio : sa ligne, « Visio du 29 novembre », 0 F, jamais negative', ['Visio du 29 novembre', 0, 1, { sorte: 'visio', jour: '2026-11-29' }], [visio.label, visio.unitXof, visio.qty, visio.evaluation]);
dit('C2 la visio se dit « offerte · 0 F », a part du prix de l intervention', { couvre: 'L’évaluation, à part du prix de l’intervention', tarif: 'offerte', montant: '0 F', montantXof: 0 }, evaluationDite(visio, F));
const privee = ligneDeLaPrivee('p1', '2026-11-28', 15000);
dit('C3 la privee : sa ligne a 0 F en donnees, la deduction portee sur elle', ['Consultation privée du 28 novembre', 0, 15000], [privee.label, privee.unitXof, privee.evaluation?.deduiteXof]);
dit('C4 la privee se dit « deja reglee, deduite », moins son montant', { couvre: 'Déjà réglée, déduite de ce devis', tarif: '15 000 F', montant: '− 15 000 F', montantXof: -15000 }, evaluationDite(privee, F));
const avecPrivee = D({ lines: [...D().lines, privee], globalDiscountXof: 15000, discountLabel: 'Consultation privée, déduite' });
dit('C5 le total ne change pas : la remise nommee deduit, la ligne le dit', 18000, invoiceTotal(avecPrivee));
dit('C6 la deduction quitte le bloc des remises', { deduiteXof: 15000, francs: null }, remisesDuDevis(avecPrivee));
dit('C7 reunie a une autre remise, seule la part de la privee en sort', { deduiteXof: 15000, francs: { label: 'Geste', xof: 2000 } },
  remisesDuDevis({ ...avecPrivee, globalDiscountXof: 17000, discountLabel: 'Consultation privée, déduite · Geste' }));
dit('C8 sans ligne de la privee (un devis d avant), la remise reste dite comme avant', { deduiteXof: 0, francs: { label: 'Consultation privée, déduite', xof: 15000 } },
  remisesDuDevis({ ...avecPrivee, lines: D().lines }));
const papierBrut = {
  kind: 'devis', number: 'MND-D-2026-0042', lines: avecPrivee.lines.map((l) => ({ label: l.label, qty: l.qty, unit: F(l.unitXof), total: F(l.unitXof * l.qty) })),
  subtotal: F(33000), discount: `− ${F(15000)}`, remises: [{ label: 'Consultation privée, déduite', value: `− ${F(15000)}` }], total: F(18000), note: 'Le mot du maitre.',
};
const papier = papierDuDevis(papierBrut, avecPrivee, F);
dit('C9 le papier : la privee sur sa ligne, hors des remises, le sous-total egal aux lignes lues', [
  { label: 'Consultation privée du 28 novembre', qty: 1, unit: '15 000 F', total: '− 15 000 F', detail: ['Déjà réglée, déduite de ce devis'] }, [], '18 000 F', undefined, '18 000 F'],
  [papier.lines[2], papier.remises, papier.subtotal, papier.discount, papier.total]);
const papierVisio = papierDuDevis({ ...papierBrut, lines: [...papierBrut.lines.slice(0, 2), { label: visio.label, qty: 1, unit: '0 F', total: '0 F' }], remises: [], discount: undefined, subtotal: F(33000), total: F(33000) },
  D({ lines: [...D().lines, visio] }), F);
dit('C10 le papier : la visio « offerte », a part', { label: 'Visio du 29 novembre', qty: 1, unit: 'offerte', total: '0 F', detail: ['L’évaluation, à part du prix de l’intervention'] }, papierVisio.lines[2]);
const papierDeFacture = { ...papierBrut, kind: 'facture' };
dit('C11 une facture passe telle quelle', true, papierDuDevis(papierDeFacture, D({ kind: 'facture' }), F) === papierDeFacture);
dit('C12 l ecran de la cliente : la visio a part de l intervention', [['Défaire la zone', 'Reprendre les locks'], [{ nom: 'Visio du 29 novembre', couvre: 'L’évaluation, à part du prix de l’intervention', qty: 1, montant: 'offerte' }]],
  (() => { const r = lignesDites(D({ lines: [...D().lines, visio] }), F, () => ''); return [r.intervention.map((l) => l.nom), r.evaluation]; })());
dit('C13 l editeur pose la visio ou la privee depuis la consultation, et depuis le dossier', [true, true, true], [
  /lines: \[\.\.\.lignesDeLEstimation\(c\), \.\.\.\(deduction \? ligneDeSaPrivee\(c\) : ligneDeSaVisio\(c\.visio\?\.id, c\.visio\?\.debut\)\)\],/.test(fac),
  /lines: ligneDeSaVisio\(dos\?\.visioId\),/.test(fac),
  /const ev = evaluationDite\(l, argent\);\n\s*if \(ev\) \{/.test(fac),
]);

/* ── D. LE PRIX CONVENU ───────────────────────────────────────────────── */
const sv = { id: 'sv-ess', name: 'SÍNSIN™ Essentiel', priceXof: 18000, enClair: '  entretien   du reste ' };
const convenue = ligneDuCatalogue(sv, { id: 'x', prixConvenuXof: 15000 });
dit('D1 la ligne du catalogue : son identifiant, son nom tel quel, ce qu elle couvre, le prix convenu comme tarif', ['sv-ess', 'SÍNSIN™ Essentiel', 'entretien du reste', 15000, { xof: 15000, sansAccordXof: 18000 }],
  [convenue.serviceId, convenue.label, convenue.enClair, convenue.unitXof, convenue.prixConvenu]);
dit('D2 sans accord, le tarif du catalogue et aucune trace ; un accord egal au tarif ne se dit pas', [18000, undefined, 18000, undefined],
  [ligneDuCatalogue(sv, { id: 'x' }).unitXof, ligneDuCatalogue(sv, { id: 'x' }).prixConvenu, ligneDuCatalogue(sv, { id: 'x', prixConvenuXof: 18000 }).unitXof, ligneDuCatalogue(sv, { id: 'x', prixConvenuXof: 18000 }).prixConvenu]);
dit('D3 l equipe lit « au lieu de », et « pose sur sa fiche » quand la fiche ne garde pas la date', 'Prix convenu : 15 000 F au lieu de 18 000 F · posé sur sa fiche', prixConvenuDit(convenue, F));
dit('D4 avec sa date, qui, et sa raison quand elles sont connues', 'Prix convenu : 15 000 F au lieu de 18 000 F · fidèle depuis 2023 · posé le 4 sept. par la direction',
  prixConvenuDit(ligneDuCatalogue(sv, { id: 'x', prixConvenuXof: 15000, accord: { raison: 'fidèle depuis 2023', le: '2026-09-04', par: 'la direction' } }), F));
const papierConvenu = papierDuDevis({ ...papierBrut, lines: [{ label: 'SÍNSIN™ Essentiel (entretien du reste)', qty: 1, unit: F(15000), total: F(15000) }], remises: [], discount: undefined, subtotal: F(15000), total: F(15000) },
  D({ lines: [convenue] }), F);
dit('D5 la cliente lit le prix, pas la mecanique', [false, false, '15 000 F'], [/convenu/i.test(JSON.stringify(papierConvenu)), /18 000/.test(JSON.stringify(papierConvenu)), papierConvenu.lines[0].total]);
dit('D6 l editeur pose la ligne du catalogue sur un devis, avec le prix convenu de la fiche ; une facture garde l ancienne ligne', [true, true, true], [
  /if \(editing\?\.draft\.kind === 'devis'\) \{\n\s*const tete = editing\.draft\.forClientId \?\? editing\.draft\.clientId;/.test(fac),
  /ligneDuCatalogue\(svc, \{ id: `il-\$\{uid\(\)\}`, prixConvenuXof:/.test(fac),
  /patchLines\(\(ls\) => \[\.\.\.ls, ligneFacture\(svc\.name, svc\.priceXof\)\]\);/.test(fac),
]);
dit('D7 l equipe lit le prix convenu et la raison de l assistant sous la ligne ; ils quittent le papier imprime', [true, true, true, true], [
  /\{l\.prixConvenu && \(\n\s*<span className="trv-ligne-equipe trv-ligne-equipe--convenu">\{prixConvenuDit\(l, argent\)\}<\/span>/.test(fac),
  /\{l\.raison && \(\n\s*<span className="trv-ligne-equipe">L’assistant : \{l\.raison\}<\/span>/.test(fac),
  /\.\.\.\(l\.raison\?\.trim\(\) \? \{ raison: l\.raison\.trim\(\) \} : \{\}\),/.test(fac),
  /@media print \{\n\s*\.trv-equipe \{ display: none !important; \}/.test(lf('src/apps/trone/routes/vente/vente.css')),
]);

/* ── E. LA VERSION ENVOYEE ────────────────────────────────────────────── */
const neuf = D({ envoye: undefined });
const premier = figeLEnvoi(neuf, '2026-11-28T10:05:00.000Z', 'Yéman');
dit('E1 la premiere sortie fige ce qui part : lignes, remises, total, quand et qui', ['2026-11-28T10:05:00.000Z', 'Yéman', 33000, ['Défaire la zone', 'Reprendre les locks']],
  'envoye' in premier && premier.envoye ? [premier.envoye.le, premier.envoye.par, premier.envoye.totalXof, premier.envoye.lines.map((l) => l.label)] : null);
const parti = { ...neuf, ...premier } as Invoice;
dit('E2 une seconde sortie du meme devis ne reecrit rien', {}, figeLEnvoi(parti, 'plus tard'));
const modifie: Invoice = { ...parti, lines: [parti.lines[0], { ...parti.lines[1], unitXof: 25000 }] };
dit('E3 modifie apres l envoi : il le sait ; la version partie reste lisible, intacte', [false, true, 22000, 36000],
  [changeDepuisLEnvoi(parti), changeDepuisLEnvoi(modifie), pieceTelleQuEnvoyee(modifie)?.lines[1].unitXof, invoiceTotal(modifie)]);
dit('E4 la version partie se lit comme une piece, au total parti', 33000, invoiceTotal(pieceTelleQuEnvoyee(modifie)!));
dit('E4b deux tarifs echanges, meme total : il le sait aussi', true,
  changeDepuisLEnvoi({ ...parti, lines: [{ ...parti.lines[0], unitXof: 22000 }, { ...parti.lines[1], unitXof: 11000 }] }));
const renvoi = figeLEnvoi(modifie, '2026-11-30T08:00:00.000Z');
dit('E5 renvoye, c est la nouvelle version qui part', [36000, '2026-11-30T08:00:00.000Z'], 'envoye' in renvoi && renvoi.envoye ? [renvoi.envoye.totalXof, renvoi.envoye.le] : null);
dit('E6 la copie de la version ne bouge pas quand on modifie la piece', 22000, (() => { const e = (premier as { envoye: { lines: InvoiceLine[] } }).envoye; parti.lines[1].unitXof = 99999; return e.lines[1].unitXof; })());
dit('E7 ni une facture ni un devis refuse ne figent d envoi', [{}, {}], [figeLEnvoi(D({ kind: 'facture', envoye: undefined }), 'q'), figeLEnvoi(D({ status: 'refusée', envoye: undefined }), 'q')]);
dit('E8 chaque sortie fige : la remise, WhatsApp, le PDF, l impression ; l etat « envoyee » pose a la main aussi', [true, true, true, true, true], [
  /ecris: \(id, marque\) => setInvoices\(\(prev\) => prev\.map\(\(i\) => \(i\.id === id \? avecLaVersionQuiPart\(\{ \.\.\.i, \.\.\.marque \}\) : i\)\)\),/.test(fac),
  /figeLaSortie\(doc\);\n\s*if \(doc\.status === 'brouillon'\) patchSelected\(\{ status: 'envoyée' \}\);/.test(fac),
  /setWaHint\('PDF téléchargé\.'\);\n\s*figeLaSortie\(doc\);/.test(fac),
  /document\.body\.classList\.add\('trv-print-doc'\);\n\s*if \(selected\) figeLaSortie\(selected\);/.test(fac),
  /if \(sansRefus\.status === 'envoyée' && avant\?\.status !== 'envoyée' && !sansRefus\.envoye\) \{/.test(fac),
]);
dit('E9 Ma Couronne lit la version partie', true, /const parti = pieceTelleQuEnvoyee\(d\) \?\? d;/.test(lf('src/apps/couronne/Tabs.tsx')));

/* ── F. LA RELANCE ────────────────────────────────────────────────────── */
const T = (iso: string) => Date.parse(iso);
const envoye = D({ status: 'envoyée', remisLe: '2026-11-26T10:00:00.000Z', envoye: undefined });
dit('F1 envoye il y a deux jours : pas encore ; trois jours pile : a relancer', [false, true],
  [devisARelancer(envoye, T('2026-11-28T10:00:00.000Z')), devisARelancer(envoye, T('2026-11-29T10:00:00.000Z'))]);
dit('F2 l envoi fige compte plus tard que la remise', false, devisARelancer({ ...envoye, envoye: { le: '2026-11-28T09:00:00.000Z', lines: [], globalDiscountPct: 0, totalXof: 0 } }, T('2026-11-29T10:00:00.000Z')));
dit('F3 une relance faite repart pour trois jours', [false, true],
  [devisARelancer({ ...envoye, ...marqueLaRelance('2026-11-29T11:00:00.000Z', 'Brice') }, T('2026-12-01T10:00:00.000Z')), devisARelancer({ ...envoye, ...marqueLaRelance('2026-11-29T11:00:00.000Z') }, T('2026-12-02T11:00:00.000Z'))]);
dit('F4 ce qui n attend pas sa reponse ne se relance pas', [false, false, false, false, false],
  [devisARelancer({ ...envoye, status: 'acceptée' }, T('2026-12-10')), devisARelancer({ ...envoye, status: 'refusée' }, T('2026-12-10')), devisARelancer({ ...envoye, status: 'brouillon' }, T('2026-12-10')),
    devisARelancer({ ...envoye, kind: 'facture' }, T('2026-12-10')), devisARelancer({ ...envoye, boutique: { etat: 'a-preparer' } } as Invoice, T('2026-12-10'))]);
dit('F5 le devis ferme a valider par elle attend sa reponse ; a valider par la Maison, non', [true, false],
  [devisARelancer({ ...envoye, status: 'à valider', aValiderPar: 'cliente' }, T('2026-12-01')), devisARelancer({ ...envoye, status: 'à valider', aValiderPar: 'maison' }, T('2026-12-01'))]);
dit('F6 un devis sans instant d envoi part de son jour, a minuit a Cotonou', [false, true],
  [devisARelancer({ ...envoye, remisLe: undefined, date: '2026-11-26' }, T('2026-11-28T22:59:00.000Z')), devisARelancer({ ...envoye, remisLe: undefined, date: '2026-11-26' }, T('2026-11-28T23:00:00.000Z'))]);
dit('F7 la relance due dit depuis quand, l echeance, et s il a passe ses quinze jours', [{ depuis: '2026-11-26T10:00:00.000Z', echeance: '2026-11-29T10:00:00.000Z', perime: false }, true],
  [relanceDuDevisDue(envoye, T('2026-11-30T10:00:00.000Z')), relanceDuDevisDue(envoye, T('2026-12-14T10:00:00.000Z'))?.perime]);
dit('F8 le devis envoye offre « Relancer », qui pose la marque et ouvre sa conversation', [true, true], [
  /onClick=\{\(\) => relanceLeDevis\(selected\)\}/.test(fac),
  /marqueLaRelance\(new Date\(\)\.toISOString\(\), monNomFil\)/.test(fac),
]);

/* ── G. LA SUITE, ET LES BRANCHEMENTS ─────────────────────────────────── */
dit('G1 la suite, selon l etat, telle que le chemin reel la fait', [
  'C’est une estimation : le nombre exact de locks se confirme au fauteuil. La Maison vous confirme ensuite le prix ferme.',
  'Répondez « J’accepte » à la Maison sur WhatsApp, ou acceptez-le dans Ma Couronne : la Maison vous écrit ensuite pour fixer le jour de votre séance.',
  'Touchez le bouton ci-dessous, ou répondez « J’accepte » à la Maison sur WhatsApp : la Maison vous écrit ensuite pour fixer le jour de votre séance.',
  'La Maison vérifie votre devis. Elle vous écrit dès qu’il est confirmé.',
  'Vous avez accepté : la Maison vous écrit pour fixer le jour de votre séance.',
  'Votre séance est fixée : elle se lit dans Ma Couronne, à vos rendez-vous.',
  '', ''], [
  laSuiteDuDevis(D({ status: 'estimé' }), 'papier'), laSuiteDuDevis(D({ status: 'envoyée' }), 'papier'), laSuiteDuDevis(D({ status: 'envoyée' }), 'couronne'),
  laSuiteDuDevis(D({ status: 'à valider', aValiderPar: 'maison' }), 'papier'), laSuiteDuDevis(D({ status: 'acceptée' }), 'papier'), laSuiteDuDevis(D({ status: 'confirmé' }), 'couronne'),
  laSuiteDuDevis(D({ status: 'refusée' }), 'papier'), laSuiteDuDevis(D({ kind: 'facture' }), 'papier')]);
dit('G2 la suite s ecrit sous le mot du maitre, sur le papier du devis', 'Le mot du maitre.\nLa suite : Répondez « J’accepte » à la Maison sur WhatsApp, ou acceptez-le dans Ma Couronne : la Maison vous écrit ensuite pour fixer le jour de votre séance.', papier.note);
dit('G3 les adresses : nouveau devis d un dossier (cliente, dossier), une piece par son id ; le contexte de l ecran declare', [true, true, true, true], [
  /const dossierId = k === 'devis' \? params\.get\('dossier'\) \?\? '' : '';/.test(fac),
  /reste\.delete\('client'\); reste\.delete\('dossier'\);/.test(fac),
  /\.\.\.\(dossierId \? \{ dossierId \} : \{\}\),/.test(fac),
  /useDeclareLeContexte\(devisALEcran \? \{/.test(fac),
]);
dit('G4 l etat refuse est un etat du devis ; il se note, il ne se facture pas, il propose autre chose', [true, true, true, true], [
  /const ETATS_DU_DEVIS: Invoice\['status'\]\[\] = \['brouillon', 'estimé', 'à valider', 'envoyée', 'acceptée', 'confirmé', 'refusée'\];/.test(fac),
  /const patch = refuseLeDevis\(d, new Date\(\)\.toISOString\(\), monNomFil, raison\);/.test(fac),
  /\{selected\.kind === 'devis' \? \(seFacture\(selected\) &&/.test(fac),
  /onClick=\{\(\) => proposerAutreChose\(selected\)\}>\n\s*Proposer autre chose/.test(fac),
]);
dit('G5 le PDF du devis passe par son papier', true, /const buildPdfData = \(d: Invoice\): InvoicePdfData => papierDuDevis\(papierDeLaPiece\(d\), d, \(n\) => fmtMoney\(n, currency\)\);/.test(fac));

console.log(`\n${n - ko}/${n} contrôles tiennent.`);
if (ko > 0) { console.log(`${ko} ECHEC(S).`); process.exitCode = 1; }
