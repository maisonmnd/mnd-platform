/**
 * Rubis : les cinq bilans de la consultation et leurs questions.
 *
 * Chaque bilan reprend une des cinq fiches de la Maison (Nouveau projet, Plan de
 * soin, Expertise, Restauration, Suivi), question par question, mais en touches :
 * une échelle, un choix, plusieurs choix, oui ou non, un nombre. Les blocs
 * communs (la tête, le lavage, le cuir chevelu, l'hydratation, l'évolution, la
 * fréquence) servent à plusieurs bilans.
 *
 * Une question :
 *   id, l (son libellé), y (e échelle de 1 à 5, c un choix, m plusieurs, o oui
 *   ou non, n un nombre), o (ses réponses), u (son unité), b (où elle s'écrit
 *   dans le bilan remis), lu (lue de la fiche, pas demandée), sg (suggérée).
 * Ce qu'une réponse appelle au devis (d) :
 *   s la condition, l la ligne du Catalogue, g le groupe (s la séance, p le
 *   programme, m à la maison), r le rang (A dès l'Essentiel, B au Confort,
 *   C à la Signature), p le pourquoi dit à la cliente, w la semaine, f les
 *   bilans concernés, x la ligne qu'elle remplace, q la question qui donne la
 *   quantité.
 *
 * Ces questions sont celles que Yéman a validées sur la maquette (16 et
 * 17 décembre 2026). Le moteur est rubis-vue-pur.ts.
 */

