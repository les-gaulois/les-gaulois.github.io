/**
 * La prise de chaque arme : comment le Gaulois tient ce qu'il porte (29 novembre 2026, demande du pilote : « retravaille
 * le positionnement des armes correctement sur le personnage gaulois, tout dépend l'arme qu'il possède, il doit pas le
 * tenir de la même manière, je veux que ça soit réaliste »).
 *
 * Jusque-là, chaque arme était dessinée debout à droite du Gaulois, le bas du manche à hauteur de la main, et la main ne
 * le serrait que de deux cases : la lance flottait à dix cases du sol, l'épée était tenue par le pommeau, le fléau dressait
 * sa chaîne vers le ciel, le bouclier pendait au-dessus de la main. Ici, sans toucher aux dessins du catalogue (la case de
 * l'objet au vestiaire, le duel les gardent tels quels), chaque arme reçoit sa prise :
 *  - les hampes (lances, fourches, drapeaux, bâtons) touchent le sol : leur bois descend jusqu'à lui, le poing à mi-hampe ;
 *  - ce qui est long et lourd (haches, marteaux, masses, carnyx) est posé sur le sol, tenu par le manche ;
 *  - ce qui se pose tête en bas l'est : le balai sur ses brins, la pelle sur son fer, le fléau sur sa boule, l'arbalète sur
 *    son étrier ;
 *  - une lame se tient juste sous sa garde, le pommeau dépassant du poing ;
 *  - un bouclier se tient par sa poignée du milieu, comme les boucliers gaulois : la main disparaît derrière l'umbo ;
 *  - l'oie et la harpe sont posées au sol à côté du Gaulois, la main dessus ; le tambour aussi, sa baguette au poing ;
 *  - le reste se tient au poing, tel qu'il est dessiné (le coutelas, sans garde, aussi).
 * Partout où un manche passe dans la main, le poing le serre : les doigts passent devant le bois, qui ressort dessous.
 *
 * Le poing prend les couleurs de la main du corps, lues avant les vêtements (`casesDuGaulois`) : la peau choisie, ou la
 * main d'un Gaulois unique, jamais une cape qui la couvre.
 *
 * Tout est en lettres, sur la grille du Gaulois (48 cases sur 64) : une prise rend un nouveau calque, que `casesDuGaulois`
 * pose comme les autres. Une arme sans prise (une arme ajoutée plus tard, avant qu'on lui en donne une) se dessine comme
 * avant ; un test exige une prise pour chaque arme du catalogue.
 */
import type { Calque } from "./gaulois.ts";

const LARGEUR = 48;
const HAUTEUR = 64;

/** La rangée du sol : la dernière des bottes. Ce qui touche le sol y finit. */
export const SOL = 61;

/** La main droite du Gaulois (à droite de l'image), bords compris : là où elle est dessinée, rangées 46 à 48. */
export const MAIN = { gauche: 33, droite: 39, haut: 46, bas: 48 } as const;

/** Les rangées du poing qui serre un manche : son bord du haut, ses trois rangées de doigts, son bord du bas. */
export const POING_SERRE = { haut: 45, bas: 49 } as const;

/** La colonne du milieu des manches, tous dessinés au même endroit, juste à droite de la main. */
const MILIEU_DU_MANCHE = 41;

/**
 * La main :
 *  - `serre` : le poing serre le manche, les doigts devant le bois ;
 *  - `posee` : la main se pose sur l'objet, devant lui (la harpe, l'oie, un manche trop large pour le poing) ;
 *  - `derriere` : l'objet passe devant la main (un bouclier tenu par sa poignée) ;
 *  - `dessinee` : l'objet a sa main dessinée, qu'on garde (la cornemuse sous le bras, le chat contre la hanche).
 */
export type Main = "serre" | "posee" | "derriere" | "dessinee";

