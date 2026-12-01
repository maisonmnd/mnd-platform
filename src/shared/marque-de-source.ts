import { CLE_DE_LA_MARQUE, marqueDeLAdresse, marquePropre } from './d-ou-elles-viennent-pur';

/* ══ LA MARQUE DE SOURCE, DANS LE NAVIGATEUR — 1er décembre 2026 (audit B5) ══
   Ma Couronne s'ouvre par un QR de la Maison avec `?campagne=qr-…` ; la
   connexion (Google, le lien par e-mail) peut la faire repartir de zéro.
   Gardée dès l'arrivée, le temps de l'onglet, à la clé même où le site la
   garde (`revelateur/mesure.ts`, même origine), elle se pose sur la fiche
   qui naît à l'inscription (`couronne/lib.ts`, `ensureClient`). Rien de
   personnel : un mot de la Maison, jamais un nom ni un numéro. */

/** À l'ouverture : la marque de l'adresse, s'il y en a une, est retenue. */
export function retiensLaMarque(): void {
  try {
    const m = marqueDeLAdresse(window.location.search);
    if (m) sessionStorage.setItem(CLE_DE_LA_MARQUE, m);
  } catch {
    /* navigation privée, stockage refusé : la fiche naîtra sans marque */
  }
}

/** La marque retenue pendant la visite, ou rien. */
export function marqueRetenue(): string {
  try {
    return marquePropre(sessionStorage.getItem(CLE_DE_LA_MARQUE));
  } catch {
    return '';
  }
}
