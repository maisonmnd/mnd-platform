/* LES RÈGLES DU DEVIS — Rubis, lot 4c (18 décembre 2026).

   L'onglet « Les règles » de Demandes : ce que la consultation applique, dit
   court. Lecture seule. Les prix du cheveu se lisent au Catalogue, les frais
   aux Paramètres ; chaque règle dit où elle se change. Le contenu est celui de
   `reglesDuDevis` (shared/regles-du-devis-pur), éprouvé par verifie-rubis. */
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card } from '../../../../../ds/components';
import { PageHead } from '../../_ui';
import { useBranch } from '../../../../../shared/branches';
import { fmtMoney } from '../../../../../shared/currency';
import { useProducts, useServices } from '../../../../../shared/catalog';
import { useSettings } from '../../../../../shared/settings';
import { LIGNES_DES_FRAIS, tauxDeLaLigne, type ReglagesDesFrais } from '../../../../../shared/frais-des-moyens-pur';
import { reglesDuDevis } from '../../../../../shared/regles-du-devis-pur';
import { useEstDirection } from '../../_vie';

export default function LesRegles() {
  const { currency } = useBranch();
  const [services] = useServices();
  const [produits] = useProducts();
  const [reglages] = useSettings();
  const direction = useEstDirection();
  const navigate = useNavigate();

  const sections = useMemo(() => reglesDuDevis({
    fiches: services,
    produits,
    /* Ce que la cliente paie de plus : la Maison les ajoute, ou KkiaPay les ajoute lui-même. */
    frais: LIGNES_DES_FRAIS
      .filter((l) => l.groupe === 'maison' || l.groupe === 'kkiapay')
      .map((l) => ({ nom: l.nom, pct: tauxDeLaLigne(l.id, reglages as ReglagesDesFrais) })),
    argent: (xof) => fmtMoney(xof, currency),
  }), [services, produits, reglages, currency]);

  return (
    <div className="mnd-rise" data-regles-du-devis="">
      <PageHead
        eyebrow="Consultation · Rubis"
        title="Les règles du devis."
        sub="Ce que la consultation applique. Les prix viennent du Catalogue, les frais des Paramètres."
        actions={direction ? <Button variant="ghost" onClick={() => navigate('/catalogue')}>Ouvrir le Catalogue</Button> : undefined}
      />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16, marginTop: 8 }}>
        {sections.map((s) => (
          <Card key={s.id} filet="indigo" style={{ padding: '18px 20px' }}>
            <div data-regle={s.id}>
              <h3 className="mnd-serif" style={{ fontSize: 24, margin: '0 0 10px', color: 'var(--ink)' }}>{s.titre}</h3>
              {s.prix && (
                <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 10 }}>
                  <tbody>
                    {s.prix.map((p) => (
                      <tr key={p.quoi} data-prix-du-cheveu={p.source} style={{ borderBottom: '1px solid var(--hairline)' }}>
                        <td style={{ padding: '8px 0', fontSize: 15 }}>{p.quoi}</td>
                        <td className="num" style={{ padding: '8px 0', fontSize: 15, fontWeight: 500, textAlign: 'right', whiteSpace: 'nowrap' }}>{p.prix}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {s.lignes.map((l) => (
                <p key={l} style={{ margin: '0 0 6px', fontSize: 15, lineHeight: 1.5 }}>{l}</p>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
