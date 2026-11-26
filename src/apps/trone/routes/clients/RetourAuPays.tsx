import { useMemo, useState } from 'react';
import { Button, Input, toast } from '../../../../ds/components';
import { useBranch } from '../../../../shared/branches';
import { useStaff } from '../../../../shared/auth';
import { useClients } from '../../../../shared/clients';
import { settingsStore, useSettings } from '../../../../shared/settings';
import { useMessagesWa, lienWaMe } from '../../../../shared/conversations';
import { appelDe } from '../../../../shared/civilite';
import { signeLeMessage } from '../../../../shared/identite';
import { momentDuSalon } from '../../../../shared/calendrier';
import { derniersMessagesHorsService } from '../../../../shared/dernier-message-pur';
import type { FicheDuClassement, ResultatDuClassement } from '../../../../shared/classement-pur';
import {
  FENETRES_DU_RETOUR, RAISON_DU_SILENCE_DITE, attentionDuRetour, fenetresDuRetour, jourDuRetourDit, ligneDuRetour, listeDuRetour, messageDuRetour,
  saisonDite, saisonEnVue, saisonDuJour, type ClienteDuRetour, type ReglageDuRetour, type SaisonDuRetour,
} from '../../../../shared/retour-au-pays-pur';
import { envoisStore, useEnvois } from '../equipe/data';
import { useBranchAppointments } from './_shared';

/* ══ LE RETOUR AU PAYS, AU TRÔNE — 26 novembre 2026 ══════════════════════
   « La diaspora, avant les fêtes » (audit du Trône, validé par Yéman). Un
   onglet du Classement : pendant la saison, les clientes de la diaspora (le
   lieu du classement en vigueur), celles qui viennent (un rendez-vous dans
   la saison) et celles qui n'ont pas encore réservé. À ces dernières, un
   message prêt, « vous rentrez à Cotonou ? », qui part À LA MAIN par le
   bouton WhatsApp, comme les relances de Perle : jamais par Meta, jamais
   après un STOP, une fois par saison, deux nouvelles en trente jours au plus,
   quatorze jours après tout autre message hors service (`porteDuRetour`).
   Perle, elle, garde la diaspora à l'écart de tout le reste.

   La direction règle ici la saison (`mnd_settings.saisonDuRetour`) : ses
   deux fenêtres, l'acompte de la saison (vide : la règle de la Maison) et une
   attention (vide : rien n'est promis). */

const MJ = /^(\d{1,2})\/(\d{1,2})$/;
/** « 10/12 » → « 12-10 » ; illisible : null. */
const versMoisJour = (s: string): string | null => {
  const r = MJ.exec(s.trim());
  if (!r) return null;
  const j = Number(r[1]);
  const m = Number(r[2]);
  if (m < 1 || m > 12 || j < 1 || j > [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]) return null;
  return `${String(m).padStart(2, '0')}-${String(j).padStart(2, '0')}`;
};
/** « 12-10 » → « 10/12 ». */
const versJourMois = (mj: string): string => `${mj.slice(3, 5)}/${mj.slice(0, 2)}`;

