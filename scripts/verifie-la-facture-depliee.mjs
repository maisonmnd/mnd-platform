/* LA FACTURE DÉPLIÉE, SES RÈGLES — `node scripts/verifie-la-facture-depliee.mjs [--prouve]`.

   2 décembre 2026 : « La vue calendrier, j'aimerais pouvoir déplier pour voir
   toute la facture » (Yéman). Le banc Chrome (`banc-de-la-facture-depliee`)
   regarde l'écran ; celui-ci tient ce que l'écran ne montre pas au banc :
     - la flèche et le panneau ne paraissent qu'à qui voit les prix ;
     - « Encaisser » n'est offert que s'il reste à encaisser ;
     - un devis ne se lit jamais comme la facture du rendez-vous ;
     - la pièce fait foi (`invoiceTotal`, `invoiceReglements`, `invoiceResteXof`),
       la note suit le calcul de la fenêtre (`lignesDeLaNote`, `apptDuTotalXof`) ;
     - tout montant passe par la devise de la branche, toute date dit son année ;
     - rien de ce qu'on touche dans le panneau ne prend un rendez-vous.
   `--prouve` plante chaque panne dans une copie des textes : le banc doit
   crier à chacune. */
import { readFileSync } from 'node:fs';
import path from 'node:path';

const racine = path.resolve(import.meta.dirname, '..');
const lis = (f) => readFileSync(path.join(racine, f), 'utf8');
const SOURCES = {
  ecran: lis('src/apps/trone/routes/clients/Calendrier.tsx'),
  panneau: lis('src/apps/trone/routes/clients/FactureDepliee.tsx'),
  partage: lis('src/apps/trone/routes/clients/_shared.tsx'),
};
const sansCommentaires = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\/[^\n]*/g, '').replace(/\s+/g, ' ');