export const BLOCS_COMMUNS_RUBIS: any[] = [
  { id: "tete", t: "La tête", ch: [
    {"id":"locks","l":"Nombre de locks","y":"n","u":"locks","b":"Votre couronne : {locks} locks"},
    {"id":"longueur","l":"Longueur","y":"c","o":["Courtes","Mi-longues","Longues"],"b":"Locks {longueur}"},
    {"id":"calibre","l":"Calibre lu","y":"c","o":["Jumbo","Medium","Mini","Micro","Nano","Pico","Galaxy"],"lu":1,"b":"{locks} locks, calibre {calibre}"},
  ] },
  { id: "lavage", t: "Le lavage", ch: [
    {"id":"lavage_qui","l":"Qui lave","y":"c","o":["La Maison","Elle-même","Les deux"],"b":"Votre lavage : {valeur}","d":[{"s":["in",["Elle-même"]],"l":"8vx6ngqybx","g":"m","r":"A","p":"Son lavage chez elle"},{"s":["in",["Les deux"]],"l":"8vx6ngqybx","g":"m","r":"B","p":"Entre deux venues"},{"s":["in",["Elle-même","Les deux"]],"l":"770avpghh7","g":"m","r":"C","p":"Garder les locks sèches"},{"s":["in",["La Maison","Les deux"]],"l":"PLT·05·ESS·C","g":"p","r":"C","p":"Premier lavage à la Maison","w":4,"f":["f1"]}]},
    {"id":"lavage_maison","l":"Lavage à la Maison","y":"c","o":["Essentiel","Signature","Prestige","Son shampoing"],"sg":1,"b":"KLƆKLƆ™ {valeur} à chaque venue","d":[{"s":["in",["Essentiel"]],"l":"PLT·05·ESS·C","g":"s","r":"A","p":"Lavage doux","f":["f2","f4","f5"]},{"s":["in",["Essentiel"]],"l":"PLT·05·SIG·C","g":"s","r":"B","p":"Lavage approfondi","f":["f2","f4","f5"],"x":"PLT·05·ESS·C"},{"s":["in",["Essentiel"]],"l":"PLT·05·PRE·C","g":"s","r":"C","p":"Lavage complet, masque","f":["f2","f4","f5"],"x":"PLT·05·SIG·C"},{"s":["in",["Signature"]],"l":"PLT·05·SIG·C","g":"s","r":"A","p":"Lavage approfondi","f":["f2","f4","f5"]},{"s":["in",["Signature"]],"l":"PLT·05·PRE·C","g":"s","r":"C","p":"Lavage complet, masque","f":["f2","f4","f5"],"x":"PLT·05·SIG·C"},{"s":["in",["Prestige"]],"l":"PLT·05·PRE·C","g":"s","r":"A","p":"Lavage complet, masque","f":["f2","f4","f5"]},{"s":["in",["Son shampoing"]],"l":"AFA·KLO","g":"s","r":"A","p":"Lavage, son shampoing","f":["f2","f4","f5"]}]},
    {"id":"lavage_rythme","l":"Rythme de lavage","y":"c","o":["Chaque semaine","Deux semaines","Chaque mois","Plus rare"],"b":"Purifier : {valeur}","d":[{"s":["in",["Plus rare"]],"l":"PLT·20·C","g":"s","r":"B","p":"Lavages trop espacés","f":["f2","f4","f5"]}]},
    {"id":"lavage_sait","l":"Sait laver seule","y":"o","o":["Oui","Non"],"b":"Un cours pour laver chez vous","d":[{"s":["in",["Non"]],"l":"ACA·INI·DEC","g":"p","r":"B","p":"Apprendre à laver, hydrater","w":2}]},
  ] },
  { id: "hydratation", t: "L’hydratation", ch: [
    {"id":"jauge_hydratation","l":"Hydratation","y":"e","b":"Hydratation : {valeur} sur 5","d":[{"s":["<=",2],"l":"PLT·10·M","g":"s","r":"A","p":"Locks en manque d’eau","f":["f2","f4","f5"]},{"s":["<=",2],"l":"PLT·10·L","g":"p","r":"B","p":"Tenir l’hydratation gagnée","w":6,"f":["f2","f4","f5"]},{"s":["=",3],"l":"PLT·10·L","g":"s","r":"B","p":"Hydratation à soutenir","f":["f2","f4","f5"]}]},
    {"id":"hydra_dernier","l":"Dernier DÀNDÀN™","y":"c","o":["Ce trimestre","Plus ancien","Jamais"],"lu":1,"b":"Soin DÀNDÀN™ : une fois par trimestre","d":[{"s":["in",["Plus ancien","Jamais"]],"l":"PLT·10·L","g":"s","r":"B","p":"Un soin par trimestre","f":["f2","f5"]}]},
    {"id":"hydra_chez_elle","l":"Chez elle","y":"m","o":["Vapo Hydra","Autre brume","Huile","Rien"],"b":"Chez vous : Vapo Hydra Mist","d":[{"s":["in",["Rien"]],"l":"pr-vapo-hydra-mist-350-ml","g":"m","r":"A","p":"Hydrater entre deux venues"},{"s":["in",["Autre brume","Huile"],{"sans":"Vapo Hydra"}],"l":"pr-vapo-hydra-mist-350-ml","g":"m","r":"B","p":"La brume de la Maison"},{"s":["in",["Vapo Hydra"],{"vieux":1}],"l":"ypz4xlx087","g":"m","r":"B","p":"Recharger son Vapo"}]},
  ] },
  { id: "cuir", t: "Le cuir chevelu", ch: [
    {"id":"jauge_cuir","l":"Cuir chevelu","y":"e","b":"Cuir chevelu : {valeur} sur 5","d":[{"s":["<=",2],"l":"PLT·20·C","g":"s","r":"A","p":"Cuir chevelu à assainir"},{"s":["=",3],"l":"PLT·20·C","g":"s","r":"B","p":"Cuir chevelu à surveiller"},{"s":["<=",2],"l":"ATL·II·VEN·MC","g":"p","r":"C","p":"Quatre venues, −20 %","f":["f2","f5"]}]},
    {"id":"cuir_nature","l":"Nature","y":"c","o":["Sec","Gras","Mixte","Équilibré"],"b":"Cuir chevelu {valeur}","d":[{"s":["in",["Gras"]],"l":"PLT·20·C","g":"s","r":"B","p":"Excès de sébum"}]},
    {"id":"cuir_signes","l":"Signes vus","y":"m","o":["Aucun","Démangeaisons","Tiraillements","Pellicules","Résidus","Odeur","Poux"],"b":"Vu : {valeur}","d":[{"s":["in",["Pellicules"]],"l":"PLT·20·C","g":"s","r":"A","p":"Pellicules à retirer"},{"s":["in",["Résidus"]],"l":"PLT·20·C","g":"s","r":"A","p":"Résidus à dissoudre"},{"s":["in",["Résidus"]],"l":"cwrt1r54mf","g":"s","r":"B","p":"Résidus pris dans les locks"},{"s":["in",["Odeur"]],"l":"PLT·20·C","g":"s","r":"A","p":"Assainir en profondeur"},{"s":["in",["Démangeaisons"]],"l":"PLT·20·C","g":"s","r":"B","p":"Apaiser le cuir chevelu"},{"s":["in",["Poux"]],"l":"1740l5ysxj","g":"s","r":"A","p":"Traitement anti-poux"},{"s":["in",["Poux"]],"l":"SOI·SOWA·P","g":"p","r":"B","p":"Avec contrôle à J+7","x":"1740l5ysxj"},{"s":["in",["Poux"]],"l":"SOI·SOWA·C","g":"p","r":"C","p":"Complet, hydratation et suivi","x":"SOI·SOWA·P"}]},
    {"id":"detox_dernier","l":"Dernier détox","y":"c","o":["Ce trimestre","Plus ancien","Jamais"],"lu":1,"b":"Détox WÈWÈ™ : une fois par trimestre","d":[{"s":["in",["Plus ancien"]],"l":"PLT·20·C","g":"s","r":"B","p":"Un détox par trimestre","f":["f2","f5"]},{"s":["in",["Jamais"]],"l":"PLT·20·C","g":"s","r":"B","p":"Premier détox WÈWÈ™","f":["f2","f5"]}]},
  ] },
  { id: "frequence", t: "La fréquence", ch: [
    {"id":"rythme_reel","l":"Rythme réel","y":"n","u":"semaines","lu":1,"b":"Vous venez toutes les {valeur} semaines"},
    {"id":"rythme_conseille","l":"Rythme conseillé","y":"c","o":["4 semaines","6 semaines","8 semaines","10 semaines"],"sg":1,"b":"Conseillé : toutes les {valeur}"},
    {"id":"rythme_choisi","l":"Rythme choisi","y":"c","o":["4 semaines","6 semaines","8 semaines","10 semaines","12 semaines"],"b":"Votre rythme : toutes les {valeur}","d":[{"s":["in",["4 semaines"]],"l":"sv-forfait-gbeji-fidelite","g":"p","r":"B","p":"Retour à temps, −20 %","w":4,"f":["f2","f5"]},{"s":["in",["6 semaines"]],"l":"sv-forfait-gbeji-fidelite","g":"p","r":"B","p":"Retour à temps, −20 %","w":6,"f":["f2","f5"]},{"s":["in",["4 semaines","6 semaines"]],"l":"FFT·II·01","g":"p","r":"C","p":"Trois mois, −15 %","f":["f2","f5"]},{"s":["in",["8 semaines"]],"l":"ATL·II·VEN·X","g":"p","r":"B","p":"Tenir entre deux reprises","w":4,"f":["f2","f5"]},{"s":["in",["10 semaines"]],"l":"ATL·II·VEN·X","g":"p","r":"B","p":"Tenir entre deux reprises","w":5,"f":["f2","f5"]},{"s":["in",["12 semaines"]],"l":"ATL·II·VEN·X","g":"p","r":"B","p":"Tenir entre deux reprises","w":6,"f":["f2","f5"]},{"s":["in",["8 semaines","10 semaines","12 semaines"]],"l":"ATL·II·VEN·M","g":"p","r":"C","p":"Trois venues, −20 %","f":["f2","f5"]}]},
  ] },
  { id: "evolution", t: "L’évolution", ch: [
    {"id":"meche_cm","l":"Mèche témoin (cm)","y":"n","u":"cm","b":"Mèche témoin : {valeur} cm"},
    {"id":"jauge_racines","l":"Racines","y":"e","b":"Racines : {valeur} sur 5","d":[{"s":["<=",2],"l":"PLT·40·M","g":"s","r":"B","p":"Racines fragilisées","f":["f2","f4","f5"]},{"s":["=",3],"l":"sv-gbeji-sublimation","g":"s","r":"C","p":"Cheveux sortis de la lock","f":["f2","f4","f5"]}]},
    {"id":"jauge_densite","l":"Densité & tenue","y":"e","b":"Densité & tenue : {valeur} sur 5","d":[{"s":["<=",2],"l":"PLT·30·C","g":"s","r":"B","p":"Soin pour la pousse"},{"s":["<=",2],"l":"PLT·30·CUR","g":"p","r":"C","p":"Cure de trois séances","x":"PLT·30·C"}]},
    {"id":"photos","l":"Photos prises","y":"o","o":["Oui","Non"],"b":"Photos gardées dans votre album"},
  ] },
];

