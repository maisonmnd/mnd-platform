/* ══ SON HISTOIRE · 1er décembre 2026 ══════════════════════════════════════
   La prochaine action, lot 2, choix C11 : « Une page avec son adresse, à la
   place du tiroir. En haut : prochain rendez-vous, demandes ouvertes, quatre
   gestes. Puis une seule histoire. »

   La fiche racontait la cliente en six endroits : l'historique du carnet (six
   passages), les rendez-vous à venir, le journal des notes, les pièces de
   l'onglet Documents, les conversations (ailleurs), les consultations et les
   visios (ailleurs encore). On rouvrait quatre onglets pour savoir ce qui
   s'était passé la semaine dernière.

   UNE SEULE SUITE DATÉE, du plus récent au plus ancien : les rendez-vous
   (honorés, à venir, annulés), les visios, les consultations et les demandes,
   les devis et les factures, les notes du Fil et celles du fauteuil, et les
   échanges WhatsApp, UN PAR JOUR (pas un par message : trente bulles d'un
   même après-midi noieraient tout le reste).

   CETTE FONCTION NE LIT AUCUN MAGASIN. L'écran (`fiche/SonHistoire.tsx`) lui
   tend des formes légères, déjà dites en clair (le soin passe par
   `apptLabelDit`, la note du fauteuil par `noteDeLaMaison`) ; elle mêle, date,
   range et dit où chaque ligne mène. Aucun montant : la fiche montre l'argent
   dans sa bande et dans son Compte, pas dans son histoire. */
import { NOM_DE_L_OFFRE, VERS, offreDeLaDemande } from './prochaine-action-pur';

/* ── CE QUE L'ÉCRAN LUI TEND ─────────────────────────────────────────────── */

export type RdvDeLHistoire = {
  id: string;
  date: string;          // AAAA-MM-JJ
  time?: string;         // HH:mm
  status: 'confirmé' | 'en attente' | 'honoré' | 'annulé';
  /** Le soin en clair (`apptLabelDit`). */
  soin: string;
  maitre?: string;
  /** La note de la Maison sur ce rendez-vous (`noteDeLaMaison`), vide sinon. */
  note?: string;
  /** Il reste à régler (honoré seulement). */
  reste?: boolean;
  facture?: { id: string; number: string };
  serie?: { index: number; total: number };
};
export type PieceDeLHistoire = {
  id: string;
  kind: 'facture' | 'devis';
  number: string;
  date: string;
  status: string;
  /** Ce que la pièce paie, en clair (`libelleDit`). */
  quoi: string;
  /** Le rendez-vous qui la porte : la facture se lit alors sur sa séance. */
  rdvId?: string;
  reste?: boolean;
};
export type NoteDeLHistoire = { id: string; at: string; auteur: string; texte: string; mienne?: boolean };
export type MessageDeLHistoire = { quand: string; sens: 'entrant' | 'sortant'; texte: string; numero: string };
export type DemandeDeLHistoire = {
  /* 'trone' (lot 3) : une demande ouverte à la main par l'équipe. */
  id: string; createdAt: string; source: 'site' | 'whatsapp' | 'trone';
  besoin?: string; page?: string; mot?: string; statut?: string;
};
export type ConsultationDeLHistoire = {
  id: string; createdAt: string; parcours?: string; status?: string; modalite?: string;
};
export type VisioDeLHistoire = {
  id: string; debut: string; statut: string; rdvId?: string | null; suite?: string;
};

export type EntreesDeLHistoire = {
  /** AAAA-MM-JJ, à Cotonou : ce qui est daté d'aujourd'hui ou après est « à venir ». */
  aujourdhui: string;
  rdvs?: readonly RdvDeLHistoire[];
  pieces?: readonly PieceDeLHistoire[];
  notes?: readonly NoteDeLHistoire[];
  messages?: readonly MessageDeLHistoire[];
  demandes?: readonly DemandeDeLHistoire[];
  consultations?: readonly ConsultationDeLHistoire[];
  visios?: readonly VisioDeLHistoire[];
};

/* ── CE QU'ELLE REND ──────────────────────────────────────────────────────── */

