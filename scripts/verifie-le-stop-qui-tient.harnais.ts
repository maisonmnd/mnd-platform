/* UN STOP QUI TIENT SA PROMESSE, ÉPROUVÉ : `node scripts/verifie-le-stop-qui-tient.mjs`
   (et `--prouve` pour planter les pannes une à une).

   1er décembre 2026, audit du Trône A9. Après « STOP », la cliente lit : « la
   Maison ne vous enverra plus ses nouvelles. Les rappels de vos rendez-vous
   continuent. » Quatre envois ne lisaient pas le STOP (la fête de couronne,
   le merci à la marraine, la demande d'étoiles, la proposition du prochain
   rituel), et le rappel de la veille envoyé par rappels-j1, le facteur muet,
   n'avait pas la garde des doubles : c'est le double du 2 novembre 2026.

   Trois étages : I la règle pure (src/shared/peut-on-lui-ecrire-pur) et ce
   qu'elle doit au classement de la Maison ; II les copies et les branchements
   (chaque fonction pose la question avant d'écrire) ; III les VRAIES fonctions
   envois-partent, rappels-j1, confirmation-rdv, avis-google et
   fete-de-couronne, contre une base, un Meta, un Deno et une horloge simulés :
   on compte ce qui part chez Meta, numéro par numéro. Les fiches, les prénoms
   et les numéros sont inventés pour le banc. Sortie ASCII : la console de
   Windows. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  MARQUE_DE_L_INCERTAIN, MARQUE_DU_SILENCE, NATURE_DES_ENVOIS, NOUVELLES_AU_PLUS_PAR_MOIS, aDitStop, cleDuNumeroAEcrire, cleDuRappelDeLaVeille,
  cleDuRappelReprenable, idDuRappelAuFil, ligneEcarteeParLeSilence, natureDuMessage, numerosEnStopDe, peutOnLuiEcrire,
} from '../src/shared/peut-on-lui-ecrire-pur';
import { GENRES_PREVUS } from '../src/shared/ce-qui-va-partir-pur';
import { TYPE_DIT, motifEnClair } from '../src/shared/envois';
import { REGISTRE_DES_MODELES, cleDuNumeroWa } from '../src/shared/porte-des-modeles-pur';
import { PLAFOND_DES_NOUVELLES_PAR_MOIS } from '../src/shared/accord-whatsapp-pur';
import { ACCUSE_DU_STOP } from '../src/shared/assistant-reponses-pur';
import { ecartsDesCopies } from './terminer-copie-serveur.mjs';
/* Les sources lues PAR LE PAQUET (le greffon du banc les sert en texte) : une
   panne plantée dans un fichier se voit aussi dans les branchements. */
import texteEP from '../supabase/functions/envois-partent/index.ts?texte';
import texteRJ from '../supabase/functions/rappels-j1/index.ts?texte';
import texteCR from '../supabase/functions/confirmation-rdv/index.ts?texte';
import texteAG from '../supabase/functions/avis-google/index.ts?texte';
import texteFC from '../supabase/functions/fete-de-couronne/index.ts?texte';
import texteWE from '../supabase/functions/whatsapp-envoi/index.ts?texte';

let ko = 0;
let n = 0;
const ascii = (v: unknown): string =>
  (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${ascii(obtenu)} (attendu ${ascii(attendu)})`}`);
};
const racine = process.cwd();
const lisSurDisque = (rel: string): string => readFileSync(`${racine}/${rel}`, 'utf8');
const TEXTES: Record<string, string> = {
  'supabase/functions/envois-partent/index.ts': texteEP, 'supabase/functions/rappels-j1/index.ts': texteRJ,
  'supabase/functions/confirmation-rdv/index.ts': texteCR, 'supabase/functions/avis-google/index.ts': texteAG,
  'supabase/functions/fete-de-couronne/index.ts': texteFC, 'supabase/functions/whatsapp-envoi/index.ts': texteWE,
};
const lis = (rel: string): string => (TEXTES[rel] ?? lisSurDisque(rel)).replace(/\r\n/g, '\n');

