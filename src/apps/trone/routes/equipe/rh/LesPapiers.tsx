import { useEffect, useMemo, useState } from 'react';
import { Card } from '../../../../../ds/components';
import { enVigueur, useReglement } from '../../../../../shared/textes';
import { useRegistreRh } from '../../../../../shared/rh';
import { useBranch } from '../../../../../shared/branches';
import { usePrets, restesDesPretsDe } from '../../../../../shared/foyer';
import { identiteDuPersonnel, lettresDuPretDuPersonnel, type LettreRangee } from '../../../../../shared/engagements-coffre';
import { type PieceDuDossier } from '../../../../../shared/rh-pur';
import {
  COLONNES_DE_PAPIERS, MOT_DE_L_ETAT, etatDesLettresDuPret, papiersDe, pretCourantDe, type ColonneDePapier, type EtatDuPapier, type Papier,
} from '../../../../../shared/personnel-pur';
import type { StaffMember } from '../data';
import { aujourdhuiRh } from './_ui';

/* ══ LES PAPIERS DE TOUTE L'ÉQUIPE — 9 décembre 2026 ═════════════════════

   « Retrouver les contrats du personnel, facile à signer à l'écran, et à
   retrouver » (Yéman). Une grille, un membre par ligne, une pièce par
   colonne, l'état en couleur. Le nom reste collé à gauche quand on fait
   défiler. Un toucher sur une case ouvre la personne sur « Ses papiers »,
   où le papier se signe ou se prépare : la grille montre, elle ne fait pas.

   LES MÊMES RÈGLES QUE LE VOLET « SES PAPIERS » (`papiersDe`, personnel-pur) :
   la grille et le dossier ne peuvent pas se contredire. */

export type IdentitesLues = Record<string, 'oui' | 'non' | 'inconnu'>;
/** Les lettres du coffre, membre par membre, TELLES QUE LUES (16 décembre
    2026) : la liste, ou `null` si la lecture a échoué ; un membre absent
    n'a pas encore été lu. Le hook réduisait tout à « signées / vierges »,
    tous prêts confondus et l'échec compris : une lettre signée pour un
    ancien prêt disait « signées » pour le nouveau, et un coffre muet disait
    « manquant ». C'est `etatDesLettresDuPret` qui conclut, prêt par prêt. */
export type LettresLues = Record<string, readonly LettreRangee[] | null>;

/** Lit, pour chaque membre, si sa pièce d'identité est au coffre et où en
    sont ses lettres de prêt. Partagé avec L'équipe pour ne lire qu'une fois. */
export function useCoffreDuPersonnel(team: readonly StaffMember[], estDirection: boolean): { identites: IdentitesLues; lettres: LettresLues } {
  const [identites, setIdentites] = useState<IdentitesLues>({});
  const [lettres, setLettres] = useState<LettresLues>({});
  const ids = team.map((m) => m.id).join('|');
  useEffect(() => {
    if (!estDirection) return;
    let vivant = true;
    const liste = ids ? ids.split('|') : [];
    void Promise.all(liste.map(async (id) => {
      const [piece, lues] = await Promise.all([identiteDuPersonnel(id), lettresDuPretDuPersonnel(id)]);
      return [id, piece === null ? 'inconnu' : piece.length ? 'oui' : 'non', lues] as const;
    })).then((rows) => {
      if (!vivant) return;
      setIdentites(Object.fromEntries(rows.map(([id, i]) => [id, i])));
      setLettres(Object.fromEntries(rows.map(([id, , l]) => [id, l])));
    });
    return () => { vivant = false; };
  }, [ids, estDirection]);
  return { identites, lettres };
}

const classeDe = (e: EtatDuPapier): string =>
  e === 'signe' || e === 'valide' || e === 'depose' ? 'is-ok' : e === 'attend' ? 'is-attend' : e === 'manquant' ? 'is-non' : 'is-nul';

const motCourt = (p: Papier): string => {
  if (p.etat === 'sans-objet') return p.colonne === 'avenant' || p.colonne === 'lettres-du-pret' ? 'Aucun' : 'Sans objet';
  if (p.etat === 'signe' && (p.colonne === 'contrat' || p.colonne === 'avenant')) return `${MOT_DE_L_ETAT.signe} · ${p.sous.replace(/^signé le /, '')}`.replace(/ · elle la lit aussi$/, '');
  if (p.etat === 'attend' && p.colonne === 'avenant') return `À signer · ${p.titre.replace(/^Avenant · /, '')}`;
  if (p.etat === 'valide' || p.etat === 'depose') return p.sous.startsWith('n° ') ? 'Déposé' : MOT_DE_L_ETAT[p.etat];
  return MOT_DE_L_ETAT[p.etat];
};

