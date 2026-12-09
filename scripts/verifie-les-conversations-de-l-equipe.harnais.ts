/* L'ÉQUIPE À PART DES CLIENTES DANS LES CONVERSATIONS, ÉPROUVÉE · 9 décembre 2026.
   `node scripts/verifie-les-conversations-de-l-equipe.mjs` (et `--prouve`).

   « Dans Conversations, les communications avec l'équipe doivent être
   séparées de celles avec les clientes. Faire une distinction claire pour
   recevoir les notifications. » (Yéman.) La règle : les clientes à tout le
   monde, l'équipe et les prestataires à la direction seule, dans leur propre
   puce ; jamais une boîte de l'équipe dans la liste des clientes ; ses reçus
   comptés à part, rien d'avant le 9 décembre 2026 ; la sonnette et l'alerte
   du téléphone disent « Équipe · Awa vous écrit » ; la copie du webhook dit
   mot pour mot ce que dit le dépôt.

   Chaque attente est écrite à la main, d'après la règle, jamais tirée du
   code éprouvé. Têtes et numéros INVENTÉS. Sortie ASCII : la console de
   Windows. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  DEBUT_DES_RECUS_DE_L_EQUIPE, TITRE_DES_PRESTATAIRES, TITRE_DE_L_EQUIPE, estDeLEquipe, etiquetteDuTiroir, filsVus, motDeLaPastilleDeLEquipe,
  motDeLaSonnette, partageLesBoites, rangeLEquipe, recusDeLEquipe, sousTitreDuTiroir, titreDesRecusDeLEquipe,
} from '../src/shared/conversations-de-l-equipe-pur';
import { alerteDuTelephone } from '../src/shared/conversations';
import type { Boite } from '../src/shared/boite-unique-pur';

let ko = 0; let n = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const a = JSON.stringify(attendu); const o = JSON.stringify(obtenu);
  if (a === o) console.log(`OK    ${nom}`);
  else { ko++; console.log(`ECHEC ${nom}\n       obtenu  ${o}\n       attendu ${a}`); }
};
const racine = process.cwd();
const lis = (f: string): string => readFileSync(path.join(racine, f), 'utf8').replace(/\r\n/g, '\n');

/* Cotonou est a UTC+1 : 9 h a Cotonou, c'est 8 h UTC. */
const aCotonou = (jour: string, heure: string): string => new Date(Date.parse(`${jour}T${heure}:00+01:00`)).toISOString();
const JOUR = '2026-12-09';
const bulle = (auteur: string, quand: string, i = 0) => ({ id: `${auteur}-${quand}-${i}`, quand, source: 'whatsapp', auteur, texte: 'x', gris: false, de: { table: 'messages_wa', id: `m-${quand}-${i}` } });
const boite = (cle: string, tiroir: string, bulles: ReturnType<typeof bulle>[] = [], o: Partial<Boite> = {}): Boite => ({
  cle, nom: cle.toUpperCase(), numero: `22901${cle.replace(/\D/g, '').padStart(6, '0')}`, tiroir, bulles, derniere: bulles[bulles.length - 1], ...o,
} as unknown as Boite);
const cles = (l: readonly { cle: string }[]) => l.map((x) => x.cle);

/* ── 1. Quels fils l'ecran montre ─────────────────────────────────────── */
const fils = [
  { tiroir: 'clientes' as const, numero: '22901000001', prive: false },
  { tiroir: 'equipe' as const, numero: '22901000002', prive: false },
  { tiroir: 'prestataires' as const, numero: '22901000003', prive: false },
  { tiroir: 'clientes' as const, numero: '22901000004', prive: true },
];
dit('le personnel voit les clientes seules, et pas un fil prive', ['22901000001'], filsVus(fils, { direction: false }).map((f) => f.numero));
dit('la direction voit aussi l equipe et les prestataires, pas le fil prive', ['22901000001', '22901000002', '22901000003'], filsVus(fils, { direction: true }).map((f) => f.numero));
dit('un lien qui designe le fil prive le montre', ['22901000001', '22901000004'], filsVus(fils, { direction: false, nDemande: '22901000004' }).map((f) => f.numero));
dit('le personnel ne voit pas un fil d equipe, meme designe par un lien', ['22901000001'], filsVus(fils, { direction: false, nDemande: '22901000002' }).map((f) => f.numero));

