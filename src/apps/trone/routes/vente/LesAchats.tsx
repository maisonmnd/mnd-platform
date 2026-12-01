/* ══ LES ACHATS — l'onglet simplifié — 1er décembre 2026 ══════════════════
   « Maintenant que je teste achat c'est trop compliqué, il faut simplifier le
   process » ; « le tableau de bord, tout doit être facile à lire » (Yéman).
   Maquette VXRPZy553qme39Kbg2pF9k, ses choix notés, puis « construis ».

   UN SEUL ONGLET remplace La Centrale, Achats et Saisir un achat (rangés dans
   « Plus ») : le tableau de bord d'abord (à payer, à recevoir, à racheter,
   puis chaque achat sur une ligne, son étape en toutes lettres, un bouton) ;
   un achat se fait chez UN fournisseur, en trois questions ; une commande se
   suit en trois temps, commandé, payé, reçu.

   CET ÉCRAN NE CALCULE RIEN : l'étape et le reste à payer viennent de
   `achats-simples-pur`, les gestes de `centrale.ts` (approuver, envoyer, payer,
   recevoir, recalcul au réel), le coût de revient de la Centrale. */
import { useEffect, useMemo, useState } from 'react';
import { Button, Modal, Select, refus, toast } from '../../../../ds/components';
import { useBranch } from '../../../../shared/branches';
import { fmtMoney } from '../../../../shared/currency';
import { useStaff } from '../../../../shared/auth';
import { uid } from '../../../../shared/store';
import { useCashboxes, cashboxCurrency, caisseParDefaut, type Cashbox, type PieceJointe } from '../../../../shared/finance';
import {
  useProduitsStock, useFournisseurs, useMouvementsStock, useCommandesAchat, useLignesAchat,
  reappro, stocksParProduit, creerFournisseur, fournisseursStore, type ProduitStock,
} from '../../../../shared/stock';
import { calculeScenario, nomComparable, type LigneAchat, type Frais, type Usage } from '../../../../shared/centrale-d-achat-pur';
import {
  useScenariosAchat, useCategoriesAchat, creerScenario, majScenario, lesAchats, commanderLAchat, acheterEtEmporter,
  payerLeBon, recevoirAvecControle, categorieDuBon, CATEGORIE_DU_FRAIS, fournisseurDeLAchat, marchandiseDuBon, usageDeLaFamille,
  type ScenarioAchat, type AchatVu,
} from '../../../../shared/centrale';
import {
  ETAPES, etapeDite, BOUTONS_DE_FRAIS, natureDuBouton, USAGES_SIMPLES, ficheDuNom, lignesDeLaGrille,
  type BoutonDeFrais, type Grille, type LigneSimple,
} from '../../../../shared/achats-simples-pur';
import { echeancesDuBon } from '../../../../shared/centrale-d-achat-pur';
import { demandeAClaude, photoPourClaude } from '../../../../shared/ia-maison';
import {
  CHANTIER_DE_L_ACHAT, USAGE_DE_L_ACHAT, SCHEMA_DE_L_ACHAT, consigneDeLAchat, lectureDeLAchat, lignesDepuisLaLecture,
} from '../../../../shared/achat-par-photos-pur';
import { pagesDuPdf } from '../../../../shared/centrale-catalogue';
import { deposerFichier } from '../../../../shared/fil';
import { todayISO } from '../clients/_shared';
import { maintenant, deviseDite, lit } from './centrale-ui';

type Vue = { t: 'tableau' } | { t: 'achat'; sid?: string; depart?: 'racheter'; fournisseurId?: string } | { t: 'bon'; cid: string };
export type PlusQuoi = 'centrale' | 'bons' | 'photos';

const DEVISES = ['XOF', 'USD', 'EUR', 'CNY'];
const nomDeLaCaisse = (c: Cashbox) => c.name;

/* ═══════════ L'ONGLET ═══════════ */

export default function LesAchats({ onPlus }: { onPlus: (quoi: PlusQuoi) => void }) {
  const [vue, setVue] = useState<Vue>({ t: 'tableau' });
  if (vue.t === 'achat') return <UnAchat key={vue.sid ?? 'neuf'} sid={vue.sid} depart={vue.depart} fournisseurDeDepart={vue.fournisseurId} onRetour={() => setVue({ t: 'tableau' })} onBon={(cid) => setVue({ t: 'bon', cid })} />;
  if (vue.t === 'bon') return <UnBon cid={vue.cid} onRetour={() => setVue({ t: 'tableau' })} onPlus={onPlus} />;
  return <TableauDeBord ouvrir={setVue} onPlus={onPlus} />;
}

/* ═══════════ LE TABLEAU DE BORD ═══════════ */