export interface PriseDeLArme {
  /** Ce qui touche le sol : la hampe prolongée jusqu'à lui, ou l'objet posé dessus (son bas sur le sol). */
  sol?: "hampe" | "pose";
  /** Tête en bas : retourné de haut en bas avant d'être posé. */
  retourne?: boolean;
  /** Une lame : tenue juste sous sa garde. */
  garde?: boolean;
  /** Un bouclier : son milieu à hauteur du poing. */
  centre?: boolean;
  main: Main;
}

const serre: PriseDeLArme = { main: "serre" };
const hampe: PriseDeLArme = { sol: "hampe", main: "serre" };
const posee: PriseDeLArme = { sol: "pose", main: "serre" };
const teteEnBas: PriseDeLArme = { sol: "pose", retourne: true, main: "serre" };
const lame: PriseDeLArme = { garde: true, main: "serre" };
const bouclier: PriseDeLArme = { centre: true, main: "derriere" };
const dessinee: PriseDeLArme = { main: "dessinee" };

/** La prise de chacune des 74 armes du catalogue (29 novembre 2026). */
export const PRISES: Readonly<Record<string, PriseDeLArme>> = {
  // Les hampes : le bois descend jusqu'au sol, le poing à mi-hampe.
  "baton-marche": hampe,
  lance: hampe,
  javelot: hampe,
  "fourche-guerre": hampe,
  "faux-guerre": hampe,
  // Le gant aux quatre lames (29 novembre 2026) est la main elle-même : on la garde telle qu'elle est dessinée.
  rateau: dessinee,
  drapeau: hampe,
  hallebarde: hampe,
  trident: hampe,
  "lance-ceremonie": hampe,
  etendard: hampe,
  // Long et lourd : posé sur le sol, tenu par le manche.
  hache: posee,
  "hache-double": posee,
  // Le marteau du dieu du tonnerre (29 novembre 2026) a un manche court : il se tient au poing, la tête en haut.
  "marteau-guerre": serre,
  "marteau-forgeron": posee,
  masse: posee,
  "masse-ailettes": posee,
  "fourchette-geante": posee,
  "canne-peche": posee,
  "sceptre-bois-flotte": posee,
  "pelle-tarte-or": posee,
  "sucre-orge": posee,
  carnyx: posee,
  "lance-patates": { sol: "pose", main: "posee" },
  // Tête en bas, sur le sol.
  balai: teteEnBas,
  "pelle-tranchee": teteEnBas,
  "fleau-armes": teteEnBas,
  arbalete: teteEnBas,
  // Les lames, tenues sous la garde.
  dague: lame,
  // Le coutelas n'a pas de garde : tenu au poing, plus bas.
  "epee-bois": lame,
  "epee-courte": lame,
  "epee-longue": lame,
  "sabre-courbe": lame,
  epee: lame,
  "epee-bronze": lame,
  "epee-flamboyante": lame,
  "epee-or": lame,
  // Les boucliers, par leur poignée du milieu.
  "bouclier-bois": bouclier,
  "bouclier-rond-peint": bouclier,
  "bouclier-long": bouclier,
  "bouclier-umbo": bouclier,
  "bouclier-bronze": bouclier,
  "rondache-bronze": bouclier,
  "bouclier-or-cisele": bouclier,
  // Posés au sol à côté du Gaulois, la main dessus ; la baguette du tambour au poing.
  oie: { sol: "pose", main: "posee" },
  tambour: { sol: "pose", main: "serre" },
  "harpe-or": { sol: "pose", main: "posee" },
  // Au poing, tels qu'ils sont dessinés.
  gourdin: serre,
  coutelas: serre,
  baguette: serre,
  poele: serre,
  "rouleau-patisserie": serre,
  louche: serre,
  saucisson: serre,
  "tue-mouche": serre,
  poulet: serre,
  torche: serre,
  parapluie: serre,
  arc: serre,
  clairon: serre,
  "cor-guerre": serre,
  jambon: serre,
  lanterne: serre,
  "plume-or": serre,
  "panneau-d-erreur": serre,
  "pancarte-par-ici": serre,
  "gros-bouton-rouge": serre,
  // Avec leur main dessinée.
  fronde: dessinee,
  gamelle: dessinee,
  jumelles: dessinee,
  talkie: dessinee,
  "telecommande-de-tir": dessinee,
  cornemuse: dessinee,
  chat: dessinee,
};

