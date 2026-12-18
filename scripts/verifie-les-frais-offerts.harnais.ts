/* LES FRAIS OFFERTS, ÉPROUVÉS — `node scripts/verifie-les-frais-offerts.mjs`.

   Portes du paiement, lot VS (16 décembre 2026 ; décisions D7 et M10). La
   cliente qui paie par MTN paie d'ordinaire 1,6 % de plus ; la DIRECTION
   SEULE peut les lui offrir, d'avance sur le rendez-vous (la case de sa
   fiche) ou au comptoir (la case sous « Payer par MTN » de la vente).
   Le banc tient :
   1. les règles pures : la marque du rendez-vous, l'offre et son refus, la
      demande à 0 F de frais, la trace, la part de la Maison, le
      rapprochement de la vente ; qui peut offrir (jamais KkiaPay) ;
   2. la VRAIE fonction collecte-mtn, servie par un faux Deno contre une
      fausse base et un faux relais MTN : la direction offre, l'équipe non
      (son offre est ignorée, et la réponse le dit), la marque du rendez-vous
      vaut d'où que vienne la demande (le Trône, le lien, le comptoir), le
      navigateur n'est jamais cru (ni la page, ni le nom qu'il envoie) ;
   3. la VRAIE fonction regler-la-seance : la page Régler d'un rendez-vous
      marqué ne montre pas les frais MTN ; KkiaPay règle comme avant ;
   4. le Trône et la page, lus dans leur source : la case à la direction
      seule, la marque écrite et retirée, la vente, « Payer par MTN ».
   APRÈS LA CONTRE-RELECTURE (même jour, G1 et M1) : la cliente et l'équipe
   peuvent écrire le rendez-vous ; la marque ne vaut donc que SCELLÉE par le
   serveur. Le banc tient aussi : le sceau (bloc ⟨sceau-des-frais⟩) calculé
   ici À PART, par node:crypto, selon la règle écrite ; `sceller-les-frais`
   à la direction seule, son nom en base et l'heure du serveur ; et, contre
   les DEUX vraies fonctions, une marque sans sceau, scellée pour un autre
   rendez-vous, retouchée après scellement ou au sceau tronqué : absente,
   la demande part à 1,6 %, la page ne dit pas `fraisMtnOfferts`.
   Personnes, numéros et montants inventés. Sortie ASCII. */
import { createHmac } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as M from '../src/shared/collecte-mtn-pur';
import { laMarqueDesFrais, pageDuLien, type PieceLue, type RdvLu } from '../src/shared/regler-la-seance-pur';
import { marqueScellee, sceauDesFrais } from '../src/shared/sceau-des-frais';
import { fraisDuMoyen, peutOffrirLesFrais } from '../src/shared/le-paiement-pur';
import { laCollecteDeLaVente, lesFraisDeLaCollecte } from '../src/apps/trone/routes/vente/caisse/ce-que-savait-la-fenetre-pur';
// @ts-expect-error module .mjs sans types
import { ecartsDesCopies } from './collecte-copie-serveur.mjs';
// @ts-expect-error module .mjs sans types
import { copieAttendue, copieDuServeur } from './regler-copie-serveur.mjs';
import { rpcDeLaPorte, verseSurLaPiece } from './une-seule-porte.modele';