function TableauDeBord({ ouvrir, onPlus }: { ouvrir: (v: Vue) => void; onPlus: (q: PlusQuoi) => void }) {
  const { branch, currency } = useBranch();
  const [scenarios] = useScenariosAchat();
  const [commandes] = useCommandesAchat();
  const [lignes] = useLignesAchat();
  const [fournisseurs] = useFournisseurs();
  const [produits] = useProduitsStock();
  const [mouvements] = useMouvementsStock();
  const [toutVoir, setToutVoir] = useState(false);
  const [choixRacheter, setChoixRacheter] = useState(false);
  const achats = useMemo(() => lesAchats(branch.id), [branch.id, scenarios, commandes, lignes, fournisseurs, produits]); // eslint-disable-line react-hooks/exhaustive-deps
  const groupes = useMemo(() => reappro(produits, mouvements, branch.id), [produits, mouvements, branch.id]);
  const aRacheter = [...groupes.values()].reduce((t, l) => t + l.length, 0);
  const f = (x: number) => fmtMoney(x, currency);
  const enCours = achats.filter((a) => a.etape === 'a_payer' || a.etape === 'a_recevoir' || a.etape === 'a_commander');
  const finis = achats.filter((a) => a.etape === 'termine');
  const aPayer = achats.filter((a) => a.etape === 'a_payer');
  const aRecevoir = achats.filter((a) => a.etape === 'a_recevoir' || (a.etape === 'a_payer' && a.unites > 0));
  const ouvre = (a: AchatVu) => ouvrir(a.commandeId ? { t: 'bon', cid: a.commandeId } : { t: 'achat', sid: a.scenarioId });

  return (
    <div className="trv-ach">
      <div className="trv-ach-tete">
        <p className="trv-ach-bonjour">Voici où en sont vos achats.</p>
        <Button variant="copper" onClick={() => ouvrir({ t: 'achat' })}>Nouvel achat</Button>
      </div>
      <div className="trv-ach-tuiles">
        <div className="trv-ach-tuile">
          <span className="trv-ach-tuile__nom">À payer</span>
          <span className="trv-ach-tuile__chiffre">{f(aPayer.reduce((t, a) => t + a.resteXof, 0))}</span>
          <span className="trv-ach-tuile__dit">{aPayer.length ? `${aPayer.length} achat${aPayer.length > 1 ? 's' : ''} pas encore soldé${aPayer.length > 1 ? 's' : ''}` : 'Tout est payé.'}</span>
        </div>
        <div className="trv-ach-tuile">
          <span className="trv-ach-tuile__nom">À recevoir</span>
          <span className="trv-ach-tuile__chiffre">{aRecevoir.length}</span>
          <span className="trv-ach-tuile__dit">{aRecevoir.length ? `commande${aRecevoir.length > 1 ? 's' : ''} en route, ${aRecevoir.reduce((t, a) => t + a.unites, 0)} unités` : 'Rien en route.'}</span>
        </div>
        <div className="trv-ach-tuile">
          <span className="trv-ach-tuile__nom">À racheter</span>
          <span className="trv-ach-tuile__chiffre">{aRacheter}</span>
          <span className="trv-ach-tuile__dit">{aRacheter ? `produit${aRacheter > 1 ? 's' : ''} sous leur seuil` : 'Rien sous les seuils.'}</span>
          {aRacheter > 0 && <Button size="sm" variant="ghost" onClick={() => setChoixRacheter(true)}>Préparer l’achat</Button>}
        </div>
      </div>

      <div>
        <div className="trv-ach-etiquette">En cours</div>
        <div className="trv-ach-liste">
          {enCours.length === 0 && <p className="trv-ach-vide">Aucun achat en cours. « Nouvel achat » en commence un.</p>}
          {enCours.map((a) => <LigneDAchat key={a.cle} a={a} f={f} onOuvrir={() => ouvre(a)} />)}
        </div>
      </div>
      <div>
        <div className="trv-ach-etiquette">Terminés</div>
        <div className="trv-ach-liste">
          {finis.length === 0 && <p className="trv-ach-vide">Aucun encore.</p>}
          {(toutVoir ? finis : finis.slice(0, 6)).map((a) => <LigneDAchat key={a.cle} a={a} f={f} onOuvrir={() => ouvre(a)} />)}
        </div>
        {finis.length > 6 && <button type="button" className="trv-ach-lien" onClick={() => setToutVoir((v) => !v)}>{toutVoir ? 'Moins' : `Voir les ${finis.length}`}</button>}
      </div>
      <div className="trv-ach-plus">
        <span className="trv-cen-petit">Plus :</span>
        <button type="button" className="trv-ach-lien" onClick={() => onPlus('centrale')}>la Centrale (catégories, catalogues, équipements, comparer)</button>
        <button type="button" className="trv-ach-lien" onClick={() => onPlus('bons')}>l’ancien écran des bons</button>
        <button type="button" className="trv-ach-lien" onClick={() => onPlus('photos')}>saisir par photos</button>
      </div>

      {choixRacheter && (
        <Modal title="À racheter : chez qui ?" onClose={() => setChoixRacheter(false)} width={520}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[...groupes.entries()].map(([fid, liste]) => (
              <button key={fid || '_'} type="button" className="trv-ach-porte" onClick={() => { setChoixRacheter(false); ouvrir({ t: 'achat', depart: 'racheter', fournisseurId: fid || undefined }); }}>
                <b>{fid ? fournisseurs.find((x) => x.id === fid)?.nom ?? 'Fournisseur' : 'Sans fournisseur'}</b>
                <span>{liste.length} produit{liste.length > 1 ? 's' : ''} · {f(liste.reduce((t, x) => t + x.coutEstimeXof, 0))} estimés</span>
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}

function LigneDAchat({ a, f, onOuvrir }: { a: AchatVu; f: (x: number) => string; onOuvrir: () => void }) {
  return (
    <div className="trv-ach-ligne">
      <div style={{ minWidth: 0 }}>
        <div className="trv-ach-ligne__qui">{a.nom}{a.numero ? <span className="trv-cen-petit"> · {a.numero}</span> : null}</div>
        <div className="trv-ach-ligne__quoi">{a.quoi} · {new Date(`${a.date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
      </div>
      <div className="trv-ach-ligne__total">{f(a.totalXof)}</div>
      <span className={`trv-ach-etat trv-ach-etat--${a.etape}`}>{etapeDite(a.etape, a.resteXof, f)}</span>
      <Button size="sm" variant={a.etape === 'termine' ? 'ghost' : undefined} onClick={onOuvrir}>{ETAPES[a.etape].bouton}</Button>
    </div>
  );
}

/* ═══════════ UN ACHAT : CHEZ QUI, QUOI, OÙ EN ÊTES-VOUS ═══════════ */

export function UnAchat({ sid: sidDeDepart, depart, fournisseurDeDepart, onRetour, onBon }: {
  sid?: string; depart?: 'racheter'; fournisseurDeDepart?: string; onRetour: () => void; onBon: (cid: string) => void;
}) {
  const { branch, currency } = useBranch();
  const moi = useStaff();
  const direction = moi?.role === 'souverain' || moi?.role === 'gerant';
  const [scenarios] = useScenariosAchat();
  const [fournisseurs] = useFournisseurs();
  const [produits] = useProduitsStock();
  const [mouvements] = useMouvementsStock();
  const [categories] = useCategoriesAchat();
  const [caisses] = useCashboxes();
  const [sid, setSid] = useState<string | undefined>(sidDeDepart);
  const [neuf, setNeuf] = useState<{ nom: string; loin: boolean } | null>(null);
  const [devise, setDevise] = useState('XOF');
  const [lit_, setLit] = useState<string>('');
  const [mode, setMode] = useState<'' | 'emporte' | 'commande'>('');
  const [grille, setGrille] = useState(false);
  const [frais, setFrais] = useState<BoutonDeFrais | null>(null);
  const [enCours, setEnCours] = useState(false);
  const s = scenarios.find((x) => x.id === sid);
  const mesFournisseurs = fournisseurs.filter((x) => x.branchId === branch.id && x.actif);
  const fiches = produits.filter((p) => p.branchId === branch.id && p.actif);
  const fid = s ? fournisseurDeLAchat(s) : fournisseurDeDepart;
  const four = fournisseurs.find((x) => x.id === fid);
  const international = four?.origine === 'internationale';
  const mesCaisses = caisses.filter((c) => c.branchId === branch.id && !c.archiveeLe);
  const [caisse, setCaisse] = useState<string>(() => caisseParDefaut(caisses, branch.id, currency)?.name ?? '');
  const [recu, setRecu] = useState<File | null>(null);
  const r = s ? calculeScenario(s) : null;
  const f = (x: number) => fmtMoney(x, currency);

  useEffect(() => {
    const d = s?.lignes.find((l) => l.devise)?.devise;
    if (d) setDevise(d.toUpperCase()); else if (international) setDevise((x) => (x === 'XOF' ? 'USD' : x));
  }, [sid, international]); // eslint-disable-line react-hooks/exhaustive-deps

  /** L'achat naît au premier geste qui compte : un brouillon de plus pour
      rien, c'est ce qui encombrait. */
  const assure = (fournisseurId?: string): string => {
    if (sid) return sid;
    const c = creerScenario(branch.id, `Achat du ${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`, moi?.name ?? '', maintenant());
    if (!c.ok || !c.id) { refus(c.ok ? 'L’achat n’a pas pu naître.' : c.erreur); return ''; }
    const id = c.id;
    const fo = fournisseurId ?? fid;
    if (fo) majScenario(id, maintenant(), (x) => ({ ...x, fournisseurId: fo }));
    setSid(id);
    return id;
  };
  const mes = (id: string, fn: (x: ScenarioAchat) => ScenarioAchat) => { const res = majScenario(id, maintenant(), fn); if (!res.ok) refus(res.erreur); };

  const choisirFournisseur = (id: string) => {
    const x = assure(id);
    if (!x) return;
    mes(x, (sc) => ({ ...sc, fournisseurId: id, lignes: sc.lignes.map((l) => ({ ...l, fournisseurId: id })) }));
    setNeuf(null);
  };
  const creerLeFournisseur = () => {
    if (!neuf?.nom.trim()) { refus('Il manque son nom.'); return; }
    const c = creerFournisseur(branch.id, { nom: neuf.nom.trim() });
    if (!c.ok || !c.id) { refus(c.erreur ?? 'Le fournisseur n’a pas pu naître.'); return; }
    if (neuf.loin) fournisseursStore.set((prev) => prev.map((x) => (x.id === c.id ? { ...x, origine: 'internationale' } : x)));
    choisirFournisseur(c.id);
  };

  const versLigne = (l: Omit<LigneSimple, 'id'> & { id?: string }, fournisseurId: string, dev: string): LigneAchat => ({
    id: l.id ?? `lgn-${uid()}`, produitId: l.produitId, libelle: l.nom, uniteStock: l.unite || 'pièce', fournisseurId,
    emballage: { unite: l.unite || 'pièce', contient: [] }, colis: Math.max(0, Math.round(l.quantite)), prixColis: Math.max(0, l.prix), devise: dev, usage: l.usage,
    ...(l.ficheNeuve ? { ficheNeuve: l.ficheNeuve } : {}),
  });
  const ajouter = (nouvelles: (Omit<LigneSimple, 'id'> & { id?: string })[], dev = devise) => {
    if (!fid) { refus('Choisissez d’abord chez qui.'); return; }
    const x = assure(); if (!x) return;
    mes(x, (sc) => ({ ...sc, lignes: [...sc.lignes, ...nouvelles.map((l) => versLigne(l, fid, dev))] }));
  };
  const majLigne = (id: string, champs: Partial<LigneAchat>) => { if (sid) mes(sid, (sc) => ({ ...sc, lignes: sc.lignes.map((l) => (l.id === id ? { ...l, ...champs } : l)) })); };
  const nommer = (l: LigneAchat, nom: string) => {
    const fiche = ficheDuNom(nom, fiches);
    majLigne(l.id, fiche
      ? { libelle: fiche.nom, produitId: fiche.id, uniteStock: fiche.unite, emballage: { unite: fiche.unite, contient: [] }, usage: usageDeLaFamille(fiche.famille), ...(l.prixColis ? {} : { prixColis: l.devise === 'XOF' ? fiche.prixAchatXof : 0 }) }
      : { libelle: nom, produitId: undefined });
  };

  /* LA PORTE « À RACHETER » : ce qui est sous le seuil chez ce fournisseur. */
  const racheter = (fournisseurId?: string) => {
    const groupes = reappro(produits, mouvements, branch.id);
    const liste = groupes.get(fournisseurId ?? fid ?? '') ?? [];
    if (!liste.length) { toast('Rien sous les seuils chez ce fournisseur.'); return; }
    ajouter(liste.map((x) => ({ nom: x.produit.nom, produitId: x.produit.id, quantite: x.aCommander, prix: x.produit.prixAchatXof, unite: x.produit.unite, usage: usageDeLaFamille(x.produit.famille) })), 'XOF');
  };
  useEffect(() => {
    if (depart === 'racheter' && !sidDeDepart) {
      if (fournisseurDeDepart) { assure(fournisseurDeDepart); setTimeout(() => racheter(fournisseurDeDepart), 0); }
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* LA PORTE « UNE PHOTO OU UN PDF » : Claude lit, l'écran propose, vous corrigez. */
  const lire = async (liste: FileList | null) => {
    if (!liste?.length) return;
    if (!fid) { refus('Choisissez d’abord chez qui.'); return; }
    setLit('Claude lit…');
    try {
      const images: { base64: string; mime: string }[] = [];
      for (const fi of [...liste]) {
        if (images.length >= 6) break;
        if (fi.type === 'application/pdf') images.push(...(await pagesDuPdf(fi, 6 - images.length)).images);
        else if (fi.type.startsWith('image/')) images.push(await photoPourClaude(fi));
      }
      if (!images.length) { setLit('Seules les photos et les PDF se lisent.'); return; }
      const connues = fiches.map((p) => ({ id: p.id, nom: p.nom, famille: p.famille, prixAchatXof: p.prixAchatXof, actif: p.actif }));
      const rep = await demandeAClaude<unknown>({
        chantier: CHANTIER_DE_L_ACHAT, usage: USAGE_DE_L_ACHAT, systeme: consigneDeLAchat({ fiches: connues }),
        messages: [{ role: 'user', content: `Voici ${images.length === 1 ? 'l’image' : `les ${images.length} images`} d’une facture, d’un devis ou d’un reçu. Rends chaque produit, rien de plus.` }],
        images, schema: SCHEMA_DE_L_ACHAT, maxTokens: 4000,
      });
      if (!rep.ok) { setLit(`${rep.message} Écrivez les articles à la main.`); return; }
      const lu = lectureDeLAchat(rep.data, { photos: images.length, fiches: connues });
      if (!lu || !lu.produits.length) { setLit('Aucun article lu. Écrivez-les à la main.'); return; }
      const neuves = lignesDepuisLaLecture(lu, connues, () => `la-${uid()}`);
      ajouter(neuves.map((l) => {
        const fiche = fiches.find((p) => p.id === l.ficheId);
        return { nom: l.nom, produitId: l.ficheId || undefined, quantite: l.quantite, prix: l.prix ?? 0, unite: fiche?.unite ?? l.unite, usage: fiche ? usageDeLaFamille(fiche.famille) : l.famille === 'revente' ? 'revente' : 'consommation' };
      }));
      setLit(`Lu par Claude : ${neuves.length} article${neuves.length > 1 ? 's' : ''}. Vérifiez les quantités et les prix.${lu.avertissements.length ? ` ${lu.avertissements.join(' ')}` : ''}`);
    } catch {
      setLit('La lecture n’a pas abouti. Écrivez les articles à la main.');
    }
  };

  const changerDevise = (d: string) => {
    setDevise(d);
    if (sid) mes(sid, (sc) => ({ ...sc, lignes: sc.lignes.map((l) => ({ ...l, devise: d })) }));
  };
  const poserFrais = (b: BoutonDeFrais, montant: number) => {
    const x = assure(); if (!x) return;
    const fr: Frais = { id: `frs-${uid()}`, nature: natureDuBouton(b, international), libelle: BOUTONS_DE_FRAIS[b], montant, devise: 'XOF', portee: { type: 'tout' }, cle: 'valeur' };
    mes(x, (sc) => ({ ...sc, frais: [...sc.frais, fr] }));
  };

  const terminer = async () => {
    if (!s || !r) return;
    if (!fid) { refus('Il manque le fournisseur.'); return; }
    if (!s.lignes.some((l) => l.colis > 0)) { refus('Il manque au moins un article.'); return; }
    if (r.alertes.some((a) => a.niveau === 'erreur')) { refus(r.alertes.find((a) => a.niveau === 'erreur')!.texte); return; }
    setEnCours(true);
    try {
      if (mode === 'emporte') {
        let fichier: PieceJointe | undefined;
        if (recu) fichier = (await deposerFichier(branch.id, recu, 'depense')) ?? undefined;
        const e = acheterEtEmporter(s.id, { caisse, date: todayISO(), fichier }, { parNom: moi?.name ?? '', role: moi?.role, maintenant: maintenant() });
        if (!e.ok) { refus(e.erreur); return; }
        toast(e.dit);
        onRetour();
      } else if (direction) {
        const c = commanderLAchat(s.id, { parNom: moi?.name ?? '', date: todayISO(), maintenant: maintenant() });
        if (!c.ok) { refus(c.erreur); return; }
        toast(`Commandé : ${c.numeros.join(', ')}. Il attend son paiement et sa réception.`);
        onBon(c.commandeIds[0]);
      } else {
        mes(s.id, (sc) => ({ ...sc, note: `Proposé par ${moi?.name ?? 'l’équipe'} le ${new Date().toLocaleDateString('fr-FR')}` }));
        toast('Proposé : la direction le voit « À commander » au tableau de bord.');
        onRetour();
      }
    } finally {
      setEnCours(false);
    }
  };

  const devisesDesLignes = [...new Set((s?.lignes ?? []).map((l) => l.devise.toUpperCase()))].filter((d) => d !== 'XOF');

  return (
    <div className="trv-ach">
      <div className="trv-ach-tete">
        <button type="button" className="trv-ach-lien" onClick={onRetour}>Le tableau de bord</button>
        {s && <span className="trv-cen-petit">{s.nom}{s.note ? ` · ${s.note}` : ''}</span>}
      </div>

      <section className="trv-ach-question">
        <h3><span>1</span>Chez qui ?</h3>
        <div className="trv-ach-rang">
          {mesFournisseurs.map((x) => (
            <button key={x.id} type="button" className="trv-ach-choix" aria-pressed={x.id === fid} onClick={() => choisirFournisseur(x.id)}>{x.nom}</button>
          ))}
          <button type="button" className="trv-ach-choix" aria-pressed={!!neuf} onClick={() => setNeuf({ nom: '', loin: false })}>Un nouveau</button>
        </div>
        {neuf && (
          <div className="trv-ach-rang">
            <input className="trv-ach-champ" autoFocus value={neuf.nom} placeholder="Son nom" aria-label="Nom du fournisseur" onChange={(e) => setNeuf({ ...neuf, nom: e.target.value })} />
            <label className="trv-ach-rang" style={{ gap: 6 }}><input type="checkbox" checked={neuf.loin} onChange={(e) => setNeuf({ ...neuf, loin: e.target.checked })} /> à l’étranger</label>
            <Button size="sm" onClick={creerLeFournisseur}>Le créer</Button>
          </div>
        )}
      </section>

      <section className="trv-ach-question">
        <h3><span>2</span>Qu’achetez-vous ?</h3>
        <div className="trv-ach-portes">
          <label className="trv-ach-porte" aria-disabled={!fid}>
            <b>Une photo ou un PDF</b><span>La facture, le devis ou le reçu : Claude remplit les lignes.</span>
            <input type="file" accept="image/*,application/pdf" multiple hidden disabled={!fid} onChange={(e) => { void lire(e.target.files); e.target.value = ''; }} />
          </label>
          <button type="button" className="trv-ach-porte" disabled={!fid} onClick={() => racheter()}><b>Ce qui est à racheter</b><span>Les produits de ce fournisseur passés sous leur seuil.</span></button>
          <button type="button" className="trv-ach-porte" disabled={!fid} onClick={() => ajouter([{ nom: '', quantite: 1, prix: 0, unite: 'pièce', usage: 'consommation' }])}><b>Je l’écris</b><span>Un article à la fois.</span></button>
          <button type="button" className="trv-ach-porte" disabled={!fid} onClick={() => setGrille(true)}><b>Des mèches à cases</b><span>Une grille épaisseur × longueur, une fiche par case.</span></button>
        </div>
        {!fid && <p className="trv-cen-petit">Choisissez d’abord chez qui.</p>}
        {lit_ && <p className="trv-ach-lu">{lit_}</p>}

        {s && s.lignes.length > 0 && (
          <div className="trv-cen-defile">
            <table className="trv-cen-table trv-ach-lignes">
              <thead><tr><th>Article</th><th>Quantité</th><th>Prix d’une unité</th><th style={{ textAlign: 'right' }}>Total</th><th /></tr></thead>
              <tbody>
                {s.lignes.map((l, i) => {
                  const fiche = l.produitId ? fiches.find((p) => p.id === l.produitId) : undefined;
                  const calc = r?.lignes[i];
                  return (
                    <tr key={l.id}>
                      <td>
                        <ChampTexte valeur={l.libelle} liste="trv-ach-fiches" placeholder="Nom de l’article" onValide={(v) => nommer(l, v)} />
                        {!fiche && l.libelle && (
                          <div className="trv-ach-neuf">
                            {l.ficheNeuve ? 'Case de mèches : sa fiche naît à la commande.' : 'Article nouveau : sa fiche naît à la commande.'}
                            {!l.ficheNeuve && (
                              <select value={l.usage} aria-label="Pour quoi" onChange={(e) => majLigne(l.id, { usage: e.target.value as Usage })}>
                                {USAGES_SIMPLES.map((u) => <option key={u.usage} value={u.usage}>{u.nom}</option>)}
                              </select>
                            )}
                          </div>
                        )}
                      </td>
                      <td><ChampNombre valeur={l.colis} onValide={(v) => majLigne(l.id, { colis: Math.max(0, Math.round(v)) })} /> <span className="trv-cen-petit">{l.uniteStock}</span></td>
                      <td><ChampNombre valeur={l.prixColis} onValide={(v) => majLigne(l.id, { prixColis: Math.max(0, v) })} large /> <span className="trv-cen-petit">{deviseDite(l.devise)}</span></td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{calc?.marchandiseXof != null ? f(calc.marchandiseXof) : '—'}</td>
                      <td><button type="button" className="trv-ach-lien" onClick={() => mes(s.id, (sc) => ({ ...sc, lignes: sc.lignes.filter((x) => x.id !== l.id) }))}>Retirer</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <datalist id="trv-ach-fiches">{fiches.map((p) => <option key={p.id} value={p.nom} />)}</datalist>
          </div>
        )}
        {s && s.lignes.length > 0 && (
          <div className="trv-ach-rang">
            <button type="button" className="trv-ach-lien" onClick={() => ajouter([{ nom: '', quantite: 1, prix: 0, unite: 'pièce', usage: 'consommation' }])}>Un article de plus</button>
            {(international || devise !== 'XOF') && (
              <span className="trv-ach-rang" style={{ gap: 6 }}>
                <span className="trv-cen-petit">Prix en</span>
                <Select value={devise} onChange={(e) => changerDevise(e.target.value)}>{DEVISES.map((d) => <option key={d} value={d}>{deviseDite(d)}</option>)}</Select>
              </span>
            )}
            {devisesDesLignes.map((d) => (
              <span key={d} className="trv-ach-rang" style={{ gap: 6 }}>
                <span className="trv-cen-petit">1 {d} =</span>
                <ChampNombre valeur={s.taux[d]} onValide={(v) => mes(s.id, (sc) => ({ ...sc, taux: { ...sc.taux, [d]: v } }))} /> <span className="trv-cen-petit">F</span>
              </span>
            ))}
          </div>
        )}
      </section>

      {s && s.lignes.length > 0 && r && (
        <>
          <section className="trv-ach-encart">
            <div className="trv-ach-rang" style={{ justifyContent: 'space-between' }}><b>Les frais jusqu’au salon</b><span>{f(r.fraisXof)}</span></div>
            {s.frais.map((x) => (
              <div key={x.id} className="trv-ach-rang trv-ach-filet" style={{ justifyContent: 'space-between' }}>
                <span>{x.libelle}</span>
                <span>{x.montant != null ? `${x.montant.toLocaleString('fr-FR')} ${deviseDite(x.devise ?? 'XOF')}` : `${x.pourcent} %`} <button type="button" className="trv-ach-lien" onClick={() => mes(s.id, (sc) => ({ ...sc, frais: sc.frais.filter((y) => y.id !== x.id) }))}>Retirer</button></span>
              </div>
            ))}
            <div className="trv-ach-rang">{(Object.keys(BOUTONS_DE_FRAIS) as BoutonDeFrais[]).map((b) => <Button key={b} size="sm" variant="ghost" onClick={() => setFrais(b)}>{BOUTONS_DE_FRAIS[b]}</Button>)}</div>
            <p className="trv-cen-petit">Le Trône les répartit tout seul sur les articles, selon leur valeur.</p>
          </section>

          <div className="trv-ach-total"><span>Total</span><b>{f(r.totalXof)}</b></div>

          <section className="trv-ach-question">
            <h3><span>3</span>Où en êtes-vous ?</h3>
            <div className="trv-ach-portes trv-ach-portes--2">
              <button type="button" className="trv-ach-porte" aria-pressed={mode === 'emporte'} onClick={() => setMode('emporte')}><b>Payé et emporté</b><span>Au marché, en boutique : c’est fini en un geste.</span></button>
              <button type="button" className="trv-ach-porte" aria-pressed={mode === 'commande'} onClick={() => setMode('commande')}><b>C’est une commande</b><span>On paiera et on recevra ensuite.</span></button>
            </div>
            {mode === 'emporte' && (
              <div className="trv-ach-encart">
                <div className="trv-ach-rang">
                  <span>Payé depuis</span>
                  <Select value={caisse} onChange={(e) => setCaisse(e.target.value)}>{mesCaisses.map((c) => <option key={c.id} value={nomDeLaCaisse(c)}>{c.name}</option>)}</Select>
                  <label className="trv-ach-lien">{recu ? recu.name : 'La photo du reçu'}<input type="file" accept="image/*,application/pdf" hidden onChange={(e) => setRecu(e.target.files?.[0] ?? null)} /></label>
                </div>
                <p className="trv-cen-petit">Le stock monte, la dépense s’écrit, le coût de chaque article se met à jour.</p>
                <div><Button variant="copper" disabled={enCours} onClick={terminer}>Enregistrer l’achat</Button></div>
              </div>
            )}
            {mode === 'commande' && (
              <div className="trv-ach-encart">
                <p>{direction ? 'Le bon naît et part chez le fournisseur. Les paiements et la réception se suivent ensuite au tableau de bord.' : 'La direction commande ; vous proposez, et elle n’a qu’à dire oui.'}</p>
                <div><Button variant="copper" disabled={enCours} onClick={terminer}>{direction ? 'Commander' : 'Proposer à la direction'}</Button></div>
              </div>
            )}
          </section>
        </>
      )}

      {grille && fid && (
        <GrilleDeMeches categories={categories} fiches={fiches} mouvements={mouvements} devise={devise} onClose={() => setGrille(false)}
          onAjoute={(g) => {
            const nouvelles = lignesDeLaGrille(g, fiches, () => `lgn-${uid()}`);
            if (!nouvelles.length) { refus('Aucune case remplie.'); return; }
            ajouter(nouvelles);
            setGrille(false);
            toast(`${nouvelles.length} case${nouvelles.length > 1 ? 's' : ''} ajoutée${nouvelles.length > 1 ? 's' : ''}.`);
          }} />
      )}
      {frais && (
        <MontantModal titre={BOUTONS_DE_FRAIS[frais]} dit="Le montant prévu, en francs. Le réel se paiera ensuite, depuis la commande." onClose={() => setFrais(null)}
          onValide={(v) => { poserFrais(frais, v); setFrais(null); }} />
      )}
    </div>
  );
}

/* ═══════════ LA GRILLE DES MÈCHES ═══════════ */

function GrilleDeMeches({ categories, fiches, mouvements, devise, onClose, onAjoute }: {
  categories: { id: string; nom: string }[]; fiches: ProduitStock[]; mouvements: ReturnType<typeof useMouvementsStock>[0];
  devise: string; onClose: () => void; onAjoute: (g: Grille) => void;
}) {
  const catMeches = categories.find((c) => nomComparable(c.nom).includes('meches'))?.id;
  const [g, setG] = useState<Grille>({
    modele: '', couleur: '', vendues: true, unite: 'paquet',
    epaisseurs: ['Fine', 'Moyenne', 'Épaisse'],
    longueurs: [{ nom: '30 cm', achat: 0, vente: 0 }, { nom: '40 cm', achat: 0, vente: 0 }, { nom: '50 cm', achat: 0, vente: 0 }],
    quantites: [[0, 0, 0], [0, 0, 0], [0, 0, 0]],
    categorieId: catMeches, categorieGamme: 'meches',
  });
  const stocks = useMemo(() => stocksParProduit(mouvements), [mouvements]);
  const stockDeLaCase = (i: number, j: number) => {
    const nom = [g.modele.trim(), (g.couleur ?? '').trim(), g.longueurs[i].nom.trim(), g.epaisseurs[j].trim().toLowerCase()].filter(Boolean).join(' · ');
    const fi = ficheDuNom(nom, fiches);
    return fi ? stocks.get(fi.id) ?? 0 : null;
  };
  const q = (i: number, j: number, v: number) => setG({ ...g, quantites: g.quantites.map((r, a) => (a === i ? r.map((x, b) => (b === j ? Math.max(0, Math.round(v)) : x)) : r)) });
  const ajouterEpaisseur = () => setG({ ...g, epaisseurs: [...g.epaisseurs, ''], quantites: g.quantites.map((r) => [...r, 0]) });
  const ajouterLongueur = () => setG({ ...g, longueurs: [...g.longueurs, { nom: '', achat: 0, vente: 0 }], quantites: [...g.quantites, g.epaisseurs.map(() => 0)] });

  return (
    <Modal title="Des mèches à cases." onClose={onClose} width={860}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="trv-ach-rang">
          <input className="trv-ach-champ" autoFocus value={g.modele} placeholder="Le modèle (Extensions de locks, cheveux naturels)" aria-label="Modèle" style={{ flex: '1 1 280px' }} onChange={(e) => setG({ ...g, modele: e.target.value })} />
          <input className="trv-ach-champ" value={g.couleur} placeholder="Couleur (1B)" aria-label="Couleur" style={{ width: 120 }} onChange={(e) => setG({ ...g, couleur: e.target.value })} />
          <input className="trv-ach-champ" value={g.unite} aria-label="Se compte en" style={{ width: 90 }} onChange={(e) => setG({ ...g, unite: e.target.value })} />
        </div>
        <div className="trv-ach-rang">
          <span className="trv-cen-petit">Ces mèches sont</span>
          <button type="button" className="trv-ach-choix" aria-pressed={g.vendues} onClick={() => setG({ ...g, vendues: true })}>vendues aux clientes</button>
          <button type="button" className="trv-ach-choix" aria-pressed={!g.vendues} onClick={() => setG({ ...g, vendues: false })}>posées en prestation</button>
        </div>
        <div className="trv-cen-defile">
          <table className="trv-cen-table">
            <thead>
              <tr>
                <th>Longueur</th>
                {g.epaisseurs.map((e, j) => <th key={j}><input className="trv-ach-champ trv-ach-champ--petit" value={e} aria-label="Épaisseur" onChange={(ev) => setG({ ...g, epaisseurs: g.epaisseurs.map((x, b) => (b === j ? ev.target.value : x)) })} /></th>)}
                <th>Prix d’achat ({deviseDite(devise)})</th>
                {g.vendues && <th>Vendu à (F)</th>}
              </tr>
            </thead>
            <tbody>
              {g.longueurs.map((l, i) => (
                <tr key={i}>
                  <td><input className="trv-ach-champ trv-ach-champ--petit" value={l.nom} aria-label="Longueur" onChange={(ev) => setG({ ...g, longueurs: g.longueurs.map((x, a) => (a === i ? { ...x, nom: ev.target.value } : x)) })} /></td>
                  {g.epaisseurs.map((e, j) => {
                    const st = stockDeLaCase(i, j);
                    return (
                      <td key={j}>
                        <input className="trv-ach-champ trv-ach-champ--petit" inputMode="numeric" value={g.quantites[i][j] || ''} placeholder="0" aria-label={`Quantité ${l.nom} ${e}`} onChange={(ev) => q(i, j, lit(ev.target.value) || 0)} />
                        <div className="trv-cen-petit">{st == null ? 'nouvelle' : `${st} en stock`}</div>
                      </td>
                    );
                  })}
                  <td><input className="trv-ach-champ trv-ach-champ--petit" inputMode="decimal" value={l.achat || ''} placeholder="0" aria-label={`Prix d’achat ${l.nom}`} onChange={(ev) => setG({ ...g, longueurs: g.longueurs.map((x, a) => (a === i ? { ...x, achat: lit(ev.target.value) || 0 } : x)) })} /></td>
                  {g.vendues && <td><input className="trv-ach-champ trv-ach-champ--petit" inputMode="numeric" value={l.vente || ''} placeholder="0" aria-label={`Prix de vente ${l.nom}`} onChange={(ev) => setG({ ...g, longueurs: g.longueurs.map((x, a) => (a === i ? { ...x, vente: lit(ev.target.value) || 0 } : x)) })} /></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="trv-ach-rang">
          <button type="button" className="trv-ach-lien" onClick={ajouterLongueur}>Une longueur de plus</button>
          <button type="button" className="trv-ach-lien" onClick={ajouterEpaisseur}>Une épaisseur de plus</button>
        </div>
        <p className="trv-cen-petit">{g.vendues
          ? 'Chaque case devient une fiche de vente, réunie sous son modèle ; le prix de vente de chaque longueur va à la Gamme (au comptoir : la Boutique le montre quand vous lui donnez sa fiche boutique).'
          : 'Posées en prestation : pas de prix de vente ; leur coût entre dans celui des prestations qui les utilisent.'}</p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="copper" onClick={() => { if (!g.modele.trim()) { refus('Il manque le nom du modèle.'); return; } onAjoute(g); }}>Mettre au panier</Button>
        </div>
      </div>
    </Modal>
  );
}

/* ═══════════ UNE COMMANDE : COMMANDÉ, PAYÉ, REÇU ═══════════ */

export function UnBon({ cid, onRetour, onPlus }: { cid: string; onRetour: () => void; onPlus: (q: PlusQuoi) => void }) {
  const { branch, currency } = useBranch();
  const moi = useStaff();
  const [commandes] = useCommandesAchat();
  const [lignes] = useLignesAchat();
  const [scenarios] = useScenariosAchat();
  const [fournisseurs] = useFournisseurs();
  const [produits] = useProduitsStock();
  const [caisses] = useCashboxes();
  const [panneau, setPanneau] = useState<'' | 'payer' | 'recevoir' | BoutonDeFrais>('');
  const c = commandes.find((x) => x.id === cid);
  const achat = useMemo(() => lesAchats(branch.id).find((a) => a.commandeId === cid), [branch.id, commandes, lignes, scenarios, cid]); // eslint-disable-line react-hooks/exhaustive-deps
  const f = (x: number) => fmtMoney(x, currency);
  useEffect(() => {
    if (!achat) return;
    setPanneau(achat.etape === 'a_payer' ? 'payer' : achat.etape === 'a_recevoir' ? 'recevoir' : '');
  }, [cid]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!c || !achat) return <div className="trv-ach"><button type="button" className="trv-ach-lien" onClick={onRetour}>Le tableau de bord</button><p>Ce bon est introuvable.</p></div>;
  const s = scenarios.find((x) => x.id === c.scenarioId);
  const four = fournisseurs.find((x) => x.id === c.fournisseurId);
  const siennes = lignes.filter((l) => l.commandeId === c.id);
  const m = marchandiseDuBon(c.id);
  const payeFini = achat.etape !== 'a_payer';
  const recu = c.statut === 'recue';
  const pct = achat.totalXof ? Math.min(100, Math.round((achat.payeXof / achat.totalXof) * 100)) : 0;
  const ficheDe = (id: string) => produits.find((p) => p.id === id);
  const mesCaisses = caisses.filter((x) => x.branchId === branch.id && !x.archiveeLe);
  const dateDite = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

  /* Le montant proposé : l'échéance suivante (acompte puis solde), sinon le reste. */
  let cumul = 0; let proposee: { quoi: string; xof: number } | null = null;
  for (const e of echeancesDuBon(m, four?.acomptePct)) { cumul += e.xof; const paye = (c.paiements ?? []).filter((p) => !p.nature).reduce((t, p) => t + p.xof, 0); if (!proposee && paye < cumul - 1) proposee = { quoi: e.quoi, xof: Math.min(e.xof, cumul - paye) }; }

  const payer = (quoi: string, xof: number, caisse: string, date: string, fx?: { code: string; rate: number; amount: number }, nature?: ReturnType<typeof natureDuBouton>, fichier?: PieceJointe) => {
    const res = payerLeBon(c.id, {
      quoi, xof, date, caisse, categorie: nature ? CATEGORIE_DU_FRAIS[nature] : categorieDuBon(s, c), ...(fx ? { fx } : {}), ...(nature ? { nature } : {}), ...(fichier ? { fichier } : {}),
    }, { parNom: moi?.name ?? '', role: moi?.role });
    if (!res.ok) { refus(res.erreur); return false; }
    toast(res.dit ?? `Payé : ${f(xof)} depuis ${caisse}. La dépense est écrite.`);
    setPanneau('');
    return true;
  };

  return (
    <div className="trv-ach">
      <div className="trv-ach-tete">
        <button type="button" className="trv-ach-lien" onClick={onRetour}>Le tableau de bord</button>
      </div>
      <div className="trv-ach-tete">
        <div>
          <div className="trv-ach-ligne__qui" style={{ fontSize: 20 }}>{four?.nom ?? 'Fournisseur'}{four?.pays ? <span className="trv-cen-petit"> · {four.pays}</span> : null}</div>
          <div className="trv-ach-ligne__quoi">{c.numero} · commandé le {dateDite(c.dateCommande)}</div>
        </div>
        <div className="trv-ach-grand">{f(achat.totalXof)}</div>
      </div>

      <div className="trv-ach-etapes">
        <div className={`trv-ach-etape${c.statut !== 'brouillon' ? ' is-fait' : ' is-maintenant'}`}>
          <span className="trv-ach-etape__nom">1 · Commandé</span>
          <span className="trv-ach-etape__dit">{c.statut === 'brouillon' ? 'Pas encore' : 'Fait'}</span>
          <span className="trv-cen-petit">{c.statut === 'brouillon' ? 'à envoyer depuis l’ancien écran des bons' : `le ${dateDite(c.dateCommande)}`}</span>
          {c.statut === 'brouillon' && <Button size="sm" variant="ghost" onClick={() => onPlus('bons')}>L’ouvrir</Button>}
        </div>
        <div className={`trv-ach-etape${payeFini ? ' is-fait' : ' is-maintenant'}`}>
          <span className="trv-ach-etape__nom">2 · Payé</span>
          <span className="trv-ach-etape__dit">{!achat.suiviDesPaiements ? (c.depenseId ? 'Fait' : 'Non suivi') : payeFini ? 'Fait' : `Reste ${f(achat.resteXof)}`}</span>
          {achat.suiviDesPaiements && <div className="trv-ach-jauge"><i style={{ width: `${pct}%` }} /></div>}
          {achat.suiviDesPaiements && <span className="trv-cen-petit">{f(achat.payeXof)} payés sur {f(achat.totalXof)}</span>}
          {achat.suiviDesPaiements && !payeFini && <Button size="sm" variant="copper" onClick={() => setPanneau('payer')}>Payer</Button>}
        </div>
        <div className={`trv-ach-etape${recu ? ' is-fait' : payeFini && c.statut !== 'brouillon' ? ' is-maintenant' : ''}`}>
          <span className="trv-ach-etape__nom">3 · Reçu</span>
          <span className="trv-ach-etape__dit">{recu ? 'Fait' : c.statut === 'partielle' ? 'En partie' : 'Pas encore'}</span>
          <span className="trv-cen-petit">{recu ? 'tout est entré au stock' : 'cochez ce qui arrive'}</span>
          {(c.statut === 'envoyee' || c.statut === 'partielle') && <Button size="sm" variant={payeFini ? 'copper' : 'ghost'} onClick={() => setPanneau('recevoir')}>Recevoir</Button>}
        </div>
      </div>

      {panneau === 'payer' && (
        <PanneauPayer caisses={mesCaisses} currency={currency} taux={s?.taux ?? {}} proposee={proposee ?? { quoi: 'Paiement', xof: achat.resteXof }} onClose={() => setPanneau('')}
          onPayer={(quoi, xof, caisse, date, fx, fichier) => payer(quoi, xof, caisse, date, fx, undefined, fichier)} />
      )}
      {panneau === 'recevoir' && <PanneauRecevoir lignes={siennes} ficheDe={ficheDe} onClose={() => setPanneau('')} />}

      {achat.suiviDesPaiements && (
        <section className="trv-ach-encart">
          <b>Les frais jusqu’au salon</b>
          {(c.paiements ?? []).filter((p) => p.nature).map((p) => (
            <div key={p.id} className="trv-ach-rang trv-ach-filet" style={{ justifyContent: 'space-between' }}><span>{p.quoi} · payé le {dateDite(p.date)}</span><span>{f(p.xof)}</span></div>
          ))}
          {s && s.frais.length > 0 && <p className="trv-cen-petit">Prévus à la commande : {s.frais.map((x) => `${x.libelle} ${x.montant != null ? `${x.montant.toLocaleString('fr-FR')} ${deviseDite(x.devise ?? 'XOF')}` : ''}`).join(', ')}.</p>}
          <div className="trv-ach-rang"><span className="trv-cen-petit">Un frais payé :</span>{(Object.keys(BOUTONS_DE_FRAIS) as BoutonDeFrais[]).map((b) => <Button key={b} size="sm" variant="ghost" onClick={() => setPanneau(b)}>{BOUTONS_DE_FRAIS[b]}</Button>)}</div>
          {panneau && panneau !== 'payer' && panneau !== 'recevoir' && (
            <PanneauPayer caisses={mesCaisses} currency={currency} taux={s?.taux ?? {}} proposee={{ quoi: BOUTONS_DE_FRAIS[panneau], xof: 0 }} titre={BOUTONS_DE_FRAIS[panneau]} onClose={() => setPanneau('')}
              onPayer={(quoi, xof, caisse, date, fx, fichier) => payer(quoi, xof, caisse, date, fx, natureDuBouton(panneau, four?.origine === 'internationale'), fichier)} />
          )}
          <p className="trv-cen-petit">Chaque frais payé se répartit sur les articles, selon leur valeur ; leur coût de revient suit.</p>
        </section>
      )}

      <section>
        <div className="trv-ach-etiquette">Ce que coûte chaque article, arrivé au salon</div>
        <div className="trv-cen-defile">
          <table className="trv-cen-table">
            <thead><tr><th>Article</th><th style={{ textAlign: 'right' }}>Commandé</th><th style={{ textAlign: 'right' }}>Reçu</th><th style={{ textAlign: 'right' }}>Prix</th><th style={{ textAlign: 'right' }}>Revient à</th></tr></thead>
            <tbody>
              {siennes.map((l) => {
                const fi = ficheDe(l.produitId);
                return (
                  <tr key={l.id}>
                    <td>{fi?.nom ?? '?'}</td>
                    <td style={{ textAlign: 'right' }}>{l.quantiteCommandee} {fi?.unite ?? ''}</td>
                    <td style={{ textAlign: 'right' }}>{l.quantiteRecue}{l.defectueux ? <span className="trv-cen-petit"> · {l.defectueux} abîmé{l.defectueux > 1 ? 's' : ''}</span> : null}</td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{f(l.prixAchatUnitaireXof)}</td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}><b>{f(l.coutRevientUnitaireXof ?? l.prixAchatUnitaireXof)}</b></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {s?.note && <p className="trv-cen-petit" style={{ marginTop: 8 }}>{s.note}</p>}
      </section>
    </div>
  );
}

function PanneauPayer({ caisses, currency, taux, proposee, titre, onClose, onPayer }: {
  caisses: Cashbox[]; currency: string; taux: Record<string, number>; proposee: { quoi: string; xof: number }; titre?: string; onClose: () => void;
  onPayer: (quoi: string, xof: number, caisse: string, date: string, fx: { code: string; rate: number; amount: number } | undefined, fichier: PieceJointe | undefined) => boolean;
}) {
  const { branch } = useBranch();
  const [caisse, setCaisse] = useState<string>(() => caisseParDefaut(caisses, branch.id, currency)?.name ?? caisses[0]?.name ?? '');
  const box = caisses.find((x) => x.name === caisse);
  const enDevise = box ? cashboxCurrency(box) !== currency : false;
  const code = box ? cashboxCurrency(box) : currency;
  const rate = enDevise ? taux[code] : undefined;
  const [montant, setMontant] = useState<string>(() => (proposee.xof ? String(proposee.xof) : ''));
  const [date, setDate] = useState(todayISO());
  const [recu, setRecu] = useState<File | null>(null);
  const [enCours, setEnCours] = useState(false);
  useEffect(() => { if (enDevise && rate && proposee.xof) setMontant(String(Math.round((proposee.xof / rate) * 100) / 100)); else if (!enDevise && proposee.xof) setMontant(String(proposee.xof)); }, [caisse]); // eslint-disable-line react-hooks/exhaustive-deps
  const valide = async () => {
    const v = lit(montant);
    if (!(v > 0)) { refus('Il faut un montant.'); return; }
    if (enDevise && !(rate && rate > 0)) { refus(`Il manque le taux du ${code} pour cet achat.`); return; }
    setEnCours(true);
    try {
      const fichier = recu ? (await deposerFichier(branch.id, recu, 'depense')) ?? undefined : undefined;
      const xof = enDevise ? Math.round(v * (rate as number)) : Math.round(v);
      onPayer(proposee.quoi, xof, caisse, date, enDevise ? { code, rate: rate as number, amount: v } : undefined, fichier);
    } finally { setEnCours(false); }
  };
  return (
    <section className="trv-ach-encart">
      <b>{titre ?? `Payer : ${proposee.quoi.toLowerCase()}`}</b>
      <div className="trv-ach-rang">
        <input className="trv-ach-champ" inputMode="decimal" value={montant} aria-label="Montant" style={{ width: 130 }} onChange={(e) => setMontant(e.target.value)} />
        <span>{deviseDite(code)}</span>
        <span>depuis</span>
        <Select value={caisse} onChange={(e) => setCaisse(e.target.value)}>{caisses.map((x) => <option key={x.id} value={x.name}>{x.name}</option>)}</Select>
        <input className="trv-ach-champ" type="date" value={date} aria-label="Date" onChange={(e) => setDate(e.target.value)} />
        <label className="trv-ach-lien">{recu ? recu.name : 'La photo du reçu'}<input type="file" accept="image/*,application/pdf" hidden onChange={(e) => setRecu(e.target.files?.[0] ?? null)} /></label>
      </div>
      {enDevise && rate ? <p className="trv-cen-petit">Au taux de l’achat : 1 {code} = {rate} F.</p> : null}
      <div className="trv-ach-rang"><Button variant="copper" disabled={enCours} onClick={valide}>Payer</Button><Button variant="ghost" onClick={onClose}>Annuler</Button></div>
    </section>
  );
}

function PanneauRecevoir({ lignes, ficheDe, onClose }: { lignes: ReturnType<typeof useLignesAchat>[0]; ficheDe: (id: string) => ProduitStock | undefined; onClose: () => void }) {
  const ouvertes = lignes.filter((l) => l.quantiteRecue < l.quantiteCommandee);
  const [coche, setCoche] = useState<Record<string, boolean>>(() => Object.fromEntries(ouvertes.map((l) => [l.id, true])));
  const [abime, setAbime] = useState<Record<string, number>>({});
  const [date, setDate] = useState(todayISO());
  const valide = () => {
    let n = 0;
    for (const l of ouvertes) {
      if (!coche[l.id]) continue;
      const reste = l.quantiteCommandee - l.quantiteRecue;
      const ko = Math.min(reste, Math.max(0, abime[l.id] ?? 0));
      const r = recevoirAvecControle(l, reste - ko, ko, date);
      if (!r.ok) { refus(r.erreur); return; }
      n++;
    }
    if (!n) { refus('Rien de coché.'); return; }
    toast('Reçu : c’est entré au stock, au coût de chaque article.');
    onClose();
  };
  return (
    <section className="trv-ach-encart">
      <b>Recevoir</b>
      <p className="trv-cen-petit">Tout est coché : décochez ce qui manque, notez ce qui est abîmé.</p>
      {ouvertes.map((l) => {
        const fi = ficheDe(l.produitId);
        return (
          <div key={l.id} className="trv-ach-rang trv-ach-filet">
            <label className="trv-ach-rang" style={{ flex: '1 1 260px', gap: 8 }}>
              <input type="checkbox" checked={!!coche[l.id]} onChange={(e) => setCoche({ ...coche, [l.id]: e.target.checked })} />
              <span>{fi?.nom ?? '?'} · {l.quantiteCommandee - l.quantiteRecue} {fi?.unite ?? ''}</span>
            </label>
            <span className="trv-ach-rang" style={{ gap: 6 }}><span className="trv-cen-petit">abîmé</span>
              <input className="trv-ach-champ trv-ach-champ--petit" inputMode="numeric" value={abime[l.id] || ''} placeholder="0" aria-label="Abîmés" onChange={(e) => setAbime({ ...abime, [l.id]: lit(e.target.value) || 0 })} /></span>
          </div>
        );
      })}
      <div className="trv-ach-rang">
        <input className="trv-ach-champ" type="date" value={date} aria-label="Date de réception" onChange={(e) => setDate(e.target.value)} />
        <Button variant="copper" onClick={valide}>C’est arrivé</Button><Button variant="ghost" onClick={onClose}>Annuler</Button>
      </div>
    </section>
  );
}

/* ═══════════ LES CASES ═══════════ */

/** Une case de texte qui s'écrit à la sortie (Entrée ou perte du focus). */
function ChampTexte({ valeur, onValide, liste, placeholder }: { valeur: string; onValide: (v: string) => void; liste?: string; placeholder?: string }) {
  const [v, setV] = useState(valeur);
  useEffect(() => setV(valeur), [valeur]);
  const sortir = () => { if (v.trim() !== valeur) onValide(v.trim()); };
  return <input className="trv-ach-champ" style={{ width: '100%', minWidth: 200 }} value={v} list={liste} placeholder={placeholder} aria-label={placeholder ?? 'Texte'}
    onChange={(e) => setV(e.target.value)} onBlur={sortir} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setV(valeur); }} />;
}

/** Une case de nombre qui s'écrit à la sortie. */
function ChampNombre({ valeur, onValide, large }: { valeur: number | undefined; onValide: (v: number) => void; large?: boolean }) {
  const [v, setV] = useState(valeur == null ? '' : String(valeur));
  useEffect(() => setV(valeur == null ? '' : String(valeur)), [valeur]);
  const sortir = () => { const n = lit(v); if (Number.isFinite(n) && n !== valeur) onValide(n); else if (!Number.isFinite(n)) setV(valeur == null ? '' : String(valeur)); };
  return <input className="trv-ach-champ trv-ach-champ--petit" style={{ width: large ? 110 : 76 }} inputMode="decimal" value={v} aria-label="Nombre"
    onChange={(e) => setV(e.target.value)} onBlur={sortir} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />;
}

function MontantModal({ titre, dit, onClose, onValide }: { titre: string; dit: string; onClose: () => void; onValide: (v: number) => void }) {
  const [v, setV] = useState('');
  return (
    <Modal title={`${titre}.`} onClose={onClose} width={420}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <p className="trv-cen-petit">{dit}</p>
        <div className="trv-ach-rang"><input className="trv-ach-champ" autoFocus inputMode="decimal" value={v} aria-label="Montant" onChange={(e) => setV(e.target.value)} /> <span>F</span></div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="copper" onClick={() => { const n = lit(v); if (!(n > 0)) { refus('Il faut un montant.'); return; } onValide(n); }}>Ajouter</Button>
        </div>
      </div>
    </Modal>
  );
}
