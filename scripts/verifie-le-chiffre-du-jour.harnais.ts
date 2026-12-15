/* LE CHIFFRE DU JOUR ET CE QU'ELLE DOIT, ÉPROUVÉS — `node scripts/verifie-le-chiffre-du-jour.mjs`.

   24 octobre 2026 : « Je veux le chiffre d'affaires attendu de la journée
   dans le Carnet ou sur le tableau de bord » (au sélecteur : les deux, rituels
   et Gamme posée) ; puis « je veux voir les 2 montants, 67 000 F et 9 000 F,
   dans ce qu'elle doit » (Yéman, A. S.). La règle (clients/chiffre-du-jour-
   pur.ts), le tableau de bord, le Carnet et le bloc « Ce qu'elle doit ».
   Tout est inventé. Sortie ASCII : la console de Windows. */
import { chiffreAttenduDuJour, type RdvDuChiffre } from '../src/apps/trone/routes/clients/chiffre-du-jour-pur';
import { readFileSync } from 'node:fs';

let ko = 0;
let n = 0;
const ascii = (v: unknown): string =>
  (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${ascii(obtenu)}`}`);
  if (!ok) console.log(`       attendu ${ascii(attendu)}`);
};
const sansCommentaires = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s+/g, ' ');

/* ── La règle ─────────────────────────────────────────────────────────── */
const JOUR = '2026-10-24';
const rdv = (o: Partial<RdvDuChiffre>): RdvDuChiffre => ({ date: JOUR, status: 'confirmé', rituelXof: 50000, resteRituelXof: 50000, ...o });
dit('une journee : deux rituels, une Gamme posee ; un paye d avance, l autre a venir', {
  nombre: 2, attenduXof: 129000, rituelsXof: 120000, gammeXof: 9000, encaisseXof: 76000, resteXof: 53000,
}, chiffreAttenduDuJour([
  rdv({ rituelXof: 67000, resteRituelXof: 0, gamme: [{ id: 'p-huile', qty: 1, prixXof: 9000, regleeAt: '2026-10-24' }] }),
  rdv({ rituelXof: 53000, resteRituelXof: 53000 }),
], JOUR));
dit('les annules et les autres jours ne comptent pas', { nombre: 1, attenduXof: 50000, rituelsXof: 50000, gammeXof: 0, encaisseXof: 0, resteXof: 50000 },
  chiffreAttenduDuJour([rdv({}), rdv({ status: 'annulé' }), rdv({ date: '2026-10-25' })], JOUR));
dit('une Gamme a regler reste a encaisser ; un acompte deja recu se lit dans le reste du rituel', { nombre: 1, attenduXof: 64000, rituelsXof: 50000, gammeXof: 14000, encaisseXof: 20000, resteXof: 44000 },
  chiffreAttenduDuJour([rdv({ resteRituelXof: 30000, gamme: [{ id: 'p-brume', qty: 2, prixXof: 7000 }] })], JOUR));
dit('un honore impaye compte, un reste plus grand que le rituel ne deborde pas', [50000, 50000],
  (() => { const j = chiffreAttenduDuJour([rdv({ status: 'honoré', resteRituelXof: 90000 })], JOUR); return [j.attenduXof, j.resteXof]; })());
dit('une journee vide : zero partout', { nombre: 0, attenduXof: 0, rituelsXof: 0, gammeXof: 0, encaisseXof: 0, resteXof: 0 }, chiffreAttenduDuJour([], JOUR));

/* ── Les écrans ──────────────────────────────────────────────────────── */
const tableau = sansCommentaires('src/apps/trone/routes/pilotage/Dashboard.tsx');
/* 5 novembre 2026 (tableau de bord en quatre bandes) : au pied d'« Aujourd'hui »,
   « Attendu » s'ouvre sur les rendez-vous du jour. */
/* 25 novembre 2026 : la carte se lit jour par jour (« permets-moi de retourner
   à la journée d'hier »). Le pied compte le jour REGARDÉ, aujourd'hui par
   défaut, et la fenêtre de l'attendu dit ce jour-là. */
