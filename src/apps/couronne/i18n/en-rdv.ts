/* LE RENDEZ-VOUS S'OUVRE PARTOUT — 7 octobre 2026 : la fiche d'un rendez-vous,
   les cartes qui l'ouvrent, et la réservation en trente secondes. */
export const EN_RDV: Record<string, string> = {
  'Ce moment vient d’être pris, choisissez-en un autre.': 'This moment has just been taken, please choose another one.',
  'Réserver · en trente secondes': 'Book · in thirty seconds',
  'Que fait-on ?': 'What are we doing?',
  'Comme la dernière fois': 'Same as last time',
  'Comme le {date}': 'As on {date}',
  'La plus réservée à la Maison': 'The most booked at the Maison',
  'Souvent réservée à la Maison': 'Often booked at the Maison',
  'Composer moi-même →': 'Build it myself →',
  'Les prochaines places': 'The next openings',
  'Choisir les séances': 'Choose the sessions',
  'Les places se chargent…': 'Loading the openings…',
  'Aucune place libre ces quatre semaines.': 'No opening in the next four weeks.',
  'Un autre jour': 'Another day',
  'Réserver · {jour} à {heure}': 'Book · {jour} at {heure}',
  'Choisissez une place': 'Choose an opening',
  'Voir mon rendez-vous': 'See my appointment',
  'Votre rituel · passé': 'Your ritual · past',
  'Pour {prenom}': 'For {prenom}',
  'Total annoncé': 'Announced total',
  'Déplacer': 'Reschedule',
  'Refaire ce rituel': 'Book this ritual again',
  'Lire mon bilan de séance': 'Read my session report',
  'Itinéraire vers la Maison →': 'Directions to the Maison →',
  'La Maison choisit qui s’occupe de vous.': 'The Maison chooses who takes care of you.',
  'Le rendez-vous se charge.': 'Your appointment is loading.',
  'Ce rendez-vous n’est plus au carnet.': 'This appointment is no longer in the book.',
  'Ce rendez-vous ne se lit pas pour l’instant : la connexion manque.': 'This appointment cannot be read right now: the connection is missing.',
  '{rituel} · actuellement {jour} à {heure}': '{rituel} · currently {jour} at {heure}',
  '{rituel} · {jour} à {heure}.': '{rituel} · {jour} at {heure}.',
  'Ouvrir': 'Open',
  '{rituel} · {jour} à {heure}. Venez les locks secs, sans produit.': '{rituel} · {jour} at {heure}. Come with dry locks, no product.',
  '{rituel} confirmé, la maison vous attend.': '{rituel} confirmed, the Maison is expecting you.',
  // PLACES LIMITÉES AU DÉPLACEMENT (4 novembre 2026) : anglais laissé identique
  // au français, à traduire à la relecture de Yéman (l'anglais est fermé).
  'La dernière place à −{pct} % de ce jour vient de partir. Choisissez un jour en cuivre, ou écrivez à la Maison.':
    'La dernière place à −{pct} % de ce jour vient de partir. Choisissez un jour en cuivre, ou écrivez à la Maison.',
  // SA PLACE NE SURVIT PAS AU DÉPLACEMENT (18 décembre 2026) : seuls les
  // jours et les heures où elle tient se proposent ; la plage ({plage},
  // « de 16 h à 18 h ») est dite en français par la Maison (`laPlageDite`).
  // Anglais identique, comme le reste du bloc, à traduire à la relecture.
  'Places limitées : votre remise de {pct} % tient les jours en cuivre, {plage}. Pour un autre moment, écrivez à la Maison.':
    'Places limitées : votre remise de {pct} % tient les jours en cuivre, {plage}. Pour un autre moment, écrivez à la Maison.',
  'Places limitées : votre remise de {pct} % tient les jours en cuivre. Pour un autre jour, écrivez à la Maison.':
    'Places limitées : votre remise de {pct} % tient les jours en cuivre. Pour un autre jour, écrivez à la Maison.',
  'Votre remise vaut {plage} : choisissez l’une de ces heures, ou écrivez à la Maison.':
    'Votre remise vaut {plage} : choisissez l’une de ces heures, ou écrivez à la Maison.',
  'Votre remise ne vaut pas à cette heure : choisissez-en une autre, ou écrivez à la Maison.':
    'Votre remise ne vaut pas à cette heure : choisissez-en une autre, ou écrivez à la Maison.',
  'Votre remise ne tient pas ce jour. Choisissez un jour en cuivre, ou écrivez à la Maison.':
    'Votre remise ne tient pas ce jour. Choisissez un jour en cuivre, ou écrivez à la Maison.',
  // Ces deux-là ne disent aucune remise (une tête aux prix convenus les lit) :
  // traduites tout de suite.
  'Pour un autre moment, écrivez à la Maison.': 'For another time, write to the Maison.',
  'Pour ce jour, écrivez à la Maison.': 'For this day, write to the Maison.',
  /* Le rendez-vous suggéré (15 novembre 2026). */
  'Proposé par la Maison': 'Offered by the Maison',
  'Après votre dernière venue, la Maison vous garde cette place. Vous n’avez rien réservé : confirmez-la d’un toucher, ou choisissez un autre moment.':
    'After your last visit, the Maison is holding this slot for you. You have not booked anything: confirm it with one tap, or choose another time.',
  'Je confirme': 'I confirm',
  'C’est noté : la Maison vous attend le {jour} à {heure}.': 'Noted: the Maison expects you on {jour} at {heure}.',
  'Votre confirmation n’est pas arrivée à la maison. Réessayez dans un instant.': 'Your confirmation did not reach the Maison. Please try again in a moment.',
  // À reprogrammer (19 novembre 2026) : les deux phrases manquaient à l'anglais.
  'À reprogrammer': 'To reschedule',
  'À reprogrammer : votre place est libérée. La Maison vous propose de nouvelles dates sur WhatsApp.': 'To reschedule: your slot has been released. The Maison is offering you new dates on WhatsApp.',
};
