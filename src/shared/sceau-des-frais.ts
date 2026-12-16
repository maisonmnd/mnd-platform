/* ══ LE SCEAU DES FRAIS OFFERTS · 16 décembre 2026 ════════════════════════
   Portes du paiement, lot VS, après la contre-relecture (G1, M1). La marque
   `fraisOfferts` d'un rendez-vous vit dans `appointments.data`, que la
   cliente (sa session Ma Couronne) et toute l'équipe peuvent écrire : le
   serveur ne la croit donc que SCELLÉE PAR LUI.
   · `collecte-mtn` la scelle : l'action `sceller-les-frais`, la direction
     seule (sa session, son rôle relu en base, jamais une clé de service) ;
     `par` est son nom dans `staff`, `le` l'heure du serveur.
   · `collecte-mtn` (la demande, le comptoir) et `regler-la-seance` (la page
     Régler) recalculent le sceau pour CE rendez-vous et le comparent à temps
     constant (`memeCle`, bloc ⟨cle-du-cron⟩). Sans sceau, sceau faux, `par`
     ou `le` retouchés, ou scellée pour un autre rendez-vous : la marque vaut
     ABSENTE, la demande part frais compris.
   La clé du sceau dérive de la clé de service (SUPABASE_SERVICE_ROLE_KEY) :
   aucun secret nouveau, rien en dur. Si elle change, les sceaux posés
   tombent et les frais repartent comptés : c'est le sens sûr.

   Ce bloc, entre ses repères ⟨sceau-des-frais⟩, est recopié TEL QUEL dans
   les deux fonctions par `scripts/collecte-copie-serveur.mjs` (une fonction
   Edge n'importe rien de `src/`) ; `verifie-collecte-mtn` et
   `verifie-les-frais-offerts` comparent les copies. Le Trône ne s'en sert
   pas : il ne connaît pas la clé, il ne lit que la présence du sceau
   (`laMarqueDesFrais`, shared/regler-la-seance-pur). */
import { memeCle } from './cle-du-cron-pur';

/* ⟨sceau-des-frais⟩ */
/** Le HMAC-SHA256 d'un message (Web Crypto : Deno, Node, navigateur). */
async function hmacDuSceau(cle: BufferSource, message: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey('raw', cle, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', k, new TextEncoder().encode(message));
}
/** En base64url, sans remplissage. */
const base64urlDuSceau = (b: ArrayBuffer): string =>
  btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** LE SCEAU D'UNE MARQUE : base64url(HMAC-SHA256(k, « frais-offerts|rdvId|le|par »)),
    où k = HMAC-SHA256(clé de service, « mnd-frais-offerts-v1 »). Sans clé ou
    sans rendez-vous, rien ne se scelle (null). */
async function sceauDesFrais(cleDeService: string, rdvId: string, le: string, par: string): Promise<string | null> {
  if (!cleDeService || !rdvId) return null;
  const k = await hmacDuSceau(new TextEncoder().encode(cleDeService), 'mnd-frais-offerts-v1');
  return base64urlDuSceau(await hmacDuSceau(k, `frais-offerts|${rdvId}|${le}|${par}`));
}
/** LA MARQUE DE CE RENDEZ-VOUS EST-ELLE SCELLÉE PAR LE SERVEUR ? Le sceau
    recalculé pour CE `rdvId`, avec `le` et `par` tels qu'ils sont écrits,
    comparé à temps constant. Le verdict seul sort d'ici : la règle pure
    (`fraisOffertsDuRdv`) le reçoit. Le moindre doute vaut non. */
async function marqueScellee(cleDeService: string, rdvId: string, rdv: unknown): Promise<boolean> {
  const f = rdv && typeof rdv === 'object' ? (rdv as { fraisOfferts?: unknown }).fraisOfferts : null;
  if (!f || typeof f !== 'object' || Array.isArray(f)) return false;
  const m = f as { par?: unknown; le?: unknown; sceau?: unknown };
  if (typeof m.par !== 'string' || typeof m.le !== 'string' || typeof m.sceau !== 'string' || !m.sceau) return false;
  try {
    const attendu = await sceauDesFrais(cleDeService, rdvId, m.le, m.par);
    return attendu !== null && memeCle(attendu, m.sceau);
  } catch {
    return false;
  }
}
/* ⟨/sceau-des-frais⟩ */

export { sceauDesFrais, marqueScellee };