/* ══ I. LA RÈGLE PURE ══════════════════════════════════════════════════ */
const STOP = { oui: false, le: '2026-11-30', par: 'stop' };
const LEVE = { oui: true, le: '2026-12-01', par: 'comptoir' };
const OUI = { oui: true, le: '2026-11-02', par: 'whatsapp' };
const NON = { oui: false, le: '2026-11-02', par: 'whatsapp' };
const SERVICES = ['rappel-j1', 'confirmation', 'relance-facture', 'rappel-echeance', 'prix-revu', 'papier-de-la-piece', 'accuse', 'visio', 'point-avant'];
const LES_QUATRE = ['fete-de-couronne', 'merci-marraine', 'avis-google', 'proposition'];
const AUTRES_SOLLICITATIONS = ['reprise-j3', 'point-apres', 'fin-de-paquet', 'parrainage', 'apres-seance'];
{
  const enStop = { nouvelles: STOP, phone: '+229 01 97 00 00 42' };
  dit('I1 un service part apres un STOP : rappel, confirmation, relance de facture, echeance, papier, accuse, visio, garder de Perle',
    [...SERVICES.map(() => true), true],
    [...SERVICES.map((t) => peutOnLuiEcrire({ type: t, fiche: enStop }).oui), peutOnLuiEcrire({ type: 'gerard', genre: 'garder', fiche: enStop }).oui]);
  dit('I2 les quatre fuites de l audit se taisent devant un STOP (fete, merci, etoiles, proposition)',
    LES_QUATRE.map(() => 'stop'), LES_QUATRE.map((t) => { const v = peutOnLuiEcrire({ type: t, fiche: enStop }); return v.oui ? 'part' : v.raison; }));
  dit('I3 ... et toute autre sollicitation : relance du prochain rituel, point d apres seance, fin de paquet, carte de marraine, prochaine seance, Perle hors garder',
    [...AUTRES_SOLLICITATIONS.map(() => false), false, false],
    [...AUTRES_SOLLICITATIONS.map((t) => peutOnLuiEcrire({ type: t, fiche: enStop }).oui),
      peutOnLuiEcrire({ type: 'gerard', genre: 'anniversaire', fiche: enStop }).oui, peutOnLuiEcrire({ type: 'gerard', genre: 'envie', fiche: enStop }).oui]);
  dit('I4 le STOP de qui recoit pour elle (le parent qui paie) tait la fete de l enfant', 'stop',
    ((v) => (v.oui ? 'part' : v.raison))(peutOnLuiEcrire({ type: 'fete-de-couronne', fiche: {}, destinataire: enStop })));
  const numeros = numerosEnStopDe([{ nouvelles: STOP, phone: '+229 01 97 00 00 42', phone2: '0166000007' }, { nouvelles: LEVE, phone: '0196000003' }, { phone: '0195000004' }]);
  dit('I5 les numeros en STOP : les deux numeros de la fiche, ni un STOP leve ni une fiche muette', ['22966000007', '22997000042'], [...numeros].sort());
  dit('I6 le STOP du numero tait une autre fiche a ce numero (un enfant au numero du parent), sous toutes ses ecritures',
    ['stop', 'stop', 'stop', true],
    ['2290197000042', '+229 97 00 00 42', '97000042'].map((num) => ((v) => (v.oui ? 'part' : v.raison))(peutOnLuiEcrire({ type: 'avis-google', fiche: {}, numero: num, numerosEnStop: numeros })))
      .concat([peutOnLuiEcrire({ type: 'avis-google', fiche: {}, numero: '0195000004', numerosEnStop: numeros }).oui]));
  dit('I7 un STOP leve au comptoir laisse repartir ; un « Non merci » n est pas un STOP', [true, true, false, false],
    [peutOnLuiEcrire({ type: 'avis-google', fiche: { nouvelles: LEVE } }).oui, peutOnLuiEcrire({ type: 'avis-google', fiche: { nouvelles: NON } }).oui, aDitStop({ nouvelles: LEVE }), aDitStop({ nouvelles: NON })]);
  dit('I8 une fiche archivee, une fiche disparue : une sollicitation se tait, un service non', ['archivee', 'sans-fiche', true, true],
    [((v) => (v.oui ? 'part' : v.raison))(peutOnLuiEcrire({ type: 'avis-google', fiche: { archived: true } })),
      ((v) => (v.oui ? 'part' : v.raison))(peutOnLuiEcrire({ type: 'merci-marraine', fiche: null })),
      peutOnLuiEcrire({ type: 'rappel-j1', fiche: { archived: true } }).oui, peutOnLuiEcrire({ type: 'rappel-j1', fiche: null }).oui]);
  dit('I9 une sollicitation ne demande pas l accord des nouvelles (la carte est un voeu, Perle juge le sien)', [true, true],
    [peutOnLuiEcrire({ type: 'avis-google', fiche: {} }).oui, peutOnLuiEcrire({ type: 'fete-de-couronne', fiche: { nouvelles: NON } }).oui]);
  const vc = (o: Parameters<typeof peutOnLuiEcrire>[0]) => ((v) => (v.oui ? 'part' : v.raison))(peutOnLuiEcrire(o));
  dit('I10 une campagne : l accord sur WhatsApp (pas pour une notification), et la promesse des deux par mois',
    ['sans-accord', 'sans-accord', 'part', 'part', 'part', 'plafond', 'stop'],
    [vc({ type: 'campagne', canal: 'whatsapp', fiche: {} }), vc({ type: 'campagne', canal: 'whatsapp', fiche: { nouvelles: NON } }),
      vc({ type: 'campagne', canal: 'whatsapp', fiche: { nouvelles: OUI } }), vc({ type: 'campagne', canal: 'push', fiche: {} }),
      vc({ type: 'campagne', canal: 'whatsapp', fiche: { nouvelles: OUI }, nouvellesCeMois: 1 }),
      vc({ type: 'campagne', canal: 'whatsapp', fiche: { nouvelles: OUI }, nouvellesCeMois: 2 }), vc({ type: 'campagne', canal: 'push', fiche: { nouvelles: STOP } })]);
  dit('I11 la promesse est celle de l accord (deux par mois)', PLAFOND_DES_NOUVELLES_PAR_MOIS, NOUVELLES_AU_PLUS_PAR_MOIS);
  dit('I12 un message de l equipe n est jamais juge ici ; un genre inconnu passe comme un service', [true, true, true, 'service'],
    [peutOnLuiEcrire({ type: 'programme', fiche: { nouvelles: STOP } }).oui, peutOnLuiEcrire({ type: 'equipe-du-matin', fiche: null }).oui,
      peutOnLuiEcrire({ type: 'un-genre-neuf', fiche: { nouvelles: STOP } }).oui, natureDuMessage('un-genre-neuf')]);
  /* Aucun genre connu du Trône ne passe par oubli. */
  const connus = new Set<string>([...Object.keys(GENRES_PREVUS), ...Object.keys(TYPE_DIT), ...REGISTRE_DES_MODELES.map((e) => e.type)]);
  dit('I13 chaque genre d envoi que le Trone connait (ce qui va partir, le journal, la porte des modeles) a sa nature declaree', [],
    [...connus].filter((t) => !(t in NATURE_DES_ENVOIS)).sort());
  /* La nature suit le classement de la Maison : rdv et argent sont des services, avis et fidelite des sollicitations, autre l equipe ; trois exceptions dites. */
  const EXCEPTIONS: Record<string, string> = { proposition: 'sollicitation', 'reprise-j3': 'sollicitation', campagne: 'nouvelle', 'etoile-de-l-avent': 'nouvelle' };
  const attendue = (sorte: string): string => (sorte === 'rdv' || sorte === 'argent' ? 'service' : sorte === 'autre' ? 'equipe' : 'sollicitation');
  dit('I14 la nature suit les sortes de « Ce qui va partir », sauf la proposition et sa relance (l audit) et la campagne (l accord)', [],
    Object.entries(GENRES_PREVUS).filter(([t, g]) => natureDuMessage(t) !== (EXCEPTIONS[t] ?? attendue(g.sorte))).map(([t]) => t));
  dit('I15 la promesse affichee apres un STOP : les rappels continuent (un service), les nouvelles s arretent', [true, true],
    [/rappels de vos rendez-vous continuent/.test(ACCUSE_DU_STOP), /plus ses nouvelles/.test(ACCUSE_DU_STOP)]);
  const nums = ['+229 01 97 00 00 42', '22997000042', '2290197000042', '0197000042', '97000042', '0022997000042', '22912345', '+33 6 12 34 56 78', '', 'abc'];
  dit('I16 la cle d un numero est celle de la porte des modeles, chiffre pour chiffre', nums.map((x) => cleDuNumeroWa(x)), nums.map((x) => cleDuNumeroAEcrire(x)));
  const tue = ligneEcarteeParLeSilence(peutOnLuiEcrire({ type: 'avis-google', fiche: { nouvelles: STOP } }), '2026-12-01T10:00:00.000Z');
  dit('I17 la ligne tue : « ecarte », par la Maison, la raison dite apres la marque, et le Trone la montre telle quelle',
    ['écarté', 'la Maison', true, true, tue.detail],
    [tue.statut, tue.ecartePar, String(tue.detail).startsWith(`${MARQUE_DU_SILENCE} : `), /STOP/.test(String(tue.detail)), motifEnClair({ statut: 'écarté', detail: String(tue.detail), canal: 'whatsapp' })]);
  dit('I18 ... une ligne ecartee a la main garde son mot d avant', 'retenu puis écarté à la main', motifEnClair({ statut: 'écarté', detail: 'arrêté d’avance par la direction', canal: 'whatsapp' }));
  const envoisTs = lisSurDisque('src/shared/envois.ts');
  dit('I18 bis le journal du Trone porte les deux marques mot pour mot (le silence, l incertain)', [true, true],
    [envoisTs.includes(`const MARQUE_DU_SILENCE = '${MARQUE_DU_SILENCE}';`), envoisTs.includes(`const MARQUE_DE_L_INCERTAIN = '${MARQUE_DE_L_INCERTAIN}';`)]);
  dit('I19 la cle du rappel de la veille : un rendez-vous, son jour ; reprise seulement apres un « non remis »',
    ['rappel-j1:ap-1:2026-12-22', false, false, true],
    [cleDuRappelDeLaVeille('ap-1', '2026-12-22'), cleDuRappelReprenable({ etat: 'en-route' }), cleDuRappelReprenable({ etat: 'lu' }), cleDuRappelReprenable({ etat: 'non-remis' })]);
  const attenduId = `wa-cle-${createHash('sha256').update('rappel-j1:ap-1:2026-12-22').digest('hex').slice(0, 32)}`;
  dit('I20 son identifiant au fil se derive comme la cle d une piece (SHA-256, seize octets)', attenduId, await idDuRappelAuFil('rappel-j1:ap-1:2026-12-22'));
}

