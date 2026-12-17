/* LA GAMME AU BON MOMENT, ÉPROUVÉE — `node scripts/verifie-la-gamme-au-bon-moment.mjs [--prouve]`
   (1er décembre 2026, audit du Trône B7, validé par Yéman).

   ① LA RÈGLE PURE (shared/la-gamme-au-bon-moment-pur) : la recette du soin du
      jour (et son modèle), ce qui doit être fini (sa durée d'usage, ce qui se
      rachète, la fenêtre d'un an), le compagnon (Le Souffle deux fois, jamais
      l'hydratation), ce qui ne se propose jamais (au seuil, attention,
      mèches, 0 F, écarté, acheté récemment), l'enfant (le parent, aucun
      soin), trois au plus et leur ordre, le réglage lu, la note, la mesure ;
   ② LA VRAIE FONCTION `regler-la-seance` (la lecture de la Gamme) contre une
      base simulée : le catalogue commun sur l'étagère, les propositions et
      la raison écrite pour elle, la note sur le rendez-vous (une fois), une
      séance réglée, une lecture manquée, le réglage éteint, l'enfant, la
      version, le bloc recopié ;
   ③ LE CÂBLAGE, lu dans les fichiers : le fauteuil (« Encaisser »), la note à
      l'encaissement, la page « Régler », la ligne de Stock & Achats.
   Les textes viennent du lanceur (BON_MOMENT_TEXTES), la panne posée en
   mémoire sous `--prouve`. Sortie ASCII : la console de Windows. */
import { readFileSync } from 'node:fs';
import {
  laGammeAuBonMoment, reglageDuBonMoment, noteLaProposition, mesureDuMois, phraseDeLaMesure, achatsDesPieces, produitsRachetes,
  rachatsObserves, venuesDuBonMoment, joursDuBonMoment, dateDuBonMoment, nomCourtDuBonMoment, dureeDUsage,
  COMPAGNONS_PAR_DEFAUT, DUREE_D_USAGE_PAR_DEFAUT_JOURS, CATEGORIES_JAMAIS_PROPOSEES, CLE_DU_BON_MOMENT, PROPOSITIONS_AU_PLUS,
  type AchatDuBonMoment, type ReglageDuBonMoment,
} from '../src/shared/la-gamme-au-bon-moment-pur';
import { jetonDe } from '../src/shared/regler-la-seance-pur';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const TEXTES: Record<string, string> = JSON.parse(readFileSync(process.env.BON_MOMENT_TEXTES as string, 'utf8'));
const lis = (f: string): string => {
  const t = TEXTES[f];
  if (t === undefined) throw new Error(`texte absent du lanceur : ${f}`);
  return t.replace(/\r\n/g, '\n');
};
const sansCommentaires = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

let ko = 0;
let n = 0;
const ascii = (v: unknown): string =>
  (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${ascii(obtenu)}`}`);
  if (!ok) console.log(`       attendu ${ascii(attendu)}`);
};

const J = '2026-12-01';
const BR = 'b1';
const SOUFFLE = 'sv-plt-05-ess-c';
const HYDRA = 'sv-plt-10-m';
const BOUCLE = 'sv-boucle';

/* ══ ① LA RÈGLE PURE ═════════════════════════════════════════════════════ */
const produits = [
  { id: 'brume', nom: 'Vapo Hydra Mist', xof: 8000, categoryId: 'home-rituals' },
  { id: 'recharge', nom: 'Recharge Spray', xof: 6000, categoryId: 'home-rituals' },
  { id: 'bonnet', nom: 'Bonnet en Soie', xof: 7000, categoryId: 'home-rituals' },
  { id: 'shampoing', nom: 'Shampoing', xof: 5000, categoryId: 'home-rituals' },
  { id: 'meches', nom: 'Extensions', xof: 15000, categoryId: 'meches' },
  { id: 'the', nom: 'Thé de la Maison', xof: 1000, categoryId: 'attentions' },
  { id: 'gel', nom: 'Gel', xof: 0, categoryId: 'home-rituals' },
  { id: 'seuil', nom: 'Au seuil', xof: 4000, categoryId: 'home-rituals' },
  { id: 'huile', nom: 'Huile du soin', xof: 9000, categoryId: 'home-rituals' },
];
const soins = [
  { id: SOUFFLE, nom: 'KLƆKLƆ™ Essentiel · Le Souffle' },
  { id: HYDRA, nom: 'DÀNDÀN™ · L’hydratation aux sept huiles' },
  { id: BOUCLE, nom: 'Boucle · Le soin du jour' },
  { id: 'sv-vieux', nom: 'Ancien soin', archive: true },
];
const seVend = (id: string) => id !== 'seuil';
const achat = (clientId: string, produitId: string, jour: string, pieceId = `f-${clientId}-${produitId}-${jour}`): AchatDuBonMoment => ({ clientId, produitId, jour, pieceId });
/* Ce qui se rachète dans la maison : la brume (une autre cliente l'a rachetée). */
const maison: AchatDuBonMoment[] = [achat('autre', 'brume', '2026-03-01'), achat('autre', 'brume', '2026-05-15')];
const base = (o: Partial<Parameters<typeof laGammeAuBonMoment>[0]> = {}) => laGammeAuBonMoment({
  jour: J, serviceIds: [BOUCLE], pourIds: ['c1'], enfant: false, produits, soins, seVend,
  recettes: [], fiches: [], achats: maison, piecesDuJour: [], venues: [], reglage: reglageDuBonMoment(null), ...o,
});
const ids = (l: { id: string }[]) => l.map((x) => x.id);

