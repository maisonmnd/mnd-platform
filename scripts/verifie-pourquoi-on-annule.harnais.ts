/* POURQUOI ON ANNULE, ÉPROUVÉ — `node scripts/verifie-pourquoi-on-annule.mjs`.

   1er décembre 2026, audit du Trône B4 (« construis ») : un motif en un
   toucher partout où l'équipe annule (elle, la Maison, absente, reportée),
   écrit avec l'instant et la main ; le risque d'absence qui ne compte que
   les vraies absences ; le Bilan (taux, motifs, francs perdus, mois
   d'avant) ; l'acompte proposé d'office après deux absences, son taux à
   la direction. Le banc rejoue les règles pures, le geste sur le magasin,
   et lit les écrans et la fonction de la visio. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import {
  GESTE_DIT, MOTIFS, NOM_DU_MOTIF, absencesDe, acompteApresAbsences, acompteDuPanier, annulationsDuMois, debutDeLaFenetre,
  estUneAbsence, marquesDuMotif, marquesDuMotifApresCoup, marquesDuRetablissement, motifDeLAnnulation, motifsPossibles, pctAvecLesAbsences,
  reglageDesAbsences, retourAvantLeMotif, tauxDit, type RdvDuBilan,
} from '../src/shared/annulations-pur';
import { historiqueParCliente, risqueDAbsence, signauxDuRdv, type RdvLu } from '../src/apps/trone/routes/clients/carnet-intelligent-pur';
import { defaisLeMotif, ditLeMotifApresCoup, ecrisLeMotif } from '../src/apps/trone/routes/clients/pourquoi-annuler';
import { appointmentsStore, type Appointment } from '../src/shared/agenda';
import { depositForServices, settingsStore } from '../src/shared/settings';

let ko = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom} -> ${JSON.stringify(obtenu)}`);
  if (!ok) console.log(`       attendu ${JSON.stringify(attendu)}`);
};
const lit = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const contient = (nom: string, texte: string, morceau: string | RegExp) =>
  dit(nom, true, typeof morceau === 'string' ? texte.includes(morceau) : morceau.test(texte));

/* Le 1er décembre 2026 à 14 h 00 à Cotonou (13 h 00 UTC). */
const MAINTENANT = Date.parse('2026-12-01T13:00:00.000Z');
const AUJ = '2026-12-01';

/* ── 1. Le motif, lu sur les marques de la Maison ── */
{
  const base = { status: 'annulé' };
  dit('un rendez-vous vivant n a pas de motif', null, motifDeLAnnulation({ status: 'confirmé', annuleePar: 'cliente' }));
  dit('elle a annule (Ma Couronne, le comptoir)', 'elle', motifDeLAnnulation({ ...base, annuleePar: 'cliente' }));
  dit('la Maison a annule', 'maison', motifDeLAnnulation({ ...base, annuleePar: 'maison' }));
  dit('absente, meme avec un auteur', 'absente', motifDeLAnnulation({ ...base, annuleePar: 'maison', absente: { le: AUJ } }));
  dit('a reprogrammer : reportee, jamais une annulation', 'reportee', motifDeLAnnulation({ ...base, aReprogrammerDepuis: '2026-11-30T10:00:00Z', annuleePar: 'cliente' }));
  dit('la place rendue faute de son oui', 'sans-reponse', motifDeLAnnulation({ ...base, placeLibereeLe: '2026-11-30T10:00:00Z' }));
  dit('« un autre moment » sur le site : elle', 'elle', motifDeLAnnulation({ ...base, placeLibereeLe: '2026-11-30T10:00:00Z', annuleePar: 'cliente' }));
  dit('sans rien : sans motif dit', 'non-dit', motifDeLAnnulation(base));
  dit('une absence est une absence', [true, false, false], [estUneAbsence({ ...base, absente: { le: AUJ } }), estUneAbsence({ ...base, annuleePar: 'cliente' }), estUneAbsence({ status: 'honoré', absente: { le: AUJ } })]);
  dit('les quatre motifs, dans l ordre', ['elle', 'maison', 'absente', 'reportee'], MOTIFS.map((m) => m.cle));
  dit('les noms dits au Bilan', ['Elle a annulé', 'La Maison a annulé', 'Absente', 'Reportée', 'Pris en ligne, jamais confirmé', 'Sans motif dit'],
    (['elle', 'maison', 'absente', 'reportee', 'sans-reponse', 'non-dit'] as const).map((m) => NOM_DU_MOTIF[m]));
  dit('le toast dit le motif', 'annulé par la Maison', GESTE_DIT.maison);
}

