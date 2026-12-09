import { useMemo, useState } from 'react';
import { PageHead } from '../_ui';
import { Button, Input, Select, toast } from '../../../../ds/components';
import { supabase } from '../../../../shared/supabase';
import { useBranch } from '../../../../shared/branches';
import { useStaff } from '../../../../shared/auth';
import { useClients } from '../../../../shared/clients';
import { appelDe } from '../../../../shared/civilite';
import { momentDuSalon } from '../../../../shared/calendrier';
import { numeroWa } from '../../../../shared/numero-wa-pur';
import { lienWaMe } from '../../../../shared/conversations';
import { EN_ATTENTE, REGLES_PAR_DEFAUT, facteurVivant, heureDeDepart } from '../../../../shared/salle-des-envois';
import {
  CADEAUX_DE_L_ETOILE, CHEMIN_DE_L_IMAGE, ETAT_DIT, RAISON_SANS_ETOILE_DITE, TABLE_DES_ETOILES, candidatesDeLAvent, creneauDit, creneauxProposes,
  etatDeLEtoile, etoileNeuve, jetonDeLEtoile, ligneDEnvoiDeLEtoile, memeCreneau, reponseDite, type CreneauDeLEtoile, type EtatDeLEtoile, type EtoileDeLAvent,
} from '../../../../shared/etoile-de-l-avent-pur';
import { etoilesStore, noteLEtoile, useEtoilesDeLAvent } from '../../../../shared/etoiles-de-l-avent';
import { envoisStore, useEnvois } from './data';
import { useBranchAppointments } from '../clients/_shared';
import './equipe.css';
import '../clients/classement.css';

/* ══ L'ÉTOILE DE L'AVENT, AU TRÔNE — 9 décembre 2026 ═════════════════════
   « La Couronne de l'Avent » : la Maison choisit ici les clientes venues ce
   mois qui reçoivent l'Étoile par WhatsApp, le cadeau de chacune et les
   créneaux de livraison qu'elle peut tenir. Le message part par la salle
   d'attente des envois (dix minutes, retenable, écartable) ; Opale le juge
   comme une nouvelle : jamais après un STOP, jamais sans l'accord des
   nouvelles, deux nouvelles par mois au plus. La cliente répond sur sa page
   (adresse ou retrait, créneau) ; la réponse arrive ici en temps réel. Puis
   l'équipe livre et coche « Livrée ». Sans réponse au bout de 48 heures,
   la ligne dit « à appeler ». Règles : shared/etoile-de-l-avent-pur. */

const AUTRE = '__autre__';
const PUCE: Record<EtatDeLEtoile, string> = {
  'en-salle': 'is-choix', envoyee: '', 'pas-partie': 'is-choix', 'adresse-recue': 'is-ok', 'a-appeler': 'is-choix', livree: 'is-ok', annulee: '',
};

