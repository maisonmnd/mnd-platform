// @ts-nocheck
/* LA LISTE PERDUE, REJOUÉE (27 décembre 2026).

   Le 22 décembre, un poste qui avait perdu sa liste de clientes a réécrit
   281 fiches à vide : la base rendait « zéro ligne » sans erreur, et le Trône
   l'a lu comme « inconnue ». On rejoue la scène avec la vraie synchronisation
   et un faux serveur. Toutes les fiches sont inventées. */
import './verifie-la-liste-perdue.avant';
import { faux, annonceLaSession, supabase } from './faux-supabase';
import { clientsStore } from '../src/shared/clients';
import { appointmentsStore } from '../src/shared/agenda';
import '../src/shared/finance';
import { laPorteARepondu } from 'auth-vrai';
import { useReconcileClients } from '../src/apps/trone/shell/useReconcileClients';

const combien = Number(process.env.LISTE_COMBIEN);
const perdue = process.env.LISTE_PERDUE === '1';

/* La session non reconnue : la lecture des fiches rend zéro ligne, SANS erreur. */
let anonyme = false;
supabase.rpc = async () => ({ data: [], error: null });
const vrai = supabase.from;
supabase.from = (t) => {
  const r = vrai(t);
  if (!anonyme) return r;
  const vide = () => { r.then = (ok, ko) => new Promise((f) => setTimeout(() => f({ data: [], error: null }), 1)).then(ok, ko); };
  const non = () => { r.then = (ok, ko) => new Promise((f) => setTimeout(() => f({ data: null, error: { message: 'TypeError: Failed to fetch' } }), 1)).then(ok, ko); };
  const choix = r.select.bind(r); r.select = (c) => { choix(c); if (t === 'clients') vide(); return r; };
  const pose = r.upsert.bind(r); r.upsert = (x) => { pose(x); non(); return r; };
  return r;
};

const hier = new Date(Date.now() - 864e5).toISOString();
const met = (t, l) => faux.base.set(t, new Map(l.map((d) => [d.id, { id: d.id, branch_id: 'b', data: d, updated_at: hier }])));
const fiches = Array.from({ length: combien }, (_, i) => ({
  id: `c${i}`, branchId: 'b', name: `Essai ${i}`, phone: `+2290000000${i}`, city: 'Cotonou', persona: 'p-x', since: '2026-09-01', segments: [], priceCoef: 1, loyaltyPoints: 0,
}));
const rdv = fiches.map((f) => ({ id: `r-${f.id}`, branchId: 'b', clientId: f.id, clientName: f.name, date: '2025-03-10', time: '10:00', status: 'honoré', serviceIds: [], durationMin: 60 }));
/* L'orpheline, une vraie : son rendez-vous existe, sa fiche nulle part. */
if (!perdue) rdv.push({ ...rdv[0], id: 'r-orpheline', clientId: 'orpheline', clientName: 'Essai orpheline' });
met('clients', fiches); met('appointments', rdv); met('invoices', []);

const attend = (ms) => new Promise((r) => setTimeout(r, ms));
laPorteARepondu();
await attend(900);
const lues = clientsStore.get().length;
if (perdue) {
  anonyme = true;
  annonceLaSession('TOKEN_REFRESHED');
  await attend(700);
}
const avant = clientsStore.get().length;
useReconcileClients();
await attend(700);
anonyme = false;
annonceLaSession('TOKEN_REFRESHED');
await attend(2500);
const serveur = [...faux.base.get('clients').values()].map((l) => l.data);
console.log('RENDU ' + JSON.stringify({
  lues, rdv: appointmentsStore.get().length, avant,
  telephones: serveur.filter((c) => c.phone).length, total: serveur.length,
  orpheline: serveur.some((c) => c.id === 'orpheline'),
}));
process.exit(0);