/* ── 2. Les motifs proposés, à l'heure de Cotonou ── */
{
  dit('un confirme a venir : elle, la Maison, reportee', ['elle', 'maison', 'reportee'], motifsPossibles({ status: 'confirmé', date: '2026-12-05', time: '10:00' }, MAINTENANT));
  dit('un confirme passe : absente en plus', ['elle', 'maison', 'absente', 'reportee'], motifsPossibles({ status: 'confirmé', date: '2026-11-30', time: '10:00' }, MAINTENANT));
  dit('aujourd hui a 13 h 30 (passe a Cotonou) : absente', true, motifsPossibles({ status: 'confirmé', date: AUJ, time: '13:30' }, MAINTENANT).includes('absente'));
  dit('aujourd hui a 14 h 30 (a venir a Cotonou) : pas absente', false, motifsPossibles({ status: 'confirmé', date: AUJ, time: '14:30' }, MAINTENANT).includes('absente'));
  dit('un honore : ni absente ni reportee', ['elle', 'maison'], motifsPossibles({ status: 'honoré', date: '2026-11-30', time: '10:00' }, MAINTENANT));
  dit('une heure illisible : pas absente avant la fin du jour', false, motifsPossibles({ status: 'confirmé', date: AUJ, time: '10h' }, MAINTENANT).includes('absente'));
}

/* ── 3. Ce que le motif écrit, ce que « Rétablir » et « Défaire » rendent ── */
{
  const o = { maintenantMs: MAINTENANT, jourDuSalon: AUJ, par: 'Nassim' };
  const elle = marquesDuMotif('elle', o);
  dit('elle : l instant, « cliente », aucune absence', { status: 'annulé', annuleeLe: '2026-12-01T13:00:00.000Z', annuleePar: 'cliente', absente: undefined }, elle);
  dit('la Maison : « maison »', 'maison', marquesDuMotif('maison', o).annuleePar);
  const abs = marquesDuMotif('absente', o);
  dit('absente : le jour du salon et la main, sans auteur', [{ le: AUJ, par: 'Nassim' }, undefined, '2026-12-01T13:00:00.000Z'], [abs.absente, abs.annuleePar, abs.annuleeLe]);
  dit('absente sans main connue', { le: AUJ }, marquesDuMotif('absente', { maintenantMs: MAINTENANT, jourDuSalon: AUJ }).absente);
  dit('le motif se relit tel qu il a ete ecrit', ['elle', 'maison', 'absente'],
    (['elle', 'maison', 'absente'] as const).map((m) => motifDeLAnnulation({ status: 'confirmé', ...marquesDuMotif(m, o) })));
  const retabli = marquesDuRetablissement({ status: 'annulé', annuleePar: 'cliente', annuleeLe: 'x', absente: { le: AUJ } });
  dit('retablir efface l auteur, l instant et l absence', [true, true, true, undefined],
    ['annuleePar' in retabli, 'annuleeLe' in retabli, 'absente' in retabli, retabli.absente]);
  dit('retablir ne touche ni un vivant ni un report', [{}, {}],
    [marquesDuRetablissement({ status: 'confirmé', annuleePar: 'cliente' }), marquesDuRetablissement({ status: 'annulé', aReprogrammerDepuis: 'x' })]);
  const apresCoup = marquesDuMotifApresCoup('elle', { jourDuSalon: AUJ });
  dit('apres coup : l auteur, sans instant invente', [{ annuleePar: 'cliente', absente: undefined }, false], [apresCoup, 'annuleeLe' in apresCoup]);
  dit('apres coup : absente, le jour du salon', [{ le: AUJ, par: 'Nassim' }, undefined], (() => { const m = marquesDuMotifApresCoup('absente', o); return [m.absente, m.annuleePar]; })());
  const avant = { id: 'r', status: 'confirmé', note: 'n' };
  const apres = { ...avant, ...abs };
  dit('defaire rend le statut et retire les marques', { id: 'r', status: 'confirmé', note: 'n' },
    JSON.parse(JSON.stringify(retourAvantLeMotif(apres, avant))));
}