let ko = 0;
let n = 0;
const ascii = (v: unknown): string =>
  String(v ?? '').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`).slice(0, 600);
const dit = (nom: string, ok: boolean, vu: unknown = '') => {
  n++;
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${ascii(typeof vu === 'string' ? vu : JSON.stringify(vu))}`}`);
};
const egal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const racine = process.cwd();
const lis = (p: string): string => readFileSync(path.join(racine, p), 'utf8').replace(/\r\n/g, '\n');
const sansCommentaires = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

const LE = '2026-12-16T09:00:00.000Z';
/* LA CLÉ DE SERVICE DU BANC : celle des DEUX fonctions (SUPABASE_SERVICE_ROLE_KEY). */
const SERVICE = 'service-secrete-essai';
/** Le sceau, calculé À PART (node:crypto), selon la règle écrite :
    base64url(HMAC-SHA256(HMAC-SHA256(clé de service, « mnd-frais-offerts-v1 »), « frais-offerts|rdvId|le|par »)). */
const sceauAttendu = (rdvId: string, le: string, par: string, cle = SERVICE): string =>
  createHmac('sha256', createHmac('sha256', cle).update('mnd-frais-offerts-v1').digest()).update(`frais-offerts|${rdvId}|${le}|${par}`).digest('base64url');
/** Un trio scellé pour ce rendez-vous, comme le serveur le rendrait. */
const trioPour = (rdvId: string, par = 'Y. B.', le = LE) => ({ par, le, sceau: sceauAttendu(rdvId, le, par) });
/** La marque des rendez-vous du banc (r1 pour collecte-mtn, rdv-1 pour regler-la-seance). */
const MARQUE = trioPour('r1');
const MARQUE_REGLER = trioPour('rdv-1');
/** LES FAUSSES MARQUES (contre-relecture M2) : chacune vaut ABSENTE au serveur. */
const FAUSSES = (rdvId: string, autre: string): [string, object][] => {
  const bonne = trioPour(rdvId);
  return [
    ['sans sceau', { par: 'Y. B.', le: LE }],
    ['scellee pour un autre rendez-vous', trioPour(autre)],
    ['au par modifie apres scellement', { ...bonne, par: 'Y. B. et ses amies' }],
    ['au sceau tronque', { ...bonne, sceau: bonne.sceau.slice(0, -1) }],
    ['au le modifie apres scellement', { ...bonne, le: '2026-12-16T09:00:01.000Z' }],
    ['scellee par une autre cle', { par: 'Y. B.', le: LE, sceau: sceauAttendu(rdvId, LE, 'Y. B.', 'une-autre-cle') }],
  ];
};
const REF = (i: number) => `${String(i).padStart(8, '0')}-0000-4000-8000-${String(i).padStart(12, '0')}`;

/* ══ 1. LES RÈGLES PURES ══════════════════════════════════════════════════ */
{
  /* Le bloc ⟨sceau-des-frais⟩ (sa source ; les copies des fonctions sont comparées en 2). */
  const s = await sceauDesFrais(SERVICE, 'r1', LE, 'Y. B.');
  dit('le sceau du bloc est celui de la regle ecrite, calcule a part : HMAC-SHA256 sous une cle derivee de la cle de service, en base64url',
    s === MARQUE.sceau && /^[A-Za-z0-9_-]{43}$/.test(s ?? ''), [s, MARQUE.sceau]);
  dit('... sans cle de service ou sans rendez-vous, rien ne se scelle',
    (await sceauDesFrais('', 'r1', LE, 'Y. B.')) === null && (await sceauDesFrais(SERVICE, '', LE, 'Y. B.')) === null, '');
  const v = (rdvId: string, rdv: unknown, cle = SERVICE) => marqueScellee(cle, rdvId, rdv);
  const verdicts: [string, boolean][] = [['bonne', await v('r1', { fraisOfferts: MARQUE })]];
  for (const [nom, m] of FAUSSES('r1', 'r2')) verdicts.push([nom, await v('r1', { fraisOfferts: m })]);
  for (const [nom, rdv] of [['sans marque', {}], ['marque illisible', { fraisOfferts: true }], ['sceau vide', { fraisOfferts: { ...MARQUE, sceau: '' } }], ['sceau qui n est pas un texte', { fraisOfferts: { ...MARQUE, sceau: 42 } }], ['rien', null]] as [string, unknown][]) verdicts.push([nom, await v('r1', rdv)]);
  verdicts.push(['bonne, mais la fonction sans cle', await v('r1', { fraisOfferts: MARQUE }, '')]);
  verdicts.push(['bonne, lue pour un autre rendez-vous', await v('r2', { fraisOfferts: MARQUE })]);
  dit('le verdict du sceau : oui pour la bonne marque, de CE rendez-vous ; non pour toute autre (sans sceau, autre rendez-vous, par ou le retouches, tronque, autre cle, illisible)',
    verdicts[0][1] === true && verdicts.slice(1).every(([, x]) => x === false), verdicts.filter(([nom, x]) => x !== (nom === 'bonne')));
  const src = lis('src/shared/sceau-des-frais.ts');
  const bloc = src.slice(src.indexOf('/* ⟨sceau-des-frais⟩ */'), src.indexOf('/* ⟨/sceau-des-frais⟩ */'));
  dit('... compare a temps constant (memeCle, bloc cle-du-cron), jamais par ===',
    /return attendu !== null && memeCle\(attendu, m\.sceau\);/.test(bloc) && !/(attendu|m\.sceau)\s*[!=]==?\s*(attendu|m\.sceau)/.test(bloc), '');
}
{
  const l = laMarqueDesFrais;
  dit('la marque lue (le Trone) : qui, quand, et son sceau ; sans sceau, ou sans date lisible, elle ne vaut rien',
    egal(l({ fraisOfferts: MARQUE }), MARQUE)
    && [undefined, null, {}, { fraisOfferts: true }, { fraisOfferts: 'oui' }, { fraisOfferts: [] }, { fraisOfferts: { par: 'Y. B.' } }, { fraisOfferts: { par: 'Y. B.', le: LE } },
      { fraisOfferts: { par: 'Y. B.', le: LE, sceau: '' } }, { fraisOfferts: { par: 'Y. B.', le: LE, sceau: '   ' } }, { fraisOfferts: { par: 'Y. B.', le: LE, sceau: 42 } },
      { fraisOfferts: { ...MARQUE, le: 'pas une date' } }, { fraisOfferts: { ...MARQUE, le: '' } }]
      .every((x) => l(x) === null),
    [l({ fraisOfferts: { par: 'Y. B.', le: LE } }), l({ fraisOfferts: { ...MARQUE, le: 'pas une date' } }), l({ fraisOfferts: true })]);
  dit('... sans nom, « la direction » ; un nom trop long se coupe a 60 signes',
    l({ fraisOfferts: { le: LE, sceau: 's' } })?.par === 'la direction' && l({ fraisOfferts: { par: '   ', le: LE, sceau: 's' } })?.par === 'la direction'
    && (l({ fraisOfferts: { par: 'X'.repeat(90), le: LE, sceau: 's' } })?.par.length ?? 0) === 60, l({ fraisOfferts: { le: LE, sceau: 's' } }));
  const f = M.fraisOffertsDuRdv;
  dit('la marque crue au serveur : seulement avec le verdict du sceau ; sans lui, rien, meme d une marque parfaite',
    egal(f({ fraisOfferts: MARQUE }, true), MARQUE) && f({ fraisOfferts: MARQUE }, false) === null && f({ fraisOfferts: { par: 'Y. B.', le: LE } }, true) === null,
    [f({ fraisOfferts: MARQUE }, false)]);
}
{
  const o = M.lesFraisOfferts;
  dit('l offre : la marque scellee du rendez-vous d abord, d ou que vienne la demande ; elle n est jamais refusee',
    egal(o({ rdv: { fraisOfferts: MARQUE }, scellee: true }), { offerts: true, source: 'rdv', par: 'Y. B.' })
    && egal(o({ rdv: { fraisOfferts: MARQUE }, scellee: true, demandee: true, direction: null }), { offerts: true, source: 'rdv', par: 'Y. B.' }), o({ rdv: { fraisOfferts: MARQUE }, scellee: true, demandee: true }));
  dit('... la meme marque sans le verdict du sceau : rien d offert (et refusee si on la demande sans etre la direction)',
    egal(o({ rdv: { fraisOfferts: MARQUE }, scellee: false }), { offerts: false })
    && egal(o({ rdv: { fraisOfferts: MARQUE }, scellee: false, demandee: true, direction: null }), { offerts: false, refuses: true }), o({ rdv: { fraisOfferts: MARQUE }, scellee: false }));
  dit('... au comptoir : demandee ET la direction verifiee ; sinon refusee, a voix haute ; pas demandee, rien',
    egal(o({ rdv: {}, scellee: false, demandee: true, direction: { par: 'Y. B.' } }), { offerts: true, source: 'comptoir', par: 'Y. B.' })
    && egal(o({ rdv: {}, scellee: false, demandee: true, direction: null }), { offerts: false, refuses: true })
    && egal(o({ rdv: {}, scellee: false, demandee: false, direction: { par: 'Y. B.' } }), { offerts: false })
    && egal(o({ rdv: {}, scellee: false }), { offerts: false }), [o({ rdv: {}, scellee: false, demandee: true, direction: null }), o({ rdv: {}, scellee: false, demandee: false, direction: { par: 'Y. B.' } })]);
}
{
  const base = { reference: REF(1), origine: 'comptoir' as const, rdvId: 'r1', pieceId: 'p1', branchId: 'br-1', msisdn: '0197000011', resteXof: 30000, pourboireXof: 0 };
  const avec = M.demandeDeReglement({ ...base });
  const offerte = M.demandeDeReglement({ ...base, par: 'Y. B.', fraisOfferts: { par: 'Y. B.' } });
  const merci = M.demandeDeReglement({ ...base, pourboireXof: 2000, par: 'Y. B.', fraisOfferts: { par: 'Y. B.' } });
  dit('la demande ordinaire : 1,6 % de plus (480 F sur 30 000 F)', typeof avec !== 'string' && avec.frais_ajoutes_xof === 480 && avec.montant_xof === 30480 && avec.demande_par === 'la cliente, au comptoir', avec);
  dit('la demande offerte : 0 F de frais, MTN demande le reste seul, et le registre dit qui les offre',
    typeof offerte !== 'string' && offerte.frais_ajoutes_xof === 0 && offerte.montant_xof === 30000 && offerte.reste_xof === 30000
    && offerte.demande_par === 'Y. B., au Trône · frais offerts par Y. B.', offerte);
  dit('... avec son merci : reste et merci, rien de plus (32 000 F)', typeof merci !== 'string' && merci.frais_ajoutes_xof === 0 && merci.montant_xof === 32000 && merci.pourboire_xof === 2000, merci);
  const long = M.demandeParDit('N'.repeat(120), { par: 'Y. B.' });
  dit('... la marque reste entiere dans les 80 signes du registre, meme apres un nom tres long',
    long.length <= 80 && long.endsWith(`${M.MARQUE_DES_FRAIS_OFFERTS} par Y. B.`) && M.demandeParDit('la cliente, par son lien', null) === 'la cliente, par son lien', long);
  const c = { genre: 'reglement', frais_ajoutes_xof: 0, demande_par: 'Y. B., au Trône · frais offerts par Y. B.' };
  dit('une collecte offerte se reconnait : reglement, rien d ajoute, la marque ; jamais un essai, jamais avec des frais ajoutes, jamais sans la marque',
    M.fraisOffertsDeLaCollecte(c as never) && !M.fraisOffertsDeLaCollecte({ ...c, frais_ajoutes_xof: 480 } as never)
    && !M.fraisOffertsDeLaCollecte({ ...c, genre: 'essai' } as never) && !M.fraisOffertsDeLaCollecte({ ...c, demande_par: 'Y. B., au Trône' } as never), '');
  const quand = new Date(LE);
  const v = M.versementMtn({ reference: REF(1), montantXof: 30000, quand, msisdn: '2290197000011', fraisOfferts: true });
  const vSans = M.versementMtn({ reference: REF(1), montantXof: 30000, quand, msisdn: '2290197000011' });
  dit('le versement dit « frais offerts par la Maison » ; sans offre, rien', /· frais offerts par la Maison$/.test(v.note ?? '') && !/offerts/.test(vSans.note ?? ''), v.note);
  const t = M.traceMtn({ v, reference: REF(1), quand, pourboireXof: 0, fraisXof: 360, msisdn: '2290197000011', fraisAjoutesXof: 0, fraisOfferts: true });
  const tMenteuse = M.traceMtn({ v, reference: REF(1), quand, pourboireXof: 0, fraisXof: 390, msisdn: '2290197000011', fraisAjoutesXof: 480, fraisOfferts: true });
  dit('la trace de la piece porte fraisOfferts ; jamais quand des frais ont ete ajoutes', t.fraisOfferts === true && !('fraisAjoutesXof' in t) && !('fraisOfferts' in tMenteuse), [t, tMenteuse]);
  dit('offerte, la piece recoit tout, la Maison paie les 1,2 % de MTN (360 F), rien n entre en frais gardes',
    M.montantPourLaPiece({ montant_xof: 30000, frais_ajoutes_xof: 0 }) === 30000 && M.fraisDeMtn(30000) === 360
    && M.fraisALaChargeDeLaMaison(360, 0) === 360 && M.fraisMtnGardes(360, 0) === 0, '');
}
{
  const rdv = (x: object = {}) => ({ id: 'r1', clientId: 'c1', clientName: 'Paulette KOSSOU', date: '2026-12-16', time: '09:00', status: 'confirmé', ...x }) as never;
  const piece = { id: 'p1', kind: 'facture', status: 'émise', apptId: 'r1', lines: [{ label: 'Soin', qty: 1, unitXof: 30000 }], payments: [] } as never;
  const fiche = { name: 'Paulette KOSSOU', phone: '01 97 00 00 11' };
  const t = M.rdvsDuNumero({ msisdn: '0197000011', jour: '2026-12-16', rdvs: [{ rdv: rdv({ fraisOfferts: MARQUE }), fiche, piece, fraisScelles: true }] });
  const sans = M.rdvsDuNumero({ msisdn: '0197000011', jour: '2026-12-16', rdvs: [{ rdv: rdv(), fiche, piece, fraisScelles: true }] });
  const nonScellee = M.rdvsDuNumero({ msisdn: '0197000011', jour: '2026-12-16', rdvs: [{ rdv: rdv({ fraisOfferts: MARQUE }), fiche, piece }] });
  dit('le comptoir sait la marque scellee, et la page du comptoir la dit (« frais offerts »), sans rien d autre',
    t[0]?.fraisOfferts === true && egal(M.pageDuComptoir(t)[0], { n: 0, prenom: 'Paulette K.', etat: 'a-regler', resteXof: 30000, pourboire: true, fraisOfferts: true })
    && !('fraisOfferts' in (sans[0] ?? {})) && !('fraisOfferts' in (M.pageDuComptoir(sans)[0] ?? {})), M.pageDuComptoir(t));
  dit('... sans le verdict du sceau, le comptoir ne dit rien d offert', !('fraisOfferts' in (nonScellee[0] ?? {})) && !('fraisOfferts' in (M.pageDuComptoir(nonScellee)[0] ?? {})), nonScellee);
  const regle = M.rdvsDuNumero({ msisdn: '0197000011', jour: '2026-12-16', rdvs: [{ rdv: rdv({ fraisOfferts: MARQUE }), fiche, fraisScelles: true, piece: { id: 'p1', kind: 'facture', status: 'payée', apptId: 'r1', lines: [{ label: 'Soin', qty: 1, unitXof: 30000 }], payments: [{ id: 'e', amountXof: 30000, date: '2026-12-16' }] } as never }] });
  dit('... une seance deja reglee ne dit plus « frais offerts » au comptoir', !('fraisOfferts' in (M.pageDuComptoir(regle)[0] ?? {})), M.pageDuComptoir(regle));
}
{
  const rdv: RdvLu = { id: 'r1', clientId: 'c1', clientName: 'Paulette KOSSOU', date: '2026-12-16', status: 'confirmé', lienDeReglement: { jeton: '23456789abcdef', creeLe: LE } };
  const piece: PieceLue = { id: 'p1', kind: 'facture', status: 'émise', apptId: 'r1', lines: [{ label: 'Soin', qty: 1, unitXof: 30000, discountPct: 0 }], globalDiscountPct: 0, payments: [] };
  const quand = new Date(LE);
  const marque = pageDuLien({ rdv: { ...rdv, fraisOfferts: MARQUE } as RdvLu, piece, maintenant: quand, fraisScelles: true });
  const sans = pageDuLien({ rdv, piece, maintenant: quand, fraisScelles: true });
  const reglee = pageDuLien({ rdv: { ...rdv, fraisOfferts: MARQUE } as RdvLu, piece: { ...piece, status: 'payée', payments: [{ id: 'e', amountXof: 30000, date: '2026-12-16' }] }, maintenant: quand, fraisScelles: true });
  dit('la page Regler d un rendez-vous marque (sceau verifie) recoit fraisMtnOfferts ; sans marque, ou reglee, rien',
    (marque as { fraisMtnOfferts?: boolean }).fraisMtnOfferts === true && !('fraisMtnOfferts' in sans) && reglee.etat === 'reglee' && !('fraisMtnOfferts' in reglee), [marque, reglee.etat]);
  const sansVerdict = pageDuLien({ rdv: { ...rdv, fraisOfferts: MARQUE } as RdvLu, piece, maintenant: quand });
  const refusee = pageDuLien({ rdv: { ...rdv, fraisOfferts: MARQUE } as RdvLu, piece, maintenant: quand, fraisScelles: false });
  dit('... sans le verdict du sceau (absent ou faux), la page ne dit rien d offert', !('fraisMtnOfferts' in sansVerdict) && !('fraisMtnOfferts' in refusee), [sansVerdict, refusee]);
}
{
  dit('qui peut offrir : la direction seule ; Payer par MTN desormais ; jamais KkiaPay (il ajoute ses frais lui-meme)',
    peutOffrirLesFrais(true, 'mtn') && !peutOffrirLesFrais(false, 'mtn')
    && (['kkiapay', 'tpeKkiapay', 'qrKkiapay', 'kkiapayRecu'] as const).every((m) => !peutOffrirLesFrais(true, m)),
    (['mtn', 'kkiapay', 'tpeKkiapay', 'qrKkiapay', 'kkiapayRecu'] as const).map((m) => peutOffrirLesFrais(true, m)));
  const mtn = fraisDuMoyen('mtn', { montantXof: 30000, offerts: true });
  const mtnSans = fraisDuMoyen('mtn', { montantXof: 30000 });
  dit('la vente : MTN offert, le bouton reste a 30 000 F et la phrase le dit ; sans offre, 30 480 F',
    mtn.qui === 'offerts' && mtn.boutonXof === 30000 && mtn.elleTendXof === 30000 && /offerts/.test(mtn.phrase) && mtnSans.qui === 'maison' && mtnSans.boutonXof === 30480, [mtn, mtnSans.boutonXof]);
  const kk = fraisDuMoyen('kkiapay', { montantXof: 30000, offerts: true });
  const kkSans = fraisDuMoyen('kkiapay', { montantXof: 30000 });
  dit('... KkiaPay jamais touche : une offre ne lui retire rien, ses frais restent a sa charge',
    kk.qui === 'kkiapay' && kk.fraisXof > 0 && kk.elleTendXof > 30000 && egal(kk, kkSans), [kk, kkSans]);
}

/* ══ 2. LA VRAIE FONCTION collecte-mtn ════════════════════════════════════ */
const PROJET = 'https://projet-essai.supabase.co';
const RELAIS = 'https://relais-essai.example';
const RELAIS_CLE = 'CLE-DU-RELAIS-SECRETE';
const C_USER = '7dbbf2d7-0000-4000-8000-00000000c011';
const C_KEY = 'CLE-COLLECTE-SECRETE';
const C_ABO = 'ABO-COLLECTE-SECRET';
const ENV: Record<string, string> = {
  SUPABASE_URL: PROJET, SUPABASE_SERVICE_ROLE_KEY: SERVICE, CLE_SERVICE: 'cle-service-du-coffre',
  MOMO_RELAIS_URL: RELAIS, MOMO_RELAIS_CLE: RELAIS_CLE, MOMO_TARGET_ENV: 'mtnbenin',
  MOMO_PROD_COLLECTION_USER: C_USER, MOMO_PROD_COLLECTION_KEY: C_KEY, MOMO_PROD_COLLECTION_SUBSCRIPTION: C_ABO,
  MOMO_PROD_DISBURSEMENT_USER: 'paie-user', MOMO_PROD_DISBURSEMENT_KEY: 'CLE-PAIE-SECRETE', MOMO_PROD_DISBURSEMENT_SUBSCRIPTION: 'ABO-PAIE-SECRET',
  MOMO_PROD_COLLECTION_NUMERO: '0190000099', MOMO_PROD_COLLECTION_COMPTE: 'CompteEssai.sp',
};
const JWT_DIRECTION = 'jwt-direction';
const JWT_GERANT = 'jwt-gerant';
const JWT_EQUIPE = 'jwt-equipe';
const COMPTES: Record<string, string> = {
  [JWT_DIRECTION]: '11111111-1111-4111-8111-111111111111', [JWT_GERANT]: '33333333-3333-4333-8333-333333333333', [JWT_EQUIPE]: '22222222-2222-4222-8222-222222222222',
};
const STAFF: Record<string, { role: string; name: string }> = {
  [COMPTES[JWT_DIRECTION]]: { role: 'souverain', name: 'Y. B.' }, [COMPTES[JWT_GERANT]]: { role: 'gerant', name: 'G. D.' }, [COMPTES[JWT_EQUIPE]]: { role: 'coiffeuse', name: 'A. K.' },
};

type Ligne = Record<string, any>;
let T: Record<string, Ligne[]> = {};
let journal: { methode: string; chemin: string; origine: string; h: Record<string, string>; corps: any }[] = [];
let rtp = new Map<string, { corps: any; lu: number }>();
let horloge = 0;
const remiseAZero = () => {
  journal = []; rtp = new Map();
  T = { staff: [], collectes_mtn: [], collecte_mtn_reglage: [{ id: 1, ouverte: true, rappel: true }], appointments: [], invoices: [], clients: [], cashboxes: [], expenses: [], entrees_hors_activite: [], edge_rate_limits: [], documents: [] };
};
const estampe = () => new Date(Date.parse('2026-01-01T00:00:00Z') + (++horloge) * 1000).toISOString();
const rep = (status: number, corps?: unknown) => new Response(corps === undefined ? '' : JSON.stringify(corps), { status, headers: { 'content-type': 'application/json' } });
const chemin = (r: any, k: string) => { let v = r; for (const m of k.split(/->>?/)) v = v == null ? undefined : v[m]; return v; };
const filtreDe = (url: URL) => {
  const f: ((r: any) => boolean)[] = [];
  for (const [k, v] of url.searchParams) {
    if (['select', 'order', 'limit'].includes(k)) continue;
    if (v.startsWith('eq.')) f.push((r) => String(chemin(r, k)) === v.slice(3));
    else if (v.startsWith('in.(')) { const l = v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')); f.push((r) => l.includes(String(chemin(r, k)))); }
    else if (v.startsWith('gte.')) f.push((r) => String(chemin(r, k) ?? '') >= v.slice(4));
    else if (v.startsWith('lt.')) f.push((r) => String(chemin(r, k) ?? '') < v.slice(3));
    else if (v === 'is.null') f.push((r) => chemin(r, k) == null);
    else f.push(() => false);
  }
  return (r: any) => f.every((x) => x(r));
};
/* La contrainte du registre (0200, 0241) : montant = reste + merci + frais ajoutés. */
const contrainteDuRegistre = (r: any) => /^22901\d{8}$/.test(r.msisdn) && r.montant_xof >= 1 && r.montant_xof <= 2_000_000
  && typeof r.demande_par === 'string' && r.demande_par.length >= 1 && r.demande_par.length <= 80
  && ((r.genre === 'reglement' && r.rdv_id && r.piece_id && r.reste_xof >= 1 && r.montant_xof === r.reste_xof + r.pourboire_xof + (r.frais_ajoutes_xof ?? 0))
    || (r.genre === 'essai' && !r.rdv_id && r.montant_xof <= 500 && !(r.frais_ajoutes_xof > 0)));

function base(url: URL, methode: string, h: Record<string, string>, corps: any): Response {
  if (h.apikey !== SERVICE || h.authorization !== `Bearer ${SERVICE}`) return rep(401, { message: 'service attendu' });
  const table = url.pathname.replace('/rest/v1/', '');
  if (table === 'staff') {
    const uid = url.searchParams.get('user_id')?.replace(/^eq\./, '') ?? '';
    return rep(200, STAFF[uid] ? [STAFF[uid]] : []);
  }
  if (table === 'rpc/verse_sur_la_piece') return rep(200, verseSurLaPiece(T as never, corps?.p_piece_id, corps?.p_versement, new Date().toISOString()));
  const lignes = T[table];
  if (!lignes) return rep(404, { message: `table inconnue ${table}` });
  const garde = filtreDe(url);
  const cle = table === 'collectes_mtn' ? 'reference' : table === 'edge_rate_limits' ? null : 'id';
  if (methode === 'GET') {
    let l = lignes.filter(garde).map((r) => structuredClone(r));
    const lim = Number(url.searchParams.get('limit') ?? 0);
    if (lim) l = l.slice(0, lim);
    return rep(200, l);
  }
  if (methode === 'POST') {
    const r = { ...corps };
    if (table === 'collectes_mtn') {
      if (!contrainteDuRegistre(r)) return rep(400, { code: '23514' });
      Object.assign(r, { tentatives: 0, demande_le: new Date().toISOString(), ...r });
    }
    if (table === 'edge_rate_limits') r.at = new Date().toISOString();
    if (cle && lignes.some((x) => x[cle] === r[cle])) return /ignore-duplicates/.test(h.prefer ?? '') ? rep(201) : rep(409, { code: '23505' });
    if (table !== 'collectes_mtn' && table !== 'edge_rate_limits') r.updated_at = estampe();
    lignes.push(r);
    return rep(201);
  }
  if (methode === 'PATCH') {
    const touches = lignes.filter(garde);
    for (const t of touches) { Object.assign(t, corps); if (table !== 'collectes_mtn') t.updated_at = estampe(); }
    return rep(200, touches.map((t) => structuredClone(t)));
  }
  return rep(405);
}

/* Le relais MTN : 01 97 00 00 11 dit « réussi » dès la première lecture. */
function mtn(url: URL, methode: string, h: Record<string, string>, corps: any): Response {
  if (h['x-relais-cle'] !== RELAIS_CLE || h['ocp-apim-subscription-key'] !== C_ABO) return rep(403, { message: 'refusé' });
  const p = url.pathname;
  if (methode === 'POST' && p === '/collection/token/') return rep(200, { access_token: 'JETON-COLLECTE-SECRET', token_type: 'access_token', expires_in: 3600 });
  if (h.authorization !== 'Bearer JETON-COLLECTE-SECRET') return rep(401, { message: 'jeton' });
  let m: RegExpMatchArray | null;
  if (methode === 'GET' && (m = p.match(/^\/collection\/v1_0\/accountholder\/msisdn\/(\d+)\/active$/))) return rep(200, { result: true });
  if (methode === 'GET' && /\/basicuserinfo$/.test(p)) return rep(404, { code: 'NOT_FOUND' });
  if (methode === 'POST' && p === '/collection/v1_0/requesttopay') {
    const ref = h['x-reference-id'];
    if (corps?.currency !== 'XOF' || !/^\d+$/.test(corps?.amount ?? '') || corps?.externalId !== ref) return rep(400, { code: 'INVALID_REQUEST' });
    if (rtp.has(ref)) return rep(409, { code: 'RESOURCE_ALREADY_EXIST' });
    rtp.set(ref, { corps, lu: 0 });
    return rep(202);
  }
  if (methode === 'GET' && (m = p.match(/^\/collection\/v1_0\/requesttopay\/([^/]+)$/))) {
    const t = rtp.get(m[1]);
    if (!t) return rep(404, { code: 'RESOURCE_NOT_FOUND' });
    t.lu++;
    return rep(200, { amount: t.corps.amount, currency: 'XOF', externalId: m[1], payer: t.corps.payer, status: 'SUCCESSFUL', financialTransactionId: `9${String(t.lu).padStart(3, '0')}${m[1].slice(0, 4)}` });
  }
  return rep(404, { message: `inattendu ${methode} ${p}` });
}

const gestionnaires: ((req: Request) => Promise<Response>)[] = [];
async function fauxFetch(entree: unknown, init: RequestInit = {}): Promise<Response> {
  const url = new URL(String(entree));
  const methode = (init.method ?? 'GET').toUpperCase();
  const h = Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), String(v)]));
  const corps = init.body ? JSON.parse(String(init.body)) : undefined;
  journal.push({ methode, chemin: url.pathname, origine: url.origin, h, corps });
  if (url.origin === PROJET && url.pathname === '/auth/v1/user') {
    const jwt = (h.authorization ?? '').replace('Bearer ', '');
    return COMPTES[jwt] ? rep(200, { id: COMPTES[jwt] }) : rep(401, { message: 'jeton' });
  }
  if (url.origin === PROJET && url.pathname.startsWith('/rest/v1/')) return base(url, methode, h, corps);
  if (url.origin === RELAIS) return mtn(url, methode, h, corps);
  return rep(599, { message: `hors du monde simule : ${url.origin}` });
}
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (f: (req: Request) => Promise<Response>) => { gestionnaires.push(f); } };
(globalThis as any).fetch = fauxFetch;
await import(pathToFileURL(process.env.FRAIS_COLLECTE as string).href);

let ip = 1;
const appelle = async (init: RequestInit = {}) => {
  const r = await gestionnaires[0](new Request(`${PROJET}/functions/v1/collecte-mtn`, { ...init, headers: { 'x-forwarded-for': `10.0.0.${ip}`, ...((init.headers ?? {}) as Record<string, string>) } }));
  const t = await r.text();
  let o: any = null; try { o = JSON.parse(t); } catch { o = null; }
  return { status: r.status, o, t };
};
const poste = (jwt: string | null, corps: object) => appelle({ method: 'POST', headers: { ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}), 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
const page = (corps: object) => poste('cle-anon-publique', corps);
const collecte = (ref: string) => T.collectes_mtn.find((c) => c.reference === ref);
const demandesMtn = () => journal.filter((j) => j.origine === RELAIS && j.methode === 'POST' && j.chemin === '/collection/v1_0/requesttopay');
const pieceDe = (id: string) => T.invoices.find((x) => x.id === id)?.data;
const rdvDe = (id: string) => T.appointments.find((x) => x.id === id)?.data;
const JOUR = new Date(Date.now() + 3_600_000).toISOString().slice(0, 10);
const JETON = '23456789abcdef';
const NUMERO = '01 97 00 00 11';

/** Une cliente, son rendez-vous du jour (son lien), sa pièce de 30 000 F. */
function seance(o: { rdv?: object; du?: number } = {}) {
  T.clients.push({ id: 'c1', branch_id: 'br-1', data: { id: 'c1', name: 'Paulette KOSSOU', phone: NUMERO } });
  T.appointments.push({ id: 'r1', branch_id: 'br-1', updated_at: estampe(), data: {
    id: 'r1', clientId: 'c1', clientName: 'Paulette KOSSOU', date: JOUR, time: '09:00', status: 'confirmé', payments: [],
    lienDeReglement: { jeton: JETON, creeLe: '2026-12-16T08:00:00Z' }, ...(o.rdv ?? {}),
  } });
  T.invoices.push({ id: 'p1', branch_id: 'br-1', updated_at: estampe(), data: {
    id: 'p1', kind: 'facture', status: 'émise', apptId: 'r1', clientId: 'c1', date: JOUR,
    lines: [{ label: 'SÍNSIN Essentiel', qty: 1, unitXof: o.du ?? 30000 }], payments: [],
  } });
}
const trone = (jwt: string, x: object = {}) => poste(jwt, { action: 'demander-trone', rdvId: 'r1', numero: NUMERO, pourboireXof: 0, ...x });

{
  remiseAZero();
  const g = await appelle({ method: 'GET' });
  dit('collecte-mtn dit sa version : 2026-12-17-a (vague D)', g.o?.version === '2026-12-17-a', g.t);
  dit('la fonction porte la copie exacte des regles (collecte-copie-serveur) et regler-la-seance aussi (regler-copie-serveur)',
    ecartsDesCopies(racine).length === 0 && copieAttendue(racine) === copieDuServeur(racine), ecartsDesCopies(racine).join(' ; '));
  const bloc = (f: string) => { const t = lis(f); const i = t.indexOf('/* ⟨sceau-des-frais⟩ */'); const k = t.indexOf('/* ⟨/sceau-des-frais⟩ */'); return i < 0 || k < i ? null : t.slice(i, k); };
  const source = bloc('src/shared/sceau-des-frais.ts');
  dit('le bloc du sceau est le meme, au signe pres, dans sa source, dans collecte-mtn (qui scelle et verifie) et dans regler-la-seance (qui verifie)',
    !!source && source.length > 500 && bloc('supabase/functions/collecte-mtn/index.ts') === source && bloc('supabase/functions/regler-la-seance/index.ts') === source, '');
  const f = sansCommentaires(lis('supabase/functions/collecte-mtn/index.ts'));
  dit('collecte-mtn verifie le sceau pour CE rendez-vous, par la cle de service, a la demande et au comptoir',
    /const scellee = await marqueScellee\(env\('SUPABASE_SERVICE_ROLE_KEY'\), rdv\.id, rdv\.data\);\s*const offerts = lesFraisOfferts\(\{ rdv: rdv\.data, scellee,/.test(f)
    && /const fraisScelles = await marqueScellee\(env\('SUPABASE_SERVICE_ROLE_KEY'\), l\.id, l\.data\);\s*rdvs\.push\(\{[^\n]*, fraisScelles \}\);/.test(f)
    && (f.match(/marqueScellee\(/g) ?? []).length === 3, (f.match(/.{0,80}marqueScellee\(.{0,80}/g) ?? []));
  const s = f.slice(f.indexOf('async function scellerLesFrais('), f.indexOf('async function statut('));
  dit('sceller-les-frais ne lit du corps que rdvId : ni par, ni le, ni sceau du navigateur',
    s.length > 200 && (s.match(/corps\.[A-Za-z]+/g) ?? []).every((x) => x === 'corps.rdvId') && /const le = new Date\(\)\.toISOString\(\);/.test(s) && /const par = String\(qui\.par \?\? ''\)/.test(s), (s.match(/corps\.[A-Za-z]+/g) ?? []));
}
const sceller = (jwt: string | null, x: object = {}) => poste(jwt, { action: 'sceller-les-frais', rdvId: 'r1', ...x });
{
  /* SCELLER LES FRAIS : la direction seule, son nom en base, l'heure du serveur. */
  remiseAZero(); ip = 30; seance();
  const avant = Date.now();
  const r = await sceller(JWT_DIRECTION, { par: 'Nom Invente', le: '2020-01-01T00:00:00.000Z', sceau: 'sceau-du-navigateur' });
  const apres = Date.now();
  dit('sceller-les-frais, la direction : le trio du serveur ; par = son nom en base (pas celui du corps), le = l heure du serveur, le sceau de la regle',
    r.status === 200 && r.o?.par === 'Y. B.' && typeof r.o?.le === 'string' && Date.parse(r.o.le) >= avant - 1000 && Date.parse(r.o.le) <= apres + 1000
    && r.o?.sceau === sceauAttendu('r1', r.o.le, 'Y. B.') && !/Invente|2020-01-01|sceau-du-navigateur/.test(r.t), r.t);
  dit('... le serveur n ecrit rien sur le rendez-vous : la fiche ecrit le trio rendu',
    !('fraisOfferts' in (rdvDe('r1') ?? {})) && !journal.some((j) => j.methode === 'PATCH' && /appointments/.test(j.chemin)), rdvDe('r1'));
  const g = await sceller(JWT_GERANT);
  dit('... le gerant aussi, a son nom', g.status === 200 && g.o?.par === 'G. D.' && g.o?.sceau === sceauAttendu('r1', g.o.le, 'G. D.'), g.t);
  const refus: [string, string | null][] = [['l equipe (coiffeuse)', JWT_EQUIPE], ['la cle de service', SERVICE], ['la cle du coffre', 'cle-service-du-coffre'], ['sans jeton', null], ['la cle publique', 'cle-anon-publique']];
  const vus: string[] = [];
  for (const [nom, jwt] of refus) {
    const x = await sceller(jwt);
    if (!(x.status === 403 && !x.o?.sceau && !x.o?.par && !/"sceau"/.test(x.t))) vus.push(`${nom}: ${x.status} ${x.t}`);
  }
  dit('sceller-les-frais refusee (403, aucun sceau) : l equipe hors direction, la cle de service, la cle du coffre, sans jeton, la cle publique', vus.length === 0, vus);
  const absent = await sceller(JWT_DIRECTION, { rdvId: 'r-inconnu' });
  const illisible = await sceller(JWT_DIRECTION, { rdvId: 'r1/../x' });
  dit('... un rendez-vous absent de la base : 404 ; un identifiant illisible : 400 ; aucun sceau', absent.status === 404 && !absent.o?.sceau && illisible.status === 400 && !illisible.o?.sceau, [absent.t, illisible.t]);
  /* Sans la clé de service du sceau (la base reste lisible par SERVICE_KEY). */
  delete ENV.SUPABASE_SERVICE_ROLE_KEY; ENV.SERVICE_KEY = SERVICE;
  const sansCle = await sceller(JWT_DIRECTION).finally(() => { ENV.SUPABASE_SERVICE_ROLE_KEY = SERVICE; delete ENV.SERVICE_KEY; });
  dit('... sans la cle de service : 500, dit, et rien n est scelle', sansCle.status === 500 && !sansCle.o?.sceau && /clé de service manque/.test(sansCle.o?.erreur ?? ''), sansCle.t);
}
{
  /* LA CHAÎNE ENTIÈRE : la direction scelle, la fiche écrit le trio, l'équipe envoie du Trône. */
  remiseAZero(); ip = 31; seance();
  const s = await sceller(JWT_DIRECTION);
  rdvDe('r1').fraisOfferts = { par: s.o?.par, le: s.o?.le, sceau: s.o?.sceau };
  const r = await trone(JWT_EQUIPE);
  dit('la chaine : la direction scelle, la fiche ecrit le trio, l equipe envoie du Trone : 0 F de frais, offerts par la direction a son nom',
    s.status === 200 && r.o?.fraisOfferts === true && collecte(r.o?.reference)?.frais_ajoutes_xof === 0 && collecte(r.o?.reference)?.demande_par === 'A. K., au Trône · frais offerts par Y. B.', [s.t, r.t]);
}
{
  /* LES FAUSSES MARQUES (contre-relecture M2), contre la vraie collecte-mtn : par le lien, au comptoir, du Trône. */
  let k = 0;
  for (const [nom, fausse] of FAUSSES('r1', 'r2')) {
    remiseAZero(); ip = 40 + k++; seance({ rdv: { fraisOfferts: fausse } });
    const lien = await page({ action: 'demander', jeton: JETON, msisdn: NUMERO });
    const cl = collecte(lien.o?.reference);
    const liste = await page({ action: 'comptoir', numero: NUMERO });
    remiseAZero(); ip = 40 + k++; seance({ rdv: { fraisOfferts: fausse } });
    const tr = await trone(JWT_EQUIPE);
    const ct = collecte(tr.o?.reference);
    dit(`collecte-mtn, une marque ${nom} : absente ; par le lien 30 480 F, le comptoir ne dit rien d offert, du Trone 30 480 F`,
      lien.status === 200 && cl?.frais_ajoutes_xof === 480 && cl?.montant_xof === 30480 && !('fraisOfferts' in (lien.o ?? {})) && !/offerts/.test(cl?.demande_par ?? '')
      && liste.o?.rdvs?.length === 1 && !('fraisOfferts' in (liste.o.rdvs[0] ?? {}))
      && tr.status === 200 && ct?.frais_ajoutes_xof === 480 && !('fraisOfferts' in (tr.o ?? {})) && !/offerts/.test(ct?.demande_par ?? ''), [lien.t, liste.t, tr.t]);
  }
}
{
  /* L'équipe coche « Offrir les frais » (ou trafique la requête) : le serveur ne la croit pas. */
  remiseAZero(); ip = 10; seance();
  const r = await trone(JWT_EQUIPE, { fraisOfferts: true, offertsPar: 'Nom Invente' });
  const c = collecte(r.o?.reference);
  dit('l equipe envoie fraisOfferts : ignore par le serveur, la demande part frais compris (30 480 F), et la reponse dit le refus',
    r.status === 200 && r.o?.fraisOffertsRefuses === true && !('fraisOfferts' in (r.o ?? {})) && c?.frais_ajoutes_xof === 480 && c?.montant_xof === 30480
    && demandesMtn()[0]?.corps?.amount === '30480', r.t);
  dit('... le registre ne porte ni la marque ni le nom envoye par le navigateur', c?.demande_par === 'A. K., au Trône' && !/Invente|offerts/.test(JSON.stringify(c)), c);
}
{
  /* La direction offre au comptoir : sa session et son rôle relus en base. */
  remiseAZero(); ip = 11; seance();
  const r = await trone(JWT_DIRECTION, { fraisOfferts: true, offertsPar: 'Nom Invente' });
  const ref = r.o?.reference;
  const c = collecte(ref);
  dit('la direction offre : la demande part a 0 F de frais, MTN demande 30 000 F, la reponse le dit',
    r.status === 200 && r.o?.fraisOfferts === true && !r.o?.fraisOffertsRefuses && c?.frais_ajoutes_xof === 0 && c?.montant_xof === 30000 && demandesMtn()[0]?.corps?.amount === '30000', r.t);
  dit('... le registre dit qui les offre, par son nom en base (jamais celui du navigateur)',
    c?.demande_par === 'Y. B., au Trône · frais offerts par Y. B.' && !/Invente/.test(JSON.stringify(T.collectes_mtn)), c?.demande_par);
  const s = await page({ action: 'statut', reference: ref });
  const p = pieceDe('p1');
  const v = p?.payments?.[0];
  const trace = p?.reglementsEnLigne?.[0];
  dit('recu : la piece recoit TOUT (30 000 F, mtn-<reference>), soldee, et le versement dit « frais offerts par la Maison »',
    s.o?.etat === 'recu' && p?.status === 'payée' && p?.payments?.length === 1 && v?.id === `mtn-${ref}` && v?.amountXof === 30000 && /· frais offerts par la Maison$/.test(v?.note ?? ''), p);
  dit('... la trace de la piece porte fraisOfferts, sans frais ajoutes ; le rendez-vous suit au meme montant',
    trace?.fraisOfferts === true && !('fraisAjoutesXof' in (trace ?? {})) && trace?.fraisXof === 360 && rdvDe('r1')?.paidXof === 30000 && rdvDe('r1')?.payments?.[0]?.id === v?.id, trace);
  const dep = T.expenses.find((e) => e.id === `exp-mtn-${ref}`);
  dit('... la Maison paie les 1,2 % de MTN (360 F, une depense exp-mtn-<reference>) ; rien n entre en frais gardes',
    T.expenses.length === 1 && dep?.data?.amountXof === 360 && T.entrees_hors_activite.length === 0, { e: T.expenses, h: T.entrees_hors_activite });
  /* La vente rapproche une collecte avec les mêmes identifiants : la même dépense, aucune entrée de plus. */
  const vente = laCollecteDeLaVente(c as never);
  const frais = lesFraisDeLaCollecte(vente, { branchId: 'br-1', jour: JOUR });
  dit('... la vente, si elle la rapprochait, ecrirait la meme depense au meme identifiant, et rien d autre : rien deux fois, rien perdu',
    vente.montantXof === 30000 && vente.fraisAjoutesXof === 0 && frais.depense?.id === dep?.id && frais.depense?.amountXof === dep?.data?.amountXof && frais.entree === null, { vente, frais });
}
{
  remiseAZero(); ip = 12; seance();
  const r = await trone(JWT_GERANT, { fraisOfferts: true });
  dit('le gerant est de la direction : il offre aussi', r.o?.fraisOfferts === true && collecte(r.o?.reference)?.frais_ajoutes_xof === 0 && /frais offerts par G\. D\.$/.test(collecte(r.o?.reference)?.demande_par ?? ''), r.t);
}
{
  remiseAZero(); ip = 13; seance();
  const r = await trone(JWT_DIRECTION);
  dit('la direction sans cocher : les frais restent (480 F), rien n est offert de soi-meme', r.o?.fraisOfferts === undefined && collecte(r.o?.reference)?.frais_ajoutes_xof === 480 && collecte(r.o?.reference)?.demande_par === 'Y. B., au Trône', r.t);
}
{
  /* La marque d'avance, par le lien de la cliente. */
  remiseAZero(); ip = 14; seance({ rdv: { fraisOfferts: MARQUE } });
  const r = await page({ action: 'demander', jeton: JETON, msisdn: NUMERO, pourboireXof: 2000 });
  const c = collecte(r.o?.reference);
  dit('rendez-vous marque, par son lien : 0 F de frais, MTN demande reste et merci (32 000 F), la reponse le dit',
    r.status === 200 && r.o?.fraisOfferts === true && c?.frais_ajoutes_xof === 0 && c?.montant_xof === 32000 && demandesMtn()[0]?.corps?.amount === '32000'
    && c?.demande_par === 'la cliente, par son lien · frais offerts par Y. B.', r.t);
  await page({ action: 'statut', reference: r.o?.reference });
  const p = pieceDe('p1');
  dit('... recu : 30 000 F sur la piece, 2 000 F de merci, la Maison paie 384 F de frais MTN, rien en frais gardes',
    p?.status === 'payée' && p?.payments?.[0]?.amountXof === 30000 && p?.tipXof === 2000 && T.expenses[0]?.data?.amountXof === 384 && T.entrees_hors_activite.length === 0, { p, e: T.expenses });
}
{
  /* La marque d'avance, au comptoir (le QR de la Maison). */
  remiseAZero(); ip = 15; seance({ rdv: { fraisOfferts: MARQUE } });
  const liste = await page({ action: 'comptoir', numero: NUMERO });
  dit('le comptoir dit « frais offerts » sur son rendez-vous marque', liste.o?.rdvs?.length === 1 && liste.o.rdvs[0].fraisOfferts === true && liste.o.rdvs[0].resteXof === 30000, liste.t);
  const r = await page({ action: 'demander', comptoir: { numero: NUMERO, n: 0 } });
  dit('... et sa demande part a 0 F de frais', r.status === 200 && r.o?.fraisOfferts === true && collecte(r.o?.reference)?.frais_ajoutes_xof === 0 && collecte(r.o?.reference)?.montant_xof === 30000, r.t);
}
{
  /* La marque d'avance, depuis la vente, par n'importe qui de l'équipe. */
  remiseAZero(); ip = 16; seance({ rdv: { fraisOfferts: MARQUE } });
  const r = await trone(JWT_EQUIPE);
  dit('rendez-vous marque, envoye du Trone par l equipe : 0 F de frais (la marque relue en base suffit)',
    r.o?.fraisOfferts === true && collecte(r.o?.reference)?.frais_ajoutes_xof === 0 && collecte(r.o?.reference)?.demande_par === 'A. K., au Trône · frais offerts par Y. B.', r.t);
  remiseAZero(); ip = 17; seance({ rdv: { fraisOfferts: MARQUE } });
  const r2 = await trone(JWT_EQUIPE, { fraisOfferts: true });
  dit('... et sa case cochee en plus n est pas un refus : la marque l emporte', r2.o?.fraisOfferts === true && !r2.o?.fraisOffertsRefuses && collecte(r2.o?.reference)?.frais_ajoutes_xof === 0, r2.t);
}
{
  /* Le navigateur de la cliente ne décide rien. */
  remiseAZero(); ip = 18; seance();
  const r = await page({ action: 'demander', jeton: JETON, msisdn: NUMERO, fraisOfferts: true, offertsPar: 'Y. B.' });
  dit('la page envoie fraisOfferts : ignore, 480 F de frais, la reponse ne dit pas « offerts »',
    r.status === 200 && collecte(r.o?.reference)?.frais_ajoutes_xof === 480 && !('fraisOfferts' in (r.o ?? {})) && !/offerts/.test(collecte(r.o?.reference)?.demande_par ?? ''), r.t);
  remiseAZero(); ip = 19; seance();
  const r2 = await page({ action: 'demander', jeton: JETON, msisdn: NUMERO, fraisOfferts: MARQUE, rdv: { fraisOfferts: MARQUE }, data: { fraisOfferts: MARQUE } });
  dit('... une marque glissee dans la requete n est pas celle du rendez-vous : 480 F', collecte(r2.o?.reference)?.frais_ajoutes_xof === 480 && !('fraisOfferts' in (r2.o ?? {})), r2.t);
  remiseAZero(); ip = 20; seance();
  const r3 = await page({ action: 'demander', comptoir: { numero: NUMERO, n: 0 }, fraisOfferts: true });
  dit('... au comptoir non plus', collecte(r3.o?.reference)?.frais_ajoutes_xof === 480 && !('fraisOfferts' in (r3.o ?? {})), r3.t);
}
{
  remiseAZero(); ip = 21; seance({ rdv: { fraisOfferts: true } });
  const r = await page({ action: 'demander', jeton: JETON, msisdn: NUMERO });
  dit('une marque illisible sur le rendez-vous (sans qui ni quand) ne vaut rien : 480 F', collecte(r.o?.reference)?.frais_ajoutes_xof === 480 && !r.o?.fraisOfferts, r.t);
  remiseAZero(); ip = 22; seance();
  const r2 = await page({ action: 'demander', jeton: JETON, msisdn: NUMERO, pourboireXof: 2000 });
  await page({ action: 'statut', reference: r2.o?.reference });
  const p = pieceDe('p1');
  dit('sans marque ni offre, rien ne change : 512 F sur 32 000 F, la piece recoit 30 000 F et le merci, 122 F en frais gardes, aucune depense',
    collecte(r2.o?.reference)?.montant_xof === 32512 && p?.payments?.[0]?.amountXof === 30000 && p?.tipXof === 2000 && !/offerts/.test(p?.payments?.[0]?.note ?? '')
    && !('fraisOfferts' in (p?.reglementsEnLigne?.[0] ?? {})) && T.expenses.length === 0 && T.entrees_hors_activite[0]?.data?.amountXof === 122, { p, h: T.entrees_hors_activite });
}
{
  /* Une collecte offerte « à rapprocher » : la vente la pose, ses frais avec les identifiants du serveur. */
  remiseAZero(); ip = 23; seance({ rdv: { fraisOfferts: MARQUE } });
  const r = await page({ action: 'demander', jeton: JETON, msisdn: NUMERO });
  pieceDe('p1').status = 'annulée';
  await page({ action: 'statut', reference: r.o?.reference });
  const c = collecte(r.o?.reference);
  const vente = laCollecteDeLaVente(c as never);
  const frais = lesFraisDeLaCollecte(vente, { branchId: 'br-1', jour: JOUR });
  dit('une collecte offerte a rapprocher : le serveur n ecrit aucun frais ; la vente posera 30 000 F et la depense de 360 F sous exp-mtn-<reference>, sans entree',
    c?.a_rapprocher === 'piece_annulee' && T.expenses.length === 0 && T.entrees_hors_activite.length === 0
    && vente.montantXof === 30000 && vente.pourboireXof === 0 && frais.depense?.id === `exp-mtn-${c?.reference}` && frais.depense?.amountXof === 360 && frais.entree === null, { c, vente, frais });
}

/* ══ 3. LA VRAIE FONCTION regler-la-seance ════════════════════════════════ */
type Row = { id: string; branch_id?: string; data?: any; [k: string]: any };
const db: Record<string, Row[]> = {};
const lit = (r: Row, col: string): unknown => {
  if (!col.startsWith('data')) return r[col];
  let x: any = r.data;
  for (const p of col.replace(/^data/, '').split(/->>?/).filter(Boolean)) x = x?.[p];
  return x;
};
class Requete {
  filtres: ((r: Row) => boolean)[] = [];
  mode: 'select' | 'insert' | 'update' = 'select';
  valeur: any = null; lim = Infinity; seul = false; compte = false; rend = false;
  constructor(public table: string) {}
  select(_c?: string, o?: { count?: string; head?: boolean }) { if (this.mode === 'update') this.rend = true; if (o?.count) this.compte = true; return this; }
  eq(c: string, v: unknown) { this.filtres.push((r) => String(lit(r, c) ?? '') === String(v)); return this; }
  /* Vague E (17 décembre 2026) : la quatrième porte lit un jeton d'avant (`anciens`, « cs ») et le lien vivant (`is null`). */
  filter(c: string, op: string, v: string) { const voulu = JSON.parse(v) as unknown[]; this.filtres.push((r) => { const y = lit(r, c); return op === 'cs' && Array.isArray(y) && voulu.every((z) => y.includes(z)); }); return this; }
  contains(c: string, vs: unknown[]) { this.filtres.push((r) => { const y = lit(r, c); return Array.isArray(y) && vs.every((z) => y.includes(z)); }); return this; }
  is(c: string, v: unknown) { this.filtres.push((r) => (lit(r, c) ?? null) === v); return this; }
  gte(c: string, v: unknown) { this.filtres.push((r) => String(lit(r, c) ?? '') >= String(v)); return this; }
  limit(k: number) { this.lim = k; return this; }
  maybeSingle() { this.seul = true; return this; }
  insert(row: Row) { this.mode = 'insert'; this.valeur = row; return this; }
  update(o: any) { this.mode = 'update'; this.valeur = o; return this; }
  then(ok: (x: any) => any, ko2?: (e: any) => any) { return Promise.resolve(this.fais()).then(ok, ko2); }
  fais(): any {
    const t = (db[this.table] ??= []);
    if (this.mode === 'insert') {
      const row = { ...structuredClone(this.valeur), at: this.valeur.at ?? new Date().toISOString() };
      if (row.id && t.some((r) => r.id === row.id)) return { error: { code: '23505', message: 'duplicate key' } };
      t.push(row);
      return { error: null };
    }
    const lus = t.filter((r) => this.filtres.every((f) => f(r)));
    if (this.mode === 'update') { for (const r of lus) Object.assign(r, structuredClone(this.valeur)); return { data: this.rend ? lus.map((r) => ({ id: r.id })) : null, error: null }; }
    if (this.compte) return { count: lus.length, error: null };
    const data = structuredClone(lus.slice(0, this.lim));
    return { data: this.seul ? (data[0] ?? null) : data, error: null };
  }
}
const admin = { from: (t: string) => new Requete(t), rpc: rpcDeLaPorte(db as never, () => new Date().toISOString()) };
const transactions: Record<string, { status: string; amount: number; fees: number; source: string }> = {};
let reglerSert: ((req: Request) => Promise<Response>) | null = null;
/* SUPABASE_SERVICE_ROLE_KEY : la même que celle de collecte-mtn (le projet n'en a qu'une) ; le sceau en dérive. */
const envRegler: Record<string, string> = { SUPABASE_URL: 'http://base', SERVICE_KEY: 'service', SUPABASE_SERVICE_ROLE_KEY: SERVICE, KKIAPAY_PUBLIC_KEY: 'pk', KKIAPAY_PRIVATE_KEY: 'pv', KKIAPAY_SECRET_KEY: 'sk' };
const fauxKkiapay = async (url: string, init?: { body?: string }) => {
  if (!String(url).includes('/api/v1/transactions/status')) return new Response('', { status: 404 });
  const tx = transactions[JSON.parse(init?.body ?? '{}').transactionId];
  return tx ? new Response(JSON.stringify(tx), { status: 200 }) : new Response('{}', { status: 404 });
};
const module = { exports: {} as Record<string, unknown> };
new Function('createClient', 'Deno', 'fetch', 'module', 'exports', readFileSync(process.env.FRAIS_REGLER as string, 'utf8'))(
  () => admin, { env: { get: (k: string) => envRegler[k] }, serve: (h: typeof reglerSert) => { reglerSert = h; } }, fauxKkiapay, module, module.exports,
);
const regler = async (corps?: Record<string, unknown>) => {
  const r = await reglerSert!(new Request('http://f/regler-la-seance', corps ? { method: 'POST', body: JSON.stringify(corps), headers: { 'x-forwarded-for': '1.2.3.4' } } : { method: 'GET' }));
  return { status: r.status, corps: await r.json() as any };
};
const remplis = (rdv: object = {}) => {
  for (const k of Object.keys(db)) delete db[k];
  db.appointments = [{ id: 'rdv-1', branch_id: 'b1', data: { id: 'rdv-1', clientId: 'c1', clientName: 'Paulette KOSSOU', date: '2026-12-16', master: 'Team', status: 'honoré', branchId: 'b1', payments: [], lienDeReglement: { jeton: JETON, creeLe: '2026-12-16T08:00:00.000Z' }, ...rdv } }];
  db.invoices = [{ id: 'f1', branch_id: 'b1', data: { id: 'f1', kind: 'facture', status: 'envoyée', apptId: 'rdv-1', date: '2026-12-16', branchId: 'b1', number: 'MND-2026-0999', clientId: 'c1', lines: [{ label: 'SÍNSIN Essentiel', qty: 1, unitXof: 30000, discountPct: 0 }], globalDiscountPct: 0, payments: [] } }];
  db.clients = [{ id: 'c1', branch_id: 'b1', data: { name: 'Paulette KOSSOU', phone: '+22901970000' } }];
  db.payments = [];
  db.edge_rate_limits = [];
};
{
  remplis();
  dit('regler-la-seance dit sa version : 2026-12-17-a', (await regler()).corps?.version === '2026-12-17-a', '');
  remplis({ fraisOfferts: MARQUE_REGLER });
  const lu = await regler({ action: 'lire', jeton: JETON });
  dit('la page Regler d un rendez-vous marque (sceau verifie) : fraisMtnOfferts, au juste reste (30 000 F)', lu.status === 200 && lu.corps.page?.etat === 'a-regler' && lu.corps.page?.resteXof === 30000 && lu.corps.page?.fraisMtnOfferts === true, lu.corps);
  dit('... et rien de la marque (ni qui, ni quand, ni sceau) ne sort vers la page', !/Y\. B\.|2026-12-16T09/.test(JSON.stringify(lu.corps)) && !JSON.stringify(lu.corps).includes(MARQUE_REGLER.sceau), lu.corps);
  /* Un trio scellé par la VRAIE collecte-mtn vaut dans la VRAIE regler-la-seance (la même clé, le même bloc). */
  remiseAZero(); ip = 60;
  T.appointments.push({ id: 'rdv-1', branch_id: 'b1', data: { id: 'rdv-1' } });
  const s = await sceller(JWT_DIRECTION, { rdvId: 'rdv-1' });
  remplis({ fraisOfferts: { par: s.o?.par, le: s.o?.le, sceau: s.o?.sceau } });
  const croise = await regler({ action: 'lire', jeton: JETON });
  dit('un trio scelle par collecte-mtn vaut dans regler-la-seance : la page dit fraisMtnOfferts', s.status === 200 && croise.corps.page?.fraisMtnOfferts === true, [s.t, croise.corps.page]);
  /* Les fausses marques (contre-relecture M2), contre la vraie regler-la-seance. */
  const vues: string[] = [];
  for (const [nom, fausse] of FAUSSES('rdv-1', 'r1')) {
    remplis({ fraisOfferts: fausse });
    const x = await regler({ action: 'lire', jeton: JETON });
    if (!(x.status === 200 && x.corps.page?.etat === 'a-regler' && x.corps.page?.resteXof === 30000 && !('fraisMtnOfferts' in (x.corps.page ?? {})))) vues.push(`${nom}: ${JSON.stringify(x.corps.page)}`);
  }
  dit('regler-la-seance, une marque sans sceau, scellee pour un autre rendez-vous, au par ou au le modifies, au sceau tronque, d une autre cle : la page ne dit pas fraisMtnOfferts',
    vues.length === 0 && FAUSSES('rdv-1', 'r1').length === 6, vues);
  remplis();
  const sans = await regler({ action: 'lire', jeton: JETON });
  dit('sans marque, la page ne recoit pas fraisMtnOfferts (les 1,6 % s ajoutent)', sans.corps.page?.etat === 'a-regler' && !('fraisMtnOfferts' in (sans.corps.page ?? {})), sans.corps.page);
  remplis({ fraisOfferts: MARQUE_REGLER });
  transactions.txK = { status: 'SUCCESS', amount: 30000, fees: 690, source: 'MTN_BENIN' };
  const k = await regler({ action: 'regler', jeton: JETON, transactionId: 'txK', pourboireXof: 0, resteVuXof: 30000 });
  const f1 = db.invoices[0].data;
  dit('KkiaPay jamais touche : sur un rendez-vous marque, il regle comme avant (30 000 F sur la piece, ses frais a lui), sans « frais offerts »',
    k.status === 200 && k.corps?.versementXof === 30000 && f1.status === 'payée' && f1.payments?.length === 1 && /^kkia-/.test(f1.payments[0].id)
    && !/offerts/i.test(JSON.stringify(f1)), { k: k.corps, f1 });
  const apres = await regler({ action: 'lire', jeton: JETON });
  dit('... reglee, la page ne dit plus fraisMtnOfferts', apres.corps.page?.etat === 'reglee' && !('fraisMtnOfferts' in (apres.corps.page ?? {})), apres.corps.page);
  const t = lis('supabase/functions/regler-la-seance/index.ts');
  const a = t.indexOf('// ── DEBUT copie de shared/regler-la-seance-pur.ts');
  const b = t.indexOf('// ── FIN copie de shared/regler-la-seance-pur.ts');
  const s1 = t.indexOf('/* ⟨sceau-des-frais⟩ */');
  const s2 = t.indexOf('/* ⟨/sceau-des-frais⟩ */');
  const hors = sansCommentaires(t.slice(0, a) + t.slice(b, s1) + t.slice(s2));
  dit('... regler-la-seance ne lit la marque que dans sa copie de la regle (pageDuLien) et dans le bloc du sceau : le reglement KkiaPay ne la connait pas',
    a > 0 && b > a && s1 > b && s2 > s1 && !/fraisOfferts|fraisMtnOfferts/.test(hors), (hors.match(/.{0,60}fraisM?t?n?Offerts.{0,60}/) ?? [''])[0]);
  dit('... la page lit le verdict du sceau pour CE rendez-vous, par la cle de service, et le passe a la regle',
    /const fraisScelles = await marqueScellee\(Deno\.env\.get\('SUPABASE_SERVICE_ROLE_KEY'\) \?\? '', rdv\.id, rdv\.data\);\s*return json\(\{ ok: true, rattrapes, page: await avecLesMotsEnClair\(pageDuLien\(\{ rdv: r, piece, prenom, branchId: rdv\.branch_id, maintenant: new Date\(\), parInvitee, fraisScelles,/.test(hors)
    && (hors.match(/marqueScellee\(/g) ?? []).length === 1, (hors.match(/.{0,80}marqueScellee\(.{0,80}/g) ?? []));
  /* PAS DE FRAIS OFFERTS SUR LA PORTE D'UNE PIÈCE (contre-relecture du 18 décembre, m2) : la page d'une
     facture ne lit pas la marque, et sa règle (pageDeLaPiece) ne la connaît pas. */
  const pageDeLaPieceLue = (() => { const u = t.replace(/\r\n/g, '\n'); const i = u.indexOf('async function lireLaPiece('); return i < 0 ? '' : u.slice(i, u.indexOf('\n}\n', i)); })();
  const regleDeLaPiece = (() => { const u = t.replace(/\r\n/g, '\n'); const i = u.indexOf('export function pageDeLaPiece('); return i < 0 ? '' : u.slice(i, u.indexOf('\n}\n', i)); })();
  dit('... la page d une facture seule ne lit pas la marque des frais offerts (m2), et sa regle ne la porte pas',
    pageDeLaPieceLue.length > 0 && regleDeLaPiece.length > 0 && !/marqueScellee|rdvDesFrais|fraisScelles/.test(pageDeLaPieceLue) && !/fraisMtnOfferts|fraisOffertsDuRdv|fraisScelles/.test(regleDeLaPiece),
    [pageDeLaPieceLue.length, regleDeLaPiece.length]);
}

/* ══ 4. LE TRÔNE ET LA PAGE, dans leur source ═════════════════════════════ */
{
  const g = sansCommentaires(lis('src/apps/trone/routes/clients/GestesDuRendezVous.tsx'));
  dit('la fiche du rendez-vous : la direction, c est souverain ou gerant (son role, pas un reglage)',
    /const direction = moi\?\.role === 'souverain' \|\| moi\?\.role === 'gerant';/.test(g) && /const moi = useStaff\(\);/.test(g), '');
  dit('... la case n ecrit rien hors de la direction, ni pendant qu elle attend le serveur', /const offreLesFrais = async \(oui: boolean\) => \{\s*if \(!direction \|\| enScellement\) return;/.test(g), '');
  dit('... la case est a la direction seule, figee pendant le sceau ; l equipe lit « Frais offerts par la Maison », sans case',
    /\{direction \? \(\s*<label[^>]*>\s*<input type="checkbox" checked=\{!!marque\} disabled=\{enScellement\} onChange=\{\(e\) => \{ void offreLesFrais\(e\.target\.checked\); \}\}[^>]*\/>[\s\S]{0,200}?<\/label>\s*\) : \(\s*<span data-fiche-rdv="frais-offerts">Frais offerts par la Maison<\/span>\s*\)\}/.test(g)
    && (g.match(/offreLesFrais\(/g) ?? []).length === 1, '');
  dit('... cocher demande le trio au serveur ; refuse ou sans reseau, rien ne s ecrit et une phrase le dit',
    /if \(horsLigne\(\)\) \{ setAvisDuSceau\('Il faut le réseau pour offrir les frais\.'\); return; \}\s*setEnScellement\(true\);\s*const r = await scellerLesFrais\(appt\.id\);\s*setEnScellement\(false\);\s*if \(r\.erreur \|\| !r\.par \|\| !r\.le \|\| !r\.sceau\) \{\s*setAvisDuSceau\(horsLigne\(\) \|\| r\.erreur === SANS_SERVEUR \? 'Il faut le réseau pour offrir les frais\.' : r\.erreur \?\? [^;]+;\s*return;\s*\}\s*const trio = \{ par: r\.par, le: r\.le, sceau: r\.sceau \};\s*appointmentsStore\.set\(\(prev\) => prev\.map\(\(a\) => \(a\.id !== appt\.id \? a : \{ \.\.\.a, fraisOfferts: trio \}\)\)\);/.test(g)
    && /\{avisDuSceau && <span role="alert"[^>]*>\{avisDuSceau\}<\/span>\}/.test(g), '');
  dit('... decocher retire la marque en entier, sans appel',
    /if \(!oui\) \{\s*appointmentsStore\.set\(\(prev\) => prev\.map\(\(a\) => \(a\.id !== appt\.id \? a : \{ \.\.\.a, fraisOfferts: undefined \}\)\)\);\s*toast\([^)]*\);\s*return;\s*\}/.test(g), '');
  dit('... la case dit : les frais MTN, partout ou part une demande MTN ; KkiaPay garde les siens',
    /Les frais MTN : toute demande MTN pour ce rendez-vous part sans eux, à la vente, sur sa page Régler, par son lien\. KkiaPay garde les siens\./.test(g), '');
  dit('... la marque se lit par la regle du Trone (laMarqueDesFrais : sans sceau, absente), la case se voit tant qu il reste a regler',
    /const marque = laMarqueDesFrais\(appt\);/.test(g) && /const offreVisible = !!marque \|\| \(direction && apptDueXof\(appt, byId\) > 0\);/.test(g) && /&& !offreVisible\) return null;/.test(g), '');
}
{
  /* LA MARQUE NE S'ÉCRIT QUE DANS LA FICHE, ET SEULEMENT AVEC UN TRIO RENDU PAR LE SERVEUR. */
  const fichiers: string[] = [];
  const marche = (d: string) => { for (const x of readdirSync(path.join(racine, d))) { const p = `${d}/${x}`; if (statSync(path.join(racine, p)).isDirectory()) marche(p); else if (/\.tsx?$/.test(x)) fichiers.push(p); } };
  marche('src');
  const GESTES = 'src/apps/trone/routes/clients/GestesDuRendezVous.tsx';
  const ecrivent = fichiers.filter((f) => /fraisOfferts:\s*(?:oui\s*\?|trio\b|\{[^}]*\b(?:par|le|sceau)\b)/.test(sansCommentaires(lis(f))));
  const g = sansCommentaires(lis(GESTES));
  const ecritures = g.match(/fraisOfferts:\s*[^\s,}]+/g) ?? [];
  dit('la marque ne s ecrit que dans la fiche, et seulement avec un trio rendu par le serveur (ou se retire)',
    egal(ecrivent, [GESTES]) && egal(ecritures.sort(), ['fraisOfferts: trio', 'fraisOfferts: undefined'])
    && g.indexOf('const r = await scellerLesFrais(appt.id);') > 0 && g.indexOf('const r = await scellerLesFrais(appt.id);') < g.indexOf('const trio = { par: r.par, le: r.le, sceau: r.sceau };')
    && g.indexOf('const trio = { par: r.par, le: r.le, sceau: r.sceau };') < g.indexOf('fraisOfferts: trio'), { ecrivent, ecritures });
  const croient = fichiers.filter((f) => f.startsWith('src/apps/') && /fraisOffertsDuRdv\(/.test(sansCommentaires(lis(f))));
  dit('... le Trone ne se sert jamais de la regle du serveur (fraisOffertsDuRdv et son verdict) : il lit laMarqueDesFrais', croient.length === 0, croient);
  const k = sansCommentaires(lis('src/apps/trone/routes/finances/collecte-mtn.ts'));
  dit('... la demande du sceau n envoie que le rendez-vous', /export const scellerLesFrais = \(rdvId: string\) =>\s*appelleLaCollecte<TrioDesFraisOfferts & \{ ok: boolean \}>\(\{ action: 'sceller-les-frais', rdvId \}\);/.test(k), '');
}
{
  const c = sansCommentaires(lis('src/apps/trone/routes/vente/Caisse.tsx'));
  dit('la vente : la marque du rendez-vous (sans sceau, absente) ne vaut que pour Payer par MTN', /const marqueMtnDuRdv = optionDuPay === 'mtn' && rituelChoisi \? laMarqueDesFrais\(rituelChoisi\) : null;/.test(c), '');
  dit('... la tuile MTN dit « frais offerts » quand ils le sont (lus avant la ligne du choix)',
    /option === 'mtn' \? \(fraisMtnOfferts \? 'frais offerts, se confirme seul' : `\+ frais \$\{tauxDit\(tauxDe\(settings\.frais, 'mtnAjoutePct'\)\)\} %, se confirme seul`\)/.test(c)
    && c.indexOf('const fraisMtnOfferts') > 0 && c.indexOf('const fraisMtnOfferts') < c.indexOf('const ligneDuChoix'), '');
  dit('... « Offrir les frais » sous Payer par MTN : la direction seule (peutOffrirLesFrais)',
    /const peutOffrirMtn = optionDuPay === 'mtn' && !!rituelChoisi && !marqueMtnDuRdv && peutOffrirLesFrais\(estDirection, 'mtn'\);/.test(c)
    && /const fraisMtnOfferts: 'rdv' \| 'comptoir' \| null = marqueMtnDuRdv \? 'rdv' : peutOffrirMtn && sansFraisMtn \? 'comptoir' : null;/.test(c), '');
  dit('... l offre ne touche que les frais MTN de la vente (jamais KkiaPay)', /offerts: \(peutOffrirIci && sansFraisTerminal\) \|\| \(moyenDesFrais === 'mtn' && !!fraisMtnOfferts\)/.test(c), '');
  dit('... la case de la vente : la marque dite a tous, la case a la direction seule',
    /offrirMtn=\{moyenRefuseV5 \|\| !fraisDuPaiement \|\| !\(fraisDuPaiement\.fraisXof > 0\) \? null\s*: marqueMtnDuRdv \? \{ offerts: true, onChange: \(\) => undefined, marque: marqueMtnDuRdv\.par \}\s*: peutOffrirMtn \? \{ offerts: sansFraisMtn, onChange: setSansFraisMtn \} : null\}/.test(c), '');
  const i = c.indexOf('<PayerParMtnAuTrone');
  const el = i < 0 ? '' : c.slice(i, c.indexOf('/>', i));
  dit('... Payer par MTN recoit l offre (fraisOfferts), et la case se decoche a chaque vente',
    el.includes('fraisOfferts={fraisMtnOfferts}') && /setSansFraisTerminal\(false\);\s*setSansFraisMtn\(false\);/.test(c), el.slice(0, 200));
  const p = sansCommentaires(lis('src/apps/trone/routes/vente/LePaiement.tsx'));
  dit('le bloc Paiement : la case MTN se fige pendant la demande ; la marque se lit sans case',
    /<input type="checkbox" checked=\{p\.offrirMtn\.offerts\} disabled=\{p\.occupe\} onChange=\{\(e\) => p\.offrirMtn!\.onChange\(e\.target\.checked\)\}/.test(p)
    && /p\.offrirMtn\.marque\s*\?\s*<p[^>]*data-caisse="frais-mtn-offerts">Frais MTN offerts sur son rendez-vous, par \{p\.offrirMtn\.marque\}\.<\/p>/.test(p), '');
}
{
  const t = sansCommentaires(lis('src/apps/trone/routes/clients/PayerParMtnAuTrone.tsx'));
  dit('Payer par MTN au Trone : offerts, il n ajoute rien et le dit', /const frais = fraisOfferts \? 0 : fraisAjoutesMtn\(resteXof \+ Math\.max\(0, pourboireXof\), tauxMtn\);/.test(t)
    && /data-mtn-au-trone="frais-offerts">, frais MTN offerts par la Maison/.test(t), '');
  dit('... l offre du comptoir seule voyage (la marque, le serveur la relit)',
    /demandeDuTrone\(rdvId, lu, pourboireXof, fraisOfferts === 'comptoir' \? \{ fraisOfferts: true, offertsPar: [^}]+\} : undefined\)/.test(t), '');
  dit('... et si le serveur ne les a pas offerts, la vente le dit', /if \(fraisOfferts && !r\.fraisOfferts\) \{\s*setAvisDesFrais\(/.test(t) && /\{avisDesFrais && <span role="alert"/.test(t), '');
  dit('... et l inverse aussi : le serveur a lu une marque scellee que la vente ne comptait pas, la vente le dit (le montant suit le serveur)',
    /if \(!fraisOfferts && r\.fraisOfferts\) \{\s*setAvisDesFrais\('Le serveur a offert les frais MTN \(marque du rendez-vous\) : la demande part sans les 1,6 %\.'\);\s*\}/.test(t)
    && /setEtat\(\{ k: 'attente', reference: r\.reference, montantXof: r\.montantXof \?\? total \}\);/.test(t), '');
  const k = sansCommentaires(lis('src/apps/trone/routes/finances/collecte-mtn.ts'));
  dit('... la requete porte fraisOfferts seulement quand la vente l offre', /\.\.\.\(offre \? \{ fraisOfferts: true, offertsPar: offre\.offertsPar \} : \{\}\)/.test(k) && /fraisOffertsRefuses\?: boolean/.test(k), '');
}
{
  const m = sansCommentaires(lis('src/apps/regler/Mtn.tsx'));
  const a = sansCommentaires(lis('src/apps/regler/App.tsx'));
  dit('la page Regler : offerts, Payer par MTN n ajoute rien et dit « Frais MTN offerts par la Maison »',
    /const frais = fraisOfferts \? 0 : fraisAjoutesMtn\(totalXof, tauxMtn\);/.test(m) && /data-regler="frais-mtn-offerts">La demande arrive sur votre téléphone\. Frais MTN offerts par la Maison\./.test(m)
    && /<PayerParMtn [^\n]*fraisOfferts=\{p\.fraisMtnOfferts === true\}/.test(a), '');
  dit('... le comptoir aussi', /const frais = choisi\?\.fraisOfferts \? 0 : fraisAjoutesMtn\(avantFrais, tauxMtn\);/.test(m) && /\{choisi\.fraisOfferts\s*\?\s*<div[^>]*data-regler="frais-mtn-offerts"/.test(m), '');
  dit('... et la page ne s en sert que pour MTN : KkiaPay garde son montant et ses frais', (a.match(/fraisMtnOfferts/g) ?? []).length === 1 && /p\.resteXof \+ \(p\.pourboire \? pourboire : 0\)/.test(a), '');
  dit('les types disent la marque : le rendez-vous (avec son sceau), la page Regler, le comptoir',
    /fraisOfferts\?: \{ par: string; le: string; sceau: string \};/.test(lis('src/shared/agenda.ts')) && /fraisMtnOfferts\?: boolean;/.test(lis('src/shared/regler-la-seance-serveur.ts'))
    && /fraisOfferts\?: boolean;/.test(lis('src/shared/collecte-mtn-serveur.ts')), '');
}

console.log(ko === 0 ? `\nLes frais offerts tiennent : ${n} controles.` : `\n${ko} controle(s) sur ${n} en echec.`);