/* ── 2. Le partage : jamais melees ─────────────────────────────────────── */
const toutes = [boite('c1', 'clientes'), boite('e1', 'equipe'), boite('c2', 'clientes'), boite('p1', 'prestataires')];
dit('les clientes d un cote, l equipe et les prestataires de l autre, dans l ordre recu', [['c1', 'c2'], ['e1', 'p1']],
  (({ clientes, equipe }) => [cles(clientes), cles(equipe)])(partageLesBoites(toutes)));
dit('une cliente n est pas de l equipe ; l equipe et un prestataire le sont', [false, true, true], [estDeLEquipe(toutes[0]), estDeLEquipe(toutes[1]), estDeLEquipe(toutes[3])]);
dit('rien : deux listes vides', [[], []], (({ clientes, equipe }) => [clientes, equipe])(partageLesBoites([])));

/* ── 3. Ses recus : la meme regle, rien d avant ce jour ────────────────── */
dit('le seuil est minuit a Cotonou, le 9 decembre 2026', '2026-12-08T23:00:00.000Z', new Date(Date.parse(DEBUT_DES_RECUS_DE_L_EQUIPE)).toISOString());
const h0924 = aCotonou(JOUR, '09:24');
const h1030 = aCotonou(JOUR, '10:30');
dit('son message de ce matin, personne ne l a ouvert : recu ; celui d hier soir ne remonte pas', ['e1'], cles(recusDeLEquipe([
  boite('e1', 'equipe', [bulle('elle', h0924)]),
  boite('e2', 'equipe', [bulle('elle', aCotonou('2026-12-08', '23:50'))]),
], {})));
dit('la direction a repondu apres : plus recu ; lu a cet instant : plus recu', [], cles(recusDeLEquipe([
  boite('e1', 'equipe', [bulle('elle', h0924), bulle('equipe', h1030)]),
  boite('e2', 'equipe', [bulle('elle', h0924)]),
], { e2: h0924 })));
dit('la plus recente en tete', ['e2', 'e1'], cles(recusDeLEquipe([boite('e1', 'equipe', [bulle('elle', h0924)]), boite('e2', 'equipe', [bulle('elle', h1030)])], {})));

/* ── 4. Sa liste : recus, equipe, prestataires ─────────────────────────── */
const liste = [
  boite('e1', 'equipe', [bulle('elle', aCotonou(JOUR, '08:00'))]),
  boite('p1', 'prestataires', [bulle('elle', aCotonou(JOUR, '09:00'))]),
  boite('e2', 'equipe', [bulle('elle', h1030)]),
  boite('e3', 'equipe', [bulle('elle', h0924)]),
  boite('p2', 'prestataires', [bulle('elle', aCotonou(JOUR, '07:00'))]),
];
dit('les recus en tete, puis l equipe du plus recent au plus ancien, puis les prestataires ; une recue ne parait qu une fois',
  [['e2'], ['e3', 'e1'], ['p1', 'p2']],
  (({ recues, equipe, prestataires }) => [cles(recues), cles(equipe), cles(prestataires)])(rangeLEquipe(liste, [{ cle: 'e2' }])));
dit('un recu dont la boite a disparu ne cree rien', [[], ['e2', 'e3', 'e1']], (({ recues, equipe }) => [cles(recues), cles(equipe)])(rangeLEquipe(liste, [{ cle: 'fantome' }])));