/* ── 4. Le réglage des absences : aucun taux inventé ── */
{
  dit('sans reglage : 12 mois, 2 absences, aucun taux', { fenetreMois: 12, seuil: 2, acomptePct: null }, reglageDesAbsences(undefined));
  dit('un reglage tenu dans ses bornes', { fenetreMois: 6, seuil: 3, acomptePct: 30 }, reglageDesAbsences({ fenetreMois: 6, seuil: 3, acomptePct: 30 }));
  dit('hors bornes : les defauts, et toujours pas de taux', { fenetreMois: 12, seuil: 2, acomptePct: null }, reglageDesAbsences({ fenetreMois: 0, seuil: 99, acomptePct: 0 }));
  dit('un taux de 150 % ne vaut rien', null, reglageDesAbsences({ acomptePct: 150 }).acomptePct);
  dit('la fenetre au calendrier', ['2025-12-01', '2026-02-28', '2024-02-29', '2025-12-15', '2026-11-01'],
    [debutDeLaFenetre('2026-12-01', 12), debutDeLaFenetre('2026-03-31', 1), debutDeLaFenetre('2024-03-31', 1), debutDeLaFenetre('2026-01-15', 1), debutDeLaFenetre('2026-12-01', 1)]);
}

/* ── 5. Ses absences, et l'acompte après deux ── */
const rdvsDeC1 = [
  { clientId: 'c1', date: '2026-10-03', status: 'annulé', absente: { le: '2026-10-03' } },
  { clientId: 'c1', date: '2026-11-12', status: 'annulé', absente: { le: '2026-11-12' } },
  { clientId: 'c1', date: '2025-09-01', status: 'annulé', absente: { le: '2025-09-01' } },
  { clientId: 'c1', date: '2026-11-20', status: 'annulé', annuleePar: 'cliente' },
  { clientId: 'c1', date: '2026-11-21', status: 'annulé', annuleePar: 'maison' },
  { clientId: 'c1', date: '2026-11-22', status: 'annulé', aReprogrammerDepuis: '2026-11-21T10:00:00Z' },
  { clientId: 'c2', date: '2026-11-12', status: 'annulé', absente: { le: '2026-11-12' } },
  { clientId: 'c1', date: '2026-12-20', status: 'annulé', absente: { le: AUJ } },
];
{
  dit('deux absences sur douze mois : ni la vieille, ni une autre cliente, ni elle, ni la Maison, ni le report, ni l avenir',
    { n: 2, dates: ['2026-11-12', '2026-10-03'] }, absencesDe(rdvsDeC1, 'c1', AUJ, 12));
  dit('sur un mois : une', 1, absencesDe(rdvsDeC1, 'c1', AUJ, 1).n);
  dit('sans fiche : rien', 0, absencesDe(rdvsDeC1, '', AUJ, 12).n);
  const abs = absencesDe(rdvsDeC1, 'c1', AUJ, 12);
  const sansTaux = reglageDesAbsences(undefined);
  const avecTaux = reglageDesAbsences({ acomptePct: 30 });
  dit('sous le seuil : rien', null, acompteApresAbsences({ absences: { n: 1, dates: ['2026-11-12'] }, reglage: avecTaux }));
  const a0 = acompteApresAbsences({ absences: abs, reglage: sansTaux });
  dit('au seuil sans taux : dit, rien d applique', [false, null, true], [a0?.applique, a0?.pct, !!a0?.dit.includes('pas encore réglé')]);
  const a1 = acompteApresAbsences({ absences: abs, reglage: avecTaux });
  dit('au seuil avec taux : applique, et dit pourquoi', [true, 30, true, true], [a1?.applique, a1?.pct, !!a1?.dit.includes('30 %'), !!a1?.dit.startsWith('Deux absences en 12 mois (12 nov., 3 oct.)')]);
  const a2 = acompteApresAbsences({ absences: abs, reglage: avecTaux, sansCetteFois: true });
  dit('pas cette fois : rien d applique, et le dit', [false, true], [a2?.applique, !!a2?.dit.includes('pas demandé cette fois')]);
  dit('le taux : jamais moins que celui de la Maison', [30, 50, 0, 20], [pctAvecLesAbsences(0, a1), pctAvecLesAbsences(50, a1), pctAvecLesAbsences(0, a2), pctAvecLesAbsences(20, null)]);
  /* L'acompte du panier : la formule de `depositForServices`, mot pour mot. */
  settingsStore.set((s) => ({ ...s, depositPctByService: { a: 30, b: 0 } }));
  const items = [{ id: 'a', priceXof: 10000 }, { id: 'b', priceXof: 20000 }];
  dit('sans absences, le panier vaut la regle de la Maison', depositForServices(items, 10), acompteDuPanier(items, 10, (id) => (id === 'a' ? 30 : 0)));
  dit('apres deux absences a 30 % : chaque prestation', 8100, acompteDuPanier(items, 10, (id) => pctAvecLesAbsences(id === 'a' ? 30 : 0, a1)));
}