export default function EtoileDeLAvent() {
  const { branch } = useBranch();
  const moi = useStaff();
  const [clients] = useClients();
  const rdvs = useBranchAppointments();
  const [envois] = useEnvois();
  const [etoiles] = useEtoilesDeLAvent();
  const aujourdhui = momentDuSalon().jour;
  const mois = aujourdhui.slice(0, 7);

  const candidates = useMemo(() => candidatesDeLAvent({
    fiches: clients, rdvs: rdvs.map((r) => ({ clientId: r.clientId, date: r.date, status: r.status })),
    etoiles, branchId: branch.id, du: `${mois}-01`, au: `${mois}-31`,
  }), [clients, rdvs, etoiles, branch.id, mois]);

  const [choisies, setChoisies] = useState<Set<string>>(() => new Set());
  const [cadeaux, setCadeaux] = useState<Record<string, string>>({});
  const [autres, setAutres] = useState<Record<string, string>>({});
  const proposes = useMemo(() => creneauxProposes(aujourdhui), [aujourdhui]);
  const [decoches, setDecoches] = useState<CreneauDeLEtoile[]>([]);
  const creneaux = proposes.filter((c) => !decoches.some((d) => memeCreneau(c, d)));
  const [envoi, setEnvoi] = useState(false);

  const cadeauDe = (clientId: string, i: number): string => {
    const v = cadeaux[clientId] ?? CADEAUX_DE_L_ETOILE[i % CADEAUX_DE_L_ETOILE.length];
    return v === AUTRE ? (autres[clientId] ?? '').trim() : v;
  };
  const coche = (id: string, oui: boolean) => setChoisies((s) => { const n = new Set(s); if (oui) n.add(id); else n.delete(id); return n; });
  const bascule = (c: CreneauDeLEtoile) => setDecoches((d) => (d.some((x) => memeCreneau(x, c)) ? d.filter((x) => !memeCreneau(x, c)) : [...d, c]));

  const envoie = async () => {
    const sb = supabase;
    if (!sb) { toast('Pas de connexion au serveur : l’Étoile ne peut pas partir d’ici.'); return; }
    const ids = candidates.filter((c) => c.porte.ouverte && choisies.has(c.clientId));
    if (ids.length === 0 || creneaux.length === 0) return;
    const sansCadeau = ids.filter((c, i) => !cadeauDe(c.clientId, i));
    if (sansCadeau.length) { toast(`Écrivez le cadeau de ${sansCadeau[0].nom}.`); return; }
    setEnvoi(true);
    try {
      const { data: facteur } = await sb.from('documents').select('data').eq('key', 'mnd_facteur').maybeSingle();
      if (!facteurVivant((facteur?.data as { vuLe?: string } | null)?.vuLe, Date.now())) {
        toast('Le facteur des envois ne répond pas depuis plus de cinq minutes : rien n’est parti. Réessayez dans un moment.');
        return;
      }
      const lienImage = `${window.location.origin}${CHEMIN_DE_L_IMAGE}`;
      let partis = 0;
      const soucis: string[] = [];
      for (const c of ids) {
        const fiche = clients.find((x) => x.id === c.clientId);
        const numero = numeroWa(fiche?.phone);
        if (!fiche || !numero) { soucis.push(`${c.nom} : pas de numéro`); continue; }
        const maintenantMs = Date.now();
        const maintenantIso = new Date(maintenantMs).toISOString();
        const aleas = new Uint8Array(26);
        crypto.getRandomValues(aleas);
        const appel = appelDe(fiche);
        const etoile = etoileNeuve({
          jeton: jetonDeLEtoile(aleas), branchId: branch.id, clientId: fiche.id, appel, prenom: appel.replace(/^(Mme|Mlle|M\.)\s+/, ''),
          numero, cadeau: cadeauDe(c.clientId, ids.indexOf(c)), creneaux, maintenantIso, ...(moi?.name ? { par: moi.name } : {}),
        });
        const { error: e1 } = await sb.from(TABLE_DES_ETOILES).insert({ id: etoile.id, branch_id: branch.id, data: etoile });
        if (e1) { soucis.push(`${c.nom} : l’Étoile ne s’est pas écrite`); continue; }
        const depart = heureDeDepart(maintenantMs, REGLES_PAR_DEFAUT);
        const ligne = ligneDEnvoiDeLEtoile({ etoile, partA: new Date(depart.partA).toISOString(), calme: depart.calme, maintenantIso, lienImage });
        const { error: e2 } = await sb.from('envois').insert({ id: ligne.id, branch_id: branch.id, data: ligne });
        if (e2) {
          soucis.push(`${c.nom} : le message ne s’est pas déposé`);
          await sb.from(TABLE_DES_ETOILES).update({ data: { ...etoile, annuleeLe: new Date().toISOString(), annuleePar: 'Le Trône', note: 'le message ne s’est pas déposé' } }).eq('id', etoile.id);
          continue;
        }
        etoilesStore.set((prev) => [...prev.filter((x) => x.id !== etoile.id), etoile]);
        envoisStore.set((prev) => [...prev.filter((x) => x.id !== ligne.id), ligne as unknown as (typeof prev)[number]]);
        partis += 1;
      }
      setChoisies(new Set());
      toast(`${partis} Étoile${partis > 1 ? 's' : ''} en salle d’attente : ${partis > 1 ? 'elles partent' : 'elle part'} dans dix minutes, hors des heures calmes.${soucis.length ? ` ${soucis.join(' · ')}.` : ''}`);
    } finally {
      setEnvoi(false);
    }
  };

  const nChoisies = candidates.filter((c) => c.porte.ouverte && choisies.has(c.clientId)).length;
  const envoisParId = useMemo(() => new Map(envois.map((e) => [e.id, e])), [envois]);
  const miennes = useMemo(() => etoiles.filter((e) => e.branchId === branch.id).sort((a, b) => b.creeLe.localeCompare(a.creeLe)), [etoiles, branch.id]);
  const maintenant = Date.now();
  const marque = (e: EtoileDeLAvent, champ: 'livreeLe' | 'annuleeLe') => {
    const le = new Date().toISOString();
    noteLEtoile({ ...e, [champ]: le, [champ === 'livreeLe' ? 'livreePar' : 'annuleePar']: moi?.name ?? 'Le Trône' } as EtoileDeLAvent);
    toast(champ === 'livreeLe' ? `Livrée : ${e.appel}.` : `Annulée : ${e.appel}.`);
  };

  return (
    <div className="mnd-rise">
      <PageHead
        eyebrow="Marketing · La Couronne de l’Avent"
        title="L’Étoile de l’Avent."
        sub="La Maison choisit, le WhatsApp part, la cliente donne son adresse et son créneau, la Maison livre dans Cotonou. Sans frais."
      />

      <section className="trc-cl-bloc">
        <h3>Les clientes venues en {aujourdhui.slice(5, 7) === '12' ? 'décembre' : 'ce mois'} <span className="trc-cl-meta">{candidates.length}</span></h3>
        <p>Une Étoile par cliente, cachée dans un paquet ou envoyée d’ici, jamais les deux. Sans l’accord des nouvelles, la ligne reste grise : la Maison ne lui écrit pas, elle lui remet l’Étoile à sa prochaine visite.</p>
        <div className="trc-cl-liste">
          {candidates.length === 0 && <div className="trc-cl-vide">Aucune venue ce mois pour l’instant.</div>}
          <table className="mnd-table">
            <thead><tr><th></th><th>Cliente</th><th>Dernière venue</th><th>Porte</th><th>Cadeau</th></tr></thead>
            <tbody>
              {candidates.map((c, i) => {
                const ouverte = c.porte.ouverte;
                const valeur = cadeaux[c.clientId] ?? CADEAUX_DE_L_ETOILE[i % CADEAUX_DE_L_ETOILE.length];
                return (
                  <tr key={c.clientId} style={ouverte ? undefined : { opacity: .55 }}>
                    <td><input type="checkbox" id={`et-${c.clientId}`} disabled={!ouverte} checked={ouverte && choisies.has(c.clientId)} onChange={(e) => coche(c.clientId, e.target.checked)} aria-label={`Choisir ${c.nom}`} /></td>
                    <td><label htmlFor={`et-${c.clientId}`}>{c.nom}</label></td>
                    <td>{c.derniereVenue.slice(8, 10)}/{c.derniereVenue.slice(5, 7)}</td>
                    <td>{ouverte ? <span className="trc-cl-puce is-ok">accord des nouvelles</span> : <span className="trc-cl-puce">{RAISON_SANS_ETOILE_DITE[c.porte.raison]}</span>}</td>
                    <td>
                      {ouverte && (
                        <div style={{ display: 'grid', gap: 6 }}>
                          <Select value={valeur} onChange={(e) => setCadeaux((m) => ({ ...m, [c.clientId]: e.target.value }))} aria-label={`Cadeau de ${c.nom}`}>
                            {CADEAUX_DE_L_ETOILE.map((g) => <option key={g} value={g}>{g}</option>)}
                            <option value={AUTRE}>Un autre cadeau…</option>
                          </Select>
                          {valeur === AUTRE && <Input value={autres[c.clientId] ?? ''} onChange={(e) => setAutres((m) => ({ ...m, [c.clientId]: e.target.value }))} placeholder="le cadeau, tel qu’elle le lira" maxLength={120} />}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="trc-cl-bloc">
        <h3>Les créneaux proposés <span className="trc-cl-meta">{creneaux.length}</span></h3>
        <p>Deux par jour, du surlendemain à sept jours, jamais le dimanche. Décochez ce que la Maison ne peut pas tenir : chaque cliente choisit parmi ce qui reste.</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {proposes.map((c) => {
            const on = creneaux.some((x) => memeCreneau(x, c));
            return <button key={`${c.jour}-${c.de}`} type="button" className={`mnd-btn mnd-btn--sm${on ? '' : ' mnd-btn--ghost'}`} aria-pressed={on} onClick={() => bascule(c)}>{creneauDit(c)}</button>;
          })}
        </div>
        <div className="trc-cl-actions" style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Button variant="copper" disabled={envoi || nChoisies === 0 || creneaux.length === 0} onClick={() => { void envoie(); }}>
            {envoi ? 'Un instant…' : nChoisies ? `Envoyer ${nChoisies} Étoile${nChoisies > 1 ? 's' : ''}` : 'Envoyer'}
          </Button>
          <span className="trc-cl-dit">Le message part par la salle d’attente des envois : dix minutes pour le retenir, jamais la nuit, jamais après un STOP.</span>
        </div>
      </section>

      <section className="trc-cl-bloc">
        <h3>Les Étoiles <span className="trc-cl-meta">{miennes.length}</span></h3>
        <div className="trc-cl-liste">
          {miennes.length === 0 && <div className="trc-cl-vide">Aucune Étoile envoyée pour l’instant.</div>}
          {miennes.length > 0 && (
            <table className="mnd-table">
              <thead><tr><th>Cliente</th><th>Cadeau</th><th>État</th><th>Sa réponse</th><th></th></tr></thead>
              <tbody>
                {miennes.map((e) => {
                  const etat = etatDeLEtoile(e, envoisParId.get(e.envoiId), maintenant);
                  const fiche = clients.find((x) => x.id === e.clientId);
                  const wa = lienWaMe(fiche?.phone ?? e.numero);
                  return (
                    <tr key={e.id}>
                      <td>{e.appel}</td>
                      <td>{e.cadeau}</td>
                      <td><span className={`trc-cl-puce ${PUCE[etat]}`}>{ETAT_DIT[etat]}</span>{e.note ? <div className="trc-cl-dit">{e.note}</div> : null}</td>
                      <td>{e.reponse ? reponseDite(e.reponse) : etat === 'a-appeler' && wa ? <a href={wa} target="_blank" rel="noreferrer">l’appeler ou lui écrire</a> : ''}
                        {e.reponse?.position && <> · <a href={`https://maps.google.com/?q=${e.reponse.position.lat},${e.reponse.position.lng}`} target="_blank" rel="noreferrer">sa position</a></>}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {!e.livreeLe && !e.annuleeLe && <Button size="sm" variant="copper" onClick={() => marque(e, 'livreeLe')}>Livrée</Button>}
                        {' '}
                        {!e.livreeLe && !e.annuleeLe && <Button size="sm" variant="ghost" onClick={() => marque(e, 'annuleeLe')}>Annuler</Button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        <p className="trc-cl-dit" style={{ marginTop: 8 }}>L’adresse d’une cliente sert à la livraison seule. Après la saison, la direction efface les Étoiles livrées.</p>
      </section>
    </div>
  );
}