/* ══ II. LES COPIES ET LES BRANCHEMENTS ════════════════════════════════ */
const EP = 'supabase/functions/envois-partent/index.ts';
const RJ = 'supabase/functions/rappels-j1/index.ts';
const CR = 'supabase/functions/confirmation-rdv/index.ts';
const AG = 'supabase/functions/avis-google/index.ts';
const FC = 'supabase/functions/fete-de-couronne/index.ts';
const WE = 'supabase/functions/whatsapp-envoi/index.ts';
{
  const ecarts = ecartsDesCopies(racine).filter((e: string) => /peut-on-lui-ecrire/.test(e));
  dit('II1 la copie du bloc est identique dans les six fonctions qui ecrivent seules', [], ecarts);
  const version = (rel: string) => /const VERSION = '([^']+)'/.exec(lis(rel))?.[1] ?? '';
  /* Une version plus récente garde le STOP dans son texte (confirmation-rdv 2026-12-02-a, Suggérer un rendez-vous ;
     le 3 décembre 2026, le plafond de messages de l'audit B11 passe devant le STOP, en 2026-12-01-b et 2026-12-02-b). */
  dit('II2 chaque fonction touchee dit sa nouvelle version (2026-12-01 ou apres, le STOP dit)', [EP, RJ, CR, AG, FC, WE].map(() => true),
    [EP, RJ, CR, AG, FC, WE].map((f) => /^2026-12-01-[a-z] · un STOP qui tient sa promesse/.test(version(f))
      || (/^2026-12-(0[1-9]|[12]\d|3[01])-[a-z] · /.test(version(f)) && /2026-12-01-[a-z] · un STOP qui tient sa promesse/.test(version(f)))));
  const ep = lis(EP);
  const avant = (src: string, a: string, b: string) => src.indexOf(a) >= 0 && src.indexOf(b) > src.indexOf(a);
  dit('II3 le facteur relit le STOP apres l arret d avance et avant la porte d Opale, et ecarte en gardant le colis',
    [true, true, true],
    [avant(ep, 'const dAvance = laPorteDAvance(devant, avance);', 'const natureDeLaLigne = natureDuMessage(l.data.type, l.data.genre);'),
      avant(ep, 'const natureDeLaLigne = natureDuMessage(l.data.type, l.data.genre);', 'if (quellePorte(devant) !== \'aucune\') {'),
      ep.includes('await ecris({ ...ligneEcarteeParLeSilence(silence, new Date().toISOString()), colis: colisDepose });')]);
  dit('II4 le facteur prend la cle du rappel de la veille avant de parler, et la rend si Meta refuse',
    [true, true, true],
    [avant(ep, "const cleDuRappel = l.data.type === 'rappel-j1' ? await reserveLeRappelDeLaVeille(sb, {", 'let r = await envoie(colis.modele, colis.composants);'),
      ep.includes("if (reservee) await sb.from('messages_wa').update({ data: { ...reservee.data, etat: 'non-remis'"),
      ep.includes("if (cleDuRappel && 'refus' in cleDuRappel) { await ecris({ statut: 'périmé', detail: detailDOpale(cleDuRappel.refus) });")]);
  const rj = lis(RJ);
  dit('II5 rappels-j1 : le secours pose la question puis prend la meme cle avant Meta ; la relance et le point d apres posent la question',
    [true, true, true],
    [avant(rj, "const ecrire = peutOnLuiEcrire({ type: 'rappel-j1'", 'const cle = ecrire.oui ? await reserveLeRappelDeLaVeille(sb, {'),
      rj.includes("peutOnLuiEcrire({ type: 'reprise-j3', canal: 'whatsapp', fiche: fiche ?? null, numero: tel, numerosEnStop })"),
      rj.includes('peutOnLuiEcrire({ type: `point-${p.type}`, canal: \'whatsapp\', fiche, numero: tel, numerosEnStop })')]);
  dit('II6 avis-google (la demande et son rappel), confirmation-rdv (la proposition), fete-de-couronne posent la question avant tout envoi',
    [true, true, true, true],
    [lis(AG).includes("peutOnLuiEcrire({ type: 'avis-google', canal: 'whatsapp', fiche: fiche ?? null, numero: tel, numerosEnStop })"),
      avant(lis(AG), 'const silenceR = peutOnLuiEcrire(', "const dAvanceR = laPorteDAvance({ id, type: 'avis-google'"),
      avant(lis(CR), "const silence = peutOnLuiEcrire({ type: 'proposition'", '/* ① PUSH — à celle qui a l\'appli : la proposition'),
      avant(lis(FC), "type: 'fete-de-couronne', canal: 'whatsapp', fiche: enfant", 'const dAvance = laPorteDAvance(aDeposer, avanceDuDepot);')]);
  const we = lis(WE);
  const carte = /const AUTOMATIQUES_DU_TRONE: Readonly<Record<string, string>> = (\{[^}]*\});/.exec(we)?.[1] ?? '';
  dit('II7 whatsapp-envoi juge le merci a la marraine et la fin de paquet envoyes seuls (voix automatiques), avant la cle d unicite, jamais une main',
    [true, true, true, true],
    [/parrainage_merci: 'merci-marraine'/.test(carte) && /fin_de_paquet: 'fin-de-paquet'/.test(carte),
      we.includes("(parQui === 'Le Trône · ambassadrices' || parQui === 'la Maison, automatiquement')"),
      avant(we, 'if (!silence.oui) return refus(`${MARQUE_DU_SILENCE} : ${silence.motif}`, 409);', 'if (cleUnique) {'),
      avant(we, 'La fenêtre de 24 heures est fermée.', 'const typeAutomatique =')]);
  dit('II8 la merci-en-salle et la fin de paquet parlent bien avec ces deux voix au Trone', [true, true],
    [lis('src/shared/merci-en-salle.ts').includes("parQui: 'Le Trône · ambassadrices'") && lis('src/shared/merci-en-salle.ts').includes("MODELE_DU_MERCI = 'parrainage_merci'"),
      lis('src/shared/fin-de-paquet.ts').includes("parQui: 'la Maison, automatiquement'")]);
}

