import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Check, Copy, Plus, Search, X } from 'lucide-react';
import { Button, toast } from '../../../ds/components';
import { useBranch } from '../../../shared/branches';
import { LONGUEURS, longueurLabel, mondeLabel, useCategories, useProducts, useServices, type LongueurId, type Service } from '../../../shared/catalog';
import { useClients } from '../../../shared/clients';
import { lienWaMe } from '../../../shared/conversations';
import { fmtMoney } from '../../../shared/currency';
import { enClairDe, nomEtEnClair } from '../../../shared/en-clair-pur';
import { signeLeMessage } from '../../../shared/identite';
import { useBandSets, useModelBands } from '../../../shared/pricing';
import {
  ceQuiManque, devisDepuisLesPrix, dureePour, etatDit, exact, messageDesPrix, montantFerme, rayonsDe, reponsePour, resumeDuTableau, totalPour, tranchesDe,
  trancheDite, valeurDite, type Faits, type Rayon, type Tranche,
} from '../../../shared/prix-rapide';
import { clefDeRecherche, prestationRepond } from '../../../shared/recherche';
import './prix-rapide.css';

/* ══ LES PRIX — 22 décembre 2026 ═══════════════════════════════════════════
   « Quelque part de rapide où je peux vérifier les prix de prestations pour
   les clients, quelle que soit la prestation, avant d'effectuer un devis »
   (Yéman). On tape le nom, le prix est déjà écrit sur la ligne. Les locks, la
   longueur et la cliente sont facultatifs : sans eux, le tableau dit tout.
   Rien ne s'enregistre ici ; les règles vivent dans `shared/prix-rapide.ts`. */

const minutes = (n: number): string => (n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ` ${String(n % 60).padStart(2, '0')}` : ''}`);
const cleDuRayon = (r: Rayon) => r.cat?.id ?? 'autres';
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
  const [bands] = useModelBands();
  const [sets] = useBandSets();

  const [saisie, setSaisie] = useState('');
  const [rayonVu, setRayonVu] = useState('');
  const [prises, setPrises] = useState<string[]>([]);
  const [nombre, setNombre] = useState('');
  const [tranche, setTranche] = useState<Tranche | undefined>();
  const [longueur, setLongueur] = useState<LongueurId | undefined>();
  const [clienteId, setClienteId] = useState('');
  const [chercheElle, setChercheElle] = useState('');
  const [copie, setCopie] = useState(false);
  const champ = useRef<HTMLInputElement>(null);
  const corps = useRef<HTMLDivElement>(null);
  const liste = useRef<HTMLDivElement>(null);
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

  const vivantes = useMemo(() => services.filter((s) => s.archived !== true), [services]);
  const cle = clefDeRecherche(saisie);
  /* LES CATÉGORIES DU CATALOGUE, DANS SON ORDRE. La recherche regarde partout, et garde les titres. */
  const rayons = useMemo(() => rayonsDe(cats, vivantes), [cats, vivantes]);
  const vus = useMemo(() => {
    const garde = (juge: (s: Service, r: Rayon) => boolean) => rayons
      .map((r) => ({ ...r, services: r.services.filter((s) => juge(s, r)) }))
      .filter((r) => r.services.length > 0);
    /* LE NOM ET SES MOTS EN CLAIR D'ABORD ; le nom de la catégorie seulement si aucune prestation ne répond d'elle-même. */
    const parLeNom = cle ? garde((s) => prestationRepond(`${s.name} ${enClairDe(s)}`, saisie)) : [];
    const retenus = !cle ? rayons.filter((r) => !rayonVu || cleDuRayon(r) === rayonVu)
      : parLeNom.length ? parLeNom
        : garde((s, r) => prestationRepond([s.name, r.cat?.fon, r.cat?.label, r.parent?.fon, r.parent?.label].filter(Boolean).join(' '), saisie));
    return retenus.map((r) => ({ ...r, lignes: r.services.map((sv) => reponsePour(maison, faits, sv)) }));
  }, [rayons, cle, saisie, rayonVu, maison, faits]);
  const premiere = cle ? vus[0]?.lignes[0]?.sv.id : undefined;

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
            ref={champ} value={saisie} onChange={(e) => { setSaisie(e.target.value); setRayonVu(''); }} aria-label="Quelle prestation ?" placeholder="Quelle prestation ?"
            onKeyDown={(e) => { if (e.key === 'Enter' && premiere && !prises.includes(premiere)) { e.preventDefault(); bascule(premiere); } }}
          />
          <button type="button" className="prx__fermer" onClick={surFermer} aria-label="Fermer"><X size={18} /></button>
        </div>

        <label className="prx__rayons">
          <span className="prx__titre">Catégorie</span>
          <select value={rayonVu} onChange={(e) => { setRayonVu(e.target.value); setSaisie(''); requestAnimationFrame(() => liste.current?.scrollIntoView({ block: 'start' })); }}>
            <option value="">Toutes</option>
            {rayons.map((r) => (
              <option key={cleDuRayon(r)} value={cleDuRayon(r)}>{r.parent ? '\u00a0\u00a0\u00a0' : ''}{r.cat ? [r.cat.fon, r.cat.label].filter(Boolean).join(' · ') : 'Autres'} ({r.services.length})</option>
            ))}
          </select>
        </label>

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

          <div className="prx__liste" ref={liste}>
            {vus.length === 0 && <div className="trf-hint">Rien pour « {saisie.trim()} ». Essayez un autre mot.</div>}
            {vus.map((r, i) => (
              <Fragment key={cleDuRayon(r)}>
                {r.monde && r.monde !== vus[i - 1]?.monde && <div className="prx__monde">{mondeLabel(r.monde)}</div>}
                <section className="prx__rayon" aria-label={r.cat ? r.cat.fon || r.cat.label : 'Autres'}>
                  <h3 className="prx__entete">
                    <span>{r.cat ? r.cat.fon || r.cat.label : 'Autres'}</span>
                    {r.cat?.fon && r.cat.label && <small>{r.cat.label}</small>}
                    {r.parent && <small>dans {r.parent.fon || r.parent.label}</small>}
                  </h3>
                  {r.lignes.map((l) => {
                    const prise = prises.includes(l.sv.id);
                    const mots = enClairDe(l.sv);
                    return (
                      <button key={l.sv.id} type="button" className={`prx__ligne${prise ? ' is-prise' : ''}${l.sv.id === premiere ? ' is-premiere' : ''}`} aria-pressed={prise} onClick={() => bascule(l.sv.id)}>
                        <span className="prx__nom">{l.sv.name}{mots && <small>{mots}</small>}</span>
                        <span className="prx__valeur">{l.tableau ? resumeDuTableau(l.tableau, argent) : etatDit(l)}</span>
                        {prise ? <Check size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
                      </button>
                    );
                  })}
                </section>
              </Fragment>
            ))}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
