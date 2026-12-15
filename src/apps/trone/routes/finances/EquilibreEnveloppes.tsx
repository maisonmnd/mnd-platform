import { useState } from 'react';
import { Button, Input, Select } from '../../../../ds/components';
import { BENEFICIAIRES } from '../../../../shared/foyer';
import {
  ARGENT_DE_POCHE, enveloppesProposees, niveauxDesEnveloppes, parMoisDe, RYTHME_DIT,
  type BesoinObserve, type EnveloppeDuFoyer, type EquilibreDuDirigeant, type Niveau, type RythmeDEnveloppe,
} from '../../../../shared/equilibre-du-dirigeant-pur';
import { uid } from '../../../../shared/store';

/* ══ LES ENVELOPPES DU FOYER, MENSUALISÉES — 15 décembre 2026 (lot 2) ═══════
   Maquette v3, section 3, et arbitrage 3 : un versement commun du foyer, plus
   un argent de poche NOMMÉ pour chacun, libre d'emploi, sans justification.
   Grenat propose les enveloppes depuis l'observé (trois mois clos) ; la
   direction règle le rythme, le montant, le niveau. L'annuel et le saisonnier
   se mensualisent en provision, et disent le mois où ils tombent. Tout vit au
   document de l'équilibre, réservé au souverain (0291). Une ligne s'écrit en
   quittant le champ, jamais à chaque frappe. */

const NIVEAUX: { v: Niveau; dit: string }[] = [
  { v: 'essentielle', dit: 'Essentielle' }, { v: 'equilibre', dit: 'Équilibre' }, { v: 'confort', dit: 'Confort' },
];
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

function LigneDEnveloppe({ e, observeXof, fmt, onChange, onRetirer, actif }: {
  e: EnveloppeDuFoyer; observeXof: number | null; fmt: (n: number) => string;
  onChange: (x: EnveloppeDuFoyer) => void; onRetirer: () => void; actif: boolean;
}) {
  const [nom, setNom] = useState(e.nom);
  const [montant, setMontant] = useState(String(e.montantXof));
  const annuel = e.rythme === 'annuel' || e.rythme === 'saisonnier';
  const posons = (patch: Partial<EnveloppeDuFoyer>) => onChange({ ...e, ...patch });
  return (
    <tr>
      <td>
        <Input value={nom} disabled={!actif} aria-label="Nom de l’enveloppe"
          onChange={(x) => setNom(x.target.value)}
          onBlur={() => { const n = nom.trim().slice(0, 60); if (n && n !== e.nom) posons({ nom: n }); else setNom(e.nom); }} />
        {e.pour && <small className="eqd-sous">Nommée · libre d’emploi</small>}
      </td>
      <td>
        <Select value={e.rythme} disabled={!actif} aria-label="Rythme" onChange={(x) => posons({ rythme: x.target.value as RythmeDEnveloppe })}>
          {(Object.keys(RYTHME_DIT) as RythmeDEnveloppe[]).map((r) => <option key={r} value={r}>{RYTHME_DIT[r]}</option>)}
        </Select>
        {annuel && (
          <Select value={String(e.moisDuGros?.[0] ?? '')} disabled={!actif} aria-label="Le mois où elle tombe"
            onChange={(x) => posons({ moisDuGros: x.target.value ? [Number(x.target.value)] : [] })}>
            <option value="">Tombe en…</option>
            {MOIS_COURTS.map((m, i) => <option key={m} value={String(i + 1)}>{m}</option>)}
          </Select>
        )}
      </td>
      <td>
        <Input inputMode="numeric" value={montant} disabled={!actif} aria-label={annuel ? 'Montant par an' : 'Montant par mois'}
          onChange={(x) => setMontant(x.target.value)}
          onBlur={() => {
            const n = Math.round(Number(montant.replace(/\s/g, '')));
            if (Number.isFinite(n) && n >= 0 && n !== e.montantXof) posons({ montantXof: n }); else setMontant(String(e.montantXof));
          }} />
        <small className="eqd-sous">{annuel ? 'par an' : 'par mois'}</small>
      </td>
      <td>
        <Select value={e.niveau} disabled={!actif} aria-label="Niveau" onChange={(x) => posons({ niveau: x.target.value as Niveau })}>
          {NIVEAUX.map((n) => <option key={n.v} value={n.v}>{n.dit}</option>)}
        </Select>
      </td>
      <td className="eqd-num">{fmt(parMoisDe(e))}</td>
      <td className="eqd-num eqd-pale">{observeXof === null ? '' : fmt(observeXof)}</td>
      <td><button type="button" className="eqd-geste" disabled={!actif} onClick={onRetirer}>Retirer</button></td>
    </tr>
  );
}

