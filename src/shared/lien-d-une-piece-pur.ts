/* ══ LE LIEN RÉGLER D'UNE PIÈCE — 17 décembre 2026 ═══════════════════════
   Les Portes du paiement, vague E (L03, L02, L06).

   TOUTE PIÈCE A SON LIEN « RÉGLER ». Jusqu'ici, seule une facture tenue à
   son rendez-vous menait à la page « Régler » (le jeton du rendez-vous,
   `lienDeReglement`) ; une facture sans rendez-vous partait en Tap & Go, et
   une seconde facture du même rendez-vous ouvrait la page sur la première
   (`laPieceDuRdv` choisit celle qui doit encore, puis la plus récente).
   Désormais :
     · une facture qui est la SEULE facture ouverte de son rendez-vous garde
       le lien du rendez-vous (la Gamme, le merci, MTN, tout ce qu'il porte) ;
     · toute autre facture ouverte a SON lien, une ligne de la table
       `liens_de_reglement` (migration 0301), porte « piece », cible la pièce.
   Le choix est `leLienDUnePiece` (critique #10 du plan : D4 dit « cette
   facture seule »).

   UN SEUL ENDROIT TIRE LE JETON : l'action `lien` de `terminer-et-regler`
   (critique #8). Le Trône ne tire plus un jeton de rendez-vous que hors
   ligne (`poseLeLienDeReglement`, le repli) ; deux postes qui en auraient
   tiré deux se réunissent à la fusion (`reunisLesLiensDeReglement`) : le
   jeton qui perd reste dans `anciens`, que la page « Régler » lit aussi. Un
   lien déjà parti sur WhatsApp ne devient jamais « introuvable ».

   TAP & GO RESTE À CÔTÉ (D3, critique #9) : le lien note le Tap & Go qu'on lui
   a proposé (`tapgo` : le reste qu'il compose, son paramètre, son total) ;
   la page le montre tant que ce reste n'a pas bougé. Jamais effacé parce
   qu'un appel ne le redit pas.

   UNE SEULE ADRESSE PUBLIQUE (L06) : au serveur, l'origine vient du SEUL
   secret `MND_ADRESSE_PUBLIQUE` (la contre-relecture du 18 décembre, m1 :
   plus de repli sur l'en-tête Origin de la page) ; le Trône et le site
   composent sur leur propre origine. Jamais un nom de domaine écrit dans ce
   dépôt, qui est public.

   PAS DE LIEN POUR UNE PIÈCE DE CONTRAT NI HORS XOF (contre-relecture du
   18 décembre, G1 et m9) : une formule ou un abonnement porte la pièce, le
   contrat fait foi et la pièce suit (`verse_sur_l_abonnement`, par Tap & Go
   ou MoMoPay comme hier) ; une branche en euros ne se règle pas par une page
   qui dit des francs. La règle rend alors « formule » ou « devise », et le
   Trône garde le chemin d'hier.

   Ce fichier est PUR. Le bloc entre ses repères ⟨lien-d-une-piece⟩ est
   recopié TEL QUEL dans `terminer-et-regler` par
   `scripts/terminer-copie-serveur.mjs` (une fonction Edge n'importe rien de
   `src/`) ; le banc verifie-le-lien-d-une-piece l'éprouve et compare la
   copie. Il s'y appuie sur ⟨reste-du-rdv⟩ et ⟨terminer-et-regler⟩, déjà
   copiés dans la même fonction. */
import { estUnJetonDeLaFin, resteDeLaPieceDeLaFin, type PieceDeLaFin } from './terminer-et-regler-pur';

/* ⟨lien-d-une-piece⟩ */
/** L'ORIGINE PUBLIQUE LUE : « https://<hôte> », sans barre finale, en
    minuscules ; jamais une adresse locale. `null` : rien de lisible (le
    secret absent, une page sans origine, un appel de serveur à serveur). */
export function originePublique(s: unknown): string | null {
  const t = String(s ?? '').trim().replace(/\/+$/, '').toLowerCase();
  if (!/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:[0-9]{1,5})?$/.test(t)) return null;
  if (/^https:\/\/(localhost|127\.|10\.|192\.168\.|0\.)/.test(t)) return null;
  return t;
}

/** Les deux portes d'un lien de la table : une pièce (cette vague), le point
    d'un compte (la vague F, sans migration de plus). */