/* ══ III. LES VRAIES FONCTIONS ═════════════════════════════════════════ */
type Ligne = Record<string, any>;
let TABLES: Record<string, Ligne[]> = {};
const table = (t: string): Ligne[] => (TABLES[t] ??= []);
const cleDe = (t: string): string => (t === 'documents' ? 'key' : 'id');
function valeur(l: Ligne, col: string): unknown {
  const m = /^data((?:->[A-Za-z0-9_]+)*)->>([A-Za-z0-9_]+)$/.exec(col);
  if (!m) return l[col];
  let v: any = l.data;
  for (const k of m[1].split('->').filter(Boolean)) v = v?.[k];
  v = v?.[m[2]];
  return v === undefined || v === null ? null : typeof v === 'object' ? JSON.stringify(v) : String(v);
}
function projette(l: Ligne, cols: string): Ligne {
  if (!cols || cols.trim() === '*') return structuredClone(l);
  const r: Ligne = {};
  for (const brut of cols.split(',').map((c) => c.trim()).filter(Boolean)) r[brut] = structuredClone(valeur(l, brut));
  return r;
}
const contient = (v: any, attendu: any): boolean => {
  if (Array.isArray(attendu)) return Array.isArray(v) && attendu.every((x) => v.some((y: unknown) => contient(y, x)));
  if (attendu && typeof attendu === 'object') return !!v && typeof v === 'object' && Object.entries(attendu).every(([k, x]) => contient(v[k], x));
  return v === attendu;
};
class Requete {
  private filtres: ((l: Ligne) => boolean)[] = [];
  private mode: 'select' | 'update' | 'upsert' | 'insert' = 'select';
  private cols = '*';
  private rendre = false;
  private plafond = Infinity;
  private debut = 0;
  private seule: 'non' | 'peut-etre' = 'non';
  private tri: { col: string; monte: boolean } | null = null;
  private charge: any = null;
  private options: any = {};
  constructor(private t: string) {}
  select(cols = '*') { if (this.mode === 'select') this.cols = cols; else { this.rendre = true; this.cols = cols; } return this; }
  eq(c: string, v: unknown) { this.filtres.push((l) => String(valeur(l, c)) === String(v)); return this; }
  neq(c: string, v: unknown) { this.filtres.push((l) => String(valeur(l, c)) !== String(v)); return this; }
  gt(c: string, v: unknown) { this.filtres.push((l) => String(valeur(l, c) ?? '') > String(v)); return this; }
  gte(c: string, v: unknown) { this.filtres.push((l) => String(valeur(l, c) ?? '') >= String(v)); return this; }
  lt(c: string, v: unknown) { this.filtres.push((l) => String(valeur(l, c) ?? '') < String(v)); return this; }
  in(c: string, vs: unknown[]) { const s = new Set(vs.map(String)); this.filtres.push((l) => s.has(String(valeur(l, c)))); return this; }
  is(c: string, v: unknown) { this.filtres.push((l) => (v === null ? valeur(l, c) === null || valeur(l, c) === undefined : valeur(l, c) === v)); return this; }
  contains(c: string, v: unknown) { this.filtres.push((l) => c === 'data' && contient(l.data, v)); return this; }
  order(c: string, o: { ascending?: boolean } = {}) { this.tri = { col: c, monte: o.ascending !== false }; return this; }
  limit(k: number) { this.plafond = k; return this; }
  range(a: number, b: number) { this.debut = a; this.plafond = b - a + 1; return this; }
  maybeSingle() { this.seule = 'peut-etre'; return this; }
  update(d: any) { this.mode = 'update'; this.charge = d; return this; }
  upsert(d: any, o: any = {}) { this.mode = 'upsert'; this.charge = d; this.options = o; return this; }
  insert(d: any) { this.mode = 'insert'; this.charge = d; return this; }
  private execute(): { data: any; error: any } {
    const lignes = table(this.t);
    const cle = this.options.onConflict ?? cleDe(this.t);
    if (this.mode === 'insert' || this.mode === 'upsert') {
      const poses: Ligne[] = [];
      for (const brut of [].concat(this.charge)) {
        const l: Ligne = structuredClone(brut);
        const i = lignes.findIndex((x) => x[cle] !== undefined && x[cle] === l[cle]);
        if (i >= 0 && this.mode === 'insert') return { data: null, error: { code: '23505', message: 'duplicate key' } };
        if (i >= 0 && this.options.ignoreDuplicates) continue;
        if (i >= 0) lignes[i] = l; else lignes.push(l);
        poses.push(l);
      }
      return { data: this.rendre ? poses.map((l) => projette(l, this.cols)) : null, error: null };
    }
    let vues = lignes.filter((l) => this.filtres.every((f) => f(l)));
    if (this.mode === 'update') {
      for (const l of vues) Object.assign(l, structuredClone(this.charge));
      return { data: this.rendre ? vues.map((l) => projette(l, this.cols)) : null, error: null };
    }
    if (this.tri) { const { col, monte } = this.tri; vues = [...vues].sort((a, b) => (String(valeur(a, col)) < String(valeur(b, col)) ? -1 : 1) * (monte ? 1 : -1)); }
    const data = vues.slice(this.debut, this.debut + this.plafond).map((l) => projette(l, this.cols));
    if (this.seule !== 'non') return { data: data[0] ?? null, error: null };
    return { data, error: null };
  }
  then(ok: (r: any) => unknown, ko2?: (e: unknown) => unknown) {
    try { return Promise.resolve(this.execute()).then(ok, ko2); } catch (e) { return Promise.reject(e).then(ok, ko2); }
  }
}
const client = { from: (t: string) => new Requete(t), rpc: async () => ({ data: null, error: { message: 'rpc absente du banc' } }) };

/* L'horloge du banc : `new Date()` et `Date.now()` disent l'instant choisi. */
const VraieDate = Date;
let MAINTENANT = VraieDate.parse('2026-12-02T09:05:00Z');
class DateDuBanc extends VraieDate {
  constructor(...a: unknown[]) {
    if (a.length === 0) super(MAINTENANT);
    else super(...(a as [string]));
  }
  static now() { return MAINTENANT; }
}
(globalThis as any).Date = DateDuBanc;
const a = (isoDuBanc: string) => { MAINTENANT = VraieDate.parse(isoDuBanc); };
const iso = (ms: number) => new VraieDate(ms).toISOString();