export function EnveloppesDuFoyer({ doc, setDoc, descendu, besoin, fmt }: {
  doc: EquilibreDuDirigeant;
  setDoc: (f: (prev: EquilibreDuDirigeant) => EquilibreDuDirigeant) => void;
  descendu: boolean;
  besoin: BesoinObserve;
  fmt: (n: number) => string;
}) {
  const enveloppes = doc.enveloppes ?? [];
  const pose = (liste: EnveloppeDuFoyer[]) => { if (descendu) setDoc((prev) => ({ ...prev, enveloppes: liste })); };
  const observe = (e: EnveloppeDuFoyer): number | null => {
    const cle = e.pour ? `${ARGENT_DE_POCHE} · ${e.pour}` : (e.motif ?? e.nom);
    return besoin.parMotif.find((m) => m.motif === cle)?.parMoisXof ?? null;
  };
  const niveaux = niveauxDesEnveloppes(enveloppes);
  const nommes = BENEFICIAIRES.filter((b) => b !== 'Foyer' && !enveloppes.some((e) => e.pour === b));
  return (
    <div className="eqd-bloc">
      {enveloppes.length === 0 ? (
        <div className="eqd-actes">
          <span className="eqd-note">Aucune enveloppe réglée. Grenat les propose depuis les {besoin.mois.length} mois clos observés ; vous réglez ensuite le rythme et le montant.</span>
          <Button size="sm" disabled={!descendu || besoin.parMotif.length === 0} onClick={() => pose(enveloppesProposees(besoin, () => `env-${uid()}`))}>Proposer les enveloppes</Button>
        </div>
      ) : (
        <div className="eqd-table eqd-enveloppes">
          <table>
            <thead><tr><th>Enveloppe</th><th>Rythme</th><th>Montant</th><th>Niveau</th><th className="eqd-num">Par mois</th><th className="eqd-num">Observé</th><th /></tr></thead>
            <tbody>
              {enveloppes.map((e) => (
                <LigneDEnveloppe key={`${e.id}:${e.nom}:${e.montantXof}`} e={e} observeXof={observe(e)} fmt={fmt} actif={descendu}
                  onChange={(x) => pose(enveloppes.map((y) => (y.id === x.id ? x : y)))}
                  onRetirer={() => pose(enveloppes.filter((y) => y.id !== e.id))} />
              ))}
              <tr className="eqd-total"><td colSpan={4}>Essentielle</td><td className="eqd-num">{fmt(niveaux.essentielleXof)}</td><td colSpan={2} /></tr>
              <tr className="eqd-total"><td colSpan={4}>Équilibre (avec l’argent de poche)</td><td className="eqd-num">{fmt(niveaux.equilibreXof)}</td><td colSpan={2} /></tr>
              <tr className="eqd-total"><td colSpan={4}>Confort</td><td className="eqd-num">{fmt(niveaux.confortXof)}</td><td colSpan={2} /></tr>
            </tbody>
          </table>
        </div>
      )}
      <div className="eqd-actes">
        {enveloppes.length > 0 && (
          <Button size="sm" variant="ghost" disabled={!descendu}
            onClick={() => pose([...enveloppes, { id: `env-${uid()}`, nom: 'Nouvelle enveloppe', rythme: 'mensuel-variable', montantXof: 0, niveau: 'equilibre' }])}>
            Ajouter une enveloppe
          </Button>
        )}
        {nommes.map((b) => (
          <Button key={b} size="sm" variant="ghost" disabled={!descendu}
            onClick={() => pose([...enveloppes, { id: `env-${uid()}`, nom: `${ARGENT_DE_POCHE} · ${b}`, pour: b, rythme: 'mensuel-fixe', montantXof: observeDe(besoin, b), niveau: 'equilibre' }])}>
            {`${ARGENT_DE_POCHE} · ${b}`}
          </Button>
        ))}
      </div>
      <p className="eqd-note">Un versement commun du foyer le 1er, plus un argent de poche nommé pour chacun : libre d’emploi, sans justification. Les prélèvements nommés le nourrissent.</p>
    </div>
  );
}

/** L'argent de poche observé d'un bénéficiaire, au millier près. */
const observeDe = (besoin: BesoinObserve, b: string): number =>
  Math.round((besoin.parMotif.find((m) => m.motif === `${ARGENT_DE_POCHE} · ${b}`)?.parMoisXof ?? 0) / 1000) * 1000;
