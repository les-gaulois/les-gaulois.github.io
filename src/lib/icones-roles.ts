/**
 * Les icônes des quatre rôles en couleurs (demande du pilote, 27 décembre 2026) : un cor doré, un cadeau rouge au ruban d'or,
 * deux épées d'acier, un bouclier rouge et or. Les formes sont celles des icônes du site (`icones-parties.ts`), cernées d'une
 * case sombre pour se lire sur les boutons de Discord, rouge, vert, gris et bleu. Les mêmes sur les étendards du panneau
 * (`roles-gif.ts`) et sur ses boutons (`emojis-discord.ts`).
 */
import { ICONE_COTE, ICONE_DEMI, ICONE_VIDE, ICONES_PARTIES } from "./icones-parties";

export const ICONES_DES_ROLES = ["cor", "cadeau", "epees", "bouclier"] as const;
export type IconeDeRole = (typeof ICONES_DES_ROLES)[number];

/** Le côté de l'icône, en cases : son cerne compris. */
export const COTE_DE_L_ICONE = ICONE_COTE + 2;
const CERNE = "#1A0F1E";
const OR = "#FFC83D";
const ROUGE = "#E8314A";
const BLANC = "#FFFFFF";

const TEINTES: Readonly<Record<IconeDeRole, (demi: boolean, x: number, y: number) => string>> = {
  cor: (demi, x, y) => (demi ? BLANC : x >= 9 ? "#FFF0A8" : y >= 7 ? "#D9861A" : (x + y) % 5 === 0 ? "#E0A020" : OR),
  cadeau: (demi, x, y) => (demi || y <= 3 ? OR : y <= 5 ? "#FF6076" : x >= 10 ? "#B5162F" : ROUGE),
  epees: (demi, x, y) => (y === 12 ? "#FF4A5C" : demi ? "#C07A3C" : y >= 8 ? OR : x < 6 ? (x > y - 1 ? BLANC : "#B9C8E0") : x < 13 - y ? BLANC : "#B9C8E0"),
  bouclier: (demi, x, y) => (demi ? BLANC : x === 2 || x === 10 || y === 0 || y === 12 || ((y === 1 || y === 11) && (x < 4 || x > 8)) ? OR : ROUGE),
};

/** Les cases de l'icône, rangée par rangée : une couleur, ou `null`. `cerne` : la couleur du tour. */
export function casesDeLIcone(nom: IconeDeRole, cerne: string = CERNE): (string | null)[] {
  const lignes: readonly string[] = ICONES_PARTIES[nom];
  const signe = (x: number, y: number): string => lignes[y]?.[x] ?? ICONE_VIDE;
  const plein = (x: number, y: number): boolean => signe(x, y) !== ICONE_VIDE;
  const cases: (string | null)[] = [];
  for (let y = -1; y <= ICONE_COTE; y++) {
    for (let x = -1; x <= ICONE_COTE; x++) {
      const autour = plein(x - 1, y) || plein(x + 1, y) || plein(x, y - 1) || plein(x, y + 1);
      cases.push(plein(x, y) ? TEINTES[nom](signe(x, y) === ICONE_DEMI, x, y) : autour ? cerne : null);
    }
  }
  return cases;
}

/** Les cases en SVG, une unité par case, à agrandir par un nombre entier sans lissage. */
export function traceDeLIcone(nom: IconeDeRole, cerne?: string): string {
  return casesDeLIcone(nom, cerne)
    .map((c, i) => (c ? `<rect x="${i % COTE_DE_L_ICONE}" y="${Math.floor(i / COTE_DE_L_ICONE)}" width="1" height="1" fill="${c}"/>` : ""))
    .join("");
}
