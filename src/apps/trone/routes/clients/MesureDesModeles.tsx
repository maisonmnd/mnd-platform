/* ══ CE QUE CHAQUE MODÈLE FAIT NAÎTRE — 3 décembre 2026 ═══════════════════
   L'audit du Trône, B11 : « Pour chaque modèle : lus, répondus, STOP. »
   Sous le tableau des modèles (Conversations › Ce qui part › Modèles), la
   direction seule : combien de messages de chaque modèle ont été lus, ont eu
   une réponse dans les 72 heures, et combien de STOP les ont suivis dans les
   sept jours. Et le plafond vu du journal : ce qu'il a repoussé, ce qu'il a
   écarté. Lecture seule ; aucun nom, aucun numéro : des comptes par modèle.
   La règle : shared/mesure-des-modeles-pur.ts. Les barres sont dessinées à
   la main (SVG), sans librairie. */
import { useMemo, useState } from 'react';
import { useMessagesWa } from '../../../../shared/conversations';
import { messagesSansLesEssais, modeleDit } from '../../../../shared/ce-qui-va-partir-pur';
import { SOLLICITATIONS_PAR_JOUR, SOLLICITATIONS_PAR_SEMAINE } from '../../../../shared/peut-on-lui-ecrire-pur';
import { bilanDuPlafond, mesureDesModeles, partSur, type MesureDuModele } from '../../../../shared/mesure-des-modeles-pur';
import { useEnvois } from '../equipe/data';
import { useFichesDEssai } from './ce-qui-va-partir-donnees';

const PERIODES = [30, 90] as const;
type Periode = (typeof PERIODES)[number];

/** Deux barres fines : la part lue (indigo) et la part répondue (cuivre, un filet). */
function Barres({ lus, repondus }: { lus: number | null; repondus: number | null }) {
  const L = 120;
  const largeur = (p: number | null) => Math.max(0, Math.min(L, Math.round(((p ?? 0) / 100) * L)));
  return (
    <svg width={L} height={14} viewBox={`0 0 ${L} 14`} role="img" aria-label={`Lus ${lus ?? 0} %, répondus ${repondus ?? 0} %`} style={{ display: 'block' }}>
      <rect x={0} y={1} width={L} height={5} rx={2} fill="var(--indigo-50, #EEF0F7)" />
      <rect x={0} y={1} width={largeur(lus)} height={5} rx={2} fill="var(--color-indigo, #2B2F5B)" />
      <rect x={0} y={9} width={L} height={4} rx={2} fill="var(--copper-50, #FAF1E9)" />
      <rect x={0} y={9} width={largeur(repondus)} height={4} rx={2} fill="var(--copper-600, #9A5F38)" />
    </svg>
  );
}

const pourCent = (p: number | null): string => (p === null ? '·' : `${p} %`);

function Ligne({ l, total }: { l: MesureDuModele; total?: boolean }) {
  const lus = partSur(l.lus, l.remis);
  const repondus = partSur(l.repondus, l.remis);
  return (
    <tr data-modele={total ? 'tous' : l.modele} style={total ? { fontWeight: 500 } : undefined}>
      <td>{total ? 'Tous les modèles' : <><code>{l.modele}</code><span className="mnd-muted" style={{ display: 'block', fontSize: 11.5 }}>{modeleDit(l.modele)}</span></>}</td>
      <td className="num">{l.partis}</td>
      <td className="num">{l.remis}</td>
      <td className="num">{l.lus}<span className="mnd-muted" style={{ display: 'block', fontSize: 11.5 }}>{pourCent(lus)}</span></td>
      <td className="num">{l.repondus}<span className="mnd-muted" style={{ display: 'block', fontSize: 11.5 }}>{pourCent(repondus)}</span></td>
      <td className="num">{l.stops}</td>
      <td><Barres lus={lus} repondus={repondus} /></td>
    </tr>
  );
}

export function MesureDesModeles() {
  const [messages] = useMessagesWa();
  const [envois] = useEnvois();
  const essais = useFichesDEssai();
  const [periode, setPeriode] = useState<Periode>(30);
  /* L'instant de la lecture : une fenêtre glissante, la même quel que soit le fuseau du poste. */
  const [maintenantMs] = useState(() => Date.now());
  const depuisMs = maintenantMs - periode * 86_400_000;
  const mesure = useMemo(() => mesureDesModeles(messagesSansLesEssais(messages, essais), depuisMs, maintenantMs),
    [messages, essais, depuisMs, maintenantMs]);
  const plafond = useMemo(() => bilanDuPlafond(envois, new Date(depuisMs).toISOString()), [envois, depuisMs]);

  return (
    <section style={{ marginTop: 22 }} aria-labelledby="mesure-des-modeles" data-mesure-des-modeles="">
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap', marginBottom: 8 }}>
        <span id="mesure-des-modeles" style={{ fontFamily: 'var(--font-serif)', fontSize: 21, color: 'var(--color-indigo)' }}>Ce que chaque modèle fait naître</span>
        <span className="mnd-muted" style={{ fontSize: 12.5 }}>
          Lus, réponses dans les 72 heures, STOP dans les sept jours, au dernier modèle reçu avant eux. La direction seule ; des comptes, aucun nom.
        </span>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
          {PERIODES.map((p) => (
            <button key={p} type="button" className="trc-chip" aria-pressed={periode === p} onClick={() => setPeriode(p)}>{p} jours</button>
          ))}
        </span>
      </div>

      <div className="trc-modeles">
        <table>
          <thead>
            <tr>
              <th>Modèle</th><th className="num">Partis</th><th className="num">Remis</th><th className="num">Lus</th>
              <th className="num">Répondus</th><th className="num">STOP</th><th>Lus et répondus</th>
            </tr>
          </thead>
          <tbody>
            {mesure.lignes.length === 0 && (
              <tr><td colSpan={7} className="mnd-muted">Aucun modèle parti ces {periode} jours.</td></tr>
            )}
            {mesure.lignes.map((l) => <Ligne key={l.modele} l={l} />)}
            {mesure.lignes.length > 1 && <Ligne l={mesure.total} total />}
          </tbody>
        </table>
      </div>

      <div style={{ display: 'grid', gap: 6, marginTop: 10, fontSize: 12.5, lineHeight: 1.6 }} className="mnd-muted">
        <p style={{ margin: 0 }}>
          Les parts se comptent sur les messages remis. « Lu » vient de l’accusé de WhatsApp : une cliente qui a éteint ses accusés de lecture ne paraît jamais lue, le chiffre est un plancher.
          {mesure.stopsSansModele > 0 && ` ${mesure.stopsSansModele} STOP de la période ne suivaient aucun modèle dans les sept jours.`}
        </p>
        <p style={{ margin: 0 }} data-plafond="">
          Le plafond : au plus {SOLLICITATIONS_PAR_JOUR === 1 ? 'un message' : `${SOLLICITATIONS_PAR_JOUR} messages`} non indispensable par jour et {SOLLICITATIONS_PAR_SEMAINE} par semaine, à un même numéro ; les rappels, confirmations, factures et papiers ne sont jamais bornés.
          {' '}Ces {periode} jours : {plafond.repoussees} repoussé{plafond.repoussees > 1 ? 's' : ''} au premier jour libre
          {plafond.enAttente > 0 ? ` (${plafond.enAttente} attend${plafond.enAttente > 1 ? 'ent' : ''} encore son jour)` : ''}, {plafond.ecartees} écarté{plafond.ecartees > 1 ? 's' : ''}.
        </p>
      </div>
    </section>
  );
}
