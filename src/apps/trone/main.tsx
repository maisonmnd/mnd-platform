/* LA PAUSE D'ABORD (20 novembre 2026) : avant tout magasin, voir arme-la-pause. */
import './arme-la-pause';
import '../../shared/preload-guard';
/* La mise à jour automatique (2 août) — branchée le 14 : sans cet import,
   une app installée ne voyait jamais un déploiement. */
import '../../shared/version';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createHashRouter, Navigate, RouterProvider, useLocation } from 'react-router-dom';
import './trone.css';
import Shell from './shell/Shell';
import { ErreurDEcran } from './shell/ErreurDEcran';
import { NAV } from './routes/index';
import { AuthGate } from './auth/AuthGate';
import { applyPendingReplace } from './backup';
import { migreLEmployeurDeLEquipe, migreLaRaisonDeLaMaison, migreLeNomDeLaBranche, migreLeNomDeLaMaison } from '../../shared/identite';
import { registerSW } from '../../shared/push';
import { migreLesFormulesAZero } from '../../shared/abonnements';
import { migreLaNouvelleGrille } from '../../shared/nouvelle-grille';
import { migreLesFormulesEnLunes } from '../../shared/formules-en-lunes';
import { annuleLaBasculeDeJanvier } from './shell/bascule-annulee';
import { ongletEnPause, prendsLaMain } from '../../shared/onglet-actif';
import { OngletEnPause } from './shell/OngletEnPause';

/* L'APPLICATION RESTE SUR LE TÉLÉPHONE (4 octobre 2026, « hors ligne », temps 2) :
   le service s'enregistre dès l'ouverture, pas seulement quand on règle les
   notifications. C'est lui qui ouvre l'application sans réseau. */
void registerSW();

/* L'ANCIENNE ADRESSE, AVANT LA PORTE — 15 décembre 2026. La redirection du
   routeur (`VersPerle`) ne joue qu'une fois la personne connectée : pendant
   « Vérification de vos accès… » et à l'écran de connexion, l'adresse disait
   encore `#/gerard` (une alerte déjà partie, un favori). Elle se corrige ici,
   avant la porte, sans entrée nouvelle dans l'historique. */
{
  const ancre = window.location.hash;
  const reste = ancre.slice('#/gerard'.length);
  if (ancre.startsWith('#/gerard') && (reste === '' || reste.startsWith('?') || reste.startsWith('/'))) {
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}#/perle${reste}`);
  }
}

/* UN SEUL ONGLET TIENT LA MAIN — 20 novembre 2026 (le choix « A » de Yéman,
   `shared/onglet-actif.ts`). Cet onglet la prend, et l'onglet du Trône déjà
   ouvert se met en pause. Un onglet rechargé EN PAUSE ne la prend pas, ne
   migre rien et n'affiche que « Le Trône est ouvert dans un autre onglet ». */
const enPause = ongletEnPause();
if (!enPause) prendsLaMain(document.body.dataset.surface || 'trone');

if (!enPause) {

/* LE NOM DE LA MAISON, corrigé une fois — 23 septembre 2026. Déclenchée ici,
   dans le seul Trône : le module d'identité est partagé par sept
   applications, et une migration des données de la Maison n'a rien à faire
   dans le navigateur d'une cliente. Elle expire fin 2026. */
migreLeNomDeLaMaison();
migreLeNomDeLaBranche();
/* LE REGISTRE DE LA MAISON — 10 octobre 2026. La raison stockée qui dit
   encore ACIA 1 passe au registre de Maison MND.
   Une fois, depuis le Trône seul, morte fin 2026. Les mentions du
   Secrétariat, elles, se corrigent à l'ouverture du Secrétariat : charger
   ici sa table, signatures comprises, alourdirait chaque démarrage. */
migreLaRaisonDeLaMaison();
/* L'EMPLOYEUR DE L'ÉQUIPE — 13 octobre 2026 (« plus d'ACIA 1 »). L'employeur
   stocké passe à son tour à Maison MND : règlement intérieur, lettres du prêt
   et pièces d'employeur du Secrétariat suivent. Les pièces déjà signées
   gardent leur entité. */
migreLEmployeurDeLEquipe();
/* LES SIX FORMULES À 0 F — 10 octobre 2026 (la genèse des prix, « Fermer
   aujourd'hui ») : fermées à la vente une fois, depuis le Trône seul, jamais
   effacées ; leurs contrats en cours les lisent toujours. */
migreLesFormulesAZero();
/* LA NOUVELLE GRILLE — 10 octobre 2026 (« construis ») : la phase
   « maintenant » de la genèse des prix (noms, archives, baisses, nouveautés au
   comptoir), une fois, depuis le Trône seul. Voir shared/nouvelle-grille. */
migreLaNouvelleGrille();
/* LES SEPT FORMULES EN LUNES — 10 octobre 2026 (lot 2) : nées une fois,
   au comptoir pour le pilote, masquées de Ma Couronne. */
migreLesFormulesEnLunes();
/* LA BASCULE DU 1er JANVIER 2027 EST ANNULÉE (30 décembre 2026, « annule toute
   augmentation de prix ») : plus rien ne la lance, et ce qu'un poste resté sur
   l'ancienne version poserait se défait ici. */
annuleLaBasculeDeJanvier();

// « Remplacer la Maison » : après le redémarrage à blanc, appliquer le fichier en
// attente sur les magasins vides AVANT le premier rendu (la synchro poussera au serveur).
applyPendingReplace();
}

/* L'ANCIENNE ADRESSE DES CONVERSATIONS — 15 décembre 2026 (« Pourquoi dans
   l'adresse je vois gerard ? Il faut me changer cela de façon définitive »,
   Yéman). L'écran vit à `/perle` ; `/gerard` (les alertes déjà parties, les
   liens gardés, les favoris) y mène, ses paramètres compris, sans laisser
   l'ancienne adresse dans l'historique. */
function VersPerle() {
  const { search } = useLocation();
  return <Navigate to={`/perle${search}`} replace />;
}

const router = createHashRouter([
  {
    path: '/',
    element: <Shell />,
    children: [
      ...NAV.flatMap((g) =>
        g.items.map((it) => ({
          path: it.path === '/' ? undefined : it.path.slice(1),
          index: it.path === '/',
          element: <it.Component />,
          /* Un écran qui ne s'ouvre pas le dit, la barre reste (4 oct. 2026). */
          errorElement: <ErreurDEcran />,
        }))),
      /* `/aujourdhui` (l'adresse que nomme `VERS.aujourdhui`, 1er décembre
         2026) est `/`, l'entrée de tous. */
      { path: 'aujourdhui', element: <Navigate to="/" replace /> },
      { path: 'gerard', element: <VersPerle /> },
      /* UNE ADRESSE INCONNUE RAMÈNE À L'ENTRÉE — 5 novembre 2026 : une ancre
         suivie comme une page (« #le-mois ») ou un vieux lien montrait la
         page d'erreur brute du routeur, « Unexpected Application Error ».
         Depuis le 1er décembre 2026, l'entrée est Aujourd'hui. */
      { path: '*', element: <Navigate to="/" replace /> },
    ] as never[],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {enPause ? (
      <OngletEnPause />
    ) : (
      <AuthGate>
        <RouterProvider router={router} />
      </AuthGate>
    )}
  </StrictMode>
);
