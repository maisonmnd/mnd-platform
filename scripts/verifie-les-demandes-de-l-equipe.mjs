import { build } from 'esbuild';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* LES DEMANDES DE L'EQUIPE A OPALE, EPROUVEES (3 decembre 2026).
   `node scripts/verifie-les-demandes-de-l-equipe.mjs` lance le harnais ;
   `--prouve` le relance sur chaque panne ci-dessous, et chaque panne doit le
   faire crier par une epreuve. Les pannes vivent dans la memoire du bundle
   (un greffon d'esbuild remplace le texte lu) ou dans une copie hors du depot
   pour les fichiers que le harnais LIT : rien de l'arbre partage ne bouge. */

const racine = path.resolve(import.meta.dirname, '..');
const PUR = 'src/shared/demandes-de-l-equipe-pur.ts';
const FN = 'supabase/functions/whatsapp-automate/index.ts';

const PANNES = [
  { nom: 'un role inconnu demande', fichier: PUR, r: [['  return /praticien|maitre|gerant|direct|fondat|souverain|accueil/.test(r);', '  return true;']] },
  { nom: 'tout message part chez Claude', fichier: PUR, r: [['  return (rdv && (verbe || heure || jour)) || (verbe && heure && jour);', '  return true;']] },
  { nom: 'la maison passe pour le mois de mai', fichier: PUR, r: [['avr(il)?|mai|juin', 'avr(il)?|mai.*|juin']] },
  { nom: 'un geste inconnu passe', fichier: PUR, r: [["  const geste: GesteDeLaDemande = b.geste === 'deplacer' || b.geste === 'poser' || b.geste === 'encaisser' ? b.geste : 'aucune';", '  const geste = String(b.geste) as GesteDeLaDemande;']] },
  { nom: 'une date impossible passe', fichier: PUR, r: [['  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === t ? t : undefined;', '  return Number.isFinite(d.getTime()) ? t : undefined;']] },
  { nom: 'une heure hors du jour passe', fichier: PUR, r: [['  if (h > 23 || mi > 59) return undefined;\n', '']] },
  { nom: 'le jour de Londres', fichier: PUR, r: [['export const jourDeCotonouDem = (ms: number): string => new Date(ms + 3_600_000).toISOString().slice(0, 10);', 'export const jourDeCotonouDem = (ms: number): string => new Date(ms).toISOString().slice(0, 10);']] },
  { nom: 'trois lettres tolerent une faute', fichier: PUR, r: [['  const tolere = cherche.length >= 8 ? 2 : cherche.length >= 4 ? 1 : 0;', '  const tolere = cherche.length >= 8 ? 2 : cherche.length >= 3 ? 1 : 0;']] },
  { nom: 'deux lettres echangees ne se voient plus', fichier: PUR, r: [['      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);\n', '']] },
  { nom: 'les lettres fon perdues', fichier: PUR, r: [[".replace(/[ɔƆ]/g, 'o')", '']] },
  { nom: 'la civilite compte', fichier: PUR, r: [["['mme', 'madame', 'mlle', 'mademoiselle', 'monsieur', 'mr']", "['madame', 'mlle', 'mademoiselle', 'monsieur', 'mr']"]] },
  { nom: 'toutes les notes gardees', fichier: PUR, r: [['    vus = notes.filter((x) => x.n === meilleure).map((x) => x.r);', '    vus = notes.map((x) => x.r);']] },
  { nom: 'un rendez-vous commence se deplace', fichier: PUR, r: [['  && (r.date > aujourdhui || (r.date === aujourdhui && minutesDem(r.time) > maintenantMin));', '  && (r.date >= aujourdhui);']] },
  { nom: 'sans jour dit, tous ses rendez-vous', fichier: PUR, r: [['  if (!o.lue.depuisDate) {\n    const fiches = new Set<string>();', '  if (false) {\n    const fiches = new Set<string>();']] },
  { nom: 'une heure qui ne repond pas perd la cliente', fichier: PUR, r: [['    if (aLHeure.length > 0 || !o.lue.cliente) vus = aLHeure;', '    vus = aLHeure;']] },
  { nom: 'sans nom ni place, tout le carnet', fichier: PUR, r: [['  } else if (!(o.lue.depuisDate && o.lue.depuisHeure)) {', '  } else if (false) {']] },
  { nom: 'six a choisir', fichier: PUR, r: [["  return { genre: 'plusieurs', rdvs: vus.slice(0, 3) };", "  return { genre: 'plusieurs', rdvs: vus.slice(0, 6) };"]] },
  { nom: 'une place passee se vise', fichier: PUR, r: [["  if (date < aujourdhui || (date === aujourdhui && minutesDem(time) <= maintenantMin)) return { ok: false, pourquoi: 'passee' };\n", '']] },
  { nom: 'la meme place se vise', fichier: PUR, r: [["  if (date === rdv.date && time === rdv.time) return { ok: false, pourquoi: 'meme-place' };\n", '']] },
  { nom: 'le jour avant passe devant le jour apres', fichier: PUR, r: [['(ecartJ < 0 ? 5e5 : 0)', '(ecartJ > 0 ? 5e5 : 0)']] },
  { nom: 'plus tot passe devant plus tard', fichier: PUR, r: [['(minutesDem(p.heure) < v ? 1 : 0)', '(minutesDem(p.heure) > v ? 1 : 0)']] },
  { nom: 'une heure abimee se lit', fichier: PUR, r: [['    if (!date || !time || p[3] !== time) return null;', '    if (!date || !time) return null;']] },
  { nom: 'un rendez-vous au nom etrange se lit', fichier: PUR, r: [['const ID_DU_RDV_DEM = /^[A-Za-z0-9_.:-]{1,120}$/;', 'const ID_DU_RDV_DEM = /^.{1,120}$/;']] },
  { nom: 'une proposition acceptee reste une proposition', fichier: PUR, r: [["  && !(typeof d?.confirmeeParLaClienteLe === 'string' && d.confirmeeParLaClienteLe.trim() !== '');", ';']] },
  { nom: 'la demande n est plus appelee', fichier: FN, r: [["  if (o.tiroir === 'equipe') {\n    const demande = await laDemandeDeLEquipe(sb, o, docs);\n    if (demande) return demande;\n  }\n", '']] },
  { nom: 'deux appels prennent le meme message', fichier: FN, r: [[".eq('id', id).is('data->>demandeDeLEquipe', null).select('id');", ".eq('id', id).select('id');"]] },
  { nom: 'l ecriture sans condition', fichier: FN, r: [[".eq('id', r.rdv.id).eq('updated_at', r.rdv.updatedAt).select('id');", ".eq('id', r.rdv.id).select('id');"]] },
  { nom: 'signe site', fichier: FN, r: [["deplaceLe: maintenant, deplacePar: 'equipe',", "deplaceLe: maintenant, deplacePar: 'site',"]] },
  { nom: 'Claude recoit plus que le texte', fichier: FN, r: [["messages: [{ role: 'user', content: texte.slice(0, 1500) }],", "messages: [{ role: 'user', content: `${texte}\\n${JSON.stringify(sb)}` }],"]] },
  { nom: 'la place n est pas rejugee', fichier: FN, r: [['  if (!place.ok) return { ok: false, raison: place.erreur, r };\n  const maintenant = new Date(c.ms).toISOString();', '  const maintenant = new Date(c.ms).toISOString();']] },
  { nom: 'Confirmer ne relit pas l instant', fichier: FN, r: [["  if (Date.parse(r.rdv.updatedAt) !== b.vuMs) return { ok: false, raison: 'modifie', r };\n", '']] },
  { nom: 'la copie derive', fichier: FN, r: [["export const PREFIXE_DE_LA_DEMANDE = 'MND:EQ|';\n\n/** Le modèle", "export const PREFIXE_DE_LA_DEMANDE = 'MND:EQ|';\n\n/** Le  modèle"]] },
  { nom: 'la direction n est pas alertee', fichier: FN, r: [['    return { pris: true, alerte: alerteDuDeplacementDem(', '    return { pris: true, sansAlerte: alerteDuDeplacementDem(']] },
  /* Lot 2 : poser le prochain rendez-vous. */
  { nom: 'toutes les fiches gardees', fichier: PUR, r: [['  return notes.filter((x) => x.n === meilleure).map((x) => x.f).slice(0, 4);', '  return notes.map((x) => x.f).slice(0, 4);']] },
  { nom: 'une prestation archivee se pose', fichier: PUR, r: [['  const actives = services.filter((s) => s.enabled !== false && !s.archived);', '  const actives = services;']] },
  { nom: 'deux rituels : on devine', fichier: PUR, r: [['  if (tetes.length === 1) return { ok: true, id: tetes[0].s.id };', '  if (tetes.length >= 1) return { ok: true, id: tetes[0].s.id };']] },
  { nom: 'un rendez-vous annule donne le rituel', fichier: PUR, r: [["  const vivants = rdvs.filter((r) => r.status !== 'annulé' && DATE_DEM.test(r.date) && r.serviceIds.length > 0);", '  const vivants = rdvs.filter((r) => DATE_DEM.test(r.date) && r.serviceIds.length > 0);']] },
  { nom: 'aujourd hui se pose par WhatsApp', fichier: PUR, r: [["  if (lue.versDate === aujourdhui) return { ok: false, pourquoi: 'aujourdhui', date: lue.versDate };\n", '']] },
  { nom: 'une pose sans rituel se lit', fichier: PUR, r: [['    if (!date || !time || p[3] !== time || services.length === 0) return null;', '    if (!date || !time || p[3] !== time) return null;']] },
  { nom: 'l ordre des prestations change le rendez-vous', fichier: PUR, r: [["  const s = `${o.clientId}|${o.date}|${o.time}|${[...o.serviceIds].sort().join(',')}`;", "  const s = `${o.clientId}|${o.date}|${o.time}|${o.serviceIds.join(',')}`;"]] },
  { nom: 'la pose verrouille confirmation-rdv', fichier: FN, r: [['p_maitres: [MAITRE_QUI_PARTAGE], p_demande: null, p_envoi: null });', "p_maitres: [MAITRE_QUI_PARTAGE], p_demande: null, p_envoi: { statut: 'en cours' } });"]] },
  { nom: 'la pose signee whatsapp', fichier: FN, r: [["    status: 'confirmé', source: 'trone', creeLe: maintenant,", "    status: 'confirmé', source: 'whatsapp', creeLe: maintenant,"]] },
  { nom: 'un bouton de pose lu comme un deplacement', fichier: FN, r: [['    if (pose) return await joueLeBoutonDeLaPoseWa(c, pose);\n', '']] },
  /* Lot 1b : la confirmation à la nouvelle place, par confirmation-rdv. */
  { nom: 'une proposition se dit confirmee', fichier: PUR, r: [["  return estUneSuggestionDem(d) ? 'proposition' : 'confirmation';", "  return 'confirmation';"]] },
  { nom: 'en attente se dit confirme', fichier: PUR, r: [["  if (d.status !== 'confirmé') return 'en-attente';\n", '']] },
  { nom: 'l equipe ne sait pas que rien ne part', fichier: PUR, r: [['Il attend encore son oui : rien ne lui est envoyé. Prévenez-la', 'Il attend encore son oui. Tout va bien']] },
  { nom: 'un deplacement d hier se reconfirme', fichier: PUR, r: [['  return Number.isFinite(t) && maintenantMs - t <= fenetreMs && t - maintenantMs <= 5 * 60_000;', '  return Number.isFinite(t);']] },
  { nom: 'le deplacement d Opale se reconfirme', fichier: PUR, r: [["  if (a?.deplacePar !== 'equipe' || typeof a.deplaceLe !== 'string') return false;", "  if (typeof a?.deplaceLe !== 'string') return false;"]] },
  { nom: 'la cle ne porte pas la place', fichier: PUR, r: [['  return /^\\d{8}$/.test(jour) && /^\\d{4}$/.test(heure) ? `${a.id}-${jour}${heure}` : a.id;', '  return a.id;']] },
  { nom: 'confirmation-rdv ne voit pas le deplacement', fichier: 'supabase/functions/confirmation-rdv/index.ts', r: [[' || deplaceParLEquipeRecemment(a, maintenant, FENETRE_MS)));', '));']] },
  { nom: 'une cle oubliee dans confirmation-rdv', fichier: 'supabase/functions/confirmation-rdv/index.ts', r: [['const attendus = rdvs.flatMap((a) => [`conf-${cleDeLaConfirmation(a)}-push`,', 'const attendus = rdvs.flatMap((a) => [`conf-${a.id}-push`,']] },
  { nom: 'l automate ecrit encore a la cliente', fichier: FN, r: [['    const cliente = ceQueRecoitLaClienteDem(v.r.data);', '    const cliente = ceQueRecoitLaClienteDem(v.r.data); void laClienteDuDeplacementWa;']] },
  { nom: 'la place d une pose n est pas rejugee', fichier: FN, r: [['  if (!place.ok) return await proposeLesPlacesDeLaPoseWa(c, f, lu, serviceIds, dureeMin, { date: b.date, time: b.time }, place.erreur);\n  const maintenant', '  const maintenant']] },
];

const lisLF = (rel) => readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
const applique = (panne) => {
  let t = lisLF(panne.fichier);
  for (const [avant, apres] of panne.r) {
    if (!t.includes(avant)) throw new Error(`panne introuvable : ${panne.nom} (${avant.slice(0, 60)})`);
    t = t.replace(avant, () => apres);
  }
  return t;
};

const lance = async (panne) => {
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-demandes-equipe-'));
  const sortie = path.join(dossier, 'harnais.mjs');
  try {
    const texte = panne ? applique(panne) : null;
    const cible = panne ? path.normalize(path.join(racine, panne.fichier)) : null;
    const greffon = {
      name: 'panne',
      setup(b) {
        if (!panne) return;
        b.onLoad({ filter: /\.(ts|tsx)$/ }, (args) => {
          if (path.normalize(args.path) !== cible) return undefined;
          return { contents: texte, loader: args.path.endsWith('.tsx') ? 'tsx' : 'ts' };
        });
      },
    };
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-les-demandes-de-l-equipe.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
      plugins: [greffon],
    });
    const env = { ...process.env };
    delete env.DEMANDES_PANNE_FICHIER;
    delete env.DEMANDES_PANNE_COPIE;
    if (panne) {
      const copie = path.join(dossier, 'copie', panne.fichier);
      mkdirSync(path.dirname(copie), { recursive: true });
      writeFileSync(copie, texte);
      env.DEMANDES_PANNE_FICHIER = panne.fichier;
      env.DEMANDES_PANNE_COPIE = copie;
    }
    return spawnSync(process.execPath, [sortie], { cwd: racine, env, encoding: 'utf8' });
  } finally {
    setTimeout(() => rmSync(dossier, { recursive: true, force: true }), 0);
  }
};

