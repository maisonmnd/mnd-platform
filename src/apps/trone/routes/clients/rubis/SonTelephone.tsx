import { QrSvg } from '../../../../../ds/qr';
import { st } from './style-en-ligne';

/* SON TÉLÉPHONE, EN DIRECT — Rubis, lot 2 · 18 décembre 2026.

   La carte posée au-dessus de « Sa décision ». Un toucher ouvre ses
   propositions sur son téléphone (son QR au fauteuil, ou son WhatsApp) ; elle
   choisit, accepte, prend sa place, règle l'acompte. La carte suit chacun de
   ses gestes : ils arrivent sur la pièce, écrits par la fonction
   `devis-en-direct`.

   Elle ne montre rien que la pièce ne porte : ni un choix supposé, ni une
   place qu'elle n'a pas prise. */

const ETAPES = ['Ouvert', 'Choisi', 'Accepté', 'Place', 'Acompte'];

const BOUTON = 'font:inherit;font-size:15px;font-weight:500;min-height:48px;padding:8px 18px;border-radius:3px;cursor:pointer';
const PLEIN = `${BOUTON};border:1px solid #B97A4A;background:#B97A4A;color:#131532`;
const CLAIR = `${BOUTON};border:1px solid #7B82AD;background:#FFFFFF;color:#131532`;

export function SonTelephone(p: {
  /** pourquoi son téléphone ne s'ouvre pas ; vide : il peut s'ouvrir */
  retenu: string;
  /** l'adresse de son devis ; vide tant qu'il n'est pas ouvert */
  adresse: string;
  /** où elle en est : 1 prêt, 2 ouvert, 3 choisi, 4 accepté, 5 place, 6 acompte */
  rang: number;
  dit: string;
  /** ses gestes, tels que la pièce les porte */
  faits: { k: string; v: string }[];
  onOuvre: () => void;
  /** absent : sa fiche n'a pas de numéro */
  onWhatsApp?: () => void;
  onCopie: () => void;
  /** absent : rien à rouvrir (pas encore validé, ou un acompte, une séance le tiennent) */
  onRouvre?: () => void;
  envoi?: boolean;
}) {
  const ouvert = !!p.adresse;
  return (
    <section aria-label="Son téléphone" data-rubis="telephone" style={st('background:#FFFFFF;border:1px solid #E3DACB;border-top:2px solid #1E2150;border-radius:3px;padding:22px;display:flex;flex-direction:column;gap:16px')}>
      <div style={st('display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:8px 16px')}>
        <div style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:30px;line-height:1.05")}>Son téléphone</div>
        {ouvert ? <span role="status" data-rubis="telephone-etape" style={st('font-size:15px;font-weight:500;color:#131532')}>{p.dit}</span> : null}
      </div>

      {!ouvert ? (
        <div style={st('display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 24px')}>
          <span style={st('font-size:15px;line-height:1.45;color:#4A4D6B')}>
            {p.retenu || 'Elle lit ses propositions, et dit oui d’un toucher.'}
          </span>
          {p.retenu ? null : (
            <button type="button" onClick={p.onOuvre} style={st(PLEIN)}>Ouvrir sur son téléphone</button>
          )}
        </div>
      ) : (
        <div style={st('display:flex;flex-wrap:wrap;gap:20px 28px;align-items:flex-start')}>
          <div style={st('flex:0 0 auto;display:flex;flex-direction:column;gap:6px;align-items:center')}>
            <QrSvg valeur={p.adresse} style={{ width: 168, height: 168, display: 'block', borderRadius: 3 }} dit="Le QR de son devis" />
            <span style={st('font-size:13px;color:#4A4D6B')}>Elle le scanne.</span>
          </div>
          <div style={st('flex:1 1 280px;min-width:0;display:flex;flex-direction:column;gap:14px')}>
            {/* le chemin : cinq pas, ceux qu'elle a faits en indigo */}
            <ol style={st('list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:6px')}>
              {ETAPES.map((nom, i) => {
                const fait = p.rang >= i + 2;
                return (
                  <li key={nom} aria-current={p.rang === i + 2 ? 'step' : undefined}
                    style={st(`font-size:13px;font-weight:500;padding:6px 12px;border-radius:3px;border:1px solid ${fait ? '#1E2150' : '#D3D5E5'};background:${fait ? '#1E2150' : '#FFFFFF'};color:${fait ? '#F6F1E7' : '#4A4D6B'}`)}>
                    {nom}
                  </li>
                );
              })}
            </ol>
            {p.faits.length ? (
              <div style={st('display:flex;flex-direction:column')}>
                {p.faits.map((x) => (
                  <div key={x.k} style={st('display:flex;justify-content:space-between;align-items:baseline;gap:12px;border-bottom:1px solid #F0EADF;padding:8px 0')}>
                    <span style={st('font-size:15px;color:#4A4D6B')}>{x.k}</span>
                    <span style={st('font-size:15px;font-weight:500;text-align:right;font-variant-numeric:tabular-nums')}>{x.v}</span>
                  </div>
                ))}
              </div>
            ) : null}
            <div style={st('display:flex;flex-wrap:wrap;gap:8px')}>
              {p.onWhatsApp ? (
                <button type="button" onClick={p.onWhatsApp} disabled={!!p.envoi} style={st(CLAIR)}>
                  {p.envoi ? 'Envoi…' : 'Envoyer sur son WhatsApp'}
                </button>
              ) : null}
              <button type="button" onClick={p.onCopie} style={st(CLAIR)}>Copier le lien</button>
              {p.onRouvre ? (
                <button type="button" onClick={p.onRouvre} style={st(`${CLAIR};border-style:dashed`)}>Rouvrir ses choix</button>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
