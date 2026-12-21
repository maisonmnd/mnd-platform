/* LES REPAS DU RENDEZ-VOUS, ÉPROUVÉS — `node scripts/verifie-les-repas.mjs`.
   Des articles et des heures inventés, jamais une cliente. */
import { readFileSync } from 'node:fs';
import type { Appointment } from '../src/shared/agenda';
import { appointmentsStore } from '../src/shared/agenda';
import { categoriesStore, productsStore } from '../src/shared/catalog';
import { CATEGORIES_SANS_FICHE } from '../src/shared/stock';
import type { LigneGamme } from '../src/shared/gamme';
import {
  basculeLArticle, basculeLeTraiteur, enregistreLArticle, enregistreLeTraiteur, laListeEstPartie, leRepasEstRecu, leRepasEstServi, leTraiteurAccepte, reglagesDesRepas,
} from '../src/shared/repas';
import {
  HEURES_PAR_DEFAUT, PLACE, duAuxTraiteursXof, empreinteDesPlats, graveLeRepas, laPartQuiRetient, lignesDeRepas, lisLeRepas, messageAuTraiteur, reglagesLus, rouvreLaGammeDuRituel,
  rouvreLeRepasDeLaPiece, suiviAEcrire, veilleDe, voieDesPlats, type Maintenant, type SuiviDUnePart,
} from '../src/shared/repas-pur';
import { lisLAdresse, type LecteursDeLAdresse } from '../src/apps/trone/routes/vente/caisse/adresse-de-la-caisse-pur';

