/* Le harnais de `verifie-l-adresse-de-la-caisse` : la règle pure, sans
   magasin ni écran. Construit par esbuild, une panne à la fois. */
import { lisLAdresse, retourDe, retourDit, type LecteursDeLAdresse } from '../src/apps/trone/routes/vente/caisse/adresse-de-la-caisse-pur';

let echecs = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) echecs += 1;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : `\n       obtenu  ${JSON.stringify(obtenu)}\n       attendu ${JSON.stringify(attendu)}`}`);
};

type R = { id: string; clientId?: string; branchId?: string; status?: string };
const RDVS: R[] = [
  { id: 'r-ok', clientId: 'c1', branchId: 'b1', status: 'confirmé' },
  { id: 'r-ailleurs', clientId: 'c1', branchId: 'b2', status: 'confirmé' },
  { id: 'r-annule', clientId: 'c1', branchId: 'b1', status: 'annulé' },
  { id: 'r-sans-fiche', branchId: 'b1', status: 'honoré' },
  { id: 'r-piece-reste', clientId: 'c1', branchId: 'b1', status: 'honoré' },
  { id: 'r-piece-reglee', clientId: 'c1', branchId: 'b1', status: 'honoré' },
  { id: 'r-offert', clientId: 'c1', branchId: 'b1', status: 'honoré' },
];
const PIECES = [
  { id: 'p-reste', clientId: 'c1', branchId: 'b1', kind: 'facture', number: 'MND-0101', reste: 5000, rdv: 'r-piece-reste' },
  { id: 'p-reglee', clientId: 'c1', branchId: 'b1', kind: 'facture', number: 'MND-0102', reste: 0, rdv: 'r-piece-reglee' },
  { id: 'p-ailleurs', clientId: 'c1', branchId: 'b2', kind: 'facture', number: 'MND-0103', reste: 2000 },
  { id: 'p-devis', clientId: 'c1', branchId: 'b1', kind: 'devis', number: 'MND-D-0001', reste: 9000 },
  { id: 'p-libre', clientId: 'c1', branchId: 'b1', kind: 'facture', reste: 3000 },
  /* V4 : la pièce d'une formule, la pièce au nom du parent payeur, la pièce d'un rendez-vous annulé. */
  { id: 'p-formule', clientId: 'c1', branchId: 'b1', kind: 'facture', number: 'MND-0104', reste: 4000, subId: 'sub-1' },
  { id: 'p-parent', clientId: 'c-parent', forClientId: 'c1', branchId: 'b1', kind: 'facture', number: 'MND-0105', reste: 6000 },
  { id: 'p-rdv-annule', clientId: 'c1', branchId: 'b1', kind: 'facture', number: 'MND-0106', reste: 7000, rdv: 'r-annule' },
  { id: 'p-sans-cliente', branchId: 'b1', kind: 'facture', number: 'MND-0107', reste: 1000 },
];
const CLIENTES = [
  { id: 'c1', branchId: 'b1' },
  { id: 'c-ailleurs', branchId: 'b2' },
  { id: 'c-archivee', branchId: 'b1', archived: true },
];
const L: LecteursDeLAdresse = {
  brancheId: 'b1',
  nomDeLaMaison: (b) => (b === 'b2' ? 'MND Calavi' : undefined),
  rdv: (id) => RDVS.find((r) => r.id === id),
  cliente: (id) => CLIENTES.find((c) => c.id === id),
  piece: (id) => PIECES.find((p) => p.id === id),
  /* V5 : le contrat de la formule, pour que la pièce d'une formule mène à l'échéance. */
  formule: (id) => (id === 'sub-1' ? { id, clientId: 'c1', branchId: 'b1' } : undefined),
  pieceDuRdv: (a) => PIECES.find((p) => p.rdv === a.id),
  rdvDeLaPiece: (p) => RDVS.find((r) => r.id === PIECES.find((x) => x.id === p.id)?.rdv),
  resteDeLaPiece: (p) => PIECES.find((x) => x.id === p.id)?.reste ?? 0,
  duDuRdv: (a) => (a.id === 'r-offert' ? 0 : 25000),
};
const g = (a: Parameters<typeof lisLAdresse>[0]) => {
  const d = lisLAdresse(a, L);
  return d.geste === 'refus' ? [d.geste, d.dit, d.pieceId ?? null, !!d.attendre] : d;
};

/* ── Le rendez-vous ── */
dit('un rendez-vous de la maison ouvre SA vente, déjà remplie', { geste: 'vente-du-rdv', rdvId: 'r-ok', clientId: 'c1' }, g({ rdv: 'r-ok' }));
dit('un rendez-vous pas encore sur le poste attend, l adresse reste', ['refus', 'Ce rendez-vous n’est pas encore sur ce poste. Il arrive peut-être : la vente s’ouvrira seule dès qu’il sera là.', null, true], g({ rdv: 'r-inconnu' }));
dit('un rendez-vous d une autre maison est refusé, la maison nommée', ['refus', 'Ce rendez-vous est à MND Calavi : passez sur cette maison pour l’encaisser.', null, false], g({ rdv: 'r-ailleurs' }));
dit('un rendez-vous annulé : rien à encaisser', ['refus', 'Ce rendez-vous est annulé : il n’y a rien à encaisser.', null, false], g({ rdv: 'r-annule' }));
dit('un rendez-vous sans fiche : la phrase dit quoi faire', 'refus', (g({ rdv: 'r-sans-fiche' }) as unknown[])[0]);
/* La vente reprend la pièce (Portes, V3, 3 décembre 2026) : elle s'ouvrait dans sa fenêtre. */
dit('un rituel qui a déjà sa pièce, réglée en partie : SA vente, avec sa pièce', { geste: 'vente-du-rdv', rdvId: 'r-piece-reste', clientId: 'c1', pieceId: 'p-reste' }, g({ rdv: 'r-piece-reste' }));
/* V7 : un rituel déjà réglé s'ouvre pour sa Gamme ou son pourboire seulement, sur SA pièce (la fenêtre retirée). */
dit('un rituel déjà réglé : sa vente, pour la Gamme ou le pourboire, sur sa pièce', { geste: 'vente-du-rdv', rdvId: 'r-piece-reglee', clientId: 'c1', pieceId: 'p-reglee', regle: true }, g({ rdv: 'r-piece-reglee' }));
dit('... mais une capture ou des espèces d un TPE ne s y posent pas : elles paieraient une seconde fois', [['refus', 'Ce rituel est déjà réglé.', 'p-reglee', false], ['refus', 'Ce rituel est déjà réglé.', 'p-reglee', false]],
  [g({ rdv: 'r-piece-reglee', capture: 'cap-1' }), g({ rdv: 'r-piece-reglee', especes: 'esp-1' })]);
dit('un rituel qui ne doit rien : refusé', 'refus', (g({ rdv: 'r-offert' }) as unknown[])[0]);

/* ── La pièce (Portes, V4, 10 décembre 2026 : le reste d'une facture passe par la vente) ── */
dit('une facture liée à un rendez-vous prend le chemin de la reprise (V3), avec sa pièce', { geste: 'vente-du-rdv', rdvId: 'r-piece-reste', clientId: 'c1', pieceId: 'p-reste' }, g({ facture: 'p-reste' }));
dit('une facture sans rendez-vous : le reste de la pièce, dans la vente', { geste: 'reste-de-la-piece', pieceId: 'p-libre', clientId: 'c1' }, g({ facture: 'p-libre' }));
dit('la pièce au nom du parent payeur ouvre la vente de la cliente soignée (forClientId)', { geste: 'reste-de-la-piece', pieceId: 'p-parent', clientId: 'c1' }, g({ facture: 'p-parent' }));
dit('« Solder par l avoir » : la tuile Avoir d office ; un autre mot ne choisit rien', [{ geste: 'reste-de-la-piece', pieceId: 'p-libre', clientId: 'c1', tuile: 'avoir' }, { geste: 'reste-de-la-piece', pieceId: 'p-libre', clientId: 'c1' }],
  [g({ facture: 'p-libre', moyen: 'avoir' }), g({ facture: 'p-libre', moyen: 'especes' })]);
/* V5 (14 décembre 2026) : la pièce d'une formule mène à l'échéance, que la RPC écrit ; plus le refus de V4. */
dit('la pièce d une formule mène à l échéance de son contrat (V5), au nom de la cliente du contrat', { geste: 'echeance', subId: 'sub-1', clientId: 'c1' }, g({ facture: 'p-formule' }));
dit('la pièce d un rendez-vous annulé reste une pièce seule', { geste: 'reste-de-la-piece', pieceId: 'p-rdv-annule', clientId: 'c1' }, g({ facture: 'p-rdv-annule' }));
dit('une pièce sans cliente est refusée, la pièce montrée', ['refus', 'p-sans-cliente'], ((x) => [x[0], x[2]])(g({ facture: 'p-sans-cliente' }) as unknown[]));
dit('une facture réglée : refusée', ['refus', 'Cette facture est déjà réglée.', 'p-reglee', false], g({ facture: 'p-reglee' }));
dit('un devis ne s encaisse pas', ['refus', 'Un devis ne s’encaisse pas : il devient une facture d’abord.', 'p-devis', false], g({ facture: 'p-devis' }));
dit('une pièce d une autre maison est refusée', ['refus', 'Cette pièce est à MND Calavi : passez sur cette maison pour l’encaisser.', null, false], g({ facture: 'p-ailleurs' }));
dit('une pièce pas encore sur le poste attend', true, (g({ facture: 'p-inconnue' }) as unknown[])[3]);

/* ── La cliente ── */
dit('une cliente de la maison : une vente à son nom', { geste: 'vente-pour', clientId: 'c1' }, g({ client: 'c1' }));
dit('une cliente d une autre maison est refusée', ['refus', 'Sa fiche est à MND Calavi : passez sur cette maison pour l’encaisser.', null, false], g({ client: 'c-ailleurs' }));
dit('une fiche archivée est refusée', ['refus', 'Sa fiche est archivée : rouvrez-la d’abord.', null, false], g({ client: 'c-archivee' }));
dit('une fiche pas encore sur le poste attend', true, (g({ client: 'c-inconnue' }) as unknown[])[3]);

/* ── L'ordre, et le rien ── */
dit('le rendez-vous passe avant la cliente et la pièce', 'vente-du-rdv', (lisLAdresse({ rdv: 'r-ok', client: 'c-ailleurs', facture: 'p-devis' }, L)).geste);
dit('la pièce passe avant la cliente', 'refus', (lisLAdresse({ facture: 'p-devis', client: 'c1' }, L)).geste);
dit('une adresse vide, ou d espaces, ne demande rien', [{ geste: 'rien' }, { geste: 'rien' }], [lisLAdresse({}, L), lisLAdresse({ rdv: '  ', client: '' }, L)]);

/* ── Le retour ── */
dit('le retour : une adresse du Trône, jamais la Caisse, jamais ailleurs',
  ['/calendrier', '/customers?id=c1', null, null, null, null, null, null],
  [retourDe({ retour: '/calendrier' }), retourDe({ retour: '/customers?id=c1' }), retourDe({ retour: '/caisse?rdv=x' }), retourDe({ retour: '/caisse' }),
    retourDe({ retour: '//ailleurs.example' }), retourDe({ retour: 'https://ailleurs.example' }), retourDe({ retour: 42 }), retourDe(null)]);
dit('« Retour » dit où il ramène',
  ['Retour au Calendrier', 'Retour à sa fiche', 'Retour aux clientes', 'Retour à Aujourd’hui', 'Retour à la facture', 'Retour aux comptes', 'Retour'],
  [retourDit('/calendrier'), retourDit('/customers?id=c1'), retourDit('/customers'), retourDit('/'), retourDit('/factures?id=p'), retourDit('/comptes'), retourDit('/inconnu')]);

console.log(`\n${echecs ? `${echecs} épreuve(s) en échec.` : 'Toutes les épreuves de la règle passent.'}`);
process.exit(echecs ? 1 : 0);
