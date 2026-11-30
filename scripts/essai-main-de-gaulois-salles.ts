/**
 * L'essai de la bourse égale des salles misées de « La main de Gaulois » (phase 4, 28 novembre 2026) : un paquet de
 * 28 points au plus, ce que vaut le paquet de départ (`POINTS_DE_BOURSE`, `BOURSE_DE_SALLE` de
 * `src/lib/village/contrat-main-salles.ts`), et aucun familier. Avec 30 points, la même première ligne donnait 55,9.
 * Deux machines économes, deux graines de N duels par ligne, les côtés alternent, comme `essai-main-de-gaulois.ts`, et une
 * graine neuve à chaque manche, comme le serveur.
 *
 * Les lignes :
 * - le paquet le plus rare tenu dans la bourse (3 cartes légendaires, de saison ou divines si elles y tiennent, puis des
 *   épiques et des mystiques, le reste de base), sans familier, contre le paquet de départ sans familier : ce que la bourse
 *   laisse à la collection ;
 * - le même avec un familier légendaire de la ferme : ce que la bourse empêche en n'en laissant aucun ;
 * - le paquet de départ avec un familier commun contre le paquet de départ sans familier : pourquoi aucun familier.
 * Borne voulue par le pilote : rien au-dessus de 55 fois sur 100 sans se retoucher.
 *
 * Version 2 des règles (29 novembre 2026), nouveau paquet de départ et points [0, 1, 2, 4, 6, 12, 13, 14] (N=1000) : le plus
 * rare dans la bourse 56,0 (61,4 avec les anciens points) ; avec un familier légendaire de la ferme 63,1 ; un paquet de
 * communes et peu communes 52. Le nombre de pièges pèse plus que la rareté : un paquet d'épiques et de cartes de base en
 * gagne encore 58 à 60, quels que soient les points des épiques (essayés de 4 à 6).
 *
 * Version 3 des règles (30 novembre 2026 : 13 sortes de pièges, 13 genres de bonus ; les salles ne jouent pas le deck), mêmes
 * points, N=600 : avec l'ancien paquet de départ, le plus rare dans la bourse en gagnait 51,8 ; avec le nouveau, 39,4 (45,0
 * avec un familier légendaire de la ferme) ; le paquet de départ et un familier commun contre le même sans familier, de 52,4 à
 * 56,2. La bourse tient sans changement.
 *
 * Usage : `npx tsx scripts/essai-main-de-gaulois-salles.ts` (N=1000 par graine ; `N=200` pour un essai rapide). Rien n'est écrit.
 */
import {
  avantLaPose,
  CARTES_DE_LA_MAIN, ECONOME, FAMILLES_DE_FAMILIERS, PAQUET_DE_DEPART, cartesDuPaquet, choisir, debutDeManche,
  entier, hasardDe, melanger, nouveauDuel, refusDuPaquet, resoudre,
} from "../supabase/functions/code-discord/duel/main/index.ts";
import type { CarteDeLaMain, Hasard } from "../supabase/functions/code-discord/duel/main/index.ts";
import { BOURSE_DE_SALLE, POINTS_DE_BOURSE, bourseDuPaquet } from "../src/lib/village/contrat-main-salles.ts";
import { graineEparpillee } from "./essai-main-de-gaulois.ts";

const BASE = CARTES_DE_LA_MAIN.filter((c) => c.rar === 0);
const points = (c: CarteDeLaMain): number => POINTS_DE_BOURSE[c.rar]!;
const nombre = (l: readonly CarteDeLaMain[], f: (c: CarteDeLaMain) => boolean): number => l.filter(f).length;

