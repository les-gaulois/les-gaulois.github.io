/**
 * Les émojis du robot « Le Gaulois » sur Discord : les icônes en pixels du site (`icones-parties.ts`), posées sur les boutons
 * des tickets et, en couleurs, sur ceux du panneau des rôles. Ainsi la rangée de boutons répète l'image qui est au-dessus, avec les mêmes dessins
 * dans le même ordre, et ne ressemble à aucun autre robot. Ce sont des émojis de l'application, pas du serveur : la fonction
 * `code-discord` les dépose elle-même chez Discord la première fois qu'elle en a besoin, puis s'en sert par leur numéro.
 * Le site les dessine à chaque construction, en PNG de 128 pixels de côté.
 * Ce fichier dit quoi dessiner ; il se teste sans rien dessiner.
 */
import { createHash } from "node:crypto";
import { CARD_COLORS as C } from "./gazette-image";
import { paquetDuBooster, type SorteDeBooster } from "./jeu/boosters-dessins";
import { iconRects } from "./lignes-icones-image";
import { ICONES_PARTIES, type IconePartieNom } from "./icones-parties";
import { COTE_DE_L_ICONE, ICONES_DES_ROLES, traceDeLIcone, type IconeDeRole } from "./icones-roles";

/** Le côté d'un émoji : Discord demande 128 pixels au plus. */
export const EMOJI_SIZE = 128;
/** Treize cases de neuf pixels, au milieu : 117 pixels de dessin. */
const EMOJI_CELL = 9;

export interface DiscordEmoji {
  /** Son nom chez Discord : des lettres, des chiffres et des tirets bas, de 2 à 32 signes. */
  name: string;
  icone: IconePartieNom;
  /** Le bouton qui le porte, écrit comme dans la fonction : un test les compare. */
  button: string;
}

export const DISCORD_EMOJIS: readonly DiscordEmoji[] = [
  { name: "gal_porte", icone: "porte", button: "Rejoindre le clan" },
  { name: "gal_corbeau", icone: "corbeau", button: "Poser une question" },
  { name: "gal_poignard", icone: "poignard", button: "Signaler un tricheur" },
  { name: "gal_tour", icone: "tour", button: "Je m'en occupe" },
  { name: "gal_cle", icone: "cle", button: "Fermer le ticket" },
];

/**
 * L'émoji en SVG : les cases pleines en blanc, celles en demi-teinte en blanc à moitié transparent, sur un fond transparent.
 * Le blanc se lit sur chacun des boutons de Discord, bleu, gris ou rouge.
 */
