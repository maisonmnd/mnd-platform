/* LE COMPTE MA COURONNE DÉMÉNAGE VERS LE PARENT, ÉPROUVÉ.
   `node scripts/verifie-le-compte-du-parent.mjs`

   « Le compte Ma Couronne doit dire bonjour à la maman, pas à l'enfant »
   (Yéman, 8 décembre 2026). Le compte passe de la fiche de l'enfant à celle du
   parent payeur ; l'adresse suit si besoin ; trois refus en clair ; la fiche du
   Trône porte le geste, à la direction seule. Sortie ASCII. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { demenageLeCompte, demenagementsProposes, refusDuDemenagement } from '../src/shared/compte-ma-couronne-pur';
import { estCouronnee, estDeLaMaison, estDePassage, estVisiteur, horsDesTetes, nombreDeTetesDuFoyer, raisonDeLaSortie, remiseFamillePct, seCoiffe } from '../src/shared/clients';
import { compagnesAPoser, tetesDuFoyer } from '../src/shared/foyer-pur';
import { baseDesAudiences } from '../src/shared/audiences-pur';

let ko = 0;
const ascii = (v: unknown): string =>
  (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom} -> ${ascii(obtenu)}`);
  if (!ok) console.log(`       attendu ${ascii(attendu)}`);
};

/* Des fiches inventées : la maman M., ses filles A1 et A2, une voisine V. */
const maman = { id: 'm', name: 'Maman Test', email: '' };
const fille1 = { id: 'a1', name: 'Fille Une', authUserId: 'compte-1', email: 'maman@exemple.test' };
const fille2 = { id: 'a2', name: 'Fille Deux' };
const voisine = { id: 'v', name: 'Voisine', authUserId: 'compte-2', email: 'voisine@exemple.test' };
const FICHES = [maman, fille1, fille2, voisine];

/* ── A. Les refus ──────────────────────────────────────────────── */
dit('A1 une fiche manque', 'Une des deux fiches manque.', refusDuDemenagement(fille1, undefined));
dit('A2 la meme fiche', 'C’est la même fiche.', refusDuDemenagement(fille1, fille1));
dit('A3 le depart n a pas de compte', 'Cette fiche ne porte aucun compte Ma Couronne.', refusDuDemenagement(fille2, maman));
dit('A4 l arrivee porte deja un compte', true, (refusDuDemenagement(fille1, voisine) ?? '').includes('porte déjà son propre compte'));
dit('A5 de la fille a la maman : permis', null, refusDuDemenagement(fille1, maman));

/* ── B. Le demenagement ────────────────────────────────────────── */
const apres = demenageLeCompte(FICHES, 'a1', 'm');
dit('B1 la maman porte le compte', 'compte-1', apres.find((c) => c.id === 'm')?.authUserId);
dit('B2 ... et l adresse, qu elle n avait pas', 'maman@exemple.test', apres.find((c) => c.id === 'm')?.email);
dit('B3 la fille ne porte plus de compte', false, 'authUserId' in (apres.find((c) => c.id === 'a1') as object));
dit('B4 la fille garde son adresse (rien d autre ne bouge)', 'maman@exemple.test', apres.find((c) => c.id === 'a1')?.email);
dit('B5 les autres fiches sont intactes', [fille2, voisine], [apres.find((c) => c.id === 'a2'), apres.find((c) => c.id === 'v')]);
dit('B6 la liste d origine n est pas touchee', 'compte-1', FICHES.find((c) => c.id === 'a1')?.authUserId);
const mamanAvecAdresse = { ...maman, email: 'perso@exemple.test' };
dit('B7 une arrivee qui a deja une adresse la garde', 'perso@exemple.test',
  demenageLeCompte([mamanAvecAdresse, fille1], 'a1', 'm').find((c) => c.id === 'm')?.email);
dit('B8 refuse : la liste revient telle quelle', FICHES, demenageLeCompte(FICHES, 'a1', 'v'));
dit('B9 refuse aussi quand le depart n a pas de compte', FICHES, demenageLeCompte(FICHES, 'a2', 'm'));

/* ── C. Ce que la fiche propose ────────────────────────────────── */
dit('C1 sur la fiche de la fille qui porte le compte : vers la maman', [{ de: 'a1', vers: 'm', refus: null }],
  demenagementsProposes(fille1, maman, [maman, fille2]).map((d) => ({ de: d.de.id, vers: d.vers.id, refus: d.refus })));
dit('C2 sur la fiche de la fille sans compte : rien', [], demenagementsProposes(fille2, maman, [maman, fille1]));
dit('C3 sur la fiche de la maman sans compte : depuis la fille qui en porte un', [{ de: 'a1', vers: 'm' }],
  demenagementsProposes(maman, maman, [fille1, fille2]).map((d) => ({ de: d.de.id, vers: d.vers.id })));
dit('C4 sur la fiche de la maman qui a deja son compte : rien', [], demenagementsProposes({ ...maman, authUserId: 'x' }, { ...maman, authUserId: 'x' }, [fille1]));
dit('C5 sans payeuse : rien', [], demenagementsProposes(fille1, undefined, [maman]));
dit('C6 la fille vers une payeuse qui a deja un compte : propose, mais refuse en clair', true,
  (demenagementsProposes(fille1, voisine, [])[0]?.refus ?? '').length > 0);