/**
 * Une arme tenue : son calque (64 rangées), le manche que serre le poing (ses bords, compris), la main, et si le poing a son
 * bord du haut (sous une garde, c'est la garde).
 */
export interface ArmeTenue {
  calque: Calque;
  manche: { gauche: number; droite: number } | null;
  main: Main;
  bordDuHaut: boolean;
}

type Grille = string[][];

const vide = (): Grille => Array.from({ length: HAUTEUR }, () => new Array<string>(LARGEUR).fill("."));

const grilleDe = (dessin: Calque): Grille => {
  const g = vide();
  dessin.lignes.forEach((ligne, dy) => {
    const y = dessin.y + dy;
    if (y < 0 || y >= HAUTEUR) return;
    for (let x = 0; x < LARGEUR; x++) g[y]![x] = ligne[x] ?? ".";
  });
  return g;
};

const plein = (g: Grille, x: number, y: number): boolean => (g[y]?.[x] ?? ".") !== ".";

/** Les rangées occupées, ou `null`. */
const hauteurDe = (g: Grille): { haut: number; bas: number } | null => {
  let haut = -1;
  let bas = -1;
  g.forEach((ligne, y) => {
    if (!ligne.some((c) => c !== ".")) return;
    if (haut < 0) haut = y;
    bas = y;
  });
  return haut < 0 ? null : { haut, bas };
};

/** Le trait continu de la rangée `y` qui passe par le milieu du manche (ou à côté), bords compris ; `null` s'il n'y en a pas. */
const traitDuManche = (g: Grille, y: number): { gauche: number; droite: number } | null => {
  const depart = [MILIEU_DU_MANCHE, MILIEU_DU_MANCHE - 1, MILIEU_DU_MANCHE + 1, MILIEU_DU_MANCHE - 2].find((x) => plein(g, x, y));
  if (depart === undefined) return null;
  let gauche = depart;
  let droite = depart;
  while (plein(g, gauche - 1, y)) gauche--;
  while (plein(g, droite + 1, y)) droite++;
  return { gauche, droite };
};

const decaler = (g: Grille, dx: number, dy: number): Grille => {
  if (dx === 0 && dy === 0) return g;
  const d = vide();
  for (let y = 0; y < HAUTEUR; y++) {
    for (let x = 0; x < LARGEUR; x++) {
      const c = g[y]![x]!;
      if (c === ".") continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < LARGEUR && ny >= 0 && ny < HAUTEUR) d[ny]![nx] = c;
    }
  }
  return d;
};

/** Retourné de haut en bas, dans les rangées qu'il occupe. */
const retourner = (g: Grille): Grille => {
  const h = hauteurDe(g);
  if (!h) return g;
  const d = vide();
  for (let y = h.haut; y <= h.bas; y++) d[h.haut + h.bas - y] = [...g[y]!];
  return d;
};

const estDeLaMain = (c: string | undefined): boolean => c === "s" || c === "S";

/**
 * Sans la main dessinée avec l'objet : le poing ou la main de la prise la remplacent. Au catalogue, la main cachait le bord
 * du manche (rangées 46 à 48) ; une fois l'objet posé, retourné ou mis sous la garde, ce bout sortirait du poing en
 * encoche. Chaque colonne où la main était dessinée reprend donc, sur ces trois rangées, la case de l'objet juste au-dessus
 * (le bord du manche, son bois), y compris le contour du bas de la main.
 */
const sansLaMainDessinee = (g: Grille): void => {
  for (let x = MAIN.gauche; x <= MAIN.droite + 2; x++) {
    if (![MAIN.haut, MAIN.haut + 1, MAIN.bas].some((y) => estDeLaMain(g[y]![x]))) continue;
    const dessus = estDeLaMain(g[MAIN.haut - 1]![x]) ? "." : g[MAIN.haut - 1]![x]!;
    for (let y = MAIN.haut; y <= MAIN.bas; y++) g[y]![x] = dessus;
  }
  for (let y = MAIN.haut - 3; y <= MAIN.bas + 1; y++) {
    for (let x = MAIN.gauche; x <= MAIN.droite + 2; x++) if (estDeLaMain(g[y]![x])) g[y]![x] = ".";
  }
};