/** Les puces de la maquette : Tout, Rendez-vous, Échanges, Devis, Notes. */
export type FiltreDeLHistoire = 'tout' | 'rdv' | 'echange' | 'devis' | 'note';
export const FILTRES_DE_L_HISTOIRE: readonly { cle: FiltreDeLHistoire; dit: string }[] = [
  { cle: 'tout', dit: 'Tout' },
  { cle: 'rdv', dit: 'Rendez-vous' },
  { cle: 'echange', dit: 'Échanges' },
  { cle: 'devis', dit: 'Devis' },
  { cle: 'note', dit: 'Notes' },
];

export type SorteDEvenement =
  | 'seance' | 'rendez-vous' | 'annule' | 'visio' | 'consultation' | 'demande'
  | 'devis' | 'facture' | 'note-fil' | 'note-rdv' | 'whatsapp';

export type Evenement = {
  cle: string;
  sorte: SorteDEvenement;
  filtre: Exclude<FiltreDeLHistoire, 'tout'>;
  /** AAAA-MM-JJ, à Cotonou. */
  jour: string;
  /** De quoi ranger : « AAAA-MM-JJTHH:mm », heure de Cotonou. */
  quand: string;
  /** Le petit mot en capitales : Séance, Visio, WhatsApp, Devis, Note… */
  genre: string;
  titre: string;
  detail?: string;
  aVenir?: boolean;
  /** Où elle mène : la fenêtre d'un rendez-vous, une note (à reprendre), ou
      une adresse du Trône. */
  vers: { rdvId?: string; noteId?: string; adresse?: string };
  /** Un second lien, discret : la facture d'une séance. */
  second?: { libelle: string; adresse: string };
  /** Une note du Fil écrite par moi : elle se reprend et s'efface d'ici. */
  mienne?: boolean;
};

export const PAR_PAGE_DE_L_HISTOIRE = 30;

/* ── LES OUTILS ───────────────────────────────────────────────────────────── */

const HEURE_DE_COTONOU_MS = 3_600_000; // UTC+1 toute l'année

/** Un instant ISO (« …Z ») ramené à l'heure de Cotonou : « AAAA-MM-JJTHH:mm ».
    Une date seule reste une date. */
export function aCotonou(iso: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return `${iso}T00:00`;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso.slice(0, 16);
  return new Date(t + HEURE_DE_COTONOU_MS).toISOString().slice(0, 16);
}

/** Une phrase coupée net, sur un mot, avec ses points de suspension. */
export function court(t: string | undefined, n = 120): string {
  const s = (t ?? '').replace(/\s+/g, ' ').trim();
  if (s.length <= n) return s;
  const coupe = s.slice(0, n);
  const i = coupe.lastIndexOf(' ');
  return `${(i > n * 0.6 ? coupe.slice(0, i) : coupe).trim()}…`;
}

const ETAT_DU_DEVIS: Record<string, string> = {
  brouillon: 'en brouillon', 'estimé': 'estimé', 'à valider': 'à valider', 'envoyée': 'envoyé',
  'acceptée': 'accepté', 'confirmé': 'confirmé', 'payée': 'réglé',
};
const SUITE_DE_LA_VISIO: Record<string, string> = {
  privee: 'Suite : une consultation privée', devis: 'Suite : un devis', soins: 'Suite : des soins',
};
const ETAT_DE_LA_CONSULTATION: Record<string, string> = {
  nouvelle: 'À relire', 'traitée': 'Relue', 'fermée': 'Close',
};

/* ── LA FONCTION ──────────────────────────────────────────────────────────── */