export const PORTES_DES_LIENS = ['piece', 'point'] as const;
export type PorteDuLien = (typeof PORTES_DES_LIENS)[number];

/** La pièce telle que la règle la lit. */
export type PieceDuLien = PieceDeLaFin & { clientId?: string; forClientId?: string; branchId?: string; subId?: string };

/** LE CHOIX DU LIEN D'UNE PIÈCE (critique #10). Rien pour ce qui n'est pas
    une facture, une pièce annulée ou soldée. Rien non plus pour la pièce
    d'un contrat (`contrat` : un contrat la nomme ; ou elle nomme le sien,
    `subId`) ni pour une branche hors XOF (`devise`) : le Trône garde le
    chemin d'hier (contre-relecture du 18 décembre, G1 et m9). Le lien du
    rendez-vous quand elle est la SEULE facture ouverte (non annulée, qui
    doit encore) de son rendez-vous, et que ce rendez-vous vit : la page du
    rendez-vous ouvre alors exactement elle. Sinon, son lien à elle. */
export type ChoixDuLien =
  | { genre: 'rdv'; rdvId: string; resteXof: number }
  | { genre: 'piece'; resteXof: number }
  | { genre: 'aucun'; raison: 'introuvable' | 'pas-une-facture' | 'annulee' | 'reglee' | 'formule' | 'devise' };
export function leLienDUnePiece(o: {
  piece: PieceDuLien | null;
  piecesDuRdv: readonly (PieceDuLien | null | undefined)[];
  rdv: { id: string; status?: string } | null;
  contrat?: boolean;
  devise?: string | null;
}): ChoixDuLien {
  const p = o.piece;
  if (!p || !p.id) return { genre: 'aucun', raison: 'introuvable' };
  if ((p.kind ?? 'facture') !== 'facture') return { genre: 'aucun', raison: 'pas-une-facture' };
  if (p.status === 'annulée') return { genre: 'aucun', raison: 'annulee' };
  const resteXof = resteDeLaPieceDeLaFin(p);
  if (!(resteXof > 0)) return { genre: 'aucun', raison: 'reglee' };
  if (o.contrat === true || String(p.subId ?? '').trim() !== '') return { genre: 'aucun', raison: 'formule' };
  if (typeof o.devise === 'string' && o.devise.trim() !== '' && o.devise.trim().toUpperCase() !== 'XOF') return { genre: 'aucun', raison: 'devise' };
  const rdv = o.rdv;
  if (!p.apptId || !rdv || rdv.id !== p.apptId || rdv.status === 'annulé') return { genre: 'piece', resteXof };
  const ouvertes = [...o.piecesDuRdv.filter((x): x is PieceDuLien => !!x && x.id !== p.id), p]
    .filter((x) => x.apptId === rdv.id && (x.kind ?? 'facture') === 'facture' && x.status !== 'annulée' && resteDeLaPieceDeLaFin(x) > 0);
  return ouvertes.length === 1 ? { genre: 'rdv', rdvId: rdv.id, resteXof } : { genre: 'piece', resteXof };
}

/** TAP & GO À CÔTÉ, tel qu'il se note sur le lien : le reste qu'il compose,
    son paramètre (« <code>-<total> »), son total frais compris. `null` pour
    tout ce qui ne se lit pas : rien ne s'écrit alors. */
export type TapGoDuLien = { resteXof: number; parametre: string; totalXof: number };
export function tapgoLu(x: unknown): TapGoDuLien | null {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const t = x as { resteXof?: unknown; parametre?: unknown; totalXof?: unknown };
  const resteXof = Math.round(Number(t.resteXof));
  const totalXof = Math.round(Number(t.totalXof));
  const parametre = String(t.parametre ?? '').trim();
  if (!Number.isFinite(resteXof) || !Number.isFinite(totalXof) || !(resteXof > 0) || totalXof < resteXof) return null;
  if (!/^[0-9]{3,8}-[0-9]{1,9}$/.test(parametre) || !parametre.endsWith(`-${totalXof}`)) return null;
  return { resteXof, parametre, totalXof };
}

/** LE LIEN DU RENDEZ-VOUS, POSÉ OU GARDÉ (critique #8) : le jeton qu'il
    porte se garde ; sans jeton lisible, le neuf. Tap & Go se note quand on
    le donne, et ne s'efface JAMAIS parce qu'un appel ne le redit pas. Tout
    le reste du lien (l'envoi, l'ouverture, le sceau, l'invitée, `anciens`)
    reste tel quel. Rend le lien à écrire, ou null quand rien ne change. */