{
  const r = base({ recettes: [{ serviceId: BOUCLE, produitId: 'fi-huile' }], fiches: [{ id: 'fi-huile', catalogProductId: 'huile', actif: true }] });
  dit('P1 la recette du soin du jour : son produit, avec la raison du soin', [['huile'], 'recette', 'Employé pendant son soin du jour (Le soin du jour).', 'Le produit de votre soin d’aujourd’hui.'],
    [ids(r), r[0]?.regle, r[0]?.raison, r[0]?.raisonCliente]);
}
{
  const r = base({
    recettes: [{ serviceId: BOUCLE, produitId: 'fi-bidon' }],
    fiches: [{ id: 'fi-bidon', modeleId: 'mod-huile', actif: true }, { id: 'fi-eteinte', modeleId: 'mod-huile', actif: false, catalogProductId: 'bonnet' }, { id: 'fi-vente', modeleId: 'mod-huile', actif: true, catalogProductId: 'huile' }],
  });
  dit('P2 une fiche de soin sans produit a vendre passe par son modele (la fiche eteinte ne compte pas)', ['huile'], ids(r));
}
dit('P3 la recette d un autre soin ne se propose pas', [], ids(base({ recettes: [{ serviceId: SOUFFLE, produitId: 'fi-huile' }], fiches: [{ id: 'fi-huile', catalogProductId: 'huile' }] })));
{
  const r = base({ achats: [...maison, achat('c1', 'brume', '2026-09-20')] });
  dit('P4 ce qui doit etre fini : la brume achetee il y a 72 jours (elle se rachete dans la maison)',
    [['brume'], 'fini', 'Acheté le 20 septembre : il dure environ 60 jours.', 'Votre Vapo Hydra Mist date du 20 septembre : il doit toucher à sa fin.'],
    [ids(r), r[0]?.regle, r[0]?.raison, r[0]?.raisonCliente]);
}
dit('P5 achetee il y a 30 jours : encore pleine, rien', [], ids(base({ achats: [...maison, achat('c1', 'brume', '2026-11-01')] })));
dit('P6 achetee il y a plus d un an : ce n est plus « il y a quelques semaines »', [], ids(base({ achats: [...maison, achat('c1', 'brume', '2025-10-01')] })));
dit('P7 un produit que personne n a rachete (le bonnet) ne se finit pas sans reglage', [], ids(base({ achats: [...maison, achat('c1', 'bonnet', '2026-08-01')] })));
dit('P8 la direction lui donne 90 jours : il se propose apres 90 jours, pas avant',
  [['bonnet'], []],
  [ids(base({ achats: [...maison, achat('c1', 'bonnet', '2026-08-01')], reglage: reglageDuBonMoment({ durees: { bonnet: 90 } }) })),
    ids(base({ achats: [...maison, achat('c1', 'bonnet', '2026-10-01')], reglage: reglageDuBonMoment({ durees: { bonnet: 90 } }) }))]);
