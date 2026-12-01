import { useEffect, useState } from 'react';
import { supabase } from '../../../../shared/supabase';
import { ligneDeLaPlace, type PlaceDeLaBase } from '../../../../shared/place-de-la-base-pur';

/* La ligne « Place de la base » de la carte Sauvegarde (1er décembre 2026,
   audit A2). Lue une fois à l'ouverture par `place_de_la_base()` (0263) :
   la direction seule reçoit le poids, un autre compte reçoit null et ne voit
   rien ; avant 0263 la fonction n'existe pas, la ligne se tait. À partir de
   400 Mo sur les 500 du plan gratuit, elle passe en rouge. */
export function LigneDeLaPlaceDeLaBase() {
  const [place, setPlace] = useState<PlaceDeLaBase | null>(null);

  useEffect(() => {
    if (!supabase) return;
    let vivant = true;
    void supabase.rpc('place_de_la_base').then(({ data, error }) => {
      if (!vivant || error) return;
      setPlace((data ?? null) as PlaceDeLaBase | null);
    });
    return () => { vivant = false; };
  }, []);

  const l = ligneDeLaPlace(place);
  if (!l) return null;
  return (
    <div className={l.alerte ? 'sys-row__sub is-alerte' : 'sys-row__sub'} style={{ marginTop: 8 }}>
      {l.texte}
    </div>
  );
}