/* ── 6. Le risque d'absence ne compte que les vraies absences ── */
{
  const r = (x: Partial<RdvLu>): RdvLu => ({ id: x.id ?? 'x', clientId: 'c1', date: '2026-11-01', time: '10:00', status: 'honoré', dureeMin: 60, netXof: 10000, resteXof: 0, ...x });
  const trois = [r({ id: '1', status: 'annulé' }), r({ id: '2', status: 'annulé' }), r({ id: '3', status: 'annulé' }), r({ id: '4' })];
  const h = historiqueParCliente(trois, AUJ).get('c1');
  dit('trois annulations sans absence : aucune absence comptee', [3, 0], [h?.annules, h?.absences]);
  dit('... et aucun risque (le risque les prenait pour des absences)', false, risqueDAbsence({ date: '2026-12-05' }, h).risque);
  const deux = [r({ id: '1', status: 'annulé', absente: true, date: '2026-10-01' }), r({ id: '2', status: 'annulé', absente: true, date: '2026-11-01' }), r({ id: '3' })];
  const h2 = historiqueParCliente(deux, AUJ).get('c1');
  dit('deux absences sur douze mois : le risque, et son calcul', { risque: true, raisons: ['2 absences en 12 mois'] }, risqueDAbsence({ date: '2026-12-05' }, h2));
  const vieilles = [r({ id: '1', status: 'annulé', absente: true, date: '2025-10-01' }), r({ id: '2', status: 'annulé', absente: true, date: '2026-11-01' })];
  dit('une absence hors de la fenetre ne compte pas', 1, historiqueParCliente(vieilles, AUJ).get('c1')?.absences);
  dit('la fenetre et le seuil du reglage', [true, false],
    [risqueDAbsence({ date: '2026-12-05' }, historiqueParCliente(vieilles, AUJ, { fenetreMois: 24 }).get('c1'), { fenetreMois: 24, seuil: 2 }).risque,
      risqueDAbsence({ date: '2026-12-05' }, h2, { fenetreMois: 12, seuil: 3 }).risque]);
  dit('une absence marquee sur un rendez-vous retabli ne compte pas', 0, historiqueParCliente([r({ status: 'honoré', absente: true })], AUJ).get('c1')?.absences);
  const avenir = r({ id: 'v', date: '2026-12-05', status: 'confirmé', depositConfirmed: true });
  const ctx = { aujourdhui: AUJ, sieges: 0, dettes: new Map(), historiques: historiqueParCliente([...deux, avenir], AUJ), duJour: () => [], anniversaireDe: () => undefined };
  dit('le signal du Carnet suit', ['risque'], signauxDuRdv(avenir, ctx).map((s) => s.cle));
  dit('le signal suit le seuil du reglage', [], signauxDuRdv(avenir, { ...ctx, absences: { fenetreMois: 12, seuil: 3 } }).map((s) => s.cle));
}

