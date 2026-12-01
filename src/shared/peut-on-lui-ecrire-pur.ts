/* ══ PEUT-ON LUI ÉCRIRE ? — 1er décembre 2026 (audit du Trône, A9) ═════════
   « Un STOP qui tient sa promesse » (Yéman, au sélecteur de l'audit). Après
   « STOP », la cliente lit : « C'est noté : la Maison ne vous enverra plus ses
   nouvelles. Les rappels de vos rendez-vous continuent. » (ACCUSE_DU_STOP).
   Perle (canalDe) et les envois programmés tenaient la promesse ; la fête de
   couronne, le merci à la marraine, la demande d'étoiles et la proposition du
   prochain rituel ne lisaient pas le STOP. Lu en base le 1er décembre 2026 :
   aucune fiche en STOP encore ; la fuite attendait sa première cliente.

   UNE SEULE QUESTION, posée juste avant chaque envoi : peut-on lui écrire ce
   message-là ? La réponse dit oui, ou non et pourquoi. Elle dépend de ce
   qu'est le message pour elle (`natureDuMessage`), lue dans le classement de
   la Maison (`ce-qui-va-partir-pur`, ses sortes ; `GENRES_QUI_COMPTENT`) :
     · un SERVICE (ses rendez-vous, son argent : rappel, confirmation, garder,
       relance de facture, échéance, prix revu, papier de la pièce, accusé,
       visio réservée) part toujours : un STOP ne le tait pas ;
     · une SOLLICITATION (étoiles, fête de couronne, merci et carte de la
       marraine, proposition et relance du prochain rituel, point d'après
       séance, fin de paquet, prochaine séance de l'abonnée, Perle hors
       « garder ») se tait devant un STOP — le sien, celui de qui reçoit pour
       elle, ou celui du numéro — devant une fiche archivée ou disparue ;
       l'accord des nouvelles ne lui est pas demandé ici (la carte est un vœu,
       Perle juge déjà le sien) ;
     · une NOUVELLE (campagne, retour au pays) demande en plus l'accord des
       nouvelles sur WhatsApp, et la promesse des deux par mois quand le
       compte est donné ;
     · un message de l'ÉQUIPE (envoi programmé à la main, l'équipe du matin,
       la paie) n'est jamais jugé ici.
   Un genre inconnu passe comme un service : le banc exige que chaque genre
   connu du Trône soit déclaré, pour qu'aucun ne passe par oubli.

   UN REFUS NE SE TAIT JAMAIS EN SILENCE : la ligne d'envoi s'écrit telle
   qu'elle serait partie, « écarté », avec la raison (`ligneEcarteeParLeSilence`) ;
   le Trône la montre (`motifEnClair` de shared/envois).

   LE RAPPEL DE LA VEILLE, UNE FOIS PAR RENDEZ-VOUS (même audit). Le 2 novembre
   2026, « …, votre rendez-vous est demain à 17 h 30. » est parti deux fois :
   une ligne d'envoi rendue « échec » alors que Meta avait dit oui, puis
   retentée au passage suivant. Le facteur (envois-partent) et rappels-j1,
   quand le facteur se tait depuis cinq minutes, prennent désormais la MÊME clé
   au fil avant de parler (`cleDuRappelDeLaVeille`, son identifiant
   `idDuRappelAuFil`, comme la clé d'une pièce de Grenat) : le premier qui la
   prend parle, l'autre se tait. Elle ne se reprend que si Meta a dit « non
   remis » ; une coupure sans réponse de Meta la garde (au plus une fois).

   CE BLOC EST LA SOURCE. Il est recopié tel quel dans chaque fonction qui
   écrit seule à une cliente (`node scripts/terminer-copie-serveur.mjs`) ;
   `verifie-le-stop-qui-tient` compare les copies et éprouve chaque règle.
   Pas un mot « export » entre les repères : la fête de couronne est rejouée
   par son banc dans un `new Function`. Module PUR, sauf les deux lectures
   (`litLesNumerosEnStop`, `reserveLeRappelDeLaVeille`) qui reçoivent la base. */

/* ⟨peut-on-lui-ecrire⟩ */
/** Ce qu'est un message pour celle qui le reçoit. */
type NatureDuMessage = 'service' | 'sollicitation' | 'nouvelle' | 'equipe';
/** Pourquoi la Maison ne lui écrit pas. */
type RaisonDeSeTaire = 'stop' | 'archivee' | 'sans-fiche' | 'sans-accord' | 'plafond';

/** LA NATURE DE CHAQUE GENRE D'ENVOI (le `type` d'une ligne d'envoi). Les
    services sont les sortes « rdv » et « argent » de ce-qui-va-partir ; les
    sollicitations, ses sortes « avis » et « fidelite ». Trois décisions, à
    valider par Yéman : la proposition du prochain rituel (« rdv » à l'écran)
    et sa relance trois jours avant sont des sollicitations, comme l'audit l'a
    dit ; la fin de paquet suit sa sorte « fidelite ». */