const ENV: Record<string, string | undefined> = {
  SUPABASE_URL: 'http://faux.local', SUPABASE_SERVICE_ROLE_KEY: 'le-secret-de-la-plateforme', CLE_SERVICE: 'la-cle-de-la-maison',
  WA_TOKEN: 'jeton-meta-de-banc', WA_PHONE_ID: '1234', WA_TEMPLATE_PROPOSITION: 'proposition_rituel',
  WA_TEMPLATE_FETE_DE_COURONNE: 'fete_de_couronne', WA_TEMPLATE_POINT_APRES: 'point_apres_seance',
};
const SERVIS: ((req: Request) => Promise<Response>)[] = [];
let META: { modele: string; to: string }[] = [];
/* « perdu » : Meta accepte le message, puis la réponse se perd (la coupure du 2 novembre 2026). */
let MODE_META: 'oui' | 'perdu' = 'oui';
(globalThis as any).__faux = { client: () => client };
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { SERVIS.push(h); } };
let numeroMeta = 0;
(globalThis as any).fetch = async (url: string, init?: { body?: string }) => {
  if (String(url).includes('graph.facebook.com')) {
    const corps = JSON.parse(String(init?.body ?? '{}'));
    META.push({ modele: corps.template?.name, to: corps.to });
    if (MODE_META === 'perdu') throw new Error('The signal has been aborted');
    return new Response(JSON.stringify({ messages: [{ id: `wamid.stop${++numeroMeta}` }] }), { status: 200 });
  }
  return new Response(JSON.stringify({ sent: 0 }), { status: 200 });
};
console.error = () => {};

await import('../supabase/functions/rappels-j1/index.ts');
await import('../supabase/functions/envois-partent/index.ts');
await import('../supabase/functions/confirmation-rdv/index.ts');
await import('../supabase/functions/avis-google/index.ts');
await import('../supabase/functions/fete-de-couronne/index.ts');
const [servirRappels, servirFacteur, servirConfirmation, servirAvis, servirFete] = SERVIS;
const appelle = async (h: (req: Request) => Promise<Response>) =>
  (await h(new Request('http://faux.local/', { method: 'POST', headers: { authorization: `Bearer ${ENV.CLE_SERVICE}` } }))).json();
const rappels = () => appelle(servirRappels);
const facteur = () => appelle(servirFacteur);
const confirmation = () => appelle(servirConfirmation);
const avis = () => appelle(servirAvis);
const fete = () => appelle(servirFete);

/* Les fiches du banc : Awa a dit STOP ; Kiki porte le même numéro qu'elle ;
   Faith a dit oui ; Ama a levé son STOP au comptoir ; Zoé est archivée ;
   Lola n'a jamais répondu. */
const T_STOP = '2290197000042';
const T_FAITH = '2290166000007';
const T_LEVE = '2290196000003';
const T_ZOE = '2290195000004';
const T_LOLA = '2290194000005';
function nouvelleBase(facteurVivant: boolean) {
  TABLES = {};
  META = [];
  MODE_META = 'oui';
  table('clients').push(
    { id: 'cl-awa', data: { name: 'Awa Banc', civilite: 'madame', phone: '+229 01 97 00 00 42', nouvelles: STOP, familyId: 'fo-a' } },
    { id: 'cl-kiki', data: { name: 'Kiki Banc', phone: '0197000042' } },
    { id: 'cl-faith', data: { name: 'Faith Banc', phone: '+229 01 66 00 00 07', nouvelles: OUI, familyId: 'fo-f' } },
    { id: 'cl-ama', data: { name: 'Ama Banc', phone: '0196000003', nouvelles: LEVE } },
    { id: 'cl-zoe', data: { name: 'Zoe Banc', phone: '0195000004', archived: true } },
    { id: 'cl-lola', data: { name: 'Lola Banc', phone: '0194000005' } },
  );
  table('documents').push({ key: 'mnd_facteur', data: { vuLe: iso(MAINTENANT - (facteurVivant ? 60_000 : 3_600_000)) } });
  /* L'interrupteur du Trône (26 décembre 2026) : la fête de couronne est ouverte dans ce monde. */
  table('documents').push({ key: 'mnd_settings', data: { feteDeCouronne: { actif: true } } });
}
const facteurSeTait =() => { const d = table('documents').find((x) => x.key === 'mnd_facteur'); if (d) d.data = { vuLe: iso(MAINTENANT - 3_600_000) }; };
const auNumero = (to: string) => META.filter((m) => m.to === to).length;
const ligne = (id: string) => table('envois').find((x) => x.id === id)?.data;
const tueParLeStop = (d: Ligne | undefined) => !!d && d.statut === 'écarté' && String(d.detail ?? '').startsWith(MARQUE_DU_SILENCE) && /STOP/.test(String(d.detail ?? ''));
const colisWa = (numero: string, modele: string, appel: string, parQui = 'la Maison, automatiquement') => ({
  genre: 'whatsapp', numero, modele, parQui, texteAuFil: `Bonjour ${appel}, un message du banc.`,
  composants: [{ type: 'body', parameters: [{ type: 'text', text: appel }] }],
});
const enSalle = (id: string, o: Ligne) => table('envois').push({ id, branch_id: 'br-1', data: {
  id, branchId: 'br-1', canal: 'whatsapp', statut: 'en-attente', quand: iso(MAINTENANT - 11 * 60_000), deposeLe: iso(MAINTENANT - 11 * 60_000),
  partA: iso(MAINTENANT - 60_000), apptId: '', dateRdv: '', ...o,
} });