dit('P9 0 jour : ne se finit pas, meme rachete', [], ids(base({ achats: [...maison, achat('c1', 'brume', '2026-09-20')], reglage: reglageDuBonMoment({ durees: { brume: 0 } }) })));
{
  const venues = [{ jour: '2026-10-10', serviceIds: [SOUFFLE] }];
  const r = base({ serviceIds: [SOUFFLE], venues });
  dit('P10 le compagnon : Le Souffle deux fois (avant et aujourd hui), jamais l hydratation : le soin, pour sa prochaine venue',
    [[HYDRA], 'soin', 0, 'Le Souffle 2 fois, jamais l’hydratation aux sept huiles : pour sa prochaine venue.',
      'Vous avez pris Le Souffle 2 fois, jamais l’hydratation aux sept huiles. À votre prochaine venue, demandez-le à l’accueil.'],
    [ids(r), r[0]?.genre, r[0]?.xof, r[0]?.raison, r[0]?.raisonCliente]);
  dit('P11 une seule fois Le Souffle : rien', [], ids(base({ serviceIds: [SOUFFLE] })));
  dit('P12 l hydratation deja eue (une venue, ou aujourd hui) : rien', [[], []],
    [ids(base({ serviceIds: [SOUFFLE], venues: [...venues, { jour: '2026-06-01', serviceIds: [HYDRA] }] })), ids(base({ serviceIds: [SOUFFLE, HYDRA], venues }))]);
  dit('P13 un enfant : aucun soin compagnon', [], ids(base({ serviceIds: [SOUFFLE], venues, enfant: true })));
  dit('P14 le compagnon retire par la direction (liste vide) ne se propose plus', [], ids(base({ serviceIds: [SOUFFLE], venues, reglage: reglageDuBonMoment({ compagnons: [] }) })));
  dit('P15 un compagnon produit : apres deux Souffle, le shampoing jamais pris', [['shampoing'], 'produit', 'compagnon'],
    (() => { const x = base({ serviceIds: [SOUFFLE], venues, reglage: reglageDuBonMoment({ compagnons: [{ si: [SOUFFLE], fois: 2, alors: 'shampoing' }] }) }); return [ids(x), x[0]?.genre, x[0]?.regle]; })());
}
{
  const rec = (p: string) => ({ serviceId: BOUCLE, produitId: `fi-${p}` });
  const fi = (p: string) => ({ id: `fi-${p}`, catalogProductId: p });
  const tous = ['seuil', 'the', 'meches', 'gel', 'huile'];
  dit('P16 jamais : au seuil (A11), une attention, des meches, un produit a 0 F', ['huile'], ids(base({ recettes: tous.map(rec), fiches: tous.map(fi) })));
  dit('P17 jamais : un produit ecarte par la direction', [], ids(base({ recettes: [rec('huile')], fiches: [fi('huile')], reglage: reglageDuBonMoment({ jamais: ['huile'] }) })));
  dit('P18 jamais : un produit achete dans sa duree d usage, meme par la recette (soixante jours sans reglage)', [[], ['huile']],
    [ids(base({ recettes: [rec('huile')], fiches: [fi('huile')], achats: [...maison, achat('c1', 'huile', '2026-11-20')] })),
      ids(base({ recettes: [rec('huile')], fiches: [fi('huile')], achats: [...maison, achat('c1', 'huile', '2026-09-01')] }))]);
  dit('P19 ce qu elle prend aujourd hui (la piece du jour) ne la rend pas « deja achetee »', ['huile'],
    ids(base({ recettes: [rec('huile')], fiches: [fi('huile')], achats: [...maison, achat('c1', 'huile', J, 'f-jour')], piecesDuJour: ['f-jour'] })));
}
{
  const venues = [{ jour: '2026-10-10', serviceIds: [SOUFFLE] }];
  const r = base({
    serviceIds: [BOUCLE, SOUFFLE], venues,
    recettes: [{ serviceId: BOUCLE, produitId: 'fi-huile' }, { serviceId: BOUCLE, produitId: 'fi-brume' }], fiches: [{ id: 'fi-huile', catalogProductId: 'huile' }, { id: 'fi-brume', catalogProductId: 'brume' }],
    achats: [...maison, achat('c1', 'brume', '2026-09-20'), achat('c1', 'recharge', '2026-08-01'), achat('autre', 'recharge', '2026-01-01'), achat('autre', 'recharge', '2026-04-01')],
  });
  dit('P20 trois au plus, dans l ordre : la recette, puis ce qui est fini, sans doublon (le compagnon attend)',
    [PROPOSITIONS_AU_PLUS, ['huile', 'brume', 'recharge'], ['recette', 'recette', 'fini']], [r.length, ids(r), r.map((x) => x.regle)]);
}
dit('P21 eteinte : rien', [], ids(base({ recettes: [{ serviceId: BOUCLE, produitId: 'fi-huile' }], fiches: [{ id: 'fi-huile', catalogProductId: 'huile' }], reglage: reglageDuBonMoment({ actif: false }) })));
dit('P22 l enfant : les achats du parent qui regle comptent, la raison dit « le soin d aujourd hui »',
  [['brume', 'huile'], 'Le produit du soin d’aujourd’hui.'],
  (() => {
    const x = base({ enfant: true, pourIds: ['parent', 'enfant'], achats: [...maison, achat('parent', 'brume', '2026-09-20')], recettes: [{ serviceId: BOUCLE, produitId: 'fi-huile' }], fiches: [{ id: 'fi-huile', catalogProductId: 'huile' }] });
    return [ids(x).sort(), x.find((p) => p.regle === 'recette')?.raisonCliente];
  })());
dit('P23 le reglage lu : actif par defaut, le compagnon de l audit, des durees bornees, des compagnons complets',
  [true, COMPAGNONS_PAR_DEFAUT.map((c) => ({ si: [...c.si], fois: c.fois, alors: c.alors })), { a: 0, b: 730 }, [{ si: ['x'], fois: 3, alors: 'y' }], ['p'], false],
  (() => {
    const d = reglageDuBonMoment(undefined);
    const r = reglageDuBonMoment({ durees: { a: 0, b: '730', c: -1, d: 900, e: 'x' }, compagnons: [{ si: ['x'], fois: 3, alors: 'y' }, { si: ['x'], fois: 0, alors: 'y' }, { si: ['y'], fois: 2, alors: 'y' }, { si: [], fois: 2, alors: 'z' }], jamais: ['p', 'p', 3], actif: false });
    return [d.actif, d.compagnons, r.durees, r.compagnons, r.jamais, r.actif];
  })());
