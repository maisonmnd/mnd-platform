/* LE REGISTRE DES PAYEURS, ÉPROUVÉ — `node scripts/verifie-les-payeurs.mjs`.

   18 décembre 2026. Deux juges purs :
   · `lignesDesPayeurs` (shared/payeurs-pur) : qui entre au registre, avec
     quel foyer, quels siens, quel e-mail, quel compte ;
   · `tetesPortees` (shared/accounts) : le payeur qui ne se coiffe pas porte
     TOUS les siens, adultes compris ; un parent qui se coiffe garde les
     mineurs seuls. Même règle que la base (0303).

   Têtes inventées, aucune cliente réelle. */
import type { Client, Family } from '../src/shared/clients';
import { etatDuCompte, foyerDuPayeur, lignesDesPayeurs, reglePourLesSiens, sansPorteVersMaCouronne } from '../src/shared/payeurs-pur';
import { tetesPortees } from '../src/shared/accounts';

let n = 0; let ko = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom} → ${JSON.stringify(obtenu)}`);
  if (!ok) console.log(`       attendu ${JSON.stringify(attendu)}`);
};

const AUJ = '2026-12-18';
const c = (o: Partial<Client> & Pick<Client, 'id' | 'name'>): Client => ({
  branchId: 'b1', phone: '', city: '', persona: 'p-initie', since: '2026-01-01', segments: [], priceCoef: 1, loyaltyPoints: 0, ...o,
});

/* Le foyer du mari : lui (règle, ne se coiffe pas), sa femme adulte sans date. */
const mari = c({ id: 'mari', name: 'Monsieur du banc', civilite: 'monsieur', phone: '+22901000001', payeuseSeulement: true, familyId: 'fam-mari' });
const femme = c({ id: 'femme', name: 'Madame du banc', familyId: 'fam-mari' });
/* Le foyer de la mère : elle (règle, ne se coiffe pas, e-mail posé, compte ouvert), deux enfants. */
const mere = c({ id: 'mere', name: 'Maman du banc', payeuseSeulement: true, email: ' Maman@Banc.test ', authUserId: 'uid-mere' });
const fille = c({ id: 'fille', name: 'Fille du banc', familyId: 'fam-mere', birthday: '2013-05-22' });
const fils = c({ id: 'fils', name: 'Fils du banc', familyId: 'fam-mere', birthday: '2019-02-01' });
const archive = c({ id: 'archive', name: 'Archivé du banc', familyId: 'fam-mere', birthday: '2016-01-01', archived: true });
/* Le foyer d'une cliente qui se coiffe ET règle : grande fille adulte, petit mineur. */
const cliente = c({ id: 'cliente', name: 'Cliente du banc', familyId: 'fam-cliente', birthday: '1985-01-01' });
const grande = c({ id: 'grande', name: 'Grande du banc', familyId: 'fam-cliente', birthday: '2004-06-01' });
const petit = c({ id: 'petit', name: 'Petit du banc', familyId: 'fam-cliente', birthday: '2020-06-01' });
/* Une payeuse archivée, et une payeuse sans foyer du tout. */
const partie = c({ id: 'partie', name: 'Partie du banc', payeuseSeulement: true, archived: true });
const seule = c({ id: 'seule', name: 'Seule du banc', payeuseSeulement: true, email: 'seule@banc.test' });

const familles: Family[] = [
  { id: 'fam-mari', branchId: 'b1', name: 'Foyer du mari', payerClientId: 'mari' },
  { id: 'fam-mere', branchId: 'b1', name: 'Foyer de la mère', payerClientId: 'mere' },
  { id: 'fam-cliente', branchId: 'b1', name: 'Foyer de la cliente', payerClientId: 'cliente' },
];
const tous = [femme, mari, fils, fille, mere, archive, cliente, grande, petit, partie, seule];

/* ── Le registre ──────────────────────────────────────────────────────── */
dit('P1 le juge du registre : règle pour les siens, pas archivé', [true, true, false, false, false],
  [reglePourLesSiens(mari), reglePourLesSiens(mere), reglePourLesSiens(cliente), reglePourLesSiens(partie), reglePourLesSiens(femme)]);

const L = lignesDesPayeurs(tous, familles, AUJ);
dit('P2 trois lignes, triées par nom : la mère, le mari, la payeuse seule (la cliente qui se coiffe et l archivée n y sont pas)',
  ['Maman du banc', 'Monsieur du banc', 'Seule du banc'], L.map((l) => l.nom));
const lMari = L.find((l) => l.id === 'mari')!;
const lMere = L.find((l) => l.id === 'mere')!;
const lSeule = L.find((l) => l.id === 'seule')!;
dit('P3 le mari : son foyer, sa femme (adulte, sans âge) parmi les siens, le mot n est pas « enfant »',
  ['fam-mari', 'Foyer du mari', [{ id: 'femme', nom: 'Madame du banc' }], 'monsieur', '+22901000001'],
  [lMari.foyerId, lMari.foyer, lMari.siens, lMari.civilite, lMari.phone]);
dit('P4 la mère : son foyer retrouvé par ★ payeur (son familyId est perdu), les deux enfants de l aîné au plus jeune, pas l archivé',
  ['fam-mere', ['Fille du banc', 'Fils du banc'], [13, 7]],
  [lMere.foyerId, lMere.siens.map((s) => s.nom), lMere.siens.map((s) => s.age)]);
dit('P5 l e-mail se lit propre (espaces retirés), le compte se lit sur authUserId',
  ['Maman@Banc.test', true, '', false, 'seule@banc.test', false],
  [lMere.email, lMere.compte, lMari.email, lMari.compte, lSeule.email, lSeule.compte]);
dit('P6 l état du compte : ouvert, sans e-mail, attendu ; la porte vers Ma Couronne manque au mari seul',
  ['ouvert', 'sans-email', 'attendu', false, true, false],
  [etatDuCompte(lMere), etatDuCompte(lMari), etatDuCompte(lSeule), sansPorteVersMaCouronne(lMere), sansPorteVersMaCouronne(lMari), sansPorteVersMaCouronne(lSeule)]);
dit('P7 la payeuse sans foyer : ligne présente, personne de rattaché', ['', []], [lSeule.foyer, lSeule.siens]);
dit('P8 le foyer d un payeur : ★ payeur d abord, puis le lien de la fiche ; rien sans l un ni l autre',
  ['fam-mere', 'fam-mari', undefined],
  [foyerDuPayeur(mere, familles)?.id, foyerDuPayeur({ id: 'x', familyId: 'fam-mari' }, familles)?.id, foyerDuPayeur(seule, familles)?.id]);
dit('P9 les siens d un mari : une femme sans date passe avant un enfant daté',
  ['Sans date du banc', 'Petite du banc'],
  lignesDesPayeurs([mari, c({ id: 'pt', name: 'Petite du banc', familyId: 'fam-mari', birthday: '2018-01-01' }), c({ id: 'sd', name: 'Sans date du banc', familyId: 'fam-mari' })], familles, AUJ)
    .find((l) => l.id === 'mari')!.siens.map((s) => s.nom));

/* ── Les têtes portées (Ma Couronne, la fiche) ────────────────────────── */
dit('T1 le mari qui gère tout porte sa femme, adulte sans date', ['femme'], tetesPortees(mari, tous, familles, AUJ).map((x) => x.id));
dit('T2 la mère qui ne se coiffe pas porte ses deux enfants, pas l archivé', ['fille', 'fils'], tetesPortees(mere, tous, familles, AUJ).map((x) => x.id));
dit('T3 la cliente qui se coiffe ET règle ne porte que le mineur : sa grande fille garde ses données', ['petit'], tetesPortees(cliente, tous, familles, AUJ).map((x) => x.id));
dit('T4 la femme ne porte personne (elle n est pas payeuse) ; la payeuse seule non plus', [[], []], [tetesPortees(femme, tous, familles, AUJ), tetesPortees(seule, tous, familles, AUJ)]);
dit('T5 une grande fille devenue majeure sort d elle-même du parent qui se coiffe, mais reste au payeur qui gère tout',
  [['petit'], ['grande', 'petit']],
  [tetesPortees(cliente, tous, familles, AUJ).map((x) => x.id),
    tetesPortees({ ...cliente, payeuseSeulement: true }, tous, familles, AUJ).map((x) => x.id)]);

console.log(ko ? `\n${ko} échec(s) sur ${n}.` : `\nTout passe (${n} contrôles).`);
