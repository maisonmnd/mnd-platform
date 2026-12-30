/* RUBIS, ÉPROUVÉ — `node scripts/verifie-rubis.mjs`.

   Trois étages, trois gardes :

   1. LE PONT (rubis-catalogue-pur) : chaque ligne que Rubis propose vient du
      Catalogue, au prix que le Trône calcule. Une fiche retirée ne casse rien.
   2. LE MOTEUR (rubis-vue-pur) : il rend tous ses écrans, quelle que soit la
      tête, le bilan, l'issue ; et l'argent qu'il montre se tient (les lignes
      font le total, le total moins la remise fait le net).
   3. LES EFFETS (rubis-effets-pur) : ce que la consultation écrit au Trône.
      Le total de la pièce est celui de l'écran AU FRANC PRÈS ; rien n'est
      promis qui n'existe pas ; la séance ne prend que les lignes du jour.
   4. L'ENTRÉE DEPUIS SON RENDEZ-VOUS DU JOUR (lot 4a) : elle s'assoit comme
      au toucher de sa carte (le même geste, `asseoirLaCliente`), le
      brouillon de celle d'avant gardé ; le Carnet et la fiche du rendez-vous
      y mènent, le jour même.
   5. LES TROIS PRIX AU CATALOGUE (lot 4b) : volumineux, fins et forfait de
      cheveux naturels se lisent sur leur fiche dès qu'elle existe ; « Garder
      pour toutes » l'écrit ; le réglage SQL pose ces trois fiches-là.
   6. LES RÈGLES DU DEVIS (lot 4c) : la page dit ce que le moteur applique,
      avec ses nombres à lui, les prix du Catalogue et les frais posés.
   7. LA SUR MESURE À LA MAIN (lot 5) : « 4 » la montre ; en ajustant, on y
      cherche n'importe quelle ligne du Catalogue ou de la Gamme ; faite à la
      main, elle part toujours ; la pièce du devis la relie à sa fiche.

   Le moteur lui-même est comparé à la maquette validée, écran par écran, par
   un oracle hors dépôt (8 000 rendus). Ce banc-ci garde ce qui se voit d'ici :
   il tourne sur un catalogue INVENTÉ et des têtes inventées (« Mme K. »). */
import { readFileSync } from 'node:fs';
import { CIBLES_DE_RUBIS, ETAT_INITIAL, LOCKS_PAR_PAQUET, REMISE_SANS_LA_DIRECTION_PCT, asseoirLaCliente, vueRubis, type ClienteRubis, type ContexteRubis, type DonneesRubis, type EtatRubis } from '../src/shared/rubis-vue-pur';
import { BLOCS_COMMUNS_RUBIS, FICHES_RUBIS } from '../src/shared/rubis-fiches-pur';
import {
  CLES_INCLUSES_DE_RUBIS, FICHES_DES_PRIX_PROPRES, LIGNES_DE_RUBIS, PRIX_PROPRES_DE_RUBIS, cleDeLaFiche, compteDeLaFiche, compteDeLaRepriseVoulue, ficheDeLaCle, lignesDeRubis, lignesLibresDeRubis,
  type FicheLue, type LongueurDeRubis, type ProduitLu,
} from '../src/shared/rubis-catalogue-pur';
import {
  bilanDeRubis, clienteDeRubis, etatDuDevis, ficheApresRubis, heureDite, lignesDuDevis, motDuBilan, noteDeRubis, noteDuDevis,
  prochainNumeroDeConsultation, rangDuDevis, regardPrisParLeDevis, remisesDuDevisDeRubis, seanceDesLignes, suiteQuiSeDit,
  ACOMPTE_DE_RUBIS_PCT, tauxDAcompteDeRubis, empreinteDe, etapeDuTelephone, idDeLaProposition, lienApresLeTrone, marqueDeLOffre, offreDeRubis, offreMarquee, offrePortee, rangDeLaProposition,
  REGARD_DU_BILAN, type FaitsDeRubis, venuesPoseesDuDevis,
  aPayerPourLaProposition, papierDeLaProposition, pieceDeLaProposition, propositionsAArchiver, titreDeLaProposition, nomDuFichierDeLaProposition } from '../src/shared/rubis-effets-pur';
import {
  acompteAttendu, lignesDuChoix, lignesDuModele, pageDuDevisEnDirect, totalDeLOffre, totalDeLaPieceDuDevis, type OffreDuDevis,
} from '../src/shared/devis-en-direct';
import { invoiceTotal, ligneNetXof } from '../src/shared/finance-pur';
import { acompteDemandeDuDevis, acompteDuDevis, tauxDAcompteDuDevis } from '../src/shared/devis-de-la-cliente-pur';
import type { Invoice } from '../src/shared/finance';
import { seanceDuDevisAPoser } from '../src/shared/devis-lisible-pur';
import { LIBELLE_DE_LA_CONSULTATION_DEDUITE } from '../src/shared/devis-remis-pur';
import { DEVISE_COMPLETE, signeLeMessage } from '../src/shared/identite';
import { splitNotes } from '../src/apps/trone/routes/clients/consultNotes';
import { reglesDuDevis, rythmesProposes } from '../src/shared/regles-du-devis-pur';
import { regimeTarifaire } from '../src/shared/pricing';

let ko = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom} → ${JSON.stringify(obtenu)}`);
  if (!ok) console.log(`       attendu ${JSON.stringify(attendu)}`);
};

/* ══ UN CATALOGUE INVENTÉ ════════════════════════════════════════════
   Mêmes clés que le vrai (c'est par elles que Rubis reconnaît une fiche),
   prix inventés. Les forfaits disent ce qu'ils contiennent, semaine par
   semaine, comme les fiches du Catalogue. */
const PRODUITS_INVENTES = ['8vx6ngqybx', '770avpghh7', 'pr-vapo-hydra-mist-350-ml', 'ypz4xlx087', 'prod-trousse-mnd', 'pr-cheveux-naturels', 'pr-bonnet-en-soie-l', 'pr-bonnet-silk-xl'];
const FORFAITS: Record<string, [string, number, number][]> = {
  'ATL·II·VEN·MC': [['PLT·05·ESS·C', 0, 0], ['PLT·20·C', 0, 0], ['ATL·II·L', 0, 0], ['sv-gbeji-sublimation', 0, 0], ['PLT·05·SIG·C', 4, 0], ['ATL·II·L', 4, 0], ['PLT·30·C', 8, 0], ['PLT·05·SIG·C', 8, 0], ['ATL·II·L', 8, 0], ['PLT·05·ESS·C', 12, 1], ['PLT·10·M', 12, 0], ['ATL·II·L', 12, 0]],
  'SOI·SOWA·P': [['SUP·02·L', 0, 0], ['1740l5ysxj', 0, 0], ['PLT·05·ESS·C', 0, 0], ['sv-sowa-controle', 1, 0]],
  'SOI·SOWA·C': [['SUP·02·L', 0, 0], ['1740l5ysxj', 0, 0], ['PLT·05·ESS·C', 0, 0], ['PLT·10·L', 0, 0], ['SOI·SOWA·J7', 1, 0]],
  'sv-forfait-gbeji-fidelite': [['PLT·05·ESS·C', 0, 0], ['ATL·II·L', 0, 0]],
  'FFT·II·01': [['PLT·05·ESS·C', 0, 0], ['PLT·20·C', 0, 0], ['ATL·II·E', 0, 0], ['PLT·05·ESS·C', 4, 0], ['ATL·II·E', 4, 0], ['PLT·10·M', 6, 0], ['PLT·05·ESS·C', 10, 0], ['ATL·II·E', 10, 0], ['sv-retouches-post-reprise', 12, 0]],
  'ATL·II·VEN·X': [['PLT·05·ESS·C', 0, 0], ['sv-retouches-post-reprise', 0, 0]],
  'ATL·II·VEN·M': [['PLT·05·SIG·C', 0, 0], ['ATL·II·L', 0, 0], ['sv-gbeji-sublimation', 0, 0], ['PLT·05·SIG·C', 8, 0], ['PLT·30·C', 8, 1], ['PLT·05·ESS·C', 12, 1], ['PLT·10·M', 12, 0], ['ATL·II·L', 12, 0]],
  'FFT·I·01': [['ATL·I·VEK', 0, 0], ['prod-trousse-mnd', 0, 0], ['sv-plt-50-ret-r-c', 3, 0], ['ATL·II·E', 6, 0]],
  'FFT·I·02': [['ATL·I·VEK', 0, 0], ['ATL·II·VEN·E', 6, 0], ['ATL·II·VEN·E', 12, 0], ['ATL·II·VEN·E', 18, 0]],
  'PLT·40·CUR': [['PLT·40·M', 0, 0], ['PLT·40·M', 3, 0], ['PLT·40·M', 6, 0]],
  'PLT·60·PC·M': [['PLT·40·M', 0, 0], ['PLT·10·M', 2, 0], ['PLT·20·C', 4, 0]],
  'PLT·60·CL·C': [['ATL·III·COU·C', 0, 0], ['ATL·III·LUM·C', 0, 0]],
  'PLT·60·WD·C': [['PLT·20·C', 0, 0], ['PLT·10·M', 0, 0]],
};
type Fiche = FicheLue & { prixInvente: number; minutes: number };
const clesDesFiches = Object.keys(LIGNES_DE_RUBIS).filter((k) => !PRIX_PROPRES_DE_RUBIS[k] && !PRODUITS_INVENTES.includes(k)).concat(CLES_INCLUSES_DE_RUBIS);
const fichesInventees: Fiche[] = clesDesFiches.map((cle, i) => ({
  /* une fiche sur deux se reconnaît à son code, l'autre à son identifiant : les deux chemins sont pris */
  id: cle.includes('·') ? `sv-invente-${i}` : cle,
  ...(cle.includes('·') ? { code: cle } : {}),
  name: LIGNES_DE_RUBIS[cle]?.[1] ?? `Fiche incluse ${i}`,
  categoryId: 'cat-inventee',
  prixInvente: 6000 + 1500 * (i % 17),
  minutes: 30 + 15 * (i % 6),
  ...(FORFAITS[cle] ? { forfaitRemisePct: 10 } : {}),
  ...(cle === 'PLT·40·CUR' || cle === 'PLT·30·CUR' ? { sessions: 3 } : {}),
}));
const idDeLaCle = (cle: string) => fichesInventees.find((f) => f.code === cle || f.id === cle)?.id ?? cle;
for (const f of fichesInventees) {
  const inc = FORFAITS[f.code ?? f.id];
  if (inc) (f as { includes?: FicheLue['includes'] }).includes = inc.map(([cle, semaine, offert]) => (
    PRODUITS_INVENTES.includes(cle)
      ? { serviceId: '', productId: cle, afterWeeks: semaine, ...(offert ? { offert: true } : {}) }
      : { serviceId: idDeLaCle(cle), afterWeeks: semaine, ...(offert ? { offert: true } : {}) }
  ));
}
type Produit = ProduitLu & { stock: number };
const produitsInventes: Produit[] = PRODUITS_INVENTES.map((id, i) => ({ id, name: LIGNES_DE_RUBIS[id][1], priceXof: 2000 + 1000 * i, stock: i % 3 === 0 ? 0 : 4 + i }));
const COEF: Record<LongueurDeRubis, number> = { court: 1, 'mi-long': 1.25, long: 1.5 };
const lignes = (fiches: readonly Fiche[] = fichesInventees, produits: readonly Produit[] = produitsInventes) => lignesDeRubis<Fiche, Produit>({
  fiches, produits,
  prix: (f, lg) => Math.round((f.prixInvente * COEF[lg]) / 500) * 500,
  duree: (f, lg) => Math.round((f.minutes * COEF[lg]) / 15) * 15,
  stock: (p) => p.stock,
});
const donnees = (L = lignes()): DonneesRubis => ({ L, C: BLOCS_COMMUNS_RUBIS as DonneesRubis['C'], F: FICHES_RUBIS as DonneesRubis['F'] });

/* ══ 1 · LE PONT ═════════════════════════════════════════════════════ */
const L0 = lignes();
dit('le pont rend toutes les lignes de Rubis', Object.keys(LIGNES_DE_RUBIS).length, Object.keys(L0).length);
dit('… chiffrées par longueur, au prix du Trône', [6000, 7500, 9000], L0['PLT·05·ESS·C'].p);
dit('… un produit porte son prix et son stock', { t: 'p', p: 2000, st: 0 }, { t: L0['8vx6ngqybx'].t, p: L0['8vx6ngqybx'].p, st: L0['8vx6ngqybx'].st });
dit('… les trois prix de Yéman, en attendant leur fiche', [15000, 10000, 13500], [L0['OPT·VOL'].p, L0['OPT·FIN'].p, L0['NAT·FOR'].p]);
dit('… un forfait dit ce qu il contient, sous les clés du moteur', [['PLT·40·M', 0, 0], ['PLT·40·M', 3, 0], ['PLT·40·M', 6, 0]], L0['PLT·40·CUR'].inc);
dit('… et ses séances', 3, L0['PLT·40·CUR'].se);
dit('… l Essai se déduit de la création', 1, L0['SUP·30'].ded);
dit('une fiche retirée du Catalogue : la ligne n existe plus', false, 'PLT·20·C' in lignes(fichesInventees.filter((f) => f.code !== 'PLT·20·C')));
{
  const vive = fichesInventees.find((f) => f.code === 'PLT·10·M') as Fiche;
  const archivee: Fiche = { ...vive, id: 'sv-archivee', archived: true, prixInvente: 1 };
  dit('deux fiches du même code : la vivante passe devant l archivée', vive.id, ficheDeLaCle('PLT·10·M', [archivee, ...fichesInventees])?.id);
  dit('la clé d une fiche est celle que Rubis connaît', 'PLT·10·M', cleDeLaFiche(vive, fichesInventees));
  dit('… une fiche inconnue garde son identifiant', 'sv-ailleurs', cleDeLaFiche({ id: 'sv-ailleurs', code: 'AIL·01', name: 'Ailleurs' }, fichesInventees));
}

/* ══ 2 · LE MOTEUR ═══════════════════════════════════════════════════ */
const MAINTENANT = new Date(2026, 11, 18, 10, 0).getTime();
const AUJOURDHUI = '2026-12-18';
const tetes: ClienteRubis[] = [
  clienteDeRubis({ id: 'c-k', nom: 'Mme K.', civ: 'Madame K.', locks: 136, longueur: 'mi-long', comptages: [{ iso: '2025-03-10', locks: 128, cm: 14 }, { iso: '2026-10-02', locks: 136, cm: 22 }], venues: ['2025-03-10', '2026-02-11', '2026-08-20', '2026-10-02'], heureDuJour: '10:00', motDuJour: 'Reprendre mes racines.', dernierBilan: { jour: '2026-08-20', jauges: [{ nom: 'Cuir chevelu', valeur: 4 }, { nom: 'Hydratation', valeur: 2 }] }, dernierAchat: { nom: 'Vapo Hydra Mist 350 ml', jour: '2026-08-20' }, vapoVieux: true, promo: { code: 'ECLAT15-A7K', pct: 15, j: 1, h: '14 h' } }, AUJOURDHUI),
  clienteDeRubis({ id: 'c-t', nom: 'Mme T.', civ: 'Madame T.', locks: 210, longueur: 'long', comptages: [{ iso: '2026-05-04', locks: 210, cm: 31 }], venues: ['2026-05-04'], heureDuJour: '11:30', devisEnAttente: 1 }, AUJOURDHUI),
  clienteDeRubis({ id: 'c-a', nom: 'M. A.', civ: 'Monsieur A.', locksDeclarees: 120, venues: [], heureDuJour: '15:00' }, AUJOURDHUI),
] as unknown as ClienteRubis[];
const PLACES = [{ d: new Date(2026, 11, 21, 12), h: '10 h', iso: '2026-12-21', heure: '10:00' }, { d: new Date(2026, 11, 23, 12), h: '14 h', iso: '2026-12-23', heure: '14:00' }, { d: new Date(2026, 11, 28, 12), h: '10 h', iso: '2026-12-28', heure: '10:00' }];
const contexte = (o: Partial<ContexteRubis> = {}): ContexteRubis => ({
  maintenant: MAINTENANT, pose: () => {}, clientes: tetes, cleNouvelle: 'nouvelle', numero: 'MND-BC-2026-0001', devise: DEVISE_COMPLETE, ouiAuDevis: true,
  ferme: (d) => d.getDay() === 0,
  places: () => PLACES,
  lisLeCode: (code, cl) => (code === 'ECLAT15A7K' ? { promo: { code: 'ECLAT15-A7K', pct: 15, j: 1, h: '14 h' }, aElle: !!cl && cl.cle === 'c-k' } : null),
  ...o,
});
const rend = (etat: EtatRubis, D = donnees(), ctx = contexte()) => vueRubis({ ...ETAT_INITIAL, ...etat }, D, ctx);
const faitsDe = (etat: EtatRubis, D = donnees(), ctx = contexte()): FaitsDeRubis => rend(etat, D, ctx).aEcrire as FaitsDeRubis;

const RICHE = { jauge_cuir: 2, jauge_racines: 2, jauge_hydratation: 2, jauge_densite: 1, lavage_qui: 'La Maison', lavage_maison: 'Signature', hydra_chez_elle: ['Rien'], cuir_signes: ['Pellicules', 'Poux'], rythme_choisi: '4 semaines', f2_objectif: 'Hydratation', f2_casse: 'Oui', f2_rituel: 'Oui', f2_nuit: 'Rien', f3_pointes: 'Cassées', f3_fusions: 'Nombreuses', f3_elasticite: 1, f3_uniformite: 2, f3_amincissement: 'Marqué', f4_touchees: 90, f4_zones: ['Racines', 'Pointes'], f4_solidite: 2, f4_couleur: 'Décoloration', f4_nat: 'Paquet entier', f4_meches: 5, f5_reprise: 'Signature', f5_style: 'Couleur', f5_reassort: ['Vapo Hydra', 'Trousse MND'], f5_abonnement: 'Oui', f1_hesite: 'Oui', f1_deja: 'À défaire', f1_volume: 'Volumineux', f1_longueur_voulue: 'Plus longues', f1_nat: 'Forfait', f1_natl: 40, f1_attentes: ['Être suivie', 'Apprendre', 'En privé'], f1_budget: 'Moins de 25 000', meche_cm: 25, lavage_sait: 'Non' };
const MOYEN = { lavage_qui: 'Elle-même', lavage_rythme: 'Plus rare', lavage_sait: 'Non', jauge_hydratation: 3, jauge_cuir: 3, hydra_chez_elle: ['Autre brume'], rythme_choisi: '8 semaines', f2_objectif: 'Assainir', f4_touchees: 10, f5_reprise: 'Aucune', f5_style: 'Coiffure', f1_volume: 'Fins', f1_budget: '35 000 à 45 000' };
const SUITES: EtatRubis[] = [{}, { issue: 'choisit', choix: 1, date: 1 }, { issue: 'choisit', choix: 0, date: 0 }, { issue: 'reflechit' }, { issue: 'plus_tard', motif: 0 }, { issue: 'plus_tard', motif: 2 }, { issue: 'refuse' }, { issue: 'refuse', motif: 0 }];
const balayage = function* (): Generator<EtatRubis> {
  for (const client of [null, 'c-k', 'c-t', 'c-a', 'nouvelle']) for (const bilan of [null, 0, 1, 2, 3, 4]) for (const [locks, longueur] of [[null, null], [30, 0], [136, 1], [351, 2], [700, 2]] as const)
    for (const rep of [{}, RICHE, MOYEN]) for (const temps of [0, 1, 2, 3, 4]) for (const suite of temps >= 2 ? SUITES : [{}])
      yield { client, bilan, locks, longueur, rep, temps, ...suite };
};

let rendus = 0; let devisVus = 0; const defauts: string[] = [];
const note = (quoi: string, etat: EtatRubis) => { if (defauts.length < 8) defauts.push(`${quoi} · ${JSON.stringify(etat).slice(0, 220)}`); };
/* « VÈKPÈ™ Extensions » est le nom que Yéman a donné à sa fiche (30 décembre 2026) : lui seul passe. */
const INTERDITS = /(?<!VÈKPÈ™ )extension|faux cheveux|\bsalon\b/i;
const chainesDe = (x: unknown, vues: string[] = []): string[] => {
  if (typeof x === 'string') vues.push(x);
  else if (Array.isArray(x)) x.forEach((y) => chainesDe(y, vues));
  else if (x && typeof x === 'object' && !(x instanceof Date)) Object.values(x).forEach((y) => chainesDe(y, vues));
  return vues;
};
for (const etat of balayage()) {
  let v: ReturnType<typeof rend>;
  try { v = rend(etat); rendus++; } catch (e) { note(`le moteur casse : ${(e as Error).message}`, etat); continue; }
  const f = v.aEcrire as FaitsDeRubis;
  /* Les mots de la cliente (23 décembre 2026) : l'hydratation et le lavage se disent en clair, jamais par un code de la marque. */
  const codesDeLaMarque = [...f.doc.hydratation, ...f.doc.lavage].map((x) => x.t).filter((t) => /™|KLƆKLƆ|DÀNDÀN/.test(t));
  if (codesDeLaMarque.length) note(`un code de la marque dans l'hydratation ou le lavage : ${codesDeLaMarque.join(' · ')}`, etat);
  if (f.aDevis && f.propositions.length) {
    devisVus++;
    if (f.propositions.length < 2 || f.propositions.length > 4) note(`${f.propositions.length} proposition(s)`, etat);
    for (const p of f.propositions) {
      const somme = p.lignes.reduce((s, l) => s + (l.deduit ? 0 : l.xof), 0);
      if (somme !== p.total) note(`${p.nom} : les lignes font ${somme}, le total ${p.total}`, etat);
      if (p.total - p.remise !== p.net) note(`${p.nom} : ${p.total} − ${p.remise} ≠ ${p.net}`, etat);
    }
  }
  /* Les mots dits à la cliente : jamais « extension », « faux cheveux », « salon ». */
  const mots = chainesDe({ doc: f.doc, messageDevis: f.messageDevis, messageRelance: f.messageRelance, propositions: f.propositions.map((p) => p.lignes.map((l) => [l.nom, l.clair, l.dit])) });
  const fautif = mots.find((m) => INTERDITS.test(m));
  if (fautif) note(`un mot interdit : « ${fautif.slice(0, 80)} »`, etat);
}
console.log(`     (${rendus} écrans rendus, ${devisVus} devis relus)`);
dit('le moteur rend tous ses écrans, l argent se tient, aucun mot interdit', [], defauts);