/** La rangée du milieu du poing : la poignée y passe, sous les doigts. */
const MILIEU_DU_POING = 47;

/**
 * Une lame tenue juste sous sa garde : en remontant de la poignée (mesurée au milieu du poing, la main dessinée ôtée), la
 * première rangée plus large qu'elle est le bas de la garde, qu'on pose sur la rangée du haut du poing. Sans garde dans les
 * dix rangées au-dessus, la lame reste où elle est.
 */
const decalageSousLaGarde = (g: Grille): number => {
  const poignee = traitDuManche(g, MILIEU_DU_POING);
  if (!poignee) return 0;
  const largeur = poignee.droite - poignee.gauche + 1;
  for (let y = MILIEU_DU_POING - 1; y >= MILIEU_DU_POING - 10; y--) {
    const trait = traitDuManche(g, y);
    if (!trait) return 0;
    if (trait.droite - trait.gauche + 1 > largeur + 1) return POING_SERRE.haut - y;
  }
  return 0;
};

/**
 * La hampe prolongée jusqu'au sol : sous le poing, son bois reprend les deux rangées les plus fréquentes de la hampe
 * au-dessus (le grain du bois, par quatre), puis son bout dessiné (ses deux dernières rangées) se pose sur le sol.
 */
const prolongerLaHampe = (g: Grille): void => {
  const trait = traitDuManche(g, POING_SERRE.haut - 1);
  const h = hauteurDe(g);
  if (!trait || !h || h.bas >= SOL) return;
  const { gauche, droite } = trait;
  const morceau = (y: number): string => g[y]!.slice(gauche, droite + 1).join("");
  const comptes = new Map<string, number>();
  for (let y = POING_SERRE.haut - 17; y < POING_SERRE.haut; y++) {
    const m = morceau(y);
    if (m.startsWith("k") && m.endsWith("k")) comptes.set(m, (comptes.get(m) ?? 0) + 1);
  }
  // Le grain : les deux rangées les plus fréquentes, la seconde seulement si elle revient souvent (pas une bague peinte).
  const frequents = [...comptes.entries()]
    .sort((a, b) => b[1] - a[1])
    .filter(([, n], i) => i === 0 || (i === 1 && n >= 3))
    .map(([m]) => m);
  if (!frequents.length) return;
  const bout = [morceau(h.bas - 1), morceau(h.bas)];
  for (let y = POING_SERRE.haut; y <= Math.max(h.bas, SOL); y++) for (let x = gauche; x <= droite; x++) g[y]![x] = ".";
  for (let y = POING_SERRE.haut; y <= SOL - 2; y++) {
    const m = frequents[Math.floor((y - POING_SERRE.haut) / 4) % frequents.length]!;
    for (let i = 0; i < m.length; i++) g[y]![gauche + i] = m[i]!;
  }
  bout.forEach((m, i) => {
    for (let j = 0; j < m.length; j++) g[SOL - 1 + i]![gauche + j] = m[j]!;
  });
};

/** Les armes déjà tenues, par dessin et par prise : `casesDuGaulois` dessine souvent les mêmes. */
const DEJA_TENUES = new WeakMap<Calque, WeakMap<PriseDeLArme, ArmeTenue>>();

/** L'arme tenue selon sa prise, à partir de son dessin du catalogue (calculée une fois, à ne pas modifier). */
export function armeTenue(dessin: Calque, prise: PriseDeLArme): ArmeTenue {
  const connues = DEJA_TENUES.get(dessin) ?? new WeakMap<PriseDeLArme, ArmeTenue>();
  DEJA_TENUES.set(dessin, connues);
  const connue = connues.get(prise);
  if (connue) return connue;
  const tenue = calculerLArmeTenue(dessin, prise);
  connues.set(prise, tenue);
  return tenue;
}