dit('P24 le compagnon de l audit : Le Souffle deux fois, l hydratation aux sept huiles ; soixante jours ; ni attention ni meches',
  [[[SOUFFLE], 2, HYDRA], 60, ['attentions', 'meches'], 'mnd_gamme_au_bon_moment'],
  [[COMPAGNONS_PAR_DEFAUT[0].si, COMPAGNONS_PAR_DEFAUT[0].fois, COMPAGNONS_PAR_DEFAUT[0].alors], DUREE_D_USAGE_PAR_DEFAUT_JOURS, [...CATEGORIES_JAMAIS_PROPOSEES], CLE_DU_BON_MOMENT]);
dit('P25 la duree d usage : posee, sinon 60 jours pour ce qui se rachete, sinon 0', [45, 60, 0],
  [dureeDUsage('a', reglageDuBonMoment({ durees: { a: 45 } }), new Set()), dureeDUsage('b', reglageDuBonMoment({}), new Set(['b'])), dureeDUsage('c', reglageDuBonMoment({}), new Set())]);
{
  const a = noteLaProposition(undefined, 'fauteuil', ['x', 'y'], '2026-12-01');
  const b = noteLaProposition(a, 'fauteuil', ['y', 'z'], '2026-12-02');
  const c = noteLaProposition(b, 'fauteuil', ['x'], '2026-12-03');
  const d = noteLaProposition(c, 'page', ['x'], '2026-12-03');
  dit('P26 la note : les identifiants s ajoutent, le premier jour reste, rien de neuf rend la meme valeur, chaque place a la sienne',
    [{ fauteuil: { le: '2026-12-01', ids: ['x', 'y'] } }, { le: '2026-12-01', ids: ['x', 'y', 'z'] }, true, { le: '2026-12-03', ids: ['x'] }],
    [a, b.fauteuil, c === b, d.page]);
}
{
  const rdvs = [
    { id: 'r1', clientId: 'c1', date: '2026-11-10', status: 'honoré', serviceIds: [SOUFFLE], invoiceId: 'f1', gammeAuBonMoment: { fauteuil: { le: '2026-11-10', ids: ['brume', 'huile', HYDRA] }, page: { le: '2026-11-10', ids: ['recharge', 'brume'] } } },
    { id: 'r2', clientId: 'c1', date: '2026-11-28', status: 'confirmé', serviceIds: [HYDRA] },
    { id: 'r3', clientId: 'c2', date: '2026-11-12', status: 'honoré', serviceIds: [SOUFFLE], gammeAuBonMoment: { fauteuil: { le: '2026-11-12', ids: [HYDRA] } } },
    { id: 'r4', clientId: 'c2', date: '2026-11-20', status: 'annulé', serviceIds: [HYDRA] },
    { id: 'r5', clientId: 'c3', date: '2026-10-05', status: 'honoré', serviceIds: [], gammeAuBonMoment: { fauteuil: { le: '2026-10-05', ids: ['brume'] } } },
  ];
  const pieces = [
    { id: 'f1', apptId: 'r1', kind: 'facture', status: 'payée', lines: [{ id: 'l1', produitId: 'brume' }, { id: 'gam-recharge', produitId: 'recharge' }] },
    { id: 'dv', apptId: 'r1', kind: 'devis', status: 'envoyée', lines: [{ id: 'l9', produitId: 'huile' }] },
  ];
  const m = mesureDuMois({ mois: '2026-11', rdvs, pieces, soinIds: new Set([SOUFFLE, HYDRA]) });
  dit('P27 la mesure du mois : au fauteuil 2 proposes 1 ajoute (le devis ne compte pas), sur la page 2 proposes 1 ajoute (sa ligne gam-), 2 soins proposes, 1 pris (un rendez-vous annule ne compte pas), octobre a part',
    { mois: '2026-11', fauteuil: { proposes: 2, ajoutes: 1 }, page: { proposes: 2, ajoutes: 1 }, soins: { proposes: 2, pris: 1 } }, m);
  dit('P28 la ligne de Stock & Achats', 'Novembre : au fauteuil, 2 produits proposés, 1 ajouté ; sur la page « Régler », 2 proposés, 1 ajouté ; 2 soins proposés, 1 pris depuis.',
    phraseDeLaMesure(m, 'Novembre'));
  dit('P29 un mois sans proposition le dit', 'Septembre : rien n’a encore été proposé.', phraseDeLaMesure(mesureDuMois({ mois: '2026-09', rdvs, pieces, soinIds: new Set() }), 'Septembre'));
}
{
  const a = achatsDesPieces([
    { id: 'f1', clientId: 'c1', date: '2026-10-01T10:00', kind: 'facture', status: 'payée', lines: [{ produitId: ' brume ' }, { label: 'Rituel' }] },
    { id: 'f2', clientId: 'c1', date: '2026-11-01', kind: 'devis', status: 'envoyée', lines: [{ produitId: 'huile' }] },
    { id: 'f3', clientId: 'c1', date: '2026-11-02', status: 'refusée', lines: [{ produitId: 'huile' }] },
    { id: 'f4', clientId: 'c1', date: '2026-11-03', status: 'brouillon', lines: [{ produitId: 'huile' }] },
    { id: 'f5', clientId: 'c1', date: '2026-11-04', status: 'envoyée', lines: [{ produitId: 'recharge' }] },
  ]);
  dit('P30 les achats : les lignes a produit des factures, ni devis, ni refusee, ni brouillon', [['brume', '2026-10-01', 'f1'], ['recharge', '2026-11-04', 'f5']], a.map((x) => [x.produitId, x.jour, x.pieceId]));
  const m = [achat('c1', 'b', '2026-01-01'), achat('c1', 'b', '2026-01-01', 'autre-piece'), achat('c2', 'b', '2026-01-01'), achat('c2', 'b', '2026-03-12'), achat('c2', 'b', '2026-04-01'), achat('c3', 'x', '2026-02-01')];
  dit('P31 ce qui se rachete : deux jours differents chez une meme cliente ; les ecarts et leur mediane', [['b'], [[20, 70], 45]],
    [[...produitsRachetes(m)], [rachatsObserves(m).get('b')?.ecarts, rachatsObserves(m).get('b')?.mediane]]);
  dit('P32 ses venues : honorees, avant ce jour, les siennes', [['2026-10-10', [SOUFFLE]]],
    venuesDuBonMoment([{ clientId: 'c1', date: '2026-10-10', status: 'honoré', serviceIds: [SOUFFLE] }, { clientId: 'c1', date: J, status: 'honoré', serviceIds: [SOUFFLE] }, { clientId: 'c1', date: '2026-10-11', status: 'annulé', serviceIds: [SOUFFLE] }, { clientId: 'c2', date: '2026-10-10', status: 'honoré', serviceIds: [SOUFFLE] }], 'c1', J).map((v) => [v.jour, v.serviceIds]));
  dit('P33 les jours et les dates dites', [72, '20 septembre', '1er mars 2025', 'Le Souffle', 'Sans point'],
    [joursDuBonMoment('2026-09-20', J), dateDuBonMoment('2026-09-20', J), dateDuBonMoment('2025-03-01', J), nomCourtDuBonMoment('KLƆKLƆ™ Essentiel · Le Souffle'), nomCourtDuBonMoment('Sans point')]);
}

