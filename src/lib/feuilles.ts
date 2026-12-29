/**
 * La feuille de style du site, en morceaux (`src/styles/feuilles/`), et ceux que charge chaque page. Voir docs/DESIGN.md,
 * « Les feuilles de style, en morceaux ».
 *
 * Jusqu'au 14 novembre 2026, une seule feuille de 18 000 lignes partait vers toutes les pages, Direction, QG, Carte, guide
 * et village compris. Elle est coupée en tranches contiguës, sans qu'une règle ne change ni ne change de place : la liste
 * ci-dessous est l'ordre d'origine, donc l'ordre de la cascade. Base.astro écrit, pour chaque page, un `<link>` par morceau
 * qu'elle charge, dans cet ordre : une page voit les mêmes règles qu'avant, dans le même ordre, moins celles qui ne peuvent
 * pas la toucher. Les morceaux de toutes les pages restent en cache d'une page à l'autre.
 *
 * Une page absente de toutes les listes ne charge que les morceaux de toutes les pages. tests/unit/feuilles.test.ts vérifie
 * qu'aucune règle d'un morceau qu'une page ne charge pas ne peut toucher ce qu'elle affiche, connexion comprise.
 */

import { SCENES_DES_PAGES } from "./scenes-des-pages";

/** Toutes les pages. */
const TOUTES = "toutes";

/**
 * Les morceaux, dans l'ordre de la cascade, et les pages qui les chargent (le motif de la route, comme `Astro.routePattern`).
 * La Direction charge tout : elle montre aussi, en aperçu, les écrans des autres pages.
 */
