import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Field, Input, Modal, Select, toast } from '../../../../ds/components';
import { useBranch } from '../../../../shared/branches';
import { fmtMoney } from '../../../../shared/currency';
import { normName } from '../../../../shared/text';
import { uid } from '../../../../shared/store';
import { autoriserLaPurge } from '../../../../shared/sync';
import { appointmentsStore, estampilleLesPoses, useAppointments, type Appointment } from '../../../../shared/agenda';
import { clientsStore, ensureInitiePersona, useClients, type Client } from '../../../../shared/clients';
import { useCategories, useProducts, useServices, type Service } from '../../../../shared/catalog';
import { cashboxesStore, invoicesStore, useCashboxes, useInvoices } from '../../../../shared/finance';
import { emettreLaPieceDuRituelRegle, restituerAvoir } from './actions';
import {
  litLesLignes, datesDeLaCadence, apercuDeLaSerie, caisseDeLaReprise, marqueDeLaSerie,
  habitudesParTete, seriesPosees, RYTHMES_REPRISE, foisDansLAnnee,
  remiseEstVide, remiseQuiSApplique, netApresRemise, remiseAGarderSurLaLigne,
  prixDeLaReprise, type LigneLue, type Remise,
} from '../../../../shared/serie';
import {
  tauxPermis, useModelBands, useBandSets, pricingOf, prixDansPanier, prixDeBase,
  remiseGestePct, isPersonalized,
} from '../../../../shared/pricing';
import { ChampDeDate, ClientPicker, frJourAn, frShortAn, nomDuSoinDit, todayISO, useServicesById } from './_shared';
import { OptionsPrestations } from '../_ui';
import { useEstDirection } from '../_vie';
import { refusAvantDEffacer } from '../../../../shared/effacement-de-la-direction-pur';

/* ══ LA SAISIE EN SÉRIE — 5 septembre 2026 (maquette validée) ═══════

   « Je veux saisir tous mes RDV en 2025. Un système facile pour remplir des
   RDV in bulk » puis « écrire plusieurs têtes pour un mois précis, il faudra
   trouver la solution » (Yéman).

   TROIS FAÇONS, SELON CE QU'ON A EN MAIN :
   ① LA CADENCE — une tête régulière. On décrit son rythme, le Trône déroule.
   ② LA LISTE — une tête, des dates sans rythme. On les tape, il les lit.
   ③ LE MOIS — plusieurs têtes, un mois. On tape « 14/02 Stephanie », le nom
      sur la ligne désigne la tête et son rituel habituel suit.

   RIEN NE S'ÉCRIT AVANT QU'ON AIT VU. C'est la relecture qui protège, pas le
   code : le jour de la semaine s'affiche à côté de chaque date, et si le
   cahier dit samedi quand l'écran dit vendredi, l'erreur saute aux yeux.

   ET TOUT PORTE SA MARQUE. Une saisie en masse sans marche arrière n'est pas
   un outil, c'est un pari : chaque série se retire d'un geste. */

type Mode = 'cadence' | 'liste' | 'mois' | 'retrait';

type Ligne = {
  cle: string;
  iso?: string;
  heure: string;
  brut: string;
  client?: Client;
  services: Service[];
  /** LE PRIX PLEIN : ce qu'elle a réglé la dernière fois pour ce rituel, à
      défaut son prix d'aujourd'hui, à défaut celui tapé à la main. C'est lui
      qui s'inscrit sur le rituel ; la remise se pose à côté, jamais dedans. */
  prixXof: number;
  /** Il vient de son carnet, pas du catalogue. L'écran le dit : deux lignes
      qui ne portent pas le même montant doivent pouvoir s'expliquer. */
  duPasse?: boolean;
  /** Celle qui s'applique vraiment : la sienne si elle en porte une, celle de
      la série sinon. */
  remise: Remise;
  /** Ce qui entre en caisse. */
  netXof: number;
  dejaAuCarnet: boolean;
  cochee: boolean;
  /** Le nom tape sur la ligne, quand aucune tete ne lui repond : c'est lui
      qu'on propose de creer. */
  nom?: string;
  /** Deux tetes portent ce nom. On ne cree PAS une troisieme : on ne choisit
      pas a la place de la Maison, et on ne double pas une fiche non plus. */
  ambigu?: boolean;
  /** LA DATE QUE LA CADENCE AVAIT PROPOSEE, avant que la main la corrige.
      C'est elle qui sert de cle a la correction : le rythme redonne toujours
      la meme suite, donc la meme cle, et la correction survit a un aller-retour
      d'onglet. */
  origine?: string;
};