export function emojiSvg(icone: IconePartieNom): string {
  const lines = ICONES_PARTIES[icone];
  const offset = Math.floor((EMOJI_SIZE - lines.length * EMOJI_CELL) / 2);
  const rects = iconRects(lines, offset, offset, EMOJI_CELL, "full", "half")
    .map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" fill="${C.WHITE}"${r.color === "half" ? ' fill-opacity="0.55"' : ""}/>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${EMOJI_SIZE}" height="${EMOJI_SIZE}" viewBox="0 0 ${EMOJI_SIZE} ${EMOJI_SIZE}" shape-rendering="crispEdges">${rects}</svg>`;
}

/**
 * Les émojis du panneau des rôles, en couleurs (demande du pilote, 27 décembre 2026 ; `icones-roles.ts`). Des noms neufs : la
 * fonction ne redépose jamais un nom que Discord connaît déjà, et garderait les anciens dessins blancs.
 */
export const EMOJIS_DES_ROLES: readonly { name: string; icone: IconeDeRole }[] = ICONES_DES_ROLES.map((icone) => ({ name: `gal_role_${icone}`, icone }));

/** Les quinze cases de l'icône, huit pixels chacune, au milieu de l'émoji. */
export const roleSvg = (icone: IconeDeRole): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${EMOJI_SIZE}" height="${EMOJI_SIZE}" viewBox="0 0 ${EMOJI_SIZE} ${EMOJI_SIZE}" shape-rendering="crispEdges"><g transform="translate(${(EMOJI_SIZE - COTE_DE_L_ICONE * 8) / 2} ${(EMOJI_SIZE - COTE_DE_L_ICONE * 8) / 2}) scale(8)">${traceDeLIcone(icone)}</g></svg>`;

/** Les boosters en petit, sur les boutons des boosters (`boosters.ts`, `emojiDuBooster` : un test compare les noms). */
export const EMOJIS_DES_BOOSTERS: readonly { name: string; sorte: SorteDeBooster }[] = (["surprise", "stateres", "fanions", "cadres", "effets", "familiers", "bannieres", "modeles", "loterie"] as const).map((sorte) => ({ name: `gal_booster_${sorte}`, sorte }));

/** Le paquet du booster, en couleurs, à la hauteur de l'émoji. */
export function boosterSvg(sorte: SorteDeBooster): string {
  const { data, width, height } = paquetDuBooster(sorte);
  const cases: string[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; ) {
      const at = (y * width + x) * 4;
      const couleur = (data[at + 3] ?? 0) < 128 ? null : `rgb(${data[at]},${data[at + 1]},${data[at + 2]})`;
      let fin = x + 1;
      while (fin < width && couleur === ((data[(y * width + fin) * 4 + 3] ?? 0) < 128 ? null : `rgb(${data[(y * width + fin) * 4]},${data[(y * width + fin) * 4 + 1]},${data[(y * width + fin) * 4 + 2]})`)) fin++;
      if (couleur) cases.push(`<rect x="${x}" y="${y}" width="${fin - x}" height="1" fill="${couleur}"/>`);
      x = fin;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${EMOJI_SIZE}" height="${EMOJI_SIZE}" viewBox="${(width - height) / 2} 0 ${height} ${height}">${cases.join("")}</svg>`;
}

/**
 * Les vignettes : l'icône d'un rôle ou d'une demande, dans la case sombre bordée des images du robot, à côté du texte d'une
 * réponse (« Rôle ajouté ») ou du message d'accueil d'un ticket. Une par icône du panneau et du guichet.
 */
export const VIGNETTE_SIZE = 160;
const VIGNETTE_CELL = 10;
export const VIGNETTE_ICONES: readonly IconePartieNom[] = ["cor", "cadeau", "epees", "bouclier", "porte", "corbeau", "poignard"];

export function vignetteSvg(icone: IconePartieNom): string {
  const lines = ICONES_PARTIES[icone];
  const offset = (VIGNETTE_SIZE - lines.length * VIGNETTE_CELL) / 2;
  const rects = iconRects(lines, offset, offset, VIGNETTE_CELL, C.BLUE_TEXT, C.BLUE)
    .map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" fill="${r.color}"/>`)
    .join("");
  const tile = `<rect x="1" y="1" width="${VIGNETTE_SIZE - 2}" height="${VIGNETTE_SIZE - 2}" rx="14" fill="${C.SURFACE_2}" stroke="${C.LINE_STRONG}" stroke-width="2"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${VIGNETTE_SIZE}" height="${VIGNETTE_SIZE}" viewBox="0 0 ${VIGNETTE_SIZE} ${VIGNETTE_SIZE}" shape-rendering="crispEdges">${tile}${rects}</svg>`;
}

/**
 * Le blason bleu blanc rouge du bouton « REJOINDRE LE CLAN », sous l'image de bienvenue (27 décembre 2026) : Discord ne donne
 * qu'une couleur à un bouton, les trois sont dans son émoji. Onze cases, cernées de marine pour se lire sur le bouton bleu.
 */
export const EMOJI_DU_BLASON = "gal_blason";
export const blasonSvg = (): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${EMOJI_SIZE}" height="${EMOJI_SIZE}" viewBox="0 0 11 11" shape-rendering="crispEdges">` +
  `<path d="M1 0h9v7h-1v2h-2v2h-3v-2h-2v-2h-1z" fill="#0a1230"/><path d="M2 1h2v7h-1v-2h-1z" fill="#0b5fff"/><path d="M4 1h3v9h-3z" fill="#f6f8ff"/><path d="M7 1h2v5h-1v2h-1z" fill="#ff1a2e"/></svg>`;

/** Tous les émojis que le site publie, avec leur dessin. */
export const tousLesEmojis = (): { name: string; svg: string }[] => [
  ...DISCORD_EMOJIS.map((e) => ({ name: e.name, svg: emojiSvg(e.icone) })),
  ...EMOJIS_DES_BOOSTERS.map((e) => ({ name: e.name, svg: boosterSvg(e.sorte) })),
  ...EMOJIS_DES_ROLES.map((e) => ({ name: e.name, svg: roleSvg(e.icone) })),
  { name: EMOJI_DU_BLASON, svg: blasonSvg() },
];

/** L'adresse d'une image d'icône sur le site, avec la version de son dessin : Discord ne garde pas l'ancienne. */
const versioned = (path: string, svg: string): string => `${path}?v=${createHash("sha256").update(svg).digest("hex").slice(0, 12)}`;

/** Ce que l'index des commandes (`/commandes.json`) donne à la fonction : où lire chaque émoji et chaque vignette. */
export const emojiEntries = (): { name: string; image: string }[] => tousLesEmojis().map(({ name, svg }) => ({ name, image: versioned(`/commandes/emojis/${name}.png`, svg) }));
export const vignetteEntries = (): { name: string; image: string }[] => VIGNETTE_ICONES.map((icone) => ({ name: icone, image: versioned(`/commandes/vignettes/${icone}.png`, vignetteSvg(icone)) }));
