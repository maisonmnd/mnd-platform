/* SIGNER UN PAPIER DU DOSSIER À L'ÉCRAN — 15 décembre 2026 (lot 2).

   La même fenêtre des deux côtés : la direction la montre et tend la
   tablette ; la personne l'ouvre plus tard depuis Mon espace (0289). Le
   texte vient de la pièce (`texte`, composé à la préparation) : aucun
   magasin privé n'est relu, et le PDF est le même quel que soit le chemin.
   Il porte sa signature au doigt, le sceau de la Maison et, si le
   Secrétariat la garde, la signature de la direction. La copie signée se
   range au dossier, partagée ; une pièce signée ne se remplace jamais. */
import { useState } from 'react';
import { Button, Field, Input, Modal, toast } from '../../../../../ds/components';
import { useBranch } from '../../../../../shared/branches';
import { deposeLaPiece, prendsLaPiece, retoucheRh } from '../../../../../shared/rh';
import type { PieceDuDossier, TexteAPreparer } from '../../../../../shared/rh-pur';
import { contratPdf } from '../../../../../shared/pdf';
import { signatureInvalide, type SignatureTracee } from '../../../../../shared/contrats';
import { maisonNom, maisonVille } from '../../../../../shared/identite';
import { SignatureAuDoigt } from '../../_contrat';

const dateFr = (iso: string): string => iso.slice(0, 10).split('-').reverse().join('/');

export default function SignerLaPiece({ personne, piece, texte, parLaDirection, onClose, onSignee }: {
  personne: { id: string; name: string; role?: string };
  piece: PieceDuDossier;
  /** Le texte à signer : celui de la pièce, ou recomposé par l'appelant
      pour une pièce d'avant le lot 2. */
  texte: TexteAPreparer;
  /** La direction tend la tablette ; la personne signe seule sinon. */
  parLaDirection: boolean;
  onClose: () => void;
  onSignee?: () => void;
}) {
  const { branch } = useBranch();
  const [trace, setTrace] = useState('');
  const [signePar, setSignePar] = useState(personne.name);
  const [occupe, setOccupe] = useState(false);
  const jour = new Date().toISOString().slice(0, 10);
  const projet: SignatureTracee = { at: jour, signePar, signature: trace, version: texte.version };
  const manque = signatureInvalide(projet, { pourAutrui: false });

  const signer = async () => {
    if (manque) { toast(manque); return; }
    setOccupe(true);
    try {
      const donnees = await contratPdf({
        houseName: maisonNom(), ville: branch.city, villeDuSiege: maisonVille(),
        titre: texte.titre, sousTitre: texte.sousTitre, entete: texte.entete, articles: texte.articles,
        signataire: signePar, qualiteSignataire: texte.qualiteSignataire ?? personne.role ?? 'Le membre de l’équipe', jourLisible: dateFr(jour),
        signature: trace, signatureMaison: texte.signatureMaison, pied: texte.pied,
        filename: texte.fichier, sortie: 'donnees',
      });
      const blob = await (await fetch(donnees)).blob();
      const fichier = new File([blob], texte.fichier, { type: 'application/pdf' });
      const pris = await prendsLaPiece(fichier);
      if (pris.erreur || !pris.fichier) throw new Error(pris.erreur ?? 'fichier');
      const r = await deposeLaPiece(personne.id, piece.id, true, pris.fichier);
      if (r.erreur || !r.fichier) throw new Error(r.erreur ?? 'dépôt');
      retoucheRh(piece, { fichier: r.fichier, le: jour });
      toast(parLaDirection ? 'Signé et rangé au dossier ; elle le lit dans son espace.' : 'Signé et rangé dans votre dossier. La direction le voit aussi.', 6000);
      onSignee?.();
      onClose();
    } catch (e) {
      toast(`Le papier n’a pas pu être rangé : ${e instanceof Error ? e.message : 'erreur'}.`, 7000);
    } finally { setOccupe(false); }
  };

  return (
    <Modal title={`${texte.titre} · ${personne.name}`} onClose={onClose} width={820}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ border: '1px solid var(--hairline)', borderRadius: 3, background: '#fff', color: '#222', padding: '14px 16px', maxHeight: '34vh', overflowY: 'auto', fontSize: 12.5, lineHeight: 1.65 }}>
          <div style={{ fontFamily: 'var(--font-serif)', fontSize: 19, color: 'var(--color-indigo)' }}>{texte.titre}</div>
          {texte.sousTitre && <div style={{ fontSize: 11.5, color: 'var(--copper-700)', marginBottom: 8 }}>{texte.sousTitre}</div>}
          {texte.entete.map((l, i) => <p key={i} style={{ margin: '0 0 6px' }}>{l}</p>)}
          {texte.articles.map((art) => (
            <div key={art.n} style={{ marginTop: 8 }}>
              <div style={{ fontWeight: 500 }}>Article {art.n} · {art.titre}</div>
              {art.lignes.map((l, i) => <p key={i} style={{ margin: '2px 0' }}>{l}</p>)}
            </div>
          ))}
          <p style={{ marginTop: 10 }}>Fait à {branch.city || maisonVille()}, le {dateFr(jour)}.</p>
        </div>
        <Field label="Signé par">
          <Input value={signePar} onChange={(e) => setSignePar(e.target.value)} />
        </Field>
        <SignatureAuDoigt trace={trace} onTrace={setTrace}
          titre={parLaDirection ? 'Sa signature · lui tendre la tablette' : 'Ma signature'}
          invite={parLaDirection ? 'Elle signe ici, au doigt.' : 'Signez ici, au doigt, après avoir lu.'} />
        <p className="mnd-muted" style={{ fontSize: 11.5 }}>
          Le papier porte le sceau de la Maison{texte.signatureMaison ? ` et la signature de ${texte.signatureMaison.nom}` : ''}. La copie signée se range au dossier{parLaDirection ? ' et se partage avec elle' : ''} ; elle ne se remplace jamais.
        </p>
        <div style={{ display: 'flex', gap: 10 }}>
          <Button variant="ghost" onClick={onClose} disabled={occupe}>Plus tard</Button>
          <Button variant="copper" style={{ flex: 1 }} onClick={() => void signer()} disabled={occupe || !!manque}>{occupe ? 'Rangement…' : 'Signer et garder au dossier'}</Button>
        </div>
      </div>
    </Modal>
  );
}
