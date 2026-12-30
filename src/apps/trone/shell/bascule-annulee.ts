/* ══ LA BASCULE DU 1er JANVIER 2027 EST ANNULÉE — 30 décembre 2026 ══════════
   « Je ne veux plus ce changement. Annule toute augmentation de prix. On
   continue comme avant » (Yéman).

   Ce fichier remplace le lanceur qui, au premier démarrage du Trône le
   1er janvier, posait la carte de janvier, fermait treize formules et montrait
   les nouveautés. Rien ne la pose plus. Il reste un risque : un téléphone de
   l'équipe resté sur une copie d'avant ce jour a encore l'ancien lanceur, et
   tout compte de l'équipe écrit le catalogue. Donc :

   ① ce poste pose tout de suite la marque de l'ancien lanceur : s'il lui
     arrivait de rouvrir une vieille copie, elle se croirait déjà passée ;
   ② si un autre poste a posé la carte de janvier, elle se défait ici, avec
     les formules fermées et les masques de la vitrine. Une preuve est exigée
     (`carteDeJanvierPosee`) : un prix changé à la main ne se touche pas.

   Ce qu'un vieux poste aurait aussi écrit reste en place, sans dommage : les
   rendez-vous figés et les prix tenus le sont au prix d'aujourd'hui.

   Se rejoue à chaque démarrage : sans rien à défaire, il ne fait rien. Il
   s'arrête le 31 mars 2027, comme l'ancien lanceur. */
import { servicesStore, type Service } from '../../../shared/catalog';
import { plansStore, type Plan } from '../../../shared/abonnements';
import { vitrineConfigStore, type VitrineConfig } from '../../../shared/bridges';
import { quandTablePrete } from '../../../shared/sync';
import { supabase } from '../../../shared/supabase';
import { defaitLaCarteDeJanvier, remasqueLaGrille } from '../../../shared/nouvelle-grille-pur';
import { masquesDesFormules } from '../../../shared/formules-en-lunes-pur';
import { rouvreLesFormules } from '../../../shared/bascule-de-janvier-pur';
import { isoDuJour } from '../../../shared/offres-pur';

/** La marque de l'ANCIEN lanceur, telle quelle : c'est lui qui la lit. */
const MARQUE_DE_L_ANCIEN = 'mnd_bascule_de_janvier_2027_v1';
const FIN = Date.parse('2027-03-31T23:59:59+01:00');

/** Les masques rendus, sur la vitrine RELUE AU SERVEUR. Vrai si elle a été lue. */
const remasquee = async (): Promise<boolean> => {
  if (!supabase) return false;
  const { data, error } = await supabase.from('documents').select('data').eq('key', 'mnd_vitrine_config').maybeSingle();
  const cfgServeur = (data as { data?: VitrineConfig } | null)?.data;
  if (error || !cfgServeur || typeof cfgServeur !== 'object') return false;
  const avecServices = remasqueLaGrille(cfgServeur) ?? cfgServeur;
  const avecFormules = masquesDesFormules(avecServices, 'maintenant') ?? avecServices;
  if (avecFormules !== cfgServeur) vitrineConfigStore.set(avecFormules);
  return true;
};

/** À appeler une fois, au démarrage du Trône seulement. */
export function annuleLaBasculeDeJanvier(): void {
  try { localStorage.setItem(MARQUE_DE_L_ANCIEN, `annulee ${new Date().toISOString()}`); } catch { /* sans stockage : le reste suffit */ }
  if (!supabase || Date.now() > FIN) return;
  const sb = supabase;
  const pretes = { catalog_services: false, plans: false };
  let enCours = false;
  let vitrineARendre = false;
  const essaie = async () => {
    if (enCours || Object.values(pretes).some((v) => !v)) return;
    const carte = defaitLaCarteDeJanvier(servicesStore.get() as unknown as { id: string }[], isoDuJour(new Date()));
    const formules = rouvreLesFormules(plansStore.get());
    if (!carte && !formules && !vitrineARendre) return;
    enCours = true;
    try {
      if (!(await sb.auth.getSession()).data.session) return;
      if (carte) servicesStore.set(carte.services as unknown as Service[]);
      if (formules) plansStore.set(formules.plans as Plan[]);
      vitrineARendre = !(await remasquee());
      /* Le vieux poste démasque la vitrine juste APRÈS avoir posé sa carte :
         on la relit une minute plus tard, une fois qu'il a fini. */
      setTimeout(() => void remasquee(), 60_000);
    } finally { enCours = false; }
  };
  const relance = () => { setTimeout(() => void essaie(), 0); };
  servicesStore.subscribe(relance);
  plansStore.subscribe(relance);
  sb.auth.onAuthStateChange((evenement) => {
    if (evenement === 'SIGNED_IN' || evenement === 'INITIAL_SESSION' || evenement === 'TOKEN_REFRESHED') relance();
  });
  for (const t of Object.keys(pretes) as (keyof typeof pretes)[]) {
    quandTablePrete(t, () => { pretes[t] = true; void essaie(); });
  }
}