const prouve = process.argv.includes('--prouve');
const net = await lance(null);
process.stdout.write(net.stdout);
if (net.status !== 0) { process.stderr.write(net.stderr); process.exit(1); }
if (prouve) {
  let muettes = 0;
  for (const p of PANNES) {
    let r;
    try { r = await lance(p); } catch (e) { console.log(`INTROUVABLE ${p.nom} : ${String(e?.message ?? e).slice(0, 120)}`); muettes++; continue; }
    const epreuve = (r.stdout ?? '').split('\n').find((l) => l.startsWith('ECHEC'));
    const crie = r.status !== 0 && !!epreuve;
    if (!crie) muettes++;
    const chute = String(r.stderr ?? '').split(/\r?\n/).find((l) => /Error/.test(l))?.trim().slice(0, 140) ?? '';
    console.log(`${crie ? 'CRIE ' : 'MUETTE'} ${p.nom}${epreuve ? `  (${epreuve.slice(6).split(' -> ')[0].trim()})` : r.status !== 0 ? `  (le harnais tombe : ${chute})` : ''}`);
  }
  if (muettes) { console.log(`\n${muettes} panne(s) muette(s) : le banc ne voit pas tout.`); process.exit(1); }
  console.log(`\nLes ${PANNES.length} pannes crient.`);
}