/* ── Scène A : le facteur juge chaque ligne en salle (2 décembre 2026, 12 h 05 à Cotonou) ── */
{
  a('2026-12-02T11:05:00Z');
  nouvelleBase(true);
  table('appointments').push({ id: 'ap-awa', branch_id: 'br-1', data: { id: 'ap-awa', clientId: 'cl-awa', date: '2026-12-03', time: '10:00', status: 'confirmé' } });
  enSalle('env-inv-awa-wa-avis', { type: 'avis-google', clientId: 'cl-awa', invoiceId: 'inv-awa', colis: colisWa(T_STOP, 'avis_google', 'Mme Awa') });
  enSalle('env-merci-cl-awa-r1', { type: 'merci-marraine', clientId: 'cl-awa', colis: colisWa(T_STOP, 'parrainage_merci', 'Mme Awa', 'Le Trône · ambassadrices') });
  enSalle('conf-ap-sug-whatsapp', { type: 'proposition', clientId: 'cl-awa', colis: colisWa(T_STOP, 'proposition_rituel', 'Mme Awa', 'Le Trône') });
  enSalle('fc-k-1-2026-whatsapp', { type: 'fete-de-couronne', clientId: 'cl-faith', teteId: 'cl-awa', colis: colisWa(T_FAITH, 'fete_de_couronne', 'Faith') });
  enSalle('env-inv-kiki-wa-avis', { type: 'avis-google', clientId: 'cl-kiki', invoiceId: 'inv-kiki', colis: colisWa(T_STOP, 'avis_google', 'Kiki') });
  enSalle('env-inv-zoe-wa-avis', { type: 'avis-google', clientId: 'cl-zoe', invoiceId: 'inv-zoe', colis: colisWa(T_ZOE, 'avis_google', 'Zoe') });
  enSalle('env-inv-ama-wa-avis', { type: 'avis-google', clientId: 'cl-ama', invoiceId: 'inv-ama', colis: colisWa(T_LEVE, 'avis_google', 'Ama') });
  enSalle('camp-1-cl-lola', { type: 'campagne', clientId: 'cl-lola', campagneId: 'camp-1', colis: colisWa(T_LOLA, 'nouvelles_de_la_maison', 'Lola', 'Le Trône · campagne') });
  enSalle('camp-1-cl-faith', { type: 'campagne', clientId: 'cl-faith', campagneId: 'camp-1', colis: colisWa(T_FAITH, 'nouvelles_de_la_maison', 'Faith', 'Le Trône · campagne') });
  enSalle('env-ap-awa-whatsapp', { type: 'rappel-j1', clientId: 'cl-awa', apptId: 'ap-awa', dateRdv: '2026-12-03', heure: '10:00',
    colis: { ...colisWa(T_STOP, 'rappel_rdv', 'Mme Awa'), texteAuFil: 'Mme Awa, votre rendez-vous est demain à 10 h.', composants: [{ type: 'body', parameters: [{ type: 'text', text: 'Mme Awa' }, { type: 'text', text: '10 h' }] }] } });
  const r = await facteur();
  dit('IIIA1 les quatre fuites, en salle, ne partent pas a qui a dit STOP : etoiles, merci, proposition, fete (le STOP de l enfant fete)',
    [true, true, true, true], ['env-inv-awa-wa-avis', 'env-merci-cl-awa-r1', 'conf-ap-sug-whatsapp', 'fc-k-1-2026-whatsapp'].map((id) => tueParLeStop(ligne(id))));
  dit('IIIA2 ... ni a une autre fiche du numero qui a dit STOP, ni a une fiche archivee', [true, 'écarté', true],
    [tueParLeStop(ligne('env-inv-kiki-wa-avis')), ligne('env-inv-zoe-wa-avis')?.statut, /archiv/.test(String(ligne('env-inv-zoe-wa-avis')?.detail ?? ''))]);
  dit('IIIA3 le rappel de la veille, un service, part a qui a dit STOP : un seul message a son numero', [1, 'rappel_rdv', 'envoyé'],
    [auNumero(T_STOP), META.find((m) => m.to === T_STOP)?.modele, ligne('env-ap-awa-whatsapp')?.statut]);
  dit('IIIA4 un STOP leve au comptoir laisse partir les etoiles ; la fete du parent qui n a pas dit STOP se tait pour l enfant qui l a dit',
    [1, 0], [auNumero(T_LEVE), auNumero(T_FAITH) - (ligne('camp-1-cl-faith')?.statut === 'envoyé' ? 1 : 0)]);
  dit('IIIA5 une campagne : sans accord des nouvelles, ecartee ; avec, elle part', ['écarté', true, 'envoyé'],
    [ligne('camp-1-cl-lola')?.statut, /accord/.test(String(ligne('camp-1-cl-lola')?.detail ?? '')), ligne('camp-1-cl-faith')?.statut]);
  dit('IIIA6 une ligne tue garde son colis (le Trone montre ce qui serait parti) et le facteur les compte', [true, 7],
    [!!ligne('env-inv-awa-wa-avis')?.colis?.modele, r.tusParLeStop]);
  dit('IIIA7 le rappel parti a pris sa cle au fil : la ligne du fil est cette cle, avec son identifiant Meta', [1, true],
    [table('messages_wa').filter((m) => m.data?.cleUnique === 'rappel-j1:ap-awa:2026-12-03').length,
      !!table('messages_wa').find((m) => m.data?.cleUnique === 'rappel-j1:ap-awa:2026-12-03')?.data?.waId]);
  const lu = table('envois').filter((x) => x.data?.statut === 'écarté').length;
  dit('IIIA8 un second reveil ne touche plus aux lignes tues (ecarte verrouille)', [lu, 1], [(await facteur(), table('envois').filter((x) => x.data?.statut === 'écarté').length), auNumero(T_STOP)]);
}

/* ── Scène B : les fonctions qui déposent, facteur vivant (2 décembre 2026, 10 h 05) ── */
const facturePayee = (id: string, clientId: string, jour: string) => ({ id, branch_id: 'br-1', data: {
  id, branchId: 'br-1', kind: 'facture', status: 'payée', date: jour, clientId, lines: [{ qty: 1, unitXof: 10000 }],
} });
const suggestion = (id: string, clientId: string) => ({ id, branch_id: 'br-1', updated_at: iso(MAINTENANT - 5 * 60_000), data: {
  id, branchId: 'br-1', clientId, date: '2026-12-12', time: '10:00', status: 'confirmé', source: 'trone', creeLe: iso(MAINTENANT - 5 * 60_000),
  suggereLe: iso(MAINTENANT - 5 * 60_000), serviceIds: [],
} });
const premiereCouronne = (id: string, enfant: string) => ({ id, branch_id: 'br-1', data: { id, clientId: enfant, date: '2025-12-02', status: 'honoré', serviceIds: ['sv-kids-vekpe'] } });
function mondeDesDepots(vivant: boolean) {
  nouvelleBase(vivant);
  table('documents').push({ key: 'mnd_auto_config', data: { avisAuto: true, reviewLink: 'https://avis.exemple/banc' } });
  table('invoices').push(facturePayee('inv-awa', 'cl-awa', '2026-12-02'), facturePayee('inv-faith', 'cl-faith', '2026-12-02'), facturePayee('inv-kiki', 'cl-kiki', '2026-12-02'));
  table('appointments').push(suggestion('ap-sug-awa', 'cl-awa'), suggestion('ap-sug-faith', 'cl-faith'),
    premiereCouronne('ap-k1', 'k-une'), premiereCouronne('ap-k2', 'k-deux'));
  table('clients').push({ id: 'k-une', data: { name: 'Nia Banc', familyId: 'fo-a', branchId: 'br-1' } }, { id: 'k-deux', data: { name: 'Eli Banc', familyId: 'fo-f', branchId: 'br-1' } });
  table('families').push({ id: 'fo-a', data: { payerClientId: 'cl-awa' } }, { id: 'fo-f', data: { payerClientId: 'cl-faith' } });
}
{
  a('2026-12-02T09:05:00Z');
  mondeDesDepots(true);
  await avis();
  await confirmation();
  await fete();
  dit('IIIB1 avis-google : la demande d etoiles a qui a dit STOP s ecrit « ecarte », celle de Faith va en salle',
    [true, 'en-attente'], [tueParLeStop(ligne('env-inv-awa-wa-avis')), ligne('env-inv-faith-wa-avis')?.statut]);
  dit('IIIB2 ... le STOP du numero aussi (Kiki, au numero d Awa)', true, tueParLeStop(ligne('env-inv-kiki-wa-avis')));
  dit('IIIB3 confirmation-rdv : la proposition du prochain rituel a qui a dit STOP, WhatsApp et notification, « ecarte »',
    [true, true, 'en-attente'], [tueParLeStop(ligne('conf-ap-sug-awa-whatsapp')), tueParLeStop(ligne('conf-ap-sug-awa-push')), ligne('conf-ap-sug-faith-whatsapp')?.statut]);
  dit('IIIB4 fete-de-couronne : le parent payeur a dit STOP, la fete de son enfant « ecarte » ; l autre part en salle',
    [true, 'en-attente'], [tueParLeStop(ligne('fc-k-une-2026-whatsapp')), ligne('fc-k-deux-2026-whatsapp')?.statut]);
  dit('IIIB5 rien n est parti chez Meta au numero qui a dit STOP', 0, auNumero(T_STOP));
}