export function histoireDe(e: EntreesDeLHistoire): Evenement[] {
  const evs: Evenement[] = [];
  const auj = e.aujourdhui;

  /* Les factures qu'une séance porte se lisent sur sa ligne. */
  const piecesDesRdv = new Map<string, PieceDeLHistoire>();
  for (const p of e.pieces ?? []) if (p.kind === 'facture' && p.rdvId) piecesDesRdv.set(p.rdvId, p);

  for (const r of e.rdvs ?? []) {
    const quand = `${r.date}T${(r.time ?? '').slice(0, 5) || '00:00'}`;
    const titre = r.maitre ? `${r.soin} · ${r.maitre}` : r.soin;
    const facture = r.facture ?? (() => { const p = piecesDesRdv.get(r.id); return p ? { id: p.id, number: p.number } : undefined; })();
    const second = facture ? { libelle: 'Facture', adresse: `/factures?id=${encodeURIComponent(facture.id)}` } : undefined;
    const serie = r.serie ? ` · séance ${r.serie.index}/${r.serie.total}` : '';
    if (r.status === 'honoré') {
      evs.push({
        cle: `rdv:${r.id}`, sorte: 'seance', filtre: 'rdv', jour: r.date, quand, genre: 'Séance', titre,
        detail: [r.reste ? 'Reste à régler' : 'Réglée', facture ? `facture ${facture.number}` : ''].filter(Boolean).join(' · ') + serie,
        vers: { rdvId: r.id }, second,
      });
    } else if (r.status === 'annulé') {
      evs.push({
        cle: `rdv:${r.id}`, sorte: 'annule', filtre: 'rdv', jour: r.date, quand, genre: 'Annulé', titre,
        detail: `Annulé${r.time ? ` · il était à ${r.time}` : ''}`, vers: { rdvId: r.id },
      });
    } else if (r.date >= auj) {
      evs.push({
        cle: `rdv:${r.id}`, sorte: 'rendez-vous', filtre: 'rdv', jour: r.date, quand, genre: 'Rendez-vous', titre,
        detail: `${r.time ? `${r.time} · ` : ''}${r.status === 'confirmé' ? 'confirmé' : 'en attente'}${serie}`,
        aVenir: true, vers: { rdvId: r.id }, second,
      });
    } else {
      evs.push({
        cle: `rdv:${r.id}`, sorte: 'rendez-vous', filtre: 'rdv', jour: r.date, quand, genre: 'Rendez-vous', titre,
        detail: `Pas encore clos${serie}`, vers: { rdvId: r.id }, second,
      });
    }
    const note = (r.note ?? '').trim();
    if (note) {
      evs.push({
        cle: `note-rdv:${r.id}`, sorte: 'note-rdv', filtre: 'note', jour: r.date, quand, genre: 'Note',
        titre: r.maitre ? `Au fauteuil · ${r.maitre}` : 'Au fauteuil', detail: court(note, 140), vers: { rdvId: r.id },
      });
    }
  }

  for (const p of e.pieces ?? []) {
    if (p.kind === 'facture' && p.rdvId) continue; // lue sur sa séance
    const quand = `${p.date}T00:00`;
    if (p.kind === 'devis') {
      const etat = ETAT_DU_DEVIS[p.status] ?? p.status;
      evs.push({
        cle: `piece:${p.id}`, sorte: 'devis', filtre: 'devis', jour: p.date, quand, genre: 'Devis',
        titre: `Devis ${etat}${p.quoi ? ` : ${court(p.quoi, 60)}` : ''}`, detail: p.number,
        vers: { adresse: VERS.devis(p.id) },
      });
    } else {
      evs.push({
        cle: `piece:${p.id}`, sorte: 'facture', filtre: 'devis', jour: p.date, quand, genre: 'Facture',
        titre: `Facture ${p.number}`,
        detail: [court(p.quoi, 60), p.status === 'brouillon' ? 'brouillon' : p.reste ? 'reste à régler' : 'réglée'].filter(Boolean).join(' · '),
        vers: { adresse: `/factures?id=${encodeURIComponent(p.id)}` },
      });
    }
  }

  for (const n of e.notes ?? []) {
    const quand = aCotonou(n.at);
    evs.push({
      cle: `note:${n.id}`, sorte: 'note-fil', filtre: 'note', jour: quand.slice(0, 10), quand, genre: 'Note',
      titre: `Note de ${n.auteur || 'la Maison'}`, detail: court(n.texte, 140), vers: { noteId: n.id },
      mienne: !!n.mienne,
    });
  }

  /* LES ÉCHANGES WHATSAPP, UN PAR JOUR. */
  const parJour = new Map<string, MessageDeLHistoire[]>();
  for (const m of e.messages ?? []) {
    const jour = aCotonou(m.quand).slice(0, 10);
    const l = parJour.get(jour);
    if (l) l.push(m); else parJour.set(jour, [m]);
  }
  for (const [jour, ms] of parJour) {
    const tries = [...ms].sort((a, b) => aCotonou(a.quand).localeCompare(aCotonou(b.quand)));
    const derniere = tries[tries.length - 1];
    const recus = tries.filter((m) => m.sens === 'entrant').length;
    const envoyes = tries.length - recus;
    const titre = recus > 0 && envoyes > 0 ? 'Échange avec la Maison'
      : recus > 0 ? 'Elle écrit à la Maison' : 'La Maison lui écrit';
    const texte = court(derniere.texte, 70);
    evs.push({
      cle: `wa:${jour}`, sorte: 'whatsapp', filtre: 'echange', jour, quand: aCotonou(derniere.quand), genre: 'WhatsApp', titre,
      detail: `${tries.length} message${tries.length > 1 ? 's' : ''}${texte ? ` · « ${texte} »` : ''}`,
      vers: { adresse: VERS.conversation(derniere.numero) },
    });
  }

  for (const d of e.demandes ?? []) {
    const quand = aCotonou(d.createdAt);
    const offre = offreDeLaDemande({ besoin: d.besoin, page: d.page });
    evs.push({
      cle: `demande:${d.id}`, sorte: 'demande', filtre: 'echange', jour: quand.slice(0, 10), quand, genre: 'Demande',
      titre: `Demande ${d.source === 'whatsapp' ? 'WhatsApp' : d.source === 'trone' ? 'ouverte par la Maison' : 'du site'}${offre ? ` : ${NOM_DE_L_OFFRE[offre]}` : ''}`,
      detail: court(d.mot, 100) || undefined,
      vers: { adresse: VERS.demande(d.id) },
    });
  }

  for (const c of e.consultations ?? []) {
    const quand = aCotonou(c.createdAt);
    const sujet = c.parcours === 'sos' ? ' · un souci' : c.parcours === 'creation' ? ' · une création' : '';
    const mode = c.modalite === 'visio' ? 'en visio' : c.modalite === 'privee' ? 'consultation privée' : '';
    evs.push({
      cle: `consultation:${c.id}`, sorte: 'consultation', filtre: 'echange', jour: quand.slice(0, 10), quand,
      genre: 'Consultation', titre: `Consultation en ligne${sujet}`,
      detail: [ETAT_DE_LA_CONSULTATION[c.status ?? ''] ?? '', mode].filter(Boolean).join(' · ') || undefined,
      vers: { adresse: '/consultations' },
    });
  }

  for (const v of e.visios ?? []) {
    const quand = aCotonou(v.debut);
    const jour = quand.slice(0, 10);
    const titre = v.statut === 'tenue' ? 'Visio tenue'
      : v.statut === 'manquée' ? 'Visio manquée'
        : v.statut === 'annulée' ? 'Visio annulée'
          : jour >= auj ? 'Visio prévue' : 'Visio réservée, sans résumé';
    evs.push({
      cle: `visio:${v.id}`, sorte: 'visio', filtre: 'rdv', jour, quand, genre: 'Visio', titre,
      detail: [quand.slice(11, 16), SUITE_DE_LA_VISIO[v.suite ?? ''] ?? ''].filter(Boolean).join(' · ') || undefined,
      aVenir: v.statut === 'réservée' && jour >= auj ? true : undefined,
      vers: v.rdvId ? { rdvId: v.rdvId } : { adresse: '/consultations' },
    });
  }

  return evs.sort((a, b) => b.quand.localeCompare(a.quand) || a.cle.localeCompare(b.cle));
}

export function filtreLHistoire(evs: readonly Evenement[], filtre: FiltreDeLHistoire): Evenement[] {
  return filtre === 'tout' ? [...evs] : evs.filter((x) => x.filtre === filtre);
}

/** Combien de lignes sous chaque puce (« Notes · 4 »). */
export function compteParFiltre(evs: readonly Evenement[]): Record<FiltreDeLHistoire, number> {
  const n: Record<FiltreDeLHistoire, number> = { tout: evs.length, rdv: 0, echange: 0, devis: 0, note: 0 };
  for (const x of evs) n[x.filtre] += 1;
  return n;
}
