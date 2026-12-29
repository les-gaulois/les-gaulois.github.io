/** Ce que disent les refus du serveur. Un test vérifie qu'aucun code des comptes et de la Direction n'est oublié. */
export const ERROR_MESSAGES: Record<string, string> = {
  network: "Le serveur ne répond pas pour l'instant. Réessayez dans un moment.",
  not_signed_in: "Connectez-vous d'abord avec Discord.",
  not_validated: "Votre compte attend encore la validation d'un officier.",
  suspended: "Ce compte est suspendu.",
  forbidden: "Votre rôle ne permet pas cette action.",
  rate_limited: "Trop d'actions en une minute : patientez un instant.",
  invalid_request: "Cette demande n'est pas valable. Rechargez la page.",
  not_on_yourself: "Vous ne pouvez pas faire cela sur votre propre compte.",
  user_not_found: "Ce compte n'existe pas.",
  founder_exists: "Le clan a déjà un fondateur.",
  founder_cannot_leave: "Le fondateur doit d'abord transmettre son rôle : le clan ne peut pas rester sans fondateur.",
  target_not_validated: "Ce compte n'est pas validé.",
  target_not_suspended: "Ce compte n'est pas suspendu.",
  invalid_reason: "Indiquez une raison, en 300 caractères au plus.",
  invalid_note: "Le message ne doit pas dépasser 300 caractères.",

  roster_incomplete: "La liste des membres reçue est incomplète : elle n'a pas été prise en compte.",
  discord_required: "Connectez-vous avec Discord : c'est là qu'un officier vous reconnaît.",
  invalid_title: "Donnez un titre, en 120 caractères au plus.",
  invalid_body: "Écrivez un texte, en 2 000 caractères au plus.",
  invalid_url: "Le lien doit commencer par https:// et ne contenir aucune espace.",
  invalid_start: "Choisissez une date à venir.",
  news_not_found: "Cette publication n'existe plus.",
  already_validated: "Votre compte est déjà validé.",
  invalid_claim: "Indiquez votre pseudo OpenFront ou votre identifiant public.",
  invalid_profile_link: "Ce n'est pas le lien d'un profil OpenFront. Il commence par https://openfront.io/player/",
  request_open: "Vous avez déjà une demande en cours.",
  no_open_request: "Vous n'avez aucune demande en cours.",
  ambiguous_pseudo: "Plusieurs membres portent ce pseudo : indiquez plutôt votre identifiant public.",
  already_linked: "Ce joueur OpenFront est déjà lié à un compte. Parlez-en à un officier sur Discord.",
  request_not_found: "Cette demande n'existe plus.",
  request_closed: "Cette demande a déjà été traitée.",
  member_in_roster: "Ce compte est déjà relié à un membre de la liste officielle : sa demande n'est pas à refaire.",

  invalid_repeat: "Choisissez de 2 à 12 semaines.",
  event_over: "Cet événement est passé, ou n'existe plus.",
  invalid_question: "Posez une question, en 200 caractères au plus.",
  invalid_options: "Donnez de 2 à 6 choix différents, de 80 caractères au plus chacun.",
  invalid_close: "La fin du sondage doit tomber dans les 90 prochains jours.",
  poll_not_found: "Ce sondage n'existe plus.",
  poll_closed: "Ce sondage est fermé.",
  invalid_option: "Ce choix n'existe pas. Rechargez la page.",
  too_many_polls: "Trois sondages sont déjà ouverts : fermez-en un avant d'en lancer un autre.",

  invalid_idea: "Écrivez votre idée en 10 à 500 caractères.",
  too_many_ideas: "Vous avez déjà 3 idées à l'étude : attendez une décision, ou retirez-en une.",
  idea_not_found: "Cette idée n'existe plus.",
  idea_closed: "Cette idée a déjà reçu une décision : elle ne se soutient plus.",
  own_idea: "C'est votre idée : seuls les autres membres peuvent la soutenir.",
  invalid_status: "Cette décision n'existe pas. Rechargez la page.",

  invalid_pick: "Indiquez le pseudo d'un membre, tel qu'il est dans la liste officielle.",
  pick_not_in_roster: "Ce pseudo n'est pas dans la liste officielle du clan. Vérifiez l'orthographe, ou attendez la prochaine relecture de la liste.",
  pick_ambiguous: "Plusieurs membres portent ce pseudo dans la liste officielle : le site ne peut pas savoir lequel est choisi.",
  pick_not_found: "Aucun Gaulois de la semaine n'est affiché en ce moment.",

  invalid_game: "Collez le lien de votre salon, copié dans OpenFront : une adresse https://openfront.io/ qui contient /game/, ou le code de la partie.",
  invalid_format: "Ce format de salon n'existe pas. Rechargez la page.",
  invalid_vocal: "Ce vocal n'est pas dans la liste du clan. Rechargez la page, puis choisissez votre vocal.",
  call_too_soon: "Vous venez de prévenir les Gaulois : attendez une minute avant un nouvel appel.",

  invalid_webhook: "Collez le lien d'un webhook de Discord : une adresse https://discord.com/api/webhooks/…, copiée dans les réglages du salon.",
  invalid_role: "Collez l'identifiant du rôle : un nombre de 17 à 20 chiffres, pas son nom.",
  discord_not_set: "Aucun salon Discord n'est réglé : enregistrez d'abord un lien.",
  invalid_salon: "Ce salon n'existe pas sur le site.",
  test_too_soon: "Un essai vient de partir : attendez quelques secondes avant le suivant.",
  no_live_call: "Votre appel est terminé : lancez-en un nouveau pour faire un ping.",

  invalid_plan: "Choisissez l'heure en cours ou l'une des onze suivantes. Rechargez la page si l'heure a changé.",
  member_not_shown: "Ce membre ne se montre plus sur le mur : il ne reçoit pas de GG.",
  own_gg: "On ne s'envoie pas de GG à soi-même.",
  invalid_goal: "Indiquez de 1 à 10 000 victoires, ou un clan du classement, autre que GAL.",
  goal_not_found: "Aucun objectif n'est fixé pour cette semaine.",
  invalid_voice: "Collez le lien d'un salon du serveur Discord : une adresse https://discord.com/channels/…, copiée par un clic droit sur le salon.",
  invalid_prediction: "Indiquez un nombre de victoires, de 0 à 10 000.",
  invalid_stake: "Misez de 0 à 1 000 statères.",
  prediction_placed: "Votre pronostic est déjà posé : il ne change plus.",
  prediction_closed: "Les pronostics de cette semaine sont clos. Rechargez la page pour la semaine suivante.",
  // Les refus du règlement des pronostics, lus seulement par scripts/regler-pronostics.ts.
  invalid_week: "Cette semaine n'est pas valable.",
  week_not_over: "Cette semaine n'est pas encore finie.",

  invalid_message: "Ce message n'est pas valable. Rechargez la page.",
  message_empty: "Écrivez un texte, ou ajoutez une carte ou une image en grand.",
  message_too_long: "Le texte du message dépasse 2 000 caractères.",
  too_many_embeds: "10 embeds au plus par message.",
  embed_empty: "Un embed est vide : donnez-lui un titre, une description, un champ, une image, un auteur ou un pied de page.",
  embed_incomplete: "Un auteur a besoin d'un nom, un pied de page d'un texte, et un champ d'un nom et d'une valeur.",
  embed_too_long: "Un texte d'embed dépasse sa limite : titre 256, description 4 096, nom de champ 256, valeur 1 024, pied de page 2 048, auteur 256 caractères.",
  embeds_too_long: "L'ensemble des embeds dépasse 6 000 caractères.",
  too_many_fields: "25 champs au plus par embed.",
  invalid_username: "Le nom du robot : 80 caractères au plus, sans « discord » ni « clyde », et ni « everyone » ni « here » : Discord les refuse.",
  invalid_thread: "Le nom du fil : 100 caractères au plus.",
  message_too_soon: "Un message vient de partir : attendez quelques secondes avant le suivant.",
  message_not_found: "Ce message n'est plus dans la liste. Rechargez la page.",
  message_removed: "Ce message est déjà retiré du salon.",
  message_busy: "Un changement de ce message est déjà en route : attendez quelques secondes.",
  message_unknown: "Discord n'a pas donné le numéro de ce message : retirez-le directement dans Discord.",
  message_other_webhook: "Ce salon a changé de webhook depuis l'envoi : seul l'ancien pouvait retirer ce message. Retirez-le directement dans Discord.",
  message_autre_forme: "Discord ne laisse pas un message changer de sorte : gardez la carte, ou les images en grand, comme à l'envoi.",
  robot_absent: "Le robot n'a pas encore lu les salons de Discord. Réessayez dans un moment.",
  remove_failed: "Le serveur n'a pas pu demander le retrait à Discord. Réessayez dans un moment.",
  invalid_salon_name: "Donnez un nom au salon, en 60 caractères au plus.",
  salon_name_taken: "Un salon porte déjà ce nom.",
  webhook_taken: "Ce webhook est déjà dans la liste, sous un autre nom.",
  too_many_salons: "20 salons au plus : retirez-en un d'abord.",
  invalid_image_name: "Donnez un nom à l'image, en 60 caractères au plus.",
  image_name_taken: "Une image de l'inventaire porte déjà ce nom.",
  image_already_saved: "Cette image est déjà dans l'inventaire.",
  inventory_full: "L'inventaire est plein : 200 images au plus. Retirez-en une d'abord.",
  inventory_too_heavy: "L'inventaire dépasserait 500 Mo : retirez des images avant d'en ajouter.",
  image_not_on_server: "L'image n'est pas sur le serveur : choisissez-la de nouveau.",
  saved_image_not_found: "Cette image n'est plus dans l'inventaire. Rechargez la page.",
  image_too_large: "Cette image dépasse 8 Mo : réduisez-la avant de l'envoyer.",
  invalid_image: "Choisissez une image PNG, JPEG, GIF ou WebP.",
  image_upload_failed: "L'image n'a pas pu être déposée sur le serveur. Réessayez dans un moment.",
  too_many_images: "10 images en grand au plus par message.",
  image_description_too_long: "La description d'une image dépasse 1 024 caractères.",
  gallery_with_embeds: "Les images en grand et les embeds ne vont pas dans un même message : envoyez-les en deux messages.",
  gallery_too_long: "Le texte et les descriptions des images dépassent 4 000 caractères en tout.",

  // La carte de l'alliance (migration 20261113000400_alliances_sur_la_carte).
  no_map_access: "Ce compte n'a pas accès à la carte de l'alliance. Un joueur d'un clan allié entre avec le lien d'invitation que lui donne l'encadrement de GAL.",
  invalid_alliance: "Donnez à l'alliance un nom de 2 à 40 caractères et choisissez une couleur.",
  alliance_name_taken: "Une alliance porte déjà ce nom.",
  alliance_not_found: "Cette alliance n'existe plus. Rechargez la page.",
  too_many_alliances: "12 alliances au plus : supprimez-en une d'abord.",
  invalid_clan: "Un tag de clan s'écrit avec 2 à 5 lettres ou chiffres, comme sur la carte.",
  too_many_clans: "30 clans au plus par alliance.",
  clan_not_allied: "Ce clan n'est pas dans l'alliance de GAL, ni dans une alliance amie pour une invitation.",
  invalid_invite: "Indiquez le pseudo du joueur invité, en 2 à 24 caractères.",
  too_many_invites: "30 invitations attendent déjà : annulez-en une, ou attendez qu'elles servent.",
  invite_not_found: "Cette invitation n'est plus en attente. Rechargez la page.",
  already_gaulois: "Vous êtes déjà un Gaulois validé : la carte de l'alliance vous est ouverte sans invitation.",
  invite_invalid: "Ce lien d'invitation a déjà servi, a été annulé, a plus de 7 jours, ou son clan n'est plus allié. Demandez-en un nouveau à l'encadrement de GAL.",
  invalid_alias: "Choisissez un nom de 2 à 24 caractères pour la carte de l'alliance.",
  ally_not_found: "Ce joueur n'est plus dans la liste, ou sa demande a déjà été traitée. Rechargez la page.",
  invalid_troops: "Indiquez un nombre de troupes, de 0 à 1 000 milliards.",
  invalid_zone: "Cette zone n'est pas valable : donnez-lui un nom de 2 à 40 caractères, et dessinez-la dans un cadre d'un million de pixels au plus.",
  empty_zone: "La zone est vide : dessinez au moins un pixel de terre.",
  too_many_zones: "80 zones au plus : supprimez-en une d'abord.",
  zone_overlap: "Cette zone passe sur une autre, enregistrée entre-temps. La carte se relit et retire ses pixels du dessin : enregistrez de nouveau.",
  too_many_clan_zones: "20 zones au plus par clan : supprimez-en une de votre clan d'abord.",
  no_alliance: "Rangez d'abord GAL dans une alliance : les zones sont celles de notre alliance.",
  zone_not_found: "Cette zone n'existe plus. Rechargez la page.",
  too_many_pending_zones: "Trop de zones attendent déjà l'accord de l'encadrement de GAL (dix par clan, trente en tout) : attendez sa réponse avant d'en dessiner ou d'en modifier une autre.",
  zone_changed: "Cette zone vient d'être modifiée : regardez sa nouvelle version avant de répondre.",
  zone_overlap_review: "Cette zone passe sur une zone acceptée entre-temps : modifiez-la pour qu'elle n'y passe plus, ou refusez-la.",
  invalid_state: "Cet état de zone n'existe pas. Rechargez la page.",
  invalid_order: "L'ordre des zones a changé entre-temps. Rechargez la page.",
  too_fast: "Doucement : un message toutes les deux secondes, quinze par minute au plus.",

  // La connexion par un code tapé dans le Discord du clan (supabase/functions/code-discord).
  code_format: "Recopiez les 8 signes du code que le robot vous a montré, avec ou sans le tiret.",
  code_invalid: "Ce code n'est pas bon, a déjà servi ou a plus de 5 minutes. Tapez de nouveau /code dans le Discord du clan.",
  code_busy: "Trop de codes faux ont été essayés en une minute : patientez un instant, puis réessayez.",
  code_unavailable: "La connexion par code ne répond pas pour l'instant. Dans un moment, tapez de nouveau /code dans le Discord du clan, ou connectez-vous avec Discord.",
  code_replayed: "Ce code n'a pas pu être créé. Tapez de nouveau /code dans le Discord du clan.",
  too_many_codes: "Cinq codes en dix minutes : attendez un peu avant d'en demander un autre.",
  discord_taken: "Votre compte Discord a déjà un compte sur le site, ouvert avec un code. Déconnectez-vous, puis connectez-vous avec un code : tapez /code dans le Discord du clan.",
  invalid_tenue: "Cette tenue n'est pas dans le vestiaire. Rechargez la page.",
  invalid_parties: "Les parties envoyées pour les statères sont mal formées : rien n'a été noté.",

  // La boutique et la pochette surprise du village (migration 20261113001900_village_boutique).
  no_gaulois: "Créez d'abord votre Gaulois dans le vestiaire, puis enregistrez-le.",
  unknown_objet: "Cet objet n'est pas en vente. Rechargez la page.",
  objet_gratuit: "Cet objet est gratuit : il est déjà dans votre vestiaire.",
  deja_possede: "Vous avez déjà cet objet.",
  solde_insuffisant: "Vous n'avez pas assez de statères.",
  // Le prix de la boutique a changé entre l'affichage et le clic (revue de sécurité du 14 novembre 2026).
  prix_change: "Le prix vient de changer : regardez le nouveau avant d'acheter.",

  // Le marché du village (contrat : `RefusMarche` de src/lib/village/contrat.ts). Les refus qu'il partage avec la boutique
  // (`deja_possede`, `solde_insuffisant`) sont à la boutique ; le marché a ses propres mots dans `ecran-marche.ts`.
  pas_possede: "Cet objet n'est plus dans votre inventaire.",
  objet_porte: "Votre Gaulois porte cet objet : enlevez-le d'abord, dans « Mon Gaulois ».",
  achete_au_marche: "Un objet acheté au marché ne se remet pas en vente.",
  prix_invalide: "Ce prix n'est pas accepté : un nombre entier, de 1 à 1 000 000 de statères.",
  trop_d_offres: "Vous avez déjà toutes vos offres ouvertes : retirez-en une d'abord.",
  offre_fermee: "Cette offre n'est plus ouverte : elle est vendue, retirée ou finie.",
  offre_a_soi: "C'est votre offre : elle se retire, elle ne s'achète pas.",
  objet_grave: "Cet objet porte une plaque de la forge : effacez-la d'abord pour le vendre.",

  // La boutique tournante et les demandes d'achat (contrat : `RefusBoutique` et `RefusMarche`, migration
  // 20261119000100_marche_tournant_et_demandes).
  hors_rayon: "Cet objet n'est pas en rayon cette semaine : demandez-le au marché, ou attendez son retour.",
  // La boutique retirée le 30 novembre 2026 (migration 20261130010000) : ses fonctions d'achat refusent.
  boutique_fermee: "La boutique a laissé la place au marché et aux boosters : cherchez l'objet au marché.",
  deja_demande: "Vous demandez déjà cet objet au marché.",
  trop_de_demandes: "Vous avez déjà toutes vos demandes ouvertes : retirez-en une d'abord.",
  demandes_du_jour: "Vous avez posé assez de demandes pour aujourd'hui. Revenez demain.",
  demande_fermee: "Cette demande n'est plus ouverte : elle est servie, retirée ou finie.",
  demande_a_soi: "C'est votre demande : elle se retire, elle ne se sert pas.",

  // La forge du village (contrat : `RefusForge` de src/lib/village/contrat.ts, migration 20261114001000_village_forge). Les
  // refus qu'elle partage avec la boutique et le marché sont plus haut ; elle a ses propres mots dans `forge.ts`.
  objet_non_gravable: "Seuls les objets se gravent : ni le corps, ni le visage, ni une case vide.",
  partie_inconnue: "Cette partie n'est pas dans votre journal des statères. Rechargez la page.",
  deja_grave: "Cet objet porte déjà cette plaque.",
  pas_grave: "Cet objet n'a pas de plaque.",

  // La fusion à la forge (contrat : `RefusFusion`, migration 20261116000300_divin_et_fusion). Les refus qu'elle partage avec
  // le marché ont leurs propres mots dans `fusion.ts`.
  fusion_invalide: "Cette fusion n'est pas valable. Rechargez la page.",
  raretes_melangees: "Une fusion prend des objets d'une seule rareté.",
  rarete_sans_fusion: "Les objets de cette rareté ne se fondent pas.",

  // Les familiers du Gaulois (contrat : `RefusFamiliers` de src/lib/village/contrat.ts, migration
  // 20261115000800_familiers_du_gaulois). Les refus qu'ils partagent avec la boutique sont plus haut ; `pas_possede` a ses
  // propres mots dans `familiers.ts`.
  tout_possede: "Vous avez déjà tous les familiers : la pochette n'a plus rien à vous donner.",
  unknown_familier: "Ce familier n'existe pas. Rechargez la page.",

  // La pochette des bannières (contrat : `RefusBannieres`, migration 20261116000100_pochette_des_bannieres). `tout_possede`
  // y a ses propres mots, dans `bannieres.ts`.
  pochette_seulement: "Cette bannière ne s'achète pas : elle ne sort que du booster des trésors.",

  // Les bannières du Gaulois (contrat : `RefusBannieres` de src/lib/village/contrat.ts, migration
  // 20261115000900_bannieres_du_gaulois). `deja_possede` et `pas_possede` ont leurs propres mots dans `bannieres.ts`.
  unknown_banniere: "Cette bannière n'existe pas. Rechargez la page.",

  // La pochette de statères (contrat : `RefusPochetteStateres`, migration 20261116000800_pochette_de_stateres).
  plafond_du_jour: "Vous avez ouvert vos dix pochettes de statères d'aujourd'hui. Revenez demain.",

  // Le sentier des Gaulois (contrat : `RefusDuSentier`, migration 20261116001100_sentier_des_gaulois).
  saison_fermee: "Aucune saison du sentier n'est en cours.",
  unknown_palier: "Ce palier n'existe pas. Rechargez la page.",
  palier_pas_atteint: "Ce palier n'est pas encore atteint.",
  deja_pris: "Vous avez déjà pris l'objet de ce palier.",
  etal_change: "L'étal a changé : il se renouvelle à minuit. Rechargez la page.",

  // La loterie du mardi (contrat : `RefusLoterie`, migration 20261116001200_loterie_du_lundi).
  aucun_billet: "Vous n'avez pas de billet pour ce tirage : il faut d'abord rapporter des points au clan dans sa semaine.",
  plafond_billets: "Vous ne pouvez pas acheter plus de billets que vous n'en avez gagné.",
  tirage_fait: "Le tirage vient d'avoir lieu. Rechargez la page.",

  // Les Gaulois uniques (contrat : `RefusModeles` de src/lib/village/contrat.ts, migration 20261115001000_gaulois_uniques).
  // `deja_possede` et `tout_possede` ont leurs propres mots dans `modeles.ts`.
  unknown_modele: "Ce Gaulois unique n'existe pas. Rechargez la page.",

  // L'onglet « Village » de la Direction : les prix et les chances (migration 20261113002100_village_direction).
  prix_invalides: "Chaque prix est un nombre entier de statères, de 1 à 1 000 000, et chaque rareté coûte plus que la précédente.",
  prix_pochette_invalide: "Le prix de la pochette est un nombre entier de statères, de 1 à 1 000 000.",
  chances_invalides: "Les chances sont des nombres entiers de 0 à 100, qui font 100 en tout.",
  rarete_sans_objet: "Une rareté qui n'a aucun objet à vendre ne peut pas avoir de chance dans la pochette.",

  // Le mode GOD du village, l'essai sans trace du pilote (migration 20261116000900_village_mode_god).
  mode_god: "Le mode GOD est allumé : le marché, les mises et les défis entre membres sont fermés pendant l'essai. Éteignez-le dans la Direction, onglet Village.",
  offres_ouvertes: "Vous avez une offre ouverte au marché : retirez-la avant d'allumer le mode GOD.",

  // Le don de statères, le panneau d'un seul compte (migration 20261117000200_don_de_stateres).
  unknown_member: "Ce membre n'a plus de compte validé. Actualisez la page.",

  // Le duel des Gaulois, « Coup pour coup » (contrat : `REFUS_DU_DUEL` de src/lib/village/contrat-duel.ts, migration
  // 20261122000100_duel_des_gaulois).
  duel_ferme: "Le duel n'est pas encore ouvert.",
  main_invalide: "Il faut une carte par emplacement, chacune à sa place. Rechargez la page.",
  carte_non_possedee: "Une carte de cette main n'est plus dans votre garde-robe.",
  main_trop_chere: "Cette main coûte plus que les 12 points de la bourse.",
  partie_en_cours: "Un duel attend d'être fini : reprenez-le d'abord.",
  adversaire_inconnu: "Ce Gaulois ne peut plus être défié. Rechargez la page.",
  pas_de_boss: "Pas de boss aujourd'hui.",
  trop_de_duels: "Trente duels aujourd'hui : revenez demain.",
  duel_inconnu: "Ce duel n'existe pas. Rechargez la page.",
  partie_finie: "Ce duel est déjà fini.",
  mauvaise_manche: "Cette manche est déjà jouée. Rechargez la page.",
  carte_au_repos: "Cette carte se repose : choisissez-en une autre.",

  // « La main de Gaulois », le nouveau duel de cartes (contrat : `REFUS_DE_LA_MAIN` de src/lib/village/contrat-main.ts,
  // migration 20261128002000_main_de_gaulois). Il reprend aussi partie_en_cours, duel_inconnu, partie_finie et mauvaise_manche.
  main_fermee: "La main de Gaulois n'est pas encore ouverte.",
  paquet_invalide: "Ce paquet est mal formé. Rechargez la page.",
  paquet_refuse: "Ce paquet ne suit pas les règles : de 20 à 30 cartes, une carte de base trois fois au plus, les autres une seule fois, et trois cartes légendaires, de saison ou divines au plus.",
  paquet_non_possede: "Une carte de ce paquet n'est plus dans votre garde-robe.",
  familier_non_possede: "Ce familier n'est pas à vous : choisissez-en un autre.",
  paquet_inconnu: "Ce paquet n'est pas enregistré. Rechargez la page.",
  cartes_invalides: "Ces cartes ne sont pas dans votre main. Rechargez la page.",
  defausse_refusee: "Cette défausse n'est pas permise : une seule par manche, de une à trois cartes.",
  pose_refusee: "Cette pose prend trop de places pour cette manche.",
  // La version 3 (migration 20261130003000_main_de_gaulois_v3) : le deck, le chef et la réserve.
  deck_refuse: "Ce deck ne suit pas les règles : une fétiche du paquet qui n'est pas un piège, et une réserve de trois cartes au plus, hors du paquet.",
  chef_non_possede: "Ce chef est celui d'un Gaulois unique que vous n'avez pas.",
  chef_refuse: "Pas de chef à jouer : il a déjà servi, ou l'augure a déjà montré la main d'en face.",
  reserve_non_possedee: "Une carte de cette réserve n'est plus dans votre garde-robe.",
  reserve_refusee: "La réserve ne sert qu'une fois par duel, et une carte prise n'y entre pas.",

  // Les salles en direct de la main de Gaulois (contrat : `REFUS_DES_SALLES_DE_LA_MAIN` de
  // src/lib/village/contrat-main-salles.ts, migration 20261129001000_main_de_gaulois_salles). Elles reprennent aussi les
  // refus des salles du duel, plus bas.
  bourse_depassee: "Ce paquet dépasse la bourse des salles misées : 28 points au plus, sans familier. Jouez le paquet de départ ou un paquet moins rare.",
  cartes_deja_posees: "Vos cartes sont déjà posées : on attend l'autre Gaulois.",

  // Les salles en direct du duel (contrat : `REFUS_DES_SALLES` de src/lib/village/contrat-salles.ts, migration
  // 20261122001000_duel_salles_en_direct).
  salle_inconnue: "Cette salle n'existe pas. Rechargez la page.",
  match_en_cours: "Un match vous attend déjà : finissez-le d'abord.",
  trop_de_matchs: "Dix matchs avec mise aujourd'hui : revenez demain.",
  match_inconnu: "Ce match n'existe pas. Rechargez la page.",
  match_fini: "Ce match est déjà fini.",
  deja_pose: "Votre carte est déjà posée : on attend l'autre Gaulois.",

  // Le casino des Gaulois (contrat : `REFUS_DU_CASINO` de src/lib/village/contrat-casino.ts, migration
  // 20261123000100_casino_des_gaulois). `rate_limited`, `not_validated`, `no_gaulois`, `mode_god` et `solde_insuffisant`
  // sont plus haut.
  casino_ferme: "Le casino est fermé pour l'instant.",
  pari_invalide: "Ce pari n'est pas valable : des jetons de 10, 20, 50, 100 ou 200 statères. Rechargez la page.",
  mise_trop_haute: "200 statères au plus de mise de départ.",
  casino_plafond: "Cette mise dépasse ce qu'il vous reste à miser aujourd'hui, tous jeux compris.",
  main_en_cours: "Une main vous attend à cette table : finissez-la d'abord.",
  pas_de_main: "Cette main est déjà finie. Rechargez la page.",
  main_changee: "Cette main a déjà avancé. Rechargez la page.",
  coup_refuse: "Ce coup n'est pas permis maintenant.",
  delai: "Le serveur n'a pas répondu à temps : le coup a pu partir, la bourse se relit. Si cela dure, rechargez la page.",
  // La grande table du casino, le poker en direct (migration 20261129006000_casino_grande_table).
  table_fermee: "La grande table est fermée pour l'instant : la partie en cours se finit, aucune autre ne commence.",
  deja_assis: "Vous êtes déjà assis à la partie en cours.",
  pas_appele: "Ce n'est pas encore votre tour de prendre place : attendez l'appel de la file.",
  limite_du_jour: "Cinq parties aujourd'hui à la grande table : c'est le plus. Revenez demain.",

  // La vie du village : les bulles et l'état vocal (migration 20261113002300_village_vie).
  invalid_plafond: "Indiquez un plafond de 0 à 100 dollars, au centime près.",
  invalid_releve: "Le relevé de la vie du village est mal formé : rien n'a été noté.",
};