const NATURE_DES_ENVOIS: Readonly<Record<string, NatureDuMessage>> = {
  'rappel-j1': 'service',
  'veille-attention': 'service',
  confirmation: 'service',
  'point-avant': 'service',
  'relance-facture': 'service',
  'rappel-echeance': 'service',
  'prix-revu': 'service',
  'papier-de-la-piece': 'service',
  accuse: 'service',
  visio: 'service',
  plan: 'service',
  proposition: 'sollicitation',
  'reprise-j3': 'sollicitation',
  'point-apres': 'sollicitation',
  'avis-google': 'sollicitation',
  'fete-de-couronne': 'sollicitation',
  'merci-marraine': 'sollicitation',
  parrainage: 'sollicitation',
  'fin-de-paquet': 'sollicitation',
  'apres-seance': 'sollicitation',
  gerard: 'sollicitation',
  campagne: 'nouvelle',
  'retour-au-pays': 'nouvelle',
  programme: 'equipe',
  'equipe-du-matin': 'equipe',
  'paie-recue': 'equipe',
};

/** Ce que la cliente lit au Trône, après la marque. */
const MOTIF_DU_SILENCE: Readonly<Record<RaisonDeSeTaire, string>> = {
  stop: 'elle a dit STOP, seuls ses rendez-vous et son argent lui sont écrits',
  archivee: 'sa fiche est archivée',
  'sans-fiche': 'sa fiche n’existe plus',
  'sans-accord': 'pas d’accord pour les nouvelles de la Maison',
  plafond: 'deux nouvelles lui sont déjà parties ces trente jours',
};
/** Le mot qui ouvre le détail d'une ligne tue : le Trône le lit. */
const MARQUE_DU_SILENCE = 'la Maison ne lui écrit pas';
/** La promesse de l'accord (PLAFOND_DES_NOUVELLES_PAR_MOIS, accord-whatsapp-pur). */
const NOUVELLES_AU_PLUS_PAR_MOIS = 2;

/** LA NATURE D'UN MESSAGE : son genre, et pour Perle son genre à elle
    (« garder » est son seul service). Un genre inconnu est un service. */
function natureDuMessage(type: unknown, genre?: unknown): NatureDuMessage {
  const t = String(type ?? '').trim();
  if (t === 'gerard') return String(genre ?? '').trim() === 'garder' ? 'service' : 'sollicitation';
  return NATURE_DES_ENVOIS[t] ?? 'service';
}

/** Ce qu'on lit d'une fiche pour savoir si l'on peut lui écrire. */
type FicheAEcrire = { archived?: unknown; nouvelles?: { oui?: unknown; par?: unknown } | null; phone?: unknown; phone2?: unknown; [k: string]: unknown };

/** Elle a dit STOP : l'accord porte `par: 'stop'` et n'a pas été rendu (un
    STOP levé au comptoir devient `{ oui: true, par: 'comptoir' }`). */
function aDitStop(f: FicheAEcrire | null | undefined): boolean {
  const n = f?.nouvelles;
  return !!n && typeof n === 'object' && n.par === 'stop' && n.oui !== true;
}

/** La clé d'un numéro : 229 et ses huit chiffres, comme `cle_du_numero_wa`
    en base et `cleDuNumeroWa` de la porte des modèles (« +229 01 97 … » et
    « 22997… » sont le même numéro). */
function cleDuNumeroAEcrire(brut: unknown): string {
  let d = String(brut ?? '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00229')) d = d.slice(2);
  else if (d.startsWith('229')) d = `${d}`;
  else if (d.length === 10 && d.startsWith('01')) d = `229${d}`;
  else if (d.length === 8) d = `22901${d}`;
  return d.length === 13 && d.startsWith('22901') ? `229${d.slice(5)}` : d;
}

/** LES NUMÉROS QUI ONT DIT STOP : le webhook écrit le STOP sur chaque fiche du
    numéro qui l'a écrit ; une fiche née après (un enfant au numéro du parent),
    ou le rendez-vous d'un enfant qui part au parent, se taisent aussi. */
function numerosEnStopDe(fiches: readonly (FicheAEcrire | null | undefined)[]): Set<string> {
  const out = new Set<string>();
  for (const f of fiches) {
    if (!aDitStop(f)) continue;
    for (const n of [f?.phone, f?.phone2]) {
      const cle = cleDuNumeroAEcrire(n);
      if (cle) out.add(cle);
    }
  }
  return out;
}

