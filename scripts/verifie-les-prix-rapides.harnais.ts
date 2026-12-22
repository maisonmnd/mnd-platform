/* LES PRIX, TOUT DE SUITE, ÉPROUVÉS. Des prestations inventées, jamais une cliente. */
import { readFileSync } from 'node:fs';
import type { Service } from '../src/shared/catalog';
import type { Client } from '../src/shared/clients';
import { MODEL_BANDS_SEED, personalPriceXof, pricingOf } from '../src/shared/pricing';
import {
  ceQuiManque, devisDepuisLesPrix, exact, messageDesPrix, montantFerme, rayonsDe, reponsePour, resumeDuTableau, totalPour, trancheDite, tranchesDe, valeurDite, type Faits, type Maison,
} from '../src/shared/prix-rapide';

let ko = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom}${ok ? '' : ` → ${JSON.stringify(obtenu)}\n       attendu ${JSON.stringify(attendu)}`}`);
};
const S = (id: string, x: Partial<Service>): Service => ({ id, categoryId: 'c1', name: id, palier: 'Fondation', priceXof: 10_000, durationMin: 60, hidePrice: false, sessions: 1, order: 1, scalesWithModel: false, ...x } as Service);
const fixe = S('fixe', {});
const calibre = S('calibre', { tarifMode: 'calibre', priceFloors: { 'cal-jumbo': 20_000, 'cal-medium': 20_000, 'cal-mini': 25_000, 'cal-micro': 30_000, 'cal-nano': 30_000, 'cal-pico': 40_000, 'cal-galaxy': 50_000 } });
const long = S('long', { prixParLongueur: { court: 5_000, 'mi-long': 7_000, long: 9_000 } });
const lock = S('lock', { tarifMode: 'lock', ratePerLock: 100 });
const deux = S('deux', { tarifLockParLongueur: { court: 100, 'mi-long': 200, long: 300 }, prixParLongueur: { court: 8_000, 'mi-long': 9_000, long: 10_000 }, auDelaDesLocks: { seuil: 200, tarifParLongueur: { court: 50, 'mi-long': 60, long: 70 } } });
const jumbo = S('jumbo', { bandId: 'cal-jumbo', priceXof: 60_000 });
const palier = S('palier', { priceXof: 25_000, paliersDeLocks: [{ auDela: 240, prixXof: 30_000 }] });
const modele = S('modele', { scalesWithModel: true });
const devis = S('devis', { priceMode: 'devis', priceXof: 0 });
const variable = S('variable', { priceMode: 'variable', priceXof: 15_000 });
const zero = S('zero', { priceXof: 0 });
const geste = S('geste', { priceXof: 8_000, offertAvec: { serviceIds: ['fixe'], bandIds: [], pct: 50 } });
const forfait = S('forfait', { priceXof: 0, forfaitRemisePct: 10, includes: [{ serviceId: 'calibre' }, { serviceId: 'fixe' }] as never });
const services = [fixe, calibre, long, lock, deux, jumbo, palier, modele, devis, variable, zero, geste, forfait];
const m: Maison = { services, produits: [], cats: [{ id: 'c1', fon: 'X', label: 'x', enabled: true, order: 1, maison: 'atelier' } as never], bands: MODEL_BANDS_SEED, sets: {} };
const F = (n: number) => `${n} F`;
const vu = (sv: Service, f: Faits = {}) => { const r = reponsePour(m, f, sv); return r.tableau ? r.tableau.lignes.map((l) => `${l.tranche ? trancheDite(l.tranche) : '*'} = ${l.valeurs.map((v) => valeurDite(v, F)).join(' | ')}`) : r.etat; };

dit('un prix fixe se dit sans rien demander', ['* = 10000 F'], vu(fixe));
dit('le calibre : les tranches de même prix réunies', ['jusqu’à 150 locks = 20000 F', 'de 151 à 250 locks = 25000 F', 'de 251 à 450 locks = 30000 F', 'de 451 à 550 locks = 40000 F', 'plus de 550 locks = 50000 F'], vu(calibre));
dit('le calibre, son compte donné : un seul prix', ['300 locks = 30000 F'], vu(calibre, { locks: exact(300) }));
dit('la longueur : trois prix, pas de tranche', ['* = 5000 F | 7000 F | 9000 F'], vu(long));
dit('la longueur donnée : un seul prix', ['* = 7000 F'], vu(long, { longueur: 'mi-long' }));
dit('au lock : deux bornes par tranche, le haut seul pour la première, « dès » pour la dernière',
  ['jusqu’à 80 locks = jusqu’à 8000 F', 'de 81 à 150 locks = de 8100 F à 15000 F', 'de 151 à 250 locks = de 15100 F à 25000 F', 'de 251 à 350 locks = de 25100 F à 35000 F', 'de 351 à 450 locks = de 35100 F à 45000 F', 'de 451 à 550 locks = de 45100 F à 55000 F', 'plus de 550 locks = dès 55100 F'], vu(lock));
dit('au lock, une tranche choisie', ['de 151 à 250 locks = de 15100 F à 25000 F'], vu(lock, { locks: { min: 151, max: 250 } }));
dit('au lock et à la longueur, le plancher tient', ['60 locks = 8000 F | 12000 F | 18000 F'], vu(deux, { locks: exact(60) }));
dit('la création par tranches passe au tarif fin', ['300 locks = 46000 F'], vu(deux, { locks: exact(300), longueur: 'mi-long' }));
dit('un calibre unique ne paraît que là où il existe', ['jusqu’à 80 locks = 60000 F'], vu(jumbo));
dit('hors de son calibre', 'hors', vu(jumbo, { locks: exact(200) }));
dit('la marche des locks coupe à sa borne, pas à celle du calibre', ['jusqu’à 240 locks = 25000 F', 'plus de 240 locks = 30000 F'], vu(palier));
dit('une tranche à cheval sur la marche dit les deux prix', ['de 151 à 250 locks = de 25000 F à 30000 F'], vu(palier, { locks: { min: 151, max: 250 } }));
dit('sur devis, aucun montant', 'devis', vu(devis));
dit('prix variable : « dès »', ['* = dès 15000 F'], vu(variable));
dit('sans prix au Catalogue : jamais « 0 F »', 'sans', vu(zero));
dit('le forfait suit ses prestations', ['300 locks = 36000 F'], vu(forfait, { locks: exact(300) }));

/* LE JUGE EST CELUI DE LA CAISSE : toutes les prestations, tous les comptages, les trois longueurs. */
let compares = 0; let ecarts = 0;
for (const sv of services) for (const n of [1, 60, 80, 81, 150, 151, 240, 241, 350, 351, 600, 900]) for (const longueur of ['court', 'mi-long', 'long'] as const) {
  const r = reponsePour(m, { locks: exact(n), longueur }, sv);
  if (r.etat !== 'prix' || sv === variable) continue;
  compares++;
  if (montantFerme(r.tableau) !== personalPriceXof(sv, pricingOf({ lockCount: n, longueur } as Client, MODEL_BANDS_SEED, {}, m.cats), services, [])) ecarts++;
}
dit('le prix dit est celui de la Caisse', [true, 0], [compares > 300, ecarts]);

const elle = { priceCoef: 0.5, prixFixes: { fixe: 4_000, jumbo: 45_000 } } as unknown as Client;
dit('son prix convenu passe avant tout', [4_000, true], [montantFerme(reponsePour(m, { cliente: elle }, fixe).tableau), reponsePour(m, { cliente: elle }, fixe).convenu]);
dit('son Juste Prix compte', 15_000, montantFerme(reponsePour(m, { cliente: elle, locks: exact(300) }, calibre).tableau));
dit('la marge de calibre accordée compte', [40_000, 30_000], [undefined, true].map((margeCalibre) => montantFerme(reponsePour(m, { cliente: { margeCalibre } as Client, locks: exact(460) }, calibre).tableau)));

const t = (l: Service[], f: Faits = {}) => totalPour(m, f, l);
dit('le total additionne', 40_000, montantFerme(t([fixe, calibre], { locks: exact(300) }).tableau));
dit('le geste de la Maison est déduit dans le total', [14_000, 8_000], [montantFerme(t([fixe, geste]).tableau), montantFerme(t([geste]).tableau)]);
dit('sur devis et hors calibre restent à part, jamais comptés pour zéro', [10_000, ['devis', 'jumbo']], ((x) => [montantFerme(x.tableau), x.aPart.map((r) => r.sv.id)])(t([fixe, devis, jumbo], { locks: exact(300) })));
dit('un prix variable rend le total « dès »', 'dès 25000 F', resumeDuTableau(t([fixe, variable]).tableau!, F));
dit('ce qui manque', ['', 'son nombre de locks', 'sa longueur', 'son nombre de locks et sa longueur', '', 'son nombre de locks'],
  [ceQuiManque(t([fixe]).tableau, {}), ceQuiManque(t([calibre]).tableau, {}), ceQuiManque(t([long]).tableau, {}), ceQuiManque(t([calibre, long]).tableau, {}), ceQuiManque(t([variable]).tableau, {}),
    ceQuiManque(t([lock], { locks: { min: 551, max: null } }).tableau, { locks: { min: 551, max: null } })]);

dit('le devis reprend le total affiché, au franc près', [14_000, [10_000, 8_000], [0, 50]], ((d) => [d?.totalXof, d?.lignes.map((l) => l.unitXof), d?.lignes.map((l) => l.gestePct)])(devisDepuisLesPrix(m, {}, [fixe, geste])));
dit('pas de devis à deux bornes', null, devisDepuisLesPrix(m, {}, [calibre]));
dit('pas de devis hors de son calibre', null, devisDepuisLesPrix(m, { locks: exact(300) }, [jumbo]));
dit('une tranche au prix unique suffit au devis', 25_000, devisDepuisLesPrix(m, { locks: { min: 151, max: 250 } }, [calibre])?.totalXof);
dit('les locks s’écrivent sur la ligne au lock', [[30_000, 300]], devisDepuisLesPrix(m, { locks: exact(300) }, [lock])?.lignes.map((l) => [l.unitXof, l.locks]));

const nom = (s: Service) => s.name;
dit('le message dit le modèle, jamais le compte précis', 'Bonjour, voici nos prix (Micro, de 251 à 350 locks) :\n\nfixe : 10000 F\ncalibre : 30000 F\n\nTotal : 40000 F', messageDesPrix(m, { locks: exact(300) }, [fixe, calibre], F, nom));
dit('le message, longueur inconnue', 'Bonjour, voici nos prix :\n\nlong : court 5000 F, mi-long 7000 F, long ou haute densité 9000 F\n\nPour un prix exact, dites-nous votre longueur.', messageDesPrix(m, {}, [long], F, nom));
dit('le message ne montre jamais une prestation sans prix', '', messageDesPrix(m, {}, [zero], F, nom));
dit('les boutons suivent le barème de la Maison', ['Jumbo jusqu’à 80 locks', 'Galaxy plus de 550 locks'], ((l) => [l[0], l[6]].map((x) => `${x.nom} ${trancheDite(x.tranche)}`))(tranchesDe(MODEL_BANDS_SEED)));

/* L'ORDRE DU CATALOGUE : les mondes, les ateliers, chacun suivi de ses familles ; dedans, l'ordre saisi. */
const C = (id: string, order: number, x = {}) => ({ id, fon: id, label: id, enabled: true, order, ...x }) as never;
const arbre = [C('studio', 1, { maison: 'studio' }), C('lavage', 2), C('vie', 3, { maison: 'atelier' }), C('reprise', 1, { parentId: 'vie' }), C('naissance', 1, { maison: 'atelier' }), C('vide', 0, { maison: 'atelier' })];
const melange = [S('perdue', { categoryId: 'xx' }), S('tresse', { categoryId: 'studio' }), S('lavage-2', { categoryId: 'lavage', order: 2 }), S('reprise-1', { categoryId: 'reprise' }), S('lavage-1', { categoryId: 'lavage', order: 1 }), S('entretien', { categoryId: 'vie' }), S('creation', { categoryId: 'naissance' })];
const rayons = rayonsDe(arbre, melange);
dit('la liste suit le Catalogue, catégorie par catégorie, sans rien perdre', ['naissance: creation', 'vie: entretien', 'reprise: reprise-1', 'lavage: lavage-1,lavage-2', 'studio: tresse', '-: perdue'], rayons.map((r) => `${r.cat?.id ?? '-'}: ${r.services.map((s) => s.id).join(',')}`));
dit('une famille nomme son atelier', 'vie', rayons[2].parent?.id);

const lit = (f: string) => readFileSync(new URL(f, `file://${process.cwd()}/`), 'utf8');
dit('branché : la barre du haut, la garde des montants, le devis', [true, true, true], [
  lit('src/apps/trone/shell/Shell.tsx').includes('<PrixRapide />'), lit('src/apps/trone/shell/PrixRapide.tsx').includes('!voitLesPrix(staff.role, mesDomaines)'),
  lit('src/apps/trone/routes/vente/Factures.tsx').includes('ouvrirLeBrouillonDuDevis((lieuDeLAdresse.state as { prix: BrouillonDuDevis }).prix)')]);

console.log(ko ? `\n${ko} échec(s).` : '\nLes prix rapides : tout tient.');
process.exitCode = ko ? 1 : 0;
