/* LES COPIES DE « TERMINER ET RÉGLER » DANS LES FONCTIONS EDGE — 6 novembre 2026.
   Une fonction Edge se colle seule et n'importe rien de `src/` : elle porte
   une COPIE des règles, entre ses repères « ⟨nom⟩ ». Ce script réécrit
   chaque copie depuis son original ; le banc des douze lunes (R8) et le banc
   verifie-terminer-et-regler les comparent, caractère pour caractère.

     node scripts/terminer-copie-serveur.mjs            réécrit les copies
     node scripts/terminer-copie-serveur.mjs --verifie  dit seulement si elles sont à jour */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUR = 'src/shared/terminer-et-regler-pur.ts';
const FONCTION = 'supabase/functions/terminer-et-regler/index.ts';
const REGLER = 'supabase/functions/regler-la-seance/index.ts';

/** Chaque bloc, son original, et les fonctions qui le portent. Régler avant
    et après (7 novembre 2026) : ⟨reste-du-rdv⟩ (sorti de ⟨terminer-et-regler⟩)
    et ⟨regler-avant-apres⟩ vont dans les deux fonctions. */
export const COPIES = [
  { bloc: 'lien-du-rdv', source: 'src/shared/lien-du-rdv-pur.ts', cibles: [FONCTION] },
  { bloc: 'honneur-au-reglement', source: PUR, cibles: [REGLER, FONCTION] },
  { bloc: 'reste-du-rdv', source: PUR, cibles: [REGLER, FONCTION] },
  { bloc: 'terminer-et-regler', source: PUR, cibles: [FONCTION] },
  /* La pièce préparée (16 décembre 2026) : le Trône la prépare, la fonction l'écrit à la déclaration si rien de lu n'a bougé. */
  { bloc: 'piece-preparee', source: 'src/shared/piece-preparee-pur.ts', cibles: [FONCTION] },
  /* Le lien Régler d'une pièce (17 décembre 2026, les Portes du paiement, vague E) : le choix du lien
     (critique #10), Tap & Go à côté, le lien du rendez-vous gardé, l'origine publique, pour l'action `lien`. */
  { bloc: 'lien-d-une-piece', source: 'src/shared/lien-d-une-piece-pur.ts', cibles: [FONCTION] },
  { bloc: 'regler-avant-apres', source: PUR, cibles: [REGLER, FONCTION] },
  { bloc: 'j-ai-termine', source: PUR, cibles: ['supabase/functions/whatsapp-automate/index.ts'] },
  /* Le billet réglé porte sa facture (7 novembre 2026). */
  { bloc: 'billet-regle', source: 'src/shared/billet-regle-pur.ts', cibles: [FONCTION] },
  /* Déplacer depuis le site (7 novembre 2026) : la règle des 24 heures, jugée par demande-submit. */
  { bloc: 'deplacer-du-site', source: 'src/shared/deplacer-du-site-pur.ts', cibles: ['supabase/functions/demande-submit/index.ts'] },
  /* Le retour au pays (26 novembre 2026) : la saison et son acompte, jugés par demande-submit. */
  { bloc: 'retour-au-pays', source: 'src/shared/retour-au-pays-pur.ts', cibles: ['supabase/functions/demande-submit/index.ts'] },
  /* Ce qui va partir (5 novembre 2026, repris le 8) : la clé d'un message, l'arrêt
     d'avance, la pause d'un modèle et la veille d'Opale, dans le facteur et
     chaque fonction qui dépose. « Contrôler chaque message qui part, à qui, et
     pouvoir arrêter le message au besoin » (Yéman). */
  { bloc: 'arret-d-avance', source: 'src/shared/arret-d-avance-pur.ts', cibles: [
    'supabase/functions/envois-partent/index.ts', 'supabase/functions/rappels-j1/index.ts', 'supabase/functions/confirmation-rdv/index.ts',
    'supabase/functions/avis-google/index.ts', 'supabase/functions/relances-factures/index.ts', 'supabase/functions/rappels-d-echeance/index.ts',
    'supabase/functions/fete-de-couronne/index.ts',
    'supabase/functions/equipe-du-matin/index.ts',
  ] },
  /* Un STOP qui tient sa promesse (1er décembre 2026, audit A9) : la question
     posée avant chaque envoi (service ou sollicitation, STOP, fiche archivée,
     accord des nouvelles) et la clé du rappel de la veille, dans le facteur
     et chaque fonction qui écrit seule à une cliente. */
  { bloc: 'peut-on-lui-ecrire', source: 'src/shared/peut-on-lui-ecrire-pur.ts', cibles: [
    'supabase/functions/envois-partent/index.ts', 'supabase/functions/rappels-j1/index.ts', 'supabase/functions/avis-google/index.ts',
    'supabase/functions/confirmation-rdv/index.ts', 'supabase/functions/fete-de-couronne/index.ts', 'supabase/functions/whatsapp-envoi/index.ts',
  ] },
  /* Les messages de l'abonnée (8 novembre 2026, lot 4 de l'abonnement refait) :
     la veille avec l'attention dans rappels-j1, les boutons de la prochaine
     séance dans whatsapp-webhook, le rendez-vous suivant relu au « Oui » et
     au départ (whatsapp-webhook, envois-partent). */
  { bloc: 'veille-attention', source: 'src/shared/messages-de-l-abonnee-pur.ts', cibles: ['supabase/functions/rappels-j1/index.ts'] },
  { bloc: 'prochaine-seance', source: 'src/shared/messages-de-l-abonnee-pur.ts', cibles: ['supabase/functions/whatsapp-webhook/index.ts'] },
  { bloc: 'deja-un-suivant', source: 'src/shared/messages-de-l-abonnee-pur.ts', cibles: ['supabase/functions/whatsapp-webhook/index.ts', 'supabase/functions/envois-partent/index.ts'] },
  /* Les envois programmés (13 novembre 2026) : la porte d'Opale porte le
     modèle d'ouverture, et le facteur la règle des envois programmés (la
     voie, la fenêtre, la fois suivante, la consigne à Opale). */
  { bloc: 'porte-des-modeles', source: 'src/shared/porte-des-modeles-pur.ts', cibles: ['supabase/functions/envois-partent/index.ts'] },
  /* Vos etoiles (22 novembre 2026) : l'heure de la demande, son bouton, son jeton et le rappel, dans avis-google. */
  { bloc: 'etoiles', source: 'src/shared/etoiles-pur.ts', cibles: ['supabase/functions/avis-google/index.ts'] },
  { bloc: 'envois-programmes', source: 'src/shared/envois-programmes-pur.ts', cibles: ['supabase/functions/envois-partent/index.ts'] },
  /* La relance du devis (18 décembre 2026, Rubis, lot 2b) : le devis relu juste avant de partir, dans le facteur. */
  { bloc: 'relance-du-devis', source: 'src/shared/relance-du-devis-pur.ts', cibles: ['supabase/functions/envois-partent/index.ts'] },
  /* Le caissier de la Maison (13 novembre 2026) : Grenat tient la caisse
     entre ses deux clôtures, dans la même fonction, après ⟨cloture-du-jour⟩. */
  { bloc: 'le-caissier', source: 'src/shared/le-caissier-pur.ts', cibles: ['supabase/functions/cloture-du-jour/index.ts'] },
  /* La clé d'une porte (17 novembre 2026) : comparée à temps constant, ses
     longueurs au journal et plus dans la réponse, dans les dix fonctions qui
     ne s'ouvrent qu'à une clé. Le même jour, les douze autres portes qui
     comparent une clé reçue à un secret attendu : celles qui refusent
     notent leur refus au journal (terminer-et-regler, mtn-momo-essais,
     avis-google-releve, avis-google-pont, kkiapay-webhook) ; celles qui
     reconnaissent seulement la clé service (le rôle, avant la session)
     comparent par memeCle sans rien noter. */
  { bloc: 'cle-du-cron', source: 'src/shared/cle-du-cron-pur.ts', cibles: [
    'supabase/functions/avis-google/index.ts',
    'supabase/functions/confirmation-rdv/index.ts',
    'supabase/functions/rappels-j1/index.ts',
    'supabase/functions/sauvegarde-nuit/index.ts',
    'supabase/functions/envois-partent/index.ts',
    'supabase/functions/fete-de-couronne/index.ts',
    'supabase/functions/rappels-d-echeance/index.ts',
    'supabase/functions/relances-factures/index.ts',
    'supabase/functions/whatsapp-automate/index.ts',
    'supabase/functions/whatsapp-webhook/index.ts',
    'supabase/functions/demande-submit/index.ts',
    'supabase/functions/cloture-du-jour/index.ts',
    'supabase/functions/modeles-meta/index.ts',
    'supabase/functions/push-notify/index.ts',
    'supabase/functions/terminer-et-regler/index.ts',
    'supabase/functions/collecte-mtn/index.ts',
    'supabase/functions/paie-mtn/index.ts',
    'supabase/functions/mtn-momo-essais/index.ts',
    'supabase/functions/ia-maison/index.ts',
    'supabase/functions/centre-de-commande/index.ts',
    'supabase/functions/avis-google-releve/index.ts',
    'supabase/functions/avis-google-pont/index.ts',
    'supabase/functions/kkiapay-webhook/index.ts',
    'supabase/functions/equipe-du-matin/index.ts',
    /* La relève du registre (2 décembre 2026, les Portes du paiement, P5) : la tâche de la base, à la clé de service. */
    'supabase/functions/regler-la-seance/index.ts',
    /* Les paiements en ligne se posent (16 décembre 2026, les Portes du paiement, A1) : la relève des devis et de la Boutique. */
    'supabase/functions/devis-en-direct/index.ts',
    'supabase/functions/boutique/index.ts',
  ] },
  /* Les modèles chez Meta, leurs deux formes ensemble (18 novembre 2026) : la
     liste relue chez Meta et les notes de la direction dans le même document ;
     la bascule de l'attente les lit, la relecture n'efface plus les notes. */
  { bloc: 'modeles-meta', source: 'src/shared/modeles-meta-pur.ts', cibles: [
    'supabase/functions/demande-submit/index.ts',
    'supabase/functions/modeles-meta/index.ts',
  ] },
  /* L'équipe du matin (21 novembre 2026) : la journée à l'équipe à 6 h, la
     question de 9 h ou 10 h à la direction ; le bouton de sa réponse est lu
     par le webhook. */
  { bloc: 'bouton-de-l-equipe', source: 'src/shared/equipe-du-matin-pur.ts', cibles: [
    'supabase/functions/equipe-du-matin/index.ts',
    'supabase/functions/whatsapp-webhook/index.ts',
  ] },
  { bloc: 'equipe-du-matin', source: 'src/shared/equipe-du-matin-pur.ts', cibles: ['supabase/functions/equipe-du-matin/index.ts'] },
  /* Suggérer un rendez-vous (2 décembre 2026) : la suggestion à froid, son
     modèle `proposition_retour`, ses variables et ses boutons, et le choix du
     modèle (jamais `proposition_rituel` à froid), dans confirmation-rdv. */
  { bloc: 'suggestion-a-froid', source: 'src/shared/suggerer-un-rendez-vous-pur.ts', cibles: ['supabase/functions/confirmation-rdv/index.ts'] },
  /* Les demandes de l'équipe à Opale (3 décembre 2026) : qui peut demander,
     le tri d'avant Claude, la lecture relue, le rendez-vous désigné, la
     cible, les boutons sans état, les mots, dans whatsapp-automate. */
  { bloc: 'demandes-de-l-equipe', source: 'src/shared/demandes-de-l-equipe-pur.ts', cibles: ['supabase/functions/whatsapp-automate/index.ts'] },
  /* Lot 1b : le rendez-vous déplacé par l'équipe se confirme à sa nouvelle place, dans confirmation-rdv. */
  { bloc: 'confirmation-du-deplacement', source: 'src/shared/demandes-de-l-equipe-pur.ts', cibles: ['supabase/functions/confirmation-rdv/index.ts'] },
  /* Lot 3 : l'encaissement par l'équipe (la lecture de l'argent, le rendez-vous du jour, le partage sur le reste de la pièce, les boutons, les mots), dans whatsapp-automate. */
  { bloc: 'encaissement-de-l-equipe', source: 'src/shared/encaissement-de-l-equipe-pur.ts', cibles: ['supabase/functions/whatsapp-automate/index.ts'] },
  /* Maison MND at your home (8 décembre 2026) : chez elle ou à la Maison, le
     déplacement, le lieu dit, dans les trois fonctions qui lisent un
     rendez-vous pour lui écrire ou le dire à l'équipe. Le même jour, Opale
     (sa consigne dit le lieu) et le plan après la réservation (écarté chez
     elle) entrent ici : leurs copies étaient déjà identiques, le script les
     tient désormais. */
  { bloc: 'at-your-home', source: 'src/shared/at-your-home-pur.ts', cibles: [
    'supabase/functions/confirmation-rdv/index.ts',
    'supabase/functions/whatsapp-automate/index.ts',
    'supabase/functions/equipe-du-matin/index.ts',
  ] },
  /* Depuis quand ? (23 décembre 2026) : le dernier lavage, les résidus, la
     dernière reprise de racines ; le détox conseillé ; la reprise majorée
     au-delà de huit semaines par la fiche du catalogue, dans demande-submit. */
  { bloc: 'depuis-quand', source: 'src/shared/depuis-quand-pur.ts', cibles: ['supabase/functions/demande-submit/index.ts', 'supabase/functions/whatsapp-automate/index.ts'] },
  { bloc: 'opale', source: 'src/shared/opale-pur.ts', cibles: ['supabase/functions/whatsapp-automate/index.ts'] },
  { bloc: 'plan-apres-la-reservation', source: 'src/shared/plan-apres-la-reservation-pur.ts', cibles: ['supabase/functions/confirmation-rdv/index.ts'] },
];