/* ══ ② LA VRAIE FONCTION `regler-la-seance` ═════════════════════════════ */
type Row = { id?: string; key?: string; branch_id?: string | null; data?: Any; updated_at?: string; [k: string]: Any };
const db: Record<string, Row[]> = {};
let tic = 0;
/* Les achats de la maison, illisibles : une erreur rendue (la base refuse),
   ou une lecture qui jette (le réseau tombe). */
let piecesIllisibles: false | 'erreur' | 'jette' = false;
const litCol = (r: Row, col: string): unknown => {
  if (!col.startsWith('data')) return r[col];
  let x: Any = r.data;
  for (const p of col.replace(/^data/, '').split(/->>?/).filter(Boolean)) x = x?.[p];
  return x;
};
class Requete {
  filtres: ((r: Row) => boolean)[] = [];
  mode: 'select' | 'insert' | 'update' = 'select';
  valeur: Any = null; de = 0; a = Infinity; seul = false; compte = false; rend = false;
  constructor(public table: string) {}
  select(_c?: string, o?: { count?: string }) { if (this.mode !== 'select') this.rend = true; if (o?.count) this.compte = true; return this; }
  eq(c: string, v: unknown) { this.filtres.push((r) => String(litCol(r, c) ?? '') === String(v)); return this; }
  /* Vague E (17 décembre 2026) : la quatrième porte lit un jeton d'avant (`anciens`, « cs ») et le lien vivant (`is null`). */
  filter(c: string, op: string, v: string) { const voulu = JSON.parse(v) as unknown[]; this.filtres.push((r) => { const y = litCol(r, c); return op === 'cs' && Array.isArray(y) && voulu.every((z) => y.includes(z)); }); return this; }
  contains(c: string, vs: unknown[]) { this.filtres.push((r) => { const y = litCol(r, c); return Array.isArray(y) && vs.every((z) => y.includes(z)); }); return this; }
  is(c: string, v: unknown) { this.filtres.push((r) => (litCol(r, c) ?? null) === v); return this; }
  ilike(c: string, motif: string) {
    const voulu = motif.replace(/%/g, '').toLowerCase();
    this.filtres.push((r) => { const x = litCol(r, c); return (typeof x === 'string' ? x : JSON.stringify(x ?? '')).toLowerCase().includes(voulu); });
    return this;
  }
  gte(c: string, v: unknown) { this.filtres.push((r) => String(litCol(r, c) ?? '') >= String(v)); return this; }
  in(c: string, vs: unknown[]) { this.filtres.push((r) => vs.map(String).includes(String(litCol(r, c) ?? ''))); return this; }
  order() { return this; }
  range(de: number, a: number) { this.de = de; this.a = a; return this; }
  limit(k: number) { this.a = this.de + k - 1; return this; }
  maybeSingle() { this.seul = true; return this; }
  insert(row: Row) { this.mode = 'insert'; this.valeur = row; return this; }
  update(o: Any) { this.mode = 'update'; this.valeur = o; return this; }
  then(ok: (x: Any) => Any, ko2?: (e: Any) => Any) { return Promise.resolve(this.fais()).then(ok, ko2); }
  fais(): Any {
    if (piecesIllisibles && this.table === 'invoices' && this.mode === 'select' && !this.seul && this.filtres.length > 1) {
      if (piecesIllisibles === 'jette') throw new Error('fetch failed');
      return { data: null, error: { message: 'statement timeout' } };
    }
    const t = (db[this.table] ??= []);
    if (this.mode === 'insert') { t.push({ ...structuredClone(this.valeur), updated_at: `t${++tic}` }); return { data: null, error: null }; }
    const lus = t.filter((r) => this.filtres.every((f) => f(r)));
    if (this.mode === 'update') {
      for (const r of lus) { Object.assign(r, structuredClone(this.valeur)); r.updated_at = `t${++tic}`; }
      return { data: this.rend ? lus.map((r) => ({ id: r.id })) : null, error: null };
    }
    if (this.compte) return { count: lus.length, error: null };
    const data = structuredClone(lus.slice(this.de, Number.isFinite(this.a) ? this.a + 1 : undefined));
    return { data: this.seul ? (data[0] ?? null) : data, error: null };
  }
}
const admin = { from: (t: string) => new Requete(t), rpc: async () => ({ data: null, error: { message: 'rpc' } }) };
const env: Record<string, string> = { SUPABASE_URL: 'http://base', SERVICE_KEY: 'service', KKIAPAY_PUBLIC_KEY: 'pk', KKIAPAY_PRIVATE_KEY: 'pv', KKIAPAY_SECRET_KEY: 'sk' };
let regler: ((req: Request) => Promise<Response>) | null = null;
{
  const module = { exports: {} as Record<string, unknown> };
  new Function('createClient', 'Deno', 'fetch', 'module', 'exports', readFileSync(process.env.BON_MOMENT_REGLER as string, 'utf8'))(
    () => admin, { env: { get: (k: string) => env[k] }, serve: (x: typeof regler) => { regler = x; } }, async () => new Response('{}', { status: 404 }), module, module.exports,
  );
}
let ip = 0;
const appelle = async (corps?: Record<string, unknown>) => {
  const r = await regler!(new Request('http://f/x', corps ? { method: 'POST', body: JSON.stringify(corps), headers: { 'x-forwarded-for': `9.8.${++ip % 250}.1` } } : { method: 'GET' }));
  return { status: r.status, corps: await r.json() as Any };
};
const JETON = jetonDe([2, 7, 1, 8, 2, 8, 1, 8, 2, 8, 4, 5, 9, 0]);
const cat = (id: string, stock: number, order: number, o: Record<string, unknown> = {}, branche: string | null = null): Row => ({ id, branch_id: branche, data: { id, name: `Produit ${id}`, priceXof: 5000, stock, order, categoryId: 'home-rituals', ...o } });
const piece = (id: string, apptId: string, clientId: string, date: string, lignes: Any[], status = 'payée'): Row => ({
  id, branch_id: BR, updated_at: 't0', data: { id, kind: 'facture', status, apptId, clientId, date, number: `N-${id}`, lines: lignes, globalDiscountPct: 0, payments: [] },
});
const remplis = (o: { enfant?: boolean; reglage?: Any; reglee?: boolean } = {}) => {
  tic = 0;
  db.appointments = [
    { id: 'r1', branch_id: BR, updated_at: 't0', data: { id: 'r1', clientId: 'c1', date: J, time: '10:00', status: 'confirmé', serviceIds: [BOUCLE, SOUFFLE], lienDeReglement: { jeton: JETON, creeLe: 'x' } } },
    { id: 'r0', branch_id: BR, updated_at: 't0', data: { id: 'r0', clientId: 'c1', date: '2026-10-10', status: 'honoré', serviceIds: [SOUFFLE] } },
  ];
  db.invoices = [
    piece('f1', 'r1', 'c1', J, [{ id: 'l0', label: 'Rituel', qty: 1, unitXof: 10000, discountPct: 0 }], o.reglee ? 'payée' : 'envoyée'),
    piece('f0', 'r0', 'c1', '2026-09-20', [{ id: 'l1', label: 'Brume', qty: 1, unitXof: 5000, produitId: 'brume', discountPct: 0 }]),
    piece('fa', 'rx', 'autre', '2026-03-01', [{ id: 'l2', label: 'Brume', qty: 1, unitXof: 5000, produitId: 'brume', discountPct: 0 }]),
    piece('fb', 'ry', 'autre', '2026-05-01', [{ id: 'l3', label: 'Brume', qty: 1, unitXof: 5000, produitId: 'brume', discountPct: 0 }]),
  ];
  if (o.reglee) db.invoices[0].data.payments = [{ id: 'esp', amountXof: 10000, method: 'Espèces', date: J }];
  db.edge_rate_limits = [];
  db.catalog_products = [cat('brume', 99, 1), cat('huile', 99, 2), cat('maison', 99, 3, {}, BR), cat('bas', 2, 4), cat('the', 99, 5, { categoryId: 'attentions' })];
  db.stock_produits = [{ id: 'fi-huile', branch_id: BR, data: { id: 'fi-huile', branchId: BR, nom: 'Huile', famille: 'consommable', modeleId: 'mod-h', actif: true, seuilAlerte: 0, stockCible: 0 } },
    { id: 'fi-huile-v', branch_id: BR, data: { id: 'fi-huile-v', branchId: BR, nom: 'Huile', famille: 'revente', modeleId: 'mod-h', catalogProductId: 'huile', actif: true, seuilAlerte: 1, stockCible: 6 } }];
  db.stock_mouvements = [{ id: 'm1', branch_id: BR, data: { id: 'm1', produitId: 'fi-huile-v', quantite: 9, type: 'ajustement', date: J } }];
  db.consommations = [{ id: 'c-1', branch_id: BR, data: { id: 'c-1', branchId: BR, serviceId: BOUCLE, produitId: 'fi-huile', quantite: 1, unite: 'ml' } }];
  db.catalog_services = soins.map((s) => ({ id: s.id, branch_id: null, data: { id: s.id, name: s.nom, ...(s.archive ? { archived: true } : {}) } }));
  db.clients = [{ id: 'c1', branch_id: BR, data: { id: 'c1', segments: o.enfant ? ['Enfant'] : [], familyId: o.enfant ? 'fam' : undefined } }];
  db.families = [{ id: 'fam', branch_id: BR, data: { id: 'fam', payerClientId: 'parent' } }];
  db.documents = o.reglage === undefined ? [] : [{ key: 'mnd_gamme_au_bon_moment', data: o.reglage }];
};
const lire = () => appelle({ action: 'gamme', jeton: JETON, geste: 'lire' });