export function SerieModal({ onClose }: { onClose: () => void }) {
  const { branch, currency } = useBranch();
  /* 50 % et 100 % : la direction seulement (10 octobre 2026). */
  const estDirection = useEstDirection();
  const [clients] = useClients();
  const [services] = useServices();
  const [tousLesRituels] = useAppointments();
  /* Les rituels de CETTE maison — pour le garde du doublon et pour retrouver
     le rituel habituel de chaque tête. */
  const appts = useMemo(() => tousLesRituels.filter((a) => a.branchId === branch.id), [tousLesRituels, branch.id]);
  const byId = useServicesById();
  const [caisses] = useCashboxes();
  /* CE QU'IL FAUT POUR CONNAÎTRE LE PRIX D'UNE TÊTE : son calibre vit dans les
     bandes, le barème de chaque atelier dans les jeux, l'héritage des familles
     dans les catégories, et la Gamme d'un forfait dans les produits. */
  const [bands] = useModelBands();
  const [sets] = useBandSets();
  const [cats] = useCategories();
  const [produitsGamme] = useProducts();

  const [mode, setMode] = useState<Mode>('cadence');
  const [annee, setAnnee] = useState(String(new Date().getFullYear() - 1));
  const [clientId, setClientId] = useState('');
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [maitre, setMaitre] = useState(branch.masters[0] ?? '');
  const [heure, setHeure] = useState('11:00');
  const [depart, setDepart] = useState('');
  const [semaines, setSemaines] = useState(8);
  const [jusqu, setJusqu] = useState('');
  const [colle, setColle] = useState('');
  const [retire, setRetire] = useState<Set<string>>(new Set());
  const [prixParLigne, setPrixParLigne] = useState<Record<string, number>>({});
  /* ══ LA REMISE DE LA REPRISE — 6 septembre 2026 ════════════════════
     « Je dois gérer les remises en même temps sur la saisie en série pour que
     le montant soit correct dès ce fichier, avant de poser les RDV » (Yéman).

     TAPER LE PRIX REMISÉ NE SUFFISAIT PAS. 40 000 dans la case d'un rituel qui
     en vaut 50 000 pose le bon montant, mais l'histoire retient un rituel à
     40 000 F : personne ne saura jamais que la Maison en a offert dix mille.
     Sur une année reprise, c'est la générosité entière qui disparaît.

     LA SÉRIE PORTE LE GESTE, LA LIGNE LE RATTRAPE. Une année se remise presque
     toujours du même taux ; le poser douze fois serait douze occasions de se
     tromper. La remise d'une ligne REMPLACE celle de la série — cumuler ferait
     20 % sur 20 % sans que rien ne le dise. */
  const [remiseSerie, setRemiseSerie] = useState<Remise>({});
  const [remiseParLigne, setRemiseParLigne] = useState<Record<string, Remise>>({});
  const poseLaRemise = (cle: string, r: Remise | undefined) => setRemiseParLigne((prev) => {
    const n = { ...prev };
    if (r === undefined) delete n[cle]; else n[cle] = r;
    return n;
  });
  /* ══ LA REMISE D'UNE SEULE VENUE — 6 septembre 2026 ════════════════
     « La remise de la cadence oui, mais aussi la remise individuelle selon le
     RDV » (Yéman).

     ELLE PART DE CELLE DE LA SÉRIE. Retrancher 5 000 F sur une venue quand
     l'année est à 20 % ne veut pas dire « oublie les 20 % » : la ligne reprend
     le taux de la série et ajoute son geste. Repartir de zéro ferait perdre
     silencieusement le pourcentage sur cette venue-là.

     ET ELLE Y RETOMBE quand elle redevient identique. Sans ça, une ligne
     touchée puis remise comme les autres cesserait de suivre la série : changer
     le taux de l'année laisserait cette venue-là derrière, sans un mot. */
  const remiseDeLigne = (cle: string, r: Remise) =>
    poseLaRemise(cle, remiseAGarderSurLaLigne(remiseSerie, r));
  /* ══ LES DATES DE LA CADENCE SE CORRIGENT — 5 septembre 2026 ═══════
     « Dans la cadence possibilite de modifier les dates predefinies » (Yeman).

     UN RYTHME EST UNE APPROXIMATION, PAS UN COMPTE RENDU. Toutes les huit
     semaines donne le bon squelette d'une annee, mais elle est venue le jeudi
     au lieu du mercredi, elle a saute une fois, elle est revenue plus tot avant
     une fete. Sans correction il fallait renoncer a la cadence et retaper les
     douze dates a la main : l'outil ne servait plus a rien des la premiere
     exception.

     LA CLE EST LA DATE PROPOSEE, jamais la date corrigee : sinon la cle
     changerait a chaque frappe et la correction se perdrait sous les doigts. */
  const [datesCorrigees, setDatesCorrigees] = useState<Record<string, string>>({});
  const [heuresCorrigees, setHeuresCorrigees] = useState<Record<string, string>>({});
  /* LES DATES QU'ON RETIRE. Un rythme est une approximation : elle a saute une
     venue, elle etait en voyage en aout. Decocher ne suffisait pas — sur une
     ligne sans prestation, la case n'existe meme pas, et la date restait la,
     rouge, sans moyen de s'en debarrasser. */
  const [datesRetirees, setDatesRetirees] = useState<string[]>([]);
  /* ══ LE RITUEL D'UNE SEULE LIGNE — 5 septembre 2026 ════════════════
     « Modification ou selection individuelle des services par ligne dans
     plusieurs tetes » (Yeman).

     L'HABITUDE EST UN BON DEFAUT, PAS UNE LOI. Elle a fait une couleur ce
     jour-la, elle a ajoute un soin avant une fete, elle est venue pour un
     shampoing seul. Sans ce reglage il fallait sortir la ligne de la serie et
     la ressaisir a la main : une exception par mois suffisait a rendre le mode
     inutilisable.

     La cle est celle de la ligne. Retaper la ligne la change, et le choix
     retombe sur l'habitude — c'est juste : ce n'est plus la meme venue. */
  const [rituelParLigne, setRituelParLigne] = useState<Record<string, string[]>>({});
  const [ligneOuverte, setLigneOuverte] = useState('');

  /* CHANGER LE RITUEL D'UNE LIGNE EFFACE SON PRIX CORRIGE : le montant tape a
     la main valait pour l'ancienne composition. Le garder ferait payer une
     couleur au tarif d'un shampoing, sans que rien ne le dise. */
  const poseLeRituel = (cle: string, ids: string[]) => {
    setRituelParLigne((prev) => ({ ...prev, [cle]: ids }));
    setPrixParLigne((prev) => {
      if (!(cle in prev)) return prev;
      const n = { ...prev };
      delete n[cle];
      return n;
    });
  };

  /* CHANGER DE RYTHME REBAT TOUTE LA SUITE : les corrections et les retraits
     designaient des dates qui n'existent plus. Les garder ferait disparaitre
     en silence une date de la NOUVELLE suite qui tomberait par hasard sur une
     ancienne retiree — un rituel manquant que personne ne verrait. */
  useEffect(() => {
    setDatesCorrigees({});
    setHeuresCorrigees({});
    setDatesRetirees([]);
  }, [depart, semaines, jusqu]);

  /* ══ RIEN NE SE TRAINE D'UNE TETE A L'AUTRE — 5 septembre 2026 ════
     « Quand je change de client je dois avoir tout qui revient vide. Do not
     carry the same values from one client to the other. Meme chose quand je
     change de cadence a liste » (Yeman).

     UN RITUEL QUI SURVIT A SA TETE EST UN PIEGE. L'ecran a l'air rempli
     correctement : le nom est le bon, la composition est plausible, et l'on
     pose douze rituels de la voisine sur une autre tete. Aucune alerte ne peut
     rattraper cela, parce que rien n'est faux au sens du code.

     L'ANNEE ET LE MAITRE RESTENT : ils cadrent la seance de saisie entiere, pas
     une tete. Les retaper a chaque changement serait sa propre punition. */
  const videLaComposition = () => {
    setServiceIds([]);
    setColle('');
    setDepart('');
    setJusqu('');
    setDatesCorrigees({});
    setHeuresCorrigees({});
    setDatesRetirees([]);
    setPrixParLigne({});
    setRetire(new Set());
    setRituelParLigne({});
    setLigneOuverte('');
  };

  useEffect(() => { videLaComposition(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [clientId]);

  /* RELIRE LES SERIES POSEES N'EFFACE RIEN : cet onglet ne compose pas, il
     regarde. Vider en le quittant ferait perdre une saisie en cours pour un
     simple coup d'oeil. */
  const modePrecedent = useRef<Mode>(mode);
  useEffect(() => {
    const avant = modePrecedent.current;
    modePrecedent.current = mode;
    if (avant === mode || avant === 'retrait' || mode === 'retrait') return;
    videLaComposition();
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [mode]);

  const videLaCadence = () => {
    setDepart('');
    setJusqu('');
    setDatesCorrigees({});
    setHeuresCorrigees({});
    setDatesRetirees([]);
    setPrixParLigne({});
    setRetire(new Set());
  };
  /* LE RETRAIT SE CONFIRME DANS LA PAGE, en deux temps. `window.confirm` se
     tait quand le navigateur bloque les dialogues, et le bouton passait pour
     mort : c'est ce qui était arrivé à « Écarter », dans Accès & personnel. */
  const [aRetirer, setARetirer] = useState('');

  const tete = clients.find((c) => c.id === clientId);
  const an = Math.max(2000, Math.min(2100, parseInt(annee, 10) || new Date().getFullYear()));

  /* CE QUE CHAQUE TÊTE FAIT D'HABITUDE — lu dans le carnet, jamais deviné.
     Il sert deux fois : à MONTRER ses rituels avant qu'on choisisse (le
     catalogue compte des dizaines de lignes, et la voisine de celle qu'on
     cherche se clique vite), et à faire tenir le mode « le mois », où l'on tape
     un jour et un nom et où le rituel suit tout seul. */
  const habitudes = useMemo(() => habitudesParTete(appts), [appts]);
  const siennes = tete ? (habitudes.get(tete.id) ?? []) : [];
  /* La signature du rituel en cours, pour reconnaître celle qui est déjà
     posée : deux prestations dans un autre ordre sont le même rituel. */
  const cleCourante = [...serviceIds].sort().join('+');

  const prestationsDe = (ids: string[]): Service[] =>
    ids.map((id) => byId.get(id)).filter((s): s is Service => !!s);

  /* ══ LE PRIX DE LA TÊTE, PAS CELUI DE LA VITRINE — 6 septembre 2026 ══
     « C'est quoi les prix que je vois en saisie du carnet ? Ce n'est pas
     juste. Que se passe-t-il ? » (Yéman).

     CETTE MODALE SOMMAIT `s.priceXof`, LE PRIX AFFICHÉ AU CATALOGUE. Or aucun
     écran du Trône ne facture à ce prix-là : le comptoir, la modale du
     rendez-vous et la Caisse passent tous par `pricingOf` puis
     `prixDansPanier`, qui appliquent, dans cet ordre, le prix convenu avec
     elle, son calibre et le barème de l'atelier, sa longueur travaillée, son
     Juste Prix, et les gestes offerts quand deux prestations s'appellent.

     Un prix de vitrine est une FOURCHETTE — « à partir de ». S'en servir pour
     poser cinquante rituels réglés écrit cinquante montants que la Maison n'a
     jamais encaissés, et le chiffre de l'année s'en trouve faux dans les deux
     sens : trop haut sur les têtes à prix convenu, trop bas sur les grands
     calibres.

     LE MÊME JUGE QUE LE RENDEZ-VOUS, DONC, jusqu'à l'interrupteur : sans
     calibre, sans coefficient et sans prix convenu, la tête n'est pas
     personnalisée et l'on retombe sur le prix de base diminué des gestes,
     exactement comme au fauteuil.

     L'arbitrage du 5 septembre tient : c'est le prix D'AUJOURD'HUI, figé à la
     pose, et corrigible ligne à ligne dans l'aperçu. */
  const prixDe = (svs: Service[], tete?: Client): number => {
    if (svs.length === 0) return 0;
    const p = pricingOf(tete, bands, sets, cats);
    const sienne = isPersonalized(p);
    return svs.reduce((n, sv) => n + Math.max(0, sienne
      ? prixDansPanier(sv, p, svs, services, produitsGamme)
      : Math.round(prixDeBase(sv, p) * (1 - remiseGestePct(sv, p, svs) / 100))), 0);
  };

  const lignes: Ligne[] = useMemo(() => {
    const fait = (l: { iso?: string; heure?: string; brut: string }, c: Client | undefined, svs: Service[], cleForcee?: string): Ligne => {
      const cle = cleForcee ?? `${l.iso ?? l.brut}-${c?.id ?? ''}`;
      /* L'EXCEPTION DE CETTE LIGNE PASSE AVANT TOUT : avant l'habitude de la
         tete, avant le rituel commun. C'est le geste le plus precis, il gagne. */
      const propres = rituelParLigne[cle];
      const retenus = propres ? prestationsDe(propres) : svs;
      /* ══ UNE ANNÉE PASSÉE SE REPREND À CE QU'ELLE A COÛTÉ ═══════════
         « Ce n'est pas juste » (Yéman), 6 septembre 2026, deuxième arbitrage.

         LES TARIFS DE 2025 N'ÉTAIENT PAS CEUX DE 2026. Reprendre une année au
         catalogue du jour gonfle son chiffre, et fausse la seule chose qu'une
         reprise sert à faire : comparer une année à l'autre. Or le Trône
         connaît déjà le montant exact — il l'affiche dans « Ce qu'elle fait
         d'habitude ».

         C'EST LE PRIX FIGÉ DU RITUEL, donc le PLEIN d'avant remise : le
         reprendre comme plein et lui appliquer la remise de la série ne compte
         donc rien deux fois.

         À DÉFAUT SEULEMENT, SON PRIX D'AUJOURD'HUI. Un rituel jamais fait, ou
         dont le montant n'a jamais été figé, n'a pas d'histoire à reprendre. */
      const cleDuRituel = [...retenus.map((sv) => sv.id)].sort().join('+');
      const habituee = c ? (habitudes.get(c.id) ?? []).find((h) => h.cle === cleDuRituel) : undefined;
      /* ZÉRO N'EST PAS UN PRIX RETROUVÉ : un rituel offert ne dit rien de ce
         que celui-ci vaut. */
      const { xof: plein, duPasse } = prixDeLaReprise({
        tape: prixParLigne[cle],
        jadis: habituee?.dernierPrixXof,
        aujourdhui: prixDe(retenus, c),
      });
      const remise = remiseQuiSApplique(remiseSerie, remiseParLigne[cle]);
      return {
        cle, iso: l.iso, heure: l.heure ?? heure, brut: l.brut,
        client: c, services: retenus,
        prixXof: plein,
        duPasse,
        remise,
        netXof: netApresRemise(plein, remise),
        dejaAuCarnet: false,
        cochee: !retire.has(cle),
      };
    };

    /* L'onglet du retrait ne compose rien : il relit ce qui est déjà posé. */
    if (mode === 'retrait') return [];

    if (mode === 'cadence') {
      if (!depart || !tete) return [];
      const svs = prestationsDe(serviceIds);
      const dates = datesDeLaCadence({
        departIso: depart, semaines, jusquIso: jusqu || `${an}-12-31`,
      }).filter((d) => !datesRetirees.includes(d));
      /* La correction de la main passe AVANT le garde du doublon : c'est la
         date corrigee qui doit etre confrontee au carnet, pas celle que le
         rythme avait proposee. */
      const proposees = new Map(dates.map((d) => [datesCorrigees[d] ?? d, d] as const));
      const vus = apercuDeLaSerie({
        dates: dates.map((d) => ({ iso: datesCorrigees[d] ?? d, heure: heuresCorrigees[d] })),
        clientId: tete.id, heureParDefaut: heure, dejaPoses: appts,
      });
      return vus.map((v) => ({
        ...fait({ iso: v.iso, heure: v.heure, brut: v.iso }, tete, svs),
        dejaAuCarnet: v.dejaAuCarnet,
        origine: proposees.get(v.iso) ?? v.iso,
      }));
    }

    if (mode === 'liste') {
      if (!tete) return [];
      const svs = prestationsDe(serviceIds);
      const lues = litLesLignes(colle, an);
      const bonnes = lues.filter((l): l is LigneLue & { iso: string } => !!l.iso);
      const vus = apercuDeLaSerie({
        dates: bonnes.map((l) => ({ iso: l.iso, heure: l.heure })),
        clientId: tete.id, heureParDefaut: heure, dejaPoses: appts,
      });
      const parIso = new Map(vus.map((v) => [v.iso, v] as const));
      return lues.map((l) => {
        const v = l.iso ? parIso.get(l.iso) : undefined;
        return { ...fait({ iso: l.iso, heure: v?.heure ?? l.heure, brut: l.brut }, tete, svs), dejaAuCarnet: v?.dejaAuCarnet ?? false };
      });
    }

    /* ③ LE MOIS — le nom est SUR la ligne. On le reconnaît comme la recherche
       du carnet : sans accent, sans casse, sur le nom entier ou son début. Un
       nom qui désigne deux têtes n'en désigne aucune : on ne choisit pas à la
       place de la Maison. */
    const lues = litLesLignes(colle, an);
    return lues.map((l) => {
      const nom = normName(l.reste ?? '');
      const candidats = nom === '' ? [] : clients.filter((c) => c.branchId === branch.id && !c.archived)
        .filter((c) => normName(c.name).includes(nom));
      const c = candidats.length === 1 ? candidats[0] : undefined;
      const ids = c ? (habitudes.get(c.id)?.[0]?.serviceIds ?? serviceIds) : serviceIds;
      const svs = prestationsDe(ids);
      const dejaLa = !!c && !!l.iso && appts.some((a) => a.clientId === c.id && a.date === l.iso && a.status !== 'annulé');
      const base = fait({ iso: l.iso, heure: l.heure, brut: l.brut }, c, svs, `${l.iso ?? l.brut}-${c?.id ?? 'x'}`);
      return {
        ...base,
        dejaAuCarnet: dejaLa,
        /* Le nom TAPE, pas le nom aplati : c'est celui-la qu'on inscrira sur
           la fiche si la Maison demande de la creer. */
        nom: (l.reste ?? '').trim() || undefined,
        ambigu: candidats.length > 1,
      };
    });
  }, [mode, depart, semaines, jusqu, colle, an, heure, tete, serviceIds, appts, clients, byId, retire,
    prixParLigne, habitudes, branch.id, datesCorrigees, heuresCorrigees, datesRetirees, rituelParLigne,
    remiseSerie, remiseParLigne, services, bands, sets, cats, produitsGamme]);

  const posables = lignes.filter((l) => l.iso && l.client && l.services.length > 0 && !l.dejaAuCarnet && l.cochee);
  /* LE TOTAL EST LE NET : c'est lui qui entre en caisse. Le plein et ce qui a
     été consenti se disent à côté — une remise qu'on ne voit pas au moment de
     poser est une remise qu'on découvre en fin d'année. */
  const total = posables.reduce((n, l) => n + l.netXof, 0);
  const totalPlein = posables.reduce((n, l) => n + l.prixXof, 0);
  const offert = Math.max(0, totalPlein - total);
  const caisse = caisseDeLaReprise(an);

  /* ══ CREER UNE TETE DEPUIS LA SAISIE — 5 septembre 2026 ═══════════
     « Permets-moi de creer un client depuis ici » (Yeman).

     REPRENDRE UNE ANNEE FAIT REMONTER DES TETES QUI NE SONT PAS AU CARNET :
     celles qui ne sont plus venues, celles qui n'ont jamais ete inscrites.
     Sortir de la saisie, ouvrir Clientes, creer, revenir, retrouver sa ligne —
     trois fois de suite et l'on abandonne l'annee.

     ON NE DOUBLE JAMAIS UNE FICHE. Si le nom repond deja a une tete, on rend
     CELLE-LA plutot que d'en ouvrir une seconde : c'est la lecon de la Jade en
     double, le 14 aout.

     SA DATE D'ENTREE EST CELLE DE SON PREMIER RITUEL CONNU, pas aujourd'hui.
     Une tete creee en reprenant 2025 est cliente depuis 2025 ; la dater
     d'aujourd'hui ferait d'elle une nouvelle venue dans tous les comptes. */
  const creeUneTete = (nomBrut: string, premierIso?: string): Client | null => {
    const nom = nomBrut.trim().replace(/\s+/g, ' ');
    if (nom === '') return null;
    const plat = normName(nom);
    const deja = clients.find((c) => c.branchId === branch.id && !c.archived && normName(c.name) === plat);
    if (deja) return deja;
    const c: Client = {
      id: `cl-${uid()}`,
      branchId: branch.id,
      name: nom,
      phone: '',
      /* SA VILLE NE SE DEVINE PAS — 6 septembre 2026, comme partout ailleurs
         désormais : une tête ouverte en reprenant une année n'habite pas plus
         le quartier du salon qu'une autre. */
      city: '',
      persona: ensureInitiePersona(),
      since: premierIso ?? todayISO(),
      segments: [],
      priceCoef: 1,
      loyaltyPoints: 0,
    };
    clientsStore.set((prev) => [...prev, c]);
    return c;
  };

  /* LES NOMS QUI NE REPONDENT A PERSONNE, dans l'ordre du temps, avec la date
     de leur premiere venue. Un nom ambigu n'y entre PAS : deux tetes le
     portent deja, en creer une troisieme serait le contraire de ce qu'il
     faut. */
  const tetesManquantes = useMemo(() => {
    const par = new Map<string, { nom: string; premierIso?: string }>();
    for (const l of lignes) {
      if (l.client || l.ambigu || !l.nom) continue;
      const cle = normName(l.nom);
      const vue = par.get(cle);
      if (!vue) { par.set(cle, { nom: l.nom, premierIso: l.iso }); continue; }
      if (l.iso && (!vue.premierIso || l.iso < vue.premierIso)) vue.premierIso = l.iso;
    }
    return [...par.values()];
  }, [lignes]);

  const creeLesManquantes = () => {
    let n = 0;
    for (const t of tetesManquantes) if (creeUneTete(t.nom, t.premierIso)) n += 1;
    toast(n > 1 ? `${n} tetes ouvertes au carnet.` : 'La tete est ouverte au carnet.');
  };

  /* Le petit formulaire d'une tete neuve, pour les modes a une seule tete. */
  const [nouvelleTete, setNouvelleTete] = useState('');
  const [ouvreLaTete, setOuvreLaTete] = useState(false);
  const poseLaNouvelleTete = () => {
    const c = creeUneTete(nouvelleTete);
    if (!c) return;
    setClientId(c.id);
    setNouvelleTete('');
    setOuvreLaTete(false);
    toast(`${c.name} est au carnet.`);
  };

  const basculer = (cle: string) => setRetire((prev) => {
    const n = new Set(prev);
    if (n.has(cle)) n.delete(cle); else n.add(cle);
    return n;
  });

  const poser = () => {
    if (posables.length === 0) { toast('Rien à poser.'); return; }
    /* LA CAISSE DE LA REPRISE, garantie avant d'écrire. Verser une année dans
       la Caisse Principale ferait un solde qui ne correspond à aucun billet
       compté : l'argent de 2025 est entré, il n'est plus dans le tiroir. */
    if (!caisses.some((b) => b.branchId === branch.id && b.name === caisse)) {
      cashboxesStore.set((prev) => [...prev, {
        id: `cb-reprise-${an}-${branch.id}`, branchId: branch.id, name: caisse,
        sub: 'Reprise d’historique', glyph: '↺', openingXof: 0,
      }]);
    }
    const serie = uid();
    const neufs: Appointment[] = posables.map((l) => ({
      id: `ap-${uid()}`,
      branchId: branch.id,
      clientId: l.client!.id,
      clientName: l.client!.name,
      serviceIds: l.services.map((s) => s.id),
      date: l.iso!,
      time: l.heure,
      master: maitre,
      status: 'honoré',
      source: 'trone',
      /* HONORÉ ET RÉGLÉ LE JOUR MÊME, en espèces — arbitrage du 5 septembre.
         « Tout comme réglé puis rouvrir les quelques exceptions » : poser tout
         comme impayé obligerait à ouvrir cinquante rituels au lieu de trois. */
      /* LE PLEIN SUR LE RITUEL, LA REMISE À CÔTÉ, LE NET EN CAISSE. Écrire le
         net dans `priceXof` poserait le bon montant et effacerait le geste :
         le Bilan ne saurait plus dire ce que la Maison a offert cette
         année-là, et la moyenne par rituel s'effondrerait sans raison. */
      priceXof: l.prixXof,
      ...(l.remise.pct && l.remise.pct > 0 ? { discountPct: Math.round(l.remise.pct) } : {}),
      ...(l.remise.xof && l.remise.xof > 0 ? { discountXof: Math.round(l.remise.xof) } : {}),
      paidXof: l.netXof,
      /* UN RITUEL ENTIÈREMENT OFFERT NE PORTE PAS DE RÈGLEMENT : un versement
         de zéro franc dans la caisse est une ligne qui ne correspond à aucun
         billet, et elle se relit comme un impayé réglé. */
      payments: l.netXof > 0 ? [{
        id: `pm-${uid()}`, amountXof: l.netXof, date: l.iso!,
        method: 'Espèces', cashbox: caisse, note: marqueDeLaSerie(serie),
      }] : [],
      note: `Reprise ${an}`,
    } as unknown as Appointment));
    appointmentsStore.set((prev) => [...prev, ...estampilleLesPoses(neufs)]);
    /* ══ LA PIÈCE NAÎT AVEC LE RITUEL — 7 septembre 2026 ═════════════
       « La saisie en série doit créer des versements qui vivent en
       encaissement réel, pas seulement sur le rendez-vous » (Yéman). Un
       versement sans pièce était invisible du registre jusqu'à hier, et il a
       fallu deux SQL et un bouton de rattrapage pour réparer 2025. Le même
       chemin que partout (`emettreLaPieceDuRituelRegle`) : la facture naît
       soldée, datée du jour du rituel, et le versement monte dessus avec sa
       caisse. UN RITUEL OFFERT N'ÉMET RIEN : sans versement, il n'y a pas
       d'encaissement à attester, et cinquante pièces à zéro seraient du bruit. */
    let pieces = 0;
    for (const a of appointmentsStore.get()) {
      if (!neufs.some((n) => n.id === a.id)) continue;
      if (!(a.payments ?? []).some((v) => v.amountXof > 0)) continue;
      if (emettreLaPieceDuRituelRegle(a, byId, branch.id).ok) pieces += 1;
    }
    toast(`${neufs.length} rituels posés · ${pieces} pièce${pieces > 1 ? 's' : ''} émise${pieces > 1 ? 's' : ''} · ${fmtMoney(total, currency)} dans « ${caisse} ».`);
    onClose();
  };

  const teteDuMois = mode === 'mois';
  const enRetrait = mode === 'retrait';

  /* ══ LA MARCHE ARRIÈRE ═══════════════════════════════════════════════
     Poser trente rituels d'un geste et devoir les retirer un par un serait pire
     que de ne rien avoir posé : on renoncerait à la reprise plutôt que de
     risquer une erreur. */
  const [piecesDuRegistre] = useInvoices();
  const series = useMemo(() => seriesPosees(appts, piecesDuRegistre), [appts, piecesDuRegistre]);

  const retirerLaSerie = (marque: string) => {
    const s = series.find((x) => x.marque === marque);
    if (!s || s.retirables.length === 0) { setARetirer(''); return; }
    /* LA BASE LE GARDE (0264, A4) : une série posée il y a plus de trente minutes se retire par la direction. */
    const refusA4 = refusAvantDEffacer(estDirection, 'appointments', appts.filter((a) => s.retirables.includes(a.id)), Date.now());
    if (refusA4) { toast(refusA4); setARetirer(''); return; }
    const partent = new Set(s.retirables);
    /* Un lot VOULU : les rendez-vous sont une table précieuse, la synchro
       refuse d'en effacer plus de trois d'un coup sans cette déclaration. */
    if (partent.size > 0) autoriserLaPurge('appointments');
    appointmentsStore.set((prev) => prev.filter((a) => !partent.has(a.id)));
    /* LES PIÈCES DE LA SÉRIE PARTENT AVEC ELLE : les laisser ferait des
       factures numérotées qui ne désignent plus rien — exactement ce que la
       règle « facture émise = retenue » voulait empêcher. Ne partent que
       celles dont TOUS les versements portent la marque, jugé dans
       `seriesPosees`, jamais ici. */
    if (s.piecesRetirables.length > 0) {
      const piecesQuiPartent = new Set(s.piecesRetirables);
      for (const id of piecesQuiPartent) restituerAvoir(id);
      invoicesStore.set((prev) => prev.filter((i) => !piecesQuiPartent.has(i.id)));
    }
    setARetirer('');
    toast(s.retenus.length > 0
      ? `${partent.size} rituels retirés · ${s.retenus.length} gardés.`
      : `${partent.size} rituels retirés.`);
  };

  return (
    <Modal title="Saisir en série" onClose={onClose} width={960}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', gap: 18, borderBottom: '1px solid var(--hairline)' }}>
          {([
            ['cadence', 'La cadence'],
            ['liste', 'La liste de dates'],
            ['mois', 'Plusieurs têtes, un mois'],
            ['retrait', `Les séries posées${series.length > 0 ? ` · ${series.length}` : ''}`],
          ] as [Mode, string][]).map(([k, mot]) => (
            <button
              key={k}
              type="button"
              onClick={() => setMode(k)}
              style={{
                background: 'none', border: 'none', padding: '0 0 9px', cursor: 'pointer', font: 'inherit',
                fontSize: 11, letterSpacing: '.14em', textTransform: 'uppercase',
                color: mode === k ? 'var(--color-indigo)' : 'var(--ink-soft)',
                borderBottom: mode === k ? '2px solid var(--color-copper)' : '2px solid transparent',
                fontWeight: mode === k ? 500 : 400,
              }}
            >
              {mot}
            </button>
          ))}
        </div>

        {!enRetrait && (<>
        <div className="tr-grid tr-grid--3" style={{ gap: 10 }}>
          <Field label="L’année saisie">
            <Input inputMode="numeric" value={annee} onChange={(e) => setAnnee(e.target.value.replace(/[^0-9]/g, ''))} />
          </Field>
          {!teteDuMois && (
            <Field label="La tête">
              {ouvreLaTete ? (
                <div style={{ display: 'flex', gap: 6 }}>
                  <Input
                    autoFocus
                    value={nouvelleTete}
                    placeholder="Son nom"
                    aria-label="Le nom de la nouvelle tête"
                    onChange={(e) => setNouvelleTete(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') { e.preventDefault(); poseLaNouvelleTete(); }
                      if (e.key === 'Escape') { setOuvreLaTete(false); setNouvelleTete(''); }
                    }}
                  />
                  <Button variant="copper" style={{ flex: 'none' }} disabled={nouvelleTete.trim() === ''} onClick={poseLaNouvelleTete}>
                    Ouvrir
                  </Button>
                </div>
              ) : (
                <ClientPicker value={clientId} onChange={setClientId} />
              )}
              <button
                type="button"
                onClick={() => { setOuvreLaTete((v) => !v); setNouvelleTete(''); }}
                style={{
                  marginTop: 5, cursor: 'pointer', background: 'none', border: 'none', padding: 0, font: 'inherit',
                  fontSize: 11, fontWeight: 600, color: 'var(--copper-700)',
                }}
              >
                {ouvreLaTete ? 'Chercher au carnet' : '+ Une tête qui n’y est pas'}
              </button>
            </Field>
          )}
          <Field label="Le maître">
            <Select value={maitre} onChange={(e) => setMaitre(e.target.value)}>
              {branch.masters.map((m) => <option key={m} value={m}>{m}</option>)}
            </Select>
          </Field>
          <Field label={teteDuMois ? 'Rituel par défaut, si elle n’en a pas' : 'Le rituel'}>
            <Select
              value=""
              onChange={(e) => { if (e.target.value) setServiceIds((p) => [...p, e.target.value]); }}
            >
              <option value="">+ Ajouter une prestation…</option>
              <OptionsPrestations services={services} exclure={(sv) => serviceIds.includes(sv.id)} />
            </Select>
          </Field>
        </div>

        {/* ══ CE QU'ELLE FAIT D'HABITUDE ══════════════════════════════════
            Le carnet sait déjà : chercher dans un catalogue de dizaines de
            lignes ce qu'elle prend chaque fois, cinquante fois de suite, c'est
            là qu'on clique la prestation voisine. On MONTRE, la Maison
            choisit : un rituel posé tout seul serait un rituel que personne
            n'a regardé. */}
        {!teteDuMois && tete && (
          <div style={{
            border: '1px solid var(--hairline)', borderRadius: 3, padding: '10px 12px',
            background: 'var(--surface-2, #FAF8F5)', marginTop: -4,
          }}>
            <div style={{
              fontSize: 9.5, letterSpacing: '.14em', textTransform: 'uppercase',
              color: 'var(--ink-soft)', fontWeight: 500, marginBottom: 8,
            }}>
              Ce qu’elle fait d’habitude
            </div>
            {siennes.length === 0 ? (
              <div className="mnd-muted" style={{ fontSize: 11.5, lineHeight: 1.55 }}>
                Aucun rituel honoré à son nom pour l’instant. Choisissez au catalogue,
                ci-dessus.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {siennes.map((h) => {
                  const svs = prestationsDe(h.serviceIds);
                  if (svs.length === 0) return null;
                  const posee = h.cle === cleCourante;
                  return (
                    <button
                      key={h.cle}
                      type="button"
                      onClick={() => setServiceIds(h.serviceIds)}
                      style={{
                        display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap',
                        textAlign: 'left', font: 'inherit', cursor: 'pointer',
                        padding: '7px 10px', borderRadius: 3,
                        background: posee ? 'var(--color-copper-08, rgba(176,110,48,.09))' : 'var(--surface, #FFF)',
                        border: `1px solid ${posee ? 'var(--color-copper)' : 'var(--hairline)'}`,
                      }}
                    >
                      <span style={{ fontSize: 12.5, color: 'var(--ink)' }}>
                        {svs.map(nomDuSoinDit).join(' + ')}
                      </span>
                      <span className="mnd-muted" style={{ fontSize: 11 }}>
                        {h.fois} fois · dernière le {frJourAn(h.dernierIso)}
                        {/* CE QU'ELLE A RÉGLÉ LA DERNIÈRE FOIS : quand un tarif
                            a bougé depuis, c'est le chiffre le plus proche de
                            la vérité. Il ne s'applique pas tout seul — le prix
                            reste celui du catalogue, corrigible ligne à ligne
                            dans l'aperçu. */}
                        {typeof h.dernierPrixXof === 'number' && h.dernierPrixXof > 0
                          && ` · réglé ${fmtMoney(h.dernierPrixXof, currency)}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {serviceIds.length > 0 && (
          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', alignItems: 'center', marginTop: -4 }}>
            <span style={{
              fontSize: 9.5, letterSpacing: '.14em', textTransform: 'uppercase',
              color: 'var(--ink-soft)', fontWeight: 500,
            }}>
              {teteDuMois ? 'Par défaut' : 'Le rituel posé'}
            </span>
            {prestationsDe(serviceIds).map((s) => (
              <button key={s.id} type="button" className="tre-chip is-on"
                onClick={() => setServiceIds((p) => p.filter((x) => x !== s.id))}>
                {s.name} ✕
              </button>
            ))}
          </div>
        )}

        {mode === 'cadence' && (
          <div className="tr-grid tr-grid--4" style={{ gap: 10 }}>
            <Field label="Première venue">
              <ChampDeDate value={depart} onChange={setDepart} anneeParDefaut={an} ariaLabel="Sa premiere venue" />
            </Field>
            <Field label="Rythme">
              <Select value={String(semaines)} onChange={(e) => setSemaines(Number(e.target.value))}>
                {RYTHMES_REPRISE.map((s) => {
                  const fois = foisDansLAnnee(s);
                  return (
                    <option key={s} value={s}>
                      {s} semaines{fois ? ` · ${fois} fois l’an` : ''}
                    </option>
                  );
                })}
              </Select>
            </Field>
            <Field label="Heure">
              <Input type="time" value={heure} onChange={(e) => setHeure(e.target.value)} />
            </Field>
            <Field label="Jusqu’au">
              <ChampDeDate value={jusqu || `${an}-12-31`} onChange={setJusqu} anneeParDefaut={an} ariaLabel="La derniere venue" />
            </Field>
          </div>
        )}

        {mode === 'cadence' && (depart !== '' || datesRetirees.length > 0) && (
          <div style={{ display: 'flex', gap: 12, alignItems: 'baseline', flexWrap: 'wrap', marginTop: -6 }}>
            <button
              type="button"
              onClick={videLaCadence}
              style={{
                cursor: 'pointer', background: 'none', border: 'none', padding: 0, font: 'inherit',
                fontSize: 11, fontWeight: 600, color: 'var(--copper-700)',
              }}
            >
              Vider la cadence
            </button>
            {datesRetirees.length > 0 && (
              <span className="mnd-muted" style={{ fontSize: 11.5 }}>
                {datesRetirees.length} venue{datesRetirees.length > 1 ? 's' : ''} retirée{datesRetirees.length > 1 ? 's' : ''}.{' '}
                <button
                  type="button"
                  onClick={() => setDatesRetirees([])}
                  style={{
                    cursor: 'pointer', background: 'none', border: 'none', padding: 0, font: 'inherit',
                    fontSize: 11.5, fontWeight: 600, color: 'var(--copper-700)', textDecoration: 'underline',
                  }}
                >
                  Les rendre
                </button>
              </span>
            )}
          </div>
        )}

        {mode !== 'cadence' && (
          <Field label={teteDuMois
            ? 'Une venue par ligne · le jour, puis le nom · « 14/02 09:00 Stephanie »'
            : 'Une date par ligne · l’heure si vous l’avez'}>
            <textarea
              className="mnd-input"
              value={colle}
              onChange={(e) => setColle(e.target.value)}
              style={{ minHeight: 130, lineHeight: 1.9, fontFamily: 'var(--font-sans)' }}
            />
            <div className="mnd-muted" style={{ fontSize: 11, marginTop: 5, lineHeight: 1.55 }}>
              Sans année, {an}. Sans heure, {heure}.
              {' '}Se lisent : 14/02/2025 · 14-02-25 · 14 février · 14 févr. 2025 · 14/02, et l’heure
              en 09:00, 9h ou 9h30.
              {teteDuMois && ' Le nom peut être avant ou après la date, et son rituel habituel suit.'}
            </div>
          </Field>
        )}

        {/* LES TÊTES QUI MANQUENT S'OUVRENT ENSEMBLE — reprendre une année fait
            remonter des têtes qui ne sont pas au carnet : celles qui ne sont
            plus venues, celles qui n'ont jamais été inscrites. Trois noms,
            trois allers-retours vers Clientes, et l'on renonce à l'année. */}
        {!enRetrait && tetesManquantes.length > 0 && (
          <div
            style={{
              display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap',
              border: '1px solid var(--copper-300)', borderLeft: '3px solid var(--color-copper)',
              borderRadius: 3, background: 'var(--copper-50, #F9EFE7)', padding: '10px 12px',
            }}
          >
            <span style={{ fontSize: 12.5, color: 'var(--color-indigo)', lineHeight: 1.5 }}>
              {tetesManquantes.length === 1
                ? <>« {tetesManquantes[0].nom} » n’est pas au carnet.</>
                : <>{tetesManquantes.length} têtes ne sont pas au carnet : {tetesManquantes.map((t) => t.nom).join(' · ')}.</>}
            </span>
            <Button variant="ghost" style={{ flex: 'none', marginLeft: 'auto' }} onClick={creeLesManquantes}>
              Ouvrir {tetesManquantes.length > 1 ? `les ${tetesManquantes.length} fiches` : 'sa fiche'}
            </Button>
          </div>
        )}

        {/* ══ LA REMISE DE LA SÉRIE — 6 septembre 2026 ════════════════════
            « Je dois gérer les remises en même temps sur la saisie en série
            pour que le montant soit correct dès ce fichier » (Yéman).

            UN TAUX POSÉ UNE FOIS VAUT POUR L'ANNÉE. Le reposer sur chacune des
            douze venues serait douze occasions de se tromper, et l'écart ne se
            verrait qu'au moment où les chiffres ne tombent plus.

            CE QUI EST OFFERT S'AFFICHE ICI, en francs, avant que rien ne soit
            écrit. Une remise qu'on ne voit pas au moment de poser est une
            remise qu'on découvre en fin d'année. */}
        {lignes.length > 0 && (
          <div
            style={{
              display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
              border: '1px solid var(--hairline)', borderRadius: 3, padding: '9px 12px',
            }}
          >
            <span style={{ fontSize: 9.5, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--ink-soft)', fontWeight: 500 }}>
              La remise de la série
            </span>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              {[0, ...tauxPermis(estDirection)].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  className={`tre-chip ${(remiseSerie.pct ?? 0) === pct ? 'is-on' : ''}`}
                  onClick={() => setRemiseSerie((r) => ({ ...r, pct }))}
                >
                  {pct === 0 ? 'Aucune' : `${pct} %`}
                </button>
              ))}
            </div>
            {/* PUIS LES FRANCS. Le pourcentage d'abord, les francs ensuite,
                comme au comptoir : une seule règle s'apprend. */}
            <Input
              inputMode="numeric"
              value={remiseSerie.xof ? String(remiseSerie.xof) : ''}
              onChange={(e) => {
                const v = Math.max(0, parseInt(e.target.value.replace(/[^0-9]/g, ''), 10) || 0);
                setRemiseSerie((r) => ({ ...r, xof: v }));
              }}
              placeholder="puis − F"
              aria-label="Remise en francs sur toute la série"
              style={{ width: 104, textAlign: 'right', padding: '4px 8px', fontSize: 12 }}
            />
            {offert > 0 && (
              <span style={{ marginLeft: 'auto', fontSize: 12.5, color: 'var(--copper-700)' }}>
                <b>{fmtMoney(offert, currency)}</b> offerts
              </span>
            )}
          </div>
        )}

        {/* ══ L'APERÇU — rien ne s'écrit avant qu'on ait vu ═══════════════ */}
        {lignes.length > 0 && (
          <div style={{ border: '1px solid var(--hairline)', borderRadius: 3, maxHeight: '38vh', overflowY: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
              <tbody>
                <tr>
                  <th style={{ width: 34 }} />
                  <th style={{ textAlign: 'left', padding: '7px 10px', fontSize: 9.5, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--ink-soft)', fontWeight: 500 }}>Le jour</th>
                  <th style={{ textAlign: 'left', padding: '7px 10px', fontSize: 9.5, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--ink-soft)', fontWeight: 500 }}>Ce qui sera posé</th>
                  <th style={{ textAlign: 'right', padding: '7px 10px', fontSize: 9.5, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--ink-soft)', fontWeight: 500 }}>Prix</th>
                  <th style={{ textAlign: 'right', padding: '7px 10px', fontSize: 9.5, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--ink-soft)', fontWeight: 500 }}>Remise</th>
                  <th />
                </tr>
                {lignes.map((l) => {
                  const ko = !l.iso || !l.client || l.services.length === 0;
                  const ouverte = ligneOuverte === l.cle && !!l.client;
                  /* SES HABITUDES D'ABORD : le catalogue compte des dizaines de
                     lignes, et ce qu'elle prend d'ordinaire tient en un clic. */
                  const sesHabitudes = l.client ? (habitudes.get(l.client.id) ?? []) : [];
                  const ids = l.services.map((sv) => sv.id);
                  const cleDuRituel = [...ids].sort().join('+');
                  /* SA PROPRE REMISE, si elle en porte une. Absente, la ligne
                     suit la série — et c'est le cas courant. */
                  const sienne: Remise | undefined = remiseParLigne[l.cle];
                  return (
                    <Fragment key={l.cle}>
                    <tr style={{ background: ko ? 'var(--brique-50, #FBF0ED)' : undefined, opacity: !ko && (l.dejaAuCarnet || !l.cochee) ? 0.55 : 1 }}>
                      <td style={{ padding: '6px 10px', borderTop: '1px solid var(--hairline)' }}>
                        {!ko && !l.dejaAuCarnet && (
                          <input type="checkbox" checked={l.cochee} onChange={() => basculer(l.cle)} style={{ accentColor: 'var(--color-copper)' }} />
                        )}
                      </td>
                      <td style={{ padding: '6px 10px', borderTop: '1px solid var(--hairline)', color: ko ? 'var(--trv-error, #96412E)' : undefined }}>
                        {/* LE JOUR DE LA SEMAINE RELIT POUR VOUS : si le cahier
                            dit samedi et l'écran vendredi, l'erreur saute aux
                            yeux avant d'être écrite. Il reste affiché MÊME
                            quand la date se corrige : c'est lui la relecture,
                            pas le champ. */}
                        {mode === 'cadence' && l.iso && l.origine ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <span>{frShortAn(l.iso)}</span>
                            <div style={{ display: 'flex', gap: 5 }}>
                              <ChampDeDate compact sens="avant" value={l.iso} onChange={(iso) => {
                                  const v = iso;
                                  setDatesCorrigees((prev) => ({ ...prev, [l.origine!]: v || l.origine! }));
                                }} style={{ padding: '3px 6px', fontSize: 11.5, width: 128 }} ariaLabel="Le jour de ce rituel" />
                              <Input
                                type="time"
                                value={l.heure}
                                onChange={(e) => setHeuresCorrigees((prev) => ({ ...prev, [l.origine!]: e.target.value }))}
                                aria-label="L’heure de ce rituel"
                                style={{ padding: '3px 6px', fontSize: 11.5, width: 92 }}
                              />
                            </div>
                          </div>
                        ) : (
                          l.iso ? `${frShortAn(l.iso)} · ${l.heure}` : l.brut
                        )}
                      </td>
                      <td style={{ padding: '6px 10px', borderTop: '1px solid var(--hairline)' }}>
                        {ko ? (
                          !l.iso ? 'Date illisible'
                            : !l.client ? (
                              /* UNE TÊTE INTROUVABLE S'OUVRE D'ICI — sortir de la
                                 saisie pour créer une fiche, revenir, retrouver sa
                                 ligne, trois fois de suite, et l'on abandonne
                                 l'année. Un nom AMBIGU ne s'ouvre pas : deux têtes
                                 le portent déjà, en créer une troisième serait le
                                 contraire de ce qu'il faut. */
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
                                {l.ambigu
                                  ? <>« {l.nom} » désigne deux têtes, précisez</>
                                  : <>Tête introuvable{l.nom ? <> · « {l.nom} »</> : null}</>}
                                {!l.ambigu && l.nom && (
                                  <button
                                    type="button"
                                    onClick={() => { const c = creeUneTete(l.nom!, l.iso); if (c) toast(`${c.name} est au carnet.`); }}
                                    style={{
                                      cursor: 'pointer', background: 'none', border: 'none', padding: 0, font: 'inherit',
                                      fontSize: 11.5, fontWeight: 600, color: 'var(--copper-700)', textDecoration: 'underline',
                                    }}
                                  >
                                    Ouvrir sa fiche
                                  </button>
                                )}
                              </span>
                            )
                              : 'Aucune prestation'
                        ) : (
                          <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 9, flexWrap: 'wrap' }}>
                            <span>{l.client!.name} · {l.services.map((s) => s.name).join(' + ')}</span>
                            {/* L'HABITUDE EST UN BON DÉFAUT, PAS UNE LOI. Elle a
                                fait une couleur ce jour-là, elle est venue pour
                                un shampoing seul. Sans ce réglage il fallait
                                sortir la ligne de la série et la ressaisir. */}
                            <button
                              type="button"
                              onClick={() => setLigneOuverte((v) => (v === l.cle ? '' : l.cle))}
                              style={{
                                cursor: 'pointer', background: 'none', border: 'none', padding: 0, font: 'inherit',
                                fontSize: 11, fontWeight: 600, color: 'var(--copper-700)',
                              }}
                            >
                              {ligneOuverte === l.cle ? 'Replier' : 'Changer'}
                            </button>
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '6px 10px', borderTop: '1px solid var(--hairline)', textAlign: 'right' }}>
                        {!ko && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-end' }}>
                            <Input
                              inputMode="numeric"
                              value={String(l.prixXof)}
                              onChange={(e) => setPrixParLigne((p) => ({ ...p, [l.cle]: Math.max(0, parseInt(e.target.value.replace(/[^0-9]/g, ''), 10) || 0) }))}
                              aria-label="Prix plein de ce rituel"
                              style={{ width: 96, textAlign: 'right', padding: '4px 8px', fontSize: 12 }}
                            />
                            {/* D'OÙ VIENT CE MONTANT. Deux lignes qui ne
                                portent pas le même prix doivent pouvoir
                                s'expliquer sans qu'on ouvre une fiche. */}
                            {l.duPasse && (
                              <span className="mnd-muted" style={{ fontSize: 10 }}>
                                ce qu’elle a réglé
                              </span>
                            )}
                            {/* LE NET SOUS LE PLEIN. Deux chiffres l'un sur
                                l'autre se comparent d'un coup d'œil ; une
                                phrase qui explique la remise se saute. */}
                            {!remiseEstVide(l.remise) && (
                              <span style={{ fontSize: 12, color: 'var(--copper-700)', fontWeight: 600 }}>
                                {fmtMoney(l.netXof, currency)}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      {/* ══ LA REMISE DE CETTE VENUE ═══════════════════════
                          Elle REMPLACE celle de la série, elle ne s'y ajoute
                          pas : cumuler ferait 20 % sur 20 % sans que rien ne
                          le dise. « Aucune » se dit explicitement, pour que
                          l'exception inverse existe aussi — la série remisée,
                          cette venue-là plein tarif. */}
                      <td style={{ padding: '6px 10px', borderTop: '1px solid var(--hairline)', textAlign: 'right' }}>
                        {!ko && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-end' }}>
                            <Select
                              value={sienne === undefined ? '' : String(sienne.pct ?? 0)}
                              onChange={(e) => {
                                const v = e.target.value;
                                if (v === '') poseLaRemise(l.cle, undefined);
                                else remiseDeLigne(l.cle, { ...(sienne ?? remiseSerie), pct: parseInt(v, 10) });
                              }}
                              aria-label="Remise de ce rituel"
                              style={{ width: 116, padding: '3px 6px', fontSize: 11.5 }}
                            >
                              {/* CE QUE PORTE LA SÉRIE SE LIT DANS L'OPTION :
                                  « Celle de la série » tout court oblige à
                                  remonter au bandeau pour savoir ce qu'on
                                  garde. */}
                              <option value="">
                                {(remiseSerie.pct ?? 0) > 0 ? `Celle de la série · ${remiseSerie.pct} %` : 'Celle de la série'}
                              </option>
                              <option value="0">Plein tarif</option>
                              {tauxPermis(estDirection).map((pct) => (
                                <option key={pct} value={String(pct)}>{pct} %</option>
                              ))}
                            </Select>
                            {/* LES FRANCS SONT TOUJOURS LÀ. Les cacher tant que
                                la ligne n'a pas de taux obligeait à ouvrir le
                                menu, choisir, puis taper : trois gestes pour
                                dire « 5 000 F de moins sur celle-là ». */}
                            <Input
                              inputMode="numeric"
                              value={sienne?.xof ? String(sienne.xof) : ''}
                              onChange={(e) => remiseDeLigne(l.cle, {
                                ...(sienne ?? remiseSerie),
                                xof: Math.max(0, parseInt(e.target.value.replace(/[^0-9]/g, ''), 10) || 0),
                              })}
                              placeholder="puis − F"
                              aria-label="Remise en francs de ce rituel"
                              style={{ width: 116, textAlign: 'right', padding: '3px 6px', fontSize: 11.5 }}
                            />
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '6px 10px', borderTop: '1px solid var(--hairline)', textAlign: 'right' }}>
                        {l.dejaAuCarnet && <span className="mnd-muted" style={{ fontSize: 10.5 }}>déjà au carnet</span>}
                        {/* RETIRER CETTE VENUE. Decocher ne suffit pas : sur une
                            ligne sans prestation la case n'existe pas, et la
                            date restait la sans moyen de s'en debarrasser.
                            Elle revient en changeant le rythme, qui redonne la
                            suite entiere. */}
                        {mode === 'cadence' && l.origine && (
                          <button
                            type="button"
                            title="Retirer cette venue de la cadence"
                            aria-label={`Retirer la venue du ${l.iso ?? l.brut}`}
                            onClick={() => setDatesRetirees((prev) => [...prev, l.origine!])}
                            style={{
                              marginLeft: 8, cursor: 'pointer', background: 'none', border: 'none', padding: '0 4px',
                              font: 'inherit', fontSize: 14, lineHeight: 1, color: 'var(--ink-soft)',
                            }}
                          >
                            ✕
                          </button>
                        )}
                      </td>
                    </tr>
                    {ouverte && (
                      <tr>
                        <td />
                        <td colSpan={5} style={{ padding: '2px 10px 12px' }}>
                          <div style={{ border: '1px solid var(--hairline)', borderRadius: 3, padding: '10px 12px', background: 'var(--surface-2, #FAF8F5)' }}>
                            {sesHabitudes.length > 0 && (
                              <>
                                <div style={{ fontSize: 9.5, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--ink-soft)', fontWeight: 500, marginBottom: 7 }}>
                                  Ce qu’elle fait d’habitude
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 10 }}>
                                  {sesHabitudes.map((h) => {
                                    const svs = prestationsDe(h.serviceIds);
                                    if (svs.length === 0) return null;
                                    const posee = h.cle === cleDuRituel;
                                    return (
                                      <button
                                        key={h.cle}
                                        type="button"
                                        onClick={() => poseLeRituel(l.cle, h.serviceIds)}
                                        style={{
                                          display: 'flex', alignItems: 'baseline', gap: 9, flexWrap: 'wrap', textAlign: 'left',
                                          font: 'inherit', cursor: 'pointer', padding: '6px 9px', borderRadius: 3,
                                          background: posee ? 'var(--copper-50, #F9EFE7)' : 'var(--surface, #FFF)',
                                          border: `1px solid ${posee ? 'var(--color-copper)' : 'var(--hairline)'}`,
                                        }}
                                      >
                                        <span style={{ fontSize: 12, color: 'var(--ink)' }}>{svs.map(nomDuSoinDit).join(' + ')}</span>
                                        <span className="mnd-muted" style={{ fontSize: 10.5 }}>{h.fois} fois</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </>
                            )}
                            <div style={{ fontSize: 9.5, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--ink-soft)', fontWeight: 500, marginBottom: 7 }}>
                              Ce jour-là
                            </div>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                              {l.services.length === 0
                                ? <span className="mnd-muted" style={{ fontSize: 11.5 }}>Aucune prestation, ce rituel ne sera pas posé.</span>
                                : l.services.map((sv) => (
                                  <button
                                    key={sv.id}
                                    type="button"
                                    className="tre-chip is-on"
                                    onClick={() => poseLeRituel(l.cle, ids.filter((x) => x !== sv.id))}
                                  >
                                    {sv.name} ✕
                                  </button>
                                ))}
                            </div>
                            <Select
                              value=""
                              onChange={(e) => { if (e.target.value) poseLeRituel(l.cle, [...ids, e.target.value]); }}
                            >
                              <option value="">+ Ajouter une prestation…</option>
                              <OptionsPrestations services={services} exclure={(sv) => ids.includes(sv.id)} />
                            </Select>
                            <div className="mnd-muted" style={{ fontSize: 11, marginTop: 7, lineHeight: 1.5 }}>
                              Ne vaut que pour cette venue. Le prix suit la composition, et se corrige
                              ensuite dans sa case.
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="mnd-muted" style={{ fontSize: 11.5, lineHeight: 1.55 }}>
          Chaque rituel naît <b>honoré et réglé</b> le jour même, en espèces, dans la caisse
          <b> « {caisse} »</b>, l’argent de {an} est entré, il n’est plus dans le tiroir.
          Aucune facture n’est émise. Chaque prix est <b>ce qu’elle a réglé la dernière fois</b>
          pour ce rituel, à défaut son prix d’aujourd’hui, calculé pour elle. Le prix plein reste
          inscrit sur le rituel et la remise à côté, pour que le Bilan sache dire ce qui a été
          offert. Ces montants entreront dans le chiffre de {an}.
        </div>
        </>)}

        {/* ══ LES SÉRIES POSÉES ═══════════════════════════════════════════
            ON NE RETIRE JAMAIS CE QUI A VÉCU DEPUIS. Un rituel facturé, ou sur
            lequel un autre règlement s'est ajouté, n'appartient plus à la
            série : il appartient à la Maison. On le garde, et on dit pourquoi.
            Un retrait silencieux qui emporterait une facture serait un trou
            dans le registre que personne ne verrait passer. */}
        {enRetrait && (
          series.length === 0 ? (
            <div className="mnd-muted" style={{ fontSize: 12, lineHeight: 1.6, padding: '18px 2px' }}>
              Aucune série posée pour l’instant. Ce qui sera saisi ici se retirera d’un geste,
              depuis cet onglet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: '52vh', overflowY: 'auto' }}>
              {series.map((s) => (
                <div key={s.marque} style={{ border: '1px solid var(--hairline)', borderRadius: 3, padding: '11px 13px' }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 13.5, color: 'var(--ink)' }}>
                      {s.caisse ?? `Reprise ${s.annee}`}
                    </span>
                    <span className="mnd-muted" style={{ fontSize: 11.5 }}>
                      {s.rituels} rituel{s.rituels > 1 ? 's' : ''} · {fmtMoney(s.totalXof, currency)}
                      {' · du '}{frJourAn(s.duIso)} au {frJourAn(s.auIso)}
                    </span>
                  </div>
                  <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 4, lineHeight: 1.55 }}>
                    {s.tetes.join(' · ')}
                  </div>

                  {s.retenus.length > 0 && (
                    <div style={{ fontSize: 11.5, marginTop: 8, lineHeight: 1.6, color: 'var(--copper-700)' }}>
                      {s.retenus.length} rituel{s.retenus.length > 1 ? 's' : ''} rester
                      {s.retenus.length > 1 ? 'ont' : 'a'} au carnet :{' '}
                      {s.retenus.map((r) => `${frJourAn(r.quoi)}, ${r.pourquoi}`).join(' · ')}.
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 10 }}>
                    {aRetirer === s.marque ? (
                      <>
                        <span style={{ fontSize: 12, color: 'var(--trv-error, #96412E)' }}>
                          Retirer {s.retirables.length} rituel{s.retirables.length > 1 ? 's' : ''} du carnet,
                          et leur argent de la caisse ?
                        </span>
                        <Button variant="ghost" style={{ flex: 'none' }} onClick={() => setARetirer('')}>
                          Non, garder
                        </Button>
                        <Button variant="copper" style={{ flex: 'none' }} onClick={() => retirerLaSerie(s.marque)}>
                          Oui, retirer
                        </Button>
                      </>
                    ) : (
                      <Button
                        variant="ghost"
                        style={{ flex: 'none' }}
                        disabled={s.retirables.length === 0}
                        onClick={() => setARetirer(s.marque)}
                      >
                        {s.retirables.length === 0 ? 'Plus rien à retirer' : 'Retirer cette série'}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <Button variant="ghost" style={{ flex: 'none' }} onClick={onClose}>
            {enRetrait ? 'Fermer' : 'Annuler'}
          </Button>
          {!enRetrait && (
            <Button variant="copper" style={{ flex: 'none' }} disabled={posables.length === 0} onClick={poser}>
              Poser {posables.length} rituel{posables.length > 1 ? 's' : ''}
            </Button>
          )}
          {!enRetrait && posables.length > 0 && (
            <span className="mnd-muted" style={{ fontSize: 12 }}>
              {posables.length} × · <b>{fmtMoney(total, currency)}</b> dans l’année {an}
              {offert > 0 ? <> · {fmtMoney(totalPlein, currency)} moins {fmtMoney(offert, currency)} offerts</> : null}.
            </span>
          )}
        </div>
      </div>
    </Modal>
  );
}