/* ── 5. Les mots ───────────────────────────────────────────────────────── */
dit('l etiquette : Equipe, Prestataire, rien pour une cliente', ['Équipe', 'Prestataire', ''], [etiquetteDuTiroir('equipe'), etiquetteDuTiroir('prestataires'), etiquetteDuTiroir('clientes')]);
dit('le sous-titre dit la reserve ; rien pour une cliente', ['équipe · direction seule', 'prestataire · direction seule', ''], [sousTitreDuTiroir('equipe'), sousTitreDuTiroir('prestataires'), sousTitreDuTiroir('clientes')]);
dit('les titres des rangees', ['Équipe', 'Prestataires et fournisseurs', 'Reçus de l’équipe · 2'], [TITRE_DE_L_EQUIPE, TITRE_DES_PRESTATAIRES, titreDesRecusDeLEquipe(2)]);
dit('le mot de la pastille, au singulier, au pluriel, rien a zero', ['1 message de l’équipe à lire', '3 messages de l’équipe à lire', ''], [motDeLaPastilleDeLEquipe(1), motDeLaPastilleDeLEquipe(3), motDeLaPastilleDeLEquipe(0)]);
dit('la sonnette : une cliente, une personne de l equipe, un prestataire', ['Awa vous écrit.', 'Équipe · Awa vous écrit.', 'Prestataire · Kofi vous écrit.'], [
  motDeLaSonnette({ nom: 'Awa', tiroir: 'clientes', nombre: 1 }), motDeLaSonnette({ nom: 'Awa', tiroir: 'equipe', nombre: 1 }), motDeLaSonnette({ nom: 'Kofi', tiroir: 'prestataires', nombre: 1 }),
]);
dit('la sonnette, une rafale : on compte, et l on dit ce qui vient de l equipe', ['3 messages viennent d’arriver, dont 1 de l’équipe.', '2 messages viennent d’arriver.'], [
  motDeLaSonnette({ nom: 'Awa', tiroir: 'clientes', nombre: 3, deLEquipe: 1 }), motDeLaSonnette({ nom: 'Awa', tiroir: 'clientes', nombre: 2, deLEquipe: 0 }),
]);

/* ── 6. L alerte du telephone (shared/conversations) ───────────────────── */
const AWA = { numero: '22901000002', tiroir: 'equipe', nom: 'Awa Dossou' };
const KOFI = { numero: '22901000003', tiroir: 'prestataires', nom: 'Kofi Mensah' };
const CLIENTE = { numero: '22901000001', tiroir: 'clientes', nom: 'Audrey Ebhenga' };
dit('une personne de l equipe : « Equipe · Awa vous écrit », le corps dit la reserve, le clic ouvre les Conversations de Perle sur son fil, ouverte de la main',
  ['Équipe · Awa vous écrit', true, '/trone/#/gerard?vue=conversations&n=22901000002&ouvre=1'],
  (({ titre, corps, url }) => [titre, corps.includes('réservé à la direction'), url])(alerteDuTelephone([AWA], true)!));
dit('un prestataire : « Prestataire · Kofi vous écrit »', 'Prestataire · Kofi vous écrit', alerteDuTelephone([KOFI], true)?.titre);
dit('jamais le nom de famille ni le texte', false, JSON.stringify(alerteDuTelephone([AWA], true)).includes('Dossou'));
dit('le personnel n en est pas prevenu', null, alerteDuTelephone([AWA], false));
dit('une cliente ouvre aussi les Conversations de Perle', '/trone/#/gerard?vue=conversations&n=22901000001&ouvre=1', alerteDuTelephone([CLIENTE], true)?.url);
dit('plusieurs personnes : « Dont 1 de l’équipe » pour la direction ; deux clientes, rien de tel', [true, false], [
  (alerteDuTelephone([CLIENTE, AWA], true)?.corps ?? '').startsWith('Dont 1 de l’équipe. '), (alerteDuTelephone([CLIENTE, { ...CLIENTE, numero: '22901000009' }], true)?.corps ?? '').includes('Dont'),
]);