/* ── Scène C : le facteur se tait, chaque fonction envoie elle-même ── */
{
  a('2026-12-02T09:05:00Z');
  mondeDesDepots(false);
  await avis();
  await confirmation();
  await fete();
  dit('IIIC1 facteur muet : rien au numero qui a dit STOP (etoiles, proposition, fete), tout est consigne « ecarte »',
    [0, true, true, true], [auNumero(T_STOP), tueParLeStop(ligne('env-inv-awa-wa-avis')), tueParLeStop(ligne('conf-ap-sug-awa-whatsapp')), tueParLeStop(ligne('fc-k-une-2026-whatsapp'))]);
  /* Recalé le 3 décembre 2026 (audit B11) : ses étoiles attendent le lendemain en salle (leur heure n'est pas venue),
     et la fête de son enfant, deuxième sollicitation du jour à son numéro, s'écarte au plafond du jour. */
  dit('IIIC2 ... et Faith n est pas tue par le STOP d une autre : sa proposition part ; ses etoiles attendent le lendemain ; la fete, deuxieme du jour, s ecarte au plafond',
    [1, 'proposition_rituel', 'en-attente', 'écarté', true],
    [auNumero(T_FAITH), META.find((m) => m.to === T_FAITH)?.modele, ligne('env-inv-faith-wa-avis')?.statut,
      ligne('fc-k-deux-2026-whatsapp')?.statut, /plafond du jour/.test(String(ligne('fc-k-deux-2026-whatsapp')?.detail ?? ''))]);
}