/* ── 7. Le Bilan du mois ── */
{
  const b = (x: Partial<RdvDuBilan>): RdvDuBilan => ({ date: '2026-11-10', status: 'honoré', netXof: 0, ...x });
  const nov: RdvDuBilan[] = [
    ...Array.from({ length: 6 }, () => b({})),
    b({ status: 'annulé', annuleePar: 'cliente', netXof: 10000 }),
    b({ status: 'annulé', annuleePar: 'maison', netXof: 5000 }),
    b({ status: 'annulé', absente: { le: '2026-11-10' }, netXof: 8000 }),
    b({ status: 'annulé', absente: { le: '2026-11-11' }, netXof: 12000, couvert: true }),
    b({ status: 'annulé', placeLibereeLe: '2026-11-09T10:00:00Z', netXof: 3000 }),
    b({ status: 'annulé', netXof: 7000 }),
    b({ status: 'annulé', aReprogrammerDepuis: '2026-11-09T10:00:00Z', netXof: 9000 }),
    b({ date: '2026-12-04', status: 'confirmé', reprogrammeDe: { date: '2026-11-20' }, netXof: 0 }),
    b({ date: '2026-11-25', status: 'confirmé', reprogrammeDe: { date: '2026-11-18' }, netXof: 0 }),
    b({ date: '2026-11-28', status: 'annulé', annuleePar: 'cliente', netXof: 4000 }),
    b({ date: '2026-10-10', status: 'annulé', annuleePar: 'cliente', netXof: 6000 }),
  ];
  const m = annulationsDuMois(nov, '2026-11');
  dit('les rendez-vous du mois : tout, sauf le report en attente', 14, m.rdv);
  dit('annules, absentes, reportes', [5, 2, 3], [m.annules, m.absentes, m.reportes]);
  dit('les taux (une decimale sous 10 %)', ['36 %', '14 %'], [tauxDit(m.tauxAnnulation), tauxDit(m.tauxAbsence)]);
  dit('les francs perdus : au catalogue, hors formule, hors report', 37000, m.perduXof);
  dit('par motif, dans l ordre', [['elle', 2, 14000], ['maison', 1, 5000], ['absente', 2, 8000], ['sans-reponse', 1, 3000], ['non-dit', 1, 7000], ['reportee', 3, 0]],
    m.parMotif.map((l) => [l.motif, l.n, l.xof]));
  const borne = annulationsDuMois(nov, '2026-11', '2026-11-20');
  dit('borne au 20 : ni le 25, ni le 28', [12, 4, 33000], [borne.rdv, borne.annules, borne.perduXof]);
  dit('octobre', [1, 1, 6000], [annulationsDuMois(nov, '2026-10').rdv, annulationsDuMois(nov, '2026-10').annules, annulationsDuMois(nov, '2026-10').perduXof]);
  dit('un mois vide : pas de taux', [0, null, '—'], [annulationsDuMois(nov, '2026-08').rdv, annulationsDuMois(nov, '2026-08').tauxAnnulation, tauxDit(null)]);
  dit('un petit taux garde sa decimale', ['4,2 %', '25 %', '0 %'], [tauxDit(0.0417), tauxDit(0.25), tauxDit(0)]);
}