const lf = (s) => s.replace(/\r\n/g, '\n');
const ouvre = (nom) => `/* ⟨${nom}⟩ */\n`;
const ferme = (nom) => `\n/* ⟨/${nom}⟩ */`;

/** Le texte d'un bloc entre ses repères, ou null. */
export function entre(src, nom) {
  const i = src.indexOf(ouvre(nom));
  const k = src.indexOf(ferme(nom), i);
  return i < 0 || k < 0 ? null : src.slice(i + ouvre(nom).length, k);
}

/** Les écarts entre les copies et leurs originaux (une ligne par écart). */
export function ecartsDesCopies(r = racine) {
  const ecarts = [];
  for (const c of COPIES) {
    const original = entre(lf(readFileSync(path.join(r, c.source), 'utf8')), c.bloc);
    if (original === null) { ecarts.push(`${c.source} : l original de ⟨${c.bloc}⟩ est introuvable`); continue; }
    for (const cible of c.cibles) {
      let texte = '';
      try { texte = lf(readFileSync(path.join(r, cible), 'utf8')); } catch { ecarts.push(`${cible} : fichier absent`); continue; }
      const copie = entre(texte, c.bloc);
      if (copie === null) ecarts.push(`${cible} : les reperes de ⟨${c.bloc}⟩ manquent`);
      else if (copie !== original) ecarts.push(`${cible} : ⟨${c.bloc}⟩ differe de ${c.source}`);
    }
  }
  return ecarts;
}