export default function RetourAuPays({ fiches, res }: { fiches: readonly FicheDuClassement[]; res: (f: FicheDuClassement) => ResultatDuClassement }) {
  const { branch } = useBranch();
  const moi = useStaff();
  const direction = moi?.role === 'souverain' || moi?.role === 'gerant';
  const [reglages] = useSettings();
  const reglage = reglages.saisonDuRetour as ReglageDuRetour | undefined;
  const [clients] = useClients();
  const rdvs = useBranchAppointments();
  const [envois] = useEnvois();
  const [messages] = useMessagesWa();
  const aujourdhui = momentDuSalon().jour;
  const enCours = saisonDuJour(aujourdhui, reglage);
  const vue: SaisonDuRetour | null = saisonEnVue(aujourdhui, reglage);

  /* Les clientes de la diaspora : le lieu du classement en vigueur ; ni fiche d'essai, ni locks défaits. */
  const diaspora = useMemo(() => fiches.filter((f) => !f.essai && !f.locksDefaits && res(f).groupe === 'diaspora'), [fiches, res]);
  const liste = useMemo(() => {
    if (!vue) return { viennent: [], attendues: [] };
    const derniers = derniersMessagesHorsService(envois, messages);
    const parId = new Map(clients.map((c) => [c.id, c]));
    const clientes: ClienteDuRetour[] = diaspora.map((f) => ({
      id: f.id, nom: f.nom, stop: f.accord === 'stop', telephone: !!(parId.get(f.id)?.phone ?? '').replace(/\D/g, ''),
      ...(derniers.get(f.id) ? { dernierHorsService: derniers.get(f.id) } : {}),
    }));
    return listeDuRetour({ clientes, rdvs, envois, saison: vue, aujourdhui });
  }, [vue, diaspora, clients, rdvs, envois, messages, aujourdhui]);

  const lien = `${window.location.origin}/retour-au-pays/`;
  const attention = attentionDuRetour(reglage);
  const texteDe = (clientId: string): string => {
    const c = clients.find((x) => x.id === clientId);
    return signeLeMessage(messageDuRetour({ appel: c ? appelDe(c) : '', saison: vue!, lien, attention }));
  };
  const noteLEnvoi = (clientId: string, texte: string) => {
    if (!vue) return;
    const ligne = ligneDuRetour({ clientId, branchId: branch.id, saison: vue, maintenantIso: new Date().toISOString(), texte, ...(moi?.name ? { par: moi.name } : {}) });
    envoisStore.set((prev) => [...prev.filter((e) => e.id !== ligne.id), ligne as unknown as (typeof prev)[number]]);
  };
  const [ouvert, setOuvert] = useState<string | null>(null);

  return (
    <>
      <div className="trc-cl-tete">
        <h3>Le retour au pays <span className="trc-cl-meta">{diaspora.length}</span></h3>
        <p>
          {enCours ? `La saison court ${saisonDite(enCours)} ${enCours.au.slice(0, 4)}.`
            : vue ? `Hors saison. La prochaine s’ouvre le ${jourDuRetourDit(vue.du, true)} et court ${saisonDite(vue)}.`
              : 'La saison est éteinte : ni la page du site, ni la carte de Ma Couronne ne se montrent.'}
          {' '}Les clientes de la diaspora (le lieu du classement), celles qui viennent pendant la saison, et celles qui n’ont pas encore réservé. Le message part à la main, jamais seul ; Perle les laisse en dehors de tout le reste.
        </p>
      </div>

      {vue && (
        <>
          <section className="trc-cl-bloc">
            <h3>Elles viennent <span className="trc-cl-meta">{liste.viennent.length}</span></h3>
            <div className="trc-cl-liste">
              {liste.viennent.length === 0 && <div className="trc-cl-vide">Aucun rendez-vous de la diaspora dans la saison pour l’instant.</div>}
              {liste.viennent.map((l) => (
                <div key={l.clientId} className="trc-cl-rangee" style={{ cursor: 'default' }}>
                  <span className="trc-cl-nom">{l.nom}</span>
                  <span className="trc-cl-meta">{l.rdvs.map((r) => `${jourDuRetourDit(r.date)}${r.time ? ` à ${r.time.replace(':', ' h ')}` : ''}`).join(' · ')}</span>
                  <span className="trc-cl-puces"><span className="trc-cl-puce is-ok">{l.rdvs.length > 1 ? `${l.rdvs.length} rendez-vous` : 'un rendez-vous'}</span></span>
                </div>
              ))}
            </div>
          </section>

          <section className="trc-cl-bloc">
            <h3>Pas encore réservé <span className="trc-cl-meta">{liste.attendues.length}</span></h3>
            <p>Le message dit la saison et donne le lien de la page « Le retour au pays » du site. Aucune remise, aucun prix.</p>
            <div className="trc-cl-liste">
              {liste.attendues.length === 0 && <div className="trc-cl-vide">Toutes ont déjà réservé.</div>}
              {liste.attendues.map((l) => {
                const c = clients.find((x) => x.id === l.clientId);
                const ouverte = !!l.porte?.ouverte;
                const texte = ouverte ? texteDe(l.clientId) : '';
                const wa = ouverte ? lienWaMe(c?.phone, texte) : null;
                const estOuvert = ouvert === l.clientId;
                return (
                  <div key={l.clientId}>
                    <button type="button" className="trc-cl-rangee" aria-expanded={estOuvert} onClick={() => setOuvert(estOuvert ? null : l.clientId)}>
                      <span className="trc-cl-nom">{l.nom}</span>
                      <span className="trc-cl-meta">{l.porte && !l.porte.ouverte ? `Pas de message : ${RAISON_DU_SILENCE_DITE[l.porte.raison]}` : 'Message prêt'}</span>
                      <span className="trc-cl-puces">{ouverte && <span className="trc-cl-puce is-choix">à la main</span>}</span>
                    </button>
                    {estOuvert && ouverte && (
                      <div className="trc-cl-dossier" style={{ gridTemplateColumns: 'minmax(0, 1fr)', gap: 10 }}>
                        <p className="trc-cl-message" style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{texte}</p>
                        <div className="trc-cl-actions">
                          {wa && <a className="mnd-btn mnd-btn--copper mnd-btn--sm" href={wa} target="_blank" rel="noreferrer" onClick={() => noteLEnvoi(l.clientId, texte)}>Envoyer sur WhatsApp</a>}
                        </div>
                        <p className="trc-cl-dit">Un toucher ouvre WhatsApp avec le message ; il se note au journal des envois, une fois pour la saison.</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}

      {direction && <ReglageDeLaSaison reglage={reglage} par={moi?.name ?? undefined} />}
    </>
  );
}

/* ── La direction règle la saison ─────────────────────────────────────── */
function ReglageDeLaSaison({ reglage, par }: { reglage: ReglageDuRetour | undefined; par?: string }) {
  const fenetres = fenetresDuRetour({ ...reglage, eteinte: false });
  const [champs, setChamps] = useState(() => ({
    f1du: versJourMois(fenetres[0]?.du ?? FENETRES_DU_RETOUR[0].du), f1au: versJourMois(fenetres[0]?.au ?? FENETRES_DU_RETOUR[0].au),
    f2du: versJourMois(fenetres[1]?.du ?? FENETRES_DU_RETOUR[1].du), f2au: versJourMois(fenetres[1]?.au ?? FENETRES_DU_RETOUR[1].au),
    acompte: reglage?.acomptePct ? String(reglage.acomptePct) : '',
    attention: reglage?.attention ?? '',
    eteinte: reglage?.eteinte === true,
  }));
  const change = (k: keyof typeof champs, v: string | boolean) => setChamps((c) => ({ ...c, [k]: v }));
  const enregistre = () => {
    const f = [[champs.f1du, champs.f1au], [champs.f2du, champs.f2au]]
      .map(([du, au]) => ({ du: versMoisJour(du), au: versMoisJour(au) }))
      .filter((x): x is { du: string; au: string } => !!x.du && !!x.au);
    if (f.length === 0) { toast('Aucune fenêtre lisible : écrivez les dates en jour/mois, par exemple 10/12.'); return; }
    const pct = champs.acompte.trim() === '' ? 0 : Number(champs.acompte.replace(',', '.'));
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) { toast('L’acompte se dit en pourcentage, de 0 à 100, ou se laisse vide.'); return; }
    const suivant: ReglageDuRetour & { modifieLe: string; modifiePar?: string } = {
      fenetres: f, eteinte: champs.eteinte, ...(pct > 0 ? { acomptePct: Math.round(pct) } : {}),
      ...(champs.attention.trim() ? { attention: champs.attention.trim().slice(0, 200) } : {}),
      modifieLe: new Date().toISOString(), ...(par ? { modifiePar: par } : {}),
    };
    settingsStore.set((prev) => ({ ...prev, saisonDuRetour: suivant }));
    toast('La saison du retour au pays est enregistrée.');
  };
  return (
    <section className="trc-cl-bloc">
      <h3>La saison</h3>
      <p>Deux fenêtres, en jour/mois. Une fenêtre qui passe le 31 décembre se lit sur deux années. L’acompte de la saison s’applique aux places prises depuis la page « Le retour au pays » pour un jour de la saison ; vide, la règle de la Maison (Paramètres, Réservation et acompte) reste seule. L’attention, vide, ne promet rien.</p>
      <div className="trc-cl-form">
        <label>Les fêtes, du<Input value={champs.f1du} onChange={(e) => change('f1du', e.target.value)} placeholder="10/12" maxLength={5} /></label>
        <label>au<Input value={champs.f1au} onChange={(e) => change('f1au', e.target.value)} placeholder="15/01" maxLength={5} /></label>
        <label>L’été, du<Input value={champs.f2du} onChange={(e) => change('f2du', e.target.value)} placeholder="01/07" maxLength={5} /></label>
        <label>au<Input value={champs.f2au} onChange={(e) => change('f2au', e.target.value)} placeholder="31/08" maxLength={5} /></label>
        <label>Acompte de la saison (%)<Input value={champs.acompte} onChange={(e) => change('acompte', e.target.value)} placeholder="vide : la règle de la Maison" inputMode="numeric" maxLength={3} /></label>
        <label>Une attention de la saison<Input value={champs.attention} onChange={(e) => change('attention', e.target.value)} placeholder="vide : rien n’est promis" maxLength={200} /></label>
        <label className="trc-cl-coche"><input type="checkbox" checked={champs.eteinte} onChange={(e) => change('eteinte', e.target.checked)} /> Éteindre la saison (ni page, ni carte, ni liste)</label>
        <div className="trc-cl-actions"><Button onClick={enregistre}>Enregistrer la saison</Button></div>
      </div>
    </section>
  );
}
