import type { ReactNode } from 'react';
import { TexteFon } from '../../../../../ds/fon';
import { DEVISE_COMPLETE } from '../../../../../shared/identite';
import { st } from './style-en-ligne';
import './rubis.css';

/* RUBIS, L'ÉCRAN DE LA CONSULTATION.

   Il ne décide de rien : il lit le modèle de vue `v`, rendu par vueRubis
   (shared/rubis-vue-pur.ts), et l'affiche. Les textes, les listes, les styles
   et les gestes viennent tous de `v` ; un toucher appelle le geste que `v`
   lui tend, et rien d'autre.

   C'est la maquette validée, balise pour balise : même ordre, mêmes textes
   fixes, mêmes styles. Les styles restent des chaînes, comme la maquette les a
   écrits ; `st` les passe à React. Qui retouche le dessin retouche la
   maquette d'abord.

   Ce qui s'écarte de la maquette, et pourquoi :
   - la devise ne s'écrit jamais ici : DEVISE_COMPLETE, par TexteFon, ses
     lettres latines en Cormorant ;
   - les lettres fon : la maquette nommait « EB Garamond », le Trône les sert
     sous le nom « MND Fon » (ds/tokens/fonts.css) ;
   - la section « Ce qui se branche à la consultation » et le mot « maquette »
     du bandeau n'appartenaient qu'à la maquette ;
   - la maquette datait ses prix (« Prix au 17 déc. 2026 ») : ici ce sont ceux
     du Catalogue, lus au moment de la consultation. */

type Zone = { v: any };
/** Son téléphone en direct (lot 2) : la page pose sa carte au-dessus de « Sa décision ». */
type AvecTelephone = Zone & { telephone?: ReactNode };

/** L’écran entier : le bandeau, le fil, le temps ouvert et le côté. */
export function VueDeRubis({ v, telephone }: AvecTelephone) {
  return (
    <div className="rubis" style={st('width:100%;background:#F6F1E7')}>
      {/* LA BARRE */}
      <LaBarre v={v} />
      {/* LES CINQ TEMPS */}
      <LesCinqTemps v={v} />
      {/* LE CORPS */}
      <div style={st('padding:26px 24px 40px')}>
        <div style={st('max-width:1200px;margin:0 auto;display:flex;flex-wrap:wrap;gap:26px;align-items:flex-start')}>
          <div style={st('flex:999 1 520px;min-width:0;display:flex;flex-direction:column;gap:18px')}>
            {/* 1 · LA CLIENTE */}
            {v.t0 ? (
              <LaCliente v={v} />
            ) : null}
            {/* 2 · LA CONSULTATION */}
            {v.t1 ? (
              <LesBlocs v={v} />
            ) : null}
            {/* 3 · SON CHOIX */}
            {v.t2 ? (
              <SonChoix v={v} telephone={telephone} />
            ) : null}
            {/* 4 · LE BILAN REMIS */}
            {v.t3 ? (
              <LeBilanRemis v={v} />
            ) : null}
            {/* TEMPS 5 · SON SUIVI */}
            {v.t4 ? (
              <SonSuivi v={v} />
            ) : null}
            {/* AVANCER */}
            <Avancer v={v} />
          </div>
          {/* LE CÔTÉ */}
          <LeCote v={v} />
        </div>
      </div>
    </div>
  );
}

/** Le bandeau : le temps où l’on est, et la tête en résumé. */
function LaBarre({ v }: Zone) {
  return (
    <div style={st('background:#1E2150;color:#F6F1E7;padding:20px 24px 18px')}>
      <div style={st('max-width:1200px;margin:0 auto;display:flex;flex-wrap:wrap;gap:12px 32px;align-items:flex-end;justify-content:space-between')}>
        <div style={st('display:flex;flex-direction:column;gap:6px;min-width:0')}>
          <div style={st('font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:#D6A06F')}>Le Trône · Consultation</div>
          <h1 style={st("margin:0;font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:44px;line-height:1.05")}>{v.titre}</h1>
        </div>
        <div style={st('display:flex;flex-wrap:wrap;gap:8px;align-items:center')}>
          {(v.resume || []).map((rs: any, i: number) => (
            <span key={i} style={st('font-size:13px;font-weight:500;border:1px solid #5A5E94;border-radius:3px;padding:5px 10px;color:#F6F1E7')}>{rs.t}</span>
          ))}
          <span style={st('font-size:13px;color:#D3D5E5')}>Prix du Catalogue</span>
        </div>
      </div>
    </div>
  );
}

