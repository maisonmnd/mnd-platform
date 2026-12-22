import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Check, Copy, Plus, Search, X } from 'lucide-react';
import { Button, toast } from '../../../ds/components';
import { useAppointments } from '../../../shared/agenda';
import { useBranch } from '../../../shared/branches';
import { LONGUEURS, longueurLabel, useCategories, useProducts, useServices, type LongueurId, type Service } from '../../../shared/catalog';
import { useClients } from '../../../shared/clients';
import { lienWaMe } from '../../../shared/conversations';
import { fmtMoney } from '../../../shared/currency';
import { enClairDe, nomEtEnClair } from '../../../shared/en-clair-pur';
import { signeLeMessage } from '../../../shared/identite';
import { useBandSets, useModelBands } from '../../../shared/pricing';
import {
  ceQuiManque, devisDepuisLesPrix, dureePour, etatDit, exact, messageDesPrix, montantFerme, reponsePour, resumeDuTableau, totalPour, tranchesDe,
  trancheDite, valeurDite, type Faits, type Tranche,
} from '../../../shared/prix-rapide';
import { clefDeRecherche, prestationRepond } from '../../../shared/recherche';
import './prix-rapide.css';

/* ══ LES PRIX — 22 décembre 2026 ═══════════════════════════════════════════
   « Quelque part de rapide où je peux vérifier les prix de prestations pour
   les clients, quelle que soit la prestation, avant d'effectuer un devis »
   (Yéman). On tape le nom, le prix est déjà écrit sur la ligne. Les locks, la
   longueur et la cliente sont facultatifs : sans eux, le tableau dit tout.
   Rien ne s'enregistre ici ; les règles vivent dans `shared/prix-rapide.ts`. */