/** Le paquet le plus rare qui tient dans la bourse : 3 rares sur des emplacements au hasard, puis des épiques et des mystiques, le reste de base. */
export function paquetDansLaBourse(h: Hasard): CarteDeLaMain[] {
  const res: CarteDeLaMain[] = [];
  let reste = BOURSE_DE_SALLE;
  const rares = [0, 1, 2, 3, 4].map((s) => melanger(CARTES_DE_LA_MAIN.filter((c) => c.slot === s && c.rare).slice(), h));
  for (const s of melanger([0, 1, 2, 3, 4], h).slice(0, 3)) {
    const c = rares[s]!.pop()!;
    if (points(c) <= reste) { res.push(c); reste -= points(c); }
  }
  const hauts = [0, 1, 2, 3, 4].map((s) => melanger(CARTES_DE_LA_MAIN.filter((c) => c.slot === s && (c.rar === 3 || c.rar === 4)).slice(), h));
  for (let tour = 0; tour < 4; tour++) {
    for (const s of melanger([0, 1, 2, 3, 4], h)) {
      if (nombre(res, (c) => c.slot === s) >= 4) continue;
      const c = hauts[s]!.pop();
      if (c && points(c) <= reste) { res.push(c); reste -= points(c); continue; }
      const b = BASE.filter((x) => x.slot === s && nombre(res, (y) => y.id === x.id) < 3);
      if (b.length) res.push(b[entier(h, b.length)]!);
    }
  }
  while (res.length < 20) {
    const b = BASE.filter((x) => nombre(res, (y) => y.id === x.id) < 3);
    res.push(b[entier(h, b.length)]!);
  }
  const ids = res.map((c) => c.id), refus = refusDuPaquet(ids);
  if (refus || bourseDuPaquet(ids) > BOURSE_DE_SALLE) throw new Error(`paquet hors des règles : ${refus ?? bourseDuPaquet(ids)}`);
  return res;
}

type Cote = { paquet: "bourse" | "depart"; familier: [number, number] | null };
const DEPART = cartesDuPaquet(PAQUET_DE_DEPART);

function serie(a: Cote, b: Cote, graine: number, n: number): { gagne: number; manches: number; points: number } {
  let gagne = 0, manches = 0, total = 0;
  for (let g = 0; g < n; g++) {
    const rp = hasardDe(graineEparpillee(graine * 100003 + g * 7 + 1));
    const paquetDe = (c: Cote): CarteDeLaMain[] => (c.paquet === "bourse" ? paquetDansLaBourse(rp) : DEPART);
    const pa = paquetDe(a);
    total += bourseDuPaquet(pa.map((c) => c.id));
    const [x, y] = g % 2 ? [b, a] : [a, b];
    const [dx, dy] = g % 2 ? [paquetDe(b), pa] : [pa, paquetDe(b)];
    const G = nouveauDuel({ paquets: [dx, dy], machines: [ECONOME, ECONOME], graine: graineEparpillee(graine * 7919 + g), familiers: [x.familier, y.familier] });
    while (!G.fini) {
      // une graine neuve à chaque manche, comme le serveur (le front de la manche s'y lit)
      debutDeManche(G, graineEparpillee(graine * 104729 + g * 211 + G.num + 1));
      // la réserve, la relance, la défausse et le chef de chaque machine (version 3)
      for (let ci = 0; ci < 2; ci++) avantLaPose(G, ci);
      resoudre(G, [choisir(G.camps[0], G.camps[1], G.hasard), choisir(G.camps[1], G.camps[0], G.hasard)]);
    }
    const r = G.fini.gagnant === -1 ? 0.5 : G.fini.gagnant === 0 ? 1 : 0;
    gagne += g % 2 ? 1 - r : r;
    manches += G.fini.manches;
  }
  return { gagne: (100 * gagne) / n, manches: manches / n, points: total / n };
}

const virgule = (x: number): string => x.toFixed(1).replace(".", ",");
function ligne(nom: string, a: Cote, b: Cote, n: number): string {
  const r1 = serie(a, b, 1, n), r2 = serie(a, b, 2, n);
  return `${nom} : ${virgule(r1.gagne)} et ${virgule(r2.gagne)} sur 100 (moyenne ${virgule((r1.gagne + r2.gagne) / 2)}) ; `
    + `${virgule((r1.manches + r2.manches) / 2)} manches ; ${virgule((r1.points + r2.points) / 2)} points de bourse`;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/essai-main-de-gaulois-salles.ts")) {
  const n = Number(process.env.N ?? 1000);
  console.log(ligne("le plus rare dans la bourse, sans familier, contre le paquet de départ sans familier", { paquet: "bourse", familier: null }, { paquet: "depart", familier: null }, n));
  console.log(ligne("le même avec un familier légendaire de la ferme (ce que la bourse empêche)", { paquet: "bourse", familier: [0, 4] }, { paquet: "depart", familier: null }, n));
  for (let f = 0; f < FAMILLES_DE_FAMILIERS.length; f++) {
    console.log(ligne(`le paquet de départ et un familier ${FAMILLES_DE_FAMILIERS[f]} commun contre le paquet de départ sans familier`, { paquet: "depart", familier: [f, 0] }, { paquet: "depart", familier: null }, n));
  }
}