/* Une ligne retirée du Catalogue : le moteur ne casse jamais, quelle que soit la ligne. */
{
  const casses: string[] = [];
  const quelques: EtatRubis[] = [];
  for (const bilan of [0, 1, 2, 3, 4]) for (const rep of [RICHE, MOYEN]) for (const temps of [2, 3, 4]) quelques.push({ client: 'c-k', bilan, locks: 136, longueur: 1, rep, temps, issue: 'choisit', choix: 1, date: 0 });
  for (const cle of Object.keys(L0)) {
    const { [cle]: _retiree, ...reste } = L0;
    const D = donnees(reste);
    for (const etat of quelques) { try { rend(etat, D); } catch (e) { casses.push(`${cle} : ${(e as Error).message}`); break; } }
  }
  dit('chaque ligne retirée tour à tour : rien ne casse', [], casses.slice(0, 5));
  const vide = donnees({});
  let tient = true;
  for (const etat of quelques) { try { rend(etat, vide); } catch { tient = false; } }
  dit('… ni un Catalogue vide', true, tient);
}
/* Aucune place libre : l'écran tient, et rien n'est posé. */
{
  const sans = contexte({ places: () => [] });
  let tient = true; let place: unknown = 'non lu';
  for (const temps of [2, 3, 4]) { try { place = (rend({ client: 'c-k', bilan: 4, locks: 136, longueur: 1, rep: RICHE, temps, issue: 'choisit', choix: 1, date: 1 }, donnees(), sans).aEcrire as FaitsDeRubis).place; } catch { tient = false; } }
  dit('aucune place libre : l écran tient, aucune place n est posée', [true, null], [tient, place]);
}

/* ══ 3 · LES EFFETS ══════════════════════════════════════════════════ */
const argent = (n: number) => `${n} F`;
const SUIVI: EtatRubis = { client: 'c-k', bilan: 4, locks: 136, longueur: 1, rep: { ...RICHE, rythme_choisi: '8 semaines' }, horizon: 'trimestre', temps: 3 };
const choisi = faitsDe({ ...SUIVI, issue: 'choisit', choix: 1, date: 1 });
const reflechit = faitsDe({ ...SUIVI, issue: 'reflechit' });
const nonPrix = faitsDe({ ...SUIVI, issue: 'plus_tard', motif: 0 });
const nonAutre = faitsDe({ ...SUIVI, issue: 'plus_tard', motif: 2 });
const pasFini = faitsDe({ ...SUIVI, temps: 2 });
const ailleurs = faitsDe({ ...SUIVI, issue: 'plus_tard', motif: 5 });

/* ── Quelle proposition devient le devis, et dans quel état ── */
dit('avant la suite : rien à écrire', [null, null], [rangDuDevis(pasFini), etatDuDevis(pasFini)]);
dit('elle choisit : son choix devient le devis, accepté', [1, 'acceptée'], [rangDuDevis(choisi), etatDuDevis(choisi)]);
dit('elle réfléchit : la conseillée, envoyée', [reflechit.conseillee, 'envoyée'], [rangDuDevis(reflechit), etatDuDevis(reflechit)]);
dit('non pour le prix : la moins chère, envoyée (une relance)', [0, 'envoyée'], [rangDuDevis(nonPrix), etatDuDevis(nonPrix)]);
dit('elle va ailleurs : la pièce reste, refusée, personne ne relance', [ailleurs.conseillee, 'refusée', false], [rangDuDevis(ailleurs), etatDuDevis(ailleurs), ailleurs.relance]);

/* ── ELLE REFUSE : LA DÉCISION FINALE (26 décembre 2026) ──
   « La cliente a refusé le devis : me permettre de clôturer avec une décision
   finale » (Yéman). « Pas pour l'instant · Le prix » relançait toujours. */
{
  const refus = faitsDe({ ...SUIVI, issue: 'refuse' });
  const refusPrix = faitsDe({ ...SUIVI, issue: 'refuse', motif: 0 });
  const ecran = rend({ ...SUIVI, temps: 2, issue: 'refuse' }) as unknown as { issues: { t: string }[]; iRefuse: boolean; iPlusTard: boolean; motifs: { t: string }[]; motifDit: string; ecrits: { k: string; v: string }[] };
  const ecranPrix = rend({ ...SUIVI, temps: 2, issue: 'refuse', motif: 0 }) as unknown as typeof ecran;
  dit('quatre décisions à l écran, la dernière : « Elle refuse »', ['Elle choisit', 'Elle réfléchit', 'Pas pour l’instant', 'Elle refuse'], ecran.issues.map((x) => x.t));
  dit('elle refuse, un toucher : la suite est posée sans motif, et rien ne relance', [true, 'refuse', '', false], [refus.faite, refus.issue, refus.motif, refus.relance]);
  dit('… le devis est la conseillée, refusée', [refus.conseillee, 'refusée'], [rangDuDevis(refus), etatDuDevis(refus)]);
  dit('… elle refuse pour le prix : la moins chère, refusée, toujours sans relance (« Pas pour l instant · Le prix » relance, lui)', [0, 'refusée', false, 'Le prix', true], [rangDuDevis(refusPrix), etatDuDevis(refusPrix), refusPrix.relance, refusPrix.motif, nonPrix.relance]);
  dit('… l écran le dit : « Devis refusé. Aucune relance. », le motif en option', [true, true, false, true], [ecran.iRefuse, /^Devis refusé\. Aucune relance\. Le motif/.test(ecran.motifDit), ecran.iPlusTard, ecranPrix.motifDit === 'Devis refusé. Aucune relance.']);
  dit('… quatre motifs seulement : « En parler » et « Plus tard » ne sont pas un non', ['Le prix', 'La date', 'Un doute', 'Ailleurs'], ecran.motifs.map((x) => x.t));
  dit('… ce qui s écrit : le devis refusé, aucune ligne « Relance »', [true, false, 'Le prix.'], [ecran.ecrits.some((x) => x.k === 'Devis' && /refusé, sans relance/.test(x.v)), ecran.ecrits.some((x) => x.k === 'Relance'), ecranPrix.ecrits.find((x) => x.k === 'Motif')?.v ?? '']);
  dit('… la note de la fiche le dit, avec son motif', [true, true], [noteDeRubis(refus, 'ce jour', argent).includes('→ Elle refuse le devis'), noteDeRubis(refusPrix, 'ce jour', argent).includes('→ Elle refuse le devis : Le prix')]);
  dit('… le mot du bilan ne propose plus rien', 'Bonjour Madame K., votre bilan est prêt : il vous attend dans Ma Couronne.', motDuBilan(refusPrix, argent));
}

/* ── LA PIÈCE DIT LE MÊME FRANC QUE L'ÉCRAN ── */
let numeroDeLigne = 0;
const cible = (cle: string) => {
  const produit = produitsInventes.find((x) => x.id === cle);
  if (produit) return { produitId: produit.id, nom: produit.name };
  const f = ficheDeLaCle(cle, fichesInventees);
  return f ? { serviceId: f.id, nom: f.name } : undefined;
};
const pieceDe = (f: FaitsDeRubis): Invoice | null => {
  const rang = rangDuDevis(f);
  if (rang == null) return null;
  const rem = remisesDuDevisDeRubis(f, rang);
  const lines = lignesDuDevis(f.propositions[rang], { cible, id: () => `l${++numeroDeLigne}`, consultationDeduite: rem.consultationDeduite, jour: AUJOURDHUI });
  return {
    id: 'd-1', branchId: 'br', kind: 'devis', number: 'MND-D-2026-0001', clientId: 'c-k', date: AUJOURDHUI, lines,
    globalDiscountPct: 0, globalDiscountXof: rem.globalDiscountXof ?? 0, discountLabel: rem.discountLabel ?? '', theme: 'Aube', status: 'envoyée',
  } as Invoice;
};
{
  const faux: string[] = []; let pieces = 0; let avecRemise = 0; let avecConsultation = 0;
  for (const base of balayage()) {
    if ((base.temps as number) < 3 || !base.issue) continue;
    for (const plus of [{}, { koko: true }, { rem: 'ECLAT15-A7K' }, { koko: true, rem: '10 %' }, { rem: '5000' }] as EtatRubis[]) {
      const f = faitsDe({ ...base, ...plus });
      const p = pieceDe(f);
      if (!p) continue;
      pieces++;
      const rang = rangDuDevis(f) as number;
      const attendu = f.issue === 'choisit' ? f.aPayer : f.propositions[rang].net;
      if (f.propositions[rang].remise > 0) avecRemise++;
      if (f.issue === 'choisit' && f.consultationDeduite > 0) avecConsultation++;
      if (invoiceTotal(p) !== attendu && faux.length < 5) faux.push(`${invoiceTotal(p)} au lieu de ${attendu} · ${JSON.stringify({ ...base, ...plus }).slice(0, 200)}`);
      /* L'acompte montré est le taux du devis (30 % sans rien poser) de ce qu'elle doit, à la formule de sa page. */
      if (f.issue === 'choisit' && f.acompte !== Math.round((f.aPayer * tauxDAcompteDeRubis(f)) / 100) && faux.length < 5) faux.push(`acompte ${f.acompte} pour ${f.aPayer}`);
    }
  }
  console.log(`     (${pieces} pièces composées, ${avecRemise} avec une remise, ${avecConsultation} avec la consultation déduite)`);
  dit('le total de la pièce est celui de l écran, au franc près, partout', [], faux);
  dit('… et les trois cas sont bien passés (remise, code, consultation)', [true, true, true], [pieces > 500, avecRemise > 50, avecConsultation > 50]);
}

/* ── La consultation réglée : lue au Catalogue, déduite une fois ── */
{
  const CREATION: EtatRubis = { client: 'c-a', bilan: 0, locks: 120, longueur: 0, rep: {}, temps: 3, issue: 'choisit', choix: 0, date: 0, koko: true };
  const duCatalogue = faitsDe(CREATION, donnees(), contexte({ consultation: (fid) => (fid === 'f1' ? 12000 : 7000) }));
  dit('la consultation réglée prend le prix du Catalogue', 12000, duCatalogue.consultationDeduite);
  dit('… une fiche absente du Catalogue : rien à déduire', 0, faitsDe(CREATION, donnees(), contexte({ consultation: () => 0 })).consultationDeduite);
  const p = pieceDe(duCatalogue) as Invoice;
  dit('… la pièce la nomme, et porte sa ligne à 0 F', [true, 12000, 0], [(p.discountLabel ?? '').includes(LIBELLE_DE_LA_CONSULTATION_DEDUITE), p.lines.reduce((s, l) => s + (l.evaluation?.deduiteXof ?? 0), 0), p.lines.filter((l) => l.evaluation).reduce((s, l) => s + l.unitXof, 0)]);
  dit('… elle ne se déduit que du devis choisi', 0, remisesDuDevisDeRubis({ ...duCatalogue, issue: 'reflechit', choix: null }, 0).consultationDeduite);
  dit('chaque bilan sait quelle consultation il déduit', ['sv-koko-ori', 'sv-koko-bilan', 'sv-koko-bilan', 'sv-koko-sui', null], ['f1', 'f2', 'f3', 'f4', 'f5'].map((k) => REGARD_DU_BILAN[k] ?? null));
  const rdvs = [
    { id: 'r-vieux', clientId: 'c-a', date: '2026-10-01', status: 'honoré', serviceIds: ['sv-koko-ori'] },
    { id: 'r-pris', clientId: 'c-a', date: '2026-12-10', status: 'honoré', serviceIds: ['sv-koko-ori'], deduitSur: 'ailleurs' },
    { id: 'r-annule', clientId: 'c-a', date: '2026-12-17', status: 'annulé', serviceIds: ['sv-koko-ori'] },
    { id: 'r-autre', clientId: 'c-k', date: '2026-12-18', status: 'confirmé', serviceIds: ['sv-koko-ori'] },
    { id: 'r-soin', clientId: 'c-a', date: '2026-12-18', status: 'confirmé', serviceIds: ['sv-atl-ii-e'] },
    { id: 'r-du-jour', clientId: 'c-a', date: '2026-12-18', status: 'confirmé', serviceIds: ['sv-koko-ori'] },
  ];
  dit('le Regard que le devis consomme : le sien, du jour, encore libre', 'r-du-jour', regardPrisParLeDevis(rdvs, { clientId: 'c-a', aujourdhui: AUJOURDHUI }));
  dit('… aucun : ni trop vieux, ni déjà pris, ni annulé, ni d une autre', null, regardPrisParLeDevis(rdvs.filter((r) => r.id !== 'r-du-jour'), { clientId: 'c-a', aujourdhui: AUJOURDHUI }));
}

/* ── Les lignes : le Catalogue, la semaine, la séance ── */
{
  const p = pieceDe(choisi) as Invoice;
  const plusTard = p.lines.filter((l) => (l.semaine ?? 0) > 0);
  console.log(`     (${p.lines.length} lignes, dont ${plusTard.length} à une venue d après)`);
  dit('chaque ligne vient du Catalogue ou de la Gamme', [], p.lines.filter((l) => !l.serviceId && !l.produitId && !l.evaluation).map((l) => l.label));
  dit('un trimestre : des lignes portent leur semaine', true, plusTard.length > 0);
  const duJour = seanceDesLignes(p.lines);
  const duJourSeulement = p.lines.filter((l) => !((l.semaine ?? 0) > 0)).map((l) => l.serviceId);
  dit('la séance ne prend que les lignes du jour', [], duJour.filter((id) => !duJourSeulement.includes(id)));
  dit('… comme la pose du devis au Carnet la lit', [...new Set(seanceDuDevisAPoser(p, () => undefined).serviceIds)].sort(), [...duJour].sort());
  dit('… ni la ligne de la consultation, ni une ligne sans prestation', ['a'], seanceDesLignes([{ serviceId: 'a' }, { serviceId: 'a' }, { serviceId: 'b', semaine: 4 }, { serviceId: 'c', evaluation: { sorte: 'privee' } }, {}]));
  dit('la note du devis dit ses autres propositions', true, noteDuDevis(choisi, 1, argent).includes(choisi.propositions[0].nom) && noteDuDevis(choisi, 1, argent).includes(`${choisi.propositions[2].net} F`));
}

/* ── La fiche ── */
{
  dit('la fiche apprend ses locks, sa longueur, son rythme', { locks: 136, cm: 25, longueur: 'mi-long', rythmeSemaines: 8 }, ficheApresRubis(choisi));
  const creation = faitsDe({ client: 'c-a', bilan: 0, locks: 120, longueur: 0, rep: {}, temps: 3, issue: 'reflechit' });
  dit('une création ne compte pas ses locks : elles sont prévues', [null, 0, null], [ficheApresRubis(creation).locks, ficheApresRubis(creation).cm, ficheApresRubis(creation).longueur]);
  const texte = noteDeRubis(choisi, '18 décembre 2026', argent);
  const lue = splitNotes(`Préfère le matin.\n\n${texte}`);
  dit('ses réponses se rangent dans le format des consultations', ['Préfère le matin.', 1, choisi.court, '18 décembre 2026'], [lue.free, lue.blocks.length, lue.blocks[0]?.name, lue.blocks[0]?.date]);
  dit('… une question, une réponse, jamais vide', [true, true], [(lue.blocks[0]?.qa.length ?? 0) >= 5, (lue.blocks[0]?.qa ?? []).every((x) => !!x.q && !!x.a)]);
  dit('… et la suite dit son choix', true, (lue.blocks[0]?.qa ?? []).some((x) => x.q === 'Suite' && x.a.includes(choisi.propositions[1].nom)));
}

