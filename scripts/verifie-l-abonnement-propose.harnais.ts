/* L'ABONNEMENT PROPOSÉ, ÉPROUVÉ — 25 décembre 2026 (mission Opale, choix O08,
   première option : brouillon, formule existante d'abord, la direction
   valide, puis il part). Aucun nom de cliente : des identifiants. */
import {
  FENETRE_DE_L_HISTORIQUE_JOURS, SILENCE_APRES_ECART_JOURS, SILENCE_APRES_PROPOSITION_JOURS, VENUES_MINIMUM,
  brouillonsDAbonnement, cleDeLEcart, cleDeLaProposition, faitsDuBrouillon, messageDuBrouillon, taitEncore, type VenueLue,
} from '../src/shared/abonnement-propose-pur';
import type { Plan } from '../src/shared/abonnements';
import { readFileSync } from 'node:fs';

let ko = 0;
let n = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const lisse = (v: unknown) => JSON.stringify(v)?.replace(/[\u00a0\u202f]/g, ' ');
  const ok = lisse(attendu) === lisse(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom}${ok ? '' : ` → ${JSON.stringify(obtenu)}\n       attendu ${JSON.stringify(attendu)}`}`);
};
const vrai = (nom: string, v: boolean) => dit(nom, true, v);

const AUJ = '2026-12-25';
const plan = (o: Partial<Plan> & { id: string }): Plan => ({ name: `Formule ${o.id}`, tag: '', priceXof: 30_000, line: '', perks: [], popular: false, included: [{ serviceId: 's1', qty: 2 }], ...o });
const plans: Plan[] = [
  plan({ id: 'p1' }),
  plan({ id: 'p2', priceXof: 20_000, included: [{ serviceId: 's2', qty: 1 }] }),
  plan({ id: 'pack', mode: 'pack', priceXof: 100_000, included: [{ serviceId: 's1', qty: 6 }] }),
  plan({ id: 'fermee', fermee: true, priceXof: 1_000 }),
  plan({ id: 'vide', included: [] }),
];
const venue = (o: Partial<VenueLue> & { clientId: string; date: string }): VenueLue => ({ status: 'honoré', serviceIds: ['s1'], prixXof: 45_000, ...o });
/* c1 : quatre venues à 45 000 F pour s1 → 180 000 F ; p1 aurait coûté 90 000 F sur trois mois : 90 000 F de moins. */
const venuesC1 = ['2026-12-20', '2026-11-28', '2026-11-05', '2026-10-10'].map((date) => venue({ clientId: 'c1', date }));
const base = { aujourdhui: AUJ, plans, abonnees: new Set<string>() };

/* ── ① QUI REÇOIT UN BROUILLON ────────────────────────────────────────── */
{
  const b = brouillonsDAbonnement({ ...base, venues: venuesC1 });
  dit('quatre venues pour s1 : un brouillon, la formule p1, 90 000 F de moins', [1, 'p1', 90_000, 4, 180_000, 90_000], [b.length, b[0]?.plan.id, b[0]?.economieXof, b[0]?.venues, b[0]?.depenseXof, b[0]?.auraitCouteXof]);
  dit('la référence et les clés du dossier', ['enc:abonnement:c1:p1', 'abonnement-propose:c1:p1', 'abonnement-ecarte:c1'], [b[0]?.reference, b[0]?.clePropose, b[0]?.cleEcarte]);
  dit('la dernière venue comptée', '2026-12-20', b[0]?.derniereVenue);
  dit('deux venues seulement : rien (minimum trois)', 0, brouillonsDAbonnement({ ...base, venues: venuesC1.slice(0, 2) }).length);
  dit('le minimum est trois', 3, VENUES_MINIMUM);
  dit('une abonnée qui a déjà une formule : rien', 0, brouillonsDAbonnement({ ...base, venues: venuesC1, abonnees: new Set(['c1']) }).length);
  dit('des venues non honorées ne comptent pas', 0, brouillonsDAbonnement({ ...base, venues: venuesC1.map((v) => ({ ...v, status: 'confirmé' })) }).length);
  dit('des venues hors de la fenêtre de 92 jours ne comptent pas', 0, brouillonsDAbonnement({ ...base, venues: venuesC1.map((v) => ({ ...v, date: '2026-08-01' })) }).length);
  dit('la fenêtre est de 92 jours', 92, FENETRE_DE_L_HISTORIQUE_JOURS);
  dit('une venue sans prestation ne compte pas', 0, brouillonsDAbonnement({ ...base, venues: venuesC1.map((v) => ({ ...v, serviceIds: [] })) }).length);
  dit('une venue à venir ne compte pas', 0, brouillonsDAbonnement({ ...base, venues: venuesC1.map((v) => ({ ...v, date: '2027-01-10' })) }).length);
  dit('sans économie réelle (venues à 20 000 F), rien', 0, brouillonsDAbonnement({ ...base, venues: venuesC1.map((v) => ({ ...v, prixXof: 20_000 })) }).length);
  dit('une formule fermée ne se propose pas, même moins chère', 'p1', brouillonsDAbonnement({ ...base, venues: venuesC1 })[0]?.plan.id);
  dit('un pack ne se propose pas', 0, brouillonsDAbonnement({ ...base, plans: [plans[2]], venues: venuesC1 }).length);
  dit('sans formule ouverte, rien', 0, brouillonsDAbonnement({ ...base, plans: [plans[3], plans[4]], venues: venuesC1 }).length);
  dit('une prestation hors de la formule : les venues qui la portent ne comptent pas', 0, brouillonsDAbonnement({ ...base, venues: venuesC1.map((v) => ({ ...v, serviceIds: ['s1', 's9'] })) }).length);
  /* Trois venues couvertes sur quatre : le brouillon compte les trois. */
  const troisSurQuatre = brouillonsDAbonnement({ ...base, venues: [...venuesC1.slice(0, 3), venue({ clientId: 'c1', date: '2026-10-01', serviceIds: ['s9'] })] });
  dit('trois venues couvertes sur quatre : trois comptées', 3, troisSurQuatre[0]?.venues);
  /* Deux clientes : la plus grande économie d'abord. */
  const venuesC2 = ['2026-12-18', '2026-11-20', '2026-10-22'].map((date) => venue({ clientId: 'c2', date, serviceIds: ['s2'], prixXof: 30_000 }));
  const deux = brouillonsDAbonnement({ ...base, venues: [...venuesC2, ...venuesC1] });
  dit('deux clientes, la plus grande économie d abord', ['c1', 'c2'], deux.map((b) => b.clientId));
  dit('c2 reçoit p2 (30 000 F de moins)', ['p2', 30_000], [deux[1]?.plan.id, deux[1]?.economieXof]);
  dit('les prestations vues, les plus fréquentes d abord', ['s1'], deux[0]?.serviceIds);
}

/* ── ② LE SILENCE APRÈS UNE PROPOSITION OU UN ÉCART ───────────────────── */
{
  const propose = { cle: cleDeLaProposition('c1', 'p1'), le: '2026-11-01T10:00:00.000Z' };
  dit('proposée il y a 54 jours : elle se tait (90 jours)', 0, brouillonsDAbonnement({ ...base, venues: venuesC1, decisions: [propose] }).length);
  dit('proposée il y a 100 jours : elle revient', 1, brouillonsDAbonnement({ ...base, venues: venuesC1, decisions: [{ ...propose, le: '2026-09-15T10:00:00.000Z' }] }).length);
  dit('écartée il y a 100 jours : elle se tait encore (180 jours)', 0, brouillonsDAbonnement({ ...base, venues: venuesC1, decisions: [{ cle: cleDeLEcart('c1'), le: '2026-09-15T10:00:00.000Z' }] }).length);
  dit('écartée il y a 200 jours : elle revient', 1, brouillonsDAbonnement({ ...base, venues: venuesC1, decisions: [{ cle: cleDeLEcart('c1'), le: '2026-06-01T10:00:00.000Z' }] }).length);
  dit('une clé sans date tait pour toujours', true, taitEncore([{ cle: 'x' }], 'x', AUJ, 1));
  dit('une autre formule proposée ne tait pas celle-ci', 1, brouillonsDAbonnement({ ...base, venues: venuesC1, decisions: [{ cle: cleDeLaProposition('c1', 'p2'), le: '2026-12-01T10:00:00.000Z' }] }).length);
  dit('les silences : 90 et 180 jours', [90, 180], [SILENCE_APRES_PROPOSITION_JOURS, SILENCE_APRES_ECART_JOURS]);
}

/* ── ③ CE QUE LA CARTE DIT, ET LE MESSAGE ─────────────────────────────── */
{
  const b = brouillonsDAbonnement({ ...base, venues: venuesC1 })[0];
  const nomDe = (id: string) => (id === 's1' ? 'Soin profond' : undefined);
  const faits = faitsDuBrouillon(b, nomDe).map((t) => t.replace(/[\u00a0\u202f]/g, ' '));
  dit('trois faits : les venues, ce qu elle a payé contre la formule, l économie', 3, faits.length);
  vrai('le premier fait dit les venues et le soin', faits[0].includes('4 venues en 3 mois') && faits[0].includes('Soin profond'));
  vrai('le deuxième dit 180 000 F payés et 90 000 F pour la formule à 30 000 F par mois', faits[1].includes('180 000 F') && faits[1].includes('90 000 F') && faits[1].includes('30 000 F par mois'));
  vrai('le troisième dit 90 000 F de moins et une formule existante', faits[2].includes('90 000 F de moins') && faits[2].includes('existante'));
  const m = messageDuBrouillon(b, { nomDe, lienCouronne: 'https://exemple/couronne/' }).replace(/[\u00a0\u202f]/g, ' ');
  vrai('le message garde {prénom} à poser', m.startsWith('Bonjour {prénom}.'));
  vrai('le message dit les venues, le soin, la formule, son prix, l économie', m.includes('4 fois') && m.includes('pour Soin profond') && m.includes('« Formule p1 »') && m.includes('30 000 F par mois') && m.includes('garder 90 000 F'));
  vrai('le message demande un simple oui et donne Ma Couronne', m.includes('répondez simplement oui') && m.includes('https://exemple/couronne/'));
  vrai('la devise n est pas dans le message pur (signeLeMessage la pose)', !m.includes('mi ny'));
  vrai('sans lien, pas de phrase Ma Couronne', !messageDuBrouillon(b, { nomDe }).includes('Ma Couronne'));
  vrai('aucun nom de cliente : le message ne connaît que {prénom}', !m.includes('c1'));
}

/* ── ④ LE TRÔNE, LU DANS SA SOURCE ────────────────────────────────────── */
{
  const prise = readFileSync('src/apps/trone/routes/finances/useLeBureauDOpale.ts', 'utf8');
  vrai('le brouillon est un dossier prêt sans geste sûr', prise.includes("boite: 'pret', priorite:") && prise.includes("genre: 'abonnement'") && !/genre: 'abonnement'[\s\S]{0,900}gesteSur:/.test(prise));
  vrai('la direction seule le voit', prise.includes('if (direction) {') && prise.indexOf('if (direction) {') < prise.indexOf('brouillonsDAbonnement({'));
  vrai('une abonnée qui a une formule est écartée par le relevé', prise.includes('releveDeLAbonnee({ jour: aujourdhui, clientId: c.id, subs, plans') && prise.includes('abonnees.add(c.id)'));
  const gestes = readFileSync('src/apps/trone/routes/finances/useGestesDuBureau.ts', 'utf8');
  vrai('la proposition part par la salle d attente, au nom de Perle, sans se répéter', gestes.includes("agent: 'perle', mode: 'seul'") && gestes.includes("repeter: 'jamais'") && gestes.includes('programmeLesLignes(lignes);'));
  vrai('la devise est posée par signeLeMessage', gestes.includes(', Date.now(), signeLeMessage);'));
  vrai('la clé se tranche et le journal le note', gestes.includes('tranche({ branchId: branch.id, cle: b.clePropose, par: moi') && gestes.includes('noteLeFaitDuBureau(d.reference, `Formule « ${b.plan.name} » proposée'));
  vrai('« pas pour elle » tranche la clé de l écart', gestes.includes('tranche({ branchId: branch.id, cle: b.cleEcarte, par: moi'));
  vrai('la direction seule propose ou écarte', (gestes.match(/me\?\.role !== 'souverain' && me\?\.role !== 'gerant'/g) ?? []).length === 2);
  vrai('sans numéro, rien ne part', gestes.includes("if (!numero) return { reference: d.reference, ok: false, dit: 'Pas de numéro WhatsApp sur sa fiche : rien ne part.' };"));
  const panneau = readFileSync('src/apps/trone/routes/finances/BureauDOpale.tsx', 'utf8');
  vrai('la carte porte les deux boutons et le message à lire', panneau.includes('data-bo="proposer-la-formule"') && panneau.includes('data-bo="pas-pour-elle"') && panneau.includes('data-bo="message-du-brouillon"'));
  const serveur = readFileSync('supabase/functions/cloture-du-jour/index.ts', 'utf8');
  vrai('le serveur ne propose jamais une formule', !serveur.includes('brouillonsDAbonnement') && !serveur.includes('abonnement-propose'));
  const pur = readFileSync('src/shared/bureau-d-opale-pur.ts', 'utf8');
  vrai('le genre « abonnement » existe sur le dossier', pur.includes("genre: 'rendez-vous' | 'piece' | 'collecte' | 'devis' | 'abonnement';"));
}

console.log(`\n${n - ko}/${n} épreuves : l'abonnement proposé, brouillon validé.`);
if (ko) { console.log('IL Y A DES ÉCHECS.'); process.exit(1); }
console.log('\nTOUT EST VERT.');
