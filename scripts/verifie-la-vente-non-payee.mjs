/* LA VENTE LIBRE EN NON PAYÉ, ET SA VENTE AU COMPTE MA COURONNE — 19 décembre 2026.
   Lance : node scripts/verifie-la-vente-non-payee.mjs

   « quand j'effectue une vente de produit directement dans la caisse je veux
   la possibilité d'enregistrer la facture en non payé et réclamer l'argent par
   le lien de règlement en envoyant la facture. Je veux aussi faire apparaitre
   ses ventes là sur le compte Ma Couronne. » (Yéman)

   Banc de CABLAGE, comme les autres : la source est lue, commentaires ôtés.
   Il n'écrit rien et ne lit aucune donnée. */
import { readFileSync } from 'node:fs';
import path from 'node:path';

const racine = path.resolve(import.meta.dirname, '..');
const lire = (rel) => readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
const sansCommentaires = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const CAISSE = 'src/apps/trone/routes/vente/Caisse.tsx';
const CSS = 'src/apps/trone/routes/vente/vente.css';
const TABS = 'src/apps/couronne/Tabs.tsx';

let ko = 0;
const dit = (nom, attendu, obtenu) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko += 1; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom} -> ${JSON.stringify(obtenu)}`);
  if (!ok) console.log(`       attendu ${JSON.stringify(attendu)}`);
};

const c = sansCommentaires(lire(CAISSE));
const css = sansCommentaires(lire(CSS));
const tabs = sansCommentaires(lire(TABS));

dit('la Caisse a le troisième geste, « non payé », sans toucher aux deux autres',
  true,
  c.includes('const checkout = async (mndPay?: DemandeMndPay, partiel = false, nonPaye = false) => {')
  && c.includes('const venteNonPayee = nonPaye && !mndPay && !partiel;'));

dit('la vente non payée est la vente libre seule, avec une cliente et une fiche',
  true,
  c.includes('const nonPayeVisible = genre === \'panier\' && !apptToSettle && !rituelChoisi && !resteDePiece && !genreV5')
  && c.includes('const nonPayePossible = nonPayeVisible && !!posClient && !occupe && !fxOnEff && posAvoir === 0')
  && c.includes('parts.length === 0 && pourboire === 0 && devisMissing.length === 0 && ticket.acompteXof === 0 && !pieceEmise;')
  && c.includes('if (apptToSettle || rituelChoisi || resteDePiece || genreV5 || verrou || pieceEmise || !posClient'));

dit('aucun argent n\'entre : la pièce naît « envoyée », sans versement ni caisse',
  true,
  c.includes("status: venteNonPayee ? 'envoyée' : 'payée',")
  && c.includes('...(venteNonPayee ? {} : {')
  && c.includes('const versements: InvoicePayment[] = venteNonPayee ? [] : [')
  && c.includes('if (caisseANaitre && !mndPay && pay && !venteNonPayee) cashboxesStore.set((prev) => poseLaCaisse(prev, caisseANaitre));'));

dit('le stock et la vente suivent le même chemin que la vente libre payée', true,
  c.includes('venteGamme(l.key.slice(2), l.qty, inv.number, dateVente, branch.id, { pieceId: inv.id })')
  && c.includes('const vendus = lines.filter((l) => l.kind === \'product\');'));

dit('la facture non payée part sur son WhatsApp avec le lien de règlement',
  true,
  c.includes('const partie = await attendreLaPieceAuServeur(inv.id);')
  && c.includes('const dit = await envoiDeLaPiece.aRegler(inv.id, dateVente, { memePasse: true });'));

dit('deux mains, bureau et téléphone, pour le même geste ; le titre dit les raisons',
  2,
  (c.match(/data-caisse="enregistrer-non-paye"/g) ?? []).length);
dit('le bouton appelle bien le troisième chemin', 2, (c.match(/onClick=\{\(\) => void checkout\(undefined, false, true\)\}/g) ?? []).length);
dit('l\'écran de réussite dit « Facture non payée »', true,
  c.includes("{reussite.nonPaye ? 'Facture non payée' : 'Encaissé'}"));
dit('la CSS donne sa place au bouton, sans prendre celle d\'Encaisser', [true, true],
  [css.includes('.trv-ticket__nonpaye {'), css.includes('.trv-totalbar__nonpaye {')]);

dit('Ma Couronne reconnaît une vente directe de la Caisse (facture hors RDV, hors contrat, hors Boutique)',
  true,
  tabs.includes('function estVenteDirecteDeLaCaisse(o: Invoice): boolean {')
  && tabs.includes("return o.kind === 'facture' && !o.apptId && !o.subId && !(o as Invoice & { boutique?: unknown }).boutique;"));
dit('« Mes commandes » la montre', true,
  tabs.includes('estCommandeBoutique(i) || (i.kind === \'devis\' && lisibleParElle(i)) || estVenteDirecteDeLaCaisse(i)'));
dit('elle s\'y lit « À régler » tant qu\'elle doit, « Réglée » une fois payée', [true, true],
  [tabs.includes("if (!b && estVenteDirecteDeLaCaisse(o)) {"), tabs.includes("if (o.status === 'payée') return { label: 'Réglée', cls: 'mc-stchip--ok' };") && tabs.includes("return { label: 'À régler', cls: 'mc-stchip--wait' };")]);

console.log(ko === 0 ? '\nTout tient.' : `\n${ko} constat(s) en échec.`);