export function errorMessage(code: string): string {
  return ERROR_MESSAGES[code] ?? "Une erreur inattendue est survenue.";
}

/**
 * Les refus que peut voir un joueur allié dans la fenêtre « Alliance » de la carte, en anglais (13 novembre 2026 : la
 * fenêtre se lit en français ou en anglais, `src/lib/alliance/langue.ts`). Un test vérifie que chaque refus de la carte de
 * l'alliance et de la connexion par code y est. La gestion, réservée à l'encadrement, reste en français.
 */
export const ERROR_MESSAGES_EN: Record<string, string> = {
  network: "The server is not responding right now. Try again in a moment.",
  not_signed_in: "Sign in with Discord first.",
  suspended: "This account is suspended.",
  forbidden: "Your role does not allow this action.",
  rate_limited: "Too many actions in one minute: wait a moment.",
  invalid_request: "This request is not valid. Reload the page.",
  discord_required: "Sign in with Discord: that is where an officer recognises you.",

  no_map_access: "This account has no access to the alliance map. A player from an allied clan joins with the invitation link given by the GAL leadership.",
  invalid_alliance: "Give the alliance a name of 2 to 40 characters and pick a colour.",
  alliance_name_taken: "An alliance already has this name.",
  alliance_not_found: "This alliance no longer exists. Reload the page.",
  too_many_alliances: "12 alliances at most: delete one first.",
  invalid_clan: "A clan tag has 2 to 5 letters or digits, as on the map.",
  too_many_clans: "30 clans at most per alliance.",
  clan_not_allied: "This clan is not in GAL's alliance, nor in a friendly alliance for an invitation.",
  invalid_invite: "Give the invited player's name, 2 to 24 characters.",
  too_many_invites: "30 invitations are already waiting: cancel one, or wait until they are used.",
  invite_not_found: "This invitation is no longer waiting. Reload the page.",
  already_gaulois: "You are already a validated GAL member: the alliance map is open to you without an invitation.",
  invite_invalid: "This invitation link has already been used, was cancelled, is more than 7 days old, or its clan is no longer allied. Ask the GAL leadership for a new one.",
  invalid_alias: "Choose a name of 2 to 24 characters for the alliance map.",
  ally_not_found: "This player is no longer in the list, or their request has already been handled. Reload the page.",
  invalid_troops: "Enter a number of troops, from 0 to 1,000 billion.",
  invalid_zone: "This zone is not valid: give it a name of 2 to 40 characters, and draw it within a frame of one million pixels at most.",
  empty_zone: "The zone is empty: draw at least one land pixel.",
  too_many_zones: "80 zones at most: delete one first.",
  zone_overlap: "This zone runs over another one saved in the meantime. The map reloads and removes its pixels from the drawing: save again.",
  too_many_clan_zones: "20 zones at most per clan: delete one of your clan's first.",
  no_alliance: "First put GAL in an alliance: the zones belong to our alliance.",
  zone_not_found: "This zone no longer exists. Reload the page.",
  too_many_pending_zones: "Too many zones are already awaiting the GAL leadership's approval (ten per clan, thirty in all): wait for its answer before drawing or editing another one.",
  zone_changed: "This zone has just been changed: look at its new version before answering.",
  zone_overlap_review: "This zone now runs over a zone accepted in the meantime: edit it so that it no longer does, or refuse it.",
  invalid_state: "This zone status does not exist. Reload the page.",
  invalid_order: "The order of the zones has changed in the meantime. Reload the page.",
  too_fast: "Slow down: one message every two seconds, fifteen per minute at most.",
  invalid_message: "This message is not valid. Reload the page.",
  message_not_found: "This message is no longer in the list. Reload the page.",

  code_format: "Copy the 8 characters of the code the bot showed you, with or without the dash.",
  code_invalid: "This code is wrong, has already been used or is more than 5 minutes old. Type /code again in the clan's Discord.",
  code_busy: "Too many wrong codes were tried in one minute: wait a moment, then try again.",
  code_unavailable: "Sign-in by code is not responding right now. In a moment, type /code again in the clan's Discord, or sign in with Discord.",
  code_replayed: "This code could not be created. Type /code again in the clan's Discord.",
  too_many_codes: "Five codes in ten minutes: wait a little before asking for another one.",
  discord_taken: "Your Discord account already has an account on the site, opened with a code. Sign out, then sign in with a code: type /code in the clan's Discord.",
};

export function errorMessageEn(code: string): string {
  return ERROR_MESSAGES_EN[code] ?? "Something unexpected went wrong.";
}
