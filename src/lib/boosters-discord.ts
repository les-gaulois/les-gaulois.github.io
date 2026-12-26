/**
 * Les images des boosters sur Discord (docs/direction/28-2-les-boosters-sur-discord.md, maquette validée le 26
 * décembre 2026) : le panneau fixe que pose /boosters, les fonds du message privé du lundi, un par nombre de boosters,
 * plus un sans nombre, et une carte par objet qu'un booster peut donner (`boosters-objets.ts`). Dessinées à la construction du site avec les images des commandes
 * (`commandes-discord.ts`) ; la fonction `code-discord` les lit dans `/commandes.json` et pose le Gaulois du joueur sur le
 * fond, à la place que donne `RAPPEL`. Ce fichier dit quoi écrire et où ; il se teste sans police.
 */
import { BOOSTERS_MAX, RAPPEL, titreDuRappel } from "../../supabase/functions/code-discord/boosters.ts";
import { fitted, type CardDessin, type CardRect, type CardText, type GazetteCard, type Measure } from "./gazette-image";
import { BOOSTER_HAUTEUR, BOOSTER_LARGEUR, paquetDuBooster, type SorteDeBooster } from "./jeu/boosters-dessins";

/** Le fond carmin du booster de loterie, son or, et l'écriture claire. */
const C = { haut: "#BB1D32", bas: "#4A0510", halo: "#E8485A", or: "#FFC61A", clair: "#FFF6E0" } as const;
const MARGE = 64;

const paquet = (sorte: SorteDeBooster, x: number, y: number, echelle: number): CardDessin => {
  const { data } = paquetDuBooster(sorte);
  const deux = (n: number | undefined) => (n ?? 0).toString(16).padStart(2, "0");
  const cases = Array.from({ length: BOOSTER_LARGEUR * BOOSTER_HAUTEUR }, (_, i) => ((data[i * 4 + 3] ?? 0) < 128 ? null : `#${deux(data[i * 4])}${deux(data[i * 4 + 1])}${deux(data[i * 4 + 2])}`));
  return { decor: { largeur: BOOSTER_LARGEUR, hauteur: BOOSTER_HAUTEUR, cases }, x, y, echelle };
};

/** Un fond plein, un disque clair derrière le dessin, un filet d'or en haut et en bas. */
function fond(width: number, height: number, disque: { cx: number; r: number }): CardRect[] {
  return [
    { x: 0, y: 0, width, height, radius: 0, color: C.haut, to: C.bas },
    { x: disque.cx - disque.r, y: height / 2 - disque.r, width: 2 * disque.r, height: 2 * disque.r, radius: disque.r, color: C.halo, to: C.haut },
    { x: 0, y: 0, width, height: 8, radius: 0, color: C.or },
    { x: 0, y: height - 8, width, height: 8, radius: 0, color: C.or },
  ];
}

/** Deux grandes lignes, la seconde en or. */
function lignes(un: string, deux: string, height: number, large: number, measure: Measure): CardText[] {
  return [
    { ...fitted(un, "cases", 104, 40, large, measure), x: MARGE, y: height / 2 - 18, font: "cases", color: C.clair },
    { ...fitted(deux, "cases", 104, 40, large, measure), x: MARGE, y: height / 2 + 106, font: "cases", color: C.or },
  ];
}

export const PANNEAU = { width: 1200, height: 520 } as const;
export const PANNEAU_ALT = "Ouvre tes boosters : pass, loterie, surprise, statères, familiers, bannières, trésors, cadres, effets et Gaulois uniques.";
/** L'éventail du panneau, de gauche à droite : ceux d'un rang impair passent devant, un peu plus bas. */
export const EVENTAIL: readonly SorteDeBooster[] = ["fanions", "familiers", "bannieres", "surprise", "loterie", "modeles", "stateres", "cadres", "effets"];

export function panneauCard(measure: Measure): GazetteCard {
  const { width, height } = PANNEAU;
  const echelle = 3;
  const pas = 108;
  const gauche = (width - (pas * (EVENTAIL.length - 1) + BOOSTER_LARGEUR * echelle)) / 2;
  const poses = EVENTAIL.map((sorte, i) => paquet(sorte, gauche + i * pas, i % 2 === 1 ? 214 : 196, echelle));
  return {
    width,
    height,
    rects: fond(width, height, { cx: width / 2, r: 230 }),
    texts: [{ ...fitted("Ouvre tes boosters", "cases", 104, 40, width - 2 * MARGE, measure), x: width / 2, y: 144, font: "cases", color: C.clair, anchor: "middle" }],
    dessins: [...poses.filter((_, i) => i % 2 === 0), ...poses.filter((_, i) => i % 2 === 1)],
    logo: { x: width - 88, y: 24, size: 56 },
  };
}

/** Les nombres dont un fond existe : de 1 à `BOOSTERS_MAX`, et 0 pour le fond sans nombre. */
export const NOMBRES_DES_RAPPELS: readonly number[] = Array.from({ length: BOOSTERS_MAX + 1 }, (_, n) => n);

/** Le fond du message privé pour `nombre` boosters : la place du Gaulois reste vide, à droite. */
export function rappelCard(nombre: number, measure: Measure): GazetteCard {
  const { largeur: width, hauteur: height, gaulois } = RAPPEL;
  const x = 690;
  // « 3 boosters » puis « t'attendent » : le titre du message, coupé avant son verbe.
  const [un = "", deux = ""] = titreDuRappel(nombre).split(/ (?=t')/);
  return {
    width,
    height,
    rects: fond(width, height, { cx: gaulois.x + 24 * gaulois.echelle, r: 190 }),
    texts: lignes(un, deux, height, x - 28 - MARGE, measure),
    dessins: [paquet("surprise", x, 68, 3)],
    logo: { x: 24, y: 24, size: 56 },
  };
}