/* ── D. Le branchement ─────────────────────────────────────────── */
const racine = process.env.MND_RACINE ?? process.cwd();
const lis = (rel: string): string => readFileSync(path.join(racine, rel), 'utf8');
const fiche = lis('src/apps/trone/routes/clients/Customers.tsx');
const manque = [
  "import { demenageLeCompte, demenagementsProposes } from '../../../../shared/compte-ma-couronne-pur';",
  'demenagementsProposes(',
  "clientsStore.set((prev) => demenageLeCompte(prev, d.de.id, d.vers.id));",
  '{!d.refus && estDirection && (',
  "quoi: 'Le compte Ma Couronne change de fiche',",
].filter((m) => !fiche.includes(m));
dit('D1 la fiche du Trone porte le geste, a la direction, avec sa demande', [], manque);
dit('D2 aucun tiret cadratin dans la regle pure', false, lis('src/shared/compte-ma-couronne-pur.ts').includes('—'));

/* ── E. La payeuse qui ne se coiffe pas (8 décembre 2026) ─────────────
   « La maman ne se coiffe pas au salon, juste la maman payeuse. » Elle
   règle et porte le compte ; elle n'est pas une tête du foyer. */
const foyer = { id: 'f', payerClientId: 'm', toujoursEnsemble: true };
const mamanPayeuse = { id: 'm', name: 'Maman Test', familyId: 'f', payeuseSeulement: true };
const f1 = { id: 'a1', name: 'Fille Une', familyId: 'f', birthday: '2016-06-20' };
const f2 = { id: 'a2', name: 'Fille Deux', familyId: 'f', birthday: '2020-11-06' };
const FOYER = [mamanPayeuse, f1, f2];
dit('E1 elle ne se coiffe pas', false, seCoiffe(mamanPayeuse));
dit('E2 deux tetes au foyer, pas trois', 2, nombreDeTetesDuFoyer(foyer, FOYER));
dit('E3 ... donc -10 %, pas -15 %', 10, remiseFamillePct(foyer as never, FOYER, '2026-12-08'));
dit('E4 remise au fauteuil, elle compte : trois tetes, -15 %', 15,
  remiseFamillePct(foyer as never, [{ ...mamanPayeuse, payeuseSeulement: undefined }, f1, f2], '2026-12-08'));
dit('E5 payeuse designee sans etre rattachee : pas comptee non plus', 2,
  nombreDeTetesDuFoyer(foyer, [{ ...mamanPayeuse, familyId: undefined }, f1, f2]));
dit('E6 un taux pose fait toujours foi', 18, remiseFamillePct({ ...foyer, remisePct: 18 } as never, FOYER, '2026-12-08'));
dit('E7 les tetes du foyer au comptoir : les deux filles, sans la maman', ['a1', 'a2'],
  tetesDuFoyer(f1, FOYER).map((c) => c.id));
const ensemble = compagnesAPoser({
  clientId: 'a1', fiches: FOYER, famille: foyer, rdvs: [], branchId: 'b', date: '2026-12-10', time: '10:00',
  serviceIds: ['sv-kids-kloklo'], verdictDe: () => 'oui' as const,
});
dit('E8 « elles viennent toujours ensemble » ne pose que la soeur, jamais la maman', ['a2'],
  ensemble.aPoser.map((p) => p.clientId));

/* « Ne pas la compter comme cliente dans nos effectifs » : hors des têtes,
   comme une passante, sans être dite « de passage ». */
const venues = new Set(['a1']);
dit('E9 hors des tetes, pas de passage', [true, false], [horsDesTetes(mamanPayeuse), estDePassage(mamanPayeuse)]);
dit('E10 ni couronnee, ni visiteuse, ni de la Maison, meme rattachee', [false, false, false],
  [estCouronnee(mamanPayeuse, venues), estVisiteur(mamanPayeuse, venues), estDeLaMaison(mamanPayeuse, venues)]);
dit('E11 sa fille rattachee reste de la Maison', true, estDeLaMaison(f2, venues));
dit('E12 jamais une sortie (ni dormante)', null,
  raisonDeLaSortie(mamanPayeuse as never, { aujourdhui: '2026-12-08', derniereVenue: '2025-01-01' }));
dit('E13 hors des audiences', ['a1', 'a2'],
  baseDesAudiences([{ ...mamanPayeuse, branchId: 'b' }, { ...f1, branchId: 'b' }, { ...f2, branchId: 'b' }] as never[], 'b', horsDesTetes as never).map((c: { id: string }) => c.id));

/* ── F. Le branchement de la payeuse ───────────────────────────────── */
const manqueF = [
  { ou: 'src/apps/trone/routes/clients/Customers.tsx', quoi: "patch({ payeuseSeulement: client.payeuseSeulement ? undefined : true })" },
  { ou: 'src/apps/trone/routes/clients/Customers.tsx', quoi: 'Elle règle pour les siens, elle ne se coiffe pas à la Maison' },
  { ou: 'src/apps/trone/routes/clients/Customers.tsx', quoi: "'Règle pour tous · ne se coiffe pas'" },
  { ou: 'src/apps/trone/routes/finances/Comptes.tsx', quoi: '.filter(coiffees)' },
  { ou: 'src/apps/trone/routes/finances/Comptes.tsx', quoi: "payeuse?.payeuseSeulement ? ' · ne se coiffe pas à la Maison'" },
  { ou: 'supabase/migrations/0286_la_payeuse_qui_ne_se_coiffe_pas.sql', quoi: "coalesce((c.data->>'payeuseSeulement')::boolean, false) = false" },
  { ou: 'supabase/migrations/0286_la_payeuse_qui_ne_se_coiffe_pas.sql', quoi: 'grant execute on function public.nombre_de_tetes_de_mon_foyer() to authenticated;' },
].filter((m) => !lis(m.ou).includes(m.quoi)).map((m) => `${m.ou} : ${m.quoi}`);
dit('F1 la fiche, les comptes et le serveur portent la payeuse qui ne se coiffe pas', [], manqueF);

console.log(ko === 0 ? '\nTout passe.' : `\n${ko} ECHEC(S).`);
process.exit(ko === 0 ? 0 : 1);