/* ── Le bilan : la forme du registre, et aucune promesse en l'air ── */
{
  const b = bilanDeRubis(choisi, { branchId: 'br', clientId: 'c-k', numero: 'MND-BC-2026-0001', jour: AUJOURDHUI, praticien: 'Maître inventé', devisRemis: true });
  dit('le bilan prend la forme du registre', ['MND-BC-2026-0001', AUJOURDHUI, `Consultation · ${choisi.court}`, 'Maître inventé'], [b.numero, b.remisLe, b.prestation, b.praticien]);
  dit('… ses jauges vont de 1 à 5', true, b.jauges.length > 0 && b.jauges.every((j) => j.valeur >= 1 && j.valeur <= 5 && !!j.nom));
  const promesses = /Place tenue|D’un toucher|24 h/;
  const tous = [choisi, reflechit, nonPrix, ailleurs].map((f) => bilanDeRubis(f, { branchId: 'br', clientId: 'c-k', numero: 'n', jour: AUJOURDHUI, devisRemis: false }));
  dit('… il ne promet ni place tenue, ni réponse d un toucher', [], tous.map((x) => x.resume ?? '').filter((r) => promesses.test(r)));
  dit('… ni des propositions dans Ma Couronne quand le devis n y est pas', [false, true], [
    (bilanDeRubis(nonPrix, { branchId: 'br', clientId: 'c-k', numero: 'n', jour: AUJOURDHUI, devisRemis: false }).resume ?? '').includes('Gardées dans Ma Couronne'),
    (bilanDeRubis(nonPrix, { branchId: 'br', clientId: 'c-k', numero: 'n', jour: AUJOURDHUI, devisRemis: true }).resume ?? '').includes('Gardées dans Ma Couronne'),
  ]);
  dit('la suite qui se dit : seulement ce qui existe', ['Votre séance', 'Votre bilan'], suiteQuiSeDit(choisi.doc.suite, { devisRemis: false }).map((x) => x.k));

  /* Sa séance ne se dit que posée au Carnet : la place montrée à l'écran n'est pas tenue. */
  const posee = { jour: 'mercredi 23 décembre', heure: '14 h', iso: '2026-12-23' };
  dit('sa séance : aucune au Carnet, la ligne tombe', ['Votre bilan'], suiteQuiSeDit(choisi.doc.suite, { devisRemis: false, seance: null }).map((x) => x.k));
  dit('… posée, elle prend le jour et l heure du Carnet', 'Mercredi 23 décembre · 14 h',
    suiteQuiSeDit(choisi.doc.suite, { devisRemis: false, seance: posee }).find((x) => x.k === 'Votre séance')?.v);
  dit('… un rendez-vous sans jour ni heure ne se dit pas', ['Votre bilan'], suiteQuiSeDit(choisi.doc.suite, { devisRemis: false, seance: { jour: '', heure: '' } }).map((x) => x.k));
  const fiche = { branchId: 'br', clientId: 'c-k', numero: 'n', jour: AUJOURDHUI, devisRemis: true };
  dit('le bilan rangé ne dit pas une séance qui n est pas posée', [false, false, true], [
    (bilanDeRubis(choisi, fiche).resume ?? '').includes('Votre séance'),
    (bilanDeRubis(choisi, { ...fiche, seance: null }).resume ?? '').includes('Votre séance'),
    (bilanDeRubis(choisi, { ...fiche, seance: posee }).resume ?? '').includes('Votre séance : Mercredi 23 décembre · 14 h'),
  ]);
  const montree = choisi.doc.suite.find((x) => x.k === 'Votre séance')?.v ?? '';
  dit('… ni la place montrée à l écran', [true, []], [montree.length > 4, [bilanDeRubis(choisi, fiche), bilanDeRubis(choisi, { ...fiche, seance: null })].map((x) => x.resume ?? '').filter((r) => r.includes(montree))]);
  const memeJour = { jour: 'le jour de sa place', heure: '14 h', iso: choisi.place?.iso ?? '' };
  const autreJour = { jour: 'mercredi 30 décembre', heure: '14 h', iso: '2026-12-30' };
  dit('sa prochaine visite en date ne se dit que si la séance est posée ce jour-là', [true, undefined, undefined, choisi.doc.prochaine], [
    !!choisi.place?.iso && choisi.place.iso !== autreJour.iso,
    bilanDeRubis(choisi, fiche).prochaineVisite,
    bilanDeRubis(choisi, { ...fiche, seance: autreJour }).prochaineVisite,
    bilanDeRubis(choisi, { ...fiche, seance: memeJour }).prochaineVisite,
  ]);
  dit('… sans place, « Dans N semaines » reste', true, [reflechit, nonPrix, ailleurs].every((f) => !!f.place || bilanDeRubis(f, fiche).prochaineVisite === f.doc.prochaine));

  /* ══ LE PROGRAMME LIT LE CARNET (23 décembre 2026) ═══════════════════
     « Samedi pour le défaisage, lundi pour la création, la Retouche comprise
     le 8 janvier. » Une venue posée au Carnet dit son jour et son heure ;
     sans elle, la date calculée reste. */
  {
    const sansCarnet = rend({ ...SUIVI, issue: 'choisit', choix: 1, date: 1 });
    const venues = (sansCarnet.docVenues as { w: number; date: string; sous: string; etat: string; titre: string }[]);
    const premiere = venues.find((x) => x.w > 0);
    dit('le programme a une venue d après à dater', true, !!premiere);
    if (premiere) {
      const posees = [{ semaine: 0, iso: '2026-12-26', heure: '10 h 30' }, { semaine: premiere.w, iso: '2026-12-28', heure: '10 h 30' }, { semaine: 0, iso: '2027-01-08', heure: '9 h', retouche: true }];
      const avec = rend({ ...SUIVI, issue: 'choisit', choix: 1, date: 1 }, donnees(), contexte({ venuesPosees: posees }));
      const v2 = (avec.docVenues as { w: number; date: string; sous: string; etat: string; quand: string; titre: string }[]);
      const laMeme = v2.find((x) => x.w === premiere.w);
      dit('… posée au Carnet, la venue prend son jour, son heure et « Réservée »', ['28 déc.', 'Lundi · 10 h 30', 'Réservée', 'lun. 28 déc. · 10 h 30'], [laMeme?.date, laMeme?.sous, laMeme?.etat, laMeme?.quand]);
      dit('… les autres venues gardent leur date calculée', venues.filter((x) => x.w !== premiere.w).map((x) => [x.w, x.date, x.etat]), v2.filter((x) => x.w !== premiere.w && !/Retouche/.test(x.titre)).map((x) => [x.w, x.date, x.etat]));
      const retouche = v2.find((x) => /Retouche/.test(x.titre));
      dit('… la Retouche posée prend son jour, et reste comprise', retouche ? ['8 janv.', 'Vendredi · 9 h', retouche.etat === 'Comprise' ? 'Comprise' : 'Au devis'] : 'pas de Retouche', retouche ? [retouche.date, retouche.sous, retouche.etat] : 'pas de Retouche');
      const se = avec.docSeance as { date: string; sous: string; etat: string };
      dit('… la séance posée un autre jour que la place dit le jour du Carnet', ['26 déc.', 'Samedi · 10 h 30', 'Réservée'], [se.date, se.sous, se.etat]);
      const dv = ((avec.docVersements || []) as { d: string; t: string }[]);
      dit('… et son versement, comme celui de la venue posée, suit le Carnet', true, dv.every((x) => (x.t !== 'Votre séance' || x.d === '26 déc.') && (x.t !== laMeme?.titre || x.d === '28 déc.')));
      const seSans = sansCarnet.docSeance as { date: string };
      dit('… sans Carnet, la place choisie reste', true, !!seSans.date && seSans.date !== '26 déc.');
      const fAvec = avec.aEcrire as FaitsDeRubis;
      dit('… la prochaine visite du bilan dit le jour posé', true, fAvec.doc.prochaine.startsWith('Lun. 28 déc. · 10 h 30'));
      const tordue = rend({ ...SUIVI, issue: 'choisit', choix: 1, date: 1 }, donnees(), contexte({ venuesPosees: [{ semaine: premiere.w, iso: 'demain', heure: '' }] }));
      dit('… une venue sans jour lisible ne change rien', [premiere.date, premiere.sous], [(tordue.docVenues as typeof v2).find((x) => x.w === premiere.w)?.date, (tordue.docVenues as typeof v2).find((x) => x.w === premiere.w)?.sous]);
    }
    /* Une création : sa Retouche comprise est au programme ; posée au Carnet, elle prend son jour. */
    const CREA: EtatRubis = { client: 'c-a', bilan: 0, locks: 120, longueur: 0, rep: {}, temps: 3, issue: 'choisit', choix: 0, date: 1 };
    const creaSans = rend(CREA);
    const retoucheCalculee = (creaSans.docVenues as { w: number; date: string; titre: string; etat: string }[]).find((x) => /Retouche/.test(x.titre));
    dit('une création a sa Retouche comprise au programme', true, !!retoucheCalculee && retoucheCalculee.w > 0);
    const creaAvec = rend(CREA, donnees(), contexte({ venuesPosees: [{ semaine: 0, iso: '2027-01-08', heure: '9 h', retouche: true }] }));
    const retouchePosee = (creaAvec.docVenues as { w: number; date: string; sous: string; titre: string; etat: string }[]).find((x) => /Retouche/.test(x.titre));
    dit('… posée au Carnet, elle prend son jour et garde son état', [true, '8 janv.', 'Vendredi · 9 h', retoucheCalculee?.etat], [!!retouchePosee, retouchePosee?.date, retouchePosee?.sous, retouchePosee?.etat]);
    const rdvs = [
      { id: 'r1', clientId: 'c-k', devisId: 'd1', status: 'confirmé', date: '2026-12-28', time: '10:30', semaineDuDevis: 1 },
      { id: 'r0', clientId: 'c-k', devisId: 'd1', status: 'confirmé', date: '2026-12-26', time: '10:30' },
      { id: 'ra', clientId: 'c-k', devisId: 'd1', status: 'annulé', date: '2026-12-29', time: '10:30', semaineDuDevis: 2 },
      { id: 'rr', clientId: 'c-k', status: 'confirmé', date: '2027-01-08', time: '09:00', serviceIds: ['sv-retouches-post-reprise'] },
      { id: 'rp', clientId: 'c-k', status: 'honoré', date: '2026-11-02', time: '09:00', retoucheComprise: true },
      { id: 'rx', clientId: 'c-z', status: 'confirmé', date: '2027-01-05', time: '09:00', retoucheComprise: true },
    ];
    dit('les venues posées d un devis : la séance, la semaine N, puis la Retouche à venir de cette tête, chacune avec son rendez-vous', [
      { semaine: 0, iso: '2026-12-26', heure: '10 h 30', id: 'r0' }, { semaine: 1, iso: '2026-12-28', heure: '10 h 30', id: 'r1' }, { semaine: 0, iso: '2027-01-08', heure: '9 h', retouche: true, id: 'rr' },
    ], venuesPoseesDuDevis({ id: 'd1', clientId: 'c-k' }, rdvs, '2026-12-23'));
    dit('… sans devis, rien ; un autre devis, rien que sa Retouche', [[], [{ semaine: 0, iso: '2027-01-08', heure: '9 h', retouche: true, id: 'rr' }]],
      [venuesPoseesDuDevis(null, rdvs, '2026-12-23'), venuesPoseesDuDevis({ id: 'd2', clientId: 'c-k' }, rdvs, '2026-12-23')]);
  }

  /* ══ LE JOUR SE CHANGE DEPUIS LE BILAN (24 décembre 2026) ═════════════
     « Je veux pouvoir modifier les dates directement depuis le bilan. » La
     date de chaque venue du suivi est un toucher qui ouvre la fenêtre du
     rendez-vous du Trône : sur le rendez-vous posé, ou en création préremplie.
     L'acompte et l'Essai n'ont pas de jour à changer. */
  {
    type Pas = { titre: string; date: string; aJour: boolean; jourLabel: string; jour: () => void };
    const S4: EtatRubis = { ...SUIVI, issue: 'choisit', choix: 1, date: 1 };
    const sansPorte = rend(S4).suiviPas as Pas[];
    dit('J1 sans porte du Trône, rien à toucher sur le suivi', true, sansPorte.length > 2 && sansPorte.every((p) => !p.aJour));
    const premiere = (rend(S4).docVenues as { w: number }[]).find((x) => x.w > 0);
    const appels: unknown[] = [];
    const posees = [{ semaine: 0, iso: '2026-12-26', heure: '10 h 30', id: 'r0' }, { semaine: premiere?.w ?? 1, iso: '2026-12-28', heure: '10 h 30', id: 'r1' }];
    const avec = rend(S4, donnees(), contexte({ venuesPosees: posees, ouvreLaVenue: (v) => appels.push(v) })).suiviPas as Pas[];
    const acompte = avec.find((p) => p.titre === 'Acompte');
    dit('J2 l acompte n a pas de jour à changer', [true, false], [!!acompte, !!acompte?.aJour]);
    const seance = avec.find((p) => p.date === '26 déc.');
    dit('J3 la séance posée dit « Changer le jour » et ouvre SON rendez-vous', [true, 'Changer le jour'], [!!seance?.aJour, seance?.jourLabel]);
    seance?.jour();
    dit('… avec sa semaine 0, son rendez-vous et son jour', { semaine: 0, rdvId: 'r0', iso: '2026-12-26' }, appels[0]);
    const posee = avec.find((p) => p.date === '28 déc.');
    dit('J4 la venue posée aussi', ['Changer le jour'], [posee?.jourLabel]);
    posee?.jour();
    dit('… avec sa semaine et son rendez-vous', { semaine: premiere?.w ?? 1, rdvId: 'r1', iso: '2026-12-28' }, appels[1]);
    const libre = avec.find((p) => p.aJour && p.jourLabel === 'Poser au Carnet');
    dit('J5 une venue pas encore posée dit « Poser au Carnet »', true, !!libre);
    libre?.jour();
    const dernier = appels[2] as { semaine: number; rdvId?: string; iso?: string } | undefined;
    dit('… et donne sa semaine et le jour compté, sans rendez-vous', [true, true, undefined], [!!dernier && dernier.semaine > 0, /^\d{4}-\d{2}-\d{2}$/.test(String(dernier?.iso)), dernier?.rdvId]);
    /* La Retouche comprise posée : son propre rendez-vous, et le suivi en prend le jour (le programme le faisait déjà). */
    const CREA2: EtatRubis = { client: 'c-a', bilan: 0, locks: 120, longueur: 0, rep: {}, temps: 3, issue: 'choisit', choix: 0, date: 1 };
    const appelsR: unknown[] = [];
    const crea = rend(CREA2, donnees(), contexte({ venuesPosees: [{ semaine: 0, iso: '2027-01-08', heure: '9 h', retouche: true, id: 'rr' }], ouvreLaVenue: (v) => appelsR.push(v) })).suiviPas as Pas[];
    const retouche = crea.find((p) => p.titre === 'Retouche');
    dit('J6 la Retouche comprise posée prend le jour de SON rendez-vous sur le suivi', ['8 janv.', 'Changer le jour'], [retouche?.date, retouche?.jourLabel]);
    retouche?.jour();
    const r = appelsR[0] as { retouche?: boolean; rdvId?: string; iso?: string } | undefined;
    dit('… et l ouvre comme Retouche', [true, 'rr', '2027-01-08'], [r?.retouche, r?.rdvId, r?.iso]);
    const lisJ = (rel: string) => readFileSync(rel, 'utf8').replace(/\r\n/g, '\n');
    dit('J7 la page porte le bouton sous la date, et le Trône ouvre sa fenêtre (rendez-vous posé, séance, Retouche, semaine N)', [true, true, true, true, true], [
      /onClick=\{su\.jour\}/.test(lisJ('src/apps/trone/routes/clients/rubis/VueDeRubis.tsx')),
      /setRdvOuvert\(venue\.rdvId\)/.test(lisJ('src/apps/trone/routes/clients/rubis/LaConsultation.tsx')),
      /if \(venue\.semaine <= 0\) \{ proposeLaSeance\(d\.id, place\); return; \}/.test(lisJ('src/apps/trone/routes/clients/rubis/LaConsultation.tsx')),
      /serviceIds: \[RETOUCHE_ADULTE\]/.test(lisJ('src/apps/trone/routes/clients/rubis/LaConsultation.tsx')),
      /venueDuDevisAPoser\(d, venue\.semaine,/.test(lisJ('src/apps/trone/routes/clients/rubis/LaConsultation.tsx')),
    ]);

    /* ══ LE CALENDRIER DANS LA LIGNE (25 décembre 2026) ═══════════════════
       « Pourquoi pas le calendrier directement dans la ligne ? » Quand le Trône
       sait les places (joursLibresDeLaVenue, poseLeJour), le toucher ouvre un
       calendrier dans la ligne : les jours où il reste une place pour elle, puis
       les heures libres du jour choisi ; l'heure touchée pose et referme. La
       fenêtre reste à portée (« Ouvrir le rendez-vous »). Sans ces places, le
       toucher ouvre la fenêtre, comme avant (J3 à J6). */
    type Cal = Pas & { aCal: boolean; calJours: { t: string; on: () => void }[]; calHeures: { t: string; on: () => void }[]; calDit: string; calVide: string; calOuvreLabel: string; calOuvre: () => void; calFerme: () => void };
    const poses: unknown[] = []; const appelsC: unknown[] = []; const posesJour: unknown[] = [];
    const JOURS = [{ iso: '2026-12-26', heures: ['10:00', '14:30'] }, { iso: '2026-12-29', heures: ['09:00'] }];
    const ctxCal = (o: Partial<ContexteRubis> = {}) => contexte({
      venuesPosees: posees, ouvreLaVenue: (v) => appelsC.push(v), joursLibresDeLaVenue: () => JOURS,
      poseLeJour: (v, iso, h) => posesJour.push([v.semaine, iso, h]), pose: (m) => poses.push(m), ...o,
    });
    const ferme = rend(S4, donnees(), ctxCal()).suiviPas as Cal[];
    const sF = ferme.find((p) => p.date === '26 déc.');
    dit('J8 avec les places du Trône, le toucher ouvre le calendrier dans la ligne, pas la fenêtre', [false, 'Changer le jour'], [!!sF?.aCal, sF?.jourLabel]);
    sF?.jour();
    dit('… en posant la ligne ouverte', [{ cal: { cle: 'seance' } }, 0], [poses[0], appelsC.length]);
    const ouvert = rend({ ...S4, cal: { cle: 'seance' } }, donnees(), ctxCal()).suiviPas as Cal[];
    const sO = ouvert.find((p) => p.date === '26 déc.');
    dit('J9 la ligne ouverte montre les jours où il reste une place, et attend le jour', [true, ['sam. 26 déc.', 'mar. 29 déc.'], 0, 'Choisissez le jour, puis l’heure.', 'Ouvrir le rendez-vous'],
      [sO?.aCal, sO?.calJours.map((j) => j.t), sO?.calHeures.length, sO?.calDit, sO?.calOuvreLabel]);
    dit('… une seule ligne ouverte à la fois', 1, ouvert.filter((p) => p.aCal).length);
    sO?.jour();
    dit('… le même toucher la referme', { cal: null }, poses[1]);
    sO?.calJours[1].on();
    dit('… le jour touché se pose', { cal: { cle: 'seance', jour: '2026-12-29' } }, poses[2]);
    const auJour = rend({ ...S4, cal: { cle: 'seance', jour: '2026-12-26' } }, donnees(), ctxCal()).suiviPas as Cal[];
    const sJ = auJour.find((p) => p.date === '26 déc.');
    dit('J10 le jour choisi dit ses heures libres', [['10 h', '14 h 30'], 'Les heures libres du samedi 26 déc.'], [sJ?.calHeures.map((h) => h.t), sJ?.calDit]);
    sJ?.calHeures[1].on();
    dit('… l heure touchée pose la venue au Trône et referme le calendrier', [[0, '2026-12-26', '14:30'], { cal: null }], [posesJour[0], poses[3]]);
    sJ?.calOuvre();
    dit('… « Ouvrir le rendez-vous » reste là, pour le maître, les soins, la note', { semaine: 0, rdvId: 'r0', iso: '2026-12-26' }, appelsC[0]);
    const vide = (rend({ ...S4, cal: { cle: 'seance' } }, donnees(), ctxCal({ joursLibresDeLaVenue: () => [] })).suiviPas as Cal[]).find((p) => p.date === '26 déc.');
    dit('J11 sans aucune place autour, le calendrier le dit et renvoie à la fenêtre', [true, 0, true, ''], [vide?.aCal, vide?.calJours.length, /Aucune place/.test(vide?.calVide ?? ''), vide?.calDit]);
    dit('J12 la page dessine le calendrier (les jours, les heures, Fermer, la fenêtre), et le Trône juge par sa règle de pose puis relit la base avant de déplacer', [true, true, true, true, true, true], [
      /\{su\.aCal \? \(/.test(lisJ('src/apps/trone/routes/clients/rubis/VueDeRubis.tsx')) && /onClick=\{cj\.on\}/.test(lisJ('src/apps/trone/routes/clients/rubis/VueDeRubis.tsx')) && /onClick=\{ch\.on\}/.test(lisJ('src/apps/trone/routes/clients/rubis/VueDeRubis.tsx')),
      /onClick=\{su\.calFerme\}/.test(lisJ('src/apps/trone/routes/clients/rubis/VueDeRubis.tsx')) && /onClick=\{su\.calOuvre\}/.test(lisJ('src/apps/trone/routes/clients/rubis/VueDeRubis.tsx')),
      /const p = placesDuJour\(\{\n\s*iso, aujourdhui, maintenantMin: minutes, ouverture: openingForIso\(iso\), durationMin: j\.durationMin,/.test(lisJ('src/apps/trone/routes/clients/rubis/LaConsultation.tsx')),
      /const verdict = jugeLaPlace\(\{/.test(lisJ('src/apps/trone/routes/clients/rubis/LaConsultation.tsx')) && /const lu = await litLesPlacesALaBase\(branch\.id, iso\);/.test(lisJ('src/apps/trone/routes/clients/rubis/LaConsultation.tsx')),
      /deplaceAvecLeFoyer\(rdv, \{ date: iso, time: heure \}, \{ lePrix: \(r\) => apptTotalXof\(r, byId\) \}\)/.test(lisJ('src/apps/trone/routes/clients/rubis/LaConsultation.tsx')),
      /ouvreLaVenueA\(venue, \{ date: iso, time: heure \}\)/.test(lisJ('src/apps/trone/routes/clients/rubis/LaConsultation.tsx')),
    ]);
  }
  /* ══ L'ACOMPTE ATTEND SON OUI (24 décembre 2026) ═════════════════════
     « Je ne veux pas demander l'acompte tant que le devis n'est pas accepté.
     Uniquement après. » Le choix au fauteuil n'est pas son oui. */
  {
    const fr = (n: number) => `${n} F`;
    const seance = { jour: 'samedi 26 décembre', heure: '10 h 30' };
    const avecOui = rend({ ...SUIVI, issue: 'choisit', choix: 1, date: 1 });
    const sansOui = rend({ ...SUIVI, issue: 'choisit', choix: 1, date: 1 }, donnees(), contexte({ ouiAuDevis: false }));
    const fOui = avecOui.aEcrire as FaitsDeRubis; const fSans = sansOui.aEcrire as FaitsDeRubis;
    dit('avec son oui, l acompte de 30 % se réclame : le mot le dit', [true, true], [fOui.acompte > 0, /Acompte :/.test(motDuBilan(fOui, fr, seance))]);
    dit('… sans son oui, aucun acompte n est réclamé : ni dans les faits, ni dans le mot', [0, false], [fSans.acompte, /Acompte/.test(motDuBilan(fSans, fr, seance))]);
    dit('… ni dans les versements du bilan ; la séance porte tout', [true, false, true], [(avecOui.docVersements as { t: string }[]).some((x) => x.t === 'Acompte'), (sansOui.docVersements as { t: string }[]).some((x) => x.t === 'Acompte'), fSans.reste === fSans.aPayer]);
    dit('… la suite du bilan dit « après votre oui au devis », sans place tenue', [true, false, true], [(sansOui.docSuite as { k: string; v: string }[]).some((x) => x.k === 'Acompte' && /oui au devis/i.test(x.v)), (sansOui.docSuite as { k: string }[]).some((x) => x.k === 'Place tenue'), (avecOui.docSuite as { k: string }[]).some((x) => x.k === 'Place tenue')]);
    dit('… sans contexte, pas d acompte non plus (la règle vaut par défaut)', 0, (rend({ ...SUIVI, issue: 'choisit', choix: 1, date: 1 }, donnees(), contexte({ ouiAuDevis: undefined })).aEcrire as FaitsDeRubis).acompte);
  }
  /* ══ L'ACOMPTE À SA MAIN (Yéman, 26 décembre 2026) ═══════════════════
     « Pouvoir modifier l'acompte demandé dans le devis avec son pourcentage. »
     Le taux d'un devis se pose à l'écran ; 30 % sans rien toucher ; le même
     partout (les faits, l'offre de son téléphone, le compte, le suivi). */
  {
    const base = { ...SUIVI, issue: 'choisit', choix: 1, date: 1 };
    const places = PLACES.map((x) => ({ jour: x.iso, heure: x.heure }));
    const lisJ = (rel: string) => readFileSync(rel, 'utf8').replace(/\r\n/g, '\n');
    const f30 = faitsDe(base);
    const f50 = faitsDe({ ...base, acomptePct: 50 });
    const f0 = faitsDe({ ...base, acomptePct: 0 });
    dit('sans rien poser : 30 %, les faits le disent, l offre aussi', [30, 30, true], [f30.acomptePct, offreDeRubis(f30, { cible, jour: AUJOURDHUI, places })?.acomptePct, f30.acompte === Math.round((f30.aPayer * 30) / 100)]);
    dit('à 50 % : l acompte suit, le reste aussi, l offre porte 50', [50, true, true, 50], [f50.acomptePct, f50.acompte === Math.round((f50.aPayer * 50) / 100), f50.reste === f50.aPayer - f50.acompte, offreDeRubis(f50, { cible, jour: AUJOURDHUI, places })?.acomptePct]);
    dit('… la formule est celle de sa page (acompteAttendu), au franc près', true, f50.acompte === acompteAttendu({ lignes: [{ qty: 1, unitXof: f50.aPayer }], pct: 50 }));
    dit('à 0 % : aucun acompte, la séance porte tout, l offre porte 0', [0, 0, true, 0], [f0.acomptePct, f0.acompte, f0.reste === f0.aPayer, offreDeRubis(f0, { cible, jour: AUJOURDHUI, places })?.acomptePct]);
    dit('un taux hors bornes ou illisible retombe à 30', [30, 30, 30, 30], [faitsDe({ ...base, acomptePct: 120 }).acomptePct, faitsDe({ ...base, acomptePct: -5 }).acomptePct, faitsDe({ ...base, acomptePct: 'x' }).acomptePct, faitsDe({ ...base, acomptePct: 33.5 }).acomptePct]);
    const v50 = rend({ ...base, acomptePct: 50 });
    const comptes50 = v50.comptes as { k: string; v: string; a?: boolean }[];
    dit('le compte dit « Acompte · 50 % », la ligne est marquée pour l écran', [true, true], [comptes50.some((x) => x.k === 'Acompte · 50 %' && x.a === true), !comptes50.some((x) => /30 %/.test(x.k))]);
    dit('… à 0 % : « Aucun acompte »', true, (rend({ ...base, acomptePct: 0 }).comptes as { k: string }[]).some((x) => x.k === 'Aucun acompte'));
    const pas50 = (v50.pasS ?? v50.suiviPas ?? []) as { cle: string; note?: string }[];
    const noteAcompte = JSON.stringify(v50).includes('50 % · place tenue 24 h');
    dit('le suivi dit le taux posé, jamais 30 % en dur', [true, false], [noteAcompte, JSON.stringify(v50).includes('30 % · place tenue 24 h')]);
    void pas50;
    /* La ligne à l'écran : quatre taux, le pour cent, les francs, figée une fois réglé. */
    const poses: Record<string, unknown>[] = [];
    const ctxPose = contexte({ pose: (m) => { poses.push(m); } });
    const ui = rend(base, donnees(), ctxPose).acompteUI as { fige: boolean; pct: number; pctVal: string; xofVal: string; taux: { t: string; on: () => void }[]; onPct: (ev: unknown) => void; onXof: (ev: unknown) => void; onXofFin: () => void; dit: string };
    dit('la ligne offre 0, 20, 30 et 50 %, et montre le taux et le montant', [['0 %', '20 %', '30 %', '50 %'], 30, '30', String(f30.acompte)], [ui.taux.map((t) => t.t), ui.pct, ui.pctVal, ui.xofVal]);
    ui.taux[3].on();
    ui.onPct({ target: { value: '240' } });
    ui.onPct({ target: { value: 'abc' } });
    dit('un toucher pose le taux ; le pour cent tapé est borné à 100, l illisible vaut 0', [{ acomptePct: 50, acompteXofTape: null }, { acomptePct: 100, acompteXofTape: null }, { acomptePct: 0, acompteXofTape: null }], poses.slice(0, 3));
    poses.length = 0;
    ui.onXof({ target: { value: '40 000' } });
    dit('les francs tapés restent à l écran tant qu on est dans le champ', [{ acompteXofTape: '40000' }], poses);
    const uiTape = rend({ ...base, acompteXofTape: '40000' }, donnees(), ctxPose).acompteUI as typeof ui;
    poses.length = 0;
    uiTape.onXofFin();
    const attenduPct = Math.max(0, Math.min(100, Math.round((40000 * 100) / f30.aPayer)));
    dit('en sortant du champ, les francs deviennent un taux entier, et le champ se vide', [[{ acomptePct: attenduPct, acompteXofTape: null }], '40000'], [poses, uiTape.xofVal]);
    const uiFige = rend(base, donnees(), contexte({ acompteRegle: true })).acompteUI as typeof ui;
    dit('acompte réglé : la ligne se fige et le dit', [true, 'Acompte réglé : le taux ne bouge plus.'], [uiFige.fige, uiFige.dit]);
    dit('sans proposition choisie, pas de ligne', null, rend({ ...SUIVI, issue: 'reflechit', choix: null }).acompteUI ?? null);
    /* Factures › Devis et le Devis en direct : le taux posé sur la pièce, ou celui de l'offre, passe devant le Catalogue. */
    const lignes = [{ label: 'Soin A', unitXof: 60_000, qty: 1 }, { label: 'Soin B', unitXof: 40_000, qty: 1, discountXof: 10_000 }];
    const idDuNom = (nom: string) => (nom === 'Soin A' ? 'a' : nom === 'Soin B' ? 'b' : undefined);
    const tauxCatalogue = (id: string) => (id === 'a' ? 0.3 : 0);
    dit('sans taux posé : la règle du Catalogue, prestation par prestation', acompteDuDevis(lignes, idDuNom, tauxCatalogue, 0, 0), acompteDemandeDuDevis({ lines: lignes, globalDiscountPct: 0 }, idDuNom, tauxCatalogue));
    dit('un taux posé sur le devis : sur ce qu elle paiera, remises déduites', [25, Math.round(((60_000 + 30_000) * 0.9 - 5_000) * 0.25)], [tauxDAcompteDuDevis({ acompteDemandePct: 25 }), acompteDemandeDuDevis({ lines: lignes, globalDiscountPct: 10, globalDiscountXof: 5_000, acompteDemandePct: 25 }, idDuNom, tauxCatalogue)]);
    dit('… sinon celui de l offre du fauteuil ; le devis posé passe devant', [50, 20, null], [tauxDAcompteDuDevis({ devisDuFauteuil: { acomptePct: 50 } }), tauxDAcompteDuDevis({ acompteDemandePct: 20, devisDuFauteuil: { acomptePct: 50 } }), tauxDAcompteDuDevis({ acompteDemandePct: 140, devisDuFauteuil: { acomptePct: 230 } })]);
    dit('l écran porte la ligne (Rubis), le champ (Devis en direct, Factures) et la séance lit le taux du devis', [true, true, true, true], [
      /data-rubis-acompte=""/.test(lisJ('src/apps/trone/routes/clients/rubis/VueDeRubis.tsx')) && /onBlur=\{v\.acompteUI\.onXofFin\}/.test(lisJ('src/apps/trone/routes/clients/rubis/VueDeRubis.tsx')),
      /data-acompte-pct=""/.test(lisJ('src/apps/trone/routes/clients/DevisEnDirect.tsx')) && /\n\s*acomptePct,\n/.test(lisJ('src/apps/trone/routes/clients/DevisEnDirect.tsx')),
      /data-acompte-pct=""/.test(lisJ('src/apps/trone/routes/vente/Factures.tsx')) && /acompteDemandeDuDevis\(devis, /.test(lisJ('src/apps/trone/routes/vente/Factures.tsx')),
      /acompteRegle: !!lien\?\.paiement \|\| versements\.some/.test(lisJ('src/apps/trone/routes/clients/rubis/LaConsultation.tsx')),
    ]);
  }
  /* ══ LA PLACE POSÉE VAUT SA PLACE (24 décembre 2026) ═════════════════
     Une consultation rouverte un autre jour a perdu l'index de la place choisie
     (les trois places se recalculent) ; mais sa séance est au Carnet. Le pas
     « Le bilan » s'ouvre, et la place dite est celle du Carnet. */
  {
    const posees = [{ semaine: 0, iso: '2026-12-26', heure: '10 h 30' }];
    const sansIndex = rend({ ...SUIVI, issue: 'choisit', choix: 1, date: null }, donnees(), contexte({ venuesPosees: posees, ouiAuDevis: false }));
    const fil = sansIndex.fil as { nom: string; style: string }[];
    dit('rouverte sans index de place mais la séance au Carnet : le pas « Le bilan » s ouvre, Rubis ne réclame plus sa place', [true, 'La suite est posée.'], [/cursor:pointer/.test(fil[3].style), rend({ ...SUIVI, issue: 'choisit', choix: 1, date: null, temps: 2 }, donnees(), contexte({ venuesPosees: posees, ouiAuDevis: false })).rubis]);
    dit('… « Sa place » montre la séance du Carnet, seule, épinglée', ['sam. 26 déc. · 10 h 30 · au Carnet'], (sansIndex.dates as { t: string }[]).map((x) => x.t));
    /* 26 décembre 2026, vu dans le Chrome de Yéman : « Son suivi » restait fermé sur la consultation rouverte (plus de place
       choisie en mémoire), alors que la séance était posée au Carnet. La séance au Carnet vaut la place choisie. */
    dit('… et « Son suivi » s ouvre aussi : la séance au Carnet vaut la place choisie, le suivi a ses lignes', [true, true],
      [/cursor:pointer/.test(fil[4].style), ((rend({ ...SUIVI, issue: 'choisit', choix: 1, date: null, temps: 4 }, donnees(), contexte({ venuesPosees: posees, ouiAuDevis: false })).suiviPas as unknown[]) || []).length > 0]);
    dit('… sans Carnet ni index, « Son suivi » reste fermé', false, /cursor:pointer/.test((rend({ ...SUIVI, issue: 'choisit', choix: 1, date: null }, donnees(), contexte({ ouiAuDevis: false })).fil as { style: string }[])[4].style));
    dit('… la suite du bilan, le panneau du Trône et son téléphone disent ce jour-là', [true, true, true], [
      (sansIndex.docSuite as { k: string; v: string }[]).some((x) => x.k === 'Votre séance' && x.v === 'Sam. 26 déc. · 10 h 30'),
      (sansIndex.ecrits as { k: string; v: string }[]).some((x) => x.k === 'Rendez-vous' && x.v.startsWith('Sam. 26 déc. · 10 h 30')),
      /26 déc\./.test(JSON.stringify(rend({ ...SUIVI, issue: 'choisit', choix: 1, date: null, temps: 2 }, donnees(), contexte({ venuesPosees: posees })).tel)),
    ]);
    dit('… la ligne sous « Sa place » : au Carnet, sinon après son oui, sinon la place tenue', ['Sa séance est au Carnet.', 'L’acompte se demande après son oui au devis.', 'Place tenue 24 h, le temps de l’acompte.'], [
      sansIndex.placeTenueDit, rend({ ...SUIVI, issue: 'choisit', choix: 1, date: 1 }, donnees(), contexte({ ouiAuDevis: false })).placeTenueDit, rend({ ...SUIVI, issue: 'choisit', choix: 1, date: 1 }).placeTenueDit]);
    const sansRien = rend({ ...SUIVI, issue: 'choisit', choix: 1, date: null }, donnees(), contexte({ ouiAuDevis: false }));
    dit('… sans Carnet ni index, il manque toujours sa place', [false, 'Il manque sa place.'], [/cursor:pointer/.test((sansRien.fil as { style: string }[])[3].style), rend({ ...SUIVI, issue: 'choisit', choix: 1, date: null, temps: 2 }, donnees(), contexte({ ouiAuDevis: false })).rubis]);
  }
  dit('les bilans de consultation ont leur série', ['MND-BC-2026-0008', 'MND-BC-2027-0001'], [
    prochainNumeroDeConsultation([{ numero: 'MND-BC-2026-0007' }, { numero: 'MND-BS-2026-0099' }, { numero: 'MND-BC-2025-0031' }, {}], 2026),
    prochainNumeroDeConsultation([{ numero: 'MND-BC-2026-0007' }], 2027),
  ]);
}

/* ── Le mot qui part sur WhatsApp ── */
{
  const sansSeance = motDuBilan(choisi, argent, null);
  const avecSeance = motDuBilan(choisi, argent, { jour: 'mercredi 23 décembre', heure: '14 h' });
  dit('sa séance ne se dit que posée au Carnet', [false, true], [sansSeance.includes('séance'), avecSeance.includes('Votre séance : mercredi 23 décembre à 14 h.')]);
  dit('… l acompte avec elle', [false, true], [sansSeance.includes('Acompte'), avecSeance.includes(`Acompte : ${choisi.acompte} F.`)]);
  dit('elle réfléchit : ses propositions, et comment dire oui', true, reflechit.propositions.every((p) => motDuBilan(reflechit, argent).includes(`${p.nom}, ${p.net} F`)) && motDuBilan(reflechit, argent).includes('répondez'));
  dit('elle va ailleurs : le bilan, rien d autre', 'Bonjour Madame K., votre bilan est prêt : il vous attend dans Ma Couronne.', motDuBilan(ailleurs, argent));
  const signe = signeLeMessage(avecSeance);
  dit('le mot se termine par la devise, posée par le code, une fois', [true, 1], [signe.trimEnd().endsWith(DEVISE_COMPLETE), signeLeMessage(signe).split(DEVISE_COMPLETE).length - 1]);
  dit('aucun mot interdit dans ce qui part', [], [sansSeance, avecSeance, motDuBilan(reflechit, argent)].filter((m) => INTERDITS.test(m)));
}

/* ── La tête qui s'assoit ── */
{
  const k = tetes[0] as unknown as Record<string, any>;
  dit('une habituée : ses venues, son suivi suggéré, son comptage de deux mois', ['4 venues', 4, 2, '10 h', 136, 1], [k.marque, k.suggere, k.ageMois, k.heure, k.locks, k.longueur]);
  dit('… son histoire : rythme réel, douze mois, jauges du dernier bilan', [true, 12, { jauge_cuir: 4, jauge_hydratation: 2 }, 'août 2026'], [k.histo.rythme > 0, k.histo.mois.length, k.histo.jauges, k.histo.jaugesLe]);
  const a = tetes[2] as unknown as Record<string, any>;
  dit('un dépôt du site : ses locks sont déclarées, pas comptées', [120, true, 'Jamais venue', null], [a.locks, a.vise, a.marque, a.histo]);
  const nouvelleTete = clienteDeRubis({ id: 'c-n', nom: 'Mme N.', civ: 'Madame N.', venues: [] }, AUJOURDHUI) as Record<string, any>;
  dit('jamais venue, sans locks : un projet à ouvrir', [0, null], [nouvelleTete.suggere, nouvelleTete.locks]);
  dit('l heure se dit comme la Maison la dit', ['10 h', '11 h 30', '8 h 05', ''], [heureDite('10:00'), heureDite('11:30'), heureDite('08:05'), heureDite('')]);
}

/* ══ 4 · SON TÉLÉPHONE EN DIRECT (lot 2, 18 décembre 2026) ═══════════════
   Ses propositions partent sur son téléphone par Le Devis en direct. Ce que
   ce banc tient : la pièce que la fonction écrit quand elle touche « Valider »
   est LA MÊME que celle que le Trône écrit quand son oui est dit au fauteuil :
   mêmes lignes, même remise, même total, même acompte. */
{
  const places = PLACES.map((x) => ({ jour: x.iso, heure: x.heure }));
  const nu = (l: { label: string; qty: number; unitXof: number; serviceId?: string; produitId?: string; semaine?: number; enClair?: string; evaluation?: unknown }) =>
    [l.label, l.qty, l.unitXof, l.serviceId ?? null, l.produitId ?? null, l.semaine ?? null, l.enClair ?? null, l.evaluation ?? null];
  const faux: string[] = []; let offres = 0; let choix = 0; let avecRemise = 0; let avecConsultation = 0; let aPlusieursVenues = 0;
  const noteT = (quoi: string, etat: EtatRubis) => { if (faux.length < 6) faux.push(`${quoi} · ${JSON.stringify(etat).slice(0, 200)}`); };
  for (const base of balayage()) {
    if (base.temps !== 2 || base.issue) continue;
    for (const plus of [{}, { koko: true }, { rem: 'ECLAT15-A7K' }, { koko: true, rem: '10 %' }, { rem: '5000' }] as EtatRubis[]) {
      const etat = { ...base, ...plus };
      const f = faitsDe(etat);
      const offre = offreDeRubis(f, { cible, jour: AUJOURDHUI, places }) as OffreDuDevis | null;
      if (!f.aDevis || f.propositions.length < 2) { if (offre) noteT('une offre sans deux propositions', etat); continue; }
      if (!offre) { noteT('aucune offre alors qu il y a des propositions', etat); continue; }
      offres++;
      if (offre.modeles.length !== f.propositions.length || offre.modeles.length > 4) noteT(`${offre.modeles.length} modèles pour ${f.propositions.length} propositions`, etat);
      if (!offre.modeles.some((m) => m.id === offre.modeleConseille)) noteT('la conseillée n est pas dans l offre', etat);
      if (offre.acomptePct !== ACOMPTE_DE_RUBIS_PCT || !offre.propositions) noteT('l acompte ou la marque des propositions manque', etat);
      if (JSON.stringify(offre.places) !== JSON.stringify(places)) noteT('les places ne sont pas celles de l écran', etat);
      /* Sa page : jamais un mot interdit, jamais les lignes de la pièce. */
      const page = pageDuDevisEnDirect({ devis: { id: 'd', status: 'envoyée', clientName: 'Mme K.', devisDuFauteuil: offre, lienDuDevis: { jeton: 'abcdefghjkmnpq', creeLe: '2026-12-18T09:00:00Z' } }, maintenant: new Date(MAINTENANT) });
      const interdit = chainesDe(page).find((m) => INTERDITS.test(m));
      if (interdit) noteT(`un mot interdit sur sa page : « ${interdit.slice(0, 80)} »`, etat);
      if (JSON.stringify(page).includes('"lignes"')) noteT('sa page reçoit les lignes de la pièce', etat);
      f.propositions.forEach((p, rang) => {
        choix++;
        const id = idDeLaProposition(rang);
        const modele = offre.modeles[rang];
        if (!lignesDuModele(modele)) { noteT(`${p.nom} : ses lignes ne retombent pas sur son prix`, etat); return; }
        if (!modele.contenu?.length) noteT(`${p.nom} : rien à lire sur sa page`, etat);
        /* CE QUE LA FONCTION ÉCRIT quand elle touche « Valider ». */
        const parElle = lignesDuChoix(offre, { modele: id }, Number(offre.deductionXof) || 0);
        const totalParElle = totalDeLaPieceDuDevis(parElle.lignes, 0, parElle.deductionXof + parElle.remiseXof);
        if (totalParElle !== totalDeLOffre(offre, { modele: id })) noteT(`${p.nom} : la pièce fait ${totalParElle}, sa page a montré ${totalDeLOffre(offre, { modele: id })}`, etat);
        /* CE QUE LE TRÔNE ÉCRIT quand son oui est dit au fauteuil : la même pièce. */
        const auFauteuil = faitsDe({ ...etat, temps: 3, issue: 'choisit', choix: rang, date: 0 });
        const piece = pieceDe(auFauteuil);
        if (!piece) { noteT(`${p.nom} : aucune pièce au fauteuil`, etat); return; }
        if (invoiceTotal(piece) !== totalParElle) noteT(`${p.nom} : ${totalParElle} sur son téléphone, ${invoiceTotal(piece)} au fauteuil`, etat);
        if (JSON.stringify(parElle.lignes.map(nu)) !== JSON.stringify(piece.lines.map(nu))) noteT(`${p.nom} : les lignes diffèrent entre son téléphone et le fauteuil`, etat);
        if ((piece.globalDiscountXof ?? 0) !== parElle.deductionXof + parElle.remiseXof) noteT(`${p.nom} : la remise diffère (${piece.globalDiscountXof} au fauteuil, ${parElle.deductionXof + parElle.remiseXof} chez elle)`, etat);
        if ((piece.discountLabel ?? '') !== parElle.libelle) noteT(`${p.nom} : le nom de la remise diffère (« ${piece.discountLabel} » / « ${parElle.libelle} »)`, etat);
        /* L'acompte que sa page demandera est celui que l'écran montre. */
        const acompte = acompteAttendu({ lignes: parElle.lignes, remiseXof: parElle.deductionXof + parElle.remiseXof, pct: offre.acomptePct });
        if (acompte !== auFauteuil.acompte) noteT(`${p.nom} : acompte ${acompte} sur sa page, ${auFauteuil.acompte} à l écran`, etat);
        /* Les prestations de sa séance : celles que le Carnet posera. */
        const seance = seanceDuDevisAPoser(piece, () => undefined).serviceIds;
        if (JSON.stringify([...new Set(seance)]) !== JSON.stringify(modele.prestations ?? [])) noteT(`${p.nom} : les prestations de la séance diffèrent`, etat);
        if (parElle.remiseXof > 0) avecRemise++;
        if (parElle.deductionXof > 0) avecConsultation++;
        if (parElle.lignes.some((l) => (l.semaine ?? 0) > 0)) aPlusieursVenues++;
      });
    }
  }
  console.log(`     (${offres} offres, ${choix} choix joués, ${avecRemise} avec une remise, ${avecConsultation} avec la consultation déduite, ${aPlusieursVenues} à plusieurs venues)`);
  dit('son oui sur son téléphone écrit la même pièce que son oui au fauteuil, partout', [], faux);
  dit('… et tous les cas sont passés (remise, consultation, plusieurs venues)', [true, true, true, true], [choix > 500, avecRemise > 50, avecConsultation > 50, aPlusieursVenues > 20]);

  /* Une Expertise rend un verdict, pas un devis : rien ne part sur son téléphone. */
  dit('une Expertise n ouvre pas son téléphone', null, offreDeRubis(faitsDe({ client: 'c-k', bilan: 2, locks: 136, longueur: 1, rep: RICHE, temps: 2 }), { cible, jour: AUJOURDHUI, places }));
  dit('sans bilan choisi, aucune offre', null, offreDeRubis(faitsDe({ client: 'c-k', temps: 0 }), { cible, jour: AUJOURDHUI, places }));

  /* Le rang d'une proposition, lu sur ce que sa page renvoie. */
  dit('son choix se relit par son rang', [0, 2, null, null, null], [rangDeLaProposition('p1', 3), rangDeLaProposition('p3', 3), rangDeLaProposition('p4', 3), rangDeLaProposition('m1', 3), rangDeLaProposition(undefined, 3)]);

  /* L'offre ne se réécrit que si elle a changé : la base rend ses clés dans un autre ordre. */
  const offreA = offreDeRubis(faitsDe({ ...SUIVI, temps: 2 }), { cible, jour: AUJOURDHUI, places });
  const melangee = JSON.parse(JSON.stringify(offreA, Object.keys(JSON.parse(JSON.stringify(offreA))).reverse().concat(Object.keys(offreA?.modeles[0] ?? {}).reverse(), ['label', 'qty', 'unitXof', 'discountPct', 'serviceId', 'produitId', 'enClair', 'semaine', 'detail', 'evaluation', 'sorte', 'jour', 'deduiteXof', 'heure'])));
  dit('la même offre, clés dans un autre ordre : la même empreinte', empreinteDe(offreA), empreinteDe(melangee));
  dit('la marque de version ne compte pas dans la comparaison', empreinteDe(offreA), empreinteDe(offrePortee({ ...offreA, version: '2026-12-18T10:00:00.000Z' })));
  /* La marque est un condensé du contenu : la même offre porte la même marque, une offre changée en porte une autre. */
  const marqueA = marqueDeLOffre(offreA);
  dit('la marque d une offre : courte, lisible', true, /^o[0-9a-z]{6,12}$/.test(marqueA));
  dit('la même offre, relue de la base (clés dans un autre ordre, marque comprise), porte la même marque', marqueA, marqueDeLOffre(JSON.parse(JSON.stringify(Object.fromEntries(Object.entries({ ...offreA, version: marqueA }).reverse())))));
  dit('l offre marquée porte sa marque, et rien d autre ne bouge', [marqueA, empreinteDe(offreA)], [offreMarquee(offreA as object).version, empreinteDe(offrePortee(offreMarquee(offreA as object)))]);
  const unFrancDePlus = offreA ? { ...offreA, modeles: offreA.modeles.map((m, i) => (i === 0 ? { ...m, xof: m.xof + 1 } : m)) } : null;
  dit('un franc de plus sur une proposition : une autre marque', true, marqueDeLOffre(unFrancDePlus) !== marqueA);
  const unePlaceDeMoins = offreA ? { ...offreA, places: (offreA.places ?? []).slice(1) } : null;
  dit('une place de moins : une autre marque', true, marqueDeLOffre(unePlaceDeMoins) !== marqueA);
  /* Une création déduit sa consultation (un suivi n'en a pas eu : rien à déduire). */
  const CREATION2: EtatRubis = { client: 'c-a', bilan: 0, locks: 120, longueur: 0, rep: {}, temps: 2 };
  const sansReglee = offreDeRubis(faitsDe(CREATION2), { cible, jour: AUJOURDHUI, places });
  const avecReglee = offreDeRubis(faitsDe({ ...CREATION2, koko: true }), { cible, jour: AUJOURDHUI, places });
  dit('la consultation cochée « réglée » change l offre', [true, true, 0], [empreinteDe(sansReglee) !== empreinteDe(avecReglee), (avecReglee?.deductionXof ?? 0) > 0, sansReglee?.deductionXof ?? 0]);
  dit('un suivi n a pas de consultation à déduire', 0, offreDeRubis(faitsDe({ ...SUIVI, temps: 2, koko: true }), { cible, jour: AUJOURDHUI, places })?.deductionXof ?? 0);

  /* Le lien après un geste du Trône : son oui dit au fauteuil, sa place posée à l'écran. */
  const QUAND = '2026-12-18T10:30:00.000Z';
  const neuf = { jeton: 'abcdefghjkmnpq', creeLe: '2026-12-18T10:00:00.000Z' };
  dit('son oui au fauteuil valide, accepte et pose sa place sur son lien',
    { ...neuf, valideLe: QUAND, accepteLe: QUAND, place: { jour: '2026-12-21', heure: '10:00' }, placeLe: QUAND },
    lienApresLeTrone(neuf, QUAND, { accepte: true, place: { jour: '2026-12-21', heure: '10:00' } }));
  const parElleDeja = { ...neuf, valideLe: '2026-12-18T10:05:00.000Z', accepteLe: '2026-12-18T10:06:00.000Z', place: { jour: '2026-12-23', heure: '14:00' }, placeLe: '2026-12-18T10:07:00.000Z' };
  dit('ses gestes à elle ne sont jamais redatés, ni sa place remplacée', parElleDeja, lienApresLeTrone(parElleDeja, QUAND, { accepte: true, place: { jour: '2026-12-21', heure: '10:00' } }));
  dit('sans oui, aucune place ne se pose', { ...neuf, valideLe: QUAND }, lienApresLeTrone(neuf, QUAND, { place: { jour: '2026-12-21', heure: '10:00' } }));

  /* Où en est son téléphone, dit court. */
  dit('son téléphone, pas à pas', [0, 1, 2, 3, 4, 5, 6, 6], [
    etapeDuTelephone(undefined).rang, etapeDuTelephone({ lienDuDevis: {} }).rang, etapeDuTelephone({ lienDuDevis: { ouvertLe: QUAND } }).rang,
    etapeDuTelephone({ lienDuDevis: { ouvertLe: QUAND, valideLe: QUAND } }).rang, etapeDuTelephone({ lienDuDevis: { valideLe: QUAND, accepteLe: QUAND } }).rang,
    etapeDuTelephone({ lienDuDevis: { accepteLe: QUAND, place: { jour: '2026-12-21', heure: '10:00' } } }).rang,
    etapeDuTelephone({ lienDuDevis: { place: { jour: '2026-12-21', heure: '10:00' }, paiement: { moyen: 'en-ligne', montantXof: 9000 } } }).rang,
    etapeDuTelephone({ lienDuDevis: { place: { jour: '2026-12-21', heure: '10:00' }, paiement: { moyen: 'accueil', montantXof: 0 } } }).rang,
  ]);
  dit('l acompte réglé à l accueil se dit à part', 'Place confirmée · règle à l’accueil', etapeDuTelephone({ lienDuDevis: { paiement: { moyen: 'accueil', montantXof: 0 } } }).dit);
}

/* ══ 4 · L'ENTRÉE DEPUIS SON RENDEZ-VOUS DU JOUR (lot 4a) ═══════════ */
{
  const T = tetes[1] as unknown as { cle: string; locks: unknown; longueur: unknown };
  const K = tetes[0] as unknown as { cle: string; locks: unknown; longueur: unknown };
  const m = asseoirLaCliente({ ...ETAT_INITIAL }, T);
  dit('4a1 elle s assoit : sa fiche, ses locks, sa longueur, l ecran a « La cliente », rien de choisi',
    ['c-t', T.locks, T.longueur, 0, null, null, null], [m?.client, m?.locks, m?.longueur, m?.temps, m?.bilan, m?.issue, m?.choix]);
  dit('4a2 deja assise : rien ne bouge', null, asseoirLaCliente({ ...ETAT_INITIAL, client: 'c-t' }, T));
  const enCours = { ...ETAT_INITIAL, client: 'c-k', bilan: 2, locks: 140, longueur: 1, rep: { jauge_cuir: 3 }, bloc: 2, rem: '10 %' };
  const versT = asseoirLaCliente(enCours, T)!;
  dit('4a3 le brouillon de celle qui etait assise est garde',
    { locks: 140, longueur: 1, bilan: 2, rep: { jauge_cuir: 3 }, recompte: false, bloc: 2, exp: null, rem: '10 %', prixO: {} }, versT.brouillons?.['c-k']);
  const retour = asseoirLaCliente({ ...enCours, ...versT }, K)!;
  dit('4a4 revenue, elle reprend son brouillon, qui quitte la pile', ['c-k', 2, 140, { jauge_cuir: 3 }, 2, '10 %', false],
    [retour.client, retour.bilan, retour.locks, retour.rep, retour.bloc, retour.rem, 'c-k' in (retour.brouillons ?? {})]);
  let pose: unknown = null;
  const v = rend(enCours, donnees(), contexte({ pose: (x) => { pose = x; } }));
  ((v.clients as Array<{ nom: string; on: () => void }>).find((c) => c.nom === 'Mme T.'))?.on();
  dit('4a5 sa carte fait exactement le meme geste', versT, pose);

  const lis = (rel: string) => readFileSync(rel, 'utf8').replace(/\r\n/g, '\n');
  const cons = lis('src/apps/trone/routes/clients/rubis/LaConsultation.tsx');
  dit('4a6 la page lit ?cliente=, la montre, l assoit par le meme geste, puis efface le parametre', [true, true, true, true],
    [/const clienteDemandee = params\.get\('cliente'\) \?\? '';/.test(cons), /if \(clienteDemandee\) ajoute\(clienteDemandee\);/.test(cons),
      /const m = asseoirLaCliente\(brouillonStore\.get\(\), elle as \{[^}]*\}\);\n\s*if \(m\) pose\(m\);/.test(cons),
      /* L'archive (23 décembre 2026) : `&jour=` s'efface avec `?cliente=`. */
      /suite\.delete\('cliente'\);\n\s*suite\.delete\('jour'\);\n\s*setParams\(suite, \{ replace: true \}\);/.test(cons)]);
  const fen = lis('src/apps/trone/routes/clients/_shared.tsx');
  dit('4a7 la fiche du rendez-vous : « La consultation », le jour meme, jamais annule, avec les yeux des prix', [true, true, true],
    [/const consultationSOffre = !!appt && !!appt\.clientId && appt\.status !== 'annulé' && appt\.date === todayISO\(\) && !sansPrix;/.test(fen),
      /\{consultationSOffre && \(\n\s*<button [^>]*data-fiche-rdv="la-consultation" onClick=\{ouvreLaConsultation\}/.test(fen),
      /* L'archive (23 décembre 2026) : le lien porte, au besoin, le jour de la consultation à rouvrir. */
      /export const lienDeLaConsultation = \(clientId: string, jour\?: string\): string =>\n\s*`\/la-consultation\?cliente=\$\{encodeURIComponent\(clientId\)\}\$\{jour \? `&jour=\$\{encodeURIComponent\(jour\)\}` : ''\}`;/.test(fen)]);
  const car = lis('src/apps/trone/routes/clients/Carnet.tsx');
  dit('4a8 le Carnet : sous « En direct », le jour meme', true,
    /\{a\.date === todayISO\(\) && a\.status !== 'annulé' && !sansPrix && \(\n\s*<>\n\s*<button [^\n]*En direct · son devis, son règlement<\/button>\n[^\n]*\n\s*\{a\.clientId && \(\n\s*<button data-carnet="la-consultation" onClick=\{\(\) => \{ setMenuFor\(null\); navigate\(lienDeLaConsultation\(a\.clientId\)\); \}\}>/.test(car));
}

/* ══ 5 · LES TROIS PRIX AU CATALOGUE (lot 4b) ═══════════════════════ */
{
  const TROIS: Fiche[] = [
    { id: 'sv-opt-vol', code: 'OPT·VOL', name: 'Cheveux volumineux', categoryId: 'sup', enClair: 'travail des cheveux volumineux', prixInvente: 16000, minutes: 0 },
    { id: 'sv-opt-fin', code: 'OPT·FIN', name: 'Cheveux fins', categoryId: 'sup', prixInvente: 9000, minutes: 0 },
    { id: 'sv-nat-for', code: 'NAT·FOR', name: 'Cheveux naturels · forfait', categoryId: 'sup', enClair: 'Cheveux naturels', prixInvente: 14000, minutes: 0 },
  ];
  /* Au Catalogue, un prix fixe ne bouge pas avec la longueur ; `parLongueur` le fait bouger. */
  const avec = (fiches: readonly Fiche[], parLongueur = false) => lignesDeRubis<Fiche, Produit>({
    fiches, produits: produitsInventes,
    prix: (f, lg) => (f.categoryId === 'sup' && !parLongueur ? f.prixInvente : Math.round((f.prixInvente * COEF[lg]) / 500) * 500),
    duree: (f) => f.minutes,
    stock: (p) => p.stock,
  });
  const L1 = avec([...fichesInventees, ...TROIS]);
  dit('4b1 la fiche commande : 16 000, 9 000, 14 000 F au lieu des prix propres', [16000, 9000, 14000], [L1['OPT·VOL'].p, L1['OPT·FIN'].p, L1['NAT·FOR'].p]);
  dit('4b2 les mots dits : ceux de la fiche, sinon ceux de Rubis', ['travail des cheveux volumineux', 'travail adapté aux cheveux fins', 'Cheveux naturels'], [L1['OPT·VOL'].cl, L1['OPT·FIN'].cl, L1['NAT·FOR'].cl]);
  dit('4b3 le forfait de cheveux naturels reste dans le stock du paquet', { t: 'p', st: produitsInventes.find((x) => x.id === 'pr-cheveux-naturels')?.stock }, { t: L1['NAT·FOR'].t, st: L1['NAT·FOR'].st });
  dit('4b4 posé par longueur au Catalogue, il suit la longueur', [16000, 20000, 24000], avec([...fichesInventees, ...TROIS], true)['OPT·VOL'].p);
  dit('4b5 archivée, la ligne n est plus proposée', false, 'OPT·VOL' in avec([...fichesInventees, { ...TROIS[0], archived: true }, ...TROIS.slice(1)]));
  dit('4b6 sans fiche, le prix propre (un poste que le Catalogue n a pas encore atteint)', 15000, L0['OPT·VOL'].p);
  dit('4b7 la clé de la fiche est celle du moteur : la ligne du devis portera son identifiant', ['OPT·VOL', 'sv-opt-vol'], [cleDeLaFiche(TROIS[0], [...fichesInventees, ...TROIS]), ficheDeLaCle('OPT·VOL', [...fichesInventees, ...TROIS])?.id]);
  /* Le moteur : une tête volumineuse, mi-longue. */
  const etat: EtatRubis = { client: 'c-k', bilan: 0, locks: 136, longueur: 1, rep: { ...RICHE }, temps: 2 };
  const prixDuVolume = (L: DonneesRubis['L'], o: EtatRubis = {}) => {
    const v = rend({ ...etat, ...o }, donnees(L));
    const f = v.aEcrire as FaitsDeRubis;
    return [...new Set(f.propositions.flatMap((p) => p.lignes.filter((l) => l.id === 'OPT·VOL').map((l) => l.xof)))];
  };
  dit('4b8 le devis montre le prix de la fiche', [16000], prixDuVolume(L1));
  const LL = avec([...fichesInventees, ...TROIS], true);
  dit('4b9 … et, posé par longueur, celui de SA longueur (mi-longues)', [20000], prixDuVolume(LL));
  /* Le champ du prix, changé pour elle : « Remettre » dit le prix du Catalogue à sa longueur. */
  let champ: Record<string, unknown> | undefined;
  for (let bloc = 0; bloc < 10 && !champ; bloc++) {
    const v = rend({ ...etat, bloc, prixO: { 'OPT·VOL': 18000 } }, donnees(LL)) as unknown as { champs?: Record<string, unknown>[] };
    champ = (v.champs || []).find((c) => /volumineux/i.test(String(c.prixNom || '')));
  }
  dit('4b10 changé pour elle : son prix, « Remettre » au prix du Catalogue de sa longueur', [18000, true, 'Remettre 20 000 F'],
    [champ?.prixVal, champ?.aChange, String(champ?.remetsLabel ?? '').replace(/\s/g, ' ')]);
  /* « Garder pour toutes » : la fiche s'écrit, le document ne garde que le reste. */
  const ecran = readFileSync('src/apps/trone/routes/clients/rubis/LaConsultation.tsx', 'utf8');
  dit('4b11 « Garder pour toutes » écrit la fiche du Catalogue (prix fixe), la direction seule', [true, true, true, true],
    [/if \('prixM' in m\) \{\s*if \(direction\) \{/.test(ecran),
      /const f = ficheDeLaCle\(cle, services\);/.test(ecran),
      /setServices\(\(prev\) => prev\.map\(\(x\) => \{[\s\S]{0,200}const \{ prixParLongueur: _l, \.\.\.fixe \} = x;\s*return \{ \.\.\.fixe, priceXof: aLaFiche\[x\.id\] \};/.test(ecran),
      /prixPourToutesStore\.set\(sansFiche\);/.test(ecran)]);
  dit('4b12 un prix gardé avant sa fiche ne la recouvre pas', true,
    /const prixMSansFiche = Object\.fromEntries\(Object\.entries\(prixM\)\.filter\(\(\[cle\]\) => !ficheDeLaCle\(cle, services\)\)\);\s*const Savec: EtatRubis = \{ \.\.\.S, prixM: prixMSansFiche \};/.test(ecran));
  /* Le réglage SQL pose exactement ces fiches-là. */
  const sql = readFileSync('supabase/reglage_rubis_trois_prix_20261218.sql', 'utf8');
  const posees = [...sql.matchAll(/\('(sv-[a-z-]+)', jsonb_build_object\(\s*'id', '([^']+)', 'code', '([^']+)', 'name', '([^']+)',[\s\S]*?'priceXof', (\d+),[\s\S]*?'consultationAvant', true\)\)/g)]
    .map((m) => [m[1] === m[2] ? m[1] : 'id≠', m[3], m[4], Number(m[5])]);
  dit('4b13 le réglage pose trois fiches, aux identifiants et codes du moteur, aux prix de Yéman', [
    ['sv-opt-vol', 'OPT·VOL', 'Cheveux volumineux', 15000],
    ['sv-opt-fin', 'OPT·FIN', 'Cheveux fins', 10000],
    ['sv-nat-for', 'NAT·FOR', 'Cheveux naturels · forfait', 13500],
  ], posees);
  dit('4b14 … les mêmes que le code connaît, aux mêmes prix que ses prix propres', true,
    posees.every(([id, code, , xof]) => FICHES_DES_PRIX_PROPRES[code as string] === id && PRIX_PROPRES_DE_RUBIS[code as string]?.xof === xof));
  dit('4b15 … rangées dans les suppléments, consultation d abord, rejouable sans doublon', [3, 3, true],
    [(sql.match(/'categoryId', 'sup'/g) || []).length, (sql.match(/'consultationAvant', true/g) || []).length,
      /where not exists \(\s*select 1 from public\.catalog_services c\s*where c\.id = v\.id or c\.data->>'code' = v\.data->>'code'/.test(sql)]);
  dit('4b16 … et aucun mot interdit dans ce que la cliente lira', [], [L1['OPT·VOL'].cl, L1['OPT·FIN'].cl, L1['NAT·FOR'].cl, ...TROIS.map((f) => f.name)].filter((m) => INTERDITS.test(m)));
}

/* ══ 6 · LES RÈGLES DU DEVIS (lot 4c) ════════════════════════════════ */
{
  const argent = (xof: number) => `${String(xof).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} F`;
  const vol = { id: 'sv-opt-vol', code: 'OPT·VOL', name: 'Cheveux volumineux', priceXof: 17000 };
  const fin = { id: 'sv-opt-fin', code: 'OPT·FIN', name: 'Cheveux fins', priceXof: 10000, prixParLongueur: { court: 8000, 'mi-long': 10000, long: 12000 } };
  const paquet = { id: 'pr-cheveux-naturels', priceXof: 25000 };
  const frais = [{ nom: 'Carte, au terminal de la banque', pct: 2.3 }, { nom: 'Payer par MTN', pct: 1.6 }];
  const R = reglesDuDevis({ fiches: [vol, fin], produits: [paquet], frais, argent });
  const par = (id: string) => R.find((x) => x.id === id);
  dit('6a1 six sections, dans l ordre', ['propositions', 'cheveu', 'remise', 'argent', 'relance', 'gardes'], R.map((x) => x.id));
  dit('6a2 le cheveu : la fiche (fixe ou par longueur), le paquet de la Gamme, le prix propre sans fiche', [
    ['Cheveux volumineux', '17 000 F', 'fiche'], ['Cheveux fins', 'de 8 000 F à 12 000 F', 'fiche'],
    ['Cheveux naturels, le paquet de 75 locks', '25 000 F', 'gamme'], ['Cheveux naturels, moins d’un paquet', '13 500 F', 'propre'],
    ['Uniformisation d’une tige qu’elle apporte, fixation offerte', 'prix à poser', 'absent'],
    ...['court', 'mi-long', 'long'].map((t) => [`Création d’une tige par la Maison, ${t}, fixation offerte`, 'prix à poser', 'absent']),
  ], (par('cheveu')?.prix ?? []).map((p) => [p.quoi, p.prix, p.source]));
  dit('6a3 une fiche archivée se dit retirée', 'retiré du Catalogue',
    reglesDuDevis({ fiches: [{ ...vol, archived: true }], produits: [paquet], frais, argent }).find((x) => x.id === 'cheveu')?.prix?.[0].prix);
  dit('6a4 les cibles sont celles du moteur', true, /Confort \(\+ 40 %\), Signature \(\+ 75 %\)/.test(par('propositions')?.lignes[0] ?? '')
    && CIBLES_DE_RUBIS.confort === 1.4 && CIBLES_DE_RUBIS.signature === 1.75);
  dit('6a5 la remise : au-delà de 49 %, la direction', 'Au-delà de 49 % : la direction.', par('remise')?.lignes[1]);
  dit('6a6 l acompte et L37, les frais posés', ['Acompte : 30 % de ce qui reste dû.', 'Frais pour la cliente, aux taux des Paramètres : Carte, au terminal de la banque 2,3 % · Payer par MTN 1,6 %.'],
    [par('argent')?.lignes[0], par('argent')?.lignes.at(-1)]);
  dit('6a7 la relance : une seule, 3 jours après, à 10 h', 'Une seule, 3 jours après l’envoi, à 10 h (le dimanche passe au lundi).', par('relance')?.lignes[0]);
  dit('6a8 le rythme : celui que la question propose', ['Le rythme : de 4 à 12 semaines.', [4, 6, 8, 10, 12]], [par('gardes')?.lignes[1], rythmesProposes()]);
  dit('6a9 aucun mot interdit sur la page', [], chainesDe(R).filter((m) => INTERDITS.test(m)));
  /* Le moteur ne garde plus ses nombres en dur : la page et lui lisent les mêmes. */
  const moteur = readFileSync('src/shared/rubis-vue-pur.ts', 'utf8');
  dit('6a10 le moteur lit ses cibles, son seuil de remise et son paquet aux constantes', [0, 0, 0, true, 75],
    [(moteur.match(/tA \* 1\.4\b|tA \* 1\.75\b/g) || []).length, (moteur.match(/> 49\b|0\.49\b|Plus de 49 /g) || []).length, (moteur.match(/const LOT = 75/g) || []).length,
      /const visee = \[0, CIBLES_DE_RUBIS\.confort, CIBLES_DE_RUBIS\.signature, 0\]/.test(moteur), LOCKS_PAR_PAQUET]);
  dit('6a11 la remise du moteur dit le même seuil que la page', true, REMISE_SANS_LA_DIRECTION_PCT === 49
    && /Plus de \$\{REMISE_SANS_LA_DIRECTION_PCT\} % : la direction accorde\./.test(moteur));
  /* La page et sa place : l'onglet « Les règles » de Demandes. */
  const routes = readFileSync('src/apps/trone/routes/index.tsx', 'utf8');
  dit('6a12 l onglet « Les règles » de Demandes, et sa route', [true, true, true],
    [/\{ path: '\/la-consultation', label: 'Nouvelle consultation' \}, \{ path: '\/regles-du-devis', label: 'Les règles' \}/.test(routes),
      /\{ path: '\/regles-du-devis', label: 'Les règles du devis', icon: BookOpen, Component: lazy\(\(\) => import\('\.\/clients\/rubis\/LesRegles'\)\) \}/.test(routes),
      /ECRANS_NES_APRES_LES_DEPARTEMENTS: readonly string\[\] = \['\/la-consultation', '\/regles-du-devis',/.test(routes)]);
}

/* ══ 7 · LA SUR MESURE À LA MAIN (lot 5) ═════════════════════════════ */
{
  const massage: Fiche = { id: 'sv-massage', name: 'Massage du banc', categoryId: 'cat-inventee', prixInvente: 7000, minutes: 20 };
  const fon: Fiche = { id: 'sv-fon', name: 'Ɖɛkpɛ du banc', categoryId: 'cat-inventee', prixInvente: 4000, minutes: 15 };
  const vieille: Fiche = { id: 'sv-vieille', name: 'Vieille fiche du banc', categoryId: 'cat-inventee', prixInvente: 9000, minutes: 20, archived: true };
  const surDevis: Fiche = { id: 'sv-sur-devis', name: 'Sur devis du banc', categoryId: 'cat-inventee', prixInvente: 0, minutes: 0 };
  const huile: Produit = { id: 'pr-huile', name: 'Huile du banc', priceXof: 5000, stock: 2 };
  const fichesPlus = [...fichesInventees, massage, fon, vieille, surDevis];
  const produitsPlus = [...produitsInventes, huile];
  const libres = lignesLibresDeRubis<Fiche, Produit>({
    fiches: fichesPlus, produits: produitsPlus,
    prix: (f, lg) => Math.round((f.prixInvente * COEF[lg]) / 500) * 500,
    duree: (f, lg) => Math.round((f.minutes * COEF[lg]) / 15) * 15,
    stock: (p) => p.stock,
  });
  dit('7a1 le Catalogue libre : les fiches et le produit que Rubis ne connaît pas ; ni ses lignes, ni l archivée, ni le sur devis',
    [['pr-huile', 'sv-fon', 'sv-massage'], 'libre:sv-massage', [7000, 9000, 10500], 'p', 1],
    [Object.keys(libres).sort(), libres['sv-massage'].e, libres['sv-massage'].p, libres['pr-huile'].t, libres['pr-huile'].li]);
  const DL = donnees({ ...libres, ...lignes(fichesPlus, produitsPlus) });
  const base: EtatRubis = { client: 'c-k', bilan: 4, locks: 136, longueur: 1, rep: { ...RICHE, rythme_choisi: '8 semaines' }, horizon: 'trimestre', temps: 2 };
  const noms = (etat: EtatRubis) => faitsDe(etat, DL).propositions.map((p) => p.nom);
  dit('7a2 « 4 » montre la Sur mesure, en dernier, dès qu il y a un devis', ['Sur mesure', true], [noms({ ...base, env: 4 }).at(-1), noms({ ...base, env: 4 }).length >= 3]);
  const main: EtatRubis = { ...base, edits: { 3: { libres: ['sv-massage'] } } };
  const fm = faitsDe(main, DL);
  const sm = fm.propositions.at(-1);
  dit('7a3 une ligne posée à la main : la Sur mesure part avec 3, en dernier, la ligne au prix de sa tête, au total',
    ['Sur mesure', 3, 9000, true], [sm?.nom, fm.propositions.length, sm?.lignes.find((l) => l.id === 'sv-massage')?.xof, !!sm && sm.lignes.reduce((s, l) => s + (l.deduit ? 0 : l.xof), 0) === sm.total]);
  dit('7a4 … avec 2 : Essentiel et Sur mesure', ['Essentiel', 'Sur mesure'], noms({ ...main, env: 2 }));
  dit('7a5 … avec 4 : toutes, la Sur mesure en dernier', ['Sur mesure', true], [noms({ ...main, env: 4 }).at(-1), noms({ ...main, env: 4 }).length >= 3]);
  const avecHuile = faitsDe({ ...base, edits: { 3: { libres: ['pr-huile'] } } }, DL).propositions.at(-1);
  dit('7a6 un produit de la Gamme se pose « chez vous »', true, !!avecHuile?.lignes.some((l) => l.id === 'pr-huile' && l.produit && l.chezElle && l.xof === 5000));
  const f4 = faitsDe({ ...base, env: 4 }, DL);
  dit('7a7 Rubis ne conseille jamais la Sur mesure', [true, true], [fm.propositions[fm.conseillee]?.nom !== 'Sur mesure', f4.propositions[f4.conseillee]?.nom !== 'Sur mesure']);
  const patches: Record<string, any>[] = [];
  const ctxP = contexte({ pose: (m) => patches.push(m) });
  const v = rend({ ...main, ajuste: true, cherche: 'huile' }, DL, ctxP);
  const carte = v.marches.find((m: any) => m.nom === 'Sur mesure');
  dit('7a8 en ajustant la Sur mesure : la recherche, « Huile du banc · 5 000 » trouvée ; rien de tel sur l Essentiel',
    [true, ['Huile du banc · 5 000'], false], [carte?.aCherche, carte?.trouves.map((t: any) => t.t), !!v.marches[0].aCherche]);
  carte.trouves[0].on();
  dit('7a9 la toucher la pose dans les libres et vide la recherche', [['sv-massage', 'pr-huile'], ''], [patches.at(-1)?.edits?.[3]?.libres, patches.at(-1)?.cherche]);
  dit('7a10 les lettres fon se cherchent en latin : « dekpe » trouve Ɖɛkpɛ', true,
    rend({ ...main, ajuste: true, cherche: 'dekpe' }, DL, ctxP).marches.find((m: any) => m.nom === 'Sur mesure').trouves.some((t: any) => /Ɖɛkpɛ du banc/.test(t.t)));
  dit('7a11 une ligne déjà posée ne se retrouve pas', [], rend({ ...main, ajuste: true, cherche: 'massage' }, DL, ctxP).marches.find((m: any) => m.nom === 'Sur mesure').trouves);
  const ligneSM = carte.groupes.flatMap((g: any) => g.lignes).find((l: any) => l.t === 'Massage du banc');
  ligneSM.ret();
  dit('7a12 la croix retire la ligne libre, et elle seule', [[], [], []], [patches.at(-1)?.edits?.[3]?.libres, patches.at(-1)?.edits?.[3]?.ret, patches.at(-1)?.edits?.[3]?.aj]);
  dit('7a13 l écart de la Sur mesure se dit sur la plus riche des autres, « à la main »', true, /% sur (la (Signature|Confort)|l’Essentiel) · à la main$/.test(carte.ecart));
  dit('7a14 « 4 » se touche dès qu il y a un devis', [true, 4], [!/dashed/.test(v.presets[2].style), (v.presets[2].on(), patches.at(-1)?.env)]);
  dit('7a15 le texte du calcul dit qu elle part toujours', true, / La Sur mesure, faite à la main, part toujours\./.test(v.calcul));
  const cible = (cle: string) => { const p = produitsPlus.find((x) => x.id === cle); if (p) return { produitId: p.id, nom: p.name }; const f = ficheDeLaCle(cle, fichesPlus); return f ? { serviceId: f.id, nom: f.name } : undefined; };
  const pieceSM = lignesDuDevis(fm.propositions[fm.propositions.length - 1], { cible, id: () => 'l' });
  dit('7a16 la pièce du devis porte la ligne, reliée à sa fiche, à son prix', true, pieceSM.some((l) => l.serviceId === 'sv-massage' && l.unitXof === 9000 && l.qty === 1));
  dit('7a17 la page des règles dit la Sur mesure à la main', true,
    /^Sur mesure : « Envoyer 4 » la montre\. .*Faite à la main, elle part toujours\.$/.test(reglesDuDevis({ fiches: [], produits: [], frais: [], argent: (x) => `${x} F` }).find((x) => x.id === 'propositions')?.lignes[1] ?? ''));
  dit('7a18 aucun mot interdit dans un devis fait à la main', [], chainesDe({ doc: fm.doc, messageDevis: fm.messageDevis, propositions: fm.propositions.map((p) => p.lignes.map((l) => [l.nom, l.clair, l.dit])) }).filter((m) => INTERDITS.test(m)));
}

/* ══ 7 bis · LE DEVIS D'UNE CRÉATION (Yéman, 30 décembre 2026) ══════════
   Essentiel : VÈKPÈ™ seul. Confort : VÈKPÈ™ × GBÈJÍ™. Signature : le Confort
   et plus. 150 locks mi-longues : 180 000, 243 000 et 306 000 F. */
{
  const L = { ...L0 } as Record<string, any>;
  const PRIX: Record<string, number> = { 'ATL·I·VEK': 180000, 'ATL·I·EXT': 210000, 'ATL·II·VEN·E': 26000, 'sv-gbeji-sublimation': 15000, 'PLT·10·M': 25000, 'OPT·TIG·M': 1361 };
  for (const [k, x] of Object.entries(PRIX)) L[k] = { ...L[k], p: [x, x, x] };
  const DC = donnees(L as typeof L0);
  const etat: EtatRubis = { client: 'c-k', bilan: 0, locks: 150, longueur: 1, temps: 2, rep: { f1_deja: 'Jamais' } };
  const f = faitsDe(etat, DC);
  const [ess, conf, sig] = f.propositions;
  dit('10a1 Essentiel, Confort, Signature : 180 000, 243 000, 306 000', [['Essentiel', 180000], ['Confort', 243000], ['Signature', 306000]], f.propositions.map((p) => [p.nom, p.net]));
  dit('10a2 l Essentiel est la création seule', ['ATL·I·VEK'], ess.lignes.map((l) => l.id));
  dit('10a3 le Confort : trois entretiens à 6, 12 et 18 semaines, 26 000 barrés, 21 000 dus', [[6, 26000, 5000, 21000], [12, 26000, 5000, 21000], [18, 26000, 5000, 21000]],
    conf.lignes.filter((l) => l.id === 'ATL·II·VEN·E').map((l) => [l.w, l.brut, l.remise, l.xof]));
  dit('10a4 la Signature : six entretiens, une sublimation offerte à 12, 24 et 36', [[6, 12, 18, 24, 30, 36], [[12, 0, 15000], [24, 0, 15000], [36, 0, 15000]]],
    [sig.lignes.filter((l) => l.id === 'ATL·II·VEN·E').map((l) => l.w), sig.lignes.filter((l) => l.id === 'sv-gbeji-sublimation').map((l) => [l.w, l.xof, l.brut])]);
  dit('10a5 … ou le soin hydratant, à son choix, au même total', [306000, 3, 0], (() => { const g = faitsDe({ ...etat, soinOffert: 'PLT·10·M' }, DC).propositions[2]; return [g.net, g.lignes.filter((l) => l.id === 'PLT·10·M' && l.xof === 0).length, g.lignes.filter((l) => l.id === 'sv-gbeji-sublimation').length]; })());
  dit('10a6 la création garde son prix partout', [undefined, undefined, undefined], f.propositions.map((p) => p.lignes.find((l) => l.id === 'ATL·I·VEK')?.remise));
  dit('10a7 le Confort est conseillé', 'Confort', f.propositions[f.conseillee].nom);
  const v = rend(etat, DC) as any;
  dit('10b1 la carte barre le prix normal et dit ce qu elle économise', [['', ''], ['258 000 F', 'Économiser 15 000 F'], ['381 000 F', 'Économiser 75 000 F']], v.marches.map((m: any) => [m.normal, m.economie].map((t: string) => t.replace(/\u00A0/g, ' '))));
  dit('10b2 trois entretiens se lisent en une ligne', [['GBÈJÍ™ Essentiel × 3', '63 000', '78 000', '− 20 %']], v.marches[1].groupes.flatMap((g: any) => g.lignes).filter((l: any) => /GBÈJÍ/.test(l.t)).map((l: any) => [l.t, l.p, l.barre, l.etiquette].map((t: string) => t.replace(/\u00A0/g, ' '))));
  dit('10b3 … et leurs semaines', true, /semaines 6, 12 et 18 · à régler d’avance/.test(v.marches[1].groupes.flatMap((g: any) => g.lignes).find((l: any) => /GBÈJÍ/.test(l.t)).pq));
  dit('10b4 en ajustant, chaque venue a sa ligne', 3, (rend({ ...etat, ajuste: true }, DC) as any).marches[1].groupes.flatMap((g: any) => g.lignes).filter((l: any) => /GBÈJÍ/.test(l.t)).length);
  dit('10b5 l offert se lit « Offert »', ['Offert'], v.marches[2].groupes.flatMap((g: any) => g.lignes).filter((l: any) => /Sublimation/.test(l.t)).map((l: any) => l.p));
  const g10 = faitsDe({ ...etat, rem: '10 %' }, DC);
  dit('10c1 la remise globale touche les trois, au 500 F supérieur', [162000, 219000, 275500], g10.propositions.map((p) => p.net));
  const v10 = rend({ ...etat, rem: '10 %' }, DC) as any;
  dit('10c2 … et l Essentiel barre alors son prix', ['180 000 F', 'Remise globale − 10 %', 'Économiser 18 000 F'], [v10.marches[0].normal, v10.marches[0].rem, v10.marches[0].economie].map((t: string) => t.replace(/\u00A0/g, ' ')));
  dit('10c3 60 % : refusé sans la direction, accordé avec elle', [180000, 72000], [faitsDe({ ...etat, rem: '60 %' }, DC).propositions[0].net, faitsDe({ ...etat, rem: '60 %' }, DC, contexte({ direction: true })).propositions[0].net]);
  dit('10c4 jamais plus que le total', 0, faitsDe({ ...etat, rem: '150 %' }, DC, contexte({ direction: true })).propositions[0].net);
  const t = faitsDe({ ...etat, rep: { f1_deja: 'Jamais', f1_apporte: 'La Maison les crée', f1_tige_taille: 'Mi-long', f1_tiges: 150 } }, DC);
  dit('10d1 avec des tiges, les trois portent VÈKPÈ™ Extensions, et leurs tiges en plus, sans petite monnaie', [['ATL·I·EXT', 204500], ['ATL·I·EXT', 204500], ['ATL·I·EXT', 204500]],
    t.propositions.map((p) => [p.lignes[0].id, p.lignes.find((l) => l.id === 'OPT·TIG·M')?.xof]));
  const cible = (cle: string) => { const x = ficheDeLaCle(cle, fichesInventees); return x ? { serviceId: x.id, nom: x.name } : undefined; };
  const piece = lignesDuDevis(sig, { cible, id: () => 'l' });
  dit('10e1 la pièce tombe au franc : le brut, la remise à côté', 306000, piece.reduce((s, l) => s + l.qty * l.unitXof - (l.discountXof ?? 0), 0));
  dit('10e2 … chaque entretien à sa semaine, relié à sa fiche', [6, 12, 18, 24, 30, 36], piece.filter((l) => l.serviceId === cible('ATL·II·VEN·E')?.serviceId).map((l) => l.semaine));
  dit('10e3 … le soin offert le dit', true, piece.filter((l) => l.unitXof === 15000).every((l) => l.discountXof === 15000 && /offert$/.test(l.enClair ?? '') && !/remise offert/.test(l.enClair ?? '')));
  const offre = offreDeRubis(f, { cible, jour: '2026-12-30', places: [] })!;
  dit('10e4 son téléphone : trois lignes pour la Signature', 3, offre.modeles[2].contenu?.length);
  dit('10e5 … dites en une fois', true, /× 6 · semaines 6, 12, 18, 24, 30 et 36 · remise − 20.%$/.test(offre.modeles[2].contenu?.[1] ?? '') && /× 3 · semaines 12, 24 et 36 · offert$/.test(offre.modeles[2].contenu?.[2] ?? ''));
  dit('10f1 rien ne promet la maturité, ni petite monnaie', [], chainesDe({ v, doc: f.doc }).filter((m) => /maturité des locks|jusqu’à maturité/i.test(m)));
  dit('10f2 aucun mot interdit', [], chainesDe({ d: f.doc, m: f.messageDevis, p: f.propositions, t: t.propositions, td: t.doc, r: v.docProps }).filter((m) => INTERDITS.test(m)));
}

/* ══ 8 · RÉPARER OU RECOMMENCER (23 décembre 2026) ══════════════════════
   Des locks nées ailleurs, un tracé à refaire, plus de volume : quatre voies
   à comparer, chacune son geste, le même lavage et la même reprise. */
{
  const PRIX: Record<string, number> = { 'PLT·05·ESS·C': 10000, 'ATL·II·L': 25000, 'sv-finfin-legere': 20000, 'ATL·IV·GBE·C': 60000, 'ATL·IV·GBP·C': 90000, 'ATL·I·VEK': 105000, 'ATL·I·EXT': 105000, 'PLT·45·STD': 30000 };
  const L = { ...L0 } as Record<string, any>;
  for (const [k, x] of Object.entries(PRIX)) L[k] = { ...L[k], p: [x, x, x] };
  const DV = donnees(L as typeof L0);
  const rep = {
    f4_nees: 'Ailleurs', f4_souhaits: ['Plus de volume', 'Refaire le tracé', 'Des locks de même taille'], f4_cible: 100,
    f4_trace_actuel: 'Inexistant', f4_trace: 'Écailles', f4_tailles: 'Très inégales', f4_rallonges: 'Se défont', f4_lachees: 4,
    f4_fragiles: ['Tempes'], f4_residus: ['Arrière'], lavage_maison: 'Essentiel',
  };
  const scene: EtatRubis = { client: 'c-k', bilan: 3, locks: 78, longueur: 1, temps: 3, issue: 'choisit', choix: 3, date: 0, rep };
  const f = faitsDe(scene, DV);
  const v = rend(scene, DV);
  const ids = (i: number) => f.propositions[i]?.lignes.map((l) => l.id);
  dit('8a1 quatre voies, dans l ordre, sans rien toucher', ['Réparation douce', 'Réparation complète', 'Reconstruction intensive', 'Nouveau départ'], f.propositions.map((p) => p.nom));
  dit('8a2 les trois réparations : le geste, plus le même lavage et la même reprise', [70000, 110000, 140000], f.propositions.slice(0, 3).map((p) => p.total));
  dit('8a3 un défaisage ne se répare jamais : il n est que dans le nouveau départ', [false, false, false, true], [0, 1, 2, 3].map((i) => !!ids(i)?.includes('PLT·45·STD')));
  dit('8a4 la création suit les locks voulues (100, Médium), et le dit', [true, '100 locks'], [!!ids(3)?.includes('ATL·I·VEK'), v.marches[3].groupes.flatMap((g: any) => g.lignes).map((l: any) => `${l.t} ${l.pq}`).join(' ').match(/100 locks/)?.[0]]);
  dit('8a5 un autre tracé, plus de volume : le nouveau départ est conseillé', 3, f.conseillee);
  dit('8a6 sans tracé ni volume à changer : les réparations seules, jamais le nouveau départ', ['Réparation douce', 'Réparation complète', 'Reconstruction intensive'],
    faitsDe({ ...scene, choix: 0, rep: { ...rep, lavage_maison: undefined, f4_souhaits: ['Garder ses locks'], f4_trace_actuel: 'Net', f4_trace: undefined, f4_cible: undefined } }, DV).propositions.map((p) => p.nom));
  dit('8a7 « Aucune » rend la consultation d avant', ['Essentiel'], faitsDe({ ...scene, choix: 0, rep: { ...rep, f4_voies: ['Aucune'], f4_protocole: 'Légère' } }, DV).propositions.slice(0, 1).map((p) => p.nom));
  dit('8a14 défaire un jour, créer un autre : le lavage avec le défaisage, la reprise avec la création', [['PLT·45·STD', 0], ['PLT·05·ESS·C', 0], ['ATL·I·VEK', 1], ['ATL·II·L', 1]],
    f.propositions[3].lignes.map((l) => [l.id, l.w] as [string, number]).sort((a, b) => a[1] - b[1] || (a[0] === 'PLT·45·STD' || a[0] === 'ATL·I·VEK' ? -1 : 1)));
  {
    const ls = lignesDuDevis(f.propositions[3], { cible, id: () => 'l' });
    dit('8a15 … la place choisie est celle du défaisage seul, la création dite « un autre jour »', [false, true, 1], [
      seanceDesLignes(ls).some((x) => ls.find((l) => l.serviceId === x && /100 locks/.test(l.enClair ?? ''))), ls.some((l) => /un autre jour/.test(l.enClair ?? '')), ls.find((l) => /100 locks/.test(l.enClair ?? ''))?.semaine]);
    dit('8a15b … la pièce marque « un autre jour » sur ces lignes-là, et sur elles seules', [true, true], [ls.filter((l) => l.semaine === 1).every((l) => l.autreJour === true), ls.filter((l) => !l.semaine).every((l) => !l.autreJour)]);
    const f1 = faitsDe({ ...scene, bilan: 0, locks: 100, choix: 0, rep: { f1_deja: 'À défaire' } }, DV);
    dit('8a16 … la même règle quand elle vient droit en création', [true, true], [f1.propositions.every((p) => p.lignes.filter((l) => l.id.startsWith('PLT·45')).every((l) => l.w === 0)), f1.propositions.every((p) => p.lignes.filter((l) => /ATL·I·|FFT·I·/.test(l.id)).every((l) => l.w === 1))]);
    dit('8a17 … sans défaisage, la création reste le jour même', true, faitsDe({ ...scene, bilan: 0, locks: 100, choix: 0, rep: { f1_deja: 'Jamais' } }, DV).propositions.every((p) => p.lignes.filter((l) => /ATL·I·|FFT·I·/.test(l.id)).every((l) => l.w === 0)));
    dit('8a18 nulle part « dans 1 semaines »', [], chainesDe({ v: rend(scene, DV), f }).filter((m) => /1 semaines\b/.test(m) && !/1[0-9] semaines/.test(m)).slice(0, 3));
  }
  const reduit = faitsDe({ ...scene, prixO: { 'ATL·I·VEK': 100000 } }, DV);
  dit('8a8 un prix convenu pour elle seule baisse sa voie, pas les autres', [70000, 110000, 140000, f.propositions[3].total - 5000], reduit.propositions.map((p) => p.total));
  dit('8a9 le bilan de réparation : où, vu, fait', [
    'Arrière : des résidus dans les locks. Locks défaites, puis shampoing, avant la création.',
    'Cheveux ajoutés : la greffe se défait : 4 locks relâchées. Défaites, puis recréées.',
    'Tailles : des locks très inégales. Des locks de même taille dans la création.',
    'Tempes : des locks fragiles. À ménager, du défaisage à la création.',
    'Tracé : tracé inexistant. Nouveau tracé en écailles : avec le nouveau départ.',
    'Volume : 78 locks aujourd’hui. 100 locks : avec le nouveau départ.',
  ], f.doc.reparation);
  const offre = offreDeRubis(f, { cible, jour: AUJOURDHUI, places: PLACES.map((x) => ({ jour: x.iso, heure: x.heure })) });
  dit('8a13 rien de plus à répondre : lavage et reprise se posent seuls, au même prix', [70000, 110000, 140000], faitsDe({ ...scene, rep: { ...rep, lavage_maison: undefined } }, DV).propositions.slice(0, 3).map((p) => p.total));
  dit('8a10 son téléphone reçoit les quatre voies et trois places', [4, 3], [(offre as any)?.propositions?.length ?? (offre as any)?.modeles?.length, (offre as any)?.places?.length]);
  /* Elle change d'avis : venue réparer, elle recommence, puis revient. */
  {
    let etat: EtatRubis = { ...scene, temps: 1, issue: null, choix: null, date: null, bloc: 1, prixO: { 'ATL·I·VEK': 100000 } };
    const ctxP = contexte({ pose: (m) => { etat = { ...etat, ...m } as EtatRubis; } });
    const touche = (debut: string) => { const ch = (rend(etat, DV, ctxP) as any).champs.flatMap((c: any) => c.options).find((o: any) => o.t === debut); ch.on(); };
    dit('8b1 « Comparer » est suggéré, et dit pourquoi', ['Suggéré', 'Tracé à refaire · Plus de volume · Tailles inégales · Greffes à reprendre'], (() => { const c = (rend(etat, DV, ctxP) as any).champs.find((x: any) => x.label === 'Le chemin'); return [c.tag, c.note]; })());
    const avant = { ...(etat.rep as object) };
    touche('Réparer');
    dit('8b2 « Réparer » : trois réparations', ['Réparation douce', 'Réparation complète', 'Reconstruction intensive'], faitsDe({ ...etat, temps: 2 }, DV).propositions.map((p) => p.nom));
    touche('Recommencer');
    const g = faitsDe({ ...etat, temps: 2 }, DV);
    dit('8b3 « Recommencer » : la Création, 100 locks, le prix convenu gardé', [0, 100, 78, 'Réparation, puis Nouveau projet'], [etat.bilan, etat.locks, (etat.rep as any).f4_passage, g.court]);
    const l0 = g.propositions[0].lignes;
    dit('8b4 … son devis défait puis crée, sans réparation', [30000, 100000, false], [l0.find((l) => l.id === 'PLT·45·STD')?.xof, l0.find((l) => l.id === 'ATL·I·VEK')?.xof, g.propositions.some((p) => p.lignes.some((l) => LIGNES_DE_RUBIS[l.id]?.[0] === 'Réparation'))]);
    dit('8b5 … son bilan suit, sans plus promettre de réparation', [6, false], [g.doc.reparation?.length, /réparer|Reprendre la greffe|Uniformiser/.test((g.doc.reparation ?? []).join(' '))]);
    {
      const prise = contexte({ consultationPrise: 9000, consultation: () => 12000 });
      const avecP = (plus: EtatRubis) => faitsDe({ ...scene, ...plus }, DV, prise);
      dit('8c1 le nouveau départ déduit seul la consultation prise', [9000, true], [avecP({}).consultationDeduite, avecP({}).aPayer === f.propositions[3].net - 9000]);
      dit('8c2 … la création directe aussi', 9000, avecP({ bilan: 0, locks: 100, choix: 0, rep: { f1_deja: 'À défaire' } }).consultationDeduite);
      dit('8c3 … un toucher la retire', 0, avecP({ koko: false }).consultationDeduite);
      dit('8c4 … aucune consultation à l agenda : rien ne se déduit seul', 0, f.consultationDeduite);
      dit('8c5 … un suivi ne la déduit pas de lui-même', 0, faitsDe({ ...SUIVI, issue: 'choisit', choix: 1, date: 0 }, donnees(), prise).consultationDeduite);
      /* LA CONSULTATION NE SE DÉDUIT QUE DU NOUVEAU DÉPART (Yéman, 23 décembre 2026 : « à défalquer sur la proposition 4
         uniquement ») : une réparation choisie ne déduit rien ; le téléphone porte la déduction sur ce seul modèle. */
      const oP = offreDeRubis(avecP({}), { cible, jour: AUJOURDHUI, places: [] });
      dit('8c6 … le téléphone la reçoit déduite, sur le Nouveau départ seul, sans déduction globale', [[0, 0, 0, 9000], undefined, 9000], [oP?.modeles.map((m) => m.deductionXof), oP?.deductionXof, oP ? f.propositions[3].net - totalDeLOffre(oP as OffreDuDevis, { modele: oP.modeles[3].id }) : null]);
      dit('8c7 une réparation choisie ne déduit rien, même consultation prise', [0, true, 0], [avecP({ choix: 0 }).consultationDeduite, avecP({ choix: 0 }).aPayer === f.propositions[0].net, oP ? f.propositions[0].net - totalDeLOffre(oP as OffreDuDevis, { modele: oP.modeles[0].id }) : null]);
      dit('8c8 … chaque proposition sait ce qu elle déduit', [0, 0, 0, 9000], avecP({}).propositions.map((p) => p.consultationDeduite));
      dit('8c9 … l acompte de chaque carte se compte sur son net, la consultation ôtée du seul Nouveau départ', f.propositions.map((p, i) => Math.round((p.net - (i === 3 ? 9000 : 0)) * 0.3)),
        (rend(scene, DV, prise) as any).marches.map((m: any) => Number(String(m.duree).replace(/.*Acompte /, '').replace(/\D/g, ''))));
      dit('8c10 … le bouton le dit, et la note aussi', [true, true, true], (() => { const w = rend(scene, DV, prise) as any; return [w.aKoko, /^Consultation réglée · 9\u00A0000\u00A0F · sur le Nouveau départ$/.test(w.kokoLabel), / déduits du Nouveau départ seulement\.$/.test(w.calcul)]; })());
      dit('8c11 … trois réparations sans Nouveau départ : rien ne se déduit, le bouton se tait', [0, 0, false, undefined], (() => {
        const e: EtatRubis = { ...scene, choix: 0, koko: true, rep: { ...rep, f4_chemin: 'Réparer', f4_voies: ['Réparation douce', 'Réparation complète', 'Reconstruction intensive'] } };
        const g2 = faitsDe(e, DV, prise); return [g2.consultationDeduite, g2.consultationReglee, (rend(e, DV, prise) as any).aKoko, offreDeRubis(g2, { cible, jour: AUJOURDHUI, places: [] })?.deductionXof];
      })());
      dit('8c12 … une création directe déduit toujours pour toutes ses propositions, comme avant', [9000, true], (() => { const c = avecP({ bilan: 0, locks: 100, choix: 0, rep: { f1_deja: 'À défaire' } }); const oc = offreDeRubis(c, { cible, jour: AUJOURDHUI, places: [] }); return [oc?.deductionXof, !!oc && oc.modeles.every((m) => m.deductionXof === undefined)]; })());
    }
    dit('8d1 le détox est dans les trois réparations, en plus, à son prix, jamais dit compris, et pas dans le nouveau départ', [[true, true, true, false], true, 0], [
      f.propositions.map((p) => p.lignes.filter((l) => l.id === 'PLT·20·C' && l.w === 0 && l.xof > 0).length === 1),
      f.propositions.every((p) => p.total === p.lignes.reduce((t, l) => t + l.xof, 0)), v.marches.filter((m: any) => /WÈWÈ/.test(m.compris)).length]);
    dit('8d2 « Recommencer » : défaisage, shampoing, création, reprise, dans chaque proposition', true,
      g.propositions.every((p) => [/^PLT·45/, /^PLT·05/, /^ATL·I·/, /^ATL·II·/].every((x) => p.lignes.some((l) => x.test(l.id)))));
    dit('8d4 … sans détox : tous les locks sont défaits', false, g.propositions.some((p) => p.lignes.some((l) => /^PLT·(20|60)/.test(l.id) && l.w === 0)));
    dit('8d3 … une création sans locks à défaire garde son devis d avant', false, faitsDe({ ...scene, bilan: 0, locks: 100, choix: 0, rep: { f1_deja: 'Jamais' } }, DV).propositions.some((p) => p.lignes.some((l) => /^PLT·05|^ATL·II·/.test(l.id) && l.w === 0)));
    /* « Avoir l'option de retirer les à prévoir et laisser au besoin » (23 décembre 2026) */
    {
      let e2: EtatRubis = { ...scene, temps: 2 };
      const ctx2 = contexte({ pose: (m) => { e2 = { ...e2, ...m } as EtatRubis; } });
      const vue = () => rend(e2, DV, ctx2) as any;
      const n = vue().aPrevoir.length;
      dit('8g1 des choses à prévoir se présentent, chacune avec son ×', [true, true], [n > 0, vue().aPrevoir.every((x: any) => typeof x.ret === 'function')]);
      const premier = vue().aPrevoir[0]?.t;
      vue().aPrevoir[0]?.ret();
      dit('8g2 un × la retire : elle sort de la liste, une puce « Remettre » la garde, le téléphone et le bilan ne la portent plus', [n - 1, 'Remettre · ' + premier, false, false],
        [vue().aPrevoir.length, vue().aRemettre[0]?.t, vue().aPrevoir.some((x: any) => x.t === premier), (vue().dv?.aPrevoir ?? []).some((x: any) => String(x.t).indexOf(premier) === 0)]);
      dit('8g3 … tout retiré, le bloc reste pour les remettre', true, (() => { while (vue().aPrevoir.length) vue().aPrevoir[0].ret(); return vue().aAPrevoir && vue().aRemettre.length === n; })());
      while (vue().aRemettre.length) vue().aRemettre[0].on();
      dit('8g4 … « Remettre » les rend toutes, dans le même ordre', [n, 0, premier], [vue().aPrevoir.length, vue().aRemettre.length, vue().aPrevoir[0]?.t]);
    }
    {
      const suite = (p: any) => p.lignes.map((l: any) => LIGNES_DE_RUBIS[l.id]?.[0]).filter((e: string) => ['Défaisage', 'Lavage', 'Réparation', 'Création', 'Reprise'].includes(e)).join(' > ');
      const REPA = 'Lavage > Réparation > Reprise'; const NEUVE = 'Défaisage > Lavage > Création > Reprise';
      dit('8e1 l ordre des gestes : shampoing, réparation, reprise ; défaisage, shampoing, création, reprise', [REPA, REPA, REPA, NEUVE], f.propositions.map(suite));
      dit('8e2 … le même à l écran', true, v.marches.slice(0, 3).every((m: any) => { const t = m.groupes[0].lignes.map((l: any) => l.t).join(' '); return t.indexOf('KL') < t.indexOf('FÍNFÍN') && t.indexOf('FÍNFÍN') < t.indexOf('SÍNSIN'); }));
      dit('8e3 … en création directe aussi', true, g.propositions.every((p) => suite(p) === NEUVE));
    }
    /* 8f · LES TIGES (Yéman, 23 décembre 2026) : les siennes à uniformiser, fixation offerte ; ou créées par la Maison. */
    {
      const apporte = (rep2: any, plus: EtatRubis = {}) => ({ ...scene, ...plus, rep: { ...rep, f1_apporte: 'Elle les apporte', ...rep2 } });
      /* Les prix par tige vivent au Catalogue seul (24 décembre 2026) : la scène les pose sur leurs fiches. */
      const PRIX_TIGES: Record<string, number> = { 'OPT·UNI': 700, 'OPT·TIG·C': 800, 'OPT·TIG·M': 900, 'OPT·TIG·L': 1000 };
      const auCat = (prixDe: Record<string, number>) => ({ ...DV, L: { ...DV.L, ...Object.fromEntries(Object.entries(prixDe).map(([k, x]) => [k, { ...(DV.L as any)[k], p: x, fi: FICHES_DES_PRIX_PROPRES[k] }])) } }) as typeof DV;
      const DVT = auCat(PRIX_TIGES);
      const prixTige: EtatRubis = {};
      const h = faitsDe(apporte({}, prixTige), DVT);
      const tiges = (p: any) => p.lignes.filter((l: any) => /^OPT·(UNI|TIG·[CML]|FIX)$/.test(l.id)).map((l: any) => [l.id, l.n, l.xof, l.w]);
      dit('8f1 dans le nouveau départ seul : 100 tiges, une seule ligne, le jour de la création', [[], [], [], [['OPT·UNI', 100, 70000, 1]]], h.propositions.map(tiges));
      dit('8f2 … le total monte d autant, les réparations ne bougent pas', [0, 0, 0, 70000], h.propositions.map((p, i) => p.total - f.propositions[i].total));
      dit('8f3 … dans l ordre : création, uniformisation, reprise', ['ATL·I·EXT', 'OPT·UNI', 'ATL·II·L'], h.propositions[3].lignes.filter((l) => l.w === 1).map((l) => l.id).slice(0, 3));
      const lus = lignesDuDevis(h.propositions[3], { cible, id: () => 'l' });
      dit('8f4 … la pièce : 100 × 700, la fixation dite offerte sur la même ligne', [[100, 700], [100, 700, true]], [lus.filter((l) => /tiges/i.test(l.label) && l.unitXof > 0).map((l) => [l.qty, l.unitXof])[0], lus.filter((l) => /fixation offerte/.test(l.enClair ?? '')).map((l) => [l.qty, l.unitXof, true])[0]]);
      dit('8f5 le nombre se change', 28000, faitsDe(apporte({ f1_tiges: 40 }, prixTige), DVT).propositions[3].lignes.find((l) => l.id === 'OPT·UNI')?.xof);
      const creees = (taille?: string): EtatRubis => ({ ...scene, ...prixTige, bilan: 0, locks: 100, choix: 0, rep: { f1_deja: 'Jamais', f1_apporte: 'La Maison les crée', ...(taille ? { f1_tige_taille: taille } : {}) } });
      const c = faitsDe(creees('Mi-long'), DVT);
      dit('8f6 créées par la Maison : trois tailles, trois prix, sans ligne de fixation, le jour même', [80000, 90000, 100000], ['Court', 'Mi-long', 'Long'].map((t) => {
        const ps = faitsDe(creees(t), DVT).propositions.map(tiges);
        return ps.length > 1 && ps.every((x) => x.length === 1 && x[0][1] === 100 && x[0][3] === 0) ? ps[0][0][2] : ps;
      }));
      /* 8f17 · LA FIXATION SUIT SA LIGNE (Yéman, 30 décembre 2026) : jamais seule, offerte dans les deux cas. */
      {
        const PORTE: EtatRubis = { ...scene, bilan: 0, locks: 100, temps: 2, ajuste: true, rep: { f1_deja: 'Jamais', f1_apporte: 'Elle les apporte' } };
        let e4: EtatRubis = PORTE;
        const c4 = contexte({ pose: (m) => { e4 = { ...e4, ...m }; } });
        const lignes4 = (i: number) => (rend(e4, DVT, c4) as any).marches[i].groupes.flatMap((g: any) => g.lignes);
        const desTiges4 = (i: number) => lignes4(i).filter((l: any) => /tiges|fixation/i.test(l.t + ' ' + l.pq)).map((l: any) => [l.t.split(' · ')[0], /fixation offerte/.test(l.pq)]);
        dit('8f17 elle les apporte : l uniformisation seule, fixation offerte dessus', [['Uniformisation des tiges', true]], desTiges4(0));
        lignes4(0).find((l: any) => /^Uniformisation/.test(l.t)).ret();
        dit('8f18 … retirée, aucune fixation ne reste derrière ; les autres propositions la gardent', [[], [['Uniformisation des tiges', true]]], [desTiges4(0), desTiges4(1)]);
        const remettre = (rend(e4, DVT, c4) as any).marches[0].ajouts.filter((a: any) => /tiges/i.test(a.t));
        dit('8f19 … « Remettre » ne propose qu elle', ['Remettre · Uniformisation des tiges'], remettre.map((a: any) => a.t));
        const retiree = e4;
        remettre[0].on();
        dit('8f20 … et la rend entière', [['Uniformisation des tiges', true]], desTiges4(0));
        const blocE = (rend({ ...retiree, temps: 1 }, DVT) as any).blocs.findIndex((b: any) => b.titre === 'Les extensions');
        const touche4 = (champ: string, o: string) => (rend({ ...e4, temps: 1, bloc: blocE }, DVT, c4) as any).champs.find((x: any) => x.label === champ).options.find((x: any) => x.t === o).on();
        e4 = retiree;
        touche4('Ses extensions', 'La Maison les crée'); touche4('Taille des tiges', 'Mi-long');
        dit('8f21 la Maison les crée : leur création seule, fixation offerte, jamais d uniformisation', [['Création des tiges mi-longues', true]], desTiges4(0));
        touche4('Ses extensions', 'Elle les apporte');
        dit('8f22 … de retour à « Elle les apporte » : l uniformisation revient, sans création', [['Uniformisation des tiges', true]], desTiges4(0));
        touche4('Ses extensions', 'Aucune');
        dit('8f23 … « Aucune » : plus rien sur les tiges', [], desTiges4(0));
      }
      dit('8f11 … sans taille choisie, la consultation s arrête', 'Il manque la taille ou le nombre de tiges.', (rend({ ...creees(), temps: 1, bloc: 9 }, DV) as any).suiteDit);
      const bloque = rend(apporte({}, { temps: 1, bloc: 9 }), DV) as any;
      dit('8f7 sans prix par tige, la consultation s arrête et le dit', ['Il manque le prix par tige, au Catalogue.', false], [bloque.suiteDit, rend(apporte({}, { temps: 1, bloc: 9 }), DVT).suiteDit === 'Il manque le prix par tige, au Catalogue.']);
      dit('8f8 aucun mot interdit pour elle', [], chainesDe({ doc: h.doc, m: h.messageDevis, p: h.propositions, c: c.propositions, d: c.doc }).filter((m) => INTERDITS.test(m)));
      const sqlT = readFileSync('supabase/reglage_rubis_les_tiges_20261223.sql', 'utf8');
      dit('8f9 le réglage pose les cinq fiches du moteur', true, ['OPT·UNI', 'OPT·TIG·C', 'OPT·TIG·M', 'OPT·TIG·L', 'OPT·FIX'].every((k) => sqlT.includes(`'id', '${FICHES_DES_PRIX_PROPRES[k]}', 'code', '${k}'`)));
      const fiche = { id: 'sv-opt-uni', code: 'OPT·UNI', name: 'Uniformisation des tiges', categoryId: 'sup', prixInvente: 60000, minutes: 0, ratePerLock: 600 };
      dit('8f10 la fiche au tarif au lock donne le prix d UNE tige', 600, (lignesDeRubis<any, any>({ fiches: [...fichesInventees, fiche], produits: produitsInventes, prix: (x) => x.prixInvente, duree: () => 0, stock: () => 0 })['OPT·UNI'] as any).p);
      /* 8f12 · LE PRIX PAR TIGE EST CELUI DU CATALOGUE (Yéman, 24 décembre 2026) : pas de case libre, un prix « pour elle »
         ne compte plus, la taille touchée prend le prix de sa fiche, et la fiche s'ouvre au Catalogue pour la direction. */
      dit('8f12 un prix « pour elle » sur une tige ne compte plus : celui du Catalogue', 70000, faitsDe(apporte({}, { prixO: { 'OPT·UNI': 300 } }), DVT).propositions[3].lignes.find((l) => l.id === 'OPT·UNI')?.xof);
      const ouverts: [string, string | null][] = [];
      const ctxD = contexte({ auCatalogue: (cle, fi) => { ouverts.push([cle, fi]); } });
      const espaces = (t: string) => String(t).replace(/\s/g, ' ');
      const blocExt = (rend({ ...creees('Court'), temps: 1 }, DVT) as any).blocs.findIndex((b: any) => b.titre === 'Les extensions');
      const taille = (t: string, D: typeof DV, cx = ctxD) => (rend({ ...creees(t), temps: 1, bloc: blocExt }, D, cx) as any).champs.find((x: any) => x.label === 'Taille des tiges');
      const mi = taille('Mi-long', DVT);
      dit('8f13 la taille choisie dit le prix de sa fiche, sans case libre', [true, false, 'Catalogue · 900 F la tige', 'Changer au Catalogue'], [mi?.aCat, mi?.aPrix, espaces(mi?.catDit), mi?.catGeste]);
      mi?.onCat();
      const sansPrix = auCat({ ...PRIX_TIGES, 'OPT·TIG·C': 0 });
      const court = taille('Court', sansPrix); court?.onCat();
      const sansFiche = { ...DVT, L: { ...DVT.L, 'OPT·TIG·L': { ...(DVT.L as any)['OPT·TIG·L'], p: 0, fi: undefined } } } as typeof DV;
      const long = taille('Long', sansFiche); long?.onCat();
      dit('8f14 à zéro « Poser au Catalogue », sans fiche « Créer au Catalogue », et la fiche s ouvre d un toucher',
        [['Pas de prix au Catalogue', 'Poser au Catalogue'], ['Pas encore au Catalogue', 'Créer au Catalogue'], [['OPT·TIG·M', 'sv-opt-tig-m'], ['OPT·TIG·C', 'sv-opt-tig-c'], ['OPT·TIG·L', null]]],
        [[court?.catDit, court?.catGeste], [long?.catDit, long?.catGeste], ouverts]);
      const equipe = taille('Court', sansPrix, contexte());
      dit('8f15 hors direction : aucun geste, et le prix manquant est dit', ['', 'Pas de prix au Catalogue · la direction le pose'], [equipe?.catGeste, equipe?.catDit]);
      let e3: EtatRubis = { ...creees('Court'), temps: 1, bloc: blocExt };
      const c3 = contexte({ pose: (m) => { e3 = { ...e3, ...m }; } });
      (rend(e3, DVT, c3) as any).champs.find((x: any) => x.label === 'Taille des tiges')?.options.find((o: any) => o.t === 'Long')?.on();
      dit('8f16 toucher « Long » : la taille change, et le devis prend le prix de sa fiche', ['Long', 100000], [(e3.rep as any).f1_tige_taille, faitsDe({ ...e3, temps: 2 }, DVT).propositions[0]?.lignes.find((l) => /^OPT·TIG/.test(l.id))?.xof]);
    }
    touche('Revenir à la réparation');
    dit('8b6 « Revenir » : 78 locks, ses quatre voies, rien de perdu', [3, 78, 4, true], [etat.bilan, etat.locks, faitsDe({ ...etat, temps: 2 }, DV).propositions.length, Object.entries(avant).every(([k, x]) => k === 'lavage_maison' || JSON.stringify((etat.rep as any)[k]) === JSON.stringify(x))]);
    /* 8g · LA REVUE DU 23 DÉCEMBRE 2026 : un aller-retour ne compte rien ; « Recommencer » marche sans nombre posé ;
       le même compte de locks par les deux chemins ; au Catalogue, le tarif au lock tient même à zéro. */
    dit('8g1 « Revenir » rend sa fiche telle qu avant : rien de compté aujourd hui, aucune trace du passage', [false, false, false], [!!etat.recompte, faitsDe({ ...etat, temps: 2 }, DV).recompte, 'f4_recompte' in (etat.rep as any)]);
    {
      let e2: EtatRubis = { ...scene, temps: 1, issue: null, choix: null, date: null, bloc: 1, locks: null, recompte: false };
      const c2 = contexte({ pose: (m) => { e2 = { ...e2, ...m } as EtatRubis; } });
      const t2 = (debut: string) => { const ch = (rend(e2, DV, c2) as any).champs.flatMap((c: any) => c.options).find((o: any) => o.t === debut); ch.on(); };
      t2('Recommencer');
      const r2 = rend(e2, DV, c2) as any;
      dit('8g2 sans nombre de locks : la Création s ouvre, « Revenir » y est, ses locks à défaire, ses réponses la suivent', [0, 0, 'À défaire', true, 'Réparation, puis Nouveau projet', 'Ses locks d’aujourd’hui, à défaire'],
        [e2.bilan, (e2.rep as any).f4_passage, (e2.rep as any).f1_deja, r2.champs.some((c: any) => c.label === 'Elle venait pour une réparation'), faitsDe({ ...e2, temps: 2, locks: 100 }, DV).court, r2.sourceDit]);
      const g2 = faitsDe({ ...e2, temps: 2, locks: 100 }, DV);
      dit('8g3 … son bilan de réparation la suit, sans le volume d aujourd hui qu on ne connaît pas', [true, false], [(g2.doc.reparation?.length ?? 0) > 0, (g2.doc.reparation ?? []).some((x) => /Volume/.test(x))]);
      t2('Revenir à la réparation');
      dit('8g4 … et « Revenir » la ramène, sans compter', [3, null, false, 100], [e2.bilan, e2.locks, !!e2.recompte, (e2.rep as any).f4_cible]);
    }
    {
      const quatre = ['ATL·I·VEK', 'PLT·45·STD', 'PLT·05·ESS·C', 'PLT·20·C', 'ATL·II·L'];
      dit('8g5 le compte de chaque fiche : la création sur les locks voulues, la reprise sur celles qu elle portera, le reste sur les siennes', [[100, 78, 78, 78, 78], [100, 78, 78, 78, 100], [78, 78, 78, 78, 78], [undefined, undefined, undefined, undefined, undefined]], [
        quatre.map((c) => compteDeLaFiche(c, { locks: 78, voulues: 100, portees: 0 })),
        quatre.map((c) => compteDeLaFiche(c, { locks: 100, voulues: 0, portees: 78 })),
        quatre.map((c) => compteDeLaFiche(c, { locks: 78, voulues: 0, portees: 0 })),
        quatre.map((c) => compteDeLaFiche(c, { locks: null, voulues: 0, portees: 0 }))]);
      dit('8g7 dans les voies, la reprise du nouveau départ se recompte sur les locks voulues, elle seule', [100, undefined, undefined], [compteDeLaRepriseVoulue('ATL·II·L', 100), compteDeLaRepriseVoulue('PLT·05·ESS·C', 100), compteDeLaRepriseVoulue('ATL·II·L', 0)]);
      {
        const L2 = { ...L, 'ATL·II·L': { ...L['ATL·II·L'], pv: [30000, 30000, 30000] } } as Record<string, any>;
        const DV2 = donnees(L2 as typeof L0);
        const f2 = faitsDe(scene, DV2);
        const reprise = (p: any) => p.lignes.find((l: any) => l.id === 'ATL·II·L')?.xof;
        dit('8g8 la reprise du nouveau départ se compte sur les nouvelles locks, celle des réparations sur les siennes', [[25000, 25000, 25000, 30000], true, 5000], [f2.propositions.map(reprise), f2.propositions.every((p) => p.total === p.lignes.reduce((t, l) => t + l.xof, 0)), f2.propositions[3].total - f.propositions[3].total]);
        dit('8g8b … un prix convenu pour elle sur la reprise prime', 20000, reprise(faitsDe({ ...scene, prixO: { 'ATL·II·L': 20000 } }, DV2).propositions[3]));
        const avecVoulu = lignesDeRubis<any, any>({ fiches: fichesInventees, produits: produitsInventes, prix: (x) => x.prixInvente, duree: () => 0, stock: () => 0, prixVoulu: (x) => (ficheDeLaCle('ATL·II·L', fichesInventees) === x ? x.prixInvente + 5000 : undefined) });
        dit('8g9 le pont porte ce prix sur la reprise seule', [true, undefined], [((avecVoulu['ATL·II·L'].pv ?? []) as number[]).every((x, i) => x === (avecVoulu['ATL·II·L'].p as number[])[i] + 5000) && !!avecVoulu['ATL·II·L'].pv, avecVoulu['PLT·05·ESS·C'].pv]);
      }
      const auLock = (ratePerLock: number) => regimeTarifaire({ id: 'x', code: 'OPT·UNI', name: 'Uniformisation', categoryId: 'sup', priceXof: 0, tarifMode: 'lock', ratePerLock, priceMode: 'fixe', palier: 'Fondation', durationMin: 0, sessions: 1, master: '' } as any);
      dit('8g6 au Catalogue, une fiche au tarif au lock reste « au lock » même sans taux posé, et le dit', ['lock', true, 'lock', false], [auLock(0).k, /reste à poser/.test(auLock(0).mots), auLock(700).k, /reste à poser/.test(auLock(700).mots)]);
    }
  }
  dit('8a11 aucun mot interdit', [], chainesDe({ doc: f.doc, m: f.messageDevis, p: f.propositions }).filter((m) => INTERDITS.test(m)));
  console.log('     voie 4 :', f.propositions[3].total, JSON.stringify(f.propositions[3].lignes.map((l) => [l.nom, l.xof, l.w])));
  /* Toutes les combinaisons : l'argent se tient, le défaisage jamais avec une réparation. */
  const fautes: string[] = [];
  for (const s of [[], ['Plus de volume'], ['Refaire le tracé']]) for (const t of ['Régulières', 'Très inégales']) for (const locks of [30, 78, 351]) for (const cible2 of [undefined, 100, 400]) for (const vo of [undefined, ['Réparation douce'], ['Réparation douce', 'Nouveau départ'], ['Aucune']]) {
    const e: EtatRubis = { ...scene, choix: 0, locks, rep: { ...rep, f4_souhaits: s, f4_trace_actuel: 'Net', f4_tailles: t, f4_cible: cible2, ...(vo ? { f4_voies: vo } : {}) } };
    try {
      for (const p of faitsDe(e).propositions) {
        if (p.lignes.reduce((n, l) => n + (l.deduit ? 0 : l.xof), 0) !== p.total) fautes.push('total');
        const noms = p.lignes.map((l) => LIGNES_DE_RUBIS[l.id]?.[0]);
        if (noms.includes('Défaisage') && noms.includes('Réparation')) fautes.push('défaisage réparé');
      }
    } catch (x) { fautes.push((x as Error).message); }
  }
  dit('8a12 toutes les combinaisons tiennent', [], fautes.slice(0, 5));

  /* ══ 9 · LA REMISE PAR LIGNE (23 décembre 2026) ══════════════════════
     « Si je veux donner une remise de 50 % au WÈWÈ Détox, je fais comment ? »
     Elle se tape sur la ligne, suit la prestation dans chaque proposition,
     et la pièce l'écrit en francs à côté du prix brut : le même franc partout. */
  {
    const xofDe = (ff: FaitsDeRubis, i: number, id: string) => ff.propositions[i].lignes.find((l) => l.id === id)?.xof ?? 0;
    const b4 = xofDe(f, 3, 'ATL·I·VEK');
    const auCinqCents = (x: number) => Math.ceil(x / 500 - 1e-9) * 500;
    const dir = contexte({ direction: true });
    const moitie = faitsDe({ ...scene, remises: { 'ATL·I·VEK': '50 %' } }, DV, dir);
    const l4 = moitie.propositions[3].lignes.find((l) => l.id === 'ATL·I·VEK')!;
    dit('9a1 50 % sur la création, par la direction : le net au 500 F supérieur, le brut, la remise en francs, son mot',
      [auCinqCents(b4 / 2), b4, b4 - auCinqCents(b4 / 2), '− 50\u00A0%'], [l4.xof, l4.brut, l4.remise, l4.remiseDit]);
    dit('9a2 … la voie baisse d autant, les autres ne bougent pas', [f.propositions[0].total, f.propositions[1].total, f.propositions[2].total, f.propositions[3].total - (l4.remise ?? 0)],
      moitie.propositions.map((p) => p.total));
    dit('9a3 … chaque total reste la somme de ses lignes', true, moitie.propositions.every((p) => p.lignes.reduce((n, l) => n + (l.deduit ? 0 : l.xof), 0) === p.total));
    const sansDir = faitsDe({ ...scene, remises: { 'ATL·I·VEK': '50 %' } }, DV);
    dit('9b1 50 % sans la direction : la ligne garde son prix, sans remise', [b4, undefined], [xofDe(sansDir, 3, 'ATL·I·VEK'), sansDir.propositions[3].lignes.find((l) => l.id === 'ATL·I·VEK')?.remise]);
    dit('9b2 … et la carte dit pourquoi', true,
      chainesDe({ v: rend({ ...scene, ajuste: true, remises: { 'ATL·I·VEK': '50 %' } }, DV) }).some((m) => m.includes(`Plus de ${REMISE_SANS_LA_DIRECTION_PCT} % : la direction accorde.`)));
    dit('9c1 10 % sans la direction : le net monte au 500 F supérieur', auCinqCents(b4 * 0.9), xofDe(faitsDe({ ...scene, remises: { 'ATL·I·VEK': '10 %' } }, DV), 3, 'ATL·I·VEK'));
    const francs = faitsDe({ ...scene, remises: { 'ATL·I·VEK': '5000' } }, DV).propositions[3].lignes.find((l) => l.id === 'ATL·I·VEK')!;
    dit('9c2 5 000 : en francs, au franc près, dit en francs', [b4 - 5000, 5000, '− 5\u00A0000\u00A0F'], [francs.xof, francs.remise, francs.remiseDit]);
    dit('9c3 un mot qui n est ni un nombre ni un pourcentage ne change rien', b4, xofDe(faitsDe({ ...scene, remises: { 'ATL·I·VEK': 'moitié' } }, DV), 3, 'ATL·I·VEK'));
    /* La pièce : le prix brut, la remise en francs à côté, le net de l'écran au franc près. */
    const ls = lignesDuDevis(moitie.propositions[3], { cible, id: () => 'l' });
    const lp = ls.find((l) => l.discountXof)!;
    dit('9d1 la pièce : la ligne au prix brut, sa remise en francs, dite en clair', [b4, l4.remise, true], [lp.qty * lp.unitXof, lp.discountXof, /remise − 50 %/.test(lp.enClair ?? '')]);
    dit('9d2 … le total de la pièce est le net de l écran', moitie.propositions[3].net, ls.reduce((s, l) => s + ligneNetXof(l), 0));
    const offre9 = offreDeRubis(moitie, { cible, jour: AUJOURDHUI, places: PLACES.map((x) => ({ jour: x.iso, heure: x.heure })) }) as unknown as { modeles: { xof: number; contenu: string[]; lignes: { discountXof?: number }[] }[] };
    dit('9d3 … son téléphone lit le même net, la remise dite sur la ligne', [moitie.propositions[3].net, true, true],
      [offre9.modeles[3].xof, offre9.modeles[3].contenu.some((t) => /remise − 50 %/.test(t)), offre9.modeles[3].lignes.some((l) => l.discountXof === l4.remise)]);
    /* Elle suit la prestation : la reprise remisée l'est dans chaque voie qui la porte. */
    const rep9 = faitsDe({ ...scene, remises: { 'ATL·II·L': '10 %' } }, DV);
    dit('9e1 une remise sur la reprise suit la reprise dans chaque voie', [true, true], [
      rep9.propositions.some((p) => p.lignes.some((l) => l.id === 'ATL·II·L' && (l.remise ?? 0) > 0)),
      rep9.propositions.every((p, i) => { const a = f.propositions[i].lignes.find((l) => l.id === 'ATL·II·L'); const b = p.lignes.find((l) => l.id === 'ATL·II·L'); return !a || (!!b && b.xof === auCinqCents(a.xof * 0.9) && b.remise === a.xof - b.xof); })]);
    /* Le brouillon la garde, comme le prix pour elle. */
    const T9 = tetes[1] as unknown as { cle: string; locks: unknown; longueur: unknown };
    const parti = asseoirLaCliente({ ...ETAT_INITIAL, ...scene, remises: { 'ATL·I·VEK': '50 %' }, remLigne: 'ATL·I·VEK' }, T9)!;
    dit('9f1 le brouillon garde ses remises de ligne, et le champ ouvert se ferme', [{ 'ATL·I·VEK': '50 %' }, {}, null], [parti.brouillons?.['c-k']?.remises, parti.remises, parti.remLigne]);
    /* L'écran et la page. */
    const lis9 = (rel: string) => readFileSync(rel, 'utf8').replace(/\r\n/g, '\n');
    dit('9g1 la carte porte le bouton « Remise » et son champ ; la page dit à Rubis si c est la direction', [true, true, true, true], [
      /onClick=\{li\.remOn\}/.test(lis9('src/apps/trone/routes/clients/rubis/VueDeRubis.tsx')),
      /value=\{li\.remVal \?\? ''\} onChange=\{li\.onRem\}/.test(lis9('src/apps/trone/routes/clients/rubis/VueDeRubis.tsx')),
      /consultationPrise: laConsultationPrise,\n(?:\s*\/\*[^\n]*\*\/\n)?\s*direction,\n/.test(lis9('src/apps/trone/routes/clients/rubis/LaConsultation.tsx')),
      /const direction = useEstDirection\(\);/.test(lis9('src/apps/trone/routes/clients/rubis/LaConsultation.tsx'))]);
    dit('9g2 la page des règles le dit', true, reglesDuDevis({ fiches: [], produits: [], frais: [], argent: (x) => `${x} F` }).some((s) => s.id === 'remise' && s.lignes.some((t) => /Sur une ligne, en ajustant/.test(t))));

    /* ══ 10 · LES PROPOSITIONS EN PDF (Yéman, 24 décembre 2026) ═══════════
       « Une sauvegarde des différentes propositions en PDF sur l'espace consultation,
       et pouvoir les ouvrir individuellement. » Chaque proposition en pièce de passage,
       le carnet les garde, la fiche cliente et la consultation les ouvrent. */
    {
      const prise = contexte({ consultationPrise: 9000, consultation: () => 12000 });
      const fP = faitsDe(scene, DV, prise);
      const a = propositionsAArchiver(fP);
      dit('10a1 le carnet garde les quatre propositions, la prise, la conseillée, la déduction de chacune', [4, 3, 3, [0, 0, 0, 9000], ''],
        [a?.propositions.length, a?.choix, a?.conseillee, a?.propositions.map((p) => p.consultationDeduite), a?.remiseNom]);
      dit('10a2 … rien à garder sans deux propositions', null, propositionsAArchiver({ ...fP, aDevis: false }));
      let nL = 0;
      const pieces = [0, 1, 2, 3].map((r) => pieceDeLaProposition(a!, r, { cible, id: () => `l${++nL}`, jour: AUJOURDHUI, branchId: 'b', clientId: 'c-k' }));
      dit('10b1 chaque proposition s écrit en devis de passage, au nom de sa voie, au total de l écran', [true, a!.propositions.map((p) => p.nom), a!.propositions.map((p) => aPayerPourLaProposition(p))],
        [pieces.every((p) => p?.kind === 'devis' && p.status === 'brouillon' && p.date === AUJOURDHUI), pieces.map((p) => p?.number), pieces.map((p) => (p ? invoiceTotal(p) : null))]);
      dit('10b2 … le Nouveau départ déduit la consultation, nommée ; une réparation non', [[false, false, false, true], true, 0],
        [pieces.map((p) => (p?.discountLabel ?? '').includes('Consultation')), pieces[3]!.lines.some((l) => l.evaluation?.sorte === 'privee'), pieces[0]!.globalDiscountXof]);
      dit('10b3 … un rang hors des propositions ne fait rien', null, pieceDeLaProposition(a!, 7, { cible, id: () => 'x', jour: AUJOURDHUI, branchId: 'b', clientId: 'c-k' }));
      const papier = papierDeLaProposition({ kind: 'devis', number: 'Nouveau départ', houseName: 'Maison', date: '24 décembre 2026', clientName: 'Awa du banc', lines: [], subtotal: '0', total: '0', status: 'brouillon' }, a!, 3, '24 décembre 2026');
      dit('10c1 le papier : titré, nommé, sans statut, son mot dit le rang, le jour et qu elle l a prise', ['PROPOSITION 4', 'Proposition-4', undefined, 'Proposition 4 sur 4 · consultation du 24 décembre 2026 · celle qu’elle a prise.'],
        [papier.titre, papier.nomDuFichier, papier.status, papier.note]);
      dit('10c2 … la conseillée se dit, une autre ne dit rien', ['conseillée par la Maison', ''], [
        papierDeLaProposition({ kind: 'devis', number: '', houseName: '', date: '', clientName: '', lines: [], subtotal: '', total: '' }, { ...a!, choix: null }, 3, 'j').note.replace(/^.* · /, '').replace(/\.$/, ''),
        papierDeLaProposition({ kind: 'devis', number: '', houseName: '', date: '', clientName: '', lines: [], subtotal: '', total: '' }, a!, 1, 'j').note.replace(/^Proposition 2 sur 4 · consultation du j/, '').replace(/\.$/, '')]);
      dit('10c3 titre et fichier, au rang', ['PROPOSITION 1', 'Proposition-1'], [titreDeLaProposition(0), nomDuFichierDeLaProposition(0)]);
      const ouverts: number[] = [];
      const avecPdf = contexte({ consultationPrise: 9000, consultation: () => 12000, pdfDeLaProposition: (r) => { ouverts.push(r); } });
      const w = rend({ ...scene, temps: 2 }, DV, avecPdf) as any;
      w.marches[1].pdfOn(); w.marches[3].pdfOn();
      dit('10d1 chaque carte porte « PDF » quand le Trône sait l ouvrir, et l ouvre à son rang', [[true, true, true, true], [1, 3]],
        [w.marches.map((m: any) => m.sPdf !== 'display:none' && m.pdfLabel === 'PDF'), ouverts]);
      dit('10d2 … sans le Trône, le bouton se tait', true, (rend({ ...scene, temps: 2 }, DV, prise) as any).marches.every((m: any) => m.sPdf === 'display:none'));
      const w3 = rend(scene, DV, avecPdf) as any;
      w3.pdfs[0].on();
      dit('10d3 « Écrit dans le Trône » liste les propositions en PDF, nommées', [true, ['Proposition 1 · Réparation douce', 'Proposition 4 · Nouveau départ'], [1, 3, 0]],
        [w3.aPdfs, [w3.pdfs[0].t, w3.pdfs[3].t], ouverts]);
      dit('10e1 la consultation et la fiche cliente sont branchées', [true, true, true, true, true, true], [
        /pdfDeLaProposition: \(rang\) => ouvreLaPropositionEnPdf\(rang\),/.test(lis9('src/apps/trone/routes/clients/rubis/LaConsultation.tsx')),
        /\.\.\.\(archive \? \{ propositions: archive \} : \{\}\)/.test(lis9('src/apps/trone/routes/clients/rubis/LaConsultation.tsx')),
        /onClick=\{ma\.pdfOn\}/.test(lis9('src/apps/trone/routes/clients/rubis/VueDeRubis.tsx')) && /\(v\.pdfs \|\| \[\]\)\.map/.test(lis9('src/apps/trone/routes/clients/rubis/VueDeRubis.tsx')),
        /ouvreLaProposition\(c, i\)/.test(lis9('src/apps/trone/routes/clients/Customers.tsx')) && /className="trc-consult-rubis__pdf"/.test(lis9('src/apps/trone/routes/clients/Customers.tsx')),
        /propositions\?: PropositionsArchivees;/.test(lis9('src/shared/consultations-rubis-pur.ts')),
        /\.trc-consult-rubis__pdf \{/.test(lis9('src/apps/trone/routes/clients/clients.css'))]);
    }
  }
}

console.log(ko === 0 ? '\nTout passe.' : `\n${ko} ÉCHEC(S).`);
process.exit(ko === 0 ? 0 : 1);