remplis();
{
  const r = await lire();
  dit('F1 l etagere voit enfin le catalogue commun (sans maison) avec celui de la maison ; rien au seuil (l etagere elle-meme ne change pas de regle)',
    ['brume', 'huile', 'maison', 'the'], (r.corps.produits ?? []).map((p: Any) => p.id));
  dit('F2 les propositions : la recette (par son modele), ce qui est fini, puis le compagnon ; la raison est celle ecrite pour elle',
    [['huile', 'brume', HYDRA], ['produit', 'produit', 'soin'],
      ['Le produit de votre soin d’aujourd’hui.', 'Votre Produit brume date du 20 septembre : il doit toucher à sa fin.', 'Vous avez pris Le Souffle 2 fois, jamais l’hydratation aux sept huiles. À votre prochaine venue, demandez-le à l’accueil.']],
    [(r.corps.proposes ?? []).map((p: Any) => p.id), (r.corps.proposes ?? []).map((p: Any) => p.genre), (r.corps.proposes ?? []).map((p: Any) => p.raison)]);
  dit('F3 la raison de l equipe ne part jamais sur la page', false, JSON.stringify(r.corps).includes('pendant son soin'));
  const rdv = db.appointments.find((x) => x.id === 'r1')!;
  dit('F4 ce qui a ete propose se note sur le rendez-vous, cote page', { ids: ['huile', 'brume', HYDRA] }, { ids: rdv.data.gammeAuBonMoment?.page?.ids });
  const heure = rdv.updated_at;
  await lire();
  dit('F5 une seconde lecture ne reecrit pas le rendez-vous', heure, db.appointments.find((x) => x.id === 'r1')!.updated_at);
}
remplis({ reglee: true });
{
  const r = await lire();
  dit('F6 une seance reglee : l etagere, aucune proposition, rien de note', [4, 0, undefined],
    [(r.corps.produits ?? []).length, (r.corps.proposes ?? []).length, db.appointments.find((x) => x.id === 'r1')!.data.gammeAuBonMoment]);
}
remplis();
piecesIllisibles = 'erreur';
{
  const r = await lire();
  dit('F7 une lecture refusee : l etagere d avant, aucune proposition (rien sur des achats a moitie lus)', [200, 4, 0], [r.status, (r.corps.produits ?? []).length, (r.corps.proposes ?? []).length]);
}
remplis();
piecesIllisibles = 'jette';
{
  const r = await lire();
  dit('F7b une lecture qui jette (le reseau tombe) : la page ne tombe pas, l etagere reste', [200, 4, 0], [r.status, (r.corps.produits ?? []).length, (r.corps.proposes ?? []).length]);
}
piecesIllisibles = false;
remplis({ reglage: { actif: false } });
dit('F8 la direction l a eteinte : aucune proposition', 0, ((await lire()).corps.proposes ?? []).length);
remplis({ enfant: true });
{
  db.invoices.find((x) => x.id === 'f0')!.data.clientId = 'parent';
  const r = await lire();
  dit('F9 un enfant : les achats du parent qui regle comptent, aucun soin compagnon', [['huile', 'brume'], 'Le produit du soin d’aujourd’hui.'],
    [(r.corps.proposes ?? []).map((p: Any) => p.id), (r.corps.proposes ?? [])[0]?.raison]);
}
remplis();
dit('F10 la fonction dit sa version', '2026-12-17-a', (await appelle()).corps.version);
{
  const fn = lis('supabase/functions/regler-la-seance/index.ts');
  const bloc = (t: string) => { const a = t.indexOf('/* ⟨la-gamme-au-bon-moment⟩ */'); const b = t.indexOf('/* ⟨/la-gamme-au-bon-moment⟩ */'); return a >= 0 && b > a ? t.slice(a, b) : null; };
  const original = bloc(lis('src/shared/la-gamme-au-bon-moment-pur.ts'));
  dit('F11 la fonction porte le bloc de la regle, mot pour mot', [true, true], [bloc(fn) !== null, original !== null && bloc(fn) === original]);
  const code = sansCommentaires(fn);
  dit('F12 la note de la page s ecrit sous condition (l heure de la ligne), la raison envoyee est celle d elle',
    [true, true], [/noteLaPageDuBonMoment[\s\S]{0,900}q = q\.eq\('updated_at', r\.updated_at\)/.test(code), code.includes('raison: raisonCliente')]);
}