export default function LesPapiers({ team, estDirection, ouvre }: {
  team: readonly StaffMember[];
  estDirection: boolean;
  /** Ouvre la personne sur « Ses papiers ». */
  ouvre: (m: StaffMember) => void;
}) {
  const registre = useRegistreRh();
  const [etatReglement] = useReglement();
  const [prets] = usePrets();
  const { branch } = useBranch();
  const jour = aujourdhuiRh();
  const { identites, lettres } = useCoffreDuPersonnel(team, estDirection);
  const enVigueurVersion = enVigueur(etatReglement).version;

  const lignes = useMemo(() => team.map((m) => {
    const pieces = registre.filter((l): l is PieceDuDossier => l.genre === 'piece' && l.staffId === m.id);
    /* Le même prêt courant que le volet « Son prêt » : mêmes lignes, même règle. */
    const pretsDe = prets.filter((p) => p.branchId === branch.id && p.personneId === m.id);
    const restes = restesDesPretsDe(pretsDe);
    const courant = pretCourantDe(pretsDe, (id) => restes.get(id) ?? 0);
    const papiers = papiersDe({
      fiche: m, pieces, reglementEnVigueur: enVigueurVersion, identite: identites[m.id] ?? 'inconnu',
      pret: courant ? etatDesLettresDuPret(lettres[m.id], courant.id) : null, jour,
    });
    const parColonne = new Map<ColonneDePapier, Papier[]>();
    for (const p of papiers) parColonne.set(p.colonne, [...(parColonne.get(p.colonne) ?? []), p]);
    return { m, parColonne };
  }), [team, registre, prets, branch.id, enVigueurVersion, identites, lettres, jour]);

  const aSigner = lignes.reduce((n, l) => n + [...l.parColonne.values()].flat().filter((p) => p.aSigner).length, 0);
  const manquants = lignes.reduce((n, l) => n + [...l.parColonne.values()].flat().filter((p) => p.etat === 'manquant' && !p.aSigner).length, 0);

  return (
    <div>
      <div className="rh-legende">
        <span><i className="rh-etat is-ok">Signé</i></span>
        <span><i className="rh-etat is-attend">Attend sa signature</i></span>
        <span><i className="rh-etat is-non">Manquant</i></span>
        <span><i className="rh-etat is-nul">Sans objet</i></span>
        <span><i className="rh-etat is-nul" title="Le coffre n’a pas encore répondu, ou ne se lit pas">Non lu</i></span>
        <span style={{ marginLeft: 'auto' }}>{aSigner} à signer · {manquants} manquant{manquants > 1 ? 's' : ''}</span>
      </div>
      <Card style={{ overflow: 'hidden', padding: 0 }}>
        <div className="mnd-scroll-x">
          <table className="rh-grille-papiers">
            <thead>
              <tr>
                <th>Membre</th>
                {COLONNES_DE_PAPIERS.map(([k, l]) => <th key={k}>{l}</th>)}
              </tr>
            </thead>
            <tbody>
              {lignes.map(({ m, parColonne }) => (
                <tr key={m.id}>
                  <td>{m.name}</td>
                  {COLONNES_DE_PAPIERS.map(([k]) => {
                    const ps = parColonne.get(k) ?? [];
                    if (!ps.length) return <td key={k}><span className="rh-etat is-nul">Aucun</span></td>;
                    return (
                      <td key={k}>
                        <span style={{ display: 'inline-flex', gap: 4, flexWrap: 'wrap' }}>
                          {ps.map((p) => (
                            <button key={p.cle} type="button" className={`rh-etat is-clic ${classeDe(p.etat)}`} title={`${p.titre} · ${p.sous}`} onClick={() => ouvre(m)}>
                              {motCourt(p)}
                            </button>
                          ))}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
              {lignes.length === 0 && (
                <tr><td colSpan={COLONNES_DE_PAPIERS.length + 1} className="mnd-muted" style={{ textAlign: 'center', padding: 28 }}>Aucun membre dans cette branche.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
      <p className="mnd-muted" style={{ fontSize: 12, marginTop: 10 }}>
        Un toucher sur une case ouvre la personne sur « Ses papiers », où le papier se signe à l’écran ou se prépare.
      </p>
    </div>
  );
}