/** Le fil des cinq temps. */
function LesCinqTemps({ v }: Zone) {
  return (
    <div style={st('background:#FFFFFF;border-bottom:1px solid #E3DACB;padding:10px 24px')}>
      <div style={st('max-width:1200px;margin:0 auto;display:flex;flex-wrap:wrap;gap:6px')}>
        {(v.fil || []).map((f: any, i: number) => (
          <button key={i} type="button" onClick={f.on} style={st(f.style)}>
            <span style={st(f.sNum)}>{f.n}</span>
            <span>{f.nom}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Temps 1 : la cliente du jour, puis son bilan. */
function LaCliente({ v }: Zone) {
  return (
    <div className="entre" style={st('display:flex;flex-direction:column;gap:18px')}>
      <label style={st('display:flex;flex-direction:column;gap:6px;font-size:14px;font-weight:500')}>
        Nom ou numéro
        <input type="search" value={v.recherche ?? ''} onChange={v.onRecherche} placeholder="Chercher une cliente" style={st('font:inherit;font-size:17px;padding:12px 14px;min-height:48px;border:1px solid #7B82AD;border-radius:3px;background:#FFFFFF;color:#131532')} />
      </label>
      <div style={st('display:flex;flex-direction:column;gap:10px')}>
        <div style={st('font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#4A4D6B')}>Attendues aujourd’hui</div>
        {(v.clients || []).map((cl: any, i: number) => (
          <button key={i} type="button" onClick={cl.on} style={st(cl.style)}>
            <span style={st('display:flex;flex-wrap:wrap;gap:8px 12px;align-items:baseline;justify-content:space-between')}>
              <span style={st('display:flex;gap:12px;align-items:baseline')}>
                <span style={st('font-size:14px;font-weight:500;color:#4A4D6B;min-width:62px')}>{cl.heure}</span>
                <span style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-size:28px;line-height:1.1")}>{cl.nom}</span>
              </span>
              <span style={st('font-size:13px;font-weight:500;border-radius:3px;padding:3px 10px;background:#EDEEF4;color:#131532')}>{cl.marque}</span>
            </span>
            <span style={st('font-size:15px;color:#131532')}>{cl.tete}</span>
            <span style={st('font-size:14px;color:#4A4D6B')}>{cl.mot}</span>
          </button>
        ))}
      </div>
      {v.aClient ? (
        <div style={st('display:flex;flex-direction:column;gap:10px')}>
          <div style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:34px;line-height:1.1")}>Quel bilan ?</div>
          <div style={st('display:grid;grid-template-columns:repeat(auto-fit,minmax(min(210px,100%),1fr));gap:12px')}>
            {(v.bilans || []).map((bi: any, i: number) => (
              <button key={i} type="button" onClick={bi.on} style={st(bi.style)}>
                <span style={st('display:flex;justify-content:space-between;align-items:baseline;gap:8px')}>
                  <span style={st('font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#4A4D6B')}>{bi.genre}</span>
                  <span style={st(bi.sPuce)}>{bi.puce}</span>
                </span>
                <span style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:30px;line-height:1.05")}>{bi.nom}</span>
                <span style={st('font-size:15px;color:#131532')}>{bi.ligne}</span>
                <span style={st('font-size:13px;color:#4A4D6B')}>{bi.pourquoi}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Temps 2 : les blocs de la fiche, et le bloc ouvert. */
function LesBlocs({ v }: Zone) {
  return (
    <div className="entre" style={st('display:flex;flex-wrap:wrap;gap:18px;align-items:flex-start')}>
      <div style={st('flex:0 0 196px;display:flex;flex-direction:column;gap:4px')}>
        <div style={st('display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding:0 12px 6px')}>
          <span style={st('font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#4A4D6B')}>Les blocs</span>
          <span style={st('font-size:13px;font-weight:500;color:#4A4D6B')}>{v.blocCompte}</span>
        </div>
        {(v.blocs || []).map((bl: any, i: number) => (
          <button key={i} type="button" onClick={bl.on} style={st(bl.style)}>
            <span style={st(bl.sCase)} />
            <span>{bl.titre}</span>
          </button>
        ))}
      </div>
      <div style={st('flex:1 1 340px;min-width:0;background:#FFFFFF;border:1px solid #E3DACB;border-top:2px solid #1E2150;border-radius:3px;padding:22px;display:flex;flex-direction:column;gap:22px')}>
        <div style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:34px;line-height:1.05")}>{v.blocTitre}</div>
        {v.blocTete ? (
          <LaTete v={v} />
        ) : null}
        {v.blocChamps ? (
          <LesChamps v={v} />
        ) : null}
      </div>
    </div>
  );
}

/** Le premier bloc : ses locks, leur longueur. */
function LaTete({ v }: Zone) {
  return (
    <div style={st('display:flex;flex-direction:column;gap:22px')}>
      <div style={st('display:flex;flex-wrap:wrap;gap:12px 28px;align-items:flex-end')}>
        <label style={st('display:flex;flex-direction:column;gap:6px;font-size:15px;font-weight:500')}>
          {v.locksLabel}
          <span style={st('display:flex;gap:6px;align-items:center')}>
            <button type="button" onClick={v.locksMoins} aria-label="Un lock de moins" style={st('width:48px;min-height:56px;border:1px solid #7B82AD;border-radius:3px;background:#FFFFFF;color:#131532;font-size:22px')}>−</button>
            <input type="number" inputMode="numeric" min="0" max="900" value={v.locksVal ?? ''} onChange={v.onLocks} placeholder="0" style={st("width:136px;font-family:'Cormorant Garamond','MND Fon',serif;font-size:40px;line-height:1;text-align:center;padding:6px 8px;min-height:56px;box-sizing:border-box;border:1px solid #1E2150;border-radius:3px;background:#FFFFFF;color:#131532;font-variant-numeric:tabular-nums")} />
            <button type="button" onClick={v.locksPlus} aria-label="Un lock de plus" style={st('width:48px;min-height:56px;border:1px solid #7B82AD;border-radius:3px;background:#FFFFFF;color:#131532;font-size:22px')}>+</button>
          </span>
        </label>
        <div style={st('display:flex;flex-direction:column;gap:4px;padding-bottom:6px;min-width:0')}>
          <div style={st('font-size:20px;font-weight:500')}>{v.calibreDit}</div>
          <div style={st(v.sourceStyle)}>{v.sourceDit}</div>
        </div>
      </div>
      <div style={st('display:flex;flex-direction:column;gap:8px')}>
        <div style={st('font-size:15px;font-weight:500')}>Longueur</div>
        <div style={st('display:flex;flex-wrap:wrap;gap:8px')}>
          {(v.longueurs || []).map((lo: any, i: number) => (
            <button key={i} type="button" onClick={lo.on} style={st(lo.style)}>{lo.t}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Un bloc de la fiche : ses questions, par touches. */
function LesChamps({ v }: Zone) {
  return (
    <div style={st('display:flex;flex-direction:column;gap:22px')}>
      {(v.champs || []).map((ch: any, i: number) => (
        <div key={i} style={st(ch.style)}>
          <div style={st('display:flex;flex-wrap:wrap;gap:8px;align-items:baseline')}>
            <span style={st('font-size:16px;font-weight:500')}>{ch.label}</span>
            <span style={st(ch.sTag)}>{ch.tag}</span>
          </div>
          <div style={st('display:flex;flex-wrap:wrap;gap:8px;align-items:center')}>
            <span style={st(ch.sMotG)}>{ch.motG}</span>
            {(ch.options || []).map((op: any, j: number) => (
              <button key={j} type="button" onClick={op.on} style={st(op.style)}>
                <span>{op.t}</span>
                <span style={st(op.sSous)}>{op.sous}</span>
              </button>
            ))}
            {ch.nombre ? (
              <span style={st('display:flex;gap:6px;align-items:center')}>
                <button type="button" onClick={ch.moins} aria-label="Un de moins" style={st('width:48px;min-height:48px;border:1px solid #7B82AD;border-radius:3px;background:#FFFFFF;color:#131532;font-size:20px')}>−</button>
                <input type="number" inputMode="numeric" min="0" max="900" value={ch.val ?? ''} onChange={ch.onVal} placeholder="0" aria-label={ch.label} style={st('width:92px;font:inherit;font-size:22px;text-align:center;padding:6px;min-height:48px;box-sizing:border-box;border:1px solid #1E2150;border-radius:3px;background:#FFFFFF;color:#131532;font-variant-numeric:tabular-nums')} />
                <button type="button" onClick={ch.plus} aria-label="Un de plus" style={st('width:48px;min-height:48px;border:1px solid #7B82AD;border-radius:3px;background:#FFFFFF;color:#131532;font-size:20px')}>+</button>
                <span style={st('font-size:14px;color:#4A4D6B')}>{ch.unite}</span>
              </span>
            ) : null}
            <span style={st(ch.sMotD)}>{ch.motD}</span>
            <span style={st(ch.sNote)}>{ch.note}</span>
          </div>
          {ch.aCat ? (
            /* Le prix par tige : celui de sa fiche au Catalogue, jamais une case libre (24 décembre 2026). */
            <div style={st('display:flex;flex-wrap:wrap;gap:8px 10px;align-items:center')}>
              <span style={st('font-size:14px;font-weight:500;color:#131532;font-variant-numeric:tabular-nums')}>{ch.catDit}</span>
              {ch.catGeste ? <button type="button" onClick={ch.onCat} style={st('font:inherit;font-size:14px;font-weight:500;min-height:48px;padding:6px 14px;border-radius:3px;border:1px solid #7B82AD;background:#FFFFFF;color:#131532')}>{ch.catGeste}</button> : null}
            </div>
          ) : null}
          {ch.aPrix ? (
            <div style={st('display:flex;flex-wrap:wrap;gap:8px 10px;align-items:center')}>
              <label style={st('display:flex;flex-wrap:wrap;gap:8px 10px;align-items:center;font-size:14px;color:#4A4D6B')}>
                {ch.prixNom}
                <span style={st('display:flex;gap:6px;align-items:center')}>
                  <input type="number" inputMode="numeric" min="0" max="900000" step="500" value={ch.prixVal ?? ''} onChange={ch.onPrix} style={st('width:120px;font:inherit;font-size:18px;text-align:right;padding:6px 10px;min-height:48px;box-sizing:border-box;border:1px solid #1E2150;border-radius:3px;background:#FFFFFF;color:#131532;font-variant-numeric:tabular-nums')} />
                  F
                </span>
              </label>
              {ch.aChange ? (
                <>
                  <span style={st('font-size:14px;font-weight:500;color:#7C4C2C')}>{ch.prixQui}</span>
                  {ch.aToutes ? <button type="button" onClick={ch.pourToutes} style={st('font:inherit;font-size:14px;font-weight:500;min-height:48px;padding:6px 14px;border-radius:3px;border:1px solid #7B82AD;background:#FFFFFF;color:#131532')}>Garder pour toutes</button> : null}
                  <button type="button" onClick={ch.remets} style={st('font:inherit;font-size:14px;font-weight:500;min-height:48px;padding:6px 14px;border-radius:3px;border:1px solid #7B82AD;background:#FFFFFF;color:#131532')}>{ch.remetsLabel}</button>
                </>
              ) : null}
            </div>
          ) : null}
          <div style={st(ch.sEcho)}>{ch.echo}</div>
        </div>
      ))}
    </div>
  );
}

/** Temps 3 : les propositions et sa décision, ou le verdict. */
function SonChoix({ v, telephone }: AvecTelephone) {
  return (
    <div className="entre" style={st('display:flex;flex-direction:column;gap:18px')}>
      {v.aDevis2 ? (
        <SesPropositions v={v} telephone={telephone} />
      ) : null}
      {v.aVerdict ? (
        <LeVerdict v={v} />
      ) : null}
    </div>
  );
}

/** Les propositions côte à côte, ce qui reste à prévoir, la remise. */
function SesPropositions({ v, telephone }: AvecTelephone) {
  return (
    <div style={st('display:flex;flex-direction:column;gap:16px')}>
      <div style={st('display:flex;flex-wrap:wrap;gap:10px 22px;align-items:center;justify-content:space-between')}>
        <div style={st('display:flex;flex-wrap:wrap;gap:10px 22px;align-items:center')}>
          {v.aHorizon ? (
            <div style={st('display:flex;flex-wrap:wrap;gap:8px;align-items:center')}>
              {(v.horizons || []).map((hz: any, i: number) => (
                <button key={i} type="button" onClick={hz.on} style={st(hz.style)}>{hz.t}</button>
              ))}
            </div>
          ) : null}
          {v.aPresets ? (
          <div style={st('display:flex;flex-wrap:wrap;gap:8px;align-items:center')}>
            <span style={st('font-size:14px;font-weight:500;margin-right:2px')}>Envoyer</span>
            {(v.presets || []).map((ps: any, i: number) => (
              <button key={i} type="button" onClick={ps.on} style={st(ps.style)}>{ps.t}</button>
            ))}
          </div>
          ) : null}
        </div>
        <button type="button" onClick={v.onAjuste} style={st(v.ajusteStyle)}>{v.ajusteLabel}</button>
      </div>
      {/* La remise globale, au-dessus des propositions (Yéman, 30 décembre 2026) : un toucher, et toutes se recalculent. */}
      <div style={st('background:#FFFFFF;border:1px solid #E3DACB;border-radius:3px;padding:16px 18px;display:flex;flex-wrap:wrap;gap:16px 28px')} data-rubis-remise-globale="">
        <div style={st('flex:1 1 320px;min-width:0;display:flex;flex-direction:column;gap:8px')}>
          <span style={st('font-size:15px;font-weight:500')}>Remise globale</span>
          <div style={st('display:flex;flex-wrap:wrap;gap:6px')}>
            {(v.remPiles || []).map((rp: any, i: number) => (
              <button key={i} type="button" onClick={rp.on} style={st(rp.style)}>{rp.t}</button>
            ))}
          </div>
          <span style={st('display:flex;gap:6px')}>
            <input type="text" value={v.remVal ?? ''} onChange={v.onRem} autoComplete="off" aria-label="Remise ou code" placeholder="12 %, 15 000 F ou un code" style={st('flex:1 1 auto;min-width:0;font:inherit;font-size:16px;font-weight:400;padding:10px 12px;box-sizing:border-box;height:48px;border:1px solid #7B82AD;border-radius:3px;background:#FFFFFF;color:#131532')} />
            <button type="button" onClick={v.remOff} style={st(v.sRemOff)}>Retirer</button>
          </span>
          {v.aCode ? (
            <button type="button" onClick={v.codeOn} style={st('align-self:flex-start;font:inherit;font-size:14px;font-weight:500;min-height:44px;padding:6px 12px;border-radius:3px;border:1px dashed #B97A4A;background:#FFFFFF;color:#131532;text-align:left')}>{v.codeLabel}</button>
          ) : null}
          <div style={st(v.sRemDit)} aria-live="polite">{v.remDit}</div>
        </div>
        {(v.soinsOfferts || []).length ? (
          <div style={st('flex:0 1 auto;min-width:0;display:flex;flex-direction:column;gap:8px')}>
            <span style={st('font-size:15px;font-weight:500')}>Soin offert</span>
            <div style={st('display:flex;flex-wrap:wrap;gap:6px')}>
              {(v.soinsOfferts || []).map((so: any, i: number) => (
                <button key={i} type="button" onClick={so.on} style={st(so.style)}>{so.t}</button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      <div style={st('display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:14px;align-items:stretch')}>
        {(v.marches || []).map((ma: any, i: number) => (
          <div key={i} style={st(ma.style)} data-rubis-marche={ma.nom}>
            <div style={st('display:flex;justify-content:space-between;align-items:baseline;gap:8px')}>
              <span style={st('font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#4A4D6B')}>{ma.rang}</span>
              <span style={st(ma.sPuce)}>{ma.puce}</span>
            </div>
            <div style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:30px;line-height:1")}>{ma.nom}</div>
            {/* Le prix normal barré, la remise globale, le nouveau prix en grand, ce qu'elle économise. */}
            <div style={st('display:flex;flex-direction:column;gap:4px')}>
              {ma.normal ? <div style={st('display:flex;justify-content:space-between;gap:10px;font-size:15px;color:#4A4D6B')}><span>Prix normal</span><s style={st('white-space:nowrap;font-variant-numeric:tabular-nums')}>{ma.normal}</s></div> : null}
              {ma.rem ? <div style={st('display:flex;justify-content:space-between;gap:10px;font-size:15px;color:#131532')}><span style={st('min-width:0;overflow-wrap:anywhere')}>{ma.rem}</span><span style={st('white-space:nowrap;font-weight:500;font-variant-numeric:tabular-nums')}>{ma.remXof}</span></div> : null}
              <div style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-size:38px;line-height:1.1;font-variant-numeric:tabular-nums;white-space:nowrap")}>{ma.prix}</div>
              {ma.economie ? <div style={st('font-size:15px;font-weight:500;color:#131532')}>{ma.economie}</div> : null}
            </div>
            <div style={st(ma.sEcart)}>{ma.ecart}</div>
            <div style={st('display:flex;flex-direction:column;gap:12px;border-top:1px solid #E3DACB;padding-top:12px;flex:1 1 auto')}>
              {(ma.groupes || []).map((gr: any, j: number) => (
                <div key={j} style={st('display:flex;flex-direction:column;gap:8px')}>
                  <div style={st('font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#4A4D6B')}>{gr.titre}</div>
                  {(gr.lignes || []).map((li: any, k: number) => (
                    <div key={k} style={st('display:flex;flex-direction:column;gap:8px')}>
                      {/* Deux colonnes (23 décembre 2026) : le nom et son pourquoi à gauche, le prix
                          puis ses deux boutons à droite. En rangée unique, trois propositions côte à côte
                          laissaient 60 px au nom : « KLƆKLƆ™ » ne se coupe pas et passait sur le prix. */}
                      <div style={st('display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 10px;align-items:start')}>
                        <div style={st('min-width:0;display:flex;flex-direction:column;gap:1px')}>
                          <span style={st('font-size:15px;line-height:1.3;overflow-wrap:anywhere')}>{li.t}</span>
                          <span style={st('font-size:13px;line-height:1.3;color:#4A4D6B;overflow-wrap:anywhere')}>{li.pq}</span>
                        </div>
                        <div style={st('display:flex;flex-direction:column;align-items:flex-end;gap:6px')}>
                          {li.barre ? (
                            <span style={st('display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:center;gap:2px 8px')}>
                              {li.etiquette ? <span style={st('background:#1E2150;color:#F6F1E7;font-size:13px;font-weight:500;border-radius:2px;padding:1px 7px;white-space:nowrap')}>{li.etiquette}</span> : null}
                              <s style={st('font-size:14px;color:#4A4D6B;font-variant-numeric:tabular-nums;white-space:nowrap')}>{li.barre}</s>
                            </span>
                          ) : null}
                          <span style={st('color:#131532;font-variant-numeric:tabular-nums;padding-top:1px;white-space:nowrap;' + (li.barre ? 'font-size:16px;font-weight:500' : 'font-size:14px'))}>{li.p}</span>
                          <span style={st('display:flex;align-items:center;gap:4px')}>
                            <button type="button" onClick={li.remOn} aria-label="Remise sur la ligne" style={st(li.sRemOn)}>{li.remLabel}</button>
                            <button type="button" onClick={li.ret} aria-label="Retirer la ligne" style={st(li.sRet)}>×</button>
                          </span>
                        </div>
                      </div>
                      {/* la remise de la ligne (23 décembre 2026) : un pourcentage ou un montant, sous la ligne */}
                      {li.aRemise ? (
                        <label style={st('display:flex;flex-direction:column;gap:6px;font-size:13px;color:#4A4D6B;padding-left:12px;border-left:3px solid #B97A4A')}>
                          Remise sur cette ligne
                          <span style={st('display:flex;flex-wrap:wrap;gap:6px')}>
                            <input type="text" value={li.remVal ?? ''} onChange={li.onRem} autoComplete="off" placeholder="10 % ou 5 000 F" style={st('width:150px;max-width:100%;font:inherit;font-size:16px;font-weight:400;padding:8px 10px;min-height:44px;box-sizing:border-box;border:1px solid #1E2150;border-radius:3px;background:#FFFFFF;color:#131532')} />
                            <button type="button" onClick={li.remOff} style={st(li.sRemOff)}>Retirer</button>
                          </span>
                          <span style={st(li.sRemNote)}>{li.remNote}</span>
                        </label>
                      ) : null}
                    </div>
                  ))}
                </div>
              ))}
              <div style={st(ma.sCompris)}>{ma.compris}</div>
            </div>
            {ma.ajuste ? (
              <div style={st('display:flex;flex-direction:column;gap:6px;border-top:1px solid #E3DACB;padding-top:10px')}>
                <div style={st('font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#4A4D6B')}>Ajouter une ligne</div>
                {ma.aCherche ? (
                  /* La Sur mesure (lot 5) : tout le Catalogue et la Gamme, au mot tapé */
                  <input type="search" value={ma.chercheVal ?? ''} onChange={ma.onCherche} autoComplete="off" placeholder="Chercher au Catalogue" aria-label="Chercher au Catalogue" data-rubis-cherche="" style={st('font:inherit;font-size:15px;font-weight:400;padding:10px 12px;box-sizing:border-box;width:100%;height:48px;border:1px solid #7B82AD;border-radius:3px;background:#FFFFFF;color:#131532')} />
                ) : null}
                <div style={st('display:flex;flex-wrap:wrap;gap:6px')}>
                  {(ma.ajouts || []).map((aj: any, j: number) => (
                    <button key={j} type="button" onClick={aj.on} style={st('font:inherit;font-size:13px;font-weight:500;min-height:44px;padding:6px 10px;border-radius:3px;border:1px dashed #5A5E94;background:#FFFFFF;color:#131532;text-align:left')}>{aj.t}</button>
                  ))}
                  {(ma.trouves || []).map((tr: any, j: number) => (
                    <button key={'t' + j} type="button" onClick={tr.on} data-rubis-trouve="" style={st('font:inherit;font-size:13px;font-weight:500;min-height:44px;padding:6px 10px;border-radius:3px;border:1px solid #5A5E94;background:#FFFFFF;color:#131532;text-align:left')}>{tr.t}</button>
                  ))}
                </div>
                {ma.chercheDit ? <div style={st('font-size:13px;line-height:1.4;color:#4A4D6B')}>{ma.chercheDit}</div> : null}
              </div>
            ) : null}
            <div style={st('font-size:13px;color:#4A4D6B')}>{ma.duree}</div>
            <div style={st('display:flex;gap:8px')}>
              <button type="button" onClick={ma.on} style={st(ma.sChoisir + ';flex:1 1 auto;min-width:0')}>{ma.choisirLabel}</button>
              <button type="button" onClick={ma.pdfOn} aria-label={ma.rang + ' en PDF'} title={ma.rang + ' en PDF'} style={st(ma.sPdf)}>{ma.pdfLabel}</button>
            </div>
          </div>
        ))}
      </div>
      <div style={st('font-size:14px;line-height:1.5;color:#4A4D6B')}>{v.calcul}</div>
      <div style={st(v.sBudget)}>{v.budgetDit}</div>
      <div style={st('display:flex;flex-wrap:wrap;gap:14px')}>
        {v.aAPrevoir ? (
          <div style={st('flex:1 1 280px;min-width:0;background:#FFFFFF;border:1px dashed #7B82AD;border-radius:3px;padding:16px 18px;display:flex;flex-direction:column;gap:10px')}>
            <div style={st('display:flex;justify-content:space-between;align-items:baseline;gap:8px')}>
              <span style={st('font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#4A4D6B')}>À prévoir</span>
              <span style={st('font-size:13px;color:#4A4D6B')}>Hors total · au bilan</span>
            </div>
            {(v.aPrevoir || []).map((ap: any, i: number) => (
              <div key={i} style={st('display:flex;gap:10px;align-items:flex-start')}>
                <div style={st('flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:1px')}>
                  <span style={st('font-size:15px;line-height:1.3;overflow-wrap:anywhere')}>{ap.t}</span>
                  <span style={st('font-size:13px;line-height:1.3;color:#4A4D6B;overflow-wrap:anywhere')}>{ap.pq}</span>
                </div>
                <span style={st('flex:0 0 auto;font-size:14px;font-variant-numeric:tabular-nums;padding-top:1px')}>{ap.p}</span>
                {/* « Retirer les à prévoir et laisser au besoin » (23 décembre 2026) : ce qui sort
                    d'ici ne part ni au devis ni au bilan ; il se remet par la puce en dessous. */}
                <button type="button" onClick={ap.ret} aria-label="Retirer de ce qui est à prévoir" title="Retirer" style={st('flex:0 0 auto;width:44px;height:44px;margin:-10px -12px -10px -4px;border:0;background:transparent;color:#7C4C2C;font-size:20px;line-height:1')}>×</button>
              </div>
            ))}
            {(v.aRemettre || []).length ? (
              <div style={st('display:flex;flex-wrap:wrap;gap:6px;padding-top:4px')}>
                {(v.aRemettre || []).map((rm: any, i: number) => (
                  <button key={i} type="button" onClick={rm.on} style={st('font:inherit;font-size:13px;font-weight:500;min-height:44px;padding:6px 10px;border-radius:3px;border:1px dashed #5A5E94;background:#FFFFFF;color:#131532;text-align:left')}>{rm.t}</button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
        {v.aForfaits ? (
          <div style={st('flex:1 1 280px;min-width:0;background:#FFFFFF;border:1px dashed #7B82AD;border-radius:3px;padding:16px 18px;display:flex;flex-direction:column;gap:10px')}>
            <div style={st('display:flex;justify-content:space-between;align-items:baseline;gap:8px')}>
              <span style={st('font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#4A4D6B')}>En forfait</span>
              <span style={st('font-size:13px;color:#4A4D6B')}>Avec engagement</span>
            </div>
            {(v.forfaits || []).map((ff: any, i: number) => (
              <div key={i} style={st('display:flex;gap:10px;align-items:flex-start')}>
                <div style={st('flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:1px')}>
                  <span style={st('font-size:15px;line-height:1.3')}>{ff.t}</span>
                  <span style={st('font-size:13px;line-height:1.3;color:#4A4D6B')}>{ff.pq}</span>
                </div>
                <span style={st('flex:0 0 auto;font-size:14px;font-variant-numeric:tabular-nums')}>{ff.p}</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
      {/* sa décision */}
      {/* son téléphone, en direct */}
      {telephone}
      <SaDecision v={v} />
    </div>
  );
}

/** Sa décision : elle choisit, elle réfléchit, plus tard, ou elle refuse (la décision finale, sans relance). */
function SaDecision({ v }: Zone) {
  return (
    <div style={st('background:#FFFFFF;border:1px solid #E3DACB;border-top:2px solid #1E2150;border-radius:3px;padding:22px;display:flex;flex-direction:column;gap:18px')}>
      <div style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:30px;line-height:1.05")}>Sa décision</div>
      <div style={st('display:flex;flex-wrap:wrap;gap:8px')}>
        {(v.issues || []).map((is: any, i: number) => (
          <button key={i} type="button" onClick={is.on} style={st(is.style)}>{is.t}</button>
        ))}
      </div>
      {v.iChoisit ? (
        <div style={st('display:flex;flex-wrap:wrap;gap:22px 36px')}>
          <div style={st('flex:1 1 260px;min-width:0;display:flex;flex-direction:column;gap:10px')}>
            <div style={st('font-size:15px;font-weight:500')}>Sa place</div>
            <div style={st('display:flex;flex-wrap:wrap;gap:8px')}>
              {(v.dates || []).map((da: any, i: number) => (
                <button key={i} type="button" onClick={da.on} style={st(da.style)}>{da.t}</button>
              ))}
            </div>
            <div style={st('font-size:14px;color:#4A4D6B')}>{v.placeTenueDit || 'Place tenue 24 h, le temps de l’acompte.'}</div>
            {v.aKoko ? (
              <button type="button" onClick={v.kokoOn} style={st(v.kokoStyle)}>{v.kokoLabel}</button>
            ) : null}
          </div>
          {v.aComptes ? (
            <div style={st('flex:1 1 240px;min-width:0;display:flex;flex-direction:column;gap:0')}>
              {(v.comptes || []).map((cp: any, i: number) => (
                <div key={i} style={st('border-bottom:1px solid #F0EADF;padding:9px 0')}>
                  <div style={st('display:flex;justify-content:space-between;align-items:baseline;gap:12px')}>
                    <span style={st('font-size:15px;color:#4A4D6B')}>{cp.k}</span>
                    <span style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-size:24px;line-height:1;font-variant-numeric:tabular-nums")}>{cp.v}</span>
                  </div>
                  {/* L'ACOMPTE À SA MAIN (26 décembre 2026) : sous la ligne, quatre taux, le pour cent, les francs. Figé une fois réglé. */}
                  {cp.a && v.acompteUI ? (
                    <div data-rubis-acompte="" style={st('display:flex;flex-direction:column;gap:10px;margin-top:10px')}>
                      {!v.acompteUI.fige ? (
                        <>
                          <div style={st('display:flex;flex-wrap:wrap;gap:6px')}>
                            {(v.acompteUI.taux || []).map((ta: any, j: number) => (
                              <button key={j} type="button" onClick={ta.on} style={st(ta.style)}>{ta.t}</button>
                            ))}
                          </div>
                          <div style={st('display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:14px;color:#4A4D6B')}>
                            <label style={st('display:inline-flex;align-items:center;gap:6px')}>
                              <input type="number" inputMode="numeric" min="0" max="100" value={v.acompteUI.pctVal ?? ''} onChange={v.acompteUI.onPct} aria-label="Acompte, en pour cent" style={st('width:84px;font:inherit;font-size:18px;text-align:right;padding:6px 10px;min-height:44px;box-sizing:border-box;border:1px solid #1E2150;border-radius:3px;background:#FFFFFF;color:#131532;font-variant-numeric:tabular-nums')} />
                              <span>%</span>
                            </label>
                            <span>ou</span>
                            <label style={st('display:inline-flex;align-items:center;gap:6px')}>
                              <input type="text" inputMode="numeric" value={v.acompteUI.xofVal ?? ''} onChange={v.acompteUI.onXof} onBlur={v.acompteUI.onXofFin} onKeyDown={(ev) => { if (ev.key === 'Enter') { ev.preventDefault(); v.acompteUI.onXofFin(); } }} aria-label="Acompte, en francs" style={st('width:120px;font:inherit;font-size:18px;text-align:right;padding:6px 10px;min-height:44px;box-sizing:border-box;border:1px solid #7B82AD;border-radius:3px;background:#FFFFFF;color:#131532;font-variant-numeric:tabular-nums')} />
                              <span>F</span>
                            </label>
                          </div>
                        </>
                      ) : null}
                      <div style={st('font-size:13px;line-height:1.4;color:#4A4D6B')}>{v.acompteUI.dit}</div>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      {v.iReflechit ? (
        <div style={st('display:flex;flex-wrap:wrap;gap:22px 36px')}>
          <div style={st('flex:1 1 220px;min-width:0;display:flex;flex-direction:column;gap:6px')}>
            <div style={st('font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#4A4D6B')}>Une relance, une seule</div>
            <div style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-size:30px;line-height:1.1")}>{v.relanceDit}</div>
            <div style={st('font-size:14px;color:#4A4D6B')}>Annulée dès sa réponse.</div>
          </div>
          <div style={st('flex:1 1 280px;min-width:0;display:flex;flex-direction:column;gap:6px')}>
            <div style={st('font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#4A4D6B')}>Le message</div>
            <div style={st('background:#EDEEF4;border-radius:3px;padding:12px 14px;font-size:15px;line-height:1.45')}>
              {v.messageRelance}
              <div style={st("margin-top:6px;font-family:'MND Fon','Cormorant Garamond',serif;font-size:15px;color:#4A4D6B")}><TexteFon texte={DEVISE_COMPLETE} /></div>
            </div>
          </div>
        </div>
      ) : null}
      {v.iPlusTard || v.iRefuse ? (
        <div style={st('display:flex;flex-direction:column;gap:10px')}>
          <div style={st('font-size:15px;font-weight:500')}>Pourquoi</div>
          <div style={st('display:flex;flex-wrap:wrap;gap:8px')}>
            {(v.motifs || []).map((mo: any, i: number) => (
              <button key={i} type="button" onClick={mo.on} style={st(mo.style)}>{mo.t}</button>
            ))}
          </div>
          <div style={st('font-size:15px;line-height:1.5')}>{v.motifDit}</div>
        </div>
      ) : null}
    </div>
  );
}

/** L’expertise : le verdict, et la fiche qui suit. */
function LeVerdict({ v }: Zone) {
  return (
    <div style={st('background:#FFFFFF;border:1px solid #E3DACB;border-top:2px solid #1E2150;border-radius:3px;padding:26px;display:flex;flex-direction:column;gap:14px')}>
      <div style={st('font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#4A4D6B')}>Le verdict</div>
      <div style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:40px;line-height:1.05")}>{v.verdictTitre}</div>
      <div style={st('font-size:16px;line-height:1.5;color:#131532')}>{v.verdictDit}</div>
      <div style={st('display:flex;flex-wrap:wrap;gap:10px')}>
        {(v.verdicts || []).map((ve: any, i: number) => (
          <button key={i} type="button" onClick={ve.on} style={st(ve.style)}>{ve.t}</button>
        ))}
      </div>
      <div style={st('font-size:14px;color:#4A4D6B')}>La fiche suivante s’ouvre déjà remplie.</div>
    </div>
  );
}

/** Temps 4 : le bilan qu’elle emporte. */
function LeBilanRemis({ v }: Zone) {
  return (
    <div className="entre" style={st('background:#FFFFFF;border:1px solid #E3DACB;border-top:3px solid #1E2150;border-radius:3px;padding:36px 32px;display:flex;flex-direction:column;gap:40px')}>
      <div style={st('display:flex;flex-wrap:wrap;gap:12px 24px;justify-content:space-between;align-items:flex-end')}>
        <div style={st('display:flex;flex-direction:column;gap:4px')}>
          <div style={st('font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:#4A4D6B')}>Maison MND · Cotonou</div>
          <div style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:52px;line-height:1")}>Votre bilan</div>
          <div style={st('font-size:14px;color:#4A4D6B')}>{v.docGenre}</div>
        </div>
        <div style={st('font-size:14px;color:#4A4D6B;text-align:right;line-height:1.5')}>
          <span style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-size:24px;color:#131532")}>{v.docQui}</span>
          <br />
          {v.docDate}
          <br />
          {v.docNum}
        </div>
      </div>
      <div style={st('display:flex;flex-direction:column;gap:12px')}>
        <div style={st("border-top:1px solid #E3DACB;padding-top:20px;font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:32px;line-height:1.1")}>Votre couronne</div>
        <div style={st('display:grid;grid-template-columns:repeat(auto-fit,minmax(min(140px,100%),1fr));gap:10px')}>
          {(v.docTete || []).map((dt: any, i: number) => (
            <div key={i} style={st('border:1px solid #E3DACB;border-radius:3px;padding:12px 14px;display:flex;flex-direction:column;gap:2px')}>
              <span style={st('font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:#4A4D6B')}>{dt.k}</span>
              <span style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-size:24px;line-height:1.15")}>{dt.v}</span>
            </div>
          ))}
        </div>
      </div>
      {v.docAJauges ? (
        <div style={st('display:flex;flex-direction:column;gap:12px')}>
          <div style={st("border-top:1px solid #E3DACB;padding-top:20px;font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:32px;line-height:1.1")}>Ce que nous avons vu</div>
          <div style={st('display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:4px 28px')}>
            {(v.docJauges || []).map((dj: any, i: number) => (
              <div key={i} style={st('display:flex;justify-content:space-between;align-items:center;gap:12px;border-bottom:1px solid #F0EADF;padding:9px 0')}>
                <span style={st('display:flex;flex-direction:column;gap:1px;min-width:0')}>
                  <span style={st('font-size:15px')}>{dj.k} · <span style={st('font-weight:500')}>{dj.mot}</span></span>
                  <span style={st('font-size:13px;color:#4A4D6B')}>{dj.hier}</span>
                </span>
                <span style={st('display:flex;align-items:center;gap:8px;flex:0 0 auto')}>
                  <span style={st('display:flex;gap:3px')}>
                    {(dj.cases || []).map((cs: any, j: number) => (
                      <span key={j} style={st(cs.style)} />
                    ))}
                  </span>
                  <span style={st('font-size:15px;font-weight:500;font-variant-numeric:tabular-nums')}>{dj.v}</span>
                </span>
              </div>
            ))}
          </div>
          <div style={st('display:flex;flex-wrap:wrap;gap:8px')}>
            {(v.docConstat || []).map((dc: any, i: number) => (
              <span key={i} style={st('font-size:14px;border:1px solid #E3DACB;border-radius:3px;padding:5px 10px')}>{dc.t}</span>
            ))}
          </div>
        </div>
      ) : null}
      {v.docAReparation ? (
        <div style={st('display:flex;flex-direction:column;gap:12px')} data-rubis-reparation="">
          <div style={st("border-top:1px solid #E3DACB;padding-top:20px;font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:32px;line-height:1.1")}>Votre bilan de réparation</div>
          {(v.docReparation || []).map((dr: any, i: number) => (
            <div key={i} style={st('display:grid;grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr));gap:2px 24px;border-bottom:1px solid #F0EADF;padding:9px 0;font-size:15px;line-height:1.45')}>
              <span style={st('font-weight:500')}>{dr.ou}</span>
              <span style={st('color:#4A4D6B')}>{dr.vu}</span>
              <span>{dr.fait}</span>
            </div>
          ))}
        </div>
      ) : null}
      <div style={st('display:flex;flex-wrap:wrap;gap:40px 48px')}>
        {v.docAEvol ? (
          <div style={st('flex:1 1 260px;min-width:0;display:flex;flex-direction:column;gap:12px')}>
            <div style={st("border-top:1px solid #E3DACB;padding-top:20px;font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:32px;line-height:1.1")}>Votre évolution</div>
            <div style={st('display:flex;align-items:flex-end;gap:10px;min-height:116px')}>
              {(v.docEvol || []).map((ev: any, i: number) => (
                <div key={i} style={st('flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;gap:4px')}>
                  <span style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-size:24px;line-height:1;font-variant-numeric:tabular-nums")}>{ev.v}</span>
                  <div style={st(ev.style)} />
                  <span style={st('font-size:12px;color:#4A4D6B;text-align:center;line-height:1.3')}>{ev.q}</span>
                  <span style={st('font-size:12px;color:#4A4D6B;text-align:center;line-height:1.3;min-height:16px')}>{ev.cm}</span>
                </div>
              ))}
            </div>
            <div style={st('font-size:14px;color:#4A4D6B')}>{v.docEvolDit}</div>
          </div>
        ) : null}
        <div style={st('flex:1 1 260px;min-width:0;display:flex;flex-direction:column;gap:12px')}>
          <div style={st("border-top:1px solid #E3DACB;padding-top:20px;font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:32px;line-height:1.1")}>Votre rythme</div>
          <div style={st('display:flex;flex-direction:column;gap:0')}>
            {(v.docRythme || []).map((dr: any, i: number) => (
              <div key={i} style={st('display:flex;justify-content:space-between;align-items:baseline;gap:12px;border-bottom:1px solid #F0EADF;padding:9px 0')}>
                <span style={st('font-size:15px;color:#4A4D6B')}>{dr.k}</span>
                <span style={st(dr.style)}>{dr.v}</span>
              </div>
            ))}
          </div>
          {v.docAMois ? (
            <div style={st('display:flex;flex-direction:column;gap:4px')}>
              <div style={st('display:flex;gap:3px')}>
                {(v.docMois || []).map((dm: any, i: number) => (
                  <span key={i} style={st(dm.style)} />
                ))}
              </div>
              <div style={st('font-size:12px;color:#4A4D6B')}>Vos venues, douze mois</div>
            </div>
          ) : null}
        </div>
      </div>
      {v.docAProg ? (
        <SonProgramme v={v} />
      ) : null}
      <div style={st('display:flex;flex-wrap:wrap;gap:40px 48px')}>
        <div style={st('flex:1 1 260px;min-width:0;display:flex;flex-direction:column;gap:10px')}>
          <div style={st("border-top:1px solid #E3DACB;padding-top:20px;font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:32px;line-height:1.1")}>Votre hydratation</div>
          <div style={st('display:flex;flex-direction:column;gap:0')}>
            {(v.docHydra || []).map((hy: any, i: number) => (
              <div key={i} style={st('display:flex;justify-content:space-between;align-items:flex-end;gap:16px;border-bottom:1px solid #F0EADF;padding:14px 0')}>
                <div style={st('min-width:0;display:flex;flex-direction:column;gap:3px')}>
                  <span style={st('font-size:13px;color:#4A4D6B')}>{hy.k}</span>
                  <span style={st('font-size:17px;font-weight:500;line-height:1.3')}>{hy.t}</span>
                  <span style={st(hy.sD)}>{hy.d}</span>
                </div>
                <div style={st('flex:0 0 auto;display:flex;flex-direction:column;gap:3px;align-items:flex-end;text-align:right')}>
                  <span style={st(hy.sP)}>{hy.p}</span>
                  <span style={st(hy.sE)}>{hy.e}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
        {v.docALavage ? (
          <div style={st('flex:1 1 260px;min-width:0;display:flex;flex-direction:column;gap:10px')}>
            <div style={st("border-top:1px solid #E3DACB;padding-top:20px;font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:32px;line-height:1.1")}>Votre lavage</div>
            <div style={st('display:flex;flex-direction:column;gap:0')}>
              {(v.docLavage || []).map((lv: any, i: number) => (
                <div key={i} style={st('display:flex;justify-content:space-between;align-items:flex-end;gap:16px;border-bottom:1px solid #F0EADF;padding:14px 0')}>
                  <div style={st('min-width:0;display:flex;flex-direction:column;gap:3px')}>
                    <span style={st('font-size:13px;color:#4A4D6B')}>{lv.k}</span>
                    <span style={st('font-size:17px;font-weight:500;line-height:1.3')}>{lv.t}</span>
                    <span style={st(lv.sD)}>{lv.d}</span>
                  </div>
                  <div style={st('flex:0 0 auto;display:flex;flex-direction:column;gap:3px;align-items:flex-end;text-align:right')}>
                    <span style={st(lv.sP)}>{lv.p}</span>
                    <span style={st(lv.sE)}>{lv.e}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      {v.docADevis ? (
        <SonDevisAuBilan v={v} />
      ) : null}
      <div style={st('display:flex;flex-direction:column;gap:12px')}>
        <div style={st("border-top:1px solid #E3DACB;padding-top:20px;font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:32px;line-height:1.1")}>La suite</div>
        <div style={st('display:grid;grid-template-columns:repeat(auto-fit,minmax(min(170px,100%),1fr));gap:14px 0')}>
          {(v.docSuite || []).map((ds: any, i: number) => (
            <div key={i} style={st('border-top:2px solid #1E2150;padding:10px 14px 0 0;display:flex;flex-direction:column;gap:2px')}>
              <span style={st('font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:#4A4D6B')}>{ds.k}</span>
              <span style={st('font-size:16px;font-weight:500;line-height:1.3')}>{ds.v}</span>
            </div>
          ))}
        </div>
      </div>
      <div style={st('border-top:1px solid #E3DACB;padding-top:16px;display:flex;flex-direction:column;gap:6px;align-items:center')}>
        <div style={st('font-size:14px;color:#4A4D6B')}>Votre maître de locks · Maison MND</div>
        <div style={st("font-family:'MND Fon','Cormorant Garamond',serif;font-size:17px;color:#131532;text-align:center")}><TexteFon texte={DEVISE_COMPLETE} /></div>
      </div>
    </div>
  );
}

/** Le bilan, son programme : avant, sa séance, ses venues. */
function SonProgramme({ v }: Zone) {
  return (
    <div style={st('display:flex;flex-direction:column;gap:12px')}>
      <div style={st("border-top:1px solid #E3DACB;padding-top:20px;font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:32px;line-height:1.1")}>Votre programme</div>
      <div style={st('display:flex;flex-direction:column')}>
        {(v.docAvant || []).map((pa: any, i: number) => (
          <div key={i} style={st('display:flex;gap:16px;align-items:stretch')}>
            <div style={st('flex:0 0 114px;min-width:0;padding-bottom:22px')}>
              <div style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-size:26px;line-height:1.2;font-variant-numeric:lining-nums;white-space:nowrap")}>{pa.date}</div>
              <div style={st('font-size:13px;line-height:1.35;color:#4A4D6B')}>{pa.sous}</div>
            </div>
            <div style={st('flex:0 0 11px;display:flex;flex-direction:column;align-items:center')}>
              <span style={st(pa.sPoint)} />
              <span style={st(pa.sFil)} />
            </div>
            <div style={st('flex:1 1 0;min-width:0;padding-bottom:22px;display:flex;flex-wrap:wrap;gap:4px 16px;justify-content:space-between;align-items:flex-start')}>
              <div style={st('flex:1 1 150px;min-width:0;display:flex;flex-direction:column;gap:8px')}>
                <div style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-size:26px;line-height:1.2")}>{pa.titre}</div>
                <div style={st(pa.sPlus)}>
                  {(pa.plus || []).map((paq: any, j: number) => (
                    <span key={j} style={st('font-size:14px;border:1px solid #E3DACB;border-radius:3px;padding:3px 10px')}>{paq.t}</span>
                  ))}
                </div>
              </div>
              <div style={st(pa.sEtat)}>{pa.dit}</div>
            </div>
          </div>
        ))}
      </div>
      {v.docSeance.a ? (
        <div style={st('background:#1E2150;color:#F6F1E7;border-radius:3px;padding:24px;display:flex;flex-wrap:wrap;gap:18px 28px;align-items:flex-start;margin-bottom:26px')}>
          <div style={st('flex:0 0 auto;min-width:120px')}>
            <div style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:46px;line-height:1;font-variant-numeric:lining-nums;white-space:nowrap")}>{v.docSeance.date}</div>
            <div style={st('font-size:15px;line-height:1.4;color:#D3D5E5;padding-top:4px')}>{v.docSeance.sous}</div>
          </div>
          <div style={st('flex:1 1 220px;min-width:0;display:flex;flex-direction:column;gap:10px')}>
            <div style={st('display:flex;flex-wrap:wrap;gap:2px 16px;justify-content:space-between;align-items:baseline')}>
              <span style={st('font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#D3D5E5')}>Votre séance</span>
              <span style={st(v.docSeance.sEtat)}>{v.docSeance.etat}</span>
            </div>
            <div style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:36px;line-height:1.1")}>{v.docSeance.titre}</div>
            <div style={st(v.docSeance.sPlus)}>
              {(v.docSeance.plus || []).map((sp: any, i: number) => (
                <span key={i} style={st('font-size:14px;border:1px solid #7B82AD;border-radius:3px;padding:3px 10px')}>{sp.t}</span>
              ))}
            </div>
          </div>
        </div>
      ) : null}
      <div style={st('display:flex;flex-direction:column')}>
        {(v.docVenues || []).map((pg: any, i: number) => (
          <div key={i} style={st('display:flex;gap:16px;align-items:stretch')}>
            <div style={st('flex:0 0 114px;min-width:0;padding-bottom:22px')}>
              <div style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-size:26px;line-height:1.2;font-variant-numeric:lining-nums;white-space:nowrap")}>{pg.date}</div>
              <div style={st('font-size:13px;line-height:1.35;color:#4A4D6B')}>{pg.sous}</div>
            </div>
            <div style={st('flex:0 0 11px;display:flex;flex-direction:column;align-items:center')}>
              <span style={st(pg.sPoint)} />
              <span style={st(pg.sFil)} />
            </div>
            <div style={st('flex:1 1 0;min-width:0;padding-bottom:22px;display:flex;flex-wrap:wrap;gap:4px 16px;justify-content:space-between;align-items:flex-start')}>
              <div style={st('flex:1 1 150px;min-width:0;display:flex;flex-direction:column;gap:8px')}>
                <div style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-size:26px;line-height:1.2")}>{pg.titre}</div>
                <div style={st(pg.sPlus)}>
                  {(pg.plus || []).map((pgq: any, j: number) => (
                    <span key={j} style={st('font-size:14px;border:1px solid #E3DACB;border-radius:3px;padding:3px 10px')}>{pgq.t}</span>
                  ))}
                </div>
              </div>
              <div style={st(pg.sEtat)}>{pg.dit}</div>
            </div>
          </div>
        ))}
      </div>
      <div style={st('display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:12px')}>
        {(v.docFin || []).map((pf: any, i: number) => (
          <div key={i} style={st('background:#FAF6EE;border:1px solid #E3DACB;border-radius:3px;padding:16px 18px;display:flex;flex-direction:column;gap:3px')}>
            <span style={st('font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#4A4D6B')}>{pf.k}</span>
            <span style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-size:26px;line-height:1.2;font-variant-numeric:lining-nums")}>{pf.t}</span>
            <span style={st('font-size:14px;color:#4A4D6B')}>{pf.d}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Le bilan, son devis : les propositions ou son choix, ses versements. */
function SonDevisAuBilan({ v }: Zone) {
  return (
    <div style={st('display:flex;flex-direction:column;gap:12px')}>
      <div style={st("border-top:1px solid #E3DACB;padding-top:20px;font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:32px;line-height:1.1")}>{v.docPropTitre}</div>
      <div style={st('display:flex;flex-direction:column;gap:10px')}>
        {(v.docProps || []).map((dp: any, i: number) => (
          <div key={i} style={st(dp.style)}>
            <div style={st('display:flex;justify-content:space-between;align-items:baseline;gap:12px')}>
              <span style={st('display:flex;flex-wrap:wrap;gap:8px;align-items:baseline')}>
                <span style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-size:28px;line-height:1.1")}>{dp.nom}</span>
                <span style={st(dp.sPuce)}>{dp.puce}</span>
              </span>
              <span style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-size:28px;font-variant-numeric:tabular-nums")}>{dp.prix}</span>
            </div>
            <div style={st('font-size:14px;line-height:1.5;color:#4A4D6B')}>{dp.resume}</div>
          </div>
        ))}
        {(v.docChoix || []).map((dx: any, i: number) => (
          <div key={i} style={st('display:flex;flex-direction:column;gap:0')}>
            <div style={st('font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#4A4D6B;padding:6px 0 2px')}>{dx.titre}</div>
            {(dx.lignes || []).map((dy: any, j: number) => (
              <div key={j} style={st('display:flex;justify-content:space-between;align-items:flex-start;gap:12px;border-bottom:1px solid #F0EADF;padding:9px 0')}>
                <span style={st('display:flex;flex-direction:column;gap:1px;min-width:0')}>
                  <span style={st('font-size:15px;font-weight:500')}>{dy.t}</span>
                  <span style={st('font-size:13px;color:#4A4D6B')}>{dy.cl}</span>
                </span>
                <span style={st('flex:0 0 auto;font-size:15px;font-variant-numeric:tabular-nums')}>{dy.p}</span>
              </div>
            ))}
          </div>
        ))}
        {(v.docComptes || []).map((dz: any, i: number) => (
          <div key={i} style={st(dz.style)}>
            <span>{dz.k}</span>
            <span style={st('font-variant-numeric:tabular-nums')}>{dz.v}</span>
          </div>
        ))}
      </div>
      {v.docAVers ? (
        <div style={st('display:flex;flex-direction:column;gap:0;background:#FAF6EE;border:1px solid #E3DACB;border-radius:3px;padding:16px 18px 8px')}>
          <div style={st('font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#4A4D6B;padding-bottom:6px')}>Vos versements</div>
          {(v.docVersements || []).map((vs: any, i: number) => (
            <div key={i} style={st('display:flex;justify-content:space-between;align-items:baseline;gap:12px;border-top:1px solid #E3DACB;padding:10px 0')}>
              <span style={st('display:flex;flex-wrap:wrap;gap:0 12px;align-items:baseline;min-width:0')}>
                <span style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-size:22px;line-height:1.2;font-variant-numeric:lining-nums;white-space:nowrap;min-width:84px")}>{vs.d}</span>
                <span style={st('font-size:15px')}>{vs.t}</span>
              </span>
              <span style={st('flex:0 0 auto;font-size:16px;font-weight:500;font-variant-numeric:tabular-nums')}>{vs.p}</span>
            </div>
          ))}
          <div style={st('border-top:1px solid #E3DACB;padding:10px 0;font-size:14px;color:#4A4D6B')}>MTN, Moov, Celtiis, carte ou espèces</div>
        </div>
      ) : null}
      <div style={st('font-size:13px;line-height:1.5;color:#4A4D6B')}>{v.docCompris}</div>
      <div style={st('font-size:13px;color:#4A4D6B')}>Estimation, confirmée à la séance.</div>
    </div>
  );
}

/** Temps 5 : ses venues et ses versements, après le oui. */
function SonSuivi({ v }: Zone) {
  return (
    <div className="entre" style={st('display:flex;flex-direction:column;gap:18px')}>
      <div style={st('background:#1E2150;color:#F6F1E7;border-radius:3px;padding:26px 24px;display:flex;flex-direction:column;gap:20px')}>
        <div style={st('display:flex;flex-wrap:wrap;gap:8px 20px;justify-content:space-between;align-items:baseline')}>
          <div style={st('display:flex;flex-direction:column;gap:4px;min-width:0')}>
            <div style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:38px;line-height:1.1")}>{v.suiviNom}</div>
            <div style={st('font-size:14px;color:#D3D5E5')}>{v.suiviSous}</div>
          </div>
          <span style={st('font-size:14px;font-weight:500;color:#131532;background:#D6A06F;border-radius:2px;padding:4px 10px')}>{v.suiviEtat}</span>
        </div>
        <div style={st('display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:12px 24px')}>
          {(v.suiviChiffres || []).map((sc1: any, i: number) => (
            <div key={i} style={st('display:flex;flex-direction:column;gap:2px')}>
              <span style={st('font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#D3D5E5')}>{sc1.k}</span>
              <span style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:34px;line-height:1.1;font-variant-numeric:lining-nums tabular-nums;white-space:nowrap")}>{sc1.v}</span>
            </div>
          ))}
        </div>
        <div style={st('background:#3A3E73;border-radius:2px;height:6px')}>
          <div style={st(v.barreS)} />
        </div>
      </div>
      <div style={st('background:#FFFFFF;border:1px solid #E3DACB;border-top:2px solid #1E2150;border-radius:3px;padding:22px 10px 10px;display:flex;flex-direction:column;gap:14px')}>
        <div style={st('display:flex;flex-wrap:wrap;gap:10px 16px;justify-content:space-between;align-items:center;padding:0 14px')}>
          <div style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:32px;line-height:1.1")}>Ses venues, ses versements</div>
          <button type="button" onClick={v.defaire} style={st(v.sDefaire)}>Revenir d’un pas</button>
        </div>
        <div style={st('display:flex;flex-direction:column')}>
          {(v.suiviPas || []).map((su: any, i: number) => (
            <div key={i} style={st(su.sBloc)}>
              <div style={st(su.style)}>
                <div style={st('flex:0 0 96px;min-width:0;padding:16px 0')}>
                  <div style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-size:26px;line-height:1.2;font-variant-numeric:lining-nums;white-space:nowrap")}>{su.date}</div>
                  <div style={st('font-size:13px;line-height:1.35;color:#4A4D6B')}>{su.sous}</div>
                  {su.aJour ? (
                    <button type="button" onClick={su.jour} style={st(su.sJour)} title="Ouvrir le rendez-vous de cette venue">{su.jourLabel}</button>
                  ) : null}
                </div>
                <div style={st('flex:0 0 11px;display:flex;flex-direction:column;align-items:center')}>
                  <span style={st(su.sPoint)} />
                  <span style={st(su.sFil)} />
                </div>
                <div style={st('flex:1 1 0;min-width:0;padding:16px 0;display:flex;flex-wrap:wrap;gap:8px 16px;justify-content:space-between;align-items:flex-start')}>
                  <div style={st('flex:1 1 150px;min-width:0;display:flex;flex-direction:column;gap:6px')}>
                    <div style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-size:26px;line-height:1.2")}>{su.titre}</div>
                    <div style={st(su.sPlus)}>
                      {(su.plus || []).map((suq: any, j: number) => (
                        <span key={j} style={st('font-size:14px;border:1px solid #E3DACB;border-radius:3px;padding:3px 10px;background:#FFFFFF')}>{suq.t}</span>
                      ))}
                    </div>
                    <div style={st(su.sNote)}>{su.note}</div>
                  </div>
                  <div style={st('flex:1 0 auto;display:flex;flex-direction:column;gap:6px;align-items:flex-end;text-align:right')}>
                    <span style={st(su.sPrix)}>{su.prix}</span>
                    <span style={st(su.sEtat)}>{su.etat}</span>
                    <span style={st(su.sPar)}>{su.par}</span>
                    {su.aBouton ? (
                      <button type="button" onClick={su.on} style={st(su.sBouton)}>{su.bouton}</button>
                    ) : null}
                  </div>
                </div>
              </div>
              {su.aCal ? (
                <div className="entre" style={st('margin:0 14px;border-top:1px solid #E3DACB;padding:14px 0 16px;display:flex;flex-direction:column;gap:10px')}>
                  <div style={st('display:flex;flex-wrap:wrap;gap:4px 16px;justify-content:space-between;align-items:baseline')}>
                    <span style={st('font-size:17px;font-weight:500')}>{su.calTitre}</span>
                    <button type="button" onClick={su.calFerme} style={st(su.sCalLien)}>Fermer</button>
                  </div>
                  {su.calVide ? <div style={st('font-size:14px;line-height:1.4;color:#4A4D6B')}>{su.calVide}</div> : null}
                  <div style={st(su.sCalJours)}>
                    {(su.calJours || []).map((cj: any, j: number) => (
                      <button key={j} type="button" onClick={cj.on} style={st(cj.style)}>{cj.t}</button>
                    ))}
                  </div>
                  {su.calDit ? <div style={st(su.sCalDit)}>{su.calDit}</div> : null}
                  <div style={st(su.sCalHeures)}>
                    {(su.calHeures || []).map((ch: any, j: number) => (
                      <button key={j} type="button" onClick={ch.on} style={st(ch.style)}>{ch.t}</button>
                    ))}
                  </div>
                  <button type="button" onClick={su.calOuvre} style={st(su.sCalLien)}>{su.calOuvreLabel}</button>
                </div>
              ) : null}
              {su.aPanneau ? (
                <div className="entre" style={st('margin:0 14px;border-top:1px solid #E3DACB;padding:16px 0 18px;display:flex;flex-direction:column;gap:14px')}>
                  <div style={st('display:flex;flex-wrap:wrap;gap:4px 16px;justify-content:space-between;align-items:baseline')}>
                    <span style={st('font-size:17px;font-weight:500')}>{v.panneau.titre}</span>
                    <span style={st(v.panneau.sCaisse)}>{v.panneau.caisse}</span>
                  </div>
                  <div style={st('display:flex;flex-wrap:wrap;gap:8px')}>
                    {(v.tuilesP || []).map((tp: any, j: number) => (
                      <button key={j} type="button" onClick={tp.on} style={st(tp.style)}>{tp.t}</button>
                    ))}
                  </div>
                  {v.aOptionsP ? (
                    <div style={st('display:grid;grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr));gap:8px')}>
                      {(v.optionsP || []).map((opm: any, j: number) => (
                        <button key={j} type="button" onClick={opm.on} style={st(opm.style)}>
                          <span>{opm.t}</span>
                          <span style={st(opm.sS)}>{opm.s}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                  <div style={st('display:flex;flex-wrap:wrap;gap:12px 20px;align-items:flex-end')}>
                    <label style={st('display:flex;flex-direction:column;gap:6px;font-size:15px;font-weight:500')}>
                      Montant
                      <span style={st('display:flex;gap:8px;align-items:center;font-size:18px;font-weight:400')}>
                        <input type="number" inputMode="numeric" min="0" step="500" value={v.panneau.montant ?? ''} onChange={v.panneau.onMontant} style={st('width:140px;text-align:right;font-variant-numeric:tabular-nums;font:inherit;font-size:18px;padding:6px 12px;min-height:52px;box-sizing:border-box;border:1px solid #1E2150;border-radius:3px;background:#FFFFFF;color:#131532')} />
                        F
                      </span>
                    </label>
                    {v.panneau.aRef ? (
                      <label style={st('flex:1 1 180px;min-width:0;display:flex;flex-direction:column;gap:6px;font-size:15px;font-weight:500')}>
                        Référence
                        <input type="text" value={v.panneau.ref ?? ''} onChange={v.panneau.onRef} autoComplete="off" style={st('width:100%;font-weight:400;font:inherit;font-size:18px;padding:6px 12px;min-height:52px;box-sizing:border-box;border:1px solid #1E2150;border-radius:3px;background:#FFFFFF;color:#131532')} />
                      </label>
                    ) : null}
                  </div>
                  <div style={st('font-size:15px;line-height:1.45')} aria-live="polite">{v.panneau.dit}</div>
                  <div style={st('display:flex;flex-wrap:wrap;gap:8px 10px')}>
                    <button type="button" onClick={v.panneau.payer} style={st(v.panneau.sPayer)}>{v.panneau.payerLabel}</button>
                    <button type="button" onClick={v.panneau.lien} style={st(v.panneau.sLien)}>{v.panneau.lienLabel}</button>
                    <button type="button" onClick={v.panneau.fermer} style={st('font:inherit;font-size:15px;font-weight:500;min-height:52px;padding:10px 14px;border:0;background:transparent;color:#131532;text-decoration:underline;text-underline-offset:3px')}>Fermer</button>
                  </div>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </div>
      <div style={st('display:grid;grid-template-columns:repeat(auto-fit,minmax(min(170px,100%),1fr));gap:12px')}>
        {(v.suiviOu || []).map((so: any, i: number) => (
          <div key={i} style={st('background:#FFFFFF;border:1px solid #E3DACB;border-radius:3px;padding:16px 18px;display:flex;flex-direction:column;gap:3px')}>
            <span style={st('font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#4A4D6B')}>{so.k}</span>
            <span style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-size:26px;line-height:1.2;font-variant-numeric:lining-nums")}>{so.t}</span>
            <span style={st('font-size:14px;color:#4A4D6B')}>{so.d}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Précédent, suivant, et ce qui manque pour avancer. */
function Avancer({ v }: Zone) {
  return (
    <div style={st('display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;justify-content:space-between')}>
      <button type="button" onClick={v.retour} style={st(v.retourStyle)}>Précédent</button>
      <div style={st('display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;justify-content:flex-end;min-width:0')}>
        <span style={st('font-size:14px;color:#4A4D6B')}>{v.suiteDit}</span>
        {v.t3 ? (
          <button type="button" onClick={v.envoyer} style={st(v.envoyerStyle)}>{v.envoyerLabel}</button>
        ) : null}
        <button type="button" onClick={v.suite} style={st(v.suiteStyle)}>{v.suiteLabel}</button>
      </div>
    </div>
  );
}

/** Le côté : Rubis, sa fiche, son histoire, le devis qui se construit, son téléphone. */
function LeCote({ v }: Zone) {
  return (
    <div style={st('flex:1 1 360px;min-width:0;display:flex;flex-direction:column;gap:16px')}>
      <div style={st('background:#FFFFFF;border:1px solid #E3DACB;border-top:2px solid #B97A4A;border-radius:3px;padding:14px 18px;display:flex;flex-direction:column;gap:4px')}>
        <div style={st('font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#7C4C2C')}>Rubis</div>
        <div style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-size:24px;line-height:1.2")} aria-live="polite">{v.rubis}</div>
      </div>
      {/* La nouvelle venue */}
      {v.aNouvelle ? (
        <div style={st('background:#FFFFFF;border:1px solid #E3DACB;border-top:2px solid #1E2150;border-radius:3px;padding:18px;display:flex;flex-direction:column;gap:12px')}>
          <div style={st('font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#4A4D6B')}>Sa fiche</div>
          <div style={st('display:flex;gap:8px')}>
            {(v.civilites || []).map((cv: any, i: number) => (
              <button key={i} type="button" onClick={cv.on} style={st(cv.style)}>{cv.t}</button>
            ))}
          </div>
          <label style={st('display:flex;flex-direction:column;gap:6px;font-size:14px;font-weight:500')}>
            Nom
            <input type="text" value={v.nomN ?? ''} onChange={v.onNomN} autoComplete="off" style={st('font:inherit;font-size:16px;font-weight:400;padding:10px 12px;box-sizing:border-box;width:100%;height:48px;border:1px solid #7B82AD;border-radius:3px;background:#FFFFFF;color:#131532')} />
          </label>
          <label style={st('display:flex;flex-direction:column;gap:6px;font-size:14px;font-weight:500')}>
            WhatsApp
            <input type="tel" value={v.telN ?? ''} onChange={v.onTelN} autoComplete="off" style={st('font:inherit;font-size:16px;font-weight:400;padding:10px 12px;box-sizing:border-box;width:100%;height:48px;border:1px solid #7B82AD;border-radius:3px;background:#FFFFFF;color:#131532')} />
          </label>
        </div>
      ) : null}
      {/* Son histoire */}
      {v.t0 ? (
        v.aHisto ? (
          <SonHistoire v={v} />
        ) : null
      ) : null}
      {/* Le panneau de la consultation */}
      {v.t1 ? (
        <div style={st('display:flex;gap:6px')}>
          {(v.onglets || []).map((og: any, i: number) => (
            <button key={i} type="button" onClick={og.on} style={st(og.style)}>
              <span>{og.t}</span>
              <span style={st(og.sN)}>{og.n}</span>
            </button>
          ))}
        </div>
      ) : null}
      {v.og0 ? (
        <LeDevisSeConstruit v={v} />
      ) : null}
      {v.og1 ? (
        <LeBilanSEcrit v={v} />
      ) : null}
      {/* Son téléphone */}
      {v.og2 ? (
        <SonTelephone v={v} />
      ) : null}
      {v.aEcrits ? (
        <div style={st('background:#FFFFFF;border:1px solid #E3DACB;border-radius:3px;padding:16px 18px;display:flex;flex-direction:column;gap:10px')}>
          <div style={st('font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#4A4D6B')}>Écrit dans le Trône</div>
          {(v.ecrits || []).map((ec: any, i: number) => (
            <div key={i} style={st('display:flex;gap:10px;font-size:14px;line-height:1.45')}>
              <span style={st('flex:0 0 104px;font-weight:500')}>{ec.k}</span>
              <span style={st('min-width:0')}>{ec.v}</span>
            </div>
          ))}
          {v.aPdfs ? (
            <div style={st('display:flex;gap:10px;font-size:14px;line-height:1.45')}>
              <span style={st('flex:0 0 104px;font-weight:500')}>En PDF</span>
              <div style={st('display:flex;flex-wrap:wrap;gap:6px;min-width:0')}>
                {(v.pdfs || []).map((pf: any, i: number) => (
                  <button key={i} type="button" onClick={pf.on} data-rubis-pdf="" style={st('font:inherit;font-size:13px;font-weight:500;min-height:44px;padding:6px 12px;border-radius:3px;border:1px solid #7B82AD;background:#FFFFFF;color:#131532')}>{pf.t}</button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Son histoire : ce que la Maison sait déjà d’elle. */
function SonHistoire({ v }: Zone) {
  return (
    <div className="entre" style={st('background:#FFFFFF;border:1px solid #E3DACB;border-top:2px solid #1E2150;border-radius:3px;padding:18px;display:flex;flex-direction:column;gap:16px')}>
      <div style={st('display:flex;justify-content:space-between;align-items:baseline;gap:8px')}>
        <span style={st('font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#4A4D6B')}>Son histoire</span>
        <span style={st('font-size:13px;color:#4A4D6B')}>{v.hist.depuis}</span>
      </div>
      <div style={st('display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px')}>
        {(v.hist.tuiles || []).map((ht: any, i: number) => (
          <div key={i} style={st('border:1px solid #E3DACB;border-radius:3px;padding:10px;display:flex;flex-direction:column;gap:2px')}>
            <span style={st('font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#4A4D6B')}>{ht.k}</span>
            <span style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-size:22px;line-height:1.1")}>{ht.v}</span>
          </div>
        ))}
      </div>
      {v.hist.aMois ? (
        <div style={st('display:flex;flex-direction:column;gap:4px')}>
          <div style={st('display:flex;gap:3px')}>
            {(v.hist.mois || []).map((hm: any, i: number) => (
              <span key={i} style={st(hm.style)} />
            ))}
          </div>
          <div style={st('font-size:12px;color:#4A4D6B')}>Ses venues, douze mois</div>
        </div>
      ) : null}
      {v.hist.aEvol ? (
        <div style={st('display:flex;flex-direction:column;gap:8px')}>
          <div style={st('font-size:14px;font-weight:500')}>Ses locks</div>
          <div style={st('display:flex;align-items:flex-end;gap:10px;min-height:100px')}>
            {(v.hist.barres || []).map((hb: any, i: number) => (
              <div key={i} style={st('flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;gap:4px')}>
                <span style={st('font-size:15px;font-weight:500;font-variant-numeric:tabular-nums')}>{hb.v}</span>
                <div style={st(hb.style)} />
                <span style={st('font-size:12px;color:#4A4D6B;text-align:center;line-height:1.3')}>{hb.q}</span>
                <span style={st('font-size:12px;color:#4A4D6B;text-align:center;line-height:1.3;min-height:16px')}>{hb.cm}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      {v.hist.aJauges ? (
        <div style={st('display:flex;flex-direction:column;gap:2px')}>
          <div style={st('font-size:14px;font-weight:500')}>{v.hist.jaugesTitre}</div>
          {(v.hist.jauges || []).map((hj: any, i: number) => (
            <div key={i} style={st('display:flex;justify-content:space-between;align-items:center;gap:12px;padding:6px 0')}>
              <span style={st('font-size:14px')}>{hj.k}</span>
              <span style={st('display:flex;gap:3px')}>
                {(hj.cases || []).map((hc: any, j: number) => (
                  <span key={j} style={st(hc.style)} />
                ))}
              </span>
            </div>
          ))}
        </div>
      ) : null}
      <div style={st('display:flex;flex-direction:column;gap:6px')}>
        {(v.hist.notes || []).map((hn: any, i: number) => (
          <div key={i} style={st('display:flex;gap:10px;font-size:14px;line-height:1.45')}>
            <span style={st('flex:0 0 104px;font-weight:500')}>{hn.k}</span>
            <span style={st('min-width:0')}>
              {hn.v}
              {hn.on ? (
                <>
                  {' · '}
                  <button type="button" onClick={hn.on} style={st('font:inherit;background:none;border:0;padding:0;color:#131532;text-decoration:underline;text-underline-offset:3px;cursor:pointer;min-height:0')}>
                    {hn.geste}
                  </button>
                </>
              ) : null}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Le devis qui se construit, colonne par colonne. */
function LeDevisSeConstruit({ v }: Zone) {
  return (
    <div style={st('background:#FFFFFF;border:1px solid #E3DACB;border-top:2px solid #1E2150;border-radius:3px;padding:16px 12px 14px 8px;display:flex;flex-direction:column;gap:8px')}>
      <div style={st('display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding-left:8px')}>
        <span style={st('font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#4A4D6B')}>Le devis se construit</span>
        <span style={st('font-size:13px;color:#4A4D6B')}>{v.dv.compte}</span>
      </div>
      {v.dv.plein ? (
        <div style={st('display:flex;flex-direction:column;gap:0')}>
          <div style={st('display:flex;gap:6px;align-items:flex-end;border-bottom:1px solid #1E2150;padding:0 6px 6px 8px')}>
            <span style={st('flex:1 1 auto;min-width:0')} />
            {(v.dv.cols || []).map((dk: any, i: number) => (
              <span key={i} style={st(dk.style)}>{dk.t}</span>
            ))}
          </div>
          {(v.dv.groupes || []).map((dg: any, i: number) => (
            <div key={i} style={st('display:flex;flex-direction:column;gap:0')}>
              <div style={st('font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#4A4D6B;padding:8px 0 2px 8px')}>{dg.titre}</div>
              {(dg.lignes || []).map((dl: any, j: number) => (
                <div key={j} style={st(dl.style)}>
                  <span style={st('flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:1px')}>
                    <span style={st('font-size:14px;font-weight:500;line-height:1.3')}>{dl.nom}</span>
                    <span style={st('font-size:12px;line-height:1.3;color:#4A4D6B')}>{dl.pq}</span>
                  </span>
                  {(dl.cells || []).map((dc2: any, k: number) => (
                    <span key={k} style={st(dc2.style)}>{dc2.t}</span>
                  ))}
                </div>
              ))}
            </div>
          ))}
          <div style={st('display:flex;gap:6px;align-items:flex-start;border-top:1px solid #1E2150;padding:8px 6px 0 8px;margin-top:4px')}>
            <span style={st('flex:1 1 auto;min-width:0;font-size:14px;font-weight:500')}>Total</span>
            {(v.dv.totaux || []).map((dt2: any, i: number) => (
              <span key={i} style={st(dt2.style)}>
                <span style={st(dt2.sT)}>{dt2.t}</span>
                <span style={st('font-size:12px;color:#4A4D6B')}>{dt2.ec}</span>
                <span style={st('font-size:12px;font-weight:500;color:#7C4C2C')}>{dt2.d}</span>
              </span>
            ))}
          </div>
          {v.dv.aRem ? (
            <div style={st('display:flex;flex-direction:column;gap:0')}>
              <div style={st('display:flex;gap:6px;align-items:flex-start;padding:6px 6px 6px 8px')}>
                <span style={st('flex:1 1 auto;min-width:0;font-size:14px;font-weight:500;color:#7C4C2C')}>{v.dv.remNom}</span>
                {(v.dv.remCells || []).map((rc: any, i: number) => (
                  <span key={i} style={st(rc.style)}>{rc.t}</span>
                ))}
              </div>
              <div style={st('display:flex;gap:6px;align-items:baseline;border-top:1px solid #1E2150;padding:8px 6px 0 8px')}>
                <span style={st('flex:1 1 auto;min-width:0;font-size:14px;font-weight:500')}>À payer</span>
                {(v.dv.nets || []).map((rn: any, i: number) => (
                  <span key={i} style={st(rn.style)}>{rn.t}</span>
                ))}
              </div>
            </div>
          ) : null}
          <div style={st('display:flex;flex-direction:column;gap:8px;border-top:1px solid #E3DACB;margin-top:12px;padding:12px 6px 4px 8px')}>
            <label style={st('display:flex;flex-direction:column;gap:6px;font-size:15px;font-weight:500')}>
              Remise ou code
              <span style={st('display:flex;gap:6px')}>
                <input type="text" value={v.remVal ?? ''} onChange={v.onRem} autoComplete="off" placeholder="10 %, 5 000 F ou un code" style={st('flex:1 1 auto;min-width:0;font:inherit;font-size:16px;font-weight:400;padding:10px 12px;box-sizing:border-box;height:48px;border:1px solid #7B82AD;border-radius:3px;background:#FFFFFF;color:#131532')} />
                <button type="button" onClick={v.remOff} style={st(v.sRemOff)}>Retirer</button>
              </span>
            </label>
            {v.aCode ? (
              <button type="button" onClick={v.codeOn} style={st('align-self:flex-start;font:inherit;font-size:14px;font-weight:500;min-height:44px;padding:6px 12px;border-radius:3px;border:1px dashed #B97A4A;background:#FFFFFF;color:#131532;text-align:left')}>{v.codeLabel}</button>
            ) : null}
            <div style={st(v.sRemDit)} aria-live="polite">{v.remDit}</div>
          </div>
        </div>
      ) : null}
      <div style={st(v.dv.sVide)}>{v.dv.vide}</div>
      <div style={st('padding-left:8px;display:flex;flex-direction:column;gap:8px')}>
        <div style={st(v.dv.sCompris)}>{v.dv.compris}</div>
        {v.dv.aAPrevoir ? (
          <div style={st('display:flex;flex-direction:column;gap:4px;border-top:1px solid #E3DACB;padding-top:8px')}>
            <div style={st('font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#4A4D6B')}>À prévoir · hors total</div>
            {(v.dv.aPrevoir || []).map((dp2: any, i: number) => (
              <div key={i} style={st('display:flex;justify-content:space-between;gap:10px;font-size:14px')}>
                <span style={st('min-width:0')}>{dp2.t}</span>
                <span style={st('flex:0 0 auto;color:#4A4D6B;font-variant-numeric:tabular-nums')}>{dp2.p}</span>
              </div>
            ))}
          </div>
        ) : null}
        <div style={st(v.sBudget)}>{v.budgetDit}</div>
      </div>
    </div>
  );
}

/** Le bilan qui s’écrit à chaque réponse. */
function LeBilanSEcrit({ v }: Zone) {
  return (
    <div style={st('background:#FFFFFF;border:1px solid #E3DACB;border-top:2px solid #1E2150;border-radius:3px;padding:16px 18px;display:flex;flex-direction:column;gap:12px')}>
      <div style={st('font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#4A4D6B')}>Le bilan s’écrit</div>
      {(v.bilanBlocs || []).map((bb: any, i: number) => (
        <div key={i} style={st('display:flex;flex-direction:column;gap:3px')}>
          <div style={st('font-size:13px;font-weight:500;color:#4A4D6B')}>{bb.titre}</div>
          {(bb.lignes || []).map((bx: any, j: number) => (
            <div key={j} style={st('font-size:15px;line-height:1.4')}>{bx.t}</div>
          ))}
        </div>
      ))}
      <div style={st('font-size:15px;color:#4A4D6B')}>{v.bilanVide}</div>
    </div>
  );
}

/** Son téléphone : ce qu’elle voit de son côté. */
function SonTelephone({ v }: Zone) {
  return (
    <div style={st('background:#1E2150;border-radius:4px;padding:14px;display:flex;flex-direction:column;gap:0')}>
      <div style={st('display:flex;justify-content:space-between;align-items:center;gap:8px;padding:4px 6px 12px;color:#D3D5E5;font-size:12px;letter-spacing:.12em;text-transform:uppercase')}>
        <span>Son téléphone</span>
        <span style={st('color:#D6A06F')}>{v.tel.etat}</span>
      </div>
      <div style={st('background:#F6F1E7;border-radius:3px;padding:18px 16px;min-height:300px;display:flex;flex-direction:column;gap:12px')}>
        <div style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-weight:300;font-size:28px;line-height:1.1")}>{v.tel.titre}</div>
        {(v.tel.lignes || []).map((tl: any, i: number) => (
          <div key={i} style={st('font-size:15px;line-height:1.45')}>{tl.t}</div>
        ))}
        {(v.tel.cartes || []).map((tc: any, i: number) => (
          <button key={i} type="button" onClick={tc.on} style={st(tc.style)}>
            <span style={st('display:flex;justify-content:space-between;align-items:baseline;gap:8px')}>
              <span style={st('font-size:13px;letter-spacing:.1em;text-transform:uppercase')}>{tc.nom}</span>
              <span style={st("font-family:'Cormorant Garamond','MND Fon',serif;font-size:24px;font-variant-numeric:tabular-nums")}>{tc.prix}</span>
            </span>
            <span style={st('font-size:13px;line-height:1.4;color:#4A4D6B')}>{tc.resume}</span>
          </button>
        ))}
        {v.aTelMoyens ? (
          <>
            <div style={st('display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px')}>
              {(v.telMoyens || []).map((tm: any, i: number) => (
                <button key={i} type="button" onClick={tm.on} style={st(tm.style)}>
                  <span style={st('font-size:15px;font-weight:500')}>{tm.t}</span>
                  <span style={st('font-size:14px;color:#4A4D6B;font-variant-numeric:tabular-nums')}>{tm.p}</span>
                </button>
              ))}
            </div>
            <div style={st('font-size:13px;color:#4A4D6B')}>Frais compris.</div>
          </>
        ) : null}
        {(v.tel.bulles || []).map((tb: any, i: number) => (
          <div key={i} style={st('align-self:flex-start;max-width:94%;background:#D3D5E5;border-radius:3px;padding:10px 12px')}>
            <div style={st('font-size:15px;line-height:1.45')}>{tb.texte}</div>
            <div style={st("margin-top:6px;font-family:'MND Fon','Cormorant Garamond',serif;font-size:14px;color:#4A4D6B")}><TexteFon texte={tb.signe} /></div>
          </div>
        ))}
        <div style={st('margin-top:auto;font-size:13px;color:#4A4D6B;line-height:1.4')}>{v.tel.pied}</div>
      </div>
    </div>
  );
}