/* ══ ③ LE CÂBLAGE ═══════════════════════════════════════════════════════ */
{
  /* LA FENÊTRE « ENCAISSER LE RITUEL » EST RETIRÉE (Portes, V7, 15 décembre
     2026) : le fauteuil encaisse dans la vente de la Caisse ; la carte s'y
     ouvre dans « La Gamme », et la vente note la proposition, dans ses deux
     chemins (la pièce neuve, la pièce reprise). Le repère absent rend -1 : l'épreuve crie. */
  const vente = sansCommentaires(lis('src/apps/trone/routes/vente/Caisse.tsx'));
  const iBon = vente.indexOf('<AuBonMoment propositions={auBonMoment} panier={panierGamme} auPanier={auPanierGamme} currency={currency} />');
  const iAvant = vente.indexOf('<AvantDePartir branchId={branch.id} produits={products} panier={panierGamme} auPanier={auPanierGamme} currency={currency} />');
  dit('C1 au fauteuil : la carte s ouvre dans la vente, au-dessus d « Avant de partir », sur le panier de la Gamme', [true, true],
    [iBon > 0, iAvant > iBon]);
  dit('C2 l encaissement note ce que la carte proposait, cote fauteuil (la piece neuve, la piece reprise, le serveur)', true,
    (vente.match(/\.\.\.\(auBonMoment\.length > 0 \? \{ gammeAuBonMoment: noteLaProposition\(a\.gammeAuBonMoment, 'fauteuil', auBonMoment\.map\(\(x\) => x\.id\), dateVente\) \} : \{\}\),/g) ?? []).length === 3);
  const chaise = sansCommentaires(lis('src/apps/trone/routes/clients/LaGammeAuBonMoment.tsx'));
  dit('C3 la carte du fauteuil lit la regle d A11 (en rayon au-dessus du seuil), le parent qui regle, l enfant, les recettes de la maison', [true, true, true, true],
    [chaise.includes('seVend: (id) => seProposeEnLigne(enRayon.get(id))'), chaise.includes('payerClientIdOf(fiche, families)'),
      chaise.includes("(fiche.segments ?? []).includes('Enfant') || estMineur(fiche, jour)"), chaise.includes('recettes: recettes.filter((r) => r.branchId === branchId)')]);
  dit('C4 un toucher ajoute au ticket par le panier, un second le retire ; un soin ne s ajoute pas', [true, true],
    [chaise.includes('onClick={() => auPanier(p.id, q > 0 ? -q : 1)}'), /if \(p\.genre === 'soin'\) \{[\s\S]{0,300}<div /.test(chaise)]);
  const page = sansCommentaires(lis('src/apps/regler/App.tsx'));
  dit('C5 la page : sur sa note seulement (une seance, sa piece, son telephone, jamais l invitee, jamais la facture seule), un produit s ajoute par la meme porte que l etagere', [true, true, true],
    [page.includes('const surSaNote = ecran.k === \'page\' && !ecran.page.tetes && !ecran.page.sansPiece && !ecran.page.parInvitee && !ecran.page.porte && !auTpe();'),
      page.includes('{surSaNote && proposes.length > 0 && ('), page.includes('onPrends={() => { void prendsALaGamme(x.id); }}')]);
  dit('C6 l etagere garde son repli : sans proposition, toute la Gamme comme avant', true,
    page.includes('{produits.filter((x) => !proposes.some((q) => q.id === x.id)).map((x) => {'));
  dit('C7 Stock & Achats porte la ligne du mois', true, lis('src/apps/trone/routes/vente/stock/LeStock.tsx').includes('<LaGammeAuBonMomentDuMois />'));
  dit('C8 le rendez-vous connait la note, le reglage vit dans documents sous sa cle', [true, true],
    [lis('src/shared/agenda.ts').includes('gammeAuBonMoment?: PropositionsNotees;'), lis('src/shared/la-gamme-au-bon-moment.ts').includes('bindDocument(bonMomentStore, CLE_DU_BON_MOMENT);')]);
  const pur = sansCommentaires(lis('src/shared/la-gamme-au-bon-moment-pur.ts'));
  dit('C9 la regle n ecrit rien et ne lit aucune horloge (le jour lui est donne)', [false, false, false],
    [/Date\.now\(\)|new Date\(\)/.test(pur), /from '\.\/(store|sync|supabase)'/.test(pur), /localStorage|fetch\(/.test(pur)]);
}

console.log(`RESULTAT ${JSON.stringify({ ko, n })}`);