function calculerLArmeTenue(dessin: Calque, prise: PriseDeLArme): ArmeTenue {
  let g = grilleDe(dessin);
  if (prise.main !== "dessinee") sansLaMainDessinee(g);
  if (prise.retourne) g = retourner(g);
  if (prise.garde) g = decaler(g, 0, decalageSousLaGarde(g));
  if (prise.centre) {
    const h = hauteurDe(g);
    if (h) g = decaler(g, 0, Math.round((MAIN.haut + MAIN.bas) / 2 - (h.haut + h.bas) / 2));
  }
  if (prise.sol === "pose") {
    const h = hauteurDe(g);
    if (h) g = decaler(g, 0, SOL - h.bas);
  }
  if (prise.sol === "hampe") prolongerLaHampe(g);
  let main = prise.main;
  let manche: ArmeTenue["manche"] = null;
  if (main === "serre") {
    // Le manche : son bord gauche juste au-dessus du poing, son bord droit le plus à droite, au-dessus ou dans le poing (le
    // fléau y passe du manche à la chaîne ; le bord du tambour, trop large, ne compte pas). Sous une garde, seule compte la
    // poignée, dans le poing.
    const etroit = (t: ArmeTenue["manche"]) => (t && t.droite - t.gauche + 1 <= 8 ? t : null);
    const large = (t: ArmeTenue["manche"]) => (t && t.droite - t.gauche + 1 >= 3 ? t : null);
    const dessus = prise.garde ? null : (large(traitDuManche(g, POING_SERRE.haut)) ?? traitDuManche(g, POING_SERRE.haut - 1));
    const dedans = etroit(traitDuManche(g, MILIEU_DU_POING));
    const droite = Math.max(dessus?.droite ?? -1, dedans?.droite ?? -1);
    const gauche = dessus?.gauche ?? dedans?.gauche ?? -1;
    // Un manche trop large pour le poing (ou absent) : la main se pose dessus.
    if (droite >= 0 && gauche >= 0 && droite - gauche + 1 <= 8) manche = { gauche, droite };
    else main = "posee";
  }
  return { calque: { y: 0, lignes: g.map((ligne) => ligne.join("")) }, manche, main, bordDuHaut: !prise.garde };
}

/** Une case du poing : sa place et sa lettre (`s` la main, `S` son ombre, `k` le contour). */
export interface CaseDuPoing {
  x: number;
  y: number;
  lettre: "s" | "S" | "k";
}

/**
 * Le poing qui serre un manche, de la main jusqu'au bord droit du manche : un bord en haut, trois rangées de doigts devant
 * le bois (la lumière en haut à gauche, l'ombre à droite et en bas), un bord en bas. Le manche ressort au-dessus et dessous.
 */
export function casesDuPoing(manche: { gauche: number; droite: number }, bordDuHaut = true): CaseDuPoing[] {
  const cases: CaseDuPoing[] = [];
  const mettre = (x: number, y: number, lettre: CaseDuPoing["lettre"]) => cases.push({ x, y, lettre });
  const { gauche, droite } = manche;
  const g = MAIN.gauche;
  if (bordDuHaut) for (let x = gauche; x <= droite; x++) mettre(x, POING_SERRE.haut, "k");
  for (let x = g + 1; x < droite; x++) mettre(x, 46, x >= droite - 1 ? "S" : "s");
  mettre(droite, 46, "k");
  mettre(g, 47, "k");
  for (let x = g + 1; x < droite; x++) mettre(x, 47, x === g + 1 || x >= droite - 2 ? "S" : "s");
  mettre(droite, 47, "k");
  mettre(g + 1, 48, "k");
  for (let x = g + 2; x < droite; x++) mettre(x, 48, "S");
  mettre(droite, 48, "k");
  for (let x = g + 2; x < droite; x++) mettre(x, POING_SERRE.bas, "k");
  return cases;
}