/* ── 7. La copie du webhook dit mot pour mot ce que dit le depot ───────── */
const corpsDeLAlerte = (texte: string): string => {
  const debut = texte.indexOf('  const visibles = pourLaDirection ? arrivees');
  const fin = texte.indexOf('\n}\n', debut);
  return debut >= 0 && fin > debut ? texte.slice(debut, fin).replace(/ArriveeWa\b/g, 'Arrivee').replace(/AlerteTelephone\b/g, 'Alerte') : `introuvable:${debut}:${fin}`;
};
const depot = corpsDeLAlerte(lis('src/shared/conversations.ts'));
const webhook = corpsDeLAlerte(lis('supabase/functions/whatsapp-webhook/index.ts'));
dit('le corps de l alerte est trouve dans les deux fichiers', [true, true], [depot.startsWith('  const visibles'), webhook.startsWith('  const visibles')]);
dit('la copie du webhook est identique au depot (types mis a part)', true, depot === webhook);
dit('le webhook lit le nom d une personne de l equipe dans team pour l alerte', true, lis('supabase/functions/whatsapp-webhook/index.ts').includes('nomsDeLEquipe.get(e.numero) ?? teteDuNumero(e.numero)?.nom'));

/* ── 8. Le branchement ─────────────────────────────────────────────────── */
const ECRAN = lis('src/apps/trone/routes/clients/LesConversations.tsx');
const SHELL = lis('src/apps/trone/shell/Shell.tsx');
const CROCHET = lis('src/apps/trone/shell/useRecus.ts');
const CSS = lis('src/apps/trone/routes/clients/les-conversations.css');
const SHELL_CSS = lis('src/apps/trone/shell/shell.css');
dit('l ecran filtre ses fils par la regle, et partage ses boites par la regle', [true, true, true], [
  ECRAN.includes('filsVus(tous, { direction: estDirection, nDemande })'),
  ECRAN.includes('partageLesBoites(rangees.actives)'),
  ECRAN.includes('const boites = partage.clientes;'),
]);
dit('la puce Equipe existe, et la direction seule la voit', [true, true], [
  ECRAN.includes("{ k: 'equipe', dit: TITRE_DE_L_EQUIPE }"),
  ECRAN.includes("ONGLETS.filter((o) => o.k !== 'equipe' || estDirection).map"),
]);
dit('ses recus comptent a part, sa liste est rangee par la regle, la sonnette dit d ou l on ecrit', [true, true, true], [
  ECRAN.includes('recusDeLEquipe(boitesEquipe, lues)'),
  ECRAN.includes('rangeLEquipe(boitesEquipe, recusEquipe)'),
  ECRAN.includes('motDeLaSonnette({'),
]);
dit('un lien vers une boite de l equipe l ouvre dans sa puce ; la ligne porte son etiquette et son avatar indigo', [true, true, true], [
  ECRAN.includes("if (b && estReserve(b.tiroir)) { if (onglet !== 'equipe') { setFiltre('tout'); setOnglet('equipe'); } return; }"),
  ECRAN.includes("estReserve(b.tiroir) ? ' est-equipe'"),
  CSS.includes('.trc-bx__tag--equipe'),
]);
dit('la barre compte l equipe a part, dans sa propre pastille, et l onglet du navigateur additionne', [true, true, true, true], [
  SHELL.includes('useRecusDeLEquipe()'),
  SHELL.includes("{it.path === '/gerard' && nbRecusEquipe > 0 && ("),
  SHELL.includes('titreDeLOnglet(titreDuTrone, nbRecus + nbRecusEquipe)'),
  SHELL_CSS.includes('.tr-nav__pastille--equipe'),
]);
dit('le crochet de la barre assemble les tiroirs reserves, et eux seuls', [true, true, true], [
  CROCHET.includes('export function useRecusDeLEquipe'),
  CROCHET.includes('.filter((f) => estReserve(f.tiroir) && !f.prive)'),
  CROCHET.includes("tiroirs: ['equipe', 'prestataires']"),
]);

console.log(`\n${n - ko}/${n} ${ko === 0 ? 'OK' : `; ${ko} ECHEC(S)`}`);
process.exitCode = ko === 0 ? 0 : 1;
