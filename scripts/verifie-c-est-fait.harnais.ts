/* « C'EST FAIT » ET « SUPPRIMER », ÉPROUVÉS — 2 décembre 2026.
   « Sur cette page mettre Répondre ou C'est fait » (Aujourd'hui) ; « finir ou
   supprimer une demande » (Demandes), Yéman.
   A. La règle de « C'est fait » (actions-faites-pur) : ce qui se range, ce qui
      revient, la journée des lignes sans naissance, le ménage.
   B. Supprimer une demande (dossiers-pur) : s'effacer ou se marquer, et la
      marque qui empêche la consultation de faire renaître le dossier.
   C. Le câblage : la liste commune, Aujourd'hui, Demandes, le document. */
import { readFileSync } from 'node:fs';
import {
  signatureDeLAction, seRange, estFaite, sansLesFaites, avecCestFait, sansCestFait, faitesAGarder, GARDE_DES_FAITES_MS,
  type ActionsFaites,
} from '../src/shared/actions-faites-pur';
import { dossiersDe, seSupprimeEnMarquant, patchDeSuppression, type SourcesDesDossiers, type DemandeLue } from '../src/shared/dossiers-pur';
import type { Action } from '../src/shared/prochaine-action-pur';

let ko = 0;
let n = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom}${ok ? '' : ` → ${JSON.stringify(obtenu)}\n       attendu ${JSON.stringify(attendu)}`}`);
};
const vrai = (nom: string, v: boolean) => dit(nom, true, v);
const lis = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

/* Mercredi 2 décembre 2026, 9 h 00 à Cotonou (8 h 00 UTC). */
const MAINTENANT = Date.parse('2026-12-02T08:00:00.000Z');
const H = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();

const message: Action = {
  cle: 'message:wa-22997000000', sorte: 'message', nom: 'Mariam Barra', quoi: 'Répondre à son message',
  detail: 'Merci de la contacter si nécessaire', depuis: '2026-10-23T10:00:00.000Z', echeance: '2026-10-23T11:00:00.000Z',
  geste: { libelle: 'Répondre', vers: '/perle?vue=conversations' },
};
const aClore: Action = {
  cle: 'clore:rdv-1', sorte: 'autre', nom: 'Valerie Dossou', quoi: 'Clore le rendez-vous', detail: 'mar. 20 oct. · 14:00',
  depuis: '2026-10-20T11:00:00.000Z', geste: { libelle: 'Voir le rendez-vous', vers: '/calendrier?rdv=rdv-1' },
};
const salle: Action = { cle: 'envoi:salle', sorte: 'envoi', nom: 'La salle des envois', quoi: 'Décider des envois retenus', detail: '2 envois retenus', geste: { libelle: 'Ouvrir la salle', vers: '/conversations?envois=1' } };
const rdvDuJour: Action = { cle: 'rdv:rdv-2', sorte: 'rendez-vous', nom: 'Awa', quoi: 'Rendez-vous', heure: '10:00', geste: { libelle: 'Encaisser', vers: '/caisse?rdv=rdv-2' } };
const uneDemande: Action = { cle: 'demande:dem-1', sorte: 'demande', nom: 'Brice', quoi: 'Lire sa demande', dossierId: 'dem-1', geste: { libelle: 'Ouvrir la demande', vers: '/demandes?d=dem-1' } };

/* ── A. LA RÈGLE ─────────────────────────────────────────────────────────── */

dit('A1 la signature : le verbe, la ligne, la naissance', 'Répondre à son message|Merci de la contacter si nécessaire|2026-10-23T10:00:00.000Z', signatureDeLAction(message));
dit('A2 ce qui se range : un message, une ligne « autre », la salle ; jamais un rendez-vous du jour ni une demande',
  [true, true, true, false, false], [message, aClore, salle, rdvDuJour, uneDemande].map(seRange));

const faites = avecCestFait({}, message, iso(MAINTENANT), 'Yéman');
dit('A3 « C’est fait » écrit la marque : quand, qui, la signature', { le: iso(MAINTENANT), sig: signatureDeLAction(message), par: 'Yéman' }, faites[message.cle]);
vrai('A4 la ligne rangée ne paraît plus', estFaite(message, faites, MAINTENANT));
vrai('A5 … ni dans trois semaines : elle a une naissance, elle reste rangée', estFaite(message, faites, MAINTENANT + 21 * 24 * H));
vrai('A6 un NOUVEAU message de la cliente (une autre naissance, un autre texte) la fait revenir',
  !estFaite({ ...message, depuis: '2026-12-02T09:00:00.000Z', detail: 'Vous êtes ouverts samedi ?' }, faites, MAINTENANT));
vrai('A7 une autre ligne de contexte (un autre montant, une relance passée à l’équipe) la fait revenir',
  !estFaite({ ...message, detail: 'Autre chose' }, faites, MAINTENANT));
vrai('A8 une ligne qu’on n’a pas dite faite paraît', !estFaite(aClore, faites, MAINTENANT));

const salleFaite = avecCestFait({}, salle, iso(MAINTENANT));
vrai('A9 une ligne sans naissance (la salle) se range pour la journée…', estFaite(salle, salleFaite, MAINTENANT + 10 * H));
vrai('A10 … et revient le lendemain à Cotonou', !estFaite(salle, salleFaite, Date.parse('2026-12-02T23:30:00.000Z')));
vrai('A11 la marque ne range ni un rendez-vous du jour…', !estFaite(rdvDuJour, { [rdvDuJour.cle]: { le: iso(MAINTENANT), sig: signatureDeLAction(rdvDuJour) } }, MAINTENANT));
dit('A12 … et « C’est fait » ne l’écrit pas, ni pour une demande', [{}, {}], [avecCestFait({}, rdvDuJour, iso(MAINTENANT)), avecCestFait({}, uneDemande, iso(MAINTENANT))]);
dit('A13 la liste sans les faites', ['clore:rdv-1', 'envoi:salle', 'rdv:rdv-2'], sansLesFaites([message, aClore, salle, rdvDuJour], faites, MAINTENANT).map((a) => a.cle));
dit('A14 « Annuler » : la marque part, la ligne revient', {}, sansCestFait(faites, message.cle));
vrai('A15 … et paraît de nouveau', !estFaite(message, sansCestFait(faites, message.cle), MAINTENANT));
const vieilles: ActionsFaites = {
  recente: { le: iso(MAINTENANT - 10 * 24 * H), sig: 'x' },
  vieille: { le: iso(MAINTENANT - GARDE_DES_FAITES_MS - H), sig: 'y' },
  illisible: { le: 'jamais', sig: 'z' },
};
dit('A16 le ménage : une marque de plus de 90 jours tombe, une illisible aussi', ['recente'], Object.keys(faitesAGarder(vieilles, MAINTENANT)));

/* ── B. SUPPRIMER UNE DEMANDE ───────────────────────────────────────────── */

dit('B1 un dossier virtuel (pas de ligne) se marque', true, seSupprimeEnMarquant('dem-cons-c1', undefined));
dit('B2 une ligne qui porte une consultation ou une visio se marque', [true, true], [
  seSupprimeEnMarquant('dem-1', { consultationId: 'c1' }), seSupprimeEnMarquant('dem-2', { visioId: 'v1' }),
]);
dit('B3 une ligne née d’une consultation, sous l’adresse du dossier, se marque', true, seSupprimeEnMarquant('dem-visio-v2', {}));
dit('B4 une demande du site seule s’efface', false, seSupprimeEnMarquant('dem-site-1', {}));

const patch = patchDeSuppression({ journal: [] }, iso(MAINTENANT), 'Yéman');
dit('B5 la marque : supprimée, rangée pour les lecteurs d’avant, dite au journal',
  { supprimeeLe: iso(MAINTENANT), archiveeLe: iso(MAINTENANT), journal: [{ le: iso(MAINTENANT), par: 'Yéman', quoi: 'Supprimée', geste: 'supprimee' }] }, patch);
dit('B6 une demande déjà rangée garde sa date de rangement', '2026-10-04T10:00:00.000Z',
  { ...{ archiveeLe: '2026-10-04T10:00:00.000Z' }, ...patchDeSuppression({ archiveeLe: '2026-10-04T10:00:00.000Z' }, iso(MAINTENANT)) }.archiveeLe);

const consultation = { id: 'c1', createdAt: '2026-11-15T10:00:00.000Z', branchId: 'b1', client: { name: 'Essai Maison', phone: '+2290100000000' } };
const visio = { id: 'v1', debut: '2026-11-18T10:00:00.000Z', statut: 'tenue', nom: 'Yems', telephone: '+2290100000001' };
const sources = (demandes: DemandeLue[]): SourcesDesDossiers => ({
  demandes, consultations: [consultation], visios: [visio], devis: [], rdvs: [], clients: [], maintenant: MAINTENANT,
});
const ids = (demandes: DemandeLue[]) => dossiersDe(sources(demandes)).map((d) => d.id).sort();
dit('B7 sans ligne, la consultation et la visio font chacune un dossier virtuel', ['dem-cons-c1', 'dem-visio-v1'], ids([]));
const marqueeC: DemandeLue = { id: 'dem-cons-c1', createdAt: consultation.createdAt, consultationId: 'c1', neeAuTrone: { de: 'consultation', le: iso(MAINTENANT) }, ...patch };
const marqueeV: DemandeLue = { id: 'dem-visio-v1', createdAt: visio.debut, visioId: 'v1', neeAuTrone: { de: 'visio', le: iso(MAINTENANT) }, ...patch };
dit('B8 supprimées, elles ne font plus aucun dossier : ni leur ligne, ni leur consultation, ni leur visio', [], ids([marqueeC, marqueeV]));
const { supprimeeLe: _s, archiveeLe: _a, ...gardee } = marqueeC;
dit('B9 la même ligne sans la marque fait son dossier (la marque, et elle seule, le retire)', ['dem-cons-c1', 'dem-visio-v1'], ids([gardee as DemandeLue]));

/* ── C. LE CÂBLAGE ──────────────────────────────────────────────────────── */

const useActions = lis('src/apps/trone/prochaine-action/useActions.ts');
vrai('C1 la liste commune (Aujourd’hui, Ce qui l’attend, la fiche, la pastille) retire les faites',
  /* ...duBureau : la boîte du bureau d'Opale (25 décembre 2026) entre par la même liste. */
  useActions.includes('sansLesFaites(appliqueLesPrises([...duJour, ...actionsDesDossiers(dossiers, maintenant), ...duBureau], prises, prisesDesBoites), faites, maintenant)')
  && /prisesDesBoites, prises, faites, byId/.test(useActions));
const doc = lis('src/shared/actions-faites.ts');
vrai('C2 le document partagé mnd_actions_faites, et le ménage au passage',
  doc.includes("bindDocument(actionsFaitesStore, 'mnd_actions_faites')") && doc.includes('avecCestFait(faitesAGarder(prev, maintenant), a,'));
const auj = lis('src/apps/trone/routes/aujourdhui/Aujourdhui.tsx');
const ligne = auj.slice(auj.indexOf('function LigneDAction'), auj.indexOf('function Confier'));
vrai('C3 Aujourd’hui : chaque ligne montre son geste (« Répondre »…), plus de « Je m’en occupe » à sa place',
  ligne.includes('onClick={() => fais(a)}>{a.geste.libelle}</button>') && !/<span className="tra-auj__geste">[\s\S]*Je m’en occupe/.test(ligne));
vrai('C4 … et « C’est fait », pour ce qui se range et pour une demande', ligne.includes("(seRange(a) || (a.sorte === 'demande' && !!a.dossierId))") && ligne.includes('data-auj="c-est-fait" onClick={() => range(a)}'));
vrai('C5 … une demande se clôt « Tout est fait », le reste se range', auj.includes("closLeDossier(d, 'fait', ctx);") && auj.includes('cestFait(a, ctx.moi);'));
/* 3 décembre 2026 : « Annuler » vaut aussi pour « Tout ranger » (A07), d'où les listes. */
vrai('C6 … « Annuler » rouvre la demande ou rend la ligne (et toutes celles de « Tout ranger »)',
  auj.includes('if (d) rouvreLeDossier(d, ctx);') && auj.includes('for (const cle of rangee.cles) pasEncoreFait(cle);'));
vrai('C6 bis « Tout ranger » passe par un oui, range ce qui se range, clôt les demandes anciennes',
  auj.includes('data-auj="tout-ranger-oui" onClick={rangeTout}') && auj.includes('for (const a of vue.anciennes) {') && auj.includes('const r = rangeUne(a);')
  && /function rangeUne|const rangeUne = \(a: Action\)[\s\S]*closLeDossier\(d, 'fait', ctx\);[\s\S]*cestFait\(a, ctx\.moi\);/.test(auj));
vrai('C7 … « Je m’en occupe » reste à toute l’équipe, sous « À attribuer »',
  auj.includes('{sePrend(a) && (direction || libre || aMoi) && (direction || moi)') && auj.includes('{direction && noms.filter'));
const dem = lis('src/apps/trone/routes/clients/Demandes.tsx');
vrai('C8 Demandes : chaque ligne porte « C’est fait » et « Supprimer »',
  dem.includes('data-tdm="c-est-fait" onClick={() => fini(d)}') && dem.includes('data-tdm="supprimer" onClick={() => void supprime(d)}'));
vrai('C9 … « C’est fait » clôt « Tout est fait », « Supprimer » passe par un oui', dem.includes("closLeDossier(d, 'fait', ctx);") && /if \(!await demande\(\{[\s\S]{0,200}Supprimer la demande de/.test(dem));
vrai('C10 … Supprimer vaut pour toute demande, aussi dans la demande ouverte', dem.includes('supprimeLeDossier(d, ctx)') && !dem.includes('ligne && !ligne.neeAuTrone && <button'));
const gestes = lis('src/apps/trone/prochaine-action/gestes-du-dossier.ts');
vrai('C11 supprimeLeDossier marque ce qui renaîtrait, efface le reste',
  gestes.includes('if (seSupprimeEnMarquant(d.id, ligne)) {') && gestes.includes('patchDeSuppression(l, maintenant(), c.moi)') && gestes.includes('demandesStore.set((prev) => prev.filter((x) => x.id !== d.id));'));

console.log(`\n${n - ko}/${n} épreuves tiennent.`);
process.exitCode = ko ? 1 : 0;