function juge(textes) {
  const ecran = sansCommentaires(textes.ecran);
  const panneau = sansCommentaires(textes.panneau);
  const partage = sansCommentaires(textes.partage);
  const res = [];
  const vrai = (nom, ok) => res.push({ nom, ok: !!ok });
  vrai('la flèche ne paraît qu’à qui voit les prix', /const deplier = estMaitre \? null : \(/.test(ecran));
  vrai('le panneau ne s’ouvre pas pour qui ne voit pas les prix', /if \(!a \|\| estMaitre\) return null;/.test(ecran));
  /* Les Portes du paiement, V6 (15 décembre 2026) : « Encaisser » ouvre la vente de la Caisse (`encaisse`), plus la fenêtre. */
  vrai('« Encaisser » n’est offert que s’il reste à encaisser', /onEncaisser=\{aEncaisser\(a\) \? \(\) => \{ setFactureOuverte\(null\); encaisse\(a\); \} : undefined\}/.test(ecran));
  vrai('la flèche ne remonte pas à la carte (qui ouvrirait la fiche du rendez-vous)', /onClick=\{\(e\) => \{ e\.stopPropagation\(\); setFactureOuverte\(ouverte \? null : a\.id\); \}\}/.test(ecran));
  vrai('la flèche ne se glisse pas comme la carte', /className=\{`trc-cal__deplier[^`]*`\} data-deplier=\{a\.id\} draggable=\{false\}/.test(ecran));
  vrai('changer de jour ou de vue replie la facture', /useEffect\(\(\) => \{ setFactureOuverte\(null\); \}, \[anchor, view\]\);/.test(ecran));
  vrai('la flèche se pose sur la carte courte (au bout du nom) comme sur les autres', /\{courte && deplier\}/.test(ecran) && /\{!courte && deplier\}/.test(ecran));
  vrai('un devis ne se lit jamais comme la facture du rendez-vous', /invoices\.filter\(\(i\) => i\.kind === 'facture' && i\.apptId === apptId\)/.test(panneau));
  vrai('la pièce fait foi : son total, ses règlements, son reste', /invoiceTotal\(p\)/.test(panneau) && /invoiceReglements\(p\)/.test(panneau) && /invoiceResteXof\(p\)/.test(panneau) && /ligneNetXof\(l\)/.test(panneau));
  vrai('la note suit le calcul de la fenêtre', /lignesDeLaNote\(a, byId\)/.test(panneau) && /apptDuTotalXof\(a, byId\)/.test(panneau)
    && /export function lignesDeLaNote\(/.test(partage) && /const c = contexteDeLaTete\(a, byId\);/.test(partage.slice(partage.indexOf('export function lignesDeLaNote('))));
  vrai('l’acompte compté est l’acompte vérifié', /const acompte = apptDepositCreditXof\(a\);/.test(panneau) && !/a\.depositXof \?\? 0\) - /.test(panneau));
  vrai('les prix ligne à ligne seulement s’ils tombent sur le total', /const parLigne = !a\.forfait && sommeDesLignes === totalRituel;/.test(panneau));
  vrai('tout montant passe par la devise de la branche', /const money = \(n: number\) => fmtMoney\(n, currency\);/.test(panneau) && !/\d ?F['"`<]/.test(panneau) && !/'F'|" F"|' F'/.test(panneau));
  vrai('toute date dit son année', /new Intl\.DateTimeFormat\('fr-FR', \{ day: 'numeric', month: 'long', year: 'numeric'/.test(panneau));
  vrai('rien de ce qu’on touche dans le panneau ne prend un rendez-vous', /onClick=\{\(e\) => e\.stopPropagation\(\)\}/.test(panneau) && /onMouseDown=\{\(e\) => e\.stopPropagation\(\)\}/.test(panneau));
  vrai('Échap replie le panneau', /if \(e\.key === 'Escape'\) onFermer\(\);/.test(panneau));
  vrai('les mots en clair des soins', /libelleDit\(l\.label, services\)/.test(panneau) && /nomDuSoinDit\(l\.sv\)/.test(panneau));
  return res;
}

const PANNES = [
  ['la flèche pour tout le monde', 'ecran', 'const deplier = estMaitre ? null : (', 'const deplier = (false) ? null : ('],
  ['le panneau pour tout le monde', 'ecran', 'if (!a || estMaitre) return null;', 'if (!a) return null;'],
  ['Encaisser toujours offert', 'ecran', 'onEncaisser={aEncaisser(a) ? () => { setFactureOuverte(null); encaisse(a); } : undefined}', 'onEncaisser={() => { setFactureOuverte(null); encaisse(a); }}'],
  ['la flèche ouvre aussi la fiche', 'ecran', 'onClick={(e) => { e.stopPropagation(); setFactureOuverte(ouverte ? null : a.id); }}', 'onClick={() => { setFactureOuverte(ouverte ? null : a.id); }}'],
  ['la flèche se glisse', 'ecran', /(data-deplier=\{a\.id\}\s+)draggable=\{false\}/, '$1draggable'],
  ['la facture reste ouverte d’un jour à l’autre', 'ecran', 'useEffect(() => { setFactureOuverte(null); }, [anchor, view]);', ''],
  ['pas de flèche sur la carte courte', 'ecran', '{courte && deplier}', ''],
  ['le devis se lit comme la facture', 'panneau', "invoices.filter((i) => i.kind === 'facture' && i.apptId === apptId)", 'invoices.filter((i) => i.apptId === apptId)'],
  ['le reste recalculé à la main', 'panneau', '<Reste reste={invoiceResteXof(p)} money={money} />', '<Reste reste={total} money={money} />'],
  ['la note au prix du catalogue', 'panneau', 'const note = lignesDeLaNote(a, byId);', 'const note = a.serviceIds.flatMap((sid, i) => { const sv = byId.get(sid); return sv ? [{ i, sv, net: sv.priceXof }] : []; });'],
  ['l’acompte demandé déduit', 'panneau', 'const acompte = apptDepositCreditXof(a);', 'const acompte = a.depositXof ?? 0;'],
  ['des prix par ligne qui ne tombent pas sur le total', 'panneau', 'const parLigne = !a.forfait && sommeDesLignes === totalRituel;', 'const parLigne = !a.forfait;'],
  ['un montant écrit à la main', 'panneau', 'const money = (n: number) => fmtMoney(n, currency);', "const money = (n: number) => `${n} F`;"],
  ['une date sans son année', 'panneau', "{ day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }", "{ day: 'numeric', month: 'long', timeZone: 'UTC' }"],
  ['un toucher du panneau prend un rendez-vous', 'panneau', 'onClick={(e) => e.stopPropagation()}', 'onClick={() => undefined}'],
  ['Échap ne replie plus', 'panneau', "if (e.key === 'Escape') onFermer();", "if (e.key === 'Tab') onFermer();"],
  ['les soins sans leurs mots en clair', 'panneau', 'libelleDit(l.label, services)', 'l.label'],
];

if (process.argv.includes('--prouve')) {
  let crie = 0;
  for (const [nom, cle, avant, apres] of PANNES) {
    const present = avant instanceof RegExp ? avant.test(SOURCES[cle]) : SOURCES[cle].includes(avant);
    if (!present) { console.log(`ABSENT ${nom} : le texte à remplacer n’est plus dans le code`); continue; }
    const copie = { ...SOURCES, [cle]: avant instanceof RegExp ? SOURCES[cle].replace(avant, apres) : SOURCES[cle].split(avant).join(apres) };
    const echecs = juge(copie).filter((r) => !r.ok);
    if (echecs.length) { crie++; console.log(`CRIE  ${nom} -> ${echecs[0].nom}`); } else console.log(`MUET  ${nom}`);
  }
  console.log(`${crie}/${PANNES.length} pannes font crier le banc.`);
  process.exit(crie === PANNES.length ? 0 : 1);
}

const res = juge(SOURCES);
for (const r of res) console.log(`${r.ok ? 'OK   ' : 'ECHEC'} ${r.nom}`);
const ko = res.filter((r) => !r.ok).length;
console.log(ko ? `${ko} échec(s).` : `La facture dépliée tient ses règles (${res.length} contrôles).`);
process.exit(ko ? 1 : 0);