/* Lancé pour lui-même seulement : regroupé par esbuild dans un banc, ce
   module porte l'adresse du paquet, pas la sienne. */
if (process.argv[1] && path.basename(process.argv[1]) === 'terminer-copie-serveur.mjs') {
  if (process.argv.includes('--verifie')) {
    const ecarts = ecartsDesCopies();
    console.log(ecarts.length ? ecarts.join('\n') : 'Les copies sont a jour.');
    process.exit(ecarts.length ? 1 : 0);
  }
  for (const c of COPIES) {
    const original = entre(lf(readFileSync(path.join(racine, c.source), 'utf8')), c.bloc);
    if (original === null) throw new Error(`${c.source} : l'original de ⟨${c.bloc}⟩ est introuvable`);
    for (const cible of c.cibles) {
      const chemin = path.join(racine, cible);
      const brut = readFileSync(chemin, 'utf8');
      const crlf = brut.includes('\r\n');
      const texte = lf(brut);
      const i = texte.indexOf(ouvre(c.bloc));
      const k = texte.indexOf(ferme(c.bloc), i);
      if (i < 0 || k < 0) throw new Error(`${cible} : les repères de ⟨${c.bloc}⟩ manquent (posez « /* ⟨${c.bloc}⟩ */ » puis « /* ⟨/${c.bloc}⟩ */ » sur deux lignes)`);
      const neuf = `${texte.slice(0, i + ouvre(c.bloc).length)}${original}${texte.slice(k)}`;
      if (neuf !== texte) writeFileSync(chemin, crlf ? neuf.replace(/\n/g, '\r\n') : neuf);
      console.log(`${cible} : ⟨${c.bloc}⟩ ${neuf === texte ? 'deja a jour' : 'reecrit'}`);
    }
  }
}
