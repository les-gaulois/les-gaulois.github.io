/**
 * Le menu du site (refonte « grandes scènes », maquette validée par le pilote le 29 décembre 2026) : les liens écrits dans
 * l'en-tête, et les trois portes illustrées du menu plein écran. Le plan complet du site (`nav.ts`) reste dans le pied de page
 * et les onglets : le menu ne montre que ce que le pilote a gardé. La gazette, le guide du clan, « Dernières parties » et la
 * carte des clans n'y sont plus, à sa demande : ne pas les y remettre sans lui demander.
 */
import type { NavPage } from "./nav";

/** Les liens de l'en-tête, sur grand écran. Le Discord, la connexion et « Mon Gaulois » suivent (EnTete.astro). */
export const LIENS_DE_L_EN_TETE: readonly NavPage[] = [
  { href: "/classement", label: "Classement" },
  { href: "/revoir", label: "Revoir une partie" },
  { href: "/membres", label: "Membres" },
];

export interface PorteDuMenu {
  titre: string;
  /** Le décor de la porte, dans `public/menu/`. */
  decor: string;
  pages: readonly NavPage[];
}

/** Le lien du Discord n'a pas d'adresse ici : elle vient de `config/clan.ts`. */
export const LIEN_DISCORD = "discord";

export const PORTES: readonly PorteDuMenu[] = [
  {
    titre: "Le clan",
    // L'oppidum, le sixième paysage du jeu (public/paysages/p6-oppidum.js), photographié.
    decor: "clan.webp",
    pages: [
      { href: "/", label: "Accueil" },
      { href: "/classement", label: "Classement" },
      { href: "/rivaux", label: "Nos rivaux" },
      { href: "/progression", label: "Progression" },
      { href: "/records", label: "Records" },
      { href: "/utiles", label: "Les plus utiles" },
      { href: "/membres", label: "Membres" },
      { href: "/liste", label: "La liste" },
    ],
  },
  {
    titre: "OpenFront",
    // Une vraie partie du clan dans le lecteur du replay : © OpenFront and Contributors, voir NOTICE.md.
    decor: "openfront.webp",
    pages: [
      { href: "/revoir", label: "Revoir une partie" },
      { href: "/activite", label: "Quand jouer" },
    ],
  },
  {
    titre: "Nous rejoindre",
    // Le camp, le premier paysage du jeu (public/paysages/p1-camp.js), photographié.
    decor: "rejoindre.webp",
    pages: [
      { href: "/rejoindre", label: "Rejoindre" },
      { href: LIEN_DISCORD, label: "Le Discord" },
      { href: "/nouveautes", label: "Nouveautés" },
      { href: "/compte", label: "Mon compte" },
    ],
  },
];

/** Des Gaulois debout au pied des portes : trois par porte, sans jamais répéter quelqu'un. */
export function gardesDesPortes<T>(gaulois: readonly T[], portes = PORTES.length, parPorte = 3): T[][] {
  return Array.from({ length: portes }, (_, i) => gaulois.slice(i * parPorte, (i + 1) * parPorte));
}