dit('le tableau de bord le dit au pied de la carte, sur les rendez-vous du jour regarde', [true, true, true], [
  tableau.includes('const jourDuChiffre = chiffreAttenduDuJour(jourRows.map((a) => ({ date: a.date, status: a.status, rituelXof: apptNetXof(a, byId), resteRituelXof: apptDueXof(a, byId), gamme: a.gamme, })), jourVu);'),
  tableau.includes('title: `Attendu ${leJourDit(jourVu, today)}`,') && tableau.includes('const jourVu = jourChoisi ?? today;'),
  tableau.includes('Attendu <b>{fmt(jourDuChiffre.attenduXof)}</b>')]);
const carnet = sansCommentaires('src/apps/trone/routes/clients/Carnet.tsx');
/* 26 octobre 2026 : la tuile interroge le jour choisi (aujourd'hui par défaut), même calcul. */
dit('le Carnet en fait une tuile, avec le meme calcul, aujourd hui par defaut', [true, true, true], [
  carnet.includes('jour: chiffreAttenduDuJour(vivants.map((a) => ({ date: a.date, status: a.status, rituelXof: apptNetXof(a, byId), resteRituelXof: apptDueXof(a, byId), gamme: a.gamme, })), jourVu),'),
  carnet.includes('const [jourVu, setJourVu] = useState(() => todayISO());'),
  carnet.includes("Attendu · {['aujourd’hui', 'demain', 'hier'].includes(jourDeLaTuile) ? jourDeLaTuile : 'ce jour'} ›")]);
/* LA FENÊTRE « ENCAISSER LE RITUEL » EST RETIRÉE (Portes, V7, 15 décembre
   2026) : « Ce qu'elle doit » se lit dans la vente. Un rituel qui a sa pièce
   montre ses lignes, la Gamme d'avant comprise, et « Déjà reçu » en clair ;
   la Gamme encore à régler arrive au ticket, celle qui est réglée
   (`regleeAt`) ne se redemande pas. */
const rituel = sansCommentaires('src/apps/trone/routes/clients/actions.tsx');
const vente = sansCommentaires('src/apps/trone/routes/vente/Caisse.tsx');
dit('« Ce qu elle doit » se lit dans la vente : ses lignes, la Gamme d avant, la Gamme a regler au ticket', [true, true, false], [
  vente.includes('{rituelFige.vue.lines.filter((l) => !estLigneDeFraisDeCarte(l)).map((l) => ('),
  vente.includes('if (l.regleeAt) continue;'),
  rituel.includes('gammeDuRdvXof')]);
dit('... deja recu dit l argent d avant, le reste ce qu il en reste', [true, true], [
  vente.includes('data-caisse="deja-recu"'),
  vente.includes('<span>{fmtMoney(rituelFige.resteXof, currency)}</span>')]);

/* ── Les tuiles s'ouvrent (24 octobre 2026, « rendre cliquables les attendus ») ── */
dit('les trois tuiles du Carnet sont des boutons qui ouvrent leur detail', [true, true, true, true], [
  carnet.includes('onClick={ouvreLaCreance}'), carnet.includes('onClick={ouvreLeJour}'), carnet.includes('onClick={ouvreLAvenir}'),
  carnet.includes('{detail && <DrillModal drill={detail} onClose={() => setDetail(null)} />}')]);
dit('... chaque detail porte le total de sa tuile, et une ligne ouvre son rendez-vous', [true, true, true, true], [
  carnet.includes('total: totaux.creanceXof,'), carnet.includes('total: totaux.jour.attenduXof,'), carnet.includes('total: totaux.avenirXof,'),
  carnet.includes('const ouvreLeRdv = (a: Appointment) => () => { setDetail(null); setModal({ appt: a }); };')]);
dit('le tableau de bord ouvre aussi « Attendu aujourd hui » sur ses rendez-vous', [true, true], [
  tableau.includes('<button type="button" onClick={openAttendu}'),
  tableau.includes('total: jourDuChiffre.attenduXof,')]);

console.log(`\n${n - ko}/${n} epreuves : le chiffre du jour et ce qu elle doit.`);
if (ko) console.log(`${ko} ECHEC(S).`);
