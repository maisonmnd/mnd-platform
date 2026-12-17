import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

/* LE CHOIX DU MOYEN, ÉPROUVÉ · 12 novembre 2026 (maquette DnRyTv95…).
   La règle vit dans src/shared/choix-du-moyen-pur.ts ; elle est pure. Le banc
   lit aussi la fenêtre Encaisser, les panneaux MTN et FedaPay et la lecture
   de la santé (texte).
   `--prouve` : chaque faute est remise une à une dans le vrai fichier (copie
   gardée, restauration dans un finally, empreintes comparées), et le banc
   doit crier à chacune. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

const PUR = 'src/shared/choix-du-moyen-pur.ts';
const ACTIONS = 'src/apps/trone/routes/clients/actions.tsx';
/* La vente de la Caisse, la seule qui encaisse (la fenêtre est retirée, Portes V7). */
const CAISSE = 'src/apps/trone/routes/vente/Caisse.tsx';
/* Les tuiles et les parts de la fenêtre, depuis le 3 décembre 2026 (P6). */
const PAIEMENT = 'src/shared/le-paiement-pur.ts';
const FEDA = 'src/apps/trone/routes/vente/MndPay.tsx';
const CLIENT = 'src/shared/mnd-pay.ts';
const MTN = 'src/apps/trone/routes/clients/PayerParMtnAuTrone.tsx';
const SANTE = 'src/apps/trone/routes/clients/sante-des-moyens.ts';
const PANNES = [
  /* La règle */
  /* La fenêtre « Encaisser le rituel » : sa règle d'avant (contre-relecture du 3 décembre 2026). */
  ['MoMoPay avant KkiaPay', PUR, "    return ['mtn', 'kkiapay', 'momopay'];", "    return ['mtn', 'momopay', 'kkiapay'];"],
  ['KkiaPay avant Payer par MTN', PUR, "    return ['mtn', 'kkiapay', 'momopay'];", "    return ['kkiapay', 'mtn', 'momopay'];"],
  ['FedaPay revient dans la voie (V7)', PUR, "    return ['mtn', 'kkiapay', 'momopay'];", "    return ['mtn', 'kkiapay', 'fedapay', 'tapgo', 'momopay'];"],
  ['MoMoPay avant KkiaPay pour Moov', PUR, "    if (m && !estUnNumeroMtn(m)) return ['kkiapay', 'momopay'];", "    if (m && !estUnNumeroMtn(m)) return ['momopay', 'kkiapay'];"],
  ['la fenetre prend l ordre du bloc', PUR, '  if (!o.bloc) {\n', '  if (false) {\n'],
  /* Le bloc « Le paiement » (P6, M02) : « Elle l'a déjà envoyé » juste après Payer par MTN. */
  ['Elle l a deja envoye apres KkiaPay dans le bloc', PUR, "  return ['mtn', 'momopay', 'kkiapay'];", "  return ['mtn', 'kkiapay', 'momopay'];"],
  ['KkiaPay avant Payer par MTN dans le bloc', PUR, "  return ['mtn', 'momopay', 'kkiapay'];", "  return ['kkiapay', 'mtn', 'momopay'];"],
  ['FedaPay revient dans la voie du bloc (V7)', PUR, "  return ['mtn', 'momopay', 'kkiapay'];", "  return ['mtn', 'momopay', 'kkiapay', 'fedapay', 'tapgo'];"],
  ['MTN avant KkiaPay pour Moov dans le bloc', PUR, "  if (m && !estUnNumeroMtn(m)) return ['kkiapay', 'momopay', 'mtn'];", "  if (m && !estUnNumeroMtn(m)) return ['mtn', 'kkiapay', 'momopay'];"],
  ['le bloc nomme MoMoPay comme la fenetre', PUR, "(o.bloc && r === 'momopay' ? RAIL_DU_MTN_NOTE : RAILS[r])", '(RAILS[r])'],
  ['la fenetre nomme MoMoPay comme le bloc', PUR, "(o.bloc && r === 'momopay' ? RAIL_DU_MTN_NOTE : RAILS[r])", "(r === 'momopay' ? RAIL_DU_MTN_NOTE : RAILS[r])"],
  ['la fenetre perd sa phrase pour un numero Moov', PUR, "          ? 'FedaPay ne répond pas, et son numéro n’est pas chez MTN : encaissez autrement (MoMoPay seulement si elle paie depuis un numéro MTN).'", "          ? 'Aucun moyen ne répond pour ce cas : encaissez en espèces, ou par un autre moyen.'"],
  ['KkiaPay pris par plusieurs parts', PUR, "    if (c.plusieursParts) return 'KkiaPay règle tout le reste en une seule fois';\n", ''],
  ['KkiaPay ferme reste propose', PUR, "    if (c.kkiapay && !c.kkiapay.ouvert) return c.kkiapay.pourquoi ?? 'KkiaPay ne répond pas';\n", ''],
  ['la part KkiaPay s encaisse d un bouton dans la vente', CAISSE, 'if (verrou || (optionServeur && !mndPay)) return;', 'if (verrou) return;'],
  ['un numero Moov commence par MTN', PUR, "    if (m && !estUnNumeroMtn(m)) return ['kkiapay', 'momopay'];\n", ''],
  ['un numero Moov commence par MTN dans le bloc', PUR, "  if (m && !estUnNumeroMtn(m)) return ['kkiapay', 'momopay', 'mtn'];\n", ''],
  ['la carte commence par le terminal', PUR, "  if (voie === 'carte') return ['tpeKkiapay', 'qrKkiapay', 'terminal'];", "  if (voie === 'carte') return ['terminal', 'tpeKkiapay', 'qrKkiapay'];"],
  ['le TPE KkiaPay en devise', PUR, "  if (r === 'tpeKkiapay' && c.enDevise) return 'le TPE KkiaPay ne prend que des francs';\n", ''],
  ['les frais KkiaPay au franc inferieur', PUR, '  return Math.ceil(Math.round(m * p * 100) / 10000);', '  return Math.floor(Math.round(m * p * 100) / 10000);'],
  ['la carte KkiaPay ecrite Carte seule (caisse Carte)', PUR, "export const MOYEN_CARTE_KKIAPAY = 'Carte · KkiaPay';", "export const MOYEN_CARTE_KKIAPAY = 'Carte';"],
  ['le plafond MTN oublie', PUR, "    if (c.montantXof > PLAFOND_MTN_XOF) return 'au-delà de 2 000 000 F';", ''],
  ['MTN pris par plusieurs parts', PUR, "    if (c.plusieursParts) return 'MTN règle tout le reste en une seule fois';", ''],
  ['MTN en devise', PUR, "    if (c.enDevise) return 'MTN ne prend que des francs';", ''],
  ['FedaPay pris deux fois', PUR, "    if (c.fedapayPris) return 'une autre part passe déjà par FedaPay';", ''],
  ['Tap & Go propose eteint', PUR, "    if (r === 'tapgo' && !c.tapGoOuvert) return 'Tap & Go n’est pas ouvert';", ''],
  ['un prestataire en panne reste propose', PUR, '    if (!s.ouvert || !s.repond) return', '    if (!s.ouvert) return'],
  ['un moyen ferme se dit en panne', PUR, '  const enPanne = prestataires.filter((p) => c.sante[p].ouvert && !c.sante[p].repond);', '  const enPanne = prestataires.filter((p) => !c.sante[p].ouvert || !c.sante[p].repond);'],
  ['le moyen touche a la main gagne meme en panne', PUR, '  const pris = c.aLaMain && libres.some((l) => l.rail === c.aLaMain) ? c.aLaMain : null;', '  const pris = c.aLaMain ?? null;'],
  ['MoMoPay propose a un numero Moov', PUR, "!(l.rail === 'momopay' && horsMtn)))?.rail ?? null;", 'true))?.rail ?? null;'],
  /* 1.2 (3 décembre 2026) : dans le bloc, « Elle l'a déjà envoyé » n'est jamais proposé d'office. */
  ['Elle l a deja envoye propose d office dans le bloc', PUR, "(bloc ? l.rail !== 'momopay' :", '(bloc ? true :'],
  ['la fenetre ne propose plus MoMoPay en secours', PUR, "(bloc ? l.rail !== 'momopay' :", "(true ? l.rail !== 'momopay' :"],
  ['la panne oubliee aussitot', PUR, 'export const PANNE_RETENUE_MS = 10 * 60_000;', 'export const PANNE_RETENUE_MS = 0;'],
  ['la sante relue toutes les dix minutes', PUR, 'export const RELECTURE_DE_LA_SANTE_MS = 60_000;', 'export const RELECTURE_DE_LA_SANTE_MS = 600_000;'],
  ['la fonction muette vaut une reponse', PUR, "  if (o.lecture === null) return { ouvert: true, repond: false, pourquoi: `${nom} ne répond pas` };", ''],
  ['MTN ferme par la direction reste propose', PUR, "  if (p === 'mtn' && o.lecture && o.lecture.ouvert === false) {", "  if (false) {"],
  ['FedaPay eteint reste propose', PUR, "  if (p === 'fedapay' && o.allume === false) return", "  if (false) return"],
  ['hors ligne, tout repond', PUR, '  if (!o.enLigne) return { ouvert: true, repond: false, pourquoi: HORS_LIGNE };', ''],
  ['hors ligne se dit deux fois, comme une panne', PUR, '    : raisons.includes(HORS_LIGNE)\n', '    : false\n'],
  /* « deux pannes au singulier » est retirée (V7) : FedaPay hors de toute voie, aucune voie ne porte plus deux prestataires ; le pluriel ne s'atteint plus. */
  ['une panne qui dure change de depuis', PUR, '  if (avant && maintenantMs - avant.le < PANNE_RETENUE_MS) return { depuis: avant.depuis, le: maintenantMs };', ''],
  ['un refus 4xx compte pour une panne', PUR, '  return typeof o.status === \'number\' && (o.status === 0 || o.status >= 500);', "  return typeof o.status === 'number';"],
  ['une coupure du poste compte pour une panne', PUR, '  if (o.horsLigne) return false;', ''],
  ['l heure dite en UTC', PUR, '  const d = new Date(ms + 60 * 60_000);', '  const d = new Date(ms);'],
  /* La fenêtre Encaisser */
  ['la fenetre revient (V7)', ACTIONS, 'export function emettreLaPieceDuRituelRegle(', 'export function PayAppointmentModal() { return null; }\nexport function emettreLaPieceDuRituelRegle('],
  ['FedaPay revient sous Mobile money dans les actions (V7)', ACTIONS, 'export function emettreLaPieceDuRituelRegle(', 'const MOYENS_FEDAPAY_MOBILE = [];\nvoid MOYENS_FEDAPAY_MOBILE;\nexport function emettreLaPieceDuRituelRegle('],
  ['la vente ne lit plus la regle du bloc', CAISSE, 'railsDuServeur, bloc: true,', 'railsDuServeur,'],
  ['la panne MTN n est plus signalee', CAISSE, "onPanne={() => signaleUnePanne('mtn')}", 'onPanne={() => undefined}'],
  ['la panne FedaPay n est plus signalee', CAISSE, "onPanne={() => signaleUnePanne('fedapay')}", 'onPanne={() => undefined}'],
  ['Mobile money offert en devise', PAIEMENT, "return TUILES_VUES.filter((t) => (t.id !== 'mobile' || !o.enDevise)", 'return TUILES_VUES.filter((t) => (true'],
  ['le panneau FedaPay de la vente ne suit plus Tap & Go', CAISSE, "moyenDeDepart={tapGoChoisi ? 'tapgo' : 'mtn'}", "moyenDeDepart={'mtn'}"],
  ['la capture lue repart de la regle', PAIEMENT, "aLaMain: 'momopay' as const } : {};", '} : {};'],
  ['KkiaPay du Trone sans son panneau dans la vente', CAISSE, '<PayerParKkiapayAuTrone', '<KkiapayRetire'],
  /* Les panneaux et la santé */
  ['FedaPay en panne se tait', FEDA, '      if (r.panne) p.onPanne?.();\n', ''],
  ['le panneau FedaPay change de moyen en pleine demande', FEDA, '    if (p.moyenDeDepart && !demandeId) setMoyen(p.moyenDeDepart);', '    if (p.moyenDeDepart) setMoyen(p.moyenDeDepart);'],
  ['un 502 de FedaPay n est pas une panne', CLIENT, "...(estUnePanneDeFedaPay(error) ? { panne: true } : {})", '...({})'],
  ['MTN indisponible se tait', MTN, '        if (PANNES_MTN.has(code)) onPanne?.();\n', ''],
  ['une demande MTN sans reponse libere la part', MTN, "etat.k === 'attente' || etat.k === 'a-poser' || etat.k === 'delai' || etat.k === 'recu' || etat.k === 'a-rapprocher';", "etat.k === 'attente';"],
  ['la sante relue meme ecran cache', SANTE, "if (document.visibilityState === 'visible') void relisLaSante();", 'void relisLaSante();'],
  ['deux lectures a la fois', SANTE, '  if (enCours) return enCours;\n', ''],
  ['[C] la vente ne relit plus la sante', CAISSE, "const santeDesMoyens = useLaSanteDesMoyens(vue === 'vente' && enLigne, mndOn);", 'const santeDesMoyens = { mtn: { ouvert: true, repond: true }, fedapay: { ouvert: true, repond: true } };'],
  ['[C] la vente relit la sante hors de la vente', CAISSE, "useLaSanteDesMoyens(vue === 'vente' && enLigne, mndOn)", 'useLaSanteDesMoyens(true, mndOn)'],
  ['la fonction MTN muette vaut ouverte', SANTE, "const mtn: LectureDuPrestataire = m ? { pret: m.pret === true, ouvert: m.ouverte === true, le } : null;", 'const mtn: LectureDuPrestataire = { pret: true, ouvert: true, le };'],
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

const dossier = path.join(racine, 'node_modules/.cache', `verifie-le-choix-du-moyen-${process.pid}`);
const sortie = path.join(dossier, 'harnais.mjs');
mkdirSync(dossier, { recursive: true });
try {
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-le-choix-du-moyen.harnais.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: sortie,
    logLevel: 'error',
    loader: { '.css': 'empty' },
  });
  await import(pathToFileURL(sortie).href);
} finally {
  rmSync(dossier, { recursive: true, force: true });
}