let ko = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom} → ${JSON.stringify(obtenu)}`);
  if (!ok) console.log(`       attendu ${JSON.stringify(attendu)}`);
};

const J = '2027-03-10'; const V = '2027-03-09';
const r = reglagesLus({
  traiteurs: [{ id: 'ta', nom: 'Traiteur A' }, { id: 'tb', nom: 'Traiteur B', limiteJour: '09:30', delaiMin: 180 }],
  menu: [{ id: 'plat', source: 'traiteur', traiteurId: 'ta', coutXof: 2000, actif: true }, { id: 'poisson', source: 'traiteur', traiteurId: 'tb', coutXof: 2500, actif: true }, { id: 'jus', source: 'place', coutXof: 500, actif: true }],
});
const m = (jour: string, heure: string): Maintenant => ({ jour, heure });

/* ── ① LE CHEMIN DES PLATS, à la minute près ── */
const voie = (now: Maintenant, heure = '13:00', jour = J) => voieDesPlats({ jour, heure, maintenant: now, heures: HEURES_PAR_DEFAUT }).voie;
dit('la veille au 1er janvier', '2026-12-31', veilleDe('2027-01-01'));
dit('deux jours avant : précommande', 'precommande', voie(m('2027-03-08', '23:00')));
dit('la veille à 18 h : précommande', 'precommande', voie(m(V, '18:00')));
dit('la veille à 18 h 01 : le traiteur confirme d’abord', 'minute', voie(m(V, '18:01')));
dit('le jour même à 11 h pour 13 h', 'minute', voie(m(J, '11:00')));
dit('le jour même à 11 h 01 : fermé', 'ferme', voie(m(J, '11:01'), '20:00'));
dit('90 minutes justes : ouvert', 'minute', voie(m(J, '10:00'), '11:30'));
dit('89 minutes : fermé', 'ferme', voie(m(J, '10:01'), '11:30'));
dit('un jour passé : fermé', 'ferme', voie(m(J, '08:00'), '13:00', V));
dit('des réglages vides ou abîmés : aucun traiteur, aucun menu', [[], []], [reglagesLus(null).traiteurs, reglagesLus({ traiteurs: 'x' }).menu]);
dit('un traiteur sans heures prend celles de la Maison, l’autre garde les siennes', [['11:00', '18:00', 90], ['09:30', '18:00', 180]], r.traiteurs.map((t) => [t.limiteJour, t.limiteVeille, t.delaiMin]));

/* ── ② LA SUITE, UN GESTE À LA FOIS ── */
const plat: LigneGamme = { id: 'plat', qty: 2, prixXof: 3000 };
const jus: LigneGamme = { id: 'jus', qty: 1, prixXof: 1000 };
const paye = (l: LigneGamme): LigneGamme => ({ ...l, regleeAt: V });
const emp = empreinteDesPlats({ jour: J, heure: '13:00', plats: [plat] });
const g = { le: 'x', pour: emp };
const etape = (gamme: LigneGamme[], part?: SuiviDUnePart & { note?: string }, now = m('2027-03-08', '10:00'), statut = 'confirmé') =>
  lisLeRepas({ jour: J, statut, heure: '13:00', gamme, suivi: { note: part?.note, parts: { ta: part ?? {}, [PLACE]: part ?? {} } }, maintenant: now, reglages: r })[0]?.etape ?? 'rien';
dit('sans repas', 'rien', etape([{ id: 'flacon', qty: 1, prixXof: 5000 }]));
dit('précommande : elle paie', 'a-encaisser', etape([plat]));
dit('… payée : la liste part', 'a-envoyer', etape([paye(plat)]));
dit('… envoyée : on attend', 'attendu', etape([paye(plat)], { envoi: g }));
dit('… reçue : à servir', 'a-servir', etape([paye(plat)], { envoi: g, recuLe: 'x' }));
dit('… servie', 'servi', etape([paye(plat)], { envoi: g, recuLe: 'x', serviLe: 'x' }));
const mat = m(J, '10:00');
dit('dernière minute : demander avant d’encaisser', 'a-demander', etape([plat], undefined, mat));
dit('… accordé : elle paie', 'a-encaisser', etape([plat], { accord: g }, mat));
dit('… accordé, puis 11 h passées : elle paie encore', 'a-encaisser', etape([plat], { accord: g }, m(J, '11:40')));
dit('… accordé pour deux, elle en veut trois : redemander', 'a-demander', etape([{ ...plat, qty: 3 }], { accord: g }, mat));
dit('… refusé', 'refuse', etape([plat], { refus: g }, mat));
dit('jamais demandé, 11 h passées', 'trop-tard', etape([plat], undefined, m(J, '11:30')));
dit('la quantité change après l’envoi', 'change', etape([{ ...paye(plat), qty: 3 }], { envoi: g }));
dit('une note d’allergie ajoutée après l’envoi', 'change', etape([paye(plat)], { envoi: g, note: 'sans arachide' }));
dit('payé la veille, oublié : l’envoi se dit en retard', true, !!lisLeRepas({ jour: J, statut: 'confirmé', heure: '13:00', gamme: [paye(plat)], suivi: undefined, maintenant: mat, reglages: r })[0].dit);
dit('sur place : elle paie, à toute heure', 'a-encaisser', etape([jus], undefined, m(J, '16:00')));
dit('… puis on sert', 'a-servir', etape([paye(jus)], undefined, m(J, '16:00')));
dit('le plat payé, un jus ajouté : le plat continue, le jus se paie', [['ta', 'attendu', false], ['place', 'a-encaisser', true]], lisLeRepas({ jour: J, statut: 'confirmé', heure: '13:00', gamme: [jus, paye(plat)], suivi: { parts: { ta: { envoi: g } } }, maintenant: mat, reglages: r }).map((p) => [p.cle, p.etape, p.resteAPayer]));
dit('annulé sans rien payer : rien', 'rien', etape([plat], undefined, mat, 'annulé'));
dit('annulé avant l’envoi : à rembourser', 'a-rembourser', etape([paye(plat)], undefined, mat, 'annulé'));
dit('annulé après l’envoi : gardé', 'garde', etape([paye(plat)], { envoi: g }, mat, 'annulé'));
dit('annulé, boisson payée : à rembourser', 'a-rembourser', etape([paye(jus)], undefined, mat, 'annulé'));
dit('le traiteur ne livre pas : à rembourser', 'a-rembourser', etape([paye(plat)], { envoi: g, defautLe: 'x' }, mat));
dit('… remboursé', 'rembourse', etape([paye(plat)], { envoi: g, defautLe: 'x', rembourseLe: 'x' }, mat));

/* ── ②bis DEUX TRAITEURS DANS LA MÊME COMMANDE ── */
const poisson: LigneGamme = { id: 'poisson', qty: 1, prixXof: 4000 };
const empB = empreinteDesPlats({ jour: J, heure: '13:00', plats: [poisson] });
const deux = (gamme: LigneGamme[], parts: Record<string, SuiviDUnePart>, now: Maintenant, heure = '13:00') => lisLeRepas({ jour: J, statut: 'confirmé', heure, gamme, suivi: { parts }, maintenant: now, reglages: r });
const etapes = (l: ReturnType<typeof deux>) => l.map((p) => `${p.cle}:${p.etape}`);
dit('chacun ses heures : à 9 h 40 l’un répond encore, l’autre est fermé', ['ta:a-demander', 'tb:trop-tard'], etapes(deux([plat, poisson], {}, m(J, '09:40'))));
dit('l’accord de l’un ne vaut pas pour l’autre', ['ta:a-encaisser', 'tb:a-demander'], etapes(deux([plat, poisson], { ta: { accord: g } }, m(J, '09:00'))));
dit('… et le paiement attend le second', 'tb', laPartQuiRetient(deux([plat, poisson], { ta: { accord: g } }, m(J, '09:00')))?.cle);
dit('… les deux d’accord : elle paie', undefined, laPartQuiRetient(deux([plat, poisson], { ta: { accord: g }, tb: { accord: { le: 'x', pour: empB } } }, m(J, '09:00')))?.cle);
dit('un plat changé chez l’un ne dérange pas l’autre', ['ta:change', 'tb:attendu'], etapes(deux([{ ...paye(plat), qty: 3 }, paye(poisson)], { ta: { envoi: g }, tb: { envoi: { le: 'x', pour: empB } } }, mat)));
dit('l’un livre, l’autre non : servir et rembourser séparément', ['ta:a-servir', 'tb:a-rembourser'], etapes(deux([paye(plat), paye(poisson)], { ta: { envoi: g, recuLe: 'x' }, tb: { envoi: { le: 'x', pour: empB }, defautLe: 'x' } }, mat)));

/* ── ③ CE QUI S'ÉCRIT ── */
const ecrit = (x: Partial<Parameters<typeof suiviAEcrire>[0]>) => suiviAEcrire({ avant: undefined, heure: '13:00', note: '', menu: r.menu, gammeAvant: [plat], gamme: [plat], ...x });
dit('l’heure et la note, les gestes gardés', { parts: { ta: { envoi: g } }, heure: '13:30', note: 'sans piment' }, ecrit({ avant: { parts: { ta: { envoi: g } }, note: 'avant' }, heure: '13:30', note: ' sans piment ' }));
dit('un plat de plus chez l’un : lui seul redevient à servir', { ta: {}, tb: { serviLe: 'x' } }, ecrit({ avant: { parts: { ta: { serviLe: 'x' }, tb: { serviLe: 'x' } } }, gammeAvant: [plat, poisson], gamme: [{ ...plat, qty: 3 }, poisson] })?.parts);
dit('les plats d’un traiteur retirés : son suivi part, l’autre reste', ['ta'], Object.keys(ecrit({ avant: { parts: { ta: { envoi: g }, tb: { refus: g } } }, gammeAvant: [plat, poisson] })?.parts ?? {}));
dit('plus aucun repas : plus de suivi', undefined, ecrit({ avant: { parts: { ta: { envoi: g } } }, gamme: [] }));
const flacon: LigneGamme = { id: 'flacon', qty: 1, prixXof: 5000, regleeAt: V };
const grave = graveLeRepas([plat, jus, { ...flacon, regleeAt: undefined }], new Set(['plat', 'jus']), { plat: 2, jus: 0, flacon: 1 }, V, 'inv-1');
dit('payé à part : le plat seul se grave, avec sa pièce', [[V, 'inv-1'], [null, null], [null, null]], grave?.map((l) => [l.regleeAt ?? null, l.pieceId ?? null]));
dit('le rituel annulé rouvre le flacon, pas le repas payé à part', [V, null], rouvreLaGammeDuRituel([{ ...paye(plat), pieceId: 'inv-1' }, flacon])?.map((l) => l.regleeAt ?? null));
dit('la pièce du repas supprimée le rouvre, elle seule', [null, V], rouvreLeRepasDeLaPiece([{ ...paye(plat), pieceId: 'inv-1' }, flacon], 'inv-1')?.map((l) => l.regleeAt ?? null));
dit('dû à chacun : le reçu seul', { ta: 4000, tb: 2500 }, duAuxTraiteursXof([
  { gamme: [plat, poisson, jus], suivi: { parts: { ta: { recuLe: 'x' }, tb: { recuLe: 'x' }, place: { serviLe: 'x' } } } },
  { gamme: [plat, poisson], suivi: { parts: { ta: { envoi: g }, tb: { recuLe: 'x', defautLe: 'x' } } } },
], r.menu));
dit('le message : par heure, note comprise', 'La Maison : commande confirmée pour demain.\n1. Pour 12 h 30 : 1 × Poisson (sans piment)\n2. Pour 14 h : 2 × Poulet\nMerci de confirmer la réception.', messageAuTraiteur({ maison: 'La Maison', jourDit: 'demain', demande: 'preparer', commandes: [{ heure: '14:00', plats: [{ nom: 'Poulet', qty: 2 }] }, { heure: '12:30', plats: [{ nom: 'Poisson', qty: 1 }], note: 'sans piment' }] }));

/* ── ④ LE MAGASIN ── */
enregistreLeTraiteur('m1', { nom: ' Chez A ', tel: '+229 90 00 00 01', ...HEURES_PAR_DEFAUT });
enregistreLeTraiteur('m1', { nom: 'Chez B', tel: '+229 90 00 00 02', ...HEURES_PAR_DEFAUT, limiteJour: '10:30' });
const [tA, tB] = reglagesDesRepas('m1').traiteurs;
dit('deux traiteurs, deux WhatsApp', [['Chez A', '+229 90 00 00 01'], ['Chez B', '+229 90 00 00 02']], [tA, tB].map((t) => [t.nom, t.tel]));
enregistreLArticle('m1', { nom: ' Jus ', prixXof: 1000, coutXof: 500, reserve: 6 });
enregistreLArticle('m1', { nom: 'Poulet', traiteurId: tA.id, prixXof: 3000, coutXof: 2000, reserve: 9 });
const [aJus, aPlat] = reglagesDesRepas('m1').menu;
const pJus = productsStore.get().find((p) => p.id === aJus.id)!;
dit('l’article a son produit', ['Jus', 1000, 6], [pJus.name, pJus.priceXof, pJus.stock]);
dit('… hors du journal de stock, dans une catégorie fermée aux vitrines', [true, false], [CATEGORIES_SANS_FICHE.includes(pJus.categoryId), categoriesStore.get().find((c) => c.id === pJus.categoryId)!.enabled]);
enregistreLArticle('m1', { id: aJus.id, nom: 'Jus frais', prixXof: 1200, coutXof: 500, reserve: 4 });
dit('modifié sans doublon', [2, 'Jus frais'], [reglagesDesRepas('m1').menu.length, productsStore.get().find((p) => p.id === aJus.id)!.name]);
basculeLArticle('m1', aPlat.id);
dit('retiré du menu, encore reconnu', [false, 1], [reglagesDesRepas('m1').menu[1].actif, lignesDeRepas([{ id: aPlat.id, qty: 1, prixXof: 1 }], reglagesDesRepas('m1').menu).plats.length]);
enregistreLeTraiteur('m1', { ...tB, nom: 'Chez B', limiteJour: '10:15' });
basculeLeTraiteur('m1', tB.id);
dit('sa fiche modifiée sans doublon, l’autre intacte ; mis de côté sans être effacé', [['11:00', true], ['10:15', false]], reglagesDesRepas('m1').traiteurs.map((t) => [t.limiteJour, t.actif]));
dit('une maison ne règle pas l’autre', [0, 0], [reglagesDesRepas('m2').traiteurs.length, reglagesDesRepas('m2').menu.length]);
appointmentsStore.set([{ id: 'r1', branchId: 'm1', clientId: 'c1', serviceIds: [], date: J, time: '10:00', master: '', status: 'confirmé', gamme: [{ id: aPlat.id, qty: 1, prixXof: 3000 }] } as unknown as Appointment]);
const lit = () => { const a = appointmentsStore.get()[0]; return lisLeRepas({ jour: a.date, statut: a.status, heure: '13:00', gamme: a.gamme, suivi: a.repas, maintenant: mat, reglages: reglagesDesRepas('m1') })[0].etape; };
const suite = [lit()];
leTraiteurAccepte('r1', tA.id, '13:00'); suite.push(lit());
appointmentsStore.set((prev) => prev.map((a) => ({ ...a, gamme: graveLeRepas(a.gamme, new Set([aPlat.id]), { [aPlat.id]: 1 }, J, 'inv-9') }))); suite.push(lit());
laListeEstPartie('r1', tA.id, '13:00'); suite.push(lit());
leRepasEstRecu('r1', tA.id); suite.push(lit());
leRepasEstServi('r1', tA.id); suite.push(lit());
dit('le parcours entier', ['a-demander', 'a-encaisser', 'a-envoyer', 'attendu', 'a-servir', 'servi'], suite);

/* ── ⑤ L'ADRESSE DE LA CAISSE ── */
const lecteurs = (x: Partial<LecteursDeLAdresse> = {}): LecteursDeLAdresse => ({
  brancheId: 'm1', nomDeLaMaison: () => 'Autre', rdv: (id) => (id === 'r1' ? { id, clientId: 'c1', branchId: 'm1', status: 'confirmé' } : undefined),
  cliente: (id) => ({ id, branchId: 'm1' }), piece: () => undefined, pieceDuRdv: () => undefined, rdvDeLaPiece: () => undefined, resteDeLaPiece: () => 0, duDuRdv: () => 0, duDuRepas: () => 3000, ...x,
});
dit('?repas= ouvre une vente à part, même quand le rituel ne doit rien', { geste: 'vente-du-repas', rdvId: 'r1', clientId: 'c1' }, lisLAdresse({ repas: 'r1' }, lecteurs()));
const refuse = (x: Partial<LecteursDeLAdresse>, id = 'r1') => { const d = lisLAdresse({ repas: id }, lecteurs(x)); return d.geste === 'refus' ? !!d.attendre : 'ouvert'; };
dit('rien à régler : refusé', false, refuse({ duDuRepas: () => 0 }));
dit('menu pas encore là : on attend', true, refuse({ duDuRepas: () => null }));
dit('rendez-vous pas encore là : on attend', true, refuse({}, 'r2'));
dit('rendez-vous annulé : refusé', false, refuse({ rdv: (id) => ({ id, clientId: 'c1', branchId: 'm1', status: 'annulé' }) }));

/* ── ⑥ LES BRANCHEMENTS ── */
const lis = (f: string) => readFileSync(f, 'utf8').replace(/\r/g, '');
const caisse = lis('src/apps/trone/routes/vente/Caisse.tsx');
const bloc = caisse.slice(caisse.indexOf('if (repasDuRdv && !apptToSettle'), caisse.indexOf('if (repasDuRdv && !apptToSettle') + 700);
dit('payer le repas ne touche ni la pièce, ni l’argent du rituel', [true, false, false], [bloc.includes('graveLeRepas('), bloc.includes('invoiceId'), bloc.includes('paidXof')]);
dit('l’encaissement du rituel annulé garde le repas payé à part', true, lis('src/apps/trone/routes/clients/actions.tsx').includes('gamme: rouvreLaGammeDuRituel(a.gamme)'));
const fenetre = lis('src/apps/trone/routes/clients/_shared.tsx');
dit('la fenêtre écrit le repas en créant et en modifiant', [true, true], [fenetre.includes('repas: repasAEcrire(x),'), fenetre.includes('repas: repasAEcrire(),')]);

console.log(ko === 0 ? '\nLes repas : tout tient.' : `\n${ko} échec(s).`);
if (ko > 0) process.exitCode = 1;