const AU_PLUS = 40;
const minutes = (n: number): string => (n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ` ${String(n % 60).padStart(2, '0')}` : ''}`);
const memeTranche = (a?: Tranche, b?: Tranche) => !!a && !!b && a.min === b.min && a.max === b.max;

export default function LaFenetreDesPrix({ surFermer, avecLesClientes, avecLeDevis }: {
  surFermer: () => void; avecLesClientes: boolean; avecLeDevis: boolean;
}) {
  const navigate = useNavigate();
  const { branch, currency } = useBranch();
  const [services] = useServices();
  const [cats] = useCategories();
  const [produits] = useProducts();
  const [clients] = useClients();
  const [rdvs] = useAppointments();
  const [bands] = useModelBands();
  const [sets] = useBandSets();

  const [saisie, setSaisie] = useState('');
  const [toutVoir, setToutVoir] = useState(false);
  const [prises, setPrises] = useState<string[]>([]);
  const [nombre, setNombre] = useState('');
  const [tranche, setTranche] = useState<Tranche | undefined>();
  const [longueur, setLongueur] = useState<LongueurId | undefined>();
  const [clienteId, setClienteId] = useState('');
  const [chercheElle, setChercheElle] = useState('');
  const [copie, setCopie] = useState(false);
  const champ = useRef<HTMLInputElement>(null);
  const corps = useRef<HTMLDivElement>(null);
  useEffect(() => { champ.current?.focus(); }, []);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') surFermer(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [surFermer]);

  const argent = (n: number) => fmtMoney(n, currency);
  const cliente = clients.find((c) => c.id === clienteId);
  const maison = useMemo(() => ({ services, produits, cats, bands, sets }), [services, produits, cats, bands, sets]);
  const faits: Faits = useMemo(() => {
    const n = Math.floor(Number(nombre));
    return { ...(cliente ? { cliente } : {}), ...(n > 0 ? { locks: exact(n) } : tranche ? { locks: tranche } : {}), ...(longueur ? { longueur } : {}) };
  }, [cliente, nombre, tranche, longueur]);

  /* LES PLUS DEMANDÉES : comptées dans le carnet des six derniers mois, comme « à la une » dans la fenêtre du rendez-vous. */
  const frequence = useMemo(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 6);
    const depuis = d.toISOString().slice(0, 10);
    const n = new Map<string, number>();
    for (const a of rdvs) if (a.branchId === branch.id && a.status !== 'annulé' && a.date >= depuis) for (const id of a.serviceIds ?? []) n.set(id, (n.get(id) ?? 0) + 1);
    return n;
  }, [rdvs, branch.id]);

  const vivantes = useMemo(() => services.filter((s) => s.archived !== true), [services]);
  const famille = (s: Service) => {
    const c = cats.find((x) => x.id === s.categoryId);
    const pere = c?.parentId ? cats.find((x) => x.id === c.parentId) : undefined;
    return { dite: c ? [c.fon, c.label].filter(Boolean).join(' · ') : '', mots: [c?.fon, c?.label, pere?.fon, pere?.label].filter(Boolean).join(' ') };
  };
  const cle = clefDeRecherche(saisie);
  const trouvees = useMemo(() => {
    const debut = (s: Service) => Number(clefDeRecherche(s.name).startsWith(cle));
    const range = (l: Service[]) => l.sort((a, b) => (cle ? debut(b) - debut(a) : 0) || (frequence.get(b.id) ?? 0) - (frequence.get(a.id) ?? 0) || a.name.localeCompare(b.name, 'fr'));
    if (cle) return range(vivantes.filter((s) => prestationRepond(`${s.name} ${enClairDe(s)} ${famille(s).mots}`, saisie)));
    const connues = vivantes.filter((s) => frequence.has(s.id));
    return toutVoir || connues.length === 0 ? range([...vivantes]) : range(connues).slice(0, 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vivantes, cle, frequence, toutVoir, cats]);
  const visibles = toutVoir && !cle ? trouvees : trouvees.slice(0, AU_PLUS);
  const lignes = useMemo(() => visibles.map((sv) => reponsePour(maison, faits, sv)), [visibles, maison, faits]);

  const choisies = prises.map((id) => services.find((s) => s.id === id)).filter((s): s is Service => !!s);
  const total = totalPour(maison, faits, choisies);
  const duree = choisies.length ? dureePour(maison, faits, choisies) : null;
  const seul = montantFerme(total.tableau);
  const manque = ceQuiManque(total.tableau, faits);
  const devis = devisDepuisLesPrix(maison, faits, choisies);
  const message = choisies.length ? messageDesPrix(maison, faits, choisies, argent, (sv) => nomEtEnClair(sv.name, enClairDe(sv))) : '';

  const bascule = (id: string) => {
    setCopie(false);
    setPrises((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
    if (!prises.includes(id)) { setSaisie(''); corps.current?.scrollTo({ top: 0 }); }
  };
  const elles = chercheElle.trim().length >= 2
    ? clients.filter((c) => c.branchId === branch.id && !c.archived)
      .filter((c) => prestationRepond(c.name, chercheElle) || (chercheElle.replace(/\D/g, '').length >= 4 && (c.phone ?? '').replace(/\D/g, '').includes(chercheElle.replace(/\D/g, ''))))
      .slice(0, 5)
    : [];
  /* SA FICHE REMPLIT LES CASES, on peut les corriger : le nombre écrit à l'écran est celui du prix. */
  const prendsElle = (id: string) => {
    const c = clients.find((x) => x.id === id);
    if (!c) return;
    setClienteId(id); setChercheElle(''); setTranche(undefined);
    setNombre(c.lockCount ? String(c.lockCount) : ''); setLongueur(c.longueur);
  };
  const oublieElle = () => { setClienteId(''); setNombre(''); setLongueur(undefined); };

  const vide = !prises.length && !clienteId && !nombre && !tranche && !longueur;
  const copier = () => {
    const t = signeLeMessage(message);
    if (!navigator.clipboard) { toast(t, 9000); return; }
    void navigator.clipboard.writeText(t).then(() => setCopie(true), () => toast(t, 9000));
  };
  const wa = lienWaMe(cliente?.phone, signeLeMessage(message));

  return createPortal(
    <div className="trf-veil prx-voile" onClick={() => { if (vide) surFermer(); }}>
      <div className={`prx${cle ? ' is-cherche' : ''}`} role="dialog" aria-modal="true" aria-label="Les prix" onClick={(e) => e.stopPropagation()}>
        <div className="trf-field prx__cherche">
          <Search size={16} aria-hidden="true" />
          <input
            ref={champ} value={saisie} onChange={(e) => setSaisie(e.target.value)} aria-label="Quelle prestation ?" placeholder="Quelle prestation ?"
            onKeyDown={(e) => { if (e.key === 'Enter' && cle && lignes[0] && !prises.includes(lignes[0].sv.id)) { e.preventDefault(); bascule(lignes[0].sv.id); } }}
          />
          <button type="button" className="prx__fermer" onClick={surFermer} aria-label="Fermer"><X size={18} /></button>
        </div>

        <div className="prx__corps" ref={corps}>
          <div className="prx__faits">
            <div className="prx__fait" role="group" aria-label="Ses locks">
              <span className="prx__titre">Ses locks</span>
              <input
                className="prx__nombre" inputMode="numeric" value={nombre} placeholder="Nombre" aria-label="Nombre de locks"
                onChange={(e) => { setNombre(e.target.value.replace(/\D/g, '').slice(0, 4)); setTranche(undefined); }}
              />
              {tranchesDe(bands).map((t) => {
                const n = Number(nombre);
                const dedans = memeTranche(tranche, t.tranche) || (n >= t.tranche.min && (t.tranche.max === null || n <= t.tranche.max));
                return (
                  <button
                    key={t.tranche.min} type="button" className={`prx__puce${dedans ? ' is-actif' : ''}`} aria-pressed={dedans} title={trancheDite(t.tranche)}
                    onClick={() => { setNombre(''); setTranche(memeTranche(tranche, t.tranche) ? undefined : t.tranche); }}
                  >
                    {t.nom && <b>{t.nom}</b>} {t.tranche.max === null ? `${t.tranche.min} et +` : `${t.tranche.min} à ${t.tranche.max}`}
                  </button>
                );
              })}
            </div>
            <div className="prx__fait" role="group" aria-label="Sa longueur">
              <span className="prx__titre">Sa longueur</span>
              {LONGUEURS.map((l) => (
                <button key={l.id} type="button" className={`prx__puce${longueur === l.id ? ' is-actif' : ''}`} aria-pressed={longueur === l.id} title={l.hint} onClick={() => setLongueur(longueur === l.id ? undefined : l.id)}>
                  <b>{l.label}</b>
                </button>
              ))}
            </div>
            {avecLesClientes && (
              <div className="prx__fait prx__fait--elle" role="group" aria-label="La cliente">
                <span className="prx__titre">La cliente</span>
                {cliente ? (
                  <button type="button" className="prx__puce is-actif" onClick={oublieElle} aria-label={`Retirer ${cliente.name}`}><b>{cliente.name}</b> <X size={12} /></button>
                ) : (
                  <input className="prx__elle" value={chercheElle} onChange={(e) => setChercheElle(e.target.value)} placeholder="Facultatif : son nom ou son numéro" aria-label="Chercher la cliente" />
                )}
                {elles.map((c) => <button key={c.id} type="button" className="prx__puce" onClick={() => prendsElle(c.id)}><b>{c.name}</b></button>)}
              </div>
            )}
          </div>

          {choisies.length > 0 && (
            <section className="prx__reponse" data-prix="reponse" aria-label="Le prix">
              {choisies.map((sv) => {
                const r = reponsePour(maison, faits, sv, choisies);
                return (
                  <div key={sv.id} className="prx__prise">
                    <span className="prx__nom">{sv.name}{r.convenu && <small>Prix convenu avec elle</small>}{r.notes.map((n) => <small key={n}>{n}</small>)}</span>
                    <span className="prx__valeur">{r.tableau ? resumeDuTableau(r.tableau, argent) : etatDit(r)}</span>
                    <button type="button" className="prx__retire" onClick={() => bascule(sv.id)} aria-label={`Retirer ${sv.name}`}><X size={14} /></button>
                  </div>
                );
              })}
              {total.tableau && (seul !== null ? (
                <div className="prx__total" data-prix="total"><span>{total.comptees.length > 1 ? 'Total' : 'Prix'}</span><strong>{argent(seul)}</strong></div>
              ) : (
                <div className="prx__cadre">
                  <table className="prx__tableau" data-prix="tableau">
                    {total.tableau.longueurs.length > 1 && (
                      <thead><tr><th scope="col">Locks</th>{total.tableau.longueurs.map((l) => <th key={l} scope="col">{l === 'long' ? 'Long' : longueurLabel(l)}</th>)}</tr></thead>
                    )}
                    <tbody>
                      {total.tableau.lignes.map((l, i) => (
                        <tr key={i}><th scope="row">{l.tranche ? trancheDite(l.tranche) : 'Toutes'}</th>{l.valeurs.map((v, j) => <td key={j}>{valeurDite(v, argent)}</td>)}</tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
              <p className="prx__dit">
                {duree && <>Durée : {duree.min === duree.max ? minutes(duree.min) : `de ${minutes(duree.min)} à ${minutes(duree.max)}`}. </>}
                {manque && <>Pour un seul prix, il faut {manque}. </>}
                {total.aPart.length > 0 && total.comptees.length > 0 && <>Le total ne compte pas : {total.aPart.map((r) => r.sv.name).join(', ')}.</>}
              </p>
              <div className="prx__gestes">
                {message && <Button size="sm" onClick={copier}>{copie ? <Check size={14} /> : <Copy size={14} />} {copie ? 'Réponse copiée' : 'Copier la réponse'}</Button>}
                {message && wa && <Button size="sm" variant="ghost" onClick={() => window.open(wa, '_blank', 'noopener')}>WhatsApp</Button>}
                {avecLeDevis && devis && (
                  <Button size="sm" variant="ghost" onClick={() => { surFermer(); navigate('/factures?nouveau=devis', { state: { prix: { clientId: clienteId, propose: devis } } }); }}>Faire le devis</Button>
                )}
              </div>
            </section>
          )}

          <div className="trf-group__name">{cle ? `${trouvees.length} prestation${trouvees.length > 1 ? 's' : ''}` : toutVoir || frequence.size === 0 ? 'Tout le Catalogue' : 'Les plus demandées'}</div>
          {lignes.length === 0 && <div className="trf-hint">Rien pour « {saisie.trim()} ». Essayez un autre mot.</div>}
          {lignes.map((r) => {
            const prise = prises.includes(r.sv.id);
            return (
              <button key={r.sv.id} type="button" className={`prx__ligne${prise ? ' is-prise' : ''}`} aria-pressed={prise} onClick={() => bascule(r.sv.id)}>
                <span className="prx__nom">{r.sv.name}<small>{enClairDe(r.sv) || famille(r.sv).dite}</small></span>
                <span className="prx__valeur">{r.tableau ? resumeDuTableau(r.tableau, argent) : etatDit(r)}</span>
                {prise ? <Check size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
              </button>
            );
          })}
          {cle && trouvees.length > AU_PLUS && <div className="trf-hint">Les {AU_PLUS} premières. Ajoutez un mot pour préciser.</div>}
          {!cle && !toutVoir && frequence.size > 0 && <button type="button" className="prx__tout" onClick={() => setToutVoir(true)}>Voir tout le Catalogue</button>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
