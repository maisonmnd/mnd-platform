import { useEffect, useState } from 'react';
import { supabase } from '../../../../shared/supabase';
import {
  NOTE_DE_LA_DERNIERE, NOTE_DE_LA_TENTATIVE, TABLE_DES_NOTES_DE_SAUVEGARDE,
  ligneDeLaSauvegardeHors, type NoteDeSauvegarde,
} from '../../../../shared/sauvegarde-hors-pur';

/* La ligne « Dernière sauvegarde hors de Supabase » de la carte Sauvegarde
   (26 novembre 2026). Lue une fois à l'ouverture, direction seulement (la
   RLS de 0261) : un compte qui ne la lit pas ne voit rien, plutôt qu'un
   faux « aucune ». */
export function LigneDeLaSauvegardeHors() {
  const [notes, setNotes] = useState<{ derniere: NoteDeSauvegarde | null; tentative: NoteDeSauvegarde | null } | null>(null);

  useEffect(() => {
    if (!supabase) return;
    let vivant = true;
    void supabase
      .from(TABLE_DES_NOTES_DE_SAUVEGARDE)
      .select('id, data')
      .in('id', [NOTE_DE_LA_DERNIERE, NOTE_DE_LA_TENTATIVE])
      .then(({ data, error }) => {
        if (!vivant || error) return;
        const par = new Map((data ?? []).map((l) => [String(l.id), (l.data ?? null) as NoteDeSauvegarde | null]));
        setNotes({ derniere: par.get(NOTE_DE_LA_DERNIERE) ?? null, tentative: par.get(NOTE_DE_LA_TENTATIVE) ?? null });
      });
    return () => { vivant = false; };
  }, []);

  if (!notes) return null;
  const l = ligneDeLaSauvegardeHors(notes.derniere, notes.tentative, Date.now());
  return (
    <div className="sys-row__sub" style={{ marginTop: 8, ...(l.enRetard ? { color: '#8f3b30' } : {}) }}>
      {l.texte}
    </div>
  );
}