export function lienDuRdvPose<L extends Record<string, unknown>>(
  avant: L | null | undefined,
  o: { jetonNeuf: string; le: string; tapgo?: TapGoDuLien | null },
): (L & { jeton: string; creeLe: string }) | null {
  const a = (avant && typeof avant === 'object' && !Array.isArray(avant) ? avant : {}) as L;
  const garde = estUnJetonDeLaFin(a.jeton);
  const tapgo = o.tapgo ? tapgoLu(o.tapgo) : null;
  const avantTapgo = tapgoLu(a.tapgo);
  const memeTapgo = !tapgo || (!!avantTapgo && avantTapgo.resteXof === tapgo.resteXof && avantTapgo.parametre === tapgo.parametre && avantTapgo.totalXof === tapgo.totalXof);
  if (garde && memeTapgo) return null;
  if (!garde && !estUnJetonDeLaFin(o.jetonNeuf)) return null;
  return {
    ...a,
    ...(garde ? {} : { jeton: o.jetonNeuf, creeLe: o.le }),
    ...(tapgo ? { tapgo } : {}),
  } as L & { jeton: string; creeLe: string };
}

/** LES JETONS D'AVANT D'UN LIEN (`anciens`) : seulement des jetons lisibles,
    jamais le jeton vivant, huit au plus (les plus récents). Le champ se lit
    sans être déclaré dans `LienDeReglement` : ce type est recopié dans
    mnd-pay, mnd-pay-webhook et collecte-mtn, qui n'ont pas à changer. */
export function anciensDuLien(l: unknown): string[] {
  const x = l && typeof l === 'object' && !Array.isArray(l) ? (l as { anciens?: unknown; jeton?: unknown }) : {};
  const liste = Array.isArray(x.anciens) ? x.anciens : [];
  return [...new Set(liste.filter((j): j is string => estUnJetonDeLaFin(j) && j !== x.jeton))].slice(-8);
}
/* ⟨/lien-d-une-piece⟩ */

/** DEUX POSTES, DEUX JETONS (critique #8) : un poste hors ligne a tiré le
    sien pendant que le serveur posait un autre lien, déjà parti sur
    WhatsApp. La fusion garde le jeton du gagnant ; celui du perdant (et ses
    propres anciens) entre dans `anciens`, que la page « Régler » lit aussi :
    les deux messages mènent à la même séance. Le reste du lien est celui du
    gagnant. Des jetons égaux, ou illisibles : le gagnant tel quel. */
export function reunisLesLiensDeReglement(gagnant: unknown, perdant: unknown): unknown {
  const objet = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
  if (!objet(gagnant) || !objet(perdant)) return gagnant;
  const jg = gagnant.jeton;
  const jp = perdant.jeton;
  if (!estUnJetonDeLaFin(jg) || !estUnJetonDeLaFin(jp) || jg === jp) return gagnant;
  const anciens = anciensDuLien({ jeton: jg, anciens: [...anciensDuLien(gagnant), ...anciensDuLien(perdant), jp] });
  return { ...gagnant, anciens };
}

/** Une ligne de la table `liens_de_reglement`, telle que le Trône ou la
    fonction la lisent (snake_case de la base). */
export type LigneDuLienDeReglement = {
  jeton: string; porte: PorteDuLien; cible: string; branch_id?: string | null;
  montant_xof?: number | null; tapgo?: TapGoDuLien | null; anciens?: string[] | null;
  remplace_par?: string | null; cree_le?: string; cree_par?: string | null;
  data?: { ouvertLe?: string; envoyeLe?: string; payeLe?: string } | null;
};

/** LA PIÈCE D'UN CONTRAT, VUE DU POSTE (contre-relecture du 18 décembre,
    G1) : elle nomme son contrat (`subId`), ou une abonnée la nomme
    (`invoiceId`). Le repli du Trône fait la même vérification que le
    serveur : jamais le lien « Régler » pour elle. */
export function estUnePieceDeContrat(
  piece: { id: string; subId?: string } | null | undefined,
  abonnees: readonly ({ invoiceId?: string } | null | undefined)[],
): boolean {
  if (!piece?.id) return false;
  return String(piece.subId ?? '').trim() !== '' || abonnees.some((s) => !!s && s.invoiceId === piece.id);
}