/* ── 8. Le geste sur le magasin (ecrisLeMotif, defaisLeMotif) ── */
{
  const rdv = (id: string, status: Appointment['status'], x: Partial<Appointment> = {}): Appointment =>
    ({ id, branchId: 'b1', clientId: 'c1', date: '2026-11-30', time: '10:00', status, serviceIds: ['s1'], master: 'Team', ...x }) as Appointment;
  appointmentsStore.set([rdv('r1', 'confirmé'), rdv('r2', 'en attente', { annuleePar: 'maison' }), rdv('r3', 'honoré'), rdv('r4', 'annulé', { annuleePar: 'cliente' })]);
  const avant = ecrisLeMotif(['r1', 'r2', 'r3', 'r4'], 'absente');
  const lu = (id: string) => appointmentsStore.get().find((a) => a.id === id)!;
  dit('absente : les deux vivants, ni l honore ni l annule', ['annulé', 'annulé', 'honoré', 'annulé'], ['r1', 'r2', 'r3', 'r4'].map((id) => lu(id).status));
  dit('le motif se lit sur les deux', ['absente', 'absente', null, 'elle'], ['r1', 'r2', 'r3', 'r4'].map((id) => motifDeLAnnulation(lu(id))));
  dit('l ancien auteur tombe, l instant s ecrit', [undefined, true], [lu('r2').annuleePar, typeof lu('r2').annuleeLe === 'string']);
  dit('le jour de l absence est celui du salon', true, /^\d{4}-\d{2}-\d{2}$/.test(lu('r1').absente?.le ?? ''));
  dit('defaire ne garde que ce qu il a touche', ['r1', 'r2'], [...avant.keys()]);
  defaisLeMotif(avant);
  dit('defaire rend chacun', [['confirmé', undefined, undefined], ['en attente', 'maison', undefined]],
    ['r1', 'r2'].map((id) => [lu(id).status, lu(id).annuleePar, lu(id).absente]));
  ecrisLeMotif(['r3'], 'maison', 'r3');
  dit('la fiche annule le sien, meme honore (« aussi »)', ['annulé', 'maison'], [lu('r3').status, lu('r3').annuleePar]);
  appointmentsStore.set((prev) => [...prev, rdv('r5', 'annulé'), rdv('r6', 'confirmé')]);
  ditLeMotifApresCoup('r5', 'absente');
  ditLeMotifApresCoup('r6', 'elle');
  dit('le motif apres coup : l annule le recoit, sans instant ; un vivant n est pas touche', ['absente', undefined, null, undefined],
    [motifDeLAnnulation(lu('r5')), lu('r5').annuleeLe, motifDeLAnnulation(lu('r6')), lu('r6').annuleePar]);
}