export const FEUILLES: readonly { fichier: string; pages: typeof TOUTES | readonly string[] }[] = [
  // Tailwind, les jetons, les composants communs, les écrans du compte, l'ambiance console et le logo du guerrier.
  { fichier: "01-socle.css", pages: TOUTES },
  // Les pièces communes des onglets (pastilles, filtres, tableaux) : la Direction et le QG.
  { fichier: "02-onglets-kit.css", pages: ["/direction"] },
  // Les onglets de la Direction, son menu déroulant et ses messages Discord.
  { fichier: "03-direction.css", pages: ["/direction"] },
  // Le poste de commandement et l'onciale de cases.
  { fichier: "04-poste.css", pages: TOUTES },
  { fichier: "05-guide.css", pages: ["/debuter", "/direction"] },
  // La carte en console.
  { fichier: "06-carte.css", pages: ["/carte", "/direction"] },
  // « Plus calme », le second lot des remarques du 12 novembre 2026.
  { fichier: "07-calme.css", pages: TOUTES },
  { fichier: "08-alliance.css", pages: ["/carte", "/direction"] },
  // « Mon Gaulois » (/village) : les onglets, le vestiaire, la bourse, la boutique et le marché (la boutique est un onglet de
  // /village depuis le 15 novembre 2026 : /boutique ne fait plus qu'y renvoyer).
  // « Mon compte » montre le vestiaire à l'inscription (ParcoursArrivee.tsx, 15 novembre 2026).
  // L'accueil aussi depuis le 22 novembre 2026 : son booster d'essai est celui de « Mon Gaulois », avec toutes ses pièces.
  { fichier: "09-village.css", pages: ["/", "/compte", "/village", "/direction"] },
  // Le classement en colonne et les fenêtres de la Carte.
  { fichier: "10-carte-colonne.css", pages: ["/carte", "/direction"] },
  // L'onglet Comptes de la Direction.
  { fichier: "11-comptes.css", pages: ["/direction"] },
  // 12-qg.css, les onglets du QG, est parti avec lui le 28 novembre 2026.
  // 13-compagnon.css, le Gaulois qui suivait le visiteur, est parti avec lui le 29 décembre 2026, à la demande du pilote.
  // La forge de « Mon Gaulois » ; le monde du village, qui partageait ce morceau, est retiré depuis le 15 novembre 2026.
  // « Mon compte » aussi : le vestiaire de l'inscription montre les plaques de la forge.
  { fichier: "14-forge.css", pages: ["/", "/compte", "/village", "/direction"] },
  // Le lecteur des films de parties, « Revoir une partie » (15 novembre 2026).
  { fichier: "15-revoir.css", pages: ["/revoir", "/utiles", "/direction"] },
  // « Mon Gaulois » en écran de jeu (21 novembre 2026) : le kit en pixels (cadres, boutons, rubans, barres, icônes) et le
  // cadre de jeu plein écran de /village (barre du jeu, menu, « Ma carte »). Ses images viennent de /village/kit.css.
  // L'accueil aussi depuis le 22 novembre 2026 : son booster d'essai et « Du commun au divin » sont faits des pièces du kit.
  { fichier: "16-jeu.css", pages: ["/", "/village", "/direction"] },
  // « Les boosters » de « Mon Gaulois » (21 novembre 2026) : leur écran habillé du kit et l'animation d'ouverture validée
  // par le pilote (SceneDuBooster.ts).
  { fichier: "17-jeu-boosters.css", pages: ["/", "/village", "/direction"] },
  // Le vestiaire du jeu « Mon Gaulois » (21 novembre 2026) : le Gaulois et ses emplacements, ses cartes qu'on lâche sur lui.
  { fichier: "18-jeu-vestiaire.css", pages: ["/village", "/direction"] },
  // « La boutique » de « Mon Gaulois » habillée en écran de jeu (21 novembre 2026) : la sélection de la semaine, les onglets
  // des rayons, les filtres, l'essayage et le marché en images, tout sous `.boutique-jeu`.
  { fichier: "19-jeu-boutique.css", pages: ["/village", "/direction"] },
  // « Le pass » et « La forge » de « Mon Gaulois » habillés en écran de jeu (21 novembre 2026) : la saison et sa récompense,
  // la route des paliers, les missions, la présence, le défi, l'étal ; la fusion et la gravure. Tout sous `.pass-jeu` et
  // `.forge-jeu`.
  { fichier: "20-jeu-pass-forge.css", pages: ["/village", "/direction"] },
  // « La vitrine » et « La loterie » de « Mon Gaulois » en écran de jeu, et la démonstration des visiteurs (21 novembre 2026) :
  // les cartes des Gaulois du clan, la rangée des boosters de loterie de la semaine, le booster d'essai.
  { fichier: "21-jeu-vitrine-loterie.css", pages: ["/village", "/direction"] },
  // « Le duel » de « Mon Gaulois » (22 novembre 2026) : la scène du duel de cartes « Coup pour coup », ses cartes et leurs
  // finitions, l'accueil du duel, la collection et la main de défense. Tout sous `.duel-jeu`.
  { fichier: "22-jeu-duel.css", pages: ["/village", "/direction"] },
  // « Les salles » du duel (22 novembre 2026) : les matchs en direct, avec mise, entre deux membres ; l'entrée dans l'accueil
  // du duel, le hall, l'attente, le bandeau du match, la fin. Tout sous `.duel-jeu`, classes `ds-…`.
  { fichier: "23-jeu-duel-salles.css", pages: ["/village", "/direction"] },
  // Les cartes des cosmétiques (22 novembre 2026) : les cases du vestiaire en sont, et « Mon compte » les pose à l'inscription.
  { fichier: "24-cartes.css", pages: ["/", "/compte", "/village", "/direction"] },
  // « Le tableau » du duel (22 novembre 2026) : les duellistes de la semaine et de la saison, le podium, la cagnotte et ses
  // parts, l'entrée dans l'accueil du duel. Tout sous `.duel-jeu`, classes `dt-…` ; il reprend `.ds-img` des salles.
  { fichier: "26-jeu-duel-tableau.css", pages: ["/village", "/direction"] },
  // « Le casino » de « Mon Gaulois » (22 novembre 2026, direction « Le Palais d'or ») : le hall, le commun des jeux (pupitre,
  // croupier, plaque, pluie) et chaque jeu. Tout sous `.casino-jeu`, classes `cas-…` et `<jeu>-…`.
  { fichier: "27-jeu-casino.css", pages: ["/village", "/direction"] },
  // « La main de Gaulois » de « Mon Gaulois » (28 novembre 2026, maquette jouable v21 validée par le pilote) : la carte du
  // front, les camps, la main, la révélation, l'accueil, l'aide, la loupe et « Mon paquet ». Tout sous `.mg-jeu`, classes `mg-…`.
  { fichier: "28-jeu-main.css", pages: ["/village", "/direction"] },
  // Les salles en direct de « La main de Gaulois » (phase 4, 28 novembre 2026) : le choix du paquet, la main de huit cartes,
  // les territoires. Tout sous `.ms-salles`, dans l'habillage des salles du duel (`.duel-jeu`).
  { fichier: "29-jeu-main-salles.css", pages: ["/village", "/direction"] },
  // « La main de Gaulois » : le boss du jour et les énigmes (phase 5, 28 novembre 2026), sous le panneau de la machine et
  // par-dessus l'écran. Classes `mgb-…`, sur l'écran de la main (28-jeu-main.css).
  { fichier: "30-jeu-main-boss.css", pages: ["/village", "/direction"] },
  // Les parties du clan de « Mon Gaulois » (28 novembre 2026), venues du QG : « Ensemble », « Pari », « Conseil ». Classes
  // `clan-…` (src/components/village/clan/).
  { fichier: "31-jeu-clan.css", pages: ["/", "/village", "/direction"] },
  // « La grande table » du casino (28 novembre 2026) : le poker en direct entre Gaulois, la table, ses sièges, la
  // file et le fil, le grand écran. Sous `.casino-jeu`, classes `gt-…`.
  { fichier: "32-jeu-grande-table.css", pages: ["/village", "/direction"] },
  // « Le marché » (maquette du 29 novembre 2026) : les échanges entre Gaulois à part de la boutique, la cote, les courbes
  // en cases, le carnet. Classes `marche-…`, sous `.marche-jeu`.
  { fichier: "33-jeu-marche.css", pages: ["/village", "/direction"] },
  // Le hall du casino sur un seul écran (29 novembre 2026) : la table en direct et les jeux en défilé, de gauche à droite.
  // Sous `.casino-jeu`, classes `cas-up-…` (`HallUnePage.tsx`).
  { fichier: "34-jeu-casino-une-page.css", pages: ["/village", "/direction"] },
  // « La main de Gaulois », version 2 des règles (29 novembre 2026) : les annonces de la révélation et leurs fonds, le front
  // de la manche, les combinaisons en boutons colorés, la main qui flotte, l'arène vivante. Sur l'écran de la main, `mg-…`.
  { fichier: "35-jeu-main-combos.css", pages: ["/village", "/direction"] },
  // « Mes statères » (maquette du 20 décembre 2026) : le relevé de sa bourse, ouvert de la bourse de la barre du jeu.
  { fichier: "36-jeu-releve.css", pages: ["/village", "/direction"] },
  // Les nouveautés du jeu en petites plaques, au coin du hall (maquette du 26 décembre 2026).
  { fichier: "37-jeu-plaques.css", pages: ["/village", "/direction"] },
  // « Les premiers pas » d'un nouveau, en haut du pass (maquette du 27 décembre 2026). Classes `pp-…`, sur la route du pass.
  { fichier: "38-jeu-premiers-pas.css", pages: ["/village", "/direction"] },
  // « La semaine du guerrier », en haut du pass (maquette validée le 27 décembre 2026). Classes `sg-…`, sur la route du pass.
  { fichier: "39-jeu-semaine.css", pages: ["/village", "/direction"] },
  // Le hall vivant de « Mon Gaulois » (maquette validée le 29 décembre 2026).
  { fichier: "40-jeu-hall-vivant.css", pages: ["/", "/village", "/direction"] },
  // L'en-tête, le menu en trois portes et le pied de page (refonte « grandes scènes », 29 décembre 2026).
  { fichier: "41-menu.css", pages: TOUTES },
  // L'accueil en grandes scènes (maquette validée le 29 décembre 2026). Classes `ac-…`.
  // Le classement reprend ses pierres et son tableau.
  { fichier: "42-accueil-scenes.css", pages: ["/", "/classement", "/direction"] },
  // « Mon Gaulois », chaque partie sur un seul écran (maquette validée le 29 décembre 2026) : pass, semaine, marché, boosters,
  // forge, suggestions, paris et jeux du casino.
  { fichier: "43-jeu-une-page.css", pages: ["/village", "/direction"] },
  // Les autres pages en grandes scènes (29 décembre 2026) : le paysage derrière, les blocs marine, les titres en pixels.
  // Classes `ps-…`, puis un préfixe par page (`cl-`, `rv-`, `pr-`).
  { fichier: "43-pages-scenes.css", pages: [...Object.keys(SCENES_DES_PAGES), "/direction"] },
  // Une page par morceau, sur le socle de 43 : « Revoir une partie » et ses parties (`re-`), « Quand jouer » (`qj-`), « Rejoindre »
  // (`rj-`) et « Mon compte » (`co-`), les nouveautés (`nv-`) et la fiche d'un membre (`fi-`).
  { fichier: "44-scene-revoir.css", pages: ["/revoir", "/parties", "/utiles", "/direction"] },
  { fichier: "45-scene-activite.css", pages: ["/activite", "/direction"] },
  { fichier: "46-scene-rejoindre.css", pages: ["/rejoindre", "/compte", "/direction"] },
  { fichier: "47-scene-nouveautes.css", pages: ["/nouveautes", "/direction"] },
  { fichier: "48-scene-fiche.css", pages: ["/membres/[id]", "/direction"] },
];

/** Les morceaux qu'une page charge, dans l'ordre de la cascade. `route` : le motif de la page (`/membres/[id]`). */
export function feuillesDeLaPage(route: string): string[] {
  return FEUILLES.filter((f) => f.pages === TOUTES || f.pages.includes(route)).map((f) => f.fichier);
}