/* ── Scène D : le rappel de la veille, une fois par rendez-vous (le double du 2 novembre 2026) ── */
const rdvDeDemain = (id: string, clientId: string) => ({ id, branch_id: 'br-1', data: { id, branchId: 'br-1', clientId, date: '2026-12-22', time: '10:00', status: 'confirmé' } });
const passeLaSalle = async () => { a(iso(MAINTENANT + 11 * 60_000)); await facteur(); };
{
  /* D1 : 18 h, la salle ; le facteur part, Meta accepte et la réponse se perd ; puis le facteur se tait, et 19 h passe en secours. */
  a('2026-12-21T17:05:00Z');
  nouvelleBase(true);
  table('appointments').push(rdvDeDemain('ap-f', 'cl-faith'));
  await rappels();
  dit('IIID1 18 h : le rappel est depose en salle', 'en-attente', ligne('env-ap-f-whatsapp')?.statut);
  MODE_META = 'perdu';
  await passeLaSalle();
  MODE_META = 'oui';
  dit('IIID2 Meta a dit oui, la reponse s est perdue : la ligne dit « echec », incertain, et la cle reste prise ; le Trone ne promet pas de retenter',
    [1, 'échec', true, 'en-route', true],
    [auNumero(T_FAITH), ligne('env-ap-f-whatsapp')?.statut, /incertain/.test(String(ligne('env-ap-f-whatsapp')?.detail ?? '')),
      table('messages_wa').find((m) => m.data?.cleUnique === 'rappel-j1:ap-f:2026-12-22')?.data?.etat,
      /ne repart pas seul/.test(motifEnClair({ statut: 'échec', canal: 'whatsapp', detail: String(ligne('env-ap-f-whatsapp')?.detail ?? '') }))]);
  a('2026-12-21T18:05:00Z');
  facteurSeTait();
  await rappels();
  dit('IIID3 19 h, le facteur muet : le secours ne renvoie pas (le chemin du 2 novembre est ferme)', 1, auNumero(T_FAITH));
}
{
  /* D2 : 18 h, le facteur muet : le secours envoie ; une copie ancienne remet la ligne en « echec » ; le facteur revient ; 19 h. */
  a('2026-12-21T17:05:00Z');
  nouvelleBase(false);
  table('appointments').push(rdvDeDemain('ap-f', 'cl-faith'));
  await rappels();
  dit('IIID4 18 h, facteur muet : le secours envoie, une fois, et sa cle devient le message du fil', [1, 'envoyé', 1],
    [auNumero(T_FAITH), ligne('env-ap-f-whatsapp')?.statut, table('messages_wa').filter((m) => m.data?.sens === 'sortant' && m.data?.modele === 'rappel_rdv').length]);
  const l = table('envois').find((x) => x.id === 'env-ap-f-whatsapp');
  if (l) l.data = { ...l.data, statut: 'échec', detail: 'une copie ancienne repoussee par un poste (banc)' };
  a('2026-12-21T17:35:00Z');
  await facteur();
  a('2026-12-21T18:05:00Z');
  await rappels();
  await passeLaSalle();
  dit('IIID5 19 h, le facteur revenu : la salle ne le redepose pas et rien ne repart', 1, auNumero(T_FAITH));
  /* Les deux chemins a la fois : une copie ancienne de la ligne, « en-attente », revient en salle. */
  const l2 = table('envois').find((x) => x.id === 'env-ap-f-whatsapp');
  if (l2) l2.data = { ...l2.data, statut: 'en-attente', partA: iso(MAINTENANT - 60_000), colis: { ...colisWa(T_FAITH, 'rappel_rdv', 'Faith'), texteAuFil: 'Faith, votre rendez-vous est demain à 10 h.',
    composants: [{ type: 'body', parameters: [{ type: 'text', text: 'Faith' }, { type: 'text', text: '10 h' }] }] } };
  await facteur();
  dit('IIID6 ... et la ligne revenue en salle est retenue, jamais portee : un rappel par rendez-vous', [1, 'périmé'], [auNumero(T_FAITH), ligne('env-ap-f-whatsapp')?.statut]);
}
{
  /* D3 : le facteur part normalement a 18 h ; il se tait avant 19 h ; le secours de 19 h ne double pas. */
  a('2026-12-21T17:05:00Z');
  nouvelleBase(true);
  table('appointments').push(rdvDeDemain('ap-f', 'cl-faith'));
  await rappels();
  await passeLaSalle();
  const l = table('envois').find((x) => x.id === 'env-ap-f-whatsapp');
  if (l) l.data = { ...l.data, statut: 'échec', detail: 'accuse failed perdu (banc)' };
  table('messages_wa').forEach((m) => { if (m.data?.cleUnique) m.data = { ...m.data, texte: 'texte change entre deux passages' }; });
  a('2026-12-21T18:05:00Z');
  facteurSeTait();
  await rappels();
  dit('IIID7 parti par la salle a 18 h, ligne remise en « echec », facteur muet a 19 h : le secours se tait (la cle est prise)', 1, auNumero(T_FAITH));
}
{
  /* D4 : Meta dit « non remis » (le webhook rend la cle et la ligne) : la retentative du soir est permise. */
  a('2026-12-21T17:05:00Z');
  nouvelleBase(true);
  table('appointments').push(rdvDeDemain('ap-f', 'cl-faith'));
  await rappels();
  await passeLaSalle();
  const l = table('envois').find((x) => x.id === 'env-ap-f-whatsapp');
  if (l) l.data = { ...l.data, statut: 'échec', etat: 'non-remis' };
  table('messages_wa').forEach((m) => { if (m.data?.cleUnique) m.data = { ...m.data, etat: 'non-remis' }; });
  a('2026-12-21T18:05:00Z');
  await facteur();
  await rappels();
  await passeLaSalle();
  dit('IIID8 un rappel que Meta dit « non remis » se retente au passage du soir (la cle se reprend)', 2, auNumero(T_FAITH));
}
{
  /* D5 : le secours, pour celle qui a dit STOP : un rappel est un service, il part. */
  a('2026-12-21T17:05:00Z');
  nouvelleBase(false);
  table('appointments').push(rdvDeDemain('ap-a', 'cl-awa'));
  await rappels();
  dit('IIID9 facteur muet : le rappel de la veille part a qui a dit STOP (la promesse : « les rappels continuent »)', [1, 'envoyé'], [auNumero(T_STOP), ligne('env-ap-a-whatsapp')?.statut]);
}
{
  /* D6 : la porte d'Opale ne juge pas une main qui a dit « maintenant » ; la clé, si.
     Parti à 18 h par la salle, la ligne remise en « échec », une main la fait partir. */
  a('2026-12-21T17:05:00Z');
  nouvelleBase(true);
  table('appointments').push(rdvDeDemain('ap-f', 'cl-faith'));
  await rappels();
  await passeLaSalle();
  const l = table('envois').find((x) => x.id === 'env-ap-f-whatsapp');
  if (l) l.data = { ...l.data, statut: 'en-attente', parLaMain: true, partA: iso(MAINTENANT - 60_000), colis: { ...colisWa(T_FAITH, 'rappel_rdv', 'Faith'),
    texteAuFil: 'Faith, votre rendez-vous est demain à 10 h.', composants: [{ type: 'body', parameters: [{ type: 'text', text: 'Faith' }, { type: 'text', text: '10 h' }] }] } };
  await facteur();
  dit('IIID10 une main relance un rappel deja parti : la cle le retient (« deja parti »), rien ne repart', [1, 'périmé', true],
    [auNumero(T_FAITH), ligne('env-ap-f-whatsapp')?.statut, /cl. de ce rappel de la veille est prise/.test(String(ligne('env-ap-f-whatsapp')?.detail ?? ''))]);
}
{
  /* D7 : entre 18 h et 19 h, sa fiche est fusionnée (un autre identifiant, son prénom d'usage) ;
     le fil ne la reconnaît plus ni par la fiche ni par le texte ; la clé du rendez-vous, si. */
  a('2026-12-21T17:05:00Z');
  nouvelleBase(true);
  table('appointments').push(rdvDeDemain('ap-f', 'cl-faith'));
  await rappels();
  await passeLaSalle();
  table('clients').push({ id: 'cl-faith-2', data: { name: 'Faith Banc', prenomUsage: 'Faith-Ann', phone: '+229 01 66 00 00 07' } });
  const r = table('appointments').find((x) => x.id === 'ap-f');
  if (r) r.data = { ...r.data, clientId: 'cl-faith-2' };
  const l = table('envois').find((x) => x.id === 'env-ap-f-whatsapp');
  if (l) l.data = { ...l.data, statut: 'échec', detail: 'une copie ancienne repoussee par un poste (banc)' };
  a('2026-12-21T18:05:00Z');
  facteurSeTait();
  await rappels();
  dit('IIID11 la fiche fusionnee entre deux passages, facteur muet : la cle du rendez-vous tient, rien ne repart', [1, 'périmé'],
    [auNumero(T_FAITH), ligne('env-ap-f-whatsapp')?.statut]);
}
{
  /* E : le point d'après séance (rappels-j1), une semaine après, pour celle qui a dit STOP. */
  a('2026-12-09T17:05:00Z');
  nouvelleBase(true);
  table('appointments').push({ id: 'ap-pt-a', branch_id: 'br-1', data: { id: 'ap-pt-a', branchId: 'br-1', clientId: 'cl-awa', date: '2026-12-02', time: '10:00', status: 'honoré' } },
    { id: 'ap-pt-f', branch_id: 'br-1', data: { id: 'ap-pt-f', branchId: 'br-1', clientId: 'cl-faith', date: '2026-12-02', time: '11:00', status: 'honoré' } });
  table('families').push({ id: 'fo-a', data: { payerClientId: 'cl-awa' } }, { id: 'fo-f', data: { payerClientId: 'cl-faith' } });
  await rappels();
  dit('IIIE1 le point d apres seance a qui a dit STOP s ecrit « ecarte » ; celui de Faith va en salle', [true, 'en-attente'],
    [tueParLeStop(ligne('pe-ap-pt-a-apres-whatsapp')), ligne('pe-ap-pt-f-apres-whatsapp')?.statut]);
}

console.log(`\n${n - ko}/${n} epreuves tenues${ko ? ` ; ${ko} en echec` : ''}.`);