/* ── 9. Les écrans, la fonction, le Bilan ── */
{
  const R = 'src/apps/trone/routes';
  const carnet = lit(`${R}/clients/Carnet.tsx`);
  const shared = lit(`${R}/clients/_shared.tsx`);
  const journee = lit(`${R}/finances/LaJournee.tsx`);
  const pourquoi = lit(`${R}/clients/pourquoi-annuler.tsx`);
  const bilan = lit(`${R}/pilotage/BilanMensuel.tsx`);
  const bloc = lit(`${R}/pilotage/LesAnnulationsDuMois.tsx`);
  const params = lit(`${R}/systeme/Parametres.tsx`);
  const visioSrc = lit('scripts/serveur/visio-salle.ts');
  const visioFn = lit('supabase/functions/visio-salle/index.ts');
  const visios = lit(`${R}/clients/ConsultationsVisios.tsx`);
  const reprog = lit(`${R}/clients/a-reprogrammer.ts`);
  const settings = lit('src/shared/settings.ts');

  /* Le Carnet : le menu et le toucher « Annulé » passent par le motif. */
  const doigt = carnet.slice(carnet.indexOf('const annuleDuDoigt = async'), carnet.indexOf('/* Suppression définitive'));
  contient('le Carnet demande le motif', doigt, 'const motif = await demandeLeMotif({ qui, motifs: motifsAuComptoir(a) });');
  contient('le Carnet ecrit le motif (instant, main)', doigt, 'const avant = ecrisLeMotif(r.ids, motif);');
  contient('« Reportee » met a reprogrammer', doigt, 'metsAReprogrammer(a.id);');
  dit('le Carnet n ecrit plus un statut seul', false, /\{ \.\.\.x, status: 'annulé' \}/.test(doigt));
  contient('le Carnet lit les absences', carnet, '    absente: estUneAbsence(a),\n');
  contient('le risque sur la fenetre du reglage', carnet, 'const historiques = historiqueParCliente(lus, today, absences);');
  contient('le Carnet propose de dire le motif d un annule sans motif', carnet, "{motifDeLAnnulation(a) === 'non-dit' && (");
  contient('... et l ecrit apres coup', carnet, 'ditLeMotifApresCoup(a.id, motif);');
  contient('le Carnet dit « absente »', carnet, "estUneAbsence(a) ? 'absente' : motDuStatut(a).mot");
  contient('retablir efface les marques au Carnet', carnet, "status !== 'annulé' ? { ...marquesDuRetablissement(a), ...marquesDeLaRepriseAuTrone(a) } : {}");

  /* La fiche : le bouton, le sélecteur, « Annuler pour de bon », l'acompte. */
  const cancel = shared.slice(shared.indexOf('const cancelRdv = async'), shared.indexOf('/* CE QUI PART VERS ELLE'));
  contient('la fiche demande le motif', cancel, 'const motif = await demandeLeMotif({');
  contient('la fiche ecrit le motif sur le sien et ses soeurs', cancel, 'ecrisLeMotif(qui.ids.includes(appt.id) ? qui.ids : [appt.id, ...qui.ids], motif, appt.id);');
  contient('la fiche : « Reportee » met a reprogrammer', cancel, "if (motif === 'reportee') {\n      metsAReprogrammer(appt.id);");
  dit('la fiche ne pose plus « maison » d office', false, cancel.includes("annuleePar: parQui"));
  contient('le selecteur attend le motif', shared, "if (appt && chosenStatus === 'annulé' && appt.status !== 'annulé' && !motifIci) {");
  contient('le selecteur ecrit le motif choisi', shared, "...(chosenStatus === 'annulé' && x.status !== 'annulé' && motifIci\n                  ? marquesDuMotifIci(motifIci)");
  contient('le selecteur retablit sans trace', shared, "...(chosenStatus !== 'annulé' ? marquesDuRetablissement(x) : {}),");
  contient('le foyer prend le meme motif', shared, 'if (motifIci) ecrisLeMotif(ids, motifIci);');
  dit('plus aucun « maison » d office a l enregistrement', false, shared.includes("{ annuleeLe: new Date().toISOString(), annuleePar: 'maison' as const }"));
  contient('« Annuler pour de bon » demande qui', shared, "annuleLeReport(rdvDuMagasin.id, m === 'maison' ? 'maison' : 'cliente')");
  contient('annuleLeReport ecrit qui', reprog, "annuleePar: par ?? (a.aReprogrammerPar === 'trone' ? 'maison' : 'cliente')");
  contient('l acompte : seulement un rendez-vous neuf', shared, 'if (appt || !clientId) return null;');
  contient('l acompte : les absences de la fenetre, au jour du salon', shared, 'absencesDe(tousLesRdv, clientId, momentDuSalon().jour, r.fenetreMois)');
  contient('l acompte du panier suit les absences', shared, 'const depositXof = Math.min(acompteDuPanier(chosen, discountPct, pctAcompte), totalXof);');
  contient('les prestations a acompte suivent les absences', shared, 'const depositServiceIds = chosen.filter((s) => pctAcompte(s.id) > 0).map((s) => s.id);');
  contient('le panier dit pourquoi, et « Pas cette fois »', shared, "{acompteAbsences.dit}\n              {acompteAbsences.pct !== null && (");

  /* La journée, la visio, et nulle part un « annulé » muet. */
  contient('La journee : absente par le motif', journee, "ecrisLeMotif([id], 'absente');");
  contient('La journee : annulee demande pourquoi', journee, 'const motif = await demandeLeMotif({ qui, motifs: motifsAuComptoir(a).filter((m) => m !== \'absente\') });');
  contient('la visio annulee par la Maison le dit', visios, "annuleePar: 'maison' as const");
  contient('la visio qu elle annule le dit (source)', visioSrc, "await suisAuCarnet(sb, l.rdv_id, { status: 'annulé', annuleeLe: le, annuleePar: 'cliente' });");
  contient('la visio qu elle annule le dit (fonction)', visioFn, 'await suisAuCarnet(sb, l.rdv_id, { status: "annulé", annuleeLe: le, annuleePar: "cliente" });');
  contient('la fonction de la visio porte sa version', visioFn, 'var VERSION = "2026-12-01-a";');
  const muets: string[] = [];
  const parcours = (d: string) => {
    for (const n of readdirSync(d)) {
      const f = path.join(d, n);
      if (statSync(f).isDirectory()) { parcours(f); continue; }
      if (!/\.tsx?$/.test(n)) continue;
      lit(f).split('\n').forEach((l, i) => {
        if (/status: '(annulé)'/.test(l) && !/annuleePar|absente|aReprogrammer/.test(l)) muets.push(`${path.relative('.', f)}:${i + 1}`);
      });
    }
  };
  parcours('src/apps/trone');
  dit('aucun geste du Trone n annule sans dire qui', [], muets);

  /* La fenêtre du motif : « Ne rien annuler » d'abord, Échap ne fait rien. */
  contient('Echap ne choisit aucun motif', pourquoi, "      e.preventDefault();\n      repond(null);");
  contient('le repos prend le foyer', pourquoi, '<button ref={sur} type="button" className="mnd-dem__b mnd-dem__b--sur" onClick={() => repond(null)}>\n            {refuser ?? \'Ne rien annuler\'}');
  contient('ecrisLeMotif laisse l honore et l annule', pourquoi, "(x.id === aussi || (x.status !== 'annulé' && x.status !== 'honoré'))");

  /* Le Bilan : un bloc à part, peu de lignes dans le Bilan. */
  contient('le Bilan pose le bloc', bilan, '<LesAnnulationsDuMois mois={month} />');
  contient('le bloc compte par la regle pure', bloc, 'const ici = annulationsDuMois(lus, mois, borne);');
  contient('le bloc compare au mois d avant, a jour egal', bloc, 'const avant = annulationsDuMois(lus, avantMk, borneAvant);');
  contient('le prix : celui de la Maison', bloc, "netXof: a.status === 'annulé' ? apptNetXof(a, byId) : 0,");
  contient('une seance de formule ne perd rien', bloc, 'couvert: !!a.coveredBySub,');
  contient('le jour est celui du salon', bloc, 'const aujourdhui = momentDuSalon().jour;');
  dit('le bloc ne lit pas l horloge du poste', false, /todayISO\(|new Date\(\)\.toISOString/.test(bloc));

  /* Le réglage. */
  contient('le reglage vit dans les Parametres', params, '<ReglageDesAbsencesCarte />');
  contient('le reglage est type', settings, "regleDesAbsences?: import('./annulations-pur').ReglageDesAbsences;");
}

console.log(ko ? `\n${ko} ECHEC(S).` : '\nPourquoi on annule : tout tient.');
process.exitCode = ko ? 1 : 0;
