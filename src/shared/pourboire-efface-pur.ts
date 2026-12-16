/* ══ SUPPRIMER UN POURBOIRE QUI PORTE UN MERCI PAYÉ EN LIGNE ══════════════
   Portes du paiement, vague D, 17 décembre 2026 (contre-relecture de B, m1 ;
   contre-relecture de M1, m-3). Dans Encaissements, « supprimer » la ligne
   pourboire d'une pièce mettait `tipXof: 0` et laissait `pourboiresPoses`.
   · Le merci payé en ligne (la trace d'un versement du serveur encore sur
     la pièce) n'est pas au comptoir de l'effacer : la garde 0295 le
     remontait, et la différence glissait dans le tiroir du jour posé.
   · Une ligne posée au comptoir, laissée, rangeait le merci suivant au jour
     d'une ligne périmée.
   Le geste écrit donc `tipXof` égal au merci des traces qui restent (jamais
   plus que ce que la pièce portait), ne retire que les lignes posées au
   comptoir (sans `versementId` d'une clé du serveur), et l'écran dit ce qui
   reste. Même règle que la garde 0295 (③ le plancher, ③bis les clés). */

type Objet = Record<string, unknown>;
const objet = (x: unknown): x is Objet => !!x && typeof x === 'object' && !Array.isArray(x);
const francs = (x: unknown): number => {
  const v = Math.round(Number(x));
  return Number.isFinite(v) && v > 0 ? v : 0;
};

/** Une clé de versement du serveur (la règle d'`estUneCleDuServeur`). */
const cleDuServeur = (traces: readonly unknown[], cle: string): boolean =>
  /^(kkia|mtn)-/.test(cle) || traces.some((t) => objet(t) && t.id === cle);

export type PourboireEfface = {
  /** Le `tipXof` à écrire : le merci des traces qui restent, plafonné. */
  tipXof: number;
  /** Les lignes posées qui restent (celles du serveur), ou undefined. */
  pourboiresPoses: Objet[] | undefined;
  /** Ce qui reste, en francs : le merci payé en ligne. */
  resteXof: number;
};

export function pourboireEfface(piece: {
  tipXof?: unknown; payments?: readonly unknown[] | null; reglementsEnLigne?: readonly unknown[] | null; pourboiresPoses?: readonly unknown[] | null;
}): PourboireEfface {
  const ids = new Set((Array.isArray(piece.payments) ? piece.payments : []).map((v) => (objet(v) && typeof v.id === 'string' ? v.id.trim() : '')).filter(Boolean));
  const traces = Array.isArray(piece.reglementsEnLigne) ? piece.reglementsEnLigne : [];
  const merciEnLigne = traces.reduce<number>((s, t) => s + (objet(t) && typeof t.id === 'string' && ids.has(t.id.trim()) ? francs(t.pourboireXof) : 0), 0);
  const tipXof = Math.min(merciEnLigne, francs(piece.tipXof));
  const poses = (Array.isArray(piece.pourboiresPoses) ? piece.pourboiresPoses : []).filter((x): x is Objet => {
    if (!objet(x) || typeof x.versementId !== 'string') return false;
    const cle = x.versementId.trim();
    return !!cle && ids.has(cle) && cleDuServeur(traces, cle);
  });
  return { tipXof, pourboiresPoses: tipXof > 0 && poses.length > 0 ? poses : undefined, resteXof: tipXof };
}