export const FICHES_RUBIS: any[] = [
  { id: "f1", nom: "Nouveau projet · démarrage de locks", devis: "Création", bl: [
    { id: "f1_projet", t: "Le projet", ch: [
      {"id":"f1_venue","l":"Elle venait pour une réparation","y":"c","o":["Garder la création","Revenir à la réparation"]},
      {"id":"f1_taille","l":"Taille des locks","y":"c","o":["Larges","Moyennes","Fines","Très fines","Ultra fines","Plus fines"],"sg":1,"b":"Votre projet : {locks} locks {valeur}","d":[{"s":["in",["Larges"]],"l":"ATL·I·JUM","g":"s","r":"A","p":"Création, au nombre de locks"},{"s":["in",["Moyennes"]],"l":"ATL·I·MED","g":"s","r":"A","p":"Création, au nombre de locks"},{"s":["in",["Moyennes"]],"l":"FFT·I·01","g":"p","r":"B","p":"Création, Trousse, deux suivis","x":"ATL·I·MED"},{"s":["in",["Fines"]],"l":"ATL·I·MIN","g":"s","r":"A","p":"Création, au nombre de locks"},{"s":["in",["Fines"]],"l":"FFT·I·02","g":"p","r":"C","p":"Création et trois entretiens","x":"ATL·I·MIN"},{"s":["in",["Très fines"]],"l":"ATL·I·MIC","g":"s","r":"A","p":"Création, au nombre de locks"},{"s":["in",["Ultra fines"]],"l":"ATL·I·NAN","g":"s","r":"A","p":"Création, au nombre de locks"},{"s":["in",["Plus fines"]],"l":"ATL·I·PIC","g":"s","r":"A","p":"Création, au nombre de locks"},{"s":["*"],"l":"prod-trousse-mnd","g":"m","r":"B","p":"Le nécessaire pour commencer"},{"s":["*"],"l":"sv-plt-50-ret-r-c","g":"p","r":"B","p":"Contrôle à trois semaines","w":3},{"s":["*"],"l":"ATL·II·E","g":"p","r":"C","p":"Première reprise des racines","w":6}]},
      {"id":"f1_hesite","l":"Hésite sur la taille","y":"o","o":["Oui","Non"],"b":"Essai de quelques locks conseillé","d":[{"s":["in",["Oui"]],"l":"SUP·30","g":"s","r":"A","p":"Voir avant de choisir"}]},
      {"id":"f1_deja","l":"Déjà eu des locks","y":"c","o":["Jamais","Défaites","À défaire"],"b":"Locks actuelles à défaire d’abord","d":[{"s":["in",["À défaire"],{"max":150}],"l":"PLT·45·STD","g":"s","r":"A","p":"Défaire avant de créer · selon le nombre de locks"},{"s":["in",["À défaire"],{"min":151}],"l":"PLT·45·INT","g":"s","r":"A","p":"Défaire avant de créer"},{"s":["in",["À défaire"]],"l":"PLT·05·ESS·C","g":"s","r":"A","p":"Shampoing après le défaisage"},{"s":["in",["À défaire"]],"l":"ATL·II·L","g":"s","r":"A","p":"Reprise élaborée des racines"}]},
    ] },
    { id: "f1_cheveu", t: "Le cheveu", ch: [
      {"id":"f1_texture","l":"Texture","y":"c","o":["Afro","Métissé","Bouclé","Lisse"],"b":"Cheveu {valeur}","d":[{"s":["in",["Bouclé","Lisse"]],"l":"SUP·02·L","g":"s","r":"A","p":"Préparer un cheveu lisse"}]},
      {"id":"f1_volume","l":"Volume","y":"c","o":["Fins","Moyens","Volumineux"],"b":"Cheveux {valeur}","d":[{"s":["in",["Fins"]],"l":"OPT·FIN","g":"s","r":"A","p":""},{"s":["in",["Volumineux"]],"l":"OPT·VOL","g":"s","r":"A","p":""}],"so":{"Moyens":"compris"},"px":{"Fins":"OPT·FIN","Volumineux":"OPT·VOL"}},
      {"id":"f1_etat","l":"État","y":"m","o":["Vierges","Colorés","Défrisés","Emmêlés","Tressés"],"b":"Cheveux {valeur}","d":[{"s":["in",["Défrisés","Emmêlés"]],"l":"SUP·03·C","g":"s","r":"A","p":"Cheveu à préparer longuement","x":"SUP·02·L"},{"s":["in",["Tressés"]],"l":"SUP·20·C","g":"s","r":"A","p":"Défaire sa coiffure"}]},
      {"id":"f1_longueur_voulue","l":"Longueur voulue","y":"c","o":["La sienne","Plus longues"],"b":"Longueur de départ : {valeur}"},
      {"id":"f1_nat","l":"Cheveux naturels","y":"c","o":["Paquet entier","Forfait"],"so":{"Paquet entier":"75 locks · 25 000 F"},"d":[{"s":["in",["Forfait"]],"l":"NAT·FOR","g":"s","r":"A","p":""}],"px":{"Forfait":"NAT·FOR"},"pxDit":"moins d’un paquet · "},
      {"id":"f1_meches","l":"Combien de paquets","y":"n","u":"paquets","b":"Cheveux naturels : {valeur}","d":[{"s":[">=",1],"l":"pr-cheveux-naturels","g":"s","r":"A","p":"","q":"f1_meches"}]},
    ] },
    /* LES EXTENSIONS (23 décembre 2026) : ses tiges à uniformiser (fixation offerte), ou créées par la Maison. */
    { id: "f1_extensions", t: "Les extensions", ch: [
      {"id":"f1_apporte","l":"Ses extensions","y":"c","o":["Aucune","Elle les apporte","La Maison les crée"],"so":{"Elle les apporte":"tiges à uniformiser","La Maison les crée":"création de la tige"},"pxDit":"par tige · ","px":{"Elle les apporte":"OPT·UNI"},"d":[{"s":["in",["Elle les apporte"]],"l":"OPT·UNI","g":"s","r":"A","p":"","q":"f1_tiges"},{"s":["in",["Elle les apporte"]],"l":"OPT·FIX","g":"s","r":"A","p":"","q":"f1_tiges"}]},
      {"id":"f1_tige_taille","l":"Taille des tiges","y":"c","o":["Court","Mi-long","Long"],"so":{"Court":"prix à poser","Mi-long":"prix à poser","Long":"prix à poser"},"pxDit":"par tige · ","px":{"Court":"OPT·TIG·C","Mi-long":"OPT·TIG·M","Long":"OPT·TIG·L"},"d":[{"s":["in",["Court"]],"l":"OPT·TIG·C","g":"s","r":"A","p":"","q":"f1_tiges"},{"s":["in",["Mi-long"]],"l":"OPT·TIG·M","g":"s","r":"A","p":"","q":"f1_tiges"},{"s":["in",["Long"]],"l":"OPT·TIG·L","g":"s","r":"A","p":"","q":"f1_tiges"}]},
      {"id":"f1_tiges","l":"Nombre de tiges","y":"n","u":"tiges"},
    ] },
    { id: "f1_demarrage", t: "Le démarrage", ch: [
      {"id":"f1_echeance","l":"Échéance","y":"c","o":["Aucune","Mariage","Voyage","Autre date"],"b":"Échéance : {valeur}, dans {f1_semaines} semaines","d":[{"s":["in",["Mariage"]],"l":"STU·C·SIK·1·C","g":"p","r":"B","p":"Coiffée pour son mariage","w":8},{"s":["in",["Mariage"]],"l":"STU·C·SIK·2·C","g":"p","r":"C","p":"Grand jour, avec essai","w":8,"x":"STU·C·SIK·1·C"},{"s":["in",["Autre date"]],"l":"STU·C·EVE·C","g":"p","r":"C","p":"Coiffée pour sa date","w":8}]},
      {"id":"f1_semaines","l":"Dans combien de semaines","y":"n","u":"semaines"},
      {"id":"f1_attentes","l":"Ses attentes","y":"m","o":["Être suivie","Apprendre","En privé"],"b":"Vos attentes : {valeur}","d":[{"s":["in",["Être suivie"]],"l":"sv-plt-50-ret-r-c","g":"p","r":"A","p":"Contrôle à trois semaines","w":3},{"s":["in",["Apprendre"]],"l":"ACA·INI·DEC","g":"p","r":"B","p":"Apprendre à laver, hydrater","w":4},{"s":["in",["Apprendre"]],"l":"ACA·INI·AUT","g":"p","r":"C","p":"Trois cours pour l’autonomie","w":4,"x":"ACA·INI·DEC"},{"s":["in",["En privé"]],"l":"SOUV·CREA","g":"s","r":"C","p":"La Maison pour elle seule"}],"so":{"En privé":"la Maison pour elle seule"}},
      {"id":"f1_budget","l":"Budget d’entretien","y":"c","o":["Voir d’abord","Moins de 25 000","25 000 à 30 000","30 000 à 35 000","35 000 à 45 000","Plus de 45 000"],"u":"par mois"},
    ] },
  ] },
  { id: "f2", nom: "Plan de soin", devis: "Soin", bl: [
    { id: "f2_objectif_bloc", t: "Son objectif", ch: [
      {"id":"f2_objectif","l":"Objectif","y":"c","o":["Hydratation","Pousse","Assainir"],"b":"Votre objectif : {valeur}","d":[{"s":["in",["Hydratation"]],"l":"PLT·10·M","g":"s","r":"A","p":"Son objectif : hydrater"},{"s":["in",["Hydratation"]],"l":"PLT·10·L","g":"p","r":"B","p":"Tenir l’hydratation gagnée","w":6},{"s":["in",["Hydratation"]],"l":"ATL·II·VEN·M","g":"p","r":"C","p":"Trois venues, −20 %"},{"s":["in",["Pousse"]],"l":"PLT·30·C","g":"s","r":"A","p":"Son objectif : la pousse"},{"s":["in",["Pousse"]],"l":"PLT·30·CUR","g":"p","r":"B","p":"Cure de trois séances","x":"PLT·30·C"},{"s":["in",["Assainir"]],"l":"PLT·20·C","g":"s","r":"A","p":"Son objectif : assainir"},{"s":["in",["Assainir"]],"l":"ATL·II·VEN·MC","g":"p","r":"C","p":"Quatre venues, −20 %"}]},
      {"id":"f2_casse","l":"Locks cassantes","y":"o","o":["Oui","Non"],"b":"Locks cassantes : soin anti-casse","d":[{"s":["in",["Oui"]],"l":"PLT·40·M","g":"s","r":"A","p":"Arrêter la casse"},{"s":["in",["Oui"]],"l":"PLT·40·CUR","g":"p","r":"C","p":"Cure de trois séances","x":"PLT·40·M"}]},
      {"id":"f2_rituel","l":"Veut un rituel chez elle","y":"o","o":["Oui","Non"],"b":"Votre rituel en Quatre Temps","d":[{"s":["in",["Oui"]],"l":"prod-trousse-mnd","g":"m","r":"B","p":"Son rituel, tout réuni"},{"s":["in",["Non"]],"l":"ATL·II·VEN·X","g":"p","r":"B","p":"La Maison prend le relais","w":3}]},
    ] },
    { id: "f2_vie", t: "Sa vie", ch: [
      {"id":"f2_exposition","l":"Son quotidien","y":"m","o":["Aucune","Sport","Piscine","Foulard"],"b":"Votre quotidien : {valeur}","d":[{"s":["in",["Sport"]],"l":"PLT·05·SIG·C","g":"s","r":"B","p":"Sueur : lavage approfondi","x":"PLT·05·ESS·C"},{"s":["in",["Piscine"]],"l":"PLT·20·C","g":"s","r":"B","p":"Chlore et sel à retirer"},{"s":["in",["Foulard"]],"l":"pr-bonnet-en-soie-l","g":"m","r":"B","p":"Protéger sous le foulard"}]},
      {"id":"f2_nuit","l":"La nuit","y":"c","o":["Bonnet soie","Foulard coton","Rien"],"b":"Couronner : bonnet de soie chaque nuit","d":[{"s":["in",["Rien"],{"lg":[0,1]}],"l":"pr-bonnet-en-soie-l","g":"m","r":"A","p":"Protéger la nuit"},{"s":["in",["Rien"],{"lg":[2]}],"l":"pr-bonnet-silk-xl","g":"m","r":"A","p":"Protéger la nuit"},{"s":["in",["Foulard coton"]],"l":"pr-bonnet-en-soie-l","g":"m","r":"B","p":"La soie, pas le coton"}]},
      {"id":"f2_produits","l":"Ses produits","y":"m","o":["Gamme MND","Du commerce","Huiles, beurres","Cires, gels","Aucun"],"b":"Produits à arrêter : {valeur}","d":[{"s":["in",["Du commerce"]],"l":"8vx6ngqybx","g":"m","r":"B","p":"Un shampoing pour locks"},{"s":["in",["Cires, gels"]],"l":"PLT·20·C","g":"s","r":"A","p":"Dépôts de cire, gel"},{"s":["in",["Cires, gels"]],"l":"cwrt1r54mf","g":"s","r":"B","p":"Résidus pris dans les locks"},{"s":["in",["Huiles, beurres"]],"l":"PLT·20·C","g":"s","r":"B","p":"Corps gras accumulés"}]},
      {"id":"f2_sensibilites","l":"Sensibilités","y":"m","o":["Aucune","Parfums","Huiles","Colorants","Autre"],"mot":"Autre","b":"Précautions : {valeur}"},
    ] },
  ] },
  { id: "f3", nom: "Expertise", devis: "", bl: [
    { id: "f3_locks", t: "Les locks", ch: [
      {"id":"f3_maturite","l":"Maturité","y":"c","o":["Jeunes","En cours","Mûres"],"sg":1,"b":"Locks {valeur}"},
      {"id":"f3_pointes","l":"Pointes","y":"c","o":["Intactes","Amincies","Cassées"],"b":"Pointes {valeur}"},
      {"id":"f3_elasticite","l":"Élasticité","y":"e","b":"Élasticité : {valeur} sur 5"},
      {"id":"f3_uniformite","l":"Uniformité","y":"e","b":"Régularité des locks : {valeur} sur 5"},
    ] },
    { id: "f3_alertes", t: "Les alertes", ch: [
      {"id":"f3_fusions","l":"Nœuds et fusions","y":"c","o":["Aucune","Quelques-unes","Nombreuses"],"b":"Fusions : {valeur}"},
      {"id":"f3_amincissement","l":"Amincissement","y":"c","o":["Aucun","Léger","Marqué"],"b":"Amincissement {valeur}"},
      {"id":"f3_zones","l":"Zones touchées","y":"m","o":["Devant","Tempes","Sommet","Nuque"],"b":"Zones à surveiller : {valeur}"},
    ] },
    { id: "f3_verdict_bloc", t: "Le verdict", ch: [
      {"id":"f3_verdict","l":"Verdict","y":"c","o":["Restauration","Soin","Couronne saine"],"sg":1,"b":"Verdict : {valeur}"},
      {"id":"f3_priorite","l":"Priorité","y":"c","o":["Urgent","Ce mois","À surveiller"],"sg":1,"b":"Priorité : {valeur}"},
      {"id":"f3_suite","l":"La suite","y":"c","o":["Maintenant","Sur rendez-vous"]},
    ] },
  ] },
  { id: "f4", nom: "Restauration de locks abîmés", devis: "Réparation", bl: [
    /* RÉPARER OU RECOMMENCER (23 décembre 2026) : des locks nées ailleurs, un tracé à refaire,
       plus de volume. Ses souhaits ouvrent les voies à comparer (f4_voies). */
    { id: "f4_projet", t: "Ce qu’elle veut", ch: [
      {"id":"f4_nees","l":"Ses locks sont nées","y":"c","o":["Ici","Ailleurs"],"b":"Locks nées : {valeur}"},
      {"id":"f4_souhaits","l":"Ses souhaits","y":"m","o":["Garder ses locks","Plus de volume","Refaire le tracé","Des locks de même taille"],"b":"Vos souhaits : {valeur}"},
      {"id":"f4_cible","l":"Locks souhaitées","y":"n","u":"locks","b":"Votre souhait : {valeur} locks"},
      {"id":"f4_trace_actuel","l":"Tracé actuel","y":"c","o":["Net","Irrégulier","Inexistant"],"b":"Tracé actuel : {valeur}"},
      {"id":"f4_trace","l":"Tracé voulu","y":"c","o":["Écailles","Carrés","Triangles","Libre"],"b":"Tracé voulu : {valeur}"},
      {"id":"f4_chemin","l":"Le chemin","y":"c","o":["Réparer","Comparer","Recommencer"],"so":{"Réparer":"garder ses locks","Comparer":"réparer ou recommencer","Recommencer":"ouvre la Création, rien à ressaisir"}},
      /* Les mêmes questions que la Création : « Recommencer » les emporte. */
      {"id":"f1_apporte","l":"Ses extensions","y":"c","o":["Aucune","Elle les apporte","La Maison les crée"],"so":{"Elle les apporte":"tiges à uniformiser","La Maison les crée":"création de la tige"},"pxDit":"par tige · ","px":{"Elle les apporte":"OPT·UNI"},"d":[{"s":["in",["Elle les apporte"]],"l":"OPT·UNI","g":"s","r":"A","p":"","q":"f1_tiges"},{"s":["in",["Elle les apporte"]],"l":"OPT·FIX","g":"s","r":"A","p":"","q":"f1_tiges"}]},
      {"id":"f1_tige_taille","l":"Taille des tiges","y":"c","o":["Court","Mi-long","Long"],"so":{"Court":"prix à poser","Mi-long":"prix à poser","Long":"prix à poser"},"pxDit":"par tige · ","px":{"Court":"OPT·TIG·C","Mi-long":"OPT·TIG·M","Long":"OPT·TIG·L"},"d":[{"s":["in",["Court"]],"l":"OPT·TIG·C","g":"s","r":"A","p":"","q":"f1_tiges"},{"s":["in",["Mi-long"]],"l":"OPT·TIG·M","g":"s","r":"A","p":"","q":"f1_tiges"},{"s":["in",["Long"]],"l":"OPT·TIG·L","g":"s","r":"A","p":"","q":"f1_tiges"}]},
      {"id":"f1_tiges","l":"Nombre de tiges","y":"n","u":"tiges"},
    ] },
    { id: "f4_degats", t: "Les dégâts", ch: [
      {"id":"f4_tailles","l":"Tailles des locks","y":"c","o":["Régulières","Un peu inégales","Très inégales"],"b":"Tailles des locks : {valeur}"},
      {"id":"f4_rallonges","l":"Cheveux ajoutés","y":"c","o":["Aucun","Bien greffés","Se défont"],"b":"Cheveux ajoutés : {valeur}"},
      {"id":"f4_lachees","l":"Locks relâchées","y":"n","u":"locks","b":"Locks relâchées : {valeur}"},
      {"id":"f4_fragiles","l":"Zones fragiles","y":"m","o":["Aucune","Devant","Tempes","Sommet","Côtés","Arrière"],"b":"Zones fragiles : {valeur}"},
      {"id":"f4_residus","l":"Résidus dans les locks","y":"m","o":["Aucun","Devant","Sommet","Côtés","Arrière","Partout"],"b":"Résidus : {valeur}","d":[{"s":["in",["Devant","Sommet","Côtés","Arrière","Partout"]],"l":"cwrt1r54mf","g":"s","r":"B","p":"Résidus pris dans les locks"}]},
      {"id":"f4_zones","l":"Zones abîmées","y":"m","o":["Racines","Corps","Pointes"],"b":"Zones abîmées : {valeur}","d":[{"s":["in",["Racines"]],"l":"PLT·40·M","g":"s","r":"B","p":"Renforcer les racines"}]},
      {"id":"f4_touchees","l":"Locks touchées","y":"n","u":"locks","b":"{valeur} locks à reconstruire sur {locks}"},
      {"id":"f4_solidite","l":"Solidité au toucher","y":"e","b":"Solidité : {valeur} sur 5","d":[{"s":["<=",2],"l":"ATL·IV·PROT","g":"p","r":"B","p":"Fibre à reconstruire","w":2}]},
      {"id":"f4_depuis","l":"Depuis quand","y":"c","o":["Récent","Des mois","Des années"],"b":"Depuis : {valeur}"},
    ] },
    { id: "f4_cause", t: "La cause", ch: [
      {"id":"f4_origine","l":"Origine probable","y":"m","o":["Tension","Chimie","Entretien espacé","Casse"],"b":"Cause probable : {valeur}","d":[{"s":["in",["Chimie"]],"l":"ATL·IV·PROT","g":"p","r":"A","p":"Fibre touchée par la chimie","w":2},{"s":["in",["Entretien espacé"]],"l":"prod-trousse-mnd","g":"m","r":"B","p":"Reprendre l’entretien chez elle"},{"s":["in",["Entretien espacé"]],"l":"ACA·INI·DEC","g":"p","r":"C","p":"Apprendre à laver, hydrater","w":2},{"s":["in",["Casse"]],"l":"PLT·40·M","g":"s","r":"B","p":"Arrêter la casse"}]},
      {"id":"f4_couleur","l":"Couleur récente","y":"c","o":["Non","Coloration","Décoloration"],"b":"Couleur récente : soins adaptés","d":[{"s":["in",["Coloration","Décoloration"]],"l":"ATL·IV·PROT","g":"p","r":"A","p":"Après une couleur","w":2},{"s":["in",["Coloration","Décoloration"],{"lg":[0]}],"l":"PLT·60·PC·C","g":"p","r":"B","p":"Trois soins après couleur","w":2,"x":"ATL·IV·PROT"},{"s":["in",["Coloration","Décoloration"],{"lg":[1]}],"l":"PLT·60·PC·M","g":"p","r":"B","p":"Trois soins après couleur","w":2,"x":"ATL·IV·PROT"},{"s":["in",["Coloration","Décoloration"],{"lg":[2]}],"l":"PLT·60·PC·L","g":"p","r":"B","p":"Trois soins après couleur","w":2,"x":"ATL·IV·PROT"}]},
      {"id":"f4_deja","l":"Déjà réparées","y":"c","o":["Jamais","Ici","Ailleurs"],"b":"Déjà réparées : {valeur}","d":[{"s":["in",["Ici"]],"l":"sv-plt-50-ret-r-c","g":"s","r":"A","p":"Contrôle de notre réparation"}]},
    ] },
    { id: "f4_protocole_bloc", t: "Le protocole", ch: [
      {"id":"f4_voies","l":"Voies à comparer","y":"m","o":["Réparation douce","Réparation complète","Reconstruction intensive","Nouveau départ","Aucune"],"so":{"Nouveau départ":"défaire, puis recréer","Aucune":"une seule réparation"}},
      {"id":"f4_defaisage","l":"Le défaisage","y":"c","o":["Essentiel","Intégral"],"px":{"Essentiel":"PLT·45·STD","Intégral":"PLT·45·INT"}},
      {"id":"f4_reprise","l":"La reprise des racines","y":"c","o":["Signature","Essentiel","Aucune"],"b":"Reprise SÍNSIN™ {valeur}","d":[{"s":["in",["Signature"]],"l":"ATL·II·L","g":"s","r":"A","p":"Reprise élaborée des racines"},{"s":["in",["Essentiel"]],"l":"ATL·II·E","g":"s","r":"A","p":"Reprise des racines"}],"px":{"Signature":"ATL·II·L","Essentiel":"ATL·II·E"}},
      {"id":"f4_protocole","l":"Protocole","y":"c","o":["Légère","Essentiel","Profond","ÀLÀLÀ™"],"sg":1,"b":"Réparation FÍNFÍN™ {valeur}","d":[{"s":["in",["Légère"]],"l":"sv-finfin-legere","g":"s","r":"A","p":"Réparation légère"},{"s":["in",["Essentiel"]],"l":"ATL·IV·GBE·C","g":"s","r":"A","p":"Locks fragilisées à reconstruire"},{"s":["in",["Profond"]],"l":"ATL·IV·GBP·C","g":"s","r":"A","p":"Locks très abîmées · deux séances comprises"},{"s":["in",["ÀLÀLÀ™"]],"l":"ATL·IV·ALA·C","g":"s","r":"A","p":"Locks collées à séparer"},{"s":["*"],"l":"sv-plt-50-ret-r-c","g":"p","r":"B","p":"Contrôle après la réparation","w":3}]},
      {"id":"f4_etalement","l":"En combien de fois","y":"c","o":["Une fois","Plusieurs fois"],"b":"Réparation en {valeur}"},
      {"id":"f4_coupe","l":"Coupe partielle","y":"o","o":["Oui","Non"],"b":"Coupe partielle : {valeur}"},
      {"id":"f4_nat","l":"Cheveux naturels","y":"c","o":["Paquet entier","Forfait"],"so":{"Paquet entier":"75 locks · 25 000 F"},"d":[{"s":["in",["Forfait"]],"l":"NAT·FOR","g":"s","r":"A","p":""}],"px":{"Forfait":"NAT·FOR"},"pxDit":"moins d’un paquet · "},
      {"id":"f4_meches","l":"Combien de paquets","y":"n","u":"paquets","b":"Cheveux naturels : {valeur}","d":[{"s":[">=",1],"l":"pr-cheveux-naturels","g":"s","r":"A","p":"","q":"f4_meches"}]},
      {"id":"f4_engagement","l":"Engagement chez elle","y":"e","b":"Votre part : le rituel chez vous","d":[{"s":[">=",4],"l":"prod-trousse-mnd","g":"m","r":"B","p":"Son protocole, tout réuni"},{"s":["<=",2],"l":"PLT·40·M","g":"p","r":"B","p":"La Maison prend le relais","w":3}]},
    ] },
  ] },
  { id: "f5", nom: "Suivi des clientes régulières", devis: "Reprise", bl: [
    { id: "f5_depuis", t: "Depuis sa venue", ch: [
      {"id":"f5_satisfaction","l":"Satisfaction","y":"e"},
      {"id":"f5_evolution","l":"Évolue comme prévu","y":"o","o":["Oui","Non"],"b":"Vos locks évoluent comme prévu"},
      {"id":"f5_desagrements","l":"Désagréments","y":"m","o":["Aucun","Casse","Racines défaites","Peluches","Fusions"],"b":"Vu depuis la dernière fois : {valeur}","d":[{"s":["in",["Casse"]],"l":"PLT·40·M","g":"s","r":"B","p":"Arrêter la casse"},{"s":["in",["Racines défaites"]],"l":"ATL·II·L","g":"s","r":"B","p":"Tenue plus longue","x":"ATL·II·E"},{"s":["in",["Peluches"]],"l":"cwrt1r54mf","g":"s","r":"A","p":"Retirer les peluches"},{"s":["in",["Fusions"]],"l":"sv-finfin-legere","g":"s","r":"B","p":"Séparer sans attendre"}]},
      {"id":"f5_rituel","l":"Rituel suivi","y":"c","o":["Toujours","Parfois","Jamais"],"b":"Rituel chez vous : {valeur}","d":[{"s":["in",["Jamais"]],"l":"PLT·10·L","g":"s","r":"B","p":"La Maison hydrate pour elle"}]},
    ] },
    { id: "f5_aujourdhui", t: "Aujourd’hui", ch: [
      {"id":"f5_reprise","l":"La reprise","y":"c","o":["Essentiel","Signature","Aucune"],"b":"Reprise SÍNSIN™ {valeur}","d":[{"s":["in",["Essentiel"]],"l":"ATL·II·E","g":"s","r":"A","p":"Reprise des racines"},{"s":["in",["Essentiel"]],"l":"ATL·II·L","g":"s","r":"B","p":"Tenue plus longue","x":"ATL·II·E"},{"s":["in",["Signature"]],"l":"ATL·II·L","g":"s","r":"A","p":"Reprise longue tenue"},{"s":["in",["Essentiel","Signature"]],"l":"sv-gbeji-sublimation","g":"s","r":"C","p":"Cheveux sortis de la lock"}]},
      {"id":"f5_style","l":"Envie de changement","y":"c","o":["Aucune","Couleur","Éclat","Coiffure"],"b":"Votre envie : {valeur}","d":[{"s":["in",["Couleur"]],"l":"ATL·III·COU·L","g":"s","r":"A","p":"Son envie de couleur"},{"s":["in",["Couleur"]],"l":"PLT·60·CL·C","g":"s","r":"B","p":"Couleur et brillance","x":"ATL·III·COU·L"},{"s":["in",["Éclat"]],"l":"ATL·III·LUM·C","g":"s","r":"A","p":"Son envie de brillance"},{"s":["in",["Coiffure"]],"l":"PLT·50·STY·S","g":"s","r":"A","p":"Repartir coiffée"},{"s":["in",["Coiffure"]],"l":"PLT·50·EVE·C","g":"s","r":"C","p":"Coiffure de grand jour","x":"PLT·50·STY·S"}]},
      {"id":"f5_reassort","l":"À réapprovisionner","y":"m","o":["Vapo Hydra","Recharge Spray","Shampoing","Bonnet soie","Trousse MND"],"b":"À emporter : {valeur}","d":[{"s":["in",["Vapo Hydra"]],"l":"pr-vapo-hydra-mist-350-ml","g":"m","r":"A","p":"Réassort demandé"},{"s":["in",["Recharge Spray"]],"l":"ypz4xlx087","g":"m","r":"A","p":"Réassort demandé"},{"s":["in",["Shampoing"]],"l":"8vx6ngqybx","g":"m","r":"A","p":"Réassort demandé"},{"s":["in",["Bonnet soie"]],"l":"pr-bonnet-en-soie-l","g":"m","r":"A","p":"Réassort demandé"},{"s":["in",["Trousse MND"]],"l":"prod-trousse-mnd","g":"m","r":"A","p":"Réassort demandé"}]},
      {"id":"f5_abonnement","l":"Abonnement","y":"o","o":["Oui","Non"],"b":"Abonnement GBÈJÍ™ proposé","d":[{"s":["in",["Oui"]],"l":"FFT·II·01","g":"p","r":"B","p":"Trois mois, −15 %"}]},
    ] },
  ] },
];
