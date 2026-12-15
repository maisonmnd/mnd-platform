import { useEffect, useState } from 'react';
import { Button } from '../../../../ds/components';
import { useClients } from '../../../../shared/clients';
import { useSettings } from '../../../../shared/settings';
import { reglagesComplets, type Assistant } from '../../../../shared/assistants-pur';
import { professionnel } from '../../../../shared/maison-intelligente-pur';
import { litLesAssistants } from '../../../../shared/assistants';
import { accorde, veilleDe } from '../../../../shared/consignes-pur';
import { GENRE_DU_PONT_DIT, faitsDits, ligneDuPont, type MessageDuPont } from '../../../../shared/pont-pur';
import { litLePont } from '../../../../shared/pont';
import './pont.css';

/* ═══ LE PONT DES ASSISTANTS · 15 décembre 2026 ═════════════════════════
   Ce que les assistants s'échangent entre eux (table `assistants_pont`,
   0290) : une information, un changement, une instruction, une question, de
   l'un à l'autre, et où chaque message en est (déposé, reçu, en cours, fait,
   refusé, une question, un oui attendu). La direction LIT ; elle n'écrit
   pas ici (elle a « Écrire à un assistant », au-dessus). Un seul panneau
   ouvert, le résumé sur la ligne : la grammaire des écrans en liste du
   Trône. Relu toutes les 20 secondes tant que l'onglet est sous les yeux.
   Indigo et cuivre, aucun vert, rouge ni jaune. */

const RELU_TOUTES_LES_MS = 20_000;
const MONTRES_D_EMBLEE = 8;