/** Ce qu'on demande avant d'écrire. */
type DemandeDEcrire = {
  /** Le genre de l'envoi : le `type` de sa ligne (« avis-google », « fete-de-couronne »…). */
  type: unknown;
  /** Pour Perle, son genre (« garder » est un service). */
  genre?: unknown;
  /** Par où : « whatsapp », « sms », « push »… L'accord des nouvelles ne se lit que pour WhatsApp et le SMS. */
  canal?: unknown;
  /** La fiche dont parle le message (la cliente, l'enfant fêté). `null` : cherchée et introuvable. */
  fiche?: FicheAEcrire | null;
  /** La fiche qui le reçoit quand ce n'est pas elle (le parent qui paie). `null` : cherchée et introuvable. */
  destinataire?: FicheAEcrire | null;
  /** Le numéro où il part. */
  numero?: unknown;
  /** Les numéros qui ont dit STOP (`litLesNumerosEnStop`). */
  numerosEnStop?: ReadonlySet<string> | null;
  /** Ses nouvelles parties ces trente jours, quand on les a comptées. */
  nouvellesCeMois?: number;
};
type VerdictDEcrire =
  | { oui: true; nature: NatureDuMessage }
  | { oui: false; nature: NatureDuMessage; raison: RaisonDeSeTaire; motif: string };

/** PEUT-ON LUI ÉCRIRE ? Un service et un message de l'équipe : toujours.
    Une sollicitation : ni après un STOP (le sien, celui de qui reçoit, celui
    du numéro), ni à une fiche archivée ou disparue. Une nouvelle : en plus,
    son accord sur WhatsApp, et pas au-delà de deux en trente jours. */
function peutOnLuiEcrire(d: DemandeDEcrire): VerdictDEcrire {
  const nature = natureDuMessage(d.type, d.genre);
  if (nature === 'service' || nature === 'equipe') return { oui: true, nature };
  const non = (raison: RaisonDeSeTaire): VerdictDEcrire => ({ oui: false, nature, raison, motif: MOTIF_DU_SILENCE[raison] });
  const numero = cleDuNumeroAEcrire(d.numero);
  if (aDitStop(d.fiche) || aDitStop(d.destinataire) || (!!numero && !!d.numerosEnStop && d.numerosEnStop.has(numero))) return non('stop');
  if (d.fiche === null || d.destinataire === null) return non('sans-fiche');
  if (d.fiche?.archived === true || d.destinataire?.archived === true) return non('archivee');
  if (nature === 'nouvelle') {
    const canal = String(d.canal ?? 'whatsapp');
    const qui = d.destinataire ?? d.fiche;
    if ((canal === 'whatsapp' || canal === 'sms' || canal === 'wa-main') && qui?.nouvelles?.oui !== true) return non('sans-accord');
    if (typeof d.nouvellesCeMois === 'number' && d.nouvellesCeMois >= NOUVELLES_AU_PLUS_PAR_MOIS) return non('plafond');
  }
  return { oui: true, nature };
}

/** CE QUE LA LIGNE DEVIENT quand la Maison se tait : « écarté », jamais
    retentée, la raison dite. Elle garde le reste de la ligne (le colis
    compris) : le Trône montre ce qui serait parti. */
function ligneEcarteeParLeSilence(v: VerdictDEcrire, maintenantIso: string): Record<string, unknown> {
  if (v.oui) return {};
  return {
    statut: 'écarté', ecartePar: 'la Maison', ecarteLe: maintenantIso,
    detail: `${MARQUE_DU_SILENCE} : ${v.motif}`, silence: { raison: v.raison, nature: v.nature },
  };
}

/** La base, telle que le client Supabase la présente (une fonction Edge la donne). */
// deno-lint-ignore no-explicit-any
type BaseDuSilence = { from(t: string): any };

/** LES NUMÉROS EN STOP, lus une fois par passage. `null` : la lecture a
    échoué, et rien de ce qui n'est pas un service ne part sans elle. */
async function litLesNumerosEnStop(sb: BaseDuSilence): Promise<Set<string> | null> {
  try {
    const { data, error } = await sb.from('clients').select('id, data').eq('data->nouvelles->>par', 'stop').range(0, 4999);
    if (error) return null;
    return numerosEnStopDe(((data ?? []) as { data?: FicheAEcrire | null }[]).map((r) => r?.data ?? null));
  } catch {
    return null;
  }
}

/** LA CLÉ DU RAPPEL DE LA VEILLE : un rendez-vous, son jour. Déplacé à un
    autre jour, il a droit à son rappel ; le même jour, jamais deux. */
function cleDuRappelDeLaVeille(apptId: unknown, dateRdv: unknown): string {
  return `rappel-j1:${String(apptId ?? '').trim()}:${String(dateRdv ?? '').trim()}`;
}
/** L'identifiant de la clé au fil : celui que `whatsapp-envoi` et la clé
    d'une pièce dérivent (SHA-256, seize octets). */