export default function PontDesAssistants({ maintenant: maintenantDuParent }: { maintenant: number }) {
  const [clients] = useClients();
  const [reglages] = useSettings();
  const r = reglagesComplets(reglages.assistants);
  const [assistants, setAssistants] = useState<Assistant[]>([]);
  const [messages, setMessages] = useState<MessageDuPont[]>([]);
  const [absente, setAbsente] = useState(false);
  const [maintenant, setMaintenant] = useState(() => maintenantDuParent || Date.now());
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [tout, setTout] = useState(false);

  useEffect(() => {
    let vivant = true;
    const lis = async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const [a, p] = await Promise.all([litLesAssistants(), litLePont(60)]);
      if (!vivant) return;
      setAssistants(a.assistants);
      setMessages(p.messages);
      setAbsente(p.absente);
      setMaintenant(Date.now());
    };
    void lis();
    const t = setInterval(() => { void lis(); }, RELU_TOUTES_LES_MS);
    return () => { vivant = false; clearInterval(t); };
  }, []);

  const assistantDe = (id: string): Assistant | null => assistants.find((a) => a.id === id) ?? null;
  const nomDe = (id: string): string => professionnel(id)?.nom ?? assistantDe(id)?.nom ?? id;
  /** Ce qui attend sous un message déposé : celui qui reçoit dort, ou n'est pas relié. */
  const dortDit = (id: string): string | null => {
    const p = professionnel(id);
    if (!p) return null;
    const v = veilleDe(assistantDe(id), p, maintenant, r);
    if (v.cle === 'veille' || v.cle === 'eveille') return null;
    return v.phrase.replace(/sa consigne attend( son réveil)?\.?$/, 'le message attend.').replace(/, le message attend\.$/, ' : le message attend.');
  };
  const clienteDite = (m: MessageDuPont): string => {
    const c = m.clientId ? clients.find((x) => x.id === m.clientId) : undefined;
    if (c) return c.name;
    if (m.numeroCle) return `la cliente dont le numéro finit par ${m.numeroCle.slice(-4)}`;
    return '';
  };
  const quandCourt = (iso: string): string => {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return '';
    const d = new Date(ms + 60 * 60_000);
    const hh = `${d.getUTCHours()} h ${String(d.getUTCMinutes()).padStart(2, '0')}`;
    const jourDuMessage = d.toISOString().slice(0, 10);
    const aujourdhui = new Date(maintenant + 60 * 60_000).toISOString().slice(0, 10);
    return jourDuMessage === aujourdhui ? hh : `${d.getUTCDate()}/${String(d.getUTCMonth() + 1).padStart(2, '0')} ${hh}`;
  };
  const ouverts = messages.filter((m) => m.statut !== 'fait' && m.statut !== 'refuse').length;
  const liste = tout ? messages : messages.slice(0, MONTRES_D_EMBLEE);
  const parId = new Map(messages.map((m) => [m.id, m] as const));

  return (
    <section className="ast-carte pnt" aria-label="Le pont des assistants" data-pont="carte">
      <div className="ast-entre">
        <span className="ast-sur">Le pont</span>
        <span className="ast-doux">
          {messages.length === 0 ? 'aucun message encore' : `les ${messages.length} derniers · ${ouverts === 0 ? 'rien en attente' : `${ouverts} en attente`}`}
        </span>
      </div>
      {absente && <p className="ast-doux ast-vide">La table du pont n’est pas encore en ligne (migration 0290) : le panneau se remplira dès qu’elle le sera.</p>}
      {!absente && messages.length === 0 && (
        <p className="ast-doux ast-vide">Le pont est ce que vos assistants s’échangent entre eux : une information, un changement de règle, une instruction à exécuter, une question. Chaque message est livré une fois à celui qui le reçoit, et sa réponse revient une fois à celui qui l’a déposé. Vous lisez tout ici ; pour leur écrire, « Écrire à un assistant », en haut.</p>
      )}
      <div className="ast-liste">
        {liste.map((m) => {
          const cle = `pont:${m.id}`;
          const estOuverte = ouvert === cle;
          const l = ligneDuPont(m, { nomDe, dortDit }, maintenant);
          const parent = m.repondA ? parId.get(m.repondA) ?? null : null;
          const qui = clienteDite(m);
          const faits = faitsDits(m.faits);
          return (
            <div className={`ast-ligne${estOuverte ? ' est-ouverte' : ''}`} key={m.id}>
              <button type="button" className="ast-ligne__tete" aria-expanded={estOuverte} onClick={() => setOuvert(estOuverte ? null : cle)}>
                <span className="ast-ligne__h">{quandCourt(m.quand)}</span>
                <span className="ast-ligne__qui">{nomDe(m.de)} → {nomDe(m.pour)}</span>
                <span className="ast-ligne__quoi"><b>{GENRE_DU_PONT_DIT[m.genre]}</b> · {m.objet}{m.priorite === 'pressee' ? ' · pressé' : ''}</span>
                <span className={`pnt-pastille est-${l.ton}`}>{l.pastille}</span>
              </button>
              {estOuverte && (
                <div className="ast-panneau">
                  <div className="ast-suit">
                    <b>{GENRE_DU_PONT_DIT[m.genre]} · {m.objet}</b>
                    <small>{l.ligne}</small>
                    <span className="ast-suit__actions"><Button size="sm" variant="ghost-invert" onClick={() => setOuvert(null)}>Fermer</Button></span>
                  </div>
                  <div className="ast-corps">
                    {parent && <p className="ast-doux pnt-fil">Répond à : {GENRE_DU_PONT_DIT[parent.genre]} · {parent.objet} ({nomDe(parent.de)} pour {nomDe(parent.pour)})</p>}
                    <p className="ast-proposition pnt-contenu">{m.contenu}</p>
                    {(qui || m.rdvId || faits.length > 0 || m.perimeLe) && (
                      <dl className="ast-faits">
                        {qui && <><dt>Cliente</dt><dd>{qui}</dd></>}
                        {m.rdvId && <><dt>Rendez-vous</dt><dd className="ast-mono">{m.rdvId}</dd></>}
                        {faits.map((f) => <span key={f.cle} className="pnt-fait"><dt>{f.cle}</dt><dd>{f.valeur}</dd></span>)}
                        {m.perimeLe && <><dt>Périme</dt><dd>{quandCourt(m.perimeLe)}</dd></>}
                      </dl>
                    )}
                    {m.compteRendu && (
                      <div className={`pnt-retour est-${l.ton}`}>
                        <span className="pnt-retour__qui">{nomDe(m.pour)} {m.statut === 'question' ? 'demande' : m.statut === 'refuse' ? accorde(m.pour, 'a refusé').replace('a refusée', 'a refusé') : 'répond'}</span>
                        <span>{m.compteRendu}</span>
                        {m.statut === 'oui-attendu' && <span className="ast-doux">La carte attend le oui du porteur de {nomDe(m.pour)}, dans « Les cartes en attente ».</span>}
                      </div>
                    )}
                    {l.attend && <p className="ast-doux" data-pont="attend">{l.attend}</p>}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {messages.length > MONTRES_D_EMBLEE && (
        <div className="pnt-plus">
          <Button size="sm" variant="ghost" onClick={() => setTout((x) => !x)}>
            {tout ? 'Ne garder que les plus récents' : `Voir les plus anciens (${messages.length - MONTRES_D_EMBLEE})`}
          </Button>
        </div>
      )}
    </section>
  );
}