async function idDuRappelAuFil(cle: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cle)));
  return `wa-cle-${[...h.slice(0, 16)].map((o) => o.toString(16).padStart(2, '0')).join('')}`;
}
/** Le mot qui ouvre le détail d'un rappel dont Meta n'a pas répondu, sa clé
    prise : le Trône ne dit pas « retenté au prochain passage ». */
const MARQUE_DE_L_INCERTAIN = 'incertain, Meta n’a pas répondu ; la clé du rappel reste prise, il ne repart pas seul';
/** Une clé prise ne se reprend que si Meta a dit « non remis ». Partie, en
    route, ou prise sans réponse de Meta : elle reste à qui l'a prise. */
function cleDuRappelReprenable(avant: { etat?: unknown } | null | undefined): boolean {
  return String(avant?.etat ?? '') === 'non-remis';
}

type CleDuRappel = { id: string; data: Record<string, unknown> } | { refus: string } | { panne: string };

/** PRENDRE LA CLÉ DU RAPPEL AU FIL, AVANT DE PARLER. La ligne du fil naît
    « en route », au texte du rappel : rappels-j1 et la porte la lisent comme
    un rappel parti. Prise par un autre : `refus` (ne pas parler). La base ne
    répond pas : `panne` (ne pas parler, retenter plus tard). */
async function reserveLeRappelDeLaVeille(sb: BaseDuSilence, o: {
  apptId: unknown; dateRdv: unknown; branchId?: unknown; numero: string; clientId?: unknown; clientIds?: unknown;
  texte?: unknown; modele: string; parQui: string; maintenantIso: string;
}): Promise<CleDuRappel> {
  const cleUnique = cleDuRappelDeLaVeille(o.apptId, o.dateRdv);
  const id = await idDuRappelAuFil(cleUnique);
  const fiches = Array.isArray(o.clientIds) ? o.clientIds.map(String).filter(Boolean) : [];
  const data: Record<string, unknown> = {
    id, branchId: o.branchId ?? null, sens: 'sortant', numero: o.numero, clientId: String(o.clientId ?? ''),
    ...(fiches.length > 1 ? { clientIds: fiches } : {}),
    texte: String(o.texte ?? '') || `Modèle « ${o.modele} »`, type: 'text', quand: o.maintenantIso, etat: 'en-route',
    modele: o.modele, parQui: o.parQui, cleUnique,
  };
  try {
    const { data: prise, error } = await sb.from('messages_wa')
      .upsert({ id, branch_id: o.branchId ?? null, data }, { onConflict: 'id', ignoreDuplicates: true }).select('id');
    if (error) return { panne: `la clé du rappel n’a pas pu être prise : ${String(error.message ?? '').slice(0, 80)}` };
    if ((prise ?? []).length) return { id, data };
    const { data: lu, error: errLu } = await sb.from('messages_wa').select('id, data').eq('id', id).limit(1);
    if (errLu) return { panne: 'la clé du rappel n’a pas pu être relue' };
    const avant = (((lu ?? [])[0] as { data?: Record<string, unknown> } | undefined)?.data ?? null) as { etat?: unknown; quand?: unknown } | null;
    if (!avant || !cleDuRappelReprenable(avant)) return { refus: 'déjà parti : la clé de ce rappel de la veille est prise au fil' };
    const { data: reprise } = await sb.from('messages_wa').update({ data })
      .eq('id', id).eq('data->>etat', 'non-remis').eq('data->>quand', String(avant.quand ?? '')).select('id');
    return (reprise ?? []).length ? { id, data } : { refus: 'déjà parti : la clé de ce rappel de la veille est prise au fil' };
  } catch (e) {
    return { panne: `la clé du rappel n’a pas pu être prise : ${String(e).slice(0, 80)}` };
  }
}
/* ⟨/peut-on-lui-ecrire⟩ */

export {
  NATURE_DES_ENVOIS, MOTIF_DU_SILENCE, MARQUE_DU_SILENCE, MARQUE_DE_L_INCERTAIN, NOUVELLES_AU_PLUS_PAR_MOIS,
  natureDuMessage, aDitStop, cleDuNumeroAEcrire, numerosEnStopDe, peutOnLuiEcrire, ligneEcarteeParLeSilence,
  litLesNumerosEnStop, cleDuRappelDeLaVeille, idDuRappelAuFil, cleDuRappelReprenable, reserveLeRappelDeLaVeille,
};
export type { NatureDuMessage, RaisonDeSeTaire, FicheAEcrire, DemandeDEcrire, VerdictDEcrire, BaseDuSilence, CleDuRappel };
